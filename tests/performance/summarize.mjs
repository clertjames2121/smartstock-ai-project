// Turns the raw k6 results into: performance-summary.csv, metrics tables (Markdown) and SVG graphs.
// It only READS numbers that k6 and monitor.mjs measured. A missing number is written as "Not Available"
// or "Not Monitored" - it is never guessed.
//
// Usage (from the project root):  node tests/performance/summarize.mjs
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const RESULTS = join(HERE, 'results')
const GRAPHS = join(HERE, 'evidence', 'graphs')
mkdirSync(GRAPHS, { recursive: true })

const NA = 'Not Available'
const NM = 'Not Monitored'

// Acceptance criteria (must match performance-test.js and test-plan.md)
const TARGETS = { avgMs: 1000, p95Ms: 1500, errorRatePct: 1, correctnessPct: 99 }

const STEPS = [
  ['baseline', 'Baseline'],
  ['load', 'Expected Load'],
  ['stress', 'Stress'],
  ['recovery', 'Recovery'],
]

function readJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null }
}

// k6 versions write either {avg: 1} or {values: {avg: 1}} for each metric.
function stat(summary, metric, key) {
  const m = summary?.metrics?.[metric]
  if (!m) return null
  const v = m.values ?? m
  return typeof v[key] === 'number' ? v[key] : null
}

function resources(prefix, step) {
  const file = join(RESULTS, `${prefix}${step}-resources.csv`)
  if (!existsSync(file)) return null
  const rows = readFileSync(file, 'utf8').trim().split('\n').slice(1).map((l) => l.split(','))
  const by = {}
  for (const [, proc, cpu, rss] of rows) {
    const t = (by[proc] ??= { cpu: [], rss: [] })
    t.cpu.push(Number(cpu)); t.rss.push(Number(rss))
  }
  const sum = {}
  for (const [proc, t] of Object.entries(by)) {
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length
    sum[proc] = { cpuAvg: avg(t.cpu), cpuMax: Math.max(...t.cpu), rssMax: Math.max(...t.rss) }
  }
  return sum
}

function load(prefix, step) {
  const summary = readJson(join(RESULTS, `${prefix}${step}-results.json`))
  if (!summary) return null
  const meta = readJson(join(RESULTS, `${prefix}${step}-meta.json`)) ?? {}
  const total = stat(summary, 'http_reqs', 'count')
  const failed = stat(summary, 'http_req_failed', 'passes') // a Rate counts the "true" events = failed requests
  const rate = stat(summary, 'http_req_failed', 'value')
  const checksPass = stat(summary, 'checks', 'passes')
  const checksFail = stat(summary, 'checks', 'fails')
  const checksRate = checksPass !== null && checksFail !== null && checksPass + checksFail > 0
    ? (checksPass / (checksPass + checksFail)) * 100 : (stat(summary, 'checks', 'value') ?? null) !== null ? stat(summary, 'checks', 'value') * 100 : null
  const d = {
    vus: meta.vus ?? null,
    seconds: meta.startMs && meta.endMs ? (meta.endMs - meta.startMs) / 1000 : null,
    total, failed,
    ok: total !== null && failed !== null ? total - failed : null,
    avg: stat(summary, 'http_req_duration', 'avg'),
    min: stat(summary, 'http_req_duration', 'min'),
    max: stat(summary, 'http_req_duration', 'max'),
    p50: stat(summary, 'http_req_duration', 'med'),
    p95: stat(summary, 'http_req_duration', 'p(95)'),
    p99: stat(summary, 'http_req_duration', 'p(99)'),
    workflowAvg: stat(summary, 'workflow_duration', 'avg'),
    workflowP95: stat(summary, 'workflow_duration', 'p(95)'),
    rps: stat(summary, 'http_reqs', 'rate'),
    errorPct: rate !== null ? rate * 100 : null,
    correctPct: checksRate,
    exit: meta.k6ExitCode ?? null,
    res: resources(prefix, step),
  }
  const failedCriteria = []
  if (d.avg !== null && d.avg >= TARGETS.avgMs) failedCriteria.push('avg')
  if (d.p95 !== null && d.p95 >= TARGETS.p95Ms) failedCriteria.push('p95')
  if (d.errorPct !== null && d.errorPct >= TARGETS.errorRatePct) failedCriteria.push('error rate')
  if (d.correctPct !== null && d.correctPct <= TARGETS.correctnessPct) failedCriteria.push('correctness')
  d.status = d.avg === null ? NA : failedCriteria.length === 0 ? 'PASS (all 4 criteria)' : `FAIL (${failedCriteria.join(', ')})`
  if (d.exit === 108) d.status += ' - run aborted by the safety stop'
  return d
}

const f = (n, digits = 2) => (n === null || n === undefined ? NA : Number(n).toFixed(digits))
const resText = (d, proc, what) => {
  if (!d.res) return NM
  const r = d.res[proc]
  if (!r) return NM
  return what === 'cpu' ? `avg ${r.cpuAvg.toFixed(1)}%, peak ${r.cpuMax.toFixed(1)}%` : `peak ${r.rssMax.toFixed(0)} MB`
}

function rowsFor(d) {
  return [
    ['Virtual users', d.vus ?? NA],
    ['Actual test duration (s, wall clock)', f(d.seconds, 1)],
    ['Total HTTP requests', d.total ?? NA],
    ['Successful requests', d.ok ?? NA],
    ['Failed requests', d.failed ?? NA],
    ['Average response time (ms)', f(d.avg)],
    ['Minimum response time (ms)', f(d.min)],
    ['Maximum response time (ms)', f(d.max)],
    ['p50 response time (ms)', f(d.p50)],
    ['p95 response time (ms)', f(d.p95)],
    ['p99 response time (ms)', f(d.p99)],
    ['Workflow time, 2 requests (avg ms)', f(d.workflowAvg)],
    ['Throughput (requests/sec)', f(d.rps)],
    ['HTTP error rate (%)', f(d.errorPct)],
    ['Business correctness checks (% passed)', f(d.correctPct)],
    ['CPU utilization - backend', resText(d, 'backend', 'cpu')],
    ['CPU utilization - database process', resText(d, 'database', 'cpu')],
    ['CPU utilization - k6 load generator', resText(d, 'k6', 'cpu')],
    ['Memory utilization - backend', resText(d, 'backend', 'mem')],
    ['Memory utilization - database process', resText(d, 'database', 'mem')],
    ['Threshold status', d.status],
  ]
}

const csvCell = (v) => `"${String(v).replaceAll('"', '""')}"`

function table(columns) {
  const labels = rowsFor(columns[0].d).map((r) => r[0])
  const lines = [`| Performance metric | ${columns.map((c) => c.label).join(' | ')} |`, `|---|${columns.map(() => '---').join('|')}|`]
  labels.forEach((label, i) => lines.push(`| ${label} | ${columns.map((c) => rowsFor(c.d)[i][1]).join(' | ')} |`))
  return lines.join('\n')
}

// ---------- SVG charts (no libraries needed) ----------
const COLORS = ['#4F7556', '#C06A4D', '#8A8F98']
const esc = (t) => String(t).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
function barChart({ title, unit, categories, series, file, note }) {
  const W = 760, H = 440, L = 70, R = 20, T = 60, B = 90
  const max = Math.max(1, ...series.flatMap((s) => s.values.filter((v) => v !== null)))
  const nice = (() => { const p = 10 ** Math.floor(Math.log10(max)); return Math.ceil(max / p / 2) * 2 * p / 2 })()
  const top = nice >= max ? nice : nice * 2
  const y = (v) => T + (H - T - B) * (1 - v / top)
  const gw = (W - L - R) / categories.length
  const bw = Math.min(70, (gw - 30) / series.length)
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Arial, sans-serif" role="img" aria-label="${esc(title)}">`
  svg += `<rect width="${W}" height="${H}" fill="#fff"/><text x="${L}" y="30" font-size="18" font-weight="bold" fill="#1d2a24">${esc(title)}</text>`
  for (let i = 0; i <= 4; i++) {
    const v = (top / 4) * i
    svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e6e2"/><text x="${L - 8}" y="${y(v) + 4}" font-size="12" text-anchor="end" fill="#5b665f">${Number(v.toFixed(2))}</text>`
  }
  svg += `<text x="16" y="${(T + H - B) / 2}" font-size="12" fill="#5b665f" transform="rotate(-90 16 ${(T + H - B) / 2})" text-anchor="middle">${esc(unit)}</text>`
  categories.forEach((c, i) => {
    const gx = L + gw * i + (gw - bw * series.length) / 2
    series.forEach((s, j) => {
      const v = s.values[i]
      if (v === null || v === undefined) return
      const x = gx + bw * j
      svg += `<rect x="${x}" y="${y(v)}" width="${bw - 4}" height="${Math.max(1, H - B - y(v))}" fill="${COLORS[j % COLORS.length]}" rx="3"/>`
      svg += `<text x="${x + (bw - 4) / 2}" y="${y(v) - 6}" font-size="12" text-anchor="middle" fill="#1d2a24">${Number(v.toFixed(2))}</text>`
    })
    svg += `<text x="${L + gw * i + gw / 2}" y="${H - B + 22}" font-size="13" text-anchor="middle" fill="#1d2a24">${esc(c)}</text>`
  })
  series.forEach((s, j) => {
    svg += `<rect x="${L + j * 130}" y="${H - 44}" width="12" height="12" fill="${COLORS[j % COLORS.length]}" rx="2"/><text x="${L + j * 130 + 18}" y="${H - 34}" font-size="12" fill="#1d2a24">${esc(s.name)}</text>`
  })
  if (note) svg += `<text x="${L}" y="${H - 12}" font-size="11" fill="#5b665f">${esc(note)}</text>`
  svg += '</svg>'
  writeFileSync(join(GRAPHS, file), svg)
  return file
}

// ---------- main ----------
function dataset(prefix) {
  return STEPS.map(([key, label]) => ({ key, label, d: load(prefix, key) })).filter((c) => c.d)
}
const before = dataset('')
const after = dataset('retest-')

if (before.length === 0) {
  console.error('No results found in tests/performance/results. Run: bash tests/performance/run-tests.sh')
  process.exit(1)
}

// CSV
const allCols = [...before.map((c) => ({ ...c, label: c.label })), ...after.map((c) => ({ ...c, label: `Retest ${c.label}` }))]
const labels = rowsFor(allCols[0].d).map((r) => r[0])
const csv = [['Performance metric', ...allCols.map((c) => c.label)].map(csvCell).join(',')]
labels.forEach((label, i) => csv.push([label, ...allCols.map((c) => rowsFor(c.d)[i][1])].map(csvCell).join(',')))
writeFileSync(join(RESULTS, 'performance-summary.csv'), csv.join('\n') + '\n')

// Markdown tables
let md = '## Task 7.1 - Recorded results\n\n' + table(before) + '\n'
const main3 = before.filter((c) => ['baseline', 'load', 'stress'].includes(c.key))
const graphs = []
if (main3.length) {
  const cats = main3.map((c) => c.label)
  graphs.push(barChart({ title: 'Response time comparison', unit: 'milliseconds', categories: cats,
    series: [{ name: 'Average', values: main3.map((c) => c.d.avg) }, { name: 'p95', values: main3.map((c) => c.d.p95) }],
    file: 'response-time.svg', note: `Targets: average < ${TARGETS.avgMs} ms, p95 < ${TARGETS.p95Ms} ms` }))
  graphs.push(barChart({ title: 'Throughput comparison', unit: 'requests per second', categories: cats,
    series: [{ name: 'Throughput', values: main3.map((c) => c.d.rps) }], file: 'throughput.svg' }))
  graphs.push(barChart({ title: 'HTTP error rate comparison', unit: 'percent of requests', categories: cats,
    series: [{ name: 'Error rate', values: main3.map((c) => c.d.errorPct) }], file: 'error-rate.svg', note: `Target: error rate < ${TARGETS.errorRatePct}%` }))
  if (main3.some((c) => c.d.res?.backend)) {
    graphs.push(barChart({ title: 'Peak CPU during each test', unit: 'CPU % (one core = 100)', categories: cats,
      series: [
        { name: 'Backend', values: main3.map((c) => c.d.res?.backend?.cpuMax ?? null) },
        { name: 'Database', values: main3.map((c) => c.d.res?.database?.cpuMax ?? null) },
        { name: 'k6', values: main3.map((c) => c.d.res?.k6?.cpuMax ?? null) }],
      file: 'cpu.svg', note: 'Load generator and application share one computer: see Limitations' }))
  }
}

// Before / after comparison (Task 9.3)
const pairs = after.filter((a) => before.some((b) => b.key === a.key))
if (pairs.length) {
  md += '\n## Task 9.3 - Actual retest results (before vs after the improvement)\n\n'
  for (const a of pairs) {
    const b = before.find((x) => x.key === a.key)
    const pct = (x, y) => (x === null || y === null || x === 0 ? NA : (((x - y) / x) * 100).toFixed(2) + '%')
    md += `### ${a.label} (${a.d.vus} virtual users)\n\n| Performance metric | Before improvement | After improvement | Observed change |\n|---|---|---|---|\n`
    md += `| Average response time (ms) | ${f(b.d.avg)} | ${f(a.d.avg)} | ${pct(b.d.avg, a.d.avg)} reduction |\n`
    md += `| p95 response time (ms) | ${f(b.d.p95)} | ${f(a.d.p95)} | ${pct(b.d.p95, a.d.p95)} reduction |\n`
    md += `| Throughput (requests/sec) | ${f(b.d.rps)} | ${f(a.d.rps)} | ${b.d.rps && a.d.rps ? (((a.d.rps - b.d.rps) / b.d.rps) * 100).toFixed(2) + '% increase' : NA} |\n`
    md += `| Error rate (%) | ${f(b.d.errorPct)} | ${f(a.d.errorPct)} | ${f((a.d.errorPct ?? 0) - (b.d.errorPct ?? 0))} percentage points |\n`
    md += `| Business correctness checks (%) | ${f(b.d.correctPct)} | ${f(a.d.correctPct)} | ${f((a.d.correctPct ?? 0) - (b.d.correctPct ?? 0))} percentage points |\n`
    md += `| Resource utilization (backend CPU) | ${resText(b.d, 'backend', 'cpu')} | ${resText(a.d, 'backend', 'cpu')} | see values |\n\n`
  }
  const cats = pairs.map((a) => a.label)
  graphs.push(barChart({ title: 'p95 response time: before vs after the improvement', unit: 'milliseconds', categories: cats,
    series: [{ name: 'Before', values: pairs.map((a) => before.find((x) => x.key === a.key).d.p95) }, { name: 'After', values: pairs.map((a) => a.d.p95) }],
    file: 'before-after-p95.svg' }))
}
writeFileSync(join(RESULTS, 'metrics-tables.md'), md)

const html = `<!doctype html><meta charset="utf-8"><title>SmartStock performance graphs</title>
<body style="font-family:Arial,sans-serif;max-width:820px;margin:24px auto;padding:0 16px">
<h1>SmartStock AI - performance graphs</h1>${graphs.map((g) => `<h2>${g}</h2><img src="${g}" style="max-width:100%">`).join('\n')}</body>`
writeFileSync(join(GRAPHS, 'index.html'), html)

console.log('Wrote:')
console.log(' - tests/performance/results/performance-summary.csv')
console.log(' - tests/performance/results/metrics-tables.md')
graphs.forEach((g) => console.log(` - tests/performance/evidence/graphs/${g}`))
console.log(' - tests/performance/evidence/graphs/index.html (open it in a browser)')
