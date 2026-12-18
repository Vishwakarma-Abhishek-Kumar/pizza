import manifest from './manifest.json'
import { scrollTo } from '../lib/scroll'

export { manifest }

// Scroll length of the film: viewport heights per frame.
export const VH_PER_FRAME = { desktop: 1.4, phone: 1.1 }

const shotById = Object.fromEntries(manifest.shots.map((s) => [s.id, s]))
export const shot = (id) => shotById[id] ?? { start: 0, count: 1 }

// Bottom-bar stages; each starts at the first frame of its shot.
export const STAGES = [
  { id: 'dough', label: 'Dough', shot: '03-dough' },
  { id: 'sauce', label: 'Sauce', shot: '06-sauce' },
  { id: 'cheese', label: 'Cheese', shot: '07-cheese' },
  { id: 'pepperoni', label: 'Pepperoni', shot: '08-toppings' },
  { id: 'bake', label: 'Bake', shot: '09-oven' },
  { id: 'basil', label: 'Basil', shot: '11-basil' },
  { id: 'box', label: 'Box', shot: '13-box' },
]

// One caption per shot. The hero (shot 01) and the finale (shot 13) have their own layout in Film.jsx.
export const CAPTIONS = [
  { shot: '02-experience', a: 'Not just pizza.', b: "It's an experience.", sub: 'Three tiny chefs. One very big pizza.' },
  { shot: '03-dough', a: 'First, the', b: 'dough.', sub: 'Forty-eight hours of rest. Then Bruno happens.' },
  { shot: '04-stretch', a: 'Stretch it', b: 'by hand.', sub: 'From the middle out, so the crust puffs.' },
  { shot: '05-no-pin', a: 'Rolling pin?', b: 'Not here.', sub: 'In Naples dough is stretched, never rolled.' },
  { shot: '06-sauce', a: 'Then the', b: 'sauce.', sub: 'San Marzano tomatoes and a pinch of salt.' },
  { shot: '07-cheese', a: 'Cheese,', b: 'generously.', sub: 'Fior di latte, torn by hand. Some of it thrown.' },
  { shot: '08-toppings', a: 'Now the', b: 'good stuff.', sub: 'Pepperoni that curls into crispy little cups.' },
  { shot: '09-oven', a: 'Into the', b: 'fire.', sub: '450°C of oak fire. Everyone stand back.' },
  { shot: '10-bake', a: 'Ninety', b: 'seconds.', sub: 'The crust puffs. The cheese blisters.' },
  { shot: '11-basil', a: 'Basil,', b: 'then bliss.', sub: 'Fresh leaves go on last, so they stay green.' },
  { shot: '12-slice', a: 'Go on.', b: 'Take a slice.', sub: 'The cheese is holding on. Honestly, so are we.' },
]

export function scrollToStage(i) {
  const el = document.getElementById('top')?.querySelector('.film')
  if (!el) return
  const top = el.getBoundingClientRect().top + window.scrollY
  const len = el.offsetHeight - window.innerHeight
  const frame = shot(STAGES[i].shot).start + 4
  scrollTo(top + (len * frame) / Math.max(1, manifest.total - 1))
}
