<script setup lang="ts">
import type { StoreProduct } from '~/composables/useStore'

const { base } = useApi()
const { addToCart, toggleWishlist, isWishlisted, buyNow, resolveImage } = useStore()

const fallbackProducts: StoreProduct[] = [
  {
    _id: 'fallback-cardamom',
    name: 'Premium Cardamom',
    price: 1950,
    size: '250 g',
    category: 'Cardamom',
    origin: 'Vandiperiyar, Kerala',
    image: '/images/product_cardamom.webp',
    description: 'Single-estate bold green cardamom, Sortex cleaned for peak aroma.',
    stock: 50,
    active: true
  },
  {
    _id: 'fallback-pepper',
    name: 'Natural Black Pepper',
    price: 480,
    size: '250 g',
    category: 'Black Pepper',
    origin: 'High Ranges, Idukki',
    image: '/images/product_pepper.webp',
    description: 'Sun-dried Malabar pepper cultivated under shade in Idukki.',
    stock: 50,
    active: true
  },
  {
    _id: 'fallback-coffee',
    name: 'Estate Coffee Beans',
    price: 420,
    size: '250 g',
    category: 'Coffee',
    origin: 'Single Estate Roast',
    image: '/images/product_coffee.webp',
    description: 'High-elevation estate coffee with rich Idukki character.',
    stock: 50,
    active: true
  }
]

const products = ref<StoreProduct[]>(fallbackProducts)
const toast = ref('')
let timer: any

onMounted(async () => {
  try {
    const response = await fetch(`${base}/products`, { credentials: 'include' })
    if (response.ok) {
      const data = await response.json()
      if (Array.isArray(data) && data.length) {
        products.value = data.slice(0, 6)
      }
    }
  } catch {}
})

function notify(message: string) {
  toast.value = message
  clearTimeout(timer)
  timer = setTimeout(() => (toast.value = ''), 2400)
}

function handleAdd(product: StoreProduct) {
  if (product._id.startsWith('fallback-')) {
    navigateTo('/shop')
    return
  }
  const ok = addToCart(product, 1)
  notify(ok ? `${product.name} added to cart` : `${product.name} is out of stock or at max quantity`)
}

async function handleWishlist(product: StoreProduct) {
  const added = await toggleWishlist(product._id)
  notify(added ? `${product.name} saved to wishlist` : `Removed from wishlist`)
}

async function handleBuyNow(product: StoreProduct) {
  if (product._id.startsWith('fallback-')) {
    navigateTo('/shop')
    return
  }
  await buyNow(product)
}

const fmt = (n: number) => '₹' + Number(n).toLocaleString('en-IN')
</script>

<template>
  <section id="shop" class="shop">
    <div class="container">
      <header class="head" data-reveal>
        <div>
          <p class="eyebrow">TKC ESTATE STORE</p>
          <h2>From Our Plantation to Your Kitchen</h2>
          <p class="sub">Freshly harvested, graded, and packed directly at our Vandiperiyar estate.</p>
        </div>
        <NuxtLink to="/shop" class="btn btn-primary shop-all">
          Shop Now <Icon name="arrow" :size="16" />
        </NuxtLink>
      </header>

      <div class="grid">
        <article
          v-for="p in products"
          :key="p._id"
          class="prod"
          data-reveal
        >
          <div class="img-frame">
            <img loading="lazy" decoding="async" :src="resolveImage(p.image)" :alt="p.name" class="prod-img" />
            <span class="cat-badge">{{ p.category || 'Estate Spice' }}</span>
            <button
              class="wish-btn"
              :class="{ active: isWishlisted(p._id) }"
              :aria-label="isWishlisted(p._id) ? `Remove ${p.name} from wishlist` : `Save ${p.name} to wishlist`"
              @click="handleWishlist(p)"
            >
              <Icon :name="isWishlisted(p._id) ? 'heart-fill' : 'heart'" :size="18" />
            </button>
          </div>

          <div class="body">
            <div class="meta">
              <p class="origin">{{ p.origin }} · {{ p.size }}</p>
              <h3>{{ p.name }}</h3>
              <p v-if="p.description" class="desc">{{ p.description }}</p>
            </div>

            <div class="price-row">
              <p class="price">
                <b>{{ fmt(p.price) }}</b>
                <span> / {{ p.size }}</span>
              </p>
              <span class="stock" :class="{ low: p.stock > 0 && p.stock <= 5, out: p.stock < 1 }">
                {{ p.stock < 1 ? 'Out of stock' : p.stock <= 5 ? `Only ${p.stock} left` : 'In stock' }}
              </span>
            </div>

            <div class="actions">
              <button
                class="cart-btn"
                :disabled="p.stock < 1"
                @click="handleAdd(p)"
              >
                <Icon name="cart" :size="17" /> Add to Cart
              </button>
              <button
                class="buy-btn"
                :disabled="p.stock < 1"
                @click="handleBuyNow(p)"
              >
                <Icon name="zap" :size="16" /> Buy Now
              </button>
            </div>
          </div>
        </article>
      </div>

      <div class="bottom-cta" data-reveal>
        <NuxtLink to="/shop" class="btn btn-ghost">
          Explore Full Storefront, Filters &amp; Wishlist <Icon name="arrow" :size="16" />
        </NuxtLink>
      </div>
    </div>

    <Transition name="toast">
      <div v-if="toast" class="toast" role="status">
        <Icon name="check" :size="18" />
        <span>{{ toast }}</span>
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.shop {
  padding: 100px 0 110px;
  background: var(--cream);
}

.head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 44px;
  flex-wrap: wrap;
}

.head .eyebrow { margin-bottom: 12px; }
.head h2 {
  font-size: clamp(2rem, 3.4vw, 2.9rem);
  font-weight: 500;
  color: var(--green-900);
}
.sub {
  margin-top: 10px;
  color: var(--muted);
  font-size: 0.98rem;
}

.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
}

.prod {
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  background: #ffffff;
  border: 1px solid rgba(28, 74, 42, 0.12);
  box-shadow: 0 14px 34px -18px rgba(18, 48, 27, 0.22);
  overflow: hidden;
  transition: transform 0.35s var(--ease), box-shadow 0.35s var(--ease);
}

.prod:hover {
  transform: translateY(-5px);
  box-shadow: 0 24px 44px -18px rgba(18, 48, 27, 0.3);
}

.img-frame {
  position: relative;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  background: #e9e1cf;
}

.prod-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.8s var(--ease);
}

.prod:hover .prod-img { transform: scale(1.06); }

.cat-badge {
  position: absolute;
  left: 14px;
  bottom: 14px;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(18, 48, 27, 0.84);
  color: var(--gold-soft);
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.wish-btn {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.92);
  color: var(--muted);
  display: grid;
  place-items: center;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.16);
  transition: transform 0.25s var(--ease), color 0.25s;
}
.wish-btn:hover { transform: scale(1.08); color: #c0392b; }
.wish-btn.active { color: #c0392b; }

.body {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 18px 20px 20px;
  gap: 14px;
}

.origin {
  font-size: 0.76rem;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.12em;
  margin-bottom: 4px;
}

.meta h3 {
  font-family: var(--serif);
  font-size: 1.24rem;
  font-weight: 600;
  color: var(--green-900);
}

.desc {
  margin-top: 8px;
  font-size: 0.88rem;
  color: var(--muted);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.price-row {
  margin-top: auto;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid rgba(28, 74, 42, 0.08);
}

.price { font-size: 0.86rem; color: var(--muted); }
.price b { font-family: var(--serif); font-size: 1.4rem; font-weight: 600; color: var(--green-900); }

.stock {
  font-size: 0.74rem;
  font-weight: 600;
  color: #1c6b36;
  background: #e6f4ea;
  padding: 3px 9px;
  border-radius: 999px;
}
.stock.low { color: #9a6000; background: #fef3d6; }
.stock.out { color: #9a2f25; background: #fce8e6; }

.actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.cart-btn, .buy-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 11px 12px;
  border-radius: 12px;
  font-size: 0.86rem;
  font-weight: 700;
  transition: transform 0.25s var(--ease), background 0.25s;
}

.cart-btn {
  background: #f4eee2;
  color: var(--green-900);
  border: 1px solid rgba(28, 74, 42, 0.18);
}
.cart-btn:hover:not(:disabled) { background: #eadfc9; }

.buy-btn {
  background: var(--green-800);
  color: #fff;
}
.buy-btn:hover:not(:disabled) { background: var(--green-700); }
.cart-btn:disabled, .buy-btn:disabled { opacity: 0.45; cursor: not-allowed; }

.bottom-cta {
  margin-top: 40px;
  text-align: center;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 32px;
  transform: translateX(-50%);
  z-index: 120;
  display: flex;
  align-items: center;
  gap: 10px;
  background: var(--green-900);
  color: #fff;
  padding: 13px 24px;
  border-radius: 999px;
  font-size: 0.9rem;
  font-weight: 500;
  box-shadow: 0 20px 45px -10px rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.2);
}
.toast svg { color: var(--gold-soft); }
.toast-enter-active, .toast-leave-active { transition: 0.35s var(--ease); }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translate(-50%, 16px); }

@media (max-width: 1024px) {
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  .shop { padding: 70px 0 80px; }
  .grid { grid-template-columns: 1fr; }
}
</style>
