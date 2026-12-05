// Tests for the Settings frontend helpers (no server and no browser needed).
// Run from the project root:  npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import axios from 'axios'

// Node has no browser localStorage, so use a tiny stand-in (api.js reads the token from it).
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }

const { default: api, getErrorMessage } = await import('../src/services/api.js')
const settingsService = await import('../src/services/settingsService.js')
const { businessFormError, passwordFormError, profileFormError } = await import('../src/utils/settingsForm.js')

// Replace the real network with a fake one. It remembers every request, and answers with `reply`.
let requests = []
function fakeServer(reply) {
  requests = []
  api.defaults.adapter = async (config) => {
    requests.push({ method: config.method, url: config.url, body: config.data ? JSON.parse(config.data) : undefined })
    const result = typeof reply === 'function' ? reply(config) : reply
    if (result instanceof Error) throw result
    return { data: result, status: 200, statusText: 'OK', headers: {}, config }
  }
}

const apiSettings = {
  business_name: 'Clert Mart', address: 'Iligan City', phone: '0917', email: 'a@b.ph',
  receipt_footer: 'Salamat!', low_stock_alerts: true, expiry_alerts: false,
}

// ---------------------------------------------------------------------------
// Mapping between the backend names and the screen names
// ---------------------------------------------------------------------------
test('fromApi renames the fields for the screen', () => {
  assert.deepEqual(settingsService.fromApi(apiSettings), {
    businessName: 'Clert Mart', address: 'Iligan City', phone: '0917', email: 'a@b.ph',
    receiptFooter: 'Salamat!', lowStockAlerts: true, expiryAlerts: false,
  })
})

test('fromApi turns empty (null) text into empty text, and the switches into real booleans', () => {
  const s = settingsService.fromApi({ business_name: 'X', address: null, phone: null, email: null, receipt_footer: null, low_stock_alerts: 1, expiry_alerts: 0 })
  assert.deepEqual([s.address, s.phone, s.email, s.receiptFooter], ['', '', '', ''])
  assert.equal(s.lowStockAlerts, true)
  assert.equal(s.expiryAlerts, false)
})

test('toApi sends only the fields that were given, with the backend names', () => {
  assert.deepEqual(settingsService.toApi({ lowStockAlerts: false }), { low_stock_alerts: false })
  assert.deepEqual(settingsService.toApi({ businessName: 'A', receiptFooter: 'B' }), { business_name: 'A', receipt_footer: 'B' })
})

test('toApi drops names it does not know (nothing extra reaches the backend)', () => {
  assert.deepEqual(settingsService.toApi({ businessName: 'A', adminName: 'old field', id: 5 }), { business_name: 'A' })
})

// ---------------------------------------------------------------------------
// The service functions (each one makes the right request)
// ---------------------------------------------------------------------------
test('getSettings asks GET /settings and returns screen-style settings', async () => {
  fakeServer(apiSettings)
  const settings = await settingsService.getSettings()
  assert.deepEqual(requests, [{ method: 'get', url: '/settings', body: undefined }])
  assert.equal(settings.businessName, 'Clert Mart')
  assert.equal(settings.expiryAlerts, false)
})

test('updateSettings sends PUT /settings with backend names and returns what the database kept', async () => {
  fakeServer({ ...apiSettings, business_name: 'Trimmed Name' })
  const saved = await settingsService.updateSettings({ businessName: '  Trimmed Name  ' })
  assert.deepEqual(requests, [{ method: 'put', url: '/settings', body: { business_name: '  Trimmed Name  ' } }])
  assert.equal(saved.businessName, 'Trimmed Name')
})

test('updateProfile sends PUT /settings/profile and renames username to email', async () => {
  fakeServer({ name: 'Clert', username: 'admin@smartstock.com', role: 'admin' })
  const profile = await settingsService.updateProfile('Clert')
  assert.deepEqual(requests, [{ method: 'put', url: '/settings/profile', body: { name: 'Clert' } }])
  assert.deepEqual(profile, { name: 'Clert', email: 'admin@smartstock.com', role: 'admin' })
})

test('changePassword sends PUT /settings/password with the backend names', async () => {
  fakeServer({ ok: true })
  await settingsService.changePassword('old-pass-1', 'new-pass-2')
  assert.deepEqual(requests, [{ method: 'put', url: '/settings/password', body: { current_password: 'old-pass-1', new_password: 'new-pass-2' } }])
})

test('a refused request shows the backend message (a wrong current password)', async () => {
  fakeServer((config) => new axios.AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, {
    status: 400, data: { error: 'Current password is incorrect' }, headers: {}, config,
  }))
  await assert.rejects(() => settingsService.changePassword('wrong', 'new-pass-2'), (error) => {
    assert.equal(getErrorMessage(error), 'Current password is incorrect')
    return true
  })
})

test('no connection shows the friendly "Cannot reach the server" message', async () => {
  fakeServer((config) => new axios.AxiosError('Network Error', 'ERR_NETWORK', config))
  await assert.rejects(() => settingsService.getSettings(), (error) => {
    assert.match(getErrorMessage(error), /Cannot reach the server/)
    return true
  })
})

// ---------------------------------------------------------------------------
// The checks done on the screen before anything is sent
// ---------------------------------------------------------------------------
test('businessFormError needs a business name (spaces only does not count)', () => {
  assert.equal(businessFormError({ businessName: 'Clert Mart' }), '')
  assert.match(businessFormError({ businessName: '' }), /required/)
  assert.match(businessFormError({ businessName: '   ' }), /required/)
})

test('profileFormError needs a display name of 100 characters or fewer', () => {
  assert.equal(profileFormError('Clert'), '')
  assert.match(profileFormError('   '), /required/)
  assert.equal(profileFormError('a'.repeat(100)), '')
  assert.match(profileFormError('a'.repeat(101)), /100 characters/)
})

test('passwordFormError checks every rule, in order', () => {
  const ok = { current: 'admin123', next: 'new-pass-9', confirm: 'new-pass-9' }
  assert.equal(passwordFormError(ok), '')
  assert.match(passwordFormError({ ...ok, current: '' }), /current password/)
  assert.match(passwordFormError({ ...ok, next: 'short', confirm: 'short' }), /at least 8/)
  assert.match(passwordFormError({ ...ok, next: 'a'.repeat(73), confirm: 'a'.repeat(73) }), /72 characters/)
  assert.match(passwordFormError({ ...ok, next: 'admin123', confirm: 'admin123' }), /different/)
  assert.match(passwordFormError({ ...ok, confirm: 'something-else' }), /do not match/)
})

test('passwordFormError accepts exactly 8 and exactly 72 characters', () => {
  assert.equal(passwordFormError({ current: 'x', next: '12345678', confirm: '12345678' }), '')
  const long = 'a'.repeat(72)
  assert.equal(passwordFormError({ current: 'x', next: long, confirm: long }), '')
})
