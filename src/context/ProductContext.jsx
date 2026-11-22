import { createContext, useContext, useEffect, useState } from 'react'
import { initialProducts } from '../data/initialProducts.js'

const STORAGE_KEY = 'smartstock_products'
const ProductContext = createContext(null)

function loadProducts() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : initialProducts
  } catch {
    return initialProducts
  }
}

export function ProductProvider({ children }) {
  const [products, setProducts] = useState(loadProducts)
  const [loading, setLoading] = useState(true)

  // Short fake delay so the loading state is visible. A real API call replaces this later.
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 400)
    return () => clearTimeout(timer)
  }, [])

  // Save to LocalStorage every time products change.
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(products))
  }, [products])

  const addProduct = (data) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    setProducts((prev) => [{ ...data, id }, ...prev])
  }
  const updateProduct = (id, data) =>
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...data } : p)))
  const deleteProduct = (id) => setProducts((prev) => prev.filter((p) => p.id !== id))

  return (
    <ProductContext.Provider value={{ products, loading, addProduct, updateProduct, deleteProduct }}>
      {children}
    </ProductContext.Provider>
  )
}

export const useProducts = () => useContext(ProductContext)
