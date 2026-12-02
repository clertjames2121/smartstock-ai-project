import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'
import { isNumber, isWholeNumber } from '../validate.js'

const router = Router()

const fields = ['name', 'sku', 'category', 'cost_price', 'selling_price', 'reorder_level', 'supplier_id']

// Keep only the allowed columns. An empty supplier ('None' in the form) becomes NULL.
function pick(body) {
  const data = Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]))
  if (data.supplier_id === '') data.supplier_id = null
  return data
}

// Stop bad values before they reach MySQL.
function checkProduct(data) {
  for (const f of ['name', 'sku']) {
    if (data[f] !== undefined && String(data[f]).trim() === '') throw new HttpError(400, `${f} cannot be empty`)
  }
  for (const f of ['cost_price', 'selling_price']) {
    if (data[f] !== undefined && !(isNumber(data[f]) && Number(data[f]) >= 0)) {
      throw new HttpError(400, `${f} must be a number, 0 or more`)
    }
  }
  if (data.reorder_level !== undefined && !(isWholeNumber(data.reorder_level) && Number(data.reorder_level) >= 0)) {
    throw new HttpError(400, 'reorder_level must be a whole number, 0 or more')
  }
}

// Turn known MySQL errors into clear API errors.
function handleDbError(err) {
  if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'SKU/barcode already exists')
  if (err.code === 'ER_NO_REFERENCED_ROW_2') throw new HttpError(400, 'That supplier does not exist')
  throw err
}

// GET /api/products?q=milk&category=Dairy
// Stock is not stored on the product. We add up its batches.
router.get('/', wrap(async (req, res) => {
  const { q = '', category } = req.query
  const params = [`%${q}%`, `%${q}%`]

  // The batches are added up first (one row per product), then joined to the products.
  let sql = `SELECT p.*,
                    COALESCE(s.stock, 0) AS stock,
                    s.nearest_expiry
             FROM products p
             LEFT JOIN (
               SELECT product_id,
                      SUM(quantity) AS stock,
                      MIN(CASE WHEN quantity > 0 THEN expiry_date END) AS nearest_expiry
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
  res.json(rows)
}))

// POST /api/products  -> add one
router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const { name, sku, selling_price } = req.body
  if (!name || !sku || selling_price === undefined) {
    throw new HttpError(400, 'name, sku and selling_price are required')
  }
  const data = pick(req.body)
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
  const data = pick(req.body)
  if (Object.keys(data).length === 0) throw new HttpError(400, 'Nothing to update')
  checkProduct(data)
  try {
    const [result] = await pool.query('UPDATE products SET ? WHERE id = ?', [data, req.params.id])
    if (result.affectedRows === 0) throw new HttpError(404, 'Product not found')
    res.json({ ok: true })
  } catch (err) {
    if (err instanceof HttpError) throw err
    handleDbError(err)
  }
}))

// DELETE /api/products/:id
router.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM products WHERE id = ?', [req.params.id])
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