# SmartStock AI: architecture, integration and SDG alignment

SmartStock AI is a grocery system: point of sale, stock with expiry dates, suppliers, reports, forecasting and analytics.
This page shows how the parts fit together and how the project matches the "Integrated IT Project Guidelines"
(ICS 106, Systems Integration and Architecture, Advanced Database Systems, Full Stack Web Development).

## 1. Architecture

```mermaid
flowchart TB
    users["End users<br/>Store owner (admin) and counter staff"]
    subgraph web["Integrated web application (React + Vite + Tailwind)"]
        dash["Interactive dashboard"]
        ai["AI-powered features<br/>Forecasting + Explain with AI"]
        ana["Analytics and reports"]
        svc["Integrated services<br/>POS, inventory, expiry, suppliers, settings"]
    end
    subgraph api["Custom API: Node.js + Express (developed by us)"]
        mid["Middleware layer<br/>JWT login, role check (admin / staff), helmet, CORS, rate limit, validation"]
        biz["Business logic and data services<br/>FEFO stock, sales, reports, forecast rules"]
    end
    gemini["External API<br/>Google Gemini (writes the plain-English explanation)"]
    subgraph db["MySQL"]
        oltp[("Operational database<br/>products, batches, sales, users")]
        dw[("Data warehouse (star schema)<br/>dw_fact_sales, dw_dim_date, dw_dim_product")]
    end
    etl["ETL<br/>extract, transform, load<br/>(npm run etl or the Analytics page)"]
    mining["Analytics and data mining<br/>weekday patterns, bought-together rules,<br/>forecast algorithm comparison"]

    users --> web
    web -->|"REST + JSON, Bearer token"| mid
    mid --> biz
    biz --> oltp
    biz -->|"summary of OUR numbers only"| gemini
    oltp --> etl --> dw
    dw --> mining --> biz
```

## 2. How the guideline boxes map to this project

| Guideline box | In SmartStock AI | Where |
|---|---|---|
| End users | Store owner (admin) and counter staff, with different access | `backend/src/middleware/auth.js`, `src/data/navigation.js` |
| Integrated web application | React single-page app: dashboard, POS, inventory, expiry, suppliers, reports, analytics, forecasting, settings | `src/` |
| Interactive dashboard | Dashboard with live numbers and charts | `src/pages/Dashboard.jsx` |
| AI-powered features | Forecasting (reorder, stockout and expiry risk) and "Explain with AI" | `src/pages/Forecasting.jsx`, `backend/src/routes/forecast.js` |
| Analytics and reports | Reports (sales, best sellers, inventory) and the Analytics page | `src/pages/Reports.jsx`, `src/pages/Analytics.jsx` |
| Custom API (business logic, data services, internal APIs) | Our own REST API, documented in `backend/API.md` | `backend/src/routes/` |
| Middleware / API layer (security, data exchange, orchestration) | Login token, role check on every request, security headers, CORS, login rate limit, input validation. The forecast route orchestrates: it reads the database, calculates, then asks Gemini to write about the result | `backend/src/server.js`, `backend/src/middleware/` |
| External / third-party API | Google Gemini (`backend/src/gemini.js`). The key stays on the server and only numbers calculated by our own code are sent | `backend/src/gemini.js` |
| AI integration: prediction, recommendation, NLP | Prediction: next 7 / 30 days from average daily sales. Recommendation: suggested reorder quantity and expiry risk. NLP: Gemini explanation. The Analytics page also tests which forecasting method is most accurate | `backend/src/routes/forecast.js`, `backend/src/warehouse/backtest.js` |
| Data warehousing and analytics (ADS): ETL and data warehouse | Star schema `dw_fact_sales` + `dw_dim_date` + `dw_dim_product`, loaded by an ETL (incremental or full), with a run log | `backend/src/warehouse/`, `backend/schema.sql` |
| Data mining / analytics | Sales by weekday, by category and by month, top products, and "bought together" (support and confidence) | `backend/src/routes/analytics.js` |
| Algorithm improvement | Backtest of three forecasting methods on the shop's own history (simple, weighted and same-weekday averages), scored by MAE | `backend/src/warehouse/backtest.js` |
| Operational database | MySQL tables for users, products, batches, stock movements, sales, settings | `backend/schema.sql` |
| Scalable and maintainable architecture | Separate frontend and API, one file per area, automatic tests (backend and frontend), settings in environment variables | `backend/tests/`, `test/` |

### What the AI part is (and is not)
The forecast is simple arithmetic on the shop's own sales, not a trained machine-learning model. The Analytics page
compares three such methods by testing each one on the last 28 days, so the choice of method is based on evidence.
Gemini never calculates anything: it only writes about the numbers that the backend already calculated.

## 3. The data warehouse

```
sales + sale_items + products          (operational tables, written by the POS)
            |  ETL: extract -> transform -> load
            v
dw_dim_date      one row per day: year, quarter, month, weekday, weekend flag
dw_dim_product   one row per product: name, category (missing = "Uncategorized"), prices
dw_fact_sales    one row per sold item: quantity, gross, discount, net, cost, links to both dimensions
dw_etl_runs      log of every load: when, how many rows, ok or failed
```

- **Transform:** the discount of a sale is shared between its lines in proportion to their money; a missing category becomes "Uncategorized"; each sale gets a date key such as `20261208`.
- **Incremental load** (default) only adds sold items that are not in the warehouse yet, so running it twice never duplicates anything. **Full load** empties the facts and loads everything again.
- **Cost is frozen when a line is loaded.** A later change of a product's cost price does not rewrite the profit of old sales, unless you run a full load.
- Run it with `npm run etl` in the backend folder (add `-- --full` for a full load), or with the buttons on the Analytics page (admin only). The tables are created automatically on first use.

## 4. Sustainable Development Goals (SDGs)

| SDG | How the project supports it |
|---|---|
| **SDG 12: Responsible consumption and production** (target 12.3, halve food waste) | Stock is sold earliest-expiry first (FEFO), the Expiration page and Dashboard warn about batches that are about to expire, expired stock is kept out of "sellable" stock, and the forecast suggests how much to reorder so the shop buys less than it can sell. Disposed expired units are recorded, so waste can be measured. |
| **SDG 8: Decent work and economic growth** (small business productivity) | A small store gets the same kind of reports and forecasting that larger shops have, with no paid software: sales, profit, best sellers and what to reorder. |
| **SDG 9: Industry, innovation and infrastructure** | A web system with an API, a data warehouse and AI help for a local business. |

These are the goals the project is designed to support. The project does not measure the real reduction of waste in a shop.

## 5. Limits (honest list)
- Gemini is the only external API. There is no payment, maps, weather or email/SMS integration.
- The forecast is not a trained machine-learning model.
- The warehouse lives in the same MySQL server as the shop tables (a separate server would be better for a large shop).
- The warehouse is refreshed by pressing a button or running `npm run etl`, not automatically.
