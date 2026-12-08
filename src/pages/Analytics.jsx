import { useState } from 'react'
import { Banknote, Database, Loader2, Percent, RefreshCw, ShoppingBag, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Card from '../components/Card.jsx'
import StatCard from '../components/StatCard.jsx'
import { ReportEmpty, ReportError, ReportLoading } from '../features/reports/ReportStatus.jsx'
import useReport from '../features/reports/useReport.js'
import { getAnalytics, refreshWarehouse } from '../services/analyticsService.js'
import { getErrorMessage } from '../services/api.js'
import { rangeError, seriesLabel } from '../utils/reports.js'
import { formatPHP } from '../utils/format.js'

const th = 'py-2 pr-4 font-medium'
const dateClass = 'rounded-xl border border-line bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-500'

const formatWhen = (text) =>
  text ? new Date(String(text).replace(' ', 'T')).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : ''

export default function Analytics() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [loadingEtl, setLoadingEtl] = useState(false)
  const [etlMessage, setEtlMessage] = useState('')
  const [etlError, setEtlError] = useState('')

  const dateProblem = rangeError(from, to)
  const { data, loading, error, retry } = useReport(() => getAnalytics(from, to), `${from}|${to}|${refreshKey}`, !dateProblem)

  // The ETL button: copy the new sales from the shop tables into the warehouse, then reload the numbers.
  const runEtl = async (mode) => {
    if (loadingEtl) return
    setLoadingEtl(true)
    setEtlMessage('')
    setEtlError('')
    try {
      const r = await refreshWarehouse(mode)
      setEtlMessage(`Warehouse ${r.mode === 'full' ? 'rebuilt' : 'updated'}: ${r.factsLoaded} sales line(s) loaded.`)
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setEtlError(getErrorMessage(err))
    } finally {
      setLoadingEtl(false)
    }
  }

  const status = data?.status
  const best = data?.backtest.available ? data.backtest.methods.find((m) => m.key === data.backtest.best) : null
  const simple = data?.backtest.available ? data.backtest.methods.find((m) => m.key === 'simple') : null

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-6">
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.11em] text-muted">Data warehouse</p>
          <h1>Analytics</h1>
          <p className="mt-1 text-sm text-muted">Sales are copied from the shop tables into a data warehouse (ETL), then studied here.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => runEtl('incremental')} disabled={loadingEtl} className="flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60">
            {loadingEtl ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Update warehouse
          </button>
          <button onClick={() => runEtl('full')} disabled={loadingEtl} title="Empty the warehouse sales and load everything again" className="rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-60">
            Rebuild all
          </button>
        </div>
      </div>

      {etlMessage && <p className="rounded-xl bg-sage-100 px-4 py-3 text-sm text-ink" role="status">{etlMessage}</p>}
      {etlError && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{etlError}</p>}

      {status && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-white p-4 text-sm shadow-sm">
          <span className="flex items-center gap-2 font-semibold"><Database size={16} /> Warehouse</span>
          <span className="text-muted">{status.lastRun ? `Last update: ${formatWhen(status.lastRun.finishedAt || status.lastRun.startedAt)} (${status.lastRun.status})` : 'Never updated yet'}</span>
          <span className="text-muted">{status.facts} sales lines · {status.products} products · {status.dates} days</span>
          {status.pending > 0 && (
            <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-medium text-orange-700">{status.pending} new sold item(s) not loaded yet. Press "Update warehouse".</span>
          )}
        </div>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-sm">
          <span className="text-sm text-muted">Period</span>
          <span className="ml-auto flex items-center gap-2 text-sm text-muted">
            From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={dateClass} />
            To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={dateClass} />
          </span>
        </div>
        {dateProblem && <p className="px-1 text-sm text-red-700" role="alert">{dateProblem}</p>}
      </div>

      {loading && !data && <ReportLoading>Loading analytics...</ReportLoading>}
      {error && <ReportError message={error} onRetry={retry} />}

      {data && data.status.facts === 0 && (
        <ReportEmpty>The warehouse is empty. Press "Update warehouse" to load the sales.</ReportEmpty>
      )}

      {data && data.status.facts > 0 && (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Revenue" value={formatPHP(data.overview.revenue)} hint={`${data.overview.transactions} transactions`} icon={Banknote} dark />
            <StatCard label="Gross profit" value={formatPHP(data.overview.profit)} hint={`cost ${formatPHP(data.overview.cost)}`} icon={TrendingUp} />
            <StatCard label="Margin" value={`${data.overview.marginPct}%`} hint="profit / revenue" icon={Percent} tone="blue" />
            <StatCard label="Units sold" value={data.overview.units.toLocaleString()} hint={`${formatPHP(data.overview.discounts)} discounts`} icon={ShoppingBag} tone="orange" />
          </div>
          <p className="-mt-3 px-1 text-xs text-muted">Cost is the product's cost price when the sale was loaded into the warehouse, so a later price change does not rewrite old profit.</p>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="Sales by weekday">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byWeekday.map((r) => ({ ...r, short: r.name.slice(0, 3) }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
                    <XAxis dataKey="short" tickLine={false} fontSize={12} />
                    <YAxis tickLine={false} width={50} />
                    <Tooltip formatter={(v) => formatPHP(v)} labelFormatter={(_, p) => p?.[0]?.payload?.name} />
                    <Bar dataKey="revenue" name="Revenue" fill="#7a9a7e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-xs text-muted">Which days of the week sell the most (data mining on the date dimension).</p>
            </Card>
            <Card title="Revenue and profit by month">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.byMonth.map((r) => ({ ...r, label: seriesLabel(r.key, 'monthly') }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
                    <XAxis dataKey="label" tickLine={false} fontSize={12} />
                    <YAxis tickLine={false} width={50} />
                    <Tooltip formatter={(v) => formatPHP(v)} />
                    <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#4f7556" strokeWidth={3} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="profit" name="Profit" stroke="#c97b5a" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card title="By category">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
                    <tr><th className={th}>Category</th><th className={th}>Units</th><th className={th}>Revenue</th><th className={th}>Profit</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.byCategory.map((c) => (
                      <tr key={c.category}><td className="py-2.5 pr-4 font-medium">{c.category}</td><td className="py-2.5 pr-4">{c.units}</td><td className="py-2.5 pr-4">{formatPHP(c.revenue)}</td><td className="py-2.5 pr-4">{formatPHP(c.profit)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
            <Card title="Top 10 products">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
                    <tr><th className={th}>Product</th><th className={th}>Units</th><th className={th}>Revenue</th><th className={th}>Profit</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.topProducts.map((p) => (
                      <tr key={p.name}><td className="py-2.5 pr-4 font-medium">{p.name}</td><td className="py-2.5 pr-4">{p.units}</td><td className="py-2.5 pr-4">{formatPHP(p.revenue)}</td><td className="py-2.5 pr-4">{formatPHP(p.profit)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <Card title="Bought together (data mining)">
            {data.pairs.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">No sale in this period has two different products yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="border-b border-line bg-paper text-xs uppercase tracking-wider text-muted">
                    <tr><th className={th}>Product A</th><th className={th}>Product B</th><th className={th}>Sales with both</th><th className={th}>Support</th><th className={th}>If A, then B</th><th className={th}>If B, then A</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.pairs.map((r) => (
                      <tr key={`${r.a}|${r.b}`}>
                        <td className="py-2.5 pr-4 font-medium">{r.a}</td><td className="py-2.5 pr-4 font-medium">{r.b}</td>
                        <td className="py-2.5 pr-4">{r.together}</td><td className="py-2.5 pr-4">{r.supportPct}%</td>
                        <td className="py-2.5 pr-4">{r.confidenceAB}%</td><td className="py-2.5 pr-4">{r.confidenceBA}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-xs text-muted">Support = the share of all {data.totalBaskets} sales that contain both products. "If A, then B" = of the sales with A, how many also had B. Use it to place products together or to make a bundle.</p>
          </Card>
        </>
      )}

      {data && (
        <Card title="Which forecast method is most accurate?">
          {!data.backtest.available ? (
            <p className="py-4 text-sm text-muted">{data.backtest.reason}</p>
          ) : (
            <>
              <p className="mb-4 text-sm text-muted">
                Each method guessed the units sold per day for the last {data.backtest.testDays} days, using only the days before. The average miss (MAE, in units) is shown. Lower is better.
              </p>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.backtest.methods} layout="vertical" margin={{ left: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d5" />
                    <XAxis type="number" tickLine={false} />
                    <YAxis type="category" dataKey="name" tickLine={false} width={230} fontSize={12} />
                    <Tooltip formatter={(v) => `${v} units`} />
                    <Bar dataKey="mae" name="Average miss" fill="#7a9a7e" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-3 text-sm">
                {best.key === 'simple'
                  ? 'The simple average (used by the Forecasting page) is already the most accurate on this shop\'s history.'
                  : `"${best.name}" misses by ${best.mae} units a day, ${data.backtest.improvementPct}% less than the simple average (${simple.mae}).`}
              </p>
            </>
          )}
        </Card>
      )}
    </div>
  )
}
