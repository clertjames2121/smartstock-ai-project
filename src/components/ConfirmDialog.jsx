import Modal from './Modal.jsx'

// "Are you sure?" popup for dangerous actions like delete.
export default function ConfirmDialog({ title, message, confirmLabel = 'Delete', onConfirm, onCancel }) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="text-sm text-slate-600">{message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button onClick={onCancel} className="rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper-2">Cancel</button>
        <button onClick={onConfirm} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700">{confirmLabel}</button>
      </div>
    </Modal>
  )
}
