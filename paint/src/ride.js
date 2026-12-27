// The height the game's camera rides at over a rocky map, off its middle. The land there goes up and down by whole ledges, and great rocks stand on it: the focus
// would jump at each ledge, and end up inside the rocks. So it goes over a softer land than that: the ground with the great rocks on it, blurred.
//   half, cell   how far it reaches from the middle, and how fine it is (m)
//   land(x, z)   how high the ground is there; undefined where there is none (by a drop, or under a ridge's flank): it is as high there as the highest close by
//   rocks        those of the map (crags.js)
//   soft, grow   how far the blur reaches, and how much wider than it is all that stands high is taken to be before that (m)
// Gives (x, z) => how high it is there (m).
const GREAT = 0.9 // (m: how high a rock stands before it counts)
export function rideOver({ half = 28, cell = 0.5, land, rocks = [], soft = 1.1, grow = 0 }) {
  const n = Math.round((2 * half) / cell) + 1, H = new Float32Array(n * n), there = new Float32Array(n * n), at = (i) => i * cell - half
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const h = land(at(i), at(j))
    if (h !== undefined) { H[k] = h; there[k] = 1 }
  }
  const near = Math.round(1.5 / cell), was = there.slice()
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    if (was[k]) continue
    let hi = -Infinity
    for (let b = Math.max(0, j - near); b <= Math.min(n - 1, j + near); b++) for (let a = Math.max(0, i - near); a <= Math.min(n - 1, i + near); a++) if (was[b * n + a]) hi = Math.max(hi, H[b * n + a])
    if (hi > -Infinity) { H[k] = hi; there[k] = 1 }
  }
  for (const o of rocks) {
    if (o.H < GREAT) continue
    const R = Math.max(o.L, o.W), c = Math.cos(o.yaw), s = Math.sin(o.yaw), lo = (v) => Math.max(0, Math.ceil((v - R + half) / cell)), hi = (v) => Math.min(n - 1, Math.floor((v + R + half) / cell))
    for (let j = lo(o.z); j <= hi(o.z); j++) for (let i = lo(o.x); i <= hi(o.x); i++) {
      const dx = at(i) - o.x, dz = at(j) - o.z, u = (dx * c + dz * s) / o.L, v = (-dx * s + dz * c) / o.W, q = u * u + v * v, k = j * n + i
      // (about as a rock is: broad on top, with steep sides)
      if (q < 1 && there[k]) H[k] = Math.max(H[k], o.y + o.H * (1 - q * q * q))
    }
  }
  if (grow) for (const step of [1, n]) {
    const of = H.slice(), g = Math.round(grow / cell)
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      if (!there[k]) continue
      const p = step === 1 ? i : j
      for (let t = Math.max(-g, -p); t <= Math.min(g, n - 1 - p); t++) if (there[k + t * step] && of[k + t * step] > H[k]) H[k] = of[k + t * step]
    }
  }
  // (blurred along x, then along z, over what there is; and a trace of what is further off, for where there is nothing near)
  const r = Math.ceil((2.5 * soft) / cell), g = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * (((i - r) * cell) / soft) ** 2))
  let A = H.map((h, k) => h * there[k]), B = there
  for (const step of [1, n]) {
    const a = new Float32Array(n * n), b = new Float32Array(n * n)
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      const p = step === 1 ? i : j
      for (let t = Math.max(-r, -p); t <= Math.min(r, n - 1 - p); t++) { a[k] += g[t + r] * A[k + t * step]; b[k] += g[t + r] * B[k + t * step] }
    }
    A = a; B = b
  }
  const out = A.map((v, k) => (B[k] > 1e-4 ? v / B[k] : NaN))
  return (x, z) => {
    const u = Math.min(n - 1.001, Math.max(0, (x + half) / cell)), v = Math.min(n - 1.001, Math.max(0, (z + half) / cell)), i = Math.floor(u), j = Math.floor(v), k = j * n + i
    let sum = 0, all = 0
    for (const [q, w] of [[k, (1 - u + i) * (1 - v + j)], [k + 1, (u - i) * (1 - v + j)], [k + n, (1 - u + i) * (v - j)], [k + n + 1, (u - i) * (v - j)]]) if (out[q] === out[q]) { sum += w * out[q]; all += w }
    return all > 1e-6 ? sum / all : NaN
  }
}
