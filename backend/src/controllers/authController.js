import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'

function sessionCookie(res, user) {
  const token = jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' })
  res.cookie('tkc_session', token, {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000
  })
  return { id: user._id, name: user.name, email: user.email, role: user.role }
}

export async function register(req, res, next) {
  try {
    const name = String(req.body.name || '').trim()
    const email = String(req.body.email || '').trim().toLowerCase()
    const password = String(req.body.password || '')
    if (name.length < 2) return res.status(400).json({ message: 'Enter your name' })
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: 'Enter a valid email' })
    if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters' })
    if (await User.findOne({ email })) return res.status(409).json({ message: 'An account already exists for this email' })
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12), role: 'customer' })
    res.status(201).json({ user: sessionCookie(res, user) })
  } catch (error) { next(error) }
}

export async function login(req, res, next) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase()
    const password = String(req.body.password || '')
    const user = await User.findOne({ email })
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: 'Invalid email or password' })
    }
    res.json({ user: sessionCookie(res, user) })
  } catch (error) { next(error) }
}

export async function me(req, res) {
  const user = await User.findById(req.auth.id).select('name email role')
  if (!user) return res.status(401).json({ message: 'Session expired' })
  res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role } })
}

export function logout(_req, res) {
  res.clearCookie('tkc_session', { path: '/' })
  res.json({ ok: true })
}
