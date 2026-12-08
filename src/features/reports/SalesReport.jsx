import { useEffect, useMemo, useState } from 'react'
import { Banknote, Eye, Printer, ShoppingBag, TrendingUp, Wallet } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../../components/Card.jsx'
import StatCard from '../../components/StatCard.jsx'
import Modal from '../../components/Modal.jsx'
import Receipt from '../../components/Receipt.jsx'
import { getErrorMessage } from '../../services/api.js'
import { getSalesReport } from '../../services/reportService.js'
import { getReceipt } from '../../services/salesService.js'
import { seriesLabel } from '../../utils/reports.js'
import { formatPHP } from '../../utils/format.js'
import useReport from './useReport.js'
import { ReportEmpty, ReportError, ReportLoading } from './ReportStatus.jsx'

// Opens one saved sale from the database and shows it as a receipt.
function ReceiptModal({ sale, onClose }) {
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false // closing the window (or opening another receipt) ignores a late answer
    setReceipt(null)
    setError('')
    getReceipt(sale.id)
      .then((result) => { if (!ignore) setReceipt(result) })
      .catch((err) => { if (!ignore) setError(getErrorMessage(err)) })
    return () => { ignore = true }
  }, [sale.id])

  return (
    <Modal title="Receipt" onClose={onClose}>
      {error && <p className="py-6 text-center text-sm text-red-600" role="alert">{error}</p>}
      {!error && !receipt && <p className="py-6 text-center text-sm text-muted" role="status">Loading receipt...</p>}
      {receipt && <Receipt sale={receipt} />}
      <div className="mt-5 flex justify-end gap-2">
        {receipt && (
          <button onClick={() => window.print()} className="flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-paper-2"><Printer size={16} /> Print</button>
        )}
        <button onClick={onClose} className="rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">Close</button>
      </div>
    </Modal>
  )
}

// Revenue, profit and the transaction list for the date range chosen on the Reports page.
// Everything is calculated by the backend from the sales saved in the database.
export default function SalesReport({ from, to, refreshKey, dateProblem }) {
  const [groupBy, setGroupBy] = useState('daily')
  const [viewing, setViewing] = useState(null)
  const { data: report, loading, error, retry } = useReport(() => getSalesReport(from, to), `${from}|${to}|${refreshKey}`, !dateProblem)

  const chartData = useMemo(
    () => (report?.series[groupBy] ?? []).map((row) => ({ ...row, label: seriesLabel(row.key, groupBy) })),
    [report, groupBy]
  )

  if (dateProblem) return <ReportEmpty>Fix the dates above to see this report.</ReportEmpty>
  if (loading) return <ReportLoading />
  if (error) return <ReportError message={error} onRetry={retry} />
  if (!report || report.summary.transactions === 0) return <ReportEmpty>No sales in this date range.</ReportEmpty>

  const { summary, transactions } = report

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Revenue" value={formatPHP(summary.revenue)} hint={`after ${formatPHP(summary.discounts)} discounts`} icon={Banknote} />
        <StatCard label="Transactions" value={summary.transactions} hint={`${summary.units} units sold`} icon={ShoppingBag} tone="blue" />
        <StatCard label="Average sale" value={formatPHP(summary.average)} icon={Wallet} tone="orange" />
        <StatCard label="Gross profit" value={formatPHP(summary.profit)} hint={`cost of goods ${formatPHP(summary.cost)}`} icon={TrendingUp} />
      </div>
      <p className="-mt-3 px-1 text-xs text-muted">Gross profit is an estimate: revenue after discounts minus (units sold x each product's current cost price).</p>

      <Card title="Revenue" action={
        <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} className="rounded-xl border border-line bg-white px-3 py-1.5 text-sm">
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      }>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
              <XAxis dataKey="label" tickLine={false} fontSize={12} />
              <YAxis tickLine={false} width={50} />
              <Tooltip formatter={(v) => formatPHP(v)} />
              <Bar dataKey="revenue" name="Revenue" fill="#7a9a7e" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title={`Transaction history (${summary.transactions})`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">Transaction</th>
                <th className="py-2 pr-4 font-medium">Date</th>
                <th className="py-2 pr-4 font-medium">Items</th>
                <th className="py-2 pr-4 font-medium">Discount</th>
                <th className="py-2 pr-4 font-medium">Total</th>
                <th className="py-2 text-right font-medium">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {transactions.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-4 font-medium">{s.receiptNo}</td>
                  <td className="py-2.5 pr-4 text-muted">{new Date(s.date).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td className="py-2.5 pr-4">{s.items}</td>
                  <td className="py-2.5 pr-4">{s.discountAmount > 0 ? formatPHP(s.discountAmount) : '-'}</td>
                  <td className="py-2.5 pr-4 font-medium">{formatPHP(s.total)}</td>
                  <td className="py-2.5 text-right">
                    <button onClick={() => setViewing(s)} className="rounded-lg p-2 text-muted hover:bg-paper-2" aria-label={`View receipt ${s.receiptNo}`}><Eye size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {summary.transactions > transactions.length && <p className="mt-3 text-xs text-muted">Showing the latest {transactions.length}. Narrow the date range to see others.</p>}
      </Card>

      {viewing && <ReceiptModal sale={viewing} onClose={() => setViewing(null)} />}
    </div>
  )
}
