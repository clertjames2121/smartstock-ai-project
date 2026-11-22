import { useMemo, useState } from 'react'
import { useSales } from '../context/SalesContext.jsx'
import { addDays } from '../utils/expiry.js'
import { filterByRange } from '../utils/reports.js'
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
  const { sales } = useSales()
  const [tab, setTab] = useState('sales') // 'sales' | 'best' | 'inventory'
  const [from, setFrom] = useState(addDays(-6))
  const [to, setTo] = useState(addDays(0))

  const filtered = useMemo(() => filterByRange(sales, from, to), [sales, from, to])

  const tabClass = (name) =>
    `rounded-lg px-4 py-2 text-sm font-medium ${tab === name ? 'bg-brand-500 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`
  const dateClass = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-500'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reports</h1>
        <p className="text-sm text-slate-500">Sales before today are sample history; sales you ring up in the POS are included.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('sales')} className={tabClass('sales')}>Sales and revenue</button>
        <button onClick={() => setTab('best')} className={tabClass('best')}>Best sellers</button>
        <button onClick={() => setTab('inventory')} className={tabClass('inventory')}>Inventory</button>
      </div>

      {tab !== 'inventory' && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-sm">
          {presets.map((p) => (
            <button key={p.label} onClick={() => { setFrom(p.from()); setTo(p.to()) }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">{p.label}</button>
          ))}
          <span className="ml-auto flex items-center gap-2 text-sm text-slate-500">
            From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={dateClass} />
            To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={dateClass} />
          </span>
        </div>
      )}

      {tab === 'sales' && <SalesReport sales={filtered} />}
      {tab === 'best' && <BestSellersReport sales={filtered} />}
      {tab === 'inventory' && <InventoryReport />}
    </div>
  )
}
