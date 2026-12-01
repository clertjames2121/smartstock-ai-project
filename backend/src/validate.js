// Small helpers for checking data that comes from a request.

// A real number such as 75 or "75.50" (not empty text, not null, not true/false)
export const isNumber = (v) =>
  typeof v !== 'boolean' && v !== null && v !== '' && Number.isFinite(Number(v))

// A whole number such as 3 (not 2.5)
export const isWholeNumber = (v) => isNumber(v) && Number.isInteger(Number(v))

// A real calendar date written as YYYY-MM-DD. "2026-02-31" is rejected.
export const isDate = (v) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v
