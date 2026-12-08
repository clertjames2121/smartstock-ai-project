import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { pool, checkDatabase } from './db.js'
import { requireAuth } from './middleware/auth.js'
import authRoutes from './routes/auth.js'
import supplierRoutes from './routes/suppliers.js'
import productRoutes from './routes/products.js'
import inventoryRoutes from './routes/inventory.js'
import salesRoutes from './routes/sales.js'
import dashboardRoutes from './routes/dashboard.js'
import reportRoutes from './routes/reports.js'
import settingsRoutes from './routes/settings.js'
import forecastRoutes from './routes/forecast.js'
import analyticsRoutes from './routes/analytics.js'

// ---- Step 1: make sure the .env file has the settings we need ----
// (DB_PASSWORD is not listed because XAMPP's root user often has an empty password.)
const required = ['PORT', 'DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET']
const missing = required.filter((name) => !process.env[name])
if (missing.length > 0) {
  console.error(`Missing settings in backend/.env: ${missing.join(', ')}`)
  console.error('Copy .env.example to .env and fill in the values.')
  process.exit(1)
}

// In production the secret must be a real one, not the example text from .env.example.
if (process.env.NODE_ENV === 'production' &&
    (process.env.JWT_SECRET.length < 32 || process.env.JWT_SECRET.startsWith('change-this'))) {
  console.error('JWT_SECRET is too weak for production. Use a random text of at least 32 characters.')
  process.exit(1)
}

const app = express()

// Behind a proxy (Render, Railway, nginx...) the real visitor address is in a header.
// Set TRUST_PROXY=1 (number of proxies in front) so the login limiter counts each visitor, not the proxy.
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY)
  app.set('trust proxy', Number.isInteger(hops) && hops > 0 ? hops : process.env.TRUST_PROXY === 'true')
}

// CORS decides which websites may call this API from a browser.
// CLIENT_ORIGIN can hold several addresses separated by commas.
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
// helmet adds safe security headers. The API is called from another address (the Vite app), so CORP is relaxed.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({ origin: allowedOrigins }))
app.use(express.json()) // read JSON sent in requests

// ---- Public routes (no login needed) ----
// Health check: also confirms that MySQL is reachable.
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ status: 'ok', database: 'connected' })
  } catch {
    res.status(503).json({ status: 'error', database: 'unreachable' })
  }
})
app.use('/api/auth', authRoutes)

// ---- Protected routes: each one needs a valid token (requireAuth) ----
app.use('/api/suppliers', requireAuth, supplierRoutes)
app.use('/api/products', requireAuth, productRoutes)
app.use('/api/inventory', requireAuth, inventoryRoutes)
app.use('/api/sales', requireAuth, salesRoutes)
app.use('/api/dashboard', requireAuth, dashboardRoutes)
app.use('/api/reports', requireAuth, reportRoutes)
app.use('/api/settings', requireAuth, settingsRoutes)
app.use('/api/forecast', requireAuth, forecastRoutes)
app.use('/api/analytics', requireAuth, analyticsRoutes)

// Any other /api address does not exist
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Route not found' })
})

// ---- Central error handler ----
app.use((err, req, res, next) => {
  if (!err.status) console.error(err)
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Server error' })
})

// Plain-language hints for the most common MySQL connection errors.
const dbHints = {
  ECONNREFUSED: 'MySQL is not running (start it in XAMPP), or DB_HOST / DB_PORT in .env is wrong.',
  ER_ACCESS_DENIED_ERROR: 'DB_USER or DB_PASSWORD in .env is wrong.',
  ER_BAD_DB_ERROR: 'The database in DB_NAME does not exist yet. Run schema.sql first.',
}

// ---- Step 2: check MySQL, then start listening ----
async function start() {
  try {
    const missingTables = await checkDatabase()
    if (missingTables.length > 0) {
      console.error(`Database "${process.env.DB_NAME}" is missing tables: ${missingTables.join(', ')}`)
      console.error('Run schema.sql in phpMyAdmin first. If the database already exists, run the newest file in backend/migrations/ instead (for the settings table: 003_add_settings.sql).')
      process.exit(1)
    }
  } catch (err) {
    console.error(`Cannot connect to MySQL (${err.code || err.message}).`)
    if (dbHints[err.code]) console.error(dbHints[err.code])
    process.exit(1)
  }

  const server = app.listen(process.env.PORT, () => {
    console.log(`MySQL connected (database: ${process.env.DB_NAME})`)
    console.log(`API running on port ${process.env.PORT}`)
  })

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') console.error(`Port ${process.env.PORT} is already in use. Close the other server or change PORT in .env.`)
    else console.error(err)
    process.exit(1)
  })
}

start()
