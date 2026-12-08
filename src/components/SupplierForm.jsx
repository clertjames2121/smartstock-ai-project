import { useState } from 'react'
import { getErrorMessage } from '../services/api.js'

const inputClass = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-sage-100'

// Used for both Add and Edit. `supplier` is undefined when adding.
// The products a supplier provides are NOT typed here: they are linked in the Products page.
export default function SupplierForm({ supplier, onSubmit, onCancel }) {
  const [form, setForm] = useState({
    name: supplier?.name ?? '',
    contactPerson: supplier?.contactPerson ?? '',
    phone: supplier?.phone ?? '',
    email: supplier?.email ?? '',
    address: supplier?.address ?? '',
    notes: supplier?.notes ?? '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await onSubmit({ ...form, name: form.name.trim() })
    } catch (err) {
      setError(getErrorMessage(err)) // the backend's message, e.g. "A supplier with this name already exists"
      setSaving(false)
    }
  }

  const field = (label, name, props = {}) => (
    <label className="block text-sm font-medium">
      {label}
      <input name={name} value={form[name]} onChange={change} className={inputClass} {...props} />
    </label>
  )

  return (
    <form onSubmit={submit} className="space-y-4">
      {field('Supplier name', 'name', { required: true, maxLength: 100 })}
      <div className="grid gap-4 sm:grid-cols-2">
        {field('Contact person', 'contactPerson', { maxLength: 100 })}
        {field('Phone', 'phone', { type: 'tel', maxLength: 30 })}
      </div>
      {field('Email', 'email', { type: 'email', maxLength: 100 })}
      {field('Address', 'address', { maxLength: 255 })}
      <label className="block text-sm font-medium">
        Notes
        <textarea name="notes" value={form.notes} onChange={change} rows={3} maxLength={5000} className={inputClass} />
      </label>
      <p className="text-xs text-muted">To link products to this supplier, choose the supplier when you add or edit a product.</p>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onCancel} disabled={saving} className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper-2 disabled:opacity-60">Cancel</button>
        <button type="submit" disabled={saving} className="rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? 'Saving...' : supplier ? 'Save changes' : 'Add supplier'}
        </button>
      </div>
    </form>
  )
}
