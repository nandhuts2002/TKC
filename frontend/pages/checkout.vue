<script setup lang="ts">
const { base } = useApi()
const router = useRouter()
const cart = ref<any[]>([])
const busy = ref(false)
const error = ref('')
const shipping = ref({ name: '', phone: '', address: '', city: '', state: '', pincode: '' })
onMounted(async () => {
  cart.value = JSON.parse(localStorage.getItem('tkc-cart') || '[]')
  const response = await fetch(`${base}/auth/me`, { credentials: 'include' })
  if (response.status === 401) await router.push('/login?redirect=/checkout')
})
const total = computed(() => cart.value.reduce((sum, item) => sum + item.price * item.quantity, 0))
async function placeOrder() {
  busy.value = true
  error.value = ''
  try {
    const response = await fetch(`${base}/orders`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: cart.value, shipping: shipping.value })
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message)
    localStorage.removeItem('tkc-cart')
    cart.value = []
    await router.push('/orders-confirmed')
  } catch (e: any) { error.value = e.message }
  finally { busy.value = false }
}
</script>

<template>
  <main class="checkout-page">
    <NuxtLink to="/shop" class="back">← Back to shop</NuxtLink>
    <div class="container layout">
      <section class="card"><h1>Delivery details</h1><form @submit.prevent="placeOrder">
        <label>Full name<input v-model="shipping.name" required /></label>
        <label>Phone<input v-model="shipping.phone" required /></label>
        <label class="wide">Address<textarea v-model="shipping.address" required /></label>
        <label>City<input v-model="shipping.city" required /></label>
        <label>State<input v-model="shipping.state" required /></label>
        <label>PIN code<input v-model="shipping.pincode" required /></label>
        <p v-if="error" class="error">{{ error }}</p>
        <button class="place" :disabled="busy || !cart.length">{{ busy ? 'Placing order…' : 'Place order' }}</button>
      </form></section>
      <aside class="summary"><h2>Order summary</h2><div v-for="item in cart" :key="item.product"><span>{{ item.name }} × {{ item.quantity }}</span><b>₹{{ (item.price * item.quantity).toLocaleString('en-IN') }}</b></div><p><span>Total</span><strong>₹{{ total.toLocaleString('en-IN') }}</strong></p></aside>
    </div>
  </main>
</template>

<style scoped>
.checkout-page{min-height:100vh;background:var(--cream);padding:80px 0}.back{position:absolute;top:28px;left:32px;font-weight:600}.layout{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:28px}.card,.summary{background:#fff;border-radius:18px;padding:30px}.card h1{margin-bottom:24px}form{display:grid;grid-template-columns:1fr 1fr;gap:16px}.wide{grid-column:1/-1}label{display:grid;gap:7px;font-weight:600;font-size:.85rem}input,textarea{border:1px solid rgba(28,74,42,.22);border-radius:10px;padding:12px;font:inherit}textarea{min-height:90px}.place{grid-column:1/-1;background:var(--green-800);color:#fff;border-radius:999px;padding:14px;font-weight:700}.error{grid-column:1/-1;color:#9a2f25}.summary>div,.summary p{display:flex;justify-content:space-between;border-bottom:1px solid #eee;padding:12px 0}.summary p{border:0;font-size:1.1rem}@media(max-width:800px){.layout{grid-template-columns:1fr}form{grid-template-columns:1fr}.wide,.place{grid-column:auto}}
</style>
