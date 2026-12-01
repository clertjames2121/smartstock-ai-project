import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { requireAuth } from './middleware/auth.js'
import authRoutes from './routes/auth.js'
import supplierRoutes from './routes/suppliers.js'
import productRoutes from './routes/products.js'
import inventoryRoutes from './routes/inventory.js'
import salesRoutes from './routes/sales.js'
import dashboardRoutes from './routes/dashboard.js'

const app = express()
app.use(cors({ origin: process.env.CLIENT_ORIGIN })) // allow the React app to call us
app.use(express.json())                              // read JSON sent in requests

// ---- Public routes (no login needed) ----
app.get('/api/health', (req, res) => res.json({ status: 'ok' }))
app.use('/api/auth', authRoutes)

// ---- Everything below this line requires a valid token ----
app.use('/api', requireAuth)
app.use('/api/suppliers', supplierRoutes)
app.use('/api/products', productRoutes)
app.use('/api/inventory', inventoryRoutes)
app.use('/api/sales', salesRoutes)
app.use('/api/dashboard', dashboardRoutes)

// ---- Central error handler ----
app.use((err, req, res, next) => {
  if (!err.status) console.error(err)
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Server error' })
})

app.listen(process.env.PORT, () => console.log(`API running on port ${process.env.PORT}`))