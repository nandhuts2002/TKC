# Gmail API (OAuth2) setup — replaces SMTP

Emails (OTP + order confirmations) are sent through the Gmail API over HTTPS. You need 4 values:
`GMAIL_USER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`.

## 1. Create a Google Cloud project
1. Go to https://console.cloud.google.com/ and sign in with the Gmail account that will send mail.
2. Project dropdown (top bar) → **New Project** → name it `TKC Plantations` → **Create**.

## 2. Enable the Gmail API
**APIs & Services → Library** → search **Gmail API** → **Enable**.

## 3. Configure the OAuth consent screen
**APIs & Services → OAuth consent screen** (or *Google Auth Platform → Branding*):
1. User type: **External** → Create.
2. App name `TKC Plantations`, support email + developer email = your Gmail.
3. Scopes: add `https://www.googleapis.com/auth/gmail.send`.
4. Test users: add your sending Gmail address.
5. **Important:** click **Publish app** (status → *In production*). If left in *Testing*, refresh tokens expire after 7 days and OTP emails will stop working.
   (For only the `gmail.send` scope, no Google verification is needed for your own account; you'll just see an "unverified app" warning once.)

## 4. Create the OAuth client (this gives Client ID + Secret)
**APIs & Services → Credentials → Create Credentials → OAuth client ID**
- Application type: **Web application**
- Authorized redirect URIs: `http://localhost:5555/oauth2callback`
- **Create** → copy **Client ID** and **Client secret**.

Put them in `backend/.env`:
```
GMAIL_USER="your-email@gmail.com"
GMAIL_CLIENT_ID="....apps.googleusercontent.com"
GMAIL_CLIENT_SECRET="GOCSPX-...."
GMAIL_FROM="TKC Plantations <your-email@gmail.com>"
```

## 5. Get the refresh token
```
cd backend
npm run gmail:token
```
Open the printed URL, sign in with the sending account, click **Advanced → Go to TKC Plantations (unsafe) → Allow**.
The terminal prints `GMAIL_REFRESH_TOKEN="1//..."` — paste it into `backend/.env`.

## 6. Test
Restart the backend (`npm run dev`) and request an OTP on the login page. Logs show `OTP email sent to ...`.

## Production notes
- Set the same 5 `GMAIL_*` variables in your hosting environment.
- Gmail can only send **from** `GMAIL_USER` (or aliases configured in that account); other From addresses are rewritten.
- Free Gmail limit: ~500 emails/day.
- Never commit `.env`. If the secret/token leaks, revoke at https://myaccount.google.com/permissions and regenerate.
