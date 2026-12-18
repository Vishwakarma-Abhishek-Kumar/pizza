import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useCart, useToast } from '../lib/cart'
import { useQuality } from '../lib/quality'
import { PizzaSVG } from './PizzaSVG'

function Flight({ f, onDone }) {
  const [target] = useState(() => {
    const r = document.getElementById('cart-button')?.getBoundingClientRect()
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth - 40, y: 30 }
  })
  const midY = Math.min(f.y, target.y) - 160
  return (
    <motion.div
      className="flight"
      initial={{ x: f.x - 28, y: f.y - 28, scale: 1, rotate: 0 }}
      animate={{
        x: [f.x - 28, (f.x + target.x) / 2 - 28, target.x - 28],
        y: [f.y - 28, midY, target.y - 28],
        scale: [1, 1.25, 0.3],
        rotate: [0, 220, 400],
      }}
      transition={{ duration: 0.9, ease: 'easeInOut', times: [0, 0.45, 1] }}
      onAnimationComplete={onDone}
    >
      <PizzaSVG type={f.type} />
    </motion.div>
  )
}

export function FlyLayer() {
  const { flights, landFlight } = useCart()
  return (
    <div className="fly-layer" aria-hidden="true">
      {flights.map((f) => (
        <Flight key={f.id} f={f} onDone={() => landFlight(f.id)} />
      ))}
    </div>
  )
}

export function Toasts() {
  const { toasts } = useToast()
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            className={`toast ${t.tone}`}
            initial={{ y: 30, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0 }}
          >
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function Preloader() {
  const { reduced } = useQuality()
  const [done, setDone] = useState(false)
  const num = useRef(null)
  useEffect(() => {
    const start = performance.now()
    const min = reduced ? 250 : 1000
    const MAX_WAIT = 10000 // never hold the page hostage to a slow connection
    let raf
    const tick = () => {
      const elapsed = performance.now() - start
      const t = Math.min(1, elapsed / min)
      // the opening shot's frames are the real work; the timer only keeps it from flashing
      const film = window.__ffFilm || elapsed > MAX_WAIT ? 1 : (window.__ffFilmProgress ?? 0)
      const shown = Math.min(1 - Math.pow(1 - t, 3), film)
      if (num.current) num.current.textContent = String(Math.round(shown * 100))
      if (shown < 1) raf = requestAnimationFrame(tick)
      else
        Promise.resolve(document.fonts?.ready).then(() => {
          setDone(true)
          window.__ffReady = true
          window.dispatchEvent(new Event('ff:ready'))
        })
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [reduced])
  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          className="preloader"
          exit={{ clipPath: 'inset(0 0 100% 0)' }}
          transition={{ duration: 0.9, ease: [0.76, 0, 0.24, 1] }}
        >
          <span className="pre-logo">Forno Felice</span>
          <span className="pre-num">
            <span ref={num}>0</span>%
          </span>
          <span className="pre-line">Firing up the oven…</span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Footer() {
  return (
    <footer className="footer" id="visit">
      <div className="footer-inner">
        <div>
          <span className="logo footer-logo">Forno Felice</span>
          <p className="muted">Wood-fired, hand-stretched, slightly obsessed.</p>
        </div>
        <div>
          <h3>Visit</h3>
          <p>
            Via del Forno 12
            <br />
            80134 Napoli
          </p>
        </div>
        <div>
          <h3>Hours</h3>
          <p>
            Tue–Sun · 12:00–23:00
            <br />
            Monday: the oven rests
          </p>
        </div>
        <div>
          <h3>Say ciao</h3>
          <p>
            <a href="mailto:ciao@fornofelice.example">ciao@fornofelice.example</a>
            <br />
            +39 081 000 0000
          </p>
        </div>
      </div>
      <p className="footer-small">
        © {new Date().getFullYear()} Forno Felice. A demo site: orders are not real.
      </p>
    </footer>
  )
}
