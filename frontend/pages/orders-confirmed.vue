<template>
  <main class="confirmed"><div><span>✓</span><h1>Order received</h1><p>Thank you. The TKC team will contact you to confirm delivery.</p><NuxtLink to="/shop">Continue shopping</NuxtLink></div></main>
</template>
<style scoped>
.confirmed{min-height:100vh;display:grid;place-items:center;text-align:center;background:var(--cream);padding:24px}.confirmed div{max-width:520px}.confirmed span{display:grid;place-items:center;width:78px;height:78px;margin:auto;border-radius:50%;background:var(--green-800);color:#fff;font-size:2.3rem}.confirmed h1{margin:24px 0 10px}.confirmed p{color:var(--muted);margin-bottom:24px}.confirmed a{display:inline-block;background:var(--green-800);color:#fff;border-radius:999px;padding:12px 22px;font-weight:700}
</style>
