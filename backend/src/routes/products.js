import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'
import { isNumber, isWholeNumber } from '../validate.js'

const router = Router()

const fields = ['name', 'sku', 'category', 'cost_price', 'selling_price', 'reorder_level', 'supplier_id']

// Limits that match the database columns, so too-long or too-big values give a clear
// 400 message instead of a confusing 500 error.
const labels = { name: 'Product name', sku: 'SKU/barcode', category: 'Category', cost_price: 'Cost price', selling_price: 'Selling price', reorder_level: 'Reorder level', supplier_id: 'Supplier' }
const maxLength = { name: 150, sku: 50, category: 60 }
const MAX_PRICE = 99999999.99 // DECIMAL(10,2)
const MAX_REORDER = 1000000

// Keep only the allowed columns. Text is trimmed. An empty supplier ('None' in the form) becomes NULL.
function pick(body) {
  const data = Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]))
  for (const f of ['name', 'sku', 'category']) {
    if (typeof data[f] === 'number') data[f] = String(data[f]) // a barcode sent as a number
    if (typeof data[f] === 'string') data[f] = data[f].trim()
  }
  if (data.category === '') data.category = null
  if (data.supplier_id === '') data.supplier_id = null
  return data
}

// Stop bad values before they reach MySQL.
function checkProduct(data) {
  for (const f of ['name', 'sku']) {
    if (data[f] === undefined) continue
    if (typeof data[f] !== 'string' || data[f] === '') throw new HttpError(400, `${labels[f]} cannot be empty`)
  }
  if (data.category !== undefined && data.category !== null && typeof data.category !== 'string') {
    throw new HttpError(400, `${labels.category} must be text`)
  }
  for (const f of Object.keys(maxLength)) {
    if (typeof data[f] === 'string' && data[f].length > maxLength[f]) {
      throw new HttpError(400, `${labels[f]} must be ${maxLength[f]} characters or fewer`)
    }
  }
  for (const f of ['cost_price', 'selling_price']) {
    if (data[f] !== undefined && !(isNumber(data[f]) && Number(data[f]) >= 0 && Number(data[f]) <= MAX_PRICE)) {
      throw new HttpError(400, `${labels[f]} must be a number from 0 to 99,999,999.99`)
    }
  }
  if (data.reorder_level !== undefined && !(isWholeNumber(data.reorder_level) && Number(data.reorder_level) >= 0 && Number(data.reorder_level) <= MAX_REORDER)) {
    throw new HttpError(400, `${labels.reorder_level} must be a whole number from 0 to 1,000,000`)
  }
  if (data.supplier_id !== undefined && data.supplier_id !== null && !(isWholeNumber(data.supplier_id) && Number(data.supplier_id) > 0)) {
    throw new HttpError(400, `${labels.supplier_id} must be a valid supplier id`)
  }
}

// The :id in the address must be a positive whole number (not "abc").
function productId(req) {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid product id')
  return id
}

// Turn known MySQL errors into clear API errors.
function handleDbError(err) {
  if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'SKU/barcode already exists')
  if (err.code === 'ER_NO_REFERENCED_ROW_2') throw new HttpError(400, 'That supplier does not exist')
  throw err
}

// GET /api/products?q=milk&category=Dairy
// Stock is not stored on the product. We add up its batches.
// `nearest_expiry` is the earliest date among batches that can still be sold (expired batches are ignored).
// `stock` counts only units that can still be sold (not expired). Expired units are sent as `expired_stock`.
router.get('/', wrap(async (req, res) => {
  const { q = '', category } = req.query
  const params = [`%${q}%`, `%${q}%`]

  // The batches are added up first (one row per product), then joined to the products.
  let sql = `SELECT p.*,
                    COALESCE(s.stock, 0) AS stock,
                    COALESCE(s.expired_stock, 0) AS expired_stock,
                    s.nearest_expiry
             FROM products p
             LEFT JOIN (
               SELECT product_id,
                      SUM(CASE WHEN expiry_date >= CURDATE() THEN quantity ELSE 0 END) AS stock,
                      SUM(CASE WHEN expiry_date < CURDATE() THEN quantity ELSE 0 END) AS expired_stock,
                      MIN(CASE WHEN quantity > 0 AND expiry_date >= CURDATE() THEN expiry_date END) AS nearest_expiry
               FROM batches
               GROUP BY product_id
             ) s ON s.product_id = p.id
             WHERE (p.name LIKE ? OR p.sku LIKE ?)`
  if (category) {
    sql += ' AND p.category = ?'
    params.push(category)
  }
  sql += ' ORDER BY p.name'

  const [rows] = await pool.query(sql, params)
  // Staff need prices and stock for the POS, but not what the shop paid for the goods.
  if (req.admin?.role !== 'admin') rows.forEach((row) => { delete row.cost_price })
  res.json(rows)
}))

// POST /api/products  -> add one
router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const body = req.body ?? {} // if no JSON was sent, treat it as an empty object
  const { name, sku, selling_price } = body
  if (!name || !sku || selling_price === undefined) {
    throw new HttpError(400, 'Product name, SKU/barcode and selling price are required')
  }
  const data = pick(body)
  checkProduct(data)
  try {
    const [result] = await pool.query('INSERT INTO products SET ?', [data])
    res.status(201).json({ id: result.insertId })
  } catch (err) {
    handleDbError(err)
  }
}))

// PUT /api/products/:id  -> edit one
router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = productId(req)
  const data = pick(req.body ?? {}) // if no JSON was sent, treat it as an empty object
  if (Object.keys(data).length === 0) throw new HttpError(400, 'Nothing to update')
  checkProduct(data)
  try {
    const [result] = await pool.query('UPDATE products SET ? WHERE id = ?', [data, id])
    if (result.affectedRows === 0) throw new HttpError(404, 'Product not found')
    res.json({ ok: true })
  } catch (err) {
    if (err instanceof HttpError) throw err
    handleDbError(err)
  }
}))

// DELETE /api/products/:id
router.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = productId(req)
  try {
    const [result] = await pool.query('DELETE FROM products WHERE id = ?', [id])
    if (result.affectedRows === 0) throw new HttpError(404, 'Product not found')
    res.json({ ok: true })
  } catch (err) {
    // A product that was already sold is linked to sales records and can't be deleted.
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'Product has sales history and cannot be deleted')
    }
    throw err
  }
}))

export default router