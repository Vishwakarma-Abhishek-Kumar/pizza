import { createContext, useContext, useMemo } from 'react'

function detect() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const mobile = window.matchMedia('(max-width: 767px)').matches
  return { reduced, mobile }
}

const QualityContext = createContext(null)

export function QualityProvider({ children }) {
  const value = useMemo(detect, [])
  return <QualityContext.Provider value={value}>{children}</QualityContext.Provider>
}

export const useQuality = () => useContext(QualityContext)
