import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../../components/Card.jsx'
import { topProducts } from '../../utils/reports.js'
import { formatPHP } from '../../utils/format.js'

export default function BestSellersReport({ sales }) {
  const top = useMemo(() => topProducts(sales, 10), [sales])

  if (top.length === 0) {
    return <p className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500 shadow-sm">No sales in this date range.</p>
  }

  return (
    <div className="space-y-6">
      <Card title="Top products by units sold">
        <div style={{ height: Math.max(220, top.length * 36) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={top} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" tickLine={false} />
              <YAxis type="category" dataKey="name" width={150} tickLine={false} fontSize={12} />
              <Tooltip />
              <Bar dataKey="quantity" name="Units sold" fill="#16a34a" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Details">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 text-slate-500">
            <tr><th className="py-2 font-medium">#</th><th className="py-2 font-medium">Product</th><th className="py-2 font-medium">Units sold</th><th className="py-2 text-right font-medium">Sales amount</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {top.map((p, i) => (
              <tr key={p.name}><td className="py-2.5">{i + 1}</td><td className="py-2.5 font-medium">{p.name}</td><td className="py-2.5">{p.quantity}</td><td className="py-2.5 text-right">{formatPHP(p.amount)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-slate-400">Sales amount is before discounts.</p>
      </Card>
    </div>
  )
}
