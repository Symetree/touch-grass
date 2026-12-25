// The rocks of the Marsh, the Stream and the Volcano: their shapes, where they lie, and the field the rest of the
// world reads them from.
//
// A shape is a boulder worn down from a broken block: a dozen and a half flat faces (a tilted top, shoulders,
// flanks, an underside) meeting at softly worn edges. It is one function, rockF (rockF in shaders.js is the
// same): how far a point lies outside the nearest faces' planes, blended where they meet, the point first
// swayed a little by a few sines, so no face is quite flat and no edge quite straight. The mesh is a sphere's
// points moved out to where it is 0; the shader shades each pixel by its slope, so the faces and edges stay
// crisp however few triangles there are; and the field below cuts it at the ground or the water.
//
// They lie in families, as water and frost leave them: a big boulder (up to about 1 m across), half sunk in
// the bank or the bed, with middling ones leaning in round it and small stones strewn at its foot, all of one
// kind of stone. The Marsh's stand along its pools' shores; the Stream's along its banks, half in the water,
// and now and then a cluster out in its current. The rest are lone small stones. Each family belongs to a cell
// of the land and comes from that cell's hash, so it is always the same one there. The Volcano's are basalt, broken and
// hardly worn: flat-topped slabs standing in its magma, piles of blocks along the banks, and some half buried in the ash
// (lavaRocks). The Beach's are boulders the sea has rolled smooth, in a few families where its waves break (SURFED).
//
// The field (uRock, 2.6 cm a texel, following the focus): each rock drawn from above as a quad that keeps
// the most of what is there. r: 0.6 m less the distance to the nearest rock's edge, where it meets the ground
// or the water, whichever stands higher (over 0.6 inside it); a small stone's reach is shorter. g: the shadow
// it casts. b, a: on the Stream, the torn edges of its wake and the light lines of the waves standing behind
// it. So the grass can part round a rock, the soil lie bare and dark at its foot, and the water ring it,
// darken under it and break on it, each for one texture read (RAM and time: 1536 x 1536 half floats, drawn
// again only when the focus, the water's level or the sun has moved).

import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ihash, landHeight, terrainHeight, streamC, streamDC, streamHW, lavaC, lavaDC, lavaHW, lavaEdge } from './fields.js'
import { beachAt } from './beach.js'
import { rockVert, rockFrag, basaltFrag, boulderFrag, rockFieldVert, rockFieldFrag } from './shaders.js'

const TAU = Math.PI * 2
export const NP = 16, NV = 12          // faces to a shape, shapes
const NB = 14, NSLAB = 7, NS = 7, ROLLED = NV + NB, NALL = ROLLED + NS // and the Volcano's own, after those: slabs with flat tops and steep sides, then broken blocks; then the Beach's
const SOFT = { big: 23, small: 10, sharp: 40, rolled: 6.5 } // how sharp the edges are: a boulder's, a small water-rolled stone's; a Volcano's, that nothing has worn; and the Beach's
export const BIG = 0.13                // (m) from this radius up a rock has a boulder's edges and the finer mesh
const FIELD = 70, FRES = 2560          // the field's window (m) and texels
export const REACH = 33.5              // how far from the focus rocks are kept (m)
const FINE = 24                        // (and those under a boulder's size: further off they would be specks)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---- shapes ------------------------------------------------------------------------------------------
// each: its planes (n, d: 4 numbers a face), the sines' phases, its top and bottom (y in its own unit frame), two
// cracks' planes and the way its beds lie
const shapes = []
function makeShape(i) {
  const r = rng(9176 + i * 7919), P = new Float32Array(NP * 4)
  let k = 0
  const face = (el, az, d) => {
    const e = (el * Math.PI) / 180, c = Math.cos(e)
    P[k++] = c * Math.cos(az); P[k++] = Math.sin(e); P[k++] = c * Math.sin(az); P[k++] = d
  }
  // a top that tilts (some hardly, some as a wedge), four shoulders, six flanks, an underside
  const own = i >= NV && i < ROLLED, slab = own && i < NV + NSLAB
  const tip = slab ? 2 + 7 * r() : own ? 14 + 24 * r() : i % 3 === 2 ? 24 + 10 * r() : 6 + 12 * r(), a0 = r() * TAU
  face(90 - tip, a0, slab ? 0.4 + 0.12 * r() : own ? 0.46 + 0.16 * r() : (i % 3 === 2 ? 0.5 : 0.58) + 0.12 * r())
  const s0 = r() * TAU
  // (the Volcano's: three corners broken off its top, and seven sides, a slab's nearly upright)
  if (own) for (let j = 0; j < 3; j++) face((slab ? 38 : 26) + 18 * r(), s0 + (j + 0.8 * (r() - 0.5)) * (TAU / 3), 0.68 + 0.2 * r())
  else for (let j = 0; j < 4; j++) face(30 + 28 * r(), s0 + (j + 0.7 * (r() - 0.5)) * (TAU / 4), 0.74 + 0.22 * r())
  const f0 = r() * TAU, sides = own ? 7 : 6
  for (let j = 0; j < sides; j++) face(slab ? -4 + 18 * r() : own ? -10 + 32 * r() : -6 + 26 * r(), f0 + (j + 0.75 * (r() - 0.5)) * (TAU / sides), 0.74 + 0.26 * r())
  for (let j = 0; j < 4; j++) face(-32 - 24 * r(), f0 + 0.5 + (j + 0.6 * (r() - 0.5)) * (TAU / 4), 0.82 + 0.18 * r())
  face(-90, 0, 0.74)
  const unit = () => { const y = 2 * r() - 1, a = r() * TAU, c = Math.sqrt(1 - y * y); return [c * Math.cos(a), y, c * Math.sin(a)] }
  const ca = r() * TAU
  const steep = (a) => { const y = 0.7 * (r() - 0.5), c = Math.sqrt(1 - y * y); return [c * Math.cos(a), y, c * Math.sin(a)] }
  const bed = unit(); bed[1] = 1.6 // (nearly level, a little tilted)
  const bl = Math.hypot(...bed)
  return { P, ph: [r() * TAU, r() * TAU, r() * TAU], top: 0.7, bot: 0.7,
    crack: [[...steep(ca), 0.5 * (r() - 0.5)], [...steep(ca + 1.1 + 0.9 * r()), 0.7 * (r() - 0.5)]] /* (at an angle to each other) */, bed: bed.map((v) => v / bl) }
}
// How far (x, y, z), in the rock's own unit frame, lies outside it, and that distance's slope (into G): rockF
// in shaders.js. k: how sharp its edges are
const G = [0, 0, 0]
const W1 = 0.055, F1 = 2.9, W2 = 0.022, F2 = 6.7
export function rockF(sh, x, y, z, k) {
  const { P, ph } = sh
  const qx = x + W1 * Math.sin(F1 * y + ph[0]) + W2 * Math.sin(F2 * z + 1.7 * ph[1])
  const qy = y + W1 * Math.sin(F1 * z + ph[1]) + W2 * Math.sin(F2 * x + 1.7 * ph[2])
  const qz = z + W1 * Math.sin(F1 * x + ph[2]) + W2 * Math.sin(F2 * y + 1.7 * ph[0])
  let m = -1e3, s = 0, gx = 0, gy = 0, gz = 0
  for (let i = 0; i < NP * 4; i += 4) {
    const v = P[i] * qx + P[i + 1] * qy + P[i + 2] * qz - P[i + 3]
    if (v > m) {
      const e = Math.exp(k * (m - v))
      s = s * e + 1; gx = gx * e + P[i]; gy = gy * e + P[i + 1]; gz = gz * e + P[i + 2]
      m = v
    } else {
      const e = Math.exp(k * (v - m))
      s += e; gx += P[i] * e; gy += P[i + 1] * e; gz += P[i + 2] * e
    }
  }
  G[0] = gx / s; G[1] = gy / s; G[2] = gz / s
  return m + Math.log(s) / k
}
export const shapeOf = (rk) => shapes[rk.v]
export const softOf = (rk) => (rk.v >= ROLLED ? SOFT.rolled : rk.v >= NV ? SOFT.sharp : rk.r >= BIG ? SOFT.big : SOFT.small)

let planeTex = null
const meshes = {}
// the shapes' planes as a texture, and each mesh: the directions (an icosphere's) and, a row to a shape, where
// each one's point lies
function buildShapes() {
  if (planeTex) return
  for (let i = 0; i < NALL; i++) shapes.push(makeShape(i))
  for (const [name, detail] of [['big', 12], ['small', 5]]) {
    let g = new THREE.IcosahedronGeometry(1, detail)
    g.deleteAttribute('normal'); g.deleteAttribute('uv')
    g = mergeVertices(g, 1e-4)
    const u = g.attributes.position, n = u.count, data = new Float32Array(n * NALL * 4)
    for (let i = 0; i < NALL; i++) {
      let top = -9, bot = 9
      for (let j = 0; j < n; j++) {
        const x = u.getX(j), y = u.getY(j), z = u.getZ(j)
        let t = 0.9
        for (let it = 0; it < 7; it++) {
          const f = rockF(shapes[i], x * t, y * t, z * t, i >= ROLLED ? SOFT.rolled : i >= NV ? SOFT.sharp : SOFT[name])
          t = Math.min(1.6, Math.max(0.2, t - f / Math.max(G[0] * x + G[1] * y + G[2] * z, 0.25)))
        }
        const o = (i * n + j) * 4
        data[o] = x * t; data[o + 1] = y * t; data[o + 2] = z * t; data[o + 3] = 1
        top = Math.max(top, y * t); bot = Math.min(bot, y * t)
      }
      if (name === 'big') { shapes[i].top = top; shapes[i].bot = -bot }
    }
    const tex = new THREE.DataTexture(data, n, NALL, THREE.RGBAFormat, THREE.FloatType)
    tex.minFilter = tex.magFilter = THREE.NearestFilter
    tex.needsUpdate = true
    meshes[name] = { geo: g, tex }
  }
  const w = NP + 5, d = new Float32Array(w * NALL * 4)
  shapes.forEach((s, i) => {
    d.set(s.P, i * w * 4)
    d.set([...s.ph, s.top], (i * w + NP) * 4)
    d.set(s.crack[0], (i * w + NP + 1) * 4)
    d.set(s.crack[1], (i * w + NP + 2) * 4)
    d.set([...s.bed, 0], (i * w + NP + 3) * 4)
  })
  planeTex = new THREE.DataTexture(d, w, NALL, THREE.RGBAFormat, THREE.FloatType)
  planeTex.minFilter = planeTex.magFilter = THREE.NearestFilter
  planeTex.needsUpdate = true
}

// ---- where they lie ------------------------------------------------------------------------------------
// One rock, r across from its middle, its top standing `stand` m over the ground or the pools' lowest water,
// whichever is higher (bed: over the ground, wherever that is), its foot always in the ground
// (slab: on the Volcano, true for one of its slabs, false for one of its blocks; rolled: one of the Beach's)
function place(out, r01, o) {
  const { x, z, r, stand, kind, moss, lowest, bed, slab, rolled } = o
  const g = landHeight(x, z), h = r01(), v = rolled ? ROLLED + (Math.floor(r01() * 7) % NS) : slab === undefined ? Math.floor(r01() * NV) % NV : NV + (slab ? 0 : NSLAB) + (Math.floor(r01() * 7) % 7), sh = shapes[v]
  let sx = r * lerp(1.02, 1.3, r01()), sz = r * lerp(0.8, 1.02, r01())
  let sy = r * lerp(0.78, 1.05, r01())
  const top = (bed ? g : Math.max(g, lowest)) + stand
  const deep = top - g + 0.03 + 0.12 * r
  // (tall enough to stand on the bed; and broader for it, or it would stand in the water as a spike)
  const tall = deep / (sh.top + sh.bot) / sy
  if (tall > 1) { sy *= tall; const w = Math.min(tall ** 0.6, 1.7); sx *= w; sz *= w }
  const yaw = r01() * TAU
  out.push({ x, z, y: top - sy * sh.top, r, sx, sy, sz, v, yaw, cr: Math.cos(yaw), sr: Math.sin(yaw), h, kind, moss, top, g })
  return out[out.length - 1]
}
// a family round (x, z): R its big one's radius; along: the way the shore runs there (a unit vector), which
// its stones string out along; wet: how they stand in water
function family(out, r01, { x, z, R, along, lowest, mids, smalls, calm = 1, rolled }) {
  const kr = r01(), kind = kr < 0.42 ? 0 : kr < 0.7 ? 1 : kr < 0.9 ? 2 : 3
  const mossy = r01() < 0.62 ? 0.35 + 0.65 * r01() : 0.12 * r01()
  const kin = () => (r01() < 0.82 ? kind : Math.floor(r01() * 3))
  const dry = (px, pz) => terrainHeight(px, pz) > lowest + 0.03
  const big = place(out, r01, { x, z, r: R, stand: R * (dry(x, z) ? lerp(1.0, 1.25, r01()) : lerp(0.6, 0.95, r01())), kind, moss: mossy, lowest, rolled })
  const near = (d, sp) => {
    // mostly up and down the shore from it, fewer in front and behind
    let a = Math.atan2(along[1], along[0]) + (r01() < 0.5 ? 0 : Math.PI) + (r01() + r01() - 1) * sp
    return [x + Math.cos(a) * d, z + Math.sin(a) * d]
  }
  for (let i = 0; i < mids; i++) {
    const r = R * lerp(0.36, 0.62, r01()), [px, pz] = near((R + r) * lerp(0.82, 1.12, r01()), 1.5)
    place(out, r01, { x: px, z: pz, r, stand: r * (dry(px, pz) ? lerp(0.7, 1, r01()) : lerp(0.15, 0.75, r01())), kind: kin(), moss: mossy * lerp(0.4, 1, r01()), lowest, rolled })
  }
  for (let i = 0; i < smalls; i++) {
    const r = lerp(0.035, 0.1, r01() ** 1.6), [px, pz] = near(R * 1.05 + r + (r01() ** 1.4) * (0.35 + R) * calm, 2.4)
    place(out, r01, { x: px, z: pz, r, stand: r * lerp(0.55, 1.0, r01()), kind: kin(), moss: 0.3 * mossy, lowest, bed: true, rolled })
  }
  return big
}
const noise2 = (x, y, s) => { // (a slow noise: where along the shores the families gather)
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const h = (a, b) => ihash(ix + a + s, iy + b - s)
  return lerp(lerp(h(0, 0), h(1, 0), u), lerp(h(0, 1), h(1, 1), u), v)
}
// the Marsh: a cell MC m across. amount: P.marsh.stones
const MC = 3
function marshCell(i, j, amount, lowest) {
  const out = [], r01 = rng((ihash(i, j + 500) * 4294967296) >>> 0)
  const near = (px, pz) => { const g = terrainHeight(px, pz) - lowest; return g > -0.26 && g < 0.05 }
  // (at open water: somewhere within a stride the pool is a hand deep or more)
  const open = (px, pz) => { for (let k = 0; k < 8; k++) if (terrainHeight(px + 0.9 * Math.cos(k * 0.785), pz + 0.9 * Math.sin(k * 0.785)) < lowest - 0.13) return true; return false }
  const cl = noise2(i * 0.45, j * 0.45, 17)
  let x = (i + 0.25 + 0.5 * r01()) * MC, z = (j + 0.25 + 0.5 * r01()) * MC
  const want = r01() < amount * 2.2 * smooth(0.2, 0.6, cl)
  // (slid to the shore: down or up the land's slope, till it lies about at the pools' lowest line)
  const aim = lowest + lerp(-0.16, -0.01, r01())
  for (let k = 0; k < 6; k++) {
    const e = 0.15, g = terrainHeight(x, z), dx = (terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e), dz = (terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e)
    const s2 = Math.max(dx * dx + dz * dz, 0.004), m = Math.min(0.4, Math.abs(aim - g) / Math.sqrt(s2)) * Math.sign(aim - g) / Math.sqrt(s2)
    x += dx * m; z += dz * m
  }
  const held = Math.abs(x / MC - i - 0.5) < 0.75 && Math.abs(z / MC - j - 0.5) < 0.75 && near(x, z) && open(x, z)
  if (want && held) {
    const e = 0.2, dx = terrainHeight(x + e, z) - terrainHeight(x - e, z), dz = terrainHeight(x, z + e) - terrainHeight(x, z - e), l = Math.hypot(dx, dz) || 1
    const R = lerp(0.26, 0.52, r01() ** 1.2)
    family(out, r01, { x, z, R, along: [-dz / l, dx / l], lowest, mids: 1 + Math.floor(r01() * 3), smalls: 3 + Math.floor(r01() * 5) })
  } else {
    // a few lone stones
    const n = r01() < amount ? 1 + Math.floor(r01() * 3) : 0
    for (let k = 0; k < n; k++) {
      const px = (i + r01()) * MC, pz = (j + r01()) * MC
      const r = lerp(0.05, 0.15, r01() ** 2)
      if (near(px, pz) && open(px, pz)) place(out, r01, { x: px, z: pz, r, stand: r * lerp(0.6, 1, r01()), kind: Math.floor(r01() * 3), moss: 0.4 * r01(), lowest, bed: true })
    }
  }
  return out
}
// the Stream: a cell SC m along it. Families along its banks; in one cell in six, a cluster in its current
const SC = 3.2
function streamCell(i, lowest) {
  const out = [], r01 = rng((ihash(i, 911) * 4294967296) >>> 0)
  const at = (x, across) => { const dc = streamDC(x), il = 1 / Math.sqrt(1 + dc * dc); return [x - dc * il * across, streamC(x) + il * across, [il, dc * il]] }
  const x = (i + 0.25 + 0.5 * r01()) * SC, hw = streamHW(x), kind = r01()
  if (kind < 0.17) {
    const [px, pz, along] = at(x, (r01() - 0.5) * 0.7 * hw)
    family(out, r01, { x: px, z: pz, R: lerp(0.2, 0.3, r01()), along, lowest, mids: 1 + Math.floor(r01() * 3), smalls: 2 + Math.floor(r01() * 3), calm: 0.6 })
  } else if (kind < 0.74) {
    const side = ihash(Math.floor(i / 2), 94) < 0.5 ? -1 : 1, R = lerp(0.2, 0.5, r01() ** 1.2)
    const [px, pz, along] = at(x, side * (hw + lerp(-0.7, 0.35, r01()) * R))
    family(out, r01, { x: px, z: pz, R, along, lowest, mids: 1 + Math.floor(r01() * 3), smalls: 3 + Math.floor(r01() * 5) })
  }
  const n = Math.floor(r01() * 3)
  for (let k = 0; k < n; k++) {
    const lx = (i + r01()) * SC, side = r01() < 0.5 ? -1 : 1, r = lerp(0.05, 0.13, r01() ** 1.6)
    const [px, pz] = at(lx, side * (streamHW(lx) - lerp(-0.1, 0.35, r01())))
    place(out, r01, { x: px, z: pz, r, stand: r * lerp(0.6, 1, r01()), kind: Math.floor(r01() * 3), moss: 0.4 * r01(), lowest, bed: true })
  }
  return out
}

// the Volcano, from x0 to x1 along it. amount: P.volcano.rocks. (moss is how much ash lies on one)
const LC = 2.5
function lavaCell(i, amount) {
  const out = [], r01 = rng((ihash(i, 1733) * 4294967296) >>> 0), low = { lowest: 0 }
  const at = (x, across) => { const dc = lavaDC(x), il = 1 / Math.sqrt(1 + dc * dc); return [x - dc * il * across, lavaC(x) + il * across] }
  const clear = (x, z, r) => out.every((k) => Math.hypot(k.x - x, k.z - z) > (k.r + r) * 0.95)
  const strewn = (x, z, R, n, reach) => { // the bits that broke off
    for (let k = 0; k < n; k++) {
      const r = lerp(0.03, 0.1, r01() ** 1.8), a = r01() * TAU, d = R + r + (r01() ** 1.5) * reach, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      if (lavaEdge(px, pz) > 0.12) place(out, r01, { ...low, x: px, z: pz, r, stand: r * lerp(0.4, 0.9, r01()), kind: 0, moss: r01(), bed: true, slab: false })
    }
  }
  // out in the magma: a slab, or a few of them, as stepping stones across it
  const x = (i + 0.2 + 0.6 * r01()) * LC, slabs = r01(), n = slabs < 0.56 * amount ? 1 + Math.floor(r01() * 2.5) : 0
  let across = (r01() - 0.5) * 1.3 * (lavaHW(x) - 0.4)
  for (let k = 0; k < n; k++) {
    const r = lerp(0.2, 0.46, r01() ** 0.9) * (k ? 0.8 : 1), px = x + (k ? (r01() - 0.5) * 1.5 : 0), [bx, bz] = at(px, across)
    if (lavaEdge(bx, bz) < -0.12 && clear(bx, bz, r)) place(out, r01, { ...low, x: bx, z: bz, r, stand: r * lerp(0.28, 0.55, r01()), kind: 0, moss: lerp(0.35, 0.9, r01()), slab: true })
    across += (across > 0 ? -1 : 1) * lerp(0.75, 1.3, r01())
  }
  // along each bank: a pile, the biggest at its back or its foot in the magma, the rest fallen round it
  for (const side of [-1, 1]) {
    const want = r01() < 0.62 * amount, R = lerp(0.24, 0.6, r01() ** 1.15), px = (i + r01()) * LC, mids = 1 + Math.floor(r01() * 3.4), bits = 2 + Math.floor(r01() * 5)
    if (!want) { strewn(...at(px, side * (lavaHW(px) + 0.5)), 0, Math.floor(r01() * 3), 0.7); continue }
    const [bx, bz] = at(px, side * (lavaHW(px) + lerp(-0.35, 0.95, r01()) * R + 0.1))
    if (!clear(bx, bz, R)) continue
    place(out, r01, { ...low, x: bx, z: bz, r: R, stand: R * lerp(0.7, 1.05, r01()), kind: 0, moss: lerp(0.2, 0.8, r01()), slab: r01() < 0.45 })
    for (let k = 0; k < mids; k++) {
      const r = R * lerp(0.36, 0.7, r01()), a = Math.atan2(lavaDC(px), 1) + (r01() < 0.5 ? 0 : Math.PI) + (r01() + r01() - 1) * 1.4, d = (R + r) * lerp(0.84, 1.1, r01())
      place(out, r01, { ...low, x: bx + Math.cos(a) * d, z: bz + Math.sin(a) * d, r, stand: r * lerp(0.55, 0.95, r01()), kind: 0, moss: lerp(0.2, 0.8, r01()), slab: r01() < 0.4 })
    }
    strewn(bx, bz, R, bits, 0.8)
  }
  return out
}
// and out on the ash, in cells of a grid: some lone, some two or three together, sunk in it to the shoulders
const AC = 4.2
function ashCell(i, j, amount) {
  const out = [], r01 = rng((ihash(i + 700, j - 300) * 4294967296) >>> 0), x = (i + 0.15 + 0.7 * r01()) * AC, z = (j + 0.15 + 0.7 * r01()) * AC
  if (r01() > 0.5 * amount || lavaEdge(x, z) < 1.3) return out
  const R = lerp(0.16, 0.5, r01() ** 1.4), n = Math.floor(r01() * 3), low = { lowest: 0, kind: 0 }
  place(out, r01, { ...low, x, z, r: R, stand: R * lerp(0.35, 0.8, r01()), moss: lerp(0.5, 1, r01()), slab: r01() < 0.4 })
  for (let k = 0; k < n; k++) {
    const r = R * lerp(0.3, 0.62, r01()), a = r01() * TAU, d = (R + r) * lerp(0.95, 1.6, r01())
    place(out, r01, { ...low, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r, stand: r * lerp(0.4, 0.85, r01()), moss: lerp(0.5, 1, r01()), slab: false })
  }
  for (let k = 0; k < 3; k++) {
    const r = lerp(0.03, 0.08, r01() ** 1.6), a = r01() * TAU, d = R + r01() * 0.9
    place(out, r01, { ...low, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r, stand: r * lerp(0.4, 0.9, r01()), moss: r01(), bed: true, slab: false })
  }
  return out
}

// the Beach: where its families lie (x, z), how large the biggest of each is (m), and how many middling ones and small stones lie by it
const SURFED = [
  [6.4, -1.8, 0.56, 3, 5], [-2.2, -8.2, 0.6, 2, 3], [-9.6, -6.5, 0.72, 3, 4], [12.6, -1.4, 0.62, 3, 5], [2.6, -9.3, 0.5, 1, 1], [-5.6, -12.3, 0.42, 2, 2], [-15.5, -5.2, 0.5, 2, 5],
]
function surfRocks(amount) {
  const out = []
  SURFED.slice(0, Math.round(amount * SURFED.length)).forEach(([x, z, R, mids, smalls], i) => {
    const e = 0.2, dx = beachAt(x + e, z)[0] - beachAt(x - e, z)[0], dz = beachAt(x, z + e)[0] - beachAt(x, z - e)[0], l = Math.hypot(dx, dz) || 1
    family(out, rng(4099 + i * 977), { x, z, R, along: [-dz / l, dx / l], lowest: 0.03, mids, smalls, rolled: true })
  })
  return out
}

// ---- drawn --------------------------------------------------------------------------------------------
const MAX = { big: 700, small: 1500 }
export function createRocks(renderer, mat, U) {
  // the field, read by everything else (U.uRock, U.uRockRect; its size is 0 on a map without rocks)
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false })
  U.uRock.value = rt.texture
  const own = { uRockP: { value: null }, uRockV: { value: null }, uRockK: { value: new THREE.Vector4() }, uMossRow: { value: 0 } }
  const mk = (n) => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)
  const sets = { big: ['iA', 'iB', 'iC'].map(() => mk(MAX.big)), small: ['iA', 'iB', 'iC'].map(() => mk(MAX.small)), all: ['iA', 'iB', 'iC', 'iD'].map(() => mk(MAX.big + MAX.small)) }
  const geo = (src, set) => {
    const g = new THREE.InstancedBufferGeometry()
    if (src) { g.setAttribute('position', src.attributes.position); g.setIndex(src.index) }
    else { g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]) }
    set.forEach((a, i) => g.setAttribute(['iA', 'iB', 'iC', 'iD'][i], a))
    g.instanceCount = 0
    return g
  }
  const group = new THREE.Group()
  group.visible = false
  const parts = {}, stone = {}, basalt = {}, boulder = {}
  const fieldScene = new THREE.Scene(), fieldCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  let field = null
  function build() {
    if (field) return
    buildShapes()
    own.uRockP.value = planeTex
    for (const name of ['big', 'small']) {
      const u = { ...own, uRockV: { value: meshes[name].tex } }
      stone[name] = mat(rockVert, rockFrag, {}, u)
      basalt[name] = mat(rockVert, basaltFrag, {}, u)
      boulder[name] = mat(rockVert, boulderFrag, {}, u)
      const m = new THREE.Mesh(geo(meshes[name].geo, sets[name]), stone[name])
      m.frustumCulled = false
      parts[name] = m
      group.add(m)
    }
    field = new THREE.Mesh(geo(null, sets.all), mat(rockFieldVert, rockFieldFrag, { depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, own))
    field.frustumCulled = false
    fieldScene.add(field)
    rt.setSize(FRES, FRES)
  }

  // ---- the ones about a place: whole cells, kept as they are made ------------------------------------------
  const cells = new Map()
  let key = ''
  const S = { map: '', amount: 0, lowest: 0 }
  function kept(i, j, make) {
    const k = i * 100003 + j
    let c = cells.get(k)
    if (!c) cells.set(k, (c = make()))
    return c
  }
  const cell = (i, j) => kept(i, j, () => (S.map === 'stream' ? streamCell(i, S.lowest) : marshCell(i, j, S.amount, S.lowest)))
  // the Volcano's that stand in its magma: where, and how far across where it meets them (lava.js)
  function inLava(amount) {
    buildShapes()
    const out = []
    for (let i = Math.floor(-24 / LC); i <= 24 / LC; i++) for (const k of lavaCell(i, amount)) {
      const r = 0.86 * Math.sqrt(k.sx * k.sz)
      if (k.r >= BIG && lavaEdge(k.x, k.z) < 0.6 * r) out.push({ x: k.x, z: k.z, r })
    }
    return out
  }
  // which stone they are of, on this map
  function wear(map) {
    build()
    for (const name in parts) parts[name].material = (map === 'volcano' ? basalt : map === 'beach' ? boulder : stone)[name]
  }
  // the Stream's, from x0 to x1 along it (flow.js)
  function along(x0, x1, out = []) {
    if (S.map !== 'stream') return out
    for (let i = Math.floor(x0 / SC) - 1; i <= Math.floor(x1 / SC) + 1; i++) out.push(...cell(i, 0))
    return out
  }
  function around(x, z) {
    const out = [], R = REACH
    if (S.map === 'volcano') {
      for (let i = Math.floor((x - R) / LC); i <= Math.floor((x + R) / LC); i++) out.push(...kept(i, 9999, () => lavaCell(i, S.amount)))
      for (let j = Math.floor((z - R) / AC); j <= Math.floor((z + R) / AC); j++) for (let i = Math.floor((x - R) / AC); i <= Math.floor((x + R) / AC); i++) out.push(...kept(i, j, () => ashCell(i, j, S.amount)))
    } else if (S.map === 'stream') along(x - R, x + R, out)
    else if (S.map === 'beach') out.push(...kept(0, 0, () => surfRocks(S.amount)))
    else for (let j = Math.floor((z - R) / MC); j <= Math.floor((z + R) / MC); j++) for (let i = Math.floor((x - R) / MC); i <= Math.floor((x + R) / MC); i++) out.push(...cell(i, j))
    return out.filter((k) => (k.x - x) ** 2 + (k.z - z) ** 2 < (k.r < BIG ? FINE * FINE : R * R))
  }

  // ---- each frame ------------------------------------------------------------------------------------------
  let list = [], cx = 1e9, cz = 1e9, drawn = ''
  const rect = U.uRockRect.value
  function write() {
    const n = { big: 0, small: 0, all: 0 }
    const put = (set, i, k) => {
      const [A, B, C, D] = sets[set].map((a) => a.array), o = i * 4
      A[o] = k.x; A[o + 1] = k.y; A[o + 2] = k.z; A[o + 3] = k.yaw
      B[o] = k.sx; B[o + 1] = k.sy; B[o + 2] = k.sz; B[o + 3] = k.v
      C[o] = k.h; C[o + 1] = k.moss; C[o + 2] = k.kind; C[o + 3] = softOf(k)
      if (D) { D[o] = k.tx ?? 1; D[o + 1] = k.ty ?? 0; D[o + 2] = k.U ?? 0; D[o + 3] = k.R ?? 0 }
    }
    for (const k of list) {
      const s = k.r >= BIG ? 'big' : 'small'
      if (n[s] >= MAX[s]) continue
      put(s, n[s]++, k)
      put('all', n.all++, k)
    }
    for (const s in sets) for (const a of sets[s]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[s] * 4); a.needsUpdate = true }
    parts.big.geometry.instanceCount = n.big
    parts.small.geometry.instanceCount = n.small
    field.geometry.instanceCount = n.all
  }
  // map: 'marsh', 'stream', 'volcano', 'beach' or '' for none; amount: how many (0..1); lowest: the pools' lowest level; sun: how
  // clear the weather's sun is; flow: how fast the Stream runs
  function update({ map, amount, lowest, x, z, level, sun, flow, mossRow }) {
    if (!map || amount <= 0) { group.visible = false; rect.z = rect.w = 0; S.map = ''; key = ''; return }
    build()
    U.uRock.value = rt.texture // (the Exotic Dunes' rocks put a field of their own there: formations.js)
    const k = `${map} ${amount} ${lowest}`
    if (k !== key) { key = k; wear(map); S.map = map; S.amount = amount; S.lowest = lowest; cells.clear(); cx = 1e9 }
    const moved = Math.abs(x - cx) > 1 || Math.abs(z - cz) > 1
    if (moved) {
      cx = Math.round(x); cz = Math.round(z)
      list = around(cx, cz)
      if (cells.size > 3000) { cells.clear(); list = around(cx, cz) }
    }
    group.visible = true
    own.uRockK.value.set(x, z, sun, flow > 0 ? 1 : 0)
    own.uMossRow.value = mossRow
    const s = U.uSunDir.value
    const now = `${cx} ${cz} ${level.toFixed(3)} ${s.x.toFixed(3)} ${s.y.toFixed(3)} ${s.z.toFixed(3)} ${U.uKey.value.x.toFixed(2)} ${flow.toFixed(2)}`
    if (moved || now !== drawn) {
      drawn = now
      const t = FIELD / FRES, fx = Math.round(cx / t) * t, fz = Math.round(cz / t) * t
      rect.set(fx - FIELD / 2, fz - FIELD / 2, FIELD, FIELD)
      return true // (its field is to be drawn again: draw, once the current has seen them)
    }
    return false
  }
  function draw() {
    write()
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, c = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha()
    renderer.setRenderTarget(rt)
    renderer.setClearColor(0, 0)
    renderer.clear()
    renderer.autoClear = false
    renderer.render(fieldScene, fieldCam)
    renderer.autoClear = auto
    renderer.setClearColor(c, a)
    renderer.setRenderTarget(was)
  }
  // The top of the highest rock over (x, z), where it stands higher than o.y: how high (o.y) and how it slopes there
  // (o.gx, o.gz). False: there is none (clippings.js lands on them)
  function topAt(x, z, o) {
    if (!group.visible) return false
    let found = false
    for (const rk of list) {
      const dx = x - rk.x, dz = z - rk.z, m = 1.3 * Math.max(rk.sx, rk.sz)
      if (rk.top < o.y || dx * dx + dz * dz > m * m) continue
      const lx = (rk.cr * dx - rk.sr * dz) / rk.sx, lz = (rk.sr * dx + rk.cr * dz) / rk.sz, sh = shapeOf(rk), k = softOf(rk)
      // straight down from over it to its face
      let y = sh.top + 0.05, hit = false
      for (let it = 0; it < 14 && y > -0.4; it++) {
        const f = rockF(sh, lx, y, lz, k)
        if (f < 0.01) { hit = true; break }
        y -= f / Math.max(G[1], 0.4)
      }
      const h = rk.y + y * rk.sy
      if (!hit || h <= o.y) continue
      const q = rk.sy / Math.max(G[1], 0.12), a = (-G[0] * q) / rk.sx, b = (-G[2] * q) / rk.sz
      o.y = h
      o.gx = a * rk.cr + b * rk.sr
      o.gz = -a * rk.sr + b * rk.cr
      found = true
    }
    return found
  }
  return { group, own, update, draw, along, build, wear, inLava, topAt, rt, fieldScene, fieldCam, parts, get list() { return list } }
}
