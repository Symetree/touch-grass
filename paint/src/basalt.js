import * as THREE from 'three'
import { ihash, tnoise, tfbm } from './fields.js'
import { HEADLAND } from './shaders.js'
import { buildIce } from './ice.js'

// The Exotic Beach: a headland of basalt columns standing in deep water. A mound of them to one side of the middle steps down
// into the sea all round, and a low causeway runs out from it the other way with the deep on both sides. (The plan as it is
// seen from above, + the middle: see README.)
//
// Everything the map is made of is worked out here, once, when it is first opened (open): the smooth lie of the headland
// (lieAt), the columns that stand in it (sites, their cells and tops), the mesh of them, and how the swell runs in round it
// (travel). The shaders read it as textures: the plan (uShoreP), the swell's way (uSwT) and the tops drawn from above (topsRT).

export const COL = {
  S: 0.64, // how far apart the columns' middles lie (m)
  R: 41, // none stands farther from the middle than this (m)
  LOW: -4.6, // nor any whose top would lie deeper than this: the water hides it (m)
  SIZE: HEADLAND.PLAN, N: 384, // the plan's window round the middle (m), its points across
  TOPS: HEADLAND.TOPS, TOPN: 2048, // the window the tops are drawn in from above (m), its texels
}
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

// ---- the lie of the headland ---------------------------------------------------------------------------
// The mound: bodies that run into each other [x, z, half its length, half its width, its turn (rad)]
const MOUND = [
  [-9.4, 0.3, 9.2, 6.9, 0.08],
  [-4.4, -4.6, 5.4, 4.3, -0.5],
  [-13.2, 5.6, 5.6, 3.9, 0.35],
  [-0.6, 0.6, 4.3, 3.5, 0],
]
// The causeway: its middle line, and half its width there [x, z, m]
const WAY = [[1.5, 0.2, 2.6], [6.4, -0.9, 2.1], [11.2, 0.3, 2.3], [16.2, -1.5, 1.7], [21.4, -0.6, 2.7], [27.5, -2.9, 1.8], [34, -2.2, 2.4], [44, -4, 1.6]]
// Rocks that stand off from it, their tops about level with the sea
const SKERRY = [[9.2, -9.8, 1.7, 1.2, 0.4], [-19.6, -8.4, 2.4, 1.8, -0.3], [15.5, 9.4, 1.9, 1.3, -0.5], [-6.5, 14.8, 1.7, 1.3, 0.6]]

const ell = (x, z, [cx, cz, rx, rz, turn]) => {
  const c = Math.cos(turn), s = Math.sin(turn), dx = x - cx, dz = z - cz, px = dx * c + dz * s, pz = -dx * s + dz * c
  const k = Math.hypot(px / rx, pz / rz), l = Math.hypot(px / (rx * rx), pz / (rz * rz))
  return l < 1e-6 ? -Math.min(rx, rz) : (k * (k - 1)) / l
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
function wayAt(x, z) {
  let d = 1e3
  for (let i = 0; i + 1 < WAY.length; i++) {
    const [ax, az, aw] = WAY[i], [bx, bz, bw] = WAY[i + 1], ux = bx - ax, uz = bz - az
    const t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))
    d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t) - lerp(aw, bw, t))
  }
  return d
}
// at (x, z): how high the stone lies (m over the sea at rest), how far out from its edge that is (m; less than 0 in on it), and
// how well grass grows there (0..1)
export function lieAt(x, z) {
  let m = 1e3
  for (const b of MOUND) m = smin(m, ell(x, z, b), 2.2)
  // (its outline runs in and out)
  const wob = 2.6 * (tfbm(x * 0.17 + 91, z * 0.17 + 23) - 0.5) + 0.9 * (tnoise(x * 0.62 + 5, z * 0.62 + 71) - 0.5)
  m += wob
  const way = wayAt(x, z) + 0.75 * wob
  let e = smin(m, way, 1.8)
  let sk = 1e3
  for (const b of SKERRY) sk = Math.min(sk, ell(x, z, b))
  sk += 0.6 * wob
  const low = sk < e // (a skerry hardly rises over the sea)
  e = Math.min(e, sk)
  const d = -e, up = -m
  let h
  if (d > 0) {
    // in from its edge: a flight of steps the waves wash; and on the mound two more rises to the top
    h = (low ? 0.06 : 0.15) * Math.min(d, 3.4) + 0.5 * sstep(1.9, 4.4, up) + 0.55 * sstep(4.2, 7, up)
    h += 0.36 * (tfbm(x * 0.3 + 14, z * 0.3 + 66) - 0.5) * sstep(0.8, 3.2, d)
    h += 0.16 * Math.exp(-(x * x + z * z) / 14) // (the middle stands dry)
    h -= 0.1 * sstep(0.62, 0.8, tnoise(x * 0.13 + 8, z * 0.13 + 41)) * sstep(3, 0, up) * sstep(0, 1, d) // (and the causeway dips here and there)
  } else {
    // out from it: a shelf of drowned ones, broad in places and hardly there in others; then it falls away into the deep
    const shelf = 0.3 + 2.5 * sstep(0.36, 0.82, tnoise(x * 0.115 + 61, z * 0.115 + 7))
    h = -0.22 * Math.min(e, shelf) - 1.35 * Math.max(e - shelf, 0)
    h += 0.5 * (tnoise(x * 0.5 + 33, z * 0.5 + 12) - 0.5) * sstep(0.4, 2.5, e)
    h = Math.max(h, -9)
  }
  // thick on the highest and driest; none where the sea washes
  const grass = sstep(0.4, 1.16, h + 0.3 * (tnoise(x * 0.42 + 3, z * 0.42 + 57) - 0.5)) * sstep(0.9, 3.4, d)
  return [h, e, grass]
}

// ---- what is built from it, once ------------------------------------------------------------------------
// (B: the one that is open. The Exotic Ice stands in the same sea: its ice is worked out in ice.js, and how the swell runs round it here)
let B = null
const made = {}
export const basalt = {
  get built() { return B },
  open(which = B?.name ?? 'basalt') { return (B = made[which] ??= Object.assign(which === 'ice' ? iced() : build(), { name: which })) },
}

// ---- the columns ---------------------------------------------------------------------------------------
// Their middles lie on a lattice of triangles, each moved a little off its place, so round each comes a cell of five, six or
// seven sides, as cooling lava cracks; a weight of its own makes one broader, another slimmer
const DZ = COL.S * 0.8660254, NI = Math.ceil(COL.R / COL.S) + 3, NJ = Math.ceil(COL.R / DZ) + 3, WIDE = 2 * NI + 1
const siteId = (i, j) => (j + NJ) * WIDE + i + NI
function sites() {
  const n = WIDE * (2 * NJ + 1), x = new Float64Array(n), z = new Float64Array(n), w = new Float64Array(n)
  const top = new Float32Array(n), tx = new Float32Array(n), tz = new Float32Array(n), own = new Float32Array(n), base = new Float32Array(n)
  for (let j = -NJ; j <= NJ; j++) for (let i = -NI; i <= NI; i++) {
    const k = siteId(i, j), a = ihash(i, j) * 6.2832, r = COL.S * 0.3 * Math.sqrt(ihash(i + 411, j + 97))
    x[k] = (i + 0.5 * (j & 1)) * COL.S + r * Math.cos(a)
    z[k] = j * DZ + r * Math.sin(a)
    w[k] = COL.S * COL.S * 0.2 * (ihash(i + 57, j - 211) - 0.5)
    own[k] = ihash(i - 83, j + 319)
    const h = lieAt(x[k], z[k])[0]
    base[k] = h
    // How high it stands: the lie of the headland taken in uneven steps, a few neighbours to a step; and each a little higher or
    // lower than those beside it, now and then one broken off short or standing up out of them
    const deep = sstep(-0.5, -2, h), step = lerp(0.27, 0.5, deep)
    const f = (h + 0.3 * step * (tnoise(x[k] * 0.62 + 19, z[k] * 0.62 + 83) * 2 - 1)) / step + 0.35 * tnoise(x[k] * 0.2 + 2, z[k] * 0.2 + 29), q = Math.floor(f)
    let t = lerp(h, (q + sstep(0.35, 0.65, f - q) - 0.17) * step, 0.8)
    const r1 = ihash(i + 733, j + 5), r2 = ihash(i - 19, j - 547)
    t += (r1 - 0.5) * 0.15 * (1 + deep)
    if (r2 < 0.1) t -= 0.08 + 0.17 * ihash(i, j + 901)
    else if (r2 > 0.9) t += 0.07 + 0.15 * ihash(i, j + 902)
    top[k] = t
    const lean = 0.055 * ihash(i + 29, j + 77), b = ihash(i + 3, j + 611) * 6.2832
    tx[k] = lean * Math.cos(b)
    tz[k] = lean * Math.sin(b)
  }
  return { x, z, w, top, tx, tz, own, base, n }
}
// which column stands at (x, z)
function nearest(s, x, z) {
  const j0 = Math.round(z / DZ), best = [-1, 1e9]
  for (let j = j0 - 2; j <= j0 + 2; j++) {
    if (j < -NJ || j > NJ) continue
    const i0 = Math.round(x / COL.S - 0.5 * (j & 1))
    for (let i = i0 - 2; i <= i0 + 2; i++) {
      if (i < -NI || i > NI) continue
      const k = siteId(i, j), dx = x - s.x[k], dz = z - s.z[k], d = dx * dx + dz * dz - s.w[k]
      if (d < best[1]) { best[0] = k; best[1] = d }
    }
  }
  return best[0]
}
const faceAt = (s, k, x, z) => s.top[k] + s.tx[k] * (x - s.x[k]) + s.tz[k] * (z - s.z[k])

// column k's cell: its corners in order, and which neighbour lies across the side that follows each
const _px = new Float64Array(32), _pz = new Float64Array(32), _pn = new Int32Array(32), _qx = new Float64Array(32), _qz = new Float64Array(32), _qn = new Int32Array(32)
function cell(s, i, j) {
  const k = siteId(i, j), ax = s.x[k], az = s.z[k], R = COL.S * 1.6
  let n = 4
  _px[0] = ax - R; _pz[0] = az - R; _px[1] = ax + R; _pz[1] = az - R; _px[2] = ax + R; _pz[2] = az + R; _px[3] = ax - R; _pz[3] = az + R
  _pn.fill(-1, 0, 4)
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    if (!di && !dj) continue
    const jj = j + dj, ii = i + di
    if (jj < -NJ || jj > NJ || ii < -NI || ii > NI) continue
    const b = siteId(ii, jj), bx = s.x[b], bz = s.z[b], nx = 2 * (bx - ax), nz = 2 * (bz - az), c = bx * bx + bz * bz - ax * ax - az * az - s.w[b] + s.w[k]
    let m = 0
    for (let a = 0; a < n; a++) {
      const o = a + 1 === n ? 0 : a + 1, da = nx * _px[a] + nz * _pz[a] - c, db = nx * _px[o] + nz * _pz[o] - c
      if (da <= 0) { _qx[m] = _px[a]; _qz[m] = _pz[a]; _qn[m++] = _pn[a] }
      if (da <= 0 !== db <= 0) {
        const t = da / (da - db)
        _qx[m] = _px[a] + (_px[o] - _px[a]) * t
        _qz[m] = _pz[a] + (_pz[o] - _pz[a]) * t
        _qn[m++] = da <= 0 ? b : _pn[a]
      }
    }
    n = m
    _px.set(_qx.subarray(0, n)); _pz.set(_qz.subarray(0, n)); _pn.set(_qn.subarray(0, n))
    if (n < 3) return 0
  }
  return n
}

// The mesh. A column's top is a little hollow in its middle and worn round at its rim; where a lower one stands beside it, its side
// shows down to that one. Each point has which column it is of (aCol: the middle of it x, z, how high it stands, a number of its
// own) and how far it lies from its rim (aRim.x: in from it on the top, down from it on a side; aRim.y: 0 on the top, 1 on a side)
function mesh(s) {
  const pos = [], nor = [], col = [], rim = [], idx = []
  let count = 0, tall = -9
  const put = (x, y, z, nx, ny, nz, k, r, side) => {
    pos.push(x, y, z)
    const l = Math.hypot(nx, ny, nz) || 1
    nor.push(nx / l, ny / l, nz / l)
    col.push(s.x[k], s.z[k], s.top[k], s.own[k])
    rim.push(r, side)
    return pos.length / 3 - 1
  }
  for (let j = -NJ + 2; j <= NJ - 2; j++) for (let i = -NI + 2; i <= NI - 2; i++) {
    const k = siteId(i, j)
    if (s.base[k] < COL.LOW || Math.hypot(s.x[k], s.z[k]) > COL.R) continue
    const n = cell(s, i, j)
    if (!n) continue
    count++
    if (s.top[k] > tall) tall = s.top[k]
    const cx = s.x[k], cz = s.z[k], o = s.own[k]
    // (its sides' inward ways, and how near the nearest of them comes to its middle)
    const ix = [], iz = []
    let near = 1
    for (let a = 0; a < n; a++) {
      const b = (a + 1) % n, ex = _px[b] - _px[a], ez = _pz[b] - _pz[a], l = Math.hypot(ex, ez) || 1e-6
      let nx = -ez / l, nz = ex / l
      const d = (cx - _px[a]) * nx + (cz - _pz[a]) * nz
      if (d < 0) { nx = -nx; nz = -nz }
      near = Math.min(near, Math.abs(d))
      ix.push(nx); iz.push(nz)
    }
    const worn = Math.min(0.036 + 0.04 * ihash(i + 5, j + 43), 0.4 * near), drop = 0.45 * worn + 0.012, dish = 0.008 + 0.022 * o
    const nxT = -s.tx[k], nzT = -s.tz[k], mid = put(cx, s.top[k] - dish, cz, nxT, 1, nzT, k, 0.26, 0)
    const inner = [], outer = [], oy = []
    for (let a = 0; a < n; a++) {
      const p = (a + n - 1) % n, sx = ix[p] + ix[a], sz = iz[p] + iz[a], q = 1 + ix[p] * ix[a] + iz[p] * iz[a]
      const g = worn / Math.max(q, 0.35), x1 = _px[a] + sx * g, z1 = _pz[a] + sz * g, l = Math.hypot(sx, sz) || 1
      // (a hollow top's rim leans in to the middle, its worn edge out)
      inner.push(put(x1, faceAt(s, k, x1, z1), z1, nxT + 0.09 * (sx / l), 1, nzT + 0.09 * (sz / l), k, worn, 0))
      const y = faceAt(s, k, _px[a], _pz[a]) - drop
      oy.push(y)
      outer.push(put(_px[a], y, _pz[a], nxT - 0.95 * (sx / l), 1, nzT - 0.95 * (sz / l), k, 0, 0))
    }
    // (how far down the side toward the a-th of those next to it goes at its corner c: well under that one's rim, which is worn down by up to 5 cm. Where they
    // only just met, or two sides of one column ended at two depths, the sky shone through in dots)
    const foot = (a, c) => (_pn[a] < 0 ? 9 : s.base[_pn[a]] < COL.LOW ? COL.LOW - 2.5 : faceAt(s, _pn[a], _px[c], _pz[c]) - 0.1)
    for (let a = 0; a < n; a++) {
      const b = (a + 1) % n
      idx.push(mid, inner[b], inner[a], inner[a], inner[b], outer[b], inner[a], outer[b], outer[a])
      // the side it shows over the one next to it
      if (oy[a] - foot(a, a) < 1e-3 && oy[b] - foot(a, b) < 1e-3) continue
      const y0 = Math.min(oy[a], foot(a, a), foot((a + n - 1) % n, a)), y1 = Math.min(oy[b], foot(a, b), foot(b, b))
      const nx = -ix[a], nz = -iz[a]
      const v0 = put(_px[a], oy[a], _pz[a], nx, 0.12, nz, k, 0, 1), v1 = put(_px[b], oy[b], _pz[b], nx, 0.12, nz, k, 0, 1)
      const v2 = put(_px[b], y1, _pz[b], nx, 0, nz, k, oy[b] - y1, 1), v3 = put(_px[a], y0, _pz[a], nx, 0, nz, k, oy[a] - y0, 1)
      idx.push(v0, v1, v2, v0, v2, v3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(col), 4))
  g.setAttribute('aRim', new THREE.BufferAttribute(new Float32Array(rim), 2))
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 80)
  return { geometry: g, count, tall }
}

// ---- how the swell comes in ----------------------------------------------------------------------------
// Two swells from the open sea: the main one from the north-east, straight onto the causeway and the mound's far side, and a
// lesser one from the south, on the side that lies in the lee of the first. Each runs round the headland as real ones do:
// slower where it is shallow, so its crests turn in toward the stone; hardly at all through the mound; and little of it gets
// round behind. That is worked out over the plan: how far each point lies along the way a crest comes to it (m of deep water),
// less how far that would be with nothing in the way, and how much of the swell is left there.
export const SWELL_WAYS = HEADLAND.SWELL
function travel(D, h, n, cellM) {
  const N = n * n, T = new Float32Array(N).fill(1e9), A = new Float32Array(N), done = new Uint8Array(N), half = (n - 1) / 2
  const slow = (y) => (y < 0 ? 0.4 + 0.6 * Math.sqrt(sstep(0, 3.6, -y)) : Math.max(0.1, 0.4 - 0.55 * y))
  const loss = (y) => 0.3 * sstep(-0.05, 0.25, y) + 2.6 * sstep(0.4, 0.8, y)
  // (a heap of [when, which])
  const hw = [], hi = []
  const push = (w, i) => { let c = hw.length; hw.push(w); hi.push(i); while (c > 0) { const p = (c - 1) >> 1; if (hw[p] <= w) break; hw[c] = hw[p]; hi[c] = hi[p]; c = p } hw[c] = w; hi[c] = i }
  const pop = () => {
    const r = hi[0], w = hw.pop(), i = hi.pop(), l = hw.length
    if (l) { let c = 0; for (;;) { let m = 2 * c + 1; if (m >= l) break; if (m + 1 < l && hw[m + 1] < hw[m]) m++; if (hw[m] >= w) break; hw[c] = hw[m]; hi[c] = hi[m]; c = m } hw[c] = w; hi[c] = i }
    return r
  }
  const plain = (i) => ((i % n) - half) * cellM * D[0] + (Math.floor(i / n) - half) * cellM * D[1]
  const seed = (i) => { const t = plain(i); if (t < T[i]) { T[i] = t; A[i] = 1; push(t, i) } }
  for (let a = 0; a < n; a++) { seed(D[0] > 0 ? a * n : a * n + n - 1); seed(D[1] > 0 ? a : (n - 1) * n + a) }
  while (hw.length) {
    const i = pop()
    if (done[i]) continue
    done[i] = 1
    const x = i % n, y = (i - x) / n
    if (A[i] < 0) A[i] = 0
    for (let q = 0; q < 4; q++) {
      const xx = x + (q === 0 ? 1 : q === 1 ? -1 : 0), yy = y + (q === 2 ? 1 : q === 3 ? -1 : 0)
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
      const o = yy * n + xx
      if (done[o]) continue
      const l = xx > 0 && done[o - 1] ? T[o - 1] : 1e9, r = xx < n - 1 && done[o + 1] ? T[o + 1] : 1e9, u = yy > 0 && done[o - n] ? T[o - n] : 1e9, d = yy < n - 1 && done[o + n] ? T[o + n] : 1e9
      const a = Math.min(l, r), b = Math.min(u, d), f = cellM / slow(h[o])
      const t = Math.abs(a - b) >= f ? Math.min(a, b) + f : 0.5 * (a + b + Math.sqrt(2 * f * f - (a - b) * (a - b)))
      if (t < T[o]) {
        T[o] = t
        const wa = Math.max(t - a, 0) * (a < 1e8), wb = Math.max(t - b, 0) * (b < 1e8), ia = l < r ? o - 1 : o + 1, ib = u < d ? o - n : o + n
        A[o] = (((wa ? wa * A[ia] : 0) + (wb ? wb * A[ib] : 0)) / Math.max(wa + wb, 1e-9)) * Math.exp(-cellM * loss(h[o]))
        push(t, o)
      }
    }
  }
  // (what has turned far off its way has lost most of itself to that)
  const off = new Float32Array(N)
  blur(T, n, 2); blur(T, n, 1)
  for (let i = 0; i < N; i++) {
    const x = i % n, y = (i - x) / n, gx = T[y * n + Math.min(x + 1, n - 1)] - T[y * n + Math.max(x - 1, 0)], gy = T[Math.min(y + 1, n - 1) * n + x] - T[Math.max(y - 1, 0) * n + x], l = Math.hypot(gx, gy) || 1
    A[i] *= sstep(-0.75, 0.62, (gx * D[0] + gy * D[1]) / l)
    off[i] = T[i] - plain(i)
  }
  blur(A, n, 3); blur(A, n, 3)
  return { off, left: A }
}
function blur(a, n, r) {
  const t = new Float32Array(a.length), w = 1 / (2 * r + 1)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let k = -r; k <= r; k++) s += a[y * n + clamp(x + k, 0, n - 1)]; t[y * n + x] = s * w }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let k = -r; k <= r; k++) s += t[clamp(y + k, 0, n - 1) * n + x]; a[y * n + x] = s * w }
}

function iced() {
  const t0 = performance.now(), n = COL.N, m = buildIce(n, COL.SIZE, blur), b = seaRound(m.plan, m.h, m.step, m)
  b.hits = hitsOf(b)
  b.ms = performance.now() - t0
  return b
}
function build() {
  const t0 = performance.now(), n = COL.N, cellM = COL.SIZE / n
  const plan = new Float32Array(n * n * 4), h = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, l = lieAt((i + 0.5) * cellM - COL.SIZE / 2, (j + 0.5) * cellM - COL.SIZE / 2)
    h[k] = l[0]
    plan[k * 4] = l[0]; plan[k * 4 + 1] = l[1]; plan[k * 4 + 2] = l[2]; plan[k * 4 + 3] = 1
  }
  // (a wave feels its way in by each column, not by how they lie together: it is late over a tall one and early over a low one, so its front is ragged)
  const s = sites(), step = new Float32Array(n * n)
  for (let k = 0; k < n * n; k++) {
    const x = ((k % n) + 0.5) * cellM - COL.SIZE / 2, z = (Math.floor(k / n) + 0.5) * cellM - COL.SIZE / 2
    step[k] = h[k] < COL.LOW + 0.5 || Math.hypot(x, z) > COL.R - 1 ? h[k] : s.top[nearest(s, x, z)]
  }
  const b = seaRound(plan, h, step, { sites: s, ...mesh(s) })
  b.hits = hitsOf(b)
  b.ms = performance.now() - t0
  return b
}
// h: how high what stands in the sea lies, over the plan; step: the same, as a wave feels it; m: the rest of what is known of it
function seaRound(plan, h, step, m) {
  const n = COL.N, way = new Float32Array(n * n * 4)
  SWELL_WAYS.forEach((D, c) => {
    const { off, left } = travel(D, step, n, COL.SIZE / n)
    for (let k = 0; k < n * n; k++) {
      // (it stands up as it comes over the shelf)
      way[k * 4 + 2 * c] = off[k]
      way[k * 4 + 2 * c + 1] = left[k] * (1 + 0.55 * sstep(-2.2, -0.15, h[k]))
    }
  })
  const tex = (data) => { const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t }
  return { ...m, plan, way, planTex: tex(plan), wayTex: tex(way), ms: 0 }
}

// ---- asked by the game ---------------------------------------------------------------------------------
// the plan (or the swell's way) at (x, z), one of its numbers, read as the card reads it
function read(a, x, z, ch) {
  const n = COL.N, u = clamp(((x + COL.SIZE / 2) / COL.SIZE) * n - 0.5, 0, n - 1.001), v = clamp(((z + COL.SIZE / 2) / COL.SIZE) * n - 0.5, 0, n - 1.001)
  const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = (j * n + i) * 4 + ch, r = n * 4
  return (a[k] * (1 - f) + a[k + 4] * f) * (1 - g) + (a[k + r] * (1 - f) + a[k + r + 4] * f) * g
}
export const planAt = (x, z, ch) => (B ? read(B.plan, x, z, ch) : 0)
// how high the stone stands at (x, z): the top of the column there
export function basaltH(x, z) {
  if (!B) return 0
  if (B.heightAt) return B.heightAt(x, z)
  const k = nearest(B.sites, x, z)
  return k < 0 || B.sites.base[k] < COL.LOW || Math.hypot(B.sites.x[k], B.sites.z[k]) > COL.R ? COL.LOW - 2.5 : faceAt(B.sites, k, x, z)
}
// how well grass grows at (x, z) (0..1), as the paint bake has it (LAND 8)
export function basaltVeg(x, z) {
  const dens = planAt(x, z, 2)
  return clamp(1.12 * dens + 1.1 * (tfbm(x * 1.25 + 5, z * 1.25 + 11) - 0.5)) * sstep(0.02, 0.14, dens)
}

// ---- the sea's state ----
// The waves now: of each, how many of its crests to a metre (x 2 pi), how far aslant of the swell it runs, how high it stands (m) and
// where it is in its beat. The first three are the main swell's, the rest the lesser one's. (Also swellAt in shaders.js: keep the two
// in step.) high: how high the highest stand over the sea at rest (m)
const WAVES = [
  // [m from crest to crest, s from one to the next, share of the height, aslant, where in its beat]
  [13.5, 4.1, 0.56, 0, 0], [9.6, 3.45, 0.32, 0.24, 2.1], [6.3, 2.7, 0.17, -0.34, 4.4],
  [10.4, 3.7, 0.4, 0.1, 1.2], [6.9, 2.9, 0.22, -0.3, 5.1],
]
export const sea = { w: WAVES.map(() => new THREE.Vector4()), high: 0, level: 0, t: 0, size: 0 }
// (and as the shaders take them: a number of each wave to a row. SWELLS in shaders.js)
export const SWELLU = { uSwA: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) }, uSwB: { value: Array.from({ length: 5 }, () => new THREE.Vector2()) }, uSwK: { value: new THREE.Vector4() } }
// t: the sea's clock (s); surf: how rough it is (0 a calm day's .. 1 a storm's); size: P.basalt.surf; foam: P.basalt.foam
export function setSea(t, surf, size = 1, foam = 1, level = 0) {
  const H = (0.055 + 0.46 * surf) * size
  sea.t = t; sea.level = level; sea.size = H; sea.high = 0
  WAVES.forEach(([L, T, a, m, ph], i) => {
    const w = (2 * Math.PI) / T, to = (i < 3 ? SWELLU.uSwA : SWELLU.uSwB).value, at = i < 3 ? i : i - 3
    sea.w[i].set((2 * Math.PI) / L, m, a * H, (((w * t - ph) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI))
    ;[sea.w[i].x, m, a * H, sea.w[i].w, w].forEach((v, r) => to[r].setComponent(at, v))
    if (i < 3) sea.high += a * H * 1.62
  })
  SWELLU.uSwK.value.set(level, sea.high, surf * Math.min(size, 1.5), foam)
}
// how high the sea stands at (x, z), dt s from now (m)
export function swellAt(x, z, dt = 0) {
  if (!B) return sea.level
  let h = 0
  for (let c = 0; c < 2; c++) {
    const [dx, dz] = SWELL_WAYS[c], s = x * dx + z * dz + read(B.way, x, z, 2 * c), q = -x * dz + z * dx, left = read(B.way, x, z, 2 * c + 1)
    for (let i = c ? 3 : 0; i < (c ? 5 : 3); i++) {
      const w = sea.w[i], th = w.x * (s + w.y * q) - w.w - (dt * 2 * Math.PI) / WAVES[i][1]
      h += left * w.z * shape(th)
    }
  }
  return over(sea.level + h, read(B.plan, x, z, 0))
}
// (it thins out as it runs up over the stone, to nothing at its front: so there it finds its way between the columns. y: how high it would stand; g: how high
// the stone lies, smoothly)
const over = (y, g) => (y > g ? g + (y - g) * (1 - Math.exp((g - y) / THIN)) : y)
const THIN = HEADLAND.THIN
// (a wave's shape: its crest narrower than its trough, and steeper in front than behind)
const shape = (th) => { const a = th + 0.42 * (1 - Math.cos(th)), c = 0.5 + 0.5 * Math.cos(a); return 2.1 * Math.pow(c, 1.4) - 0.9 }
// the water at (x, z), where the stone stands g high: the sea's height there, or a height under the stone where it is dry
export const seaOver = (x, z, g = basaltH(x, z)) => { const y = swellAt(x, z); return y > g ? y : Math.min(sea.level, g - 0.05) }

// where a ray meets the stone or the sea (from o along the unit way d, at most far m off): how far along it, or -1
export function meets(o, d, far = 60) {
  if (!B || d.y >= -1e-3) return -1
  const top = Math.max(B.tall + 0.05, sea.high + sea.level), y = (x, z) => Math.max(basaltH(x, z), swellAt(x, z))
  let t = Math.max((o.y - top) / -d.y, 0), last = t
  const end = Math.min((o.y - sea.level + sea.high) / -d.y, far), step = 0.07
  for (; t <= end + step; t += step) {
    if (o.y + d.y * t <= y(o.x + d.x * t, o.z + d.z * t)) {
      let a = last, b = t
      for (let i = 0; i < 7; i++) { const m = 0.5 * (a + b); if (o.y + d.y * m <= y(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m }
      return b
    }
    last = t
  }
  return -1
}

// Where the swell breaks on the stone: spots along its edge that face it, a stride or two apart, with the way out to sea from each
function hitsOf(b) {
  const out = []
  for (let k = 0; k < 9000 && out.length < 46; k++) {
    const r = 24 * Math.sqrt(ihash(k, 17)), a = 6.2832 * ihash(k, 91), x = r * Math.cos(a), z = r * Math.sin(a), e = read(b.plan, x, z, 1)
    if (e < -0.35 || e > 0.55) continue
    const E = 0.5, gx = read(b.plan, x + E, z, 1) - read(b.plan, x - E, z, 1), gz = read(b.plan, x, z + E, 1) - read(b.plan, x, z - E, 1), l = Math.hypot(gx, gz) || 1
    const ox = gx / l, oz = gz / l
    let hit = 0, c = 0
    SWELL_WAYS.forEach((D, i) => { const f = -(ox * D[0] + oz * D[1]) * read(b.way, x, z, 2 * i + 1) * (i ? 0.6 : 1); if (f > hit) { hit = f; c = i } })
    // (deep water right before it: over a broad shelf a wave has spent itself)
    if (hit < 0.45 || read(b.plan, x + 2 * ox, z + 2 * oz, 0) > -0.55 || out.some((o) => Math.hypot(o.x - x, o.z - z) < 2.1)) continue
    out.push({ x: x + 0.15 * ox, z: z + 0.15 * oz, ox, oz, hit, c, was: 0, id: out.length })
  }
  return out
}
