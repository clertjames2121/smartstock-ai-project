// Rule-based stock status (NOT AI): compares stock with the reorder level.
export function getStockStatus(product) {
  if (product.stock === 0) return 'out'
  if (product.stock <= product.reorderLevel) return 'low'
  return 'ok'
}

export const stockStatusStyle = {
  out: { label: 'Out of stock', className: 'bg-red-100 text-red-700' },
  low: { label: 'Low stock', className: 'bg-orange-100 text-orange-700' },
  ok: { label: 'In stock', className: 'bg-brand-100 text-brand-600' },
}
