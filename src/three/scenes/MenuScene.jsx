import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import * as THREE from 'three'
import { Pizza } from '../Pizza'
import { Turntable } from '../Props'
import { BlobShadow, StudioLights } from '../Effects'
import { PIZZAS } from '../../lib/menu'
import { pointer } from '../../lib/pointer'
import { clamp, lerp } from '../../lib/rng'

const STEP = (Math.PI * 2) / PIZZAS.length
const RING = 2.78
// The camera looks at the front of the board from a fixed elevation, far enough back to keep the
// whole board and its shadow inside the frame (the View clips anything outside it into a hard edge).
const LOOK = new THREE.Vector3(0, 0, 2.3)
const ELEV = Math.atan2(3.9, 7.8)

// A lazy susan: the selected pizza turns to the front, lifts and tilts toward you.
export default function MenuScene({ ctl, segments }) {
  const cam = useRef()
  const table = useRef()
  const items = useRef([])
  const target = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, dt) => {
    const aspect = cam.current.aspect // View keeps its mount-time size; the camera aspect stays current
    const dist = Math.min(21, Math.max(8.2, 16.8 / aspect))
    const damp = 1 - Math.pow(0.002, dt)
    target.set(pointer.x * 0.4 * ctl.hover, LOOK.y + Math.sin(ELEV) * dist, LOOK.z + Math.cos(ELEV) * dist)
    cam.current.position.lerp(target, damp)
    cam.current.lookAt(LOOK)

    const phi = -ctl.index * STEP + ctl.drag
    table.current.rotation.y = phi
    const t = state.clock.elapsedTime
    items.current.forEach((g, i) => {
      if (!g) return
      const a = Math.atan2(Math.sin(i * STEP + phi), Math.cos(i * STEP + phi))
      const sel = clamp(1 - Math.abs(a) / STEP)
      const hop = Math.sin(ctl.hop * Math.PI)
      const lift = sel * (0.32 + ctl.hover * 0.22 + hop * 0.9)
      g.position.y = 0.09 + lift
      g.rotation.x = lerp(0, 0.42 + pointer.y * -0.1 * ctl.hover, sel)
      g.children[0].rotation.y = t * 0.12 * (1 - sel) + sel * (pointer.x * 0.5 * ctl.hover + ctl.hop * Math.PI * 2)
      const s = lerp(0.84, 1, sel)
      g.scale.setScalar(s)
    })
  })

  return (
    <>
      <PerspectiveCamera makeDefault ref={cam} fov={30} position={[0, 4.1, 9.2]} />
      <StudioLights />
      <BlobShadow kind="tight" size={9.5} position-y={-0.335} />
      <group ref={table}>
        <Turntable position-y={-0.09} />
        {PIZZAS.map((p, i) => (
          <group
            key={p.id}
            position={[Math.sin(i * STEP) * RING, 0, Math.cos(i * STEP) * RING]}
            rotation-y={i * STEP}
          >
            <group ref={(el) => (items.current[i] = el)}>
              <group>
                <Pizza type={p.id} seed={i + 3} segments={segments} />
              </group>
            </group>
          </group>
        ))}
      </group>
    </>
  )
}
