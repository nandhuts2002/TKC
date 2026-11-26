import bcrypt from 'bcryptjs'
import User from '../models/User.js'
import Product from '../models/Product.js'
import 'dotenv/config'
import { connectDb } from '../config/db.js'

export async function seedAdminAndProducts() {
  const email = String(process.env.ADMIN_EMAIL || 'admin@tkcplantations.com').toLowerCase()
  const password = String(process.env.ADMIN_PASSWORD || 'Admin@12345')
  const existing = await User.findOne({ email })
  if (!existing) {
    await User.create({ name: 'TKC Admin', email, passwordHash: await bcrypt.hash(password, 12), role: 'admin' })
    console.log(`Seeded admin: ${email}`)
  }
  if (await Product.countDocuments() === 0) {
    await Product.insertMany([
      { name: 'Premium Cardamom', price: 1950, size: '250 g', category: 'Cardamom', origin: 'Vandiperiyar, Kerala', image: '/images/product_cardamom.webp', description: 'Premium estate cardamom selected for aroma and quality.', stock: 50, active: true },
      { name: 'Natural Black Pepper', price: 480, size: '250 g', category: 'Black Pepper', origin: 'High Ranges, Idukki', image: '/images/product_pepper.webp', description: 'Natural black pepper cultivated in the high ranges of Idukki.', stock: 50, active: true },
      { name: 'Estate Coffee Beans', price: 420, size: '250 g', category: 'Coffee', origin: 'Single Estate Roast', image: '/images/product_coffee.webp', description: 'Estate coffee with a distinct Idukki plantation character.', stock: 50, active: true }
    ])
  }
}

if (process.argv[1]?.endsWith('/seedAdmin.js')) {
  await connectDb()
  await seedAdminAndProducts()
  process.exit(0)
}
