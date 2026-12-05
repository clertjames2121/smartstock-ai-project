import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as settingsService from '../services/settingsService.js'
import { getErrorMessage } from '../services/api.js'
import { useAuth } from './AuthContext.jsx'

// The business settings now live in the database (the "settings" table), not in LocalStorage.
// Every setting looks like:
//   { businessName, address, phone, email, receiptFooter, lowStockAlerts, expiryAlerts }
// Everyone who is signed in can READ them (the POS prints receipts with them).
// Only an admin can CHANGE them (the backend refuses everyone else).
const defaults = {
  businessName: 'SmartStock Grocery',
  address: '',
  phone: '',
  email: '',
  receiptFooter: 'Thank you for shopping!',
  lowStockAlerts: true, // show the low-stock card on the Dashboard
  expiryAlerts: true,   // show the expiring-products card on the Dashboard
}

const SettingsContext = createContext(null)

export function SettingsProvider({ children }) {
  const { admin } = useAuth()
  const signedIn = Boolean(admin)
  const [settings, setSettings] = useState(defaults) // the defaults are shown until the real values arrive
  const [loaded, setLoaded] = useState(false) // true once the database values have arrived
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('') // message shown when the settings cannot be loaded

  // Ask the backend for the settings. Used after sign-in and by the "Try again" button.
  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setSettings(await settingsService.getSettings())
      setLoaded(true)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  // Load after someone signs in (the backend needs the token). Forget everything after logout.
  useEffect(() => {
    if (signedIn) reload()
    else { setSettings(defaults); setLoaded(false); setLoading(false); setError('') }
  }, [signedIn, reload])

  // Saves a change, then keeps what the database answered, so the screen always matches the database.
  // THROWS if the backend refuses (for example a blank name), so the form can show the message.
  // Returns the saved settings.
  const updateSettings = async (patch) => {
    const saved = await settingsService.updateSettings(patch)
    setSettings(saved)
    return saved
  }

  return (
    <SettingsContext.Provider value={{ settings, loaded, loading, error, reload, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  )
}

export const useSettings = () => useContext(SettingsContext)
