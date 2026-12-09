-- Task 8.1: database evidence. Run these in phpMyAdmin (SQL tab) on the SAME local database used for the tests.
-- Take a screenshot of each result and save it in tests/performance/evidence/screenshots/.
-- Look at the columns: type (ALL = full table scan), key (the index used, NULL = none), rows (rows examined).
USE smartstock;

-- How much data is the test running on? (copy these numbers into the environment table)
SELECT (SELECT COUNT(*) FROM products)   AS products,
       (SELECT COUNT(*) FROM batches)    AS batches,
       (SELECT COUNT(*) FROM sales)      AS sales,
       (SELECT COUNT(*) FROM sale_items) AS sale_items,
       (SELECT COUNT(*) FROM dw_fact_sales) AS dw_fact_sales;

-- Query 1: what GET /api/forecast runs to build the daily sales chart (30 days)
EXPLAIN SELECT DATE_FORMAT(s.created_at, '%Y-%m-%d') AS day, SUM(si.quantity) AS units
FROM sale_items si JOIN sales s ON s.id = si.sale_id
WHERE s.created_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)
GROUP BY day;

-- Query 2: the per-product "units sold" part of GET /api/forecast (one product shown)
EXPLAIN SELECT COALESCE(SUM(si.quantity), 0)
FROM sale_items si JOIN sales s ON s.id = si.sale_id
WHERE si.product_id = 1 AND s.created_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY);

-- Query 3: GET /api/analytics, the facts table read
EXPLAIN SELECT COUNT(DISTINCT f.sale_id), SUM(f.quantity), SUM(f.net_amount) FROM dw_fact_sales f;

-- Slow query check (optional): time each query
-- SET profiling = 1; <run the query>; SHOW PROFILES;
