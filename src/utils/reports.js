// Small pure helpers for the Reports page.
// (The numbers themselves are calculated by the backend from the database.)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Chart label for one backend series key.
//   daily   '2026-12-03' -> 'Dec 3'
//   weekly  '2026-11-30' -> 'Week of Nov 30'   (the key is the Monday of that week)
//   monthly '2026-12'    -> 'Dec 2026'
// The parts are read by hand, so the browser's time zone can never shift the day.
export function seriesLabel(key, mode) {
  const [y, m, d] = String(key).split('-').map(Number)
  if (!y || !m) return String(key)
  if (mode === 'monthly') return `${MONTHS[m - 1]} ${y}`
  const day = `${MONTHS[m - 1]} ${d}`
  return mode === 'weekly' ? `Week of ${day}` : day
}

// Returns a message when the chosen dates cannot be used, or '' when they are fine.
// Empty dates are allowed (no limit), so "All time" works.
export function rangeError(from, to) {
  if (from && to && from > to) return 'The "From" date must not be after the "To" date.'
  return ''
}
