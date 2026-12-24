// Growth contact sheet: sows a patch of each species near the focus, then stills of the same view at
// several times after sowing, stacked into one PNG (.shots/stages/<tag>.png).
//   node scripts/stages.mjs <tag> [species,...] [times,...]
//   defaults: the built tuft species; 2 4 7 11 16 24 40 s
//   ENV: DOF=1 keeps the depth of field on; HOUR=<h> sets the time of day; JIT=<s> the sprout jitter;
//        DIST=<m> the camera's distance; RAD=<m> the sowing radius; MOWAT=<s> mows a stroke across the
//        view through the focus that many seconds after sowing
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { launch } from './chrome.mjs'
const [tag = 'stages', spArg, tArg] = process.argv.slice(2)
const SPECIES = spArg ? spArg.split(',') : ['wild', 'fescue', 'rye', 'moonfescue', 'snowbend', 'stormgrass', 'ashgrass', 'opalgrass', 'glasswort']
const TIMES = tArg ? tArg.split(',').map(Number) : [2, 4, 7, 11, 16, 24, 40]
const OUT = fileURLToPath(new URL('../.shots/stages/', import.meta.url))
mkdirSync(OUT, { recursive: true })
// ZOOM=1: the middle of the frame at full resolution instead of the whole width at half
const W = 1920, H = 1080, CROP = process.env.ZOOM ? [480, 330, 1440, 660] : [0, 200, 1920, 860], SC = process.env.ZOOM ? 1 : 2

const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && console.log('console:', m.text().slice(0, 500)))
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
await page.evaluate(() => { window.requestAnimationFrame = () => 0 })
await new Promise((r) => setTimeout(r, 300))
await page.evaluate((species, env) => {
  const g = window.__paint
  g.P.tod.hour = env.hour; g.P.tod.speed = 0
  g.P.dof.on = env.dof
  g.P.species.jitter = env.take
  g.apply(g.P)
  g.setGame({ dist: env.dist })
  g.step(1, 0.01)
  // two rows across the view, at the focus
  const r = g.U.uCamRight.value, f = g.U.uCamFwd.value
  species.forEach((k, i) => {
    const row = species.length === 1 ? 0 : i < 4 ? -0.8 : 0.9, n = i < 4 ? Math.min(4, species.length) : species.length - 4, col = (i < 4 ? i : i - 4) - (n - 1) / 2
    const x = r.x * col * 1.45 + f.x * row, z = r.y * col * 1.45 + f.y * row
    g.sow(k, [[x, z]], env.rad)
  })
  g.state.t0 = g.state.now
}, SPECIES, { hour: Number(process.env.HOUR ?? 12), dof: !!process.env.DOF, take: Number(process.env.JIT ?? 0.6), dist: Number(process.env.DIST ?? 6.5), rad: Number(process.env.RAD ?? 0.62) })

const cw = (CROP[2] - CROP[0]) / SC, ch = (CROP[3] - CROP[1]) / SC
const sheet = Buffer.alloc(cw * ch * TIMES.length * 3)
for (let k = 0; k < TIMES.length; k++) {
  const b64 = await page.evaluate((t, mowAt) => {
    const g = window.__paint
    const go = (until) => { const left = g.state.t0 + until - g.state.now; if (left > 0) g.step(Math.ceil(left / 0.1), left / Math.ceil(left / 0.1)) }
    if (mowAt && !g.state.mown && t >= mowAt) {
      go(mowAt)
      const r = g.U.uCamRight.value
      g.mow([[-r.x * 2.5, -r.y * 2.5], [r.x * 2.5, r.y * 2.5]], 0.6)
      g.state.mown = true
    }
    go(t)
    g.step(1, 0.0001)
    const gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
    const px = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let s = ''
    for (let i = 0; i < px.length; i += 0x8000) s += String.fromCharCode.apply(null, px.subarray(i, i + 0x8000))
    return btoa(s)
  }, TIMES[k], Number(process.env.MOWAT || 0))
  const A = Buffer.from(b64, 'base64')
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) for (let c = 0; c < 3; c++) {
    let v = 0
    for (let dy = 0; dy < SC; dy++) for (let dx = 0; dx < SC; dx++) {
      const sy = H - 1 - (CROP[1] + y * SC + dy), sx = CROP[0] + x * SC + dx
      v += A[(sy * W + sx) * 4 + c]
    }
    // a white rule between frames
    sheet[((k * ch + y) * cw + x) * 3 + c] = y < 2 && k > 0 ? 255 : Math.round(v / (SC * SC))
  }
  console.log('t =', TIMES[k], 's')
}
await browser.close()

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), cr = Buffer.alloc(4); len.writeUInt32BE(data.length); cr.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, cr]) }
const SH = ch * TIMES.length
const rows = Buffer.alloc((cw * 3 + 1) * SH)
for (let y = 0; y < SH; y++) sheet.copy(rows, y * (cw * 3 + 1) + 1, y * cw * 3, (y + 1) * cw * 3)
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(cw, 0); ihdr.writeUInt32BE(SH, 4); ihdr[8] = 8; ihdr[9] = 2
writeFileSync(`${OUT}${tag}.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]))
console.log('wrote', `.shots/stages/${tag}.png`, `(${TIMES.join(', ')} s after sowing; species ${SPECIES.join(', ')})`)
