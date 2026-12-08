import { Router } from 'express'
import { pool } from '../db.js'
import { wrap, HttpError, requireRole } from '../middleware/auth.js'
import { isDate } from '../validate.js'
import { ensureWarehouseTables } from '../warehouse/ddl.js'
import { runEtl, datesBetween } from '../warehouse/etl.js'
import { backtest } from '../warehouse/backtest.js'

const router = Router()

// The analytics (data warehouse) are for the owner only.
router.use(requireRole('admin'))

const money = (n) => Math.round(Number(n ?? 0) * 100) / 100
const int = (v) => Number(v ?? 0)
const percent = (part, whole) => (whole > 0 ? money((part / whole) * 100) : 0)
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

// ?from=YYYY-MM-DD&to=YYYY-MM-DD (both optional). Dates are turned into date keys like 20261208.
function readRange(query) {
  const from = query.from || ''
  const to = query.to || ''
  if (from && !isDate(from)) throw new HttpError(400, 'from must be a real date like 2026-12-01')
  if (to && !isDate(to)) throw new HttpError(400, 'to must be a real date like 2026-12-31')
  if (from && to && from > to) throw new HttpError(400, 'from must not be after to')
  return { from, to }
}
function whereFor({ from, to }, column = 'f.date_key') {
  const parts = []
  const params = []
  if (from) { parts.push(`${column} >= ?`); params.push(Number(from.replaceAll('-', ''))) }
  if (to) { parts.push(`${column} <= ?`); params.push(Number(to.replaceAll('-', ''))) }
  return { where: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params }
}

let refreshing = false // only one ETL run at a time

// GET /api/analytics?from=&to=
router.get('/', wrap(async (req, res) => {
  const range = readRange(req.query)
  await ensureWarehouseTables(pool)
  const { where, params } = whereFor(range)

  // --- status of the warehouse ---
  const [runRows] = await pool.query('SELECT * FROM dw_etl_runs ORDER BY id DESC LIMIT 1')
  const lastRun = runRows[0]
  const [[counts]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM dw_fact_sales) AS facts,
            (SELECT COUNT(*) FROM dw_dim_product) AS products,
            (SELECT COUNT(*) FROM dw_dim_date) AS dates,
            (SELECT COUNT(*) FROM sale_items si LEFT JOIN dw_fact_sales f ON f.sale_item_id = si.id WHERE f.sale_item_id IS NULL) AS pending`
  )

  // --- overview ---
  const [[o]] = await pool.query(
    `SELECT COUNT(DISTINCT f.sale_id) AS transactions, COALESCE(SUM(f.quantity), 0) AS units,
            COALESCE(SUM(f.gross_amount), 0) AS gross, COALESCE(SUM(f.discount_amount), 0) AS discounts,
            COALESCE(SUM(f.net_amount), 0) AS revenue, COALESCE(SUM(f.cost_amount), 0) AS cost
     FROM dw_fact_sales f ${where}`, params
  )
  const revenue = money(o.revenue)
  const cost = money(o.cost)
  const overview = {
    transactions: int(o.transactions), units: int(o.units), grossSales: money(o.gross), discounts: money(o.discounts),
    revenue, cost, profit: money(revenue - cost), marginPct: percent(revenue - cost, revenue),
  }

  // --- sales by weekday (always 7 rows, Monday first) ---
  const [wd] = await pool.query(
    `SELECT d.weekday_num AS num, SUM(f.quantity) AS units, SUM(f.net_amount) AS revenue, COUNT(DISTINCT f.sale_id) AS transactions
     FROM dw_fact_sales f JOIN dw_dim_date d ON d.date_key = f.date_key ${where} GROUP BY d.weekday_num`, params
  )
  const byWeekday = WEEKDAYS.map((name, i) => {
    const r = wd.find((x) => Number(x.num) === i + 1)
    return { weekday: i + 1, name, units: int(r?.units), revenue: money(r?.revenue), transactions: int(r?.transactions) }
  })

  // --- by category, by month, top products ---
  const [cat] = await pool.query(
    `SELECT p.category, SUM(f.quantity) AS units, SUM(f.net_amount) AS revenue, SUM(f.cost_amount) AS cost
     FROM dw_fact_sales f JOIN dw_dim_product p ON p.product_key = f.product_key ${where}
     GROUP BY p.category ORDER BY revenue DESC, p.category`, params
  )
  const byCategory = cat.map((r) => ({ category: r.category, units: int(r.units), revenue: money(r.revenue), profit: money(r.revenue - r.cost) }))

  const [mon] = await pool.query(
    `SELECT d.year, d.month, SUM(f.quantity) AS units, SUM(f.net_amount) AS revenue, SUM(f.cost_amount) AS cost
     FROM dw_fact_sales f JOIN dw_dim_date d ON d.date_key = f.date_key ${where}
     GROUP BY d.year, d.month ORDER BY d.year, d.month`, params
  )
  const byMonth = mon.map((r) => ({
    key: `${r.year}-${String(r.month).padStart(2, '0')}`, units: int(r.units), revenue: money(r.revenue), profit: money(r.revenue - r.cost),
  }))

  const [top] = await pool.query(
    `SELECT p.name, SUM(f.quantity) AS units, SUM(f.net_amount) AS revenue, SUM(f.cost_amount) AS cost
     FROM dw_fact_sales f JOIN dw_dim_product p ON p.product_key = f.product_key ${where}
     GROUP BY p.product_key, p.name ORDER BY revenue DESC, p.name LIMIT 10`, params
  )
  const topProducts = top.map((r) => ({ name: r.name, units: int(r.units), revenue: money(r.revenue), profit: money(r.revenue - r.cost) }))

  // --- data mining: products often bought in the same sale (market basket / association rules) ---
  const [[baskets]] = await pool.query(`SELECT COUNT(DISTINCT f.sale_id) AS total FROM dw_fact_sales f ${where}`, params)
  const [perProduct] = await pool.query(
    `SELECT f.product_key AS k, COUNT(DISTINCT f.sale_id) AS n FROM dw_fact_sales f ${where} GROUP BY f.product_key`, params
  )
  const basketsWith = new Map(perProduct.map((r) => [Number(r.k), Number(r.n)]))
  const pairWhere = whereFor(range, 'f1.date_key')
  const [pairRows] = await pool.query(
    `SELECT f1.product_key AS ka, f2.product_key AS kb, pa.name AS a, pb.name AS b, COUNT(DISTINCT f1.sale_id) AS together
     FROM dw_fact_sales f1
     JOIN dw_fact_sales f2 ON f2.sale_id = f1.sale_id AND f2.product_key > f1.product_key
     JOIN dw_dim_product pa ON pa.product_key = f1.product_key
     JOIN dw_dim_product pb ON pb.product_key = f2.product_key
     ${pairWhere.where}
     GROUP BY f1.product_key, f2.product_key, pa.name, pb.name
     ORDER BY together DESC, a, b LIMIT 10`, pairWhere.params
  )
  const totalBaskets = int(baskets.total)
  const pairs = pairRows.map((r) => ({
    a: r.a, b: r.b, together: int(r.together),
    supportPct: percent(int(r.together), totalBaskets), // share of all sales that contain both
    confidenceAB: percent(int(r.together), basketsWith.get(Number(r.ka)) || 0), // of the sales with A, how many also had B
    confidenceBA: percent(int(r.together), basketsWith.get(Number(r.kb)) || 0),
  }))

  // --- algorithm comparison on the last 56 days (always the whole history, whatever the date filter) ---
  const [[today]] = await pool.query('SELECT CURDATE() AS today')
  const yesterday = new Date(Date.parse(`${today.today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)
  const first = new Date(Date.parse(`${yesterday}T00:00:00Z`) - 55 * 86400000).toISOString().slice(0, 10)
  const [daily] = await pool.query(
    `SELECT d.full_date AS day, SUM(f.quantity) AS units
     FROM dw_fact_sales f JOIN dw_dim_date d ON d.date_key = f.date_key
     WHERE d.full_date BETWEEN ? AND ? GROUP BY d.full_date`, [first, yesterday]
  )
  const byDay = new Map(daily.map((r) => [r.day, Number(r.units)]))
  const series = datesBetween(first, yesterday).map((day) => byDay.get(day) || 0)

  res.json({
    range,
    status: {
      lastRun: lastRun ? {
        mode: lastRun.mode, status: lastRun.status, startedAt: lastRun.started_at, finishedAt: lastRun.finished_at,
        factsLoaded: int(lastRun.facts_loaded), message: lastRun.message,
      } : null,
      facts: int(counts.facts), products: int(counts.products), dates: int(counts.dates), pending: int(counts.pending),
    },
    overview, byWeekday, byCategory, byMonth, topProducts, pairs,
    totalBaskets,
    backtest: backtest(series),
  })
}))

// POST /api/analytics/refresh   body (optional): { "mode": "incremental" | "full" }
router.post('/refresh', wrap(async (req, res) => {
  const mode = (req.body ?? {}).mode ?? 'incremental'
  if (mode !== 'incremental' && mode !== 'full') throw new HttpError(400, 'mode must be "incremental" or "full"')
  if (refreshing) throw new HttpError(409, 'The warehouse is already being refreshed. Try again in a moment.')
  refreshing = true
  try {
    res.json(await runEtl(pool, { mode }))
  } finally {
    refreshing = false
  }
}))

export default router
