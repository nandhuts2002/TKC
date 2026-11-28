<script setup lang="ts">
/**
 * Scroll-driven cardamom pod: the section pins, the pod turns toward the viewer,
 * splits along its seam and the seeds burst out toward the camera.
 * Scroll position scrubs the whole timeline (reversible, no autoplay).
 */
const { $gsap: gsap, $reduceMotion: reduce } = useNuxtApp()
const scrollTo = useScrollTo()
const root = ref<HTMLElement>()
const stage = ref<HTMLElement>()
let ctx: any

// Deterministic PRNG so server and client render identical markup.
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---- Seeds ----------------------------------------------------------------
const rand = rng(11)
const seeds = Array.from({ length: 38 }, (_, i) => {
  const depth = Math.pow(rand(), 1.4) // 0 = far, 1 = right at the camera
  const sy = (rand() - 0.5) * 0.66
  const halfW = Math.sqrt(Math.max(0, 1 - Math.pow(sy / 0.5, 2))) * 0.24
  return {
    i,
    v: i % 4,
    tone: i % 3,
    depth,
    ang: rand() * Math.PI * 2,
    dist: 0.38 + rand() * 0.72,
    sx: (rand() < 0.5 ? -1 : 1) * (0.03 + rand() * 0.8) * halfW,
    sy,
    rot0: rand() * 360,
    spin: (rand() - 0.5) * 900,
    delay: rand() * 0.55,
    dur: 2.3 + rand() * 1.5
  }
})

onMounted(() => {
  if (reduce) return
  const q = gsap.utils.selector(root.value!)
  const dims = () => ({ w: stage.value!.clientWidth, h: stage.value!.clientHeight })
  const podH = () => parseFloat(getComputedStyle(stage.value!).getPropertyValue('--h')) || 520

  ctx = gsap.context(() => {
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: root.value,
        start: 'top top',
        end: '+=340%',
        pin: true,
        scrub: 0.9,
        anticipatePin: 1,
        invalidateOnRefresh: true
      }
    })

    // initial state
    gsap.set(q('.cb-half-l'), { transformOrigin: '0% 50%' })
    gsap.set(q('.cb-half-r'), { transformOrigin: '100% 50%' })
    gsap.set(q('.cb-seed'), { opacity: 0 })

    // 1) the pod turns toward the viewer and settles upright (0 -> 3)
    tl.fromTo(q('.cb-pod'), { scale: 0.55, rotation: -32, rotationY: 38, rotationX: 14, y: 70, opacity: 0 }, { scale: 1, rotation: 0, rotationY: 0, rotationX: 0, y: 0, opacity: 1, ease: 'power2.out', duration: 3 }, 0)
      .fromTo(q('.cb-shadow'), { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, ease: 'power2.out', duration: 3 }, 0)
      .fromTo(q('.cb-intro > *'), { y: 40, opacity: 0 }, { y: 0, opacity: 1, ease: 'power3.out', duration: 1.1, stagger: 0.18 }, 0.2)
      .to(q('.cb-intro'), { y: -50, opacity: 0, ease: 'power2.in', duration: 1 }, 2.4)

    // 2) the pod splits along its seam (3.2 -> 5.4)
    tl.to(q('.cb-half-l'), { x: () => -podH() * 0.17, rotation: -5, rotationY: -12, duration: 2.2, ease: 'power2.inOut' }, 3.2)
      .to(q('.cb-half-r'), { x: () => podH() * 0.17, rotation: 5, rotationY: 12, duration: 2.2, ease: 'power2.inOut' }, 3.2)
      .fromTo(q('.cb-cavity'), { opacity: 0, scaleX: 0.7 }, { opacity: 1, scaleX: 1, duration: 1.4, ease: 'power2.out' }, 3.1)
      .fromTo(q('.cb-bloom'), { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1.7, duration: 3, ease: 'power2.out' }, 3.6)
      .to(q('.cb-bloom'), { opacity: 0, duration: 2.2, ease: 'power1.in' }, 6.6)
      .to(q('.cb-shadow'), { opacity: 0, scale: 1.4, duration: 2, ease: 'power1.in' }, 4.4)

    // 3) the seeds burst toward the camera (3.7 -> ~7)
    seeds.forEach((s) => {
      const el = q(`.cb-seed[data-i="${s.i}"]`)
      const inner = q(`.cb-seed[data-i="${s.i}"] i`)
      const at = 4.6 + s.delay * 0.8
      const near = s.depth > 0.72
      const endScale = 0.55 + s.depth * 2.9
      const startScale = 0.75 + s.depth * 0.25

      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power1.out', immediateRender: false }, 4.3)
        .fromTo(
          el,
          { x: () => s.sx * podH() * 0.42, y: () => s.sy * podH(), scale: startScale, rotation: s.rot0, rotationX: 0, rotationY: 0, transformPerspective: 700 },
          {
            x: () => Math.cos(s.ang) * dims().w * 0.56 * s.dist,
            y: () => Math.sin(s.ang) * dims().h * 0.56 * s.dist,
            scale: endScale,
            rotation: s.rot0 + s.spin,
            rotationX: s.spin * 0.08,
            rotationY: s.spin * -0.06,
            duration: s.dur,
            ease: 'expo.out'
          },
          at
        )
        // slow gravity drift after the burst, near seeds leave the frame
        .to(el, { y: `+=${60 + s.depth * 160}`, rotation: `+=${s.spin * 0.25}`, opacity: near ? 0 : 0.8, duration: 3.2, ease: 'sine.inOut' }, at + s.dur * 0.7)

      // depth of field: near seeds blur as they pass the lens
      if (near) tl.to(inner, { filter: `blur(${2 + s.depth * 5}px)`, duration: s.dur * 0.7, ease: 'power2.out' }, at + 0.15)
    })

    // 4) the empty pod falls away and the closing copy arrives (6.4 -> 10)
    tl.to(q('.cb-half-l'), { x: () => -podH() * 0.5, y: 140, rotation: -26, opacity: 0, duration: 3, ease: 'power2.in' }, 6.3)
      .to(q('.cb-half-r'), { x: () => podH() * 0.5, y: 140, rotation: 26, opacity: 0, duration: 3, ease: 'power2.in' }, 6.3)
      .to(q('.cb-cavity'), { opacity: 0, y: 80, duration: 2.2, ease: 'power2.in' }, 6.4)
      .fromTo(q('.cb-outro > *'), { y: 46, opacity: 0 }, { y: 0, opacity: 1, ease: 'power3.out', duration: 1.2, stagger: 0.18 }, 7.4)
      .to({}, { duration: 1.4 }, 8.6) // hold on the finished frame
  }, root.value)
})
onBeforeUnmount(() => ctx?.revert())
</script>

<template>
  <section id="cardamom-story" ref="root" class="cb" :class="{ 'cb-static': reduce }" aria-label="From pod to seed: cardamom">
    <div ref="stage" class="cb-stage">
      <div class="cb-bloom" aria-hidden="true" />

      <div class="cb-intro">
        <p class="cb-eyebrow">OUR PRINCIPAL CROP</p>
        <h2>Every pod holds<br />a little of Idukki.</h2>
      </div>

      <div class="cb-scene" aria-hidden="true">
        <div class="cb-shadow" />

        <!-- inside of the pod, revealed as the seam opens -->
        <img class="cb-layer cb-cavity" :src="asset('/images/cardamom/pod-inside.webp')" alt="" draggable="false" />

        <div class="cb-pod">
          <img class="cb-layer cb-half cb-half-l" :src="asset('/images/cardamom/pod-left.webp')" alt="" draggable="false" />
          <img class="cb-layer cb-half cb-half-r" :src="asset('/images/cardamom/pod-right.webp')" alt="" draggable="false" />
        </div>

        <span v-for="s in seeds" :key="s.i" class="cb-seed" :data-i="s.i"><i :style="{ backgroundImage: `url(${asset(`/images/cardamom/seed-${s.v}.webp`)})` }" /></span>
      </div>

      <div class="cb-outro">
        <p class="cb-eyebrow">SMALL SEEDS · BIG AROMA</p>
        <h2>The heart of<br />our plantation.</h2>
        <p class="cb-sub">Grown at 3,400 ft in the misty high ranges of Idukki, Kerala.</p>
        <a href="#shop" class="btn btn-ghost" @click.prevent="scrollTo('#shop')">Shop Cardamom <Icon name="arrow" :size="16" /></a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.cb {
  position: relative;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(ellipse 70% 60% at 50% 48%, #2b6a3b 0%, #1c4a2a 48%, #0f2917 100%);
}
.cb::after {
  /* soft vignette */
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at center, transparent 55%, rgba(5, 16, 9, 0.55) 100%);
  z-index: 6;
}
.cb-stage {
  --h: min(56vh, 112vw, 560px);
  position: relative;
  height: 100%;
  display: grid;
  place-items: center;
  perspective: 1400px;
}

.cb-eyebrow {
  font-size: 0.74rem;
  letter-spacing: 0.32em;
  font-weight: 600;
  color: var(--gold-soft);
  margin-bottom: 16px;
}
.cb h2 {
  font-family: var(--serif);
  font-weight: 500;
  font-size: clamp(2.1rem, 5.4vw, 4.2rem);
  line-height: 1.08;
  letter-spacing: -0.01em;
  color: #fff;
}

.cb-intro,
.cb-outro {
  position: absolute;
  left: 50%;
  translate: -50% 0;
  width: min(900px, 100% - 48px);
  text-align: center;
  z-index: 5;
  pointer-events: none;
}
.cb-intro { top: clamp(72px, 11vh, 120px); }
.cb-outro {
  top: 50%;
  translate: -50% -50%;
  pointer-events: auto;
}
.cb-outro > * { opacity: 0; }
.cb-intro > * { opacity: 0; }
.cb-sub {
  margin: 20px auto 30px;
  max-width: 460px;
  color: rgba(255, 255, 255, 0.82);
  font-size: 1.05rem;
  line-height: 1.6;
}

/* ---- scene ---- */
.cb-scene {
  position: relative;
  width: calc(var(--h) * 300 / 560);
  height: var(--h);
  transform-style: preserve-3d;
  z-index: 3;
  top: 7vh;
}
.cb-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  user-select: none;
  pointer-events: none;
}
.cb-pod {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  will-change: transform;
  filter: drop-shadow(0 26px 30px rgba(0, 0, 0, 0.45));
}
.cb-half { will-change: transform; }
.cb-cavity { will-change: transform, opacity; opacity: 0; }

.cb-shadow {
  position: absolute;
  left: 50%;
  bottom: -9%;
  width: 90%;
  height: 8%;
  translate: -50% 0;
  background: radial-gradient(ellipse, rgba(0, 0, 0, 0.55), transparent 70%);
  filter: blur(10px);
}
.cb-bloom {
  position: absolute;
  left: 50%;
  top: 50%;
  width: calc(var(--h) * 1.5);
  height: calc(var(--h) * 1.5);
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 244, 200, 0.28) 0%, rgba(216, 181, 101, 0.1) 34%, transparent 66%);
  opacity: 0;
  z-index: 2;
  pointer-events: none;
}

/* ---- seeds: rendered sprites (scripts/render_cardamom.py) ---- */
.cb-seed {
  --s: calc(var(--h) * 0.052);
  position: absolute;
  left: 50%;
  top: 50%;
  width: var(--s);
  height: calc(var(--s) * 1.25);
  margin: calc(var(--s) * -0.625) 0 0 calc(var(--s) * -0.5);
  will-change: transform, opacity;
  filter: drop-shadow(0 4px 5px rgba(0, 0, 0, 0.45));
  z-index: 4;
}
.cb-seed i {
  display: block;
  width: 100%;
  height: 100%;
  background-size: 100% 100%;
  background-repeat: no-repeat;
}

/* ---- reduced motion: no pin, no pod, just the closing message ---- */
.cb-static { height: auto; padding: 120px 0; }
.cb-static .cb-scene,
.cb-static .cb-intro,
.cb-static .cb-bloom { display: none; }
.cb-static .cb-stage { height: auto; }
.cb-static .cb-outro { position: static; translate: none; }
.cb-static .cb-outro > * { opacity: 1; }
.cb-static::after { display: none; }

@media (max-width: 640px) {
  .cb-stage { --h: min(58vh, 112vw); }
  .cb-sub { font-size: 0.98rem; }
}
</style>
