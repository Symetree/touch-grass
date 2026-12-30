import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { SPECIES, RESEARCH, SHIPS, ELEMENTS, RULES } from '../src/data.js'
import { SHIP, CARGO, specs, size, empty, amount, free, mine, spot, doing } from '../src/routes.js'
import { craft } from '../src/fleet.js'
import { hand } from '../src/crew.js'
import { run, until, sum, near, HOLD, HOP, FUEL, SUN, HAUL, DRIVE, PUMP, LAP, away, rovers, HOME, there, flying, done, noFields } from './away.mjs'

// ---- docked and in the air --------------------------------------------------------------------------------------------------

test('a conveyor ship is loaded where its trip begins, refuelled at a port on each planet on the way, and unloaded at your ship', () => {
  const { sim, S, P } = away(1, 3), had = S.grass.rye, log = []
  P.grass.rye = HOLD
  sim.order(0, HOME)
  until(sim, () => {
    const s = S.ships[0], what = `${doing(S, s)} ${s.up ? 'to' : 'at'} ${s.dock}`
    if (log.at(-1)?.[0] !== what) log.push([what, 0])
    log.at(-1)[1] += 0.1
    return S.grass.rye === had + HOLD
  })
  const all = log.filter(([, t]) => t > 5), loads = Math.ceil(HOLD / HAUL / 3) // (it takes a moment until it leaves)
  assert.deepEqual(all.map(([what]) => what), ['load at 0', 'fly to 1', 'fuel at 1', 'fly to 2', 'fuel at 2', 'fly to -1', 'unload at -1'])
  near(all[0][1], loads * LAP, LAP)
  for (const i of [1, 3, 5]) near(all[i][1], HOP, 0.3)
  for (const i of [2, 4]) near(all[i][1], DRIVE / 2 + FUEL / PUMP, 5)
  near(all[6][1], loads * LAP + FUEL / PUMP / 3, LAP) // (one of the three bots refuels it meanwhile)
})

test('nothing is on board before a utility bot has brought it: the hold fills load by load, and so it is emptied', () => {
  const { sim, S, P } = away(1, 1, { bots: 1 }), s = S.ships[0], had = S.grass.rye
  P.grass.rye = HOLD
  sim.order(0, HOME)
  run(sim, LAP / 2)
  assert.deepEqual([P.grass.rye, s.hold.grass.rye ?? 0, P.bots.utility[0].load.grass.rye], [HOLD - HAUL, 0, HAUL]) // (it has left the store, and is not there yet)
  let was = 0
  for (let n = 1; n < 5; n++) { until(sim, () => size(s.hold) > was, LAP + 1); was = n * HAUL; assert.equal(s.hold.grass.rye, was) }
  until(sim, flying(S, 0))
  assert.deepEqual([s.hold.grass.rye, P.grass.rye], [HOLD, 0])
  until(sim, there(S, 0, SHIP))
  assert.equal(S.grass.rye, had)
  run(sim, 2.5 * LAP)
  assert.deepEqual([S.grass.rye - had, s.hold.grass.rye], [2 * HAUL, HOLD - 3 * HAUL])
})

test('more utility bots load a ship sooner, up to as many as can work on one of its kind at a time', () => {
  const time = (kind, bots) => { const { sim, S, P } = away([kind], 1, { bots }); P.grass.rye = 1e5; sim.order(0, HOME); return until(sim, flying(S, 0)) }
  for (const kind of ['ship', 'tanker']) {
    const one = time(kind, 1), { crew } = SHIPS[kind]
    near(one / time(kind, 2), 2, 0.2, kind)
    near(one / time(kind, crew), crew, 0.12 * crew, kind)
    near(time(kind, 3 * crew), time(kind, 2 * crew), 0.5, kind)
  }
})

test('the fuel for its next flight runs into its tank from the energy where it is docked, for as long as that takes', () => {
  const { sim, S, P, Q } = away(1, 1), s = S.ships[0], had = P.energy
  P.grass.rye = HOLD
  s.fuel = 0
  sim.order(0, HOME)
  let was = 0, most = 0
  const time = until(sim, () => { most = Math.max(most, s.fuel - was); was = s.fuel; return s.fuel >= FUEL - 1e-6 })
  near(time, DRIVE + FUEL / (PUMP + SUN), 1.5) // (its own cells help a little)
  near(most, (PUMP + SUN) * 0.1, 1e-6) // (never faster than that)
  until(sim, () => P.bots.utility.every((b) => b.job?.task !== 'fuel')) // (what it had too much of is back in the silos)
  near(had - P.energy, FUEL - time * SUN, 0.5)
  until(sim, there(S, 0, SHIP))
  near(s.fuel, 0, 0.3)
  const { energy } = S
  run(sim, 60) // and at your ship from yours
  near(energy - S.energy, FUEL, 60 * SUN)
  assert.equal(Q.energy, RULES.spare * sim.capacity(1))
})

test('where there is no energy its own cells fill the tank, or the energy that it brings, so that it is never stuck', () => {
  const { sim, S, P } = away(1, 2)
  P.grass.rye = HOLD
  sim.order(0, HOME)
  until(sim, flying(S, 0))
  S.planets[1].energy = 0
  until(sim, there(S, 0, 1))
  near(until(sim, flying(S, 0)), FUEL / SUN, 1)
  assert.equal(S.planets[1].energy, 0)
  // with energy on board it takes that
  const b = away(1, 2), s = b.S.ships[0]
  b.P.energy = b.sim.capacity(0)
  b.sim.order(0, { ...HOME, what: 'energy' })
  until(b.sim, flying(b.S, 0))
  const { energy } = s.hold
  b.S.planets[1].energy = 0
  until(b.sim, there(b.S, 0, 1))
  near(until(b.sim, flying(b.S, 0)), FUEL / (PUMP + SUN), 1)
  near(energy - s.hold.energy, (FUEL * PUMP) / (PUMP + SUN), 20)
})

test('what bots need to go on themselves is not used to refuel ships', () => {
  const { sim, S, P } = away(1, 1), low = RULES.low * sim.capacity(0)
  P.energy = low + 100
  S.ships[0].fuel = 0
  run(sim, 60)
  near(P.energy, low, PUMP * 2 + 1)
})

test('a conveyor ship lands when it said it would, whatever its kind and its upgrades', () => {
  let seed = 3
  const any = (n) => (seed = (seed * 16807) % 2147483647) % n
  const kinds = Object.keys(SHIPS), { sim, S } = away(kinds, 4, { ports: kinds.length, silos: 6 })
  noFields(S)
  for (let i = 0; i < 40; i++) {
    for (const P of S.planets) if (P) P.energy = 1e6
    for (const id of ['shipspeed', 'shipfuel', 'shiptank', 'shipstop']) S.research[id] = any(RESEARCH[id].max + 1)
    const n = i % kinds.length, to = (S.ships[n].dock + 1 + any(3)) % 4
    S.ships[n].fuel = 0 // (or it could have some left from when it had a bigger tank)
    sim.order(n, { from: to, to: (to + 1) % 4, mode: 'repeat' })
    until(sim, () => S.ships[n].up || S.ships[n].dock === to)
    if (!S.ships[n].up) continue
    const { left } = sim.flights()[n]
    let t = 0
    while (S.ships[n].up) { const dt = left - t > 2 ? 1 : 0.1; sim.step(dt); t += dt; assert.ok(t < left + 60) } // (in big steps until it is nearly there)
    near(t, left, 0.2, `${i}, ${kinds[n]}:`)
  }
})

test('it only flies as far as one tank takes it, so without ports on the way it cannot get there, and says so', () => {
  const { sim, S, P } = away(1, 3)
  P.grass.rye = 1e5
  S.planets[2].built.port = 0
  sim.order(0, HOME)
  run(sim, 300)
  assert.deepEqual([S.ships[0].up, S.ships[0].dock, doing(S, S.ships[0])], [false, 0, 'lost'])
  S.research.shiptank = 1 // (over that one)
  until(sim, there(S, 0, SHIP), 500)
  S.ships[0].hold = null
  S.ships[0].dock = 0
  S.planets[1].built.port = 0
  S.ships.push(craft('sailer', 0, 0, 0, false))
  sim.order(1, HOME)
  until(sim, there(S, 1, SHIP)) // (one that needs no fuel gets anywhere)
})

test('it stops rather on a planet that is not short of energy itself, and where a port is free', () => {
  const stop = (change) => { const { sim, S, P } = away(2, 4, { ports: 1 }); S.research.shiptank = 2; P.grass.rye = HOLD; change(S); sim.order(0, HOME); until(sim, flying(S, 0)); return S.ships[0].dock }
  assert.equal(stop(() => {}), 3) // (as far as it gets)
  assert.equal(stop((S) => { S.planets[3].energy = 100 }), 2)
  assert.equal(stop((S) => { S.ships[1].dock = 3 }), 2)
  assert.equal(stop((S) => { S.ships[1].dock = 3; S.planets[2].energy = S.planets[1].energy = 100 }), 2)
})

// ---- docking ports ---------------------------------------------------------------------------------------------------------

test('it stays docked until a port is free where it is going, and that one is kept for it', () => {
  const { sim, S, P } = away(3, 2, { ports: 1 }), [a, b, c] = S.ships
  P.grass.rye = P.grass.clover = 1e5
  c.dock = 1; c.x = 1 // (stands by there)
  sim.order(0, { from: 0, to: 1, what: 'rye', mode: 'repeat' })
  sim.order(1, { from: 0, to: 1, what: 'clover', mode: 'repeat' })
  run(sim, 300)
  assert.deepEqual([a, b].map((s) => [s.up, s.dock, doing(S, s)]), [[false, 0, 'dock'], [false, 0, 'dock']])
  c.dock = 2; c.x = 2
  run(sim, 0.2)
  assert.deepEqual([a.up, b.up, free(S, 1)], [true, false, 0]) // (taken from when it leaves)
  run(sim, HOP - 5)
  assert.equal(b.up, false)
  until(sim, there(S, 0, 1))
  assert.equal(b.up, false) // (still taken, for as long as it is there)
})

test('there are never more ships at a place than it has docks, and two can dock at your own', () => {
  const { sim, S, P } = away(6, 1, { ports: 2 })
  P.grass.rye = 1e6
  S.ships.forEach((_, i) => sim.order(i, HOME))
  let most = 0
  for (let i = 0; i < 15000; i++) { sim.step(0.1); most = Math.max(most, S.ships.filter((s) => s.dock === SHIP).length); assert.ok(free(S, SHIP) >= 0 && free(S, 1) >= 0 && free(S, 0) >= 0) }
  assert.equal(most, RULES.berths)
  assert.ok(S.grass.rye > 6 * HOLD)
})

test('where every dock is taken ships change places, all the way round, so that they never block each other', () => {
  const { sim, S } = away(3, 3), goods = ['rye', 'clover', 'wild']
  S.planets.forEach((P, p) => { if (P) P.built.port = p < 3 ? 1 : 0 })
  S.ships.forEach((s, i) => { s.dock = s.x = i; S.planets[i].grass[goods[i]] = HOLD; sim.order(i, { from: i, to: (i + 1) % 3, what: goods[i], mode: 'once' }) })
  S.research.shiptank = 1
  until(sim, () => S.ships.every((s) => s.plan.mode === 'off'), 1000)
  run(sim, DRIVE)
  goods.forEach((k, i) => assert.equal(S.planets[(i + 1) % 3].grass[k], HOLD))
  assert.deepEqual(S.ships.map((s) => s.dock), [1, 2, 0])
})

test('one on auto that has nothing to do makes room for another; one that you have told to stand by does not', () => {
  for (const auto of [true, false]) {
    const { sim, S, P } = away(2, 1, { ports: 1 }), [a, b] = S.ships
    b.dock = b.x = 1
    b.auto = auto
    P.built.port = 1
    P.grass.rye = HOLD
    S.planets[1].bots.utility = [] // (so that there is nothing for it there)
    sim.order(0, { from: 0, to: 1, what: 'rye', mode: 'repeat' })
    run(sim, 150)
    assert.deepEqual([a.dock, b.dock], auto ? [1, 0] : [0, 1])
  }
})

test('conveyor ships docked at yours travel along with it, and are loaded and unloaded on the way', () => {
  const { sim, S, P } = away(1, 1), had = S.grass.rye
  P.grass.rye = HOLD
  sim.order(0, HOME)
  until(sim, there(S, 0, SHIP))
  assert.ok(sim.travel(3) || sim.travel(2))
  run(sim, 30)
  assert.ok(S.travel && S.grass.rye > had)
  near(S.ships[0].x, mine(S), 1e-9)
  assert.ok(mine(S) > 1.2 && mine(S) < 1.3)
  until(sim, () => !S.travel)
  assert.deepEqual([S.ships[0].x, S.ships[0].dock, S.grass.rye], [2, SHIP, had + HOLD])
})

test('a load for you that is under way when you leave follows, and docks where it catches up with you', () => {
  for (const speed of [0, 6]) {
    const { sim, S, P } = away(1, 1), had = S.grass.rye
    S.research.shipspeed = speed
    P.grass.rye = specs(S, 'ship').hold
    sim.order(0, HOME)
    until(sim, flying(S, 0))
    run(sim, 10)
    assert.ok(sim.travel(2))
    sim.step(0.1)
    const { left } = sim.flights()[0], time = until(sim, there(S, 0, SHIP))
    near(time, left, 0.3)
    assert.equal(!!S.travel, speed > 0) // (one that is no faster than you is there after you have landed)
    until(sim, () => S.grass.rye === had + specs(S, 'ship').hold)
  }
})

// ---- by hand ---------------------------------------------------------------------------------------------------------------

test('without utility bots nobody loads, refuels or unloads a ship: that you do by hand, all of it at once', () => {
  const { sim, S, P } = away(1, 1, { bots: 0 }), s = S.ships[0], had = S.grass.rye
  P.grass.rye = 1e4
  s.fuel = 0
  sim.dev(true); sim.travel(0); sim.dev(false)
  assert.ok(!sim.hand(0, 'load')) // (it does not know what)
  sim.order(0, { from: 0, to: 1, what: 'rye', mode: 'once' })
  run(sim, 30)
  assert.deepEqual([size(s.hold), doing(S, s), Math.round(s.fuel)], [0, 'load', 30 * SUN])
  assert.ok(sim.hand(0, 'load', true) && !sim.hand(0, 'unload', true)) // (only asking changes nothing)
  assert.equal(size(s.hold), 0)
  assert.ok(sim.hand(0, 'load'))
  assert.deepEqual([s.hold.grass.rye, P.grass.rye], [HOLD, 1e4 - HOLD])
  const { energy } = P
  assert.ok(sim.hand(0, 'fuel'))
  near(energy - P.energy, FUEL - 30 * SUN, 1)
  assert.ok(!sim.hand(0, 'fuel') && !sim.hand(0, 'load'))
  run(sim, 0.2)
  assert.ok(s.up && !sim.hand(0, 'fuel')) // off it goes, and is out of reach
  until(sim, there(S, 0, 1))
  assert.ok(!sim.hand(0, 'unload')) // (you are not there)
  sim.dev(true); sim.travel(1); sim.dev(false)
  assert.ok(sim.hand(0, 'unload'))
  assert.equal(S.planets[1].grass.rye, HOLD)
  run(sim, 0.2)
  assert.deepEqual([s.hold, s.plan.mode, S.grass.rye], [null, 'off', had])
})

test('you can do that for ships docked at your own too, and it leaves with what there was to load', () => {
  const { sim, S } = away(1, 1, { bots: 0 }), s = S.ships[0]
  s.dock = SHIP; s.x = 1
  S.el.Ti = 700
  sim.order(0, { from: SHIP, to: 0, what: 'Ti', mode: 'once' })
  run(sim, 1)
  assert.ok(sim.hand(0, 'load'))
  assert.deepEqual([s.hold.el.Ti, S.el.Ti], [700 - RULES.keep.el, RULES.keep.el])
  run(sim, 0.2)
  assert.ok(s.up)
})

// ---- trips that you set ----------------------------------------------------------------------------------------------------

test('you say from where to where, with what, and whether over and over or once; after that it stands by', () => {
  const { sim, S, P } = away(2, 2, { ports: 2 }), had = { ...S.grass }
  Object.assign(P.grass, { rye: 1e5, clover: 1e5 })
  sim.order(0, { ...HOME, what: 'rye' })
  sim.order(1, { ...HOME, what: 'clover', mode: 'once' })
  until(sim, () => S.grass.rye - had.rye >= 2 * HOLD)
  assert.equal(S.grass.clover - had.clover, HOLD)
  assert.deepEqual([S.ships[1].plan.mode, doing(S, S.ships[1]), S.ships[1].dock], ['off', 'idle', SHIP])
  sim.order(1, { mode: 'once' }) // once again: it makes that trip once more
  done(sim, 1)
  assert.equal(S.grass.clover - had.clover, 2 * HOLD)
})

test('told something else, it brings its load first where that was going, and an empty one lands before it goes on', () => {
  const { sim, S, P } = away(1, 2), s = S.ships[0], had = { ...S.grass }
  Object.assign(P.grass, { rye: 1e5, clover: 1e5 })
  sim.order(0, { ...HOME, what: 'rye' })
  until(sim, flying(S, 0))
  sim.order(0, { what: 'clover', mode: 'once' }) // (this trip is still to be made once the rye is there)
  until(sim, () => S.grass.rye - had.rye === HOLD)
  assert.equal(s.plan.mode, 'once')
  until(sim, flying(S, 0))
  assert.equal(s.dock, 1)
  sim.order(0, { from: 2, to: 0, what: 'Ti' })
  assert.deepEqual([s.up, s.dock], [true, 1])
  until(sim, there(S, 0, 1))
  until(sim, flying(S, 0))
  assert.equal(s.dock, 2)
})

test('told something else while it is being loaded, what is on board and on the way to it goes back first', () => {
  const { sim, S, P } = away(1, 1), s = S.ships[0], all = () => P.grass.rye + (s.hold?.grass.rye ?? 0) + sum(P.bots.utility.map((b) => b.load?.grass.rye ?? 0))
  Object.assign(P.grass, { rye: 2 * HOLD, clover: 2 * HOLD })
  sim.order(0, { ...HOME, what: 'rye' })
  run(sim, 4.2 * LAP)
  assert.ok(s.hold.grass.rye > 0 && s.loading)
  sim.order(0, { what: 'clover' })
  for (let i = 0; i < 300; i++) { sim.step(0.1); assert.equal(all(), 2 * HOLD) }
  until(sim, flying(S, 0))
  assert.deepEqual([P.grass.rye, s.hold.grass], [2 * HOLD, { clover: HOLD }])
  // the same if it is to stand by
  const b = away(1, 1)
  b.P.grass.rye = 2 * HOLD
  b.sim.order(0, HOME)
  run(b.sim, 4.2 * LAP)
  b.sim.order(0, { mode: 'off' })
  run(b.sim, 10 * LAP)
  assert.deepEqual([b.P.grass.rye, b.S.ships[0].hold, doing(b.S, b.S.ships[0])], [2 * HOLD, null, 'idle'])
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
  const cargo = { energy: [5000], grass: [3000, 'bamboo'], el: [2000, 'Ti'], fertilizer: [2500], seeds: [900, 'wild'] }
  for (const [kind, [n, key]] of Object.entries(cargo)) {
    const { sim, S, P } = away(1, 2, { silos: 6 }), to = S.planets[1]
    to.built.seedbank = 1 // (for the room there)
    if (kind === 'energy') { P.energy = RULES.low * sim.capacity(0) + n; to.energy = 0 } else if (key) P[kind][key] = n; else P[kind] = n
    const had = amount(to, kind, key)
    sim.order(0, { from: 0, to: 1, what: kind, mode: 'once' })
    done(sim, 0)
    near(amount(to, kind, key) - had, n, kind === 'energy' ? 2 * FUEL : 1e-6, kind)
  }
  const { sim, S, P } = away(1, 1)
  S.el.Nc = 1e4
  sim.order(0, { from: SHIP, to: 0, what: 'Nc', mode: 'once' })
  done(sim, 0)
  assert.equal(P.el.Nc, HOLD)
  assert.deepEqual(CARGO.filter((what) => !['any', 'energy', 'grass', 'el', 'fertilizer', 'seeds'].includes(what) && !SPECIES[what] && !ELEMENTS[what]), [])
})

test('it leaves with a full hold, or after a while with what there is, if that is worth a few times the fuel', () => {
  const n = Math.ceil((RULES.shipWorth * 4 * FUEL) / SPECIES.sunwheat.fuel), { wait } = specs(createSim().S, 'ship')
  assert.ok(n < HOLD / 2)
  const { sim, S, P } = away(1, 2)
  sim.order(0, { ...HOME, what: 'grass' })
  P.grass.sunwheat = n - 1
  run(sim, 4 * wait)
  assert.deepEqual([S.ships[0].up, doing(S, S.ships[0])], [false, 'wait'])
  P.grass.sunwheat += 1
  until(sim, flying(S, 0), wait)
  assert.equal(S.ships[0].hold.grass.sunwheat, n)
  // on the way there it does not wait for long, but it does wait
  const b = away(1, 2)
  b.sim.order(0, { ...HOME, what: 'grass' })
  b.P.grass.sunwheat = n
  const time = until(b.sim, flying(b.S, 0))
  assert.ok(time > wait && time < wait + 6 * LAP, `${time}`)
  // full it goes at once, whatever that is worth, and on a trip that you want made once with whatever there is
  const c = away(2, 5, { ports: 2 })
  c.P.grass.wild = HOLD
  c.sim.order(0, { ...HOME, what: 'wild' })
  until(c.sim, flying(c.S, 0), 15 * LAP)
  c.P.grass.clover = 3
  c.sim.order(1, { ...HOME, what: 'clover', mode: 'once' })
  until(c.sim, flying(c.S, 1), 2 * wait)
  assert.equal(c.S.ships[1].hold.grass.clover, 3)
})

test('one that has waited very long leaves with what little it has, so that it does not take up the port for good', () => {
  const { sim, S, P } = away(1, 1), { wait } = specs(S, 'ship')
  P.grass.wild = 20
  sim.order(0, HOME)
  near(until(sim, flying(S, 0)), 5 * wait, wait)
  assert.equal(S.ships[0].hold.grass.wild, 20)
})

test('it leaves a planet what its own bots and machines use, some energy above all, and your ship a little of everything', () => {
  const take = (order, change) => {
    const { sim, S, P } = away(1, 1, { silos: 6 }), at = order.from === SHIP ? SHIP : 0
    Object.assign(S.ships[0], { dock: at, x: spot(S, at) })
    P.bots.sower = rovers(1); P.crop = 'rye'; P.g.fill(1)
    change(P, S, sim.capacity(0))
    sim.order(0, { mode: 'once', ...order })
    until(sim, flying(S, 0))
    return S.ships[0].hold
  }
  const R = RULES
  assert.deepEqual(take({ from: 0, to: 1, what: 'grass' }, (P) => { P.bots.utility.push(hand(false, 'furnace')); P.bots.utility.at(-1).grass = 'rye'; Object.assign(P.grass, { rye: 1200, clover: 100 }) }).grass, { rye: 1200 - R.reserve.grass, clover: 100 })
  near(take({ from: 0, to: 1, what: 'energy' }, (P, S, all) => { P.energy = 0.35 * all; S.planets[1].energy = 0 }).energy, 0.1 * (R.store + 6 * R.silo), 50)
  near(take({ from: 0, to: 1, what: 'any' }, (P, S, all) => { P.energy = 0.6 * all; S.planets[1].energy = 0 }).energy, 0.1 * (R.store + 6 * R.silo), 50)
  assert.deepEqual(take({ from: 0, to: SHIP, what: 'seeds' }, (P) => Object.assign(P.seeds, { rye: 3000, clover: 40, wild: 10 })).seeds, { rye: 3000 - R.reserve.seeds, clover: 40 })
  near(take({ from: SHIP, to: 0, what: 'energy' }, (P, S) => { S.energy = 1500; P.energy = 0 }).energy, 1500 - R.keep.energy, 50)
  assert.deepEqual(take({ from: SHIP, to: 0, what: 'Ti' }, (P, S) => { S.el.Ti = 230 }).el, { Ti: 230 - R.keep.el })
})

test('it brings a planet no more energy than that can store, and leaves for that with less than a full hold', () => {
  const { sim, S, P } = away(2, 1, { ports: 2 }), all = sim.capacity(0)
  P.energy = 0
  S.ships.forEach((s) => Object.assign(s, { dock: SHIP, x: 1 }))
  sim.order(0, { from: SHIP, to: 0, what: 'energy' , mode: 'repeat' })
  sim.order(1, { from: SHIP, to: 0, what: 'energy', mode: 'repeat' })
  until(sim, flying(S, 0))
  assert.ok(S.ships[0].hold.energy >= (1 - RULES.spare) * all && S.ships[0].hold.energy + (S.ships[1].hold?.energy ?? 0) <= all) // (the other sees what that one brings)
  until(sim, () => P.energy > 0.9 * all)
  assert.ok(P.energy <= all + 1)
})
