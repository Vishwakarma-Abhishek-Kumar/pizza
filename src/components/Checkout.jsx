import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useCart } from '../lib/cart'
import { money } from '../lib/menu'
import { lockScroll } from '../lib/scroll'
import { PizzaSVG } from './PizzaSVG'

const EMPTY = { name: '', phone: '', address: '', notes: '', time: 'asap', pay: 'card' }

function validate(f, mode) {
  const e = {}
  if (f.name.trim().length < 2) e.name = 'Who is this pizza for?'
  if (f.phone.replace(/\D/g, '').length < 7) e.phone = 'We need a number to call when we arrive.'
  if (mode === 'delivery' && f.address.trim().length < 5) e.address = 'Where should we bring it?'
  return e
}

// Mock checkout: validates, then confirms. Nothing is sent or charged.
export function Checkout() {
  const { checkoutOpen, closeCheckout, items, totals, clear } = useCart()
  const [mode, setMode] = useState('delivery')
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [done, setDone] = useState(null)
  const first = useRef(null)

  const close = () => {
    closeCheckout()
    if (done) {
      setDone(null)
      setForm(EMPTY)
    }
  }
  const closeRef = useRef(close)
  closeRef.current = close

  useEffect(() => {
    lockScroll(checkoutOpen)
    if (!checkoutOpen) return
    const t = setTimeout(() => first.current?.focus(), 50)
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [checkoutOpen])

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setErrors((er) => (er[k] ? { ...er, [k]: undefined } : er))
  }
  // pickup orders pay no delivery fee
  const payable = mode === 'pickup' ? totals.total - totals.delivery : totals.total

  const submit = (e) => {
    e.preventDefault()
    const errs = validate(form, mode)
    setErrors(errs)
    if (Object.keys(errs).length) return
    setDone({
      number: `FF-${Math.floor(1000 + Math.random() * 9000)}`,
      eta: mode === 'delivery' ? 35 : 20,
      total: payable,
      count: totals.count,
      name: form.name.trim().split(' ')[0],
    })
    clear()
  }

  const field = (k, label, props = {}) => (
    <label className={`field ${errors[k] ? 'has-error' : ''}`}>
      <span>{label}</span>
      <input
        value={form[k]}
        onChange={set(k)}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `err-${k}` : undefined}
        {...props}
      />
      {errors[k] && (
        <em id={`err-${k}`} className="form-error">
          {errors[k]}
        </em>
      )}
    </label>
  )

  return (
    <AnimatePresence>
      {checkoutOpen && (
        <motion.div
          className="modal-wrap"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => e.target === e.currentTarget && close()}
        >
          <motion.div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-title"
            initial={{ y: 60, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 260 }}
            data-lenis-prevent
          >
            <button className="icon-btn modal-close" onClick={close} aria-label="Close checkout">
              ×
            </button>
            {done ? (
              <div className="confirm">
                <motion.div
                  className="confirm-pizza"
                  initial={{ rotate: -120, scale: 0.4 }}
                  animate={{ rotate: 0, scale: 1 }}
                  transition={{ type: 'spring', damping: 12 }}
                >
                  <PizzaSVG type="house" />
                </motion.div>
                <h2 id="checkout-title" className="headline small">
                  <span className="line-a">Grazie, {done.name}.</span>
                  <span className="line-b">It's in the oven.</span>
                </h2>
                <p>
                  Order <strong>{done.number}</strong> · {done.count} {done.count === 1 ? 'pizza' : 'pizzas'} ·{' '}
                  {money(done.total)}
                </p>
                <p className="muted">
                  {mode === 'delivery' ? `At your door in about ${done.eta} minutes.` : `Ready for pickup in about ${done.eta} minutes.`}
                </p>
                <p className="demo-note">This is a demo site: no order was placed and nothing was charged.</p>
                <button className="btn-primary" onClick={close}>
                  Back to the pizza
                </button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate>
                <h2 id="checkout-title" className="headline small">
                  <span className="line-a">Almost</span>
                  <span className="line-b">there.</span>
                </h2>
                {items.length === 0 ? (
                  <p>Your box is empty. Add a pizza first.</p>
                ) : (
                  <>
                    <div className="segmented" role="radiogroup" aria-label="Delivery or pickup">
                      {['delivery', 'pickup'].map((m) => (
                        <button
                          type="button"
                          key={m}
                          role="radio"
                          aria-checked={mode === m}
                          className={mode === m ? 'is-active' : ''}
                          onClick={() => setMode(m)}
                        >
                          {m === 'delivery' ? 'Delivery' : 'Pickup'}
                        </button>
                      ))}
                    </div>
                    {field('name', 'Name', { ref: first, autoComplete: 'name' })}
                    {field('phone', 'Phone', { type: 'tel', autoComplete: 'tel', inputMode: 'tel' })}
                    {mode === 'delivery' && field('address', 'Address', { autoComplete: 'street-address' })}
                    <label className="field">
                      <span>When</span>
                      <select value={form.time} onChange={set('time')}>
                        <option value="asap">As soon as possible</option>
                        <option value="30">In 30 minutes</option>
                        <option value="60">In an hour</option>
                      </select>
                    </label>
                    <fieldset className="pay">
                      <legend>Pay at the door</legend>
                      {[
                        ['card', 'Card'],
                        ['cash', 'Cash'],
                      ].map(([v, l]) => (
                        <label key={v} className={form.pay === v ? 'is-active' : ''}>
                          <input type="radio" name="pay" value={v} checked={form.pay === v} onChange={set('pay')} />
                          {l}
                        </label>
                      ))}
                    </fieldset>
                    <label className="field">
                      <span>Notes for the kitchen (optional)</span>
                      <input value={form.notes} onChange={set('notes')} placeholder="Extra crispy, ring twice…" />
                    </label>
                    <button className="btn-primary btn-block" type="submit">
                      Place order · {money(payable)}
                    </button>
                    <p className="demo-note">Demo checkout: nothing is sent or charged.</p>
                  </>
                )}
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
