// The Stream's current round its rocks, and what floats down it: flakes of foam and leaves.
//
// The current is streamFlow() in shaders.js (fastest in the middle and the narrows, a quarter of that at
// the banks), turned aside by every rock that breaks the surface. In front of a rock it parts as potential
// flow parts round a cylinder (stream function U b (1 - R^2/r^2), U the current at the rock, b across it),
// so nothing that floats can cross the rock. Behind it the water it shelters is slack: a wake, a deficit D
// of the current, more than all of it just behind the rock (there the water turns back toward it in a pair
// of eddies, a bubble about a rock's width long), the current coming back over a few metres; its edges
// sway from side to side as eddies shed off each flank in turn (at the Strouhal frequency, 0.2 U over the
// rock's width). Both are one stream function, (1 - R^2/r^2)(b - D W tanh((b - sway) / W)), so the current
// runs round the rock and never piles up or drains away where it should not; what does gather floating
// things is added over it: the surface drawing in down the middle of each wake past its eddies (a foam
// line), and drifting toward the outer bank in the bends (a meander's secondary flow). Over all of it,
// slow eddying, the curl of a drifting noise, stronger in the wakes. (Research: potential flow round a
// cylinder; the Foppl vortex pair behind one; fly fishers' foam lines on the seams and in the eddies.)
//
// Foam: churned up where fast water strikes a rock (at its pillow and its shoulders; none in slow water),
// it floats off as flakes the current carries round the rock, into its eddies (where it circles and
// collects) and down its wake in a streak, breaking up as it goes (faster in fast water); some reaches the
// banks, where it catches and gathers. Leaves float down too, steered round the rocks the same way and
// turned as the current turns, sometimes held against a rock or circling in an eddy for a while. All on
// the CPU (where each is, how old), drawn as small quads lying on the water after its pass (floatVert,
// floatFrag in shaders.js). The rocks, and their waterlines, are those of rocks.js.

import * as THREE from 'three'
import { streamC, streamDC, streamHW } from './fields.js'
import { rockF, shapeOf, softOf } from './rocks.js'

const ROCK_STEP = 0.85 // the rocks are kept by where along the creek they lie, in stretches this long (m)
const TAU = Math.PI * 2
const fract = (x) => x - Math.floor(x)
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const dsstep = (a, b, x) => { if (x <= a || x >= b) return 0; const t = (x - a) / (b - a); return (6 * t * (1 - t)) / (b - a) }
const streamDDC = (x) => -0.06656 * Math.sin(x * 0.16 + 0.7) - 0.19166 * Math.sin(x * 0.37 + 2.1) - 0.30246 * Math.sin(x * 0.71)

// NOISE's hash12
function hash12(x, y) {
  const a = fract(x * 0.1031), b = fract(y * 0.1031)
  const d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33)
  return fract((a + b + 2 * d) * (a + d))
}
// value noise and its gradient (g), for the eddying
export function noiseD(x, y, g) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const dux = 30 * fx * fx * (fx * (fx - 2) + 1), duy = 30 * fy * fy * (fy * (fy - 2) + 1)
  const a = hash12(ix, iy), b = hash12(ix + 1, iy), c = hash12(ix, iy + 1), d = hash12(ix + 1, iy + 1)
  const k1 = b - a, k2 = c - a, k3 = a - b - c + d
  g[0] = (k1 + k3 * uy) * dux
  g[1] = (k2 + k3 * ux) * duy
  return a + k1 * ux + k2 * uy + k3 * ux * uy
}
// A rock's waterline (rocks.js), cut from its shape at the water's level: the radius at NA bearings in the rock's
// own frame, so how far outside it a point lies is a lookup. (Found by a few of Newton's steps, from where it was
// last time)
const NA = 32
function shapeRock(rk, level) {
  const sh = shapeOf(rk), k = softOf(rk), y = (level - rk.y) / rk.sy
  rk.sub = level - rk.top                // how deep the water stands over its top (< 0: it breaks the surface)
  rk.level = level
  rk.above = rockF(sh, 0, y, 0, k) < -0.03
  rk.R = rk.Rmax = 0
  if (!rk.above) return rk
  const first = !rk.Re
  rk.Re ??= new Float32Array(NA + 1)
  let sum = 0, mx = 0
  for (let j = 0; j < NA; j++) {
    const th = (j / NA) * TAU, dx = Math.cos(th), dz = Math.sin(th)
    let R = first || rk.Re[j] <= 0.01 ? 0.8 : rk.Re[j]
    for (let it = 0, n = first ? 6 : 3; it < n; it++) {
      const f = rockF(sh, dx * R, y, dz * R, k), e = 0.01, s = (rockF(sh, dx * (R + e), y, dz * (R + e), k) - f) / e
      R = Math.min(1.4, Math.max(0.02, R - f / Math.max(s, 0.3)))
    }
    rk.Re[j] = R
    const m = R * Math.hypot(dx * rk.sx, dz * rk.sz)
    sum += m
    mx = Math.max(mx, m)
  }
  rk.Re[NA] = rk.Re[0]
  rk.R = sum / NA
  rk.Rmax = mx
  return rk
}
// how far outside a rock's waterline (x, z) lies (m, < 0 inside); with push > 0, a point closer than that
// is moved out to it, along the line from the rock's middle (into P)
const P_ = { x: 0, z: 0 }
function rockSD(rk, x, z, push = 0) {
  const wx = x - rk.x, wz = z - rk.z
  const lx = rk.cr * wx - rk.sr * wz, lz = rk.sr * wx + rk.cr * wz
  const ex = lx / rk.sx, ez = lz / rk.sz, le = Math.hypot(ex, ez)
  if (le < 1e-6) { P_.x = x; P_.z = z; return -rk.R }
  let th = Math.atan2(ez, ex)
  if (th < 0) th += TAU
  const f = (th / TAU) * NA, j = Math.min(NA - 1, Math.floor(f)), t = f - j
  const R = rk.Re[j] + (rk.Re[j + 1] - rk.Re[j]) * t
  const m = Math.hypot((ex / le) * rk.sx, (ez / le) * rk.sz)
  const d = (le - R) * m
  if (push > 0 && d < push) {
    const k = (R + push / m) / le, nx = ex * k * rk.sx, nz = ez * k * rk.sz
    P_.x = rk.x + rk.cr * nx + rk.sr * nz
    P_.z = rk.z - rk.sr * nx + rk.cr * nz
  } else { P_.x = x; P_.z = z }
  return d
}
// how far out the waterline lies from its middle, the way (dx, dz) (a unit vector)
function rockReach(rk, dx, dz) {
  const lx = rk.cr * dx - rk.sr * dz, lz = rk.sr * dx + rk.cr * dz
  let th = Math.atan2(lz / rk.sz, lx / rk.sx)
  if (th < 0) th += TAU
  const f = (th / TAU) * NA, j = Math.min(NA - 1, Math.floor(f)), t = f - j
  const R = rk.Re[j] + (rk.Re[j + 1] - rk.Re[j]) * t
  return R * Math.hypot((Math.cos(th)) * rk.sx, Math.sin(th) * rk.sz)
}
// a small seeded generator (so a still at a given time comes out the same)
function rng32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---- the current and what it carries -----------------------------------------------------------
export function createCurrent() {
  // tuning (live: __paint.current.K)
  const K = {
    d0: 1.5,      // the wake's deficit just behind a rock (over 1: the water turns back, an eddy)
    lx: 3.6,      // how far it reaches downstream (e-folding, in rock radii)
    ws: 0.12,     // how fast it widens (radius per radius)
    sway: 0.22,   // how far its eddies swing it from side to side (rock radii)
    conv: 0.45,   // how strongly the surface draws in behind a rock (into its eddies, then down its wake's middle)
    bend: 0.3,    // the drift toward the outer bank in the bends
    turb: 0.03,   // the eddying, × the current there
    turbWake: 2.5, // (stronger in the wakes)
    u0: 0.4, u1: 0.85, // the current (m/s) at which a rock starts to churn up foam, and churns it fully
    emit: 2,      // clumps a second off a 25 cm rock in full churn (2-4 flakes each)
    life: 9,      // how long a flake lasts (s): its bubbles pop one after another all the while (floatFrag)
    crowd: 0.3,   // where flakes crowd together they run into each other and pop sooner (for each one touching)
    leaves: 0.12, // leaves per m² of water
    back: 20, ahead: 20, // the stretch kept (m upstream and downstream of the focus)
  }
  const MAXF = 2400, MAXL = 96
  // flakes and leaves: where (x, z), their drift (vx, vz), age, how long they last, size, seed, turn
  const mk = (n) => ({ n: 0, crowd: new Uint8Array(n), x: new Float32Array(n), z: new Float32Array(n), vx: new Float32Array(n), vz: new Float32Array(n), age: new Float32Array(n),
    life: new Float32Array(n), size: new Float32Array(n), seed: new Float32Array(n), ang: new Float32Array(n), max: n })
  const foam = mk(MAXF), leaf = mk(MAXL)
  const S = { on: false, t: 0, fx: 0, x0: 0, x1: 0, level: 0, k: 1, edge: 0, foamK: 1, leafK: 1, leafCredit: 0, rnd: Math.random }
  // the rocks in and at the water around the stretch kept, by where along the creek they lie: those that break
  // the surface (what floats keeps off them all; only the larger ones, over 6 cm across the water, turn the
  // current)
  let slot0 = 0, slots = []
  const active = []
  function rocksFor(x0, x1, along) {
    const a = Math.floor((x0 - 5) / ROCK_STEP), b = Math.floor((x1 + 2) / ROCK_STEP)
    slot0 = a
    slots = Array.from({ length: b - a + 1 }, () => [])
    active.length = 0
    for (const rk of along(x0 - 5, x1 + 2)) {
      const s = Math.floor(rk.x / ROCK_STEP) - a
      if (s < 0 || s >= slots.length) continue
      if (rk.g > S.level + 0.03) { // (up on the bank: only if it reaches out into the water)
        const at = baseAt(rk.x, rk.z)
        if (Math.abs(at.ac) - 0.85 * Math.max(rk.sx, rk.sz) > at.hw + S.edge) continue
      }
      if (rk.credit === undefined) { rk.credit = 0; rk.ph0 = rk.h * TAU }
      if (rk.level === undefined || Math.abs(rk.level - S.level) > 0.002) shapeRock(rk, S.level)
      // the current it stands in (against the bank, what runs past its outer side), and its eddies' shedding
      // (Strouhal: 0.2 U / its width)
      const f = baseAt(rk.x, rk.z), q = Math.min(1, Math.max(0, (Math.abs(f.ac) - 0.6 * rk.R) / f.hw))
      const U = Math.max((0.9375 / f.hw) * (1 - 0.75 * q * q) * S.k, 1e-3), l = Math.hypot(f.x, f.z) || 1
      rk.U = U
      rk.tx = f.x / l
      rk.ty = f.z / l
      const Rr = Math.max(rk.R, 0.05)
      rk.om = (0.2 * TAU * rk.U) / (2 * Rr)
      rk.kw = rk.om / (0.85 * rk.U)
      if (rk.above) slots[s].push(rk)
      active.push(rk)
    }
  }
  // The creek's course (centre line, its slope, half-width, its slope's slope) tabled every 2 cm over the
  // stretch kept, so a flake reads it without working out its sines every time (into Q)
  const TS = 0.02, Q = { c: 0, dc: 0, hw: 1, ddc: 0, il: 1 }
  let tx0 = 0, tN = 0, tab = new Float32Array(0)
  function tableFor(x0, x1) {
    const a = Math.floor((x0 - 8) / 4) * 4, n = Math.ceil((x1 + 8 - a) / TS) + 2
    if (a === tx0 && n === tN) return
    if (tab.length < n * 4) tab = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const x = a + i * TS
      tab[i * 4] = streamC(x); tab[i * 4 + 1] = streamDC(x); tab[i * 4 + 2] = streamHW(x); tab[i * 4 + 3] = streamDDC(x)
    }
    tx0 = a
    tN = n
  }
  function course(x) {
    const f = (x - tx0) / TS, i = Math.floor(f)
    if (i < 0 || i >= tN - 1) {
      Q.c = streamC(x); Q.dc = streamDC(x); Q.hw = streamHW(x); Q.ddc = streamDDC(x)
    } else {
      const w = f - i, j = i * 4
      Q.c = tab[j] + (tab[j + 4] - tab[j]) * w
      Q.dc = tab[j + 1] + (tab[j + 5] - tab[j + 1]) * w
      Q.hw = tab[j + 2] + (tab[j + 6] - tab[j + 2]) * w
      Q.ddc = tab[j + 3] + (tab[j + 7] - tab[j + 3]) * w
    }
    Q.il = 1 / Math.sqrt(1 + Q.dc * Q.dc)
    return Q
  }
  // the creek's own current at (x, z) (streamFlow in shaders.js, × S.k)
  const B = { x: 0, z: 0, sp: 0, ac: 0, hw: 1, dc: 0, il: 1, ddc: 0 }
  function baseAt(x, z) {
    const q0 = course(x), dc = q0.dc, il = q0.il, hw = q0.hw
    B.ddc = q0.ddc
    const ac = (z - q0.c) * il, q = Math.min(Math.abs(ac) / hw, 1)
    const sp = (0.9375 / hw) * (1 - 0.75 * q * q) * S.k
    B.x = il * sp; B.z = dc * il * sp; B.sp = sp; B.ac = ac; B.hw = hw; B.dc = dc; B.il = il
    return B
  }
  // the whole current at (x, z) at time t, into o: x, z (m/s); near: a rock is close (its flow bends
  // quickly here); wake: how deep in a wake; ac, hw, edge: across the creek here (m from its centre line),
  // its half-width, and how far out its water reaches (its banks, at this level)
  const g = [0, 0]
  function flowAt(x, z, t, o) {
    const b0 = baseAt(x, z), sp = b0.sp, il = b0.il, dc = b0.dc
    let ux = b0.x, uz = b0.z
    o.ac = b0.ac; o.hw = b0.hw; o.edge = b0.hw + S.edge
    // the bends: the surface drifts toward the outer bank
    const kap = b0.ddc * il * il * il
    const dr = -K.bend * Math.max(-1, Math.min(1, kap * 2)) * sp
    ux -= dc * il * dr
    uz += il * dr
    let wake = 0, near = false
    const s0 = Math.floor((x - 3.8) / ROCK_STEP) - 1 - slot0, s1 = Math.floor((x + 1.3) / ROCK_STEP) + 1 - slot0
    for (let s = Math.max(0, s0); s <= s1 && s < slots.length; s++) {
     for (const rk of slots[s]) {
      const rx = x - rk.x, rz = z - rk.z
      const a = rx * rk.tx + rz * rk.ty, b = -rx * rk.ty + rz * rk.tx
      const R = rk.R
      if (R < 0.06 || a < -4 * R || a > 16 * R || Math.abs(b) > 3.5 * R + 0.3 * Math.max(a, 0)) continue
      const r2 = a * a + b * b
      if (r2 < 0.3 * R * R) continue
      near = true
      const U = rk.U, R2 = R * R, ir2 = 1 / r2
      const G = 1 - R2 * ir2, Ga = 2 * R2 * a * ir2 * ir2, Gb = 2 * R2 * b * ir2 * ir2
      // the wake: from its shoulders back, its deficit falling off downstream as it widens
      const sig = sstep(-0.5 * R, 0.6 * R, a), dsig = dsstep(-0.5 * R, 0.6 * R, a)
      const behind = a > R, xb = behind ? (a - R) / R : 0
      const E = Math.exp(-xb / K.lx), dE = behind ? -E / (K.lx * R) : 0
      const D = K.d0 * sig * E, Dp = K.d0 * (dsig * E + sig * dE)
      const W = R * (0.9 + K.ws * xb), Wp = behind ? K.ws : 0
      // swung from side to side by the eddies it sheds, the swing travelling down it
      const m = sstep(R, 3 * R, a), dm = dsstep(R, 3 * R, a)
      const ph = rk.om * t - rk.kw * a + rk.ph0, sn = Math.sin(ph), cs = Math.cos(ph)
      const dl = K.sway * R * sn * m, dlp = K.sway * R * (-rk.kw * cs * m + sn * dm)
      const sN = (b - dl) / W, th = Math.tanh(sN), se = 1 - th * th
      const F = b - D * W * th, Fb = 1 - D * se
      const Fa = -((Dp * W + D * Wp) * th - D * se * (dlp + sN * Wp))
      const pa = U * (Gb * F + G * Fb) - U
      let pb = -U * (Ga * F + G * Fa)
      // the surface drawing in behind it: into its eddies (what floats there is held, and carried back up
      // to the rock's back by the water turning there), then down the middle of its wake past them
      pb -= K.conv * U * sstep(0.2 * R, 1.2 * R, a) * Math.exp(-xb / 10) * sN * Math.exp(-sN * sN)
      ux += pa * rk.tx - pb * rk.ty
      uz += pa * rk.ty + pb * rk.tx
      wake = Math.max(wake, Math.min(1, D) * se)
     }
    }
    // (it speeds up round a rock, to about twice its middle's pace; where several stand close together, each would
    // speed it up again)
    const v2 = ux * ux + uz * uz, vm = (1.9 * 0.9375 * S.k) / b0.hw
    if (v2 > vm * vm) { const q = vm / Math.sqrt(v2); ux *= q; uz *= q }
    // eddying: the curl of a noise drifting downstream, stronger in the wakes
    const tk = K.turb * sp * (1 + K.turbWake * wake) * 1.4
    noiseD(x * 1.4 - t * 0.5, z * 1.4 + t * 0.07, g)
    ux += tk * g[1]
    uz -= tk * g[0]
    o.x = ux; o.z = uz; o.near = near; o.wake = wake
    return o
  }
  const F1 = { x: 0, z: 0, near: false, wake: 0, ac: 0, hw: 1, edge: 1 }, F2 = { ...F1 }, F3 = { ...F1 }

  // ---- what floats --------------------------------------------------------------------------------
  function kill(p, i) {
    const j = --p.n
    if (i === j) return
    for (const k of ['x', 'z', 'vx', 'vz', 'age', 'life', 'size', 'seed', 'ang', 'crowd']) p[k][i] = p[k][j]
  }
  function add(p, x, z, size, life, ang) {
    if (p.n >= p.max) return -1
    const i = p.n++
    p.x[i] = x; p.z[i] = z; p.vx[i] = 0; p.vz[i] = 0; p.age[i] = 0; p.life[i] = life; p.size[i] = size; p.seed[i] = S.rnd(); p.ang[i] = ang; p.crowd[i] = 0
    return i
  }
  // a flake off rock rk: at its shoulders mostly (where the current tears past it), some off its front
  // (they slide round it), some torn into the eddies behind it; off one under water, from the boil over it
  function spawnFoam(rk) {
    const r = S.rnd
    let x, z
    if (rk.above && r() < 0.18) {
      const a = rk.R * (1.1 + 0.9 * r()), b = (r() - 0.5) * rk.R
      x = rk.x + a * rk.tx - b * rk.ty
      z = rk.z + a * rk.ty + b * rk.tx
    } else if (rk.above) {
      const side = r() < 0.5 ? -1 : 1
      const phi = (r() < 0.25 ? 15 + 40 * r() : 55 + 60 * r()) * (Math.PI / 180)
      const ca = -Math.cos(phi), cb = Math.sin(phi) * side
      const dx = ca * rk.tx - cb * rk.ty, dz = ca * rk.ty + cb * rk.tx
      const reach = rockReach(rk, dx, dz) + 0.012 + 0.03 * r()
      x = rk.x + dx * reach
      z = rk.z + dz * reach
    } else {
      const a = (0.2 + 0.9 * r()) * rk.r, b = (r() - 0.5) * 1.2 * rk.r
      x = rk.x + a * rk.tx - b * rk.ty
      z = rk.z + a * rk.ty + b * rk.tx
    }
    // it comes away as a clump: a few flakes together, strung out along the current, which drift apart
    // only slowly; mostly small, now and then a big one
    // (some clumps are gone in a few seconds, a few last three times as long: bubbles burst by chance)
    const n = 2 + Math.floor(r() * 3), life = K.life * Math.min(0.35 - 0.62 * Math.log(1 - 0.999 * r()), 2)
    for (let k = 0; k < n; k++) {
      const ga = (r() + r() + r() - 1.5) * 0.07, gb = (r() + r() + r() - 1.5) * 0.03
      add(foam, x + ga * rk.tx - gb * rk.ty, z + ga * rk.ty + gb * rk.tx, 0.014 + 0.034 * r() * r(), life * (0.7 + 0.6 * r()), r() * TAU)
    }
  }
  // a leaf somewhere in the water from x0 to x1 (bias: 0 anywhere across; 1 as the current carries them
  // past a line, more where it runs fast)
  function spawnLeaf(x0, x1, flux) {
    const r = S.rnd
    for (let tries = 0; tries < 8; tries++) {
      const x = x0 + (x1 - x0) * r()
      let q = r() * 2 - 1
      if (flux && r() > 1 - 0.75 * q * q) continue
      const q0 = course(x)
      const ac = q * (q0.hw + S.edge - 0.12)
      const lx = x - q0.dc * q0.il * ac, lz = q0.c + q0.il * ac
      if (nearRock(lx, lz) < 0.08) continue
      add(leaf, lx, lz, 0.022 + 0.016 * r(), 1e9, r() * TAU)
      return
    }
  }
  function nearRock(x, z) {
    let best = 9
    const s0 = Math.floor((x - 1) / ROCK_STEP) - 1 - slot0, s1 = Math.floor((x + 1) / ROCK_STEP) + 1 - slot0
    for (let s = Math.max(0, s0); s <= s1 && s < slots.length; s++) {
      for (const rk of slots[s]) {
        const dx = x - rk.x, dz = z - rk.z
        if (dx * dx + dz * dz > (rk.Rmax + 0.3) ** 2) continue
        best = Math.min(best, rockSD(rk, x, z))
      }
    }
    return best
  }
  function fillLeaves(x0, x1) {
    if (x1 <= x0) return
    let area = 0
    for (let x = x0; x < x1; x += 1) area += 2 * (streamHW(x + 0.5) + S.edge - 0.12) * Math.min(1, x1 - x)
    let n = area * K.leaves * S.leafK
    while (n > 0) { if (n >= 1 || S.rnd() < n) spawnLeaf(x0, x1, false); n -= 1 }
  }
  // push a floating thing out of any rock it has drifted into, and keep it off the banks; returns how
  // close it lies to a bank (0 out in the stream .. 1 caught at it)
  function confine(p, i, margin, o) {
    let x = p.x[i], z = p.z[i]
    const s0 = Math.floor((x - 1) / ROCK_STEP) - 1 - slot0, s1 = Math.floor((x + 1) / ROCK_STEP) + 1 - slot0
    for (let s = Math.max(0, s0); s <= s1 && s < slots.length; s++) {
      for (const rk of slots[s]) {
        const dx = x - rk.x, dz = z - rk.z
        if (dx * dx + dz * dz > (rk.Rmax + margin + 0.05) ** 2) continue
        if (rockSD(rk, x, z, margin) < margin) { x = P_.x; z = P_.z }
      }
    }
    // the banks: at this level the water reaches its half-width and S.edge more across
    const q0 = course(x), il = q0.il, c = q0.c
    const ac = (z - c) * il, lim = q0.hw + S.edge - margin * 0.6 - 0.015
    if (Math.abs(ac) > lim) z = c + (Math.sign(ac) * lim) / il
    p.x[i] = x
    p.z[i] = z
    return sstep(lim - 0.09, lim - 0.01, Math.abs(ac))
  }
  // Foam takes up room: flakes that overlap push apart (a raft gathering in an eddy grows wider instead of
  // piling onto one point, and spills out into the current once it is too big for it). Neighbours found
  // through a hashed grid of cells about a flake across
  const HS = 8192, head = new Int32Array(HS), next = new Int32Array(MAXF), CELL = 0.1
  const cellOf = (x, z) => ((Math.floor(x / CELL) * 73856093) ^ (Math.floor(z / CELL) * 19349663)) & (HS - 1)
  function pack() {
    head.fill(-1)
    foam.crowd.fill(0, 0, foam.n)
    for (let i = 0; i < foam.n; i++) { const k = cellOf(foam.x[i], foam.z[i]); next[i] = head[k]; head[k] = i }
    for (let i = 0; i < foam.n; i++) {
      const xi = foam.x[i], zi = foam.z[i], ri = foam.size[i]
      const cx = Math.floor(xi / CELL), cz = Math.floor(zi / CELL)
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
        for (let j = head[(((cx + ox) * 73856093) ^ ((cz + oz) * 19349663)) & (HS - 1)]; j >= 0; j = next[j]) {
          if (j <= i) continue
          const dx = foam.x[j] - xi, dz = foam.z[j] - zi, s = 0.6 * (ri + foam.size[j]), d2 = dx * dx + dz * dz
          if (d2 >= s * s || d2 < 1e-10) continue
          foam.crowd[i]++; foam.crowd[j]++
          const d = Math.sqrt(d2), k = ((s - d) / d) * 0.3
          foam.x[i] -= dx * k; foam.z[i] -= dz * k
          foam.x[j] += dx * k; foam.z[j] += dz * k
        }
      }
    }
  }
  function stepAll(dt, t, packing = true) {
    // churned up at the rocks
    if (S.foamK > 0) {
      for (const rk of active) {
        if (rk.above ? rk.R < 0.05 : rk.sub > 0.06 || rk.r < 0.12) continue
        const churn = sstep(K.u0, K.u1, rk.U)
        if (churn <= 0) continue
        rk.credit += dt * K.emit * S.foamK * churn * (Math.max(rk.above ? rk.R : rk.r * 0.7, 0.04) / 0.25) * (rk.above ? 1 : 0.5 * (1 - rk.sub / 0.06))
        while (rk.credit >= 1) { spawnFoam(rk); rk.credit -= 1 }
      }
    }
    // leaves come down from upstream, as many as the current brings past (it carries 1.4 m² a second)
    S.leafCredit += dt * K.leaves * S.leafK * 1.406 * S.k
    while (S.leafCredit >= 1) { spawnLeaf(S.x0, S.x0 + 0.6, true); S.leafCredit -= 1 }
    for (const [p, isLeaf] of [[foam, false], [leaf, true]]) {
      for (let i = 0; i < p.n;) {
        const x = p.x[i], z = p.z[i]
        flowAt(x, z, t, F1)
        let ux = F1.x, uz = F1.z
        if (F1.near) {
          flowAt(x + ux * dt * 0.5, z + uz * dt * 0.5, t + dt * 0.5, F2)
          ux = F2.x; uz = F2.z
        }
        // caught at a bank it barely moves
        const atBank = sstep(F1.edge - 0.1, F1.edge - 0.02, Math.abs(F1.ac))
        const hold = 1 - 0.8 * atBank
        ux *= hold; uz *= hold
        if (isLeaf) {
          // a leaf turns with the water (half its spin), and lingers a moment against whatever holds it
          const e = 0.02
          flowAt(x + e, z, t, F3); const vzx = F3.z
          flowAt(x - e, z, t, F3); const vzx2 = F3.z
          flowAt(x, z + e, t, F3); const vxz = F3.x
          flowAt(x, z - e, t, F3); const vxz2 = F3.x
          const w = (vzx - vzx2) / (2 * e) - (vxz - vxz2) / (2 * e)
          p.ang[i] += 0.5 * w * dt * hold
        }
        p.x[i] = x + ux * dt
        p.z[i] = z + uz * dt
        p.vx[i] = ux
        p.vz[i] = uz
        const caught = confine(p, i, isLeaf ? p.size[i] * 0.7 : p.size[i] * 0.4, F1)
        if (!isLeaf) {
          // every flake is popping from the moment it is churned up: in clean fresh water foam has little to
          // hold it. Sooner where the current tears at it, and where flakes crowd together their bubbles run
          // into each other and burst: so behind a rock it gathers only so far, going as fast as it comes.
          // (It lasted twice as long in slack water, and grew there: a thick white raft behind every rock.)
          p.age[i] += dt * (0.85 + 0.35 * Math.min(Math.hypot(ux, uz) / 0.7, 1.6) + K.crowd * Math.min(p.crowd[i], 6))
        }
        if (p.age[i] > p.life[i] || p.x[i] < S.x0 - 3 || p.x[i] > S.x1 + 3) { kill(p, i); continue }
        i++
      }
    }
    if (packing) pack()
  }
  // start afresh around the focus at time t, the stream as it would be after a while of running (18 s of
  // it, in coarse steps, the flakes pushed apart every third: about a quarter of a second, once)
  function reset(t) {
    foam.n = 0
    leaf.n = 0
    S.leafCredit = 0
    S.rnd = rng32((Math.round(S.fx) * 7919 + Math.round(t * 10)) | 0)
    for (const rk of active) rk.credit = S.rnd()
    fillLeaves(S.x0, S.x1)
    const T = 18, dt = 0.15
    for (let s = 0; s < T / dt; s++) stepAll(dt, t - T + s * dt, s % 3 === 2)
    S.t = t
  }

  // ---- drawn: one quad each, lying on the water (floatVert) -----------------------------------------
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  const N = MAXF + MAXL
  const aA = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage)
  const aB = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('aA', aA)
  geo.setAttribute('aB', aB)
  geo.instanceCount = 0
  function write() {
    const A = aA.array, Bb = aB.array
    let j = 0
    // the foam first, the leaves over it
    for (let i = 0; i < foam.n; i++, j++) {
      const u = foam.age[i] / foam.life[i], sp = Math.hypot(foam.vx[i], foam.vz[i])
      A[j * 4] = foam.x[i]; A[j * 4 + 1] = foam.z[i]
      A[j * 4 + 2] = sp > 0.02 ? Math.atan2(foam.vz[i], foam.vx[i]) : foam.ang[i]
      A[j * 4 + 3] = foam.size[i] * (0.7 + 0.3 * sstep(0, 0.4, foam.age[i]))
      Bb[j * 4] = 1 + 0.45 * sstep(0.2, 0.9, sp) // drawn out along the current where it runs fast
      Bb[j * 4 + 1] = u // how far through its life: floatFrag pops its bubbles by it
      Bb[j * 4 + 2] = foam.seed[i]
      Bb[j * 4 + 3] = 0
    }
    for (let i = 0; i < leaf.n; i++, j++) {
      A[j * 4] = leaf.x[i]; A[j * 4 + 1] = leaf.z[i]; A[j * 4 + 2] = leaf.ang[i]; A[j * 4 + 3] = leaf.size[i]
      Bb[j * 4] = 1.5; Bb[j * 4 + 1] = 1; Bb[j * 4 + 2] = leaf.seed[i]; Bb[j * 4 + 3] = 1
    }
    geo.instanceCount = j
    aA.clearUpdateRanges(); aA.addUpdateRange(0, j * 4); aA.needsUpdate = true
    aB.clearUpdateRanges(); aB.addUpdateRange(0, j * 4); aB.needsUpdate = true
  }

  // ---- each frame ----------------------------------------------------------------------------------
  // t: the world's time; fx: the focus (x); level: the water's; k: how fast the current runs (× streamFlow);
  // amounts: foam and leaves (P.stream); along: the rocks from x0 to x1 (rocks.js)
  function update(t, fx, level, k, amounts, along) {
    S.level = level
    S.k = k
    S.foamK = amounts.foam
    S.leafK = amounts.leaves
    // how far up its banks the water stands (they rise 28 cm over their first 90 cm: streamH)
    const s = Math.min(Math.max(level / 0.28, 0), 1)
    S.edge = 0.9 * (0.5 - Math.sin(Math.asin(1 - 2 * s) / 3))
    const jump = !S.on || Math.abs(fx - S.fx) > 12 || t < S.t - 1e-6 || t - S.t > 2
    const x0 = fx - K.back, x1 = fx + K.ahead
    if (jump) {
      S.fx = fx; S.x0 = x0; S.x1 = x1
      tableFor(x0, x1)
      rocksFor(x0, x1, along)
      reset(t)
      S.on = true
    } else {
      // the stretch slides with the focus: leaves strewn over what it takes in
      if (x0 < S.x0) fillLeaves(x0, S.x0)
      if (x1 > S.x1) fillLeaves(S.x1, x1)
      S.fx = fx; S.x0 = x0; S.x1 = x1
      tableFor(x0, x1)
      rocksFor(x0, x1, along)
      let dt = t - S.t
      const n = Math.ceil(dt / (1 / 30))
      for (let i = 0; i < n; i++) stepAll(dt / n, S.t + (dt * i) / n)
      S.t = t
    }
    write()
  }
  function off() { S.on = false; foam.n = 0; leaf.n = 0; geo.instanceCount = 0 }

  // ---- a dev tool: the current drawn over the view (arrows by speed, magenta where it runs back), the
  // rocks' waterlines as cut here, the flakes and leaves ------------------------------------------------
  const _v = new THREE.Vector3()
  function drawDebug(ctx, cam, w, h) {
    ctx.clearRect(0, 0, w, h)
    if (!S.on) return
    const pr = (x, z) => { _v.set(x, S.level, z).project(cam); return [(_v.x * 0.5 + 0.5) * w, (0.5 - _v.y * 0.5) * h, _v.z < 1] }
    ctx.lineWidth = 1.5
    const step = 0.3
    for (let x = S.fx - 9; x < S.fx + 9; x += step) {
      const c = streamC(x), hw = streamHW(x) + S.edge
      for (let ac = -hw + step * 0.5; ac < hw; ac += step) {
        const dc = streamDC(x), il = 1 / Math.sqrt(1 + dc * dc)
        const px = x - dc * il * ac, pz = c + il * ac
        if (nearRock(px, pz) < 0.02) continue
        flowAt(px, pz, S.t, F3)
        const [ax, ay, ok] = pr(px, pz)
        if (!ok || ax < 0 || ay < 0 || ax > w || ay > h) continue
        const [bx, by] = pr(px + F3.x * 0.4, pz + F3.z * 0.4)
        const sp = Math.hypot(F3.x, F3.z)
        baseAt(px, pz)
        const rev = F3.x * B.x + F3.z * B.z < 0
        ctx.strokeStyle = rev ? 'rgba(255,0,200,0.9)' : `hsla(${220 - 200 * Math.min(sp / 1.1, 1)},90%,55%,0.85)`
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke()
        ctx.fillStyle = ctx.strokeStyle
        ctx.fillRect(bx - 1.5, by - 1.5, 3, 3)
      }
    }
    // the waterlines
    ctx.strokeStyle = 'rgba(0,255,255,0.95)'
    ctx.lineWidth = 2
    for (const rk of active) {
      if (!rk.above) continue
      ctx.beginPath()
      for (let j = 0; j <= NA; j++) {
        const th = (j / NA) * TAU, R = rk.Re[j % NA]
        const lx = Math.cos(th) * R * rk.sx, lz = Math.sin(th) * R * rk.sz
        const [qx, qy] = pr(rk.x + rk.cr * lx + rk.sr * lz, rk.z - rk.sr * lx + rk.cr * lz)
        j ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy)
      }
      ctx.stroke()
    }
    for (let i = 0; i < foam.n; i++) { const [qx, qy] = pr(foam.x[i], foam.z[i]); ctx.fillStyle = '#fff'; ctx.fillRect(qx - 1, qy - 1, 2, 2) }
    for (let i = 0; i < leaf.n; i++) { const [qx, qy] = pr(leaf.x[i], leaf.z[i]); ctx.fillStyle = '#3f3'; ctx.fillRect(qx - 2, qy - 2, 4, 4) }
  }

  // the same from above, as a plan (cx, cz its middle, ppm pixels a metre): the water and its banks, the
  // current, the rocks' waterlines, each flake at its size and each leaf
  function drawMap(ctx, w, h, cx, cz, ppm) {
    const X = (x) => w / 2 + (x - cx) * ppm, Y = (z) => h / 2 + (z - cz) * ppm
    ctx.fillStyle = '#58733a'
    ctx.fillRect(0, 0, w, h)
    const xa = cx - w / 2 / ppm, xb = cx + w / 2 / ppm
    ctx.fillStyle = '#1e4a55'
    ctx.beginPath()
    for (let x = xa; x <= xb + 0.1; x += 0.1) { const dc = streamDC(x), il = 1 / Math.sqrt(1 + dc * dc), e = streamHW(x) + S.edge; x === xa ? ctx.moveTo(X(x + dc * il * e), Y(streamC(x) - il * e)) : ctx.lineTo(X(x + dc * il * e), Y(streamC(x) - il * e)) }
    for (let x = xb + 0.1; x >= xa; x -= 0.1) { const dc = streamDC(x), il = 1 / Math.sqrt(1 + dc * dc), e = streamHW(x) + S.edge; ctx.lineTo(X(x - dc * il * e), Y(streamC(x) + il * e)) }
    ctx.fill()
    if (!S.on) return
    const step = 0.2
    ctx.lineWidth = 1
    for (let x = xa; x < xb; x += step) {
      const c = streamC(x), hw = streamHW(x) + S.edge, dc = streamDC(x), il = 1 / Math.sqrt(1 + dc * dc)
      for (let ac = -hw + step * 0.5; ac < hw; ac += step) {
        const px = x - dc * il * ac, pz = c + il * ac
        if (nearRock(px, pz) < 0.02) continue
        flowAt(px, pz, S.t, F3)
        const sp = Math.hypot(F3.x, F3.z)
        baseAt(px, pz)
        ctx.strokeStyle = F3.x * B.x + F3.z * B.z < 0 ? 'rgba(255,60,220,0.9)' : `hsla(${220 - 200 * Math.min(sp / 1.1, 1)},80%,60%,0.6)`
        ctx.beginPath(); ctx.moveTo(X(px), Y(pz)); ctx.lineTo(X(px + F3.x * 0.25), Y(pz + F3.z * 0.25)); ctx.stroke()
      }
    }
    ctx.fillStyle = '#8a6a55'
    for (const rk of active) {
      if (!rk.above) continue
      ctx.beginPath()
      for (let j = 0; j <= NA; j++) {
        const th = (j / NA) * TAU, R = rk.Re[j % NA], lx = Math.cos(th) * R * rk.sx, lz = Math.sin(th) * R * rk.sz
        const qx = X(rk.x + rk.cr * lx + rk.sr * lz), qy = Y(rk.z - rk.sr * lx + rk.cr * lz)
        j ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy)
      }
      ctx.fill()
    }
    for (let i = 0; i < foam.n; i++) {
      const u = foam.age[i] / foam.life[i]
      ctx.fillStyle = `rgba(250,246,232,${(0.25 + 0.7 * (1 - u)).toFixed(2)})`
      ctx.beginPath(); ctx.arc(X(foam.x[i]), Y(foam.z[i]), Math.max(1, foam.size[i] * (1 - 0.35 * u) * ppm), 0, TAU); ctx.fill()
    }
    ctx.fillStyle = '#9c6'
    for (let i = 0; i < leaf.n; i++) { ctx.beginPath(); ctx.ellipse(X(leaf.x[i]), Y(leaf.z[i]), leaf.size[i] * 1.5 * ppm, leaf.size[i] / 1.5 * ppm, leaf.ang[i], 0, TAU); ctx.fill() }
  }

  // for what else floats on it (clippings.js): the current at (x, z), into o: x, z (m/s), turn (rad/s, half the water's
  // own, as a leaf turns); caught at a bank it barely moves. keep: p.x[i], p.z[i] moved off the rocks and the banks
  function carry(x, z, o) {
    flowAt(x, z, S.t, F1)
    const hold = 1 - 0.8 * sstep(F1.edge - 0.1, F1.edge - 0.02, Math.abs(F1.ac)), e = 0.03
    o.x = F1.x * hold; o.z = F1.z * hold
    flowAt(x + e, z, S.t, F3); let w = F3.z
    flowAt(x - e, z, S.t, F3); w -= F3.z
    flowAt(x, z + e, S.t, F3); w -= F3.x
    flowAt(x, z - e, S.t, F3); w += F3.x
    o.turn = Math.max(-4, Math.min(4, (0.5 * w * hold) / (2 * e)))
  }
  const keep = (p, i) => confine(p, i, 0.03, F1)

  return {
    carry, keep,
    K, geo, update, off, drawDebug, drawMap, flowAt: (x, z, t = S.t) => ({ ...flowAt(x, z, t, { ...F1 }) }),
    get count() { return foam.n + leaf.n },
    get foam() { return foam.n },
    get leaves() { return leaf.n },
    rocks: () => active.filter((r) => r.above).map((r) => ({ x: r.x, z: r.z, r: r.r, R: r.R, U: r.U })),
    state: S,
  }
}
