import * as THREE from 'three'

// The small tile of detail the grass reads per pixel, drawn once at load and repeated over the land:
//   r  the shadows blades throw on each other: noise spread evenly over 0..1, so a threshold of x lets
//      through just x of the light (toneFrag)
//   g  turf seen from above: blades and small leaves lying over each other, the top ones light, the gaps
//      between them dark (groundFrag: what shows between the blades, and in their place far off)
//   b  which of that is leaf (1) and which is blade (0)
//   a  a slower noise, for tufts and clumps
export const GRAIN = 512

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
    const at = (a, b) => g[(((b % n) + n) % n) * n + (((a % n) + n) % n)]
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * sx, bot = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx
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

// turf from above, on a canvas: r its tone, g 1 where a leaf lies on top
function turf(rand) {
  const N = GRAIN
  const cv = document.createElement('canvas')
  cv.width = cv.height = N
  const c = cv.getContext('2d', { willReadFrequently: true })
  c.fillStyle = 'rgb(16,0,0)'
  c.fillRect(0, 0, N, N)
  // a shape, drawn again across the tile's edges so the tile repeats without a seam
  const wrapped = (x, y, reach, draw) => {
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      if (x + dx < -reach || x + dx > N + reach || y + dy < -reach || y + dy > N + reach) continue
      c.save(); c.translate(x + dx, y + dy); draw(); c.restore()
    }
  }
  const ink = (tone, leaf) => `rgb(${Math.round(Math.min(1, Math.max(0, tone)) * 255)},${leaf ? 255 : 0},0)`
  const total = 2600
  for (let i = 0; i < total; i++) {
    const z = i / total // from the bottom of the turf to its top
    const x = rand() * N, y = rand() * N, a = rand() * Math.PI * 2, tone = 0.1 + 0.62 * z + (rand() - 0.5) * 0.28
    if (rand() < 0.3) {
      // a leaf: broad in its middle, one half of it turned a little more to the light, a pale rib
      const L = 13 + rand() * 12, W = L * (0.3 + rand() * 0.12)
      wrapped(x, y, L + 2, () => {
        c.rotate(a)
        for (const s of [1, -1]) {
          c.fillStyle = ink(tone + s * 0.05, true)
          c.beginPath(); c.moveTo(-L / 2, 0); c.bezierCurveTo(-L * 0.2, s * W * 1.1, L * 0.2, s * W * 0.95, L / 2, 0); c.closePath(); c.fill()
        }
        c.strokeStyle = ink(tone + 0.12, true); c.lineWidth = 1
        c.beginPath(); c.moveTo(-L / 2, 0); c.lineTo(L * 0.4, 0); c.stroke()
      })
    } else {
      // a blade: long, narrow and curved
      const L = 34 + rand() * 70, W = 1.6 + rand() * 1.8, b = (rand() - 0.5) * L * 0.6
      wrapped(x, y, L + 4, () => {
        c.rotate(a)
        c.fillStyle = ink(tone, false)
        c.beginPath(); c.moveTo(0, -W / 2); c.quadraticCurveTo(L * 0.55, b * 0.3 - W / 2, L, b); c.quadraticCurveTo(L * 0.5, b * 0.3 + W, 0, W / 2); c.closePath(); c.fill()
      })
    }
  }
  return c.getImageData(0, 0, N, N).data
}

export function createGrain() {
  const N = GRAIN, rand = rng(20261221)
  const shade = evenNoise([[26, 0.5], [55, 0.34], [111, 0.16]], rand)
  const slow = evenNoise([[5, 0.5], [11, 0.32], [23, 0.18]], rand)
  const t = turf(rand)
  const data = new Uint8Array(N * N * 4)
  for (let i = 0; i < N * N; i++) {
    data[i * 4] = Math.round(shade[i] * 255)
    data[i * 4 + 1] = t[i * 4]
    data[i * 4 + 2] = t[i * 4 + 1]
    data[i * 4 + 3] = Math.round(slow[i] * 255)
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4 // the ground is seen at a glancing angle
  tex.colorSpace = THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}
