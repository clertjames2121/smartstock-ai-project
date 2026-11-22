// Date helpers + expiration status rules (rule-based, NOT AI).
// Dates are stored as 'YYYY-MM-DD' strings so they are easy to save in LocalStorage and MySQL later.
const MS_PER_DAY = 86400000

const pad = (n) => String(n).padStart(2, '0')
const parseDate = (text) => {
  const [y, m, d] = text.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// Today + n days as 'YYYY-MM-DD' (n can be negative).
export function addDays(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Days from today until the expiry date. Negative = already expired.
export function getDaysLeft(expiryDate) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((parseDate(expiryDate) - today) / MS_PER_DAY)
}

// Thresholds: expired < 0, expiring soon <= 7, warning <= 30, otherwise safe.
export function getExpiryStatus(daysLeft) {
  if (daysLeft < 0) return 'expired'
  if (daysLeft <= 7) return 'soon'
  if (daysLeft <= 30) return 'warning'
  return 'safe'
}

export const expiryStatusStyle = {
  expired: { label: 'Expired', className: 'bg-red-100 text-red-700' },
  soon: { label: 'Expiring Soon', className: 'bg-orange-100 text-orange-700' },
  warning: { label: 'Warning', className: 'bg-yellow-100 text-yellow-700' },
  safe: { label: 'Safe', className: 'bg-brand-100 text-brand-600' },
}

export function describeDaysLeft(daysLeft) {
  if (daysLeft < 0) return `Expired ${Math.abs(daysLeft)} day(s) ago`
  if (daysLeft === 0) return 'Expires today'
  return `${daysLeft} day(s) left`
}

export const formatDate = (text) =>
  parseDate(text).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' })
