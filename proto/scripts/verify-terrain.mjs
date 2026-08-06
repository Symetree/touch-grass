// One-off verification for brief-normandy-terrain.md — not part of the
// build. Screenshots Normandy at amplitude 0 / 1.5 / 3.0 via the real
// ?dev slider, plus a control shot of another plot for the "unchanged"
// check. Run: node scripts/verify-terrain.mjs (dev server must be up).
import puppeteer from 'puppeteer-core'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const URL = 'http://localhost:5183/?dev'
const OUT = 'scripts/out'

async function setAmplitude(page, amp) {
  await page.$eval('#terrain-amp', (el, v) => {
    el.value = v
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, amp)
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

  // Own + view Normandy (plot index 1). Bypass cost — this is a look-see.
  await page.evaluate(() => {
    const G = window.__G
    if (G.S.run.ownedCount < 2) G.S.run.ownedCount = 2
    G.actions.gotoField(1)
  })
  // Let the plot-switch turn animation / field texture settle.
  await new Promise((r) => setTimeout(r, 1200))

  await page.waitForSelector('#terrain-amp', { timeout: 15000 })

  // Force Day + Clear so lighting differences read clearly in stills.
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === 'Day')?.click()
    btns.find((b) => b.textContent.trim() === 'Clear')?.click()
  })
  await new Promise((r) => setTimeout(r, 800))

  for (const amp of [0, 1.5, 3.0]) {
    await setAmplitude(page, amp)
    await new Promise((r) => setTimeout(r, 600))
    await page.screenshot({ path: `${OUT}/normandy-amp-${amp}.png` })
    console.log('captured amp', amp)
  }

  // Control shot: amplitude back to 0, switch to Backyard (plot 0) — must
  // look identical to before this feature existed.
  await setAmplitude(page, 0)
  await page.evaluate(() => window.__G.actions.gotoField(0))
  await new Promise((r) => setTimeout(r, 1200))
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === 'Day')?.click()
    btns.find((b) => b.textContent.trim() === 'Clear')?.click()
  })
  await new Promise((r) => setTimeout(r, 800))
  await page.screenshot({ path: `${OUT}/backyard-control.png` })
  console.log('captured backyard control')

  await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
