import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { pool } from '../db.js'
import { wrap, HttpError } from '../middleware/auth.js'

const router = Router()

// POST /api/auth/login   body: { "email": "...", "password": "..." }
router.post('/login', wrap(async (req, res) => {
  const { password } = req.body
  const username = req.body.username || req.body.email // the frontend login form uses an email

  const [rows] = await pool.query('SELECT * FROM admin WHERE username = ?', [username])
  const admin = rows[0]

  // Same message for "no such user" and "wrong password" so attackers learn nothing.
  if (!admin || !(await bcrypt.compare(password || '', admin.password_hash))) {
    throw new HttpError(401, 'Invalid email or password')
  }

  const token = jwt.sign({ id: admin.id, username }, process.env.JWT_SECRET, { expiresIn: '8h' })
  res.json({ token, admin: { name: admin.name, username } })
}))

export default router