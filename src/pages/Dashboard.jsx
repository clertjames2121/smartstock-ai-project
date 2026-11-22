import { AlertTriangle, Banknote, Boxes, Clock, Package, ShoppingBag } from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import Card from '../components/Card.jsx'
import StatCard from '../components/StatCard.jsx'
import { formatPHP } from '../utils/format.js'
import { useBatchList, useProductsWithStock } from '../context/InventoryContext.jsx'
import { useSales } from '../context/SalesContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { getBestSellers, getLast7Days, getRecentTransactions, getTodayStats } from '../utils/salesStats.js'
import { getStockStatus } from '../utils/stock.js'

export default function Dashboard() {
  const products = useProductsWithStock()
  const { settings } = useSettings() // notification preferences decide which alert cards show
  const batchList = useBatchList()
  // Sales numbers come from the sales list (Phase 4). Days before today are sample history.
  const { sales } = useSales()
  const today = getTodayStats(sales)
  const salesOverview = getLast7Days(sales)
  const bestSellers = getBestSellers(sales, 5)
  const recentTransactions = getRecentTransactions(sales, 5)
  // Real values from the product list (Phase 2). Low stock is rule-based, not AI.
  const totalProducts = products.length
  const totalStock = products.reduce((sum, p) => sum + p.stock, 0)
  const lowStockProducts = products.filter((p) => getStockStatus(p) !== 'ok')
  const lowStockCount = lowStockProducts.length
  // Real batch data (Phase 3): expired or expiring within 7 days, soonest first.
  const expiringProducts = batchList
    .filter((b) => b.daysLeft <= 7)
    .map((b) => ({ name: b.productName, batch: b.batchNo, daysLeft: b.daysLeft }))
  const expiringCount = expiringProducts.length
  const inventorySummary = Object.entries(
    products.reduce((acc, p) => ({ ...acc, [p.category]: (acc[p.category] || 0) + p.stock }), {})
  ).map(([category, units]) => ({ category, units }))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="text-sm text-slate-500">Sales before today are sample history. Everything else reflects your products, batches and POS sales.</p>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total products" value={totalProducts} icon={Package} />
        <StatCard label="Total stock" value={totalStock.toLocaleString()} hint="units on hand" icon={Boxes} tone="blue" />
        <StatCard label="Today's sales" value={today.count} hint="transactions" icon={ShoppingBag} tone="orange" />
        <StatCard label="Today's revenue" value={formatPHP(today.revenue)} icon={Banknote} />
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Sales overview (last 7 days)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={salesOverview}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tickLine={false} />
                <YAxis tickLine={false} width={50} />
                <Tooltip formatter={(v) => formatPHP(v)} />
                <Line type="monotone" dataKey="revenue" stroke="#16a34a" strokeWidth={3} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Inventory summary (units by category)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={inventorySummary}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tickLine={false} fontSize={12} />
                <YAxis tickLine={false} width={40} />
                <Tooltip />
                <Bar dataKey="units" fill="#16a34a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Alerts (rule-based: stock below reorder level, days left before expiry) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Low-stock products (${lowStockCount})`} className={settings.lowStockAlerts ? '' : 'hidden'}>
          <ul className="divide-y divide-slate-100">
            {lowStockProducts.map((p) => (
              <li key={p.name} className="flex items-center justify-between py-2.5 text-sm">
                <span className="flex items-center gap-2"><AlertTriangle size={16} className="text-orange-500" />{p.name}</span>
                <span className="text-slate-500">{p.stock} left (min {p.reorderLevel})</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title={`Expired / expiring soon (${expiringCount})`} className={settings.expiryAlerts ? '' : 'hidden'}>
          <ul className="divide-y divide-slate-100">
            {expiringProducts.map((p) => (
              <li key={p.name + p.batch} className="flex items-center justify-between py-2.5 text-sm">
                <span className="flex items-center gap-2">
                  <Clock size={16} className={p.daysLeft <= 3 ? 'text-red-500' : 'text-orange-500'} />
                  {p.name} <span className="text-slate-400">· {p.batch}</span>
                </span>
                <span className={p.daysLeft <= 3 ? 'font-medium text-red-600' : 'text-orange-600'}>
                  {p.daysLeft < 0 ? 'Expired' : `${p.daysLeft} days left`}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Lists */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Recent transactions">
          <ul className="divide-y divide-slate-100">
            {recentTransactions.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                <span><b>{t.id}</b> <span className="text-slate-400">· {t.time} · {t.items} items</span></span>
                <span className="font-medium">{formatPHP(t.total)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Best-selling products">
          <ul className="divide-y divide-slate-100">
            {bestSellers.map((p, i) => (
              <li key={p.name} className="flex items-center justify-between py-2.5 text-sm">
                <span>{i + 1}. {p.name}</span>
                <span className="text-slate-500">{p.sold} sold</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
