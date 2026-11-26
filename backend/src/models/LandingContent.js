import mongoose from 'mongoose'

const landingSchema = new mongoose.Schema({
  section: { type: String, required: true, unique: true },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  body: { type: String, default: '' },
  image: { type: String, default: '' },
  ctaLabel: { type: String, default: '' },
  ctaUrl: { type: String, default: '' }
}, { timestamps: true })

export default mongoose.model('LandingContent', landingSchema)
