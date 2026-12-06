import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, requireRole } from '../middleware/auth.js'

const router = Router()

// The 7 calendar days ending on `today` ('YYYY-MM-DD'), oldest first.
// Plain date maths in UTC, so the Node server's own time zone can never shift a day.
function lastSevenDays(today) {
  const [y, m, d] = today.split('-').map(Number)
  const days = []
  for (let i = 6; i >= 0; i--) {
    days.push(new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10))
  }
  return days
}

// GET /api/dashboard
// Everything the dashboard cards, charts and alerts need, in one request.
router.get('/', requireRole('admin'), wrap(async (req, res) => {
  // Total products and total units in stock
  const [[counts]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM products) AS totalProducts,
            (SELECT COALESCE(SUM(quantity), 0) FROM batches WHERE expiry_date >= CURDATE()) AS totalStock`
  )

  // Today's sales count and revenue
  const [[today]] = await pool.query(
    `SELECT COUNT(*) AS transactions, COALESCE(SUM(total), 0) AS revenue
     FROM sales WHERE DATE(created_at) = CURDATE()`
  )

  // Low stock: SELLABLE stock (expired batches do not count) is at or below the product's reorder level (rule-based alert)
  const [lowStock] = await pool.query(
    `SELECT p.id, p.name, p.reorder_level, COALESCE(SUM(b.quantity), 0) AS stock
     FROM products p
     LEFT JOIN batches b ON b.product_id = p.id AND b.expiry_date >= CURDATE()
     GROUP BY p.id, p.name, p.reorder_level
     HAVING stock <= p.reorder_level`
  )

  // Batches that are expired or expire within 7 days (rule-based alert)
  const [expiring] = await pool.query(
    `SELECT b.id, p.name, b.batch_code, b.quantity, b.expiry_date,
            DATEDIFF(b.expiry_date, CURDATE()) AS days_left
     FROM batches b
     JOIN products p ON p.id = b.product_id
     WHERE b.quantity > 0 AND b.expiry_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)
     ORDER BY b.expiry_date`
  )

  // Sales per day for the chart (last 7 days).
  // The database only returns days that had sales, so the missing days are filled with 0.
  // "Today" comes from the database (CURDATE) so it always matches the SQL grouping.
  const [[{ today: dbToday }]] = await pool.query('SELECT CURDATE() AS today')
  const [salesRows] = await pool.query(
    `SELECT DATE(created_at) AS day, SUM(total) AS sales
     FROM sales
     WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
     GROUP BY day
     ORDER BY day`
  )
  const salesByDay = new Map(salesRows.map((row) => [String(row.day).slice(0, 10), row.sales]))
  const salesLast7Days = lastSevenDays(String(dbToday).slice(0, 10)).map((day) => ({
    day,
    sales: salesByDay.get(day) ?? '0.00',
  }))

  // Top 5 products by units sold. Equal quantities are sorted by name (then id) so the order never jumps around.
  const [bestSellers] = await pool.query(
    `SELECT p.name, SUM(si.quantity) AS sold
     FROM sale_items si
     JOIN products p ON p.id = si.product_id
     GROUP BY p.id, p.name
     ORDER BY sold DESC, p.name ASC, p.id ASC
     LIMIT 5`
  )

  // Latest 5 transactions. `items` = total units sold on that receipt
  // (a sale_items row is one batch, so rows are NOT counted, quantities are added up).
  const [recentTransactions] = await pool.query(
    `SELECT s.id, s.receipt_no, s.total, s.created_at,
            (SELECT COALESCE(SUM(si.quantity), 0) FROM sale_items si WHERE si.sale_id = s.id) AS items
     FROM sales s
     ORDER BY s.id DESC
     LIMIT 5`
  )

  res.json({ ...counts, today, lowStock, expiring, salesLast7Days, bestSellers, recentTransactions })
}))

export default router