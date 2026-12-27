// The Meadow's weather: W and its list step through the rains, each heavier than the last, they ease in, and once the
// grass has dried the day is exactly the clear one it was. Needs the dev server.
//   node scripts/raintest.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190'
const LEVELS = ['clear', 'drizzle', 'light', 'rain', 'downpour']
let browser, page
const problems = []
before(async () => {
  browser = await launch()
  page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 720 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && /shader|program/i.test(m.text()) && problems.push(m.text()))
  await page.goto(SITE)
  await page.waitForFunction(() => window.__paint && document.querySelector('select[data-act=weather]'))
  await page.evaluate(() => {
    const g = window.__paint
    g.P.tod.speed = 0
    g.state.held = true // (only step() moves the weather)
    // everything the weather touches
    window.look = () => JSON.stringify([...['uLight', 'uLight2', 'uSheen', 'uRayP', 'uBg', 'uWind', 'uRain'].map((k) => g.U[k].value.toArray()), [...g.U.uLut.value.image.data].join()])
    window.drawn = () => ({ rain: g.U.uRain.value.z, sun: g.meadow.wx.sun, wet: g.U.uRain.value.x })
  })
})
after(() => browser?.close())
const weather = () => page.$eval('select[data-act=weather]', (s) => s.value)
const run = (s) => page.evaluate((n) => { for (let i = 0; i < n; i++) window.__paint.step(5, 1 / 10) }, s * 2)

test('the Meadow opens clear, with its five weathers in the list', async () => {
  assert.equal(await weather(), 'clear')
  assert.deepEqual(await page.$$eval('select[data-act=weather] option', (o) => o.map((e) => e.value)), LEVELS)
  assert.equal(await page.$eval('.pick.wx', (e) => e.getBoundingClientRect().width > 0), true)
  assert.equal((await page.evaluate(() => window.drawn())).rain, 0)
})

test('each rain in the Weather list is heavier than the one before, darker and wetter, and clear is none', async () => {
  let was = await page.evaluate(() => window.drawn())
  for (const k of [...LEVELS.slice(1), 'clear']) {
    await page.select('[data-act=weather]', k)
    assert.equal(await weather(), k)
    if (k === 'clear') break
    await page.evaluate((k) => { window.__paint.weather(k, true); window.__paint.step(1) }, k)
    const now = await page.evaluate(() => window.drawn())
    assert.ok(now.rain > was.rain && now.sun < was.sun && now.wet > was.wet, k)
    was = now
  }
})

for (const on of [true, false]) test(`rain eases in, and once it is over the clear day comes back as it was (time of day ${on ? 'on' : 'off'})`, async () => {
  await page.evaluate((on) => { const g = window.__paint; g.P.tod.on = on; g.weather('clear', true); g.sync(); window.clear = window.look(); g.weather('downpour') }, on)
  await run(1)
  const soon = await page.evaluate(() => window.drawn())
  assert.ok(soon.rain > 0 && soon.rain < 1.1, `after a second: ${soon.rain}`)
  await run(30)
  assert.ok((await page.evaluate(() => window.drawn())).rain > 1.15)
  await page.evaluate(() => window.__paint.weather('clear'))
  await run(12)
  const drying = await page.evaluate(() => window.drawn())
  assert.ok(drying.rain < 0.02 && drying.wet > 0.05, `the grass is still wet: ${JSON.stringify(drying)}`)
  await run(80)
  assert.equal(await page.evaluate(() => window.look() === window.clear), true)
})

test('the Meadow keeps its weather while you are on another map, which has none of it', async () => {
  await page.evaluate(() => { const g = window.__paint; g.P.tod.on = true; g.weather('rain', true); g.setMap('snow') })
  assert.equal(await page.evaluate(() => window.drawn().rain), 0)
  await page.evaluate(() => window.__paint.setMap('meadow'))
  assert.equal(await weather(), 'rain')
  assert.ok((await page.evaluate(() => window.drawn())).rain > 0.5)
  assert.deepEqual(problems, [])
})
