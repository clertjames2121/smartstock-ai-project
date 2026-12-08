// Tests for the warehouse helpers that need no database: the forecast backtest and the calendar rows.
// Run from the backend folder:   npm test
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { backtest, methods, TEST_DAYS } from '../src/warehouse/backtest.js'
import { dateRow, datesBetween } from '../src/warehouse/etl.js'

describe('backtest', () => {
  test('too little history is reported, not guessed', () => {
    assert.equal(backtest([1, 2, 3]).available, false)
    assert.equal(backtest(new Array(56).fill(0)).available, false) // no sales at all
    assert.equal(backtest([...new Array(50).fill(0), 5, 5, 5, 0, 0, 0]).available, false) // only 3 days with sales
  })

  test('a flat shop: every method is exact, nothing is "better"', () => {
    const r = backtest(new Array(70).fill(10))
    assert.equal(r.available, true)
    assert.equal(r.testDays, TEST_DAYS)
    for (const m of r.methods) assert.equal(m.mae, 0)
    assert.equal(r.improvementPct, 0)
  })

  test('a weekly pattern is learned by the same-weekday method (and not by a plain average)', () => {
    // 10 units on weekday 0 to 4 and 40 on weekday 5 and 6, repeated for 10 weeks
    const week = [10, 10, 10, 10, 10, 40, 40]
    const series = Array.from({ length: 70 }, (_, i) => week[i % 7])
    const r = backtest(series)
    const mae = Object.fromEntries(r.methods.map((m) => [m.key, m.mae]))
    assert.equal(mae.weekday, 0) // it repeats exactly
    assert.ok(mae.simple > 5)
    assert.equal(r.best, 'weekday')
    assert.equal(r.improvementPct, 100)
  })

  test('the methods themselves: simple = average of 14 days, weighted favours the newest day', () => {
    const series = [...new Array(14).fill(0), 14] // day 14 is the one being guessed; the 14 days before are 0
    assert.equal(methods.simple(series, 14), 0)
    const rising = Array.from({ length: 15 }, (_, i) => i) // 0,1,2 ... 14
    assert.equal(methods.simple(rising, 14), 6.5) // (0..13)/14
    assert.ok(methods.weighted(rising, 14) > 6.5) // weights 1..14: newer (bigger) days count more
  })
})

describe('calendar rows', () => {
  test('dateRow works out the weekday, quarter and weekend flag', () => {
    // 2025-03-08 is a Saturday
    assert.deepEqual(dateRow('2025-03-08'), [20250308, '2025-03-08', 2025, 1, 3, 'March', 8, 6, 'Saturday', 1])
    assert.deepEqual(dateRow('2025-03-03'), [20250303, '2025-03-03', 2025, 1, 3, 'March', 3, 1, 'Monday', 0])
    assert.equal(dateRow('2025-12-31')[3], 4) // Q4
  })
  test('datesBetween includes both ends, also across a month and a leap day', () => {
    assert.deepEqual(datesBetween('2024-02-28', '2024-03-01'), ['2024-02-28', '2024-02-29', '2024-03-01'])
    assert.deepEqual(datesBetween('2025-03-03', '2025-03-03'), ['2025-03-03'])
    assert.deepEqual(datesBetween('2025-03-04', '2025-03-03'), [])
  })
})
