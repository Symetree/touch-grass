// What a run is made of, and how one is saved and opened again, also from older versions.
import { RULES as R, TUNE, KEYS, PLANETS, ELEMENTS, DROPS, RESEARCH, BUILD, BASE } from './data.js'
import { SHIP, FIELD, WANTS, empty } from './routes.js'
import { craft } from './fleet.js'

const zeros = (keys) => Object.fromEntries(keys.map((k) => [k, 0]))
const STOCK = ['grass', 'el', 'seeds', 'drops'], MACHINES = ['furnace', 'extractor', 'composter']
const stock = () => ({ energy: 0, fertilizer: 0, grass: zeros(KEYS), el: zeros(Object.keys(ELEMENTS)), seeds: zeros(KEYS), drops: zeros(Object.keys(DROPS)) })
const queues = () => ({ furnace: [], extractor: [], composter: [] }) // the first batch being worked on: { key, n: how much grass, done: how much of it so far }

// a new run: your ship, and what is the same wherever it is
export const fresh = (seed) => ({
  t: 0, rng: seed >>> 0, at: 0, travel: null, armed: 'wild', ...stock(), energy: R.startEnergy, ...queues(),
  found: {}, unlocked: { wild: true },
  built: zeros(Object.keys(BUILD)), research: zeros(Object.keys(RESEARCH)),
  lab: null, // what is being researched: { id, left: seconds, before the research time slider }
  planets: PLANETS.map(() => null), rates: {}, cutTotal: 0, log: [],
  ships: [], auto: true, want: 'any', // the conveyor ships (fleet.js), whether new ones find their own trips, and what those fetch first (routes.js)
  tune: Object.fromEntries(Object.entries(TUNE).map(([k, t]) => [k, t.v])),
})
// what there is on a planet besides its ground. A mowing or sowing bot is how far it has driven; a utility bot is { grass, to: the machine it
// takes that to, x: how far it is on its way there (up to a half) and back (up to 1), load: what it carries }
// made: how much of everything its bots and machines make (or use up) a second, eased over a minute
export const colony = () => ({ ...stock(), ...queues(), built: zeros(Object.keys(BASE)), bots: { mower: [], sower: [], utility: [] }, crop: null, feeding: false, made: empty(), rates: {} })

export const pack = (S) => JSON.stringify({ ...S, planets: S.planets.map((P) => P && { ...P, sp: [...P.sp], fed: [...P.fed], g: Array.from(P.g, (v) => Math.floor(v * 1000)) }) })

export function unpack(text) {
  const d = JSON.parse(text), base = fresh(1)
  if ('solar' in d.seeds) panelled(d)
  const before = d.planets.some((P) => P && !P.built) // (planets had no stock and no machines of their own)
  for (const k of [...STOCK, 'built', 'research', 'tune']) d[k] = { ...base[k], ...d[k] } // (what data.js has since gained)
  d.built.panel = Math.min(d.built.panel, BUILD.panel.max)
  for (const m of MACHINES) if (!Array.isArray(d[m])) d[m] = [] // (runs saved before there were queues)
  delete d.use
  if (!WANTS.includes(d.want)) d.want = base.want
  // conveyor ships belonged to a planet once, and before they flew only their number was known
  const ships = d.ships ?? d.planets.flatMap((P, p) => (Array.isArray(P?.ships) ? P.ships.map((s) => ({ ...s, home: p })) : Array.from({ length: P?.ships ?? 0 }, () => ({ home: p, x: p, hold: null }))))
  d.auto ??= !ships.length // (there was no auto mode: ships that fly already keep their planets)
  d.ships = ships.map((s) => ('kind' in s ? { ...craft(s.kind, s.x, s.auto), ...s, range: s.range ?? Infinity } : hauler(s, d.auto)))
  d.planets = PLANETS.map((_, p) => { // (there may be more by now than when it was saved)
    const P = d.planets[p]
    if (!P) return null
    if (P.sp.length !== FIELD) throw new Error('saved with another grid size')
    const { depot, mown, panels, ships: own, ...rest } = P, c = colony() // (panels stood on the planets once; d.built has them all)
    for (const k of [...STOCK, 'built', 'bots']) rest[k] = { ...c[k], ...P[k] }
    const now = { ...c, ...rest, sp: Uint8Array.from(P.sp), fed: Uint8Array.from(P.fed ?? { length: FIELD }), g: Float32Array.from(P.g, (v) => v / 1000) }
    for (const kind in depot) for (const k in depot[kind]) if (k in now[kind]) now[kind][k] += depot[kind][k]
    return now
  })
  if (before) settled(d, ships)
  return { ...base, ...d }
}
// a conveyor ship from when all were alike, and brought you what waited on their home planet
const hauler = ({ home, x = home, up, left, range = R.shipTank, owed = 0, hold, from = home }, auto) => ({
  ...craft('ship', x, auto), up: up ?? left > 0, range, owed, plan: { from: home, to: SHIP, what: 'any', mode: 'repeat' }, hold: hold ? { ...empty(), ...hold, from, to: SHIP } : null,
})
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
