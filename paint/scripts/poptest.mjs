// Pops while the camera turns: with time frozen, turns the game camera in tiny steps (default 0.01 deg,
// well under a pixel) and finds pixels that change a lot between neighbouring steps. Smooth motion
// barely changes anything at that step; a blade that pops, jumps or swaps colour does.
//   node scripts/poptest.mjs <tag> [step deg] [steps] [start yaw]
//   ENV: SOW=1 sows a grown patch of each built species near the focus; DOF=1 keeps the blur on;
//        JS=... extra setup in the page
// Prints pixels that changed by more than 40/255 per step, and writes .shots/turn/<tag>-pops.png
// (the frame, with every pixel that popped in red).
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { launch } from './chrome.mjs'
const [tag = 'pop', stepArg = '0.01', nArg = '30', yaw0 = '0'] = process.argv.slice(2)
const STEP = Number(stepArg), N = Number(nArg)
const OUT = fileURLToPath(new URL('../.shots/turn/', import.meta.url))
mkdirSync(OUT, { recursive: true })
const W = 1920, H = 1080
const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
await page.evaluate(() => { window.requestAnimationFrame = () => 0 })
await new Promise((r) => setTimeout(r, 300))
await page.evaluate((env) => {
  const g = window.__paint
  g.P.tod.speed = 0; g.P.dof.on = env.dof; g.apply(g.P)
  g.setGame({ yaw: env.yaw0 })
  g.step(1, 0.01)
  if (env.sow) {
    g.apply(g.P)
    const keys = ['wild', 'fescue', 'rye', 'moonfescue', 'snowbend', 'stormgrass', 'ashgrass', 'opalgrass', 'glasswort']
    keys.forEach((k, i) => { const a = (i / keys.length) * Math.PI * 2; g.sow(k, [[Math.cos(a) * 2.2, Math.sin(a) * 2.2]], 0.9) })
    g.step(120, 0.5)
  }
  if (env.js) (0, eval)(env.js)
}, { sow: !!process.env.SOW, dof: !!process.env.DOF, js: process.env.JS, yaw0: Number(yaw0) })
let prev = null, first = null, second = null
const pop = new Uint8Array(W * H)
const per = []
for (let k = 0; k < N; k++) {
  const b64 = await page.evaluate((yaw) => {
    const g = window.__paint
    g.setGame({ yaw })
    g.frameAt(g.state.time, g.state.now)
    const gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
    const px = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let s = ''
    for (let i = 0; i < px.length; i += 0x8000) s += String.fromCharCode.apply(null, px.subarray(i, i + 0x8000))
    return btoa(s)
  }, Number(yaw0) + k * STEP)
  const A = Buffer.from(b64, 'base64')
  if (!first) first = A
  else if (!second) second = A
  if (prev) {
    let n = 0
    for (let i = 0; i < W * H; i++) {
      const d = Math.abs(A[i * 4] - prev[i * 4]) + Math.abs(A[i * 4 + 1] - prev[i * 4 + 1]) + Math.abs(A[i * 4 + 2] - prev[i * 4 + 2])
      if (d > 40) { n++; pop[i] = 1 }
    }
    per.push(n)
  }
  prev = A
}
await browser.close()
const s = per.slice().sort((a, b) => a - b)
console.log(`${tag}: pixels changing >40/255 per ${STEP} deg step: median ${s[s.length >> 1]}, max ${s[s.length - 1]}  [${per.join(' ')}]`)
const bands = Array.from({ length: 6 }, () => new Array(8).fill(0))
for (let i = 0; i < W * H; i++) if (pop[i]) bands[Math.floor((H - 1 - Math.floor(i / W)) / H * 6)][Math.floor((i % W) / W * 8)]++
for (const r of bands) console.log('  ' + r.map((v) => String(v).padStart(7)).join(''))
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), cr = Buffer.alloc(4); len.writeUInt32BE(data.length); cr.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, cr]) }
const rows = Buffer.alloc((W * 3 + 1) * H)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = (H - 1 - y) * W + x, o = y * (W * 3 + 1) + 1 + x * 3
  if (pop[i]) { rows[o] = 255; rows[o + 1] = 0; rows[o + 2] = 0 } else for (let c = 0; c < 3; c++) rows[o + c] = first[i * 4 + c] * 0.6
}
// CROP=x,y: the first two steps around (x, y), x3, and their difference x4 -> <tag>-crop.png
if (process.env.CROP) {
  const [cx, cy] = process.env.CROP.split(',').map(Number), cw = 200, ch = 140, Z = 3
  const w = cw * Z * 3, h = ch * Z
  const rr = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = Math.floor(x / (cw * Z)), sx = cx - cw / 2 + Math.floor((x % (cw * Z)) / Z), sy = cy - ch / 2 + Math.floor(y / Z)
    const i = ((H - 1 - sy) * W + sx) * 4, o = y * (w * 3 + 1) + 1 + x * 3
    for (let c = 0; c < 3; c++) rr[o + c] = p === 0 ? first[i + c] : p === 1 ? second[i + c] : Math.min(255, Math.abs(first[i + c] - second[i + c]) * 4)
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2
  writeFileSync(`${OUT}${tag}-crop.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(rr)), chunk('IEND', Buffer.alloc(0))]))
}
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2
writeFileSync(`${OUT}${tag}-pops.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]))
