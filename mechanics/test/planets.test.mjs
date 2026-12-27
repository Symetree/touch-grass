import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { KEYS, SPECIES, RESEARCH, BUILD, BASE, RULES, GRID } from '../src/data.js'

const run = (sim, s) => { for (let i = 0; i < s * 10; i++) sim.step(0.1) }
const rich = (sim) => {
  sim.S.energy = 1e7
  for (const kind of ['el', 'drops']) for (const k in sim.S[kind]) sim.S[kind][k] = 1e5
}
// research, without the wait, and whatever it needs first
const learn = (sim, ...ids) => ids.forEach((id) => {
  if (sim.S.research[id] || sim.S.built[id]) return
  if (BUILD[id]) return assert.ok(sim.build(id), id)
  for (const need of [RESEARCH[id].needs ?? []].flat()) learn(sim, need)
  assert.ok(sim.research(id), id)
  sim.S.lab.left = 0
  sim.step(0.1)
})
const more = (sim, id) => { assert.ok(sim.research(id), id); sim.S.lab.left = 0; sim.step(0.1) }
const mowAll = (sim) => { for (let y = 1; y < GRID.h; y += 2) sim.mow(0, y, GRID.w, y) }
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a}, not ${b}`)
const N = GRID.w * GRID.h
const standing = (P) => P.g.reduce((n, g) => n + (g >= 0), 0)

// a run with some of the research done, on the first planet, which has these buildings and bots. Your own ship takes no energy
const colony = ({ know = [], build = {}, bots = {}, seed = 1 } = {}) => {
  const sim = createSim({ seed }), { S } = sim, P = S.planets[0]
  rich(sim)
  learn(sim, 'bots', ...know)
  for (const id in build) { learn(sim, BASE[id].needs); for (let i = 0; i < build[id]; i++) assert.ok(sim.settle(id), id) }
  for (const id in bots) { learn(sim, BUILD[id].needs); for (let i = 0; i < bots[id]; i++) assert.ok(sim.build(id), id) }
  S.tune.life = 0
  return { sim, S, P }
}
const leave = (sim, to = 1) => { rich(sim); assert.ok(sim.travel(to)); run(sim, RULES.trip + 1) }

// ---- a planet's own store --------------------------------------------------------------------------------------------------

test('what bots mow goes into the store of their planet, and what you mow to your ship', () => {
  const { sim, S, P } = colony({ bots: { mower: 2 } }), had = sum(S.grass)
  run(sim, 60)
  assert.ok(sum(P.grass) > 100 && sum(P.seeds) > 100)
  assert.equal(sum(S.grass), had)
  const there = sum(P.grass)
  mowAll(sim)
  assert.ok(sum(S.grass) > had + 500)
  assert.equal(sum(P.grass), there)
})

test('nothing moves between your ship and a planet by itself: you load it, or leave it there', () => {
  const { sim, S, P } = colony()
  Object.assign(P.grass, { rye: 500, clover: 20 }); P.el.C = 30; P.fertilizer = 12; P.drops.root = 2; P.energy = 800
  Object.assign(S.grass, { rye: 0, clover: 0 })
  run(sim, 20)
  assert.deepEqual([P.grass.rye, S.grass.rye], [500, 0])
  assert.ok(sim.move(true, 'grass', 'rye', 100))
  assert.deepEqual([P.grass.rye, S.grass.rye], [400, 100])
  assert.ok(sim.move(true, 'grass')) // everything of that kind
  assert.deepEqual([sum(P.grass), S.grass.rye, S.grass.clover], [0, 500, 20])
  assert.equal(sim.move(true, 'grass'), false) // nothing left
  assert.ok(sim.move(true, 'el', 'C') && sim.move(true, 'drops') && sim.move(true, 'fertilizer') && sim.move(true, 'energy'))
  assert.deepEqual([P.el.C, P.drops.root, P.fertilizer, P.energy], [0, 0, 0, 0])
  assert.ok(sim.move(false, 'grass', 'clover')) // and back
  assert.deepEqual([P.grass.clover, S.grass.clover], [20, 0])
  // energy only as far as there is room for it
  S.energy = 1e5
  assert.ok(sim.move(false, 'energy'))
  assert.deepEqual([P.energy, S.energy], [RULES.store, 1e5 - RULES.store])
  assert.equal(sim.move(false, 'energy'), false)
  // not in flight, and then with the next planet
  leave(sim)
  assert.equal(P.grass.clover, 20)
  sim.move(false, 'el', 'Fe', 10)
  assert.deepEqual([P.el.Fe, S.planets[1].el.Fe], [0, 10])
  sim.travel(0)
  assert.equal(sim.move(false, 'el', 'Fe', 10), false)
})

test('loading all of the seed leaves the sowing bots what they need, unless you ask for just that', () => {
  const { sim, S, P } = colony({ bots: { sower: 1 } })
  P.crop = 'rye'
  Object.assign(P.seeds, { rye: 3 * N, wild: 100, clover: 50 })
  P.g.fill(1)
  const had = { ...S.seeds }
  assert.ok(sim.move(true, 'seeds'))
  assert.deepEqual([P.seeds.rye, P.seeds.wild, P.seeds.clover], [N, 100, 0])
  assert.deepEqual([S.seeds.rye - had.rye, S.seeds.clover - had.clover], [2 * N, 50])
  assert.ok(sim.move(true, 'seeds', 'rye'))
  assert.equal(P.seeds.rye, 0)
})

// ---- energy ----------------------------------------------------------------------------------------------------------------

test('a planet lives off its own energy; without any its bots stand still, and while you are there they use yours', () => {
  const { sim, S, P } = colony({ bots: { mower: 2 } })
  P.energy = 30
  let had = S.energy
  run(sim, 10)
  near(had - S.energy, 2 * RULES.botUse * 10 - 30, 0.01)
  assert.equal(P.energy, 0)
  leave(sim)
  had = S.energy
  let at = P.bots.mower[0]
  run(sim, 20)
  assert.equal(P.bots.mower[0], at)
  assert.equal(S.energy, had)
  P.energy = 60
  run(sim, 5)
  assert.notEqual(P.bots.mower[0], at)
  near(P.energy, 60 - 2 * RULES.botUse * 5, 0.01)
  assert.equal(S.energy, had)
})

test('a planet stores a little energy, and more with each silo and each upgrade of them', () => {
  const { sim, S } = colony({ build: { silo: 2 } })
  assert.equal(sim.capacity(0), RULES.store + 2 * RULES.silo)
  more(sim, 'siloroom')
  assert.equal(sim.capacity(0), RULES.store + 2 * RULES.silo * (1 + RULES.siloUp))
  assert.ok(sim.move(false, 'energy'))
  assert.equal(S.planets[0].energy, sim.capacity(0))
})

test('the furnaces of a planet turn grass from its store into energy that stays there, each as much as yours, and wait while it is full', () => {
  for (const furnace of [1, 3]) {
    const { sim, S, P } = colony({ build: { furnace, silo: 1 } }), had = S.energy
    P.grass.fescue = 2000
    assert.ok(sim.enqueue('furnace', 'fescue', Infinity, P))
    assert.equal(P.grass.fescue, 0)
    run(sim, 10)
    near(P.energy, furnace * RULES.furnace * 10 * SPECIES.fescue.fuel, 1e-6)
    assert.equal(S.energy, had)
    P.energy = sim.capacity(0) - 5
    run(sim, 20)
    near(P.energy, sim.capacity(0), 1e-6)
    const left = P.furnace[0].n - P.furnace[0].done
    run(sim, 20)
    assert.equal(P.furnace[0].n - P.furnace[0].done, left) // (nothing is burnt for nothing)
    P.energy = 0
    run(sim, 1)
    assert.ok(P.energy > 0)
  }
})

test('with biofuel they use the carbon there, and only that', () => {
  const { sim, S, P } = colony({ know: ['biofuel'], build: { furnace: 1, silo: 1 } }), had = S.el.C
  P.grass.fescue = 1000; P.el.C = 1
  sim.enqueue('furnace', 'fescue', 100, P)
  run(sim, 11)
  near(P.energy, 50 * 2 * RULES.biofuel + 50 * 2, 1e-6) // (carbon for 50 of them)
  assert.deepEqual([P.el.C, S.el.C], [0, had])
})

test('the extractors of a planet wait while it is short of energy, so that its bots go on, and use yours while you are there', () => {
  const { sim, S, P } = colony({ build: { extractor: 2 } }), low = RULES.low * RULES.store
  P.grass.rye = 1000
  sim.enqueue('extractor', 'rye', Infinity, P)
  P.energy = low + 60
  leave(sim) // (the flight is long enough for those 60)
  near(P.energy, low, 1e-6)
  const { Si } = P.el
  near(Si, 60 * SPECIES.rye.el.Si, 0.01)
  run(sim, 30)
  assert.equal(P.el.Si, Si)
  sim.travel(0); run(sim, RULES.trip + 0.1)
  const had = P.el.Si
  run(sim, 10)
  near(P.el.Si - had, 2 * RULES.extractor * 10 * SPECIES.rye.el.Si, 0.2)
  assert.ok(S.el.Si >= 1e5) // (what they make stays there)
})

test('solar arrays make energy from the sun of their planet, up to what it can store, and more with both upgrades', () => {
  const { sim, S, P } = colony({ build: { array: 2, silo: 1 } }), at = (phase) => { while (sim.clock(0).phase !== phase) sim.step(0.1); Object.assign(P, { weather: 0, spell: 1e3, energy: 0 }); run(sim, 10); return P.energy / (10 * 2 * RULES.array) }
  leave(sim)
  near(at('Day'), 1, 1e-6)
  near(at('Night'), 0, 1e-6)
  learn(sim, 'moonlight')
  near(at('Night'), RULES.moonlight, 1e-6)
  more(sim, 'solarpower')
  near(at('Day'), 1 + RULES.solarUp, 1e-6)
  P.energy = sim.capacity(0) - 1
  run(sim, 10)
  near(P.energy, sim.capacity(0), 1e-6)
  assert.ok(S.planets[1].energy === 0)
})

// ---- machines and utility bots ---------------------------------------------------------------------------------------------

test('everything on a planet has to be researched first, is built where you are, costs more each time, and there is only so much room', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  for (const id in BASE) { assert.ok(RESEARCH[BASE[id].needs], id); assert.equal(sim.settle(id), false, id) }
  for (const id in BASE) {
    learn(sim, BASE[id].needs)
    let was = 0
    for (let n = 1; n <= BASE[id].max; n++) {
      const { energy } = sim.baseCost(id)
      assert.ok(energy > was, `${id} ${n}`)
      was = energy
      assert.ok(sim.settle(id))
      assert.equal(S.planets[0].built[id], n)
    }
    assert.ok(sim.baseFull(id))
    assert.equal(sim.settle(id), false)
  }
  leave(sim)
  assert.ok(Object.values(S.planets[1].built).every((n) => n === 0)) // each planet has its own
  assert.deepEqual(sim.baseCost('silo'), { energy: BASE.silo.cost.energy, el: BASE.silo.cost.el, drops: {} })
  sim.travel(0)
  assert.equal(sim.settle('silo'), false) // not in flight
})

// what makes each of them better. (An upgrade that needs one of them, or the research for it, counts)
const UPGRADES = { furnace: 'furnace', silo: 'siloroom', extractor: 'extractspeed', composter: 'compostspeed', seedbank: 'seedluck', port: 'shipstop', array: 'solarpower' }
test('everything on a planet has an upgrade, and so have the utility bots', () => {
  assert.deepEqual(Object.keys(UPGRADES).sort(), Object.keys(BASE).sort())
  for (const id of [...Object.values(UPGRADES), 'utilityload']) assert.ok(RESEARCH[id].max > 1 && RESEARCH[id].group === 'Efficiencies', id)
})

test('a composter on a planet makes fertilizer for the sowing bots there', () => {
  const { sim, S, P } = colony({ know: ['botfeed'], build: { composter: 2 }, bots: { sower: 1 } }), had = S.fertilizer
  leave(sim)
  Object.assign(P, { energy: 1000, crop: 'rye', feeding: true })
  P.g.fill(-1); P.seeds.rye = N; P.grass.wild = 200
  assert.ok(sim.enqueue('composter', 'wild', Infinity, P))
  run(sim, 5)
  near(P.fertilizer + P.fed.reduce((n, f) => n + (f > 0), 0), 2 * RULES.composter * 5, 0.2)
  assert.ok(P.fed.some((f) => f > 0))
  assert.equal(S.fertilizer, had)
})

test('a utility bot carries the grass you choose to the machine you choose, a load at a time, for as long as there is some', () => {
  const { sim, P } = colony({ build: { furnace: 1, extractor: 1, silo: 1 }, bots: { utility: 1 } }), [b] = P.bots.utility
  leave(sim)
  P.energy = 5000
  Object.assign(P.grass, { rye: 100, fescue: 100 })
  Object.assign(b, { grass: 'fescue', to: 'extractor' })
  run(sim, RULES.haulTime / 2 - 0.2)
  assert.deepEqual(b.load, { key: 'fescue', n: RULES.haul })
  assert.equal(P.grass.fescue, 100 - RULES.haul)
  assert.equal(P.extractor.length, 0)
  run(sim, 0.4)
  assert.equal(b.load, null)
  assert.equal(P.extractor[0].key, 'fescue')
  run(sim, 60)
  assert.deepEqual([P.grass.rye, P.grass.fescue, P.extractor.length], [100, 0, 0])
  near(P.el.Fe, 100 * SPECIES.fescue.el.Fe, 1e-6)
  b.grass = 'any' // then it takes what there is most of
  P.grass.rye = 200; P.grass.fescue = 150
  run(sim, 0.2)
  assert.equal(b.load.key, 'rye')
})

test('it brings no more than the machine can work through soon, and takes it back if there is no room for it', () => {
  const { sim, P } = colony({ build: { furnace: 1, silo: 6 }, bots: { utility: 1 } }), [b] = P.bots.utility, all = () => sum(P.grass) + sum(P.furnace.map((q) => q.n - q.done)) + (b.load?.n ?? 0)
  Object.assign(b, { grass: 'fescue', to: 'furnace' })
  P.grass.fescue = 5000
  for (let i = 0; i < 40; i++) { run(sim, 2); assert.ok(sim.busy('furnace', P) < RULES.ahead + RULES.haul / RULES.furnace + 0.1) }
  assert.ok(P.furnace.length)
  sim.S.tune.bots = 0
  P.energy = sim.capacity(0) // (now the furnace waits)
  run(sim, 30)
  assert.ok(P.furnace.length && b.x === 0)
  P.furnace.splice(0)
  while (!b.load) sim.step(0.1)
  const had = all()
  KEYS.slice(3, 3 + RULES.queue).forEach((key) => P.furnace.push({ key, n: 1, done: 0 })) // full while it is on its way
  run(sim, 5)
  near(all(), had + RULES.queue, 1e-6)
  assert.equal(b.load, null)
})

test('one utility bot keeps a furnace busy with common grass, and each upgrade has it carry more', () => {
  const { sim, P } = colony({ build: { furnace: 1, silo: 6 }, bots: { utility: 1 } })
  Object.assign(P.bots.utility[0], { grass: 'wild', to: 'furnace' })
  P.grass.wild = 1e5
  run(sim, 20)
  const had = P.grass.wild
  run(sim, 200)
  near((had - P.grass.wild) / 200, RULES.furnace, 0.3)
  assert.equal(sim.haul(), RULES.haul)
  more(sim, 'utilityload')
  assert.equal(sim.haul(), RULES.haul * (1 + RULES.haulUp))
})

test('a planet with bots of each kind and a furnace goes on for hours without you, and has energy left over', () => {
  for (const [furnace, mower, sower, utility] of [[1, 1, 1, 1], [2, 2, 2, 3]]) for (const crop of ['fescue', 'clover']) {
    const { sim, S, P } = colony({ build: { furnace, silo: 1, extractor: 1 }, bots: { mower, sower, utility } })
    S.unlocked[crop] = true
    P.crop = crop
    P.bots.utility.forEach((b, i) => Object.assign(b, i < furnace ? { grass: 'any', to: 'furnace' } : { grass: crop, to: 'extractor' }))
    P.energy = RULES.store
    leave(sim)
    let dark = 0
    for (let i = 0; i < 2 * 3600; i++) { sim.step(0.5); sim.step(0.5); dark += P.energy <= 0 }
    assert.equal(dark, 0, crop)
    assert.ok(P.energy > 0.9 * sim.capacity(0), `${crop}: ${P.energy}`)
    assert.ok(utility === furnace || sum(P.el) > 5000, `${crop}: ${sum(P.el)}`)
    assert.ok(sum(P.grass) > 5000 && standing(P) > 0.9 * N)
  }
})

test('a planet that has run out of energy gets going again by itself, as long as there is grass and a bot for the furnace', () => {
  const { sim, P } = colony({ build: { furnace: 1, silo: 1 }, bots: { mower: 1, sower: 1, utility: 1 } })
  leave(sim)
  P.crop = 'wild'
  P.energy = 0
  P.furnace.splice(0)
  Object.assign(P.bots.utility[0], { grass: 'any', to: 'furnace', x: 0, load: null })
  for (const k of KEYS) P.grass[k] = 0
  P.grass.rye = 60
  const at = P.bots.mower[0]
  run(sim, 40)
  assert.ok(P.energy > 0)
  assert.notEqual(P.bots.mower[0], at)
})

test('what a planet makes a second is known, whatever is loaded or left there', () => {
  const { sim, P } = colony({ build: { furnace: 1, silo: 6 } })
  P.grass.fescue = 1e5
  sim.enqueue('furnace', 'fescue', 5e4, P)
  run(sim, 300)
  near(P.made.energy, RULES.furnace * SPECIES.fescue.fuel, 0.3)
  sim.move(true, 'energy'); sim.move(true, 'grass')
  sim.step(0.1)
  near(P.made.energy, RULES.furnace * SPECIES.fescue.fuel, 0.3)
  assert.equal(P.made.grass.fescue ?? 0, 0)
})

// ---- seedbanks -------------------------------------------------------------------------------------------------------------

test('a seedbank gives a second seed more often for all grass mown on its planet, and more so with each upgrade', () => {
  const second = (build, levels = 0) => { // the share of cells that gave one, over a few fields
    const { sim, S, P } = colony({ build })
    for (let i = 0; i < levels; i++) more(sim, 'seedluck')
    const had = sum(S.seeds)
    for (let i = 0; i < 8; i++) { P.g.fill(1); mowAll(sim) }
    return (sum(S.seeds) - had) / (8 * N) - 1
  }
  near(second({}), RULES.seedChance, 0.02)
  near(second({ seedbank: 1 }), RULES.seedChance * (1 + RULES.bank), 0.02)
  near(second({ seedbank: 1 }, 2), RULES.seedChance * (1 + RULES.bank + 2 * RULES.bankUp), 0.02)
  const { sim } = colony({ build: { seedbank: 1 } })
  while (sim.S.research.seedluck < RESEARCH.seedluck.max) more(sim, 'seedluck')
  assert.ok(sim.seedChance(sim.S.planets[0]) <= 1)
})

test('sowing bots take the seed of their planet first, then yours while you are there, and any grass rather than leave ground bare', () => {
  const { sim, S, P } = colony({ bots: { sower: 1 } }), sown = (k) => P.g.reduce((n, g, i) => n + (g >= 0 && KEYS[P.sp[i]] === k), 0)
  const start = () => { P.g.fill(-1); P.energy = 1000; for (const k of KEYS) P.seeds[k] = S.seeds[k] = 0 }
  P.crop = 'rye'
  start(); P.seeds.rye = 40; S.seeds.rye = 60; run(sim, 20)
  assert.deepEqual([P.seeds.rye, S.seeds.rye, sown('rye')], [0, 0, 100])
  leave(sim)
  start(); P.seeds.rye = 40; S.seeds.rye = 60; P.seeds.wild = 30; P.seeds.clover = 1e3; run(sim, 20)
  assert.deepEqual([P.seeds.rye, S.seeds.rye, P.seeds.wild, sown('rye')], [0, 60, 0, 40])
  assert.ok(sown('clover') > 50)
})
