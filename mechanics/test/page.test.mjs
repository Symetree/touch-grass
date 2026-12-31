// Loads the whole page with a stand-in for the browser that takes everything and shows nothing. A text that cannot be read stops the page, and the run with it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createSim } from '../src/sim.js'
import { PLANETS, RESEARCH } from '../src/data.js'

const any = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? [][Symbol.iterator] : any()), set: () => true, apply: any, construct: any })
const frames = [], give = ({ S }) => { S.energy = 1e9; for (const kind of ['el', 'drops', 'grass', 'seeds']) for (const k in S[kind]) S[kind][k] = 1e8 }
const saved = createSim({ seed: 3 })
give(saved)
saved.travel(1)
const STUBS = [[/\.css$/, ''], [/\/songs\.js$/, 'export const SONGS = [{ title: "Grass Main Theme", url: "" }]'], [/\/sounds\.js$/, 'export const SOUNDS = {}']] // (what Vite makes of files)
registerHooks({ load: (url, context, next) => { const stub = STUBS.find(([is]) => is.test(url)); return stub ? { format: 'module', source: stub[1], shortCircuit: true } : next(url, context) } })
const nothing = Object.fromEntries(['window', 'document', 'ResizeObserver', 'addEventListener', 'setInterval', 'Path2D', 'Image', 'Audio', 'AudioContext', 'OfflineAudioContext', 'fetch'].map((name) => [name, any()]))
const browser = { ...nothing, matchMedia: () => ({ matches: false }), devicePixelRatio: 1, requestAnimationFrame: (f) => frames.push(f), localStorage: { getItem: (k) => (k.endsWith('windows') ? null : saved.pack()), setItem() {} } }
for (const [name, value] of Object.entries(browser)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })

test('the page opens with the menu, where the run waits, and goes on wherever your ship is, also on its first flight to a planet', async () => {
  await import('../src/main.js')
  const { game } = await import('../src/page.js'), { sim } = game, { S } = sim
  let now = performance.now()
  const go = (s) => { for (const end = S.t + s; S.t < end;) { const was = S.t; for (let i = 0; i < 4; i++) frames.shift()((now += 250)); assert.ok(S.t > was) } }
  assert.ok(S.travel && !S.planets[1]) // (as it was saved)
  const { t } = S
  for (let i = 0; i < 20; i++) frames.shift()((now += 250))
  assert.equal(S.t, t)
  game.menu.leave()
  for (let i = 0; i < 8; i++) frames.shift()((now += 250))
  assert.ok(!game.menu.seen)
  go(S.travel.time + 5)
  assert.ok(!S.travel && S.planets[1])
  for (const id in RESEARCH) S.research[id] = RESEARCH[id].max
  for (let p = 2; p < PLANETS.length; p++) { // and with everything researched, and each planet looked at from the way to the next
    give(sim)
    assert.ok(sim.travel(p))
    for (const [i, view] of [[p - 2, 'base'], [p - 1, 'store']]) { Object.assign(game, { planet: i, view }); go(1) }
    game.planet = null
    go(1)
    S.travel.left = 0.05
    go(1)
    assert.ok(S.planets[p])
  }
})
