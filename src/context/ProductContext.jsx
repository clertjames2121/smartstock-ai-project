import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as productService from '../services/productService.js'
import { getErrorMessage } from '../services/api.js'
import { useAuth } from './AuthContext.jsx'

// Products now come from the real backend (Express + MySQL), not LocalStorage.
// Every product looks like:
//   { id, name, sku, category, costPrice, sellingPrice, reorderLevel, supplierId, stock, nearestExpiry }
// `stock` is added up by the database from the product's batches. It is read-only here.
const ProductContext = createContext(null)

export function ProductProvider({ children }) {
  const { admin } = useAuth()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('') // message shown when the list cannot be loaded

  // Ask the backend for the product list.
  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setProducts(await productService.getProducts())
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  // Load after login (the backend needs the token). Clear everything after logout.
  useEffect(() => {
    if (admin) reload()
    else { setProducts([]); setError('') }
  }, [admin, reload])

  // After a change, fetch the list again so the screen always matches the database.
  // These functions THROW if the backend refuses (for example a duplicate SKU),
  // so the form or page that called them can show the message.
  const refresh = async () => setProducts(await productService.getProducts())

  const addProduct = async (data) => {
    await productService.createProduct(data)
    await refresh()
  }
  const updateProduct = async (id, data) => {
    await productService.updateProduct(id, data)
    await refresh()
  }
  const deleteProduct = async (id) => {
    await productService.deleteProduct(id)
    await refresh()
  }

  return (
    <ProductContext.Provider value={{ products, loading, error, reload, addProduct, updateProduct, deleteProduct }}>
      {children}
    </ProductContext.Provider>
  )
}

export const useProducts = () => useContext(ProductContext)