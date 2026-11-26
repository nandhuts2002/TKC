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
import { log, requestLogger } from './utils/logger.js'

const configuredOrigins = String(process.env.CLIENT_URL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
const allowedOrigins = new Set([
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'http://localhost:3000',
  ...configuredOrigins
])

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true)
    return callback(new Error(`Origin ${origin} not allowed by CORS`))
  },
  credentials: true
}

const app = express()
app.use(requestLogger)
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors(corsOptions))
app.options('/{*path}', cors(corsOptions))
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
  const status = error.status || 500
  log.error('ERROR', `${_req.method} ${_req.originalUrl.split('?')[0]} → ${status}: ${error.message}`, status >= 500 ? `\n${error.stack}` : undefined)
  res.status(status).json({ message: error.message || 'Server error' })
})

export default app
