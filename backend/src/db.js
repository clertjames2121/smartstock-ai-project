import mysql from 'mysql2/promise'
import 'dotenv/config'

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
