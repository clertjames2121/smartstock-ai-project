-- OPTIONAL performance improvement (laboratory: Performance and Stress Testing, Task 9.2).
-- Apply this ONLY if EXPLAIN (tests/performance/explain-queries.sql) shows that the queries that filter
-- sales by date scan the whole table. Re-run the same load test afterwards and keep both results.
--
-- GET /api/forecast and the warehouse ETL filter sales by created_at (WHERE s.created_at >= ...).
-- Without an index MySQL reads every row of `sales` for each of those queries.
-- Rollback: ALTER TABLE sales DROP INDEX idx_sales_created_at;
ALTER TABLE sales ADD INDEX idx_sales_created_at (created_at);
