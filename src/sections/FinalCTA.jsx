import { useMemo, useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { useCart } from '../lib/cart'
import { useQuality } from '../lib/quality'
import { Headline } from '../components/Headline'
import { Magnetic } from '../components/Magnetic'
import { LazyStage } from '../components/LazyStage'
import { PizzaSVG } from '../components/PizzaSVG'

export function FinalCTA() {
  const section = useRef(null)
  const ctl = useMemo(() => ({ drop: 0, lid: 0 }), [])
  const { openCart } = useCart()
  const { use3D } = useQuality()

  useGSAP(
    () => {
      if (!use3D) return
      const tl = gsap.timeline({
        scrollTrigger: { trigger: section.current, start: 'top top', end: 'bottom bottom', scrub: 0.6 },
      })
      tl.to(ctl, { drop: 1, duration: 1, ease: 'none' }).to(ctl, { lid: 1, duration: 0.8, ease: 'power2.inOut' }).to({}, { duration: 0.3 })
    },
    { scope: section, dependencies: [use3D] },
  )

  return (
    <section id="order" ref={section} className={`final ${use3D ? 'is-pinned' : ''}`} data-theme="light">
      <div className="final-sticky">
        <LazyStage name="final" ctl={ctl} className="final-stage" fallback={<PizzaSVG type="margherita" className="final-svg" />} />
        <div className="final-copy">
          <span className="eyebrow">07 · Last call</span>
          <Headline a="Craving something" b="delicious?" />
          <p className="lede">Your next favourite pizza is just one click away.</p>
          <Magnetic strength={0.45}>
            <button className="btn-primary btn-xl" onClick={openCart}>
              Order your pizza <span aria-hidden="true">→</span>
            </button>
          </Magnetic>
        </div>
      </div>
    </section>
  )
}
