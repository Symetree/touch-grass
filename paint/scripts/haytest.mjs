// Haymaking's rules (src/hay.js): mown grass dries into hay, in the sun or over a fire of hay, and the hay burns for energy.
// How the game plays and shows it is furnacetest.mjs.
//   node scripts/haytest.mjs
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHay, drySun, dryStop } from '../src/hay.js'
import { DEFAULTS, clone } from '../src/params.js'
import { RARITY, SPECIES } from '../src/species.js'
import { DUST, RAIN, SHOWERS, SMOKE, WEATHER } from '../src/daylight.js'

const P = () => clone(DEFAULTS), H = DEFAULTS.hay
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${msg ?? ''} got ${a}, expected ${b}`)
const fuel = Object.fromEntries(SPECIES.map((s) => [s.key, s.fuel]))
// so many seconds of it, in frames, with the sun this strong
const run = (hay, s, sun = 0) => { for (let i = 0, n = Math.round(s * 60); i < n; i++) hay.step(1 / 60, sun) }
const have = (hay, key) => hay.stock().find((h) => h.key === key)?.amount ?? 0
// a stock of hay to start with: { key: amount }
function stocked(hay, amounts) {
  for (const [key, n] of Object.entries(amounts)) hay.gather(key, n)
  run(hay, H.sunDry + 0.1, 1)
  return hay
}

describe('the fuel in each species', () => {
  test('every species has a rarity and a fuel of its own', () => {
    for (const s of SPECIES) {
      assert.ok(RARITY[s.rarity], `${s.name}'s rarity: ${s.rarity}`)
      assert.ok(Number.isInteger(s.fuel) && s.fuel > 0, `${s.name}'s fuel: ${s.fuel}`)
    }
  })

  test('the rarer, the much more energy: the poorest of a rarity gives three times the best of the one below', () => {
    const of = (r) => SPECIES.filter((s) => s.rarity === r).map((s) => s.fuel)
    for (let r = 1; r < RARITY.length; r++) assert.ok(Math.min(...of(r)) >= 3 * Math.max(...of(r - 1)), `${RARITY[r]}: from ${Math.min(...of(r))}, ${RARITY[r - 1]}: to ${Math.max(...of(r - 1))}`)
  })
})

describe('drying in the sun', () => {
  test('mown grass is wet: it is not hay yet', () => {
    const hay = createHay(P())
    hay.gather('fescue', 10)
    near(hay.drying().amount, 10)
    near(hay.drying().wet, 1)
    assert.deepEqual(hay.stock(), [])
  })

  test('a while in full sun makes it hay, and as much of it', () => {
    const hay = createHay(P())
    hay.gather('fescue', 10); hay.gather('rye', 4)
    run(hay, H.sunDry - 1, 1)
    assert.deepEqual(hay.stock(), [])
    run(hay, 1.1, 1)
    near(have(hay, 'fescue'), 10); near(have(hay, 'rye'), 4)
    near(hay.drying().amount, 0)
  })

  test('in half the sun it takes twice as long', () => {
    const hay = createHay(P())
    hay.gather('fescue', 10)
    run(hay, H.sunDry * 1.9, 0.5)
    near(have(hay, 'fescue'), 0)
    run(hay, H.sunDry * 0.11, 0.5)
    near(have(hay, 'fescue'), 10)
  })

  test('without sun it waits, and none of it is lost', () => {
    const hay = createHay(P())
    hay.gather('fescue', 10)
    run(hay, H.sunDry / 2, 1)
    const { wet } = hay.drying()
    run(hay, 600, 0)
    near(hay.drying().wet, wet)
    near(hay.drying().amount, 10)
    run(hay, H.sunDry / 2 + 0.1, 1)
    near(have(hay, 'fescue'), 10)
  })

  test('what is mown later is dry later', () => {
    const hay = createHay(P())
    hay.gather('fescue', 10)
    run(hay, H.sunDry / 2, 1)
    hay.gather('fescue', 6)
    run(hay, H.sunDry / 2 + 0.1, 1)
    near(have(hay, 'fescue'), 10)
    near(hay.drying().amount, 6)
    run(hay, H.sunDry / 2, 1)
    near(have(hay, 'fescue'), 16)
  })

  test('a long drag of the mower gathers all it cuts, in few batches', () => {
    const hay = createHay(P())
    for (let i = 0; i < 1800; i++) { hay.gather('fescue', 0.1); hay.step(1 / 60, 1) }
    near(hay.drying().amount + have(hay, 'fescue'), 180)
    assert.ok(hay.drying().batches < 60, `${hay.drying().batches} batches`)
  })

  test('it tells how much of each species waits', () => {
    const hay = createHay(P())
    hay.gather('fescue', 10); hay.gather('rye', 4)
    run(hay, 5, 1)
    hay.gather('fescue', 2)
    assert.deepEqual(hay.drying().by, { fescue: 12, rye: 4 })
  })

  test('it knows how long the sun still needs', () => {
    const hay = createHay(P())
    assert.equal(hay.drying().left(1), 0)
    hay.gather('fescue', 10)
    near(hay.drying().left(1), H.sunDry)
    near(hay.drying().left(0.5), 2 * H.sunDry)
    assert.equal(hay.drying().left(0), Infinity)
  })

  test('and how much of the grass lies over the fire: none that was mown since', () => {
    const hay = stocked(createHay(P()), { fescue: 100 })
    hay.gather('rye', 40)
    assert.equal(hay.drying().fire, 0)
    hay.dry()
    near(hay.drying().fire, 40)
    hay.gather('rye', 10)
    near(hay.drying().fire, 40)
    run(hay, H.fireDry + 0.1)
    assert.equal(hay.drying().fire, 0)
    near(hay.drying().amount, 10)
  })
})

describe('how well the sun dries', () => {
  const at = (el, w) => drySun(el, w)
  test('best from a clear sky with the sun high, less as it sinks, not at all by night', () => {
    const clear = SHOWERS[0]
    assert.equal(at(40, clear), 1)
    assert.ok(at(15, clear) > 0.6 && at(15, clear) < 1, `golden hour: ${at(15, clear)}`)
    assert.ok(at(4, clear) < 0.2, `sunset: ${at(4, clear)}`)
    assert.equal(at(-1, clear), 0)
    assert.equal(at(-40, clear), 0)
  })

  test('none in the rain, on any map, nor in thick snowfall; a few flakes only slow it', () => {
    for (const w of [...SHOWERS, ...RAIN, ...DUST, ...SMOKE]) assert.equal(at(40, w) > 0, !(w.rain > 0), `${w.name}: ${at(40, w)}`)
    const snow = Object.fromEntries(WEATHER.map((w) => [w.key, at(25, w)]))
    assert.equal(snow.clear, 1)
    assert.ok(snow.flurries > 0.4 && snow.flurries < 0.9, `flurries: ${snow.flurries}`)
    assert.equal(snow.snowfall, 0)
    assert.equal(snow.blizzard, 0)
  })

  test('and what stops it, whenever it does: the night, the rain or the snow', () => {
    assert.equal(dryStop(40, SHOWERS[0]), '')
    assert.equal(dryStop(5, SHOWERS[0]), '')
    assert.equal(dryStop(-3, SHOWERS[0]), 'night')
    for (const w of [...SHOWERS, ...RAIN, ...DUST, ...SMOKE]) assert.equal(dryStop(40, w), w.rain > 0 ? 'rain' : '', w.name)
    assert.deepEqual(WEATHER.map((w) => dryStop(25, w)), ['', '', 'snow', 'snow'])
    for (const w of [...SHOWERS, ...RAIN, ...DUST, ...SMOKE, ...WEATHER]) for (const el of [-20, 0, 1, 3, 10, 40]) assert.equal(dryStop(el, w) === '', drySun(el, w) > 0.01, `${w.name} at ${el}`)
  })

  test('less through dust, cloud and smoke', () => {
    const [, , haze, storm] = DUST, [calm, , , eruption] = SMOKE
    assert.ok(at(40, haze) < 1 && at(40, storm) < at(40, haze) && at(40, storm) > 0)
    assert.ok(at(40, calm) < 1 && at(40, eruption) < at(40, calm) && at(40, eruption) > 0)
  })
})

describe('drying over a fire of hay', () => {
  test('much faster than the sun, at any hour, and it burns some of the hay', () => {
    const hay = stocked(createHay(P()), { fescue: 20 })
    hay.gather('rye', 10)
    assert.ok(H.fireDry * 5 <= H.sunDry, 'a good deal faster')
    const paid = hay.dry()
    near(have(hay, 'fescue'), 20 - paid.hay)
    assert.ok(paid.hay > 0)
    run(hay, H.fireDry * 0.9)
    near(have(hay, 'rye'), 0)
    run(hay, H.fireDry * 0.11)
    near(have(hay, 'rye'), 10)
  })

  test('it costs the water left in the grass: half dry, half as much', () => {
    const hay = stocked(createHay(P()), { fescue: 20 })
    hay.gather('rye', 10)
    const fresh = hay.quote().hay
    run(hay, H.sunDry / 2, 1)
    near(hay.quote().hay, fresh / 2)
  })

  test('the price it names is the price it takes, and naming it takes nothing', () => {
    const hay = stocked(createHay(P()), { fescue: 20 })
    hay.gather('rye', 10)
    const q = hay.quote()
    near(have(hay, 'fescue'), 20)
    near(hay.dry().hay, q.hay)
    near(have(hay, 'fescue'), 20 - q.hay)
  })

  test('the poorest hay goes first, and the rarest only when there is no other', () => {
    const hay = stocked(createHay(P()), { stormgrass: 5, wild: 1, fescue: 20 })
    hay.gather('rye', 10)
    const { burns } = hay.dry()
    assert.deepEqual(burns.map((b) => b.key), ['wild', 'fescue'])
    near(have(hay, 'wild'), 0)
    near(have(hay, 'stormgrass'), 5)
    const rare = stocked(createHay(P()), { stormgrass: 5 })
    rare.gather('rye', 10)
    const q = rare.dry()
    assert.deepEqual(q.burns.map((b) => b.key), ['stormgrass'])
    assert.ok(q.hay < 1, `rich hay dries a lot: ${q.hay}`)
  })

  test('it always leaves more than it costs, whatever the grass and whatever the hay', () => {
    const [poorest] = SPECIES.slice().sort((a, b) => a.fuel - b.fuel)
    for (const s of SPECIES) {
      const hay = stocked(createHay(P()), { [poorest.key]: 100 })
      hay.gather(s.key, 10)
      const cost = hay.dry().burns.reduce((sum, b) => sum + b.amount * fuel[b.key], 0)
      assert.ok(cost < 0.75 * 10 * s.fuel, `${s.name}: ${cost} for ${10 * s.fuel}`)
    }
  })

  test('with too little hay it dries as much as that will, the driest first, and nothing is lost', () => {
    const hay = createHay(P())
    hay.gather('fescue', 1)
    run(hay, H.sunDry / 2, 1)
    hay.gather('rye', 100)
    run(hay, H.sunDry / 2 - 1, 1)
    hay.gather('clover', 100)
    run(hay, 1.1, 1) // (the fescue is hay, the rye half dry, the clover wet)
    near(have(hay, 'fescue'), 1)
    const q = hay.quote()
    assert.equal(q.all, false)
    near(q.hay, 1)
    hay.dry()
    run(hay, H.fireDry + 0.1)
    assert.ok(have(hay, 'rye') > 0 && have(hay, 'clover') === 0, `rye ${have(hay, 'rye')}, clover ${have(hay, 'clover')}`)
    near(have(hay, 'rye') + hay.drying().amount, 200)
  })

  test('with no hay, or nothing to dry, it does nothing', () => {
    const none = createHay(P())
    none.gather('fescue', 10)
    assert.equal(none.dry(), null)
    near(none.drying().wet, 1)
    const dry = stocked(createHay(P()), { fescue: 10 })
    assert.equal(dry.dry(), null)
    near(have(dry, 'fescue'), 10)
  })

  test('grass already over the fire is not paid for twice, and what is mown since waits its turn', () => {
    const hay = stocked(createHay(P()), { fescue: 50 })
    hay.gather('rye', 10)
    hay.dry()
    assert.equal(hay.dry(), null)
    hay.step(1 / 60, 0)
    hay.gather('rye', 10)
    run(hay, H.fireDry + 0.1)
    near(have(hay, 'rye'), 10)
    near(hay.drying().amount, 10)
    near(hay.drying().wet, 1)
  })
})

describe('burning hay in the furnace', () => {
  test('gives the energy of its species, over the few seconds it burns', () => {
    const hay = stocked(createHay(P()), { fescue: 10, stormgrass: 2 })
    const all = 10 * fuel.fescue + 2 * fuel.stormgrass
    near(hay.burn(), all)
    assert.deepEqual(hay.stock(), [])
    assert.equal(hay.energy, 0)
    run(hay, H.burn / 2)
    assert.ok(hay.energy > 0.3 * all && hay.energy < 0.7 * all, `half way: ${hay.energy} of ${all}`)
    assert.ok(hay.fire() > 0)
    run(hay, H.burn / 2 + 0.1)
    near(hay.energy, all)
    assert.equal(hay.fire(), 0)
  })

  test('one species at a time, if you like', () => {
    const hay = stocked(createHay(P()), { fescue: 10, stormgrass: 2 })
    near(hay.burn('stormgrass'), 2 * fuel.stormgrass)
    near(have(hay, 'fescue'), 10)
    near(have(hay, 'stormgrass'), 0)
  })

  test('nothing burns that is not there, nor grass that is still wet', () => {
    const hay = createHay(P())
    hay.gather('fescue', 10)
    assert.equal(hay.burn(), 0)
    assert.equal(hay.burn('halflight'), 0)
    run(hay, H.burn + 1)
    assert.equal(hay.energy, 0)
    near(hay.drying().amount, 10)
  })

  test('drying over a fire lights it too, and gives no energy', () => {
    const hay = stocked(createHay(P()), { fescue: 20 })
    hay.gather('rye', 10)
    assert.equal(hay.fire(), 0)
    hay.dry()
    hay.step(1 / 60, 0)
    assert.ok(hay.fire() > 0)
    run(hay, H.fireDry + 0.1)
    assert.equal(hay.fire(), 0)
    assert.equal(hay.energy, 0)
  })

  test("a species' special effect, once it has one, comes as its hay has burnt", () => {
    const came = []
    const hay = stocked(createHay(P(), { stormgrass: (amount) => came.push(amount) }), { fescue: 10, stormgrass: 2 })
    hay.burn()
    run(hay, H.burn * 0.8)
    assert.deepEqual(came, [])
    run(hay, H.burn * 0.3)
    assert.equal(came.length, 1)
    near(came[0], 2)
  })
})

test('the stock is listed richest first, with what each is worth', () => {
  const hay = stocked(createHay(P()), { fescue: 10, stormgrass: 2, moonfescue: 3 })
  assert.deepEqual(hay.stock().map((h) => h.key), ['stormgrass', 'moonfescue', 'fescue'])
  assert.deepEqual(hay.stock().map((h) => h.fuel), [fuel.stormgrass, fuel.moonfescue, fuel.fescue])
})
