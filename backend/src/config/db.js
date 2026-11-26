import dns from 'node:dns'
import mongoose from 'mongoose'
import { log } from '../utils/logger.js'

export async function connectDb() {
  mongoose.set('strictQuery', true)
  // Some routers/ISPs break SRV lookups (querySrv EBADRESP) needed by mongodb+srv://.
  // Override with public resolvers via DNS_SERVERS (comma-separated), or set it empty to disable.
  const servers = (process.env.DNS_SERVERS ?? '8.8.8.8,1.1.1.1').split(',').map((s) => s.trim()).filter(Boolean)
  if (servers.length) dns.setServers(servers)
  await mongoose.connect(process.env.MONGODB_URI)
  log.ok('DB', 'MongoDB connected')
  mongoose.connection.on('disconnected', () => log.warn('DB', 'MongoDB disconnected'))
  mongoose.connection.on('error', (e) => log.error('DB', e.message))
}
