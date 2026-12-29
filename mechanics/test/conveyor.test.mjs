import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { KEYS, SPECIES, RESEARCH, BUILD, SHIPS, PLANETS, ELEMENTS, RULES } from '../src/data.js'
import { SHIP, WANTS, CARGO, specs, size, empty, amount, items } from '../src/routes.js'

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
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a}, not ${b}`)

// what a hauler does before any upgrade: seconds over d planets, with the stops on the way, and there and back with those at both ends
const { ship: HOLD, shipHop: HOP, shipFuel: FUEL, shipStop: STOP, shipWait: WAIT, shipSun: SUN } = RULES
const way = (d, { hop = HOP, tank = RULES.shipTank, stop = STOP } = {}) => d * hop + (Math.ceil(d / tank) - 1) * stop
const round = (d) => 2 * (way(d) + STOP)

// a run on the second planet, or a further one, with conveyor ships that wait on the first for you to say what to do. Every planet has a
// docking port and energy, but nothing grows and nothing else takes any
const away = (ships, at = 1, { ports = 1, silos = 0 } = {}) => {
  const sim = createSim(), { S } = sim
  rich(sim)
  const kinds = Array.isArray(ships) ? ships : Array(ships).fill('ship')
  learn(sim, 'silos', 'conveyor', ...kinds.map((k) => BUILD[k].needs))
  sim.steer(false)
  for (let p = 0; p <= at; p++) {
    if (p) { rich(sim); assert.ok(sim.travel(p)); run(sim, RULES.trip + 1) }
    for (const k of p ? [] : kinds) assert.ok(sim.build(k), k)
    for (let i = 0; i < ports; i++) assert.ok(sim.settle('port'))
    for (let i = 0; i < silos; i++) assert.ok(sim.settle('silo'))
    S.planets[p].energy = RULES.spare * RULES.store // (none of it to spare, unless you say so)
    S.planets[p].g.fill(-1)
  }
  S.tune.life = 0
  return { sim, S, P: S.planets[0], Q: S.planets[at] }
}
const HOME = { from: 0, to: SHIP, what: 'any', mode: 'repeat' }

// ---- flights, stops and fuel -----------------------------------------------------------------------------------------------

test('a conveyor ship takes up a port for a few seconds where it loads, on each planet it refuels on, and where it unloads', () => {
  const { sim, S, P } = away(1, 3), had = S.grass.rye, log = []
  P.grass.rye = HOLD
  sim.order(0, HOME)
  for (let t = 0; t < 10 * (way(3) + 2 * STOP + 1); t++) {
    sim.step(0.1)
    const [f] = sim.flights(), where = f.up ? 'flying' : `${f.task} on ${f.x}`
    if (!f.up && !f.task) continue // (it has only just landed, or is about to take off)
    if (log.at(-1)?.[0] !== where) log.push([where, 0])
    log.at(-1)[1] += 0.1
    if (log.length < 7) assert.equal(S.grass.rye, had) // (it is yours once it is unloaded)
  }
  assert.deepEqual(log.map(([where]) => where), ['load on 0', 'flying', 'fuel on 1', 'flying', 'fuel on 2', 'flying', 'unload on 3', 'flying'])
  log.slice(0, 7).forEach(([where, time]) => near(time, where === 'flying' ? HOP : STOP, 0.21, where))
  assert.equal(S.grass.rye, had + HOLD)
})

test('the fuel for a flight is paid all at once where it lands, by that planet or by you, and shown by the second for as long as it flies', () => {
  const { sim, S, P } = away(1, 2), paid = [], all = () => [P.energy, S.planets[1].energy, S.energy]
  P.grass.rye = 2 * HOLD
  sim.order(0, HOME)
  let was = all()
  for (let t = 0; t < 10 * round(2) + 5; t++) {
    sim.step(0.1)
    const [f] = sim.flights()
    all().forEach((n, i) => { if (n !== was[i]) { paid.push([f.x, i, was[i] - n]); assert.equal(f.up, false) } })
    assert.equal(f.use, f.up ? FUEL / HOP : 0)
    was = all()
  }
  assert.deepEqual(paid.map(([x, i]) => [x, i]), [[1, 1], [2, 2], [1, 1], [0, 0]])
  for (const [x, , n] of paid) near(n, FUEL, 1e-3, `on ${x}`)
})

test('where there is no energy it unloads all the same, and charges by itself until it can fly on', () => {
  const { sim, S, P } = away(1, 2), had = S.grass.rye
  P.grass.rye = HOLD
  S.energy = S.planets[1].energy = S.planets[2].energy = 0
  sim.order(0, HOME)
  run(sim, STOP + HOP + 1) // on the planet halfway, with nothing to refuel with
  let [f] = sim.flights()
  assert.deepEqual([f.x, f.up, f.berth], [1, false, null])
  near(f.left, FUEL / SUN - 1 + HOP, 0.2)
  run(sim, f.left - 0.5)
  assert.equal(S.grass.rye, had)
  run(sim, 0.7 + STOP)
  assert.equal(S.grass.rye, had + HOLD)
  ;[f] = sim.flights()
  assert.deepEqual([f.x, f.up, f.hold], [2, false, null])
  assert.ok(f.owed > 0)
  S.energy = FUEL // (it would not have to wait any longer)
  run(sim, STOP + 0.2)
  assert.equal(sim.flights()[0].up, true)
})

test('it refuels rather on a planet that is not short of energy itself', () => {
  const { sim, S, P } = away(1, 3), stops = new Set()
  S.research.shiptank = 1
  S.planets[2].energy = 100
  P.grass.rye = HOLD
  sim.order(0, HOME)
  for (let i = 0; i < 10 * way(3); i++) { sim.step(0.1); const [f] = sim.flights(); if (f.task === 'fuel') stops.add(f.x) }
  assert.deepEqual([...stops], [1])
  assert.equal(S.planets[2].energy, 100)
})

test('a conveyor ship lands when it said it would, whatever its kind and its upgrades, how far it is and wherever it turned round', () => {
  let seed = 3
  const any = (n) => (seed = (seed * 16807) % 2147483647) % n
  const kinds = Object.keys(SHIPS), { sim, S } = away(kinds, 5, { ports: kinds.length }) // (none has to wait for a port)
  for (let i = 0; i < 80; i++) {
    for (const P of S.planets) if (P) P.energy = 1e6
    for (const id of ['shipspeed', 'shipfuel', 'shiptank', 'shipstop']) S.research[id] = any(RESEARCH[id].max + 1)
    const s = i % kinds.length
    for (const _ of [1, 2]) { sim.order(s, { from: any(6), to: SHIP, mode: 'repeat' }); run(sim, _ < 2 ? any(20) : 0) } // under way, or there
    const { left, to } = sim.flights()[s], there = () => S.ships[s].x === to && !S.ships[s].up
    let t = 0
    for (; !there() && t < 400; t += 0.1) sim.step(0.1)
    near(t, left, 0.21, `${i}, ${kinds[s]}:`)
  }
})

test('your ship leaves with its berths: a load for you follows, and waits for you to land', () => {
  const { sim, S, P } = away(1), had = S.grass.rye
  P.grass.rye = HOLD
  sim.order(0, HOME)
  run(sim, STOP + HOP + 1) // it is unloading
  assert.equal(sim.flights()[0].task, 'unload')
  assert.ok(sim.travel(2))
  sim.step(0.1)
  let [f] = sim.flights()
  assert.deepEqual([f.to, f.berth, sum(f.hold.grass)], [2, null, HOLD])
  near(f.left, RULES.trip, 0.2) // (it would be there sooner)
  run(sim, RULES.trip - 0.5)
  ;[f] = sim.flights()
  assert.deepEqual([S.grass.rye, f.x, f.up], [had, 2, false])
  run(sim, 0.5 + STOP + 0.2)
  assert.equal(S.grass.rye, had + HOLD)
})

// ---- docking ports ---------------------------------------------------------------------------------------------------------

test('without a docking port conveyor ships can neither load nor unload on a planet, nor refuel there', () => {
  const { sim, S, P } = away(1, 2), had = S.grass.rye
  P.grass.rye = 2 * HOLD
  P.built.port = S.planets[1].built.port = 0
  sim.order(0, HOME)
  run(sim, 60)
  assert.equal(P.grass.rye, 2 * HOLD)
  P.built.port = 1
  const { energy } = S.planets[1]
  run(sim, STOP + HOP + FUEL / SUN + HOP + STOP + 0.5) // (halfway it can only charge by itself)
  assert.deepEqual([S.grass.rye, S.planets[1].energy], [had + HOLD, energy])
  P.built.port = 0
  sim.order(0, { from: SHIP, to: 0, what: 'fertilizer' })
  S.fertilizer = 2 * HOLD
  run(sim, 200)
  const [f] = sim.flights()
  assert.deepEqual([f.x, P.fertilizer, f.hold.fertilizer], [0, 0, HOLD]) // it waits there with its load
  P.built.port = 1
  run(sim, STOP + 0.2)
  assert.equal(P.fertilizer, HOLD)
})

test('each port takes one ship at a time, the first to come first, so a second one serves twice as many', () => {
  for (const ports of [1, 2]) {
    const { sim, P } = away(4, 1, { ports }), began = []
    P.grass.rye = 1e5
    for (let i = 0; i < 4; i++) sim.order(i, HOME)
    for (let t = 0; t < 10 * 4 * STOP; t++) {
      sim.step(0.1)
      const at = sim.flights().filter((f) => f.berth === 'port' && f.x === 0)
      assert.ok(at.length <= ports)
      for (const f of at) if (!began[f.i]) began[f.i] = t / 10 + 0.1
    }
    began.forEach((t, i) => near(t, 0.1 + Math.floor(i / ports) * STOP, 0.35, `ship ${i} with ${ports}:`))
  }
  // and your own ship has room for two
  const { sim, P } = away(6, 1, { ports: 4 })
  P.grass.rye = 1e5
  let most = 0
  for (let i = 0; i < 6; i++) sim.order(i, HOME)
  for (let t = 0; t < 600; t++) { sim.step(0.1); most = Math.max(most, sim.flights().filter((f) => f.berth === 'ship').length) }
  assert.equal(most, RULES.berths)
})

test('a ship that waits for a full hold does not take up the port', () => {
  const { sim, P } = away(2)
  P.grass.stalwart = 50
  sim.order(0, { ...HOME, what: 'stalwart' })
  run(sim, WAIT / 2)
  assert.deepEqual([sim.flights()[0].berth, sim.flights()[0].hold], [null, null])
  P.grass.rye = HOLD
  sim.order(1, { ...HOME, what: 'rye' })
  run(sim, 0.2)
  assert.deepEqual(sim.flights().map((f) => f.task), [null, 'load'])
})

// ---- trips that you set ----------------------------------------------------------------------------------------------------

test('you say from where to where, with what, and whether over and over or once; after that it stands by', () => {
  const { sim, S, P } = away(2, 2, { ports: 2 }), had = { ...S.grass }
  for (const Q of S.planets) if (Q) Q.energy = 1e4
  Object.assign(P.grass, { rye: 1e5, clover: 1e5 })
  sim.order(0, { ...HOME, what: 'rye' })
  sim.order(1, { ...HOME, what: 'clover', mode: 'once' })
  run(sim, 5 * round(2))
  assert.equal(S.grass.clover - had.clover, HOLD)
  assert.ok(S.grass.rye - had.rye >= 4 * HOLD)
  assert.deepEqual([S.ships[1].plan.mode, sim.flights()[1].end], ['off', null])
  // once again: it makes that trip once more
  sim.order(1, { mode: 'once' })
  run(sim, 2.2 * round(2))
  assert.equal(S.grass.clover - had.clover, 2 * HOLD)
})

test('told something else, it brings its load first where that was going, and an empty one goes from where it is', () => {
  const { sim, S, P } = away(1, 2)
  Object.assign(P.grass, { rye: 1e5, clover: 1e5 })
  const had = { ...S.grass }
  sim.order(0, { ...HOME, what: 'rye' })
  run(sim, 5)
  const { left } = sim.flights()[0]
  sim.order(0, { what: 'clover', mode: 'once' }) // (this trip is still to be made once the rye is there)
  let [f] = sim.flights()
  assert.deepEqual([f.to, f.left, f.hold.grass], [2, left, { rye: HOLD }])
  run(sim, left + STOP + 0.2)
  assert.equal(S.grass.rye - had.rye, HOLD)
  assert.equal(sim.flights()[0].to, 0)
  run(sim, HOP / 4)
  sim.order(0, { from: 1 })
  assert.deepEqual([sim.flights()[0].to, sim.flights()[0].up], [1, true])
  sim.order(0, { from: 0 })
  run(sim, 1.2 * round(2))
  assert.equal(S.grass.clover - had.clover, HOLD)
  assert.equal(S.ships[0].plan.mode, 'off')
})

test('from and to are never the same: choosing one that the other had swaps them', () => {
  const { sim, S } = away(1, 2)
  sim.order(0, { from: 0, to: 1 })
  sim.order(0, { from: 1 })
  assert.deepEqual([S.ships[0].plan.from, S.ships[0].plan.to], [1, 0])
  sim.order(0, { to: 1 })
  assert.deepEqual([S.ships[0].plan.from, S.ships[0].plan.to], [0, 1])
})

test('a conveyor ship can carry anything from one planet to another, or from your ship', () => {
  const { sim, S, P } = away(1, 2, { silos: 1 }), to = S.planets[1], cargo = { energy: [5000], grass: [300, 'bamboo'], el: [200, 'Ti'], fertilizer: [250], seeds: [900, 'wild'] }
  for (const [kind, [n, key]] of Object.entries(cargo)) {
    if (key) P[kind][key] = n
    else P[kind] = n
    const had = amount(to, kind, key)
    sim.order(0, { from: 0, to: 1, what: kind, mode: 'once' })
    run(sim, 2 * way(2) + WAIT + 3 * STOP + 1)
    const some = kind === 'energy' ? Math.min(5000 - RULES.low * sim.capacity(0), 10 * HOLD) - FUEL : n
    near(amount(to, kind, key) - had, some, kind === 'energy' ? 2 * FUEL : 1e-6, kind)
    assert.equal(S.ships[0].plan.mode, 'off', kind)
  }
  S.el.Nc = 1000
  sim.order(0, { from: SHIP, to: 0, what: 'Nc', mode: 'once' })
  run(sim, 3 * way(2) + WAIT + 4 * STOP)
  assert.equal(P.el.Nc, HOLD)
  assert.deepEqual(CARGO.filter((what) => !['any', 'energy', 'grass', 'el', 'fertilizer', 'seeds'].includes(what) && !SPECIES[what] && !ELEMENTS[what]), [])
})

test('it leaves with a full hold, or after a while with what there is, if that is worth a few times the fuel', () => {
  const n = Math.ceil((RULES.shipWorth * 4 * FUEL) / SPECIES.sunwheat.fuel), { sim, P } = away(1, 2), out = () => sim.flights().filter((f) => f.hold).length
  assert.ok(n < HOLD / 2)
  sim.order(0, { ...HOME, what: 'grass' })
  run(sim, 60)
  assert.equal(out(), 0)
  P.grass.sunwheat = n - 1
  run(sim, 3 * WAIT)
  assert.equal(out(), 0)
  P.grass.sunwheat = n
  run(sim, WAIT - 1)
  assert.equal(out(), 0)
  run(sim, 1.2)
  assert.equal(sim.flights()[0].hold.grass.sunwheat, n)
  // full it goes at once, whatever that is worth, and on a trip that you want made once with whatever there is
  const b = away(2, 5)
  b.P.grass.wild = HOLD
  b.sim.order(0, { ...HOME, what: 'wild' })
  run(b.sim, 0.2)
  assert.equal(b.sim.flights()[0].hold.grass.wild, HOLD)
  b.P.grass.clover = 3
  b.sim.order(1, { ...HOME, what: 'clover', mode: 'once' })
  run(b.sim, STOP + WAIT + 0.3)
  assert.equal(b.sim.flights()[1].hold.grass.clover, 3)
})

test('it leaves a planet what its own bots and machines use, some energy above all, and your ship a little of everything', () => {
  const { sim, S, P } = away(1, 1, { silos: 1 }), all = sim.capacity(0), take = (order) => { sim.order(0, { mode: 'once', ...order }); run(sim, WAIT + 0.2); const { hold } = S.ships[0]; assert.ok(hold, JSON.stringify(order)); S.ships[0] = { ...S.ships[0], x: order.from === SHIP ? 0 : 1, hold: null, berth: null, up: false, owed: 0 }; return hold }
  P.bots.utility = [{ grass: 'rye', to: 'furnace', x: 0, load: null }]
  P.bots.sower = [0]; P.crop = 'rye'
  Object.assign(P.grass, { rye: 1200, clover: 100 }); Object.assign(P.seeds, { rye: 3000, clover: 40, wild: 10 })
  S.tune.bots = 0; P.g.fill(1)
  S.ships[0].x = 0
  assert.deepEqual(take({ from: 0, to: 1, what: 'grass' }).grass, { rye: 1200 - RULES.reserve.grass, clover: 100 })
  S.ships[0].x = 0
  P.energy = 0.6 * all
  near(take({ from: 0, to: 1, what: 'energy' }).energy, (0.6 - RULES.low) * all, 1)
  S.ships[0].x = 0
  P.energy = 0.6 * all; for (const k in P.grass) P.grass[k] = 0
  near(take({ from: 0, to: 1, what: 'any' }).energy, (0.6 - RULES.spare) * all, 1)
  S.ships[0].x = 0
  Object.assign(P.seeds, { rye: 3000, clover: 40, wild: 10 })
  assert.deepEqual(take({ from: 0, to: SHIP, what: 'seeds' }).seeds, { rye: 3000 - RULES.reserve.seeds, clover: 40 })
  S.ships[0].x = 1
  S.energy = 1500; S.el.Ti = 230
  assert.equal(take({ from: SHIP, to: 0, what: 'energy' }).energy, 1500 - RULES.keep.energy)
  S.ships[0].x = 1
  assert.deepEqual(take({ from: SHIP, to: 0, what: 'Ti' }).el, { Ti: 230 - RULES.keep.el })
})

test('it brings a planet no more energy than that can store, and leaves for that with less than a full hold', () => {
  const { sim, S, P } = away(2, 1, { ports: 2 })
  P.energy = 0
  S.energy = 1e5
  sim.order(0, { from: SHIP, to: 0, what: 'energy', mode: 'repeat' })
  sim.order(1, { from: SHIP, to: 0, what: 'energy', mode: 'repeat' })
  run(sim, HOP + 0.2)
  assert.deepEqual(S.ships.map((s) => s.hold?.energy ?? 0), [RULES.store, 0]) // (the other sees that there is no room for more)
  run(sim, STOP + HOP + STOP)
  assert.ok(P.energy > RULES.store - 3 * FUEL && P.energy <= RULES.store)
})

// ---- upgrades --------------------------------------------------------------------------------------------------------------

const UPGRADES = Object.keys(RESEARCH).filter((id) => RESEARCH[id].group === 'Conveyor ships' && RESEARCH[id].max > 1)

// one trip over d planets and back by a ship of some kind, with some of the research done: the seconds and the energy it takes, the grass
// it brings, and the seconds until that is there
const trip = (kind, d, research = {}) => {
  const { sim, S, P } = away([kind], d, { silos: 6 }), marks = []
  Object.assign(S.research, research)
  for (const Q of S.planets) if (Q) Q.energy = 1e6
  P.grass.stalwart = 1e6
  sim.order(0, { ...HOME, what: 'stalwart' })
  const energy = () => S.energy + sum(S.planets.map((Q) => Q?.energy ?? 0))
  let left = 0
  for (let was = S.grass.stalwart, i = 0; marks.length < 2; was = S.grass.stalwart, i++) {
    sim.step(0.1)
    if (S.ships[0].task === 'load' && marks.length) left ||= S.t
    if (S.grass.stalwart > was) marks.push({ t: S.t, energy: energy(), grass: S.grass.stalwart })
  }
  const [a, b] = marks
  return { time: b.t - a.t, energy: a.energy - b.energy, grass: b.grass - a.grass, wait: b.t - left }
}

test('each level of an upgrade makes a conveyor ship better at one thing, by as much as it says', () => {
  const plain = { time: round(3), energy: 6 * FUEL, grass: HOLD }
  const after = {
    shiphold: (n) => ({ grass: HOLD * (1 + n * RULES.shipUp) }),
    shipspeed: (n) => ({ time: 2 * (way(3, { hop: HOP / (1 + n * RULES.shipHopUp) }) + STOP) }), // (sooner, for the same fuel)
    shiptank: (n) => ({ time: 2 * (way(3, { tank: RULES.shipTank + n * RULES.shipTankUp }) + STOP) }), // (fewer stops on the way)
    shipfuel: (n) => ({ energy: 6 * FUEL * (1 - n * RULES.shipFuelUp) }),
    shipstop: (n) => { const stop = STOP * (1 - n * RULES.shipStopUp); return { time: 2 * (way(3, { stop }) + stop) } },
  }
  const check = (id, n) => {
    const is = trip('ship', 3, { [id]: n }), be = { ...plain, ...after[id]?.(n) }
    near(is.time, be.time, 0.35, `${id} ${n}, seconds:`)
    near(is.energy, be.energy, 1e-3, `${id} ${n}, energy:`)
    near(is.grass, be.grass, 1e-6, `${id} ${n}, grass:`)
  }
  check('none', 0)
  for (const id in after) for (const n of [1, RESEARCH[id].max]) {
    check(id, n)
    assert.notDeepEqual({ ...plain, ...after[id](n) }, plain, `${id} ${n}`)
  }
  assert.deepEqual([...UPGRADES, 'shipstop'].sort(), Object.keys(after).sort())
})

test('with grass burners a loaded ship refuels with a little of its grass, the poorest first, and an empty one with energy', () => {
  const { sim, S, P } = away(1, 2), all = () => S.energy + P.energy + S.planets[1].energy, energy = all(), had = { ...S.grass }
  S.research.shipburn = 1
  Object.assign(P.grass, { rye: HOLD - 60, wild: 60 })
  sim.order(0, { ...HOME, what: 'grass', mode: 'once' })
  run(sim, STOP + way(2) + STOP + 0.2)
  assert.equal(all(), energy)
  near(S.grass.rye - had.rye, HOLD - 60, 1e-6)
  near(S.grass.wild - had.wild, 60 - (2 * FUEL) / RULES.biofuel, 1e-6) // (as much energy as there is in biofuel)
  sim.order(0, HOME)
  run(sim, way(2) + 0.2)
  near(energy - all(), FUEL, 1e-3) // (the last flight is not paid yet)
})

// ---- the kinds of ships ----------------------------------------------------------------------------------------------------

test('each kind of conveyor ship is best at something, near and far, before and after all upgrades, and none beats another at everything', () => {
  const all = Object.fromEntries([...UPGRADES, 'shipstop'].map((id) => [id, RESEARCH[id].max]))
  for (const research of [{}, all]) for (const d of [1, 3, 5]) {
    const is = Object.fromEntries(Object.keys(SHIPS).map((kind) => {
      const { time, energy, grass, wait } = trip(kind, d, research), price = BUILD[kind].cost.energy
      return [kind, { soon: 1 / wait, second: grass / time, fuel: grass / Math.max(energy, 1e-6), price: grass / time / price }] // (of each more is better)
    }))
    const best = (what, among = Object.keys(is)) => among.reduce((a, b) => (is[b][what] > is[a][what] ? b : a)), at = `${d} planets, ${JSON.stringify(research)}: ${JSON.stringify(is)}`
    assert.equal(best('price'), 'ship', at) // the most for what it costs
    assert.equal(best('soon'), 'blitz', at) // the first to be there
    assert.equal(best('second'), 'tanker', at) // the most a second
    assert.equal(best('fuel'), 'sailer', at) // no fuel
    assert.equal(best('fuel', ['ship', 'blitz', 'tanker']), 'tanker', at) // and of those that burn some, the least for what it brings
    for (const a in is) for (const b in is) if (a !== b) assert.ok(Object.keys(is[a]).some((what) => is[a][what] > 1.05 * is[b][what]), `${a} against ${b}, ${at}`)
  }
})

test('each kind has to be researched, and costs more with every one you have of it', () => {
  for (const kind in SHIPS) {
    const sim = createSim(), { S } = sim
    rich(sim)
    assert.equal(sim.build(kind), false, kind)
    learn(sim, BUILD[kind].needs)
    const { energy } = sim.buildCost(kind)
    assert.ok(sim.build(kind))
    assert.ok(sim.buildCost(kind).energy > energy)
    assert.deepEqual([S.ships.length, S.ships[0].kind, S.ships[0].x], [1, kind, 0])
    sim.travel(1)
    assert.equal(sim.build(kind), false) // not in flight
  }
})

// ---- by themselves ---------------------------------------------------------------------------------------------------------

// the same, but finding their own trips, fetching `want` first; stock: the grass on each planet. You can be on another than the last you reached
const auto = (ships, want, stock, at = 2, { now = at, ...more } = {}) => {
  const { sim, S } = away(ships, at, more)
  if (now !== at) { rich(sim); assert.ok(sim.travel(now)); run(sim, RULES.trip + 1) }
  for (const P of S.planets) if (P) P.energy = 0.4 * RULES.store // (enough, and none to spare)
  stock.forEach((grass, p) => Object.assign(S.planets[p].grass, grass))
  S.energy = 1e5
  sim.want(want)
  sim.steer(true)
  return { sim, S }
}
const serving = (sim) => PLANETS.map((_, p) => sim.flights().filter((f) => f.job?.from === p).length)
const lots = 20 * HOLD

test('left to themselves, conveyor ships go where most waits for them, and nowhere for next to nothing', () => {
  assert.equal(createSim().S.auto, true)
  const little = Math.ceil((RULES.shipWorth * 4 * FUEL) / SPECIES.sunwheat.fuel), { sim, S } = auto(3, 'any', [{ sunwheat: little }, { rye: 2 * HOLD }])
  assert.deepEqual(serving(sim).slice(0, 3), [1, 2, 0]) // (two take all there is on one, and one what little there is on the other)
  const had = { ...S.grass }
  run(sim, 100)
  assert.deepEqual([S.grass.sunwheat - had.sunwheat, S.grass.rye - had.rye], [little, 2 * HOLD])
  S.planets[0].grass.sunwheat = little - 1
  run(sim, 60)
  assert.equal(S.planets[0].grass.sunwheat, little - 1)
  assert.ok(sim.flights().every((f) => !f.up && !f.hold && !f.job))
  S.planets[0].grass.sunwheat += 1
  run(sim, round(2) + WAIT + 2)
  assert.equal(S.grass.sunwheat - had.sunwheat, 2 * little)
})

test('they leave what is on the planet that you are on: there you choose what to load', () => {
  const { sim, S } = auto(1, 'grass', [{ rye: lots }, { rye: lots }], 1)
  run(sim, 60)
  assert.equal(S.planets[1].grass.rye, lots)
  assert.ok(S.planets[0].grass.rye < lots)
})

test('of planets with as much on them, a ship that has unloaded goes to the nearest one, unless what you want is on another', () => {
  const next = (want, stock) => { const { sim } = auto(2, want, stock, 3); run(sim, STOP + way(3) + 2 * STOP + 1); return serving(sim).slice(0, 4) }
  assert.deepEqual(next('grass', [{ rye: lots }, { rye: lots }, { rye: lots }]), [0, 0, 2, 0])
  assert.deepEqual(next('rye', [{ rye: lots }, {}, { clover: lots }]), [2, 0, 0, 0])
})

test('left to themselves they leave a full hold where it is if there is less energy in it than the flight takes, unless you want it', () => {
  const sent = (want, at, biofuel = 0) => { const { sim, S } = auto(1, want, [], at); S.research.biofuel = biofuel; S.planets[0].grass.wild = HOLD; run(sim, 2); return !!sim.flights()[0].hold }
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
  ]) assert.deepEqual(serving(auto(4, want, stock).sim).slice(0, 3), first, want)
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
  const { sim, S } = auto(1, 'Nc', [{ duskbloom: 120, halflight: 3 }, { sunwheat: HOLD }])
  S.planets[0].made.grass.halflight = 1e-4 // (what is left of its bots' pace a while after the last of it)
  sim.want('Nc')
  assert.deepEqual(serving(sim).slice(0, 2), [1, 0])
  const had = S.grass.halflight
  run(sim, round(2) + WAIT + 1)
  near(S.grass.halflight - had, 3, 0.01) // (it comes along all the same)
})

test('a hold takes what you want most first, fills up with the best of the rest, and finds and spare seed come along', () => {
  const load = (want, grass) => { const { sim, S } = auto(1, want, [grass]); S.planets[0].drops.root = 2; S.planets[0].seeds.rye = 50; run(sim, 1); return sim.flights()[0].hold }
  const some = { rye: 300, clover: 100, wild: 500, dawnbrome: 20 }
  assert.deepEqual(load('clover', some).grass, { clover: 100, dawnbrome: 20, rye: HOLD - 120 })
  assert.deepEqual(load('Si', some).grass, { rye: 300, dawnbrome: 20, clover: HOLD - 320 })
  const { grass, drops, seeds } = load('energy', { fescue: 300, clover: 100, wild: 500, dawnbrome: 20 })
  assert.deepEqual([grass, drops, seeds], [{ dawnbrome: 20, clover: 100, fescue: HOLD - 120 }, { root: 2 }, { rye: 50 }])
})

test('wanting something else sends the empty ships that still stand there at once, and the others once they have brought their load', () => {
  const { sim, S } = auto(2, 'rye', [{ rye: lots }, {}, { clover: lots }], 2, { now: 1, ports: 2 }), had = S.grass.rye
  const say = () => sim.flights().map((f) => `${f.hold ? items(f.hold)[0][1] : 'empty'} to ${f.to}`)
  run(sim, STOP + 2)
  sim.want('clover')
  assert.deepEqual(say(), ['rye to 1', 'rye to 1'])
  run(sim, HOP + 1.5)
  assert.equal(S.grass.rye, had + 2 * HOLD)
  assert.deepEqual(say(), ['empty to 2', 'empty to 2'])
  sim.steer(false) // and now they are yours: each goes on with the trip it is on
  assert.deepEqual(S.ships.map((s) => s.plan), Array(2).fill({ from: 2, to: SHIP, what: 'any', mode: 'repeat' }))
  run(sim, 3 * round(1))
  assert.ok(S.grass.clover - 0 > 3 * HOLD)
})

test('one of them can find its own trips while the others make yours', () => {
  const { sim, S } = away(2, 2, { ports: 2 })
  S.planets[0].grass.rye = S.planets[1].grass.clover = lots
  sim.order(0, { ...HOME, what: 'rye' })
  sim.want('clover')
  sim.steer(true, 1)
  assert.deepEqual([S.auto, S.ships[0].auto, S.ships[1].auto], [false, false, true])
  run(sim, 2 * round(2))
  assert.deepEqual(sim.flights().map((f) => f.hold?.from ?? f.end), [0, 1])
  sim.build('ship')
  assert.equal(S.ships[2].auto, false) // (as the others were when you last set all of them)
})

test('routed by themselves they bring about as much of what you want as the best fixed routes could, whatever you want and whichever ships you have', () => {
  const count = (k, want) => (want === 'grass' ? 1 : want === 'energy' ? SPECIES[k].fuel : ELEMENTS[want] ? SPECIES[k].el[want] ?? 0 : +(want === k))
  const each = (S, kind, d) => { const { hold, hop, stop, tank } = specs(S, kind); return hold / (2 * (way(d, { hop, tank, stop }) + stop)) } // what one brings a second from d planets away
  const fill = (farm, room, want) => Object.entries(farm).sort((a, b) => count(b[0], want) - count(a[0], want)).reduce((v, [k, f]) => { const t = Math.min(room, f); room -= t; return v + t * count(k, want) }, 0)
  for (const [ships, want, farms] of [
    [4, 'grass', [{ rye: 12 }, { clover: 9, fescue: 5 }, { bamboo: 14 }]],
    [5, 'clover', [{ rye: 30 }, { clover: 9, fescue: 25 }, { bamboo: 20 }]],
    [6, 'Ti', [{ rye: 30 }, { moonfescue: 14, sunwheat: 10 }, { stormgrass: 6, snowbend: 12 }]],
    [3, 'energy', [{ rye: 30 }, { stormgrass: 6 }, { barley: 10 }]],
    [['ship', 'blitz', 'tanker', 'sailer'], 'grass', [{ rye: 15 }, { clover: 9, fescue: 5 }, { bamboo: 25 }]],
    [['blitz', 'blitz', 'tanker'], 'Ti', [{ rye: 30 }, { moonfescue: 14, sunwheat: 10 }, { stormgrass: 6, snowbend: 12 }]],
  ]) {
    const { sim, S } = auto(ships, want, [], 3, { ports: 4 }), kinds = S.ships.map((s) => s.kind)
    const go = (s) => { for (let t = 0; t < s * 5; t++) { farms.forEach((farm, p) => { const P = S.planets[p]; P.energy = 400; for (const k in farm) { P.made.grass[k] = farm[k]; P.grass[k] += farm[k] / 5 } }); sim.step(0.2) } }
    go(300)
    const had = { ...S.grass }, time = 1200
    go(time)
    const got = KEYS.reduce((v, k) => v + ((S.grass[k] - had[k]) / time) * count(k, want), 0)
    let best = 0
    for (let n = 0; n < 3 ** kinds.length; n++) { // (each ship on one of the three planets for good)
      const room = [0, 0, 0]
      kinds.forEach((kind, i) => { const p = Math.floor(n / 3 ** i) % 3; room[p] += each(S, kind, 3 - p) })
      best = Math.max(best, farms.reduce((v, farm, p) => v + fill(farm, room[p], want), 0))
    }
    assert.ok(got > 0.92 * best, `${kinds}, ${want}: ${got.toFixed(1)} of ${best.toFixed(1)}`)
  }
})

// ---- planets in need -------------------------------------------------------------------------------------------------------

// ships by themselves, with a planet that has bots and hardly any energy, one with plenty, and you on a third
const need = (ships, { silos = 1, ...more } = {}) => {
  const { sim, S } = auto(ships, 'any', [{}, {}], 2, { silos, ports: 2, ...more }), [P, Q] = S.planets
  P.bots.mower = [0, 100, 200]
  P.energy = 200
  Q.energy = 0.9 * sim.capacity(1)
  S.planets[2].energy = 0.4 * sim.capacity(2)
  return { sim, S, P, Q }
}

test('a planet that runs low on energy is brought some from another that has it to spare, before anything is brought to you', () => {
  const { sim, S, P, Q } = need(1), had = [Q.energy, S.energy]
  Q.grass.halflight = lots // (there is nothing you could want more)
  run(sim, 1.1)
  const [f] = sim.flights()
  assert.deepEqual([f.job.from, f.job.to], [1, 0])
  run(sim, 2 * HOP + 3 * STOP)
  assert.ok(P.energy > 2000, `${P.energy}`)
  assert.ok(Q.energy < had[0] - 2000 && Q.energy > RULES.spare * sim.capacity(1) - 2 * FUEL)
  assert.equal(S.energy, had[1])
  assert.equal(S.grass.halflight, 0)
  run(sim, 60) // and then it is your turn again
  assert.ok(S.grass.halflight > 0)
})

test('where no planet can spare any it comes from your ship, just enough to get it going, and never what you need yourself', () => {
  const { sim, S, P, Q } = need(1)
  Q.energy = 0.4 * sim.capacity(1)
  run(sim, 1.1)
  assert.deepEqual([sim.flights()[0].job.from, sim.flights()[0].job.to], [SHIP, 0])
  run(sim, 2 * (HOP + STOP) + HOP + STOP + HOP + STOP)
  near(P.energy, RULES.spare * sim.capacity(0), 5 * FUEL)
  const poor = need(1)
  poor.Q.energy = 0.4 * sim.capacity(1)
  poor.S.energy = RULES.keep.energy + 100
  run(poor.sim, 60)
  assert.ok(poor.S.energy >= RULES.keep.energy && !poor.sim.flights()[0].job)
})

test('no planet is brought any that has enough, or no docking port', () => {
  const { sim, S, P } = need(2)
  P.energy = 0.5 * sim.capacity(0)
  P.bots.mower = []
  sim.want('any')
  const none = () => { for (let i = 0; i < 40; i++) { run(sim, 1); assert.ok(sim.flights().every((f) => (f.hold ?? f.job ?? { to: SHIP }).to === SHIP)) } } // (you are brought what there is to spare)
  none()
  P.energy = 0
  P.built.port = 0
  none()
  assert.equal(P.energy, 0)
})

test('the fastest ship that is free flies to where there is need, and bridges the time until a bigger one is there', () => {
  const { sim, S, P } = need(['tanker', 'ship', 'blitz'], { silos: 3 })
  run(sim, 1.1)
  const to = () => sim.flights().map((f) => (f.hold ?? f.job)?.to ?? null)
  assert.equal(to()[2], 0)
  let first = null, dark = 0
  for (let i = 0; i < 3000; i++) { sim.step(0.1); if (!first && P.energy > 1000) first = i / 10; dark += P.energy <= 0 }
  assert.ok(first < 12, `${first} s`)
  assert.equal(dark, 0)
  // a tanker alone is there later
  const slow = need(['tanker'], { silos: 3 })
  for (first = null, dark = 0; !first; dark += 0.1) { slow.sim.step(0.1); if (slow.P.energy > 1000) first = dark }
  assert.ok(first > 40, `${first} s`)
  assert.ok(S.ships.length === 3)
})

test('an empty ship in the air turns round for a planet in need, but not for a better load for you', () => {
  const { sim, S, P, Q } = need(1)
  P.energy = 0.5 * sim.capacity(0); P.bots.mower = []
  Q.energy = 0.45 * sim.capacity(1)
  P.grass.stalwart = 100
  S.ships[0].x = 2
  run(sim, 1.1 + HOP / 2)
  assert.deepEqual([sim.flights()[0].up, sim.flights()[0].job.from], [true, 0])
  Q.grass.halflight = lots
  run(sim, 1)
  assert.equal(sim.flights()[0].job.from, 0)
  Q.energy = 0.9 * sim.capacity(1)
  P.energy = 0
  run(sim, 1)
  assert.deepEqual([sim.flights()[0].job.from, sim.flights()[0].job.to], [1, 0])
})

test('planets are brought carbon for their furnaces, fertilizer and seed for their sowing bots too, where they use them', () => {
  const { sim, S } = away(1, 1, { ports: 2, silos: 1 }), P = S.planets[0]
  learn(sim, 'biofuel', 'botfeed')
  P.energy = 0.5 * sim.capacity(0)
  Object.assign(S, { fertilizer: 1000 }); Object.assign(S.seeds, { rye: 5000 }); S.el.C = 1000
  sim.steer(true)
  run(sim, 30)
  assert.ok(!sim.flights()[0].job) // (nothing there uses any of it)
  Object.assign(P, { crop: 'rye', feeding: true }); P.bots.sower = [0]; P.built.furnace = 1; P.built.seedbank = 1; S.tune.bots = 0
  P.g.fill(1)
  run(sim, 40)
  near(P.el.C, RULES.reserve.el, 1)
  near(P.fertilizer, HOLD - RULES.reserve.el, 1)
  assert.equal(P.seeds.rye, RULES.reserve.seeds)
  assert.ok(S.fertilizer >= RULES.keep.fertilizer && S.el.C >= RULES.keep.el)
})

// ---- nothing is lost, and saved runs ----------------------------------------------------------------------------------------

test('nothing is lost, however often conveyor ships are sent elsewhere, wherever you fly and whatever is researched', () => {
  const kinds = Object.keys(SHIPS), { sim, S } = auto([...kinds, 'ship'], 'any', [], 3), PARTS = ['grass', 'seeds', 'el', 'drops']
  let seed = 7
  const any = (n) => (seed = (seed * 16807) % 2147483647) % n
  const all = () => [...PARTS.map((kind) => [S, ...S.planets, ...S.ships.map((s) => s.hold)].reduce((t, o) => t + (o ? sum(o[kind]) : 0), 0)), [S, ...S.planets, ...S.ships.map((s) => s.hold)].reduce((t, o) => t + (o?.fertilizer ?? 0), 0)]
  const had = all(), put = [0, 0, 0, 0, 0], ups = [...UPGRADES, 'shipstop'], end = () => any(5) - 1
  for (let i = 0; i < 400; i++) {
    const P = S.planets[any(4)], n = any(400)
    P.grass[KEYS[any(KEYS.length)]] += n; P.seeds[KEYS[any(KEYS.length)]] += n; P.el.Fe += n; P.drops.root += 1; P.fertilizer += n
    ;[n, n, n, 1, n].forEach((n, i) => (put[i] += n))
    P.energy = any(1500)
    if (!any(3)) sim.want(WANTS[any(WANTS.length)])
    if (!any(3)) sim.order(any(5), { from: end(), to: end(), what: CARGO[any(CARGO.length)], mode: ['repeat', 'once', 'off'][any(3)] })
    if (!any(4)) sim.steer(!any(2), any(2) ? any(5) : undefined)
    if (!any(12)) sim.travel(any(4))
    const up = ups[any(ups.length)]
    if (S.research[up] < RESEARCH[up].max && !any(9)) S.research[up]++
    run(sim, any(8))
    for (const s of sim.flights()) {
      assert.ok(s.x >= 0 && s.x <= 3 && s.left >= 0 && s.stop >= 0 && s.owed >= 0 && (s.up || Number.isInteger(s.x)), JSON.stringify(s))
      assert.ok(s.plan.from !== s.plan.to && (!s.hold || (s.hold.from !== s.hold.to && size(s.hold) <= specs(S, s.kind).hold + 1e-6)), JSON.stringify(s))
      assert.ok(!s.berth || !s.up)
    }
    S.planets.forEach((P, p) => { if (P) assert.ok(S.ships.filter((s) => s.berth === 'port' && s.x === p).length <= P.built.port) })
    for (const o of [S, ...S.planets]) if (o) assert.ok(items(o).every(([, , n]) => n >= 0) && o.energy >= 0)
  }
  all().forEach((n, i) => near(n - had[i], put[i], 1e-3, i))
})

test('conveyor ships under way are saved, with who routes them and where', () => {
  const { sim, P } = away(['ship', 'sailer', 'blitz'], 2, { ports: 2 })
  Object.assign(P.grass, { rye: 5 * HOLD })
  sim.order(0, HOME)
  sim.order(1, { from: 0, to: 1, what: 'rye', mode: 'once' })
  sim.steer(true, 2)
  run(sim, 5)
  const again = createSim({ saved: sim.pack() })
  assert.deepEqual(again.flights(), sim.flights())
  assert.deepEqual([again.S.auto, again.S.want], [false, sim.S.want])
  run(sim, 60); run(again, 60)
  assert.deepEqual(again.flights(), sim.flights())
})

// a run as it was saved when all conveyor ships were alike and belonged to a planet, and planets had a depot and lived off your energy
const older = (sim, ships, change = () => {}) => {
  const d = JSON.parse(sim.pack())
  d.planets = d.planets.map((P) => P && { sp: P.sp, g: P.g, fed: P.fed, weather: P.weather, spell: P.spell, crop: P.crop, feeding: P.feeding, bots: { mower: P.bots.mower, sower: P.bots.sower }, depot: { grass: { rye: 100 }, seeds: { rye: 30 }, drops: { root: 1 } }, mown: {} })
  d.ships = ships
  d.built = { extractor: 1, composter: 0, mower: 2, sower: 1, ship: ships.length, panel: 3 }
  for (const id of ['ports', 'furnaces', 'silos', 'extractors', 'composters', 'seedbanks', 'arrays', 'utilities', 'blitzes', 'tankers', 'sailers', 'shiptank']) delete d.research[id]
  Object.assign(d, { want: 'grass', auto: true })
  change(d)
  return createSim({ saved: JSON.stringify(d) })
}
test('a run from before planets had anything of their own opens with their harvest in store, energy to go on with, and ports where ships fly', () => {
  const { sim, S } = away(1, 2)
  Object.assign(S.planets[0], { crop: 'rye' }); Object.assign(S.planets[0].bots, { mower: [5, 900], sower: [3] })
  S.seeds.rye = 3000; S.seeds.wild = 10
  const hold = { grass: { rye: 50 }, seeds: { wild: 4 }, drops: {} }
  const old = [
    { home: 0, x: 0.5, up: true, range: 0.5, stop: 0, owed: 32, hold: null, wait: 0 }, { home: 0, x: 1, up: false, range: 0, stop: 1, owed: 0, paid: 64, hold, from: 0, wait: 0 },
    { home: 0, x: 0, up: false, range: 0, stop: 0, owed: 0, hold: null, wait: 0 }, { home: 1, x: 1, up: false, range: 0, stop: 0, owed: 0, hold: null, wait: 0 }, { home: 0, x: 0, up: false, range: 0, stop: 0, owed: 0, hold: null, wait: 0 },
  ]
  const o = older(sim, old), [P, Q] = o.S.planets
  assert.deepEqual([P.grass.rye, P.drops.root, Q.seeds.rye], [100, 1, 30])
  assert.deepEqual([P.energy, Q.energy, P.built.port, Q.built.port], [RULES.store, RULES.store, 2, 1]) // (two where more than three ships fly)
  assert.equal(o.S.research.ports, 1)
  assert.equal(P.seeds.rye + P.seeds.wild, GRIDS) // enough for all the bare ground, from your ship
  assert.equal(o.S.seeds.rye + o.S.seeds.wild + P.seeds.rye + P.seeds.wild, 3010 + 30)
  assert.ok(o.S.ships.every((s) => s.kind === 'ship' && s.auto))
  assert.deepEqual(o.S.ships.map((s) => [s.x, s.up, s.plan.from, s.hold ? s.hold.grass.rye : 0]), [[0.5, true, 0, 0], [1, false, 0, 50], [0, false, 0, 0], [1, false, 1, 0], [0, false, 0, 0]])
  const had = o.S.grass.rye
  run(o, 60)
  assert.ok(o.S.grass.rye >= had + 50) // they fly on
  assert.ok(o.S.planets.every((P) => !P || !('depot' in P)))
  const twice = createSim({ saved: o.pack() })
  assert.deepEqual(twice.S.planets[0].built, P.built)
  // steered by hand they keep their planets
  const by = older(sim, old, (d) => { d.auto = false })
  assert.ok(by.S.ships.every((s) => !s.auto && s.plan.mode === 'repeat' && s.plan.to === SHIP))
  assert.deepEqual(by.S.ships.map((s) => s.plan.from), [0, 0, 0, 1, 0])
})
const GRIDS = 64 * 36

test('runs from when only the number of ships on each planet was known, or how long they still flew, open too', () => {
  const { sim } = away(1, 2)
  const strip = (d) => { for (const k of ['ships', 'auto', 'want']) delete d[k] }
  const a = older(sim, [], (d) => { strip(d); d.planets[0].ships = 2; d.planets[1].ships = 1 })
  assert.deepEqual([a.S.ships.map((s) => [s.plan.from, s.x, s.up, s.hold]), a.S.auto], [[[0, 0, false, null], [0, 0, false, null], [1, 1, false, null]], false])
  const b = older(sim, [], (d) => { strip(d); d.planets[0].ships = [{ x: 0.4, left: 9, hold: { grass: { rye: 7 }, seeds: {}, drops: {} }, wait: 0 }, { x: 0, left: 0, hold: null, wait: 0 }] })
  assert.deepEqual(b.S.ships.map((s) => [s.plan.from, s.x, s.up, s.hold?.grass.rye]), [[0, 0.4, true, 7], [0, 0, false, undefined]])
  const c = older(sim, [], strip)
  assert.deepEqual([c.S.ships, c.S.auto, c.S.want], [[], true, 'any'])
  for (const o of [a, b, c]) run(o, 30)
  assert.ok(empty().energy === 0)
})
