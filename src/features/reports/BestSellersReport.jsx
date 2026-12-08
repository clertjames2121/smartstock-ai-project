import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../../components/Card.jsx'
import { getBestSellers } from '../../services/reportService.js'
import { formatPHP } from '../../utils/format.js'
import useReport from './useReport.js'
import { ReportEmpty, ReportError, ReportLoading } from './ReportStatus.jsx'

// The top 10 products by units sold in the chosen dates (calculated by the backend).
export default function BestSellersReport({ from, to, refreshKey, dateProblem }) {
  const { data: top, loading, error, retry } = useReport(() => getBestSellers(from, to, 10), `${from}|${to}|${refreshKey}`, !dateProblem)

  if (dateProblem) return <ReportEmpty>Fix the dates above to see this report.</ReportEmpty>
  if (loading) return <ReportLoading />
  if (error) return <ReportError message={error} onRetry={retry} />
  if (!top || top.length === 0) return <ReportEmpty>No sales in this date range.</ReportEmpty>

  return (
    <div className="space-y-6">
      <Card title="Top products by units sold">
        <div style={{ height: Math.max(220, top.length * 36) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={top} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
              <XAxis type="number" tickLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="name" width={150} tickLine={false} fontSize={12} />
              <Tooltip />
              <Bar dataKey="quantity" name="Units sold" fill="#7a9a7e" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Details">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
            <tr><th className="py-2 font-medium">#</th><th className="py-2 font-medium">Product</th><th className="py-2 font-medium">Units sold</th><th className="py-2 text-right font-medium">Sales amount</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {top.map((p) => (
              <tr key={p.productId}><td className="py-2.5">{p.rank}</td><td className="py-2.5 font-medium">{p.name}</td><td className="py-2.5">{p.quantity}</td><td className="py-2.5 text-right">{formatPHP(p.amount)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted">Sales amount is before discounts.</p>
      </Card>
    </div>
  )
}
