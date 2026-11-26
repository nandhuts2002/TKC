import mongoose from 'mongoose'

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  size: { type: String, default: '' },
  category: { type: String, default: '' },
  origin: { type: String, default: '' },
  image: { type: String, default: '' },
  description: { type: String, default: '' },
  stock: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true }
}, { timestamps: true })

export default mongoose.model('Product', productSchema)
