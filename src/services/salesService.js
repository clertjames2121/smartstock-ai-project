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
