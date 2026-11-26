// Tiny dependency-free terminal logger: timestamp + coloured level + tag.
const COLORS = { INFO: '\x1b[36m', OK: '\x1b[32m', WARN: '\x1b[33m', ERROR: '\x1b[31m', OTP: '\x1b[35m' }
const RESET = '\x1b[0m'
const DIM = '\x1b[2m'

function stamp() {
  return new Date().toLocaleTimeString('en-IN', { hour12: false })
}

function write(level, tag, message, extra) {
  const color = COLORS[level] || ''
  const line = `${DIM}${stamp()}${RESET} ${color}${level.padEnd(5)}${RESET} [${tag}] ${message}`
  const out = level === 'ERROR' ? console.error : level === 'WARN' ? console.warn : console.log
  extra === undefined ? out(line) : out(line, extra)
}

export const log = {
  info: (tag, msg, extra) => write('INFO', tag, msg, extra),
  ok: (tag, msg, extra) => write('OK', tag, msg, extra),
  warn: (tag, msg, extra) => write('WARN', tag, msg, extra),
  error: (tag, msg, extra) => write('ERROR', tag, msg, extra),
  otp: (tag, msg) => write('OTP', tag, msg)
}

// Express middleware: one line per request with status and duration.
export function requestLogger(req, res, next) {
  const started = process.hrtime.bigint()
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'
    log[level]('HTTP', `${req.method} ${req.originalUrl.split('?')[0]} → ${res.statusCode} (${ms.toFixed(0)}ms)`)
  })
  next()
}
