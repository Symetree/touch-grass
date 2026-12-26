// What flies off the Volcano's magma and its fires, and the dust off its ash.
//
//   sparks   flung up where the crust gives, then borne on the hot air: they rise a metre or two, wander, go off on the wind
//            and cool from orange to a dull red. A few at a time: it is their coming and going that shows the heat
//   melt     thrown with them: heavy blobs that only fly their arc and drop back
//   flames   tongues of them over a tuft that burns (fires.js): each licks up, draws out to a point and is gone in half a second
//   smoke    off the tufts and what else chars: it rises, spreads and goes with the wind, lit from under by what it comes off
//   dust     what a stroke throws up out of the ash (what the wind drives along is in the air: airFrag)
//
// As in sandsplash.js all of a flight is known as it starts: it is written once, and the shader (emberVert) flies it. What
// glows is drawn apart from what doesn't, out of the same list: it lowers the scene's alpha as the magma does (so it lies in
// the glow), and smoke in front of either covers that again.
import * as THREE from 'three'
import { lavaC, lavaDC, lavaHW, lavaReach, lavaEdgeNow } from './fields.js'

export const KIND = { SPARK: 0, MELT: 1, FLAME: 2, SMOKE: 3, PUFF: 4 } // (emberVert's)
const FAR = 15 // how far off the focus they start (m): past that the blur has them
const lerp = (a, b, t) => a + (b - a) * t
// how each lies over the scene (premultiplied); the scene's alpha is 1 less what glows there
const over = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
export const GLOWING = { ...over, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }
export const SMOKY = { ...over, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, defines: { SMOKY: 1 } }

// ground(x, z): the land's height; tear(x, z, R, k): opens the magma's crust there (lava.js); popped(x, z, k): gas has broken
// through it there, k strong
export function createEmbers(glowing, smoky, { ground, tear, popped = () => {} }, max = 1536) {
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)
  // where from, when; how fast it leaves (m/s), how long it lasts (s); what it is, its size (m), a number of its own, how hot
  const iA = attr(), iB = attr(), iC = attr(), all = [iA, iB, iC]
  geo.setAttribute('iA', iA)
  geo.setAttribute('iB', iB)
  geo.setAttribute('iC', iC)
  geo.instanceCount = 0
  const smoke = new THREE.Mesh(geo, smoky), glow = new THREE.Mesh(geo, glowing)
  smoke.renderOrder = 3 // (after the land and what stands on it)
  glow.renderOrder = 4
  for (const m of [smoke, glow]) { m.frustumCulled = false; m.visible = false }
  glow.onAfterRender = () => { for (const a of all) a.clearUpdateRanges() }
  let head = 0
  const until = { glow: -Infinity, smoke: -Infinity }
  const rnd = Math.random

  function add(kind, x, y, z, vx, vy, vz, T, size, heat, t) {
    if (all[0].updateRanges.length > max) for (const a of all) a.clearUpdateRanges() // (nothing drawn for long: send it whole)
    const i = head
    head = (head + 1) % max // (full: the oldest make way)
    iA.setXYZW(i, x, y, z, t)
    iB.setXYZW(i, vx, vy, vz, T)
    iC.setXYZW(i, kind, size, rnd(), heat)
    for (const a of all) { a.addUpdateRange(i * 4, 4); a.needsUpdate = true }
    geo.instanceCount = Math.max(geo.instanceCount, i + 1)
    const of = kind < KIND.SMOKE ? 'glow' : 'smoke'
    until[of] = Math.max(until[of], t + T)
  }
  const some = (n) => Math.floor(n + rnd())
  // one spark from (x, y, z), flung up at about v m/s
  function spark(x, y, z, t, v = 1, hot = 0.74) {
    const a = rnd() * 6.283, out = v * (0.15 + 0.5 * rnd())
    add(KIND.SPARK, x, y, z, Math.cos(a) * out, v * (0.7 + 0.9 * rnd()), Math.sin(a) * out, lerp(1.3, 3.6, rnd() * rnd()), lerp(0.0065, 0.019, rnd() ** 3), hot * lerp(0.85, 1.1, rnd()), t)
  }
  // and a blob of melt, along (dx, dz) or anywhere
  function blob(x, y, z, t, v, dx = 0, dz = 0) {
    const a = rnd() * 6.283, out = v * (0.12 + 0.4 * rnd()), up = v * (0.65 + 0.7 * rnd())
    const vx = Math.cos(a) * out + dx * v * 0.45, vz = Math.sin(a) * out + dz * v * 0.45
    // (till it is back down on what lies there)
    let T = (2 * up) / 9.81
    T = (up + Math.sqrt(Math.max(up * up + 19.62 * (y - Math.max(ground(x + vx * T, z + vz * T), 0)), 0))) / 9.81
    add(KIND.MELT, x, y, z, vx, up, vz, T, lerp(0.008, 0.021, rnd() * rnd()), lerp(0.74, 0.92, rnd()), t)
  }

  // ---- off the magma, by itself ---------------------------------------------------------------------------
  // Now and then gas breaks through the crust: it cracks there and glows, with a few sparks and a blob or two. And
  // single sparks come up from wherever it runs open: along its banks above all
  let pops = 0.5, strays = 0.3
  function step(dt, t, w) { // w: x, z the focus; sparks: how many (1 a middling day's)
    if (w.sparks > 0) {
      for (pops -= dt * 0.85 * w.sparks; pops < 0; pops += 0.4 + 1.3 * rnd()) {
        const [x, z] = spot(w, 0.35)
        pop(x, z, t, lerp(0.6, 1.25, rnd()))
      }
      for (strays -= dt * 4.7 * w.sparks; strays < 0; strays += 0.35 + 1.3 * rnd()) {
        const [x, z] = spot(w, 0.86)
        spark(x, ground(x, z) + 0.02, z, t + 0.2 * rnd(), 0.5, 0.7)
      }
    }
  }
  // somewhere on the magma near the focus; side: how much of it lies by the banks (0..1)
  function spot(w, side) {
    const x = w.x + (rnd() + rnd() - 1) * FAR, dc = lavaDC(x), il = 1 / Math.sqrt(1 + dc * dc)
    const s = rnd() < 0.5 ? -1 : 1, hw = lavaHW(x), wide = hw + lavaReach(x - dc * il * s * hw, lavaC(x) + il * s * hw) // (wider when it has risen)
    const ac = wide * s * (rnd() < side ? 0.78 + 0.16 * rnd() : 0.8 * rnd())
    return [x - dc * il * ac, lavaC(x) + il * ac]
  }
  function pop(x, z, t, k) {
    const y = ground(x, z)
    tear(x, z, 0.16 + 0.14 * k, 0.17 + 0.07 * k)
    popped(x, z, k)
    for (let i = some(4 * k); i > 0; i--) spark(x + (rnd() - 0.5) * 0.1, y + 0.02, z + (rnd() - 0.5) * 0.1, t + 0.35 * rnd() * rnd(), 0.9 + 0.9 * k)
    for (let i = some(1.7 * k); i > 0; i--) blob(x + (rnd() - 0.5) * 0.06, y + 0.01, z + (rnd() - 0.5) * 0.06, t + 0.06 * rnd(), 1 + 0.9 * k)
  }
  // ---- by hand ----------------------------------------------------------------------------------------------
  // a stroke tears the crust at (x, z), R across, going (dx, dz) (0, 0: a tap); hard: 1 a brisk one
  function splash(x, z, dx, dz, R, hard, t) {
    const tap = !dx && !dz
    for (let i = some((tap ? 13 : 2.6) * hard); i > 0; i--) {
      const a = rnd() * 6.283, r = R * (0.2 + 0.7 * rnd()), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
      if (lavaEdgeNow(px, pz) < -0.04) blob(px, ground(px, pz) + 0.01, pz, t + 0.05 * rnd(), lerp(1.1, 2.3, rnd()) * Math.sqrt(hard), dx, dz)
    }
    for (let i = some((tap ? 12 : 2.2) * hard); i > 0; i--) {
      const a = rnd() * 6.283, r = R * rnd(), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
      if (lavaEdgeNow(px, pz) < -0.02) spark(px, ground(px, pz) + 0.02, pz, t + 0.25 * rnd(), 1.1 + 0.8 * hard)
    }
  }
  // a cutting has come down on the magma at (x, y, z). (Many come together: only some of them show it)
  let busy = 0, was = 0
  function burn(x, y, z, t) {
    busy = Math.max(0, busy - (t - was) * 26) + 1
    was = t
    if (rnd() * busy < 4) spark(x, y + 0.02, z, t + 0.25 + 0.4 * rnd(), 0.55, 0.72)
    if (rnd() * busy < 0.7) add(KIND.SMOKE, x, y + 0.03, z, 0, 0.1, 0, lerp(1.1, 2, rnd()), lerp(0.035, 0.07, rnd()), 0, t + 0.3)
  }
  // a stroke through the ash (or a tap on it) throws up dust: out to both sides of it, a little on along its way. of(x, z): how
  // much there is to throw up there (on the Exotic Dunes, of the mineral; else what isn't magma is ash)
  function puff(x, z, R, dx, dz, hard, k, t, of = null, over = ground) {
    const tap = !dx && !dz
    for (let i = some((tap ? 14 : 2.6) * k); i > 0; i--) {
      const side = rnd() < 0.5 ? -1 : 1, a = tap ? rnd() * 6.283 : side * (0.45 + 1.2 * rnd()), c = Math.cos(a), s = Math.sin(a)
      const cx = tap ? c : dx * c - dz * s, cz = tap ? s : dz * c + dx * s, r = R * (0.35 + 0.6 * rnd()), v = (0.5 + 1.5 * rnd()) * Math.sqrt(hard)
      const px = x + cx * r, pz = z + cz * r
      const own = of ? of(px, pz) : 0
      if (of ? own < 0.15 : lavaEdgeNow(px, pz) < 0.05) continue
      add(KIND.PUFF, px, over(px, pz), pz, cx * v + dx * 0.4 * hard, v * (0.3 + 0.4 * rnd()), cz * v + dz * 0.4 * hard, of ? lerp(1.8, 4, rnd()) : lerp(1.3, 3, rnd()), R * lerp(0.4, 0.85, rnd()), own, t + 0.03 * rnd())
    }
  }

  function update(t) {
    glow.visible = t < until.glow
    smoke.visible = t < until.smoke
  }
  function clear() { geo.instanceCount = head = 0; until.glow = until.smoke = -Infinity; glow.visible = smoke.visible = false }
  return { smoke, glow, add, spark, blob, pop, splash, burn, puff, step, update, clear, get count() { return geo.instanceCount } }
}
