import { useEffect } from 'react'
import { X } from 'lucide-react'

// Generic popup. Closes with the X button, the Escape key, or a click on the dark backdrop.
export default function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-2xl tracking-tight">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-paper-2" aria-label="Close"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
