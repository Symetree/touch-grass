// The conveyor ships on their way, for their window: the planets in a row, as they are reached, and the ships flying along it. And the words for
// what each ship is doing, which the list in the Conveyors tab has too.
import { RULES as R, SPECIES, ELEMENTS, DROPS, PLANETS, BUILD, RESEARCH } from './data.js'
import { FAINT, GROUND, BEAM, list, each, line, rect, path, text, globe, craft, reach } from './draw.js'
import { num, small, clock, total, many } from './format.js'
import { SHIP, GOODS, amount, size, place, landed, capacity, berths, usable, specs, ready } from './routes.js'
import { trip } from './fleet.js'
import { things } from './planet.js'

// ---- the drawing: it fills its window, w wide and h high -------------------------------------------------------------------------
const planetX = (p, w) => Math.round((w * (p + 0.5)) / PLANETS.length)
const GLOBE = 16 // the room for a planet above and below the line
// names have a line for each word, as big as they can be beside each other. Where that is too small to read, only the planet you are on has one
const type = (w) => Math.min(12.5, w / PLANETS.length / 4.9), roomy = (w) => type(w) >= 9.5
export const nameRoom = (w) => (roomy(w) ? 28 : 16)
const middle = (w, h) => Math.round((h - nameRoom(w)) / 2) // where the planets stand
function named(S, p, w) {
  const { name } = PLANETS[p], of = { class: S.planets[p] ? 'name' : 'name far' }
  if (roomy(w)) return name.split(' ').map((word, i) => text(0, GLOBE + 12 + 12 * i, word, { ...of, style: `font-size: ${type(w).toFixed(1)}px` })).join('')
  const half = 3.8 * name.length, x = planetX(p, w) // (all of it stays in the window)
  return p === S.at ? text(Math.max(half - x, Math.min(w - half - x, 0)), GLOBE + 12, name, { ...of, style: 'font-size: 11.5px' }) : ''
}
export function route(sim, [w, h]) {
  const { S } = sim, last = S.planets.findLastIndex(Boolean), x = (p) => planetX(p, w), mid = middle(w, h), small = Math.min(1, w / PLANETS.length / 54).toFixed(3) // (in a narrow window, so that the ports of the last planet are in it too)
  return [
    { group: 'route', key: 'far', svg: path(`M${x(last)} ${mid}H${x(PLANETS.length - 1)}`, { ...line(2, FAINT), 'stroke-dasharray': '4 4' }) },
    { group: 'route', key: 'way', svg: path(`M${x(0)} ${mid}H${x(last)}`, line(3)) },
    // each planet has a square for each docking port, solid while that is taken
    ...PLANETS.map((_, p) => {
      const ports = S.planets[p]?.built.port ?? 0, taken = S.ships.filter((s) => s.berth === 'port' && s.x === p).length
      return {
        group: 'planets', key: `planet${p}`, part: `planet-${p}`, at: [x(p), mid],
        svg: rect(-w / PLANETS.length / 2 + 2, -GLOBE, w / PLANETS.length - 4, 2 * GLOBE + nameRoom(w) - 2, { class: 'hit' }) + named(S, p, w)
          + `<g transform="scale(${small})">${globe(sim, p)}${each(ports, (i) => rect(15.5 + 6.5 * (i % 2), -9.5 - 6.5 * Math.floor(i / 2), 4, 4, line(1, 'currentColor', i < taken ? 'currentColor' : GROUND)))}</g>`,
      }
    }),
  ]
}
// how big the ships are drawn, how high a lane is then, and how many there is height for on each side of the planets: as big as they can be with
// room to spare, even with all of them on one side (and with few lanes it takes more, as there are fewer ways to make room). long: how long they
// are, one behind the other
function lanesFor(w, h, long) {
  const all = [1.5, 1.25, 1, 0.8, 0.6].map((big) => ({ big, lane: BEAM * big + 1, lanes: Math.max(1, Math.floor((h - 2 * GLOBE - nameRoom(w)) / 2 / (BEAM * big + 1))) }))
  return all.find(({ big, lanes }) => long * big < 0.4 * w * (lanes - 0.5)) ?? all.at(-1)
}
// every ship, with a load above the planets and without one below. They fly side by side in lanes, so that none covers another. kept: the lane
// that each was in the last time
export function fleet(sim, [w, h], kept = []) {
  const { S } = sim, flights = sim.flights(), mid = middle(w, h), length = (f, up) => reach(f.kind, S.research, up)
  const { big, lane, lanes } = lanesFor(w, h, flights.reduce((n, f) => { const [tail, nose] = length(f, true); return n + nose - tail + 2 }, 0))
  const all = flights.map((f) => {
    const [tail, nose] = length(f, f.up).map((v) => v * big), back = f.to !== null && f.to < f.x, [l, r] = back ? [-nose, -tail] : [tail, nose] // (how far it reaches to each side)
    return { f, back, l, r, own: Math.max(1 - l, Math.min(w - 1 - r, (w * (f.x + 0.5)) / PLANETS.length)), at: null, x: 0 } // (own: where it really is. All of it stays in the window)
  })
  const others = (s, at) => all.filter((o) => o.at === at && !o.f.hold === !s.f.hold), clear = (s, x, there) => there.every((o) => x + s.l >= o.x + o.r || x + s.r <= o.x + o.l)
  // those that have their lane to themselves stay in it
  for (const s of all) { const at = kept[s.f.i]; if (at < lanes && clear(s, s.own, others(s, at))) Object.assign(s, { at, x: s.own }) }
  // the others go to the lane where they have to be moved the least to be clear, as good as always not at all, and of those to one with some room
  for (const s of all) if (s.at === null) {
    const ways = list(lanes, (at) => {
      const there = others(s, at), x = [s.own, ...there.flatMap((o) => [o.x + o.r - s.l + 1, o.x + o.l - s.r - 1])].filter((x) => x + s.l > 0 && x + s.r < w && clear(s, x, there)).sort((a, b) => Math.abs(a - s.own) - Math.abs(b - s.own))[0]
      return { at, x, off: Math.abs(x - s.own) - (at === kept[s.f.i] ? 9 : 0), room: Math.min(30, ...there.map((o) => Math.max(o.x + o.l - x - s.r, x + s.l - o.x - o.r))) }
    }).filter(({ x }) => x !== undefined)
    const { at, x } = ways.sort((a, b) => a.off - b.off || b.room - a.room)[0] ?? { at: 0, x: s.own }
    Object.assign(s, { at, x })
  }
  return all.map(({ f, x, at, l, r, back }) => {
    kept[f.i] = at
    return {
      group: 'crafts', key: `ship${f.i}`, part: `flight-${f.i}`, at: [+x.toFixed(1), mid + (f.hold ? -GLOBE - lane * (at + 0.5) : GLOBE + nameRoom(w) + lane * (at + 0.5))], back,
      svg: rect(l, -lane / 2, r - l, lane, { class: 'hit' }) + `<g transform="scale(${back ? -big : big} ${big})">${craft(f.kind, S.research, { load: f.hold ? size(f.hold) / specs(S, f.kind).hold : 0, up: f.up, i: f.i })}</g>`,
    }
  })
}

// ---- the words ---------------------------------------------------------------------------------------------------------------
const NAMES = { any: 'cargo', energy: 'energy', grass: 'grass', el: 'elements', fertilizer: 'fertilizer', seeds: 'seed' }
export const called = (what) => NAMES[what] ?? SPECIES[what]?.name ?? ELEMENTS[what].name
const name = (end) => (end === SHIP ? 'your ship' : PLANETS[end].name), at = (end) => (end === SHIP ? 'at your ship' : `on ${PLANETS[end].name}`)
// what a ship carries
export function cargo({ energy, fertilizer, grass, el, seeds, drops }) {
  const n = total(seeds)
  return [energy >= 1 ? `${num(energy)} energy` : '', ...things(grass, SPECIES), ...things(el, ELEMENTS), fertilizer >= 1 ? `${num(fertilizer)} fertilizer` : '', n >= 1 ? many(Math.floor(n), 'seed') : '', ...things(drops, DROPS)].filter(Boolean).join(', ') || 'Very little'
}
// why one that has come to load does not. can: what it could take along now
function idle(S, f, { from, to, what }, can) {
  const { hold, fuel } = specs(S, f.kind), P = S.planets[to], ask = f.auto ? 'any' : what
  if (can.room >= 1) return `${num(can.room)} of ${num(hold)} room so far, not worth ${fuel ? 'the fuel' : 'a flight'} yet`
  if (!GOODS.some(([kind, key]) => (ask === 'any' || ask === kind || ask === key) && amount(place(S, from), kind, key) >= 1)) return `No ${called(ask)} ${at(from)} yet`
  if (P && ask === 'energy' && P.energy >= capacity(S, P) - 1) return `${name(to)} has all the energy it can store`
  if (P && ask === 'seeds' && P.seeds[P.crop ?? 'wild'] >= R.reserve.seeds) return `${name(to)} has all the seed that its bots need`
  if (from !== SHIP) return `${name(from)} keeps what is left for its own bots and machines`
  const keep = R.keep[ELEMENTS[ask] ? 'el' : ask]
  return keep ? `Your ship keeps ${num(keep)} ${ask === 'el' ? 'of each element' : called(ask)} for itself` : 'Nothing that your ship can spare'
}
// what ship f is doing, with what, and its fuel, as the list of them has it
export function task(sim, f) {
  const { S } = sim, { hop, fuel, hold, wait } = specs(S, f.kind), now = trip(f), owed = Math.ceil(f.owed - 1e-6)
  const cost = !fuel ? 'Needs no fuel' : f.up ? `Burns ${(fuel / hop).toFixed(1)} energy a second, ${num(f.owed)} so far` : owed > 0 ? `${num(owed)} energy to pay for the way here` : f.berth && f.paid >= 1 ? `Paid ${num(f.paid)} energy for the way here` : `${num(fuel)} energy from planet to planet`
  const load = f.hold ? `${cargo(f.hold)}, from ${name(f.hold.from)}` : now ? `Empty, to load ${at(now.from)}` : 'Empty', is = (doing, more = load) => ({ doing, more, fuel: cost })
  const here = PLANETS[Math.round(f.x)].name, dock = f.berth === 'ship' ? 'at your ship' : `on ${here}`
  if (f.up) return is(f.end === null ? `Landing on ${PLANETS[f.to ?? Math.round(f.x)].name}` : `To ${name(f.end)} in ${clock(f.left)}`)
  if (f.task === 'load') return is(`Loading ${dock}`, `${cargo(f.hold)}, for ${name(f.hold.to)}`)
  if (f.task === 'unload') return is(`Unloading ${dock}`)
  if (f.task === 'fuel') return is(`Refuelling ${dock}`)
  const port = () => (berths(S, f.x) ? 'Waiting for a free port' : 'No docking port here')
  if (f.end === null) return is(`Standing by on ${here}`, f.auto ? (S.planets.some((P, p) => P?.built.port && p !== S.at) ? 'Nothing is worth a flight now' : 'No other planet has a docking port yet') : 'Choose a trip for it')
  if (f.x !== f.to) return is(`On ${here}, on its way to ${name(f.end)}`, !owed ? undefined : !berths(S, f.x) || S.planets[f.x].energy < 1 ? `${berths(S, f.x) ? 'No energy' : 'No docking port'} to refuel. Its own cells take ${clock(f.owed / R.shipSun)}` : port()) // (it goes on by itself in the end)
  if (f.hold) return is(`Waiting ${at(f.end)}`, `${cargo(f.hold)}. ${f.end !== SHIP ? port() : S.travel ? 'You have not landed yet' : 'Two ships are docked already'}`)
  if (!usable(S, f.end)) return is(`Waiting ${at(f.end)}`, 'It cannot load here without a docking port')
  const can = ready(S, f, now)
  if (can.full || (can.ok && f.wait >= wait - 1e-6)) return is(`Waiting ${at(f.end)}`, f.end === SHIP && landed(S, S.at) ? 'Two ships are docked already' : port())
  return can.ok ? is(`Waiting ${at(f.end)}`, `${num(can.room)} of ${num(hold)} room so far. Leaves when full, or in ${clock(wait - f.wait)}`) : is(`Waiting ${at(f.end)}`, idle(S, f, now, can))
}
// what a kind of ship can do by now: its room, the time and the energy from planet to planet, how far it goes before it has to refuel, and the
// time that it takes up a port
export function figures(S, kind) {
  const { hold, hop, fuel, tank, stop } = specs(S, kind)
  return [['Room', num(hold)], ['A planet in', `${small(hop)} s`], ['Fuel', fuel ? num(fuel) : 'None'], ['Range', tank < PLANETS.length - 1 ? many(tank, 'planet') : 'No limit'], ['In port', `${small(stop)} s`]]
}
// what is said about a planet on the map ('planet-<planet>'), a ship ('flight-<ship>') or the whole window (none: there is nothing in it yet),
// and what a click on it opens: a tab and row, or a planet in the Utilities window
export function about(sim, id) {
  const { S } = sim, [kind, n] = id.split('-')
  if (kind === 'flight') {
    const f = sim.flights()[n], { doing, more } = task(sim, f)
    return { name: `${BUILD[f.kind].name} ${+n + 1}`, more: `${doing}. ${more}`, to: ['Conveyors', `ship-${n}`] }
  }
  if (kind === 'planet') {
    const P = S.planets[n], ports = P?.built.port
    return { name: PLANETS[n].name, more: !P ? 'Not reached yet' : `${num(P.energy)} of ${num(sim.capacity(+n))} energy. ${ports ? many(ports, 'docking port') : 'No docking port, so conveyor ships cannot serve it'}`, planet: +n }
  }
  const all = S.ships.length, load = S.ships.reduce((n, s) => n + (s.hold ? size(s.hold) : 0), 0)
  if (all) return { name: `Conveyor ships, ${all}`, more: load >= 1 ? `${num(load)} on board` : '' }
  return { name: 'Conveyor ships', none: true, more: S.research.conveyor ? 'None built yet' : S.research.ports ? 'Research them first' : `Research ${RESEARCH.ports.name.toLowerCase()} first` }
}
