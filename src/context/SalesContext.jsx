import { createContext, useContext, useEffect, useState } from 'react'
import { useProducts } from './ProductContext.jsx'
import { round2 } from '../utils/pos.js'

// sale = { id, date, items: [{ productId, name, sku, unitPrice, costPrice, quantity, lineTotal }],
//          subtotal, discountType, discountValue, discountAmount, total, cashReceived, change }
// Stored newest first.

const STORAGE_KEY = 'smartstock_sales'
const SalesContext = createContext(null)

// Builds 6 days of fake sales history so the dashboard and (later) reports have something to show.
// These are flagged `sample: true` and do NOT touch inventory.
function seedSampleSales(products) {
  if (products.length === 0) return []
  let seed = 7
  const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  const raw = []
  for (let daysAgo = 6; daysAgo >= 1; daysAgo--) {
    const count = 5 + Math.floor(rand() * 5)
    for (let t = 0; t < count; t++) {
      const items = []
      const lineCount = 1 + Math.floor(rand() * 3)
      for (let i = 0; i < lineCount; i++) {
        const p = products[Math.floor(rand() * products.length)]
        if (items.some((x) => x.productId === p.id)) continue
        const quantity = 1 + Math.floor(rand() * 3)
        items.push({ productId: p.id, name: p.name, sku: p.sku, unitPrice: p.sellingPrice, costPrice: p.costPrice, quantity, lineTotal: round2(p.sellingPrice * quantity) })
      }
      const subtotal = round2(items.reduce((sum, i) => sum + i.lineTotal, 0))
      const cashReceived = Math.ceil(subtotal / 50) * 50
      const date = new Date()
      date.setDate(date.getDate() - daysAgo)
      date.setHours(8 + Math.floor(rand() * 12), Math.floor(rand() * 60), 0, 0)
      raw.push({
        date: date.toISOString(), items, subtotal, discountType: 'none', discountValue: 0, discountAmount: 0,
        total: subtotal, cashReceived, change: round2(cashReceived - subtotal), sample: true,
      })
    }
  }
  raw.sort((a, b) => a.date.localeCompare(b.date))
  return raw.map((s, i) => ({ id: `TX-${1001 + i}`, ...s })).reverse()
}

function loadSales(products) {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return JSON.parse(saved)
  } catch { /* fall through to seed */ }
  return seedSampleSales(products)
}

export function SalesProvider({ children }) {
  const { products } = useProducts()
  const [sales, setSales] = useState(() => loadSales(products))

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sales))
  }, [sales])

  // Next transaction number: highest existing number + 1.
  const nextSaleId = () => {
    const max = sales.reduce((m, s) => Math.max(m, Number(s.id.replace('TX-', '')) || 0), 1000)
    return `TX-${max + 1}`
  }
  const addSale = (sale) => setSales((prev) => [sale, ...prev])

  return <SalesContext.Provider value={{ sales, addSale, nextSaleId }}>{children}</SalesContext.Provider>
}

export const useSales = () => useContext(SalesContext)
