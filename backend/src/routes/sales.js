import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'
import { isNumber, isWholeNumber } from '../validate.js'

const router = Router()

// Round to 2 decimals so money math doesn't produce 0.1 + 0.2 = 0.30000000000000004
const money = (n) => Math.round(n * 100) / 100

// POST /api/sales
// body: { items: [{ productId, quantity }], discount, cashReceived }
router.post('/', wrap(async (req, res) => {
  const { items } = req.body
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Cart is empty')
  }

  // Check the numbers BEFORE touching the database.
  const discount = req.body.discount === undefined ? 0 : req.body.discount
  const cashReceived = req.body.cashReceived
  if (!isNumber(discount) || Number(discount) < 0) throw new HttpError(400, 'Invalid discount')
  if (!isNumber(cashReceived)) throw new HttpError(400, 'cashReceived is required')

  // If the same product appears twice in the cart, add the quantities together.
  // This way every product is processed once and the same batch can't be used twice.
  const cart = {}
  for (const { productId, quantity } of items) {
    if (!isWholeNumber(productId)) throw new HttpError(400, 'Each item needs a valid productId')
    if (!isWholeNumber(quantity) || Number(quantity) <= 0) {
      throw new HttpError(400, 'Quantity must be a whole number more than 0')
    }
    cart[productId] = (cart[productId] || 0) + Number(quantity)
  }

  // The whole sale is ONE transaction: if anything fails, nothing is saved.
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    let subtotal = 0
    const lines = [] // one entry per batch we take stock from

    for (const [productId, quantity] of Object.entries(cart)) {
      const [[product]] = await conn.query('SELECT * FROM products WHERE id = ?', [productId])
      if (!product) throw new HttpError(404, `Product ${productId} not found`)

      // FEFO: earliest expiry first. Expired batches are skipped (never sell them).
      // FOR UPDATE locks these rows so two sales can't take the same stock.
      const [batches] = await conn.query(
        `SELECT * FROM batches
         WHERE product_id = ? AND quantity > 0 AND expiry_date >= CURDATE()
         ORDER BY expiry_date ASC
         FOR UPDATE`,
        [productId]
      )

      // Take from the first batch; if it runs out, continue with the next one.
      let remaining = quantity
      for (const batch of batches) {
        if (remaining === 0) break
        const take = Math.min(batch.quantity, remaining)
        lines.push({ product, batchId: batch.id, take })
        remaining -= take
      }
      if (remaining > 0) {
        throw new HttpError(400, `Not enough sellable stock for "${product.name}"`)
      }

      subtotal += Number(product.selling_price) * quantity
    }

    subtotal = money(subtotal)
    const total = money(subtotal - Number(discount))
    if (total < 0) throw new HttpError(400, 'Discount is bigger than the subtotal')
    if (Number(cashReceived) < total) throw new HttpError(400, 'Cash received is less than the total')
    const change = money(Number(cashReceived) - total)

    const receiptNo = 'RCP-' + Date.now()
    const [sale] = await conn.query(
      `INSERT INTO sales (receipt_no, subtotal, discount, total, cash_received, change_due)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [receiptNo, subtotal, discount, total, cashReceived, change]
    )

    // Save each line, reduce the batch, and log the movement.
    for (const line of lines) {
      await conn.query('UPDATE batches SET quantity = quantity - ? WHERE id = ?', [line.take, line.batchId])
      await conn.query(
        `INSERT INTO sale_items (sale_id, product_id, batch_id, quantity, unit_price)
         VALUES (?, ?, ?, ?, ?)`,
        [sale.insertId, line.product.id, line.batchId, line.take, line.product.selling_price]
      )
      await conn.query(
        `INSERT INTO stock_movements (product_id, batch_id, type, quantity, note)
         VALUES (?, ?, 'sale', ?, ?)`,
        [line.product.id, line.batchId, -line.take, receiptNo]
      )
    }

    await conn.commit()
    res.status(201).json({
      saleId: sale.insertId, receiptNo, subtotal, discount, total, cashReceived, change,
    })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}))

// GET /api/sales?from=2026-12-01&to=2026-12-31  -> transaction history
router.get('/', requireRole('admin'), wrap(async (req, res) => {
  const { from = '1970-01-01', to = '2999-12-31' } = req.query
  const [rows] = await pool.query(
    'SELECT * FROM sales WHERE DATE(created_at) BETWEEN ? AND ? ORDER BY id DESC LIMIT 200',
    [from, to]
  )
  res.json(rows)
}))

// GET /api/sales/:id  -> one receipt with its items
router.get('/:id', wrap(async (req, res) => {
  const [[sale]] = await pool.query('SELECT * FROM sales WHERE id = ?', [req.params.id])
  if (!sale) throw new HttpError(404, 'Sale not found')
  const [items] = await pool.query(
    `SELECT si.*, p.name FROM sale_items si
     JOIN products p ON p.id = si.product_id
     WHERE si.sale_id = ?`,
    [sale.id]
  )
  res.json({ ...sale, items })
}))

export default router