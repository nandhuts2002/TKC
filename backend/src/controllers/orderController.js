import crypto from 'crypto'
import Razorpay from 'razorpay'
import { log } from '../utils/logger.js'
import Order, { ORDER_STATUSES } from '../models/Order.js'
import Product from '../models/Product.js'
import User from '../models/User.js'
import { sendOrderConfirmationEmail } from '../services/mailer.js'

const FREE_SHIPPING_THRESHOLD = 999
const STANDARD_SHIPPING_FEE = 60

function isRazorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)
}

function getRazorpayClient() {
  if (!isRazorpayConfigured()) {
    const err = new Error('Razorpay payment gateway is not configured yet')
    err.status = 503
    throw err
  }
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  })
}

function validateShipping(raw) {
  const shipping = {
    name: String(raw?.name || '').trim(),
    phone: String(raw?.phone || '').trim(),
    address: String(raw?.address || '').trim(),
    city: String(raw?.city || '').trim(),
    state: String(raw?.state || '').trim(),
    pincode: String(raw?.pincode || '').trim()
  }
  if (shipping.name.length < 2) return { error: 'Enter recipient full name' }
  if (!/^[+\d\s-]{8,16}$/.test(shipping.phone)) return { error: 'Enter a valid phone number' }
  if (shipping.address.length < 5) return { error: 'Enter full delivery address' }
  if (shipping.city.length < 2) return { error: 'Enter delivery city' }
  if (shipping.state.length < 2) return { error: 'Enter delivery state' }
  if (!/^\d{6}$/.test(shipping.pincode)) return { error: 'Enter a valid 6-digit PIN code' }
  return { shipping }
}

async function resolveAndPriceItems(rawItems) {
  const list = Array.isArray(rawItems) ? rawItems : []
  if (!list.length) {
    const err = new Error('Cart is empty')
    err.status = 400
    throw err
  }

  const normalized = []
  const merged = new Map()
  for (const item of list) {
    const productId = String(item?.product || item?.productId || item?._id || '').trim()
    const quantity = Math.floor(Number(item?.quantity || 0))
    if (!/^[a-f0-9]{24}$/i.test(productId) || quantity < 1) {
      const err = new Error('Invalid product or quantity in cart')
      err.status = 400
      throw err
    }
    merged.set(productId, (merged.get(productId) || 0) + quantity)
  }

  const productIds = Array.from(merged.keys())
  const products = await Product.find({ _id: { $in: productIds }, active: true })
  const byId = new Map(products.map((p) => [p._id.toString(), p]))

  for (const [productId, quantity] of merged.entries()) {
    const product = byId.get(productId)
    if (!product) {
      const err = new Error('One or more items in your cart are no longer available')
      err.status = 404
      throw err
    }
    if (product.stock < quantity) {
      const err = new Error(`Only ${product.stock} unit(s) left in stock for ${product.name}`)
      err.status = 409
      throw err
    }
    normalized.push({
      product: product._id,
      name: product.name,
      size: product.size || '',
      image: product.image || '',
      price: Number(product.price),
      quantity
    })
  }

  const subtotal = normalized.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE
  const total = subtotal + shippingFee

  return { items: normalized, subtotal, shippingFee, total }
}

async function reserveStock(items) {
  const decremented = []
  try {
    for (const item of items) {
      const updated = await Product.findOneAndUpdate(
        { _id: item.product, active: true, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { returnDocument: 'after' }
      )
      if (!updated) {
        const err = new Error(`Insufficient stock for ${item.name}`)
        err.status = 409
        throw err
      }
      decremented.push(item)
    }
  } catch (error) {
    await Promise.all(
      decremented.map((item) =>
        Product.findByIdAndUpdate(item.product, { $inc: { stock: item.quantity } })
      )
    )
    throw error
  }
}

export async function getPaymentConfig(_req, res) {
  res.json({
    razorpayEnabled: isRazorpayConfigured(),
    keyId: isRazorpayConfigured() ? process.env.RAZORPAY_KEY_ID : '',
    freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
    standardShippingFee: STANDARD_SHIPPING_FEE
  })
}

export async function createRazorpayOrder(req, res, next) {
  try {
    const { shipping, error: shippingError } = validateShipping(req.body.shipping)
    if (shippingError) return res.status(400).json({ message: shippingError })

    const priced = await resolveAndPriceItems(req.body.items)
    const rzp = getRazorpayClient()

    const rzpOrder = await rzp.orders.create({
      amount: Math.round(priced.total * 100),
      currency: 'INR',
      receipt: `tkc_${Date.now()}`,
      notes: {
        userId: String(req.auth.id),
        customerName: shipping.name,
        pincode: shipping.pincode
      }
    })

    log.ok('PAY', `Razorpay order ${rzpOrder.id} created — ₹${priced.total} for user ${req.auth.id}`)
    res.json({
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      subtotal: priced.subtotal,
      shippingFee: priced.shippingFee,
      total: priced.total
    })
  } catch (error) { next(error) }
}

export async function verifyRazorpayPayment(req, res, next) {
  try {
    const razorpayOrderId = String(req.body.razorpay_order_id || '').trim()
    const razorpayPaymentId = String(req.body.razorpay_payment_id || '').trim()
    const razorpaySignature = String(req.body.razorpay_signature || '').trim()

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({ message: 'Missing Razorpay payment verification details' })
    }
    if (!isRazorpayConfigured()) {
      return res.status(503).json({ message: 'Razorpay payment gateway is not configured yet' })
    }

    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex')

    const expectedBuf = Buffer.from(expectedSig, 'utf8')
    const actualBuf = Buffer.from(razorpaySignature, 'utf8')
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      log.error('PAY', `Signature mismatch for Razorpay order ${razorpayOrderId} (payment ${razorpayPaymentId})`)
      return res.status(400).json({ message: 'Payment signature verification failed' })
    }

    const existing = await Order.findOne({ 'payment.razorpayPaymentId': razorpayPaymentId })
    if (existing) return res.status(200).json(existing)

    const { shipping, error: shippingError } = validateShipping(req.body.shipping)
    if (shippingError) return res.status(400).json({ message: shippingError })

    const priced = await resolveAndPriceItems(req.body.items)
    await reserveStock(priced.items)

    const order = await Order.create({
      user: req.auth.id,
      items: priced.items,
      shipping,
      subtotal: priced.subtotal,
      shippingFee: priced.shippingFee,
      total: priced.total,
      payment: {
        method: 'razorpay',
        status: 'paid',
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature
      },
      status: 'confirmed'
    })

    log.ok('PAY', `Payment verified ${razorpayPaymentId} — order ${order._id} confirmed, ₹${order.total}`)
    const user = await User.findById(req.auth.id).select('email name')
    if (user?.email) {
      sendOrderConfirmationEmail({ to: user.email, name: user.name || shipping.name, order })
    }

    res.status(201).json(order)
  } catch (error) { next(error) }
}

export async function createOrder(req, res, next) {
  try {
    const { shipping, error: shippingError } = validateShipping(req.body.shipping)
    if (shippingError) return res.status(400).json({ message: shippingError })

    const priced = await resolveAndPriceItems(req.body.items)
    await reserveStock(priced.items)

    const order = await Order.create({
      user: req.auth.id,
      items: priced.items,
      shipping,
      subtotal: priced.subtotal,
      shippingFee: priced.shippingFee,
      total: priced.total,
      payment: {
        method: 'cod',
        status: 'pending'
      },
      status: 'pending'
    })

    log.ok('ORDER', `COD order ${order._id} placed — ₹${order.total}`)
    const user = await User.findById(req.auth.id).select('email name')
    if (user?.email) {
      sendOrderConfirmationEmail({ to: user.email, name: user.name || shipping.name, order })
    }

    res.status(201).json(order)
  } catch (error) { next(error) }
}

export async function myOrders(req, res, next) {
  try { res.json(await Order.find({ user: req.auth.id }).sort({ createdAt: -1 })) }
  catch (error) { next(error) }
}

export async function allOrders(_req, res, next) {
  try { res.json(await Order.find().populate('user', 'name email').sort({ createdAt: -1 })) }
  catch (error) { next(error) }
}

export async function updateStatus(req, res, next) {
  try {
    const status = String(req.body.status || '')
    if (!ORDER_STATUSES.includes(status)) return res.status(400).json({ message: 'Invalid order status' })
    const order = await Order.findById(req.params.id)
    if (!order) return res.status(404).json({ message: 'Order not found' })
    if (order.status !== status) {
      log.info('ORDER', `Order ${order._id} status ${order.status} → ${status}`)
      order.status = status
      order.statusHistory.push({ status, note: String(req.body.note || '').slice(0, 200) })
      // Cash on delivery is collected at the door, so delivery settles the payment.
      if (status === 'delivered' && order.payment.method === 'cod' && order.payment.status === 'pending') {
        order.payment.status = 'paid'
      }
      await order.save()
    }
    await order.populate('user', 'name email')
    res.json(order)
  } catch (error) { next(error) }
}
