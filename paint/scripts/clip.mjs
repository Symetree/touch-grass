// Record a motion clip at a fixed 30 fps clock (frames are rendered deterministically, not captured live).
//   node scripts/clip.mjs <view> <out.mp4> [seconds=6] [width=1280]     views: low ref1 ref2 ref4 game
//   CAM='({ x: s * 3, yaw: s * 10 })' moves the game camera: a JS expression of s (seconds into the clip)
import { mkdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import puppeteer from 'puppeteer-core'
const [view = 'ref2', out = '.shots/clip.mp4', secs = '6', width = '1280'] = process.argv.slice(2)
const W = Number(width), H = Math.round((W * 9) / 16)
const dir = new URL('../.shots/clipframes/', import.meta.url).pathname
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } })
const page = await browser.newPage()
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
await page.evaluate((v) => { const g = window.__paint; g.state.paused = true; if (v === 'game') g.setCamera('game'); else { g.setView(v); g.setCamera('low') } }, view)
const N = Math.round(Number(secs) * 30)
for (let i = 0; i < N; i++) {
  if (process.env.CAM) await page.evaluate((cam, s) => window.__paint.setGame(new Function('s', 'return ' + cam)(s)), process.env.CAM, i / 30)
  await page.evaluate((t) => window.__paint.frameAt(t, t), 10 + i / 30)
  await page.screenshot({ path: `${dir}${String(i).padStart(4, '0')}.png` })
}
await browser.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', `${dir}%04d.png`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', out])
console.log('wrote', out, `${N} frames ${W}x${H}`)
