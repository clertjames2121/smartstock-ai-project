import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { addDays } from '../utils/expiry.js'
import { rangeError } from '../utils/reports.js'
import SalesReport from '../features/reports/SalesReport.jsx'
import BestSellersReport from '../features/reports/BestSellersReport.jsx'
import InventoryReport from '../features/reports/InventoryReport.jsx'

const presets = [
  { label: 'Today', from: () => addDays(0), to: () => addDays(0) },
  { label: 'Last 7 days', from: () => addDays(-6), to: () => addDays(0) },
  { label: 'Last 30 days', from: () => addDays(-29), to: () => addDays(0) },
  { label: 'All time', from: () => '', to: () => '' },
]

export default function Reports() {
  const [tab, setTab] = useState('sales') // 'sales' | 'best' | 'inventory'
  const [from, setFrom] = useState(addDays(-6))
  const [to, setTo] = useState(addDays(0))
  const [refreshKey, setRefreshKey] = useState(0) // the Refresh button changes this, which reloads the open report

  // Every report is calculated by the backend from the database. This page only chooses the dates.
  const dateProblem = rangeError(from, to)

  const tabClass = (name) =>
    `rounded-xl px-4 py-2.5 text-sm font-semibold ${tab === name ? 'bg-ink text-paper' : 'border border-line bg-white text-slate-600 hover:bg-paper-2'}`
  const dateClass = 'rounded-xl border border-line bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-500'

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-6">
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.11em] text-muted">Insights</p>
          <h1>Reports</h1>
          <p className="mt-1 text-sm text-muted">Live numbers from the sales, products and stock saved in your database.</p>
        </div>
        <button onClick={() => setRefreshKey((k) => k + 1)} className="flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-paper-2">
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('sales')} className={tabClass('sales')}>Sales and revenue</button>
        <button onClick={() => setTab('best')} className={tabClass('best')}>Best sellers</button>
        <button onClick={() => setTab('inventory')} className={tabClass('inventory')}>Inventory</button>
      </div>

      {tab !== 'inventory' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-sm">
            {presets.map((p) => (
              <button key={p.label} onClick={() => { setFrom(p.from()); setTo(p.to()) }} className="rounded-xl border border-line px-3 py-1.5 text-sm hover:bg-paper-2">{p.label}</button>
            ))}
            <span className="ml-auto flex items-center gap-2 text-sm text-muted">
              From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={dateClass} />
              To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={dateClass} />
            </span>
          </div>
          {dateProblem && <p className="px-1 text-sm text-red-600" role="alert">{dateProblem}</p>}
        </div>
      )}

      {tab === 'sales' && <SalesReport from={from} to={to} refreshKey={refreshKey} dateProblem={dateProblem} />}
      {tab === 'best' && <BestSellersReport from={from} to={to} refreshKey={refreshKey} dateProblem={dateProblem} />}
      {tab === 'inventory' && <InventoryReport refreshKey={refreshKey} />}
    </div>
  )
}
