// The DATA WAREHOUSE tables (a small "star schema"). They are separate from the operational tables:
//   dw_dim_date      one row per calendar day (year, month, weekday ...)
//   dw_dim_product   one row per product (name, category, prices at the time of the last load)
//   dw_fact_sales    one row per sold item: quantity, money amounts, and links to the two dimensions
//   dw_etl_runs      a log of every ETL run (when, how many rows, ok or failed)
// The same SQL is also in schema.sql. Here it uses IF NOT EXISTS, so an older database gets the
// tables automatically the first time the warehouse is used (no manual migration needed).

export const warehouseDdl = [
  `CREATE TABLE IF NOT EXISTS dw_dim_date (
    date_key INT PRIMARY KEY,
    full_date DATE NOT NULL UNIQUE,
    year SMALLINT NOT NULL,
    quarter TINYINT NOT NULL,
    month TINYINT NOT NULL,
    month_name VARCHAR(12) NOT NULL,
    day TINYINT NOT NULL,
    weekday_num TINYINT NOT NULL,
    weekday_name VARCHAR(12) NOT NULL,
    is_weekend TINYINT(1) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS dw_dim_product (
    product_key INT PRIMARY KEY,
    sku VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(60) NOT NULL,
    cost_price DECIMAL(10,2) NOT NULL,
    selling_price DECIMAL(10,2) NOT NULL,
    loaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS dw_fact_sales (
    sale_item_id INT PRIMARY KEY,
    sale_id INT NOT NULL,
    receipt_no VARCHAR(30) NOT NULL,
    date_key INT NOT NULL,
    product_key INT NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    unit_cost DECIMAL(10,2) NOT NULL,
    gross_amount DECIMAL(12,2) NOT NULL,
    discount_amount DECIMAL(12,2) NOT NULL,
    net_amount DECIMAL(12,2) NOT NULL,
    cost_amount DECIMAL(12,2) NOT NULL,
    sold_at DATETIME NOT NULL,
    INDEX idx_fact_date (date_key),
    INDEX idx_fact_product (product_key),
    INDEX idx_fact_sale (sale_id)
  )`,
  `CREATE TABLE IF NOT EXISTS dw_etl_runs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mode VARCHAR(12) NOT NULL,
    status VARCHAR(10) NOT NULL,
    started_at DATETIME NOT NULL,
    finished_at DATETIME NULL,
    facts_loaded INT NOT NULL DEFAULT 0,
    products_loaded INT NOT NULL DEFAULT 0,
    dates_loaded INT NOT NULL DEFAULT 0,
    message VARCHAR(255) NULL
  )`,
]

let ready = false

// Creates the warehouse tables when they are missing. Cheap, and only runs once per server start.
export async function ensureWarehouseTables(pool) {
  if (ready) return
  for (const sql of warehouseDdl) await pool.query(sql)
  ready = true
}
