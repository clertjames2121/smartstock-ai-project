import { createContext, useContext, useEffect, useState } from 'react'

const STORAGE_KEY = 'smartstock_suppliers'
const SupplierContext = createContext(null)

// Sample suppliers with made-up contact details (first run only).
const initialSuppliers = [
  { id: 's1', name: 'Davao Fresh Foods Trading', contactPerson: 'Maria Santos', phone: '0917-000-0101', email: 'orders@davaofresh.example.com', address: 'Km 7, Lanang, Davao City', productsSupplied: 'Bakery, Snacks, Canned Goods', notes: 'Delivers every Monday and Thursday.' },
  { id: 's2', name: 'Mindanao Beverage Distributors', contactPerson: 'Jose Reyes', phone: '0917-000-0102', email: 'sales@mindanaobev.example.com', address: 'Matina, Davao City', productsSupplied: 'Beverages', notes: 'Minimum order of 10 cases.' },
  { id: 's3', name: 'Digos Dairy Supply', contactPerson: 'Ana Dela Cruz', phone: '0917-000-0103', email: 'hello@digosdairy.example.com', address: 'Zone 2, Digos City', productsSupplied: 'Dairy, Eggs', notes: 'Cold chain delivery. Pay on delivery.' },
  { id: 's4', name: 'HomeCare Essentials PH', contactPerson: 'Ramon Lim', phone: '0917-000-0104', email: 'trade@homecare.example.com', address: 'Bajada, Davao City', productsSupplied: 'Household, Toiletries', notes: '' },
]

function loadSuppliers() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : initialSuppliers
  } catch {
    return initialSuppliers
  }
}

export function SupplierProvider({ children }) {
  const [suppliers, setSuppliers] = useState(loadSuppliers)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(suppliers))
  }, [suppliers])

  const addSupplier = (data) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    setSuppliers((prev) => [{ ...data, id }, ...prev])
  }
  const updateSupplier = (id, data) => setSuppliers((prev) => prev.map((s) => (s.id === id ? { ...s, ...data } : s)))
  const deleteSupplier = (id) => setSuppliers((prev) => prev.filter((s) => s.id !== id))

  return (
    <SupplierContext.Provider value={{ suppliers, addSupplier, updateSupplier, deleteSupplier }}>
      {children}
    </SupplierContext.Provider>
  )
}

export const useSuppliers = () => useContext(SupplierContext)
