import * as THREE from 'three'

// Three small tiles of detail the Dunes read per pixel, drawn once when they are first opened and repeated over
// the land.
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
