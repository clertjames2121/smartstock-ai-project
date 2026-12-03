import api from './api.js'

// MySQL sums (SUM, COALESCE(SUM...)) can arrive as text like "1900.00".
// Charts and math need real numbers, so everything numeric goes through this.
const toNumber = (value) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

// Reads 'YYYY-MM-DD' or 'YYYY-MM-DD HH:MM:SS' (the format the backend sends) by hand.
// new Date('2026-12-03 14:05:00') is not valid ISO text and some browsers refuse it.
function parseDbDate(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(text ?? ''))
  if (!match) return null
  const [, y, m, d, hh = '0', mm = '0', ss = '0'] = match
  return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss))
}

const weekdayOf = (text) => parseDbDate(text)?.toLocaleDateString('en-US', { weekday: 'short' }) ?? text
const timeOf = (text) =>
  parseDbDate(text)?.toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) ?? ''

// Backend (snake_case, numbers as text)  ->  frontend (camelCase, real numbers).
// Exported so it can be tested without a server.
export function normalizeDashboard(data = {}) {
  return {
    totalProducts: toNumber(data.totalProducts),
    totalStock: toNumber(data.totalStock),
    today: {
      count: toNumber(data.today?.transactions),
      revenue: toNumber(data.today?.revenue),
    },
    lowStock: (data.lowStock ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      reorderLevel: toNumber(p.reorder_level),
      stock: toNumber(p.stock),
    })),
    expiring: (data.expiring ?? []).map((b) => ({
      id: b.id,
      productName: b.name,
      batchNo: b.batch_code || '',
      quantity: toNumber(b.quantity),
      expiryDate: b.expiry_date,
      daysLeft: toNumber(b.days_left),
    })),
    // One entry per day, oldest first (the backend already fills days without sales with 0).
    salesLast7Days: (data.salesLast7Days ?? []).map((d) => ({
      date: d.day,
      day: weekdayOf(d.day),
      revenue: toNumber(d.sales),
    })),
    bestSellers: (data.bestSellers ?? []).map((p) => ({ name: p.name, sold: toNumber(p.sold) })),
    recentTransactions: (data.recentTransactions ?? []).map((t) => ({
      id: t.id,
      receiptNo: t.receipt_no,
      total: toNumber(t.total),
      items: toNumber(t.items), // total units sold on the receipt
      createdAt: t.created_at,
      time: timeOf(t.created_at),
    })),
  }
}

// Everything the dashboard needs in one request (admin only).
export async function getDashboard() {
  const { data } = await api.get('/dashboard')
  return normalizeDashboard(data)
}
