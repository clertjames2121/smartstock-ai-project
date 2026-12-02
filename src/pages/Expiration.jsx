import { useState } from 'react'
import { Search, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { REASON_EXPIRED, useBatchList, useInventory } from '../context/InventoryContext.jsx'
import { getErrorMessage } from '../services/api.js'
import { describeDaysLeft, expiryStatusStyle, formatDate } from '../utils/expiry.js'
import Modal from '../components/Modal.jsx'
import { AdjustForm } from '../components/InventoryForms.jsx'

const statuses = ['expired', 'soon', 'warning', 'safe']

export default function Expiration() {
  const batches = useBatchList() // already sorted: earliest expiry first (FEFO)
  const { loading, error, reload, adjustBatch, stockOut } = useInventory()
  const { admin } = useAuth()
  const canEdit = admin?.role === 'admin' // Staff can look, but only Admin may adjust or dispose (the backend checks this too)
  const [status, setStatus] = useState('All')
  const [search, setSearch] = useState('')
  const [adjusting, setAdjusting] = useState(null)
  const [disposing, setDisposing] = useState(null) // the expired batch waiting for confirmation
  const [disposeError, setDisposeError] = useState('')
  const [disposeSaving, setDisposeSaving] = useState(false)

  const counts = Object.fromEntries(statuses.map((s) => [s, batches.filter((b) => b.status === s).length]))
  const visible = batches.filter((b) => {
    const q = search.trim().toLowerCase()
    return (status === 'All' || b.status === status) &&
      (!q || b.productName.toLowerCase().includes(q) || b.batchNo.toLowerCase().includes(q))
  })

  // AdjustForm shows the error if the backend refuses; the window closes only when it was saved.
  const handleAdjust = async (data) => { await adjustBatch(data); setAdjusting(null) }

  // Dispose = remove the WHOLE expired batch. The backend only allows this for expired batches.
  const startDispose = (batch) => { setDisposeError(''); setDisposing(batch) }
  const confirmDispose = async () => {
    setDisposeError('')
    setDisposeSaving(true)
    try {
      await stockOut({ productId: disposing.productId, batchId: disposing.id, quantity: disposing.quantity, reason: REASON_EXPIRED })
      setDisposing(null)
    } catch (err) {
      setDisposeError(getErrorMessage(err))
      reload() // the stock may have changed since this page loaded, so show the current numbers
    }
    setDisposeSaving(false)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Expiration monitoring</h1>
        <p className="text-sm text-slate-500">Batches sorted by earliest expiry, so the first row is the first to sell (FEFO).</p>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>Could not load batches: {error}</span>
          <button onClick={reload} className="rounded-lg border border-red-300 px-3 py-1 font-medium hover:bg-red-100">Retry</button>
        </div>
      )}

      {/* Click a card to filter by that status */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {statuses.map((s) => (
          <button key={s} onClick={() => setStatus(status === s ? 'All' : s)}
            className={`rounded-2xl bg-white p-4 text-left shadow-sm ring-2 ${status === s ? 'ring-brand-500' : 'ring-transparent'}`}>
            <span className={`rounded-full px-2 py-0.5 text-xs ${expiryStatusStyle[s].className}`}>{expiryStatusStyle[s].label}</span>
            <p className="mt-2 text-2xl font-semibold">{counts[s]}</p>
            <p className="text-xs text-slate-400">batches</p>
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500">Expired: past the date · Expiring Soon: 0-7 days · Warning: 8-30 days · Safe: over 30 days</p>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by product or batch number"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500">
          <option value="All">All statuses</option>
          {statuses.map((s) => <option key={s} value={s}>{expiryStatusStyle[s].label}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        {loading ? (
          <p className="p-10 text-center text-sm text-slate-500">Loading batches...</p>
        ) : visible.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No batches match. Add stock on the Inventory page to create batches.</p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Batch</th>
                <th className="px-4 py-3 font-medium">Qty</th>
                <th className="px-4 py-3 font-medium">Expiry date</th>
                <th className="px-4 py-3 font-medium">Remaining</th>
                <th className="px-4 py-3 font-medium">Status</th>
                {canEdit && <th className="px-4 py-3 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-medium">{b.productName}</td>
                  <td className="px-4 py-3">{b.batchNo}</td>
                  <td className="px-4 py-3">{b.quantity}</td>
                  <td className="px-4 py-3">{formatDate(b.expiryDate)}</td>
                  <td className="px-4 py-3 text-slate-500">{describeDaysLeft(b.daysLeft)}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs ${expiryStatusStyle[b.status].className}`}>{expiryStatusStyle[b.status].label}</span></td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => setAdjusting(b)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={`Adjust ${b.productName} ${b.batchNo}`}><SlidersHorizontal size={16} /></button>
                        {b.status === 'expired' && (
                          <button onClick={() => startDispose(b)} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50" aria-label={`Dispose ${b.productName} ${b.batchNo}`}><Trash2 size={14} /> Dispose</button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {disposing && (
        <Modal title="Dispose expired batch" onClose={() => setDisposing(null)}>
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Remove all <b>{disposing.quantity} unit(s)</b> of <b>{disposing.productName}</b> (batch {disposing.batchNo}, expired {formatDate(disposing.expiryDate)})?
              The stock is taken out and recorded in the movement history as "Expired / disposed". This cannot be undone.
            </p>
            {disposeError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{disposeError}</p>}
            <div className="flex justify-end gap-2">
              <button onClick={() => setDisposing(null)} disabled={disposeSaving} className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-60">Cancel</button>
              <button onClick={confirmDispose} disabled={disposeSaving} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60">
                {disposeSaving ? 'Disposing...' : 'Dispose batch'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {adjusting && (
        <Modal title="Adjust batch quantity" onClose={() => setAdjusting(null)}>
          <AdjustForm batch={adjusting} onSubmit={handleAdjust} onCancel={() => setAdjusting(null)} />
        </Modal>
      )}
    </div>
  )
}
