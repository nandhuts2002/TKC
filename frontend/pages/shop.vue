<script setup lang="ts">
import type { StoreProduct } from '~/composables/useStore'

const route = useRoute()
const router = useRouter()
const { base } = useApi()
const {
  user,
  cart,
  wishlist,
  cartCount,
  cartSubtotal,
  wishlistCount,
  resolveImage,
  initStore,
  addToCart,
  updateQty,
  removeFromCart,
  isWishlisted,
  toggleWishlist,
  buyNow,
  logout
} = useStore()

const products = ref<StoreProduct[]>([])
const orders = ref<any[]>([])
const busy = ref(true)
const loadError = ref('')
const ordersBusy = ref(false)
const search = ref(String(route.query.q || ''))
const selectedCategory = ref(String(route.query.category || 'All'))
const sortBy = ref<'featured' | 'price-asc' | 'price-desc'>('featured')
const inStockOnly = ref(false)
const priceCap = ref<number | null>(null)
const view = ref<'grid' | 'list'>('grid')
const filtersOpen = ref(false)
const drawer = ref<'none' | 'cart' | 'wishlist' | 'orders'>('none')
const searchInput = ref<HTMLInputElement>()
const menuOpen = ref(false)
const menuRoot = ref<HTMLElement>()
function onDocClick(e: MouseEvent) {
  if (menuOpen.value && !menuRoot.value?.contains(e.target as Node)) menuOpen.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') menuOpen.value = false
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKey)
})
const toast = ref('')
let toastTimer: any

const FREE_SHIPPING_THRESHOLD = 999
const STANDARD_SHIPPING_FEE = 60

async function loadProducts() {
  busy.value = true
  loadError.value = ''
  try {
    const response = await fetch(`${base}/products`, { credentials: 'include' })
    if (!response.ok) throw new Error(`Store returned ${response.status}`)
    products.value = await response.json()
  } catch (err: any) {
    loadError.value = err?.message || 'Unable to connect to the TKC store server'
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  if (route.query.drawer === 'cart') drawer.value = 'cart'
  if (route.query.drawer === 'wishlist') drawer.value = 'wishlist'
  if (route.query.view === 'orders') drawer.value = 'orders'

  await initStore()
  await loadProducts()

  if (route.query.focus === 'search') {
    nextTick(() => searchInput.value?.focus())
  }
  if (drawer.value === 'orders') {
    await loadOrders()
  }
})

watch(() => route.query.category, (val) => {
  if (val) selectedCategory.value = String(val)
})

const categories = computed(() => {
  const unique = Array.from(new Set(products.value.map((p) => p.category).filter(Boolean)))
  return ['All', ...unique]
})

const priceCeil = computed(() => Math.max(100, ...products.value.map((p) => p.price || 0)))
const activePriceCap = computed(() => priceCap.value ?? priceCeil.value)
const categoryCounts = computed(() => {
  const m: Record<string, number> = { All: products.value.length }
  for (const p of products.value) if (p.category) m[p.category] = (m[p.category] || 0) + 1
  return m
})
const hasFilters = computed(() => selectedCategory.value !== 'All' || inStockOnly.value || priceCap.value !== null || !!search.value.trim())
function clearFilters() {
  selectedCategory.value = 'All'
  inStockOnly.value = false
  priceCap.value = null
  search.value = ''
}

const filteredProducts = computed(() => {
  const q = search.value.trim().toLowerCase()
  let list = products.value.filter((p) => {
    const catMatch = selectedCategory.value === 'All' || (p.category || '').toLowerCase() === selectedCategory.value.toLowerCase()
    const queryMatch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (p.origin || '').toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q)
    const stockMatch = !inStockOnly.value || p.stock > 0
    const priceMatch = p.price <= activePriceCap.value
    return catMatch && queryMatch && stockMatch && priceMatch
  })

  if (sortBy.value === 'price-asc') list = [...list].sort((a, b) => a.price - b.price)
  if (sortBy.value === 'price-desc') list = [...list].sort((a, b) => b.price - a.price)
  return list
})

const wishlistProducts = computed(() => products.value.filter((p) => wishlist.value.includes(p._id)))
const shippingFee = computed(() => (cartSubtotal.value === 0 || cartSubtotal.value >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE))
const grandTotal = computed(() => cartSubtotal.value + shippingFee.value)
const freeShipRemaining = computed(() => Math.max(0, FREE_SHIPPING_THRESHOLD - cartSubtotal.value))

function notify(msg: string) {
  toast.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 2400)
}

function handleAddToCart(product: StoreProduct) {
  const ok = addToCart(product, 1)
  notify(ok ? `${product.name} added to cart` : `${product.name} is at max available stock`)
}

function getCartQty(productId: string) {
  return cart.value.find((i) => i.product === productId)?.quantity || 0
}

async function handleWishlist(product: StoreProduct) {
  const added = await toggleWishlist(product._id)
  notify(added ? `Saved ${product.name} to wishlist` : `Removed from wishlist`)
}

async function handleBuyNow(product: StoreProduct) {
  await buyNow(product)
}

async function openOrders() {
  if (!user.value) {
    await router.push('/login?redirect=/shop?view=orders')
    return
  }
  drawer.value = 'orders'
  await loadOrders()
}

async function loadOrders() {
  if (!user.value) return
  ordersBusy.value = true
  try {
    const response = await fetch(`${base}/orders/mine`, { credentials: 'include' })
    if (response.ok) orders.value = await response.json()
  } finally {
    ordersBusy.value = false
  }
}

async function proceedToCheckout() {
  if (!cart.value.length) return
  if (!user.value) {
    await router.push('/login?redirect=/checkout')
    return
  }
  await router.push('/checkout')
}

async function handleLogout() {
  menuOpen.value = false
  await logout()
  orders.value = []
  drawer.value = 'none'
  await router.push('/')
}

const fmt = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN')
</script>

<template>
  <div class="shop">
    <header class="store-nav">
      <div class="container nav-inner">
        <NuxtLink to="/" class="brand-logo" aria-label="TKC Plantations home">
          <Logo :height="54" />
          <span class="brand-text"><strong>TKC</strong><em>PLANTATIONS</em><small>Premium Care. Naturally.</small></span>
        </NuxtLink>

        <form class="search-box" role="search" @submit.prevent>
          <Icon name="search" :size="18" class="search-ic" />
          <input
            ref="searchInput"
            v-model="search"
            type="search"
            placeholder="Search cardamom, pepper, coffee…"
            aria-label="Search products"
          />
          <button v-if="search" type="button" class="clear-search" aria-label="Clear search" @click="search = ''">×</button>
        </form>

        <nav class="nav-actions" aria-label="Account">
          <div v-if="user" ref="menuRoot" class="acct">
            <button class="acct-btn" :aria-expanded="menuOpen" aria-haspopup="menu" @click="menuOpen = !menuOpen">
              <span class="avatar">{{ (user.name || 'U').trim().charAt(0).toUpperCase() }}</span>
              <span class="acct-name">{{ user.name.split(' ')[0] }}</span>
              <Icon name="chevron" :size="15" class="caret" :class="{ up: menuOpen }" />
            </button>
            <div v-if="menuOpen" class="menu" role="menu">
              <div class="menu-head">
                <span class="avatar lg">{{ (user.name || 'U').trim().charAt(0).toUpperCase() }}</span>
                <div>
                  <strong>{{ user.name }}</strong>
                  <small>{{ user.email }}</small>
                </div>
              </div>
              <button role="menuitem" @click="menuOpen = false; openOrders()"><Icon name="bag" :size="17" /> My orders</button>
              <button role="menuitem" @click="menuOpen = false; drawer = 'wishlist'"><Icon name="heart" :size="17" /> Wishlist</button>
              <NuxtLink v-if="user.role === 'admin'" to="/admin" role="menuitem"><Icon name="award" :size="17" /> Admin dashboard</NuxtLink>
              <button role="menuitem" class="danger" @click="handleLogout"><Icon name="logout" :size="17" /> Sign out</button>
            </div>
          </div>
          <NuxtLink v-else to="/login?redirect=/shop" class="signin-btn">
            <Icon name="user" :size="18" /> Sign in
          </NuxtLink>

          <button class="nav-act" @click="drawer = 'wishlist'">
            <Icon name="heart" :size="21" />
            <span>Wishlist</span>
            <b v-if="wishlistCount" class="badge">{{ wishlistCount }}</b>
          </button>

          <button class="nav-act" @click="drawer = 'cart'">
            <Icon name="cart" :size="21" />
            <span>Cart</span>
            <b v-if="cartCount" class="badge">{{ cartCount }}</b>
          </button>

        </nav>
      </div>

      <div class="cat-strip">
        <div class="container cat-inner" role="tablist">
          <button
            v-for="cat in categories"
            :key="cat"
            role="tab"
            :aria-selected="selectedCategory === cat"
            :class="{ active: selectedCategory === cat }"
            @click="selectedCategory = cat"
          >
            {{ cat === 'All' ? 'All products' : cat }}
          </button>
          <NuxtLink to="/" class="cat-link">Our estate story <Icon name="arrow" :size="14" /></NuxtLink>
        </div>
      </div>
    </header>

    <main id="products" class="container catalog-wrap">
      <nav class="crumbs" aria-label="Breadcrumb">
        <NuxtLink to="/">Home</NuxtLink><span>/</span>
        <NuxtLink v-if="selectedCategory !== 'All'" to="/shop" @click.prevent="selectedCategory = 'All'">Shop</NuxtLink>
        <strong v-else>Shop</strong>
        <template v-if="selectedCategory !== 'All'"><span>/</span><strong>{{ selectedCategory }}</strong></template>
      </nav>

      <div class="toolbar">
        <div class="tb-left">
          <button class="filter-toggle" @click="filtersOpen = true"><Icon name="menu" :size="17" /> Filters</button>
          <h1>{{ selectedCategory === 'All' ? 'All products' : selectedCategory }}</h1>
          <span v-if="!busy" class="count">{{ filteredProducts.length }} {{ filteredProducts.length === 1 ? 'item' : 'items' }}</span>
        </div>
        <div class="tb-right">
          <label class="sort-wrap">
            <span>Sort by</span>
            <select v-model="sortBy" aria-label="Sort products">
              <option value="featured">Featured</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
          </label>
          <div class="view-toggle" role="group" aria-label="Layout">
            <button :class="{ on: view === 'grid' }" aria-label="Grid view" @click="view = 'grid'">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/></svg>
            </button>
            <button :class="{ on: view === 'list' }" aria-label="List view" @click="view = 'list'">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
            </button>
          </div>
        </div>
      </div>

      <div v-if="hasFilters" class="chips">
        <button v-if="search" class="chip" @click="search = ''">“{{ search }}” ×</button>
        <button v-if="selectedCategory !== 'All'" class="chip" @click="selectedCategory = 'All'">{{ selectedCategory }} ×</button>
        <button v-if="priceCap !== null" class="chip" @click="priceCap = null">Up to {{ fmt(priceCap) }} ×</button>
        <button v-if="inStockOnly" class="chip" @click="inStockOnly = false">In stock ×</button>
      </div>

      <div class="layout">
        <aside class="filters" :class="{ open: filtersOpen }" aria-label="Filters">
          <div class="filters-head">
            <h2>Filters</h2>
            <button v-if="hasFilters" class="link-btn" @click="clearFilters">Clear all</button>
            <button class="filters-close" aria-label="Close filters" @click="filtersOpen = false"><Icon name="close" :size="20" /></button>
          </div>

          <fieldset class="f-group">
            <legend>Category</legend>
            <label v-for="cat in categories" :key="cat" class="f-opt">
              <input v-model="selectedCategory" type="radio" name="cat" :value="cat" />
              <span>{{ cat }}</span>
              <small>{{ categoryCounts[cat] ?? 0 }}</small>
            </label>
          </fieldset>

          <fieldset class="f-group">
            <legend>Price</legend>
            <input
              class="range"
              type="range"
              min="0"
              :max="priceCeil"
              step="10"
              :value="activePriceCap"
              aria-label="Maximum price"
              @input="priceCap = Number(($event.target as HTMLInputElement).value)"
            />
            <div class="range-vals"><span>₹0</span><strong>Up to {{ fmt(activePriceCap) }}</strong></div>
          </fieldset>

          <fieldset class="f-group">
            <legend>Availability</legend>
            <label class="f-opt">
              <input v-model="inStockOnly" type="checkbox" />
              <span>In stock only</span>
            </label>
          </fieldset>

          <button class="apply-btn" @click="filtersOpen = false">Show {{ filteredProducts.length }} results</button>
        </aside>
        <div v-if="filtersOpen" class="filters-scrim" @click="filtersOpen = false" />

        <section class="results">
          <div v-if="busy" class="product-grid">
            <div v-for="n in 4" :key="n" class="skeleton-card" />
          </div>

          <div v-else-if="loadError" class="empty-state">
            <h3>We couldn’t load the store</h3>
            <p>{{ loadError }}. Please check that the server is running and try again.</p>
            <button class="btn-reset" @click="loadProducts">Try again</button>
          </div>

          <div v-else-if="!filteredProducts.length" class="empty-state">
            <h3>No products match your filters</h3>
            <p>Try removing a filter or searching for something else.</p>
            <button class="btn-reset" @click="clearFilters">Clear filters</button>
          </div>

          <div v-else class="product-grid" :class="{ list: view === 'list' }">
            <article v-for="product in filteredProducts" :key="product._id" class="card">
              <div class="card-media">
                <img :src="resolveImage(product.image)" :alt="product.name" loading="lazy" />
                <span class="flag brand"><Icon name="leaf" :size="12" /> Estate grown</span>
                <button
                  class="wish-heart"
                  :class="{ saved: isWishlisted(product._id) }"
                  :aria-label="isWishlisted(product._id) ? 'Remove from wishlist' : 'Add to wishlist'"
                  @click="handleWishlist(product)"
                >
                  <Icon :name="isWishlisted(product._id) ? 'heart-fill' : 'heart'" :size="18" />
                </button>
              </div>

              <div class="card-body">
                <div class="meta-row">
                  <span class="meta">{{ product.category || 'Spices' }}</span>
                  <span class="stock" :class="{ low: product.stock > 0 && product.stock <= 5, out: product.stock < 1 }">
                    <i /> {{ product.stock < 1 ? 'Sold out' : product.stock <= 5 ? `Only ${product.stock} left` : 'In stock' }}
                  </span>
                </div>

                <h3>{{ product.name }}</h3>
                <p class="origin"><Icon name="pin" :size="13" /> {{ product.origin }}</p>
                <p class="desc">{{ product.description }}</p>

                <div class="price-row">
                  <strong class="price">{{ fmt(product.price) }}</strong>
                  <span class="pack">{{ product.size }}</span>
                </div>

                <div class="actions">
                  <div v-if="getCartQty(product._id) > 0" class="qty-stepper">
                    <button aria-label="Decrease quantity" @click="updateQty(product._id, getCartQty(product._id) - 1)">−</button>
                    <span>{{ getCartQty(product._id) }} in cart</span>
                    <button
                      aria-label="Increase quantity"
                      :disabled="getCartQty(product._id) >= product.stock"
                      @click="updateQty(product._id, getCartQty(product._id) + 1)"
                    >+</button>
                  </div>
                  <button v-else class="btn-cart" :disabled="product.stock < 1" @click="handleAddToCart(product)">
                    <Icon name="cart" :size="17" /> Add to cart
                  </button>
                  <button class="buy-now" :disabled="product.stock < 1" @click="handleBuyNow(product)">
                    <Icon name="zap" :size="15" /> Buy now
                  </button>
                </div>
              </div>
            </article>
          </div>
        </section>
      </div>

      <section class="trust" aria-label="Why shop with TKC">
        <div><Icon name="sprout" :size="26" /><div><strong>Grown on our estate</strong><span>Farmed at 3,400 ft since 1976</span></div></div>
        <div><Icon name="award" :size="26" /><div><strong>Sortex-cleaned grades</strong><span>Sorted and graded in-house</span></div></div>
        <div><Icon name="truck" :size="26" /><div><strong>Direct dispatch</strong><span>Free shipping above ₹{{ FREE_SHIPPING_THRESHOLD }}</span></div></div>
        <div><Icon name="shield" :size="26" /><div><strong>Secure checkout</strong><span>Payments protected by Razorpay</span></div></div>
      </section>
    </main>

    <!-- Slide-over Drawers (Cart / Wishlist / Orders) -->
    <Teleport to="body">
      <div v-if="drawer !== 'none'" class="drawer-backdrop" @click.self="drawer = 'none'">
        <aside class="drawer" role="dialog" aria-modal="true" :aria-label="drawer">
          <header class="drawer-head">
            <h2 v-if="drawer === 'cart'">Shopping Cart ({{ cartCount }})</h2>
            <h2 v-else-if="drawer === 'wishlist'">Your Wishlist ({{ wishlistProducts.length }})</h2>
            <h2 v-else>My Orders</h2>
            <button class="close-drawer" aria-label="Close panel" @click="drawer = 'none'">
              <Icon name="close" :size="20" />
            </button>
          </header>

          <!-- CART DRAWER -->
          <div v-if="drawer === 'cart'" class="drawer-body">
            <div v-if="cart.length" class="ship-banner">
              <span v-if="freeShipRemaining === 0">✓ You unlocked <strong>FREE Estate Delivery</strong>!</span>
              <span v-else>Add <strong>{{ fmt(freeShipRemaining) }}</strong> more for free delivery</span>
            </div>

            <div v-if="!cart.length" class="drawer-empty">
              <Icon name="cart" :size="34" />
              <p>Your cart is empty.</p>
              <button class="btn-primary-sm" @click="drawer = 'none'">Browse Spices</button>
            </div>

            <div v-else class="drawer-list">
              <div v-for="item in cart" :key="item.product" class="drawer-item">
                <img :src="resolveImage(item.image)" :alt="item.name" />
                <div class="item-info">
                  <strong>{{ item.name }}</strong>
                  <small>{{ item.size }} · {{ fmt(item.price) }}</small>
                  <div class="mini-qty">
                    <button @click="updateQty(item.product, item.quantity - 1)">−</button>
                    <span>{{ item.quantity }}</span>
                    <button @click="updateQty(item.product, item.quantity + 1)">+</button>
                    <button class="rm" @click="removeFromCart(item.product)">Remove</button>
                  </div>
                </div>
                <b class="line-price">{{ fmt(item.price * item.quantity) }}</b>
              </div>
            </div>
          </div>

          <footer v-if="drawer === 'cart' && cart.length" class="drawer-foot">
            <div class="sum-row"><span>Subtotal</span><span>{{ fmt(cartSubtotal) }}</span></div>
            <div class="sum-row"><span>Delivery</span><span>{{ shippingFee === 0 ? 'FREE' : fmt(shippingFee) }}</span></div>
            <div class="sum-row grand"><span>Total</span><strong>{{ fmt(grandTotal) }}</strong></div>
            <button class="checkout-btn" @click="proceedToCheckout">
              Proceed to Checkout <Icon name="arrow" :size="16" />
            </button>
          </footer>

          <!-- WISHLIST DRAWER -->
          <div v-else-if="drawer === 'wishlist'" class="drawer-body">
            <div v-if="!wishlistProducts.length" class="drawer-empty">
              <Icon name="heart" :size="34" />
              <p>No items in your wishlist yet.</p>
              <button class="btn-primary-sm" @click="drawer = 'none'">Explore Spices</button>
            </div>

            <div v-else class="drawer-list">
              <div v-for="p in wishlistProducts" :key="p._id" class="drawer-item">
                <img :src="resolveImage(p.image)" :alt="p.name" />
                <div class="item-info">
                  <strong>{{ p.name }}</strong>
                  <small>{{ p.size }} · {{ fmt(p.price) }}</small>
                  <div class="wish-actions">
                    <button class="mini-btn" :disabled="p.stock < 1" @click="handleAddToCart(p)">Add to Cart</button>
                    <button class="mini-btn solid" :disabled="p.stock < 1" @click="handleBuyNow(p)">Buy Now</button>
                    <button class="rm" @click="handleWishlist(p)">Remove</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- ORDERS DRAWER -->
          <div v-else-if="drawer === 'orders'" class="drawer-body">
            <div v-if="ordersBusy" class="drawer-empty"><p>Loading your orders…</p></div>
            <div v-else-if="!orders.length" class="drawer-empty">
              <Icon name="bag" :size="34" />
              <p>You haven’t placed any orders yet.</p>
            </div>
            <div v-else class="orders-list">
              <article v-for="o in orders" :key="o._id" class="order-card">
                <div class="order-top">
                  <strong>Order #{{ String(o._id).slice(-6).toUpperCase() }}</strong>
                  <span class="status-pill" :class="o.status">{{ o.status }}</span>
                </div>
                <p class="order-date">{{ new Date(o.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' }) }} · {{ o.payment?.method?.toUpperCase() || 'ONLINE' }} ({{ o.payment?.status || 'pending' }})</p>
                <ul>
                  <li v-for="it in o.items" :key="it.product">{{ it.name }} × {{ it.quantity }} — {{ fmt(it.price * it.quantity) }}</li>
                </ul>
                <div class="order-foot">
                  <span>{{ o.shipping?.city }}, {{ o.shipping?.state }}</span>
                  <strong>Total: {{ fmt(o.total) }}</strong>
                </div>
              </article>
            </div>
          </div>
        </aside>
      </div>
    </Teleport>

    <Transition name="toast">
      <div v-if="toast" class="toast" role="status">
        <Icon name="check" :size="18" />
        <span>{{ toast }}</span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.shop { min-height: 100vh; background: #faf8f3; color: var(--ink); }


.store-nav { position: sticky; top: 0; z-index: 40; background: #fff; border-bottom: 1px solid #e9e4d8; }
.nav-inner { display: flex; align-items: center; gap: 28px; padding: 10px 0; }
.brand-logo { flex: none; display: block; }
.search-box { flex: 1; display: flex; align-items: center; gap: 10px; background: #f4f1ea; border: 1px solid transparent; border-radius: 8px; padding: 0 14px; height: 46px; max-width: 640px; transition: 0.15s; }
.search-box:focus-within { background: #fff; border-color: var(--green-700); box-shadow: 0 0 0 3px rgba(36, 91, 52, 0.12); }
.search-ic { color: var(--muted); flex: none; }
.search-box input { flex: 1; min-width: 0; border: 0; outline: 0; font: inherit; font-size: 0.93rem; background: transparent; color: var(--ink); }
.clear-search { font-size: 1.25rem; color: var(--muted); padding: 0 4px; }

.nav-actions { display: flex; align-items: center; gap: 4px; margin-left: auto; }
.nav-act { position: relative; display: grid; justify-items: center; gap: 2px; padding: 6px 12px; border-radius: 8px; color: var(--green-900); font-size: 0.72rem; font-weight: 600; transition: background 0.15s; }
.nav-act:hover { background: #f4f1ea; }
.badge { position: absolute; top: 1px; right: 5px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: var(--gold); color: #fff; font-size: 0.68rem; display: grid; place-items: center; line-height: 1; }

.cat-strip { border-top: 1px solid #f0ece2; }
.cat-inner { display: flex; align-items: center; gap: 4px; overflow-x: auto; scrollbar-width: none; }
.cat-inner button { position: relative; padding: 12px 14px; font-size: 0.88rem; font-weight: 600; color: var(--muted); white-space: nowrap; }
.cat-inner button:hover { color: var(--green-900); }
.cat-inner button.active { color: var(--green-900); }
.cat-inner button.active::after { content: ''; position: absolute; left: 14px; right: 14px; bottom: 0; height: 2px; background: var(--green-800); }
.cat-link { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font-size: 0.84rem; font-weight: 600; color: var(--gold); white-space: nowrap; }

.catalog-wrap { padding-top: 18px; padding-bottom: 64px; }
.crumbs { display: flex; align-items: center; gap: 8px; font-size: 0.8rem; color: var(--muted); margin-bottom: 18px; }
.crumbs a:hover { color: var(--green-900); text-decoration: underline; }
.crumbs strong { color: var(--green-900); font-weight: 600; }

.layout { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 32px; align-items: start; }

.filters { position: sticky; top: 130px; background: #fff; border: 1px solid #e9e4d8; border-radius: 10px; padding: 18px 18px 20px; }
.filters-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.filters-head h2 { font-family: var(--sans); font-size: 1rem; font-weight: 700; }
.filters-close, .filters-scrim, .filter-toggle, .apply-btn { display: none; }
.link-btn { font-size: 0.78rem; font-weight: 600; color: var(--gold); }
.f-group { border: 0; border-top: 1px solid #f0ece2; padding: 14px 0 0; margin: 14px 0 0; min-width: 0; }
.f-group legend { float: left; width: 100%; padding: 0; margin-bottom: 10px; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted); }
.f-opt { display: flex; align-items: center; gap: 10px; padding: 5px 0; font-size: 0.9rem; cursor: pointer; clear: both; }
.f-opt span { flex: 1; }
.f-opt small { color: var(--muted); }
.f-opt input { accent-color: var(--green-800); width: 16px; height: 16px; margin: 0; }
.range { width: 100%; accent-color: var(--green-800); clear: both; }
.range-vals { display: flex; justify-content: space-between; font-size: 0.84rem; color: var(--muted); }
.range-vals strong { color: var(--green-900); }

.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; }
.tb-left { display: flex; align-items: baseline; gap: 12px; }
.tb-left h1 { font-size: 1.6rem; }
.count { color: var(--muted); font-size: 0.88rem; }
.tb-right { display: flex; align-items: center; gap: 12px; }
.sort-wrap { display: flex; align-items: center; gap: 8px; font-size: 0.84rem; color: var(--muted); }
.sort-wrap select { border: 1px solid #ddd6c6; border-radius: 8px; padding: 8px 10px; font: inherit; color: var(--green-900); background: #fff; }
.view-toggle { display: flex; border: 1px solid #ddd6c6; border-radius: 8px; overflow: hidden; background: #fff; }
.view-toggle button { padding: 7px 10px; color: var(--muted); display: grid; place-items: center; }
.view-toggle button.on { background: var(--green-800); color: #fff; }

.chips { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
.chip { padding: 5px 12px; border-radius: 999px; background: #eef3ea; color: var(--green-800); font-size: 0.8rem; font-weight: 600; }
.chip:hover { background: #e0ead9; }

.product-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 18px; }
.card { background: #fff; border: 1px solid #e9e4d8; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; transition: box-shadow 0.25s, transform 0.25s var(--ease), border-color 0.25s; }
.card:hover { border-color: #d3cab3; box-shadow: 0 18px 36px -20px rgba(18, 48, 27, 0.45); transform: translateY(-3px); }
.card-media { position: relative; aspect-ratio: 5 / 4; background: #f1ede2; overflow: hidden; }
.card-media img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.6s var(--ease); }
.card:hover .card-media img { transform: scale(1.06); }
.flag { position: absolute; left: 12px; top: 12px; display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; }
.flag.brand { background: rgba(255, 255, 255, 0.94); color: var(--green-800); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); }
.wish-heart { position: absolute; right: 12px; top: 12px; width: 36px; height: 36px; border-radius: 50%; background: #fff; color: var(--muted); display: grid; place-items: center; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14); transition: transform 0.15s, color 0.15s; }
.wish-heart:hover { transform: scale(1.1); color: #c0392b; }
.wish-heart.saved { color: #c0392b; }

.card-body { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
.meta-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.meta { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: var(--gold); }
.stock { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; font-weight: 600; color: #1c6b36; }
.stock i { width: 7px; height: 7px; border-radius: 50%; background: #2e9e53; }
.stock.low { color: #9a6000; }
.stock.low i { background: #e0a100; }
.stock.out { color: #9a2f25; }
.stock.out i { background: #c0392b; }
.card-body h3 { font-size: 1.3rem; line-height: 1.2; }
.origin { display: flex; align-items: center; gap: 5px; font-size: 0.8rem; color: var(--muted); }
.desc { font-size: 0.84rem; color: var(--muted); line-height: 1.5; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.price-row { margin-top: auto; padding-top: 12px; display: flex; align-items: baseline; gap: 8px; }
.price { font-family: var(--sans); font-size: 1.5rem; font-weight: 800; color: var(--green-900); letter-spacing: -0.01em; }
.pack { font-size: 0.8rem; font-weight: 600; color: var(--muted); }
.pack::before { content: '/ '; }
.actions { display: grid; grid-template-columns: 1fr auto; gap: 8px; margin-top: 10px; }
.btn-cart { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 44px; padding: 0 16px; border-radius: 10px; background: var(--green-800); color: #fff; font-size: 0.9rem; font-weight: 700; transition: background 0.15s; }
.btn-cart:hover:not(:disabled) { background: var(--green-700); }
.btn-cart:disabled { opacity: 0.4; cursor: not-allowed; }
.qty-stepper { display: flex; align-items: center; justify-content: space-between; height: 44px; border: 1.5px solid var(--green-800); border-radius: 10px; overflow: hidden; }
.qty-stepper button { width: 40px; height: 100%; font-weight: 700; font-size: 1.1rem; color: var(--green-900); }
.qty-stepper button:hover:not(:disabled) { background: var(--green-100); }
.qty-stepper button:disabled { opacity: 0.35; cursor: not-allowed; }
.qty-stepper span { font-weight: 700; font-size: 0.82rem; color: var(--green-900); }
.buy-now { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 44px; padding: 0 16px; border: 1.5px solid #e1b84f; border-radius: 10px; background: #fff8e4; color: #7a5200; font-size: 0.86rem; font-weight: 700; transition: 0.15s; }
.buy-now:hover:not(:disabled) { background: #fdecb8; }
.buy-now:disabled { opacity: 0.4; cursor: not-allowed; }

.product-grid.list { grid-template-columns: 1fr; }
.product-grid.list .card { flex-direction: row; }
.product-grid.list .card-media { width: 220px; aspect-ratio: 1; flex: none; }
.product-grid.list .card-body { padding: 18px 22px; }
.product-grid.list .desc { -webkit-line-clamp: 3; max-width: 560px; }
.product-grid.list .actions { max-width: 380px; }

.skeleton-card { aspect-ratio: 3 / 4; border-radius: 10px; background: linear-gradient(90deg, #ece8df 25%, #f7f4ee 50%, #ece8df 75%); background-size: 200% 100%; animation: shimmer 1.2s infinite; }
@keyframes shimmer { to { background-position: -200% 0; } }

.empty-state { background: #fff; border: 1px solid #e9e4d8; border-radius: 10px; padding: 56px 24px; text-align: center; }
.empty-state p { color: var(--muted); margin: 8px 0 18px; }
.btn-reset, .btn-primary-sm { background: var(--green-800); color: #fff; padding: 10px 22px; border-radius: 8px; font-weight: 600; }

.trust { margin-top: 48px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; padding: 24px; background: #fff; border: 1px solid #e9e4d8; border-radius: 10px; }
.trust > div { display: flex; align-items: center; gap: 14px; }
.trust svg { color: var(--green-700); flex: none; }
.trust strong { display: block; font-size: 0.9rem; color: var(--green-900); }
.trust span { font-size: 0.8rem; color: var(--muted); }

/* Drawers */
.drawer-backdrop { position: fixed; inset: 0; z-index: 100; background: rgba(10, 25, 15, 0.55); display: flex; justify-content: flex-end; }
.drawer { width: min(440px, 100%); height: 100%; background: #fff; display: flex; flex-direction: column; box-shadow: -16px 0 40px rgba(0, 0, 0, 0.25); }
.drawer-head { display: flex; align-items: center; justify-content: space-between; padding: 20px 22px; border-bottom: 1px solid #eee; }
.drawer-head h2 { font-size: 1.35rem; }
.close-drawer { width: 36px; height: 36px; border-radius: 50%; background: #f4f1ea; display: grid; place-items: center; }
.drawer-body { flex: 1; overflow-y: auto; padding: 18px 22px; }
.ship-banner { background: #eaf4ec; color: #164f27; border-radius: 10px; padding: 10px 14px; font-size: 0.84rem; margin-bottom: 16px; }
.drawer-empty { text-align: center; padding: 60px 16px; color: var(--muted); display: grid; justify-items: center; gap: 12px; }
.drawer-list { display: grid; gap: 14px; }
.drawer-item { display: flex; align-items: center; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid #f0ece2; }
.drawer-item img { width: 64px; height: 64px; border-radius: 10px; object-fit: cover; flex: none; }
.item-info { flex: 1; min-width: 0; display: grid; gap: 4px; }
.item-info small { color: var(--muted); font-size: 0.8rem; }
.mini-qty, .wish-actions { display: flex; align-items: center; gap: 8px; margin-top: 4px; flex-wrap: wrap; }
.mini-qty button:not(.rm) { width: 26px; height: 26px; border-radius: 6px; border: 1px solid #d5dcd3; font-weight: 700; }
.mini-btn { padding: 5px 10px; border-radius: 7px; border: 1px solid rgba(28, 74, 42, 0.25); font-size: 0.76rem; font-weight: 600; }
.mini-btn.solid { background: var(--green-800); color: #fff; border-color: var(--green-800); }
.rm { color: #9a2f25; font-size: 0.78rem; font-weight: 600; margin-left: auto; }
.line-price { font-size: 0.95rem; color: var(--green-900); }

.drawer-foot { padding: 18px 22px 24px; border-top: 1px solid #eee; background: #fbf9f4; display: grid; gap: 8px; }
.sum-row { display: flex; justify-content: space-between; font-size: 0.9rem; color: var(--muted); }
.sum-row.grand { font-size: 1.1rem; color: var(--green-900); padding-top: 6px; border-top: 1px solid #e6e0d2; margin-top: 4px; }
.checkout-btn { margin-top: 8px; width: 100%; background: var(--green-800); color: #fff; border-radius: 999px; padding: 13px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
.checkout-btn:hover { background: var(--green-700); }

.orders-list { display: grid; gap: 14px; }
.order-card { border: 1px solid #e7e2d5; border-radius: 14px; padding: 14px; display: grid; gap: 8px; }
.order-top { display: flex; justify-content: space-between; align-items: center; }
.status-pill { text-transform: capitalize; font-size: 0.74rem; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: #eaf4ec; color: #164f27; }
.status-pill.pending { background: #fef3d6; color: #8c5500; }
.status-pill.cancelled { background: #fce8e6; color: #9a2f25; }
.order-date { font-size: 0.78rem; color: var(--muted); }
.order-card ul { margin: 0; padding-left: 16px; font-size: 0.84rem; color: var(--ink); }
.order-foot { display: flex; justify-content: space-between; font-size: 0.84rem; padding-top: 8px; border-top: 1px solid #f0ece2; }

.toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 150; display: flex; align-items: center; gap: 10px; background: var(--green-900); color: #fff; padding: 12px 22px; border-radius: 999px; font-size: 0.88rem; font-weight: 600; box-shadow: 0 16px 36px rgba(0, 0, 0, 0.35); }
.toast svg { color: var(--gold-soft); }
.toast-enter-active, .toast-leave-active { transition: 0.3s var(--ease); }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translate(-50%, 16px); }

@media (max-width: 1024px) {
  .layout { grid-template-columns: 1fr; }
  .filters { position: fixed; z-index: 120; top: 0; bottom: 0; left: 0; width: min(320px, 88vw); border-radius: 0; border: 0; overflow-y: auto; transform: translateX(-100%); transition: transform 0.25s var(--ease); }
  .filters.open { transform: none; }
  .filters-close { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: #f4f1ea; }
  .filters-head { gap: 10px; }
  .filters-head h2 { margin-right: auto; }
  .filters-scrim { display: block; position: fixed; inset: 0; z-index: 110; background: rgba(10, 25, 15, 0.5); }
  .apply-btn { display: block; width: 100%; margin-top: 20px; padding: 12px; border-radius: 8px; background: var(--green-800); color: #fff; font-weight: 700; }
  .filter-toggle { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border: 1px solid #ddd6c6; border-radius: 8px; background: #fff; font-size: 0.84rem; font-weight: 600; }
  .trust { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 780px) {
      .nav-inner { flex-wrap: wrap; gap: 10px 12px; }
  .search-box { order: 3; max-width: none; width: 100%; flex: none; }
  .nav-act span { display: none; }
  .nav-act { padding: 8px; }
  .tb-left h1 { font-size: 1.3rem; }
  .sort-wrap span { display: none; }
  .view-toggle { display: none; }
  .product-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .product-grid.list .card { flex-direction: column; }
  .product-grid.list .card-media { width: 100%; }
  .actions { grid-template-columns: 1fr; }
}
@media (max-width: 480px) {
  .trust { grid-template-columns: 1fr; }
}

.brand-logo { display: flex; align-items: center; gap: 10px; }
.brand-text { display: grid; line-height: 1.1; }
.brand-text strong { font-family: var(--serif); font-size: 1.5rem; color: var(--green-900); letter-spacing: 0.04em; }
.brand-text em { font-style: normal; font-family: var(--serif); font-size: 0.72rem; letter-spacing: 0.22em; color: var(--green-800); }
.brand-text small { font-size: 0.64rem; color: var(--gold); margin-top: 3px; }
.cat-inner button:first-child { padding-left: 0; }
.cat-inner button:first-child.active::after { left: 0; }
.catalog-wrap { padding-top: 22px; scroll-margin-top: 120px; }
.product-grid { grid-template-columns: repeat(auto-fill, minmax(270px, 330px)); }
.toolbar { min-height: 44px; margin-bottom: 18px; }
.chips { margin-top: -4px; }
.tb-left h1 { line-height: 1; }
.count { line-height: 1; }
.filters { top: 124px; margin-top: 0; }
.layout { align-items: start; }
@media (max-width: 780px) {
  .brand-text small { display: none; }
  .product-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

.acct { position: relative; margin-right: 6px; }
.acct-btn { display: flex; align-items: center; gap: 8px; padding: 5px 10px 5px 5px; border: 1px solid #e3dcc9; border-radius: 999px; background: #fff; font-size: 0.86rem; font-weight: 600; color: var(--green-900); transition: 0.15s; }
.acct-btn:hover, .acct-btn[aria-expanded='true'] { border-color: var(--green-700); background: #f6f9f3; }
.avatar { width: 30px; height: 30px; border-radius: 50%; background: var(--green-800); color: #fff; display: grid; place-items: center; font-size: 0.85rem; font-weight: 700; flex: none; }
.avatar.lg { width: 40px; height: 40px; font-size: 1rem; }
.caret { transition: transform 0.2s; color: var(--muted); }
.caret.up { transform: rotate(180deg); }
.menu { position: absolute; right: 0; top: calc(100% + 10px); width: 260px; padding: 8px; background: #fff; border: 1px solid #e9e4d8; border-radius: 12px; box-shadow: 0 24px 48px -16px rgba(18, 48, 27, 0.35); z-index: 60; animation: pop 0.14s var(--ease); }
@keyframes pop { from { opacity: 0; transform: translateY(-6px); } }
.menu-head { display: flex; align-items: center; gap: 12px; padding: 10px 10px 12px; margin-bottom: 6px; border-bottom: 1px solid #f0ece2; }
.menu-head div { min-width: 0; display: grid; }
.menu-head strong { font-size: 0.92rem; color: var(--green-900); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.menu-head small { font-size: 0.78rem; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.menu > button, .menu > a { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px; border-radius: 8px; font-size: 0.9rem; font-weight: 500; color: var(--ink); text-align: left; }
.menu > button:hover, .menu > a:hover { background: #f4f1ea; }
.menu .danger { margin-top: 6px; border-top: 1px solid #f0ece2; border-radius: 0 0 8px 8px; padding-top: 14px; color: #9a2f25; font-weight: 600; }
.menu .danger:hover { background: #fcefed; }
.signin-btn { display: inline-flex; align-items: center; gap: 8px; margin-right: 6px; padding: 10px 18px; border-radius: 999px; background: var(--green-800); color: #fff; font-size: 0.88rem; font-weight: 700; transition: background 0.15s; }
.signin-btn:hover { background: var(--green-700); }
@media (max-width: 780px) { .acct-name, .caret { display: none; } .acct-btn { padding: 4px; } .signin-btn { padding: 9px 14px; } }
</style>
