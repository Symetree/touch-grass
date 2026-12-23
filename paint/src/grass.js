import * as THREE from 'three'

function mulberry32(a) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// One blade: a tapered card in `rows` rows ending in a point. x: -1..1 across, y: 0..1 up; z: 1 for its end (the last
// row and the point), which the mower's cut snips off square (shaders: bladeVert)
function bladeGeometry(rows) {
  const pos = []
  for (let i = 0; i < rows; i++) {
    const t = i / rows, end = i === rows - 1 ? 1 : 0
    pos.push(-1, t, end, 1, t, end)
  }
  pos.push(0, 1, 1)
  const idx = []
  for (let i = 0; i < rows - 1; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  idx.push((rows - 1) * 2, (rows - 1) * 2 + 1, rows * 2)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

// Blades come in clumps: a tuft shares a height and a tone, and its blades fan outward from
// its centre. Clump centres sit on a jittered grid over a square tile of side `tile`. The vertex
// shader wraps roots around the focus, so the tile repeats endlessly; tone comes from the world
// fields, so the repeat never shows.
export function buildBlades({ tile, density, perClump, clumpR, rows = 5, seed = 7 }) {
  const rand = mulberry32(seed)
  const n0 = Math.max(1, Math.round(tile / Math.sqrt(perClump / density)))
  const spacing = tile / n0 // exact divisor of the tile: clumps tile seamlessly across the wrap
  const roots = [], clumps = [], clumpOf = [], half = [] // (half: the blades of every other clump)
  for (let j = 0; j < n0; j++) {
    for (let i = 0; i < n0; i++) {
      const cx = (i + 0.5 + (rand() - 0.5) * 0.9) * spacing
      const cz = (j + 0.5 + (rand() - 0.5) * 0.9) * spacing
      const clumpH = rand(), clumpTone = rand()
      const n = Math.max(2, Math.round(perClump * (0.6 + rand() * 0.8)))
      // the clump's own hash (not from `rand`, so every other attribute stays as it was)
      const ch = hash2(i, j, seed)
      clumps.push(cx, cz, ch, clumpH * 0.65 + 0.3)
      for (let b = 0; b < n; b++) {
        if ((i + j) % 2 === 0) half.push(clumpOf.length / 4)
        clumpOf.push(cx, cz, b / n, ch)
        const a = rand() * Math.PI * 2
        const rr = Math.sqrt(rand())
        const ox = Math.cos(a) * rr, oz = Math.sin(a) * rr
        roots.push(cx + ox * clumpR, cz + oz * clumpR, ox, oz, clumpH * 0.65 + rand() * 0.35, rand(), rand(), clumpTone * 0.6 + rand() * 0.4)
      }
    }
  }
  const count = roots.length / 8
  const root = new Float32Array(count * 4), sd = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 4; c++) {
      root[i * 4 + c] = roots[i * 8 + c]
      sd[i * 4 + c] = roots[i * 8 + 4 + c]
    }
  }
  const g = bladeGeometry(rows)
  g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(root, 4))
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4))
  // clump centre, the blade's place in the clump's leaf order (0 = the first leaf), clump hash
  g.setAttribute('aClump', new THREE.InstancedBufferAttribute(new Float32Array(clumpOf), 4))
  g.instanceCount = count
  g.userData.clumps = clumps
  g.userData.half = half
  return g
}

// How high the tuft tops stand over the tile, for the shadows the grass throws (shaders: grassTopFrag): each clump a
// low dome round its centre, the higher where two meet. In the terms of a blade's height seed (aSeed.x), so the
// shader makes metres of it as it does for the blades. n texels across; the tile repeats
export function clumpTops(clumps, tile, n = 1024, R = 0.15) {
  const out = new Uint8Array(n * n), px = n / tile, r = Math.ceil(R * px)
  for (let i = 0; i < clumps.length; i += 4) {
    const x = clumps[i] * px - 0.5, y = clumps[i + 1] * px - 0.5, x0 = Math.round(x), y0 = Math.round(y)
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const d2 = ((x0 + a - x) ** 2 + (y0 + b - y) ** 2) / (R * px) ** 2
      if (d2 >= 1) continue
      const at = ((y0 + b + n) % n) * n + ((x0 + a + n) % n), v = Math.max(0, clumps[i + 3] - 0.5 * d2) * 255
      if (v > out[at]) out[at] = v
    }
  }
  return out
}

// The same blades in fewer rows (their shadows: main.js drawCast), sharing what they are drawn from
export function buildCastBlades(blades, rows) {
  const g = bladeGeometry(rows)
  for (const k of ['aRoot', 'aSeed', 'aClump']) g.setAttribute(k, blades.getAttribute(k))
  g.instanceCount = blades.instanceCount
  return g
}

// Those blades as the water mirrors them (main.js renderReflection): every other clump, in fewer rows
export function buildMirrorBlades(blades, rows) {
  const g = bladeGeometry(rows), half = blades.userData.half
  for (const k of ['aRoot', 'aSeed', 'aClump']) {
    const from = blades.getAttribute(k).array, to = new Float32Array(half.length * 4)
    half.forEach((b, i) => { for (let c = 0; c < 4; c++) to[i * 4 + c] = from[b * 4 + c] })
    g.setAttribute(k, new THREE.InstancedBufferAttribute(to, 4))
  }
  g.instanceCount = half.length
  return g
}

function hash2(i, j, seed) {
  let h = Math.imul(i + 1013, 374761393) ^ Math.imul(j + 7919, 668265263) ^ Math.imul(seed + 17, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// One seed-stalk card per clump: rows close together where the head is, so its outline reads.
// position.z marks every other head row as a spikelet (1) or the gap between two (0), so a panicle's
// outline steps in and out instead of reading as one solid shape.
// Only clumps whose hash is under `maxShare` can ever carry one, so the rest cost nothing.
export function buildStalks(clumps, maxShare = 0.5) {
  // finer rows up the head: its outline steps in and out row by row (spikelets, florets)
  const ts = [0, 0.3, 0.55, 0.66, 0.7, 0.74, 0.78, 0.82, 0.86, 0.9, 0.93, 0.96]
  const pos = []
  ts.forEach((t, i) => { const z = t > 0.6 && i % 2 === 0 ? 1 : 0; pos.push(-1, t, z, 1, t, z) })
  pos.push(0, 1, 0)
  const idx = [], rows = ts.length
  for (let i = 0; i < rows - 1; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  idx.push((rows - 1) * 2, (rows - 1) * 2 + 1, rows * 2)
  const inst = []
  for (let i = 0; i < clumps.length; i += 4) if (clumps[i + 2] < maxShare) inst.push(clumps[i], clumps[i + 1], clumps[i + 2], 0)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.setAttribute('aClump', new THREE.InstancedBufferAttribute(new Float32Array(inst), 4))
  g.instanceCount = inst.length / 4
  return g
}

// Clover: a trefoil leaf per instance, three per clump (one at the plant's centre and one out along
// each of two runners), placed and grown in the vertex shader. A leaflet is a plain egg shape, broad
// end out (white clover's leaflets are obovate), a fan around its middle, starting a little out from
// the leaf's centre so the three read apart. The centre leaf's instance also carries the plant's
// flower: a thin stem and a flat painted head of two shapes, its lobed silhouette and a dab of light.
// position: x across (-1..1 as a share of the half-width), y from where it joins the leaf stalk (0) to
// its tip (1), z the leaflet (0..2); z = 3 the leaf stalk (x -1..1, y 0 ground .. 1 leaf); z = 4 the
// flower stem (the same); z = 5 the head (seven scallops, the florets in the outline) and z = 6 its
// light, x y in head radii.
export function buildTrefoils(clumps, perClump = 3, seed = 11) {
  const pos = [], idx = []
  const fan = (cx, cy, z, n, ring) => {
    const c = pos.length / 3
    pos.push(cx, cy, z)
    for (let i = 0; i < n; i++) { const [x, y] = ring((i / n) * Math.PI * 2); pos.push(x, y, z) }
    for (let i = 0; i < n; i++) idx.push(c, c + 1 + i, c + 1 + ((i + 1) % n))
  }
  for (let l = 0; l < 3; l++) fan(0, 0.55, l, 12, (a) => {
    const y = 0.53 - 0.47 * Math.cos(a)
    return [0.5 * Math.sin(a) * (0.78 + 0.42 * (y - 0.06) / 0.94), y]
  })
  const quad = (z) => {
    const p = pos.length / 3
    pos.push(-1, 0, z, 1, 0, z, -1, 1, z, 1, 1, z)
    idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2)
  }
  quad(3) // leaf stalk
  quad(4) // flower stem
  // the head: seven round scallops with narrow notches between them, five vertices to each
  fan(0, 0, 5, 35, (a) => { const k = 0.86 + 0.14 * Math.sqrt(Math.abs(Math.cos(3.5 * a + 0.4))); return [k * Math.cos(a), k * Math.sin(a)] })
  // its light: a round dab
  fan(0, 0, 6, 12, (a) => [Math.cos(a), Math.sin(a)])
  const rand = mulberry32(seed)
  const clump = [], leaf = []
  for (let i = 0; i < clumps.length; i += 4) {
    const a0 = rand() * Math.PI * 2, a1 = a0 + Math.PI * (0.6 + rand() * 0.8)
    for (let k = 0; k < perClump; k++) {
      clump.push(clumps[i], clumps[i + 1], k / perClump, clumps[i + 2])
      // runner direction, how far out along it, the leaf's own turn, a size/height jitter
      const out = k === 0 ? 0.015 : k === 1 ? 0.1 + rand() * 0.04 : 0.13 + rand() * 0.05
      leaf.push(k === 2 ? a1 : a0 + (rand() - 0.5) * 0.4, out, rand() * Math.PI * 2, rand())
    }
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.setAttribute('aClump', new THREE.InstancedBufferAttribute(new Float32Array(clump), 4))
  g.setAttribute('aLeaf', new THREE.InstancedBufferAttribute(new Float32Array(leaf), 4))
  g.instanceCount = clump.length / 4
  return g
}

// Wildflowers: at most one per clump, on the clumps a hash picks (maxShare of them, independent of the
// seed-stalk hash); the shader thins them into drifts and picks each one's kind. One instance is a stem
// card (position.z 0: x -1..1 across, y 0 root .. 1 top) and a head card facing the camera (z 1: x, y
// -1..1 over the flower's face).
// aFlower: root xz on the tile, rank (0..1: the drifts keep the lowest ranks), the flower's own pick
// aJit: size, height, turn, lean
export function buildFlowers(clumps, maxShare = 0.22, seed = 23) {
  const pos = [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0, -1, -1, 1, 1, -1, 1, -1, 1, 1, 1, 1, 1]
  const idx = [0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]
  const rand = mulberry32(seed)
  const fl = [], jit = []
  for (let i = 0; i < clumps.length; i += 4) {
    const h = (clumps[i + 2] * 7.31 + 0.17) % 1
    if (h >= maxShare) continue
    const a = rand() * Math.PI * 2, r = 0.02 + rand() * 0.07
    fl.push(clumps[i] + Math.cos(a) * r, clumps[i + 1] + Math.sin(a) * r, h / maxShare, rand())
    jit.push(rand(), rand(), rand(), rand())
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.setAttribute('aFlower', new THREE.InstancedBufferAttribute(new Float32Array(fl), 4))
  g.setAttribute('aJit', new THREE.InstancedBufferAttribute(new Float32Array(jit), 4))
  g.instanceCount = fl.length / 4
  return g
}

// The Marsh's reeds (reedVert): one instance per clump on a jittered grid over a tile (tile m across,
// about `spacing` apart); the clump's parts are one geometry: seven strap leaves (z 0..6, rows up to the
// tip), and two stems (z 7, 8) with their heads (z 9, 10) and spikes (z 11, 12). x -1..1 across, y 0..1.
export function buildReeds(tile = 40, spacing = 0.6, seed = 31) {
  const pos = [], idx = []
  const strip = (z, ys) => {
    const b = pos.length / 3
    for (const y of ys) pos.push(-1, y, z, 1, y, z)
    for (let i = 0; i < ys.length - 1; i++) { const a = b + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  }
  for (let z = 0; z < 7; z++) strip(z, [0, 0.3, 0.55, 0.78, 1])
  for (let k = 0; k < 2; k++) { strip(7 + k, [0, 1]); strip(9 + k, [0, 0.2, 0.5, 0.8, 1]); strip(11 + k, [0, 1]) }
  const rnd = mulberry32(seed), n = Math.round(tile / spacing), inst = []
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) inst.push((i + 0.15 + 0.7 * rnd()) * spacing - tile / 2, (j + 0.15 + 0.7 * rnd()) * spacing - tile / 2, rnd(), 0)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.setAttribute('aClump', new THREE.InstancedBufferAttribute(new Float32Array(inst), 4))
  g.instanceCount = inst.length / 4
  return g
}

// The Marsh's lily pads (lilyVert): one instance per pad on a jittered grid (xz, hash, flower hash); the
// pad (z 0, a quad in its radii). With flowers, the other mesh: the flower's outer petals (z 1..8) and
// inner ones (z 9..14) as cards, and its heart (z 15), for only the pads that may flower (flower hash
// under maxFlower: the lilies slider's top).
export function buildLilies(tile = 36, spacing = 0.5, seed = 37, flowers = false, maxFlower = 0.5) {
  const pos = [], idx = []
  const quad = (z, x0, x1, y0, y1) => {
    const b = pos.length / 3
    pos.push(x0, y0, z, x1, y0, z, x0, y1, z, x1, y1, z)
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2)
  }
  if (!flowers) quad(0, -1, 1, -1, 1)
  else { for (let z = 1; z < 15; z++) quad(z, -1, 1, 0, 1); quad(15, -1, 1, -1, 1) }
  const rnd = mulberry32(seed), n = Math.round(tile / spacing), inst = []
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + rnd()) * spacing - tile / 2, z = (j + rnd()) * spacing - tile / 2, h = rnd(), f = rnd()
    if (!flowers || f < maxFlower) inst.push(x, z, h, f)
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.setAttribute('aPad', new THREE.InstancedBufferAttribute(new Float32Array(inst), 4))
  g.instanceCount = inst.length / 4
  return g
}
