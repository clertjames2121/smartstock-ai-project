import api from './api.js'

// The backend sends real numbers for reports, but we still convert defensively
// (a missing or odd value becomes 0 instead of breaking a chart).
const toNumber = (value) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

// from/to are 'YYYY-MM-DD'. An empty value means "no limit", so it is simply not sent.
const rangeParams = (from, to) => {
  const params = {}
  if (from) params.from = from
  if (to) params.to = to
  return params
}

const normalizeSeries = (rows = []) =>
  rows.map((r) => ({ key: r.key, revenue: toNumber(r.revenue), transactions: toNumber(r.transactions) }))

// Backend answer  ->  the shape the Sales and revenue report uses.
// Exported so it can be tested without a server.
export function normalizeSalesReport(data = {}) {
  const s = data.summary ?? {}
  return {
    summary: {
      transactions: toNumber(s.transactions),
      units: toNumber(s.unitsSold),
      grossSales: toNumber(s.grossSales), // before discounts
      discounts: toNumber(s.discounts),
      revenue: toNumber(s.revenue), // after discounts
      cost: toNumber(s.cost),
      profit: toNumber(s.grossProfit), // estimated gross profit
      average: toNumber(s.averageSale),
    },
    series: {
      daily: normalizeSeries(data.series?.daily),
      weekly: normalizeSeries(data.series?.weekly),
      monthly: normalizeSeries(data.series?.monthly),
    },
    transactions: (data.transactions ?? []).map((t) => ({
      id: t.id,
      receiptNo: t.receiptNo,
      date: String(t.createdAt ?? '').replace(' ', 'T'), // "2026-12-03 10:15:00" -> a format every browser understands
      items: toNumber(t.items), // total units on the receipt
      discountAmount: toNumber(t.discount),
      total: toNumber(t.total),
    })),
  }
}

export function normalizeBestSellers(data = {}) {
  return (data.items ?? []).map((p) => ({
    rank: toNumber(p.rank),
    productId: p.productId,
    name: p.name,
    sku: p.sku,
    quantity: toNumber(p.unitsSold),
    amount: toNumber(p.salesAmount), // before discounts
  }))
}

export function normalizeInventoryReport(data = {}) {
  const s = data.summary ?? {}
  const b = data.batchStatus ?? {}
  return {
    summary: {
      totalProducts: toNumber(s.totalProducts),
      units: toNumber(s.unitsInStock),
      costValue: toNumber(s.costValue),
      retailValue: toNumber(s.retailValue),
      expiredUnits: toNumber(s.expiredUnits),
      expiredValue: toNumber(s.expiredCostValue),
    },
    byCategory: (data.byCategory ?? []).map((c) => ({
      category: c.category,
      products: toNumber(c.products),
      units: toNumber(c.units),
      cost: toNumber(c.costValue),
      retail: toNumber(c.retailValue),
    })),
    // The keys match the expiration status codes used by the Expiration page.
    batchStatus: { expired: toNumber(b.expired), soon: toNumber(b.soon), warning: toNumber(b.warning), safe: toNumber(b.safe) },
    lowStock: (data.lowStock ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      stock: toNumber(p.stock),
      reorderLevel: toNumber(p.reorderLevel),
      status: p.status === 'out' ? 'out' : 'low', // same codes as utils/stock.js
    })),
  }
}

// All reports are admin only.
export async function getSalesReport(from, to) {
  const { data } = await api.get('/reports/sales', { params: rangeParams(from, to) })
  return normalizeSalesReport(data)
}

export async function getBestSellers(from, to, limit = 10) {
  const { data } = await api.get('/reports/best-sellers', { params: { ...rangeParams(from, to), limit } })
  return normalizeBestSellers(data)
}

export async function getInventoryReport() {
  const { data } = await api.get('/reports/inventory')
  return normalizeInventoryReport(data)
}
