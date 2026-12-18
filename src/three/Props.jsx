import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { boxPrintTexture, graterTexture, kraftTexture, tileTexture, woodTexture } from './textures'

export function RollingPin(props) {
  const geo = useMemo(() => {
    const pts = [
      [0, -1.3], [0.045, -1.3], [0.058, -1.24], [0.052, -1.04], [0.048, -1.0], [0.09, -0.96],
      [0.128, -0.9], [0.134, -0.84], [0.134, 0.84], [0.128, 0.9], [0.09, 0.96], [0.048, 1.0],
      [0.052, 1.04], [0.058, 1.24], [0.045, 1.3], [0, 1.3],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const g = new THREE.LatheGeometry(pts, 40)
    g.rotateZ(Math.PI / 2)
    return g
  }, [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: woodTexture('light'), roughness: 0.55 }), [])
  return <mesh geometry={geo} material={mat} {...props} />
}

// Pizza wheel: a steel blade (axle along x, so it rolls along z) on a fork, with the wooden handle
// trailing up and back toward +z. discRef spins the blade. Its lowest point is WHEEL_R below the origin.
export const WHEEL_R = 0.3
export function PizzaWheel({ discRef, ...props }) {
  const m = useMemo(
    () => ({
      blade: new THREE.MeshStandardMaterial({ color: '#d9dde2', metalness: 0.92, roughness: 0.26 }),
      dark: new THREE.MeshStandardMaterial({ color: '#8d9298', metalness: 0.85, roughness: 0.4 }),
      wood: new THREE.MeshStandardMaterial({ map: woodTexture('light'), roughness: 0.5 }),
    }),
    [],
  )
  const arm = 0.42 // fork length, from the axle up to the handle
  const tilt = Math.PI / 4
  // rotation-x = tilt turns a part's +y toward (0, cos, sin)
  const end = [0, Math.cos(tilt) * arm, Math.sin(tilt) * arm]
  return (
    <group {...props}>
      <group ref={discRef}>
        <mesh material={m.blade} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[WHEEL_R, WHEEL_R, 0.012, 64]} />
        </mesh>
        {/* rivets, so the blade is seen to turn */}
        {[0, 1, 2].map((i) => (
          <mesh
            key={i}
            material={m.dark}
            rotation-z={Math.PI / 2}
            position={[0, Math.sin((i * Math.PI * 2) / 3) * 0.12, Math.cos((i * Math.PI * 2) / 3) * 0.12]}
          >
            <cylinderGeometry args={[0.022, 0.022, 0.02, 12]} />
          </mesh>
        ))}
      </group>
      <mesh material={m.dark} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.045, 0.045, 0.07, 20]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} material={m.dark} position={[side * 0.03, end[1] / 2, end[2] / 2]} rotation-x={tilt}>
          <boxGeometry args={[0.014, arm, 0.04]} />
        </mesh>
      ))}
      <mesh material={m.wood} position={[0, end[1] + Math.cos(tilt) * 0.5, end[2] + Math.sin(tilt) * 0.5]} rotation-x={tilt}>
        <cylinderGeometry args={[0.05, 0.06, 1.0, 24]} />
      </mesh>
    </group>
  )
}

// A baker's peel: thin wooden blade (front edge toward -z) and a long handle toward +z.
// The blade's top face sits at y = PEEL_TOP.
const PEEL_DEPTH = 0.03
const PEEL_BEVEL = 0.008
export const PEEL_TOP = PEEL_DEPTH + PEEL_BEVEL
export function Peel({ width = 2.7, length = 2.6, ...props }) {
  const { blade, handle, mat } = useMemo(() => {
    const w = width / 2
    const l = length / 2
    const s = new THREE.Shape()
    s.moveTo(-w, -l + 0.35)
    s.lineTo(-w, l - 0.4)
    s.quadraticCurveTo(-w, l, -w + 0.4, l)
    s.lineTo(w - 0.4, l)
    s.quadraticCurveTo(w, l, w, l - 0.4)
    s.lineTo(w, -l + 0.35)
    s.quadraticCurveTo(w, -l, 0.16, -l - 0.3)
    s.lineTo(-0.16, -l - 0.3)
    s.quadraticCurveTo(-w, -l, -w, -l + 0.35)
    const blade = new THREE.ExtrudeGeometry(s, {
      depth: PEEL_DEPTH,
      bevelEnabled: true,
      bevelThickness: PEEL_BEVEL,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 16,
    })
    blade.rotateX(-Math.PI / 2) // shape +y -> world -z, thickness -> world +y
    const handle = new THREE.CylinderGeometry(0.05, 0.058, 3.2, 16)
    handle.rotateX(Math.PI / 2)
    handle.translate(0, PEEL_DEPTH / 2, l + 0.3 + 1.6)
    const map = woodTexture('light').clone()
    map.needsUpdate = true
    map.center.set(0.5, 0.5)
    map.rotation = Math.PI / 2 // grain runs along the blade
    map.repeat.set(0.4, 0.4)
    return { blade, handle, mat: new THREE.MeshStandardMaterial({ map, roughness: 0.7 }) }
  }, [width, length])
  return (
    <group {...props}>
      <mesh geometry={blade} material={mat} />
      <mesh geometry={handle} material={mat} />
    </group>
  )
}

export function Ladle({ fillRef, ...props }) {
  const { bowl, rim, handle, mat } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.3, 0.0, 0),
      new THREE.Vector3(0.55, 0.22, 0),
      new THREE.Vector3(0.95, 0.85, 0),
      new THREE.Vector3(1.12, 1.55, 0),
      new THREE.Vector3(1.04, 1.7, 0),
    ])
    return {
      bowl: new THREE.SphereGeometry(0.32, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      rim: new THREE.TorusGeometry(0.32, 0.014, 8, 48).rotateX(Math.PI / 2),
      handle: new THREE.TubeGeometry(curve, 64, 0.024, 10),
      // brushed, not mirror-polished: a kitchen ladle scatters its reflections
      mat: new THREE.MeshStandardMaterial({ color: '#c9ced4', metalness: 0.9, roughness: 0.42, side: THREE.DoubleSide }),
    }
  }, [])
  const sauceMat = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: '#b3210e', roughness: 0.3, clearcoat: 0.6 }),
    [],
  )
  return (
    <group {...props}>
      <mesh geometry={bowl} material={mat} />
      <mesh geometry={rim} material={mat} />
      <mesh geometry={handle} material={mat} />
      <mesh ref={fillRef} rotation-x={-Math.PI / 2} position-y={-0.05} material={sauceMat}>
        <circleGeometry args={[0.3, 32]} />
      </mesh>
    </group>
  )
}

export function Grater(props) {
  const mat = useMemo(() => {
    const t = graterTexture().clone()
    t.needsUpdate = true
    t.repeat.set(2, 2.5)
    return new THREE.MeshStandardMaterial({ map: t, metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide })
  }, [])
  const handleMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1f2226', roughness: 0.5 }), [])
  return (
    <group {...props}>
      <mesh rotation-y={Math.PI / 4} material={mat}>
        <cylinderGeometry args={[0.2, 0.29, 0.95, 4, 1, true]} />
      </mesh>
      <mesh position-y={0.475} rotation-y={Math.PI / 4} material={mat}>
        <cylinderGeometry args={[0.2, 0.2, 0.01, 4]} />
      </mesh>
      <mesh position-y={0.49} material={handleMat}>
        <torusGeometry args={[0.13, 0.028, 8, 24, Math.PI]} />
      </mesh>
    </group>
  )
}

function useFontsReady() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let live = true
    Promise.all([document.fonts.load('80px Yellowtail'), document.fonts.load('800 30px Archivo')])
      .catch(() => null)
      .then(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [])
  return ready
}

// Pizza box with a hinged lid. `ctl[lidKey]` 0 = open, 1 = closed.
export function PizzaBox({ ctl, lidKey = 'lid', ...props }) {
  const W = 3.7
  const H = 0.4
  const T = 0.035
  const fonts = useFontsReady()
  const kraft = useMemo(() => {
    const t = kraftTexture()
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 })
  }, [])
  const print = useMemo(
    () => (fonts ? new THREE.MeshStandardMaterial({ map: boxPrintTexture(), roughness: 0.8 }) : kraft),
    [fonts, kraft],
  )
  const lidMats = useMemo(() => [kraft, kraft, print, kraft, kraft, kraft], [kraft, print])
  const lid = useRef()
  useFrame(() => {
    const v = ctl?.[lidKey] ?? 0
    lid.current.rotation.x = -1.95 * (1 - v)
  })
  return (
    <group {...props}>
      <mesh position={[0, T / 2, 0]} material={kraft}>
        <boxGeometry args={[W, T, W]} />
      </mesh>
      {[
        [0, H / 2, W / 2, W, H, T],
        [0, H / 2, -W / 2, W, H, T],
        [W / 2, H / 2, 0, T, H, W],
        [-W / 2, H / 2, 0, T, H, W],
      ].map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]} material={kraft}>
          <boxGeometry args={[w, h, d]} />
        </mesh>
      ))}
      <group ref={lid} position={[0, H + T / 2, -W / 2]}>
        <mesh position={[0, 0, W / 2]} material={lidMats}>
          <boxGeometry args={[W + 0.04, T, W + 0.04]} />
        </mesh>
        <mesh position={[0, -H / 2, W + 0.02]} material={kraft}>
          <boxGeometry args={[W + 0.04, H, T]} />
        </mesh>
      </group>
    </group>
  )
}

function FlamePlane({ width = 1.2, height = 0.9, ...props }) {
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), [])
  useFrame((s) => (uniforms.uTime.value = s.clock.elapsedTime))
  return (
    <mesh {...props}>
      <planeGeometry args={[width, height]} />
      <shaderMaterial
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        vertexShader={/* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
        fragmentShader={/* glsl */ `
          varying vec2 vUv; uniform float uTime;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
            return mix(mix(h(i),h(i+vec2(1,0)),u.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x), u.y); }
          void main(){
            vec2 q = vec2(vUv.x*6.0, vUv.y*3.0 - uTime*1.8);
            float f = n(q)*0.6 + n(q*2.3)*0.4;
            float shape = (1.0 - vUv.y)*1.5 - f - abs(vUv.x-0.5)*1.4 + 0.1;
            float a = smoothstep(0.0, 0.5, shape);
            vec3 col = mix(vec3(1.0,0.25,0.02), vec3(1.0,0.85,0.35), a*a);
            gl_FragColor = vec4(col*a*1.5, a);
          }`}
      />
    </mesh>
  )
}

export function Oven({ glowRef, ...props }) {
  const { tiles, stone, dark, arch, inner } = useMemo(() => {
    const t = tileTexture().clone()
    t.needsUpdate = true
    t.repeat.set(9, 3)
    const archShape = (w, straight, inset = 0) => {
      const r = w / 2
      const s = new THREE.Shape()
      s.moveTo(-r, inset)
      s.lineTo(-r, straight)
      s.absarc(0, straight, r, Math.PI, 0, true)
      s.lineTo(r, inset)
      s.lineTo(-r, inset)
      return s
    }
    // stone ring around the mouth, open at the bottom
    const ro = 0.95
    const ri = 0.68
    const outer = new THREE.Shape()
    outer.moveTo(-ro, 0)
    outer.lineTo(-ro, 0.5)
    outer.absarc(0, 0.5, ro, Math.PI, 0, true)
    outer.lineTo(ro, 0)
    outer.lineTo(ri, 0)
    outer.lineTo(ri, 0.42)
    outer.absarc(0, 0.42, ri, 0, Math.PI, false)
    outer.lineTo(-ri, 0)
    outer.lineTo(-ro, 0)
    return {
      tiles: new THREE.MeshStandardMaterial({ map: t, roughness: 0.32, metalness: 0.05 }),
      stone: new THREE.MeshStandardMaterial({ color: '#eadbc3', roughness: 0.8 }),
      dark: new THREE.MeshBasicMaterial({ color: '#1a0c07' }),
      arch: new THREE.ExtrudeGeometry(outer, { depth: 0.75, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }),
      inner: new THREE.ShapeGeometry(archShape(1.36, 0.42)),
    }
  }, [])
  return (
    <group {...props}>
      <mesh material={tiles}>
        <sphereGeometry args={[2, 72, 32, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position-y={-0.32} material={stone}>
        <cylinderGeometry args={[2.18, 2.3, 0.64, 72]} />
      </mesh>
      <mesh geometry={arch} material={stone} position={[0, 0, 1.55]} />
      <mesh geometry={inner} material={dark} position={[0, 0.002, 2.02]} />
      <FlamePlane position={[0, 0.42, 2.05]} width={1.25} height={0.85} />
      <pointLight ref={glowRef} position={[0, 0.5, 2.6]} intensity={5} distance={6} decay={1.5} color="#ff7a2a" />
    </group>
  )
}

export function Turntable(props) {
  const top = useMemo(() => new THREE.MeshStandardMaterial({ map: woodTexture('light'), roughness: 0.5 }), [])
  const base = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8a5a33', roughness: 0.6 }), [])
  return (
    <group {...props}>
      <mesh material={top}>
        <cylinderGeometry args={[4.4, 4.4, 0.16, 120]} />
      </mesh>
      <mesh position-y={-0.16} material={base}>
        <cylinderGeometry args={[3.8, 3.95, 0.16, 96]} />
      </mesh>
    </group>
  )
}

// public/models, under the site's base path (/pizza/ on GitHub Pages, / locally)
const modelUrl = (name) => `${import.meta.env.BASE_URL}models/${name}.glb`

// CC0 props from Poly Haven, normalised to a target size and sat on y = 0.
export function PolyProp({ name, size = 3, ...props }) {
  const { scene } = useGLTF(modelUrl(name))
  const obj = useMemo(() => {
    const c = scene.clone(true)
    const box = new THREE.Box3().setFromObject(c)
    const dim = box.getSize(new THREE.Vector3())
    c.scale.setScalar(size / Math.max(dim.x, dim.y, dim.z))
    const b2 = new THREE.Box3().setFromObject(c)
    const center = b2.getCenter(new THREE.Vector3())
    c.position.set(-center.x, -b2.min.y, -center.z)
    return c
  }, [scene, size])
  return (
    <group {...props}>
      <primitive object={obj} />
    </group>
  )
}

export const preloadProps = () => {
  useGLTF.preload(modelUrl('wooden_cutting_board'))
  useGLTF.preload(modelUrl('wooden_bowl_01'))
  useGLTF.preload(modelUrl('wooden_spoon'))
}
