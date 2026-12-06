import { createContext, useContext, useState } from 'react'
import * as authService from '../services/authService.js'
import * as settingsService from '../services/settingsService.js'
import { TOKEN_KEY } from '../services/api.js'

// The REAL login: the email + password are checked by the backend (Express + MySQL).
// The backend answers with a token (JWT). api.js saves the token under TOKEN_KEY and
// sends it with every request. Here we also keep the admin's name and email so the
// header and Settings page can show them without asking the server again.
const PROFILE_KEY = 'smartstock_admin'
const ROLES = ['admin', 'staff']

const AuthContext = createContext(null)

// A JWT is three parts joined by dots. The middle part holds the expiry time ("exp").
// We only READ it here, to avoid showing the dashboard with a token that already expired.
// The backend still does the real security check on every request.
function isTokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()
  } catch {
    return true // an unreadable token cannot be trusted
  }
}

// Decide if we are signed in when the app loads (so a page refresh keeps you signed in).
// Signed in = a token that has not expired AND a saved profile. Anything else is cleaned up.
function loadSession() {
  try {
    const token = localStorage.getItem(TOKEN_KEY)
    const profile = JSON.parse(localStorage.getItem(PROFILE_KEY))
    // A profile without a role comes from an older login: sign in again to get one.
    if (token && ROLES.includes(profile?.role) && !isTokenExpired(token)) return profile
  } catch {
    // fall through and clean up
  }
  authService.logout()
  localStorage.removeItem(PROFILE_KEY)
  return null
}

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(loadSession)

  // Async: waits for the backend. If the login is wrong, this THROWS an error,
  // and the Login page shows the message. If it works, the admin is stored.
  const login = async (email, password) => {
    const info = await authService.login(email.trim(), password) // { name, username, role }
    if (!ROLES.includes(info.role)) {
      // The server answered but sent no valid role: usually an old backend still running,
      // or the database was not updated yet. Do not stay half signed in.
      authService.logout()
      const err = new Error('Login worked but the account has no valid role. Restart the backend and make sure the database has the "role" column (backend/migrations/001_add_admin_role.sql).')
      err.isAppError = true // so the Login page shows this text as it is
      throw err
    }
    const session = { email: info.username, name: info.name, role: info.role } // the app uses "email", the API says "username"
    localStorage.setItem(PROFILE_KEY, JSON.stringify(session))
    setAdmin(session)
    return session // the Login page uses session.role to pick the first page
  }

  // Saves a new display name in the database, then updates the name shown in the header.
  // THROWS if the backend refuses, so the Settings page can show the message.
  const updateProfile = async (name) => {
    const info = await settingsService.updateProfile(name) // { name, email, role }
    const session = { ...admin, name: info.name }
    localStorage.setItem(PROFILE_KEY, JSON.stringify(session))
    setAdmin(session)
  }

  const logout = () => {
    authService.logout() // removes the token
    localStorage.removeItem(PROFILE_KEY)
    setAdmin(null)
  }

  return <AuthContext.Provider value={{ admin, login, logout, updateProfile }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)