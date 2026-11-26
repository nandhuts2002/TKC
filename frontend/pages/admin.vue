<script setup lang="ts">
const { base, uploadBase } = useApi()
const router = useRouter()
const tab = ref<'products'|'gallery'|'landing'|'orders'>('products')
const ready = ref(false)
const products = ref<any[]>([])
const gallery = ref<any[]>([])
const landing = ref<any[]>([])
const orders = ref<any[]>([])
const busy = ref(false)
const error = ref('')

const productForm = ref({ name:'', price:'', size:'250 g', category:'Cardamom', origin:'Vandiperiyar, Kerala', image:'', description:'', stock:'50', active:true })
const galleryForm = ref({ title:'', caption:'', image:'', group:'Plantation', active:true })
const landingForm = ref({ section:'hero', title:'', subtitle:'', body:'', image:'', ctaLabel:'', ctaUrl:'' })

async function api(path: string, options: RequestInit = {}) {
  const response = await fetch(`${base}${path}`, { ...options, credentials:'include', headers:{ 'Content-Type':'application/json', ...(options.headers || {}) } })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message || 'Request failed')
  return data
}
async function refresh() {
  if (tab.value === 'products') products.value = await api('/products/admin/all')
  if (tab.value === 'gallery') gallery.value = await api('/content/gallery/admin/all')
  if (tab.value === 'landing') landing.value = await api('/content/landing')
  if (tab.value === 'orders') orders.value = await api('/orders/admin/all')
}
async function upload(event: Event, target: 'product'|'gallery'|'landing') {
  const input = event.target as HTMLInputElement
  if (!input.files?.[0]) return
  busy.value = true
  try {
    const form = new FormData()
    form.append('image', input.files[0])
    const response = await fetch(`${base}/content/upload`, { method:'POST', credentials:'include', body:form })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message)
    if (target === 'product') productForm.value.image = data.url
    if (target === 'gallery') galleryForm.value.image = data.url
    if (target === 'landing') landingForm.value.image = data.url
  } catch (e:any) { error.value = e.message }
  finally { busy.value = false }
}
function imageUrl(image:string) { return image?.startsWith('/uploads/') ? `${uploadBase}${image}` : image }

async function saveProduct() {
  busy.value=true; error.value=''
  try {
    await api('/products', { method:'POST', body:JSON.stringify({ ...productForm.value, price:Number(productForm.value.price), stock:Number(productForm.value.stock) }) })
    productForm.value = { name:'', price:'', size:'250 g', category:'Cardamom', origin:'Vandiperiyar, Kerala', image:'', description:'', stock:'50', active:true }
    await refresh()
  } catch(e:any){error.value=e.message} finally{busy.value=false}
}
async function deleteProduct(id:string) { if(confirm('Delete this product?')) { await api(`/products/${id}`, {method:'DELETE'}); await refresh() } }
async function saveGallery() {
  busy.value=true; error.value=''
  try { await api('/content/gallery',{method:'POST',body:JSON.stringify(galleryForm.value)}); galleryForm.value={title:'',caption:'',image:'',group:'Plantation',active:true}; await refresh() }
  catch(e:any){error.value=e.message}finally{busy.value=false}
}
async function deleteGallery(id:string) { if(confirm('Delete this gallery item?')) {await api(`/content/gallery/${id}`,{method:'DELETE'});await refresh()} }
async function saveLanding() {
  busy.value=true; error.value=''
  try { await api(`/content/landing/${landingForm.value.section}`,{method:'PUT',body:JSON.stringify(landingForm.value)}); await refresh() }
  catch(e:any){error.value=e.message}finally{busy.value=false}
}
async function editLanding(item:any) { landingForm.value={section:item.section,title:item.title||'',subtitle:item.subtitle||'',body:item.body||'',image:item.image||'',ctaLabel:item.ctaLabel||'',ctaUrl:item.ctaUrl||''} }
async function updateStatus(order:any) { await api(`/orders/admin/${order._id}/status`,{method:'PATCH',body:JSON.stringify({status:order.status})}); await refresh() }
async function logout(){ await api('/auth/logout',{method:'POST'}); await router.push('/login') }

watch(tab, refresh)
onMounted(async()=>{
  try{
    const response=await fetch(`${base}/auth/me`,{credentials:'include'})
    const data=await response.json()
    if(response.status===401||data.user?.role!=='admin') return router.replace('/login?redirect=/admin')
    ready.value=true
    await refresh()
  }catch{await router.replace('/login')}
})
</script>

<template>
  <main v-if="ready" class="admin">
    <aside>
      <div class="logo"><Logo :height="92" /></div>
      <nav><button :class="{on:tab==='products'}" @click="tab='products'">Products</button><button :class="{on:tab==='gallery'}" @click="tab='gallery'">Gallery</button><button :class="{on:tab==='landing'}" @click="tab='landing'">Landing content</button><button :class="{on:tab==='orders'}" @click="tab='orders'">Orders</button></nav>
      <button class="logout" @click="logout">Sign out</button>
    </aside>
    <section class="content">
      <header><div><p>TKC ADMIN</p><h1>{{ tab[0].toUpperCase()+tab.slice(1) }}</h1></div><NuxtLink to="/" target="_blank">View website</NuxtLink></header>
      <p v-if="error" class="error">{{ error }}</p>

      <template v-if="tab==='products'">
        <div class="panel"><h2>Add product</h2><form class="form" @submit.prevent="saveProduct">
          <label>Name<input v-model="productForm.name" required /></label><label>Price<input v-model="productForm.price" type="number" min="0" required /></label>
          <label>Size<input v-model="productForm.size" /></label><label>Category<input v-model="productForm.category" /></label>
          <label>Origin<input v-model="productForm.origin" /></label><label>Stock<input v-model="productForm.stock" type="number" min="0" /></label>
          <label class="wide">Description<textarea v-model="productForm.description" /></label>
          <label class="wide">Product image<input type="file" accept="image/*" @change="upload($event,'product')" /><span v-if="productForm.image" class="url">{{ productForm.image }}</span></label>
          <label class="check"><input v-model="productForm.active" type="checkbox" /> Active</label><button class="save" :disabled="busy">{{ busy?'Saving…':'Add product' }}</button>
        </form></div>
        <div class="table-wrap"><table><thead><tr><th>Product</th><th>Price</th><th>Stock</th><th>Status</th><th></th></tr></thead><tbody><tr v-for="product in products" :key="product._id"><td><img v-if="product.image" :src="imageUrl(product.image)" alt="" /><b>{{ product.name }}</b></td><td>₹{{ product.price }}</td><td>{{ product.stock }}</td><td><span :class="{off:!product.active}">{{ product.active?'Active':'Hidden' }}</span></td><td><button class="delete" @click="deleteProduct(product._id)">Delete</button></td></tr></tbody></table></div>
      </template>

      <template v-if="tab==='gallery'">
        <div class="panel"><h2>Add gallery item</h2><form class="form" @submit.prevent="saveGallery">
          <label>Title<input v-model="galleryForm.title" required /></label><label>Group<select v-model="galleryForm.group"><option>Plantation</option><option>Machinery</option></select></label>
          <label class="wide">Caption<textarea v-model="galleryForm.caption" /></label><label class="wide">Image<input type="file" accept="image/*" @change="upload($event,'gallery')" /><span v-if="galleryForm.image" class="url">{{ galleryForm.image }}</span></label>
          <label class="check"><input v-model="galleryForm.active" type="checkbox" /> Active</label><button class="save" :disabled="busy||!galleryForm.image">Add to gallery</button>
        </form></div>
        <div class="gallery-grid"><article v-for="item in gallery" :key="item._id"><img :src="imageUrl(item.image)" :alt="item.title" /><div><b>{{ item.title }}</b><small>{{ item.group }}</small><button @click="deleteGallery(item._id)">Delete</button></div></article></div>
      </template>

      <template v-if="tab==='landing'">
        <div class="landing-layout"><div class="panel"><h2>Edit landing section</h2><form class="form" @submit.prevent="saveLanding">
          <label>Section<select v-model="landingForm.section"><option value="hero">Hero</option><option value="story">Story</option><option value="processing">Processing</option><option value="commitment">Commitment</option></select></label>
          <label>Title<input v-model="landingForm.title" /></label><label>Subtitle<input v-model="landingForm.subtitle" /></label><label>CTA label<input v-model="landingForm.ctaLabel" /></label>
          <label>CTA URL<input v-model="landingForm.ctaUrl" /></label><label class="wide">Body<textarea v-model="landingForm.body" /></label>
          <label class="wide">Section image<input type="file" accept="image/*" @change="upload($event,'landing')" /><span v-if="landingForm.image" class="url">{{ landingForm.image }}</span></label>
          <button class="save">Save landing content</button>
        </form></div><div class="section-list"><button v-for="item in landing" :key="item._id" @click="editLanding(item)"><b>{{ item.section }}</b><span>{{ item.title || 'Untitled' }}</span></button></div></div>
      </template>

      <template v-if="tab==='orders'">
        <div class="table-wrap"><table><thead><tr><th>Customer</th><th>Items</th><th>Total</th><th>Status</th></tr></thead><tbody><tr v-for="order in orders" :key="order._id"><td><b>{{ order.user?.name || 'Customer' }}</b><small>{{ order.user?.email }}</small></td><td>{{ order.items?.length }}</td><td>₹{{ order.total }}</td><td><select v-model="order.status" @change="updateStatus(order)"><option>pending</option><option>confirmed</option><option>shipped</option><option>delivered</option><option>cancelled</option></select></td></tr></tbody></table></div>
      </template>
    </section>
  </main>
</template>

<style scoped>
.admin{min-height:100vh;display:grid;grid-template-columns:230px 1fr;background:#f5f3ec}.admin aside{position:sticky;top:0;height:100vh;background:var(--green-900);color:#fff;padding:18px;display:flex;flex-direction:column}.logo{height:110px;overflow:hidden}.admin aside nav{display:grid;gap:6px}.admin aside nav button{color:#fff;text-align:left;padding:12px 14px;border-radius:10px}.admin aside nav button.on{background:rgba(255,255,255,.12);color:var(--gold-soft)}.logout{margin-top:auto;color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:10px}.content{padding:34px 40px}.content>header{display:flex;justify-content:space-between;align-items:center;margin-bottom:26px}.content>header p{font-size:.72rem;letter-spacing:.2em;color:var(--gold)}.content>header a{border:1px solid rgba(28,74,42,.22);border-radius:999px;padding:9px 15px}.panel{background:#fff;border-radius:18px;padding:22px;margin-bottom:22px}.panel h2{margin-bottom:18px}.form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.form label{display:grid;gap:6px;font-size:.82rem;font-weight:600}.form input,.form textarea,.form select{border:1px solid rgba(28,74,42,.18);border-radius:9px;padding:10px;background:#fff}.form textarea{min-height:72px}.wide{grid-column:1/-1}.check{display:flex;grid-template-columns:auto 1fr;align-items:center}.save{align-self:end;background:var(--green-800);color:#fff;border-radius:999px;padding:11px 16px;font-weight:700}.url{font-size:.72rem;color:var(--muted);font-weight:400}.error{background:#f8e5e2;color:#8d2d24;border-radius:10px;padding:10px}.table-wrap{background:#fff;border-radius:18px;overflow:hidden}.table-wrap table{width:100%;border-collapse:collapse}.table-wrap th,.table-wrap td{text-align:left;padding:13px 16px;border-bottom:1px solid #eee}.table-wrap td:first-child{display:flex;align-items:center;gap:10px}.table-wrap td img{width:54px;height:54px;border-radius:8px;object-fit:cover}.table-wrap td small{display:block;color:var(--muted)}.delete{color:#9a2f25}.gallery-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.gallery-grid article{background:#fff;border-radius:14px;overflow:hidden}.gallery-grid img{width:100%;height:150px;object-fit:cover}.gallery-grid article div{padding:12px;display:grid}.gallery-grid small{color:var(--muted)}.gallery-grid button{color:#9a2f25;text-align:right}.landing-layout{display:grid;grid-template-columns:1fr 260px;gap:18px}.section-list{display:grid;align-content:start;gap:8px}.section-list button{display:grid;text-align:left;background:#fff;border-radius:12px;padding:14px}.section-list span{color:var(--muted)}@media(max-width:900px){.admin{grid-template-columns:1fr}.admin aside{position:relative;height:auto}.admin aside nav{grid-template-columns:repeat(4,1fr)}.logout{margin-top:12px}.content{padding:24px 18px}.form{grid-template-columns:1fr}.gallery-grid{grid-template-columns:repeat(2,1fr)}.landing-layout{grid-template-columns:1fr}.table-wrap{overflow:auto}}
</style>
