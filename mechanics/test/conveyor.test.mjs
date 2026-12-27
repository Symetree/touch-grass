import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { KEYS, SPECIES, RESEARCH, PLANETS, ELEMENTS, RULES } from '../src/data.js'
import { WANTS } from '../src/routes.js'

const run = (sim, s) => { for (let i = 0; i < s * 10; i++) sim.step(0.1) }
const rich = (sim) => {
  sim.S.energy = 1e7
  for (const kind of ['el', 'drops']) for (const k in sim.S[kind]) sim.S[kind][k] = 1e5
}
// research, without the wait
const learn = (sim, ...ids) => ids.forEach((id) => { assert.ok(sim.research(id), id); sim.S.lab.left = 0; sim.step(0.1) })
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a}, not ${b}`)

// what a conveyor ship does before any upgrade: seconds over d planets, with the stops on the way, and there and back with those at both ends
const { ship: HOLD, shipHop: HOP, shipFuel: FUEL, shipStop: STOP, shipWait: WAIT } = RULES
const way = (d, { hop = HOP, tank = RULES.shipTank, stop = STOP } = {}) => d * hop + (Math.ceil(d / tank) - 1) * stop
const round = (d) => 2 * (way(d) + STOP)

// a run on the second planet, or a further one, with conveyor ships that you route yourself. They serve the first, where nothing waits yet
const away = (ships, at = 1) => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'bots', 'conveyor')
  sim.steer(false)
  for (let i = 0; i < ships; i++) assert.ok(sim.build('ship'))
  for (let p = 1; p <= at; p++) { assert.ok(sim.travel(p)); run(sim, RULES.trip + 1) }
  return { sim, S, depot: S.planets[0].depot }
}

// ---- flights, stops and fuel -----------------------------------------------------------------------------------------------

test('a conveyor ship stands for a second where it loads, on each planet it refuels on, and where it unloads', () => {
  const { sim, S, depot } = away(1, 3), had = S.grass.rye, log = []
  depot.grass.rye = HOLD
  for (let t = 0; t < 10 * (way(3) + 2 * STOP + 1); t++) {
    sim.step(0.1)
    const [f] = sim.flights(), where = f.up ? 'flying' : `on ${f.x}`
    if (log.at(-1)?.[0] !== where) log.push([where, 0])
    log.at(-1)[1] += 0.1
    if (log.length < 7) assert.equal(S.grass.rye, had) // (it is yours once it is unloaded)
  }
  assert.deepEqual(log.map(([where]) => where), ['on 0', 'flying', 'on 1', 'flying', 'on 2', 'flying', 'on 3', 'flying'])
  log.slice(0, 7).forEach(([where, time]) => near(time, where === 'flying' ? HOP : STOP, 0.11, where))
  assert.equal(S.grass.rye, had + HOLD)
})

test('the fuel for a flight is paid all at once where it lands, and shown by the second for as long as it flies', () => {
  const { sim, S, depot } = away(1, 2), paid = []
  S.tune.life = 0 // (nothing else takes energy)
  depot.grass.rye = HOLD
  let was = S.energy
  for (let t = 0; t < 10 * round(2) + 5; t++) {
    sim.step(0.1)
    const [f] = sim.flights()
    if (S.energy !== was) { paid.push([f.x, was - S.energy]); assert.equal(f.up, false) }
    assert.equal(f.use, f.up ? FUEL / HOP : 0)
    was = S.energy
  }
  assert.deepEqual(paid.map(([x]) => x), [1, 2, 1, 0])
  for (const [x, n] of paid) near(n, FUEL, 1e-3, `on ${x}`)
  depot.grass.rye = HOLD
  run(sim, STOP + HOP)
  near(S.rates['Conveyor ships'], -FUEL / HOP, 0.15 * (FUEL / HOP))
})

test('one that cannot pay for its fuel unloads all the same, and stays where it is until it can', () => {
  const { sim, S, depot } = away(1), had = S.grass.rye
  depot.grass.rye = 2 * HOLD
  run(sim, STOP + 2)
  S.tune.life = 0
  S.energy = 0
  run(sim, HOP - 2 + STOP + 0.5) // (in the air nothing stops it)
  assert.equal(S.grass.rye, had + HOLD)
  run(sim, 30)
  let [f] = sim.flights()
  assert.deepEqual([f.x, f.up, f.use], [1, false, 0])
  near(f.owed, FUEL, 1e-6)
  assert.ok(Math.abs(S.rates['Conveyor ships']) < 0.01)
  S.energy = FUEL / 4
  sim.step(0.1)
  ;[f] = sim.flights()
  near(f.owed, (3 * FUEL) / 4, 1e-6)
  assert.deepEqual([S.energy, f.up], [0, false])
  S.energy = FUEL
  sim.step(0.1)
  near(S.energy, FUEL / 4, 1e-6)
  assert.equal(sim.flights()[0].up, true)
  S.energy = 10 * FUEL
  run(sim, HOP + STOP + HOP + STOP + 0.5)
  assert.equal(S.grass.rye, had + 2 * HOLD)
})

test('a conveyor ship can be sent to any planet you have been to, and serves that one from then on', () => {
  const { sim, S, depot } = away(2, 2)
  assert.equal(sim.send(0, 3), false) // (not reached yet)
  assert.equal(sim.send(2, 1), false) // (there are two)
  assert.ok(sim.send(0, 1))
  assert.deepEqual(sim.flights().map((f) => [f.home, f.to, f.left]), [[1, 1, way(1)], [0, 0, 0]])
  depot.grass.rye = 1e5
  S.planets[1].depot.grass.sunwheat = 1e5
  const had = { ...S.grass }
  run(sim, 1.5 * round(2) + 2 * STOP) // (it had to fly there first; the other was there from the start, and has further to go)
  assert.deepEqual([S.grass.sunwheat - had.sunwheat, S.grass.rye - had.rye], [3 * HOLD, 2 * HOLD])
  assert.ok(sim.send(0, 2) && sim.send(1, 2)) // both to the planet you are on: what is mown there needs no ship
  run(sim, 2 * round(2))
  assert.deepEqual(sim.flights().map((f) => [f.x, f.left, f.hold]), [[2, 0, null], [2, 0, null]])
})

test('sent elsewhere, a conveyor ship with a load brings it to you first, and an empty one goes there from where it is', () => {
  const { sim, S, depot } = away(1, 2)
  depot.grass.rye = HOLD
  run(sim, 5)
  const had = S.grass.rye, { left } = sim.flights()[0]
  assert.ok(sim.send(0, 1))
  let [f] = sim.flights()
  assert.deepEqual([f.home, f.to, f.left], [1, 2, left])
  run(sim, left + STOP + 0.2)
  assert.equal(S.grass.rye, had + HOLD)
  ;[f] = sim.flights()
  assert.deepEqual([f.to, f.hold], [1, null])
  run(sim, HOP / 4)
  ;[f] = sim.flights()
  assert.ok(sim.send(0, 1)) // (where it is going anyway: that changes nothing)
  assert.equal(sim.flights()[0].left, f.left)
  assert.ok(sim.send(0, 0)) // on past there, with a stop
  assert.deepEqual([sim.flights()[0].to, sim.flights()[0].x], [0, f.x])
  near(sim.flights()[0].left, f.left + STOP + HOP, 1e-9)
  assert.ok(sim.send(0, 2)) // and round again
  near(sim.flights()[0].left, HOP - f.left, 1e-9)
  run(sim, HOP - f.left + 0.2)
  assert.deepEqual([sim.flights()[0].x, sim.flights()[0].up], [2, false])
})

test('a conveyor ship brings the harvest in loads, each when it said it would', () => {
  const { sim, S, depot } = away(1), more = HOLD / 2
  Object.assign(depot, { grass: { sunwheat: HOLD + more }, seeds: { rye: 7 }, drops: { root: 1 } })
  const had = { grass: S.grass.sunwheat, seeds: S.seeds.rye, root: S.drops.root }
  S.found = {}
  sim.step(0.1)
  const [f] = sim.flights()
  assert.deepEqual([f.home, f.to, f.up], [0, 1, false]) // loading
  near(f.left, STOP + HOP, 0.11)
  assert.deepEqual(f.hold, { grass: { sunwheat: HOLD }, seeds: { rye: 7 }, drops: { root: 1 } }) // seed and finds are light
  assert.equal(depot.grass.sunwheat, more)
  run(sim, f.left - 1)
  near(sim.flights()[0].left, 1, 0.11)
  near(sim.flights()[0].x, 1 - 1 / HOP, 0.02)
  run(sim, 1 + STOP - 0.3)
  assert.deepEqual([S.grass.sunwheat, S.seeds.rye, S.drops.root, S.found.rye], [had.grass, had.seeds, had.root, undefined])
  run(sim, 0.5)
  assert.deepEqual([S.grass.sunwheat, S.seeds.rye, S.drops.root, S.found.rye], [had.grass + HOLD, had.seeds + 7, had.root + 1, true])
  const [back] = sim.flights() // it turns back at once for the rest
  assert.deepEqual([back.to, back.hold], [0, null])
  near(back.left, HOP, 0.4)
  run(sim, round(1) + WAIT + 1)
  assert.equal(S.grass.sunwheat, had.grass + HOLD + more)
})

// how much of a grass is worth a few times the fuel to a planet and back
const worth = (k, d) => Math.ceil((RULES.shipWorth * 2 * d * FUEL) / SPECIES[k].fuel)

test('a conveyor ship leaves when it is full, or after a while with what there is, if that is worth a few times the fuel', () => {
  const { sim, S, depot } = away(2, 2), out = () => sim.flights().filter((f) => f.hold).length, n = worth('sunwheat', 2)
  assert.ok(n < HOLD / 2)
  run(sim, 60)
  assert.equal(out(), 0)
  assert.ok(Math.abs(S.rates['Conveyor ships'] ?? 0) < 1e-6) // (at home it uses no energy)
  depot.grass.sunwheat = n - 1
  run(sim, 3 * WAIT)
  assert.equal(out(), 0)
  depot.grass.sunwheat = n
  run(sim, WAIT - 1)
  assert.equal(out(), 0)
  run(sim, 1.2)
  assert.equal(out(), 1) // one is enough for that
  assert.equal(sim.flights().find((f) => f.hold).hold.grass.sunwheat, n)
  depot.grass.wild = HOLD
  sim.step(0.1)
  assert.equal(out(), 2)
  run(sim, STOP)
  assert.ok(sim.flights().every((f) => f.up))
})

test('sent somewhere by you, a conveyor ship brings a full hold from there whatever that is worth', () => {
  const { sim, depot } = away(1, 5)
  assert.ok(HOLD * SPECIES.wild.fuel < 10 * FUEL)
  depot.grass.wild = HOLD - 1
  run(sim, 2 * WAIT)
  assert.equal(sim.flights()[0].hold, null)
  depot.grass.wild = HOLD
  run(sim, 1)
  assert.equal(sim.flights()[0].hold.grass.wild, HOLD)
})

test('each conveyor ship brings one hold for every trip there and back, however much is waiting, and pays for each', () => {
  for (const [ships, at] of [[1, 1], [3, 1], [2, 3]]) {
    const { sim, S, depot } = away(ships, at), time = 12 * round(at)
    S.tune.life = 0
    depot.grass.rye = 1e6
    const had = S.grass.rye, energy = S.energy
    run(sim, time + 1)
    const trips = (S.grass.rye - had) / HOLD / ships
    near(trips, 12.5, 0.51, `${ships} over ${at}:`) // (the first starts where the grass is)
    near((energy - S.energy) / ships / (2 * at * FUEL), 12, 0.51, `${ships} over ${at}, fuel:`)
  }
})

test('a load under way follows the ship to its next planet, and waits there for it to land', () => {
  const { sim, S, depot } = away(1)
  depot.grass.rye = HOLD
  run(sim, STOP + HOP - 1) // nearly there
  const { x } = sim.flights()[0], had = S.grass.rye
  assert.ok(sim.travel(2))
  sim.step(0.1)
  let [f] = sim.flights()
  assert.equal(f.to, 2)
  near(f.x, x, 0.02) // (no leap across the map)
  near(f.left, RULES.trip, 0.2) // (it would be there sooner)
  run(sim, RULES.trip - 0.5)
  ;[f] = sim.flights()
  assert.deepEqual([S.grass.rye, f.x, f.up, sum(f.hold.grass)], [had, 2, false, HOLD])
  run(sim, 0.5 + STOP + 0.2)
  assert.equal(S.grass.rye, had + HOLD)
})

test('when the ship flies to the conveyor ship\'s own planet, a load under way turns round, and it stays there', () => {
  const { sim, S, depot } = away(1)
  depot.grass.rye = HOLD
  run(sim, 5)
  const had = S.grass.rye
  assert.ok(sim.travel(0))
  run(sim, RULES.trip + STOP + 0.2)
  assert.ok(S.grass.rye >= had + HOLD)
  run(sim, 30)
  const [f] = sim.flights()
  assert.deepEqual([f.x, f.left, f.hold], [0, 0, null])
  assert.ok(Math.abs(S.rates['Conveyor ships']) < 0.01)
})

// ---- upgrades --------------------------------------------------------------------------------------------------------------

const UPGRADES = Object.keys(RESEARCH).filter((id) => RESEARCH[id].group === 'Conveyor ships')

test('conveyor ships have upgrades of their own, once there are any to build', () => {
  assert.deepEqual(UPGRADES.sort(), ['shipburn', 'shipfuel', 'shiphold', 'shipspeed', 'shipstop', 'shiptank'])
  const sim = createSim()
  rich(sim)
  for (const id of UPGRADES) assert.equal(sim.research(id), false)
  learn(sim, 'bots', 'conveyor')
  for (const id of UPGRADES) for (let n = 0; n < RESEARCH[id].max; n++) learn(sim, id)
})

// one trip over d planets and back, with some of the research done: the seconds and the energy it takes, and the grass it brings
const trip = (research, d) => {
  const { sim, S, depot } = away(1, d), marks = []
  Object.assign(S.research, research)
  S.tune.life = 0
  depot.grass.rye = 1e6
  for (let was = S.grass.rye; marks.length < 2; was = S.grass.rye) {
    sim.step(0.1)
    if (S.grass.rye > was) marks.push({ t: S.t, energy: S.energy, grass: S.grass.rye })
  }
  const [a, b] = marks
  return { time: b.t - a.t, energy: a.energy - b.energy, grass: b.grass - a.grass }
}

test('each level of an upgrade makes a conveyor ship better at one thing, by as much as it says', () => {
  const plain = { time: round(3), energy: 6 * FUEL, grass: HOLD }
  const after = {
    shiphold: (n) => ({ grass: HOLD + n * RULES.shipUp }),
    shipspeed: (n) => ({ time: 2 * (way(3, { hop: HOP / (1 + n * RULES.shipHopUp) }) + STOP) }), // (sooner, for the same fuel)
    shiptank: (n) => ({ time: 2 * (way(3, { tank: RULES.shipTank + n * RULES.shipTankUp }) + STOP) }), // (fewer stops on the way)
    shipfuel: (n) => ({ energy: 6 * FUEL * (1 - n * RULES.shipFuelUp) }),
    shipstop: (n) => ({ time: 2 * (way(3, { stop: STOP - n * RULES.shipStopUp }) + STOP - n * RULES.shipStopUp) }),
  }
  const check = (id, n) => {
    const is = trip({ [id]: n }, 3), be = { ...plain, ...after[id]?.(n) }
    near(is.time, be.time, 0.25, `${id} ${n}, seconds:`)
    near(is.energy, be.energy, 1e-3, `${id} ${n}, energy:`)
    near(is.grass, be.grass, 1e-6, `${id} ${n}, grass:`)
  }
  check('none', 0)
  for (const id in after) for (const n of [1, RESEARCH[id].max]) {
    check(id, n)
    assert.notDeepEqual({ ...plain, ...after[id](n) }, plain, `${id} ${n}`)
  }
})

test('with grass burners a loaded ship refuels with a little of its grass, the poorest first, and an empty one with energy', () => {
  const { sim, S, depot } = away(1, 2), energy = (S.tune.life = 0, S.energy), had = { ...S.grass }
  S.research.shipburn = 1
  depot.grass = { rye: HOLD - 60, wild: 60 }
  run(sim, STOP + way(2) + STOP + 0.2)
  assert.equal(S.energy, energy)
  near(S.grass.rye - had.rye, HOLD - 60, 1e-6)
  near(S.grass.wild - had.wild, 60 - (2 * FUEL) / RULES.biofuel, 1e-6) // (as much energy as there is in biofuel)
  assert.ok(Math.abs(S.rates['Conveyor ships'] + FUEL / HOP) > 1) // (what it burns is not energy of yours)
  run(sim, way(2) + STOP)
  near(energy - S.energy, 2 * FUEL, 1e-3)
  depot.grass = { wild: 10 } // not enough: the rest is energy
  Object.assign(S.ships[0], { hold: { grass: { wild: 10 }, seeds: {}, drops: {} } })
  run(sim, STOP + way(2) + STOP + 0.5)
  near(S.grass.wild - had.wild, 60 - (2 * FUEL) / RULES.biofuel, 1e-6)
  near(energy - S.energy, 4 * FUEL - 10 * RULES.biofuel, 1e-3)
})

test('a conveyor ship lands when it said it would, whatever its upgrades, how far it is and wherever it turned round', () => {
  let seed = 3
  const any = (n) => (seed = (seed * 16807) % 2147483647) % n
  const { sim, S } = away(1, 5)
  for (const P of S.planets) P.g.fill(-1)
  for (let i = 0; i < 60; i++) {
    for (const id of UPGRADES) S.research[id] = any(RESEARCH[id].max + 1)
    sim.send(0, any(6))
    run(sim, any(12)) // under way, or there
    sim.send(0, any(6))
    const { left, to } = sim.flights()[0]
    let t = 0
    for (; sim.flights()[0].left > 1e-6 && t < 200; t += 0.1) sim.step(0.1)
    near(t, left, 0.15, `${i}:`)
    sim.step(0.1) // (it had only just left there)
    assert.deepEqual([sim.flights()[0].x, sim.flights()[0].up], [to, false])
  }
})

// ---- auto mode -------------------------------------------------------------------------------------------------------------

// the same, but routed by themselves, fetching `want` first; stock: what waits on each planet. You can be on another than the last one you reached
const auto = (ships, want, stock, at = 2, now = at) => {
  const { sim, S } = away(ships, at)
  if (now !== at) { assert.ok(sim.travel(now)); run(sim, RULES.trip + 1) }
  stock.forEach((grass, p) => Object.assign(S.planets[p].depot.grass, grass))
  sim.steer(true, want)
  return { sim, S }
}
const serving = (sim) => PLANETS.map((_, p) => sim.flights().filter((f) => f.home === p).length)

test('left to themselves, conveyor ships go where most waits for them, and nowhere for next to nothing', () => {
  assert.equal(createSim().S.auto, true)
  const little = worth('sunwheat', 2), { sim, S } = auto(3, 'grass', [{ sunwheat: little }, { rye: 2 * HOLD }])
  assert.deepEqual(serving(sim).slice(0, 3), [1, 2, 0]) // (two take all there is on one, and one what little there is on the other)
  assert.equal(sim.send(0, 0), false) // (they are routed for you)
  const had = { ...S.grass }
  run(sim, 100)
  assert.deepEqual([S.grass.sunwheat - had.sunwheat, S.grass.rye - had.rye], [little, 2 * HOLD])
  S.planets[0].depot.grass.sunwheat = little - 1
  run(sim, 60)
  assert.equal(S.planets[0].depot.grass.sunwheat, little - 1)
  assert.ok(sim.flights().every((f) => !f.left && !f.hold))
  assert.ok(Math.abs(S.rates['Conveyor ships']) < 1e-6)
  S.planets[0].depot.grass.sunwheat += 1
  run(sim, round(2) + WAIT + 2)
  assert.equal(S.grass.sunwheat - had.sunwheat, 2 * little)
})

test('of planets with as much on them, a ship that has unloaded goes to the nearest one, unless what you want is on another', () => {
  const lots = 20 * HOLD, next = (want, stock) => { const { sim } = auto(2, want, stock, 3); run(sim, STOP + way(3) + STOP + 1); return serving(sim).slice(0, 4) }
  assert.deepEqual(next('grass', [{ rye: lots }, { rye: lots }, { rye: lots }]), [0, 0, 2, 0])
  assert.deepEqual(next('rye', [{ rye: lots }, {}, { clover: lots }]), [2, 0, 0, 0])
})

test('left to themselves they leave a full hold where it is if there is less energy in it than the flight takes, unless you want it', () => {
  const far = 1 + Math.ceil(HOLD / (2 * FUEL)), sent = (want, biofuel = 0) => { const { sim, S } = auto(1, want, [], Math.min(far, 5)); S.research.biofuel = biofuel; S.planets[0].depot.grass.wild = HOLD; run(sim, 2); return !!sim.flights()[0].hold }
  assert.deepEqual([sent('grass'), sent('energy'), sent('wild')], [false, false, true])
  assert.equal(sent('grass', 1), true) // (there is more in it by then)
})

test('the grass or the element you want most is fetched first, by as many ships as it takes, and the rest bring what else there is', () => {
  const lots = 20 * HOLD
  for (const [want, stock, first] of [
    ['clover', [{ rye: lots }, { clover: 2 * HOLD, sunwheat: 30 }], [2, 2, 0]],
    ['rye', [{ rye: lots }, { clover: 2 * HOLD, sunwheat: 30 }], [4, 0, 0]],
    ['Nc', [{ rye: lots }, { duskbloom: HOLD }], [3, 1, 0]], // (other grasses have ten times as much of it, but none is there)
    ['Si', [{ rye: lots }, { clover: lots }], [4, 0, 0]],
    ['Fe', [{ rye: lots }, { clover: lots }], [0, 4, 0]],
    ['energy', [{ wild: lots }, { sunwheat: 3 * HOLD }], [1, 3, 0]],
  ]) assert.deepEqual(serving(auto(4, want, stock).sim).slice(0, 3), first, want)
})

test('a grass with more of the element you want does not hold back the others once there is next to nothing of it', () => {
  const { sim, S } = auto(1, 'Nc', [{ duskbloom: 120, halflight: 3 }, { sunwheat: HOLD }])
  S.planets[0].mown.halflight = 1e-4 // (what is left of its bots' pace a while after the last of it)
  sim.steer(true, 'Nc')
  assert.deepEqual(serving(sim).slice(0, 2), [1, 0])
  const had = S.grass.halflight
  run(sim, round(2) + WAIT + 1)
  assert.equal(S.grass.halflight - had, 3) // (it comes along all the same)
})

test('a ship that is on a planet takes a fair load along before it flies to where there is more, but not a small one', () => {
  const first = (rye) => serving(auto(1, 'grass', [{ rye }, {}, { sunwheat: 20 * HOLD }], 2, 1).sim).slice(0, 3)
  assert.deepEqual([first(0.6 * HOLD), first(0.3 * HOLD)], [[1, 0, 0], [0, 0, 1]])
})

test('a hold takes what you want most first, and fills up with the best of the rest', () => {
  const load = (want, grass) => { const { sim } = auto(1, want, [grass]); run(sim, 1); return sim.flights()[0].hold.grass }
  const some = { rye: 300, clover: 100, wild: 500, dawnbrome: 20 }
  assert.deepEqual(load('clover', some), { clover: 100, dawnbrome: 20, rye: HOLD - 120 })
  assert.deepEqual(load('Si', some), { rye: 300, dawnbrome: 20, clover: HOLD - 320 })
  assert.deepEqual(load('energy', { fescue: 300, clover: 100, wild: 500, dawnbrome: 20 }), { dawnbrome: 20, clover: 100, fescue: HOLD - 120 })
})

test('wanting something else sends the empty ships there at once, and the loaded ones once they have brought their load', () => {
  const lots = 20 * HOLD, { sim, S } = auto(2, 'rye', [{ rye: lots }, {}, { clover: lots }], 2, 1), had = S.grass.rye
  const say = () => sim.flights().map((f) => `${f.hold ? Object.keys(f.hold.grass) : 'empty'} to ${f.to}`)
  run(sim, STOP + 2)
  sim.steer(true, 'clover')
  assert.deepEqual(say(), ['rye to 1', 'rye to 1'])
  run(sim, HOP + 1)
  assert.equal(S.grass.rye, had + 2 * HOLD)
  assert.deepEqual(say(), ['empty to 2', 'empty to 2'])
  const [{ x }] = sim.flights()
  sim.steer(true, 'rye')
  assert.deepEqual(say(), ['empty to 0', 'empty to 0'])
  near(sim.flights()[0].left, x * HOP + STOP, 1e-9) // (they turn round, and stop where you are to refuel)
  sim.steer(false) // and now they are yours: each stays with the planet it has
  run(sim, 6 * round(1))
  assert.deepEqual(serving(sim).slice(0, 3), [2, 0, 0])
  assert.ok(sim.send(0, 1))
})

test('conveyor ships bring what bots mow on a planet soon after you have left it, without being told to', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'bots', 'conveyor')
  for (const id of ['mower', 'mower', 'mower', 'ship', 'ship']) assert.ok(sim.build(id))
  run(sim, 30)
  assert.ok(sum(S.planets[0].mown) > 1) // (what they mow a second)
  assert.ok(sim.flights().every((f) => !f.left && f.home === 0)) // (you are there yourself)
  sim.travel(1)
  const had = sum(S.grass)
  run(sim, 60)
  assert.ok(sum(S.grass) - had > 200, `${sum(S.grass) - had}`)
})

test('routed by themselves they bring as much of what you want as the best fixed route could, whatever you want', () => {
  const count = (k, want) => (want === 'grass' ? 1 : want === 'energy' ? SPECIES[k].fuel : ELEMENTS[want] ? SPECIES[k].el[want] ?? 0 : +(want === k))
  const fill = (farm, n, d, want) => { // what n ships that serve one farm for good, d planets away, bring from it a second, if they pick well
    let room = (n * HOLD) / round(d)
    return Object.entries(farm).sort((a, b) => count(b[0], want) - count(a[0], want)).reduce((v, [k, f]) => { const t = Math.min(room, f); room -= t; return v + t * count(k, want) }, 0)
  }
  const routes = (n, m) => (m === 1 ? [[n]] : Array.from({ length: n + 1 }, (_, a) => routes(n - a, m - 1).map((r) => [a, ...r])).flat())
  for (const [ships, want, farms] of [
    [4, 'grass', [{ rye: 12 }, { clover: 9, fescue: 5 }, { bamboo: 14 }]],
    [5, 'clover', [{ rye: 30 }, { clover: 9, fescue: 25 }, { bamboo: 20 }]],
    [6, 'Ti', [{ rye: 30 }, { moonfescue: 14, sunwheat: 10 }, { stormgrass: 6, snowbend: 12 }]],
    [3, 'energy', [{ rye: 30 }, { stormgrass: 6 }, { barley: 10 }]],
  ]) {
    const { sim, S } = auto(ships, want, [], 3)
    for (const P of S.planets) if (P) P.g.fill(-1)
    const go = (s) => { for (let t = 0; t < s * 5; t++) { farms.forEach((farm, p) => { const { depot } = S.planets[p]; S.planets[p].mown = farm; for (const k in farm) depot.grass[k] = (depot.grass[k] ?? 0) + farm[k] / 5 }); sim.step(0.2) } }
    go(200)
    const had = { ...S.grass }, time = 900
    go(time)
    const got = KEYS.reduce((v, k) => v + ((S.grass[k] - had[k]) / time) * count(k, want), 0)
    const best = Math.max(...routes(ships, 3).map((r) => r.reduce((v, n, p) => v + fill(farms[p], n, 3 - p, want), 0)))
    assert.ok(got > 0.95 * best, `${want}: ${got.toFixed(1)} of ${best.toFixed(1)}`)
  }
})

test('nothing is lost, however often conveyor ships are sent elsewhere, wherever you fly and whatever is researched', () => {
  const { sim, S } = auto(4, 'grass', []), all = () => ['grass', 'seeds'].map((kind) => sum(S[kind]) + sum(S.planets.map((P) => (P ? sum(P.depot[kind]) : 0))) + sum(S.ships.map((s) => (s.hold ? sum(s.hold[kind]) : 0))))
  let seed = 7
  const any = (n) => (seed = (seed * 16807) % 2147483647) % n
  for (const P of S.planets) if (P) P.g.fill(-1)
  const had = all()
  let mown = 0
  for (let i = 0; i < 300; i++) {
    const k = KEYS[any(KEYS.length)], n = any(400), { depot } = S.planets[any(3)], up = UPGRADES[any(UPGRADES.length)]
    depot.grass[k] = (depot.grass[k] ?? 0) + n
    depot.seeds[k] = (depot.seeds[k] ?? 0) + n
    mown += n
    if (!any(3)) sim.steer(!any(2), WANTS[any(WANTS.length)])
    if (!any(3)) sim.send(any(4), any(3))
    if (!any(12)) sim.travel(any(3))
    if (up !== 'shipburn' && S.research[up] < RESEARCH[up].max && !any(9)) S.research[up]++
    run(sim, any(8))
    for (const s of sim.flights()) assert.ok(s.x >= 0 && s.x <= 2 && s.left >= 0 && s.stop >= 0 && s.owed >= 0 && S.planets[s.home] && (s.up || Number.isInteger(s.x)) && (!s.hold || sum(s.hold.grass) <= HOLD + RULES.shipUp * S.research.shiphold + 1e-6))
  }
  all().forEach((n, i) => near(n - had[i], mown, 1e-3))
})

// ---- saved runs ------------------------------------------------------------------------------------------------------------

test('conveyor ships under way are saved, and so is who routes them', () => {
  const { sim, depot } = away(3, 2)
  depot.grass.rye = HOLD
  sim.send(1, 1)
  run(sim, 5)
  const again = createSim({ saved: sim.pack() })
  assert.deepEqual(again.flights(), sim.flights())
  assert.deepEqual([again.S.auto, again.S.want], [false, sim.S.want])
  run(sim, HOP); run(again, HOP)
  assert.deepEqual(again.flights(), sim.flights())
})

test('a run from when they flew to any planet in the same time opens with all of them where they were, and they fly on', () => {
  const { sim, S, depot } = away(3, 2)
  depot.grass.rye = HOLD
  sim.send(1, 1)
  run(sim, 5)
  const old = (ships) => { // the run as it was saved then: only the seconds were known, and nothing of stops or fuel
    const d = JSON.parse(sim.pack())
    d.ships = d.ships.map(({ home, x, hold, from, wait }, i) => ({ home, x, hold, from, wait, left: [9, 4, 0][i] }))
    for (const id of UPGRADES) delete d.research[id]
    return createSim({ saved: JSON.stringify(ships ? ships(d) : d) })
  }
  const same = (a, b) => assert.deepEqual(a.flights().map(({ home, to, x, up, hold }) => ({ home, to, x, up, hold })), b.flights().map(({ home, to, x, up, hold }) => ({ home, to, x, up, hold })))
  same(old(), sim)
  // before that, ships belonged to their planet, and at first only their number was known; and there was no auto mode
  const older = (ships) => (d) => { d.planets.forEach((P, p) => { if (P) { P.ships = ships(d.ships.filter((s) => s.home === p).map(({ home, ...s }) => s)); delete P.mown } }); for (const k of ['ships', 'auto', 'want']) delete d[k]; return d }
  assert.deepEqual(old(older((list) => list)).flights().map((f) => [f.home, f.x, f.up]), [[0, sim.flights()[0].x, true], [0, 0, false], [1, sim.flights()[1].x, true]])
  assert.deepEqual([old(older((list) => list)).S.auto, old(older(() => [])).S.auto], [false, true])
  assert.deepEqual(old(older((list) => list.length)).flights().map((f) => [f.home, f.x, f.up, f.hold]), [[0, 0, false, null], [0, 0, false, null], [1, 1, false, null]])
  const o = old(), had = o.S.grass.rye
  run(o, way(2) + STOP)
  assert.equal(o.S.grass.rye, had + HOLD)
  assert.ok(o.S.energy < S.energy) // (and it has paid for its fuel since)
})
