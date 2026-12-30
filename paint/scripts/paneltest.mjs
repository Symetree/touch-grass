// The panel, Field notes: that every setting is in it once, shows what the game has and sets it, by mouse and by keys;
// its tabs, sections and search; what puts a setting back; the saved looks. Needs the dev server.
//   node scripts/paneltest.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190', SHOTS = process.env.SHOTS // SHOTS=<folder>: stills of each tab
let browser, page
const problems = []
before(async () => {
  browser = await launch()
  page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 800 })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.goto(SITE, { timeout: 60000 })
  await page.waitForFunction(() => window.__paint, { timeout: 60000 })
})
after(() => browser?.close())

const P = (key) => page.evaluate((key) => key.split('.').reduce((o, k) => o[k], __paint.P), key)
const tab = (id) => page.click(`.panel [data-tab=${id}]`)
const open = (...names) => page.evaluate((names) => { for (const f of document.querySelectorAll('.panel .fold')) if (names.includes(f.querySelector('b').textContent) && f.getAttribute('aria-expanded') === 'false') f.click() }, names)
const seen = (what) => page.$$eval(`.panel ${what}`, (l) => l.filter((e) => e.checkVisibility()).map((e) => e.dataset.key ?? e.textContent))
const search = async (text) => {
  await page.$eval('.panel .find input', (e) => { e.value = ''; e.dispatchEvent(new Event('input')) })
  await page.type('.panel .find input', text)
}
const row = (key) => `.panel [data-key="${key}"]`
const inView = (key) => page.$eval(row(key), (e) => e.scrollIntoView({ block: 'center' }))

test('every setting is in the panel once, but for those the HUD has', async () => {
  const { twice, unknown, missing, off } = await page.evaluate(async () => {
    const [{ TABS, VOLUME }, { DEFAULTS }] = await Promise.all([import('/src/settings.js'), import('/src/params.js')])
    const rows = [...TABS.flatMap((t) => t.sections.flatMap((s) => s.rows.filter((r) => r.key))), VOLUME], keys = rows.map((r) => r.key)
    const under = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? under(v, `${at}${k}.`) : [at + k])), all = under(DEFAULTS)
    const value = (r) => r.key.split('.').reduce((o, k) => o[k], DEFAULTS)
    return {
      twice: keys.filter((k, i) => keys.indexOf(k) !== i), unknown: keys.filter((k) => !all.includes(k)), missing: all.filter((k) => !keys.includes(k)),
      off: rows.filter((r) => (r.type === 'num' ? !(value(r) >= r.min && value(r) <= r.max) : r.type === 'pick' && !Object.values(r.options).includes(value(r)))).map((r) => r.key),
    }
  })
  assert.deepEqual([twice, unknown, off], [[], [], []])
  // (and what the cut blades of the Snowfield, the Dunes, the Volcano, the Exotic Dunes, the Exotic Stream and the Beach have of their own, but for their height)
  const own = ['beach.stubble.foot', 'beach.stubble.tuft', 'pink.stubble.foot', 'pink.stubble.tuft', 'exotic.stubble.foot', 'exotic.stubble.tuft', 'volcano.stubble.foot', 'volcano.stubble.tuft', 'sand.stubble.foot', 'sand.stubble.tuft', 'snow.stubble.foot', 'snow.stubble.tuft', 'snow.stubble.width']
  // (nor what the Exotic Beach's stone has no use for: it takes no rake, no wind and no ripples)
  own.push('basalt.stubble.foot', 'basalt.stubble.tuft', ...['base', 'groove', 'hold', 'refill', 'ripples', 'shade', 'slope', 'spray'].map((k) => `basalt.${k}`))
  // (nor the Exotic Ice's)
  own.push('ice.stubble.foot', 'ice.stubble.tuft', ...['base', 'dries', 'groove', 'hold', 'refill', 'ripples', 'shade', 'slope', 'spray'].map((k) => `ice.${k}`))
  // (nor the Beach's palms, which were taken out: none stand)
  own.push('beach.palms')
  assert.deepEqual(missing.sort(), ['basalt.weather', 'beach.weather', 'cam.dist', 'exotic.weather', 'ice.weather', 'marsh.weather', 'meadow.weather', 'pink.weather', 'sand.weather', 'snow.weather', 'species.sow', 'tod.hour', 'view.camera', 'volcano.weather', ...own].sort())
})

test('it is shut at first; its chip and ` open and shut it', async () => {
  const shut = () => page.$eval('.panel .inside', (e) => !e.checkVisibility())
  assert.equal(await shut(), true)
  await page.keyboard.press('`')
  assert.equal(await shut(), false)
  await page.keyboard.press('`')
  assert.equal(await shut(), true)
  await page.click('.panel .head')
  assert.equal(await shut(), false)
})

test('no name or number is cut off, in any tab, on any map', async () => {
  const wrong = [] // (told at the end, with the Meadow back, so that the tests after this one start where they should)
  for (const [map, tabs] of [['meadow', ['map', 'grass', 'light', 'view', 'music']], ['snow', ['map']], ['desert', ['map']], ['marsh', ['map']], ['stream', ['map', 'light']], ['volcano', ['map']], ['exotic', ['map', 'light']], ['pink', ['map']], ['beach', ['map', 'light']], ['basalt', ['map']], ['ice', ['map', 'light']], ['crag', ['map', 'light']], ['scree', ['map']], ['falls', ['map', 'light']], ['mesa', ['map']], ['frost', ['map']]]) {
    await page.evaluate((map) => { if (__paint.world.map !== map) __paint.setMap(map) }, map)
    for (const id of tabs) {
      await tab(id)
      for (const mode of id === 'light' && map === 'meadow' ? ['clouds', 'leaves'] : ['clouds']) {
        await page.evaluate((mode) => { __paint.P.clouds.mode = mode; for (const f of document.querySelectorAll('.panel .fold[aria-expanded=false]')) f.click() }, mode)
        const { cut, n } = await page.evaluate(() => {
          const l = [...document.querySelectorAll('.panel .name, .panel .value, .panel .fold b, .panel h4')].filter((e) => e.checkVisibility())
          return { n: l.length, cut: l.filter((e) => e.scrollWidth > e.clientWidth && e.clientWidth).map((e) => e.value ?? e.textContent) }
        })
        wrong.push(...cut.map((text) => `${map}, ${id}: ${text}`))
        if (n <= 5) wrong.push(`${map}, ${id}: only ${n} to be seen`)
      }
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/panel-${map}-${id}.png` })
    }
  }
  await page.evaluate(() => { __paint.P.clouds.mode = 'clouds'; __paint.setMap('meadow'); for (const f of document.querySelectorAll('.panel .fold[aria-expanded=true]')) f.click() })
  assert.deepEqual(wrong, [])
})

test('the Map tab has what is on the map you are on', async () => {
  await tab('map')
  await page.waitForFunction(() => document.querySelector('.panel .here b').textContent === 'Meadow')
  assert.deepEqual(await seen('.fold b'), ['Wildflowers', 'Fireflies', 'Rain'])
  await page.evaluate(() => __paint.setMap('snow'))
  assert.deepEqual([await seen('.here b'), await seen('.fold b')], [['Snowfield'], ['Snow cover', 'Mown path', 'Winter light']])
  await page.evaluate(() => __paint.setMap('meadow'))
})

test('a slider sets the game as it moves, and the keys are the game\'s again after', async () => {
  await tab('grass')
  await open('Wind')
  await inView('wind.strength')
  const was = await P('wind.strength'), bar = await (await page.$(`${row('wind.strength')} [type=range]`)).boundingBox()
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2)
  await page.mouse.down()
  await page.mouse.move(bar.x + bar.width * 0.9, bar.y + bar.height / 2)
  const now = await P('wind.strength'), blows = await page.evaluate(() => __paint.U.uWind.value.x)
  await page.mouse.up()
  assert.ok(now > 1.2 && now > was, `${now}`)
  assert.equal(blows, now, 'at once')
  assert.equal(await page.$eval(`${row('wind.strength')} .value`, (e) => e.value), now.toFixed(2))
  assert.equal(await page.evaluate(() => document.activeElement === document.body), true)
})

test('a number can be typed, stepped with the arrows, and left as it was', async () => {
  const value = `${row('wind.dirDeg')} .value`
  await page.click(value)
  await page.keyboard.type('120')
  await page.keyboard.press('Enter')
  assert.equal(await P('wind.dirDeg'), 120)
  assert.equal(await page.$eval(value, (e) => e.value), '120°')
  await page.click(value)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.down('Shift')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.up('Shift')
  assert.equal(await P('wind.dirDeg'), 131)
  await page.keyboard.type('7')
  await page.keyboard.press('Escape')
  assert.equal(await P('wind.dirDeg'), 131)
  for (const [text, want] of [['999', 360], ['grass', 360]]) { // kept in its range; what is no number is not taken
    await page.click(value)
    await page.keyboard.type(text)
    await page.keyboard.press('Enter')
    assert.equal(await P('wind.dirDeg'), want)
  }
  // none of it was a key of the game's
  assert.equal(await page.evaluate(() => __paint.world.map), 'meadow')
})

test('what is changed is marked, and goes back one by one or all in a section', async () => {
  const count = () => page.evaluate(() => [...document.querySelectorAll('.panel section')].find((s) => s.querySelector('.fold b').textContent === 'Wind').querySelector('.count:not([hidden])')?.textContent)
  assert.equal(await count(), '2')
  assert.equal(await page.$eval(row('wind.dirDeg'), (e) => e.classList.contains('changed')), true)
  await page.click(`${row('wind.dirDeg')} .undo`)
  assert.deepEqual([await P('wind.dirDeg'), await count()], [25, '1'])
  await page.click('.panel section:not([hidden]) .count:not([hidden])')
  assert.deepEqual([await P('wind.strength'), await count()], [0.5, undefined])
})

test('switches and colours', async () => {
  await tab('view')
  await open('Focus blur', 'Finish')
  await page.click(`${row('dof.on')} .flip`)
  assert.deepEqual([await P('dof.on'), await page.$eval(`${row('dof.on')} .flip`, (e) => e.getAttribute('aria-checked'))], [false, 'false'])
  await page.click(`${row('dof.on')} .undo`)
  assert.equal(await P('dof.on'), true)
  await page.click(`${row('grade.glow')} .value`)
  await page.keyboard.type('FF8800')
  await page.keyboard.press('Enter')
  assert.equal(await P('grade.glow'), '#ff8800')
  await page.click(`${row('grade.glow')} .undo`)
  // the grass colours: one of the eight
  await tab('light')
  await open('Colours')
  await page.$eval(`${row('palette')} input:nth-child(3)`, (e) => { e.value = '#aa0000'; e.dispatchEvent(new Event('input')) })
  assert.equal((await P('palette'))[2], '#aa0000')
  await page.click(`${row('palette')} .undo`)
  assert.equal((await P('palette'))[2], '#275630')
})

test('the search finds a setting in any tab and on any map, and lets go of it', async () => {
  await search('foam')
  assert.deepEqual(await seen('.row'), ['beach.foam', 'basalt.foam', 'ice.foam', 'stream.foam', 'marsh.foam'])
  assert.deepEqual(await seen('.where'), ['Beach', 'Exotic Beach', 'Stream', 'Marsh, Stream, Exotic Stream'])
  await search('wind strength')
  assert.deepEqual(await seen('.row'), ['wind.strength'])
  await search('volume')
  assert.deepEqual(await seen('.row'), ['music.volume', 'sound.volume'])
  await search('zzz')
  assert.deepEqual([await seen('.row'), await seen('p.none')], [[], ['No setting called “zzz”']])
  await page.keyboard.press('Escape')
  assert.ok((await seen('.row')).includes('palette'), 'back in the tab it was in')
  assert.equal(await page.$eval('.panel [data-tab=light]', (e) => e.getAttribute('aria-selected')), 'true')
})

test('it opens again where it was left', async () => {
  await tab('grass')
  await open('Sowing')
  await page.reload({ timeout: 60000 })
  await page.waitForFunction(() => window.__paint, { timeout: 60000 })
  await page.click('.panel .head')
  assert.equal(await page.$eval('.panel [data-tab=grass]', (e) => e.getAttribute('aria-selected')), 'true')
  assert.ok((await seen('.row')).includes('species.radius'))
})

test('a look is kept under its name, taken up again and deleted; everything can be put back', async () => {
  const set = (v) => page.evaluate((v) => { __paint.P.wind.strength = v }, v)
  await tab('looks')
  await set(1.1)
  await page.click('.panel .looks form input', { count: 3 })
  await page.keyboard.type('storm')
  await page.keyboard.press('Enter')
  assert.deepEqual(await seen('.load'), ['storm'])
  await set(0.2)
  await page.click('.panel .load')
  assert.equal(await P('wind.strength'), 1.1)
  // (each asks once more)
  await page.click('.panel .looks .wide')
  assert.equal(await P('wind.strength'), 1.1)
  await page.click('.panel .looks .wide')
  assert.equal(await P('wind.strength'), 0.5)
  await page.click('.panel .drop')
  assert.equal((await seen('.load')).length, 1)
  await page.click('.panel .drop')
  assert.deepEqual([await seen('.load'), await seen('li.none')], [[], ['No saved looks yet']])
  assert.deepEqual(problems, [])
})

test('a map that is out of the game is not in the list, not opened by its address, and its settings are not found', async () => {
  const away = await page.evaluate(async () => (await import('/src/params.js')).SHELVED)
  const list = await page.$$eval('select[data-act=map] option', (l) => l.map((o) => o.value))
  assert.deepEqual([away.filter((m) => list.includes(m)), list.length], [[], 15 - away.length])
  for (const m of away) {
    const other = await browser.newPage()
    await other.goto(`${SITE}/?map=${m}`, { timeout: 60000 })
    await other.waitForFunction(() => window.__paint, { timeout: 60000 })
    assert.equal(await other.evaluate(() => __paint.world.map), 'meadow')
    await other.close()
    await page.bringToFront()
    await search(m)
    assert.deepEqual((await seen('.row')).filter((k) => k.startsWith(`${m}.`)), [])
    await search(' ')
    await page.keyboard.press('Backspace')
  }
})

test('a map with a grass of its own keeps it when a look is taken up or all is put back, and no look carries it off', async () => {
  const go = (m) => page.evaluate((m) => __paint.setMap(m), m), field = () => P('species.field')
  const twice = async (what) => { await page.click(what); await page.click(what) } // (it asks once more)
  await tab('looks')
  for (const [map, own] of [['desert', 'stormgrass'], ['volcano', 'ashgrass'], ['exotic', 'opalgrass'], ['pink', 'glasswort'], ['beach', 'stormgrass']]) {
    await go('meadow')
    await page.evaluate(() => { __paint.P.species.field = 'rye' })
    await go(map)
    assert.equal(await field(), own)
    // kept there and taken up again there, then on the Meadow
    await page.click('.panel .looks form input', { count: 3 })
    await page.keyboard.type('mine')
    await page.keyboard.press('Enter')
    await page.click('.panel .load')
    assert.equal(await field(), own, map)
    await go('meadow')
    assert.equal(await field(), 'rye', map)
    await page.click('.panel .load')
    assert.equal(await field(), 'rye', map)
    await twice('.panel .drop')
    // all put back there: its own there, the first one elsewhere
    await go(map)
    await twice('.panel .looks .wide')
    assert.equal(await field(), own, map)
    // another grass picked there is put back to the map's own
    await search('Grows here')
    assert.equal(await page.$eval(row('species.field'), (e) => e.classList.contains('changed')), false, map)
    await page.select(`${row('species.field')} select`, await page.$eval(`${row('species.field')} select`, (s) => [...s.options].find((o) => /rye/i.test(o.text)).value))
    assert.equal(await field(), 'rye', map)
    await page.click(`${row('species.field')} .undo`)
    assert.equal(await field(), own, map)
    await search(' ')
    await page.keyboard.press('Backspace')
    await tab('looks')
    await go('meadow')
    assert.equal(await field(), 'fescue', map)
  }
  assert.deepEqual(problems, [])
})
