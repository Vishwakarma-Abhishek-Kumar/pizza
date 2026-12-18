import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import * as THREE from 'three'
import { Pizza, EXPLODE, DOUGH_LAND, DOUGH_ROLL, doughHeight, saucePath } from '../Pizza'
import { RollingPin, Ladle, Grater, PizzaWheel, WHEEL_R } from '../Props'
import { BlobShadow, FIRE, Fire, Snow, StudioLights } from '../Effects'
import { Floaters } from '../Ingredients3D'
import { R, TOP_Y } from '../geometry'
import { pointer } from '../../lib/pointer'
import { clamp, easeOutBack, easeOutCubic, lerp, range, smooth } from '../../lib/rng'
import { ui } from '../../lib/store'
import { createCutter, liftMatrix, updateCutter, SLICE_LIFT, WHEEL_START } from '../cutter'

// the ladle's bowl (radius 0.32, centred on its group origin) resting on the sauce
const LADLE_CONTACT_Y = TOP_Y + 0.006 + 0.32
const PIN_R = 0.134 // rolling pin barrel radius
// the pizza wheel's blade sinks a little into the cheese as it rolls
const WHEEL_Y = TOP_Y + 0.07 + WHEEL_R - 0.035
// Tall or square screens stack the story, text on top and the pizza under it. The page's CSS
// switches on the same query, so the two always agree.
const STACKED = window.matchMedia('(max-aspect-ratio: 21/20)')
const GRATER_TOP = 0.62 // the grater's handle, above its group origin
// the pizza's outline, for fitting it under the text on stacked screens
const RIM = Array.from({ length: 12 }, (_, i) => [Math.sin((i / 12) * Math.PI * 2) * R * 1.02, Math.cos((i / 12) * Math.PI * 2) * R * 1.02])

const LABEL_LAYERS = [
  ['basil', 0.16],
  ['toppings', 0.14],
  ['cheese', 0.1],
  ['sauce', TOP_Y],
  ['crust', 0.12],
]

export default function StoryScene({ ctl, labels }) {
  const cam = useRef()
  const world = useRef()
  const pizzaG = useRef()
  const oven = useRef()
  const pin = useRef()
  const ladle = useRef()
  const fill = useRef()
  const grater = useRef()
  const shadow = useRef()
  const sliceShadow = useRef()
  const sliceShadowMesh = useRef()
  const wheel = useRef()
  const disc = useRef()
  const yaw = useRef(0)
  const tmp = useMemo(
    () => ({
      look: new THREE.Vector3(),
      v: new THREE.Vector3(),
      target: new THREE.Vector3(),
      ray: new THREE.Raycaster(),
      ndc: new THREE.Vector2(),
      local: new THREE.Ray(),
      m: new THREE.Matrix4(),
      lift: new THREE.Matrix4(),
      piece: new THREE.Matrix4(),
      dir: new THREE.Vector3(),
      hit: new THREE.Vector3(),
      plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TOP_Y + 0.06)), // the top of the cheese
      fit: { zoom: 1, shift: 0, shiftX: 0 }, // how far the view is zoomed out and slid down (and across)
      tip: new THREE.Vector3(),
    }),
    [],
  )
  // tap-to-cut: taps arrive in ctl.input from the page; <Pizza> draws the cutter's output
  const cutter = useMemo(() => {
    const k = createCutter()
    k.taps = ctl.input.taps
    ctl.p.cut = k.out
    return k
  }, [ctl])

  // where a tap at stage NDC (x, y) lands: on the lifted piece, or at angle a / radius r on the pizza
  const pick = (x, y) => {
    const g = pizzaG.current
    tmp.ray.setFromCamera(tmp.ndc.set(x, y), cam.current)
    const hitAt = (m) => {
      tmp.local.copy(tmp.ray.ray).applyMatrix4(tmp.m.copy(m).invert())
      return tmp.local.intersectPlane(tmp.plane, tmp.hit) && { a: Math.atan2(tmp.hit.x, tmp.hit.z), r: Math.hypot(tmp.hit.x, tmp.hit.z) }
    }
    const out = cutter.out
    if (out.lift > 0.05) {
      liftMatrix(out.wedge, easeOutCubic(out.lift), tmp.lift, out.face, out.side, out.land)
      const h = hitAt(tmp.lift.premultiply(g.matrixWorld))
      const [w0, w1] = out.wedge
      const inWedge = h && ((((h.a - w0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) < w1 - w0
      if (inWedge && h.r < R * 1.05) return { lifted: true }
    }
    const h = hitAt(g.matrixWorld)
    return h && h.r < R * 1.1 ? h : null
  }

  useFrame((state, dt) => {
    const c = ctl
    const p = c.p
    const t = state.clock.elapsedTime
    // Drei's View keeps the size it measured at mount; the camera aspect is refreshed every frame
    const aspect = cam.current.aspect
    const wide = !STACKED.matches
    const fit = wide ? Math.max(1, 1.75 / aspect) : Math.min(2.5, 1.02 / aspect)
    const damp = 1 - Math.pow(0.0015, dt)

    // camera
    const cx = pointer.x * 0.25 * c.autoSpin
    tmp.target.set(cx, c.camY * fit, c.camZ * fit)
    cam.current.position.lerp(tmp.target, damp)
    tmp.look.set(0, c.lookY - (wide ? 0 : 0.35 * c.side), 0)
    cam.current.lookAt(tmp.look)

    // pizza placement: right of the headline on wide screens, under it on phones
    const px = wide ? c.side * 1.6 : 0
    const py = wide ? 0 : -1.0 * c.side * fit * 0.55
    world.current.position.set(px, py, 0)

    // rotation: slow turntable spin in the hero, follows the pointer, settles for the build
    yaw.current += dt * 0.14 * c.autoSpin
    const wrapped = Math.atan2(Math.sin(yaw.current), Math.cos(yaw.current))
    const g = pizzaG.current
    g.rotation.y = lerp(g.rotation.y, wrapped * c.autoSpin + pointer.x * 0.35 * c.autoSpin + c.spin, damp)
    g.rotation.x = lerp(g.rotation.x, c.tilt - pointer.y * 0.08 * c.autoSpin, damp)
    // (Euler XYZ: the x tilt is applied after the spin, so the same x alone tilts the oven with it)
    oven.current.rotation.x = g.rotation.x
    oven.current.updateWorldMatrix(true, false) // the flame framing below projects through it this frame

    // keep the pizza in the room under the text, zooming out and sliding it down if it doesn't fit:
    // always on stacked screens, and on wide ones while the pizza is centred under the text (the
    // exploded view). On stacked screens things that drop in start no higher than the text.
    // While a slice is set down beside the pizza, the two are fitted together, across as well:
    // between the text and the right edge on wide screens, inside the screen's sides on stacked ones.
    p.dropTop = Infinity
    const L = c.layout
    const frame = tmp.fit
    const piece = cutter.out
    const landing = piece.land > 0.001 || piece.heading === 2
    const beside = wide && c.side >= 0.5 // text on the left, pizza on the right
    const fitting = !!L && (!wide || c.side < 0.5 || landing)
    let zoom = 1
    let shift = 0
    let shiftX = 0
    if (fitting) {
      let textBottom = 0
      for (const b of L.text) if (c.t >= b.from) textBottom = b.bottom
      if (beside) textBottom = L.nav
      const floor = c.t < 2.5 ? L.cue : L.bar
      const bt = 1 - (2 * (textBottom + L.H * 0.02)) / L.H
      const bb = -1 + (2 * (floor + L.H * 0.015)) / L.H
      // the pizza's outline at rest and at the top of whatever sits on it in this stage
      const top = Math.max(
        0.3,
        TOP_Y + 0.12 + EXPLODE.basil * p.explode,
        TOP_Y + 0.12 + SLICE_LIFT * c.cutOn,
        (1.75 + GRATER_TOP) * smooth(0, 1, c.grater),
      )
      cam.current.zoom = 1
      cam.current.clearViewOffset()
      cam.current.updateMatrixWorld()
      g.updateWorldMatrix(true, false)
      let y0 = Infinity
      let y1 = -Infinity
      let x0 = Infinity
      let x1 = -Infinity
      const add = (v) => {
        v.project(cam.current)
        x0 = Math.min(x0, v.x)
        x1 = Math.max(x1, v.x)
        y0 = Math.min(y0, v.y)
        y1 = Math.max(y1, v.y)
      }
      for (const [x, z] of RIM) for (const y of [0, top]) add(tmp.v.set(x, y, z).applyMatrix4(g.matrixWorld))
      if (landing) {
        // the piece on its way out, and where it will be set down (so the view makes room as it
        // goes, not after): its point and crust, top and bottom
        const [w0, w1] = piece.wedge
        const poses = [[easeOutCubic(piece.lift), piece.land]]
        if (piece.heading === 2) poses.push([1, 1])
        for (const [lift, land] of poses) {
          liftMatrix(piece.wedge, lift, tmp.piece, piece.face, piece.side, land)
          tmp.piece.premultiply(g.matrixWorld)
          for (const a of [w0, (w0 + w1) / 2, w1]) {
            for (const y of [0, TOP_Y + 0.12]) {
              add(tmp.v.set(Math.sin(a) * R * 1.02, y, Math.cos(a) * R * 1.02).applyMatrix4(tmp.piece))
              add(tmp.v.set(0, y, 0).applyMatrix4(tmp.piece))
            }
          }
        }
      }
      // the ladle's handle tip, taken on the far side of the circle the ladle is on, so the
      // framing stays put while the ladle goes round
      const l = ladle.current
      if (l.visible) {
        tmp.tip.set(1.04, 1.7, 0).applyQuaternion(l.quaternion).multiplyScalar(l.scale.x)
        tmp.tip.y += l.position.y
        tmp.tip.z -= Math.hypot(l.position.x, l.position.z)
        y1 = Math.max(y1, tmp.tip.applyMatrix4(g.matrixWorld).project(cam.current).y)
      }
      // the tallest flames, over the log pile at the back of the oven (see Fire)
      if (c.fire > 0.01) {
        y1 = Math.max(y1, tmp.v.set(FIRE.x, FIRE.reach * Math.min(1, c.fire), FIRE.z).applyMatrix4(oven.current.matrixWorld).project(cam.current).y)
      }
      // across, only while a slice is out; then the edges keep clear of where shadows fade out
      const bl = beside ? -1 + (2 * (L.sliceRight + L.W * 0.03)) / L.W : -0.86
      const br = landing ? 0.86 : 0.96
      const bbl = landing ? bb + 0.1 : bb
      zoom = Math.min(1, (bt - bbl) / (y1 - y0))
      if (landing) zoom = Math.min(zoom, (br - bl) / (x1 - x0))
      shift = Math.min(0, bt - zoom * y1) // slide down if the top is in the text
      shift += Math.max(0, Math.min(bbl - (zoom * y0 + shift), bt - (zoom * y1 + shift))) // up if the bottom is in the floor
      if (landing) shiftX = Math.max(0, bl - zoom * x0) + Math.min(0, br - zoom * x1)
      frame.bt = bt
    }
    // eased both ways, so the view settles back when the fit lets go
    frame.zoom = lerp(frame.zoom, zoom, damp)
    frame.shift = lerp(frame.shift, shift, damp)
    frame.shiftX = lerp(frame.shiftX, shiftX, damp)
    if (frame.zoom < 0.9999 || Math.abs(frame.shift) > 0.0001 || Math.abs(frame.shiftX) > 0.0001) {
      cam.current.zoom = frame.zoom
      // (a positive view offset moves the picture up, or left; shift is in NDC, which spans 2 per frame)
      const w = 1000 * aspect
      cam.current.setViewOffset(w, 1000, (-frame.shiftX / 2) * w, (frame.shift / 2) * 1000, w, 1000)
    } else if (cam.current.view?.enabled || cam.current.zoom !== 1) {
      frame.zoom = 1
      frame.shift = 0
      frame.shiftX = 0
      cam.current.zoom = 1
      cam.current.clearViewOffset()
    }
    // the flames stop short of the nav: on wide screens, where the pizza sits beside the text and
    // isn't fitted, nothing else keeps them below it (they are shortened, the view stays put)
    let flameCap = 1
    if (L && c.fire > 0.01) {
      cam.current.updateMatrixWorld()
      world.current.updateMatrixWorld()
      const base = tmp.v.set(FIRE.x, 0.2, FIRE.z).applyMatrix4(oven.current.matrixWorld).project(cam.current).y
      const top = tmp.v.set(FIRE.x, FIRE.reach, FIRE.z).applyMatrix4(oven.current.matrixWorld).project(cam.current).y
      const limit = 1 - (2 * (L.nav + L.H * 0.01)) / L.H
      if (top > limit) flameCap = clamp((limit - base) / (top - base), 0.5, 1)
    }
    c.fireTop = lerp(c.fireTop ?? 1, flameCap, damp)
    if (fitting && !wide) {
      // how high above the pizza something can start before it is in the text
      const s0 = tmp.v.set(0, 0, 0).applyMatrix4(g.matrixWorld).project(cam.current).y
      const s3 = tmp.v.set(0, 3, 0).applyMatrix4(g.matrixWorld).project(cam.current).y
      p.dropTop = Math.max(0.5, (3 * (frame.bt - s0)) / (s3 - s0) - 0.3)
    }

    // tap-to-cut (the last stage)
    cutter.hover = ctl.input.hover
    // the camera looks along -z and the pizza is turned by c.spin, so the viewer is at -c.spin on it
    const side = wide ? 1 : 0 // stacked: no room to slide a piece sideways
    updateCutter(cutter, { now: t, dt, active: c.cutOn > 0.5, autoCut: c.autoCut, scrollLift: p.slice, face: -c.spin, side, pick })
    // a piece set down beside the pizza gets its own soft shadow, darkening as it comes down
    const so = cutter.out
    sliceShadow.current.visible = so.land > 0.001
    if (so.land > 0.001) {
      const [w0, w1] = so.wedge
      const mid = (w0 + w1) / 2
      const half = Math.min(w1 - w0, Math.PI * 0.9) / 2
      liftMatrix(so.wedge, easeOutCubic(so.lift), tmp.piece, so.face, so.side, so.land)
      const rc = (2 * R * Math.sin(half)) / (3 * half) // the piece's centre, from its point
      tmp.v.set(Math.sin(mid) * rc, 0, Math.cos(mid) * rc).applyMatrix4(tmp.piece)
      tmp.dir.set(Math.sin(mid), 0, Math.cos(mid)).transformDirection(tmp.piece)
      sliceShadow.current.position.set(tmp.v.x, -0.012, tmp.v.z)
      sliceShadow.current.rotation.y = Math.atan2(tmp.dir.x, tmp.dir.z)
      sliceShadow.current.scale.set(Math.max(0.9, 3.4 * R * Math.sin(half)), 1, R * 2.2)
      sliceShadowMesh.current.material.opacity = smooth(0.4, 1, so.land)
    }

    const w = cutter.wheel
    wheel.current.visible = w.on
    if (w.on) {
      wheel.current.position.set(Math.sin(w.a) * w.r, WHEEL_Y + w.up * w.up * 3, Math.cos(w.a) * w.r)
      wheel.current.rotation.y = w.a
      disc.current.rotation.x = -(WHEEL_START - w.r) / WHEEL_R
    }
    if (ui.get().cuts !== cutter.cuts.length) ui.set({ cuts: cutter.cuts.length })
    if (ctl.input.el) ctl.input.el.style.cursor = cutter.over ? 'pointer' : ''

    // rolling pin rolls the dough flat
    // (it comes in only after the ball has landed and rides on the dough's surface)
    const roll = range(p.dough, DOUGH_ROLL, 1)
    const rz = Math.sin(roll * Math.PI * 3) * 0.75
    // (on stacked screens it rolls in from the front instead, so it never passes through the text)
    const pz = rz + (wide ? 0 : (1 - c.pin) * 4)
    pin.current.visible = c.pin > 0.01
    pin.current.position.set(0, PIN_R + doughHeight(p.dough, rz) + (wide ? (1 - c.pin) * 3.6 : 0), pz)
    pin.current.rotation.x = -pz / PIN_R

    // the shadow matches the dough: small under the falling ball, full size under the rolled base
    const fallen = range(p.dough, 0, DOUGH_LAND)
    shadow.current.scale.setScalar(lerp(0.42, 1, smooth(DOUGH_ROLL, 1, p.dough)))
    shadow.current.material.opacity = lerp(0.2, 1, fallen * fallen)

    // ladle comes down onto the base, tips a pool of sauce out, then spreads it
    // in a spiral with the back of the bowl (the sauce mask follows the same path)
    const down = smooth(0, 0.6, c.pour)
    const path = saucePath(p.sauce)
    // (stacked screens: it grows in where it stops instead of coming down through the text)
    ladle.current.visible = c.ladle > 0.01
    ladle.current.position.set(
      Math.sin(path.angle) * path.radius,
      LADLE_CONTACT_Y + (1 - down) * 0.75 + (wide ? (1 - c.ladle) * 3.6 : 0),
      Math.cos(path.angle) * path.radius,
    )
    ladle.current.scale.setScalar(wide ? 1 : Math.max(0.001, easeOutBack(c.ladle)))
    ladle.current.rotation.z = c.pour * 0.95 * (1 - smooth(0.02, 0.12, p.sauce))
    // the bowl empties as it tips and stays empty once the sauce is down
    const empty = Math.max(smooth(0.3, 1, c.pour), smooth(0, 0.05, p.sauce))
    fill.current.visible = empty < 0.98
    fill.current.scale.setScalar(Math.max(0.001, 1 - empty))

    // grater shakes parmigiano snow
    grater.current.visible = c.grater > 0.01
    grater.current.position.set(0.25 + Math.sin(t * 42) * 0.025 * c.snow, 1.75 + (wide ? (1 - c.grater) * 3.6 : 0), 0.15)
    grater.current.scale.setScalar(wide ? 1 : Math.max(0.001, easeOutBack(c.grater)))
    grater.current.rotation.z = 0.25

    // exploded-view labels follow their layers on screen
    if (labels?.current && c.labels > 0.001) {
      g.updateWorldMatrix(true, false)
      const host = labels.current[0]?.offsetParent
      const W = host?.clientWidth || state.size.width
      const H = host?.clientHeight || state.size.height
      LABEL_LAYERS.forEach(([k, y], i) => {
        const el = labels.current[i]
        if (!el) return
        tmp.v.set(R + 0.15, y + EXPLODE[k] * p.explode, 0).applyMatrix4(g.matrixWorld).project(cam.current)
        const x = ((tmp.v.x + 1) / 2) * W
        const yy = ((1 - tmp.v.y) / 2) * H
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${yy.toFixed(1)}px, 0)`
        el.style.opacity = String(clamp(c.labels * 1.2 - i * 0.05))
      })
    } else if (labels?.current) {
      labels.current.forEach((el) => el && (el.style.opacity = '0'))
    }
  })

  return (
    <>
      <PerspectiveCamera makeDefault ref={cam} fov={32} position={[0, 3, 6]} near={0.1} far={60} />
      <StudioLights ctl={ctl} />
      <group ref={world}>
        <Floaters ctl={ctl} cam={cam} />
        {/* the oven tilts with the pizza (not its spin), so the tilted base never dips under the floor */}
        <group ref={oven}>
          <Fire ctl={ctl} />
        </group>
        <group ref={pizzaG}>
          <Pizza ctl={ctl.p} type="house" cuttable />
          <PizzaWheel ref={wheel} discRef={disc} visible={false} />
          <BlobShadow ref={shadow} size={4.8} position-y={-0.015} />
          <group ref={sliceShadow} visible={false}>
            <BlobShadow ref={sliceShadowMesh} size={1} />
          </group>
          <RollingPin ref={pin} />
          <group ref={ladle}>
            <Ladle fillRef={fill} />
          </group>
          <group ref={grater}>
            <Grater />
          </group>
          <Snow ctl={ctl} ctlKey="snow" color="#f6e8be" area={0.7} top={1.25} count={160} size={9} position={[0.25, 0, 0.15]} />
          <Snow ctl={ctl} ctlKey="flour" color="#ffffff" area={2.2} top={3.2} count={220} size={8} />
        </group>
      </group>
    </>
  )
}
