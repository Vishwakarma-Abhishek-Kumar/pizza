import { useEffect, useRef } from 'react'
import { onScroll } from '../lib/scroll'
import { useUI } from '../lib/store'
import { STAGES, scrollToStage } from '../sections/storyConfig'

const LABELS = {
  hero: 'Scroll to cook',
  menu: 'Pick a pizza',
  ingredients: 'Meet the ingredients',
  craft: 'How we make it',
  offer: 'Grab the deal',
  order: 'Hungry yet?',
}

// The rail along the bottom: what's happening, the build stages, and page progress.
export function BottomBar() {
  const pct = useRef(null)
  const stage = useUI((s) => s.storyStage)
  const inBuild = useUI((s) => s.inBuild)
  const section = useUI((s) => s.section)

  useEffect(() => {
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      const p = max > 0 ? Math.round((window.scrollY / max) * 100) : 0
      if (pct.current) pct.current.textContent = `${p}%`
    }
    update()
    return onScroll(update)
  }, [])

  return (
    <div className="bottom-bar" aria-label="Page progress">
      <span className="bb-hint">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 1 V11 M2 7 L6 11 L10 7" fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
        {inBuild ? 'Scroll to cook' : LABELS[section] || LABELS.hero}
      </span>
      <ol className={`bb-stages ${inBuild ? 'is-on' : ''}`} aria-hidden={!inBuild}>
        {STAGES.map((s, i) => (
          <li key={s.id}>
            <button
              className={i === stage ? 'is-active' : i < stage ? 'is-done' : ''}
              onClick={() => scrollToStage(i)}
              tabIndex={inBuild ? 0 : -1}
            >
              {s.label}
            </button>
          </li>
        ))}
      </ol>
      <span className="bb-pct" ref={pct}>
        0%
      </span>
    </div>
  )
}
