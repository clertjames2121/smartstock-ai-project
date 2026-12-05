// Tests for the Settings API (/api/settings, /api/settings/profile, /api/settings/password).
//
// Run them from the backend folder:   npm test
// (MySQL must be running. No extra packages are needed: this uses Node's built-in test runner.)
//
// SAFETY: the tests use their OWN database called "smartstock_test_settings" (and port 4398), so they can
// run at the same time as the Reports tests. It is deleted and rebuilt from schema.sql every run.
// Your real "smartstock" database is never touched.
import 'dotenv/config'
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'
import bcrypt from 'bcryptjs'

const TEST_DB = 'smartstock_test_settings' // fixed on purpose: never read from .env
const PORT = '4398'
const BASE = `http://127.0.0.1:${PORT}/api`
const backendDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

let server // the child process
let db // a connection used to prepare and check test data
let adminToken
let staffToken

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function call(method, url, token, body) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(BASE + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  return { status: res.status, body: await res.json() }
}
const get = (url, token) => call('GET', url, token)
const put = (url, token, body) => call('PUT', url, token, body)

// Logs in and returns the status (200 or 401) and the body.
const tryLogin = (username, password) => call('POST', '/auth/login', null, { email: username, password })

async function login(username, password) {
  const result = await tryLogin(username, password)
  assert.equal(result.status, 200, `login as ${username} failed`)
  return result.body.token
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

// Puts the settings row back to the defaults, so every test group starts from the same place.
async function resetSettings() {
  await db.query(
    `UPDATE settings SET business_name = 'SmartStock Grocery', address = NULL, phone = NULL, email = NULL,
       receipt_footer = 'Thank you for shopping!', low_stock_alerts = 1, expiry_alerts = 1 WHERE id = 1`
  )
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

  const hash = await bcrypt.hash('test-pass', 4)
  await db.query('INSERT INTO admin (username, password_hash, name, role) VALUES (?, ?, ?, ?), (?, ?, ?, ?), (?, ?, ?, ?)', [
    'owner@test.com', hash, 'Test Owner', 'admin',
    'staff@test.com', hash, 'Test Staff', 'staff',
    'pw@test.com', hash, 'Password Tester', 'admin', // only the password tests change this account
  ])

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
  test('GET /settings without a token is 401', async () => {
    assert.equal((await get('/settings')).status, 401)
  })
  test('GET /settings with a broken token is 401', async () => {
    assert.equal((await get('/settings', 'not-a-real-token')).status, 401)
  })
  test('GET /settings for staff is 200 (the POS needs it for receipts)', async () => {
    assert.equal((await get('/settings', staffToken)).status, 200)
  })
  test('GET /settings for admin is 200', async () => {
    assert.equal((await get('/settings', adminToken)).status, 200)
  })
  test('PUT /settings without a token is 401', async () => {
    assert.equal((await put('/settings', null, { business_name: 'X' })).status, 401)
  })
  test('PUT /settings for staff is 403 and changes nothing', async () => {
    const res = await put('/settings', staffToken, { business_name: 'Staff Was Here' })
    assert.equal(res.status, 403)
    assert.equal((await get('/settings', adminToken)).body.business_name, 'SmartStock Grocery')
  })
  test('PUT /settings/profile and /settings/password without a token are 401', async () => {
    assert.equal((await put('/settings/profile', null, { name: 'X' })).status, 401)
    assert.equal((await put('/settings/password', null, { current_password: 'a', new_password: 'bbbbbbbb' })).status, 401)
  })
})

// ---------------------------------------------------------------------------
// GET /settings
// ---------------------------------------------------------------------------
describe('GET /settings', () => {
  test('returns the default settings from schema.sql', async () => {
    const res = await get('/settings', adminToken)
    assert.equal(res.status, 200)
    assert.deepEqual(res.body, {
      business_name: 'SmartStock Grocery',
      address: null,
      phone: null,
      email: null,
      receipt_footer: 'Thank you for shopping!',
      low_stock_alerts: true,
      expiry_alerts: true,
    })
  })

  test('the alert switches are real booleans, not 1 and 0', async () => {
    const body = (await get('/settings', adminToken)).body
    assert.equal(typeof body.low_stock_alerts, 'boolean')
    assert.equal(typeof body.expiry_alerts, 'boolean')
  })

  test('there is exactly one settings row, and a second one is refused by the database', async () => {
    const [rows] = await db.query('SELECT COUNT(*) AS total FROM settings')
    assert.equal(rows[0].total, 1)
    await assert.rejects(() => db.query('INSERT INTO settings (id) VALUES (2)'))
  })

  test('if the row is missing it is created again with the defaults', async () => {
    await db.query('DELETE FROM settings')
    const res = await get('/settings', adminToken)
    assert.equal(res.status, 200)
    assert.equal(res.body.business_name, 'SmartStock Grocery')
    assert.equal(res.body.low_stock_alerts, true)
  })
})

// ---------------------------------------------------------------------------
// PUT /settings
// ---------------------------------------------------------------------------
describe('PUT /settings', () => {
  before(resetSettings)

  test('saves business information and a later GET returns it (it lives in the database)', async () => {
    const res = await put('/settings', adminToken, {
      business_name: 'Clert Mart', address: 'Iligan City', phone: '0917 123 4567', email: 'shop@clertmart.ph', receipt_footer: 'Salamat!',
    })
    assert.equal(res.status, 200)
    assert.equal(res.body.business_name, 'Clert Mart')

    const [rows] = await db.query('SELECT * FROM settings WHERE id = 1') // check the table itself, not only the API
    assert.equal(rows[0].business_name, 'Clert Mart')
    assert.equal(rows[0].address, 'Iligan City')
    assert.equal(rows[0].receipt_footer, 'Salamat!')

    const again = (await get('/settings', staffToken)).body // staff see the same values
    assert.equal(again.phone, '0917 123 4567')
    assert.equal(again.email, 'shop@clertmart.ph')
  })

  test('a partial update changes only the fields that were sent', async () => {
    await put('/settings', adminToken, { phone: '09990000000' })
    const body = (await get('/settings', adminToken)).body
    assert.equal(body.phone, '09990000000')
    assert.equal(body.business_name, 'Clert Mart')
    assert.equal(body.address, 'Iligan City')
  })

  test('text is trimmed, and an empty optional field becomes null', async () => {
    const res = await put('/settings', adminToken, { business_name: '  Spaced Name  ', address: '   ', receipt_footer: '' })
    assert.equal(res.body.business_name, 'Spaced Name')
    assert.equal(res.body.address, null)
    assert.equal(res.body.receipt_footer, null)
  })

  test('the alert switches can be turned off and on, one at a time', async () => {
    let body = (await put('/settings', adminToken, { low_stock_alerts: false })).body
    assert.equal(body.low_stock_alerts, false)
    assert.equal(body.expiry_alerts, true)

    body = (await put('/settings', adminToken, { expiry_alerts: false })).body
    assert.equal(body.low_stock_alerts, false)
    assert.equal(body.expiry_alerts, false)
    const [rows] = await db.query('SELECT low_stock_alerts, expiry_alerts FROM settings WHERE id = 1')
    assert.deepEqual([rows[0].low_stock_alerts, rows[0].expiry_alerts], [0, 0])

    body = (await put('/settings', adminToken, { low_stock_alerts: true, expiry_alerts: true })).body
    assert.equal(body.low_stock_alerts, true)
    assert.equal(body.expiry_alerts, true)
  })

  test('a number sent as the phone is stored as text', async () => {
    const res = await put('/settings', adminToken, { phone: 9171234567 })
    assert.equal(res.status, 200)
    assert.equal(res.body.phone, '9171234567')
  })

  test('unknown fields are ignored (they cannot reach the database)', async () => {
    const res = await put('/settings', adminToken, { business_name: 'Safe Name', id: 99, updated_at: '2000-01-01', evil: 'x' })
    assert.equal(res.status, 200)
    const [rows] = await db.query('SELECT id FROM settings')
    assert.deepEqual(rows.map((r) => r.id), [1])
  })

  describe('validation (every bad request is a clear 400 and changes nothing)', () => {
    const bad = [
      ['a blank business name', { business_name: '   ' }, 'Business name is required'],
      ['a business name that is not text', { business_name: { a: 1 } }, 'Business name is required'],
      ['a business name over 150 characters', { business_name: 'a'.repeat(151) }, '150 characters or fewer'],
      ['an address over 255 characters', { address: 'a'.repeat(256) }, '255 characters or fewer'],
      ['a phone over 30 characters', { phone: '1'.repeat(31) }, '30 characters or fewer'],
      ['an email over 100 characters', { email: 'a'.repeat(95) + '@b.com' }, '100 characters or fewer'],
      ['an email that is not valid', { email: 'not-an-email' }, 'Email is not valid'],
      ['a receipt footer over 255 characters', { receipt_footer: 'a'.repeat(256) }, '255 characters or fewer'],
      ['an address that is not text', { address: ['x'] }, 'Address must be text'],
      ['a low-stock switch sent as text', { low_stock_alerts: 'yes' }, 'Low-stock alerts must be true or false'],
      ['an expiration switch sent as a number', { expiry_alerts: 1 }, 'Expiration alerts must be true or false'],
      ['an expiration switch sent as null', { expiry_alerts: null }, 'Expiration alerts must be true or false'],
    ]
    for (const [name, body, message] of bad) {
      test(`rejects ${name}`, async () => {
        const before = (await get('/settings', adminToken)).body
        const res = await put('/settings', adminToken, body)
        assert.equal(res.status, 400)
        assert.ok(res.body.error.includes(message), `got: ${res.body.error}`)
        assert.deepEqual((await get('/settings', adminToken)).body, before)
      })
    }

    test('rejects an empty body and a body with only unknown fields: Nothing to update', async () => {
      for (const body of [{}, { foo: 1 }]) {
        const res = await put('/settings', adminToken, body)
        assert.equal(res.status, 400)
        assert.equal(res.body.error, 'Nothing to update')
      }
    })

    test('a valid field next to an invalid one saves nothing', async () => {
      const before = (await get('/settings', adminToken)).body
      const res = await put('/settings', adminToken, { business_name: 'Half Saved?', email: 'bad' })
      assert.equal(res.status, 400)
      assert.deepEqual((await get('/settings', adminToken)).body, before)
    })
  })
})

// ---------------------------------------------------------------------------
// PUT /settings/profile
// ---------------------------------------------------------------------------
describe('PUT /settings/profile', () => {
  test('changes the display name, and the login answer shows the new name', async () => {
    const res = await put('/settings/profile', adminToken, { name: '  Clert Amarillo ' })
    assert.equal(res.status, 200)
    assert.deepEqual(res.body, { name: 'Clert Amarillo', username: 'owner@test.com', role: 'admin' })

    const [rows] = await db.query("SELECT name FROM admin WHERE username = 'owner@test.com'")
    assert.equal(rows[0].name, 'Clert Amarillo')
    assert.equal((await tryLogin('owner@test.com', 'test-pass')).body.admin.name, 'Clert Amarillo')
  })

  test('it only changes the account of the person who is logged in', async () => {
    await put('/settings/profile', staffToken, { name: 'Counter Staff' })
    const [rows] = await db.query('SELECT username, name FROM admin ORDER BY id')
    const names = Object.fromEntries(rows.map((r) => [r.username, r.name]))
    assert.equal(names['staff@test.com'], 'Counter Staff')
    assert.equal(names['owner@test.com'], 'Clert Amarillo') // the admin was not touched
  })

  test('the login email and role cannot be changed here', async () => {
    const res = await put('/settings/profile', adminToken, { name: 'Same Person', username: 'hacker@test.com', role: 'staff' })
    assert.equal(res.status, 200)
    assert.equal(res.body.username, 'owner@test.com')
    assert.equal(res.body.role, 'admin')
    const [rows] = await db.query("SELECT role FROM admin WHERE username = 'owner@test.com'")
    assert.equal(rows[0].role, 'admin')
  })

  test('rejects a blank name, a missing name, a name that is not text, and a name over 100 characters', async () => {
    for (const [body, message] of [
      [{ name: '   ' }, 'Display name is required'],
      [{}, 'Display name is required'],
      [{ name: 42 }, 'Display name is required'],
      [{ name: 'a'.repeat(101) }, '100 characters or fewer'],
    ]) {
      const res = await put('/settings/profile', adminToken, body)
      assert.equal(res.status, 400)
      assert.ok(res.body.error.includes(message), `got: ${res.body.error}`)
    }
    const [rows] = await db.query("SELECT name FROM admin WHERE username = 'owner@test.com'")
    assert.equal(rows[0].name, 'Same Person') // still the last good name
  })
})

// ---------------------------------------------------------------------------
// PUT /settings/password  (uses its own account, pw@test.com)
// ---------------------------------------------------------------------------
describe('PUT /settings/password', () => {
  let pwToken
  before(async () => { pwToken = await login('pw@test.com', 'test-pass') })

  const change = (current_password, new_password) => put('/settings/password', pwToken, { current_password, new_password })

  test('a wrong current password is a 400 (NOT 401, which would sign the user out) and changes nothing', async () => {
    const res = await change('wrong-password', 'brand-new-pass')
    assert.equal(res.status, 400)
    assert.equal(res.body.error, 'Current password is incorrect')
    assert.equal((await tryLogin('pw@test.com', 'test-pass')).status, 200)
  })

  test('rejects missing fields and fields that are not text', async () => {
    for (const body of [{}, { current_password: 'test-pass' }, { new_password: 'brand-new-pass' }, { current_password: 1, new_password: 2 }, { current_password: '', new_password: '' }]) {
      const res = await put('/settings/password', pwToken, body)
      assert.equal(res.status, 400)
      assert.equal(res.body.error, 'Current password and new password are required')
    }
  })

  test('rejects a new password shorter than 8 characters', async () => {
    const res = await change('test-pass', '1234567')
    assert.equal(res.status, 400)
    assert.ok(res.body.error.includes('at least 8 characters'))
  })

  test('rejects a new password longer than 72 characters (the bcrypt limit)', async () => {
    const res = await change('test-pass', 'a'.repeat(73))
    assert.equal(res.status, 400)
    assert.ok(res.body.error.includes('72 characters or fewer'))
  })

  test('rejects a new password that is the same as the current one', async () => {
    const res = await change('test-pass', 'test-pass')
    assert.equal(res.status, 400)
    assert.ok(res.body.error.includes('different'))
  })

  test('after all those rejections the old password still works', async () => {
    assert.equal((await tryLogin('pw@test.com', 'test-pass')).status, 200)
  })

  test('a correct change works: the old password stops working and the new one logs in', async () => {
    const res = await change('test-pass', 'brand-new-pass')
    assert.equal(res.status, 200)
    assert.deepEqual(res.body, { ok: true })
    assert.equal((await tryLogin('pw@test.com', 'test-pass')).status, 401)
    assert.equal((await tryLogin('pw@test.com', 'brand-new-pass')).status, 200)
  })

  test('the password is stored as a bcrypt hash, never as plain text', async () => {
    const [rows] = await db.query("SELECT password_hash FROM admin WHERE username = 'pw@test.com'")
    assert.notEqual(rows[0].password_hash, 'brand-new-pass')
    assert.ok(rows[0].password_hash.startsWith('$2'))
    assert.ok(await bcrypt.compare('brand-new-pass', rows[0].password_hash))
  })

  test('the password of other accounts is not changed', async () => {
    assert.equal((await tryLogin('owner@test.com', 'test-pass')).status, 200)
    assert.equal((await tryLogin('staff@test.com', 'test-pass')).status, 200)
  })

  test('the current password must now be the new one', async () => {
    assert.equal((await change('test-pass', 'another-new-pass')).status, 400)
    assert.equal((await change('brand-new-pass', 'another-new-pass')).status, 200)
  })
})
