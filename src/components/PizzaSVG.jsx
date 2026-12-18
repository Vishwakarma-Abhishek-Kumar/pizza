import { useId, useMemo } from 'react'
import { mulberry32 } from '../lib/rng'

// 2D fallback used when WebGL is unavailable, for reduced motion, and while 3D loads.
const TOPPINGS = {
  house: [['pep', 13], ['basil', 5]],
  margherita: [['basil', 7]],
  pepperoni: [['pep', 17]],
  'four-cheese': [['gorg', 7], ['font', 8]],
  veggie: [['pepR', 4], ['pepG', 4], ['pepY', 3], ['olive', 8], ['mush', 6]],
  spicy: [['salami', 11], ['chili', 12]],
}

function scatter(rng, n, rMax, minD, taken) {
  const out = []
  let tries = 0
  while (out.length < n && tries < n * 80) {
    tries++
    const r = Math.sqrt(rng()) * rMax
    const a = rng() * Math.PI * 2
    const p = { x: 100 + Math.cos(a) * r, y: 100 + Math.sin(a) * r, rot: rng() * 360, s: 0.85 + rng() * 0.3 }
    if ([...taken, ...out].every((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 > minD * minD)) out.push(p)
  }
  taken.push(...out)
  return out
}

const Leaf = ({ x, y, rot, s }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <path d="M0,-11 C8,-6 8,6 0,11 C-8,6 -8,-6 0,-11Z" fill="#3a8a2e" />
    <path d="M0,-10 L0,10" stroke="#8bc56b" strokeWidth="1" />
  </g>
)

export function PizzaSVG({ type = 'house', stage = 5, className = '', label }) {
  const uid = useId().replace(/:/g, '')
  const baked = stage >= 5
  const { cheese, tops, spots } = useMemo(() => {
    const rng = mulberry32(type.length * 101 + 7)
    const taken = []
    const cheese = scatter(rng, 14, 58, 18, [])
    const tops = (TOPPINGS[type] || []).map(([k, n]) => [k, scatter(rng, n, 60, 15, taken)])
    const spots = Array.from({ length: 34 }, () => {
      const a = rng() * Math.PI * 2
      const r = 80 + rng() * 9
      return { x: 100 + Math.cos(a) * r, y: 100 + Math.sin(a) * r, r: 1 + rng() * 2.6 }
    })
    return { cheese, tops, spots }
  }, [type])
  const bianca = type === 'four-cheese'

  return (
    <svg viewBox="0 0 200 200" className={`pizza-svg ${className}`} role="img" aria-label={label || `${type} pizza`}>
      <defs>
        <radialGradient id={`c${uid}`} cx="50%" cy="45%" r="55%">
          <stop offset="0.7" stopColor={baked ? '#e7b26a' : '#f3dfb6'} />
          <stop offset="0.92" stopColor={baked ? '#cf8a3e' : '#e9cf9e'} />
          <stop offset="1" stopColor={baked ? '#a9632b' : '#d9b97f'} />
        </radialGradient>
        <radialGradient id={`s${uid}`} cx="45%" cy="40%" r="60%">
          <stop offset="0" stopColor={bianca ? '#f6ead0' : '#d1361c'} />
          <stop offset="1" stopColor={bianca ? '#ead7b0' : '#a51f0d'} />
        </radialGradient>
        <radialGradient id={`p${uid}`} cx="40%" cy="35%" r="65%">
          <stop offset="0" stopColor="#c23a26" />
          <stop offset="0.85" stopColor="#9b2216" />
          <stop offset="1" stopColor="#5e110a" />
        </radialGradient>
        <filter id={`b${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <circle cx="102" cy="106" r="90" fill="rgba(60,30,10,.18)" filter={`url(#b${uid})`} />
      {stage >= 1 && <circle cx="100" cy="100" r="90" fill={`url(#c${uid})`} />}
      {baked && spots.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="rgba(45,22,10,.7)" />)}
      {stage >= 2 && <circle cx="100" cy="100" r="74" fill={`url(#s${uid})`} />}
      {stage >= 3 &&
        cheese.map((c, i) => (
          <g key={i}>
            <circle cx={c.x} cy={c.y} r={(baked ? 14 : 9) * c.s} fill={baked ? '#f8e2a8' : '#fdf6e6'} />
            {baked && <circle cx={c.x + 3} cy={c.y - 2} r={3 * c.s} fill="rgba(205,140,60,.55)" />}
          </g>
        ))}
      {stage >= 4 &&
        tops.map(([k, pts]) =>
          pts.map((p, i) => {
            const key = `${k}${i}`
            if (k === 'basil') return stage >= 5 ? <Leaf key={key} {...p} /> : null
            if (k === 'pep' || k === 'salami')
              return <circle key={key} cx={p.x} cy={p.y} r={(k === 'salami' ? 10 : 8.5) * p.s} fill={`url(#p${uid})`} />
            if (k === 'olive')
              return <circle key={key} cx={p.x} cy={p.y} r={4} fill="none" stroke="#2a1d24" strokeWidth="3" />
            if (k === 'chili')
              return <circle key={key} cx={p.x} cy={p.y} r={2.6} fill="none" stroke="#d8241a" strokeWidth="1.8" />
            if (k === 'mush')
              return <ellipse key={key} cx={p.x} cy={p.y} rx={7} ry={5} fill="#dcc6a3" transform={`rotate(${p.rot} ${p.x} ${p.y})`} />
            if (k === 'gorg') return <circle key={key} cx={p.x} cy={p.y} r={7 * p.s} fill="#eef0e2" stroke="#6b8a7e" strokeWidth="1" />
            if (k === 'font') return <circle key={key} cx={p.x} cy={p.y} r={7 * p.s} fill="#f0c95f" />
            const color = { pepR: '#c62a17', pepG: '#3f8a28', pepY: '#e9b21f' }[k]
            return (
              <path
                key={key}
                d={`M${p.x - 8},${p.y} q8,-9 16,0`}
                fill="none"
                stroke={color}
                strokeWidth="3.4"
                strokeLinecap="round"
                transform={`rotate(${p.rot} ${p.x} ${p.y})`}
              />
            )
          }),
        )}
    </svg>
  )
}

export function IngredientSVG({ kind }) {
  return (
    <svg viewBox="0 0 120 120" className="ingredient-svg" role="img" aria-label={kind}>
      <ellipse cx="60" cy="104" rx="38" ry="6" fill="rgba(60,30,10,.12)" />
      {kind === 'tomato' && (
        <>
          <circle cx="60" cy="64" r="34" fill="#d4210f" />
          <path d="M60,32 l6,-8 l2,10 l10,-2 l-8,8 l8,6 l-12,-2 l-6,8 l-6,-8 l-12,2 l8,-6 l-8,-8 l10,2 l2,-10z" fill="#3f7d2b" />
          <ellipse cx="48" cy="54" rx="8" ry="5" fill="rgba(255,255,255,.35)" />
        </>
      )}
      {kind === 'mozzarella' && (
        <>
          <circle cx="60" cy="66" r="34" fill="#fcf8ef" stroke="#eee4cf" strokeWidth="2" />
          <ellipse cx="48" cy="54" rx="10" ry="6" fill="#ffffff" />
        </>
      )}
      {kind === 'basil' && (
        <g transform="translate(60 62) scale(3.2)">
          <path d="M0,-11 C8,-6 8,6 0,11 C-8,6 -8,-6 0,-11Z" fill="#3a8a2e" />
          <path d="M0,-10 L0,10" stroke="#8bc56b" strokeWidth=".6" />
        </g>
      )}
      {kind === 'oil' && (
        <>
          <path d="M52,20 h16 v16 q14,10 14,26 v38 q0,6 -6,6 h-32 q-6,0 -6,-6 v-38 q0,-16 14,-26z" fill="#d9b23c" />
          <rect x="44" y="64" width="32" height="20" rx="2" fill="#f6efdc" />
        </>
      )}
      {kind === 'dough' && <path d="M24,92 q-6,-40 36,-44 q42,4 36,44 z" fill="#efd8ab" />}
    </svg>
  )
}
