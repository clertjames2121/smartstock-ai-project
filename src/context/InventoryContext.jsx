import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useProducts } from './ProductContext.jsx'
import { addDays, getDaysLeft, getExpiryStatus } from '../utils/expiry.js'

// Data model
//   batch    = { id, productId, batchNo, quantity, expiryDate }   (one product can have many batches)
//   movement = { id, date, productId, productName, type: 'in' | 'out' | 'adjust', quantity (+/-), batchNo, note }
// A product's stock is NOT stored on the product anymore: it is the sum of its batch quantities.

const STORAGE_KEY = 'smartstock_inventory'
export const REASON_EXPIRED = 'Expired / disposed'
export const stockOutReasons = ['Sold / used', 'Damaged', REASON_EXPIRED, 'Other']

const InventoryContext = createContext(null)
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const batchNumber = (count) => `B-${String(count + 1).padStart(3, '0')}`

// Sample expiry offsets (days from today) per category, used only to build starting batches.
const sampleExpiry = {
  Dairy: [4, 14], Bakery: [3], Beverages: [180], 'Canned Goods': [400], Snacks: [120],
  Toiletries: [700], Household: [500], Others: [10, 25],
}

// First run: turn each Phase 2 product's old `stock` number into sample batches.
function seedFromProducts(products) {
  const batches = []
  const movements = []
  products.forEach((p) => {
    const stock = Number(p.stock) || 0
    if (stock <= 0) return
    let offsets = sampleExpiry[p.category] || [180]
    if (p.name === 'Yogurt Cup') offsets = [-2, 5] // demo: includes one expired batch
    const first = Math.ceil(stock * 0.4)
    const quantities = offsets.length === 2 ? [first, stock - first] : [stock]
    offsets.forEach((offset, i) => {
      if (quantities[i] <= 0) return
      const batchNo = batchNumber(batches.length)
      batches.push({ id: uid(), productId: p.id, batchNo, quantity: quantities[i], expiryDate: addDays(offset) })
      movements.push({
        id: uid(), date: new Date().toISOString(), productId: p.id, productName: p.name,
        type: 'in', quantity: quantities[i], batchNo, note: 'Opening balance (sample data)',
      })
    })
  })
  return { batches, movements }
}

function loadInventory(products) {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return JSON.parse(saved)
  } catch { /* fall through to seed */ }
  return seedFromProducts(products)
}

export function InventoryProvider({ children }) {
  const { products } = useProducts()
  const [data, setData] = useState(() => loadInventory(products))

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  }, [data])

  // Stock in: always creates a NEW batch with its own quantity and expiry date.
  const stockIn = ({ product, quantity, expiryDate, batchNo, note }) => {
    setData((prev) => {
      const number = batchNo.trim() || batchNumber(prev.batches.length)
      const batch = { id: uid(), productId: product.id, batchNo: number, quantity, expiryDate }
      const movement = {
        id: uid(), date: new Date().toISOString(), productId: product.id, productName: product.name,
        type: 'in', quantity, batchNo: number, note: note.trim() || 'Stock in',
      }
      return { batches: [...prev.batches, batch], movements: [movement, ...prev.movements] }
    })
  }

  // Stock out uses FEFO: take from the batch that expires first, then the next one, and so on.
  // Expired batches are skipped unless the reason is "Expired / disposed".
  const stockOut = ({ product, quantity, reason, note }) => {
    const includeExpired = reason === REASON_EXPIRED
    const eligible = data.batches
      .filter((b) => b.productId === product.id && b.quantity > 0 && (includeExpired || getDaysLeft(b.expiryDate) >= 0))
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
    const available = eligible.reduce((sum, b) => sum + b.quantity, 0)
    if (quantity > available) {
      return { ok: false, error: `Only ${available} unit(s) available${includeExpired ? '' : ' (expired batches excluded)'}.` }
    }

    let remaining = quantity
    const taken = {} // batchId -> units taken
    eligible.forEach((b) => {
      if (remaining <= 0) return
      taken[b.id] = Math.min(b.quantity, remaining)
      remaining -= taken[b.id]
    })

    setData((prev) => ({
      batches: prev.batches.map((b) => (taken[b.id] ? { ...b, quantity: b.quantity - taken[b.id] } : b)),
      movements: [
        ...prev.batches.filter((b) => taken[b.id]).map((b) => ({
          id: uid(), date: new Date().toISOString(), productId: product.id, productName: product.name,
          type: 'out', quantity: -taken[b.id], batchNo: b.batchNo, note: note.trim() ? `${reason}: ${note.trim()}` : reason,
        })),
        ...prev.movements,
      ],
    }))
    return { ok: true }
  }

  // Sale: deduct several products at once using FEFO, skipping expired batches.
  // All-or-nothing: if any item is short, nothing is changed.
  const sellItems = (lines, saleId) => {
    const taken = {} // batchId -> units taken
    for (const { product, quantity } of lines) {
      const eligible = data.batches
        .filter((b) => b.productId === product.id && b.quantity > 0 && getDaysLeft(b.expiryDate) >= 0)
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
      const available = eligible.reduce((sum, b) => sum + b.quantity, 0)
      if (quantity > available) {
        return { ok: false, error: `${product.name}: only ${available} unit(s) available (expired batches excluded).` }
      }
      let remaining = quantity
      eligible.forEach((b) => {
        if (remaining <= 0) return
        taken[b.id] = Math.min(b.quantity, remaining)
        remaining -= taken[b.id]
      })
    }
    const names = Object.fromEntries(lines.map((l) => [l.product.id, l.product.name]))
    setData((prev) => ({
      batches: prev.batches.map((b) => (taken[b.id] ? { ...b, quantity: b.quantity - taken[b.id] } : b)),
      movements: [
        ...prev.batches.filter((b) => taken[b.id]).map((b) => ({
          id: uid(), date: new Date().toISOString(), productId: b.productId, productName: names[b.productId],
          type: 'out', quantity: -taken[b.id], batchNo: b.batchNo, note: `Sale ${saleId}`,
        })),
        ...prev.movements,
      ],
    }))
    return { ok: true }
  }

  // Adjustment: set one batch to the counted quantity (e.g. after a physical stock count).
  const adjustBatch = ({ batch, newQuantity, note }) => {
    const delta = newQuantity - batch.quantity
    if (delta === 0) return
    setData((prev) => ({
      batches: prev.batches.map((b) => (b.id === batch.id ? { ...b, quantity: newQuantity } : b)),
      movements: [{
        id: uid(), date: new Date().toISOString(), productId: batch.productId, productName: batch.productName,
        type: 'adjust', quantity: delta, batchNo: batch.batchNo, note: note.trim(),
      }, ...prev.movements],
    }))
  }

  return (
    <InventoryContext.Provider value={{ ...data, stockIn, stockOut, adjustBatch, sellItems }}>
      {children}
    </InventoryContext.Provider>
  )
}

export const useInventory = () => useContext(InventoryContext)

// Products with a computed `stock` (sum of their batches).
export function useProductsWithStock() {
  const { products } = useProducts()
  const { batches } = useInventory()
  return useMemo(
    () => products.map((p) => ({
      ...p,
      stock: batches.filter((b) => b.productId === p.id).reduce((sum, b) => sum + b.quantity, 0),
    })),
    [products, batches]
  )
}

// Batches that still have stock, joined with product info and expiry status, earliest expiry first (FEFO order).
export function useBatchList() {
  const { products } = useProducts()
  const { batches } = useInventory()
  return useMemo(() => {
    const byId = Object.fromEntries(products.map((p) => [p.id, p]))
    return batches
      .filter((b) => b.quantity > 0 && byId[b.productId])
      .map((b) => {
        const daysLeft = getDaysLeft(b.expiryDate)
        return { ...b, productName: byId[b.productId].name, sku: byId[b.productId].sku, daysLeft, status: getExpiryStatus(daysLeft) }
      })
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
  }, [products, batches])
}
