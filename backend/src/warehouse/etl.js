// ETL = Extract, Transform, Load.
//   Extract   read the operational tables (sales, sale_items, products)
//   Transform work out each line's gross / discount / net money, a clean category, and the calendar fields
//   Load      write them into the warehouse tables (dw_*)
//
// Two modes:
//   incremental (default)  loads only the sold items that are not in the warehouse yet, and refreshes the products
//   full                   empties the facts and products first, then loads everything again
//
// The unit cost of a sold item is the product's cost price AT THE TIME IT IS LOADED, and it is never changed
// afterwards by an incremental run. So later price changes do not rewrite the profit of old sales
// (a full run takes the current cost for everything).
import { ensureWarehouseTables } from './ddl.js'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

// Calendar fields for 'YYYY-MM-DD'. Worked out in UTC so the computer's time zone can never shift a day.
export function dateRow(dateText) {
  const [y, m, d] = dateText.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  const weekday = ((dt.getUTCDay() + 6) % 7) + 1 // 1 = Monday ... 7 = Sunday
  return [y * 10000 + m * 100 + d, dateText, y, Math.ceil(m / 3), m, MONTHS[m - 1], d, weekday, WEEKDAYS[weekday - 1], weekday >= 6 ? 1 : 0]
}

// Every date from `from` to `to` (both 'YYYY-MM-DD'), inclusive.
export function datesBetween(from, to) {
  const list = []
  const [y, m, d] = from.split('-').map(Number)
  const cursor = new Date(Date.UTC(y, m - 1, d))
  const end = Date.parse(`${to}T00:00:00Z`)
  while (cursor.getTime() <= end && list.length < 20000) {
    list.push(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return list
}

export async function runEtl(pool, { mode = 'incremental' } = {}) {
  if (mode !== 'incremental' && mode !== 'full') throw new Error('mode must be incremental or full')
  await ensureWarehouseTables(pool)
  const conn = await pool.getConnection()
  let runId
  try {
    const [run] = await conn.query('INSERT INTO dw_etl_runs (mode, status, started_at) VALUES (?, ?, NOW())', [mode, 'running'])
    runId = run.insertId
    await conn.beginTransaction()

    if (mode === 'full') {
      await conn.query('DELETE FROM dw_fact_sales')
      await conn.query('DELETE FROM dw_dim_product')
    }

    // 1) Products dimension (a missing category becomes "Uncategorized")
    const [prod] = await conn.query(
      `INSERT INTO dw_dim_product (product_key, sku, name, category, cost_price, selling_price)
       SELECT id, sku, name, COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized'), cost_price, selling_price FROM products
       ON DUPLICATE KEY UPDATE sku = VALUES(sku), name = VALUES(name), category = VALUES(category),
                               cost_price = VALUES(cost_price), selling_price = VALUES(selling_price)`
    )

    // 2) Date dimension: every day from the first sale until today
    const [[range]] = await conn.query('SELECT DATE(MIN(created_at)) AS first_day, CURDATE() AS today FROM sales')
    const firstDay = range.first_day && range.first_day < range.today ? range.first_day : range.today
    const days = datesBetween(firstDay, range.today).map(dateRow)
    let datesLoaded = 0
    for (let i = 0; i < days.length; i += 500) {
      const [r] = await conn.query(
        'INSERT IGNORE INTO dw_dim_date (date_key, full_date, year, quarter, month, month_name, day, weekday_num, weekday_name, is_weekend) VALUES ?',
        [days.slice(i, i + 500)]
      )
      datesLoaded += r.affectedRows
    }

    // 3) Sales facts. The sale's discount is shared between its lines in proportion to their money.
    const [facts] = await conn.query(
      `INSERT INTO dw_fact_sales
         (sale_item_id, sale_id, receipt_no, date_key, product_key, quantity, unit_price, unit_cost,
          gross_amount, discount_amount, net_amount, cost_amount, sold_at)
       SELECT t.item_id, t.sale_id, t.receipt_no, t.date_key, t.product_id, t.quantity, t.unit_price, t.unit_cost,
              t.gross, t.disc, ROUND(t.gross - t.disc, 2), ROUND(t.quantity * t.unit_cost, 2), t.created_at
       FROM (
         SELECT si.id AS item_id, s.id AS sale_id, s.receipt_no,
                CAST(DATE_FORMAT(s.created_at, '%Y%m%d') AS UNSIGNED) AS date_key,
                si.product_id, si.quantity, si.unit_price, p.cost_price AS unit_cost,
                ROUND(si.quantity * si.unit_price, 2) AS gross,
                ROUND(CASE WHEN s.subtotal > 0 THEN s.discount * (si.quantity * si.unit_price) / s.subtotal ELSE 0 END, 2) AS disc,
                s.created_at
         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id
         JOIN products p ON p.id = si.product_id
         LEFT JOIN dw_fact_sales f ON f.sale_item_id = si.id
         WHERE f.sale_item_id IS NULL
       ) t`
    )

    await conn.commit()
    const result = { id: runId, mode, status: 'ok', factsLoaded: facts.affectedRows, productsLoaded: prod.affectedRows, datesLoaded }
    await conn.query(
      'UPDATE dw_etl_runs SET status = ?, finished_at = NOW(), facts_loaded = ?, products_loaded = ?, dates_loaded = ? WHERE id = ?',
      ['ok', result.factsLoaded, result.productsLoaded, result.datesLoaded, runId]
    )
    return result
  } catch (err) {
    try { await conn.rollback() } catch { /* nothing to undo */ }
    if (runId) {
      try { await conn.query('UPDATE dw_etl_runs SET status = ?, finished_at = NOW(), message = ? WHERE id = ?', ['failed', String(err.message).slice(0, 250), runId]) } catch { /* the log is best effort */ }
    }
    throw err
  } finally {
    conn.release()
  }
}
