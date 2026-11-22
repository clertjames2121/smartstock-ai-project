import { useMemo, useState } from 'react'
import { Banknote, Eye, Printer, ShoppingBag, TrendingUp, Wallet } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../../components/Card.jsx'
import StatCard from '../../components/StatCard.jsx'
import Modal from '../../components/Modal.jsx'
import Receipt from '../../components/Receipt.jsx'
import { groupSales, summarize } from '../../utils/reports.js'
import { formatPHP } from '../../utils/format.js'

// `sales` is already filtered by the date range chosen on the Reports page.
export default function SalesReport({ sales }) {
  const [groupBy, setGroupBy] = useState('daily')
  const [viewing, setViewing] = useState(null)
  const summary = useMemo(() => summarize(sales), [sales])
  const chartData = useMemo(() => groupSales(sales, groupBy), [sales, groupBy])

  if (sales.length === 0) {
    return <p className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500 shadow-sm">No sales in this date range.</p>
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Revenue" value={formatPHP(summary.revenue)} hint={`after ${formatPHP(summary.discounts)} discounts`} icon={Banknote} />
        <StatCard label="Transactions" value={summary.transactions} hint={`${summary.units} units sold`} icon={ShoppingBag} tone="blue" />
        <StatCard label="Average sale" value={formatPHP(summary.average)} icon={Wallet} tone="orange" />
        <StatCard label="Gross profit" value={formatPHP(summary.profit)} hint={`cost of goods ${formatPHP(summary.cost)}`} icon={TrendingUp} />
      </div>

      <Card title="Revenue" action={
        <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      }>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tickLine={false} fontSize={12} />
              <YAxis tickLine={false} width={50} />
              <Tooltip formatter={(v) => formatPHP(v)} />
              <Bar dataKey="revenue" name="Revenue" fill="#16a34a" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title={`Transaction history (${sales.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Transaction</th>
                <th className="py-2 pr-4 font-medium">Date</th>
                <th className="py-2 pr-4 font-medium">Items</th>
                <th className="py-2 pr-4 font-medium">Discount</th>
                <th className="py-2 pr-4 font-medium">Total</th>
                <th className="py-2 text-right font-medium">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sales.slice(0, 100).map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-4 font-medium">{s.id}</td>
                  <td className="py-2.5 pr-4 text-slate-500">{new Date(s.date).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td className="py-2.5 pr-4">{s.items.reduce((n, i) => n + i.quantity, 0)}</td>
                  <td className="py-2.5 pr-4">{s.discountAmount > 0 ? formatPHP(s.discountAmount) : '-'}</td>
                  <td className="py-2.5 pr-4 font-medium">{formatPHP(s.total)}</td>
                  <td className="py-2.5 text-right">
                    <button onClick={() => setViewing(s)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={`View receipt ${s.id}`}><Eye size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {sales.length > 100 && <p className="mt-3 text-xs text-slate-400">Showing the latest 100. Narrow the date range to see others.</p>}
      </Card>

      {viewing && (
        <Modal title="Receipt" onClose={() => setViewing(null)}>
          <Receipt sale={viewing} />
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => window.print()} className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"><Printer size={16} /> Print</button>
            <button onClick={() => setViewing(null)} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600">Close</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
