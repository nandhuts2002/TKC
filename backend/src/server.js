import 'dotenv/config'
import app from './app.js'
import { connectDb } from './config/db.js'
import { seedAdminAndProducts } from './seed/seedAdmin.js'
import { log } from './utils/logger.js'

process.on('unhandledRejection', (reason) => log.error('PROCESS', 'Unhandled promise rejection', reason))
process.on('uncaughtException', (err) => log.error('PROCESS', `Uncaught exception: ${err.message}`, `\n${err.stack}`))

const port = Number(process.env.PORT) || 3010

await connectDb()
await seedAdminAndProducts()

app.listen(port, () => {
  log.ok('SERVER', `TKC backend listening on http://localhost:${port}`)
  log.info('SERVER', `Gmail: ${process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN && process.env.GMAIL_USER ? `configured (${process.env.GMAIL_USER})` : 'NOT configured — OTPs will only print here'}`)
  log.info('SERVER', `Razorpay: ${process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET ? `configured (${process.env.RAZORPAY_KEY_ID})` : 'NOT configured'}`)
})
