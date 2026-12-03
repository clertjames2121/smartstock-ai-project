import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'

const router = Router()

// The only columns a request is allowed to write.
const fields = ['name', 'contact_person', 'phone', 'email', 'address', 'notes']
const labels = { name: 'Supplier name', contact_person: 'Contact person', phone: 'Phone', email: 'Email', address: 'Address', notes: 'Notes' }
// Limits that match the database columns (notes is TEXT, so 65,535 bytes at most).
const maxLength = { name: 100, contact_person: 100, phone: 30, email: 100, address: 255, notes: 20000 }

// Keep only the allowed columns. Text is trimmed.
// An empty optional field becomes NULL (an empty name is NOT turned into NULL; it is rejected below).
function pick(body) {
  const data = Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]))
  for (const f of fields) {
    if (typeof data[f] === 'number') data[f] = String(data[f]) // e.g. a phone number sent as a number
    if (typeof data[f] === 'string') data[f] = data[f].trim()
    if (f !== 'name' && data[f] === '') data[f] = null
  }
  return data
}

// Stop bad values before they reach MySQL, with a clear 400 message.
function checkSupplier(data) {
  if (data.name !== undefined && (typeof data.name !== 'string' || data.name === '')) {
    throw new HttpError(400, `${labels.name} is required`)
  }
  for (const f of fields) {
    if (data[f] === undefined || data[f] === null) continue
    if (typeof data[f] !== 'string') throw new HttpError(400, `${labels[f]} must be text`)
    if (data[f].length > maxLength[f]) throw new HttpError(400, `${labels[f]} must be ${maxLength[f]} characters or fewer`)
  }
  // A simple shape check (something@something.something). Real delivery is not verified.
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    throw new HttpError(400, 'Email is not valid')
  }
}

// The :id in the address must be a positive whole number (not "abc").
function supplierId(req) {
  const id = Number(req.params.id)
  if (!/^\d+$/.test(req.params.id) || id <= 0) throw new HttpError(400, 'Invalid supplier id')
  return id
}

// Throws 409 if another supplier already has this name. LOWER() makes "ABC" and "abc" the same name.
// `exceptId` lets a supplier keep its own name when it is edited.
async function assertNameFree(name, exceptId = 0) {
  const [rows] = await pool.query('SELECT id FROM suppliers WHERE LOWER(name) = LOWER(?) AND id <> ?', [name, exceptId])
  if (rows.length > 0) throw new HttpError(409, 'A supplier with this name already exists')
}

// Suppliers plus the products linked to them (products.supplier_id).
// `where` is only ever our own fixed text, never user input.
async function loadSuppliers(where = '', params = []) {
  const [suppliers] = await pool.query(`SELECT * FROM suppliers ${where} ORDER BY name`, params)
  const [linked] = await pool.query(
    'SELECT id, name, sku, supplier_id FROM products WHERE supplier_id IS NOT NULL ORDER BY name'
  )
  const byId = new Map(suppliers.map((s) => [s.id, { ...s, products: [] }]))
  for (const p of linked) {
    byId.get(p.supplier_id)?.products.push({ id: p.id, name: p.name, sku: p.sku })
  }
  return [...byId.values()].map((s) => ({ ...s, product_count: s.products.length }))
}

// GET /api/suppliers  -> list all, each with its linked products
router.get('/', requireRole('admin'), wrap(async (req, res) => {
  res.json(await loadSuppliers())
}))

// GET /api/suppliers/:id  -> one supplier with its linked products
router.get('/:id', requireRole('admin'), wrap(async (req, res) => {
  const [supplier] = await loadSuppliers('WHERE id = ?', [supplierId(req)])
  if (!supplier) throw new HttpError(404, 'Supplier not found')
  res.json(supplier)
}))

// POST /api/suppliers  -> add one
router.post('/', requireRole('admin'), wrap(async (req, res) => {
  const data = pick(req.body ?? {})
  if (data.name === undefined || data.name === '') throw new HttpError(400, 'Supplier name is required')
  checkSupplier(data)
  await assertNameFree(data.name)
  const [result] = await pool.query('INSERT INTO suppliers SET ?', [data])
  res.status(201).json({ id: result.insertId })
}))

// PUT /api/suppliers/:id  -> edit one
router.put('/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = supplierId(req)
  const data = pick(req.body ?? {})
  if (Object.keys(data).length === 0) throw new HttpError(400, 'Nothing to update')
  checkSupplier(data)
  if (data.name !== undefined) await assertNameFree(data.name, id)
  const [result] = await pool.query('UPDATE suppliers SET ? WHERE id = ?', [data, id])
  if (result.affectedRows === 0) throw new HttpError(404, 'Supplier not found')
  res.json({ ok: true })
}))

// DELETE /api/suppliers/:id  -> remove one
// The products stay. The database sets their supplier_id to NULL (ON DELETE SET NULL in schema.sql).
router.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
  const [result] = await pool.query('DELETE FROM suppliers WHERE id = ?', [supplierId(req)])
  if (result.affectedRows === 0) throw new HttpError(404, 'Supplier not found')
  res.json({ ok: true })
}))

export default router
