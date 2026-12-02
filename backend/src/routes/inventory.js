import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'
import { isWholeNumber, isDate } from '../validate.js'

const router = Router()

// Rule-based expiration status (this is plain logic, NOT AI).
const statusOf = (days) =>
  days < 0 ? 'Expired' : days <= 7 ? 'Expiring Soon' : days <= 30 ? 'Warning' : 'Safe'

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
router.post('/stock-in', requireRole('admin'), wrap(async (req, res) => {
  const { productId, quantity, expiryDate, batchCode, note } = req.body
  if (!productId || !(quantity > 0) || !expiryDate) {
    throw new HttpError(400, 'productId, quantity (more than 0) and expiryDate are required')
  }
  if (!isWholeNumber(quantity)) throw new HttpError(400, 'quantity must be a whole number')
  if (!isDate(expiryDate)) throw new HttpError(400, 'expiryDate must be a real date like 2026-12-31')

  // A transaction makes the batch row and the history row save together, or not at all.
  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const [batch] = await conn.query(
      'INSERT INTO batches (product_id, batch_code, quantity, expiry_date) VALUES (?, ?, ?, ?)',
      [productId, batchCode || null, quantity, expiryDate]
    )
    await conn.query(
      'INSERT INTO stock_movements (product_id, batch_id, type, quantity, note) VALUES (?, ?, ?, ?, ?)',
      [productId, batch.insertId, 'in', quantity, note || 'Stock-in']
    )
    await conn.commit()
    res.status(201).json({ batchId: batch.insertId })
  } catch (err) {
    await conn.rollback()
    if (err.code === 'ER_NO_REFERENCED_ROW_2') throw new HttpError(404, 'Product not found')
    throw err
  } finally {
    conn.release()
  }
}))

// POST /api/inventory/adjust   (damaged goods, recount, etc.)
// body: { batchId, newQuantity, note? }
router.post('/adjust', requireRole('admin'), wrap(async (req, res) => {
  const { batchId, newQuantity, note } = req.body
  if (!batchId || !(newQuantity >= 0)) {
    throw new HttpError(400, 'batchId and newQuantity (0 or more) are required')
  }
  if (!isWholeNumber(newQuantity)) throw new HttpError(400, 'newQuantity must be a whole number')

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const [[batch]] = await conn.query('SELECT * FROM batches WHERE id = ? FOR UPDATE', [batchId])
    if (!batch) throw new HttpError(404, 'Batch not found')

    await conn.query('UPDATE batches SET quantity = ? WHERE id = ?', [newQuantity, batchId])
    await conn.query(
      'INSERT INTO stock_movements (product_id, batch_id, type, quantity, note) VALUES (?, ?, ?, ?, ?)',
      [batch.product_id, batchId, 'adjust', newQuantity - batch.quantity, note || 'Adjustment']
    )
    await conn.commit()
    res.json({ ok: true })
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}))

// GET /api/inventory/movements  -> the latest 100 stock movements (history)
router.get('/movements', wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT m.*, p.name AS product_name
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     ORDER BY m.id DESC
     LIMIT 100`
  )
  res.json(rows)
}))

export default router