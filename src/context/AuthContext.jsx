import { createContext, useContext, useState } from 'react'

// DEMO AUTH ONLY: credentials are hard-coded in the frontend.
// In a later phase this is replaced by a real Express + MySQL login.
export const DEMO_ADMIN = { email: 'admin@smartstock.com', password: 'admin123', name: 'Store Owner' }
const STORAGE_KEY = 'smartstock_admin'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  // Read the saved session once, so a page refresh keeps you signed in.
  const [admin, setAdmin] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) } catch { return null }
  })

  const login = (email, password) => {
    if (email.trim().toLowerCase() === DEMO_ADMIN.email && password === DEMO_ADMIN.password) {
      const session = { email: DEMO_ADMIN.email, name: DEMO_ADMIN.name }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
      setAdmin(session)
      return true
    }
    return false
  }

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY)
    setAdmin(null)
  }

  return <AuthContext.Provider value={{ admin, login, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
