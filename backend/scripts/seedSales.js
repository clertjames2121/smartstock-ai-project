// Adds 30 days of sample SALES HISTORY, so the Forecasting page, the Reports and the Dashboard have something to show in a demo.
// Run once (after seedProducts.js):   node scripts/seedSales.js
// Start over:                         node scripts/seedSales.js --reset
//
// What it does:
// - Every product sells about (its reorder level / 6) units a day, with some ups and downs, and 30% more on Fri, Sat and Sun.
// - It makes the sales of the last 30 days (not today), grouped into receipts of up to 3 products.
// - The receipts are called DEMO-000001, DEMO-000002 ... so they never mix with your real sales (RCP-...).
//   "--reset" deletes only the DEMO receipts. Your real sales are never touched.
// - It does NOT change the stock or the stock history. It only writes the past sales.
// - Every run makes the SAME history (the random numbers always start from the same place), so a demo can be repeated.
import { pool } from '../src/db.js'

const DAYS = 30 // how many days back (yesterday is day 1)
const reset = process.argv.includes('--reset')

// A tiny random number generator that always starts from the same number (0 up to, but not including, 1).
let seed = 20261206
function random() {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

// Mixes the items of a list into a random order.
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
}

const money = (n) => Math.round(n * 100) / 100

// 1. "--reset" removes the old demo receipts first (their items go with them).
if (reset) {
  const [deleted] = await pool.query("DELETE FROM sales WHERE receipt_no LIKE 'DEMO-%'")
  console.log(`Removed ${deleted.affectedRows} demo receipt(s).`)
} else {
  const [[existing]] = await pool.query("SELECT COUNT(*) AS n FROM sales WHERE receipt_no LIKE 'DEMO-%'")
  if (existing.n > 0) {
    console.log(`Demo sales already exist (${existing.n} receipts). Run with --reset to make them again.`)
    await pool.end()
    process.exit(0)
  }
}

// 2. The products, and the batch each product's sales will point to (its earliest-expiring one, if it has any).
const [products] = await pool.query('SELECT id, name, selling_price, reorder_level FROM products ORDER BY id')
if (products.length === 0) {
  console.log('No products found. Run "node scripts/seedProducts.js" first.')
  await pool.end()
  process.exit(0)
}
const [batches] = await pool.query('SELECT id, product_id FROM batches ORDER BY expiry_date ASC, id ASC')
const batchOf = new Map()
for (const b of batches) if (!batchOf.has(b.product_id)) batchOf.set(b.product_id, b.id)

// 3. What weekday is each day? (Worked out in UTC from the database's date, so the computer's time zone cannot shift it.)
const [[{ today }]] = await pool.query('SELECT CURDATE() AS today')
const [y, m, d] = String(today).slice(0, 10).split('-').map(Number)
const weekdayOf = (daysAgo) => new Date(Date.UTC(y, m - 1, d - daysAgo)).getUTCDay() // 0 = Sunday ... 6 = Saturday

// 4. Save everything in one go (all or nothing).
const conn = await pool.getConnection()
let receipts = 0
let units = 0
try {
  await conn.beginTransaction()

  for (let daysAgo = DAYS; daysAgo >= 1; daysAgo--) {
    const weekday = weekdayOf(daysAgo)
    const busy = weekday === 5 || weekday === 6 || weekday === 0 ? 1.3 : 1 // Fri, Sat, Sun

    // How many units of each product were sold that day.
    const lines = []
    for (const p of products) {
      const usual = Math.max(1, p.reorder_level / 6)
      const quantity = Math.round(usual * busy * (0.6 + 0.8 * random())) // between 60% and 140% of usual
      if (quantity > 0) lines.push({ product: p, quantity })
    }

    // Put the products in a random order and give every 3 products one receipt.
    shuffle(lines)
    for (let start = 0; start < lines.length; start += 3) {
      const items = lines.slice(start, start + 3)
      const subtotal = money(items.reduce((sum, i) => sum + i.quantity * Number(i.product.selling_price), 0))
      const cash = Math.ceil(subtotal / 50) * 50 // the customer pays with the next 50 peso bill or more
      const minutes = 8 * 60 + Math.floor(random() * 12 * 60) // a time between 08:00 and 19:59

      receipts++
      const receiptNo = 'DEMO-' + String(receipts).padStart(6, '0')
      const [sale] = await conn.query(
        `INSERT INTO sales (receipt_no, subtotal, discount, total, cash_received, change_due, created_at)
         VALUES (?, ?, 0, ?, ?, ?, DATE_ADD(DATE_SUB(CURDATE(), INTERVAL ? DAY), INTERVAL ? MINUTE))`,
        [receiptNo, subtotal, subtotal, cash, money(cash - subtotal), daysAgo, minutes]
      )
      for (const item of items) {
        units += item.quantity
        await conn.query(
          'INSERT INTO sale_items (sale_id, product_id, batch_id, quantity, unit_price) VALUES (?, ?, ?, ?, ?)',
          [sale.insertId, item.product.id, batchOf.get(item.product.id) ?? 0, item.quantity, item.product.selling_price]
        )
      }
    }
  }

  await conn.commit()
} catch (error) {
  await conn.rollback()
  throw error
} finally {
  conn.release()
}

console.log(`Demo sales: ${receipts} receipt(s), ${units} unit(s) sold over the last ${DAYS} days. Stock levels were not changed.`)
await pool.end()
