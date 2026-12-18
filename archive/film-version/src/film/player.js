// Draws the film frame that matches the scroll position onto a canvas.
//
// Frames arrive as small compressed WebP blobs: first the opening shot, then every 16th frame
// across the film, then every 8th, 4th, 2nd and the rest, so any scroll position soon has a
// nearby frame. Only a handful are decoded at once (an LRU of ImageBitmaps), which keeps
// memory low on phones. Until a frame arrives, its nearest loaded neighbour is shown.

const pad = (n) => String(n).padStart(4, '0')
const CONCURRENCY = 6
const CACHE = 24
const AHEAD = 4

export class FramePlayer {
  constructor(canvas, { base, total, version, first, onTone, onProgress }) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })
    this.base = base
    this.total = total
    this.version = version
    this.first = Math.min(first, total)
    this.onTone = onTone
    this.onProgress = onProgress
    this.blobs = new Array(total)
    this.tones = new Array(total)
    this.cache = new Map()
    this.decoding = new Map()
    this.firstLoaded = 0
    this.target = 0
    this.dir = 1
    this.shown = -1
    this.tone = null
    this.raf = 0
    this.dead = false
    this.queue = this.loadOrder()
    const probe = document.createElement('canvas')
    probe.width = probe.height = 1
    this.probe = probe.getContext('2d', { willReadFrequently: true })
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
  }

  loadOrder() {
    const seen = new Uint8Array(this.total)
    const out = []
    const push = (i) => {
      if (!seen[i]) {
        seen[i] = 1
        out.push(i)
      }
    }
    for (let i = 0; i < this.first; i++) push(i)
    for (const step of [16, 8, 4, 2, 1]) for (let i = 0; i < this.total; i += step) push(i)
    return out
  }

  start() {
    for (let k = 0; k < CONCURRENCY; k++) this.pump()
  }

  async pump() {
    while (!this.dead && this.queue.length) {
      const i = this.queue.shift()
      try {
        const res = await fetch(`${this.base}${pad(i + 1)}.webp?v=${this.version}`)
        if (!res.ok) throw new Error(String(res.status))
        this.blobs[i] = await res.blob()
      } catch {
        continue
      }
      if (this.dead) return
      if (i < this.first) this.onProgress?.(++this.firstLoaded / this.first)
      if (Math.abs(i - this.target) <= 24) this.request()
    }
  }

  seek(frame) {
    const i = Math.max(0, Math.min(this.total - 1, Math.round(frame)))
    if (i === this.target) return
    this.dir = i > this.target ? 1 : -1
    this.target = i
    this.request()
  }

  request() {
    if (!this.raf && !this.dead) this.raf = requestAnimationFrame(() => this.update())
  }

  nearest(i) {
    for (let d = 0; d < this.total; d++) {
      if (this.blobs[i - d]) return i - d
      if (this.blobs[i + d]) return i + d
    }
    return -1
  }

  update() {
    this.raf = 0
    const i = this.nearest(this.target)
    if (i < 0) return
    const bmp = this.cache.get(i)
    if (bmp) {
      this.cache.delete(i)
      this.cache.set(i, bmp)
      if (i !== this.shown) this.draw(i, bmp)
    } else {
      this.decode(i).then(() => this.request())
    }
    for (let k = 1; k <= AHEAD; k++) {
      const j = this.target + k * this.dir
      if (this.blobs[j] && !this.cache.has(j)) this.decode(j)
    }
  }

  decode(i) {
    if (this.decoding.has(i)) return this.decoding.get(i)
    const p = createImageBitmap(this.blobs[i])
      .then((bmp) => {
        this.decoding.delete(i)
        if (this.dead) return bmp.close()
        if (this.tones[i] == null) this.tones[i] = this.sample(bmp)
        this.cache.set(i, bmp)
        for (const [k, old] of this.cache) {
          if (this.cache.size <= CACHE) break
          if (k === this.shown) continue
          old.close()
          this.cache.delete(k)
        }
      })
      .catch(() => {
        // an undecodable frame is dropped so its neighbours are used instead
        this.decoding.delete(i)
        this.blobs[i] = undefined
      })
    this.decoding.set(i, p)
    return p
  }

  // average colour of the top-left corner, where the headline sits
  sample(bmp) {
    this.probe.drawImage(bmp, 0, 0, bmp.width * 0.3, bmp.height * 0.25, 0, 0, 1, 1)
    const [r, g, b] = this.probe.getImageData(0, 0, 1, 1).data
    return { css: `rgb(${r}, ${g}, ${b})`, dark: 0.2126 * r + 0.7152 * g + 0.0722 * b < 110 }
  }

  draw(i, bmp) {
    const { width: W, height: H } = this.canvas
    if (!W || !H) return
    const s = Math.max(W / bmp.width, H / bmp.height)
    const w = bmp.width * s
    const h = bmp.height * s
    this.ctx.imageSmoothingQuality = 'high'
    this.ctx.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h)
    this.shown = i
    const tone = this.tones[i]
    if (tone && tone.css !== this.tone?.css) {
      this.tone = tone
      this.onTone?.(tone)
    }
  }

  resize() {
    const r = this.canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.round(r.width * dpr)
    this.canvas.height = Math.round(r.height * dpr)
    const bmp = this.cache.get(this.shown)
    if (bmp) this.draw(this.shown, bmp)
    else this.request()
  }

  destroy() {
    this.dead = true
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    this.cache.forEach((bmp) => bmp.close())
    this.cache.clear()
  }
}
