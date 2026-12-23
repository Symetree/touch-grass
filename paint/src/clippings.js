// Cuttings: what comes off the plants as they are cut, till the last of it has gone into the ground.
//
// What each plant sheds, and how each kind of piece is shaped and falls, is data (cut.js). Here the pieces are
// thrown, carried by the air and laid down. One goes through these states:
//   HELD    just cut: it stands an instant where it grew, as wide, as tall and in the tones it had there, so the grass
//           looks sliced and does not vanish
//   AIR     thrown up and out to the side of the stroke, stopped almost at once by the air (a leaf weighs nothing),
//           then coming down as such a thing does: a strip lies level and turns about its own length, sliding off
//           sideways, slower while it is broad side down (Tam et al., "Tumbling dynamics of passive flexible wings",
//           PRL 2010); a leaflet or a petal rocks from side to side; a trefoil spins; a stalk goes end over end
//   COMES   down on something firm: it settles into how it will lie there
//   LIES    at rest. It costs nothing more here: it wilts, sinks and goes in its shader (clipVert), by the clock
//   SLIPS   down on standing grass: it catches there a moment, then slips down between the blades
//   FLOATS  on water: it lies flat and goes with the current (flow.js) or the wind, turning, and in the end sinks
//   SLIDES  on a rock too steep to lie on: down it, and off
// What is under a piece is asked of the world as it flies (world.under in main.js), so it comes to rest on what is
// there: the stubble, the slope, a rock, the snow, the water. The cursor or another stroke sweeping over what lies
// about tosses it again (stir).
//
// The pieces keep to their places in the arrays (a ring: a new one takes the oldest one's, which was told to go a while
// before), so one at rest is never sent to the GPU again.

import * as THREE from 'three'
import { KIND_W, KIND_MAX, kindTable, kinds as drawn } from './cut.js'

const ROWS = 6
const TAU = Math.PI * 2, HALF = Math.PI / 2
// what a piece is on (clipVert reads it)
export const ON = { AIR: 0, TURF: 1, GRASS: 2, WATER: 3, ROCK: 4, COVER: 5 }
const DEAD = 0, HELD = 1, AIR = 2, COMES = 3, LIES = 4, FLOATS = 5, SLIPS = 6, SLIDES = 7
const ROLL = 0, SWAY = 1, SPIN = 2, TUMBLE = 3
const GONE = 1.4 // (s) how long one takes to go at the end (as in clipVert)
const NEVER = -2 // (in the landing time's place: there is no piece here; -1: it is in the air)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x) }
const fract = (x) => x - Math.floor(x)
// the turn nearest to a that is t more or less than some number of half turns
const nearest = (a, t) => t + Math.PI * Math.round((a - t) / Math.PI)

// One piece: a strip along y (0 the end it was cut at .. 1 its tip), x -1..1 across it. Its midrib is there twice, once
// for each half (z -1, 1), so that a folded leaf's two halves each take the light their own way
function strip() {
  const pos = [], idx = []
  for (let j = 0; j <= ROWS; j++) pos.push(-1, j / ROWS, -1, 0, j / ROWS, -1, 0, j / ROWS, 1, 1, j / ROWS, 1)
  for (let j = 0; j < ROWS; j++) for (const c of [0, 2]) { const a = j * 4 + c; idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4) }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  return g
}

// world: { under(x, z, o, slope): what lies under (x, z), into o: y how high, on what (ON), h how tall the grass
//            stands there (m), floor the land's own height, and with slope how what is there rises (gx, gz);
//          water(x, z, o): the water there, into o: x, z how it runs (m/s), turn (rad/s), level;
//          keep(p, i): p.x[i], p.z[i] moved off the rocks and banks it has floated into;
//          level(): how high the water stands (-Infinity: there is none) }
export function createClippings(material, world, max = 4096) {
  const geo = strip()
  const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)
  const at = { iA: attr(), iB: attr(), iC: attr(), iD: attr(), iE: attr(), iF: attr() }
  for (const k in at) geo.setAttribute(k, at[k])
  const A = at.iA.array // where it is (x, y, z), when it came down (NEVER, -1 in the air, or the world's clock)
  const B = at.iB.array // which way it points (yaw), how steeply up (pitch), how far it has rolled about its length, how far it has taken its own shape (0 as the plant held it .. 1)
  const C = at.iC.array // how far it is folded along its midrib, how far curled, what it is on, when it is gone
  const D = at.iD.array // length, width, twist, a blade's own taper (0: the outline is its kind's)
  const E = at.iE.array // the part of the plant it was (from, to: 0 the root .. 1 the tip), its kind, its own touch lighter or darker
  const F = at.iF.array // its ramp row, the one it mixes toward, how far, its seed
  A.fill(0)
  for (let i = 0; i < max; i++) A[i * 4 + 3] = NEVER
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = false
  // (not drawn while there are none: a map's first frame need not wait for its shader)
  const show = (n) => { geo.instanceCount = n; mesh.visible = n > 0 }
  show(0)
  const table = kindTable()
  const kinds = new THREE.DataTexture(table, KIND_W * KIND_MAX, 1, THREE.RGBAFormat, THREE.FloatType)
  kinds.minFilter = kinds.magFilter = THREE.NearestFilter
  kinds.needsUpdate = true
  material.uniforms.uKinds.value = kinds

  const f32 = () => new Float32Array(max), u8 = () => new Uint8Array(max)
  const st = u8(), how = u8(), onto = u8(), bounced = u8()
  const vx = f32(), vy = f32(), vz = f32(), spin = f32(), veer = f32(), age = f32(), hold = f32()
  const fall = f32(), drag = f32(), sail = f32(), stiff = f32(), flat = f32(), left = f32()
  const gy = f32(), gh = f32(), sx = f32(), sz = f32() // what is under it, and where it was when that was asked
  const ty = f32(), tp = f32(), tr = f32(), tc = f32() // how it will lie: height, pitch, roll, curl
  const P2 = { x: f32(), z: f32() } // (for world.keep)
  let next = 0, hi = 0, alive = 0, now = 0
  let lo1 = max, hi1 = 0, lo2 = max, hi2 = 0 // what has changed since the last upload: of A B C, and of D E F
  const moved = (i) => { if (i < lo1) lo1 = i; if (i >= hi1) hi1 = i + 1 }
  const rnd = () => Math.random()
  const U = { y: 0, on: ON.TURF, h: 0, floor: 0, gx: 0, gz: 0 }, W = { x: 0, z: 0, turn: 0, level: 0 }

  // ---- made ------------------------------------------------------------------------------------------------
  // the ones whose places will be wanted in the next second and a half go now, so none is seen to be taken away: that is
  // the more of them the faster new ones come (rate, a second), and past what the ring can turn over fewer do (thin)
  let born = 0, told = 0, rate = 0, fresh = 0
  const BUSY = max / 4.2
  const ahead = () => Math.min(max * 0.62, Math.max(max / 7, rate * 1.6)), thin = () => Math.min(1, BUSY / Math.max(rate, 1))
  function take() {
    const i = next
    next = (next + 1) % max
    hi = Math.max(hi, i + 1)
    if (st[i] === DEAD) alive++
    born++
    fresh++
    for (const till = born + ahead(); told < till; told++) {
      const j = told % max, o = j * 4 + 3
      if (told < max || st[j] === DEAD) continue // (nothing was there yet)
      if (C[o] > now + GONE) { if (st[j] === LIES || st[j] === FLOATS || st[j] === COMES) { C[o] = now + GONE; moved(j) } else left[j] = GONE }
    }
    return i
  }
  // How the stroke throws what it cuts at (x, z): up, and out to its nearer side (from a tap: outward), a little of it
  // on along the way it goes. And how that will lie: a strip falls broad to the way it flies, so along the stroke
  const T = { x: 0, y: 0, z: 0, yaw: 0, tone: 0 }
  function toss(o, x, z) {
    const tap = !o.dx && !o.dz
    let ox = x - o.x, oz = z - o.z
    if (!tap) { const a = ox * o.dx + oz * o.dz; ox -= a * o.dx; oz -= a * o.dz }
    const l = Math.hypot(ox, oz), far = Math.min(1, l / o.R)
    let nx, nz
    if (l < 1e-3) { const a = rnd() * TAU; nx = Math.cos(a); nz = Math.sin(a) } else { nx = ox / l; nz = oz / l }
    if (!tap && rnd() < 0.5 * (1 - far)) { nx = -nx; nz = -nz } // (near its middle, to either side)
    const out = (0.5 + 1.7 * rnd()) * (0.5 + 0.5 * far), on = tap ? 0 : (0.05 + 0.3 * rnd()) * o.v - 0.25
    const r = rnd(), up = 1.5 + 2.5 * r * Math.sqrt(r)
    T.x = (nx * out + o.dx * on) * o.fling
    T.z = (nz * out + o.dz * on) * o.fling
    T.y = up * o.fling * (1 - 0.3 * o.wet)
    T.yaw = Math.atan2(-nz, nx) + (rnd() + rnd() - 1) * (tap ? 1.3 : 0.9) + (rnd() < 0.2 ? rnd() * TAU : 0)
    T.tone = (rnd() - 0.5) * 0.05
  }
  // one piece of kind p, thrown by T. (x, y, z): its middle (or its hinge); own: how far it goes its own way
  function make(p, x, y, z, len, wid, own, o) {
    const i = take(), k = i * 4, f = o.fling
    A[k] = x; A[k + 1] = y; A[k + 2] = z; A[k + 3] = -1
    vx[i] = T.x * (1 - 0.3 * own) + (rnd() - 0.5) * 1.5 * own * f
    vy[i] = T.y * (1 + (rnd() - 0.5) * 0.7 * own)
    vz[i] = T.z * (1 - 0.3 * own) + (rnd() - 0.5) * 1.5 * own * f
    const yaw = T.yaw + (rnd() + rnd() - 1) * 0.8 * own
    B[k] = yaw; B[k + 1] = (rnd() - 0.5) * 0.9; B[k + 2] = (rnd() - 0.5) * 2; B[k + 3] = 1
    C[k] = lerp(p.fold[0], p.fold[1], rnd() * 0.6); C[k + 1] = lerp(p.curl[0], p.curl[1], rnd()) * (rnd() < 0.8 ? 1 : -1); C[k + 2] = ON.AIR; C[k + 3] = 1e9
    D[k] = len; D[k + 1] = wid; D[k + 2] = p.twist * (rnd() * 2 - 1); D[k + 3] = 0
    E[k] = 0.35; E[k + 1] = 0.85; E[k + 2] = p.kind; E[k + 3] = T.tone + (rnd() - 0.5) * 0.05 + (o.tone ?? 0)
    F[k] = o.row; F[k + 1] = o.row2 ?? o.dry; F[k + 2] = o.mix ?? 0; F[k + 3] = rnd()
    how[i] = p.how; st[i] = HELD; age[i] = 0; bounced[i] = p.stiff < 0.6 ? 1 : 0
    hold[i] = 0.05 * rnd()
    spin[i] = lerp(p.turn[0], p.turn[1], rnd()) * (rnd() < 0.5 ? -1 : 1)
    veer[i] = (rnd() - 0.5) * 2.4
    // (longer ones come down a little faster; wet ones much; a rare one hangs)
    fall[i] = p.fall * (0.85 + 0.35 * rnd()) * (1 + 0.5 * o.wet)
    drag[i] = p.drag * (0.9 + 0.3 * rnd()) * (1 - 0.2 * o.wet)
    sail[i] = p.sail * (0.6 + 0.8 * rnd()) * (1 - 0.6 * o.wet)
    stiff[i] = p.stiff
    flat[i] = p.fold[1]
    left[i] = o.settle * (0.65 + 0.7 * rnd())
    sample(i)
    moved(i)
    if (i < lo2) lo2 = i
    if (i >= hi2) hi2 = i + 1
    return i
  }
  // it stands as the plant held it, its width to the camera (at yaw + roll: pointing straight up they are the same
  // turn), and tips over from there the way it is to lie
  function stand(i, o) {
    const k = i * 4
    B[k + 1] = HALF - 0.02
    B[k + 2] = Math.atan2(o.camX - A[k], o.camZ - A[k + 2]) - B[k]
  }

  // Where grass was cut: what a square of it sheds (sheds: the list from cut.js, by the square metre). o: the stroke
  // (x, z its middle, R its radius, dx, dz the way it goes, v how fast (m/s)), and the plant (H how tall it grows (m),
  // was, now: how much of that stood before and after (shares), width, taper, heightVar: its blades'; scale: how big
  // its loose parts are, x a Fescue's; sunk: how deep it stands in the snow or sand (m); row: its ramp row)
  const owed = new Map() // what is still to come of each part, and how many together the next ones are
  function shed(sheds, cx, cz, cell, amount, o) {
    amount *= thin()
    for (const p of sheds) {
      let q = owed.get(p)
      if (!q) owed.set(p, (q = { due: rnd(), wants: 1 + Math.floor(rnd() * 3) }))
      q.due += p.n * cell * cell * amount
      let turns = 8
      while (q.due >= q.wants && turns--) {
        // a few together, as they grew in a tuft: thrown much alike
        const x = cx + (rnd() - 0.5) * cell, z = cz + (rnd() - 0.5) * cell
        toss(o, x, z)
        const n = q.wants
        if (p.size) for (let k = 0; k < n; k++) loose(p, x + (rnd() - 0.5) * 0.09, z + (rnd() - 0.5) * 0.09, o)
        else for (let k = 0; k < n;) k += lengths(p, x + (rnd() - 0.5) * 0.09, z + (rnd() - 0.5) * 0.09, o)
        q.due -= n
        q.wants = 1 + Math.floor(rnd() * rnd() * (5 + 4 * o.wet))
      }
      if (q.due > 6) q.due = 6
    }
  }
  // what stood of one blade or stalk over the cut, in lengths. Returns how many
  function lengths(p, x, z, o) {
    const h = o.H * (1 + (rnd() - 0.5) * 2 * o.heightVar) * o.was // how tall it stood
    const from = Math.max(o.now / o.was, o.sunk / h), all = (1 - from) * h
    if (!(all > 0.03)) return 1
    world.under(x, z, U)
    if (U.on === ON.ROCK) return 1 // (nothing grows under a rock)
    const foot = U.floor - o.sunk, w = o.width * (0.7 + 0.6 * rnd())
    const n = Math.max(1, Math.round(all / lerp(p.len[0], p.len[1], rnd())))
    let t = from
    for (let k = 0; k < n; k++) {
      const t1 = k === n - 1 ? 1 : t + ((1 - t) / (n - k)) * (0.8 + 0.4 * rnd()), len = (t1 - t) * h, blade = p.round === 0
      const wide = blade ? w * Math.pow(1 - t, o.taper) * p.wide * o.size : p.wide * w * o.size
      const i = make(p, x, foot + (t + t1) * 0.5 * h, z, len, wide, 0.45, o), c = i * 4
      stand(i, o)
      B[c + 3] = 0
      E[c] = t; E[c + 1] = blade ? t1 : Math.min(t1, 0.97)
      if (blade) {
        D[c + 3] = o.taper
        // (a blade is drawn broad where it stands: it closes along its midrib as it comes away, a short length more, so it
        // never reads as a chip)
        C[c] = Math.max(C[c], Math.acos(Math.min(1, (0.27 * len) / wide)))
        flat[i] = Math.max(flat[i], C[c])
      }
      vy[i] *= 1 - 0.25 * (k / n) // (the lowest is the one the blade struck)
      t = t1
    }
    return n
  }
  // a part of its own size, off somewhere between the cut and the plant's top (or from y0 to y1, m over the ground)
  function loose(p, x, z, o, y0 = NaN, y1 = NaN) {
    world.under(x, z, U)
    const h = o.H * o.was, lo = Number.isNaN(y0) ? Math.max(h * (o.now / o.was), o.sunk + 0.01) - o.sunk : y0, top = Number.isNaN(y1) ? Math.max(lo + 0.02, h - o.sunk) : y1
    const y = U.floor + lerp(lo, top, 0.25 + 0.7 * rnd())
    if (U.on === ON.ROCK && U.y > y) return -1
    const len = (p.size ?? 1) * (o.scale ?? 1) * lerp(p.len[0], p.len[1], rnd()) * (o.size ?? 1), arms = p.arms ?? 1
    const i = make(p, x, y, z, len, len * p.wide, 1, o)
    // (a trefoil: its three leaflets are three pieces that do everything alike)
    for (let a = 1; a < arms; a++) copy(i, make(p, x, y, z, len, len * p.wide, 1, o), (a * TAU) / arms)
    return i
  }
  function copy(i, j, turn) {
    for (const X of [A, B, C, D, E, F]) for (let c = 0; c < 4; c++) X[j * 4 + c] = X[i * 4 + c]
    for (const X of [st, how, bounced, vx, vy, vz, spin, veer, age, hold, fall, drag, sail, stiff, flat, left, onto, gy, gh, sx, sz]) X[j] = X[i]
    B[j * 4] += turn
  }
  // Off one plant with its own place: a stalk's head, a flower's petals. y0, y1: where on it they were (m over the
  // ground); o: as for shed, with scale how big the part they come off is (m)
  // (row2, mix: a head's own colour, and how ripe it is; its stalk keeps the plant's: stem)
  function drop(list, x, z, y0, y1, o) {
    toss(o, x, z)
    const plain = { ...o, row: o.stem ?? o.row, row2: undefined, mix: 0 }
    for (const p of list) {
      const own = p.stands || p.part === 'petal' || p.part === 'fluff' ? o : plain
      const n = Math.floor(p.n * (o.count ?? 1) + rnd())
      for (let k = 0; k < n; k++) {
        const i = loose(p, x + (rnd() - 0.5) * 0.02, z + (rnd() - 0.5) * 0.02, own, y0, y1)
        if (p.stands && i >= 0) stand(i, o)
      }
    }
  }

  // ---- in the air --------------------------------------------------------------------------------------------
  function sample(i, slope = false) {
    const k = i * 4
    world.under(A[k], A[k + 2], U, slope)
    gy[i] = U.y; gh[i] = U.h; onto[i] = U.on
    sx[i] = A[k]; sz[i] = A[k + 2]
  }
  // how high over what is under it a piece comes to rest: on stubble, partly down in it
  const over = (i) => onto[i] === ON.TURF ? 0.006 + gh[i] * (0.42 + 0.5 * F[i * 4 + 3]) : onto[i] === ON.GRASS ? gh[i] * 0.8 : 0.006
  // the plane that rises by gx, gz lies along it at this pitch and across it at this roll (into pr)
  const pr = [0, 0]
  function plane(yaw, gx, gz) { const s = Math.sin(yaw), c = Math.cos(yaw); pr[0] = Math.atan(gx * s + gz * c); pr[1] = Math.atan(gx * c - gz * s) }

  function fly(i, dt, wx, wz) {
    const k = i * 4
    age[i] += dt
    if (st[i] === HELD) { if (age[i] < hold[i]) return; st[i] = AIR; age[i] = 0 }
    const a = age[i], s = F[k + 3], X0 = A[k], Z0 = A[k + 2]
    if (B[k + 3] < 1) B[k + 3] = smooth(a / 0.2)
    // the air: the wind, slower near the ground, and how this one falls through it
    const w = Math.min(1, 0.2 + 1.4 * Math.max(0, A[k + 1] - gy[i])) * (0.7 + 0.6 * s)
    let tx = wx * w, tz = wz * w, down = fall[i]
    const yaw = B[k], sn = Math.sin(yaw), cs = Math.cos(yaw)
    if (how[i] === ROLL) {
      B[k + 2] += spin[i] * dt
      B[k + 1] += (0.55 * Math.sin(a * 3.4 + s * 40) - B[k + 1]) * (1 - Math.exp(-8.5 * dt)) // (level, but never quite)
      B[k] += veer[i] * dt
      const c = Math.cos(B[k + 2])
      down *= 1.32 - 0.62 * c * c
      const q = sail[i] * Math.sign(spin[i])
      tx += cs * q
      tz -= sn * q
    } else if (how[i] === SWAY) {
      const ph = a * Math.abs(spin[i]) + s * TAU, c = Math.cos(ph), e = 1 - Math.exp(-11 * dt), q = sail[i] * 1.8 * c
      B[k + 2] += (0.95 * Math.sin(ph) - B[k + 2]) * e
      B[k + 1] += (0.35 * Math.sin(ph * 0.5 + s * 9) - B[k + 1]) * e
      B[k] += veer[i] * dt
      down *= 0.62 + 0.76 * c * c // (it hangs at the end of each swing)
      tx += cs * q
      tz -= sn * q
    } else if (how[i] === SPIN) {
      B[k] += spin[i] * dt
      const ph = a * 2.4 + s * TAU, e = 1 - Math.exp(-10 * dt), tilt = 0.42
      plane(B[k], tilt * Math.cos(ph), tilt * Math.sin(ph))
      B[k + 1] += (pr[0] - B[k + 1]) * e
      B[k + 2] += (pr[1] - B[k + 2]) * e
      tx += sail[i] * Math.sin(ph)
      tz -= sail[i] * Math.cos(ph)
    } else {
      B[k + 1] += spin[i] * dt
      B[k + 2] += veer[i] * dt
    }
    const e = 1 - Math.exp(-drag[i] * dt)
    vx[i] += (tx - vx[i]) * e
    vy[i] += (-down - vy[i]) * e
    vz[i] += (tz - vz[i]) * e
    A[k] += vx[i] * dt
    A[k + 1] += vy[i] * dt
    A[k + 2] += vz[i] * dt
    const mx = A[k] - sx[i], mz = A[k + 2] - sz[i]
    if (mx * mx + mz * mz > 0.005) {
      const was = gy[i]
      sample(i)
      // against the side of a rock: it glances off
      if (onto[i] === ON.ROCK && A[k + 1] < gy[i] - 0.05) {
        A[k] = X0; A[k + 2] = Z0
        vx[i] *= -0.3; vz[i] *= -0.3
        gy[i] = was
        onto[i] = ON.TURF
        sample(i)
        if (onto[i] === ON.ROCK && A[k + 1] < gy[i]) A[k + 1] = gy[i] + 0.006
      }
    }
    const rest = gy[i] + over(i)
    if (A[k + 1] > rest) return
    if (vy[i] < 0) land(i)
    else if (A[k + 1] < gy[i]) A[k + 1] = gy[i] // (thrown into rising ground: along it)
  }

  // ---- and down ------------------------------------------------------------------------------------------------
  function land(i) {
    const k = i * 4, s = F[k + 3]
    sample(i, true)
    const on = onto[i], rest = gy[i] + over(i)
    if (A[k + 1] > rest + 0.02) return // (what is under it falls away just here: it goes on)
    // a hard thing hops once
    if (!bounced[i] && vy[i] < -1.1 && (on === ON.TURF || on === ON.ROCK || on === ON.COVER)) {
      bounced[i] = 1
      A[k + 1] = rest
      vy[i] *= on === ON.ROCK ? -0.42 : on === ON.TURF ? -0.3 : -0.12
      vx[i] *= 0.6; vz[i] *= 0.6; spin[i] *= -0.7
      return
    }
    A[k + 3] = now
    C[k + 2] = on
    B[k + 3] = 1
    ty[i] = rest
    if (on === ON.GRASS) {
      st[i] = SLIPS
      C[k + 3] = now + GONE * (0.8 + 0.7 * s)
      tp[i] = nearest(B[k + 1], s < 0.5 ? 1.05 : -1.05)
      return
    }
    C[k + 3] = now + left[i]
    if (on === ON.WATER) {
      st[i] = FLOATS
      C[k + 3] = now + left[i] * 0.7
      afloat(i)
      return
    }
    if (on === ON.ROCK && U.gx * U.gx + U.gz * U.gz > 0.4) { st[i] = SLIDES; age[i] = 0; return }
    st[i] = COMES
    lie(i, U.gx, U.gz, on)
  }
  // how it will lie on ground that rises by gx, gz: along the slope; on stubble propped up on it, one side down
  // between the stalks; as it came down, whichever way up that was
  function lie(i, gx, gz, on) {
    const k = i * 4, s = F[k + 3], a = fract(s * 7.13), b = fract(s * 13.7), rough = on === ON.TURF ? Math.min(1, gh[i] / 0.06) : 0.22
    if (how[i] === SPIN) { gx += (a - 0.5) * 0.7 * rough; gz += (b - 0.5) * 0.7 * rough }
    plane(B[k], gx, gz)
    tp[i] = nearest(B[k + 1], pr[0] + (how[i] === SPIN ? 0 : (a - 0.5) * (0.75 - 0.25 * stiff[i]) * rough))
    if (how[i] === SPIN) tr[i] = nearest(B[k + 2], pr[1])
    else {
      const m = nearest(B[k + 2], pr[1]), side = B[k + 2] - m < 0 ? -1 : 1
      tr[i] = m + side * (0.12 + (0.3 + 0.75 * b) * rough)
    }
    tc[i] = C[k + 1] * lerp(1.15, 0.5, on === ON.TURF ? 0 : 1)
    // (on something hard its bow stands clear of it, whichever way that turns: its ends down on it, or its middle)
    if (on !== ON.TURF) ty[i] += (Math.cos(tr[i]) * tc[i] > 0 ? 0.06 : 0.04) * Math.abs(tc[i]) * D[k]
  }
  function settle(i, dt) {
    const k = i * 4, e = 1 - Math.exp(-dt * (11 - 3 * stiff[i])), d = Math.exp(-dt * 9)
    vx[i] *= d; vz[i] *= d
    A[k] += vx[i] * dt * 0.6
    A[k + 2] += vz[i] * dt * 0.6
    A[k + 1] += (ty[i] - A[k + 1]) * e
    B[k + 1] += (tp[i] - B[k + 1]) * e
    B[k + 2] += (tr[i] - B[k + 2]) * e
    C[k + 1] += (tc[i] - C[k + 1]) * e
    C[k] += (flat[i] - C[k]) * e * 0.4
    if (now - A[k + 3] > 0.6) st[i] = LIES
  }
  function slip(i, dt) {
    const k = i * 4, t = now - A[k + 3], d = Math.exp(-dt * 7)
    vx[i] *= d; vz[i] *= d
    A[k] += vx[i] * dt
    A[k + 2] += vz[i] * dt
    A[k + 1] = Math.max(gy[i] + 0.03, A[k + 1] - (0.12 + 0.75 * smooth(t / 0.5)) * dt)
    B[k + 1] += (tp[i] - B[k + 1]) * (1 - Math.exp(-dt * 5))
  }
  function slide(i, dt) {
    const k = i * 4
    sample(i, true)
    if (onto[i] !== ON.ROCK) { st[i] = AIR; A[k + 3] = -1; C[k + 2] = ON.AIR; vy[i] = -0.2; bounced[i] = 1; return }
    const g = Math.hypot(U.gx, U.gz)
    age[i] += dt
    // (till it is flat enough to lie on, or it has caught somewhere: at the rock's foot, between two)
    if (g < 0.35 || age[i] > 1.6 || (age[i] > 0.3 && vx[i] * vx[i] + vz[i] * vz[i] < 0.02)) { ty[i] = gy[i] + 0.006; A[k + 3] = now; st[i] = COMES; lie(i, U.gx, U.gz, ON.ROCK); return }
    const q = Math.min(1.2, g) * 3.2 * dt, d = Math.exp(-dt * 3.5)
    vx[i] = vx[i] * d - (U.gx / g) * q
    vz[i] = vz[i] * d - (U.gz / g) * q
    A[k] += vx[i] * dt
    A[k + 2] += vz[i] * dt
    A[k + 1] = gy[i] + 0.008
    A[k + 3] = now
    plane(B[k], U.gx, U.gz)
    const e = 1 - Math.exp(-dt * 14)
    B[k + 1] += (nearest(B[k + 1], pr[0]) - B[k + 1]) * e
    B[k + 2] += (nearest(B[k + 2], pr[1]) - B[k + 2]) * e
  }
  // it comes to ride as a little boat does, flat, its edges and its ends up out of the water
  function afloat(i) {
    const k = i * 4
    tp[i] = nearest(B[k + 1], 0)
    tr[i] = Math.cos(tp[i]) < 0 ? Math.PI + TAU * Math.round((B[k + 2] - Math.PI) / TAU) : TAU * Math.round(B[k + 2] / TAU)
    tc[i] = -0.35 * Math.abs(C[k + 1])
    ty[i] = 0.004 + 0.05 * Math.abs(tc[i]) * D[k]
  }
  function float(i, dt) {
    const k = i * 4, e = 1 - Math.exp(-dt * 4), e2 = 1 - Math.exp(-dt * 6), X0 = A[k], Z0 = A[k + 2]
    world.water(X0, Z0, W)
    vx[i] += (W.x - vx[i]) * e
    vz[i] += (W.z - vz[i]) * e
    P2.x[i] = X0 + vx[i] * dt
    P2.z[i] = Z0 + vz[i] * dt
    world.keep(P2, i)
    A[k] = P2.x[i]; A[k + 2] = P2.z[i]
    const mx = A[k] - sx[i], mz = A[k + 2] - sz[i]
    if (mx * mx + mz * mz > 0.0006) {
      const was = [sx[i], sz[i]]
      sample(i)
      // it has come in to the bank, or against a rock: there it stays
      if (onto[i] !== ON.WATER) { A[k] = X0; A[k + 2] = Z0; vx[i] *= -0.1; vz[i] *= -0.1; onto[i] = ON.WATER; sx[i] = was[0]; sz[i] = was[1] }
    }
    B[k] += (W.turn + veer[i] * 0.12) * dt
    A[k + 1] += (W.level + ty[i] - A[k + 1]) * e2
    B[k + 1] += (tp[i] - B[k + 1]) * e2
    B[k + 2] += (tr[i] - B[k + 2]) * e2
    C[k + 1] += (tc[i] - C[k + 1]) * e2
    C[k] += (0.3 - C[k]) * e2 * 0.5 // (it opens out on it)
  }

  // ---- each frame ------------------------------------------------------------------------------------------------
  // clock: the world's; wx, wz: how the wind drives them (m/s). At 8x world speed a frame can be 0.4 s of world time, too
  // long a step for the air's drag, so what flies goes in steps of at most 1/30 s
  function update(dt, clock, wx, wz) {
    now = clock
    if (dt > 0) { rate += (fresh / dt - rate) * (1 - Math.exp(-2.5 * dt)); fresh = 0 }
    if (!alive) return
    const n = Math.max(1, Math.ceil(dt * 30)), h = dt / n, level = world.level()
    for (let i = 0; i < hi; i++) {
      const s = st[i]
      if (s === DEAD) continue
      const k = i * 4
      if (s === LIES) {
        if (now > C[k + 3]) kill(i)
        else if (A[k + 1] < level - 0.02) { // (the water has risen over it: it lifts off)
          sample(i)
          if (onto[i] === ON.WATER) { st[i] = FLOATS; C[k + 2] = ON.WATER; vx[i] = vz[i] = 0; afloat(i); moved(i) }
        }
        continue
      }
      if (s === FLOATS) {
        if (level === -Infinity || now > C[k + 3]) kill(i)
        else if (dt > 0) {
          float(i, Math.min(dt, 0.2))
          // (and when it sinks away from under it, it is left on the ground)
          if (level < gy[i] - 0.03) { sample(i, true); if (onto[i] !== ON.WATER) { st[i] = COMES; C[k + 2] = onto[i]; ty[i] = gy[i] + over(i); A[k + 3] = now; lie(i, U.gx, U.gz, onto[i]) } }
        }
        moved(i)
        continue
      }
      for (let m = 0; m < n; m++) {
        if (st[i] === HELD || st[i] === AIR) fly(i, h, wx, wz)
        else if (st[i] === COMES) settle(i, h)
        else if (st[i] === SLIPS) slip(i, h)
        else if (st[i] === SLIDES) slide(i, h)
      }
      if (st[i] === AIR && age[i] > 9) kill(i) // (lost on the wind)
      else if (A[k + 3] >= 0 && now > C[k + 3]) kill(i)
      moved(i)
    }
    if (!alive) next = hi = born = told = 0
    upload()
  }
  function kill(i) { st[i] = DEAD; A[i * 4 + 3] = NEVER; alive--; moved(i) }

  // Something sweeps over what lies about, at (x, z) and r m to either side, going (sx, sz) m/s: it is tossed up again, and
  // what floats is pushed off
  function stir(x, z, r, gox, goz, k = 1) {
    if (!alive) return
    const r2 = r * r, sp = Math.min(3, Math.hypot(gox, goz)) * k
    if (sp < 0.3) return
    for (let i = 0; i < hi; i++) {
      if (st[i] !== LIES && st[i] !== FLOATS) continue
      const c = i * 4, dx = A[c] - x, dz = A[c + 2] - z, d2 = dx * dx + dz * dz
      if (d2 > r2) continue
      const d = Math.sqrt(d2), q = 1 - 0.7 * (d / r), away = (0.35 * sp * q) / Math.max(d, 0.04)
      if (st[i] === FLOATS) {
        vx[i] += gox * 0.1 * k * q + dx * away * 0.5
        vz[i] += goz * 0.1 * k * q + dz * away * 0.5
        continue
      }
      if (rnd() > 0.35 + 0.65 * q) continue
      const rest = C[c + 3] - now
      if (rest < GONE + 0.4) continue // (it is going already)
      st[i] = AIR; age[i] = 0.2 + rnd(); left[i] = rest; bounced[i] = 1
      A[c + 3] = -1; C[c + 2] = ON.AIR
      vx[i] = (gox * 0.3 * k + dx * away) * (0.6 + 0.8 * rnd())
      vz[i] = (goz * 0.3 * k + dz * away) * (0.6 + 0.8 * rnd())
      vy[i] = (0.5 + 0.55 * sp * (0.4 + 0.6 * rnd())) * q
      moved(i)
    }
  }

  function upload() {
    const send = (names, a, b) => { for (const n of names) { at[n].clearUpdateRanges(); at[n].addUpdateRange(a * 4, (b - a) * 4); at[n].needsUpdate = true } }
    if (hi1 > lo1) send(['iA', 'iB', 'iC'], lo1, hi1)
    if (hi2 > lo2) send(['iD', 'iE', 'iF'], lo2, hi2)
    lo1 = lo2 = max
    hi1 = hi2 = 0
    show(hi)
  }
  function clear() {
    for (let i = 0; i < hi; i++) { st[i] = DEAD; A[i * 4 + 3] = NEVER }
    alive = next = hi = born = told = rate = fresh = 0
    show(0)
    owed.clear()
    lo1 = lo2 = max; hi1 = hi2 = 0
  }

  return {
    mesh, shed, drop, update, stir, clear, max, get count() { return alive },
    // how many are in each state, for the scripts
    states() { const n = { HELD: 0, AIR: 0, COMES: 0, LIES: 0, FLOATS: 0, SLIPS: 0, SLIDES: 0 }, k = ['', ...Object.keys(n)]; for (let i = 0; i < hi; i++) if (st[i]) n[k[st[i]]]++; return n },
    kindOf: (i) => drawn[E[i * 4 + 2]].part,
    at: (i) => ({ st: st[i], a: [...A.slice(i * 4, i * 4 + 4)], b: [...B.slice(i * 4, i * 4 + 4)], c: [...C.slice(i * 4, i * 4 + 4)], d: [...D.slice(i * 4, i * 4 + 4)] }),
  }
}
