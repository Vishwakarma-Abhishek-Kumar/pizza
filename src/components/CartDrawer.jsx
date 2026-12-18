import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useCart } from '../lib/cart'
import { FREE_DELIVERY_OVER, PIZZAS, PROMO, money, pizzaById, priceFor, sizeById } from '../lib/menu'
import { lockScroll } from '../lib/scroll'
import { PizzaSVG } from './PizzaSVG'

function Row({ label, value, strong, tone }) {
  return (
    <div className={`total-row ${strong ? 'is-strong' : ''} ${tone || ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}

export function CartDrawer() {
  const cart = useCart()
  const { items, totals, promo, drawerOpen, closeCart } = cart
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const closeRef = useRef(null)

  useEffect(() => {
    lockScroll(drawerOpen)
    if (!drawerOpen) return
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && closeCart()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerOpen, closeCart])

  const submitPromo = (e) => {
    e.preventDefault()
    const res = cart.applyPromo(code)
    setError(res.ok ? '' : res.message)
    if (res.ok) setCode('')
  }

  return (
    <AnimatePresence>
      {drawerOpen && (
        <>
          <motion.div
            className="overlay"
            onClick={closeCart}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.aside
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 280 }}
          >
            <header className="drawer-head">
              <h2 id="drawer-title">
                Your box <span className="drawer-count">{totals.count}</span>
              </h2>
              <button ref={closeRef} className="icon-btn" onClick={closeCart} aria-label="Close your box">
                ×
              </button>
            </header>

            <div className="drawer-body" data-lenis-prevent>
              {items.length === 0 ? (
                <div className="empty">
                  <p className="empty-title">Your box is empty.</p>
                  <p className="empty-sub">Every pizza is one click away. Pick one:</p>
                  <ul className="quick-add">
                    {PIZZAS.map((p) => (
                      <li key={p.id}>
                        <button onClick={(e) => cart.add(p.id, 'm', 1, e.currentTarget)}>
                          <PizzaSVG type={p.id} className="qa-pizza" />
                          <span className="qa-name">{p.name}</span>
                          <span className="qa-price">{money(p.price)}</span>
                          <span className="qa-plus" aria-hidden="true">+</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <ul className="cart-items">
                  <AnimatePresence initial={false}>
                    {items.map((it) => {
                      const p = pizzaById(it.id)
                      return (
                        <motion.li
                          key={it.key}
                          layout
                          initial={{ opacity: 0, x: 40 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 60, height: 0, marginBottom: 0 }}
                          className="cart-item"
                        >
                          <PizzaSVG type={it.id} className="ci-pizza" />
                          <div className="ci-info">
                            <span className="ci-name">{p.name}</span>
                            <span className="ci-size">
                              {sizeById(it.size).label} · {sizeById(it.size).inches}″
                            </span>
                            <div className="stepper" role="group" aria-label={`Quantity of ${p.name}`}>
                              <button onClick={() => cart.setQty(it.key, it.qty - 1)} aria-label="One less">
                                −
                              </button>
                              <span aria-live="polite">{it.qty}</span>
                              <button onClick={() => cart.setQty(it.key, it.qty + 1)} aria-label="One more" disabled={it.qty >= 20}>
                                +
                              </button>
                            </div>
                          </div>
                          <div className="ci-right">
                            <span className="ci-price">{money(priceFor(it.id, it.size) * it.qty)}</span>
                            <button className="ci-remove" onClick={() => cart.remove(it.key)}>
                              Remove
                            </button>
                          </div>
                        </motion.li>
                      )
                    })}
                  </AnimatePresence>
                </ul>
              )}
              {items.length > 0 && promo && totals.untilFree > 0 && (
                <p className="deal-progress">
                  {totals.untilFree === 3
                    ? 'Deal on: every 3rd pizza is free.'
                    : `Add ${totals.untilFree} more ${totals.untilFree === 1 ? 'pizza' : 'pizzas'} and the cheapest one is on us.`}
                </p>
              )}
            </div>

            {items.length > 0 && (
              <footer className="drawer-foot">
                {promo ? (
                  <div className="promo-on">
                    <span>
                      <strong>{PROMO.code}</strong> · {PROMO.headline}
                    </span>
                    <button className="link" onClick={cart.removePromo}>
                      Remove
                    </button>
                  </div>
                ) : (
                  <form className="promo-form" onSubmit={submitPromo}>
                    <label htmlFor="promo" className="sr-only">
                      Promo code
                    </label>
                    <input
                      id="promo"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Promo code"
                      autoComplete="off"
                      aria-invalid={!!error}
                      aria-describedby={error ? 'promo-error' : undefined}
                    />
                    <button type="submit">Apply</button>
                    {error && (
                      <span id="promo-error" className="form-error" role="alert">
                        {error}
                      </span>
                    )}
                  </form>
                )}
                <Row label="Subtotal" value={money(totals.subtotal)} />
                {totals.discount > 0 && <Row label="Free pizza" value={`− ${money(totals.discount)}`} tone="is-deal" />}
                <Row
                  label="Delivery"
                  value={totals.delivery === 0 ? 'Free' : money(totals.delivery)}
                />
                {totals.delivery > 0 && (
                  <p className="hint">Free delivery over {money(FREE_DELIVERY_OVER)}.</p>
                )}
                <Row label="Total" value={money(totals.total)} strong />
                <button className="btn-primary btn-block" onClick={cart.openCheckout}>
                  Checkout · {money(totals.total)}
                </button>
              </footer>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
