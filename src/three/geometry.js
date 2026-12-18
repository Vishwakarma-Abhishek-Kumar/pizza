import * as THREE from 'three'
import { mulberry32, smooth } from '../lib/rng'

export const R = 1.5 // pizza radius in scene units
export const TOP_Y = 0.058 // height of the flat top of the base
export const UVR = R + 0.07 // radius covered by planar food textures
export const SLICE = (Math.PI * 2) / 8 // the one slice that can be pulled out
export const SLICE_START = -SLICE / 2

const cache = new Map()
const memo = (key, fn) => {
  if (!cache.has(key)) cache.set(key, fn())
  return cache.get(key)
}

// Same irregularity everywhere, as a function of angle, so slice and body meet cleanly.
const rimNoise = (a) =>
  0.024 * Math.sin(3 * a + 1.3) + 0.014 * Math.sin(7 * a + 4.1) + 0.008 * Math.sin(13 * a + 2.7) + 0.004 * Math.sin(29 * a + 0.6)
const rimLift = (a) => 0.02 * Math.sin(5 * a + 5.2) + 0.012 * Math.sin(11 * a + 4.1)

function displace(r, y, a) {
  const k = smooth(R * 0.6, R, r)
  return [r * (1 + rimNoise(a) * k), y + rimLift(a) * smooth(0.09, 0.2, y) * k]
}

function crustProfile() {
  return memo('profile', () => {
    const rim = new THREE.SplineCurve(
      [
        [R - 0.16, 0.004],
        [R - 0.05, 0.022],
        [R + 0.01, 0.075],
        [R + 0.01, 0.135],
        [R - 0.04, 0.188],
        [R - 0.11, 0.206],
        [R - 0.18, 0.18],
        [R - 0.23, 0.115],
        [R - 0.28, 0.072],
        [R - 0.36, TOP_Y + 0.002],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    ).getPoints(34)
    return [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.7, 0),
      new THREE.Vector2(1.15, 0.002),
      ...rim,
      new THREE.Vector2(1.0, TOP_Y),
      new THREE.Vector2(0.5, TOP_Y),
      new THREE.Vector2(0, TOP_Y),
    ]
  })
}

function planarUV(geo) {
  const pos = geo.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / (2 * UVR) + 0.5
    uv[i * 2 + 1] = pos.getZ(i) / (2 * UVR) + 0.5
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

// The whole crust as one ring. Cuts and the lifted slice are made in the material (see Pizza).
export function crustGeometry(segments) {
  return memo(`crust-${segments}`, () => {
    const profile = crustProfile()
    const geo = new THREE.LatheGeometry(profile, segments, SLICE_START, Math.PI * 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const r = Math.hypot(x, z)
      if (r < 1e-5) continue
      const a = Math.atan2(x, z)
      const [rr, yy] = displace(r, pos.getY(i), a)
      pos.setXYZ(i, Math.sin(a) * rr, yy, Math.cos(a) * rr)
    }
    planarUV(geo)
    geo.computeVertexNormals()
    // the ring's first and last columns are the same points: share their normals so there is no seam
    const nrm = geo.attributes.normal
    const n = new THREE.Vector3()
    for (let j = 0; j < profile.length; j++) {
      const k = segments * profile.length + j
      n.set(nrm.getX(j) + nrm.getX(k), nrm.getY(j) + nrm.getY(k), nrm.getZ(j) + nrm.getZ(k)).normalize()
      nrm.setXYZ(j, n.x, n.y, n.z)
      nrm.setXYZ(k, n.x, n.y, n.z)
    }
    return geo
  })
}

// Flat cross-section that closes a cut face of the crust (only visible once the slice is pulled).
export function capGeometry(angle) {
  return memo(`cap-${angle.toFixed(4)}`, () => {
    const pts = crustProfile().map((p) => {
      const [r, y] = displace(p.x, p.y, angle)
      return new THREE.Vector2(r, y)
    })
    const shape = new THREE.Shape(pts)
    const geo = new THREE.ShapeGeometry(shape, 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const r = pos.getX(i)
      const y = pos.getY(i)
      pos.setXYZ(i, Math.sin(angle) * r, y, Math.cos(angle) * r)
    }
    geo.computeVertexNormals()
    return geo
  })
}

// Flat fan sector with a slightly wobbly edge, lying in XZ and facing up.
export function sectorGeometry(key, radius, a0, a1, segs, wobble = 0.015) {
  return memo(`sector-${key}-${radius}-${a0.toFixed(3)}-${segs}`, () => {
    const positions = [0, 0, 0]
    const uvs = [0.5, 0.5]
    const index = []
    for (let i = 0; i <= segs; i++) {
      const a = a0 + ((a1 - a0) * i) / segs
      const r = radius * (1 + wobble * (Math.sin(9 * a + 0.7) * 0.6 + Math.sin(17 * a + 2.1) * 0.4))
      const x = Math.sin(a) * r
      const z = Math.cos(a) * r
      positions.push(x, 0, z)
      uvs.push(x / (2 * UVR) + 0.5, z / (2 * UVR) + 0.5)
    }
    for (let i = 1; i <= segs; i++) index.push(0, i, i + 1)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.setIndex(index)
    geo.computeVertexNormals()
    return geo
  })
}

// Lumpy blob (cheese dollops, nduja, dough ball).
// Icosahedron triangles share no corners, so plain vertex normals shade each one flat (a faceted,
// low-poly look). Corners at the same point get the average of their triangles' normals instead.
function smoothNormals(geo) {
  geo.computeVertexNormals()
  const pos = geo.attributes.position
  const nrm = geo.attributes.normal
  const key = (i) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`
  const sum = new Map()
  for (let i = 0; i < pos.count; i++) {
    const k = key(i)
    const n = sum.get(k) ?? [0, 0, 0]
    n[0] += nrm.getX(i)
    n[1] += nrm.getY(i)
    n[2] += nrm.getZ(i)
    sum.set(k, n)
  }
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = sum.get(key(i))
    const l = Math.hypot(x, y, z) || 1
    nrm.setXYZ(i, x / l, y / l, z / l)
  }
}

export function blobGeometry(key, radius, detail = 3, lump = 0.18, flatBottom = true) {
  return memo(`blob-${key}`, () => {
    const geo = new THREE.IcosahedronGeometry(radius, detail)
    const rng = mulberry32(key.length * 977)
    const ph = [rng() * 6, rng() * 6, rng() * 6]
    const pos = geo.attributes.position
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      const n = v.clone().normalize()
      const d =
        1 +
        lump *
          (Math.sin(n.x * 4 + ph[0]) * 0.5 + Math.sin(n.y * 5 + ph[1]) * 0.3 + Math.sin(n.z * 6 + ph[2]) * 0.4)
      v.multiplyScalar(d)
      if (flatBottom && v.y < 0) v.y *= 0.25
      pos.setXYZ(i, v.x, v.y, v.z)
    }
    smoothNormals(geo)
    return geo
  })
}

// Cupped disc (pepperoni / salami): a cylinder bent into a shallow bowl.
export function cupGeometry(key, radius, thickness, cup) {
  return memo(`cup-${key}`, () => {
    const geo = new THREE.CylinderGeometry(radius, radius, thickness, 28, 1)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const r2 = (x * x + z * z) / (radius * radius)
      pos.setY(i, pos.getY(i) + cup * r2)
    }
    geo.computeVertexNormals()
    return geo
  })
}

export function leafGeometry() {
  return memo('leaf', () => {
    const w = 0.13
    const L = 0.42
    const s = new THREE.Shape()
    s.moveTo(0, 0)
    s.bezierCurveTo(w * 1.2, L * 0.15, w * 1.1, L * 0.7, 0, L)
    s.bezierCurveTo(-w * 1.1, L * 0.7, -w * 1.2, L * 0.15, 0, 0)
    const geo = new THREE.ShapeGeometry(s, 10)
    const pos = geo.attributes.position
    const uv = geo.attributes.uv
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      uv.setXY(i, x / (2 * w * 1.2) + 0.5, y / L)
      // cup across the width and curl along the length
      pos.setZ(i, 0.09 * (x / w) ** 2 + 0.06 * (y / L) ** 2)
    }
    geo.translate(0, -L * 0.45, 0)
    geo.rotateX(-Math.PI / 2)
    geo.computeVertexNormals()
    return geo
  })
}

export function arcGeometry(key, radius, tube, arc) {
  return memo(`arc-${key}`, () => {
    const geo = new THREE.TorusGeometry(radius, tube, 8, 20, arc)
    geo.rotateX(Math.PI / 2)
    geo.scale(1, 0.55, 1)
    return geo
  })
}

export function mushroomGeometry() {
  return memo('mushroom', () => {
    const s = new THREE.Shape()
    s.moveTo(-0.035, -0.1)
    s.lineTo(0.035, -0.1)
    s.lineTo(0.04, 0.0)
    s.bezierCurveTo(0.17, 0.0, 0.16, 0.13, 0.0, 0.13)
    s.bezierCurveTo(-0.16, 0.13, -0.17, 0.0, -0.04, 0.0)
    s.lineTo(-0.035, -0.1)
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 })
    geo.rotateX(-Math.PI / 2)
    geo.center()
    return geo
  })
}

export function shavingGeometry() {
  return memo('shaving', () => {
    const geo = new THREE.PlaneGeometry(0.2, 0.07, 6, 1)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      pos.setZ(i, 0.25 * x * x * 6)
    }
    geo.rotateX(-Math.PI / 2)
    geo.computeVertexNormals()
    return geo
  })
}

// Hourglass tube along +Y from -0.5..0.5: a stretched strand of cheese.
export function strandGeometry() {
  return memo('strand', () => {
    const pts = []
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
      pts.push(new THREE.Vector2(0.028 * (0.3 + 0.7 * (2 * t - 1) ** 2), t - 0.5))
    }
    return new THREE.LatheGeometry(pts, 10)
  })
}

// Poisson-ish scatter on the pizza, keeping clear of the slice cut lines.
// clearCut keeps toppings off the default slice's cut lines (pizzas that can be cut anywhere don't).
export function scatter(seed, count, rMax, minDist, avoid = [], clearCut = true) {
  const rng = mulberry32(seed)
  const pts = []
  const all = [...avoid]
  let tries = 0
  while (pts.length < count && tries < count * 120) {
    tries++
    const r = Math.sqrt(0.02 + rng() * 0.98) * rMax
    const a = rng() * Math.PI * 2 - Math.PI
    const x = Math.sin(a) * r
    const z = Math.cos(a) * r
    const cutA = Math.min(Math.abs(angleDiff(a, SLICE_START)), Math.abs(angleDiff(a, SLICE_START + SLICE)))
    if (clearCut && (cutA * r < minDist * 0.55 || (r < 0.22 && cutA < 0.9))) continue
    if (all.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > minDist * minDist)) {
      const p = { x, z, a, r, rot: rng() * Math.PI * 2, s: 0.85 + rng() * 0.3, d: rng(), tilt: (rng() - 0.5) * 0.25 }
      pts.push(p)
      all.push(p)
    }
  }
  return pts
}

export function angleDiff(a, b) {
  let d = a - b
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

