// The splash of a stroke through water: the lip it pushes up, the drops that breaks into, and the small rings
// where they come down. And at the end that of a wave against a boulder (createPlumes).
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
export function createSplash(material, terrainHeight, max = 3000) {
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

  // (few: over the Exotic Beach's dark deep the fine drops would be white dots, and the rings bubbles: so but a drop or two there, and no rings, as its foam shows where
  // it was stirred)
  function drop(x, z, vx, vy, vz, r, t, level, few) {
    const T = (2 * vy) / G, i = head
    head = (head + 1) % max // (full: the oldest make way)
    iA.setXYZW(i, x, z, t, r)
    iB.setXYZW(i, vx, vy, vz, r < 0 || (!few && terrainHeight(x + vx * T, z + vz * T) < level - 0.004) ? T : -T)
    iL.setX(i, level)
    geo.instanceCount = Math.max(geo.instanceCount, i + 1)
    until = Math.max(until, t + T + RING)
    iA.needsUpdate = iB.needsUpdate = iL.needsUpdate = true
  }
  // water thrown up at (x, z), R across, along (dx, dz), or all round if that is 0 (a tap); e: how hard (1 a brisk
  // stroke); n: how many sheets, each with its drops; t: now; level: the water's
  function emit(x, z, R, dx, dz, e, n, t, level, few = false) {
    const tap = !dx && !dz, a0 = rnd() * 6.283
    for (let k = 0; k < n; k++) {
      // off the front quarters and the sides, few dead ahead, none behind
      const side = rnd() < 0.5 ? -1 : 1, a = tap ? a0 + ((k + 0.7 * rnd()) / n) * 6.283 : side * (0.35 + 1.15 * Math.sqrt(rnd()))
      const cx = tap ? Math.cos(a) : dx * Math.cos(a) - dz * Math.sin(a), cz = tap ? Math.sin(a) : dz * Math.cos(a) + dx * Math.sin(a)
      const r0 = R * (tap ? 0.35 : 0.72 + 0.2 * rnd()), out = (0.3 + 0.4 * rnd()) * e, up = (tap ? 1.15 + 0.35 * rnd() : 0.8 + 0.6 * rnd()) * Math.sqrt(e), fx = dx * 0.3 * e, fz = dz * 0.3 * e
      drop(x + cx * r0, z + cz * r0, cx * out + fx, up, cz * out + fz, -(tap ? R * 0.17 : 0.1 + 0.08 * rnd()), t, level)
      // its drops: off its top edge as it rises, spread along it, a little faster than it
      const m = few ? Math.floor(rnd() * 2.4) : 4 + Math.floor(rnd() * 5)
      for (let j = 0; j < m; j++) {
        const al = (rnd() - 0.5) * 0.2, v = 0.75 + 0.75 * rnd(), w = 0.6 * (rnd() - 0.5), big = rnd()
        drop(x + cx * r0 - cz * al, z + cz * r0 + cx * al, (cx - cz * w) * out * v * 1.25 + fx * v, up * (0.8 + 0.6 * rnd()), (cz + cx * w) * out * v * 1.25 + fz * v,
          0.003 + 0.004 * rnd() + (big > 0.86 ? 0.007 : 0), t + 0.02 + 0.05 * rnd(), level, few)
      }
    }
    if (tap) for (let j = 0; j < 4; j++) drop(x, z, 0.12 * (rnd() - 0.5), (1.3 + 0.35 * j) * Math.sqrt(e), 0.12 * (rnd() - 0.5), 0.012 - 0.002 * j, t + 0.09, level, few)
  }
  // the drops off a wave's splash against a boulder at (x, z), R m across from its middle, on the side (ox, oz) it came from; V: how fast its fastest
  // go (createPlumes has the body of it)
  function shed(x, z, R, ox, oz, V, t, level, few = false) {
    for (let k = Math.round((14 + 26 * Math.min(V / 4, 1.5)) * (few ? 0.6 : 1)); k > 0; k--) {
      const a = (rnd() + rnd() - 1) * 1.5, c = Math.cos(a), s = Math.sin(a), cx = ox * c - oz * s, cz = oz * c + ox * s, up = V * (0.55 + 0.5 * rnd()) * (0.6 + 0.4 * c), out = 0.25 + 0.75 * rnd(), w = rnd() - 0.5, big = rnd()
      drop(x + cx * R, z + cz * R, (cx - cz * w) * out, up, (cz + cx * w) * out, 0.004 + 0.005 * rnd() + (big > 0.85 ? 0.006 : 0), t + 0.02 + 0.16 * rnd(), level, few)
    }
  }
  // whether any is still to be seen
  function update(t) { mesh.visible = t < until }
  function clear() { geo.instanceCount = head = 0; until = -Infinity; mesh.visible = false }
  return { mesh, emit, shed, update, clear }
}

// A wave's splash against a boulder: the body of white water it throws up, a few of them one after another (plumeVert, plumeFrag in shaders.js),
// each in a box of its own that is looked through. Written once as it is thrown, as the drops are
export function createPlumes(material, max = 96) {
  const geo = new THREE.InstancedBufferGeometry(), box = new THREE.BoxGeometry(2, 2, 2)
  geo.setAttribute('position', box.getAttribute('position'))
  geo.setIndex(box.getIndex())
  const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage), iP = attr(4), iQ = attr(4), iR = attr(2)
  for (const [n, a] of [['iP', iP], ['iQ', iQ], ['iR', iR]]) geo.setAttribute(n, a)
  geo.instanceCount = 0
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = mesh.visible = false
  mesh.renderOrder = -1 // (under the drops)
  let head = 0, until = -Infinity
  // at (x, z), R m across from its middle, on the side (ox, oz) the wave came from; V m/s the fastest, round m radians of it to either side
  function plume(x, z, R, ox, oz, V, round, t, level) {
    const i = head
    head = (head + 1) % max
    iP.setXYZW(i, x, z, R, level)
    iQ.setXYZW(i, ox, oz, t, V)
    iR.setXY(i, Math.random(), round)
    geo.instanceCount = Math.max(geo.instanceCount, i + 1)
    until = Math.max(until, t + (2 * V) / G)
    iP.needsUpdate = iQ.needsUpdate = iR.needsUpdate = true
  }
  // a broad skirt round that face of it, then its tall middle as the water piles in behind
  function burst(x, z, R, ox, oz, V, t, level) {
    const tilt = (a) => [ox * Math.cos(a) - oz * Math.sin(a), oz * Math.cos(a) + ox * Math.sin(a)], r = () => Math.random() - 0.5
    plume(x, z, R, ox, oz, 0.68 * V, 1.9, t, level)
    plume(x, z, R, ...tilt(0.5 * r()), 0.92 * V, 1.15, t + 0.07, level)
    plume(x, z, R, ...tilt(0.9 * r()), V, 0.7, t + 0.13 + 0.06 * Math.random(), level)
  }
  // a wave's against a long edge, at the foot of the Exotic Beach's columns: a row of small ones along it, m to either side, highest about the middle and no
  // two alike (one broad one would stand as a ring with nothing in it). (ox, oz): the way to the sea
  function curtain(x, z, m, ox, oz, V, t, level) {
    const n = Math.max(3, Math.round((2 * m) / 0.3))
    for (let k = 0; k < n; k++) {
      const s = ((k + 0.5 + 0.6 * (Math.random() - 0.5)) / n) * 2 - 1, a = 0.7 * (Math.random() - 0.5) + 0.35 * s, R = 0.13 + 0.1 * Math.random()
      const cx = ox * Math.cos(a) - oz * Math.sin(a), cz = oz * Math.cos(a) + ox * Math.sin(a)
      plume(x - oz * s * m - ox * R, z + ox * s * m - oz * R, R, cx, cz, V * (1 - 0.5 * s * s) * (0.62 + 0.42 * Math.random()), 1.5, t + 0.16 * Math.abs(s) + 0.1 * Math.random(), level)
    }
  }
  return { mesh, burst, curtain, update: (t) => { mesh.visible = t < until }, clear: () => { geo.instanceCount = head = 0; until = -Infinity; mesh.visible = false } }
}
