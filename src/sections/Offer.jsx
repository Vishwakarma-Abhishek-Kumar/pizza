import { useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { useCart, useToast } from '../lib/cart'
import { PROMO } from '../lib/menu'
import { scrollTo } from '../lib/scroll'
import { Headline } from '../components/Headline'
import { Magnetic } from '../components/Magnetic'
import { LazyStage } from '../components/LazyStage'
import { PizzaSVG } from '../components/PizzaSVG'

function nextSundayMidnight() {
  const d = new Date()
  d.setHours(23, 59, 59, 999)
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7))
  return d
}

function Countdown() {
  const [end] = useState(nextSundayMidnight)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const left = Math.max(0, end - now)
  const parts = [
    ['days', Math.floor(left / 86400000)],
    ['hrs', Math.floor(left / 3600000) % 24],
    ['min', Math.floor(left / 60000) % 60],
    ['sec', Math.floor(left / 1000) % 60],
  ]
  return (
    <div className="countdown" aria-label="Time left on the deal">
      {parts.map(([l, v]) => (
        <span key={l}>
          <b>{String(v).padStart(2, '0')}</b>
          <small>{l}</small>
        </span>
      ))}
    </div>
  )
}

export function Offer() {
  const section = useRef(null)
  const ctl = useMemo(() => ({ stack: 0 }), [])
  const { promo, applyPromo, openCart } = useCart()
  const { toast } = useToast()

  useGSAP(
    () => {
      gsap.to(ctl, {
        stack: 1,
        ease: 'none',
        scrollTrigger: { trigger: section.current, start: 'top 85%', end: 'center 55%', scrub: 0.6 },
      })
    },
    { scope: section },
  )

  const claim = () => {
    if (promo) {
      openCart()
      return
    }
    applyPromo(PROMO.code)
    setTimeout(() => scrollTo('#menu'), 500)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(PROMO.code)
      toast(`Copied ${PROMO.code}`)
    } catch {
      toast(`Your code: ${PROMO.code}`)
    }
  }

  return (
    <section id="offer" ref={section} className="offer" data-theme="red">
      <div className="offer-inner">
        <div className="offer-copy">
          <span className="eyebrow">06 · This week only</span>
          <Headline a="More pizza." b="More happiness." />
          <p className="offer-deal">{PROMO.headline}.</p>
          <p className="offer-text">
            {PROMO.description} Use code{' '}
            <button className="code-chip" onClick={copy} aria-label={`Copy code ${PROMO.code}`}>
              {PROMO.code}
            </button>
          </p>
          <Countdown />
          <Magnetic>
            <button className="btn-cream" onClick={claim}>
              {promo ? 'Deal unlocked · open your box' : 'Claim the deal'} <span aria-hidden="true">→</span>
            </button>
          </Magnetic>
        </div>
        <LazyStage
          name="offer"
          ctl={ctl}
          className="offer-stage"
          fallback={
            <div className="offer-svg">
              <PizzaSVG type="pepperoni" />
              <PizzaSVG type="margherita" />
              <PizzaSVG type="spicy" />
            </div>
          }
        />
      </div>
      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {Array.from({ length: 2 }).map((_, k) => (
            <span key={k}>
              More pizza <i>✺</i> More happiness <i>✺</i> Order 3, pay for 2 <i>✺</i> More pizza <i>✺</i> More happiness <i>✺</i>
              Order 3, pay for 2 <i>✺</i>{' '}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
