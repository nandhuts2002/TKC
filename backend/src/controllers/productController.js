import Product from '../models/Product.js'

export async function listPublic(_req, res, next) {
  try { res.json(await Product.find({ active: true }).sort({ createdAt: -1 })) }
  catch (error) { next(error) }
}

export async function listAdmin(_req, res, next) {
  try { res.json(await Product.find().sort({ createdAt: -1 })) }
  catch (error) { next(error) }
}

export async function create(req, res, next) {
  try { res.status(201).json(await Product.create(req.body)) }
  catch (error) { next(error) }
}

export async function update(req, res, next) {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, req.body, { returnDocument: 'after', runValidators: true })
    if (!product) return res.status(404).json({ message: 'Product not found' })
    res.json(product)
  } catch (error) { next(error) }
}

export async function remove(req, res, next) {
  try {
    const product = await Product.findByIdAndDelete(req.params.id)
    if (!product) return res.status(404).json({ message: 'Product not found' })
    res.json({ ok: true })
  } catch (error) { next(error) }
}
