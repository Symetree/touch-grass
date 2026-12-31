// The Exotic Ice: its ice is as high to the code as on the screen; the middle can be seen over what stands round it, from every side; its grass is
// cut and sown, on the ice alone; its blocks throw shadows; its snow is brushed off, and comes back only as it snows; and the Exotic Beach is itself again after it. Needs the dev server.
//   node scripts/icetest.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190'
let browser, page
const problems = []
before(async () => {
  browser = await launch()
  page = await browser.newPage()
  await page.setViewport({ width: 480, height: 270 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => (m.type() === 'error' || m.type().startsWith('warn')) && /THREE|shader|program|WebGL: /i.test(m.text()) && problems.push(m.text().slice(0, 400)))
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = () => 0 }) // (only step() moves anything)
  await page.goto(`${SITE}/?map=ice`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__paint, { timeout: 120000 })
  await page.evaluate(() => { const g = window.__paint; g.P.tod.speed = 0; g.weather('calm', true); g.step(1, 1 / 30) })
}, { timeout: 240000 })
after(() => browser?.close())

test('its ice is as high to the code as on the screen', async () => {
  const r = await page.evaluate(() => {
    // (after a step so long that nothing is left of what was there, the sea's marks say where the ice stands clear of it)
    const g = window.__paint
    g.fields.stepSwash(60, 1, null)
    const rt = g.fields.swashRT(), n = rt.width, a = new Uint16Array(n * n * 4)
    g.renderer.readRenderTargetPixels(rt, 0, 0, n, n, a)
    let off = 0, all = 0
    for (let k = 0; k < 40000; k++) {
      const i = Math.floor(n * Math.random()), j = Math.floor(n * Math.random()), x = ((i + 0.5) * 56) / n - 28, z = ((j + 0.5) * 56) / n - 28, over = g.swellAt(x, z) - g.lie.terrainHeight(x, z)
      if (Math.abs(over) < 0.15) continue
      all++
      if (a[(j * n + i) * 4 + 1] > 0 !== over > 0) off++
    }
    return { all, off: off / all }
  })
  assert.ok(r.all > 20000 && r.off < 0.01, JSON.stringify(r)) // (texels at the foot of a wall fall on either side of it)
})

test('the middle is seen over what stands round it, from every side', async () => {
  const hidden = await page.evaluate(() => {
    const g = window.__paint, out = [], C = g.P.cam, D = 1.5 * C.dist, p = (C.pitch * Math.PI) / 180, y0 = g.lie.terrainHeight(0, 0)
    for (let a = 0; a < 360; a += 5) for (let r = 1; r < D * Math.cos(p); r += 0.2) {
      const x = r * Math.cos((a * Math.PI) / 180), z = r * Math.sin((a * Math.PI) / 180)
      if (g.lie.terrainHeight(x, z) > y0 + 0.1 + r * Math.tan(p)) { out.push([a, +r.toFixed(1)]); break }
    }
    return out
  })
  assert.deepEqual(hidden, [])
})

test('its grass is cut and sown on the ice, and nothing takes root in the sea or on the small floes that ride it', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, veg = g.lie.vegAt, h = g.lie.terrainHeight, out = {}
    const flown = () => { let n = 0; for (let i = 0; i < g.clippings.max; i++) if (g.clippings.at(i).st >= 1) n++; return n }
    const find = (ok) => { for (let r = 0.5; r < 24; r += 0.25) for (let a = 0; a < 6.28; a += 0.2) { const x = r * Math.cos(a), z = r * Math.sin(a); if (ok(x, z) && ok(x + 0.5, z) && ok(x - 0.5, z)) return [x, z] } }
    const round = (x, z, ok) => [...Array(16)].every((_, i) => ok(x + (0.8 + 1.1 * (i & 1)) * Math.cos(i * 0.3927), z + (0.8 + 1.1 * (i & 1)) * Math.sin(i * 0.3927))) // (clear of the edge by more than a stroke is wide)
    const at = { grass: find((x, z) => veg(x, z) > 0.8), snow: find((x, z) => round(x, z, (x, z) => h(x, z) > 0.4 && veg(x, z) < 0.01)), sea: find((x, z) => round(x, z, (x, z) => h(x, z) < -1)), floe: find((x, z) => h(x, z) > 0.05 && h(x, z) < 0.24 && round(x, z, (x, z) => h(x, z) < 0.24)) }
    for (const k in at) {
      const [x, z] = at[k], path = [[x - 0.5, z], [x + 0.5, z]]
      g.clear(); g.clippings.clear(); g.mow(path); g.step(1, 1 / 60)
      const cut = flown()
      g.clear(); g.clippings.clear(); g.sow('rye', path); g.splash.clear(); g.clippings.clear(); g.state.now += 90; g.sync()
      g.mow(path); g.step(1, 1 / 60)
      out[k] = { cut, sown: flown() }
    }
    g.clear()
    return out
  })
  assert.ok(r.grass.cut > 5 && r.snow.cut === 0 && r.snow.sown > 5 && r.sea.cut === 0 && r.sea.sown === 0 && r.floe.cut === 0 && r.floe.sown === 0, JSON.stringify(r))
})

test('its blocks throw shadows: a little behind them at noon, far over the sea before the walls late in the day, none by the light of the sky alone', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, half = (h) => { const e = (h >> 10) & 31, m = h & 1023; return e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24 }, was = g.P.tod.hour, out = {}
    for (const hour of [12, 16.8, 19.6]) {
      g.P.tod.hour = hour; g.sync(); g.step(1, 1 / 30)
      const rt = g.fields.dynRT, n = rt.width, a = new Uint16Array(n * n * 4)
      g.renderer.readRenderTargetPixels(rt, 0, 0, n, n, a)
      let dark = 0, all = 0
      for (let x = -4; x <= 10; x += 0.2) for (let z = -8; z <= -5.5; z += 0.2) { const k = 4 * (Math.floor(((z + 40) / 80) * n) * n + Math.floor(((x + 40) / 80) * n)); all++; dark += 1 - half(a[k + 1]) / Math.max(half(a[k + 3]), 0.01) }
      out[hour] = dark / all
    }
    g.P.tod.hour = was; g.sync()
    return out
  })
  assert.ok(r[12] < 0.25 && r[16.8] > 0.6 && r[19.6] < 0.02, JSON.stringify(r))
})

test('its snow is brushed off, and comes back only as it snows', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, out = {}, open = () => +(g.sand.clock - g.sand.cutAt < g.P.ice.refill)
    const pass = (s) => { for (let i = 0; i < s; i++) g.advance(1) }
    g.weather('calm', true); g.clear(); g.step(1, 1 / 30); out.before = open()
    g.mow([[-8, 2], [-6.5, 0.6]]); g.step(1, 1 / 30); out.brushed = open()
    pass(60); out.calm = open(); out.bare = +g.sand.snowed.toFixed(2)
    g.weather('snowfall'); pass(80); out.snowed = open(); out.lies = g.sand.snowed > 0.3
    g.weather('calm', true); g.clear()
    return out
  })
  assert.deepEqual(r, { before: 0, brushed: 1, calm: 1, bare: 0, snowed: 0, lies: true })
})

test('the Exotic Beach is itself again after it, and so is this', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, look = () => [[0, 0], [-9, 0], [3, -11], [12, -1]].map(([x, z]) => +g.lie.terrainHeight(x, z).toFixed(3)), ice = look()
    g.setMap('basalt'); g.step(1, 1 / 30)
    const beach = look()
    g.setMap('ice'); g.step(1, 1 / 30)
    return { ice, beach, again: look() }
  })
  assert.deepEqual(r.again, r.ice)
  assert.ok(r.ice[2] > 3 && r.beach.every((y) => y < 2), JSON.stringify(r))
})

test('nothing went wrong in the shaders or the page', () => assert.deepEqual(problems, []))
