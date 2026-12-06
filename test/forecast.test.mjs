// Tests for the Forecasting frontend helpers (no server and no browser needed).
// Run from the project root:  npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import axios from 'axios'

// Node has no browser localStorage, so use a tiny stand-in (api.js reads the token from it).
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }

const { default: api, getErrorMessage } = await import('../src/services/api.js')
const { explainForecast, normalizeForecast } = await import('../src/services/forecastService.js')
const { expiryOrder, expiryRiskStyle, stockLastsText, stockoutOrder, stockoutStyle, trendText } = await import('../src/utils/forecast.js')

const sampleProduct = {
  productId: 2, name: 'Milk', sku: 'MILK', category: 'Dairy',
  sellableStock: '25', expiredUnits: '8', reorderLevel: 10, unitsSold: '30', avgDaily: '1.00', trendPct: 0,
  forecast7: 7, forecast30: '30', daysLeft: '25.0', stockoutRisk: 'ok', suggestedReorder: '0',
  expiryRisk: 'high', unitsAtRisk: '5', costAtRisk: '275.00',
  riskBatches: [{ batchCode: 'M-1', quantity: '5', expiryDate: '2026-12-08', daysLeft: '3', unitsAtRisk: '2' }],
}

test('normalizeForecast converts text numbers and renames fields for the screen', () => {
  const f = normalizeForecast({
    assumptions: { windowDays: '30', historyDays: 30, coverDays: 14, safetyDays: 3, criticalDays: 3, soonDays: 7, expirySoonDays: 7, expiryWarningDays: 30 },
    hasSalesData: true,
    summary: { products: '6', unitsSold: 195, averageDailyUnits: '6.5', outOfStock: 1, stockoutRisk: 1, needReorder: 2, productsAtExpiryRisk: 3, unitsAtRisk: '80', costAtRisk: '2475.00', expiredUnits: 8 },
    daily: [{ day: '2026-12-04', units: '16' }],
    products: [sampleProduct],
    fastMoving: [{ productId: 3, name: 'Bread', avgDaily: '3', sellableStock: '6' }],
    slowMoving: [{ productId: 6, name: 'Sugar', avgDaily: 0, sellableStock: 40 }],
  })
  assert.equal(f.assumptions.windowDays, 30)
  assert.equal(f.hasSalesData, true)
  assert.equal(f.summary.averageDaily, 6.5)
  assert.equal(f.summary.costAtRisk, 2475)
  assert.deepEqual(f.daily, [{ day: '2026-12-04', units: 16 }])

  const milk = f.products[0]
  assert.equal(milk.stock, 25) // sellableStock -> stock
  assert.equal(milk.reorder, 0) // suggestedReorder -> reorder
  assert.equal(milk.daysLeft, 25)
  assert.equal(milk.costAtRisk, 275)
  assert.deepEqual(milk.riskBatches[0], { batchCode: 'M-1', quantity: 5, expiryDate: '2026-12-08', daysLeft: 3, unitsAtRisk: 2 })
  assert.deepEqual(f.fastMoving[0], { productId: 3, name: 'Bread', avgDaily: 3, stock: 6 })
  assert.deepEqual(f.slowMoving[0], { productId: 6, name: 'Sugar', avgDaily: 0, stock: 40 })
})

test('normalizeForecast keeps "unknown" as null instead of turning it into 0', () => {
  const [p] = normalizeForecast({ products: [{ ...sampleProduct, daysLeft: null, trendPct: null }] }).products
  assert.equal(p.daysLeft, null)
  assert.equal(p.trendPct, null)
  // a real 0 stays 0
  const [zero] = normalizeForecast({ products: [{ ...sampleProduct, daysLeft: 0, trendPct: 0 }] }).products
  assert.equal(zero.daysLeft, 0)
  assert.equal(zero.trendPct, 0)
})

test('normalizeForecast replaces unknown risk codes with safe defaults', () => {
  const [p] = normalizeForecast({ products: [{ ...sampleProduct, stockoutRisk: 'banana', expiryRisk: 7 }] }).products
  assert.equal(p.stockoutRisk, 'none')
  assert.equal(p.expiryRisk, 'unknown')
  // every code the page can receive has a label and a color
  for (const code of ['out', 'critical', 'soon', 'ok', 'none']) assert.ok(stockoutStyle[code].label && stockoutStyle[code].className)
  for (const code of ['high', 'medium', 'low', 'none', 'unknown']) assert.ok(expiryRiskStyle[code].label && expiryRiskStyle[code].className)
})

test('normalizeForecast survives an empty or broken answer', () => {
  for (const input of [undefined, {}, { summary: { unitsSold: 'abc' }, products: undefined }]) {
    const f = normalizeForecast(input)
    assert.equal(f.hasSalesData, false)
    assert.equal(f.summary.unitsSold, 0)
    assert.equal(f.assumptions.historyDays, 0)
    assert.deepEqual(f.products, [])
    assert.deepEqual(f.daily, [])
    assert.deepEqual(f.fastMoving, [])
    assert.deepEqual(f.slowMoving, [])
  }
})

test('hasSalesData is only true when the backend says true', () => {
  assert.equal(normalizeForecast({ hasSalesData: 'yes' }).hasSalesData, false)
  assert.equal(normalizeForecast({ hasSalesData: true }).hasSalesData, true)
})

test('stockLastsText: out, no sales, under one day, and whole days', () => {
  assert.equal(stockLastsText({ stockoutRisk: 'out', daysLeft: null }), 'Out now')
  assert.equal(stockLastsText({ stockoutRisk: 'none', daysLeft: null }), 'No recent sales')
  assert.equal(stockLastsText({ stockoutRisk: 'critical', daysLeft: 0.4 }), 'Less than 1 day')
  assert.equal(stockLastsText({ stockoutRisk: 'critical', daysLeft: 1.4 }), '~1 day(s)')
  assert.equal(stockLastsText({ stockoutRisk: 'soon', daysLeft: 6.9 }), '~6 day(s)')
})

test('trendText shows a sign, a zero, or a dash when there is no trend', () => {
  assert.equal(trendText(8), '+8%')
  assert.equal(trendText(-3), '-3%')
  assert.equal(trendText(0), '0%')
  assert.equal(trendText(null), '-')
})

test('urgency order puts the worst risk first', () => {
  assert.deepEqual(Object.keys(stockoutOrder).sort((a, b) => stockoutOrder[a] - stockoutOrder[b]), ['out', 'critical', 'soon', 'ok', 'none'])
  assert.deepEqual(Object.keys(expiryOrder).sort((a, b) => expiryOrder[a] - expiryOrder[b]), ['high', 'medium', 'low', 'none', 'unknown'])
})

// ---------------------------------------------------------------------------
// Module 10b: "Explain with AI"
// ---------------------------------------------------------------------------
// Replace the real network with a fake one. It remembers every request, and answers with `reply`.
let requests = []
function fakeServer(reply) {
  requests = []
  api.defaults.adapter = async (config) => {
    requests.push({ method: config.method, url: config.url, body: config.data ? JSON.parse(config.data) : undefined, timeout: config.timeout })
    const result = typeof reply === 'function' ? reply(config) : reply
    if (result instanceof Error) throw result
    return { data: result, status: 200, statusText: 'OK', headers: {}, config }
  }
}

test('explainForecast sends the chosen days to POST /forecast/explain and waits up to 30 seconds', async () => {
  fakeServer({ explanation: 'Bread runs out in 2 days.', model: 'gemini-test' })
  const result = await explainForecast(14)
  assert.deepEqual(result, { text: 'Bread runs out in 2 days.', model: 'gemini-test' })
  assert.deepEqual(requests, [{ method: 'post', url: '/forecast/explain', body: { days: 14 }, timeout: 30000 }])
})

test('explainForecast asks for 30 days when no days are given', async () => {
  fakeServer({ explanation: 'x', model: 'm' })
  await explainForecast()
  assert.equal(requests[0].body.days, 30)
})

test('explainForecast turns a missing answer into empty text instead of breaking', async () => {
  fakeServer({})
  assert.deepEqual(await explainForecast(30), { text: '', model: '' })
})

test('"not set up" and other refusals show the backend message', async () => {
  const message = 'AI explanations are not set up. Add GEMINI_API_KEY to backend/.env and restart the backend.'
  fakeServer((config) => new axios.AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, {
    status: 503, data: { error: message }, headers: {}, config,
  }))
  await assert.rejects(() => explainForecast(30), (error) => {
    assert.equal(getErrorMessage(error), message)
    return true
  })
})

test('no connection shows the friendly "Cannot reach the server" message', async () => {
  fakeServer((config) => new axios.AxiosError('Network Error', 'ERR_NETWORK', config))
  await assert.rejects(() => explainForecast(30), (error) => {
    assert.match(getErrorMessage(error), /Cannot reach the server/)
    return true
  })
})
