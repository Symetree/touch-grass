// What the drawings over the field are made of: flat shapes in the page's one ink, as text (SVG). ship.js, planet.js and map.js turn a run
// into pieces, and windows.js puts those on the page. A piece is { group, key, svg }: the group it is drawn in, a name of its own there, and
// how it looks. One that moves has its place too (at: [x, y], and big: how much larger), one with a gauge how full that is (full: 0 to 1), and one
// that can be pointed at by itself the name of that part (part).
import { PLANETS, RULES as R } from './data.js'
import { GROUND } from './glyphs.js'
import { landed, helpers, haul, size, specs, source } from './routes.js'

export { GROUND }
export const PALE = '#fff1e8', WARM = '#ffb08a', FAINT = '#6b4433', MUTED = '#b8714f', DIM = '#3a2a22'
export const list = (n, f) => Array.from({ length: n }, (_, i) => f(i))
export const each = (n, f) => list(n, f).join('')
const round = (n) => +n.toFixed(2)
const at = (o) => Object.entries(o).map(([k, v]) => ` ${k}="${typeof v === 'number' ? round(v) : v}"`).join('')
export const INK = { fill: 'currentColor' }, SOFT = { fill: PALE }
export const line = (width = 4, stroke = 'currentColor', fill = 'none') => ({ fill, stroke, 'stroke-width': width })
export const SHELL = line(4, 'currentColor', GROUND)
export const rect = (x, y, width, height, o = INK) => `<rect${at({ x, y, width, height, ...o })}/>`
export const path = (d, o = INK) => `<path${at({ d, ...o })}/>`
export const dot = (cx, cy, r, o = INK) => `<circle${at({ cx, cy, r, ...o })}/>`
export const text = (x, y, t, o = {}) => `<text${at({ x, y, ...o })}>${t}</text>`
export const move = (x, y, svg, more = '') => `<g transform="translate(${round(x)} ${round(y)})${more}">${svg}</g>`
export const lively = (name, on, svg) => `<g class="${name}${on ? ' on' : ''}">${svg}</g>` // (style.css has how these move while they are on)
export const leaf = (x, y, s, o) => { const p = (dx, dy) => `${round(x + dx * s)} ${round(y + dy * s)}`; return path(`M${p(-1, 1)}C${p(-1, -0.6)} ${p(-0.2, -1)} ${p(1, -1)}C${p(1, 0.2)} ${p(0.6, 1)} ${p(-1, 1)}Z`, o) }
// what upgrades add to a machine, the same on your ship as on planets: squares or bars for how fast it is, dots for how much it gets out of a grass, dashes
// for how little that takes. n: the levels, from x on, so far apart
export const squares = (n, x, y, gap = 6, o = SOFT) => each(n, (i) => rect(x + i * gap, y, 4, 4, o))
export const dots = (n, x, y, gap = 7, r = 2, o = SOFT) => each(n, (i) => dot(x + i * gap, y, r, o))
export const dashes = (n, x, y, gap = 10, o = SOFT) => each(n, (i) => rect(x + i * gap, y, gap - 3, 2, o))
// a shape that is solid as far as its piece is full. from: the side it fills from, 'left', 'right' or 'below' (style.css has how)
export const gauge = (shape, from = 'left') => shape({ ...INK, class: `full ${from}` })

// ---- planets, from afar --------------------------------------------------------------------------------------------------------
// what is seen on each: blades, waves, reeds, a flake, dunes, a crater. One without a look of its own has its number
export const LOOKS = {
  meadow: 'M-4.5 5.5V-1M0 6.5V-6M4.5 5.5V-2.5', stream: 'M-7 -2.5q3.5 -4 7 0t7 0M-7 3.5q3.5 -4 7 0t7 0', marsh: 'M-3.5 3V-5M2.5 3V-6.5M-7 5.5H7', snow: 'M0 -6.5V6.5M-5.6 -3.2L5.6 3.2M-5.6 3.2L5.6 -3.2',
  dunes: 'M-7.5 1q4 -6 7.5 0q3.5 -6 7.5 0M-4 5.5H4', volcano: 'M-7 5L-2 -4H2L7 5M-2 -4L0 -1L2 -4',
  pink: 'M-7 3.5q3.5 -4 7 0t7 0M0 -7L3 -3.5L0 0L-3 -3.5Z', beach: 'M-7 4.5q3.5 -4 7 0t7 0M-4 -1a4 4 0 0 1 8 0', basalt: 'M-6 5.5V-1H-2V5.5M-2 -1V-6H2V5.5M2 -3H6V5.5',
  crag: 'M-7 5.5L-2.5 -2L1 5.5M4.5 5.5V-4.5M1.5 5.5V1', scree: 'M-7.5 5.5L-2 -5.5L1.5 1L3.5 -2L7.5 5.5', falls: 'M-7 -4H-1Q2 -4 2 -1V5.5M-1.5 0V5.5M-7 0H-5M4.5 5.5H7',
  mesa: 'M-7 5.5L-4.5 -3.5H4.5L7 5.5M-5.5 1H5.5', frost: 'M-7 5.5L0 -6L7 5.5M-3.5 0L-1 1.5L1 -0.5L3.5 0',
}
// its ring shows how full its energy store is. It is solid where you are, and faint before you have been there
export function globe({ S, capacity }, p, r = 13) {
  const P = S.planets[p], here = landed(S, p), full = P ? Math.round(32 * Math.min(1, P.energy / capacity(p))) / 32 : 0, ink = here ? GROUND : P ? 'currentColor' : MUTED, k = r / 13
  const arc = () => { const a = full * 2 * Math.PI; return path(`M0 ${-r}A${r} ${r} 0 ${full > 0.5 ? 1 : 0} 1 ${round(Math.sin(a) * r)} ${round(-Math.cos(a) * r)}`, line(3 * k)) }
  return dot(0, 0, r, line(3 * k, FAINT, GROUND)) + (here ? dot(0, 0, r - 3.5 * k, { ...INK, 'data-here': '' }) : '') + (full === 1 ? dot(0, 0, r, line(3 * k)) : full ? arc() : '')
    + (LOOKS[PLANETS[p].key] ? path(LOOKS[PLANETS[p].key], { ...line(2, ink), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: `scale(${round(k)})` }) : text(0, 4.5, p + 1, { fill: ink }))
}

// ---- machines, around their middle: the same on your ship and on planets --------------------------------------------------------
// a composter: a ring with a notch, by which it is seen to turn, halfway between the first two blades. One blade for each level of its speed
export function mill({ compostspeed: n }, on) {
  const rim = (deg) => `${(13 * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(-13 * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`, notch = 180 / (n || 4)
  return lively('blades', on, path(`M${rim(notch + 21)}A13 13 0 1 1 ${rim(notch - 21)}`, SHELL) + each(n, (i) => `<rect x="-2.5" y="-24" width="5" height="6" fill="currentColor" transform="rotate(${round((i * 360) / n)})"/>`))
}

// ---- conveyor ships, flying to the right, around their middle ---------------------------------------------------------------------
// One look for each kind, the same wherever it is seen, small on its way and large in a dock. All that it can do by now is part of its shape: how long the
// hull is shows its hold, how wide its nozzles are and how long its flames its engines, pale rings on the nozzles its thrusters, pale dots at the
// stern its tanks, and a pale leaf that it burns grass. The rest is what only this kind has.
// hull; from: the stern, where its nozzles begin, as [x, y, how long, half as wide at the end]; more: what stands out from the hull; on: what lies on it; dots:
// where the first of its tanks is, and how far it is to the next in both directions; leaf: where that is; bow: where it ends
const KINDS = {
  // cargo pods along both sides, and a pale bar at the bow for each hatch
  ship: ({ shiphold, shipspeed, haulpods, haulhatch }) => {
    const l = 17 + 1.1 * shiphold, x = -l / 2 + 0.5
    return {
      hull: `M${x} -5h${l}a5 5 0 0 1 0 10h${-l}z`, nozzles: [[x, 0, 6.5, 3 + 0.5 * shipspeed]], bow: x + l + 5, dots: [x + 2.6, 3.2, 2.1], leaf: x + 9,
      more: sides(haulpods, (i, y) => rect(x + 0.5 + i * (l / 2), y < 0 ? -9.2 : 6.2, l / 2 - 1.2, 3)), on: bars(haulhatch, x + l + 1.4, 2.7),
    }
  },
  // boosters at the tips of its wings, with flames of their own, and slots in its wings, for a lighter frame
  blitz: ({ shiphold, shipspeed, blitzburn: n, blitzlight }) => {
    const nose = 13.5 + 0.6 * shiphold, tail = -9.5 - 0.4 * shiphold, long = n ? 3 + 1.7 * n : 0
    return {
      hull: `M${nose} 0L-1 -4.4L${tail} -8.6L${tail + 4} 0L${tail} 8.6L-1 4.4Z`, nozzles: [[tail + 4, 0, 4.5, 2 + 0.4 * shipspeed]], bow: nose, dots: [-3.2, 3, 1.6], leaf: 3.6,
      more: n ? sides(2, (_, y) => rect(tail - 1.5, y * 8.6 - 1.3, long, 2.6)) : '', fires: n ? [[tail - 1.5, -8.6, 1.3, 3 + 1.5 * n], [tail - 1.5, 8.6, 1.3, 3 + 1.5 * n]] : [], back: n ? tail - 1.5 : tail,
      on: sides(blitzlight, (i, y) => path(i ? `M${tail + 5} ${y * 2.9}L-2.5 ${y * 2.9}` : `M${tail + 2} ${y * 6.2}L-3.6 ${y * 4.6}`, line(1.3, FAINT))),
    }
  },
  // more tanks along both sides, and a pale bar at the bow for each pump
  tanker: ({ shiphold, shipspeed, tanktrail, tankpump }) => {
    const l = 18 + 1.3 * shiphold, x = -l / 2 + 2.5, half = l / 2 + 2
    return {
      hull: `M${x} -7h${l}a7 7 0 0 1 0 14h${-l}a7 7 0 0 1 0 -14z`, nozzles: [-3.4, 3.4].map((y) => [x - 5.6, y, 5, 1.7 + 0.25 * shipspeed]), bow: x + l + 7, dots: [x - 1.5, 3.3, 2.4], leaf: x + 6,
      more: sides(tanktrail, (i, y) => rect(x - 2 + i * half, y < 0 ? -11.4 : 8.2, half - 1.2, 3.2, { ...INK, rx: 1.6 })), on: rect(x + l / 2 - 0.6, -6.6, 1.2, 13.2, { fill: FAINT }) + bars(tankpump, x + l + 3, 3.6),
    }
  },
  // it has sails instead of nozzles, and fins at the stern. The sails turn pale with sun catchers
  sailer: ({ shiphold, shipspeed, sailwide, sailcells }) => {
    const l = 17 + 1.1 * shiphold, x = -l / 2 - 1.5, top = 6.8 + 0.9 * sailwide, fin = 1.6 + 0.6 * shipspeed
    return {
      hull: `M${x} -2.6h${l}l5.5 2.6l-5.5 2.6h${-l}z`, nozzles: [], bow: x + l + 5.5, back: x - 1.5 - 0.35 * shipspeed,
      more: sides(2, (_, y) => path(`M${x + 4} ${y * 2.2}H${x}L${x - 1.5 - 0.35 * shipspeed} ${y * (2.6 + fin)}h1.8z`)) + rect(x + l / 2 - 0.7, -top, 1.4, 2 * top)
        + sides(6, (i, y) => rect(x + 1.2 + (i * (l - 1)) / 3, y < 0 ? -top : 3.8, (l - 1) / 3 - 1.1, top - 3.8, i < sailcells ? SOFT : INK)), on: '',
    }
  },
}
const sides = (n, f) => each(n, (i) => f(i >> 1, i % 2 ? 1 : -1)) // so many of a thing, above and below in turn, from the stern on
const bars = (n, x, half) => each(n, (i) => rect(x - 1.2 - i * 2.5, -half, 1.2, 2 * half, SOFT))
export const BEAM = 23 // how high the highest of them is
const flame = (x, y, half, tip) => `M${round(x)} ${round(y - half)}L${round(tip)} ${round(y)}L${round(x)} ${round(y + half)}Z`
const fires = ({ nozzles, fires = [] }, { shipspeed }) => [...nozzles.map(([x, y, long, end]) => [x - long, y, end - 0.6, (nozzles.length > 1 ? 6 : 8) + shipspeed]), ...fires]
export const flames = (kind, r) => fires(KINDS[kind](r), r)
// how far one reaches back and to the front, with its flame while it flies
export function reach(kind, r, up) {
  const k = KINDS[kind](r), back = Math.min(k.back ?? 0, ...k.nozzles.map(([x, , long]) => x - long))
  return [up ? Math.min(back, ...fires(k, r).map(([x, , , long]) => x - long)) : back, k.bow]
}
// It is solid as far as its piece is full. up: whether it flies; i: so that not all flames flicker together; from: the end that fills first
export function craft(kind, r, { up = false, i = 0, from = 'left' } = {}) {
  const k = KINDS[kind](r), { hull, nozzles, more, on, dots, leaf: at } = k
  return path(hull, { ...line(5, GROUND, GROUND), 'stroke-linejoin': 'round' }) // (keeps those that fly side by side apart)
    + (up && fires(k, r).length ? `<g class="burn" style="--i: ${i}">${fires(k, r).map(([x, y, half, long]) => path(flame(x, y, half, x - long), { fill: WARM }) + path(flame(x, y, half / 2, x - long / 2), SOFT)).join('')}</g>` : '')
    + nozzles.map(([x, y, long, end]) => path(`M${round(x)} ${round(y - 1.6)}L${round(x - long)} ${round(y - end)}V${round(y + end)}L${round(x)} ${round(y + 1.6)}Z`)
      + each(r.shipfuel, (n) => { const d = 0.4 + (n * (long - 0.8)) / 5, half = end - ((end - 1.6) * d) / long; return rect(x - long + d, y - half, (long - 0.8) / 5 - 0.4, 2 * half, SOFT) })).join('')
    + more + path(hull, line(1.6, 'currentColor', GROUND)) + gauge((o) => path(hull, o), from) + on
    + (nozzles.length ? each(r.shiptank, (n) => dot(dots[0] + (n >> 1) * dots[1], (n % 2 ? 1 : -1) * dots[2], 1.05, SOFT)) + (r.shipburn ? leaf(at, 0, 1.9, SOFT) : '') : '')
}
// only the outline of one, dashed, where there is room for it
export const berth = (r) => path(KINDS.ship(r).hull, { ...line(0.9), 'stroke-dasharray': '1.8 1.4', opacity: 0.6 })
// how full its hold is, with what bots are just handing over, and its tank
export const load = (S, s) => (!s.hold ? 0 : (size(s.hold) + helpers(S, s).reduce((n, b) => n + (b.load && b.x >= 1 && b.job.task !== 'fuel' ? size(b.load) * (b.job.task === 'load' ? b.x - 1 : 2 - b.x) : 0), 0)) / specs(S, s.kind).hold)
export const tank = (S, s) => Math.max(0, Math.min(1, s.fuel / specs(S, s.kind).tank))

// ---- docks -------------------------------------------------------------------------------------------------------------------------
export const LIFT = 4 // the seconds in which a ship is seen to leave its dock, and to come in again
// the conveyor ships at an end with so many docks, and those just coming or going: [{ s, i, n: its dock there, out: how far out it is, 0 to 1 }].
// kept: the dock that each was at the last time, where it stays
export function moored(sim, end, docks, kept) {
  const { ships } = sim.S
  const all = sim.flights().flatMap((f) => {
    const s = ships[f.i], mine = kept.get(s)?.end === end, going = f.up && mine && f.gone < LIFT
    if (!f.up ? f.dock === end : going || (f.dock === end && f.left < LIFT)) return [{ s, i: f.i, up: going, out: f.up ? ((going ? f.gone : f.left) / LIFT) ** 2 : 0 }]
    if (mine) kept.delete(s)
    return []
  })
  const free = list(docks, (n) => n).filter((n) => !all.some(({ s }) => kept.get(s)?.end === end && kept.get(s).n === n))
  return all.map((o) => {
    if (kept.get(o.s)?.end !== end) kept.set(o.s, { end, n: free.shift() ?? 0 })
    return { ...o, n: kept.get(o.s).n }
  })
}

// ---- bots ----------------------------------------------------------------------------------------------------------------------------
// a charging pod, around its middle, with a bar for how full the battery of its bot is as far below it, which is pale once that has to charge. While it does, its
// frame is pale too, and energy runs into the bar as fuel does into the tank of a ship. mark: whose it is, seen while that is out
export function pod(x, y, b, home, mark = '', bar = 6.5) {
  const on = home && b.charge < R.battery - 1
  return rect(x - 13, y - 5, 26, 10, line(1, on ? PALE : FAINT, 'transparent')) + mark + rect(x - 13, y + bar, 26, 2, { fill: FAINT }) + (on ? flow(`M${x - 13} ${y + bar + 1}h26`, 'fuel') : '') + gauge((o) => rect(x - 13, y + bar, 26, 2, b.low ? { ...o, ...SOFT } : o))
}
// a mowing or a sowing bot off the field, as they look there: the blade before its cab, solid for mowing
export const tug = (mows, left) => `<g transform="scale(${left ? -1 : 1} 1)">${rect(-9.5, -6.5, 17, 13, { fill: GROUND })}${rect(-8, -3.5, 7, 7)}${rect(0.5, -5, 4.5, 10, mows ? SOFT : line(1.3, PALE))}</g>`
// a utility bot going to the right, around its middle: its cab, and a car that is as full as its piece, longer with each time that they carry more
export const LONG = ({ utilityload: n }) => 17 + 2 * n
export const cart = (r, back) => { const l = LONG(r) / 2, car = (o) => rect(-l + 0.75, -4, 2 * l - 10, 8, o); return `<g transform="scale(${back ? -1 : 1} 1)">${rect(-l - 1.5, -6.5, 2 * l + 3, 13, { fill: GROUND })}${car(line(1.5))}${gauge(car)}${rect(l - 8, -5, 8, 10, SOFT)}</g>` }
// (a quarter for any load at all, as most are small while the machines have enough to do)
export const carries = (S, b) => (b.load && b.x >= 0 ? (0.25 + (0.75 * size(b.load)) / haul(S)) * (b.x < 1 || b.x >= 2 || b.job.task === 'fuel' ? 1 : b.job.task === 'load' ? 2 - b.x : b.x - 1) : 0)
// where each utility bot at an end is seen, and whether it faces to the left. A trip is made of stretches from place to place, and each begins where the bot was seen
// last. home(i): its pod; place(what, i): the store, a machine and so on; beside(ship, n, i): place n of those by a conveyor ship, which are taken in this order(task);
// way(a, b): the points it goes along. kept: the stretch that each is on, as for ships
export function driving({ ships }, o, kept, { home, place, beside, order, way }) {
  const bots = o.bots.utility, there = ({ job }) => job?.to === 'ships'
  return bots.map((b, i) => {
    const { job, x, at } = b, part = job ? Math.floor(x) : +(at === 'pod'), still = part === 1
    let now = kept.get(b)
    if (now?.job !== job || now.part !== part) {
      const was = now
      now = { job, part, from: was?.at ?? (at === 'pod' || typeof at !== 'string' ? home(i) : place(at, i)) }
      if (there(b)) now.spot = (was?.job === job || at === job.i ? was?.spot : null) ?? order(job.task).find((n) => !bots.some((c) => c !== b && there(c) && c.job.i === job.i && kept.get(c)?.job === c.job && kept.get(c).spot === n)) ?? 0
      now.to = !job ? home(i) : part === -1 || part === 2 ? place(source(o, b.load), i) : there(b) ? beside(ships[job.i], now.spot, i) : place(job.to, i)
      now.left = still ? !!job && !!was?.left : now.to[0] < now.from[0]
      kept.set(b, now)
    }
    now.at = !still ? along(way(now.from, now.to), x - part) : job ? now.to : home(i)
    return now
  })
}
// where it is on a way from point to point, once it has gone so much of it (0 to 1)
export function along(points, share) {
  const long = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]))
  let d = share * long.reduce((a, b) => a + b, 0)
  for (let i = 0; i < long.length; i++) {
    if (d <= long[i] && long[i]) { const [[a, b], [x, y]] = [points[i], points[i + 1]], u = d / long[i]; return [a + (x - a) * u, b + (y - b) * u] }
    d -= long[i]
  }
  return points.at(-1)
}
// what goes from bots to a ship or back while they work on it, as moving pieces along a line: 'in', 'out', or 'fuel'
export const flow = (d, how) => path(d, { ...line(how === 'fuel' ? 2.5 : 6, how === 'fuel' ? PALE : 'currentColor'), class: `flow ${how}` })
export const flows = (S, s) => [...new Set(helpers(S, s).filter((b) => b.x >= 1).map((b) => ({ load: 'in', unload: 'out', fuel: 'fuel' })[b.job.task]))]
