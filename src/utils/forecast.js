// Small pure helpers for the Forecasting page.
// (The numbers themselves are calculated by the backend from the database.)

// Colors and labels for the stockout risk codes sent by the backend.
export const stockoutStyle = {
  out: { label: 'Out of stock', className: 'bg-red-100 text-red-700' },
  critical: { label: 'Critical', className: 'bg-red-100 text-red-700' },
  soon: { label: 'Soon', className: 'bg-orange-100 text-orange-700' },
  ok: { label: 'OK', className: 'bg-brand-100 text-brand-600' },
  none: { label: 'No recent sales', className: 'bg-slate-100 text-slate-600' },
}

// Colors and labels for the expiration risk codes sent by the backend.
export const expiryRiskStyle = {
  high: { label: 'High', className: 'bg-red-100 text-red-700' },
  medium: { label: 'Medium', className: 'bg-orange-100 text-orange-700' },
  low: { label: 'Low', className: 'bg-yellow-100 text-yellow-700' },
  none: { label: 'None', className: 'bg-brand-100 text-brand-600' },
  unknown: { label: 'Not known', className: 'bg-slate-100 text-slate-600' },
}

// Order for "most urgent first" lists.
export const stockoutOrder = { out: 0, critical: 1, soon: 2, ok: 3, none: 4 }
export const expiryOrder = { high: 0, medium: 1, low: 2, none: 3, unknown: 4 }

// How long the stock will last, as text.
export function stockLastsText(product) {
  if (product.stockoutRisk === 'out') return 'Out now'
  if (product.daysLeft === null) return 'No recent sales'
  if (product.daysLeft < 1) return 'Less than 1 day'
  return `~${Math.floor(product.daysLeft)} day(s)`
}

// +8%, -3%, 0%, or a dash when there is not enough history to compare.
export function trendText(pct) {
  if (pct === null) return '-'
  return `${pct > 0 ? '+' : ''}${pct}%`
}
