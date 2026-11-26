import jwt from 'jsonwebtoken'
import User from '../models/User.js'

export function requireAuth(req, res, next) {
  const token = req.cookies?.tkc_session
  if (!token) return res.status(401).json({ message: 'Please sign in' })
  try {
    req.auth = jwt.verify(token, process.env.JWT_SECRET)
    next()
  } catch {
    res.status(401).json({ message: 'Session expired. Please sign in again.' })
  }
}

export async function requireAdmin(req, res, next) {
  return requireAuth(req, res, async () => {
    const user = await User.findById(req.auth.id).select('role')
    if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin access required' })
    next()
  })
}
