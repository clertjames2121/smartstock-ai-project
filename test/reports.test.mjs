// Tests for the Reports frontend helpers (no server and no browser needed).
// Run from the project root:  npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeBestSellers, normalizeInventoryReport, normalizeSalesReport } from '../src/services/reportService.js'
import { rangeError, seriesLabel } from '../src/utils/reports.js'

test('normalizeSalesReport converts text numbers and renames fields for the screen', () => {
  const report = normalizeSalesReport({
    summary: { transactions: '6', unitsSold: '17', grossSales: '1110.00', discounts: '45.00', revenue: '1065.00', cost: '790.00', grossProfit: '275.00', averageSale: '177.50' },
    series: { daily: [{ key: '2025-03-03', revenue: '255.00', transactions: '2' }], weekly: [], monthly: [] },
    transactions: [{ id: 3, receiptNo: 'RCP-000003', createdAt: '2025-03-05 09:00:00', items: '7', discount: '30.00', total: '450.00' }],
  })
  assert.deepEqual(report.summary, { transactions: 6, units: 17, grossSales: 1110, discounts: 45, revenue: 1065, cost: 790, profit: 275, average: 177.5 })
  assert.deepEqual(report.series.daily, [{ key: '2025-03-03', revenue: 255, transactions: 2 }])
  assert.deepEqual(report.transactions[0], { id: 3, receiptNo: 'RCP-000003', date: '2025-03-05T09:00:00', items: 7, discountAmount: 30, total: 450 })
})

test('normalizeSalesReport survives an empty or broken answer', () => {
  for (const input of [undefined, {}, { summary: { revenue: 'abc' } }]) {
    const report = normalizeSalesReport(input)
    assert.equal(report.summary.revenue, 0)
    assert.equal(report.summary.transactions, 0)
    assert.deepEqual(report.series, { daily: [], weekly: [], monthly: [] })
    assert.deepEqual(report.transactions, [])
  }
})

test('normalizeBestSellers maps units and amount', () => {
  assert.deepEqual(
    normalizeBestSellers({ items: [{ rank: 1, productId: 1, name: 'Milk', sku: 'MILK', unitsSold: '10', salesAmount: '750.00' }] }),
    [{ rank: 1, productId: 1, name: 'Milk', sku: 'MILK', quantity: 10, amount: 750 }]
  )
  assert.deepEqual(normalizeBestSellers(undefined), [])
})

test('normalizeInventoryReport keeps the status codes the Expiration page and stock helpers use', () => {
  const report = normalizeInventoryReport({
    summary: { totalProducts: 4, unitsInStock: '134', costValue: '5770.00', retailValue: '8430.00', expiredUnits: '10', expiredCostValue: '550.00' },
    byCategory: [{ category: 'Dairy', products: 1, units: '30', costValue: '1650.00', retailValue: '2250.00' }],
    batchStatus: { expired: 1, soon: 1, warning: 1, safe: 1 },
    lowStock: [{ id: 4, name: 'Soda', sku: 'SODA', stock: 0, reorderLevel: 5, status: 'out' }, { id: 2, name: 'Bread', sku: 'BRD', stock: 4, reorderLevel: 5, status: 'low' }],
  })
  assert.equal(report.summary.units, 134)
  assert.equal(report.summary.expiredValue, 550)
  assert.deepEqual(report.byCategory[0], { category: 'Dairy', products: 1, units: 30, cost: 1650, retail: 2250 })
  assert.deepEqual(Object.keys(report.batchStatus), ['expired', 'soon', 'warning', 'safe'])
  assert.deepEqual(report.lowStock.map((p) => p.status), ['out', 'low'])
})

test('normalizeInventoryReport survives an empty answer', () => {
  const report = normalizeInventoryReport()
  assert.equal(report.summary.totalProducts, 0)
  assert.deepEqual(report.byCategory, [])
  assert.deepEqual(report.batchStatus, { expired: 0, soon: 0, warning: 0, safe: 0 })
  assert.deepEqual(report.lowStock, [])
})

test('seriesLabel formats day, week and month keys without time zone shifts', () => {
  assert.equal(seriesLabel('2026-12-03', 'daily'), 'Dec 3')
  assert.equal(seriesLabel('2026-01-01', 'daily'), 'Jan 1')
  assert.equal(seriesLabel('2026-11-30', 'weekly'), 'Week of Nov 30')
  assert.equal(seriesLabel('2026-12', 'monthly'), 'Dec 2026')
  assert.equal(seriesLabel('garbage', 'daily'), 'garbage')
})

test('rangeError: empty dates and a good range are fine, a backwards range is not', () => {
  assert.equal(rangeError('', ''), '')
  assert.equal(rangeError('2026-12-01', ''), '')
  assert.equal(rangeError('', '2026-12-01'), '')
  assert.equal(rangeError('2026-12-01', '2026-12-01'), '')
  assert.equal(rangeError('2026-12-01', '2026-12-31'), '')
  assert.match(rangeError('2026-12-31', '2026-12-01'), /must not be after/)
})
