// A/B frame cost in one Chrome session, interleaved so throttling hits both alike
//   node scripts/abbench.mjs '<jsonA>' '<jsonB>' [rounds=4]
import puppeteer from 'puppeteer-core'
const [A = '{}', B = '{}', R = '4'] = process.argv.slice(2)
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
const res = { A: [], B: [] }
for (let r = 0; r < Number(R); r++) for (const [k, p] of [['A', A], ['B', B]]) {
  res[k].push(await page.evaluate((p) => { const g = window.__paint; g.apply(JSON.parse(p)); g.setCamera('game'); g.bench(20); return g.bench(90).msMedian }, p))
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]
console.log(`A ${med(res.A)} ms (${res.A.join(', ')})\nB ${med(res.B)} ms (${res.B.join(', ')})`)
await browser.close()
