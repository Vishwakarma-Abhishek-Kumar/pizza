import { lazy, Suspense, useEffect } from 'react'
import { QualityProvider, useQuality } from './lib/quality'
import { CartProvider } from './lib/cart'
import { initScroll, onScroll } from './lib/scroll'
import { ui } from './lib/store'
import { Nav } from './components/Nav'
import { BottomBar } from './components/BottomBar'
import { CartDrawer } from './components/CartDrawer'
import { Checkout } from './components/Checkout'
import { FlyLayer, Footer, Preloader, Toasts } from './components/Overlays'
import { Story } from './sections/Story'
import { Menu } from './sections/Menu'
import { Ingredients } from './sections/Ingredients'
import { Craft } from './sections/Craft'
import { Offer } from './sections/Offer'
import { FinalCTA } from './sections/FinalCTA'

const Canvas3D = lazy(() => import('./three/Stage3D.jsx').then((m) => ({ default: m.Canvas3D })))

const SECTION_KEYS = { story: 'hero', menu: 'menu', ingredients: 'ingredients', craft: 'craft', offer: 'offer', order: 'order' }

// Nav colours follow whatever section sits under it, the bottom bar's colours the section under
// it; the bottom bar's label follows the centre of the screen.
function useSectionTracking() {
  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const sections = document.querySelectorAll('main > section')
      const H = window.innerHeight
      const mid = H / 2
      let theme = 'light'
      let bar = 'light'
      let current = 'hero'
      let storyPinned = false
      sections.forEach((s) => {
        const r = s.getBoundingClientRect()
        if (r.top <= 36 && r.bottom > 36) {
          theme = s.dataset.theme || 'light'
          storyPinned = s.id === 'story' && !s.classList.contains('story-flat') && r.bottom >= H - 1
        }
        if (r.top <= H - 36 && r.bottom > H - 36) bar = s.dataset.theme || 'light'
        if (r.top <= mid && r.bottom > mid) current = SECTION_KEYS[s.id] || current
      })
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) current = 'order'
      const root = document.documentElement
      root.dataset.nav = theme
      root.dataset.bar = bar
      root.dataset.bars = storyPinned ? 'off' : 'on'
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
  const { use3D, reduced } = useQuality()
  useEffect(() => initScroll(reduced), [reduced])
  useSectionTracking()

  return (
    <>
      <a className="skip" href="#menu">
        Skip to the menu
      </a>
      <Preloader />
      <div className="backdrop" aria-hidden="true" />
      {use3D && (
        <Suspense fallback={null}>
          <Canvas3D />
        </Suspense>
      )}
      <Nav />
      <main id="top">
        <Story />
        <Menu />
        <Ingredients />
        <Craft />
        <Offer />
        <FinalCTA />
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
