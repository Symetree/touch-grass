import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { KEYS, SPECIES, PLANETS, ELEMENTS, RULES } from '../src/data.js'
import { SHIP, WANTS, empty, free, capacity } from '../src/routes.js'
import { hand } from '../src/crew.js'
import { run, until, HOLD, FUEL, away, rovers, HOME, there, noFields } from './away.mjs'

// ---- by themselves ---------------------------------------------------------------------------------------------------------

// the same, but finding their own trips, fetching `want` first; stock: the grass on each planet. No planet has energy to spare, and none is short of it
const auto = (ships, want, stock, at = 2, { change = () => {}, ...more } = {}) => {
  const all = away(ships, at, more), { sim, S } = all
  for (const P of S.planets) if (P) P.energy = 0.4 * capacity(S, P)
  stock.forEach((grass, p) => Object.assign(S.planets[p].grass, grass))
  change(S)
  sim.want(want)
  sim.steer(true)
  return all
}
const from = (sim) => PLANETS.map((_, p) => sim.flights().filter((f) => f.job?.from === p).length)
const lots = 20 * HOLD

test('left to themselves, conveyor ships go where most waits for them, and nowhere for next to nothing', () => {
  assert.equal(createSim().S.auto, true)
  const little = Math.ceil((RULES.shipWorth * 4 * FUEL) / SPECIES.sunwheat.fuel), { sim, S, P } = auto(3, 'any', [{ sunwheat: little }, { rye: 2 * HOLD }], 2, { ports: 3 }), had = { ...S.grass }
  assert.deepEqual(from(sim).slice(0, 3), [1, 2, 0]) // (two take what there is on one, and one what little there is on the other)
  until(sim, () => S.grass.sunwheat - had.sunwheat === little && S.grass.rye - had.rye === 2 * HOLD)
  run(sim, 20)
  P.grass.sunwheat = little - 1
  run(sim, 300)
  assert.equal(P.grass.sunwheat, little - 1)
  assert.ok(sim.flights().every((f) => !f.up && !f.hold && !f.job))
  P.grass.sunwheat += 1
  until(sim, () => S.grass.sunwheat - had.sunwheat === 2 * little)
})

test('they leave what is on the planet that you are on: there you choose what to load', () => {
  const { sim, S } = auto(1, 'grass', [{ rye: lots }, { rye: lots }], 1)
  run(sim, 300)
  assert.equal(S.planets[1].grass.rye, lots)
  assert.ok(S.planets[0].grass.rye < lots)
})

test('they only go where utility bots see to ships: one on auto, or one that you have set to that', () => {
  const goes = (bots, others) => { const { sim } = auto(1, 'grass', [{ rye: lots }, { clover: lots }], 2, { change: ({ planets: [P, Q] }) => { P.bots.utility = bots; Q.bots.utility = others } }); return from(sim).slice(0, 2) }
  const some = [hand(false, 'ships')], none = [hand(false, 'furnace')]
  assert.deepEqual([goes(some, some), goes(some, none), goes([hand(true)], []), goes(none, [])], [[0, 1], [1, 0], [1, 0], [0, 0]])
})

test('of planets with as much on them, a ship that has unloaded goes to the nearest one, unless what you want is on another', () => {
  const next = (want, stock) => { const { sim, S } = auto(1, want, stock, 3); until(sim, there(S, 0, SHIP)); until(sim, () => S.ships[0].up); return from(sim).slice(0, 4) }
  assert.deepEqual(next('grass', [{ rye: lots }, { rye: lots }, { rye: lots }]), [0, 0, 1, 0])
  assert.deepEqual(next('rye', [{ rye: lots }, {}, { clover: lots }]), [1, 0, 0, 0])
})

test('left to themselves they leave a full hold where it is if there is less energy in it than the flight takes, unless you want it', () => {
  const sent = (want, at, biofuel = 0) => { const { sim, S, P } = auto(1, want, [], at); S.research.biofuel = biofuel; P.grass.wild = HOLD; run(sim, 2); return !!sim.flights()[0].job }
  const far = 1 + Math.ceil(HOLD / (2 * FUEL))
  assert.deepEqual([sent('any', far), sent('grass', far), sent('energy', far), sent('wild', far)], [false, true, false, true])
  assert.equal(sent('any', far, 1), true) // (there is more in it by then)
})

test('what you want most is fetched first, by as many ships as it takes, and the rest bring what else there is', () => {
  for (const [want, stock, first] of [
    ['clover', [{ rye: lots }, { clover: 2 * HOLD, sunwheat: 30 }], [2, 2, 0]],
    ['rye', [{ rye: lots }, { clover: 2 * HOLD, sunwheat: 30 }], [4, 0, 0]],
    ['Nc', [{ rye: lots }, { duskbloom: HOLD }], [3, 1, 0]], // (other grasses have ten times as much of it, but none is there)
    ['Si', [{ rye: lots }, { clover: lots }], [4, 0, 0]],
    ['Fe', [{ rye: lots }, { clover: lots }], [0, 4, 0]],
    ['energy', [{ wild: lots }, { sunwheat: 3 * HOLD }], [1, 3, 0]],
  ]) assert.deepEqual(from(auto(4, want, stock, 2, { ports: 4 }).sim).slice(0, 3), first, want)
  // elements, fertilizer and energy as well, each as such or as part of what is worth most
  for (const [want, first] of [['any', 1], ['el', 1], ['Ti', 1], ['fertilizer', 0], ['rye', 0]]) {
    const { sim, S } = auto(1, want, [{ rye: 2 * HOLD }, {}])
    S.planets[0].fertilizer = HOLD; S.planets[1].el.Ti = HOLD
    sim.want(want)
    assert.equal(sim.flights()[0].job.from, first, want)
  }
  assert.ok(WANTS.every((want) => ['any', 'grass', 'energy', 'el', 'fertilizer'].includes(want) || SPECIES[want] || ELEMENTS[want]))
})

test('a grass with more of the element you want does not hold back the others once there is next to nothing of it', () => {
  const { sim, S } = auto(1, 'Nc', [{ duskbloom: 2000, halflight: 3 }, { sunwheat: HOLD }]), had = S.grass.halflight
  S.planets[0].made.grass.halflight = 1e-4 // (what is left of its bots' pace a while after the last of it)
  sim.want('Nc')
  assert.deepEqual(from(sim).slice(0, 2), [1, 0])
  until(sim, () => S.grass.halflight > had + 2.9) // (it comes along all the same)
})

test('a hold takes what you want most first, fills up with the best of the rest, and finds and spare seed come along', () => {
  const load = (want, grass) => { const { sim, S, P } = auto(1, want, [grass]); P.drops.root = 2; P.seeds.rye = 50; until(sim, () => S.ships[0].up); return S.ships[0].hold }
  const some = { rye: 1500, clover: 1000, wild: 5000, dawnbrome: 200 }
  assert.deepEqual(load('clover', some).grass, { clover: 1000, dawnbrome: 200, rye: 1500, wild: HOLD - 2700 })
  assert.deepEqual(load('Si', some).grass, { rye: 1500, dawnbrome: 200, clover: 1000, wild: HOLD - 2700 })
  const { grass, drops, seeds } = load('energy', { fescue: 5000, clover: 1000, wild: 5000, dawnbrome: 200 })
  assert.deepEqual([grass, drops, seeds], [{ dawnbrome: 200, clover: 1000, fescue: HOLD - 1200 }, { root: 2 }, { rye: 50 }])
})

test('wanting something else sends the empty ships at once, and the others once they have brought their load', () => {
  const { sim, S } = auto(2, 'rye', [{ rye: lots }, {}, { clover: lots }], 3, { ports: 2 }), had = { ...S.grass }
  until(sim, () => S.ships.every((s) => s.up))
  sim.want('clover')
  assert.ok(S.ships.every((s) => s.hold.grass.rye === HOLD && s.hold.to === SHIP))
  until(sim, () => S.grass.rye === had.rye + 2 * HOLD)
  run(sim, 2)
  assert.deepEqual(from(sim).slice(0, 4), [0, 0, 2, 0])
  sim.steer(false) // and now they are yours: each goes on with the trip it is on
  assert.deepEqual(S.ships.map((s) => s.plan), Array(2).fill({ from: 2, to: SHIP, what: 'any', mode: 'repeat' }))
  until(sim, () => S.grass.clover >= had.clover + 4 * HOLD)
})

test('one of them can find its own trips while the others make yours', () => {
  const { sim, S, P } = away(2, 2, { ports: 2 }), had = { ...S.grass }
  P.grass.rye = S.planets[1].grass.clover = lots
  sim.order(0, { ...HOME, what: 'rye' })
  sim.want('clover')
  sim.steer(true, 1)
  assert.deepEqual([S.auto, S.ships[0].auto, S.ships[1].auto], [false, false, true])
  until(sim, () => S.grass.rye >= had.rye + HOLD && S.grass.clover >= had.clover + HOLD)
  S.research.conveyor = 1
  assert.ok(sim.build('ship'))
  assert.equal(S.ships[2].auto, false) // (as the others were when you last set all of them)
})

for (const [what, ships, want, farms] of [
  ['three haulers bring about as much grass', 3, 'grass', [{ rye: 12 }, { clover: 9, fescue: 5 }, { bamboo: 14 }]],
  ['four haulers bring about as much of an element', 4, 'Ti', [{ rye: 30 }, { moonfescue: 14, sunwheat: 10 }, { stormgrass: 6, snowbend: 12 }]],
  ['three haulers bring about as much energy', 3, 'energy', [{ rye: 30 }, { stormgrass: 6 }, { barley: 10 }]],
  ['ships of three kinds bring about as much', ['sailer', 'blitz', 'tanker'], 'grass', [{ rye: 15 }, { clover: 9, fescue: 5 }, { bamboo: 25 }]],
]) test(`routed by themselves ${what} as the best fixed routes do`, () => {
  const count = (k, want) => (want === 'grass' ? 1 : want === 'energy' ? SPECIES[k].fuel : ELEMENTS[want] ? SPECIES[k].el[want] ?? 0 : +(want === k))
  // what of it arrives a second, with farms on three planets that each make some grass, and ships sent there in turn or left to themselves
  const bring = (sent) => {
    const { sim, S } = auto(ships, want, [], 3, { ports: 4, bots: 6 })
    noFields(S)
    if (sent) { sim.steer(false); sent.forEach((p, i) => sim.order(i, { from: p, to: SHIP, what: ELEMENTS[want] || want === 'energy' ? 'any' : want, mode: 'repeat' })) }
    const go = (t) => { for (let i = 0; i < t; i++) { farms.forEach((farm, p) => { const P = S.planets[p]; P.energy = 0.4 * capacity(S, P); for (const k in farm) { P.made.grass[k] = farm[k]; P.grass[k] += farm[k] } }); sim.step(1) } }
    go(1200)
    const had = { ...S.grass }, time = 3600
    go(time)
    return KEYS.reduce((v, k) => v + ((S.grass[k] - had[k]) / time) * count(k, want), 0)
  }
  const n = Array.isArray(ships) ? ships.length : ships, got = bring()
  let best = 0
  for (let i = 0; i < 3 ** n; i++) {
    const sent = Array.from({ length: n }, (_, j) => Math.floor(i / 3 ** j) % 3)
    if (Array.isArray(ships) || sent.every((p, j) => !j || p >= sent[j - 1])) best = Math.max(best, bring(sent)) // (of ships alike it does not matter which goes where)
  }
  assert.ok(got > 0.85 * best, `${got.toFixed(1)} of ${best.toFixed(1)}`)
})

// ---- planets in need -------------------------------------------------------------------------------------------------------

// ships by themselves, with a planet that has bots and hardly any energy, one with plenty, and you on a third
const need = (ships, more = {}) => {
  const all = auto(ships, 'any', [{}, {}], 2, { ports: 2, ...more }), { sim, S, P } = all, Q = S.planets[1]
  P.energy = 200
  Q.energy = 0.9 * capacity(S, Q)
  return { ...all, Q }
}
const trips = (sim) => sim.flights().map((f) => (f.job ? [f.job.from, f.job.to] : null))

test('a planet that runs low on energy is brought some from another that has it to spare, before anything is brought to you', () => {
  const { sim, S, P, Q } = need(1), had = [Q.energy, S.energy]
  Q.grass.halflight = lots // (there is nothing you could want more)
  run(sim, 1.1)
  assert.deepEqual(trips(sim), [[1, 0]])
  until(sim, () => P.energy > 1800)
  assert.ok(Q.energy < had[0] - 1500 && Q.energy > RULES.spare * capacity(S, Q) - 2 * FUEL)
  assert.deepEqual([S.energy, S.grass.halflight], [had[1], 0])
  until(sim, () => S.grass.halflight > 0) // and then it is your turn again
})

test('where no planet can spare any it comes from your ship, just enough to get it going, and never what you need yourself', () => {
  const short = (energy) => { const all = need(1); all.Q.energy = 0.4 * capacity(all.S, all.Q); all.S.energy = energy; run(all.sim, 1.1); return all }
  const { sim, S, P } = short(1e5)
  assert.deepEqual(trips(sim), [[SHIP, 0]])
  until(sim, () => P.energy > RULES.low * capacity(S, P))
  run(sim, 60)
  assert.ok(P.energy < (RULES.spare + 0.1) * capacity(S, P), `${P.energy}`)
  const poor = short(RULES.keep.energy + 100)
  run(poor.sim, 100)
  assert.ok(poor.S.energy >= RULES.keep.energy && !poor.S.ships[0].job)
})

test('no planet is brought any that has enough, or no docking port, or nobody to unload it', () => {
  for (const change of [(P, S) => { P.energy = 0.5 * capacity(S, P) }, (P, S) => { P.built.port = 0; S.ships.forEach((s) => Object.assign(s, { dock: SHIP, x: 2 })) }, (P) => { P.bots.utility = [] }]) {
    const { sim, S, P } = need(2)
    change(P, S)
    for (let i = 0; i < 300; i++) { run(sim, 1); assert.ok(S.ships.every((s) => (s.hold ?? s.job)?.to !== 0)) }
  }
})

test('the fastest ship that is free flies to where there is need, and bridges the time until a bigger one is there', () => {
  const { sim, S, P } = need(['tanker', 'ship', 'blitz'], { silos: 3, ports: 3 })
  run(sim, 1.1)
  assert.deepEqual(trips(sim)[2], [1, 0])
  const first = until(sim, () => P.energy > 1000), slow = need(['tanker'], { silos: 3 })
  assert.ok(first < 120 && first < until(slow.sim, () => slow.P.energy > 1000) / 4, `${first} s`)
})

test('fertilizer goes from planets that have plenty to those whose bots spread it, and to you where there is more than any of them needs', () => {
  const plenty = () => { const all = auto(2, 'any', [], 3, { ports: 2 }), { S, P } = all; S.research.botfeed = 1; S.planets[1].fertilizer = 3 * HOLD; Object.assign(P, { crop: 'rye', feeding: true }); P.bots.sower = rovers(1); P.g.fill(1); return { ...all, Q: S.planets[1] } }
  const { sim, S, P, Q } = plenty(), had = S.fertilizer
  run(sim, 1.1)
  assert.deepEqual(trips(sim), [[1, 0], [1, SHIP]])
  until(sim, () => P.fertilizer >= 2 * RULES.reserve.fertilizer)
  until(sim, () => S.fertilizer >= had + HOLD)
  assert.ok(P.fertilizer <= 2 * RULES.reserve.fertilizer + 1)
  // none is taken from a planet that spreads its own, but for what it does not need, and none of that is brought to one that spreads none
  const own = plenty()
  Object.assign(own.Q, { crop: 'rye', feeding: true, fertilizer: RULES.reserve.fertilizer }); own.Q.bots.sower = rovers(1); own.Q.g.fill(1)
  own.P.feeding = false
  run(own.sim, 200)
  assert.deepEqual([own.Q.fertilizer, own.P.fertilizer], [RULES.reserve.fertilizer, 0])
})

test('planets are brought carbon for their furnaces and seed for their sowing bots too, where they use them', () => {
  const { sim, S, P } = auto(1, 'any', [], 1)
  Object.assign(S.research, { biofuel: 1, botfeed: 1 })
  Object.assign(S, { fertilizer: 5000 }); S.seeds.rye = 5000; S.el.C = 1000
  run(sim, 100)
  assert.ok(!S.ships[0].job) // (nothing there uses any of it)
  Object.assign(P, { crop: 'rye', feeding: true }); P.bots.sower = rovers(1); P.built.furnace = 1; P.built.seedbank = 1; P.g.fill(1)
  until(sim, () => P.el.C >= RULES.reserve.el && P.fertilizer >= RULES.reserve.fertilizer && P.seeds.rye >= RULES.reserve.seeds)
  assert.ok(S.fertilizer >= RULES.keep.fertilizer && S.el.C >= RULES.keep.el)
})

test('ships that wait for you to unload them do not take up every port, so that planets are still served', () => {
  const { sim, S, P } = auto(5, 'grass', [{ rye: lots }, { rye: lots }], 2, { ports: 3 })
  S.bots.utility = []
  run(sim, 1500)
  assert.ok(S.ships.filter((s) => s.hold?.to === SHIP).length < 5)
  P.energy = 0
  S.planets[1].energy = capacity(S, S.planets[1])
  until(sim, () => P.energy > RULES.low * capacity(S, P), 1500)
})
