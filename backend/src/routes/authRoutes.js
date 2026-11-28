import { Router } from 'express'
import {
  login,
  logout,
  me,
  register,
  requestOtp,
  saveAddress,
  syncWishlist,
  toggleWishlist,
  verifyOtp
} from '../controllers/authController.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.post('/register', register)
router.post('/login', login)
router.post('/otp/request', requestOtp)
router.post('/otp/verify', verifyOtp)
router.post('/logout', logout)
router.get('/me', requireAuth, me)
router.put('/address', requireAuth, saveAddress)
router.post('/wishlist/toggle', requireAuth, toggleWishlist)
router.post('/wishlist/sync', requireAuth, syncWishlist)
export default router
