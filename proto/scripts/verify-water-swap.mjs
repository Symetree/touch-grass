// Verification for brief-water-swap.md — Normandy terrain-only, Everglades water.
// Dev server on :5173. Run: node scripts/verify-water-swap.mjs
import puppeteer from 'puppeteer-core'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const URL = 'http://localhost:5173/?dev'
const OUT = 'scripts/out'

async function clickTOD(page, label) {
  await page.evaluate((l) => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === l)?.click()
  }, label)
  await new Promise((r) => setTimeout(r, 1000))
}

async function gotoPlot(page, idx) {
  await page.evaluate((i) => {
    const G = window.__G
    if (G.S.run.ownedCount < i + 1) G.S.run.ownedCount = i + 1
    G.actions.gotoField(i)
  }, idx)
  await new Promise((r) => setTimeout(r, 1200))
}

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    defaultViewport: { width: 1600, height: 900 },
  })
  const page = await browser.newPage()
  page.on('console', (m) => { if (m.type() === 'error') console.log('[page error]', m.text()) })
  page.on('pageerror', (e) => console.log('[page exception]', e))

  await page.goto(URL, { waitUntil: 'networkidle0' })
  await page.waitForFunction('window.__G && window.__G.S && window.__G.S.run', { timeout: 15000 })

  // Normandy (1) — terrain, no water
  await gotoPlot(page, 1)
  await page.waitForSelector('#terrain-amp', { timeout: 15000 })
  await clickTOD(page, 'Day')
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === 'Clear')?.click()
  })
  await page.$eval('#terrain-amp', (el) => {
    el.value = 1.5
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await new Promise((r) => setTimeout(r, 600))
  await page.screenshot({ path: `${OUT}/swap-normandy-day.png` })
  console.log('normandy day')

  // Everglades (2) — flat-ish + pooled water
  await gotoPlot(page, 2)
  await clickTOD(page, 'Day')
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === 'Clear')?.click()
  })
  await new Promise((r) => setTimeout(r, 800))
  await page.screenshot({ path: `${OUT}/swap-everglades-day.png` })
  console.log('everglades day')

  await page.screenshot({
    path: `${OUT}/swap-everglades-near.png`,
    clip: { x: 0, y: 400, width: 1600, height: 500 },
  })
  console.log('everglades near crop')

  await clickTOD(page, 'Dusk')
  await page.screenshot({ path: `${OUT}/swap-everglades-dusk.png` })
  console.log('everglades dusk')

  await clickTOD(page, 'Night')
  await page.screenshot({ path: `${OUT}/swap-everglades-night.png` })
  console.log('everglades night')

  // Backyard control
  await gotoPlot(page, 0)
  await clickTOD(page, 'Day')
  await new Promise((r) => setTimeout(r, 600))
  await page.screenshot({ path: `${OUT}/swap-backyard.png` })
  console.log('backyard control')

  await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
