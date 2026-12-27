import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { drawing, racks, route, fleet, task, able, there, about, glow, VIEW } from '../src/ship.js'
import { RESEARCH, BUILD, PLANETS, RULES, SPECIES } from '../src/data.js'

const SMALL = [400, 94] // how wide and high the two lower windows are drawn
const run = (sim, s) => { for (let i = 0; i < s * 10; i++) sim.step(0.1) }
const rich = (sim) => {
  sim.S.energy = 1e8
  for (const kind of ['el', 'drops']) for (const k in sim.S[kind]) sim.S[kind][k] = 1e6
}
const learn = (sim, ...ids) => ids.forEach((id) => { assert.ok(sim.research(id), id); sim.S.lab.left = 0; sim.step(0.1) })
const learnAll = (sim, each = () => {}) => {
  const next = () => Object.keys(RESEARCH).find((id) => sim.S.research[id] < RESEARCH[id].max && sim.open(RESEARCH[id].needs))
  for (let id; (id = next());) { learn(sim, id); each(id) }
  for (const id in RESEARCH) assert.equal(sim.S.research[id], RESEARCH[id].max, id)
}
const look = (pieces) => pieces.map((p) => p.svg).join('')
// the rectangles in some SVG, as [left, top, right, bottom]
const boxes = (svg) => [...svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number)).map(([x, y, w, h]) => [x, y, x + w, y + h])

test('the ship starts bare, with nothing on it that is not there yet', () => {
  const sim = createSim()
  assert.deepEqual(there(sim).toSorted(), ['cockpit', 'furnace'])
  for (const group of ['wings', 'tiles', 'drum', 'control', 'funnel', 'dock']) assert.ok(!drawing(sim).some((p) => p.group === group), group)
})

test('everything built on the ship and every level of every upgrade changes how it looks', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  let was = look(drawing(sim))
  const changed = (what) => { const now = look(drawing(sim)); assert.notEqual(now, was, what); was = now }
  for (const id of ['extractor', 'composter']) { assert.ok(sim.build(id)); changed(id) }
  learnAll(sim, (id) => changed(`${id} ${S.research[id]}`))
  while (!sim.full('panel')) { assert.ok(sim.build('panel')); changed(`panel ${S.built.panel}`) }
  const keys = drawing(sim).map((p) => p.key)
  assert.equal(new Set(keys).size, keys.length) // (they tell the pieces apart as the drawing changes)
})

test('every solar panel is a rectangle of its own on the wings, which grow to hold them', () => {
  const sim = createSim(), { S } = sim, middle = VIEW[1] / 2
  rich(sim)
  learn(sim, 'solar')
  const span = () => { // how far out the wings reach
    const ys = drawing(sim).filter((p) => p.group === 'wings').flatMap((p) => [...p.svg.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => +m[1]))
    return [Math.min(...ys), Math.max(...ys)]
  }
  const bare = span()
  for (let n = 1; n <= BUILD.panel.max; n++) {
    assert.ok(sim.build('panel'))
    const tiles = drawing(sim).filter((p) => p.group === 'tiles').map((p) => boxes(p.svg)), all = tiles.flat(), [top, bottom] = span()
    assert.ok(tiles.length === n && all.length === n, `${n}: ${tiles.length}`)
    assert.ok(Math.abs(all.filter((b) => b[3] < middle).length - all.filter((b) => b[1] > middle).length) <= 1) // as many on each wing
    for (const [x0, y0, x1, y1] of all) assert.ok(y0 > top && y1 < bottom && x0 > 0 && x1 < VIEW[0], `${n}`)
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1], `${n}: two overlap`)))
  }
  const full = span()
  assert.ok(full[0] < bare[0] - 40 && full[1] > bare[1] + 40)
  assert.ok(full[0] > 0 && full[1] < VIEW[1])
})

test('the panels are bright in the sun, dark at night, and half bright with moonlight panels', () => {
  const sim = createSim(), at = (phase) => { while (sim.clock(0).phase !== phase) sim.step(0.1); Object.assign(sim.S.planets[0], { weather: 0, spell: 1e3 }); return glow(sim) }
  assert.equal(at('Day'), 1)
  const dark = at('Night')
  assert.ok(dark > 0 && dark < 0.4) // (still there to be seen)
  sim.S.research.moonlight = 1
  assert.ok(glow(sim) > dark + 0.2 && glow(sim) < 1)
})

test('a part leads to what can still be built or upgraded, and to its own tab once nothing can', () => {
  const sim = createSim(), to = (id) => about(sim, id).to
  rich(sim)
  assert.deepEqual(to('furnace'), ['Research', 'furnace'])
  assert.deepEqual(to('cockpit'), ['Planets'])
  sim.build('extractor'); sim.build('composter')
  learn(sim, 'solar', 'bots', 'conveyor')
  assert.deepEqual(to('panels'), ['Ship', 'panel'])
  assert.deepEqual(to('dock'), ['Ship', 'ship'])
  sim.build('ship')
  assert.deepEqual(to('dock'), ['Research', 'shiphold'])
  assert.deepEqual(to('extractor'), ['Extractor'])
  assert.deepEqual(to('composter'), ['Research', 'compostspeed'])
  assert.deepEqual(to('control'), ['Research', 'botspeed'])
  learnAll(sim)
  assert.deepEqual(to('furnace'), ['Furnace'])
  assert.deepEqual(to('composter'), ['Composter'])
  assert.deepEqual(to('control'), ['Ship', 'mower'])
  assert.deepEqual(to('dock'), ['Ship', 'ship'])
  assert.equal(there(sim).length, 7)
})

test('a part says what it is and how far it has come', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'solar', 'furnace', 'furnace', 'bots', 'conveyor', 'shiphold', 'shipspeed', 'shiphold')
  for (let i = 0; i < 46; i++) sim.build('panel')
  assert.equal(about(sim, 'dock').name, `Conveyor ship dock, 3 of ${Object.values(RESEARCH).reduce((n, r) => n + (r.group === 'Conveyor ships' ? r.max : 0), 0)} upgrades`)
  assert.equal(about(sim, 'panels').name, 'Solar panels, 46 of 100')
  assert.equal(about(sim, 'furnace').name, `Furnace, 2 of ${RESEARCH.furnace.max} upgrades`)
  assert.match(about(sim, 'furnace').more, /Nothing queued/)
  S.grass.rye = 100; sim.enqueue('furnace', 'rye')
  assert.match(about(sim, 'furnace').more, /Ryegrass/)
  for (const id of ['ship', 'bots', 'flights', ...there(sim)]) for (const text of [about(sim, id).name, about(sim, id).more]) assert.ok(text && !/undefined|NaN|null/.test(text), `${id}: ${text}`)
})

test('the words beside the ship are short, also on the way to a planet, to stay clear of the wings', () => {
  const sim = createSim()
  rich(sim)
  PLANETS.forEach((planet, p) => {
    if (p) {
      sim.travel(p)
      const { name } = about(sim, 'ship')
      assert.ok(sim.S.travel && name.includes(planet.name) && name.length <= 20, name)
      run(sim, 13)
    }
    assert.deepEqual([about(sim, 'ship').name, about(sim, 'ship').more], ['Your ship', 'Click a part to upgrade it'])
  })
})

test('an empty window says what comes first, and one with something in it how many there are', () => {
  const sim = createSim(), say = (id) => [about(sim, id).name, about(sim, id).more].join(' | ')
  assert.deepEqual([say('bots'), say('flights')], ['Bots | Research mowing bots first', 'Conveyor ships | Research them first'])
  rich(sim)
  learn(sim, 'bots', 'conveyor')
  assert.deepEqual([say('bots'), say('flights')], ['Bots | None built yet', 'Conveyor ships | None built yet'])
  sim.build('mower'); sim.build('ship'); sim.build('ship')
  assert.deepEqual([say('bots'), say('flights')], ['Bots, 1 | ', 'Conveyor ships, 2 | '])
  sim.S.ships[0].hold = { grass: { rye: 200, wild: 50 }, seeds: {}, drops: {} }
  assert.equal(say('flights'), 'Conveyor ships, 2 | with 250 grass')
})

test('every bot has a pod on the planet it was built on, and stays there', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'bots', 'sowers')
  assert.deepEqual(about(createSim(), 'pods-0').to, ['Research', 'bots']) // (there is nothing to build yet)
  const pods = (p, kind) => racks(sim, SMALL).filter((r) => r.group === `rack${p}` && r.key.startsWith(kind)).length
  assert.deepEqual([pods(0, 'mower'), pods(0, 'sower')], [0, 0])
  for (const id of ['mower', 'mower', 'sower']) assert.ok(sim.build(id))
  sim.travel(1)
  run(sim, RULES.trip + 1)
  assert.ok(sim.build('sower'))
  assert.deepEqual([pods(0, 'mower'), pods(0, 'sower'), pods(1, 'mower'), pods(1, 'sower')], [2, 1, 0, 1])
  assert.equal(about(sim, 'pods-0').name, 'Meadow, 2 mowing, 1 sowing')
  S.planets[0].crop = 'wild'
  assert.match(about(sim, 'pods-0').more, /Wild/)
  assert.deepEqual(about(sim, 'pods-1').to, ['Ship', 'mower']) // (bots are built where you are)
  assert.deepEqual(about(sim, 'pods-0').to, ['Planets', 0])
  S.energy = 0
  assert.match(about(sim, 'pods-0').more, /No energy/)
  assert.match(about(sim, 'pods-4').name, /not reached/)
  assert.deepEqual(about(sim, 'pods-4').to, ['Planets', 4])
})

test('the pods keep to their own planet in a window of any size, and a number stands for those there is no room for', () => {
  const sim = createSim(), { S } = sim
  for (const P of (S.planets = PLANETS.map(() => structuredClone(S.planets[0])))) P.bots = { mower: Array(30).fill(0), sower: [0] }
  for (const [w, h, least] of [[242, 75, 4], [278, 94, 7], [302, 94, 10], [416, 75, 8], [738, 94, 10]]) {
    const all = racks(sim, [w, h]), ends = PLANETS.map((_, p) => {
      const mine = all.filter((r) => r.group === `rack${p}` && r.key !== 'hit'), drawn = mine.filter((r) => /^(mower|sower)/.test(r.key)).length
      assert.ok(drawn >= least && look(mine).includes(`+${31 - drawn}<`), `${w}: ${drawn}`)
      const at = mine.flatMap((r) => boxes(r.svg))
      for (const [, y0, , y1] of at) assert.ok(y0 >= 0 && y1 <= h, `${w} ${h}`)
      return [Math.min(...at.map((b) => b[0])), Math.max(...at.map((b) => b[2]))]
    })
    assert.ok(ends[0][0] >= 0 && ends.at(-1)[1] <= w)
    for (let p = 1; p < ends.length; p++) assert.ok(ends[p][0] - ends[p - 1][1] >= 4, `${w}: ${ends[p - 1]} | ${ends[p]}`)
  }
  for (const size of [[0, 0], [40, 94]]) assert.doesNotMatch(look(racks(sim, size)), /(width|height)="-/) // (while the page is folded away)
})

const { ship: HOLD, shipHop: HOP, shipFuel: FUEL, shipStop: STOP } = RULES
const EACH = `${(FUEL / HOP).toFixed(1)} energy a second`

test('a conveyor ship says what it carries, when it arrives and the fuel it takes, on the way and on each planet', () => {
  const sim = createSim(), { S } = sim, say = () => [about(sim, 'flight-0').name, about(sim, 'flight-0').more], list = () => { const { doing, more, fuel } = task(sim, sim.flights()[0]); return [doing, more, fuel] }
  rich(sim)
  learn(sim, 'bots', 'conveyor')
  sim.steer(false)
  sim.build('ship')
  assert.equal(say()[0], 'Ship 1 on Meadow, standing by')
  assert.deepEqual(list(), ['Standing by', 'You are on its planet', `${EACH} in flight`])
  for (const p of [1, 2]) { sim.travel(p); run(sim, RULES.trip + 1) }
  assert.deepEqual(list().slice(0, 2), ['Waiting', 'Nothing to fetch yet'])
  const { depot } = S.planets[0]
  depot.grass.rye = 40
  assert.deepEqual(list().slice(0, 2), ['Waiting', `40 of ${HOLD} grass, not worth the fuel yet`])
  depot.grass = { sunwheat: HOLD / 2 }
  assert.deepEqual(list().slice(0, 2), ['Loading', `${HOLD / 2} of ${HOLD} grass`])
  assert.deepEqual(say(), ['Ship 1 on Meadow, loading', `${HOLD / 2} of ${HOLD} grass. Leaves when full, or after ${RULES.shipWait} s`])
  Object.assign(depot, { grass: { fescue: HOLD / 4, rye: (HOLD * 3) / 4 }, seeds: { rye: 5, fescue: 2 }, drops: { root: 1 } })
  sim.step(0.1)
  const cargo = `${(HOLD * 3) / 4} Ryegrass, ${HOLD / 4} Fescue, 7 seeds, 1 Old root`
  assert.deepEqual([list(), say()], [['Loading', cargo, `${EACH} in flight`], ['Ship 1 on Meadow, loading', cargo]])
  run(sim, STOP - 0.1 + HOP / 2) // on its way: what it burns is still to be paid
  assert.deepEqual(list(), [`Back in ${HOP / 2 + STOP + HOP} s`, cargo, `${EACH}, ${FUEL / 2} so far`])
  assert.deepEqual(say(), [`Ship 1 to Marsh, arrives in ${HOP / 2 + STOP + HOP} s`, `From Meadow with ${cargo}`])
  sim.send(0, 1) // (what it carries is from Meadow all the same)
  assert.match(say()[1], /^From Meadow with/)
  sim.send(0, 0)
  run(sim, HOP / 2 + STOP / 2) // refuelling on the way: it is still on its way
  assert.deepEqual(list(), [`Back in ${Math.ceil(STOP / 2 + HOP)} s`, cargo, `${EACH}, ${FUEL} paid`])
  S.energy = 0
  S.tune.life = 0
  run(sim, STOP / 2 + HOP + STOP / 2)
  assert.deepEqual(list().slice(0, 2), ['Unloading', cargo])
  assert.deepEqual(say(), ['Ship 1 on Marsh, unloading', cargo])
  run(sim, STOP)
  assert.deepEqual(list(), ['No energy to refuel', 'Empty', `${EACH}, ${FUEL} to pay`])
  assert.deepEqual(say(), ['Ship 1 on Marsh, no energy to refuel', `Waiting for ${FUEL} energy`])
  S.energy = 1e4
  run(sim, HOP / 2)
  assert.deepEqual(list(), [`There in ${HOP / 2 + STOP + HOP} s`, 'Empty', `${EACH}, ${FUEL / 2} so far`])
  assert.deepEqual(say(), [`Ship 1 to Meadow, arrives in ${HOP / 2 + STOP + HOP} s`, 'Empty, to fetch the next load'])
  assert.deepEqual(about(sim, 'flight-0').to, ['Ship', 'ship-0']) // (its row in the list of ships)
  S.ships[0].hold = { grass: { rye: 20, gone: 7 }, seeds: {}, drops: { gone: 1 } } // from before something was taken out of data.js
  assert.equal(list()[1], '20 Ryegrass')
  S.research.shipburn = 1
  assert.equal(list()[2], 'Burns some of its own grass')
})

test('what conveyor ships can do by now is one sentence, with every upgrade in it', () => {
  const sim = createSim(), { S } = sim
  assert.equal(able(S), 'Each carries 360 grass, takes 8 s and 64 energy from planet to planet, refuels at every planet and stops for 1 s.')
  const seen = new Set([able(S)])
  for (const id of ['shiphold', 'shipspeed', 'shipfuel', 'shiptank', 'shipstop']) for (S.research[id] = 1; S.research[id] < RESEARCH[id].max; S.research[id]++) {
    assert.ok(!seen.has(able(S)), `${id} ${S.research[id]}`)
    seen.add(able(S))
  }
  assert.equal(able(S), 'Each carries 900 grass, takes 3.2 s and 32 energy from planet to planet, reaches any planet on one tank and stops for 0.25 s.')
  S.research.shiptank = 2
  assert.match(able(S), /refuels every 3 planets/)
  S.research.shipburn = 1
  assert.match(able(S), /32 energy, or grass on the way back, from planet to planet/)
})

test('a conveyor ship that is left to itself says why it waits', () => {
  const sim = createSim(), { S } = sim, say = () => [about(sim, 'flight-0').name, about(sim, 'flight-0').more, task(sim, sim.flights()[0]).doing, task(sim, sim.flights()[0]).more]
  rich(sim)
  learn(sim, 'bots', 'conveyor')
  sim.build('ship')
  sim.travel(1)
  run(sim, RULES.trip + 1)
  S.planets[0].depot.grass.rye = 5
  assert.deepEqual(say(), ['Ship 1 on Meadow, waiting', `5 of ${HOLD} grass, not worth the fuel yet`, 'Waiting', `5 of ${HOLD} grass, not worth the fuel yet`])
  S.planets[0].depot.grass.sunwheat = HOLD / 2
  assert.deepEqual(say().slice(2), ['Loading', `${HOLD / 2 + 5} of ${HOLD} grass`])
  run(sim, RULES.shipWait + 2 * STOP + HOP + 1)
  assert.deepEqual([say()[0], say()[2]], ['Ship 1 on Stream, standing by', 'Standing by'])
  assert.ok(say().every((t) => t && !/undefined|NaN|null/.test(t)))
})

test('of several conveyor ships on a planet, only the one that takes the grass says that it is loading', () => {
  const sim = createSim(), { S } = sim, say = () => sim.flights().map((f) => { const { doing, more } = task(sim, f); return `${doing} | ${more}` })
  rich(sim)
  learn(sim, 'bots', 'conveyor')
  for (let i = 0; i < 3; i++) sim.build('ship')
  sim.steer(false)
  sim.travel(1)
  run(sim, RULES.trip + 1)
  S.planets[0].depot.grass.sunwheat = HOLD / 2
  run(sim, 1)
  assert.deepEqual(say(), [`Loading | ${HOLD / 2} of ${HOLD} grass`, 'Waiting | Ship 1 loads first', 'Waiting | Ship 1 loads first'])
  assert.deepEqual([about(sim, 'flight-2').name, about(sim, 'flight-2').more], ['Ship 3 on Meadow, waiting', 'Ship 1 loads first'])
  run(sim, RULES.shipWait) // (it has all of it on board, and the next one is waiting for more)
  assert.deepEqual(say().slice(1), ['Waiting | Nothing to fetch yet', 'Waiting | Ship 2 loads first'])
})

test('the map shows every planet, and marks the one the ship is on', () => {
  const sim = createSim(), here = () => route(sim, SMALL).filter((r) => r.svg.includes('data-here')).map((r) => r.key)
  assert.equal(route(sim, SMALL).filter((r) => r.key.startsWith('planet')).length, PLANETS.length)
  assert.deepEqual(here(), ['planet0'])
  rich(sim)
  sim.travel(1)
  assert.deepEqual(here(), ['planet1'])
})

// where conveyor ships are drawn, given as [x, whether loaded, the planet it flies to or null when it is on one]
const spots = (ships, size = SMALL, at = 4, lanes, research = {}) => {
  const sim = createSim()
  sim.S.at = at
  Object.assign(sim.S.research, research)
  sim.S.ships = ships.map(([x, loaded, to]) => ({ home: to ?? x, x, up: to !== null, range: 1, stop: 0, owed: 0, hold: loaded ? { grass: { rye: 100 }, seeds: {}, drops: {} } : null, wait: 0 }))
  return fleet(sim, size, lanes)
}

test('a conveyor ship moves along the map with its load above and without it below, and heads where it is going', () => {
  const planet = (p) => 400 * ((p + 0.5) / PLANETS.length)
  const there = [0, 1, 2.5, 4].map((x) => spots([[x, true, 4]])[0]), back = [4, 2.5, 1, 0].map((x) => spots([[x, false, 0]])[0])
  assert.ok(there.every((s, i) => !s.back && (!i || s.x > there[i - 1].x)) && back.slice(0, -1).every((s, i) => s.back && (!i || s.x < back[i - 1].x)))
  assert.ok(Math.abs(there[0].x - planet(0)) <= 1 && Math.abs(there[3].x - planet(4)) <= 1)
  assert.ok(there[0].y < back[0].y)
  assert.deepEqual(spots([[1, false, null], [2, true, 4]]).map((s) => s.id), ['flight-0', 'flight-1'])
})

// the ends of a conveyor ship and its flame, flying to the right: [the furthest back, the furthest to the front]
const ends = (svg) => { const xs = [...svg.matchAll(/M(-?[\d.]+) -?[\d.]+h(-?[\d.]+)a(-?[\d.]+)/g)].map((m) => +m[1] + +m[2] + +m[3]), tips = [...svg.matchAll(/[ML](-?[\d.]+)/g)].map((m) => +m[1]), tail = [...svg.matchAll(/M(-?[\d.]+) -?[\d.]+l(-?[\d.]+)/g)].map((m) => +m[1] + +m[2]); return [Math.min(...tips, ...tail), Math.max(...xs)] }
const ALL = { shiphold: RESEARCH.shiphold.max, shipspeed: RESEARCH.shipspeed.max }

test('bigger holds make the conveyor ships longer, and faster engines their flames, each time by a little', () => {
  const size = (research, to = 4) => { const [tail, nose] = ends(spots([[2.2, true, to]], SMALL, 4, [], research)[0].svg); return nose - tail }
  for (const id in ALL) for (let n = 1; n <= ALL[id]; n++) assert.ok(size({ [id]: n }) - size({ [id]: n - 1 }) >= 0.9, `${id} ${n}`)
  assert.ok(size(ALL) < 1.6 * size({}))
})

test('the dock has a berth on each side for a conveyor ship, solid while one is there and dashed while it is out', () => {
  const sim = createSim(), { S } = sim, dashed = () => drawing(sim).filter((p) => p.group === 'dock' && p.svg.includes('stroke-dasharray')).length
  rich(sim)
  learn(sim, 'bots', 'conveyor')
  assert.equal(dashed(), 2) // (there is none yet)
  sim.build('ship')
  assert.equal(dashed(), 1)
  sim.build('ship'); sim.build('ship')
  assert.equal(dashed(), 0)
  sim.travel(1)
  assert.equal(dashed(), 2)
  sim.steer(false)
  run(sim, RULES.trip + 1)
  assert.equal(dashed(), 2)
  S.planets[0].depot.grass.rye = HOLD
  run(sim, STOP + HOP + STOP / 2) // it is unloading
  assert.equal(dashed(), 1)
  const hold = () => drawing(sim).find((p) => p.key === 'hold-1').svg, room = () => boxes(hold()).map(([l, , r]) => r - l)
  assert.ok(hold().includes('fill="currentColor"') && !room().length) // (solid up to the nose)
  S.ships[0].hold.grass.rye = HOLD / 2
  assert.ok(!/<path[^>]*fill="currentColor"/.test(hold()) && room()[0] > 8 && room()[0] < 16)
  run(sim, STOP)
  assert.equal(dashed(), 2)
})

test('conveyor ships at the same place are drawn side by side, and one behind the other when there are many', () => {
  const apart = ([a, b]) => Math.abs(a.x - b.x) >= 24 || Math.abs(a.y - b.y) >= 11
  const pairs = (l) => l.flatMap((a, i) => l.slice(i + 1).map((b) => [a, b]))
  for (const [size, lanes] of [[[400, 94], 3], [[738, 75], 2]]) for (const [x, loaded, to] of [[1, false, null], [2.2, true, 4], [2.2, false, 0], [4, false, null]]) {
    const all = spots(Array.from({ length: lanes * 2 }, () => [x, loaded, to]), size)
    assert.ok(pairs(all).every(apart), `${size} ${x}: ${all.map((s) => [Math.round(s.x), s.y])}`)
    assert.equal(new Set(all.map((s) => s.y)).size, lanes)
  }
  // however many, and wherever: none of them leaves the window, with its flame, its nose or a side, and however big it is by then
  for (const research of [{}, ALL]) for (const [w, h] of [[242, 75], [400, 94], [738, 94]]) for (const [x, loaded, to] of [[0, true, 5], [0, false, null], [0.1, false, 0], [2, true, 5], [4.9, true, 5], [5, false, 0], [5, false, null]]) {
    for (const { x: mid, y, back, svg } of spots(Array.from({ length: 12 }, () => [x, loaded, to]), [w, h], 5, [], research)) {
      const [tail, nose] = ends(svg), [l, r] = back ? [mid - nose, mid - tail] : [mid + tail, mid + nose]
      assert.ok(l >= 0 && r <= w && y >= 5 && y <= h - 5, `${w} ${x}: ${l} to ${r}, ${y}`)
    }
  }
  // and so it is wherever they are on their way, unless they have only just left the planet at the edge
  let seed = 5
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const size of [[258, 75], [400, 94], [738, 94]]) for (let i = 0; i < 300; i++) {
    const all = spots(Array.from({ length: 8 }, () => { const loaded = any() < 0.6; return [any() * 5, loaded, loaded ? 5 : 0] }), size, 5).filter((s) => s.x > 30 && s.x < size[0] - 30)
    assert.ok(pairs(all).every(apart), `${size}: ${all.map((s) => [Math.round(s.x), s.y].join(' ')).join(', ')}`)
  }
  // apart from each other they all keep to the first lane
  assert.equal(new Set(spots([[0, true, 4], [1, true, 4], [2, true, 4], [3, true, 4]]).map((s) => s.y)).size, 1)
})

test('a conveyor ship keeps to its lane for as long as that is free', () => {
  const lanes = [], ys = (...xs) => spots(xs.map((x) => [x, true, 4]), SMALL, 4, lanes).map((s) => s.y)
  const [a, b] = ys(2, 2.1)
  assert.notEqual(a, b)
  assert.deepEqual(ys(3.5, 2.2), [a, b]) // (the first has flown on)
  assert.deepEqual(ys(0, 3), [a, b])
  assert.equal(new Set(ys(3, 3, 3)).size, 3) // (three at once: the third has to find another)
})

test('flames come out of a conveyor ship for as long as it flies', () => {
  const lit = (ship) => spots([ship])[0].svg.includes('burn')
  assert.deepEqual([[2.2, true, 4], [2.2, false, 0], [1, false, null]].map(lit), [true, true, false])
})

test('the composter has a notch that turns with it, clear of its blades', () => {
  const sim = createSim(), { S } = sim
  S.built.composter = 1
  for (let n = 0; n <= RESEARCH.compostspeed.max; n++) {
    S.research.compostspeed = n
    const turning = drawing(sim).filter((p) => p.group === 'blades'), ring = turning.find((p) => p.key === 'ring')
    // the ring is one arc, from one side of the notch round to the other
    const [, x0, y0, r, , x1, y1] = ring.svg.match(/d="M([\d.]+) ([\d.]+)A([\d.]+) ([\d.]+) 0 1 1 ([\d.]+) ([\d.]+)"/).map(Number)
    const turn = (x, y) => ((Math.atan2(x - 288, VIEW[1] / 2 - y) * 180) / Math.PI + 360) % 360
    const notch = (turn(x0, y0) - turn(x1, y1) + 360) % 360, middle = (turn(x1, y1) + notch / 2) % 360
    assert.ok(notch > 25 && notch < 70, `${n}: ${notch}`)
    assert.ok(Math.abs(Math.hypot(x0 - 288, y0 - VIEW[1] / 2) - r) < 0.1)
    for (let i = 0; i < n; i++) { const off = Math.abs(((middle - (i * 360) / n + 540) % 360) - 180); assert.ok(off > 25, `${n}: ${off} from blade ${i}`) }
    assert.equal(turning.length, n + 1)
  }
})
