// Adds a LARGER set of sample sales (default 20,000 receipts over the last 365 days) so that the
// performance tests run on a realistic amount of data. FOR THE LOCAL TEST DATABASE ONLY.
//
//   node scripts/seedPerfData.js            add 20,000 receipts   (named PERF-000001 ...)
//   node scripts/seedPerfData.js 50000      add 50,000 receipts
//   node scripts/seedPerfData.js --reset    remove only the PERF- receipts
//
// - It never changes stock, products or your real (RCP-...) and demo (DEMO-...) sales.
// - After adding or removing, refresh the warehouse:  npm run etl -- --full
import 'dotenv/config'
import { pool } from '../src/db.js'

// Safety: this script refuses to run against a hosted database (TiDB, Aiven, ...).
const host = String(process.env.DB_HOST || '').toLowerCase()
if (!['localhost', '127.0.0.1', '::1'].includes(host) || process.env.NODE_ENV === 'production') {
  console.error(`Refusing to run: DB_HOST is "${host}". This script is for the LOCAL test database only.`)
  process.exit(1)
}

const reset = process.argv.includes('--reset')
const countArg = process.argv.find((a) => /^\d+$/.test(a))
const RECEIPTS = Math.min(200000, Number(countArg) || 20000)
const DAYS = 365
const BATCH = 500

if (reset) {
  const [r] = await pool.query("DELETE FROM sales WHERE receipt_no LIKE 'PERF-%'")
  console.log(`Removed ${r.affectedRows} PERF receipt(s). Now run: npm run etl -- --full`)
  await pool.end()
  process.exit(0)
}

const [[existing]] = await pool.query("SELECT COUNT(*) AS n FROM sales WHERE receipt_no LIKE 'PERF-%'")
if (existing.n > 0) {
  console.log(`PERF sales already exist (${existing.n}). Run with --reset first to make them again.`)
  await pool.end()
  process.exit(0)
}

const [products] = await pool.query('SELECT id, selling_price FROM products ORDER BY id')
if (products.length === 0) {
  console.log('No products found. Run "node scripts/seedProducts.js" first.')
  await pool.end()
  process.exit(0)
}

// Same idea as seedSales.js: a tiny generator that always starts from the same number.
let seed = 20261209
const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const money = (n) => Math.round(n * 100) / 100

let items = 0
for (let start = 0; start < RECEIPTS; start += BATCH) {
  const size = Math.min(BATCH, RECEIPTS - start)
  const receipts = []
  for (let i = 0; i < size; i++) {
    const n = start + i + 1
    const lines = []
    const count = 1 + Math.floor(random() * 3) // 1 to 3 products per receipt
    for (let k = 0; k < count; k++) {
      const p = products[Math.floor(random() * products.length)]
      lines.push({ product: p, quantity: 1 + Math.floor(random() * 4) })
    }
    const subtotal = money(lines.reduce((s, l) => s + l.quantity * Number(l.product.selling_price), 0))
    const cash = Math.ceil(subtotal / 50) * 50
    receipts.push({
      no: 'PERF-' + String(n).padStart(6, '0'), subtotal, cash,
      daysAgo: 1 + Math.floor(random() * DAYS), minutes: 8 * 60 + Math.floor(random() * 12 * 60), lines,
    })
  }

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    await conn.query(
      `INSERT INTO sales (receipt_no, subtotal, discount, total, cash_received, change_due, created_at) VALUES ${receipts.map(() =>
        '(?, ?, 0, ?, ?, ?, DATE_ADD(DATE_SUB(CURDATE(), INTERVAL ? DAY), INTERVAL ? MINUTE))').join(',')}`,
      receipts.flatMap((r) => [r.no, r.subtotal, r.subtotal, r.cash, money(r.cash - r.subtotal), r.daysAgo, r.minutes])
    )
    const [ids] = await conn.query('SELECT id, receipt_no FROM sales WHERE receipt_no >= ? AND receipt_no <= ?',
      [receipts[0].no, receipts[receipts.length - 1].no])
    const idOf = new Map(ids.map((r) => [r.receipt_no, r.id]))
    const rows = receipts.flatMap((r) => r.lines.map((l) => [idOf.get(r.no), l.product.id, 0, l.quantity, l.product.selling_price]))
    await conn.query('INSERT INTO sale_items (sale_id, product_id, batch_id, quantity, unit_price) VALUES ?', [rows])
    await conn.commit()
    items += rows.length
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
  process.stdout.write(`\r${Math.min(start + size, RECEIPTS)} / ${RECEIPTS} receipts`)
}

console.log(`\nAdded ${RECEIPTS} PERF receipts with ${items} sale items. Now run: npm run etl -- --full`)
await pool.end()
