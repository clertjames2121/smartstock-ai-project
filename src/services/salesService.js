import api from './api.js'

// Make a sale. The backend picks the batches (FEFO), subtracts the stock and
// calculates the totals. The discount is sent as a peso AMOUNT (not percent).
export async function createSale({ items, discountAmount, cashReceived }) {
  const { data } = await api.post('/sales', {
    items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    discount: discountAmount,
    cashReceived,
  })
  return data // { saleId, receiptNo, subtotal, discount, total, cashReceived, change }
}

// Transaction history. The final screen shape is decided when the POS module is connected.
export async function getSales(from, to) {
  const { data } = await api.get('/sales', { params: { from, to } })
  return data
}

export async function getSale(id) {
  const { data } = await api.get(`/sales/${id}`)
  return data
}

// The saved sale from the database, shaped for the Receipt component.
// The database may split one product over several batches (FEFO), so those rows are merged
// into ONE receipt line per product.
export async function getReceipt(id) {
  const sale = await getSale(id)
  const byProduct = new Map()
  for (const row of sale.items) {
    const unitPrice = Number(row.unit_price)
    const line = byProduct.get(row.product_id) || { productId: row.product_id, name: row.name, unitPrice, quantity: 0 }
    line.quantity += row.quantity
    byProduct.set(row.product_id, line)
  }
  return {
    id: sale.receipt_no, // the real receipt number
    date: sale.created_at.replace(' ', 'T'), // "2026-12-03 10:15:00" -> a format every browser understands
    items: [...byProduct.values()].map((l) => ({ ...l, lineTotal: Math.round(l.unitPrice * l.quantity * 100) / 100 })),
    subtotal: Number(sale.subtotal),
    discountAmount: Number(sale.discount),
    total: Number(sale.total),
    cashReceived: Number(sale.cash_received),
    change: Number(sale.change_due),
  }
}
