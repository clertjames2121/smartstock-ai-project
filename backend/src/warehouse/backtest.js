// "Algorithm improvement": which way of guessing tomorrow's sales is most accurate on the shop's OWN history?
// Every method is tested the same way (a "backtest"): for each of the last 28 days, pretend we only knew the days
// before it, make a guess, and compare the guess with what really happened. The score is the MAE
// (mean absolute error = the average miss in units per day). A LOWER MAE is better.
//
//   simple average     the average of the previous 14 days (this is how the Forecasting page works today)
//   weighted average   the previous 14 days, where newer days count more (weights 1, 2, 3 ... 14)
//   same weekday       the average of the same weekday in the previous 4 weeks (catches busy Fridays and Saturdays)

export const TEST_DAYS = 28
export const WINDOW = 14
export const MIN_DAYS_WITH_SALES = 7

export const methods = {
  simple: (series, t) => {
    let sum = 0
    for (let i = t - WINDOW; i < t; i++) sum += series[i]
    return sum / WINDOW
  },
  weighted: (series, t) => {
    let sum = 0
    let weights = 0
    for (let k = 1; k <= WINDOW; k++) { sum += series[t - WINDOW + k - 1] * k; weights += k }
    return sum / weights
  },
  weekday: (series, t) => (series[t - 7] + series[t - 14] + series[t - 21] + series[t - 28]) / 4,
}

export const methodNames = {
  simple: 'Simple average (14 days)',
  weighted: 'Weighted average (recent days count more)',
  weekday: 'Same weekday (last 4 weeks)',
}

const round2 = (n) => Math.round(n * 100) / 100

// `series` = units sold per day, oldest first, with 0 for days without sales. It needs at least 56 numbers.
export function backtest(series) {
  const needed = TEST_DAYS + 28
  if (!Array.isArray(series) || series.length < needed) return { available: false, reason: 'Not enough days of history.' }
  const used = series.slice(-needed)
  const daysWithSales = used.filter((n) => n > 0).length
  if (daysWithSales < MIN_DAYS_WITH_SALES) {
    return { available: false, reason: `Needs at least ${MIN_DAYS_WITH_SALES} days with sales in the last ${needed} days (found ${daysWithSales}).` }
  }

  const results = Object.keys(methods).map((key) => {
    let miss = 0
    for (let t = used.length - TEST_DAYS; t < used.length; t++) miss += Math.abs(methods[key](used, t) - used[t])
    return { key, name: methodNames[key], mae: round2(miss / TEST_DAYS) }
  })
  const best = results.reduce((a, b) => (b.mae < a.mae ? b : a))
  const simple = results.find((r) => r.key === 'simple')
  const improvementPct = simple.mae > 0 ? round2(((simple.mae - best.mae) / simple.mae) * 100) : 0
  return { available: true, testDays: TEST_DAYS, daysWithSales, methods: results, best: best.key, improvementPct }
}
