// The Dunes' oasis through a rain: a dry hollow, rain sets in and fills it, the rain passes and it dries.
// Frames are stepped at a fixed 1/60 s (two per frame of a 30 fps clip), not captured live.
//   node scripts/oasisclip.mjs [out.mp4=.shots/oasis-rain.mp4] [width=1280]
//   FILLS / DRIES: the oasis's fill and dry times (s; default 12 / 16, shortened for the clip)
//   DRY, RAIN, AFTER: seconds of dry dunes before the rain, of rain, and after it (3 / 15 / 22)
import { mkdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { launch } from './chrome.mjs'
const [out = '.shots/oasis-rain.mp4', width = '1280'] = process.argv.slice(2)
const W = Number(width), H = Math.round((W * 9) / 16)
const env = (k, d) => Number(process.env[k] ?? d)
const FILLS = env('FILLS', 12), DRIES = env('DRIES', 16), DRY = env('DRY', 3), RAIN = env('RAIN', 15), AFTER = env('AFTER', 22)
const dir = fileURLToPath(new URL('../.shots/oasisframes/', import.meta.url))
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } })
const page = await browser.newPage()
// (the page never goes network-idle here: wait for the app, then for its first bakes)
await page.goto('http://localhost:5190/?map=desert&clean', { waitUntil: 'load', timeout: 120000 })
await page.waitForFunction(() => window.__paint && window.__paint.world.oasis, { timeout: 120000 })
await new Promise((r) => setTimeout(r, 4000))
await page.evaluate(({ FILLS, DRIES }) => {
  const g = window.__paint
  // (paused stops only the clock; held keeps the page's own loop off the weather, so only g.step() moves it)
  g.state.paused = true
  g.state.held = true
  g.P.sand.fills = FILLS
  g.P.sand.dries = DRIES
  // the camera straight onto the oasis (setGame centres it; this moves it there with no travel)
  g.setGame({ yaw: 10, dist: 11 })
  const at = { x: g.world.oasis.wx, z: g.world.oasis.wz }
  Object.assign(g.G.goal, at)
  Object.assign(g.G.cur, at)
  g.weather('calm', true)
  // start from a dry hollow, its sand long dry and its grass gone to straw
  const o = g.world.oasis
  Object.assign(g.sand, { water: 0, damp: o.level - 1, green: 0, wet: 0 })
  g.step(180)
}, { FILLS, DRIES })
const N = Math.round((DRY + RAIN + AFTER) * 30)
for (let i = 0; i < N; i++) {
  const s = i / 30
  if (i === Math.round(DRY * 30)) await page.evaluate(() => window.__paint.weather('rain'))
  if (i === Math.round((DRY + RAIN) * 30)) await page.evaluate(() => window.__paint.weather('calm'))
  // a slow drift round the hollow
  await page.evaluate((s) => { const g = window.__paint; g.G.goal.yaw = 10 + s * 0.9; g.step(2, 1 / 60) }, s)
  await page.screenshot({ path: `${dir}${String(i).padStart(4, '0')}.png` })
  if (i % 150 === 0) {
    const st = await page.evaluate(() => { const g = window.__paint; return [g.sand.water, g.sand.wx.rain, g.sand.green].map((v) => v.toFixed(2)).join(' ') })
    console.log(`${s.toFixed(0)} s  water rain green: ${st}`)
  }
}
await browser.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${dir}%04d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', out])
console.log('wrote', out, `${N} frames ${W}x${H}`)
