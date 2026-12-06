import api from './api.js'

// Backend (snake_case, numbers as text)  ->  frontend (camelCase, real numbers)
const fromApi = (p) => ({
  id: p.id,
  name: p.name,
  sku: p.sku,
  category: p.category || '',
  costPrice: Number(p.cost_price),
  sellingPrice: Number(p.selling_price),
  reorderLevel: p.reorder_level,
  supplierId: p.supplier_id ?? '',
  stock: Number(p.stock ?? 0), // sellable units only (expired batches are not counted)
  expiredStock: Number(p.expired_stock ?? 0),
  nearestExpiry: p.nearest_expiry || null,
})

// Frontend  ->  backend. The form's empty supplier ('') is sent as null.
const toApi = (p) => ({
  name: p.name,
  sku: p.sku,
  category: p.category,
  cost_price: p.costPrice,
  selling_price: p.sellingPrice,
  reorder_level: p.reorderLevel,
  supplier_id: p.supplierId === '' ? null : p.supplierId,
})

export async function getProducts() {
  const { data } = await api.get('/products')
  return data.map(fromApi)
}

export async function createProduct(product) {
  const { data } = await api.post('/products', toApi(product))
  return data.id
}

export async function updateProduct(id, product) {
  await api.put(`/products/${id}`, toApi(product))
}

export async function deleteProduct(id) {
  await api.delete(`/products/${id}`)
}
