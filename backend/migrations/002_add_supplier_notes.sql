-- Adds the "notes" column to suppliers (Module 5: Supplier Management).
--
-- For an EXISTING database (made before supplier notes existed). Safe to run more than once:
-- it only adds the column when it is missing, and it never touches existing rows.
-- Run once in phpMyAdmin (SQL tab), or in the terminal from the project folder:
--   mysql -u root smartstock < backend/migrations/002_add_supplier_notes.sql
-- A fresh install does not need this: schema.sql already has the notes column.
USE smartstock;

-- Look in information_schema for the column. (This works on both MariaDB/XAMPP and MySQL.)
SET @has_notes = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'suppliers' AND column_name = 'notes'
);

SET @sql = IF(@has_notes = 0,
  'ALTER TABLE suppliers ADD COLUMN notes TEXT NULL',
  'SELECT ''suppliers.notes already exists - nothing to do'' AS info');

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
