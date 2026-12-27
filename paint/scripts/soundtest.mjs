// The sounds, in a real (muted) Chrome: that a place is never silent and never muddy, whatever the map, the weather and the
// hour; that every file in sounds/ can be played, all of them as loud as one another; that what is done in the game has its
// own sound; that the settings act; and what comes out at the speakers. Needs the dev server.
//   node scripts/soundtest.mjs
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'
import { CALLS, LAYERS, calling, mix } from '../src/ambience.js'
import { TOUCHES } from '../src/handsounds.js'

const SITE = process.env.SITE || 'http://localhost:5190'
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000))
const BORROW = ['opalgrass', 'glasswort'] // the grasses with no sound of their own yet: they have fescue's (handsounds.js)
const voice = (grass) => (BORROW.includes(grass) ? 'fescue' : grass)
const dB = (power) => 10 * Math.log10(power + 1e-12)

let browser
// (sound needs a click or a key, as in people's own browsers)
before(async () => { browser = await launch({ args: ['--autoplay-policy=document-user-activation-required'] }) })
after(() => browser?.close())

// a page in its own window, so that several can run at once; what the browser complains about is in `problems`
async function blank() {
  const page = await (await browser.createBrowserContext()).newPage()
  await page.setViewport({ width: 960, height: 600 })
  page.problems = []
  page.on('pageerror', (e) => page.problems.push(e.message))
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) page.problems.push(m.text()) })
  return page
}
// an empty page of the game's own site: its modules, without the game
async function empty() {
  const page = await blank()
  await page.setRequestInterception(true)
  page.on('request', (r) => (r.isNavigationRequest() ? r.respond({ contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,">' }) : r.continue()))
  await page.goto(SITE)
  return page
}
// the game, at noon, and the day standing still
async function game(map = 'meadow') {
  const page = await blank()
  await page.goto(`${SITE}/?map=${map}`, { timeout: 60000 })
  await page.waitForFunction(() => window.__paint, { timeout: 60000 })
  await page.evaluate((map) => { if (__paint.world.map !== map) __paint.setMap(map); __paint.P.tod.speed = 0; __paint.P.tod.hour = 12 }, map) // (a map out of the game has no address: SHELVED in params.js)
  return page
}
// the same once it may sound, with all its effects loaded
async function awake(map) {
  const page = await game(map)
  await page.mouse.click(480, 200)
  await page.waitForFunction(() => __paint.sound.running)
  await page.evaluate(async () => {
    const { SOUNDS } = await import('/src/sounds.js')
    await Promise.all(Object.keys(SOUNDS).filter((n) => !/^(ambience|calls)/.test(n)).map(__paint.sound.load))
  })
  // (what that click did is heard once the speakers are open, which may take a while: sound.js)
  await page.waitForFunction(() => __paint.sound.heard.length, { timeout: 3000 }).catch(() => {})
  await wait(0.3)
  await heard(page)
  return page
}
// the effects heard since this was last asked, each once
const heard = (page) => page.evaluate(() => [...new Set(__paint.sound.heard.splice(0).map((h) => h.name))])
// a stroke right across the screen, y of the way down it
async function stroke(page, y = 0.5) {
  await page.mouse.move(115, 600 * y)
  await page.mouse.down()
  for (let i = 1; i <= 24; i++) { await page.mouse.move(115 + 30 * i, 600 * (y + 0.05 * Math.sin(i / 3))); await wait(0.016) }
  await page.mouse.up()
  await wait(0.25)
}

describe('the sounds', { concurrency: 3 }, () => {
  test('what a place sounds like', async (t) => {
    // how things stand on every map, in all its weathers, through the day: as the game has it
    const page = await game()
    const states = await page.evaluate(() => {
      const g = __paint, all = [], list = (act) => [...document.querySelector(`select[data-act=${act}]`).options]
      for (const { value: map } of list('map')) {
        g.setMap(map)
        for (const { value, textContent: sky } of list('weather')) {
          g.weather(value, true)
          g.sync()
          for (let hour = 0; hour < 24; hour += 1.5) { g.P.tod.hour = hour; for (const at of map === 'falls' ? [{ gorge: 0 }, { gorge: 1 }] : [{}]) all.push({ ...g.listen(), ...at, sky }) }
        }
      }
      return all
    })
    await page.close()
    const at = (a) => `${a.map}, ${a.sky}, ${a.hour}:00`
    // every layer as it leaves its filters, at its full: how loud it is, and its power in each octave from 63 Hz
    const other = await empty()
    const layers = await other.evaluate(async () => {
      const [{ survey, seam, power, amp }, { LAYERS }, { SOUNDS }] = await Promise.all(['sound', 'ambience', 'sounds'].map((m) => import(`/src/${m}.js`)))
      const S = 6, OCTAVES = [63, 125, 250, 500, 1000, 2000, 4000, 8000]
      return Object.fromEntries(await Promise.all(Object.entries(LAYERS).map(async ([name, L]) => {
        const c = new OfflineAudioContext(2 + OCTAVES.length, 48000 * S, 48000), b = await c.decodeAudioData(await (await fetch(SOUNDS[`ambience/${L.of ?? name}`][0].url)).arrayBuffer())
        const { from, to, gain } = survey(b, true), end = seam(b, from, to), out = new ChannelMergerNode(c, { numberOfInputs: 2 + OCTAVES.length }), sides = new ChannelSplitterNode(c, { numberOfOutputs: 2 })
        const pass = (n, type, frequency) => (frequency ? n.connect(new BiquadFilterNode(c, { type, frequency })) : n)
        const src = new AudioBufferSourceNode(c, { buffer: b, loop: true, loopStart: from / 48000, loopEnd: end / 48000 })
        const last = pass(pass(src, 'highpass', L.low), 'lowpass', L.high).connect(new GainNode(c, { gain: gain * amp(L.dB), channelCount: 2, channelCountMode: 'explicit' }))
        last.connect(sides)
        for (const side of [0, 1]) sides.connect(out, side, side)
        OCTAVES.forEach((f, i) => pass(pass(pass(pass(last, 'highpass', f), 'highpass', f), 'lowpass', 2 * f), 'lowpass', 2 * f).connect(out, 0, 2 + i))
        out.connect(c.destination)
        src.start(0, from / 48000)
        const r = await c.startRendering(), ears = { numberOfChannels: 2, getChannelData: (i) => r.getChannelData(i) }
        return [name, { loud: power(ears, 4800, 48000 * (S - 0.1)), octaves: OCTAVES.map((_, i) => r.getChannelData(2 + i).reduce((sum, v) => sum + v * v, 0) / r.length) }]
      })))
    })
    await other.close()

    await t.test('is always to be heard, and never too loud', () => {
      for (const a of states) {
        const k = mix(a), lufs = dB(Object.keys(k).reduce((sum, n) => sum + k[n] ** 2 * layers[n].loud, 0)) - 0.691
        assert.ok(lufs > -32 && lufs < -19, `${at(a)}: ${lufs.toFixed(1)} LUFS`)
      }
    })
    await t.test('is not muddy: down where sounds blur (under 500 Hz) one of them leads, however many there are', () => {
      for (const a of states) {
        const k = mix(a), of = (i) => Object.keys(k).map((n) => ({ n, power: k[n] ** 2 * layers[n].octaves[i] })).sort((p, q) => q.power - p.power), sum = (l) => l.reduce((s, x) => s + x.power, 0)
        const all = [0, 1, 2, 3, 4, 5, 6, 7].reduce((s, i) => s + sum(of(i)), 0)
        for (const i of [0, 1, 2]) {
          const here = of(i), whole = sum(here)
          if (whole < all * 0.1) continue // (so faint there that nobody would tell)
          assert.ok(here[0].power > whole / 2, `${at(a)}: from ${63 << i} Hz ${here.slice(0, 3).map((x) => `${x.n} has ${Math.round((100 * x.power) / whole)}%`).join(', ')} (LAYERS in ambience.js: raise the \`low\` of one)`)
        }
      }
    })
    await t.test('has rain while it rains, louder the harder it falls, and at no other time; thunder in a downpour', () => {
      const rain = (a) => { const k = mix(a); return (k.rain ** 2) * layers.rain.loud + (k.downpour ** 2) * layers.downpour.loud }
      for (const a of states) {
        assert.equal(rain(a) > 0, a.rain > 0, at(a))
        assert.equal(calling(a).thunder > 0, a.rain > 0.8, `thunder: ${at(a)}`)
        for (const b of states) if (b.map === a.map && b.hour === a.hour && b.rain > a.rain) assert.ok(rain(b) > rain(a), `${at(b)} against ${a.sky}`)
      }
      assert.deepEqual([...new Set(states.filter((a) => a.rain).map((a) => a.map))], ['meadow', 'desert', 'marsh', 'stream', 'beach', 'basalt', 'falls'])
    })
    await t.test('has birds by day and crickets after dusk, which make way for the rain', () => {
      for (const a of states) {
        const k = mix(a), birds = k.birds ?? k['marsh-birds'] ?? 0, crickets = k.crickets ?? 0
        if (a.hour < 4 || a.hour > 20.5) assert.equal(birds, 0, at(a))
        if (a.hour > 5.5 && a.hour < 18.8) assert.equal(crickets, 0, at(a))
        if (a.rain > 0.5) assert.ok(birds < 0.1 && crickets < 0.1, at(a))
        if (!a.rain && ['meadow', 'marsh', 'stream'].includes(a.map)) assert.ok((a.hour === 6 ? birds : a.hour === 22.5 ? crickets : 1) > 0.3, at(a))
      }
    })
    await t.test('on a map nobody has thought of, is the Meadow', () => assert.deepEqual(mix({ ...states[0], map: 'new' }), mix({ ...states[0], map: 'meadow' })))
  })

  test('the files', async (t) => {
    const page = await empty()
    const { names, files } = await page.evaluate(async () => {
      const [{ SOUNDS }, { survey, seam, power, amp }] = await Promise.all([import('/src/sounds.js'), import('/src/sound.js')]), files = []
      const c = new OfflineAudioContext(1, 1, 48000)
      await Promise.all(Object.entries(SOUNDS).flatMap(([name, takes]) => takes.map(async ({ file, url }) => {
        const b = await c.decodeAudioData(await (await fetch(url)).arrayBuffer()).catch(() => null)
        if (!b) return files.push({ file, broken: true })
        const round = /^ambience|^touch\/(brush|stir)$/.test(name), { from, to, gain } = survey(b, round), it = { file, round, from: from / 48000, secs: (to - from) / 48000, lift: 20 * Math.log10(gain) }
        if (round) {
          // where it goes round: the step from its last sample to its first, against the steps just before; the levels either side
          const end = seam(b, from, to), x = b.getChannelData(0), step = (i, j) => Math.abs(x[i] - x[j])
          let most = 0
          for (let i = end - 4800; i < end - 1; i++) most = Math.max(most, step(i, i + 1))
          Object.assign(it, { jump: step(end - 1, from) / most, turn: 10 * Math.log10(power(b, end - 9600, 9600) / power(b, from, 9600)) })
          // and all through it, how far the loudness of a fifth of a second goes, to know what is usual
          const all = Array.from({ length: 60 }, (_, i) => 10 * Math.log10(power(b, Math.floor(from + ((end - from - 9600) * i) / 59), 9600) + 1e-12)).sort((p, q) => p - q)
          it.sway = all[57] - all[2]
        }
        files.push(it)
      })))
      return { names: Object.keys(SOUNDS), files }
    })
    await page.close()

    await t.test('can all be played, and none is too faint or too short', () => {
      assert.deepEqual(files.filter((f) => f.broken).map((f) => f.file), [])
      assert.deepEqual(files.filter((f) => f.lift > 29 || f.secs < 0.02).map((f) => f.file), [])
    })
    await t.test('go round without a seam, those that do', () => {
      const long = files.filter((f) => f.round)
      assert.ok(long.length >= Object.values(LAYERS).filter((l) => !l.of).length)
      for (const f of long) {
        assert.ok(f.jump <= 1.5, `${f.file}: a step ${f.jump.toFixed(1)} times the largest before it`)
        assert.ok(Math.abs(f.turn) < f.sway + 3, `${f.file}: ${f.turn.toFixed(1)} dB from its end to its start, where ${f.sway.toFixed(1)} dB is usual`)
      }
    })
    await t.test('are there for all the game asks for', async () => {
      const { SPECIES, built } = await import('../src/species.js')
      const grass = SPECIES.filter(built).map((s) => s.key).filter((n) => !BORROW.includes(n)), want = [
        ...Object.entries(LAYERS).map(([n, l]) => `ambience/${l.of ?? n}`), ...Object.keys(CALLS).map((n) => `calls/${n}`), ...Object.keys(TOUCHES).map((n) => `touch/${n}`), 'touch/brush', 'touch/stir',
        ...grass.map((n) => `cut/${n}`), 'cut/reeds', ...grass.map((n) => `plant/${n}`),
        ...['click', 'pick', 'open', 'close', 'on', 'off', 'tick', 'mow', 'sow'].map((n) => `ui/${n}`),
      ]
      assert.deepEqual(want.filter((n) => !names.includes(n)), [], 'missing')
      assert.deepEqual(names.filter((n) => !want.includes(n)), [], 'never heard')
    })
  })

  test('it is silent until the first click, which is heard, and from then on the place is', async () => {
    const page = await blank()
    // (the page says by itself how it stands: to look into it from here counts as a click on it)
    await page.evaluateOnNewDocument(() => {
      window.opened = 0
      window.AudioContext = class extends AudioContext { constructor(...how) { super(...how); window.opened++ } }
      requestAnimationFrame(function tick(t) { if (window.__paint && t > 4000) console.debug(`UP ${window.opened}`); else requestAnimationFrame(tick) })
    })
    const up = new Promise((r) => page.on('console', (m) => m.text().startsWith('UP ') && r(m.text())))
    await page.goto(SITE, { timeout: 60000 })
    assert.equal(await up, 'UP 0')
    await page.mouse.click(480, 330)
    await page.waitForFunction(() => __paint.sound.heard.length, { timeout: 10000 }) // (in a browser just opened it can take 2 s)
    await wait(0.3)
    assert.deepEqual(await heard(page), ['cut/fescue'])
    await page.waitForFunction(() => __paint.sound.layers.some((l) => l.name === 'ambience/meadow' && l.now > 0.5), { timeout: 10000 })
    assert.equal(await page.evaluate(() => window.opened), 1)
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  test('each grass is cut and sown with its own sound', async () => {
    const page = await awake()
    const grass = await page.$$eval('[data-sp]', (l) => l.map((b) => b.dataset.sp))
    assert.equal(grass.length, 8 + BORROW.length)
    for (const key of grass) {
      // the field is of this grass; and then another is sown on it
      await page.evaluate((key) => { __paint.clear(); __paint.P.species.field = key }, key)
      await stroke(page)
      const other = grass[(grass.indexOf(key) + 1) % grass.length], cut = await heard(page)
      assert.deepEqual(cut.filter((n) => /^(cut|plant)/.test(n)), [`cut/${voice(key)}`])
      await page.click('[data-act=sow]')
      await page.click(`[data-sp=${other}]`)
      assert.deepEqual((await heard(page)).filter((n) => n.startsWith('ui/')), ['ui/sow'])
      await stroke(page, 0.42)
      assert.ok((await heard(page)).includes(`plant/${voice(other)}`), other)
      await page.click('[data-act=mow]')
      await wait(0.5) // (what was still to be heard of this one is not taken for the next one's)
      await heard(page)
    }
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  // (y of the strokes: where on that map there is such a thing)
  for (const [map, where, what] of [
    ['snow', [0.5], ['touch/snow', 'cut/fescue']], ['desert', [0.2, 0.3], ['touch/sand', 'cut/stormgrass']], ['marsh', [0.4, 0.6, 0.75], ['touch/splash', 'touch/water', 'cut/reeds']],
    ['stream', [0.4, 0.6, 0.75], ['touch/water', 'cut/fescue']], ['volcano', [0.4, 0.6, 0.75], ['touch/magma', 'touch/ash', 'cut/ashgrass']],
    ['exotic', [0.4, 0.55, 0.7], ['touch/sand']], ['pink', [0.2, 0.4, 0.6, 0.75], ['touch/water', 'touch/sand']],
    ['beach', [0.12, 0.45, 0.75], ['touch/water', 'touch/sand', 'cut/stormgrass']], ['basalt', [0.2, 0.45, 0.75], ['touch/water', 'cut/fescue']],
  ]) test(`what a stroke goes through is heard: ${map}`, async () => {
    const page = await awake(map)
    for (const y of where) await stroke(page, y)
    const got = await heard(page)
    assert.deepEqual(what.filter((n) => !got.includes(n)), [], `heard: ${got}`)
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  test('the buttons, the lists, the sliders and the shortcuts are heard', async () => {
    const page = await awake(), after = async (what, ...want) => { await wait(0.12); assert.deepEqual((await heard(page)).filter((n) => !/^(calls|touch)/.test(n)), want, what) }
    const pick = async (act, name) => {
      const box = await (await page.evaluateHandle((act) => document.querySelector(`select[data-act=${act}]`).closest('.pick'), act)).boundingBox()
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await wait(0.2)
      const row = await page.evaluateHandle((name) => [...document.querySelectorAll('.dropdown [role=option]')].find((o) => !name || o.textContent.includes(name)), name)
      if (name) await row.asElement().click()
      else await page.mouse.click(480, 300)
    }
    for (const [button, want] of [['[data-act=speed]', 'click'], ['[data-act=sow]', 'sow'], ['[data-act=mow]', 'mow'], ['.panel .head', 'open'], ['.panel [data-tab=music]', 'click'], ['.panel [data-key="sound.on"] .flip', 'off']]) {
      await page.click(button)
      if (want !== 'off') await after(button, `ui/${want}`)
    }
    await page.click('.panel [data-key="sound.on"] .flip')
    await wait(0.4)
    await heard(page)
    const slider = await (await page.$('.panel [data-key="sound.buttons"] [type=range]')).boundingBox()
    await page.mouse.move(slider.x + slider.width * 0.5, slider.y + slider.height / 2)
    await page.mouse.down()
    for (let i = 1; i < 8; i++) { await page.mouse.move(slider.x + slider.width * (0.5 + 0.04 * i), slider.y + slider.height / 2); await wait(0.03) }
    await page.mouse.up()
    await after('a slider', 'ui/tick')
    await page.keyboard.press('`')
    await after('`', 'ui/close')
    for (const [key, ...want] of [['t', 'ui/on'], ['t', 'ui/off'], ['f', 'ui/click'], ['c', 'ui/click'], ['c', 'ui/click'], [' ', 'ui/off'], [' ', 'ui/on'], ['m', 'ui/pick']]) {
      await page.keyboard.press(key)
      if (key === 'm') await wait(1)
      await after(`key ${key}`, ...want)
    }
    await pick('map', 'Dunes')
    await wait(1)
    await after('picking a map', 'ui/open', 'ui/pick')
    await pick('weather', 'sandstorm')
    await after('picking a weather', 'ui/open', 'ui/pick')
    await pick('weather')
    await after('leaving a list', 'ui/open', 'ui/close')
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  test('the settings: off is off, each level is its own, and the ambience steps back under a song', async () => {
    const page = await awake(), level = (bus) => page.evaluate((bus) => __paint.sound.buses[bus].node.gain.value, bus)
    const comes = (bus, to) => page.waitForFunction((bus, to) => Math.abs(__paint.sound.buses[bus].node.gain.value - to) < 0.02, { timeout: 8000 }, bus, to)
    await page.click('.panel .head')
    await page.click('.panel [data-tab=music]')
    const set = (key, v) => page.$eval(`.panel [data-key="sound.${key}"] [type=range]`, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })) }, v)
    const first = await page.evaluate(() => ({ ...__paint.P.sound }))
    for (const [key, bus] of [['volume', 'all'], ['ambience', 'ambience'], ['effects', 'effects'], ['buttons', 'buttons']]) {
      await set(key, 0.5)
      await comes(bus, 0.5)
      await set(key, first[key])
      await comes(bus, first[key])
    }
    // cutting leaves it as it is
    await stroke(page)
    assert.ok(Math.abs(await level('ambience') - first.ambience) < 0.03 * first.ambience, 'steady under a stroke')
    // (from a tenth of the way there to nine tenths of it: slowly, both ways)
    const goes = (from, to) => page.evaluate(async (from, to) => {
      const way = () => (__paint.sound.buses.ambience.node.gain.value - from) / (to - from), past = async (k) => { while (way() < k) await new Promise((r) => setTimeout(r, 20)); return performance.now() }
      return (-(await past(0.1)) + (await past(0.9))) / 1000
    }, from, to)
    const low = first.ambience * first.underMusic
    await page.evaluate(() => __paint.music.play())
    const down = await goes(first.ambience, low)
    await page.evaluate(() => __paint.music.pause())
    const up = await goes(low, first.ambience)
    for (const s of [down, up]) assert.ok(s > 3.5 && s < 8, `${down.toFixed(1)} s down, ${up.toFixed(1)} s up`)

    await page.click('.panel [data-key="sound.on"] .flip')
    await page.waitForFunction(() => __paint.sound.context.state === 'suspended', { timeout: 5000 })
    assert.ok(await level('all') < 0.02)
    await heard(page)
    await stroke(page)
    assert.deepEqual(await heard(page), [])
    await page.click('.panel [data-key="sound.on"] .flip')
    await page.waitForFunction(() => __paint.sound.running, { timeout: 5000 })
    await comes('all', first.volume)
    await stroke(page)
    assert.ok((await heard(page)).includes('cut/fescue'))
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  test('at the speakers there is never a gap, from one weather and one map to the next, nor too much at once', async () => {
    const page = await blank()
    await page.evaluateOnNewDocument(() => {
      const connect = AudioNode.prototype.connect
      AudioNode.prototype.connect = function (to, ...rest) {
        if (to === this.context.destination && this instanceof WaveShaperNode) {
          const out = new MediaStreamAudioDestinationNode(this.context), parts = [], recorder = new MediaRecorder(out.stream, { mimeType: 'audio/webm;codecs=pcm' })
          connect.call(this, out)
          recorder.ondataavailable = (e) => parts.push(e.data)
          recorder.start()
          window.tape = () => new Promise((r) => { recorder.onstop = async () => r(await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await new Blob(parts).arrayBuffer())); recorder.stop() })
        }
        return connect.call(this, to, ...rest)
      }
    })
    await page.goto(SITE, { timeout: 60000 })
    await page.waitForFunction(() => window.__paint, { timeout: 60000 })
    // (turned well up, whatever the settings are at first: the limits below are for this)
    await page.evaluate(() => { Object.assign(__paint.P.sound, { volume: 0.8, ambience: 1, effects: 1, buttons: 1 }); __paint.sound.sync() })
    await page.mouse.click(480, 330)
    await wait(2.5)
    for (const weather of ['drizzle', 'light']) { await page.select('[data-act=weather]', weather); await wait(2.2) }
    for (const key of ['m', 'm']) { await page.keyboard.press(key); await wait(2.2) }
    for (const y of [0.4, 0.5, 0.6]) await stroke(page, y)
    const { levels, peak } = await page.evaluate(async () => {
      const b = await window.tape(), x = [0, 1].map((c) => b.getChannelData(Math.min(c, b.numberOfChannels - 1))), levels = []
      let peak = 0
      for (const s of x) for (const v of s) peak = Math.max(peak, Math.abs(v))
      for (let i = 0; i + 4800 <= b.length; i += 4800) levels.push(10 * Math.log10(x.reduce((sum, s) => sum + s.subarray(i, i + 4800).reduce((a, v) => a + v * v, 0), 0) / 9600 + 1e-12))
      return { levels, peak }
    })
    assert.ok(levels.length > 100, `${levels.length / 10} s`)
    const low = Math.min(...levels.slice(10))
    assert.ok(low > -52, `${low.toFixed(1)} dB at ${levels.indexOf(low) / 10} s`)
    assert.ok(peak < 0.96, `a peak of ${peak.toFixed(2)}`)
    assert.deepEqual(page.problems, [])
    await page.close()
  })
})
