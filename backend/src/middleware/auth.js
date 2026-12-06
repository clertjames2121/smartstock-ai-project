import jwt from 'jsonwebtoken'
import { pool } from '../db.js'

// Wraps async route handlers so errors reach our error handler.
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// An error that carries an HTTP status, e.g. throw new HttpError(400, 'Bad input')
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Guard for protected routes. The request must send: Authorization: Bearer <token>
// The token proves who you are, but your ROLE is read from the database on every request,
// so demoting or deleting an account takes effect straight away (not after the token expires).
export async function requireAuth(req, res, next) {
  // The header must look like "Bearer <token>". Anything else is rejected.
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  let payload
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET)
  } catch {
    return res.status(401).json({ error: 'Not authenticated' })
  }
  try {
    const [rows] = await pool.query('SELECT id, username, role FROM admin WHERE id = ?', [payload.id])
    if (!rows[0]) return res.status(401).json({ error: 'Not authenticated' }) // the account no longer exists
    req.admin = { ...payload, id: rows[0].id, username: rows[0].username, role: rows[0].role }
    next()
  } catch (err) {
    next(err)
  }
}

// Guard that checks WHO you are, not just that you are logged in.
// Use it after requireAuth, e.g. router.delete('/:id', requireRole('admin'), ...)
// req.admin.role comes from the database (see requireAuth), not from the token.
export const requireRole = (...allowed) => (req, res, next) => {
  if (allowed.includes(req.admin?.role)) return next()
  res.status(403).json({ error: 'You do not have permission to do this' })
}