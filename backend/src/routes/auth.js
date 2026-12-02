import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { pool } from '../db.js'
import { wrap, HttpError } from '../middleware/auth.js'

const router = Router()

// POST /api/auth/login   body: { "email": "...", "password": "..." }
router.post('/login', wrap(async (req, res) => {
  const body = req.body ?? {} // if no JSON was sent, treat it as an empty object
  const { password } = body
  const username = body.username || body.email // the frontend login form uses an email

  // Check the input first, so bad requests get a clear 400 instead of a confusing error.
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    throw new HttpError(400, 'Email and password are required')
  }

  const [rows] = await pool.query('SELECT * FROM admin WHERE username = ?', [username.trim()])
  const admin = rows[0]

  // Same message for "no such user" and "wrong password" so attackers learn nothing.
  if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
    throw new HttpError(401, 'Invalid email or password')
  }

  // Use the username stored in the database (not the typed one), so letter case is always the same.
  const token = jwt.sign({ id: admin.id, username: admin.username, role: admin.role }, process.env.JWT_SECRET, { expiresIn: '8h' })
  res.json({ token, admin: { name: admin.name, username: admin.username, role: admin.role } })
}))

export default router