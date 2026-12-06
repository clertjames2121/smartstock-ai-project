import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'
import { isDate, isWholeNumber } from '../validate.js'

const router = Router()

// Reports are for the owner only (staff get 403 on every route below).
router.use(requireRole('admin'))

// Round to 2 decimals so money never shows 0.30000000000000004
const money = (n) => Math.round(Number(n) * 100) / 100
// MySQL sums arrive as text ("1900.00") or null. Reports always send real numbers.
const num = (v) => money(v ?? 0)
const int = (v) => Number(v ?? 0)

// Reads the optional ?from=YYYY-MM-DD&to=YYYY-MM-DD filter.
// An empty or missing value means "no limit" (so both empty = all time).
function readRange(query) {
  const from = query.from || ''
  const to = query.to || ''
  if (from && !isDate(from)) throw new HttpError(400, 'from must be a real date like 2026-12-01')
  if (to && !isDate(to)) throw new HttpError(400, 'to must be a real date like 2026-12-31')
  if (from && to && from > to) throw new HttpError(400, 'from must not be after to')
  return { from, to }
}

// Builds the SQL "WHERE" part for a date range on sales.created_at.
// `column` is the sales table's column (s.created_at). The "to" day is included completely.
function rangeWhere({ from, to }, column) {
  const parts = []
  const params = []
  if (from) { parts.push(`${column} >= ?`); params.push(from) }
  if (to) { parts.push(`${column} < DATE_ADD(?, INTERVAL 1 DAY)`); params.push(to) }
  return { where: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params }
}

// Same rules as the Expiration page: below 0 days = expired, 0-7 = soon, 8-30 = warning, over 30 = safe.
const DAYS_SOON = 7
const DAYS_WARNING = 30

// GET /api/reports/sales?from=2026-12-01&to=2026-12-31
// Summary numbers, revenue per day / week / month and the latest 100 transactions.
router.get('/sales', wrap(async (req, res) => {
  const range = readRange(req.query)
  const { where, params } = rangeWhere(range, 's.created_at')

  // Revenue comes from the SALES table only. It is NOT joined with sale_items,
  // because a join would repeat each sale's total once per item row.
  const [[sums]] = await pool.query(
    `SELECT COUNT(*) AS transactions,
            COALESCE(SUM(s.subtotal), 0) AS gross_sales,
            COALESCE(SUM(s.discount), 0) AS discounts,
            COALESCE(SUM(s.total), 0) AS revenue
     FROM sales s ${where}`,
    params
  )

  // Units sold and cost of goods sold come from the items.
  // Estimated cost = quantity x the product's CURRENT cost_price (the schema keeps no cost history).
  const [[itemSums]] = await pool.query(
    `SELECT COALESCE(SUM(si.quantity), 0) AS units,
            COALESCE(SUM(si.quantity * p.cost_price), 0) AS cost
     FROM sale_items si
     JOIN sales s ON s.id = si.sale_id
     JOIN products p ON p.id = si.product_id
     ${where}`,
    params
  )

  const transactions = int(sums.transactions)
  const revenue = num(sums.revenue)
  const cost = num(itemSums.cost)

  // Revenue grouped by day, week (starts Monday) and month. Oldest first.
  const series = async (periodSql) => {
    const [rows] = await pool.query(
      `SELECT ${periodSql} AS period, SUM(s.total) AS revenue, COUNT(*) AS transactions
       FROM sales s ${where}
       GROUP BY period
       ORDER BY period`,
      params
    )
    return rows.map((r) => ({ key: r.period, revenue: num(r.revenue), transactions: int(r.transactions) }))
  }
  const daily = await series("DATE_FORMAT(s.created_at, '%Y-%m-%d')")
  const weekly = await series("DATE_FORMAT(DATE_SUB(DATE(s.created_at), INTERVAL WEEKDAY(s.created_at) DAY), '%Y-%m-%d')")
  const monthly = await series("DATE_FORMAT(s.created_at, '%Y-%m')")

  // Latest 100 sales in the range. `items` = total UNITS on the receipt (a sale_items row is one batch).
  const [rows] = await pool.query(
    `SELECT s.id, s.receipt_no, s.created_at, s.discount, s.total,
            (SELECT COALESCE(SUM(si.quantity), 0) FROM sale_items si WHERE si.sale_id = s.id) AS items
     FROM sales s ${where}
     ORDER BY s.id DESC
     LIMIT 100`,
    params
  )

  res.json({
    range,
    summary: {
      transactions,
      unitsSold: int(itemSums.units),
      grossSales: num(sums.gross_sales), // before discounts
      discounts: num(sums.discounts),
      revenue, // after discounts (the sum of sales.total)
      cost,
      grossProfit: money(revenue - cost), // estimated: revenue - cost of goods sold
      averageSale: transactions ? money(revenue / transactions) : 0,
    },
    series: { daily, weekly, monthly },
    transactions: rows.map((r) => ({
      id: r.id,
      receiptNo: r.receipt_no,
      createdAt: r.created_at,
      items: int(r.items),
      discount: num(r.discount),
      total: num(r.total),
    })),
  })
}))

// GET /api/reports/best-sellers?from=...&to=...&limit=10
// Top products by units sold. Equal units are sorted by name, then id, so the order never jumps around.
router.get('/best-sellers', wrap(async (req, res) => {
  const range = readRange(req.query)
  const rawLimit = req.query.limit ?? '10'
  if (!isWholeNumber(rawLimit) || Number(rawLimit) < 1 || Number(rawLimit) > 50) {
    throw new HttpError(400, 'limit must be a whole number from 1 to 50')
  }
  const limit = Number(rawLimit)
  const { where, params } = rangeWhere(range, 's.created_at')

  const [rows] = await pool.query(
    `SELECT p.id, p.name, p.sku,
            SUM(si.quantity) AS units_sold,
            SUM(si.quantity * si.unit_price) AS sales_amount
     FROM sale_items si
     JOIN sales s ON s.id = si.sale_id
     JOIN products p ON p.id = si.product_id
     ${where}
     GROUP BY p.id, p.name, p.sku
     ORDER BY units_sold DESC, p.name ASC, p.id ASC
     LIMIT ${limit}`,
    params
  )

  res.json({
    range,
    limit,
    items: rows.map((r, i) => ({
      rank: i + 1,
      productId: r.id,
      name: r.name,
      sku: r.sku,
      unitsSold: int(r.units_sold),
      salesAmount: num(r.sales_amount), // before discounts
    })),
  })
}))

// GET /api/reports/inventory
// A snapshot of stock right now (it has no date filter).
router.get('/inventory', wrap(async (req, res) => {
  // One row per product with its SELLABLE stock (expired batches are reported separately below). The other queries build on this.
  const perProduct = `
    SELECT p.id, p.name, p.sku, p.category, p.cost_price, p.selling_price, p.reorder_level,
           COALESCE((SELECT SUM(b.quantity) FROM batches b WHERE b.product_id = p.id AND b.expiry_date >= CURDATE()), 0) AS stock
    FROM products p`

  const [[totals]] = await pool.query(
    `SELECT COUNT(*) AS products,
            COALESCE(SUM(stock), 0) AS units,
            COALESCE(SUM(stock * cost_price), 0) AS cost_value,
            COALESCE(SUM(stock * selling_price), 0) AS retail_value
     FROM (${perProduct}) t`
  )

  const [categories] = await pool.query(
    `SELECT COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized') AS category,
            COUNT(*) AS products,
            SUM(stock) AS units,
            SUM(stock * cost_price) AS cost_value,
            SUM(stock * selling_price) AS retail_value
     FROM (${perProduct}) t
     GROUP BY COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')
     ORDER BY cost_value DESC, category ASC`
  )

  // Expired stock = batches that still have units but whose expiry date has passed.
  const [[expired]] = await pool.query(
    `SELECT COALESCE(SUM(b.quantity), 0) AS units,
            COALESCE(SUM(b.quantity * p.cost_price), 0) AS cost_value
     FROM batches b
     JOIN products p ON p.id = b.product_id
     WHERE b.quantity > 0 AND b.expiry_date < CURDATE()`
  )

  // Number of batches (with stock) in each expiration status.
  const [[status]] = await pool.query(
    `SELECT COALESCE(SUM(DATEDIFF(expiry_date, CURDATE()) < 0), 0) AS expired,
            COALESCE(SUM(DATEDIFF(expiry_date, CURDATE()) BETWEEN 0 AND ${DAYS_SOON}), 0) AS soon,
            COALESCE(SUM(DATEDIFF(expiry_date, CURDATE()) BETWEEN ${DAYS_SOON + 1} AND ${DAYS_WARNING}), 0) AS warning,
            COALESCE(SUM(DATEDIFF(expiry_date, CURDATE()) > ${DAYS_WARNING}), 0) AS safe
     FROM batches WHERE quantity > 0`
  )

  // Out of stock first, then the lowest stock. Same rule as the Dashboard: stock <= reorder level.
  const [lowStock] = await pool.query(
    `SELECT id, name, sku, stock, reorder_level
     FROM (${perProduct}) t
     WHERE stock <= reorder_level
     ORDER BY (stock = 0) DESC, stock ASC, name ASC, id ASC`
  )

  res.json({
    summary: {
      totalProducts: int(totals.products),
      unitsInStock: int(totals.units),
      costValue: num(totals.cost_value),
      retailValue: num(totals.retail_value),
      expiredUnits: int(expired.units),
      expiredCostValue: num(expired.cost_value),
    },
    byCategory: categories.map((c) => ({
      category: c.category,
      products: int(c.products),
      units: int(c.units),
      costValue: num(c.cost_value),
      retailValue: num(c.retail_value),
    })),
    batchStatus: {
      expired: int(status.expired),
      soon: int(status.soon),
      warning: int(status.warning),
      safe: int(status.safe),
    },
    lowStock: lowStock.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      stock: int(p.stock),
      reorderLevel: int(p.reorder_level),
      status: int(p.stock) === 0 ? 'out' : 'low',
    })),
  })
}))

export default router
