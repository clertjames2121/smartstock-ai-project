import { useState } from 'react'
import { categories } from '../data/initialProducts.js'
import { useProducts } from '../context/ProductContext.jsx'
import { useSuppliers } from '../context/SupplierContext.jsx'

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

// Used for both Add and Edit. `product` is undefined when adding.
export default function ProductForm({ product, onSubmit, onCancel }) {
  const { products } = useProducts()
  const { suppliers } = useSuppliers()
  // Form fields are kept as strings while typing, converted to numbers on submit.
  const [form, setForm] = useState({
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    category: product?.category ?? categories[0],
    costPrice: product?.costPrice ?? '',
    sellingPrice: product?.sellingPrice ?? '',
    reorderLevel: product?.reorderLevel ?? '',
    supplierId: product?.supplierId ?? '',
  })
  const [error, setError] = useState('')

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const handleSubmit = (e) => {
    e.preventDefault()
    const sku = form.sku.trim()
    const duplicate = products.some((p) => p.sku === sku && p.id !== product?.id)
    if (duplicate) return setError('Another product already uses this SKU/barcode.')

    onSubmit({
      name: form.name.trim(),
      sku,
      category: form.category,
      costPrice: Number(form.costPrice),
      sellingPrice: Number(form.sellingPrice),
      reorderLevel: Number(form.reorderLevel),
      supplierId: form.supplierId,
    })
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
          Supplier (optional)
          <select name="supplierId" value={form.supplierId} onChange={change} className={inputClass}>
            <option value="">None</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50">Cancel</button>
        <button type="submit" className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600">
          {product ? 'Save changes' : 'Add product'}
        </button>
      </div>
    </form>
  )
}
