import api from './api.js'

// Backend (snake_case)  ->  frontend (camelCase).
// `products` are the products linked to the supplier through products.supplier_id.
// They come from the database, so they cannot be typed in by hand.
const fromApi = (s) => ({
  id: s.id,
  name: s.name,
  contactPerson: s.contact_person || '',
  phone: s.phone || '',
  email: s.email || '',
  address: s.address || '',
  notes: s.notes || '',
  products: (s.products || []).map((p) => ({ id: p.id, name: p.name, sku: p.sku })),
  productCount: s.product_count ?? 0,
})

// Frontend -> backend. Only the supplier's own columns are sent (never the linked products).
const toApi = (s) => ({
  name: s.name,
  contact_person: s.contactPerson,
  phone: s.phone,
  email: s.email,
  address: s.address,
  notes: s.notes,
})

export async function getSuppliers() {
  const { data } = await api.get('/suppliers')
  return data.map(fromApi)
}

export async function createSupplier(supplier) {
  const { data } = await api.post('/suppliers', toApi(supplier))
  return data.id
}

export async function updateSupplier(id, supplier) {
  await api.put(`/suppliers/${id}`, toApi(supplier))
}

export async function deleteSupplier(id) {
  await api.delete(`/suppliers/${id}`)
}
