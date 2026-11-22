import { AlertTriangle, TrendingDown, TrendingUp } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../components/Card.jsx'
import DemoBadge from '../components/DemoBadge.jsx'
import { demoProducts, demoTrend } from '../data/mockForecast.js'
import { formatPHP } from '../utils/format.js'

// Demo rules (placeholders for a real ML model later):
const COVER_DAYS = 14   // how many days of demand a reorder should cover
const SAFETY_DAYS = 3   // extra buffer
const FAST_PER_DAY = 10 // at or above = fast-moving
const SLOW_PER_DAY = 3  // at or below = slow-moving

// Turn each sample product into forecast rows using simple arithmetic on the sample numbers.
const rows = demoProducts.map((p) => {
  const daily = p.avgDaily * (1 + p.trendPct / 100)
  return {
    ...p,
    forecast7: Math.round(daily * 7),
    forecast30: Math.round(daily * 30),
    daysLeft: p.stock === 0 ? 0 : Math.floor(p.stock / daily),
    reorder: Math.max(0, Math.ceil(daily * (COVER_DAYS + SAFETY_DAYS) - p.stock)),
    movement: p.avgDaily >= FAST_PER_DAY ? 'fast' : p.avgDaily <= SLOW_PER_DAY ? 'slow' : 'normal',
  }
})

// Connect the forecast line to the last actual point so the chart has no gap.
const trendData = demoTrend.map((d) => (d.week === 'W-1' ? { ...d, forecast: d.actual } : d))

const TrendCell = ({ pct }) => (
  <span className={`inline-flex items-center gap-1 ${pct > 0 ? 'text-brand-600' : pct < 0 ? 'text-red-600' : 'text-slate-500'}`}>
    {pct > 0 ? <TrendingUp size={14} /> : pct < 0 ? <TrendingDown size={14} /> : null}{pct > 0 ? '+' : ''}{pct}%
  </span>
)

function stockoutBadge(days) {
  if (days <= 3) return { label: 'Critical', className: 'bg-red-100 text-red-700' }
  if (days <= 7) return { label: 'Soon', className: 'bg-orange-100 text-orange-700' }
  return { label: 'OK', className: 'bg-brand-100 text-brand-600' }
}

export default function Forecasting() {
  const stockouts = [...rows].sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 8)
  const fast = rows.filter((r) => r.movement === 'fast').sort((a, b) => b.avgDaily - a.avgDaily)
  const slow = rows.filter((r) => r.movement === 'slow').sort((a, b) => a.avgDaily - b.avgDaily)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">AI Forecasting</h1>
        <p className="text-sm text-slate-500">Preview of the forecasting module</p>
      </div>

      <div className="flex gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-800">
        <AlertTriangle size={20} className="mt-0.5 shrink-0" />
        <p>
          <b>DEMO DATA.</b> Everything on this page uses made-up sample numbers. No AI or machine learning model is running yet,
          and these figures are not your live stock or sales. A Python (scikit-learn) forecasting service will be connected in a later phase.
        </p>
      </div>

      <Card title="Sales trend and 4-week forecast" action={<DemoBadge />}>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="week" tickLine={false} />
              <YAxis tickLine={false} width={55} />
              <Tooltip formatter={(v) => formatPHP(v)} />
              <Line type="monotone" dataKey="actual" name="Past weeks (sample)" stroke="#16a34a" strokeWidth={3} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="forecast" name="Forecast (demo)" stroke="#f97316" strokeWidth={3} strokeDasharray="6 4" dot={{ r: 3 }} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-slate-400">Solid green = sample past sales. Dashed orange = sample forecast.</p>
      </Card>

      <Card title="Demand forecast" action={<DemoBadge />}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr><th className="py-2 font-medium">Product</th><th className="py-2 font-medium">Avg daily sales</th><th className="py-2 font-medium">Trend</th><th className="py-2 font-medium">Next 7 days</th><th className="py-2 text-right font-medium">Next 30 days</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.name}>
                  <td className="py-2.5 font-medium">{r.name}</td><td className="py-2.5">{r.avgDaily}</td>
                  <td className="py-2.5"><TrendCell pct={r.trendPct} /></td><td className="py-2.5">{r.forecast7} units</td><td className="py-2.5 text-right">{r.forecast30} units</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Stockout prediction" action={<DemoBadge />}>
          <ul className="divide-y divide-slate-100">
            {stockouts.map((r) => {
              const b = stockoutBadge(r.daysLeft)
              return (
                <li key={r.name} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{r.name} <span className="text-slate-400">· {r.stock} in stock</span></span>
                  <span className="flex items-center gap-2 text-slate-500">
                    {r.daysLeft === 0 ? 'Out now' : `~${r.daysLeft} day(s)`}
                    <span className={`rounded-full px-2 py-0.5 text-xs ${b.className}`}>{b.label}</span>
                  </span>
                </li>
              )
            })}
          </ul>
          <p className="mt-3 text-xs text-slate-400">Days left = stock divided by forecast daily sales.</p>
        </Card>

        <Card title="Suggested reorder quantities" action={<DemoBadge />}>
          <ul className="divide-y divide-slate-100">
            {rows.filter((r) => r.reorder > 0).sort((a, b) => b.reorder - a.reorder).slice(0, 8).map((r) => (
              <li key={r.name} className="flex items-center justify-between py-2.5 text-sm">
                <span>{r.name}</span><span className="font-medium">Order {r.reorder}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-400">Demo formula: forecast daily sales x ({COVER_DAYS} + {SAFETY_DAYS} safety days) minus stock.</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Fast-moving products" action={<DemoBadge />}>
          <ul className="divide-y divide-slate-100">
            {fast.map((r) => <li key={r.name} className="flex justify-between py-2.5 text-sm"><span>{r.name}</span><span className="text-brand-600">{r.avgDaily}/day</span></li>)}
          </ul>
          <p className="mt-3 text-xs text-slate-400">Fast = {FAST_PER_DAY}+ units per day (sample rule).</p>
        </Card>
        <Card title="Slow-moving products" action={<DemoBadge />}>
          <ul className="divide-y divide-slate-100">
            {slow.map((r) => <li key={r.name} className="flex justify-between py-2.5 text-sm"><span>{r.name}</span><span className="text-orange-600">{r.avgDaily}/day</span></li>)}
          </ul>
          <p className="mt-3 text-xs text-slate-400">Slow = {SLOW_PER_DAY} or fewer units per day (sample rule).</p>
        </Card>
      </div>
    </div>
  )
}
