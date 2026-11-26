import mongoose from 'mongoose'

const gallerySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  caption: { type: String, default: '' },
  image: { type: String, required: true },
  group: { type: String, enum: ['Machinery', 'Plantation'], default: 'Plantation' },
  active: { type: Boolean, default: true }
}, { timestamps: true })

export default mongoose.model('GalleryItem', gallerySchema)
