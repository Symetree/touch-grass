// Pixel-exact stills of the default field, to prove a change leaves today's look alone. MAP env: on that map
// (snow, desert) instead of the Meadow.
//   node scripts/ident.mjs save <tag>        writes .shots/ident/<tag>-<view>.raw (RGBA, 1920x1080)
//   node scripts/ident.mjs diff <a> <b>      counts differing pixels per view
// Reads the drawing buffer straight after a render at a fixed clock (no screenshot path, so no
// blank-frame captures), with the day held at 12:00.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const [cmd, a, b] = process.argv.slice(2)
const DIR = fileURLToPath(new URL('../.shots/ident/', import.meta.url))
const VIEWS = ['game', 'low']
// node scripts/ident.mjs png <tag> [view]: the raw frame as a PNG beside it (flipped upright)
if (cmd === 'png') {
  const { deflateSync } = await import('node:zlib')
  const v = b || 'game', W = 1920, H = 1080
  const A = readFileSync(`${DIR}${a}-${v}.raw`)
  const rows = Buffer.alloc((W * 3 + 1) * H)
  for (let y = 0; y < H; y++) {
    rows[y * (W * 3 + 1)] = 0
    for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) rows[y * (W * 3 + 1) + 1 + x * 3 + c] = A[((H - 1 - y) * W + x) * 4 + c]
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), cr = Buffer.alloc(4); len.writeUInt32BE(data.length); cr.writeUInt32BE(crc(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, cr]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2
  writeFileSync(`${DIR}${a}-${v}.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]))
  console.log('wrote', `${a}-${v}.png`)
  process.exit(0)
}
if (cmd === 'diff') {
  for (const v of VIEWS) {
    const A = readFileSync(`${DIR}${a}-${v}.raw`), B = readFileSync(`${DIR}${b}-${v}.raw`)
    let n = 0, max = 0
    for (let i = 0; i < A.length; i += 4) {
      const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]))
      if (d) { n++; max = Math.max(max, d) }
    }
    console.log(v.padEnd(5), `${n} of ${A.length / 4} pixels differ`, n ? `(largest step ${max}/255)` : '')
    // A shader rebuilt with the same maths can still round differently (fused multiply-adds), which
    // moves blade edges by a hair and flips MSAA samples. Block averages tell that apart from a real
    // change in colour or shape: edge noise averages out, a change does not.
    const Wd = 1920, S = 16
    let worst = 0, sum = 0, nb = 0, over = 0
    for (let by = 0; by < Math.floor(1080 / S); by++) for (let bx = 0; bx < Wd / S; bx++) {
      const m = [0, 0, 0]
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((by * S + y) * Wd + bx * S + x) * 4; for (let c = 0; c < 3; c++) m[c] += B[i + c] - A[i + c] }
      const d = Math.max(...m.map((x) => Math.abs(x) / (S * S)))
      worst = Math.max(worst, d); sum += d; nb++; if (d > 2) over++
    }
    if (n) console.log('      16x16 block averages:', `mean change ${(sum / nb).toFixed(2)}/255, worst ${worst.toFixed(1)}/255, ${over} of ${nb} blocks change by more than 2/255`)
  }
  process.exit(0)
}
const { launch } = await import('./chrome.mjs')
mkdirSync(DIR, { recursive: true })
const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 500)))
// load twice: the first load after an edit (the dev server transforming files) runs slow enough that
// the capture can come out different (seen twice; the cause wasn't pinned down)
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0', timeout: 180000 })
await page.reload({ waitUntil: 'networkidle0', timeout: 180000 })
await page.evaluate(() => { window.requestAnimationFrame = () => 0 })
await new Promise((r) => setTimeout(r, 300))
for (const v of VIEWS) {
  const b64 = await page.evaluate((v, map) => {
    const g = window.__paint
    g.P.tod.hour = 12; g.P.tod.speed = 0
    if (map && g.world.map !== map) g.setMap(map)
    if (v === 'game') g.setGame({})
    else { g.setView('low'); g.setCamera('low') }
    g.state.paused = true
    g.frameAt(12, 100)
    g.frameAt(12, 100)
    const gl = g.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
    const px = new Uint8Array(W * H * 4)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
    let s = ''
    for (let i = 0; i < px.length; i += 0x8000) s += String.fromCharCode.apply(null, px.subarray(i, i + 0x8000))
    return btoa(s)
  }, v, process.env.MAP || "")
  const buf = Buffer.from(b64, 'base64')
  writeFileSync(`${DIR}${a}-${v}.raw`, buf)
  console.log('saved', `${a}-${v}.raw`, buf.length)
}
await browser.close()
if (!existsSync(DIR)) process.exit(1)
