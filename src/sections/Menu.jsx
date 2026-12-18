import { useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { AnimatePresence, motion } from 'motion/react'
import { useQuality } from '../lib/quality'
import { useCart } from '../lib/cart'
import { PIZZAS, SIZES, money, priceFor } from '../lib/menu'
import { Headline } from '../components/Headline'
import { Magnetic } from '../components/Magnetic'
import { LazyStage } from '../components/LazyStage'
import { PizzaSVG } from '../components/PizzaSVG'

const N = PIZZAS.length
const STEP = (Math.PI * 2) / N
const mod = (n, m) => ((n % m) + m) % m

export function Menu() {
  const { use3D, mobile } = useQuality()
  const { add } = useCart()
  const ctl = useMemo(() => ({ index: 0, drag: 0, hover: 0, hop: 0 }), [])
  const target = useRef(0)
  const [sel, setSel] = useState(0)
  const [size, setSize] = useState('m')
  const drag = useRef(null)
  const pizza = PIZZAS[sel]

  const goTo = (t) => {
    target.current = t
    setSel(mod(Math.round(t), N))
    gsap.to(ctl, { index: t, drag: 0, duration: 1.1, ease: 'power3.inOut', overwrite: true })
  }
  const step = (d) => goTo(Math.round(target.current) + d)
  const pick = (i) => {
    const cur = Math.round(target.current)
    let diff = mod(i - mod(cur, N), N)
    if (diff > N / 2) diff -= N
    goTo(cur + diff)
  }

  const onDown = (e) => {
    if (e.button !== 0 || e.target.closest('button')) return
    drag.current = { x: e.clientX, w: e.currentTarget.clientWidth, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
    gsap.killTweensOf(ctl, 'index,drag')
  }
  const onMove = (e) => {
    if (!drag.current) return
    const dx = e.clientX - drag.current.x
    if (Math.abs(dx) > 4) drag.current.moved = true
    ctl.drag = (dx / drag.current.w) * 3
  }
  const onUp = () => {
    if (!drag.current) return
    const effective = ctl.index - ctl.drag / STEP
    ctl.index = effective
    ctl.drag = 0
    drag.current = null
    goTo(Math.round(effective))
  }

  const addToBox = (e) => {
    add(pizza.id, size, 1, e.currentTarget)
    gsap.fromTo(ctl, { hop: 0 }, { hop: 1, duration: 0.9, ease: 'power2.out' })
  }

  const onKeyTabs = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      step(1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      step(-1)
    }
  }

  return (
    <section id="menu" className="menu" data-theme="light">
      <div className="section-head">
        <span className="eyebrow">03 · Signature pizzas</span>
        <Headline a="Meet your new" b="favourite slice." />
        <p className="lede">Five pizzas on a lazy susan. Drag it, spin it, pick one.</p>
      </div>

      <div className="menu-body">
        <div
          className="menu-stage-wrap"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerEnter={() => gsap.to(ctl, { hover: 1, duration: 0.6 })}
          onPointerLeave={() => gsap.to(ctl, { hover: 0, duration: 0.6 })}
        >
          <LazyStage
            name="menu"
            ctl={ctl}
            segments={mobile ? 64 : 96}
            className="menu-stage"
            fallback={
              <AnimatePresence mode="wait">
                <motion.div
                  key={pizza.id}
                  className="menu-svg"
                  initial={{ rotate: -90, opacity: 0, scale: 0.8 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  exit={{ rotate: 90, opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.5 }}
                >
                  <PizzaSVG type={pizza.id} />
                </motion.div>
              </AnimatePresence>
            }
          />
          {use3D && <span className="drag-hint">Drag to spin</span>}
          <button className="spin-btn prev" onClick={() => step(-1)} aria-label="Previous pizza">
            ←
          </button>
          <button className="spin-btn next" onClick={() => step(1)} aria-label="Next pizza">
            →
          </button>
        </div>

        <div className="menu-card" aria-live="polite">
          <span className="menu-count">
            {String(sel + 1).padStart(2, '0')} <i>/ 0{N}</i>
          </span>
          <AnimatePresence mode="wait">
            <motion.div
              key={pizza.id}
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -16, opacity: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            >
              <div className="menu-tags">
                {pizza.tags.map((t) => (
                  <span key={t} className={`tag tag-${t.toLowerCase()}`}>
                    {t}
                  </span>
                ))}
              </div>
              <h3 className="menu-name">{pizza.name}</h3>
              <p className="menu-kicker">{pizza.kicker}</p>
              <p className="menu-desc">{pizza.description}</p>
            </motion.div>
          </AnimatePresence>
          <div className="sizes" role="radiogroup" aria-label="Size">
            {SIZES.map((s) => (
              <button
                key={s.id}
                role="radio"
                aria-checked={size === s.id}
                className={size === s.id ? 'is-active' : ''}
                onClick={() => setSize(s.id)}
              >
                {s.label} <small>{s.inches}″</small>
              </button>
            ))}
          </div>
          <div className="menu-buy">
            <span className="menu-price">{money(priceFor(pizza.id, size))}</span>
            <Magnetic>
              <button className="btn-primary" onClick={addToBox}>
                Add to box <span aria-hidden="true">+</span>
              </button>
            </Magnetic>
          </div>
        </div>
      </div>

      <div className="menu-tabs" role="tablist" aria-label="Pizzas" onKeyDown={onKeyTabs}>
        {PIZZAS.map((p, i) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={i === sel}
            tabIndex={i === sel ? 0 : -1}
            className={i === sel ? 'is-active' : ''}
            onClick={() => pick(i)}
          >
            <span className="tab-num">0{i + 1}</span>
            {p.name}
            <span className="tab-price">{money(p.price)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
