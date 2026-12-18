import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useQuality } from '../lib/quality'

const Stage = lazy(() => import('../three/Stage3D.jsx'))

// Mounts a 3D scene only while its section is within about a screen of the viewport.
// Without WebGL (or with reduced motion) the 2D fallback stays.
export function LazyStage({ name, fallback, className = '', eager = false, ...props }) {
  const { use3D } = useQuality()
  const ref = useRef(null)
  const [near, setNear] = useState(eager)

  useEffect(() => {
    if (!use3D || eager) return
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '100% 0px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [use3D, eager])

  const flat = <div className="stage-fallback">{fallback}</div>
  return (
    <div ref={ref} className={`stage ${className}`}>
      {use3D && near ? (
        <Suspense fallback={flat}>
          <Stage name={name} {...props} />
        </Suspense>
      ) : (
        flat
      )}
    </div>
  )
}
