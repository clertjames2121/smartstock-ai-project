import { AlertTriangle, Loader2 } from 'lucide-react'

const box = 'rounded-2xl bg-white p-10 text-center text-sm shadow-sm'

export const ReportLoading = ({ children = 'Loading report...' }) => (
  <p className={`${box} flex items-center justify-center gap-2 text-slate-500`} role="status">
    <Loader2 size={16} className="animate-spin" /> {children}
  </p>
)

export const ReportError = ({ message, onRetry }) => (
  <div className={`${box} text-red-700`} role="alert">
    <p className="flex items-center justify-center gap-2 font-medium"><AlertTriangle size={16} /> Could not load this report</p>
    <p className="mt-1 text-slate-500">{message}</p>
    <button onClick={onRetry} className="mt-4 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600">Try again</button>
  </div>
)

export const ReportEmpty = ({ children }) => <p className={`${box} text-slate-500`}>{children}</p>
