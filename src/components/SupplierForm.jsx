import { useState } from 'react'

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

// Used for both Add and Edit. `supplier` is undefined when adding.
export default function SupplierForm({ supplier, onSubmit, onCancel }) {
  const [form, setForm] = useState({
    name: supplier?.name ?? '',
    contactPerson: supplier?.contactPerson ?? '',
    phone: supplier?.phone ?? '',
    email: supplier?.email ?? '',
    address: supplier?.address ?? '',
    productsSupplied: supplier?.productsSupplied ?? '',
    notes: supplier?.notes ?? '',
  })
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const submit = (e) => {
    e.preventDefault()
    onSubmit({ ...form, name: form.name.trim() })
  }

  const field = (label, name, props = {}) => (
    <label className="block text-sm font-medium">
      {label}
      <input name={name} value={form[name]} onChange={change} className={inputClass} {...props} />
    </label>
  )

  return (
    <form onSubmit={submit} className="space-y-4">
      {field('Supplier name', 'name', { required: true })}
      <div className="grid gap-4 sm:grid-cols-2">
        {field('Contact person', 'contactPerson')}
        {field('Phone', 'phone', { type: 'tel' })}
        {field('Email', 'email', { type: 'email' })}
        {field('Products supplied', 'productsSupplied', { placeholder: 'e.g. Beverages, Snacks' })}
      </div>
      {field('Address', 'address')}
      <label className="block text-sm font-medium">
        Notes
        <textarea name="notes" value={form.notes} onChange={change} rows={3} className={inputClass} />
      </label>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50">Cancel</button>
        <button type="submit" className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600">
          {supplier ? 'Save changes' : 'Add supplier'}
        </button>
      </div>
    </form>
  )
}
