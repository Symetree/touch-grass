// The Beach's coconut palms: a few, each where it was put, leaning out from the grass toward the light over the water.
//
// A palm is a bent trunk, ringed where its old fronds stood, and a crown of fronds set round it a golden angle apart: the youngest upright
// in the middle, each older one lower and hanging further over, the last withered and down along the trunk, with a few nuts under them. A
// frond is a midrib that bends under its own weight and some two dozen pairs of leaflets on it, broad enough to close to one surface along the midrib and
// part toward their tips. The leaflets of each side lie in a plane of their own, so a frond is lit in two tones that meet along its midrib.
//
// All of it is one mesh to a palm, as it stands in still air; palmVert moves it in the wind, and lays it down along the light for its shadow
// (CAST), as with the grass. One that comes to stand between the lens and the middle of the view is drawn into a layer of its own, seen
// through round the middle of the picture (THIN), as the Exotic Dunes' tall rocks are: front, SEE in shaders.js.

import * as THREE from 'three'
import { terrainHeight } from './fields.js'
import { SEE } from './shaders.js'

// x, z: its foot; cx, cz: where its crown hangs, H m over the foot; L: how long its fronds are (m), n: how many; seed
export const PALMS = [
  { x: -4.7, z: -1.0, cx: -3.9, cz: -2.0, H: 1.55, L: 1.45, n: 17, seed: 5 },
  { x: -8.5, z: -3.3, cx: -7.3, cz: -4.4, H: 2.4, L: 1.7, n: 18, seed: 11 },
  { x: 8.9, z: -2.1, cx: 9.8, cz: -3.3, H: 2.05, L: 1.6, n: 17, seed: 23 },
  { x: -9.4, z: -2.2, cx: -10.6, cz: -2.7, H: 1.8, L: 1.5, n: 16, seed: 31 },
]
const TAU = Math.PI * 2, D2R = Math.PI / 180
const FROND = 0, DRY = 1, NUT = 2, TRUNK = 3 // aPart
const lerp = (a, b, t) => a + (b - a) * t
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildPalm(o) {
  const r = rng(o.seed * 7919), pos = [], nor = [], own = [], part = [], idx = []
  const foot = [o.x, terrainHeight(o.x, o.z), o.z], top = [o.cx, foot[1] + o.H, o.cz]
  // k: how far along its frond or up its trunk, how far out along its leaflet, its frond's hash, its own tone
  const v = (p, n, k, what) => { pos.push(...p); nor.push(...n); own.push(...k); part.push(what); return pos.length / 3 - 1 }

  // the trunk: it leaves the sand at a slant and rights itself as it climbs
  const bend = [lerp(foot[0], top[0], 0.72), lerp(foot[1], top[1], 0.4), lerp(foot[2], top[2], 0.72)]
  const at = (u) => [0, 1, 2].map((i) => (1 - u) * (1 - u) * foot[i] + 2 * u * (1 - u) * bend[i] + u * u * top[i])
  const RINGS = Math.round(o.H * 15), SIDES = 10
  let last = null
  for (let j = -1; j <= RINGS; j++) for (const lip of j < 0 || j === RINGS ? [0] : [0, 1]) {
    // (each ring a little wider at its lower edge, and a tone darker over it)
    const u = Math.max(0, j) / RINGS, c = j < 0 ? add(foot, [0, -0.14, 0]) : at(u), t = unit(add(at(Math.min(1, u + 0.02)), at(Math.max(0, u - 0.02)), -1))
    const a = unit(cross(t, [0.3, 0, 1])), b = cross(t, a), w = lerp(0.088, 0.055, u) * (1 + 0.75 * (1 - smooth(0, 0.2, u))) * (lip ? 1.05 : 0.99), tone = (lip ? 0.03 : -0.055) + 0.05 * (r() - 0.5)
    const ring = []
    for (let i = 0; i < SIDES; i++) {
      const th = (i / SIDES) * TAU, n = add([a[0] * Math.cos(th), a[1] * Math.cos(th), a[2] * Math.cos(th)], b, Math.sin(th))
      ring.push(v(add(c, n, w), n, [u, 0, 0, tone], TRUNK))
    }
    if (last) for (let i = 0; i < SIDES; i++) { const q = (i + 1) % SIDES; idx.push(last[i], ring[i], last[q], last[q], ring[i], ring[q]) }
    last = ring
  }

  // a frond: az which way it grows, e0 how steeply it leaves the crown, over how far it bends down by its tip (rad), L its length
  const frond = (az, e0, over, L, what, tone) => {
    const h = r(), roll = (r() - 0.5) * 0.7, turn = (r() - 0.5) * 0.5, N = 14, rib = [], K = Math.round(15 + 5.5 * L)
    let p = add(top, [0, what === DRY ? -0.05 : 0.02, 0])
    for (let i = 0; i <= N; i++) {
      const s = i / N, e = e0 - over * s ** 1.3, a = az + turn * s * s
      const t = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)], flat = [-Math.sin(a), 0, Math.cos(a)], up = cross(flat, t)
      const c = Math.cos(roll * s), q = Math.sin(roll * s)
      rib.push({ p, t, side: add([flat[0] * c, flat[1] * c, flat[2] * c], up, q), up: add([up[0] * c, up[1] * c, up[2] * c], flat, -q) })
      p = add(p, t, L / N)
    }
    const on = (s) => {
      const x = Math.min(N - 1e-4, s * N), i = Math.floor(x), f = x - i, A = rib[i], B = rib[i + 1], mix = (k) => [0, 1, 2].map((j) => lerp(A[k][j], B[k][j], f))
      return { p: mix('p'), t: unit(mix('t')), side: unit(mix('side')), up: unit(mix('up')) }
    }
    for (const sg of [-1, 1]) for (let j = 0; j <= K; j++) {
      const s = lerp(0.15, 0.995, (j + 0.3 * (r() - 0.5) + (sg > 0 ? 0.25 : -0.25)) / (K + 0.3)), hl = r()
      if (hl < (what === DRY ? 0.3 : 0.045)) continue // (here and there one is gone)
      const f = on(clamp01(s)), len = L * 0.31 * Math.sin(Math.PI * (0.13 + 0.77 * s)) ** 0.65 * lerp(0.88, 1.1, r()) * (what === DRY ? 0.8 : 1)
      // (they point more and more along the midrib toward its end, and hang from it)
      const fore = lerp(58, 24, s ** 1.4) * D2R + 0.12 * (r() - 0.5), hang = (what === DRY ? 0.75 : 0.3 + 0.24 * s) + 0.16 * (r() - 0.5)
      const d = unit(add(add([f.t[0] * Math.cos(fore), f.t[1] * Math.cos(fore), f.t[2] * Math.cos(fore)], f.side, sg * Math.sin(fore)), f.up, -hang * Math.sin(fore)))
      let n = unit(cross(f.t, d))
      if (n[0] * f.up[0] + n[1] * f.up[1] + n[2] * f.up[2] < 0) n = [-n[0], -n[1], -n[2]]
      const d2 = unit(add(d, [0, -0.45 - 0.35 * r(), 0])), wide = unit(cross(n, d)), w = ((L * 0.845) / K) * 0.5 * lerp(1.05, 0.8, s) * (what === DRY ? 0.6 : 1)
      const mid = add(f.p, d, 0.52 * len), tip = add(mid, d2, 0.5 * len), n2 = unit(add(n, d, 0.25)), k = tone + 0.055 * (hl - 0.5)
      const a = v(add(f.p, wide, -w * 0.62), n, [s, 0, h, k - 0.03], what), b = v(add(f.p, wide, w * 0.62), n, [s, 0, h, k - 0.03], what)
      const c = v(add(mid, wide, -w), n2, [s, 0.55, h, k + 0.01], what), e = v(add(mid, wide, w), n2, [s, 0.55, h, k + 0.01], what), g = v(tip, n2, [s, 1, h, k + 0.05], what)
      idx.push(a, c, b, b, c, e, c, g, e)
    }
    // the midrib, pale, along the top of it
    let was = null
    rib.forEach((q, i) => {
      const s = i / N, w = lerp(0.015, 0.0035, s), c = add(q.p, q.up, 0.005), k = tone + 0.17 * (what === DRY ? 0.3 : 1), now = [v(add(c, q.side, -w), q.up, [s, 0, h, k], what), v(add(c, q.side, w), q.up, [s, 0, h, k], what)]
      if (was) idx.push(was[0], now[0], was[1], was[1], now[0], now[1])
      was = now
    })
  }
  const a0 = r() * TAU, tilt = Math.atan2(o.cz - o.z, o.cx - o.x)
  for (let i = 0; i < o.n; i++) {
    const x = i / (o.n - 1), az = a0 + i * 2.39996 + 0.35 * (r() - 0.5)
    // (the whole crown tips over a little with the trunk)
    const e0 = lerp(78, -12, x ** 0.85) * D2R - 0.16 * Math.cos(az - tilt) * -1 * (1 - x) + 0.16 * (r() - 0.5)
    frond(az, e0, lerp(62, 74, x) * D2R * lerp(0.85, 1.15, r()), o.L * lerp(0.62, 1, smooth(0, 0.4, x)) * lerp(0.93, 1.07, r()), FROND, lerp(0.05, -0.13, smooth(0.3, 1, x)))
  }
  for (let i = 0; i < 3; i++) frond(a0 + 1.3 + i * 2.2 + 0.6 * r(), (-42 - 16 * r()) * D2R, 0.62, o.L * lerp(0.6, 0.78, r()), DRY, -0.04)

  // the nuts, in under the oldest fronds
  for (let i = 0; i < 6; i++) {
    const az = a0 + i * 1.13 + 0.5 * r(), R = lerp(0.05, 0.064, r()), c = add(top, [Math.cos(az) * 0.115, -0.1 - 0.06 * r(), Math.sin(az) * 0.115]), ring = []
    for (let j = 0; j <= 4; j++) {
      const la = (j / 4 - 0.5) * Math.PI, row = []
      for (let q = 0; q < 7; q++) { const lo = (q / 7) * TAU, n = [Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)]; row.push(v([c[0] + n[0] * R, c[1] + n[1] * R * 1.2, c[2] + n[2] * R], n, [0, 0, 0, 0.1 * (r() - 0.5) - 0.02], NUT)) }
      ring.push(row)
    }
    for (let j = 0; j < 4; j++) for (let q = 0; q < 7; q++) { const e = (q + 1) % 7; idx.push(ring[j][q], ring[j + 1][q], ring[j][e], ring[j][e], ring[j + 1][q], ring[j + 1][e]) }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aN', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('aK', new THREE.Float32BufferAttribute(own, 4))
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1))
  g.setIndex(idx)
  return { g, foot, top }
}

// mats: the palms' material, how they are cast (CAST) and seen through (THIN), each made for one of them from its own uniforms
export function createPalms(renderer, mats) {
  const group = new THREE.Group(), thinScene = new THREE.Scene(), casts = [], list = []
  group.visible = false
  // their materials (to be compiled ahead), with nothing to draw yet
  function build() {
    if (list.length) return
    for (const o of PALMS) {
      const g = new THREE.BufferGeometry(), u = { uFoot: { value: new THREE.Vector4() }, uCrown: { value: new THREE.Vector4() }, uSee: { value: 0 }, uStem: { value: 1 } }
      const mk = (m) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; return q }
      const p = { ...o, foot: null, top: null, u, mesh: mk(mats.shown(u)), cast: mk(mats.cast(u)), thin: mk(mats.thin(u)), k: 0, on: false }
      group.add(p.mesh)
      thinScene.add(p.thin)
      casts.push(p.cast)
      list.push(p)
    }
  }
  // and themselves, once, when the Beach's land is set: they stand on it
  function plant() {
    build()
    for (const p of list) {
      if (p.top) continue
      const { g, foot, top } = buildPalm(p)
      p.mesh.geometry = p.cast.geometry = p.thin.geometry = g
      p.foot = foot
      p.top = top
      p.u.uFoot.value.set(...foot, (p.seed * 0.618) % 1)
      p.u.uCrown.value.set(...top, p.L)
    }
  }
  const _v = new THREE.Vector3()
  // Each frame, seen by cam: which stand there at all (amount: 0 none .. 1 all of them), and which of them in front of the middle of the view
  function update(amount, cam) {
    group.visible = amount > 0 && !!list[0]?.top
    if (!group.visible) return
    const n = Math.round(amount * list.length), { x, z } = cam.position, far = Math.max(x * x + z * z, 1e-6)
    list.forEach((p, i) => {
      p.on = i < n
      p.k = 1 - smooth(SEE.near, SEE.far, ((x - p.top[0]) * x + (z - p.top[2]) * z) / far)
      p.u.uSee.value = p.k
      _v.set(...p.top).project(cam)
      p.u.uStem.value = lerp(1, smooth(SEE.clear, SEE.whole, Math.hypot((_v.x * cam.aspect) / SEE.wide, _v.y)), p.k)
      p.mesh.visible = p.on && p.k <= 0
      p.thin.visible = p.on && p.k > 0
      p.cast.visible = p.on
    })
  }
  // (the water mirrors them all, and what is seen through too)
  function mirrored(yes) { for (const p of list) p.mesh.visible = p.on && (yes || p.k <= 0) }
  // Those in front, into target, for main.js to lay over the picture. False: there is none in view
  const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _ball = new THREE.Sphere(), _was = new THREE.Color()
  function front(target, cam) {
    if (!group.visible) return false
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    const seen = list.some((p) => p.thin.visible && (_ball.center.set(p.top[0], p.top[1] - 0.4 * p.H, p.top[2]), (_ball.radius = p.L * 1.15), _f.intersectsSphere(_ball)))
    if (!seen) return false
    const a = renderer.getClearAlpha()
    renderer.getClearColor(_was)
    renderer.setClearColor(0, 0)
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(thinScene, cam)
    renderer.setClearColor(_was, a)
    return true
  }
  return { group, casts, list, thinScene, build, plant, update, mirrored, front }
}
