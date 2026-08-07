/**
 * Screenshot the backyard lot from the live dev server (:5173) with the UI
 * hidden, at exactly 16:9 so the frame needs no crop correction.
 * Run: node scripts/shot-lot.mjs [out.png] [width] [height]
 */
import puppeteer from 'puppeteer-core'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const URL = 'http://localhost:5173/?dev'
const out = process.argv[2] || 'scripts/out/live-lot.png'
const width = Number(process.argv[3] || 1600)
const height = Number(process.argv[4] || 900)

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  defaultViewport: { width, height },
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('[page exception]', e.message))
page.on('console', (m) => { if (m.type() === 'error') console.log('[page error]', m.text()) })

await page.goto(URL, { waitUntil: 'networkidle0' })
await page.waitForFunction('window.__G && window.__G.S && window.__G.S.run', { timeout: 20000 })

await page.evaluate(() => window.__G.actions.gotoField(0))
await wait(1200)

// Force sunny noon — the plot's own clock may be at night or raining, and
// neither tells you anything about a paving tone or a lawn colour.
await page.evaluate(() => {
  const btns = Array.from(document.querySelectorAll('button'))
  btns.find((b) => b.textContent.trim() === 'Clear')?.click()
  btns.find((b) => b.textContent.trim() === 'Day')?.click()
})
await wait(2500)

// Backtick toggles the global UI hide, so the paving reads uncovered.
await page.keyboard.press('Backquote')
await wait(500)

await page.screenshot({ path: out })
console.log(`wrote ${out} (${width}x${height})`)
await browser.close()
