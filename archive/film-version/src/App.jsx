import { useEffect } from 'react'
import { QualityProvider, useQuality } from './lib/quality'
import { CartProvider } from './lib/cart'
import { initScroll, onScroll } from './lib/scroll'
import { ui } from './lib/store'
import { Nav } from './components/Nav'
import { BottomBar } from './components/BottomBar'
import { CartDrawer } from './components/CartDrawer'
import { Checkout } from './components/Checkout'
import { FlyLayer, Footer, Preloader, Toasts } from './components/Overlays'
import { Film } from './sections/Film'
import { Menu } from './sections/Menu'

// Nav colours follow whatever section sits under it; the bottom bar follows the centre of the screen.
function useSectionTracking() {
  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const sections = document.querySelectorAll('main > section')
      const mid = window.innerHeight / 2
      let theme = 'light'
      let current = 'hero'
      sections.forEach((s) => {
        const r = s.getBoundingClientRect()
        if (r.top <= 36 && r.bottom > 36) theme = s.dataset.theme || 'light'
        if (r.top <= mid && r.bottom > mid) current = s.id || 'hero'
      })
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) current = 'order'
      document.documentElement.dataset.nav = theme
      ui.set({ section: current })
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    const off = onScroll(schedule)
    window.addEventListener('resize', schedule)
    return () => {
      off()
      window.removeEventListener('resize', schedule)
      cancelAnimationFrame(raf)
    }
  }, [])
}

function Site() {
  const { reduced } = useQuality()
  useEffect(() => initScroll(reduced), [reduced])
  useSectionTracking()

  return (
    <>
      <a className="skip" href="#menu">
        Skip to the menu
      </a>
      <Preloader />
      <Nav />
      <main id="top">
        <Film />
        <Menu />
      </main>
      <Footer />
      <BottomBar />
      <CartDrawer />
      <Checkout />
      <FlyLayer />
      <Toasts />
    </>
  )
}

export default function App() {
  return (
    <QualityProvider>
      <CartProvider>
        <Site />
      </CartProvider>
    </QualityProvider>
  )
}
