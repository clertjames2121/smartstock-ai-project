import { useState } from 'react'
import { stockOutReasons } from '../context/InventoryContext.jsx'
import { addDays } from '../utils/expiry.js'

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'

const Field = ({ label, children }) => <label className="block text-sm font-medium">{label}{children}</label>

function Actions({ onCancel, submitLabel }) {
  return (
    <div className="flex justify-end gap-2 pt-2">
      <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50">Cancel</button>
      <button type="submit" className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600">{submitLabel}</button>
    </div>
  )
}

const ProductSelect = ({ products, value, onChange }) => (
  <Field label="Product">
    <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
      {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  </Field>
)

const NoProducts = () => <p className="text-sm text-slate-500">Add a product on the Products page first.</p>

export function StockInForm({ products, defaultProductId, onSubmit, onCancel }) {
  const [productId, setProductId] = useState(defaultProductId || products[0]?.id || '')
  const [quantity, setQuantity] = useState('')
  const [expiryDate, setExpiryDate] = useState(addDays(30))
  const [batchNo, setBatchNo] = useState('')
  const [note, setNote] = useState('')
  if (products.length === 0) return <NoProducts />

  const submit = (e) => {
    e.preventDefault()
    onSubmit({ product: products.find((p) => p.id === productId), quantity: Number(quantity), expiryDate, batchNo, note })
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
      <Actions onCancel={onCancel} submitLabel="Add stock" />
    </form>
  )
}

// onSubmit must return { ok, error } so this form can show FEFO / availability errors.
export function StockOutForm({ products, defaultProductId, onSubmit, onCancel }) {
  const [productId, setProductId] = useState(defaultProductId || products[0]?.id || '')
  const [quantity, setQuantity] = useState('')
  const [reason, setReason] = useState(stockOutReasons[0])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  if (products.length === 0) return <NoProducts />

  const product = products.find((p) => p.id === productId)

  const submit = (e) => {
    e.preventDefault()
    const result = onSubmit({ product, quantity: Number(quantity), reason, note })
    if (!result.ok) setError(result.error)
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <ProductSelect products={products} value={productId} onChange={(v) => { setProductId(v); setError('') }} />
      <p className="text-xs text-slate-500">Total on hand: {product.stock}. Stock is taken from the earliest-expiring batch first (FEFO).</p>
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
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <Actions onCancel={onCancel} submitLabel="Remove stock" />
    </form>
  )
}

export function AdjustForm({ batch, onSubmit, onCancel }) {
  const [newQuantity, setNewQuantity] = useState(batch.quantity)
  const [note, setNote] = useState('')

  const submit = (e) => {
    e.preventDefault()
    onSubmit({ batch, newQuantity: Number(newQuantity), note })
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
      <Actions onCancel={onCancel} submitLabel="Save adjustment" />
    </form>
  )
}
