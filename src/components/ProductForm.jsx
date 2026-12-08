import { useState } from 'react'
import { categories } from '../data/categories.js'
import { useProducts } from '../context/ProductContext.jsx'
import { useSuppliers } from '../context/SupplierContext.jsx'
import { getErrorMessage } from '../services/api.js'

const inputClass = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-sage-100'

// Used for both Add and Edit. `product` is undefined when adding.
export default function ProductForm({ product, onSubmit, onCancel }) {
  const { products } = useProducts()
  const { suppliers, loading: suppliersLoading, error: suppliersError } = useSuppliers() // real suppliers from MySQL
  // Form fields are kept as strings while typing, converted to numbers on submit.
  const [form, setForm] = useState({
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    category: product?.category ?? categories[0],
    costPrice: product?.costPrice ?? '',
    sellingPrice: product?.sellingPrice ?? '',
    reorderLevel: product?.reorderLevel ?? '',
    supplierId: product?.supplierId ?? '', // '' = no supplier
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const sku = form.sku.trim()
    const duplicate = products.some((p) => p.sku === sku && p.id !== product?.id)
    if (duplicate) return setError('Another product already uses this SKU/barcode.')

    setSaving(true)
    try {
      await onSubmit({
        name: form.name.trim(),
        sku,
        category: form.category,
        costPrice: Number(form.costPrice),
        sellingPrice: Number(form.sellingPrice),
        reorderLevel: Number(form.reorderLevel),
        supplierId: form.supplierId === '' ? '' : Number(form.supplierId), // the select gives text; the database id is a number
      })
    } catch (err) {
      setError(getErrorMessage(err)) // the backend's message, e.g. "SKU/barcode already exists"
      setSaving(false)
    }
  }

  const field = (label, name, props = {}) => (
    <label className="block text-sm font-medium">
      {label}
      <input name={name} value={form[name]} onChange={change} required className={inputClass} {...props} />
    </label>
  )

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {field('Product name', 'name')}
      <div className="grid gap-4 sm:grid-cols-2">
        {field('SKU / barcode', 'sku')}
        <label className="block text-sm font-medium">
          Category
          <select name="category" value={form.category} onChange={change} className={inputClass}>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {field('Cost price (₱)', 'costPrice', { type: 'number', min: 0, step: '0.01' })}
        {field('Selling price (₱)', 'sellingPrice', { type: 'number', min: 0, step: '0.01' })}
        {field('Reorder level', 'reorderLevel', { type: 'number', min: 0, step: 1 })}
        <label className="block text-sm font-medium">
          Supplier
          {/* Disabled while the list loads or if it failed: the product then keeps the supplier it already has. */}
          <select name="supplierId" value={form.supplierId} onChange={change} disabled={suppliersLoading || Boolean(suppliersError)} className={`${inputClass} disabled:bg-paper-2 disabled:text-muted`}>
            <option value="">None</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {suppliersError && <span className="mt-1 block text-xs font-normal text-red-600">Could not load suppliers. The current supplier will stay as it is.</span>}
        </label>
      </div>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onCancel} disabled={saving} className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper-2 disabled:opacity-60">Cancel</button>
        <button type="submit" disabled={saving} className="rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? 'Saving...' : product ? 'Save changes' : 'Add product'}
        </button>
      </div>
    </form>
  )
}