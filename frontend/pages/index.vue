<script setup lang="ts">
let mutations: MutationObserver | undefined

onMounted(() => {
  const show = (el: HTMLElement) => el.classList.add('revealed')
  const all = () => Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]:not(.revealed)'))
  if (!('IntersectionObserver' in window)) return all().forEach(show)

  const observer = new IntersectionObserver(
    (entries) => entries.filter((entry) => entry.isIntersecting).forEach((entry, index) => {
      const el = entry.target as HTMLElement
      el.style.transitionDelay = `${index * 0.12}s`
      show(el)
      observer.unobserve(el)
    }),
    { rootMargin: '0px 0px -6% 0px', threshold: 0 }
  )
  all().forEach((target) => observer.observe(target))

  // Content that renders after mount (e.g. products loaded from the API replace the
  // placeholder cards) must be picked up too, otherwise it stays invisible.
  mutations = new MutationObserver((records) => {
    for (const r of records) {
      r.addedNodes.forEach((node) => {
        if (!(node instanceof HTMLElement)) return
        if (node.matches('[data-reveal]')) observer.observe(node)
        node.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => observer.observe(el))
      })
    }
  })
  mutations.observe(document.querySelector('main') || document.body, { childList: true, subtree: true })

  setTimeout(() => all().forEach((target) => {
    if (target.getBoundingClientRect().top < window.innerHeight) show(target)
  }), 1800)
})

onBeforeUnmount(() => mutations?.disconnect())
</script>

<template>
  <div class="site-wrap">
    <IntroLoader />
    <TheHeader />
    <main>
      <HeroSection />
      <TrustStrip />
      <StorySection />
      <CropsSection />
      <CardamomBurst />
      <ProcessingSection />
      <GallerySection />
      <LocationSection />
      <PhilosophySection />
      <ProductsSection />
      <CommitmentSection />
    </main>
    <TheFooter />
  </div>
</template>

<style scoped>
.site-wrap { min-height: 100vh; display: flex; flex-direction: column; }
main { flex: 1; }
</style>
