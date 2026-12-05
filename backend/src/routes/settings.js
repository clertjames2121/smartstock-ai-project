import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'

const router = Router()

// The business-wide settings the admin may change (one row in the "settings" table).
const textFields = ['business_name', 'address', 'phone', 'email', 'receipt_footer']
const switchFields = ['low_stock_alerts', 'expiry_alerts'] // on/off alert switches
const fields = [...textFields, ...switchFields]
const labels = {
  business_name: 'Business name', address: 'Address', phone: 'Phone', email: 'Email', receipt_footer: 'Receipt footer',
  low_stock_alerts: 'Low-stock alerts', expiry_alerts: 'Expiration alerts',
}
// Limits that match the database columns.
const maxLength = { business_name: 150, address: 255, phone: 30, email: 100, receipt_footer: 255 }

// Keep only the allowed fields. Text is trimmed.
// An empty optional field becomes NULL (an empty business name is NOT turned into NULL; it is rejected below).
function pick(body) {
  const data = Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]))
  for (const f of textFields) {
    if (typeof data[f] === 'number') data[f] = String(data[f]) // e.g. a phone number sent as a number
    if (typeof data[f] === 'string') data[f] = data[f].trim()
    if (f !== 'business_name' && data[f] === '') data[f] = null
  }
  return data
}

// Stop bad values before they reach MySQL, with a clear 400 message.
function checkSettings(data) {
  if (data.business_name !== undefined && (typeof data.business_name !== 'string' || data.business_name === '')) {
    throw new HttpError(400, `${labels.business_name} is required`)
  }
  for (const f of textFields) {
    if (data[f] === undefined || data[f] === null) continue
    if (typeof data[f] !== 'string') throw new HttpError(400, `${labels[f]} must be text`)
    if (data[f].length > maxLength[f]) throw new HttpError(400, `${labels[f]} must be ${maxLength[f]} characters or fewer`)
  }
  // A simple shape check (something@something.something). Real delivery is not verified.
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    throw new HttpError(400, 'Email is not valid')
  }
  // The switches must be real true / false (not "yes", not 1).
  for (const f of switchFields) {
    if (data[f] !== undefined && typeof data[f] !== 'boolean') throw new HttpError(400, `${labels[f]} must be true or false`)
  }
}

// Reads the settings row. If the row is missing for some reason, it is created with the default values first.
async function loadSettings() {
  await pool.query("INSERT IGNORE INTO settings (id, receipt_footer) VALUES (1, 'Thank you for shopping!')")
  const [rows] = await pool.query(
    `SELECT business_name, address, phone, email, receipt_footer, low_stock_alerts, expiry_alerts
     FROM settings WHERE id = 1`
  )
  const row = rows[0]
  // MySQL stores true/false as 1/0. Send real booleans to the frontend.
  return { ...row, low_stock_alerts: Boolean(row.low_stock_alerts), expiry_alerts: Boolean(row.expiry_alerts) }
}

// GET /api/settings  -> business info + alert switches. Any logged-in user may read it,
// because staff need the business name and receipt footer to print receipts at the POS.
router.get('/', wrap(async (req, res) => {
  res.json(await loadSettings())
}))

// PUT /api/settings  -> change one or more settings (admin only). Send only what changed.
// Answers with the full, updated settings.
router.put('/', requireRole('admin'), wrap(async (req, res) => {
  const data = pick(req.body ?? {})
  if (Object.keys(data).length === 0) throw new HttpError(400, 'Nothing to update')
  checkSettings(data)
  await loadSettings() // makes sure the row exists before we update it
  await pool.query('UPDATE settings SET ? WHERE id = 1', [data])
  res.json(await loadSettings())
}))

// Finds the account of the person who is logged in (the id comes from their token, never from the request body).
async function currentAccount(req) {
  const [rows] = await pool.query('SELECT id, username, name, role, password_hash FROM admin WHERE id = ?', [req.admin.id])
  if (!rows[0]) throw new HttpError(404, 'Account not found')
  return rows[0]
}

// PUT /api/settings/profile  body: { "name": "New Display Name" }
// Changes the display name of the logged-in account. The login email cannot be changed here.
router.put('/profile', wrap(async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
  if (name === '') throw new HttpError(400, 'Display name is required')
  if (name.length > 100) throw new HttpError(400, 'Display name must be 100 characters or fewer')

  const account = await currentAccount(req)
  await pool.query('UPDATE admin SET name = ? WHERE id = ?', [name, account.id])
  res.json({ name, username: account.username, role: account.role })
}))

// PUT /api/settings/password  body: { "current_password": "...", "new_password": "..." }
// Changes the password of the logged-in account.
router.put('/password', wrap(async (req, res) => {
  const { current_password, new_password } = req.body ?? {}
  if (typeof current_password !== 'string' || typeof new_password !== 'string' || !current_password || !new_password) {
    throw new HttpError(400, 'Current password and new password are required')
  }
  if (new_password.length < 8) throw new HttpError(400, 'New password must be at least 8 characters')
  if (new_password.length > 72) throw new HttpError(400, 'New password must be 72 characters or fewer') // bcrypt only uses the first 72

  const account = await currentAccount(req)
  // A wrong current password is a 400, NOT a 401: the frontend signs you out on every 401.
  if (!(await bcrypt.compare(current_password, account.password_hash))) {
    throw new HttpError(400, 'Current password is incorrect')
  }
  if (new_password === current_password) {
    throw new HttpError(400, 'New password must be different from the current password')
  }

  // We store a hash, never the real password (same as seedAdmin.js).
  const hash = await bcrypt.hash(new_password, 10)
  await pool.query('UPDATE admin SET password_hash = ? WHERE id = ?', [hash, account.id])
  res.json({ ok: true })
}))

export default router
