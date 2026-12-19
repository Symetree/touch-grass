// Mowing and the brush through the focus: a real mouse drag in the game view from the bottom of
// the screen (near blur) up through the sharp band into the far blur. The cut should be full in the
// sharp band and fade out smoothly into the blur, never cut off. Shots to .shots/mow/.
import puppeteer from 'puppeteer-core'
import { mkdirSync } from 'node:fs'
const OUT = new URL('../.shots/mow/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
await page.evaluate(() => { const g = window.__paint; g.setGame({ x: 0, z: 0, yaw: 0 }); g.state.paused = true })
await page.keyboard.press('2')
// brush strength along the screen's height (what the ring and the cut get)
const reach = []
for (const y of [1060, 950, 800, 650, 540, 430, 300, 180, 60]) {
  await page.mouse.move(960, y)
  await new Promise((r) => setTimeout(r, 120))
  reach.push([y, await page.evaluate(() => +window.__paint.state.reach.toFixed(2))])
}
console.log('reach by screen y:', reach.map(([y, k]) => `${y}:${k}`).join('  '))
const across = []
for (const x of [20, 250, 500, 700, 960, 1220, 1420, 1670, 1900]) {
  await page.mouse.move(x, 540)
  await new Promise((r) => setTimeout(r, 120))
  across.push([x, await page.evaluate(() => +window.__paint.state.reach.toFixed(2))])
}
console.log('reach by screen x:', across.map(([x, k]) => `${x}:${k}`).join('  '))
// two vertical strokes, bottom to top
for (const x of [760, 1160]) {
  await page.mouse.move(x, 1070)
  await page.mouse.down()
  for (let i = 0; i <= 60; i++) await page.mouse.move(x + Math.sin(i / 8) * 40, 1070 - i * 17.5)
  await page.mouse.up()
}
// and one across the screen, left edge to right edge
await page.mouse.move(10, 600)
await page.mouse.down()
for (let i = 0; i <= 80; i++) await page.mouse.move(10 + i * 23.8, 600 + Math.sin(i / 9) * 30)
await page.mouse.up()
await page.mouse.move(960, 540)
await new Promise((r) => setTimeout(r, 400))
await page.evaluate(() => window.__paint.frameAt(12))
await page.screenshot({ path: OUT + 'cut.png' })
await page.evaluate(() => { const g = window.__paint; g.P.dof.on = false; g.frameAt(12) })
await page.screenshot({ path: OUT + 'cut-noblur.png' })
await page.evaluate(() => { const g = window.__paint; g.P.dof.on = true; g.frameAt(12, g.state.now + 30) })
await page.screenshot({ path: OUT + 'regrow30.png' })
await browser.close()
