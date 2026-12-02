import api from './api.js'

// The backend writes expiry statuses with capital letters; the frontend uses short codes.
const statusCode = {
  Expired: 'expired',
  'Expiring Soon': 'soon',
  Warning: 'warning',
  Safe: 'safe',
}

// Batches that still have stock, earliest expiry first (FEFO order).
export async function getBatches() {
  const { data } = await api.get('/inventory/batches')
  return data.map((b) => ({
    id: b.id,
    productId: b.product_id,
    productName: b.product_name,
    sku: b.sku,
    batchNo: b.batch_code || '',
    quantity: b.quantity,
    expiryDate: b.expiry_date,
    daysLeft: b.days_left,
    status: statusCode[b.status],
  }))
}

// Stock in: always creates a new batch. An empty batch number is made by the backend (B-001, B-002...).
export async function stockIn({ productId, quantity, expiryDate, batchNo, note }) {
  const { data } = await api.post('/inventory/stock-in', {
    productId,
    quantity,
    expiryDate,
    batchCode: batchNo || undefined,
    note: note || undefined,
  })
  return data.batchId
}

// Stock out: the backend takes the stock from the earliest-expiring batches first (FEFO).
// batchId is optional: when given, only that one batch is used (the Dispose button does this).
export async function stockOut({ productId, quantity, reason, note, batchId }) {
  await api.post('/inventory/stock-out', {
    productId,
    quantity,
    reason,
    note: note || undefined,
    batchId: batchId || undefined,
  })
}

// Adjustment: set one batch to the counted quantity.
export async function adjustBatch({ batchId, newQuantity, note }) {
  await api.post('/inventory/adjust', { batchId, newQuantity, note: note || undefined })
}

// Stock movement history (latest 100), renamed to the names the screens use.
export async function getMovements() {
  const { data } = await api.get('/inventory/movements')
  return data.map((m) => ({
    id: m.id,
    date: m.created_at.replace(' ', 'T'), // '2026-12-02 10:30:00' -> a date every browser understands
    productId: m.product_id,
    productName: m.product_name,
    type: m.type, // 'in' | 'out' | 'adjust' | 'sale'
    quantity: m.quantity, // plus = stock added, minus = stock removed
    batchNo: m.batch_code || '',
    note: m.note || '',
  }))
}
