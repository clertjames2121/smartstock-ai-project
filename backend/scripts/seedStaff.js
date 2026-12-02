// Creates a demo STAFF account (role: staff) to test the restrictions.
// Run once: node scripts/seedStaff.js   (change this password before any real use)
import bcrypt from 'bcryptjs'
import { pool } from '../src/db.js'

const hash = await bcrypt.hash('staff123', 10)

await pool.query(
  `INSERT INTO admin (username, password_hash, name, role) VALUES (?, ?, ?, ?)
   ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role)`,
  ['staff@smartstock.com', hash, 'Store Staff', 'staff']
)

console.log('Staff ready: staff@smartstock.com / staff123')
await pool.end()