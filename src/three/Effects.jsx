import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import * as T from './textures'
import { shadowTexture, spriteTexture } from './textures'
import { mulberry32 } from '../lib/rng'

// Soft studio rig. With `ctl`, `ctl.dim` (0..1) darkens it every frame (the bake moment).
// Warm key, weaker cool fill and less ambient than before, so food has shape instead of
// reading flat; the environment adds the soft highlights. ctl.dim lowers it all for the oven.
const HEMI = 0.5
const KEY = 2.5
const FILL = 0.45
const ENV = 0.85
export function StudioLights({ intensity = 1, env = true, ctl }) {
  const hemi = useRef()
  const key = useRef()
  const fill = useRef()
  useFrame((state) => {
    const dim = ctl?.dim ?? 0
    state.scene.environmentIntensity = ENV * (1 - 0.7 * dim)
    if (!ctl) return
    const k = intensity * (1 - 0.75 * dim)
    hemi.current.intensity = HEMI * k
    key.current.intensity = KEY * k
    fill.current.intensity = FILL * k
  })
  return (
    <>
      <hemisphereLight ref={hemi} args={['#fbf7f0', '#dcc6a8', HEMI * intensity]} />
      <directionalLight ref={key} position={[3, 6, 4]} intensity={KEY * intensity} color="#fff1dc" />
      <directionalLight ref={fill} position={[-4, 3, -3]} intensity={FILL * intensity} color="#e6edf6" />
      {env && (
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={2.2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
          <Lightformer form="rect" intensity={1.4} position={[-6, 2, 2]} rotation-y={Math.PI / 2} scale={[5, 3, 1]} color="#fff0db" />
          <Lightformer form="rect" intensity={1.1} position={[6, 2, 2]} rotation-y={-Math.PI / 2} scale={[5, 3, 1]} />
          <Lightformer form="ring" intensity={0.9} position={[0, 1.5, 7]} scale={4} color="#ffe7cf" />
          <Lightformer form="rect" intensity={0.5} position={[0, -4, 0]} rotation-x={-Math.PI / 2} scale={[8, 8, 1]} color="#f3dcc0" />
        </Environment>
      )}
    </>
  )
}

// Each 3D scene draws only inside its own box (the whole screen, for the story), so a shadow
// wider than the box would stop in a hard line at its edge. Shadows fade out over the last
// stretch before every edge instead, worked out in clip space, where the edges are at ±1.
const EDGE_FADE = 0.18 // of the half-width / half-height
function fadeAtEdges(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'varying vec4 vClip;\nvoid main() {')
    .replace('#include <project_vertex>', '#include <project_vertex>\n  vClip = gl_Position;')
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec4 vClip;\nvoid main() {').replace(
    '#include <dithering_fragment>',
    `#include <dithering_fragment>
  vec2 edge = 1.0 - abs(vClip.xy / vClip.w);
  gl_FragColor.a *= smoothstep(0.0, ${EDGE_FADE}, edge.x) * smoothstep(0.0, ${EDGE_FADE}, edge.y);`,
  )
}

export function BlobShadow({ size = 4, opacity = 1, kind, ...props }) {
  const mat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ map: shadowTexture(kind), transparent: true, depthWrite: false, opacity })
    m.onBeforeCompile = fadeAtEdges
    return m
  }, [opacity, kind])
  return (
    <mesh rotation-x={-Math.PI / 2} material={mat} {...props}>
      <planeGeometry args={[size, size]} />
    </mesh>
  )
}

// ---- The wood-fired oven, for the bake moment ----
// A brick dome and stone floor come up out of the dark as the lights go down (ctl.dim), with
// charred logs on a bed of coals behind the pizza. The fire (ctl.fire 0..1) is a few hundred soft,
// noise-torn puffs rising off the logs, swelling and cooling from white-yellow through orange to
// dull red, added together so they burn brightest where they crowd; thin smoke and sparks rise
// above. The firelight comes from the log pile and flickers on layered noise. All drawn here:
// no images or footage.
// log pile centre and half-size; how far the flames rise, and how high the visible tips reach (y)
export const FIRE = { x: -0.3, z: -3.0, w: 1.25, d: 0.55, top: 3.0, reach: 2.6 }
const OVEN_R = 5.6
const OVEN_H = 2.9
const LOG_TOP = 0.22 // where the flames start, above the floor: among the logs, not on top of them

// smooth 1D value noise, for the firelight
const h1 = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}
const vnoise = (x) => {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  return h1(i) * (1 - u) + h1(i + 1) * u
}
// about 0.5..1.1: slow swells with quicker flutter on top
const flicker = (t, s = 0) => 0.5 + 0.3 * vnoise(t * 2.3 + s) + 0.2 * vnoise(t * 6.1 + s * 3.1) + 0.12 * vnoise(t * 13.7 + s * 7.3)

// The oven fills the screen, so it is lit by hand: its colour times the fire's light, falling off
// with distance from the logs and flickering with them, plus a little ambient for the soot far
// away. (Three's lit materials go through every light in the scene for every pixel: too slow at
// full screen on an ordinary laptop.) Alpha follows ctl.dim; `fade` (GLSL, in the mesh's own space
// `op`) eases the far edges into the dark, so the oven never ends in a line. With a normal map, the
// brick relief is lit from below, where the fire is.
function ovenMaterial(map, fade, fireAt, u, { normalMap, repeat = [1, 1], side = THREE.FrontSide } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uNormal: { value: normalMap ?? null },
      uRepeat: { value: new THREE.Vector2(...repeat) },
      uOven: u.oven,
      uLight: u.light,
      uFire: { value: fireAt },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 op;
      void main() {
        vUv = uv;
        op = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform sampler2D uNormal;
      uniform vec2 uRepeat;
      uniform float uOven;
      uniform float uLight;
      uniform vec3 uFire;
      varying vec2 vUv;
      varying vec3 op;
      void main() {
        vec2 uv = vUv * uRepeat;
        vec3 base = texture2D(uMap, uv).rgb;
        float d = distance(op, uFire);
        float light = uLight / (1.0 + 0.22 * d * d);
        ${normalMap ? 'light *= clamp(1.0 - 1.6 * (texture2D(uNormal, uv).y * 2.0 - 1.0), 0.35, 1.8);' : ''}
        gl_FragColor = vec4(base * (vec3(0.11, 0.085, 0.07) + vec3(1.0, 0.5, 0.2) * light), uOven * ${fade});
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    side,
  })
}

// [x, z, yaw, radius, length, layer] about the log pile's centre
const LOGS = [
  [-0.3, 0.14, 0.06, 0.2, 2.1, 0],
  [0.1, -0.3, -0.12, 0.19, 1.9, 0],
  [-0.05, -0.06, 0.4, 0.16, 1.7, 1],
  [0.55, 0.22, -0.55, 0.15, 1.2, 0],
]

// a log: a lumpy, slightly tapering cylinder
function logGeometry(r, len, seed) {
  const g = new THREE.CylinderGeometry(r, r * 0.9, len, 20, 8)
  const rng = mulberry32(seed)
  const ph = [rng() * 6, rng() * 6, rng() * 6]
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (Math.hypot(x, z) < 1e-4) continue
    const a = Math.atan2(z, x)
    const k = 1 + 0.09 * Math.sin(a * 3 + ph[0] + y * 2) + 0.05 * Math.sin(a * 7 + ph[1]) + 0.05 * Math.sin(y * 5 + ph[2])
    pos.setX(i, x * k)
    pos.setZ(i, z * k)
  }
  g.computeVertexNormals()
  return g
}

function Oven({ ctl }) {
  const group = useRef()
  const parts = useMemo(() => {
    const u = { oven: { value: 0 }, light: { value: 0 } }
    const dome = new THREE.SphereGeometry(OVEN_R, 96, 24, Math.PI - 0.35, Math.PI + 0.7, 0, Math.PI / 2)
    dome.scale(1, OVEN_H / OVEN_R, 1)
    const brick = ovenMaterial(
      T.brickTexture(),
      'smoothstep(1.2, -1.0, op.z)', // the open front
      new THREE.Vector3(FIRE.x, 1.0, FIRE.z),
      u,
      { normalMap: T.brickNormal(), repeat: [1.25, 1], side: THREE.BackSide },
    )
    const floor = new THREE.CircleGeometry(OVEN_R, 96).rotateX(-Math.PI / 2)
    const stone = ovenMaterial(
      T.ovenFloorTexture(),
      `smoothstep(${OVEN_R.toFixed(2)}, ${(OVEN_R * 0.55).toFixed(2)}, length(op.xz)) * smoothstep(4.5, 2.0, op.z)`,
      new THREE.Vector3(FIRE.x, 0.7, FIRE.z),
      u,
    )
    const logMat = new THREE.MeshStandardMaterial({
      map: T.logTexture(),
      normalMap: T.logNormal(),
      emissiveMap: T.logGlowTexture(),
      emissive: new THREE.Color('#ff6a1c'),
      emissiveIntensity: 0,
      roughness: 0.95,
      transparent: true,
    })
    const logs = LOGS.map(([x, z, yaw, r, len, layer], i) => ({
      geo: logGeometry(r, len, 17 + i * 31),
      pos: [FIRE.x + x, r + layer * 0.3, FIRE.z + z],
      rot: [0, yaw, Math.PI / 2],
    }))
    return { u, dome, brick, floor, stone, logMat, logs }
  }, [])

  useFrame((state) => {
    const dim = ctl.dim ?? 0
    const f = ctl.fire ?? 0
    group.current.visible = dim > 0.01
    if (dim <= 0.01) return
    const t = state.clock.elapsedTime
    parts.u.oven.value = dim
    parts.u.light.value = f * 2.4 * flicker(t)
    parts.logMat.opacity = dim
    parts.logMat.emissiveIntensity = f * 1.6 * flicker(t, 11)
  })

  return (
    <group ref={group} visible={false}>
      <mesh geometry={parts.dome} material={parts.brick} renderOrder={-3} frustumCulled={false} />
      <mesh geometry={parts.floor} material={parts.stone} position-y={-0.02} renderOrder={-3} />
      {parts.logs.map((l, i) => (
        <mesh key={i} geometry={l.geo} material={parts.logMat} position={l.pos} rotation={l.rot} />
      ))}
    </group>
  )
}

// One soft quad per particle, drawn as many instances; aRand holds four randoms per particle.
function puffGeometry(count, seed) {
  const base = new THREE.PlaneGeometry(1, 1)
  const geo = new THREE.InstancedBufferGeometry()
  geo.index = base.index
  geo.setAttribute('position', base.attributes.position)
  geo.setAttribute('uv', base.attributes.uv)
  const rng = mulberry32(seed)
  const r = new Float32Array(count * 4)
  for (let i = 0; i < r.length; i++) r[i] = rng()
  geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(r, 4))
  geo.instanceCount = count
  return geo
}

// shared by the flames and the smoke: each particle lives `dur` seconds, then is born again
// somewhere new (hashing its cycle), so the fire never shows a repeating pattern
const particleHead = /* glsl */ `
  attribute vec4 aRand;
  uniform float uTime;
  uniform float uFire;
  uniform vec3 uBase;
  uniform vec2 uSpread;
  uniform float uTop;
  varying vec2 vUv;
  varying float vLife;
  varying vec2 vOff;
  float h11(float n) { return fract(sin(n) * 43758.5453); }
  vec4 billboard(vec3 p, float size, vec2 stretch) {
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float a = aRand.x * 6.283 + uTime * (aRand.w - 0.5) * 1.2;
    mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size * stretch;
    return projectionMatrix * mv;
  }
`
const flameVertex = /* glsl */ `
  ${particleHead}
  void main() {
    float dur = mix(0.85, 1.45, aRand.x);
    float tt = uTime / dur + aRand.y;
    float cyc = floor(tt);
    float life = fract(tt);
    float k = aRand.z * 17.0 + cyc * 3.71;
    vec3 r = vec3(h11(k), h11(k + 1.3), h11(k + 2.7));
    // born anywhere on the logs, most in the middle, and drawn in to tongues as it rises
    vec2 s = (r.xy - 0.5) * 2.0;
    s = sign(s) * pow(abs(s), vec2(1.3));
    vec3 p = uBase + vec3(s.x * uSpread.x, 0.0, s.y * uSpread.y);
    float tall = mix(0.6, 1.15, r.z) * (1.0 - 0.35 * abs(s.x));
    float h = (life * 0.75 + life * life * 0.95) / 1.7 * uTop * tall * (0.45 + 0.55 * uFire);
    // slow rolls and a quicker flutter, growing with height; up the back wall, then forward along the dome
    float ph = aRand.w * 40.0 + cyc * 1.7;
    float sway = sin(uTime * 1.1 + ph + h * 1.8) * 0.22 + sin(uTime * 2.9 + ph * 1.3 + h * 3.6) * 0.09 + sin(uTime * 6.3 + ph * 0.7) * 0.035;
    p.x += sway * smoothstep(0.0, 1.0, h) - s.x * uSpread.x * 0.45 * smoothstep(0.0, 0.8, life);
    p.z += cos(uTime * 0.9 + ph + h * 1.4) * 0.12 * h + max(0.0, h - 1.3) * 0.5;
    p.y += h;
    float size = mix(0.42, 0.88, smoothstep(0.0, 0.7, life)) * mix(0.75, 1.25, r.x) * (1.0 - 0.4 * smoothstep(0.6, 1.0, life));
    gl_Position = billboard(p, size, vec2(0.85, 1.25));
    // fewer puffs while the fire takes hold
    if (fract(aRand.z * 7.13 + aRand.w * 3.1) > uFire) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    vUv = uv;
    vLife = life;
    vOff = r.xy + vec2(cyc * 0.37);
  }
`
const flameFragment = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  varying float vLife;
  varying vec2 vOff;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    if (r >= 1.0) discard; // the quad's empty corners
    float soft = 1.0 - smoothstep(0.0, 1.0, r);
    soft *= soft;
    // noise streams up through each puff: torn, wispy edges
    float n = texture2D(uNoise, vUv * 0.55 + vOff + vec2(0.0, -uTime * 0.35)).r;
    float n2 = texture2D(uNoise, vUv * 1.3 + vOff * 1.7 + vec2(uTime * 0.05, -uTime * 0.8)).r;
    float m = soft * smoothstep(0.36, 0.72, n * 0.65 + n2 * 0.35 + soft * 0.35);
    float fade = smoothstep(0.0, 0.1, vLife) * (1.0 - smoothstep(0.45, 1.0, vLife));
    float heat = clamp((1.0 - vLife * 1.15) * (0.6 + 0.6 * soft), 0.0, 1.0);
    vec3 col = mix(vec3(0.45, 0.05, 0.0), vec3(1.0, 0.3, 0.03), smoothstep(0.1, 0.4, heat));
    col = mix(col, vec3(1.0, 0.6, 0.16), smoothstep(0.4, 0.7, heat));
    col = mix(col, vec3(1.0, 0.88, 0.6), smoothstep(0.75, 1.0, heat));
    float a = m * fade * uIntensity;
    gl_FragColor = vec4(col * a, a * 0.5);
  }
`
const smokeVertex = /* glsl */ `
  ${particleHead}
  void main() {
    float dur = mix(2.6, 4.2, aRand.x);
    float tt = uTime / dur + aRand.y;
    float cyc = floor(tt);
    float life = fract(tt);
    float k = aRand.z * 23.0 + cyc * 5.13;
    vec3 r = vec3(h11(k), h11(k + 1.9), h11(k + 3.3));
    vec3 p = uBase + vec3((r.x - 0.5) * uSpread.x * 1.4, uTop * 0.6, (r.y - 0.5) * uSpread.y);
    float ph = aRand.w * 30.0 + cyc;
    p.y += life * 1.4;
    p.z += life * 1.1;
    p.x += sin(uTime * 0.6 + ph + life * 2.0) * 0.35 * life;
    gl_Position = billboard(p, mix(0.9, 2.6, life) * mix(0.8, 1.2, r.z), vec2(1.0));
    if (fract(aRand.z * 5.7 + aRand.w * 2.3) > uFire) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    vUv = uv;
    vLife = life;
    vOff = r.xy + vec2(cyc * 0.29);
  }
`
const smokeFragment = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  varying float vLife;
  varying vec2 vOff;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    if (r >= 1.0) discard;
    float soft = 1.0 - smoothstep(0.0, 1.0, r);
    float n = texture2D(uNoise, vUv * 0.7 + vOff + vec2(0.0, -uTime * 0.08)).r;
    float m = soft * smoothstep(0.35, 0.8, n + soft * 0.3);
    float fade = smoothstep(0.0, 0.3, vLife) * (1.0 - smoothstep(0.5, 1.0, vLife));
    gl_FragColor = vec4(vec3(0.24, 0.17, 0.13), m * fade * uIntensity);
  }
`
const ADD = {
  transparent: true,
  depthWrite: false,
  // add light, and build up alpha so the fire also shows over the page behind the canvas
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
}

export function Fire({ ctl }) {
  const group = useRef()
  const glow = useRef()
  const fireLight = useRef()
  const coalLight = useRef()
  const front = useRef()
  const fewer = useMemo(() => window.matchMedia('(max-width: 767px)').matches, [])
  const fx = useMemo(() => {
    const noise = T.fireNoiseTexture()
    const shared = {
      uTime: { value: 0 },
      uFire: { value: 0 },
      uBase: { value: new THREE.Vector3(FIRE.x, LOG_TOP, FIRE.z) },
      uSpread: { value: new THREE.Vector2(FIRE.w, FIRE.d) },
      uTop: { value: FIRE.top },
      uNoise: { value: noise },
    }
    const flames = new THREE.ShaderMaterial({
      uniforms: { ...shared, uIntensity: { value: 0 } },
      vertexShader: flameVertex,
      fragmentShader: flameFragment,
      ...ADD,
    })
    const smoke = new THREE.ShaderMaterial({
      uniforms: { ...shared, uIntensity: { value: 0 } },
      vertexShader: smokeVertex,
      fragmentShader: smokeFragment,
      transparent: true,
      depthWrite: false,
    })
    const coals = new THREE.ShaderMaterial({
      uniforms: { ...shared, uIntensity: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uNoise;
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float edge = 1.0 - smoothstep(0.2, 0.5, length(vUv - 0.5));
          float n = texture2D(uNoise, vUv * vec2(2.4, 1.2)).r;
          float pulse = texture2D(uNoise, vUv * vec2(4.0, 2.0) + vec2(uTime * 0.03, -uTime * 0.05)).r;
          float g = smoothstep(0.42, 0.72, n) * (0.5 + 0.7 * pulse) * edge * uIntensity;
          vec3 col = mix(vec3(0.5, 0.06, 0.0), vec3(1.0, 0.42, 0.08), smoothstep(0.25, 0.8, g));
          col = mix(col, vec3(1.0, 0.8, 0.45), smoothstep(0.85, 1.2, g));
          gl_FragColor = vec4(col * g, g * 0.6);
        }
      `,
      ...ADD,
    })
    const halo = new THREE.ShaderMaterial({
      uniforms: { uIntensity: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float g = pow(max(0.0, 1.0 - length(vUv - 0.5) * 2.0), 2.4) * uIntensity;
          gl_FragColor = vec4(vec3(1.0, 0.4, 0.09) * g, g * 0.4);
        }
      `,
      ...ADD,
    })
    return {
      flames,
      smoke,
      coals,
      halo,
      flameGeo: puffGeometry(fewer ? 130 : 240, 91),
      smokeGeo: puffGeometry(fewer ? 14 : 24, 57),
      bedGeo: new THREE.PlaneGeometry(FIRE.w * 2 + 1.1, FIRE.d * 2 + 1.2).rotateX(-Math.PI / 2),
    }
  }, [fewer])

  useFrame((state) => {
    const f = ctl.fire ?? 0
    const t = state.clock.elapsedTime
    const k = flicker(t)
    fireLight.current.intensity = f * 9 * k
    coalLight.current.intensity = f * 4 * flicker(t, 5)
    front.current.intensity = f * 5 * (0.85 + 0.15 * k)
    group.current.visible = f > 0.01
    if (f <= 0.01) return
    for (const m of [fx.flames, fx.smoke, fx.coals]) {
      m.uniforms.uTime.value = t
      m.uniforms.uFire.value = f
    }
    fx.flames.uniforms.uTop.value = FIRE.top * (ctl.fireTop ?? 1) // shortened under the nav (StoryScene)
    fx.flames.uniforms.uIntensity.value = 0.42 * Math.min(1, f * 1.4)
    fx.smoke.uniforms.uIntensity.value = 0.2 * f
    fx.coals.uniforms.uIntensity.value = f * (0.8 + 0.4 * flicker(t, 3))
    fx.halo.uniforms.uIntensity.value = 0.32 * f * k
    glow.current.quaternion.copy(state.camera.quaternion)
  })

  return (
    <>
      <Oven ctl={ctl} />
      <group ref={group} visible={false}>
        <mesh geometry={fx.bedGeo} material={fx.coals} position={[FIRE.x, 0.01, FIRE.z]} renderOrder={-2} />
        <mesh ref={glow} material={fx.halo} position={[FIRE.x, 1.0, FIRE.z + 0.2]} scale={4.6} renderOrder={-1}>
          <planeGeometry />
        </mesh>
        <mesh geometry={fx.smokeGeo} material={fx.smoke} frustumCulled={false} renderOrder={1} />
        <mesh geometry={fx.flameGeo} material={fx.flames} frustumCulled={false} renderOrder={2} />
        <Sparks ctl={ctl} count={fewer ? 50 : 90} />
      </group>
      {/* Lights stay outside the toggled group (at intensity 0 when the fire is out): a light that
          appears mid-scroll would make every material recompile and the scrub stutter.
          The fire lights the dome and rims the far crust from the log pile, the coals light the floor
          and the crust's back edge, and the amber front light is the glow of the dome on the top of the
          pizza (too weak, and the pale cheese and crust go grey-pink under the dimmed studio lights). */}
      <pointLight ref={fireLight} position={[FIRE.x, 1.0, FIRE.z + 0.3]} distance={10} decay={1.3} color="#ff7a26" intensity={0} />
      <pointLight ref={coalLight} position={[FIRE.x + 0.2, 0.3, FIRE.z + 0.9]} distance={4.5} decay={1.6} color="#ff5a14" intensity={0} />
      <pointLight ref={front} position={[0, 2.6, 1.6]} distance={8} decay={1.6} color="#ffb35a" intensity={0} />
    </>
  )
}

// Sparks: bright specks thrown up off the logs, quick and jittery.
function Sparks({ ctl, count }) {
  const ref = useRef()
  const { geo, uniforms } = useMemo(() => {
    const rng = mulberry32(42)
    const r = new Float32Array(count * 4)
    for (let i = 0; i < r.length; i++) r[i] = rng()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute('aRand', new THREE.BufferAttribute(r, 4))
    return {
      geo: g,
      uniforms: {
        uTime: { value: 0 },
        uFire: { value: 0 },
        uDpr: { value: 1 },
        uBase: { value: new THREE.Vector3(FIRE.x, LOG_TOP, FIRE.z) },
        uSpread: { value: new THREE.Vector2(FIRE.w, FIRE.d) },
      },
    }
  }, [count])
  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime
    uniforms.uFire.value = ctl.fire ?? 0
    uniforms.uDpr.value = state.viewport.dpr
  })
  return (
    <points ref={ref} geometry={geo} frustumCulled={false} renderOrder={3}>
      <shaderMaterial
        uniforms={uniforms}
        {...ADD}
        vertexShader={/* glsl */ `
          attribute vec4 aRand;
          uniform float uTime;
          uniform float uFire;
          uniform float uDpr;
          uniform vec3 uBase;
          uniform vec2 uSpread;
          varying float vLife;
          varying float vTw;
          float h11(float n) { return fract(sin(n) * 43758.5453); }
          void main() {
            float dur = mix(0.9, 2.0, aRand.x);
            float tt = uTime / dur + aRand.y;
            float cyc = floor(tt);
            float life = fract(tt);
            float k = aRand.z * 13.0 + cyc * 2.93;
            vec3 r = vec3(h11(k), h11(k + 1.1), h11(k + 2.3));
            vec3 p = uBase + vec3((r.x - 0.5) * 2.0 * uSpread.x, 0.0, (r.y - 0.5) * 2.0 * uSpread.y);
            p.y += life * (1.4 + r.z * 1.8) - life * life * 0.4;
            p.x += sin(uTime * 5.0 + aRand.w * 40.0) * 0.06 * life + (r.z - 0.5) * 1.2 * life;
            p.z += life * 0.6;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (2.0 + r.z * 2.5) * uDpr * (1.0 - life * 0.5);
            gl_Position = projectionMatrix * mv;
            if (fract(aRand.z * 3.7 + aRand.w * 1.9) > uFire) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
            vLife = life;
            vTw = 0.6 + 0.4 * sin(uTime * 23.0 + aRand.w * 60.0);
          }
        `}
        fragmentShader={/* glsl */ `
          varying float vLife;
          varying float vTw;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.1, d) * (1.0 - vLife) * vTw;
            gl_FragColor = vec4(vec3(1.0, 0.72, 0.32) * a * 1.5, a);
          }
        `}
      />
    </points>
  )
}

// Falling particles (flour, parmigiano). `amount` 0..1 read from ctl[key] each frame.
export function Snow({ ctl, ctlKey = 'snow', color = '#ffffff', count = 260, area = 2.4, top = 3.2, size = 10, ...props }) {
  const ref = useRef()
  const { geo, uniforms } = useMemo(() => {
    const rng = mulberry32(count + 9)
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2
      const r = Math.sqrt(rng()) * area
      pos.set([Math.sin(a) * r, 0, Math.cos(a) * r], i * 3)
      seed[i] = rng()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return {
      geo: g,
      uniforms: {
        uTime: { value: 0 },
        uAmount: { value: 0 },
        uTop: { value: top },
        uSize: { value: size },
        uColor: { value: new THREE.Color(color) },
        uMap: { value: spriteTexture() },
      },
    }
  }, [count, area, top, size, color])
  useFrame((state) => {
    const v = ctl[ctlKey] ?? 0
    uniforms.uTime.value = state.clock.elapsedTime
    uniforms.uAmount.value = v
    ref.current.visible = v > 0.01
  })
  return (
    <points ref={ref} geometry={geo} frustumCulled={false} {...props}>
      <shaderMaterial
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={/* glsl */ `
          attribute float aSeed;
          uniform float uTime;
          uniform float uTop;
          uniform float uSize;
          varying float vA;
          void main(){
            float t = fract(aSeed * 3.7 + uTime * (0.18 + aSeed * 0.12));
            vec3 p = position;
            p.y = uTop * (1.0 - t);
            p.x += sin(uTime + aSeed * 40.0) * 0.12;
            vA = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.85, 1.0, t));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = uSize * (0.5 + aSeed) * (6.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }
        `}
        fragmentShader={/* glsl */ `
          uniform sampler2D uMap;
          uniform vec3 uColor;
          uniform float uAmount;
          varying float vA;
          void main(){
            float a = texture2D(uMap, gl_PointCoord).a * vA * uAmount;
            if (a < 0.02) discard;
            gl_FragColor = vec4(uColor, a);
          }
        `}
      />
    </points>
  )
}
