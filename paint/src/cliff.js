import * as THREE from 'three'
import { bakeVert } from './shaders.js'
import { NCP, cliffShapeFrag, cliffSoftFrag, cliffSkinFrag, cliffMarkFrag, cliffMeshFrag, sheetVert, sheetLayVert, stoneLayFrag, sheetTopVert, sheetTopFrag, stonesFrag } from './stoneshaders.js'
import { CRAG } from './crags.js'

// The drop at the edge of a headland (the Rocky Snow's and the Rocky Falls': edge, in CRAGS, crags.js), its shoulder and the rock under the snow behind that: one single skin of rock all along the rim, not rocks set side by side.
//
// It is what a heap of great broken pieces leaves, all of them rooted in the same wall: buttresses that go right down, slabs that have held on before them, and blocks along the crest, some of them
// still up over the snow, some gone, so that the snow lies a step lower there. Each piece is what a few planes leave (cliffPieces); the skin is the furthest out that any of them comes along each
// of a fan of rays: up out of the ground behind the rim, round over the shoulder, then out and up all the way down (cliffShapeFrag). Worked out once, on the card, as the map opens:
//   shape   where each point of it lies (the mesh), and what is painted on it: which way it faces, its worn edges and its creases, how much sky it sees, its markings: as the rocks have them
//   top     how high it stands to the snow, from above: where it falls away, the snow ends (groundFrag), at the rock's own broken edge, and grass, cursor and all the rest with it (the plan's r)
// It is painted as the rocks are (stonesFrag), by the same light, with the same on it

const W = 4096, H = 512 // its texels, along and down
const MW = 1025, MH = 161 // its mesh points
const TOP = 1536, WIDE = 66 // the picture from above: texels, m
const BIN = 28 // (the most pieces over any one metre)
export const CUT = 0.34 // how far under the snow (m) the rock may lie before that has nothing left to lie on
const TAU = Math.PI * 2
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// The rim as it is followed: its points an even way apart, drawn a little smooth, which way is out, and how it bends (over 0: outward)
function follow(rim, inland) {
  const from = rim.findIndex(([x, z]) => Math.hypot(x, z) < 32), near = []
  for (let i = from; i < rim.length && Math.hypot(...rim[i]) < 32; i++) near.push(rim[i])
  const soft = (P, k) => P.map((_, i) => { let x = 0, z = 0, n = 0; for (let j = -k; j <= k; j++) { const q = P[Math.min(P.length - 1, Math.max(0, i + j))], w = k + 1 - Math.abs(j); x += q[0] * w; z += q[1] * w; n += w } return [x / n, z / n] })
  const P = soft(near, 4), at = [0]
  for (let i = 1; i < P.length; i++) at.push(at[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
  const long = at[at.length - 1], n = 1024, L = []
  for (let i = 0, k = 0; i < n; i++) {
    const s = (i / (n - 1)) * long
    while (k < P.length - 2 && at[k + 1] < s) k++
    const f = (s - at[k]) / Math.max(at[k + 1] - at[k], 1e-6)
    L.push([P[k][0] + (P[k + 1][0] - P[k][0]) * f, P[k][1] + (P[k + 1][1] - P[k][1]) * f])
  }
  const K = Math.round((1.3 / long) * n), way = L.map((_, i) => { const a = L[Math.max(0, i - K)], b = L[Math.min(n - 1, i + K)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] })
  const m = L[n >> 1], w = way[n >> 1]
  if (inland(m[0] + w[0] * 2, m[1] + w[1] * 2) > inland(m[0] - w[0] * 2, m[1] - w[1] * 2)) for (const q of way) { q[0] = -q[0]; q[1] = -q[1] }
  const out = soft(way, K >> 1).map(([x, z]) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l] }), step = long / (n - 1)
  const bend = out.map((_, i) => { const a = out[Math.max(0, i - 6)], b = out[Math.min(n - 1, i + 6)], p = L[Math.max(0, i - 6)], q = L[Math.min(n - 1, i + 6)]; return ((b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1])) / (12 * step) ** 2 })
  const data = new Float32Array(n * 2 * 4)
  for (let i = 0; i < n; i++) { data.set([...L[i], ...out[i]], i * 4); data[(n + i) * 4] = bend[i] }
  return { long, n, data, L, out }
}

// Its pieces. Along the rim s, up y (0: the land there), out a (0: the rim), all in m. Each a list of planes [ns, ny, na, w]: what lies under all of them (n . p <= w) is rock
// notch: where along it a river leaves it (m), and how far to each side it is kept clear for that: there is only a broad sill there, that the water falls clear of the wall from
export function cliffPieces(long, seed, notch = null) {
  const clear = (s, half, wide = 1) => !notch || Math.abs(s - notch.s) > notch.wide * wide + half
  const r01 = rng(seed), among = (a, b) => a + (b - a) * r01(), sign = () => (r01() < 0.5 ? -1 : 1), list = []
  // how far out they come at (s, y), as far as they are laid
  const reach = (s, y) => {
    let best = -1.1 - 0.08 * y
    for (const p of list) {
      if (Math.abs(s - p.s) > p.half + 1.5) continue
      let hi = 1e3
      for (const [a, b, c, w] of p.planes) { const d = w - a * (s - p.s) - b * y; if (c > 1e-3) hi = Math.min(hi, d / c); else if (d < 0) { hi = -1e3; break } }
      best = Math.max(best, hi)
    }
    return best
  }
  // One piece: s its middle, half its half width, top how high its head is, front how far out its face comes (at y = 0), deep how far down it goes (0: all the way), batter how much further out for
  // each m down. Its face is a prow: two planes that meet in an edge a little off its middle; its sides splay; its head slopes, with a broken shoulder before it
  function piece(s, half, top, front, { deep = 0, batter = among(0.05, 0.15), prow = among(0.1, 0.42), splay = among(0.45, 0.8), slope = among(0.12, 0.4), tilt = among(-0.24, 0.24), broken = among(0.3, 1.5), round = 0.1, lean = among(-0.1, 0.1), taper = 0.06, back = among(0.5, 1.2), fall = among(0.04, 0.14) } = {}) {
    const planes = [], at = (n, p) => { const l = Math.hypot(...n); planes.push([...n.map((v) => v / l), (n[0] * p[0] + n[1] * p[1] + n[2] * p[2]) / l]) }
    const e = among(-0.45, 0.45) * half, l = prow * among(0.5, 1.4), r = prow * among(0.5, 1.4), face = front - batter * top // (where its face is, up at its head)
    at([-l, batter + lean * -l, 1], [e, top, face])
    at([r, batter + lean * r, 1], [e, top, face])
    at([-1, taper - lean, splay * among(0.8, 1.2)], [-half, top, face - l * (half + e)])
    at([1, taper + lean, splay * among(0.8, 1.2)], [half, top, face - r * (half - e)])
    at([tilt, 1, slope], [e, top, face - back])
    at([-tilt * among(0, 1.5), 1, -fall], [e, top, face - back * among(0.9, 1.6)]) // (and falls away again behind)
    // (its shoulder: broken off toward one side, and before)
    const side = sign()
    at([side * among(0.1, 0.8), 1, among(0.9, 2.2)], [e, top - broken * among(0.5, 1), face])
    at([-side * among(0.8, 1.6), 1, among(0.2, 0.7)], [e - side * half * among(0.25, 0.6), top - 0.15 * broken, face - 0.4])
    if (deep) at([among(-0.6, 0.6), -1, among(1.6, 3)], [e, top - deep, face + batter * deep])
    else planes.push([0, 0, 1, 40])
    const p = { s, half: half + 0.6, planes, round, hash: r01() }
    list.push(p)
    return p
  }
  // ---- the wall itself, right under the snow: its edge breaks off here nearer to the rim, there further from it ----
  for (let s = -1; s < long + 2; ) {
    const half = among(0.9, 2.6)
    s += half
    if (notch?.arms?.some((q) => Math.abs(s - q.s) < half + q.half)) { piece(s, half, among(-0.3, -0.24), among(-0.12, 0.0), { deep: among(1.6, 2.6), round: 0.14, taper: 0.2, back: 0.1, fall: 0, slope: 0.06, tilt: 0, broken: among(0.2, 0.5), prow: among(0.1, 0.3), splay: 0.6, batter: -0.04 }) }
    else if (notch && Math.abs(s - notch.s) < half + notch.half + 0.1) piece(s, half, among(-0.3, -0.24), among(-0.12, 0.02), { deep: among(1.6, 2.6), round: 0.14, taper: 0.2, back: 0.1, fall: 0, slope: 0.06, tilt: 0, broken: among(0.2, 0.5), prow: among(0.1, 0.3), splay: 0.6, batter: -0.04 })
    else piece(s, half, among(-0.32, -0.22), among(-1.0, -0.15), { round: 0.12, taper: 0.25, back: 0.1, fall: 0, slope: among(0.05, 0.25), tilt: among(-0.08, 0.08), broken: among(0.3, 1.2), prow: among(0.3, 0.95), splay: among(0.3, 0.7), batter: 0.08 })
    s += half * among(0.6, 0.9)
  }
  // ---- the buttresses, that go right down: broad ones and narrow, some right under the snow, some with their heads broken off lower. Clefts are left between them ----
  for (let s = -2; s < long + 3; ) {
    const half = r01() < 0.35 ? among(1.3, 2.1) : among(2.4, 4.2), low = r01() < 0.42
    s += half
    if (clear(s, half * 0.8)) piece(s, half, low ? -among(0.7, 2.6) : among(-0.25, 0.12), low ? among(0.5, 1.5) : among(-0.1, 0.7), { round: among(0.08, 0.2), taper: low ? 0.12 : 0.3, broken: low ? among(0.4, 1.8) : among(0.2, 1.3) })
    s += half * among(0.72, 0.98)
  }
  // ---- slabs that hold on before them, the larger the lower ----
  for (const [n, lo, hi, small, big, tall] of [[0.34, 1.1, 3.4, 0.7, 1.5, [1.8, 5]], [0.26, 3.4, 8, 1.1, 2.4, [4, 9]], [0.13, 8, 17, 2, 3.8, [6, 14]]]) for (let i = 0; i < n * long; i++) {
    const s = among(0, long), top = -among(lo, hi), half = among(small, big)
    if (!clear(s, half)) continue
    const a = Math.max(reach(s, top - 0.6), reach(s - half * 0.5, top - 0.8), reach(s + half * 0.5, top - 0.8)), out = among(0.12, 0.3) + 0.22 * half * r01()
    const p = piece(s, half, top, 0, { deep: among(...tall), batter: among(0.03, 0.1), slope: among(0.2, 0.55), broken: among(0.2, 1.1), round: among(0.06, 0.14) })
    // (its face just before what is there already)
    const d = a + out + 0.0 - (0 - 0.0)
    for (const q of p.planes) q[3] += q[2] * d
  }
  // ---- the blocks along the crest: their heads up through the snow here, sunk under it there ----
  for (let s = 0; s < long; ) {
    const half = among(0.45, 1.5), up = r01()
    s += half
    if (r01() < 0.8 && clear(s, half, 0.6)) { piece(s, half, up < 0.45 ? among(-0.3, -0.1) : up < 0.85 ? among(0.02, 0.32) : among(0.35, 0.75), among(-0.55, 0.3), { deep: among(1.2, 4), taper: among(0.35, 0.9), back: among(0.3, 0.8), fall: among(0.25, 0.75), batter: among(0, 0.12), slope: among(0.05, 0.35), tilt: among(-0.3, 0.3), broken: among(0.15, 0.7), prow: among(0.08, 0.5), round: among(0.05, 0.12) }); if (notch?.arm && Math.abs(s - notch.arm.s) < half + notch.arm.half + 0.1) list.pop() } // (none stands in the narrow arm's way)
    s += half * among(0.6, 1.25)
  }
  // ---- and a few behind it, hardly out of the snow ----
  for (let i = 0; i < long * (notch ? 0 : 0.12); i++) piece(among(0, long), among(0.4, 1.0), among(0.05, 0.4), among(-1.7, -1.0), { deep: 3, batter: 0.2, taper: among(0.6, 1.2), back: 0.3, fall: among(0.3, 0.8), slope: among(0.1, 0.5), tilt: among(-0.4, 0.4), broken: among(0.1, 0.4), round: 0.08 })
  // (and under the water, where that goes over, one whole sill: a gap in it was a hole in the river)
  for (const q of notch ? [notch, ...(notch.arms ?? [])] : []) piece(q.s, q.half + 0.5, -0.2, -0.1, { deep: 1.6, round: 0.14, taper: 0.2, back: 0.6, fall: 0, slope: 0.04, tilt: 0, broken: 0.02, prow: 0.06, splay: 0.6, batter: -0.04, lean: 0 })
  return list
}

export function createCliff(renderer, mat, U, stones) {
  const exact = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const own = { uForm: { value: null }, uBins: { value: null }, uLine: { value: null }, uLong: { value: 1 }, uShape: { value: 0 }, uWhere: { value: null }, uSide: { value: new THREE.Vector2(W, H) }, uSheetP: { value: null }, uSheetA: { value: null }, uSheetB: { value: null }, uTopR: { value: new THREE.Vector4(-WIDE / 2, -WIDE / 2, WIDE, WIDE) }, uFirst: { value: 0 },
    uFall: { value: new THREE.Vector4(-1e3, 1, 0, 0) } } // (where a river falls over it: how far along (m), how wide the hollow behind it is, x, z)
  const bakeMat = (frag, defines = {}) => mat(bakeVert, frag, { depthTest: false, depthWrite: false, defines }, own)
  const shapes = { snow: bakeMat(cliffShapeFrag, { RIM: 1 }), turf: bakeMat(cliffShapeFrag, { RIM: 1, HOLLOW: 1 }) }, softM = bakeMat(cliffSoftFrag), skinM = bakeMat(cliffSkinFrag), markM = bakeMat(cliffMarkFrag), meshM = bakeMat(cliffMeshFrag)
  const most = { side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }
  const topM = mat(sheetTopVert, sheetTopFrag, { ...most, defines: { RIM: 1 } }, own), layM = mat(sheetLayVert, stoneLayFrag, most, own)
  const sheets = {}
  let mesh = null, laid = null, above = null, of = '', kept = null, topRT = null
  // (snow lies on the one, in a layer of its own; the other is bare but for its moss, and wet by the falls)
  const sheet = (kind) => (sheets[kind] ??= mat(sheetVert, stonesFrag, { side: THREE.DoubleSide, defines: { ABYSS: 1, RIM: 1, SHEET: 1, ...(kind === 'turf' ? { SPRAY: 1 } : { LIES: 1 }) } }, { ...stones.look, ...own }))
  const kindOf = (map) => (map === 'falls' ? 'turf' : 'snow')
  const topScene = new THREE.Scene(), pass = (m, rt) => { quad.material = m; stones.drawTo(scene, cam, rt) }
  function build(kind) {
    if (mesh) { mesh.material = sheet(kind); return }
    const g = new THREE.BufferGeometry(), at = new Float32Array(MW * MH * 3), idx = new Uint32Array((MW - 1) * (MH - 1) * 6)
    for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) at.set([i, j, 0], (j * MW + i) * 3)
    for (let j = 0, k = 0; j < MH - 1; j++) for (let i = 0; i < MW - 1; i++, k += 6) { const a = j * MW + i; idx.set((i + j) & 1 ? [a, a + MW, a + 1, a + 1, a + MW, a + MW + 1] : [a, a + MW, a + MW + 1, a, a + MW + 1, a + 1], k) }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    mesh = new THREE.Mesh(g, sheet(kind))
    laid = new THREE.Mesh(g, layM)
    above = new THREE.Mesh(g, stones.lying.sheetTop(own))
    const top = new THREE.Mesh(g, topM)
    for (const m of [mesh, laid, above, top]) m.frustumCulled = false
    topScene.add(top)
  }
  const table = (data, w, h, format = THREE.RGBAFormat) => { const t = new THREE.DataTexture(data, w, h, format, THREE.FloatType); t.needsUpdate = true; return t }
  // A headland is laid out (crags.js): its drop is made, and the plan told where its land has fallen away. Before the land is baked
  function open(crags) {
    build(kindOf(crags.map))
    if (of !== crags.map) make(crags)
    const D = crags.tex.image.data, n = CRAG.n, cell = CRAG.size / n
    if (D.cut) return mesh
    D.cut = true
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * cell - CRAG.size / 2, z = (j + 0.5) * cell - CRAG.size / 2, k = (j * n + i) * 4, a = D[k + 3]
      if (a > 1.5 || a < -7.9 || Math.abs(x) > WIDE / 2 - 1 || Math.abs(z) > WIDE / 2 - 1 || Math.hypot(x, z) > 30) continue
      const gone = topAt(x, z) < -CUT
      if (crags.low && a < -0.45) continue // (there it is what lies under the rim already)
      D[k] = gone ? (crags.low ? crags.low[j * n + i] : -crags.spec.edge.deep) : D[k + 2]
      if (gone) D[k + 1] = 0
    }
    crags.tex.needsUpdate = true
    // (the small stones that lay where it has gone, or inside the rock that stands there now)
    crags.rocks = crags.rocks.filter((o) => {
      if (o.solid || o.r > 0.6 || Math.hypot(o.x, o.z) > 30 || crags.inland(o.x, o.z) > 2.5 || (crags.low && crags.inland(o.x, o.z) < -0.8)) return true
      const top = topAt(o.x, o.z)
      return top >= -CUT && top < 0.08
    })
    return mesh
  }
  function make(crags) {
    of = crags.map
    own.uForm.value?.dispose(); own.uBins.value?.dispose(); own.uLine.value?.dispose(); own.uSheetP.value?.dispose(); own.uSheetA.value?.dispose(); own.uSheetB.value?.dispose()
    const F = follow(crags.rim, crags.inland)
    // where its river leaves it
    let notch = null
    if (crags.river) {
      const R = crags.river
      let x = R.lip - 3
      while (crags.inland(x, R.line(x)) > 0 && x < R.lip + 3) x += 0.02
      let best = 1e9
      F.L.forEach(([a, b], i) => { const d = Math.hypot(a - x, b - R.line(x)); if (d < best) { best = d; notch = { s: (i / (F.n - 1)) * F.long, half: R.half(x), wide: R.half(x) + 1.2, x, z: R.line(x), out: F.out[i] } } })
      // (and where its arms do, and the rivers beside it)
      notch.arms = (crags.spec.edge.seeps ?? []).map((q) => { const A = q.at; let best = 1e9, k = 0; F.L.forEach(([a, b], i) => { const d = Math.hypot(a - A[0], b - A[1]); if (d < best) { best = d; k = i } }); return { s: (k / (F.n - 1)) * F.long, half: q.half } })
    }
    crags.notch = notch
    if (notch) own.uFall.value.set(notch.s, 2.2 + 1.4 * notch.half, notch.x, notch.z); else own.uFall.value.set(-1e3, 1, -1e3, 0)
    const list = cliffPieces(F.long, crags.spec.seed * 131 + 7, notch)
    const rows = new Float32Array(list.length * (NCP + 1) * 4), nb = Math.ceil(F.long), bins = new Float32Array(nb * BIN).fill(-1)
    list.forEach((p, i) => { p.planes.forEach((q, k) => rows.set(q, (i * (NCP + 1) + k) * 4)); rows.set([p.s, p.half, p.round, p.hash], (i * (NCP + 1) + NCP) * 4) })
    for (let b = 0; b < nb; b++) { let k = 0; list.forEach((p, i) => { if (k < BIN && p.s + p.half + 0.8 > b && p.s - p.half - 0.8 < b + 1) bins[b * BIN + k++] = i }) }
    own.uForm.value = table(rows, NCP + 1, list.length)
    own.uBins.value = table(bins, BIN, nb, THREE.RedFormat)
    own.uLine.value = table(F.data, F.n, 2)
    own.uLong.value = F.long
    const raw = new THREE.WebGLRenderTarget(W, H, exact), where = new THREE.WebGLRenderTarget(W, H, exact), P = new THREE.WebGLRenderTarget(MW, MH, exact)
    const skin = (type) => new THREE.WebGLRenderTarget(W, H, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: true, anisotropy: 4 })
    const A = skin(THREE.HalfFloatType), B = skin(THREE.UnsignedByteType)
    pass(shapes[kindOf(crags.map)], raw)
    own.uWhere.value = raw.texture
    pass(softM, where)
    raw.dispose()
    own.uWhere.value = where.texture
    pass(skinM, A)
    pass(markM, B)
    pass(meshM, P)
    own.uSheetP.value = P.texture
    own.uSheetA.value = A.texture
    own.uSheetB.value = B.texture
    own.uWhere.value = null
    where.dispose()
    // ---- from above ----
    topRT ??= new THREE.WebGLRenderTarget(TOP, TOP, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false })
    stones.drawTo(topScene, cam, topRT, 0, new THREE.Color(-1, -1, -1))
    U.uRimTop.value = topRT.texture
    U.uRimTopR.value.copy(own.uTopR.value)
    // (and where the snow has nothing left to lie on the land drops, for all that reads it)
    const read = new THREE.WebGLRenderTarget(TOP, TOP, { ...exact })
    kept = new Float32Array(TOP * TOP * 4)
    const copy = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: bakeVert, fragmentShader: 'uniform sampler2D t; in vec2 vUv; out vec4 o; void main() { o = vec4(texture(t, vUv).r); }', uniforms: { t: { value: topRT.texture } }, depthTest: false })
    pass(copy, read)
    renderer.readRenderTargetPixels(read, 0, 0, TOP, TOP, kept)
    read.dispose()
    copy.dispose()
  }
  // how high the rock stands to the snow at (x, z) (m; -1: it has fallen away)
  function topAt(x, z) {
    const u = Math.min(TOP - 1, Math.max(0, Math.floor(((x + WIDE / 2) / WIDE) * TOP))), v = Math.min(TOP - 1, Math.max(0, Math.floor(((z + WIDE / 2) / WIDE) * TOP)))
    return kept[(v * TOP + u) * 4]
  }
  // everything it draws with, for compileAhead (main.js), as stones.ahead has it
  function ahead(map) {
    build(kindOf(map))
    const rt = stones.fieldRT, m = (x) => new THREE.Mesh(quad.geometry, x)
    return [[m(shapes[kindOf(map)]), rt, cam, scene], [m(softM), rt, cam, scene], [m(skinM), rt, cam, scene], [m(markM), rt, cam, scene], [m(meshM), rt, cam, scene], [m(topM), rt, cam, scene], [m(layM), stones.layRT, cam, scene], [m(above.material), rt, cam, scene], [mesh]]
  }
  return { open, ahead, topAt, get mesh() { return mesh }, get laid() { return laid }, get above() { return above }, own }
}
