// Tests for the Reports API (/api/reports/*).
//
// Run them from the backend folder:   npm test
// (MySQL must be running. No extra packages are needed: this uses Node's built-in test runner.)
//
// SAFETY: the tests use their OWN database called "smartstock_test". It is deleted and rebuilt from
// schema.sql every run. Your real "smartstock" database is never touched.
//
// How it works: the real server (src/server.js) is started as a child process on port 4399,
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

const TEST_DB = 'smartstock_test' // fixed on purpose: never read from .env
const PORT = '4399'
const BASE = `http://127.0.0.1:${PORT}/api`
const backendDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

let server // the child process
let db // a connection used to prepare test data
let adminToken
let staffToken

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

// ---------------------------------------------------------------------------
// Test data. Sale dates are fixed in the past so the expected numbers never change.
// Stock dates are relative to today (CURDATE) so their statuses never change either.
//
//   Product    cost  price  category        batches (qty, expiry)
//   Milk        55    75    Dairy           10 expired (-3 days), 20 expiring soon (+5 days)
//   Bread       30    45    Bakery          4 (+20 days = warning)
//   Rice        40    60    (none)          100 (+90 days = safe), plus two EMPTY batches (qty 0) that must be ignored
//   Soda        10    20    Drinks          no batches
//
//   Sale  Date                  Items                          Sub   Disc  Total
//   1     2025-03-03 10:00      Milk 2, Bread 1                195    15    180
//   2     2025-03-03 23:59:59   Milk 1                          75     0     75   (last second of the day)
//   3     2025-03-05 09:00      Rice 3, Milk 4 (two batches)   480    30    450
//   4     2025-03-09 23:00      Bread 1 (a SUNDAY)              45     0     45
//   5     2025-03-10 12:00      Bread 2 (the next Monday)       90     0     90
//   6     2025-04-02 08:00      Milk 3                         225     0    225
// ---------------------------------------------------------------------------
async function seed() {
  const hash = await bcrypt.hash('test-pass', 4)
  await db.query('INSERT INTO admin (username, password_hash, name, role) VALUES (?, ?, ?, ?), (?, ?, ?, ?)', [
    'owner@test.com', hash, 'Test Owner', 'admin',
    'staff@test.com', hash, 'Test Staff', 'staff',
  ])

  await db.query(
    `INSERT INTO products (id, name, sku, category, cost_price, selling_price, reorder_level) VALUES
     (1, 'Milk',  'MILK', 'Dairy',  55, 75, 15),
     (2, 'Bread', 'BRD',  'Bakery', 30, 45, 5),
     (3, 'Rice',  'RICE', NULL,     40, 60, 10),
     (4, 'Soda',  'SODA', 'Drinks', 10, 20, 5)`
  )
  await db.query(
    `INSERT INTO batches (id, product_id, batch_code, quantity, expiry_date) VALUES
     (1, 1, 'M-OLD',  10,  DATE_SUB(CURDATE(), INTERVAL 3 DAY)),
     (2, 1, 'M-NEW',  20,  DATE_ADD(CURDATE(), INTERVAL 5 DAY)),
     (3, 2, 'B-1',     4,  DATE_ADD(CURDATE(), INTERVAL 20 DAY)),
     (4, 3, 'R-1',   100,  DATE_ADD(CURDATE(), INTERVAL 90 DAY)),
     (5, 3, 'R-EMPTY', 0,  DATE_ADD(CURDATE(), INTERVAL 10 DAY)),
     (6, 3, 'R-GONE',  0,  DATE_SUB(CURDATE(), INTERVAL 10 DAY))`
  )

  const sales = [
    { id: 1, at: '2025-03-03 10:00:00', sub: 195, disc: 15, total: 180, items: [[1, 1, 2, 75], [2, 3, 1, 45]] },
    { id: 2, at: '2025-03-03 23:59:59', sub: 75, disc: 0, total: 75, items: [[1, 2, 1, 75]] },
    { id: 3, at: '2025-03-05 09:00:00', sub: 480, disc: 30, total: 450, items: [[3, 4, 3, 60], [1, 1, 2, 75], [1, 2, 2, 75]] },
    { id: 4, at: '2025-03-09 23:00:00', sub: 45, disc: 0, total: 45, items: [[2, 3, 1, 45]] },
    { id: 5, at: '2025-03-10 12:00:00', sub: 90, disc: 0, total: 90, items: [[2, 3, 2, 45]] },
    { id: 6, at: '2025-04-02 08:00:00', sub: 225, disc: 0, total: 225, items: [[1, 2, 3, 75]] },
  ]
  for (const s of sales) {
    await db.query(
      'INSERT INTO sales (id, receipt_no, subtotal, discount, total, cash_received, change_due, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)',
      [s.id, `RCP-${String(s.id).padStart(6, '0')}`, s.sub, s.disc, s.total, s.total, s.at]
    )
    // item = [productId, batchId, quantity, unitPrice]
    for (const [productId, batchId, quantity, unitPrice] of s.items) {
      await db.query(
        'INSERT INTO sale_items (sale_id, product_id, batch_id, quantity, unit_price) VALUES (?, ?, ?, ?, ?)',
        [s.id, productId, batchId, quantity, unitPrice]
      )
    }
  }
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
  const urls = ['/reports/sales', '/reports/best-sellers', '/reports/inventory']

  for (const url of urls) {
    test(`${url} without a token is 401`, async () => {
      assert.equal((await request(url)).status, 401)
    })
    test(`${url} with a broken token is 401`, async () => {
      assert.equal((await request(url, 'not-a-real-token')).status, 401)
    })
    test(`${url} for staff is 403 (admin only)`, async () => {
      assert.equal((await request(url, staffToken)).status, 403)
    })
    test(`${url} for admin is 200`, async () => {
      assert.equal((await asAdmin(url)).status, 200)
    })
  }

  test('an unknown report is 404', async () => {
    assert.equal((await asAdmin('/reports/nope')).status, 404)
  })
})

// ---------------------------------------------------------------------------
// Sales and revenue
// ---------------------------------------------------------------------------
describe('GET /reports/sales', () => {
  test('all time: summary numbers are exact', async () => {
    const { status, body } = await asAdmin('/reports/sales')
    assert.equal(status, 200)
    assert.deepEqual(body.range, { from: '', to: '' })
    assert.deepEqual(body.summary, {
      transactions: 6,
      unitsSold: 17, // 3 + 1 + 7 + 1 + 2 + 3
      grossSales: 1110, // before discounts
      discounts: 45,
      revenue: 1065, // 1110 - 45 (NOT inflated by the number of item rows)
      cost: 790, // Milk 10 x 55 + Bread 4 x 30 + Rice 3 x 40
      grossProfit: 275, // 1065 - 790
      averageSale: 177.5, // 1065 / 6
    })
  })

  test('the numbers are real numbers, not text', async () => {
    const { body } = await asAdmin('/reports/sales')
    for (const value of Object.values(body.summary)) assert.equal(typeof value, 'number')
    for (const row of body.series.daily) {
      assert.equal(typeof row.revenue, 'number')
      assert.equal(typeof row.transactions, 'number')
    }
    for (const t of body.transactions) {
      assert.equal(typeof t.total, 'number')
      assert.equal(typeof t.items, 'number')
    }
  })

  test('revenue equals gross sales minus discounts', async () => {
    const { body } = await asAdmin('/reports/sales')
    assert.equal(body.summary.revenue, body.summary.grossSales - body.summary.discounts)
  })

  test('a date range includes both the first and the last day completely', async () => {
    const { body } = await asAdmin('/reports/sales?from=2025-03-03&to=2025-03-05')
    assert.deepEqual(body.summary, {
      transactions: 3,
      unitsSold: 11,
      grossSales: 750,
      discounts: 45,
      revenue: 705,
      cost: 535, // Milk 7 x 55 + Bread 1 x 30 + Rice 3 x 40
      grossProfit: 170,
      averageSale: 235,
    })
  })

  test('a single day includes a sale made at 23:59:59', async () => {
    const { body } = await asAdmin('/reports/sales?from=2025-03-03&to=2025-03-03')
    assert.equal(body.summary.transactions, 2)
    assert.equal(body.summary.revenue, 255)
    assert.equal(body.summary.cost, 195) // Milk 3 x 55 + Bread 1 x 30
    assert.equal(body.summary.grossProfit, 60)
  })

  test('only "from" or only "to" works', async () => {
    const fromOnly = await asAdmin('/reports/sales?from=2025-04-01')
    assert.equal(fromOnly.body.summary.transactions, 1)
    assert.equal(fromOnly.body.summary.revenue, 225)
    const toOnly = await asAdmin('/reports/sales?to=2025-03-03')
    assert.equal(toOnly.body.summary.transactions, 2)
    assert.equal(toOnly.body.summary.revenue, 255)
  })

  test('empty "from" and "to" mean all time', async () => {
    const { body } = await asAdmin('/reports/sales?from=&to=')
    assert.equal(body.summary.transactions, 6)
  })

  test('a range with no sales gives zeros and empty lists (not an error)', async () => {
    const { status, body } = await asAdmin('/reports/sales?from=2024-01-01&to=2024-01-31')
    assert.equal(status, 200)
    assert.deepEqual(body.summary, {
      transactions: 0, unitsSold: 0, grossSales: 0, discounts: 0, revenue: 0, cost: 0, grossProfit: 0, averageSale: 0,
    })
    assert.deepEqual(body.series, { daily: [], weekly: [], monthly: [] })
    assert.deepEqual(body.transactions, [])
  })

  test('daily series: one row per day with sales, oldest first', async () => {
    const { body } = await asAdmin('/reports/sales')
    assert.deepEqual(body.series.daily, [
      { key: '2025-03-03', revenue: 255, transactions: 2 },
      { key: '2025-03-05', revenue: 450, transactions: 1 },
      { key: '2025-03-09', revenue: 45, transactions: 1 },
      { key: '2025-03-10', revenue: 90, transactions: 1 },
      { key: '2025-04-02', revenue: 225, transactions: 1 },
    ])
  })

  test('weekly series: weeks start on Monday (a Sunday sale belongs to the week before)', async () => {
    const { body } = await asAdmin('/reports/sales')
    assert.deepEqual(body.series.weekly, [
      { key: '2025-03-03', revenue: 750, transactions: 4 }, // Mon 3 Mar to Sun 9 Mar
      { key: '2025-03-10', revenue: 90, transactions: 1 },
      { key: '2025-03-31', revenue: 225, transactions: 1 }, // Wed 2 Apr is in the week of Mon 31 Mar
    ])
  })

  test('monthly series', async () => {
    const { body } = await asAdmin('/reports/sales')
    assert.deepEqual(body.series.monthly, [
      { key: '2025-03', revenue: 840, transactions: 5 },
      { key: '2025-04', revenue: 225, transactions: 1 },
    ])
  })

  test('every series adds up to the summary revenue', async () => {
    const { body } = await asAdmin('/reports/sales')
    for (const mode of ['daily', 'weekly', 'monthly']) {
      const revenue = body.series[mode].reduce((sum, row) => sum + row.revenue, 0)
      const count = body.series[mode].reduce((sum, row) => sum + row.transactions, 0)
      assert.equal(revenue, body.summary.revenue, `${mode} revenue`)
      assert.equal(count, body.summary.transactions, `${mode} transactions`)
    }
  })

  test('transactions: newest first, units counted (a product from two batches is not counted twice)', async () => {
    const { body } = await asAdmin('/reports/sales')
    assert.deepEqual(body.transactions.map((t) => t.receiptNo), [
      'RCP-000006', 'RCP-000005', 'RCP-000004', 'RCP-000003', 'RCP-000002', 'RCP-000001',
    ])
    const sale3 = body.transactions.find((t) => t.receiptNo === 'RCP-000003')
    assert.deepEqual(sale3, {
      id: 3, receiptNo: 'RCP-000003', createdAt: '2025-03-05 09:00:00', items: 7, discount: 30, total: 450,
    })
  })

  test('transactions list is limited to 100 but the summary counts everything', async () => {
    // 101 extra empty sales on one old day
    const values = Array.from({ length: 101 }, (_, i) => `('FILL-${i}', 1, 0, 1, 1, 0, '2024-06-01 12:00:00')`).join(',')
    await db.query(`INSERT INTO sales (receipt_no, subtotal, discount, total, cash_received, change_due, created_at) VALUES ${values}`)
    try {
      const { body } = await asAdmin('/reports/sales?from=2024-06-01&to=2024-06-01')
      assert.equal(body.summary.transactions, 101)
      assert.equal(body.summary.revenue, 101)
      assert.equal(body.transactions.length, 100)
    } finally {
      await db.query("DELETE FROM sales WHERE receipt_no LIKE 'FILL-%'")
    }
  })

  test('invalid dates are rejected with 400', async () => {
    for (const query of ['from=2025-02-30', 'from=hello', 'to=2025-13-01', 'to=03/05/2025', 'from=2025-03-05&to=2025-03-03']) {
      const { status, body } = await asAdmin(`/reports/sales?${query}`)
      assert.equal(status, 400, query)
      assert.ok(body.error, query)
    }
  })

  test('a SQL-injection attempt in a date is rejected, and the data is still there', async () => {
    const { status } = await asAdmin(`/reports/sales?from=${encodeURIComponent("2025-01-01'; DROP TABLE sales; --")}`)
    assert.equal(status, 400)
    const [[row]] = await db.query('SELECT COUNT(*) AS n FROM sales')
    assert.equal(Number(row.n), 6)
  })
})

// ---------------------------------------------------------------------------
// Best sellers
// ---------------------------------------------------------------------------
describe('GET /reports/best-sellers', () => {
  test('all time: sorted by units, ties by name, amounts before discounts', async () => {
    const { status, body } = await asAdmin('/reports/best-sellers')
    assert.equal(status, 200)
    assert.equal(body.limit, 10)
    assert.deepEqual(body.items, [
      { rank: 1, productId: 1, name: 'Milk', sku: 'MILK', unitsSold: 10, salesAmount: 750 },
      { rank: 2, productId: 2, name: 'Bread', sku: 'BRD', unitsSold: 4, salesAmount: 180 },
      { rank: 3, productId: 3, name: 'Rice', sku: 'RICE', unitsSold: 3, salesAmount: 180 },
    ])
  })

  test('a product that was never sold is not listed', async () => {
    const { body } = await asAdmin('/reports/best-sellers')
    assert.ok(!body.items.some((i) => i.name === 'Soda'))
  })

  test('a date range only counts sales inside the range', async () => {
    const { body } = await asAdmin('/reports/best-sellers?from=2025-03-03&to=2025-03-03')
    assert.deepEqual(body.items.map((i) => [i.name, i.unitsSold, i.salesAmount]), [
      ['Milk', 3, 225],
      ['Bread', 1, 45],
    ])
  })

  test('equal units are sorted A-Z by name', async () => {
    // In this range Bread and Rice both sold 3 units, so Bread (A) comes before Rice (R).
    const { body } = await asAdmin('/reports/best-sellers?from=2025-03-05&to=2025-03-10')
    assert.deepEqual(body.items.map((i) => [i.name, i.unitsSold]), [['Milk', 4], ['Bread', 3], ['Rice', 3]])
  })

  test('limit works', async () => {
    const { body } = await asAdmin('/reports/best-sellers?limit=1')
    assert.equal(body.limit, 1)
    assert.deepEqual(body.items.map((i) => i.name), ['Milk'])
  })

  test('a range with no sales gives an empty list', async () => {
    const { status, body } = await asAdmin('/reports/best-sellers?from=2024-01-01&to=2024-01-31')
    assert.equal(status, 200)
    assert.deepEqual(body.items, [])
  })

  test('units agree with the sales report', async () => {
    const sales = (await asAdmin('/reports/sales')).body
    const best = (await asAdmin('/reports/best-sellers?limit=50')).body
    assert.equal(best.items.reduce((sum, i) => sum + i.unitsSold, 0), sales.summary.unitsSold)
    assert.equal(best.items.reduce((sum, i) => sum + i.salesAmount, 0), sales.summary.grossSales)
  })

  test('bad limit or dates are rejected with 400', async () => {
    for (const query of ['limit=0', 'limit=51', 'limit=abc', 'limit=2.5', 'from=2025-02-30', 'from=2025-03-05&to=2025-03-03']) {
      assert.equal((await asAdmin(`/reports/best-sellers?${query}`)).status, 400, query)
    }
  })
})

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------
describe('GET /reports/inventory', () => {
  test('summary: stock, values and expired stock', async () => {
    const { status, body } = await asAdmin('/reports/inventory')
    assert.equal(status, 200)
    assert.deepEqual(body.summary, {
      totalProducts: 4,
      unitsInStock: 124, // 20 + 4 + 100 + 0 (expired and empty batches add nothing)
      costValue: 5220, // 20x55 + 4x30 + 100x40
      retailValue: 7680, // 20x75 + 4x45 + 100x60
      expiredUnits: 10,
      expiredCostValue: 550, // 10 x 55
    })
  })

  test('stock value excludes expired units (they are reported separately)', async () => {
    const { body } = await asAdmin('/reports/inventory')
    // Milk: only the 20 good units count (the 10 expired ones are in summary.expiredUnits)
    const dairy = body.byCategory.find((c) => c.category === 'Dairy')
    assert.equal(dairy.units, 20)
    assert.equal(dairy.costValue, 1100)
  })

  test('by category: products without a category become "Uncategorized", biggest cost value first', async () => {
    const { body } = await asAdmin('/reports/inventory')
    assert.deepEqual(body.byCategory, [
      { category: 'Uncategorized', products: 1, units: 100, costValue: 4000, retailValue: 6000 },
      { category: 'Dairy', products: 1, units: 20, costValue: 1100, retailValue: 1500 },
      { category: 'Bakery', products: 1, units: 4, costValue: 120, retailValue: 180 },
      { category: 'Drinks', products: 1, units: 0, costValue: 0, retailValue: 0 },
    ])
  })

  test('category rows add up to the summary', async () => {
    const { body } = await asAdmin('/reports/inventory')
    const sum = (key) => body.byCategory.reduce((n, c) => n + c[key], 0)
    assert.equal(sum('units'), body.summary.unitsInStock)
    assert.equal(sum('costValue'), body.summary.costValue)
    assert.equal(sum('retailValue'), body.summary.retailValue)
    assert.equal(sum('products'), body.summary.totalProducts)
  })

  test('batch status counts (empty batches are ignored)', async () => {
    const { body } = await asAdmin('/reports/inventory')
    assert.deepEqual(body.batchStatus, { expired: 1, soon: 1, warning: 1, safe: 1 })
  })

  test('low stock: out of stock first, then the lowest stock', async () => {
    const { body } = await asAdmin('/reports/inventory')
    assert.deepEqual(body.lowStock, [
      { id: 4, name: 'Soda', sku: 'SODA', stock: 0, reorderLevel: 5, status: 'out' },
      { id: 2, name: 'Bread', sku: 'BRD', stock: 4, reorderLevel: 5, status: 'low' },
    ])
  })

  test('reflects database changes straight away (no cached or sample data)', async () => {
    await db.query("INSERT INTO batches (product_id, batch_code, quantity, expiry_date) VALUES (4, 'S-1', 50, DATE_ADD(CURDATE(), INTERVAL 60 DAY))")
    try {
      const { body } = await asAdmin('/reports/inventory')
      assert.equal(body.summary.unitsInStock, 174)
      assert.equal(body.summary.costValue, 5220 + 500) // 50 x 10 more
      assert.ok(!body.lowStock.some((p) => p.name === 'Soda'), 'Soda is no longer low')
    } finally {
      await db.query("DELETE FROM batches WHERE batch_code = 'S-1'")
    }
  })
})

// ---------------------------------------------------------------------------
// Empty database
// ---------------------------------------------------------------------------
describe('with no data at all', () => {
  test('every report still answers 200 with zeros and empty lists', async () => {
    // This block runs last on purpose: it empties the TEST database (never the real one).
    await db.query('SET FOREIGN_KEY_CHECKS = 0')
    await db.query('DELETE FROM sale_items; DELETE FROM sales; DELETE FROM batches; DELETE FROM products')
    await db.query('SET FOREIGN_KEY_CHECKS = 1')

    const sales = (await asAdmin('/reports/sales')).body
    assert.equal(sales.summary.revenue, 0)
    assert.equal(sales.summary.averageSale, 0)
    assert.deepEqual(sales.transactions, [])

    const best = (await asAdmin('/reports/best-sellers')).body
    assert.deepEqual(best.items, [])

    const inventory = (await asAdmin('/reports/inventory')).body
    assert.deepEqual(inventory.summary, {
      totalProducts: 0, unitsInStock: 0, costValue: 0, retailValue: 0, expiredUnits: 0, expiredCostValue: 0,
    })
    assert.deepEqual(inventory.byCategory, [])
    assert.deepEqual(inventory.batchStatus, { expired: 0, soon: 0, warning: 0, safe: 0 })
    assert.deepEqual(inventory.lowStock, [])
  })
})
