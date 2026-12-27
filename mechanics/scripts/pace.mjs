// A simulated player goes through the whole progression, and prints when it got each thing. For seeing what a change
// in data.js does to the pace, and that nothing is out of reach.
//   npm run pace                        (4 hours at most, seed 1)
//   npm run pace -- --hours 8 --seed 3 --hands 0.3 --tune cost=2,growth=0.5
// hands: the share of the time it mows or sows by hand
import { createSim } from '../src/sim.js'
import { GRID, KEYS, SPECIES, PLANETS, RESEARCH, BUILD, BASE, SHIPS, DROPS, RULES } from '../src/data.js'

const arg = (name, or) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : process.argv[i + 1] }
const hours = +arg('hours', 4), hands = +arg('hands', 0.5), sim = createSim({ seed: +arg('seed', 1) }), { S } = sim
for (const pair of arg('tune', '').split(',').filter(Boolean)) {
  const [k, v] = pair.split('=')
  if (!(k in S.tune) || !(+v >= 0)) throw new Error(`--tune: ${pair}? Known: ${Object.keys(S.tune).join(', ')}`)
  S.tune[k] = +v
}
const PACE = 14 // cells a second, the hand's stroke
const time = (t) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(Math.floor(t) % 60).padStart(2, '0')}`

let trips = 0, zones = [], since = -1e9, at = -1
let printed = 0, last = '', dark = 0
const idle = PLANETS.map(() => 0) // the seconds that the bots of each planet had no energy
// each tool goes up and down the field on its own; the sowing follows the mowing
const path = () => ({ x: 0, y: 2, dir: 1 }), paths = { mow: path(), sow: path(), feed: path() }
function hand(tool, p) {
  for (let left = PACE; left > 0;) {
    const to = p.dir > 0 ? Math.min(GRID.w, p.x + left) : Math.max(0, p.x - left)
    tool(p.x, p.y, to, p.y)
    left -= Math.abs(to - p.x)
    p.x = to
    if (p.x === 0 || p.x === GRID.w) { p.dir = -p.dir; p.y = (p.y + 3) % GRID.h; left -= 3 }
  }
}
function sowZones(ax, ay, bx) {
  const mid = GRID.w / 2, [l, r] = [Math.min(ax, bx), Math.max(ax, bx)]
  const half = (a, b, crop) => { if (b > a && crop) { S.armed = crop; sim.sow(a, ay, b, ay) } }
  half(l, Math.min(r, mid - 2), zones[0])
  half(Math.max(l, mid + 2), r, zones[1])
  S.armed = 'wild' // where that left the ground bare
  sim.sow(ax, ay, bx, ay)
}
const spread = (...stroke) => { S.armed = 'fertilizer'; sim.sow(...stroke) }
// how many of each it wants on every planet, and of the ships in all
const ENOUGH = { mower: 2, sower: 2, furnace: 2, silo: 2, port: 2, array: 2 }
const fleet = () => ({ ship: S.planets.filter(Boolean).length, blitz: 1, tanker: 2, sailer: 1 })
// what it could still buy, the cheapest first
function wants() {
  const P = S.planets[S.at], list = [], next = PLANETS.find((_, p) => !S.planets[p])?.open.drops ?? {} // (it keeps the finds that the next planet asks for)
  for (const id in RESEARCH) {
    if (S.lab || S.research[id] >= RESEARCH[id].max || !sim.open(RESEARCH[id].needs)) continue
    const cost = sim.researchCost(id)
    if (!Object.entries(cost.drops).some(([k, n]) => S.drops[k] - n < next[k])) list.push([cost, () => sim.research(id)])
  }
  if (!S.travel) {
    for (const [id, b] of Object.entries(BUILD)) {
      if (!sim.open(b.needs) || sim.full(id)) continue
      const have = b.here ? P.bots[id].length : SHIPS[id] ? S.ships.filter((s) => s.kind === id).length : S.built[id]
      const enough = id === 'utility' ? ['furnace', 'extractor', 'composter'].reduce((n, m) => n + P.built[m], 0) : SHIPS[id] ? fleet()[id] : ENOUGH[id] ?? b.max
      if (have < enough) list.push([sim.buildCost(id), () => sim.build(id)])
    }
    for (const id in BASE) if (sim.open(BASE[id].needs) && P.built[id] < Math.min(BASE[id].max, ENOUGH[id] ?? 1)) list.push([sim.baseCost(id), () => sim.settle(id)])
  }
  PLANETS.forEach((_, p) => { if (!S.planets[p] && sim.reachable(p)) list.push([sim.travelCost(p), () => sim.travel(p)]) })
  return list.sort((a, b) => a[0].energy - b[0].energy)
}
// what it does with the store of the planet it is on: it takes along what the bots there do not use, and leaves them energy
function store(P, short) {
  const jobs = P.bots.utility, run = jobs.some((b) => b.to === 'furnace') && P.built.furnace
  for (const kind of ['drops', 'seeds', 'el']) sim.move(true, kind)
  if (P.built.furnace && S.research.biofuel && S.el.C > 300) sim.move(false, 'el', 'C', 100)
  for (const k of KEYS) sim.move(true, 'grass', k, P.grass[k] - (run ? 300 : 0))
  if (!P.bots.sower.length) sim.move(true, 'fertilizer')
  if (P.bots.sower.length && S.seeds[P.crop] > 500) sim.move(false, 'seeds', P.crop, Math.max(0, 1000 - P.seeds[P.crop]))
  const need = (run ? 0.3 : 0.9) * sim.capacity(S.at) - P.energy
  if (need > 0 && S.energy > 3000) sim.move(false, 'energy', undefined, Math.min(need, S.energy / 4))
  // the first utility bots keep the furnaces going, then the extractor and the composter
  const line = ['furnace', 'extractor', 'furnace', 'composter'].filter((m, i) => P.built[m] > (i === 2 ? 1 : 0))
  jobs.forEach((b, i) => Object.assign(b, { to: line[i % line.length] ?? 'furnace', grass: 'any' }))
  for (const b of jobs) if (b.to !== 'furnace') b.grass = b.to === 'composter' ? 'wild' : short ? KEYS.reduce((a, k) => ((SPECIES[k].el[short] ?? 0) * Math.sqrt(P.grass[k]) > (SPECIES[a].el[short] ?? 0) * Math.sqrt(P.grass[a]) ? k : a)) : 'any'
}
function decide() {
  for (const k of KEYS) if (!S.unlocked[k]) sim.unlock(k)
  const list = wants()
  for (const [, buy] of list) if (buy()) break
  // short of elements or a find for the next few things: it keeps the grass that has them for the extractor, and sows it
  const next = list.slice(0, 5), lacks = [...new Set(next.flatMap(([c]) => Object.entries(c.el ?? {}).filter(([e, n]) => S.el[e] < n).map(([e]) => e)))]
  const P = S.planets[S.at], sown = (k) => S.unlocked[k] && S.seeds[k] > 0 && k !== 'wild'
  if (P && !S.travel && S.t % 10 < 1) store(P, lacks[0])
  if (S.t % 60 < 1 && S.ships.length) sim.want(lacks[0] ?? 'any')
  const standing = new Set(P && !S.travel ? [...P.sp].filter((_, i) => P.g[i] >= 0).map((k) => KEYS[k]) : [])
  const kept = new Set()
  let crop = null
  if (S.built.extractor) for (const e of lacks) {
    const from = (k) => (SPECIES[k].el[e] ?? 0) * (P ? sim.growth(k, S.at) : 1)
    const best = KEYS.filter((k) => from(k) && (S.grass[k] > 1 || standing.has(k) || sown(k))).sort((a, b) => from(b) - from(a))
    if (best[0]) kept.add(best[0])
    crop ??= best.find(sown)
  }
  // it keeps both queues busy: what it is short of into the extractor, the richest of the rest into the furnace
  for (const k of kept) if (S.grass[k] >= 1 && sim.busy('extractor') < 20) sim.enqueue('extractor', k, 200)
  const fuel = KEYS.filter((k) => S.grass[k] >= 1 && !kept.has(k)).sort((a, b) => SPECIES[b].fuel / RULES.slow[SPECIES[b].rarity] - SPECIES[a].fuel / RULES.slow[SPECIES[a].rarity])
  for (const k of fuel) if (sim.busy('furnace') < 10) sim.enqueue('furnace', k, 200)
  if (S.built.composter && S.grass.wild > 200 && sim.busy('composter') < 5) sim.enqueue('composter', 'wild', 100)
  if (next.some(([c]) => c.drops?.fourleaf > S.drops.fourleaf) && sown('clover')) crop = 'clover'
  if (!P || S.travel) return
  // it has been short of something for a while: off to the planet whose own grasses have most of it
  if (S.t - since > 240 && at === S.at && list.length) {
    const [c] = list[0], short = Object.entries(c.el ?? {}).filter(([e, n]) => S.el[e] < n).map(([e]) => e)[0]
    const worth = (p) => !S.planets[p] ? -1 : c.drops?.fourleaf > S.drops.fourleaf ? (p === 0 ? 1 : 0)
      : c.drops?.frost > S.drops.frost ? (p === 3 ? 1 : 0) : c.drops?.bead > S.drops.bead ? (p === 4 ? 1 : 0)
      : short ? Math.max(...sim.natives[p].filter((k) => S.unlocked[k]).map((k) => (SPECIES[k].el[short] ?? 0) / SPECIES[k].grow), 0) : 0
    const to = PLANETS.map((_, p) => p).sort((a, b) => worth(b) - worth(a))[0]
    if (worth(to) > worth(S.at) && sim.travel(to)) { trips++; return }
  }
  const crops = KEYS.filter(sown).sort((a, b) => sim.growth(b, S.at) * SPECIES[b].fuel - sim.growth(a, S.at) * SPECIES[a].fuel)
  // the left half of the field is for what it is short of, the right half for energy; it changes its mind every few minutes
  if (S.t - since > 240 || at !== S.at || !sown(zones[0])) { zones = [crop ?? crops[0], crops[0]]; since = S.t; at = S.at }
  P.crop = zones[0] ?? P.crop
  P.feeding = true
}

while (S.t < hours * 3600) {
  decide()
  const busy = S.t % 20 < hands * 20
  if (busy && !S.travel) {
    if (S.t % 20 >= hands * 10) hand(sowZones, paths.sow) // half the time, as it takes a stroke to mow a cell and one to sow it
    else if (S.fertilizer >= 50 && S.t % 80 < 20) hand(spread, paths.feed)
    else hand(sim.mow, paths.mow)
  }
  for (let i = 0; i < 10; i++) sim.step(0.1)
  if (S.energy <= 0) dark++
  S.planets.forEach((P, p) => { if (P?.bots.mower.length && P.energy <= 0 && (p !== S.at || S.travel)) idle[p]++ })
  for (const l of S.log.filter((l) => l.key).slice(printed)) { if (l.text !== last) console.log(`${time(l.t)}  ${l.text}`); last = l.text; printed++ } // (many of the same in a row are one line)
  if (S.research && Object.keys(RESEARCH).every((id) => S.research[id] >= RESEARCH[id].max) && S.planets.every(Boolean) && KEYS.every((k) => S.unlocked[k])) { console.log(`${time(S.t)}  Everything reached`); break }
}
const left = [
  ...Object.keys(RESEARCH).filter((id) => S.research[id] < RESEARCH[id].max).map((id) => `${RESEARCH[id].name} ${S.research[id]}/${RESEARCH[id].max}`),
  ...PLANETS.filter((_, p) => !S.planets[p]).map((p) => p.name), ...KEYS.filter((k) => !S.unlocked[k]).map((k) => SPECIES[k].name),
]
const round = (o) => Object.entries(o).filter(([, n]) => Math.abs(n) >= 0.5).map(([k, n]) => `${k} ${Math.round(n)}`).join(', ') || 'none'
console.log(`\nAfter ${time(S.t)}: ${Math.round(S.energy)} energy, ${S.cutTotal} cells mown, ${dark} s without energy, ${trips} trips back`)
console.log(`Energy a second: ${round(S.rates)}\nElements: ${round(S.el)}\nRare finds: ${round(Object.fromEntries(Object.entries(S.drops).map(([k, n]) => [DROPS[k].name, n])))}`)
console.log(`Built: ${round(S.built)}`)
S.planets.forEach((P, p) => { if (P) console.log(`${PLANETS[p].name}: ${Math.round(P.energy)} energy of ${sim.capacity(p)}, ${idle[p]} s without; ${round(P.built)}; bots ${round(Object.fromEntries(Object.entries(P.bots).map(([k, b]) => [k, b.length])))}; energy a second ${round(P.rates)}`) })
console.log(`Not reached: ${left.join(', ') || 'nothing'}`)
