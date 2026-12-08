// Creates a demo STAFF account (role: staff) to test the restrictions.
// Run once: node scripts/seedStaff.js   (change this password before any real use)
import bcrypt from 'bcryptjs'
import 'dotenv/config'
import { pool } from '../src/db.js'

// The password comes from STAFF_PASSWORD in backend/.env. The demo password is only for your own computer.
const password = process.env.STAFF_PASSWORD || 'staff123'
if (process.env.NODE_ENV === 'production' && !process.env.STAFF_PASSWORD) {
  console.error('Set STAFF_PASSWORD (at least 8 characters) before seeding in production.')
  process.exit(1)
}
if (process.env.STAFF_PASSWORD && process.env.STAFF_PASSWORD.length < 8) {
  console.error('STAFF_PASSWORD must be at least 8 characters.')
  process.exit(1)
}

const hash = await bcrypt.hash(password, 10)

await pool.query(
  `INSERT INTO admin (username, password_hash, name, role) VALUES (?, ?, ?, ?)
   ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role)`,
  ['staff@smartstock.com', hash, 'Store Staff', 'staff']
)

console.log(process.env.STAFF_PASSWORD ? 'Staff ready: staff@smartstock.com (password from STAFF_PASSWORD)' : 'Staff ready: staff@smartstock.com / staff123 (demo password, change it before deploying)')
await pool.end()