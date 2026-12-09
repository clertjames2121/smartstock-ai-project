# Performance Test Plan - SmartStock AI

Laboratory: Performance and Stress Testing of the Final Integrated Application (primary outcome LO2).
Items marked **FILL** are facts about *your* computer or run. Copy them from the commands in the README, never guess them.

## 1. Test objective
Find out whether the SmartStock AI API stays fast, correct and stable when several people use the inventory forecast and the
analytics (data warehouse) at the same time, find where it slows down first, and check that it recovers after overload.

## 2. Task 1.2 - Testing environment

| Environment information | Group response |
|---|---|
| Application name | SmartStock AI |
| Application version / Git commit | **FILL** `git rev-parse --short HEAD` |
| Operating system | **FILL** `lsb_release -d` (Linux Mint) |
| Processor | **FILL** `lscpu \| grep "Model name"` |
| RAM | **FILL** `free -h` |
| Web server | Node.js built-in HTTP server through Express 5 (no separate web server) |
| Programming language and runtime | JavaScript (ES modules), Node.js **FILL** `node -v` |
| Application framework | Express 5 (backend), React + Vite (frontend, not part of this test) |
| Database management system | MySQL / MariaDB (XAMPP) **FILL** `mysql --version`; deployed version uses TiDB Cloud |
| Database record count / dataset size | **FILL** output of the first query in `explain-queries.sql` |
| Testing tool and version | Grafana k6 **FILL** `k6 version` |
| Testing environment URL | http://localhost:4000 (local only) |
| External dependency configuration | Google Gemini is **not called**: the test never uses `POST /api/forecast/explain`. No other external API exists. |
| Load generator location | Same computer as the application (localhost). See limitation 1. |
| Date and time of testing | **FILL** (written by `run-tests.sh` in `results/*-meta.json`, or write it by hand) |

## 3. Task 2.1 - Tool selection: Grafana k6

| Selection factor | Explanation |
|---|---|
| Selected testing tool | Grafana k6 |
| Compatibility with the application | The application is an HTTP/JSON REST API. k6 sends HTTP requests, so no change to the application is needed. |
| Supported testing capabilities | Smoke, load and stress tests, virtual users, ramping, checks and thresholds. |
| Ability to simulate workloads | `VUS` virtual users run the workflow in parallel for a set `DURATION`, with a think time between iterations. |
| Available performance metrics | Response time (avg, min, med, max, p90, p95, p99), requests per second, failed-request rate, check pass rate. |
| Reproducibility of tests | The test is a script in Git, the data comes from deterministic seed scripts, and `run-tests.sh` runs the same steps every time. |
| Advantages | Free, scriptable, command-line output that is easy to save as evidence, business-rule checks and automatic safety stop. |
| Limitations | It does not measure CPU or memory (so `monitor.mjs` samples them), does not run browser JavaScript, and a single machine limits how much load it can create. |
| Final justification | The goal is to test the API behind the integrated workflow with reproducible, evidence-producing runs. k6 does this with a short script and is the tool recommended for scripted API tests. |

## 4. Task 3.1 - System under test (integrated workflow)
Business operation: *Smart Inventory Management + Business Analytics Dashboard*. The owner opens the forecast and the analytics.

1. `POST /api/auth/login` (once, in `setup()`; the JWT is shared, because login uses bcrypt and is not the workflow being measured)
2. `GET /api/forecast?days=30` - reads products, batches and sales and computes demand indicators, stock-out and expiry risk.
3. `GET /api/analytics` - reads the star schema (`dw_*` tables), runs market-basket analysis and the forecast backtest.

Integrated components: React API client -> Express -> JWT middleware -> MySQL (operational tables + data warehouse) -> forecast and analytics logic.

## 5. Task 4.1 - Performance requirements

| Metric | Target | Why |
|---|---|---|
| Average response time | below 1,000 ms | A page should feel instant for a shop owner. |
| p95 response time | below 1,500 ms | 95% of requests must still be acceptable (stricter than the 2,000 ms example, as in the starter script). |
| HTTP error rate | below 1% | At most 1 failed request in 100. |
| Business correctness checks | at least 99% | Forecast summary matches its product list, stock is never negative, analytics has 7 weekday rows. |
| Expected workload | 10 virtual users | See section 6. |
| Recovery after stress | Back to normal operation | A 1-user test passes all four targets after the stress test. |

## 6. Task 4.2 - Workload conditions

| Condition | Virtual users | Duration | Think time | Purpose |
|---|---|---|---|---|
| Smoke | 1 | 15 s | 1 s | Check the script, login and data before measuring. |
| 1. Baseline | 1 | 60 s | 1 s | Reference performance with minimal demand. |
| 2. Expected load (load test) | 10 | 60 s | 1 s | A small grocery has one owner and a few staff; 10 users working at once is a deliberately generous peak. Each user repeats the workflow every ~1 s plus its response time. |
| 3. Controlled stress | 20 | 60 s | 1 s | Twice the expected load, and the maximum that the test script allows. |
| Recovery | 1 | 30 s | 1 s | Verify the application returns to normal after stress. |

Why condition 3 is a **stress** test and not an ordinary load test: it deliberately goes **beyond** the expected demand (2x) to learn how the
system behaves outside normal operating conditions (slower responses, errors, saturation), not whether it meets the target.
It is not meant to crash the system.

## 7. Task 4.3 - Test plan components

| Test plan component | Group response |
|---|---|
| Test objective | See section 1. |
| Selected workflow | Inventory forecast + warehouse analytics (section 4). |
| Target endpoint(s) | `GET /api/forecast?days=30` and `GET /api/analytics`, after one `POST /api/auth/login`. |
| Expected business response | HTTP 200 and valid JSON. Forecast: `products` not empty, `summary.products` equals the product count, `sellableStock` >= 0. Analytics: `overview` and `backtest` present, `byWeekday` has 7 rows. |
| Workload justification | Section 6. |
| Test data | Local database with `seedProducts.js` + `seedSales.js` + `seedPerfData.js` (20,000 receipts, deterministic). The `PERF-` receipts are removable with `--reset`. |
| External dependency mode | Gemini endpoint not used (no traffic leaves the computer). No other external services. |
| Performance acceptance criteria | Section 5. |
| Maximum approved workload | 20 virtual users, 60 s per run, localhost only (enforced by the script). |
| Stopping conditions | k6 aborts automatically when more than 10% of requests fail (after 15 s). Stop manually (Ctrl+C) if the computer stops responding, the backend crashes, or the database refuses connections. |
| Recovery procedure | Stop k6, wait 30 s, run the 1-user recovery test. If the backend died: restart `npm start`, check `http://localhost:4000/api/health`. If MySQL died: restart it in XAMPP. |

## 8. Safety rules and limitations
1. **Load generator and application share one computer.** k6, Node.js and MySQL compete for the same CPU, so absolute numbers are lower than on a dedicated server. Compare conditions with each other, not with production.
2. **The deployed site is not tested.** It runs on free hosting (Render free instance that sleeps, TiDB free quota in Request Units). Stress-testing it would use the free quota and may be refused. The script only accepts `localhost`.
3. **The dataset is small** compared with a real chain of stores, even after `seedPerfData.js`.
4. **Local MySQL differs from the deployed TiDB**; query plans and latency may differ.
5. Each condition is run once. Results can vary a little between runs.
