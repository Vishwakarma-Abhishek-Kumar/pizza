import { createContext, useContext, useMemo } from 'react'

function detect() {
  const params = new URLSearchParams(window.location.search)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let webgl = false
  try {
    const c = document.createElement('canvas')
    webgl = !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    webgl = false
  }
  const memory = navigator.deviceMemory ?? 8
  const cores = navigator.hardwareConcurrency ?? 8
  const lowPower = memory <= 2 || cores <= 2
  const mobile = window.matchMedia('(max-width: 767px)').matches
  // ?lite=1 forces the 2D fallback, handy for testing it.
  const forcedLite = params.get('lite') === '1'
  const use3D = webgl && !reduced && !lowPower && !forcedLite
  return { reduced, webgl, lowPower, mobile, use3D }
}

const QualityContext = createContext(null)

export function QualityProvider({ children }) {
  const value = useMemo(detect, [])
  return <QualityContext.Provider value={value}>{children}</QualityContext.Provider>
}

export const useQuality = () => useContext(QualityContext)
