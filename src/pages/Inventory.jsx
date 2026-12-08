import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, PackageX, Search } from 'lucide-react'
import { useBatchList, useInventory, useProductsWithStock } from '../context/InventoryContext.jsx'
import { getStockStatus, stockStatusStyle } from '../utils/stock.js'
import { expiryStatusStyle, formatDate } from '../utils/expiry.js'
import Modal from '../components/Modal.jsx'
import StatCard from '../components/StatCard.jsx'
import { StockInForm, StockOutForm } from '../components/InventoryForms.jsx'

const moveType = {
  in: { label: 'Stock in', className: 'bg-brand-100 text-brand-600' },
  out: { label: 'Stock out', className: 'bg-red-100 text-red-700' },
  adjust: { label: 'Adjustment', className: 'bg-blue-100 text-blue-700' },
  sale: { label: 'Sale', className: 'bg-purple-100 text-purple-700' }, // made by the POS (Module 6)
}

export default function Inventory() {
  const products = useProductsWithStock()
  const batches = useBatchList()
  const { movements, loading, error, reload, stockIn, stockOut } = useInventory()
  const [tab, setTab] = useState('stock') // 'stock' | 'history'
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [modal, setModal] = useState(null) // { type: 'in' | 'out', productId? }

  const totalUnits = products.reduce((sum, p) => sum + p.stock, 0)
  const lowCount = products.filter((p) => getStockStatus(p) === 'low').length
  const outCount = products.filter((p) => getStockStatus(p) === 'out').length

  // Earliest-expiring batch per product (batches are already sorted by expiry).
  const nearestExpiry = useMemo(() => {
    const map = {}
    batches.forEach((b) => { if (!map[b.productId]) map[b.productId] = b })
    return map
  }, [batches])

  const visibleProducts = products.filter((p) => {
    const q = search.trim().toLowerCase()
    return !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
  })
  const visibleMoves = movements.filter((m) => typeFilter === 'All' || m.type === typeFilter).slice(0, 100)

  // The forms catch errors from these. The window only closes when the backend accepted the change.
  const handleStockIn = async (data) => { await stockIn(data); setModal(null) }
  const handleStockOut = async (data) => { await stockOut(data); setModal(null) }

  const tabClass = (name) =>
    `rounded-xl px-4 py-2.5 text-sm font-semibold ${tab === name ? 'bg-ink text-paper' : 'border border-line bg-white text-slate-600 hover:bg-paper-2'}`
  const inputClass = 'rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500'

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-6">
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.11em] text-muted">Stock</p>
          <h1>Inventory</h1>
          <p className="mt-1 text-sm text-muted">Stock levels and every stock movement</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setModal({ type: 'in' })} className="flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">
            <ArrowDownToLine size={18} /> Stock in
          </button>
          <button onClick={() => setModal({ type: 'out' })} className="flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold hover:bg-paper-2">
            <ArrowUpFromLine size={18} /> Stock out
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-5 py-3.5 text-sm text-red-700">
          <span>Could not load inventory: {error}</span>
          <button onClick={reload} className="rounded-xl border border-red-300 px-3 py-1 font-medium hover:bg-red-100">Retry</button>
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-3">
        <StatCard label="Total units" value={totalUnits.toLocaleString()} icon={Boxes} tone="blue" />
        <StatCard label="Low-stock products" value={lowCount} icon={AlertTriangle} tone="orange" />
        <StatCard label="Out of stock" value={outCount} icon={PackageX} tone="red" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setTab('stock')} className={tabClass('stock')}>Stock levels</button>
        <button onClick={() => setTab('history')} className={tabClass('history')}>Movement history</button>
        {tab === 'stock' ? (
          <div className="relative ml-auto min-w-[200px]">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products" className={`${inputClass} w-full pl-9`} />
          </div>
        ) : (
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={`${inputClass} ml-auto`}>
            <option value="All">All movements</option>
            <option value="in">Stock in</option>
            <option value="out">Stock out</option>
            <option value="adjust">Adjustments</option>
            <option value="sale">Sales</option>
          </select>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        {loading ? (
          <p className="p-10 text-center text-sm text-muted">Loading inventory...</p>
        ) : tab === 'stock' ? (
          visibleProducts.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted">No products found.</p>
          ) : (
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3.5 font-medium">Product</th>
                  <th className="px-5 py-3.5 font-medium">Stock</th>
                  <th className="px-5 py-3.5 font-medium">Reorder level</th>
                  <th className="px-5 py-3.5 font-medium">Nearest expiry</th>
                  <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleProducts.map((p) => {
                  const s = stockStatusStyle[getStockStatus(p)]
                  const next = nearestExpiry[p.id]
                  return (
                    <tr key={p.id}>
                      <td className="px-5 py-3.5"><p className="font-medium">{p.name}</p><p className="text-xs text-muted">{p.category}</p></td>
                      <td className="px-5 py-3.5"><span className="mr-2">{p.stock}</span><span className={`rounded-full px-2 py-0.5 text-xs ${s.className}`}>{s.label}</span></td>
                      <td className="px-5 py-3.5">{p.reorderLevel}</td>
                      <td className="px-5 py-3.5">
                        {next ? (
                          <>{formatDate(next.expiryDate)} <span className={`ml-1 rounded-full px-2 py-0.5 text-xs ${expiryStatusStyle[next.status].className}`}>{expiryStatusStyle[next.status].label}</span></>
                        ) : <span className="text-muted">No stock</span>}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button onClick={() => setModal({ type: 'in', productId: p.id })} className="rounded-lg px-2 py-1 text-brand-600 hover:bg-sage-100">Stock in</button>
                        <button onClick={() => setModal({ type: 'out', productId: p.id })} className="rounded-lg px-2 py-1 text-slate-600 hover:bg-paper-2">Stock out</button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )
        ) : visibleMoves.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted">No stock movements yet.</p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-5 py-3.5 font-medium">Date</th>
                <th className="px-5 py-3.5 font-medium">Product</th>
                <th className="px-5 py-3.5 font-medium">Type</th>
                <th className="px-5 py-3.5 font-medium">Qty</th>
                <th className="px-5 py-3.5 font-medium">Batch</th>
                <th className="px-5 py-3.5 font-medium">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visibleMoves.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap px-5 py-3.5 text-muted">{new Date(m.date).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td className="px-5 py-3.5 font-medium">{m.productName}</td>
                  <td className="px-5 py-3.5"><span className={`rounded-full px-2 py-0.5 text-xs ${moveType[m.type].className}`}>{moveType[m.type].label}</span></td>
                  <td className={`px-5 py-3.5 font-medium ${m.quantity > 0 ? 'text-brand-600' : 'text-red-600'}`}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
                  <td className="px-5 py-3.5">{m.batchNo}</td>
                  <td className="px-5 py-3.5 text-muted">{m.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal?.type === 'in' && (
        <Modal title="Stock in (new batch)" onClose={() => setModal(null)}>
          <StockInForm products={products} defaultProductId={modal.productId} onSubmit={handleStockIn} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal?.type === 'out' && (
        <Modal title="Stock out" onClose={() => setModal(null)}>
          <StockOutForm products={products} defaultProductId={modal.productId} onSubmit={handleStockOut} onCancel={() => setModal(null)} />
        </Modal>
      )}
    </div>
  )
}
