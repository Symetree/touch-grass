// Stills of maps in the game's camera, several ways round and on one sheet each, to judge a map's layout and its rocks by.
//   node scripts/maps.mjs <out dir> <map>[:weather][@hour][/yaw,yaw,..][*dist] ...
//   e.g. node scripts/maps.mjs ../shots marsh stream:light@17.5/0,90,180,270*16
//   SITE=http://localhost:5190 (another dev server), W, H the picture's size, SHEET=0 a file to a view, PRE=<js> run before each
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { launch } from './chrome.mjs'
const SITE = process.env.SITE || 'http://localhost:5190', W = +(process.env.W || 1280), H = +(process.env.H || 720)
const [out = '.shots', ...jobs] = process.argv.slice(2)
mkdirSync(resolve(out), { recursive: true })
const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--force_high_performance_gpu'], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !m.text().includes('favicon') && console.log('console:', m.text().slice(0, 3000)))
page.on('pageerror', (e) => console.log('pageerror:', e.message))
await page.goto(`${SITE}/?clean`, { waitUntil: 'networkidle0', timeout: 180000 })
await page.waitForFunction(() => window.__paint, { timeout: 120000 })
await page.evaluate(() => { window.requestAnimationFrame = () => 0; window.__paint.P.tod.speed = 0 })
for (const job of jobs) {
  const [, map, wx, hour, yaws, dist] = job.match(/^([\w-]+)(?::([\w-]+))?(?:@([\d.]+))?(?:\/([-\d.,]+))?(?:\*([\d.]+))?$/)
  const views = (yaws || '0,90,180,270').split(',').map(Number), shots = [], t0 = Date.now()
  await page.evaluate((map, wx, hour, pre) => {
    const g = window.__paint
    g.P.tod.hour = hour
    g.setMap(map)
    if (wx) g.weather(wx, true)
    g.step(20, 1 / 30)
    if (pre) (0, eval)(pre)
  }, map, wx || null, +(hour || 12), process.env.PRE || '')
  for (const yaw of views) {
    await page.evaluate((yaw, dist) => { const g = window.__paint; g.setGame({ yaw, dist }); g.step(4, 1 / 30) }, yaw, +(dist || 16))
    await new Promise((r) => setTimeout(r, 120))
    await page.evaluate(() => window.__paint.step(1, 1 / 60))
    shots.push(Buffer.from(await page.screenshot({ type: 'png' })))
  }
  const name = `${map}${wx ? '-' + wx : ''}${hour ? '-' + hour : ''}${dist ? '-d' + dist : ''}${process.env.TAG ? '-' + process.env.TAG : ''}`
  if (process.env.SHEET === '0' || shots.length === 1) shots.forEach((s, i) => writeFileSync(join(resolve(out), `${name}${shots.length > 1 ? '-y' + views[i] : ''}.png`), s))
  else {
    // (all on one sheet, two to a row)
    const sheet = await browser.newPage(), cols = shots.length > 1 ? 2 : 1, rows = Math.ceil(shots.length / cols)
    await sheet.setViewport({ width: W, height: Math.round((H / cols) * rows) })
    await sheet.setContent(`<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr)">${shots.map((s, i) => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/png;base64,${s.toString('base64')}"><b style="position:absolute;left:6px;top:4px;font:12px sans-serif;color:#fff;text-shadow:0 0 3px #000">${views[i]}°</b></div>`).join('')}</body>`)
    writeFileSync(join(resolve(out), `${name}.png`), await sheet.screenshot({ type: 'png' }))
    await sheet.close()
    await page.bringToFront()
  }
  console.log(name, `${Date.now() - t0} ms`)
}
await browser.close()
