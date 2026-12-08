# SmartStock AI

Inventory, expiration and point-of-sale system for a small grocery. React (Vite) frontend + Express 5 + MySQL backend.
Features: products, batches with expiry (FEFO), stock in/out, POS with receipts, suppliers, reports, rule-based forecasting
and an optional "Explain with AI" button (Google Gemini).

## Setup
1. **Database:** start MySQL (XAMPP is fine) and run `backend/schema.sql` in phpMyAdmin. For an existing database, run the
   newest files in `backend/migrations/` once (001 to 003).
2. **Backend:**
       cd backend
       copy .env.example to .env and fill in DB_PASSWORD and JWT_SECRET
       npm install
       node scripts/seedAdmin.js      # creates admin@smartstock.com (change the password after the first login!)
       node scripts/seedStaff.js      # optional: a staff account
       npm start                      # API on http://localhost:4000
3. **Frontend** (project root):
       npm install
       npm run dev                    # open http://localhost:5173

## Roles
- **admin** (owner): everything. Dashboard, Products, Inventory, Expiration, POS, Suppliers, Reports, Forecasting, Settings.
- **staff** (counter): Point of Sale and Expiration only. Staff never receive cost prices or stock-movement history.
- Roles are enforced by the backend on every request (read from the database, not from the login token). The frontend only hides menus.

## Time zone and stock rules
- `DB_TIMEZONE` in `backend/.env` (default `+08:00`) sets the time zone MySQL uses for "today" and for sale times.
- "Stock" always means units that can still be sold (batches not expired). Expired units are reported separately.

## Structure
- `src/context/`: login, products, inventory, suppliers and settings state (all loaded from the backend)
- `src/services/`: one file per API area; `src/pages/`: one file per screen; `src/features/reports/`: report tabs
- `backend/src/routes/`: the API; `backend/API.md` documents it

## Settings (Module 9)
- Business information, alert switches, admin display name and password are stored in the database and handled by the backend (`/api/settings`, see `backend/API.md`).
- src/context/SettingsContext.jsx: loads the settings after login. src/services/settingsService.js: the API calls. src/pages/Settings.jsx: the page.
- Existing database? Run `backend/migrations/003_add_settings.sql` once (phpMyAdmin SQL tab) before starting the backend.

## AI Forecasting (Module 10)
- The Forecasting page (admin only) shows estimates from your own sales history, stock and expiry dates: average daily sales, next 7 / 30 days, days of stock left, stockout risk, suggested reorder quantity, expiration risk, fast and slow movers. It is simple arithmetic, not machine learning; the formulas are written on the page and in `backend/API.md`.
- All numbers are calculated by the backend (`backend/src/routes/forecast.js`, `GET /api/forecast?days=30`). No database change and no new package is needed.
- src/services/forecastService.js: the API call. src/utils/forecast.js: labels and colors. src/pages/Forecasting.jsx: the page.
- The page is empty until the shop has sales. Make some sales on the Point of Sale page first, or for a demo run `node scripts/seedSales.js` in the backend folder to add 30 days of sample sales (see backend/README.md).

### Explain with AI (Module 10b, optional)
- The "Explain with AI" button asks Google Gemini to write a short plain-English explanation of the numbers on the page. The AI only writes about numbers your own code already calculated; it never calculates anything. If it is not set up, the rest of the page works as before.
- Setup: get a free key at https://aistudio.google.com/apikey, add it to `backend/.env` as `GEMINI_API_KEY=your-key`, and restart the backend. Never put the key in the frontend and never commit `.env` (it is already in `.gitignore`).
- `GEMINI_MODEL` in `backend/.env` is the model name. Google renames and retires models, so if the button says Gemini refused the request, check the key and the model name at https://ai.google.dev/gemini-api/docs/models.
- The free tier has lower rate limits (the button then says the free limit was reached; wait a minute). Google says content sent on the free tier may be used to improve its products. The button sends product names, stock, sales and expiry numbers, so keep private information out of product names.
- Code: backend/src/gemini.js (the Gemini call) and `POST /api/forecast/explain` in backend/src/routes/forecast.js. Details and error codes are in `backend/API.md`.

## Analytics and data warehouse
- The Analytics page (admin only) reads a small data warehouse (star schema, tables `dw_*`) that an ETL fills from the sales tables: sales by weekday, category and month, top products, products bought together, and a comparison of forecasting methods.
- Press "Update warehouse" on the page, or run `npm run etl` in the backend folder (`npm run etl -- --full` loads everything again). The tables are created automatically.
- To see something in a demo: `node scripts/seedSales.js`, then update the warehouse.
- Architecture diagram, how the project matches the IT project guidelines, and the SDG mapping: `docs/ARCHITECTURE.md`.

## Deploying

Set these on the server (never commit them):

- `NODE_ENV=production`: a weak `JWT_SECRET` (under 32 characters) then stops the server on purpose.
- `JWT_SECRET`: a long random text. Make one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- `DB_*`: the database of the server, not your laptop.
- `CLIENT_ORIGIN`: the address of the website (CORS), for example `https://your-site.example`.
- `TRUST_PROXY=1`: when the backend is behind a proxy (Render, Railway, nginx), so the login limit counts each visitor.
- `ADMIN_PASSWORD` and `STAFF_PASSWORD` (at least 8 characters) before running `node scripts/seedAdmin.js` and `node scripts/seedStaff.js`. In production the demo passwords are refused.

## Tests
    npm test                    # frontend helper tests (Reports, Settings, Forecasting), no server needed
    cd backend && npm test      # backend API tests (MySQL must be running)
    npm run check-api           # needs the backend running; add -- --write to also test saving
