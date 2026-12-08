// Loads the data warehouse from the operational tables.
//   node scripts/runEtl.js          loads only what is new (incremental)
//   node scripts/runEtl.js --full   empties the facts and loads everything again
// Run it after demo sales were added (seedSales.js), or on a schedule (cron). The Analytics page has the same button.
import 'dotenv/config'
import { pool } from '../src/db.js'
import { runEtl } from '../src/warehouse/etl.js'

const mode = process.argv.includes('--full') ? 'full' : 'incremental'
try {
  const r = await runEtl(pool, { mode })
  console.log(`Warehouse ${r.mode} load finished: ${r.factsLoaded} sales lines, ${r.datesLoaded} new dates.`)
} catch (err) {
  console.error('Warehouse load failed:', err.message)
  process.exitCode = 1
}
await pool.end()
