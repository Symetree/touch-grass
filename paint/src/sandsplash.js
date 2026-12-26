// The sand a stroke or a tap throws up on the Dunes, and the snow on the Snowfield (at the end).
//
// Struck, dry sand splashes much as water does: the blow drives a thin curtain of grains out of the hole, up and
// outward all round it in a widening ring, which breaks into fine streams as it opens; and since nothing holds the
// grains together, each then only flies its own arc and drops. So there are three things here: the curtain's streams
// (each the grains that left one spot together, drawn out in a line because some left faster than others), loose
// grains among and ahead of them, and a little dust that hangs when the rest has fallen. Wet sand sticks: it comes
// up lower, in fewer and coarser crumbs, with no dust.
//
// Snow (emitSnow) does not splash like that: most of it packs down where it is. What flies is powder, driven out low
// all round as the air is pressed from under the blow, which billows, hangs a second or two and drifts off on the wind;
// loose crystals, which the air stops at once and which sink out of it slowly; and a few lumps broken off the rim, which
// tumble out and lie on the snow a while.
//
// As in splash.js, all of a flight is known as it starts: it is written once, and the shader (sandVert) flies it.
import * as THREE from 'three'

const G = 9.81
const REST = 0.35, LIES = 2.4 // (s a grain, and a lump of snow, is still seen where it fell: sandVert's)
export function createSandSplash(material, terrainHeight, max = 16000) {
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  geo.setIndex([0, 1, 2, 2, 1, 3])
  const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)
  // where from, when; its velocity, how long it flies (s); what it is (0 a grain, 1 a stream, 2 dust), its size (m), a number of its own, how wet
  const iA = attr(), iB = attr(), iC = attr(), all = [iA, iB, iC]
  geo.setAttribute('iA', iA)
  geo.setAttribute('iB', iB)
  geo.setAttribute('iC', iC)
  geo.instanceCount = 0
  const mesh = new THREE.Mesh(geo, material)
  mesh.frustumCulled = false
  mesh.visible = false
  let head = 0, until = -Infinity
  const rnd = Math.random

  function put(kind, x, y, z, vx, vy, vz, size, t, wet) {
    // (till it meets the land where it comes down)
    let T = (2 * vy) / G
    if (kind < 2) T = (vy + Math.sqrt(Math.max(vy * vy + 2 * G * (y - terrainHeight(x + vx * T, z + vz * T)), 0))) / G
    else T = 0.9 + 0.8 * rnd()
    add(kind, x, y, z, vx, vy, vz, T, size, t, wet)
  }
  function add(kind, x, y, z, vx, vy, vz, T, size, t, wet) {
    const i = head
    head = (head + 1) % max // (full: the oldest make way)
    iA.setXYZW(i, x, y, z, t)
    iB.setXYZW(i, vx, vy, vz, T)
    iC.setXYZW(i, kind, size, rnd(), wet)
    for (const a of all) { a.addUpdateRange(i * 4, 4); a.needsUpdate = true }
    geo.instanceCount = Math.max(geo.instanceCount, i + 1)
    until = Math.max(until, t + T + (kind === 3 ? LIES : REST))
  }
  // sand thrown up at (x, z), R across, along (dx, dz), or all round if that is 0 (a tap); e: how hard (1 a brisk
  // stroke); k: how much of it; wet: 0 dry .. 1 soaked; t: now; of(x, z): on the Exotic Dunes, how much of what lies there is
  // the mineral (its shader reads that in place of the wet)
  function emit(x, z, R, dx, dz, e, k, wet, t, of = null, over = terrainHeight) {
    for (const a of all) if (a.updateRanges.length > max) a.clearUpdateRanges() // (nothing drawn for long: send it whole)
    const tap = !dx && !dz, y = over(x, z), a0 = rnd() * 6.283, dry = 1 - wet
    // (off a slope it is thrown square to it, so out over the lower side)
    const E = 0.4, slope = (d) => Math.max(-1, Math.min(1, d / (2 * E))), lx = slope(over(x - E, z) - over(x + E, z)), lz = slope(over(x, z - E) - over(x, z + E))
    const hard = Math.sqrt(e) * (1 - 0.38 * wet)
    // the way out at a spot along the curtain (u 0..1), where it leaves from and how fast. A stroke throws it off its
    // front and sides, and onward; a tap all round, a little more to one side, as no blow is quite square
    const way = (u, side) => {
      const a = tap ? a0 + u * 6.283 : side * (0.15 + 1.35 * u), c = Math.cos(a), s = Math.sin(a)
      return tap ? [c, s, 1 + 0.22 * Math.cos(a - a0 * 3)] : [dx * c - dz * s, dz * c + dx * s, 1 - 0.35 * u]
    }
    const throwOne = (kind, u, side, fast, size, spread, late) => {
      const [cx, cz, more] = way(u, side), r = R * (kind === 1 ? 0.85 + 0.25 * rnd() : 0.45 + 0.5 * rnd()), v = fast * hard * more
      const out = (tap ? 0.7 : 0.65) * v, w = spread * (rnd() - 0.5) * v, f = tap ? 0 : 0.55 * e
      const px = x + cx * r, pz = z + cz * r
      // (the curtain stands on the hole's rim)
      put(kind, px, kind === 1 ? over(px, pz) - 0.03 : y * 0.3 + 0.7 * over(px, pz), pz, cx * out - cz * w + dx * f + lx * 1.6 * v, 2.5 * v, cz * out + cx * w + dz * f + lz * 1.6 * v, size, t + late, of ? of(px, pz) : wet)
    }
    const streams = Math.round((tap ? 120 : 22) * k * (1 - 0.45 * wet))
    for (let i = 0; i < streams; i++) throwOne(1, tap ? (i + rnd()) / streams : Math.sqrt(rnd()), rnd() < 0.5 ? -1 : 1, 0.8 + 0.32 * rnd(), R * (tap ? 0.09 + 0.13 * rnd() : 0.07 + 0.09 * rnd()), 0.25, 0.03 * rnd())
    // (most of the grains low and slow, a few flung far ahead)
    const grains = Math.round((tap ? 2600 : 330) * k * (0.3 + 0.7 * dry))
    for (let i = 0; i < grains; i++) {
      const q = rnd(), big = rnd()
      throwOne(0, tap ? rnd() : Math.sqrt(rnd()), rnd() < 0.5 ? -1 : 1, 0.4 + 0.95 * q + (big > 0.93 ? 0.4 * rnd() : 0), (0.002 + 0.0024 * rnd() + (big > 0.95 ? 0.003 : 0)) * (1 + 1.1 * wet * rnd()), 0.7, 0.05 * rnd())
    }
    const dust = Math.floor((tap ? 9 : 1.1) * k * dry * dry + rnd())
    for (let i = 0; i < dust; i++) throwOne(2, rnd(), rnd() < 0.5 ? -1 : 1, 0.25 + 0.3 * rnd(), R * (0.28 + 0.25 * rnd()), 0.6, 0.04 * rnd())
  }
  // snow, as emit. over(x, z): how high what it lies on is there (the land, or a rock on it)
  function emitSnow(x, z, R, dx, dz, e, k, _, t, over = terrainHeight) {
    for (const a of all) if (a.updateRanges.length > max) a.clearUpdateRanges()
    const tap = !dx && !dz, hard = Math.sqrt(e), a0 = rnd() * 6.283
    // (a stroke throws it off to both sides, and a little back over the path; a tap all round)
    const one = (kind, r0, r1, out, up, size, life) => {
      const side = rnd() < 0.5 ? -1 : 1, a = tap ? a0 + rnd() * 6.283 : side * (0.5 + 1.3 * rnd()), c = Math.cos(a), s = Math.sin(a)
      const cx = tap ? c : dx * c - dz * s, cz = tap ? s : dz * c + dx * s, r = R * (r0 + (r1 - r0) * rnd()), v = hard * out
      const px = x + cx * r, pz = z + cz * r, y = over(px, pz), vy = hard * up
      const vx = cx * v + dx * 0.35 * e, vz = cz * v + dz * 0.35 * e
      let T = life
      if (kind === 0) T = (vy / 0.8 + 1) * 0.24 + 0.03 // (till it has sunk back: sandVert's)
      else if (kind === 3) {
        T = (2 * vy) / G
        T = (vy + Math.sqrt(Math.max(vy * vy + 2 * G * (y - over(px + vx * T, pz + vz * T)), 0))) / G
      }
      add(kind, px, y, pz, vx, vy, vz, T, size, t + 0.03 * rnd(), 0)
    }
    const some = (n) => Math.floor(n * k + rnd())
    for (let i = some(tap ? 42 : 5); i > 0; i--) { const q = rnd(); one(2, 0.4, 1, 0.9 + 2.4 * q, 0.6 + 2.6 * rnd() * (1 - 0.6 * q), R * (0.26 + 0.34 * rnd()), 0.9 + 1.2 * rnd()) }
    for (let i = some(tap ? 700 : 95); i > 0; i--) { const q = rnd(); one(0, 0.5, 1.05, 0.8 + 3.2 * q, 0.8 + 3.4 * rnd() * (1 - 0.4 * q), 0.0016 + 0.0018 * rnd()) }
    for (let i = some(tap ? 20 : 1.8); i > 0; i--) { const q = rnd(); one(3, 0.9, 1.08, 0.35 + 0.8 * rnd(), 0.8 + 0.9 * rnd(), 0.012 + 0.03 * q * q) }
  }
  // whether any is still to be seen
  const active = (t) => t < until
  function clear() { geo.instanceCount = head = 0; until = -Infinity; mesh.visible = false }
  mesh.onAfterRender = () => { for (const a of all) a.clearUpdateRanges() }
  return { mesh, emit, emitSnow, active, clear }
}
