// Dropdown + Svalbard-snow stills for plot climate readout. Dev server on :5173.
import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const URL = 'http://localhost:5173/?dev'
const OUT = process.env.SHOT_OUT || '../.cursor/shots/plot-climate-readout'

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)) }

async function dismissToasts(page) {
  await page.evaluate(() => {
    document.querySelectorAll('[data-sonner-toast]').forEach((el) => el.remove())
  })
}

async function clipAround(page, selector, pad = 16) {
  const handle = await page.$(selector)
  const box = await handle.boundingBox()
  return {
    x: Math.max(0, box.x - pad),
    y: Math.max(0, box.y - pad),
    width: box.width + pad * 2,
    height: box.height + pad * 2,
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    defaultViewport: { width: 1600, height: 900 },
  })
  const page = await browser.newPage()
  await page.goto(URL, { waitUntil: 'networkidle0' })
  await page.waitForFunction('window.__G && window.__G.S && window.__G.S.run', { timeout: 20000 })

  // Own 0–4 so the unclaimed preview is Sinai (three-axis strip).
  await page.evaluate(() => {
    const G = window.__G
    G.S.run.coins = 1e9
    while (G.S.run.ownedCount < 5) G.actions.buyField()
  })
  await dismissToasts(page)
  await sleep(400)

  await page.waitForSelector('button[aria-label="Select plot"]')
  const handle = await page.$('button[aria-label="Select plot"]')
  const box = await handle.boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForSelector('[data-slot="dropdown-menu-content"]', { timeout: 5000 })
  await sleep(300)
  await page.screenshot({ path: `${OUT}/dropdown.png` })
  console.log('dropdown')

  // Close menu, go to Svalbard, force snow, crop the trigger (climate vs weather).
  await page.keyboard.press('Escape')
  await sleep(200)
  await page.evaluate(() => {
    const G = window.__G
    G.actions.gotoField(4)
    G.actions.forceWeather('rain')
    G.actions.forcePhase(0.3)
  })
  await dismissToasts(page)
  await sleep(800)
  const triggerClip = await clipAround(page, 'button[aria-label="Select plot"]', 24)
  await page.screenshot({ path: `${OUT}/svalbard-snow.png`, clip: triggerClip })
  console.log('svalbard-snow')

  // Sinai trigger — DropletOff beside ZodiacAquarius at real HUD size.
  await page.evaluate(() => {
    const G = window.__G
    while (G.S.run.ownedCount < 6) G.actions.buyField()
    G.actions.gotoField(5)
    G.actions.forceWeather('clear')
    G.actions.forcePhase(0.3)
  })
  await dismissToasts(page)
  await sleep(600)
  const sinaiClip = await clipAround(page, 'button[aria-label="Select plot"]', 24)
  await page.screenshot({ path: `${OUT}/sinai-trigger.png`, clip: sinaiClip })
  console.log('sinai-trigger')

  await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
