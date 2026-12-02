import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'

const router = Router()

// The only columns a request is allowed to write.
const fields = ['name', 'contact_person', 'phone', 'email', 'address']
const pick = (body) =>
  Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]))

// GET /api/suppliers  -> list all
router.get('/', requireRole('admin'), wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM suppliers ORDER BY name')
  res.json(rows)
}))

// POST /api/suppliers  -> add one
router.post('/', requireRole('admin'), wrap(async (req, res) => {
  if (!req.body.name || String(req.body.name).trim() === '') throw new HttpError(400, 'Supplier name is required')
  const [result] = await pool.query('INSERT INTO suppliers SET ?', [pick(req.body)])
  res.status(201).json({ id: result.insertId })
}))

// PUT /api/suppliers/:id  -> edit one
router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const data = pick(req.body)
  if (Object.keys(data).length === 0) throw new HttpError(400, 'Nothing to update')
  if (data.name !== undefined && String(data.name).trim() === '') throw new HttpError(400, 'Supplier name cannot be empty')
  const [result] = await pool.query('UPDATE suppliers SET ? WHERE id = ?', [data, req.params.id])
  if (result.affectedRows === 0) throw new HttpError(404, 'Supplier not found')
  res.json({ ok: true })
}))

// DELETE /api/suppliers/:id  -> remove one
router.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
  const [result] = await pool.query('DELETE FROM suppliers WHERE id = ?', [req.params.id])
  if (result.affectedRows === 0) throw new HttpError(404, 'Supplier not found')
  res.json({ ok: true })
}))

export default router