import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import * as G from './geometry'
import {
  basilNormal,
  basilTexture,
  doughSkinTexture,
  foodGrainNormal,
  labelTexture,
  pepperoniNormal,
  pepperoniRough,
  pepperoniTexture,
  tomatoSliceTexture,
} from './textures'
import { pointer } from '../lib/pointer'
import { mulberry32 } from '../lib/rng'

const cache = new Map()
const shared = (key, fn) => {
  if (!cache.has(key)) cache.set(key, fn())
  return cache.get(key)
}

const M = {
  tomato: () => shared('m-tomato', () => new THREE.MeshPhysicalMaterial({ color: '#d4210f', roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.15 })),
  calyx: () => shared('m-calyx', () => new THREE.MeshStandardMaterial({ color: '#3f7d2b', roughness: 0.6, side: THREE.DoubleSide })),
  basil: () =>
    shared('m-basil', () =>
      new THREE.MeshPhysicalMaterial({
        map: basilTexture(),
        normalMap: basilNormal(),
        roughness: 0.55,
        clearcoat: 0.15,
        clearcoatRoughness: 0.5,
        sheen: 0.5,
        sheenColor: '#7cb86a',
        side: THREE.DoubleSide,
      }),
    ),
  stem: () => shared('m-stem', () => new THREE.MeshStandardMaterial({ color: '#4f8a33', roughness: 0.6 })),
  mozz: () => shared('m-mozz', () => new THREE.MeshPhysicalMaterial({ color: '#fcf8ef', roughness: 0.36, sheen: 1, sheenRoughness: 0.5, sheenColor: '#ffffff', clearcoat: 0.45, clearcoatRoughness: 0.3 })),
  dough: () =>
    shared('m-dough', () => {
      const map = doughSkinTexture().clone()
      const normalMap = foodGrainNormal().clone()
      map.repeat.set(3, 2)
      normalMap.repeat.set(3, 2)
      return new THREE.MeshPhysicalMaterial({
        map,
        normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.85,
        sheen: 0.4,
        sheenColor: '#fff6e2',
      })
    }),
  olive: () => shared('m-olive', () => new THREE.MeshPhysicalMaterial({ color: '#2a1d24', roughness: 0.2, clearcoat: 1 })),
  pep: () =>
    shared('m-pep', () =>
      new THREE.MeshPhysicalMaterial({
        map: pepperoniTexture('pepperoni'),
        normalMap: pepperoniNormal('pepperoni'),
        roughnessMap: pepperoniRough('pepperoni'),
        roughness: 1,
        clearcoat: 0.4,
        clearcoatRoughness: 0.45,
      }),
    ),
  slice: () =>
    shared('m-slice', () => [
      new THREE.MeshPhysicalMaterial({ color: '#c01e10', roughness: 0.3, clearcoat: 0.6 }),
      new THREE.MeshPhysicalMaterial({ map: tomatoSliceTexture(), roughness: 0.25, clearcoat: 0.7 }),
      new THREE.MeshPhysicalMaterial({ map: tomatoSliceTexture(), roughness: 0.25, clearcoat: 0.7 }),
    ]),
}

const calyxGeometry = () =>
  shared('g-calyx', () => {
    const s = new THREE.Shape()
    const n = 5
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2
      const r = i % 2 === 0 ? 0.14 : 0.04
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r
      i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)
    }
    const g = new THREE.ShapeGeometry(s)
    g.rotateX(-Math.PI / 2)
    return g
  })

export function CherryTomato({ size = 1, ...props }) {
  const sphere = useMemo(() => shared('g-tom', () => new THREE.SphereGeometry(0.18, 32, 24).scale(1, 0.88, 1)), [])
  return (
    <group scale={size} {...props}>
      <mesh geometry={sphere} material={M.tomato()} />
      <mesh geometry={calyxGeometry()} material={M.calyx()} position-y={0.155} />
      <mesh material={M.stem()} position-y={0.2}>
        <cylinderGeometry args={[0.012, 0.016, 0.08, 6]} />
      </mesh>
    </group>
  )
}

export function TomatoSlice(props) {
  const geo = useMemo(() => shared('g-tslice', () => new THREE.CylinderGeometry(0.26, 0.26, 0.06, 40)), [])
  return <mesh geometry={geo} material={M.slice()} {...props} />
}

export function BasilLeaf({ size = 1, ...props }) {
  return <mesh geometry={G.leafGeometry()} material={M.basil()} scale={size} {...props} />
}

export function MozzarellaBall({ size = 1, ...props }) {
  const geo = useMemo(() => G.blobGeometry('mozzBall', 0.6, 5, 0.05, false), [])
  return (
    <group scale={size} {...props}>
      <mesh geometry={geo} material={M.mozz()} position-y={0.55} scale={[1, 0.9, 1]} />
      <mesh geometry={G.blobGeometry('mozzTorn', 0.22, 4, 0.2)} material={M.mozz()} position={[0.78, 0.1, 0.35]} rotation-z={0.4} />
    </group>
  )
}

export function DoughBall({ size = 1, ...props }) {
  const geo = useMemo(() => G.blobGeometry('doughBall', 0.75, 5, 0.06), [])
  return <mesh geometry={geo} material={M.dough()} scale={size} {...props} />
}

export function BasilSprig(props) {
  const { stem, leaves } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -1.1, 0),
      new THREE.Vector3(0.05, -0.4, 0.02),
      new THREE.Vector3(-0.03, 0.3, 0),
      new THREE.Vector3(0.02, 0.9, 0.01),
    ])
    const out = []
    const rng = mulberry32(5)
    for (let i = 0; i < 5; i++) {
      const t = 0.25 + i * 0.17
      const p = curve.getPoint(t)
      for (const side of [-1, 1]) {
        out.push({
          p: [p.x, p.y, p.z],
          r: [0.5 + rng() * 0.3, side * 1.2 + i * 0.6, side * 0.4],
          s: 2.6 - i * 0.32,
        })
      }
    }
    return { stem: new THREE.TubeGeometry(curve, 40, 0.035, 8), leaves: out }
  }, [])
  return (
    <group {...props}>
      <mesh geometry={stem} material={M.stem()} />
      {leaves.map((l, i) => (
        <group key={i} position={l.p} rotation={l.r}>
          <mesh geometry={G.leafGeometry()} material={M.basil()} scale={l.s} position-z={-0.24 * l.s} />
        </group>
      ))}
    </group>
  )
}

export function OilBottle(props) {
  const [fonts, setFonts] = useState(false)
  useEffect(() => {
    let live = true
    Promise.all([document.fonts.load('72px Yellowtail'), document.fonts.load('800 22px Archivo')])
      .catch(() => null)
      .then(() => live && setFonts(true))
    return () => {
      live = false
    }
  }, [])
  const { glass, oil, profile, oilProfile } = useMemo(() => {
    const pts = [
      [0, 0], [0.4, 0], [0.43, 0.04], [0.43, 1.25], [0.38, 1.45], [0.2, 1.68], [0.13, 1.8], [0.13, 2.12],
      [0.16, 2.15], [0.16, 2.22], [0.12, 2.24],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const oilPts = [[0, 0.03], [0.39, 0.03], [0.4, 0.06], [0.4, 1.18], [0, 1.18]].map(([x, y]) => new THREE.Vector2(x, y))
    return {
      profile: new THREE.LatheGeometry(pts, 48),
      oilProfile: new THREE.LatheGeometry(oilPts, 48),
      glass: new THREE.MeshPhysicalMaterial({
        color: '#e5f0dc', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.3, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide,
      }),
      oil: new THREE.MeshPhysicalMaterial({ color: '#c99d1c', roughness: 0.1, transparent: true, opacity: 0.88, emissive: '#5a3d00', emissiveIntensity: 0.25 }),
    }
  }, [])
  const label = useMemo(
    () => (fonts ? new THREE.MeshStandardMaterial({ map: labelTexture(), roughness: 0.7 }) : new THREE.MeshStandardMaterial({ color: '#f6efdc' })),
    [fonts],
  )
  return (
    <group {...props}>
      <mesh geometry={oilProfile} material={oil} renderOrder={1} />
      <mesh position-y={0.62} material={label} renderOrder={2}>
        <cylinderGeometry args={[0.437, 0.437, 0.62, 48, 1, true]} />
      </mesh>
      <mesh geometry={profile} material={glass} renderOrder={3} />
      <mesh position-y={2.3} material={M.dough()}>
        <cylinderGeometry args={[0.11, 0.12, 0.18, 20]} />
      </mesh>
    </group>
  )
}

// Ingredients drifting around the hero pizza; they shy away from the pointer.
const FLOATERS = [
  { t: 'tomato', p: [-1.2, 2.3, -0.6], s: 1.3 },
  { t: 'basil', p: [2.3, 1.9, 0.6], s: 1.8 },
  { t: 'olive', p: [2.6, 0.1, 1.3], s: 1.6 },
  { t: 'mozz', p: [-1.9, -0.6, 1.4], s: 1 },
  { t: 'pep', p: [0.6, 2.8, -1.0], s: 1.4 },
  { t: 'slice', p: [2.0, 2.6, -1.2], s: 1 },
  { t: 'basil', p: [-0.8, -0.9, 2.3], s: 1.3 },
  { t: 'tomato', p: [1.9, -0.8, 2.0], s: 1 },
  { t: 'pep', p: [-1.7, 1.5, -1.4], s: 1.1 },
  { t: 'olive', p: [0.6, -1.0, 2.5], s: 1.3 },
  { t: 'basil', p: [1.0, 2.1, 1.5], s: 1.2 },
  { t: 'mozz', p: [3.0, 1.2, -0.6], s: 0.8 },
]

// ctl.layout.avoid: boxes on the stage (px) the floaters keep out of, such as the hero's text
// and buttons; a floater that drifts over one shrinks away until it is clear again
export function Floaters({ ctl, cam, count = FLOATERS.length }) {
  const group = useRef()
  const items = useRef([])
  const shown = useRef(FLOATERS.map(() => 1))
  const at = useMemo(() => new THREE.Vector3(), [])
  const list = FLOATERS.slice(0, count)
  const geo = useMemo(
    () => ({
      olive: G.arcGeometry('olive', 0.055, 0.027, Math.PI * 2),
      pep: G.cupGeometry('pep', 0.17, 0.028, 0.03),
      mozz: G.blobGeometry('mozzChunk', 0.14, 3, 0.25, false),
    }),
    [],
  )
  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    const v = ctl.floaters ?? 1
    group.current.visible = v > 0.01
    items.current.forEach((el, i) => {
      if (!el) return
      const f = list[i]
      const k = Math.min(1, v * 1.4 - (i / list.length) * 0.4)
      const sc = Math.max(0, k) * f.s
      el.scale.setScalar(sc)
      el.position.set(
        f.p[0] * (1 + (1 - v) * 0.8) - pointer.x * 0.35 * (f.p[2] + 1),
        f.p[1] + Math.sin(t * 0.8 + i) * 0.15 + (1 - v) * 2,
        f.p[2] + pointer.y * 0.2,
      )
      el.rotation.x += dt * (0.2 + (i % 3) * 0.1)
      el.rotation.y += dt * (0.3 + (i % 4) * 0.08)

      const L = ctl.layout
      const camera = cam?.current
      if (!L || !camera || sc <= 0) return
      const d = el.getWorldPosition(at).distanceTo(camera.position)
      at.project(camera)
      const x = ((at.x + 1) / 2) * L.W
      const y = ((1 - at.y) / 2) * L.H
      // its size on screen, from its distance and the camera's field of view, plus a margin
      const r = (0.2 * sc * L.H) / (2 * d * Math.tan((camera.fov * Math.PI) / 360)) * camera.zoom + 10
      const over = L.avoid.some((b) => x + r > b.l && x - r < b.r && y + r > b.t && y - r < b.b)
      shown.current[i] += ((over ? 0 : 1) - shown.current[i]) * (1 - Math.exp(-dt * 8))
      el.scale.setScalar(Math.max(0.0001, sc * shown.current[i]))
    })
  })
  return (
    <group ref={group}>
      {list.map((f, i) => (
        <group key={i} ref={(el) => (items.current[i] = el)}>
          {f.t === 'tomato' && <CherryTomato />}
          {f.t === 'basil' && <BasilLeaf />}
          {f.t === 'slice' && <TomatoSlice rotation-x={0.6} />}
          {f.t === 'olive' && <mesh geometry={geo.olive} material={M.olive()} />}
          {f.t === 'pep' && <mesh geometry={geo.pep} material={M.pep()} />}
          {f.t === 'mozz' && <mesh geometry={geo.mozz} material={M.mozz()} />}
        </group>
      ))}
    </group>
  )
}
