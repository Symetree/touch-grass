// One-off verification for brief-normandy-stream.md — not part of the
// build. Screenshots Normandy with the stream at the default amplitude,
// a near-edge closeup crop (locked camera, so "near edge" = bottom of the
// same frame), plus a control shot of another plot. Run:
//   node scripts/verify-stream.mjs (dev server must be up on :5183)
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

async function forceDayClear(page) {
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === 'Day')?.click()
    btns.find((b) => b.textContent.trim() === 'Clear')?.click()
  })
  await new Promise((r) => setTimeout(r, 800))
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
  await forceDayClear(page)

  // Default tunable amplitude (1.5) — full plot, "looking down the plot".
  await setAmplitude(page, 1.5)
  await new Promise((r) => setTimeout(r, 600))
  await page.screenshot({ path: `${OUT}/stream-full-amp1.5.png` })
  console.log('captured full plot @ amp 1.5')

  // Near-edge closeup — bottom third of the same locked-camera frame,
  // where the stream is widest (~230px) and the waterline/cull reads best.
  await page.screenshot({ path: `${OUT}/stream-near-edge.png`, clip: { x: 0, y: 600, width: 1600, height: 300 } })
  console.log('captured near-edge crop')

  // Also try amp 2.5 to stress-test whether swells ever pinch the channel.
  await setAmplitude(page, 2.5)
  await new Promise((r) => setTimeout(r, 600))
  await page.screenshot({ path: `${OUT}/stream-full-amp2.5.png` })
  console.log('captured full plot @ amp 2.5')

  // Dusk, to sanity-check the Fresnel sky-colour mirror tracks weather.
  await setAmplitude(page, 1.5)
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === 'Dusk')?.click()
  })
  await new Promise((r) => setTimeout(r, 1500))
  await page.screenshot({ path: `${OUT}/stream-dusk.png` })
  console.log('captured dusk')

  // Control shot: amplitude back to 0, switch to Backyard (plot 0) — must
  // look identical to before this feature existed (no water tint at all).
  await forceDayClear(page)
  await setAmplitude(page, 0)
  await page.evaluate(() => window.__G.actions.gotoField(0))
  await new Promise((r) => setTimeout(r, 1200))
  await forceDayClear(page)
  await page.screenshot({ path: `${OUT}/stream-backyard-control.png` })
  console.log('captured backyard control')

  await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
