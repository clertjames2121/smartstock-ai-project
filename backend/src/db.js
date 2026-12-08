import mysql from 'mysql2/promise'
import 'dotenv/config'

// The time zone MySQL uses for CURDATE(), NOW() and the created_at columns, so "today" is the shop's today.
// Change DB_TIMEZONE in .env (format +08:00 or -05:00). Default: Philippines.
const tzSetting = (process.env.DB_TIMEZONE || '+08:00').trim()
const timezone = /^[+-]\d{2}:\d{2}$/.test(tzSetting) ? tzSetting : '+08:00'

// Hosted MySQL (TiDB Cloud, Aiven, ...) requires an encrypted connection. Set DB_SSL=true in .env to turn it on.
// Local XAMPP/MySQL: leave DB_SSL unset. The server certificate is verified against the system's trusted CAs.
const useSsl = ['1', 'true', 'yes'].includes(String(process.env.DB_SSL || '').trim().toLowerCase())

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
  ssl: useSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  // Hosted databases close idle connections after a few minutes. Keep them alive and drop idle ones early.
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  maxIdle: 2,
  idleTimeout: 60000,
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
