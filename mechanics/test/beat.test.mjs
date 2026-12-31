// The beat that the stars of the main menu go by, found in made-up music, where it is known.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { beatOf, createBeat, lit } from '../src/beat.js'

const RATE = 11025, wave = (hz, i) => Math.sin((2 * Math.PI * hz * i) / RATE)
// a soft chord for 24 s, and over it, from 8 s to 16 s, drums: a kick and a snare by turns, one each half second
function song(drums) {
  const x = Float32Array.from({ length: 24 * RATE }, (_, i) => 0.03 * (wave(220, i) + wave(277, i))), kicks = [], snares = []
  let seed = 1
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  for (let n = 0; n < (drums ? 16 : 0); n++) {
    const s = 8 + n / 2, at = Math.round(s * RATE)
    ;(n % 2 ? snares : kicks).push(s)
    // (as real ones have it: a snare with some body in the lows, and a kick with a click in the highs)
    for (let i = 0; i < 0.3 * RATE; i++) x[at + i] += n % 2 ? (0.2 * noise() + 0.17 * wave(90, i)) * Math.exp(-i / RATE / 0.05) : 0.5 * wave(60, i) * Math.exp(-i / RATE / 0.1) + 0.15 * noise() * Math.exp(-i / RATE / 0.01)
  }
  return { x, kicks, snares }
}
const { x, kicks, snares } = song(true), beat = await beatOf(x, RATE)

test('every drum hit is found where it is, and none where there are none', async () => {
  for (const [name, all] of Object.entries({ kicks, snares })) {
    assert.equal(beat[name].length, all.length, name)
    beat[name].forEach(([s, hard], i) => assert.ok(Math.abs(s - all[i]) < 0.05 && hard > 0.5 && hard <= 1, `${name}: ${hard} at ${s}`))
  }
  const soft = await beatOf(song(false).x, RATE)
  assert.deepEqual([soft.kicks, soft.snares], [[], []])
})
test('a song is heard with both ears: what is only at its sides is no drum', async () => {
  const side = Float32Array.from(x, (_, i) => (i % 5000 < 300 ? 0.3 * wave(3000, i) : 0)), ears = [x.map((v, i) => v + side[i]), x.map((v, i) => v - side[i])]
  assert.ok((await beatOf(ears[0], RATE)).snares.length > snares.length) // (there is something to be taken for one)
  Object.assign(globalThis, { fetch: async () => new Response(''), OfflineAudioContext: class { async decodeAudioData() { return { sampleRate: RATE, numberOfChannels: 2, getChannelData: (i) => ears[i] } } } })
  const now = createBeat({ title: 'made up', url: '' })
  for (let i = 0; i < 100 && !now(0); i++) await new Promise((r) => setTimeout(r, 20))
  for (const s of [2, 5, 18, 23]) assert.deepEqual(now(s).snares, [0, 0, 0, 0], `at ${s}`)
  assert.ok(Math.max(...now(snares[0] + 0.1).snares) > 0.3)
})
test('the stars flare up with a hit and calm down after it, bank by bank for the snares, and only glow where it is quiet', () => {
  const at = (s) => lit(beat, s)
  assert.ok(at(8.06).kick > 0.5 && at(8.2).kick < at(8.06).kick && at(8.45).kick < 0.15)
  for (let n = 0; n < 4; n++) assert.deepEqual(at(snares[n] + 0.05).snares.map((v) => v > 0.3), [0, 1, 2, 3].map((bank) => bank === n))
  for (const s of [4, 20]) {
    const now = at(s)
    assert.deepEqual([now.kick, ...now.snares], [0, 0, 0, 0, 0])
    assert.ok(now.glow > 0 && now.glow < at(8.1).glow)
  }
  assert.deepEqual(at(99), { kick: 0, snares: [0, 0, 0, 0], glow: 0 }) // (after its end)
})
