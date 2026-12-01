import api, { TOKEN_KEY } from './api.js'

// Log in with the real backend. Saves the token and returns the admin's info.
export async function login(email, password) {
  const { data } = await api.post('/auth/login', { email, password })
  localStorage.setItem(TOKEN_KEY, data.token)
  return data.admin // { name, username }
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY)
}

export const isLoggedIn = () => Boolean(localStorage.getItem(TOKEN_KEY))
