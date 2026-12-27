// A simulated player goes through the whole progression, and prints when it got each thing. For seeing what a change
// in data.js does to the pace, and that nothing is out of reach.
//   npm run pace                        (4 hours at most, seed 1)
//   npm run pace -- --hours 8 --seed 3 --hands 0.3 --tune cost=2,growth=0.5
// hands: the share of the time it mows or sows by hand
import { createSim } from '../src/sim.js'
import { GRID, KEYS, SPECIES, PLANETS, RESEARCH, BUILD, DROPS, RULES } from '../src/data.js'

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
const docks = new Set() // the planets where it has built a conveyor ship: one on each it comes to
let printed = 0, dark = 0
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
// what it could still buy, the cheapest first
function wants() {
  const P = S.planets[S.at], list = [], next = PLANETS.find((_, p) => !S.planets[p])?.open.drops ?? {} // (it keeps the finds that the next planet asks for)
  for (const id in RESEARCH) {
    if (S.lab || S.research[id] >= RESEARCH[id].max || !sim.open(RESEARCH[id].needs)) continue
    const cost = sim.researchCost(id)
    if (!Object.entries(cost.drops).some(([k, n]) => S.drops[k] - n < next[k])) list.push([cost, () => sim.research(id)])
  }
  for (const [id, b] of Object.entries(BUILD)) {
    if (S.travel || !sim.open(b.needs) || sim.full(id)) continue
    const have = { mower: P?.bots.mower.length, sower: P?.bots.sower.length, ship: docks.has(S.at) ? 1 : 0 }[id]
    if (have >= ({ mower: 2 }[id] ?? 1)) continue
    list.push([sim.buildCost(id), () => sim.build(id) && (id !== 'ship' || docks.add(S.at))])
  }
  PLANETS.forEach((_, p) => { if (!S.planets[p] && sim.reachable(p)) list.push([sim.travelCost(p), () => sim.travel(p)]) })
  return list.sort((a, b) => a[0].energy - b[0].energy)
}
function decide() {
  for (const k of KEYS) if (!S.unlocked[k]) sim.unlock(k)
  const list = wants()
  for (const [, buy] of list) if (buy()) break
  // short of elements or a find for the next few things: it keeps the grass that has them for the extractor, and sows it
  const next = list.slice(0, 5), lacks = [...new Set(next.flatMap(([c]) => Object.entries(c.el ?? {}).filter(([e, n]) => S.el[e] < n).map(([e]) => e)))]
  const P = S.planets[S.at], sown = (k) => S.unlocked[k] && S.seeds[k] > 0 && k !== 'wild'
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
  const busy = (m) => S[m].reduce((t, b) => t + sim.secondsLeft(m, b), 0)
  for (const k of kept) if (S.grass[k] >= 1 && busy('extractor') < 20) sim.enqueue('extractor', k, 200)
  const fuel = KEYS.filter((k) => S.grass[k] >= 1 && !kept.has(k)).sort((a, b) => SPECIES[b].fuel / RULES.slow[SPECIES[b].rarity] - SPECIES[a].fuel / RULES.slow[SPECIES[a].rarity])
  for (const k of fuel) if (busy('furnace') < 10) sim.enqueue('furnace', k, 200)
  if (S.built.composter && S.grass.wild > 200 && busy('composter') < 5) sim.enqueue('composter', 'wild', 100)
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
  for (const l of S.log.filter((l) => l.key).slice(printed)) { console.log(`${time(l.t)}  ${l.text}`); printed++ }
  if (S.research && Object.keys(RESEARCH).every((id) => S.research[id] >= RESEARCH[id].max) && S.planets.every(Boolean) && KEYS.every((k) => S.unlocked[k])) { console.log(`${time(S.t)}  Everything reached`); break }
}
const left = [
  ...Object.keys(RESEARCH).filter((id) => S.research[id] < RESEARCH[id].max).map((id) => `${RESEARCH[id].name} ${S.research[id]}/${RESEARCH[id].max}`),
  ...PLANETS.filter((_, p) => !S.planets[p]).map((p) => p.name), ...KEYS.filter((k) => !S.unlocked[k]).map((k) => SPECIES[k].name),
]
const round = (o) => Object.entries(o).filter(([, n]) => Math.abs(n) >= 0.5).map(([k, n]) => `${k} ${Math.round(n)}`).join(', ') || 'none'
console.log(`\nAfter ${time(S.t)}: ${Math.round(S.energy)} energy, ${S.cutTotal} cells mown, ${dark} s without energy, ${trips} trips back`)
console.log(`Energy a second: ${round(S.rates)}\nElements: ${round(S.el)}\nRare finds: ${round(Object.fromEntries(Object.entries(S.drops).map(([k, n]) => [DROPS[k].name, n])))}`)
console.log(`Not reached: ${left.join(', ') || 'nothing'}`)
