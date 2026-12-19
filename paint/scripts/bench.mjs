// Frame cost in real Chrome at 1920x1080: median ms per frame (GPU-synced) per view.
//   node scripts/bench.mjs [runs=3]
import puppeteer from 'puppeteer-core'
const RUNS = Number(process.argv[2] || 3)
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
const out = {}
for (let r = 0; r < RUNS; r++) {
  for (const v of ['low', 'ref2', 'ref4', 'game']) {
    const res = await page.evaluate((v) => {
      const g = window.__paint
      if (v === 'game') g.setCamera('game')
      else { g.setView(v); g.setCamera('low') }
      g.bench(20)
      return g.bench(120)
    }, v)
    ;(out[v] ||= []).push(res.msMedian)
    out.blades = res.blades
    out.size = res.size
  }
}
for (const [k, v] of Object.entries(out)) console.log(k.padEnd(6), Array.isArray(v) && typeof v[0] === 'number' && k !== 'size' ? `${[...v].sort((a, b) => a - b)[v.length >> 1]} ms  (runs ${v.join(', ')})` : v)
await browser.close()
