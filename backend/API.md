# SmartStock AI API

Base URL: `http://localhost:4000/api`

All routes except `/health` and `/auth/login` need this header:
`Authorization: Bearer <token>`

Send JSON bodies with `Content-Type: application/json`.
Errors look like `{ "error": "message" }` with status 400, 401, 404, 409 or 500.

## Auth
**POST /auth/login**
Body: `{ "email": "admin@smartstock.com", "password": "admin123" }`
Returns: `{ "token": "...", "admin": { "name": "Admin Owner", "username": "admin@smartstock.com", "role": "admin" } }`
Token lasts 8 hours. Wrong login returns 401.

## Dashboard
Admin only (staff get 403).
**GET /dashboard**
Returns everything the Dashboard page needs in one request:
```
{
  "totalProducts": 1,
  "totalStock": "22",
  "today": { "transactions": 1, "revenue": "1900.00" },
  "lowStock": [{ "id": 1, "name": "...", "reorder_level": 15, "stock": "8" }],
  "expiring": [{ "id": 3, "name": "...", "batch_code": "C", "quantity": 5, "expiry_date": "2026-12-04", "days_left": 3 }],
  "salesLast7Days": [{ "day": "2026-11-27", "sales": "0.00" }, "... 7 entries, oldest first ...", { "day": "2026-12-03", "sales": "1900.00" }],
  "bestSellers": [{ "name": "...", "sold": "25" }],
  "recentTransactions": [{ "id": 1, "receipt_no": "RCP-000001", "total": "1900.00", "created_at": "2026-12-03 10:15:00", "items": "5" }]
}
```
- `salesLast7Days` always has exactly 7 entries (today and the 6 days before it, oldest first). A day without sales has `"sales": "0.00"`. "Today" is the database's `CURDATE()`.
- `bestSellers` are the top 5 products by units sold (all time). Equal quantities are sorted by name, then by product id.
- `recentTransactions` are the latest 5 sales, newest first. `items` is the total UNITS sold on that receipt (the quantities are added up, a product sold from two batches is not counted twice).
- `lowStock` = total stock at or below the product's reorder level. `expiring` = batches that still have stock and are expired or expire within 7 days (`days_left` is negative when expired).
- MySQL sums can arrive as strings (`totalStock`, `revenue`, `stock`, `sales`, `sold`, `items`). Convert with `Number(...)` before charts. The frontend does this in `src/services/dashboardService.js`.

## Products
**GET /products?q=milk&category=Dairy** (both filters optional)
Returns a list of:
`{ id, name, sku, category, cost_price, selling_price, reorder_level, supplier_id, stock, nearest_expiry }`
`stock` is the total of all batches.

**POST /products**
Body: `{ "name": "Fresh Milk 1L", "sku": "MILK001", "category": "Dairy", "cost_price": 55, "selling_price": 75, "reorder_level": 15, "supplier_id": 1 }`
Required: name, sku, selling_price. Returns `{ "id": 1 }`. Duplicate SKU returns 409.

**PUT /products/:id**
Body: any of the fields above. Returns `{ "ok": true }`.

**DELETE /products/:id**
Returns `{ "ok": true }`. A product with sales history returns 409.

## Suppliers
Admin only (staff get 403). Supplier names must be unique, ignoring capital letters (a duplicate gives 409).
**GET /suppliers** returns a list of `{ id, name, contact_person, phone, email, address, notes, products: [{ id, name, sku }], product_count }`. `products` are the products linked through `products.supplier_id`.
**GET /suppliers/:id** returns one supplier in the same shape (404 if it does not exist).
**POST /suppliers** body: `name` (required, max 100), `contact_person`, `phone`, `email`, `address`, `notes`. Returns `{ "id": 1 }` (201).
**PUT /suppliers/:id** body: any of those fields. Returns `{ "ok": true }`.
**DELETE /suppliers/:id** returns `{ "ok": true }`. The supplier's products are NOT deleted; their `supplier_id` becomes null.

## Inventory (batches)
**GET /inventory/batches?status=Warning**
status is optional: Expired, Expiring Soon, Warning or Safe.
Returns, earliest expiry first, a list of:
`{ id, product_id, batch_code, quantity, expiry_date, product_name, sku, days_left, status }`
Status rules: below 0 days = Expired, 0 to 7 = Expiring Soon, 8 to 30 = Warning, over 30 = Safe.

**POST /inventory/stock-in** (admin only)
Body: `{ "productId": 1, "quantity": 20, "expiryDate": "2026-12-20", "batchCode": "A", "note": "Delivery" }`
Required: productId, quantity (whole number, 1 or more), expiryDate. Always creates a NEW batch.
If batchCode is empty, the backend makes one for that product (B-001, B-002...).
Returns `{ "batchId": 1, "batchCode": "A" }`. Errors: 400 (bad values), 404 (product not found).

**POST /inventory/stock-out** (admin only)
Body: `{ "productId": 1, "quantity": 5, "reason": "Damaged", "note": "Dropped box", "batchId": 7 }`
reason must be one of: `Sold / used`, `Damaged`, `Expired / disposed`, `Other`. `note` and `batchId` are optional.
Stock is taken from the earliest-expiring batches first (FEFO). Which batches may be used depends on the reason:
- `Expired / disposed` uses ONLY expired batches, so usable stock is never thrown away.
- every other reason uses only batches that are NOT expired.

If `batchId` is given, only that one batch is used (the Dispose button on the Expiration page does this).
One history row is written for every batch used. Returns `{ "ok": true, "batchesUsed": 2 }`.
Errors: 400 (bad values, or "Only 3 expired unit(s) available to dispose." / "Only 3 unit(s) available (expired batches excluded)."),
404 (product not found, or the batch does not belong to that product). Nothing changes on an error.

**POST /inventory/adjust** (admin only)
Body: `{ "batchId": 1, "newQuantity": 17, "note": "3 damaged" }`
Returns `{ "ok": true, "changed": true }`. If newQuantity equals the current quantity, nothing is
saved (no history row) and `changed` is false. Errors: 400, 404 (batch not found).

**GET /inventory/movements** returns the latest 100:
`{ id, product_id, batch_id, type, quantity, note, created_at, product_name, batch_code }`
type is `in`, `out`, `adjust` or `sale`. Negative quantity means stock removed.

## Sales (POS)
**POST /sales**
Body: `{ "items": [{ "productId": 1, "quantity": 25 }], "discount": 50, "cashReceived": 2000 }`
Returns (201): `{ "saleId": 1, "receiptNo": "RCP-000001", "subtotal": 1950, "discount": 50, "total": 1900, "cashReceived": 2000, "change": 100 }`
Stock is taken from the earliest-expiring batches first (FEFO). Expired batches are never sold. The whole sale is one transaction (all or nothing).
Money is rounded to 2 decimals. The receipt number is `RCP-` plus the sale id (6 digits), so it is always unique. Admin and staff can both make sales.
Errors (400): empty cart, not enough sellable stock, cash less than total.

**GET /sales?from=2026-12-01&to=2026-12-31** (dates optional, admin only) returns a list of sales.
**GET /sales/:id** returns one sale plus `items: [{ product_id, name, batch_id, quantity, unit_price }]` for the receipt (admin and staff). A product taken from several batches appears once per batch.

## Reports
Admin only (staff get 403). All three reports are calculated from the database on every request (no cached or sample data).
Money and counts are real JSON numbers, rounded to 2 decimals. `from` and `to` are optional dates written `YYYY-MM-DD`; the `to` day is included completely, an empty or missing value means no limit (both empty = all time). A date that is not real (`2026-02-30`) or `from` after `to` returns 400.

**GET /reports/sales?from=2026-12-01&to=2026-12-31**
```
{
  "range": { "from": "2026-12-01", "to": "2026-12-31" },
  "summary": {
    "transactions": 6, "unitsSold": 17,
    "grossSales": 1110, "discounts": 45, "revenue": 1065,
    "cost": 790, "grossProfit": 275, "averageSale": 177.5
  },
  "series": {
    "daily":   [{ "key": "2026-12-03", "revenue": 255, "transactions": 2 }],
    "weekly":  [{ "key": "2026-11-30", "revenue": 750, "transactions": 4 }],
    "monthly": [{ "key": "2026-12",    "revenue": 840, "transactions": 5 }]
  },
  "transactions": [{ "id": 3, "receiptNo": "RCP-000003", "createdAt": "2026-12-03 09:00:00", "items": 7, "discount": 30, "total": 450 }]
}
```
- `grossSales` = sum of `sales.subtotal` (before discounts). `revenue` = sum of `sales.total` (after discounts), so `revenue = grossSales - discounts`.
- `cost` = sum of (units sold x the product's CURRENT `products.cost_price`). The database does not store the cost at the time of the sale, so `grossProfit = revenue - cost` is an ESTIMATE. If you change a product's cost price, past reports change with it.
- `averageSale` = `revenue / transactions` (0 when there are no sales). `unitsSold` adds up quantities (a product taken from two batches is counted by units, not by rows).
- `series` has one entry per day / week / month that had sales (days without sales are not listed), oldest first. `key` is the day, the MONDAY the week starts on, or `YYYY-MM`. Every series adds up to `summary.revenue`.
- `transactions` are the latest 100 sales in the range (newest first). `summary.transactions` always counts all of them. `items` = total units on the receipt. Use `GET /sales/:id` for the full receipt.
- A range with no sales returns 200 with zeros and empty lists.

**GET /reports/best-sellers?from=...&to=...&limit=10**
`limit` is optional (whole number 1 to 50, default 10; anything else returns 400).
```
{ "range": { "from": "", "to": "" }, "limit": 10,
  "items": [{ "rank": 1, "productId": 1, "name": "Fresh Milk 1L", "sku": "MILK001", "unitsSold": 25, "salesAmount": 1875 }] }
```
Products ranked by units sold. Equal units are sorted by name, then product id. `salesAmount` = units x the price they were sold at, BEFORE discounts. Products with no sales in the range are not listed.

**GET /reports/inventory** (a snapshot of stock right now, no date filter)
```
{
  "summary": { "totalProducts": 4, "unitsInStock": 134, "costValue": 5770, "retailValue": 8430, "expiredUnits": 10, "expiredCostValue": 550 },
  "byCategory": [{ "category": "Dairy", "products": 1, "units": 30, "costValue": 1650, "retailValue": 2250 }],
  "batchStatus": { "expired": 1, "soon": 1, "warning": 1, "safe": 1 },
  "lowStock": [{ "id": 4, "name": "Soda", "sku": "SODA", "stock": 0, "reorderLevel": 5, "status": "out" }]
}
```
- Stock = the sum of all batches of a product. `costValue` = units x `cost_price`, `retailValue` = units x `selling_price`. Both INCLUDE expired units still on hand (`expiredUnits` / `expiredCostValue` show how much of it is expired).
- `byCategory`: a product without a category is listed as `Uncategorized`. Biggest cost value first.
- `batchStatus` counts batches that still have stock, with the same rules as `/inventory/batches` (below 0 days = expired, 0 to 7 = soon, 8 to 30 = warning, over 30 = safe).
- `lowStock`: stock at or below the reorder level (same rule as the Dashboard). `status` is `out` (stock 0) or `low`. Out of stock first, then the lowest stock.

## Settings
The business settings live in one database row (table `settings`, always `id = 1`). Created by `schema.sql`; an older database gets it from `migrations/003_add_settings.sql`.

**GET /settings** (any logged-in user, because staff need the business name and footer to print receipts)
```
{
  "business_name": "SmartStock Grocery",
  "address": null,
  "phone": null,
  "email": null,
  "receipt_footer": "Thank you for shopping!",
  "low_stock_alerts": true,
  "expiry_alerts": true
}
```
`address`, `phone`, `email` and `receipt_footer` are `null` when empty. The two alert switches are real `true` / `false`.

**PUT /settings** (admin only, staff get 403)
Send only the fields you want to change, for example `{ "low_stock_alerts": false }`. Answers with the full, updated settings (same shape as GET).
- `business_name`: required (cannot be blank), up to 150 characters.
- `address` 255, `phone` 30, `email` 100 (must look like `name@site.com`), `receipt_footer` 255 characters. An empty value is saved as `null`.
- `low_stock_alerts`, `expiry_alerts`: must be `true` or `false` (not `"yes"`, not `1`). They decide whether the Dashboard shows the low-stock card and the expired / expiring soon card, for everyone.
- Text is trimmed. Unknown fields are ignored. A body with no known field returns 400 `Nothing to update`. If any field is invalid, nothing is saved.

**PUT /settings/profile** (any logged-in user, changes ONLY their own account)
Body: `{ "name": "New Display Name" }` (required, up to 100 characters)
Returns: `{ "name": "New Display Name", "username": "admin@smartstock.com", "role": "admin" }`
The login email and the role cannot be changed here. The account is taken from the token, never from the body.

**PUT /settings/password** (any logged-in user, changes ONLY their own password)
Body: `{ "current_password": "...", "new_password": "..." }`
Returns: `{ "ok": true }`
- The new password must be 8 to 72 characters and different from the current one.
- A wrong current password returns **400** `Current password is incorrect` (not 401, because the frontend signs the user out on every 401).
- The password is stored as a bcrypt hash. Tokens that were already issued stay valid until they expire (8 hours).

## Not built yet
AI forecasting, barcode lookup.