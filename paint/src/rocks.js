import * as THREE from 'three'
import { ihash, landHeight, terrainHeight, streamC, streamDC, streamHW, lavaC, lavaDC, lavaHW, lavaEdge } from './fields.js'
import { beachAt } from './beach.js'
import { SHAPES, SHAPE, STONES, relight } from './rockkinds.js'
import { keyAt, overcast, COAST } from './daylight.js'
import { turn } from './species.js'
import { wakeVert, wakeFrag } from './shaders.js'

// The rocks of the Marsh, the Stream, the Volcano and the Beach: where they lie, and what they are like there. (How a rock is made and drawn: stones.js and
// rockkinds.js; where those of the rocky maps lie: crags.js.)
//
// They lie in families, as water and frost leave them: a big boulder (up to about 1 m across), half sunk in
// the bank or the bed, with middling ones leaning in round it and small stones strewn at its foot, all of one
// kind of stone. The Marsh's stand along its pools' shores; the Stream's along its banks, half in the water,
// and now and then a cluster out in its current. The rest are lone small stones. Each family belongs to a cell
// of the land and comes from that cell's hash, so it is always the same one there. The Volcano's are basalt, broken and
// hardly worn: flat-topped slabs standing in its magma, piles of blocks along the banks, and some half buried in the ash
// (lavaCell, ashCell). The Beach's are boulders the sea has rolled smooth, in a few families where its waves break (SURFED).

const TAU = Math.PI * 2
export const BIG = 0.13                // (m) from this radius up a rock counts as a big one
export const REACH = 27                // how far from the middle rocks are kept (m)
const FINE = 23                        // (and those under a boulder's size: further off they would be specks)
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

// ---- what they are like --------------------------------------------------------------------------------
// of each map: the shapes (rockkinds.js) of its boulders, its small stones and its slabs; and how they are painted (stones.js: wear). A rock's share of the first coat is its own (moss: place)
const WATERSIDE = {
  as: 'wet', coats: [['moss', 1, { up: 0.8, side: [0.2, 270], tone: 0.44, sun: 0.22, broad: 0.45, dab: 0.12, line: 0.8, soft: 0.07, share: 1.1, strong: 0.9 }]], k: [0.05, 0.6, 0.75], foot: [0.86, 0.97, 0.7], water: [0.74, 0.95, 1.02], wet: [0.05, 0.1, 0.25, 0.3], meet: 0.8,
}
export const STREWN = {
  marsh: { big: ['boulder0', 'boulder1', 'boulder2', 'boulder3', 'rolled0'], small: ['cobble0', 'cobble1'], look: WATERSIDE },
  stream: { big: ['rolled0', 'boulder0', 'rolled1', 'boulder2', 'rolled2'], small: ['cobble0', 'cobble1'], look: WATERSIDE },
  volcano: {
    big: ['block0', 'block1', 'block3', 'raft1'], small: ['shard0', 'shard1'], slab: ['raft0', 'raft1'],
    look: { as: 'hot', coats: [['dust', 1, { line: 0.8, share: 0.7, tone: 0.36, sun: 0.3, thick: 0.35 }]], k: [0.07, 0.8, 0.55], foot: [1, 1, 1], meet: 0.8 },
  },
  // (sand lies up against their foot, where they stand on it)
  beach: {
    big: ['rolled0', 'rolled1', 'rolled2'], small: ['cobble0', 'cobble1'],
    look: { as: 'wet', coats: [['dust', 1, { up: 0.1, side: [0, 0], low: [1.5, 0.045], crease: 0, edge: 0, broad: 0.6, dab: 0.1, line: 0.75, share: 0.1, soft: 0.1, tone: 0.34 }]], k: [0.05, 0.7, 0.5], foot: [1.06, 1.05, 1.03], water: [0.86, 1.0, 1.04], wet: [0.1, 0.13, 1, 0.7], meet: 0.6 },
  },
}
export function rockLook(map, ROW) {
  const own = map === 'volcano' ? ROW.water : map === 'beach' ? ROW.magma : ROW.stone // (the Volcano's bare rock and the Beach's boulders have rows of their own)
  return { ...STREWN[map].look, rows: { stone: own, stone2: ROW.stone2, stone3: ROW.stone3, crust: ROW.crust, crust2: ROW.crust2, moss: ROW.base, cover: ROW.snow } }
}
// Their colours at this hour (rows of the ramp by name: species.js). k: the hour's key (daylight.js), clear: how clear the sky is
export function rockRamps(P, map, hour, k, clear = 1) {
  if (map === 'volcano') return { stone2: turn(k.rock, [16, 1.3, 1.03]), stone3: turn(k.rock, [-26, 1.2, 0.97]) }
  if (map === 'beach') return { stone2: turn(k.hot, [18, 1.35, 1.04]), stone3: turn(k.hot, [-60, 0.9, 0.98]) }
  const noon = keyAt(P, 12, 1, 1, COAST).cover, now = keyAt(P, hour, 1, 1, COAST).cover, S = STONES.honey
  const at = (ramp) => { const r = relight(ramp, noon, now); return clear < 1 ? overcast(r, 0.6 * (1 - clear)) : r }
  return { stone: at(S.ramp), stone2: at(S.piles[0]), stone3: at(S.piles[1]) }
}

// ---- where they lie ------------------------------------------------------------------------------------
// One rock, r across from its middle, its top standing `stand` m over the ground or the pools' lowest water,
// whichever is higher (bed: over the ground, wherever that is), its foot always in the ground. of: the shapes it may have; moss: how much of the first coat it has
const HUES = [0, 0.3, -0.3, 0.12] // (a family's stone, by its kind)
function place(out, r01, o) {
  const { x, z, r, stand, kind, moss, lowest, bed, of } = o
  const g = landHeight(x, z), h = r01(), shape = of[Math.floor(r01() * of.length) % of.length], asp = SHAPES[SHAPE[shape]].asp
  let L = 1.08 * r * lerp(1.02, 1.3, r01()), W = 1.08 * r * lerp(0.8, 1.02, r01())
  const own = (Math.sqrt(L * W) / Math.sqrt(asp[0] * asp[1])) * lerp(0.86, 1.14, r01()) // (as high as its kind is)
  const top = (bed ? g : Math.max(g, lowest)) + stand, deep = top - g + 0.03 + 0.12 * r
  // (tall enough to stand on the bed; and broader for it, or it would stand in the water as a spike)
  const tall = deep / (1.2 * own)
  if (tall > 1) { const w = Math.min(tall ** 0.6, 1.7); L *= w; W *= w }
  const H = Math.max(deep, 0.75 * own), yaw = r01() * TAU, flip = (h * 97) % 1 < 0.5 ? -1 : 1
  out.push({
    shape, x, y: top - H, z, H, L, W, yaw: -yaw, lx: 0, lz: 0, flip, h, hue: HUES[kind] + 0.2 * (((h * 31) % 1) - 0.5), share: moss, tone: 0.05 * (((h * 53) % 1) - 0.5), low: H, // (as stones.js has them)
    r, top, g, sx: L, sz: W * flip, cr: Math.cos(yaw), sr: Math.sin(yaw), // (and as the current asks for them: flow.js)
  })
  return out[out.length - 1]
}
// a family round (x, z): R its big one's radius; along: the way the shore runs there (a unit vector), which
// its stones string out along; wet: how they stand in water
function family(out, r01, { x, z, R, along, lowest, mids, smalls, calm = 1, of }) {
  const kr = r01(), kind = kr < 0.42 ? 0 : kr < 0.7 ? 1 : kr < 0.9 ? 2 : 3
  const mossy = r01() < 0.62 ? 0.35 + 0.65 * r01() : 0.12 * r01()
  const kin = () => (r01() < 0.82 ? kind : Math.floor(r01() * 3))
  const dry = (px, pz) => terrainHeight(px, pz) > lowest + 0.03
  const big = place(out, r01, { x, z, r: R, stand: R * (dry(x, z) ? lerp(1.0, 1.25, r01()) : lerp(0.6, 0.95, r01())), kind, moss: mossy, lowest, of: of.big })
  const near = (d, sp) => {
    // mostly up and down the shore from it, fewer in front and behind
    let a = Math.atan2(along[1], along[0]) + (r01() < 0.5 ? 0 : Math.PI) + (r01() + r01() - 1) * sp
    return [x + Math.cos(a) * d, z + Math.sin(a) * d]
  }
  for (let i = 0; i < mids; i++) {
    const r = R * lerp(0.36, 0.62, r01()), [px, pz] = near((R + r) * lerp(0.82, 1.12, r01()), 1.5)
    place(out, r01, { x: px, z: pz, r, stand: r * (dry(px, pz) ? lerp(0.7, 1, r01()) : lerp(0.15, 0.75, r01())), kind: kin(), moss: mossy * lerp(0.4, 1, r01()), lowest, of: of.big })
  }
  for (let i = 0; i < smalls; i++) {
    const r = lerp(0.035, 0.1, r01() ** 1.6), [px, pz] = near(R * 1.05 + r + (r01() ** 1.4) * (0.35 + R) * calm, 2.4)
    place(out, r01, { x: px, z: pz, r, stand: r * lerp(0.55, 1.0, r01()), kind: kin(), moss: 0.3 * mossy, lowest, bed: true, of: of.small })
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
    family(out, r01, { x, z, R, along: [-dz / l, dx / l], lowest, mids: 1 + Math.floor(r01() * 3), smalls: 3 + Math.floor(r01() * 5), of: STREWN.marsh })
  } else {
    // a few lone stones
    const n = r01() < amount ? 1 + Math.floor(r01() * 3) : 0
    for (let k = 0; k < n; k++) {
      const px = (i + r01()) * MC, pz = (j + r01()) * MC
      const r = lerp(0.05, 0.15, r01() ** 2)
      if (near(px, pz) && open(px, pz)) place(out, r01, { x: px, z: pz, r, stand: r * lerp(0.6, 1, r01()), kind: Math.floor(r01() * 3), moss: 0.4 * r01(), lowest, bed: true, of: STREWN.marsh.small })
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
    family(out, r01, { x: px, z: pz, R: lerp(0.2, 0.3, r01()), along, lowest, mids: 1 + Math.floor(r01() * 3), smalls: 2 + Math.floor(r01() * 3), calm: 0.6, of: STREWN.stream })
  } else if (kind < 0.74) {
    const side = ihash(Math.floor(i / 2), 94) < 0.5 ? -1 : 1, R = lerp(0.2, 0.5, r01() ** 1.2)
    const [px, pz, along] = at(x, side * (hw + lerp(-0.7, 0.35, r01()) * R))
    family(out, r01, { x: px, z: pz, R, along, lowest, mids: 1 + Math.floor(r01() * 3), smalls: 3 + Math.floor(r01() * 5), of: STREWN.stream })
  }
  const n = Math.floor(r01() * 3)
  for (let k = 0; k < n; k++) {
    const lx = (i + r01()) * SC, side = r01() < 0.5 ? -1 : 1, r = lerp(0.05, 0.13, r01() ** 1.6)
    const [px, pz] = at(lx, side * (streamHW(lx) - lerp(-0.1, 0.35, r01())))
    place(out, r01, { x: px, z: pz, r, stand: r * lerp(0.6, 1, r01()), kind: Math.floor(r01() * 3), moss: 0.4 * r01(), lowest, bed: true, of: STREWN.stream.small })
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
      if (lavaEdge(px, pz) > 0.12) place(out, r01, { ...low, x: px, z: pz, r, stand: r * lerp(0.4, 0.9, r01()), kind: 0, moss: r01(), bed: true, of: STREWN.volcano.small })
    }
  }
  // out in the magma: a slab, or a few of them, as stepping stones across it
  const x = (i + 0.2 + 0.6 * r01()) * LC, slabs = r01(), n = slabs < 0.56 * amount ? 1 + Math.floor(r01() * 2.5) : 0
  let across = (r01() - 0.5) * 1.3 * (lavaHW(x) - 0.4)
  for (let k = 0; k < n; k++) {
    const r = lerp(0.2, 0.46, r01() ** 0.9) * (k ? 0.8 : 1), px = x + (k ? (r01() - 0.5) * 1.5 : 0), [bx, bz] = at(px, across)
    if (lavaEdge(bx, bz) < -0.12 && clear(bx, bz, r)) place(out, r01, { ...low, x: bx, z: bz, r, stand: r * lerp(0.28, 0.55, r01()), kind: 0, moss: lerp(0.35, 0.9, r01()), of: STREWN.volcano.slab })
    across += (across > 0 ? -1 : 1) * lerp(0.75, 1.3, r01())
  }
  // along each bank: a pile, the biggest at its back or its foot in the magma, the rest fallen round it
  for (const side of [-1, 1]) {
    const want = r01() < 0.62 * amount, R = lerp(0.24, 0.6, r01() ** 1.15), px = (i + r01()) * LC, mids = 1 + Math.floor(r01() * 3.4), bits = 2 + Math.floor(r01() * 5)
    if (!want) { strewn(...at(px, side * (lavaHW(px) + 0.5)), 0, Math.floor(r01() * 3), 0.7); continue }
    const [bx, bz] = at(px, side * (lavaHW(px) + lerp(-0.35, 0.95, r01()) * R + 0.1))
    if (!clear(bx, bz, R)) continue
    place(out, r01, { ...low, x: bx, z: bz, r: R, stand: R * lerp(0.7, 1.05, r01()), kind: 0, moss: lerp(0.2, 0.8, r01()), of: r01() < 0.45 ? STREWN.volcano.slab : STREWN.volcano.big })
    for (let k = 0; k < mids; k++) {
      const r = R * lerp(0.36, 0.7, r01()), a = Math.atan2(lavaDC(px), 1) + (r01() < 0.5 ? 0 : Math.PI) + (r01() + r01() - 1) * 1.4, d = (R + r) * lerp(0.84, 1.1, r01())
      place(out, r01, { ...low, x: bx + Math.cos(a) * d, z: bz + Math.sin(a) * d, r, stand: r * lerp(0.55, 0.95, r01()), kind: 0, moss: lerp(0.2, 0.8, r01()), of: r01() < 0.4 ? STREWN.volcano.slab : STREWN.volcano.big })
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
  place(out, r01, { ...low, x, z, r: R, stand: R * lerp(0.35, 0.8, r01()), moss: lerp(0.5, 1, r01()), of: r01() < 0.4 ? STREWN.volcano.slab : STREWN.volcano.big })
  for (let k = 0; k < n; k++) {
    const r = R * lerp(0.3, 0.62, r01()), a = r01() * TAU, d = (R + r) * lerp(0.95, 1.6, r01())
    place(out, r01, { ...low, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r, stand: r * lerp(0.4, 0.85, r01()), moss: lerp(0.5, 1, r01()), of: STREWN.volcano.big })
  }
  for (let k = 0; k < 3; k++) {
    const r = lerp(0.03, 0.08, r01() ** 1.6), a = r01() * TAU, d = R + r01() * 0.9
    place(out, r01, { ...low, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r, stand: r * lerp(0.4, 0.9, r01()), moss: r01(), bed: true, of: STREWN.volcano.small })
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
    family(out, rng(4099 + i * 977), { x, z, R, along: [-dz / l, dx / l], lowest: 0.03, mids, smalls, of: STREWN.beach })
  })
  return out
}

// ---- those about the middle ------------------------------------------------------------------------------
export function createRocks(U) {
  const cells = new Map(), S = { map: '', amount: 0, lowest: 0 }
  let key = '', list = []
  function kept(i, j, make) {
    const k = i * 100003 + j
    let c = cells.get(k)
    if (!c) cells.set(k, (c = make()))
    return c
  }
  const cell = (i, j) => kept(i, j, () => (S.map === 'stream' ? streamCell(i, S.lowest) : marshCell(i, j, S.amount, S.lowest)))
  // the Volcano's that stand in its magma: where, and how far across where it meets them (lava.js)
  function inLava(amount) {
    const out = []
    for (let i = Math.floor(-24 / LC); i <= 24 / LC; i++) for (const k of lavaCell(i, amount)) {
      const r = 0.8 * Math.sqrt(k.L * k.W)
      if (k.r >= BIG && lavaEdge(k.x, k.z) < 0.6 * r) out.push({ x: k.x, z: k.z, r })
    }
    return out
  }
  // the Stream's, from x0 to x1 along it (flow.js)
  function along(x0, x1, out = []) {
    if (S.map !== 'stream') return out
    for (let i = Math.floor(x0 / SC) - 1; i <= Math.floor(x1 / SC) + 1; i++) out.push(...cell(i, 0))
    return out
  }
  function around() {
    const out = [], R = REACH, cellsOf = (size, make) => { for (let j = Math.floor(-R / size); j <= Math.floor(R / size); j++) for (let i = Math.floor(-R / size); i <= Math.floor(R / size); i++) out.push(...make(i, j)) }
    if (S.map === 'volcano') {
      for (let i = Math.floor(-R / LC); i <= Math.floor(R / LC); i++) out.push(...kept(i, 9999, () => lavaCell(i, S.amount)))
      cellsOf(AC, (i, j) => kept(i, j, () => ashCell(i, j, S.amount)))
    } else if (S.map === 'stream') along(-R, R, out)
    else if (S.map === 'beach') out.push(...surfRocks(S.amount))
    else cellsOf(MC, cell)
    return out.filter((k) => Math.hypot(k.x, k.z) < (k.r < BIG ? FINE : R))
  }
  // The rocks of map ('' for none): amount: how many of them (0..1); lowest: the pools' lowest level. True: they are others than they were
  function lay(map, amount, lowest) {
    const k = map ? `${map} ${amount} ${lowest}` : ''
    if (k === key) return false
    key = k
    cells.clear()
    Object.assign(S, { map, amount, lowest })
    list = map && amount > 0 ? around() : []
    return true
  }

  // ---- the Stream's white water at them ----
  // Where its current runs fast enough to break on one: the torn edges of its wake, and the light lines of the waves standing behind it, into b and a of the field (stones.js)
  const N = 200, A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage), B = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage)
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  geo.setAttribute('iA', A)
  geo.setAttribute('iB', B)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene()
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: wakeVert, fragmentShader: wakeFrag, uniforms: { uRockRect: U.uRockRect },
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }))
  mesh.frustumCulled = false
  scene.add(mesh)
  // (once the current has said how it runs past them: tx, ty its way there, U its speed, R how far across it finds them)
  // (of: which rocks; the Rocky Falls' are not of this list: crags.js)
  function wakes(stones, level, of = list) {
    let n = 0
    for (const k of of) {
      if (n >= N || !(k.U > 0.35) || (k.r < 0.1 && !(k.R > 0.05))) continue
      A.array.set([k.x, k.z, k.tx, k.ty], n * 4)
      B.array.set([k.U, k.R ?? 0, level - k.top, k.L], n++ * 4)
    }
    if (!n) return
    geo.instanceCount = n
    for (const a of [A, B]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true }
    stones.drawTo(scene, cam, stones.fieldRT)
  }
  return { lay, along, inLava, wakes, wake: [mesh, cam, scene], get list() { return list }, get kit() { const k = STREWN[S.map]; return k ? [...new Set([...k.big, ...k.small, ...(k.slab ?? [])])] : [] } }
}
