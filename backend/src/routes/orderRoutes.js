import { Router } from 'express'
import { allOrders, createOrder, myOrders, updateStatus } from '../controllers/orderController.js'
import { requireAdmin, requireAuth } from '../middleware/auth.js'

const router = Router()
router.post('/', requireAuth, createOrder)
router.get('/mine', requireAuth, myOrders)
router.get('/admin/all', requireAdmin, allOrders)
router.patch('/admin/:id/status', requireAdmin, updateStatus)
export default router
