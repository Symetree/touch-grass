// The songs: their shuffled order, the pauses between them, and how music.mjs readies them (needs ffmpeg).
// How they sound in the game is musictest.mjs.
//   node scripts/songtest.mjs
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createOrder, pauseBetween } from '../src/music.js'
import { DEFAULTS } from '../src/params.js'
import { ready, waiting } from './music.mjs'

// a stereo 32-bit float WAV, as music software exports them, of at(t) for so many seconds
function wav(seconds, at, rate = 44100) {
  const n = Math.round(seconds * rate), b = Buffer.alloc(44 + n * 8)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16)
  b.writeUInt16LE(3, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 8, 28)
  b.writeUInt16LE(8, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(n * 8, 40)
  for (let i = 0; i < n; i++) { const v = at(i / rate); b.writeFloatLE(v, 44 + i * 8); b.writeFloatLE(v, 48 + i * 8) }
  return b
}
// a 1 kHz tone peaking at so many dB: in stereo its loudness is that same number of LUFS
const tone = (t, dB) => 10 ** (dB / 20) * Math.sin(2 * Math.PI * 1000 * t)

const SIX = ['a', 'b', 'c', 'd', 'e', 'f'], SIXTEEN = [...'abcdefghijklmnop']
// the next so many songs, each heard
const take = (order, n) => Array.from({ length: n }, () => { const s = order.next(); order.heard(s); return s })

test('every song plays once before any plays again', () => {
  const order = createOrder(SIX)
  for (let round = 0; round < 50; round++) assert.deepEqual(take(order, 6).sort(), SIX)
})

test('no song plays twice in a row, even from one round to the next', () => {
  for (const songs of [SIX, ['a', 'b', 'c'], ['a', 'b']]) {
    const got = take(createOrder(songs), 6000)
    assert.equal(got.findIndex((s, i) => s === got[i - 1]), -1)
  }
})

test('every song opens the order about as often as the others', () => {
  const opens = Object.fromEntries(SIX.map((s) => [s, 0]))
  for (let i = 0; i < 6000; i++) opens[createOrder(SIX).next()]++
  for (const s of SIX) assert.ok(opens[s] > 850 && opens[s] < 1150, `${s} opened ${opens[s]} of 6000, expected about 1000`)
})

test('no song is back before half of the others have been heard, even from one round to the next', () => {
  for (let n = 2; n <= 16; n++) {
    const got = take(createOrder(SIXTEEN.slice(0, n)), 3000)
    const fewest = Math.min(...got.map((s, i) => i - got.lastIndexOf(s, i - 1) - 1).slice(n))
    assert.ok(fewest >= Math.floor(n / 2), `of ${n} songs, one was back after ${fewest} others`)
  }
})

test('each round comes in an order of its own', () => {
  const order = createOrder(SIX), orders = new Set()
  for (let round = 0; round < 5000; round++) orders.add(take(order, 6).join(''))
  assert.ok(orders.size > 650, `${orders.size} of the 720 orders there are`)
})

test('all of this also holds when every song is heard on a visit of its own', () => {
  let kept
  const got = []
  for (let visit = 0; visit < 1600; visit++) {
    const order = createOrder(SIXTEEN, { ...kept, keep: (heard) => { kept = structuredClone(heard) } })
    got.push(...take(order, 1))
  }
  for (let i = 0; i < 1600; i += 16) assert.equal(new Set(got.slice(i, i + 16)).size, 16, 'every song once a round')
  assert.ok(Math.min(...got.map((s, i) => i - got.lastIndexOf(s, i - 1) - 1).slice(16)) >= 8)
})

test('a song added in the middle of a round still comes in it', () => {
  const songs = SIX.slice(), order = createOrder(songs), first = take(order, 4)
  songs.push('new')
  assert.deepEqual([...first, ...take(order, 3)].sort(), [...SIX, 'new'].sort())
})

test('when the last song missing from a round is taken out, the next round begins', () => {
  const songs = SIX.slice(), order = createOrder(songs), five = take(order, 5)
  songs.splice(songs.indexOf(order.next()), 1)
  assert.deepEqual(take(order, 5).sort(), five.sort())
})

test('a single song plays again and again', () => {
  assert.deepEqual(take(createOrder(['a']), 3), ['a', 'a', 'a'])
})

test('with no songs there is nothing to play', () => {
  assert.equal(createOrder([]).next(), undefined)
})

test('a song taken out of the list does not come any more, even when it was the next', () => {
  const songs = SIX.slice(), order = createOrder(songs), gone = order.next()
  songs.splice(songs.indexOf(gone), 1)
  assert.ok(!take(order, 50).includes(gone))
})

test('the song to come stays the same until it has been heard', () => {
  const order = createOrder(SIX), first = order.next()
  assert.equal(order.next(), first)
  order.heard(first)
  assert.notEqual(order.next(), first)
})

test('a song picked out of turn counts for its round, and does not come right after itself', () => {
  for (let i = 0; i < 500; i++) {
    const order = createOrder(SIX), round = take(order, 2), due = order.next()
    const picked = SIX.find((s) => !round.includes(s) && s !== due)
    order.heard(picked)
    assert.equal(order.next(), due, 'the song that was due still comes next')
    assert.deepEqual([...round, picked, ...take(order, 3)].sort(), SIX)
    // and again as the last of a round: the next round does not open with it
    order.heard('c')
    assert.notEqual(order.next(), 'c')
  }
})

test('without the shuffle, songs follow the list, on from the one last heard and round to its top', () => {
  const order = createOrder(SIX)
  order.shuffled = false
  assert.deepEqual(take(order, 3), ['a', 'b', 'c'])
  order.heard('e')
  assert.deepEqual(take(order, 3), ['f', 'a', 'b'])
  assert.deepEqual([order.prev('b'), order.prev('a')], ['a', 'f'])
})

test('back goes through the songs as they were heard', () => {
  const order = createOrder(SIX), [a, b, c] = take(order, 3)
  const back = (from) => { const s = order.prev(from); if (s) order.heard(s); return s }
  assert.deepEqual([back(c), back(b), back(a)], [b, a, undefined])
  assert.ok(![a, b, c].includes(order.next()), 'and then on with the round')
})

test('back from a song that is only to come is the one heard last', () => {
  for (const shuffled of [true, false]) {
    const order = createOrder(SIX)
    order.shuffled = shuffled
    const [, , c] = take(order, 3)
    assert.equal(order.prev(order.next()), c)
  }
})

test('a song taken out after it came up is passed over on the way back, and the list goes on behind it', () => {
  const songs = SIX.slice(), order = createOrder(songs)
  order.shuffled = false
  take(order, 3)
  songs.splice(songs.indexOf('c'), 1)
  assert.deepEqual(take(order, 1), ['d'])
  order.shuffled = true
  assert.equal(order.prev('d'), 'b')
})

test('pauses fall anywhere between 30 and 60 s, as the game is set', () => {
  const pauses = Array.from({ length: 20000 }, () => pauseBetween(DEFAULTS.music))
  assert.ok(Math.min(...pauses) >= 30 && Math.max(...pauses) <= 60)
  // each ten-second stretch of the range gets its share, about 6667 of 20000
  for (let from = 30; from < 60; from += 10) {
    const n = pauses.filter((p) => p >= from && p < from + 10).length
    assert.ok(n > 6300 && n < 7030, `${n} pauses of ${from} to ${from + 10} s, expected about 6667`)
  }
})

describe('readying songs for the game', () => {
  let dir
  before(() => { dir = mkdtempSync(join(tmpdir(), 'songs-')) })
  after(() => rmSync(dir, { recursive: true, force: true }))
  const song = (name, seconds, at) => { const f = join(dir, name); writeFileSync(f, wav(seconds, at)); return f }
  // loudness and true peak by ffmpeg's other meter, and the length
  function heard(name) {
    const file = join(dir, name)
    const m = JSON.parse(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/\{[^{}]*\}\s*(?=\[|$)/)[0])
    const seconds = +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout
    return { loudness: +m.input_i, peak: +m.input_tp, seconds }
  }

  test('a loud and a soft song come out equally loud, at -18 LUFS', () => {
    for (const [name, dB] of [['loud', -6], ['soft', -30]]) {
      ready(song(name + '.wav', 6, (t) => tone(t, dB)), dir)
      const { loudness } = heard(name + '.mp3')
      assert.ok(Math.abs(loudness + 18) < 0.4, `${name}: ${loudness} LUFS`)
    }
  })

  test('a soft song with sharp peaks comes out as loud as the others, with nothing but the peaks held back', () => {
    // -32 LUFS, with a 1 ms click at -10 dB every 4 s: 14 dB more would put the clicks well over full scale
    ready(song('peaky.wav', 12, (t) => tone(t, t % 4 < 0.001 ? -10 : -32)), dir)
    const { loudness, peak } = heard('peaky.mp3')
    assert.ok(Math.abs(loudness + 18) < 0.4, `${loudness} LUFS`)
    assert.ok(peak < -0.5, `peaks at ${peak} dB, expected -1 at most`)
    // the tone between the clicks, from a tenth of a second after one to just before the next: as steady as it was
    const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', join(dir, 'peaky.mp3'), '-ac', '1', '-ar', '44100', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }).stdout
    const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length >> 2), levels = []
    for (let t = 4.1; t < 7.9; t += 0.05) levels.push(20 * Math.log10(Math.hypot(...x.subarray(t * 44100, (t + 0.05) * 44100)) / Math.sqrt(2205 / 2)))
    assert.ok(Math.max(...levels) - Math.min(...levels) < 0.2, `the tone goes from ${Math.min(...levels).toFixed(2)} to ${Math.max(...levels).toFixed(2)} dB`)
  })

  test('silence and faint hiss at the ends go, a silent passage inside stays', () => {
    // 2 s of nothing, 3 s of tone, 2 s of nothing, 3 s of tone, 8 s of hiss 60 dB under it
    ready(song('gaps.wav', 18, (t) => (t < 2 ? 0 : t < 5 ? tone(t, -18) : t < 7 ? 0 : t < 10 ? tone(t, -18) : tone(t, -78))), dir)
    const { seconds } = heard('gaps.mp3')
    assert.ok(seconds >= 8 && seconds < 9, `${seconds} s long, expected 8 to 9`)
  })

  test('the song given is only read', () => {
    const file = song('Late Summer, Take 2.wav', 2, (t) => tone(t, -12)), was = readFileSync(file)
    ready(file, dir)
    assert.ok(readFileSync(file).equals(was))
    assert.ok(existsSync(join(dir, 'Late Summer, Take 2.mp3')))
  })

  test('a # or % in a name is spelled out, as neither can be in the address of a song', () => {
    for (const [name, title] of [['Prelude #2', 'Prelude No. 2'], ['50% Rain', '50 percent Rain']]) {
      const file = song(name + '.wav', 2, (t) => tone(t, -12))
      assert.equal(ready(file, dir).title, title)
      assert.ok(existsSync(join(dir, title + '.mp3')))
      assert.ok(!waiting(dir).includes(file), `${name} no longer waits`)
    }
  })

  test('a file that is not music is refused, and the song it would replace stays', () => {
    ready(song('kept.wav', 2, (t) => tone(t, -12)), dir)
    const was = readFileSync(join(dir, 'kept.mp3'))
    writeFileSync(join(dir, 'kept.wav'), 'not a song')
    assert.throws(() => ready(join(dir, 'kept.wav'), dir), /kept\.wav/)
    assert.ok(readFileSync(join(dir, 'kept.mp3')).equals(was))
  })

  test('songs put in the folder wait until they are readied, and again once they are replaced', () => {
    const inbox = mkdtempSync(join(dir, 'inbox-')), file = join(inbox, 'New Song.wav')
    writeFileSync(file, wav(2, (t) => tone(t, -12)))
    writeFileSync(join(inbox, 'notes.txt'), 'not a song')
    assert.deepEqual(waiting(inbox), [file])
    ready(file, inbox)
    assert.deepEqual(waiting(inbox), [])
    const later = new Date(Date.now() + 60000)
    utimesSync(file, later, later)
    assert.deepEqual(waiting(inbox), [file])
  })
})
