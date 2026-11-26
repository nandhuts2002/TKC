import { Router } from 'express'
import { create, listAdmin, listPublic, remove, update } from '../controllers/productController.js'
import { requireAdmin } from '../middleware/auth.js'

const router = Router()
router.get('/', listPublic)
router.get('/admin/all', requireAdmin, listAdmin)
router.post('/', requireAdmin, create)
router.patch('/:id', requireAdmin, update)
router.delete('/:id', requireAdmin, remove)
export default router
