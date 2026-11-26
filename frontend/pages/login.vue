<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const { base } = useApi()
const mode = ref<'login' | 'register'>('login')
const name = ref('')
const email = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

async function submit() {
  busy.value = true
  error.value = ''
  try {
    const response = await fetch(`${base}/auth/${mode.value}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.value, email: email.value, password: password.value })
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message || 'Unable to continue')
    if (data.user.role === 'admin') await router.push('/admin')
    else await router.push(String(route.query.redirect || '/shop'))
  } catch (e: any) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="auth-page">
    <NuxtLink to="/" class="back">← Back to plantation</NuxtLink>
    <section class="auth-card">
      <div class="brand-mark"><Logo :height="118" /></div>
      <div class="tabs">
        <button :class="{ active: mode === 'login' }" @click="mode = 'login'">Sign in</button>
        <button :class="{ active: mode === 'register' }" @click="mode = 'register'">Create account</button>
      </div>
      <h1>{{ mode === 'login' ? 'Welcome back' : 'Join TKC Plantations' }}</h1>
      <p class="lead">{{ mode === 'login' ? 'Sign in to buy estate-grown products.' : 'Create an account to place your first order.' }}</p>
      <form @submit.prevent="submit">
        <label v-if="mode === 'register'">Full name<input v-model="name" autocomplete="name" required /></label>
        <label>Email address<input v-model="email" type="email" autocomplete="email" required /></label>
        <label>Password<input v-model="password" type="password" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" required minlength="8" /></label>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button class="submit" :disabled="busy">{{ busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account' }}</button>
      </form>
    </section>
  </main>
</template>

<style scoped>
.auth-page { min-height: 100vh; display:grid; place-items:center; background:linear-gradient(rgba(18,48,27,.82),rgba(18,48,27,.92)),url('/images/hero_plantation.webp') center/cover; padding:90px 24px 40px; position:relative; }
.back { position:absolute; top:28px; left:32px; color:#fff; font-weight:600; }
.auth-card { width:min(440px,100%); background:var(--cream); border-radius:24px; padding:28px 38px 38px; box-shadow:0 30px 80px rgba(0,0,0,.32); }
.brand-mark { display:flex; justify-content:center; height:118px; overflow:hidden; margin-bottom:8px; }
.tabs { display:grid; grid-template-columns:1fr 1fr; background:#ede6d6; border-radius:999px; padding:4px; margin-bottom:24px; }
.tabs button { border-radius:999px; padding:10px; color:var(--muted); font-weight:600; }
.tabs button.active { background:var(--green-800); color:#fff; }
h1 { text-align:center; font-size:2rem; }
.lead { text-align:center; color:var(--muted); margin:8px 0 24px; }
form { display:grid; gap:16px; }
label { display:grid; gap:7px; font-size:.85rem; font-weight:600; color:var(--green-900); }
input { width:100%; border:1px solid rgba(28,74,42,.22); border-radius:12px; padding:13px 14px; background:#fff; }
.submit { margin-top:4px; border-radius:999px; background:var(--green-800); color:#fff; padding:14px; font-weight:700; }
.submit:disabled { opacity:.65; }
.error { color:#9a2f25; background:#f8e8e5; border-radius:10px; padding:10px 12px; font-size:.88rem; }
@media(max-width:560px){ .auth-card{padding:24px 20px 28px}.back{left:20px}}
</style>
