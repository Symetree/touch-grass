// A planet's base, seen from above, for the Utilities window: the store, a lot for everything that can be built there, dashed until it is, along the road that
// its bots drive on, the pods that those charge in, the docking ports with the conveyor ships in them, and the landing pad. And the words for all of it.
import { RULES as R, SPECIES, KEYS, PLANETS, ELEMENTS, DROPS, BUILD, BASE } from './data.js'
import { GROUND, PALE, WARM, FAINT, DIM, INK, SOFT, SHELL, LIFT, list, each, line, rect, path, dot, text, leaf, move, lively, squares, dots, gauge, mill, craft, reach, load, tank, moored, cart, carries, along, flow, flows, pod, tug, driving } from './draw.js'
import { num, rate, clock, total, many, and, first } from './format.js'
import { SHIP, place, landed, specs, serving, space } from './routes.js'
import { outline, glow } from './ship.js'

export const PLAN = [640, 353] // the size of the drawing
const STORE = [8, 37, 84, 119], ROAD = [8, 160, 624, 24], PAD = [8, 217, 84, 118]
const OUT = 166, BACK = 178, WAIT = 190.5, SPOT = 28 // the lanes of the road, to the right and to the left, and along it the pods, each with so much room, or less if there are too many
const PIPE = 99, GATE = ROAD[0] + ROAD[2] - 8 // where on the road utility bots get energy from the fuel silos, and where mowing and sowing bots come from the field
// for each building: the first lot, how far it is to the next one, how wide and high they are, what they are called together, and how much larger they are drawn
const LOTS = {
  silo: [104, 20, 40, 38, 44, 'Fuel silos', 1], array: [356, 20, 69, 67, 44, 'Solar arrays', 1],
  furnace: [104, 83, 56, 54, 73, 'Furnaces', 1.35], extractor: [280, 83, 56, 54, 73, 'Extractors', 1.35], composter: [456, 83, 56, 54, 73, 'Composters', 1.35], seedbank: [576, 83, 0, 56, 73, 'Seedbank', 1],
  port: [104, 201, 88, 84, 134, 'Docking ports', 1],
}
export const label = (id) => LOTS[id][5]
const RAMP = 42, ROOM = 90 // how far down in its port a conveyor ship begins, and how long it can be there

const DASHED = { ...line(1.5, FAINT), 'stroke-dasharray': '4 3' }
const corners = (x, y, w, h, l) => `M${x} ${y + l}V${y}H${x + l}M${x + w - l} ${y}H${x + w}V${y + l}M${x + w} ${y + h - l}V${y + h}H${x + w - l}M${x + l} ${y + h}H${x}V${y + h - l}`

// the grasses that the store has no room for, and whether there is none for what a machine would make of any grass there
const crammed = (sim, p) => KEYS.filter((k) => sim.S.planets[p].grass[k] > sim.limit(p, 'grass') - sim.yields())
const stuck = (sim, p, m) => { const P = sim.S.planets[p], some = P[m].length ? [P[m][0].key] : KEYS.filter((k) => P.grass[k] >= 1); return some.length > 0 && some.every((k) => !space(sim.S, P, m, k)) }
// whether a planet's machine has something to do, and what it needs for that
const full = (sim, p) => sim.S.planets[p].energy >= sim.capacity(p) - 0.01, low = (sim, p) => sim.S.planets[p].energy <= R.low * sim.capacity(p) + 0.01
const waits = {
  furnace: (sim, p) => full(sim, p) && 'there is no room for more energy',
  extractor: (sim, p) => (stuck(sim, p, 'extractor') ? 'there is no room for more of these elements' : low(sim, p) && `less than ${100 * R.low}% of the energy store is full`),
  composter: (sim, p) => stuck(sim, p, 'composter') && 'there is no room for more fertilizer',
}
const works = (sim, p, m) => sim.S.planets[p][m].length > 0 && !waits[m](sim, p)

// what stands on each lot. The marks for upgrades are those that machines on your ship have too. Silos: a third of the ring turns pale with each level of heat
// recovery. The seedbank: the more room it has, the more leaves
const third = (i) => { const at = (deg) => `${(19 + 15.5 * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(18 - 15.5 * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`; return path(`M${at(120 * i + 6)}A15.5 15.5 0 0 1 ${at(120 * i + 114)}`, line(3, PALE)) }
const LOOK = {
  furnace: (sim, p) => rect(5, 2, 28, 28, line(3)) + (works(sim, p, 'furnace') ? lively('fire', true, path('M19 7L27.5 24H10.5Z')) : '') + dots(sim.S.research.furnaceheat, 6, 35.8, 6.5, 1.7) + each(sim.S.research.furnace, (i) => rect(4.5 + i * 5, 40, 3, 10)),
  extractor: (sim, p) => path('M2 5H36L19 26Z') + each(sim.S.research.extractuse, (i) => rect(2, 9 + i * 4.5, 34, 1.7, { fill: GROUND })) + lively('drips', works(sim, p, 'extractor'), each(3, (i) => dot(10 + i * 9, 32, 2.5)))
    + squares(sim.S.research.extractspeed, 2, 39, 6, INK) + dots(sim.S.research.extractyield, 5, 48, 7),
  composter: (sim, p) => move(19, 17, mill(sim.S.research, works(sim, p, 'composter')), ' scale(0.72)') + squares(sim.S.research.compostlast, 2, 38) + dots(sim.S.research.compostyield, 24, 40, 6) + each(sim.S.research.compostpower, (i) => leaf(6 + i * 8.5, 48, 2.6, SOFT)),
  silo: (sim) => dot(19, 18, 15.5, line(3)) + each(sim.S.research.siloheat, third) + gauge((o) => dot(19, 18, 12, o), 'below') + squares(sim.S.research.siloroom, 4, 38),
  seedbank: (sim) => rect(2, 2, 52, 54, line(3)) + each(4 + sim.S.research.seedroom, (i) => leaf(13 + (i % 3) * 15, 44 - Math.floor(i / 3) * 15, 5, INK)) + squares(sim.S.research.seedluck, 4, 62),
  port: (sim) => path(corners(2, 2, 80, 130, 14), line(2.5)) + each(sim.S.research.shipstop, (i) => rect(57 + i * 8, 28, 4, 8, SOFT)) + dots(sim.S.research.portpump, 20, 32, 6.5, 2.3),
  array: (sim, p) => rect(2, 2, 63, 32, line(2.5)) + `<g opacity="${glow(sim, p).toFixed(1)}">${each(15, (i) => rect(6 + (i % 5) * 11.4, 5.5 + Math.floor(i / 5) * 9, 9.4, 7))}</g>` + squares(sim.S.research.solarpower, 4, 38) + dots(sim.S.research.cloudcells, 34, 40) + (sim.S.research.moonlight ? rect(47, 39, 18, 2, SOFT) : ''),
}
const lot = (id, i) => LOTS[id][0] + i * LOTS[id][2]
const wide = (id) => LOTS[id][3] / 2

// kept: where each conveyor ship and each bot was the last time, for it to stay in its dock and to go on along its way (the page keeps that, for all planets)
export function plan(sim, p, kept = new Map()) {
  const { S } = sim, P = S.planets[p], out = [], put = (group, key, svg, more) => out.push({ group, key, svg, ...more })
  if (!P) return out
  const { research: r } = S, name = (group, x, y, t, o) => put(group, 'label', text(x, y, t, { class: 'label', ...o }))
  // how many bots there are on the field, a mark for each kind as they look there
  name('field', STORE[0], 14, 'Field')
  if (r.bots) put('field', 'mower', rect(47, 3, 5, 13, SOFT) + text(56, 14, P.bots.mower.length, { class: 'label' }))
  if (r.sowers) put('field', 'sower', rect(72.5, 3.5, 4, 12, line(1.3, PALE)) + text(81, 14, P.bots.sower.length, { class: 'label' }))
  // the store: until it is built the grass there is heaped up in its place. With it a mark over that for each time that it got larger, and its door is shut while there
  // is no room in it for some grass. A tile stands for so much grass, and each six more for ten times as much; as many of them light as there is rare grass
  const [x, y, w, h] = STORE, all = total(P.grass), tiles = Math.min(24, Math.round(6 * Math.log10(1 + all / 10))), room = sim.open(BASE.store.needs) || P.built.store
  const rare = [0, 1, 2].map((n) => KEYS.reduce((t, k) => t + (SPECIES[k].rarity <= n ? P.grass[k] : 0), 0) / all)
  name('store', x, y - 6, room ? 'Store' : 'Heap')
  if (P.built.store) put('store', 'store0', path(`M${x + 26} ${y + h}H${x}V${y}H${x + w}V${y + h}H${x + w - 26}`, { ...SHELL, fill: 'none' }) + squares(r.storeroom, x + 10, y + 9, 15) + (crammed(sim, p).length ? rect(x + 29, y + h - 1.5, w - 58, 3, SOFT) : ''))
  else if (room) put('store', 'lot0', rect(x + 1, y + 1, w - 2, h - 2, DASHED))
  list(tiles, (i) => put('store', `tile${i}`, rect(x + 7.5 + (i % 4) * 18, y + h - 19 - Math.floor(i / 4) * 15.5, 15, 13, { fill: ['currentColor', WARM, PALE, PALE].find((_, n) => n === 3 || (i + 0.5) / tiles <= rare[n]) })))

  // the lots. The names of what stands above the road are over them, and under those below it
  const under = (id) => LOTS[id][1] > ROAD[1]
  for (const id in LOTS) {
    const [x, y, , w, h, all, big] = LOTS[id], n = P.built[id]
    if (!n && !sim.open(BASE[id].needs)) continue
    if (id === 'seedbank') name(id, x + w, y - 6, all, { style: 'text-anchor: end' }) // (at the very edge, where there is no room for a longer name)
    else name(id, x, under(id) ? y + h + 12 : y - 6, all)
    list(BASE[id].max, (i) => put(id, `${i < n ? id : 'lot'}${i}`, move(lot(id, i), y, i < n ? LOOK[id](sim, p) : rect(2 / big, 2 / big, (w - 4) / big, (h - 4) / big, DASHED), big === 1 ? '' : ` scale(${big})`), id === 'silo' && i < n ? { full: P.energy / sim.capacity(p) } : {}))
  }
  if (P.built.silo) put('silo', 'pipe', path(`M${lot('silo', 0) + 4} 38H${PIPE}V157`, line(2.5)) + rect(PIPE - 3.5, 155, 7, 4))

  // the conveyor ships stand nose down in their ports, for them to fill from below, like silos. They back in, and leave downwards
  const slide = (out) => 200 * out
  const stand = (all, large, at) => {
    for (const { s, i, n, up, out } of all) {
      const ends = reach(s.kind, r, false), big = large ?? Math.min(2.2, ROOM / (ends[1] - ends[0])), [tail, nose] = ends.map((v) => v * big), [x, y] = at(n, tail)
      put('ships', `ship${i}`, `<g transform="rotate(90) scale(${big})">${craft(s.kind, r, { up, i, from: 'right' })}</g>${rect(-10 * big, tail, 20 * big, nose - tail, { class: 'hit' })}`, { at: [x, y + slide(out)], big: 1 + out / 4, full: load(S, s), part: `flight-${i}` })
    }
  }
  const [px, py] = LOTS.port, docked = moored(sim, p, P.built.port, kept)
  stand(docked, null, (n, tail) => [lot('port', n) + wide('port'), py + RAMP - tail])
  // beside each how full its tank is, and what bots are just loading, unloading or refuelling. An empty port that is kept for a ship on its way has a light on
  for (const { s, n, out } of docked) if (!out) {
    const x = lot('port', n), line1 = (x, y0, y1) => `M${x} ${y0}V${y1}`
    if (specs(S, s.kind).fuel) put('port', `tank${n}`, rect(x + 8, py + RAMP, 9, 84, line(1.5)) + gauge((o) => rect(x + 10.25, py + RAMP + 2.25, 4.5, 79.5, o), 'below'), { full: tank(S, s) })
    for (const how of flows(S, s)) put('port', `${how}${n}`, flow(how === 'fuel' ? line1(x + 12.5, py + 24, py + RAMP) : how === 'in' ? line1(x + wide('port'), py + 24, py + RAMP + 3) : line1(x + wide('port'), py + RAMP + 3, py + 24), how))
  }
  const empty = list(P.built.port, (n) => n).filter((n) => !docked.some((o) => o.n === n)), coming = S.ships.reduce((n, s) => n + (s.up && s.dock === p), 0) - docked.reduce((n, o) => n + (o.s.up && !o.up), 0)
  empty.forEach((n, i) => put('port', `light${n}`, dot(lot('port', n) + wide('port'), py + 80, 3.5, { fill: i < coming ? WARM : FAINT })))

  // the pad, with your ship on it while you are here, and those that are docked at that
  const [ax, ay, aw, ah] = PAD, mid = [ax + aw / 2, ay + ah / 2], t = S.travel
  const away = !t ? (S.at === p ? 0 : null) : p === t.from && t.time - t.left < LIFT ? ((t.time - t.left) / LIFT) ** 2 : p === S.at && t.left < LIFT ? (t.left / LIFT) ** 2 : null
  name('pad', ax, ay + ah + 12, away === null ? 'Landing pad' : 'Your ship')
  put('pad', 'pad', path(corners(ax, ay, aw, ah, 18), line(3)))
  if (away === null) put('pad', 'free', dot(mid[0], mid[1], 30, DASHED))
  else {
    put('pad', 'ship', `<g transform="rotate(90) scale(0.19) translate(-364 -134)">${outline(S, line(11, 'currentColor', GROUND))}</g>`, { at: [mid[0], mid[1] + slide(away)], big: 1 + away / 4 })
    stand(moored(sim, SHIP, R.berths, kept), 0.6, (n) => [mid[0] + (n ? -18 : 18), mid[1] + 38 + slide(away)])
  }

  // the road, and along it a pod for every bot: from the left on for utility bots, and up to the gate for those that mow and sow. All of them are in view
  const { mower, sower, utility } = P.bots, field = [...mower, ...sower], gap = Math.min(SPOT, (ROAD[2] - SPOT) / Math.max(1, field.length + utility.length - 1)), home = (i) => [ROAD[0] + SPOT / 2 + gap * i, WAIT]
  const way = (a, b) => { const y = b[0] < a[0] ? BACK : OUT; return [a, [a[0], y], [b[0], y], b] }
  if (r.bots || r.furnaces || r.ports) put('road', 'road', rect(...ROAD, { fill: DIM }))
  if (r.bots) {
    put('road', 'gate', rect(ROAD[0] + ROAD[2] - 3, ROAD[1], 3, ROAD[3], SOFT))
    const all = r.utilities ? 'utility' : 'pods'
    name(all, ROAD[0], PAD[1] - 7, 'Charging pods')
    if (!field.length && !utility.length) put(all, 'spot0', rect(home(0)[0] - 13, WAIT - 5, 26, 10, DASHED))
  }
  field.forEach((b, i) => {
    const mows = i < mower.length, key = mows ? `mower${i}` : `sower${i - mower.length}`, x = ROAD[0] + ROAD[2] - SPOT / 2 - gap * (field.length - 1 - i), mark = rect(x + 0.5, WAIT - 3.5, 4.5, 7, mows ? { fill: FAINT } : line(1, FAINT))
    put('pods', `pod-${key}`, pod(x, WAIT, b, b.pod === 1, mark), { full: b.charge / R.battery })
    // (they are seen here only while they are off the field, and get smaller at the gate)
    if (b.pod) put('tugs', key, tug(mows, b.home && b.pod < 1), { at: along(b.home ? way([GATE, BACK], [x, WAIT]) : way([x, WAIT], [GATE, OUT]), b.home ? b.pod : 1 - b.pod), big: Math.min(1, 6 * b.pod) })
  })
  // utility bots fetch a load at the store, the fuel silos or the seedbank, and bring it to a machine or to a place at a ship's port, or the other way
  utility.forEach((b, i) => put('utility', `spot${i}`, pod(...home(i), b, b.at === 'pod' && !b.job), { full: b.charge / R.battery }))
  driving(S, P, kept, {
    home, way, order: (task) => (task === 'fuel' ? [0, 3, 1, 4, 2, 5] : [1, 2, 4, 5, 3, 0]),
    place: (what, i) => [what === 'store' ? STORE[0] + STORE[2] / 2 : what === 'silo' ? PIPE : lot(what, i % Math.max(1, P.built[what])) + wide(what), OUT],
    beside: (s, n) => { const dock = kept.get(s); return dock?.end === p ? [lot('port', dock.n) + 16 + 26 * (n % 3), py + 9 + 12 * Math.floor(n / 3)] : [PLAN[0] / 2, OUT] },
  }).forEach(({ at, left }, i) => put('bots', `bot${i}`, cart(r, left), { at, full: carries(S, utility[i]) }))
  return out
}

// ---- the words ---------------------------------------------------------------------------------------------------------------
const WORK = { furnace: 'Burning', extractor: 'Working on', composter: 'Composting' }
// most: how much there is room for
export const things = (o, names, most = Infinity) => Object.entries(o).filter(([k, n]) => names[k] && n >= 1).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${num(n)} ${names[k].name}${n > most - 5 ? ' (full)' : ''}`)
const roomy = (n) => (n === Infinity ? 'endless room' : `room for ${num(n)}`)
// what a stock or a load is made of
export function goods({ energy, fertilizer, grass, el, seeds, drops }) {
  const n = total(seeds)
  return [energy >= 1 ? `${num(energy)} energy` : '', ...things(grass, SPECIES), ...things(el, ELEMENTS), fertilizer >= 1 ? `${num(fertilizer)} fertilizer` : '', n >= 1 ? many(Math.floor(n), 'seed') : '', ...things(drops, DROPS)].filter(Boolean)
}
// what the machines of one kind on a planet are at
export function doing(sim, p, m) {
  const P = sim.S.planets[p], b = P[m][0]
  if (!P.built[m]) return 'None built yet'
  if (!b && stuck(sim, p, m)) return `Waiting, because ${waits[m](sim, p)}`
  if (!b) return `Nothing queued.${sim.S.research.utilities ? ' Utility bots bring what you choose' : ''}`
  const wait = waits[m](sim, p)
  return wait ? `Waiting, because ${wait}` : `${WORK[m]} ${SPECIES[b.key].name}, ${num(Math.ceil(b.n - b.done))} left. All done in ${clock(sim.busy(m, P))}`
}
// how many of some bots are at work, and how many are in their pods, or on their way there
const out = (b) => ('at' in b ? !!b.job : !b.home)
export const busy = (bots) => and([[bots.filter(out).length, 'at work'], [bots.filter((b) => !out(b) && b.low).length, 'charging'], [bots.filter((b) => !out(b) && !b.low).length, 'waiting']].filter(([n]) => n).map(([n, what]) => `${n} ${what}`))
const dry = (S, end) => place(S, end).energy < 1 && !landed(S, end) // (where you are, your ship gives what is missing)
// what a utility bot is at, on a planet or on your ship (end)
const MACHINE = { furnace: 'furnace', extractor: 'extractor', composter: 'composter' }, TASK = { unload: 'Unloading', load: 'Loading', fuel: 'Refuelling' }
export function errand(sim, end, b) {
  const { S } = sim, o = place(S, end), own = end === SHIP
  if (b.job) {
    const { to, i, task } = b.job, some = b.load && (goods(b.load).join(', ') || 'a little'), goal = to === 'ships' ? `${BUILD[S.ships[i].kind].name.toLowerCase()} ${i + 1}` : `the ${MACHINE[to]}`
    if (b.x < 0) return `Fetching ${some} for ${goal}`
    if (b.x < 1) return some ? `Taking ${some} to ${goal}` : `On its way to ${goal}`
    return b.x < 2 ? `${TASK[task]} ${goal}` : task === 'unload' ? `Bringing ${some} from ${goal}` : `Bringing ${some} back`
  }
  if (b.low) return b.at === 'pod' ? `Charging, ${Math.floor((100 * b.charge) / R.battery)}% so far${dry(S, end) ? '. There is no energy, so its pod makes a little itself' : ''}` : 'On its way to its pod to charge'
  const grass = KEYS.some((k) => o.grass[k] >= 1), where = own ? 'on your ship' : 'in the store'
  if (b.auto && o.favour !== 'save') return grass ? 'Waiting: the machines have enough to do, and no conveyor ship needs it' : `Waiting for grass ${where}, or for a conveyor ship that needs it`
  if (b.auto || b.to === 'ships') return 'Waiting for a conveyor ship that needs it'
  if (!sim.count(b.to, o)) return `There is no ${MACHINE[b.to]} ${own ? 'on your ship' : 'here'} yet`
  if (!(b.grass === 'any' ? grass : o.grass[b.grass] >= 1)) return `Waiting for ${b.grass === 'any' ? 'grass' : SPECIES[b.grass].name} ${where}`
  return 'Waiting, enough is queued'
}
// what all of them at an end do, in short
export const FAVOURS = { furnace: 'energy first', extractor: 'elements first', composter: 'fertilizer first', save: 'saving the grass' }
export function crew(S, end) {
  const { bots: { utility }, favour } = place(S, end)
  return [['auto', `on auto${favour ? `, ${FAVOURS[favour]}` : ''}`], ['furnace', 'for the furnaces'], ['extractor', 'for the extractors'], ['composter', 'for the composters'], ['ships', 'for conveyor ships']]
    .map(([t, say]) => [utility.filter((b) => (b.auto ? 'auto' : b.to) === t).length, say]).filter(([n]) => n).map(([n, say]) => `${n} ${say}`).join('; ')
}
const ABOUT = {
  field: (sim, p, P) => {
    const { mower, sower } = P.bots, n = mower.length + sower.length, kinds = and([mower.length && `${mower.length} mowing`, sower.length && `${sower.length} sowing`].filter(Boolean))
    const { S } = sim, sows = !sower.length ? '' : `Sowing ${P.crop ? SPECIES[P.crop].name : 'what grew there'}${P.feeding && S.research.botfeed ? ' with fertilizer' : ''}. `, full = mower.length ? KEYS.filter((k) => P.full[k] && P.sp.includes(KEYS.indexOf(k))) : []
    return [`Field, ${n ? `${kinds} bot${n === 1 ? '' : 's'}` : 'no bots'}`, !n ? (S.research.bots ? 'Bots mow it into the store here' : 'Research mowing bots first') : `${sows}${full.length ? `There is no room for more ${and(full.map((k) => SPECIES[k].name))} nor its seed, so that is left standing. ` : ''}${busy([...mower, ...sower])}`, !S.research.bots ? ['Research', 'bots'] : sower.length ? ['Utilities', 'sower'] : ['Build', 'mower']]
  },
  store: (sim, p, P) => {
    const all = goods({ ...P, energy: 0 }), most = sim.limit(p, 'grass'), there = P.built.store, open = sim.open(BASE.store.needs)
    return [`${there || open ? 'Store' : 'Heap'}, ${there || !open ? `${roomy(most)}${most === Infinity ? '' : ' of each'}` : 'not built yet'}`,
      (all.length ? all.slice(0, 6).join(', ') + (all.length > 6 ? ' and more' : '') : 'Empty. Bots bring what they mow here') + (there || !open ? '' : `. Without a store there is ${roomy(most)} of each`), there || !open ? ['Utilities', 'store'] : ['Build', 'store']]
  },
  utility: ({ S }, p, { bots: { utility } }) => [many(utility.length, 'utility bot'), utility.length ? `${busy(utility)}. ${first(crew(S, p))}` : 'They carry grass to the machines here, and load, unload and refuel conveyor ships', [utility.length ? 'Utilities' : 'Build', 'utility']],
  pods: (sim, p, P) => {
    const all = [...P.bots.mower, ...P.bots.sower]
    return ['Pods of the mowing and sowing bots', `${busy(all) || 'No bots yet'}. ${dry(sim.S, p) ? 'There is no energy here, so the pods only make a little themselves' : `A full battery lasts for ${clock(R.battery / sim.botUse())} of work`}`, ABOUT.field(sim, p, P)[2]]
  },
  furnace: (sim, p, P) => [, doing(sim, p, 'furnace') + (works(sim, p, 'furnace') ? `. ${rate((P.rates.Furnace ?? 0) + (P.rates.Biofuel ?? 0))} energy a second` : '')],
  extractor: (sim, p) => [, doing(sim, p, 'extractor')],
  composter: (sim, p) => [, doing(sim, p, 'composter')],
  silo: (sim, p, P) => [, `${num(P.energy)} of ${num(sim.capacity(p))} energy stored here`],
  seedbank: (sim, p, P) => { const room = roomy(sim.limit(p, 'seeds')) + (sim.limit(p, 'seeds') === Infinity ? '' : ' of each seed'); return ['Seedbank', P.built.seedbank ? `${first(room)}. Full-grown grass gives a second one ${Math.round(100 * sim.seedChance(P))}% of the time` : `Not built yet. Without it there is ${room}`] },
  port: ({ S }, p, P) => {
    const [here, coming] = [false, true].map((up) => S.ships.filter((s) => s.dock === p && s.up === up).length)
    return [, !P.built.port ? 'Conveyor ships cannot dock here without one' : `${here} taken${coming ? `, ${coming} kept for ships on their way` : ''}${serving(S, p) || !(here + coming) ? '' : '. No utility bot here loads, unloads or refuels ships'}`]
  },
  array: (sim, p, P) => [, P.built.array ? `${rate(P.rates['Solar arrays'] ?? 0)} energy a second` : 'None built yet'],
}
// what is said about a part of planet p, and the tab and row that a click on it opens: where a machine is set once there is one, or else where it is built
export function about(sim, p, id) {
  const { S } = sim, P = S.planets[p]
  if (id === 'pad') return landed(S, p) ? { name: 'Your ship', more: 'Beside the plan you choose what it takes along and what it leaves here', to: ['Ship'] } : { name: 'Landing pad', more: S.travel && S.at === p ? `You land in ${clock(S.travel.left)}` : `You are on ${PLANETS[S.at].name}. Things can only be built where you are`, to: ['Planets', p] }
  const [name = `${label(id)}, ${P.built[id]} of ${BASE[id].max}`, more, to = [WORK[id] && P.built[id] ? 'Utilities' : 'Build', id]] = ABOUT[id](sim, p, P)
  return { name, more, to }
}
