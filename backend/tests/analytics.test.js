// Tests for the data warehouse and the Analytics API (ETL, star schema, analytics numbers, access rules).
//
// Run from the backend folder:   npm test      (MySQL must be running.)
// SAFETY: uses its OWN database "smartstock_test_analytics" (port 4392). Your real database is never touched.
import 'dotenv/config'
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'
import bcrypt from 'bcryptjs'

const TEST_DB = 'smartstock_test_analytics'
const PORT = '4392'
const BASE = `http://127.0.0.1:${PORT}/api`
const backendDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

let server
let db
let adminToken
let staffToken

async function call(method, url, token, body) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(BASE + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: res.status, body: await res.json() }
}
async function login(username) {
  const { status, body } = await call('POST', '/auth/login', null, { email: username, password: 'test-pass' })
  assert.equal(status, 200)
  return body.token
}
function startServer() {
  return new Promise((resolve, reject) => {
    server = spawn(process.execPath, ['src/server.js'], { cwd: backendDir, env: { ...process.env, PORT, DB_NAME: TEST_DB } })
    let output = ''
    const onData = (chunk) => { output += chunk; if (output.includes('API running')) resolve() }
    server.stdout.on('data', onData)
    server.stderr.on('data', onData)
    server.on('exit', (code) => reject(new Error(`Server stopped (code ${code}):\n${output}`)))
    setTimeout(() => reject(new Error(`Server did not start in time:\n${output}`)), 15000)
  })
}

// Three sales (dates are fixed, so the weekday is known: 2025-03-03 is a Monday).
//   Mon 2025-03-03  A x2 (20 each) + B x3 (8 each)   subtotal 64.00, discount 6.40 -> A gets 4.00, B gets 2.40
//   Tue 2025-03-04  A x1                              subtotal 20.00
//   Sat 2025-03-08  B x5                              subtotal 40.00
// Totals: 3 sales, 11 units, gross 124.00, discounts 6.40, revenue 117.60, cost 70.00 (A 10, B 5), profit 47.60.
async function addSale(receipt, date, items, discount = 0) {
  const subtotal = items.reduce((sum, [, qty, price]) => sum + qty * price, 0)
  const [r] = await db.query(
    'INSERT INTO sales (receipt_no, subtotal, discount, total, cash_received, change_due, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
    [receipt, subtotal, discount, subtotal - discount, subtotal, `${date} 10:00:00`]
  )
  for (const [productId, qty, price] of items) {
    await db.query('INSERT INTO sale_items (sale_id, product_id, batch_id, quantity, unit_price) VALUES (?, ?, 0, ?, ?)', [r.insertId, productId, qty, price])
  }
}

before(async () => {
  db = await mysql.createConnection({
    host: process.env.DB_HOST, port: process.env.DB_PORT || 3306, user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, multipleStatements: true, dateStrings: true,
  })
  const schema = readFileSync(path.join(backendDir, 'schema.sql'), 'utf8')
    .replace(/CREATE DATABASE IF NOT EXISTS smartstock;/i, '')
    .replace(/USE smartstock;/i, '')
  await db.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\`; CREATE DATABASE \`${TEST_DB}\`; USE \`${TEST_DB}\`;`)
  await db.query(schema)
  const hash = await bcrypt.hash('test-pass', 4)
  await db.query('INSERT INTO admin (username, password_hash, name, role) VALUES (?, ?, ?, ?), (?, ?, ?, ?)', [
    'owner@test.com', hash, 'Test Owner', 'admin', 'staff@test.com', hash, 'Test Staff', 'staff',
  ])
  await db.query(`INSERT INTO products (id, name, sku, category, cost_price, selling_price, reorder_level) VALUES
    (1, 'Product A', 'A', 'Drinks', 10, 20, 5), (2, 'Product B', 'B', 'Snacks', 5, 8, 5)`)
  await addSale('T-1', '2025-03-03', [[1, 2, 20], [2, 3, 8]], 6.4)
  await addSale('T-2', '2025-03-04', [[1, 1, 20]])
  await addSale('T-3', '2025-03-08', [[2, 5, 8]])
  await startServer()
  adminToken = await login('owner@test.com')
  staffToken = await login('staff@test.com')
})

after(async () => {
  if (server) server.kill()
  if (db) { await db.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\``); await db.end() }
})

describe('access control', () => {
  test('without a token is 401, staff is 403 (admin only), admin is 200', async () => {
    assert.equal((await call('GET', '/analytics')).status, 401)
    assert.equal((await call('GET', '/analytics', staffToken)).status, 403)
    assert.equal((await call('POST', '/analytics/refresh', staffToken, {})).status, 403)
    assert.equal((await call('GET', '/analytics', adminToken)).status, 200)
  })
})

describe('before the first load', () => {
  test('the warehouse is empty and says how many sold items are waiting', async () => {
    const { body } = await call('GET', '/analytics', adminToken)
    assert.equal(body.status.lastRun, null)
    assert.equal(body.status.facts, 0)
    assert.equal(body.status.pending, 4)
    assert.equal(body.overview.revenue, 0)
    assert.equal(body.byWeekday.length, 7)
    assert.equal(body.backtest.available, false)
  })
})

describe('ETL', () => {
  test('a bad mode is 400, and a request without a body works (incremental)', async () => {
    assert.equal((await call('POST', '/analytics/refresh', adminToken, { mode: 'everything' })).status, 400)
    const { status, body } = await call('POST', '/analytics/refresh', adminToken)
    assert.equal(status, 200)
    assert.equal(body.mode, 'incremental')
    assert.equal(body.status, 'ok')
    assert.equal(body.factsLoaded, 4)
  })

  test('the star schema is filled: facts, products and one date row per day until today', async () => {
    const [[f]] = await db.query('SELECT COUNT(*) AS n FROM dw_fact_sales')
    const [[p]] = await db.query('SELECT COUNT(*) AS n FROM dw_dim_product')
    const [[d]] = await db.query("SELECT COUNT(*) AS n, MIN(full_date) AS first, MAX(full_date) AS last FROM dw_dim_date")
    const [[today]] = await db.query('SELECT CURDATE() AS today')
    assert.equal(Number(f.n), 4)
    assert.equal(Number(p.n), 2)
    assert.equal(d.first, '2025-03-03')
    assert.equal(d.last, today.today)
    const days = Math.round((Date.parse(today.today) - Date.parse('2025-03-03')) / 86400000) + 1
    assert.equal(Number(d.n), days)
    const [[sat]] = await db.query('SELECT weekday_name, is_weekend FROM dw_dim_date WHERE full_date = ?', ['2025-03-08'])
    assert.equal(sat.weekday_name, 'Saturday')
    assert.equal(Number(sat.is_weekend), 1)
  })

  test('the discount is shared between the lines of a sale (A 4.00 + B 2.40 = 6.40)', async () => {
    const [rows] = await db.query("SELECT product_key, discount_amount, net_amount FROM dw_fact_sales WHERE receipt_no = 'T-1' ORDER BY product_key")
    assert.equal(Number(rows[0].discount_amount), 4)
    assert.equal(Number(rows[0].net_amount), 36)
    assert.equal(Number(rows[1].discount_amount), 2.4)
    assert.equal(Number(rows[1].net_amount), 21.6)
  })

  test('running it again loads nothing new (no duplicates)', async () => {
    const { body } = await call('POST', '/analytics/refresh', adminToken, {})
    assert.equal(body.factsLoaded, 0)
    const [[f]] = await db.query('SELECT COUNT(*) AS n FROM dw_fact_sales')
    assert.equal(Number(f.n), 4)
  })
})

describe('analytics numbers', () => {
  test('overview: exact money', async () => {
    const { body } = await call('GET', '/analytics', adminToken)
    assert.deepEqual(body.overview, {
      transactions: 3, units: 11, grossSales: 124, discounts: 6.4, revenue: 117.6, cost: 70, profit: 47.6, marginPct: 40.48,
    })
    assert.equal(body.status.pending, 0)
    assert.equal(body.status.lastRun.status, 'ok')
  })

  test('by weekday: Monday, Tuesday and Saturday only', async () => {
    const { body } = await call('GET', '/analytics', adminToken)
    const w = Object.fromEntries(body.byWeekday.map((r) => [r.name, r]))
    assert.deepEqual([w.Monday.units, w.Monday.revenue], [5, 57.6])
    assert.deepEqual([w.Tuesday.units, w.Tuesday.revenue], [1, 20])
    assert.deepEqual([w.Saturday.units, w.Saturday.revenue], [5, 40])
    assert.equal(w.Sunday.units, 0)
  })

  test('by category, by month and top products', async () => {
    const { body } = await call('GET', '/analytics', adminToken)
    assert.deepEqual(body.byCategory.map((c) => [c.category, c.revenue, c.profit]), [['Snacks', 61.6, 21.6], ['Drinks', 56, 26]])
    assert.deepEqual(body.byMonth, [{ key: '2025-03', units: 11, revenue: 117.6, profit: 47.6 }])
    assert.deepEqual(body.topProducts.map((p) => [p.name, p.units, p.revenue]), [['Product B', 8, 61.6], ['Product A', 3, 56]])
  })

  test('bought together: A and B appear in 1 of 3 sales', async () => {
    const { body } = await call('GET', '/analytics', adminToken)
    assert.equal(body.totalBaskets, 3)
    assert.deepEqual(body.pairs, [{ a: 'Product A', b: 'Product B', together: 1, supportPct: 33.33, confidenceAB: 50, confidenceBA: 50 }])
  })

  test('a date range filters everything', async () => {
    const { body } = await call('GET', '/analytics?from=2025-03-04&to=2025-03-04', adminToken)
    assert.equal(body.overview.transactions, 1)
    assert.equal(body.overview.revenue, 20)
    assert.equal(body.pairs.length, 0)
    const none = await call('GET', '/analytics?from=2024-01-01&to=2024-01-31', adminToken)
    assert.equal(none.body.overview.revenue, 0)
    assert.equal(none.body.topProducts.length, 0)
  })

  test('bad dates are rejected with 400', async () => {
    for (const q of ['from=2025-02-31', 'to=abc', 'from=2025-03-05&to=2025-03-01']) {
      assert.equal((await call('GET', `/analytics?${q}`, adminToken)).status, 400)
    }
  })
})

describe('cost is frozen at load time', () => {
  test('a new cost price changes new sales only, until a full reload', async () => {
    await db.query('UPDATE products SET cost_price = 12 WHERE id = 1')
    await addSale('T-4', '2025-03-09', [[1, 1, 20]])
    const inc = await call('POST', '/analytics/refresh', adminToken, { mode: 'incremental' })
    assert.equal(inc.body.factsLoaded, 1)
    let { body } = await call('GET', '/analytics', adminToken)
    assert.equal(body.overview.cost, 82) // old sales still at cost 10 (3 x 10 + 8 x 5 = 70) plus the new one at 12

    const full = await call('POST', '/analytics/refresh', adminToken, { mode: 'full' })
    assert.equal(full.body.factsLoaded, 5)
    ;({ body } = await call('GET', '/analytics', adminToken))
    assert.equal(body.overview.cost, 88) // everything at the current cost: A 4 x 12 + B 8 x 5
    const [[f]] = await db.query('SELECT COUNT(*) AS n FROM dw_fact_sales')
    assert.equal(Number(f.n), 5)
  })
})
