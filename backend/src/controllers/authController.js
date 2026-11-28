import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import OtpCode from '../models/OtpCode.js'
import { sendOtpEmail } from '../services/mailer.js'
import { log } from '../utils/logger.js'

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
  }
}

function sessionCookie(res, user) {
  const token = jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' })
  res.cookie('tkc_session', token, {
    ...cookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000
  })
  return serializeUser(user)
}

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: Boolean(user.emailVerified),
    address: user.address?.address ? user.address.toObject() : null,
    wishlist: (user.wishlist || []).map((id) => id.toString())
  }
}

function hashOtp(email, code) {
  return crypto.createHash('sha256').update(`${email}:${code}`).digest('hex')
}

async function createAndSendOtp({ email, name = '', purpose = 'login' }) {
  const code = String(crypto.randomInt(100000, 1000000))
  await OtpCode.deleteMany({ email })
  await OtpCode.create({
    email,
    codeHash: hashOtp(email, code),
    purpose,
    name,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000)
  })
  log.info('AUTH', `OTP generated for ${email} (${purpose}, valid 10 min)`)
  const delivery = await sendOtpEmail({ to: email, code, name, purpose })
  return {
    delivery: delivery.delivered ? 'email' : 'console',
    ...(delivery.preview ? { devOtp: code } : {})
  }
}

export async function requestOtp(req, res, next) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase()
    const name = String(req.body.name || '').trim()
    const purpose = req.body.purpose === 'register' ? 'register' : 'login'

    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: 'Enter a valid email address' })

    const existing = await User.findOne({ email }).select('_id name')
    const meta = await createAndSendOtp({
      email,
      name: name || existing?.name || '',
      purpose: existing ? 'login' : 'register'
    })

    res.json({
      ok: true,
      isNewUser: !existing,
      ...meta
    })
  } catch (error) { next(error) }
}

export async function verifyOtp(req, res, next) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase()
    const code = String(req.body.code || '').trim()
    const nameInput = String(req.body.name || '').trim()

    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: 'Enter a valid email address' })
    if (!/^\d{6}$/.test(code)) return res.status(400).json({ message: 'Enter the 6-digit verification code' })

    const record = await OtpCode.findOne({ email }).sort({ createdAt: -1 })
    if (!record || record.expiresAt.getTime() < Date.now()) {
      log.warn('AUTH', `OTP verify failed for ${email}: code expired or not found`)
      return res.status(400).json({ message: 'Verification code expired. Please request a new code.' })
    }
    if (record.attempts >= 5) {
      await OtpCode.deleteMany({ email })
      log.warn('AUTH', `OTP locked for ${email}: too many invalid attempts`)
      return res.status(429).json({ message: 'Too many invalid attempts. Please request a new code.' })
    }

    const expected = Buffer.from(record.codeHash, 'hex')
    const actual = Buffer.from(hashOtp(email, code), 'hex')
    const valid = expected.length === actual.length && crypto.timingSafeEqual(expected, actual)

    if (!valid) {
      record.attempts += 1
      await record.save()
      log.warn('AUTH', `OTP verify failed for ${email}: wrong code (attempt ${record.attempts}/5)`)
      return res.status(400).json({ message: 'Invalid verification code. Please check and try again.' })
    }

    await OtpCode.deleteMany({ email })

    let user = await User.findOne({ email })
    if (!user) {
      const resolvedName = nameInput || record.name || email.split('@')[0]
      if (resolvedName.length < 2) {
        return res.status(400).json({ message: 'Enter your full name to complete signup' })
      }
      const randomPassword = crypto.randomBytes(24).toString('hex')
      user = await User.create({
        name: resolvedName,
        email,
        passwordHash: await bcrypt.hash(randomPassword, 12),
        role: 'customer',
        emailVerified: true
      })
    } else if (!user.emailVerified) {
      user.emailVerified = true
      await user.save()
    }

    log.ok('AUTH', `OTP verified — ${user.email} signed in (${user.role})`)
    res.json({ user: sessionCookie(res, user) })
  } catch (error) { next(error) }
}

export async function register(req, res, next) {
  try {
    const name = String(req.body.name || '').trim()
    const email = String(req.body.email || '').trim().toLowerCase()
    const password = String(req.body.password || '')
    if (name.length < 2) return res.status(400).json({ message: 'Enter your name' })
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: 'Enter a valid email' })
    if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters' })

    let user = await User.findOne({ email })
    if (user && user.emailVerified) {
      log.warn('AUTH', `Register rejected: ${email} already has an account`)
      return res.status(409).json({ message: 'An account already exists for this email' })
    }

    const passwordHash = await bcrypt.hash(password, 12)
    if (user) {
      user.name = name
      user.passwordHash = passwordHash
      await user.save()
    } else {
      user = await User.create({ name, email, passwordHash, role: 'customer', emailVerified: false })
    }

    log.info('AUTH', `New registration: ${email}`)
    const meta = await createAndSendOtp({ email, name, purpose: 'register' })
    res.status(201).json({
      requiresOtp: true,
      email,
      ...meta
    })
  } catch (error) { next(error) }
}

export async function login(req, res, next) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase()
    const password = String(req.body.password || '')
    const user = await User.findOne({ email })
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      log.warn('AUTH', `Login failed for ${email}: invalid email or password`)
      return res.status(401).json({ message: 'Invalid email or password' })
    }

    if (user.role === 'customer' && !user.emailVerified) {
      const meta = await createAndSendOtp({ email, name: user.name, purpose: 'login' })
      return res.json({
        requiresOtp: true,
        email,
        ...meta
      })
    }

    log.ok('AUTH', `Login: ${user.email} (${user.role})`)
    res.json({ user: sessionCookie(res, user) })
  } catch (error) { next(error) }
}

export async function me(req, res) {
  const user = await User.findById(req.auth.id).select('name email role emailVerified wishlist address')
  if (!user) return res.status(401).json({ message: 'Session expired' })
  res.json({ user: serializeUser(user) })
}

// Saved delivery address, so checkout can be pre-filled next time.
export async function saveAddress(req, res, next) {
  try {
    const user = await User.findById(req.auth.id)
    if (!user) return res.status(401).json({ message: 'Session expired' })

    if (req.body?.clear) {
      user.address = undefined
      await user.save()
      return res.json({ address: null })
    }

    const raw = req.body?.address || {}
    const address = {
      name: String(raw.name || '').trim().slice(0, 100),
      phone: String(raw.phone || '').trim().slice(0, 20),
      address: String(raw.address || '').trim().slice(0, 300),
      city: String(raw.city || '').trim().slice(0, 80),
      state: String(raw.state || '').trim().slice(0, 80),
      pincode: String(raw.pincode || '').trim()
    }
    if (address.name.length < 2 || address.address.length < 5 || address.city.length < 2 || address.state.length < 2) {
      return res.status(400).json({ message: 'Please complete the address' })
    }
    if (!/^[+\d\s-]{8,16}$/.test(address.phone)) return res.status(400).json({ message: 'Enter a valid phone number' })
    if (!/^\d{6}$/.test(address.pincode)) return res.status(400).json({ message: 'Enter a valid 6-digit PIN code' })

    user.address = address
    await user.save()
    res.json({ address: user.address.toObject() })
  } catch (err) {
    next(err)
  }
}

export async function toggleWishlist(req, res, next) {
  try {
    const productId = String(req.body.productId || '').trim()
    if (!productId) return res.status(400).json({ message: 'Product ID is required' })

    const user = await User.findById(req.auth.id)
    if (!user) return res.status(401).json({ message: 'Session expired' })

    const exists = user.wishlist.some((id) => id.toString() === productId)
    if (exists) {
      user.wishlist = user.wishlist.filter((id) => id.toString() !== productId)
    } else {
      user.wishlist.push(productId)
    }
    await user.save()
    res.json({ wishlist: user.wishlist.map((id) => id.toString()) })
  } catch (error) { next(error) }
}

export async function syncWishlist(req, res, next) {
  try {
    const ids = Array.isArray(req.body.productIds) ? req.body.productIds.map(String) : []
    const user = await User.findById(req.auth.id)
    if (!user) return res.status(401).json({ message: 'Session expired' })

    const set = new Set(user.wishlist.map((id) => id.toString()))
    for (const id of ids) {
      if (/^[a-f0-9]{24}$/i.test(id)) set.add(id)
    }
    user.wishlist = Array.from(set)
    await user.save()
    res.json({ wishlist: user.wishlist.map((id) => id.toString()) })
  } catch (error) { next(error) }
}

export function logout(_req, res) {
  log.info('AUTH', 'User signed out')
  res.clearCookie('tkc_session', cookieOptions())
  res.json({ ok: true })
}
