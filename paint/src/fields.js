import * as THREE from 'three'
import { paintBakeFrag, coverBakeFrag, dynBakeFrag, terrainBakeFrag, bakeVert, stampVert, mowStampFrag, rakeStampFrag, slumpFrag, washFrag, seaWetFrag, frothFrag, handStampFrag, fillFrag, pushSimFrag, waveSimFrag, sowFrag, shoreBakeFrag, columnVert, columnFrag, swashFrag, DUNE, COURSES } from './shaders.js'
import { rows, LUT_ROWS, SPECIES, TAB_W, table } from './species.js'
import { exotic, exoH, exoVeg } from './exotic.js'
import { beachH, beachVeg } from './beach.js'
import { basalt, basaltH, basaltVeg, COL, SWELLU } from './basalt.js'
import { crags, cragH, cragVeg } from './crags.js'

// ---- terrain height on the CPU: bit-identical to theight() in shaders.js -------------------------
export function ihash(x, y) {
  let h = (Math.imul(x + 32768, 374761393) + Math.imul(y + 32768, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function tnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const a = ihash(ix, iy), b = ihash(ix + 1, iy), c = ihash(ix, iy + 1), d = ihash(ix + 1, iy + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
export const tfbm = (x, y) => tnoise(x, y) * 0.55 + tnoise(x * 2.03 + 13.1, y * 2.03 + 5.2) * 0.28 + tnoise(x * 4.1 + 7.7, y * 4.1 + 1.3) * 0.17
// the Dunes: as duneAt() in shaders.js (the same integer-hash noise; the rest in doubles, so within a
// hair of the GPU's). [height, share of the dune's height, the dune's height]
const DW = [0.9063078, 0.4226183], REPOSE = 0.63
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
function duneRidge(i, v) {
  const TAU = 6.2832, p1 = TAU * ihash(i, 5), p2 = TAU * ihash(i, 23), p3 = TAU * ihash(i, 71), { HF, SF } = DUNE
  const n = 0.5 + 0.3 * Math.sin(v * HF + p1) + 0.24 * Math.sin(v * HF * 1.73 + p2) + 0.3 * (tnoise(v * HF * 0.45 + 31.7 * ihash(i, 9), i * 7.31 + 0.5) - 0.5)
  const tall = sstep(DUNE.LO, DUNE.HI, n)
  const f = sstep(0.12, 0.92, 0.5 + 0.5 * Math.sin(v * 0.135 + p2 + 1.7)), fork = DUNE.FORK * DUNE.A * (i & 1) * (ihash(i, 131) < 0.5 ? -1 : 1) * f
  return [fork + DUNE.SWEEP * (0.62 * Math.sin(v * SF + p3 + 0.9 * i) + 0.38 * Math.sin(v * SF * 1.9 + p1 + 2.1)) + DUNE.BOW * (1 - tall) * (1 - tall), tall]
}
const duneUp = (t) => 0.5 + 0.5 * Math.cos(Math.PI * Math.min(t, 1))
const duneDown = (d, hz, tall) => {
  const soft = hz * Math.pow(duneUp(d / (DUNE.LL * (0.5 + 0.5 * tall))), DUNE.LEE)
  const g = REPOSE * (0.35 + 0.65 * sstep(0.06, 0.4, tall)), rr = 0.05 + 1.1 * (1 - sstep(0.1, 0.5, tall))
  const s = hz - g * (d < rr ? (0.5 * d * d) / rr : d - 0.5 * rr), ft = DUNE.FOOT * hz + 1e-4, o = Math.max(ft - Math.abs(s), 0)
  return soft + (Math.min(hz, Math.max(s, 0) + (o * o) / (4 * ft)) - soft) * DUNE.SLIP
}
function duneH(x, y) {
  let u = x * DW[0] + y * DW[1], v = -x * DW[1] + y * DW[0], best = 0, amp = 0, sum = 0
  u += DUNE.WARP * (tnoise(u * 0.17 + 7.3, v * 0.17 + 2.9) - 0.5)
  v += 2 * DUNE.WARP * (tnoise(u * 0.11 + 41.7, v * 0.11 + 19.1) - 0.5)
  const row = Math.floor(u / DUNE.A)
  for (let i = row - 2; i <= row + 2; i++) {
    const [c, tall] = duneRidge(i, v)
    if (tall <= 0) { sum += 1; continue }
    const hz = DUNE.H * tall, d = u - (i + 0.5) * DUNE.A - c, skew = (duneRidge(i, v + 0.1)[0] - c) / 0.1
    const e = d <= 0 ? hz * duneUp(-d / (DUNE.LW * (0.5 + 0.5 * tall))) : duneDown(d / Math.sqrt(1 + skew * skew), hz, tall)
    if (e > best) { best = e; amp = hz }
    sum += Math.exp(e / DUNE.MELT)
  }
  const h = DUNE.MELT * Math.log(sum / 5)
  const rx = 0.8 * x + 0.6 * y, ry = 0.8 * y - 0.6 * x
  const hollow = 1 - sstep(0, 0.3, h)
  return [h + hollow * (DUNE.BAYS * (tnoise(rx * 0.75 + 3, ry * 0.75 + 61) - 0.5) - DUNE.DIP) + (tfbm(x * 0.035 + 5, y * 0.035 + 1) - 0.5) * DUNE.SWELL + (0.6 * tnoise(x * 0.14 + 31, y * 0.14 + 3) + 0.6 * tnoise(rx * 0.31 + 12, ry * 0.31 + 47) - 0.6) * DUNE.ROLL, h / Math.max(amp, 0.01), amp]
}
// the Marsh: as marshH() in shaders.js. Low, nearly flat land with broad hollows (pools ~10-15 m across)
// that run into each other, gentler rises between them, and a little hummocky detail on the banks
const marshH = (x, y) => {
  const h = (tfbm(x * 0.062 + 3, y * 0.062 + 8) - 0.5) * 1.6 + (tfbm(x * 0.17 + 11, y * 0.17 + 2) - 0.5) * 0.5 + (tfbm(x * 0.47 + 5, y * 0.47 + 1) - 0.5) * 0.1
  const d = Math.max(-0.18 - h, 0)
  return h - 2.4 * d * d / (d + 0.04) // (the pools' beds falling away under their lowest line)
}
// the Stream: as streamC() .. streamH() in shaders.js. A winding creek through meadow, its course in
// world xz (STREAM_LAND: where its map's noise lies)
export const STREAM_LAND = COURSES.creek.land, SALT_LAND = COURSES.salt.land
// (of the map one is on: the Exotic Stream's river, the Rocky Falls', or else the creek)
export const courseNow = () => (land.kind === 6 ? COURSES.salt : land.kind === 9 ? COURSES.falls : COURSES.creek)
export const streamC = (x) => { const { a, k, p, mid } = courseNow(); return a[0] * Math.sin(k[0] * x + p[0]) + a[1] * Math.sin(k[1] * x + p[1]) + a[2] * Math.sin(k[2] * x + p[2]) + mid }
export const streamDC = (x) => { const { a, k, p } = courseNow(); return a[0] * k[0] * Math.cos(k[0] * x + p[0]) + a[1] * k[1] * Math.cos(k[1] * x + p[1]) + a[2] * k[2] * Math.cos(k[2] * x + p[2]) }
export const streamDDC = (x) => { const { a, k, p } = courseNow(); return -a[0] * k[0] * k[0] * Math.sin(k[0] * x + p[0]) - a[1] * k[1] * k[1] * Math.sin(k[1] * x + p[1]) - a[2] * k[2] * k[2] * Math.sin(k[2] * x + p[2]) }
export const streamHW = (x) => { const { w, wa, wk, wp, lip, narrow } = courseNow(); return (w + wa[0] * Math.sin(wk[0] * x + wp[0]) + wa[1] * Math.sin(wk[1] * x + wp[1])) * (narrow ? 1 - (1 - narrow) * sstep(lip - 4, lip, x) : 1) }
// streamBend and streamAcross: how hard it bends at wx, how far from its deepest line, how much of a bar
function acrossAt(wx, ac, hw, dc) {
  const c2 = -2.4 * streamDDC(wx) * Math.pow(1 + dc * dc, -1.5)
  const bend = c2 / Math.sqrt(1 + c2 * c2), q = Math.min(1, Math.max(-1, ac / hw)), t = 0.4 * bend
  return [bend, q > t ? (q - t) / (1 - t) : (t - q) / (1 + t), Math.abs(bend) * sstep(0, 0.35, (t - q) * Math.sign(bend))]
}
function streamH(wx, wz, px, pz) {
  const dc = streamDC(wx), hw = streamHW(wx)
  const ac = (wz - streamC(wx)) / Math.sqrt(1 + dc * dc), e = Math.abs(ac) - hw
  const [bend, k, bar] = acrossAt(wx, ac, hw, dc)
  const bed = -0.62 * (0.74 + 0.34 * Math.abs(bend)) * Math.pow(Math.max(1 - k * k, 0), 0.9 + 0.9 * bar) + (tfbm(px * 0.9 + 3, pz * 0.9 + 1) - 0.5) * 0.06 * (1 - sstep(0.6, 1, k))
  const bank = 0.28 * sstep(0, 0.9, e) + (tfbm(px * 0.5 + 9, pz * 0.5 + 4) - 0.5) * 0.04 * sstep(0.2, 0.9, e)
  const hills = Math.max(tfbm(px * 0.06 + 2, pz * 0.06 + 7) - 0.3, 0) * 2.2 * sstep(1.5, 7, e)
  return (e < 0 ? bed : bank) + hills
}
// the Exotic Stream: as saltAt() .. saltVeg() in shaders.js. Gives m outside the water's line, m into the pink, m into a patch of
// scrub, m across from the river's middle
export function saltAt(wx, wz) {
  const px = wx + SALT_LAND[0], pz = wz + SALT_LAND[1], dc = streamDC(wx), ac = (wz - streamC(wx)) / Math.sqrt(1 + dc * dc), e = Math.abs(ac) - streamHW(wx)
  const wide = 0.3 + 0.5 * tnoise(px * 0.23 + 7, pz * 0.23 + 3) + 0.2 * (tnoise(px * 0.8 + 2, pz * 0.8 + 9) - 0.5) + 0.1 * (tnoise(px * 2.6 + 5, pz * 2.6 + 1) - 0.5)
  const f = tnoise(px * 0.17 + 21, pz * 0.17 + 5) + 0.26 * (tnoise(px * 0.6 + 3, pz * 0.6 + 14) - 0.5) - 0.05 * Math.max(e - 4, 0), patchy = (f - 0.63) * 6
  return [e, e - wide, Math.min(patchy, (e - wide - 0.15) * 1.4), ac]
}
function saltH(wx, wz) {
  const px = wx + SALT_LAND[0], pz = wz + SALT_LAND[1], [e, pink, scrub, ac] = saltAt(wx, wz), hw = streamHW(wx)
  const t = 0.15 * acrossAt(wx, ac, hw, streamDC(wx))[0], q = Math.min(1, Math.max(-1, ac / hw)), k = q > t ? (q - t) / (1 - t) : (t - q) / (1 + t)
  const bed = -0.33 * hw * Math.pow(1 - k * k, 1.5)
  const low = 0.2 * sstep(0, 0.85, e) - 0.045 * sstep(-0.5, 0.5, pink) + 0.07 * sstep(0, 0.9, scrub) + (tfbm(px * 0.3 + 9, pz * 0.3 + 4) - 0.5) * 0.09 * sstep(0.3, 1.6, e)
  return (e < 0 ? bed : low) + Math.max(tfbm(px * 0.05 + 2, pz * 0.05 + 7) - 0.36, 0) * 1.7 * sstep(6, 18, e)
}
export function saltVeg(wx, wz) {
  const px = wx + SALT_LAND[0], pz = wz + SALT_LAND[1], [e, pink, scrub] = saltAt(wx, wz)
  const strip = sstep(0.1, 0.35, pink) * (1 - sstep(0.8, 1.4, pink)) * sstep(0.52, 0.66, tnoise(px * 0.31 + 17, pz * 0.31 + 8))
  const dens = Math.max(sstep(0, 0.8, scrub), 0.75 * strip), t0 = 0.72 - 0.42 * dens
  return sstep(t0, t0 + 0.07, tfbm(px * 1.25 + 5, pz * 1.25 + 11)) * sstep(0.04, 0.2, dens)
}
// the Volcano: as lavaC() .. lavaVeg() in shaders.js. A river of magma between banks of its own cooled rock, through a plain
// of ash; its course in world xz (LAVA_LAND: where its map's noise lies)
export const LAVA_LAND = [-391.7, 268.3], LAVA_W = 1.65
export const lavaC = (x) => 2.3 * Math.sin(x * 0.19 + 2.4) + 1.1 * Math.sin(x * 0.43 + 0.6) + 0.22 * Math.sin(x * 0.8 + 4) - 1.35
export const lavaDC = (x) => 0.437 * Math.cos(x * 0.19 + 2.4) + 0.473 * Math.cos(x * 0.43 + 0.6) + 0.176 * Math.cos(x * 0.8 + 4)
export const lavaHW = (x) => LAVA_W + 0.32 * Math.sin(x * 0.31 + 0.4) + 0.16 * Math.sin(x * 0.83 + 2)
// how far outside the magma's edge world (wx, wz) lies (m; less than 0 on the magma)
export function lavaEdge(wx, wz) {
  const dc = lavaDC(wx), px = wx + LAVA_LAND[0], pz = wz + LAVA_LAND[1]
  return Math.abs(wz - lavaC(wx)) / Math.sqrt(1 + dc * dc) - lavaHW(wx) + 0.6 * (tfbm(px * 0.85 + 3, pz * 0.85 + 6) - 0.5) + 0.2 * (tnoise(px * 2.9 + 8, pz * 2.9 + 1) - 0.5)
}
const LK = [[0.437, 0.19, 2.4], [0.473, 0.43, 0.6], [0.176, 0.8, 4]]
export function lavaU(x) {
  let i2 = 0
  for (let i = 0; i < 3; i++) {
    const [a, k, p] = LK[i], th = k * x + p
    i2 += a * a * (0.5 * x + Math.sin(2 * th) / (4 * k))
    for (let j = i + 1; j < 3; j++) { const [b, q, r] = LK[j], ph = q * x + r; i2 += a * b * (Math.sin(th - ph) / (k - q) + Math.sin(th + ph) / (k + q)) }
  }
  return x + 0.435 * i2 - 0.625611 * Math.cos(0.31 * x + 0.4) - 0.116831 * Math.cos(0.83 * x + 2)
}
// the magma's own frame at world (wx, wz), in m: along it, and across it (the banks at -+LAVA_W)
export function lavaFrame(wx, wz) {
  const dc = lavaDC(wx), hw = lavaHW(wx), ac = (wz - lavaC(wx)) / Math.sqrt(1 + dc * dc)
  return [lavaU(wx) + (dc * ac * hw) / LAVA_W, (ac * LAVA_W) / hw]
}
const lavaHump = (px, pz) => sstep(0.55, 0.76, tfbm(px * 0.42 + 19, pz * 0.42 + 5))
const lavaBank = (px, pz) => 0.14 + 0.3 * tnoise(px * 0.55 + 31, pz * 0.55 + 12)
// how far out over its banks the magma lies when it has risen L m (as lavaReach() in shaders.js, with lavaLobe())
export function lavaReach(wx, wz, L = land.lava) {
  if (L <= 0) return 0
  const px = wx + LAVA_LAND[0], pz = wz + LAVA_LAND[1], bank = lavaBank(px, pz)
  return 0.34 * (0.5 - Math.sin(Math.asin(1 - 2 * Math.min(L / bank, 1)) / 3)) + Math.max(L - bank, 0) * (2 + 9 * sstep(0.25, 0.75, tnoise(px * 1.7 + 3, pz * 1.7 + 27)))
}
// how far outside its edge (wx, wz) lies now (m; less than 0 on it): lavaEdge is where that is on a calm day, which the banks, the rocks
// and the grass were laid out by
export const lavaEdgeNow = (wx, wz) => lavaEdge(wx, wz) - lavaReach(wx, wz)
function lavaH(wx, wz, px, pz) {
  const e = lavaEdge(wx, wz), h = lavaDry(e, px, pz), L = land.lava
  if (L <= 0) return h
  const d = lavaReach(wx, wz) - e
  return d <= 0 ? h : h + Math.max(L - h, 0) * sstep(0, 0.03 + Math.min(1.6 * Math.max(L - lavaBank(px, pz), 0), 0.14), d)
}
function lavaDry(e, px, pz) {
  if (e <= 0) return 0
  const bank = lavaBank(px, pz)
  const plain = 0.15 + 0.3 * (tfbm(px * 0.22 + 5, pz * 0.22 + 9) - 0.5) + 0.2 * lavaHump(px, pz) * sstep(0.7, 2.2, e)
  const hills = Math.max(tfbm(px * 0.06 + 2, pz * 0.06 + 7) - 0.3, 0) * 1.9 * sstep(2, 9, e)
  return sstep(0, 0.34, e) * (bank + (plain - bank) * sstep(0.45, 2.3, e)) + hills
}
export function lavaVeg(wx, wz) {
  const px = wx + LAVA_LAND[0], pz = wz + LAVA_LAND[1]
  const e = lavaEdge(wx, wz), low = sstep(0.3, 1.2, e) * (1 - 0.6 * lavaHump(px, pz)), bank = 0.45 * sstep(0.2, 0.55, e) * (1 - sstep(0.9, 1.9, e))
  const dens = Math.max(bank, low * sstep(0.4, 0.68, tfbm(px * 0.22 + 17, pz * 0.22 + 3))), t0 = 0.73 - 0.36 * dens
  return sstep(t0, t0 + 0.07, tfbm(px * 1.25 + 5, pz * 1.25 + 11)) * sstep(0.04, 0.2, dens)
}
// where in the noise the map's land lies (each map is its own stretch of country; the meadow at 0), and
// what land it is (kind: 0 rolling hills, 1 dunes, 2 marsh, 3 stream, 4 volcano, 5 the Exotic Dunes: exotic.js, 6 the Exotic Stream, 7 the Beach: beach.js, 8 the Exotic Beach: basalt.js, 9 the
// Rocky Falls, 10 the Rocky Meadow, 11 the Rocky Dunes, 12 the Rocky Snow, 13 the Rocky Highland: crags.js); bare: on the Dunes, the heights between which the grass thins out to
// the lowest ground, where the rain stands
// (lava: how far the Volcano's magma has risen, m)
export const land = { x: 0, z: 0, kind: 0, bare: [-100, -99], lava: 0 }
// the land as it lies under the Volcano's magma, where that has risen over it: what the rocks were set in
export function landHeight(x, z) {
  return land.kind === 4 ? lavaDry(lavaEdge(x, z), x + land.x, z + land.z) : terrainHeight(x, z)
}
export function terrainHeight(x, z) {
  const wx = x, wz = z
  x += land.x; z += land.z
  if (land.kind === 1) return duneH(x, z)[0]
  if (land.kind === 2) return marshH(x, z)
  if (land.kind === 3) return streamH(wx, wz, x, z)
  if (land.kind === 4) return lavaH(wx, wz, x, z)
  if (land.kind === 5) return exoH(wx, wz)
  if (land.kind === 6) return saltH(wx, wz)
  if (land.kind === 7) return beachH(wx, wz)
  if (land.kind === 8) return basaltH(wx, wz)
  if (land.kind >= 9) return cragH(wx, wz)
  return (tfbm(x * 0.11 + 4, z * 0.11 + 9) - 0.5) * 1.1 + (tfbm(x * 0.32 + 21, z * 0.32) - 0.5) * 0.25
}
// the land's heights below which each share of it lies (shares 0..1, sorted or not), measured at the
// points xz (a flat list x, z, x, z, ...: where the game camera's pixels land): the water level that
// leaves that share of what is seen under water
export function landShares(shares, xz) {
  const h = new Float32Array(xz.length / 2)
  for (let i = 0; i < h.length; i++) h[i] = terrainHeight(xz[i * 2], xz[i * 2 + 1])
  h.sort()
  return shares.map((s) => h[Math.min(h.length - 1, Math.max(0, Math.round(s * (h.length - 1))))])
}
// where dune grass can grow at (x, z) (0..1), as duneVeg() in shaders.js
export function duneVeg(x, z) {
  x += land.x; z += land.z
  const [h, hn, amp] = duneH(x, z)
  const low = (1 - sstep(0.04, 0.24, (hn * amp) / DUNE.H)) * sstep(land.bare[0], land.bare[1], h)
  const dens = low * sstep(0.5, 0.78, tfbm(x * 0.22 + 17, z * 0.22 + 3))
  const t0 = 0.73 - 0.36 * dens
  return sstep(t0, t0 + 0.07, tfbm(x * 1.25 + 5, z * 1.25 + 11)) * sstep(0.04, 0.2, dens)
}

// how well the grass of a map with a loose cover (loose, below) grows at (x, z) (0..1)
export const vegAt = (x, z) => (land.kind === 4 ? lavaVeg(x, z) : land.kind === 5 ? exoVeg(x, z) : land.kind === 6 ? saltVeg(x, z) : land.kind === 7 ? beachVeg(x, z) : land.kind === 8 ? basaltVeg(x, z) : land.kind === 11 ? cragVeg(x, z) : duneVeg(x, z))
// the lands under sand or ash, which the grass stands in as tussocks (the cover bake: coverBakeFrag)
const loose = (kind) => kind === 1 || (kind >= 4 && kind <= 8) || kind === 11

// ---- colour ramp ---------------------------------------------------------------------------------
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
// One row per ramp: row 0 the live ramp, then each species' turn of it and the accents (species.js).
// Shaders sample a row at its texel centre, so rows never bleed into each other.
export function createLut() {
  const data = new Uint8Array(256 * 4 * LUT_ROWS)
  const tex = new THREE.DataTexture(data, 256, LUT_ROWS, THREE.RGBAFormat)
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.colorSpace = THREE.NoColorSpace
  let rowStops = [], steps = 0
  // steps 0: smoothstep between stops, so the ramp has no visible kinks; toward 1 each stop holds over
  // more of its span and the change between two gathers in the middle, so tones settle into the
  // palette's colours as a painter's mixed piles (never a hard band: the change keeps a quarter)
  function fillRow(r, stops) {
    const cols = stops.map(hexRgb), o = r * 256 * 4
    const w = 0.5 - 0.38 * Math.min(1, Math.max(0, steps))
    for (let i = 0; i < 256; i++) {
      const f = (i / 255) * (cols.length - 1)
      const k = Math.min(cols.length - 2, Math.floor(f))
      const u = Math.min(1, Math.max(0, (f - k - 0.5 + w) / (2 * w)))
      const s = u * u * (3 - 2 * u)
      for (let c = 0; c < 3; c++) data[o + i * 4 + c] = Math.round(cols[k][c] + (cols[k + 1][c] - cols[k][c]) * s)
      data[o + i * 4 + 3] = 255
    }
  }
  function set(stops, snow, st = steps, water = null, lush = null, dry = null, magma = null, own = null) {
    steps = st
    rowStops = rows(stops, snow, water, lush, dry, magma, own)
    rowStops.forEach((st, r) => fillRow(r, st))
    tex.needsUpdate = true
  }
  // a row's colour at tone t, for swatches
  const at = (r, t) => { const i = Math.round(t * 255) * 4 + r * 1024; return `rgb(${data[i]},${data[i + 1]},${data[i + 2]})` }
  return { tex, set, at, rows: () => rowStops }
}

// the species table as a float texture: TAB_W texels per species, one species per row
export function createSpeciesTable() {
  const data = new Float32Array(TAB_W * 4 * SPECIES.length)
  const tex = new THREE.DataTexture(data, TAB_W, SPECIES.length, THREE.RGBAFormat, THREE.FloatType)
  tex.magFilter = tex.minFilter = THREE.NearestFilter
  return { tex, set(P) { table(P, data); tex.needsUpdate = true } }
}

// the standard normal's inverse CDF (Acklam's rational approximation, ample for a coverage dial)
function invNorm(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const lo = 0.02425
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
  if (p > 1 - lo) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
  const q = p - 0.5, r = q * q
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

// ---- field windows that follow the focus --------------------------------------------------------
// A window of `size` metres at `res` texels. It recentres in steps of `snap` metres (a whole number
// of texels), so a world point keeps exactly the same texel value and nothing shimmers.
function fieldWindow(size, res) {
  const rect = new THREE.Vector4(-size / 2, -size / 2, size, size)
  return {
    rect, prev: rect.clone(), size, texel: size / res, cx: 0, cz: 0,
    follow(x, z, snap, slack) {
      if (Math.abs(x - this.cx) <= slack && Math.abs(z - this.cz) <= slack) return false
      const nx = Math.round(x / snap) * snap, nz = Math.round(z / snap) * snap
      if (nx === this.cx && nz === this.cz) return false
      this.prev.copy(rect)
      this.cx = nx
      this.cz = nz
      rect.set(nx - size / 2, nz - size / 2, size, size)
      return true
    },
  }
}

// The snow's forest, out of view: groves of pines and birches in a ring 40-56 m out, with open
// stretches between them, so their shadows come across the snow as stripes and cones with sun between.
// A: x, z, height, crown radius; B: 0 pine / 1 birch, seed, crown base (share of the height), trunk
// radius. Fixed (seeded), padded with height-0 trees to NTREE.
const NTREE = 48
function forest() {
  let seed = 20261220
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const A = [], B = []
  const groves = 11
  for (let g = 0; g < groves && A.length < NTREE; g++) {
    const c = ((g + 0.6 * rnd()) / groves) * Math.PI * 2, spread = 0.12 + 0.22 * rnd()
    const n = 3 + Math.floor(rnd() * 5)
    for (let k = 0; k < n && A.length < NTREE; k++) {
      const a = c + (rnd() - 0.5) * spread, r = 40 + 16 * rnd(), pine = rnd() < 0.6
      const H = pine ? 20 + 12 * rnd() : 13 + 7 * rnd()
      const R = pine ? 2.2 + 1.4 * rnd() : 3 + 2 * rnd()
      A.push(new THREE.Vector4(Math.cos(a) * r, Math.sin(a) * r, H, R))
      B.push(new THREE.Vector4(pine ? 0 : 1, rnd() * 100, pine ? 0.3 : 0.45, pine ? 0.22 : 0.15))
    }
  }
  while (A.length < NTREE) { A.push(new THREE.Vector4()); B.push(new THREE.Vector4()) }
  return { A, B }
}

// how much contrast the canopy's depth takes from its masses, by how far it smears them (a share of
// their size): fitted so the share in shade stays the same through the day (shadowCover)
const CAN_GAIN = 2.5
// how thick the noise has to be to make a cloud (cloudShade's uCloud2.w) for a share in shade (at least a quarter as dark
// as it gets): [share, threshold], measured
const CLOUD_FIT = [[0, 0.35], [0.023, 0.22], [0.044, 0.17], [0.077, 0.12], [0.127, 0.07], [0.192, 0.02], [0.313, -0.05], [0.481, -0.13], [0.676, -0.22], [0.876, -0.34], [0.984, -0.5]]
const cloudFrom = (cover) => {
  let i = 1
  while (i < CLOUD_FIT.length - 1 && CLOUD_FIT[i][0] < cover) i++
  const [a, x] = CLOUD_FIT[i - 1], [b, y] = CLOUD_FIT[i]
  return x + (y - x) * Math.min(1, Math.max(0, (cover - a) / (b - a)))
}
// rock: the rock field's uniforms (rocks.js), which the stirred water breaks on
export function createFields(renderer, rock) {
  const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }
  const W = {
    terrain: fieldWindow(128, 512), // 25 cm: the ground rolls over metres
    paint: fieldWindow(96, 1536), // 6.25 cm: one tone per blade root
    cover: fieldWindow(72, 1280), // 5.6 cm: the Dunes' sand's relief, and the tussocks in it
    dyn: fieldWindow(80, 1024), // 7.8 cm: gusts, the leaf shade's outline and its sunflecks
    edit: fieldWindow(72, 1536), // 4.7 cm: mowing (hand paint at half that)
    push: fieldWindow(48, 768), // 6.25 cm: the cursor's push (only acts where the view is sharp)
    wave: fieldWindow(48, 768), // 6.25 cm: the Marsh's water as the cursor stirs it
  }
  const terrainRT = new THREE.WebGLRenderTarget(512, 512, half)
  const paintRT = new THREE.WebGLRenderTarget(1536, 1536, half)
  const dynRT = new THREE.WebGLRenderTarget(1024, 1024, half)
  // (nothing is kept on the card for it until the Dunes are first opened)
  const coverRT = new THREE.WebGLRenderTarget(1280, 1280, { ...half, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true })
  // (nor for this until the Beach is) how the sea lies to its shore, 12.5 cm, round the origin
  const shoreRT = new THREE.WebGLRenderTarget(640, 640, half), shoreRect = new THREE.Vector4(-40, -40, 80, 80)
  const wetRT = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, half)) // (how wet its waves have left the sand: seaWetFrag; its own size once the map opens)
  const frothRT = new THREE.WebGL3DRenderTarget(96, 96, 96, { depthBuffer: false }) // (its waves' white water: frothFrag)
  frothRT.texture.wrapS = frothRT.texture.wrapT = frothRT.texture.wrapR = THREE.RepeatWrapping
  let frothed = false
  // edits ping-pong so their window can shift without losing what was done
  const mowOpts = { ...half, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
  const mowRT = [new THREE.WebGLRenderTarget(1536, 1536, mowOpts), new THREE.WebGLRenderTarget(1536, 1536, mowOpts)]
  const handRT = [new THREE.WebGLRenderTarget(768, 768, half), new THREE.WebGLRenderTarget(768, 768, half)]
  // what grows where, over the edit window at 9.4 cm: r old species + 1 (0 = the field's species),
  // g incoming species + 1 (0 = none), b when it was sown. Float, for the time.
  const spRT = [new THREE.WebGLRenderTarget(768, 768, mowOpts), new THREE.WebGLRenderTarget(768, 768, mowOpts)]
  // the push spring steps every frame, reading last frame's state
  const pushRT = [new THREE.WebGLRenderTarget(768, 768, half), new THREE.WebGLRenderTarget(768, 768, half)]
  // the stirred water steps too (only on the Marsh): r height, g last step's
  const waveRT = [new THREE.WebGLRenderTarget(768, 768, half), new THREE.WebGLRenderTarget(768, 768, half)]
  const cur = { mow: 0, hand: 0, push: 0, sp: 0, wave: 0 }

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(quad)
  const mat = (frag, uniforms, vert = bakeVert, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra })

  // the Exotic Beach's columns from above, 3 cm, round the origin (their own size once the map opens)
  const topsRT = new THREE.WebGLRenderTarget(4, 4, { ...half, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }), topsRect = new THREE.Vector4(-COL.TOPS / 2, -COL.TOPS / 2, COL.TOPS, COL.TOPS)

  const uLand = { value: new THREE.Vector2() }, uBare = { value: new THREE.Vector2(-100, -99) }, uPlan = { value: exotic.tex } // (uPlan: the Exotic Dunes')
  // what its swell leaves on the stone and on the sea (swashFrag), 5.5 cm, round the origin
  const swashRT = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, half)), swashRect = new THREE.Vector4(-28, -28, 56, 56), SWASHN = 1024
  // (its plan, its tops, the swell and its way round them, and what that leaves)
  const COLU = { uShoreP: { value: null }, uColT: { value: topsRT.texture }, uColTR: { value: topsRect }, uSwT: { value: null }, ...SWELLU, uSwash: { value: swashRT[0].texture }, uSwashR: { value: swashRect } }
  const swashMat = mat(swashFrag, { ...COLU, uPrev: { value: null }, uRect: { value: swashRect }, uStep: { value: new THREE.Vector4() }, uStirAt: { value: new THREE.Vector4() }, uStirK: { value: new THREE.Vector4() } })
  // one shader for each kind of land (LAND), compiled when a map of that kind is first opened
  const uMagL = { value: new THREE.Vector4() } // (the Volcano's magma: how high it stands)
  const terrainU = { uRect: { value: W.terrain.rect }, uTexel: { value: W.terrain.texel }, uLand, uPlan, uMagL }
  const terrainMats = [0, 1, 2, 3, 4, 5, 6, 7].map((LAND) => mat(terrainBakeFrag, terrainU, bakeVert, { defines: { LAND } }))
  const columnMats = [mat(columnFrag, { uRect: { value: W.terrain.rect } }, columnVert, { side: THREE.DoubleSide }), mat(columnFrag, { uRect: { value: topsRect } }, columnVert, { side: THREE.DoubleSide, defines: { TOPS: 1 } })]
  terrainMats[8] = columnMats[0]
  terrainMats[9] = mat(terrainBakeFrag, terrainU, bakeVert, { defines: { LAND: 9, HEADS: 1 } })
  terrainMats[10] = terrainMats[11] = terrainMats[12] = terrainMats[13] = mat(terrainBakeFrag, terrainU, bakeVert, { defines: { LAND: 9 } })
  const paintU = {
    uLand, uBare, uPlan, ...COLU,
    uRect: { value: W.paint.rect },
    uEditRect: { value: W.edit.rect },
    uPaintA: { value: new THREE.Vector4() },
    uPaintB: { value: new THREE.Vector4() },
    uPaintC: { value: new THREE.Vector4() },
    uStreak: { value: new THREE.Vector4() },
    uComb: { value: new THREE.Vector4() },
    uHand: { value: handRT[0].texture },
  }
  const paintMats = [0, 1, 4, 5, 6, 7, 8].map((LAND) => mat(paintBakeFrag, paintU, bakeVert, { defines: { LAND } })) // (the others: the Dunes', the Volcano's, the exotic maps' and the Beach's, with where their grass grows)
  const cragPaint = [0, 1, 2].map((GROWS) => mat(paintBakeFrag, paintU, bakeVert, { defines: { LAND: 9, GROWS } })) // (the rocky maps': 0 the lie of the snow, 1 how well the sward grows, 2 where tussocks do)
  const paintMat = (kind) => (kind >= 9 ? cragPaint[kind === 12 ? 0 : kind === 11 ? 2 : 1] : paintMats[Math.max(0, [0, 1, 4, 5, 6, 7, 8].indexOf(kind))])
  const coverU = {
    uLand, uPlan, ...COLU,
    uRect: { value: W.cover.rect },
    uPaint: { value: paintRT.texture },
    uPaintRect: { value: W.paint.rect },
    uWindDir: { value: new THREE.Vector2(1, 0) },
  }
  const coverMats = Object.fromEntries([1, 4, 5, 6, 7, 8].map((LAND) => [LAND, mat(coverBakeFrag, coverU, bakeVert, { defines: { LAND } })]))
  coverMats[11] = mat(coverBakeFrag, coverU, bakeVert, { defines: { LAND: 9 } })
  const shoreMat = mat(shoreBakeFrag, { uRect: { value: shoreRect }, uLand }, bakeVert, { defines: { LAND: 7 } })
  const woods = forest()
  const dynU = {
    uRect: { value: W.dyn.rect },
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uGust: { value: new THREE.Vector4() },
    uCloud: { value: new THREE.Vector4() },
    uCloud2: { value: new THREE.Vector4() },
    uCloudDensity: { value: 1 },
    uCloudT: { value: 0 },
    uCloudTuft: { value: 0 },
    uCan: { value: new THREE.Vector4() },
    uCan2: { value: new THREE.Vector4() },
    uCanSun: { value: new THREE.Vector4(1, 0, 1, 1) },
    uCanShift: { value: new THREE.Vector4() },
    uDirect: { value: 1 },
    uCanGain: { value: 1 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uWoods: { value: new THREE.Vector4() },
    uTreeA: { value: woods.A },
    uTreeB: { value: woods.B },
    uDesert: { value: new THREE.Vector4() },
    uTerrain: { value: terrainRT.texture },
    uTerrRect: { value: W.terrain.rect },
    // (the Dunes' tussocks and their shadows)
    uCover: { value: coverRT.texture },
    uCoverRect: { value: W.cover.rect },
    uStand: { value: new THREE.Vector4() },
    uCut: { value: new THREE.Vector2() },
    uSown: { value: new THREE.Vector3() },
    uMow: { value: null },
    uSpField: { value: null },
    uSpTab: { value: null },
    uEditRect: { value: W.edit.rect },
    uTops: COLU.uColT, uTopsR: COLU.uColTR,
  }
  const dynMats = [mat(dynBakeFrag, dynU), mat(dynBakeFrag, dynU, bakeVert, { defines: { TUFTS: 1 } }), mat(dynBakeFrag, dynU, bakeVert, { defines: { TUFTS: 1, BERGS: 1 } })] // (1: the Dunes'; 2: the Exotic Ice's, whose blocks throw shadows)
  const stamp = new THREE.Vector4()
  // rgb replaced (latest stroke's lean), alpha MAX (the latest regrow time wins)
  const mowStamp = mat(mowStampFrag, { uStamp: { value: stamp }, uVal: { value: new THREE.Vector4() } }, stampVert, {
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
    blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  })
  const burnStamp = mat(mowStampFrag, { uStamp: { value: stamp }, uVal: { value: new THREE.Vector4() } }, stampVert, { // (only when it is grown again)
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  })
  const rakeStamp = mat(rakeStampFrag, { uStamp: { value: stamp }, uVal: { value: new THREE.Vector4() }, uLean: { value: new THREE.Vector3() }, uPack: { value: new THREE.Vector4() } }, stampVert, {
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  })
  const slumpMat = mat(slumpFrag, { uSrc: { value: null }, uNear: { value: new THREE.Vector4() }, uSlump: { value: new THREE.Vector4() } })
  const washMat = mat(washFrag, { uSrc: { value: null }, uTerrain: { value: terrainRT.texture }, uRect: { value: W.edit.rect }, uTerrRect: { value: W.terrain.rect }, uWash: { value: new THREE.Vector4() }, uDeep: { value: 0 },
    uShore: { value: shoreRT.texture }, uShoreRect: { value: shoreRect }, uSurf: { value: null }, uSurf2: { value: null } }, bakeVert, { defines: { LAND: 7 } })
  const wetMat = mat(seaWetFrag, { uSrc: { value: null }, uTerrain: { value: terrainRT.texture }, uTerrRect: { value: W.terrain.rect }, uDugOut: { value: null }, uDugRect: { value: W.edit.rect }, uWet: { value: new THREE.Vector4() }, uFill: { value: new THREE.Vector2() },
    uShore: { value: shoreRT.texture }, uShoreRect: { value: shoreRect }, uSurf: { value: null }, uSurf2: { value: null } }, bakeVert, { defines: { LAND: 7 } })
  const frothMat = mat(frothFrag, { uZ: { value: 0 }, uCount: { value: 27 } })
  const handStamp = mat(handStampFrag, { uStamp: { value: stamp }, uAmount: { value: 0 } }, stampVert, {
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  })
  const fill = mat(fillFrag, { uVal: { value: new THREE.Vector4() } })
  const pushMat = mat(pushSimFrag, {
    uPrev: { value: null },
    uRect: { value: W.push.rect },
    uPrevRect: { value: W.push.prev },
    uSeg: { value: new THREE.Vector4() },
    uPushC: { value: new THREE.Vector4() },
    uVelDir: { value: new THREE.Vector2() },
    uSpring: { value: new THREE.Vector4() },
  })
  const waveU = {
    uPrev: { value: null },
    uRect: { value: W.wave.rect },
    uPrevRect: { value: W.wave.prev },
    uSeg: { value: new THREE.Vector4() },
    uWaveC: { value: new THREE.Vector4() },
    uWaveK: { value: new THREE.Vector4() },
    uFlow: { value: new THREE.Vector4() },
    uTerrain: { value: terrainRT.texture },
    uTerrRect: { value: W.terrain.rect },
    uRock: rock.uRock, uRockRect: rock.uRockRect,
    uMow: { value: null }, uEditRect: { value: W.edit.rect }, uDug: { value: new THREE.Vector4() }, // (sand dug out by a pool, that its water stands in)
    uDyeSeg: { value: new THREE.Vector4() }, // (where a stroke lets salt into the Exotic Stream)
  }
  const waveMats = [mat(waveSimFrag, waveU), mat(waveSimFrag, waveU, bakeVert, { defines: { SALT: 1 } }), mat(waveSimFrag, waveU, bakeVert, { defines: { FALLS: 1 } })] // (2: the Rocky Falls'; 1: the Exotic Stream's, on its own course)
  const sowMat = mat(sowFrag, { uSrc: { value: null }, uStamp: { value: new THREE.Vector4() }, uVal: { value: new THREE.Vector4() } })
  const shift = mat(/* glsl */ `
    uniform sampler2D uSrc;
    uniform vec2 uOff;
    in vec2 vUv;
    out vec4 o;
    void main() {
      vec2 s = vUv + uOff;
      o = any(lessThan(s, vec2(0.0))) || any(greaterThan(s, vec2(1.0))) ? vec4(0.0) : texture(uSrc, s);
    }`, { uSrc: { value: null }, uOff: { value: new THREE.Vector2() } })

  function bake(material, rt, scissor, slice) {
    quad.material = material
    const prev = renderer.getRenderTarget()
    if (scissor) { rt.scissor.copy(scissor); rt.scissorTest = true }
    const auto = renderer.autoClear
    renderer.autoClear = false // full-screen bakes overwrite everything; brush stamps must keep it
    renderer.setRenderTarget(rt, slice)
    renderer.render(scene, cam)
    renderer.autoClear = auto
    rt.scissorTest = false
    renderer.setRenderTarget(prev)
  }

  // start compiling what a kind of land is baked with, and the passes drawn only at an edit or a long move (so the
  // first of those doesn't hold up a frame), without waiting for any of it (compileAhead in main.js)
  function compileAhead(kind, bergs = false) {
    const prev = renderer.getRenderTarget()
    const all = [[dynMats[bergs ? 2 : loose(kind) ? 1 : 0], dynRT], [terrainMats[kind], terrainRT], [paintMat(kind), paintRT]]
    if (loose(kind)) all.push([coverMats[kind], coverRT])
    if (kind === 7) all.push([shoreMat, shoreRT], [washMat, mowRT[0]], [wetMat, wetRT[0]], [frothMat, frothRT])
    if (kind === 8) all.push([columnMats[1], topsRT], [swashMat, swashRT[0]], [frothMat, frothRT])
    for (const m of [mowStamp, rakeStamp, slumpMat, sowMat, handStamp, shift]) all.push([m, mowRT[0]]) // (any field's target will do)
    for (const [m, rt] of all) {
      quad.material = m
      renderer.setRenderTarget(rt)
      renderer.compile(scene, cam)
    }
    renderer.setRenderTarget(prev)
    return all.map(([m]) => m)
  }

  // ---- bakes ----
  const bakeTerrain = () => (land.kind === 8 ? bakeColumns(0, terrainRT) : bake(terrainMats[land.kind], terrainRT))
  // (where there are no columns: far under water)
  function bakeColumns(i, rt) {
    const flat = quad.geometry
    fill.uniforms.uVal.value.set(COL.LOW - 2.5, 0, i ? 0 : 1, i)
    bake(fill, rt)
    quad.geometry = basalt.open().geometry
    bake(columnMats[i], rt)
    quad.geometry = flat
  }
  // the ground cover of a map under sand or ash: as it opens, and as its window follows the focus (after the paint, which says
  // where grass grows)
  let coverDir = NaN
  function bakeCover() {
    if (!loose(land.kind)) return
    coverDir = lastP ? lastP.wind.dirDeg : 25
    coverU.uWindDir.value.set(Math.cos((coverDir * Math.PI) / 180), Math.sin((coverDir * Math.PI) / 180))
    bake(coverMats[land.kind], coverRT)
  }
  // (once, a slice at a time)
  function bakeFroth() {
    if (frothed) return
    frothed = true
    for (let i = 0; i < 96; i++) { frothMat.uniforms.uZ.value = (i + 0.5) / 96; bake(frothMat, frothRT, null, i) }
  }
  let topsOf = null // (whose tops are drawn: the Exotic Beach's or the Exotic Ice's)
  // move to another map's stretch of country: its own hills (kind 0) or dunes (1) and painted masses
  function setLand(x, z, P, kind = 0) {
    land.x = x; land.z = z; land.kind = kind; land.bare = [-100, -99]
    land.lava = uMagL.value.x = uMagL.value.y = 0
    uLand.value.set(x, z)
    uBare.value.set(-100, -99)
    // (the Dunes' twice as fine, 12.5 cm: a brink that crosses the texels at a slant would bead, and its shadow scallop; and
    // the Volcano's, whose banks rise within a stride)
    // (and the Exotic Beach's finer still, each texel as it is, not smoothed into the next: the grass at a column's rim stands on it, and none in the air
    // between it and the next one down)
    const n = kind === 8 ? 2048 : loose(kind) || kind >= 9 ? 1024 : 512
    uPlan.value = kind >= 9 ? crags.tex : exotic.tex
    if (terrainRT.width !== n) {
      terrainRT.texture.minFilter = terrainRT.texture.magFilter = kind === 8 ? THREE.NearestFilter : THREE.LinearFilter
      terrainRT.setSize(n, n)
    }
    if (kind === 8) {
      const b = basalt.open()
      COLU.uShoreP.value = b.planTex
      COLU.uSwT.value = b.wayTex
      if (topsRT.width < COL.TOPN || topsOf !== b) { topsOf = b; topsRT.setSize(COL.TOPN, COL.TOPN); bakeColumns(1, topsRT) }
      for (const r of swashRT) { r.setSize(SWASHN, SWASHN); clearRT(r) }
      bakeFroth()
    } else if (topsRT.width > 4) for (const r of [topsRT, ...swashRT]) r.setSize(4, 4)
    bakeTerrain()
    if (kind === 7) { bake(shoreMat, shoreRT); for (const r of wetRT) r.setSize(1536, 1536); bakeFroth() }
    bakePaint(P)
    bakeCover()
  }
  // the Volcano: its magma has risen L m, and had risen as far as mark where the ash it took is still gone
  function raise(L, mark) {
    uMagL.value.y = mark
    if (L === land.lava) return
    land.lava = uMagL.value.x = L
    bakeTerrain()
  }
  // the Dunes: no grass on ground lower than lo, thinning out to it from hi (m)
  function setBare(lo, hi) {
    land.bare = [lo, hi]
    uBare.value.set(lo, hi)
    if (lastP) bakePaint(lastP)
    bakeCover()
  }
  let lastP = null
  // worldBox [x0, z0, x1, z1]: rebake only the texels a brush stroke touched
  function bakePaint(P, worldBox) {
    lastP = P
    const p = P.paint, b = P.blades
    const u = paintU
    u.uPaintA.value.set(p.largeScale, p.largeLo, p.largeHi, p.medScale)
    u.uPaintB.value.set(p.medAmt, p.darkScale, p.darkThresh, p.darkAmt)
    u.uPaintC.value.set(p.yellowScale, p.yellowThresh, p.yellowAmt, p.edge)
    u.uStreak.value.set(p.streakScale, p.streakAmt, p.streakStretch, 0)
    u.uComb.value.set((b.combDeg * Math.PI) / 180, b.combTurn, b.combScale, 0)
    u.uHand.value = handRT[cur.hand].texture
    let sc = null
    if (worldBox) {
      const r = W.paint.rect, n = paintRT.width
      const x0 = Math.max(0, Math.floor(((worldBox[0] - r.x) / r.z) * n) - 2)
      const y0 = Math.max(0, Math.floor(((worldBox[1] - r.y) / r.w) * n) - 2)
      const x1 = Math.min(n, Math.ceil(((worldBox[2] - r.x) / r.z) * n) + 2)
      const y1 = Math.min(n, Math.ceil(((worldBox[3] - r.y) / r.w) * n) + 2)
      if (x1 <= x0 || y1 <= y0) return
      sc = new THREE.Vector4(x0, y0, x1 - x0, y1 - y0)
    }
    bake(paintMat(land.kind), paintRT, sc)
  }
  // a tone and comb to fall back on past the paint window's edge (far out in the blur)
  function paintMean(P, out) {
    const p = P.paint, a = (P.blades.combDeg * Math.PI) / 180
    return out.set((p.largeLo + p.largeHi) / 2 + p.yellowAmt * 0.2, Math.cos(a), Math.sin(a), 0)
  }
  // cloudTime: the clouds' clock (defaults to the wind's)
  // woods: what stands out of view ({ sun, trees, mountains, dunes, mesa, range, clouds }: the sun's
  // direction; how dark the shadows fall (0 = none) of the snow's forest and mountains, and of the
  // Dunes' own dunes on each other, the mesa and the tall dunes beyond; clouds false: a clear sky)
  // sun: the light's direction (leaf shade); canopy: leaf shade overhead (the Meadow) or clouds
  // stand: the Dunes' tussocks, which throw shadows on the sand ({ at: the threshold they show at, h: how tall they
  // stand (m), cut, sown: the mower's clock and the sowing's (uCut, uSown in dynBakeFrag), species: the species'
  // table }), or null
  function bakeDyn(P, time, windDir, cloudTime = time, woods = null, sun = null, canopy = true, direct = 1, stand = null) {
    const u = dynU
    if (stand) {
      u.uStand.value.set(stand.at, stand.h, W.dyn.cx, W.dyn.cz)
      u.uCut.value.fromArray(stand.cut)
      u.uSown.value.fromArray(stand.sown)
      u.uSpTab.value = stand.species
      u.uMow.value = mowRT[cur.mow].texture
      u.uSpField.value = spRT[cur.sp].texture
    }
    u.uDirect.value = direct // how strong the sun's or the moon's own light is: at 0 (the blue hours) nothing casts a shadow
    u.uWoods.value.set(woods ? woods.trees : 0, woods ? woods.mountains : 0, 0, 0)
    u.uDesert.value.set(woods?.dunes ?? 0, woods?.mesa ?? 0, woods?.range ?? 0, woods?.wall ?? 0)
    if (woods) u.uSunDir.value.copy(woods.sun)
    else if (stand?.bergs) u.uSunDir.value.copy(sun)
    u.uTime.value = time
    u.uCloudT.value = cloudTime
    u.uWindDir.value.copy(windDir)
    u.uGust.value.set(P.wind.gustScale, P.wind.gustSpeed, 0, 0)
    const c = P.clouds
    // (the noise climbs by about 0.85 over a cloud's size. A shadow's edge is as wide as the sun's disc seen from the
    // cloud, and wider the lower the sun: w = height x disc / sin² of its elevation, eased here and held to 1.6 x noon's)
    const low = Math.min(1.6, Math.max(1, 0.643 / Math.max(sun ? sun.y : 0.643, 0.05)))
    u.uCloud.value.set(1 / Math.max(c.size, 0.5), c.stretch, c.speed, Math.max(c.size, 0.5) / (0.85 * Math.max(c.soft, 0.05) * low))
    u.uCloud2.value.set(P.light.cloudShadow > 0 && c.cover > 0 && woods?.clouds !== false ? 1 : 0, c.ragged, c.change * 0.01, cloudFrom(c.cover))
    u.uCloudDensity.value = c.density
    u.uCloudTuft.value = c.tufts
    // leaf shade: the canopy's noise threshold for the wanted cover (fbm plus the leafy outline is ~normal around 0.5, sd ~0.16; measured with shadowCover)
    const k = P.canopy, leaves = canopy && c.mode !== 'clouds'
    const cover = Math.min(0.98, Math.max(0.02, k.cover))
    u.uCan.value.set(1 / Math.max(k.size, 0.5), 0.5 + 0.16 * invNorm(1 - cover), k.soft, k.leaf)
    u.uCan2.value.set(k.flecks, k.fleck, k.flutter, leaves ? 1 : 0)
    if (leaves) {
      u.uCloud2.value.x = P.light.cloudShadow > 0 && k.density > 0 ? 1 : 0
      const sx = sun ? sun.x : 0.6, sy = sun ? Math.max(sun.y, 0.06) : 0.64, sz = sun ? sun.z : -0.4
      const h = Math.hypot(sx, sz) || 1
      // a low sun stretches the sunflecks away from it, by 1 / sin(elevation) (capped, so dawn stays legible)
      u.uCanSun.value.set(sx / h, sz / h, Math.min(3, 1 / Math.max(sy, 1e-3)), k.density)
      // how far off the shade falls for each metre the canopy is up: 1 / tan(elevation), easing toward 3
      // (a sun at 18 degrees), where the real canopy's would run off across the map at dawn and dusk
      const cot = h / sy, reach = cot / Math.sqrt(1 + (cot / 3) ** 2)
      const dx = (sx / h) * reach, dz = (sz / h) * reach, d = (k.deep ?? 3.4) / 2
      u.uCanShift.value.set(dx * k.height, dz * k.height, dx * d, dz * d)
      // (what the crowns' depth smears the masses into has less contrast: brought back, so the share in shade holds)
      const sm = (reach * d) / Math.max(k.size, 0.5)
      u.uCanGain.value = 1 + CAN_GAIN * sm * sm
    }
    bake(dynMats[stand?.bergs ? 2 : stand ? 1 : 0], dynRT)
  }

  // One step of the push spring around (x, z). c = { ax, az, bx, bz (this frame's cursor segment),
  // radius, strength, sweep, vx, vz (travel direction) }; P.push gives the springs.
  function stepPush(x, z, dt, c, Pp) {
    const w = W.push, t = w.texel
    w.prev.copy(w.rect)
    w.cx = Math.round(x / t) * t
    w.cz = Math.round(z / t) * t
    w.rect.set(w.cx - w.size / 2, w.cz - w.size / 2, w.size, w.size)
    const u = pushMat.uniforms
    u.uPrev.value = pushRT[cur.push].texture
    u.uSeg.value.set(c.ax, c.az, c.bx, c.bz)
    u.uPushC.value.set(c.radius, c.strength, c.sweep, Math.min(dt, 1 / 30))
    u.uVelDir.value.set(c.vx, c.vz)
    u.uSpring.value.set(Pp.spring, Pp.damping, Pp.grab, 0)
    cur.push = 1 - cur.push
    bake(pushMat, pushRT[cur.push])
  }

  // The stirred water around (x, z): steps of at most 1/60 s over this frame. c = { ax, az, bx, bz (the
  // cursor's path this frame), radius, push (m/s), dye (the Exotic Stream: { ax, az, bx, bz, k }, salt let into it) }; k = { speed, damping, level, pull, dug }
  function stepWave(x, z, dt, c, k) {
    const w = W.wave, t = w.texel, u = waveU, waveMat = waveMats[land.kind === 6 ? 1 : land.kind === 9 ? 2 : 0]
    const n = Math.min(3, Math.max(1, Math.ceil(dt * 60))), h = Math.min(dt, 1 / 20) / n
    u.uWaveK.value.set(k.speed, k.damping, k.level, k.pull)
    u.uFlow.value.x = k.flow ?? 0
    u.uMow.value = mowRT[cur.mow].texture
    if (k.dug) u.uDug.value.copy(k.dug)
    for (let i = 0; i < n; i++) {
      w.prev.copy(w.rect)
      if (i === 0) {
        w.cx = Math.round(x / t) * t
        w.cz = Math.round(z / t) * t
        w.rect.set(w.cx - w.size / 2, w.cz - w.size / 2, w.size, w.size)
      }
      // the path is shared out over the steps
      const f0 = i / n, f1 = (i + 1) / n
      u.uSeg.value.set(c.ax + (c.bx - c.ax) * f0, c.az + (c.bz - c.az) * f0, c.ax + (c.bx - c.ax) * f1, c.az + (c.bz - c.az) * f1)
      u.uWaveC.value.set(c.radius, c.push, c.dye ? c.dye.k / Math.max(dt, 1e-3) : 0, h)
      if (c.dye) u.uDyeSeg.value.set(c.dye.ax, c.dye.az, c.dye.bx, c.dye.bz)
      u.uPrev.value = waveRT[cur.wave].texture
      cur.wave = 1 - cur.wave
      bake(waveMat, waveRT[cur.wave])
    }
  }
  const clearWave = () => waveRT.forEach(clearRT)

  // ---- follow the focus: returns what moved ----
  function shiftEdit(rts, key) {
    const r = W.edit.rect, p = W.edit.prev
    shift.uniforms.uSrc.value = rts[cur[key]].texture
    shift.uniforms.uOff.value.set((r.x - p.x) / r.z, (r.y - p.y) / r.w)
    cur[key] = 1 - cur[key]
    bake(shift, rts[cur[key]])
  }
  function follow(x, z) {
    const moved = { terrain: false, paint: false, edit: false }
    if (W.terrain.follow(x, z, 16, 20)) { bakeTerrain(); moved.terrain = true }
    if (W.edit.follow(x, z, 6, 8)) { shiftEdit(mowRT, 'mow'); shiftEdit(handRT, 'hand'); shiftEdit(spRT, 'sp'); moved.edit = true }
    if (W.paint.follow(x, z, 8, 14) || moved.edit) { if (lastP) bakePaint(lastP); moved.paint = true }
    if (loose(land.kind) && (W.cover.follow(x, z, 7, 9) || (lastP && lastP.wind.dirDeg !== coverDir))) bakeCover()
    const t = W.dyn.texel // the dyn window snaps to its own texels every frame
    W.dyn.cx = Math.round(x / t) * t
    W.dyn.cz = Math.round(z / t) * t
    W.dyn.rect.set(W.dyn.cx - W.dyn.size / 2, W.dyn.cz - W.dyn.size / 2, W.dyn.size, W.dyn.size)
    return moved
  }

  // ---- edits ----
  function stampAt(material, rt, x, z, radius) {
    const r = W.edit.rect
    stamp.set((x - r.x) / r.z, (z - r.y) / r.w, radius / r.z, radius / r.w)
    bake(material, rt)
  }
  // a mower pass: the grass here is fully regrown at now + regrow; the lean follows the stroke; b keeps
  // when it was cut (cleared: when the snow it threw up started to settle back, for a weaker stroke
  // a little before now)
  function mowAt(x, z, radius, now, dx, dz, regrow, cleared = now) {
    mowStamp.uniforms.uVal.value.set(dx * 0.55, dz * 0.55, cleared, now + regrow)
    stampAt(mowStamp, mowRT[cur.mow], x, z, radius)
  }
  // a fire: the grass here is gone down to where it takes regrow s to come back; what a stroke has left there stays
  function burnAt(x, z, radius, now, regrow) {
    burnStamp.uniforms.uVal.value.set(0, 0, 0, now + regrow)
    stampAt(burnStamp, mowRT[cur.mow], x, z, radius)
  }
  // and the Dunes' rake: a bowl of sand scooped out, radius to its rim (fills: how long the wind takes to fill it in, s)
  // (the grass is cut only as far out as the brush, `cut`)
  // (gx, gz: how the land rises there, which the bowl is fitted to)
  function rakeAt(x, z, radius, cut, now, regrow, cleared, fills, gx, gz, snow) {
    // (snow holds together: it doesn't run down a slope into the hole)
    const g = Math.hypot(gx, gz), k = snow ? 0 : Math.min(g / 0.6, 1), reach = 1 + 0.8 * k
    rakeStamp.uniforms.uLean.value.set(g ? (gx / g) * k : 0, g ? (gz / g) * k : 0, reach)
    rakeStamp.uniforms.uPack.value.set(x, z, radius, snow ? 1 : 0)
    rakeStamp.uniforms.uVal.value.set(cut / radius, fills, cleared, now + regrow)
    stampAt(rakeStamp, mowRT[cur.mow], x, z, radius * reach)
  }
  // the ridges left between strokes slump (slumpFrag), within the box b (world: x0, z0, x1, z1); k: how far this step;
  // broad: how broad a ridge falls (1: sand's)
  function slump(b, k, fills, clock, broad = 1) {
    const r = W.edit.rect
    slumpMat.uniforms.uSrc.value = mowRT[cur.mow].texture
    slumpMat.uniforms.uNear.value.set((b[0] - r.x) / r.z, (b[1] - r.y) / r.w, (b[2] - r.x) / r.z, (b[3] - r.y) / r.w)
    slumpMat.uniforms.uSlump.value.set(k, fills, clock, broad)
    cur.mow = 1 - cur.mow
    bake(slumpMat, mowRT[cur.mow])
  }
  // and the Beach's waves take away what was raked where they run (washFrag). k: how much this step; level: the sea's; deep: a groove (m); surf: its uSurf, uSurf2
  function wash(k, fills, clock, level, deep, surf, surf2) {
    const u = washMat.uniforms
    u.uSrc.value = mowRT[cur.mow].texture
    u.uSurf.value = surf
    u.uSurf2.value = surf2
    u.uWash.value.set(k, fills, clock, level)
    u.uDeep.value = deep
    cur.mow = 1 - cur.mow
    bake(washMat, mowRT[cur.mow])
  }
  // and wet it (seaWetFrag). dries: how much of that goes in this step; slowly: and of where they have smoothed it; settle: as if they had long run so. Gives the texture it is in now
  let wetAt = 0
  function soak(dries, slowly, fills, clock, level, deep, surf, surf2, settle) {
    const u = wetMat.uniforms
    u.uSrc.value = wetRT[wetAt].texture
    u.uDugOut.value = mowRT[cur.mow].texture
    u.uSurf.value = surf
    u.uSurf2.value = surf2
    u.uWet.value.set(dries, level, deep, settle ? -1 : slowly)
    u.uFill.value.set(fills, clock)
    wetAt = 1 - wetAt
    bake(wetMat, wetRT[wetAt])
    return wetRT[wetAt].texture
  }
  // The Exotic Beach's sea has run on by dt s: what it leaves on the stone and on itself (swashFrag). dries: how long the stone stays wet (s); c: the
  // cursor's way through it, { ax, az, bx, bz, r (how wide, m), k (how hard it churns it) }, or none
  let swashAt = 0
  function stepSwash(dt, dries, c) {
    const u = swashMat.uniforms
    u.uPrev.value = swashRT[swashAt].texture
    u.uStep.value.set(dt, dries, 0, 0)
    if (c) { u.uStirAt.value.set(c.ax, c.az, c.bx, c.bz); u.uStirK.value.set(c.r, c.k, 0, 0) } else u.uStirK.value.y = 0
    u.uSwash.value = null // (it is drawn into: never read as it is)
    swashAt = 1 - swashAt
    bake(swashMat, swashRT[swashAt])
    u.uSwash.value = swashRT[swashAt].texture
  }
  // sow `id` around (x, z): texels near the centre all, thinning out over the rim (soft edge). v: field
  // species, and when a sowing counts as come in (`settle`), which decide what already stands there
  // settle: seconds after which a sowing counts as come in (sowing again over it then cuts the new plants)
  function sowAt(x, z, radius, id, now, fieldId, settle) {
    const r = W.edit.rect
    sowMat.uniforms.uSrc.value = spRT[cur.sp].texture
    sowMat.uniforms.uStamp.value.set((x - r.x) / r.z, (z - r.y) / r.w, radius / r.z, radius / r.w)
    sowMat.uniforms.uVal.value.set(id + 1, now, fieldId + 1, settle)
    cur.sp = 1 - cur.sp
    bake(sowMat, spRT[cur.sp])
  }
  function paintAt(x, z, radius, amount) {
    handStamp.uniforms.uAmount.value = amount
    stampAt(handStamp, handRT[cur.hand], x, z, radius)
  }
  function clearRT(rt) {
    fill.uniforms.uVal.value.set(0, 0, 0, 0)
    bake(fill, rt)
  }
  const clearHand = () => handRT.forEach(clearRT)
  const clearMow = () => mowRT.forEach(clearRT)
  const clearSpecies = () => spRT.forEach(clearRT)

  bakeTerrain()
  clearHand()
  clearMow()
  clearSpecies()
  pushRT.forEach(clearRT)
  waveRT.forEach(clearRT)

  // the dyn bake runs every frame at a fixed cost (about 4 ms at 1024² on an Iris Xe, 1 ms at 512²):
  // P.view.shadowRes trades the leaf shade's crispness for it
  function setDynRes(res) {
    if (dynRT.width === res) return
    dynRT.setSize(res, res)
    W.dyn.texel = W.dyn.size / res
  }

  return {
    W, dynRT, paintRT, terrainRT, COLU, setDynRes,
    terrainTex: terrainRT.texture, paintTex: paintRT.texture, coverTex: coverRT.texture, dynTex: dynRT.texture, shoreTex: shoreRT.texture, shoreRect, frothTex: frothRT.texture,
    mowTex: () => mowRT[cur.mow].texture,
    pushTex: () => pushRT[cur.push].texture,
    pushRT: () => pushRT[cur.push],
    stepPush,
    waveTex: () => waveRT[cur.wave].texture,
    waveRT: () => waveRT[cur.wave],
    stepWave, clearWave,
    mowRT: () => mowRT[cur.mow],
    spTex: () => spRT[cur.sp].texture,
    spRT: () => spRT[cur.sp],
    swashRT: () => swashRT[swashAt],
    sowAt, clearSpecies,
    uMagL, raise, compileAhead, bakePaint, paintMean, bakeDyn, setLand, setBare, stepSwash, follow, mowAt, burnAt, rakeAt, slump, wash, soak, paintAt, clearHand, clearMow,
  }
}
