// The music as it is heard, in a real (muted) Chrome, with short steady tones for songs: how it starts,
// the fades, the pauses and the title, and the player in the panel. Needs the dev server.
//   node scripts/musictest.mjs
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190'
const M = { volume: 0.8, fadeIn: 0.6, fadeOut: 0.8, gapMin: 0.6, gapMax: 1.1 }
const LENGTH = 1.9 // s, each tone, unless a test asks for longer ones
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000))
const near = (got, want, by, what) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got.toFixed(3)}, expected ${want} ± ${by}`)

let browser
before(async () => {
  // sound waits for a click or a key, as in people's own browsers
  browser = await launch({ args: ['--autoplay-policy=document-user-activation-required'] })
  // a fresh Chrome takes a second or two to open its first sound: let that pass
  const page = await open(['warm up'])
  await page.mouse.click(200, 200)
  await page.waitForFunction(() => tape.said.length)
  await page.close()
})
after(() => browser?.close())

// a page in its own window, so that several can run at once; what the browser complains about is in `problems`
async function blank(viewport = { width: 1280, height: 720 }, from = browser) {
  const page = await (await from.createBrowserContext()).newPage()
  await page.setViewport(viewport)
  page.problems = []
  page.on('pageerror', (e) => page.problems.push(e.message))
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) page.problems.push(m.text()) })
  return page
}
// An empty page of the game's own site with the music in it, and a tape recorder at the speakers
async function open(titles, settings = M, length = LENGTH, page) {
  if (page) await page.setRequestInterception(false).then(() => page.removeAllListeners('request')) // (the same visitor, back again)
  else page = await blank()
  await page.setRequestInterception(true)
  page.on('request', (r) => (r.isNavigationRequest()
    ? r.respond({ contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,"><link rel="stylesheet" href="/src/style.css"><div id="hud"><div class="stats">30 fps · 429k blades · 1920×1080 · a long name for a graphics card</div></div>' })
    : r.continue()))
  await page.goto(SITE)
  await page.evaluate(async (titles, M, LENGTH) => {
    window.tape = { parts: [], said: [], title: null }
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination) {
        const out = new MediaStreamAudioDestinationNode(this.context, { channelCount: 1 })
        connect.call(this, out)
        tape.context = this.context
        tape.recorder = new MediaRecorder(out.stream, { mimeType: 'audio/webm;codecs=pcm' })
        tape.recorder.ondataavailable = (e) => tape.parts.push(e.data)
        tape.recorder.start()
        tape.from = performance.now()
      }
      return connect.call(this, to, ...rest)
    }
    // a 1 kHz tone at half scale, as a WAV file; a title starting with "broken" gets a file that is no song
    const tone = () => {
      const n = 48000 * LENGTH, b = new DataView(new ArrayBuffer(44 + n * 2)), text = (at, s) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)))
      text(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true)
      b.setUint32(24, 48000, true); b.setUint32(28, 96000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); text(36, 'data'); b.setUint32(40, n * 2, true)
      for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, 16383 * Math.sin((2 * Math.PI * 1000 * i) / 48000), true)
      return b
    }
    window.M = M
    window.songs = titles.map((title) => ({ title, url: URL.createObjectURL(new Blob([title.startsWith('broken') ? 'no song' : tone()], { type: 'audio/wav' })) }))
    const say = (title) => { if (title !== tape.title) tape.said.push({ t: tape.context?.currentTime ?? 0, title, at: music.audio.currentTime }); tape.title = title }
    const { createMusic } = await import('/src/music.js')
    window.music = createMusic(songs, M, { show: say, hide: () => say(null) })
  }, titles, settings, length)
  return page
}
// the same with the first song playing, and that song's title
async function playing(titles, settings, length) {
  const page = await open(titles, settings, length)
  await loaded(page)
  await page.mouse.click(200, 200)
  await until(page, () => tape.title && tape.context.currentTime > 0)
  return [page, await page.evaluate(() => tape.title)]
}
const until = (page, what, ...args) => page.waitForFunction(what, { timeout: 20000, polling: 20 }, ...args)
// so many seconds in the sound's own time: a busy computer can be seconds late in starting it
const heard = async (page, s) => until(page, (t) => tape.context.currentTime > t, s + await page.evaluate(() => tape.context.currentTime))
// what the tape holds: the songs heard (from and to, in seconds, and the level at any moment: 1 is a tone at
// full level), and the titles as they came and went; songs less than 0.2 s apart are heard as one
async function listen(page) {
  const { levels, said } = await page.evaluate(async () => {
    const done = new Promise((r) => { tape.recorder.onstop = r })
    tape.recorder.stop()
    await done
    const bytes = await new Blob(tape.parts).arrayBuffer()
    const wave = (await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes)).getChannelData(0)
    const levels = [] // of every 10 ms
    for (let i = 0; i + 480 <= wave.length; i += 480) levels.push(Math.sqrt(wave.subarray(i, i + 480).reduce((a, v) => a + v * v, 0) / 480) / (0.5 * Math.SQRT1_2))
    return { levels, said: tape.said }
  })
  const songs = []
  levels.forEach((level, i) => {
    if (level < 0.002) return
    const s = songs.at(-1)
    if (s && i - s.last < 20) s.last = i
    else songs.push({ first: i, last: i })
  })
  for (const s of songs) Object.assign(s, { from: s.first / 100, to: (s.last + 1) / 100, levels: levels.slice(s.first, s.last + 1) })
  return { levels, songs, said, at: (t) => levels[Math.round(t * 100)] }
}
// the songs in music/, by their titles
const files = readdirSync(join(import.meta.dirname, '../music')).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4))
// the highest level between one dip in the sound and the next
const peaks = (levels) => levels.map((l) => (l < 0.1 ? ' ' : l)).join().split(/[ ,]* [ ,]*/).filter(Boolean).map((run) => Math.max(...run.split(',')))
// however it is handled, the sound may never jump: here it goes from full to nothing in 0.15 s at the fastest
const smooth = (levels) => levels.forEach((level, i) => i && assert.ok(Math.abs(level - levels[i - 1]) < 0.09, `from ${levels[i - 1].toFixed(3)} to ${level.toFixed(3)} at ${i / 100} s`))
// a click on something in the panel, by its words; and the panel with its music section open
async function press(page, what) {
  const it = await page.evaluateHandle((what) => [...document.querySelectorAll('.lil-gui .title, .player button, .songs button')].find((e) => [e.textContent.trim(), e.ariaLabel].includes(what)), what)
  assert.ok(it.asElement(), `"${what}" is there to be clicked`)
  await it.click()
}
async function openPlayer(page) {
  for (const title of [await page.evaluate(() => document.querySelector('.lil-gui .title').textContent.trim()), 'Music (dev)']) {
    await press(page, title)
    await wait(0.4)
  }
}
const loaded = (page) => page.waitForFunction(() => music.audio.paused && music.audio.readyState === HTMLMediaElement.HAVE_ENOUGH_DATA, { timeout: 20000 })

describe('the music', { concurrency: 3 }, () => { // (more at once queue up for the sound device)
  test('from the first click on', async (t) => {
    const page = await open(['Clover', 'Rye', 'Fescue'])
    await loaded(page)
    await wait(0.3)
    const before = await page.evaluate(() => ({ sound: !!tape.context, titles: tape.said.length }))
    await page.mouse.click(200, 200)
    await page.waitForFunction(() => tape.said.length === 6, { timeout: 20000 }) // three songs come and gone
    await wait(0.2)
    const { songs, said, at, levels } = await listen(page)
    assert.ok(songs.length >= 3, `${songs.length} songs heard`)
    songs.length = 3 // (on a slow computer the next one has begun by now)
    said.length = 6

    await t.test('is silent, with no title, until that click', () => {
      assert.deepEqual(before, { sound: false, titles: 0 })
      assert.ok(songs[0].from < 0.5, `first heard after ${songs[0].from} s`)
    })
    await t.test('eases each song in from silence', () => {
      for (const s of songs) {
        near(at(s.from), 0, 0.02, 'level at the start')
        near(at(s.from + M.fadeIn / 2), M.volume / 2, 0.08, 'level halfway in')
        near(at(s.from + M.fadeIn + 0.05), M.volume, 0.01, 'level once in')
      }
    })
    await t.test('eases each song out to silence as it ends', () => {
      for (const s of songs) {
        near(s.to - s.from, LENGTH, 0.2, 'seconds a song is heard')
        near(at(s.to - M.fadeOut - 0.05), M.volume, 0.02, 'level before it leaves')
        near(at(s.to - 0.02), 0, 0.03, 'level at the end')
      }
    })
    await t.test('never jumps in level', () => {
      // a fade is steepest in its middle, at pi / 2 of its average (and a tenth, for what the tape makes of it)
      const most = ((M.volume * Math.PI * 0.01) / 2 / Math.min(M.fadeIn, M.fadeOut)) * 1.1
      levels.forEach((level, i) => i && assert.ok(Math.abs(level - levels[i - 1]) < most, `${levels[i - 1].toFixed(3)} to ${level.toFixed(3)} at ${i / 100} s`))
    })
    await t.test('leaves a pause of the set length between songs', () => {
      for (let i = 1; i < 3; i++) {
        const pause = songs[i].from - songs[i - 1].to
        assert.ok(pause > M.gapMin && pause < M.gapMax + 0.25, `paused ${pause.toFixed(2)} s, expected ${M.gapMin} to ${M.gapMax}`)
      }
    })
    await t.test('shows a title with each song, and takes it away with it', () => {
      songs.forEach((s, i) => {
        const [come, gone] = said.slice(i * 2)
        assert.ok(come.title && gone.title === null)
        near(come.t, s.from, 0.15, `${come.title}'s title comes`)
        near(gone.t, s.to, 0.15, `${come.title}'s title goes`)
      })
    })
    await t.test('plays every song before one comes back', () => {
      assert.deepEqual(said.map((s) => s.title).filter(Boolean).sort(), ['Clover', 'Fescue', 'Rye'])
    })
    await t.test('gives the browser nothing to complain about', () => assert.deepEqual(page.problems, []))
    await page.close()
  })

  for (const [what, press] of [['a key', (page) => page.keyboard.press('d')], ['a tap', (page) => page.touchscreen.tap(200, 200)]]) {
    test(`${what} starts it too`, async () => {
      const page = await open(['Clover'])
      await loaded(page)
      await press(page)
      await until(page, () => tape.title === 'Clover')
      assert.deepEqual(page.problems, [])
      await page.close()
    })
  }

  test('the next song is loaded before it is due', async () => {
    const page = await open(['Clover', 'Rye'], { ...M, gapMin: 60, gapMax: 60 })
    await loaded(page) // before the first click
    await page.mouse.click(200, 200)
    await until(page, () => tape.said.length === 2)
    await loaded(page) // in the pause
    await page.close()
  })

  test('the volume setting acts on the song that is playing', async () => {
    const [page] = await playing(['Clover'], { ...M, fadeIn: 0.1, fadeOut: 0.1 }, 5)
    await heard(page, 0.4)
    await page.evaluate(() => { M.volume = 0.2; music.sync() })
    await heard(page, 0.6)
    const { levels } = await listen(page), turn = levels.findLastIndex((l) => l > 0.5)
    near(levels[turn - 10], 0.8, 0.01, 'level before')
    near(levels[turn + 20], 0.2, 0.01, 'level after')
    await page.close()
  })

  test('a file that is no song is passed over at once, and not tried again', async () => {
    const page = await open(['broken 1', 'broken 2', 'Rye'], { ...M, gapMin: 0.2, gapMax: 0.2 })
    await page.mouse.click(200, 200)
    await until(page, () => tape.said.filter((s) => s.title).length === 2)
    assert.deepEqual(await page.evaluate(() => [...new Set(tape.said.map((s) => s.title).filter(Boolean)), songs.length]), ['Rye', 1])
    await page.close()
  })

  test('such a file takes nothing but itself off the list, whatever else is asked for meanwhile', async () => {
    const [page] = await playing(['Clover', 'Rye'], M, 5)
    const pick = (then) => page.evaluate((then) => {
      const broken = { title: 'broken', url: URL.createObjectURL(new Blob(['no song'])) }
      songs.push(broken)
      if (then) music.audio.addEventListener('loadstart', () => music.play(songs.find((s) => s.title === then)), { once: true })
      music.play(broken)
      tape.title = null
    }, then)
    const list = () => page.evaluate(() => songs.map((s) => s.title))
    await pick()
    await until(page, () => tape.title && music.playing)
    assert.deepEqual(await list(), ['Clover', 'Rye'])
    // back from there does not lead to it
    await page.evaluate(() => { music.prev(); tape.title = null })
    await until(page, () => tape.title && music.playing)
    assert.deepEqual(await list(), ['Clover', 'Rye'])
    // another song is picked while it is still being opened
    for (const title of ['Rye', 'Clover']) {
      await pick(title)
      await until(page, (title) => tape.title === title, title)
      assert.deepEqual(await list(), ['Clover', 'Rye'])
    }
    await page.close()
  })

  test('every song in music/ is in the game, under its file name, in the order people count', async () => {
    const page = await open([])
    const songs = await page.evaluate(async () => {
      const { SONGS } = await import('/src/songs.js')
      const plays = (url) => new Promise((r) => { const a = new Audio(url); a.oncanplay = () => r(true); a.onerror = () => r(false) })
      return Promise.all(SONGS.map(async (s) => [s.title, await plays(s.url)]))
    })
    assert.ok(files.length > 0)
    assert.deepEqual(songs, files.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((title) => [title, true]))
    await page.close()
  })

  // the ribbon with the title: what can be seen of it, with its moves brought to their end
  const seen = (page) => page.evaluate(() => {
    for (const a of document.getAnimations()) a.finish()
    const el = document.querySelector('#hud .banner'), box = (e) => { const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom } }
    const ends = [...el.querySelectorAll(':scope > svg')].map(box), title = el.querySelector('b')
    return {
      shown: el.checkVisibility({ opacityProperty: true, visibilityProperty: true }), text: title.textContent, whole: title.scrollWidth <= title.clientWidth,
      left: ends[0].left, right: ends.at(-1).right, top: ends[0].top, bottom: ends[0].bottom, title: box(title), stats: box(document.querySelector('.stats')),
    }
  })
  const banner = (page) => page.evaluate(async () => { window.banner = (await import('/src/banner.js')).createBanner(document.getElementById('hud')) })

  test('the banner shows the title in the middle of the foot of the screen, and goes', async () => {
    const page = await open([])
    await banner(page)
    assert.equal((await seen(page)).shown, false, 'before a song')
    await page.evaluate(() => window.banner.show('Late Summer, Take 2'))
    const b = await seen(page)
    assert.deepEqual([b.shown, b.text, b.whole], [true, 'Late Summer, Take 2', true])
    near((b.left + b.right) / 2, 640, 1, 'middle of the banner')
    assert.ok(b.right - b.left > 150 && b.right - b.left < 320, `${b.right - b.left} px wide`)
    assert.ok(b.top > 640 && b.bottom <= 710, `from ${b.top} to ${b.bottom} px down`)
    assert.ok(b.title.left > b.left && b.title.right < b.right, 'the title is on it')
    // the meadow under it can still be mown
    assert.equal(await page.evaluate(() => !!document.elementFromPoint(640, 685).closest('.banner')), false)
    await page.evaluate(() => window.banner.hide())
    assert.equal((await seen(page)).shown, false, 'after the song')
    await page.close()
  })

  test('from one title to another, the banner rolls up in between', async () => {
    const page = await open([])
    await banner(page)
    await page.evaluate(() => window.banner.show('Clover'))
    await seen(page)
    // what it says from here on, and how wide it is as that changes
    await page.evaluate(() => {
      const face = document.querySelector('.banner .face')
      window.changes = []
      new MutationObserver(() => changes.push([face.textContent.trim(), face.clientWidth])).observe(face, { subtree: true, childList: true })
      window.banner.show('Rye') // and before it is up, another thought:
      window.banner.show('Fescue')
    })
    await until(page, () => changes.length && document.querySelector('.banner .face').clientWidth > 80)
    const changes = await page.evaluate(() => changes)
    assert.deepEqual(changes.map(([text]) => text), ['Fescue'])
    assert.ok(changes[0][1] < 12, `rolled up, it is ${changes[0][1]} px wide`)
    // and one that is asked for and taken back does not come
    await page.evaluate(() => { window.banner.show('Rye'); window.banner.hide() })
    await wait(1)
    assert.equal((await seen(page)).shown, false)
    await page.close()
  })

  test('a title of any length stays in the middle, on the screen and clear of the numbers, at any width', async () => {
    const page = await open([])
    await banner(page)
    for (const width of [1920, 1280, 1201, 1200, 800, 600, 375]) {
      await page.setViewport({ width, height: 700 })
      const numbers = (await seen(page)).stats
      for (const [text, whole] of [['Late Summer, Take 2', true], ['The Long Way Home Through the Tall Grass '.repeat(6), false]]) {
        await page.evaluate((text) => window.banner.show(text), text)
        const b = await seen(page), at = `${width}, "${text}": `
        assert.equal(b.whole, whole, at + 'all of the title to be seen')
        near((b.left + b.right) / 2, width / 2, 1, at + 'middle')
        assert.ok(b.left >= 0 && b.bottom <= 700, at + `${b.left} from the side`)
        assert.ok(b.left >= b.stats.right || b.top >= b.stats.bottom, at + `over the numbers`)
      }
      await page.evaluate(() => window.banner.hide())
      assert.deepEqual((await seen(page)).stats, numbers, `${width}: the numbers are back in their place`)
    }
    await page.close()
  })

  test('a picked song takes over at once, from its start', async () => {
    const [page, first] = await playing(['Clover', 'Rye', 'Fescue'], M, 5)
    await until(page, () => music.audio.currentTime > 1)
    const picked = await page.evaluate((first) => { const s = songs.find((s) => s.title !== first); music.play(s); return s.title }, first)
    await until(page, (picked) => tape.title === picked, picked)
    await heard(page, 0.9)
    const { levels, said, songs } = await listen(page)
    assert.deepEqual(said.map((s) => s.title), [first, null, picked])
    near(said[2].at, 0, 0.1, 'where it starts')
    near(levels.at(-5), M.volume, 0.01, 'level of the picked song')
    assert.ok(songs.length === 1 || songs[1].from - songs[0].to < 0.5, 'hardly a gap between the two')
    smooth(levels)
    await page.close()
  })

  test('held, it is silent, and then goes on from the same place', async () => {
    const [page, title] = await playing(['Clover'], M, 5)
    await until(page, () => music.audio.currentTime > 1)
    await page.evaluate(() => music.pause())
    await heard(page, 0.5)
    const state = () => page.evaluate(() => ({ playing: music.playing, title: tape.title, at: music.audio.currentTime }))
    const held = await state()
    await heard(page, 0.7)
    assert.deepEqual([held.playing, held.title, (await state()).at], [false, null, held.at])
    await page.evaluate(() => music.play())
    await until(page, (title) => tape.title === title, title)
    assert.ok((await state()).playing)
    await heard(page, 0.5)
    const { levels, songs, said } = await listen(page)
    near(said.at(-1).at, held.at, 0.1, 'where it goes on')
    assert.ok(songs[1].from - songs[0].to > 0.9, 'silent while held')
    near(levels.at(-5), M.volume, 0.01, 'level once it goes on: not eased in like a new song')
    smooth(levels)
    await page.close()
  })

  test('held between two songs, the next one waits, and then starts at once', async () => {
    const [page] = await playing(['Clover', 'Rye'], { ...M, gapMin: 2, gapMax: 2 })
    await until(page, () => !tape.title)
    const [left, next] = await page.evaluate(() => { const got = [music.wait, music.song.title]; music.pause(); return got })
    assert.ok(left > 0 && left <= 2, `${left} s to wait`)
    await wait(2.3)
    assert.deepEqual(await page.evaluate(() => [tape.title, music.playing, music.wait]), [null, false, 0])
    await page.evaluate(() => music.play())
    await until(page, (next) => tape.title === next, next)
    await page.close()
  })

  test('at another place in a song, it has the level that belongs there', async () => {
    const [page] = await playing(['Clover'], M, 5)
    // to the middle, to the last 0.8 s where it eases out, out of there again, and back in, to its end
    await page.evaluate(async () => {
      const { audio } = music, upTo = (t) => new Promise((r) => { const id = setInterval(() => { if (audio.currentTime >= t) { clearInterval(id); r() } }, 10) })
      await upTo(0.8)
      for (const to of [2.5, 4.4, 1, 4.4]) {
        music.seek(to)
        await new Promise((r) => { audio.addEventListener('seeked', r, { once: true }) })
        await upTo(to + 0.35)
      }
    })
    await until(page, () => !tape.title)
    const { levels } = await listen(page), got = peaks(levels)
    const late = M.volume * (0.5 - 0.5 * Math.cos((Math.PI * 0.45) / M.fadeOut)) // the most it can have from there on
    assert.equal(got.length, 5, `peaks of ${got.map((p) => p.toFixed(2))}`)
    ;[M.volume, M.volume, late, M.volume, late].forEach((want, i) => near(got[i], want, 0.05, `level after ${i} jumps`))
    near(levels.at(-3), 0, 0.03, 'level at the end')
    smooth(levels)
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  test('a looped song starts again as it ends, under the same title, until the loop is off', async () => {
    const [page, title] = await playing(['Clover', 'Rye'])
    // on for the second time through, off again as the third begins
    await page.evaluate(() => { let again = 0; music.loop = true; music.audio.addEventListener('playing', () => { if (++again === 2) music.loop = false }) })
    await until(page, () => tape.said.length > 2)
    const { songs, said, levels } = await listen(page)
    assert.deepEqual(said.slice(0, 3).map((s) => s.title), [title, null, title === 'Rye' ? 'Clover' : 'Rye'])
    near(songs[0].to, 3 * LENGTH, 0.3, 'seconds the song is heard for, three times without a gap')
    assert.equal(peaks(songs[0].levels).length, 3, 'each time eased in and out')
    smooth(levels)
    await page.close()
  })

  test('next goes on to another song, also out of the quiet; back returns', async () => {
    const [page, first] = await playing(['Clover', 'Rye', 'Fescue'], { ...M, gapMin: 60, gapMax: 60 }, 5)
    const title = () => page.evaluate(() => tape.title)
    await page.evaluate(() => music.next())
    await until(page, (first) => tape.title && tape.title !== first, first)
    const second = await title()
    // back, soon after a song has started: the one before it
    await page.evaluate(() => music.prev())
    await until(page, (first) => tape.title === first, first)
    // back, further on: that song from its start
    await page.evaluate(() => music.seek(3.5))
    await until(page, () => music.audio.currentTime > 3.5)
    await page.evaluate(() => music.prev())
    await until(page, () => music.audio.currentTime < 0.5 && tape.title)
    assert.equal(await title(), first)
    // the quiet of a minute after it is cut short: back is the song that has just ended, next the one to come
    await page.evaluate(() => music.seek(4.8))
    await until(page, () => !tape.title && music.wait > 50)
    await page.evaluate(() => music.prev())
    await until(page, (first) => tape.title === first, first)
    await page.evaluate(() => music.seek(4.8))
    await until(page, () => !tape.title && music.wait > 50)
    await page.evaluate(() => music.next())
    await until(page, () => tape.title)
    assert.ok(![first, second].includes(await title()), 'the third song of the round')
    await page.close()
  })

  test('of several things asked for at once, the last one counts', async () => {
    const [page] = await playing(['Clover', 'Rye', 'Fescue'], M, 5)
    await page.evaluate(() => { for (const s of songs) music.play(s); music.pause() })
    await wait(0.6)
    assert.deepEqual(await page.evaluate(() => [music.playing, tape.title, music.song.title, music.audio.currentTime]), [false, null, 'Fescue', 0])
    await page.evaluate(() => { music.play(); music.pause(); music.play() })
    await until(page, () => tape.title === 'Fescue')
    await heard(page, 0.9)
    const { levels } = await listen(page)
    near(levels.at(-5), M.volume, 0.01, 'level')
    smooth(levels)
    await page.close()
  })

  test('held with a media key, which the browser sees to itself, it is held here too', async () => {
    const [page, title] = await playing(['Clover'], M, 5)
    await page.evaluate(() => music.audio.pause())
    await until(page, () => !music.playing && !tape.title)
    await page.evaluate(() => music.audio.play())
    await until(page, (title) => music.playing && tape.title === title, title)
    // in the quiet it brings on the next song, and that is the end of the quiet
    await page.evaluate(() => music.seek(4.8))
    await until(page, () => !tape.title && music.wait)
    await page.evaluate(() => music.audio.play())
    await until(page, () => tape.title)
    assert.equal(await page.evaluate(() => music.wait), 0)
    await page.close()
  })

  test('a song asked for before sound is allowed comes with the first click', async () => {
    const page = await open(['Clover', 'Rye', 'Fescue'])
    await loaded(page)
    const picked = await page.evaluate(() => { const s = songs.find((s) => s !== music.song); music.play(s); return s.title })
    await page.mouse.click(200, 200)
    await until(page, () => tape.title)
    assert.deepEqual(await page.evaluate(() => tape.said.map((s) => s.title)), [picked])
    await page.close()
  })

  test('a changed fade acts on the song that is playing', async () => {
    const [page] = await playing(['Clover'], M, 5)
    await until(page, () => music.audio.currentTime > 1.5)
    const start = await page.evaluate(() => { M.fadeOut = 3; music.sync(); return tape.context.currentTime - music.audio.currentTime })
    await until(page, () => music.audio.currentTime > 4)
    const { levels, at } = await listen(page)
    near(at(start + 3.5), M.volume / 2, 0.08, 'level halfway out')
    smooth(levels)
    await page.close()
  })

  // the panel, for the songs and the settings of this page
  async function panel(page) {
    await page.evaluate(async () => {
      const [{ createPanel }, { DEFAULTS, clone }] = await Promise.all(['panel', 'params'].map((f) => import(`/src/${f}.js`)))
      createPanel({ ...clone(DEFAULTS), music: M }, () => music.sync(), music)
    })
    await openPlayer(page)
  }
  const shown = (page) => page.evaluate(() => {
    const texts = (what) => [...document.querySelectorAll(what)].map((e) => e.textContent.trim())
    return { songs: texts('.songs button'), marked: texts('.songs [aria-current=true]').join(), name: texts('.player .now b')[0], time: texts('.player .now span')[0], on: texts('.player [aria-pressed=true]') }
  })

  test('the panel lists every song, and a click plays it', async () => {
    const [page] = await playing(['Clover', 'Rye', 'Fescue'], M, 5)
    await panel(page)
    assert.deepEqual((await shown(page)).songs, ['Clover', 'Rye', 'Fescue'])
    for (const title of ['Fescue', 'Rye']) {
      await press(page, title)
      const now = await shown(page)
      assert.deepEqual([now.marked, now.name], [title, title])
      await until(page, (title) => tape.title === title, title)
    }
    // the keys of the keyboard stay the game's after a click, but one pressed in here does not reach it
    await page.evaluate(() => { window.reached = []; window.addEventListener('keydown', (e) => reached.push(e.key)) })
    await page.keyboard.press('m')
    await page.focus('.player button')
    await page.keyboard.press('h')
    assert.deepEqual(await page.evaluate(() => reached), ['m'])
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  test('the panel has the keys of any player', async () => {
    const [page, first] = await playing(['Clover', 'Rye', 'Fescue'], M, 5)
    await panel(page)
    assert.deepEqual((await shown(page)).on, ['Shuffle'])
    await press(page, 'pause')
    await until(page, () => !tape.title && music.audio.paused)
    await page.evaluate(() => music.seek(1.7))
    await until(page, () => document.querySelector('.player .now span').textContent === '0:01 / 0:05') // the seconds gone by
    await press(page, 'play')
    await until(page, (first) => tape.title === first, first)
    await press(page, 'Shuffle')
    await press(page, 'Loop')
    assert.deepEqual([await page.evaluate(() => [music.loop, music.shuffled]), (await shown(page)).on], [[true, false], ['Loop']])
    // now in the order of the list
    const list = ['Clover', 'Rye', 'Fescue'], at = list.indexOf(first)
    for (const [key, by] of [['next', 1], ['next', 2], ['back', 1]]) {
      await press(page, key)
      await until(page, (title) => tape.title === title, list[(at + by) % 3])
    }
    await page.close()
  })

  test('in the panel, a song can be taken to another place, and the quiet says what comes next', async () => {
    const [page] = await playing(['Clover', 'Rye'], { ...M, gapMin: 40, gapMax: 50 }, 5)
    await panel(page)
    // with the arrow keys, a second at a time
    const keyed = () => page.evaluate(() => document.activeElement === document.querySelector('.player input'))
    await page.focus('.player button')
    await page.keyboard.down('Shift')
    await page.keyboard.press('Tab')
    await page.keyboard.up('Shift')
    await page.evaluate(() => music.pause())
    for (const key of ['Home', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft']) await page.keyboard.press(key)
    await until(page, () => music.audio.currentTime === 2)
    assert.ok(await keyed(), 'and it stays at hand')
    // and with the mouse, once it is let go; also to the same place again
    const bar = await (await page.$('.player input')).boundingBox(), to = (x) => page.mouse.move(bar.x + bar.width * x, bar.y + bar.height / 2)
    for (const time of ['first', 'second']) {
      await page.evaluate(() => music.seek(2))
      await to(0.9)
      await page.mouse.down()
      await to(0.5)
      await to(0.2)
      await wait(0.3)
      assert.equal((await shown(page)).time, '0:01 / 0:05', 'the place it would go to')
      assert.equal(await page.evaluate(() => music.audio.currentTime), 2, 'where it still is')
      const went = page.evaluate(() => new Promise((r) => { music.audio.addEventListener('seeked', () => r(music.audio.currentTime), { once: true }); setTimeout(r, 2000, -1) }))
      await page.mouse.up()
      assert.equal(await went, 1, `where it goes the ${time} time`)
      assert.ok(!(await keyed()), 'and the keyboard is the game\'s again')
    }
    // the other mouse button leaves the song where it is
    await page.evaluate(() => { window.jumps = 0; music.audio.addEventListener('seeking', () => jumps++) })
    await page.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2, { button: 'right' })
    await wait(0.3)
    assert.equal(await page.evaluate(() => jumps), 0)
    await page.evaluate(() => { music.play(); music.seek(4.8) })
    await until(page, () => !tape.title && document.querySelector('.player .now b').textContent.startsWith('next'))
    const { name, time, marked } = await shown(page), next = await page.evaluate(() => music.song.title)
    assert.deepEqual([name, marked], [`next: ${next}`, ''])
    assert.match(time, /^in 0:(4\d|50)$/)
    await page.close()
  })

  test('with no fades set, a song is at full level from its start to its last moment', async () => {
    const [page] = await playing(['Clover'], { ...M, fadeIn: 0, fadeOut: 0 })
    await until(page, () => !tape.title)
    await page.evaluate(() => music.play())
    await until(page, () => tape.title)
    await page.evaluate(() => music.seek(music.audio.duration - 0.05))
    await until(page, () => !tape.title)
    assert.deepEqual(page.problems, [])
    const { songs } = await listen(page), first = songs[0].levels.slice(20, LENGTH * 100 - 10)
    near(Math.min(...first), M.volume, 0.01, 'lowest level')
    await page.close()
  })

  test('what has been heard is remembered from one visit to the next', async () => {
    const titles = ['Clover', 'Rye', 'Fescue', 'Sedge', 'Timothy', 'Vetch'], heard = []
    let page
    for (const visit of [...titles, 'and once more']) {
      page = await open(titles, M, LENGTH, page)
      await page.mouse.click(200, 200)
      await until(page, () => tape.title)
      heard.push(await page.evaluate(() => tape.title))
    }
    assert.deepEqual(heard.slice(0, 6).sort(), titles.sort(), 'each visit brings another song')
    assert.ok(!heard.slice(3, 6).includes(heard[6]), 'and the next round does not open with one of the last')
    await page.close()
  })

  test('where the browser keeps nothing, it plays all the same', async () => {
    const page = await blank()
    await page.evaluateOnNewDocument(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused') } }))
    await open(['Clover', 'Rye'], M, LENGTH, page)
    await page.mouse.click(200, 200)
    await until(page, () => tape.title)
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  test('with no songs it stays quiet', async () => {
    const page = await open([])
    await page.mouse.click(200, 200)
    await wait(0.4)
    assert.deepEqual([await page.evaluate(() => tape.said.length), page.problems], [0, []])
    await page.close()
  })
})

// A page for the game itself; in it, now() is how the music stands, and `knob` the last one before the speakers
async function gamePage(from) {
  const page = await blank(undefined, from)
  await page.evaluateOnNewDocument(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (to, ...rest) { if (to === this.context.destination) window.knob = this; return connect.call(this, to, ...rest) }
    window.now = () => {
      const { audio } = __paint.music, banner = document.querySelector('#hud .banner')
      return { playing: !audio.paused, at: audio.currentTime, song: decodeURIComponent(audio.src), title: banner.classList.contains('on') && banner.textContent }
    }
    let frames = 0, since
    requestAnimationFrame(function tick(t) {
      if (window.__paint) { frames++; since ??= t }
      if (frames < 60 || t - since < 2500) requestAnimationFrame(tick)
      else console.debug(`UP ${JSON.stringify(now())}`)
    })
  })
  return page
}
// open the game, and how the music stands once it has been up for a while, untouched. It says so by itself:
// to look into a page from here counts as a click on it
async function untouched(page, view = '') {
  const said = new Promise((r) => page.on('console', (m) => m.text().startsWith('UP ') && r(JSON.parse(m.text().slice(3)))))
  await page.goto(SITE + view)
  return said
}

describe('where the browser allows sound from the start', { concurrency: 2 }, () => {
  let free
  before(async () => { free = await launch({ args: ['--autoplay-policy=no-user-gesture-required'] }) })
  after(() => free?.close())
  const visit = async (...titles) => open(titles, M, LENGTH, await blank(undefined, free))

  test('the first song begins by itself, and is all there though the page is still busy loading', async () => {
    const page = await visit('Clover', 'Rye')
    await page.evaluate(() => {
      music.begin()
      let left = 9
      requestAnimationFrame(function busy() { const t = performance.now(); while (performance.now() - t < 400); if (--left) requestAnimationFrame(busy) })
    })
    await until(page, () => tape.said.length === 2) // come and gone
    const { songs: [s], at } = await listen(page)
    near(s.to - s.from, LENGTH, 0.1, 'seconds it is heard')
    near(at(s.from + M.fadeIn / 2), M.volume / 2, 0.08, 'level halfway in')
    near(at(s.from + M.fadeIn + 0.05), M.volume, 0.01, 'level once in')
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  test('a click before the browser has answered starts that song only once', async () => {
    const page = await visit('Clover', 'Rye')
    await page.evaluate(() => {
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () { return this === music.audio ? play.call(this) : new Promise((r) => { window.answer = r }) }
      music.begin()
    })
    await until(page, () => window.answer)
    await page.mouse.click(200, 200)
    await until(page, () => tape.title)
    await heard(page, 0.3)
    await page.evaluate(() => answer())
    await until(page, () => tape.said.length === 2)
    const { songs, levels } = await listen(page)
    assert.equal(peaks(levels).length, 1, 'heard once, without a break')
    near(songs[0].to - songs[0].from, LENGTH, 0.1, 'seconds it is heard')
    assert.deepEqual(page.problems, [])
    await page.close()
  })

  test('sound that is held back all the same is let out by the first click', async () => {
    const page = await visit('Clover', 'Rye')
    await page.evaluate(() => {
      window.AudioContext = class extends AudioContext { constructor(...how) { super(...how); this.suspend() } }
      music.begin()
    })
    await until(page, () => tape.context)
    await wait(0.5)
    assert.equal(await page.evaluate(() => tape.context.state), 'suspended')
    await page.mouse.click(200, 200)
    await until(page, () => tape.context.currentTime > 1)
    const { songs } = await listen(page)
    assert.equal(songs.length, 1)
    await page.close()
  })

  test('the game plays by itself once its picture is up, but not in the clean view', async () => {
    const page = await gamePage(free)
    await page.goto(SITE)
    await page.waitForFunction(() => window.__paint, { timeout: 30000 })
    const { title, song, at } = await (await until(page, () => now().title && now())).jsonValue()
    assert.ok(files.includes(title) && song.endsWith(`/${title}.mp3`), `${title} for ${song}`)
    assert.ok(at < 0.5, `heard from ${at} s on`)
    const clean = await untouched(page, '/?clean')
    assert.deepEqual([clean.playing, clean.title], [false, false])
    assert.deepEqual(page.problems, [])
    await page.close()
  })
})

describe('in the game', () => {
  test('a song starts with the first click, under its title, and takes the title with it', async (t) => {
    const page = await gamePage()
    const before = await untouched(page)
    assert.deepEqual([before.playing, before.title], [false, false])

    await page.mouse.click(640, 360)
    await page.waitForFunction(() => document.querySelector('#hud .banner.on'), { timeout: 20000 })
    const { playing, song, title } = await page.evaluate(() => now())
    assert.ok(playing && files.includes(title) && song.endsWith(`/${title}.mp3`), `${title} for ${song}`)

    await t.test('the panel turns it down', async () => {
      near(await page.evaluate(() => knob.gain.value), 0.8, 0.01, 'level before')
      await page.evaluate(() => {
        const slider = [...document.querySelectorAll('.lil-gui .controller.number')].find((c) => c.querySelector('.name').textContent === 'volume')
        const input = slider.querySelector('input')
        input.value = 0.25
        input.dispatchEvent(new Event('input'))
      })
      await until(page, () => Math.abs(knob.gain.value - 0.25) < 0.01)
    })

    await t.test('the player in the panel plays what is picked there, and loops it', async () => {
      const picked = files.find((f) => f !== title)
      const starts = () => page.waitForFunction((picked) => {
        const b = document.querySelector('#hud .banner'), { audio } = __paint.music
        return !audio.paused && audio.currentTime < 3 && b.classList.contains('on') && b.textContent === picked
      }, { timeout: 20000 }, picked)
      await openPlayer(page)
      await press(page, picked)
      await starts()
      await press(page, 'Loop')
      await page.evaluate(() => __paint.music.seek(__paint.music.audio.duration - 3))
      await page.waitForFunction(() => __paint.music.audio.currentTime > 10, { timeout: 20000 })
      await starts()
      await press(page, 'Loop')
    })

    await page.evaluate(() => { const { audio } = __paint.music; audio.currentTime = audio.duration - 1 })
    await page.waitForFunction(() => !document.querySelector('#hud .banner.on'), { timeout: 20000 })
    assert.deepEqual(page.problems, [])
    await page.close()
  })
})
