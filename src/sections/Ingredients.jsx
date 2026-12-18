import { useMemo, useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { useQuality } from '../lib/quality'
import { Headline } from '../components/Headline'
import { LazyStage } from '../components/LazyStage'
import { IngredientSVG } from '../components/PizzaSVG'

const ITEMS = [
  { kind: 'tomato', name: 'San Marzano tomatoes', origin: 'Agro Sarnese-Nocerino, Campania', fact: 'Picked ripe, crushed by hand, never cooked before they meet the oven.' },
  { kind: 'mozzarella', name: 'Fior di latte', origin: 'Agerola, Campania', fact: 'Delivered every morning. Torn, never shredded, so it melts into pools.' },
  { kind: 'basil', name: 'Genovese basil', origin: 'Grown on our rooftop', fact: 'Added after the bake so it stays green and smells like July.' },
  { kind: 'oil', name: 'Extra virgin olive oil', origin: 'Nocellara del Belice, Sicily', fact: 'Cold-pressed and peppery, finished in a ribbon over every pie.' },
  { kind: 'dough', name: 'Handmade dough', origin: 'Tipo 00 flour, sea salt, time', fact: 'Fermented for 48 hours so it puffs, blisters and stays light.' },
]

function Card({ item, index }) {
  const ref = useRef(null)
  const ctl = useMemo(() => ({ reveal: 0, hover: 0 }), [])
  const { reduced } = useQuality()

  useGSAP(
    () => {
      if (reduced) {
        ctl.reveal = 1
        return
      }
      gsap.from(ref.current, {
        y: 80,
        autoAlpha: 0,
        duration: 1.1,
        ease: 'power3.out',
        delay: (index % 3) * 0.08,
        clearProps: 'transform,opacity,visibility',
        scrollTrigger: { trigger: ref.current, start: 'top 90%', once: true },
      })
      gsap.to(ctl, {
        reveal: 1,
        duration: 1.6,
        ease: 'power2.out',
        delay: 0.15 + (index % 3) * 0.1,
        scrollTrigger: { trigger: ref.current, start: 'top 80%', once: true },
      })
    },
    { scope: ref },
  )

  const hover = (v) => () => gsap.to(ctl, { hover: v, duration: 0.6, ease: 'power2.out' })

  return (
    <li
      ref={ref}
      className={`ing-card ing-${item.kind}`}
      tabIndex={0}
      onPointerEnter={hover(1)}
      onPointerLeave={hover(0)}
      onFocus={hover(1)}
      onBlur={hover(0)}
    >
      <LazyStage name="ingredient" kind={item.kind} ctl={ctl} className="ing-stage" fallback={<IngredientSVG kind={item.kind} />} />
      <div className="ing-text">
        <span className="ing-num">0{index + 1}</span>
        <h3>{item.name}</h3>
        <p className="ing-origin">{item.origin}</p>
        <p className="ing-fact">{item.fact}</p>
      </div>
    </li>
  )
}

export function Ingredients() {
  return (
    <section id="ingredients" className="ingredients" data-theme="cream">
      <div className="section-head">
        <span className="eyebrow">04 · What goes in</span>
        <Headline a="Fresh ingredients." b="No shortcuts." />
        <p className="lede">Five things, sourced like we mean it. Hover one to meet it properly.</p>
      </div>
      <ul className="ing-grid">
        {ITEMS.map((item, i) => (
          <Card key={item.kind} item={item} index={i} />
        ))}
      </ul>
    </section>
  )
}
