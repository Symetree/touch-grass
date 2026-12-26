// Flicker while the camera turns: renders frames at 60 fps while the game camera yaws, and measures
// pixels that jump and come back (a -> b -> a) between neighbouring frames, which smooth motion never does.
//   node scripts/turntest.mjs <tag> [deg per frame] [frames]
//   ENV: SOW=1 sows a patch of each built species near the focus first (grown); STILL=1 doesn't turn;
//        DRAG=1 turns with a real right-drag (the cursor over the grass) instead of setting the yaw
// Writes .shots/turn/<tag>-heat.png (where it flickers, brighter = more) and <tag>-frame.png.
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { launch } from './chrome.mjs'
const [tag = 'turn', degArg = '0.6', nArg = '40'] = process.argv.slice(2)
const DEG = process.env.STILL ? 0 : Number(degArg), N = Number(nArg)
const OUT = fileURLToPath(new URL('../.shots/turn/', import.meta.url))
mkdirSync(OUT, { recursive: true })
const W = 1920, H = 1080

const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
await page.evaluate(() => { window.requestAnimationFrame = () => 0 })
await new Promise((r) => setTimeout(r, 300))
await page.evaluate((sow, env) => {
  const g = window.__paint
  g.P.tod.speed = 0; g.P.dof.on = !!env.dof; g.apply(g.P)
  if (env.pre) g.apply(JSON.parse(env.pre))
  if (env.js) (0, eval)(env.js) // JS=... any setup, e.g. "__paint.stalks.visible = false"
  g.setGame({ yaw: 0 })
  g.step(1, 0.01)
  if (sow) {
    g.apply(g.P)
    const keys = ['wild', 'fescue', 'rye', 'moonfescue', 'snowbend', 'stormgrass', 'ashgrass', 'opalgrass', 'glasswort']
    keys.forEach((k, i) => { const a = (i / keys.length) * Math.PI * 2; g.sow(k, [[Math.cos(a) * 2.2, Math.sin(a) * 2.2]], 0.9) })
    g.step(120, 0.5)
  }
}, !!process.env.SOW, { pre: process.env.PRE, js: process.env.JS, dof: !!process.env.DOF })

const DRAG = !!process.env.DRAG
// right-drag: one screen height of drag = 300 degrees, so deg per frame = px * 300 / H
const PX = (DEG * H) / 300
let mx = W * 0.3
if (DRAG) {
  await page.mouse.move(mx, H * 0.55)
  await page.evaluate(() => window.__paint.step(20, 1 / 60))
  await page.mouse.down({ button: 'right' })
}
const luma = [], strip = []
for (let k = 0; k < N; k++) {
  if (DRAG) { mx += PX; await page.mouse.move(mx, H * 0.55) }
  const b64 = await page.evaluate((k, deg, drag) => {
    const g = window.__paint
    if (!drag) g.setGame({ yaw: k * deg })
    g.step(1, 1 / 60)
    const gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
    const px = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let s = ''
    for (let i = 0; i < px.length; i += 0x8000) s += String.fromCharCode.apply(null, px.subarray(i, i + 0x8000))
    return btoa(s)
  }, k, DEG, DRAG)
  const A = Buffer.from(b64, 'base64')
  const L = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) L[i] = 0.3 * A[i * 4] + 0.59 * A[i * 4 + 1] + 0.11 * A[i * 4 + 2]
  luma.push(L)
  // STRIP=k: frames k..k+5 cropped (640x360 around the cursor, full resolution) into one sheet
  if (process.env.STRIP && k >= +process.env.STRIP && k < +process.env.STRIP + 6) strip.push(A)
  if (k === N >> 1) savePng(`${OUT}${tag}-frame.png`, (x, y) => { const i = ((H - 1 - y) * W + x) * 4; return [A[i], A[i + 1], A[i + 2]] })
}
const yaw = await page.evaluate(() => [window.__paint.G.cur.yaw, window.__paint.G.goal.yaw])
console.log('yaw now / goal', yaw.map((v) => v.toFixed(1)).join(' / '))
await browser.close()
if (strip.length) {
  const cx = +(process.env.CX ?? W / 2), cy = +(process.env.CY ?? H * 0.55)
  const sw = 640, sh = 360
  const sheet = (x, y) => { const k = Math.floor(y / sh) * 2 + Math.floor(x / sw), A = strip[k]; if (!A) return [0, 0, 0]; const sx = cx - sw / 2 + (x % sw), sy = cy - sh / 2 + (y % sh); const i = ((H - 1 - sy) * W + sx) * 4; return [A[i], A[i + 1], A[i + 2]] }
  savePngSized(`${OUT}${tag}-strip.png`, sw * 2, sh * 3, sheet)
  // and the change between the first two of them, x4
  const dif = (x, y) => { const k = x < sw ? 0 : 1; const sx = cx - sw / 2 + (x % sw), sy = cy - sh / 2 + y; const i = ((H - 1 - sy) * W + sx) * 4; if (k === 0) return [strip[0][i], strip[0][i + 1], strip[0][i + 2]]; return [0, 1, 2].map((c) => Math.min(255, Math.abs(strip[1][i + c] - strip[0][i + c]) * 4)) }
  savePngSized(`${OUT}${tag}-diff.png`, sw * 2, sh, dif)
}

// a -> b -> a: |a-b| + |b-c| - |a-c| is 0 for steady change and twice the spike for a jump that returns
const heat = new Float32Array(W * H)
// BOX=x0,y0,x1,y1 (screen pixels, top-left origin): count only there
const box = process.env.BOX ? process.env.BOX.split(',').map(Number) : [0, 0, W, H]
const inBox = (i) => { const x = i % W, y = H - 1 - Math.floor(i / W); return x >= box[0] && x < box[2] && y >= box[1] && y < box[3] }
const per = []
for (let k = 1; k < N - 1; k++) {
  let tot = 0
  const a = luma[k - 1], b = luma[k], c = luma[k + 1]
  for (let i = 0; i < W * H; i++) {
    const f = Math.abs(a[i] - b[i]) + Math.abs(b[i] - c[i]) - Math.abs(a[i] - c[i])
    if (f > 24) { heat[i] += f; if (inBox(i)) tot++ }
  }
  per.push(tot)
}
const sorted = per.slice().sort((x, y) => x - y)
console.log(`${tag}: pixels that flick (>12/255 and back) per frame: median ${sorted[sorted.length >> 1]}, max ${sorted[sorted.length - 1]} of ${W * H}`)
// where: 8 bands down the screen, 8 across
const bands = Array.from({ length: 8 }, () => new Array(8).fill(0))
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (heat[y * W + x] > 0) bands[Math.floor((H - 1 - y) / H * 8)][Math.floor(x / W * 8)]++
console.log('by screen region (rows top to bottom, flicker-pixel-frames):')
for (const r of bands) console.log('  ' + r.map((v) => String(v).padStart(7)).join(''))
savePng(`${OUT}${tag}-heat.png`, (x, y) => { const i = (H - 1 - y) * W + x; const v = Math.min(255, heat[i] * 0.5); const l = luma[N >> 1][i] * 0.35; return [Math.max(v, l), l, l] })

function savePngSized(file, w, h, at) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), cr = Buffer.alloc(4); len.writeUInt32BE(data.length); cr.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, cr]) }
  const rows = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rows.set(at(x, y), y * (w * 3 + 1) + 1 + x * 3)
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]))
}
function savePng(file, at) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), cr = Buffer.alloc(4); len.writeUInt32BE(data.length); cr.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, cr]) }
  const w = W / 2, h = H / 2
  const rows = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = at(x * 2, y * 2)
    rows.set(p.map((v) => Math.round(v)), y * (w * 3 + 1) + 1 + x * 3)
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]))
}
