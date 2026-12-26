import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { KEYS, SPECIES, RESEARCH, BUILD, PLANETS, ELEMENTS, DROPS, RULES, GRID } from '../src/data.js'

const run = (sim, s) => { for (let i = 0; i < s * 10; i++) sim.step(0.1) }
const mowAll = (sim) => { for (let y = 1; y < GRID.h; y += 2) sim.mow(0, y, GRID.w, y) }
const rich = (sim) => {
  sim.S.energy = 1e7
  for (const kind of ['el', 'drops']) for (const k in sim.S[kind]) sim.S[kind][k] = 1e5
}
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)

test('every name the data refers to exists', () => {
  const costs = [...Object.values(RESEARCH), ...Object.values(BUILD)].map((r) => r.cost).concat(PLANETS.map((p) => p.open))
  for (const c of costs) {
    for (const k in c.el ?? {}) assert.ok(ELEMENTS[k], k)
    for (const k in c.drops ?? {}) assert.ok(DROPS[k], k)
  }
  for (const r of [...Object.values(RESEARCH), ...Object.values(BUILD)]) assert.ok(!r.needs || RESEARCH[r.needs])
  for (const k of KEYS) {
    assert.ok(!SPECIES[k].home || PLANETS.some((p) => p.key === SPECIES[k].home), k)
    for (const e in SPECIES[k].el) assert.ok(ELEMENTS[e], e)
  }
})

test('mowing gives grass and seed, and the same grass grows back', () => {
  const sim = createSim()
  run(sim, 60)
  const before = [...sim.S.planets[0].sp].filter((k) => k !== 0)
  mowAll(sim)
  assert.ok(sum(sim.S.grass) > 1500)
  assert.ok(sum(sim.S.seeds) > 200)
  assert.ok(Math.max(...sim.S.planets[0].g) < 0.2)
  assert.ok([...sim.S.planets[0].sp].filter((k) => k !== 0).length >= before.length)
  run(sim, 70)
  assert.ok(Math.min(...sim.S.planets[0].g) > 0.6)
})

test('grass cut early gives less', () => {
  const sim = createSim()
  sim.S.planets[0].sp.fill(0)
  sim.S.planets[0].g.fill(0.5)
  mowAll(sim)
  assert.ok(sum(sim.S.grass) < GRID.w * GRID.h * 0.4)
})

test('sowing needs the grass unlocked, and one seed a cell', () => {
  const sim = createSim(), { S } = sim
  S.planets[0].sp.fill(0)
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

test('at zero energy things stop, nothing is lost, and mowing brings it back', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  sim.research('bots'); sim.build('mower'); sim.build('extractor')
  S.energy = 0
  S.grass.fescue = 40
  assert.ok(sim.enqueue('extractor', 'fescue'))
  const C = S.el.C, at = S.planets[0].bots.mower[0]
  run(sim, 30)
  assert.equal(S.energy, 0)
  assert.equal(S.el.C, C)
  assert.equal(S.extractor[0].n - S.extractor[0].done, 40)
  assert.equal(S.planets[0].bots.mower[0], at)
  mowAll(sim)
  sim.enqueue('furnace', 'wild')
  run(sim, 20)
  assert.ok(S.energy > 0)
  assert.ok(S.el.C > C)
  assert.notEqual(S.planets[0].bots.mower[0], at)
})

test('planets left behind work on; only a conveyor ship brings the harvest home', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  for (const id of ['bots', 'conveyor']) assert.ok(sim.research(id))
  sim.build('mower'); sim.build('mower')
  assert.equal(sim.travel(2), false) // one after another
  assert.ok(sim.travel(1))
  assert.equal(sim.build('mower'), false) // not in flight
  run(sim, RULES.trip + 1)
  assert.ok(S.planets[1])
  const had = sum(S.grass)
  run(sim, 120)
  assert.equal(sum(S.grass), had)
  assert.ok(sum(S.planets[0].depot.grass) > 100)
  S.planets[0].ships = 1
  run(sim, 60)
  assert.ok(sum(S.grass) > had + 100)
})

test('solargrass feeds the ship from any planet, and no mower takes it', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  sim.research('solar'); sim.research('bots'); sim.build('mower')
  S.planets[0].sp.fill(KEYS.indexOf('solar'))
  S.planets[0].g.fill(1)
  S.planets[0].weather = 0
  mowAll(sim)
  sim.travel(1)
  run(sim, 20)
  assert.ok(S.rates.Solargrass > 10)
  assert.ok(S.planets[0].g.every((g) => g === 1))
})

test('sowing bots sow the crop until the seed runs out, and leave solargrass', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  sim.research('bots'); sim.research('sowers'); sim.build('sower')
  S.planets[0].sp.fill(0)
  S.planets[0].sp.fill(KEYS.indexOf('solar'), 0, 200)
  S.seeds.clover = 100
  S.planets[0].crop = 'clover'
  run(sim, 200)
  assert.equal(S.seeds.clover, 0)
  assert.equal([...S.planets[0].sp].filter((k) => KEYS[k] === 'clover').length, 100)
  assert.equal([...S.planets[0].sp].filter((k) => KEYS[k] === 'solar').length, 200)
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
  a.research('bots'); a.build('mower')
  run(a, 30)
  a.S.planets[0].g.forEach((g, i, all) => { all[i] = Math.floor(g * 1000) / 1000 })
  const b = createSim({ saved: a.pack() })
  run(a, 60); run(b, 60)
  assert.ok(Math.abs(a.S.energy - b.S.energy) < 1)
  assert.deepEqual(a.S.planets[0].sp, b.S.planets[0].sp)
})

test('by hand: the hour, the weather, any planet and any grass, for nothing', () => {
  const sim = createSim(), { energy } = sim.S
  sim.setDay(0, 0.8)
  assert.equal(sim.clock(0).phase, 'Night')
  assert.ok(Math.abs(sim.clock(0).f - 0.8) < 1e-9)
  sim.setPace(0)
  sim.setWeather(0, 2)
  run(sim, RULES.spell[1] * 3)
  assert.ok(Math.abs(sim.clock(0).f - 0.8) < 1e-6)
  assert.equal(sim.S.planets[0].weather, 2)
  assert.ok(Math.abs(createSim({ saved: sim.pack() }).clock(0).f - 0.8) < 1e-6)
  sim.setPace(1)
  run(sim, RULES.day / 4)
  assert.ok(Math.abs(sim.clock(0).f - 0.05) < 1e-6)
  sim.freeWeather(0)
  assert.equal(sim.held(0), false)
  sim.S.energy = energy
  sim.go(4)
  assert.equal(sim.S.at, 4)
  assert.ok(sim.S.planets[4] && !sim.S.travel && sim.S.energy === energy)
  sim.grant('stalwart', 100)
  assert.ok(sim.S.unlocked.stalwart && sim.S.seeds.stalwart === 100)
  sim.S.armed = 'stalwart'
  sim.sow(10, 10, 10, 10, 4)
  assert.ok(sim.S.planets[4].sp.filter((k) => KEYS[k] === 'stalwart').length > 40)
  sim.clear(4)
  assert.ok(sim.S.planets[4].sp.every((k) => KEYS[k] !== 'stalwart') && sim.S.planets[4].g.every((g) => g === 1))
})
