import { AlertTriangle, Banknote, Boxes, CalendarX } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../../components/Card.jsx'
import StatCard from '../../components/StatCard.jsx'
import { getInventoryReport } from '../../services/reportService.js'
import { stockStatusStyle } from '../../utils/stock.js'
import { expiryStatusStyle } from '../../utils/expiry.js'
import { formatPHP } from '../../utils/format.js'
import useReport from './useReport.js'
import { ReportEmpty, ReportError, ReportLoading } from './ReportStatus.jsx'

// Current stock snapshot from the database (not affected by the date filter).
export default function InventoryReport({ refreshKey }) {
  const { data: report, loading, error, retry } = useReport(getInventoryReport, String(refreshKey))

  if (loading) return <ReportLoading />
  if (error) return <ReportError message={error} onRetry={retry} />
  if (!report || report.summary.totalProducts === 0) return <ReportEmpty>No products yet. Add products on the Products page to see the inventory report.</ReportEmpty>

  const { summary, byCategory, batchStatus, lowStock } = report
  const statusCounts = ['expired', 'soon', 'warning', 'safe'].map((s) => ({ s, count: batchStatus[s] }))

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Units in stock" value={summary.units.toLocaleString()} icon={Boxes} tone="blue" />
        <StatCard label="Stock value (cost)" value={formatPHP(summary.costValue)} icon={Banknote} />
        <StatCard label="Stock value (retail)" value={formatPHP(summary.retailValue)} icon={Banknote} tone="orange" />
        <StatCard label="Expired stock" value={`${summary.expiredUnits} units`} hint={`${formatPHP(summary.expiredValue)} at cost`} icon={CalendarX} tone="red" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Stock value by category (cost)">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
                <XAxis dataKey="category" tickLine={false} fontSize={11} interval={0} angle={-30} textAnchor="end" height={60} />
                <YAxis tickLine={false} width={55} />
                <Tooltip formatter={(v) => formatPHP(v)} />
                <Bar dataKey="cost" name="Cost value" fill="#7a9a7e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Batches by expiration status">
          <div className="grid grid-cols-2 gap-3">
            {statusCounts.map(({ s, count }) => (
              <div key={s} className="rounded-xl bg-paper p-4">
                <span className={`rounded-full px-2 py-0.5 text-xs ${expiryStatusStyle[s].className}`}>{expiryStatusStyle[s].label}</span>
                <p className="mt-2 text-[27px] font-semibold leading-tight">{count}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">Stock values include expired units still on hand. Only batches that still have stock are counted.</p>
        </Card>
      </div>

      <Card title="Summary by category">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
              <tr><th className="py-2 font-medium">Category</th><th className="py-2 font-medium">Products</th><th className="py-2 font-medium">Units</th><th className="py-2 font-medium">Cost value</th><th className="py-2 text-right font-medium">Retail value</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {byCategory.map((c) => (
                <tr key={c.category}><td className="py-2.5 font-medium">{c.category}</td><td className="py-2.5">{c.products}</td><td className="py-2.5">{c.units}</td><td className="py-2.5">{formatPHP(c.cost)}</td><td className="py-2.5 text-right">{formatPHP(c.retail)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={`Low and out-of-stock products (${lowStock.length})`}>
        {lowStock.length === 0 ? (
          <p className="text-sm text-muted">All products are above their reorder level.</p>
        ) : (
          <ul className="divide-y divide-line">
            {lowStock.map((p) => {
              const s = stockStatusStyle[p.status]
              return (
                <li key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="flex items-center gap-2"><AlertTriangle size={16} className="text-orange-500" />{p.name}</span>
                  <span className="text-muted">{p.stock} left (min {p.reorderLevel}) <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${s.className}`}>{s.label}</span></span>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
