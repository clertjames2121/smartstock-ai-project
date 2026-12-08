// Tests for: expired stock is not counted as stock, staff never get cost prices, bad request bodies give 400,
// and the same product sent twice in a cart ("1" and "1.0") is merged into one line.
//
// Run from the backend folder:   npm test      (MySQL must be running.)
// SAFETY: uses its OWN database "smartstock_test_stock" (port 4393). Your real database is never touched.
import 'dotenv/config'
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'
import bcrypt from 'bcryptjs'

const TEST_DB = 'smartstock_test_stock'
const PORT = '4393'
const BASE = `http://127.0.0.1:${PORT}/api`
const backendDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

let server
let db
let adminToken
let staffToken

async function call(method, url, token, body, rawBody) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(BASE + url, { method, headers, body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)) })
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

// Milk: 10 expired + 20 good units.  Rice: 5 good units.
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
    (1, 'Milk', 'MILK', 'Dairy', 55, 75, 15), (2, 'Rice', 'RICE', 'Grains', 40, 60, 3)`)
  await db.query(`INSERT INTO batches (product_id, batch_code, quantity, expiry_date) VALUES
    (1, 'M-OLD', 10, DATE_SUB(CURDATE(), INTERVAL 3 DAY)),
    (1, 'M-NEW', 20, DATE_ADD(CURDATE(), INTERVAL 20 DAY)),
    (2, 'R-1', 5, DATE_ADD(CURDATE(), INTERVAL 90 DAY))`)
  await startServer()
  adminToken = await login('owner@test.com')
  staffToken = await login('staff@test.com')
})

after(async () => {
  if (server) server.kill()
  if (db) { await db.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\``); await db.end() }
})

describe('stock means sellable stock', () => {
  test('GET /products: stock excludes expired units, expired_stock reports them', async () => {
    const { body } = await call('GET', '/products', adminToken)
    const milk = body.find((p) => p.name === 'Milk')
    assert.equal(Number(milk.stock), 20)
    assert.equal(Number(milk.expired_stock), 10)
  })

  test('GET /products: nearest_expiry ignores expired batches (Milk shows M-NEW, not M-OLD)', async () => {
    const { body } = await call('GET', '/products', adminToken)
    const milk = body.find((p) => p.name === 'Milk')
    const today = new Date().toISOString().slice(0, 10)
    assert.ok(String(milk.nearest_expiry).slice(0, 10) >= today, `expected a future date, got ${milk.nearest_expiry}`)
  })

  test('dashboard: totalStock is 25 (20 + 5), and Rice (5 > 3) is not low stock', async () => {
    const { body } = await call('GET', '/dashboard', adminToken)
    assert.equal(Number(body.totalStock), 25)
    assert.ok(!body.lowStock.some((p) => p.name === 'Rice'))
  })
})

describe('staff do not get cost prices', () => {
  test('GET /products for staff has no cost_price, but keeps selling_price and stock', async () => {
    const { status, body } = await call('GET', '/products', staffToken)
    assert.equal(status, 200)
    for (const p of body) {
      assert.equal('cost_price' in p, false)
      assert.ok('selling_price' in p && 'stock' in p)
    }
  })
  test('GET /products for admin still has cost_price', async () => {
    const { body } = await call('GET', '/products', adminToken)
    assert.ok(body.every((p) => 'cost_price' in p))
  })
  test('GET /inventory/movements: admin 200, staff 403', async () => {
    assert.equal((await call('GET', '/inventory/movements', adminToken)).status, 200)
    assert.equal((await call('GET', '/inventory/movements', staffToken)).status, 403)
  })
  test('staff can still read batches (the POS needs them)', async () => {
    assert.equal((await call('GET', '/inventory/batches', staffToken)).status, 200)
  })
})

describe('a request without a JSON body is a 400, not a 500', () => {
  for (const [method, url] of [
    ['POST', '/products'], ['PUT', '/products/1'],
    ['POST', '/inventory/stock-in'], ['POST', '/inventory/stock-out'], ['POST', '/inventory/adjust'],
  ]) {
    test(`${method} ${url}`, async () => {
      const { status } = await call(method, url, adminToken)
      assert.equal(status, 400)
    })
  }
})

describe('the same product twice in a cart', () => {
  test('"1" and "1.0" are merged, so the sale cannot take more than the stock (Rice has 5)', async () => {
    const sale = { items: [{ productId: 2, quantity: 3 }, { productId: '2.0', quantity: 3 }], cashReceived: 1000 }
    const { status } = await call('POST', '/sales', staffToken, sale)
    assert.equal(status, 400) // 6 > 5
    const [[rice]] = await db.query('SELECT SUM(quantity) AS q FROM batches WHERE product_id = 2')
    assert.equal(Number(rice.q), 5) // nothing was taken
  })
  test('a normal sale still works and takes only sellable batches', async () => {
    const { status, body } = await call('POST', '/sales', staffToken, { items: [{ productId: 1, quantity: 20 }], cashReceived: 2000 })
    assert.equal(status, 201)
    assert.equal(body.total, 1500)
    const [[old]] = await db.query("SELECT quantity FROM batches WHERE batch_code = 'M-OLD'")
    assert.equal(old.quantity, 10) // the expired batch was not touched
  })
})

describe('roles come from the database', () => {
  test('after an admin is demoted to staff, the old admin token loses admin access at once', async () => {
    await db.query("UPDATE admin SET role = 'staff' WHERE username = 'owner@test.com'")
    assert.equal((await call('GET', '/dashboard', adminToken)).status, 403)
    await db.query("UPDATE admin SET role = 'admin' WHERE username = 'owner@test.com'")
  })
})
