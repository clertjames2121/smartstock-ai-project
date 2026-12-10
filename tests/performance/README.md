# Performance and Stress Testing - SmartStock AI

Everything for the laboratory "Performance and Stress Testing of the Final Integrated Application" lives in this folder.
Tool: **Grafana k6**. Target: the **local** backend (`http://localhost:4000`). The script refuses any other address and more than 20 virtual users.

```
tests/performance/
  README.md              this guide
  test-plan.md           environment, tool choice, targets, workloads, stopping conditions
  performance-test.js    the k6 script (login once, then forecast + analytics)
  run-tests.sh           smoke -> baseline -> load -> stress -> recovery, saves all evidence
  monitor.mjs            samples CPU and memory (used by run-tests.sh)
  summarize.mjs          raw results -> CSV, tables and graphs
  explain-queries.sql    database evidence (EXPLAIN)
  results/               *-results.txt (k6 output), *.json, *-resources.csv, performance-summary.csv
  evidence/screenshots/  your screenshots
  evidence/graphs/       generated graphs (.svg)
docs/performance-analysis.md   bottleneck analysis, improvement, answers to questions 1-18, conclusion
```

## Step 1 - Open a clean terminal for the backend
You may have exported the TiDB settings in an old terminal. **Open a new terminal** and check:
```
echo "$DB_HOST"        # must print nothing (the backend then uses backend/.env = local MySQL)
```

## Step 2 - Install k6 (once)
```
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update && sudo apt-get install k6
k6 version
```
If that fails, download the `linux-amd64.tar.gz` from https://github.com/grafana/k6/releases, extract it and put the `k6` file in `/usr/local/bin`.

## Step 3 - Prepare the local data
Start MySQL (XAMPP) first, then in `backend/`:
```
node scripts/seedProducts.js        # skip if you already have products
node scripts/seedSales.js           # skip if you already have the demo sales
node scripts/seedPerfData.js        # +20,000 receipts for a realistic dataset (local database only)
npm run etl -- --full               # load the data warehouse
```
`seedPerfData.js` refuses to run if `DB_HOST` is not localhost. To remove its data later: `node scripts/seedPerfData.js --reset`.

## Step 4 - Start the backend and note the environment
In the clean terminal: `cd backend && npm start` (leave it running). In another terminal, from the project root, run the commands below and **take one screenshot** of the output
(`evidence/screenshots/01-environment.png`). Use them to fill the **FILL** cells of `test-plan.md`:
```
git rev-parse --short HEAD; lsb_release -d; lscpu | grep "Model name"; free -h
node -v; mysql --version; k6 version; date
curl http://localhost:4000/api/health
```
Also run the first query of `explain-queries.sql` in phpMyAdmin for the record counts.

## Step 5 - Run the tests
From the **project root** (this uses your *local* admin password; `admin123` if you never changed it):
```
ADMIN_PASSWORD='your-local-admin-password' bash tests/performance/run-tests.sh
```
What happens: smoke (15 s) -> you press Enter if it passed -> baseline 1 user -> load 10 users -> stress 20 users -> recovery 1 user,
each 60 s with a 30 s rest. Total about 6 minutes. Do not use the computer for other heavy work meanwhile.
While the **stress** step runs, take a screenshot of System Monitor (or `htop`) showing CPU: `evidence/screenshots/05-stress-cpu.png`.

After every step take a screenshot of the k6 summary at the end of the terminal output:
`02-smoke.png`, `03-baseline.png`, `04-load.png`, `05-stress.png`, `06-recovery.png`.
It is normal for the stress step to report failed thresholds (exit code 99); that is a finding, not a mistake. Never edit the numbers.

## Step 6 - Make the tables and graphs
```
node tests/performance/summarize.mjs
```
Open `tests/performance/evidence/graphs/index.html` in a browser (screenshot optional). The tables are in `results/metrics-tables.md`,
the CSV in `results/performance-summary.csv`.

## Step 7 - Find the bottleneck (evidence first)
Run `explain-queries.sql` in phpMyAdmin and screenshot each result (`07-explain-before.png`). Look at `type = ALL` and a big `rows` number.
Send me `results/metrics-tables.md`, the CPU observations and the EXPLAIN screenshots. I will complete `docs/performance-analysis.md` from **your measured numbers**.
Do not decide on a bottleneck until the evidence supports it.

## Step 8 - Improve and retest (Task 9.2 and 9.3)
Only after step 7 supports it. The prepared candidate is `backend/migrations/004_add_sales_created_at_index.sql` (an index on `sales.created_at`).
1. Apply it in phpMyAdmin (SQL tab), run `explain-queries.sql` again (`08-explain-after.png`).
2. Restart the backend, then run the **same** workload: `PREFIX=retest- STEPS="baseline load stress" ADMIN_PASSWORD='...' bash tests/performance/run-tests.sh`
3. `node tests/performance/summarize.mjs` again: it now also writes the before/after table.

## Step 9 - Commit the evidence
Commit the `results/`, `evidence/`, the documents and (if used) the migration. Do not commit passwords. The scripts take the password only from the command line.
