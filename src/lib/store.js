import { useSyncExternalStore } from 'react'

// Minimal shared store for values that change on scroll (story stage, active section).
function createStore(initial) {
  let state = initial
  const subs = new Set()
  return {
    get: () => state,
    set: (patch) => {
      const next = { ...state, ...patch }
      if (Object.keys(patch).every((k) => Object.is(state[k], next[k]))) return
      state = next
      subs.forEach((fn) => fn())
    },
    subscribe: (fn) => {
      subs.add(fn)
      return () => subs.delete(fn)
    },
  }
}

export const ui = createStore({ storyStage: -1, inBuild: false, section: 'hero', cuts: 0 })

export const useUI = (selector) => useSyncExternalStore(ui.subscribe, () => selector(ui.get()))
