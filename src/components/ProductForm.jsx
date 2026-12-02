import { useState } from 'react'
import { categories } from '../data/initialProducts.js'
import { useProducts } from '../context/ProductContext.jsx'
import { getErrorMessage } from '../services/api.js'

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

// Used for both Add and Edit. `product` is undefined when adding.
export default function ProductForm({ product, onSubmit, onCancel }) {
  const { products } = useProducts()
  // Form fields are kept as strings while typing, converted to numbers on submit.
  const [form, setForm] = useState({
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    category: product?.category ?? categories[0],
    costPrice: product?.costPrice ?? '',
    sellingPrice: product?.sellingPrice ?? '',
    reorderLevel: product?.reorderLevel ?? '',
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
      // The supplier is not sent: the supplier list is connected in a later module,
      // and leaving it out keeps a product's existing supplier unchanged.
      await onSubmit({
        name: form.name.trim(),
        sku,
        category: form.category,
        costPrice: Number(form.costPrice),
        sellingPrice: Number(form.sellingPrice),
        reorderLevel: Number(form.reorderLevel),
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
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onCancel} disabled={saving} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-60">Cancel</button>
        <button type="submit" disabled={saving} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? 'Saving...' : product ? 'Save changes' : 'Add product'}
        </button>
      </div>
    </form>
  )
}