import { useMemo, useState } from 'react'
import { Minus, Plus, Printer, Search, ShoppingCart, Trash2 } from 'lucide-react'
import { useBatchList, useInventory, useProductsWithStock } from '../context/InventoryContext.jsx'
import { createSale, getReceipt } from '../services/salesService.js'
import { getErrorMessage } from '../services/api.js'
import { calcTotals, round2 } from '../utils/pos.js'
import { formatPHP } from '../utils/format.js'
import Modal from '../components/Modal.jsx'
import Receipt from '../components/Receipt.jsx'

const inputClass = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-sage-100'

export default function POS() {
  const products = useProductsWithStock()
  const batches = useBatchList()
  const { refresh } = useInventory() // reloads batches and every product's stock from the database

  const [search, setSearch] = useState('')
  const [cart, setCart] = useState([]) // [{ productId, quantity }]
  const [discountType, setDiscountType] = useState('none')
  const [discountValue, setDiscountValue] = useState('')
  const [cash, setCash] = useState('')
  const [message, setMessage] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [busy, setBusy] = useState(false) // true while a sale is being saved (blocks a double click)

  // Units that can really be sold: expired batches are not sellable.
  const sellable = useMemo(() => {
    const map = {}
    batches.forEach((b) => { if (b.status !== 'expired') map[b.productId] = (map[b.productId] || 0) + b.quantity })
    return map
  }, [batches])

  const q = search.trim().toLowerCase()
  const matches = products.filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))

  // Cart lines with full product info and line totals.
  const lines = cart
    .map((item) => {
      const product = products.find((p) => p.id === item.productId)
      return product ? { product, quantity: item.quantity, lineTotal: round2(product.sellingPrice * item.quantity) } : null
    })
    .filter(Boolean)
  const subtotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0))
  const { discountAmount, total } = calcTotals(subtotal, discountType, Number(discountValue) || 0)
  const cashAmount = Number(cash)
  const enoughCash = cash !== '' && cashAmount >= total
  const change = enoughCash ? round2(cashAmount - total) : 0

  const addToCart = (product) => {
    const available = sellable[product.id] || 0
    const inCart = cart.find((i) => i.productId === product.id)?.quantity || 0
    if (inCart + 1 > available) {
      setMessage(available === 0 ? `${product.name} has no sellable stock.` : `Only ${available} of ${product.name} available.`)
      return
    }
    setMessage('')
    setCart(inCart
      ? cart.map((i) => (i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i))
      : [...cart, { productId: product.id, quantity: 1 }])
  }

  const setQuantity = (productId, value) => {
    const available = sellable[productId] || 0
    const quantity = Math.max(1, Math.min(available, Math.floor(Number(value)) || 1))
    setCart(cart.map((i) => (i.productId === productId ? { ...i, quantity } : i)))
  }

  // Press Enter after typing/scanning a barcode: exact SKU match, or the only search result.
  const handleSearchKey = (e) => {
    if (e.key !== 'Enter') return
    const exact = products.find((p) => p.sku.toLowerCase() === search.trim().toLowerCase())
    const target = exact || (matches.length === 1 ? matches[0] : null)
    if (target) { addToCart(target); setSearch('') }
    else setMessage('No single product matches. Pick one from the list.')
  }

  // Save the sale in the database. The BACKEND picks the batches (FEFO), subtracts the stock and
  // works out the totals; this page only sends the cart, the discount and the cash.
  const handleCompleteSale = async () => {
    if (busy || lines.length === 0 || !enoughCash) return
    setBusy(true)
    setMessage('')
    let saved = null
    try {
      saved = await createSale({ items: cart, discountAmount, cashReceived: cashAmount })
    } catch (err) {
      setMessage(getErrorMessage(err)) // e.g. "Not enough sellable stock for ..."; the cart is kept
    }
    if (saved) {
      // The sale is in the database, so the cart is finished.
      setCart([])
      setDiscountType('none')
      setDiscountValue('')
      setCash('')
      try {
        setReceipt(await getReceipt(saved.saleId)) // the real receipt, read back from the database
      } catch {
        setMessage(`Sale ${saved.receiptNo} was saved, but the receipt could not be loaded.`)
      }
    }
    await refresh() // after a sale (or a refused sale) the stock on screen must match the database
    setBusy(false)
  }

  return (
    <div className="space-y-7">
      <div className="border-b border-line pb-6">
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.11em] text-muted">Counter</p>
        <h1>Point of Sale</h1>
        <p className="mt-1 text-sm text-muted">Sales are saved in the database and take stock from the earliest-expiring batch first.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
        {/* Product picker */}
        <div className="space-y-4">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={handleSearchKey}
              placeholder="Search product, or type a barcode and press Enter" className={`${inputClass} h-12 pl-10`} />
          </div>
          {message && <p className="rounded-xl bg-orange-50 px-3 py-2 text-sm text-orange-700">{message}</p>}

          {matches.length === 0 ? (
            <p className="rounded-2xl bg-white p-10 text-center text-sm text-muted shadow-sm">No products found.</p>
          ) : (
            <div className="grid max-h-[65vh] gap-3 overflow-y-auto sm:grid-cols-2 2xl:grid-cols-3">
              {matches.map((p) => {
                const available = sellable[p.id] || 0
                return (
                  <button key={p.id} onClick={() => addToCart(p)} disabled={available === 0}
                    className="rounded-2xl bg-white p-4 text-left shadow-sm transition hover:bg-sage-50 hover:ring-1 hover:ring-sage-300 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white disabled:hover:ring-0">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-xs text-muted">{p.sku}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[15px] font-semibold">{formatPHP(p.sellingPrice)}</span>
                      <span className={`text-xs ${available === 0 ? 'text-red-700' : 'text-muted'}`}>{available === 0 ? 'Not available' : `${available} available`}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Cart */}
        <section className="self-start rounded-2xl bg-white p-6 shadow-sm xl:sticky xl:top-6">
          <h2 className="mb-3 flex items-center gap-2 border-b border-line pb-4 text-[17px] font-semibold"><ShoppingCart size={18} /> Cart</h2>

          {lines.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Cart is empty. Click a product to add it.</p>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map(({ product, quantity, lineTotal }) => (
                <li key={product.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{product.name}</p>
                      <p className="text-xs text-muted">{formatPHP(product.sellingPrice)} each</p>
                    </div>
                    <button onClick={() => setCart(cart.filter((i) => i.productId !== product.id))} className="rounded-lg p-1.5 text-red-700 hover:bg-red-50" aria-label={`Remove ${product.name}`}><Trash2 size={16} /></button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <button onClick={() => setQuantity(product.id, quantity - 1)} className="rounded-lg border border-line p-1.5 hover:bg-paper-2" aria-label="Decrease"><Minus size={14} /></button>
                      <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(product.id, e.target.value)} className="w-14 rounded-lg border border-line py-1 text-center text-sm" />
                      <button onClick={() => setQuantity(product.id, quantity + 1)} className="rounded-lg border border-line p-1.5 hover:bg-paper-2" aria-label="Increase"><Plus size={14} /></button>
                    </div>
                    <span className="font-medium">{formatPHP(lineTotal)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 space-y-3 border-t border-line pt-4 text-sm">
            <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{formatPHP(subtotal)}</span></div>

            <div className="flex gap-2">
              <select value={discountType} onChange={(e) => setDiscountType(e.target.value)} className={inputClass}>
                <option value="none">No discount</option>
                <option value="percent">Discount %</option>
                <option value="fixed">Discount ₱</option>
              </select>
              {discountType !== 'none' && (
                <input type="number" min="0" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} placeholder="0" className={inputClass} />
              )}
            </div>
            {discountAmount > 0 && <div className="flex justify-between text-red-700"><span>Discount</span><span>-{formatPHP(discountAmount)}</span></div>}

            <div className="flex justify-between text-lg font-semibold"><span>Total</span><span>{formatPHP(total)}</span></div>

            <div className="flex gap-2">
              <input type="number" min="0" step="0.01" value={cash} onChange={(e) => setCash(e.target.value)} placeholder="Cash received" className={inputClass} />
              <button onClick={() => setCash(String(total))} disabled={lines.length === 0} className="whitespace-nowrap rounded-xl border border-line px-3 text-sm font-medium hover:bg-paper-2 disabled:opacity-50">Exact</button>
            </div>
            {cash !== '' && !enoughCash && lines.length > 0 && (
              <p className="text-red-700">Short by {formatPHP(round2(total - cashAmount))}</p>
            )}
            <div className="flex justify-between"><span className="text-muted">Change</span><span className="font-semibold">{formatPHP(change)}</span></div>

            <button onClick={handleCompleteSale} disabled={busy || lines.length === 0 || !enoughCash}
              className="w-full rounded-xl bg-brand-500 py-3.5 font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500">
              {busy ? 'Saving sale...' : 'Complete sale'}
            </button>
            {lines.length > 0 && (
              <button onClick={() => { setCart([]); setCash(''); setMessage('') }} disabled={busy} className="w-full text-sm text-muted hover:text-red-700">Clear cart</button>
            )}
          </div>
        </section>
      </div>

      {receipt && (
        <Modal title="Sale completed" onClose={() => setReceipt(null)}>
          <Receipt sale={receipt} />
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => window.print()} className="flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper-2"><Printer size={16} /> Print receipt</button>
            <button onClick={() => setReceipt(null)} className="rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">New sale</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
