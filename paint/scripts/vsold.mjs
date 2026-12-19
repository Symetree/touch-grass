// New game camera vs the previous version (served from .shots/oldsite on :5191), alternating
// in one Chrome so throttling hits both alike.   node scripts/vsold.mjs [rounds=4]
import puppeteer from 'puppeteer-core'
const R = Number(process.argv[2] || 4)
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const pages = {}
for (const [k, url] of [['old game', 'http://localhost:5191/?clean'], ['new game', 'http://localhost:5190/?clean']]) {
  pages[k] = await browser.newPage()
  pages[k].on('pageerror', (e) => console.log(k, 'pageerror:', e.message))
  await pages[k].goto(url, { waitUntil: 'networkidle0' })
}
const res = { 'old game': [], 'new game': [], 'new no blur': [] }
for (let r = 0; r < R; r++) {
  for (const k of Object.keys(res)) {
    const page = pages[k === 'new no blur' ? 'new game' : k]
    await page.bringToFront()
    res[k].push(await page.evaluate((nb) => {
      const g = window.__paint
      g.setCamera('game')
      if (g.P.dof) g.P.dof.on = !nb
      g.bench(15)
      const ms = g.bench(80).msMedian
      if (g.P.dof) g.P.dof.on = true
      return ms
    }, k === 'new no blur'))
  }
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]
for (const k of Object.keys(res)) console.log(k.padEnd(12), med(res[k]), 'ms', `(${res[k].join(', ')})`)
await browser.close()
