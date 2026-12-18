// Cuts the film clips into scroll frames and converts the menu stills.
//   film/shots.json + film/clips/*.mp4  ->  public/film/{d,m}/0001.webp … + src/film/manifest.json
//   film/menu/<id>.(png|jpg|webp)       ->  public/menu/<id>.webp
// Needs ffmpeg on PATH. Run with: npm run film
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'film/shots.json'), 'utf8'))
const outDir = path.join(root, 'public/film')
const MENU_SIZE = 800

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
  if (r.error?.code === 'ENOENT') throw new Error('ffmpeg was not found on PATH. Install it, then run npm run film again.')
  if (r.status !== 0) throw new Error(`ffmpeg failed: ffmpeg ${args.join(' ')}`)
}

const countFrames = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).length
const dirSize = (dir) => fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0)
const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`

// 1. frames
for (const set of Object.keys(cfg.sets)) {
  fs.rmSync(path.join(outDir, set), { recursive: true, force: true })
  fs.mkdirSync(path.join(outDir, set), { recursive: true })
}

const shots = []
let total = 0
for (const shot of cfg.shots) {
  const clip = path.join(root, 'film/clips', shot.clip)
  if (!fs.existsSync(clip)) throw new Error(`Missing clip for shot ${shot.id}: film/clips/${shot.clip}`)
  const trim = [...(shot.in != null ? ['-ss', String(shot.in)] : []), ...(shot.out != null ? ['-to', String(shot.out)] : [])]
  let count = null
  for (const [set, { width: w, height: h }] of Object.entries(cfg.sets)) {
    const dir = path.join(outDir, set)
    const before = countFrames(dir)
    // phones crop a tall window out of the wide frame; phoneX (0..1) slides it left or right
    const x = set === 'd' ? '(iw-ow)/2' : `(iw-ow)*${shot.phoneX ?? 0.5}`
    ffmpeg([
      ...trim, '-i', clip,
      '-vf', `fps=${cfg.fps},scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}:${x}:(ih-oh)/2`,
      '-c:v', 'libwebp', '-quality', String(cfg.quality), '-start_number', String(total + 1),
      path.join(dir, '%04d.webp'),
    ])
    const made = countFrames(dir) - before
    if (count != null && made !== count) throw new Error(`Shot ${shot.id}: ${made} phone frames but ${count} desktop frames`)
    count = made
  }
  shots.push({ id: shot.id, start: total, count })
  total += count
  console.log(`${shot.id.padEnd(16)} ${String(count).padStart(4)} frames`)
}

const manifest = {
  version: Date.now(),
  fps: cfg.fps,
  total,
  sets: Object.fromEntries(Object.entries(cfg.sets).map(([k, v]) => [k, { w: v.width, h: v.height }])),
  shots,
}
// the site imports the manifest, so captions and scroll length follow the footage
fs.writeFileSync(path.join(root, 'src/film/manifest.json'), JSON.stringify(manifest, null, 2) + '\n')

// 2. menu stills
const menuIn = path.join(root, 'film/menu')
const menuOut = path.join(root, 'public/menu')
fs.mkdirSync(menuOut, { recursive: true })
for (const f of fs.existsSync(menuIn) ? fs.readdirSync(menuIn) : []) {
  if (!/\.(png|jpe?g|webp)$/i.test(f)) continue
  ffmpeg([
    '-i', path.join(menuIn, f),
    '-vf', `scale=${MENU_SIZE}:${MENU_SIZE}:force_original_aspect_ratio=increase:flags=lanczos,crop=${MENU_SIZE}:${MENU_SIZE}`,
    '-c:v', 'libwebp', '-quality', '80', path.join(menuOut, f.replace(/\.\w+$/, '.webp')),
  ])
}

console.log(`\n${total} frames · desktop ${mb(dirSize(path.join(outDir, 'd')))} · phone ${mb(dirSize(path.join(outDir, 'm')))}`)
