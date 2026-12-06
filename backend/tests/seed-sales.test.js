// Tests for the demo sales script (scripts/seedSales.js).
//
// Run them from the backend folder:   npm test
// (MySQL must be running. No extra packages are needed.)
//
// SAFETY: the tests use their OWN database called "smartstock_test_seed". It is deleted and rebuilt from
// schema.sql every run. Your real "smartstock" database is never touched.
//
// How it works: the real script is started as a child process, pointed at the test database,
// and then the database is checked.
import 'dotenv/config'
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'

const TEST_DB = 'smartstock_test_seed' // fixed on purpose: never read from .env
const backendDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

let db
let today // today's date in the database, 'YYYY-MM-DD'

// Runs "node scripts/seedSales.js [args]" against the TEST database. Returns what it printed.
function runScript(...args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['scripts/seedSales.js', ...args], {
      cwd: backendDir,
      env: { ...process.env, DB_NAME: TEST_DB }, // wins over backend/.env
    })
    let output = ''
    child.stdout.on('data', (chunk) => (output += chunk))
    child.stderr.on('data', (chunk) => (output += chunk))
    child.on('exit', (code) => (code === 0 ? resolve(output) : reject(new Error(`seedSales.js stopped (code ${code}):\n${output}`))))
    setTimeout(() => reject(new Error('seedSales.js did not finish in time')), 30000)
  })
}

const one = async (sql, params = []) => (await db.query(sql, params))[0][0]
const unitsPerProduct = async () =>
  (await db.query('SELECT product_id, SUM(quantity) AS units FROM sale_items GROUP BY product_id ORDER BY product_id'))[0].map((r) => [r.product_id, Number(r.units)])

// Three products: Water (reorder level 60, fast), Bread (30), and Soda (12, slow, and with no batch at all).
async function addProducts() {
  await db.query(
    `INSERT INTO products (id, name, sku, category, cost_price, selling_price, reorder_level) VALUES
     (1, 'Water', 'WATER', 'Drinks', 10, 20, 60),
     (2, 'Bread', 'BREAD', 'Bakery', 30, 45, 30),
     (3, 'Soda',  'SODA',  'Drinks', 10, 20, 12)`
  )
  await db.query(
    `INSERT INTO batches (id, product_id, batch_code, quantity, expiry_date) VALUES
     (1, 1, 'W-LATE',  100, DATE_ADD(CURDATE(), INTERVAL 90 DAY)),
     (2, 1, 'W-EARLY', 100, DATE_ADD(CURDATE(), INTERVAL 20 DAY)),
     (3, 2, 'B-1',      40, DATE_ADD(CURDATE(), INTERVAL 5 DAY))`
  )
}

before(async () => {
  for (const name of ['DB_HOST', 'DB_USER']) {
    assert.ok(process.env[name], `Missing ${name}. Create backend/.env first (copy .env.example).`)
  }
  db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
    dateStrings: true,
  })
  const schema = readFileSync(path.join(backendDir, 'schema.sql'), 'utf8')
    .replace(/CREATE DATABASE IF NOT EXISTS smartstock;/i, '')
    .replace(/USE smartstock;/i, '')
  await db.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\`; CREATE DATABASE \`${TEST_DB}\`; USE \`${TEST_DB}\`;`)
  await db.query(schema)
  today = String((await one('SELECT CURDATE() AS d')).d).slice(0, 10)
})

after(async () => {
  if (db) {
    await db.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\``)
    await db.end()
  }
})

describe('with no products', () => {
  test('it says what to do first and creates nothing', async () => {
    const output = await runScript()
    assert.ok(output.includes('seedProducts.js'))
    assert.equal((await one('SELECT COUNT(*) AS n FROM sales')).n, 0)
  })
})

describe('the first run', () => {
  test('it creates demo receipts and reports how many', async () => {
    await addProducts()
    const output = await runScript()
    const { n } = await one('SELECT COUNT(*) AS n FROM sales')
    assert.ok(n >= 30, `only ${n} receipt(s)`) // at least one receipt a day
    assert.ok(output.includes(`${n} receipt(s)`))
    assert.ok(output.includes('Stock levels were not changed'))
  })

  test('every receipt is called DEMO-000001, DEMO-000002 ... (so none can mix with a real RCP- receipt)', async () => {
    const [rows] = await db.query('SELECT receipt_no FROM sales ORDER BY id')
    assert.ok(rows.every((r, i) => r.receipt_no === 'DEMO-' + String(i + 1).padStart(6, '0')))
  })

  test('the sales are from the last 30 days, never today, and all 30 days have sales', async () => {
    const first = await one('SELECT MIN(DATE(created_at)) AS d FROM sales')
    const last = await one('SELECT MAX(DATE(created_at)) AS d FROM sales')
    assert.equal(first.d, (await one('SELECT DATE_SUB(CURDATE(), INTERVAL 30 DAY) AS d')).d)
    assert.equal(last.d, (await one('SELECT DATE_SUB(CURDATE(), INTERVAL 1 DAY) AS d')).d)
    assert.equal((await one('SELECT COUNT(DISTINCT DATE(created_at)) AS n FROM sales')).n, 30)
    const times = (await db.query('SELECT HOUR(created_at) AS h FROM sales'))[0].map((r) => r.h)
    assert.ok(times.every((h) => h >= 8 && h <= 19), 'sales should be between 08:00 and 19:59')
  })

  test('every receipt adds up: items = subtotal = total, no discount, change = cash - total', async () => {
    const [sales] = await db.query(
      `SELECT s.id, s.subtotal, s.discount, s.total, s.cash_received, s.change_due,
              COALESCE(SUM(si.quantity * si.unit_price), 0) AS items_total, COUNT(si.id) AS items
       FROM sales s LEFT JOIN sale_items si ON si.sale_id = s.id GROUP BY s.id`
    )
    for (const s of sales) {
      assert.equal(Number(s.items_total), Number(s.subtotal), `receipt ${s.id}`)
      assert.equal(Number(s.total), Number(s.subtotal))
      assert.equal(Number(s.discount), 0)
      assert.ok(Number(s.cash_received) >= Number(s.total))
      assert.equal(Number(s.cash_received) % 50, 0)
      assert.equal(Math.round((Number(s.cash_received) - Number(s.total)) * 100) / 100, Number(s.change_due))
      assert.ok(s.items >= 1 && s.items <= 3, `receipt ${s.id} has ${s.items} item(s)`)
    }
  })

  test('items use the real selling price, and point to the earliest-expiring batch (or 0 when a product has none)', async () => {
    const [items] = await db.query('SELECT product_id, batch_id, unit_price FROM sale_items')
    const price = { 1: 20, 2: 45, 3: 20 }
    const batch = { 1: 2, 2: 3, 3: 0 } // Water: W-EARLY (id 2). Bread: B-1. Soda has no batch.
    for (const item of items) {
      assert.equal(Number(item.unit_price), price[item.product_id])
      assert.equal(item.batch_id, batch[item.product_id])
    }
  })

  test('products sell in line with their reorder level: Water (60) > Bread (30) > Soda (12)', async () => {
    const units = Object.fromEntries(await unitsPerProduct())
    assert.ok(units[1] > units[2] && units[2] > units[3], JSON.stringify(units))
    assert.ok(units[3] > 0) // even the slowest product sells something
  })

  test('the stock and the stock history are NOT changed', async () => {
    const [batches] = await db.query('SELECT id, quantity FROM batches ORDER BY id')
    assert.deepEqual(batches.map((b) => [b.id, b.quantity]), [[1, 100], [2, 100], [3, 40]])
    assert.equal((await one('SELECT COUNT(*) AS n FROM stock_movements')).n, 0)
  })
})

describe('running it again', () => {
  test('without --reset it changes nothing and says so', async () => {
    const before = await one('SELECT COUNT(*) AS n, SUM(total) AS t FROM sales')
    const output = await runScript()
    assert.ok(output.includes('already exist'))
    assert.ok(output.includes('--reset'))
    assert.deepEqual(await one('SELECT COUNT(*) AS n, SUM(total) AS t FROM sales'), before)
  })

  test('with --reset it makes exactly the same history again (the demo can be repeated)', async () => {
    const before = { units: await unitsPerProduct(), sales: await one('SELECT COUNT(*) AS n, SUM(total) AS t FROM sales') }
    const output = await runScript('--reset')
    assert.ok(output.includes(`Removed ${before.sales.n} demo receipt(s)`))
    assert.deepEqual(await unitsPerProduct(), before.units)
    assert.deepEqual(await one('SELECT COUNT(*) AS n, SUM(total) AS t FROM sales'), before.sales)
  })

  test('--reset removes ONLY the demo receipts: a real sale stays', async () => {
    const [sale] = await db.query(
      `INSERT INTO sales (receipt_no, subtotal, discount, total, cash_received, change_due) VALUES ('RCP-000999', 20, 0, 20, 50, 30)`
    )
    const insertId = sale.insertId
    await db.query('INSERT INTO sale_items (sale_id, product_id, batch_id, quantity, unit_price) VALUES (?, 1, 2, 1, 20)', [insertId])

    await runScript('--reset')
    const real = await one("SELECT COUNT(*) AS n FROM sales WHERE receipt_no = 'RCP-000999'")
    assert.equal(real.n, 1)
    assert.equal((await one('SELECT COUNT(*) AS n FROM sale_items WHERE sale_id = ?', [insertId])).n, 1)
    assert.ok((await one("SELECT COUNT(*) AS n FROM sales WHERE receipt_no LIKE 'DEMO-%'")).n >= 30) // the demo is rebuilt
  })

  test('the stock is still untouched after all the resets', async () => {
    const [batches] = await db.query('SELECT id, quantity FROM batches ORDER BY id')
    assert.deepEqual(batches.map((b) => [b.id, b.quantity]), [[1, 100], [2, 100], [3, 40]])
  })
})

describe('the weekdays', () => {
  test('Fri, Sat and Sun are busier than Mon to Thu, on average', async () => {
    const [days] = await db.query(
      `SELECT DAYOFWEEK(DATE(s.created_at)) AS dow, DATE(s.created_at) AS day, SUM(si.quantity) AS units
       FROM sales s JOIN sale_items si ON si.sale_id = s.id
       WHERE s.receipt_no LIKE 'DEMO-%' GROUP BY day, dow`
    )
    const average = (list) => list.reduce((sum, d) => sum + Number(d.units), 0) / list.length
    const busy = days.filter((d) => [6, 7, 1].includes(d.dow)) // MySQL: 1 = Sunday, 6 = Friday, 7 = Saturday
    const quiet = days.filter((d) => ![6, 7, 1].includes(d.dow))
    assert.ok(busy.length > 0 && quiet.length > 0)
    assert.ok(average(busy) > average(quiet), `busy ${average(busy)} vs quiet ${average(quiet)}`)
    assert.ok(today) // (today is not part of the demo history)
    assert.ok(days.every((d) => d.day !== today))
  })
})
