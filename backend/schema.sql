CREATE DATABASE IF NOT EXISTS smartstock;
USE smartstock;

CREATE TABLE admin (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL,
  role ENUM('admin','staff') NOT NULL DEFAULT 'staff' -- staff = least access, the safe default
);

CREATE TABLE suppliers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  contact_person VARCHAR(100),
  phone VARCHAR(30),
  email VARCHAR(100),
  address VARCHAR(255),
  notes TEXT NULL
);

CREATE TABLE products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  sku VARCHAR(50) NOT NULL UNIQUE,
  category VARCHAR(60),
  cost_price DECIMAL(10,2) NOT NULL DEFAULT 0,
  selling_price DECIMAL(10,2) NOT NULL,
  reorder_level INT NOT NULL DEFAULT 10,
  supplier_id INT NULL,
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
);

CREATE TABLE batches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  batch_code VARCHAR(50),
  quantity INT NOT NULL DEFAULT 0,
  expiry_date DATE NOT NULL,
  received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  INDEX idx_fefo (product_id, expiry_date)
);

CREATE TABLE stock_movements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  batch_id INT NULL,
  type ENUM('in','out','adjust','sale') NOT NULL,
  quantity INT NOT NULL,
  note VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE sales (
  id INT AUTO_INCREMENT PRIMARY KEY,
  receipt_no VARCHAR(30) NOT NULL UNIQUE,
  subtotal DECIMAL(10,2) NOT NULL,
  discount DECIMAL(10,2) NOT NULL DEFAULT 0,
  total DECIMAL(10,2) NOT NULL,
  cash_received DECIMAL(10,2) NOT NULL,
  change_due DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sale_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sale_id INT NOT NULL,
  product_id INT NOT NULL,
  batch_id INT NOT NULL,
  quantity INT NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id)
  -- batch_id has no foreign key on purpose: the demo seeder (scripts/seedSales.js) uses batch_id 0 for products that have no batch.
);

-- Business-wide settings (Module 9). The business has ONE row, so id is always 1.
CREATE TABLE settings (
  id TINYINT PRIMARY KEY DEFAULT 1,
  business_name VARCHAR(150) NOT NULL DEFAULT 'SmartStock Grocery',
  address VARCHAR(255) NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(100) NULL,
  receipt_footer VARCHAR(255) NULL,
  low_stock_alerts TINYINT(1) NOT NULL DEFAULT 1, -- 1 = show the low-stock card on the Dashboard
  expiry_alerts TINYINT(1) NOT NULL DEFAULT 1,    -- 1 = show the expiring-products card on the Dashboard
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CHECK (id = 1)
);

INSERT INTO settings (id, receipt_footer) VALUES (1, 'Thank you for shopping!');

-- DATA WAREHOUSE (star schema) for the Analytics page. Filled by the ETL (npm run etl, or the Analytics page).
-- The server also creates these tables by itself when they are missing, so older databases need no migration.
CREATE TABLE IF NOT EXISTS dw_dim_date (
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
  );

CREATE TABLE IF NOT EXISTS dw_dim_product (
    product_key INT PRIMARY KEY,
    sku VARCHAR(50) NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(60) NOT NULL,
    cost_price DECIMAL(10,2) NOT NULL,
    selling_price DECIMAL(10,2) NOT NULL,
    loaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  );

CREATE TABLE IF NOT EXISTS dw_fact_sales (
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
  );

CREATE TABLE IF NOT EXISTS dw_etl_runs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mode VARCHAR(12) NOT NULL,
    status VARCHAR(10) NOT NULL,
    started_at DATETIME NOT NULL,
    finished_at DATETIME NULL,
    facts_loaded INT NOT NULL DEFAULT 0,
    products_loaded INT NOT NULL DEFAULT 0,
    dates_loaded INT NOT NULL DEFAULT 0,
    message VARCHAR(255) NULL
  );
