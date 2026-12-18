import { useState } from 'react'
import { useCart } from '../lib/cart'
import { PIZZAS, SIZES, money, priceFor } from '../lib/menu'
import { manifest } from '../film/filmConfig'
import { Headline } from '../components/Headline'
import { Magnetic } from '../components/Magnetic'

function PizzaCard({ pizza, index }) {
  const { add } = useCart()
  const [size, setSize] = useState('m')
  return (
    <li className="pz-card">
      <div className="pz-img">
        <img src={`/menu/${pizza.id}.webp?v=${manifest.version}`} alt={`${pizza.name} pizza`} width="800" height="800" loading="lazy" />
        <span className="pz-num">0{index + 1}</span>
      </div>
      <div className="pz-body">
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
        <div className="sizes" role="radiogroup" aria-label={`${pizza.name} size`}>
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
            <button className="btn-primary" onClick={(e) => add(pizza.id, size, 1, e.currentTarget)}>
              Add to box <span aria-hidden="true">+</span>
            </button>
          </Magnetic>
        </div>
      </div>
    </li>
  )
}

export function Menu() {
  return (
    <section id="menu" className="menu" data-theme="light">
      <div className="section-head">
        <span className="eyebrow">Our pizzas</span>
        <Headline a="Meet your new" b="favourite slice." />
        <p className="lede">Five pizzas, all made the way the chefs just showed you.</p>
      </div>
      <ul className="pz-grid">
        {PIZZAS.map((p, i) => (
          <PizzaCard key={p.id} pizza={p} index={i} />
        ))}
      </ul>
    </section>
  )
}
