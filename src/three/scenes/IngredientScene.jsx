import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import { BlobShadow, Snow, StudioLights } from '../Effects'
import { PolyProp } from '../Props'
import { BasilSprig, CherryTomato, DoughBall, MozzarellaBall, OilBottle, TomatoSlice, BasilLeaf } from '../Ingredients3D'
import { pointer } from '../../lib/pointer'
import { clamp, easeOutBack, lerp } from '../../lib/rng'

function Content({ kind }) {
  switch (kind) {
    case 'tomato':
      return (
        <group position-y={-0.2}>
          <PolyProp name="wooden_bowl_01" size={2.5} />
          {[
            [0, 0.62, 0], [0.42, 0.55, 0.18], [-0.38, 0.56, 0.22], [0.1, 0.58, -0.4], [-0.25, 0.86, -0.1], [0.28, 0.85, -0.12],
          ].map((p, i) => (
            <CherryTomato key={i} position={p} size={1.55} rotation={[0.3 * i, i, 0.2]} />
          ))}
          <CherryTomato position={[1.45, 0.24, 0.6]} size={1.4} rotation-z={0.5} />
          <TomatoSlice position={[-1.35, 0.06, 0.75]} rotation={[0.05, 0.4, 0]} scale={1.25} />
        </group>
      )
    case 'mozzarella':
      return (
        <group position-y={-0.3}>
          <MozzarellaBall size={1.05} />
          <BasilLeaf size={2.4} position={[-0.75, 0.05, 0.75]} rotation-y={0.8} />
        </group>
      )
    case 'basil':
      return <BasilSprig position-y={0.35} rotation-z={0.08} />
    case 'oil':
      return (
        <group position-y={-0.45}>
          <OilBottle position={[-0.25, 0, -0.1]} scale={0.82} />
          <PolyProp name="wooden_spoon" size={2.2} position={[0.75, 0, 0.75]} rotation-y={-0.9} />
        </group>
      )
    case 'dough':
      return (
        <group position-y={-0.35}>
          <PolyProp name="wooden_cutting_board" size={3.4} rotation-y={0.5} />
          <DoughBall size={0.95} position={[0, 0.62, 0]} />
        </group>
      )
    default:
      return null
  }
}

export default function IngredientScene({ kind, ctl }) {
  const g = useRef()
  const spin = useRef(0)
  useFrame((state, dt) => {
    const r = clamp(ctl.reveal)
    const h = ctl.hover
    spin.current += dt * (0.25 + h * 0.6)
    g.current.scale.setScalar(Math.max(0.0001, easeOutBack(r)))
    g.current.rotation.y = (1 - r) * Math.PI * 1.5 + spin.current * (1 - h * 0.6) + h * pointer.x * 0.8
    g.current.rotation.x = lerp(0, -pointer.y * 0.25, h)
    g.current.position.y = Math.sin(state.clock.elapsedTime * 1.2) * 0.05 + h * 0.12
  })
  return (
    <>
      <PerspectiveCamera makeDefault fov={30} position={[0, 1.9, 6.2]} onUpdate={(c) => c.lookAt(0, 0.45, 0)} />
      <StudioLights />
      <BlobShadow size={3.6} position-y={-0.45} />
      <group ref={g}>
        <Content kind={kind} />
      </group>
      {kind === 'dough' && <Snow ctl={ctl} ctlKey="hover" color="#ffffff" area={1.4} top={2.6} count={120} size={7} />}
    </>
  )
}
