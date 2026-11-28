<script setup lang="ts">
import type { CartItem } from '~/composables/useStore'

declare global {
  interface Window {
    Razorpay?: any
  }
}

const route = useRoute()
const router = useRouter()
const { base } = useApi()
const {
  user,
  cart,
  resolveImage,
  initStore,
  fetchMe,
  clearCart,
  getBuyNowItems,
  clearBuyNow
} = useStore()

const isBuyNow = computed(() => route.query.mode === 'buynow')
const items = ref<CartItem[]>([])
const paymentMethod = ref<'razorpay' | 'cod'>('razorpay')
const paymentConfig = ref({ razorpayEnabled: false, freeShippingThreshold: 999, standardShippingFee: 60 })
const busy = ref(false)
const ready = ref(false)
const error = ref('')

const saveAddress = ref(true)
const hasSavedAddress = ref(false)

const shipping = ref({
  name: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  pincode: ''
})

function loadRazorpaySdk(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (window.Razorpay) return Promise.resolve(true)
  return new Promise((resolve) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.head.appendChild(script)
  })
}

onMounted(async () => {
  await initStore()
  const me = await fetchMe(true)
  if (!me) {
    await router.replace(`/login?redirect=${encodeURIComponent(route.fullPath)}`)
    return
  }

  shipping.value.name = me.name || ''
  if (me.address?.address) {
    shipping.value = { ...shipping.value, ...me.address }
    hasSavedAddress.value = true
  }
  items.value = isBuyNow.value ? getBuyNowItems() : [...cart.value]

  try {
    const res = await fetch(`${base}/orders/config`, { credentials: 'include' })
    if (res.ok) {
      paymentConfig.value = await res.json()
      if (!paymentConfig.value.razorpayEnabled) {
        paymentMethod.value = 'cod'
      }
    }
  } catch {}

  ready.value = true
})

const subtotal = computed(() => items.value.reduce((sum, item) => sum + item.price * item.quantity, 0))
const shippingFee = computed(() => (subtotal.value === 0 || subtotal.value >= paymentConfig.value.freeShippingThreshold ? 0 : paymentConfig.value.standardShippingFee))
const total = computed(() => subtotal.value + shippingFee.value)

function finishOrder(orderId: string) {
  if (isBuyNow.value) clearBuyNow()
  else clearCart()
  router.push(`/orders-confirmed?orderId=${encodeURIComponent(orderId)}`)
}

async function persistAddress() {
  if (!saveAddress.value) return
  try {
    const res = await fetch(`${base}/auth/address`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: shipping.value })
    })
    if (res.ok) {
      const data = await res.json()
      hasSavedAddress.value = true
      if (user.value) user.value.address = data.address
    }
  } catch {}
}

async function clearSavedAddress() {
  try {
    await fetch(`${base}/auth/address`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clear: true })
    })
  } catch {}
  hasSavedAddress.value = false
  if (user.value) user.value.address = null
  shipping.value = { name: user.value?.name || '', phone: '', address: '', city: '', state: '', pincode: '' }
}

async function placeOrder() {
  if (!items.value.length) return
  busy.value = true
  error.value = ''
  await persistAddress()

  try {
    if (paymentMethod.value === 'cod') {
      const response = await fetch(`${base}/orders`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: items.value, shipping: shipping.value })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Unable to place order')
      finishOrder(data._id)
      return
    }

    // Razorpay flow
    const sdkLoaded = await loadRazorpaySdk()
    if (!sdkLoaded || !window.Razorpay) {
      throw new Error('Unable to load Razorpay Checkout. Check your internet connection or use Cash on Delivery.')
    }

    const rzpRes = await fetch(`${base}/orders/razorpay-order`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: items.value, shipping: shipping.value })
    })
    const rzpData = await rzpRes.json()
    if (!rzpRes.ok) throw new Error(rzpData.message || 'Could not initialize Razorpay payment')

    const options = {
      key: rzpData.keyId,
      amount: rzpData.amount,
      currency: rzpData.currency || 'INR',
      name: 'TKC Plantations',
      description: `Estate Order (${items.value.length} item${items.value.length > 1 ? 's' : ''})`,
      order_id: rzpData.razorpayOrderId,
      prefill: {
        name: shipping.value.name,
        email: user.value?.email || '',
        contact: shipping.value.phone
      },
      theme: { color: '#1c4a2a' },
      modal: {
        ondismiss: () => {
          busy.value = false
        }
      },
      handler: async (paymentResponse: any) => {
        try {
          const verifyRes = await fetch(`${base}/orders/verify-payment`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...paymentResponse,
              items: items.value,
              shipping: shipping.value
            })
          })
          const verifyData = await verifyRes.json()
          if (!verifyRes.ok) throw new Error(verifyData.message || 'Payment verification failed')
          finishOrder(verifyData._id)
        } catch (err: any) {
          error.value = err.message
          busy.value = false
        }
      }
    }

    const rzp = new window.Razorpay(options)
    rzp.on('payment.failed', (resp: any) => {
      error.value = resp?.error?.description || 'Payment failed. Please try again.'
      busy.value = false
    })
    rzp.open()
  } catch (e: any) {
    error.value = e.message
    busy.value = false
  }
}

const fmt = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN')
</script>

<template>
  <main v-if="ready" class="checkout-page">
    <header class="checkout-top container">
      <NuxtLink to="/shop" class="back">← Back to Store</NuxtLink>
      <div class="user-chip" v-if="user">
        <Icon name="shield" :size="16" />
        <span>Signed in as <strong>{{ user.email }}</strong></span>
      </div>
    </header>

    <div class="container layout">
      <section class="card">
        <p class="eyebrow">SECURE ESTATE CHECKOUT</p>
        <h1>Delivery &amp; Payment</h1>

        <div v-if="!items.length" class="empty-cart">
          <p>No items selected for checkout.</p>
          <NuxtLink to="/shop" class="btn-go">Browse TKC Store</NuxtLink>
        </div>

        <form v-else @submit.prevent="placeOrder">
          <div v-if="hasSavedAddress" class="wide saved-note">
            <span>Using your saved delivery address</span>
            <button type="button" @click="clearSavedAddress">Remove saved address</button>
          </div>
          <label>Full name<input v-model="shipping.name" required /></label>
          <label>Phone number<input v-model="shipping.phone" type="tel" placeholder="10-digit mobile number" required /></label>
          <label class="wide">Delivery address<textarea v-model="shipping.address" placeholder="House / Flat, Street, Landmark" required /></label>
          <label>City<input v-model="shipping.city" required /></label>
          <label>State<input v-model="shipping.state" required /></label>
          <label>PIN code<input v-model="shipping.pincode" pattern="[0-9]{6}" placeholder="6-digit PIN" required /></label>

          <label class="wide save-addr">
            <input v-model="saveAddress" type="checkbox" />
            <span>Save this address for next time</span>
          </label>

          <div class="wide payment-box">
            <span class="pay-title">Choose Payment Method</span>
            <div class="pay-options">
              <label class="pay-opt" :class="{ active: paymentMethod === 'razorpay', disabled: !paymentConfig.razorpayEnabled }">
                <input
                  v-model="paymentMethod"
                  type="radio"
                  value="razorpay"
                  :disabled="!paymentConfig.razorpayEnabled"
                />
                <div>
                  <strong>Razorpay (UPI, Cards, NetBanking)</strong>
                  <small v-if="paymentConfig.razorpayEnabled">Instant verified checkout</small>
                  <small v-else>Add RAZORPAY_KEY_ID &amp; RAZORPAY_KEY_SECRET in backend .env to enable</small>
                </div>
              </label>

              <label class="pay-opt" :class="{ active: paymentMethod === 'cod' }">
                <input v-model="paymentMethod" type="radio" value="cod" />
                <div>
                  <strong>Cash on Delivery / Estate Direct</strong>
                  <small>Pay on delivery confirmation</small>
                </div>
              </label>
            </div>
          </div>

          <p v-if="error" class="error" role="alert">{{ error }}</p>

          <button class="place" :disabled="busy || !items.length">
            {{
              busy
                ? 'Processing…'
                : paymentMethod === 'razorpay'
                  ? `Pay ${fmt(total)} with Razorpay`
                  : `Confirm Order (${fmt(total)})`
            }}
          </button>
        </form>
      </section>

      <aside class="summary">
        <h2>{{ isBuyNow ? 'Buy Now Summary' : 'Order Summary' }}</h2>
        <div class="sum-items">
          <div v-for="item in items" :key="item.product" class="sum-item">
            <img :src="resolveImage(item.image)" :alt="item.name" />
            <div>
              <strong>{{ item.name }}</strong>
              <small>{{ item.size }} × {{ item.quantity }}</small>
            </div>
            <b>{{ fmt(item.price * item.quantity) }}</b>
          </div>
        </div>
        <div class="sum-totals">
          <p><span>Subtotal</span><span>{{ fmt(subtotal) }}</span></p>
          <p><span>Delivery</span><span>{{ shippingFee === 0 ? 'FREE' : fmt(shippingFee) }}</span></p>
          <p class="grand"><span>Total</span><strong>{{ fmt(total) }}</strong></p>
        </div>
      </aside>
    </div>
  </main>
</template>

<style scoped>
.checkout-page { min-height: 100vh; background: var(--cream); padding: 28px 0 80px; }
.checkout-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 12px; }
.back { font-weight: 600; color: var(--green-900); }
.user-chip { display: inline-flex; align-items: center; gap: 8px; background: #fff; border: 1px solid rgba(28, 74, 42, 0.14); border-radius: 999px; padding: 7px 14px; font-size: 0.82rem; color: var(--muted); }
.user-chip svg { color: var(--green-800); }

.layout { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 28px; align-items: start; }
.card, .summary { background: #fff; border-radius: 20px; padding: 28px; border: 1px solid rgba(28, 74, 42, 0.1); box-shadow: 0 14px 36px -20px rgba(18, 48, 27, 0.25); }
.card .eyebrow { margin-bottom: 6px; }
.card h1 { font-size: 1.9rem; margin-bottom: 22px; }

.empty-cart { text-align: center; padding: 30px 10px; }
.btn-go { display: inline-block; margin-top: 14px; background: var(--green-800); color: #fff; padding: 10px 20px; border-radius: 999px; font-weight: 600; }

form { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.wide { grid-column: 1 / -1; }
label { display: grid; gap: 7px; font-weight: 600; font-size: 0.84rem; color: var(--green-900); }
input:not([type="radio"]), textarea { border: 1px solid rgba(28, 74, 42, 0.22); border-radius: 10px; padding: 12px; font: inherit; background: #fff; }
textarea { min-height: 84px; }

.payment-box { display: grid; gap: 10px; margin-top: 6px; }
.pay-title { font-size: 0.84rem; font-weight: 700; color: var(--green-900); }
.saved-note { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px; border-radius: 10px; background: #eef4ea; color: var(--green-800); font-size: 0.84rem; font-weight: 600; }
.saved-note button { color: #9a2f25; font-weight: 600; font-size: 0.8rem; }
.saved-note button:hover { text-decoration: underline; }
label.save-addr { display: flex; align-items: center; gap: 10px; font-weight: 500; font-size: 0.9rem; cursor: pointer; }
label.save-addr input { width: 17px; height: 17px; margin: 0; accent-color: var(--green-800); }
.pay-options { display: grid; gap: 10px; }
.pay-opt { display: flex; align-items: flex-start; gap: 12px; border: 1.5px solid rgba(28, 74, 42, 0.18); border-radius: 14px; padding: 14px; cursor: pointer; background: #fdfcf9; transition: 0.2s; }
.pay-opt.active { border-color: var(--green-800); background: #f2f7f0; }
.pay-opt.disabled { opacity: 0.6; cursor: not-allowed; }
.pay-opt input { margin-top: 3px; }
.pay-opt strong { display: block; font-size: 0.92rem; }
.pay-opt small { display: block; color: var(--muted); font-size: 0.78rem; font-weight: 400; margin-top: 2px; }

.place { grid-column: 1 / -1; background: var(--green-800); color: #fff; border-radius: 999px; padding: 15px; font-weight: 700; font-size: 0.98rem; margin-top: 6px; }
.place:hover:not(:disabled) { background: var(--green-700); }
.place:disabled { opacity: 0.55; cursor: not-allowed; }
.error { grid-column: 1 / -1; color: #9a2f25; background: #fae8e6; padding: 10px 14px; border-radius: 10px; font-size: 0.86rem; }

.summary h2 { font-size: 1.35rem; margin-bottom: 16px; }
.sum-items { display: grid; gap: 12px; margin-bottom: 16px; }
.sum-item { display: flex; align-items: center; gap: 12px; border-bottom: 1px solid #f0ece2; padding-bottom: 12px; }
.sum-item img { width: 52px; height: 52px; border-radius: 10px; object-fit: cover; flex: none; }
.sum-item div { flex: 1; min-width: 0; display: grid; }
.sum-item small { color: var(--muted); font-size: 0.78rem; }
.sum-totals { display: grid; gap: 8px; }
.sum-totals p { display: flex; justify-content: space-between; font-size: 0.9rem; color: var(--muted); }
.sum-totals p.grand { border-top: 1px solid #eee; padding-top: 10px; margin-top: 4px; font-size: 1.15rem; color: var(--green-900); }

@media (max-width: 840px) {
  .layout { grid-template-columns: 1fr; }
  form { grid-template-columns: 1fr; }
  .wide, .place { grid-column: auto; }
}
</style>
