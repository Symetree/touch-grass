// One-off verification for brief-stream-surface.md — not part of the
// build. Screenshots Normandy's stream at the default amplitude: a still,
// a motion pair ~300ms apart (to prove the surface moves on its own),
// Dawn/Dusk/Night (glint should track light), a cursor-drag disturbance
// capture, and a Backyard control shot. Run:
//   node scripts/verify-stream-surface.mjs (dev server must be up on :5173)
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
  await page.screenshot({ path: `${OUT}/surface-still.png` })
  console.log('captured still (Day/Clear, amp 1.5)')

  // Near-edge crop, same as the previous brief's verification, for a close
  // look at the bank / waterline quality with the deeper channel.
  await page.screenshot({ path: `${OUT}/surface-near-edge.png`, clip: { x: 0, y: 550, width: 1600, height: 350 } })
  console.log('captured near-edge crop')

  // Motion pair — same camera/TOD/state, ~300ms apart, cursor untouched.
  await page.screenshot({ path: `${OUT}/surface-motion-a.png`, clip: { x: 0, y: 0, width: 800, height: 500 } })
  await new Promise((r) => setTimeout(r, 300))
  await page.screenshot({ path: `${OUT}/surface-motion-b.png`, clip: { x: 0, y: 0, width: 800, height: 500 } })
  console.log('captured motion pair')

  // Dawn / Dusk / Night — specular colour should track TOD via uSpecColor.
  await clickTOD(page, 'Dawn')
  await page.screenshot({ path: `${OUT}/surface-dawn.png` })
  console.log('captured dawn')

  await clickTOD(page, 'Dusk')
  await page.screenshot({ path: `${OUT}/surface-dusk.png` })
  console.log('captured dusk')

  await clickTOD(page, 'Night')
  await page.screenshot({ path: `${OUT}/surface-night.png` })
  console.log('captured night')

  await clickTOD(page, 'Day')

  // Cursor hover-drag across the water — disturbance should layer on top
  // of the ambient flow, not replace it. uMouse updates on plain hover
  // (input.js), so no mousedown needed — avoids triggering Cut. Lingers
  // (with small jitter to keep uCursorSpeed alive) at one mid-channel spot
  // long enough for the ping-pong trail RT to build up a visible signal.
  let dx = 340, dy = 450
  const dragT0 = Date.now()
  while (Date.now() - dragT0 < 1400) {
    dx += (Math.random() - 0.5) * 6
    dy += (Math.random() - 0.5) * 6
    await page.mouse.move(dx, dy)
    await new Promise((r) => setTimeout(r, 16))
  }
  await page.screenshot({ path: `${OUT}/surface-cursor-drag.png` })
  console.log('captured cursor drag')

  // Control shot: amplitude back to 0, switch to Backyard (plot 0).
  await setAmplitude(page, 0)
  await page.evaluate(() => window.__G.actions.gotoField(0))
  await new Promise((r) => setTimeout(r, 1200))
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === 'Day')?.click()
    btns.find((b) => b.textContent.trim() === 'Clear')?.click()
  })
  await new Promise((r) => setTimeout(r, 800))
  await page.screenshot({ path: `${OUT}/surface-backyard-control.png` })
  console.log('captured backyard control')

  await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
