import Order from '../models/Order.js'

export async function createOrder(req, res, next) {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : []
    if (!items.length) return res.status(400).json({ message: 'Cart is empty' })
    const total = items.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0)
    const order = await Order.create({
      user: req.auth.id,
      items,
      shipping: req.body.shipping,
      total
    })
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
    const order = await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true })
    if (!order) return res.status(404).json({ message: 'Order not found' })
    res.json(order)
  } catch (error) { next(error) }
}
