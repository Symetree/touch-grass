// Cold compile time of every shader program the page links, slowest first: each timed alone in a
// fresh Chrome (an empty shader cache, after a warm-up compile), as a first visit pays it. Visits the
// Meadow, the night, clover, the Snowfield with a mown path and the Dunes, to meet the later programs.
//   node scripts/compiles.mjs [only list programs over this many ms]
import { launch } from './chrome.mjs'

const MIN = Number(process.argv[2] || 0)
const ARGS = ['--enable-gpu', '--ignore-gpu-blocklist']
const BUILTIN = new Set(['viewMatrix', 'cameraPosition', 'isOrthographic', 'modelMatrix', 'modelViewMatrix', 'projectionMatrix', 'normalMatrix', 'toneMappingExposure', 'logDepthBufFC'])

// every program, as three.js hands it to WebGL
let browser = await launch({ args: ARGS, defaultViewport: { width: 960, height: 540 } })
let page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
await page.evaluateOnNewDocument(() => {
  const P = WebGL2RenderingContext.prototype
  const src = new WeakMap(), type = new WeakMap(), progs = new Map()
  const cs = P.createShader, ss = P.shaderSource, at = P.attachShader
  window.__progs = []
  P.createShader = function (t) { const s = cs.call(this, t); type.set(s, t); return s }
  P.shaderSource = function (sh, s) { src.set(sh, s); return ss.call(this, sh, s) }
  P.attachShader = function (pr, sh) {
    const o = progs.get(pr) || {}
    o[type.get(sh) === this.VERTEX_SHADER ? 'vs' : 'fs'] = src.get(sh)
    progs.set(pr, o)
    if (o.vs && o.fs) window.__progs.push(o)
    return at.call(this, pr, sh)
  }
})
await page.goto('http://localhost:5190/?clean', { waitUntil: 'load', timeout: 180000 })
const progs = await page.evaluate(() => {
  const g = window.__paint, at = () => [g.G.cur.x, g.G.cur.z]
  g.hour(22); g.step(2, 1 / 60); g.hour(12)
  let [x, z] = at()
  g.sow('clover', [[x + 2, z + 1], [x + 3, z + 1]]); g.step(2, 1 / 60)
  g.setMap('snow'); g.step(2, 1 / 60)
  ;[x, z] = at()
  g.mow([[x - 1, z], [x + 1, z]]); g.step(2, 1 / 60)
  g.setMap('desert'); g.step(2, 1 / 60)
  return window.__progs
})
await browser.close()
const seen = new Set(), list = []
for (const p of progs) {
  const k = p.vs + '\u0000' + p.fs
  if (!seen.has(k)) { seen.add(k); list.push(p) }
}
// a program by its instance attributes and its fragment shader's own uniforms
const label = (p) => {
  const uni = [...new Set([...p.fs.matchAll(/\nuniform\s+\w+\s+(\w+)/g)].map((m) => m[1]))].filter((n) => !BUILTIN.has(n))
  const attrs = [...p.vs.matchAll(/\nin \w+ (\w+);/g)].map((m) => m[1]).filter((a) => !['position', 'normal', 'uv'].includes(a))
  return `${/#define SNOW_DIP/.test(p.fs) ? '[trench] ' : ''}${attrs.length ? attrs.slice(0, 2).join(' ') + ' · ' : ''}${uni.slice(0, 5).join(' ')}`
}

// each alone, cold
const rows = []
let total = 0
for (const p of list) {
  browser = await launch({ args: ARGS })
  page = await browser.newPage()
  const r = await page.evaluate((vs, fs) => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const link = (v, f) => {
      const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); return sh }
      const a = mk(gl.VERTEX_SHADER, v), b = mk(gl.FRAGMENT_SHADER, f)
      const pr = gl.createProgram()
      gl.attachShader(pr, a); gl.attachShader(pr, b); gl.linkProgram(pr)
      return gl.getProgramParameter(pr, gl.LINK_STATUS)
    }
    link('#version 300 es\nin vec4 p; void main() { gl_Position = p; }', '#version 300 es\nprecision highp float; uniform float u; out vec4 o; void main() { o = vec4(sin(u)); }')
    const t0 = performance.now()
    const ok = link(vs, fs)
    return { ms: Math.round(performance.now() - t0), ok }
  }, p.vs, p.fs)
  await browser.close()
  total += r.ms
  rows.push([r.ms, label(p), r.ok])
}
for (const [ms, l, ok] of rows.sort((a, b) => b[0] - a[0])) if (ms >= MIN) console.log(`${String(ms).padStart(6)} ms  ${l}${ok ? '' : '  (failed to link)'}`)
console.log(`${list.length} programs, ${total} ms in all`)
