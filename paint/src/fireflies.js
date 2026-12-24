// The Meadow's fireflies: big dippers (Photinus pyralis), a hundred or two over the grass round the focus, each living its
// own evening. (What is known of the real ones, and where from: README, Fireflies.)
//
// The males fly low over the grass, dark but for one slow flash every 5-7 s. Before it a male sinks to the tops of
// the grass, and he lights as he climbs again: a J of light. The females sit near the tips of the blades. One who sees a flash close by
// may answer, dimmer, a second or two later; he turns and comes to her, flash by flash, and settles beside her.
// They keep their distance from each other, drift with the wind and fly lower in it, go down into the grass as rain starts and come up
// again as it dries, shy from the cursor, and start up, dark, from under the mower.
//
// All of it is stepped here, and only those alight are drawn: each a soft glow (fireflyVert) and a pool of light
// (flyLightVert), added into one small picture of the land that everything growing there looks up (flyLight in shaders.js).
import * as THREE from 'three'

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const FLY_R = 10.5 // how far from the focus they keep (m)
const MALES = 330, N = 420
const RISE = 0.17, HOLD = 0.36, GONE = 1.05 // a flash (s): it is up by RISE, starts to fade at HOLD (about 3/4 s between half lit and half gone)
const flash = (a) => (a < 0 || a >= GONE ? 0 : smooth(0, RISE, a) * (1 - smooth(HOLD, GONE, a)))
const LOOK = 0.35 // how often each looks at how tall the grass under it stands (s)

// under(x, z, o): what is there (main.js underAt: o.h, how tall the grass stands)
export function createFireflies(glow, light, { under, ground }) {
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage)
  // where it is (m), how bright; how warm its light, its size (x), how high over the ground it is (m), -
  const aAt = attr(), aHow = attr()
  geo.setAttribute('aAt', aAt)
  geo.setAttribute('aHow', aHow)
  geo.instanceCount = 0
  const mesh = new THREE.Mesh(geo, glow), pool = new THREE.Mesh(geo, light)
  mesh.frustumCulled = pool.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 2
  const scene = new THREE.Scene()
  scene.add(pool)

  let seed = 4421
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const between = (a, b) => a + (b - a) * rnd()
  const flies = [], o = {}
  let at = null, share = 0, turn = 0 // (the clock it was last stepped to; how many were out then)

  function scatter(cx, cz, n) {
    flies.length = 0
    for (let i = 0; i < N; i++) {
      const her = i >= MALES
      const f = {
        her, x: cx + between(-FLY_R, FLY_R), z: cz + between(-FLY_R, FLY_R), y: 0.3, vx: 0, vz: 0,
        head: between(0, 6.283), pace: between(0.24, 0.46), turn: 0,
        rank: rnd(), warm: rnd(), size: her ? 0.8 : between(0.85, 1.12),
        beat: between(5, 7), next: 0, lit: -1, from: 0, up: 0, // (its own pace; s to its next flash; s into this one, < 0: dark)
        low: between(0.04, 0.16), high: between(0.24, 0.55), // over the grass: where a flash starts, where it flies
        grass: 0.4, look: rnd() * LOOK, sits: her, rest: 0, shy: 0, dim: 1, mate: null, tries: 0, reply: -1,
      }
      f.next = between(0, f.beat)
      under(f.x, f.z, o)
      f.grass = o.h
      if (!her && f.rank < n) f.y = f.grass + f.high
      else { f.sits = true; f.y = f.grass * 0.85 }
      flies.push(f)
    }
  }

  const seat = (f) => Math.max(0.05, f.grass * (0.78 + 0.16 * f.warm)) // near the tip of a blade
  function step(dt, w) {
    turn = (turn + 1) % 4
    for (let i = 0; i < N; i++) {
      const f = flies[i], out = f.rank < w.n
      if ((f.look -= dt) <= 0) { f.look = LOOK; under(f.x, f.z, o); f.goal = o.h }
      if (f.goal !== undefined) f.grass += (f.goal - f.grass) * Math.min(1, dt * 4)
      f.shy = Math.max(0, f.shy - dt)
      f.dim += ((f.shy > 0 || (f.sits && !out) ? 0 : 1) - f.dim) * Math.min(1, dt * 9)
      if (f.lit >= 0 && (f.lit += dt * (f.her ? 0.8 : 1)) >= GONE) f.lit = -1
      // the cursor: those on the wing veer off from it, those sitting by it stay dark
      const cx = f.x - w.x, cz = f.z - w.z, cd = Math.hypot(cx, cz), near = w.k * (1 - smooth(0.35, f.sits ? 0.6 : 1.1, cd))
      if (f.sits) {
        if (near > 0.3) f.shy = Math.max(f.shy, 2.5)
        f.y += (seat(f) - f.y) * Math.min(1, dt * 3)
        if (f.her) {
          if (f.reply >= 0 && (f.reply -= dt) < 0 && out && f.shy <= 0) f.lit = 0
          f.rest -= dt
        } else if ((f.rest -= dt) <= 0 && out) {
          f.sits = false
          f.next = between(1.5, f.beat)
        }
        continue
      }

      // on the wing: it wanders, and heads for one who answered
      f.turn += (between(-1, 1) * 5 - f.turn * 1.2) * dt
      let want = f.head + f.turn * dt
      if (f.mate) {
        const dx = f.mate.x - f.x, dz = f.mate.z - f.z, d = Math.hypot(dx, dz)
        let a = Math.atan2(dz, dx) - f.head
        a -= Math.round(a / 6.283185) * 6.283185
        want += a * Math.min(1, dt * 2)
        if (d < 0.35 && f.lit < 0) { // (there: they sit together, dark, a while)
          Object.assign(f, { sits: true, rest: between(12, 30), mate: null })
          continue
        }
        if (d > 5 || f.tries > 5) f.mate = null
      }
      f.head = want
      f.next -= dt
      const settle = !out && f.lit < 0
      if (f.next <= 0 && f.lit < 0) {
        f.next = f.beat * w.slow * between(0.94, 1.06)
        if (out && f.shy <= 0 && f.dim > 0.8) {
          f.lit = 0
          f.from = f.y
          f.up = f.grass + f.high * w.lower - f.y
          f.tries++
          seen(f)
        }
      }
      // sinking for the next one it slows; then the J: on along the grass, and up
      const dive = f.lit < 0 && f.next < 1.3 && !settle, u = f.lit < 0 ? 0 : f.lit / GONE
      const v = f.lit >= 0 ? f.pace * (1.5 - 1.25 * smooth(0, 0.6, u)) : dive ? f.pace * 0.7 : f.pace
      let vx = Math.cos(f.head) * v, vz = Math.sin(f.head) * v
      if (near > 0) { vx += (cx / (cd + 1e-3)) * near * 1.3; vz += (cz / (cd + 1e-3)) * near * 1.3 }
      if (f.shy > 0) { vx *= 2.2; vz *= 2.2 }
      // they keep apart (a quarter of them look round each step)
      if (i % 4 === turn && !f.mate) for (const g of flies) {
        if (g === f || g.sits) continue
        const dx = f.x - g.x, dz = f.z - g.z, d2 = dx * dx + dz * dz
        if (d2 < 1.2 && d2 > 1e-6) { const d = Math.sqrt(d2); vx += (dx / d) * (1.1 - d) * 1.4; vz += (dz / d) * (1.1 - d) * 1.4 }
      }
      const ease = Math.min(1, dt * 3.5)
      f.vx += (vx - f.vx) * ease
      f.vz += (vz - f.vz) * ease
      f.x += (f.vx + w.wx) * dt
      f.z += (f.vz + w.wz) * dt
      if (f.lit >= 0) f.y = f.from + f.up * smooth(0.08, 1, u)
      else {
        const goal = settle ? seat(f) : f.grass + (dive ? f.low : f.high * w.lower) + 0.25 * near
        f.y += (goal - f.y) * Math.min(1, dt * (dive ? 2.8 : 1.5))
        if (settle && Math.abs(f.y - goal) < 0.05) { f.sits = true; f.rest = between(0, 3); f.mate = null }
      }
      // (the disc wraps round the focus, as the grass's tile does; at its edge they are dark)
      if (Math.abs(f.x - w.cx) > FLY_R) f.x -= Math.sign(f.x - w.cx) * 2 * FLY_R
      if (Math.abs(f.z - w.cz) > FLY_R) f.z -= Math.sign(f.z - w.cz) * 2 * FLY_R
    }
  }
  // a female near enough to see him flash may answer
  function seen(f) {
    if (f.mate) { if (f.mate.reply < 0 && rnd() < 0.85) f.mate.reply = between(1.3, 2.1); return }
    for (let i = MALES; i < N; i++) {
      const g = flies[i]
      if (g.rest > 0 || g.reply >= 0 || g.shy > 0 || Math.hypot(g.x - f.x, g.z - f.z) > 2.4 || rnd() > 0.35) continue
      g.reply = between(1.3, 2.1)
      g.rest = 45 // (she keeps to him a while)
      f.mate = g
      f.tries = 0
      return
    }
  }

  // t: the world's clock; w: { n: how many are out (0..1), cx, cz: the focus, x, z, k: the cursor and how much of it there is, wx, wz: how fast
  // the wind carries them (m/s), lower: how high they fly in it (x), slow: how much longer between flashes (x) }; rate: how
  // fast they live, beside the clock
  function update(t, w, rate = 1) {
    const d = at === null ? Infinity : t - at
    // (nothing to do; or the hour was set from the night to the day)
    if (w.n <= 0.001 && (share > 0.2 || (share <= 0.001 && !mesh.visible))) { mesh.visible = false; at = null; share = 0; return }
    if (d < 0 || d > 0.6 || !flies.length || (w.n > 0.2 && share < 0.01)) {
      // (the clock or the hour was set: as they would be by now)
      seed = 4421 + (Math.floor(Math.abs(t) * 10) % 100000)
      scatter(w.cx, w.cz, w.n)
      for (let i = 0; i < 160; i++) step(0.08, { ...w, k: 0 })
    } else if (d > 0) for (let left = d * rate; left > 1e-6; left -= 0.05) step(Math.min(left, 0.05), w)
    at = t
    share = w.n
    let n = 0, wing = false
    for (const f of flies) {
      if (!f.sits) wing = true
      let g = flash(f.lit) * f.dim * (f.her ? 0.5 : 1)
      if (g > 0) g *= 1 - smooth(0.84, 0.98, Math.hypot(f.x - w.cx, f.z - w.cz) / FLY_R)
      if (g < 0.004) continue
      aAt.setXYZW(n, f.x, ground(f.x, f.z) + f.y, f.z, g)
      aHow.setXYZW(n++, f.warm, f.size, f.y, 0)
    }
    geo.instanceCount = n
    aAt.needsUpdate = aHow.needsUpdate = true
    mesh.visible = n > 0
    if (w.n <= 0.001 && wing) share = 0.002 // (till the last of them is down)
  }
  // the mower comes by: whoever is there starts up and makes off, dark
  function startle(x, z, R) {
    for (const f of flies) {
      const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz)
      if (d > R + 0.5) continue
      f.shy = Math.max(f.shy, between(2, 4))
      f.reply = -1
      f.mate = null
      if (f.her) continue
      if (f.sits && share > f.rank) f.sits = false
      f.head = Math.atan2(dz, dx) + between(-0.5, 0.5)
    }
  }
  return { mesh, scene, update, startle, flies }
}
