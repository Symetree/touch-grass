// A planet's base, seen from above, for the Utilities window: the field with its bots, the store, the landing pad, and a lot for everything that
// can be built there, dashed until it is. And the words for all of it.
import { GRID, RULES as R, SPECIES, KEYS, PLANETS, ELEMENTS, DROPS, BASE } from './data.js'
import { GROUND, PALE, WARM, FAINT, DIM, INK, SOFT, SHELL, list, each, line, rect, path, dot, text, leaf, move, lively, filled, mill, craft, reach } from './draw.js'
import { num, rate, clock, total, many, and } from './format.js'
import { landed, size, specs } from './routes.js'
import { outline, glow } from './ship.js'

export const PLAN = [640, 340] // the size of the drawing
export const FIELD = [10, 22, GRID.w * 3, GRID.h * 3] // where the field is on it: that is painted cell by cell (ground)
const STORE = [216, 22, 60, 136], YARD = [218, 183], PAD = [10, 156, 192, 174] // the store, where utility bots stand, and the landing pad
const ROAD = [276, 134, 356, 24], OUT = 141, BACK = 152, DOOR = 292 // from the store past the machines, one lane each way
// for each building: the first lot, how far it is to the next one, how wide and high they are, and what they are called together
const LOTS = {
  array: [290, 18, 86, 78, 32, 'Solar arrays'], furnace: [290, 72, 40, 38, 54, 'Furnaces'], extractor: [420, 72, 40, 38, 54, 'Extractors'], composter: [550, 72, 40, 38, 54, 'Composters'],
  silo: [290, 184, 38, 36, 40, 'Fuel silos'], seedbank: [538, 184, 0, 92, 40, 'Seedbank'], port: [290, 248, 86, 78, 56, 'Docking ports'],
}
export const label = (id) => LOTS[id][5]

const DASHED = { ...line(1.5, FAINT), 'stroke-dasharray': '4 3' }
const marks = (n, y, o = SOFT, x = 4) => each(n, (i) => rect(x + i * 6, y, 4, 4, o)) // one for each level of an upgrade, under what it is for
const corners = (x, y, w, h, l) => `M${x} ${y + l}V${y}H${x + l}M${x + w - l} ${y}H${x + w}V${y + l}M${x + w} ${y + h - l}V${y + h}H${x + w - l}M${x + l} ${y + h}H${x}V${y + h - l}`

// whether a planet's machine has something to do, and what it needs for that
const full = (sim, p) => sim.S.planets[p].energy >= sim.capacity(p) - 0.01, low = (sim, p) => sim.S.planets[p].energy <= R.low * sim.capacity(p) + 0.01
const waits = { furnace: (sim, p) => full(sim, p) && 'there is no room for more energy', extractor: (sim, p) => low(sim, p) && `less than ${100 * R.low}% of the energy store is full`, composter: () => false }
const works = (sim, p, m) => sim.S.planets[p][m].length > 0 && !waits[m](sim, p)

// what stands on each lot
const LOOK = {
  furnace: (sim, p) => rect(5, 2, 28, 28, line(3)) + (works(sim, p, 'furnace') ? lively('fire', true, path('M19 7L27.5 24H10.5Z')) : '') + each(sim.S.research.furnace, (i) => rect(4.5 + i * 5, 37, 3, 12)),
  extractor: (sim, p) => path('M2 5H36L19 26Z') + lively('drips', works(sim, p, 'extractor'), each(3, (i) => dot(10 + i * 9, 34, 2.5))) + marks(sim.S.research.extractspeed, 43, INK, 2),
  composter: (sim, p) => move(19, 17, mill(sim.S.research, works(sim, p, 'composter')), ' scale(0.72)') + marks(sim.S.research.compostlast, 41) + each(sim.S.research.compostyield, (i) => dot(27 + i * 7, 43, 2.2)),
  silo: (sim, p) => dot(18, 16, 13.5, line(3)) + filled((o) => dot(18, 16, 10, o), sim.S.planets[p].energy / sim.capacity(p), true) + marks(sim.S.research.siloroom, 34),
  seedbank: (sim) => rect(2, 2, 88, 28, line(3)) + each(5, (i) => leaf(14 + i * 16, 16, 5, INK)) + marks(sim.S.research.seedluck, 35),
  port: (sim) => path(corners(2, 8, 74, 44, 11), line(2.5)) + dot(39, 30, 2.5, { fill: FAINT }) + each(sim.S.research.shipstop, (i) => rect(29 + i * 8, 0, 4, 9, SOFT)),
  array: (sim, p) => rect(2, 2, 74, 22, line(2.5)) + `<g opacity="${glow(sim, p).toFixed(1)}">${each(10, (i) => rect(6 + (i % 5) * 13.6, 5 + Math.floor(i / 5) * 8.5, 11, 6.5))}</g>` + marks(sim.S.research.solarpower, 28) + (sim.S.research.moonlight ? rect(38, 29, 38, 2, SOFT) : ''),
}
// a utility bot, going to the right, with one car, and one more for each time that they carry more
const hauler = ({ utilityload: n }, load) => rect(0, -4.5, 9, 9, SOFT) + each(n + 1, (i) => rect(-7 - i * 8, -3.5, 5.5, 7, load ? INK : line(1.5)))
const ship = (S, s, big) => {
  const [tail, nose] = reach(s.kind, S.research, false)
  return `<g transform="scale(${big})">${craft(s.kind, S.research, { load: s.hold ? size(s.hold) / specs(S, s.kind).hold : 0, i: S.ships.indexOf(s) })}</g>` + rect(tail * big, -14, (nose - tail) * big, 28, { class: 'hit' })
}

// at: the port that each conveyor ship was at the last time, where it stays while it is docked
export function plan(sim, p, at = new Map()) {
  const { S } = sim, P = S.planets[p], out = [], put = (group, key, svg, more) => out.push({ group, key, svg, ...more })
  if (!P) return out
  const { research: r } = S, here = landed(S, p), name = (group, x, y, t) => put(group, 'label', text(x, y, t, { class: 'label' }))
  name('field', FIELD[0], FIELD[1] - 6, 'Field')
  put('field', 'frame', rect(FIELD[0] - 1, FIELD[1] - 1, FIELD[2] + 2, FIELD[3] + 2, line(1.5)))
  for (const [kind, o] of [['mower', { fill: PALE, stroke: GROUND }], ['sower', { fill: GROUND, stroke: PALE, 'stroke-width': 1.3 }]]) {
    P.bots[kind].forEach((b, i) => { const { x, y } = sim.lane(b); put('field', `${kind}${i}`, rect(-1, 0, 5, 9, o), { at: [FIELD[0] + 3 * x, FIELD[1] + 3 * y] }) })
  }
  // the store has a tile for so much grass, and each eight more stand for ten times as much; as many of them light as there is rare grass in it
  const [x, y, w, h] = STORE, all = total(P.grass), tiles = Math.min(32, Math.round(8 * Math.log10(1 + all / 10)))
  const rare = [0, 1, 2].map((n) => KEYS.reduce((t, k) => t + (SPECIES[k].rarity <= n ? P.grass[k] : 0), 0) / all)
  name('store', x, y - 6, 'Store')
  put('store', 'walls', path(`M${x + w} ${ROAD[1]}V${y}H${x}V${y + h}H${x + w}`, SHELL))
  list(tiles, (i) => put('store', `tile${i}`, rect(x + 7 + (i % 4) * 12, 120 - Math.floor(i / 4) * 12, 10, 10, { fill: ['currentColor', WARM, PALE, PALE].find((_, n) => n === 3 || (i + 0.5) / tiles <= rare[n]) })))
  // the pad, with your ship on it while you are here, and what docks at that
  const [px, py, pw, ph] = PAD, mid = [px + pw / 2, py + ph / 2]
  name('pad', px, py - 6, here ? 'Your ship' : 'Landing pad')
  put('pad', 'pad', path(corners(px, py, pw, ph, 18), line(3)))
  if (here) put('pad', 'ship', `<g transform="translate(${mid[0]} ${mid[1]}) scale(0.3) translate(-360 -130)">${outline(S, line(8, 'currentColor', GROUND))}</g>`)
  else put('pad', 'free', dot(mid[0], mid[1], 34, DASHED))
  // the lots, and the ships at the ports. Those that wait stand below
  for (const id in LOTS) {
    const [x, y, , w, h, all] = LOTS[id], n = P.built[id]
    if (!n && !sim.open(BASE[id].needs)) continue
    name(id, x, y - 6, all)
    list(BASE[id].max, (i) => put(id, `${i < n ? id : 'lot'}${i}`, move(lot(id, i), y, i < n ? LOOK[id](sim, p) : rect(2, 2, w - 4, (id === 'port' ? h : 30) - 2, DASHED))))
  }
  const docked = S.ships.filter((s) => s.berth && s.x === p), free = list(P.built.port, (i) => i)
  for (const s of at.keys()) if (!docked.includes(s)) at.delete(s)
  for (const s of docked) if (s.berth === 'port') { if (free.includes(at.get(s))) free.splice(free.indexOf(at.get(s)), 1); else at.delete(s) }
  for (const s of docked) if (s.berth === 'port' && !at.has(s) && free.length) at.set(s, free.shift())
  const stand = (s, at, big) => { const i = S.ships.indexOf(s); put('ships', `ship${i}`, ship(S, s, big), { at, part: `flight-${i}` }) }
  docked.filter((s) => s.berth === 'ship').forEach((s, i) => stand(s, [mid[0] + 60, mid[1] + (i ? 34 : -34)], 1))
  for (const [s, i] of at) stand(s, [lot('port', i) + 39, LOTS.port[1] + 30], 1.35)
  const wait = S.ships.filter((s) => !s.up && !s.berth && s.x === p), room = wait.length > 6 ? 5 : 6
  wait.slice(0, room).forEach((s, i) => stand(s, [312 + i * 56, 324], 1))
  if (wait.length > room) put('ships', 'more', text(312 + room * 56, 329, `+${wait.length - room}`, { fill: 'currentColor' }))
  // the road, and the utility bots on it, one behind the other. Those that have nothing to do stand in the yard, and those there is no room for yet
  if (r.furnaces) put('road', 'road', rect(...ROAD, { fill: DIM }))
  const { utility } = P.bots, spots = utility.length > 8 ? 7 : 8, tail = 7 + 8 * r.utilityload
  const stay = (b, i) => { if (i < spots) put('bots', `bot${i}`, hauler(r, b.load), { at: [YARD[0] + 45, YARD[1] + 7 + i * 18] }) }
  if (r.utilities) {
    name('utility', YARD[0] - 2, YARD[1] - 7, 'Utility bots')
    list(Math.max(1, Math.min(spots, utility.length)), (i) => put('utility', `spot${i}`, rect(YARD[0], YARD[1] + i * 18, 56, 14, utility.length ? line(1, FAINT) : DASHED)))
    if (utility.length > spots) put('utility', 'more', text(YARD[0] + 28, YARD[1] + spots * 18 + 11, `+${utility.length - spots}`, { fill: 'currentColor' }))
  }
  const away = [[], []] // (those that take grass to a machine, and those that come back; by how far they are, counted the way they go)
  utility.forEach((b, i) => {
    const far = lot(b.to, i % Math.max(1, P.built[b.to])) + 19 - DOOR
    if (b.x || b.load) away[+(b.x >= 0.5)].push({ b, i, x: b.x < 0.5 ? DOOR + far * b.x * 2 : -DOOR - far * (2 - b.x * 2) })
    else stay(b, i)
  })
  away.forEach((all, back) => {
    const least = tail + (back ? -ROAD[0] - ROAD[2] : STORE[0] + 4) // (its last car is still on the road, or in the store)
    let next = Infinity
    for (const { b, i, x } of all.sort((a, b) => b.x - a.x)) {
      const to = Math.min(x, next - tail - 11)
      if (to < least && next < Infinity) { stay(b, i); continue }
      next = Math.max(to, least)
      put('bots', `bot${i}`, `<g transform="scale(${back ? -1 : 1} 1)">${hauler(r, b.load)}</g>`, { at: [back ? -next : next, back ? BACK : OUT] })
    }
  })
  return out
}
const lot = (id, i) => LOTS[id][0] + i * LOTS[id][2]

// the field, a pixel for each cell: dark where it is bare, and brighter the further the grass has grown, in the shade of how rare it is
const shade = (hex, share) => [1, 3, 5].reduce((all, i, n) => { const [a, b] = [GROUND, hex].map((c) => parseInt(c.slice(i, i + 2), 16)); return all | (Math.round(a + (b - a) * share) << (8 * n)) }, 0xff000000) >>> 0
const STEPS = 6, SHADES = ['#ff7236', WARM, PALE, PALE].map((c) => list(STEPS + 1, (n) => shade(c, n === STEPS ? 0.9 : 0.14 + (0.4 * n) / STEPS)))
export function ground({ sp, g }, pixels) { // (a Uint32Array over the bytes of an image)
  const bare = shade(GROUND, 1)
  for (let i = 0; i < g.length; i++) pixels[i] = g[i] < 0 ? bare : SHADES[SPECIES[KEYS[sp[i]]].rarity][g[i] >= 1 ? STEPS : Math.floor(g[i] * STEPS)]
  return pixels
}

// ---- the words ---------------------------------------------------------------------------------------------------------------
const WORK = { furnace: 'Burning', extractor: 'Working on', composter: 'Composting' }
export const things = (o, names) => Object.entries(o).filter(([k, n]) => names[k] && n >= 1).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${num(n)} ${names[k].name}`)
// what the machines of one kind on a planet are at
export function doing(sim, p, m) {
  const P = sim.S.planets[p], b = P[m][0]
  if (!P.built[m]) return 'None built yet'
  if (!b) return `Nothing queued.${sim.S.research.utilities ? ' Utility bots bring what you choose' : ''}`
  const wait = waits[m](sim, p)
  return wait ? `Waiting, because ${wait}` : `${WORK[m]} ${SPECIES[b.key].name}, ${num(Math.ceil(b.n - b.done))} left. All done in ${clock(sim.busy(m, P))}`
}
// what a utility bot is at
const MACHINE = { furnace: 'furnace', extractor: 'extractor', composter: 'composter' }
export function errand(sim, p, b) {
  const P = sim.S.planets[p], what = b.grass === 'any' ? 'grass' : SPECIES[b.grass].name
  if (b.load) return `Taking ${num(b.load.n)} ${SPECIES[b.load.key].name} there`
  if (b.x) return 'On its way back'
  if (!P.built[b.to]) return `There is no ${MACHINE[b.to]} here yet`
  if (!(b.grass === 'any' ? KEYS.some((k) => P.grass[k] >= 1) : P.grass[b.grass] >= 1)) return `Waiting for ${what} in the store`
  return 'Waiting, enough is queued'
}
const ABOUT = {
  field: (sim, p, P) => {
    const { mower, sower } = P.bots, n = mower.length + sower.length, kinds = and([mower.length && `${mower.length} mowing`, sower.length && `${sower.length} sowing`].filter(Boolean))
    const { S } = sim, sows = !sower.length ? '' : P.crop ? `Sowing ${SPECIES[P.crop].name}${P.feeding && S.research.botfeed ? ' with fertilizer' : ''}. ` : 'Nothing set to sow. '
    return [`Field, ${n ? `${kinds} bot${n === 1 ? '' : 's'}` : 'no bots'}`, !n ? (S.research.bots ? 'Bots mow it into the store here' : 'Research mowing bots first') : P.energy < 0.05 && !landed(S, p) ? 'Not enough energy for the bots' : `${sows}They take ${(n * R.botUse * S.tune.bots).toFixed(1)} energy a second`, !S.research.bots ? ['Research', 'bots'] : sower.length ? ['Utilities', 'sower'] : ['Build', 'mower']]
  },
  store: (sim, p, P) => {
    const all = [...things(P.grass, SPECIES), ...things(P.el, ELEMENTS), P.fertilizer >= 1 ? `${num(P.fertilizer)} fertilizer` : '', total(P.seeds) >= 1 ? many(total(P.seeds), 'seed') : '', ...things(P.drops, DROPS)].filter(Boolean)
    return ['Store', all.length ? all.slice(0, 6).join(', ') + (all.length > 6 ? ' and more' : '') : 'Empty. Bots bring what they mow here', ['Utilities', 'store']]
  },
  utility: (sim, p, { bots: { utility } }) => [many(utility.length, 'utility bot'), utility.length ? and(utility.slice(0, 4).map((b) => `${b.grass === 'any' ? 'any grass' : SPECIES[b.grass].name} to the ${MACHINE[b.to]}`)) + (utility.length > 4 ? ' and more' : '') : 'They carry grass to the machines here', [utility.length ? 'Utilities' : 'Build', 'utility']],
  furnace: (sim, p, P) => [, doing(sim, p, 'furnace') + (works(sim, p, 'furnace') ? `. ${rate((P.rates.Furnace ?? 0) + (P.rates.Biofuel ?? 0))} energy a second` : '')],
  extractor: (sim, p) => [, doing(sim, p, 'extractor')],
  composter: (sim, p) => [, doing(sim, p, 'composter')],
  silo: (sim, p, P) => [, `${num(P.energy)} of ${num(sim.capacity(p))} energy stored here`],
  seedbank: (sim, p, P) => ['Seedbank', P.built.seedbank ? `Full-grown grass gives a second seed ${Math.round(100 * sim.seedChance(P))}% of the time` : 'Not built yet'],
  port: ({ S }, p, P) => [, P.built.port ? `${S.ships.filter((s) => s.berth === 'port' && s.x === p).length} taken by conveyor ships` : 'Conveyor ships cannot load or unload here without one'],
  array: (sim, p, P) => [, P.built.array ? `${rate(P.rates['Solar arrays'] ?? 0)} energy a second` : 'None built yet'],
}
// what is said about a part of planet p, and the tab and row that a click on it opens: where a machine is set once there is one, or else where it is built
export function about(sim, p, id) {
  const { S } = sim, P = S.planets[p]
  if (id === 'pad') return landed(S, p) ? { name: 'Your ship', more: 'Beside the plan you choose what it takes along and what it leaves here', to: ['Ship'] } : { name: 'Landing pad', more: S.travel && S.at === p ? `You land in ${clock(S.travel.left)}` : `You are on ${PLANETS[S.at].name}. Things can only be built where you are`, to: ['Planets', p] }
  const [name = `${label(id)}, ${P.built[id]} of ${BASE[id].max}`, more, to = [WORK[id] && P.built[id] ? 'Utilities' : 'Build', id]] = ABOUT[id](sim, p, P)
  return { name, more, to }
}
