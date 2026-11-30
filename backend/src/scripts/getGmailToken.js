// One-time helper: obtains a Gmail refresh token.
// Usage: npm run gmail:token   (needs GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in .env)
import 'dotenv/config'
import http from 'node:http'

const { GMAIL_CLIENT_ID: id, GMAIL_CLIENT_SECRET: secret } = process.env
if (!id || !secret) {
  console.error('Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in backend/.env first.')
  process.exit(1)
}

const PORT = 5555
const redirect = `http://localhost:${PORT}/oauth2callback`
const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
  client_id: id,
  redirect_uri: redirect,
  response_type: 'code',
  scope: 'https://www.googleapis.com/auth/gmail.send',
  access_type: 'offline',
  prompt: 'consent'
})

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, redirect)
  if (url.pathname !== '/oauth2callback') { res.statusCode = 404; return res.end() }
  const code = url.searchParams.get('code')
  if (!code) { res.end('No code returned: ' + (url.searchParams.get('error') || 'unknown')); return }
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: 'authorization_code' })
  })
  const data = await r.json()
  if (!data.refresh_token) {
    res.end('Failed — see terminal.')
    console.error('No refresh token returned:', data)
  } else {
    res.end('Done! You can close this tab and return to the terminal.')
    console.log('\nAdd this to backend/.env:\n\nGMAIL_REFRESH_TOKEN="' + data.refresh_token + '"\n')
  }
  server.close()
})
server.listen(PORT, () => {
  console.log('Open this URL in your browser and sign in with the Gmail account that will SEND emails:\n\n' + authUrl + '\n')
})
