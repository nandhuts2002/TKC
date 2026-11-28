<script setup lang="ts">
const { base, uploadBase } = useApi()
const router = useRouter()
const store = useStore()

type Tab = 'overview' | 'orders' | 'products' | 'gallery' | 'landing'
const tab = ref<Tab>('overview')
const ready = ref(false)
const products = ref<any[]>([])
const gallery = ref<any[]>([])
const landing = ref<any[]>([])
const orders = ref<any[]>([])
const busy = ref(false)
const error = ref('')

const TITLES: Record<Tab, string> = {
  overview: 'Overview',
  orders: 'Orders',
  products: 'Products',
  gallery: 'Gallery',
  landing: 'Landing content'
}
const NAV: { key: Tab; label: string; icon: string }[] = [
  { key: 'overview', label: 'Overview', icon: 'grid' },
  { key: 'orders', label: 'Orders', icon: 'bag' },
  { key: 'products', label: 'Products', icon: 'box' },
  { key: 'gallery', label: 'Gallery', icon: 'image' },
  { key: 'landing', label: 'Landing content', icon: 'page' }
]

const productForm = ref({ name: '', price: '', size: '250 g', category: 'Cardamom', origin: 'Vandiperiyar, Kerala', image: '', description: '', stock: '50', active: true })
const galleryForm = ref({ title: '', caption: '', image: '', group: 'Plantation', active: true })
const landingForm = ref({ section: 'hero', title: '', subtitle: '', body: '', image: '', ctaLabel: '', ctaUrl: '' })

async function api(path: string, options: RequestInit = {}) {
  const response = await fetch(`${base}${path}`, { ...options, credentials: 'include', headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message || 'Request failed')
  return data
}

async function refresh() {
  error.value = ''
  try {
    const jobs: Promise<void>[] = []
    // Orders and products feed the overview and the pending badge, so keep them fresh everywhere.
    if (['overview', 'orders', 'products'].includes(tab.value) || !orders.value.length) {
      jobs.push(api('/orders/admin/all').then((d) => { orders.value = d }))
    }
    if (['overview', 'products'].includes(tab.value)) jobs.push(api('/products/admin/all').then((d) => { products.value = d }))
    if (tab.value === 'gallery') jobs.push(api('/content/gallery/admin/all').then((d) => { gallery.value = d }))
    if (tab.value === 'landing') jobs.push(api('/content/landing').then((d) => { landing.value = d }))
    await Promise.all(jobs)
  } catch (e: any) { error.value = e.message }
}

async function upload(event: Event, target: 'product' | 'gallery' | 'landing') {
  const input = event.target as HTMLInputElement
  if (!input.files?.[0]) return
  busy.value = true
  try {
    const form = new FormData()
    form.append('image', input.files[0])
    const response = await fetch(`${base}/content/upload`, { method: 'POST', credentials: 'include', body: form })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message)
    if (target === 'product') productForm.value.image = data.url
    if (target === 'gallery') galleryForm.value.image = data.url
    if (target === 'landing') landingForm.value.image = data.url
  } catch (e: any) { error.value = e.message }
  finally { busy.value = false }
}
function imageUrl(image: string) { return image?.startsWith('/uploads/') ? `${uploadBase}${image}` : image }

async function saveProduct() {
  busy.value = true; error.value = ''
  try {
    await api('/products', { method: 'POST', body: JSON.stringify({ ...productForm.value, price: Number(productForm.value.price), stock: Number(productForm.value.stock) }) })
    productForm.value = { name: '', price: '', size: '250 g', category: 'Cardamom', origin: 'Vandiperiyar, Kerala', image: '', description: '', stock: '50', active: true }
    await refresh()
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
async function deleteProduct(id: string) { if (confirm('Delete this product?')) { await api(`/products/${id}`, { method: 'DELETE' }); await refresh() } }
async function saveGallery() {
  busy.value = true; error.value = ''
  try { await api('/content/gallery', { method: 'POST', body: JSON.stringify(galleryForm.value) }); galleryForm.value = { title: '', caption: '', image: '', group: 'Plantation', active: true }; await refresh() }
  catch (e: any) { error.value = e.message } finally { busy.value = false }
}
async function deleteGallery(id: string) { if (confirm('Delete this gallery item?')) { await api(`/content/gallery/${id}`, { method: 'DELETE' }); await refresh() } }
async function saveLanding() {
  busy.value = true; error.value = ''
  try { await api(`/content/landing/${landingForm.value.section}`, { method: 'PUT', body: JSON.stringify(landingForm.value) }); await refresh() }
  catch (e: any) { error.value = e.message } finally { busy.value = false }
}
function editLanding(item: any) {
  landingForm.value = { section: item.section, title: item.title || '', subtitle: item.subtitle || '', body: item.body || '', image: item.image || '', ctaLabel: item.ctaLabel || '', ctaUrl: item.ctaUrl || '' }
}

/* ------------------------------------------------------------------ orders */
const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'] as const
const PIPELINE = ['pending', 'confirmed', 'shipped', 'delivered'] as const
const NEXT: Record<string, string> = { pending: 'confirmed', confirmed: 'shipped', shipped: 'delivered' }

const search = ref('')
const statusFilter = ref<'all' | (typeof STATUSES)[number]>('all')
const payFilter = ref<'all' | 'razorpay' | 'cod'>('all')
const range = ref<'all' | 'today' | '7' | '30'>('all')
const visible = ref(15)
const selectedId = ref<string | null>(null)
const updating = ref(false)

const fmt = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN')
const shortId = (o: any) => String(o._id).slice(-6).toUpperCase()
const dateOnly = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
const timeOnly = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
const dateTime = (d: string) => `${dateOnly(d)}, ${timeOnly(d)}`
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function inRange(o: any) {
  if (range.value === 'all') return true
  const created = new Date(o.createdAt).getTime()
  const start = new Date()
  if (range.value === 'today') { start.setHours(0, 0, 0, 0) }
  else start.setTime(Date.now() - Number(range.value) * 86400000)
  return created >= start.getTime()
}

const baseFiltered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return orders.value.filter((o) => {
    if (payFilter.value !== 'all' && (o.payment?.method || 'cod') !== payFilter.value) return false
    if (!inRange(o)) return false
    if (!q) return true
    const hay = [shortId(o), o.user?.name, o.user?.email, o.shipping?.name, o.shipping?.phone, o.shipping?.city, o.payment?.razorpayPaymentId, ...(o.items || []).map((i: any) => i.name)]
      .filter(Boolean).join(' ').toLowerCase()
    return hay.includes(q)
  })
})
const statusCounts = computed(() => {
  const c: Record<string, number> = { all: baseFiltered.value.length }
  for (const s of STATUSES) c[s] = baseFiltered.value.filter((o) => o.status === s).length
  return c
})
const filteredOrders = computed(() => baseFiltered.value.filter((o) => statusFilter.value === 'all' || o.status === statusFilter.value))
const shownOrders = computed(() => filteredOrders.value.slice(0, visible.value))
const filteredTotal = computed(() => filteredOrders.value.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0))
watch([search, statusFilter, payFilter, range], () => { visible.value = 15 })

const selected = computed(() => orders.value.find((o) => o._id === selectedId.value) || null)
const pendingCount = computed(() => orders.value.filter((o) => o.status === 'pending').length)

function historyOf(o: any): { status: string; at: string; note?: string }[] {
  if (o.statusHistory?.length) return [...o.statusHistory].reverse()
  return [{ status: o.status, at: o.createdAt, note: 'Order placed' }]
}
function stepState(o: any, step: string) {
  if (o.status === 'cancelled') return 'idle'
  const cur = PIPELINE.indexOf(o.status)
  const idx = PIPELINE.indexOf(step as any)
  return idx < cur ? 'done' : idx === cur ? 'current' : 'idle'
}
function stepTime(o: any, step: string) {
  const h = (o.statusHistory || []).find((e: any) => e.status === step)
  if (h) return dateTime(h.at)
  // Orders created before history tracking only know when they were placed, in their current status.
  return !o.statusHistory?.length && step === o.status ? dateTime(o.createdAt) : ''
}

async function setStatus(order: any, status: string) {
  if (status === 'cancelled' && !confirm(`Cancel order #${shortId(order)}? This can't be undone from here.`)) return
  updating.value = true; error.value = ''
  try {
    const updated = await api(`/orders/admin/${order._id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
    const i = orders.value.findIndex((o) => o._id === order._id)
    if (i >= 0) orders.value[i] = { ...orders.value[i], ...updated, user: updated.user || orders.value[i].user }
  } catch (e: any) { error.value = e.message } finally { updating.value = false }
}

function exportCsv() {
  const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const rows = [['Order', 'Date', 'Customer', 'Email', 'Phone', 'City', 'State', 'Pincode', 'Items', 'Payment', 'Payment status', 'Subtotal', 'Shipping', 'Total', 'Status']]
  for (const o of filteredOrders.value) {
    rows.push([shortId(o), dateTime(o.createdAt), o.user?.name || o.shipping?.name, o.user?.email, o.shipping?.phone, o.shipping?.city, o.shipping?.state, o.shipping?.pincode,
      (o.items || []).map((i: any) => `${i.name} x${i.quantity}`).join('; '), o.payment?.method, o.payment?.status, o.subtotal, o.shippingFee, o.total, o.status])
  }
  const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `tkc-orders-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

/* ---------------------------------------------------------------- overview */
const liveOrders = computed(() => orders.value.filter((o) => o.status !== 'cancelled'))
const sales = computed(() => liveOrders.value.reduce((s, o) => s + o.total, 0))
const todayOrders = computed(() => orders.value.filter((o) => new Date(o.createdAt).toDateString() === new Date().toDateString()).length)
const avgOrder = computed(() => (liveOrders.value.length ? Math.round(sales.value / liveOrders.value.length) : 0))
const lowStock = computed(() => products.value.filter((p) => p.active && p.stock <= 5))
const recent = computed(() => orders.value.slice(0, 6))
const week = computed(() => {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i))
    return { label: d.toLocaleDateString('en-IN', { weekday: 'short' }), key: d.toDateString(), total: 0 }
  })
  for (const o of liveOrders.value) {
    const day = days.find((d) => d.key === new Date(o.createdAt).toDateString())
    if (day) day.total += o.total
  }
  const max = Math.max(1, ...days.map((d) => d.total))
  return days.map((d) => ({ ...d, pct: Math.round((d.total / max) * 100) }))
})

function openOrder(o: any) { selectedId.value = o._id }
function gotoOrders(status: 'all' | (typeof STATUSES)[number] = 'all') { statusFilter.value = status; tab.value = 'orders' }

async function logout() { await store.logout(); await router.push('/') }
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') selectedId.value = null }

watch(tab, () => { selectedId.value = null; refresh() })
onMounted(async () => {
  document.addEventListener('keydown', onKey)
  try {
    const response = await fetch(`${base}/auth/me`, { credentials: 'include' })
    const data = await response.json()
    if (response.status === 401 || data.user?.role !== 'admin') return router.replace('/login?redirect=/admin')
    ready.value = true
    await refresh()
  } catch { await router.replace('/login') }
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <main v-if="ready" class="admin">
    <aside class="side">
      <NuxtLink to="/" class="side-brand" aria-label="TKC Plantations">
        <Logo light :height="52" />
        <span><strong>TKC</strong><em>ADMIN</em></span>
      </NuxtLink>

      <nav aria-label="Admin sections">
        <button v-for="n in NAV" :key="n.key" :class="{ on: tab === n.key }" @click="tab = n.key">
          <Icon :name="n.icon" :size="19" />
          <span>{{ n.label }}</span>
          <b v-if="n.key === 'orders' && pendingCount" class="pill">{{ pendingCount }}</b>
        </button>
      </nav>

      <div class="side-foot">
        <NuxtLink to="/" target="_blank" class="foot-link"><Icon name="external" :size="17" /> View website</NuxtLink>
        <button class="foot-link out" @click="logout"><Icon name="logout" :size="17" /> Sign out</button>
      </div>
    </aside>

    <section class="content">
      <header class="page-head">
        <div>
          <p class="eyebrow">TKC Admin</p>
          <h1>{{ TITLES[tab] }}</h1>
        </div>
        <button v-if="tab === 'orders'" class="btn ghost" :disabled="!filteredOrders.length" @click="exportCsv"><Icon name="download" :size="17" /> Export CSV</button>
      </header>

      <p v-if="error" class="alert" role="alert">{{ error }}</p>

      <!-- ============================ OVERVIEW ============================ -->
      <template v-if="tab === 'overview'">
        <div class="stats">
          <article class="stat"><span class="stat-ic"><Icon name="rupee" :size="20" /></span><div><small>Total sales</small><strong>{{ fmt(sales) }}</strong><em>{{ liveOrders.length }} active orders</em></div></article>
          <article class="stat"><span class="stat-ic"><Icon name="bag" :size="20" /></span><div><small>Orders today</small><strong>{{ todayOrders }}</strong><em>{{ orders.length }} all time</em></div></article>
          <button class="stat link" @click="gotoOrders('pending')"><span class="stat-ic warn"><Icon name="clock" :size="20" /></span><div><small>Awaiting action</small><strong>{{ pendingCount }}</strong><em>pending orders</em></div></button>
          <article class="stat"><span class="stat-ic"><Icon name="award" :size="20" /></span><div><small>Average order</small><strong>{{ fmt(avgOrder) }}</strong><em>per active order</em></div></article>
        </div>

        <div class="two">
          <section class="card">
            <header class="card-head"><h2>Sales — last 7 days</h2></header>
            <div class="bars">
              <div v-for="d in week" :key="d.key" class="bar-col" :title="`${d.label}: ${fmt(d.total)}`">
                <span class="bar-val">{{ d.total ? fmt(d.total) : '' }}</span>
                <div class="bar-track"><i :style="{ height: Math.max(d.pct, d.total ? 6 : 0) + '%' }" /></div>
                <small>{{ d.label }}</small>
              </div>
            </div>
          </section>

          <section class="card">
            <header class="card-head"><h2>Low stock</h2><button class="link-btn" @click="tab = 'products'">Manage</button></header>
            <p v-if="!lowStock.length" class="muted pad">All active products are well stocked.</p>
            <ul v-else class="mini-list">
              <li v-for="p in lowStock" :key="p._id"><span>{{ p.name }} <small>{{ p.size }}</small></span><b :class="p.stock < 1 ? 'bad' : 'warn'">{{ p.stock < 1 ? 'Out of stock' : `${p.stock} left` }}</b></li>
            </ul>
          </section>
        </div>

        <section class="card">
          <header class="card-head"><h2>Recent orders</h2><button class="link-btn" @click="gotoOrders()">View all orders</button></header>
          <p v-if="!recent.length" class="muted pad">No orders yet. They’ll appear here as soon as customers check out.</p>
          <table v-else class="tbl">
            <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th /></tr></thead>
            <tbody>
              <tr v-for="o in recent" :key="o._id" class="click" @click="selectedId = o._id; tab = 'orders'">
                <td><b>#{{ shortId(o) }}</b><small>{{ dateTime(o.createdAt) }}</small></td>
                <td>{{ o.user?.name || o.shipping?.name }}<small>{{ o.shipping?.city }}, {{ o.shipping?.state }}</small></td>
                <td><b>{{ fmt(o.total) }}</b></td>
                <td><span class="badge" :class="o.status">{{ cap(o.status) }}</span></td>
                <td class="chev"><Icon name="arrow" :size="16" /></td>
              </tr>
            </tbody>
          </table>
        </section>
      </template>

      <!-- ============================= ORDERS ============================= -->
      <template v-if="tab === 'orders'">
        <div class="tabs-row" role="tablist">
          <button v-for="s in ['all', ...STATUSES]" :key="s" role="tab" :aria-selected="statusFilter === s" :class="{ on: statusFilter === s }" @click="statusFilter = s as any">
            {{ s === 'all' ? 'All orders' : cap(s) }} <b>{{ statusCounts[s] ?? 0 }}</b>
          </button>
        </div>

        <div class="filters">
          <label class="search"><Icon name="search" :size="17" /><input v-model="search" type="search" placeholder="Search order ID, customer, phone, city, product…" /></label>
          <select v-model="range" aria-label="Date range">
            <option value="all">All time</option><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
          </select>
          <select v-model="payFilter" aria-label="Payment method">
            <option value="all">All payments</option><option value="razorpay">Razorpay</option><option value="cod">Cash on delivery</option>
          </select>
        </div>

        <section class="card flush">
          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Payment</th><th class="r">Total</th><th>Status</th></tr></thead>
              <tbody>
                <tr v-for="o in shownOrders" :key="o._id" class="click" :class="{ active: selectedId === o._id }" @click="openOrder(o)">
                  <td><b>#{{ shortId(o) }}</b><small>{{ dateOnly(o.createdAt) }} · {{ timeOnly(o.createdAt) }}</small></td>
                  <td><b>{{ o.user?.name || o.shipping?.name || 'Customer' }}</b><small>{{ o.shipping?.city }}, {{ o.shipping?.state }}</small></td>
                  <td>
                    <div class="thumbs">
                      <img v-for="it in (o.items || []).slice(0, 3)" :key="it.product" :src="imageUrl(it.image)" :alt="it.name" @error="($event.target as HTMLImageElement).style.visibility = 'hidden'" />
                      <span>{{ (o.items || []).reduce((s: number, i: any) => s + i.quantity, 0) }} item{{ (o.items || []).reduce((s: number, i: any) => s + i.quantity, 0) === 1 ? '' : 's' }}</span>
                    </div>
                  </td>
                  <td><b class="uc">{{ o.payment?.method || 'cod' }}</b><small><i class="dot" :class="o.payment?.status" /> {{ cap(o.payment?.status || 'pending') }}</small></td>
                  <td class="r"><b>{{ fmt(o.total) }}</b></td>
                  <td><span class="badge" :class="o.status">{{ cap(o.status) }}</span></td>
                </tr>
                <tr v-if="!shownOrders.length"><td colspan="6" class="empty">
                  <strong>{{ orders.length ? 'No orders match these filters' : 'No orders yet' }}</strong>
                  <span>{{ orders.length ? 'Try a different status, date range or search.' : 'Orders will show up here when customers check out.' }}</span>
                </td></tr>
              </tbody>
            </table>
          </div>
          <footer v-if="filteredOrders.length" class="tbl-foot">
            <span>Showing {{ shownOrders.length }} of {{ filteredOrders.length }} orders · <b>{{ fmt(filteredTotal) }}</b> excluding cancelled</span>
            <button v-if="visible < filteredOrders.length" class="link-btn" @click="visible += 15">Load more</button>
          </footer>
        </section>
      </template>

      <!-- ============================ PRODUCTS ============================ -->
      <template v-if="tab === 'products'">
        <section class="card">
          <header class="card-head"><h2>Add product</h2></header>
          <form class="form" @submit.prevent="saveProduct">
            <label>Name<input v-model="productForm.name" required /></label>
            <label>Price (₹)<input v-model="productForm.price" type="number" min="0" required /></label>
            <label>Size<input v-model="productForm.size" /></label>
            <label>Category<input v-model="productForm.category" /></label>
            <label>Origin<input v-model="productForm.origin" /></label>
            <label>Stock<input v-model="productForm.stock" type="number" min="0" /></label>
            <label class="wide">Description<textarea v-model="productForm.description" /></label>
            <label class="wide">Product image<input type="file" accept="image/*" @change="upload($event, 'product')" /><span v-if="productForm.image" class="url">{{ productForm.image }}</span></label>
            <label class="check"><input v-model="productForm.active" type="checkbox" /> Visible in store</label>
            <button class="btn primary" :disabled="busy">{{ busy ? 'Saving…' : 'Add product' }}</button>
          </form>
        </section>

        <section class="card flush">
          <div class="tbl-wrap">
            <table class="tbl">
              <thead><tr><th>Product</th><th>Price</th><th>Stock</th><th>Status</th><th /></tr></thead>
              <tbody>
                <tr v-for="product in products" :key="product._id">
                  <td><div class="prod"><img v-if="product.image" :src="imageUrl(product.image)" alt="" /><div><b>{{ product.name }}</b><small>{{ product.category }} · {{ product.size }}</small></div></div></td>
                  <td><b>{{ fmt(product.price) }}</b></td>
                  <td><span class="badge" :class="product.stock < 1 ? 'cancelled' : product.stock <= 5 ? 'pending' : 'delivered'">{{ product.stock < 1 ? 'Out of stock' : product.stock <= 5 ? `${product.stock} left` : `${product.stock} in stock` }}</span></td>
                  <td><span class="badge" :class="product.active ? 'confirmed' : 'idle'">{{ product.active ? 'Active' : 'Hidden' }}</span></td>
                  <td class="r"><button class="link-btn danger" @click="deleteProduct(product._id)">Delete</button></td>
                </tr>
                <tr v-if="!products.length"><td colspan="5" class="empty"><strong>No products yet</strong><span>Add your first product above.</span></td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>

      <!-- ============================= GALLERY ============================ -->
      <template v-if="tab === 'gallery'">
        <section class="card">
          <header class="card-head"><h2>Add gallery item</h2></header>
          <form class="form" @submit.prevent="saveGallery">
            <label>Title<input v-model="galleryForm.title" required /></label>
            <label>Group<select v-model="galleryForm.group"><option>Plantation</option><option>Machinery</option></select></label>
            <label class="wide">Caption<textarea v-model="galleryForm.caption" /></label>
            <label class="wide">Image<input type="file" accept="image/*" @change="upload($event, 'gallery')" /><span v-if="galleryForm.image" class="url">{{ galleryForm.image }}</span></label>
            <label class="check"><input v-model="galleryForm.active" type="checkbox" /> Visible on site</label>
            <button class="btn primary" :disabled="busy || !galleryForm.image">Add to gallery</button>
          </form>
        </section>
        <div class="gallery-grid">
          <article v-for="item in gallery" :key="item._id" class="g-card">
            <img :src="imageUrl(item.image)" :alt="item.title" />
            <div><b>{{ item.title }}</b><small>{{ item.group }}</small><button class="link-btn danger" @click="deleteGallery(item._id)">Delete</button></div>
          </article>
        </div>
      </template>

      <!-- ============================= LANDING ============================ -->
      <template v-if="tab === 'landing'">
        <div class="landing-layout">
          <section class="card">
            <header class="card-head"><h2>Edit landing section</h2></header>
            <form class="form" @submit.prevent="saveLanding">
              <label>Section<select v-model="landingForm.section"><option value="hero">Hero</option><option value="story">Story</option><option value="processing">Processing</option><option value="commitment">Commitment</option></select></label>
              <label>Title<input v-model="landingForm.title" /></label>
              <label>Subtitle<input v-model="landingForm.subtitle" /></label>
              <label>CTA label<input v-model="landingForm.ctaLabel" /></label>
              <label>CTA URL<input v-model="landingForm.ctaUrl" /></label>
              <label class="wide">Body<textarea v-model="landingForm.body" /></label>
              <label class="wide">Section image<input type="file" accept="image/*" @change="upload($event, 'landing')" /><span v-if="landingForm.image" class="url">{{ landingForm.image }}</span></label>
              <button class="btn primary">Save landing content</button>
            </form>
          </section>
          <div class="section-list">
            <button v-for="item in landing" :key="item._id" @click="editLanding(item)"><b>{{ item.section }}</b><span>{{ item.title || 'Untitled' }}</span></button>
          </div>
        </div>
      </template>
    </section>

    <!-- ========================= ORDER DETAIL PANEL ========================= -->
    <Transition name="fade">
      <div v-if="selected" class="scrim" @click.self="selectedId = null">
        <aside class="detail" role="dialog" aria-modal="true" :aria-label="`Order ${shortId(selected)}`">
          <header class="d-head">
            <div>
              <p class="eyebrow">Order</p>
              <h2>#{{ shortId(selected) }}</h2>
              <small>Placed {{ dateTime(selected.createdAt) }}</small>
            </div>
            <div class="d-head-r">
              <span class="badge lg" :class="selected.status">{{ cap(selected.status) }}</span>
              <button class="x" aria-label="Close" @click="selectedId = null"><Icon name="close" :size="20" /></button>
            </div>
          </header>

          <div class="d-body" data-lenis-prevent>
            <!-- progress -->
            <section class="d-sec">
              <div v-if="selected.status === 'cancelled'" class="cancelled-note"><Icon name="close" :size="18" /> This order was cancelled.</div>
              <ol v-else class="steps">
                <li v-for="s in PIPELINE" :key="s" :class="stepState(selected, s)">
                  <span class="s-dot"><Icon v-if="stepState(selected, s) === 'done'" name="check" :size="13" /></span>
                  <b>{{ cap(s) }}</b>
                  <small>{{ stepTime(selected, s) }}</small>
                </li>
              </ol>

              <div class="actions">
                <button v-if="NEXT[selected.status]" class="btn primary" :disabled="updating" @click="setStatus(selected, NEXT[selected.status])">
                  {{ updating ? 'Updating…' : `Mark as ${NEXT[selected.status]}` }} <Icon name="arrow" :size="16" />
                </button>
                <button v-if="selected.status !== 'cancelled' && selected.status !== 'delivered'" class="btn ghost danger" :disabled="updating" @click="setStatus(selected, 'cancelled')">Cancel order</button>
                <button v-if="selected.status === 'cancelled'" class="btn ghost" :disabled="updating" @click="setStatus(selected, 'pending')">Reopen order</button>
              </div>
            </section>

            <!-- items -->
            <section class="d-sec">
              <h3>Items</h3>
              <ul class="lines">
                <li v-for="it in selected.items" :key="it.product">
                  <img :src="imageUrl(it.image)" :alt="it.name" @error="($event.target as HTMLImageElement).style.visibility = 'hidden'" />
                  <div><b>{{ it.name }}</b><small>{{ it.size }} · {{ fmt(it.price) }} × {{ it.quantity }}</small></div>
                  <b>{{ fmt(it.price * it.quantity) }}</b>
                </li>
              </ul>
              <dl class="sum">
                <div><dt>Subtotal</dt><dd>{{ fmt(selected.subtotal) }}</dd></div>
                <div><dt>Shipping</dt><dd>{{ selected.shippingFee ? fmt(selected.shippingFee) : 'Free' }}</dd></div>
                <div class="total"><dt>Total</dt><dd>{{ fmt(selected.total) }}</dd></div>
              </dl>
            </section>

            <!-- customer & shipping -->
            <section class="d-sec two-col">
              <div>
                <h3>Customer</h3>
                <p><b>{{ selected.user?.name || selected.shipping?.name }}</b></p>
                <p v-if="selected.user?.email"><a :href="`mailto:${selected.user.email}`">{{ selected.user.email }}</a></p>
                <p v-if="selected.shipping?.phone"><a :href="`tel:${selected.shipping.phone}`">{{ selected.shipping.phone }}</a></p>
              </div>
              <div>
                <h3>Ship to</h3>
                <p><b>{{ selected.shipping?.name }}</b></p>
                <p>{{ selected.shipping?.address }}</p>
                <p>{{ selected.shipping?.city }}, {{ selected.shipping?.state }} {{ selected.shipping?.pincode }}</p>
              </div>
            </section>

            <!-- payment -->
            <section class="d-sec">
              <h3>Payment</h3>
              <dl class="kv">
                <div><dt>Method</dt><dd class="uc">{{ selected.payment?.method || 'cod' }}</dd></div>
                <div><dt>Status</dt><dd><i class="dot" :class="selected.payment?.status" /> {{ cap(selected.payment?.status || 'pending') }}</dd></div>
                <div v-if="selected.payment?.razorpayPaymentId"><dt>Payment ID</dt><dd class="mono">{{ selected.payment.razorpayPaymentId }}</dd></div>
                <div v-if="selected.payment?.razorpayOrderId"><dt>Razorpay order</dt><dd class="mono">{{ selected.payment.razorpayOrderId }}</dd></div>
              </dl>
            </section>

            <!-- history -->
            <section class="d-sec">
              <h3>Order history</h3>
              <ol class="history">
                <li v-for="(h, i) in historyOf(selected)" :key="i">
                  <span class="h-dot" :class="h.status" />
                  <div>
                    <b>{{ h.note && i === historyOf(selected).length - 1 ? h.note : `Marked as ${h.status}` }}</b>
                    <small>{{ dateTime(h.at) }}<template v-if="h.note && i !== historyOf(selected).length - 1"> · {{ h.note }}</template></small>
                  </div>
                  <span class="badge" :class="h.status">{{ cap(h.status) }}</span>
                </li>
              </ol>
            </section>
          </div>
        </aside>
      </div>
    </Transition>
  </main>
</template>

<style scoped>
.admin { min-height: 100vh; display: grid; grid-template-columns: 252px minmax(0, 1fr); background: #f6f4ee; color: var(--ink); }
small { display: block; color: var(--muted); font-size: 0.78rem; font-weight: 400; line-height: 1.4; }
.muted { color: var(--muted); }
.pad { padding: 8px 22px 22px; }
.uc { text-transform: uppercase; letter-spacing: 0.03em; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; word-break: break-all; }
.r { text-align: right; }

/* sidebar */
.side { position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; gap: 28px; padding: 22px 16px; background: var(--green-900); color: #fff; }
.side-brand { display: flex; align-items: center; gap: 12px; padding: 0 6px; }
.side-brand span { display: grid; line-height: 1.1; }
.side-brand strong { font-family: var(--serif); font-size: 1.35rem; letter-spacing: 0.04em; color: #fff; }
.side-brand em { font-style: normal; font-size: 0.66rem; letter-spacing: 0.3em; color: var(--gold-soft); }
.side nav { display: grid; gap: 4px; }
.side nav button { display: flex; align-items: center; gap: 12px; padding: 11px 12px; border-radius: 10px; color: rgba(255, 255, 255, 0.75); font-size: 0.92rem; font-weight: 500; text-align: left; transition: 0.15s; }
.side nav button:hover { background: rgba(255, 255, 255, 0.07); color: #fff; }
.side nav button.on { background: rgba(255, 255, 255, 0.12); color: #fff; box-shadow: inset 3px 0 0 var(--gold-soft); }
.side nav button.on svg { color: var(--gold-soft); }
.pill { margin-left: auto; min-width: 22px; padding: 1px 7px; border-radius: 999px; background: var(--gold); color: #fff; font-size: 0.72rem; text-align: center; }
.side-foot { margin-top: auto; display: grid; gap: 4px; padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.12); }
.foot-link { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 10px; font-size: 0.88rem; color: rgba(255, 255, 255, 0.75); text-align: left; }
.foot-link:hover { background: rgba(255, 255, 255, 0.07); color: #fff; }
.foot-link.out:hover { background: rgba(192, 57, 43, 0.25); }

/* content */
.content { padding: 30px 40px 60px; min-width: 0; display: grid; gap: 20px; align-content: start; }
.page-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
.page-head .eyebrow { color: var(--gold); letter-spacing: 0.22em; font-size: 0.7rem; margin-bottom: 4px; }
.page-head h1 { font-size: 2rem; }

.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 42px; padding: 0 18px; border-radius: 10px; font-size: 0.88rem; font-weight: 700; transition: 0.15s; white-space: nowrap; }
.btn.primary { background: var(--green-800); color: #fff; }
.btn.primary:hover:not(:disabled) { background: var(--green-700); }
.btn.ghost { background: #fff; border: 1px solid #ddd6c6; color: var(--green-900); }
.btn.ghost:hover:not(:disabled) { border-color: var(--green-700); background: #f6f9f3; }
.btn.ghost.danger { color: #9a2f25; }
.btn.ghost.danger:hover:not(:disabled) { border-color: #c0392b; background: #fcefed; }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.link-btn { font-size: 0.84rem; font-weight: 600; color: var(--green-800); }
.link-btn:hover { text-decoration: underline; }
.link-btn.danger { color: #9a2f25; }
.alert { padding: 12px 16px; border-radius: 10px; background: #fbeceb; border: 1px solid #efc9c5; color: #8f261d; font-size: 0.9rem; }

/* cards */
.card { background: #fff; border: 1px solid #e9e4d8; border-radius: 14px; }
.card.flush { overflow: hidden; }
.card-head { display: flex; align-items: center; justify-content: space-between; padding: 18px 22px 12px; }
.card-head h2 { font-family: var(--sans); font-size: 1rem; font-weight: 700; }

/* overview */
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.stat { display: flex; align-items: center; gap: 14px; padding: 18px; background: #fff; border: 1px solid #e9e4d8; border-radius: 14px; text-align: left; }
.stat.link { cursor: pointer; transition: 0.15s; }
.stat.link:hover { border-color: var(--gold); box-shadow: 0 10px 24px -16px rgba(18, 48, 27, 0.4); }
.stat-ic { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; background: #e8f0e1; color: var(--green-800); flex: none; }
.stat-ic.warn { background: #fdf0cf; color: #9a6000; }
.stat small { font-size: 0.78rem; }
.stat strong { display: block; font-family: var(--sans); font-size: 1.55rem; font-weight: 800; color: var(--green-900); line-height: 1.2; }
.stat em { font-style: normal; font-size: 0.76rem; color: var(--muted); }
.two { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 16px; }
.bars { display: grid; grid-template-columns: repeat(7, 1fr); gap: 10px; padding: 8px 22px 20px; align-items: end; }
.bar-col { display: grid; gap: 6px; justify-items: center; }
.bar-val { height: 14px; font-size: 0.66rem; color: var(--muted); white-space: nowrap; }
.bar-track { width: 100%; max-width: 44px; height: 140px; display: flex; align-items: flex-end; background: #f3efe4; border-radius: 8px; overflow: hidden; }
.bar-track i { display: block; width: 100%; background: linear-gradient(180deg, var(--green-600), var(--green-800)); border-radius: 8px 8px 0 0; transition: height 0.5s var(--ease); }
.bar-col small { font-size: 0.72rem; }
.mini-list { list-style: none; margin: 0; padding: 0 22px 18px; display: grid; }
.mini-list li { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 11px 0; border-bottom: 1px solid #f0ece2; font-size: 0.9rem; }
.mini-list li:last-child { border: 0; }
.mini-list .warn { color: #9a6000; }
.mini-list .bad { color: #9a2f25; }

/* tables */
.tbl-wrap { overflow-x: auto; }
.tbl { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
.tbl th { padding: 12px 18px; text-align: left; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); background: #faf8f3; border-bottom: 1px solid #ece7da; white-space: nowrap; }
.tbl td { padding: 14px 18px; border-bottom: 1px solid #f1ede2; vertical-align: middle; }
.tbl tr:last-child td { border-bottom: 0; }
.tbl td b { font-weight: 600; color: var(--green-900); }
.tbl td.r, .tbl th.r { text-align: right; }
.tbl tr.click { cursor: pointer; transition: background 0.12s; }
.tbl tr.click:hover { background: #faf8f3; }
.tbl tr.active { background: #f1f6ec; }
.tbl .chev { color: var(--muted); text-align: right; }
.empty { text-align: center; padding: 56px 18px !important; }
.empty strong { display: block; font-size: 1rem; }
.empty span { color: var(--muted); font-size: 0.88rem; }
.tbl-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 18px; border-top: 1px solid #ece7da; background: #faf8f3; font-size: 0.84rem; color: var(--muted); }
.tbl-foot b { color: var(--green-900); }
.thumbs { display: flex; align-items: center; }
.thumbs img { width: 34px; height: 34px; border-radius: 8px; object-fit: cover; border: 2px solid #fff; margin-right: -8px; background: #eee; }
.thumbs span { margin-left: 18px; font-size: 0.82rem; color: var(--muted); }
.prod { display: flex; align-items: center; gap: 12px; }
.prod img { width: 48px; height: 48px; border-radius: 10px; object-fit: cover; }

/* badges */
.badge { display: inline-block; padding: 4px 11px; border-radius: 999px; font-size: 0.75rem; font-weight: 700; white-space: nowrap; background: #eee; color: #555; }
.badge.lg { padding: 6px 14px; font-size: 0.8rem; }
.badge.pending { background: #fdf0cf; color: #8a5800; }
.badge.confirmed { background: #dfeefb; color: #1b5a92; }
.badge.shipped { background: #e9e3fa; color: #5b3ea6; }
.badge.delivered { background: #dff1e3; color: #1c6b36; }
.badge.cancelled { background: #fbe5e2; color: #9a2f25; }
.badge.idle { background: #ece9e0; color: #6b6b5f; }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #c9a227; margin-right: 4px; }
.dot.paid { background: #2e9e53; }
.dot.failed { background: #c0392b; }

/* filters */
.tabs-row { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; border-bottom: 1px solid #e3ddcc; }
.tabs-row button { display: inline-flex; align-items: center; gap: 8px; padding: 11px 14px; font-size: 0.9rem; font-weight: 600; color: var(--muted); white-space: nowrap; border-bottom: 2px solid transparent; margin-bottom: -1px; }
.tabs-row button:hover { color: var(--green-900); }
.tabs-row button.on { color: var(--green-900); border-bottom-color: var(--green-800); }
.tabs-row b { padding: 1px 8px; border-radius: 999px; background: #ece7da; font-size: 0.74rem; color: var(--green-900); }
.tabs-row button.on b { background: var(--green-800); color: #fff; }
.filters { display: flex; gap: 12px; flex-wrap: wrap; }
.search { flex: 1; min-width: 260px; display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 14px; background: #fff; border: 1px solid #ddd6c6; border-radius: 10px; color: var(--muted); }
.search:focus-within { border-color: var(--green-700); box-shadow: 0 0 0 3px rgba(36, 91, 52, 0.12); }
.search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 0.92rem; color: var(--ink); }
.filters select { height: 44px; padding: 0 12px; background: #fff; border: 1px solid #ddd6c6; border-radius: 10px; font: inherit; font-size: 0.9rem; color: var(--green-900); }

/* forms */
.form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; padding: 4px 22px 22px; align-items: end; }
.form label { display: grid; gap: 6px; font-size: 0.82rem; font-weight: 600; color: var(--green-900); }
.form input:not([type='checkbox']):not([type='file']), .form textarea, .form select { width: 100%; border: 1px solid #ddd6c6; border-radius: 9px; padding: 11px 12px; background: #fff; font: inherit; font-size: 0.92rem; font-weight: 400; color: var(--ink); }
.form input:focus, .form textarea:focus, .form select:focus { outline: none; border-color: var(--green-700); box-shadow: 0 0 0 3px rgba(36, 91, 52, 0.12); }
.form textarea { min-height: 84px; resize: vertical; }
.wide { grid-column: 1 / -1; }
.check { display: flex !important; align-items: center; gap: 8px; }
.url { font-size: 0.72rem; color: var(--muted); font-weight: 400; }

.gallery-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.g-card { background: #fff; border: 1px solid #e9e4d8; border-radius: 14px; overflow: hidden; }
.g-card img { width: 100%; height: 150px; object-fit: cover; }
.g-card div { display: grid; gap: 2px; padding: 12px 14px; }
.g-card button { justify-self: end; }
.landing-layout { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 16px; align-items: start; }
.section-list { display: grid; gap: 8px; }
.section-list button { display: grid; text-align: left; background: #fff; border: 1px solid #e9e4d8; border-radius: 12px; padding: 14px; }
.section-list button:hover { border-color: var(--green-700); }
.section-list span { color: var(--muted); font-size: 0.86rem; }

/* order detail panel */
.scrim { position: fixed; inset: 0; z-index: 100; display: flex; justify-content: flex-end; background: rgba(10, 25, 15, 0.45); }
.detail { width: min(560px, 100%); height: 100%; display: flex; flex-direction: column; background: #faf8f3; box-shadow: -20px 0 50px rgba(0, 0, 0, 0.25); animation: slide 0.25s var(--ease); }
@keyframes slide { from { transform: translateX(40px); opacity: 0; } }
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.d-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 22px 26px 18px; background: #fff; border-bottom: 1px solid #e9e4d8; }
.d-head .eyebrow { color: var(--gold); letter-spacing: 0.2em; font-size: 0.68rem; }
.d-head h2 { font-size: 1.7rem; }
.d-head-r { display: flex; align-items: center; gap: 12px; }
.x { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: #f1ede2; }
.x:hover { background: #e6e0d0; }
.d-body { flex: 1; min-height: 0; overscroll-behavior: contain; overflow-y: auto; padding: 18px 26px 40px; display: grid; gap: 14px; align-content: start; }
.d-sec { background: #fff; border: 1px solid #e9e4d8; border-radius: 12px; padding: 18px; }
.d-sec h3 { font-family: var(--sans); font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted); margin-bottom: 12px; }
.d-sec p { font-size: 0.92rem; line-height: 1.55; }
.d-sec a { color: var(--green-800); }
.d-sec a:hover { text-decoration: underline; }
.two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.steps { list-style: none; margin: 0 0 18px; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); }
.steps li { position: relative; display: grid; justify-items: center; gap: 4px; text-align: center; }
.steps li::before { content: ''; position: absolute; top: 11px; left: -50%; right: 50%; height: 2px; background: #e3ddcc; }
.steps li:first-child::before { display: none; }
.steps li.done::before, .steps li.current::before { background: var(--green-700); }
.s-dot { position: relative; z-index: 1; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: #fff; border: 2px solid #d6cfbb; color: #fff; }
.steps li.done .s-dot { background: var(--green-700); border-color: var(--green-700); }
.steps li.current .s-dot { border-color: var(--green-700); box-shadow: 0 0 0 4px rgba(36, 91, 52, 0.18); background: #fff; }
.steps b { font-size: 0.82rem; color: var(--muted); }
.steps li.done b, .steps li.current b { color: var(--green-900); }
.steps small { font-size: 0.68rem; min-height: 1em; }
.cancelled-note { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; padding: 12px 14px; border-radius: 10px; background: #fbe5e2; color: #9a2f25; font-weight: 600; font-size: 0.9rem; }
.actions { display: flex; gap: 10px; flex-wrap: wrap; }
.lines { list-style: none; margin: 0 0 14px; padding: 0; display: grid; gap: 12px; }
.lines li { display: flex; align-items: center; gap: 12px; }
.lines img { width: 52px; height: 52px; border-radius: 10px; object-fit: cover; background: #eee; flex: none; }
.lines li > div { flex: 1; min-width: 0; }
.lines b { font-weight: 600; font-size: 0.92rem; }
.sum { margin: 0; padding-top: 12px; border-top: 1px solid #f0ece2; display: grid; gap: 6px; }
.sum div { display: flex; justify-content: space-between; font-size: 0.9rem; color: var(--muted); }
.sum dd, .kv dd { margin: 0; }
.sum .total { padding-top: 8px; margin-top: 4px; border-top: 1px solid #f0ece2; font-size: 1.05rem; font-weight: 700; color: var(--green-900); }
.kv { margin: 0; display: grid; gap: 10px; }
.kv div { display: flex; justify-content: space-between; gap: 16px; font-size: 0.9rem; }
.kv dt { color: var(--muted); flex: none; }
.kv dd { text-align: right; font-weight: 500; }
.history { list-style: none; margin: 0; padding: 0; display: grid; }
.history li { position: relative; display: flex; align-items: flex-start; gap: 14px; padding: 0 0 18px; }
.history li:last-child { padding-bottom: 0; }
.history li::before { content: ''; position: absolute; left: 5px; top: 14px; bottom: -2px; width: 2px; background: #e9e4d8; }
.history li:last-child::before { display: none; }
.history li > div { flex: 1; min-width: 0; }
.history b { font-size: 0.9rem; font-weight: 600; }
.h-dot { position: relative; z-index: 1; width: 12px; height: 12px; margin-top: 4px; border-radius: 50%; background: #c9a227; flex: none; box-shadow: 0 0 0 3px #fff; }
.h-dot.confirmed { background: #1b5a92; }
.h-dot.shipped { background: #5b3ea6; }
.h-dot.delivered { background: #2e9e53; }
.h-dot.cancelled { background: #c0392b; }

@media (max-width: 1100px) {
  .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .two { grid-template-columns: 1fr; }
  .gallery-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 900px) {
  .admin { grid-template-columns: 1fr; }
  .side { position: static; height: auto; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 10px 16px; padding: 12px 16px; }
  .side nav { order: 3; width: 100%; display: flex; overflow-x: auto; }
  .side nav button { white-space: nowrap; }
  .side-foot { margin: 0 0 0 auto; padding: 0; border: 0; display: flex; }
  .foot-link { padding: 8px; }
  .foot-link { font-size: 0; gap: 0; }
  .content { padding: 22px 16px 48px; }
  .form { grid-template-columns: 1fr; }
  .landing-layout { grid-template-columns: 1fr; }
  .two-col { grid-template-columns: 1fr; }
}
@media (max-width: 560px) {
  .stats { grid-template-columns: 1fr; }
  .page-head h1 { font-size: 1.6rem; }
  .d-head, .d-body { padding-left: 16px; padding-right: 16px; }
}
</style>
