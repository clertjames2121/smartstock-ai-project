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
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET)
    next()
  } catch {
    res.status(401).json({ error: 'Not authenticated' })
  }
}