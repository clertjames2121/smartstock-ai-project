# SmartStock AI Backend

Node.js + Express + MySQL REST API.

## Setup
1. Install Node.js 18+ and XAMPP (start MySQL).
2. In phpMyAdmin, open the SQL tab and run everything in `schema.sql`.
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

## Tests
```
npm test
```
Runs the Reports API tests (Node's built-in test runner, no extra packages). MySQL must be running and `.env` must exist.
The tests build their OWN database called `smartstock_test` from `schema.sql`, start the real server on port 4399 against it, and delete the database when they finish. Your real `smartstock` database is never touched.
