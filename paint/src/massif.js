import * as THREE from 'three'
import { bakeVert } from './shaders.js'
import { NCP, MASS_BAND, massShapeFrag, massPlaceFrag, massSoftFrag, massSkinFrag, massMarkFrag, massMeshFrag, massVert, massLayVert, massTopVert, wallTopFrag, stoneLayFrag, stonesFrag } from './stoneshaders.js'

// The rock of the Rocky Falls' lower land: its ridges, and what its pools stand on (skins, in cascade.js). As the Rocky Snow's cliff is (cliff.js), each is one single skin of rock, right round a ridge and from its
// turf down into the water; not rocks set side by side.
//
// It is what the river has left of one great bed of rock. So all of it is cut the same way: the faces follow the same few joints (JOINTS) wherever one stands, and the same hard ledges run on from one ridge to the next
// at the same heights (massShapeFrag). Each skin is the furthest out that any of its pieces comes, along a fan of rays from inside of it: a wall, buttresses before that, some of them broken off lower, slabs that hold on
// before those, and blocks along its crest. Worked out once, on the card, as the map opens:
//   where   each point of it (the mesh)
//   A, B    what is painted on it: which way it faces, its worn edges and creases, how much sky it sees; its tone
// They lie in one picture, in a few bands, one skin after the other along each. Painted as all the rocks are (stonesFrag)

const W = 4096, BAND = MASS_BAND, BANDS = 4, H = BAND * BANDS // its texels: along; down each band; the bands
const STEP = 4, MW = W / STEP, MH = H / STEP // (a mesh point to so many)
const BIN = 40 // (the most pieces over any one metre)
const GAP = 20 // texels a skin goes on past its ends, so that none reads what lies beside it
const JOINTS = [0.35, 1.42, 2.5] // the ways the rock parts (rad): what faces away from it goes by the nearest of these
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// The pieces of one skin. Each a list of planes in the world: what lies under all of them (n . p <= w) is rock. clear(x, z): how far out there one may come (m)
function piecesOf(skin, seed, clear) {
  const { line, long, closed } = skin, deep = Math.max(...line.map((p) => p[4] - p[5])), room = (s, half) => Math.min(...[-1, -0.5, 0, 0.5, 1].map((k) => clear(at(s + k * half)))), r01 = rng(seed), among = (a, b) => a + (b - a) * r01(), sign = () => (r01() < 0.5 ? -1 : 1), list = []
  const at = (s) => { const f = closed ? (((s / long) % 1) + 1) % 1 : clamp(s / long); return line[Math.min(line.length - 1, Math.floor(f * line.length))] }
  // how far out they come at height y from the point p of its line, as far as they are laid
  const reach = (p, y) => {
    let best = -0.5
    for (const q of list) {
      let lo = -1e3, hi = 1e3
      for (const [a, b, c, w] of q.planes) { const d = w - a * p[0] - b * y - c * p[1], k = a * p[2] + c * p[3]; if (k > 1e-3) hi = Math.min(hi, d / k); else if (k < -1e-3) lo = Math.max(lo, d / k); else if (d < 0) { hi = -1e3; break } }
      if (hi > lo && hi < 900) best = Math.max(best, hi)
    }
    return best
  }
  // One piece, by the middle of its face: s along the line, half its half width, top how high its head stands over the turf, front how far out its face comes there, batter how much further for each m down
  function piece(s, half, top, front, { batter = among(0.02, 0.08), prow = among(0.12, 0.42), splay = among(0.55, 0.9), slope = among(0.08, 0.34), tilt = among(-0.18, 0.18), broken = among(0.3, 1.3), round = among(0.03, 0.07), lean = among(-0.07, 0.07), taper = 0.05, back = among(0.5, 1.1), fall = among(0.03, 0.1), snap = 0.8 } = {}) {
    // (where the ridge bends under it, it is no wider than suits that; and its middle stands back, so that its sides do not stand out)
    if (skin.kind === 'tier') {
      const bend = (h) => { const a = at(s - h), b = at(s + h); return Math.abs(Math.atan2(a[2] * b[3] - a[3] * b[2], a[2] * b[2] + a[3] * b[3])) }
      while (half > 0.45 && bend(half) > 1.25) half *= 0.88
      const tight = room(s, half + 0.3) < 0.3, sag = half * Math.tan(Math.min(bend(half), 1.4) / 4)
      front -= (tight ? 0.7 : 0.35) * sag
      if (tight) { batter = Math.min(batter, 0.01); taper = 0 }
    }
    const p = at(s), a0 = Math.atan2(p[3], p[2])
    let turn = 9
    for (const j of JOINTS) { let d = (j - a0) % Math.PI; if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI; if (Math.abs(d) < Math.abs(turn)) turn = d }
    const a = a0 + clamp(turn, -0.42, 0.42) * snap + among(-0.05, 0.05), nx = Math.cos(a), nz = Math.sin(a), tx = -nz, tz = nx, T = p[4], planes = []
    // (u along its face, y over the turf, o out)
    const put = ([u, y, o], [pu, py, po]) => { const l = Math.hypot(u, y, o), n = [(u * tx + o * nx) / l, y / l, (u * tz + o * nz) / l]; planes.push([...n, (u * pu + y * py + o * po) / l + n[0] * p[0] + n[1] * T + n[2] * p[1]]) }
    const e = among(-0.5, 0.5) * half, l = prow * among(0.4, 1.4), r = prow * among(0.4, 1.4)
    put([-l, batter + lean * -l, 1], [e, top, front])
    put([r, batter + lean * r, 1], [e, top, front])
    put([-1, taper - lean, splay * among(0.8, 1.2)], [-half, top, front - l * (half + e)])
    put([1, taper + lean, splay * among(0.8, 1.2)], [half, top, front - r * (half - e)])
    put([tilt, 1, slope], [e, top, front - back])
    put([-tilt * among(0, 1.5), 1, -fall], [e, top, front - back * among(0.9, 1.6)])
    // (its shoulder: broken off toward one side, and before)
    const side = sign()
    put([side * among(0.1, 0.7), 1, among(0.9, 2.2)], [e, top - broken * among(0.5, 1), front])
    put([-side * among(0.8, 1.6), 1, among(0.2, 0.6)], [e - side * half * among(0.3, 0.7), top - 0.15 * broken, front - 0.4])
    put([0, 0, -1], [0, top, -skin.inner - 0.2]) // (its back is in the middle of the ridge: none comes out on the other side of that)
    while (planes.length < NCP) planes.push([0, 0, 0, 1])
    const q = { s, half: half + 1.1, planes, round, hash: r01(), turn: a + Math.PI / 2 }
    list.push(q)
    return q
  }
  const many = (from, to, f) => { for (let s = from; s < to; ) s = f(s) }
  if (skin.kind === 'sill') {
    // under falling water: a plain wall, that stands back from it, in a few broad faces
    many(-0.5, long + 0.5, (s) => { const half = among(0.8, 1.7); piece(s + half, half, among(-0.06, 0.02), among(-0.12, 0.02), { batter: among(-0.05, 0), prow: among(0.03, 0.12), slope: 0.02, tilt: 0, fall: 0, back: 0.2, broken: among(0.05, 0.25), taper: 0.02, round: 0.08 }); return s + half * among(1.3, 1.7) })
    many(0.4, long - 0.4, (s) => { const half = among(0.5, 1.0); piece(s, half, -among(0.25, 0.6) * deep, among(0.05, 0.25), { batter: 0.02, prow: among(0.1, 0.3) }); return s + among(1.6, 3.2) })
    return list
  }
  // (a small one is of smaller pieces)
  const k = clamp(long / 13, 0.52, 1.1), sunk = (s, half, front) => Math.min(front, room(s, half))
  // ---- the wall itself, right under the turf ----
  many(0, long, (s) => { const half = k * among(1.0, 2.1); piece(s + half, half, among(-0.12, -0.03), sunk(s + half, half, among(-0.2, 0.1)), { taper: 0.1, back: 0.15, fall: 0, slope: among(0.01, 0.08), tilt: among(-0.03, 0.03), broken: among(0.06, 0.35), prow: among(0.12, 0.45), splay: among(0.5, 0.8) }); return s + half * among(1.35, 1.75) })
  // ---- its buttresses: broad ones and narrow; about half have broken off lower, and left a ledge there ----
  many(among(0, 1), long, (s) => {
    const half = k * (r01() < 0.35 ? among(0.7, 1.2) : among(1.4, 2.5)), low = r01() < 0.5, f = sunk(s + half, half, low ? among(0.3, 0.85) : among(-0.05, 0.4))
    piece(s + half, half, low ? -clamp(among(0.2, 0.62) * deep, 1.0, 4.2) : among(-0.12, 0.0), f, low ? { taper: 0.1, broken: among(0.3, 1.2) } : { taper: 0.2, broken: among(0.08, 0.45), slope: among(0.02, 0.12), tilt: among(-0.06, 0.06), fall: 0.02 })
    return s + half * among(1.5, 2.3)
  })
  // ---- slabs that hold on before them, the larger the lower ----
  for (const [n, lo, hi, small, big] of [[0.3, 0.12, 0.4, 0.45, 1.0], [0.28, 0.4, 0.8, 0.7, 1.5]]) for (let i = 0; i < n * long; i++) {
    const s = among(0, long), half = k * among(small, big), top = -Math.max(0.5, among(lo, hi) * deep), p = at(s), a = Math.max(...[-0.5, 0, 0.5].map((q) => reach(at(s + q * half), p[4] + top - 0.6)))
    if (room(s, half) < 0.1) continue
    piece(s, half, top, Math.min(a + among(0.1, 0.28) + 0.14 * half, room(s, half) + 0.3), { slope: among(0.15, 0.5), broken: among(0.2, 0.9) })
  }
  // ---- blocks along its crest: some stand up through the turf, most do not ----
  many(among(0, 0.8), long, (s) => {
    const half = k * among(0.45, 1.2), up = r01()
    if (r01() < 0.55) piece(s + half, half, up < 0.84 || long < 11 ? among(-0.14, 0.0) : among(0.18, 0.42), sunk(s + half, half, among(-0.3, 0.2)), { taper: among(0.2, 0.5), back: among(0.25, 0.6), fall: among(0.1, 0.4), slope: among(0.03, 0.16), broken: among(0.08, 0.35), prow: among(0.08, 0.45) })
    return s + half * among(1.6, 3.2)
  })
  return list
}

export function createMassif(renderer, mat, U, stones) {
  const exact = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), topScene = new THREE.Scene()
  quad.frustumCulled = false
  scene.add(quad)
  const own = { uForm: { value: null }, uBins: { value: null }, uCols: { value: null }, uWhere: { value: null }, uSheetA: { value: null }, uSheetB: { value: null }, uTopR: { value: new THREE.Vector4() }, uFirst: { value: 0 }, uCell: { value: 0.03 } }
  const bakeMat = (frag) => mat(bakeVert, frag, { depthTest: false, depthWrite: false }, own), most = { side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }
  const shapeM = bakeMat(massShapeFrag), placeM = bakeMat(massPlaceFrag), softM = bakeMat(massSoftFrag), skinM = bakeMat(massSkinFrag), markM = bakeMat(massMarkFrag), meshM = bakeMat(massMeshFrag), layM = mat(massLayVert, stoneLayFrag, most, own), topM = mat(massTopVert, wallTopFrag, most, own)
  const none = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2))
  const mesh = new THREE.Mesh(none, mat(massVert, stonesFrag, { side: THREE.DoubleSide, defines: { WET: 1, ABYSS: 1, SHEET: 1, MASS: 1 } }, { ...stones.look, ...own })), laid = new THREE.Mesh(none, layM), top = new THREE.Mesh(none, topM)
  for (const m of [mesh, laid, top]) m.frustumCulled = false
  mesh.visible = false
  let of = null
  topScene.add(top)
  const table = (data, w, h, format = THREE.RGBAFormat) => { const t = new THREE.DataTexture(data, w, h, format, THREE.FloatType); t.needsUpdate = true; return t }
  const pass = (m, rt) => { quad.material = m; stones.drawTo(scene, cam, rt) }

  // The skins are made (cascade.js: skins, falling), and how high they stand is told, seen from above: n x n points over the square half m each way round the middle (-1e3: none there)
  function make(cascade, { half, n, seed = 1 }) {
    of = cascade
    for (const k of ['uForm', 'uBins', 'uCols', 'uSheetA', 'uSheetB']) own[k].value?.dispose()
    // ---- how they lie in their picture: by length, each in the band that has most room left ----
    const skins = cascade.skins.map((q) => { const long = q.line.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - q.line[i - 1][0], p[1] - q.line[i - 1][1]) : 0), 0); return { ...q, closed: q.kind === 'tier', long: long + (q.kind === 'tier' ? 0.1 : 0) } }).sort((a, b) => b.long - a.long)
    let cell = skins.reduce((s, q) => s + q.long, 0) / (W * BANDS - skins.length * (2 * GAP + STEP)) * 1.004, used
    for (;; cell *= 1.02) {
      used = Array(BANDS).fill(0)
      if (skins.every((q) => { q.n = Math.ceil(q.long / cell / STEP) * STEP; q.band = used.indexOf(Math.min(...used)); q.from = used[q.band] + GAP; used[q.band] += q.n + 2 * GAP + STEP; return used[q.band] <= W })) break
    }
    const cols = new Float32Array(W * BANDS * 2 * 4).fill(-1), forms = [], bins = []
    for (const q of skins) {
      const L = q.line, m = L.length, wide = q.closed ? Math.min(...q.of.blobs.flatMap((b) => b.r)) : 9
      // (drawn smooth, a little; and its points an even way apart)
      const soft = (A, r, c) => A.map((_, i) => { let s = 0, w = 0; for (let j = -r; j <= r; j++) { const k = q.closed ? (i + j + m) % m : clamp(i + j, 0, m - 1), g = r + 1 - Math.abs(j); s += A[k][c] * g; w += g } return s / w })
      const S = [0, 1, 2, 3, 4, 5].map((c) => soft(L, c < 2 ? 2 : c < 4 ? 6 : 8, c)), first = bins.length, inner = q.kind === 'sill' ? 0.8 : clamp(0.72 * wide, 0.5, 1.3)
      q.inner = inner
      const list = piecesOf(q, seed * 131 + q.long * 1000 | 0, (p) => (cascade.falling(p[0] + p[2] * 0.3, p[1] + p[3] * 0.3, 0.4, 0.6, 0.4) ? -0.05 : 0.85))
      const at0 = forms.length
      forms.push(...list)
      for (let b = 0; b < Math.ceil(q.long); b++) {
        const mine = list.map((p, i) => { let d = Math.abs(p.s - b - 0.5); if (q.closed) d = Math.min(Math.abs(d % q.long), q.long - Math.abs(d % q.long)); return [d - p.half, i] }).filter(([d]) => d < 1.4).sort((x, y) => x[0] - y[0]).slice(0, BIN)
        bins.push(mine.map(([, i]) => at0 + i))
      }
      for (let i = -GAP; i < q.n + GAP + STEP; i++) {
        const f = q.closed ? (((i / q.n) % 1) + 1) % 1 : clamp(i / q.n), u = f * (q.closed ? m : m - 1), a = Math.floor(u), b = q.closed ? (a + 1) % m : Math.min(a + 1, m - 1), g = u - a, v = S.map((A) => lerp(A[a % m], A[b], g)), l = Math.hypot(v[2], v[3]) || 1, x = q.from + i
        cols.set([v[0], v[1], v[2] / l, v[3] / l], (q.band * 2 * W + x) * 4)
        cols.set([v[4], v[4] - v[5], inner, first + Math.min(Math.ceil(q.long) - 1, Math.floor(f * q.long))], ((q.band * 2 + 1) * W + x) * 4)
      }
    }
    const rows = new Float32Array(forms.length * (NCP + 1) * 4), bin = new Float32Array(bins.length * BIN).fill(-1)
    forms.forEach((p, i) => { p.planes.forEach((q, k) => rows.set(q, (i * (NCP + 1) + k) * 4)); rows.set([p.turn, p.half, p.round, p.hash], (i * (NCP + 1) + NCP) * 4) })
    bins.forEach((b, j) => b.forEach((i, k) => { bin[j * BIN + k] = i }))
    own.uForm.value = table(rows, NCP + 1, forms.length)
    own.uBins.value = table(bin, BIN, bins.length, THREE.RedFormat)
    own.uCols.value = table(cols, W, BANDS * 2)
    const raw = new THREE.WebGLRenderTarget(W, H, exact), where = new THREE.WebGLRenderTarget(W, H, exact), P = new THREE.WebGLRenderTarget(MW, MH, exact)
    const skin = (type) => new THREE.WebGLRenderTarget(W, H, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: true, anisotropy: 8 })
    const A = skin(THREE.HalfFloatType), B = skin(THREE.UnsignedByteType)
    own.uCell.value = cell
    pass(shapeM, where)
    own.uWhere.value = where.texture
    pass(placeM, raw)
    own.uWhere.value = raw.texture
    pass(softM, where)
    own.uWhere.value = where.texture
    pass(softM, raw) // (and once more, now that all of it is even)
    own.uWhere.value = raw.texture
    pass(skinM, A)
    pass(markM, B)
    pass(meshM, P)
    own.uSheetA.value = A.texture
    own.uSheetB.value = B.texture
    own.uWhere.value = null
    where.dispose()
    raw.dispose()
    // ---- its mesh: what lies well inside of another ridge is left out ----
    const at = new Float32Array(MW * MH * 4), id = new Int32Array(MW * MH).fill(-1), pos = [], uv = [], foot = [], ind = []
    renderer.readRenderTargetPixels(P, 0, 0, MW, MH, at)
    P.dispose()
    for (const q of skins) {
      const i0 = q.from / STEP, i1 = i0 + q.n / STEP, j0 = (q.band * BAND) / STEP, j1 = j0 + BAND / STEP - 1, others = cascade.tiers.filter((t) => t !== q.of), inn = new Map()
      if (q.closed) for (let j = j0; j <= j1; j++) at.copyWithin((j * MW + i1) * 4, (j * MW + i0) * 4, (j * MW + i0) * 4 + 4) // (its two ends are one place: not a hair apart)
      const span = (a, b) => (at[a * 4] - at[b * 4]) ** 2 + (at[a * 4 + 1] - at[b * 4 + 1]) ** 2 + (at[a * 4 + 2] - at[b * 4 + 2]) ** 2
      const hid = (k) => { if (!inn.has(k)) { const x = at[k * 4], y = at[k * 4 + 1], z = at[k * 4 + 2]; inn.set(k, others.some((t) => y < t.top - 0.7 && t.d(x, z) < -0.75)) } return inn.get(k) }
      const put = (k, i, j) => { if (id[k] < 0) { id[k] = pos.length / 3; pos.push(at[k * 4], at[k * 4 + 1], at[k * 4 + 2]); uv.push((i * STEP + 0.5) / W, (j * STEP + 0.5) / H); foot.push(at[k * 4 + 3]) } return id[k] }
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const a = j * MW + i, b = a + 1, c = a + MW, d = c + 1
        if (hid(a) && hid(b) && hid(c) && hid(d)) continue
        const [A1, B1, C1, D1] = [put(a, i, j), put(b, i + 1, j), put(c, i, j + 1), put(d, i + 1, j + 1)]
        if (span(a, d) > span(b, c)) ind.push(A1, C1, B1, B1, C1, D1); else ind.push(A1, C1, D1, A1, D1, B1)
      }
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('foot', new THREE.Float32BufferAttribute(foot, 1)).setIndex(new THREE.BufferAttribute(new Uint32Array(ind), 1))
    if (mesh.geometry !== none) mesh.geometry.dispose()
    mesh.geometry = laid.geometry = top.geometry = g
    // ---- from above ----
    const rt = new THREE.WebGLRenderTarget(n, n, exact), all = new Float32Array(n * n * 4)
    own.uTopR.value.set(-half, -half, 2 * half, 2 * half)
    stones.drawTo(topScene, cam, rt, 0, new THREE.Color(-1e3, -1e3, -1e3))
    renderer.readRenderTargetPixels(rt, 0, 0, n, n, all)
    rt.dispose()
    api.made = { cell, skins: skins.length, pieces: forms.length, tris: ind.length / 3, long: skins.reduce((s, q) => s + q.long, 0) }
    return all.filter((_, i) => i % 4 === 0)
  }
  // Where a ray from the eye meets it, no further off than far (m): { t, x, y, z }, or null (as the canyon's cliffs: canyon.js)
  function meets(from, way, far) {
    if (!mesh.visible || !of) return null
    const under = (t) => of.rockAt(from.x + way.x * t, from.z + way.z * t) >= from.y + way.y * t
    for (let t = 0.5; t < far; t += 0.12) {
      if (!under(t)) continue
      let lo = t - 0.12, hi = t
      for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (under(m)) hi = m; else lo = m }
      return { rock: null, t: hi, x: from.x + way.x * hi, y: from.y + way.y * hi, z: from.z + way.z * hi }
    }
    return null
  }
  // everything it draws with, for compileAhead (main.js), as stones.ahead has it
  const ahead = () => { const rt = stones.fieldRT, m = (x) => new THREE.Mesh(none, x); return [shapeM, placeM, softM, skinM, markM, meshM, topM].map((x) => [m(x), rt, cam, scene]).concat([[m(layM), stones.layRT, cam, scene], [m(mesh.material)]]) }
  const api = { make, meets, ahead, mesh, laid, own, made: null }
  return api
}
