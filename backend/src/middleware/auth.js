import jwt from 'jsonwebtoken'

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
export function requireAuth(req, res, next) {
  // The header must look like "Bearer <token>". Anything else is rejected.
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET)
    next()
  } catch {
    res.status(401).json({ error: 'Not authenticated' })
  }
}

// Guard that checks WHO you are, not just that you are logged in.
// Use it after requireAuth, e.g. router.delete('/:id', requireRole('admin'), ...)
// A token without a role (an old login) is refused, so that user must log in again.
export const requireRole = (...allowed) => (req, res, next) => {
  if (allowed.includes(req.admin?.role)) return next()
  res.status(403).json({ error: 'You do not have permission to do this' })
}