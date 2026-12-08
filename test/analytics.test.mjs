// Tests for the Analytics frontend helper (no server and no browser needed).
// Run from the project root:  npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeAnalytics } from '../src/services/analyticsService.js'
import { navItems } from '../src/data/navigation.js'

test('normalizeAnalytics turns text numbers into numbers', () => {
  const a = normalizeAnalytics({
    status: { lastRun: null, facts: '4', products: '2', dates: '10', pending: '1' },
    overview: { transactions: '3', units: '11', grossSales: '124.00', discounts: '6.4', revenue: '117.6', cost: '70', profit: '47.6', marginPct: '40.48' },
    byWeekday: [{ name: 'Monday', units: '5', revenue: '57.6', transactions: '1' }],
    pairs: [{ a: 'A', b: 'B', together: '1', supportPct: '33.33', confidenceAB: '50', confidenceBA: '50' }],
    totalBaskets: '3',
    backtest: { available: true, testDays: 28, best: 'weekday', improvementPct: '12.5', methods: [{ key: 'simple', name: 'Simple', mae: '4' }] },
  })
  assert.deepEqual(a.status, { lastRun: null, facts: 4, products: 2, dates: 10, pending: 1 })
  assert.equal(a.overview.revenue, 117.6)
  assert.equal(a.byWeekday[0].units, 5)
  assert.equal(a.pairs[0].supportPct, 33.33)
  assert.equal(a.totalBaskets, 3)
  assert.deepEqual(a.backtest.methods, [{ key: 'simple', name: 'Simple', mae: 4 }])
  assert.equal(a.backtest.improvementPct, 12.5)
})

test('normalizeAnalytics survives an empty or broken answer', () => {
  for (const input of [undefined, {}, { overview: { revenue: 'abc' } }]) {
    const a = normalizeAnalytics(input)
    assert.equal(a.overview.revenue, 0)
    assert.deepEqual(a.byCategory, [])
    assert.deepEqual(a.pairs, [])
    assert.equal(a.backtest.available, false)
    assert.equal(typeof a.backtest.reason, 'string')
  }
})

test('the Analytics page is for admins only', () => {
  const item = navItems.find((i) => i.path === '/analytics')
  assert.ok(item)
  assert.deepEqual(item.roles, ['admin'])
})
