import * as THREE from 'three'

// Small tiles of detail read per pixel, drawn once when a map that needs them is first opened and repeated over the
// land: three of the sand's, the foam on the Beach's sea, and the sides of the Exotic Ice.
const GRAIN = 256, RIPPLE = 512 // (texels)

function rng(seed) {
  let s = seed % 2147483647
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
// noise that repeats over the tile: n x n random values, smoothly joined
function lattice(n, rand) {
  const g = Float32Array.from({ length: n * n }, rand)
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const i1 = (i + 1) % n, r0 = (j % n) * n, r1 = ((j + 1) % n) * n, i0 = i % n
    const top = g[r0 + i0] + (g[r0 + i1] - g[r0 + i0]) * sx, bot = g[r1 + i0] + (g[r1 + i1] - g[r1 + i0]) * sx
    return top + (bot - top) * sy
  }
}
// a sum of such noises, evened out so every value from 0 to 1 is as common as any other
function evenNoise(octaves, rand) {
  const N = GRAIN, layers = octaves.map(([n, k]) => [lattice(n, rand), k])
  const f = new Float32Array(N * N)
  let lo = Infinity, hi = -Infinity
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0
    for (const [l, k] of layers) v += l(x / N, y / N) * k
    f[y * N + x] = v
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  const B = 4096, hist = new Float64Array(B + 1), bin = (v) => Math.min(B - 1, Math.floor(((v - lo) / (hi - lo)) * B))
  for (const v of f) hist[bin(v) + 1]++
  for (let i = 1; i <= B; i++) hist[i] += hist[i - 1]
  return f.map((v) => hist[bin(v)] / (N * N))
}

// Noise spread evenly over 0..1, so a threshold of x lets through just x of it:
//   r  fine: the single leaves' shadows at the far end of a tussock's (shaders: tuftShade)
//   g  slow, over metres: where the ripples run strong, the sand's soft masses, the haze's banks
export function createGrain() {
  const N = GRAIN, rand = rng(20261221)
  const shade = evenNoise([[26, 0.5], [55, 0.34], [111, 0.16]], rand)
  const slow = evenNoise([[5, 0.5], [11, 0.32], [23, 0.18]], rand)
  const data = new Uint8Array(N * N * 4)
  for (let i = 0; i < N * N; i++) {
    data[i * 4] = Math.round(shade[i] * 255)
    data[i * 4 + 1] = Math.round(slow[i] * 255)
    data[i * 4 + 3] = 255
  }
  return tile(data, N, 4)
}

// The wind's ripples on sand, its x along the wind: rg the slope (along the wind, across it; 0.5 is level, 0
// and 1 the steepest a ripple gets), b the height, a a fine speckle (the grains). Many long waves of nearly one
// length and one heading, added up: their sum's phase gives ripples of even height that wander, fork and run
// into each other, as the wind's do. Each rises gently on the side the wind comes from and drops steeply in its
// lee. RIPPLES of them to the tile.
const RIPPLES = 32
export function createRipple() {
  const N = RIPPLE, rand = rng(20261222), TAU = Math.PI * 2
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand() * 0.9999)) * Math.cos(TAU * rand())
  const re = new Float32Array(N * N), im = new Float32Array(N * N)
  for (let w = 0; w < 36; w++) {
    const kx = RIPPLES + Math.round(gauss() * 2.6), ky = Math.round(gauss() * 5), ph = rand() * TAU
    const dc = Math.cos((TAU * kx) / N), ds = Math.sin((TAU * kx) / N)
    for (let y = 0; y < N; y++) {
      const a = ph + (TAU * ky * y) / N
      let c = Math.cos(a), s = Math.sin(a)
      for (let x = 0, i = y * N; x < N; x++, i++) {
        re[i] += c; im[i] += s
        const n = c * dc - s * ds
        s = s * dc + c * ds; c = n
      }
    }
  }
  const h = new Float32Array(N * N), LEE = 0.34
  for (let i = 0; i < N * N; i++) {
    const f = Math.atan2(im[i], re[i]) / TAU + 0.5
    const g = f < 1 - LEE ? (0.5 * f) / (1 - LEE) : 0.5 + (0.5 * (f - 1 + LEE)) / LEE
    const m = Math.min(1, Math.hypot(re[i], im[i]) / 4.5) // (where two run into one they sink away)
    h[i] = 0.5 - 0.5 * Math.cos(TAU * g) * m * m * (3 - 2 * m)
  }
  const data = new Uint8Array(N * N * 4), k = N / RIPPLES / 2 / 5
  const byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, at = (dx, dy) => h[((y + dy + N) % N) * N + ((x + dx + N) % N)]
    data[i * 4] = byte(0.5 + 0.5 * k * (at(1, 0) - at(-1, 0)))
    data[i * 4 + 1] = byte(0.5 + 0.5 * k * (at(0, 1) - at(0, -1)))
    data[i * 4 + 2] = byte(h[i])
    data[i * 4 + 3] = byte(0.5 + 0.3 * (rand() + rand() + rand() - 1.5))
  }
  return tile(data, N, 8)
}

// What rain leaves on sand, PIT_TILE m across: many drops, one after another, each a soft dab of wet like one a loaded
// brush leaves, a little uneven in its outline. r when each spot is first struck, evened out so that by r = x just x of
// the sand has been (0..1); g how deep a tone its dab has (0..1)
export const PIT_TILE = 2
const DABS = 1100, DAB_R = 0.022, DAB_MORE = 0.038 // (how many to a tile; the radius of the smallest, and how much larger they come, m)
export function createPits() {
  const N = 512, rand = rng(20261223), m = PIT_TILE / N // (m to a texel)
  const first = new Float32Array(N * N).fill(DABS), tone = new Float32Array(N * N).fill(0.5)
  for (let i = 0; i < DABS; i++) {
    const cx = rand() * N, cy = rand() * N, R = (DAB_R + DAB_MORE * rand() ** 2) / m, E = Math.ceil(R * 1.4), deep = rand()
    const a = 6.2832 * rand(), b = 6.2832 * rand(), wide = 0.85 + 0.3 * rand(), ca = Math.cos(a), sa = Math.sin(a)
    for (let y = -E; y <= E; y++) for (let x = -E; x <= E; x++) {
      const px = Math.floor(cx) + x, py = Math.floor(cy) + y, dx = px + 0.5 - cx, dy = py + 0.5 - cy
      const u = (dx * ca + dy * sa) * wide, v = (dy * ca - dx * sa) / wide, th = Math.atan2(v, u)
      const r = Math.hypot(u, v) / R / (1 + 0.09 * Math.sin(2 * th + a) + 0.06 * Math.sin(3 * th + b))
      if (r > 1) continue
      const at = ((py + N) % N) * N + ((px + N) % N)
      if (i < first[at]) { first[at] = i + 0.03 * DABS * r * r; tone[at] = deep } // (it soaks outward from the middle)
    }
  }
  const hist = new Float64Array(Math.ceil(DABS * 1.05) + 2)
  for (const v of first) hist[Math.floor(v) + 1]++
  for (let i = 1; i < hist.length; i++) hist[i] += hist[i - 1]
  const data = new Uint8Array(N * N * 4), byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255)
  for (let i = 0; i < N * N; i++) { data[i * 4] = byte(hist[Math.floor(first[i])] / (N * N)); data[i * 4 + 1] = byte(tone[i]); data[i * 4 + 3] = 255 }
  return tile(data, N, 8)
}

// Spent foam on the Beach's sea, LACE_TILE m across: a web, round holes of clear water, large and small, with threads of foam between them,
// thick here and drawn out thin there. r a broad web, g a finer one: how near the nearest thread is, spread evenly over 0..1, so what is over
// 1 - x is just x of the water (the threads alone while that is little, closing over as it grows); b slow patches, where it is thick or gone
export const LACE_TILE = 4
export function createLace() {
  const N = 512, rand = rng(20261224), M = N * N
  const field = (n) => { const l = lattice(n, rand), f = new Float32Array(M); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) f[i] = l(x / N, y / N) - 0.5; return f }
  const bend = [field(6), field(6), field(15), field(15)], thick = field(13), frayed = field(37), slow = field(5), slower = field(11)
  // how far a place lies from the nearest border between the cells of n x n scattered points, some of them larger than others (k), the cells'
  // corners rounded off; the plane they lie on bent by b cells
  const web = (n, b, k) => {
    const px = new Float32Array(n * n), py = new Float32Array(n * n), big = new Float32Array(n * n), out = new Float32Array(M)
    for (let i = 0; i < n * n; i++) { px[i] = 0.06 + 0.88 * rand(); py[i] = 0.06 + 0.88 * rand(); big[i] = k * rand() }
    const near = new Float32Array(75) // (the points round a place: which way, and how far, less how large its cell is)
    for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
      const u = (x / N) * n + b * (bend[0][o] + 0.4 * bend[2][o]), v = (y / N) * n + b * (bend[1][o] + 0.4 * bend[3][o]), i = Math.floor(u), j = Math.floor(v)
      let best = 9, m = 0
      for (let q = -2, t = 0; q <= 2; q++) {
        const row = ((((j + q) % n) + n) % n) * n
        for (let p = -2; p <= 2; p++, t += 3) {
          const c = row + ((((i + p) % n) + n) % n), dx = i + p + px[c] - u, dy = j + q + py[c] - v, d = Math.sqrt(dx * dx + dy * dy) - big[c]
          near[t] = dx; near[t + 1] = dy; near[t + 2] = d
          if (d < best) { best = d; m = t }
        }
      }
      let sum = 0
      for (let t = 0; t < 75; t += 3) {
        const far = near[t + 2] - best
        if (t === m || far > 1.1) continue
        const ex = near[t] - near[m], ey = near[t + 1] - near[m + 1]
        sum += Math.exp((-4 * far * (near[t + 2] + best + k)) / Math.max(Math.sqrt(ex * ex + ey * ey), 0.15))
      }
      out[o] = -Math.log(sum + 1e-9) / 8
    }
    return out
  }
  const even = (f) => {
    let lo = Infinity, hi = -Infinity
    for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v }
    const B = 4096, hist = new Float64Array(B + 1), bin = (v) => Math.min(B - 1, Math.floor(((v - lo) / (hi - lo)) * B))
    for (const v of f) hist[bin(v) + 1]++
    for (let i = 1; i <= B; i++) hist[i] += hist[i - 1]
    return f.map((v) => hist[bin(v)] / M)
  }
  const drawn = (f, k) => even(f.map((v, i) => v + k * (0.75 * thick[i] + 0.35 * frayed[i])))
  const broad = drawn(web(8, 1.5, 0.34), 0.26), fine = drawn(web(21, 2.4, 0.3), 0.2), patch = even(slow.map((v, i) => v + 0.55 * slower[i]))
  const data = new Uint8Array(M * 4), byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255)
  for (let i = 0; i < M; i++) { data[i * 4] = byte(1 - broad[i]); data[i * 4 + 1] = byte(1 - fine[i]); data[i * 4 + 2] = byte(patch[i]); data[i * 4 + 3] = 255 }
  return tile(data, N, 8)
}

// What the breaking and the weather have left on the sides of the Exotic Ice, ICE_TILE m along them and up (y is up): faces of a hand's or an arm's length, tall and
// straight-edged, each turned a little its own way, in patches; the thin flutes meltwater wears, straight down; pits, taller than they are wide, a few together; and hairline
// cracks. rg the slope (along, up; 0.5 is level, 0 and 1 are 1 in 1), b how deep in a pit it is (0 .. 1), a how much of a crack is there
export const ICE_TILE = 4
export function createIce() {
  const N = 512, M = N * N, rand = rng(20261231), R = (a, b) => a + (b - a) * rand(), W = (v) => ((v % N) + N) % N, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  const gu = new Float32Array(M), gv = new Float32Array(M), h = new Float32Array(M), cut = new Float32Array(M), crack = new Float32Array(M)
  const noise = (nx, ny) => { // (as lattice, nx across and ny up)
    const g = Float32Array.from({ length: nx * ny }, rand)
    return (u, v) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), at = (a, b) => g[(((b % ny) + ny) % ny) * nx + (((a % nx) + nx) % nx)], p = at(i, j), q = at(i, j + 1); return p + (at(i + 1, j) - p) * sx + (q + (at(i + 1, j + 1) - q) * sx - p - (at(i + 1, j) - p) * sx) * sy }
  }
  // ---- the faces: the cells of points scattered nx across and ny up ----
  const wild = noise(5, 3), wander = noise(7, 5), wander2 = noise(9, 6)
  const faces = (nx, ny, steep, where) => {
    const px = [], py = [], sx = [], sy = []
    for (let i = 0; i < nx * ny; i++) { px.push(R(0.05, 0.95)); py.push(R(0.05, 0.95)); const k = steep * R(0.35, 1); sx.push(k * (rand() < 0.5 ? -1 : 1)); sy.push(0.45 * steep * R(-1, 1)) }
    for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
      const k = where(x / N, y / N)
      if (k <= 0) continue
      const u = (x / N) * nx + 0.25 * (wander(x / N, y / N) - 0.5), v = (y / N) * ny + 0.25 * (wander2(x / N, y / N) - 0.5), i = Math.floor(u), j = Math.floor(v)
      let d1 = 99, c1 = 0
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
        const c = (((j + q) % ny) + ny) % ny * nx + ((((i + p) % nx) + nx) % nx), dx = i + p + px[c] - u, dy = j + q + py[c] - v, d = dx * dx + dy * dy
        if (d < d1) { d1 = d; c1 = c }
      }
      gu[o] += k * sx[c1]; gv[o] += k * sy[c1]
    }
  }
  faces(8, 3, 0.2, (u, v) => step(0.25, 0.6, wild(u, v)))
  faces(17, 8, 0.2, (u, v) => step(0.5, 0.75, wild(u + 0.37, v + 0.21)))
  // ---- the flutes: broad ones, and finer ones in them, none of them quite alike ----
  const f0 = noise(13, 2), f1 = noise(37, 4), f2 = noise(83, 9), some = noise(5, 3), some1 = noise(9, 5), ridge = (v) => { const a = 1 - Math.abs(2 * v - 1); return a * a }
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
    const v = y / N, u = x / N + 0.035 * (wander(x / N, v) - 0.5) + 0.012 * (wander2(x / N, 2 * v) - 0.5)
    h[o] += 0.05 * ridge(f0(u, v)) * step(0.35, 0.8, some(u + 0.5, v)) + 0.016 * ridge(f1(u, v)) * step(0.4, 0.85, some1(u, v)) + 0.004 * f2(u, v) * step(0.3, 0.7, some(u, v + 0.4))
  }
  // ---- the pits: each with a sharp upper rim, running out below ----
  for (let c = 0; c < 5; c++) {
    const cx = R(0, N), cy = R(0, N), n = 1 + Math.floor(R(0, 4))
    for (let i = 0; i < n; i++) {
      const x0 = cx + R(-60, 60), y0 = cy + R(-60, 60), w = R(2, 5.5), l = w * R(3, 8), lean = R(-0.12, 0.12), deep = R(0.5, 1)
      for (let y = -Math.ceil(l + 2); y <= l + 2; y++) for (let x = -Math.ceil(2 * w + 2); x <= 2 * w + 2; x++) {
        const t = y / l, wide = w * Math.sqrt(Math.max(0, 1 - t * t)) * (t > 0 ? 1 : 0.55 + 0.45 * (1 + t)), a = Math.abs(x - lean * y)
        if (wide <= 0.3) continue
        const k = deep * (1 - step(0.45, 1.05, a / wide)) * (1 - step(0.55, 1, t)) * step(-1, -0.2, t), at = W(Math.floor(y0) + y) * N + W(Math.floor(x0) + x)
        h[at] -= 0.03 * k; cut[at] = Math.max(cut[at], k)
      }
    }
  }
  // ---- the cracks: they run on nearly straight, turn sharply now and then, and fork ----
  const dab = (x, y, k) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const px = Math.floor(x) + i, py = Math.floor(y) + j, d = Math.hypot(px + 0.5 - x, py + 0.5 - y), at = W(py) * N + W(px); crack[at] = Math.max(crack[at], k * (1 - step(0.35, 1.5, d))) } }
  const run = (x, y, a, long, k, forks) => {
    for (let s = 0, turn = R(20, 90); s < long; s += 0.6) {
      if (s > turn) { a += R(0.12, 0.5) * (rand() < 0.5 ? -1 : 1); turn = s + R(20, 110); if (forks && rand() < 0.4) run(x, y, a + R(0.35, 0.8) * (rand() < 0.5 ? -1 : 1), long * R(0.12, 0.4), 0.75 * k, 0) }
      x += 0.6 * Math.cos(a); y += 0.6 * Math.sin(a)
      dab(x, y, k * Math.min(1, (long - s) / 40))
    }
  }
  for (const a of [1.45, 1.75, 1.3, 0.35, -0.3, 1.9]) run(R(0, N), R(0, N), a + R(-0.15, 0.15), R(130, 420), R(0.6, 1), 1)
  const data = new Uint8Array(M * 4), k = N / ICE_TILE / 2, byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (h[y * N + W(x + 1)] - h[y * N + W(x - 1)]) * k, dy = (h[W(y + 1) * N + x] - h[W(y - 1) * N + x]) * k
    data[i * 4] = byte(0.5 + 0.5 * (gu[i] + dx)); data[i * 4 + 1] = byte(0.5 + 0.5 * (gv[i] + dy)); data[i * 4 + 2] = byte(cut[i]); data[i * 4 + 3] = byte(crack[i])
  }
  return tile(data, N, 8)
}

function tile(data, size, anisotropy) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = anisotropy // the ground is seen at a glancing angle
  tex.colorSpace = THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}
