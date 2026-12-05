-- Adds the "settings" table (Module 9: Settings).
--
-- For an EXISTING database (made before Module 9). Safe to run more than once:
-- the table is only created when it is missing, and the default row is only added when it is missing.
-- Your existing data is never touched.
-- Run once in phpMyAdmin (SQL tab), or in the terminal from the project folder:
--   mysql -u root smartstock < backend/migrations/003_add_settings.sql
-- A fresh install does not need this: schema.sql already creates the table.
USE smartstock;

-- The business has ONE settings row, so id is always 1 (the CHECK blocks any other id).
CREATE TABLE IF NOT EXISTS settings (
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

-- INSERT IGNORE skips the insert when row 1 already exists.
INSERT IGNORE INTO settings (id, receipt_footer) VALUES (1, 'Thank you for shopping!');
