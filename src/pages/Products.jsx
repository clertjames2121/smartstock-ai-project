import { useMemo, useState } from 'react'
import { PackagePlus, Pencil, Search, Trash2 } from 'lucide-react'
import { useProducts } from '../context/ProductContext.jsx'
import { useProductsWithStock } from '../context/InventoryContext.jsx'
import { useSuppliers } from '../context/SupplierContext.jsx'
import { categories } from '../data/initialProducts.js'
import { getStockStatus, stockStatusStyle } from '../utils/stock.js'
import { formatPHP } from '../utils/format.js'
import Modal from '../components/Modal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import ProductForm from '../components/ProductForm.jsx'

export default function Products() {
  const { loading, addProduct, updateProduct, deleteProduct } = useProducts()
  const products = useProductsWithStock() // stock now comes from batches (Inventory page)
  const { suppliers } = useSuppliers()
  const supplierName = (p) => suppliers.find((s) => s.id === p.supplierId)?.name
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [status, setStatus] = useState('All')
  const [editing, setEditing] = useState(null)   // null = closed, {} = add, product = edit
  const [deleting, setDeleting] = useState(null) // product waiting for delete confirmation

  // Recomputed only when products or filters change.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) =>
      (!q || p.name.toLowerCase().includes(q) || p.sku.includes(q)) &&
      (category === 'All' || p.category === category) &&
      (status === 'All' || getStockStatus(p) === status)
    )
  }, [products, search, category, status])

  const handleSave = (data) => {
    if (editing.id) updateProduct(editing.id, data)
    else addProduct(data)
    setEditing(null)
  }

  const selectClass = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Products</h1>
          <p className="text-sm text-slate-500">{products.length} products in your catalog</p>
        </div>
        <button onClick={() => setEditing({})} className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600">
          <PackagePlus size={18} /> Add product
        </button>
      </div>

      {/* Search and filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or SKU/barcode"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500" />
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
          <p className="p-10 text-center text-sm text-slate-500">Loading products...</p>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium">No products found</p>
            <p className="mt-1 text-sm text-slate-500">
              {products.length === 0 ? 'Add your first product to get started.' : 'Try a different search or filter.'}
            </p>
          </div>
        ) : (
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Cost</th>
                <th className="px-4 py-3 font-medium">Price</th>
                <th className="px-4 py-3 font-medium">Stock</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => {
                const s = stockStatusStyle[getStockStatus(p)]
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{p.name}</p>
                      <p className="text-xs text-slate-400">{p.sku}</p>
                    </td>
                    <td className="px-4 py-3">{p.category}{supplierName(p) && <p className="text-xs text-slate-400">{supplierName(p)}</p>}</td>
                    <td className="px-4 py-3">{formatPHP(p.costPrice)}</td>
                    <td className="px-4 py-3">{formatPHP(p.sellingPrice)}</td>
                    <td className="px-4 py-3">
                      <span className="mr-2">{p.stock}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${s.className}`}>{s.label}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setEditing(p)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={`Edit ${p.name}`}><Pencil size={16} /></button>
                      <button onClick={() => setDeleting(p)} className="rounded-lg p-2 text-red-500 hover:bg-red-50" aria-label={`Delete ${p.name}`}><Trash2 size={16} /></button>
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
          message={`"${deleting.name}" will be removed permanently.`}
          onConfirm={() => { deleteProduct(deleting.id); setDeleting(null) }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
