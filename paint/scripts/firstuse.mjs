// The first edits after a cold load, in the page's own frame loop (requestAnimationFrame), as a player
// meets them: a mow, a clover sowing, a hand stroke, a long move (the edit window's shift), dusk on the
// Meadow, the switch to the Snowfield and a mown path there, a few seconds apart, each made between two
// frames as input is. For each: how long its own call held the page (a program compiled or first queried
// in it), the programs it added, the worst frame until the next edit, and the WebGL calls over 30 ms
// meanwhile, with the page's function that made them.
// Frames drawn outside the loop mislead either way. Drawn back to back they queue seconds of GPU work,
// which the next call that has to wait on the GPU counts (WebGL's finish() doesn't wait: Chrome makes it
// a flush). With the GPU left idle before each edit, a first query costs nothing, where in the loop it
// waits for the frames in flight.
//   node scripts/firstuse.mjs   (WAIT: seconds after load before the first edit, 20 by default, when
//   the background compile is done; CONTROL=1: renderer.compileAsync does nothing, so no background
//   compile)
import { launch } from './chrome.mjs'

const WAIT = Number(process.env.WAIT || 20), CONTROL = !!process.env.CONTROL
// [s after the start, name, the edit]; the frames are timed from the start (WAIT s after load less the
// first edit's time) to END s
const EDITS = [
  [2, 'first mow', (g) => { const fx = g.G.cur.x, fz = g.G.cur.z; g.mow([[fx - 1, fz], [fx + 1, fz]]) }],
  [4, 'first sowing', (g) => { const fx = g.G.cur.x, fz = g.G.cur.z; g.sow('clover', [[fx + 2, fz + 1], [fx + 3, fz + 1]]) }],
  [8, 'first hand stroke', (g) => { const fx = g.G.cur.x, fz = g.G.cur.z; g.fields.paintAt(fx - 2, fz + 1, 0.6, 0.012) }],
  [11, 'first shift', (g) => { const fx = g.G.cur.x, fz = g.G.cur.z; g.fields.follow(fx + 30, fz) }],
  [14, 'dusk', (g) => g.hour(21)],
  [17, 'to the Snowfield', (g) => { g.hour(12); g.setMap('snow') }],
  [21, 'first mow in snow', (g) => { const fx = g.G.cur.x, fz = g.G.cur.z; g.mow([[fx - 1, fz], [fx + 1, fz]]) }],
]
const END = 26

const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080 } })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 300)))
await page.evaluateOnNewDocument((CONTROL) => {
  // the page's own function that made a call: the first frame of the stack in src/ (three.js's own
  // frames can run deeper than the default 10 a stack keeps)
  const where = () => {
    const keep = Error.stackTraceLimit
    Error.stackTraceLimit = 40
    const stack = new Error().stack
    Error.stackTraceLimit = keep
    for (const l of stack.split('\n').slice(3)) {
      const m = /at (?:(\S+) \()?https?:\/\/[^/]+\/src\/([\w.]+)(?:\?[^:]*)?:(\d+)/.exec(l)
      if (m) return `${m[1] || '?'} ${m[2]}:${m[3]}`
    }
    return 'outside src'
  }
  const P = WebGL2RenderingContext.prototype
  window.__gl = []
  for (const k of Object.getOwnPropertyNames(P)) {
    const d = Object.getOwnPropertyDescriptor(P, k)
    if (typeof d.value !== 'function' || k === 'constructor') continue
    const f = d.value
    P[k] = function (...a) {
      const t = performance.now(); const r = f.apply(this, a); const dt = performance.now() - t
      if (dt > 30) window.__gl.push({ k, dt: Math.round(dt), t, from: where() })
      return r
    }
  }
  if (CONTROL) {
    let v
    Object.defineProperty(window, '__paint', { configurable: true, get: () => v, set: (x) => { v = x; x.renderer.compileAsync = () => Promise.resolve() } })
  }
}, CONTROL)
const t0 = Date.now()
await page.goto('http://localhost:5190/?clean', { waitUntil: 'load', timeout: 180000 })
const loaded = Date.now() - t0
await new Promise((r) => setTimeout(r, Math.max(0, WAIT - EDITS[0][0]) * 1000))
const r = await page.evaluate((edits, END) => new Promise((res) => {
  const g = window.__paint, T0 = performance.now(), frames = [], done = []
  window.__gl = []
  for (const [at, name, src] of edits) setTimeout(() => {
    const fn = (0, eval)(src), p0 = g.renderer.info.programs.length, t = performance.now()
    fn(g)
    done.push({ name, at: t - T0, ms: performance.now() - t, programs: `${p0} -> ${g.renderer.info.programs.length}` })
  }, at * 1000)
  let last = T0
  const tick = (t) => {
    frames.push([last - T0, t - last]) // [start, length] of each frame, ms
    last = t
    if (t - T0 < END * 1000) requestAnimationFrame(tick)
    else res({ frames, done, slow: window.__gl.map((c) => ({ ...c, t: c.t - T0 })) })
  }
  requestAnimationFrame(tick)
}), EDITS.map(([at, name, fn]) => [at, name, fn.toString()]), END)

const len = r.frames.map((f) => f[1]).sort((a, b) => a - b)
console.log(`${CONTROL ? 'no background compile' : 'background compile'}: load after ${loaded} ms, first edit ${WAIT} s later; ${r.frames.length} frames in ${END} s, median ${Math.round(len[len.length >> 1])} ms`)
const calls = (a, b) => {
  const by = new Map()
  for (const c of r.slow.filter((c) => c.t >= a && c.t < b)) by.set(c.from, [...(by.get(c.from) || []), `${c.k} ${c.dt}`])
  return [...by].map(([from, l]) => `${l.join(', ')} (${from})`).join('; ')
}
const worst = (a, b) => r.frames.filter((f) => f[0] + f[1] > a && f[0] < b).reduce((m, f) => Math.max(m, f[1]), 0)
const first = r.done[0].at, before = calls(0, first)
console.log(`  ${'before the edits'.padEnd(20)} worst frame ${String(Math.round(worst(0, first))).padStart(4)} ms${before ? '   calls over 30 ms: ' + before : ''}`)
r.done.forEach((e, i) => {
  const end = i + 1 < r.done.length ? r.done[i + 1].at : END * 1000, c = calls(e.at, end)
  console.log(`  ${e.name.padEnd(20)} its call ${String(Math.round(e.ms)).padStart(4)} ms   programs ${e.programs}   worst frame until the next edit ${String(Math.round(worst(e.at, end))).padStart(4)} ms${c ? '   calls over 30 ms: ' + c : ''}`)
})
const long = r.frames.filter((f) => f[1] > 400)
console.log(`  frames over 400 ms: ${long.length ? long.map((f) => `${Math.round(f[1])} ms at ${(f[0] / 1000).toFixed(1)} s`).join(', ') : 'none'}`)
await browser.close()
