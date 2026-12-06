import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as inventoryService from '../services/inventoryService.js'
import { getErrorMessage } from '../services/api.js'
import { useAuth } from './AuthContext.jsx'
import { useProducts } from './ProductContext.jsx'

// Inventory now comes from the real backend (Express + MySQL), not LocalStorage.
//   batch    = { id, productId, productName, sku, batchNo, quantity, expiryDate, daysLeft, status }
//   movement = { id, date, productId, productName, type: 'in' | 'out' | 'adjust' | 'sale', quantity (+/-), batchNo, note }
// A product's stock is NOT stored on the product: the database adds up its batches
// and sends the total with every product (see ProductContext).

export const REASON_EXPIRED = 'Expired / disposed'
export const stockOutReasons = ['Sold / used', 'Damaged', REASON_EXPIRED, 'Other']

const InventoryContext = createContext(null)

export function InventoryProvider({ children }) {
  const { admin } = useAuth()
  const isAdmin = admin?.role === 'admin' // only admins may read the movement history (the backend refuses staff)
  const { reload: reloadProducts } = useProducts()
  const [batches, setBatches] = useState([])
  const [movements, setMovements] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('') // message shown when inventory cannot be loaded

  // Ask the backend for the batches and the movement history.
  const load = async () => {
    const [newBatches, newMovements] = await Promise.all([
      inventoryService.getBatches(),
      isAdmin ? inventoryService.getMovements() : Promise.resolve([]),
    ])
    setBatches(newBatches)
    setMovements(newMovements)
  }

  // Load with a "Loading..." message (first load and the Retry button).
  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      await load()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  // Load after login (the backend needs the token). Clear everything after logout.
  useEffect(() => {
    if (admin) {
      localStorage.removeItem('smartstock_inventory') // old fake inventory from before the database
      reload()
    } else {
      setBatches([])
      setMovements([])
      setError('')
    }
  }, [admin, reload])

  // After a change, fetch everything again so the screen always matches the database.
  // The product list is reloaded too, because every product's stock total comes from there.
  const refresh = async () => {
    try {
      await load()
      setError('')
    } catch (err) {
      setError(getErrorMessage(err))
    }
    await reloadProducts()
  }

  // These functions THROW if the backend refuses (for example "Only 3 unit(s) available"),
  // so the form that called them can show the message.
  const stockIn = async (data) => {
    await inventoryService.stockIn(data)
    await refresh()
  }
  const stockOut = async (data) => {
    await inventoryService.stockOut(data)
    await refresh()
  }
  const adjustBatch = async ({ batch, newQuantity, note }) => {
    await inventoryService.adjustBatch({ batchId: batch.id, newQuantity, note })
    await refresh()
  }

  return (
    <InventoryContext.Provider value={{ batches, movements, loading, error, reload, refresh, stockIn, stockOut, adjustBatch }}>
      {children}
    </InventoryContext.Provider>
  )
}

export const useInventory = () => useContext(InventoryContext)

// Products with their stock. The database already added up each product's batches,
// so this is simply the product list (kept as a hook so other pages did not need to change).
export function useProductsWithStock() {
  return useProducts().products
}

// Batches that still have stock, with product info and expiry status, earliest expiry first (FEFO order).
// The backend already sorts them and works out daysLeft and status.
export function useBatchList() {
  return useInventory().batches
}
