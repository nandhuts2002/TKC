import multer from 'multer'
import { v2 as cloudinary } from 'cloudinary'

// Cloudinary reads CLOUDINARY_URL (cloudinary://key:secret@cloud) automatically,
// or the three separate variables below.
if (process.env.CLOUDINARY_CLOUD_NAME) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  })
}

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) cb(null, true)
    else cb(new Error('Only JPG, PNG, WebP and GIF images are allowed'))
  }
})

// Express handler: uploads req.file to Cloudinary and responds with { url }.
export function sendToCloudinary(req, res, next) {
  if (!req.file) return res.status(400).json({ message: 'No image uploaded' })
  const stream = cloudinary.uploader.upload_stream(
    { folder: process.env.CLOUDINARY_FOLDER || 'tkc-plantations', resource_type: 'image' },
    (error, result) => {
      if (error) return next(error)
      res.status(201).json({ url: result.secure_url, publicId: result.public_id })
    }
  )
  stream.end(req.file.buffer)
}
