import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import * as THREE from 'three'
import { Pizza } from '../Pizza'
import { Oven, Peel, PEEL_TOP } from '../Props'
import { BlobShadow, Snow, StudioLights } from '../Effects'
import { DoughBall } from '../Ingredients3D'
import { clamp, easeOutCubic, lerp, range, smooth } from '../../lib/rng'

// Oven step layout. The oven is scaled so its mouth (inner arch 1.36 * OVEN_S wide) is wider
// than the pizza on the peel (diameter 3 * PIZZA_FIRE) and the peel blade (2.7).
const OVEN_S = 2.3
const OVEN_Z = -7
const MOUTH_Z = OVEN_Z + 2.02 * OVEN_S // the dark mouth plane
const INSIDE_Z = MOUTH_Z - 1.5 // pizza centre when fully inside
const PIZZA_FIRE = 0.8
const PEEL_Y = 0.012 // just above the hearth (oven floor at y = 0)

// Four craft steps driven by ctl.step (0..4): knead, stretch, dress, fire.
export default function CraftScene({ ctl }) {
  const cam = useRef()
  const ball = useRef()
  const pizza = useRef()
  const oven = useRef()
  const peel = useRef()
  const glow = useRef()
  const shadow = useRef()
  const p = useMemo(() => ({ dough: 1, sauce: 0, cheese: 0, toppings: 0, basil: 0, bake: 0, explode: 0, slice: 0 }), [])
  const fx = useMemo(() => ({ flour: 0 }), [])
  const look = useMemo(() => new THREE.Vector3(), [])
  const camT = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, dt) => {
    const s = ctl.step
    const t = state.clock.elapsedTime
    const damp = 1 - Math.pow(0.002, dt)
    const aspect = cam.current.aspect // View keeps its mount-time size; the camera aspect stays current
    const fit = aspect > 0.9 ? 1 : Math.min(2, 1 / aspect)

    // 01 knead: squash and stretch
    const k = clamp(1 - range(s, 0.85, 1.15))
    ball.current.visible = k > 0.01
    const squash = Math.sin(t * 3.2) ** 2
    ball.current.scale.set((1 + squash * 0.18) * k, (1 - squash * 0.22) * k, (1 + squash * 0.18) * k)
    ball.current.rotation.y = t * 0.4
    fx.flour = k * 0.9

    // 04 fire: the oven rises, the pizza lies flat, the peel slides under it,
    // it goes into the oven, bakes, and comes back out on the peel
    const f = range(s, 2.9, 3.3)
    const fe = easeOutCubic(f)
    const flat = smooth(0, 0.35, f) // tilt and spin settle before the peel arrives
    const slideUnder = easeOutCubic(range(f, 0.35, 0.85))
    const land = smooth(0.85, 1, f) // pizza settles onto the blade
    const goIn = smooth(3.3, 3.55, s)
    const comeOut = smooth(3.78, 3.98, s)
    const z = INSIDE_Z * goIn * (1 - comeOut)

    // 02 stretch: the base spins up in the air
    const vis = range(s, 0.85, 1.15)
    const toss = clamp(1 - Math.abs(s - 1.5) * 1.6)
    pizza.current.visible = vis > 0.01
    pizza.current.scale.setScalar(Math.max(0.0001, vis) * lerp(0.95, PIZZA_FIRE, fe))
    pizza.current.position.y = lerp(Math.abs(Math.sin(t * 2.4)) * 1.1 * toss + 0.1, PEEL_Y + PEEL_TOP, land)
    pizza.current.position.z = z
    pizza.current.rotation.y += dt * (0.4 + toss * 7) * (1 - flat)
    pizza.current.rotation.x = (Math.sin(t * 2.4) * 0.12 * toss + lerp(0.25, 0.32, range(s, 2, 3))) * (1 - flat)

    // 03 dress
    const d = range(s, 2, 3)
    p.sauce = range(d, 0, 0.4)
    p.cheese = range(d, 0.3, 0.7)
    p.basil = range(d, 0.65, 1)

    // the oven stays in the scene (out of view below) rather than being hidden: hiding it would
    // remove its glow light, and a change in the number of lights rebuilds every lit shader
    oven.current.position.y = lerp(-14, 0, fe)
    peel.current.visible = slideUnder > 0.001
    peel.current.position.set(0, PEEL_Y, lerp(2.4, 0, slideUnder) + z)
    shadow.current.material.opacity = 1 - fe // the peel is held at the hearth, not resting on anything
    p.bake = smooth(3.45, 3.78, s)
    const inside = goIn * (1 - comeOut)
    if (glow.current) glow.current.intensity = f * (4 + Math.sin(t * 13) * 0.8 + Math.sin(t * 5) * 0.8) + inside * 5

    camT.set(0, lerp(2.6, 3.8, fe) * fit, lerp(6.4, 11.5, fe) * fit)
    cam.current.position.lerp(camT, damp)
    look.set(0, lerp(0.3, 1.0, fe), lerp(0, -2.5, fe))
    cam.current.lookAt(look)
  })

  return (
    <>
      <PerspectiveCamera makeDefault ref={cam} fov={32} position={[0, 2.6, 6.4]} />
      <StudioLights />
      <BlobShadow ref={shadow} size={4.4} position-y={-0.02} />
      <group ref={oven} position={[0, -14, OVEN_Z]} scale={OVEN_S}>
        <Oven glowRef={glow} />
        <BlobShadow size={6} position-y={-0.645} />
      </group>
      <group ref={peel} visible={false}>
        <Peel />
      </group>
      <group ref={ball} position-y={0.02}>
        <DoughBall size={1.05} />
      </group>
      <group ref={pizza}>
        <Pizza ctl={p} type="margherita" seed={11} />
      </group>
      <Snow ctl={fx} ctlKey="flour" color="#ffffff" area={1.8} top={3} count={200} size={8} />
    </>
  )
}

