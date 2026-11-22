// Money helpers for the POS. Always round to 2 decimals to avoid 0.1 + 0.2 style errors.
export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100

// type: 'none' | 'percent' | 'fixed'. The discount can never go below 0 or above the subtotal.
export function calcTotals(subtotal, type, value) {
  let discountAmount = 0
  if (type === 'percent') discountAmount = (subtotal * Math.min(Math.max(value, 0), 100)) / 100
  else if (type === 'fixed') discountAmount = Math.min(Math.max(value, 0), subtotal)
  discountAmount = round2(discountAmount)
  return { discountAmount, total: round2(subtotal - discountAmount) }
}
