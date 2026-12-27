// Your ship, seen from above: a flat drawing with a piece for everything built on it and every upgrade that shows there, and the words for
// its parts. What stands on planets is in planet.js, and conveyor ships under way in map.js.
import { SPECIES, PLANETS, RESEARCH, BUILD } from './data.js'
import { GROUND, PALE, WARM, INK, SOFT, SHELL, list, each, line, rect, path, dot, leaf, move, lively, mill, filled } from './draw.js'
import { rate, clock, and } from './format.js'
import { specs, size } from './routes.js'

export const VIEW = [720, 260] // the size of the drawing

// ---- the drawing ---------------------------------------------------------------------------------------------------------
const Y = VIEW[1] / 2, ROW = 10 // the ship's middle line, and how many panels stand side by side on a wing
const HULL = `M136 ${Y - 32}H596a32 32 0 0 1 0 64H136Z`, ENGINE = `M136 ${Y - 22}L92 ${Y - 38}V${Y + 38}L136 ${Y + 22}Z`
const rows = ({ built: { panel } }, side) => Math.max(1, Math.ceil((side < 0 ? Math.ceil(panel / 2) : Math.floor(panel / 2)) / ROW)) // of panels on a wing, which is as long as they are
function wing(S, side) {
  const out = 12 + rows(S, side) * 16, slant = out * 0.26
  return `M254 ${Y + side * 30}L${(254 + slant).toFixed(1)} ${Y + side * (30 + out)}H${(506 - slant).toFixed(1)}L506 ${Y + side * 30}Z`
}
// only its outline, for where it is seen from further away
export const outline = (S, o) => (S.research.solar ? path(wing(S, -1), o) + path(wing(S, 1), o) : '') + path(HULL, o) + path(ENGINE) + dot(596, Y, 9)

export function drawing(sim) {
  const { S } = sim, { research: r, built: b } = S, out = [], put = (group, key, svg) => out.push({ group, key, svg })
  const both = (f) => [-1, 1].forEach(f) // (the ship is the same on both sides)
  if (r.conveyor) both((side) => berth(S, side, (key, svg) => put('dock', key + side, svg)))
  // the panels go on the two wings in turn. Moonlight panels: a pale rail under each row. Where the wing begins there is a pale mark for each
  // solar upgrade
  if (r.solar) both((side) => {
    put('wings', `wing${side}`, path(wing(S, side), SHELL))
    if (r.moonlight) list(rows(S, side), (i) => put('rails', `rail${side}${i}`, rect(288, Y + side * (36.5 + i * 16) - 1, 182.4, 2, SOFT)))
    list(r.solarpower, (i) => put('rails', `power${side}${i}`, rect(268 + (i % 2) * 8, Y + side * (39 + Math.floor(i / 2) * 6) - 1.5, 5, 3, SOFT)))
  })
  list(b.panel, (i) => {
    const side = i % 2 ? 1 : -1, n = Math.floor(i / 2), near = Y + side * (39 + Math.floor(n / ROW) * 16)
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
  if (b.composter) {
    // beside it a square for each growth more that fertilizer lasts, and a row of dots for each grass less that it takes
    list(r.compostlast, (i) => put('drum', `last${i}`, rect(317 + i * 8, Y - 17, 5, 5, SOFT)))
    list(r.compostyield, (i) => put('drum', `fine${i}`, each(3, (d) => dot(319.5 + d * 8, Y + 12 + i * 7, 2))))
    put('drum', 'mill', move(288, Y, mill(r, S.composter.length)))
  }
  // the bots are steered from here, one mark for each kind, as on the field
  if (r.bots) {
    const end = 378 + (r.sowers ? 15 : 0) + (r.utilities ? 17 : 0)
    put('control', 'panel', rect(354, Y - 15, end - 354, 30, line(3)))
    put('control', 'mowing', rect(363, Y - 9, 6, 18, SOFT))
    if (r.sowers) put('control', 'sowing', rect(378, Y - 8, 5, 16, line(2, PALE)))
    if (r.utilities) put('control', 'utility', rect(end - 18, Y - 6, 10, 12, SOFT) + rect(end - 15, Y - 3, 4, 6, { fill: GROUND }))
    if (r.botfeed) put('control', 'pipe', rect(301, Y - 2, 53, 4))
    list(r.botspeed, (i) => put('control', `fast${i}`, path(`M${end + 11 + i * 9} ${Y - 5}l5 5l-5 5`, line(3))))
  }
  if (b.extractor) {
    put('funnel', 'funnel', path(`M487 ${Y - 17}H521L504 ${Y + 4}Z`))
    put('funnel', 'drips', lively('drips', S.extractor.length && !dark(sim), each(3, (i) => dot(495 + i * 9, Y + 13, 2.5))))
    list(r.extractspeed, (i) => put('funnel', `fast${i}`, rect(526 + (i % 2) * 6, Y - 16 + Math.floor(i / 2) * 7, 4, 4)))
  }
  // a mark by the dock for each kind of conveyor ship besides haulers
  if (r.blitzes) put('dock', 'blitz', path(`M548 ${Y - 17}l13 5l-13 5z`))
  if (r.tankers) put('dock', 'tanker', path(`M551 ${Y - 4}h7a4 4 0 0 1 0 8h-7a4 4 0 0 1 0 -8z`))
  if (r.sailers) put('dock', 'sailer', rect(547, Y + 8, 14, 3) + rect(547, Y + 14, 14, 3))
  return out
}
// a berth beside the hull, for one of the conveyor ships that dock here: dashed while there is none. All that they can do by now shows on
// it: how long the hold is, bars for the engine and rings on its nozzle, tanks on the far side, loading arms, and a leaf for the burners
const HOLDS = { // the hold of each kind, from x on, long, around c
  ship: (x, c, long) => `M${x} ${c - 9}h${long}a9 9 0 0 1 0 18h${-long}z`,
  blitz: (x, c, long) => `M${x} ${c - 7}h${long - 6}l15 7l-15 7h${6 - long}l-7 7l3 -14l-3 -14z`,
  tanker: (x, c, long) => `M${x} ${c - 13}h${long}a13 13 0 0 1 0 26h${-long}z`,
  sailer: (x, c, long) => `M${x} ${c - 5}h${long}l9 5l-9 5h${-long}z`,
}
function berth(S, side, put) {
  const { research: r } = S, c = Y + side * 60, ship = S.ships.filter((s) => s.berth === 'ship')[side < 0 ? 0 : 1], kind = ship?.kind ?? 'ship'
  const long = 20 + 5 * r.shiphold, bars = 5 * r.shipspeed, rings = 3.5 * r.shipfuel, x = 567 - (long + bars - rings - 1) / 2 + bars // (x: where the hold begins. All of it stays in the middle of the dock)
  const show = (key, svg) => put(key, ship ? svg : `<g opacity="0.6">${svg}</g>`), hold = HOLDS[kind](x, c, long)
  put('clamp', path(`M550 ${Y + side * 30}v${side * 16}h7M584 ${Y + side * 30}v${side * 16}h-7`, line()))
  list(r.shipstop, (i) => put(`arm${i}`, rect(565.5 + (i - (r.shipstop - 1) / 2) * 7, side < 0 ? c + 13 : c - 25, 3, 12, SOFT)))
  if (kind === 'sailer') show('sails', each(2, (i) => each(3, (t) => rect(x + 1 + (t * (long - 1)) / 3, c - 16 + i * 23, (long - 1) / 3 - 2, 9))))
  show('hold', path(hold, { ...line(ship ? 3 : 2, 'currentColor', GROUND), ...(ship ? {} : { 'stroke-dasharray': '4 3' }) }) + filled((o) => path(hold, o), ship?.hold ? size(ship.hold) / specs(S, kind).hold : 0))
  list(r.shipspeed, (i) => show(`bar${i}`, rect(x - 7 - i * 5, c - 10, 3, 20)))
  const end = x - (bars ? 4 : 3) - bars // (of the engine, where the nozzle is)
  show('nozzle', path(`M${end} ${c - 5}l-8 -3v16l8 -3z`))
  list(r.shipfuel, (i) => show(`ring${i}`, rect(end - 11 - i * 3.5, c - 9 - i, 2, 18 + 2 * i, SOFT)))
  list(r.shiptank, (i) => show(`tank${i}`, dot(567 + (i - (r.shiptank - 1) / 2) * 11, c + side * 20, 4)))
  if (r.shipburn) show('leaf', leaf(x + 10, c, 5, SOFT))
}
// how bright panels are, from what the sun gives them: on your ship, or on planet p
export const glow = (sim, p) => 0.3 + 0.7 * Math.min(1, sim.sunlight(p))

// ---- the words, and where a click on each part leads -------------------------------------------------------------------------
export const dark = ({ S }) => S.energy < 0.05 // (too little for the extractor)
const levels = (S, ...ids) => `${ids.reduce((n, id) => n + S.research[id], 0)} of ${ids.reduce((n, id) => n + RESEARCH[id].max, 0)} upgrades`
// the first of these that can still be researched, or else what is to be shown then
const next = ({ S, open }, then, ...ids) => { const id = ids.find((id) => S.research[id] < RESEARCH[id].max && open(RESEARCH[id].needs)); return id ? ['Research', id] : then }
const queue = ({ S }, machine, doing) => (S[machine].length ? `${doing} ${SPECIES[S[machine][0].key].name}` : 'Nothing queued')
const SHIPS = Object.keys(RESEARCH).filter((id) => RESEARCH[id].group === 'Conveyor ships')
const PARTS = {
  dock: {
    there: (S) => S.research.conveyor, name: ({ S }) => `Conveyor ship dock, ${levels(S, ...SHIPS)}`, more: ({ S }) => (S.ships.length ? `${S.ships.length} built. Two at a time can dock here` : 'None built yet'),
    to: (sim) => (sim.S.ships.length ? next(sim, ['Conveyors', 'ship'], ...SHIPS) : ['Conveyors', 'ship']),
  },
  panels: {
    there: (S) => S.research.solar, name: ({ S }) => `Solar panels, ${S.built.panel} of ${BUILD.panel.max}`,
    more: ({ S }) => (S.built.panel ? `${rate(S.rates['Solar panels'] ?? 0)} energy a second` : 'None built yet'),
    to: (sim) => (sim.full('panel') ? next(sim, ['Ship', 'panel'], 'solarpower', 'moonlight') : ['Ship', 'panel']),
  },
  cockpit: { there: () => true, name: () => 'Cockpit', more: ({ S }) => (S.travel ? `Landing on ${PLANETS[S.at].name} in ${clock(S.travel.left)}` : `On ${PLANETS[S.at].name}`), to: () => ['Planets'] },
  furnace: {
    there: () => true, name: ({ S }) => `Furnace, ${levels(S, 'furnace')}`,
    more: (sim) => queue(sim, 'furnace', 'Burning') + (sim.S.furnace.length && sim.S.research.biofuel && sim.S.el.C > 0 ? ' as biofuel' : ''), to: (sim) => next(sim, ['Furnace'], 'furnace', 'biofuel'),
  },
  composter: { there: (S) => S.built.composter, name: ({ S }) => `Composter, ${levels(S, 'compostspeed', 'compostyield', 'compostlast')}`, more: (sim) => queue(sim, 'composter', 'Composting'), to: (sim) => next(sim, ['Composter'], 'compostspeed', 'compostyield', 'compostlast') },
  control: {
    there: (S) => S.research.bots, name: ({ S }) => `Bot control, ${levels(S, 'botspeed')}`,
    more: ({ S }) => `Steers ${and(['mowing', S.research.sowers && 'sowing', S.research.utilities && 'utility'].filter(Boolean))} bots on every planet`, to: (sim) => next(sim, ['Utilities', 'mower'], 'botspeed', 'sowers', 'utilities', 'botfeed'),
  },
  extractor: { there: (S) => S.built.extractor, name: ({ S }) => `Extractor, ${levels(S, 'extractspeed')}`, more: (sim) => (sim.S.extractor.length && dark(sim) ? 'No energy' : queue(sim, 'extractor', 'Working on')), to: (sim) => next(sim, ['Extractor'], 'extractspeed') },
}
export const there = ({ S }) => Object.keys(PARTS).filter((id) => PARTS[id].there(S))
// what is said about a part, or about the whole ship, and the tab and row that a click on it opens
export const about = (sim, id) => (PARTS[id] ? { name: PARTS[id].name(sim), more: PARTS[id].more(sim), to: PARTS[id].to(sim) }
  : { name: sim.S.travel ? `Flying to ${PLANETS[sim.S.at].name}` : 'Your ship', more: '' }) // (short: the wings are next to it)
