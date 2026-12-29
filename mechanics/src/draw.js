// What the drawings over the field are made of: flat shapes in the page's one ink, as text (SVG). ship.js, planet.js and map.js turn a run
// into pieces, and windows.js puts those on the page. A piece is { group, key, svg }: the group it is drawn in, a name of its own there, and
// how it looks. One that moves has its place too (at: [x, y]), and one that can be pointed at by itself the name of that part (part).
import { PLANETS } from './data.js'
import { GROUND } from './glyphs.js'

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
// a shape that is solid as far as something is full (0 to 1), from the left or from below
export function filled(shape, share, up = false) {
  const left = Math.round(100 - 100 * share)
  return left < 3 ? shape(INK) : left > 98 ? '' : shape({ ...INK, style: `clip-path: inset(${up ? `${left}% 0 0` : `0 ${left}% 0 0`})` })
}

// ---- planets, from afar --------------------------------------------------------------------------------------------------------
// what is seen on each: blades, waves, reeds, a flake, dunes, a crater. One without a look of its own has its number
const LOOKS = {
  meadow: 'M-4.5 5.5V-1M0 6.5V-6M4.5 5.5V-2.5', stream: 'M-7 -2.5q3.5 -4 7 0t7 0M-7 3.5q3.5 -4 7 0t7 0', marsh: 'M-3.5 3V-5M2.5 3V-6.5M-7 5.5H7', snow: 'M0 -6.5V6.5M-5.6 -3.2L5.6 3.2M-5.6 3.2L5.6 -3.2',
  dunes: 'M-7.5 1q4 -6 7.5 0q3.5 -6 7.5 0M-4 5.5H4', volcano: 'M-7 5L-2 -4H2L7 5M-2 -4L0 -1L2 -4',
  pink: 'M-7 3.5q3.5 -4 7 0t7 0M0 -7L3 -3.5L0 0L-3 -3.5Z', beach: 'M-7 4.5q3.5 -4 7 0t7 0M-4 -1a4 4 0 0 1 8 0', basalt: 'M-6 5.5V-1H-2V5.5M-2 -1V-6H2V5.5M2 -3H6V5.5',
  crag: 'M-7 5.5L-2.5 -2L1 5.5M4.5 5.5V-4.5M1.5 5.5V1', scree: 'M-7.5 5.5L-2 -5.5L1.5 1L3.5 -2L7.5 5.5', falls: 'M-7 -4H-1Q2 -4 2 -1V5.5M-1.5 0V5.5M-7 0H-5M4.5 5.5H7',
  mesa: 'M-7 5.5L-4.5 -3.5H4.5L7 5.5M-5.5 1H5.5', frost: 'M-7 5.5L0 -6L7 5.5M-3.5 0L-1 1.5L1 -0.5L3.5 0',
}
// its ring shows how full its energy store is. It is solid where you are, and faint before you have been there
export function globe({ S, capacity }, p, r = 13) {
  const P = S.planets[p], here = S.at === p, full = P ? Math.round(32 * Math.min(1, P.energy / capacity(p))) / 32 : 0, ink = here ? GROUND : P ? 'currentColor' : MUTED, k = r / 13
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
// what each kind looks like with n levels of bigger holds: its hull, what else there is, its flames as [x, y, half as wide, how long], and
// how far it reaches back and to the front. A sailer has no flame: it has sails
const KINDS = {
  ship: (n) => {
    const l = 17 + n, x = -7.75 - n / 2
    return { hull: `M${x} -5.5h${l}a5.5 5.5 0 0 1 0 11h${-l}z`, more: path(`M${x - 2} -3.2l-5 -2v10.4l5 -2z`), fires: [[x - 7, 0, 5, 10]], ends: [x - 7, x + l + 5.5] }
  },
  blitz: (n) => {
    const nose = 14 + n / 2, tail = -11 - n / 2
    return { hull: `M${nose} 0L-1 -4.5L${tail} -8.5L${tail + 4} 0L${tail} 8.5L-1 4.5Z`, more: '', fires: [[tail + 3, 0, 4, 17]], ends: [tail, nose] }
  },
  tanker: (n) => {
    const l = 24 + 1.5 * n, x = -l / 2 + 2
    return {
      hull: `M${x} -8.5h${l}a8.5 8.5 0 0 1 0 17h${-l}a8.5 8.5 0 0 1 0 -17z`, more: each(2, (i) => rect(x + (l * (i + 1)) / 3 - 0.9, -8.5, 1.8, 17)) + each(2, (i) => path(`M${x - 7.5} ${i * 9 - 6.1}l-4.5 -1.4v6l4.5 -1.4z`)),
      fires: [[x - 12, -4.5, 3, 7], [x - 12, 4.5, 3, 7]], ends: [x - 12, x + l + 8.5],
    }
  },
  sailer: (n) => {
    const l = 16 + n, x = -9 - n / 2, sail = (y) => each(3, (i) => rect(x + 1 + (i * (l - 1)) / 3, y, (l - 1) / 3 - 1.2, 5.5))
    return { hull: `M${x} -3h${l}l6 3l-6 3h${-l}z`, more: rect(x + l / 2 - 1, -10, 2, 20) + sail(-10) + sail(4.5), fires: [], ends: [x, x + l + 6] }
  },
}
export const BEAM = 20 // how high the highest of them is
const flame = (x, y, half, tip) => `M${x} ${y - half}L${tip} ${y}L${x} ${y + half}Z`
// how far one reaches back and to the front, with its flame while it flies
export function reach(kind, { shiphold, shipspeed }, up) {
  const { ends: [back, front], fires } = KINDS[kind](shiphold)
  return [up ? Math.min(back, ...fires.map(([x, , , long]) => x - long - shipspeed)) : back, front]
}
// load: how full it is, from 0 to 1; up: whether it flies; i: so that not all flames flicker together
export function craft(kind, { shiphold, shipspeed }, { load = 0, up = false, i = 0 } = {}) {
  const { hull, more, fires } = KINDS[kind](shiphold)
  return path(hull, { ...line(5, GROUND, GROUND), 'stroke-linejoin': 'round' }) // (keeps those that fly side by side apart)
    + (up && fires.length ? `<g class="burn" style="--i: ${i}">${fires.map(([x, y, half, long]) => path(flame(x, y, half, x - long - shipspeed), { fill: WARM }) + path(flame(x, y, half / 2, x - (long + shipspeed) / 2), SOFT)).join('')}</g>` : '')
    + path(hull, line(1.75, 'currentColor', GROUND)) + filled((o) => path(hull, o), Math.round(load * 20) / 20) + more
}
