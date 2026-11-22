// Pure helpers for the Reports page: filtering, grouping and totals.
import { round2 } from './pos.js'

const pad = (n) => String(n).padStart(2, '0')
const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const localDay = (iso) => dayOf(new Date(iso))

// from/to are 'YYYY-MM-DD' (empty = no limit). Compares local calendar days.
export function filterByRange(sales, from, to) {
  return sales.filter((s) => {
    const day = localDay(s.date)
    return (!from || day >= from) && (!to || day <= to)
  })
}

export function summarize(sales) {
  const sum = (fn) => sales.reduce((total, s) => total + fn(s), 0)
  const revenue = sum((s) => s.total)
  const cost = sum((s) => s.items.reduce((c, i) => c + i.costPrice * i.quantity, 0))
  return {
    transactions: sales.length,
    revenue: round2(revenue),
    discounts: round2(sum((s) => s.discountAmount)),
    cost: round2(cost),
    profit: round2(revenue - cost), // gross profit = revenue after discounts - cost of goods sold
    average: sales.length ? round2(revenue / sales.length) : 0,
    units: sum((s) => s.items.reduce((u, i) => u + i.quantity, 0)),
  }
}

// mode: 'daily' | 'weekly' (weeks start Monday) | 'monthly'. Returns oldest first.
export function groupSales(sales, mode) {
  const groups = {}
  sales.forEach((s) => {
    const d = new Date(s.date)
    let key, label
    if (mode === 'monthly') {
      key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
      label = d.toLocaleDateString('en-PH', { month: 'short', year: 'numeric' })
    } else if (mode === 'weekly') {
      const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))
      key = dayOf(monday)
      label = `Week of ${monday.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`
    } else {
      key = dayOf(d)
      label = d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })
    }
    if (!groups[key]) groups[key] = { key, label, revenue: 0, transactions: 0 }
    groups[key].revenue = round2(groups[key].revenue + s.total)
    groups[key].transactions += 1
  })
  return Object.values(groups).sort((a, b) => a.key.localeCompare(b.key))
}

export function topProducts(sales, limit) {
  const totals = {}
  sales.forEach((s) => s.items.forEach((i) => {
    if (!totals[i.name]) totals[i.name] = { name: i.name, quantity: 0, amount: 0 }
    totals[i.name].quantity += i.quantity
    totals[i.name].amount = round2(totals[i.name].amount + i.lineTotal)
  }))
  return Object.values(totals).sort((a, b) => b.quantity - a.quantity).slice(0, limit)
}
