import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import * as G from './geometry'
import * as T from './textures'
import { clamp, easeOutCubic, lerp, range, smooth } from '../lib/rng'
import { DEFAULT_WEDGE, MAX_CUTS, liftMatrix } from './cutter'

// Which toppings sit in which layer, per pizza. Layers drop in separately during the build.
export const TYPES = {
  house: {
    sauce: 'tomato',
    sheet: 'mozz',
    cheese: [['mozz', 13]],
    toppings: [['pepperoni', 15]],
    basil: [['basil', 6]],
  },
  margherita: {
    sauce: 'tomato',
    sheet: 'mozz',
    cheese: [['mozzBig', 8]],
    toppings: [],
    basil: [['basil', 8]],
    drizzle: 'oil',
  },
  pepperoni: {
    sauce: 'tomato',
    sheet: 'mozz',
    cheese: [['mozz', 12]],
    toppings: [['pepperoni', 20]],
    basil: [],
  },
  'four-cheese': {
    sauce: 'bianca',
    sheet: 'golden',
    cheese: [
      ['mozz', 7],
      ['gorgonzola', 7],
      ['fontina', 7],
    ],
    toppings: [['parm', 16]],
    basil: [],
  },
  veggie: {
    sauce: 'tomato',
    sheet: 'mozz',
    cheese: [['mozz', 9]],
    toppings: [
      ['pepperRed', 5],
      ['pepperGreen', 5],
      ['pepperYellow', 5],
      ['onion', 8],
      ['mushroom', 8],
      ['olive', 11],
    ],
    basil: [['basil', 3]],
  },
  spicy: {
    sauce: 'tomato',
    sheet: 'mozz',
    cheese: [['mozz', 9]],
    toppings: [
      ['salami', 12],
      ['nduja', 8],
      ['chili', 14],
    ],
    basil: [],
    drizzle: 'honey',
  },
}

const phys = (o) => new THREE.MeshPhysicalMaterial(o)
// relief that also bends the clearcoat, so a glossy topping's shine follows its bumps
const relief = (normalMap, k = 1, coat = true) => ({
  normalMap,
  normalScale: new THREE.Vector2(k, k),
  ...(coat && { clearcoatNormalMap: normalMap, clearcoatNormalScale: new THREE.Vector2(k, k) }),
})

// Cutting, done in the material so any cut can run anywhere, through toppings too:
//   uCuts[i] = (angle, reach): a thin dark cut line along that angle, from radius reach out to the rim
//              (the wheel lowers reach as it rolls in);
//   uClip = (start, width, mode): mode 1 draws everything but that wedge, -1 only the wedge.
// The pie and the lifted piece draw the same meshes with opposite clips, so a pepperoni the cut
// runs through comes apart in two, one half on each side.
const cutUniforms = () => ({
  uCuts: { value: Array.from({ length: MAX_CUTS }, () => new THREE.Vector2()) },
  uCutN: { value: 0 },
})
function withCut(mat, shared) {
  const uClip = { value: new THREE.Vector3() }
  mat.userData.uClip = uClip
  const prev = mat.onBeforeCompile
  const key = mat.customProgramCacheKey() + '|cut-v1'
  mat.customProgramCacheKey = () => key
  mat.onBeforeCompile = (sh, renderer) => {
    prev.call(mat, sh, renderer)
    Object.assign(sh.uniforms, shared, { uClip })
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCutP;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vCutP = (instanceMatrix * vec4(position, 1.0)).xz;
      #else
        vCutP = position.xz;
      #endif`,
    )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uCuts[${MAX_CUTS}];
        uniform int uCutN;
        uniform vec3 uClip;
        varying vec2 vCutP;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `{
          if (uClip.z != 0.0) {
            bool inWedge = mod(atan(vCutP.x, vCutP.y) - uClip.x, 6.2831853) < uClip.y;
            if (inWedge == (uClip.z > 0.0)) discard;
          }
          float cutLine = 0.0;
          for (int i = 0; i < ${MAX_CUTS}; i++) {
            if (i >= uCutN) break;
            vec2 u = vec2(sin(uCuts[i].x), cos(uCuts[i].x));
            float across = abs(vCutP.x * u.y - vCutP.y * u.x);
            cutLine = max(cutLine, (1.0 - smoothstep(0.003, 0.013, across)) * step(uCuts[i].y, dot(vCutP, u)));
          }
          diffuseColor.rgb *= 1.0 - 0.55 * cutLine;
        }
        #include <roughnessmap_fragment>`,
      )
  }
  return mat
}

// Cheese that blisters as it bakes: golden-brown spots with darker centres fade in with
// userData.uBrown (0..1), and it turns glossier as it melts (roughness/clearcoat from
// userData.r0/c0 toward the melted values). Spots are in the piece's own space, offset per
// instance, so they don't swim when the slice is pulled.
function cheeseMaterial(o) {
  const mat = phys(o)
  const uBrown = { value: 0 }
  mat.userData = { uBrown, r0: o.roughness, c0: o.clearcoat }
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBrown = uBrown
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBlisterP;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBlisterP = position * 9.0 + vec3(float(gl_InstanceID) * 3.7, 0.0, float(gl_InstanceID) * 1.9);',
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBrown;
        varying vec3 vBlisterP;
        float bHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float bNoise(vec3 x) {
          vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(bHash(i), bHash(i + vec3(1, 0, 0)), f.x), mix(bHash(i + vec3(0, 1, 0)), bHash(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(bHash(i + vec3(0, 0, 1)), bHash(i + vec3(1, 0, 1)), f.x), mix(bHash(i + vec3(0, 1, 1)), bHash(i + vec3(1, 1, 1)), f.x), f.y),
            f.z);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float bn = bNoise(vBlisterP) * 0.65 + bNoise(vBlisterP * 2.3) * 0.35;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.57, 0.27), smoothstep(0.55, 0.65, bn) * uBrown * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.29, 0.12), smoothstep(0.67, 0.78, bn) * uBrown * 0.6);`,
      )
  }
  mat.customProgramCacheKey = () => 'cheese-blister-v1'
  return mat
}

// Cheese strands hang: the middle of each drops in proportion to its length while the ends stay
// on the pie and the slice. Done in the vertex shader so the strands stay one instanced mesh.
function strandMaterial() {
  const mat = phys({ color: '#f8ecce', roughness: 0.4, clearcoat: 0.3 })
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        mvPosition.y -= 0.22 * length(instanceMatrix[1].xyz) * (1.0 - 4.0 * position.y * position.y);
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`,
    )
  }
  mat.customProgramCacheKey = () => 'strand-sag-v1'
  return mat
}

// Cheeses (melt: true) go from their raw colour to their melted one as the pizza bakes.
// Raw mozzarella is milky off-white and matte: pure white clips to a flat silhouette.
// The melted colour matches the cheese sheet's cream, so the melted pieces and the sheet read as one layer.
const KINDS = {
  mozz: {
    geo: () => G.blobGeometry('mozz', 0.15, 4, 0.28),
    mat: () => cheeseMaterial({ roughness: 0.6, sheen: 0.3, sheenColor: '#fff6e6', clearcoat: 0.1, ...relief(T.foodGrainNormal(), 0.5) }),
    raw: new THREE.Color('#eee6d4'), melted: new THREE.Color('#f8ecce'),
    spacing: 0.34, y: 0.032, R: 0.15, melt: true,
  },
  mozzBig: {
    geo: () => G.blobGeometry('mozzBig', 0.21, 4, 0.24),
    mat: () => cheeseMaterial({ roughness: 0.58, sheen: 0.3, sheenColor: '#fff6e6', clearcoat: 0.12, ...relief(T.foodGrainNormal(), 0.5) }),
    raw: new THREE.Color('#f0e8d6'), melted: new THREE.Color('#f8ecce'),
    spacing: 0.5, y: 0.042, R: 0.21, melt: true,
  },
  gorgonzola: {
    geo: () => G.blobGeometry('gorgonzola', 0.13, 3, 0.25),
    mat: () => cheeseMaterial({ map: T.gorgonzolaTexture(), roughness: 0.55, clearcoat: 0.2 }),
    raw: new THREE.Color('#ffffff'), melted: new THREE.Color('#f6ecd4'),
    spacing: 0.32, y: 0.028, R: 0.13, melt: true,
  },
  fontina: {
    geo: () => G.blobGeometry('fontina', 0.14, 3, 0.22),
    mat: () => cheeseMaterial({ roughness: 0.45, clearcoat: 0.3 }),
    raw: new THREE.Color('#f2ce6e'), melted: new THREE.Color('#f0c35c'),
    spacing: 0.32, y: 0.03, R: 0.14, melt: true,
  },
  pepperoni: {
    geo: () => G.cupGeometry('pep', 0.17, 0.028, 0.042),
    mat: () =>
      phys({
        map: T.pepperoniTexture('pepperoni'),
        roughness: 1,
        roughnessMap: T.pepperoniRough('pepperoni'),
        clearcoat: 0.4,
        clearcoatRoughness: 0.45,
        ...relief(T.pepperoniNormal('pepperoni')),
      }),
    spacing: 0.36, y: 0.1, darken: true,
  },
  salami: {
    geo: () => G.cupGeometry('salami', 0.2, 0.03, 0.044),
    mat: () =>
      phys({
        map: T.pepperoniTexture('salami'),
        roughness: 1,
        roughnessMap: T.pepperoniRough('salami'),
        clearcoat: 0.4,
        clearcoatRoughness: 0.45,
        ...relief(T.pepperoniNormal('salami')),
      }),
    spacing: 0.42, y: 0.1, darken: true,
  },
  basil: {
    geo: () => G.leafGeometry(),
    // a waxy but not glossy leaf, with a soft sheen across it
    mat: () =>
      phys({
        map: T.basilTexture(),
        roughness: 0.55,
        clearcoat: 0.15,
        clearcoatRoughness: 0.5,
        sheen: 0.5,
        sheenColor: '#7cb86a',
        side: THREE.DoubleSide,
        ...relief(T.basilNormal(), 1),
      }),
    spacing: 0.4, y: 0.13,
  },
  olive: {
    geo: () => G.arcGeometry('olive', 0.055, 0.027, Math.PI * 2),
    mat: () => phys({ color: '#2a1d24', roughness: 0.22, clearcoat: 1, ...relief(T.foodGrainNormal(), 0.6) }),
    spacing: 0.22, y: 0.1,
  },
  pepperRed: {
    geo: () => G.arcGeometry('pepper', 0.13, 0.028, 1.9),
    mat: () => phys({ color: '#c62a17', roughness: 0.3, clearcoat: 0.6, ...relief(T.foodGrainNormal(), 0.6) }),
    spacing: 0.3, y: 0.1,
  },
  pepperGreen: {
    geo: () => G.arcGeometry('pepper', 0.13, 0.028, 1.9),
    mat: () => phys({ color: '#3f8a28', roughness: 0.3, clearcoat: 0.6, ...relief(T.foodGrainNormal(), 0.6) }),
    spacing: 0.3, y: 0.1,
  },
  pepperYellow: {
    geo: () => G.arcGeometry('pepper', 0.13, 0.028, 1.9),
    mat: () => phys({ color: '#e9b21f', roughness: 0.3, clearcoat: 0.6, ...relief(T.foodGrainNormal(), 0.6) }),
    spacing: 0.3, y: 0.1,
  },
  onion: {
    geo: () => G.arcGeometry('onion', 0.15, 0.014, 2.6),
    mat: () => phys({ color: '#a84f86', roughness: 0.35, clearcoat: 0.5, transmission: 0, ...relief(T.foodGrainNormal(), 0.6) }),
    spacing: 0.3, y: 0.1,
  },
  mushroom: {
    geo: () => G.mushroomGeometry(),
    mat: () => phys({ color: '#d8c3a1', roughness: 0.65, ...relief(T.foodGrainNormal(), 0.6) }),
    spacing: 0.32, y: 0.1,
  },
  nduja: {
    geo: () => G.blobGeometry('nduja', 0.09, 2, 0.3),
    mat: () => phys({ color: '#c4351a', roughness: 0.35, clearcoat: 0.5, ...relief(T.foodGrainNormal(), 0.6) }),
    spacing: 0.3, y: 0.09,
  },
  chili: {
    geo: () => G.arcGeometry('chili', 0.045, 0.015, Math.PI * 2),
    mat: () => phys({ color: '#d8241a', roughness: 0.28, clearcoat: 0.7, ...relief(T.foodGrainNormal(), 0.6) }),
    spacing: 0.2, y: 0.11,
  },
  parm: {
    geo: () => G.shavingGeometry(),
    mat: () => phys({ color: '#f3e3b2', roughness: 0.6, side: THREE.DoubleSide, ...relief(T.foodGrainNormal(), 0.6) }),
    spacing: 0.24, y: 0.12,
  },
}

export const EXPLODE = { crust: 0, sauce: 0.55, cheese: 1.1, toppings: 1.65, basil: 2.2 }
// Raw cheese is a flattish torn piece (y scale RAW_FLAT) resting on the sauce; baked, it slumps
// into the cheese sheet (MELT_FLAT), leaving a soft lump. Toppings that land on a raw piece rest
// on it and settle as it melts.
const RAW_FLAT = 0.6
const MELT_FLAT = 0.22
const SHEET_Y = 0.016 // cheese sheet height above the base top
function restOnCheese(cheese, p, rt) {
  let h = 0
  for (const c of cheese) {
    const d = Math.hypot(p.x - c.x, p.z - c.z)
    if (d >= c.r + rt * 0.6) continue
    const u = Math.max(0, d - rt * 0.6) / c.r // 0 when the piece's top is under the topping
    h = Math.max(h, c.top * (1 - u * u))
  }
  return h
}

const LAYER_KEYS = ['cheese', 'toppings', 'basil']

export const fullPizza = () => ({
  dough: 1, sauce: 1, cheese: 1, toppings: 1, basil: 1, bake: 1, explode: 0, slice: 0,
})

function crustMaterial() {
  // raw dough is smooth; the oven raises its bubbles (normalScale follows uBake, see Pizza)
  const mat = new THREE.MeshStandardMaterial({
    map: T.crustRawTexture(),
    roughness: 1,
    roughnessMap: T.crustRough(),
    ...relief(T.crustNormal(), 1, false),
  })
  const uBake = { value: 1 }
  mat.userData.uBake = uBake
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBake = uBake
    shader.uniforms.uBakedMap = { value: T.crustBakedTexture() }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBake;\nuniform sampler2D uBakedMap;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 rawC = texture2D( map, vMapUv );
          vec4 bakedC = texture2D( uBakedMap, vMapUv );
          diffuseColor *= mix( rawC, bakedC, uBake );
        #endif`,
      )
  }
  mat.customProgramCacheKey = () => 'crust-bake-v1'
  return mat
}

// Dough stage (ctl.dough 0..1): the ball falls until DOUGH_LAND, rests until DOUGH_ROLL
// (the rolling pin arrives then), and is rolled out by 1.
export const DOUGH_LAND = 0.25
export const DOUGH_ROLL = 0.4
const BALL_R = 0.75
const BALL_FLAT = 0.06 // y scale at which the flattened ball is below the base's top and is hidden
const ballScale = (dough) => {
  const k = smooth(DOUGH_ROLL, 0.85, dough)
  return { k, xz: lerp(1, 1.25, k), y: lerp(1, BALL_FLAT, k) }
}
let ballTop
// Height of the dough's top surface at distance z from the centre (for the rolling pin).
export function doughHeight(dough, z = 0) {
  ballTop ??= (() => {
    const g = G.blobGeometry('doughBall', BALL_R, 5, 0.06)
    g.computeBoundingBox()
    return g.boundingBox.max.y
  })()
  const bs = ballScale(dough)
  const rr = BALL_R * bs.xz
  const ball = bs.k < 1 ? ballTop * bs.y * Math.sqrt(Math.max(0, 1 - (z / rr) ** 2)) : 0
  const base = dough > 0.5 ? G.TOP_Y * lerp(0.3, 1, smooth(0.5, 1, dough)) : 0
  return Math.max(ball, base)
}

// Sauce is spread with the back of a ladle in a spiral from the centre outward.
// The ladle's path (StoryScene) and this reveal mask share these numbers.
export const SAUCE_TURNS = 3
// The ladle's track ends at this radius: its bowl (r 0.32) then just clears the rising crust.
// The last lap at that radius pushes the sauce out to its ragged edge.
export const SAUCE_RADIUS = 0.95
export const saucePath = (sauce) => {
  const u = sauce * (1 + 1 / SAUCE_TURNS)
  return { angle: u * SAUCE_TURNS * Math.PI * 2, radius: Math.min(u, 1) * SAUCE_RADIUS }
}

function sauceMaterial(kind) {
  const mat = phys({
    map: T.sauceTexture(kind),
    roughness: 1,
    roughnessMap: T.sauceRough(kind),
    clearcoat: 0.45,
    clearcoatRoughness: 0.35,
    ...relief(T.sauceNormal(kind)),
  })
  const uSpread = { value: 1 + 1 / SAUCE_TURNS }
  mat.userData.uSpread = uSpread
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSpread = uSpread
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSauceP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSauceP = position.xz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSpread;
        varying vec2 vSauceP;
        float sHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float sNoise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), u.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), u.x), u.y);
        }`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        {
          float n = ${SAUCE_TURNS.toFixed(1)};
          float rm = ${SAUCE_RADIUS.toFixed(2)};
          float r = length(vSauceP);
          float phi = fract(atan(vSauceP.x, vSauceP.y) / (2.0 * PI));
          // radius the ladle had the last time it passed this angle
          float sa = uSpread - fract(uSpread * n - phi) / n;
          // sauce reaches the outer edge of the bowl (r 0.3 past its track); the last lap pushes it out
          float front = rm * clamp(sa, 0.0, 1.0) + 0.3 * smoothstep(0.0, 0.15, uSpread) + 0.45 * clamp((sa - 1.0) * n * 4.0, 0.0, 1.0);
          float rag = (sNoise(vSauceP * 4.0) - 0.5) * 0.14 + (sNoise(vSauceP * 13.0) - 0.5) * 0.05;
          float edge = 1.16 + (sNoise(vSauceP * 3.0 + 7.0) - 0.5) * 0.12 + (sNoise(vSauceP * 11.0) - 0.5) * 0.04;
          if (uSpread < 0.001 || r > min(front + rag, edge)) discard;
        }`,
      )
  }
  mat.customProgramCacheKey = () => 'sauce-spiral-v1'
  return mat
}

function drizzleGeometry(seed) {
  const pts = []
  for (let i = 0; i <= 60; i++) {
    const t = i / 60
    const a = t * Math.PI * 5.2 + seed
    const r = 0.12 + t * 0.9 + Math.sin(t * 30) * 0.03
    pts.push(new THREE.Vector3(Math.sin(a) * r, G.TOP_Y + 0.115, Math.cos(a) * r))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, 0.011, 6)
}

const RAW_MEAT = new THREE.Color('#ffffff')
const BAKED_MEAT = new THREE.Color('#c9897b')

// Cheese strands between a lifted piece and the pie: [edge of the piece (0 start, 1 end), radius, length it breaks at]
const STRANDS = [
  [0, 0.32, 1.0],
  [0, 0.68, 1.25],
  [0, 1.0, 0.95],
  [1, 0.3, 1.3],
  [1, 0.66, 1.05],
  [1, 1.02, 1.4],
]

// ctl.cut, when given (the story's tap-to-cut, see cutter.js), says where the cuts are and which
// piece is lifted; without it the default slice is pulled by ctl.slice.
// cuttable: toppings don't keep clear of the default slice's cut lines, since cuts can go anywhere.
export function Pizza({ type = 'house', ctl, segments = 128, seed = 7, cuttable = false, ...props }) {
  const config = TYPES[type]
  const fallbackCtl = useMemo(fullPizza, [])
  const c = ctl ?? fallbackCtl

  const parts = useMemo(() => {
    const a0 = G.SLICE_START
    return {
      crust: G.crustGeometry(segments),
      ball: G.blobGeometry('doughBall', BALL_R, 5, 0.06),
      sauce: G.sectorGeometry('sauce-ring', 1.22, a0, a0 + Math.PI * 2, 96),
      sheet: G.sectorGeometry('sheet-ring', 1.18, a0, a0 + Math.PI * 2, 96, 0.01),
    }
  }, [segments])

  // the pie's layers, and the same again for a lifted piece (each clipped to its side of the cut)
  const cut = useMemo(cutUniforms, [])
  const mats = useMemo(() => {
    const layers = () => ({
      crust: withCut(crustMaterial(), cut),
      sauce: withCut(sauceMaterial(config.sauce), cut),
      sheet: withCut(
        cheeseMaterial({
          map: T.cheeseSheetTexture(config.sheet),
          roughness: 1,
          roughnessMap: T.cheeseSheetRough(config.sheet),
          clearcoat: 0.3,
          clearcoatRoughness: 0.3,
          alphaTest: 0.42,
          ...relief(T.cheeseSheetNormal(config.sheet)),
        }),
        cut,
      ),
    })
    return {
      ...layers(),
      lifted: layers(),
      cap: new THREE.MeshStandardMaterial({ map: T.crumbTexture(), roughness: 0.9, side: THREE.DoubleSide }),
      strand: strandMaterial(),
      drizzle: config.drizzle
        ? phys({
            color: config.drizzle === 'oil' ? '#d7b23a' : '#cf7c10',
            roughness: 0.06,
            clearcoat: 1,
            transparent: true,
            opacity: config.drizzle === 'oil' ? 0.7 : 0.88,
          })
        : null,
    }
  }, [config, cut])

  // instance layouts for every topping kind, by layer
  const groups = useMemo(() => {
    const out = []
    let s = seed * 131 + type.length * 17
    const cheese = [] // raw cheese footprints: centre, radius, top height
    for (const layer of LAYER_KEYS) {
      const placed = []
      for (const [kind, count] of config[layer]) {
        const def = KINDS[kind]
        const rMax = layer === 'basil' ? 0.95 : 1.0
        const pts = G.scatter(s++, count, rMax, def.spacing, placed, !cuttable)
        placed.push(...pts)
        // how far a topping must rise to sit on raw cheese (its bottom is ~0.025 below its centre)
        const rest = (p) => (def.melt ? 0 : Math.max(0, restOnCheese(cheese, p, def.spacing * 0.45) - def.y + 0.025))
        out.push({
          kind,
          layer,
          def,
          geo: def.geo(),
          mat: withCut(def.mat(), cut),
          liftMat: withCut(def.mat(), cut),
          // ax: each torn piece is stretched its own way, so pieces of one mesh do not look alike
          items: pts.map((p) => ({ ...p, rest: rest(p), ax: 0.78 + ((p.rot * 7.31) % 1) * 0.48 })),
        })
        if (def.melt) for (const p of pts) cheese.push({ x: p.x, z: p.z, r: def.R * p.s, top: def.y + def.R * 1.2 * RAW_FLAT * p.s })
      }
    }
    return out
  }, [config, seed, type, cuttable, cut])

  const drizzle = useMemo(() => (config.drizzle ? drizzleGeometry(seed) : null), [config, seed])

  const refs = {
    crust: useRef(),
    ball: useRef(),
    sauce: useRef(),
    sheet: useRef(),
    capA: useRef(),
    capB: useRef(),
    liftCrust: useRef(),
    liftCapA: useRef(),
    liftCapB: useRef(),
    liftSauce: useRef(),
    liftSheet: useRef(),
    liftTop: useRef(),
    strands: useRef(),
    drizzle: useRef(),
  }
  const instRefs = useRef([])
  const liftInstRefs = useRef([])
  const last = useRef([])
  const capsAt = useRef(null)

  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      slice: new THREE.Matrix4(),
      p: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      e: new THREE.Euler(),
      s: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      zero: new THREE.Matrix4().makeScale(0, 0, 0),
    }),
    [],
  )

  useFrame(() => {
    const cs = c.cut
    const vals = [c.dough, c.sauce, c.cheese, c.toppings, c.basil, c.bake, c.explode, c.slice, cs?.version, cs?.lift, cs?.land]
    if (vals.every((v, i) => v === last.current[i])) return
    last.current = vals
    const [dough, sauce, cheese, toppings, basil, bake, explode, slice] = vals
    const { m, p, q, e, s } = tmp
    const both = [mats, mats.lifted]

    // the lifted piece: which wedge, how far up, and where it is
    const wedge = cs ? cs.wedge : DEFAULT_WEDGE
    const sp = easeOutCubic(clamp(cs ? cs.lift : slice))
    const lifted = sp > 0
    liftMatrix(wedge, sp, tmp.slice, cs?.face, cs?.side, cs?.land ?? 0)
    for (const ref of [refs.liftCrust, refs.liftSauce, refs.liftSheet, refs.liftTop]) {
      ref.current.visible = lifted
      tmp.slice.decompose(ref.current.position, ref.current.quaternion, ref.current.scale)
    }
    const clips = [mats.crust, mats.sauce, mats.sheet, ...groups.map((g) => g.mat)]
    const liftClips = [mats.lifted.crust, mats.lifted.sauce, mats.lifted.sheet, ...groups.map((g) => g.liftMat)]
    clips.forEach((mt) => mt.userData.uClip.value.set(wedge[0], wedge[1] - wedge[0], lifted ? 1 : 0))
    liftClips.forEach((mt) => mt.userData.uClip.value.set(wedge[0], wedge[1] - wedge[0], -1))
    // crumb faces close the crust where it is cut, on the pie and on the piece
    if (capsAt.current?.[0] !== wedge[0] || capsAt.current?.[1] !== wedge[1]) {
      capsAt.current = [...wedge]
      refs.capA.current.geometry = refs.liftCapA.current.geometry = G.capGeometry(wedge[0])
      refs.capB.current.geometry = refs.liftCapB.current.geometry = G.capGeometry(wedge[1])
    }
    refs.capA.current.visible = refs.capB.current.visible = lifted
    // cut lines
    const lines = cs ? cs.lines : []
    cut.uCutN.value = lines.length
    lines.forEach(([a, reach], i) => cut.uCuts.value[i].set(a, reach))

    // dough: a ball drops in and settles; it is then rolled out and the base spreads from under it
    // (c.dropTop: on stacked screens nothing starts higher than the text's bottom edge; what
    // starts lower grows in as it falls, so it doesn't pop into view)
    const ball = refs.ball.current
    const fall = range(dough, 0, DOUGH_LAND)
    const bump = Math.sin(Math.PI * range(dough, DOUGH_LAND, DOUGH_LAND + 0.08)) // landing squash
    const bs = ballScale(dough)
    const ballTop = Math.min(2.6, c.dropTop ?? Infinity)
    const grow = ballTop < 2.6 ? Math.max(0.001, smooth(0, 0.35, fall)) : 1
    ball.visible = dough > 0.001 && bs.k < 1 // fully flat: it is inside the base (compare k, not floats)
    ball.position.y = (1 - fall * fall) * ballTop
    ball.scale.set(bs.xz * (1 + 0.06 * bump) * grow, bs.y * (1 - 0.12 * bump) * grow, bs.xz * (1 + 0.06 * bump) * grow)
    const crust = refs.crust.current
    const c2 = smooth(0.5, 1, dough)
    crust.visible = dough > 0.5
    crust.position.y = EXPLODE.crust * explode
    crust.scale.set(lerp(0.5, 1, c2), lerp(0.3, 1, c2), lerp(0.5, 1, c2))
    both.forEach((ms) => {
      ms.crust.userData.uBake.value = bake
      ms.crust.normalScale.setScalar(lerp(0.35, 1, clamp(bake)))
    })

    // sauce is revealed along the ladle's spiral (see sauceMaterial)
    const sauceG = refs.sauce.current
    sauceG.visible = sauce > 0.001
    both.forEach((ms) => (ms.sauce.userData.uSpread.value = clamp(sauce) * (1 + 1 / SAUCE_TURNS)))
    sauceG.position.y = G.TOP_Y + 0.004 + EXPLODE.sauce * explode

    // melting cheese sheet: alphaTest sweep grows the blobs together
    const melt = clamp(bake)
    const sheet = refs.sheet.current
    sheet.visible = cheese > 0.6 && melt > 0.03
    sheet.position.y = G.TOP_Y + SHEET_Y + EXPLODE.cheese * explode
    both.forEach((ms) => {
      ms.sheet.alphaTest = lerp(0.97, 0.4, smooth(0, 0.8, melt))
      ms.sheet.userData.uBrown.value = smooth(0.45, 1, melt)
    })

    // toppings (the lifted piece draws the same instances, clipped to its wedge)
    const layerVal = { cheese, toppings, basil }
    const dropTop = Math.min(2.4, c.dropTop ?? Infinity)
    groups.forEach((g, gi) => {
      const mesh = instRefs.current[gi]
      const liftMesh = liftInstRefs.current[gi]
      if (!mesh || !liftMesh) return
      const v = layerVal[g.layer]
      const off = EXPLODE[g.layer] * explode
      for (const mt of [g.mat, g.liftMat]) {
        if (g.def.melt) {
          const u = mt.userData
          mt.color.lerpColors(g.def.raw, g.def.melted, melt)
          u.uBrown.value = smooth(0.45, 1, melt)
          mt.roughness = lerp(u.r0, 0.36, melt)
          mt.clearcoat = lerp(u.c0, 0.4, melt)
        }
        if (g.def.darken) mt.color.lerpColors(RAW_MEAT, BAKED_MEAT, melt)
      }
      g.items.forEach((it, i) => {
        const t = range(v, it.d * 0.55, it.d * 0.55 + 0.45)
        if (t <= 0) {
          mesh.setMatrixAt(i, tmp.zero)
          liftMesh.setMatrixAt(i, tmp.zero)
          return
        }
        const fall = 1 - easeOutCubic(t)
        p.set(it.x, G.TOP_Y + g.def.y + fall * dropTop + off, it.z)
        q.setFromEuler(e.set(it.tilt + fall * 1.6, it.rot + fall * 3, fall * 0.8))
        const grow = dropTop < 2.4 ? Math.max(0.001, range(1 - fall, 0, 0.35)) : 1
        let sx = it.s * grow
        let sy = it.s * grow
        if (g.def.melt) {
          sx *= lerp(1, 1.35, melt)
          sy *= lerp(RAW_FLAT, MELT_FLAT, melt)
          p.y -= (g.def.y - SHEET_Y) * melt
        } else {
          p.y += it.rest * (1 - melt)
        }
        m.compose(p, q, g.def.melt ? s.set(sx * it.ax, sy, sx / it.ax) : s.set(sx, sy, sx))
        mesh.setMatrixAt(i, m)
        liftMesh.setMatrixAt(i, m)
      })
      mesh.instanceMatrix.needsUpdate = true
      liftMesh.instanceMatrix.needsUpdate = true
    })

    // cheese strands between the lifted piece and the pie
    const strands = refs.strands.current
    if (strands) {
      STRANDS.forEach(([edge, r, breakAt], i) => {
        const a = wedge[edge]
        const base = tmp.a.set(Math.sin(a) * r, G.TOP_Y + 0.03, Math.cos(a) * r)
        const end = tmp.b.copy(base).applyMatrix4(tmp.slice)
        const dir = end.sub(base)
        const len = dir.length()
        if (len < 0.02 || len > breakAt || melt < 0.5) {
          strands.setMatrixAt(i, tmp.zero)
          return
        }
        const w = clamp(1.7 - len * 0.7, 0.55, 1.6)
        q.setFromUnitVectors(tmp.up, dir.clone().normalize())
        p.copy(base).addScaledVector(dir, 0.5)
        m.compose(p, q, s.set(w, len, w))
        strands.setMatrixAt(i, m)
      })
      strands.instanceMatrix.needsUpdate = true
    }

    if (refs.drizzle.current) {
      refs.drizzle.current.visible = toppings > 0.98 && basil > 0.5 && sp < 0.01 && explode < 0.05
    }
  })

  return (
    <group {...props}>
      <mesh ref={refs.ball} geometry={parts.ball} material={mats.crust} visible={false} />
      <group ref={refs.crust}>
        <mesh geometry={parts.crust} material={mats.crust} />
        <mesh ref={refs.capA} material={mats.cap} visible={false} />
        <mesh ref={refs.capB} material={mats.cap} visible={false} />
        <group ref={refs.liftCrust} visible={false}>
          <mesh geometry={parts.crust} material={mats.lifted.crust} />
          <mesh ref={refs.liftCapA} material={mats.cap} />
          <mesh ref={refs.liftCapB} material={mats.cap} />
        </group>
      </group>
      <group ref={refs.sauce}>
        <mesh geometry={parts.sauce} material={mats.sauce} />
        <group ref={refs.liftSauce} visible={false}>
          <mesh geometry={parts.sauce} material={mats.lifted.sauce} />
        </group>
      </group>
      <group ref={refs.sheet}>
        <mesh geometry={parts.sheet} material={mats.sheet} />
        <group ref={refs.liftSheet} visible={false}>
          <mesh geometry={parts.sheet} material={mats.lifted.sheet} />
        </group>
      </group>
      {groups.map((g, i) => (
        <instancedMesh
          key={`${g.layer}-${g.kind}`}
          ref={(el) => (instRefs.current[i] = el)}
          args={[g.geo, g.mat, g.items.length]}
          frustumCulled={false}
        />
      ))}
      <group ref={refs.liftTop} visible={false}>
        {groups.map((g, i) => (
          <instancedMesh
            key={`${g.layer}-${g.kind}`}
            ref={(el) => (liftInstRefs.current[i] = el)}
            args={[g.geo, g.liftMat, g.items.length]}
            frustumCulled={false}
          />
        ))}
      </group>
      <instancedMesh ref={refs.strands} args={[G.strandGeometry(), mats.strand, STRANDS.length]} frustumCulled={false} />
      {drizzle && <mesh ref={refs.drizzle} geometry={drizzle} material={mats.drizzle} />}
    </group>
  )
}
