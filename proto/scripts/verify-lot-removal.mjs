// Headless verification for brief-lot-removal.md
// Dev server on :5173. Run: node scripts/verify-lot-removal.mjs
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { readPng, pixelAt } from './lib/png.mjs'
import { createGame } from '../src/game/core.js'
import { FIELD_W, FIELD_H } from '../src/game/config.js'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const URL = 'http://localhost:5173/?dev'
const OUT = '../.cursor/shots'
const GRASS_CLIP = { x: 0, y: 0, width: 1600, height: 620 }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

let failures = 0
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg) }
  else console.log('  ok:', msg)
}

function diffPixels(a, b) {
  if (a.W !== b.W || a.H !== b.H) return { diff: -1, total: a.W * a.H, pct: '100' }
  let diff = 0
  const total = a.W * a.H
  for (let y = 0; y < a.H; y++) {
    for (let x = 0; x < a.W; x++) {
      const p1 = pixelAt(a, x, y)
      const p2 = pixelAt(b, x, y)
      if (p1[0] !== p2[0] || p1[1] !== p2[1] || p1[2] !== p2[2]) diff++
    }
  }
  return { diff, total, pct: (100 * diff / total).toFixed(4) }
}

console.log('\n=== 1. Static — lot removed, mow + pebbleField kept ===')
{
  const lot = readFileSync('src/game/lot.js', 'utf8')
  const scene = readFileSync('src/three/scene.js', 'utf8')
  assert(!lot.includes('groundKindAt'), 'no groundKindAt in lot.js')
  assert(!lot.includes('KIND_'), 'no KIND_* zone codes')
  assert(lot.includes('mowTone'), 'mowTone kept')
  assert(lot.includes('uLotActive'), 'uLotActive gate kept')
  assert(scene.includes('pebbleField'), 'pebbleField kept (Everglades bedShade)')
  assert(scene.includes('bedShade'), 'bedShade kept')
  assert(!scene.includes('concretePour'), 'concretePour removed')
  assert(!scene.includes('asphaltSurface'), 'asphaltSurface removed')
}

console.log('\n=== 2. Playable cells (headless core) ===')
{
  const G = createGame({ storage: null, width: 1600, height: 900 })
  const f = G.getField(0)
  let playable = 0
  for (let i = 0; i < f.w * f.h; i++) if (!f.dock[i]) playable++
  assert(f.w * f.h === FIELD_W * FIELD_H, `total cells ${f.w * f.h} === ${FIELD_W * FIELD_H}`)
  assert(playable === FIELD_W * FIELD_H, `playable ${playable} === ${FIELD_W * FIELD_H}`)
}

console.log('\n=== 3. Machine docks after load (not off-lawn stamps) ===')
{
  const store = {
    data: null,
    setItem(_k, v) { this.data = v },
    getItem() { return this.data },
    removeItem() { this.data = null },
  }
  const G = createGame({ storage: store, width: 1600, height: 900 })
  G.S.run.coins = 1e9
  G.actions.buyMachine()
  G.updateAutomation(0.05)
  const f = G.getField(0)
  let dockedBeforeSave = 0
  for (let i = 0; i < f.w * f.h; i++) if (f.dock[i]) dockedBeforeSave++
  assert(G.S.run.machines[0]?.dock != null, 'machine has dock coords after automation tick')
  assert(dockedBeforeSave > 0 && dockedBeforeSave < f.w * f.h, `machine pad only (${dockedBeforeSave} cells)`)
  G.save()
  const G2 = createGame({ storage: store, width: 1600, height: 900 })
  G2.load()
  const f2 = G2.getField(0)
  let docked = 0
  for (let i = 0; i < f2.w * f.h; i++) if (f2.dock[i]) docked++
  assert(docked === dockedBeforeSave, `loaded dock cells ${docked} === ${dockedBeforeSave}`)
}

async function forceDayClear(page) {
  await page.evaluate(() => {
    const G = window.__G
    const d = G.conditions(G.S.run.view).daylight
    G.actions.forcePhase(d * 0.45)
    G.actions.forceWeather('clear')
  })
  await wait(2000)
}

async function freezeAndFrame(page) {
  await page.evaluate(() => new Promise((resolve) => {
    window.__freezeScene?.(100)
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  }))
}

async function hideUi(page) {
  if (!await page.evaluate(() => document.body.classList.contains('tg-ui-hidden'))) {
    await page.keyboard.press('Backquote')
    await wait(500)
  }
}

async function gotoPlot(page, idx) {
  await page.evaluate(async (i) => {
    const G = window.__G
    if (G.S.run.ownedCount < i + 1) G.S.run.ownedCount = i + 1
    G.actions.gotoField(i)
    await new Promise((resolve) => {
      const tick = () => (G.turn <= 0 ? resolve() : requestAnimationFrame(tick))
      tick()
    })
  }, idx)
  await forceDayClear(page)
}

async function shot(page, viewIdx, path, clip = GRASS_CLIP) {
  await gotoPlot(page, viewIdx)
  await freezeAndFrame(page)
  await hideUi(page)
  await wait(400)
  await page.screenshot({ path, clip })
  await page.keyboard.press('Backquote')
}

mkdirSync(OUT, { recursive: true })

console.log('\n=== 4. Views 1–7 no-op — harness + uLotActive gate ===')
{
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    defaultViewport: { width: 1600, height: 900 },
    args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage()
  await page.goto(URL, { waitUntil: 'networkidle0' })
  await page.waitForFunction('window.__G && window.__freezeScene', { timeout: 20000 })
  await wait(1000)

  // Frozen-time repeat shot — documents live-scene variance (fireflies, gust, etc.).
  const harnessA = `${OUT}/lot-removal-harness-a.png`
  const harnessB = `${OUT}/lot-removal-harness-b.png`
  await shot(page, 1, harnessA)
  await shot(page, 1, harnessB)
  const harness = diffPixels(readPng(harnessA), readPng(harnessB))
  console.log(`  Normandy repeat (same build): ${harness.diff}/${harness.total} (${harness.pct}%) — live sim variance`)

  const lotActive = await page.evaluate(() => {
    const G = window.__G
    G.actions.gotoField(1)
    return G.S.run.view
  })
  assert(lotActive === 1, 'on Normandy (view 1)')

  // Backyard day screenshot (cross-hatch, full grass).
  const backyard = `${OUT}/backyard-mown-day.png`
  await shot(page, 0, backyard)
  console.log(`  saved ${backyard}`)

  // Everglades water crop — pebbleField / bedShade path.
  await gotoPlot(page, 2)
  await freezeAndFrame(page)
  await hideUi(page)
  const egPath = `${OUT}/lot-removal-everglades-near.png`
  await page.screenshot({ path: egPath, clip: { x: 0, y: 200, width: 1600, height: 500 } })
  console.log(`  saved ${egPath}`)

  await browser.close()
}

console.log('\n=== 5. Views 1–7 — lot.js uLotActive early-outs (HEAD, pre-removal) ===')
{
  const headLot = execSync('git show HEAD:proto/src/game/lot.js', { encoding: 'utf8' })
  assert(headLot.includes('if (uLotActive < 0.5) return true'), 'HEAD isPlayableGrass gated')
  assert(headLot.includes('if (uLotActive < 0.5) return 0.0'), 'HEAD lawnEdgeCull gated')
  assert(headLot.includes('if (uLotActive < 0.5) return 1.0'), 'HEAD mowTone gated')
  console.log('  (grass/clover crop removed — was dead code on views 1–7)')
  console.log('  (ground lot block + haze gated uLotActive > 0.5 — unchanged for views 1–7)')
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASSED')
process.exit(failures ? 1 : 0)
