// Auto-fit tone parameters to the painted references.
//   node scripts/fit.mjs [start.json] [--views ref1,ref2,ref4] [--passes 4]
// Renders each reference view in real Chrome, measures the grass's hue/value histogram in the
// page (same bins and mask as match.py), and runs coordinate descent on the parameters below to
// minimise the mean histogram distance. Writes the best set to presets/fit.json.
// Run `python3 scripts/match.py --export` first if the references or their crop boxes change.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { launch } from './chrome.mjs'
import { merged } from '../src/params.js'

const args = process.argv.slice(2)
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
const startFile = args.find((a) => a.endsWith('.json'))
const VIEWS = opt('--views', 'ref1,ref2,ref4').split(',')
const PASSES = Number(opt('--passes', 4))
const REF = JSON.parse(readFileSync(new URL('./refstats.json', import.meta.url)))

// [path, min, max, initial step]. Per-blade jitter and dark grass clusters are left out on purpose: calm
// shading and shadow-only darks are art direction, not something to fit.
const KNOBS = [
  ['paint.largeLo', 0.1, 0.8, 0.06],
  ['paint.largeHi', 0.2, 0.95, 0.06],
  ['paint.medAmt', 0, 0.4, 0.05],
  ['paint.streakAmt', 0, 0.18, 0.04],
  // the two lights at midday (red, green, blue), and what the leaves make of the sun
  ['light.sun.0', 4, 12, 0.6],
  ['light.sun.1', 3, 9, 0.4],
  ['light.sun.2', 1.5, 6, 0.3],
  ['light.sky.0', 0.05, 0.4, 0.03],
  ['light.sky.1', 0.2, 0.8, 0.05],
  ['light.sky.2', 0.3, 1.2, 0.08],
  ['light.wrap', 0, 0.8, 0.08],
  ['light.skim', 0, 1, 0.1],
  ['light.pass', 0, 2, 0.2],
  ['light.through', 0, 1.5, 0.15],
  ['light.nearShade', 0, 0.3, 0.04],
  // whole-palette adjustments, applied to the starting palette in HSV
  ['pal.hue', -25, 25, 5],
  ['pal.split', -30, 30, 6], // darks rotate cooler, lights warmer
  ['pal.sat', 0.6, 1.5, 0.1],
  ['pal.val', 0.75, 1.25, 0.05],
  ['pal.contrast', 0.6, 1.5, 0.1],
]

function hsv(hex) {
  const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn
  let h = d === 0 ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [((h * 60) + 360) % 360, mx ? d / mx : 0, mx]
}
function hex([h, s, v]) {
  h = ((h % 360) + 360) % 360; s = Math.min(1, Math.max(0, s)); v = Math.min(1, Math.max(0, v))
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return '#' + [r, g, b].map((u) => Math.round((u + m) * 255).toString(16).padStart(2, '0')).join('')
}
function withPalette(params, base) {
  const q = params.pal, n = base.length
  const vs = base.map((c) => hsv(c)[2]), vm = vs.reduce((a, b) => a + b) / n
  const out = JSON.parse(JSON.stringify(params))
  out.palette = base.map((c, i) => {
    const [h, s, v] = hsv(c), t = i / (n - 1)
    return hex([h + q.hue + (0.5 - t) * q.split, s * q.sat, (vm + (v - vm) * q.contrast) * q.val])
  })
  delete out.pal
  return out
}

const get = (o, p) => p.split('.').reduce((a, k) => a[k], o)
const set = (o, p, v) => { const ks = p.split('.'); ks.slice(0, -1).reduce((a, k) => a[k], o)[ks.at(-1)] = v }

const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })

let P = await page.evaluate(() => JSON.parse(JSON.stringify(window.__paint.P)))
if (startFile) P = merged(JSON.parse(readFileSync(startFile, 'utf8')))

let BASE
async function score(params) {
  params = withPalette(params, BASE)
  const res = await page.evaluate((params, views, boxes) => {
    const g = window.__paint
    g.apply(params)
    g.state.paused = true
    const out = {}
    for (const v of views) {
      g.setView(v)
      g.setCamera('low')
      g.frameAt(12)
      out[v] = g.measure(boxes[v])
    }
    return out
  }, params, VIEWS, Object.fromEntries(VIEWS.map((v) => [v, REF[v].box])))
  let total = 0
  const per = {}
  for (const v of VIEWS) {
    const a = REF[v].hist, b = res[v].hist
    let d = 0, ds = 0
    for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i])
    for (let i = 0; i < 16; i++) ds += Math.abs(REF[v].sat[i] - res[v].sat[i])
    per[v] = 0.35 * d + 0.15 * ds
    total += per[v]
  }
  return { mean: total / VIEWS.length, per }
}

BASE = P.palette.slice()
P.pal = { hue: 0, split: 0, sat: 1, val: 1, contrast: 1 }
let best = await score(P)
const fmt = (s) => `${s.mean.toFixed(4)}  (${Object.entries(s.per).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(' ')})`
console.log('start', fmt(best))
const steps = Object.fromEntries(KNOBS.map(([p, , , st]) => [p, st]))
for (let pass = 0; pass < PASSES; pass++) {
  let improved = false
  for (const [p, lo, hi] of KNOBS) {
    for (const dir of [1, -1]) {
      const cur = get(P, p)
      const nv = Math.min(hi, Math.max(lo, +(cur + dir * steps[p]).toFixed(4)))
      if (nv === cur) continue
      const trial = JSON.parse(JSON.stringify(P))
      set(trial, p, nv)
      const s = await score(trial)
      if (s.mean < best.mean - 1e-4) {
        P = trial
        best = s
        improved = true
        console.log(`  ${p} ${cur} → ${nv}   ${fmt(s)}`)
        break
      }
    }
  }
  for (const k in steps) steps[k] *= improved ? 0.75 : 0.5
  console.log(`pass ${pass + 1}`, fmt(best))
}
mkdirSync(new URL('../presets/', import.meta.url), { recursive: true })
writeFileSync(new URL('../presets/fit.json', import.meta.url), JSON.stringify(withPalette(P, BASE), null, 2))
console.log('wrote presets/fit.json')
await browser.close()
