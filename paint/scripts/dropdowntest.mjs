// The lists that open from the HUD's and the panel's dropdowns, by mouse, finger and keys, and how the HUD and the
// panel share the window. (The panel itself: paneltest.mjs.) Needs the dev server.
//   node scripts/dropdowntest.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190', SHOTS = process.env.SHOTS // SHOTS=<folder>: stills of the lists
let browser, page
const problems = []
before(async () => {
  browser = await launch()
  page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1.5 })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.goto(`${SITE}/?map=marsh`)
  await page.waitForSelector('.panel')
  await new Promise((r) => setTimeout(r, 2500))
})
after(() => browser?.close())

const settle = () => page.evaluate(() => new Promise((r) => setTimeout(r, 200)))
const seen = () => page.evaluate(() => {
  const list = document.querySelector('.dropdown .list')
  if (!list) return null
  const b = list.getBoundingClientRect()
  return { rows: [...list.children].map((r) => r.textContent), at: list.querySelector('.at')?.textContent, on: list.querySelector('[aria-selected=true]')?.textContent, x: b.x, y: b.y, w: b.width, bottom: b.bottom, right: b.right, scrolls: list.scrollHeight > list.clientHeight + 1 }
})
const middle = (sel, text) => page.evaluate((sel, text) => {
  const e = [...document.querySelectorAll(sel)].find((e) => !text || e.textContent.includes(text))
  e.scrollIntoView({ block: 'nearest' })
  const b = e.getBoundingClientRect()
  return [b.x + b.width / 2, b.y + b.height / 2]
}, sel, text)
const value = (act) => page.$eval(`select[data-act=${act}]`, (s) => s.value)
const mown = () => page.evaluate(() => document.querySelector('.dropdown') === null)
const shot = (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` })
// have the panel show one setting, by searching for its name
const search = (key) => page.evaluate((key) => {
  const find = document.querySelector('.panel .find input')
  find.value = document.querySelector(`.panel [data-key="${key}"] .name`).textContent
  find.dispatchEvent(new Event('input'))
}, key)
const MAPS = ['Meadow', 'Snowfield', 'Dunes', 'Marsh', 'Stream', 'Volcano', 'Exotic Stream', 'Beach', 'Exotic Beach', 'Exotic Ice', 'Rocky Meadow', 'Rocky Highland', 'Rocky Falls', 'Rocky Dunes', 'Rocky Snow']

test('a press opens the list under its box, a click on a row picks it', async () => {
  await page.mouse.click(...await middle('.pick'))
  await settle()
  const s = await seen(), box = await page.$eval('.pick', (e) => { const b = e.getBoundingClientRect(); return [b.x, b.bottom, b.width] })
  assert.deepEqual(s.rows, MAPS)
  assert.equal(s.on, 'Marsh')
  assert.ok(s.x === box[0] && s.y > box[1] && s.w >= box[2])
  await page.mouse.move(...await middle('.dropdown [role=option]', 'Dunes'))
  assert.equal((await seen()).at, 'Dunes')
  await shot('map')
  await page.mouse.click(...await middle('.dropdown [role=option]', 'Stream'))
  await settle()
  assert.deepEqual([await seen(), await value('map'), await mown()], [null, 'stream', true])
})

test('one press can open, slide to a row and pick it', async () => {
  await page.mouse.move(...await middle('.pick.wx'))
  await page.mouse.down()
  await settle()
  await page.mouse.move(...await middle('.dropdown [role=option]', 'steady rain'))
  await page.mouse.up()
  await settle()
  assert.deepEqual([await seen(), await value('weather')], [null, 'rain'])
})

test('a click beside the list only closes it', async () => {
  await page.evaluate(() => { window.downs = 0; document.getElementById('view').addEventListener('pointerdown', () => window.downs++) })
  await page.mouse.click(...await middle('.pick'))
  await page.mouse.click(700, 400)
  await settle()
  assert.deepEqual([await seen(), await mown(), await page.evaluate(() => window.downs), await value('map')], [null, true, 0, 'stream'])
  await page.mouse.click(700, 400)
  assert.equal(await page.evaluate(() => window.downs), 1, 'and the next one is the field\'s')
})

test('the keys: open, move, type, pick and leave, none of them the game\'s', async () => {
  await page.focus('select[data-act=map]')
  await page.keyboard.press('Enter')
  assert.equal((await seen()).at, 'Stream')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowDown')
  assert.equal((await seen()).at, 'Snowfield')
  await page.keyboard.type('m')
  assert.equal((await seen()).at, 'Marsh')
  await page.keyboard.type('m')
  assert.equal((await seen()).at, 'Meadow')
  await page.keyboard.press('Escape')
  assert.deepEqual([await seen(), await value('map'), await page.evaluate(() => document.activeElement.dataset.act)], [null, 'stream', 'map'])
  await page.keyboard.press('ArrowDown')
  await page.keyboard.type('du')
  await page.keyboard.press('Enter')
  await settle()
  assert.deepEqual([await seen(), await value('map')], [null, 'desert'])
  await page.mouse.click(...await middle('.pick.wx'))
  await settle()
  assert.equal((await seen()).rows.length, 7)
  await shot('weather')
  await page.keyboard.press('Escape')
})

test('the panel\'s dropdowns open the same list, on the screen wherever they are', async () => {
  await page.click('.panel .head')
  // everything with a dropdown, whatever its tab
  assert.equal(await page.$$eval('.panel .pick select', (l) => l.every((s) => getComputedStyle(s).pointerEvents === 'none')), true)
  const all = await page.$$eval('.panel .row:has(.pick)', (l) => l.map((r) => r.dataset.key))
  assert.ok(all.length >= 8)
  for (const [i, key] of all.entries()) {
    await search(key)
    const at = await page.evaluate((i, key) => {
      const w = document.querySelector(`.panel [data-key="${key}"] .pick`)
      w.scrollIntoView({ block: i % 2 ? 'end' : 'center' })
      const b = w.getBoundingClientRect()
      return [b.x + 20, b.y + b.height / 2]
    }, i, key)
    await page.mouse.click(...at)
    await settle()
    const s = await seen()
    assert.ok(s && s.x >= 0 && s.y >= 0 && s.bottom <= 720 && s.right <= 1280, `${key}: ${JSON.stringify(s)}`)
    assert.equal(s.scrolls, false)
    if (i === 3 || i === 4) await shot(`panel${i}`)
    await page.keyboard.press('Escape')
  }
  // and what is picked there is what the game has
  await search('species.field')
  await page.mouse.click(...await middle('.panel [data-key="species.field"] .pick'))
  const { rows, on } = await seen(), other = rows.find((r) => r !== on)
  await page.mouse.click(...await middle('.dropdown [role=option]', other))
  await settle()
  assert.equal(await page.$eval('.panel [data-key="species.field"] select', (s) => s.selectedOptions[0].text), other)
  assert.equal(await page.evaluate(() => __paint.P.species.field), await page.evaluate(async (name) => (await import('/src/species.js')).SPECIES.find((s) => s.name === name).key, other))
  await page.click('.panel .head')
})

test('the grass to sow is listed while sowing, and only then', async () => {
  const shown = () => page.$eval('.seeds', (e) => e.checkVisibility())
  await page.click('[data-act=mow]')
  assert.equal(await shown(), false)
  await page.click('[data-act=sow]')
  await settle()
  assert.equal(await shown(), true)
  const rows = await page.$$eval('.seeds button', (l) => l.map((b) => { const [i, s] = [b.children[0], b.children[1]].map((e) => e.getBoundingClientRect()); return [s.x > i.right, s.width > 20, b.getBoundingClientRect().y, i.width === i.height] }))
  assert.ok(rows.length > 1 && rows.every(([right, name, y, square], k) => right && name && square && (!k || y > rows[k - 1][2])))
  await page.click('.seeds [data-sp=clover]')
  assert.deepEqual(await page.$$eval('.seeds .on', (l) => l.map((b) => b.textContent)), ['Clover'])
  await shot('seeds')
  await page.click('[data-act=mow]')
  assert.equal(await shown(), false)
  // (S held moves the camera, and sows nothing)
  await page.keyboard.down('s')
  assert.equal(await shown(), false)
  await page.keyboard.up('s')
})

test('the panel starts with its two tools, and they work', async () => {
  assert.equal(await page.$('#hud [data-act=clear], #hud [data-act=cam]'), null)
  assert.equal(await page.evaluate(() => document.querySelector('.panel .inside').firstElementChild.className), 'devtools')
  const camera = () => page.evaluate(() => __paint.P.view.camera)
  await page.click('.panel .head')
  await page.evaluate(() => { window.cleared = []; for (const k of ['clearMow', 'clearSpecies', 'clearHand']) { const f = __paint.fields[k]; __paint.fields[k] = (...a) => { cleared.push(k); return f(...a) } } })
  const was = await camera()
  await page.click('.devtools [data-do=cam]')
  assert.notEqual(await camera(), was)
  await page.click('.devtools [data-do=cam]')
  assert.equal(await camera(), was)
  await settle()
  await shot('devtools')
  await page.click('.devtools [data-do=clear]')
  assert.deepEqual(await page.evaluate(() => cleared.sort()), ['clearHand', 'clearMow', 'clearSpecies'])
  assert.equal(await page.evaluate(() => !!document.activeElement.closest('.devtools')), false, 'the keys stay the game\'s')
})

test('the tools and the world\'s bar keep clear of each other, the panel and the sides, at any width', async () => {
  await page.evaluate(() => { __paint.setMap('pink'); __paint.weather('storm', true) }) // (the longest names)
  for (const width of [1920, 1280, 1272, 1271, 1052, 1051, 735, 734, 375]) {
    await page.setViewport({ width, height: 720, deviceScaleFactor: 1 })
    await settle()
    // (in a window too narrow for both, the open panel lies over the bars: there it is the shut one that must not)
    for (const [tool, open] of [['mow', false], ['sow', false], ...(width > 734 ? [['mow', true], ['sow', true]] : [])]) {
      const [tools, world, panel] = await page.evaluate((tool, open) => {
        const b = document.querySelector(`[data-act=${tool}]`)
        if (!b.classList.contains('on')) b.click()
        const p = document.querySelector('.panel')
        if (p.classList.contains('open') !== open) p.querySelector('.head').click()
        return ['.tools', '.world', '.panel'].map((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom } })
      }, tool, open)
      const apart = (a, b) => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t
      assert.ok(apart(tools, world) && apart(world, panel) && apart(tools, panel), `${width}, ${tool}, ${open ? 'open' : 'shut'}: ${JSON.stringify([tools, world, panel])}`)
      assert.ok(world.r <= width && tools.b <= 720 && panel.r <= width && panel.l >= 0 && panel.b <= 720, `${width}: on the screen`)
    }
  }
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1.5 })
  await settle()
})

test('a finger: a tap opens, a tap picks, and nothing under the list is touched', async () => {
  await page.touchscreen.tap(...await middle('.pick'))
  await settle()
  assert.deepEqual((await seen()).rows, MAPS)
  await page.touchscreen.tap(...await middle('.dropdown [role=option]', 'Meadow'))
  await settle()
  assert.deepEqual([await seen(), await value('map')], [null, 'meadow'])
  assert.deepEqual(problems, [])
})
