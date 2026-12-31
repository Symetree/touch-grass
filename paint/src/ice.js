import * as THREE from 'three'
import { tnoise, tfbm, ihash } from './fields.js'

// The Exotic Ice: a shelf of ice broken up in deep water. One plays on the shelf and the plates that have come off it; great walls stand behind, with a
// cove between them, a peaked berg to the right, and more blocks round the other sides. It is laid out here in numbers, as seen from above with the camera
// at yaw 0: x to the right, z toward the viewer, m from the middle.
//
// (The sea, its swell and foam are the Exotic Beach's: basalt.js opens either of the two.)
//
// The camera sees over what is lower than about 0.36 of its distance from the middle, so the higher a block is the further out it stands.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// at: its outline (it has to be seen whole from its own middle); h: how high it stands over the sea; tilt: how much it rises to the right and toward the
// viewer (m for each m); peak: [x, z, how much higher, how far that reaches]; grass: how much of it grass can take; blue: 1 for old, clear ice with no snow on it; caves: where the sea has
// worn in under a wall, [x, z, half as wide as it is, how high, how deep]
const SLABS = [
  // ---- the shelf: the largest piece, with bays in it; one stands on its right end ----
  { mid: [-6.5, 0.5], at: [[3.6, -1.9], [4.3, 0.4], [2.9, 2.2], [0.2, 2.6], [-1.6, 3.9], [-4.4, 3.4], [-6.6, 4.9], [-9.6, 4.6], [-12.4, 6.8], [-16.5, 6], [-19.8, 1.6], [-17.4, -4.6], [-12.6, -6.2], [-8.6, -4.6], [-6.6, -5.2], [-2.8, -3.8], [0.2, -4.2], [2, -3.4]], h: 0.8, tilt: [-0.014, 0], grass: 1 },
  // ---- what has broken off it, the further out the smaller ----
  { at: [[-5.9, 6], [-3.9, 4.7], [-1.1, 5.2], [1.9, 3.7], [3, 5.4], [1.4, 9.2], [-2.6, 10.8], [-6.4, 8.6]], h: 0.6, tilt: [0, -0.02], grass: 1 },
  { at: [[-10.9, 7.4], [-8.2, 5.8], [-7, 6.7], [-8.6, 8.9], [-10.4, 9.4]], h: 0.5, tilt: [0.03, 0] },
  { at: [[5.4, -2.2], [9.6, -3.1], [11, 0.2], [8.2, 1.6], [5.2, 1]], h: 0.52, tilt: [0.014, 0], grass: 0.9 },
  { at: [[5, 2], [8, 2.7], [6.2, 4.4], [4.2, 3.7]], h: 0.36, tilt: [0.02, 0.03] },
  { at: [[9.2, 2.6], [12.4, 1.2], [14.6, 4.2], [11.8, 6.6], [9.2, 5.2]], h: 0.5, tilt: [0.02, 0.01], grass: 0.9 },
  { at: [[4, 6.1], [7.4, 5.3], [10.2, 7.6], [8.6, 10.4], [5.2, 9.9]], h: 0.45, grass: 0.7 },
  { at: [[12.2, -2.6], [15.9, -3.5], [17.2, -1.6], [13.4, -0.2]], h: 0.4 },
  { at: [[15.8, 1.2], [18.4, 0.2], [19.6, 3.2], [17, 4.6]], h: 0.42 },
  // ---- the great walls behind, in two tiers, and the cove between them ----
  { at: [[-21, -9.6], [-15, -8.7], [-9.5, -8.5], [-6.2, -9.7], [-5.4, -12.6], [-7, -17], [-20, -18]], h: 3.3, tilt: [-0.02, 0], caves: [[-8.6, -8.9, 1.2, 1.15, 0.95]] },
  { at: [[-22, -12.4], [-14, -11.4], [-9.4, -12.2], [-8.2, -17], [-12, -21], [-21, -20]], h: 5.3 },
  { at: [[-2.4, -10.2], [1.5, -8.9], [6.2, -9.4], [10.2, -11], [12, -14.5], [8, -19], [-1, -19.5], [-3.2, -14.5]], h: 3.9, tilt: [-0.07, 0], caves: [[2.3, -9, 1.9, 1.75, 1.5]] },
  { at: [[-1.4, -13], [3.5, -12.3], [7.6, -13.8], [7.5, -18.5], [0, -21.5]], h: 5.9, tilt: [-0.06, 0] },
  { at: [[-9.5, -18.4], [1, -18], [2.5, -25], [-8, -25.5]], h: 5 },
  // (snow that has come down at their feet)
  { at: [[-15.5, -7.3], [-10.6, -7.2], [-9.4, -9.2], [-15.6, -9.6]], h: 1.15, tilt: [0, -0.3] },
  { at: [[5.6, -8.1], [9.2, -8.7], [10, -10.8], [6, -10.6]], h: 0.95, tilt: [0, -0.3] },
  // ---- a berg with a peak ----
  { at: [[13.4, -8.6], [16.2, -11.4], [20.6, -10.8], [22, -7.4], [19.4, -5], [15.2, -5.3]], h: 1.5, peak: [18, -8.2, 4, 4.6] },
  // ---- old clear ice, and blocks heaved up along the shelf's edge ----
  { at: [[4.9, -5.1], [6.4, -4.9], [6.9, -6.2], [5.5, -6.8]], h: 0.8, peak: [5.7, -5.8, 2.1, 1.5], blue: 1 },
  { at: [[-13.6, -4.4], [-11.4, -3.9], [-11, -5.7], [-13.2, -6.2]], h: 2, tilt: [-0.32, -0.1], blue: 0.35 },
  { at: [[-11.1, -4], [-9.7, -3.2], [-9.3, -4.7], [-10.6, -5.4]], h: 1.5, tilt: [0.38, 0], blue: 0.6 },
  // ---- round the other sides ----
  { at: [[-18, 9.4], [-12.6, 8.9], [-11.2, 12], [-13.5, 15.6], [-18.4, 15]], h: 2.2, tilt: [-0.28, 0.06] },
  { at: [[-21.5, 16], [-15, 17], [-14, 22], [-20, 24]], h: 4.2 },
  { at: [[-3, 15.5], [2, 14.6], [4.4, 17.4], [1.5, 20.6], [-3.4, 19.8]], h: 1.4, peak: [0.4, 17.8, 2.6, 3.6] },
  { at: [[8, 13], [12.5, 11.9], [15.6, 14], [14, 18], [9.4, 18.2]], h: 2.4, tilt: [0.2, -0.08] },
  { at: [[21.5, 1], [26, 0.4], [28, 5], [24.6, 9], [21, 6]], h: 3.4, tilt: [0.05, 0] },
]
const FLOES = 58

const inside = (at, x, z) => {
  let odd = false
  for (let i = 0, j = at.length - 1; i < at.length; j = i++) if (at[i][1] > z !== at[j][1] > z && x < ((at[j][0] - at[i][0]) * (z - at[i][1])) / (at[j][1] - at[i][1]) + at[i][0]) odd = !odd
  return odd
}
const middle = (at) => { let a = 0, x = 0, z = 0; at.forEach((p, i) => { const q = at[(i + 1) % at.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; z += (p[1] + q[1]) * c }); return [x / (3 * a), z / (3 * a)] }

// the small floes: strewn over the open water, most of them near the plates, none on anything else
function floes() {
  const out = []
  for (let k = 0; k < 4000 && out.length < FLOES; k++) {
    const R = 0.3 + 1.0 * ihash(k, 5) ** 2.4, r = 4 + 21 * ihash(k, 11), a = 6.2832 * ihash(k, 23), x = r * Math.cos(a), z = r * Math.sin(a) + 1
    const free = (d) => ![...Array(8)].some((_, i) => SLABS.some((s) => inside(s.at, x + d * Math.cos(i * 0.785), z + d * Math.sin(i * 0.785))))
    if (!free(R + 0.3) || out.some((o) => Math.hypot(o.x - x, o.z - z) < o.R + R + 0.15)) continue
    const n = 4 + Math.floor(3 * ihash(k, 31)), turn = 6.2832 * ihash(k, 37)
    out.push({ x, z, R, at: [...Array(n)].map((_, i) => { const b = turn + ((i + 0.5 * (ihash(k, 41 + i) - 0.5)) * 6.2832) / n, l = R * (0.75 + 0.35 * ihash(k, 61 + i)); return [x + l * Math.cos(b), z + l * Math.sin(b)] }), h: 0.1 + 0.1 * R, small: true, blue: ihash(k, 79) < 0.12 ? 0.8 : 0 })
  }
  return out
}

// how high slab s is at (x, z)
const PEAK = (i) => [i * 1.0472 + 0.5 * ihash(i, 7), 0.75 + 0.6 * ihash(i, 13)] // (a peak's six flat faces: which way each looks, and how steep it is)
function topOf(s, x, z) {
  const [cx, cz] = s.mid
  let y = s.h + (s.tilt ? s.tilt[0] * (x - cx) + s.tilt[1] * (z - cz) : 0)
  if (s.small) return y + 0.03 * (tnoise(x * 1.9, z * 1.9) - 0.5)
  const tall = sstep(1, 3.2, s.h)
  y += lerp(0.24, 0.6, tall) * (tfbm(x * lerp(0.26, 0.34, tall) + 31, z * lerp(0.26, 0.34, tall) + 7) - 0.5)
  if (s.peak) {
    const [px, pz, up, wide] = s.peak, dx = x - px, dz = z - pz
    let d = 0
    for (let i = 0; i < 6; i++) { const [a, k] = PEAK(i); d = Math.max(d, (dx * Math.cos(a) + dz * Math.sin(a)) * k) }
    y += up * Math.max(0, 1 - d / wide)
  }
  return Math.max(y, 0.12)
}

// ---- how a block is made ----
// Ice breaks along flat faces that meet in hard corners. So a side is a row of panels, each flat but for a fold or two, turned a little this way and that; some have lost a slab
// from their upper part, which leaves a ledge; here and there a slot runs in between two of them; their corners are chipped; and at the waterline the sea has worn all of it back,
// smoothly. On top lies the snow, a little over the rim. It is made of upright lines (posts), each a list of points from the rim down, two at every corner (the end of one panel
// and the start of the next), with a strip of flat triangles between each and the next.
//   aCol: its middle, how high, a number of its own. aRim: how far from its rim (m), 1 on a side. aIce: how deep in a slot or a hollow (0 .. 1; -1 snow), how clear, 1 if it rides on the swell
//   aEdge: how far to each of the triangle's three edges (m); aCrease: how sharp a corner each of those is (+ standing out, - folded in); aFace: how far along the side (m),
//   how light its panel is (-1 .. 1), how freshly broken (0 .. 1: the fresher the clearer)
const area = (at) => at.reduce((a, p, i) => { const q = at[(i + 1) % at.length]; return a + p[0] * q[1] - q[0] * p[1] }, 0)
const TILE = 4 // (m: createIce's, grain.js)
function skin(s, id, out) {
  const tall = sstep(1, 3, s.h), small = Boolean(s.small), [cx, cz] = s.mid, own = ihash(id, 401)
  let dice = 0
  const R = (a = 0, b = 1) => a + (b - a) * ihash(id * 977 + 13, 7919 + 31 * dice++)
  const first = out.pos.length / 3
  const put = (p, n, rim, side, hol, e = FAR, c = FLAT, f = PLAIN) => {
    out.pos.push(p[0], p[1], p[2]); out.nor.push(n[0], n[1], n[2]); out.col.push(cx, cz, s.h, own); out.rim.push(rim, side); out.ice.push(hol, s.blue ?? 0, small ? 1 : 0)
    out.edge.push(e[0], e[1], e[2]); out.crease.push(c[0], c[1], c[2]); out.face.push(f[0], f[1], f[2]); out.of.push(id)
    return out.pos.length / 3 - 1
  }

  // ---- its outline: broken into straight pieces ----
  const at = area(s.at) < 0 ? [...s.at].reverse() : s.at, N = at.length, legs = at.map((p, i) => { const q = at[(i + 1) % N], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, l, tx: (q[0] - p[0]) / l, tz: (q[1] - p[1]) / l } })
  let U = 0
  for (const g of legs) { g.u = U; U += g.l }
  const legAt = (u) => { u = ((u % U) + U) % U; let i = N - 1; while (i > 0 && legs[i].u > u) i--; return [legs[i], u - legs[i].u] }
  const baseAt = (u) => { const [g, a] = legAt(u); return [g.p[0] + g.tx * a, g.p[1] + g.tz * a] }
  const round = small ? 0.12 : lerp(0.5, 1.1, tall), wayAt = (u) => { const a = baseAt(u - round), b = baseAt(u + round), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] }
  const rag = small ? 0 : lerp(0.7, 1.3, tall), bayAt = (x, z) => rag * (tfbm(x * 0.6 + 12, z * 0.6 + 45) - 0.5) + 1.1 * tall * (tnoise(x * 0.24 + 60, z * 0.24 + 17) - 0.55), wmin = small ? 9 : lerp(0.55, 0.9, tall), wmax = small ? 9 : lerp(1.7, 2.7, tall)
  const ks = [] // (its corners)
  let flip = 1
  legs.forEach((g, i) => {
    const prev = legs[(i + N - 1) % N], turn = g.tx * prev.tz - g.tz * prev.tx, cut = !small && Math.abs(turn) > 0.5 && R() < 0.6 ? Math.min(R(0.2, 0.55) * lerp(0.6, 1.3, tall), 0.3 * g.l, 0.3 * prev.l) : 0
    if (cut) ks.push({ u: g.u - cut }, { u: g.u + cut })
    else ks.push({ u: g.u })
    let a = cut
    while (g.l - a > wmax * 1.2) { a += R(wmin, wmax); ks.push({ u: g.u + a, mid: true }) }
  })
  if (ks[0].u < 0) { ks[0].u += U; ks.push(ks.shift()) }
  for (const k of ks) {
    const [x, z] = baseAt(k.u), w = wayAt(k.u), g = bayAt(x, z) + (k.mid ? (flip = -flip) * R(0.2, 1) * lerp(0.12, 0.6, tall) : 0)
    k.x = x + w[0] * g; k.z = z + w[1] * g
  }
  const M = ks.length
  ks.forEach((k, j) => { const q = ks[(j + 1) % M], l = Math.hypot(q.x - k.x, q.z - k.z) || 1; k.l = l; k.tx = (q.x - k.x) / l; k.tz = (q.z - k.z) / l; k.nx = k.tz; k.nz = -k.tx }) // (and the panel from it to the next)

  // ---- its panels: how far each stands out (m), [y, that] from its rim down ----
  const eaten = (x, z) => { // (by the sea: how high, how deep, and how much of a cave it is there)
    if (small) return [0.045, 0.025, 0]
    const up = lerp(0.15, 0.46, tall) * (0.25 + 0.7 * tnoise(x * 0.4 + 3, z * 0.4 + 9) + 0.8 * tnoise(x * 2.1 + 5, z * 2.1)), deep = lerp(0.09, 0.42, tall) * Math.max(0.05, 1.7 * tnoise(x * 0.35 + 28, z * 0.35) + 0.4 * tnoise(x * 1.7, z * 1.7) - 0.35)
    let g = 0, a = 0, d = 0
    for (const [cx, cz, half, high, in_] of s.caves ?? []) { const t = 1 - (Math.hypot(x - cx, z - cz) / half) ** 2; if (t > 0) { g = Math.max(g, t); a = Math.max(a, high * Math.sqrt(t) * (0.85 + 0.3 * tnoise(x * 1.7, z * 1.7))); d = Math.max(d, in_ * t ** 0.7) } }
    return [Math.max(up, a), Math.max(deep, d), g]
  }
  for (const k of ks) {
    const H = topOf(s, k.x, k.z), lean = small ? 0 : R(-0.03, lerp(0.12, 0.1, tall))
    k.tone = R(-1, 1); k.fresh = R() < 0.24 ? R(0.35, 0.95) : R(0, 0.12)
    k.prof = [[H + 1, 0], [0, lean * H]]
    k.slant = R(-0.45, 0.45) * lerp(0.35, 1, tall)
    const p = R()
    if (tall > 0.4 && p < 0.1) { // (a whole block of it has gone from the top: a step, and snow on that)
      const d = R(0.7, 1.3), y = H * (1 - R(0.16, 0.4))
      k.prof = [[H + 1, -d], [y + 0.1 * d, -d], [y, 0], [0, lean * y]]
      k.slant *= 0.3
    } else if (tall > 0.4 && p < 0.36) { // (a slab has come off its upper part, and left a scar aslant)
      const d = R(0.14, 0.5), y = H * (1 - R(0.15, 0.6)), o = lean * (H - y)
      k.prof = [[H + 1, -d], [y, o - d], [y - d * (R() < 0.25 ? 0.25 : R(0.7, 2.4)), o], [0, lean * H]]
    } else if (tall > 0.4 && p < 0.52) { // (or off its foot)
      const d = R(0.1, 0.34), y = H * (1 - R(0.4, 0.75)), o = lean * (H - y)
      k.prof = [[H + 1, 0], [y, o], [y - d * R(0.2, 1.4), o - d], [0, o - d]]
    } else if (!small && tall <= 0.4 && p < 0.2) { // (a plate's edge has broken down)
      const d = R(0.06, 0.2), y = H * (1 - R(0.3, 0.5))
      k.prof = [[H + 1, -d], [y, -d], [y - d * R(0.4, 1.3), 0], [0, 0]]
    }
  }
  // (a panel's profile a share t of the way across it: what has broken off runs aslant)
  const profAt = (k, t) => { const e = k.slant * k.l * (t - 0.5), n = k.prof.length; return e ? k.prof.map(([y, o], i) => [i && i < n - 1 ? Math.max(y + e, 0.05 * (n - 1 - i)) : y, o]) : k.prof }
  const outAt = (prof, y) => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] >= y) i++; const [a, oa] = prof[i], [b, ob] = prof[i + 1]; return lerp(oa, ob, clamp((a - y) / Math.max(a - b, 1e-6))) }

  // (does a panel stand over a cave? No slots by it then, only small chips, and a post every foot, for the arch)
  for (const k of ks) k.over = (s.caves ?? []).some(([x, z, half]) => { const t = clamp((x - k.x) * k.tx + (z - k.z) * k.tz, 0, k.l); return Math.hypot(k.x + k.tx * t - x, k.z + k.tz * t - z) < half + 0.3 })

  // ---- its posts ----
  const posts = [], bare = s.blue === 1, lipAt = (x, z) => (bare ? 0 : small ? 0.025 : lerp(0.07, 0.17, tall) * (0.6 + 0.8 * tnoise(x * 0.9, z * 0.9)))
  const post = (u, where, prof, levels, strip) => {
    const [x0, z0] = where(9), H = topOf(s, x0, z0), y0 = H - lipAt(x0, z0), y1 = Math.min(eaten(x0, z0)[0], 0.6 * H)
    const ys = [...new Set([y0, y1, ...levels, ...prof.map((q) => q[0])].filter((y) => y <= y0 && y >= y1).map((y) => +y.toFixed(3)))].sort((a, b) => b - a)
    posts.push({ u, H, pts: ys.map((y) => { const [x, z, hol = 0] = where(y); return [x, y, z, hol] }), strip })
  }
  let since = 9
  ks.forEach((k, j) => {
    const a = ks[(j + M - 1) % M], pa = profAt(a, 1), pk = profAt(k, 0), out_ = k.tx * a.nx + k.tz * a.nz < -0.03 // (a: the panel before it; whether they meet in a corner that stands out)
    let mx = a.nx + k.nx, mz = a.nz + k.nz, ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml
    const half = Math.max(mx * k.nx + mz * k.nz, 0.45), H = topOf(s, k.x, k.z), wob = small ? 0.012 : lerp(0.05, 0.13, tall), seed = 7 * j + 100 * own
    const levels = []
    if (!small) for (let y = H - R(0.25, 0.9) * lerp(0.6, 1, tall); y > 0.15; y -= R(0.35, 1.25) * lerp(0.6, 1, tall)) levels.push(y)
    // (chips off the corner: where, how far they reach up and down it, how deep)
    const chips = out_ && !small ? [...Array(Math.round(R(0, 1.2 + 0.45 * H)))].map(() => [R(0.12, 1) * H, R(0.12, 0.4) * lerp(0.6, 1.2, tall), R(0.05, 0.24) * lerp(0.6, 1.1, tall)]) : []
    for (const [y, r] of chips) levels.push(y + r, y, y - r)
    since += a.l
    const by = a.over || k.over, slot = !small && !by && since > lerp(3.5, 3, tall) && R() < lerp(0.16, 0.42, tall) ? [R(0.5, 1) * lerp(0.4, 1.7, tall), R(0.55, 1.15) * lerp(0.14, 0.42, tall)] : null
    if (slot) since = 0
    const lim = by ? 0.09 : 0.32 * Math.min(a.l, k.l)
    const corner = (y) => {
      const oa = outAt(pa, y), ok = outAt(pk, y), oc = Math.min(oa, ok), f = clamp(y / H)
      let c = out_ ? (small ? 0.012 : 0.022) : 0.004
      for (const [yc, r, d] of chips) c = Math.max(c, d * (1 - Math.abs(y - yc) / r))
      if (slot) c = Math.max(c, slot[1] * (0.35 + 0.65 * f))
      c = Math.min(c, lim)
      const x = k.x + (mx * oc) / half + wob * (tnoise(seed, y * 1.4) - 0.5) * 2 * mz + wob * (tnoise(seed + 40, y * 1.1) - 0.5) * 2 * mx, z = k.z + (mz * oc) / half - wob * (tnoise(seed, y * 1.4) - 0.5) * 2 * mx + wob * (tnoise(seed + 40, y * 1.1) - 0.5) * 2 * mz
      return { x, z, c, oa: oa - oc, ok: ok - oc, f }
    }
    const L = (y) => { const q = corner(y); return [q.x + a.nx * q.oa - a.tx * q.c, q.z + a.nz * q.oa - a.tz * q.c, slot ? 0.12 : 0] }
    const Q = (y) => { const q = corner(y); return [q.x + k.nx * q.ok + k.tx * q.c, q.z + k.nz * q.ok + k.tz * q.c, slot ? 0.12 : 0] }
    const seam = { tone: 0.5 * (a.tone + k.tone) + R(-0.4, 0.4), fresh: slot ? 0.5 : 0.5 * Math.max(a.fresh, k.fresh) }
    post(k.u - 0.03, L, pa, levels, seam)
    if (slot) {
      const tx = -mz, tz = mx, S = (way) => (y) => { const q = corner(y), d = slot[0] * (0.5 + 0.5 * q.f), w = 0.22 * slot[1] * (0.4 + 0.6 * q.f) * way; return [q.x - mx * d + tx * w, q.z - mz * d + tz * w, 1] }
      post(k.u - 0.01, S(-1), pa, levels, seam)
      post(k.u + 0.01, S(1), pk, levels, seam)
    }
    post(k.u + 0.03, Q, pk, levels, k)
    // (a wide panel is folded a little, somewhere across it)
    const q = ks[(j + 1) % M], wide = (((q.u - k.u) % U) + U) % U, n = Math.max(1, Math.round((k.l - 0.4) / 0.34))
    const folds = k.over ? [...Array(n)].map((_, i) => lerp(0.2 / k.l, 1 - 0.2 / k.l, n > 1 ? i / (n - 1) : 0.5)) : !small && k.l > lerp(0.9, 1.2, tall) && R() < 0.75 ? [R(0.3, 0.7)] : [], g = R(-1, 1) * lerp(0.05, 0.2, tall), fold = R(0.3, 0.7), more = []
    if (folds.length) for (let y = topOf(s, k.x, k.z) - R(0.3, 1.2); y > 0.2; y -= R(0.5, 1.6)) more.push(y)
    for (const t of folds) {
      const pm = profAt(k, t), e = k.over ? 0 : 0.16, f = k.over ? g * (t < fold ? t / fold : (1 - t) / (1 - fold)) : g
      post(k.u + t * wide, (y) => { const o = outAt(pm, y) + f * (0.4 + 1.2 * tnoise(seed + 71, y * 0.9)), w = e * (tnoise(seed + 90, y * 1.2) - 0.5); return [lerp(k.x, q.x, t) + k.nx * o + k.tx * w, lerp(k.z, q.z, t) + k.nz * o + k.tz * w, 0] }, pm, more, k)
    }
  })
  const K = posts.length, tops = posts.map((p) => p.pts[0])
  // (which way each looks, along the rim, and how far along the side it is: a whole number of tiles round)
  posts.forEach((p, i) => {
    const a = tops[(i + K - 1) % K], b = tops[(i + 1) % K], q = tops[i], l1 = Math.hypot(q[0] - a[0], q[2] - a[2]) || 1, l2 = Math.hypot(b[0] - q[0], b[2] - q[2]) || 1
    const dx = (q[0] - a[0]) / l1 + (b[0] - q[0]) / l2, dz = (q[2] - a[2]) / l1 + (b[2] - q[2]) / l2, l = Math.hypot(dx, dz) || 1
    p.out = [dz / l, -dx / l]
    const e = p.pts[p.pts.length - 1], f = posts[(i + 1) % K].pts, g = f[f.length - 1]
    p.run = 0.5 * (Math.hypot(b[0] - q[0], b[2] - q[2]) + Math.hypot(g[0] - e[0], g[2] - e[2]))
  })
  let run = 0
  for (const p of posts) { p.at = run; run += p.run }
  const fit = (Math.max(1, Math.round(run / TILE)) * TILE) / run

  // ---- flat triangles, and how sharp a corner each makes with those beside it ----
  const tris = [], key = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)},${p[2].toFixed(3)}`
  const tri = (a, b, c, face, rim, side = 1) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n)
    if (l < 1e-6) return
    tris.push({ p: [a, b, c], n: n.map((v) => v / l), A: l, face, rim, side })
  }
  for (let i = 0; i < K; i++) {
    const p = posts[i], q = posts[(i + 1) % K], A = p.pts, B = q.pts, ua = p.at * fit, ub = (i + 1 < K ? q.at : run) * fit, f = p.strip
    for (let a = 0, b = 0; a < A.length - 1 || b < B.length - 1;) {
      const left = b === B.length - 1 || (a < A.length - 1 && A[a + 1][1] >= B[b + 1][1])
      tri(A[a], B[b], left ? A[a + 1] : B[b + 1], [[ua, f.tone, f.fresh], [ub, f.tone, f.fresh], [left ? ua : ub, f.tone, f.fresh]], [p.H, q.H, left ? p.H : q.H])
      if (left) a++; else b++
    }
  }

  // ---- the snow over its rim, and the top ----
  const idx = out.idx, up = (x, z) => { const e = 0.1, gx = (topOf(s, x + e, z) - topOf(s, x - e, z)) / (2 * e), gz = (topOf(s, x, z + e) - topOf(s, x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l] }
  const loop = (rows) => rows.forEach((r, k) => { if (!k) return; const w = rows[k - 1]; for (let i = 0; i < K; i++) { const b = (i + 1) % K; idx.push(w[i], w[b], r[b], w[i], r[b], r[i]) } })
  const inset = bare ? 0 : small ? 0.03 : lerp(0.08, 0.13, tall)
  const brim = posts.map((p, i) => { const q = tops[i], x = q[0] - p.out[0] * inset, z = q[2] - p.out[1] * inset, y = topOf(s, x, z); return { x, z, y: bare ? q[1] : Math.min(y, p.H + 0.04), u: p.u } })
  brim.forEach((a, i) => { // (the two at a sharp corner cross over as they draw in: they become one)
    const j = (i + 1) % K, b = brim[j]
    if ((b.x - a.x) * (tops[j][0] - tops[i][0]) + (b.z - a.z) * (tops[j][2] - tops[i][2]) < 0) { a.x = b.x = 0.5 * (a.x + b.x); a.y = b.y = 0.5 * (a.y + b.y); a.z = b.z = 0.5 * (a.z + b.z) }
  })
  const rows = [brim.map((b) => put([b.x, b.y, b.z], up(b.x, b.z), inset, 0, bare ? 0 : -1))] // (-1: snow, on a side too)
  if (!bare) for (const [o, d, ny] of [[0.2, 0.22, 0.85], [0.75, 0.5, 0.35], [0.9, 1.02, -0.25]]) rows.push(posts.map((p, i) => { const q = tops[i], h = p.H - q[1], l = Math.hypot(1, ny), e = 0.028 * (small ? 0.3 : 1) * o; return put([q[0] + p.out[0] * e, p.H - h * d, q[2] + p.out[1] * e], [p.out[0] / l, ny / l, p.out[1] / l], h * d, 1, -1, FAR, FLAT, [p.at * fit, 0, 0]) }))
  loop(rows)
  const band = (outer, inner, lay) => { // (what lies between two outlines, [x, z] each: triangles that look up)
    const at = [...outer, ...inner], V = (l) => l.map((p) => new THREE.Vector2(p[0], p[1]))
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V(outer), [V(inner)])) (at[b][1] - at[a][1]) * (at[c][0] - at[a][0]) > (at[b][0] - at[a][0]) * (at[c][1] - at[a][1]) ? lay(a, b, c) : lay(a, c, b)
  }
  if (s.peak) {
    // a peak: flat faces that meet in ridges, folded and chipped as the sides are
    const [px, pz, , wide] = s.peak, far = (f) => { let m = 0; for (let i = 0; i < 6; i++) { const [a, k] = PEAK(i); m = Math.max(m, k * Math.cos(f - a)) } return wide / Math.max(m, 0.05) }
    const rimAt = (f) => { // (how far off the rim is that way)
      const c = Math.cos(f), d = Math.sin(f)
      let r = 1e9
      for (let i = 0; i < K; i++) { const a = brim[i], b = brim[(i + 1) % K], ex = b.x - a.x, ez = b.z - a.z, D = c * ez - d * ex; if (Math.abs(D) < 1e-9) continue; const t = ((a.x - px) * ez - (a.z - pz) * ex) / D, w = ((a.x - px) * d - (a.z - pz) * c) / D; if (t > 0 && w >= -1e-6 && w <= 1 + 1e-6) r = Math.min(r, t) }
      return r
    }, clear = (f) => Math.min(...[-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45].map((d) => rimAt(f + d)))
    const ways = []
    for (let i = 0; i < 6; i++) {
      const [a, k] = PEAK(i), [b, m] = PEAK((i + 1) % 6), t = i === 5 ? b + 6.2832 : b
      let f = Math.atan2(-(k * Math.cos(a) - m * Math.cos(b)), k * Math.sin(a) - m * Math.sin(b))
      while (Math.cos(f - 0.5 * (a + t)) < 0) f += Math.PI
      ways.push([f, 1, i], [0.5 * (a + t) + 0.52 + R(-0.12, 0.12), 0, i])
    }
    const turnOf = (f) => ((f % 6.2832) + 6.2832) % 6.2832
    ways.forEach((w) => (w[0] = turnOf(w[0])))
    ways.sort((a, b) => a[0] - b[0])
    const ringAt = (t) => ways.map(([f, ridge]) => { const r = Math.min(far(f), 0.9 * clear(f) - 0.1) * t * R(0.92, 1.05), g = f + R(-0.07, 0.07), x = px + r * Math.cos(g), z = pz + r * Math.sin(g); return [x, topOf(s, x, z) + s.peak[2] * (ridge ? R(-0.01, 0.03) : R(-0.075, 0.0)) * Math.sin(3.1416 * t), z, 0] })
    const tip = [px + R(-0.05, 0.05) * wide, topOf(s, px, pz) - 0.02, pz + R(-0.05, 0.05) * wide, 0], rings = [ringAt(0.24), ringAt(0.55), ringAt(0.93)], n = ways.length
    const look = ways.map(() => [R(-1, 1), R() < 0.3 ? R(0.3, 0.8) : R(0, 0.15)]), face = (i, ps) => ps.map((p) => [Math.hypot(p[0] - px, p[2] - pz) * 1.2 + i * 0.7, look[i % n][0], look[i % n][1]])
    const lay = (i, a, b, c) => tri(a, b, c, face(i, [a, b, c]), [3 + a[1], 3 + b[1], 3 + c[1]], 2)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      lay(i, tip, rings[0][j], rings[0][i])
      for (let k = 0; k < 2; k++) { const a = rings[k][i], b = rings[k][j], c = rings[k + 1][i], d = rings[k + 1][j]; if (R() < 0.5) { lay(i, a, b, d); lay(i, a, d, c) } else { lay(i, a, b, c); lay(i, b, d, c) } }
    }
    // (and from there out to the rim)
    const I = rings[2], V = [...brim.map((b) => [b.x, b.y, b.z, 0]), ...I], way = (p) => { const f = turnOf(Math.atan2(p[2] - pz, p[0] - px)); let i = n - 1; while (i > 0 && ways[i][0] > f) i--; return i }
    band(brim.map((b) => [b.x, b.z]), I.map((p) => [p[0], p[2]]), (a, b, c) => lay(way([(V[a][0] + V[b][0] + V[c][0]) / 3, 0, (V[a][2] + V[b][2] + V[c][2]) / 3]), V[a], V[b], V[c]))
  } else {
    // (rings of points from the middle out, evenly spaced, to well inside the rim, the further inside the deeper it is cut there; and what lies between them and it)
    const cuts = brim.map((b) => { const [x, z] = baseAt(b.u), w = wayAt(b.u); return [b.u, Math.max(0, (x - b.x) * w[0] + (z - b.z) * w[1])] }), n = Math.max(small ? 6 : 16, Math.round(U / (small ? 0.5 : 0.42)))
    const deepAt = (u) => { let d = 0; for (const [v, c] of cuts) { const far = Math.abs(((v - u + 1.5 * U) % U) - 0.5 * U); d = Math.max(d, c - 0.7 * Math.max(0, far - 0.6)) } return d + 0.35 }
    const line = [...Array(n)].map((_, i) => { const u = (i * U) / n, [x, z] = baseAt(u), d = Math.hypot(x - cx, z - cz), f = small ? 0.4 * d : deepAt(u), t = Math.max(1 - f / d, 0.3); return [cx + (x - cx) * t, cz + (z - cz) * t, f] })
    const reach = Math.max(...line.map((p) => Math.hypot(p[0] - cx, p[1] - cz))), rings = small ? 1 : clamp(Math.ceil(reach / 0.55), 2, 24), rows = []
    for (let k = 0; k <= rings; k++) rows.push(line.map((p) => { const t = k / rings, x = cx + (p[0] - cx) * t, z = cz + (p[1] - cz) * t; return put([x, topOf(s, x, z), z], up(x, z), p[2] + (1 - t) * Math.hypot(p[0] - cx, p[1] - cz), 0, 0) }))
    for (let k = 1; k <= rings; k++) for (let i = 0; i < n; i++) { const w = rows[k - 1], r = rows[k], b = (i + 1) % n; if (k > 1) idx.push(w[i], w[b], r[b]); idx.push(w[i], r[b], r[i]) }
    const V = [...brim.map((_, i) => first + i), ...rows[rings]]
    band(brim.map((b) => [b.x, b.z]), line, (a, b, c) => idx.push(V[a], V[b], V[c]))
  }

  // ---- what the sea has worn, and what is under it ----
  const from = out.pos.length / 3, foot = small ? [[-0.06, 0.03], [-0.15, 0], [-0.24, -0.15]] : [[-0.16, 0.05], [-0.42, 0.18], [-0.85, 0.36], [-1.5, 0.45], [-2.6, 0.4], [-5.6, 0.1]], worn = small ? [[1, 0], [0.4, 1], [0, 0.9]] : [[1, 0], [0.94, 0.2], [0.84, 0.45], [0.68, 0.74], [0.48, 0.93], [0.26, 1], [0, 0.98]]
  const low = posts.map((p) => { const q = p.pts[p.pts.length - 1], b = baseAt(p.u), w = wayAt(p.u), [, d, cave] = eaten(q[0], q[2]), g = bayAt(b[0], b[1]); return { q, w, d, cave, H: p.H, at: p.at * fit, hol: q[3], sx: b[0] + w[0] * g, sz: b[1] + w[1] * g, k: small ? 1 : 0.55 + 0.9 * tnoise(b[0] * 0.33 + 21, b[1] * 0.33 + 40) } })
  const wet = worn.map(([t, g]) => low.map((l) => put([l.q[0] - l.w[0] * l.d * g, l.q[1] * t, l.q[2] - l.w[1] * l.d * g], [0, 0, 0], l.H - l.q[1] * t, 1, Math.max((lerp(0.3, 0.55, tall) + 0.45 * l.cave) * g, l.hol), FAR, FLAT, [l.at, 0, 0.6 * g])))
  foot.forEach(([y, o], r) => wet.push(low.map((l) => { const x = l.q[0] - l.w[0] * l.d * 0.98, z = l.q[2] - l.w[1] * l.d * 0.98, t = small ? 0 : Math.min(1, (r + 1) / 3); return put([lerp(x, l.sx, t) + l.w[0] * o * l.k, y - 1.3 * l.cave * Math.min(1, 0.4 + 0.3 * r), lerp(z, l.sz, t) + l.w[1] * o * l.k], [0, 0, 0], l.H - y, 1, Math.max(0.3, l.cave), FAR, FLAT, [l.at, 0, 0.5]) })))
  const start = idx.length
  loop(wet)
  // (these are smooth)
  const { pos, nor } = out
  for (let t = start; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) nor[v + k] += n[k]
  }
  for (let v = from * 3; v < nor.length; v += 3) { const l = Math.hypot(nor[v], nor[v + 1], nor[v + 2]) || 1; nor[v] /= l; nor[v + 1] /= l; nor[v + 2] /= l }

  // ---- and now the flat ones ----
  const by = new Map()
  tris.forEach((t, i) => { t.k = t.p.map(key); for (let e = 0; e < 3; e++) { const a = t.k[(e + 1) % 3], b = t.k[(e + 2) % 3], m = a < b ? a + b : b + a; by.has(m) ? by.get(m).push([i, e]) : by.set(m, [[i, e]]) } })
  for (const t of tris) t.c = [0, 0, 0]
  for (const [, l] of by) {
    if (l.length !== 2) continue
    const [[i, e], [j, f]] = l, a = tris[i], b = tris[j], cos = a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2], o = b.p[f], q = a.p[(e + 1) % 3], away = (o[0] - q[0]) * a.n[0] + (o[1] - q[1]) * a.n[1] + (o[2] - q[2]) * a.n[2]
    a.c[e] = b.c[f] = (away < 0 ? 1 : -1) * sstep(0.004, 0.16, 1 - cos)
  }
  for (const t of tris) {
    const [a, b, c] = t.p, side = t.side === 2 ? +(t.n[1] < 0.8) : 1, L = [Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])]
    const v = t.p.map((p, i) => { const e = [0, 0, 0]; e[i] = t.A / Math.max(L[i], 1e-6); return put(p, t.n, t.rim[i] - (t.side === 2 ? 0 : p[1]), side, p[3], e, t.c, t.face[i]) })
    idx.push(v[0], v[1], v[2])
  }
}
const FAR = [9, 9, 9], FLAT = [0, 0, 0], PLAIN = [0, 0, 0]

// the highest thing at each point, from above: how high, and whose it is
export const RASTER = { SIZE: 64, N: 1024 }
function raster(pos, idx, of) {
  const { SIZE, N } = RASTER, H = new Float32Array(N * N).fill(-7.1), who = new Int16Array(N * N).fill(-1), k = N / SIZE, g = (v) => (v + SIZE / 2) * k - 0.5
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ax = g(pos[a]), az = g(pos[a + 2]), bx = g(pos[b]), bz = g(pos[b + 2]), cx = g(pos[c]), cz = g(pos[c + 2])
    const D = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
    if (Math.abs(D) < 1e-9) continue
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(N - 1, Math.floor(Math.max(ax, bx, cx))), z0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), z1 = Math.min(N - 1, Math.floor(Math.max(az, bz, cz)))
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / D, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / D
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue
      const y = pos[a + 1] + u * (pos[b + 1] - pos[a + 1]) + v * (pos[c + 1] - pos[a + 1]), i = z * N + x
      if (y > H[i]) { H[i] = y; who[i] = of[idx[t]] }
    }
  }
  return { H, who }
}
// how far each cell is from the nearest one that is `on` (cells)
function farFrom(on, n) {
  const d = new Float32Array(n * n), R = Math.SQRT2
  for (let i = 0; i < n * n; i++) d[i] = on[i] ? 0 : 1e6
  const at = (x, z) => (x < 0 || z < 0 || x >= n || z >= n ? 1e6 : d[z * n + x])
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) d[z * n + x] = Math.min(at(x, z), at(x - 1, z) + 1, at(x, z - 1) + 1, at(x - 1, z - 1) + R, at(x + 1, z - 1) + R)
  for (let z = n - 1; z >= 0; z--) for (let x = n - 1; x >= 0; x--) d[z * n + x] = Math.min(at(x, z), at(x + 1, z) + 1, at(x, z + 1) + 1, at(x + 1, z + 1) + R, at(x - 1, z + 1) + R)
  return d
}

// All of it. n, size: the plan's points across and its width (m); blur: basalt.js's. plan: r how high the ice lies, smoothly, g how far out from its edge, b how well
// grass grows, a the same as r, over a stride or two (what the camera rides over)
export function buildIce(n, size, blur) {
  const list = [...SLABS, ...floes()].map((s) => ({ ...s, mid: s.mid ?? middle(s.at) })), out = { pos: [], nor: [], col: [], rim: [], ice: [], edge: [], crease: [], face: [], idx: [], of: [] }
  list.forEach((s, i) => skin(s, i, out))
  const { pos, idx } = out, g = new THREE.BufferGeometry(), attr = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k)
  // (from the lowest to the highest: seen from above, as fields.js draws it, the higher then lies over the lower)
  const mid = new Float32Array(idx.length / 3).map((_, t) => pos[idx[3 * t] * 3 + 1] + pos[idx[3 * t + 1] * 3 + 1] + pos[idx[3 * t + 2] * 3 + 1]), order = Array.from(mid.keys()).sort((a, b) => mid[a] - mid[b]), sorted = new Uint32Array(idx.length)
  order.forEach((t, i) => { for (let k = 0; k < 3; k++) sorted[3 * i + k] = idx[3 * t + k] })
  g.setAttribute('position', attr(pos, 3))
  g.setAttribute('normal', attr(out.nor, 3))
  g.setAttribute('aCol', attr(out.col, 4))
  g.setAttribute('aRim', attr(out.rim, 2))
  g.setAttribute('aIce', attr(out.ice, 3))
  g.setAttribute('aEdge', attr(out.edge, 3))
  g.setAttribute('aCrease', attr(out.crease, 3))
  g.setAttribute('aFace', attr(out.face, 3))
  g.setIndex(new THREE.BufferAttribute(sorted, 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 80)

  const { H, who } = raster(pos, idx, out.of), N = RASTER.N, S = RASTER.SIZE, cell = size / n
  const heightAt = (x, z) => { const i = Math.floor(((x + S / 2) / S) * N), j = Math.floor(((z + S / 2) / S) * N); return i < 0 || j < 0 || i >= N || j >= N ? -7.1 : H[j * N + i] }
  const whoAt = (x, z) => { const i = Math.floor(((x + S / 2) / S) * N), j = Math.floor(((z + S / 2) / S) * N); return i < 0 || j < 0 || i >= N || j >= N ? -1 : who[j * N + i] }
  const plan = new Float32Array(n * n * 4), h = new Float32Array(n * n), dry = new Uint8Array(n * n), wet = new Uint8Array(n * n), P = (k) => (k + 0.5) * cell - size / 2
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, y = heightAt(P(i), P(j)), s = list[whoAt(P(i), P(j))]
    h[k] = s?.small ? Math.min(y, -0.4) : y // (the floes ride on the swell: they are not in its way)
    dry[k] = h[k] > 0.02
    wet[k] = !dry[k]
  }
  const off = farFrom(dry, n), inn = farFrom(wet, n), smoothed = h.slice(), ride = h.map((y) => Math.max(y, 0))
  blur(smoothed, n, 1)
  blur(ride, n, 4); blur(ride, n, 4)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = P(i), z = P(j), s = list[whoAt(x, z)], d = inn[k] * cell, fall = Math.hypot(heightAt(x + 0.3, z) - heightAt(x - 0.3, z), heightAt(x, z + 0.3) - heightAt(x, z - 0.3)) / 0.6
    plan[4 * k] = smoothed[k]
    plan[4 * k + 1] = dry[k] ? -d : off[k] * cell
    // (in patches, off the rims and the steep)
    plan[4 * k + 2] = (s?.grass ?? 0) * sstep(0.3, 1.2, d) * sstep(0.7, 0.3, fall) * sstep(0.44, 0.6, tfbm(x * 0.17 + 5, z * 0.17 + 71) + 0.12 * Math.exp(-(x * x + z * z) / 12))
    plan[4 * k + 3] = ride[k]
  }
  let tall = 0
  for (let i = 1; i < pos.length; i += 3) tall = Math.max(tall, pos[i])
  return { geometry: g, plan, h, step: smoothed, heightAt, tall, count: list.length }
}
