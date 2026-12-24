import { tfbm, tnoise } from './fields.js'
import { BEACH } from './shaders.js'

// The Beach on the CPU: its land, its tide and its waves, twins of the GLSL (beachAt .. beachVeg, surfPhase .. washRise in shaders.js: keep
// the two in step).
const B = BEACH
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }

// how far out to sea from its edge at half tide world (x, z) lies (m), and how far in from the lagoon's
export function beachAt(x, z) {
  const px = x + B.LAND[0], pz = z + B.LAND[1], th = [0, 1, 2].map((i) => B.K[i] * x + B.P[i])
  const c0 = B.A[0] * Math.sin(th[0]) + B.A[1] * Math.sin(th[1]) + B.A[2] * Math.sin(th[2]) + B.MID
  const off = sstep(3, 15, Math.abs(c0 - z)), q = 1 - 0.8 * off, a = [B.A[0] * (1 - 0.6 * off), B.A[1] * (1 - off), B.A[2] * (1 - off)]
  let c = B.MID, dc = 0
  for (let i = 0; i < 3; i++) { c += a[i] * Math.sin(th[i]); dc += a[i] * B.K[i] * Math.cos(th[i]) }
  const d = (c - z) / Math.sqrt(1 + dc * dc)
  const S = B.S + q * (B.SA[0] * Math.sin(B.SK[0] * x + B.SP[0]) + B.SA[1] * Math.sin(B.SK[1] * x + B.SP[1]))
  const G = B.G + q * (B.GA[0] * Math.sin(B.GK[0] * x + B.GP[0]) + B.GA[1] * Math.sin(B.GK[1] * x + B.GP[1]))
  let e = d - S + 0.9 * (tnoise(px * 0.23 + 7, pz * 0.23 + 3) - 0.5)
  const s = Math.sin((Math.PI * (x + 1.1 * tnoise(px * 0.23 + 3, 12))) / B.CUSP), horn = 0.7 - 1.4 * s * s
  e -= B.HORN * horn * (0.35 + tnoise(px * 0.17 + 19, pz * 0.17 + 5)) * (1 - sstep(0.4, 3, e)) * sstep(-3.7, -2, e)
  return [e, G + d + 1.3 * (tnoise(px * 0.21 + 2, pz * 0.21 + 27) - 0.5) + 0.5 * (tnoise(px * 0.7 + 9, pz * 0.7 + 1) - 0.5)]
}
export function beachDens(x, z, [e, l] = beachAt(x, z)) {
  const px = x + B.LAND[0], pz = z + B.LAND[1]
  const f = tnoise(px * 0.24 + 21, pz * 0.24 + 5) + 0.34 * (tnoise(px * 0.71 + 3, pz * 0.71 + 14) - 0.5)
  return sstep(-3.1, -4.3, e) * sstep(4.1, 5.4, l) * sstep(0.36, 0.66, f)
}
export function beachH(x, z) {
  const px = x + B.LAND[0], pz = z + B.LAND[1], at = beachAt(x, z), [e, l] = at
  const sea = e < 0 ? -B.SLOPE * e : -0.36 * (1 - Math.exp(-e / 3.6)) - 1.25 * sstep(4.5, 15, e)
  const lag = l > 0 ? 0.058 * l + 0.035 * Math.max(l - 2.2, 0) : -0.3 * (1 - Math.exp(l / 5)) - 0.4 * sstep(6, 17, -l)
  const dunes = sstep(5, 16, -e) * (0.25 + 0.9 * (tfbm(px * 0.15 + 9, pz * 0.15 + 23) - 0.5))
  let h = smin(smin(sea, lag, 0.14), 0.43 + 0.16 * (tnoise(px * 0.13 + 6, pz * 0.13 + 31) - 0.5) + dunes, 0.16)
  h += 0.2 * beachDens(x, z, at) + 0.07 * (tfbm(px * 0.45 + 4, pz * 0.45 + 8) - 0.5) * sstep(0.18, 0.4, h)
  return h + 0.16 * (tfbm(px * 0.21 + 14, pz * 0.21 + 2) - 0.5) * sstep(0.8, 4, e) + 0.3 * (tfbm(px * 0.19 + 1, pz * 0.19 + 16) - 0.47) * sstep(0.2, 3.5, -l)
}
export function beachVeg(x, z) {
  const dens = beachDens(x, z), t0 = 0.7 - 0.26 * dens
  return (0.56 + 0.3 * dens) * sstep(t0, t0 + 0.1, tfbm((x + B.LAND[0]) * 1.25 + 5, (z + B.LAND[1]) * 1.25 + 11)) * sstep(0.04, 0.2, dens)
}
// The tide: high a little after noon and after midnight, low a little after six, as under a full moon (the game's always is)
export const tideAt = (hour) => B.TIDE * Math.cos((Math.PI / 6) * (hour - 12.5))
// how far out from its middle the sea's edge lies while it stands at level (m): where the beach there is that high
export const edgeAt = (level) => (level >= 0 ? -level / B.SLOPE : -3.6 * Math.log(1 + level / 0.36))

// ---- the waves ----
// The surf (uSurf, uSurf2 in shaders.js): t, how many waves have come in; T, s from one to the next; H, how high they stand as they break (m);
// R, how far up the sand they run (m of height); level, out: the sea's, and how far out its edge lies
export const surf = { t: 0, T: 5, H: 0.1, R: 0.1, level: 0, out: 0 }
// how they come in a sea as rough as s (0 calm .. 1 a storm), k of their size
export function setSurf(s, k) {
  surf.T = 4.4 + s
  surf.H = k * (0.05 + 0.17 * s + 0.12 * s * s)
  surf.R = k * (0.032 + 0.2 * s + 0.05 * s * s)
}
const surfLag = (x) => (2 * B.RUN * (Math.sqrt(Math.max(x, 0) + 1) - 1)) / surf.T
export function surfPhase(x, s) {
  const p = surf.t + surfLag(x) + 0.02 * s
  return p + 0.5 * (tnoise(s * 0.13 + 5, p * 0.55) - 0.5)
}
export const surfSize = (i, s) => (1 + 0.16 * Math.sin(2.4 * i) + 0.14 * Math.sin(0.83 * i)) * (0.6 + 0.8 * tnoise(s * 0.21 + 3, (((i % 997) + 997) % 997) * 5.37))
export function washRise(R, f) {
  const a = f < B.UP ? 1 - f / B.UP : clamp((f - B.UP) / B.DOWN) ** 0.85
  return R * (1 - 1.15 * a * a)
}
// how far over the level the edge of the wash stands on the shore by x (m), and which wave's it is
export function washAt(x, o = {}, ahead = 0) { // (ahead: so many waves from now)
  const p = surfPhase(0, x) + ahead, i = Math.floor(p), f = p - i
  const a = washRise(surf.R * surfSize(i, x), f), b = washRise(surf.R * surfSize(i - 1, x), f + 1)
  o.wave = a > b ? i : i - 1
  o.since = (a > b ? f : f + 1) * surf.T // (s since it came to the edge)
  o.rise = Math.max(a, b)
  return o
}
// whether (x, z) lies on the sea's side, not up on the bar
export const seaward = ([e, l]) => sstep(0.7, 1.7, e + l) * sstep(-4.6, -3.6, e)
// the highest any of them can wash up the sand (m over the level)
export const washTop = () => 1.82 * surf.R
// How high the water stands at (x, z), where the land is g high: the sea's level, or on sand a wave is running over, that thin sheet of
// it (washOf in shaders.js). Under the ground's own height: there is none
const W = {}
export function waterOver(x, z, g) {
  const y = g - surf.level
  if (y > washTop() || seaward(beachAt(x, z)) < 0.5) return surf.level
  const d = washAt(x, W).rise - Math.max(y, 0)
  return d <= 0 ? surf.level : Math.max(y, 0) + surf.level + Math.min(d, 0.012 + 0.22 * d)
}
// and how it runs there, into o: x, z (m/s): up the sand and back with the wash, less the farther out; over the deep only to and fro
export function runs(x, z, o) {
  const at = beachAt(x, z), out = at[0] - surf.out, sea = seaward(at)
  let dc = 0
  for (let i = 0; i < 3; i++) dc += B.A[i] * B.K[i] * Math.cos(B.K[i] * x + B.P[i])
  const now = washAt(x, W).rise, soon = washAt(x, W, 0.04 / surf.T).rise, n = Math.hypot(dc, 1)
  const v = sea * clamp((soon - now) / 0.04 / B.SLOPE, -1.1, 1.6) * Math.exp(-Math.max(out, 0) / 1.6)
  o.x = (-dc / n) * v
  o.z = v / n
  return o
}
