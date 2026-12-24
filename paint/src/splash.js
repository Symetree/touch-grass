// The splash of a stroke through water: the lip it pushes up, the drops that breaks into, and the small rings
// where they come down.
//
// Something drawn through water pushes up a thin sheet along its front and sides, which rises leaning outward,
// tears from its top edge and falls back, and as it tears it sheds drops: most fine, a few large. So there are two
// kinds of thing here, sheets and drops. A tap throws the sheets up all round (a crown), and a few drops straight up
// from its middle after them (the jet the hole throws up as it fills).
//
// Once thrown it all only falls, so all of its flight is known as it leaves: it is written once, when and from
// where and how fast, and the shader (splashVert in shaders.js) has it fly, land and ring the water. Nothing is
// done for it from frame to frame. Drawn over the water after its pass, with the rain, in the light of the hour
// (BEAD in shaders.js, which the rain's droplets take too).
import * as THREE from 'three'

const G = 9.81, RING = 0.75 // (s, a ring's life: RING_S in splashVert)
const WHITE = 10 // (a sheet this much wider than it is, is of foam: splashVert's)
export function createSplash(material, terrainHeight, max = 1200) {
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)
  // where from (x, z), when, a drop's radius (< 0: a sheet, its half width); its velocity, how long it flies (< 0: onto land)
  // and how high the water stood there
  const iA = attr(), iB = attr(), iL = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage)
  geo.setAttribute('iA', iA)
  geo.setAttribute('iB', iB)
  geo.setAttribute('iL', iL)
  geo.instanceCount = 0
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = false
  mesh.visible = false
  let head = 0, until = -Infinity
  const rnd = Math.random

  function drop(x, z, vx, vy, vz, r, t, level) {
    const T = (2 * vy) / G, i = head
    head = (head + 1) % max // (full: the oldest make way)
    iA.setXYZW(i, x, z, t, r)
    iB.setXYZW(i, vx, vy, vz, r < 0 || terrainHeight(x + vx * T, z + vz * T) < level - 0.004 ? T : -T)
    iL.setX(i, level)
    geo.instanceCount = Math.max(geo.instanceCount, i + 1)
    until = Math.max(until, t + T + RING)
    iA.needsUpdate = iB.needsUpdate = iL.needsUpdate = true
  }
  // water thrown up at (x, z), R across, along (dx, dz), or all round if that is 0 (a tap); e: how hard (1 a brisk
  // stroke); n: how many sheets, each with its drops; t: now; level: the water's
  function emit(x, z, R, dx, dz, e, n, t, level) {
    const tap = !dx && !dz, a0 = rnd() * 6.283
    for (let k = 0; k < n; k++) {
      // off the front quarters and the sides, few dead ahead, none behind
      const side = rnd() < 0.5 ? -1 : 1, a = tap ? a0 + ((k + 0.7 * rnd()) / n) * 6.283 : side * (0.35 + 1.15 * Math.sqrt(rnd()))
      const cx = tap ? Math.cos(a) : dx * Math.cos(a) - dz * Math.sin(a), cz = tap ? Math.sin(a) : dz * Math.cos(a) + dx * Math.sin(a)
      const r0 = R * (tap ? 0.35 : 0.72 + 0.2 * rnd()), out = (0.3 + 0.4 * rnd()) * e, up = (tap ? 1.15 + 0.35 * rnd() : 0.8 + 0.6 * rnd()) * Math.sqrt(e), fx = dx * 0.3 * e, fz = dz * 0.3 * e
      drop(x + cx * r0, z + cz * r0, cx * out + fx, up, cz * out + fz, -(tap ? R * 0.17 : 0.1 + 0.08 * rnd()), t, level)
      // its drops: off its top edge as it rises, spread along it, a little faster than it
      const m = 4 + Math.floor(rnd() * 5)
      for (let j = 0; j < m; j++) {
        const al = (rnd() - 0.5) * 0.2, v = 0.75 + 0.75 * rnd(), w = 0.6 * (rnd() - 0.5), big = rnd()
        drop(x + cx * r0 - cz * al, z + cz * r0 + cx * al, (cx - cz * w) * out * v * 1.25 + fx * v, up * (0.8 + 0.6 * rnd()), (cz + cx * w) * out * v * 1.25 + fz * v,
          0.003 + 0.004 * rnd() + (big > 0.86 ? 0.007 : 0), t + 0.02 + 0.05 * rnd(), level)
      }
    }
    if (tap) for (let j = 0; j < 4; j++) drop(x, z, 0.12 * (rnd() - 0.5), (1.3 + 0.35 * j) * Math.sqrt(e), 0.12 * (rnd() - 0.5), 0.012 - 0.002 * j, t + 0.09, level)
  }
  // a wave going up against a boulder at (x, z), R m across from its middle, from the side (ox, oz): a fan of sheets up that face of it, their
  // tops falling back with it, and drops off them. e: how hard
  function burst(x, z, R, ox, oz, e, t, level) {
    const n = Math.round(2 + 6 * Math.min(e, 1.3))
    for (let k = 0; k < n; k++) {
      const a = (rnd() + rnd() - 1) * 1.35, c = Math.cos(a), s = Math.sin(a), cx = ox * c - oz * s, cz = oz * c + ox * s, late = 0.1 * (1 - c) + 0.12 * rnd()
      const up = (1.5 + 1.5 * rnd()) * Math.sqrt(e) * (0.5 + 0.5 * c), out = 0.12 + 0.3 * rnd(), px = x + cx * R, pz = z + cz * R
      drop(px, pz, cx * out, up, cz * out, -WHITE - (0.16 + 0.14 * rnd()) * (0.6 + R), t + late, level) // (beaten white, all air)
      for (let j = 3 + Math.floor(rnd() * 5); j > 0; j--) {
        const al = (rnd() - 0.5) * 0.34, v = 0.7 + 0.8 * rnd(), w = rnd() - 0.5, big = rnd()
        drop(px - cz * al, pz + cx * al, (cx - cz * w) * out * v * 1.8, up * (0.8 + 0.4 * rnd()), (cz + cx * w) * out * v * 1.8, 0.004 + 0.005 * rnd() + (big > 0.8 ? 0.007 : 0), t + late + 0.05 * rnd(), level)
      }
    }
  }
  // whether any is still to be seen
  function update(t) { mesh.visible = t < until }
  function clear() { geo.instanceCount = head = 0; until = -Infinity; mesh.visible = false }
  return { mesh, emit, burst, update, clear }
}
