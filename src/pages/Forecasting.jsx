import { useState } from 'react'
import { AlertTriangle, CalendarX, PackagePlus, RefreshCw, Sparkles, TrendingDown, TrendingUp, Zap } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../components/Card.jsx'
import StatCard from '../components/StatCard.jsx'
import { getErrorMessage } from '../services/api.js'
import { explainForecast, getForecast } from '../services/forecastService.js'
import { describeDaysLeft, formatDate } from '../utils/expiry.js'
import { expiryOrder, expiryRiskStyle, stockLastsText, stockoutOrder, stockoutStyle, trendText } from '../utils/forecast.js'
import { formatPHP } from '../utils/format.js'
import { seriesLabel } from '../utils/reports.js'
import useReport from '../features/reports/useReport.js'
import { ReportEmpty, ReportError, ReportLoading } from '../features/reports/ReportStatus.jsx'

const dayOptions = [7, 14, 30, 60, 90] // how many days of sales history to look at
const LIST_LIMIT = 8 // the lists on this page show the 8 most urgent products

const Badge = ({ style }) => <span className={`rounded-full px-2 py-0.5 text-xs ${style.className}`}>{style.label}</span>
const EmptyLine = ({ children }) => <p className="py-6 text-center text-sm text-muted">{children}</p>

const TrendCell = ({ pct }) => (
  <span className={`inline-flex items-center gap-1 ${pct > 0 ? 'text-brand-600' : pct < 0 ? 'text-red-600' : 'text-muted'}`}>
    {pct > 0 ? <TrendingUp size={14} /> : pct < 0 ? <TrendingDown size={14} /> : null}{trendText(pct)}
  </span>
)

export default function Forecasting() {
  const [days, setDays] = useState(30)
  const [refreshKey, setRefreshKey] = useState(0) // the Refresh button changes this, which reloads the forecast
  // Every number is calculated by the backend from the database. This page only chooses how many days to look at.
  const { data, loading, error, retry } = useReport(() => getForecast(days), `${days}|${refreshKey}`)

  const dayButton = (n) =>
    `rounded-xl border px-3 py-1.5 text-sm ${days === n ? 'border-ink bg-ink text-paper' : 'border-line hover:bg-paper-2'}`

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-6">
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.11em] text-muted">Planning</p>
          <h1>AI Forecasting</h1>
          <p className="mt-1 text-sm text-muted">Estimates worked out from the sales, products and stock saved in your database.</p>
        </div>
        <button onClick={() => setRefreshKey((k) => k + 1)} className="flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-paper-2">
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-sm">
        <span className="text-sm text-muted">Use the sales of the last</span>
        {dayOptions.map((n) => <button key={n} onClick={() => setDays(n)} className={dayButton(n)}>{n} days</button>)}
      </div>

      {loading && <ReportLoading>Loading forecast...</ReportLoading>}
      {!loading && error && <ReportError message={error} onRetry={retry} />}
      {!loading && !error && data && <ForecastBody key={`${days}|${refreshKey}`} forecast={data} days={days} />}
    </div>
  )
}

// Module 10b: Gemini writes a short explanation of the numbers on this page. It never calculates anything.
// (The page remounts when the days or Refresh change, so an old explanation never stays next to new numbers.)
function AiExplanation({ days }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const ask = async () => {
    setLoading(true)
    setError('')
    try {
      setResult(await explainForecast(days))
    } catch (err) {
      setResult(null)
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card title="AI explanation">
      <button onClick={ask} disabled={loading} className="flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
        <Sparkles size={16} /> {loading ? 'Asking Gemini...' : result ? 'Explain again' : 'Explain with AI'}
      </button>
      {error && <p className="mt-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-800" role="alert">{error}</p>}
      {result && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">{result.text}</p>}
      <p className="mt-3 text-xs text-muted">
        Written by Google Gemini. Clicking the button sends the numbers on this page (product names, stock and sales) to Google.
        The numbers themselves are calculated by your own code, and AI can make mistakes, so check before you order.
      </p>
    </Card>
  )
}

function ForecastBody({ forecast, days }) {
  const { assumptions: rules, summary, daily, products, fastMoving, slowMoving } = forecast

  if (products.length === 0) return <ReportEmpty>No products yet. Add products on the Products page to see a forecast.</ReportEmpty>
  if (!forecast.hasSalesData) {
    return <ReportEmpty>No sales in the last {days} days. Make sales on the Point of Sale page (or choose more days above), and the forecast will appear here.</ReportEmpty>
  }

  // The same product list, sorted for each card.
  const demand = [...products].sort((a, b) => b.avgDaily - a.avgDaily || a.name.localeCompare(b.name))
  const stockouts = products
    .filter((p) => p.stockoutRisk !== 'ok' && p.stockoutRisk !== 'none')
    .sort((a, b) => stockoutOrder[a.stockoutRisk] - stockoutOrder[b.stockoutRisk] || a.daysLeft - b.daysLeft || a.name.localeCompare(b.name))
    .slice(0, LIST_LIMIT)
  const reorders = products
    .filter((p) => p.reorder > 0)
    .sort((a, b) => b.reorder - a.reorder || a.name.localeCompare(b.name))
    .slice(0, LIST_LIMIT)
  const expiring = products
    .filter((p) => p.unitsAtRisk > 0)
    .sort((a, b) => expiryOrder[a.expiryRisk] - expiryOrder[b.expiryRisk] || b.unitsAtRisk - a.unitsAtRisk || a.name.localeCompare(b.name))
    .slice(0, LIST_LIMIT)

  const chartData = daily.map((d) => ({ ...d, label: seriesLabel(d.day, 'daily') }))

  return (
    <>
      {rules.historyDays < 7 && (
        <div className="flex gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-800" role="status">
          <AlertTriangle size={20} className="mt-0.5 shrink-0" />
          <p>Your shop has only {rules.historyDays} day(s) of sales so far, so these estimates can change a lot as more sales come in.</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Average daily sales" value={summary.averageDaily} hint={`units per day, last ${rules.historyDays} day(s)`} icon={Zap} />
        <StatCard label="Stockout risk" value={summary.stockoutRisk} hint={`products that run out soon, plus ${summary.outOfStock} out of stock`} icon={AlertTriangle} tone="red" />
        <StatCard label="Need reorder" value={summary.needReorder} hint="products with a suggested order" icon={PackagePlus} tone="blue" />
        <StatCard label="Expiration risk" value={summary.unitsAtRisk} hint={`units (${formatPHP(summary.costAtRisk)} at cost) may expire unsold`} icon={CalendarX} tone="orange" />
      </div>

      <AiExplanation days={days} />

      <Card title="Units sold per day">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
              <XAxis dataKey="label" tickLine={false} fontSize={11} minTickGap={24} />
              <YAxis tickLine={false} width={40} allowDecimals={false} />
              <Tooltip />
              <ReferenceLine y={summary.averageDaily} stroke="#c97b5a" strokeDasharray="6 4" />
              <Line type="monotone" dataKey="units" name="Units sold" stroke="#4f7556" strokeWidth={3} dot={{ r: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-muted">Green = units sold each day (all products). Dashed orange = the daily average, which is what the forecast uses.</p>
      </Card>

      <Card title="Demand forecast">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
              <tr><th className="py-2 font-medium">Product</th><th className="py-2 font-medium">Avg daily sales</th><th className="py-2 font-medium">Trend</th><th className="py-2 font-medium">Next 7 days</th><th className="py-2 text-right font-medium">Next 30 days</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {demand.map((p) => (
                <tr key={p.productId}>
                  <td className="py-2.5 font-medium">{p.name}</td><td className="py-2.5">{p.avgDaily}</td>
                  <td className="py-2.5"><TrendCell pct={p.trendPct} /></td><td className="py-2.5">{p.forecast7} units</td><td className="py-2.5 text-right">{p.forecast30} units</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">Next 7 / 30 days = average daily sales x 7 / 30. Trend = the last 7 days compared with the 7 days before (shown when the shop has 14 days of sales).</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Stockout prediction">
          {stockouts.length === 0 ? <EmptyLine>No product is about to run out.</EmptyLine> : (
            <ul className="divide-y divide-line">
              {stockouts.map((p) => (
                <li key={p.productId} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{p.name} <span className="text-muted">· {p.stock} in stock</span></span>
                  <span className="flex items-center gap-2 text-muted">{stockLastsText(p)}<Badge style={stockoutStyle[p.stockoutRisk]} /></span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted">Days left = sellable stock divided by average daily sales. Critical = {rules.criticalDays} days or less, Soon = {rules.soonDays} days or less. Expired units are not counted as stock.</p>
        </Card>

        <Card title="Suggested reorder quantities">
          {reorders.length === 0 ? <EmptyLine>Nothing needs to be ordered.</EmptyLine> : (
            <ul className="divide-y divide-line">
              {reorders.map((p) => (
                <li key={p.productId} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{p.name} <span className="text-muted">· {p.stock} in stock</span></span><span className="font-medium">Order {p.reorder}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted">Order up to the larger of: average daily sales x ({rules.coverDays} + {rules.safetyDays} safety days), or the product's reorder level. Minus the stock you have.</p>
        </Card>
      </div>

      <Card title="Expiration risk">
        {expiring.length === 0 ? <EmptyLine>At your current sales speed, all stock should be sold before it expires.</EmptyLine> : (
          <ul className="divide-y divide-line">
            {expiring.map((p) => {
              const first = p.riskBatches[0] // the batch that expires first
              return (
                <li key={p.productId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span>
                    {p.name} <span className="text-muted">· batch {first.batchCode || '(no code)'} expires {formatDate(first.expiryDate)} ({describeDaysLeft(first.daysLeft)})</span>
                  </span>
                  <span className="flex items-center gap-2 text-muted">
                    {p.unitsAtRisk} unit(s) · {formatPHP(p.costAtRisk)}<Badge style={expiryRiskStyle[p.expiryRisk]} />
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">
          Units that may not be sold before they expire = batch quantity minus (days until expiry x average daily sales). The earliest-expiring batch is sold first, like at the Point of Sale.
          High = the first at-risk batch expires within {rules.expirySoonDays} days, Medium = within {rules.expiryWarningDays} days, Low = later.
        </p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Fast-moving products">
          {fastMoving.length === 0 ? <EmptyLine>No sales yet.</EmptyLine> : (
            <ul className="divide-y divide-line">
              {fastMoving.map((p) => <li key={p.productId} className="flex justify-between py-2.5 text-sm"><span>{p.name}</span><span className="text-brand-600">{p.avgDaily}/day</span></li>)}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted">The 5 products with the highest average daily sales.</p>
        </Card>
        <Card title="Slow-moving products">
          {slowMoving.length === 0 ? <EmptyLine>No slow-moving products.</EmptyLine> : (
            <ul className="divide-y divide-line">
              {slowMoving.map((p) => <li key={p.productId} className="flex justify-between py-2.5 text-sm"><span>{p.name} <span className="text-muted">· {p.stock} in stock</span></span><span className="text-orange-600">{p.avgDaily}/day</span></li>)}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted">The 5 products with the lowest average daily sales that still have stock (products with no sales come first).</p>
        </Card>
      </div>

      <p className="rounded-2xl bg-white p-4 text-xs text-muted shadow-sm">
        <b>How to read this page:</b> these are simple averages of your own sales history, not a machine learning model. They assume the next days will sell like the last {rules.historyDays} day(s),
        so they cannot know about holidays, promotions or price changes.
      </p>
    </>
  )
}
