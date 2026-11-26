<script setup lang="ts">
onMounted(() => {
  const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'))
  const show = (el: HTMLElement) => el.classList.add('revealed')
  if (!('IntersectionObserver' in window)) return targets.forEach(show)

  const observer = new IntersectionObserver(
    (entries) => entries.filter((entry) => entry.isIntersecting).forEach((entry, index) => {
      const el = entry.target as HTMLElement
      el.style.transitionDelay = `${index * 0.12}s`
      show(el)
      observer.unobserve(el)
    }),
    { rootMargin: '0px 0px -6% 0px', threshold: 0 }
  )
  targets.forEach((target) => observer.observe(target))

  setTimeout(() => targets.forEach((target) => {
    if (target.getBoundingClientRect().top < window.innerHeight) show(target)
  }), 1800)
})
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
