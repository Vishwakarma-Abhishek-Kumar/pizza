import * as THREE from 'three'
import { R, SLICE, SLICE_START } from './geometry'
import { clamp, lerp, range, smooth } from '../lib/rng'

// Tap-to-cut for the story's last stage. The story keeps one cutter in its ctl; the DOM queues
// taps on it, StoryScene runs updateCutter every frame and <Pizza> draws its `out`.
//   - A tap on the pizza rolls a wheel from the crust to the centre at that angle: one cut.
//   - Once there are two or more cuts, a tap on the middle of a piece lifts it (and drops it again);
//     a tap near the crust, or on a piece too big to pick up, still cuts.
//   - If nobody taps, the stage cuts the default slice itself as you scroll, and the scroll pulls it.

export const MAX_CUTS = 24
const TAU = Math.PI * 2
const MIN_GAP = (15 / 180) * Math.PI // thinner than this is a sliver
const WHEEL_TIME = 0.9 // seconds for one cut: set down, roll in, lift off
export const WHEEL_START = R + 0.12 // the wheel sets down just outside the crust
const INNER = 0.72 * R // inside this, a tap on a cut pizza takes a piece
const CENTRE = 0.25 * R // too close to the middle to tell which way a cut would go
const MAX_TAKE = (135 / 180) * Math.PI // a wider piece is not a slice: a tap on it cuts it instead
export const DEFAULT_WEDGE = [SLICE_START, SLICE_START + SLICE]

// Slice pull, shared by <Pizza> (to draw it) and the tap test (to hit it): the piece rises,
// slides out along its middle, and tips so its crust end rides higher than its point.
// face: the viewer's direction (angle on the pizza). A piece on the far side slides toward the
// viewer instead of away, which would carry it up off the top of the screen.
// side: how much of the sideways part of the slide to keep (0 on a narrow screen, where it would
// carry the piece off the edge).
// land (0..1): from there the piece is carried on and set down flat beside the pizza, turned so
// its point faces the pizza: toward the viewer and to the right on wide screens, straight toward
// the viewer on stacked ones (side 0), where there is no room at the sides.
export const SLICE_LIFT = 1.0
export const SLICE_OUT = 0.6
const SLICE_TILT = 0.12 // more would turn its top away from the camera
const LAND_GAP = 0.3 // between the crust and the point of a piece set down beside the pizza
const LAND_RIGHT = 0.9 // how far round to the right of the viewer it is set down (wide screens)
const axis = new THREE.Vector3()
const up = new THREE.Vector3(0, 1, 0)
const lq = new THREE.Quaternion()
const yq = new THREE.Quaternion()
const lp = new THREE.Vector3()
const one = new THREE.Vector3(1, 1, 1)
export function liftMatrix([a0, a1], sp, target, face, side = 1, land = 0) {
  const mid = (a0 + a1) / 2
  let dx = Math.sin(mid)
  let dz = Math.cos(mid)
  if (face !== undefined) {
    const fx = Math.sin(face)
    const fz = Math.cos(face)
    const toward = dx * fx + dz * fz
    dx = Math.abs(toward) * fx + side * (dx - toward * fx)
    dz = Math.abs(toward) * fz + side * (dz - toward * fz)
  }
  lp.set(dx * SLICE_OUT * sp, SLICE_LIFT * sp, dz * SLICE_OUT * sp)
  let tilt = SLICE_TILT * sp
  let yaw = 0
  if (land > 0) {
    const e = smooth(0, 1, land)
    const f = face ?? mid
    // toward the viewer, plus the viewer's right ((cos f, -sin f) on the pizza)
    const lx = Math.sin(f) + side * LAND_RIGHT * Math.cos(f)
    const lz = Math.cos(f) - side * LAND_RIGHT * Math.sin(f)
    const at = Math.atan2(lx, lz)
    const d = (R + LAND_GAP) / Math.hypot(lx, lz)
    lp.set(lerp(lp.x, lx * d, e), SLICE_LIFT * sp * (1 - e * e), lerp(lp.z, lz * d, e))
    tilt *= 1 - e
    yaw = Math.atan2(Math.sin(at - mid), Math.cos(at - mid)) * e // the short way round
  }
  axis.set(Math.cos(mid), 0, -Math.sin(mid))
  lq.setFromAxisAngle(axis, -tilt)
  lq.premultiply(yq.setFromAxisAngle(up, yaw))
  return target.compose(lp, lq, one)
}

const norm = (a) => ((a % TAU) + TAU) % TAU
const gap = (a, b) => {
  const d = Math.abs(norm(a) - norm(b))
  return Math.min(d, TAU - d)
}
const angles = (k) => k.cuts.map((c) => norm(c.a)).sort((x, y) => x - y)

// the piece between the two cuts either side of angle a (needs two or more cuts)
function pieceAt(sorted, a) {
  const x = norm(a)
  for (let i = 0; i < sorted.length; i++) {
    const a0 = sorted[i]
    const a1 = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + TAU
    if ((x >= a0 && x < a1) || (x + TAU >= a0 && x + TAU < a1)) return [a0, a1]
  }
  return null
}

const sameWedge = (w, v) => w && v && gap(w[0], v[0]) < 1e-4 && Math.abs(w[1] - w[0] - (v[1] - v[0])) < 1e-4

// For the hint button (keyboard): cut the biggest piece in half.
function halveLargest(sorted) {
  if (!sorted.length) return SLICE_START
  if (sorted.length === 1) return sorted[0] + Math.PI
  let best = 0
  let at = 0
  sorted.forEach((a0, i) => {
    const a1 = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + TAU
    if (a1 - a0 > best) [best, at] = [a1 - a0, (a0 + a1) / 2]
  })
  return at
}

export function createCutter() {
  return {
    cuts: [], // { a, t }: angle, and when its wheel set down (-1: already cut)
    lifted: null, // [a0, a1] of the piece the user has picked up
    goal: 2, // where it goes: 1 held up (the scroll's pull, kept by the first tap), 2 set down beside the pizza
    prog: 0, // where the shown piece is: 0 in the pizza, 1 held up, 2 set down beside it
    taps: [], // from the DOM: { x, y } in the stage's NDC, or { auto: true } from the hint button
    hover: null, // mouse position in NDC (for the cursor)
    over: false,
    out: { wedge: [...DEFAULT_WEDGE], lift: 0, land: 0, heading: 0, lines: [], version: 0, face: undefined, side: 1 },
    wheel: { on: false, a: 0, r: WHEEL_START, up: 1 },
  }
}

// one cut's animation at progress s (0..1): where the wheel is, and how far the cut has got
function cutAt(s) {
  const roll = smooth(0.15, 0.85, s)
  const r = lerp(WHEEL_START, 0.02, roll)
  return {
    reach: s < 0.15 ? WHEEL_START + 1 : r, // the cut runs from the wheel out to the rim
    r,
    up: s < 0.15 ? 1 - s / 0.15 : range(s, 0.85, 1),
    on: s > 0 && s < 1,
  }
}

function tap(k, t, now, autoDone, pick) {
  const hit = t.auto ? {} : pick(t.x, t.y)
  if (!hit) return
  // the first tap keeps the slice the stage already cut (and pulled, if it has)
  if (!k.cuts.length && autoDone) {
    k.cuts = DEFAULT_WEDGE.map((a) => ({ a, t: -1 }))
    if (k.out.lift > 0.5) Object.assign(k, { lifted: [...DEFAULT_WEDGE], goal: 1 })
  }
  if (t.auto) Object.assign(hit, { a: halveLargest(angles(k)), r: R * 0.9 })
  if (hit.lifted) {
    // the piece that is up: set it down beside the pizza, or (once it is there) put it back
    if (k.goal === 2) k.lifted = null
    else k.goal = 2
    return
  }
  if (hit.r > R * 1.1) return
  const sorted = angles(k)
  const lifted = k.out.lift > 0.01 ? k.out.wedge : null
  const inLiftedGap = lifted && norm(hit.a - lifted[0]) < lifted[1] - lifted[0]
  if (sorted.length >= 2 && (hit.r < INNER || inLiftedGap)) {
    const piece = pieceAt(sorted, hit.a)
    if (piece[1] - piece[0] <= MAX_TAKE) {
      if (sameWedge(piece, k.lifted)) k.lifted = null
      else Object.assign(k, { lifted: piece, goal: 2 })
      return
    }
  }
  if (hit.r < CENTRE || sorted.length >= MAX_CUTS) return
  if (sorted.some((a) => gap(a, hit.a) < MIN_GAP)) return
  k.cuts.push({ a: norm(hit.a), t: now })
  k.lifted = null
}

// active: the cutting stage is on screen; autoCut: the stage's own cut (0..1, from the scroll);
// scrollLift: the scroll's slice pull; face, side: how a lifted piece slides (see liftMatrix);
// pick(x, y): { a, r } on the pizza, or { lifted: true }
export function updateCutter(k, { now, dt, active, autoCut, scrollLift, face, side, pick }) {
  const out = k.out
  out.face = face
  out.side = side
  if (!active) {
    // scrolled back up: the pizza is whole again
    if (k.cuts.length || k.lifted || k.taps.length || out.lines.length) {
      k.cuts = []
      k.lifted = null
      k.taps.length = 0
      out.lines = []
      out.wedge = [...DEFAULT_WEDGE]
    }
    out.lift = k.prog = scrollLift
    out.land = out.heading = 0
    k.over = false
    k.wheel.on = false
    return
  }
  while (k.taps.length) tap(k, k.taps.shift(), now, autoCut >= 1, pick)
  k.over = !!k.hover && !!pick(k.hover.x, k.hover.y)
  out.version = now

  if (!k.cuts.length) {
    // the stage's own slice: two cuts rolled in by the scroll, then the scroll pulls it out
    const segs = DEFAULT_WEDGE.map((a, i) => ({ a, ...cutAt(range(autoCut, i * 0.5, i * 0.5 + 0.5)) }))
    out.lines = segs.map((c) => [c.a, c.reach])
    out.wedge = [...DEFAULT_WEDGE]
    out.lift = k.prog = scrollLift
    out.land = out.heading = 0
    const w = segs.find((c) => c.on)
    Object.assign(k.wheel, w ? { on: true, a: w.a, r: w.r, up: w.up } : { on: false })
    return
  }

  const segs = k.cuts.map((c) => ({ a: c.a, ...cutAt(c.t < 0 ? 1 : (now - c.t) / WHEEL_TIME) }))
  out.lines = segs.map((c) => [c.a, c.reach])
  const w = segs.findLast((c) => c.on)
  Object.assign(k.wheel, w ? { on: true, a: w.a, r: w.r, up: w.up } : { on: false })

  // one piece at a time: the piece that is out goes back before another one comes out.
  // prog moves at a steady pace; <Pizza> and liftMatrix ease each half (lift, then set down)
  const want = k.lifted
  const showing = sameWedge(want, out.wedge)
  const goal = showing ? k.goal : 0
  const step = dt * 2.2
  k.prog += clamp(goal - k.prog, -step, step)
  if (want && !showing && k.prog === 0) out.wedge = [...want]
  out.lift = clamp(k.prog)
  out.land = clamp(k.prog - 1)
  out.heading = showing ? k.goal : 0 // where the shown piece is going (2: to be set down)
}
