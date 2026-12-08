import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Banknote, Boxes, Clock, Package, RefreshCw, ShoppingBag } from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import Card from '../components/Card.jsx'
import StatCard from '../components/StatCard.jsx'
import { formatPHP } from '../utils/format.js'
import { useInventory, useProductsWithStock } from '../context/InventoryContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { getErrorMessage } from '../services/api.js'
import { getDashboard } from '../services/dashboardService.js'

// Friendly text shown when a list has nothing to show yet.
const Empty = ({ children }) => <p className="py-6 text-center text-sm text-muted">{children}</p>

export default function Dashboard() {
  const products = useProductsWithStock() // only used for the "units by category" chart
  const { refresh: refreshInventory } = useInventory()
  const { settings } = useSettings() // notification preferences decide which alert cards show

  // Everything else comes from ONE backend request: GET /api/dashboard (admin only).
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('') // message shown when the dashboard cannot be loaded
  const [updatedAt, setUpdatedAt] = useState(null)

  // Only the newest request may change the screen (a slow old answer is ignored).
  const latestRequest = useRef(0)
  const refreshInventoryRef = useRef(refreshInventory)
  useEffect(() => { refreshInventoryRef.current = refreshInventory })

  // Load fresh numbers. Used when the page opens, by the Refresh button and by Retry.
  const load = useCallback(async () => {
    const requestId = ++latestRequest.current
    setLoading(true)
    setError('')
    // The category chart reads the product list, so reload that too (its own errors are handled there).
    Promise.resolve(refreshInventoryRef.current()).catch(() => {})
    try {
      const result = await getDashboard()
      if (requestId !== latestRequest.current) return
      setData(result)
      setUpdatedAt(new Date())
    } catch (err) {
      if (requestId !== latestRequest.current) return
      setError(getErrorMessage(err))
    } finally {
      if (requestId === latestRequest.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    return () => { latestRequest.current++ } // leaving the page: ignore any answer that is still on its way
  }, [load])

  // Units per category come from the product list (the backend has no category summary).
  const unitsByCategory = {}
  products.forEach((p) => {
    const category = p.category || 'Uncategorized'
    unitsByCategory[category] = (unitsByCategory[category] || 0) + p.stock
  })
  const inventorySummary = Object.entries(unitsByCategory).map(([category, units]) => ({ category, units }))

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-6">
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.11em] text-muted">Store overview</p>
        <h1>Dashboard</h1>
        <p className="mt-1 text-sm text-muted">
          Live numbers from your products, batches and POS sales.
          {updatedAt && ` Updated ${updatedAt.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })}.`}
        </p>
      </div>
      <button
        onClick={load}
        disabled={loading}
        className="flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-60"
      >
        <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh
      </button>
    </div>
  )

  const errorBanner = error && (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-700">
      <span className="flex items-center gap-2">
        <AlertTriangle size={16} /> {error}{data ? ' Showing the last data that loaded.' : ''}
      </span>
      <button onClick={load} disabled={loading} className="rounded-lg bg-white px-3 py-1.5 font-medium text-red-700 hover:bg-red-100 disabled:opacity-60">
        Retry
      </button>
    </div>
  )

  // First load, or the first load failed: there is nothing to draw yet.
  if (!data) {
    return (
      <div className="space-y-7">
        {header}
        {errorBanner}
        {loading && <p className="rounded-2xl bg-white p-8 text-center text-muted shadow-sm">Loading dashboard...</p>}
      </div>
    )
  }

  const { today, salesLast7Days, lowStock, expiring, bestSellers, recentTransactions } = data
  const hasWeekSales = salesLast7Days.some((d) => d.revenue > 0)

  return (
    <div className="space-y-7">
      {header}
      {errorBanner}

      {/* Summary cards */}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total products" value={data.totalProducts} icon={Package} />
        <StatCard label="Total stock" value={data.totalStock.toLocaleString()} hint="units on hand" icon={Boxes} tone="blue" />
        <StatCard label="Today's sales" value={today.count} hint="transactions" icon={ShoppingBag} tone="orange" />
        <StatCard label="Today's revenue" value={formatPHP(today.revenue)} icon={Banknote} dark />
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Sales overview (last 7 days)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={salesLast7Days}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
                <XAxis dataKey="day" tickLine={false} />
                <YAxis tickLine={false} width={50} />
                <Tooltip formatter={(v) => formatPHP(v)} labelFormatter={(label, payload) => payload?.[0]?.payload?.date ?? label} />
                <Line type="monotone" dataKey="revenue" stroke="#4f7556" strokeWidth={3} dot={{ r: 4, fill: '#4f7556' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          {!hasWeekSales && <p className="mt-2 text-center text-sm text-muted">No sales recorded in the last 7 days.</p>}
        </Card>
        <Card title="Inventory summary (units by category)">
          {inventorySummary.length === 0 ? (
            <Empty>No products yet.</Empty>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={inventorySummary}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
                  <XAxis dataKey="category" tickLine={false} fontSize={12} />
                  <YAxis tickLine={false} width={40} />
                  <Tooltip />
                  <Bar dataKey="units" fill="#7a9a7e" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Alerts (rule-based: stock below reorder level, days left before expiry) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Low-stock products (${lowStock.length})`} className={settings.lowStockAlerts ? '' : 'hidden'}>
          {lowStock.length === 0 ? (
            <Empty>No low-stock products. Everything is above its reorder level.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {lowStock.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="flex items-center gap-2"><AlertTriangle size={16} className="text-orange-500" />{p.name}</span>
                  <span className="text-muted">{p.stock} left (min {p.reorderLevel})</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={`Expired / expiring soon (${expiring.length})`} className={settings.expiryAlerts ? '' : 'hidden'}>
          {expiring.length === 0 ? (
            <Empty>Nothing is expired or expiring within 7 days.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {expiring.map((b) => (
                <li key={b.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="flex items-center gap-2">
                    <Clock size={16} className={b.daysLeft <= 3 ? 'text-red-500' : 'text-orange-500'} />
                    {b.productName} <span className="text-muted">· {b.batchNo}</span>
                  </span>
                  <span className={b.daysLeft <= 3 ? 'font-medium text-red-600' : 'text-orange-600'}>
                    {b.daysLeft < 0 ? 'Expired' : `${b.daysLeft} days left`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Lists */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Recent transactions">
          {recentTransactions.length === 0 ? (
            <Empty>No transactions yet. Sales made in the POS will appear here.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {recentTransactions.map((t) => (
                <li key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span><b>{t.receiptNo}</b> <span className="text-muted">· {t.time} · {t.items} {t.items === 1 ? 'item' : 'items'}</span></span>
                  <span className="font-medium">{formatPHP(t.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Best-selling products">
          {bestSellers.length === 0 ? (
            <Empty>No sales yet, so there are no best sellers.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {bestSellers.map((p, i) => (
                <li key={`${i}-${p.name}`} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{i + 1}. {p.name}</span>
                  <span className="text-muted">{p.sold} sold</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
