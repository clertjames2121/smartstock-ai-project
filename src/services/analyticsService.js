import api from './api.js'

const toNumber = (value) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

// Backend answer -> the shape the Analytics page uses. Exported so it can be tested without a server.
export function normalizeAnalytics(data = {}) {
  const o = data.overview ?? {}
  const s = data.status ?? {}
  const b = data.backtest ?? {}
  return {
    status: {
      lastRun: s.lastRun ?? null,
      facts: toNumber(s.facts),
      products: toNumber(s.products),
      dates: toNumber(s.dates),
      pending: toNumber(s.pending), // sold items that are not in the warehouse yet
    },
    overview: {
      transactions: toNumber(o.transactions), units: toNumber(o.units), grossSales: toNumber(o.grossSales),
      discounts: toNumber(o.discounts), revenue: toNumber(o.revenue), cost: toNumber(o.cost),
      profit: toNumber(o.profit), marginPct: toNumber(o.marginPct),
    },
    byWeekday: (data.byWeekday ?? []).map((r) => ({ name: r.name, units: toNumber(r.units), revenue: toNumber(r.revenue), transactions: toNumber(r.transactions) })),
    byCategory: (data.byCategory ?? []).map((r) => ({ category: r.category, units: toNumber(r.units), revenue: toNumber(r.revenue), profit: toNumber(r.profit) })),
    byMonth: (data.byMonth ?? []).map((r) => ({ key: r.key, units: toNumber(r.units), revenue: toNumber(r.revenue), profit: toNumber(r.profit) })),
    topProducts: (data.topProducts ?? []).map((r) => ({ name: r.name, units: toNumber(r.units), revenue: toNumber(r.revenue), profit: toNumber(r.profit) })),
    pairs: (data.pairs ?? []).map((r) => ({
      a: r.a, b: r.b, together: toNumber(r.together), supportPct: toNumber(r.supportPct),
      confidenceAB: toNumber(r.confidenceAB), confidenceBA: toNumber(r.confidenceBA),
    })),
    totalBaskets: toNumber(data.totalBaskets),
    backtest: b.available
      ? {
          available: true,
          testDays: toNumber(b.testDays),
          best: b.best,
          improvementPct: toNumber(b.improvementPct),
          methods: (b.methods ?? []).map((m) => ({ key: m.key, name: m.name, mae: toNumber(m.mae) })),
        }
      : { available: false, reason: b.reason || 'Not enough history yet.' },
  }
}

// from/to are 'YYYY-MM-DD'. An empty value is simply not sent.
export async function getAnalytics(from, to) {
  const params = {}
  if (from) params.from = from
  if (to) params.to = to
  const { data } = await api.get('/analytics', { params })
  return normalizeAnalytics(data)
}

// mode: 'incremental' (only new sales) or 'full' (load everything again)
export async function refreshWarehouse(mode = 'incremental') {
  const { data } = await api.post('/analytics/refresh', { mode })
  return data
}
