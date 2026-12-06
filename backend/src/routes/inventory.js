import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'
import { isWholeNumber, isDate } from '../validate.js'

const router = Router()

// Rule-based expiration status (this is plain logic, NOT AI).
const statusOf = (days) =>
  days < 0 ? 'Expired' : days <= 7 ? 'Expiring Soon' : days <= 30 ? 'Warning' : 'Safe'

// The reasons the Inventory page offers for removing stock.
const REASON_EXPIRED = 'Expired / disposed'
const stockOutReasons = ['Sold / used', 'Damaged', REASON_EXPIRED, 'Other']

const MAX_QUANTITY = 1000000 // keeps numbers far below the INT limit of the database

// Checks used by more than one route.
const checkId = (value, label) => {
  if (!isWholeNumber(value) || Number(value) <= 0) throw new HttpError(400, `${label} must be a valid id`)
}
const checkQuantity = (value, label, min) => {
  if (!isWholeNumber(value) || Number(value) < min || Number(value) > MAX_QUANTITY) {
    throw new HttpError(400, `${label} must be a whole number from ${min} to ${MAX_QUANTITY.toLocaleString('en-US')}`)
  }
}
const checkText = (value, label, max) => {
  if (value !== undefined && value !== null && (typeof value !== 'string' || value.length > max)) {
    throw new HttpError(400, `${label} must be text of ${max} characters or fewer`)
  }
}

// GET /api/inventory/batches?status=Warning
// All batches that still have stock, earliest expiry first (FEFO order).
router.get('/batches', wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT b.*, p.name AS product_name, p.sku,
            DATEDIFF(b.expiry_date, CURDATE()) AS days_left
     FROM batches b
     JOIN products p ON p.id = b.product_id
     WHERE b.quantity > 0
     ORDER BY b.expiry_date`
  )
  const withStatus = rows.map((b) => ({ ...b, status: statusOf(b.days_left) }))
  const wanted = req.query.status
  res.json(wanted ? withStatus.filter((b) => b.status === wanted) : withStatus)
}))

// POST /api/inventory/stock-in
// body: { productId, quantity, expiryDate, batchCode?, note? }
// Always creates a NEW batch. If batchCode is empty, one is made for you (B-001, B-002...).
router.post('/stock-in', requireRole('admin'), wrap(async (req, res) => {
  const body = req.body ?? {} // if no JSON was sent, treat it as an empty object
  const { productId, quantity, expiryDate, note } = body
  if (!productId || quantity === undefined || !expiryDate) {
    throw new HttpError(400, 'productId, quantity and expiryDate are required')
  }
  checkId(productId, 'productId')
  checkQuantity(quantity, 'quantity', 1)
  if (!isDate(expiryDate)) throw new HttpError(400, 'expiryDate must be a real date like 2026-12-31')
  checkText(body.batchCode, 'Batch number', 50)
  checkText(note, 'Note', 255)
  const typedCode = typeof body.batchCode === 'string' ? body.batchCode.trim() : ''

  // A transaction makes the batch row and the history row save together, or not at all.
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    const [[product]] = await conn.query('SELECT id FROM products WHERE id = ?', [productId])
    if (!product) throw new HttpError(404, 'Product not found')

    // No batch number typed? Count this product's batches and make the next one.
    let batchCode = typedCode
    if (!batchCode) {
      const [[count]] = await conn.query('SELECT COUNT(*) AS n FROM batches WHERE product_id = ?', [productId])
      batchCode = `B-${String(count.n + 1).padStart(3, '0')}`
    }

    const [batch] = await conn.query(
      'INSERT INTO batches (product_id, batch_code, quantity, expiry_date) VALUES (?, ?, ?, ?)',
      [productId, batchCode, quantity, expiryDate]
    )
    await conn.query(
      'INSERT INTO stock_movements (product_id, batch_id, type, quantity, note) VALUES (?, ?, ?, ?, ?)',
      [productId, batch.insertId, 'in', quantity, (note || '').trim() || 'Stock in']
    )
    await conn.commit()
    res.status(201).json({ batchId: batch.insertId, batchCode })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}))

// POST /api/inventory/stock-out
// body: { productId, quantity, reason, note?, batchId? }
// FEFO: takes from the batch that expires first, then the next one, and so on.
// Which batches may be used depends on the reason:
//   - "Expired / disposed" -> ONLY expired batches (usable stock is never thrown away)
//   - any other reason     -> only batches that are NOT expired
// batchId is optional: when given, only that one batch is used (the Dispose button does this).
router.post('/stock-out', requireRole('admin'), wrap(async (req, res) => {
  const body = req.body ?? {} // if no JSON was sent, treat it as an empty object
  const { productId, quantity, reason, note, batchId } = body
  if (!productId || quantity === undefined || !reason) {
    throw new HttpError(400, 'productId, quantity and reason are required')
  }
  checkId(productId, 'productId')
  checkQuantity(quantity, 'quantity', 1)
  if (!stockOutReasons.includes(reason)) throw new HttpError(400, 'Invalid reason')
  checkText(note, 'Note', 150)
  if (batchId !== undefined) checkId(batchId, 'batchId')
  const onlyExpired = reason === REASON_EXPIRED
  const movementNote = (note || '').trim() ? `${reason}: ${note.trim()}` : reason

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()

    const [[product]] = await conn.query('SELECT id FROM products WHERE id = ?', [productId])
    if (!product) throw new HttpError(404, 'Product not found')

    // If one batch was chosen, it must belong to this product.
    if (batchId !== undefined) {
      const [[chosen]] = await conn.query('SELECT id FROM batches WHERE id = ? AND product_id = ?', [batchId, productId])
      if (!chosen) throw new HttpError(404, 'Batch not found for this product')
    }

    // Build the rules for which batches may be used (see the comment above the route).
    let rules = onlyExpired ? 'AND expiry_date < CURDATE()' : 'AND expiry_date >= CURDATE()'
    const params = [productId]
    if (batchId !== undefined) {
      rules += ' AND id = ?'
      params.push(batchId)
    }

    // FOR UPDATE locks these rows, so two requests can't take the same stock.
    const [batches] = await conn.query(
      `SELECT * FROM batches
       WHERE product_id = ? AND quantity > 0 ${rules}
       ORDER BY expiry_date ASC
       FOR UPDATE`,
      params
    )

    const available = batches.reduce((sum, b) => sum + b.quantity, 0)
    if (Number(quantity) > available) {
      throw new HttpError(400, onlyExpired
        ? `Only ${available} expired unit(s) available to dispose.`
        : `Only ${available} unit(s) available (expired batches excluded).`)
    }

    // Take from the first batch; when it runs out, continue with the next one.
    let remaining = Number(quantity)
    let batchesUsed = 0
    for (const batch of batches) {
      if (remaining === 0) break
      const take = Math.min(batch.quantity, remaining)
      await conn.query('UPDATE batches SET quantity = quantity - ? WHERE id = ?', [take, batch.id])
      await conn.query(
        'INSERT INTO stock_movements (product_id, batch_id, type, quantity, note) VALUES (?, ?, ?, ?, ?)',
        [productId, batch.id, 'out', -take, movementNote]
      )
      remaining -= take
      batchesUsed++
    }

    await conn.commit()
    res.json({ ok: true, batchesUsed })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}))

// POST /api/inventory/adjust   (damaged goods, recount, etc.)
// body: { batchId, newQuantity, note? }
router.post('/adjust', requireRole('admin'), wrap(async (req, res) => {
  const body = req.body ?? {} // if no JSON was sent, treat it as an empty object
  const { batchId, newQuantity, note } = body
  if (!batchId || newQuantity === undefined) {
    throw new HttpError(400, 'batchId and newQuantity are required')
  }
  checkId(batchId, 'batchId')
  checkQuantity(newQuantity, 'newQuantity', 0)
  checkText(note, 'Note', 255)

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const [[batch]] = await conn.query('SELECT * FROM batches WHERE id = ? FOR UPDATE', [batchId])
    if (!batch) throw new HttpError(404, 'Batch not found')

    // Same number as before: nothing to change, so no history row either.
    if (Number(newQuantity) === batch.quantity) {
      await conn.commit()
      return res.json({ ok: true, changed: false })
    }

    await conn.query('UPDATE batches SET quantity = ? WHERE id = ?', [newQuantity, batchId])
    await conn.query(
      'INSERT INTO stock_movements (product_id, batch_id, type, quantity, note) VALUES (?, ?, ?, ?, ?)',
      [batch.product_id, batchId, 'adjust', Number(newQuantity) - batch.quantity, (note || '').trim() || 'Adjustment']
    )
    await conn.commit()
    res.json({ ok: true, changed: true })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}))

// GET /api/inventory/movements  -> the latest 100 stock movements (history). Admin only.
router.get('/movements', requireRole('admin'), wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT m.*, p.name AS product_name, b.batch_code
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN batches b ON b.id = m.batch_id
     ORDER BY m.id DESC
     LIMIT 100`
  )
  res.json(rows)
}))

export default router
