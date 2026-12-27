import * as THREE from 'three'
import { tfbm, tnoise } from './fields.js'

// The land under the Rocky Falls' rim: a horseshoe of pools that step down into one basin, and the ridges of rock that stand between them. All of it comes out of a short list (cascade, in CRAGS.falls: crags.js):
// the basin, that lies wherever nothing else is; pools, each at a height of its own; and ridges, each of a few broad levels of turf (tiers) that step down toward the gorge.
// A pool's water is held in by the ridges, and by nothing else: wherever its edge runs free of them it goes over, all along there from the one rock to the next (falls). So nowhere does a wall or a rim run beside
// the water. The ridges, and what the pools stand on, are one skin of rock (massif.js), as the Rocky Snow's cliff is; only the few boulders in the water are rocks of the kit (stones.js).
// Seen once from above, they tell how high the rock stands where, and the turf is laid on them right out to where it breaks off (settle). From that come one fine picture of the land (how high it is, how high the water
// stands there, how open it lies) and one of the water (which way it runs, how near a fall comes down, how far the shore is)
//
//   pools:    { y, blobs: [[at, r, turn]], deep (m), bites: the same, taken out of it }      (the lowest first)
//   ridges:   [[{ top, blobs, tilt }, ..], ..]: their tiers, the highest first; tilt: how much lower it lies for each m down the way the river falls
//   boulders: [at, how high it stands out of the water (m), how large it is (m), its shape]
export const CASC = { half: 22, n: 704 } // the window round the middle (m), its points across
const FLOW = 352, COARSE = 176 // (the water's picture; and what its current is worked out on)
const TAU = 2 * Math.PI
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const G = 5.4, DRAG = 0.55 // (as the falls have it: falls.js)
const LOOSE = ['boulder0', 'rolled1', 'boulder1', 'wedge0', 'boulder3', 'wedge2'] // (what lies in the water: rockkinds.js)
export const CUT = 0.3 // how far under its turf (m) the rock may lie before that has nothing left to lie on

export function cascadeOf(C, { way, vale, inland, end }) {
  const { half, n } = CASC, cell = (2 * half) / n, N = n * n, at = (i) => (i + 0.5) * cell - half, idx = (x) => clamp(Math.floor((x + half) / cell), 0, n - 1)
  const read = (A, x, z, m = n) => { const c = (2 * half) / m, u = clamp((x + half) / c - 0.5, 0, m - 1.001), v = clamp((z + half) / c - 0.5, 0, m - 1.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return lerp(lerp(A[j * m + i], A[j * m + i + 1], f), lerp(A[(j + 1) * m + i], A[(j + 1) * m + i + 1], f), g) }
  // ---- what its outlines are uneven by ----
  const M = n / 2, bend = new Float32Array(M * M), hue = new Float32Array(M * M)
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = (i + 0.5) * 2 * cell - half + 400, z = (j + 0.5) * 2 * cell - half + 300
    bend[j * M + i] = 1.5 * (tfbm(x * 0.36, z * 0.36) - 0.5) + 0.42 * (Math.abs(tnoise(x * 0.95 + 7, z * 0.95 + 3) - 0.5) * 2 - 0.5) + 0.2 * (Math.abs(tnoise(x * 2.3 + 1, z * 2.3 + 9) - 0.5) * 2 - 0.5) + 0.16 * (tnoise(x * 1.5 + 21, z * 1.5 + 5) - 0.5)
    hue[j * M + i] = tfbm(x * 0.7 + 40, z * 0.7 + 11)
  }
  const shift = (x, z) => read(bend, x, z, M), tone = (x, z) => read(hue, x, z, M)
  const blob = ([p, r, turn = 0]) => {
    const a = turn * (Math.PI / 180), c = Math.cos(a), s = Math.sin(a), ax = way[0] * c + way[1] * s, az = way[1] * c - way[0] * s, m = Math.min(...r)
    return { at: p, r, reach: Math.max(...r), d: (x, z) => { const dx = x - p[0], dz = z - p[1], u = Math.abs(dx * ax + dz * az) / r[0], v = Math.abs(dx * az - dz * ax) / r[1], far = (Math.max(u, v) - 1) * m; return far > 5 ? far : ((u ** 2.4 + v ** 2.4) ** (1 / 2.4) - 1) * m } } // (far off it is only told that it is)
  }
  const shape = (o, k, e) => { const blobs = o.blobs.map(blob), bites = (o.bites ?? []).map(blob); return { ...o, blobs, d: (x, z) => { let d = 1e3; for (const b of blobs) d = d > 900 ? b.d(x, z) : smin(d, b.d(x, z), k); for (const b of bites) d = Math.max(d, -b.d(x, z)); return d + e * shift(x, z) } } }
  const basin = { y: C.basin.y, deep: C.basin.deep ?? 2, id: 0 }
  const pools = [basin, ...C.pools.map((p, i) => ({ ...shape(p, 1.4, 0.75), id: i + 1, deep: p.deep ?? 1.1 }))]
  const tiers = C.ridges.flatMap((g, ridge) => g.map((t) => {
    const q = shape(t, 0.9, 0.34), [cx, cz] = q.blobs[0].at, k = t.tilt ?? 0.045
    // (how high its turf lies: it leans a little the way the river falls, and rolls)
    return Object.assign(q, { ridge, id: 0, lie: (x, z) => t.top - k * ((x - cx) * way[0] + (z - cz) * way[1]) + 0.3 * (tone(x, z) - 0.5) })
  }))
  tiers.forEach((t, i) => { t.id = i })
  // which of them lies at (x, z)
  const poolAt = (x, z, m = 0) => { for (let i = pools.length - 1; i > 0; i--) if (pools[i].d(x, z) < m) return pools[i]; return basin }
  const held = (x, z, y, m) => tiers.some((t) => t.top > y + 0.15 && t.d(x, z) < -m)
  // right round where d is 0: points 0.1 m apart, and which way is out there; the first follows on the last
  function round(d, from) {
    const slope = (x, z, h = 0.07) => [(d(x + h, z) - d(x - h, z)) / (2 * h), (d(x, z + h) - d(x, z - h)) / (2 * h)]
    const onto = (x, z) => { for (let i = 0; i < 4; i++) { const [gx, gz] = slope(x, z), g = gx * gx + gz * gz || 1, k = clamp(d(x, z) / g, -0.2, 0.2); x -= gx * k; z -= gz * k } return [x, z] }
    let t = 0
    while (d(from[0] + t, from[1]) < 0) t += 0.05
    let at = onto(from[0] + t, from[1])
    const line = [], [x0, z0] = at
    for (let i = 0; i < 1600; i++) {
      const [gx, gz] = slope(...at), g = Math.hypot(gx, gz) || 1
      line.push([at[0], at[1], gx / g, gz / g])
      at = onto(at[0] - (gz / g) * 0.1, at[1] + (gx / g) * 0.1)
      if (i > 12 && Math.hypot(at[0] - x0, at[1] - z0) < 0.09) break
    }
    return line
  }
  // ---- where the water goes over: wherever a pool ends and no rock holds it in. From the one side of that to the other (lip: x, z, which way it leaves it there) ----
  const by = (f, x, z) => [(x - f.x) * f.dx + (z - f.z) * f.dz, (z - f.z) * f.dx - (x - f.x) * f.dz] // (how far on from its edge, and how far to its side)
  const edges = [], falls = []
  for (const p of pools.slice(1)) {
    const line = round(p.d, p.blobs[0].at), free = line.map(([x, z, nx, nz]) => Math.hypot(x, z) < 20.3 && inland(x, z) < -0.3 && end(x, z) < -0.3 && !held(x, z, p.y, 0.14) && poolAt(x - nx * 0.2, z - nz * 0.2) === p && poolAt(x + nx * 0.5, z + nz * 0.5).y < p.y - 0.3)
    // (a stretch no longer than a stride that is held between two that are not lies under water)
    const runs = [], first = free.indexOf(false)
    if (first < 0) continue
    for (let i = 0, run = null; i <= line.length; i++) {
      const k = (first + i) % line.length
      if (i < line.length && free[k]) { if (!run) { run = runs.at(-1); if (!run || i - run.last > 5) runs.push((run = { at: [], last: 0 })); else for (let j = run.last + 1; j < i; j++) run.at.push(line[(first + j) % line.length]) } run.at.push(line[k]); run.last = i } else run = null
    }
    for (const run of runs) {
      const m = run.at.length
      if (m < 8) continue
      // which way the water leaves it: square to the edge, evened out over a stride or two
      const way1 = run.at.map((_, i) => { let x = 0, z = 0; for (let j = Math.max(0, i - 12); j <= Math.min(m - 1, i + 12); j++) { x += run.at[j][2]; z += run.at[j][3] } const l = Math.hypot(x, z) || 1; return [x / l, z / l] })
      let mx = 0, mz = 0
      for (const [x, z] of way1) { mx += x; mz += z }
      const ml = Math.hypot(mx, mz) || 1, bent = m > 60 ? 0.12 : 0.4
      let lip = run.at.map(([x, z], i) => { const a = lerp(way1[i][0], mx / ml, bent), b = lerp(way1[i][1], mz / ml, bent), l = Math.hypot(a, b) || 1; return [x, z, a / l, b / l] })
      for (let k = 0; k < 2; k++) lip = lip.map((q, i) => (i && i < m - 1 ? [0.25 * lip[i - 1][0] + 0.5 * q[0] + 0.25 * lip[i + 1][0], 0.25 * lip[i - 1][1] + 0.5 * q[1] + 0.25 * lip[i + 1][1], q[2], q[3]] : q))
      const long = 0.1 * (m - 1), q = lip[m >> 1], v = p.y - basin.y > 6 ? 2.1 : 1.7
      const fallsTo = (x, z, dx, dz) => {
        let to = poolAt(x + dx * 1.1, z + dz * 1.1), y = to.y, out = 0
        for (let i = 0; i < 2; i++) { const T = Math.sqrt((2 * Math.max(p.y - y, 0.1)) / G) * 1.06; out = (v * (1 - Math.exp(-DRAG * T))) / DRAG; to = poolAt(x + dx * out, z + dz * out); y = end(x + dx * out, z + dz * out) > 0 ? -vale - 12 : Math.min(to.y, p.y - 0.3) }
        return { out, y, to: to.id }
      }
      // (in pieces no wider than a few strides, each as good as straight: what asks where the water comes down asks them)
      const n1 = Math.max(1, Math.round(long / 2.4)), mine = []
      for (let i = 0; i < n1; i++) {
        const [x, z, dx, dz] = lip[Math.round(((i + 0.5) / n1) * (m - 1))], F = fallsTo(x, z, dx, dz)
        mine.push({ from: p.id, x, z, dx, dz, half: (0.5 * long) / n1 + 0.05, v, y: p.y, out: F.out, drop: p.y - F.y, foot: [x + dx * F.out, z + dz * F.out], to: F.to })
      }
      falls.push(...mine)
      const drop = Math.max(...mine.map((f) => f.drop)), e = { from: p.id, to: mine[n1 >> 1].to, x: q[0], z: q[1], dx: q[2], dz: q[3], lip, y: p.y, v, drop, wide: drop > 5 ? 0.2 : 0.1, mist: drop > 5 ? 0.7 : drop > 2.5 ? 0.13 : 0 }
      edges.push(e)
    }
  }
  // (and what comes down into it from over its rim)
  const into = (C.into ?? []).map((f) => ({ x: f.at[0], z: f.at[1], dx: f.way[0], dz: f.way[1], half: f.half, reach: f.reach }))
  // whether (x, z) lies in the way of a fall: where the water draws in to it (up m before the edge), under it, or where it comes down (on m past that); m: to each side of it
  const falling = (x, z, m = 0.5, up = 2.2, on = 1) => falls.some((f) => { const [a, b] = by(f, x, z); return a > -up && a < f.out + on && Math.abs(b) < f.half + m }) || into.some((f) => { const [a, b] = by(f, x, z); return a > -2.5 && a < f.reach + on && Math.abs(b) < f.half + m })

  // ---- the rock ----
  // Its skins (massif.js): one right round each tier, from its turf down into the water at its foot; and one under each edge the water goes over. line: x, z, which way is out, how high it is there, how far down it goes
  const footOf = (x, z, nx, nz) => { let y = 1e3; for (const t of [0.3, 0.9, 1.6]) for (const a of [-0.8, 0, 0.8]) { const p = poolAt(x + nx * t - nz * a, z + nz * t + nx * a); y = Math.min(y, p.y - Math.min(p.deep, 0.9)) } return y - 0.35 }
  const skins = tiers.map((t) => ({ kind: 'tier', of: t, line: round(t.d, t.blobs[0].at).map(([x, z, nx, nz]) => [x, z, nx, nz, t.lie(x, z), footOf(x, z, nx, nz)]) }))
  for (const e of edges) {
    const p = pools[e.from], on = (q, s) => { const out = []; for (let i = 1; i < 24 && (i < 7 || !tiers.some((t) => t.top > p.y && t.d(out.at(-1)[0], out.at(-1)[1]) < -0.75)); i++) out.push([q[0] - q[3] * s * 0.1 * i, q[1] + q[2] * s * 0.1 * i, q[2], q[3]]); return out }, side = Math.sign((e.lip[1][0] - e.lip[0][0]) * -e.lip[0][3] + (e.lip[1][1] - e.lip[0][1]) * e.lip[0][2]) || 1
    const line = [...on(e.lip[0], -side).reverse(), ...e.lip, ...on(e.lip.at(-1), side)]
    skins.push({ kind: 'sill', of: p, line: line.map(([x, z, nx, nz]) => [x - nx * 0.1, z - nz * 0.1, nx, nz, p.y - 0.14, footOf(x, z, nx, nz)]) })
  }
  // and what lies in its pools, where the water is quiet
  const standing = [], some = rng(C.seed ?? 5), among = (a, b) => lerp(a, b, some())
  for (const [p, up, r, of] of C.boulders ?? []) {
    const q = poolAt(...p), foot = q.y - 0.75 * q.deep, shape = of ?? LOOSE[Math.floor(some() * LOOSE.length)]
    if (tiers.some((t) => t.d(...p) < 0.75 * r) || falling(...p, 0.5 * r)) continue
    standing.push({ shape, x: p[0], z: p[1], yaw: some() * TAU, H: q.y + up - foot, L: r * among(0.95, 1.25), W: r * among(0.8, 1), foot, flip: some() < 0.5 ? 1 : -1, loose: true })
  }

  // ---- the land, once it is known how high the rock stands (R: n x n points, m; -1e3 where there is none) ----
  const H = new Float32Array(N), own = new Uint8Array(N), lip = new Float32Array(N), head = new Float32Array(N), lev = new Float32Array(N), wet = new Uint8Array(N), off = new Float32Array(N), W1 = cell, W2 = cell * Math.SQRT2
  // (how far each place is from the nearest where mask is from)
  const far = (mask, from) => {
    const D = new Float32Array(N)
    for (let k = 0; k < N; k++) D[k] = mask[k] === from ? 0 : 1e3
    for (let j = 1; j < n; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; D[k] = Math.min(D[k], D[k - 1] + W1, D[k - n] + W1, D[k - n - 1] + W2, D[k - n + 1] + W2) }
    for (let j = n - 2; j >= 0; j--) for (let i = n - 2; i > 0; i--) { const k = j * n + i; D[k] = Math.min(D[k], D[k + 1] + W1, D[k + n] + W1, D[k + n + 1] + W2, D[k + n - 1] + W2) }
    return D
  }
  const picture = (a, m) => { const t = new THREE.DataTexture(a, m, m, THREE.RGBAFormat, THREE.FloatType); Object.assign(t, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); return t }
  const made = { tex: null, flow: null, sod: null, turf: null, sheets: null }
  const on = new Int8Array(N), sod = new Float32Array(4 * N)
  function settle(R) {
    H.fill(-1e3); head.fill(-1); own.fill(0); lip.fill(0); on.fill(-1)
    // which pool lies where; toward where it goes over its bed comes up, softly
    for (const p of pools.slice(1)) {
      const reach = (k, s) => idx((s < 0 ? Math.min : Math.max)(...p.blobs.map((b) => b.at[k] + s * (b.reach + 1.4)))), [i0, i1, j0, j1] = [reach(0, -1), reach(0, 1), reach(1, -1), reach(1, 1)], mine = falls.filter((f) => f.from === p.id)
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = at(i), z = at(j), k = j * n + i
        if (p.d(x, z) >= 0) continue
        own[k] = p.id
        lip[k] = mine.reduce((m, f) => { const [a, b] = by(f, x, z); return Math.max(m, sstep(-2.8, -0.3, a) * sstep(f.half + 1.0, f.half - 0.1, Math.abs(b)) * (a < 1.6 ? 1 : 0)) }, 0)
      }
    }
    // (and where a fall's edge is drawn a little further in than its pool reaches, the water ends at that)
    for (const e of edges) {
      const xs = e.lip.map((q) => q[0]), zs = e.lip.map((q) => q[1]), p = pools[e.from], to = pools[e.to]
      for (let j = idx(Math.min(...zs) - 0.5); j <= idx(Math.max(...zs) + 0.5); j++) for (let i = idx(Math.min(...xs) - 0.5); i <= idx(Math.max(...xs) + 0.5); i++) {
        const k = j * n + i, x = at(i), z = at(j)
        if (own[k] !== p.id) continue
        let near = 0.4, a = -1
        for (const q of e.lip) { const g = Math.hypot(x - q[0], z - q[1]); if (g < near) { near = g; a = (x - q[0]) * q[2] + (z - q[1]) * q[3] } }
        if (a > 0.01) own[k] = to.id
      }
    }
    for (let k = 0; k < N; k++) lev[k] = pools[own[k]].y
    // The turf on each tier: a sheet of its own, that ends where the rock under it breaks off (over: how far that is off, up and down (m); less than 0: there is none left there)
    made.sheets = tiers.map((t) => {
      const reach = (k, s) => idx((s < 0 ? Math.min : Math.max)(...t.blobs.map((b) => b.at[k] + s * (b.reach + 1)))), box = [reach(0, -1), reach(0, 1), reach(1, -1), reach(1, 1)], [i0, i1, j0, j1] = box, w = i1 - i0 + 1, over = new Float32Array(w * (j1 - j0 + 1)).fill(-1), lie = new Float32Array(over.length)
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i, q = (j - j0) * w + i - i0, x = at(i), z = at(j), d = t.d(x, z), y0 = t.lie(x, z) + 0.1 * sstep(0, 1.1, -d)
        lie[q] = y0
        if (d > 1.1) continue
        over[q] = d < -0.5 ? 1 : clamp(R[k] > -900 ? R[k] - y0 + CUT : -1, -1, 1)
        // (it lies close on the rock: over what stands a little higher, and down with it a little toward the edge)
        const y = (lie[q] = R[k] > -900 ? y0 + clamp(R[k] + 0.05 - y0, -0.2 * sstep(-1.2, -0.5, d), R[k] - y0 < 0.13 ? 0.18 : 0) : y0)
        if (over[q] <= 0 || y <= H[k] || y < lev[k]) continue
        H[k] = y
        on[k] = t.id
      }
      return { box, w, over, lie, of: t }
    })
    // (how far in from where it ends each place lies; and where grass roots: r how high (m; -1e3: nowhere there, 1e3: in the land, wherever that lies), ba from where in from the edge it has its light)
    {
      const turf = Uint8Array.from(on, (t, k) => (t >= 0 ? 1 : 0)), step1 = (k) => [1, -1, n, -n].some((o) => on[k + o] !== on[k] && Math.abs(H[k + o] - H[k]) > 0.4)
      for (let k = n; k < N - n; k++) if (turf[k] && step1(k)) turf[k] = 0
      const d = far(turf, 0)
      // (and past the turf it roots on the rock itself, wherever that is level enough beside it: on what broke off a little lower, and on heads that stand a little out of the turf)
      const flat = new Uint8Array(N)
      for (const t of tiers) {
        const reach = (k, s) => idx((s < 0 ? Math.min : Math.max)(...t.blobs.map((b) => b.at[k] + s * (b.reach + 1.4))))
        for (let j = reach(1, -1); j <= reach(1, 1); j++) for (let i = reach(0, -1); i <= reach(0, 1); i++) {
          const k = j * n + i, x = at(i), z = at(j)
          if (R[k] < -900 || R[k] < lev[k] + 0.15 || t.d(x, z) > 1.35 || R[k] - t.lie(x, z) > 0.55 || R[k] - t.lie(x, z) < -0.95 || inland(x, z) > -0.3 || (on[k] >= 0 && R[k] < H[k] + 0.05)) continue
          if (Math.max(Math.abs(R[k + 1] - R[k - 1]), Math.abs(R[k + n] - R[k - n])) < 1.7 * cell) flat[k] = 1
        }
      }
      // (not on what is no wider than a hand)
      const wide = far(flat, 0), ledge = far(Uint8Array.from(wide, (v) => (v > 0.1 && v < 900 ? 1 : 0)), 1)
      for (let k = 0; k < N; k++) {
        if (flat[k] && ledge[k] > 0.12) flat[k] = 0
        head[k] = d[k] < 900 && on[k] >= 0 ? d[k] : flat[k] ? 0.1 : -1
        let a = k
        if (on[k] >= 0) for (let t = 0; t < 6 && d[a] < 0.4; t++) { let m = a; for (const o of [1, -1, n, -n, n + 1, n - 1, 1 - n, -n - 1]) if (d[a + o] > d[m]) m = a + o; if (m === a) break; a = m }
        const x = at(k % n), z = at((k / n) | 0)
        sod[k * 4] = inland(x, z) > -0.3 ? 1e3 : on[k] >= 0 && H[k] > lev[k] + 0.1 && R[k] < H[k] + 0.05 ? H[k] : -1e3
        sod[k * 4 + 1] = 0
        if (flat[k]) { sod[k * 4] = R[k]; sod[k * 4 + 1] = 1 }
        sod[k * 4 + 2] = ((a % n) - (k % n)) * cell
        sod[k * 4 + 3] = (Math.floor(a / n) - Math.floor(k / n)) * cell
      }
    }
    // the water between: how far from the shore it is there, and its bed by that (it stands deep right by the rock); and how far from the water the land is
    for (let k = 0; k < N; k++) wet[k] = Math.max(H[k], R[k]) < lev[k] ? 1 : 0
    const shore = far(wet, 0), dry = far(wet, 1), bed = (k) => 1 - Math.exp(-(0.45 + shore[k]) / 0.95)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = at(i), z = at(j), p = pools[own[k]], e = end(x, z)
      off[k] = wet[k] ? -shore[k] : dry[k]
      if (wet[k]) H[k] = lerp(p.y - 0.05 - p.deep * bed(k) * (0.8 + 0.4 * tone(x, z)), p.y - 0.4, lip[k])
      if (e > -0.1 && on[k] < 0) H[k] = lerp(H[k], -vale - 9, sstep(-0.1, 0.5, e))
      if (e > 0.05) lev[k] = -99
    }
    // ---- how open each place lies: darker under what stands round it ----
    const open = new Float32Array(N).fill(1), sum = new Float64Array((n + 1) * (n + 1)), top = (k) => Math.max(H[k], R[k], lev[k], -vale - 1)
    for (let j = 0; j < n; j++) { let row = 0; for (let i = 0; i < n; i++) { row += top(j * n + i); sum[(j + 1) * (n + 1) + i + 1] = sum[j * (n + 1) + i + 1] + row } }
    const mean = (i, j, r) => { const a = Math.max(i - r, 0), b = Math.min(i + r + 1, n), c = Math.max(j - r, 0), d = Math.min(j + r + 1, n); return (sum[d * (n + 1) + b] - sum[c * (n + 1) + b] - sum[d * (n + 1) + a] + sum[c * (n + 1) + a]) / ((b - a) * (d - c)) }
    const r1 = Math.round(0.8 / cell), r2 = Math.round(2.2 / cell)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, h = top(k); open[k] = 1 / (1 + 0.42 * Math.max(mean(i, j, r1) - h, 0) + 0.3 * Math.max(mean(i, j, r2) - h, 0)) }

    // ---- the water's own picture ----
    // Which way it runs: in each pool from under what comes down into it to where it leaves that, round all that stands in it, as water without a whirl in it would (the slope of what is worked out here)
    const m = COARSE, cs = (2 * half) / m, P = new Float32Array(m * m), Q = new Float32Array(m * m), W = new Uint8Array(m * m), mid = (i) => (i + 0.5) * cs - half
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = idx(mid(j)) * n + idx(mid(i)); W[j * m + i] = wet[k] && lev[k] > -90 ? own[k] + 1 : 0 }
    const pour = (x, z, dx, dz, h, id, q) => { // (q: how much comes there, m2/s; less than 0: it goes)
      const cells = []
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { if (W[j * m + i] !== id + 1) continue; const a = (mid(i) - x) * dx + (mid(j) - z) * dz, b = Math.abs((mid(j) - z) * dx - (mid(i) - x) * dz); if (Math.abs(a) < 0.42 && b < h) cells.push(j * m + i) }
      for (const k of cells) Q[k] += q / cells.length
      return cells.length ? q : 0
    }
    const got = pools.map(() => 0), gone = pools.map(() => [])
    for (const f of falls) { if (f.to !== undefined && f.drop < 11.5) got[f.to] += pour(...f.foot, f.dx, f.dz, f.half, f.to, 2 * f.half * f.v); gone[f.from].push([f.x - f.dx * 0.4, f.z - f.dz * 0.4, f.dx, f.dz, f.half, 2 * f.half * f.v]) }
    for (const f of into) { const id = own[idx(f.z) * n + idx(f.x)]; got[id] += pour(f.x, f.z, f.dx, f.dz, f.half, id, 3 * f.half) }
    for (const f of C.out ?? []) { const l = Math.hypot(...f.at); gone[0].push([f.at[0] * (1 - 0.8 / l), f.at[1] * (1 - 0.8 / l), f.at[0] / l, f.at[1] / l, f.half, 2 * f.half]) }
    gone.forEach((list, id) => { const all = list.reduce((s, g) => s + g[5], 0); for (const [x, z, dx, dz, h, q] of list) pour(x, z, dx, dz, h, id, (-q / all) * got[id]) })
    for (let t = 0; t < 420; t++) for (let j = 1; j < m - 1; j++) for (let i = 1 + ((j + t) & 1); i < m - 1; i += 2) {
      const k = j * m + i, w = W[k]
      if (!w) continue
      let s = Q[k], c = 0
      if (W[k - 1] === w) { s += P[k - 1]; c++ } if (W[k + 1] === w) { s += P[k + 1]; c++ } if (W[k - m] === w) { s += P[k - m]; c++ } if (W[k + m] === w) { s += P[k + m]; c++ }
      if (c) P[k] += 1.86 * (s / c - P[k])
    }
    const VX = new Float32Array(m * m), VZ = new Float32Array(m * m)
    for (let j = 1; j < m - 1; j++) for (let i = 1; i < m - 1; i++) {
      const k = j * m + i, w = W[k]
      if (!w) continue
      const d = (a, b) => ((W[a] === w ? P[k] - P[a] : 0) + (W[b] === w ? P[b] - P[k] : 0)) / (((W[a] === w) + (W[b] === w) || 1) * cs), vx = -d(k - 1, k + 1), vz = -d(k - m, k + m), l = Math.hypot(vx, vz), s = Math.min(l, 2.2) / (l || 1)
      VX[k] = vx * s; VZ[k] = vz * s
    }
    for (const V of [VX, VZ]) for (let t = 0; t < 3; t++) { const U = V.slice(); for (let j = 1; j < m - 1; j++) for (let i = 1; i < m - 1; i++) { const k = j * m + i, w = W[k]; if (!w) continue; let s = 2 * U[k], c = 2; for (const o of [-1, 1, -m, m]) if (W[k + o] === w) { s += U[k + o]; c++ } V[k] = s / c } }
    // How near the nearest fall comes down (1: as far as its white water goes), and how far the shore is
    const run = new Float32Array(FLOW * FLOW * 4), land = [...falls.map((f) => ({ x: f.foot[0], z: f.foot[1], dx: f.dx, dz: f.dz, half: 0.9 * f.half + 0.12 * f.drop ** 0.5, reach: 0.55 + 0.42 * f.drop ** 0.6 })), ...into]
    for (const f of land) f.y = lev[idx(f.z) * n + idx(f.x)]
    for (let j = 0; j < FLOW; j++) for (let i = 0; i < FLOW; i++) {
      const x = ((i + 0.5) / FLOW) * 2 * half - half, z = ((j + 0.5) / FLOW) * 2 * half - half, k = idx(z) * n + idx(x)
      let near = 4
      for (const f of land) {
        const ax = x - f.x, az = z - f.z
        if (Math.abs(ax) > 9 || Math.abs(az) > 9 || Math.abs(f.y - lev[k]) > 0.1) continue
        const b = clamp(ax * -f.dz + az * f.dx, -f.half, f.half)
        near = Math.min(near, Math.hypot(ax + f.dz * b, az - f.dx * b) / f.reach)
      }
      run.set([read(VX, x, z, m), read(VZ, x, z, m), near, wet[k] ? shore[k] : -dry[k]], (j * FLOW + i) * 4)
    }
    // ---- kept ----
    const data = new Float32Array(N * 4)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; data.set([H[k], clamp(inland(at(i), at(j)), -8, 8), lev[k], open[k]], k * 4) }
    made.tex = picture(data, n)
    made.flow = picture(run, FLOW)
    made.sod = picture(sod, n)
    made.sod.minFilter = made.sod.magFilter = THREE.NearestFilter
    // (its turf, as main.js draws it: each point where, which way it faces, how far it is from its end, how high over the water, how open it lies)
    const vert = [], face = [], rim1 = [], ind = []
    for (const { box: [i0, i1, j0, j1], w, over, lie } of made.sheets) {
      const id = new Int32Array(over.length).fill(-1), g = (q, o) => lie[Math.max(0, Math.min(lie.length - 1, q + o))]
      const put = (i, j) => {
        const q = (j - j0) * w + i - i0, k = j * n + i
        if (id[q] < 0) {
          id[q] = vert.length / 3
          vert.push(at(i), lie[q], at(j))
          const nx = i > i0 && i < i1 ? (g(q, -1) - g(q, 1)) / (2 * cell) : 0, nz = j > j0 && j < j1 ? (g(q, -w) - g(q, w)) / (2 * cell) : 0, l = Math.hypot(nx, 1, nz)
          face.push(nx / l, 1 / l, nz / l)
          rim1.push(over[q], lie[q] - lev[k], open[k], 0)
        }
        return id[q]
      }
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const q = (j - j0) * w + i - i0
        if (Math.max(over[q], over[q + 1], over[q + w], over[q + w + 1]) <= 0) continue
        const a = put(i, j), b = put(i + 1, j), c = put(i, j + 1), d = put(i + 1, j + 1)
        ind.push(a, c, b, b, c, d)
      }
    }
    made.turf = { vert: new Float32Array(vert), face: new Float32Array(face), rim: new Float32Array(rim1), ind: new Uint32Array(ind) }
    // and what is seen in the water: how high whatever stands there does, how high falling water is there (-99: none), and how near an edge it goes over (0 .. 1); and how high the water stands (what stands in it is wet by that: stones.js)
    const seen = new Float32Array(FLOW * FLOW * 4)
    for (let j = 0; j < FLOW; j++) for (let i = 0; i < FLOW; i++) {
      const x = ((i + 0.5) / FLOW) * 2 * half - half, z = ((j + 0.5) / FLOW) * 2 * half - half, k = idx(z) * n + idx(x)
      let water = -99, lip1 = 0
      for (const f of falls) {
        if (Math.max(Math.abs(x - f.x), Math.abs(z - f.z)) > f.half + Math.max(f.out, 3.3) + 0.8) continue
        const [a, b] = by(f, x, z), s = sstep(f.half + 0.7, f.half - 0.2, Math.abs(b))
        if (a > 0 && a < f.out && Math.abs(b) < f.half + 0.1) { const t = -Math.log(1 - (a * DRAG) / f.v) / DRAG; water = Math.max(water, f.y - (G / 2) * t * t) }
        if (a < 0.4 && a > -3.2 && own[k] === f.from) lip1 = Math.max(lip1, s * sstep(-3, -0.1, a))
      }
      seen.set([inland(x, z) > -0.1 ? 0.3 : top(k), water, lip1, lev[k]], (j * FLOW + i) * 4)
    }
    made.seen = picture(seen, FLOW)
    made.rock = R
    made.high = Float32Array.from(R, (r, k) => Math.max(r, H[k]))
  }
  return Object.assign(made, {
    pools, tiers, skins, falls, edges, levels: [...new Set(pools.map((p) => p.y))].sort((a, b) => b - a), end, standing, settle, falling, poolAt,
    // how high the land lies, how far in from the edge of a head of rock (turf grows there, and the edge is bare), how far from the water (less than 0: in it), and how high the water stands (-100: there is none)
    land: (x, z) => read(H, x, z), head: (x, z) => read(head, x, z), off: (x, z) => read(off, x, z),
    level: (x, z) => { const k = idx(z) * n + idx(x); return wet[k] ? lev[k] : -100 },
    // whether (x, z) lies down there, and how high the rock stands there (-1e3: none does)
    inside: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < half - 0.2 && inland(x, z) < 0, rockAt: (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < half ? made.rock[idx(z) * n + idx(x)] : -1e3), plants: [],
  })
}
