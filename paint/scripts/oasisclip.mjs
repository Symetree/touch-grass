// The Dunes through a rain: dry dunes, a drizzle that darkens the sand, steady rain and a downpour that fill the
// puddles once it is soaked, then the rain passes and all of it dries.
// Frames are stepped at a fixed 1/60 s (two per frame of a 30 fps clip), not captured live.
//   node scripts/oasisclip.mjs [out.mp4=.shots/oasis-rain.mp4] [width=1280]
//   SOAK / FILLS / DRIES: how long the sand soaks before they start, and the puddles' fill and dry times (s; default
//   2 / 14 / 18, shortened for the clip)
//   DRY, DRIZZLE, RAIN, DOWNPOUR, AFTER: seconds of each (3 / 6 / 7 / 9 / 26)
import { mkdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { launch } from './chrome.mjs'
const [out = '.shots/oasis-rain.mp4', width = '1280'] = process.argv.slice(2)
const W = Number(width), H = Math.round((W * 9) / 16)
const env = (k, d) => Number(process.env[k] ?? d)
const SOAK = env('SOAK', 2), FILLS = env('FILLS', 14), DRIES = env('DRIES', 18)
const STEPS = [['breezy', env('DRY', 3)], ['drizzle', env('DRIZZLE', 6)], ['rain', env('RAIN', 7)], ['downpour', env('DOWNPOUR', 9)], ['calm', env('AFTER', 26)]]
const at = []; let t0 = 0
for (const [w, s] of STEPS) { at.push([Math.round(t0 * 30), w]); t0 += s }
const dir = fileURLToPath(new URL('../.shots/oasisframes/', import.meta.url))
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } })
const page = await browser.newPage()
// (the page never goes network-idle here: wait for the app, then for its first bakes)
await page.goto('http://localhost:5190/?map=desert&clean', { waitUntil: 'load', timeout: 120000 })
await page.waitForFunction(() => window.__paint && window.__paint.world.oasis, { timeout: 120000 })
await new Promise((r) => setTimeout(r, 4000))
await page.evaluate(({ SOAK, FILLS, DRIES }) => {
  const g = window.__paint
  // (paused stops only the clock; held keeps the page's own loop off the weather, so only g.step() moves it)
  g.state.paused = true
  g.state.held = true
  g.P.sand.soak = SOAK
  g.P.sand.fills = FILLS
  g.P.sand.dries = DRIES
  // the camera straight onto the lowest ground (setGame centres it; this moves it there with no travel)
  g.setGame({ yaw: 10, dist: 13 })
  const to = { x: g.world.oasis.wx, z: g.world.oasis.wz + 1.5 }
  Object.assign(g.G.goal, to)
  Object.assign(g.G.cur, to)
  g.weather('breezy', true) // dry dunes, as they open
  g.step(180)
}, { SOAK, FILLS, DRIES })
const N = Math.round(t0 * 30)
for (let i = 0; i < N; i++) {
  const s = i / 30
  for (const [f, w] of at) if (i === f && f > 0) await page.evaluate((w) => window.__paint.weather(w), w)
  // a slow drift round the puddle
  await page.evaluate((s) => { const g = window.__paint; g.G.goal.yaw = 10 + s * 0.9; g.step(2, 1 / 60) }, s)
  await page.screenshot({ path: `${dir}${String(i).padStart(4, '0')}.png` })
  if (i % 150 === 0) {
    const st = await page.evaluate(() => { const g = window.__paint; return [g.sand.share, g.sand.wx.rain, g.sand.green].map((v) => v.toFixed(3)).join(' ') })
    console.log(`${s.toFixed(0)} s  share rain green: ${st}`)
  }
}
await browser.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${dir}%04d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', out])
console.log('wrote', out, `${N} frames ${W}x${H}`)
