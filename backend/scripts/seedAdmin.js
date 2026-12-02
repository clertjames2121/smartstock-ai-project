// Creates the admin account (role: admin). Run once: node scripts/seedAdmin.js
import bcrypt from 'bcryptjs'
import { pool } from '../src/db.js'

// We store a hash, never the real password.
const hash = await bcrypt.hash('admin123', 10)

await pool.query(
  `INSERT INTO admin (username, password_hash, name, role) VALUES (?, ?, ?, ?)
   ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role)`,
  ['admin@smartstock.com', hash, 'Admin Owner', 'admin']
)

console.log('Admin ready: admin@smartstock.com / admin123')
await pool.end()