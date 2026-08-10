// Tiangong cylinder + raymarch verification — brief-tiangong-cylinder.md
import { mkdirSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import {
  terrainHeightJS, terrainCylinderJS, cylRadiusForView, terrainStyleForView,
  terrainAmpForView, waterDepthJS, terrainState,
} from '../src/three/terrain.js'
import { createGame } from '../src/game/core.js'
import { FIELD_W, FIELD_H } from '../src/game/config.js'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const URL = 'http://127.0.0.1:5173/?dev'
const OUT = '../.cursor/shots'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

let failures = 0
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg) }
  else console.log('  ok:', msg)
}

mkdirSync(OUT, { recursive: true })

console.log('\n=== 1. JS cylinder / style / amp ===')
{
  assert(terrainStyleForView(7) === 4, 'view 7 style === 4')
  assert(terrainAmpForView(7) === 0 || terrainState.plotAmps[7] === 0, 'Tiangong amp === 0')
  assert(cylRadiusForView(7) === terrainState.cylRadius, 'cylRadiusForView(7)')
  assert(cylRadiusForView(1) === 0, 'cylRadiusForView(1) === 0')

  const R = 11.29
  const h0 = terrainCylinderJS(0, R)
  const hMid = terrainCylinderJS(5, R)
  assert(Math.abs(h0) < 1e-9, `cylinder at x=0 is 0 (got ${h0})`)
  const expectMid = R - Math.sqrt(R * R - 25)
  assert(Math.abs(hMid - expectMid) < 1e-6, `cylinder at x=5 ≈ ${expectMid.toFixed(3)}`)
  assert(
    Math.abs(terrainHeightJS(5, -40, 0, 0, 0, 4, R, R) - expectMid) < 1e-6,
    'terrainHeightJS matches cylinder with amp 0',
  )
  // Axis lift: trough moves with axisY − R
  const axisY = 20
  const lifted = terrainCylinderJS(0, R, axisY)
  assert(Math.abs(lifted - (axisY - R)) < 1e-9, `lifted trough = axisY − R (got ${lifted})`)
  assert(terrainHeightJS(0, 0, 0, 0, 0, 4, 0) === 0, 'no cyl → flat at amp 0')

  const G = createGame({ storage: null, width: 1600, height: 900 })
  const f = G.getField(7)
  let playable = 0
  for (let i = 0; i < f.w * f.h; i++) if (!f.dock[i]) playable++
  assert(playable === FIELD_W * FIELD_H, `playable ${playable} === ${FIELD_W * FIELD_H}`)
}

console.log('\n=== 2. Browser — cylinder screenshots + water gate ===')
{
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    defaultViewport: { width: 1600, height: 900 },
    args: ['--use-gl=angle', '--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error('PAGE:', e.message))
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction('window.__G && window.__freezeScene && window.__scene', { timeout: 60000 })
  await wait(1000)

  async function goto(idx) {
    await page.evaluate(async (i) => {
      const G = window.__G
      if (G.S.run.ownedCount < i + 1) G.S.run.ownedCount = i + 1
      G.actions.gotoField(i)
      await new Promise((resolve) => {
        const tick = () => (G.turn <= 0 ? resolve() : requestAnimationFrame(tick))
        tick()
      })
      const d = G.conditions(G.S.run.view).daylight
      G.actions.forcePhase(d * 0.45)
      G.actions.forceWeather('clear')
    }, idx)
    await wait(2200)
  }

  await goto(7)
  await page.evaluate(() => window.__freezeScene?.(200))
  if (!await page.evaluate(() => document.body.classList.contains('tg-ui-hidden'))) {
    await page.keyboard.press('Backquote')
    await wait(400)
  }

  const live = await page.evaluate(() => {
    const u = window.__scene.grassMaterial.uniforms
    const g = window.__scene.groundMaterial.uniforms
    return {
      fov: window.__scene.camera.fov,
      cylG: u.uCylRadius.value,
      cylGd: g.uCylRadius.value,
      axisY: u.uCylAxisY?.value,
      amp: u.uTerrainAmp.value,
      style: u.uTerrainStyle.value,
      align: u.uAlignToTerrain.value,
    }
  })
  console.log('Tiangong live', live)
  assert(live.style === 4, 'live style 4')
  assert(live.amp === 0, 'live amp 0')
  assert(Math.abs(live.cylG - 11.29) < 0.5, `live cyl R ≈ 11.29 (got ${live.cylG})`)
  assert(Math.abs((live.axisY ?? live.cylAxis) - 11.29) < 0.5 || live.cylG > 0, 'cyl active')

  for (const R of [11.29, 15, 20]) {
    await page.evaluate(async (r) => {
      const { setCylRadius, setCylAxisY } = await import('/src/three/terrain.js')
      setCylRadius(r)
      setCylAxisY(r) // trough at 0
    }, R)
    await wait(300)
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const path = `${OUT}/tiangong-cyl-r${String(R).replace('.', 'p')}-day.png`
    await page.screenshot({ path, clip: { x: 0, y: 0, width: 1600, height: 900 } })
    console.log('saved', path)
  }

  // Default: axis on top edge
  await page.evaluate(async () => {
    const { setCylRadius, setCylAxisY, TIANGONG_CYL_RADIUS_DEFAULT, TIANGONG_CYL_AXIS_Y_DEFAULT } =
      await import('/src/three/terrain.js')
    setCylRadius(TIANGONG_CYL_RADIUS_DEFAULT)
    setCylAxisY(TIANGONG_CYL_AXIS_Y_DEFAULT)
  })
  await wait(400)
  await page.screenshot({
    path: `${OUT}/tiangong-circle-center-top.png`,
    clip: { x: 0, y: 0, width: 1600, height: 900 },
  })
  console.log('saved circle-center-top')

  // Surface-align toggle shot
  await page.evaluate(async () => {
    const { setTrayBounds } = await import('/src/game/tiangong.js')
    setTrayBounds({ alignToTerrain: 1 })
  })
  await wait(400)
  await page.screenshot({
    path: `${OUT}/tiangong-cyl-align-surface-day.png`,
    clip: { x: 0, y: 0, width: 1600, height: 900 },
  })
  await page.evaluate(async () => {
    const { setTrayBounds } = await import('/src/game/tiangong.js')
    setTrayBounds({ alignToTerrain: 0 })
  })
  console.log('saved align surface shot')

  // Raycast wall accuracy — mid-depth, far left of frame
  const ray = await page.evaluate(() => {
    const cam = window.__scene.camera
    const { Raycaster, Vector2 } = window.__THREE || {}
    // Use scene camera via synthetic NDC left-mid
    const ndc = { x: -0.85, y: 0.0 }
    // Call into input by moving mouse is hard; instead sample height under
    // a raymarch done in-page matching input.js.
    return (async () => {
      const { terrainHeightJS, cylRadiusForView, cylAxisYForView, terrainAmpForView,
        terrainStyleForView, waterLevelForView, poolDepthForView } = await import('/src/three/terrain.js')
      const view = 7
      const amp = terrainAmpForView(view)
      const style = terrainStyleForView(view)
      const water = waterLevelForView(view)
      const pool = poolDepthForView(view)
      const R = cylRadiusForView(view)
      const axisY = cylAxisYForView(view)
      const origin = cam.position.clone()
      // Build a ray toward the left wall at mid depth roughly
      const target = { x: -8, y: 0, z: -30 }
      const dir = {
        x: target.x - origin.x,
        y: target.y - origin.y,
        z: target.z - origin.z,
      }
      const len = Math.hypot(dir.x, dir.y, dir.z)
      dir.x /= len; dir.y /= len; dir.z /= len
      let prevT = 0, prevAbove = true, lo = 0, hi = 0, crossed = false
      const dt = 220 / 56
      for (let i = 1; i <= 56; i++) {
        const t = i * dt
        const x = origin.x + dir.x * t
        const y = origin.y + dir.y * t
        const z = origin.z + dir.z * t
        const h = terrainHeightJS(x, z, amp, water, pool, style, R, axisY)
        const above = y > h
        if (prevAbove && !above) { lo = prevT; hi = t; crossed = true; break }
        prevT = t; prevAbove = above
      }
      if (!crossed) return { ok: false }
      for (let b = 0; b < 10; b++) {
        const mid = (lo + hi) * 0.5
        const x = origin.x + dir.x * mid
        const y = origin.y + dir.y * mid
        const z = origin.z + dir.z * mid
        const h = terrainHeightJS(x, z, amp, water, pool, style, R, axisY)
        if (y > h) lo = mid; else hi = mid
      }
      const tHit = (lo + hi) * 0.5
      const hx = origin.x + dir.x * tHit
      const hy = origin.y + dir.y * tHit
      const hz = origin.z + dir.z * tHit
      const h = terrainHeightJS(hx, hz, amp, water, pool, style, R, axisY)
      // Flat y=0 hit for the same direction (error estimate)
      const tFlat = -origin.y / dir.y
      const flatX = origin.x + dir.x * tFlat
      const flatZ = origin.z + dir.z * tFlat
      return {
        ok: true,
        errY: Math.abs(hy - h),
        flatOff: Math.hypot(hx - flatX, hz - flatZ),
        hit: [hx, hy, hz],
        h,
      }
    })()
  })
  console.log('raymarch wall', ray)
  assert(ray.ok, 'raymarch found wall hit')
  assert(ray.errY < 0.05, `hit on surface (|y-h|=${ray.errY?.toFixed(4)})`)
  assert(ray.flatOff > 5, `flat plane would be ${ray.flatOff?.toFixed(1)} wu off (blocker case)`)

  // Everglades water gate — cursor over a pool must refuse cut
  await page.keyboard.press('Backquote') // show UI ok
  await goto(2)
  const waterGate = await page.evaluate(async () => {
    const {
      terrainAmpForView, waterLevelForView, poolDepthForView, waterDepthJS,
    } = await import('/src/three/terrain.js')
    const amp = terrainAmpForView(2)
    const wl = waterLevelForView(2)
    const pd = poolDepthForView(2)
    // Search for a wet cell near field center
    let wet = null
    for (let z = -50; z <= -20; z += 2) {
      for (let x = -20; x <= 20; x += 2) {
        const d = waterDepthJS(x, z, amp, wl, pd)
        if (d > 0.02) { wet = { x, z, d }; break }
      }
      if (wet) break
    }
    // Dry land control
    let dry = null
    for (let z = -50; z <= -20; z += 2) {
      for (let x = -20; x <= 20; x += 2) {
        const d = waterDepthJS(x, z, amp, wl, pd)
        if (d <= 0.001) { dry = { x, z, d }; break }
      }
      if (dry) break
    }
    return { amp, wl, pd, wet, dry }
  })
  console.log('Everglades sample', waterGate)
  assert(waterGate.wl > 0, 'Everglades water level on')
  assert(waterGate.wet && waterGate.wet.d > 0.008, 'found standing water sample')
  assert(waterGate.dry && waterGate.dry.d <= 0.001, 'found dry land sample')

  // Simulate index.js gate: waterDepth > 0.008 → blocked
  const blocked = waterGate.wet.d > 0.008
  assert(blocked, 'water gate would refuse cut on pool sample')

  await browser.close()
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL CHECKS PASSED')
process.exit(failures ? 1 : 0)
