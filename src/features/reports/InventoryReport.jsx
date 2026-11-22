import { useMemo } from 'react'
import { AlertTriangle, Banknote, Boxes, CalendarX } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../../components/Card.jsx'
import StatCard from '../../components/StatCard.jsx'
import { useBatchList, useProductsWithStock } from '../../context/InventoryContext.jsx'
import { getStockStatus, stockStatusStyle } from '../../utils/stock.js'
import { expiryStatusStyle } from '../../utils/expiry.js'
import { round2 } from '../../utils/pos.js'
import { formatPHP } from '../../utils/format.js'

// Current snapshot (not affected by the date filter).
export default function InventoryReport() {
  const products = useProductsWithStock()
  const batches = useBatchList()

  const byCategory = useMemo(() => {
    const map = {}
    products.forEach((p) => {
      const c = map[p.category] || (map[p.category] = { category: p.category, products: 0, units: 0, cost: 0, retail: 0 })
      c.products += 1
      c.units += p.stock
      c.cost += p.stock * p.costPrice
      c.retail += p.stock * p.sellingPrice
    })
    return Object.values(map).map((c) => ({ ...c, cost: round2(c.cost), retail: round2(c.retail) })).sort((a, b) => b.cost - a.cost)
  }, [products])

  const totalUnits = byCategory.reduce((n, c) => n + c.units, 0)
  const costValue = round2(byCategory.reduce((n, c) => n + c.cost, 0))
  const retailValue = round2(byCategory.reduce((n, c) => n + c.retail, 0))

  const costById = Object.fromEntries(products.map((p) => [p.id, p.costPrice]))
  const expired = batches.filter((b) => b.status === 'expired')
  const expiredUnits = expired.reduce((n, b) => n + b.quantity, 0)
  const expiredValue = round2(expired.reduce((n, b) => n + b.quantity * (costById[b.productId] || 0), 0))
  const statusCounts = ['expired', 'soon', 'warning', 'safe'].map((s) => ({ s, count: batches.filter((b) => b.status === s).length }))
  const needsAttention = products.filter((p) => getStockStatus(p) !== 'ok')

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Units in stock" value={totalUnits.toLocaleString()} icon={Boxes} tone="blue" />
        <StatCard label="Stock value (cost)" value={formatPHP(costValue)} icon={Banknote} />
        <StatCard label="Stock value (retail)" value={formatPHP(retailValue)} icon={Banknote} tone="orange" />
        <StatCard label="Expired stock" value={`${expiredUnits} units`} hint={`${formatPHP(expiredValue)} at cost`} icon={CalendarX} tone="red" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Stock value by category (cost)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tickLine={false} fontSize={11} />
                <YAxis tickLine={false} width={55} />
                <Tooltip formatter={(v) => formatPHP(v)} />
                <Bar dataKey="cost" name="Cost value" fill="#16a34a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Batches by expiration status">
          <div className="grid grid-cols-2 gap-3">
            {statusCounts.map(({ s, count }) => (
              <div key={s} className="rounded-xl bg-slate-50 p-4">
                <span className={`rounded-full px-2 py-0.5 text-xs ${expiryStatusStyle[s].className}`}>{expiryStatusStyle[s].label}</span>
                <p className="mt-2 text-2xl font-semibold">{count}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-400">Stock values include expired units still on hand.</p>
        </Card>
      </div>

      <Card title="Summary by category">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr><th className="py-2 font-medium">Category</th><th className="py-2 font-medium">Products</th><th className="py-2 font-medium">Units</th><th className="py-2 font-medium">Cost value</th><th className="py-2 text-right font-medium">Retail value</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {byCategory.map((c) => (
                <tr key={c.category}><td className="py-2.5 font-medium">{c.category}</td><td className="py-2.5">{c.products}</td><td className="py-2.5">{c.units}</td><td className="py-2.5">{formatPHP(c.cost)}</td><td className="py-2.5 text-right">{formatPHP(c.retail)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={`Low and out-of-stock products (${needsAttention.length})`}>
        {needsAttention.length === 0 ? (
          <p className="text-sm text-slate-500">All products are above their reorder level.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {needsAttention.map((p) => {
              const s = stockStatusStyle[getStockStatus(p)]
              return (
                <li key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="flex items-center gap-2"><AlertTriangle size={16} className="text-orange-500" />{p.name}</span>
                  <span className="text-slate-500">{p.stock} left (min {p.reorderLevel}) <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${s.className}`}>{s.label}</span></span>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
