import 'dotenv/config'
import app from './app.js'
import { connectDb } from './config/db.js'
import { seedAdminAndProducts } from './seed/seedAdmin.js'

const port = Number(process.env.PORT) || 3001

await connectDb()
await seedAdminAndProducts()

app.listen(port, () => console.log(`TKC backend listening on http://localhost:${port}`))
