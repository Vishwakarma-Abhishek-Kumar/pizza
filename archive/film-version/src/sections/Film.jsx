import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { useCart } from '../lib/cart'
import { useQuality } from '../lib/quality'
import { scrollTo } from '../lib/scroll'
import { ui } from '../lib/store'
import { Words } from '../components/Headline'
import { FramePlayer } from '../film/player'
import { CAPTIONS, STAGES, VH_PER_FRAME, manifest, shot } from '../film/filmConfig'

gsap.registerPlugin(ScrollTrigger)

const LAST = Math.max(1, manifest.total - 1)

function Title({ a, b, as: Tag = 'h2' }) {
  return (
    <Tag className="headline">
      <span className="line-a">
        <Words text={a} />
      </span>
      <span className="line-b">
        <Words text={b} />
      </span>
    </Tag>
  )
}

const RedLink = ({ children, onClick }) => (
  <button className="red-link" onClick={onClick}>
    {children}
    <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true">
      <path d="M1 7 H16 M10 1 L16 7 L10 13" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  </button>
)

// The hero words rise in once the preloader lifts.
function useHeroIntro(scope) {
  useEffect(() => {
    const words = scope.current.querySelectorAll('.film-hero .wi')
    const rest = scope.current.querySelectorAll('.film-hero .red-link')
    gsap.set(words, { yPercent: 150 })
    gsap.set(rest, { autoAlpha: 0, y: 16 })
    const play = () => {
      gsap.to(words, { yPercent: 0, duration: 1.2, ease: 'power4.out', stagger: 0.08 })
      gsap.to(rest, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out', delay: 0.45 })
    }
    if (window.__ffReady) play()
    else window.addEventListener('ff:ready', play, { once: true })
    return () => window.removeEventListener('ff:ready', play)
  }, [scope])
}

export function Film() {
  const section = useRef(null)
  const sticky = useRef(null)
  const canvas = useRef(null)
  const player = useRef(null)
  const { mobile } = useQuality()
  const { openCart } = useCart()
  useHeroIntro(section)

  useEffect(() => {
    const set = mobile ? 'm' : 'd'
    const p = new FramePlayer(canvas.current, {
      base: `/film/${set}/`,
      total: manifest.total,
      version: manifest.version,
      first: manifest.shots[0]?.count ?? 30,
      onProgress: (f) => {
        window.__ffFilmProgress = f
        if (f >= 1 && !window.__ffFilm) {
          window.__ffFilm = true
          window.dispatchEvent(new Event('ff:film'))
        }
      },
      onTone: ({ css, dark }) => {
        sticky.current.style.backgroundColor = css
        section.current.dataset.theme = dark ? 'dark' : 'light'
      },
    })
    player.current = p
    p.start()
    return () => p.destroy()
  }, [mobile])

  useGSAP(
    () => {
      const tl = gsap.timeline({ defaults: { ease: 'none' }, paused: true })
      const s2 = shot('02-experience').start

      // hero leaves as the second shot begins
      tl.to('.film-hero .wi', { yPercent: -150, stagger: 1, duration: 7, ease: 'power2.in' }, s2 - 10)
      tl.to('.film-hero .red-link', { autoAlpha: 0, duration: 4 }, s2 - 10)
      tl.set('.film-hero', { autoAlpha: 0 }, s2)

      // one caption per shot: words rise in, then lift out before the next shot
      CAPTIONS.forEach((cp) => {
        const { start, count } = shot(cp.shot)
        const block = `[data-copy="${cp.shot}"]`
        const a = start + 2
        const b = start + count - 2
        tl.set(block, { autoAlpha: 1 }, a)
        tl.fromTo(`${block} .wi`, { yPercent: 150 }, { yPercent: 0, stagger: 2, duration: 9, ease: 'power3.out' }, a)
        tl.fromTo(`${block} .film-sub`, { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 6, ease: 'power2.out' }, a + 5)
        tl.to(`${block} .wi`, { yPercent: -150, stagger: 1, duration: 6, ease: 'power2.in' }, b - 8)
        tl.to(`${block} .film-sub`, { autoAlpha: 0, duration: 4 }, b - 8)
        tl.set(block, { autoAlpha: 0 }, b)
      })

      // finale: the hero layout returns over the boxed pizza
      const fin = shot('13-box').start + 4
      tl.set('.film-final', { autoAlpha: 1 }, fin)
      tl.fromTo('.film-final .wi', { yPercent: 150 }, { yPercent: 0, stagger: 2, duration: 10, ease: 'power3.out' }, fin)
      tl.fromTo('.film-final .film-sub, .film-final .final-ctas', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 8, stagger: 2 }, fin + 6)
      tl.set({}, {}, LAST)

      ScrollTrigger.create({
        trigger: section.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        animation: tl,
        onUpdate: (self) => {
          const frame = self.progress * LAST
          player.current?.seek(frame)
          let stage = 0
          STAGES.forEach((s, i) => frame >= shot(s.shot).start && (stage = i))
          ui.set({ storyStage: stage, inBuild: self.isActive && self.progress < 0.999 })
        },
        onToggle: (self) => ui.set({ inBuild: self.isActive }),
      })
      ui.set({ storyStage: 0, inBuild: true })
    },
    { scope: section },
  )

  const height = `${manifest.total * (mobile ? VH_PER_FRAME.phone : VH_PER_FRAME.desktop) + 100}vh`

  return (
    <section ref={section} className="film" data-theme="light" style={{ height }}>
      <div ref={sticky} className="film-sticky">
        <canvas ref={canvas} className="film-canvas" aria-label="Three tiny chefs build a giant pizza as you scroll" role="img" />

        <div className="film-hero">
          <Title as="h1" a="Good times." b="Great pizza." />
          <RedLink onClick={() => scrollTo('#menu')}>View menu</RedLink>
        </div>

        {CAPTIONS.map((cp) => (
          <div key={cp.shot} className="film-copy" data-copy={cp.shot}>
            <Title a={cp.a} b={cp.b} />
            <p className="film-sub">{cp.sub}</p>
          </div>
        ))}

        <div className="film-final">
          <Title a="Craving something" b="delicious?" />
          <p className="film-sub">Your next favourite pizza is just one click away.</p>
          <div className="final-ctas">
            <RedLink onClick={openCart}>Order your pizza</RedLink>
            <button className="text-link" onClick={() => scrollTo('#menu')}>
              or see the menu
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
