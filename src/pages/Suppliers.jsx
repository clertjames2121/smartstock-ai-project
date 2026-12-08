import { useEffect, useState } from 'react'
import { Mail, Pencil, Phone, Search, Trash2, Truck } from 'lucide-react'
import { useSuppliers } from '../context/SupplierContext.jsx'
import { useProducts } from '../context/ProductContext.jsx'
import { getErrorMessage } from '../services/api.js'
import Modal from '../components/Modal.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import SupplierForm from '../components/SupplierForm.jsx'

export default function Suppliers() {
  // Suppliers (and the products linked to each) come from the backend.
  const { suppliers, loading, error, reload, addSupplier, updateSupplier, deleteSupplier } = useSuppliers()
  const { reload: reloadProducts } = useProducts() // a deleted supplier changes the products' supplier too
  const [actionError, setActionError] = useState('') // message when a delete is refused
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null)   // null = closed, {} = add, supplier = edit
  const [deleting, setDeleting] = useState(null)

  // Products may have been linked or unlinked on the Products page, so refresh quietly when this page opens.
  useEffect(() => { reload(false) }, [reload])

  const q = search.trim().toLowerCase()
  const visible = suppliers.filter((s) =>
    !q || [s.name, s.contactPerson, s.email, ...s.products.map((p) => p.name)].some((v) => v?.toLowerCase().includes(q)))

  // If the backend refuses (for example a duplicate name), this throws and the form shows the message.
  const handleSave = async (data) => {
    if (editing.id) await updateSupplier(editing.id, data)
    else await addSupplier(data)
    setEditing(null)
  }

  const handleDelete = async () => {
    if (busy) return // ignore a second click while the first delete is running
    setBusy(true)
    setActionError('')
    try {
      await deleteSupplier(deleting.id)
      await reloadProducts() // the products stay, but their supplier is now empty
    } catch (err) {
      setActionError(getErrorMessage(err))
    } finally {
      setBusy(false)
      setDeleting(null)
    }
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-6">
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.11em] text-muted">Partners</p>
          <h1>Suppliers</h1>
          <p className="mt-1 text-sm text-muted">{suppliers.length} suppliers on record</p>
        </div>
        <button onClick={() => setEditing({})} className="flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">
          <Truck size={18} /> Add supplier
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-5 py-3.5 text-sm text-red-700">
          <span>Could not load suppliers: {error}</span>
          <button onClick={() => reload()} className="rounded-xl border border-red-300 px-3 py-1 font-medium hover:bg-red-100">Retry</button>
        </div>
      )}
      {actionError && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-5 py-3.5 text-sm text-red-700">
          <span>{actionError}</span>
          <button onClick={() => setActionError('')} className="font-medium hover:underline">Dismiss</button>
        </div>
      )}

      <div className="relative">
        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, contact, email, or linked product"
          className="w-full rounded-xl border border-line bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-brand-500" />
      </div>

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        {loading ? (
          <p className="p-10 text-center text-sm text-muted">Loading suppliers...</p>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium">No suppliers found</p>
            <p className="mt-1 text-sm text-muted">{suppliers.length === 0 ? 'Add your first supplier to get started.' : 'Try a different search.'}</p>
          </div>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-5 py-3.5 font-medium">Supplier</th>
                <th className="px-5 py-3.5 font-medium">Contact</th>
                <th className="px-5 py-3.5 font-medium">Linked products</th>
                <th className="px-5 py-3.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((s) => (
                <tr key={s.id} className="align-top">
                  <td className="px-5 py-3.5">
                    <p className="font-medium">{s.name}</p>
                    <p className="text-xs text-muted">{s.contactPerson || 'No contact person'}</p>
                    {s.address && <p className="text-xs text-muted">{s.address}</p>}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">
                    {s.phone && <p className="flex items-center gap-1.5"><Phone size={14} /> {s.phone}</p>}
                    {s.email && <p className="flex items-center gap-1.5"><Mail size={14} /> {s.email}</p>}
                  </td>
                  <td className="px-5 py-3.5">
                    {s.products.length === 0 ? (
                      <p>-</p>
                    ) : (
                      <p>
                        {s.products.slice(0, 3).map((p) => p.name).join(', ')}
                        {s.products.length > 3 && ` +${s.products.length - 3} more`}
                      </p>
                    )}
                    <p className="text-xs text-muted">{s.productCount} product(s) linked</p>
                    {s.notes && <p className="mt-1 text-xs italic text-muted">{s.notes}</p>}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button onClick={() => setEditing(s)} className="rounded-lg p-2 text-muted hover:bg-paper-2" aria-label={`Edit ${s.name}`}><Pencil size={16} /></button>
                    <button onClick={() => setDeleting(s)} className="rounded-lg p-2 text-red-700 hover:bg-red-50" aria-label={`Delete ${s.name}`}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <Modal title={editing.id ? 'Edit supplier' : 'Add supplier'} onClose={() => setEditing(null)}>
          <SupplierForm supplier={editing.id ? editing : undefined} onSubmit={handleSave} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete supplier?"
          message={`"${deleting.name}" will be removed.${deleting.productCount ? ` Its ${deleting.productCount} linked product(s) will stay in your catalog with no supplier.` : ''}`}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  )
}
