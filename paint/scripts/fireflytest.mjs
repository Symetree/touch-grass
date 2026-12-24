// The Meadow's fireflies: when they are out, how they flash and fly, what they do in the rain, under the mower, by the
// cursor and in a fast world, and that their light is there with them and gone without them. Needs the dev server.
//   node scripts/fireflytest.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190'
let browser, page
const problems = []
before(async () => {
  browser = await launch()
  page = await browser.newPage()
  await page.setViewport({ width: 640, height: 360 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && /shader|program/i.test(m.text()) && problems.push(m.text()))
  await page.goto(SITE)
  await page.waitForFunction(() => window.__paint)
  await page.evaluate(() => {
    const g = window.__paint
    window.requestAnimationFrame = () => 0 // (only step() moves anything)
    g.P.tod.speed = 0
    window.at = (h) => { g.P.tod.hour = h; g.sync(); g.step(1) }
    window.out = () => { const f = g.fireflies.flies; return { wing: f.filter((q) => !q.sits).length, lit: f.filter((q) => q.lit >= 0 && q.dim > 0.1).length, drawn: g.fireflies.mesh.visible ? g.fireflies.mesh.geometry.instanceCount : 0, light: g.U.uFlyK.value.x } }
  })
})
after(() => browser?.close())

test('none by day, the first after sunset, the most in the early night, fewer toward morning', async () => {
  const n = await page.evaluate(() => [13, 18.5, 19.3, 21, 3, 7].map((h) => { const g = window.__paint; window.at(h); g.step(h === 21 || h === 3 ? 60 : 1, 0.1); return { ...window.out() } }))
  for (const i of [0, 1, 5]) assert.deepEqual([n[i].drawn, n[i].light], [0, 0])
  assert.ok(n[2].wing > 0 && n[2].wing < n[3].wing && n[4].wing < n[3].wing && n[4].wing > 0, JSON.stringify(n))
  assert.ok(n[3].drawn > 10 && n[3].light > 0, JSON.stringify(n))
})

test('one slow flash every 5 to 8 s, climbing, each in its own time', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, F = g.fireflies.flies, on = new Map(), gaps = [], climbs = [], lit = []
    window.at(21)
    for (let i = 0; i < 25 * 30; i++) {
      const was = F.map((f) => [f.lit, f.y])
      g.step(1, 1 / 30)
      lit.push(window.out().lit)
      F.forEach((f, k) => {
        if (f.her) return
        if (was[k][0] < 0 && f.lit >= 0) { if (on.has(k)) gaps.push((i - on.get(k).i) / 30); on.set(k, { i, y: f.y }) }
        if (was[k][0] >= 0 && f.lit < 0 && on.has(k)) climbs.push(was[k][1] - on.get(k).y)
      })
    }
    const med = (a) => a.sort((x, y) => x - y)[a.length >> 1]
    return { gap: med(gaps), climb: med(climbs), min: Math.min(...lit), max: Math.max(...lit) }
  })
  assert.ok(r.gap > 5 && r.gap < 8, JSON.stringify(r))
  assert.ok(r.climb > 0.12 && r.climb < 0.7, JSON.stringify(r))
  assert.ok(r.max < 2.6 * r.min, `never all together: ${JSON.stringify(r)}`)
})

test('they go down into the grass as rain starts and come up again as it dries', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, run = (s) => { for (let i = 0; i < s * 10; i++) g.step(1, 0.1); return window.out() }
    window.at(21)
    const dry = run(1)
    g.weather('rain')
    const soon = run(2), wet = run(25)
    g.weather('clear')
    const after = run(6), back = run(90)
    return { dry, soon, wet, after, back }
  })
  assert.ok(r.soon.wing > 0, 'not all at once')
  assert.deepEqual([r.wet.wing, r.wet.drawn, r.wet.light], [0, 0, 0])
  assert.ok(r.after.wing < 0.5 * r.dry.wing && r.back.wing > 0.8 * r.dry.wing, JSON.stringify(r))
})

test('those by the mower start up dark; the cursor parts them', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, F = g.fireflies.flies, by = (x, z, R) => F.filter((f) => Math.hypot(f.x - x, f.z - z) < R)
    window.at(21)
    g.step(10, 0.1)
    const near = by(0, 0, 0.9)
    g.mow([[-0.4, 0], [0.4, 0]])
    g.step(15, 1 / 30)
    const bright = near.filter((f) => f.lit >= 0 && f.dim > 0.2).length
    let close = 0
    for (let i = 0; i < 60; i++) { g.pointer.over = true; g.pointer.x = 3; g.pointer.z = 0; g.step(1, 0.1); if (i > 20) close += by(3, 0, 0.35).filter((f) => !f.sits).length }
    g.pointer.over = false
    return { near: near.length, bright, close: close / 39 }
  })
  assert.equal(r.bright, 0)
  assert.ok(r.close < 0.2, JSON.stringify(r))
})

test('a fast world does not make them flicker, and a strong wind keeps them low and few', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
    const wing = () => g.fireflies.flies.filter((f) => !f.sits), high = () => mean(wing().map((f) => f.y - f.grass))
    window.at(21)
    g.state.speed = 8
    const F = g.fireflies.flies, a = F.map((f) => f.next + f.lit)
    g.step(1, 0.4) // (a frame of a 20th of a second)
    const moved = Math.max(...F.map((f, i) => (f.lit >= 0 ? f.lit : 0)).filter((v) => v < 0.11))
    g.state.speed = 1
    g.step(20, 0.1)
    const calm = { n: wing().length, y: high() }
    const was = g.P.wind.strength
    g.P.wind.strength = 1.5; g.sync()
    g.step(150, 0.1)
    const gale = { n: wing().length, y: high() }
    g.P.wind.strength = was; g.sync()
    return { moved, calm, gale }
  })
  assert.ok(r.moved <= 0.11, JSON.stringify(r))
  assert.ok(r.gale.n < 0.7 * r.calm.n && r.gale.y < 0.8 * r.calm.y, JSON.stringify(r))
})

test('no light off the Meadow, and no errors', async () => {
  const k = await page.evaluate(() => { window.at(22); __paint.setMap('stream'); __paint.step(2); return [__paint.U.uFlyK.value.x, __paint.fireflies.mesh.visible] })
  assert.deepEqual(k, [0, false])
  assert.deepEqual(problems, [])
})
