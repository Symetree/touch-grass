import * as THREE from 'three'
import { fallTile, billowTile } from './whitewater.js'
import { createVapour, WIDE } from './vapour.js'
import { bodyVert, bodyFrag, surgeVert, surgeFrag, burstVert, burstFrag, mistVert, mistFrag, hazeFrag, bankFrag, veilFrag, sprayVert, sprayFrag } from './fallshaders.js'

// The Rocky Falls' falling water: the river's own, over the rim, with those of its arms and of the streams beside it; all those from pool to pool further down (cascade.js); what they throw up where they come down;
// the spray that stands over that and drifts off with the wind, and the bow in it when the sun is behind whoever looks.
//
// A fall is a body of water, with a front, two sides and a back, that hangs from the very edge its pool ends in (lip), laid along the way the water takes: out at the speed it leaves the edge, held back by the air, and down
// faster and faster. It swells as it takes in air. What it bunches into stands out of it, is lit and has its own shade, and goes by when that water left the edge (relief, in fallshaders.js): so it falls as water does, and
// breaks into lesser pieces as it goes. The same clock runs on where it comes down. There the pool itself surges: it wells up along the foot of the fall and runs outward in low swells, one for each head of
// water that lands, white on their crowns and turquoise between them (surgeVert); all along that line water is thrown up, low and torn, and is down again within a second (burstVert); one low bank of mist lies along the
// feet of them all (hazeFrag); and the foam that is left drifts off on the current (drift.js). On the lowest pool, where the greatest come down, there is more of it: mist comes off every head that lands and rolls out over the
// water (vapour.js, bankFrag), and a veil of fine spray stands before their feet, so that one does not see where they end (veilFrag).
// The falls and what surges are solid, and drawn with the land (solid); all the rest is soft, and laid over the picture after the water has been (render, in main.js).

const STEP = 0.13 // along an edge (m)
const G = 5.4, DRAG = 0.55 // (m/s2, 1/s: falling water breaks up, and the air holds it)
const WIND = [Math.cos((25 * Math.PI) / 180), Math.sin((25 * Math.PI) / 180)] // (as P.wind.dirDeg)
const TURN = 7, BEND = 0.35 // (the points round each of its sides; how far round those count, m for each radian)

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
// how long water takes down (s), and how far out it has come by then (m)
const timeOf = (f) => Math.sqrt((2 * f.drop) / G) * 1.05, outOf = (f, v = f.v) => (v * (1 - Math.exp(-DRAG * timeOf(f)))) / DRAG

export function createFalls(mat, own, pool, renderer) {
  const scene = new THREE.Scene(), solid = new THREE.Group()
  const FU = { uTile: { value: null }, uBillow: { value: null }, uLow: { value: null }, uFallK: { value: new THREE.Vector4(1, 0, G, DRAG) }, uFallW: { value: new THREE.Vector4(1, WIND[0], WIND[1], 0) }, uFloor: { value: 0 }, uSpray: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uSprayS: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uSprayK: { value: new THREE.Vector4(1, 0, 0, 0) }, uBow: { value: new THREE.Vector4(0, 0, 0, 1) } }
  const foot = new THREE.Vector3()
  const firm = { defines: { ABYSS: 1 }, side: THREE.DoubleSide, alphaToCoverage: true }
  const soft = { defines: { ABYSS: 1 }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
  const all = { ...own, ...FU, uLowS: pool.uLowS }
  const vapour = createVapour(renderer, pool, FU), misty = { ...all, uMist: vapour.out, uBank: { value: new THREE.Vector4() } }
  const bodyMat = mat(bodyVert, bodyFrag, firm, all), burstMat = mat(burstVert, burstFrag, soft, misty), mistMat = mat(mistVert, mistFrag, soft, all)
  const surgeMat = mat(surgeVert, surgeFrag, { side: THREE.DoubleSide, defines: { ABYSS: 1, STONY: 1 } }, { ...own, ...pool, uTile: FU.uTile, uFallK: FU.uFallK })
  const spray = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat(sprayVert, sprayFrag, { ...soft, side: THREE.BackSide }, all))
  const hazy = new THREE.DataTexture(new Uint16Array(4 * 256 * 256), 256, 256, THREE.RGBAFormat, THREE.HalfFloatType)
  hazy.minFilter = THREE.LinearMipmapLinearFilter; hazy.magFilter = THREE.LinearFilter; hazy.generateMipmaps = true
  const haze = new THREE.Mesh(spray.geometry, mat(sprayVert, hazeFrag, { ...soft, side: THREE.BackSide }, { ...all, uHaze: { value: hazy } }))
  haze.frustumCulled = false
  haze.renderOrder = -1 // (what is thrown up stands before it)
  scene.add(haze)
  // (the mist on the lowest pool: what is thrown up stands out of it)
  const bank = new THREE.Mesh(spray.geometry, mat(sprayVert, bankFrag, { ...soft, side: THREE.BackSide }, misty))
  // (and the veil before their feet, over all that: it is meant to hide a little of it)
  const fine = new THREE.DataTexture(new Uint16Array(2 * 192 * 192), 192, 192, THREE.RGFormat, THREE.HalfFloatType)
  fine.minFilter = fine.magFilter = THREE.LinearFilter
  const veil = new THREE.Mesh(spray.geometry, mat(sprayVert, veilFrag, { ...soft, side: THREE.BackSide }, { ...misty, uVeil: { value: fine } }))
  veil.frustumCulled = false
  veil.renderOrder = 900
  scene.add(veil)
  bank.frustumCulled = false
  bank.renderOrder = -0.5
  scene.add(bank)
  spray.frustumCulled = false
  spray.renderOrder = 1e3
  scene.add(spray)
  const quad = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)).setIndex([0, 1, 2, 2, 1, 3])

  // right round a fall: ahead along its edge, round its end, back behind it, and round to where it began. [which place of the edge, which way it faces (1, 0: ahead; 0, +-1: to a side), how far round (m)]
  function ring(f) {
    const { lip } = f, n = lip.length, far = [0], a = lip[0], b = lip[n - 1], mid = lip[n >> 1], turn = Math.sign((b[0] - a[0]) * -mid[3] + (b[1] - a[1]) * mid[2]) || 1, at = []
    for (let i = 1; i < n; i++) far.push(far[i - 1] + Math.hypot(lip[i][0] - lip[i - 1][0], lip[i][1] - lip[i - 1][1]))
    const long = far[n - 1], side = (i, s, k) => { const p = (Math.PI * k) / (TURN + 1); return [i, Math.cos(p), s * turn * Math.sin(p), s > 0 ? long + p * BEND : -p * BEND] }
    for (let k = TURN + 1; k > 0; k--) at.push(side(0, -1, k))
    for (let i = 0; i < n; i++) at.push([i, 1, 0, far[i]])
    for (let k = 1; k <= TURN + 1; k++) at.push(side(n - 1, 1, k))
    for (let i = n - 3; i > 0; i -= 2) at.push([i, -1, 0, long + Math.PI * BEND + long - far[i]])
    at.push([...at[0].slice(0, 3), 2 * long + Math.PI * BEND])
    return { at, far, long, turn }
  }
  const mesh = (list, rows, w, m) => {
    const g = new THREE.BufferGeometry(), ind = []
    list.forEach(([k, a]) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), 4)))
    for (let j = 0; j < rows; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + w; ind.push(a, b, a + 1, a + 1, b, b + 1) }
    g.setIndex(ind)
    return new THREE.Mesh(g, m)
  }
  // ---- one fall's body ----
  function body(f, seed, R) {
    const { lip } = f, n = lip.length, A = [], B = [], C = [], D = [], rows = Math.min(96, Math.max(16, Math.ceil((f.drop + outOf(f) + 0.8 * f.v * 0.5) / 0.12)))
    for (let j = 0; j <= rows; j++) for (const [i, ahead, over, m] of R.at) {
      const [x, z, dx, dz] = lip[i], c = (R.far[i] / R.long) * 2 - 1, w = c * Math.abs(c) * (0.07 * Math.sqrt(f.drop) + 0.7 * (f.wide ?? 0)) * R.turn // (it spreads toward its ends as it falls)
      A.push(x, f.y, z, f.v)
      B.push(dx, dz, -dz * w, dx * w)
      C.push(m, ahead, over, j / rows)
      D.push(f.drop, R.long, seed, f.ends ? 1 : 0)
    }
    const q = mesh([['aA', A], ['aB', B], ['aC', C], ['aD', D]], rows, R.at.length, bodyMat), [mx, mz] = lip[n >> 1], out = outOf(f)
    q.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(mx + (f.dx * out) / 2, f.y - f.drop / 2, mz + (f.dz * out) / 2), Math.hypot(R.long / 2 + 1.2, f.drop / 2 + 0.6, out / 2 + 1.2))
    return q
  }
  // where it comes down, by the place of the edge that comes from (x, z)
  const lands = (f, R, i) => { const [x, z, dx, dz] = f.lip[i], c = (R.far[i] / R.long) * 2 - 1, w = c * Math.abs(c) * (0.07 * Math.sqrt(f.drop) + 0.7 * (f.wide ?? 0)) * R.turn, o = outOf(f); return [x + dx * o - dz * w, z + dz * o + dx * w, dx, dz] }
  // How hard it strikes: all it does down there goes by that, and grows faster than the fall does (a step of a metre: 1, the great ones: 7 and more). By how far it falls, and a little by how wide it is
  const force = (f, R) => f.drop * (0.88 + 0.22 * smooth(1.5, 9, R.long))
  // ---- the pool before it, that surges ----
  function surge(f, seed, R) {
    const A = [], B = [], C = [], D = [], T = timeOf(f), F = force(f, R), far = 0.65 + 0.4 * Math.sqrt(F) + 0.2 * F, rows = Math.ceil(far / 0.085)
    for (let j = 0; j <= rows; j++) for (const [i, ahead, over, m] of R.at) {
      const [x, z, dx, dz] = lands(f, R, i)
      A.push(x, f.y - f.drop, z, f.drop)
      B.push(dx * ahead - dz * over, dz * ahead + dx * over, far * (0.72 + 0.28 * ahead), T)
      C.push(m, j / rows, seed, ahead)
      D.push(F)
    }
    const q = mesh([['aA', A], ['aB', B], ['aC', C]], rows, R.at.length, surgeMat), [x, z] = lands(f, R, f.lip.length >> 1)
    q.geometry.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(D), 1))
    q.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, f.y - f.drop, z), R.long / 2 + far + 1)
    return q
  }
  // ---- the mist along the feet of them all: how thick, how high, and from what height up, at each place ----
  function lay() {
    const N = 256, M = 44, thick = new Float32Array(N * N), high = new Float32Array(N * N), level = new Float32Array(N * N), W = new Float32Array(N * N), out = hazy.image.data
    for (const { f } of made) {
      if (f.ends) continue
      const R = ring(f), n = f.lip.length, m = Math.sqrt(f.drop), F = force(f, R), far = 0.4 + 0.3 * m + 0.11 * F, tall = 0.10 + 0.06 * F + 0.008 * F * F, one = new Map()
      for (let i = 0; i < n; i++) {
        const [x, z, dx, dz] = lands(f, R, i), r = Math.ceil(((far + 1) * 2.4 / M) * N), ci = Math.round((x / M + 0.5) * N), cj = Math.round((z / M + 0.5) * N)
        for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let k = Math.max(0, ci - r); k <= Math.min(N - 1, ci + r); k++) {
          const ax = ((k + 0.5) / N - 0.5) * M - x, az = ((j + 0.5) / N - 0.5) * M - z, o = ax * dx + az * dz, l = ax * -dz + az * dx, q = o > 0 ? o / far : o / 0.6, w = Math.exp(-(q * q) - (l * l) / 0.36), at = j * N + k
          if (w > (one.get(at) ?? 0)) one.set(at, w)
        }
      }
      const k = Math.min(0.78, 0.34 + 0.075 * F)
      for (const [at, w] of one) { const s = w * k; thick[at] = 1 - (1 - thick[at]) * (1 - s); high[at] += s * tall; level[at] += s * (f.y - f.drop); W[at] += s }
    }
    for (let i = 0; i < N * N; i++) [thick[i], high[i] / (W[i] || 1), level[i] / (W[i] || 1), 1].forEach((v, k) => { out[4 * i + k] = THREE.DataUtils.toHalfFloat(v) })
    hazy.needsUpdate = true
  }
  // ---- where the mist on the lowest pool comes from (vapour.js): how much, how far along that edge, how long the water falls, how hard what is near strikes; and the veil before the falls there ----
  function rise() {
    const N = WIDE, M = 44, data = new Float32Array(N * N * 4), into = made.filter(({ f }) => !f.ends), level = Math.min(...into.map(({ f }) => f.y - f.drop))
    for (const { f, seed } of into) {
      if (f.y - f.drop > level + 0.1) continue
      const R = ring(f), F = force(f, R), far = 0.35 + 0.16 * F, reach = 1.5 + 0.6 * F, r = Math.ceil((reach * 2.2 / M) * N), great = smooth(3.6, 6.4, f.drop), T = timeOf(f)
      for (let i = 0; i < f.lip.length; i++) {
        const [x, z, dx, dz] = lands(f, R, i), ci = Math.round((x / M + 0.5) * N), cj = Math.round((z / M + 0.5) * N)
        for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let k = Math.max(0, ci - r); k <= Math.min(N - 1, ci + r); k++) {
          const ax = ((k + 0.5) / N - 0.5) * M - x, az = ((j + 0.5) / N - 0.5) * M - z, o = ax * dx + az * dz, l = ax * -dz + az * dx, at = 4 * (j * N + k)
          const w = Math.exp(-((o > 0 ? o / far : o / 0.5) ** 2) - (l * l) / 0.09) * Math.min(1, 0.22 + 0.11 * F), near = F * Math.exp(-(ax * ax + az * az) / (reach * reach))
          if (w > data[at]) { data[at] = w; data[at + 1] = R.far[i] / (2.7 + 1.9 * great) + seed * 0.173; data[at + 2] = T }
          if (near > data[at + 3]) data[at + 3] = near
        }
      }
    }
    vapour.fill(data, level)
    // (the veil: how thick, how high, at each place)
    const n = 192, thick = new Float32Array(n * n), high = new Float32Array(n * n), W = new Float32Array(n * n), box = [1e3, -1e3, 1e3, -1e3]
    let top = 0
    for (const { f } of into) {
      if (f.y - f.drop > level + 0.1) continue
      const R = ring(f), F = force(f, R), far = 0.7 + 0.26 * F, tall = 0.20 + 0.40 * F, k0 = Math.min(1, 0.22 + 0.13 * F), r = Math.ceil((far * 2.4 / M) * n)
      top = Math.max(top, tall)
      const one = new Map()
      for (let i = 0; i < f.lip.length; i++) {
        const [x, z, dx, dz] = lands(f, R, i), ci = Math.round((x / M + 0.5) * n), cj = Math.round((z / M + 0.5) * n)
        box[0] = Math.min(box[0], x - 2.2 * far); box[1] = Math.max(box[1], x + 2.2 * far); box[2] = Math.min(box[2], z - 2.2 * far); box[3] = Math.max(box[3], z + 2.2 * far)
        for (let j = Math.max(0, cj - r); j <= Math.min(n - 1, cj + r); j++) for (let k = Math.max(0, ci - r); k <= Math.min(n - 1, ci + r); k++) {
          const ax = ((k + 0.5) / n - 0.5) * M - x, az = ((j + 0.5) / n - 0.5) * M - z, o = ax * dx + az * dz, l = ax * -dz + az * dx, w = Math.exp(-((o > 0 ? o / far : o / 1.2) ** 2) - (l * l) / 0.8), at = j * n + k
          if (w > (one.get(at) ?? 0.004)) one.set(at, w)
        }
      }
      for (const [at, w] of one) { const s = w * k0; thick[at] = 1 - (1 - thick[at]) * (1 - s); high[at] += s * tall; W[at] += s }
    }
    for (let i = 0; i < n * n; i++) { fine.image.data[2 * i] = THREE.DataUtils.toHalfFloat(thick[i]); fine.image.data[2 * i + 1] = THREE.DataUtils.toHalfFloat(high[i] / (W[i] || 1)) }
    fine.needsUpdate = true
    misty.uBank.value.set(level, 2.4, 1.9 * top, 0)
    veil.position.set((box[0] + box[1]) / 2, level + 0.95 * top, (box[2] + box[3]) / 2); veil.scale.set(box[1] - box[0], 1.9 * top + 0.1, box[3] - box[2])
    bank.position.set(0, level + 1.15, 0); bank.scale.set(43.8, 2.5, 43.8)
  }
  const pack = (base, rows, m, f, R) => {
    const g = new THREE.InstancedBufferGeometry(), [x, z] = lands(f, R, f.lip.length >> 1)
    base(g)
    ;['iA', 'iB', 'iC'].forEach((k, j) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap((a) => a.slice(j * 4, j * 4 + 4))), 4)))
    if (rows[0].length > 12) g.setAttribute('iD', new THREE.InstancedBufferAttribute(new Float32Array(rows.map((a) => a[12])), 1))
    g.instanceCount = rows.length
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, f.y - f.drop + 1, z), f.long / 2 + 5)
    return new THREE.Mesh(g, m)
  }
  const cards = (g) => { g.setAttribute('position', quad.attributes.position); g.setIndex(quad.index) }
  // ---- what is thrown up there ----
  // (right round it: a narrow one is seen from its ends, and from behind)
  function bursts(f, seed, R) {
    const r = rng(Math.round(seed * 677) + 7), T = timeOf(f), F = force(f, R), m = Math.sqrt(F), from = R.at[0][3], round = R.at[R.at.length - 1][3] - from, count = Math.ceil(round * (5.5 + 1.2 * m + 0.8 * F)), rows = []
    for (let i = 0; i < count; i++) {
      const far = from + ((i + r()) / count) * round, [c, ahead, over, along] = R.at.find((q) => q[3] >= far) ?? R.at[0], [x, z, dx, dz] = lands(f, R, c), less = 0.5 + 0.5 * smooth(-0.6, 0.7, ahead)
      if (ahead < -0.5 && r() < 0.4) continue
      // (now and then, under a great one, a burst that goes up half as high again)
      const high = (0.05 + 0.06 * F + 0.017 * F * F) * (0.6 + 0.8 * r() ** 1.5 + (r() < 0.16 ? 0.7 * smooth(2.5, 5, F) : 0)) * less
      rows.push([x, f.y - f.drop, z, f.drop, dx * ahead - dz * over, dz * ahead + dx * over, along, T, r() * 97, 2 * Math.sqrt(high / 3), (0.09 + 0.05 * m + 0.022 * F) * (0.8 + 0.6 * r()) * less, seed, F]) // (it is up and down again in the time water takes for that height)
    }
    return pack(cards, rows, burstMat, f, R)
  }
  // ---- and the mist the last of them goes down into ----
  function mists(f, seed, R) {
    const r = rng(Math.round(seed * 577) + 5), n = f.lip.length, T = timeOf(f), count = 12, big = Math.min(1, 0.45 + 0.09 * f.drop), rows = []
    for (let i = 0; i < count; i++) {
      const c = Math.min(n - 1, Math.floor(((i + r()) / count) * n)), [x, z, dx, dz] = lands(f, R, c)
      rows.push([x + dx * 0.2, f.y - f.drop, z + dz * 0.2, big * (0.75 + 0.5 * r()), dx, dz, R.far[c], T, r() * 97, 5.5 * (0.8 + 0.4 * r()), 2.1 * (0.75 + 0.5 * r()), 0])
    }
    return pack(cards, rows, mistMat, f, R)
  }

  let on = false, list = [], made = [], first = ''
  // what is thrown up furthest off is drawn first: it is laid one over the other. eye: where the camera is
  function order(eye) {
    const near = made.map(({ f }) => Math.min(...[0, f.lip.length >> 1, f.lip.length - 1].map((i) => Math.hypot(f.lip[i][0] + f.dx * 0.6 - eye.x, f.lip[i][1] + f.dz * 0.6 - eye.z)))), far = made.map((_, i) => i).sort((a, b) => near[b] - near[a]), now = far.join()
    if (now === first) return
    first = now
    far.forEach((i, k) => made[i].airy.forEach((o, j) => { o.renderOrder = 3 * k + j }))
  }
  // falls: [{ lip: [[x, z, dx, dz], ..] (the edge it goes over, from one end to the other, and which way at each place), x, z, dx, dz (the middle of that), y (how high), v (how fast it leaves it, m/s), drop (how far down, m),
  //   long: how long that edge is (m), wide: how much wider it is at its foot, to each side (m), mist: how much spray it throws up, ends: it goes on down into the mist }]
  function open(falls, low) {
    on = solid.visible = Boolean(falls)
    if (!on) { vapour.close(); return }
    FU.uTile.value ??= fallTile()
    FU.uBillow.value ??= billowTile()
    FU.uLow.value = low
    if (list !== falls) {
      for (const q of made) { scene.remove(...q.airy); solid.remove(...q.firm); for (const o of [...q.airy, ...q.firm]) o.geometry.dispose() }
      made = falls.map((f, i) => { const seed = i * 3.7 + 1.3, R = ring(f); f.long = R.long; return { f, seed, long: R.long, firm: [body(f, seed, R), ...(f.ends ? [] : [surge(f, seed, R)])], airy: [f.ends ? mists(f, seed, R) : bursts(f, seed, R)] } })
      for (const q of made) { solid.add(...q.firm); scene.add(...q.airy) }
      lay()
      rise()
    }
    vapour.open()
    // where the spray stands: about where the great ones come down, and off down the wind
    const main = falls.find((q) => q.mist) ?? falls[0], down = (q) => { const o = outOf(q); return [q.x + q.dx * o, q.y - q.drop, q.z + q.dz * o] }, [X, Y, Z] = down(main)
    const put = (i, x, y, z, k1, sx, sy, sz) => { FU.uSpray.value[i].set(x, y, z, k1); FU.uSprayS.value[i].set(1 / sx, 1 / sy, 1 / sz, 0) }
    FU.uSpray.value.forEach((v) => { v.w = 0 })
    // (a long one stands in it all along its foot)
    const wet = falls.filter((q) => q.mist && !q.ends).sort((p, q) => q.mist - p.mist).flatMap((q) => (q.long > 7 ? [0.5, 0.2, 0.8] : [0.5]).map((s) => { const [x, z, dx, dz] = q.lip[Math.round(s * (q.lip.length - 1))], o = outOf(q); return [q, x + dx * o, q.y - q.drop, z + dz * o] })).slice(0, 5)
    wet.forEach(([q, x, y, z], i) => { const r = 0.7 + Math.min(1.9, 0.26 * q.long); put(i, x, y + 0.45 * r, z, 0.3 * q.mist, r, 0.62 * r, r) })
    put(5, X + WIND[0] * 3, Y + 2.2, Z + WIND[1] * 3, 0.012, 4.4, 2.6, 4.4)
    // (and what comes up from where the water goes on down past the last of the pools)
    const c = falls.find((q) => q.ends)
    if (c) { put(6, c.x + c.dx * 2.2, c.y + 0.3, c.z + c.dz * 2.2, 0.42, 2.7, 2.3, 2.7); put(7, c.x + c.dx * 5.5, c.y + 0.6, c.z + c.dz * 5.5, 0.12, 6, 4.2, 6) }
    // (the bow stands before the greatest of them)
    const most = falls.reduce((p, q) => (!q.ends && (q.mist ?? 0) * q.drop > (p.mist ?? 0) * p.drop ? q : p), main), [mx, mz, mdx, mdz] = most.lip ? most.lip[most.lip.length >> 1] : [most.x, most.z, most.dx, most.dz], mo = outOf(most)
    foot.set(mx + mdx * mo, most.y - most.drop, mz + mdz * mo)
    FU.uFloor.value = foot.y
    list = falls
    first = ''
    order(foot)
    spray.position.set(X + 8, Y + 6, Z + 5)
    spray.scale.set(76, 44, 76)
    haze.position.copy(spray.position); haze.scale.copy(spray.scale)
    return { x: X, z: Z }
  }
  // (what they are drawn with, to have it compiled ahead)
  const none = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
  return {
    open, scene, solid, spray, FU, ahead: [...[burstMat, mistMat].map((m) => new THREE.Mesh(none, m)), haze, bank, veil, spray], vapour, firm: [bodyMat, surgeMat].map((m) => new THREE.Mesh(none, m)),
    get on() { return on }, get list() { return made },
    // t: the world's time (s); rain: how hard it rains (0 .. 1); wind: how hard it blows (1: as usual); bow: how plainly the bow may show (0 .. 1), sun: the way to the sun, eye: where the camera is.
    // (a bow stands round the point right over against the sun, some forty degrees off: this camera would mostly have it out of the picture, or as wide as that. So it is drawn as an arch in the spray itself; but
    // it shows only with the sun behind one, stands to the side a true one would stand to, and lies lower the higher the sun is)
    update(t, { rain = 0, wind = 1, bow = 0, sun = null, eye = null } = {}) {
      FU.uFallK.value.set(t, rain, G, DRAG)
      FU.uFallW.value.x = wind
      if (eye) order(eye)
      if (on) vapour.update(t, rain)
      let k = 0, before = 1
      // (from behind one looks out over the edge, and spray in the gap past it would show that edge as if through glass: little of it there)
      if (eye && list.length) { const f = list.find((q) => q.mist) ?? list[0]; before = 0.3 + 0.7 * smooth(-9, 1, (eye.x - foot.x) * f.dx + (eye.z - foot.z) * f.dz) }
      if (bow > 0 && sun && eye) {
        const vx = foot.x - eye.x, vz = foot.z - eye.z, l = Math.hypot(vx, vz) || 1, h = Math.hypot(sun.x, sun.z) || 1, ahead = -(sun.x * vx + sun.z * vz) / (h * l), side = -(sun.z * vx - sun.x * vz) / (h * l)
        const f = list.find((q) => q.mist) ?? list[0]
        k = bow * smooth(0, 6, (eye.x - foot.x) * f.dx + (eye.z - foot.z) * f.dz) * smooth(0.05, 0.5, ahead) * smooth(0.03, 0.14, sun.y) * smooth(0.95, 0.75, sun.y)
        const off = Math.max(-1, Math.min(1, side)) * 4
        FU.uBow.value.set(foot.x - (vx / l) * 3.4 - (vz / l) * off, foot.y + 3 - 6 * sun.y, foot.z - (vz / l) * 3.4 + (vx / l) * off, 6.4) // (clear of the water, which stands out from the rock)
      }
      FU.uSprayK.value.set((1 + 0.5 * rain) * before, k, wind, 0)
    },
  }
}
