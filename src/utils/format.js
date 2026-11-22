// Currency formatting for the Philippine peso.
export const formatPHP = (value) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value)
