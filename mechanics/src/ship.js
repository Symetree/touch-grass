// Your ship, seen from above: a flat drawing with a piece for everything built on it and every upgrade that shows there, and the words for
// its parts. What stands on planets is in planet.js, and conveyor ships under way in map.js.
import { RULES as R, SPECIES, PLANETS, RESEARCH, BUILD } from './data.js'
import { GROUND, PALE, WARM, FAINT, INK, SOFT, SHELL, list, each, line, rect, path, dot, leaf, move, lively, squares, dots, dashes, mill, gauge, craft, reach, berth, load, tank, moored, cart, carries, along, flow, flows } from './draw.js'
import { rate, clock, and, many } from './format.js'
import { SHIP, specs } from './routes.js'
import { needs } from './tree.js'
import { crew } from './planet.js'

export const VIEW = [720, 268] // the size of the drawing

// ---- the drawing ---------------------------------------------------------------------------------------------------------
const Y = VIEW[1] / 2, ROW = 10, WIDE = 40 // the ship's middle line, how many panels stand side by side on a wing, and how far the hull reaches to each side
const HULL = `M136 ${Y - WIDE}H596a${WIDE} ${WIDE} 0 0 1 0 ${2 * WIDE}H136Z`, ENGINE = `M136 ${Y - 22}L92 ${Y - 38}V${Y + 38}L136 ${Y + 22}Z`
const rows = ({ built: { panel } }, side) => Math.max(1, Math.ceil((side < 0 ? Math.ceil(panel / 2) : Math.floor(panel / 2)) / ROW)) // of panels on a wing, which is as long as they are
function wing(S, side) {
  const out = 12 + rows(S, side) * 16, slant = out * 0.26
  return `M254 ${Y + side * 38}L${(254 + slant).toFixed(1)} ${Y + side * (38 + out)}H${(506 - slant).toFixed(1)}L506 ${Y + side * 38}Z`
}
// only its outline, for where it is seen from further away
export const outline = (S, o) => (S.research.solar ? path(wing(S, -1), o) + path(wing(S, 1), o) : '') + path(HULL, o) + path(ENGINE) + dot(596, Y, 9)

// kept: as for the plan of a planet
export function drawing(sim, kept = new Map()) {
  const { S } = sim, { research: r, built: b } = S, out = [], put = (group, key, svg, more) => out.push({ group, key, svg, ...more })
  const both = (f) => [-1, 1].forEach(f) // (the ship is the same on both sides)
  if (r.conveyor) berths(sim, put, kept)
  // the panels go on the two wings in turn. Moonlight panels: a pale rail under each row. Where the wing begins there is a pale mark for each
  // solar upgrade, and a dot for each that makes them mind the weather less
  if (r.solar) both((side) => {
    put('wings', `wing${side}`, path(wing(S, side), SHELL))
    if (r.moonlight) list(rows(S, side), (i) => put('rails', `rail${side}${i}`, rect(288, Y + side * (44.5 + i * 16) - 1, 182.4, 2, SOFT)))
    list(r.solarpower, (i) => put('rails', `power${side}${i}`, rect(268 + (i % 2) * 8, Y + side * (47 + Math.floor(i / 2) * 6) - 1.5, 5, 3, SOFT)))
    if (r.cloudcells) put('rails', `cloud${side}`, dots(r.cloudcells, 270.5, Y + side * 59.5, 8))
  })
  list(b.panel, (i) => {
    const side = i % 2 ? 1 : -1, n = Math.floor(i / 2), near = Y + side * (47 + Math.floor(n / ROW) * 16)
    put('tiles', `tile${i}`, rect(288 + (n % ROW) * 18.6, side < 0 ? near - 11 : near, 15, 11))
  })
  put('hull', 'hull', path(HULL, SHELL))
  put('cockpit', 'window', dot(596, Y, 12, line()))
  // the furnace feeds the engine
  if (S.travel) put('flame', 'flame', path(`M90 ${Y - 28}L40 ${Y}L90 ${Y + 28}Z`, { fill: WARM }) + path(`M90 ${Y - 15}L62 ${Y}L90 ${Y + 15}Z`, SOFT))
  put('engine', 'engine', path(ENGINE))
  if (r.biofuel) put('engine', 'leaf', leaf(112, Y, 11, { fill: GROUND }))
  put('engine', 'chamber', rect(149, Y - 14, 28, 28, line(3)))
  if (S.furnace.length) put('engine', 'fire', lively('fire', true, path(`M163 ${Y - 9}L171.5 ${Y + 8}H154.5Z`)))
  list(r.furnace, (i) => put('engine', `fin${i}`, rect(186 + i * 9, Y - 18, 5, 36)))
  if (r.furnaceheat) put('engine', 'heat', dots(r.furnaceheat, 151, Y + 20.5, 6))
  if (b.composter) {
    // beside it a square for each growth more that fertilizer lasts, a dot for what a grass makes more of it, and a leaf for how much faster that makes things grow
    if (r.compostlast) put('drum', 'last', squares(r.compostlast, 317, Y - 17, 8))
    if (r.compostyield) put('drum', 'fine', dots(r.compostyield, 319, Y + 11, 8, 2.4))
    if (r.compostpower) put('drum', 'strong', each(r.compostpower, (i) => leaf(319 + i * 9, Y + 20, 3, SOFT)))
    put('drum', 'mill', move(288, Y, mill(r, S.composter.length)))
  }
  // the bots are steered from here, one mark for each kind, as on the field, and as wide as they reach there. Under it a dash for how little energy they take, and
  // over it a tuft for how thick the grass stands that they sow
  if (r.bots) {
    const end = 378 + (r.sowers ? 15 : 0) + (r.utilities ? 17 : 0), half = 6 + 1.8 * r.botreach
    put('control', 'panel', rect(354, Y - 15, end - 354, 30, line(3)))
    put('control', 'mowing', rect(363, Y - half, 6, 2 * half, SOFT))
    if (r.sowers) put('control', 'sowing', rect(378, Y + 1 - half, 5, 2 * half - 2, line(2, PALE)))
    if (r.utilities) put('control', 'utility', rect(end - 18, Y - 6, 10, 12, SOFT) + rect(end - 15, Y - 3, 4, 6, { fill: GROUND }))
    if (r.botfeed) put('control', 'pipe', rect(301, Y - 2, 53, 4))
    list(r.botspeed, (i) => put('control', `fast${i}`, path(`M${end + 11 + i * 9} ${Y - 5}l5 5l-5 5`, line(3))))
    if (r.botuse) put('control', 'thrift', dashes(r.botuse, 354, Y + 19.5))
    if (r.thickgrass) put('control', 'tufts', each(r.thickgrass, (i) => path(`M${354 + i * 11.5} ${Y - 18.5}v-4M${357 + i * 11.5} ${Y - 18.5}v-6.5M${360 + i * 11.5} ${Y - 18.5}v-5`, line(1.6, PALE))))
  }
  if (b.extractor) {
    put('funnel', 'funnel', path(`M487 ${Y - 17}H521L504 ${Y + 4}Z`) + each(r.extractuse, (i) => rect(487, Y - 13 + i * 4.5, 34, 1.7, { fill: GROUND }))) // (a line across it for each time that it takes less energy)
    put('funnel', 'drips', lively('drips', S.extractor.length && !dark(sim), each(3, (i) => dot(495 + i * 9, Y + 13, 2.5))))
    list(r.extractspeed, (i) => put('funnel', `fast${i}`, rect(526 + (i % 2) * 6, Y - 16 + Math.floor(i / 2) * 7, 4, 4)))
    if (r.extractyield) put('funnel', 'fine', dots(r.extractyield, 491, Y + 21, 6.5))
  }
  // a mark by the dock for each kind of conveyor ship besides haulers
  if (r.blitzes) put('dock', 'blitz', path(`M548 ${Y - 17}l13 5l-13 5z`))
  if (r.tankers) put('dock', 'tanker', path(`M551 ${Y - 4}h7a4 4 0 0 1 0 8h-7a4 4 0 0 1 0 -8z`))
  if (r.sailers) put('dock', 'sailer', rect(547, Y + 8, 14, 3) + rect(547, Y + 14, 14, 3))
  // the ship's own utility bots drive along the inside of the hull, on both sides of its machines
  const { utility } = S.bots, home = (i) => [368 + 28 * (i % 3), Y + (i < 3 ? -SIDE : SIDE)]
  if (r.utilities) list(BUILD.crew.max, (i) => { const [x, y] = home(i); put('crew', `spot${i}`, rect(x - 13, y - 5, 26, 10, { ...line(1, FAINT), ...(i < utility.length ? {} : { 'stroke-dasharray': '3 3' }) })) })
  utility.forEach((b, i) => {
    const to = b.job && goal(S, utility, b, kept, home(i)), at = !b.job ? home(i) : b.x < 1 ? along([home(i), [to[0], home(i)[1]], to], b.x) : b.x < 2 ? to : along([to, [to[0], home(i)[1]], home(i)], b.x - 2)
    const back = !!b.job && (b.x < 2) === (to[0] < home(i)[0]) // (the furnace and the composter are behind them, the extractor and the docks before them)
    put('crew', `bot${i}`, cart(r, back), { at, full: carries(S, b) })
  })
  return out
}
const SIDE = 31 // how far from the middle line bots drive
const PLACE = { furnace: 163, composter: 288, extractor: 504 }
// where a bot goes: to its machine, or to a place of its own by the conveyor ship. (kept for as long as it is on that)
function goal(S, utility, b, kept, [, y]) {
  const was = kept.get(b)
  if (was?.job === b.job) return was.to
  const { to, i } = b.job, dock = kept.get(S.ships[i]), now = { job: b.job, to: [PLACE[to] ?? 566, y], spot: 0 }
  if (to === 'ships' && dock?.end === SHIP) {
    const taken = utility.flatMap((o) => (o !== b && o.job?.to === 'ships' && o.job.i === i && kept.get(o)?.job === o.job ? [kept.get(o).spot] : []))
    now.spot = list(BUILD.crew.max, (k) => k).find((k) => !taken.includes(k)) ?? 0
    now.to = [592 - 26 * now.spot, Y + (dock.n ? SIDE : -SIDE)]
  }
  kept.set(b, now)
  return now.to
}
// a berth on each side of the hull, for the conveyor ships that dock here: dashed while there is none. Loading arms and, by the fuel line, pumps
const BERTH = 74, LARGE = 2 // how far from the middle line they lie, and how large they are drawn
const amidships = (kind, r) => { const [tail, nose] = reach(kind, r, false); return [(-LARGE * (tail + nose)) / 2, nose - tail] } // (what puts the middle of one into the middle of the dock, and how long it is)
function berths(sim, put, kept) {
  const { S } = sim, { research: r } = S, here = moored(sim, SHIP, R.berths, kept), docked = (n) => here.find((o) => o.n === n && !o.out)
  for (const n of [0, 1]) {
    const side = n ? 1 : -1, o = docked(n), y = (d) => Y + side * d
    put('dock', `clamp${n}`, path(`M550 ${y(38)}V${y(49)}h7M584 ${y(38)}V${y(49)}h-7`, line()))
    list(r.shipstop, (i) => put('dock', `arm${i}-${n}`, rect(565.5 + (i - (r.shipstop - 1) / 2) * 7, Math.min(y(41), y(50)), 3, 9, SOFT)))
    if (r.portpump) put('dock', `pumps${n}`, dots(r.portpump, 602, y(47), 7, 2.4))
    if (!here.some((o) => o.n === n)) put('dock', `free${n}`, move(567 + amidships('ship', r)[0], y(BERTH), berth(r), ` scale(${LARGE})`))
    if (!o) continue
    if (specs(S, o.s.kind).fuel) put('dock', `tank${n}`, rect(530, y(BERTH + 29) - 4, 74, 8, line(1.5)) + gauge((o) => rect(532, y(BERTH + 29) - 2, 70, 4, o)), { full: tank(S, o.s) })
    for (const how of flows(S, o.s)) { const x = how === 'fuel' ? 594 : 567, ends = [y(WIDE), y(BERTH - 9)]; put('dock', `${how}${n}`, flow(`M${x} ${ends[+(how === 'out')]}V${how === 'fuel' ? y(BERTH + 25) : ends[+(how !== 'out')]}`, how)) }
  }
  // they leave to the front, and back in from there
  for (const { s, i, n, up, out } of here) {
    const [x, long] = amidships(s.kind, r)
    put('moored', `ship${i}`, move(x, 0, craft(s.kind, r, { up, i }), ` scale(${LARGE})`) + rect(-long, -24, 2 * long, 48, { class: 'hit' }), { at: [567 + 200 * out, Y + (n ? BERTH : -BERTH)], big: 1 + out / 4, full: load(S, s), part: `flight-${i}` })
  }
}
// how bright panels are, from what the sun gives them: on your ship, or on planet p
export const glow = (sim, p) => 0.3 + 0.7 * Math.min(1, sim.sunlight(p))

// ---- the words, and where a click on each part leads -------------------------------------------------------------------------
export const dark = ({ S }) => S.energy < 0.05 // (too little for the extractor)
const levels = (S, ...ids) => `${ids.reduce((n, id) => n + S.research[id], 0)} of ${ids.reduce((n, id) => n + RESEARCH[id].max, 0)} upgrades`
// the first of these that can still be researched, or else what is to be shown then
const next = ({ S, open }, then, ...ids) => { const id = ids.find((id) => S.research[id] < RESEARCH[id].max && open(RESEARCH[id].needs)); return id ? ['Research', id] : then }
const queue = ({ S }, machine, doing) => (S[machine].length ? `${doing} ${SPECIES[S[machine][0].key].name}` : 'Nothing queued')
const SHIPS = Object.keys(RESEARCH).filter(function ships(id) { return id === 'conveyor' || needs(id).some(ships) }) // (all that hangs from them in the research tree)
const COMPOST = ['compostspeed', 'compostyield', 'compostlast', 'compostpower'], BOTS = ['botspeed', 'botreach', 'botuse', 'thickgrass'], EXTRACT = ['extractspeed', 'extractyield', 'extractuse']
const PARTS = {
  dock: {
    there: (S) => S.research.conveyor, name: ({ S }) => `Conveyor ship dock, ${levels(S, ...SHIPS)}`, more: ({ S }) => `${S.ships.filter((s) => s.dock === SHIP && !s.up).length} of ${R.berths} berths taken${S.bots.utility.length || !S.ships.length ? '' : '. Without utility bots you unload, load and refuel them, in the Conveyors tab'}`,
    to: (sim) => (sim.S.ships.length ? next(sim, ['Conveyors'], ...SHIPS) : ['Build', 'ship']),
  },
  panels: {
    there: (S) => S.research.solar, name: ({ S }) => `Solar panels, ${S.built.panel} of ${BUILD.panel.max}`,
    more: ({ S }) => (S.built.panel ? `${rate(S.rates['Solar panels'] ?? 0)} energy a second` : 'None built yet'),
    to: (sim) => (sim.full('panel') ? next(sim, ['Build', 'panel'], 'solarpower', 'cloudcells', 'moonlight') : ['Build', 'panel']),
  },
  cockpit: { there: () => true, name: () => 'Cockpit', more: ({ S }) => (S.travel ? `Landing on ${PLANETS[S.at].name} in ${clock(S.travel.left)}` : `On ${PLANETS[S.at].name}`), to: () => ['Planets'] },
  furnace: {
    there: () => true, name: ({ S }) => `Furnace, ${levels(S, 'furnace', 'furnaceheat')}`,
    more: (sim) => queue(sim, 'furnace', 'Burning') + (sim.S.furnace.length && sim.S.research.biofuel && sim.S.el.C > 0 ? ' as biofuel' : ''), to: (sim) => next(sim, ['Furnace'], 'furnace', 'biofuel', 'furnaceheat'),
  },
  crew: {
    there: (S) => S.research.utilities, name: ({ S }) => `Your ship's utility bots, ${S.bots.utility.length} of ${BUILD.crew.max}`, more: ({ S }) => (S.bots.utility.length ? crew(S, SHIP) : 'None built yet. They run the machines here, and see to the conveyor ships that dock'),
    to: ({ S }) => (S.bots.utility.length ? ['Ship', 'crew'] : ['Build', 'crew']),
  },
  composter: { there: (S) => S.built.composter, name: ({ S }) => `Composter, ${levels(S, ...COMPOST)}`, more: (sim) => queue(sim, 'composter', 'Composting'), to: (sim) => next(sim, ['Composter'], ...COMPOST) },
  control: {
    there: (S) => S.research.bots, name: ({ S }) => `Bot control, ${levels(S, ...BOTS)}`,
    more: ({ S }) => `Steers ${and(['mowing', S.research.sowers && 'sowing', S.research.utilities && 'utility'].filter(Boolean))} bots on every planet`, to: (sim) => next(sim, ['Build', 'mower'], 'sowers', 'utilities', ...BOTS, 'botfeed'),
  },
  extractor: { there: (S) => S.built.extractor, name: ({ S }) => `Extractor, ${levels(S, ...EXTRACT)}`, more: (sim) => (sim.S.extractor.length && dark(sim) ? 'No energy' : queue(sim, 'extractor', 'Working on')), to: (sim) => next(sim, ['Extractor'], ...EXTRACT) },
}
export const there = ({ S }) => Object.keys(PARTS).filter((id) => PARTS[id].there(S))
// what is said about a part, or about the whole ship, and the tab and row that a click on it opens
export const about = (sim, id) => (PARTS[id] ? { name: PARTS[id].name(sim), more: PARTS[id].more(sim), to: PARTS[id].to(sim) }
  : sim.S.travel ? { name: `To ${PLANETS[sim.S.at].name}`, more: `landing in ${clock(sim.S.travel.left)}` } : { name: 'Your ship', more: '' }) // (short: the wings are next to it)
