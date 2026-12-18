import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import { Pizza } from '../Pizza'
import { StudioLights } from '../Effects'
import { pointer } from '../../lib/pointer'
import { easeOutCubic, range } from '../../lib/rng'

const STACK = ['pepperoni', 'margherita', 'spicy']

// Three pizzas drop onto each other as you scroll: order three, pay for two.
export default function OfferScene({ ctl }) {
  const group = useRef()
  const items = useRef([])
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    group.current.rotation.y += (pointer.x * 0.5 - group.current.rotation.y) * Math.min(1, dt * 3)
    group.current.rotation.x = 0.42 - pointer.y * 0.1
    items.current.forEach((g, i) => {
      if (!g) return
      const k = easeOutCubic(range(ctl.stack, i * 0.22, i * 0.22 + 0.4))
      g.visible = k > 0.001
      g.position.y = i * 0.36 + (1 - k) * 5 + Math.sin(t * 1.3 + i) * 0.03
      g.rotation.y = t * (i % 2 ? -0.18 : 0.14) + i
    })
  })
  return (
    <>
      <PerspectiveCamera makeDefault fov={30} position={[0, 2.4, 9]} onUpdate={(c) => c.lookAt(0, 0.6, 0)} />
      <StudioLights intensity={1.1} />
      <group ref={group} position-y={-0.3}>
        {STACK.map((type, i) => (
          <group key={type} ref={(el) => (items.current[i] = el)}>
            <Pizza type={type} seed={20 + i} />
          </group>
        ))}
      </group>
    </>
  )
}
