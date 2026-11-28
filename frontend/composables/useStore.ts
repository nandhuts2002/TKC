export interface StoreProduct {
  _id: string
  name: string
  price: number
  size: string
  category: string
  origin: string
  image: string
  description: string
  stock: number
  active?: boolean
}

export interface CartItem {
  product: string
  name: string
  price: number
  size: string
  image: string
  quantity: number
  stock?: number
}

export interface SavedAddress {
  name: string
  phone: string
  address: string
  city: string
  state: string
  pincode: string
}

export interface StoreUser {
  id: string
  name: string
  email: string
  role: 'customer' | 'admin'
  emailVerified?: boolean
  wishlist?: string[]
  address?: SavedAddress | null
}

const CART_KEY = 'tkc-cart'
const WISHLIST_KEY = 'tkc-wishlist'
const BUYNOW_KEY = 'tkc-buy-now'

export function useStore() {
  const { base, uploadBase } = useApi()
  const router = useRouter()

  const user = useState<StoreUser | null>('tkc-user', () => null)
  const authChecked = useState<boolean>('tkc-auth-checked', () => false)
  const cart = useState<CartItem[]>('tkc-cart-items', () => [])
  const wishlist = useState<string[]>('tkc-wishlist-ids', () => [])
  const hydrated = useState<boolean>('tkc-store-hydrated', () => false)

  const cartCount = computed(() => cart.value.reduce((sum, item) => sum + item.quantity, 0))
  const cartSubtotal = computed(() => cart.value.reduce((sum, item) => sum + item.price * item.quantity, 0))
  const wishlistCount = computed(() => wishlist.value.length)

  function resolveImage(image?: string): string {
    if (!image) return asset('/images/product_cardamom.webp')
    if (image.startsWith('/uploads/')) return `${uploadBase}${image}`
    if (/^https?:\/\//i.test(image)) return image
    return asset(image)
  }

  function saveCart() {
    if (!import.meta.client) return
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart.value))
    } catch {}
  }

  function saveWishlist() {
    if (!import.meta.client) return
    try {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist.value))
    } catch {}
  }

  async function fetchMe(force = false): Promise<StoreUser | null> {
    if (!import.meta.client) return null
    if (authChecked.value && !force) return user.value
    try {
      const response = await fetch(`${base}/auth/me`, { credentials: 'include' })
      if (response.ok) {
        const data = await response.json()
        user.value = data.user || null
        if (user.value && wishlist.value.length) {
          const sync = await fetch(`${base}/auth/wishlist/sync`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ productIds: wishlist.value })
          })
          if (sync.ok) {
            const syncData = await sync.json()
            wishlist.value = syncData.wishlist || wishlist.value
            saveWishlist()
          }
        } else if (user.value?.wishlist?.length) {
          wishlist.value = Array.from(new Set([...wishlist.value, ...user.value.wishlist]))
          saveWishlist()
        }
      } else {
        user.value = null
      }
    } catch {
      user.value = null
    } finally {
      authChecked.value = true
    }
    return user.value
  }

  async function initStore() {
    if (!import.meta.client) return
    if (!hydrated.value) {
      try {
        const storedCart = JSON.parse(localStorage.getItem(CART_KEY) || '[]')
        if (Array.isArray(storedCart)) cart.value = storedCart
      } catch {}
      try {
        const storedWish = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]')
        if (Array.isArray(storedWish)) wishlist.value = storedWish.map(String)
      } catch {}
      hydrated.value = true
    }
    await fetchMe()
  }

  function addToCart(product: StoreProduct, qty = 1): boolean {
    if (product.stock < 1) return false
    const existing = cart.value.find((item) => item.product === product._id)
    if (existing) {
      const maxStock = product.stock || existing.stock || 99
      if (existing.quantity >= maxStock) return false
      existing.quantity = Math.min(maxStock, existing.quantity + qty)
      existing.price = product.price
      existing.stock = product.stock
    } else {
      cart.value.push({
        product: product._id,
        name: product.name,
        price: product.price,
        size: product.size || '',
        image: product.image || '',
        quantity: Math.min(qty, product.stock || qty),
        stock: product.stock
      })
    }
    saveCart()
    return true
  }

  function updateQty(productId: string, quantity: number) {
    const item = cart.value.find((i) => i.product === productId)
    if (!item) return
    if (quantity <= 0) {
      removeFromCart(productId)
      return
    }
    const maxStock = item.stock ?? 99
    item.quantity = Math.min(quantity, maxStock)
    saveCart()
  }

  function removeFromCart(productId: string) {
    cart.value = cart.value.filter((item) => item.product !== productId)
    saveCart()
  }

  function clearCart() {
    cart.value = []
    saveCart()
  }

  function isWishlisted(productId: string): boolean {
    return wishlist.value.includes(productId)
  }

  async function toggleWishlist(productId: string): Promise<boolean> {
    const exists = wishlist.value.includes(productId)
    if (exists) {
      wishlist.value = wishlist.value.filter((id) => id !== productId)
    } else {
      wishlist.value = [...wishlist.value, productId]
    }
    saveWishlist()

    if (user.value) {
      try {
        const response = await fetch(`${base}/auth/wishlist/toggle`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId })
        })
        if (response.ok) {
          const data = await response.json()
          wishlist.value = data.wishlist || wishlist.value
          saveWishlist()
        }
      } catch {}
    }

    return !exists
  }

  async function buyNow(product: StoreProduct) {
    if (product.stock < 1) return
    if (import.meta.client) {
      try {
        localStorage.setItem(
          BUYNOW_KEY,
          JSON.stringify([
            {
              product: product._id,
              name: product.name,
              price: product.price,
              size: product.size || '',
              image: product.image || '',
              quantity: 1,
              stock: product.stock
            }
          ])
        )
      } catch {}
    }

    const currentUser = await fetchMe()
    if (!currentUser) {
      await router.push(`/login?redirect=${encodeURIComponent('/checkout?mode=buynow')}`)
      return
    }
    await router.push('/checkout?mode=buynow')
  }

  function getBuyNowItems(): CartItem[] {
    if (!import.meta.client) return []
    try {
      const parsed = JSON.parse(localStorage.getItem(BUYNOW_KEY) || '[]')
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  function clearBuyNow() {
    if (!import.meta.client) return
    try {
      localStorage.removeItem(BUYNOW_KEY)
    } catch {}
  }

  async function logout() {
    try {
      await fetch(`${base}/auth/logout`, { method: 'POST', credentials: 'include' })
    } catch {}
    user.value = null
    authChecked.value = true
  }

  return {
    user,
    cart,
    wishlist,
    cartCount,
    cartSubtotal,
    wishlistCount,
    resolveImage,
    initStore,
    fetchMe,
    addToCart,
    updateQty,
    removeFromCart,
    clearCart,
    isWishlisted,
    toggleWishlist,
    buyNow,
    getBuyNowItems,
    clearBuyNow,
    logout
  }
}
