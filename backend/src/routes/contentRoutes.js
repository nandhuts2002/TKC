import { Router } from 'express'
import { createGallery, getLanding, listAdminGallery, listGallery, removeGallery, updateGallery, upsertLanding } from '../controllers/contentController.js'
import { requireAdmin } from '../middleware/auth.js'
import { sendToCloudinary, uploadImage } from '../middleware/upload.js'

const router = Router()
router.get('/gallery', listGallery)
router.get('/gallery/admin/all', requireAdmin, listAdminGallery)
router.post('/gallery', requireAdmin, createGallery)
router.patch('/gallery/:id', requireAdmin, updateGallery)
router.delete('/gallery/:id', requireAdmin, removeGallery)
router.post('/gallery/upload', requireAdmin, uploadImage.single('image'), sendToCloudinary)
router.post('/upload', requireAdmin, uploadImage.single('image'), sendToCloudinary)
router.get('/landing', getLanding)
router.put('/landing/:section', requireAdmin, upsertLanding)
export default router
