import api from './api.js'

// NOTE: the database has no columns for "productsSupplied" and "notes" yet,
// so they are not saved. This is a decision for the next phase.
const fromApi = (s) => ({
  id: s.id,
  name: s.name,
  contactPerson: s.contact_person || '',
  phone: s.phone || '',
  email: s.email || '',
  address: s.address || '',
  productsSupplied: '',
  notes: '',
})

const toApi = (s) => ({
  name: s.name,
  contact_person: s.contactPerson,
  phone: s.phone,
  email: s.email,
  address: s.address,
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
