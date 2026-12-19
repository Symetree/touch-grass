// cloud-shadow coverage of the plot over time:  node scripts/cover.mjs ['{"clouds":{"size":4}}']
import puppeteer from 'puppeteer-core'
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 800)))
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
for (const a of process.argv.slice(2).length ? process.argv.slice(2) : ['{}']) {
  const r = await page.evaluate((a) => { const g = window.__paint; g.apply(JSON.parse(a)); return g.shadowCover() }, a)
  console.log(a, r)
}
await browser.close()
