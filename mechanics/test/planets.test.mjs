import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { KEYS, SPECIES, PLANETS, RESEARCH, BUILD, BASE, RULES, GRID } from '../src/data.js'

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
const leave = (sim, to = 1) => { rich(sim); assert.ok(sim.travel(to)); sim.S.travel.left = 0; sim.step(0.1) } // (without the wait)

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

test('a planet has room for so much of each thing, for twice as much with each upgrade of its store or its seedbank, and for any amount with the last', () => {
  for (const [id, up, kinds, heap, room] of [['store', 'storeroom', ['grass', 'el', 'fertilizer'], RULES.heap, RULES.room], ['seedbank', 'seedroom', ['seeds'], RULES.seedheap, RULES.seedroom]]) {
    const { sim } = colony(), is = (n) => { for (const kind of kinds) assert.equal(sim.limit(0, kind), n, `${id} ${sim.S.research[up]}, ${kind}`) }
    is(heap)
    learn(sim, BASE[id].needs, up)
    is(heap) // (not before it is built)
    assert.ok(sim.settle(id))
    for (let n = 1; n < RESEARCH[up].max; n++) { is(room * 2 ** n); more(sim, up) }
    is(Infinity)
    assert.equal(sim.limit(0, 'drops'), Infinity)
  }
})

test('mowing bots leave a grass standing when neither the store nor the seedbank has room for it, and wait in their pods until there is some', () => {
  const { sim, P } = colony({ build: { silo: 2 }, bots: { mower: 2 } }), [rye, clover] = ['rye', 'clover'].map((k) => KEYS.indexOf(k)), { heap, seedheap } = RULES
  const left = (k) => P.sp.reduce((n, s, i) => n + (s === k && P.g[i] >= 0), 0), out = () => P.bots.mower.filter((b) => !b.home).length
  leave(sim)
  P.energy = sim.capacity(0)
  P.sp.fill(rye).fill(clover, 0, N / 4); P.g.fill(1)
  Object.assign(P.grass, { rye: heap }); Object.assign(P.seeds, { rye: seedheap })
  run(sim, 240)
  assert.deepEqual([left(rye), left(clover), P.grass.rye, P.grass.clover, out()], [(3 * N) / 4, 0, heap, (N / 4) * RULES.yield, 0])
  P.grass.rye = 0.95 * heap // (they do not come out for next to nothing)
  run(sim, 20)
  assert.equal(out(), 0)
  P.grass.rye = 0.8 * heap
  const stood = left(rye)
  run(sim, 5)
  assert.equal(out(), 2)
  run(sim, 120)
  assert.ok(P.grass.rye <= heap && P.grass.rye > heap - RULES.yield && !out(), `${P.grass.rye}`) // (as much as fits)
  near((stood - left(rye)) * RULES.yield, P.grass.rye - 0.8 * heap, 1e-6) // (and nothing of it is lost)
  // with room for seed they do go on, also when the store is full
  const was = left(rye)
  P.seeds.rye = 0.6 * seedheap
  run(sim, 20)
  assert.equal(out(), 0)
  P.seeds.rye = 0
  run(sim, 120)
  assert.ok(P.seeds.rye >= seedheap && P.seeds.rye < seedheap + 5 && !out(), `${P.seeds.rye}`)
  near(was - left(rye), seedheap / (1 + RULES.seedChance), 40)
})

test('with all full the whole field stands ripe and all bots are in their pods, and once something is taken they are all at it again', () => {
  const { sim, P } = colony({ build: { silo: 2 }, bots: { mower: 3, sower: 2 } }), field = [...P.bots.mower, ...P.bots.sower]
  leave(sim)
  P.crop = 'rye'; P.sp.fill(KEYS.indexOf('rye')); P.g.fill(1)
  const wait = () => { let t = 0; for (; !(field.every((b) => b.pod === 1 && !b.low) && P.g.every((g) => g >= RULES.ripe)); t += 1) { P.energy = sim.capacity(0); run(sim, 1); assert.ok(t < 1800) } }
  wait()
  assert.ok(P.grass.rye > RULES.heap - RULES.yield && P.seeds.rye > RULES.seedheap / 2)
  P.grass.rye = 0
  run(sim, 10)
  assert.ok(P.grass.rye > 200 && field.every((b) => !b.home))
  wait()
})

test('machines wait while there is no room for what they make, and you leave no more on a planet than fits', () => {
  const { sim, S, P } = colony({ build: { extractor: 1, composter: 1, silo: 2 } })
  leave(sim)
  Object.assign(P.el, { Si: RULES.heap - 5, C: RULES.heap }); P.fertilizer = RULES.heap - 5; P.g.fill(-1); P.energy = sim.capacity(0); P.grass.rye = 2000
  assert.ok(sim.enqueue('extractor', 'rye', 500, P) && sim.enqueue('composter', 'rye', 500, P))
  run(sim, 120)
  assert.deepEqual([P.el.Si, P.el.C, P.fertilizer], [RULES.heap, RULES.heap, RULES.heap])
  near(P.grass.rye + P.composter[0].n - P.composter[0].done, 2000 - 5 / SPECIES.rye.el.Si - 5 * RULES.compost, 5)
  // what was more than that before stays, also while there is room for something else that an extractor makes
  Object.assign(P.el, { Si: 9 * RULES.heap, C: 0 }); P.energy = sim.capacity(0)
  assert.ok(sim.enqueue('extractor', 'rye', 500, P))
  run(sim, 20)
  assert.ok(P.el.Si === 9 * RULES.heap && P.el.C > 5, `${P.el.Si} ${P.el.C}`)
  leave(sim, 0)
  S.el.Ti = 1e5; S.grass.wild = 1e5
  assert.ok(sim.move(false, 'el', 'Ti') && sim.move(false, 'grass', 'wild') && !sim.move(false, 'el', 'Si'))
  assert.deepEqual([P.el.Ti, S.el.Ti, P.grass.wild], [RULES.heap, 1e5 - RULES.heap, RULES.heap])
  assert.ok(sim.move(true, 'el', 'Si') && P.el.Si === 0)
})

test('the seed that a cut gives back always finds room, so that the field can be sown again, but a second one only while there is some', () => {
  const { sim, P } = colony({ build: { store: 1 }, bots: { mower: 4 } })
  leave(sim)
  Object.assign(P, { energy: 1e6 }); P.sp.fill(0); P.g.fill(1)
  run(sim, 400)
  assert.equal(standing(P), 0)
  near(P.seeds.wild, N + RULES.seedheap * (1 - 1 / (1 + RULES.seedChance)), 30)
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

test('a planet lives off its own energy: its bots charge from that, while you are there from yours too, and slowly by themselves when it has none', () => {
  const { sim, S, P } = colony({ bots: { mower: 2 } }), charge = () => sum(P.bots.mower.map((b) => b.charge))
  for (const b of P.bots.mower) Object.assign(b, { home: true, pod: 1, charge: 0, low: true })
  P.energy = 30
  let had = S.energy
  run(sim, 5)
  near(charge(), 2 * RULES.charger * 5, 0.01)
  near(had - S.energy, 2 * RULES.charger * 5 - 30, 0.01)
  assert.equal(P.energy, 0)
  leave(sim)
  had = [S.energy, charge()]
  run(sim, 20)
  near(charge() - had[1], 2 * RULES.podSun * 20, 0.01)
  P.energy = 300
  had[1] = charge()
  run(sim, 4)
  near(charge() - had[1], 2 * RULES.charger * 4, 0.01)
  near(P.energy, 300 - 2 * RULES.charger * 4, 0.01)
  assert.equal(S.energy, had[0])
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
  leave(sim)
  run(sim, 10)
  near(P.energy, low, 1e-6)
  const { Si } = P.el
  near(Si, 60 * SPECIES.rye.el.Si, 0.01)
  run(sim, 30)
  assert.equal(P.el.Si, Si)
  leave(sim, 0)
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

// ---- machines (crew.test.mjs has the utility bots) --------------------------------------------------------------------------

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
const UPGRADES = {
  store: ['storeroom'], furnace: ['furnace', 'furnaceheat'], silo: ['siloroom', 'siloheat'], extractor: ['extractspeed', 'extractyield', 'extractuse'], composter: ['compostspeed', 'compostyield', 'compostlast', 'compostpower'],
  seedbank: ['seedroom', 'seedluck'], port: ['shipstop', 'portpump'], array: ['solarpower', 'cloudcells'],
}
test('everything on a planet has an upgrade, and so have the utility bots', () => {
  assert.deepEqual(Object.keys(UPGRADES).sort(), Object.keys(BASE).sort())
  for (const id of [...Object.values(UPGRADES).flat(), 'utilityload', 'botspeed', 'botreach', 'botuse']) assert.ok(RESEARCH[id].max > 1 && RESEARCH[id].group === 'Efficiencies', id)
})

test('a composter on a planet makes fertilizer for the sowing bots there', () => {
  const { sim, S, P } = colony({ know: ['botfeed'], build: { composter: 2 }, bots: { sower: 1 } }), had = S.fertilizer
  leave(sim)
  Object.assign(P, { energy: 1000, crop: 'rye', feeding: true })
  P.g.fill(-1); P.seeds.rye = N; P.grass.wild = 1000
  assert.ok(sim.enqueue('composter', 'wild', Infinity, P))
  run(sim, 5)
  near(P.fertilizer + P.fed.reduce((n, f) => n + (f > 0), 0), (2 * RULES.composter * 5) / RULES.compost, 0.2)
  assert.ok(P.fed.some((f) => f > 0))
  assert.equal(S.fertilizer, had)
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

// ---- what each upgrade of the machines does -----------------------------------------------------------------------------------

test('each upgrade of a machine makes it better at one thing, by as much as it says, on your ship as on planets', () => {
  const R = RULES, day = (sim) => { while (sim.clock(0).phase !== 'Day') sim.step(0.1) }
  // what a planet that you have left makes in ten seconds: { energy, used, Si, fertilizer }
  const made = (up, n, set) => {
    const { sim, S, P } = colony({ build: { furnace: 1, silo: 3, extractor: 1, composter: 1, array: 1 }, bots: set.bots }), o = set.ship ? S : P
    for (const need of [RESEARCH[up].needs ?? []].flat()) learn(sim, need) // (which may do something too)
    for (let i = 0; i < n; i++) more(sim, up)
    leave(sim)
    for (const x of [S, P]) { for (const m of ['furnace', 'extractor', 'composter']) x[m] = []; Object.assign(x, { energy: 5000, fertilizer: 0 }); x.el.Si = 0; x.grass.rye = 1e4 }
    if (set.day) { day(sim); Object.assign(P, { weather: PLANETS[0].weather.findIndex((w) => w[0] === set.day), spell: 1e6 }) } else P.built.array = 0
    if (set.m) assert.ok(sim.enqueue(set.m, 'rye', Infinity, o))
    const has = () => (set.kind === 'charge' ? sum(P.bots.mower.map((b) => b.charge)) : o[set.kind] ?? o.el[set.kind]), had = has()
    S.tune.life = 0
    run(sim, 10)
    return has() - had
  }
  const sets = [
    ['furnace', { m: 'furnace', kind: 'energy' }, (n) => 1 + R.furnaceUp * n], ['furnaceheat', { m: 'furnace', kind: 'energy' }, (n) => 1 + R.heatUp * n],
    ['siloheat', { m: 'furnace', kind: 'energy' }, (n) => 1 + 3 * R.recover * n, 1], // (your ship has no silos)
    ['extractspeed', { m: 'extractor', kind: 'Si' }, (n) => 1 + R.extractorUp * n], ['extractyield', { m: 'extractor', kind: 'Si' }, (n) => 1 + R.fineUp * n], ['extractuse', { m: 'extractor', kind: 'energy' }, (n) => 1 - R.extractorSave * n],
    ['compostspeed', { m: 'composter', kind: 'fertilizer' }, (n) => 1 + R.composterUp * n], ['compostyield', { m: 'composter', kind: 'fertilizer' }, (n) => R.compost / (R.compost - R.compostUp * n)],
    ['botuse', { bots: { mower: 2 }, kind: 'charge' }, (n) => 1 - R.botSave * n, 1],
    ['solarpower', { day: 'Clear', kind: 'energy' }, (n) => 1 + R.solarUp * n, 1], ['cloudcells', { day: 'Downpour', kind: 'energy' }, (n) => (0.25 + 0.75 * R.cloudUp * n) / 0.25, 1], ['cloudcells', { day: 'Clear', kind: 'energy' }, () => 1, 1],
  ]
  for (const [up, set, by, only] of sets) for (const ship of only ? [false] : [false, true]) {
    const plain = made(up, 0, { ...set, ship })
    assert.ok(Math.abs(plain) > 5, `${up}: ${plain}`)
    for (const n of [1, RESEARCH[up].max]) near(made(up, n, { ...set, ship }) / plain, by(n), 0.01, `${up} ${n}${ship ? ' on your ship' : ''}`)
  }
})

test('with wider blades a mowing or a sowing bot does more in the same time', () => {
  const does = (kind, n) => {
    const { sim, S, P } = colony({ build: { store: 1 }, bots: { [kind]: 1 } })
    for (let i = 0; i < n; i++) more(sim, 'botreach')
    leave(sim)
    P.energy = 1e6; P.seeds.wild = N; P.g.fill(kind === 'mower' ? 1 : -1); P.sp.fill(0)
    const had = standing(P)
    run(sim, 60)
    return Math.abs(standing(P) - had)
  }
  for (const kind of ['mower', 'sower']) { const [plain, some, all] = [0, 1, RESEARCH.botreach.max].map((n) => does(kind, n)); assert.ok(plain > 500 && some > 1.05 * plain && all > 1.2 * plain, `${kind}: ${[plain, some, all]}`) }
})

test('without a crop sowing bots sow what grew there, and what they need for that is not taken along with everything else', () => {
  const { sim, S, P } = colony({ bots: { sower: 2 } }), kinds = [...P.sp]
  for (const k of KEYS) S.unlocked[k] = false
  P.g.fill(-1); P.energy = 1e5; P.crop = null
  for (const k of KEYS) P.seeds[k] = kinds.filter((n) => KEYS[n] === k).length + 10
  assert.ok(kinds.some(Boolean) && !sim.move(true, 'seeds'))
  leave(sim)
  run(sim, 400)
  assert.equal(standing(P), N)
  const same = [...P.sp].filter((n, i) => n === kinds[i]).length
  assert.ok(same > 0.98 * N, `${same}`) // (now and then one of the planet's own comes up from the Wild)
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
  assert.deepEqual([P.seeds.rye, S.seeds.rye, sown('rye')], [0, 60, 40]) // (yours only of the grasses that you have unlocked: the others you need for that)
  S.unlocked.rye = true
  start(); P.seeds.rye = 40; S.seeds.rye = 60; run(sim, 20)
  assert.deepEqual([P.seeds.rye, S.seeds.rye, sown('rye')], [0, 0, 100])
  leave(sim)
  start(); P.seeds.rye = 40; S.seeds.rye = 60; P.seeds.wild = 30; P.seeds.clover = 1e3; run(sim, 20)
  assert.deepEqual([P.seeds.rye, S.seeds.rye, P.seeds.wild, sown('rye')], [0, 60, 0, 40])
  assert.ok(sown('clover') > 50)
})
