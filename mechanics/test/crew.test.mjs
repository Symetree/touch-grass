import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { KEYS, SPECIES, BUILD, RULES, GRID } from '../src/data.js'
import { SHIP, capacity, empty } from '../src/routes.js'
import { hand, MACHINES } from '../src/crew.js'
import { rest } from '../src/pods.js'
import { run, until, sum, near, HOLD, HAUL, DRIVE, LAP, FUEL, PUMP, SUN, away, rovers, HOME, there, flying } from './away.mjs'

// a planet that you have left, with some buildings, utility bots of your choice, and half the energy it can store
const planet = (built, bots, change = () => {}) => {
  const all = away(0, 1, { bots: 0, silos: 6 }), { S, P } = all
  Object.assign(P.built, built)
  P.bots.utility = bots
  P.energy = 0.5 * capacity(S, P)
  change(P, S)
  return all
}
const autos = (n) => Array.from({ length: n }, () => hand(true))
const ALL = { furnace: 1, extractor: 1, composter: 1 }

// ---- their way -----------------------------------------------------------------------------------------------------------------

// the places a bot comes to in a while, one after another
const stops = (sim, b, s) => { const all = [b.at]; for (let i = 0; i < s * 10; i++) { sim.step(0.1); if (b.at !== all.at(-1)) all.push(b.at) } return all }

test('a utility bot fetches each load where that is, and goes on from one to the next without going back to its pod', () => {
  const { sim, P } = planet(ALL, autos(1), (P) => { P.grass.rye = 1e6 }), [b] = P.bots.utility
  assert.equal(b.at, 'pod')
  const all = stops(sim, b, 120)
  assert.ok(all.length > 40 && all.filter((at) => at === 'pod').length === 1, `${all}`)
  all.slice(1).forEach((at, i) => assert.equal(at === 'store', i % 2 === 0, `${all}`)) // (from the store to a machine, and from there to the store again)
})

test('energy it fetches from the fuel silos and seed from the seedbank, and there it brings them too. Without any of those all is in the store', () => {
  const from = (what, built = {}) => {
    const { sim, S, P } = away(1, 1, { bots: 1 }), [s] = S.ships, [b] = P.bots.utility
    Object.assign(P.built, built); Object.assign(P.seeds, { rye: 900 }); Object.assign(P.grass, { rye: 900 })
    if (what === 'fuel') s.fuel = 0; else sim.order(0, { ...HOME, what })
    until(sim, () => b.load); const x = b.x
    until(sim, () => b.x >= 0)
    return [x < 0 && b.at, b.job.task]
  }
  assert.deepEqual([from('energy'), from('seeds', { seedbank: 1 }), from('grass'), from('fuel')], [['silo', 'load'], ['seedbank', 'load'], ['store', 'load'], ['silo', 'fuel']])
  assert.deepEqual([from('energy', { silo: 0 }), from('seeds')], [['store', 'load'], ['store', 'load']])
  const { sim, S, P } = away(1, 1, { bots: 1 })
  S.ships[0].hold = { ...empty(), energy: 9000, from: SHIP, to: 0, what: 'any' }
  const [b] = P.bots.utility
  assert.deepEqual(stops(sim, b, 2 * LAP + 1), ['pod', 0, 'silo', 0, 'silo'])
  until(sim, () => !S.ships[0].hold); S.ships[0].fuel = 0
  until(sim, () => b.job?.task === 'fuel')
  assert.ok(b.at === 'silo' && b.x >= 0) // (this it gets where it is)
})

test('only when there is nothing to do it goes into its pod, and it turns round on its way there as soon as there is', () => {
  const { sim, P } = planet({ furnace: 1 }, autos(1), (P) => { P.grass.rye = HAUL }), [b] = P.bots.utility
  until(sim, () => b.at === 'furnace')
  assert.ok(!b.job)
  run(sim, DRIVE / 4)
  assert.ok(!b.job && b.at !== 'pod') // (halfway)
  P.grass.rye = HAUL
  run(sim, 0.1)
  assert.ok(b.job)
  until(sim, () => b.at === 'furnace' && !b.job)
  run(sim, DRIVE / 2 + 0.1)
  assert.equal(b.at, 'pod')
  run(sim, 30)
  assert.equal(b.at, 'pod')
})

test('it brings fuel to a ship as a load of energy, and what is left of that back', () => {
  const { sim, S, P } = away(1, 1, { bots: 1 }), [s] = S.ships, [b] = P.bots.utility
  s.fuel = 0
  const all = () => P.energy + (b.load?.energy ?? 0) + s.fuel, had = all()
  sim.step(0.1); const most = b.load.energy
  assert.deepEqual([b.job.task, most], ['fuel', FUEL])
  const time = until(sim, () => s.fuel > most / 2)
  assert.ok(b.load.energy < 0.6 * most && b.load.energy > 0.4 * most)
  S.energy = 0
  sim.hand(0, 'fuel') // (you do the rest)
  const rest = until(sim, () => !b.load)
  assert.equal(b.at, 'silo')
  near(all() - had, SUN * (time + rest), SUN * DRIVE) // (its own cells have made that)
  assert.ok(P.rates['Conveyor ships'] < 0 && !P.rates['Energy shipped'], 'it is not counted as brought by a ship')
})

// ---- what you tell them ----------------------------------------------------------------------------------------------------

test('a utility bot carries the grass you choose to the machine you choose, a load at a time, for as long as there is some', () => {
  const { sim, P } = planet(ALL, [{ ...hand(false, 'extractor'), grass: 'fescue' }]), [b] = P.bots.utility
  Object.assign(P.grass, { rye: 500, fescue: 400 })
  run(sim, DRIVE - 0.2) // (from its pod to the store, and on to the machine)
  assert.deepEqual([b.load.grass, P.grass.fescue, P.extractor.length], [{ fescue: HAUL }, 400 - HAUL, 0])
  until(sim, () => P.extractor.length, 0.5)
  assert.equal(P.extractor[0].key, 'fescue')
  run(sim, 200)
  assert.deepEqual([P.grass.rye, P.grass.fescue, P.extractor.length], [500, 0, 0])
  near(P.el.Fe, 400 * SPECIES.fescue.el.Fe, 1e-6)
  b.grass = 'any' // then it takes what there is most of
  P.grass.fescue = 450
  run(sim, 0.2)
  assert.deepEqual(b.load.grass, { rye: HAUL })
})

test('it brings no more than the machine can work through soon, and takes it back if there is no room for it', () => {
  const { sim, S, P } = planet(ALL, [{ ...hand(false, 'furnace'), grass: 'fescue' }]), [b] = P.bots.utility
  const all = () => sum(P.grass) + sum(P.furnace.map((q) => q.n - q.done)) + (b.load ? sum(b.load.grass) : 0)
  P.grass.fescue = 5000
  for (let i = 0; i < 40; i++) { run(sim, 2); assert.ok(sim.busy('furnace', P) < 2 * RULES.ahead + 1.2 * RULES.haulTime + 0.1) }
  assert.ok(P.furnace.length)
  P.energy = capacity(S, P) // (now the furnace waits)
  run(sim, 30)
  assert.ok(P.furnace.length && !b.job)
  P.furnace.splice(0)
  until(sim, () => b.load)
  const had = all()
  KEYS.slice(3, 3 + RULES.queue).forEach((key) => P.furnace.push({ key, n: 1, done: 0 })) // full while it is on its way
  run(sim, 10)
  near(all(), had + RULES.queue, 1e-6)
  assert.equal(b.load, null)
})

test('each upgrade has utility bots carry more, and drive faster', () => {
  const time = (research) => { // what one takes along, and the seconds from one load to the next
    const { sim, P } = planet({ furnace: 3 }, [hand(false, 'furnace')], (P, S) => { Object.assign(S.research, { furnace: 6 }, research); P.grass.wild = 1e5 }), had = P.grass.wild
    run(sim, 0.1)
    const n = had - P.grass.wild
    return [n, until(sim, () => P.grass.wild <= had - 11 * n) / 10]
  }
  const [n, t] = time({}), [more, same] = time({ utilityload: 1 }), [, less] = time({ botspeed: 2 })
  assert.deepEqual([n, more], [HAUL, HAUL * (1 + RULES.haulUp)])
  near(t, DRIVE, 0.2); near(same, t, 0.2); near(less, t / (1 + 2 * RULES.botUp), 0.2)
})

test('one that only sees to conveyor ships leaves the machines alone, and one set to a machine the ships', () => {
  const go = (to) => { const { sim, S, P } = away(1, 1, { bots: 0 }); Object.assign(P.built, ALL); P.bots.utility = [hand(false, to)]; P.grass.rye = HOLD; sim.order(0, HOME); run(sim, 60); return [P.furnace.length > 0, !!sum(S.ships[0].hold.grass)] }
  assert.deepEqual([go('ships'), go('furnace')], [[false, true], [true, false]])
})

// ---- by themselves ---------------------------------------------------------------------------------------------------------

test('a new utility bot finds its own work, unless you have set one of the others there yourself', () => {
  const { sim, S, P } = away(0, 1)
  P.bots.utility = []; S.bots.utility = []; S.research.utilities = 1
  sim.dev(true); sim.travel(0)
  assert.ok(sim.build('utility') && sim.build('crew'))
  assert.deepEqual([P.bots.utility[0].auto, S.bots.utility[0].auto], [true, true])
  P.bots.utility[0].auto = false
  assert.ok(sim.build('utility') && sim.build('crew'))
  assert.deepEqual([P.bots.utility[1].auto, S.bots.utility[1].auto], [false, true])
  for (let i = 2; i < BUILD.crew.max; i++) assert.ok(sim.build('crew'))
  assert.equal(sim.build('crew'), false)
})

test('left to themselves they see to what keeps the place going first: energy, then fertilizer for its field, then conveyor ships', () => {
  const first = (change) => { const { sim, S, P } = away(1, 1, { silos: 6 }); Object.assign(P.built, ALL); P.grass.rye = 9000; S.research.botfeed = 1; Object.assign(P, { crop: 'rye' }); P.bots.sower = rovers(1); P.g.fill(1); P.fertilizer = 5000; sim.order(0, HOME); P.bots.utility = []; sim.step(0.1); P.bots.utility = autos(1); change(P, S); sim.step(0.1); return P.bots.utility[0].job?.to }
  const low = (P, S) => { P.energy = 0.9 * RULES.low * capacity(S, P) }, hungry = (P) => { P.feeding = true; P.fertilizer = 0 }
  assert.equal(first((P, S) => { low(P, S); hungry(P) }), 'furnace')
  assert.equal(first(hungry), 'composter')
  assert.equal(first(() => {}), 'ships')
  assert.equal(first((P) => { P.fertilizer = 0 }), 'ships') // (its bots spread none)
  assert.equal(first((P, S) => { S.ships = [] }), 'furnace')
})

test('after that they keep furnaces, extractors and composters busy alike, but no more of any than there is a use for', () => {
  const busy = (n, change) => {
    const { sim, S, P } = planet({ furnace: 2, extractor: 2, composter: 1 }, autos(n), change), at = MACHINES.map(() => 0)
    for (const k of ['sunwheat', 'wild', 'moonfescue']) P.grass[k] = 1e6
    run(sim, 30)
    for (let i = 0; i < 300; i++) { run(sim, 1); P.energy = Math.min(P.energy, change?.full ? 1e9 : 0.5 * capacity(S, P)); MACHINES.forEach((m, j) => { at[j] += P[m].length > 0 }) }
    return at.map((n) => Math.round(n / 3))
  }
  const all = busy(3)
  assert.ok(all.every((n) => n > 95), `${all}`)
  const [furnace, , composter] = busy(3, Object.assign((P, S) => { P.energy = capacity(S, P); P.fertilizer = RULES.plenty + 1 }, { full: true }))
  assert.ok(furnace < 100 && composter === 0) // (what is made would only wait)
})

test('they burn what has the most energy in it, take elements out of what has most of the one you want, and compost the poorest', () => {
  const { sim, S, P } = planet(ALL, autos(3), (P, S) => { Object.assign(P.grass, { wild: 9000, sunwheat: 5000, moonfescue: 4000, rye: 6000, halflight: 10 }); S.want = 'Ti' })
  run(sim, DRIVE + 1)
  assert.deepEqual(MACHINES.map((m) => P[m][0].key), ['sunwheat', 'moonfescue', 'wild'])
  assert.equal(P.grass.halflight, 10) // (that is not worth the way)
  S.want = 'Si'
  P.extractor.splice(0)
  until(sim, () => P.extractor.length)
  assert.equal(P.extractor[0].key, 'rye')
})

test('while there is work for all they never all stand still together, and hurry when a machine runs low', () => {
  for (const [n, research] of [[1, {}], [3, {}], [10, { botspeed: 6, utilityload: 4, extractspeed: 6 }]]) {
    const { sim, S, P } = planet({ furnace: Math.min(n, 3), extractor: Math.min(n, 3) }, autos(n), (P, S) => { Object.assign(S.research, research); P.grass.wild = 1e7 })
    let still = 0, idle = 0, dry = 0
    for (let i = 0; i < 3000; i++) { sim.step(0.1); P.energy = 0.5 * capacity(S, P); if (i < 600) continue; const rest = P.bots.utility.filter((b) => !b.job).length; idle += rest / n; still += rest === n; dry += !P.extractor.length }
    assert.ok(still < 0.05 * 2400 && idle < 0.25 * 2400 && !dry, `${n}: ${still} ${idle} ${dry}`)
  }
  const { sim, P } = planet({ extractor: 1 }, [hand(false, 'extractor')], (P) => { P.grass.wild = 1e5 }), [b] = P.bots.utility
  sim.step(0.1)
  assert.equal(b.job.easy, false)
  until(sim, () => b.job?.easy)
  assert.ok(sim.busy('extractor', P) >= RULES.ahead - 0.2)
})

test('you can have them favour one kind of machine, or save the grass for conveyor ships', () => {
  const made = (favour) => {
    const { sim, S, P } = planet(ALL, autos(1), (P) => { P.favour = favour; P.grass.wild = 1e6 }), at = MACHINES.map(() => 0)
    S.research.furnace = S.research.extractspeed = 6 // (one bot cannot keep them all busy)
    S.research.botspeed = 0
    for (let i = 0; i < 300; i++) { run(sim, 1); P.energy = 0.5 * capacity(S, P); P.fertilizer = 0; MACHINES.forEach((m, j) => { at[j] += P[m].length > 0 }) }
    return at.map((n) => n / 300)
  }
  const plain = made(null)
  MACHINES.forEach((m, i) => { const some = made(m); assert.ok(some[i] > 0.95 && some[i] >= plain[i], `${m}: ${some}, not ${plain}`) })
  assert.deepEqual(made('save'), [0, 0, 0])
  const { sim, P } = planet(ALL, autos(1), (P) => { P.favour = 'save'; P.grass.wild = 1e5; P.energy = 0 })
  run(sim, 30)
  assert.ok(P.energy > 0) // (never so that it stands still)
})

test('they split themselves up at least as well as you could by hand', () => {
  const VALUE = { energy: 1, el: RULES.worth.el, fertilizer: RULES.worth.fertilizer }, farm = { fescue: 20, rye: 20 }, use = 20
  const made = (bots) => { // what they make in a while, by its worth, where bots use some energy and some fertilizer
    const { sim, P } = planet(ALL, bots), T = 900
    let value = 0
    for (let t = 0; t < T; t += 0.2) {
      const el = sum(P.el), fertilizer = P.fertilizer
      for (const k in farm) P.grass[k] += farm[k] / 5
      sim.step(0.2)
      const burnt = Math.min(P.energy, use / 5)
      P.energy -= burnt
      value += burnt * VALUE.energy + (sum(P.el) - el) * VALUE.el + (P.fertilizer < RULES.plenty ? P.fertilizer - fertilizer : 0) * VALUE.fertilizer
    }
    return value / T
  }
  for (const n of [1, 2, 3]) {
    const splits = (n) => (n ? splits(n - 1).flatMap((s) => MACHINES.map((m) => [...s, m])).filter((s) => s.every((m, i) => !i || m >= s[i - 1])) : [[]])
    const best = Math.max(...splits(n).map((s) => made(s.map((m) => hand(false, m))))), auto = made(autos(n))
    assert.ok(auto > 0.97 * best, `${n}: ${auto} of ${best}`)
  }
})

test('a planet with bots of each kind and a furnace goes on for hours without you, and has energy left over', () => {
  for (const [furnace, mower, sower, utility] of [[1, 1, 1, 1], [2, 2, 2, 3]]) for (const crop of ['fescue', 'clover']) {
    const { sim, S, P } = planet({ furnace, extractor: 1, silo: 1 }, autos(utility))
    S.tune.bots = 1
    Object.assign(P.bots, { mower: rovers(mower), sower: rovers(sower) })
    Object.assign(P, { crop, energy: RULES.store }); P.g.fill(1); P.seeds.wild = 100
    let dark = 0
    for (let i = 0; i < 2 * 3600; i++) { sim.step(0.5); sim.step(0.5); dark += P.energy <= 0 }
    assert.equal(dark, 0, crop)
    assert.ok(P.energy > 0.9 * RULES.spare * capacity(S, P), `${crop}: ${P.energy}`) // (what they need no more of goes to the extractor)
    assert.ok(sum(P.el) > 5000 && P.g.reduce((n, g) => n + (g >= 0), 0) > 0.5 * GRID.w * GRID.h, `${crop}: ${sum(P.el)}`)
  }
})

test('a planet that has run out of energy gets going again by itself, as long as there is grass and a bot for the furnace', () => {
  for (const b of [hand(true), hand(false, 'furnace')]) {
    const { sim, S, P } = planet({ furnace: 1, silo: 1 }, [b], (P) => { P.bots.mower = rovers(1); P.g.fill(1); P.energy = 0; P.grass.rye = 600 })
    S.tune.bots = 1
    run(sim, 40)
    assert.ok(P.energy > 0 && P.g.filter((g) => g < 0).length > 20, b.auto)
  }
})

// ---- their batteries -------------------------------------------------------------------------------------------------------

test('a pod charges a battery from the energy there is, and half of it by itself where there is none', () => {
  const b = { charge: 100, low: true }, asked = []
  rest(b, 1, (n) => { asked.push(n); return 1 })
  assert.deepEqual([b, asked], [{ charge: 100 + RULES.charger, low: true }, [RULES.charger]])
  rest(b, 60, () => 1)
  assert.deepEqual(b, { charge: RULES.battery, low: false })
  rest(b, 60, () => assert.fail()) // (a full one takes nothing)
  const none = { charge: 100, low: true }
  rest(none, 10, () => 0)
  assert.deepEqual(none, { charge: 100 + 10 * RULES.podSun, low: true })
  rest(none, RULES.battery / 2 / RULES.podSun, () => 0)
  assert.ok(!none.low && none.charge < 0.7 * RULES.battery)
})

test('a utility bot uses its battery up while it is out, goes to its pod with the last of it, and comes back once that is full', () => {
  const { sim, S, P } = planet({ furnace: 1, extractor: 1 }, autos(1), (P, S) => { P.grass.rye = 1e6; S.tune.bots = 1 }), [b] = P.bots.utility
  run(sim, 10)
  near(RULES.battery - b.charge, 10 * RULES.botUse, 1e-6)
  const out = until(sim, () => b.low, 600)
  assert.ok(b.at !== 'pod' && out > 180, `${out} s`)
  until(sim, () => b.at === 'pod', DRIVE)
  assert.ok(b.charge > 0.1 * RULES.battery)
  P.furnace = []; P.extractor = []; P.grass.rye = 0 // (now nothing else makes or takes any energy there)
  const had = P.energy + b.charge, time = until(sim, () => !b.low, 60)
  near(P.energy + b.charge, had, 1e-6); near(b.charge, RULES.battery, 1e-6)
  assert.ok(time > 10 && time < 30, `${time} s`)
  P.grass.rye = 1e6
  until(sim, () => b.at === 'furnace', DRIVE + 0.2)
})

test('several of them do not all go to charge at once, and with thriftier bots they go less often', () => {
  const go = (level) => {
    const { sim, S, P } = planet({ furnace: 3, extractor: 3 }, autos(6), (P, S) => { P.grass.rye = 1e7; S.tune.bots = 1; S.research.botuse = level })
    let most = 0, low = 0
    for (let i = 0; i < 12000; i++) { sim.step(0.1); P.energy = 0.5 * capacity(S, P); const n = P.bots.utility.filter((b) => b.low).length; most = Math.max(most, n); low += n / 6 / 12000 }
    return [most, low]
  }
  const [most, low] = go(0), [, less] = go(3)
  assert.ok(most < 6 && low > 0.03 && low < 0.15 && less < 0.6 * low, `${most}, ${low}, ${less}`)
})

// ---- those of your ship ----------------------------------------------------------------------------------------------------

test('the utility bots of your ship travel along with it, and keep its machines going and serve the ships docked there, in flight too', () => {
  const { sim, S, P } = away(2, 1, { bots: 3 })
  S.bots.utility = autos(3); S.built.extractor = S.built.composter = 1
  Object.assign(S.grass, { rye: 4000, wild: 4000 })
  P.grass.clover = 2 * HOLD
  sim.order(0, HOME)
  until(sim, there(S, 0, SHIP))
  const had = { el: S.el.Si, fertilizer: S.fertilizer, clover: S.grass.clover }
  assert.ok(sim.travel(2))
  run(sim, 60)
  assert.ok(S.travel && S.el.Si > had.el && S.fertilizer > had.fertilizer && S.grass.clover > had.clover + HOLD / 4)
  until(sim, () => !S.travel && S.ships[0].hold === null)
})

test('they use its energy, but refuel no conveyor ship with what you need yourself', () => {
  const { sim, S } = away(1, 1), [s] = S.ships
  Object.assign(s, { dock: SHIP, x: 1, fuel: 0 })
  S.energy = RULES.keep.energy + 100
  run(sim, 30)
  near(S.energy, RULES.keep.energy, 2 * PUMP)
  assert.ok(s.fuel < FUEL)
  S.energy = 5000; s.fuel = FUEL
  until(sim, () => S.bots.utility.every((b) => b.at === 'pod'))
  for (const b of S.bots.utility) b.charge = 0
  run(sim, 10)
  near(5000 - S.energy, 3 * RULES.charger * 10, 1)
})
