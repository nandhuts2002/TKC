<script setup lang="ts">
const { base, uploadBase } = useApi()
const router = useRouter()
const products = ref<any[]>([])
const cart = ref<any[]>([])
const busy = ref(true)

onMounted(async () => {
  try {
    cart.value = JSON.parse(localStorage.getItem('tkc-cart') || '[]')
    products.value = await (await fetch(`${base}/products`, { credentials: 'include' })).json()
  } finally { busy.value = false }
})

function saveCart() { localStorage.setItem('tkc-cart', JSON.stringify(cart.value)) }
function add(product: any) {
  const found = cart.value.find((item) => item.product === product._id)
  if (found) found.quantity++
  else cart.value.push({ product: product._id, name: product.name, price: product.price, quantity: 1, image: product.image })
  saveCart()
}
function remove(productId: string) {
  cart.value = cart.value.filter((item) => item.product !== productId)
  saveCart()
}
const total = computed(() => cart.value.reduce((sum, item) => sum + item.price * item.quantity, 0))
function checkout() { router.push('/checkout') }
function imageUrl(image: string) { return image?.startsWith('/uploads/') ? `${uploadBase}${image}` : image }
</script>

<template>
  <main class="shop-page">
    <header class="shop-head container">
      <NuxtLink to="/" aria-label="TKC Plantations home"><Logo :height="90" /></NuxtLink>
      <NuxtLink to="/login" class="signin">Sign in</NuxtLink>
    </header>
    <div class="container layout">
      <section>
        <p class="eyebrow">DIRECT FROM THE ESTATE</p>
        <h1>Shop TKC Products</h1>
        <div v-if="busy" class="loading">Loading products…</div>
        <div v-else class="grid">
          <article v-for="product in products" :key="product._id" class="product">
            <img :src="imageUrl(product.image)" :alt="product.name" />
            <div class="details">
              <p class="category">{{ product.category }}</p>
              <h2>{{ product.name }}</h2>
              <p class="origin">{{ product.origin }} · {{ product.size }}</p>
              <p class="description">{{ product.description }}</p>
              <div class="buy"><strong>₹{{ product.price.toLocaleString('en-IN') }}</strong><button @click="add(product)" :disabled="product.stock < 1">{{ product.stock < 1 ? 'Out of stock' : 'Add to cart' }}</button></div>
            </div>
          </article>
        </div>
      </section>
      <aside class="cart">
        <h2>Your cart <span>{{ cart.reduce((s, i) => s + i.quantity, 0) }}</span></h2>
        <p v-if="!cart.length" class="empty">Your cart is empty.</p>
        <div v-for="item in cart" :key="item.product" class="cart-item">
          <div><b>{{ item.name }}</b><small>₹{{ item.price }} × {{ item.quantity }}</small></div>
          <button aria-label="Remove item" @click="remove(item.product)">×</button>
        </div>
        <div v-if="cart.length" class="total"><span>Total</span><strong>₹{{ total.toLocaleString('en-IN') }}</strong></div>
        <button v-if="cart.length" class="checkout" @click="checkout">Proceed to checkout</button>
      </aside>
    </div>
  </main>
</template>

<style scoped>
.shop-page{min-height:100vh;background:var(--cream);padding-bottom:80px}.shop-head{height:112px;display:flex;align-items:center;justify-content:space-between}.signin{border:1px solid rgba(28,74,42,.25);border-radius:999px;padding:10px 18px;font-weight:600}.layout{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:36px}.layout h1{font-size:2.7rem;margin:10px 0 30px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.product{background:#fff;border-radius:18px;overflow:hidden;border:1px solid rgba(28,74,42,.1)}.product img{width:100%;height:220px;object-fit:cover}.details{padding:18px}.category{color:var(--gold);font-size:.72rem;text-transform:uppercase;letter-spacing:.18em}.details h2{font-size:1.25rem;margin:5px 0}.origin{color:var(--muted);font-size:.82rem}.description{line-height:1.55;color:var(--muted);font-size:.9rem;margin:12px 0}.buy{display:flex;align-items:center;justify-content:space-between}.buy strong{font-size:1.25rem}.buy button,.checkout{background:var(--green-800);color:#fff;border-radius:999px;padding:11px 16px;font-weight:700}.buy button:disabled{opacity:.55}.cart{align-self:start;position:sticky;top:24px;background:#fff;border-radius:18px;padding:22px;box-shadow:0 16px 40px rgba(18,48,27,.08)}.cart h2{display:flex;justify-content:space-between}.cart h2 span{background:var(--green-800);color:#fff;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-size:.8rem}.empty{color:var(--muted);padding:20px 0}.cart-item{display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid #eee;padding:12px 0}.cart-item div{display:grid}.cart-item small{color:var(--muted)}.cart-item button{color:#9a2f25;font-size:1.3rem}.total{display:flex;justify-content:space-between;margin:18px 0}.checkout{width:100%}@media(max-width:900px){.layout{grid-template-columns:1fr}.cart{position:static}.grid{grid-template-columns:1fr}}
</style>
