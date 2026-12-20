// Stills in real Chrome at 1920x1080 (dev server on :5190).
//   node scripts/shot.mjs <tag> [view ...]     views: low game ref1 ref2 ref4 (default: low game)
//   PRESET=file.json applies a preset first; T=<seconds> fixes the animation clock
//   GAME='{"x":0,"z":0,"yaw":0,"pitch":32,"dist":9}' places the game camera; HUD=1 keeps the HUD
import { mkdirSync, readFileSync } from 'node:fs'
import { launch } from './chrome.mjs'
import { fileURLToPath } from 'node:url'
const [tag = 'shot', ...views] = process.argv.slice(2)
const VIEWS = views.length ? views : ['low', 'game']
const OUT = fileURLToPath(new URL(`../.shots/${tag}/`, import.meta.url))
mkdirSync(OUT, { recursive: true })
const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !m.text().includes('favicon') && console.log('console:', m.text().slice(0, 2000)))
page.on('pageerror', (e) => console.log('pageerror:', e.message))
// HUD=1 keeps the HUD (the notebook stays shut)
await page.goto(`http://localhost:5190/${process.env.HUD ? '' : '?clean'}`, { waitUntil: 'networkidle0' })
const PR = process.env.PRESET
const preset = PR ? JSON.parse(PR.trim().startsWith('{') ? PR : readFileSync(PR, 'utf8')) : null
for (const v of VIEWS) {
  await page.evaluate((v, preset, t, game) => {
    const g = window.__paint
    if (preset) g.apply(preset)
    if (v === 'game') g.setGame(game || {})
    else { g.setView(v); g.setCamera('low') }
    g.state.paused = true
    g.frameAt(t)
  }, v, preset, Number(process.env.T ?? 12), process.env.GAME ? JSON.parse(process.env.GAME) : null)
  if (process.env.PRE) await page.evaluate(process.env.PRE)
  await new Promise((r) => setTimeout(r, 400))
  await page.evaluate((t) => window.__paint.frameAt(t), Number(process.env.T ?? 12))
  await page.screenshot({ path: `${OUT}${v}.png` })
  console.log('shot', `${tag}/${v}.png`)
}
await browser.close()
