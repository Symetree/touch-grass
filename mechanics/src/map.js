// What is on its way, for the Navigation window: the planets in a row, as they are reached, the conveyor ships that fly along it from dock to dock, and your own
// ship with its route. (Those that are docked can be seen in the other two windows.) And the words for what each conveyor ship is doing, which the list in the
// Conveyors tab has too.
import { RULES as R, SPECIES, ELEMENTS, PLANETS, BUILD } from './data.js'
import { PALE, FAINT, GROUND, WARM, BEAM, list, line, rect, path, text, globe, craft, reach, load } from './draw.js'
import { num, clock, short, many } from './format.js'
import { SHIP, GOODS, amount, items, size, place, mine, landed, capacity, keeps, haul, way, hands, pump, serving, helpers, specs, trip, goal, aboard, cargo as left, laden, doing } from './routes.js'
import { goods } from './planet.js'
import { outline } from './ship.js'

// ---- the drawing: it fills its window, w wide and h high -------------------------------------------------------------------------
const planetX = (p, w) => (w * (p + 0.5)) / PLANETS.length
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
// a square for each docking port of a planet, or for each berth of your ship on its other side: solid while a ship is docked there, and half lit while it is
// kept for one that is on its way
const PORTS = [[15.5, -9.5], [22, -9.5], [15.5, -16], [22, -16], [15.5, 5.5], [22, 5.5]], BERTHS = [[-19.5, -9.5], [-19.5, 5.5]]
function docks(S, end, all) {
  const ships = S.ships.filter((s) => s.dock === end), taken = ships.filter((s) => !s.up).length
  return all.map(([x, y], i) => rect(x, y, 4, 4, line(1, 'currentColor', i < taken ? 'currentColor' : i < ships.length ? FAINT : GROUND))).join('')
}
export function route(sim, [w, h]) {
  const { S } = sim, x = (p) => Math.round(planetX(p, w)), mid = middle(w, h), small = Math.min(1, w / PLANETS.length / 54).toFixed(3) // (in a narrow window, so that the ports of the last planet are in it too)
  return [
    { group: 'route', key: 'row', svg: path(`M${x(0)} ${mid}H${x(PLANETS.length - 1)}`, line(2, FAINT)) },
    ...PLANETS.map((_, p) => ({
      group: 'planets', key: `planet${p}`, part: `planet-${p}`, at: [x(p), mid],
      svg: rect(-w / PLANETS.length / 2 + 2, -GLOBE, w / PLANETS.length - 4, 2 * GLOBE + nameRoom(w) - 2, { class: 'hit' }) + named(S, p, w)
        + `<g transform="scale(${small})">${globe(sim, p)}${docks(S, p, PORTS.slice(0, S.planets[p]?.built.port ?? 0))}${S.research.conveyor && landed(S, p) ? docks(S, SHIP, BERTHS) : ''}</g>`,
    })),
  ]
}
// how far a ship has risen from where it left, 0 to 1, or how far it still is above where it lands: it takes a few seconds for each
function risen(gone, left) {
  const t = Math.min(6, 0.3 * (gone + left)) || 1, u = Math.max(0, Math.min(1, gone / t, left / t))
  return u * u * (3 - 2 * u)
}
// how large conveyor ships are drawn, always: smaller than the planets. And how high a lane is for them
const BIG = 0.7, LANE = BEAM * BIG + 1
// every one that flies: to the right above the planets, and to the left below them. It rises out of the planet that it leaves and comes down into the one where it
// lands. Between them they fly side by side in lanes, so that none covers another. kept: the lane that each was in the last time, and how high
export function fleet(sim, [w, h], kept = []) {
  const { S } = sim, flights = sim.flights().filter((f) => f.up), mid = middle(w, h), lanes = Math.max(1, Math.floor((h - 2 * GLOBE - nameRoom(w)) / 2 / LANE))
  S.ships.forEach((s, i) => { if (!s.up) kept[i] = undefined })
  const all = flights.map((f) => {
    const [tail, nose] = reach(f.kind, S.research, true).map((v) => v * BIG), back = (f.dock === SHIP ? mine(S) : f.dock) < f.x, [l, r] = back ? [-nose, -tail] : [tail, nose] // (how far it reaches to each side)
    return { f, back, l, r, own: Math.max(1 - l, Math.min(w - 1 - r, planetX(f.x, w))), at: null, x: 0 } // (own: where it really is. All of it stays in the window)
  })
  const others = (s, at) => all.filter((o) => o.at === at && o.back === s.back), clear = (s, x, there) => there.every((o) => x + s.l >= o.x + o.r || x + s.r <= o.x + o.l)
  // those that have their lane to themselves stay in it
  for (const s of all) { const at = kept[s.f.i]?.at; if (at < lanes && clear(s, s.own, others(s, at))) Object.assign(s, { at, x: s.own }) }
  // the others go to the lane where they have to be moved the least to be clear, as good as always not at all, and of those to one with some room
  for (const s of all) if (s.at === null) {
    const ways = list(lanes, (at) => {
      const there = others(s, at), x = [s.own, ...there.flatMap((o) => [o.x + o.r - s.l + 1, o.x + o.l - s.r - 1])].filter((x) => x + s.l > 0 && x + s.r < w && clear(s, x, there)).sort((a, b) => Math.abs(a - s.own) - Math.abs(b - s.own))[0]
      return { at, x, off: Math.abs(x - s.own) - (at === kept[s.f.i]?.at ? 9 : 0), room: Math.min(30, ...there.map((o) => Math.max(o.x + o.l - x - s.r, x + s.l - o.x - o.r))) }
    }).filter(({ x }) => x !== undefined)
    const { at, x } = ways.sort((a, b) => a.off - b.off || b.room - a.room)[0] ?? { at: 0, x: s.own }
    Object.assign(s, { at, x })
  }
  return all.map(({ f, x, at, back }) => {
    const up = risen(f.gone, f.left), to = back ? GLOBE + nameRoom(w) + LANE * (at + 0.5) : -GLOBE - LANE * (at + 0.5), was = kept[f.i]?.y ?? to, own = planetX(f.x, w)
    const y = was + (to - was) * 0.35, [tail, nose] = reach(f.kind, S.research, true)
    kept[f.i] = { at, y } // (into another lane it glides)
    return {
      group: 'crafts', key: `ship${f.i}`, part: `flight-${f.i}`, at: [own + (x - own) * up, mid + y * up], big: BIG * (0.1 + 0.9 * up), full: load(S, S.ships[f.i]),
      svg: `<g transform="scale(${back ? -1 : 1} 1)">${rect(tail, -BEAM / 2, nose - tail, BEAM, { class: 'hit' })}${craft(f.kind, S.research, { up: true, i: f.i })}</g>`,
    }
  })
}
// your own ship while it travels, on an arc of its own over the planets: the line is solid behind it, as far as it has come, and dotted from there to the planet where
// it lands
export function voyage(sim, [w, h]) {
  const { S } = sim, { travel: t } = S
  if (!t) return []
  const mid = middle(w, h), a = [planetX(t.from, w), mid], b = [planetX(S.at, w), mid], bend = [(a[0] + b[0]) / 2, mid - 2 * Math.min(mid - 10, 26 + Math.abs(b[0] - a[0]) / 4)]
  const u = 1 - t.left / t.time, part = (p, q) => p.map((v, i) => +(v + (q[i] - v) * u).toFixed(2)), p = part(a, bend), q = part(bend, b), at = part(p, q) // (this splits the curve where the ship is)
  return [
    { group: 'route', key: 'done', svg: path(`M${a}Q${p} ${at}`, line(2.2, PALE)) },
    { group: 'route', key: 'ahead', svg: path(`M${at}Q${q} ${b}`, { ...line(2.2, PALE), 'stroke-dasharray': '0 5', 'stroke-linecap': 'round' }) },
    {
      group: 'own', key: 'own', part: 'own', at, big: 0.3 + 0.7 * risen(t.time - t.left, t.left), turn: (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI,
      svg: `<g transform="scale(0.06) translate(-364 -134)" color="${PALE}">${path('M96 90L-30 134L96 178Z', { fill: WARM, class: 'burn' })}${outline(S, line(16, GROUND, PALE))}</g>${rect(-20, -10, 40, 20, { class: 'hit' })}`,
    },
  ]
}

// ---- the words ---------------------------------------------------------------------------------------------------------------
const NAMES = { any: 'cargo', energy: 'energy', grass: 'grass', el: 'elements', fertilizer: 'fertilizer', seeds: 'seed' }
export const called = (what) => NAMES[what] ?? SPECIES[what]?.name ?? ELEMENTS[what].name
const name = (end) => (end === SHIP ? 'your ship' : PLANETS[end].name), at = (end) => (end === SHIP ? 'at your ship' : `on ${PLANETS[end].name}`)
const cargo = (hold) => goods(hold).join(', ') || 'Very little'
// why a ship that is being loaded has to wait for more
function waits(S, s) {
  const { from, to, what } = s.hold, { hold, fuel, wait } = specs(S, s.kind), P = S.planets[to], ask = s.auto ? 'any' : what, room = size(aboard(S, s))
  if (room >= 1) return `${num(room)} of ${num(hold)} room so far, ${laden(S, s).ok ? `leaves when full, or in ${clock(Math.max(1, wait + 4 * way(S) + 2 * hands(S, s.kind) - s.wait))}` : `not worth ${fuel ? 'the fuel' : 'a flight'} yet`}`
  const some = goods(left(S, s).load)
  if (some.length) return `Only ${some.join(', ')} there for it so far`
  if (!GOODS.some(([kind, key]) => (ask === 'any' || ask === kind || ask === key) && amount(place(S, from), kind, key) >= 1)) return `No ${called(ask)} ${at(from)} yet`
  if (P && ask === 'energy' && P.energy >= capacity(S, P) - 1) return `${name(to)} has all the energy it can store`
  if (P && ask === 'seeds' && P.seeds[P.crop ?? 'wild'] >= R.reserve.seeds) return `${name(to)} has all the seed that its bots need`
  if (from !== SHIP) return `${name(from)} keeps what is left for its own bots and machines`
  const keep = R.keep[ELEMENTS[ask] ? 'el' : ask]
  return keep ? `Your ship keeps ${num(keep)} ${ask === 'el' ? 'of each element' : called(ask)} for itself` : 'Nothing that your ship can spare'
}
// what ship f is doing, with what, and its fuel, as the list of them has it
export function task(sim, f) {
  const { S } = sim, s = S.ships[f.i], now = doing(S, s), next = trip(s), end = goal(s), here = at(s.dock), { fuel, tank } = specs(S, s.kind), some = s.hold && items(s.hold).length
  const on = (job) => helpers(S, s).some((b) => b.job.task === job), served = serving(S, s.dock) > 0, yours = s.dock === SHIP || landed(S, s.dock)
  const load = some ? `${cargo(s.hold)}, ${s.loading || now === 'load' ? `for ${name(s.hold.to)}` : `from ${name(s.hold.from)}`}` : s.loading ? `Nothing on board yet, for ${name(s.hold.to)}`
    : now === 'unload' ? 'The last of it is being taken off' : next ? `Empty, to load ${at(next.from)}` : now === 'fly' ? 'Empty, to make room for another ship' : 'Empty'
  const is = (doing, more = load) => ({ doing, more, fuel: fuel ? `${num(Math.max(0, s.fuel))} of ${num(tank)} energy in its tank` : 'Needs no fuel' })
  const alone = served ? '' : yours ? '. There is no utility bot for that, so it is up to you' : '. There is no utility bot for that' // (who is to do it)
  if (now === 'fly') return is(`To ${name(s.dock)}, there in ${clock(f.left)}`, end === null || end === s.dock ? load : `Stops there on its way to ${name(end)}. ${load}`)
  if (now === 'unload') return is(`${on('unload') ? 'Unloading' : 'Waiting to be unloaded'} ${here}`, load + alone)
  if (now === 'load') return is(`${on('load') ? 'Loading' : 'Waiting to be loaded'} ${here}`, load + alone)
  if (now === 'wait') return is(`Waiting ${here} for more to load`, waits(S, s))
  if (now === 'fuel') {
    const o = place(S, s.dock), dry = !(o.energy - keeps(S, s.dock, 'energy', undefined, true) + (yours ? S.energy : 0) > pump(S)), cells = `. Its own cells take ${clock((tank - Math.max(0, s.fuel)) / R.shipSun)} at most`
    return on('fuel') ? is(`Refuelling ${here}`) : is(`Waiting for fuel ${here}`, served && dry ? `There is no energy to spare${cells}` : served ? load : `There is no utility bot for that${yours ? ', so it is up to you' : cells}`)
  }
  if (now === 'dock') return is(`Waiting ${here} for a free ${end === SHIP ? 'berth' : 'port'}`, `None is free ${at(end)} now. ${load}`)
  if (now === 'lost') return is(`Cannot get to ${name(end)}`, `No docking port on the way is in reach, for it to refuel. ${load}`)
  return is(`Standing by ${here}`, !s.auto ? 'Choose a trip for it' : S.planets.some((P, p) => P?.built.port && p !== S.at) ? 'Nothing is worth a flight now' : 'No other planet has a docking port yet')
}
// what a kind of ship can do by now: its room, the time and the energy from planet to planet, how far it goes before it has to refuel, and how long it
// takes to load it with as many bots as can work on it at a time
export function figures(S, kind) {
  const { hold, hop, fuel, far, crew, sun } = specs(S, kind)
  return [['Room', num(hold)], ['A planet in', short(hop)], ['Fuel', fuel ? num(fuel) : sun ? `None, gains ${num(sun)}` : 'None'], ['Range', far < PLANETS.length - 1 ? many(far, 'planet') : 'No limit'], ['Loaded in', short(((hold / haul(S)) * (2 * way(S) + hands(S, kind))) / crew)]]
}
// what is said about a planet on the map ('planet-<planet>'), a ship ('flight-<ship>'), your own ('own') or the whole window, and what a click on it opens: a tab
// and row, or a planet in the Utilities window
export function about(sim, id) {
  const { S } = sim, [kind, n] = id.split('-'), landing = () => `You land here in ${clock(S.travel.left)}`
  if (kind === 'flight') {
    const f = sim.flights()[n], { doing, more } = task(sim, f)
    return { name: `${BUILD[f.kind].name} ${+n + 1}`, more: `${doing}. ${more}`, to: ['Conveyors', `ship-${n}`] }
  }
  if (kind === 'own') return { name: 'Your ship', more: S.travel ? `Lands on ${PLANETS[S.at].name} in ${clock(S.travel.left)}` : `On ${PLANETS[S.at].name}`, to: ['Planets'] }
  if (kind === 'planet') {
    const P = S.planets[n], ports = P?.built.port, soon = S.travel && S.at === +n ? landing() : ''
    const say = !P ? soon || 'Not reached yet' : `${soon ? `${soon}. ` : ''}${num(P.energy)} of ${num(sim.capacity(+n))} energy. ${ports ? `${S.ships.filter((s) => s.dock === +n && !s.up).length} of ${many(ports, 'docking port')} taken` : 'No docking port, so conveyor ships cannot serve it'}`
    return { name: PLANETS[n].name, more: say, planet: +n }
  }
  const all = S.ships.length, up = S.ships.filter((s) => s.up).length, under = `${up ? many(up, 'conveyor ship') : 'No conveyor ship'} under way`
  if (S.travel) return { name: 'Navigation', more: `You land on ${PLANETS[S.at].name} in ${clock(S.travel.left)}${up ? `. ${under}` : ''}` }
  return { name: 'Navigation', more: `You are on ${PLANETS[S.at].name}${all ? `. ${under}, ${all - up || 'none'} docked` : ''}` }
}
