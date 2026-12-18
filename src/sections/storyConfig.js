import { scrollTo } from '../lib/scroll'

// Build stages on the bottom rail; `at` is story-timeline progress (0..1).
export const STAGES = [
  { id: 'dough', label: 'Dough', at: 0.265 },
  { id: 'sauce', label: 'Sauce', at: 0.375 },
  { id: 'cheese', label: 'Cheese', at: 0.485 },
  { id: 'toppings', label: 'Toppings', at: 0.595 },
  { id: 'bake', label: 'Bake', at: 0.685 },
  { id: 'serve', label: 'Serve', at: 0.815 },
]

export const BUILD_START = 0.2

// Copy blocks and where they live on the 0..100 timeline.
export const COPY = [
  { key: 'experience', a: 'Not just pizza.', b: "It's an experience.", sub: 'Five layers. Zero shortcuts. Watch it come apart, then build one with us.', range: [7, 19] },
  { key: 'build', a: 'Right then.', b: "Let's build one.", sub: 'Scroll slowly. Good things take ninety seconds.', range: [20.5, 26] },
  { key: 'dough', a: 'First, the', b: 'dough.', sub: 'Fermented for 48 hours. Rolled with love, and a little force.', range: [26.5, 37] },
  { key: 'sauce', a: 'Then the', b: 'sauce.', sub: 'San Marzano tomatoes and a pinch of salt. That is the whole recipe.', range: [37.5, 48] },
  { key: 'cheese', a: 'Cheese,', b: 'generously.', sub: 'Fior di latte, torn by hand and placed with zero restraint.', range: [48.5, 59] },
  { key: 'toppings', a: 'Now the', b: 'good stuff.', sub: 'Pepperoni that curls into crispy little cups. You are welcome.', range: [59.5, 68] },
  { key: 'bake', a: 'Into the', b: 'fire.', sub: '450°C. Ninety seconds. Everyone stand back.', range: [68.5, 80.5] },
  { key: 'serve', a: 'Basil,', b: 'then bliss.', sub: 'A few torn leaves and a snowfall of parmigiano. Done.', range: [81.5, 91.5] },
  { key: 'slice', a: 'Go on.', b: 'Take a slice.', sub: 'The cheese is holding on. Honestly, so are we.', range: [92, 101], cta: true },
]

export const LAYER_LABELS = [
  { t: 'Basil', s: 'torn, never cut' },
  { t: 'Pepperoni', s: 'cups of crispy joy' },
  { t: 'Fior di latte', s: 'from Agerola' },
  { t: 'San Marzano', s: 'crushed by hand' },
  { t: 'Dough', s: '48-hour ferment' },
]

export function scrollToStage(i) {
  const el = document.getElementById('story')
  if (!el) return
  const top = el.getBoundingClientRect().top + window.scrollY
  const len = el.offsetHeight - window.innerHeight
  scrollTo(top + len * (STAGES[i].at + 0.015))
}
