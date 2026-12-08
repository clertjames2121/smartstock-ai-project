import { useState } from 'react'
import { stockOutReasons } from '../context/InventoryContext.jsx'
import { getErrorMessage } from '../services/api.js'
import { addDays } from '../utils/expiry.js'

const inputClass = 'mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-sage-100'

const Field = ({ label, children }) => <label className="block text-sm font-medium">{label}{children}</label>

function Actions({ onCancel, submitLabel, saving }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <button type="button" onClick={onCancel} disabled={saving} className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper-2 disabled:opacity-60">Cancel</button>
      <button type="submit" disabled={saving} className="rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
        {saving ? 'Saving...' : submitLabel}
      </button>
    </div>
  )
}

// A <select> always gives back TEXT ("3"), but product ids from the database are NUMBERS (3).
// Number(...) turns the text back into a number so products.find(...) works.
const ProductSelect = ({ products, value, onChange }) => (
  <Field label="Product">
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={inputClass}>
      {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  </Field>
)

const NoProducts = () => <p className="text-sm text-muted">Add a product on the Products page first.</p>

const ErrorMessage = ({ text }) => text && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{text}</p>

// For all three forms: onSubmit(...) is async and THROWS when the backend refuses.
// The form catches that here and shows the message, so the window stays open.

export function StockInForm({ products, defaultProductId, onSubmit, onCancel }) {
  const [productId, setProductId] = useState(defaultProductId || products[0]?.id || '')
  const [quantity, setQuantity] = useState('')
  const [expiryDate, setExpiryDate] = useState(addDays(30))
  const [batchNo, setBatchNo] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  if (products.length === 0) return <NoProducts />

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await onSubmit({ productId, quantity: Number(quantity), expiryDate, batchNo: batchNo.trim(), note: note.trim() })
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ProductSelect products={products} value={productId} onChange={setProductId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Quantity received">
          <input type="number" min="1" step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Expiration date">
          <input type="date" required value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={inputClass} />
        </Field>
      </div>
      <Field label="Batch number (optional, auto-generated if empty)">
        <input value={batchNo} onChange={(e) => setBatchNo(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Note (optional)">
        <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </Field>
      <ErrorMessage text={error} />
      <Actions onCancel={onCancel} submitLabel="Add stock" saving={saving} />
    </form>
  )
}

export function StockOutForm({ products, defaultProductId, onSubmit, onCancel }) {
  const [productId, setProductId] = useState(defaultProductId || products[0]?.id || '')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState(stockOutReasons[0])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  if (products.length === 0) return <NoProducts />

  const product = products.find((p) => p.id === productId)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await onSubmit({ productId, quantity: Number(quantity), reason, note: note.trim() })
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ProductSelect products={products} value={productId} onChange={(v) => { setProductId(v); setError('') }} />
      <p className="text-xs text-muted">Sellable on hand: {product?.stock} (expired units are not counted). Stock is taken from the earliest-expiring batch first (FEFO).</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Quantity">
          <input type="number" min="1" step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Reason">
          <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass}>
            {stockOutReasons.map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Note (optional)">
        <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
      </Field>
      <ErrorMessage text={error} />
      <Actions onCancel={onCancel} submitLabel="Remove stock" saving={saving} />
    </form>
  )
}

export function AdjustForm({ batch, onSubmit, onCancel }) {
  const [newQuantity, setNewQuantity] = useState(batch.quantity)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await onSubmit({ batch, newQuantity: Number(newQuantity), note: note.trim() })
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-slate-600"><b>{batch.productName}</b> · {batch.batchNo} · currently {batch.quantity} unit(s)</p>
      <Field label="Counted quantity">
        <input type="number" min="0" step="1" required value={newQuantity} onChange={(e) => setNewQuantity(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Reason for adjustment">
        <input required value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Physical count, miscount" className={inputClass} />
      </Field>
      <ErrorMessage text={error} />
      <Actions onCancel={onCancel} submitLabel="Save adjustment" saving={saving} />
    </form>
  )
}
