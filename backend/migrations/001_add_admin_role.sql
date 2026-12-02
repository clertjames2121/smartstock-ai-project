-- For an EXISTING database (made before roles existed). Run once in phpMyAdmin (SQL tab)
-- or:  mysql -u root smartstock < backend/migrations/001_add_admin_role.sql
-- A fresh install does not need this: schema.sql already has the role column.
USE smartstock;
ALTER TABLE admin ADD COLUMN role ENUM('admin','staff') NOT NULL DEFAULT 'staff';
UPDATE admin SET role = 'admin' WHERE username = 'admin@smartstock.com';