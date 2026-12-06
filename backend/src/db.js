import mysql from 'mysql2/promise'
import 'dotenv/config'

// The time zone MySQL uses for CURDATE(), NOW() and the created_at columns, so "today" is the shop's today.
// Change DB_TIMEZONE in .env (format +08:00 or -05:00). Default: Philippines.
const tzSetting = (process.env.DB_TIMEZONE || '+08:00').trim()
const timezone = /^[+-]\d{2}:\d{2}$/.test(tzSetting) ? tzSetting : '+08:00'

// A pool keeps several connections open and reuses them,
// instead of opening a new connection for every request.
export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306, // XAMPP/MariaDB sometimes uses 3307 instead
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  dateStrings: true, // dates come back as 'YYYY-MM-DD' text, which avoids timezone problems
  connectionLimit: 10,
  timezone,
})

// Every new connection in the pool starts with the same time zone.
pool.pool.on('connection', (connection) => {
  connection.query('SET time_zone = ?', [timezone])
})

// The tables created by schema.sql. The server checks that they exist when it starts.
const requiredTables = ['admin', 'suppliers', 'products', 'batches', 'stock_movements', 'sales', 'sale_items', 'settings']

// Tries to connect, then returns the names of any tables that are missing.
// If MySQL cannot be reached, this throws an error (the server shows a friendly message).
export async function checkDatabase() {
  const [rows] = await pool.query(
    'SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ?',
    [process.env.DB_NAME]
  )
  const existing = rows.map((row) => row.name.toLowerCase())
  return requiredTables.filter((name) => !existing.includes(name))
}
