import { createContext, useContext, useEffect, useState } from 'react'

const STORAGE_KEY = 'smartstock_settings'
// Every LocalStorage key the app uses for data (the login session is kept separate).
const DATA_KEYS = ['smartstock_products', 'smartstock_inventory', 'smartstock_sales', 'smartstock_suppliers', STORAGE_KEY]

const defaults = {
  businessName: 'SmartStock Grocery',
  address: '',
  phone: '',
  email: '',
  receiptFooter: 'Thank you for shopping!',
  adminName: 'Store Owner',
  lowStockAlerts: true, // show the low-stock card on the Dashboard
  expiryAlerts: true,   // show the expiring-products card on the Dashboard
}

const SettingsContext = createContext(null)

function loadSettings() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? { ...defaults, ...JSON.parse(saved) } : defaults
  } catch {
    return defaults
  }
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(loadSettings)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  const updateSettings = (patch) => setSettings((prev) => ({ ...prev, ...patch }))

  // Clears products, inventory, sales, suppliers and settings, then reloads so the sample data is rebuilt.
  const resetDemoData = () => {
    DATA_KEYS.forEach((key) => localStorage.removeItem(key))
    window.location.reload()
  }

  return <SettingsContext.Provider value={{ settings, updateSettings, resetDemoData }}>{children}</SettingsContext.Provider>
}

export const useSettings = () => useContext(SettingsContext)
