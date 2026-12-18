import * as THREE from 'three'
import { mulberry32 } from '../lib/rng'

// Every food surface is painted on a canvas at runtime: no image downloads.
const cache = new Map()

function make(key, w, h, draw, { srgb = true, wrap = false } = {}) {
  if (cache.has(key)) return cache.get(key)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  draw(ctx, w, h, mulberry32(hash(key)))
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  if (wrap) tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  cache.set(key, tex)
  return tex
}

function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function dot(ctx, x, y, r, inner, outer = 'rgba(0,0,0,0)') {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

// random point inside a disc of radius `rad` centred in the canvas
function inDisc(rng, w, rad, minR = 0) {
  const r = Math.sqrt(minR * minR + rng() * (rad * rad - minR * minR))
  const a = rng() * Math.PI * 2
  return [w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r, r]
}

// Relief: a height map painted on a canvas like the colour maps (light is high, mid grey is flat),
// turned into a tangent-space normal map. Canvas rows run down while v runs up, hence +dy.
function normalMap(key, w, h, paint, { strength = 3, wrap = false } = {}) {
  return make(
    `normal-${key}`,
    w,
    h,
    (ctx, W, H) => {
      const hc = document.createElement('canvas')
      hc.width = W
      hc.height = H
      const hx = hc.getContext('2d', { willReadFrequently: true })
      hx.fillStyle = 'rgb(128,128,128)'
      hx.fillRect(0, 0, W, H)
      paint(hx, W, H, mulberry32(hash(`h-${key}`)))
      const src = hx.getImageData(0, 0, W, H).data
      const img = ctx.createImageData(W, H)
      const d = img.data
      const ix = (x) => (wrap ? (x + W) % W : Math.min(W - 1, Math.max(0, x)))
      const iy = (y) => (wrap ? (y + H) % H : Math.min(H - 1, Math.max(0, y)))
      const at = (x, y) => src[(iy(y) * W + ix(x)) * 4] / 255
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)
          const dy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)
          const nx = -dx * strength
          const ny = dy * strength
          const l = Math.hypot(nx, ny, 1)
          const i = (y * W + x) * 4
          d[i] = (nx / l) * 127.5 + 127.5
          d[i + 1] = (ny / l) * 127.5 + 127.5
          d[i + 2] = (1 / l) * 127.5 + 127.5
          d[i + 3] = 255
        }
      }
      ctx.putImageData(img, 0, 0)
    },
    { srgb: false, wrap },
  )
}

// Shine: a grey roughness map (three reads the green channel), on a base roughness.
function roughMap(key, w, h, base, paint, { wrap = false } = {}) {
  return make(
    `rough-${key}`,
    w,
    h,
    (ctx, W, H) => {
      const g = Math.round(base * 255)
      ctx.fillStyle = `rgb(${g},${g},${g})`
      ctx.fillRect(0, 0, W, H)
      paint(ctx, W, H, mulberry32(hash(`r-${key}`)))
    },
    { srgb: false, wrap },
  )
}

// a soft round rise (value > 0.5) or dip (< 0.5) on a height or roughness map
function bump(ctx, x, y, r, v, a = 1, ry = r, rot = 0) {
  const c = Math.round(v * 255)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(1, ry / r)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
  g.addColorStop(0, `rgba(${c},${c},${c},${a})`)
  g.addColorStop(1, `rgba(${c},${c},${c},0)`)
  ctx.fillStyle = g
  ctx.fillRect(-r, -r, 2 * r, 2 * r)
  ctx.restore()
}

// fine, even grain over the whole map
function grain(ctx, w, h, rng, n, size, a) {
  for (let i = 0; i < n; i++) {
    const v = rng() > 0.5 ? 255 : 0
    ctx.fillStyle = `rgba(${v},${v},${v},${rng() * a})`
    ctx.fillRect(rng() * w, rng() * h, size, size)
  }
}

export const crustRawTexture = () =>
  make('crustRaw', 512, 512, (ctx, w, h, rng) => {
    ctx.fillStyle = '#efd8ad'
    ctx.fillRect(0, 0, w, h)
    const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.15, w / 2, h / 2, w / 2)
    g.addColorStop(0, 'rgba(255,248,230,0.5)')
    g.addColorStop(0.85, 'rgba(225,196,150,0.2)')
    g.addColorStop(1, 'rgba(200,165,115,0.45)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.15 + rng() * 0.35})`
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 1.5, 1 + rng() * 1.5)
    }
    for (let i = 0; i < 90; i++) {
      const [x, y] = inDisc(rng, w, w * 0.5)
      dot(ctx, x, y, 2 + rng() * 6, 'rgba(255,250,235,0.55)')
    }
  })

export const crustBakedTexture = () =>
  make('crustBaked', 512, 512, (ctx, w, h, rng) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    g.addColorStop(0, '#e6b878')
    g.addColorStop(0.72, '#dca35c')
    g.addColorStop(0.86, '#cf8a3f')
    g.addColorStop(1, '#a8642c')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 260; i++) {
      const [x, y] = inDisc(rng, w, w * 0.5, w * 0.2)
      dot(ctx, x, y, 6 + rng() * 22, `rgba(150,80,30,${0.06 + rng() * 0.12})`)
    }
    // leopard spotting on the cornicione
    for (let i = 0; i < 110; i++) {
      const [x, y] = inDisc(rng, w, w * 0.5, w * 0.39)
      const r = 2 + rng() * 7
      dot(ctx, x, y, r * 1.8, 'rgba(70,35,15,0.35)')
      dot(ctx, x, y, r, `rgba(30,16,8,${0.6 + rng() * 0.35})`)
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(255,240,210,${0.1 + rng() * 0.25})`
      ctx.fillRect(rng() * w, rng() * h, 1.2, 1.2)
    }
  })

// The cornicione's oven bubbles and blistered, floury skin; a little texture on the base.
export const crustNormal = () =>
  normalMap('crust', 512, 512, (ctx, w, h, rng) => {
    grain(ctx, w, h, rng, 9000, 1.5, 0.35)
    for (let i = 0; i < 160; i++) {
      const [x, y] = inDisc(rng, w, w * 0.5, w * 0.4)
      const r = 3 + rng() * 11
      bump(ctx, x, y, r, 1, 0.55 + rng() * 0.35, r * (0.6 + rng() * 0.5), rng() * 3)
    }
    for (let i = 0; i < 120; i++) {
      const [x, y] = inDisc(rng, w, w * 0.4)
      bump(ctx, x, y, 2 + rng() * 6, rng() > 0.5 ? 0.85 : 0.2, 0.4)
    }
  }, { strength: 2.4 })

export const crustRough = () =>
  roughMap('crust', 256, 256, 0.78, (ctx, w, h, rng) => {
    // flour dusting is matt, the oiled base a little less so
    for (let i = 0; i < 70; i++) {
      const [x, y] = inDisc(rng, w, w * 0.5, w * 0.38)
      bump(ctx, x, y, 4 + rng() * 14, 1, 0.5)
    }
    bump(ctx, w / 2, h / 2, w * 0.38, 0.58, 0.6)
  })

// Dough ball skin: pale, uneven, dusted with flour (tiles, for the ball's round UVs)
export const doughSkinTexture = () =>
  make('doughSkin', 256, 256, (ctx, w, h, rng) => {
    ctx.fillStyle = '#efd8ab'
    ctx.fillRect(0, 0, w, h)
    for (let k = 0; k < 120; k++) {
      const x = rng() * w
      const y = rng() * h
      const r = 6 + rng() * 26
      const c = rng() > 0.55 ? `rgba(255,250,238,${0.2 + rng() * 0.3})` : `rgba(214,182,128,${0.12 + rng() * 0.15})`
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) dot(ctx, x + ox, y + oy, r, c)
    }
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.2 + rng() * 0.4})`
      ctx.fillRect(rng() * w, rng() * h, 1 + rng(), 1 + rng())
    }
  }, { wrap: true })

export const crumbTexture = () =>
  make('crumb', 256, 256, (ctx, w, h, rng) => {
    ctx.fillStyle = '#f1dcae'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 160; i++) {
      const x = rng() * w
      const y = rng() * h
      ctx.fillStyle = `rgba(190,150,95,${0.25 + rng() * 0.35})`
      ctx.beginPath()
      ctx.ellipse(x, y, 1 + rng() * 5, 1 + rng() * 3, rng() * 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }, { wrap: true })

export const sauceTexture = (kind = 'tomato') =>
  make(`sauce-${kind}`, 512, 512, (ctx, w, h, rng) => {
    const bianca = kind === 'bianca'
    ctx.fillStyle = bianca ? '#f2e3c2' : '#b8230f'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 420; i++) {
      const x = rng() * w
      const y = rng() * h
      const c = bianca
        ? rng() > 0.5
          ? 'rgba(225,200,150,0.18)'
          : 'rgba(255,250,235,0.2)'
        : rng() > 0.5
          ? 'rgba(140,20,8,0.22)'
          : 'rgba(220,64,26,0.2)'
      dot(ctx, x, y, 4 + rng() * 26, c)
    }
    // oregano / pepper flecks
    for (let i = 0; i < 260; i++) {
      ctx.save()
      ctx.translate(rng() * w, rng() * h)
      ctx.rotate(rng() * Math.PI)
      ctx.fillStyle = bianca ? 'rgba(80,70,40,0.55)' : 'rgba(52,64,22,0.7)'
      ctx.fillRect(0, 0, 1.5 + rng() * 3, 1 + rng() * 1.2)
      ctx.restore()
    }
  })

// Crushed tomato: pulp and seeds standing out of a wet, glossy sauce.
export const sauceNormal = (kind = 'tomato') =>
  normalMap(`sauce-${kind}`, 512, 512, (ctx, w, h, rng) => {
    grain(ctx, w, h, rng, 6000, 2, 0.25)
    for (let i = 0; i < 520; i++) bump(ctx, rng() * w, rng() * h, 3 + rng() * 12, rng() > 0.3 ? 1 : 0.15, 0.35 + rng() * 0.4)
    for (let i = 0; i < 160; i++) bump(ctx, rng() * w, rng() * h, 1.5 + rng() * 2, 1, 0.8, 1 + rng(), rng() * 3)
  }, { strength: kind === 'bianca' ? 1.6 : 2.6 })

export const sauceRough = (kind = 'tomato') =>
  roughMap(`sauce-${kind}`, 256, 256, 0.28, (ctx, w, h, rng) => {
    for (let i = 0; i < 140; i++) bump(ctx, rng() * w, rng() * h, 3 + rng() * 14, rng() > 0.5 ? 0.6 : 0.12, 0.5)
  })

// RGBA: soft-edged cheese blobs. Sweeping material.alphaTest from ~1 down to ~0.4
// makes the blobs grow into each other, which reads as cheese melting.
// Where the sheet's melted pools, browned spots and darker flecks are (canvas units for a w-wide
// map), so its colour, relief and shine all line up.
const sheetLayouts = new Map()
function sheetLayout(kind) {
  if (sheetLayouts.has(kind)) return sheetLayouts.get(kind)
  const w = 1024
  const rng = mulberry32(hash(`sheet-${kind}`))
  const golden = kind === 'golden'
  const pools = []
  for (let i = 0; i < (golden ? 150 : 120); i++) {
    const [x, y] = inDisc(rng, w, w * 0.44)
    const r = w * (0.035 + rng() * 0.06)
    const gold = golden && rng() > 0.6
    pools.push({ x, y, r, ry: r * (0.7 + rng() * 0.5), rot: rng() * 3, gold })
  }
  const browns = []
  for (let i = 0; i < (golden ? 260 : 190); i++) {
    const [x, y] = inDisc(rng, w, w * 0.45)
    browns.push({ x, y, r: 3 + rng() * 16, a: 0.25 + rng() * 0.4 })
  }
  const flecks = []
  for (let i = 0; i < 70; i++) {
    const [x, y] = inDisc(rng, w, w * 0.45)
    flecks.push({ x, y, r: 2 + rng() * 6, a: 0.35 + rng() * 0.3 })
  }
  const out = { pools, browns, flecks }
  sheetLayouts.set(kind, out)
  return out
}

export const cheeseSheetTexture = (kind = 'mozz') =>
  make(`sheet-${kind}`, 1024, 1024, (ctx, w, h, rng) => {
    ctx.clearRect(0, 0, w, h)
    const { pools, browns, flecks } = sheetLayout(kind)
    for (const p of pools) {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r)
      const base = p.gold ? '246,214,120' : '250,238,206'
      g.addColorStop(0, `rgba(${base},1)`)
      g.addColorStop(0.55, `rgba(${base},0.78)`)
      g.addColorStop(1, `rgba(${base},0)`)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(p.x, p.y, p.r, p.ry, p.rot, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-atop'
    // oil gathers in some of the pools
    for (const p of pools) {
      if (rng() > 0.6) dot(ctx, p.x + (rng() - 0.5) * p.r, p.y + (rng() - 0.5) * p.r, p.r * 0.45, `rgba(250,206,110,${0.12 + rng() * 0.14})`)
    }
    for (const b of browns) dot(ctx, b.x, b.y, b.r, `rgba(208,142,62,${b.a})`)
    for (const f of flecks) dot(ctx, f.x, f.y, f.r, `rgba(150,88,36,${f.a})`)
    // the fine stretch marks of pulled mozzarella
    for (let i = 0; i < 900; i++) {
      const [x, y] = inDisc(rng, w, w * 0.44)
      ctx.fillStyle = `rgba(255,252,240,${0.12 + rng() * 0.2})`
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(rng() * Math.PI)
      ctx.fillRect(0, 0, 4 + rng() * 9, 1)
      ctx.restore()
    }
    ctx.globalCompositeOperation = 'source-over'
  })

// melted pools stand up from the sauce, with bubbles and blisters where it browned
export const cheeseSheetNormal = (kind = 'mozz') =>
  normalMap(`sheet-${kind}`, 1024, 1024, (ctx, w, h, rng) => {
    const { pools, browns, flecks } = sheetLayout(kind)
    for (const p of pools) bump(ctx, p.x, p.y, p.r * 1.05, 1, 0.7, p.ry * 1.05, p.rot)
    for (const b of browns) {
      bump(ctx, b.x, b.y, b.r * 1.3, 0.4, 0.3) // the bubble's rim sinks round it
      bump(ctx, b.x, b.y, b.r * 0.8, 1, 0.85)
    }
    for (const f of flecks) bump(ctx, f.x, f.y, f.r, 0.85, 0.5)
    grain(ctx, w, h, rng, 6000, 2, 0.08)
  }, { strength: 2.2 })

// glossy, oily pools; matt, dry browned blisters
export const cheeseSheetRough = (kind = 'mozz') =>
  roughMap(`sheet-${kind}`, 512, 512, 0.5, (ctx, w, h, rng) => {
    const { pools, browns } = sheetLayout(kind)
    const k = w / 1024
    for (const p of pools) bump(ctx, p.x * k, p.y * k, p.r * 0.7 * k, 0.16, 0.65)
    for (const b of browns) bump(ctx, b.x * k, b.y * k, b.r * k, 0.75, 0.6)
  })

// where the white fat sits in the meat, shared by its colour, relief and shine
const fatLayouts = new Map()
function fatLayout(kind, w) {
  const key = `${kind}-${w}`
  if (fatLayouts.has(key)) return fatLayouts.get(key)
  const rng = mulberry32(hash(`fat-${kind}`))
  const out = Array.from({ length: kind === 'salami' ? 55 : 40 }, () => {
    const [x, y] = inDisc(rng, w, w * 0.42)
    return { x, y, a: 0.45 + rng() * 0.4, rx: (w / 256) * (2 + rng() * 6), ry: (w / 256) * (2 + rng() * 4), rot: rng() * 3 }
  })
  fatLayouts.set(key, out)
  return out
}

export const pepperoniTexture = (kind = 'pepperoni') =>
  make(`pep-${kind}`, 512, 512, (ctx, w, h, rng) => {
    const salami = kind === 'salami'
    const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w / 2)
    g.addColorStop(0, salami ? '#9a1d16' : '#b42b1d')
    g.addColorStop(0.72, salami ? '#7f1510' : '#9c2216')
    g.addColorStop(0.86, '#6a120c')
    g.addColorStop(1, '#3a0905')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    // the meat is not one colour: darker and lighter grain
    for (let i = 0; i < 260; i++) {
      const [x, y] = inDisc(rng, w, w * 0.44)
      dot(ctx, x, y, 4 + rng() * 14, rng() > 0.5 ? `rgba(70,10,6,${0.12 + rng() * 0.15})` : `rgba(210,70,40,${0.1 + rng() * 0.12})`)
    }
    for (const f of fatLayout(kind, w)) {
      ctx.fillStyle = `rgba(240,180,160,${f.a})`
      ctx.beginPath()
      ctx.ellipse(f.x, f.y, f.rx, f.ry, f.rot, 0, Math.PI * 2)
      ctx.fill()
    }
    if (salami) {
      for (let i = 0; i < 60; i++) {
        const [x, y] = inDisc(rng, w, w * 0.42)
        ctx.fillStyle = `rgba(230,80,30,${0.6 + rng() * 0.4})`
        ctx.fillRect(x, y, 4 + rng() * 6, 3 + rng() * 4)
      }
    }
    // the edge crisps and chars unevenly in the oven
    for (let i = 0; i < 140; i++) {
      const a = rng() * Math.PI * 2
      const r = w * (0.4 + rng() * 0.1)
      dot(ctx, w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 6 + rng() * 16, `rgba(28,6,3,${0.25 + rng() * 0.4})`)
    }
    for (let i = 0; i < 160; i++) {
      const [x, y] = inDisc(rng, w, w * 0.45)
      ctx.fillStyle = 'rgba(60,8,4,0.4)'
      ctx.fillRect(x, y, 3, 3)
    }
  })

// fat sinks as it renders out; the crisp edge stands up
export const pepperoniNormal = (kind = 'pepperoni') =>
  normalMap(`pep-${kind}`, 256, 256, (ctx, w, h, rng) => {
    const rim = ctx.createRadialGradient(w / 2, h / 2, w * 0.36, w / 2, h / 2, w * 0.5)
    rim.addColorStop(0, 'rgba(128,128,128,0)')
    rim.addColorStop(0.6, 'rgba(200,200,200,0.8)')
    rim.addColorStop(1, 'rgba(110,110,110,0.8)')
    ctx.fillStyle = rim
    ctx.fillRect(0, 0, w, h)
    for (const f of fatLayout(kind, w)) bump(ctx, f.x, f.y, f.rx * 1.2, 0.1, 0.8, f.ry * 1.2, f.rot)
    grain(ctx, w, h, rng, 5000, 1.5, 0.3)
  }, { strength: 2.6 })

// grease pools shine in the cup; the charred edge is dry
export const pepperoniRough = (kind = 'pepperoni') =>
  roughMap(`pep-${kind}`, 128, 128, 0.62, (ctx, w, h, rng) => {
    bump(ctx, w / 2, h / 2, w * 0.36, 0.14, 1)
    for (let i = 0; i < 20; i++) {
      const [x, y] = inDisc(rng, w, w * 0.3)
      bump(ctx, x, y, 3 + rng() * 6, 0.08, 0.7)
    }
  })

export const basilTexture = () =>
  make('basil', 256, 512, (ctx, w, h, rng) => {
    const g = ctx.createLinearGradient(0, 0, w, 0)
    g.addColorStop(0, '#1f5a1c')
    g.addColorStop(0.5, '#3f8a31')
    g.addColorStop(1, '#1f5a1c')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    // patchy: lighter and darker, and wilted dark at the edges and tip from the oven's heat
    for (let i = 0; i < 90; i++) {
      dot(ctx, rng() * w, rng() * h, 10 + rng() * 40, rng() > 0.5 ? `rgba(20,60,16,${0.15 + rng() * 0.2})` : `rgba(110,170,70,${0.08 + rng() * 0.12})`)
    }
    const tip = ctx.createLinearGradient(0, 0, 0, h)
    tip.addColorStop(0, 'rgba(18,40,12,0.45)')
    tip.addColorStop(0.25, 'rgba(18,40,12,0)')
    ctx.fillStyle = tip
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(170,220,140,0.45)'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(w / 2, h)
    ctx.quadraticCurveTo(w / 2 + 6, h / 2, w / 2, 0)
    ctx.stroke()
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(150,205,120,0.28)'
    for (let i = 1; i < 8; i++) {
      const y = h - (i / 8) * h * 0.95
      for (const s of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(w / 2, y)
        ctx.quadraticCurveTo(w / 2 + s * w * 0.25, y - 30, w / 2 + s * w * 0.45, y - 70)
        ctx.stroke()
      }
    }
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rng() * 0.06})`
      ctx.fillRect(rng() * w, rng() * h, 2, 2)
    }
  })

// sunken veins, the leaf puffed up between them
export const basilNormal = () =>
  normalMap('basil', 256, 512, (ctx, w, h, rng) => {
    for (let i = 0; i < 40; i++) bump(ctx, rng() * w, rng() * h, 14 + rng() * 26, 0.8, 0.5)
    ctx.strokeStyle = 'rgba(20,20,20,0.9)'
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(w / 2, h)
    ctx.quadraticCurveTo(w / 2 + 6, h / 2, w / 2, 0)
    ctx.stroke()
    ctx.lineWidth = 3.5
    ctx.strokeStyle = 'rgba(40,40,40,0.75)'
    for (let i = 1; i < 8; i++) {
      const y = h - (i / 8) * h * 0.95
      for (const s of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(w / 2, y)
        ctx.quadraticCurveTo(w / 2 + s * w * 0.25, y - 30, w / 2 + s * w * 0.45, y - 70)
        ctx.stroke()
      }
    }
    grain(ctx, w, h, rng, 3000, 1.5, 0.2)
  }, { strength: 3 })

// a little relief for the plain-coloured toppings (peppers, olives, onion, mushroom, chili...)
export const foodGrainNormal = () =>
  normalMap('grain', 256, 256, (ctx, w, h, rng) => {
    for (let i = 0; i < 300; i++) bump(ctx, rng() * w, rng() * h, 3 + rng() * 10, rng() > 0.5 ? 0.75 : 0.25, 0.5)
    grain(ctx, w, h, rng, 6000, 1.5, 0.25)
  }, { strength: 1.6, wrap: true })

export const tomatoSliceTexture = () =>
  make('tomatoSlice', 256, 256, (ctx, w, h, rng) => {
    const c = w / 2
    ctx.fillStyle = '#b81d10'
    ctx.beginPath()
    ctx.arc(c, c, c, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#da3b22'
    ctx.beginPath()
    ctx.arc(c, c, c * 0.9, 0, Math.PI * 2)
    ctx.fill()
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4
      const x = c + Math.cos(a) * c * 0.48
      const y = c + Math.sin(a) * c * 0.48
      dot(ctx, x, y, c * 0.3, 'rgba(250,140,100,0.95)', 'rgba(245,120,85,0.2)')
      for (let s = 0; s < 6; s++) {
        ctx.fillStyle = '#f4d68f'
        ctx.beginPath()
        ctx.ellipse(x + (rng() - 0.5) * 30, y + (rng() - 0.5) * 30, 4, 2.5, rng() * 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    dot(ctx, c, c, c * 0.18, 'rgba(240,110,80,1)', 'rgba(230,90,60,0)')
  })

export const gorgonzolaTexture = () =>
  make('gorgonzola', 256, 256, (ctx, w, h, rng) => {
    ctx.fillStyle = '#f4ecd4'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(70,105,92,0.75)'
    for (let i = 0; i < 26; i++) {
      ctx.lineWidth = 1 + rng() * 3
      ctx.beginPath()
      let x = rng() * w
      let y = rng() * h
      ctx.moveTo(x, y)
      for (let k = 0; k < 5; k++) {
        x += (rng() - 0.5) * 40
        y += (rng() - 0.5) * 40
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  })

export const tileTexture = () =>
  make(
    'tiles',
    512,
    512,
    (ctx, w, h, rng) => {
      ctx.fillStyle = '#eadfcc'
      ctx.fillRect(0, 0, w, h)
      const n = 16
      const s = w / n
      const reds = ['#b5231a', '#a81f17', '#c42a1f', '#9e1c15', '#bd2619']
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const g = ctx.createLinearGradient(x * s, y * s, x * s + s, y * s + s)
          const c = reds[Math.floor(rng() * reds.length)]
          g.addColorStop(0, c)
          g.addColorStop(0.5, c)
          g.addColorStop(1, '#7d150f')
          ctx.fillStyle = g
          ctx.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3)
          ctx.fillStyle = 'rgba(255,255,255,0.16)'
          ctx.fillRect(x * s + 3, y * s + 3, s * 0.45, 2)
        }
      }
    },
    { wrap: true },
  )

export const woodTexture = (tone = 'light') =>
  make(
    `wood-${tone}`,
    512,
    512,
    (ctx, w, h, rng) => {
      ctx.fillStyle = tone === 'light' ? '#d8ac78' : '#b9814c'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 140; i++) {
        const y0 = rng() * h
        ctx.strokeStyle = `rgba(${tone === 'light' ? '150,95,50' : '110,65,30'},${0.08 + rng() * 0.2})`
        ctx.lineWidth = 0.5 + rng() * 2.5
        ctx.beginPath()
        for (let x = 0; x <= w; x += 16) {
          const y = y0 + Math.sin(x * 0.012 + i) * 6 + Math.sin(x * 0.05 + i * 2) * 1.5
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
    },
    { wrap: true },
  )

export const kraftTexture = () =>
  make(
    'kraft',
    512,
    512,
    (ctx, w, h, rng) => {
      ctx.fillStyle = '#cfa271'
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 2600; i++) {
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(120,80,40,0.08)' : 'rgba(255,235,200,0.08)'
        ctx.lineWidth = 1
        const x = rng() * w
        const y = rng() * h
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + (rng() - 0.5) * 10, y + (rng() - 0.5) * 10)
        ctx.stroke()
      }
    },
    { wrap: true },
  )

// Lid print needs the web fonts loaded first, so callers wait for document.fonts.
export const boxPrintTexture = () =>
  make('boxPrint', 1024, 1024, (ctx, w, h, rng) => {
    ctx.fillStyle = '#cfa271'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(120,80,40,0.07)' : 'rgba(255,235,200,0.07)'
      ctx.fillRect(rng() * w, rng() * h, 2, 1)
    }
    ctx.strokeStyle = '#c8261b'
    ctx.lineWidth = 10
    ctx.strokeRect(60, 60, w - 120, h - 120)
    ctx.lineWidth = 3
    ctx.strokeRect(84, 84, w - 168, h - 168)
    ctx.fillStyle = '#c8261b'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '170px Yellowtail, cursive'
    ctx.fillText('Forno Felice', w / 2, h / 2 - 20)
    ctx.font = '800 34px Archivo, sans-serif'
    ctx.letterSpacing = '10px'
    ctx.fillText('WOOD-FIRED  ·  HANDMADE  ·  HOT', w / 2, h / 2 + 120)
    // checkered band
    const s = 28
    for (let i = 0; i < (w - 240) / s; i++) {
      for (let r = 0; r < 2; r++) {
        if ((i + r) % 2 === 0) ctx.fillRect(120 + i * s, h - 220 + r * s, s, s)
      }
    }
  })

export const labelTexture = () =>
  make('oilLabel', 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f6efdc'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#2f5d2a'
    ctx.fillRect(0, 18, w, 8)
    ctx.fillRect(0, h - 26, w, 8)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#c8261b'
    ctx.font = '72px Yellowtail, cursive'
    ctx.fillText('Olio', w / 4, h / 2 - 12)
    ctx.fillStyle = '#2f5d2a'
    ctx.font = '800 22px Archivo, sans-serif'
    ctx.fillText('EXTRA VERGINE', w / 4, h / 2 + 52)
  })

export const spriteTexture = () =>
  make('sprite', 64, 64, (ctx, w) => {
    dot(ctx, w / 2, w / 2, w / 2, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)')
  })

// 'soft': a wide blob. 'tight': a contact shadow, dark almost to the rim with a short falloff,
// for a large object whose shadow must stay inside its frame.
export const shadowTexture = (kind = 'soft') =>
  make(`shadow-${kind}`, 128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
    if (kind === 'tight') {
      g.addColorStop(0, 'rgba(40,20,10,0.5)')
      g.addColorStop(0.86, 'rgba(40,20,10,0.42)')
      g.addColorStop(0.93, 'rgba(40,20,10,0.16)')
    } else {
      g.addColorStop(0, 'rgba(40,20,10,0.55)')
      g.addColorStop(0.55, 'rgba(40,20,10,0.25)')
    }
    g.addColorStop(1, 'rgba(40,20,10,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, w)
  })

export const graterTexture = () =>
  make(
    'grater',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e2e5e8'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#2b2f33'
      for (let y = 10; y < h; y += 22) {
        for (let x = (y / 22) % 2 ? 10 : 21; x < w; x += 22) {
          ctx.beginPath()
          ctx.ellipse(x, y, 5, 3, 0, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    },
    { wrap: true },
  )

// ---- the wood-fired oven (bake moment) ----

// Tileable fbm noise (grey), for breaking up flame puffs, smoke and glowing coals.
export const fireNoiseTexture = () =>
  make(
    'fireNoise',
    128,
    128,
    (ctx, w, h, rng) => {
      const img = ctx.createImageData(w, h)
      const octaves = [4, 8, 16, 32].map((n) => ({ n, g: Array.from({ length: n * n }, rng) }))
      const at = ({ n, g }, x, y) => {
        const fx = (x / w) * n
        const fy = (y / h) * n
        const ix = Math.floor(fx)
        const iy = Math.floor(fy)
        const ux = fx - ix
        const uy = fy - iy
        const sx = ux * ux * (3 - 2 * ux)
        const sy = uy * uy * (3 - 2 * uy)
        const v = (i, j) => g[((iy + j) % n) * n + ((ix + i) % n)]
        return (v(0, 0) * (1 - sx) + v(1, 0) * sx) * (1 - sy) + (v(0, 1) * (1 - sx) + v(1, 1) * sx) * sy
      }
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let v = 0
          let a = 0.5
          for (const o of octaves) {
            v += a * at(o, x, y)
            a *= 0.5
          }
          const c = Math.round(Math.min(1, v / 0.94) * 255)
          const i = (y * w + x) * 4
          img.data[i] = img.data[i + 1] = img.data[i + 2] = c
          img.data[i + 3] = 255
        }
      }
      ctx.putImageData(img, 0, 0)
    },
    { srgb: false, wrap: true },
  )

// Firebrick courses for the dome: 8 bricks a row, 10 rows, every other row offset by half.
// The top of the map is the top of the dome, black with soot.
const BRICK_W = 1024
const BRICK_H = 512
let brickRects
function brickLayout() {
  if (brickRects) return brickRects
  const rng = mulberry32(hash('bricks'))
  const rows = 10
  const cols = 8
  const bh = BRICK_H / rows
  const bw = BRICK_W / cols
  brickRects = []
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw * 0.5
    for (let c = -1; c < cols; c++) {
      brickRects.push({ x: c * bw + off, y: r * bh, w: bw, h: bh, tone: rng(), wear: rng() })
    }
  }
  return brickRects
}
const MORTAR = 7

export const brickTexture = () =>
  make(
    'bricks',
    BRICK_W,
    BRICK_H,
    (ctx, w, h, rng) => {
      ctx.fillStyle = '#3a2a22'
      ctx.fillRect(0, 0, w, h)
      const tones = ['#7a3b22', '#8b4a2b', '#6b3420', '#93553a', '#5e2e1d']
      for (const b of brickLayout()) {
        ctx.fillStyle = tones[Math.floor(b.tone * tones.length)]
        ctx.fillRect(b.x + MORTAR / 2, b.y + MORTAR / 2, b.w - MORTAR, b.h - MORTAR)
        // each brick is mottled, burnt darker at one end
        const g = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0)
        g.addColorStop(0, `rgba(20,10,6,${b.wear * 0.45})`)
        g.addColorStop(1, 'rgba(20,10,6,0)')
        ctx.fillStyle = g
        ctx.fillRect(b.x + MORTAR / 2, b.y + MORTAR / 2, b.w - MORTAR, b.h - MORTAR)
      }
      for (let i = 0; i < 900; i++) {
        dot(ctx, rng() * w, rng() * h, 2 + rng() * 9, rng() > 0.5 ? `rgba(25,12,8,${0.15 + rng() * 0.25})` : `rgba(190,120,80,${0.06 + rng() * 0.1})`)
      }
      // soot: heavy at the crown, in streaks lower down
      const s = ctx.createLinearGradient(0, 0, 0, h)
      s.addColorStop(0, 'rgba(8,5,4,0.92)')
      s.addColorStop(0.45, 'rgba(8,5,4,0.55)')
      s.addColorStop(1, 'rgba(8,5,4,0.15)')
      ctx.fillStyle = s
      ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 60; i++) {
        const x = rng() * w
        const g = ctx.createLinearGradient(0, 0, 0, h * (0.4 + rng() * 0.5))
        g.addColorStop(0, `rgba(8,5,4,${0.3 + rng() * 0.3})`)
        g.addColorStop(1, 'rgba(8,5,4,0)')
        ctx.fillStyle = g
        ctx.fillRect(x, 0, 10 + rng() * 40, h)
      }
    },
    { wrap: true },
  )

export const brickNormal = () =>
  normalMap(
    'bricks',
    BRICK_W / 2,
    BRICK_H / 2,
    (ctx, w, h, rng) => {
      ctx.fillStyle = 'rgb(40,40,40)'
      ctx.fillRect(0, 0, w, h)
      for (const b of brickLayout()) {
        const m = MORTAR / 4
        ctx.fillStyle = 'rgb(175,175,175)'
        ctx.fillRect(b.x / 2 + m, b.y / 2 + m, b.w / 2 - 2 * m, b.h / 2 - 2 * m)
      }
      for (let i = 0; i < 500; i++) bump(ctx, rng() * w, rng() * h, 2 + rng() * 6, rng() > 0.5 ? 0.8 : 0.3, 0.4)
    },
    { strength: 1.6, wrap: true },
  )

// The oven floor: big biscotto tiles, sooty and dusted with flour and ash, scorched near the fire.
export const ovenFloorTexture = () =>
  make('ovenFloor', 1024, 1024, (ctx, w, h, rng) => {
    ctx.fillStyle = '#3d3028'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 700; i++) {
      dot(ctx, rng() * w, rng() * h, 6 + rng() * 40, rng() > 0.5 ? `rgba(20,12,8,${0.1 + rng() * 0.2})` : `rgba(140,110,90,${0.05 + rng() * 0.08})`)
    }
    // tile seams, faint under the soot
    ctx.strokeStyle = 'rgba(18,10,6,0.2)'
    ctx.lineWidth = 2
    const n = 3.2
    for (let i = -1; i <= n + 1; i++) {
      const p = (i / n) * w + 40
      ctx.beginPath()
      ctx.moveTo(p, 0)
      ctx.lineTo(p + (rng() - 0.5) * 8, h)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, p)
      ctx.lineTo(w, p + (rng() - 0.5) * 8)
      ctx.stroke()
    }
    // flour and pale ash, swept about
    for (let i = 0; i < 260; i++) {
      ctx.save()
      ctx.translate(rng() * w, rng() * h)
      ctx.rotate(rng() * Math.PI)
      ctx.scale(1, 0.3 + rng() * 0.5)
      dot(ctx, 0, 0, 8 + rng() * 34, `rgba(225,215,200,${0.04 + rng() * 0.1})`)
      ctx.restore()
    }
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = `rgba(235,225,210,${rng() * 0.3})`
      ctx.fillRect(rng() * w, rng() * h, 1.5, 1.5)
    }
  })

// Charred logs: black charcoal broken into blocks by cracks, with grey ash; the glow map lights
// the cracks (and the burning underside more than the top).
let logCracks
function logCrackLayout() {
  if (logCracks) return logCracks
  const rng = mulberry32(hash('logCracks'))
  logCracks = []
  // along the grain
  for (let i = 0; i < 26; i++) {
    const x = rng() * 256
    const pts = [[x, 0]]
    for (let y = 0; y < 512; y += 24) pts.push([x + (rng() - 0.5) * 10, y + 24])
    logCracks.push({ pts, w: 1.5 + rng() * 2.5, hot: rng() })
  }
  // across, between the long ones: the alligator pattern of burnt wood
  for (let i = 0; i < 160; i++) {
    const x = rng() * 256
    const y = rng() * 512
    const a = (rng() - 0.5) * 1.2
    const l = 5 + rng() * 12
    const mx = x + Math.cos(a) * l * 0.5 + (rng() - 0.5) * 4
    const my = y + Math.sin(a) * l * 0.5 + (rng() - 0.5) * 4
    logCracks.push({ pts: [[x, y], [mx, my], [x + Math.cos(a) * l, y + Math.sin(a) * l]], w: 1 + rng() * 1.5, hot: rng() })
  }
  return logCracks
}
function drawCracks(ctx, style) {
  for (const c of logCrackLayout()) {
    const s = style(c)
    if (!s) continue
    ctx.strokeStyle = s
    ctx.lineWidth = c.w
    ctx.beginPath()
    c.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
  }
}

export const logTexture = () =>
  make('log', 256, 512, (ctx, w, h, rng) => {
    ctx.fillStyle = '#1d1511'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 260; i++) {
      dot(ctx, rng() * w, rng() * h, 4 + rng() * 18, rng() > 0.6 ? `rgba(150,140,130,${0.08 + rng() * 0.18})` : `rgba(60,42,30,${0.2 + rng() * 0.3})`)
    }
    drawCracks(ctx, () => 'rgba(5,3,2,0.9)')
  })

// split, blocky charcoal: the cracks sink in
export const logNormal = () =>
  normalMap('log', 256, 512, (ctx, w, h, rng) => {
    grain(ctx, w, h, rng, 4000, 2, 0.3)
    drawCracks(ctx, () => 'rgba(0,0,0,0.9)')
  }, { strength: 2.5 })

export const logGlowTexture = () =>
  make('logGlow', 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, w, h)
    // only some cracks glow, softly, as if lit from deep inside
    ctx.filter = 'blur(2.5px)'
    drawCracks(ctx, (c) => (c.hot > 0.5 ? `rgba(255,${110 + Math.round(c.hot * 80)},40,${(c.hot - 0.4) * 1.4})` : null))
    ctx.filter = 'none'
    // round the log (u), laid on its side: 0.25 is its top, 0.75 its underside on the coals.
    // The cracks glow most underneath and least on top.
    const g = ctx.createLinearGradient(0, 0, w, 0)
    g.addColorStop(0, 'rgba(0,0,0,0.35)')
    g.addColorStop(0.25, 'rgba(0,0,0,0.9)')
    g.addColorStop(0.5, 'rgba(0,0,0,0.45)')
    g.addColorStop(0.75, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.35)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  })

// Paints every texture during the loading screen, one per task so the loader keeps counting,
// so no section has to stop and paint the first time it scrolls into view.
export async function warmTextures(onProgress) {
  const kinds = (list, ...fns) => list.flatMap((k) => fns.map((fn) => () => fn(k)))
  const jobs = [
    crustRawTexture, crustBakedTexture, crustNormal, crustRough, doughSkinTexture, crumbTexture, foodGrainNormal,
    ...kinds(['tomato', 'bianca'], sauceTexture, sauceNormal, sauceRough),
    ...kinds(['mozz', 'golden'], cheeseSheetTexture, cheeseSheetNormal, cheeseSheetRough),
    ...kinds(['pepperoni', 'salami'], pepperoniTexture, pepperoniNormal, pepperoniRough),
    basilTexture, basilNormal, tomatoSliceTexture, gorgonzolaTexture,
    fireNoiseTexture, brickTexture, brickNormal, ovenFloorTexture, logTexture, logNormal, logGlowTexture,
    ...kinds(['light'], woodTexture), ...kinds(['soft', 'tight'], shadowTexture),
    tileTexture, kraftTexture, boxPrintTexture, labelTexture, spriteTexture, graterTexture,
  ]
  for (let i = 0; i < jobs.length; i++) {
    jobs[i]()
    onProgress((i + 1) / jobs.length)
    await new Promise((r) => setTimeout(r, 0))
  }
}
