// Tests for the Forecasting API (/api/forecast).
//
// Run them from the backend folder:   npm test
// (MySQL must be running. No extra packages are needed: this uses Node's built-in test runner.)
//
// SAFETY: the tests use their OWN database called "smartstock_test_forecast". It is deleted and rebuilt from
// schema.sql every run. Your real "smartstock" database is never touched.
//
// How it works: the real server (src/server.js) is started as a child process on port 4397,
// pointed at the test database, and every check is a real HTTP request to it.
import 'dotenv/config'
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'
import bcrypt from 'bcryptjs'

const TEST_DB = 'smartstock_test_forecast' // fixed on purpose: never read from .env
const PORT = '4397'
const BASE = `http://127.0.0.1:${PORT}/api`
const backendDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

let server // the child process
let db // a connection used to prepare test data
let adminToken
let staffToken
let today // today's date in the database, 'YYYY-MM-DD'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function request(url, token) {
  const res = await fetch(BASE + url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  return { status: res.status, body: await res.json() }
}
const asAdmin = (url) => request(url, adminToken)

async function login(username, password) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  assert.equal(res.status, 200, `login as ${username} failed`)
  return (await res.json()).token
}

function startServer() {
  return new Promise((resolve, reject) => {
    server = spawn(process.execPath, ['src/server.js'], {
      cwd: backendDir,
      // These values win over backend/.env, so the server uses the TEST database.
      env: { ...process.env, PORT, DB_NAME: TEST_DB },
    })
    let output = ''
    const onData = (chunk) => {
      output += chunk
      if (output.includes('API running')) resolve()
    }
    server.stdout.on('data', onData)
    server.stderr.on('data', onData)
    server.on('exit', (code) => reject(new Error(`Server stopped (code ${code}):\n${output}`)))
    setTimeout(() => reject(new Error(`Server did not start in time:\n${output}`)), 15000)
  })
}

// The date `daysAgo` days before `from` ('YYYY-MM-DD'), worked out in UTC so the time zone never matters.
function dateBefore(from, daysAgo) {
  const [y, m, d] = from.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d - daysAgo)).toISOString().slice(0, 10)
}

// Finds one product's row in the forecast answer.
const row = (body, name) => body.products.find((p) => p.name === name)

// ---------------------------------------------------------------------------
// Test data. Stock dates and sale dates are relative to today (CURDATE), so the expected numbers never change.
//
//   Product  cost  price  reorder  batches (quantity, expires in)
//   Water     10    20     20      A: 20 (+10 days)   B: 100 (+200 days)
//   Milk      55    75     10      expired 8 (-2 days)   M1: 5 (+3 days)   M2: 20 (+20 days)
//   Bread     30    45      5      6 (+40 days)
//   Rice      40    60     10      50 (+30 days), plus one EMPTY batch (quantity 0) that must be ignored
//   Soda      10    20     12      no batches at all
//   Sugar     20    35     10      40 (+60 days)
//
//   Units sold (every sale has ONE product; "d" = days ago, d 0 = today)
//   Water  d0-6: 4 each (28)   d7-13: 2 each (14)   d14-22: 2 each (18)               = 60
//   Milk   d0-24: 1 each (25)  d26: 2   d27-29: 1 each (3)       (d25 has NO sale)   = 30
//   Bread  d0-4: 6 each (30)   d7-10: 5 each (20)   d14-21: 5 each (40)              = 90
//   Rice   d0: 5   d10: 5   d20: 5                                                   = 15
//   Sugar  d40: 5   (outside the 30-day window, so it must NOT be counted)
//   Soda   never sold
//   The shop's first sale is 40 days ago, so the full 30 days are used for the average.
// ---------------------------------------------------------------------------
const PRODUCTS = { WATER: 1, MILK: 2, BREAD: 3, RICE: 4, SODA: 5, SUGAR: 6 }
const PRICE = { 1: 20, 2: 75, 3: 45, 4: 60, 5: 20, 6: 35 }
const FIRST_BATCH = { 1: 1, 2: 3, 3: 6, 4: 7, 6: 9 } // the batch id each sale item points to

function buildSchedule() {
  const list = []
  const add = (productId, daysAgo, quantity) => list.push({ productId, daysAgo, quantity })
  for (let d = 0; d <= 6; d++) add(PRODUCTS.WATER, d, 4)
  for (let d = 7; d <= 13; d++) add(PRODUCTS.WATER, d, 2)
  for (let d = 14; d <= 22; d++) add(PRODUCTS.WATER, d, 2)
  for (let d = 0; d <= 24; d++) add(PRODUCTS.MILK, d, 1)
  add(PRODUCTS.MILK, 26, 2)
  for (let d = 27; d <= 29; d++) add(PRODUCTS.MILK, d, 1)
  for (let d = 0; d <= 4; d++) add(PRODUCTS.BREAD, d, 6)
  for (let d = 7; d <= 10; d++) add(PRODUCTS.BREAD, d, 5)
  for (let d = 14; d <= 21; d++) add(PRODUCTS.BREAD, d, 5)
  for (const d of [0, 10, 20]) add(PRODUCTS.RICE, d, 5)
  add(PRODUCTS.SUGAR, 40, 5)
  return list
}
const schedule = buildSchedule()
let nextSaleId = 1

// Saves one sale with one item, made at 10:00 on the day `daysAgo` days ago.
async function insertSale({ productId, daysAgo, quantity }) {
  const id = nextSaleId++
  const total = PRICE[productId] * quantity
  await db.query(
    `INSERT INTO sales (id, receipt_no, subtotal, discount, total, cash_received, change_due, created_at)
     VALUES (?, ?, ?, 0, ?, ?, 0, DATE_ADD(DATE_SUB(CURDATE(), INTERVAL ? DAY), INTERVAL 10 HOUR))`,
    [id, `RCP-${String(id).padStart(6, '0')}`, total, total, total, daysAgo]
  )
  await db.query(
    'INSERT INTO sale_items (sale_id, product_id, batch_id, quantity, unit_price) VALUES (?, ?, ?, ?, ?)',
    [id, productId, FIRST_BATCH[productId], quantity, PRICE[productId]]
  )
}

async function seed() {
  const hash = await bcrypt.hash('test-pass', 4)
  await db.query('INSERT INTO admin (username, password_hash, name, role) VALUES (?, ?, ?, ?), (?, ?, ?, ?)', [
    'owner@test.com', hash, 'Test Owner', 'admin',
    'staff@test.com', hash, 'Test Staff', 'staff',
  ])

  await db.query(
    `INSERT INTO products (id, name, sku, category, cost_price, selling_price, reorder_level) VALUES
     (1, 'Water', 'WATER', 'Drinks', 10, 20, 20),
     (2, 'Milk',  'MILK',  'Dairy',  55, 75, 10),
     (3, 'Bread', 'BREAD', 'Bakery', 30, 45, 5),
     (4, 'Rice',  'RICE',  NULL,     40, 60, 10),
     (5, 'Soda',  'SODA',  'Drinks', 10, 20, 12),
     (6, 'Sugar', 'SUGAR', 'Pantry', 20, 35, 10)`
  )
  await db.query(
    `INSERT INTO batches (id, product_id, batch_code, quantity, expiry_date) VALUES
     (1, 1, 'W-A',      20,  DATE_ADD(CURDATE(), INTERVAL 10 DAY)),
     (2, 1, 'W-B',     100,  DATE_ADD(CURDATE(), INTERVAL 200 DAY)),
     (3, 2, 'M-1',       5,  DATE_ADD(CURDATE(), INTERVAL 3 DAY)),
     (4, 2, 'M-2',      20,  DATE_ADD(CURDATE(), INTERVAL 20 DAY)),
     (5, 2, 'M-OLD',     8,  DATE_SUB(CURDATE(), INTERVAL 2 DAY)),
     (6, 3, 'B-1',       6,  DATE_ADD(CURDATE(), INTERVAL 40 DAY)),
     (7, 4, 'R-1',      50,  DATE_ADD(CURDATE(), INTERVAL 30 DAY)),
     (8, 4, 'R-EMPTY',   0,  DATE_ADD(CURDATE(), INTERVAL 10 DAY)),
     (9, 6, 'S-1',      40,  DATE_ADD(CURDATE(), INTERVAL 60 DAY))`
  )
  for (const sale of schedule) await insertSale(sale)

  const [[{ d }]] = await db.query('SELECT CURDATE() AS d')
  today = String(d).slice(0, 10)
}

before(async () => {
  for (const name of ['DB_HOST', 'DB_USER', 'JWT_SECRET']) {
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
  // Rebuild the test database from the real schema.sql (minus its own CREATE DATABASE / USE lines).
  const schema = readFileSync(path.join(backendDir, 'schema.sql'), 'utf8')
    .replace(/CREATE DATABASE IF NOT EXISTS smartstock;/i, '')
    .replace(/USE smartstock;/i, '')
  await db.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\`; CREATE DATABASE \`${TEST_DB}\`; USE \`${TEST_DB}\`;`)
  await db.query(schema)
  await seed()

  await startServer()
  adminToken = await login('owner@test.com', 'test-pass')
  staffToken = await login('staff@test.com', 'test-pass')
})

after(async () => {
  if (server) server.kill()
  if (db) {
    await db.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\``)
    await db.end()
  }
})

// ---------------------------------------------------------------------------
// Access control
// ---------------------------------------------------------------------------
describe('access control', () => {
  test('without a token is 401', async () => {
    assert.equal((await request('/forecast')).status, 401)
  })
  test('with a broken token is 401', async () => {
    assert.equal((await request('/forecast', 'not-a-real-token')).status, 401)
  })
  test('for staff is 403 (admin only)', async () => {
    assert.equal((await request('/forecast', staffToken)).status, 403)
  })
  test('for admin is 200', async () => {
    assert.equal((await asAdmin('/forecast')).status, 200)
  })
  test('an unknown forecast address is 404', async () => {
    assert.equal((await asAdmin('/forecast/nope')).status, 404)
  })
})

// ---------------------------------------------------------------------------
// The default forecast: the last 30 days
// ---------------------------------------------------------------------------
describe('GET /forecast (default 30 days)', () => {
  test('the rules and the amount of history used are reported', async () => {
    const { body } = await asAdmin('/forecast')
    assert.deepEqual(body.assumptions, {
      windowDays: 30,
      historyDays: 30, // the first sale was 40 days ago, so the whole 30 days count
      coverDays: 14,
      safetyDays: 3,
      criticalDays: 3,
      soonDays: 7,
      expirySoonDays: 7,
      expiryWarningDays: 30,
    })
    assert.equal(body.hasSalesData, true)
  })

  test('summary numbers are exact', async () => {
    const { body } = await asAdmin('/forecast')
    assert.deepEqual(body.summary, {
      products: 6,
      unitsSold: 195, // 60 + 30 + 90 + 15 (Sugar sold 40 days ago is outside the window)
      averageDailyUnits: 6.5,
      outOfStock: 1, // Soda
      stockoutRisk: 1, // Bread
      needReorder: 2, // Bread and Soda
      productsAtExpiryRisk: 3, // Milk, Rice and Sugar
      unitsAtRisk: 80, // 5 + 35 + 40
      costAtRisk: 2475, // 5 x 55 + 35 x 40 + 40 x 20
      expiredUnits: 8,
    })
  })

  test('Water: fast seller, plenty of stock, nothing expires', async () => {
    const water = row((await asAdmin('/forecast')).body, 'Water')
    assert.equal(water.unitsSold, 60)
    assert.equal(water.avgDaily, 2)
    assert.equal(water.trendPct, 100) // 28 units in the last 7 days vs 14 in the 7 days before
    assert.equal(water.forecast7, 14)
    assert.equal(water.forecast30, 60)
    assert.equal(water.sellableStock, 120)
    assert.equal(water.daysLeft, 60) // 120 / 2
    assert.equal(water.stockoutRisk, 'ok')
    assert.equal(water.suggestedReorder, 0) // target max(2 x 17, 20 = reorder level) = 34, and 120 is already more
    assert.equal(water.expiryRisk, 'none')
    assert.equal(water.unitsAtRisk, 0)
  })

  test('Milk: expired stock is not sellable, and expiring batches are found (earliest expiry sold first)', async () => {
    const milk = row((await asAdmin('/forecast')).body, 'Milk')
    assert.equal(milk.avgDaily, 1)
    assert.equal(milk.trendPct, 0)
    assert.equal(milk.sellableStock, 25) // the 8 expired units are NOT counted
    assert.equal(milk.expiredUnits, 8)
    assert.equal(milk.daysLeft, 25)
    assert.equal(milk.stockoutRisk, 'ok')
    // M-1 (5 units, 3 days): 3 days of sales = 3 units, so 2 are at risk.
    // M-2 (20 units, 20 days): 20 days of sales = 20, but 3 already went to M-1, so 17 sell and 3 are at risk.
    assert.equal(milk.unitsAtRisk, 5)
    assert.equal(milk.costAtRisk, 275)
    assert.equal(milk.expiryRisk, 'high') // the first at-risk batch expires within 7 days
    assert.deepEqual(milk.riskBatches.map((b) => [b.batchCode, b.quantity, b.daysLeft, b.unitsAtRisk]), [
      ['M-1', 5, 3, 2],
      ['M-2', 20, 20, 3],
    ])
    assert.equal(milk.riskBatches[0].expiryDate, dateBefore(today, -3))
  })

  test('Bread: runs out in 2 days, so it is critical and a big reorder is suggested', async () => {
    const bread = row((await asAdmin('/forecast')).body, 'Bread')
    assert.equal(bread.avgDaily, 3)
    assert.equal(bread.trendPct, 50) // 30 vs 20
    assert.equal(bread.daysLeft, 2) // 6 / 3
    assert.equal(bread.stockoutRisk, 'critical')
    assert.equal(bread.suggestedReorder, 45) // 3 x (14 + 3) = 51 wanted, minus 6 in stock
    assert.equal(bread.expiryRisk, 'none')
  })

  test('Rice: slow seller with stock that will not all sell before it expires (empty batches are ignored)', async () => {
    const rice = row((await asAdmin('/forecast')).body, 'Rice')
    assert.equal(rice.avgDaily, 0.5)
    assert.equal(rice.forecast7, 4) // 3.5 rounds up
    assert.equal(rice.forecast30, 15)
    assert.equal(rice.sellableStock, 50)
    assert.equal(rice.daysLeft, 100)
    assert.equal(rice.suggestedReorder, 0)
    assert.equal(rice.unitsAtRisk, 35) // 30 days x 0.5 = 15 sell, 35 do not
    assert.equal(rice.expiryRisk, 'medium') // expires in 30 days
    assert.equal(rice.riskBatches.length, 1)
  })

  test('Soda: out of stock, and the product reorder level decides the suggested quantity', async () => {
    const soda = row((await asAdmin('/forecast')).body, 'Soda')
    assert.equal(soda.sellableStock, 0)
    assert.equal(soda.unitsSold, 0)
    assert.equal(soda.daysLeft, null) // no sales, so we cannot say
    assert.equal(soda.stockoutRisk, 'out')
    assert.equal(soda.suggestedReorder, 12) // no sales, so the target is the reorder level (12)
    assert.equal(soda.expiryRisk, 'none')
  })

  test('Sugar: a sale older than the window is not counted, and unsold stock is an expiration risk', async () => {
    const sugar = row((await asAdmin('/forecast')).body, 'Sugar')
    assert.equal(sugar.unitsSold, 0)
    assert.equal(sugar.stockoutRisk, 'none') // stock but no sales: nothing to predict
    assert.equal(sugar.daysLeft, null)
    assert.equal(sugar.unitsAtRisk, 40)
    assert.equal(sugar.costAtRisk, 800)
    assert.equal(sugar.expiryRisk, 'low') // expires in 60 days
  })

  test('fast movers (highest daily sales first) and slow movers (lowest, with stock, not already fast)', async () => {
    const { body } = await asAdmin('/forecast')
    assert.deepEqual(body.fastMoving.map((p) => [p.name, p.avgDaily]), [
      ['Bread', 3], ['Water', 2], ['Milk', 1], ['Rice', 0.5],
    ])
    assert.deepEqual(body.slowMoving.map((p) => [p.name, p.avgDaily, p.sellableStock]), [['Sugar', 0, 40]])
  })

  test('daily chart data: one row per day, oldest first, zeros for days without sales', async () => {
    const { body } = await asAdmin('/forecast')
    assert.equal(body.daily.length, 30)
    assert.equal(body.daily[29].day, today)
    assert.equal(body.daily[0].day, dateBefore(today, 29))

    // Worked out again from the test data, with no help from the server.
    const expected = {}
    for (let d = 29; d >= 0; d--) expected[dateBefore(today, d)] = 0
    for (const sale of schedule) {
      if (sale.daysAgo <= 29) expected[dateBefore(today, sale.daysAgo)] += sale.quantity
    }
    assert.deepEqual(body.daily, Object.entries(expected).map(([day, units]) => ({ day, units })))

    assert.equal(body.daily.reduce((sum, d) => sum + d.units, 0), 195)
    assert.equal(body.daily[29].units, 16) // today: Water 4 + Milk 1 + Bread 6 + Rice 5
    assert.equal(body.daily.find((d) => d.day === dateBefore(today, 25)).units, 0) // nobody sold anything that day
  })

  test('every number is a real number (not text), or null when it cannot be worked out', async () => {
    const { body } = await asAdmin('/forecast')
    for (const p of body.products) {
      for (const key of ['sellableStock', 'expiredUnits', 'reorderLevel', 'unitsSold', 'avgDaily', 'forecast7', 'forecast30', 'suggestedReorder', 'unitsAtRisk', 'costAtRisk']) {
        assert.equal(typeof p[key], 'number', `${p.name}.${key}`)
      }
      for (const key of ['daysLeft', 'trendPct']) {
        assert.ok(p[key] === null || typeof p[key] === 'number', `${p.name}.${key}`)
      }
    }
    for (const value of Object.values(body.summary)) assert.equal(typeof value, 'number')
  })

  test('the 30-day numbers agree with each other', async () => {
    const { body } = await asAdmin('/forecast')
    assert.equal(body.summary.unitsSold, body.products.reduce((sum, p) => sum + p.unitsSold, 0))
    assert.equal(body.summary.unitsAtRisk, body.products.reduce((sum, p) => sum + p.riskBatches.reduce((s, b) => s + b.unitsAtRisk, 0), 0))
  })
})

// ---------------------------------------------------------------------------
// Choosing a different number of days
// ---------------------------------------------------------------------------
describe('GET /forecast?days=', () => {
  test('7 days: only the last 7 days of sales are used', async () => {
    const { status, body } = await asAdmin('/forecast?days=7')
    assert.equal(status, 200)
    assert.equal(body.assumptions.windowDays, 7)
    assert.equal(body.assumptions.historyDays, 7)
    assert.equal(body.summary.unitsSold, 70) // Water 28 + Milk 7 + Bread 30 + Rice 5
    assert.equal(body.daily.length, 7)

    const water = row(body, 'Water')
    assert.equal(water.avgDaily, 4)
    assert.equal(water.daysLeft, 30) // 120 / 4

    const bread = row(body, 'Bread')
    assert.equal(bread.avgDaily, 4.29) // 30 / 7 rounded
    assert.equal(bread.forecast7, 30)
    assert.equal(bread.forecast30, 129)
    assert.equal(bread.daysLeft, 1.4) // 6 / (30 / 7)
    assert.equal(bread.suggestedReorder, 67) // ceil(30 x 17 / 7) = 73, minus 6

    const rice = row(body, 'Rice')
    assert.equal(rice.avgDaily, 0.71)
    assert.equal(rice.unitsAtRisk, 29) // 30 days x 5/7 = 21.4, so 21 sell (rounded down) and 29 do not
  })

  test('the trend does not depend on the chosen window (it always compares 7 days with the 7 before)', async () => {
    assert.equal(row((await asAdmin('/forecast?days=7')).body, 'Water').trendPct, 100)
    assert.equal(row((await asAdmin('/forecast?days=90')).body, 'Water').trendPct, 100)
  })

  test('90 days: history is limited by the first sale (41 days ago), not by 90', async () => {
    const { body } = await asAdmin('/forecast?days=90')
    assert.equal(body.assumptions.windowDays, 90)
    assert.equal(body.assumptions.historyDays, 41)
    assert.equal(body.summary.unitsSold, 200) // now Sugar's 5 units count too
    assert.equal(body.daily.length, 41)
  })

  test('bad values are rejected with 400', async () => {
    for (const bad of ['6', '91', '0', '-7', '1.5', 'abc', '', '7;DROP TABLE sales', '0x10']) {
      const { status, body } = await asAdmin(`/forecast?days=${encodeURIComponent(bad)}`)
      assert.equal(status, 400, `days=${bad}`)
      assert.ok(body.error.includes('days'), `days=${bad}`)
    }
    // two values at once is also not a number
    assert.equal((await asAdmin('/forecast?days=7&days=8')).status, 400)
  })

  test('a SQL-injection attempt is rejected and the data is still there', async () => {
    await asAdmin("/forecast?days=7);DROP TABLE sales;--")
    const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM sales')
    assert.equal(n, schedule.length)
  })

  test('the boundaries 7 and 90 are allowed', async () => {
    assert.equal((await asAdmin('/forecast?days=7')).status, 200)
    assert.equal((await asAdmin('/forecast?days=90')).status, 200)
  })
})

// ---------------------------------------------------------------------------
// Live data (nothing is saved or cached)
// ---------------------------------------------------------------------------
describe('live data', () => {
  test('new stock changes the forecast straight away', async () => {
    await db.query("INSERT INTO batches (product_id, batch_code, quantity, expiry_date) VALUES (5, 'SODA-1', 30, DATE_ADD(CURDATE(), INTERVAL 90 DAY))")
    try {
      const soda = row((await asAdmin('/forecast')).body, 'Soda')
      assert.equal(soda.sellableStock, 30)
      assert.equal(soda.stockoutRisk, 'none')
      assert.equal(soda.suggestedReorder, 0)
      assert.equal(soda.unitsAtRisk, 30) // it does not sell, so it will expire
      assert.equal(soda.expiryRisk, 'low')
    } finally {
      await db.query("DELETE FROM batches WHERE batch_code = 'SODA-1'")
    }
    assert.equal(row((await asAdmin('/forecast')).body, 'Soda').stockoutRisk, 'out')
  })

  test('a new sale changes the forecast straight away', async () => {
    await insertSale({ productId: PRODUCTS.WATER, daysAgo: 0, quantity: 30 })
    try {
      const water = row((await asAdmin('/forecast')).body, 'Water')
      assert.equal(water.unitsSold, 90)
      assert.equal(water.avgDaily, 3)
    } finally {
      await db.query('DELETE FROM sales WHERE id = ?', [nextSaleId - 1])
    }
    assert.equal(row((await asAdmin('/forecast')).body, 'Water').unitsSold, 60)
  })

  test('only a product with nothing sellable on the shelf is marked \"out\"', async () => {
    const { body } = await asAdmin('/forecast')
    const outNames = body.products.filter((p) => p.stockoutRisk === 'out').map((p) => p.name)
    assert.deepEqual(outNames, ['Soda'])
  })
})

// ---------------------------------------------------------------------------
// A new shop, and shops without sales
// These tests change the TEST database (never the real one), so they run last, in this order.
// ---------------------------------------------------------------------------
describe('a shop that started selling only 4 days ago', () => {
  test('the average only counts the days since the first sale, and there is no trend yet', async () => {
    // Keep only the sales of the last 4 days (day 0, 1, 2 and 3).
    await db.query('DELETE FROM sales WHERE created_at < DATE_SUB(CURDATE(), INTERVAL 3 DAY)')
    const { body } = await asAdmin('/forecast') // the window is 30 days
    assert.equal(body.assumptions.windowDays, 30)
    assert.equal(body.assumptions.historyDays, 4)
    assert.equal(body.daily.length, 4)

    assert.equal(row(body, 'Water').avgDaily, 4) // 16 units / 4 days (NOT 16 / 30)
    assert.equal(row(body, 'Bread').avgDaily, 6) // 24 / 4
    assert.equal(row(body, 'Bread').daysLeft, 1) // 6 / 6
    assert.equal(row(body, 'Rice').avgDaily, 1.25) // 5 / 4
    assert.equal(body.summary.unitsSold, 49)
    assert.equal(body.summary.averageDailyUnits, 12.25)
    for (const p of body.products) assert.equal(p.trendPct, null, `${p.name} trend`)
  })
})

describe('a shop with no sales in the chosen days', () => {
  test('only an old sale exists: no forecast numbers, no made-up expiration risk', async () => {
    await db.query('DELETE FROM sales')
    await insertSale({ productId: PRODUCTS.SUGAR, daysAgo: 40, quantity: 5 })
    const { status, body } = await asAdmin('/forecast')
    assert.equal(status, 200)
    assert.equal(body.hasSalesData, false)
    assert.equal(body.assumptions.historyDays, 30)
    assert.equal(body.summary.unitsSold, 0)
    assert.equal(body.summary.unitsAtRisk, 0)
    assert.equal(body.daily.length, 30)
    assert.ok(body.daily.every((d) => d.units === 0))
    assert.deepEqual(body.fastMoving, [])
    assert.deepEqual(body.slowMoving, [])
    for (const p of body.products) assert.equal(p.expiryRisk, 'unknown', `${p.name} expiry risk`)
  })

  test('no sales at all: products and stock are still listed, with zeros instead of errors', async () => {
    await db.query('DELETE FROM sales')
    const { status, body } = await asAdmin('/forecast')
    assert.equal(status, 200)
    assert.equal(body.hasSalesData, false)
    assert.equal(body.assumptions.historyDays, 0)
    assert.deepEqual(body.daily, [])
    assert.equal(body.summary.products, 6)
    assert.equal(body.summary.averageDailyUnits, 0)
    assert.equal(body.summary.outOfStock, 1)

    const water = row(body, 'Water')
    assert.equal(water.avgDaily, 0)
    assert.equal(water.forecast7, 0)
    assert.equal(water.daysLeft, null)
    assert.equal(water.stockoutRisk, 'none')
    assert.equal(water.expiryRisk, 'unknown')
    assert.equal(water.unitsAtRisk, 0)
    // The reorder level still works without any sales: Soda has 0 in stock and a reorder level of 12.
    assert.equal(row(body, 'Soda').suggestedReorder, 12)
  })
})

describe('with no data at all', () => {
  test('the forecast still answers 200 with zeros and empty lists', async () => {
    // This block runs last on purpose: it empties the TEST database (never the real one).
    await db.query('SET FOREIGN_KEY_CHECKS = 0')
    await db.query('DELETE FROM sale_items; DELETE FROM sales; DELETE FROM batches; DELETE FROM products')
    await db.query('SET FOREIGN_KEY_CHECKS = 1')

    const { status, body } = await asAdmin('/forecast')
    assert.equal(status, 200)
    assert.equal(body.hasSalesData, false)
    assert.deepEqual(body.products, [])
    assert.deepEqual(body.daily, [])
    assert.deepEqual(body.fastMoving, [])
    assert.deepEqual(body.slowMoving, [])
    assert.deepEqual(body.summary, {
      products: 0, unitsSold: 0, averageDailyUnits: 0, outOfStock: 0, stockoutRisk: 0,
      needReorder: 0, productsAtExpiryRisk: 0, unitsAtRisk: 0, costAtRisk: 0, expiredUnits: 0,
    })
  })
})
