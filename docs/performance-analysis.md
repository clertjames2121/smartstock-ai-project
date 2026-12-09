# Performance Analysis - SmartStock AI

Companion to `tests/performance/` (plan, script, raw results, graphs). This report uses recorded performance-test results, EXPLAIN observations, and the before-and-after retest.

## 1. Summary of results (Task 7.1 / 7.2)

### Recorded performance results

The following measurements were collected during the original performance tests.

| Performance metric | Baseline (1 VU) | Expected Load (10 VU) | Stress (20 VU) | Recovery (1 VU) |
|---|---:|---:|---:|---:|
| Actual duration | 61.7 s | 63.8 s | 65.5 s | 31.8 s |
| Total HTTP requests | 53 | 311 | 333 | 25 |
| Successful requests | 53 | 311 | 333 | 25 |
| Failed requests | 0 | 0 | 0 | 0 |
| Average response time | 655.55 ms | 1482.81 ms | 3279.25 ms | 767.49 ms |
| P95 response time | 966.56 ms | 2733.30 ms | 5668.61 ms | 1351.14 ms |
| Throughput | 0.87 req/s | 4.93 req/s | 5.14 req/s | 0.80 req/s |
| HTTP error rate | 0% | 0% | 0% | 0% |
| Business correctness checks | 100% | 100% | 100% | 100% |
| Backend CPU (average) | 0.2% | 0.4% | 0.6% | 0.7% |
| Database CPU (average) | 2.2% | 9.2% | 22.5% | 29.4% |
| k6 CPU (average) | 3.2% | 4.2% | 5.1% | 5.7% |
| Threshold status | PASS | FAIL | FAIL | PASS |

The application maintained a 0% HTTP error rate and 100% business correctness checks in all four original test conditions. However, the average response-time and P95 thresholds failed during expected-load and stress testing. Baseline and recovery passed all defined thresholds.

### Performance graphs

The generated graphs are available in `tests/performance/evidence/graphs/`.

- Response time: `response-time.svg`
- Throughput: `throughput.svg`
- HTTP error rate: `error-rate.svg`
- CPU utilization: `cpu.svg`

## 2. Bottleneck analysis (Task 8.1 / 8.2)

### 2.1 Where bottlenecks could occur in this application

The following areas were considered possible sources of performance problems:

| Area | Why it could be slow | Evidence needed to confirm |
|---|---|---|
| Operational database | `GET /api/forecast` performs correlated subqueries over `sale_items` joined to `sales` and filters by `sales.created_at`. A missing index can cause a table scan. | EXPLAIN output, rows examined, and database CPU during load. |
| Application logic | The backtest in `GET /api/analytics` recomputes forecast methods over a 56-day series on every request. Forecast results are also recomputed without caching. | Endpoint profiling and CPU measurements during requests. |
| Single Node.js process | Node.js executes JavaScript on one main thread, so CPU-heavy operations can delay other requests. | Backend CPU and event-loop measurements under load. |
| Database connections | The connection pool has `connectionLimit: 10`. At higher concurrency, requests may wait for available connections. | Pool wait-time and connection utilization measurements. |
| Network / frontend / AI / external services | These were outside the tested path because the performance tests used localhost API requests and did not call Gemini. | Separate frontend, network, and external-service tests. |

### 2.2 Bottleneck analysis table (Task 8.2)

| Identified issue | Supporting evidence | Suspected cause | Affected component | Proposed improvement |
|---|---|---|---|---|
| Full table scan on the sales date filter | Before optimization, EXPLAIN showed `sales` using `type = ALL`, no key, and approximately 20,210 rows. After adding the index, it used `type = range`, key `idx_sales_created_at`, and approximately 1,750 rows for Query 1. | Missing index on `sales.created_at`. | MySQL operational database | Add and maintain an index on `sales(created_at)`. |
| Response time increases under concurrent load | Original average response time increased from 655.55 ms at baseline to 1,482.81 ms at 10 VUs and 3,279.25 ms at 20 VUs. P95 also increased as workload increased. | Repeated analytical queries, database work, and request concurrency. | Backend and database | Optimize analytical queries and evaluate caching or precomputation. |
| High load-generator CPU during stress | The k6 process reached a recorded peak CPU utilization of 143% during the original stress test. The application and database shared the same computer. | The load generator competed with the application and database for local CPU resources. | Test environment | Run future load tests from a separate machine. |

These findings identify a confirmed improvement opportunity in the sales date lookup. The overall response-time behavior suggests additional performance concerns, but the available measurements do not conclusively isolate one single cause for all slow requests.

## 3. Improvement (Task 9.1 / 9.2)

| Area | Potential improvement for this project | Status |
|---|---|---|
| Database | Add an index on `sales(created_at)` using `backend/migrations/004_add_sales_created_at_index.sql`. | Implemented and verified with EXPLAIN. |
| Application logic | Cache forecast and analytics results for a short period, invalidated when a sale is saved. | Proposed; not implemented. |
| Application logic | Replace per-product forecast subqueries with one grouped query. | Proposed; not implemented. |
| Reliability | Use configured database connection limits, k6 request timeout, and frontend API timeout. | Existing configuration. |
| External dependencies | Gemini is only called when the user presses "Explain with AI"; it was not part of these performance tests. | Existing behavior. |

### Implemented improvement

The implemented improvement was the addition of an index on `sales(created_at)`.

The original EXPLAIN output for Query 1 showed a full table scan on `sales` (`type = ALL`, no index key, approximately 20,210 rows). This supported adding an index to the date-filter column.

The migration was applied using:

`sudo mysql smartstock < backend/migrations/004_add_sales_created_at_index.sql`

The index was verified using `SHOW INDEX FROM sales`. After the change, EXPLAIN for Query 1 showed `type = range`, used `idx_sales_created_at`, and estimated approximately 1,750 rows instead of approximately 20,210.

The backend was restarted and the baseline, load, and stress tests were repeated using the same test setup and workload configuration.

The index improved the query execution plan for the sales date filter. However, the retest did not demonstrate an improvement in P95 response time. Therefore, the database index is considered successfully implemented and validated at the query-plan level, but an overall application response-time improvement was not established.

## 4. Before and after (Task 9.3)

The following comparison uses the recorded results generated by `summarize.mjs`.

### Baseline (1 virtual user)

| Performance metric | Before | After | Observed change |
|---|---:|---:|---|
| Average response time | 655.55 ms | 636.80 ms | 2.86% reduction |
| P95 response time | 966.56 ms | 1136.63 ms | 17.60% increase |
| Throughput | 0.87 req/s | 0.89 req/s | 1.62% increase |
| Error rate | 0% | 0% | No change |
| Business correctness | 100% | 100% | No change |

### Expected Load (10 virtual users)

| Performance metric | Before | After | Observed change |
|---|---:|---:|---|
| Average response time | 1482.81 ms | 1459.19 ms | 1.59% reduction |
| P95 response time | 2733.30 ms | 2935.49 ms | 7.40% increase |
| Throughput | 4.93 req/s | 5.02 req/s | 1.88% increase |
| Error rate | 0% | 0% | No change |
| Business correctness | 100% | 100% | No change |

### Stress (20 virtual users)

| Performance metric | Before | After | Observed change |
|---|---:|---:|---|
| Average response time | 3279.25 ms | 3108.35 ms | 5.21% reduction |
| P95 response time | 5668.61 ms | 5858.36 ms | 3.35% increase |
| Throughput | 5.14 req/s | 5.38 req/s | 4.69% increase |
| Error rate | 0% | 0% | No change |
| Business correctness | 100% | 100% | No change |

The average response time and throughput showed small improvements after the index was added. However, P95 response time increased in all three retested conditions. The error rate remained at 0%, and business correctness remained at 100%.

The results do not prove that the index improved overall application response time. They show that the database query plan improved for Query 1, while the end-to-end P95 response time did not improve in these retests.

## 5. Analysis questions (Part 10)

### A. Testing environment and design

1. **Why did your group select the particular performance testing tool?**

   We selected Grafana k6 because SmartStock AI exposes an HTTP/JSON REST API, which k6 can test directly using a short, version-controlled script. k6 supports virtual users, test durations, checks, and thresholds. It also produces summaries that can be saved as raw evidence.

2. **How did your group determine the expected workload?**

   SmartStock AI serves a small grocery business with an owner and a few staff. The analytical screens, particularly forecast and analytics, are heavier than ordinary operations. Ten simultaneous virtual users were selected as a deliberately generous expected-load condition. One virtual user was used for the baseline reference.

3. **What makes your third workload condition a stress test rather than an ordinary load test?**

   The stress test uses 20 virtual users, twice the expected-load condition of 10 users. Its purpose is to observe system behavior beyond normal expected operating conditions, including response-time increases, errors, and possible resource limitations.

4. **What limitations exist in your testing environment?**

   The load generator, backend application, and database ran on the same computer and competed for CPU resources. The dataset was smaller than a real business dataset. The local MySQL/MariaDB environment differs from the deployed TiDB environment. Each condition was run once, the deployed free-tier services were not load-tested, and the Gemini integration was excluded.

### B. Performance analysis

5. **How did response time change as workload increased?**

   Response time increased as the number of virtual users increased. In the original tests, average response time rose from 655.55 ms at 1 VU to 1,482.81 ms at 10 VUs and 3,279.25 ms at 20 VUs. P95 increased from 966.56 ms to 2,733.30 ms and 5,668.61 ms, respectively.

6. **What differences were observed between average and P95 response times?**

   P95 response time was higher than average response time in every test condition. This means that the slowest portion of requests experienced longer delays than the average request. The difference became more noticeable under load and stress, indicating that some requests experienced substantial waiting or processing time.

7. **How did throughput change across the three conditions?**

   Original throughput increased from 0.87 requests per second at baseline to 4.93 requests per second at 10 VUs. It increased only slightly to 5.14 requests per second at 20 VUs. This suggests that throughput did not scale proportionally when the workload doubled from 10 to 20 users.

8. **Did the application meet its defined performance requirements?**

   Baseline: PASS. All four defined threshold criteria passed.

   Expected load: FAIL. The average response-time and P95 thresholds failed, while the checks and HTTP failure-rate criteria passed.

   Stress: FAIL. The average response-time and P95 thresholds failed, while the checks and HTTP failure-rate criteria passed.

   Recovery: PASS. All four defined threshold criteria passed.

9. **What happened to the application's error rate under stress?**

   The HTTP error rate remained at 0% during the original stress test. All 1,164 business correctness checks passed. The application continued returning successful and correct responses, although response times were substantially higher.

10. **Did the application recover after the stress test?**

    Yes, based on the recovery test. After the stress test, the application was tested again with 1 virtual user for 30 seconds. The recovery test recorded 0% HTTP errors, 100% business correctness, an average response time of 767.49 ms, and a P95 of 1,351.14 ms. All four thresholds passed.

### C. Systems integration analysis

11. **Which integrated components contributed most significantly to the observed performance behavior?**

    The operational database and analytical backend endpoints were the main components examined. Database CPU increased from an average of 2.2% at baseline to 22.5% during stress in the original measurements. The backend CPU remained comparatively low. EXPLAIN also identified a full table scan on the sales date filter before the index was added. The k6 load generator reached a peak of 143% CPU during stress, which is an important limitation because all components shared one computer.

12. **How did middleware and external dependencies affect performance?**

    The Express middleware pipeline includes components such as helmet, CORS, JSON parsing, and JWT-related request handling. These components are part of the request path, but their individual processing cost was not measured separately. Google Gemini was not called during the performance tests, so its response time did not contribute to the recorded results.

13. **What evidence supports the suspected bottlenecks?**

    The original EXPLAIN result for Query 1 showed a full scan of the `sales` table with approximately 20,210 rows. After adding the index, the query used `idx_sales_created_at` with a range lookup and approximately 1,750 estimated rows. The original load and stress tests also showed increasing response times as virtual users increased. CPU measurements showed increasing database utilization and high load-generator CPU during stress.

14. **How did your application handle service failures or unexpected responses?**

    The k6 script uses a 10-second request timeout and records unsuccessful responses and failed checks. The original stress test recorded no HTTP errors and all business correctness checks passed. However, a deliberate database outage or other service-failure scenario was not part of these tests, so failure-handling behavior under an induced outage was not verified here.

15. **Would adopting an alternative technology or integration approach potentially improve performance? Explain.**

    An alternative approach may improve performance, but it should be selected based on measured evidence. Database indexes are a relatively small change and should be considered before replacing the database technology. Caching forecast and analytics results could reduce repeated computation, while precomputing forecast data could make analytical requests faster. Running multiple Node.js processes may also help if CPU saturation on a single process is confirmed. Further profiling is needed before selecting among these options.

### D. Continuous improvement

16. **What improvement did your group implement or propose?**

    The implemented improvement was adding an index to `sales(created_at)`. Other proposed improvements include short-lived caching for forecast and analytics results and replacing repeated per-product subqueries with a grouped query.

17. **What evidence demonstrates that the improvement was effective, if retesting was performed?**

    EXPLAIN confirmed that Query 1 changed from a full table scan to a range lookup using `idx_sales_created_at`. The before-and-after retest showed small reductions in average response time and small increases in throughput. However, P95 response time increased in all three retested conditions. Therefore, the query-plan improvement is confirmed, but an overall response-time improvement is not established by the retest.

18. **What additional testing would be necessary before deploying the application in an actual organizational environment?**

    Additional testing should include a longer soak test to detect memory growth and connection leaks; tests from a separate load-generator machine; realistic business data volumes; mixed workloads combining point-of-sale writes and analytical reports; login rate-limit testing; and failure tests such as database restarts, expired tokens, and Gemini outages. CPU, memory, and database metrics should also be monitored in a production-like environment.

## 6. Technical conclusion

The performance tests showed that SmartStock AI maintained a 0% HTTP error rate and 100% business correctness checks across baseline, expected-load, stress, and recovery conditions. Baseline and recovery passed all defined thresholds. Expected-load and stress conditions failed the average response-time and P95 thresholds.

Response time increased substantially as workload increased, while throughput showed only a small increase between 10 and 20 virtual users. The recovery test passed all defined thresholds, indicating that the application returned to acceptable performance under the tested single-user recovery condition.

The database optimization added an index to `sales(created_at)`. EXPLAIN confirmed that the sales date-filter query changed from a full table scan to an indexed range lookup. However, the before-and-after retest showed that P95 response time increased in all three conditions. The index therefore improved the query execution plan, but the available results do not establish an overall end-to-end response-time improvement.

The test environment also had limitations: the application, database, and load generator shared one computer; the dataset was limited; each condition was run once; and external services and deployed infrastructure were not tested.

Further work should focus on profiling the analytical endpoints, evaluating query optimization and caching, repeating tests under more realistic conditions, and running load tests from a separate machine. These steps are necessary before concluding that the application is ready for higher concurrent workloads in a real organizational environment.
