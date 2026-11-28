import GalleryItem from '../models/GalleryItem.js'
import LandingContent from '../models/LandingContent.js'

export async function listGallery(_req, res, next) {
  try { res.json(await GalleryItem.find({ active: true }).sort({ createdAt: -1 })) }
  catch (error) { next(error) }
}

export async function listAdminGallery(_req, res, next) {
  try { res.json(await GalleryItem.find().sort({ createdAt: -1 })) }
  catch (error) { next(error) }
}

export async function createGallery(req, res, next) {
  try { res.status(201).json(await GalleryItem.create(req.body)) }
  catch (error) { next(error) }
}

export async function updateGallery(req, res, next) {
  try {
    const item = await GalleryItem.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true })
    if (!item) return res.status(404).json({ message: 'Gallery item not found' })
    res.json(item)
  } catch (error) { next(error) }
}

export async function removeGallery(req, res, next) {
  try {
    const item = await GalleryItem.findByIdAndDelete(req.params.id)
    if (!item) return res.status(404).json({ message: 'Gallery item not found' })
    res.json({ ok: true })
  } catch (error) { next(error) }
}

export async function getLanding(_req, res, next) {
  try { res.json(await LandingContent.find()) }
  catch (error) { next(error) }
}

export async function upsertLanding(req, res, next) {
  try {
    const item = await LandingContent.findOneAndUpdate(
      { section: req.params.section },
      { $set: req.body, section: req.params.section },
      { returnDocument: 'after', upsert: true, runValidators: true }
    )
    res.json(item)
  } catch (error) { next(error) }
}
