// One-off verification for brief-stream-water.md — not part of the build.
// Screenshots Normandy's stream bed/transmission/ripple: full-plot still
// (Day), same framing at Dusk, a tight crop across the channel width for
// the margin-to-centre gradient + bed grain, a motion pair ~300ms apart,
// and a Backyard control. Run:
//   node scripts/verify-stream-water.mjs (dev server must be up on :5173)
import puppeteer from 'puppeteer-core'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const URL = 'http://localhost:5173/?dev'
const OUT = 'scripts/out'

async function setAmplitude(page, amp) {
  await page.$eval('#terrain-amp', (el, v) => {
    el.value = v
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, amp)
}

async function clickTOD(page, label) {
  await page.evaluate((l) => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === l)?.click()
  }, label)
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

  await page.evaluate(() => {
    const G = window.__G
    if (G.S.run.ownedCount < 2) G.S.run.ownedCount = 2
    G.actions.gotoField(1)
  })
  await new Promise((r) => setTimeout(r, 1200))
  await page.waitForSelector('#terrain-amp', { timeout: 15000 })
  await clickTOD(page, 'Day')
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === 'Clear')?.click()
  })
  await new Promise((r) => setTimeout(r, 600))

  await setAmplitude(page, 1.5)
  await new Promise((r) => setTimeout(r, 600))
  await page.screenshot({ path: `${OUT}/water-still-day.png` })
  console.log('captured day still')

  // Tight crop across the channel width, mid-frame — margin-to-centre
  // transmission gradient + bed grain should be visible here.
  await page.screenshot({ path: `${OUT}/water-margin-crop.png`, clip: { x: 150, y: 350, width: 500, height: 400 } })
  console.log('captured margin crop')

  // Near-edge crop (bottom of frame, closest to camera).
  await page.screenshot({ path: `${OUT}/water-near-edge.png`, clip: { x: 0, y: 550, width: 1600, height: 350 } })
  console.log('captured near-edge crop')

  // Motion pair — same camera/TOD/state, ~300ms apart.
  await page.screenshot({ path: `${OUT}/water-motion-a.png`, clip: { x: 0, y: 0, width: 800, height: 500 } })
  await new Promise((r) => setTimeout(r, 300))
  await page.screenshot({ path: `${OUT}/water-motion-b.png`, clip: { x: 0, y: 0, width: 800, height: 500 } })
  console.log('captured motion pair')

  await clickTOD(page, 'Dusk')
  await page.screenshot({ path: `${OUT}/water-dusk.png` })
  console.log('captured dusk')

  await clickTOD(page, 'Night')
  await page.screenshot({ path: `${OUT}/water-night.png` })
  console.log('captured night')

  await clickTOD(page, 'Day')

  // Control shot: amplitude back to 0, Backyard (plot 0).
  await setAmplitude(page, 0)
  await page.evaluate(() => window.__G.actions.gotoField(0))
  await new Promise((r) => setTimeout(r, 1200))
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === 'Day')?.click()
    btns.find((b) => b.textContent.trim() === 'Clear')?.click()
  })
  await new Promise((r) => setTimeout(r, 800))
  await page.screenshot({ path: `${OUT}/water-backyard-control.png` })
  console.log('captured backyard control')

  await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
