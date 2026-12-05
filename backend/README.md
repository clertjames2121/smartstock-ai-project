# SmartStock AI Backend

Node.js + Express + MySQL REST API.

## Setup
1. Install Node.js 18+ and XAMPP (start MySQL).
2. In phpMyAdmin, open the SQL tab and run everything in `schema.sql`.
   Already have a database from an earlier module? Do NOT run `schema.sql` again (it would fail). Run the files in `migrations/` you have not run yet instead.
   For Settings (Module 9) that is `migrations/003_add_settings.sql`. It is safe to run more than once and keeps your data.
3. Copy `.env.example` to `.env` and fill in the values.
4. Install and run:
```
npm install
node scripts/seedAdmin.js
npm run dev
```
5. Test: http://localhost:4000/api/health

## Login
POST /api/auth/login with `{ "email": "admin@smartstock.com", "password": "admin123" }`.
Send the returned token on every other request as `Authorization: Bearer <token>`.

## Endpoints (all need the token except health and login)
- /api/products, /api/suppliers (GET, POST, PUT /:id, DELETE /:id)
- /api/inventory/batches, /stock-in, /adjust, /movements
- /api/sales (POST to checkout, GET history, GET /:id receipt)
- /api/dashboard (admin only)
- /api/reports/sales, /best-sellers, /inventory (admin only; see API.md)
- /api/settings (GET: any user, PUT: admin only), /api/settings/profile and /api/settings/password (your own account; see API.md)

## Tests
```
npm test
```
Runs the Reports API tests and the Settings API tests (Node's built-in test runner, no extra packages). MySQL must be running and `.env` must exist.
The tests build their OWN databases (`smartstock_test` and `smartstock_test_settings`) from `schema.sql`, start the real server on ports 4399 and 4398 against them, and delete the databases when they finish. Your real `smartstock` database is never touched.
