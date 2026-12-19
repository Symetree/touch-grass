// Interleaved frame cost of named setups in the game view. Each case is JS run before benching
// (g = window.__paint); every case starts from a reload.   node scripts/probe.mjs cases.json [rounds]
import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const cases = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const R = Number(process.argv[3] || 3)
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
const res = Object.fromEntries(Object.keys(cases).map((k) => [k, []]))
for (let r = 0; r < R; r++) for (const [k, js] of Object.entries(cases)) {
  await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
  res[k].push(await page.evaluate((js) => {
    const g = window.__paint
    g.setCamera('game')
    new Function('g', js)(g)
    g.bench(15)
    return g.bench(80).msMedian
  }, js))
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]
for (const k of Object.keys(res)) console.log(k.padEnd(16), med(res[k]), 'ms', `(${res[k].join(', ')})`)
await browser.close()
