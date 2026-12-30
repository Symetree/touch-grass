// What a run is made of, and how one is saved and opened again, also from older versions.
import { GRID, RULES as R, TUNE, KEYS, PLANETS, ELEMENTS, DROPS, RESEARCH, BUILD, BASE } from './data.js'
import { SHIP, FIELD, WANTS, empty, free, specs } from './routes.js'
import { craft } from './fleet.js'
import { hand } from './crew.js'
import { bot } from './roam.js'

const zeros = (keys) => Object.fromEntries(keys.map((k) => [k, 0]))
const STOCK = ['grass', 'el', 'seeds', 'drops'], MACHINES = ['furnace', 'extractor', 'composter']
const stock = () => ({ energy: 0, fertilizer: 0, grass: zeros(KEYS), el: zeros(Object.keys(ELEMENTS)), seeds: zeros(KEYS), drops: zeros(Object.keys(DROPS)) })
const queues = () => ({ furnace: [], extractor: [], composter: [] }) // the first batch being worked on: { key, n: how much grass, done: how much of it so far }

// a new run: your ship, and what is the same wherever it is
export const fresh = (seed) => ({
  t: 0, rng: seed >>> 0, at: 0, armed: 'wild', ...stock(), energy: R.startEnergy, ...queues(),
  travel: null, // on the way to S.at: { from: the planet it left, left: seconds, time: of all of it }
  dev: false, // for trying things out: see sim.js
  found: {}, unlocked: { wild: true },
  bots: { utility: [] }, favour: null, // its utility bots (crew.js), and what they see to first: a machine, 'save' the grass, or all alike
  built: zeros(Object.keys(BUILD)), research: zeros(Object.keys(RESEARCH)),
  lab: null, // what is being researched: { id, left: seconds, before the research time slider }
  planets: PLANETS.map(() => null), rates: {}, cutTotal: 0, log: [],
  ships: [], auto: true, want: 'any', // the conveyor ships (fleet.js), whether new ones find their own trips, and what those fetch first (routes.js)
  tune: Object.fromEntries(Object.entries(TUNE).map(([k, t]) => [k, t.v])),
})
// what there is on a planet besides its ground. For a mowing or sowing bot see roam.js, for a utility bot crew.js
// crop: what the sowing bots sow; null: what grew there
// full: the grasses that mowing bots leave standing, as there is no room for more of them nor of their seed
// made: how much of everything its bots and machines make (or use up) a second, eased over a minute
export const colony = () => ({ ...stock(), ...queues(), built: zeros(Object.keys(BASE)), bots: { mower: [], sower: [], utility: [] }, favour: null, crop: null, full: {}, feeding: false, made: empty(), rates: {} })

export const pack = (S) => JSON.stringify({ ...S, planets: S.planets.map((P) => P && { ...P, sp: [...P.sp], fed: [...P.fed], g: Array.from(P.g, (v) => Math.floor(v * 1000)) }) })

export function unpack(text) {
  const d = JSON.parse(text), base = fresh(1)
  if ('solar' in d.seeds) panelled(d)
  const before = d.planets.some((P) => P && !P.built) // (planets had no stock and no machines of their own)
  const endless = !('stores' in d.research) // (every planet had a store from the start)
  if (endless) d.research.stores = 1
  for (const k of [...STOCK, 'built', 'research', 'tune']) d[k] = { ...base[k], ...d[k] } // (what data.js has since gained)
  d.built.panel = Math.min(d.built.panel, BUILD.panel.max)
  for (const m of MACHINES) if (!Array.isArray(d[m])) d[m] = [] // (runs saved before there were queues)
  delete d.use
  if (!WANTS.includes(d.want)) d.want = base.want
  // conveyor ships belonged to a planet once, and before they flew only their number was known
  const ships = d.ships ?? d.planets.flatMap((P, p) => (Array.isArray(P?.ships) ? P.ships.map((s) => ({ ...s, home: p })) : Array.from({ length: P?.ships ?? 0 }, () => ({ home: p, x: p, hold: null }))))
  d.auto ??= !ships.length // (there was no auto mode: ships that fly already keep their planets)
  d.ships = ships.map((s) => ('kind' in s ? s : hauler(s, d.auto)))
  if (d.travel && !('from' in d.travel)) d.travel = { from: d.at ? d.at - 1 : 1, left: d.travel.left, time: Math.max(12, d.travel.left) } // (every flight took as long)
  d.planets = PLANETS.map((_, p) => { // (there may be more by now than when it was saved)
    const P = d.planets[p]
    if (!P) return null
    if (P.sp.length !== FIELD) throw new Error('saved with another grid size')
    const { depot, mown, panels, ships: own, ...rest } = P, c = colony() // (panels stood on the planets once; d.built has them all)
    for (const k of [...STOCK, 'built', 'bots']) rest[k] = { ...c[k], ...P[k] }
    const now = { ...c, ...rest, sp: Uint8Array.from(P.sp), fed: Uint8Array.from(P.fed ?? { length: FIELD }), g: Float32Array.from(P.g, (v) => v / 1000) }
    for (const kind in depot) for (const k in depot[kind]) if (k in now[kind]) now[kind][k] += depot[kind][k]
    if (endless) now.built.store = 1
    for (const kind of ['mower', 'sower']) now.bots[kind] = now.bots[kind].map((b) => (typeof b === 'number' ? lane(b) : b)).map(charged(bot()))
    now.bots.utility = now.bots.utility.map((b) => {
      if ('auto' in b) return b
      if (b.load) now.grass[b.load.key] += b.load.n
      return { ...hand(true, b.to), grass: b.grass } // (none of them found its own work, or saw to conveyor ships)
    }).map(trip)
    return now
  })
  if (d.bots) d.bots.utility = d.bots.utility.map(trip)
  if (before) settled(d, ships)
  const all = { ...base, ...d }
  if (all.ships.some((s) => !('dock' in s))) moored(all)
  return all
}
// a bot from when they had no batteries. They are not all empty at the same time
const charged = (plain) => (b, i, all) => ('charge' in b ? b : { ...plain, ...b, charge: R.battery * (1 - i / (2 * all.length)) })
// a utility bot from when they went back to their pods after every trip: one that has something with it finishes its trip
function trip(b, i, all) {
  if ('at' in b) return b
  const goes = b.job && (b.job.task === 'unload' && b.x < 2 ? true : b.load)
  return charged(hand())(goes ? { ...b, at: b.x < 1 ? 'store' : b.job.i ?? null } : { ...b, job: null, load: null, x: 0, at: b.job ? null : 'pod' }, i, all)
}
// a mowing or sowing bot from when they drove up and down lanes three cells wide, and only how far was known
const lane = (s) => { const l = Math.floor(s / GRID.w) % (GRID.h / 3), a = s % GRID.w; return bot(l % 2 ? GRID.w - a : a, l * 3 + 1.5, l % 2 ? Math.PI : 0) }
// a conveyor ship from when all were alike, and brought you what waited on their home planet
const hauler = ({ home, x = home, hold, from = home }, auto) => ({ kind: 'ship', x, auto, plan: { from: home, to: SHIP, what: 'any', mode: 'repeat' }, hold: hold ? { ...empty(), ...hold, from, to: SHIP } : null })
// conveyor ships from when they waited in space, for a port or for something to do. Now each needs a dock: the nearest one that is free, with a third more
// of them than there are ships, or as many as fit, on the planets that had some. They keep what they carry. So that they go on for now, your ship
// gets two utility bots
function moored(S) {
  const { ships } = S, ports = S.planets.filter((P) => P?.built.port)
  if (!ports.length) { S.planets.find(Boolean).built.port = 1; ports.push(S.planets.find(Boolean)) }
  const enough = (ships.length * 4) / 3 - R.berths, all = () => ports.reduce((n, P) => n + P.built.port, 0)
  while (all() < enough && ports.some((P) => P.built.port < BASE.port.max)) ports.reduce((a, b) => (b.built.port < a.built.port ? b : a)).built.port++
  S.ships = []
  for (const s of ships) {
    const near = S.planets.flatMap((P, p) => (P?.built.port ? [p] : [])).sort((a, b) => Math.abs(a - s.x) - Math.abs(b - s.x)), dock = [...near, SHIP].find((end) => free(S, end) > 0) ?? near[0]
    S.ships.push({ ...craft(s.kind, dock, dock === SHIP ? S.at : dock, specs(S, s.kind).tank, s.auto), plan: s.plan, hold: s.hold })
  }
  S.bots.utility.push(hand(true), hand(true))
  S.built.crew = S.bots.utility.length
  S.log.push({ t: S.t, text: 'Conveyor ships now stay in docking ports until they fly, and utility bots load, unload and refuel them. Your ship has got two of its own', key: true })
}
// a run from when bots everywhere ran on your ship's energy, and used its seed. So that they go on for now, their planets get some of both, and
// a docking port each where conveyor ships fly
function settled(d, ships) {
  if (d.research.conveyor) d.research.ports = 1
  d.planets.forEach((P, p) => {
    if (!P) return
    const { mower, sower } = P.bots
    if (ships.length) P.built.port = ships.filter((s) => s.home === p).length > 3 ? 2 : 1
    if (mower.length + sower.length || ships.length) P.energy = R.store
    if (!sower.length || !P.crop) return
    let short = P.g.reduce((n, g) => n + (g < 0), 0) - P.seeds[P.crop] - P.seeds.wild
    for (const k of new Set([P.crop, 'wild'])) { const n = Math.max(0, Math.min(short, d.seeds[k])); d.seeds[k] -= n; P.seeds[k] += n; short -= n }
  })
  if (ships.length || d.planets.some((P) => P?.bots.mower.length)) d.log.push({ t: d.t, text: 'Planets now live off their own energy. See the Utilities tab', key: true })
}
// a run saved while there was Solargrass, the last grass of 19: every 40 cells or seeds of it, as they were sold, are now a panel
function panelled(d) {
  d.built.panel = Math.ceil(d.seeds.solar / 40)
  for (const P of d.planets.filter(Boolean)) {
    d.built.panel += Math.ceil(P.sp.filter((k) => k === 18).length / 40)
    P.sp = P.sp.map((k) => (k === 18 ? 0 : k))
    if (P.crop === 'solar') P.crop = null
  }
  for (const o of [d.grass, d.seeds, d.found, d.unlocked]) delete o.solar
  delete d.built.solarseed
  delete d.rates.Solargrass
  if (d.armed === 'solar') d.armed = 'wild'
}
