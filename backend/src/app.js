import path from 'path'
import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import authRoutes from './routes/authRoutes.js'
import productRoutes from './routes/productRoutes.js'
import contentRoutes from './routes/contentRoutes.js'
import orderRoutes from './routes/orderRoutes.js'

const app = express()
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:3000', credentials: true }))
app.use(express.json({ limit: '12mb' }))
app.use(cookieParser())
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }), authRoutes)
app.use('/api/products', productRoutes)
app.use('/api/content', contentRoutes)
app.use('/api/orders', orderRoutes)
app.use('/uploads', express.static(path.resolve('public/uploads')))

app.get('/api/health', (_req, res) => res.json({ ok: true }))
app.use((error, _req, res, _next) => {
  if (error?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Image must be smaller than 8 MB' })
  console.error(error)
  res.status(error.status || 500).json({ message: error.message || 'Server error' })
})

export default app
