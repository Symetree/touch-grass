import * as THREE from 'three'
import { bakeVert } from './shaders.js'
import { WALL_TALL, wallShapeFrag, cliffSoftFrag, cliffSkinFrag, cliffMarkFrag, cliffMeshFrag, wallVert, wallLayVert, stoneLayFrag, wallTopVert, wallTopFrag, stonesFrag } from './stoneshaders.js'
import { CRAG } from './crags.js'

// The walls of a canyon (the Rocky Dunes': CRAGS.mesa.canyon in crags.js): towering cliffs of bedded sandstone on both sides of the sand, each one single skin of rock, from under the sand at its foot
// up to its crest and some way back over the top. (The Rocky Snow's cliff is the same the other way round, going down: cliff.js.)
//
// It is what stands behind a few rows of pillars, one before the other, each to its own height: great ones that go right up, lesser ones that have broken off lower down and left a ledge, and what lies
// at their feet. All of them are cut from the same beds: the hard ones stand out, the soft ones are worn back, in lines that run on right round every pillar (bedAt in stoneshaders.js: the rocks on
// the sand have the same). Worked out once, on the card, as the map opens (wallShapeFrag), and painted as all the rocks are (stonesFrag)
//
// The game's camera goes round outside of the walls. Whichever of them it stands behind is seen through, as all rocks are that stand in its way here: sifted out pixel by pixel (SIFT in
// stoneshaders.js), more in the middle of the picture than toward its rim, in a layer that is laid over the picture (stones.front)

const W = 4096, H = 512, MW = 1025, MH = 161 // its texels, and its mesh points, along and up (as cliff.js has them)
const LINE = 1024 // points of the line its foot runs along
const FAR = 33 // (m from the middle: past that nothing is seen)
const TOP = 1024, WIDE = 60 // the picture from above: texels, m

export function createCanyon(renderer, mat, U, stones) {
  const exact = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const own = { uForm: { value: null }, uBins: { value: null }, uLine: { value: null }, uLong: { value: 1 }, uWhere: { value: null }, uSheetP: { value: null }, uSheetA: { value: null }, uSheetB: { value: null }, uTopR: { value: new THREE.Vector4(-WIDE / 2, -WIDE / 2, WIDE, WIDE) }, uFirst: { value: 0 }, uSeed: { value: 0 } }
  const defines = { WALL: 1 }, bakeMat = (frag) => mat(bakeVert, frag, { depthTest: false, depthWrite: false, defines }, { ...own, uRough: stones.look.uRough })
  const shapeM = bakeMat(wallShapeFrag), softM = bakeMat(cliffSoftFrag), skinM = bakeMat(cliffSkinFrag), markM = bakeMat(cliffMarkFrag), meshM = bakeMat(cliffMeshFrag)
  const most = { side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, defines }
  const topM = mat(wallTopVert, wallTopFrag, most, own), layM = mat(wallLayVert, stoneLayFrag, most, own)
  const nearM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...most, uniforms: { uRect: { value: new THREE.Vector4() } }, vertexShader: 'uniform vec4 uRect; out float v; void main() { v = position.y; gl_Position = vec4((position.xz - uRect.xy) / uRect.zw * 2.0 - 1.0, 0.0, 1.0); }', fragmentShader: 'in float v; out vec4 o; void main() { o = vec4(v, 0.0, 0.0, 1.0); }' })
  let mesh = null, thin = null, laid = null, above = null, near = null, of = '', kept = null, topRT = null, plan = null
  const sheet = (more) => mat(wallVert, stonesFrag, { side: THREE.DoubleSide, defines: { WET: 1, BEDS: 1, SHEET: 1, WALL: 1, LIES: 1, SIFT: 1, ...more } }, { ...stones.look, ...own, uSee: stones.own.uSee, uDepth: stones.depth })
  const topScene = new THREE.Scene(), pass = (m, rt) => { quad.material = m; stones.drawTo(scene, cam, rt) }
  function build() {
    if (mesh) return
    const g = new THREE.BufferGeometry(), at = new Float32Array(MW * MH * 3)
    for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) at.set([i, j, 0], (j * MW + i) * 3)
    g.setAttribute('position', new THREE.BufferAttribute(at, 3))
    mesh = new THREE.Mesh(g, sheet())
    thin = new THREE.Mesh(g, sheet({ THIN: 1 }))
    laid = new THREE.Mesh(g, layM)
    above = new THREE.Mesh(g, stones.lying.sheetTop(own, defines))
    near = new THREE.Mesh(new THREE.BufferGeometry(), nearM)
    const top = new THREE.Mesh(g, topM)
    for (const m of [mesh, thin, laid, above, near, top]) m.frustumCulled = false
    topScene.add(top)
  }
  const table = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t }
  // The lines their feet run along, one after the other: points an even way apart, a little further out where they are far off; which way is out into the open, closely and broadly
  function follow(crags) {
    const { rim, inland } = crags, runs = []
    for (const p of rim) { if (Math.hypot(...p) < FAR) { if (!runs.length || runs.at(-1).done) runs.push([]); runs.at(-1).push(p) } else if (runs.length) runs.at(-1).done = true }
    // (a run that goes on over the end of the ring is one)
    if (runs.length > 2 && Math.hypot(...rim[0]) < FAR && Math.hypot(...rim.at(-1)) < FAR) runs[0] = [...runs.pop(), ...runs[0]]
    const soft = (P, k) => P.map((_, i) => { let x = 0, z = 0, n = 0; for (let j = -k; j <= k; j++) { const q = P[Math.min(P.length - 1, Math.max(0, i + j))], w = k + 1 - Math.abs(j); x += q[0] * w; z += q[1] * w; n += w } return [x / n, z / n] })
    const lines = runs.map((r) => {
      const P = soft(r, 3), at = [0], much = [0]
      for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); at.push(at[i - 1] + d); much.push(much[i - 1] + d / Math.min(1.9, Math.max(0.75, Math.hypot(...P[i]) / 12))) }
      return { P, at, much }
    })
    const all = lines.reduce((s, l) => s + l.much.at(-1), 0), data = new Float32Array(LINE * 3 * 4), feet = [], cuts = []
    let i0 = 0, s0 = 0
    lines.forEach((l, k) => {
      const n = k === lines.length - 1 ? LINE - i0 : Math.round((l.much.at(-1) / all) * LINE), Q = [], S = []
      for (let i = 0, j = 0; i < n; i++) {
        const m = (i / (n - 1)) * l.much.at(-1)
        while (j < l.P.length - 2 && l.much[j + 1] < m) j++
        const f = (m - l.much[j]) / Math.max(l.much[j + 1] - l.much[j], 1e-6)
        Q.push([lerp(l.P[j][0], l.P[j + 1][0], f), lerp(l.P[j][1], l.P[j + 1][1], f)])
        S.push(s0 + lerp(l.at[j], l.at[j + 1], f))
      }
      const step = l.at.at(-1) / n, K = Math.max(2, Math.round(1.4 / step))
      const way = Q.map((_, i) => { const a = Q[Math.max(0, i - K)], b = Q[Math.min(n - 1, i + K)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d] })
      const m = Q[n >> 1], w = way[n >> 1]
      if (inland(m[0] + w[0] * 2, m[1] + w[1] * 2) < inland(m[0] - w[0] * 2, m[1] - w[1] * 2)) for (const q of way) { q[0] = -q[0]; q[1] = -q[1] }
      const unit = (v) => v.map(([x, z]) => { const d = Math.hypot(x, z) || 1; return [x / d, z / d] }), out = unit(soft(way, K)), broad = unit(soft(way, 3 * K))
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 6), b = Math.min(n - 1, i + 6), d = Math.max(S[b] - S[a], 1e-3)
        const bend = ((out[b][0] - out[a][0]) * (Q[b][0] - Q[a][0]) + (out[b][1] - out[a][1]) * (Q[b][1] - Q[a][1])) / (d * d), foot = crags.lip(Q[i][0] + out[i][0] * 0.8, Q[i][1] + out[i][1] * 0.8)
        data.set([...Q[i], ...out[i]], (i0 + i) * 4)
        data.set([bend, S[i], foot, 0], (LINE + i0 + i) * 4)
        data.set([...broad[i], 0, 0], (2 * LINE + i0 + i) * 4)
      }
      feet.push({ i0, n })
      i0 += n
      s0 += l.at.at(-1) + 57.3
      cuts.push(i0)
    })
    return { data, feet, cuts: cuts.slice(0, -1) }
  }
  // A canyon is laid out (crags.js), and its land with it: its walls are made
  function open(crags) {
    build()
    if (of !== crags.map) make(crags)
    // (the small stones that lay inside of the rock that stands there now, and those out of sight behind it)
    crags.rocks = crags.rocks.filter((o) => o.solid || crags.inland(o.x, o.z) > 3.5 || topAt(o.x, o.z) < o.y + 0.75 * o.H)
    return mesh
  }
  function make(crags) {
    of = crags.map
    plan = crags
    for (const k of ['uLine', 'uSheetP', 'uSheetA', 'uSheetB']) own[k].value?.dispose()
    const F = follow(crags)
    own.uLine.value = own.uForm.value = own.uBins.value = table(F.data, LINE, 3)
    own.uSeed.value = crags.spec.seed
    // (its mesh: none of it between one wall's end and the next one's beginning)
    const idx = [], gap = new Set()
    for (const c of F.cuts) { const i = ((c - 0.5) / (LINE - 1)) * (W / 4); for (let k = Math.floor(i) - 1; k <= Math.ceil(i); k++) gap.add(k) }
    for (let j = 0; j < MH - 1; j++) for (let i = 0; i < MW - 1; i++) if (!gap.has(i)) { const a = j * MW + i; idx.push(...((i + j) & 1 ? [a, a + MW, a + 1, a + 1, a + MW, a + MW + 1] : [a, a + MW, a + MW + 1, a, a + MW + 1, a + 1])) }
    mesh.geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1))
    const raw = new THREE.WebGLRenderTarget(W, H, exact), where = new THREE.WebGLRenderTarget(W, H, exact), P = new THREE.WebGLRenderTarget(MW, MH, exact)
    const skin = (type) => new THREE.WebGLRenderTarget(W, H, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: true, anisotropy: 4 })
    const A = skin(THREE.HalfFloatType), B = skin(THREE.UnsignedByteType)
    pass(shapeM, raw)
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
    // ---- where they come out of the sand, and how near one is to them (as the rocks' field has it: 0.6 m less how far off) ----
    const at = new Float32Array(MW * MH * 4), pos = [], ind = []
    renderer.readRenderTargetPixels(P, 0, 0, MW, MH, at)
    const foot = Array.from({ length: MW - 1 }, (_, i) => {
      for (let j = 1; j < MH; j++) {
        const k = (j * MW + i) * 4, b = ((j - 1) * MW + i) * 4, h = at[k + 1] - crags.lip(at[k], at[k + 2])
        if (h > 0) { const h0 = at[b + 1] - crags.lip(at[b], at[b + 2]), f = h0 < 0 ? h0 / (h0 - h) : 0; return [lerp(at[b], at[k], f), lerp(at[b + 2], at[k + 2], f)] }
      }
      return [at[i * 4], at[i * 4 + 2]]
    })
    const span = [[-1.5, 2.1], [0, 0.6], [0.6, 0]] // (m out from there: what is written)
    for (let i = 0; i < MW - 1; i++) {
      const l = Math.min(LINE - 1, Math.round(((i * 4 + 0.5) / W) * (LINE - 1))) * 4, ox = F.data[l + 2], oz = F.data[l + 3], [x, z] = foot[i]
      for (const [d, v] of span) pos.push(x + ox * d, v, z + oz * d)
      if (i < MW - 2 && !gap.has(i)) for (let k = 0; k < 2; k++) { const a = i * 3 + k; ind.push(a, a + 1, a + 3, a + 1, a + 4, a + 3) }
    }
    near.geometry.dispose()
    near.geometry = new THREE.BufferGeometry()
    near.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    near.geometry.setIndex(ind)
    // ---- from above: for the cursor ----
    topRT ??= new THREE.WebGLRenderTarget(TOP, TOP, exact)
    stones.drawTo(topScene, cam, topRT, 0, new THREE.Color(-99, 0, 0))
    kept = new Float32Array(TOP * TOP * 4)
    renderer.readRenderTargetPixels(topRT, 0, 0, TOP, TOP, kept)
    topRT.dispose()
  }
  // how high the rock stands at (x, z) (m; -99: there is none)
  function topAt(x, z) {
    const u = Math.floor(((x + WIDE / 2) / WIDE) * TOP), v = Math.floor(((z + WIDE / 2) / WIDE) * TOP)
    return u < 0 || v < 0 || u >= TOP || v >= TOP ? -99 : kept[(v * TOP + u) * 4]
  }
  // whether the wall by (x, z) is seen through from there (as wallVert has it: vK past its half)
  function clear(from, x, z) {
    const e = 1.6, nx = plan.inland(x + e, z) - plan.inland(x - e, z), nz = plan.inland(x, z + e) - plan.inland(x, z - e), dx = from.x - x, dz = from.z - z
    const away = Math.hypot(dx, dz), by = Math.min(1, Math.max(0, (16 - away) / 7)), b = by * by * (3 - 2 * by)
    return (dx * nx + dz * nz) / (Math.max(away, 1) * Math.max(Math.hypot(nx, nz), 1e-6)) < lerp(-0.165, 0.21, b)
  }
  // Where a ray from the eye meets one of them, no further off than far (m): { t, x, y, z }, or null. (Not where one is seen through)
  function meets(from, way, far) {
    if (!mesh?.visible || !kept) return null
    for (let t = 0.5; t < far; t += 0.12) {
      const x = from.x + way.x * t, y = from.y + way.y * t, z = from.z + way.z * t
      if (topAt(x, z) < y) continue
      if (clear(from, x, z)) continue
      let lo = t - 0.12, hi = t
      for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (topAt(from.x + way.x * m, from.z + way.z * m) < from.y + way.y * m) lo = m; else hi = m }
      return { rock: null, t: hi, x: from.x + way.x * hi, y: from.y + way.y * hi, z: from.z + way.z * hi }
    }
    return null
  }
  // everything it draws with, for compileAhead (main.js), as stones.ahead has it
  function ahead() {
    build()
    const rt = stones.fieldRT, m = (x) => new THREE.Mesh(quad.geometry, x)
    return [[m(shapeM), rt, cam, scene], [m(softM), rt, cam, scene], [m(skinM), rt, cam, scene], [m(markM), rt, cam, scene], [m(meshM), rt, cam, scene], [m(topM), rt, cam, scene], [m(layM), stones.layRT, cam, scene], [m(nearM), stones.nearRT, cam, scene], [m(above.material), rt, cam, scene], [mesh], [thin]]
  }
  return { open, ahead, topAt, meets, get mesh() { return mesh }, get thin() { return thin }, get laid() { return laid }, get above() { return above }, get near() { return near }, own, nearM, TALL: WALL_TALL }
}
const lerp = (a, b, t) => a + (b - a) * t
