# SmartStock AI API

Base URL: `http://localhost:4000/api`

All routes except `/health` and `/auth/login` need this header:
`Authorization: Bearer <token>`

Send JSON bodies with `Content-Type: application/json`.
Errors look like `{ "error": "message" }` with status 400, 401, 404, 409 or 500.

## Auth
**POST /auth/login**
Body: `{ "email": "admin@smartstock.com", "password": "admin123" }`
Returns: `{ "token": "...", "admin": { "name": "Admin Owner", "username": "admin@smartstock.com" } }`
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

## Not built yet
Reports, settings, AI forecasting, barcode lookup.