import api from './api.js'

// The backend sends real numbers, but we still convert defensively
// (a missing or odd value becomes 0 instead of breaking the page).
const toNumber = (value) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

// For values that can honestly be "unknown" (for example days of stock left when nothing was sold).
const toNumberOrNull = (value) => (value === null || value === undefined || value === '' ? null : toNumber(value))

// Only these risk codes are known. Anything else falls back to a safe default.
const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback)
const STOCKOUT_CODES = ['out', 'critical', 'soon', 'ok', 'none']
const EXPIRY_CODES = ['high', 'medium', 'low', 'none', 'unknown']

const normalizeProduct = (p) => ({
  productId: p.productId,
  name: p.name,
  sku: p.sku,
  category: p.category,
  stock: toNumber(p.sellableStock), // units that can still be sold (not expired)
  expiredUnits: toNumber(p.expiredUnits),
  reorderLevel: toNumber(p.reorderLevel),
  unitsSold: toNumber(p.unitsSold),
  avgDaily: toNumber(p.avgDaily),
  trendPct: toNumberOrNull(p.trendPct),
  forecast7: toNumber(p.forecast7),
  forecast30: toNumber(p.forecast30),
  daysLeft: toNumberOrNull(p.daysLeft),
  stockoutRisk: pick(p.stockoutRisk, STOCKOUT_CODES, 'none'),
  reorder: toNumber(p.suggestedReorder),
  expiryRisk: pick(p.expiryRisk, EXPIRY_CODES, 'unknown'),
  unitsAtRisk: toNumber(p.unitsAtRisk),
  costAtRisk: toNumber(p.costAtRisk),
  riskBatches: (p.riskBatches ?? []).map((b) => ({
    batchCode: b.batchCode,
    quantity: toNumber(b.quantity),
    expiryDate: b.expiryDate,
    daysLeft: toNumber(b.daysLeft),
    unitsAtRisk: toNumber(b.unitsAtRisk),
  })),
})

const normalizeMover = (p) => ({
  productId: p.productId,
  name: p.name,
  avgDaily: toNumber(p.avgDaily),
  stock: toNumber(p.sellableStock),
})

// Backend answer  ->  the shape the Forecasting page uses.
// Exported so it can be tested without a server.
export function normalizeForecast(data = {}) {
  const a = data.assumptions ?? {}
  const s = data.summary ?? {}
  return {
    assumptions: {
      windowDays: toNumber(a.windowDays),
      historyDays: toNumber(a.historyDays), // days of sales really used (a new shop has fewer than the window)
      coverDays: toNumber(a.coverDays),
      safetyDays: toNumber(a.safetyDays),
      criticalDays: toNumber(a.criticalDays),
      soonDays: toNumber(a.soonDays),
      expirySoonDays: toNumber(a.expirySoonDays),
      expiryWarningDays: toNumber(a.expiryWarningDays),
    },
    hasSalesData: data.hasSalesData === true,
    summary: {
      products: toNumber(s.products),
      unitsSold: toNumber(s.unitsSold),
      averageDaily: toNumber(s.averageDailyUnits),
      outOfStock: toNumber(s.outOfStock),
      stockoutRisk: toNumber(s.stockoutRisk),
      needReorder: toNumber(s.needReorder),
      productsAtExpiryRisk: toNumber(s.productsAtExpiryRisk),
      unitsAtRisk: toNumber(s.unitsAtRisk),
      costAtRisk: toNumber(s.costAtRisk),
      expiredUnits: toNumber(s.expiredUnits),
    },
    daily: (data.daily ?? []).map((d) => ({ day: d.day, units: toNumber(d.units) })),
    products: (data.products ?? []).map(normalizeProduct),
    fastMoving: (data.fastMoving ?? []).map(normalizeMover),
    slowMoving: (data.slowMoving ?? []).map(normalizeMover),
  }
}

// Admin only. `days` = how many days of sales history to look at (7 to 90).
export async function getForecast(days = 30) {
  const { data } = await api.get('/forecast', { params: { days } })
  return normalizeForecast(data)
}

// Module 10b. Admin only. The backend asks Google Gemini to write a short explanation of the forecast numbers.
// Gemini can take a while to answer, so wait up to 30 seconds (the usual limit is 10).
export async function explainForecast(days = 30) {
  const { data } = await api.post('/forecast/explain', { days }, { timeout: 30000 })
  return { text: String(data.explanation ?? ''), model: String(data.model ?? '') }
}
