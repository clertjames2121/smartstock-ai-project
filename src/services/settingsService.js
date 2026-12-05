import api from './api.js'

// Backend (snake_case)  ->  frontend (camelCase).
// An empty (null) text becomes '' so the form inputs never receive null.
export const fromApi = (s) => ({
  businessName: s.business_name || '',
  address: s.address || '',
  phone: s.phone || '',
  email: s.email || '',
  receiptFooter: s.receipt_footer || '',
  lowStockAlerts: Boolean(s.low_stock_alerts),
  expiryAlerts: Boolean(s.expiry_alerts),
})

// Frontend -> backend. Only the fields that were given are sent (a partial update),
// so turning on one alert switch never overwrites the business name.
const apiNames = {
  businessName: 'business_name',
  address: 'address',
  phone: 'phone',
  email: 'email',
  receiptFooter: 'receipt_footer',
  lowStockAlerts: 'low_stock_alerts',
  expiryAlerts: 'expiry_alerts',
}
export const toApi = (patch) =>
  Object.fromEntries(Object.entries(patch).filter(([key]) => apiNames[key]).map(([key, value]) => [apiNames[key], value]))

export async function getSettings() {
  const { data } = await api.get('/settings')
  return fromApi(data)
}

// Returns the full, updated settings as the database now holds them.
export async function updateSettings(patch) {
  const { data } = await api.put('/settings', toApi(patch))
  return fromApi(data)
}

// Changes the display name of the logged-in account. Returns { name, email, role }.
export async function updateProfile(name) {
  const { data } = await api.put('/settings/profile', { name })
  return { name: data.name, email: data.username, role: data.role } // the app says "email", the API says "username"
}

export async function changePassword(currentPassword, newPassword) {
  await api.put('/settings/password', { current_password: currentPassword, new_password: newPassword })
}
