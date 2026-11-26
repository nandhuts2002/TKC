<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const { base } = useApi()
const { fetchMe } = useStore()

const mode = ref<'login' | 'register'>('login')
const step = ref<'credentials' | 'verify'>('credentials')

const name = ref('')
const email = ref('')
const password = ref('')
const otpDigits = ref<string[]>(['', '', '', '', '', ''])
const otpInputs = ref<(HTMLInputElement | null)[]>([])
const devOtpPreview = ref('')
const resendTimer = ref(0)
const info = ref('')
const error = ref('')
const busy = ref(false)
const showPw = ref(false)
const heroImg = computed(() => `url('${asset('/images/hero_plantation.webp')}')`)
let countdownHandle: any = null

onBeforeUnmount(() => {
  if (countdownHandle) clearInterval(countdownHandle)
})

function startCountdown() {
  resendTimer.value = 30
  if (countdownHandle) clearInterval(countdownHandle)
  countdownHandle = setInterval(() => {
    if (resendTimer.value <= 1) {
      resendTimer.value = 0
      clearInterval(countdownHandle)
    } else {
      resendTimer.value -= 1
    }
  }, 1000)
}

function resetOtpFlow() {
  step.value = 'credentials'
  otpDigits.value = ['', '', '', '', '', '']
  devOtpPreview.value = ''
  info.value = ''
  error.value = ''
}

function switchMode(next: 'login' | 'register') {
  mode.value = next
  resetOtpFlow()
}

async function completeAuth(user: any) {
  await fetchMe(true)
  if (user?.role === 'admin') {
    await router.push('/admin')
    return
  }
  const target = String(route.query.redirect || '/shop')
  await router.push(target.startsWith('/') ? target : '/shop')
}

async function submitCredentials() {
  busy.value = true
  error.value = ''
  info.value = ''
  try {
    const endpoint = mode.value === 'register' ? 'register' : 'login'
    const payload = mode.value === 'register'
      ? { name: name.value, email: email.value, password: password.value }
      : { email: email.value, password: password.value }

    const response = await fetch(`${base}/auth/${endpoint}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message || 'Unable to continue')

    if (data.requiresOtp) {
      devOtpPreview.value = data.devOtp || ''
      step.value = 'verify'
      info.value = data.delivery === 'email'
        ? `We sent a 6-digit verification code to ${email.value}.`
        : `Enter the 6-digit verification code for ${email.value}.`
      startCountdown()
      nextTick(() => otpInputs.value[0]?.focus())
      return
    }

    await completeAuth(data.user)
  } catch (e: any) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

async function resendOtp() {
  busy.value = true
  error.value = ''
  try {
    const response = await fetch(`${base}/auth/otp/request`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.value,
        name: name.value,
        purpose: mode.value === 'register' ? 'register' : 'login'
      })
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message || 'Unable to resend code')
    devOtpPreview.value = data.devOtp || ''
    info.value = data.delivery === 'email'
      ? `A fresh 6-digit verification code was sent to ${email.value}.`
      : `Fresh verification code generated for ${email.value}.`
    startCountdown()
  } catch (e: any) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

async function verifyOtpCode() {
  const code = otpDigits.value.join('')
  if (code.length !== 6) {
    error.value = 'Enter all 6 digits of the verification code'
    return
  }
  busy.value = true
  error.value = ''
  try {
    const response = await fetch(`${base}/auth/otp/verify`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.value,
        code,
        name: name.value
      })
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message || 'Invalid verification code')
    await completeAuth(data.user)
  } catch (e: any) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}

function onOtpInput(index: number, event: Event) {
  const input = event.target as HTMLInputElement
  const digit = input.value.replace(/\D/g, '').slice(-1)
  otpDigits.value[index] = digit
  if (digit && index < 5) {
    otpInputs.value[index + 1]?.focus()
  }
}

function onOtpKeydown(index: number, event: KeyboardEvent) {
  if (event.key === 'Backspace' && !otpDigits.value[index] && index > 0) {
    otpInputs.value[index - 1]?.focus()
  }
}

function onOtpPaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData('text') || ''
  const digits = text.replace(/\D/g, '').slice(0, 6).split('')
  if (!digits.length) return
  event.preventDefault()
  digits.forEach((d, idx) => {
    otpDigits.value[idx] = d
  })
  const focusIdx = Math.min(digits.length, 5)
  nextTick(() => otpInputs.value[focusIdx]?.focus())
}
</script>

<template>
  <main class="auth">
    <!-- Brand panel -->
    <aside class="brand" :style="{ backgroundImage: `linear-gradient(180deg, rgba(8, 26, 15, 0.55) 0%, rgba(8, 26, 15, 0.9) 100%), ${heroImg}` }">
      <NuxtLink to="/" class="brand-home" aria-label="TKC Plantations home">
        <Logo light :height="64" />
        <span><strong>TKC</strong><em>PLANTATIONS</em></span>
      </NuxtLink>

      <div class="brand-main">
        <p class="eyebrow">Vandiperiyar · Idukki · Est. 1976</p>
        <h1>Spices &amp; coffee,<br />straight from our estate.</h1>
        <p class="lede">Create an account to order, track deliveries and keep a wishlist of your favourite estate grades.</p>

        <ul class="points">
          <li><Icon name="shield" :size="20" /><span>Secure checkout with Razorpay</span></li>
          <li><Icon name="award" :size="20" /><span>Sortex-cleaned, hand-graded produce</span></li>
          <li><Icon name="truck" :size="20" /><span>Dispatched directly from the plantation</span></li>
        </ul>
      </div>

      <p class="brand-foot">Grown at 3,400 ft, bordering the Periyar Tiger Reserve.</p>
    </aside>

    <!-- Form panel -->
    <section class="panel">
      <header class="panel-top">
        <NuxtLink to="/" class="link-back"><Icon name="arrow" :size="15" class="flip" /> Home</NuxtLink>
        <NuxtLink to="/shop" class="link-back">Continue as guest <Icon name="arrow" :size="15" /></NuxtLink>
      </header>

      <div class="panel-body">
        <NuxtLink to="/" class="mobile-logo" aria-label="TKC Plantations home"><Logo :height="64" /></NuxtLink>

        <!-- Step 1 -->
        <template v-if="step === 'credentials'">
          <div class="seg" role="tablist">
            <button type="button" role="tab" :aria-selected="mode === 'login'" :class="{ on: mode === 'login' }" @click="switchMode('login')">Sign in</button>
            <button type="button" role="tab" :aria-selected="mode === 'register'" :class="{ on: mode === 'register' }" @click="switchMode('register')">Create account</button>
          </div>

          <h2>{{ mode === 'login' ? 'Welcome back' : 'Join TKC Plantations' }}</h2>
          <p class="sub">
            {{ mode === 'login' ? 'Sign in to view your orders and check out faster.' : 'It takes a minute. We’ll email you a code to verify your address.' }}
          </p>

          <form @submit.prevent="submitCredentials">
            <label v-if="mode === 'register'">
              <span>Full name</span>
              <input v-model="name" autocomplete="name" placeholder="Your full name" required minlength="2" />
            </label>
            <label>
              <span>Email address</span>
              <input v-model="email" type="email" autocomplete="email" placeholder="you@example.com" required />
            </label>
            <label>
              <span>Password</span>
              <div class="pw">
                <input
                  v-model="password"
                  :type="showPw ? 'text' : 'password'"
                  :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                  :placeholder="mode === 'login' ? 'Your password' : 'At least 8 characters'"
                  required
                  minlength="8"
                />
                <button type="button" class="pw-toggle" :aria-label="showPw ? 'Hide password' : 'Show password'" @click="showPw = !showPw">
                  {{ showPw ? 'Hide' : 'Show' }}
                </button>
              </div>
            </label>

            <p v-if="error" class="alert" role="alert">{{ error }}</p>

            <button class="submit" :disabled="busy">
              {{ busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Continue' }}
              <Icon v-if="!busy" name="arrow" :size="17" />
            </button>
          </form>

          <p class="swap">
            <template v-if="mode === 'login'">New here? <button type="button" @click="switchMode('register')">Create an account</button></template>
            <template v-else>Already registered? <button type="button" @click="switchMode('login')">Sign in</button></template>
          </p>
        </template>

        <!-- Step 2 -->
        <template v-else>
          <button type="button" class="back-step" @click="resetOtpFlow"><Icon name="arrow" :size="15" class="flip" /> Use a different email</button>

          <div class="mail-ic"><Icon name="mail" :size="26" /></div>
          <h2>Check your inbox</h2>
          <p class="sub">{{ info }}</p>

          <div v-if="devOtpPreview" class="dev-preview">
            <span>Dev preview code</span>
            <strong>{{ devOtpPreview }}</strong>
          </div>

          <form @submit.prevent="verifyOtpCode">
            <div class="otp" @paste="onOtpPaste">
              <input
                v-for="(_, idx) in otpDigits"
                :key="idx"
                :ref="(el) => { otpInputs[idx] = el as HTMLInputElement | null }"
                v-model="otpDigits[idx]"
                type="text"
                inputmode="numeric"
                maxlength="1"
                autocomplete="one-time-code"
                :aria-label="`Digit ${idx + 1}`"
                @input="onOtpInput(idx, $event)"
                @keydown="onOtpKeydown(idx, $event)"
              />
            </div>

            <p v-if="error" class="alert" role="alert">{{ error }}</p>

            <button class="submit" :disabled="busy">
              {{ busy ? 'Verifying…' : 'Verify & continue' }}
              <Icon v-if="!busy" name="arrow" :size="17" />
            </button>

            <p class="swap">
              <span v-if="resendTimer > 0">Resend code in {{ resendTimer }}s</span>
              <template v-else>Didn’t get it? <button type="button" :disabled="busy" @click="resendOtp">Resend code</button></template>
            </p>
          </form>
        </template>
      </div>

      <p class="legal">Secure sign-in · Your details are never shared.</p>
    </section>
  </main>
</template>

<style scoped>
.auth { min-height: 100vh; display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); background: var(--cream); }

/* Brand panel */
.brand { position: relative; display: flex; flex-direction: column; justify-content: space-between; gap: 40px; padding: 36px 56px 40px; color: #fff; background-size: cover; background-position: center; }
.brand-home { display: inline-flex; align-items: center; gap: 12px; align-self: flex-start; }
.brand-home span { display: grid; line-height: 1.1; }
.brand-home strong { font-family: var(--serif); font-size: 1.5rem; letter-spacing: 0.04em; color: #fff; }
.brand-home em { font-style: normal; font-family: var(--serif); font-size: 0.7rem; letter-spacing: 0.24em; color: var(--gold-soft); }
.brand-main { max-width: 520px; }
.brand .eyebrow { color: var(--gold-soft); margin-bottom: 16px; letter-spacing: 0.24em; }
.brand h1 { color: #fff; font-size: clamp(2.2rem, 3.6vw, 3.2rem); line-height: 1.1; margin-bottom: 18px; }
.lede { color: rgba(255, 255, 255, 0.82); font-size: 1.02rem; line-height: 1.65; margin-bottom: 32px; }
.points { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
.points li { display: flex; align-items: center; gap: 14px; font-size: 0.95rem; color: rgba(255, 255, 255, 0.92); }
.points svg { color: var(--gold-soft); flex: none; }
.brand-foot { font-size: 0.82rem; color: rgba(255, 255, 255, 0.6); }

/* Form panel */
.panel { display: flex; flex-direction: column; padding: 28px 40px 24px; min-height: 100vh; }
.panel-top { display: flex; justify-content: space-between; align-items: center; }
.link-back { display: inline-flex; align-items: center; gap: 6px; font-size: 0.86rem; font-weight: 600; color: var(--muted); transition: color 0.15s; }
.link-back:hover { color: var(--green-900); }
.flip { transform: rotate(180deg); }
.panel-body { width: min(420px, 100%); margin: auto; padding: 24px 0; }
.mobile-logo { display: none; margin-bottom: 20px; }

.seg { display: grid; grid-template-columns: 1fr 1fr; padding: 4px; margin-bottom: 30px; background: #efe9da; border-radius: 12px; }
.seg button { padding: 10px; border-radius: 9px; font-size: 0.9rem; font-weight: 600; color: var(--muted); transition: 0.2s; }
.seg button.on { background: #fff; color: var(--green-900); box-shadow: 0 2px 8px rgba(18, 48, 27, 0.12); }

h2 { font-size: 2rem; margin-bottom: 8px; }
.sub { color: var(--muted); font-size: 0.95rem; line-height: 1.55; margin-bottom: 26px; }

form { display: grid; gap: 18px; }
label { display: grid; gap: 7px; }
label > span { font-size: 0.84rem; font-weight: 600; color: var(--green-900); }
input { width: 100%; height: 50px; padding: 0 16px; border: 1px solid #ddd5c1; border-radius: 10px; background: #fff; font: inherit; font-size: 0.95rem; color: var(--ink); transition: border-color 0.15s, box-shadow 0.15s; }
input::placeholder { color: #a3a99f; }
input:focus { outline: none; border-color: var(--green-700); box-shadow: 0 0 0 4px rgba(36, 91, 52, 0.12); }
.pw { position: relative; }
.pw input { padding-right: 70px; }
.pw-toggle { position: absolute; right: 6px; top: 6px; bottom: 6px; padding: 0 12px; border-radius: 7px; font-size: 0.8rem; font-weight: 700; color: var(--green-800); }
.pw-toggle:hover { background: #f1f5ee; }

.submit { display: inline-flex; align-items: center; justify-content: center; gap: 10px; height: 52px; margin-top: 4px; border-radius: 10px; background: var(--green-800); color: #fff; font-size: 0.98rem; font-weight: 700; transition: background 0.15s, transform 0.15s; }
.submit:hover:not(:disabled) { background: var(--green-700); transform: translateY(-1px); }
.submit:disabled { opacity: 0.6; cursor: not-allowed; }

.swap { margin-top: 22px; text-align: center; font-size: 0.9rem; color: var(--muted); }
form .swap { margin-top: 4px; }
.swap button { margin-left: 4px; font-weight: 700; color: var(--green-800); text-decoration: underline; text-underline-offset: 3px; }
.swap button:disabled { opacity: 0.5; }

.alert { padding: 11px 14px; border-radius: 10px; background: #fbeceb; border: 1px solid #efc9c5; color: #8f261d; font-size: 0.88rem; }

.back-step { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 26px; font-size: 0.86rem; font-weight: 600; color: var(--muted); }
.back-step:hover { color: var(--green-900); }
.mail-ic { display: grid; place-items: center; width: 56px; height: 56px; margin-bottom: 18px; border-radius: 14px; background: #e6efe0; color: var(--green-800); }
.dev-preview { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; padding: 10px 14px; border: 1px dashed #c7932b; border-radius: 10px; background: #fff7df; color: #5b4005; font-size: 0.84rem; }
.dev-preview strong { font-size: 1.05rem; letter-spacing: 0.2em; }
.otp { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; }
.otp input { height: 58px; padding: 0; text-align: center; font-size: 1.4rem; font-weight: 700; color: var(--green-900); }

.legal { text-align: center; font-size: 0.78rem; color: #8b9488; }

@media (max-width: 960px) {
  .auth { grid-template-columns: 1fr; }
  .brand { display: none; }
  .panel { padding: 22px 22px 20px; min-height: 100vh; }
  .mobile-logo { display: block; }
  h2 { font-size: 1.75rem; }
}
</style>
