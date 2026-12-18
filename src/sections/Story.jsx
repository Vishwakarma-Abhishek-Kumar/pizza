import { useEffect, useMemo, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { useQuality } from '../lib/quality'
import { useCart } from '../lib/cart'
import { scrollTo } from '../lib/scroll'
import { ui, useUI } from '../lib/store'
import { Headline, Words } from '../components/Headline'
import { Magnetic } from '../components/Magnetic'
import { LazyStage } from '../components/LazyStage'
import { PizzaSVG } from '../components/PizzaSVG'
import { BUILD_START, COPY, LAYER_LABELS, STAGES } from './storyConfig'

gsap.registerPlugin(ScrollTrigger)

const initialCtl = () => ({
  p: { dough: 1, sauce: 1, cheese: 1, toppings: 1, basil: 1, bake: 1, explode: 0, slice: 0 },
  side: 1,
  autoSpin: 1,
  spin: 0,
  tilt: 0.42,
  camY: 2.5,
  camZ: 6.6,
  lookY: 0.25,
  floaters: 1,
  labels: 0,
  dim: 0,
  fire: 0,
  pin: 0,
  ladle: 0,
  pour: 0,
  grater: 0,
  snow: 0,
  flour: 0,
  cutOn: 0, // the last stage, where you can cut the pizza
  autoCut: 0, // the stage's own cut, for people who don't tap
  input: { taps: [], hover: null, el: null }, // taps on the stage, read by the 3D scene
  t: 0, // the timeline's time (0..100)
  layout: null, // where the text sits on the stage (see useTextLayout)
})

function Hero({ onOrder }) {
  return (
    <div className="story-hero" data-hero>
      <p className="eyebrow">
        <span className="dot" /> Wood-fired in Napoli, delivered hot
      </p>
      <Headline as="h1" a="Good times." b="Great pizza." reveal={false} className="hero-title" />
      <p className="hero-sub">Freshly crafted. Perfectly baked. Impossible to forget.</p>
      <div className="hero-ctas">
        <Magnetic>
          <button className="btn-primary" onClick={() => scrollTo('#menu')}>
            View menu <span aria-hidden="true">→</span>
          </button>
        </Magnetic>
        <button className="btn-ghost" onClick={onOrder}>
          Order now
        </button>
      </div>
    </div>
  )
}

function useHeroIntro(scope, enabled) {
  useEffect(() => {
    if (!enabled) return
    const root = scope.current
    const words = root.querySelectorAll('.story-hero .wi')
    // the cue's contents, not the cue: the story timeline fades the cue itself out, and this must not
    // bring it back when loading ends with the page already scrolled down
    const rest = root.querySelectorAll('.story-hero .eyebrow, .story-hero .hero-sub, .story-hero .hero-ctas, .scroll-cue > *')
    gsap.set(words, { yPercent: 150 })
    gsap.set(rest, { autoAlpha: 0, y: 20 })
    const play = () => {
      gsap.to(words, { yPercent: 0, duration: 1.2, ease: 'power4.out', stagger: 0.08 })
      gsap.to(rest, { autoAlpha: 1, y: 0, duration: 1, ease: 'power3.out', stagger: 0.1, delay: 0.35 })
    }
    if (window.__ffReady) play()
    else window.addEventListener('ff:ready', play, { once: true })
    return () => window.removeEventListener('ff:ready', play)
  }, [scope, enabled])
}

// Taps on the last stage go to the 3D scene, which works out where they land on the pizza.
// A tap is a short press that barely moves, so a swipe to scroll never cuts. Buttons and links
// over the stage keep their clicks.
function useStageTaps(section, ctl) {
  useEffect(() => {
    const root = section.current?.querySelector('.story-sticky')
    if (!root) return
    const input = ctl.input
    input.el = root
    const ndc = (e) => {
      const b = root.querySelector('.story-stage').getBoundingClientRect()
      return { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 }
    }
    let down = null
    const on = {
      pointerdown: (e) => {
        down = e.isPrimary && e.button === 0 && !e.target.closest('button, a') ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null
      },
      pointerup: (e) => {
        if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && e.timeStamp - down.t < 500) input.taps.push(ndc(e))
        down = null
      },
      pointercancel: () => (down = null),
      pointermove: (e) => (input.hover = e.pointerType === 'mouse' ? ndc(e) : null),
      pointerleave: () => (input.hover = null),
    }
    Object.entries(on).forEach(([type, fn]) => root.addEventListener(type, fn))
    return () => {
      Object.entries(on).forEach(([type, fn]) => root.removeEventListener(type, fn))
      input.el = null
    }
  }, [section, ctl])
}

// Where the text sits on the stage, for the 3D scene: the bottom of the hero's text and of each
// copy block (from just before it comes in), the room the scroll cue and the bottom bar take at the
// bottom, and the boxes the floaters keep out of (the hero's text and buttons, the nav, the bar).
// Measured from layout, not from the animated positions, so it holds wherever the timeline is.
function useTextLayout(section, ctl) {
  useEffect(() => {
    const root = section.current?.querySelector('.story-sticky')
    if (!root) return
    const measure = () => {
      const H = root.clientHeight
      const hero = root.querySelector('.story-hero')
      const box = (el) => ({
        l: hero.offsetLeft + el.offsetLeft,
        t: hero.offsetTop + el.offsetTop,
        r: hero.offsetLeft + el.offsetLeft + el.offsetWidth,
        b: hero.offsetTop + el.offsetTop + el.offsetHeight,
      })
      const heroBoxes = [...hero.querySelectorAll('.eyebrow, .hero-title, .hero-sub, .hero-ctas')].map(box)
      const top = root.getBoundingClientRect().top
      const c = root.querySelector('.scroll-cue').getBoundingClientRect()
      const cueBox = { l: c.left, t: c.top - top, r: c.right, b: c.bottom - top }
      // the nav and the bottom bar are fixed, so their place on the pinned stage is their place on screen
      const chrome = [...document.querySelectorAll('.nav > *, .bb-hint, .bb-pct')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0)
        .map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }))
      const hint = root.querySelector('.cut-hint')
      // the hint's second text can run to two lines, so the slice stage keeps room for one more
      const hintLine = hint ? parseFloat(getComputedStyle(hint).fontSize) * 1.4 : 0
      // beside the text on wide screens: where the last stage's copy ends on the right
      const slice = root.querySelector('[data-copy="slice"]')
      ctl.layout = {
        W: root.clientWidth,
        H,
        text: [
          { from: 0, bottom: Math.max(...heroBoxes.map((b) => b.b)) },
          ...COPY.map((cp) => {
            const el = root.querySelector(`[data-copy="${cp.key}"]`)
            return { from: cp.range[0] - 1.5, bottom: el.offsetTop + el.offsetHeight + (cp.key === 'slice' ? hintLine : 0) }
          }),
        ],
        cue: H - cueBox.t,
        bar: document.querySelector('.bottom-bar')?.getBoundingClientRect().height || 0,
        nav: document.querySelector('.nav')?.getBoundingClientRect().bottom || 0,
        sliceRight: slice ? slice.offsetLeft + slice.offsetWidth : 0,
        avoid: [...heroBoxes, cueBox, ...chrome],
      }
    }
    measure()
    document.fonts?.ready.then(measure)
    const ro = new ResizeObserver(measure)
    ro.observe(root)
    return () => ro.disconnect()
  }, [section, ctl])
}

// Under the last stage's copy. It is a button too, so the pizza can be cut from the keyboard.
function CutHint({ ctl }) {
  const cuts = useUI((s) => s.cuts)
  return (
    <button type="button" className="cut-hint" onClick={() => ctl.input.taps.push({ auto: true })}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="9" cy="15" r="6.5" />
        <circle cx="9" cy="15" r="1.4" className="hub" />
        <path d="M10.6 13.4 20 4" />
      </svg>
      <span>{cuts < 2 ? 'Tap the pizza to cut' : 'Tap a slice to take it, or the crust to cut more'}</span>
    </button>
  )
}

function StoryPinned({ mobile }) {
  const section = useRef(null)
  const labels = useRef([])
  const ctl = useMemo(initialCtl, [])
  const { openCart } = useCart()
  useHeroIntro(section, true)
  useStageTaps(section, ctl)
  useTextLayout(section, ctl)

  useGSAP(
    () => {
      const c = ctl
      const p = c.p
      const tl = gsap.timeline({ defaults: { ease: 'none' }, paused: true })
      const T = (target, vars, at, dur) => tl.to(target, { ...vars, duration: dur, ease: vars.ease || 'power2.inOut' }, at)

      // 01 hero out, exploded view in
      tl.to('[data-hero]', { yPercent: -25, autoAlpha: 0, duration: 3.5, ease: 'power2.in' }, 2.5)
      tl.to('.scroll-cue', { autoAlpha: 0, duration: 1.5 }, 1)
      T(c, { floaters: 0 }, 3, 5)
      T(c, { side: 0, autoSpin: 0, tilt: 0.12, camY: 1.9, camZ: 8.4, lookY: 1.05 }, 4, 9)
      T(p, { explode: 1 }, 5, 9)
      T(c, { labels: 1 }, 11, 4)
      T(c, { labels: 0 }, 18.5, 2)

      // 02 deconstruct, then set up the build
      T(p, { basil: 0 }, 19, 2)
      T(p, { toppings: 0 }, 19.5, 2)
      T(p, { cheese: 0 }, 20, 2)
      T(p, { bake: 0 }, 19, 3)
      T(p, { sauce: 0 }, 20.5, 2)
      T(p, { explode: 0 }, 19.5, 3)
      T(p, { dough: 0 }, 22.5, 2.5)
      T(c, { side: mobile ? 0 : 0.6, camY: 4.3, camZ: 5.3, lookY: 0, tilt: 0.1 }, 21, 5)

      // 03 dough: the ball drops in and settles first, then the pin comes in and rolls it out
      T(p, { dough: 0.4, ease: 'none' }, 25.5, 2.5)
      T(c, { flour: 1 }, 26, 2)
      T(c, { pin: 1 }, 28.2, 1.8)
      T(p, { dough: 1, ease: 'power1.inOut' }, 30, 5.3)
      T(c, { flour: 0 }, 33, 2)
      T(c, { pin: 0 }, 35.5, 1.8)

      // 04 sauce
      T(c, { ladle: 1 }, 37.5, 2)
      T(c, { pour: 1 }, 39.8, 2)
      T(p, { sauce: 1 }, 41, 5.5)
      T(c, { pour: 0 }, 46.5, 1)
      T(c, { ladle: 0 }, 47, 1.6)

      // 05 cheese, 06 toppings
      T(p, { cheese: 1 }, 49.5, 7.5)
      T(p, { toppings: 1 }, 60.5, 6.5)

      // 07 bake: lights down, fire up
      T(c, { dim: 1 }, 68.5, 2.5)
      T(c, { fire: 1 }, 69.5, 2.5)
      T(c, { camY: 3.0, camZ: 6.4, lookY: 0.55 }, 69, 3) // back and low enough to see the whole fire
      T(p, { bake: 1 }, 71, 7)
      T(c, { fire: 0 }, 78, 2.5)
      T(c, { dim: 0 }, 78.5, 2.5)
      T(c, { camY: 4.3, camZ: 5.3, lookY: 0 }, 79, 3)

      // 08 serve
      T(p, { basil: 1 }, 82, 4)
      T(c, { grater: 1 }, 85.5, 1.5)
      T(c, { snow: 1 }, 86.5, 1.5)
      T(c, { snow: 0 }, 89.5, 1)
      T(c, { grater: 0 }, 90, 1.5)

      // 09 slice: tap to cut. If nobody does, the wheel cuts one slice and the scroll pulls it out.
      T(c, { camY: 3.1, camZ: 5.8, lookY: 0.35, tilt: 0.16, spin: -0.8 }, 91, 3.5) // the slice pulls out sideways, so its triangle shows
      T(c, { cutOn: 1, ease: 'none' }, 91, 0.5)
      T(c, { autoCut: 1, ease: 'none' }, 91.5, 1.5)
      T(p, { slice: 1, ease: 'power1.inOut' }, 93, 6)

      // copy blocks
      COPY.forEach(({ key, range: [a, b] }) => {
        const block = `[data-copy="${key}"]`
        const words = `${block} .wi`
        tl.set(block, { autoAlpha: 1 }, a)
        tl.fromTo(words, { yPercent: 150 }, { yPercent: 0, stagger: 0.25, duration: 1.6, ease: 'power3.out' }, a)
        tl.fromTo(`${block} .story-sub, ${block} .magnetic, ${block} .cut-hint`, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 1.2, ease: 'power2.out' }, a + 0.8)
        if (b <= 100) {
          tl.to(words, { yPercent: -150, stagger: 0.12, duration: 1.2, ease: 'power2.in' }, b - 1.5)
          tl.to(`${block} .story-sub`, { autoAlpha: 0, duration: 0.8 }, b - 1.5)
          tl.set(block, { autoAlpha: 0 }, b)
        }
      })
      tl.set({}, {}, 100)

      const backdrop = document.querySelector('.backdrop')
      // the scrubbed timeline keeps moving after the scroll stops, so the backdrop follows the timeline
      tl.eventCallback('onUpdate', () => {
        c.t = tl.time()
        if (backdrop) backdrop.style.opacity = String(c.dim)
        section.current.dataset.theme = c.dim > 0.5 ? 'dark' : 'light'
      })
      ScrollTrigger.create({
        trigger: section.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.6,
        animation: tl,
        onUpdate: (self) => {
          const pr = tl.progress()
          let stage = -1
          STAGES.forEach((s, i) => pr >= s.at - 0.004 && (stage = i))
          ui.set({ storyStage: stage, inBuild: self.isActive && pr >= BUILD_START && pr < 0.995 })
        },
        onLeave: () => ui.set({ inBuild: false }),
        onLeaveBack: () => ui.set({ inBuild: false, storyStage: -1 }),
      })
    },
    { scope: section },
  )

  return (
    <section id="story" ref={section} className="story" data-theme="light" style={{ height: mobile ? '880vh' : '1100vh' }}>
      <div className="story-sticky">
        <LazyStage
          name="story"
          eager
          ctl={ctl}
          labels={labels}
          className="story-stage"
          fallback={<PizzaSVG type="house" className="story-svg" />}
        />
        <div className="hero-clip">
          <Hero onOrder={openCart} />
        </div>
        {COPY.map((cp) => (
          <div key={cp.key} className={`story-copy copy-${cp.key}`} data-copy={cp.key}>
            <h2 className="headline">
              <span className="line-a">
                <Words text={cp.a} />
              </span>
              <span className="line-b">
                <Words text={cp.b} />
              </span>
            </h2>
            <p className="story-sub">{cp.sub}</p>
            {cp.cta && (
              <Magnetic>
                <button className="btn-primary" onClick={() => scrollTo('#menu')}>
                  Pick your pizza <span aria-hidden="true">→</span>
                </button>
              </Magnetic>
            )}
            {cp.key === 'slice' && <CutHint ctl={ctl} />}
          </div>
        ))}
        <ul className="layer-labels" aria-hidden="true">
          {LAYER_LABELS.map((l, i) => (
            <li key={l.t} ref={(el) => (labels.current[i] = el)}>
              <span className="ll-line" />
              <strong>{l.t}</strong>
              <span>{l.s}</span>
            </li>
          ))}
        </ul>
        <div className="scroll-cue" aria-hidden="true">
          <span>Scroll to cook</span>
          <i />
        </div>
      </div>
    </section>
  )
}

const FALLBACK_STEPS = [
  { stage: 1, a: 'First, the', b: 'dough.', sub: 'Fermented for 48 hours, rolled with love.' },
  { stage: 2, a: 'Then the', b: 'sauce.', sub: 'San Marzano tomatoes and a pinch of salt.' },
  { stage: 3, a: 'Cheese,', b: 'generously.', sub: 'Fior di latte, torn by hand.' },
  { stage: 4, a: 'Now the', b: 'good stuff.', sub: 'Pepperoni that curls into crispy cups.' },
  { stage: 5, a: 'Into the', b: 'fire.', sub: '450°C, ninety seconds, basil on top.' },
]

// Reduced motion / no WebGL: the same story, as a calm static layout.
function StoryFallback() {
  const section = useRef(null)
  const { openCart } = useCart()
  useHeroIntro(section, false)
  return (
    <section id="story" ref={section} className="story story-flat" data-theme="light">
      <div className="flat-hero">
        <Hero onOrder={openCart} />
        <PizzaSVG type="house" className="flat-hero-pizza" />
      </div>
      <div className="flat-build">
        <Headline a="Not just pizza." b="It's an experience." reveal={false} />
        <ol className="flat-steps">
          {FALLBACK_STEPS.map((s) => (
            <li key={s.stage}>
              <PizzaSVG type="house" stage={s.stage} />
              <h3 className="headline small">
                <span className="line-a">{s.a}</span>
                <span className="line-b">{s.b}</span>
              </h3>
              <p>{s.sub}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function Story() {
  const { use3D, mobile } = useQuality()
  return use3D ? <StoryPinned mobile={mobile} /> : <StoryFallback />
}
