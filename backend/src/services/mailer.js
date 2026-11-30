import nodemailer from 'nodemailer'
import { log } from '../utils/logger.js'

// Gmail API (OAuth2) mailer — sends over HTTPS, no SMTP involved.
// nodemailer is used only to build the MIME message; delivery is via users.messages.send.
const mimeBuilder = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' })

export function isGmailConfigured() {
  return Boolean(
    process.env.GMAIL_CLIENT_ID &&
    process.env.GMAIL_CLIENT_SECRET &&
    process.env.GMAIL_REFRESH_TOKEN &&
    process.env.GMAIL_USER
  )
}

let cachedToken = { value: null, expiresAt: 0 }

async function getAccessToken() {
  if (cachedToken.value && Date.now() < cachedToken.expiresAt - 60_000) return cachedToken.value
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GMAIL_CLIENT_ID,
      client_secret: process.env.GMAIL_CLIENT_SECRET,
      refresh_token: process.env.GMAIL_REFRESH_TOKEN,
      grant_type: 'refresh_token'
    })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.access_token) {
    throw new Error(`Gmail token refresh failed: ${data.error_description || data.error || res.status}`)
  }
  cachedToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 }
  return cachedToken.value
}

async function gmailSend({ from, to, subject, text, html }) {
  const { message } = await mimeBuilder.sendMail({ from, to, subject, text, html })
  const raw = message.toString('base64url')
  const token = await getAccessToken()
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw })
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`Gmail API error: ${data.error?.message || res.status}`)
  return data
}

function getTransporter() {
  if (!isGmailConfigured()) return null
  return { sendMail: async (msg) => ({ messageId: (await gmailSend(msg)).id }) }
}

function fromAddress() {
  return process.env.GMAIL_FROM || `TKC Plantations <${process.env.GMAIL_USER}>`
}

export async function sendOtpEmail({ to, code, name = '', purpose = 'login' }) {
  const transporter = getTransporter()
  if (process.env.NODE_ENV !== 'production') log.otp('OTP', `${purpose} code for ${to}: ${code}`)
  const greeting = name ? `Hello ${name},` : 'Hello,'
  const actionLabel = purpose === 'register' ? 'verify your email and finish creating your account' : 'sign in to your TKC Plantations account'

  if (!transporter) {
    if (process.env.NODE_ENV === 'production') {
      const err = new Error('Email service is not configured yet. Please contact support.')
      err.status = 503
      throw err
    }
    log.warn('MAIL', `Gmail not configured — OTP for ${to} was NOT emailed (use the code above)`)
    return { delivered: false, preview: true }
  }

  const from = fromAddress()
  try {
  const info = await transporter.sendMail({
    from,
    to,
    subject: `${code} is your TKC Plantations verification code`,
    text: `${greeting}\n\nUse code ${code} to ${actionLabel}.\nThis code expires in 10 minutes.\n\nIf you did not request this code, you can ignore this email.\n\n— TKC Plantations, Vandiperiyar, Idukki`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;background:#fbf8f1;padding:32px 16px;color:#1a281c;">
        <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:18px;border:1px solid #e3ecdc;overflow:hidden;">
          <div style="background:#12301b;padding:24px 28px;color:#ffffff;">
            <p style="margin:0;font-size:11px;letter-spacing:0.24em;color:#d8b565;text-transform:uppercase;">TKC Plantations</p>
            <h1 style="margin:8px 0 0;font-size:22px;font-weight:500;">Email Verification Code</h1>
          </div>
          <div style="padding:28px;">
            <p style="margin:0 0 12px;font-size:15px;">${greeting}</p>
            <p style="margin:0 0 22px;font-size:15px;color:#566858;line-height:1.6;">
              Enter the 6-digit code below to ${actionLabel}.
            </p>
            <div style="background:#f4eee2;border:1px solid rgba(28,74,42,0.18);border-radius:14px;padding:18px;text-align:center;margin-bottom:22px;">
              <span style="font-size:32px;font-weight:700;letter-spacing:0.32em;color:#12301b;">${code}</span>
            </div>
            <p style="margin:0;font-size:13px;color:#566858;">This code expires in 10 minutes. Do not share it with anyone.</p>
          </div>
        </div>
      </div>
    `
  })
  log.ok('MAIL', `OTP email sent to ${to} (id ${info.messageId})`)
  } catch (err) {
    log.error('MAIL', `Failed to send OTP email to ${to}: ${err.message}`)
    throw err
  }

  return { delivered: true, preview: false }
}

export async function sendOrderConfirmationEmail({ to, name, order }) {
  const transporter = getTransporter()
  if (!transporter || !to) {
    log.warn('MAIL', `Order confirmation skipped (${!to ? 'no recipient' : 'Gmail not configured'})`)
    return
  }

  const from = fromAddress()
  const itemRows = (order.items || [])
    .map((it) => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;">${it.name} × ${it.quantity}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;">₹${Number(it.price * it.quantity).toLocaleString('en-IN')}</td></tr>`)
    .join('')

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject: `Order Confirmed — #${String(order._id).slice(-6).toUpperCase()} | TKC Plantations`,
      html: `
        <div style="font-family:Inter,Arial,sans-serif;background:#fbf8f1;padding:32px 16px;color:#1a281c;">
          <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;border:1px solid #e3ecdc;overflow:hidden;">
            <div style="background:#12301b;padding:24px 28px;color:#ffffff;">
              <p style="margin:0;font-size:11px;letter-spacing:0.24em;color:#d8b565;text-transform:uppercase;">TKC Plantations</p>
              <h1 style="margin:8px 0 0;font-size:22px;font-weight:500;">Thank you for your order, ${name}!</h1>
            </div>
            <div style="padding:28px;">
              <p style="margin:0 0 16px;color:#566858;">Order Reference: <strong>#${String(order._id).slice(-6).toUpperCase()}</strong></p>
              <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">${itemRows}</table>
              <p style="margin:8px 0;font-size:16px;"><strong>Total Paid: ₹${Number(order.total).toLocaleString('en-IN')}</strong></p>
              <p style="margin:18px 0 0;font-size:13px;color:#566858;">Shipping to: ${order.shipping?.name}, ${order.shipping?.address}, ${order.shipping?.city}, ${order.shipping?.state} - ${order.shipping?.pincode}</p>
            </div>
          </div>
        </div>
      `
    })
    log.ok('MAIL', `Order confirmation sent to ${to} (id ${info.messageId})`)
  } catch (err) {
    log.error('MAIL', `Failed to send order confirmation to ${to}: ${err.message}`)
  }
}
