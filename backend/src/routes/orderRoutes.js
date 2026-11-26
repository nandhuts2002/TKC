import { Router } from 'express'
import {
  allOrders,
  createOrder,
  createRazorpayOrder,
  getPaymentConfig,
  myOrders,
  updateStatus,
  verifyRazorpayPayment
} from '../controllers/orderController.js'
import { requireAdmin, requireAuth } from '../middleware/auth.js'

const router = Router()
router.get('/config', getPaymentConfig)
router.post('/razorpay-order', requireAuth, createRazorpayOrder)
router.post('/verify-payment', requireAuth, verifyRazorpayPayment)
router.post('/', requireAuth, createOrder)
router.get('/mine', requireAuth, myOrders)
router.get('/admin/all', requireAdmin, allOrders)
router.patch('/admin/:id/status', requireAdmin, updateStatus)
export default router
