import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { useCart } from '../lib/cart'
import { lockScroll, scrollTo } from '../lib/scroll'
import { Magnetic } from './Magnetic'

export const LINKS = [
  { href: '#menu', label: 'Menu' },
  { href: '#ingredients', label: 'Ingredients' },
  { href: '#craft', label: 'Our craft' },
  { href: '#offer', label: 'Deals' },
]

export const Arrow = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path d="M3 11 L11 3 M5 3 H11 V9" fill="none" stroke="currentColor" strokeWidth="1.6" />
  </svg>
)

const BoxIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 9.5 L12 5 L21 9.5 V18 H3 Z M3 9.5 H21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
  </svg>
)

export function CartButton() {
  const { totals, openCart, bump } = useCart()
  const controls = useAnimationControls()
  useEffect(() => {
    if (bump) controls.start({ scale: [1, 1.35, 0.9, 1.08, 1], rotate: [0, -12, 8, 0], transition: { duration: 0.6 } })
  }, [bump, controls])
  return (
    <motion.button
      id="cart-button"
      className="cart-button"
      onClick={openCart}
      animate={controls}
      aria-label={`Open your box, ${totals.count} ${totals.count === 1 ? 'pizza' : 'pizzas'}`}
    >
      <BoxIcon />
      <AnimatePresence>
        {totals.count > 0 && (
          <motion.span
            key={totals.count}
            className="cart-badge"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.4, opacity: 0 }}
          >
            {totals.count}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

export function Nav() {
  const { openCart } = useCart()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    lockScroll(open)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const go = (href) => (e) => {
    e.preventDefault()
    setOpen(false)
    // wait for the mobile menu to release the scroll lock
    requestAnimationFrame(() => scrollTo(href))
  }

  return (
    <>
      <header className={`nav ${open ? 'is-menu-open' : ''}`}>
        <a href="#top" className="logo" onClick={go(0)} aria-label="Forno Felice, back to top">
          Forno Felice
        </a>
        <nav className="nav-links" aria-label="Main">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} onClick={go(l.href)}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="nav-actions">
          <Magnetic className="hide-sm">
            <button className="btn-link" onClick={openCart}>
              Order now <Arrow />
            </button>
          </Magnetic>
          <CartButton />
          <button
            className={`burger ${open ? 'is-open' : ''}`}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((o) => !o)}
          >
            <span />
            <span />
          </button>
        </div>
      </header>
      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            className="mobile-menu"
            initial={{ clipPath: 'inset(0 0 100% 0)' }}
            animate={{ clipPath: 'inset(0 0 0% 0)' }}
            exit={{ clipPath: 'inset(0 0 100% 0)' }}
            transition={{ duration: 0.6, ease: [0.76, 0, 0.24, 1] }}
          >
            <nav aria-label="Mobile">
              {LINKS.map((l, i) => (
                <motion.a
                  key={l.href}
                  href={l.href}
                  onClick={go(l.href)}
                  initial={{ y: 60, opacity: 0 }}
                  animate={{ y: 0, opacity: 1, transition: { delay: 0.25 + i * 0.07 } }}
                >
                  {l.label}
                </motion.a>
              ))}
            </nav>
            <button
              className="btn-primary"
              onClick={() => {
                setOpen(false)
                openCart()
              }}
            >
              Order now <Arrow />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
