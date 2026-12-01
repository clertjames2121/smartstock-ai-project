import api from './api.js'

// Everything the dashboard needs in one request.
// The final screen shape is decided when the Dashboard module is connected.
export async function getDashboard() {
  const { data } = await api.get('/dashboard')
  return data
}
