import { useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { useQuality } from '../lib/quality'
import { Headline } from '../components/Headline'
import { LazyStage } from '../components/LazyStage'
import { PizzaSVG } from '../components/PizzaSVG'

const STEPS = [
  { title: 'Knead', text: 'Flour, water, salt, a little yeast. Then 48 hours of doing nothing, which is the hard part.' },
  { title: 'Stretch', text: 'By hand, from the middle out, pushing the air into the crust. A spin or two, for style.' },
  { title: 'Dress', text: 'Sauce, cheese, basil. Less is more. More is also fine.' },
  { title: 'Fire', text: '450°C of oak fire, ninety seconds, one turn of the peel. Leopard spots every time.' },
]

export function Craft() {
  const section = useRef(null)
  const bar = useRef(null)
  const ctl = useMemo(() => ({ step: 0 }), [])
  const [active, setActive] = useState(0)
  const { use3D } = useQuality()

  useGSAP(
    () => {
      if (!use3D) return
      gsap.to(ctl, {
        step: 4,
        ease: 'none',
        scrollTrigger: {
          trigger: section.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.5,
          onUpdate: (self) => {
            setActive(Math.min(3, Math.floor(self.progress * 4)))
            if (bar.current) bar.current.style.transform = `scaleX(${self.progress})`
          },
        },
      })
    },
    { scope: section, dependencies: [use3D] },
  )

  return (
    <section id="craft" ref={section} className={`craft ${use3D ? 'is-pinned' : ''}`} data-theme="light">
      <div className="craft-sticky">
        <div className="craft-copy">
          <span className="eyebrow">05 · Our craft</span>
          <Headline a="Made with passion." b="Baked to perfection." />
          <ol className="craft-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className={!use3D || i === active ? 'is-active' : i < active ? 'is-done' : ''}>
                <span className="cs-num">0{i + 1}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          {use3D && (
            <div className="craft-progress" aria-hidden="true">
              <i ref={bar} />
            </div>
          )}
        </div>
        <LazyStage name="craft" ctl={ctl} className="craft-stage" fallback={<PizzaSVG type="margherita" className="craft-svg" />} />
      </div>
    </section>
  )
}
