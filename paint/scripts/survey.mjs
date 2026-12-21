// Contact sheets of the maps across the day, for judging the light at every hour side by side.
//   node scripts/survey.mjs <tag>
//   MAPS=meadow,snow,desert   HOURS=5.5,6.5,8,12,15,17.5,18.6,19.6,21,0,3   (defaults)
//   W=960 H=540 (each still), COLS=4, T=<seconds> fixes the animation clock, GAME='{...}' places the
//   game camera, WEATHER=<key> (Snowfield / Dunes), PRESET=file.json, PRE=<js run before each still>
// Writes .shots/<tag>/<map>-<hour>.png and one sheet per map, <map>.png
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { launch } from './chrome.mjs'
const tag = process.argv[2] || 'survey'
const MAPS = (process.env.MAPS || 'meadow,snow,desert').split(',')
const HOURS = (process.env.HOURS || '5.5,6.5,8,12,15,17.5,18.6,19.6,21,0,3').split(',').map(Number)
const W = Number(process.env.W || 960), H = Number(process.env.H || 540), COLS = Number(process.env.COLS || 4)
const T = Number(process.env.T ?? 12)
const OUT = fileURLToPath(new URL(`../.shots/${tag}/`, import.meta.url))
mkdirSync(OUT, { recursive: true })
const PR = process.env.PRESET
const preset = PR ? JSON.parse(PR.trim().startsWith('{') ? PR : readFileSync(PR, 'utf8')) : null
const game = process.env.GAME ? JSON.parse(process.env.GAME) : {}
const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !m.text().includes('favicon') && console.log('console:', m.text().slice(0, 600)))
page.on('pageerror', (e) => console.log('pageerror:', e.message))
const clock = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`
for (const map of MAPS) {
  await page.goto(`http://localhost:5190/?clean&map=${map}`, { waitUntil: 'networkidle0', timeout: 180000 }) // a cold profile compiles every shader first (the ground's is slow under Direct3D)
  await page.evaluate((preset, game, wx) => {
    const g = window.__paint
    if (preset) g.apply(preset)
    if (wx) g.weather(wx, true)
    g.setGame(game)
    g.state.paused = true
  }, preset, game, process.env.WEATHER || '')
  const cells = []
  for (const h of HOURS) {
    await page.evaluate((h, t, pre) => {
      const g = window.__paint
      g.hour(h)
      if (pre) (0, eval)(pre)
      g.frameAt(t)
    }, h, T, process.env.PRE || '')
    await new Promise((r) => setTimeout(r, 150))
    await page.evaluate((t) => window.__paint.frameAt(t), T)
    const name = `${map}-${String(h).replace('.', '_')}.png`
    const buf = await page.screenshot({ path: `${OUT}${name}` })
    cells.push({ h, src: 'data:image/png;base64,' + Buffer.from(buf).toString('base64') })
  }
  // the sheet: the stills at half size with their hour
  const cw = W / 2, ch = H / 2, rows = Math.ceil(cells.length / COLS)
  const sheet = await browser.newPage()
  await sheet.setViewport({ width: cw * COLS, height: ch * rows, deviceScaleFactor: 1 })
  await sheet.setContent(`<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(${COLS},${cw}px)">${cells.map((c) => `<div style="position:relative;width:${cw}px;height:${ch}px"><img src="${c.src}" style="width:100%;height:100%;display:block"><b style="position:absolute;left:6px;top:4px;font:600 15px system-ui;color:#fff;text-shadow:0 1px 3px #000">${map} ${clock(c.h)}</b></div>`).join('')}</body>`)
  await sheet.screenshot({ path: `${OUT}${map}.png` })
  await sheet.close()
  console.log('sheet', `${tag}/${map}.png`)
}
await browser.close()
