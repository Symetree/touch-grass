// The ship, seen from above, while its tab is open: a flat drawing in the page's one ink, with a piece for everything built
// and every upgrade. Under it, side by side, the bots in their pods on their own planets, and the conveyor ships on their way.
//
// There is no page in here, that is shipview.js: this turns a run into pieces of SVG, and into words. A piece is
// { group, key, svg }: the group it is drawn in, a name of its own there, and how it looks.
import { RULES as R, SPECIES, PLANETS, DROPS, RESEARCH, BUILD } from './data.js'
import { GROUND } from './glyphs.js'
import { num, small, rate, clock } from './format.js'
import { specs, enough } from './routes.js'

export const VIEW = [720, 260] // the size of the ship's drawing
const PALE = '#fff1e8', FAINT = '#6b4433', MUTED = '#b8714f'

const list = (n, f) => Array.from({ length: n }, (_, i) => f(i))
const at = (o) => Object.entries(o).map(([k, v]) => ` ${k}="${v}"`).join('')
const INK = { fill: 'currentColor' }, SOFT = { fill: PALE }
const line = (width = 4, stroke = 'currentColor', fill = 'none') => ({ fill, stroke, 'stroke-width': width })
const SHELL = line(4, 'currentColor', GROUND)
const rect = (x, y, width, height, o = INK) => `<rect${at({ x: +x.toFixed(2), y: +y.toFixed(2), width, height, ...o })}/>`
const path = (d, o = INK) => `<path${at({ d, ...o })}/>`
const dot = (cx, cy, r, o = INK) => `<circle${at({ cx, cy, r, ...o })}/>`
const text = (x, y, t, fill) => `<text${at({ x, y, fill })}>${t}</text>`

// ---- the drawings --------------------------------------------------------------------------------------------------------
const Y = VIEW[1] / 2, ROW = 10 // the ship's middle line, and how many panels stand side by side on a wing
export function drawing({ S }) {
  const { research: r, built: b } = S, out = [], put = (group, key, svg) => out.push({ group, key, svg })
  const both = (f) => [-1, 1].forEach(f) // (the ship is the same on both sides)
  if (r.conveyor) both((side) => berth(S, side, (key, svg) => put('dock', key + side, svg)))
  // the panels go on the two wings in turn; a wing is as long as the rows on it. Moonlight panels: a pale rail under each row
  if (r.solar) both((side) => {
    const n = side < 0 ? Math.ceil(b.panel / 2) : Math.floor(b.panel / 2), rows = Math.max(1, Math.ceil(n / ROW)), out = 12 + rows * 16, slant = out * 0.26
    put('wings', `wing${side}`, path(`M254 ${Y + side * 30}L${(254 + slant).toFixed(1)} ${Y + side * (30 + out)}H${(506 - slant).toFixed(1)}L506 ${Y + side * 30}Z`, SHELL))
    if (r.moonlight) list(rows, (i) => put('rails', `rail${side}${i}`, rect(288, Y + side * (36.5 + i * 16) - 1, 182.4, 2, SOFT)))
  })
  list(b.panel, (i) => {
    const side = i % 2 ? 1 : -1, n = Math.floor(i / 2), near = Y + side * (39 + Math.floor(n / ROW) * 16)
    put('tiles', `tile${i}`, rect(288 + (n % ROW) * 18.6, side < 0 ? near - 11 : near, 15, 11))
  })
  put('hull', 'hull', path(`M136 ${Y - 32}H596a32 32 0 0 1 0 64H136Z`, SHELL))
  put('cockpit', 'window', dot(596, Y, 12, line()))
  // the furnace feeds the engine
  if (S.travel) put('flame', 'flame', path(`M90 ${Y - 28}L40 ${Y}L90 ${Y + 28}Z`, { fill: '#ffb08a' }) + path(`M90 ${Y - 15}L62 ${Y}L90 ${Y + 15}Z`, SOFT))
  put('engine', 'engine', path(`M136 ${Y - 22}L92 ${Y - 38}V${Y + 38}L136 ${Y + 22}Z`))
  if (r.biofuel) put('engine', 'leaf', leaf(112, Y, 11, { fill: GROUND }))
  put('engine', 'chamber', rect(149, Y - 14, 28, 28, line(3)))
  if (S.furnace.length) put('fire', 'fire', path(`M163 ${Y - 9}L171.5 ${Y + 8}H154.5Z`))
  list(r.furnace, (i) => put('engine', `fin${i}`, rect(186 + i * 9, Y - 18, 5, 36)))
  if (b.composter) {
    // a ring with a notch, by which it is seen to turn, halfway between the first two blades
    const rim = (deg) => `${(288 + 13 * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(Y - 13 * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`, notch = 180 / (r.compostspeed || 4)
    put('blades', 'ring', path(`M${rim(notch + 21)}A13 13 0 1 1 ${rim(notch - 21)}`, SHELL))
    list(r.compostspeed, (i) => put('blades', `blade${i}`, `<rect x="285.5" y="${Y - 24}" width="5" height="6" fill="currentColor" transform="rotate(${(i * 360) / r.compostspeed} 288 ${Y})"/>`))
    list(r.compostlast, (i) => put('drum', `last${i}`, rect(317 + i * 8, Y - 17, 5, 5, SOFT)))
    list(r.compostyield, (i) => put('drum', `fine${i}`, list(3, (d) => dot(319.5 + d * 8, Y + 12 + i * 7, 2)).join('')))
  }
  // the bots are steered from here, one mark for each kind, as on the field
  if (r.bots) {
    const end = r.sowers ? 393 : 378
    put('control', 'panel', rect(354, Y - 15, end - 354, 30, line(3)))
    put('control', 'mowing', rect(363, Y - 9, 6, 18, SOFT))
    if (r.sowers) put('control', 'sowing', rect(378, Y - 8, 5, 16, line(2, PALE)))
    if (r.botfeed) put('control', 'pipe', rect(301, Y - 2, 53, 4))
    list(r.botspeed, (i) => put('control', `fast${i}`, path(`M${end + 12 + i * 9} ${Y - 5}l5 5l-5 5`, line(3))))
  }
  if (b.extractor) {
    put('funnel', 'funnel', path(`M487 ${Y - 17}H521L504 ${Y + 4}Z`))
    list(3, (i) => put('drips', `drip${i}`, dot(495 + i * 9, Y + 13, 2.5)))
  }
  return out
}
// a berth beside the hull, for one of the conveyor ships that are here: dashed while there is none. All that they can do by now shows on
// it: how long the hold is, bars for the engine and rings on its nozzle, tanks on the far side, loading arms, and a leaf for the burners
function berth(S, side, put) {
  const { research: r } = S, c = Y + side * 60, ship = S.travel ? null : S.ships.filter((s) => !s.up && s.x === S.at)[side < 0 ? 0 : 1]
  const long = 20 + 5 * r.shiphold, bars = 5 * r.shipspeed, rings = 3.5 * r.shipfuel, x = 567 - (long + bars - rings - 1) / 2 + bars // (x: where the hold begins. All of it stays in the middle of the dock)
  const show = (key, svg) => put(key, ship ? svg : `<g opacity="0.6">${svg}</g>`), load = ship?.hold ? Math.min(1, total(ship.hold.grass) / specs(S).hold) : 0
  put('clamp', path(`M550 ${Y + side * 30}v${side * 16}h7M584 ${Y + side * 30}v${side * 16}h-7`, line()))
  list(r.shipstop, (i) => put(`arm${i}`, rect(565.5 + (i - (r.shipstop - 1) / 2) * 7, side < 0 ? c + 13 : c - 25, 3, 12, SOFT)))
  show('hold', path(`M${x} ${c - 9}h${long}a9 9 0 0 1 0 18h${-long}z`, { ...line(ship ? 3 : 2, 'currentColor', load > 0.97 ? 'currentColor' : GROUND), ...(ship ? {} : { 'stroke-dasharray': '4 3' }) }) + (load && load <= 0.97 ? rect(x, c - 9, +((long + 5) * load).toFixed(1), 18) : ''))
  list(r.shipspeed, (i) => show(`bar${i}`, rect(x - 7 - i * 5, c - 10, 3, 20)))
  const end = x - (bars ? 4 : 3) - bars // (of the engine, where the nozzle is)
  show('nozzle', path(`M${end} ${c - 5}l-8 -3v16l8 -3z`))
  list(r.shipfuel, (i) => show(`ring${i}`, rect(end - 11 - i * 3.5, c - 9 - i, 2, 18 + 2 * i, SOFT)))
  list(r.shiptank, (i) => show(`tank${i}`, dot(567 + (i - (r.shiptank - 1) / 2) * 11, c + side * 17, 4)))
  if (r.shipburn) show('leaf', leaf(x + 10, c, 5, SOFT))
}
const leaf = (x, y, s, o) => path(`M${x - s} ${y + s}C${x - s} ${y - s * 0.6} ${x - s * 0.2} ${y - s} ${x + s} ${y - s}C${x + s} ${y + s * 0.2} ${x + s * 0.6} ${y + s} ${x - s} ${y + s}Z`, o)
// how bright the panels are, from what the sun gives them
export const glow = (sim) => 0.3 + 0.7 * Math.min(1, sim.sunlight())

// The two small ones fill their windows, w wide and h high, and keep the size of what is in them. The planets are at the same places in both
const planetX = (p, w) => Math.round((w * (p + 0.5)) / PLANETS.length)
const badge = ({ S }, p, x, y) => {
  const reached = !!S.planets[p], here = S.at === p
  return `<g${here ? ' data-here=""' : ''}>${dot(x, y, 10.5, here ? INK : line(3, reached ? 'currentColor' : FAINT, GROUND))}${text(x, y + 4, p + 1, here ? GROUND : reached ? 'currentColor' : MUTED)}</g>`
}
// the bots' window: a rack of pods on each planet, one pod for each bot. Solid marks mow and open ones sow, as on the field
const POD = [11, 19]
export function racks(sim, [w, h]) {
  const slot = w / PLANETS.length, side = Math.max(1, Math.min(5, Math.floor((slot - 6) / POD[0]))) // pods in a row
  const ground = h - 33, room = side * Math.max(1, Math.floor(ground / POD[1]))
  return PLANETS.flatMap((_, p) => {
    const P = sim.S.planets[p], x = planetX(p, w), left = x - Math.ceil((side * POD[0]) / 2), out = [], put = (key, svg) => out.push({ group: `rack${p}`, key, svg })
    put('hit', `<rect class="hit"${at({ x: Math.round(p * slot), y: 0, width: Math.floor(slot), height: h })}/>`)
    put('planet', badge(sim, p, x, h - 13))
    if (!P) return out
    put('ground', rect(left, ground, side * POD[0] + 1, 4))
    const spot = (n) => [left + (n % side) * POD[0], ground - (Math.floor(n / side) + 1) * POD[1]]
    const bots = ['mower', 'sower'].flatMap((kind) => P.bots[kind].map((_, i) => [kind, i])), shown = bots.length > room ? bots.slice(0, Math.max(0, room - 2)) : bots
    shown.forEach(([kind, i], n) => {
      const [x, y] = spot(n)
      put(`${kind}${i}`, rect(x + 0.5, y + 0.5, ...POD, line(1)) + (kind === 'mower' ? rect(x + 4, y + 3, 4, 11, SOFT) : rect(x + 4.5, y + 3.5, 3, 10, line(1, PALE))) + `<rect class="charge"${at({ x: x + 4, y: y + 15, width: 4, height: 2, ...INK })} style="--i: ${n}"/>`)
    })
    if (shown.length < bots.length) { const [x, y] = spot(shown.length); put('more', text(x + POD[0] + 1, y + 14, `+${bots.length - shown.length}`, 'currentColor')) }
    return out
  })
}
// the conveyor ships' window: the planets in a row, as they are reached
export function route(sim, [w, h]) {
  const last = sim.S.planets.findLastIndex(Boolean), x = (p) => planetX(p, w), y = Math.floor(h / 2)
  return [
    { group: 'route', key: 'far', svg: path(`M${x(last)} ${y}H${x(PLANETS.length - 1)}`, line(2, FAINT)) },
    { group: 'route', key: 'way', svg: path(`M${x(0)} ${y}H${x(last)}`, line(3)) },
    ...PLANETS.map((_, p) => ({ group: 'route', key: `planet${p}`, svg: badge(sim, p, x(p), y) })),
  ]
}
// one conveyor ship, flying to the right: solid as far as it is loaded, and with a flame behind it for as long as it is in the air. Bigger
// holds make it longer, and faster engines its flame
const craft = ({ i, hold, up }, { research: r }, room) => {
  const long = 13 + r.shiphold, x = -10 - r.shiphold / 2, body = `M${x} -4.5h${long}a4.5 4.5 0 0 1 0 9h${-long}z`, tail = `M${x - 2} -2.7l-4 -1.8v9l4 -1.8z`
  const load = hold ? total(hold.grass) / room : 0, flame = (tip, half) => `M${x - 7} ${-half}L${x - tip} 0L${x - 7} ${half}Z`
  return path(body + tail, { ...line(3.5, GROUND), 'stroke-linejoin': 'round' }) // (keeps those that fly side by side apart)
    + (up ? `<g class="burn" style="--i: ${i}">${path(flame(18 + r.shipspeed, 4.5), { fill: '#ffb08a' }) + path(flame(12 + r.shipspeed / 2, 2.2), SOFT)}</g>` : '')
    + path(body, line(1.75, 'currentColor', GROUND)) + (load > 0.97 ? path(body) : load ? rect(x, -4.5, +((long + 1) * load).toFixed(1), 9) : '') + path(tail)
}
// all of them, and where each is drawn: with a load above the row of planets, without one below it. Those that would cover each
// other fly side by side, in the lanes there is height for, and then one behind the other. kept: the lane that each was in the last
// time, where it stays for as long as that is free
export function fleet(sim, [w, h], kept = []) {
  const { shiphold: n, shipspeed } = sim.S.research, { hold: room } = specs(sim.S), LONG = 36 + n + shipspeed
  const y = Math.floor(h / 2), lanes = Math.max(1, Math.floor((y - 14) / 11)), all = []
  for (const f of sim.flights()) {
    const mid = (w * (f.x + 0.5)) / PLANETS.length, back = f.to < f.x, away = f.up ? (back ? 1 : -1) : mid < w / 2 ? 1 : -1
    const ends = [(f.up ? 29 + shipspeed : 17) + n / 2, 10 + n / 2], [min, max] = back ? [ends[1], w - ends[0]] : [ends[0], w - ends[1]] // (all of it stays in the window)
    const spot = (n) => {
      const lane = ((kept[f.i] ?? 0) + n) % lanes
      return { lane, x: Math.max(min, Math.min(max, mid + away * LONG * Math.floor(n / lanes))), y: y + (f.hold ? -1 : 1) * (20 + 11 * lane) }
    }
    let { lane, ...at } = spot(0)
    for (let n = 1; n <= 2 * all.length && all.some((o) => o.y === at.y && Math.abs(o.x - at.x) < LONG - 0.5); n++) ({ lane, ...at } = spot(n))
    kept[f.i] = lane
    all.push({ id: `flight-${f.i}`, ...at, back, svg: craft(f, sim.S, room) })
  }
  return all
}

// ---- the words, and where a click on each part leads -------------------------------------------------------------------------
const total = (o) => Object.values(o).reduce((a, b) => a + b, 0)
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`
export const dark = ({ S }) => S.energy < 0.05 // (too little for bots and the extractor)
const levels = (S, ...ids) => `${ids.reduce((n, id) => n + S.research[id], 0)} of ${ids.reduce((n, id) => n + RESEARCH[id].max, 0)} upgrades`
const next = (S, then, ...ids) => { const id = ids.find((id) => S.research[id] < RESEARCH[id].max); return id ? ['Research', id] : then }
const queue = ({ S }, machine, doing) => (S[machine].length ? `${doing} ${SPECIES[S[machine][0].key].name}` : 'Nothing queued')
const SHIPS = Object.keys(RESEARCH).filter((id) => RESEARCH[id].group === 'Conveyor ships')
const PARTS = {
  dock: {
    there: (S) => S.research.conveyor, name: ({ S }) => `Conveyor ship dock, ${levels(S, ...SHIPS)}`, more: ({ S }) => (S.built.ship ? `${S.built.ship} built` : 'None built yet'),
    to: ({ S }) => (S.built.ship ? next(S, ['Ship', 'ship'], ...SHIPS) : ['Ship', 'ship']),
  },
  panels: {
    there: (S) => S.research.solar, name: ({ S }) => `Solar panels, ${S.built.panel} of ${BUILD.panel.max}`,
    more: ({ S }) => (S.built.panel ? `${rate(S.rates['Solar panels'] ?? 0)} energy a second` : 'None built yet'),
    to: ({ S, full }) => (full('panel') ? next(S, ['Ship', 'panel'], 'moonlight') : ['Ship', 'panel']),
  },
  cockpit: { there: () => true, name: () => 'Cockpit', more: ({ S }) => (S.travel ? `Landing on ${PLANETS[S.at].name} in ${clock(S.travel.left)}` : `On ${PLANETS[S.at].name}`), to: () => ['Planets'] },
  furnace: {
    there: () => true, name: ({ S }) => `Furnace, ${levels(S, 'furnace')}`,
    more: (sim) => queue(sim, 'furnace', 'Burning') + (sim.S.furnace.length && sim.S.research.biofuel && sim.S.el.C > 0 ? ' as biofuel' : ''), to: ({ S }) => next(S, ['Furnace'], 'furnace', 'biofuel'),
  },
  composter: { there: (S) => S.built.composter, name: ({ S }) => `Composter, ${levels(S, 'compostspeed', 'compostyield', 'compostlast')}`, more: (sim) => queue(sim, 'composter', 'Composting'), to: ({ S }) => next(S, ['Composter'], 'compostspeed', 'compostyield', 'compostlast') },
  control: {
    there: (S) => S.research.bots, name: ({ S }) => `Bot control, ${levels(S, 'botspeed')}`,
    more: ({ S }) => `Steers mowing ${S.research.sowers ? 'and sowing ' : ''}bots${S.research.botfeed ? ', which can fertilize' : ''}`, to: ({ S }) => next(S, ['Ship', 'mower'], 'botspeed', 'sowers', 'botfeed'),
  },
  extractor: { there: (S) => S.built.extractor, name: () => 'Extractor', more: (sim) => (sim.S.extractor.length && dark(sim) ? 'No energy' : queue(sim, 'extractor', 'Working on')), to: () => ['Extractor'] },
}
export const there = ({ S }) => Object.keys(PARTS).filter((id) => PARTS[id].there(S))

function cargo({ grass, seeds, drops }) {
  const some = (o, of) => Object.entries(o).filter(([k, n]) => of[k] && n >= 1).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${num(n)} ${of[k].name}`), n = total(seeds)
  return [...some(grass, SPECIES), n ? many(n, 'seed') : '', ...some(drops, DROPS)].filter(Boolean).join(', ') || 'A little grass'
}
// what conveyor ships can do by now
export function able(S) {
  const { hold, hop, fuel, tank, stop } = specs(S), far = tank < 2 ? 'refuels at every planet' : tank < PLANETS.length - 1 ? `refuels every ${tank} planets` : 'reaches any planet on one tank'
  return `Each carries ${hold} grass, takes ${small(hop)} s and ${small(fuel)} energy${S.research.shipburn ? ', or grass on the way back,' : ''} from planet to planet, ${far} and stops for ${small(stop)} s.`
}
// what one of them is doing, with what, and its fuel, as the list of them has it. way: whether it is on its way
export function task(sim, f) {
  const { S } = sim, { hold, hop, fuel } = specs(S), each = `${(fuel / hop).toFixed(1)} energy a second`, owed = Math.ceil(f.owed - 1e-6)
  const cost = f.hold && S.research.shipburn ? 'Burns some of its own grass' : f.up ? `${each}, ${num(f.owed)} so far` : owed > 0 ? `${each}, ${num(owed)} to pay` : f.stop && f.paid ? `${each}, ${num(f.paid)} paid` : `${each} in flight`
  const is = (doing, more = f.hold ? cargo(f.hold) : 'Empty', way = false) => ({ doing, more, fuel: cost, way })
  if (!f.up) {
    if (f.hold && f.x === f.to) return is(S.travel ? 'Waiting for you to land' : 'Unloading')
    if (owed > 0) return is('No energy to refuel')
    if (f.hold && f.x === f.from) return is('Loading')
  }
  if (f.hold || f.x !== f.to) return is(`${f.hold ? 'Back' : 'There'} in ${clock(f.left)}`, undefined, true)
  if (f.home === S.at) return is('Standing by', S.auto ? 'Nothing worth a flight yet' : 'You are on its planet')
  const n = total(S.planets[f.home].depot.grass), first = S.ships.findIndex((s) => !s.up && !s.hold && s.x === f.home && s.home === f.home) // (they take turns)
  if (first < f.i) return is('Waiting', `Ship ${first + 1} loads first`)
  if (n < 1) return is('Waiting', 'Nothing to fetch yet')
  const some = `${num(Math.min(hold, n))} of ${hold} grass`
  return enough(S, f.home) ? is('Loading', some) : is('Waiting', `${some}, not worth the fuel yet`)
}
function aboutFlight(sim, f) {
  const { doing, more, way } = task(sim, f), ship = `Ship ${f.i + 1}`
  if (way) return { name: `${ship} to ${PLANETS[f.to].name}, arrives in ${clock(f.left)}`, more: f.hold ? `From ${PLANETS[f.from ?? f.home].name} with ${more}` : 'Empty, to fetch the next load' }
  const then = doing === 'Loading' && !f.hold ? `${more}. Leaves when full, or after ${R.shipWait} s` : doing.startsWith('No energy') ? `Waiting for ${num(Math.ceil(f.owed - 1e-6))} energy` : more
  return { name: `${ship} on ${PLANETS[f.x].name}, ${doing.toLowerCase()}`, more: then }
}
function aboutPods(sim, p) {
  const { S } = sim
  if (!S.planets[p]) return { name: `${PLANETS[p].name}, not reached yet`, more: 'Bots stay on the planet they are built on' }
  const { bots: { mower, sower }, crop, feeding } = S.planets[p], n = mower.length + sower.length
  const kinds = [mower.length && `${mower.length} mowing`, sower.length && `${sower.length} sowing`].filter(Boolean).join(', ')
  const sows = !sower.length ? '' : crop ? `Sowing ${SPECIES[crop].name}${feeding && S.research.botfeed ? ' with fertilizer' : ''}. ` : 'Nothing set to sow. '
  return { name: `${PLANETS[p].name}, ${kinds || 'no bots'}`, more: !n ? 'Bots stay on the planet they are built on' : dark(sim) ? 'No energy, they stand still' : `${sows}${(n * R.botUse * S.tune.bots).toFixed(1)} energy a second` }
}
// what is said about a part of the ship, 'pods-<planet>', 'flight-<ship>', or a whole window (none: there is nothing in it yet)
export function about(sim, id) {
  const { S } = sim, [kind, p] = id.split('-')
  if (PARTS[id]) return { name: PARTS[id].name(sim), more: PARTS[id].more(sim), to: PARTS[id].to(sim) }
  if (kind === 'pods') return { ...aboutPods(sim, +p), to: S.at !== +p ? ['Planets', +p] : S.research.bots ? ['Ship', 'mower'] : ['Research', 'bots'] }
  if (kind === 'flight') return { ...aboutFlight(sim, sim.flights()[p]), to: ['Ship', id.replace('flight', 'ship')] }
  if (kind === 'bots') {
    const n = S.planets.reduce((n, P) => n + (P ? P.bots.mower.length + P.bots.sower.length : 0), 0)
    return n ? { name: `Bots, ${n}`, more: '' } : { name: 'Bots', none: true, more: S.research.bots ? 'None built yet' : 'Research mowing bots first' }
  }
  if (kind === 'flights') {
    const all = sim.flights(), load = all.reduce((n, f) => n + (f.hold ? total(f.hold.grass) : 0), 0)
    if (!all.length) return { name: 'Conveyor ships', none: true, more: S.research.conveyor ? 'None built yet' : 'Research them first' }
    return { name: `Conveyor ships, ${all.length}`, more: load ? `with ${num(load)} grass` : '' }
  }
  return { name: S.travel ? `Flying to ${PLANETS[S.at].name}` : 'Your ship', more: 'Click a part to upgrade it' } // (short: the wings are next to it)
}
