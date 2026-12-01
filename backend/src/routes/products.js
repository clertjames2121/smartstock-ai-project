import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError } from '../middleware/auth.js'

const router = Router()

const fields = ['name', 'sku', 'category', 'cost_price', 'selling_price', 'reorder_level', 'supplier_id']
const pick = (body) =>
  Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]))

// GET /api/products?q=milk&category=Dairy
// Stock is not stored on the product. We add up its batches.
router.get('/', wrap(async (req, res) => {
  const { q = '', category } = req.query
  const params = [`%${q}%`, `%${q}%`]

  let sql = `SELECT p.*,
                    COALESCE(SUM(b.quantity), 0) AS stock,
                    MIN(CASE WHEN b.quantity > 0 THEN b.expiry_date END) AS nearest_expiry
             FROM products p
             LEFT JOIN batches b ON b.product_id = p.id
             WHERE (p.name LIKE ? OR p.sku LIKE ?)`
  if (category) {
    sql += ' AND p.category = ?'
    params.push(category)
  }
  sql += ' GROUP BY p.id ORDER BY p.name'

  const [rows] = await pool.query(sql, params)
  res.json(rows)
}))

// POST /api/products  -> add one
router.post('/', wrap(async (req, res) => {
  const { name, sku, selling_price } = req.body
  if (!name || !sku || selling_price === undefined) {
    throw new HttpError(400, 'name, sku and selling_price are required')
  }
  try {
    const [result] = await pool.query('INSERT INTO products SET ?', [pick(req.body)])
    res.status(201).json({ id: result.insertId })
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'SKU/barcode already exists')
    throw err
  }
}))

// PUT /api/products/:id  -> edit one
router.put('/:id', wrap(async (req, res) => {
  await pool.query('UPDATE products SET ? WHERE id = ?', [pick(req.body), req.params.id])
  res.json({ ok: true })
}))

// DELETE /api/products/:id
router.delete('/:id', wrap(async (req, res) => {
  try {
    await pool.query('DELETE FROM products WHERE id = ?', [req.params.id])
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