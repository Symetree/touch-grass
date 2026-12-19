// Frame cost by part, interleaved: hides one part at a time in the game view.
//   node scripts/parts.mjs [rounds=3]
import puppeteer from 'puppeteer-core'
const R = Number(process.argv[2] || 3)
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0' })
const cases = ['all', 'no near', 'no far', 'no ground', 'no blur', 'nothing']
const res = Object.fromEntries(cases.map((c) => [c, []]))
for (let r = 0; r < R; r++) for (const c of cases) {
  res[c].push(await page.evaluate((c) => {
    const g = window.__paint
    g.setCamera('game')
    const gr = g.scene.children[0]
    g.near.visible = !(c === 'no near' || c === 'nothing')
    g.far.visible = !(c === 'no far' || c === 'nothing')
    gr.visible = !(c === 'no ground' || c === 'nothing')
    g.P.dof.on = !(c === 'no blur' || c === 'nothing')
    g.bench(15)
    const ms = g.bench(80).msMedian
    g.near.visible = g.far.visible = gr.visible = true
    g.P.dof.on = true
    return ms
  }, c))
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]
for (const c of cases) console.log(c.padEnd(10), med(res[c]), 'ms', `(${res[c].join(', ')})`)
await browser.close()
