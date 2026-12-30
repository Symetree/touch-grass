import * as THREE from 'three'
import { tnoise, tfbm, ihash } from './fields.js'

// The Exotic Ice: a shelf of ice broken up in deep water. One plays on the shelf and the plates that have come off it; great walls stand behind, with a
// cove between them, a peaked berg to the right, and more blocks round the other sides. It is laid out here in numbers, as seen from above with the camera
// at yaw 0: x to the right, z toward the viewer, m from the middle.
//
// (A first layout, for its shapes and where they stand. The sea, its swell and foam are the Exotic Beach's: basalt.js opens either of the two.)
//
// The camera sees over what is lower than about 0.36 of its distance from the middle, so the higher a block is the further out it stands.

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// at: its outline (it has to be seen whole from its own middle); h: how high it stands over the sea; tilt: how much it rises to the right and toward the
// viewer (m for each m); peak: [x, z, how much higher, how far that reaches]; grass: how much of it grass can take; blue: 1 for old, clear ice with no snow on it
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
  { at: [[-21, -9.6], [-15, -8.7], [-9.5, -8.5], [-6.2, -9.7], [-5.4, -12.6], [-7, -17], [-20, -18]], h: 3.3, tilt: [-0.02, 0] },
  { at: [[-22, -12.4], [-14, -11.4], [-9.4, -12.2], [-8.2, -17], [-12, -21], [-21, -20]], h: 5.3 },
  { at: [[-2.4, -10.2], [1.5, -8.9], [6.2, -9.4], [10.2, -11], [12, -14.5], [8, -19], [-1, -19.5], [-3.2, -14.5]], h: 3.9, tilt: [-0.07, 0] },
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
    out.push({ x, z, R, at: [...Array(n)].map((_, i) => { const b = turn + ((i + 0.5 * (ihash(k, 41 + i) - 0.5)) * 6.2832) / n, l = R * (0.75 + 0.35 * ihash(k, 61 + i)); return [x + l * Math.cos(b), z + l * Math.sin(b)] }), h: 0.07 + 0.09 * R, small: true, bob: 0.012 + 0.014 * ihash(k, 71), beat: 6.2832 * ihash(k, 73), blue: ihash(k, 79) < 0.12 ? 0.8 : 0 })
  }
  return out
}

// how high slab s is at (x, z)
function topOf(s, x, z) {
  const [cx, cz] = s.mid
  let y = s.h + (s.tilt ? s.tilt[0] * (x - cx) + s.tilt[1] * (z - cz) : 0)
  if (s.small) return y + 0.03 * (tnoise(x * 1.9, z * 1.9) - 0.5)
  const tall = sstep(1, 3.2, s.h)
  y += lerp(0.26, 0.85, tall) * (tfbm(x * lerp(0.26, 0.4, tall) + 31, z * lerp(0.26, 0.4, tall) + 7) - 0.5)
  if (s.peak) {
    // (a few flat faces that meet in ridges, not a cone)
    const [px, pz, up, wide] = s.peak, dx = x - px, dz = z - pz
    let d = 0
    for (let i = 0; i < 6; i++) { const a = i * 1.0472 + 0.5 * ihash(i, 7), k = 0.75 + 0.6 * ihash(i, 13); d = Math.max(d, (dx * Math.cos(a) + dz * Math.sin(a)) * k) }
    y += up * Math.max(0, 1 - d / wide) ** 1.15
  }
  return Math.max(y, 0.12)
}

// Each block is one skin: rings from the middle of its top out to its rim, over that and down its side, in under it a little where the water has eaten at it, and
// out again under water, where most of it is. aCol: its middle, how high, a number of its own; aRim: how far from its rim, 1 on a side; aIce: how deep in a hollow
// of its face (0 .. 1), how clear, how far it bobs (m) and when
function skin(s, id, out) {
  const { pos, col, rim, ice, idx, of } = out, at = s.at, [cx, cz] = s.mid, tall = sstep(1, 3, s.h)
  // its outline, a point every so often, a little ragged
  const line = [], ds = s.small ? 0.16 : s.h > 1.3 ? 0.2 : 0.18
  at.forEach((p, i) => { const q = at[(i + 1) % at.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / ds)); for (let k = 0; k < n; k++) line.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]) })
  const n = line.length, sign = at.reduce((a, p, i) => { const q = at[(i + 1) % at.length]; return a + p[0] * q[1] - q[0] * p[1] }, 0) > 0 ? 1 : -1, wide = s.small ? 1 : 5
  const way = line.map((_, i) => { const a = line[(i + n - wide) % n], b = line[(i + wide) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [(sign * dz) / l, (-sign * dx) / l] })
  const rag = s.small ? 0.05 : lerp(0.85, 1.7, tall)
  line.forEach((p, i) => { const g = rag * (tfbm(p[0] * 0.6 + 12, p[1] * 0.6 + 45) - 0.5) + 0.22 * rag * (tnoise(p[0] * 2.6, p[1] * 2.6) - 0.5); p[0] += way[i][0] * g; p[1] += way[i][1] * g })
  const first = pos.length / 3, own = ihash(id, 401), reach = Math.max(...line.map((p) => Math.hypot(p[0] - cx, p[1] - cz)))
  const put = (x, y, z, r, side, hollow) => { pos.push(x, y, z); col.push(cx, cz, s.h, own); rim.push(r, side); ice.push(hollow, s.blue ?? 0, s.bob ?? 0, s.beat ?? 0); of.push(id) }
  // how far its face stands out (m) y over the sea, and how deep in a hollow that is
  const face = (i, y, H) => {
    const [x, z] = line[i], f = clamp((H - y) / Math.max(H, 0.2)), big = tnoise(x * 0.42 + 77, z * 0.42 + 19), u = x * 0.8 + 0.3 * y, w = z * 0.8 - 0.24 * y, m = tnoise(u + 3, w + 58), ridge = 1 - Math.abs(2 * m - 1), fine = tnoise(u * 2.7, w * 2.7 + y * 0.35)
    let d = tall * (0.95 * f ** 1.6 + 2.6 * (big - 0.5) * (0.4 + 0.6 * f) - 0.5 * ridge ** 3 * sstep(0, 0.2, f) - 0.2 * (fine - 0.5)) + (1 - tall) * (s.small ? 0.02 : 0.12) * (big + fine - 1) * sstep(0, 0.3, f)
    // (ledges: beds of it that have worn back)
    d += 0.13 * tall * (sstep(0.4, 0.6, tnoise(y * 1.5 + 9 * own, x * 0.09 + z * 0.09)) - 0.5)
    // (what the waves have eaten out, along the waterline)
    d -= (s.small ? 0.03 : lerp(0.2, 0.42, tall)) * Math.exp(-(((y - 0.1) / lerp(0.24, 0.4, tall)) ** 2)) * (0.4 + 0.9 * tnoise(x * 0.5 + 8, z * 0.5))
    return [d, clamp(0.8 * tall * ridge ** 2 + 0.35 * (0.5 - fine) + 0.4 * tall * (0.55 - big))]
  }
  const rings = clamp(Math.ceil(reach / 0.55), 3, 24), rows = []
  // the top
  for (let k = 0; k <= rings; k++) rows.push(line.map((p, i) => { const t = k / rings, inn = 1 - t, x = cx + (p[0] - cx) * t, z = cz + (p[1] - cz) * t, bevel = (s.small ? 0.02 : 0.05) * (k === rings); return [x, topOf(s, x, z) - bevel, z, inn * Math.hypot(p[0] - cx, p[1] - cz), 0, 0] }))
  // its side, and what is under water
  const edge = rows[rings], down = s.small ? 2 : Math.max(4, Math.round(s.h / 0.26)), lip = s.small ? 0.03 : 0.07
  for (let k = 0; k <= down; k++) rows.push(edge.map(([x, H, z], i) => { const y = lerp(H - lip, 0.02, k / down), [d, hol] = face(i, y, H), o = d + (s.small ? 0.02 : 0.05); return [x + way[i][0] * o, y, z + way[i][1] * o, H - y, 1, hol] }))
  const foot = s.small ? [[-0.06, 0.03], [-0.15, 0], [-0.24, -0.15]] : [[-0.16, 0.04], [-0.42, 0.16], [-0.85, 0.34], [-1.5, 0.45], [-2.6, 0.4], [-5.6, 0.1]]
  for (const [y, o] of foot) rows.push(edge.map(([x, H, z], i) => { const d = face(i, 0, H)[0], k = s.small ? 1 : 0.55 + 0.9 * tnoise(x * 0.33 + 21, z * 0.33 + 40); return [x + way[i][0] * (d + o * k), y, z + way[i][1] * (d + o * k), H - y, 1, 0] }))
  rows.forEach((r) => r.forEach((v) => put(...v)))
  for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < n; i++) {
    const a = first + k * n + i, b = first + k * n + ((i + 1) % n), c = a + n, d = b + n
    if (sign > 0) { if (k) idx.push(a, b, d); idx.push(a, d, c) } else { if (k) idx.push(a, d, b); idx.push(a, c, d) }
  }
}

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
  const list = [...SLABS, ...floes()].map((s) => ({ ...s, mid: s.mid ?? middle(s.at) })), out = { pos: [], col: [], rim: [], ice: [], idx: [], of: [] }
  list.forEach((s, i) => skin(s, i, out))
  const { pos, idx } = out, g = new THREE.BufferGeometry(), attr = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k)
  // (from the lowest to the highest: seen from above, as fields.js draws it, the higher then lies over the lower)
  const mid = new Float32Array(idx.length / 3).map((_, t) => pos[idx[3 * t] * 3 + 1] + pos[idx[3 * t + 1] * 3 + 1] + pos[idx[3 * t + 2] * 3 + 1]), order = Array.from(mid.keys()).sort((a, b) => mid[a] - mid[b]), sorted = new Uint32Array(idx.length)
  order.forEach((t, i) => { for (let k = 0; k < 3; k++) sorted[3 * i + k] = idx[3 * t + k] })
  g.setAttribute('position', attr(pos, 3))
  g.setAttribute('aCol', attr(out.col, 4))
  g.setAttribute('aRim', attr(out.rim, 2))
  g.setAttribute('aIce', attr(out.ice, 4))
  g.setIndex(new THREE.BufferAttribute(sorted, 1))
  g.computeVertexNormals()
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
