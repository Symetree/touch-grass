import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { craft as built } from '../src/fleet.js'
import { hand } from '../src/crew.js'
import { bot } from '../src/roam.js'
import { SHIP, empty, items, specs, helpers } from '../src/routes.js'
import { VIEW, drawing, there as parts, glow, about as aboutShip } from '../src/ship.js'
import { PLAN, FAVOURS, plan, doing, errand, crew, label, about as aboutPlanet } from '../src/planet.js'
import { route, fleet, voyage, task, figures, about as aboutMap } from '../src/map.js'
import { needs } from '../src/tree.js'
import { LIFT, WARM, PALE, reach, craft } from '../src/draw.js'
import { WINDOWS, arranged, swap, heights, width, under } from '../src/spots.js'
import { RULES, RESEARCH, BUILD, BASE, SHIPS, PLANETS, KEYS, SPECIES } from '../src/data.js'
import { run, until, away, there, flying, HOME, HOLD, HOP, FUEL, SUN, HAUL, PUMP, LAP } from './away.mjs'

const SIZE = [480, 190], SMALL = [370, 125] // how wide and high the map is in a large window and in a small one
const KINDS = Object.keys(SHIPS), HERE = Object.keys(BUILD).filter((id) => BUILD[id].here), MACHINES = ['furnace', 'extractor', 'composter']
const rich = (sim) => {
  sim.S.energy = 1e8
  for (const kind of ['el', 'drops']) for (const k in sim.S[kind]) sim.S[kind][k] = 1e7
}
// research, without the wait, and whatever it needs first
const learn = (sim, ...ids) => ids.forEach((id) => {
  if (sim.S.research[id] || sim.S.built[id]) return
  if (BUILD[id]) return assert.ok(sim.build(id), id)
  for (const need of [RESEARCH[id].needs ?? []].flat()) learn(sim, need)
  sim.S.research[id] = 1
})
const learnAll = (sim) => { rich(sim); learn(sim, ...Object.keys(RESEARCH)); for (const id in RESEARCH) sim.S.research[id] = RESEARCH[id].max }
// flies to planet p, without the wait
const land = (sim, p) => { rich(sim); assert.ok(sim.travel(p)); sim.S.travel.left = 0.05; sim.step(0.1); assert.equal(sim.S.travel, null) }
const look = (pieces) => pieces.map((p) => `${p.group} ${p.key} ${p.at ?? ''} ${p.big ?? ''} ${p.full ?? ''} ${p.svg}`).join('\n')
const find = (pieces, key) => pieces.find((p) => p.key === key)
// the rectangles in some SVG, as [left, top, right, bottom], where they come to stand once all around them is moved, scaled and turned
const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f]
const matrix = (all = '') => [...all.matchAll(/(\w+)\(([^)]+)\)/g)].reduce((m, [, how, by]) => {
  const [x, y = how === 'scale' ? x : 0] = by.split(' ').map(Number), t = (x * Math.PI) / 180
  return times(m, how === 'translate' ? [1, 0, 0, 1, x, y] : how === 'scale' ? [x, 0, 0, y, 0, 0] : [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0])
}, [1, 0, 0, 1, 0, 0])
function boxes(svg) {
  const out = [], around = [matrix()]
  for (const [tag] of svg.matchAll(/<[^>]+>/g)) {
    const val = (k) => tag.match(new RegExp(` ${k}="([^"]+)"`))?.[1]
    if (tag === '</g>') around.pop()
    if (!/^<(g|rect)\b/.test(tag)) continue
    const m = times(around.at(-1), matrix(val('transform')))
    if (tag.startsWith('<g')) { around.push(m); continue }
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => +val(k)), [a, b, c, d, e, f] = m
    const ends = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([x, y]) => [a * x + c * y + e, b * x + d * y + f]), [xs, ys] = [0, 1].map((n) => ends.map((p) => p[n]))
    out.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)])
  }
  return out
}
// (what moves is placed to a tenth of a pixel)
const cover = (a, b) => a[0] < b[2] - 0.11 && b[0] < a[2] - 0.11 && a[1] < b[3] - 0.11 && b[1] < a[3] - 0.11
const apart = (list, what) => list.forEach((a, i) => list.slice(i + 1).forEach((b) => assert.ok(!cover(a, b), `${what ?? ''} ${a} covers ${b}`)))
const inside = ([x0, y0, x1, y1], [w, h], what) => assert.ok(x0 >= -1e-6 && y0 >= -1e-6 && x1 <= w + 1e-6 && y1 <= h + 1e-6, `${what ?? ''} ${[x0, y0, x1, y1]} in ${w} x ${h}`)
const fine = (text, what) => assert.ok(text && !/undefined|NaN|null|Infinity|\[object/.test(text), `${what}: ${text}`)

// ---- all three ---------------------------------------------------------------------------------------------------------------

test('everything that can be built or researched can be seen on the ship, on the planet or on the map', () => {
  const sim = createSim(), { S } = sim, all = () => look([...drawing(sim), ...plan(sim, 0), ...route(sim, SIZE), ...fleet(sim, SIZE)])
  rich(sim)
  let was = all()
  const changed = (what) => { const now = all(); assert.notEqual(now, was, what); was = now }
  const make = () => { // (one of everything, as soon as it can be built. No time passes, so nothing changes by itself)
    for (const id in BASE) if (!S.planets[0].built[id] && sim.open(BASE[id].needs)) { assert.ok(sim.settle(id), id); changed(`${id} on the planet`) }
    for (const id in BUILD) if (!S.built[id] && sim.open(BUILD[id].needs)) {
      if (SHIPS[id] && sim.slip() === undefined) { assert.ok(sim.settle('port')); changed('port') } // (a ship needs a dock)
      assert.ok(sim.build(id), id)
      changed(id)
    }
  }
  make()
  for (let id; (id = Object.keys(RESEARCH).find((id) => S.research[id] < RESEARCH[id].max && sim.open(RESEARCH[id].needs)));) { S.research[id]++; changed(`${id} ${S.research[id]}`); make() }
  for (const id in RESEARCH) assert.equal(S.research[id], RESEARCH[id].max, id)
  for (const id of ['panel', 'crew']) while (!sim.full(id)) { assert.ok(sim.build(id)); changed(`${id} ${S.built[id]}`) }
  for (const id in BASE) while (!sim.baseFull(id, 0)) { assert.ok(sim.settle(id)); changed(`${id} ${S.planets[0].built[id]}`) }
  for (const pieces of [drawing(sim), plan(sim, 0), [...route(sim, SIZE), ...fleet(sim, SIZE)]]) { // (by these the page tells them apart as they change)
    const names = pieces.map((p) => `${p.group}/${p.key}`)
    assert.equal(new Set(names).size, names.length)
  }
})

// where a click can lead: tabs, and the rows in them
const ROWS = { Research: Object.keys(RESEARCH), Build: ['panel', 'crew', ...HERE, ...Object.keys(BASE), ...KINDS], Utilities: ['sower', 'utility', 'store', ...MACHINES], Ship: ['crew'], Planets: PLANETS.map((_, p) => p), Furnace: [], Extractor: [], Composter: [] }
test('whatever state things are in, every part has something sensible to say, and leads to a tab and a row that there is', () => {
  const sim = createSim(), { S } = sim, seen = new Set(), said = new Set()
  const check = (when) => {
    const all = [...parts(sim).map((id) => aboutShip(sim, id)), ...S.planets.flatMap((P, p) => (P ? ['field', 'store', 'pad', 'utility', ...Object.keys(BASE)].map((id) => aboutPlanet(sim, p, id)) : []))]
    all.push(...S.ships.map((_, i) => aboutMap(sim, `flight-${i}`)), ...PLANETS.map((_, p) => aboutMap(sim, `planet-${p}`)), aboutMap(sim, 'own'))
    for (const { name, more, to, planet } of all) {
      fine(name, when); fine(more, `${when}, ${name}`)
      if (planet !== undefined) { assert.ok(PLANETS[planet]); continue }
      const [tab, row] = to, rows = tab === 'Conveyors' ? S.ships.map((_, i) => `ship-${i}`) : ROWS[tab]
      assert.ok(rows && (row === undefined || rows.includes(row)), `${when}, ${name}: ${to}`)
      seen.add(tab)
    }
    for (const w of [aboutShip(sim, 'ship'), aboutMap(sim, 'flights')]) { fine(w.name, when); assert.doesNotMatch(w.more, /undefined|NaN|null/) }
    for (const [end, o] of [[SHIP, S], ...S.planets.map((P, p) => [p, P])]) if (o) {
      if (o.bots.utility.length) fine(crew(S, end), `${when}, bots of ${end}`)
      for (const t of [...(end === SHIP ? [] : MACHINES.map((m) => doing(sim, end, m))), ...o.bots.utility.map((b) => errand(sim, end, b))]) { fine(t, `${when}, at ${end}`); said.add(t.split(' ')[0]) }
    }
    sim.flights().forEach((f) => { const { doing, more, fuel } = task(sim, f); [doing, more, fuel].forEach((t) => fine(t, `${when}, ${f.kind} ${f.i}`)); said.add(doing.split(' ')[0]) })
  }
  check('at the start')
  rich(sim)
  learn(sim, 'bots', 'ports', 'furnaces')
  check('with nothing built')
  learnAll(sim)
  for (let p = 0; p < 4; p++) {
    if (p) { rich(sim); assert.ok(sim.travel(p)); check(`on the way to ${p}`); S.travel.left = 1; run(sim, 2) }
    if (p === 2) continue // (left as it is)
    for (const id in BASE) assert.ok(sim.settle(id), id)
    for (const id of [...HERE, 'utility', 'utility', ...KINDS, ...(p === 3 ? ['crew', 'crew', 'crew'] : [])]) { if (SHIPS[id] && sim.slip() === undefined) sim.settle('port'); assert.ok(sim.build(id), id) }
    Object.assign(S.planets[p], { crop: 'fescue', feeding: true })
    check(`with one of everything on ${p}`)
  }
  let seed = 11
  const any = (list) => list[(seed = (seed * 16807) % 2147483647) % list.length]
  for (let i = 0; i < 160; i++) {
    const s = i % S.ships.length, o = any([S, ...S.planets.filter(Boolean)]), b = any(o.bots.utility)
    if (any([1, 0])) sim.order(s, { from: any([SHIP, 0, 1, 2, 3]), to: any([SHIP, 0, 1, 2, 3]), what: any(['any', 'energy', 'grass', 'seeds', 'el', 'C', 'rye', 'fertilizer']), mode: any(['repeat', 'once', 'off']) })
    else sim.steer(true, s)
    if (b && any([1, 0])) Object.assign(b, { auto: any([true, false]), to: any([...MACHINES, 'ships']), grass: any(['any', 'rye']) })
    if (any([1, 0, 0])) o.energy = any([0, 100, o === S ? 1e6 : sim.capacity(S.planets.indexOf(o))])
    if (any([1, 0, 0])) o.grass[any(KEYS)] = any([0, 40, 50000])
    if (any([1, 0, 0])) o.favour = any([null, ...Object.keys(FAVOURS)])
    if (any([1, 0, 0])) sim.hand(s, any(['unload', 'load', 'fuel']))
    if (any([1, 0, 0, 0, 0, 0]) && !S.travel) sim.travel(any([0, 1, 2, 3]))
    run(sim, any([0.3, 3, 25]))
    check(`step ${i}`)
  }
  assert.ok(['Build', 'Utilities', 'Conveyors', 'Research', 'Ship'].every((t) => seen.has(t)), [...seen].join())
  for (const word of ['To', 'Loading', 'Unloading', 'Refuelling', 'Waiting', 'Standing', 'Taking', 'On']) assert.ok(said.has(word), `${word} in ${[...said]}`) // (so most of what there is to say has been)
})

test('a part of the planet leads to where it is built, and once it is there to where it is set, if there is something to set', () => {
  const sim = createSim(), to = (id) => aboutPlanet(sim, 0, id).to
  assert.deepEqual(to('field'), ['Research', 'bots'])
  learnAll(sim)
  assert.deepEqual(to('field'), ['Build', 'mower'])
  for (const id of ['utility', ...Object.keys(BASE)]) assert.deepEqual(to(id), ['Build', id])
  for (const id of HERE) assert.ok(sim.build(id), id)
  for (const id in BASE) assert.ok(sim.settle(id), id)
  assert.deepEqual(to('field'), ['Utilities', 'sower'])
  for (const id of ['utility', 'furnace', 'extractor', 'composter', 'store']) assert.deepEqual(to(id), ['Utilities', id])
  for (const id of ['silo', 'seedbank', 'port', 'array']) assert.deepEqual(to(id), ['Build', id])
})

// ---- your ship ---------------------------------------------------------------------------------------------------------------

test('the ship starts bare, with nothing on it that is not there yet', () => {
  const sim = createSim()
  assert.deepEqual(parts(sim).toSorted(), ['cockpit', 'furnace'])
  for (const group of ['wings', 'tiles', 'drum', 'control', 'crew', 'funnel', 'dock', 'moored', 'flame']) assert.ok(!drawing(sim).some((p) => p.group === group), group)
})

test('every solar panel is a rectangle of its own on the wings, which grow to hold them', () => {
  const sim = createSim(), middle = VIEW[1] / 2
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
    apart(all, n)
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
  assert.equal(glow(sim), glow(sim, 0)) // (as bright as the arrays on the same planet)
})

test('a part of the ship leads to what can still be built or upgraded, and to its own tab once nothing can', () => {
  const sim = createSim(), to = (id) => aboutShip(sim, id).to
  rich(sim)
  assert.deepEqual([to('furnace'), to('cockpit')], [['Research', 'furnace'], ['Planets']])
  learn(sim, 'extractor', 'composter', 'solar', 'conveyor')
  assert.deepEqual([to('panels'), to('dock'), to('extractor'), to('composter'), to('control')], [['Build', 'panel'], ['Build', 'ship'], ['Research', 'extractspeed'], ['Research', 'compostspeed'], ['Research', 'sowers']])
  assert.ok(sim.build('ship')) // (with no port on the planet yet it docks at your own)
  assert.deepEqual(to('dock'), ['Research', 'blitzes'])
  learnAll(sim)
  assert.deepEqual([to('furnace'), to('extractor'), to('composter'), to('control'), to('dock'), to('crew')], [['Furnace'], ['Extractor'], ['Composter'], ['Build', 'mower'], ['Conveyors'], ['Build', 'crew']])
  assert.ok(sim.build('crew'))
  assert.deepEqual(to('crew'), ['Ship', 'crew'])
  assert.equal(parts(sim).length, 8)
})

test('a part of the ship says what it is and how far it has come', () => {
  const sim = createSim(), { S } = sim, say = (id) => { const { name, more } = aboutShip(sim, id); return `${name} | ${more}` }
  rich(sim)
  learn(sim, 'solar', 'furnace', 'utilities', 'sowers', 'conveyor')
  Object.assign(S.research, { furnace: 2, shiphold: 2, shipspeed: 1 })
  for (let i = 0; i < 46; i++) sim.build('panel')
  const all = Object.keys(RESEARCH).filter(function theirs(id) { return id === 'conveyor' || needs(id).some(theirs) }).reduce((n, id) => n + RESEARCH[id].max, 0) // (and those of one kind of them only)
  assert.equal(say('dock'), `Conveyor ship dock, 4 of ${all} upgrades | 0 of 2 berths taken`)
  sim.build('ship')
  assert.match(say('dock'), /1 of 2 berths taken. Without utility bots you unload, load and refuel them, in the Conveyors tab$/)
  assert.match(say('crew'), new RegExp(`^Your ship's utility bots, 0 of ${BUILD.crew.max} | None built yet`))
  sim.build('crew'); sim.build('crew')
  assert.equal(say('crew'), `Your ship's utility bots, 2 of ${BUILD.crew.max} | 2 waiting. 2 on auto`)
  assert.match(say('dock'), /1 of 2 berths taken$/)
  Object.assign(S.bots.utility[0], { auto: false, to: 'ships' }); S.favour = 'composter'
  assert.match(say('crew'), /\| 2 waiting. 1 on auto, fertilizer first; 1 for conveyor ships$/)
  assert.match(say('panels'), /^Solar panels, 46 of 100 \|/)
  assert.equal(say('furnace'), `Furnace, 2 of ${RESEARCH.furnace.max + RESEARCH.furnaceheat.max} upgrades | Nothing queued`)
  assert.equal(aboutShip(sim, 'control').more, 'Steers mowing, sowing and utility bots on every planet')
  S.grass.rye = 100; sim.enqueue('furnace', 'rye')
  assert.match(aboutShip(sim, 'furnace').more, /Ryegrass/)
})

test('on the way to a planet the title of the ship\'s window says when it lands, and is short enough to stay clear of the wings', () => {
  const sim = createSim(), { S } = sim
  PLANETS.forEach((planet, p) => {
    if (p) {
      rich(sim)
      sim.travel(p)
      const { name, more } = aboutShip(sim, 'ship')
      assert.ok(S.travel && name.includes(planet.name) && more === 'landing in 2 min', `${name} ${more}`)
      assert.match(aboutMap(sim, 'own').more, new RegExp(`^Lands on ${planet.name} in 2 min$`))
      S.travel.left = 100 * RULES.trip - 7 // (as long as it can take, and more)
      const { more: long } = aboutShip(sim, 'ship')
      assert.ok(`${name} ${long}`.length <= 41, `${name} ${long}`)
      S.travel.left = 0.05
      run(sim, 0.2)
    }
    assert.deepEqual([aboutShip(sim, 'ship').name, aboutShip(sim, 'ship').more], ['Your ship', ''])
  })
})

test('the dock has a berth on each side: dashed while it is free, and else with the ship that is docked there, as full as its hold is, and its tank', () => {
  const sim = createSim(), { S } = sim, dashed = () => drawing(sim).filter((p) => p.group === 'dock' && p.svg.includes('stroke-dasharray')).length, moored = () => drawing(sim).filter((p) => p.group === 'moored')
  rich(sim)
  learn(sim, 'conveyor')
  assert.deepEqual([dashed(), moored().length], [2, 0])
  for (const kind of KINDS) {
    const { hold, tank } = specs(S, kind), s = built(kind, SHIP, 0, tank / 4, false), gauges = () => [moored()[0].full, find(drawing(sim), 'tank0')?.full]
    S.ships = [s]
    assert.equal(dashed(), 1, kind)
    assert.match(moored()[0].svg, /class="full left"/, kind) // (solid as far as it is full)
    assert.deepEqual(gauges(), [0, kind === 'sailer' ? undefined : 0.25], kind) // (sails need no tank)
    s.hold = { ...empty(), grass: { rye: hold / 2 }, from: SHIP, to: 0, what: 'any' }
    if (tank) s.fuel = tank
    assert.deepEqual(gauges(), [0.5, kind === 'sailer' ? undefined : 1], kind)
  }
  S.ships.push(built('ship', SHIP, 0, 0, false), built('ship', 0, 0, 0, false))
  assert.deepEqual([dashed(), moored().map((p) => p.part)], [0, ['flight-0', 'flight-1']]) // (the one at the planet's port is not at the ship)
  assert.notEqual(moored()[0].at[1], moored()[1].at[1])
})

test('your ship\'s own utility bots drive inside its hull, each to a place of its own, and stand still there while there is nothing to do', () => {
  const { sim, S } = away(2, 1, { bots: 6 }), kept = new Map(), bots = () => drawing(sim, kept).filter((p) => p.group === 'crew' && p.key.startsWith('bot'))
  learnAll(sim)
  const wait = bots().map((b) => b.at)
  apart(wait.map(([x, y]) => [x - 13, y - 5, x + 13, y + 5]))
  Object.assign(S.ships[0], { dock: SHIP, x: 1, fuel: 0 })
  S.grass.rye = S.grass.wild = 1e6
  sim.order(0, { from: SHIP, to: 0, what: 'grass', mode: 'once' })
  S.bots.utility.slice(3).forEach((b, i) => Object.assign(b, { to: MACHINES[i] }))
  const seen = new Set()
  for (let t = 0; t < 400; t++) {
    sim.step(0.1)
    for (const { at: [x, y], full } of bots()) { inside([x - 14, y - 6, x + 14, y + 6], VIEW); assert.ok(Math.abs(y - VIEW[1] / 2) + 6 <= 40 && full >= 0 && full <= 1, `${x} ${y} ${full}`) }
    S.bots.utility.forEach((b, i) => { if (b.job && b.x >= 1 && b.x < 2) seen.add(`${b.job.task ?? b.job.to} ${bots()[i].at.map(Math.round)}`) })
  }
  const at = (what) => [...seen].filter((s) => s.startsWith(what)).map((s) => +s.split(' ')[1].split(',')[0])
  assert.ok(at('load').length && at('load').every((x) => x > 450) && at('fuel').every((x) => x > 450), [...seen].join('; ')) // (by the dock)
})

test('on your ship they fetch what they carry at the hatches of its hold, work beside the ship that they are at, and have charging pods too', () => {
  const { sim, S } = away(2, 1, { bots: 6 }), kept = new Map(), all = () => drawing(sim, kept), middle = VIEW[1] / 2
  learnAll(sim)
  S.ships.forEach((s, n) => Object.assign(s, { dock: SHIP, x: 1, up: false, since: n }))
  const six = (state) => { S.bots.utility.forEach((b, i) => Object.assign(b, state(i))); const pieces = all(); return S.bots.utility.map((_, i) => find(pieces, `bot${i}`).at) }
  const pods = S.bots.utility.map((_, i) => { const [x0, y0, x1, y1] = boxes(find(all(), `spot${i}`).svg)[0]; return [(x0 + x1) / 2, (y0 + y1) / 2] })
  assert.deepEqual(six(() => ({})), pods)
  const load = { ...empty(), grass: { rye: 40 } }
  six(() => ({ job: { to: 'extractor', easy: false }, load, x: -1 }))
  six(() => ({ x: -1e-9 })).forEach(([x, y], i) => { // (each at the one on its own side)
    const [x0, y0, x1, y1] = boxes(find(all(), `hatch${i < 3 ? -1 : 1}`).svg)[0]
    assert.ok(Math.abs(x - (x0 + x1) / 2) < 0.1 && y > y0 && y < y1, `${i}: ${x} ${y}`)
  })
  for (const i of [0, 1]) {
    const ship = all().find((p) => p.group === 'moored' && p.part === `flight-${i}`), at = six((k) => ({ job: { to: 'ships', i, task: 'load' }, load, x: 1.5, at: i, ...(k ? {} : { load: null, job: { to: 'ships', i, task: 'unload' } }) }))
    for (const [x, y] of at) assert.ok(x > 450 && Math.sign(y - middle) === Math.sign(ship.at[1] - middle), `${i}: ${x} ${y}`)
    assert.equal(new Set(at.map(String)).size, 6)
  }
  const [a, b] = S.bots.utility, pod = (i) => { const p = find(all(), `spot${i}`); return [p.full, p.svg.slice(0, p.svg.indexOf('/>')).includes(PALE)] }
  Object.assign(a, { job: null, load: null, at: 'pod', x: 0, charge: RULES.battery / 4, low: true }); Object.assign(b, { charge: RULES.battery / 2 })
  assert.deepEqual([pod(0), pod(1)], [[0.25, true], [0.5, false]])
  S.bots.utility.length = 1
  assert.ok(find(all(), 'spot1').svg.includes('stroke-dasharray')) // (there is none for this one yet)
})

test('the composter has a notch that turns with it, clear of its blades', () => {
  const sim = createSim(), { S } = sim
  S.built.composter = 1
  for (let n = 0; n <= RESEARCH.compostspeed.max; n++) {
    S.research.compostspeed = n
    const { svg } = drawing(sim).find((p) => p.key === 'mill')
    // the ring is one arc, from one side of the notch round to the other
    const [, x0, y0, r, , x1, y1] = svg.match(/d="M(-?[\d.]+) (-?[\d.]+)A([\d.]+) ([\d.]+) 0 1 1 (-?[\d.]+) (-?[\d.]+)"/).map(Number)
    const turn = (x, y) => ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360
    const notch = (turn(x0, y0) - turn(x1, y1) + 360) % 360, middle = (turn(x1, y1) + notch / 2) % 360
    assert.ok(notch > 25 && notch < 70, `${n}: ${notch}`)
    assert.ok(Math.abs(Math.hypot(x0, y0) - r) < 0.1)
    const blades = [...svg.matchAll(/rotate\((-?[\d.]+)\)/g)].map((m) => +m[1])
    assert.equal(blades.length, n)
    for (const at of blades) { const off = Math.abs(((middle - at + 540) % 360) - 180); assert.ok(off > 25, `${n}: ${off} from the blade at ${at}`) }
    assert.ok(!svg.includes('class="blades on"'))
  }
  S.composter.push({ key: 'rye', n: 10, done: 0 })
  assert.ok(drawing(sim).find((p) => p.key === 'mill').svg.includes('class="blades on"'))
})

// ---- a planet ----------------------------------------------------------------------------------------------------------------

test('a planet shows how many bots its field has, its store and the landing pad, and a dashed lot for each thing that can be built, once it has been researched', () => {
  const sim = createSim(), { S } = sim, groups = () => [...new Set(plan(sim, 0).map((p) => p.group))].toSorted(), lots = (id) => plan(sim, 0).filter((p) => p.group === id && p.key.startsWith('lot'))
  assert.deepEqual(groups(), ['field', 'pad', 'store'])
  assert.deepEqual(plan(sim, 3), []) // (you have not been there)
  rich(sim)
  learn(sim, 'silos')
  assert.deepEqual(groups(), ['field', 'furnace', 'pad', 'pods', 'road', 'silo', 'store'])
  assert.match(aboutPlanet(sim, 0, 'pods').more, /^No bots yet/) // (the one dashed pod)
  learnAll(sim)
  for (const id in BASE) assert.equal(lots(id).length, BASE[id].max, id)
  // all inside the plan, and none over another, over the pad or the road
  const all = [[8, 217, 92, 335], ...boxes(find(plan(sim, 0), 'road').svg), ...Object.keys(BASE).flatMap((id) => lots(id).flatMap((p) => boxes(p.svg)))]
  for (const b of all) inside(b, PLAN)
  apart(all)
  // what is built takes the place of the first lots, and stays within its own whatever upgrades it has
  for (const id in BASE) {
    const lot = lots(id).map((p) => boxes(p.svg)[0])
    while (!sim.baseFull(id, 0)) {
      assert.ok(sim.settle(id), id)
      const n = S.planets[0].built[id], own = plan(sim, 0).filter((p) => new RegExp(`^${id}\\d$`).test(p.key))
      assert.deepEqual([own.length, lots(id).length], [n, BASE[id].max - n], id)
      own.forEach((p, i) => { for (const b of boxes(p.svg)) assert.ok(b[0] >= lot[i][0] - 5 && b[2] <= lot[i][2] + 4 && b[1] >= lot[i][1] - 5 && b[3] <= lot[i][3] + 4, `${id} ${i}: ${b} in ${lot[i]}`) })
    }
  }
})

test('everything on the plan has a name, and names do not run into each other', () => {
  const sim = createSim()
  learnAll(sim)
  for (const id of ['mower', 'sower', 'utility', 'utility']) sim.build(id)
  const wide = (t) => [...t].reduce((n, c) => n + (/[ilt ]/.test(c) ? 3.5 : 7), 0) // (as measured on the page, give or take a few pixels)
  const names = plan(sim, 0).filter((p) => p.svg.includes('class="label"')).map((p) => { const [, x, y, how, t] = p.svg.match(/<text x="([\d.]+)" y="([\d.]+)"([^>]*)>([^<]+)</), l = how.includes('end') ? x - wide(t) : +x; return [l, y - 11, l + wide(t), +y + 2] })
  assert.equal(names.length, Object.keys(BASE).length + 3 + 2) // (the field, the pad and the utility bots, and how many of the others there are)
  names.forEach((n) => inside(n, PLAN))
  apart(names)
  for (const id in BASE) assert.ok(plan(sim, 0).some((p) => p.svg.includes(`>${id === 'store' ? 'Store' : label(id)}<`)), id)
})

test('buildings show what they are doing: fire, drops and blades while they work, silos as full as they are, and arrays as bright as the sun', () => {
  const sim = createSim(), { S } = sim, P = S.planets[0], at = (id) => find(plan(sim, 0), `${id}0`), svg = (id) => at(id).svg
  rich(sim)
  learnAll(sim)
  for (const id in BASE) sim.settle(id)
  const working = () => [svg('furnace').includes('class="fire on"'), svg('extractor').includes('class="drips on"'), svg('composter').includes('class="blades on"')]
  P.energy = sim.capacity(0) / 2
  assert.deepEqual(working(), [false, false, false])
  for (const m of MACHINES) P[m].push({ key: 'rye', n: 100, done: 0 })
  assert.deepEqual(working(), [true, true, true])
  assert.match(doing(sim, 0, 'furnace'), /^Burning Ryegrass, 100 left/)
  P.energy = sim.capacity(0) // no room for more
  assert.deepEqual([working(), at('silo').full], [[false, true, true], 1])
  assert.equal(doing(sim, 0, 'furnace'), 'Waiting, because there is no room for more energy')
  P.energy = sim.capacity(0) * 0.2 // too little for extractors
  assert.deepEqual([working(), at('silo').full], [[true, false, true], 0.2])
  assert.equal(doing(sim, 0, 'extractor'), 'Waiting, because less than 25% of the energy store is full')
  const bright = () => +svg('array').match(/opacity="([\d.]+)"/)[1], then = (phase) => { while (sim.clock(0).phase !== phase) sim.step(0.1); Object.assign(P, { weather: 0, spell: 1e3 }); return bright() }
  S.research.moonlight = 0
  const [day, dusk, night] = ['Day', 'Dusk', 'Night'].map(then)
  assert.ok(day === 1 && dusk < 0.8 && night < 0.4 && night > 0, `${day} ${dusk} ${night}`)
  S.research.moonlight = 1
  assert.equal(bright(), dusk) // (half of what they make by day)
})

test('the store shows how much grass there is and how much of it is rare: a heap at first, then walls around it with a mark for each time it grew, and its door shut while it is full', () => {
  const sim = createSim(), { S } = sim, P = S.planets[0], tiles = () => plan(sim, 0).filter((p) => p.key.startsWith('tile')), pale = () => tiles().filter((p) => !p.svg.includes('currentColor')).length
  assert.equal(tiles().length, 0)
  let was = 0
  for (const n of [30, 300, 3000, 30000]) { P.grass.wild = n; assert.ok(tiles().length > was, `${n}`); was = tiles().length }
  P.grass.wild = 1e9
  assert.deepEqual([tiles().length, pale()], [24, 0])
  P.grass.sunwheat = 1e9
  assert.equal(pale(), 12)
  for (const p of tiles()) { const [b] = boxes(p.svg); assert.ok(b[0] > 8 && b[1] > 37 && b[2] < 92 && b[3] < 156, `${b}`) } // (within its walls)
  const what = () => plan(sim, 0).filter((p) => p.group === 'store' && !/^(tile|label)/.test(p.key)).map((p) => p.key), says = (t) => plan(sim, 0).some((p) => p.svg.includes(`>${t}<`)), marks = () => boxes(find(plan(sim, 0), 'store0').svg)
  assert.deepEqual([what(), says('Heap'), says('Store')], [[], true, false])
  rich(sim)
  learn(sim, 'stores')
  assert.deepEqual([what(), says('Store')], [['lot0'], true]) // (a dashed lot to build it on)
  P.grass = { ...P.grass, wild: 0, sunwheat: 0 }
  assert.ok(sim.settle('store'))
  for (let n = 0; n <= RESEARCH.storeroom.max; n++) { S.research.storeroom = n; assert.deepEqual([what(), marks().length], [['store0'], n]) }
  assert.match(find(plan(sim, 0), 'store0').svg, /^<path[^>]* fill="none"/) // (it is built around the grass that lies there already, and must not cover it)
  S.research.storeroom = 1
  P.grass.wild = sim.limit(0, 'grass')
  assert.equal(marks().length, 2) // (and the door)
})

test('the plan says how many bots there are, and your ship is on the pad while you are there, lifts off when you leave and comes down where you land', () => {
  const { sim, S } = away(0), pad = (p) => plan(sim, p).filter((x) => x.group === 'pad'), keys = (p) => pad(p).map((x) => x.key), ship = (p) => find(pad(p), 'ship')
  learnAll(sim)
  assert.deepEqual([keys(0), keys(1)], [['label', 'pad', 'free'], ['label', 'pad', 'ship']])
  for (const id of ['mower', 'mower', 'sower']) assert.ok(sim.build(id))
  const says = (key) => find(plan(sim, 1), key).svg.match(/>(\d+)</)[1]
  assert.deepEqual([says('mower'), says('sower'), aboutPlanet(sim, 1, 'field').name, aboutPlanet(sim, 0, 'field').name], ['2', '1', 'Field, 2 mowing and 1 sowing bots', 'Field, no bots'])
  const [x, y] = ship(1).at
  sim.travel(0)
  let was = y
  for (let t = 0.5; t < LIFT; t += 0.5) { run(sim, 0.5); const { at, big } = ship(1); assert.ok(at[0] === x && at[1] > was && big > 1, `${at}`); was = at[1] }
  run(sim, 1)
  assert.deepEqual([keys(1), keys(0)], [['label', 'pad', 'free'], ['label', 'pad', 'free']]) // (on its way)
  assert.deepEqual([aboutPlanet(sim, 1, 'pad').name, aboutPlanet(sim, 1, 'pad').to], ['Landing pad', ['Planets', 1]])
  assert.match(aboutPlanet(sim, 0, 'pad').more, /^You land in 1 min 5\d s$/)
  run(sim, S.travel.left - LIFT + 0.2)
  was = Infinity
  while (S.travel) { const { at } = ship(0); assert.ok(at[0] === x && at[1] < was, `${at}`); was = at[1]; run(sim, 0.5) }
  assert.deepEqual([ship(0).at, keys(1)], [[x, y], ['label', 'pad', 'free']])
})

// how far the bots and their cars reach, all upgrades included
const LEN = 17 + 2 * RESEARCH.utilityload.max + 2
const rye = { ...empty(), grass: { rye: 40 } }
test('a utility bot drives along the road from its pod to where its load is, on to a machine or up to a conveyor ship, straight to the next, and to its pod in the end', () => {
  const { sim, P } = away(2), kept = new Map(), all = () => plan(sim, 0, kept), b = hand(false), pod = [22, 190.5]
  learnAll(sim)
  for (const id of [...MACHINES, 'seedbank']) P.built[id] = 1
  P.bots.utility = [b]
  const go = (state) => { Object.assign(b, state); const { at: [x, y], svg, full } = all().find((p) => p.key === 'bot0'); inside([Math.max(0, x - LEN), y - 5, x + LEN, y + 5], PLAN); return { x, y, left: svg.includes('scale(-1 1)'), full } }
  // drives a stretch, always on to the same side, on the lane for that, and returns where that led. x: where it is on its trip once it is there
  const drive = (state, x) => {
    const way = [0.98, 0.8, 0.6, 0.4, 0.2, 0.02, 0.001].map((d) => go({ ...state, x: x - d })), [a, z] = [way[0], way.at(-1)], left = z.x < a.x
    way.forEach((at, i) => { assert.equal(at.left, left); if (i) assert.ok(left ? at.x <= way[i - 1].x + 1e-9 : at.x >= way[i - 1].x - 1e-9, `${way.map((w) => w.x)}`); if (Math.abs(at.x - a.x) > 5 && Math.abs(at.x - z.x) > 5) assert.equal(at.y, left ? 178 : 166) })
    return z
  }
  const near = ({ x, y }, [gx, gy]) => assert.ok(Math.hypot(x - gx, y - gy) < 1.5, `${x} ${y}, not ${gx} ${gy}`), middle = (key) => { const own = boxes(find(all(), key).svg); return (Math.min(...own.map((r) => r[0])) + Math.max(...own.map((r) => r[2]))) / 2 }
  near(go({}), pod)
  const grass = { ...rye }, job = { to: 'furnace', easy: false }
  near(drive({ job, load: grass }, 0), [50, 166]) // (at the door of the store)
  assert.equal(go({ x: -0.5 }).full, 0)
  const furnace = drive({ at: 'store' }, 1)
  assert.ok(Math.abs(furnace.x - middle('furnace0')) < 5 && furnace.y === 166 && furnace.full > 0)
  near(drive({ job: { to: 'composter', easy: false }, load: { ...rye }, at: 'furnace' }, 0), [50, 166]) // (and on to the next, without a look at its pod)
  assert.ok(Math.abs(drive({ at: 'store' }, 1).x - middle('composter0')) < 5)
  // energy it gets from the fuel silos, by the pipe that leads down from them, and seed from the seedbank
  const fuel = drive({ job: { to: 'ships', i: 1, task: 'fuel' }, load: { ...empty(), energy: 400 }, at: 'composter' }, 0), [, , pipe] = find(all(), 'pipe').svg.match(/M(\d+) \d+H(\d+)/)
  near(fuel, [+pipe, 166])
  const dock = drive({ at: 'silo' }, 1), port = boxes(find(all(), 'tank1').svg)[0]
  assert.ok(dock.y > 200 && dock.x > port[0] - 10 && dock.x < port[0] + 88, `${dock.x} ${dock.y}`)
  near(go({ x: 1.5, at: 1 }), [dock.x, dock.y])
  near(drive({}, 3), [+pipe, 166]) // (what was left of it)
  near(drive({ job: { to: 'ships', i: 0, task: 'load' }, load: { ...empty(), seeds: { rye: 40 } }, at: 'silo' }, 0), [604, 166])
  near(drive({ job: { to: 'ships', i: 0, task: 'unload' }, load: null, at: 'seedbank' }, 1), Object.values(go({ x: 1.2, load: { ...rye } })).slice(0, 2))
  near(drive({ load: { ...rye } }, 3), [50, 166])
  near(drive({ job: null, load: null, at: 'store' }, 1), pod)
  near(go({ x: 0, at: 'pod' }), pod)
  // halfway there it turns round, from where it is
  drive({ job: { to: 'composter', easy: false }, load: { ...rye }, at: 'pod' }, 0); drive({ at: 'store' }, 1)
  const turn = go({ job: null, load: null, at: 'composter', x: 0.5 })
  near(go({ job: { to: 'ships', i: 0, task: 'unload' }, at: null, x: 0 }), [turn.x, turn.y])
  // one that a page sees for the first time while it is on its way is somewhere along that
  for (const state of [{ x: -0.5, at: 'pod', load: rye }, { x: 0.5, at: 'store', load: rye }, { x: 1.5, at: 1, load: rye }, { x: 2.5, at: 1, load: rye }, { x: 0.5, at: null, job: null, load: null }]) { kept.clear(); go({ job: { to: 'ships', i: 1, task: 'load' }, ...state }) }
  // as many as can work on a ship at a time each have a place of their own there
  P.bots.utility = Array.from({ length: SHIPS.tanker.crew }, (_, i) => ({ ...hand(false, 'ships'), x: 1.5, at: 0, job: { to: 'ships', i: 0, task: i ? 'load' : 'fuel' }, load: rye }))
  assert.equal(new Set(all().filter((p) => p.key.startsWith('bot')).map((p) => `${p.at}`)).size, SHIPS.tanker.crew)
})

test('every bot has a charging pod along the road that shows how full its battery is: utility bots from the left on, and mowing and sowing bots by the gate to the field', () => {
  const { sim, P } = away(2)
  learnAll(sim)
  const pods = () => plan(sim, 0).filter((p) => /^(spot|pod-)/.test(p.key)), frame = (p) => boxes(p.svg)[0], [, y0, , y1] = boxes(find(plan(sim, 0), 'road').svg)[0]
  const field = (n) => Array.from({ length: n }, () => bot(20, 20)), ports = Math.min(...boxes(plan(sim, 0).filter((p) => p.group === 'port' && p.key.startsWith('lot')).map((p) => p.svg).join('')).map((b) => b[1]))
  for (const [m, s, u] of [[0, 0, 1], [1, 0, 0], [1, 1, 1], [3, 3, 3], [9, 6, 7], [4, 4, 14], [20, 20, 20]]) {
    P.bots = { mower: field(m), sower: field(s), utility: Array.from({ length: u }, () => hand(false)) }
    const all = pods(), n = m + s + u, at = all.map((p) => { const own = boxes(p.svg); return [frame(p)[0], frame(p)[1], frame(p)[2], Math.max(...own.map((b) => b[3]))] })
    assert.deepEqual([all.length, new Set(at.map(String)).size], [n, n]) // (however many there are, all are in view)
    at.forEach((b) => { inside(b, PLAN); assert.ok(b[1] >= y1 && b[3] <= Math.min(201, ports), `${b}`) })
    if (n <= 22) apart(at)
    if (u && m + s) assert.ok(Math.max(...all.filter((p) => p.group === 'utility').map((p) => frame(p)[0])) < Math.min(...all.filter((p) => p.group === 'pods').map((p) => frame(p)[0])))
  }
  P.bots = { mower: field(2), sower: field(1), utility: [hand(false), hand(false)] }
  const [a, b] = P.bots.mower, [c] = P.bots.sower, [u, v] = P.bots.utility, one = (key) => find(plan(sim, 0), key), pale = (p) => p.svg.slice(0, p.svg.indexOf('/>')).includes(PALE)
  Object.assign(b, { charge: RULES.battery / 2, home: true, pod: 1 }); Object.assign(u, { charge: RULES.battery / 10, low: true }); Object.assign(v, { charge: RULES.battery / 5, at: 'store' })
  assert.deepEqual(['pod-mower0', 'pod-mower1', 'pod-sower0', 'spot0', 'spot1'].map((k) => [one(k).full, pale(one(k))]), [[1, false], [0.5, true], [1, false], [0.1, true], [0.2, false]]) // (pale while one charges in it)
  const bar = (key) => { const { svg } = one(key); return svg.slice(svg.lastIndexOf('<rect')).includes(PALE) }
  assert.deepEqual([bar('spot0'), bar('pod-mower1')], [true, false]) // (and so is the bar of one that has to)
  Object.assign(v, { charge: RULES.battery, at: 'pod' })
  assert.equal(pale(one('spot1')), false) // (this one only waits)
  Object.assign(v, { charge: RULES.battery / 5, at: 'store' })
  // those that are on the field are not on the plan. On their way they are on the road, between the gate and their pod
  const tug = (key) => plan(sim, 0).find((p) => p.group === 'tugs' && p.key === key), mid = (key) => { const [x0, , x1] = frame(one(key)); return (x0 + x1) / 2 }
  assert.deepEqual([tug('mower0'), tug('sower0'), tug('mower1').at], [undefined, undefined, [mid('pod-mower1'), 190.5]])
  for (const home of [true, false]) {
    const way = [0.01, 0.3, 0.6, 0.9].map((pod) => { Object.assign(a, { home, pod }); return tug('mower0') })
    way.forEach(({ at: [x, y], svg, big }, i) => { assert.ok(x <= 632 && x > mid('pod-mower0') - 1 && y >= y0 && y <= 191 && big > 0 && big <= 1 && svg.includes('scale(-1 1)') === home, `${x} ${y} ${big}`); if (i) assert.ok(x <= way[i - 1].at[0]) })
  }
  Object.assign(a, { home: true, pod: 0 })
  assert.equal(tug('mower0'), undefined)
  assert.notEqual((Object.assign(c, { home: true, pod: 1 }), tug('sower0').svg), tug('mower1').svg)
  assert.equal(aboutPlanet(sim, 0, 'pods').name, 'Pods of the mowing and sowing bots')
  Object.assign(b, { low: true }); sim.S.tune.bots = 1; sim.S.research.botuse = 0
  assert.equal(aboutPlanet(sim, 0, 'pods').more, '1 charging and 2 waiting. A full battery lasts for 5 min of work')
  P.energy = 0
  assert.match(aboutPlanet(sim, 0, 'pods').more, / There is no energy here, so the pods only make a little themselves$/)
  P.energy = 500
  assert.match(aboutPlanet(sim, 0, 'utility').more, /^1 charging and 1 waiting. 2 for the furnaces$/)
})

test('a utility bot says what it is at', () => {
  const { sim, P } = away(1), say = (b) => errand(sim, 0, { ...hand(false), ...b }), load = { ...empty(), grass: { rye: 40 } }, ship = (task, x, load = null) => ({ x, load, job: { to: 'ships', i: 0, task } })
  P.built.furnace = 1
  assert.equal(say({ grass: 'rye' }), 'Waiting for Ryegrass in the store')
  assert.equal(say({ auto: true }), 'Waiting for grass in the store, or for a conveyor ship that needs it')
  P.grass.rye = 50
  assert.equal(say({ grass: 'rye' }), 'Waiting, enough is queued')
  assert.equal(say({ auto: true }), 'Waiting: the machines have enough to do, and no conveyor ship needs it')
  assert.equal(say({ to: 'composter' }), 'There is no composter here yet')
  assert.equal(say({ to: 'ships' }), 'Waiting for a conveyor ship that needs it')
  P.favour = 'save'
  assert.equal(say({ auto: true }), 'Waiting for a conveyor ship that needs it')
  assert.deepEqual([-0.2, 0.2].map((x) => say({ x, load, job: { to: 'furnace' } })), ['Fetching 40 Ryegrass for the furnace', 'Taking 40 Ryegrass to the furnace'])
  assert.deepEqual([-0.2, 0.2, 1.2, 2.2].map((x) => say(ship('load', x, load))), ['Fetching 40 Ryegrass for hauler 1', 'Taking 40 Ryegrass to hauler 1', 'Loading hauler 1', 'Bringing 40 Ryegrass back'])
  assert.deepEqual([say(ship('unload', 0.2)), say(ship('unload', 1.2, load)), say(ship('unload', 2.2, load))], ['On its way to hauler 1', 'Unloading hauler 1', 'Bringing 40 Ryegrass from hauler 1'])
  assert.deepEqual([-0.2, 1.2, 2.2].map((x) => say(ship('fuel', x, { ...empty(), energy: 300 }))), ['Fetching 300 energy for hauler 1', 'Refuelling hauler 1', 'Bringing 300 energy back'])
  assert.deepEqual(['store', 'pod'].map((at) => say({ at, low: true, charge: RULES.battery / 4 })), ['On its way to its pod to charge', 'Charging, 25% so far'])
  P.energy = 0
  assert.equal(say({ low: true, charge: 0 }), 'Charging, 0% so far. There is no energy, so its pod makes a little itself')
  P.bots.utility = [hand(true), hand(true), hand(false, 'extractor'), hand(false, 'ships')]
  P.favour = 'furnace'
  assert.equal(aboutPlanet(sim, 0, 'utility').more, '4 waiting. 2 on auto, energy first; 1 for the extractors; 1 for conveyor ships')
})

test('a conveyor ship that is not flying stands in a port of its own, leaves it downwards when it takes off, and the next one backs in there', () => {
  const { sim, S } = away(KINDS), kept = new Map(), ships = (p) => plan(sim, p, kept).filter((x) => x.group === 'ships'), at = (p = 0) => Object.fromEntries(ships(p).map((x) => [x.key, x.at])), n = KINDS.length
  const ports = plan(sim, 0).filter((p) => /^port\d$/.test(p.key)).map((p) => p.svg.match(/translate\((\d+) (\d+)\)/).slice(1).map(Number)), was = at()
  assert.deepEqual([Object.keys(was).length, ports.length], [n, n])
  // in the middle of its port and within that, however big they are by now
  for (const id of ['shiphold', 'shipspeed']) for (S.research[id] = 0; S.research[id] < RESEARCH[id].max; S.research[id]++) for (const { key, at: [x, y], svg, big } of ships(0)) {
    const [px, py] = ports.find(([px]) => Math.abs(px + 42 - x) < 1) ?? [], [x0, y0, x1, y1] = boxes(svg.slice(svg.lastIndexOf('<rect')))[0]
    assert.ok(big === 1 && x + x0 >= px && x + x1 <= px + 84 && y + y0 >= py && y + y1 <= py + 134, `${key}: ${[x + x0, y + y0, x + x1, y + y1]} in ${px} ${py}`)
  }
  S.research.shiphold = S.research.shipspeed = 0
  assert.equal(new Set(Object.values(was).map(([x]) => x)).size, n)
  // one takes off
  sim.order(1, { from: 1, to: 0, what: 'any', mode: 'once' })
  until(sim, flying(S, 1))
  let y = was.ship1[1]
  for (let t = 0; t < LIFT - 0.5; t += 0.5) { run(sim, 0.5); const now = at(); assert.ok(now.ship1[0] === was.ship1[0] && now.ship1[1] > y, `${now.ship1}`); y = now.ship1[1]; for (const k of ['ship0', 'ship2', 'ship3']) assert.deepEqual(now[k], was[k], k) }
  run(sim, 1)
  assert.deepEqual([at(), at(1)], [{ ship0: was.ship0, ship2: was.ship2, ship3: was.ship3 }, {}]) // (between them: in neither place)
  assert.deepEqual([aboutPlanet(sim, 1, 'port').more, aboutPlanet(sim, 0, 'port').more], ['0 taken, 1 kept for ships on their way', '3 taken'])
  // and comes in where it lands
  until(sim, () => at(1).ship1)
  y = Infinity
  while (S.ships[1].up) { const now = at(1).ship1[1]; assert.ok(now < y, `${now}`); y = now; run(sim, 0.5) }
  assert.equal(at(1).ship1[1], was.ship1[1])
  sim.order(1, { from: 0, to: 1, what: 'any', mode: 'repeat' })
  until(sim, there(S, 1, 0))
  assert.deepEqual(at(), was) // (its old port was the only one free)
})

test('conveyor ships that are docked at your ship lie beside it on the landing pad, and are gone with it', () => {
  const { sim, S } = away(3, 1), kept = new Map(), beside = (p) => plan(sim, p, kept).filter((x) => x.group === 'ships').map((x) => [x.key, ...x.at])
  for (const s of S.ships.slice(0, 2)) Object.assign(s, { dock: SHIP, x: 1 })
  assert.deepEqual(beside(0).map(([key]) => key), ['ship2']) // (in its port)
  const two = beside(1), { at: [x, y] } = find(plan(sim, 1), 'ship')
  assert.deepEqual(two.map(([key]) => key), ['ship0', 'ship1'])
  assert.ok(two[0][1] > x === two[1][1] < x && two[0][2] === two[1][2] && two.every(([, , at]) => Math.abs(at - y) < 59), `${two} by ${[x, y]}`) // (one on each side)
  sim.travel(0)
  run(sim, LIFT / 2)
  assert.ok(beside(1).every(([, , at], i) => at > two[i][2])) // (they lift off together)
  run(sim, LIFT)
  assert.deepEqual(beside(1), [])
})

test('a port shows its ship filling up load by load and its tank rising, with what bots are just bringing, and emptying again at your ship', () => {
  const { sim, S, P } = away(1, 1, { bots: 2 }), s = S.ships[0], kept = new Map(), all = () => (s.dock === SHIP ? drawing(sim, kept) : plan(sim, 0, kept)), full = (key) => find(all(), key)?.full, seen = new Set()
  P.grass.rye = HOLD
  S.research.conveyor = 1 // (your ship has a dock)
  s.fuel = 0
  sim.order(0, HOME)
  let hold = 0, tank = 0
  while (!s.up) {
    sim.step(0.1)
    if (s.up) break
    const now = [full('ship0'), full('tank0')], busy = helpers(S, s).filter((b) => b.x >= 1).map((b) => ({ load: 'in', fuel: 'fuel' })[b.job.task])
    assert.ok(now[0] >= hold - 1e-9 && now[0] - hold <= (2 * HAUL) / HOLD && now[1] >= tank && now[1] - tank <= (PUMP * 0.11 + SUN) / FUEL, `${now} after ${[hold, tank]}`) // (bit by bit)
    ;[hold, tank] = now
    for (const how of ['in', 'out', 'fuel']) { assert.equal(!!find(all(), `${how}0`), busy.includes(how), how); if (busy.includes(how)) seen.add(how) }
  }
  assert.ok(hold > 0.99 && tank > 0.99, `${hold} ${tank}`)
  assert.deepEqual([...seen].toSorted(), ['fuel', 'in'])
  until(sim, there(S, 0, SHIP))
  hold = full('ship0')
  while (s.hold && items(s.hold).length) { const now = full('ship0'); assert.ok(now <= hold + 1e-9 && hold - now <= (2 * HAUL) / HOLD, `${now} after ${hold}`); hold = now; if (find(all(), 'out0')) seen.add('out'); sim.step(0.1) }
  assert.ok(seen.has('out') && hold < 0.05)
})

test('an empty port has a light on while it is kept for a conveyor ship that is on its way', () => {
  const { sim, S } = away(2, 1, { ports: 3 }), lights = (p) => plan(sim, p).filter((x) => x.key.startsWith('light')).map((x) => x.svg.includes(WARM))
  assert.deepEqual([lights(0), lights(1)], [[false], [false, false, false]]) // (two of the three there are taken)
  sim.order(0, { from: 1, to: 0, what: 'any', mode: 'once' })
  until(sim, flying(S, 0))
  assert.deepEqual(lights(1), [true, false, false])
  until(sim, () => sim.flights()[0].left < LIFT - 0.5)
  assert.deepEqual(lights(1), [false, false]) // (now it can be seen coming in)
})

// ---- the conveyor ships on the map ---------------------------------------------------------------------------------------------

const planetAt = (p, [w]) => (w * (p + 0.5)) / PLANETS.length
test('the map shows every planet, the one you are on, how much energy each has, and its ports: solid while a ship is docked, half lit while kept for one', () => {
  const { sim, S, P } = away(2, 1, { ports: 4 }), planet = (p) => find(route(sim, SIZE), `planet${p}`).svg, here = () => PLANETS.map((_, p) => p).filter((p) => planet(p).includes('data-here'))
  assert.equal(route(sim, SIZE).filter((r) => r.group === 'planets').length, PLANETS.length)
  assert.deepEqual(here(), [1])
  const squares = (p) => { const all = [...planet(p).matchAll(/width="4" height="4" fill="([^"]+)"/g)].map((m) => m[1]); return [all.length, all.filter((c) => c === 'currentColor').length, all.filter((c) => c === '#6b4433').length] }
  assert.deepEqual([squares(0), squares(1)], [[4, 2, 0], [4, 0, 0]])
  S.research.conveyor = 1
  assert.deepEqual([squares(0), squares(1)], [[4, 2, 0], [6, 0, 0]]) // (and the two berths of your ship, where that is)
  sim.order(0, { from: 1, to: 0, what: 'any', mode: 'once' })
  until(sim, flying(S, 0))
  assert.deepEqual([squares(0), squares(1)], [[4, 1, 0], [6, 0, 1]])
  sim.travel(0)
  assert.deepEqual(here(), []) // (between them)
  S.travel.left = 0.05
  run(sim, 0.2)
  assert.deepEqual(here(), [0])
  assert.equal(new Set([0, 300, 600, 1000].map((n) => { P.energy = n; return planet(0) })).size, 4)
  S.planets[PLANETS.length - 1] = S.planets[1] // (the last one, with its ports beside it: they are in the window too, however narrow that is)
  for (let w = 240; w < 1200; w += 7) for (const { part, at, svg } of route(sim, [w, 150])) if (part) for (const [l, , r] of boxes(svg)) inside([at[0] + l, 0, at[0] + r, 1], [w, 1], `${part} in ${w}`)
})

test('the title of the map says where you are or when you land, and how many conveyor ships are under way and docked', () => {
  const sim = createSim(), { S } = sim, say = () => { const { name, more } = aboutMap(sim, 'flights'); return `${name} | ${more}` }
  assert.equal(say(), 'Navigation | You are on Meadow')
  rich(sim)
  learn(sim, 'conveyor')
  sim.build('ship'); sim.build('ship')
  assert.equal(say(), 'Navigation | You are on Meadow. No conveyor ship under way, 2 docked')
  Object.assign(S.ships[0], { up: true, x: 0.5, dock: 1 })
  assert.equal(say(), 'Navigation | You are on Meadow. 1 conveyor ship under way, 1 docked')
  Object.assign(S.ships[1], { up: true, x: 0.5, dock: 1 })
  assert.equal(say(), 'Navigation | You are on Meadow. 2 conveyor ships under way, none docked')
  sim.travel(1)
  assert.equal(say(), 'Navigation | You land on Stream in 2 min. 2 conveyor ships under way')
  S.ships.forEach((s) => { s.up = false })
  assert.equal(say(), 'Navigation | You land on Stream in 2 min')
})

test('only conveyor ships that are under way are on the map', () => {
  const { sim, S } = away(3), on = () => fleet(sim, SIZE).map((p) => p.part)
  assert.deepEqual(on(), [])
  sim.order(1, { from: 1, to: 0, what: 'any', mode: 'once' })
  until(sim, flying(S, 1))
  assert.deepEqual(on(), ['flight-1'])
  until(sim, there(S, 1, 1))
  assert.deepEqual(on(), [])
})

test('a conveyor ship rises out of the planet that it leaves, flies above the others to the right and below them to the left, and sinks into the one where it lands', () => {
  for (const kind of KINDS) for (const back of [false, true]) {
    const { sim, S } = away([kind]), kept = [], from = back ? 1 : 0, to = 1 - from, mid = find(route(sim, SIZE), 'planet0').at[1], way = []
    if (back) { sim.dev(true); Object.assign(S.ships[0], { dock: 1, x: 1 }); sim.dev(false) }
    sim.order(0, { from: to, to: from, what: 'any', mode: 'once' })
    until(sim, flying(S, 0))
    for (; S.ships[0].up; run(sim, 0.5)) way.push(fleet(sim, SIZE, kept)[0])
    const [first, last] = [way[0], way.at(-1)], high = Math.max(...way.map((p) => Math.abs(p.at[1] - mid))), text = `${kind} ${back ? 'back' : 'out'}`
    for (const [p, x] of [[first, from], [last, to]]) assert.ok(Math.hypot(p.at[0] - planetAt(x, SIZE), p.at[1] - mid) < 9 && p.big < 0.5, `${text}: ${p.at}, ${p.big} at ${x}`) // (out of sight behind it)
    assert.ok(high > 22 && way.every((p) => (back ? p.at[1] >= mid : p.at[1] <= mid)), `${text}: ${high}`)
    way.forEach((p, i) => { // (it never jumps)
      const was = way[i - 1] ?? p
      assert.ok(Math.abs(p.at[0] - was.at[0]) < 4 && Math.abs(p.at[1] - was.at[1]) < 9 && Math.abs(p.big - was.big) < 0.3, `${text} ${i}: ${was.at}, ${was.big} to ${p.at}, ${p.big}`)
      assert.ok(back ? p.at[0] <= was.at[0] : p.at[0] >= was.at[0], `${text} ${i}`)
    })
  }
})

test('your own ship is on the map while you travel, on its way over the planets, with the line solid behind it and dotted ahead to where it lands', () => {
  for (const [from, to] of [[2, 0], [0, 1], [0, 2]]) for (const size of [SIZE, SMALL, [900, 141]]) {
    const { sim, S } = away(0, 2), mid = find(route(sim, size), 'planet0').at[1], way = [], text = `${from} to ${to} in ${size}`
    if (from === 0) land(sim, 0)
    assert.deepEqual(voyage(sim, size), []) // (nothing of it while you are on a planet)
    sim.travel(to)
    for (; S.travel; run(sim, 1)) way.push(voyage(sim, size))
    assert.deepEqual(voyage(sim, size), [])
    const ends = (p) => p.svg.match(/ d="M([^"]+)"/)[1].split(/[Q ]/).map((at) => at.split(',').map(Number)), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02
    const [a, b] = [from, to].map((p) => [planetAt(p, size), mid]), long = ([[x0, y0], , [x1, y1]]) => Math.hypot(x1 - x0, y1 - y0)
    way.forEach((pieces, i) => {
      const [done, ahead, own] = ['done', 'ahead', 'own'].map((key) => find(pieces, key)), [behind, before] = [ends(done), ends(ahead)]
      assert.ok(!done.svg.includes('dasharray') && ahead.svg.includes('stroke-dasharray'), text)
      assert.ok(near(behind[0], a) && near(behind[2], own.at) && near(before[0], own.at) && near(before[2], b), `${text} ${i}`) // (from where it left to the ship, and on from there to where it lands)
      inside([own.at[0] - 8, own.at[1] - 8, own.at[0] + 8, own.at[1] + 8], size, `${text} ${i}`)
      assert.ok(own.at[1] <= mid + 1e-6)
      if (!i) return
      const was = way[i - 1], before1 = find(was, 'own')
      assert.ok((own.at[0] - before1.at[0]) * (to - from) > 0 && long(ends(done)) >= long(ends(find(was, 'done'))) - 3, `${text} ${i}`)
      assert.ok(Math.abs(((own.turn - before1.turn + 540) % 360) - 180) < 6, `${text} ${i}: ${before1.turn} to ${own.turn}`) // (it turns along with its way)
    })
    const own = way.map((pieces) => find(pieces, 'own'))
    assert.ok(own[0].big < 0.4 && own[Math.round(own.length / 2)].big === 1 && own.at(-1).big < 0.5, text)
    assert.ok(mid - Math.min(...own.map((p) => p.at[1])) > 24, `${text}: clear of the planets between`)
    assert.equal(Math.cos((own[0].turn * Math.PI) / 180) > 0, to > from, `${text}: nose first`)
  }
})

// where conveyor ships in full flight are drawn, each given as [x, the planet it flies to, its kind]
const spots = (ships, size = SIZE, { at = 4, kept, research = {} } = {}) => {
  const sim = createSim(), { S } = sim
  S.at = at
  Object.assign(S.research, research)
  S.ships = ships.map(([x, to, kind = 'ship']) => Object.assign(built(kind, to, x, 1e6, false), { up: true, start: to > x ? x - 9 : x + 9 }))
  return fleet(sim, size, kept).map((p) => { const [b] = boxes(p.svg); return { ...p, box: [p.at[0] + b[0] * p.big, p.at[1] + b[1] * p.big, p.at[0] + b[2] * p.big, p.at[1] + b[3] * p.big] } })
}
const ALL = { shiphold: RESEARCH.shiphold.max, shipspeed: RESEARCH.shipspeed.max }

test('each kind of conveyor ship has a look of its own, longer with bigger holds and with longer flames from faster engines', () => {
  const kinds = KINDS.map((kind) => craft(kind, { shiphold: 0, shipspeed: 0 }))
  assert.equal(new Set(kinds).size, KINDS.length)
  for (const kind of KINDS) {
    const long = (research, up) => { const [tail, nose] = reach(kind, { shiphold: 0, shipspeed: 0, ...research }, up); return nose - tail }
    for (let n = 1; n <= ALL.shiphold; n++) assert.ok(long({ shiphold: n }, true) - long({ shiphold: n - 1 }, true) >= 0.9, `${kind} ${n}`)
    if (kind !== 'sailer') for (let n = 1; n <= ALL.shipspeed; n++) assert.ok(long({ shipspeed: n }, true) - long({ shipspeed: n - 1 }, true) >= 0.9, `${kind} ${n}`)
    assert.ok(long(ALL, true) < 1.6 * long({}, true), kind)
    const lit = (up) => craft(kind, ALL, { up }).includes('class="burn"')
    assert.deepEqual([lit(true), lit(false)], [kind !== 'sailer', false], kind) // (sails have no flames)
  }
})

test('conveyor ships at the same place are drawn side by side, and none ever leaves the window', () => {
  for (const size of [SIZE, SMALL]) for (const [x, to] of [[2, 4], [2.2, 0], [1, 4], [3, 0]]) {
    const all = spots(Array.from({ length: 6 }, () => [x, to]), size)
    apart(all.map((s) => s.box), `${size} at ${x}:`)
    assert.ok(new Set(all.map((s) => s.at[1])).size > 1, `${size} at ${x}`)
  }
  // however many, and wherever: with its flame, its nose or a side, and however big it is by then
  for (const research of [{}, ALL]) for (const size of [[300, 110], SMALL, SIZE, [385, 160]]) for (const [x, to] of [[0.3, 13], [0.3, 0], [2, 13], [12.7, 13], [12.7, 0]]) {
    for (const { box, part } of spots(Array.from({ length: 12 }, (_, i) => [x, to, KINDS[i % 4]]), size, { at: 13, research })) inside(box, size, `${part} at ${x}:`)
  }
  // with room between them they all keep to the first lane
  assert.equal(new Set(spots([[1, 12], [5, 12], [9, 12]]).map((s) => s.at[1])).size, 1)
})

test('conveyor ships are always drawn at one size, smaller than the planets, however many are under way, whatever upgrades they have and however large the window is', () => {
  const planet = 32 // (across, with its ring)
  for (const size of [SIZE, SMALL, [900, 141]]) for (const n of [1, 4, 8, 16, 24]) for (const research of [{}, ALL]) {
    const all = spots(Array.from({ length: n }, (_, i) => [1.5 + (i % 6), 12, KINDS[i % 4]]), size, { at: 12, research })
    for (const { big, box: [l, t, r, b] } of all) { assert.equal(big, 0.7); assert.ok(b - t < 0.55 * planet && r - l < 1.4 * planet, `${b - t} high and ${r - l} long`) } // (with its flames)
  }
})

test('a whole fleet of all kinds finds room on the map, wherever they are on their way', () => {
  let seed = 5
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [size, n] of [[SIZE, 16], [SMALL, 16], [[552, 172], 16], [[300, 150], 8]]) for (const research of [{}, ALL]) for (let i = 0; i < 100; i++) {
    const all = spots(Array.from({ length: n }, (_, k) => [1 + any() * 5, k % 2 ? 7 : 0, KINDS[Math.floor(any() * 4)]]), size, { at: 7, research }) // (far enough from where they land)
    apart(all.map((s) => s.box), `${size} ${i}:`)
  }
})

test('conveyor ships make way for each other without hopping about: most of the time each stays in its lane, where it really is', () => {
  let seed = 9, hops = 0, moved = 0, was = null
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647, kept = []
  const ships = Array.from({ length: 8 }, (_, i) => ({ x: 0.5 + any() * 5, dir: i % 2 ? 1 : -1, speed: Object.values(SHIPS)[i % 4].hop, kind: KINDS[i % 4] }))
  for (let t = 0; t < 600; t++) { // (ten minutes, in seconds)
    for (const s of ships) { s.x += s.dir / (s.speed * HOP); if (s.x > 5.5 || s.x < 0.5) { s.dir *= -1; s.x = Math.max(0.5, Math.min(5.5, s.x)) } }
    const all = spots(ships.map((s) => [s.x, s.dir > 0 ? 6 : 0, s.kind]), SIZE, { at: 6, kept }).map((s, i) => ({ lane: kept[i].at, off: Math.abs(s.at[0] - planetAt(ships[i].x, SIZE)), dir: ships[i].dir, box: s.box }))
    for (const dir of [1, -1]) for (let at = 0; at < 9; at++) apart(all.filter((s) => s.dir === dir && s.lane === at).map(({ box: [l, , r] }) => [l, 0, r, 1]), `${t} in lane ${at}`)
    if (was) all.forEach((s, i) => { if (s.dir === was[i].dir && s.lane !== was[i].lane) hops++ })
    moved += all.filter((s) => s.off > 12).length
    was = all
  }
  assert.ok(hops < 8 * 8, `${hops} times`)
  assert.ok(moved < 0.05 * 600 * 8, `${moved}`)
})

test('a conveyor ship keeps to its lane for as long as that is free, and glides into another', () => {
  const kept = [], lanes = (...xs) => { spots(xs.map((x) => [x, 12]), SIZE, { kept, at: 12 }); return xs.map((_, i) => kept[i].at) }
  const [a, b] = lanes(2, 2.1)
  assert.notEqual(a, b)
  assert.deepEqual(lanes(5.5, 2.2), [a, b]) // (the first has flown on)
  assert.deepEqual(lanes(0.5, 5), [a, b])
  assert.deepEqual(lanes(0.5, 5, 0.52), [a, b, b]) // (a new one takes the lane that is free there, and the others stay in theirs)
  assert.deepEqual(lanes(4.9, 5, 0.52), [a, b, b])
  const y = kept[2].y
  assert.deepEqual(lanes(9, 5, 4.98).slice(0, 2), [a, b]) // (and the last to come makes way, not those before it)
  assert.equal(kept[2].at, a)
  const next = kept[2].y
  for (let i = 0; i < 20; i++) lanes(9, 5, 4.98)
  assert.ok(Math.abs(next - y) > 1 && Math.abs(next - y) < Math.abs(kept[2].y - y) / 2, `${y}, ${next}, ${kept[2].y}`)
})

// ---- what conveyor ships say ---------------------------------------------------------------------------------------------------

const say = (sim, i = 0) => { const { doing, more, fuel } = task(sim, sim.flights()[i]); return [doing, more, fuel] }
const TANK = (n) => `${n} of ${FUEL} energy in its tank`

test('a conveyor ship says what it is doing, with what, when it arrives, and how full its tank is', () => {
  const { sim, S, P } = away(1, 2, { bots: 1 })
  assert.deepEqual(say(sim), ['Standing by on Meadow', 'Choose a trip for it', TANK(FUEL)])
  sim.order(0, HOME)
  assert.deepEqual(say(sim).slice(0, 2), ['Waiting to be loaded on Meadow', 'Empty, to load on Meadow'])
  run(sim, 1)
  assert.deepEqual(say(sim).slice(0, 2), ['Waiting on Meadow for more to load', 'Meadow keeps what is left for its own bots and machines'])
  P.energy = 0
  assert.equal(say(sim)[1], 'No cargo on Meadow yet')
  P.energy = 500
  P.grass.wild = 40
  assert.equal(say(sim)[1], 'Only 40 Wild there for it so far')
  P.grass.wild = 0
  P.grass.sunwheat = 5 * HAUL
  until(sim, () => P.bots.utility[0].x >= 1)
  assert.deepEqual(say(sim).slice(0, 2), ['Loading on Meadow', 'Nothing on board yet, for your ship'])
  until(sim, () => P.grass.sunwheat < 1 && !P.bots.utility[0].job)
  assert.equal(say(sim)[0], 'Waiting on Meadow for more to load')
  assert.match(say(sim)[1], new RegExp(`^${5 * HAUL} of ${HOLD} room so far, leaves when full, or in 1 min`))
  P.grass.rye = HOLD - 5 * HAUL
  Object.assign(P.seeds, { rye: 5, fescue: 2 })
  P.drops.root = 1
  until(sim, () => S.ships[0].hold.grass.rye >= HAUL)
  assert.equal(say(sim)[1], `${5 * HAUL} Sunwheat, ${HAUL} Ryegrass, 7 seeds, 1 Old root, for your ship`)
  until(sim, flying(S, 0))
  const cargo = `${HOLD - 5 * HAUL} Ryegrass, ${5 * HAUL} Sunwheat, 7 seeds, 1 Old root`
  until(sim, () => sim.flights()[0].left <= 60)
  assert.deepEqual(say(sim), ['To Stream, there in 1 min', `Stops there on its way to your ship. ${cargo}, from Meadow`, TANK(FUEL / 2)])
  assert.deepEqual(aboutMap(sim, 'flight-0'), { name: 'Hauler 1', more: `To Stream, there in 1 min. Stops there on its way to your ship. ${cargo}, from Meadow`, to: ['Conveyors', 'ship-0'] })
  until(sim, there(S, 0, 1))
  assert.deepEqual(say(sim), ['Waiting for fuel on Stream', `${cargo}, from Meadow`, TANK(0)])
  until(sim, () => S.ships[0].fuel > 100)
  assert.equal(say(sim)[0], 'Refuelling on Stream')
  until(sim, flying(S, 0))
  assert.deepEqual(say(sim).slice(0, 2), ['To your ship, there in 2 min', `${cargo}, from Meadow`])
  until(sim, there(S, 0, SHIP))
  assert.equal(say(sim)[0], 'Waiting to be unloaded at your ship')
  until(sim, () => S.bots.utility[0].x >= 1)
  assert.equal(say(sim)[0], 'Unloading at your ship')
  S.ships[0].hold = { ...empty(), grass: { rye: 20, gone: 7 }, drops: { gone: 1 }, from: 0, to: SHIP } // from before something was taken out of data.js
  assert.equal(say(sim)[1], '20 Ryegrass, from Meadow')
})

test('a conveyor ship that cannot go on says what it needs, and whether that is up to you', () => {
  const { sim, S, P, Q } = away(3, 2, { bots: 1 }), s = S.ships[0], you = '. There is no utility bot for that, so it is up to you'
  // a free port
  for (const i of [0, 1]) sim.order(i, { from: 1, to: 0, what: 'any', mode: 'repeat' })
  run(sim, 2)
  assert.deepEqual(say(sim, 1).slice(0, 2), ['Waiting on Meadow for a free port', 'None is free on Stream now. Empty, to load on Stream'])
  // a port on the way
  S.planets[1].built.port = 0
  sim.order(2, { from: 2, to: 0, what: 'any', mode: 'once' })
  run(sim, 1)
  assert.deepEqual(say(sim, 2).slice(0, 2), ['Cannot get to Marsh', 'No docking port on the way is in reach, for it to refuel. Empty, to load on Marsh'])
  // energy, or a utility bot, to refuel
  Object.assign(s, { up: false, dock: 0, x: 0, fuel: 100 })
  P.energy = 0
  run(sim, 1)
  assert.deepEqual(say(sim).slice(0, 2), ['Waiting for fuel on Meadow', `There is no energy to spare. Its own cells take ${Math.floor((FUEL - 100) / SUN / 60)} min 29 s at most`])
  P.bots.utility = []
  assert.match(say(sim)[1], /^There is no utility bot for that. Its own cells take 2 min \d+ s at most$/)
  // you, where there is no utility bot
  Object.assign(s, { dock: 2, x: 2 })
  Q.bots.utility = S.bots.utility = []
  assert.equal(say(sim)[1], 'There is no utility bot for that, so it is up to you')
  s.hold = { ...empty(), energy: 500, from: 0, to: 2, what: 'any' }
  assert.deepEqual(say(sim).slice(0, 2), ['Waiting to be unloaded on Marsh', `500 energy, from Meadow${you}`])
  Object.assign(s, { dock: SHIP })
  s.hold.to = SHIP
  assert.deepEqual(say(sim).slice(0, 2), ['Waiting to be unloaded at your ship', `500 energy, from Meadow${you}`])
  Object.assign(s, { loading: true })
  s.hold = { ...empty(), from: SHIP, to: 0, what: 'grass' }
  S.grass.rye = 1e5
  run(sim, 1)
  assert.deepEqual(say(sim).slice(0, 2), ['Waiting to be loaded at your ship', `Nothing on board yet, for Meadow${you}`])
})

test('a conveyor ship that brings energy or seed to a planet says when that has enough, and what your ship keeps', () => {
  const { sim, S, P } = away(1), s = S.ships[0], more = (what) => { sim.order(0, { from: SHIP, to: 0, what, mode: 'repeat' }); Object.assign(s, { hold: null, loading: false }); run(sim, 0.1); return say(sim)[1] }
  Object.assign(s, { dock: SHIP, x: 1 })
  P.energy = sim.capacity(0)
  assert.equal(more('energy'), 'Meadow has all the energy it can store')
  P.crop = 'rye'; P.seeds.rye = S.seeds.rye = 1e4
  assert.equal(more('seeds'), 'Meadow has all the seed that its bots need')
  S.el.Fe = 100
  assert.equal(more('Fe'), `Your ship keeps ${RULES.keep.el} Iron for itself`)
  S.el.Fe = 0
  assert.equal(more('Fe'), 'No Iron at your ship yet')
})

test('one that finds its own trips says why it stands by', () => {
  const sim = createSim(), { S } = sim, now = () => say(sim).slice(0, 2)
  rich(sim)
  learn(sim, 'conveyor')
  sim.build('ship')
  assert.deepEqual(now(), ['Standing by at your ship', 'No other planet has a docking port yet'])
  sim.settle('port')
  sim.build('ship'); sim.build('ship') // (the third one no longer finds a berth at your ship)
  assert.deepEqual(S.ships.map((s) => s.dock).toSorted(), [SHIP, SHIP, 0])
  land(sim, 1)
  run(sim, 2)
  assert.deepEqual(now(), ['Standing by at your ship', 'Nothing is worth a flight now'])
})

test('what each kind of conveyor ship can do is told in five figures, and every upgrade changes them', () => {
  const { S } = createSim(), five = (kind) => figures(S, kind).map(([name, v]) => `${name} ${v}`).join(', ')
  assert.equal(five('ship'), 'Room 4000, A planet in 2:00, Fuel 400, Range 1 planet, Loaded in 1:12')
  assert.equal(five('blitz'), 'Room 1200, A planet in 0:30, Fuel 1000, Range 1 planet, Loaded in 0:32')
  assert.equal(five('tanker'), 'Room 20.0k, A planet in 5:00, Fuel 1000, Range 3 planets, Loaded in 2:58')
  assert.equal(five('sailer'), 'Room 8000, A planet in 6:00, Fuel None, Range No limit, Loaded in 2:23')
  assert.deepEqual([LAP, HAUL, SHIPS.ship.crew, ((HOLD / HAUL) * LAP) / 3 < 72], [8, 150, 3, true]) // (so many loads, each of so many seconds, by three bots at a time)
  for (const kind of KINDS) for (const id of ['shiphold', 'shipspeed', 'shipfuel', 'shiptank', 'shipstop', 'utilityload', 'botspeed']) {
    if (kind === 'sailer' && (id === 'shipfuel' || id === 'shiptank')) continue // (it needs neither)
    const all = Array.from({ length: RESEARCH[id].max + 1 }, (_, n) => { S.research[id] = n; return five(kind) })
    assert.equal(new Set(kind === 'blitz' ? [all[0], all.at(-1)] : all).size, kind === 'blitz' ? 2 : all.length, `${kind} ${id}`) // (a hold that small is loaded in so few seconds that not every level shows)
    S.research[id] = 0
  }
})

// ---- where the windows stand -----------------------------------------------------------------------------------------------------

test('a window dropped on another takes its spot, and that one goes where it came from', () => {
  assert.deepEqual(swap(WINDOWS, 'map', 'planet'), ['map', 'ship', 'planet'])
  assert.deepEqual(swap(WINDOWS, 'ship', 'map'), ['planet', 'map', 'ship'])
  for (const a of WINDOWS) for (const b of WINDOWS) {
    const next = swap(WINDOWS, a, b)
    assert.deepEqual([...next].sort(), [...WINDOWS].sort(), 'each is still there once')
    assert.equal(next.indexOf(a), WINDOWS.indexOf(b))
    assert.deepEqual(swap(next, a, b), WINDOWS, 'and back again')
  }
})

test('the windows stand as they were left, or as usual when what was saved cannot be used', () => {
  const left = ['map', 'planet', 'ship']
  assert.deepEqual(arranged(JSON.stringify(left)), left)
  for (const text of [null, undefined, '', 'no', 'null', '{}', '3', '[]', '["map","ship"]', '["map","map","ship"]', '["map","ship","planet","ship"]', '["map","ship","toString"]']) assert.deepEqual(arranged(text), WINDOWS, String(text))
  arranged(null).reverse()
  assert.deepEqual(arranged(null), ['planet', 'ship', 'map'], 'the usual one stays as it is')
})

test('beside a planet the map is only as high as it needs and your ship gets the rest, and beside another window the ship is the lower one', () => {
  const [ship, map] = heights(['planet', 'ship', 'map']), share = (row) => +row.match(/([\d.]+)fr/)[1]
  assert.match(map, /156px/)
  assert.match(ship, /fr/)
  assert.deepEqual(heights(['planet', 'map', 'ship']), [map, ship])
  const [a, b] = heights(['map', 'ship', 'planet']).map(share)
  assert.ok(a < b)
  const [c, d] = heights(['ship', 'planet', 'map'])
  assert.equal(c, d)
})

test('the large window is no wider than a plan of its height, and the other two get the rest', () => {
  assert.equal(width(['planet'], [1500, 407], PLAN), Math.round((340 * PLAN[0]) / PLAN[1] + 8))
  for (const large of WINDOWS) for (const w of [800, 1000, 1500, 2100]) for (const h of [240, 340, 510]) assert.ok(width([large], [w, h], PLAN) <= w * 0.625 + 1)
  assert.equal(width(['planet'], [1000, 240], PLAN), 470, 'room for the buttons of the store')
  assert.equal(width(['map'], [1600, 340], PLAN), 1000)
})

test('a dragged window goes to the spot that the pointer is in, never its own, and nowhere outside', () => {
  const rects = { planet: { left: 0, top: 0, right: 500, bottom: 300 }, ship: { left: 504, top: 0, right: 800, bottom: 100 }, map: { left: 504, top: 104, right: 800, bottom: 300 } }
  assert.equal(under(rects, [250, 150], 'map'), 'planet')
  assert.equal(under(rects, [600, 50], 'map'), 'ship')
  assert.equal(under(rects, [600, 200], 'map'), null, 'its own')
  assert.equal(under(rects, [502, 50], 'map'), null, 'between two')
  assert.equal(under(rects, [250, 400], 'map'), null, 'outside')
})

test('nothing of all this breaks for a grass, a planet or a building with a name the drawings do not know', () => {
  const sim = createSim(), { S } = sim
  learnAll(sim)
  S.planets[0].grass.gone = 50 // (from before a grass was taken out of data.js)
  assert.doesNotMatch(aboutPlanet(sim, 0, 'store').more, /undefined|gone/)
  const { key } = PLANETS[0]
  PLANETS[0].key = 'new'
  try { assert.match(route(sim, SIZE).find((r) => r.key === 'planet0').svg, />1</) } finally { PLANETS[0].key = key } // (its number, then)
  assert.ok(Object.keys(SPECIES).length === KEYS.length)
})
