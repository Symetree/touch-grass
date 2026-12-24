import * as THREE from 'three'
import { tfbm, tnoise } from './fields.js'

// The Exotic Dunes: the plan of the map. A nearly flat plain of peach sand, with formations of rust-red rock standing in
// it, and a shimmering mineral that the wind has dropped among them and drawn out into long tongues over the open sand.
// Here is where everything stands and lies, in numbers; formations.js makes and draws the rocks, and the shaders read the
// plan (exoPlan) for the land, the mineral and the grass.
//
// The map is composed, not strewn: the game's camera only turns round the middle, so what stands round it is a fixed
// set of views. Groups of tall rocks stand every sixty degrees or so with open sand between them. It is laid out with
// rocks the camera can look over from every side (tallest); then some of the tall ones are grown (highest), so that those at
// the back run out of the top of the view.

export const EXO_LAND = [233.9, 611.3] // (where in the noise its land lies)
export const PLAN = { size: 52, n: 520 } // the plan's window round the middle (m), its points across
export const EXO_W = [0.9063078, 0.4226183] // the way the wind blows here (25 degrees, as P.wind.dirDeg)
const TAU = Math.PI * 2, WIND = Math.atan2(EXO_W[1], EXO_W[0])
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// ---- the land ----------------------------------------------------------------------------------------
// the ground itself: soft swells, and long low ridges along the wind (as exoBase in shaders.js; p: world + EXO_LAND)
export function exoBase(px, pz) {
  const a = px * EXO_W[0] + pz * EXO_W[1], b = -px * EXO_W[1] + pz * EXO_W[0]
  return (tfbm(px * 0.08 + 4, pz * 0.08 + 9) - 0.5) * 0.5 + (tnoise(a * 0.1 + 31, b * 0.36 + 7) - 0.5) * 0.12
}
// the plan at world (x, z), one of its four numbers: each point weighs on the nine round it, so nothing in it has an edge
// (as exoPlan in shaders.js)
let plan = null
export function planAt(x, z, ch) {
  if (!plan) return 0
  const n = PLAN.n, u = ((x + PLAN.size / 2) / PLAN.size) * n - 0.5, v = ((z + PLAN.size / 2) / PLAN.size) * n - 0.5
  const i = Math.floor(u + 0.5), j = Math.floor(v + 0.5), f = u - i, g = v - j
  if (i < 1 || j < 1 || i > n - 2 || j > n - 2) return 0
  const wx = [0.5 * (0.5 - f) * (0.5 - f), 0.75 - f * f, 0.5 * (0.5 + f) * (0.5 + f)], wz = [0.5 * (0.5 - g) * (0.5 - g), 0.75 - g * g, 0.5 * (0.5 + g) * (0.5 + g)]
  let s = 0
  for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) s += wx[a] * wz[b] * plan[((j + b - 1) * n + i + a - 1) * 4 + ch]
  return s
}
export const exoH = (x, z) => exoBase(x + EXO_LAND[0], z + EXO_LAND[1]) + planAt(x, z, 0)
// how well grass grows at world (x, z) (0..1): in tussocks, where the plan has hold for it
export function exoVeg(x, z) {
  const dens = planAt(x, z, 2), t0 = 0.73 - 0.36 * dens
  return sstep(t0, t0 + 0.07, tfbm((x + EXO_LAND[0]) * 1.25 + 5, (z + EXO_LAND[1]) * 1.25 + 11)) * sstep(0.04, 0.2, dens)
}

// ---- the rocks ---------------------------------------------------------------------------------------
// Their kinds (the shapes: formations.js), each with how long and how wide it is for its height: half its length down its
// long back, half its width across it
export const KIND = { monolith: 0, tower: 1, wedge: 2, whale: 3, stump: 4, fin: 5, block: 6, round: 7, long: 8, slab: 9, cobble: 10, pebble: 11, shard: 12 }
export const GIANTS = 6 // (the first so many are the tall ones)
const BUILD = [[0.42, 0.36], [0.36, 0.34], [0.92, 0.6], [1.35, 0.85], [0.5, 0.46], [0.74, 0.36], [0.98, 0.82], [1.05, 0.95], [1.4, 0.8], [2.0, 1.4], [1.15, 0.95], [1.2, 1.0], [1.3, 0.75]]
// How tall one may be laid out r m from the middle, to leave it in view wherever the camera stands
export const tallest = (r) => Math.min(3, Math.max(0.06, 0.68 * (r - 1.2)))

// Some of the tall ones are then grown, on a foot broader by only the root of that (so they stay as massive); the rest stay as they are, and
// by them the tall ones look it. They grow last, when everything has its place, so none of it moves. The lens is 0.625 r high where it
// passes over a spot r m out, and half a metre over the tops is as near as it comes: so high one can be and not hide the very middle.
// (What still comes before the middle of the picture is seen through: SEE in shaders.js)
export const highest = (r) => Math.max(0, 0.61 * r - 0.5)
const FAR = 1.7 // (how many times as tall those far out are grown, every other one)

// The ones placed by hand: [kind, x, z, height (m), turn off the wind (rad), length x, width x, how tall it is grown (m)]. The camera first stands to the
// south of the middle (+z) and looks north, with east (+x) on its right
const PLACED = [
  // to the left as the map opens: a tall one with a spur at its foot, a wedge that comes in from the side, a fin before them
  ['monolith', -3.6, -2.75, 2.1, 0.1],
  ['fin', -2.95, -1.55, 0.6, -0.25],
  ['wedge', -6.9, -0.75, 2.75, 0.12, 1, 1, 3.65],
  ['fin', -2.55, 0.35, 0.92, 0.05, 1, 1.15],
  ['stump', 0.35, -4.95, 1.32, -0.1],
  // boulders come down from there toward the middle
  ['block', -1.35, -1.75, 0.42, 0.2],
  ['long', 0.15, -2.75, 0.44, -0.12],
  ['round', 1.35, -2.35, 0.26, 0.4],
  ['round', -1.75, -0.75, 0.3, -0.3],
  ['round', -2.2, 1.65, 0.52, 0.05],
  ['long', -0.95, 2.2, 0.36, 0.3],
  ['block', -0.35, 2.95, 0.3, -0.2],
  ['stump', -3.75, 2.75, 1.0, 0.25, 1.2, 1.2],
  ['block', -4.3, 0.95, 0.55, 0.15],
  ['round', -3.95, -0.55, 0.42, -0.1],
  ['block', -5.0, -3.3, 0.6, 0.3],
  ['round', 1.55, -4.6, 0.36, 0.1],
  ['block', 2.75, -3.6, 0.28, -0.3],
  // north-east, far off: two lean together
  ['monolith', 6.3, -6.4, 2.7, -0.08, 1, 1, 4.9],
  ['tower', 7.75, -5.35, 1.95, 0.15],
  ['block', 5.2, -5.35, 0.62, 0.1],
  ['long', 6.95, -4.1, 0.42, -0.2],
  // and north, behind the first
  ['wedge', -6.4, -6.3, 2.9, 0.05],
  ['tower', -4.3, -8.9, 2.9, 0.1, 1, 1, 5.3],
  ['whale', 1.9, -10.4, 1.5, 0.1],
  ['stump', -1.0, -11.8, 2.3, -0.12],
  ['monolith', 9.3, -10.9, 3, 0.05, 1, 1, 5.8],
  // east: a gate of two giants
  ['monolith', 7.35, 1.05, 3, 0.02, 1, 1, 3.95],
  ['wedge', 6.5, 4.3, 2.35, -0.18, 1, 1, 4.1],
  ['block', 4.75, 2.15, 0.72, 0.2],
  ['round', 5.15, 0.05, 0.5, -0.2],
  ['long', 4.1, 3.55, 0.42, 0.1],
  ['tower', 9.4, 3.6, 2.7, 0.2, 1, 1, 5.5],
  // south: a long low back, and two behind it
  ['whale', 1.05, 6.5, 1.25, 0.08],
  ['block', 2.95, 5.05, 0.5, -0.25],
  ['round', -1.15, 5.3, 0.45, 0.3],
  ['stump', 4.1, 8.1, 1.75, 0.1, 1, 1, 2.9],
  ['monolith', -2.3, 9.0, 2.75, -0.1, 1, 1, 5.0],
  // south-west: a fin and a wedge
  ['fin', -5.35, 4.6, 1.75, 0.15],
  ['wedge', -7.6, 6.6, 2.6, -0.05],
  ['block', -4.25, 6.0, 0.6, 0.2],
  ['tower', -8.9, 2.1, 2.5, 0, 1, 1, 4.9],
]

// and boulders strewn about them, so that they lie among the mineral in crowds, and the open sand between stays open
const STREWN = [
  // from the first giant's foot down to the left
  ['round', -3.1, 1.2, 0.3, 0.2], ['long', -2.75, 2.7, 0.25, -0.3], ['round', -1.6, 3.05, 0.31, 0.15], ['block', -1.45, 0.95, 0.2, 0.4], ['round', -3.05, -0.35, 0.24, 0],
  ['slab', -2.15, -2.35, 0.2, 0.1], ['round', -4.75, 1.95, 0.4, -0.2], ['long', -5.35, 0.45, 0.44, 0.1], ['block', -4.7, -1.75, 0.36, 0.35], ['round', -2.55, -3.45, 0.34, -0.1],
  // about the far stump, and before the pair to the north-east
  ['round', -0.55, -4.15, 0.27, 0.2], ['block', -1.05, -5.35, 0.4, -0.2], ['round', 0.95, -3.75, 0.2, 0.5], ['long', 4.45, -4.5, 0.32, 0.1], ['round', 5.95, -4.75, 0.3, -0.3], ['block', 4.0, -5.75, 0.42, 0.2],
  // the gate to the east
  ['round', 5.55, 3.05, 0.42, 0.1], ['block', 3.7, 2.45, 0.26, -0.3], ['long', 5.75, -1.0, 0.33, 0.2], ['round', 4.5, 1.1, 0.24, 0], ['round', 6.1, -0.15, 0.4, 0.4], ['slab', 5.2, 4.35, 0.24, 0.1],
  // south, and south-west
  ['round', 0.05, 4.85, 0.32, -0.2], ['block', 2.05, 4.35, 0.25, 0.3], ['long', 2.45, 6.05, 0.38, 0], ['round', -0.5, 6.0, 0.3, 0.2], ['round', 3.45, 6.7, 0.42, -0.1],
  ['block', -4.15, 4.15, 0.36, 0.25], ['round', -3.45, 4.95, 0.28, -0.2], ['long', -4.95, 3.25, 0.4, 0.05], ['round', -3.05, 3.95, 0.23, 0.3], ['slab', -5.9, 5.75, 0.26, 0.1],
]

// all of them: [{ kind, x, z, y (its foot), H, L, W, yaw, c, s (its turn), lx, lz (how far it leans), flip, h (its hash), r (its size across),
// low (how tall it was laid out), up (how tall it is grown) }]. tall: how much of their growth they have (0: none)
function layout(amount, tall) {
  const r01 = rng(71177), out = []
  const put = (kind, x, z, H, turn = 0, l = 1, w = 1, sink = 0.07) => {
    const [bl, bw] = BUILD[kind], yaw = WIND + turn, giant = kind < GIANTS
    const o = { kind, x, z, H, L: H * bl * l * lerp(0.94, 1.06, r01()), W: H * bw * w * lerp(0.92, 1.08, r01()), yaw, c: Math.cos(yaw), s: Math.sin(yaw),
      lx: giant ? -lerp(0.02, 0.14, r01()) : lerp(-0.08, 0.08, r01()), lz: lerp(-0.07, 0.07, r01()), flip: r01() < 0.5 ? -1 : 1, h: r01() }
    o.sunk = H * sink + (kind < KIND.cobble ? 0.02 : 0)
    o.y = exoBase(x + EXO_LAND[0], z + EXO_LAND[1]) - o.sunk
    o.r = Math.sqrt(o.L * o.W)
    out.push(o)
    return o
  }
  for (const [k, x, z, H, turn, l, w, up] of PLACED) {
    const o = put(KIND[k], x, z, Math.min(H, tallest(Math.hypot(x, z))), turn, l, w)
    if (up) o.up = Math.min(up, highest(Math.hypot(x, z)))
  }
  // the rest of the plain, to where the widest view ends: giants a good way apart, more where a slow noise has them
  const far = [KIND.monolith, KIND.wedge, KIND.tower, KIND.stump, KIND.whale, KIND.wedge]
  for (let i = 0, n = 0; i < 900 && n < 30; i++) {
    const a = r01() * TAU, r = lerp(11, 23, Math.sqrt(r01())), x = Math.cos(a) * r, z = Math.sin(a) * r, k = far[Math.floor(r01() * far.length)], H = (k === KIND.whale ? 0.55 : 1) * lerp(1.7, 3, r01()), turn = (r01() - 0.5) * 0.4
    if (tnoise(x * 0.16 + 3.7, z * 0.16 + 8.1) < 0.42 || out.some((o) => o.kind < GIANTS && Math.hypot(o.x - x, o.z - z) < 1.15 * (o.H + H))) continue
    const o = put(k, x, z, H, turn)
    if (k !== KIND.whale && o.h < 0.5) o.up = Math.min(FAR * H, highest(r))
    n++
  }
  for (const [k, x, z, H, turn, l, w] of STREWN) put(KIND[k], x, z, Math.min(H, tallest(Math.hypot(x, z))), turn, l, w, 0.12)
  const giants = out.filter((o) => o.kind < GIANTS)
  // how far off the nearest of a list is (m from its edge, about)
  const off = (list, x, z) => {
    let d = 99
    for (const o of list) {
      const dx = x - o.x, dz = z - o.z, R = 1.5 * (Math.max(o.L, o.W) + Math.max(d, 0))
      if (dx * dx + dz * dz < R * R) d = Math.min(d, edgeOf(o, x, z))
    }
    return d
  }
  // boulders gather round their feet, most of them on the side the wind goes to
  const small = [KIND.block, KIND.round, KIND.long, KIND.round, KIND.slab]
  for (let i = 0, n = 0; i < 2600 && n < 95; i++) {
    const g = giants[Math.floor(r01() * giants.length)], a = g.yaw + (r01() + r01() + r01() - 1.5) * 2.6, d = g.L + lerp(0.1, 2.6, r01() ** 1.5)
    const x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d, r = Math.hypot(x, z), k = small[Math.floor(r01() * small.length)], H = (k === KIND.slab ? 0.45 : 1) * lerp(0.13, 0.5, r01() ** 1.7), turn = (r01() - 0.5) * 1.1
    if (r < 2.2 || H > tallest(r) || off(out, x, z) < 0.75 * H) continue
    const o = put(k, x, z, k === KIND.slab ? Math.max(H, 0.1) : H, turn, 1, 1, 0.12)
    if (k === KIND.slab && H < 0.16) o.kind = KIND.long, o.H = 0.16 // (so thin a plate shows no side and casts no shadow: a loaf on its footprint)
    n++
  }
  // and stones between them, thinning out over the open sand
  const rocks = out.slice()
  const bits = [KIND.cobble, KIND.pebble, KIND.shard]
  for (let i = 0, n = 0; i < 12000 && n < 640; i++) {
    const r = lerp(0.7, 17, r01() ** 0.62), a = r01() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, d = off(rocks, x, z)
    const near = Math.exp(-Math.max(d, 0) / 0.5) + 0.05 * sstep(0.45, 0.8, tnoise(x * 0.4 + 9.3, z * 0.4 + 2.2))
    const pick = r01(), k = bits[Math.floor(r01() * bits.length)], H = lerp(0.045, 0.14, r01() ** 2) * (r < 1.6 ? 0.6 : 1), turn = r01() * TAU
    if (d < 0.02 || pick > near) continue
    put(k, x, z, H, turn, lerp(0.85, 1.2, r01()), lerp(0.85, 1.2, r01()), 0.2)
    n++
  }
  for (const o of out) {
    const k = 1 + ((o.up ?? o.H) / o.H - 1) * tall, f = Math.sqrt(k)
    o.low = o.H
    o.H *= k; o.L *= f; o.W *= f; o.r *= f
    o.y -= (k - 1) * o.sunk
  }
  // (fewer: the small ones go first)
  return amount >= 1 ? out : out.filter((o) => (o.kind < GIANTS ? amount > 0 && o.h < 0.35 + amount * 1.3 : o.h < amount))
}
// How far outside a rock's foot world (x, z) lies (m, about: its foot taken as an ellipse; less than 0 under it)
export function edgeOf(o, x, z) {
  const dx = x - o.x, dz = z - o.z, a = (dx * o.c + dz * o.s) / o.L, b = (-dx * o.s + dz * o.c) / o.W, q = Math.sqrt(a * a + b * b)
  return q < 1e-4 ? -Math.min(o.L, o.W) : ((q - 0.94) * q) / Math.sqrt((a / o.L) ** 2 + (b / o.W) ** 2)
}

// ---- the plan ------------------------------------------------------------------------------------------
//   0  the sand the wind has banked round the rocks (m): against their feet, and in a low tail down their lee
//   1  how thick the mineral lies (0 none .. 1 all of it covered): in broad drifts along the wind, thick among the rocks
//      and in the lee of each, where it runs out to a point a few strides off
//   2  how well grass grows: by the rocks, in their lee, where there is hold and shade
// (only the ground a rock has any say over is worked out for it: round its foot, and down its lee. How far that reaches goes by the size it
// was laid out at: in the lee of rocks as tall as they are now, no open sand would be left)
function chart(rocks) {
  const { size, n } = PLAN, px = size / n, data = new Float32Array(n * n * 4)
  const [wx, wz] = EXO_W
  // the open plain
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * px - size / 2, z = (j + 0.5) * px - size / 2, a = x * wx + z * wz, b = -x * wz + z * wx
    const broad = 0.62 * tnoise(a * 0.085 + 40.3, b * 0.2 + 12.7) + 0.38 * tnoise(a * 0.17 + 7.1, b * 0.46 + 3.3), o = (j * n + i) * 4
    data[o + 1] = clamp((broad - 0.36) * 1.9, 0, 0.82)
  }
  const at = (m) => (m + size / 2) / px - 0.5
  for (const k of rocks) {
    if (k.r < 0.1) continue
    const H = Math.min(k.low, 2.2), w = Math.max(k.W, 0.6 * k.L * Math.abs(-wx * k.s + wz * k.c)), was = Math.sqrt(k.low / k.H), tail = Math.min(7.5, 1.0 + 5 * w * was + 0.9 * H)
    const heap = 0.12 + 0.3 * k.r, apron = 0.16 + 0.34 * Math.min(k.r, 1), drawn = 0.5 + 1.5 * w * was, tuft = 0.3 + 0.22 * Math.min(H, 1.6), take = sstep(0.1, 0.3, k.r)
    const foot = Math.max(k.L, k.W) + 5 * Math.max(heap, apron), s0 = -0.2 * k.L, s1 = 0.8 * k.L, end = s1 + Math.max(tail, 5 * drawn), side = 1.35 * w
    const x0 = k.x + Math.min(-foot, end * wx - side), x1 = k.x + Math.max(foot, end * wx + side), z0 = k.z + Math.min(-foot, end * wz - side), z1 = k.z + Math.max(foot, end * wz + side)
    for (let j = Math.max(0, Math.ceil(at(z0))), j1 = Math.min(n - 1, Math.floor(at(z1))); j <= j1; j++) for (let i = Math.max(0, Math.ceil(at(x0))), i1 = Math.min(n - 1, Math.floor(at(x1))); i <= i1; i++) {
      const x = (i + 0.5) * px - size / 2, z = (j + 0.5) * px - size / 2, dx = x - k.x, dz = z - k.z
      const s = dx * wx + dz * wz, v = Math.abs(-dx * wz + dz * wx) // (downwind of it, across)
      const near = dx * dx + dz * dz < foot * foot, down = s > s0 && s < end && v < side
      if (!near && !down) continue
      const o = (j * n + i) * 4, e = near ? edgeOf(k, x, z) : 99, d = Math.max(e, 0), lee = sstep(s0, s1, s), past = Math.max(s - s1, 0)
      // the bank at its foot, and the tail in its lee
      const bank = 0.075 * H * Math.exp(-d / heap) + (down ? 0.085 * Math.min(H, 1.4) * lee * Math.exp(-past / drawn - (v / (0.62 * w)) ** 2) : 0)
      data[o] = Math.max(data[o], bank) + 0.25 * Math.min(data[o], bank)
      // the mineral: an apron, and the tail closing to a point
      const run = down ? clamp(1 - past / tail) : 0
      const m = Math.max(0.85 * Math.exp(-d / apron) * lerp(0.55, 1, lee), run > 0 ? 0.98 * lee * (1 - sstep(0.55, 1.25, v / Math.max(1.02 * w * Math.pow(run, 0.75), 1e-3))) * sstep(0, 0.25, run) : 0)
      data[o + 1] = 1 - (1 - data[o + 1]) * (1 - m * take)
      if (near && k.r * was > 0.24 && e > -0.02 && d < 0.12 + 2.5 * tuft) {
        const hold = sstep(-0.02, 0.12, e) * Math.exp(-((Math.max(d - 0.12, 0) / tuft) ** 2)) * lerp(0.35, 1, lee)
        if (hold > data[o + 2]) data[o + 2] = Math.max(data[o + 2], hold * sstep(0.36, 0.62, tnoise(x * 0.55 + 51.1, z * 0.55 + 17.9)))
      }
    }
  }
  // (a few tussocks out on the plain by themselves)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * px - size / 2, z = (j + 0.5) * px - size / 2, o = (j * n + i) * 4
    data[o + 2] = Math.max(0.95 * data[o + 2], 0.5 * sstep(0.72, 0.84, tnoise(x * 0.42 + 3.9, z * 0.42 + 28.4)) * sstep(1.2, 2.4, Math.hypot(x, z)))
    data[o] = Math.min(data[o], 0.3)
  }
  return data
}

// the map's rocks, and the plan for the shaders; made as it is first opened, and again if how many there are or how tall changes
export const exotic = { rocks: [], amount: -1, tall: 1, tex: new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType) }
export function lay(amount = 1, tall = 1) {
  if (exotic.amount === amount && exotic.tall === tall) return false
  exotic.amount = amount
  exotic.tall = tall
  exotic.rocks = layout(amount, tall)
  plan = chart(exotic.rocks)
  // (what stands on the sand another has banked up stands that much higher)
  for (const o of exotic.rocks) if (o.kind >= GIANTS) o.y += Math.max(0, planAt(o.x, o.z, 0) - (o.r < 0.1 ? 0 : 0.11 * o.low))
  exotic.tex.dispose()
  exotic.tex.image = { data: plan, width: PLAN.n, height: PLAN.n }
  exotic.tex.minFilter = exotic.tex.magFilter = THREE.NearestFilter
  exotic.tex.needsUpdate = true
  return true
}
