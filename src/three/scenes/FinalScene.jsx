import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import { Pizza } from '../Pizza'
import { PizzaBox } from '../Props'
import { BlobShadow, StudioLights } from '../Effects'
import { pointer } from '../../lib/pointer'
import { easeOutCubic, lerp, range, smooth } from '../../lib/rng'

// Starts above the frame (the open lid's top edge is just inside it), so the pizza never
// hovers over the open lid; it is lowered in front of the lid and comes to rest in the box.
const START_Y = 5.8
const FLOOR_Y = 0.037 // just above the box floor (its top face is at 0.035)

// Closing shot: the pizza is lowered into its box and the lid shuts.
export default function FinalScene({ ctl }) {
  const pizza = useRef()
  const all = useRef()
  const shadow = useRef()
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    const drop = easeOutCubic(range(ctl.drop, 0, 1))
    pizza.current.position.y = lerp(START_Y, 0.06, drop)
    pizza.current.rotation.y += dt * lerp(0.5, 0, drop)
    pizza.current.rotation.x = lerp(0.12, 0, drop)
    shadow.current.material.opacity = smooth(0.25, 1, drop) * 0.8
    shadow.current.scale.setScalar(lerp(1.5, 1, drop))
    all.current.rotation.y += (pointer.x * 0.35 - all.current.rotation.y) * Math.min(1, dt * 2.5)
    all.current.position.y = Math.sin(t * 1.1) * 0.06 * ctl.lid
  })
  return (
    <>
      <PerspectiveCamera makeDefault fov={30} position={[0, 5.6, 10.2]} onUpdate={(c) => c.lookAt(0, 1.5, -0.5)} />
      <StudioLights />
      <BlobShadow size={7} position-y={-0.01} />
      <group ref={all}>
        <PizzaBox ctl={ctl} lidKey="lid" />
        <BlobShadow ref={shadow} size={3.3} position-y={FLOOR_Y} />
        <group ref={pizza}>
          <Pizza type="margherita" seed={31} />
        </group>
      </group>
    </>
  )
}
