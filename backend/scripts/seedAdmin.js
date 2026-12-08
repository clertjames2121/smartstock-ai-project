// Creates the admin account (role: admin). Run once: node scripts/seedAdmin.js
import bcrypt from 'bcryptjs'
import 'dotenv/config'
import { pool } from '../src/db.js'

// The password comes from ADMIN_PASSWORD in backend/.env. The demo password is only for your own computer.
const password = process.env.ADMIN_PASSWORD || 'admin123'
if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD) {
  console.error('Set ADMIN_PASSWORD (at least 8 characters) before seeding in production.')
  process.exit(1)
}
if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length < 8) {
  console.error('ADMIN_PASSWORD must be at least 8 characters.')
  process.exit(1)
}

// We store a hash, never the real password.
const hash = await bcrypt.hash(password, 10)

await pool.query(
  `INSERT INTO admin (username, password_hash, name, role) VALUES (?, ?, ?, ?)
   ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role)`,
  ['admin@smartstock.com', hash, 'Admin Owner', 'admin']
)

console.log(process.env.ADMIN_PASSWORD ? 'Admin ready: admin@smartstock.com (password from ADMIN_PASSWORD)' : 'Admin ready: admin@smartstock.com / admin123 (demo password, change it before deploying)')
await pool.end()