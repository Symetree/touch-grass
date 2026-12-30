import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { KEYS, RESEARCH, BUILD, SHIPS, RULES } from '../src/data.js'
import { SHIP, FIELD, WANTS, CARGO, specs, hands, empty, items, size, free, mine, aboard } from '../src/routes.js'
import { hand } from '../src/crew.js'
import { run, until, sum, near, HOLD, HOP, FUEL, SUN, HAUL, away, HOME, there, flying, done, noFields } from './away.mjs'

// ---- upgrades --------------------------------------------------------------------------------------------------------------

const UPGRADES = Object.keys(RESEARCH).filter((id) => RESEARCH[id].group === 'Conveyor ships' && RESEARCH[id].max > 1) // those for every kind
const OWN = Object.entries(SHIPS).flatMap(([kind, { own }]) => Object.entries(own).map(([what, [id, each]]) => ({ kind, what, id, each }))) // and those that only one kind has

// one trip after another over d planets and back by a ship of some kind, with some of the research done: the seconds and the energy each takes, the
// grass it brings, the seconds until that is there, and those it is in the air
const measure = (kind, d, research = {}, bots = 6) => {
  const { sim, S, P } = away([kind], d, { silos: 6, bots }), s = S.ships[0], marks = []
  Object.assign(S.research, research)
  noFields(S)
  for (const Q of S.planets) if (Q) Q.energy = 1e6
  P.grass.stalwart = 1e6
  sim.order(0, { ...HOME, what: 'stalwart' })
  const energy = () => S.energy + s.fuel + sum(S.planets.map((Q) => Q?.energy ?? 0))
  let air = 0, off = 0, made = 0
  for (let up = false, t = 0; marks.length < 3; t += 0.25) {
    sim.step(0.25)
    if (s.up) air += 0.25; else made += 0.25 * (s.fuel < specs(S, kind).tank ? SUN : 0) // (about what its own cells make)
    if (!up && s.up && s.hold && !off) off = t
    if (up && !s.up && s.dock === SHIP) marks.push({ t, energy: energy(), air, made, grass: S.grass.stalwart, off })
    if (up && !s.up && s.dock === 0) off = 0
    up = s.up
    assert.ok(t < 3e4)
  }
  const [, a, b] = marks
  return { time: b.t - a.t, energy: a.energy - b.energy + b.made - a.made, air: b.air - a.air, grass: b.grass - a.grass, wait: b.t - b.off }
}

test('each level of an upgrade makes a conveyor ship better at one thing, by as much as it says', () => {
  const plain = { air: 6 * HOP, energy: 6 * FUEL, grass: HOLD }
  const after = {
    shiphold: (n) => ({ grass: HOLD * (1 + n * RULES.shipUp) }),
    shipspeed: (n) => ({ air: (6 * HOP) / (1 + n * RULES.shipHopUp) }), // (sooner, for the same fuel)
    shipfuel: (n) => ({ energy: 6 * FUEL * (1 - n * RULES.shipFuelUp) }),
  }
  const base = measure('ship', 3)
  near(base.air, plain.air, 1)
  for (const id in after) for (const n of [1, RESEARCH[id].max]) {
    const is = measure('ship', 3, { [id]: n }), be = { ...plain, ...after[id](n) }
    for (const k in be) near(is[k], be[k], k === 'energy' ? 40 : 1, `${id} ${n}, ${k}:`)
    assert.notDeepEqual(be, plain)
  }
  for (const n of [1, 3]) { // a bigger tank saves stops on the way, and faster hands make those shorter
    assert.ok(measure('ship', 3, { shiptank: n }).time < base.time - 20, `shiptank ${n}`)
    assert.ok(measure('ship', 3, { shipstop: n }).time < base.time - 20 * n, `shipstop ${n}`)
    assert.ok(measure('ship', 3, { portpump: n }).time < base.time - 8 * n, `portpump ${n}: ${measure('ship', 3, { portpump: n }).time} and ${base.time}`)
  }
  assert.deepEqual([...UPGRADES].sort(), [...Object.keys(after), 'shiptank'].sort())
})

test('each kind has upgrades of its own, which make only that kind better, by as much as they say', () => {
  const { S } = createSim(), at = (research) => { Object.assign(S.research, Object.fromEntries(OWN.map(({ id }) => [id, 0])), research); return Object.fromEntries(Object.keys(SHIPS).map((kind) => [kind, { ...specs(S, kind), hand: hands(S, kind) }])) }
  const plain = at({}), be = {
    hold: (o, by) => ({ hold: o.hold * (1 + by) }), speed: (o, by) => ({ hop: o.hop / (1 + by), wait: o.wait / (1 + by) }), fuel: (o, by) => ({ fuel: o.fuel * (1 - by), tank: o.tank * (1 - by) }),
    crew: (o, by) => ({ crew: o.crew + by }), hands: (o, by) => ({ hand: o.hand / (1 + by) }), sun: (o, by) => ({ sun: by }),
  }
  assert.deepEqual(Object.keys(SHIPS).map((kind) => OWN.filter((o) => o.kind === kind).length), [2, 2, 2, 2])
  assert.equal(new Set(OWN.map(({ id }) => RESEARCH[id].group)).size, 4) // (a path of their own for each)
  for (const { kind, what, id, each } of OWN) for (const n of [1, RESEARCH[id].max]) {
    const is = at({ [id]: n })
    for (const other in SHIPS) for (const [k, v] of Object.entries({ ...plain[other], ...(other === kind ? be[what](plain[kind], n * each) : {}) })) if (v !== Infinity) near(is[other][k], v, 1e-6 + (k === 'hold'), `${id} ${n}, ${other} ${k}`)
    assert.notDeepEqual(is[kind], plain[kind])
  }
  // and that is what they do
  const [ship, blitz, tanker] = ['ship', 'blitz', 'tanker'].map((kind) => measure(kind, 2))
  near(measure('ship', 2, { haulpods: 2 }).grass, 1.4 * ship.grass, 2)
  near(measure('blitz', 2, { blitzburn: 2 }).air, blitz.air / 1.5, 1)
  near(measure('blitz', 2, { blitzlight: 2 }).energy, 0.7 * blitz.energy, 60)
  assert.ok(measure('ship', 2, { haulhatch: 3 }).time < ship.time - 10 && measure('tanker', 2, { tankpump: 3 }).time < tanker.time - 10)
})

test('sun catchers bring the place where a solar sailer docks energy, as much as they say for each planet that it flew past', () => {
  const { sim, S, P, Q } = away(['sailer'], 3, { silos: 6 })
  S.research.sailcells = 2
  P.grass.rye = 1e5
  sim.order(0, { from: 0, to: 3, what: 'rye', mode: 'once' })
  until(sim, flying(S, 0))
  const had = Q.energy, { sun } = specs(S, 'sailer')
  assert.equal(sun, 2 * SHIPS.sailer.own.sun[1])
  until(sim, there(S, 0, 3))
  near(Q.energy - had, 3 * sun, 1)
  assert.ok(sim.S.planets[3].rates['Sun catchers'] > 0)
  done(sim, 0)
  Q.energy = sim.capacity(3) - 100 // (but no more than there is room for)
  sim.order(0, { mode: 'once' })
  until(sim, () => S.ships[0].hold?.to === 3 && S.ships[0].up)
  until(sim, there(S, 0, 3))
  assert.equal(Q.energy, sim.capacity(3))
})

test('on a trip that you have set a ship takes no more along than there is room for on the planet', () => {
  const { sim, S, P, Q } = away(2, 1, { ports: 2 })
  P.grass.rye = 1e5; Q.built.store = 0; Q.grass.rye = 500
  for (const i of [0, 1]) sim.order(i, { from: 0, to: 1, what: 'rye', mode: 'repeat' })
  run(sim, 600)
  assert.ok(Q.grass.rye >= RULES.heap && Q.grass.rye <= RULES.heap + 3 * HAUL, `${Q.grass.rye}`) // (each only sees what is in the other's hold, not what bots are bringing to it)
  assert.equal(P.grass.rye, 1e5 + 500 - Q.grass.rye)
  // and of seed, for which there is less, though it takes no room on the way
  P.seeds.wild = 1e5
  sim.order(0, { from: 0, to: 1, what: 'seeds', mode: 'once' })
  sim.order(1, { mode: 'off' })
  run(sim, 900)
  assert.equal(Q.seeds.wild, RULES.seedheap)
})

test('with grass burners a loaded ship burns a little of its grass on the way, the poorest first, and an empty one its fuel', () => {
  const { sim, S, P } = away(1, 2), s = S.ships[0], had = { ...S.grass }
  S.research.shipburn = 1
  Object.assign(P.grass, { rye: HOLD - 500, wild: 500 })
  s.fuel = 0
  sim.order(0, { ...HOME, what: 'grass', mode: 'once' })
  done(sim, 0)
  near(S.grass.rye - had.rye, HOLD - 500, 1e-6)
  near(S.grass.wild - had.wild, 500 - (2 * FUEL) / RULES.biofuel, 1e-6) // (as much energy as there is in biofuel)
  sim.order(0, HOME)
  until(sim, flying(S, 0))
  const { fuel } = s
  until(sim, there(S, 0, 1))
  near(fuel - s.fuel, FUEL, 0.3)
})

// ---- the kinds of ships ----------------------------------------------------------------------------------------------------

test('each kind of conveyor ship is best at something, near and far, before and after all upgrades, and none beats another at everything', () => {
  const all = Object.fromEntries([...UPGRADES, ...OWN.map(({ id }) => id), 'shipstop', 'portpump', 'utilityload', 'botspeed'].map((id) => [id, RESEARCH[id].max]))
  for (const research of [{}, all]) for (const d of [1, 3, 5]) {
    const is = Object.fromEntries(Object.keys(SHIPS).map((kind) => {
      const { time, energy, grass, wait } = measure(kind, d, research), price = BUILD[kind].cost.energy
      return [kind, { soon: 1 / wait, second: grass / time, fuel: grass / Math.max(energy, 1), price: grass / time / price }] // (of each more is better)
    }))
    const best = (what, among = Object.keys(is)) => among.reduce((a, b) => (is[b][what] > is[a][what] ? b : a)), at = `${d} planets, ${JSON.stringify(research)}: ${JSON.stringify(is, (k, v) => (typeof v === 'number' ? +v.toPrecision(3) : v))}`
    assert.equal(best('price'), 'ship', at) // the most for what it costs
    assert.equal(best('soon'), 'blitz', at) // the first to be there
    assert.equal(best('second'), 'tanker', at) // the most a second
    assert.equal(best('fuel'), 'sailer', at) // no fuel
    assert.equal(best('fuel', ['ship', 'blitz', 'tanker']), 'tanker', at) // and of those that burn some, the least for what it brings
    for (const a in is) for (const b in is) if (a !== b) assert.ok(Object.keys(is[a]).some((what) => is[a][what] > 1.05 * is[b][what]), `${a} against ${b}, ${at}`)
  }
})

test('each kind has to be researched, costs more with every one you have of it, and needs a free dock where it is built', () => {
  for (const kind in SHIPS) {
    const sim = createSim(), { S } = sim, P = S.planets[0]
    S.energy = 1e9
    for (const k of ['el', 'drops']) for (const e in S[k]) S[k][e] = 1e7
    assert.equal(sim.build(kind), false, kind)
    S.research[BUILD[kind].needs] = 1
    const { energy } = sim.buildCost(kind)
    assert.ok(sim.build(kind)) // (without a port it docks at your ship)
    assert.ok(sim.buildCost(kind).energy > energy)
    P.built.port = 1
    assert.ok(sim.build(kind) && sim.build(kind))
    assert.deepEqual(S.ships.map((s) => [s.kind, s.dock, s.up]), [[kind, SHIP, false], [kind, 0, false], [kind, SHIP, false]])
    const had = S.energy
    assert.deepEqual([sim.build(kind), sim.slip(), S.energy], [false, undefined, had]) // (and is not paid for)
    P.built.port = 2
    assert.equal(sim.slip(), 0)
    sim.travel(1)
    assert.equal(sim.build(kind), false) // not in flight
  }
})

// ---- nothing is lost, and saved runs ----------------------------------------------------------------------------------------

test('nothing is lost, however often conveyor ships are sent elsewhere, wherever you fly, whatever is researched and whatever the bots are at', () => {
  const kinds = Object.keys(SHIPS), { sim, S } = away([...kinds, 'ship'], 3, { ports: 2 })
  let seed = 7
  const any = (n) => (seed = (seed * 16807) % 2147483647) % n
  noFields(S)
  sim.steer(true)
  S.favour = 'save' // (the furnace of your ship is to burn none of it)
  const everywhere = () => [S, ...S.planets.filter(Boolean)].flatMap((o) => [o, ...o.bots.utility.map((b) => b.load)]).concat(S.ships.map((s) => s.hold)).filter(Boolean)
  const count = () => ['grass', 'seeds', 'el', 'drops', 'fertilizer'].map((kind) => everywhere().reduce((t, o) => t + (kind === 'fertilizer' ? o[kind] : sum(o[kind])), 0))
  const had = count(), put = [0, 0, 0, 0, 0], ups = [...UPGRADES, 'shipstop', 'utilityload', 'botspeed'], end = () => any(5) - 1
  for (let i = 0; i < 400; i++) {
    const P = S.planets[any(4)], n = any(4000)
    P.grass[KEYS[any(KEYS.length)]] += n; P.seeds[KEYS[any(KEYS.length)]] += n; P.el.Fe += n; P.drops.root += 1; P.fertilizer += n
    ;[n, n, n, 1, n].forEach((n, i) => (put[i] += n))
    P.energy = any(6000)
    if (!any(6)) sim.want(WANTS[any(WANTS.length)])
    if (!any(3)) sim.order(any(5), { from: end(), to: end(), what: CARGO[any(CARGO.length)], mode: ['repeat', 'once', 'off'][any(3)] })
    if (!any(4)) sim.steer(!any(2), any(2) ? any(5) : undefined)
    if (!any(40)) { sim.dev(!any(2)); sim.travel(any(4)); sim.dev(false) }
    if (!any(3)) sim.hand(any(5), ['load', 'unload', 'fuel'][any(3)])
    if (!any(5)) { const all = [S, ...S.planets.slice(0, 4)][any(5)].bots.utility; if (any(3)) all.push(hand(!!any(2), 'ships')); else all.forEach((b) => Object.assign(b, { auto: !!any(2) })) }
    const up = ups[any(ups.length)]
    if (S.research[up] < RESEARCH[up].max && !any(20)) S.research[up]++
    run(sim, any(50))
    for (const s of S.ships) {
      const at = s.dock === SHIP ? mine(S) : s.dock
      assert.ok(s.x >= 0 && s.x <= 3 && (s.up || Math.abs(s.x - at) < 1e-9) && s.fuel > -2500, JSON.stringify(s))
      assert.ok(s.plan.from !== s.plan.to && (!s.hold || size(aboard(S, s)) <= specs(S, s.kind).hold + 1e-6), JSON.stringify(s))
    }
    for (const s of sim.flights()) assert.ok(s.left >= 0 && Number.isFinite(s.left))
    for (const p of [SHIP, 0, 1, 2, 3]) assert.ok(free(S, p) >= 0, `too many at ${p}`)
    for (const o of everywhere()) assert.ok(items(o).every(([, , n]) => n >= 0) && o.energy >= 0)
  }
  assert.ok(S.ships.every((s) => s.since > 0)) // (they all got somewhere)
  const burnt = S.research.shipburn // (none of it is burnt on the way)
  assert.equal(burnt, 0)
  count().forEach((n, i) => near(n - had[i], put[i], 1e-3, i))
})

test('a run is saved as it is, with ships in the air and docked, half loaded, and bots on their way', () => {
  const { sim, S, P } = away(['ship', 'sailer', 'blitz'], 2, { ports: 2 })
  Object.assign(P.grass, { rye: 5 * HOLD })
  sim.order(0, HOME)
  sim.order(1, { from: 0, to: 1, what: 'rye', mode: 'once' })
  sim.steer(true, 2)
  for (const t of [30, 100, 200]) {
    run(sim, t)
    const again = createSim({ saved: sim.pack() })
    assert.deepEqual(again.flights(), sim.flights())
    assert.deepEqual([again.S.auto, again.S.want, again.S.bots, again.S.planets[0].bots], [false, S.want, S.bots, P.bots])
  }
  sim.travel(1); run(sim, 30)
  const again = createSim({ saved: sim.pack() })
  run(sim, 200); run(again, 200)
  assert.deepEqual(again.flights(), sim.flights())
})

// a run as it was saved when conveyor ships still waited in space, with nothing to refuel them but time, and utility bots only for machines
test('a run from when ships waited in space opens with a dock for each of them, what they and the bots carried, and all of it goes on', () => {
  const { sim, S } = away(1, 3), d = JSON.parse(sim.pack())
  d.planets.forEach((P, p) => { if (P) { P.built.port = p < 3 ? 1 : 0; P.bots.utility = p === 0 ? [{ grass: 'rye', to: 'extractor', x: 0.2, load: { key: 'rye', n: 90 } }, { grass: 'any', to: 'furnace', x: 0, load: null }] : []; delete P.favour; P.grass.rye = 500 } })
  for (const k of ['bots', 'favour', 'dev']) delete d[k]
  delete d.built.crew
  const old = (kind, x, more = {}) => ({ kind, x, up: false, range: 1, task: null, stop: 0, berth: null, owed: 0, auto: true, job: null, plan: { from: 0, to: SHIP, what: 'any', mode: 'off' }, hold: null, wait: 0, ...more })
  const hold = { ...empty(), grass: { rye: 70 }, from: 1, to: SHIP, what: 'any' }
  d.ships = [old('ship', 0), old('tanker', 1.4, { up: true, hold }), old('sailer', 2), old('blitz', 0, { berth: 'port', auto: false, plan: { from: 0, to: 1, what: 'rye', mode: 'repeat' } }), old('ship', 3), old('ship', 1), old('ship', 1), old('ship', 1)]
  d.travel = { left: 5 }; d.at = 3
  const o = createSim({ saved: JSON.stringify(d) }), all = o.S.ships
  assert.deepEqual(all.map((s) => s.kind), d.ships.map((s) => s.kind))
  assert.ok([SHIP, 0, 1, 2, 3].every((p) => free(o.S, p) >= 0) && all.every((s) => !s.up && s.fuel === specs(o.S, s.kind).tank))
  assert.deepEqual(o.S.planets.slice(0, 4).map((P) => P.built.port), [3, 3, 3, 0]) // (a third more than there are ships, with the two on yours)
  assert.deepEqual([all[1].hold.grass.rye, all[3].plan.to, all[3].auto, all[0].auto], [70, 1, false, true])
  assert.deepEqual([o.S.planets[0].grass.rye, o.S.planets[0].bots.utility.map((b) => [b.auto, b.grass, b.load])], [590, [[true, 'rye', null], [true, 'any', null]]])
  assert.deepEqual([o.S.bots.utility.length, o.S.built.crew, o.S.travel.from], [2, 2, 2])
  const had = S.grass.rye
  until(o, () => o.S.grass.rye >= had + 70)
  assert.deepEqual(createSim({ saved: o.pack() }).S.ships, o.S.ships) // (only once)
})

test('a run from when every planet had a store without a limit keeps all it has, with a store on each and the research for it done, and its bots drive on', () => {
  const { sim, S } = away(1, 2), d = JSON.parse(sim.pack()), [P, Q] = d.planets
  for (const id of ['stores', 'storeroom', 'seedroom', 'furnaceheat', 'extractyield', 'extractuse', 'compostpower', 'thickgrass', 'botreach', 'botuse', 'siloheat', 'portpump', 'cloudcells', ...OWN.map(({ id }) => id)]) delete d.research[id]
  for (const p of d.planets) if (p) delete p.built.store
  P.grass.rye = 80000; P.el.C = 90000; P.seeds.rye = 370000
  Object.assign(P.bots, { mower: [5, 700, 2300], sower: [66] }) // (as far along lanes over the field as they had come)
  const o = createSim({ saved: JSON.stringify(d) }), now = o.S.planets[0]
  assert.deepEqual([now.grass.rye, now.el.C, now.seeds.rye, now.built.store, o.S.planets[1].built.store, o.S.research.stores, o.S.research.storeroom], [80000, 90000, 370000, 1, 1, 1, 0])
  assert.ok(Object.keys(RESEARCH).every((id) => Number.isInteger(o.S.research[id])))
  const at = structuredClone(now.bots.mower)
  assert.deepEqual([at.length, now.bots.sower.length], [3, 1])
  assert.ok([...at, ...now.bots.sower].every((b) => b.x > 0 && b.x < 64 && b.y > 0 && b.y < 36))
  now.g.fill(1); now.energy = 1e4
  run(o, 20)
  assert.ok(now.bots.mower.every((b, i) => Math.hypot(b.x - at[i].x, b.y - at[i].y) > 1))
  assert.ok(now.grass.rye === 80000 && now.el.C === 90000 && now.seeds.rye >= 370000)
  const again = createSim({ saved: o.pack() })
  assert.deepEqual([again.S.planets[0].bots.mower, again.S.research.stores], [JSON.parse(JSON.stringify(now.bots.mower)), 1])
  // a planet that is landed on after that has none until one is built
  assert.equal(createSim().S.planets[0].built.store, 0)
})

test('a run from before bots had batteries opens with one for each, not all as full, and utility bots bring what they carry to where they were going', () => {
  const { sim } = away(1, 1, { bots: 0 }), d = JSON.parse(sim.pack()), [P] = d.planets, rye = { ...empty(), grass: { rye: 90 } }
  const old = (x = 0, job = null, load = null) => ({ auto: true, grass: 'any', to: 'furnace', x, job, load }), ship = (task) => ({ to: 'ships', i: 0, task }), drives = (x) => ({ x, y: 9, a: 0, to: null })
  delete P.full
  P.built.furnace = 1; P.g.fill(1000)
  P.bots = { mower: [drives(10), drives(30)], sower: [drives(20)], utility: [old(), old(0.5, { to: 'furnace', easy: false }, rye), old(2.5, { to: 'furnace', easy: false }), old(1.5, ship('fuel')), old(2.5, ship('unload'), rye)] }
  d.bots.utility = [{ ...old(1.2, ship('load'), rye), auto: false, to: 'ships' }]
  const o = createSim({ saved: JSON.stringify(d) }), now = o.S.planets[0], { mower, sower, utility } = now.bots, all = [...mower, ...sower, ...utility, ...o.S.bots.utility], had = o.S.grass.rye
  assert.ok(all.every((b) => b.charge > RULES.battery / 2 && b.charge <= RULES.battery && !b.low) && mower[0].charge > mower[1].charge)
  assert.deepEqual(utility.map((b) => [b.at, !!b.job, !!b.load]), [['pod', false, false], ['store', true, true], [null, false, false], [null, false, false], [0, true, true]])
  assert.ok([...mower, ...sower].every((b) => !b.home && b.pod === 0))
  now.energy = o.capacity(0) // (none of it is needed)
  run(o, 3)
  assert.deepEqual([now.furnace.map((b) => b.n), now.grass.rye, o.S.grass.rye], [[90], P.grass.rye + 90, had + 90]) // (the last one's ship had left)
  assert.deepEqual(createSim({ saved: o.pack() }).S.planets[0].bots, JSON.parse(JSON.stringify(now.bots))) // (only once)
})

// a run as it was saved when all conveyor ships were alike and belonged to a planet, and planets had a depot and lived off your energy
const older = (sim, ships, change = () => {}) => {
  const d = JSON.parse(sim.pack())
  d.planets = d.planets.map((P) => P && { sp: P.sp, g: P.g, fed: P.fed, weather: P.weather, spell: P.spell, crop: P.crop, feeding: P.feeding, bots: { mower: P.bots.mower, sower: P.bots.sower }, depot: { grass: { rye: 100 }, seeds: { rye: 30 }, drops: { root: 1 } }, mown: {} })
  d.ships = ships
  d.built = { extractor: 1, composter: 0, mower: 2, sower: 1, ship: ships.length, panel: 3 }
  for (const id of ['ports', 'furnaces', 'silos', 'extractors', 'composters', 'seedbanks', 'arrays', 'utilities', 'blitzes', 'tankers', 'sailers', 'shiptank']) delete d.research[id]
  for (const k of ['bots', 'favour', 'dev']) delete d[k]
  Object.assign(d, { want: 'grass', auto: true }); d.research.conveyor = 1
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
  assert.deepEqual([P.energy, Q.energy, P.built.port, Q.built.port], [RULES.store, RULES.store, 2, 2])
  assert.equal(o.S.research.ports, 1)
  assert.equal(P.seeds.rye + P.seeds.wild, FIELD) // enough for all the bare ground, from your ship
  assert.equal(o.S.seeds.rye + o.S.seeds.wild + P.seeds.rye + P.seeds.wild, 3010 + 30)
  assert.ok(o.S.ships.every((s) => s.kind === 'ship' && s.auto && !s.up))
  assert.deepEqual(o.S.ships.map((s) => [s.dock, s.plan.from, s.hold ? s.hold.grass.rye : 0]), [[0, 0, 0], [1, 0, 50], [0, 0, 0], [1, 1, 0], [2, 0, 0]]) // (each at the nearest port that is free)
  const had = o.S.grass.rye
  until(o, () => o.S.grass.rye >= had + 50) // they fly on
  assert.ok(o.S.planets.every((P) => !P || !('depot' in P)))
  const twice = createSim({ saved: o.pack() })
  assert.deepEqual(twice.S.planets[0].built, P.built)
  // steered by hand they keep their planets
  const by = older(sim, old, (d) => { d.auto = false })
  assert.ok(by.S.ships.every((s) => !s.auto && s.plan.mode === 'repeat' && s.plan.to === SHIP))
  assert.deepEqual(by.S.ships.map((s) => s.plan.from), [0, 0, 0, 1, 0])
})

test('runs from when only the number of ships on each planet was known, or how long they still flew, open too', () => {
  const { sim } = away(1, 2)
  const strip = (d) => { for (const k of ['ships', 'auto', 'want']) delete d[k] }
  const a = older(sim, [], (d) => { strip(d); d.planets[0].ships = 2; d.planets[1].ships = 1 })
  assert.deepEqual([a.S.ships.map((s) => [s.plan.from, s.x, s.up, s.hold]), a.S.auto], [[[0, 0, false, null], [0, 1, false, null], [1, 2, false, null]], false])
  const b = older(sim, [], (d) => { strip(d); d.planets[0].ships = [{ x: 0.4, left: 9, hold: { grass: { rye: 7 }, seeds: {}, drops: {} }, wait: 0 }, { x: 0, left: 0, hold: null, wait: 0 }] })
  assert.deepEqual(b.S.ships.map((s) => [s.plan.from, s.x, s.up, s.hold?.grass.rye]), [[0, 0, false, 7], [0, 1, false, undefined]])
  const c = older(sim, [], strip)
  assert.deepEqual([c.S.ships, c.S.auto, c.S.want], [[], true, 'any'])
  for (const o of [a, b, c]) run(o, 30)
})
