import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as supplierService from '../services/supplierService.js'
import { getErrorMessage } from '../services/api.js'
import { useAuth } from './AuthContext.jsx'

// Suppliers now come from the real backend (Express + MySQL), not LocalStorage.
// Every supplier looks like:
//   { id, name, contactPerson, phone, email, address, notes, products: [{ id, name, sku }], productCount }
// `id` is the real MySQL number. `products` are read-only: they are the products whose
// supplier is set in the product form (products.supplier_id).
const SupplierContext = createContext(null)

export function SupplierProvider({ children }) {
  const { admin } = useAuth()
  const isAdmin = admin?.role === 'admin' // the backend only lets admins read suppliers
  const [suppliers, setSuppliers] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('') // message shown when the list cannot be loaded

  // Ask the backend for the supplier list. Pass false to refresh quietly (no "Loading..." text).
  const reload = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true)
    setError('')
    try {
      setSuppliers(await supplierService.getSuppliers())
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  // Load after an admin signs in (the backend needs the token). Staff never load suppliers.
  // Clear everything after logout.
  useEffect(() => {
    if (isAdmin) reload()
    else { setSuppliers([]); setError(''); setLoading(false) }
  }, [isAdmin, reload])

  // After a change, fetch the list again so the screen always matches the database.
  // These functions THROW if the backend refuses (for example a duplicate name),
  // so the form or page that called them can show the message.
  const refresh = async () => setSuppliers(await supplierService.getSuppliers())

  const addSupplier = async (data) => {
    await supplierService.createSupplier(data)
    await refresh()
  }
  const updateSupplier = async (id, data) => {
    await supplierService.updateSupplier(id, data)
    await refresh()
  }
  const deleteSupplier = async (id) => {
    await supplierService.deleteSupplier(id)
    await refresh()
  }

  return (
    <SupplierContext.Provider value={{ suppliers, loading, error, reload, addSupplier, updateSupplier, deleteSupplier }}>
      {children}
    </SupplierContext.Provider>
  )
}

export const useSuppliers = () => useContext(SupplierContext)
