import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { KEYS, SPECIES, RESEARCH, BUILD, BASE, SHIPS, PLANETS, ELEMENTS, DROPS, RULES, GRID } from '../src/data.js'

const run = (sim, s) => { for (let i = 0; i < s * 10; i++) sim.step(0.1) }
const mowAll = (sim) => { for (let y = 1; y < GRID.h; y += 2) sim.mow(0, y, GRID.w, y) }
const rich = (sim) => {
  sim.S.energy = 1e7
  for (const kind of ['el', 'drops']) for (const k in sim.S[kind]) sim.S[kind][k] = 1e5
}
// research, without the wait
const learn = (sim, ...ids) => ids.forEach((id) => { assert.ok(sim.research(id), id); sim.S.lab.left = 0; sim.step(0.1) })
const sowAll = (sim, key) => { sim.S.armed = key; for (let y = 1; y < GRID.h; y += 2) sim.sow(0, y, GRID.w, y) }
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)

test('every name the data refers to exists', () => {
  const all = [...Object.values(RESEARCH), ...Object.values(BUILD), ...Object.values(BASE)], costs = all.map((r) => r.cost).concat(PLANETS.map((p) => p.open))
  for (const c of costs) {
    for (const k in c.el ?? {}) assert.ok(ELEMENTS[k], k)
    for (const k in c.drops ?? {}) assert.ok(DROPS[k], k)
  }
  for (const r of all) for (const id of [r.needs ?? []].flat()) assert.ok(RESEARCH[id] || BUILD[id], id)
  for (const id in RESEARCH) assert.ok(!BUILD[id], id) // (`needs` names either)
  for (const id in SHIPS) assert.ok(BUILD[id], id)
  for (const k of KEYS) {
    assert.ok(!SPECIES[k].home || PLANETS.some((p) => p.key === SPECIES[k].home), k)
    for (const e in SPECIES[k].el) assert.ok(ELEMENTS[e], e)
  }
})

const N = GRID.w * GRID.h
const standing = (P, key) => P.g.reduce((n, g, i) => n + (g >= 0 && (!key || KEYS[P.sp[i]] === key)), 0)

test('what is mown stays bare until it is sown again', () => {
  const sim = createSim(), { S } = sim, P = S.planets[0]
  run(sim, 100)
  mowAll(sim)
  assert.equal(standing(P), 0)
  const got = sum(S.grass)
  assert.ok(got > 0.99 * N * RULES.yield && got <= N * RULES.yield)
  assert.ok(sum(S.seeds) > 1.15 * N && sum(S.seeds) < 1.3 * N) // each its own, and some a second
  run(sim, 120)
  assert.equal(standing(P), 0)
  mowAll(sim)
  assert.equal(sum(S.grass), got) // nothing more to get
  const had = S.seeds.wild
  sim.sow(10.5, 10.5)
  const sown = standing(P)
  assert.ok(sown > 5)
  assert.equal(S.seeds.wild, had - sown)
  sim.sow(10.5, 10.5) // only bare ground takes seed
  assert.equal(S.seeds.wild, had - sown)
  run(sim, 40)
  assert.equal(P.g[10 * GRID.w + 10], 1)
})

test('there is always seed to sow the whole field again, cut early and out of luck too', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const sim = createSim({ seed }), { S } = sim, P = S.planets[0]
    S.tune.seed = 0 // never a second one
    for (let round = 0; round < 6; round++) {
      const all = () => KEYS.map((k) => S.seeds[k] + standing(P, k)), before = all()
      mowAll(sim)
      assert.equal(standing(P), 0)
      assert.deepEqual(all(), before) // not one lost, of any grass
      for (const k of KEYS) sim.unlock(k)
      for (const k of KEYS.toReversed()) if (S.unlocked[k]) sowAll(sim, k)
      assert.equal(standing(P), N)
      run(sim, 20) // (a sixth to two thirds grown)
    }
  }
})

test('every planet has enough of its own grasses to unlock them, though they do not grow back', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const sim = createSim({ seed }), { S } = sim
    rich(sim)
    PLANETS.forEach((_, p) => {
      if (p) { S.energy = 1e7; assert.ok(sim.travel(p)); S.travel.left = 0; sim.step(1) }
      for (const k of sim.natives[p]) assert.ok(standing(S.planets[p], k) >= sim.unlockCost(k).seeds[k], `${k}, seed ${seed}`)
    })
  }
})

test('a planet left to mowing bots goes bare; sowing bots keep it growing with the seed mown there', () => {
  const left = (sowers) => {
    const sim = createSim({ seed: 3 }), { S } = sim, P = S.planets[0]
    rich(sim)
    learn(sim, 'bots', 'sowers', 'stores')
    assert.ok(sim.settle('store')) // (or mowing bots would leave standing what there is no room for)
    for (let i = 0; i < 2; i++) { sim.build('mower'); if (sowers) sim.build('sower') }
    S.tune.seed = 0
    P.crop = 'fescue'; S.unlocked.fescue = true
    P.energy = 1e6
    const all = () => sum(S.seeds) + sum(P.seeds) + standing(P), had = all()
    sim.travel(1)
    for (let i = 0; i < 1500; i++) sim.step(0.5)
    assert.equal(all(), had)
    return standing(P) / N
  }
  assert.ok(left(false) < 0.05)
  assert.ok(left(true) > 0.6)
})

test('grass cut early gives less', () => {
  const sim = createSim()
  sim.S.planets[0].sp.fill(0)
  sim.S.planets[0].g.fill(0.5)
  mowAll(sim)
  assert.ok(sum(sim.S.grass) < N * RULES.yield * 0.4)
})

test('each cell gives several grasses, and more with thicker grass', () => {
  const sim = createSim(), { S } = sim, P = S.planets[0], got = () => { P.sp.fill(0); P.g.fill(1); S.grass.wild = 0; mowAll(sim); return S.grass.wild / N }
  rich(sim)
  assert.equal(got(), RULES.yield)
  learn(sim, 'bots', 'sowers', 'thickgrass')
  assert.equal(got(), RULES.yield + RULES.yieldUp)
})

test('sowing needs the grass unlocked, and one seed a cell', () => {
  const sim = createSim(), { S } = sim
  S.planets[0].sp.fill(0)
  S.planets[0].g.fill(-1)
  S.seeds.fescue = 12
  S.armed = 'fescue'
  sim.sow(10, 10)
  assert.equal(S.seeds.fescue, 12)
  assert.ok(sim.unlock('fescue'))
  assert.equal(S.seeds.fescue, 20)
  sim.sow(10, 10, 40, 10)
  assert.equal(S.seeds.fescue, 0)
  assert.equal([...S.planets[0].sp].filter((k) => KEYS[k] === 'fescue').length, 20)
})

test('the furnace turns grass into energy, and biofuel into more for some carbon', () => {
  const made = (bio) => {
    const sim = createSim()
    sim.S.tune.life = 0
    sim.S.energy = 0
    sim.S.grass.fescue = 50
    assert.ok(sim.enqueue('furnace', 'fescue'))
    assert.equal(sim.S.grass.fescue, 0)
    if (bio) { sim.S.research.biofuel = 1; sim.S.el.C = 10 }
    run(sim, 10)
    assert.equal(sim.S.furnace.length, 0)
    return sim.S.energy
  }
  assert.ok(Math.abs(made(false) - 100) < 1e-6)
  assert.ok(Math.abs(made(true) - 100 * RULES.biofuel) < 1e-6)
})

test('what is mown stays in the inventory until it is queued', () => {
  const sim = createSim()
  mowAll(sim)
  const had = sum(sim.S.grass), energy = sim.S.energy
  assert.ok(had > 500)
  run(sim, 30)
  assert.equal(sum(sim.S.grass), had)
  assert.ok(sim.S.energy < energy)
})

test('a queue works through its batches in order, each in its own time', () => {
  const sim = createSim(), { S } = sim
  Object.assign(S.grass, { fescue: 100, clover: 50, rainreed: 40 })
  sim.enqueue('furnace', 'fescue', 30); sim.enqueue('furnace', 'fescue', 20); sim.enqueue('furnace', 'clover'); sim.enqueue('furnace', 'rainreed')
  assert.deepEqual(S.furnace.map((b) => [b.key, b.n]), [['fescue', 50], ['clover', 50], ['rainreed', 40]])
  assert.equal(S.grass.fescue, 50)
  assert.ok(Math.abs(sim.secondsLeft('furnace', S.furnace[0]) - 50 / RULES.furnace) < 1e-9)
  assert.ok(Math.abs(sim.secondsLeft('furnace', S.furnace[2]) - (40 / RULES.furnace) * RULES.slow[2]) < 1e-9)
  run(sim, 6)
  assert.deepEqual(S.furnace.map((b) => b.key), ['clover', 'rainreed'])
  assert.ok(Math.abs(S.furnace[0].done - 10) < 1e-6)
  sim.dequeue('furnace', 0) // the rest of it comes back
  assert.ok(Math.abs(S.grass.clover - 40) < 1e-6)
})

test('a full queue takes no other grass, and the extractor none before it is built', () => {
  const sim = createSim(), { S } = sim
  for (const k of KEYS) S.grass[k] = 100
  assert.equal(sim.enqueue('extractor', 'wild'), false)
  for (let i = 0; i < RULES.queue; i++) assert.ok(sim.enqueue('furnace', i % 2 ? 'wild' : 'clover', 5))
  assert.equal(sim.enqueue('furnace', 'rye', 5), false)
  assert.equal(S.grass.rye, 100)
  assert.ok(sim.enqueue('furnace', S.furnace.at(-1).key, 5))
})

test('a run saved before there were queues still opens', () => {
  const old = JSON.parse(createSim().pack())
  Object.assign(old, { furnace: true, extractor: false, use: { wild: 'burn' }, energy: 77 })
  const sim = createSim({ saved: JSON.stringify(old) })
  assert.equal(sim.S.energy, 77)
  assert.deepEqual([sim.S.furnace, sim.S.extractor], [[], []])
})

test('life support takes more with every planet you reach, and each takes more than the one before', () => {
  const sim = createSim(), takes = [sim.lifeUse()]
  rich(sim)
  for (let p = 1; p < PLANETS.length; p++) { assert.ok(sim.travel(p)); run(sim, RULES.trip + 1); takes.push(sim.lifeUse()) }
  assert.deepEqual(takes.slice(0, 3), [RULES.life, RULES.life + RULES.lifeUp, RULES.life + 3 * RULES.lifeUp])
  const more = takes.slice(1).map((n, i) => n - takes[i])
  assert.ok(more.every((n, i) => n > (more[i - 1] ?? 0)), takes.join(' '))
})

test('life support, bots and conveyor ships each have a slider for the energy they take', () => {
  const spent = (tune) => { // over a few minutes, by source, and a conveyor ship in the air
    const sim = createSim(), { S } = sim
    rich(sim)
    learn(sim, 'bots', 'furnaces', 'utilities', 'ports', 'conveyor')
    assert.ok(sim.settle('port'))
    for (const id of ['mower', 'utility', 'ship']) assert.ok(sim.build(id))
    sim.travel(1); run(sim, 100)
    Object.assign(S.tune, tune)
    Object.assign(S.planets[0], { energy: 1e6 })
    S.planets[0].grass.rye = 1e6
    while (!sim.flights()[0].up) run(sim, 1)
    const [bot] = S.planets[0].bots.mower
    S.planets[0].g.fill(1) // (enough for it to do)
    Object.assign(bot, { charge: RULES.battery, low: false, home: false })
    run(sim, 10)
    return { life: S.rates['Life support'], bots: (bot.charge - RULES.battery) / 10, ship: -sim.flights()[0].use }
  }
  const plain = spent({}), less = spent({ life: 0.5, bots: 0.1, ship: 2 })
  assert.ok(Math.abs(plain.bots + RULES.botUse) < 1e-6, `${plain.bots}`)
  for (const [source, x] of [['life', 0.5], ['bots', 0.1], ['ship', 2]]) assert.ok(plain[source] < -0.5 && Math.abs(less[source] / plain[source] - x) < 0.02, `${source}: ${less[source]} for ${plain[source]}`)
})

test('at zero energy things stop, nothing is lost, and mowing brings it back', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'bots'); sim.build('mower'); sim.build('extractor')
  S.energy = 0
  S.grass.fescue = 40
  assert.ok(sim.enqueue('extractor', 'fescue'))
  const C = S.el.C, [bot] = S.planets[0].bots.mower
  Object.assign(bot, { home: true, pod: 1, charge: 0, low: true })
  S.planets[0].g.fill(1) // (enough for it to do)
  run(sim, 30)
  assert.equal(S.energy, 0)
  assert.equal(S.el.C, C)
  assert.equal(S.extractor[0].n - S.extractor[0].done, 40)
  assert.ok(bot.home && bot.charge < 31 * RULES.podSun)
  mowAll(sim)
  S.planets[0].g.fill(1)
  sim.enqueue('furnace', 'wild')
  run(sim, 60)
  assert.ok(S.energy > 0)
  assert.ok(S.el.C > C)
  assert.ok(bot.charge > 60 * RULES.podSun, `${bot.charge}`)
})

test('planets left behind work on; only a conveyor ship brings the harvest home', () => {
  const brought = (ships) => {
    const sim = createSim(), { S } = sim
    rich(sim)
    learn(sim, 'biofuel', 'bots', 'furnaces', 'utilities', 'ports', 'conveyor')
    for (const id of ['mower', 'mower', 'utility', 'crew']) assert.ok(sim.build(id))
    sim.settle('port')
    for (let i = 0; i < ships; i++) assert.ok(sim.build('ship'))
    assert.equal(sim.travel(2), false) // one after another
    S.planets[0].energy = 500; S.tune.bots = 0
    assert.ok(sim.travel(1))
    assert.equal(sim.build('mower'), false) // not in flight
    assert.equal(sim.settle('port'), false)
    run(sim, RULES.trip + 1)
    assert.ok(S.planets[1])
    S.favour = 'save' // (the utility bot on your ship is not to burn any)
    const had = sum(S.grass)
    run(sim, 400)
    if (!ships) assert.ok(sum(S.planets[0].grass) > 1000)
    return sum(S.grass) - had
  }
  assert.equal(brought(0), 0)
  assert.ok(brought(1) > 100)
})

test('research takes its time, one thing at a time, and goes on in flight and without energy', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  const had = S.energy
  assert.ok(sim.research('bots'))
  assert.equal(S.energy, had - RESEARCH.bots.cost.energy) // paid at the start
  assert.equal(S.research.bots, 0)
  assert.equal(sim.research('biofuel'), false)
  assert.equal(sim.build('mower'), false)
  sim.travel(1)
  S.energy = 0
  run(sim, RESEARCH.bots.time - 1)
  assert.equal(S.research.bots, 0)
  assert.ok(Math.abs(sim.researchTime('bots') - 1) < 0.01)
  run(sim, 2)
  assert.equal(S.research.bots, 1)
  assert.equal(S.lab, null)
})

test('each level of an upgrade takes longer, and the slider shortens one already begun', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  assert.equal(sim.researchTime('furnace'), RESEARCH.furnace.time)
  learn(sim, 'furnace')
  assert.equal(sim.researchTime('furnace'), RESEARCH.furnace.time * 2)
  sim.research('furnace')
  S.tune.study = 0.1
  run(sim, RESEARCH.furnace.time * 0.2 + 1)
  assert.equal(S.research.furnace, 2)
})

test('solar panels stand on the ship, and feed it from the sunlight wherever it is', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  assert.equal(sim.build('panel'), false)
  learn(sim, 'solar')
  const cost = sim.buildCost('panel').energy
  for (let i = 0; i < 10; i++) assert.ok(sim.build('panel'))
  assert.ok(sim.buildCost('panel').energy > cost)
  assert.equal(S.built.panel, 10)
  const at = (p, phase, weather = 0) => {
    while (sim.clock(p).phase !== phase) sim.step(0.1)
    Object.assign(S.planets[p], { weather, spell: 1e3 })
    run(sim, 20)
    return S.rates['Solar panels'] / (10 * RULES.solar)
  }
  assert.ok(Math.abs(at(0, 'Day') - 1) < 0.02)
  assert.ok(at(0, 'Night') < 0.02)
  sim.travel(1) // they come along, and take the light and the weather there
  run(sim, RULES.trip + 1)
  assert.equal(S.at, 1)
  Object.assign(S.planets[0], { weather: 0, spell: 1e3 })
  assert.ok(Math.abs(at(1, 'Day', 2) - PLANETS[1].weather[2][3]) < 0.02)
  assert.ok(at(1, 'Night') < 0.02)
})

test('in flight nothing stands between the solar panels and the sun, on a first landing too', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'solar')
  assert.ok(sim.build('panel'))
  while (sim.clock(0).phase !== 'Night' || sim.clock(1).phase !== 'Night') sim.step(0.1)
  run(sim, 20)
  sim.travel(1)
  assert.ok(sim.build('panel')) // (on the ship, so in flight as well)
  run(sim, RULES.trip - 1)
  assert.ok(S.travel && !S.planets[1])
  assert.ok(S.rates['Solar panels'] > 0.9 * 2 * RULES.solar)
})

test('the ship has room for 100 solar panels, and the last one can be paid for', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'solar')
  assert.ok(sim.buildCost('panel').energy < 1000)
  for (let i = 0; i < 99; i++) assert.ok(sim.build('panel'), i)
  assert.ok(sim.buildCost('panel').energy < 10000)
  assert.ok(!sim.full('panel'))
  assert.ok(sim.build('panel'))
  assert.ok(sim.full('panel'))
  const { energy } = S
  assert.equal(sim.build('panel'), false)
  assert.equal(S.built.panel, 100)
  assert.equal(S.energy, energy)
})

test('a run saved with panels on its planets has them all on the ship', () => {
  const sim = createSim(), old = JSON.parse(sim.pack())
  const save = (panels) => { old.planets[0].panels = panels; old.built.panel = panels; return createSim({ saved: JSON.stringify(old) }) }
  assert.equal(save(7).S.built.panel, 7)
  assert.ok(!('panels' in save(7).S.planets[0]))
  assert.equal(save(130).S.built.panel, 100)
})

test('with moonlight panels researched, they give half as much at night as by day, in any weather', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  assert.equal(sim.research('moonlight'), false) // (solar panels come first)
  learn(sim, 'solar', 'moonlight')
  for (let i = 0; i < 10; i++) assert.ok(sim.build('panel'))
  const at = (phase, weather) => {
    while (sim.clock(0).phase !== phase) sim.step(0.1)
    Object.assign(S.planets[0], { weather, spell: 1e3 })
    run(sim, 20)
    return S.rates['Solar panels'] / (10 * RULES.solar * PLANETS[0].weather[weather][3])
  }
  for (const weather of [0, 2]) { // clear, and a downpour
    for (const [phase, share] of [['Day', 1], ['Night', 0.5], ['Dawn', 0.5]]) assert.ok(Math.abs(at(phase, weather) - share) < 0.02, `${phase}, ${weather}`)
  }
})

test('a run saved before there were moonlight panels can research them', () => {
  const sim = createSim()
  rich(sim)
  learn(sim, 'solar')
  const old = JSON.parse(sim.pack())
  delete old.research.moonlight
  const opened = createSim({ saved: JSON.stringify(old) })
  assert.equal(opened.S.research.moonlight, 0)
  learn(opened, 'moonlight')
})

test('a run saved with Solargrass opens with panels in its place', () => {
  const old = JSON.parse(createSim().pack()), P = old.planets[0]
  P.sp.fill(18, 0, 100)
  P.crop = old.armed = 'solar'
  delete old.lab
  Object.assign(old.seeds, { solar: 20 })
  Object.assign(old.grass, { solar: 0 })
  Object.assign(old.built, { solarseed: 2 })
  old.unlocked.solar = old.found.solar = true
  old.research.solar = 1
  const sim = createSim({ saved: JSON.stringify(old) }), { S } = sim
  assert.equal(S.built.panel, 4) // 100 cells and 20 seeds
  assert.equal(S.armed, 'wild')
  assert.equal(S.planets[0].crop, null)
  assert.ok(S.planets[0].sp.every((k) => k < KEYS.length))
  assert.ok(!JSON.stringify([S.seeds, S.grass, S.unlocked, S.found, S.built.solarseed ?? 0]).includes('solar'))
  run(sim, 10)
  assert.ok(S.planets[0].g.every((g) => g >= 0 && g <= 1))
  assert.equal(createSim({ saved: sim.pack() }).S.built.panel, 4) // only once
})

test('the composter makes fertilizer of any grass at the same speed, once it is built', () => {
  const sim = createSim(), { S } = sim
  Object.assign(S.grass, { wild: 50, halflight: 50 })
  assert.equal(sim.enqueue('composter', 'wild'), false)
  rich(sim)
  assert.ok(sim.build('composter'))
  assert.equal(sim.build('composter'), false)
  assert.ok(sim.enqueue('composter', 'wild') && sim.enqueue('composter', 'halflight'))
  assert.ok(Math.abs(sim.secondsLeft('composter', S.composter[0]) - sim.secondsLeft('composter', S.composter[1])) < 1e-9)
  run(sim, 5)
  assert.ok(Math.abs(S.fertilizer - (5 * RULES.composter) / RULES.compost) < 1e-6)
  run(sim, 8)
  assert.ok(Math.abs(S.fertilizer - 100 / RULES.compost) < 1e-6)
  assert.equal(S.composter.length, 0)
})

test('fertilizer takes one a cell, and doubles its next few growths on top of the weather', () => {
  const sim = createSim(), { S } = sim, P = S.planets[0]
  P.sp.fill(0); P.g.fill(0)
  Object.assign(P, { weather: 2, spell: 1e6 }) // a downpour: 1.5x
  S.fertilizer = 5
  S.armed = 'fertilizer'
  sim.sow(10.5, 10.5)
  assert.equal(S.fertilizer, 0)
  assert.equal([...P.fed].filter((n) => n === RULES.feeds).length, 5)
  S.fertilizer = 100
  sim.sow(10.5, 10.5); const spent = 100 - S.fertilizer
  sim.sow(10.5, 10.5) // nothing more for those that have it
  assert.equal(S.fertilizer, 100 - spent)
  const i = 10 * GRID.w + 10, plain = 30 * GRID.w + 30
  run(sim, 5)
  assert.ok(Math.abs(P.g[plain] - (5 * 1.5) / 30) < 1e-3)
  assert.ok(Math.abs(P.g[i] - 2 * P.g[plain]) < 1e-3)
  S.armed = 'wild'
  for (let left = RULES.feeds - 1; left >= 0; left--) { run(sim, 12); assert.equal(P.g[i], 1); assert.equal(P.fed[i], left); sim.mow(10.5, 10.5); sim.sow(10.5, 10.5) }
  run(sim, 5)
  assert.ok(P.g[i] < 0.27) // back to the usual speed
})

test('a growth cut short uses fertilizer up too, sowing does not, and it is saved', () => {
  const sim = createSim(), { S } = sim, P = S.planets[0], i = 10 * GRID.w + 10
  P.sp.fill(0); P.g.fill(0.5)
  S.fertilizer = 100
  S.armed = 'fertilizer'
  sim.sow(10.5, 10.5)
  assert.equal(P.fed[i], RULES.feeds)
  sim.mow(10.5, 10.5)
  assert.equal(P.fed[i], RULES.feeds - 1)
  Object.assign(S.seeds, { fescue: 50 }); S.unlocked.fescue = true; S.armed = 'fescue'
  sim.sow(10.5, 10.5)
  assert.equal(KEYS[P.sp[i]], 'fescue')
  assert.equal(P.fed[i], RULES.feeds - 1)
  const again = createSim({ saved: sim.pack() })
  assert.deepEqual(again.S.planets[0].fed, P.fed)
  const old = JSON.parse(sim.pack()) // a run from before there was any
  delete old.fertilizer; delete old.composter; delete old.planets[0].fed; delete old.built.composter
  const o = createSim({ saved: JSON.stringify(old) })
  run(o, 5)
  assert.equal(o.S.fertilizer, 0)
  assert.deepEqual(o.S.composter, [])
  assert.ok(o.S.planets[0].fed.length === GRID.w * GRID.h && o.S.planets[0].fed.every((n) => n === 0))
})

test('the composter upgrades need the composter, and make it faster and thriftier, and its fertilizer last and stronger', () => {
  const sim = createSim(), { S } = sim, P = S.planets[0], ids = ['compostspeed', 'compostyield', 'compostlast', 'compostpower']
  rich(sim)
  for (const id of ids) assert.equal(sim.research(id), false)
  sim.build('composter')
  learn(sim, 'compostspeed')
  S.grass.wild = 1000; sim.enqueue('composter', 'wild')
  run(sim, 5)
  const pace = RULES.composter * (1 + RULES.composterUp), left = () => S.composter[0].n - S.composter[0].done // (grass/s)
  assert.ok(Math.abs(S.fertilizer - (5 * pace) / RULES.compost) < 1e-6)
  const had = S.fertilizer, grass = left()
  learn(sim, 'compostyield') // in the middle of a batch: what is left of it makes more, at the same pace
  run(sim, 4.9)
  assert.ok(Math.abs(grass - left() - 5 * pace) < 0.1)
  assert.ok(Math.abs((grass - left()) / (S.fertilizer - had) - (RULES.compost - RULES.compostUp)) < 0.05)
  P.sp.fill(0); P.g.fill(0)
  S.armed = 'fertilizer'
  sim.sow(10.5, 10.5)
  learn(sim, 'compostlast')
  sim.sow(10.5, 10.5); sim.sow(30.5, 20.5)
  assert.equal(P.fed[10 * GRID.w + 10], RULES.feeds) // spread before: as it was
  assert.equal(P.fed[20 * GRID.w + 30], RULES.feeds + RULES.feedsUp)
  learn(sim, 'compostpower') // at once, also for what was spread before
  P.g.fill(0); P.spell = 1e6
  const fed = 10 * GRID.w + 10, plain = 5 * GRID.w + 50
  run(sim, 5)
  assert.ok(Math.abs(P.g[fed] / P.g[plain] - (RULES.feed + RULES.feedUp)) < 1e-3)
  for (const id of ids) while (S.research[id] < RESEARCH[id].max) learn(sim, id)
  assert.ok(sim.compostUse() >= 1)
  const old = JSON.parse(sim.pack()) // a run from before there were any
  for (const id of ids) delete old.research[id]
  const o = createSim({ saved: JSON.stringify(old) })
  assert.deepEqual([o.composterRate(), o.compostUse(), o.feeds(), o.feedPower()], [RULES.composter, RULES.compost, RULES.feeds, RULES.feed])
})

test('sowing bots sow the crop, and Wild once its seed runs out', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'bots', 'sowers'); sim.build('sower')
  S.planets[0].sp.fill(0)
  S.planets[0].g.fill(-1)
  S.seeds.wild = 2 * N
  S.seeds.clover = 100; S.unlocked.clover = true
  S.planets[0].crop = 'clover'
  run(sim, 400)
  assert.equal(S.seeds.clover, 0)
  assert.ok([...S.planets[0].sp].filter((k) => KEYS[k] === 'clover').length - 100 < 15) // (and a few that came up from the Wild)
  assert.equal(standing(S.planets[0]), N)
})

test('sowing bots spread fertilizer once that is researched and switched on, until it runs out', () => {
  const sim = createSim(), { S } = sim, P = S.planets[0], fed = () => P.fed.reduce((n, f) => n + (f > 0), 0)
  rich(sim)
  assert.equal(sim.lacks(RESEARCH.botfeed.needs), 'sowers')
  learn(sim, 'bots', 'sowers')
  assert.equal(sim.lacks(RESEARCH.botfeed.needs), 'composter')
  assert.equal(sim.research('botfeed'), false)
  sim.build('composter'); sim.build('sower'); S.unlocked.fescue = true
  const start = () => { P.g.fill(-1); P.fed.fill(0); S.seeds.wild = S.seeds.fescue = 2 * N; S.fertilizer = 500 }
  P.crop = 'fescue'
  start(); P.feeding = true; run(sim, 20) // not researched yet
  assert.ok(standing(P) > 100)
  assert.equal(S.fertilizer, 500)
  learn(sim, 'botfeed')
  start(); P.feeding = false; run(sim, 20) // not switched on
  assert.equal(S.fertilizer, 500)
  start(); P.feeding = true; run(sim, 20)
  const n = standing(P)
  assert.ok(n > 100 && n < 500)
  assert.equal(fed(), n) // one for each cell sown, and nowhere else
  assert.equal(S.fertilizer, 500 - n)
  run(sim, 380)
  assert.equal(S.fertilizer, 0)
  assert.equal(standing(P), N) // it goes on sowing without
  start(); P.fed.fill(2); run(sim, 20) // cells that still have some take no more
  assert.equal(S.fertilizer, 500)
  // on a planet left behind too, with what there is in its own store, and it is saved
  sim.travel(1); run(sim, 13)
  start(); Object.assign(P, { energy: 1e5, fertilizer: 300 }); P.seeds.fescue = N; run(sim, 20)
  assert.deepEqual([S.fertilizer, P.fertilizer], [500, 300 - standing(P)])
  const old = JSON.parse(sim.pack())
  assert.equal(createSim({ saved: JSON.stringify(old) }).S.planets[0].feeding, true)
  delete old.research.botfeed; for (const p of old.planets) if (p) delete p.feeding
  const o = createSim({ saved: JSON.stringify(old) })
  assert.deepEqual([o.S.research.botfeed, o.S.planets[0].feeding], [0, false])
})

test('conditions: a drop with a condition never comes without it', () => {
  const sim = createSim()
  sim.S.tune.drop = 200
  sim.S.planets[0].sp.fill(0)
  sim.S.planets[0].g.fill(1)
  while (sim.clock(0).phase !== 'Day') sim.step(0.1)
  sim.S.planets[0].weather = 0
  mowAll(sim)
  const { root, ...others } = sim.S.drops
  assert.ok(root > 0)
  assert.equal(sum(others), 0)
})

test('a saved run goes on exactly as it would have', () => {
  const a = createSim({ seed: 5 })
  rich(a)
  learn(a, 'bots'); a.build('mower'); a.research('sowers')
  run(a, 30)
  a.S.planets[0].g.forEach((g, i, all) => { all[i] = Math.floor(g * 1000) / 1000 })
  const b = createSim({ saved: a.pack() })
  run(a, 60); run(b, 60)
  assert.ok(Math.abs(a.S.energy - b.S.energy) < 1)
  assert.deepEqual(a.S.planets[0].sp, b.S.planets[0].sp)
  assert.deepEqual(a.S.lab, b.S.lab)
})

test('a run saved when there were fewer planets and grasses goes on, with the new ones still to be reached', () => {
  const old = createSim(), d = JSON.parse(old.pack())
  d.planets.length = 6
  for (const kind of ['grass', 'seeds']) for (const o of [d, d.planets[0]]) { delete o[kind].glasswort; delete o[kind].opalgrass }
  const sim = createSim({ saved: JSON.stringify(d) }), { S } = sim
  assert.equal(S.planets.length, PLANETS.length)
  assert.ok(S.planets.slice(1).every((P) => P === null))
  assert.deepEqual([S.grass.glasswort, S.planets[0].seeds.opalgrass], [0, 0])
  Object.assign(S, { energy: 1e9 })
  for (const kind of ['el', 'drops']) for (const k in S[kind]) S[kind][k] = 1e6
  for (let p = 1; p < PLANETS.length; p++) { assert.ok(sim.travel(p), PLANETS[p].name); run(sim, RULES.trip + 1) }
  assert.ok(S.planets.every(Boolean))
})

test('a grass grows at full speed on every planet that it is at home on, and at half elsewhere', () => {
  const sim = createSim(), on = (key) => sim.growth('stormgrass', PLANETS.findIndex((p) => p.key === key))
  assert.equal(on('beach'), on('snow'))
  assert.equal(on('meadow'), on('snow') * RULES.away)
  PLANETS.forEach((pl, p) => { assert.ok(sim.natives[p].length > 1, pl.name); for (const k of pl.also ?? []) assert.ok(SPECIES[k] && SPECIES[k].home !== pl.key, `${pl.name} ${k}`) })
})

test('in dev mode everything is free and at once, any planet can be landed on and nothing is used up, and it all stays after that', () => {
  const sim = createSim(), { S } = sim, last = PLANETS.length - 1, free = (c) => assert.deepEqual(c, {})
  Object.assign(S, { energy: 0 })
  sim.learnAll()
  assert.ok(!sim.research('furnace') && !sim.reachable(last) && Object.values(S.research).every((n) => n === 0)) // (not without it)
  Object.assign(S, { energy: 1e6 })
  for (const k in S.el) S.el[k] = 1e4
  assert.ok(sim.research('furnace') && sim.travel(1))
  sim.dev(true)
  assert.deepEqual([S.research.furnace, S.lab, S.at, S.travel], [1, null, 1, null]) // what was under way is done
  assert.ok(KEYS.every((k) => S.unlocked[k]))
  const had = JSON.stringify([S.energy, S.el, S.drops])
  for (const id in RESEARCH) free(sim.researchCost(id))
  assert.ok(sim.research('bots') && S.research.bots === 1 && !S.lab)
  sim.learnAll()
  assert.ok(Object.entries(RESEARCH).every(([id, r]) => S.research[id] === r.max))
  assert.ok(sim.travel(last) && S.at === last && !S.travel && S.planets[last]) // past all those between
  for (const id in BASE) { free(sim.baseCost(id)); assert.ok(sim.settle(id), id) }
  assert.ok(sim.settle('port')) // (each conveyor ship needs a dock, here too)
  for (const id in BUILD) { free(sim.buildCost(id)); assert.ok(sim.build(id), id) }
  assert.equal(JSON.stringify([S.energy, S.el, S.drops]), had)
  // seed and fertilizer do not run out
  const P = S.planets[last]
  P.g.fill(-1); P.fed.fill(0)
  Object.assign(S.seeds, { rye: 0 }); S.fertilizer = P.fertilizer = 0
  sowAll(sim, 'rye')
  assert.deepEqual([standing(P, 'rye'), S.seeds.rye], [N, 0])
  sowAll(sim, 'fertilizer')
  assert.ok(P.fed.every(Boolean) && S.fertilizer === 0 && P.fertilizer === 0)
  // nor does energy, whatever takes it
  S.energy = P.energy = 0
  run(sim, 60)
  assert.ok(S.energy >= 0 && P.energy >= 0 && P.g.some((g) => g > 0))
  // and once it is off all that is still there, while anything more has its price again
  sim.dev(false)
  const again = createSim({ saved: sim.pack() }).S
  assert.deepEqual([again.dev, again.at, again.research, again.unlocked, again.built, again.planets[last].built], [false, last, S.research, S.unlocked, S.built, P.built])
  assert.ok(sim.tripTime(0) === RULES.trip * last && sim.buildCost('panel').energy > 0 && sim.baseCost('port').energy > 0)
})
