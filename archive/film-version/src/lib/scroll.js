import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

let lenis = null
const listeners = new Set()

function emit() {
  listeners.forEach((cb) => cb())
}

export function initScroll(reduced) {
  if (reduced) {
    window.addEventListener('scroll', emit, { passive: true })
    return () => window.removeEventListener('scroll', emit)
  }
  lenis = new Lenis({ duration: 1.15, smoothWheel: true, autoRaf: false })
  lenis.on('scroll', ScrollTrigger.update)
  lenis.on('scroll', emit)
  const tick = (time) => lenis?.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)
  return () => {
    gsap.ticker.remove(tick)
    lenis?.destroy()
    lenis = null
  }
}

export function onScroll(cb) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

// target: selector, element or absolute y position
export function scrollTo(target, opts = {}) {
  const el = typeof target === 'string' ? document.querySelector(target) : target
  if (lenis) {
    lenis.scrollTo(typeof target === 'number' ? target : el, { duration: 1.6, ...opts })
    return
  }
  if (typeof target === 'number') window.scrollTo({ top: target })
  else el?.scrollIntoView()
}

export function lockScroll(locked) {
  if (lenis) locked ? lenis.stop() : lenis.start()
  document.documentElement.classList.toggle('is-locked', locked)
}
