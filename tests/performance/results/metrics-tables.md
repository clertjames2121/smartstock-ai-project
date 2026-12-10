## Task 7.1 - Recorded results

| Performance metric | Baseline | Expected Load | Stress | Recovery |
|---|---|---|---|---|
| Virtual users | 1 | 10 | 20 | 1 |
| Actual test duration (s, wall clock) | 61.7 | 63.8 | 65.5 | 31.8 |
| Total HTTP requests | 53 | 311 | 333 | 25 |
| Successful requests | 53 | 311 | 333 | 25 |
| Failed requests | 0 | 0 | 0 | 0 |
| Average response time (ms) | 655.55 | 1482.81 | 3279.25 | 767.49 |
| Minimum response time (ms) | 217.18 | 173.75 | 181.67 | 170.68 |
| Maximum response time (ms) | 999.46 | 2846.38 | 6551.67 | 1517.27 |
| p50 response time (ms) | 435.71 | 1141.08 | 2553.06 | 481.29 |
| p95 response time (ms) | 966.56 | 2733.30 | 5668.61 | 1351.14 |
| p99 response time (ms) | 988.14 | 2810.20 | 5894.04 | 1482.54 |
| Workflow time, 2 requests (avg ms) | 1328.88 | 2975.46 | 6578.63 | 1586.00 |
| Throughput (requests/sec) | 0.87 | 4.93 | 5.14 | 0.80 |
| HTTP error rate (%) | 0.00 | 0.00 | 0.00 | 0.00 |
| Business correctness checks (% passed) | 100.00 | 100.00 | 100.00 | 100.00 |
| CPU utilization - backend | avg 0.2%, peak 0.2% | avg 0.4%, peak 0.5% | avg 0.6%, peak 0.7% | avg 0.7%, peak 0.7% |
| CPU utilization - database process | avg 2.2%, peak 2.7% | avg 9.2%, peak 15.3% | avg 22.5%, peak 29.5% | avg 29.4%, peak 29.6% |
| CPU utilization - k6 load generator | avg 3.2%, peak 83.3% | avg 4.2%, peak 113.0% | avg 5.1%, peak 143.0% | avg 5.7%, peak 100.0% |
| Memory utilization - backend | peak 69 MB | peak 85 MB | peak 105 MB | peak 92 MB |
| Memory utilization - database process | peak 474 MB | peak 506 MB | peak 508 MB | peak 493 MB |
| Threshold status | PASS (all 4 criteria) | FAIL (avg, p95) | FAIL (avg, p95) | PASS (all 4 criteria) |

## Task 9.3 - Actual retest results (before vs after the improvement)

### Baseline (1 virtual users)

| Performance metric | Before improvement | After improvement | Observed change |
|---|---|---|---|
| Average response time (ms) | 655.55 | 636.80 | 2.86% reduction |
| p95 response time (ms) | 966.56 | 1136.63 | -17.60% reduction |
| Throughput (requests/sec) | 0.87 | 0.89 | 1.62% increase |
| Error rate (%) | 0.00 | 0.00 | 0.00 percentage points |
| Business correctness checks (%) | 100.00 | 100.00 | 0.00 percentage points |
| Resource utilization (backend CPU) | avg 0.2%, peak 0.2% | avg 0.3%, peak 0.4% | see values |

### Expected Load (10 virtual users)

| Performance metric | Before improvement | After improvement | Observed change |
|---|---|---|---|
| Average response time (ms) | 1482.81 | 1459.19 | 1.59% reduction |
| p95 response time (ms) | 2733.30 | 2935.49 | -7.40% reduction |
| Throughput (requests/sec) | 4.93 | 5.02 | 1.88% increase |
| Error rate (%) | 0.00 | 0.00 | 0.00 percentage points |
| Business correctness checks (%) | 100.00 | 100.00 | 0.00 percentage points |
| Resource utilization (backend CPU) | avg 0.4%, peak 0.5% | avg 0.7%, peak 1.0% | see values |

### Stress (20 virtual users)

| Performance metric | Before improvement | After improvement | Observed change |
|---|---|---|---|
| Average response time (ms) | 3279.25 | 3108.35 | 5.21% reduction |
| p95 response time (ms) | 5668.61 | 5858.36 | -3.35% reduction |
| Throughput (requests/sec) | 5.14 | 5.38 | 4.69% increase |
| Error rate (%) | 0.00 | 0.00 | 0.00 percentage points |
| Business correctness checks (%) | 100.00 | 100.00 | 0.00 percentage points |
| Resource utilization (backend CPU) | avg 0.6%, peak 0.7% | avg 1.2%, peak 1.4% | see values |

