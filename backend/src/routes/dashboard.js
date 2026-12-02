import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, requireRole } from '../middleware/auth.js'

const router = Router()

// GET /api/dashboard
// Everything the dashboard cards, charts and alerts need, in one request.
router.get('/', requireRole('admin'), wrap(async (req, res) => {
  // Total products and total units in stock
  const [[counts]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM products) AS totalProducts,
            (SELECT COALESCE(SUM(quantity), 0) FROM batches) AS totalStock`
  )

  // Today's sales count and revenue
  const [[today]] = await pool.query(
    `SELECT COUNT(*) AS transactions, COALESCE(SUM(total), 0) AS revenue
     FROM sales WHERE DATE(created_at) = CURDATE()`
  )

  // Low stock: total stock is at or below the product's reorder level (rule-based alert)
  const [lowStock] = await pool.query(
    `SELECT p.id, p.name, p.reorder_level, COALESCE(SUM(b.quantity), 0) AS stock
     FROM products p
     LEFT JOIN batches b ON b.product_id = p.id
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

  // Sales per day for the chart (last 7 days)
  const [salesLast7Days] = await pool.query(
    `SELECT DATE(created_at) AS day, SUM(total) AS sales
     FROM sales
     WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
     GROUP BY day
     ORDER BY day`
  )

  // Top 5 products by units sold
  const [bestSellers] = await pool.query(
    `SELECT p.name, SUM(si.quantity) AS sold
     FROM sale_items si
     JOIN products p ON p.id = si.product_id
     GROUP BY p.id, p.name
     ORDER BY sold DESC
     LIMIT 5`
  )

  // Latest 5 transactions
  const [recentTransactions] = await pool.query(
    'SELECT id, receipt_no, total, created_at FROM sales ORDER BY id DESC LIMIT 5'
  )

  res.json({ ...counts, today, lowStock, expiring, salesLast7Days, bestSellers, recentTransactions })
}))

export default router