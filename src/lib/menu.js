export const SIZES = [
  { id: 's', label: 'Small', inches: 10, delta: -2 },
  { id: 'm', label: 'Classic', inches: 12, delta: 0 },
  { id: 'l', label: 'Large', inches: 14, delta: 3 },
]

export const PIZZAS = [
  {
    id: 'margherita',
    name: 'Margherita',
    kicker: 'The original. Still undefeated.',
    description: 'San Marzano tomato, fior di latte, torn basil and a ribbon of Sicilian olive oil.',
    price: 11.5,
    tags: ['Vegetarian'],
    color: '#2f7d32',
  },
  {
    id: 'pepperoni',
    name: 'Pepperoni',
    kicker: 'Curls into crispy little cups.',
    description: 'Cupped pepperoni on mozzarella and tomato. Every cup holds a tiny pool of happiness.',
    price: 13.5,
    tags: ['Bestseller'],
    color: '#c8261b',
  },
  {
    id: 'four-cheese',
    name: 'Four Cheese',
    kicker: 'No sauce. No regrets.',
    description: 'Fior di latte, gorgonzola dolce, fontina and a snowfall of 24-month parmigiano.',
    price: 14,
    tags: ['Vegetarian'],
    color: '#d9a531',
  },
  {
    id: 'veggie',
    name: 'Veggie Supreme',
    kicker: 'Basically a salad. Basically.',
    description: 'Roasted peppers, red onion, mushrooms and black olives on tomato and mozzarella.',
    price: 13,
    tags: ['Vegetarian'],
    color: '#5c8f2a',
  },
  {
    id: 'spicy',
    name: 'Spicy Italian',
    kicker: 'Bring a napkin. Maybe two.',
    description: "Spicy salami, 'nduja, fresh chilli and a drizzle of hot honey on mozzarella and tomato.",
    price: 14.5,
    tags: ['Hot'],
    color: '#a3160d',
  },
]

export const pizzaById = (id) => PIZZAS.find((p) => p.id === id)
export const sizeById = (id) => SIZES.find((s) => s.id === id)
export const priceFor = (id, size = 'm') => pizzaById(id).price + sizeById(size).delta

export const PROMO = {
  code: 'MOREPIZZA',
  headline: 'Order 3, pay for 2',
  description: 'Every third pizza is on us. The cheapest one, but still.',
}

export const DELIVERY_FEE = 2.5
export const FREE_DELIVERY_OVER = 30

export const money = (n) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(n)
