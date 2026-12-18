import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react'
import { DELIVERY_FEE, FREE_DELIVERY_OVER, PROMO, pizzaById, priceFor, sizeById } from './menu'

const STORAGE_KEY = 'forno-felice-cart-v1'

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved && Array.isArray(saved.items)) {
      return {
        items: saved.items.filter((i) => pizzaById(i.id) && sizeById(i.size) && i.qty > 0),
        promo: saved.promo === PROMO.code ? saved.promo : null,
      }
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return { items: [], promo: null }
}

function reducer(state, action) {
  switch (action.type) {
    case 'add': {
      const key = `${action.id}:${action.size}`
      const exists = state.items.some((i) => i.key === key)
      const items = exists
        ? state.items.map((i) => (i.key === key ? { ...i, qty: Math.min(20, i.qty + action.qty) } : i))
        : [...state.items, { key, id: action.id, size: action.size, qty: action.qty }]
      return { ...state, items }
    }
    case 'qty': {
      const items = state.items
        .map((i) => (i.key === action.key ? { ...i, qty: Math.min(20, action.qty) } : i))
        .filter((i) => i.qty > 0)
      return { ...state, items }
    }
    case 'remove':
      return { ...state, items: state.items.filter((i) => i.key !== action.key) }
    case 'promo':
      return { ...state, promo: action.code }
    case 'clear':
      return { items: [], promo: null }
    default:
      return state
  }
}

export function computeTotals(items, promo) {
  const units = items.flatMap((i) => Array(i.qty).fill(priceFor(i.id, i.size)))
  const subtotal = units.reduce((a, b) => a + b, 0)
  let discount = 0
  if (promo === PROMO.code) {
    const free = Math.floor(units.length / 3)
    discount = [...units].sort((a, b) => a - b).slice(0, free).reduce((a, b) => a + b, 0)
  }
  const net = subtotal - discount
  const delivery = units.length === 0 || net >= FREE_DELIVERY_OVER ? 0 : DELIVERY_FEE
  return {
    count: units.length,
    subtotal,
    discount,
    delivery,
    total: net + delivery,
    // pizzas still needed for the next free one (only when the deal is on)
    untilFree: promo === PROMO.code ? 3 - (units.length % 3) : null,
  }
}

const CartContext = createContext(null)
const ToastContext = createContext(null)

export function CartProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, load)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [bump, setBump] = useState(0)
  const [flights, setFlights] = useState([])
  const [toasts, setToasts] = useState([])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const toast = useCallback((message, tone = 'default') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, message, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200)
  }, [])

  const add = useCallback(
    (id, size = 'm', qty = 1, fromEl = null) => {
      dispatch({ type: 'add', id, size, qty })
      const pizza = pizzaById(id)
      if (fromEl) {
        const r = fromEl.getBoundingClientRect()
        const fid = Math.random().toString(36).slice(2)
        setFlights((f) => [...f, { id: fid, type: id, x: r.left + r.width / 2, y: r.top + r.height / 2 }])
      } else {
        setBump((b) => b + 1)
      }
      toast(`${pizza.name} (${sizeById(size).label}) added to your box`)
    },
    [toast],
  )

  const landFlight = useCallback((fid) => {
    setFlights((f) => f.filter((x) => x.id !== fid))
    setBump((b) => b + 1)
  }, [])

  const applyPromo = useCallback(
    (raw) => {
      const code = String(raw || '').trim().toUpperCase()
      if (code === PROMO.code) {
        dispatch({ type: 'promo', code })
        toast(`Deal unlocked: ${PROMO.headline.toLowerCase()}`, 'success')
        return { ok: true }
      }
      return { ok: false, message: 'That code is not on the menu.' }
    },
    [toast],
  )

  const totals = useMemo(() => computeTotals(state.items, state.promo), [state])

  const value = useMemo(
    () => ({
      items: state.items,
      promo: state.promo,
      totals,
      add,
      setQty: (key, qty) => dispatch({ type: 'qty', key, qty }),
      remove: (key) => dispatch({ type: 'remove', key }),
      clear: () => dispatch({ type: 'clear' }),
      removePromo: () => dispatch({ type: 'promo', code: null }),
      applyPromo,
      drawerOpen,
      openCart: () => setDrawerOpen(true),
      closeCart: () => setDrawerOpen(false),
      checkoutOpen,
      openCheckout: () => {
        setDrawerOpen(false)
        setCheckoutOpen(true)
      },
      closeCheckout: () => setCheckoutOpen(false),
      bump,
      flights,
      landFlight,
    }),
    [state, totals, add, applyPromo, drawerOpen, checkoutOpen, bump, flights, landFlight],
  )

  return (
    <ToastContext.Provider value={{ toast, toasts }}>
      <CartContext.Provider value={value}>{children}</CartContext.Provider>
    </ToastContext.Provider>
  )
}

export const useCart = () => useContext(CartContext)
export const useToast = () => useContext(ToastContext)
