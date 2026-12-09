// Samples CPU and memory of the backend, MySQL/MariaDB and k6 once per second and writes a CSV.
// Usage: node monitor.mjs <output.csv>      (stop it with Ctrl+C or SIGTERM; run-tests.sh does this for you)
import { execFileSync } from 'node:child_process'
import { appendFileSync, writeFileSync } from 'node:fs'

const out = process.argv[2]
if (!out) { console.error('Usage: node monitor.mjs <output.csv>'); process.exit(1) }

const groups = [
  ['backend', /node .*src\/server\.js/],
  ['database', /(mysqld|mariadbd)/],
  ['k6', /(^|\/)k6( |$)/],
]

writeFileSync(out, 'time,process,cpu_percent,rss_mb\n')

function sample() {
  let text = ''
  try { text = execFileSync('ps', ['-eo', 'pcpu=,rss=,args='], { encoding: 'utf8' }) } catch { return }
  const totals = new Map(groups.map(([name]) => [name, { cpu: 0, rss: 0, found: false }]))
  for (const line of text.split('\n')) {
    const m = line.trim().match(/^([\d.]+)\s+(\d+)\s+(.*)$/)
    if (!m || /monitor\.mjs/.test(m[3])) continue
    for (const [name, pattern] of groups) {
      if (pattern.test(m[3])) {
        const t = totals.get(name)
        t.cpu += Number(m[1]); t.rss += Number(m[2]); t.found = true
      }
    }
  }
  const time = new Date().toISOString()
  for (const [name, t] of totals) {
    if (t.found) appendFileSync(out, `${time},${name},${t.cpu.toFixed(1)},${(t.rss / 1024).toFixed(1)}\n`)
  }
}

sample()
const timer = setInterval(sample, 1000)
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { clearInterval(timer); process.exit(0) })
