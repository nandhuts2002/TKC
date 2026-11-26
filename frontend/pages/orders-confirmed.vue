<script setup lang="ts">
const route = useRoute()
const orderId = computed(() => String(route.query.orderId || ''))
</script>

<template>
  <main class="confirmed">
    <div class="card">
      <span class="check-circle">✓</span>
      <h1>Order confirmed</h1>
      <p v-if="orderId" class="ref">Order Reference: <strong>#{{ orderId.slice(-6).toUpperCase() }}</strong></p>
      <p>Thank you for ordering from TKC Plantations. Our estate team will prepare your spices and keep your order status updated.</p>
      <div class="actions">
        <NuxtLink to="/shop?view=orders" class="btn-solid">Track Order</NuxtLink>
        <NuxtLink to="/shop" class="btn-outline">Continue Shopping</NuxtLink>
      </div>
    </div>
  </main>
</template>

<style scoped>
.confirmed { min-height: 100vh; display: grid; place-items: center; text-align: center; background: var(--cream); padding: 24px; }
.card { max-width: 520px; background: #fff; border-radius: 24px; padding: 40px 32px; border: 1px solid rgba(28, 74, 42, 0.1); box-shadow: 0 20px 50px -24px rgba(18, 48, 27, 0.25); }
.check-circle { display: grid; place-items: center; width: 78px; height: 78px; margin: auto; border-radius: 50%; background: var(--green-800); color: #fff; font-size: 2.3rem; }
h1 { margin: 22px 0 8px; }
.ref { color: var(--green-900); font-size: 0.95rem; margin-bottom: 10px; }
p { color: var(--muted); margin-bottom: 24px; }
.actions { display: flex; justify-content: center; gap: 12px; flex-wrap: wrap; }
.btn-solid, .btn-outline { border-radius: 999px; padding: 12px 22px; font-weight: 700; font-size: 0.9rem; }
.btn-solid { background: var(--green-800); color: #fff; }
.btn-outline { border: 1px solid rgba(28, 74, 42, 0.25); color: var(--green-900); }
</style>
