import { useMemo, useState } from 'react'
import { PackagePlus, Pencil, Search, Trash2 } from 'lucide-react'
import { useProducts } from '../context/ProductContext.jsx'
import { getErrorMessage } from '../services/api.js'
import { categories } from '../data/categories.js'
import { getStockStatus, stockStatusStyle } from '../utils/stock.js'
import { formatPHP } from '../utils/format.js'
import Modal from '../components/Modal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import ProductForm from '../components/ProductForm.jsx'

export default function Products() {
  // Products and their stock (added up from batches) come from the backend.
  const { products, loading, error, reload, addProduct, updateProduct, deleteProduct } = useProducts()
  const [actionError, setActionError] = useState('') // message when a delete is refused
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [status, setStatus] = useState('All')
  const [editing, setEditing] = useState(null)   // null = closed, {} = add, product = edit
  const [deleting, setDeleting] = useState(null) // product waiting for delete confirmation

  // Recomputed only when products or filters change.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) =>
      (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) &&
      (category === 'All' || p.category === category) &&
      (status === 'All' || getStockStatus(p) === status)
    )
  }, [products, search, category, status])

  // If the backend refuses, this throws and the form shows the message (the form stays open).
  const handleSave = async (data) => {
    if (editing.id) await updateProduct(editing.id, data)
    else await addProduct(data)
    setEditing(null)
  }

  const handleDelete = async () => {
    if (busy) return // ignore a second click while the first delete is running
    setBusy(true)
    setActionError('')
    try {
      await deleteProduct(deleting.id)
    } catch (err) {
      setActionError(getErrorMessage(err)) // e.g. "Product has sales history and cannot be deleted"
    } finally {
      setBusy(false)
      setDeleting(null)
    }
  }

  const selectClass = 'rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500'

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-6">
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.11em] text-muted">Catalog</p>
          <h1>Products</h1>
          <p className="mt-1 text-sm text-muted">{products.length} products in your catalog</p>
        </div>
        <button onClick={() => setEditing({})} className="flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">
          <PackagePlus size={18} /> Add product
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-5 py-3.5 text-sm text-red-700">
          <span>Could not load products: {error}</span>
          <button onClick={reload} className="rounded-xl border border-red-300 px-3 py-1 font-medium hover:bg-red-100">Retry</button>
        </div>
      )}
      {actionError && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-5 py-3.5 text-sm text-red-700">
          <span>{actionError}</span>
          <button onClick={() => setActionError('')} className="font-medium hover:underline">Dismiss</button>
        </div>
      )}

      {/* Search and filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or SKU/barcode"
            className="w-full rounded-xl border border-line bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-brand-500" />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
          <option value="All">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
          <option value="All">All stock levels</option>
          <option value="ok">In stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        {loading ? (
          <p className="p-10 text-center text-sm text-muted">Loading products...</p>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium">No products found</p>
            <p className="mt-1 text-sm text-muted">
              {products.length === 0 ? 'Add your first product to get started.' : 'Try a different search or filter.'}
            </p>
          </div>
        ) : (
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-5 py-3.5 font-medium">Product</th>
                <th className="px-5 py-3.5 font-medium">Category</th>
                <th className="px-5 py-3.5 font-medium">Cost</th>
                <th className="px-5 py-3.5 font-medium">Price</th>
                <th className="px-5 py-3.5 font-medium">Stock</th>
                <th className="px-5 py-3.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((p) => {
                const s = stockStatusStyle[getStockStatus(p)]
                return (
                  <tr key={p.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-muted">{p.sku}</p>
                    </td>
                    <td className="px-5 py-3.5">{p.category}</td>
                    <td className="px-5 py-3.5">{formatPHP(p.costPrice)}</td>
                    <td className="px-5 py-3.5">{formatPHP(p.sellingPrice)}</td>
                    <td className="px-5 py-3.5">
                      <span className="mr-2">{p.stock}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${s.className}`}>{s.label}</span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button onClick={() => setEditing(p)} className="rounded-lg p-2 text-muted hover:bg-paper-2" aria-label={`Edit ${p.name}`}><Pencil size={16} /></button>
                      <button onClick={() => setDeleting(p)} className="rounded-lg p-2 text-red-700 hover:bg-red-50" aria-label={`Delete ${p.name}`}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <Modal title={editing.id ? 'Edit product' : 'Add product'} onClose={() => setEditing(null)}>
          <ProductForm product={editing.id ? editing : undefined} onSubmit={handleSave} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete product?"
          message={`"${deleting.name}" will be removed permanently, together with its stock batches and stock history. A product that was already sold cannot be deleted.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}