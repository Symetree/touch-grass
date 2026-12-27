import * as THREE from 'three'

// What all white water at the Rocky Falls is painted from (falls.js, pools.js): two small pictures that repeat without a seam, made here once. Shapes with an edge to them, not noise: each value rises evenly from the
// edge of a shape to its middle, so a shader takes as much or as little of a shape as it wants, always with a clean brushed edge, near and far.
//
//   fallTile: 3.2 m across, 3 s of falling water along it. What water does when it falls: it bunches into heads that drop ahead, round in front, and each draws a tail out behind it.
//     r: great ones, g: small ones, b: the brush (fine, drawn out along the fall), a: broad and even, for whatever has to be uneven
//   foamTile: 4 m each way. r: foam as it thins on water: whole, then with round holes in it, then only threads between those (1 at the threads, 0 in the middle of a hole), g: the same, finer, b: broad noise,
//     a: heaps of round lobes
export const FALL_TILE = { across: 3.2, along: 3 }, FOAM_TILE = 4
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), wrap = (i, n) => ((i % n) + n) % n
// noise that repeats: nx by ny points over the whole of it; and several of those, each with its weight, laid out over n by n texels
const lattice = (nx, ny, r) => ({ nx, ny, v: Float32Array.from({ length: nx * ny }, r) })
function layers(list, n = 512) {
  const out = new Float32Array(n * n), all = list.reduce((s, l) => s + l[1], 0), i0 = new Uint16Array(n), i1 = new Uint16Array(n), f = new Float32Array(n), s = (t) => t * t * (3 - 2 * t)
  for (const [{ nx, ny, v }, weight] of list) {
    const k = weight / all
    for (let i = 0; i < n; i++) { const x = (i / n) * nx, q = Math.floor(x); i0[i] = q; i1[i] = (q + 1) % nx; f[i] = s(x - q) }
    for (let j = 0; j < n; j++) {
      const y = (j / n) * ny, q = Math.floor(y), g = s(y - q), j0 = q * nx, j1 = ((q + 1) % ny) * nx, row = j * n
      for (let i = 0; i < n; i++) { const a = v[j0 + i0[i]], b = v[j1 + i0[i]], c = a + (v[j0 + i1[i]] - a) * f[i], d = b + (v[j1 + i1[i]] - b) * f[i]; out[row + i] += k * (c + (d - c) * g) }
    }
  }
  return out
}
function texture(n, make) {
  const data = new Uint8Array(n * n * 4)
  make(data)
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType)
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true })
  return t
}
const kept = {}
export const fallTile = () => (kept.fall ??= texture(512, (data) => {
  const n = 512, r = rng(41), px = n / FALL_TILE.across, py = n / FALL_TILE.along, wob = layers([[lattice(5, 7, r), 1], [lattice(13, 17, r), 0.5], [lattice(33, 29, r), 0.3]]), fray = layers([[lattice(40, 6, r), 1], [lattice(96, 15, r), 0.8]])
  // heads: { how many, half their width (m), how long their tails are (s) }; laid one over the other, the higher shows
  const heads = (ch, count, w, long) => {
    const f = new Float32Array(n * n)
    for (let k = 0; k < count; k++) {
      const x0 = r() * n, y0 = ((k + r()) / count) * n, a = lerp(...w, r() ** 1.4) * px, b = lerp(...long, r()) * py, high = lerp(0.72, 1, r()), lean = (r() - 0.5) * 0.35
      for (let j = Math.floor(-0.16 * b); j < b * 1.05; j++) for (let i = Math.floor(-1.5 * a); i <= 1.5 * a; i++) {
        const at = wrap(Math.floor(y0) + j, n) * n + wrap(Math.floor(x0) + i, n), q = wob[at] - 0.5, y = j / b + 0.1 * q + 0.09 * (fray[at] - 0.5), x = (i / a) * (1 + 0.35 * y) - lean * y + 0.55 * q
        // (round in front, then narrower and narrower)
        if (y > 1) continue
        const wide = y < 0.14 ? Math.sqrt(clamp(1 - ((0.14 - y) / 0.2) ** 2)) : 1 - 0.45 * ((y - 0.14) / 0.86) ** 1.3
        if (wide <= 0) continue
        const h = high * (1 - Math.min(Math.abs(x) / wide, 1) ** 2) * clamp(1 - 0.82 * Math.max(y, 0) ** 0.8)
        if (h > f[at]) f[at] = h
      }
    }
    for (let k = 0; k < n * n; k++) data[k * 4 + ch] = clamp(f[k]) * 255
  }
  heads(0, 26, [0.2, 0.46], [0.6, 1.25])
  heads(1, 120, [0.07, 0.19], [0.22, 0.55])
  const brush = layers([[lattice(26, 4, r), 1], [lattice(58, 9, r), 0.9], [lattice(120, 20, r), 0.6]]), broad = layers([[lattice(3, 3, r), 1], [lattice(7, 6, r), 0.6], [lattice(16, 13, r), 0.35]])
  for (let k = 0; k < n * n; k++) { data[k * 4 + 2] = clamp(0.5 + 1.7 * (brush[k] - 0.5)) * 255; data[k * 4 + 3] = clamp(0.5 + 1.8 * (broad[k] - 0.5)) * 255 }
}))
export const foamTile = () => (kept.foam ??= texture(512, (data) => {
  const n = 512, r = rng(97), wob = layers([[lattice(9, 9, r), 1], [lattice(23, 23, r), 0.5]]), wob2 = layers([[lattice(8, 8, r), 1], [lattice(21, 21, r), 0.5]])
  // round holes: by how much nearer the nearest of some points is than the next
  const cells = (ch, m, bend, full) => {
    const at = Array.from({ length: m * m }, () => [0.12 + 0.76 * r(), 0.12 + 0.76 * r(), 0.75 + 0.5 * r()])
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = (i / n) * m + bend * (wob[k] - 0.5), y = (j / n) * m + bend * (wob2[k] - 0.5), ci = Math.floor(x), cj = Math.floor(y)
      let a = 81, b = 81
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = at[wrap(cj + q, m) * m + wrap(ci + p, m)], dx = ci + p + c[0] - x, dy = cj + q + c[1] - y, d = (dx * dx + dy * dy) * c[2] * c[2]; if (d < a) { b = a; a = d } else if (d < b) b = d }
      data[k * 4 + ch] = clamp(1 - (Math.sqrt(b) - Math.sqrt(a)) / full) * 255
    }
  }
  cells(0, 9, 1.5, 0.85)
  cells(1, 23, 1.6, 0.85)
  const broad = layers([[lattice(4, 4, r), 1], [lattice(9, 9, r), 0.6], [lattice(21, 21, r), 0.35]]), lobes = new Float32Array(n * n)
  for (let k = 0; k < 420; k++) {
    const x0 = r() * n, y0 = r() * n, a = lerp(0.05, 0.24, r() ** 2) * (n / FOAM_TILE), high = 0.55 + 0.45 * r()
    for (let j = Math.floor(-a); j <= a; j++) for (let i = Math.floor(-a); i <= a; i++) { const d = Math.hypot(i, j) / a; if (d >= 1) continue; const at = wrap(Math.floor(y0) + j, n) * n + wrap(Math.floor(x0) + i, n), h = high * Math.sqrt(1 - d * d); if (h > lobes[at]) lobes[at] = h }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; data[k * 4 + 2] = clamp(0.5 + 1.7 * (broad[k] - 0.5)) * 255; data[k * 4 + 3] = lobes[k] * 255 }
}))
//   billowTile: white water heaped up: round billows close by each other, with a crease wherever two meet. r: great ones (some 0.6 m, in a tile of 4 m) with lesser on them, g: the lesser alone, b: broad noise
export const billowTile = () => (kept.billow ??= texture(256, (data) => {
  const n = 256, r = rng(23), bend = layers([[lattice(6, 6, r), 1], [lattice(14, 14, r), 0.6]], n), bend2 = layers([[lattice(7, 7, r), 1], [lattice(15, 15, r), 0.6]], n), broad = layers([[lattice(3, 3, r), 1], [lattice(8, 8, r), 0.6], [lattice(19, 19, r), 0.35]], n)
  // (how high the billow stands that is nearest here: half a ball, each of its own size)
  const heaped = (m, warp) => {
    const at = Array.from({ length: m * m }, () => [0.14 + 0.72 * r(), 0.14 + 0.72 * r(), 0.72 + 0.38 * r()]), f = new Float32Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = (i / n) * m + warp * (bend[k] - 0.5), y = (j / n) * m + warp * (bend2[k] - 0.5), ci = Math.floor(x), cj = Math.floor(y)
      let h = 0
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = at[wrap(cj + q, m) * m + wrap(ci + p, m)], d = ((ci + p + c[0] - x) ** 2 + (cj + q + c[1] - y) ** 2) / (c[2] * c[2]); if (d < 1) h = Math.max(h, Math.sqrt(1 - d) * c[2]) }
      f[k] = h
    }
    return f
  }
  const great = heaped(6, 1.1), less = heaped(15, 1.2)
  for (let k = 0; k < n * n; k++) { data[k * 4] = clamp(0.72 * great[k] + 0.26 * less[k]) * 255; data[k * 4 + 1] = clamp(less[k]) * 255; data[k * 4 + 2] = clamp(0.5 + 1.8 * (broad[k] - 0.5)) * 255; data[k * 4 + 3] = 255 }
}))
