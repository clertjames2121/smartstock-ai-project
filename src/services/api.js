import axios from 'axios'

// The login token is saved here after a successful login.
export const TOKEN_KEY = 'smartstock_token'

// One shared Axios instance. Every service file uses this, so the address
// and the login token are set in ONE place.
const api = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || 'http://localhost:4000/api',
  // Give up after 10 seconds. A free host (Render) sleeps when idle and needs about a minute to wake up,
  // so a deployed site can set VITE_API_TIMEOUT_MS=60000.
  timeout: Number(import.meta.env?.VITE_API_TIMEOUT_MS) || 10000,
})

// Before every request: attach the token (if we have one).
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// After every response: if the backend says "not logged in", forget the token.
// (The login request itself is skipped, because a wrong password also returns 401.)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isLogin = error.config?.url === '/auth/login'
    if (error.response?.status === 401 && !isLogin) {
      localStorage.removeItem(TOKEN_KEY)
      if (typeof window !== 'undefined') window.location.assign('/login')
    }
    return Promise.reject(error)
  }
)

// Turns any error into one readable sentence for the screen.
export function getErrorMessage(error) {
  if (error.response) return error.response.data?.error || `Server error (${error.response.status})`
  if (error.code === 'ECONNABORTED') return 'The server took too long to answer.'
  return 'Cannot reach the server. Is the backend running?'
}

export default api
