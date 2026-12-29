import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { craft as built } from '../src/fleet.js'
import { SHIP, empty } from '../src/routes.js'
import { VIEW, drawing, there, glow, about as aboutShip } from '../src/ship.js'
import { PLAN, FIELD, plan, ground, doing, errand, label, about as aboutPlanet } from '../src/planet.js'
import { route, fleet, task, figures, about as aboutMap } from '../src/map.js'
import { reach } from '../src/draw.js'
import { WINDOWS, arranged, swap, heights, width, under } from '../src/spots.js'
import { GRID, RULES, RESEARCH, BUILD, BASE, SHIPS, PLANETS, KEYS, SPECIES } from '../src/data.js'

const SIZE = [480, 190], SMALL = [370, 125] // how wide and high the map is in a large window and in a small one
const KINDS = Object.keys(SHIPS), HERE = Object.keys(BUILD).filter((id) => BUILD[id].here)
const run = (sim, s) => { for (let i = 0; i < s * 10; i++) sim.step(0.1) }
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
const look = (pieces) => pieces.map((p) => `${p.group} ${p.key} ${p.at ?? ''} ${p.svg}`).join('\n')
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
    for (const id in BUILD) if (!S.built[id] && !(BUILD[id].here && S.planets[0].bots[id].length) && sim.open(BUILD[id].needs)) { assert.ok(sim.build(id), id); changed(id) }
    for (const id in BASE) if (!S.planets[0].built[id] && sim.open(BASE[id].needs)) { assert.ok(sim.settle(id), id); changed(`${id} on the planet`) }
  }
  make()
  for (let id; (id = Object.keys(RESEARCH).find((id) => S.research[id] < RESEARCH[id].max && sim.open(RESEARCH[id].needs)));) { S.research[id]++; changed(`${id} ${S.research[id]}`); make() }
  for (const id in RESEARCH) assert.equal(S.research[id], RESEARCH[id].max, id)
  while (!sim.full('panel')) { sim.build('panel'); changed(`panel ${S.built.panel}`) }
  for (const id in BASE) while (!sim.baseFull(id, 0)) { assert.ok(sim.settle(id)); changed(`${id} ${S.planets[0].built[id]}`) }
  for (const pieces of [drawing(sim), plan(sim, 0), [...route(sim, SIZE), ...fleet(sim, SIZE)]]) { // (by these the page tells them apart as they change)
    const names = pieces.map((p) => `${p.group}/${p.key}`)
    assert.equal(new Set(names).size, names.length)
  }
})

// where a click can lead: tabs, and the rows in them
const ROWS = { Research: Object.keys(RESEARCH), Build: ['panel', ...HERE, ...Object.keys(BASE), ...KINDS], Utilities: ['sower', 'utility', 'furnace', 'extractor', 'composter', 'store'], Ship: [], Planets: PLANETS.map((_, p) => p), Furnace: [], Extractor: [], Composter: [] }
test('whatever state things are in, every part has something sensible to say, and leads to a tab and a row that there is', () => {
  const sim = createSim(), { S } = sim, seen = new Set()
  const check = (when) => {
    const all = [...there(sim).map((id) => aboutShip(sim, id)), ...S.planets.flatMap((P, p) => (P ? ['field', 'store', 'pad', 'utility', ...Object.keys(BASE)].map((id) => aboutPlanet(sim, p, id)) : []))]
    all.push(...S.ships.map((_, i) => aboutMap(sim, `flight-${i}`)), ...PLANETS.map((_, p) => aboutMap(sim, `planet-${p}`)))
    for (const { name, more, to, planet } of all) {
      fine(name, when); fine(more, `${when}, ${name}`)
      if (planet !== undefined) { assert.ok(PLANETS[planet]); continue }
      const [tab, row] = to, rows = tab === 'Conveyors' ? S.ships.map((_, i) => `ship-${i}`) : ROWS[tab]
      assert.ok(rows && (row === undefined || rows.includes(row)), `${when}, ${name}: ${to}`)
      seen.add(tab)
    }
    for (const w of [aboutShip(sim, 'ship'), aboutMap(sim, 'flights')]) { fine(w.name, when); assert.doesNotMatch(w.more, /undefined|NaN|null/) }
    S.planets.forEach((P, p) => P && [...['furnace', 'extractor', 'composter'].map((m) => doing(sim, p, m)), ...P.bots.utility.map((b) => errand(sim, p, b))].forEach((t) => fine(t, `${when}, planet ${p}`)))
    sim.flights().forEach((f) => { const { doing, more, fuel } = task(sim, f); [doing, more, fuel].forEach((t) => fine(t, `${when}, ${f.kind} ${f.i}`)) })
  }
  check('at the start')
  rich(sim)
  learn(sim, 'bots', 'ports', 'furnaces')
  check('with nothing built')
  learnAll(sim)
  for (let p = 0; p < 4; p++) {
    if (p) { rich(sim); assert.ok(sim.travel(p)); check(`on the way to ${p}`); run(sim, RULES.trip + 1) }
    if (p === 2) continue // (left as it is)
    for (const id of [...HERE, 'utility', 'utility', ...KINDS]) assert.ok(sim.build(id), id)
    for (const id in BASE) assert.ok(sim.settle(id), id)
    Object.assign(S.planets[p], { crop: 'fescue', feeding: true })
    S.planets[p].bots.utility.forEach((b, i) => Object.assign(b, { to: ['furnace', 'extractor', 'composter'][i], grass: i ? 'any' : 'rye' }))
    check(`with one of everything on ${p}`)
  }
  let seed = 11
  const any = (list) => list[(seed = (seed * 16807) % 2147483647) % list.length]
  for (let i = 0; i < 150; i++) {
    const s = i % S.ships.length, P = any(S.planets.filter(Boolean))
    if (any([1, 0])) sim.order(s, { from: any([SHIP, 0, 1, 2, 3]), to: any([SHIP, 0, 1, 2, 3]), what: any(['any', 'energy', 'grass', 'seeds', 'el', 'C', 'rye', 'fertilizer']), mode: any(['repeat', 'once', 'off']) })
    else sim.steer(true, s)
    if (any([1, 0, 0])) P.energy = any([0, 100, sim.capacity(S.planets.indexOf(P))])
    if (any([1, 0, 0])) P.grass[any(KEYS)] = any([0, 40, 5000])
    if (any([1, 0, 0, 0, 0])) S.energy = any([0, 1e6])
    if (any([1, 0, 0, 0, 0, 0]) && !S.travel) sim.travel(any([0, 1, 2, 3]))
    run(sim, any([1, 3, 8]))
    check(`step ${i}`)
  }
  assert.ok(seen.has('Build') && seen.has('Utilities') && seen.has('Conveyors') && seen.has('Research'))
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
  assert.deepEqual(there(sim).toSorted(), ['cockpit', 'furnace'])
  for (const group of ['wings', 'tiles', 'drum', 'control', 'funnel', 'dock']) assert.ok(!drawing(sim).some((p) => p.group === group), group)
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
  assert.deepEqual([to('panels'), to('dock'), to('extractor'), to('composter'), to('control')], [['Build', 'panel'], ['Build', 'ship'], ['Research', 'extractspeed'], ['Research', 'compostspeed'], ['Research', 'botspeed']])
  assert.ok(sim.build('ship'))
  assert.deepEqual(to('dock'), ['Research', 'blitzes'])
  learnAll(sim)
  assert.deepEqual([to('furnace'), to('extractor'), to('composter'), to('control'), to('dock')], [['Furnace'], ['Extractor'], ['Composter'], ['Build', 'mower'], ['Conveyors']])
  assert.equal(there(sim).length, 7)
})

test('a part of the ship says what it is and how far it has come', () => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'solar', 'furnace', 'utilities', 'sowers', 'conveyor')
  Object.assign(S.research, { furnace: 2, shiphold: 2, shipspeed: 1 })
  for (let i = 0; i < 46; i++) sim.build('panel')
  assert.equal(aboutShip(sim, 'dock').name, `Conveyor ship dock, 4 of ${Object.values(RESEARCH).reduce((n, r) => n + (r.group === 'Conveyor ships' ? r.max : 0), 0)} upgrades`)
  assert.equal(aboutShip(sim, 'panels').name, 'Solar panels, 46 of 100')
  assert.equal(aboutShip(sim, 'furnace').name, `Furnace, 2 of ${RESEARCH.furnace.max} upgrades`)
  assert.equal(aboutShip(sim, 'furnace').more, 'Nothing queued')
  assert.equal(aboutShip(sim, 'control').more, 'Steers mowing, sowing and utility bots on every planet')
  S.grass.rye = 100; sim.enqueue('furnace', 'rye')
  assert.match(aboutShip(sim, 'furnace').more, /Ryegrass/)
})

test('the title of the ship\'s window is short, also on the way to a planet, to stay clear of the wings', () => {
  const sim = createSim()
  PLANETS.forEach((planet, p) => {
    rich(sim)
    if (p) {
      sim.travel(p)
      const { name } = aboutShip(sim, 'ship')
      assert.ok(sim.S.travel && name.includes(planet.name) && name.length <= 20, name)
      run(sim, 13)
    }
    assert.equal(aboutShip(sim, 'ship').name, 'Your ship')
  })
})

test('the dock has a berth on each side for a conveyor ship, solid while one is there and as full as it is, and dashed while there is none', () => {
  const sim = createSim(), { S } = sim, dashed = () => drawing(sim).filter((p) => p.group === 'dock' && p.svg.includes('stroke-dasharray')).length
  rich(sim)
  learn(sim, 'conveyor')
  assert.equal(dashed(), 2)
  sim.steer(false)
  for (const kind of KINDS) {
    S.ships = [Object.assign(built(kind, 0, false), { berth: 'ship', task: 'unload', hold: { ...empty(), grass: { rye: 1e5 } } })]
    assert.equal(dashed(), 1, kind)
    const hold = () => drawing(sim).find((p) => p.key === 'hold-1').svg
    assert.ok(hold().includes('fill="currentColor"') && !hold().includes('clip-path'), kind) // (solid up to the nose)
    S.ships[0].hold.grass.rye = 180 * SHIPS[kind].hold
    assert.match(hold(), /clip-path: inset\(0 50% 0 0\)/, kind)
    S.ships[0].hold = null
    assert.ok(!hold().includes('fill="currentColor"'), kind)
  }
  S.ships.push(Object.assign(built('ship', 0, false), { berth: 'ship', task: 'fuel' }), Object.assign(built('ship', 0, false), { berth: 'port', task: 'fuel' }))
  assert.equal(dashed(), 0)
  S.ships.shift()
  assert.equal(dashed(), 1) // (the one at the planet's port is not at the ship)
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

test('a planet shows its field, its store and the landing pad, and a dashed lot for each thing that can be built, once it has been researched', () => {
  const sim = createSim(), { S } = sim, groups = () => new Set(plan(sim, 0).map((p) => p.group)), lots = (id) => plan(sim, 0).filter((p) => p.group === id && p.key.startsWith('lot'))
  assert.deepEqual([...groups()], ['field', 'store', 'pad'])
  assert.deepEqual(plan(sim, 3), []) // (you have not been there)
  rich(sim)
  learn(sim, 'silos')
  assert.deepEqual([...groups()].toSorted(), ['field', 'furnace', 'pad', 'road', 'silo', 'store'])
  learnAll(sim)
  for (const id in BASE) assert.equal(lots(id).length, BASE[id].max, id)
  // all inside the plan, and none over another, over the field, the store, the pad or the road
  const [x, y, w, h] = FIELD, at = (key) => boxes(plan(sim, 0).find((p) => p.key === key).svg)
  const all = [[x, y, x + w, y + h], [216, 22, 276, 158], [10, 156, 202, 330], ...at('road'), ...Object.keys(BASE).flatMap((id) => lots(id).flatMap((p) => boxes(p.svg)))]
  for (const b of all) inside(b, PLAN)
  apart(all)
  assert.deepEqual([w / GRID.w, h / GRID.h], [3, 3])
  // what is built takes the place of the first lots, and stays within its own whatever upgrades it has
  for (const id in BASE) {
    const lot = lots(id).map((p) => boxes(p.svg)[0]), step = lot[1] ? lot[1][0] - lot[0][0] : 100
    while (!sim.baseFull(id, 0)) {
      assert.ok(sim.settle(id), id)
      const n = S.planets[0].built[id], own = plan(sim, 0).filter((p) => p.group === id && p.key !== 'label' && !p.key.startsWith('lot'))
      assert.deepEqual([own.length, lots(id).length], [n, BASE[id].max - n], id)
      own.forEach((p, i) => { for (const b of boxes(p.svg)) assert.ok(b[0] >= lot[i][0] - 3 && b[2] <= lot[i][0] + step - 2 && b[1] >= lot[i][1] - 3 && b[3] <= lot[i][1] + 56, `${id} ${i}: ${b} in ${lot[i]}`) })
    }
  }
})

test('every lot has a name over it, and names do not run into each other', () => {
  const sim = createSim()
  learnAll(sim)
  const wide = (t) => [...t].reduce((n, c) => n + (/[ilt ]/.test(c) ? 3.5 : 7), 0) // (as measured on the page, give or take a few pixels)
  const names = plan(sim, 0).filter((p) => p.key === 'label').map((p) => { const [, x, y, t] = p.svg.match(/x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]+)</); return [+x, +y - 11, +x + wide(t) + 4, +y + 2] })
  assert.equal(names.length, Object.keys(BASE).length + 4)
  names.forEach((n) => inside(n, PLAN))
  apart(names)
  for (const id in BASE) assert.ok(plan(sim, 0).some((p) => p.svg.includes(`>${label(id)}<`)), id)
})

test('buildings show what they are doing: fire, drops and blades while they work, silos as full as they are, and arrays as bright as the sun', () => {
  const sim = createSim(), { S } = sim, P = S.planets[0], svg = (id) => plan(sim, 0).find((p) => p.key === `${id}0`).svg
  rich(sim)
  learnAll(sim)
  for (const id in BASE) sim.settle(id)
  const working = () => [svg('furnace').includes('class="fire on"'), svg('extractor').includes('class="drips on"'), svg('composter').includes('class="blades on"')]
  P.energy = sim.capacity(0) / 2
  assert.deepEqual(working(), [false, false, false])
  for (const m of ['furnace', 'extractor', 'composter']) P[m].push({ key: 'rye', n: 100, done: 0 })
  assert.deepEqual(working(), [true, true, true])
  assert.match(doing(sim, 0, 'furnace'), /^Burning Ryegrass, 100 left/)
  P.energy = sim.capacity(0) // no room for more
  assert.deepEqual(working(), [false, true, true])
  assert.equal(doing(sim, 0, 'furnace'), 'Waiting, because there is no room for more energy')
  assert.ok(!svg('silo').includes('clip-path'))
  P.energy = sim.capacity(0) * 0.2 // too little for extractors
  assert.deepEqual(working(), [true, false, true])
  assert.equal(doing(sim, 0, 'extractor'), 'Waiting, because less than 25% of the energy store is full')
  assert.match(svg('silo'), /clip-path: inset\(80% 0 0\)/)
  const bright = () => +svg('array').match(/opacity="([\d.]+)"/)[1], at = (phase) => { while (sim.clock(0).phase !== phase) sim.step(0.1); Object.assign(P, { weather: 0, spell: 1e3 }); return bright() }
  S.research.moonlight = 0
  const [day, dusk, night] = ['Day', 'Dusk', 'Night'].map(at)
  assert.ok(day === 1 && dusk < 0.8 && night < 0.4 && night > 0, `${day} ${dusk} ${night}`)
  S.research.moonlight = 1
  assert.equal(bright(), dusk) // (half of what they make by day)
})

test('the store shows how much grass there is and how much of it is rare', () => {
  const sim = createSim(), P = sim.S.planets[0], tiles = () => plan(sim, 0).filter((p) => p.key.startsWith('tile')), pale = () => tiles().filter((p) => !p.svg.includes('currentColor')).length
  assert.equal(tiles().length, 0)
  let was = 0
  for (const n of [30, 300, 3000, 30000]) { P.grass.wild = n; assert.ok(tiles().length > was, `${n}`); was = tiles().length }
  P.grass.wild = 1e9
  assert.ok(tiles().length === 32 && pale() === 0)
  P.grass.sunwheat = 1e9
  assert.equal(pale(), 16)
  for (const p of tiles()) inside(boxes(p.svg)[0], PLAN)
})

test('mowing and sowing bots are on the field where they work, and your ship is on the pad while you are there', () => {
  const sim = createSim(), { S } = sim, on = (p, kind) => plan(sim, p).filter((x) => x.group === 'field' && x.key.startsWith(kind))
  rich(sim)
  learn(sim, 'sowers', 'ports')
  for (const id of ['mower', 'mower', 'sower']) assert.ok(sim.build(id))
  assert.deepEqual([on(0, 'mower').length, on(0, 'sower').length], [2, 1])
  const [x, y, w, h] = FIELD, was = on(0, 'mower')[0].at
  for (let i = 0; i < 60; i++) { run(sim, 1); for (const b of [...on(0, 'mower'), ...on(0, 'sower')]) assert.ok(b.at[0] >= x - 5 && b.at[0] <= x + w + 5 && b.at[1] >= y && b.at[1] + 9 <= y + h + 1, `${b.at}`) }
  assert.notDeepEqual(on(0, 'mower')[0].at, was)
  const pad = (p) => plan(sim, p).filter((x) => x.group === 'pad').map((x) => x.key)
  assert.deepEqual(pad(0), ['label', 'pad', 'ship'])
  assert.equal(aboutPlanet(sim, 0, 'field').name, 'Field, 2 mowing and 1 sowing bots')
  sim.travel(1)
  assert.deepEqual(pad(0), ['label', 'pad', 'free'])
  run(sim, 13)
  assert.deepEqual([pad(0), pad(1)], [['label', 'pad', 'free'], ['label', 'pad', 'ship']])
  assert.equal(aboutPlanet(sim, 0, 'pad').name, 'Landing pad')
  assert.deepEqual(aboutPlanet(sim, 0, 'pad').to, ['Planets', 0])
  assert.equal(aboutPlanet(sim, 1, 'field').name, 'Field, no bots') // (bots stay where they were built)
  assert.equal(S.planets[1].bots.mower.length, 0)
})

test('a utility bot goes along the road to its machine and back, stands in the yard between trips, and does not cover another', () => {
  const sim = createSim(), P = sim.S.planets[0]
  rich(sim)
  learnAll(sim)
  for (const id of ['furnace', 'extractor', 'composter']) sim.settle(id)
  const bots = () => plan(sim, 0).filter((p) => p.group === 'bots'), bot = (x, more) => ({ grass: 'any', to: 'furnace', load: null, x, ...more }), long = 9 + 8 * (1 + RESEARCH.utilityload.max)
  for (const to of ['furnace', 'extractor', 'composter']) {
    const way = Array.from({ length: 21 }, (_, i) => { P.bots.utility = [bot(i / 20, { to, load: i < 10 ? { key: 'rye', n: 40 } : null })]; return bots()[0].at }), half = way.slice(1, 10), back = way.slice(10, 21)
    assert.ok(half.every(([x, y], i) => y === half[0][1] && (!i || x > half[i - 1][0])), `${to}: ${half}`)
    assert.ok(back.every(([x, y], i) => y === back[0][1] && (!i || x < back[i - 1][0])), `${to}: ${back}`)
    assert.ok(back[0][1] > half[0][1])
    const [machine] = boxes(plan(sim, 0).find((p) => p.key === `${to}0`).svg)
    if (machine) assert.ok(Math.abs(back[0][0] - machine[0]) < 40, `${to}: ${back[0]} at ${machine}`)
  }
  // however many of them are under way at a time: none covers another or leaves the plan, and those there is no room for stand in the yard
  let seed = 7
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647, box = ({ at: [x, y], svg }) => svg.includes('scale(-1') ? [x - 9, y - 4.5, x + long - 9, y + 4.5] : [x - long + 9, y - 4.5, x + 9, y + 4.5]
  for (let i = 0; i < 300; i++) {
    P.bots.utility = Array.from({ length: 8 }, () => { const x = any() < 0.2 ? 0 : any(); return bot(x, { to: ['furnace', 'extractor', 'composter'][Math.floor(any() * 3)], load: x && x < 0.5 ? { key: 'rye', n: 40 } : null }) })
    const all = bots().map(box)
    assert.equal(all.length, 8)
    all.forEach((b) => inside(b, PLAN, i))
    apart(all, i)
  }
  P.bots.utility = [bot(0.3), bot(0.8), bot(0.31), bot(0.79)] // (to the furnace, which is right at the door: there is room for one each way with all its cars)
  assert.deepEqual(bots().map((b) => [b.key, b.at[0] === 263]).toSorted(), [['bot0', true], ['bot1', false], ['bot2', false], ['bot3', false]])
  P.bots.utility = Array.from({ length: 12 }, () => bot(0))
  assert.equal(bots().length, 7)
  assert.ok(look(plan(sim, 0)).includes('>+5<'))
  for (const p of bots()) inside([p.at[0] - 40, p.at[1] - 5, p.at[0] + 9, p.at[1] + 5], PLAN)
  // what each says that it is at
  const say = (b) => errand(sim, 0, b)
  P.grass.rye = 0
  assert.equal(say(bot(0, { grass: 'rye' })), 'Waiting for Ryegrass in the store')
  P.grass.rye = 50
  assert.equal(say(bot(0, { grass: 'rye' })), 'Waiting, enough is queued')
  assert.equal(say(bot(0.2, { load: { key: 'rye', n: 40 } })), 'Taking 40 Ryegrass there')
  assert.equal(say(bot(0.7)), 'On its way back')
  P.built.composter = 0
  assert.equal(say(bot(0, { to: 'composter' })), 'There is no composter here yet')
})

test('a conveyor ship stands at a port of its own for as long as it is docked there, or below while it waits for one', () => {
  const sim = createSim(), { S } = sim, kept = new Map(), at = () => Object.fromEntries(plan(sim, 0, kept).filter((p) => p.group === 'ships').map((p) => [p.key, p.at]))
  rich(sim)
  learnAll(sim)
  for (let i = 0; i < 3; i++) sim.settle('port')
  S.ships = KINDS.map((kind) => Object.assign(built(kind, 0, false), { berth: 'port', task: 'load' }))
  S.ships[3].berth = null
  const ports = plan(sim, 0).filter((p) => p.group === 'port' && p.key.startsWith('port')).map((p) => p.svg.match(/translate\((\d+) (\d+)\)/).slice(1).map(Number))
  const was = at()
  for (const i of [0, 1, 2]) assert.ok(ports.some(([x, y]) => Math.abs(was[`ship${i}`][0] - x - 39) < 1 && Math.abs(was[`ship${i}`][1] - y - 30) < 1), `${i}: ${was[`ship${i}`]}`)
  assert.equal(new Set([0, 1, 2].map((i) => was[`ship${i}`][0])).size, 3)
  assert.ok(was.ship3[1] > ports[0][1] + 56)
  S.ships[0].berth = null // the first one leaves: the others stay where they are, and the next one takes its place
  S.ships[0].up = true
  let now = at()
  assert.deepEqual([now.ship0, now.ship1, now.ship2], [undefined, was.ship1, was.ship2])
  S.ships[3].berth = 'port'
  now = at()
  assert.deepEqual([now.ship3, now.ship1], [was.ship0, was.ship1])
  // however big they are by now, all stay on the plan
  for (const p of plan(sim, 0, kept).filter((p) => p.group === 'ships')) for (const [x0, y0, x1, y1] of boxes(p.svg.slice(p.svg.lastIndexOf('<rect')))) inside([p.at[0] + x0, p.at[1] + y0, p.at[0] + x1, p.at[1] + y1], PLAN, p.key)
  S.ships = Array.from({ length: 9 }, () => built('tanker', 0, false))
  const wait = plan(sim, 0).filter((p) => p.group === 'ships')
  assert.ok(wait.filter((p) => p.at).length === 5 && look(wait).includes('>+4<'))
})

test('the field is painted cell by cell: dark where it is bare, brighter the further it has grown, and pale where grass is rare', () => {
  const sim = createSim(), P = sim.S.planets[0], pixels = new Uint32Array(GRID.w * GRID.h), light = (i) => [0, 8, 16].reduce((n, s) => n + ((pixels[i] >> s) & 255), 0)
  P.g[0] = -1
  ;[0, 0.3, 0.6, 0.95, 1].forEach((g, i) => { P.sp[i + 1] = KEYS.indexOf('wild'); P.g[i + 1] = g })
  P.sp[6] = KEYS.indexOf('halflight'); P.g[6] = 1
  ground(P, pixels)
  for (let i = 1; i < 7; i++) assert.ok(light(i) > light(i - 1), `${i}: ${light(i)} after ${light(i - 1)}`)
  assert.ok([...pixels].every((p) => p >>> 24 === 255)) // (none of it see-through)
  assert.deepEqual([pixels[0] & 255, (pixels[0] >> 8) & 255, (pixels[0] >> 16) & 255], [0x22, 0x22, 0x22])
})

// ---- the conveyor ships on the map ---------------------------------------------------------------------------------------------

test('the map shows every planet, the one you are on, how much energy each has, and its ports, solid while they are taken', () => {
  const sim = createSim(), { S } = sim, planet = (p) => route(sim, SIZE).find((r) => r.key === `planet${p}`).svg, here = () => PLANETS.map((_, p) => p).filter((p) => planet(p).includes('data-here'))
  assert.equal(route(sim, SIZE).filter((r) => r.group === 'planets').length, PLANETS.length)
  assert.deepEqual(here(), [0])
  rich(sim)
  sim.travel(1)
  run(sim, 13)
  assert.deepEqual(here(), [1])
  const looks = [0, 300, 600, 1000].map((n) => { S.planets[0].energy = n; return planet(0) })
  assert.equal(new Set(looks).size, 4)
  const P = S.planets[0], solid = () => (planet(0).match(/width="4" height="4" fill="currentColor"/g) ?? []).length, all = () => (planet(0).match(/width="4" height="4"/g) ?? []).length
  assert.equal(all(), 0)
  P.built.port = 4
  S.ships = [Object.assign(built('ship', 0, false), { berth: 'port' }), built('ship', 0, false)]
  assert.deepEqual([all(), solid()], [4, 1])
  S.planets[5] = P // (the last one, with its ports beside it: they are in the window too, however narrow that is)
  for (let w = 240; w < 500; w += 3) for (const { part, at, svg } of route(sim, [w, 150])) if (part) for (const [l, , r] of boxes(svg)) inside([at[0] + l - 0.5, 0, at[0] + r + 0.5, 1], [w, 1], `${part} in ${w}`)
})

test('a window without conveyor ships says what comes first, and one with some how many there are', () => {
  const sim = createSim(), say = () => { const { name, more } = aboutMap(sim, 'flights'); return `${name} | ${more}` }
  assert.equal(say(), 'Conveyor ships | Research docking ports first')
  sim.S.research.bots = sim.S.research.ports = 1
  assert.equal(say(), 'Conveyor ships | Research them first')
  sim.S.research.conveyor = 1
  assert.equal(say(), 'Conveyor ships | None built yet')
  rich(sim)
  sim.build('ship'); sim.build('ship')
  assert.equal(say(), 'Conveyor ships, 2 | ')
  sim.S.ships[0].hold = { ...empty(), energy: 1000, grass: { rye: 200, wild: 50 }, from: 0, to: SHIP }
  assert.equal(say(), 'Conveyor ships, 2 | 350 on board')
})

// where conveyor ships are drawn, given as [x, whether loaded, the planet it flies to or null when it is on one, its kind]
const spots = (ships, size = SIZE, { at = 4, kept, research = {} } = {}) => {
  const sim = createSim(), { S } = sim
  S.at = at
  Object.assign(S.research, research)
  S.ships = ships.map(([x, loaded, to, kind = 'ship']) => {
    const s = built(kind, Math.round(x), false)
    if (to !== null) Object.assign(s, { x, up: true, range: 9, plan: { from: to, to: to ? 0 : 1, what: 'any', mode: 'repeat' } })
    if (loaded) s.hold = { ...empty(), grass: { rye: 100 }, from: 0, to: to ?? 0 }
    return s
  })
  return fleet(sim, size, kept).map((p) => { const [b] = boxes(p.svg); return { ...p, box: [p.at[0] + b[0], p.at[1] + b[1], p.at[0] + b[2], p.at[1] + b[3]] } })
}
const planetAt = (p, [w]) => (w * (p + 0.5)) / PLANETS.length
const ALL = { shiphold: RESEARCH.shiphold.max, shipspeed: RESEARCH.shipspeed.max }

test('a conveyor ship moves along the map with its load above the planets and without it below, and heads where it is going', () => {
  const out = [0.2, 1, 2.5, 3.9].map((x) => spots([[x, true, 4]])[0]), back = [4, 2.5, 1, 0.4].map((x) => spots([[x, false, 0]])[0])
  assert.ok(out.every((s, i) => !s.back && (!i || s.at[0] > out[i - 1].at[0])) && back.every((s, i) => s.back && (!i || s.at[0] < back[i - 1].at[0])))
  assert.ok(Math.abs(out[1].at[0] - planetAt(1, SIZE)) < 1 && Math.abs(back[0].at[0] - planetAt(4, SIZE)) < 1)
  assert.ok(out[0].at[1] < back[0].at[1])
  assert.deepEqual(spots([[1, false, null], [2, true, 4]]).map((s) => s.part), ['flight-0', 'flight-1'])
})

test('each kind of conveyor ship has a look of its own, longer with bigger holds and with longer flames from faster engines', () => {
  const kinds = KINDS.map((kind) => spots([[2, false, null, kind]])[0].svg)
  assert.equal(new Set(kinds).size, KINDS.length)
  for (const kind of KINDS) {
    const long = (research, up) => { const [tail, nose] = reach(kind, { shiphold: 0, shipspeed: 0, ...research }, up); return nose - tail }
    for (let n = 1; n <= ALL.shiphold; n++) assert.ok(long({ shiphold: n }, true) - long({ shiphold: n - 1 }, true) >= 0.9, `${kind} ${n}`)
    if (kind !== 'sailer') for (let n = 1; n <= ALL.shipspeed; n++) assert.ok(long({ shipspeed: n }, true) - long({ shipspeed: n - 1 }, true) >= 0.9, `${kind} ${n}`)
    assert.ok(long(ALL, true) < 1.6 * long({}, true), kind)
    const lit = (to) => spots([[2, false, to, kind]])[0].svg.includes('class="burn"')
    assert.deepEqual([lit(4), lit(null)], [kind !== 'sailer', false], kind) // (sails have no flames)
  }
})

test('conveyor ships at the same place are drawn side by side, and one behind the other when there are many', () => {
  for (const size of [SIZE, SMALL]) for (const [x, loaded, to] of [[2, false, null], [2.2, true, 4], [2.2, false, 0], [4, false, null], [0, false, null]]) {
    const all = spots(Array.from({ length: 6 }, () => [x, loaded, to]), size)
    apart(all.map((s) => s.box), `${size} at ${x}:`)
    assert.ok(new Set(all.map((s) => s.at[1])).size > 1, `${size} at ${x}`)
  }
  // however many, and wherever: none of them leaves the window, with its flame, its nose or a side, and however big it is by then
  for (const research of [{}, ALL]) for (const size of [[300, 110], SMALL, SIZE, [385, 160]]) for (const [x, loaded, to] of [[0, true, 5], [0, false, null], [0.1, false, 0], [2, true, 5], [4.9, true, 5], [5, false, 0], [5, false, null]]) {
    for (const { box, part } of spots(Array.from({ length: 12 }, (_, i) => [x, loaded, to, KINDS[i % 4]]), size, { at: 5, research })) inside(box, size, `${part} at ${x}:`)
  }
  // with room between them they all keep to the first lane
  assert.equal(new Set(spots([[0, true, 12], [4, true, 12], [8, true, 12]]).map((s) => s.at[1])).size, 1)
})

test('the fewer conveyor ships there are, and the more room, the larger they are drawn', () => {
  const big = (n, size) => +spots(Array.from({ length: n }, (_, i) => [i % 6, false, null, KINDS[i % 4]]), size)[0].svg.match(/scale\(-?([\d.]+)/)[1]
  const all = [1, 4, 8, 16].map((n) => big(n, SIZE))
  assert.ok(all.every((b, i) => !i || b <= all[i - 1]) && all[0] > 1.2 && all[3] < 1 && all[3] >= 0.6, all.join())
  assert.ok(big(8, SMALL) < big(8, [792, 215]))
})

test('a whole fleet of all kinds finds room on the map, wherever they are on their way', () => {
  let seed = 5
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [size, n] of [[SIZE, 16], [SMALL, 16], [[552, 172], 16], [[300, 150], 8]]) for (const research of [{}, ALL]) for (let i = 0; i < 100; i++) {
    const all = spots(Array.from({ length: n }, (_, k) => { const loaded = k % 2 > 0; return [any() * 5, loaded, loaded ? 5 : 0, KINDS[Math.floor(any() * 4)]] }), size, { at: 5, research })
    apart(all.map((s) => s.box), `${size} ${i}:`)
  }
})

test('conveyor ships make way for each other without hopping about: most of the time each stays in its lane, where it really is', () => {
  let seed = 9, hops = 0, moved = 0, was = null
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647, kept = []
  const ships = Array.from({ length: 8 }, (_, i) => ({ x: any() * 5, dir: i % 2 ? 1 : -1, speed: [0.125, 0.5, 0.05, 0.04][i % 4], kind: KINDS[i % 4] }))
  for (let t = 0; t < 600; t++) { // (a minute, in tenths of a second. Those to the right are loaded)
    for (const s of ships) { s.x += (s.dir * s.speed) / 10; if (s.x > 4.95 || s.x < 0.05) { s.dir *= -1; s.x = Math.max(0.05, Math.min(4.95, s.x)) } }
    const all = spots(ships.map((s) => [s.x, s.dir > 0, s.dir > 0 ? 5 : 0, s.kind]), SIZE, { at: 5, kept }).map((s, i) => ({ lane: s.at[1], off: Math.abs(s.at[0] - planetAt(ships[i].x, SIZE)), dir: ships[i].dir }))
    apart(spots(ships.map((s) => [s.x, s.dir > 0, s.dir > 0 ? 5 : 0, s.kind]), SIZE, { at: 5, kept: [...kept] }).map((s) => s.box), t)
    if (was) all.forEach((s, i) => { if (s.dir === was[i].dir && s.lane !== was[i].lane) hops++ })
    moved += all.filter((s) => s.off > 12).length
    was = all
  }
  assert.ok(hops < 8 * 8, `${hops} times in a minute`)
  assert.ok(moved < 0.05 * 600 * 8, `${moved}`)
})

test('a conveyor ship keeps to its lane for as long as that is free', () => {
  const kept = [], ys = (...xs) => spots(xs.map((x) => [x, true, 4]), SIZE, { kept }).map((s) => s.at[1])
  const [a, b] = ys(2, 2.1)
  assert.notEqual(a, b)
  assert.deepEqual(ys(3.5, 2.2), [a, b]) // (the first has flown on)
  assert.deepEqual(ys(0.5, 3), [a, b])
  assert.deepEqual(ys(0.5, 3, 0.52), [a, b, b]) // (a new one takes the lane that is free there, and the others stay in theirs)
  assert.deepEqual(ys(2.9, 3, 0.52), [a, b, b])
  assert.deepEqual(ys(3.4, 3, 2.98).slice(0, 2), [a, b]) // (and the last to come makes way, not those before it)
})

// ---- what conveyor ships say ---------------------------------------------------------------------------------------------------

const { ship: HOLD, shipHop: HOP, shipFuel: FUEL, shipStop: STOP, shipWait: WAIT, shipSun: SUN } = RULES
const NEXT = `${FUEL} energy from planet to planet`, BURNS = `Burns ${(FUEL / HOP).toFixed(1)} energy a second`
// haulers that wait on the first planet, with you on the third. Each planet has a docking port, but nothing grows there
const trio = (ships = 1) => {
  const sim = createSim(), { S } = sim
  rich(sim)
  learn(sim, 'conveyor')
  sim.steer(false)
  for (let p = 0; p < 3; p++) {
    if (p) { assert.ok(sim.travel(p)); run(sim, RULES.trip + 1) } else for (let i = 0; i < ships; i++) sim.build('ship')
    sim.settle('port')
    S.planets[p].g.fill(-1)
    S.planets[p].energy = 400
  }
  S.tune.life = 0
  const list = () => sim.flights().map((f) => { const { doing, more, fuel } = task(sim, f); return [doing, more, fuel] })
  return { sim, S, P: S.planets[0], say: () => list()[0], list }
}

test('a conveyor ship says what it carries, when it arrives and what it burns, on the way and on each planet', () => {
  const { sim, S, P, say } = trio(), HOME = { from: 0, to: SHIP, what: 'any', mode: 'repeat' }
  assert.deepEqual(say(), ['Standing by on Meadow', 'Choose a trip for it', NEXT])
  sim.order(0, HOME)
  assert.deepEqual(say(), ['Waiting on Meadow', 'Meadow keeps what is left for its own bots and machines', NEXT])
  P.energy = 0
  assert.equal(say()[1], 'No cargo on Meadow yet')
  P.energy = 400
  P.grass.wild = 40
  assert.equal(say()[1], `40 of ${HOLD} room so far, not worth the fuel yet`)
  P.grass = { ...P.grass, wild: 0, sunwheat: HOLD / 2 }
  assert.deepEqual(say(), ['Waiting on Meadow', `${HOLD / 2} of ${HOLD} room so far. Leaves when full, or in ${WAIT} s`, NEXT])
  Object.assign(P.grass, { sunwheat: 0, fescue: HOLD / 4, rye: (HOLD * 3) / 4 })
  Object.assign(P.seeds, { rye: 5, fescue: 2 })
  P.drops.root = 1
  sim.step(0.1)
  const cargo = `${(HOLD * 3) / 4} Ryegrass, ${HOLD / 4} Fescue, 7 seeds, 1 Old root`
  assert.deepEqual(say(), ['Loading on Meadow', `${cargo}, for your ship`, NEXT])
  run(sim, STOP - 0.1 + HOP / 2)
  assert.deepEqual(say(), [`To your ship in ${HOP / 2 + STOP + HOP} s`, `${cargo}, from Meadow`, `${BURNS}, ${FUEL / 2} so far`])
  assert.deepEqual([aboutMap(sim, 'flight-0').name, aboutMap(sim, 'flight-0').more, aboutMap(sim, 'flight-0').to], ['Hauler 1', `To your ship in ${HOP / 2 + STOP + HOP} s. ${cargo}, from Meadow`, ['Conveyors', 'ship-0']])
  run(sim, HOP / 2 + STOP / 2)
  assert.deepEqual(say(), ['Refuelling on Stream', `${cargo}, from Meadow`, `Paid ${FUEL} energy for the way here`])
  run(sim, STOP / 2 + HOP + STOP / 2)
  assert.deepEqual(say(), ['Unloading at your ship', `${cargo}, from Meadow`, `Paid ${FUEL} energy for the way here`])
  run(sim, STOP)
  assert.deepEqual(say().slice(0, 2), [`To Meadow in ${Math.ceil(HOP - STOP / 2 + STOP + HOP)} s`, 'Empty, to load on Meadow'])
  S.ships[0].hold = { ...empty(), grass: { rye: 20, gone: 7 }, drops: { gone: 1 }, from: 0, to: SHIP } // from before something was taken out of data.js
  assert.equal(say()[1], '20 Ryegrass, from Meadow')
})

test('a conveyor ship that cannot go on says what it needs', () => {
  const { sim, S, P, say, list } = trio(3)
  P.grass.rye = 5 * HOLD
  sim.order(0, { from: 0, to: SHIP, what: 'rye', mode: 'repeat' })
  sim.order(1, { from: 0, to: SHIP, what: 'rye', mode: 'repeat' })
  sim.step(0.1)
  assert.deepEqual(list().map((l) => l[0]), ['Loading on Meadow', 'Waiting on Meadow', 'Standing by on Meadow'])
  assert.equal(list()[1][1], 'Waiting for a free port')
  S.planets[1].built.port = 0 // nowhere to refuel on the way
  run(sim, STOP + HOP + 0.5)
  const [doing, more, fuel] = say()
  assert.equal(doing, 'On Stream, on its way to your ship')
  assert.match(more, new RegExp(`^No docking port to refuel. Its own cells take ${Math.ceil(FUEL / SUN) - 1} s$|^No docking port to refuel. Its own cells take ${FUEL / SUN} s$`))
  assert.match(fuel, /^6[34] energy to pay for the way here$/)
  S.planets[1].built.port = 1
  S.planets[1].energy = 0
  assert.match(say()[1], /^No energy to refuel/)
  sim.travel(1) // your ship leaves while it is on the way to it
  S.ships[0].x = 1
  assert.equal(say()[1].startsWith('360 Ryegrass'), true)
  S.ships[0].owed = 0
  assert.deepEqual(say().slice(0, 2), ['Waiting at your ship', '360 Ryegrass. You have not landed yet'])
  // where a planet has no port at all
  sim.order(2, { from: 2, to: 0, what: 'any', mode: 'once' })
  S.planets[2].built.port = 0
  Object.assign(S.ships[2], { x: 2, up: false, berth: null, task: null, owed: 0 })
  assert.deepEqual(list()[2].slice(0, 2), ['Waiting on Marsh', 'It cannot load here without a docking port'])
  S.ships[2].hold = { ...empty(), energy: 500, from: 1, to: 2, what: 'any' }
  assert.deepEqual(list()[2].slice(0, 2), ['Waiting on Marsh', '500 energy. No docking port here'])
})

test('a conveyor ship that brings energy or seed to a planet says when that has enough', () => {
  const { sim, S, P, say } = trio()
  Object.assign(S.ships[0], { x: 2 })
  sim.order(0, { from: SHIP, to: 0, what: 'energy', mode: 'repeat' })
  assert.equal(say()[0], 'Waiting at your ship')
  P.energy = sim.capacity(0)
  assert.equal(say()[1], 'Meadow has all the energy it can store')
  P.crop = 'rye'; P.seeds.rye = 1e4; S.seeds.rye = 1e4
  sim.order(0, { what: 'seeds' })
  assert.equal(say()[1], 'Meadow has all the seed that its bots need')
  S.el.Fe = 100
  sim.order(0, { what: 'Fe' })
  assert.equal(say()[1], `Your ship keeps ${RULES.keep.el} Iron for itself`)
  S.el.Fe = 0
  assert.equal(say()[1], 'No Iron at your ship yet')
})

test('one that finds its own trips says why it stands by', () => {
  const sim = createSim(), { S } = sim, say = () => task(sim, sim.flights()[0])
  rich(sim)
  learn(sim, 'conveyor')
  sim.build('ship')
  assert.deepEqual([say().doing, say().more], ['Standing by on Meadow', 'No other planet has a docking port yet'])
  sim.settle('port')
  S.planets[0].energy = 400
  sim.travel(1)
  run(sim, RULES.trip + 1)
  assert.deepEqual([say().doing, say().more], ['Standing by on Meadow', 'Nothing is worth a flight now'])
})

test('what each kind of conveyor ship can do is told in five figures, and every upgrade changes them', () => {
  const { S } = createSim(), say = (kind) => figures(S, kind).map(([name, v]) => `${name} ${v}`).join(', ')
  assert.equal(say('ship'), 'Room 360, A planet in 8 s, Fuel 64, Range 1 planet, In port 3 s')
  assert.equal(say('blitz'), 'Room 120, A planet in 2 s, Fuel 192, Range 1 planet, In port 1 s')
  assert.equal(say('tanker'), 'Room 1800, A planet in 20 s, Fuel 160, Range 3 planets, In port 9 s')
  assert.equal(say('sailer'), 'Room 720, A planet in 24 s, Fuel None, Range No limit, In port 3 s')
  for (const kind of KINDS) for (const id of ['shiphold', 'shipspeed', 'shipfuel', 'shiptank', 'shipstop']) {
    if (kind === 'sailer' && (id === 'shipfuel' || id === 'shiptank')) continue // (it needs neither)
    for (let n = 1; n <= RESEARCH[id].max; n++) {
      const was = say(kind)
      S.research[id] = n
      if (id !== 'shiptank' || n + (kind === 'tanker' ? 2 : 0) < PLANETS.length - 1) assert.notEqual(say(kind), was, `${kind} ${id} ${n}`) // (further than all planets there are is no limit)
    }
    S.research[id] = 0
  }
})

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
