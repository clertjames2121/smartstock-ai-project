// Small helpers that turn the sales list into dashboard numbers.
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
const sameDay = (iso, date) => dayKey(new Date(iso)) === dayKey(date)

export function getTodayStats(sales) {
  const today = sales.filter((s) => sameDay(s.date, new Date()))
  return { count: today.length, revenue: today.reduce((sum, s) => sum + s.total, 0) }
}

// One entry per day for the last 7 days, oldest first.
export function getLast7Days(sales) {
  const days = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    days.push({
      day: d.toLocaleDateString('en-US', { weekday: 'short' }),
      revenue: sales.filter((s) => sameDay(s.date, d)).reduce((sum, s) => sum + s.total, 0),
    })
  }
  return days
}

export function getBestSellers(sales, limit) {
  const totals = {}
  sales.forEach((s) => s.items.forEach((i) => { totals[i.name] = (totals[i.name] || 0) + i.quantity }))
  return Object.entries(totals).map(([name, sold]) => ({ name, sold })).sort((a, b) => b.sold - a.sold).slice(0, limit)
}

// `sales` is stored newest first, so the first entries are the most recent.
export function getRecentTransactions(sales, limit) {
  return sales.slice(0, limit).map((s) => ({
    id: s.id,
    time: new Date(s.date).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }),
    items: s.items.reduce((sum, i) => sum + i.quantity, 0),
    total: s.total,
  }))
}
