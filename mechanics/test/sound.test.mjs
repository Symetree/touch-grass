// What is heard: that every planet's weather is known to the paint game's ambience, and what becomes of the main menu's song. The browser's player is a stand-in here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createSim } from '../src/sim.js'
import { PLANETS } from '../src/data.js'
import { WEATHERS, airOf, hourOf } from '../src/air.js'

const any = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? [][Symbol.iterator] : any()), set: () => true, apply: any, construct: any })
const STUBS = { 'songs.js': `export const SONGS = ['Grass 1', 'Grass 2', 'Grass Main Theme Demo 2'].map((title) => ({ title, url: title }))`, 'sounds.js': 'export const SOUNDS = {}' }
registerHooks({ load: (url, context, next) => { const source = STUBS[url.slice(url.lastIndexOf('/') + 1)]; return source ? { format: 'module', source, shortCircuit: true } : next(url, context) } })
class Player extends EventTarget {
  paused = true; ended = false; duration = 100; volume = 1; #at = 0
  tell(type) { setTimeout(() => this.dispatchEvent(new Event(type))) } // (after what is being done, as a browser does)
  get currentTime() { return this.#at }
  set currentTime(t) { this.#at = t; this.ended = false; this.tell('seeking'); if (t >= this.duration && !this.paused) this.end() }
  set src(_) { this.paused = true; this.#at = 0; this.tell('loadstart') }
  async play() { if (this.ended) this.#at = 0; this.paused = this.ended = false; this.tell('playing') }
  pause() { this.paused = true; this.tell('pause') }
  end() { this.#at = this.duration; this.ended = this.paused = true; this.tell('pause'); this.tell('ended') }
}
const gains = [], join = { connect: (to) => to } // (those of the music: how a song eases in and out, and how loud it is)
class Speakers { state = 'running'; currentTime = 0; destination = {}; createMediaElementSource() { return join } createGain() { const gain = new Proxy({ value: 1 }, { get: (o, k) => o[k] ?? (() => {}) }); gains.push(gain); return { ...join, gain } } }
class Decoder { async decodeAudioData() { return { sampleRate: 11025, getChannelData: () => new Float32Array(11025) } } }
const loud = () => +(music.audio.volume * gains[1].value).toFixed(6)
for (const [name, value] of Object.entries({ window: any(), addEventListener() {}, Audio: Player, AudioContext: Speakers, OfflineAudioContext: Decoder, fetch: async () => new Response(''), localStorage: { getItem: () => null, setItem() {} } })) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
const { music, menuSong, hear, lights, LOUD } = await import('../src/audio.js'), { mix, PLACES } = await import('../../paint/src/ambience.js')
const sim = createSim({ seed: 1 }), hand = { speed: 0, pan: 0, grass: 0, water: false }
const heard = (s, menu) => { for (let t = 0; t < s; t += 0.1) hear(0.1, sim, menu, 1, hand) }
const after = (ms) => new Promise((r) => setTimeout(r, ms))
const cut = async () => { await after(200); for (let i = 0; i < 3; i++) await after(5) } // (what the player takes to bring the sound down before it does something, and then for all to have been told of it, also on a busy computer)

test('every weather of every planet is known, and gives levels that can be played', () => {
  for (const [p, { key, weather }] of PLANETS.entries()) for (const [name] of weather) {
    assert.ok(WEATHERS[name], `${name} on ${key}`)
    const air = airOf({ S: { at: p, travel: null }, clock: () => ({ f: 0.3 }), weather: () => ({ name }) })
    assert.ok(PLACES[air.map], `${key} sounds like ${air.map}`)
    for (const [layer, k] of Object.entries(mix(air))) assert.ok(Number.isFinite(k) && k >= 0, `${layer} on ${key}, ${name}`)
  }
  assert.ok(mix(airOf({ S: { at: 0, travel: {} } })).rumble > 0) // (in flight)
})
test('the hour goes by the light: up at dawn, down at dusk, and round without a jump', () => {
  for (const [f, from, to] of [[0, 4.9, 5.1], [0.09, 6, 7], [0.3, 11, 14], [0.6, 19, 21], [0.7, 21, 24], [0.999, 4.9, 5]]) assert.ok(hourOf(f) >= from && hourOf(f) <= to, `${f}: ${hourOf(f)}`)
})
test('the menu has its own song, round and round, twice as loud; then it dies away, and the others follow after the usual quiet', async () => {
  menuSong(true)
  assert.match(music.song.title, /Main Theme/)
  music.audio.end()
  await cut()
  assert.ok(music.playing && !music.audio.paused && !music.wait) // (again, at once)
  music.audio.currentTime = 40
  await cut()
  heard(3.5, true)
  assert.equal(loud(), 2 * LOUD.music.volume)
  assert.ok(lights()) // (the stars go by it)
  menuSong(false)
  heard(1.5, false)
  assert.ok(music.audio.volume > 0.2 && music.audio.volume < 0.7)
  heard(2, false)
  await cut()
  assert.ok(music.wait > 25 && !/Main Theme/.test(music.song.title))
  assert.equal(loud(), LOUD.music.volume)
  assert.equal(lights(), null)
})
test('back to the menu from another song, and off again with music switched off', async () => {
  music.next()
  await cut()
  music.audio.currentTime = 20
  await cut()
  menuSong(true)
  assert.doesNotMatch(music.song.title, /Main Theme/) // (first that one dies away, no louder than it was)
  heard(1, true)
  assert.ok(loud() < LOUD.music.volume)
  assert.equal(lights(), null)
  heard(3, true)
  await cut()
  assert.match(music.song.title, /Main Theme/)
  heard(3.5, true)
  assert.ok(!music.audio.paused && loud() === 2 * LOUD.music.volume)
  LOUD.music.on = false
  menuSong(false)
  heard(4, false)
  await cut()
  assert.ok(!music.playing && music.audio.paused && loud() === LOUD.music.volume)
  LOUD.music.on = true
})
test('a theme that only the click on Start could begin plays on in the game, as loud as any song there', async () => {
  menuSong(true)
  await cut()
  music.audio.currentTime = 0.1
  await cut()
  menuSong(false)
  heard(5, false)
  assert.ok(!music.audio.paused && loud() === LOUD.music.volume && !music.loop && /Main Theme/.test(music.song.title))
  music.pause()
})
