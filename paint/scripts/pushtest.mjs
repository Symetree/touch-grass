// cursor push: hover the plot with a real mouse and compare against no cursor
import { launch } from './chrome.mjs'
import { fileURLToPath } from 'node:url'
const OUT = fileURLToPath(new URL('../.shots/push/', import.meta.url))
import { mkdirSync } from 'node:fs'; mkdirSync(OUT, { recursive: true })
const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1 } })
const page = await browser.newPage()
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
await page.evaluate(() => { const g = window.__paint; g.setView({ pos: [0, 1.4, 5], target: [0, 0.2, 0], fov: 40 }); g.setCamera('low'); g.state.paused = true })
await page.screenshot({ path: OUT + 'off.png', clip: { x: 340, y: 260, width: 600, height: 400 } })
await page.mouse.move(640, 500); await page.mouse.move(645, 505)
await new Promise((r) => setTimeout(r, 1200))
console.log(await page.evaluate(() => { const g = window.__paint, c = g.pointer; return `cursor x ${c.x.toFixed(2)} z ${c.z.toFixed(2)} strength ${(g.state.cursorK * g.state.reach).toFixed(2)}` }))
await page.screenshot({ path: OUT + 'on.png', clip: { x: 340, y: 260, width: 600, height: 400 } })
await browser.close()
