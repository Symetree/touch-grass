import * as THREE from 'three'
import { formFieldFrag, bakeVert, SEE } from './shaders.js'
import { RAY_S, RAY_C, STONE_UP, ROUGH, stonePointFrag, stoneDepthFrag, stoneEaseFrag, stoneSmoothFrag, stoneMeshFrag, stoneSkinFrag, stoneMarkFrag, stonesVert, stonesFrag, stoneLayVert, stoneLayFrag, stoneNearVert, stoneNearFrag } from './stoneshaders.js'
import { SHAPES, SHAPE, ROWT, shapeTable, COATS } from './rockkinds.js'
import { createLying } from './lying.js'

// The rocks: made from their recipes (rockkinds.js), drawn, and what everything round them reads. One engine for any map: a map
// says which shapes it uses (its kit), where each rock stands (its plan), what stone they are of and what lies on them (its look).
//
// A shape is worked out on the card, once, as a map that uses it opens. It is kept as a picture: how far out it reaches along each of a fan of rays (stoneRay in
// stoneshaders.js):
//   points   how far out it reaches each way (uFormP): the mesh, and what the cursor and the clippings meet
//   skin     which way it faces, its worn edges and creases, how much sky it sees (uSkinA); and its markings (uSkinB)
// And for the others:
//   lay      the rocks laid down along the light: how high one stands in the way of each ray (uFormS). What lies lower on that ray is in its shadow, on
//            the ground, on another rock or on itself
//   field    how near the nearest rock is, and the shadow on the ground, softer the higher what casts it (uRock, as rocks.js has it)

const N = 129 // points to a side of a shape
const CLASS = { giant: 0, boulder: 1, stone: 2 } // (their sizes: SHAPES in rockkinds.js)
const SKIN = [768, 384, 160], DEEP = [1024, 768, 320] // the skins' texels to a side, by size; and of the picture they are made from
const LRES = 2048, FRES = { dry: 1536, wet: 2048 } // of the light's picture, and of the field's (finer where water runs round them)
const RIMS = 24, RIMN = 32 // (how many heights of a shape its outline is kept at, and how many bearings)
const clamp01 = (x) => Math.min(1, Math.max(0, x))
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const NCOAT = 5
// Chance, the same each time: four numbers to a point of a small block, which their faces and the noises on them are read from (CUT in stoneshaders.js). (Worked out for each point
// of the picture instead, as it first was, they took half as long again as all the rest of a rocky map.)
function chances() {
  const all = new Uint8Array(ROUGH ** 3 * 4)
  let a = 90217
  for (let i = 0; i < all.length; i++) {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    all[i] = (t ^ (t >>> 14)) >>> 24
  }
  const tex = new THREE.Data3DTexture(all, ROUGH, ROUGH, ROUGH)
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}
export { RIMN }

export function createStones(renderer, mat, U) {
  const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }
  const exact = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const bakeMat = (frag, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: bakeVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false })
  // (drawn with nothing cleared but what clear says)
  function drawTo(what, eye, rt, layer = 0, clear = null) {
    const was = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(rt, layer)
    if (clear !== null) {
      const c = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha()
      renderer.setClearColor(clear, 1)
      renderer.clear()
      renderer.setClearColor(c, a)
    }
    renderer.render(what, eye)
    renderer.autoClear = auto
    renderer.setRenderTarget(was)
  }
  const pass = (m, rt, layer = 0) => { quad.material = m; drawTo(scene, cam, rt, layer) }

  // ---- what is kept: of the kit in use alone (nothing of it on the card until a map with rocks is opened) ----
  const blank = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1)
  blank.needsUpdate = true
  const stack = (n, layers, type) => {
    const rt = new THREE.WebGLArrayRenderTarget(n, n, layers, { depthBuffer: false })
    return Object.assign(rt.texture, { type, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, anisotropy: 4 }), rt
  }
  const shrink = (tex) => { // (three makes no smaller copies of a stack it has drawn)
    const gl = renderer.getContext()
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(tex).__webglTexture)
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
    renderer.state.unbindTexture()
  }
  // (what all of its passes read)
  const own = { uForm: { value: null }, uFormP: { value: null }, uShape: { value: 0 }, uSide: { value: N }, uDepthMap: { value: null }, uRawMap: { value: null }, uSpan: { value: 3 }, uSee: { value: 1 }, uSteep: { value: 3 }, uStep: { value: 1 } }
  const pointM = bakeMat(stonePointFrag, own), depthM = bakeMat(stoneDepthFrag, own), easeM = bakeMat(stoneEaseFrag, own), smoothM = bakeMat(stoneSmoothFrag, own), meshM = bakeMat(stoneMeshFrag, own), skinM = bakeMat(stoneSkinFrag, own), markM = bakeMat(stoneMarkFrag, own)
  const K = { kit: '', list: [], first: [0, 0, 0], points: null, rims: [], rts: [], pointRT: null } // (list: its shapes, by their number in SHAPES, the giants first, then the boulders; first: where each size begins in it)
  const depthRT = DEEP.map((n) => [0, 1, 2].map(() => new THREE.WebGLRenderTarget(n, n, { ...exact, format: THREE.RedFormat })))
  const classOf = (v) => (v < K.first[1] ? 0 : v < K.first[2] ? 1 : 2)
  function build(names) {
    const key = names.join()
    if (key === K.kit) return
    K.kit = key
    for (const rt of K.rts) rt.dispose()
    own.uForm.value?.dispose()
    const all = names.map((s) => SHAPE[s]), by = [0, 1, 2].map((c) => all.filter((v) => CLASS[SHAPES[v].size] === c))
    K.list = by.flat()
    K.first = [0, by[0].length, by[0].length + by[1].length]
    K.rims = []
    const n = K.list.length
    const tex = new THREE.DataTexture(shapeTable(K.list), ROWT, n, THREE.RGBAFormat, THREE.FloatType)
    tex.needsUpdate = true
    own.uForm.value = tex
    K.pointRT = new THREE.WebGLRenderTarget(N, N * n, exact)
    const meshRT = new THREE.WebGLRenderTarget(N, N * n, exact) // (the points drawn; the first ones only say where about to look)
    const stacks = (type) => by.map((l, c) => (l.length ? stack(SKIN[c], l.length, type) : null)), A = stacks(THREE.HalfFloatType), B = stacks(THREE.UnsignedByteType)
    K.rts = [meshRT, ...A, ...B].filter(Boolean)
    own.uSide.value = N
    own.uFormP.value = null
    pass(pointM, K.pointRT)
    own.uFormP.value = K.pointRT.texture
    for (let v = 0; v < n; v++) {
      const k = classOf(v), layer = v - K.first[k], asp = SHAPES[K.list[v]].asp
      own.uShape.value = v
      own.uSide.value = DEEP[k]
      own.uSpan.value = (SKIN[k] * 0.0042) / Math.sqrt(Math.max(asp[0] * asp[1], 0.25))
      own.uDepthMap.value = null
      let [raw, a, b] = depthRT[k]
      own.uFormP.value = K.pointRT.texture
      pass(depthM, raw)
      own.uRawMap.value = null
      let from = raw
      for (const step of [32, 16, 8, 4, 2, 1]) {
        own.uDepthMap.value = from.texture
        own.uStep.value = step
        pass(easeM, b)
        from = b
        ;[a, b] = [b, a]
      }
      own.uRawMap.value = raw.texture
      for (const step of [1, 0]) {
        own.uDepthMap.value = a.texture
        own.uStep.value = step
        pass(smoothM, b)
        ;[a, b] = [b, a]
      }
      own.uDepthMap.value = a.texture
      own.uSide.value = SKIN[k]
      pass(skinM, A[k], layer)
      pass(markM, B[k], layer)
      own.uSide.value = N
      own.uFormP.value = null
      meshRT.viewport.set(0, v * N, N, N)
      pass(meshM, meshRT)
    }
    own.uFormP.value = meshRT.texture
    for (const rt of [...A, ...B]) if (rt) shrink(rt.texture)
    skinU.forEach((u, k) => { u.uSkinA.value = A[k]?.texture ?? blank; u.uSkinB.value = B[k]?.texture ?? blank; u.uFirst.value = K.first[k] })
    for (const rt of depthRT.flat()) rt.dispose() // (wanted no more)
    K.points = new Float32Array(N * N * n * 4)
    renderer.readRenderTargetPixels(meshRT, 0, 0, N, N * n, K.points)
    K.pointRT.dispose()
    K.pointRT = meshRT
  }
  // How far out the surface lies along the ray through (x, y, z), over how far that point does: more than 1, the point is inside
  function reach(v, x, y, z) {
    // (which of its rays passes through that: looked for by halves, as in stoneNearFrag)
    const P = K.points, q = Math.hypot(x, z), h = Math.max(y, 0), hx = q > 1e-6 ? x / q : 1, hz = q > 1e-6 ? z / q : 0, A = Math.abs(hx) + Math.abs(hz), flat = SHAPES[K.list[v]].flat
    let lo = 0, hi = 1
    for (let i = 0; i < 12; i++) {
      const c = (lo + hi) / 2
      if ((q - flat * c) * (1 - c) > ((h - (RAY_S * (1 - c)) / (1 - c + (RAY_C * c) / A)) * c) / A) lo = c; else hi = c
    }
    const far = (lo + hi) / 2, px = (hx * far) / A, pz = (hz * far) / A
    const u = clamp01((px + pz + 1) / 2) * (N - 1), w = clamp01((px - pz + 1) / 2) * (N - 1)
    const i = Math.min(N - 2, Math.floor(u)), j = Math.min(N - 2, Math.floor(w)), f = u - i, g = w - j, at = (a, b) => P[((v * N + b) * N + a) * 4 + 3]
    const r = (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
    return r / Math.max(Math.hypot(q - flat * far, y - (RAY_S * (1 - far)) / (1 - far + (RAY_C * far) / A)), 1e-6)
  }

  // ---- drawn ------------------------------------------------------------------------------------------------
  const group = new THREE.Group()
  group.visible = false
  const dryPools = new THREE.DataTexture(new Float32Array([-99, -99, 0, -99]), 1, 1, THREE.RGBAFormat, THREE.FloatType)
  dryPools.needsUpdate = true
  const look = { uStoneR: { value: new THREE.Vector4() }, uStoneK: { value: new THREE.Vector4(1, 0.07, 0.8, 0.6) }, uFootC: { value: new THREE.Vector3(1, 1, 1) }, uDeepK: { value: new THREE.Vector4() },
    uWetK: { value: new THREE.Vector4(0.05, 0.1, 0, 0) }, uPools: { value: dryPools }, uWaterC: { value: new THREE.Vector3(0.72, 0.95, 1.02) },
    uRough: { value: chances() },
    uCoat: { value: Array.from({ length: NCOAT * 5 }, () => new THREE.Vector4()) }, uCoats: { value: 0 } }
  const skinU = SKIN.map(() => ({ uSkinA: { value: blank }, uSkinB: { value: blank }, uFirst: { value: 0 } })) // (of each size: its skins, and which shape the first of them is of)
  // What draws them, for each size: on a map with water about them (wet), by the Volcano's magma (hot), over a deep valley (high), by a river over one (brink), or none of these (dry); thin: those of the tall ones that stand in the way of the
  // view (main.js lays them over the picture). Made when a map first asks for them
  // (lies: with a layer of its own lying on them: lying.js)
  const DEFS = { dry: {}, wet: { WET: 1 }, hot: { HOT: 1, FIRES: 1 }, high: { ABYSS: 1 }, brink: { WET: 1, ABYSS: 1 }, sandy: { WET: 1, BEDS: 1, SIFT: 1 } }, made = {}
  let uDepth = { value: null } // (the picture's: main.js)
  const lying = createLying(renderer, mat, U, { own: { uFormP: own.uFormP }, look: { uCoat: look.uCoat, uCoats: look.uCoats, uDeepK: look.uDeepK }, skins: skinU })
  Object.assign(look, lying.L, { uLieK: { value: new THREE.Vector4() } })
  const skinsOf = (kind, thin = false, lies = false) => (made[`${kind} ${thin} ${lies}`] ??= skinU.map((u) => mat(stonesVert, stonesFrag, { side: THREE.DoubleSide, defines: { ...DEFS[kind], ...(thin && { THIN: 1 }), ...(lies && { LIES: 1 }) } }, { uFormP: own.uFormP, uSee: own.uSee, ...look, ...u, ...(thin && { uDepth }) })))
  // the layer that lies loose on them, of a look's coats: its last, if that is one
  const looseOf = (coats = []) => {
    const [name, , other] = coats.at(-1) ?? [], c = name && { ...COATS[name], ...other }
    return c?.loose && c.up >= 0.5 ? c.loose : null
  }
  const most = { side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }
  const layM = mat(stoneLayVert, stoneLayFrag, most, { uFormP: own.uFormP, uLow: { value: 0 } })
  const nearM = mat(stoneNearVert, stoneNearFrag, most, { uFormP: own.uFormP, uCutAt: { value: -1e3 } })
  const grid = (step) => { // a shape's points, every step-th of them
    const g = new THREE.InstancedBufferGeometry(), n = (N - 1) / step + 1, at = new Float32Array(n * n * 3), idx = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) at.set([i * step, j * step, 0], (j * n + i) * 3)
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1
      if ((i < (n - 1) / 2) === (j < (n - 1) / 2)) idx.push(a, c, b, b, c, d) // (its diagonals run round the foot, not across it)
      else idx.push(a, c, d, a, d, b)
    }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3))
    g.setIndex(idx)
    g.instanceCount = 0
    return g
  }
  // by how finely they are drawn: how large it is, and how near one comes to it
  const size = (o) => Math.max(o.H, 0.8 * Math.max(o.L, o.W))
  const SETS = [[0, 1], [0, 2], [0, 4], [1, 2], [1, 4], [1, 8], [2, 4], [2, 8], [2, 16]].map(([skin, step]) => ({ skin, step }))
  const setOf = (o, off = Math.max(6, Math.hypot(o.x, o.z) - 4)) => {
    const near = size(o) / off, k = classOf(o.v)
    return 3 * k + (k === 0 ? (near > 0.3 ? 0 : near > 0.12 ? 1 : 2) : k === 1 ? (near > 0.09 ? 0 : near > 0.026 ? 1 : 2) : near > 0.022 ? 0 : near > 0.01 ? 1 : 2)
  }
  const layScene = new THREE.Scene(), nearScene = new THREE.Scene(), thinScene = new THREE.Scene()
  let nearMesh = null, rocks = [], kind = 'dry', thin = false, loose = null, fresh = false // (loose: the layer that lies on them; fresh: it has yet to be laid)
  const give = (g, list, room = list.length) => {
    g.dispose() // (what it held before is let go of; and three never draws more of them than it held the first time, until it is)
    const A = new Float32Array(room * 4), B = A.slice(), C = A.slice(), E = A.slice(), D = new Float32Array(room)
    fill(list, A, B, C, E, D)
    for (const [name, a, n] of [['iA', A, 4], ['iB', B, 4], ['iC', C, 4], ['iE', E, 4], ['iD', D, 1]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, n))
    g.instanceCount = list.length
  }
  const fill = (list, A, B, C, E, D) => {
    list.forEach((o, i) => {
      A.set([o.x, o.y, o.z, o.yaw], i * 4)
      B.set([o.L, o.H, o.W, o.v], i * 4)
      C.set([o.lx, o.lz, o.flip, o.h], i * 4)
      E.set([o.hue, o.share, o.tone, o.solid ? 1 : 0], i * 4)
      D[i] = Math.min(1, o.low / o.H)
    })
  }
  // The nearest are drawn first, so what they hide is not painted for nothing: put in order again whenever the camera has gone some way round them
  // (not where something lies loose on them: that goes by their numbers). And where they are many and all large (byEye) each is drawn as finely as it is seen from there
  const from = { x: 1e3, z: 1e3 }
  let byEye = false
  function inOrder({ x, y, z }) {
    if (loose || Math.hypot(x - from.x, z - from.z) < 0.08 * Math.hypot(x, z)) return
    from.x = x; from.z = z
    const off = new Map(rocks.map((o) => [o, Math.hypot(o.x - x, o.y + 0.5 * o.H - y, o.z - z)])), set = byEye && new Map(rocks.map((o) => [o, setOf(o, Math.max(4, off.get(o) - 0.5 * size(o)))]))
    SETS.forEach((s, i) => {
      if (!s.list || !(byEye || s.list.length > 1)) return
      const g = s.mesh.geometry, list = (byEye ? rocks.filter((o) => set.get(o) === i) : [...s.list]).sort((a, b) => off.get(a) - off.get(b))
      if (list.length === s.list.length && list.every((o, j) => o === s.list[j])) return
      s.list = list
      fill(list, ...['iA', 'iB', 'iC', 'iE', 'iD'].map((k) => { g.attributes[k].needsUpdate = true; return g.attributes[k].array }))
      g.instanceCount = list.length
      s.mesh.visible = s.laid.visible = s.thin.visible = list.length > 0
    })
  }
  function raise() {
    if (!nearMesh) {
      for (const s of SETS) {
        const g = grid(s.step)
        s.mesh = new THREE.Mesh(g, skinsOf(kind, false, !!loose)[s.skin])
        s.laid = new THREE.Mesh(g, layM)
        s.thin = new THREE.Mesh(g, s.mesh.material)
        s.mesh.frustumCulled = s.laid.frustumCulled = s.thin.frustumCulled = false
        group.add(s.mesh)
        thinScene.add(s.thin)
        layScene.add(s.laid)
      }
      const g = new THREE.InstancedBufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3))
      g.setIndex([0, 1, 2, 2, 1, 3])
      nearMesh = new THREE.Mesh(g, nearM)
      nearMesh.frustumCulled = false
      nearScene.add(nearMesh)
    }
    SETS.forEach((s, i) => {
      const list = rocks.filter((o) => setOf(o) === i)
      give(s.mesh.geometry, s.list = list, byEye ? rocks.length : list.length)
      from.x = 1e3
      s.mesh.visible = s.laid.visible = s.thin.visible = list.length > 0
    })
    give(nearMesh.geometry, rocks)
  }

  // ---- what the others read ------------------------------------------------------------------------------------
  const layRT = new THREE.WebGLRenderTarget(4, 4, { ...half, format: THREE.RedFormat }), nearRT = new THREE.WebGLRenderTarget(4, 4, { ...half, format: THREE.RedFormat })
  const fields = { dry: new THREE.WebGLRenderTarget(4, 4, { ...half, format: THREE.RGFormat }), wet: new THREE.WebGLRenderTarget(4, 4, half) } // (wet: with the Stream's white water at them besides, in b and a: rocks.js)
  let fieldRT = fields.dry
  const rect = new THREE.Vector4(-1, -1, 2, 2)
  const fieldM = bakeMat(formFieldFrag, { uNear: { value: nearRT.texture }, uFormS: { value: layRT.texture }, uFormL: U.uFormL, uRect: { value: rect }, uTerrain: U.uTerrain, uTerrRect: U.uTerrRect, uKey: U.uKey, uCutAt: nearM.uniforms.uCutAt, uRim: U.uRim, uBrink: U.uBrink, uShy: { value: 0 } })
  let drawn = '', laid = '', on = false, eye = null, cut = NaN

  // ---- a map's rocks ------------------------------------------------------------------------------------------------
  function take(kit, list) {
    build(kit)
    const at = Object.fromEntries(K.list.map((v, i) => [SHAPES[v].name, i]))
    rocks = list.filter((o) => at[o.shape] !== undefined)
    for (const o of rocks) { o.v = at[o.shape]; o.c = Math.cos(o.yaw); o.s = Math.sin(o.yaw); o.r = Math.sqrt(o.L * o.W) }
  }
  // How high some rocks stand, seen from above: n x n points over the square w m each way round the middle (-1e3: none there). For a land that is laid out round them (cascade.js): before it is, and before open
  function tops(kit, list, w, n) {
    take(kit, list)
    raise()
    const way = U.uFormL.value.clone(), was = U.uFormSR.value.clone(), low = layM.uniforms.uLow.value, rt = new THREE.WebGLRenderTarget(n, n, { ...half, format: THREE.RedFormat }), read = new THREE.WebGLRenderTarget(n, n, exact), all = new Float32Array(n * n * 4)
    const copy = bakeMat('uniform sampler2D t; out vec4 o; void main() { o = vec4(texelFetch(t, ivec2(gl_FragCoord.xy), 0).r); }', { t: { value: rt.texture } })
    // (laid down along a light from right overhead)
    U.uFormL.value.set(0, 0)
    U.uFormSR.value.set(-w, -w, 2 * w, 2 * w)
    layM.uniforms.uLow.value = 0
    if (more) layScene.remove(more)
    drawTo(layScene, cam, rt, 0, new THREE.Color(-1e3, -1e3, -1e3))
    if (more) layScene.add(more)
    pass(copy, read)
    renderer.readRenderTargetPixels(read, 0, 0, n, n, all)
    U.uFormL.value.copy(way)
    U.uFormSR.value.copy(was)
    layM.uniforms.uLow.value = low
    drawn = laid = ''
    for (const o of [rt, read, copy]) o.dispose()
    return all.filter((_, i) => i % 4 === 0)
  }
  // The map opens, or its plan has changed. kit: the shapes it uses, by name; list: its rocks [{ shape, x, y (its foot), z, H, L, W (m: its height, half its length and
  // width), yaw, lx, lz (how far it leans), flip, h (its hash), hue, share, tone, low (how high it casts a shadow under a low sun), solid (it holds the land up: never seen through) }]; wet: whether
  // there is water about them; wide: the window of the shadows and the field (m); floor: lower than any of them stands (m). The land has to be baked before this
  function open(kit, list, { wet = false, wide = 56, floor = -9, pools = null, shy = 0 } = {}) {
    take(kit, list)
    look.uPools.value = pools ?? dryPools
    byEye = Boolean(pools)
    fieldM.uniforms.uShy.value = shy
    NONE.setRGB(floor, floor, floor)
    const f = wet ? 'wet' : 'dry'
    if (fieldRT !== fields[f]) fieldRT.dispose()
    fieldRT = fields[f]
    layRT.setSize(LRES, LRES)
    nearRT.setSize(FRES[f], FRES[f])
    fieldRT.setSize(FRES[f], FRES[f])
    rect.set(-wide / 2, -wide / 2, wide, wide)
    raise()
    drawn = laid = ''
    cut = NaN
    fresh = true
  }
  // What stone they are of, and what lies on them. rows: the ramps' rows by name (stone, stone2, stone3, crust, crust2, moss, cover); coats: [[name, how much of it
  // there is (1), what else is changed of it], ..], lowest first; deep: how deep the last one lies on them (m: snow); k: how far their faces differ, how much of the
  // other hues, how plainly their tones part; foot: the colour the ground throws up under them; meet: how dark they are down where they meet it (1); as: what draws them (dry, wet,
  // hot: DEFS); seen: whether tall ones that stand in the way are seen through; wet: [how high over the water they are wet (m), how much darker that is, how it shines, how green its film],
  // water: the colour the water throws up under them
  // joins: what lies loose on them and what lies on the ground are the same, and run into each other at their feet
  let coats = [], one = false
  function wear({ rows, coats: list = [], deep = 0, k = [0.07, 0.8, 0.6], foot = [1, 1, 1], meet = 1, as = 'dry', seen = false, wet = [0.05, 0.1, 0, 0], water = [0.72, 0.95, 1.02], joins = false }) {
    kind = as
    one = joins
    thin = seen
    loose = looseOf(list)
    fresh = true
    for (const s of SETS) if (s.mesh) { s.mesh.material = skinsOf(kind, false, !!loose)[s.skin]; s.thin.material = thin ? skinsOf(kind, true, !!loose)[s.skin] : s.mesh.material }
    if (loose) look.uLieK.value.set(loose.line, loose.soft, joins ? 1 : 0, loose.shade)
    look.uWetK.value.set(...wet)
    look.uWaterC.value.set(...water)
    look.uStoneR.value.set(rows.stone, rows.stone2, rows.stone3, meet)
    look.uStoneK.value.set(look.uStoneK.value.x, ...k)
    look.uFootC.value.set(...foot)
    coats = list.slice(0, NCOAT).map(([name, much = 1, other]) => ({ name, much, ...COATS[name], ...other }))
    look.uCoats.value = coats.length
    look.uDeepK.value.set(Math.max(coats.length - 1, 0), deep, 0, 0)
    coats.forEach((c, i) => {
      const V = look.uCoat.value, a = (c.side[1] * Math.PI) / 180
      V[i * 5].set(c.up, c.side[0] * Math.cos(a), c.side[0] * Math.sin(a), c.low[0])
      V[i * 5 + 1].set(c.low[1], c.crease, c.edge, c.broad)
      V[i * 5 + 2].set(c.dab, c.line, c.soft, c.share)
      V[i * 5 + 3].set(rows[c.row], c.tone, c.sun, c.strong)
      V[i * 5 + 4].set(c.own, c.thick, c.much, c.down ?? 0)
    })
  }
  // how much of one of them there is now (snow, as it falls and melts; dust, as the wind brings it), and how much there will be
  function coat(name, much, soon = much) {
    const i = coats.findIndex((c) => c.name === name)
    if (i < 0) return
    look.uCoat.value[i * 5 + 4].z = coats[i].now = much
    coats[i].soon = soon
  }
  // Each frame: the shadows, when the light has moved. sun: the way to the light, strength: how strong it is (0: only the sky's), clear: how clear the weather; eye1: the
  // game's camera (null: seen by another, which sees all of them); reachMax: how long a shadow grows at most (m for each m up); level: the water's (m, or null); wetTop: how high over it they are
  // wet now (m); by: what else the field goes by (a word). True: the field has been drawn afresh
  const NONE = new THREE.Color(-9, -9, -9) // (lower than anything stands)
  function update({ sun, strength, clear = 1, cam: eye1 = null, reachMax = 2.6, level = null, wetTop = null, by = '' }) {
    group.visible = on = true
    eye = eye1
    if (eye1) inOrder(eye1.position)
    own.uSee.value = eye1 ? 1 : 0
    look.uStoneK.value.x = clear
    if (fresh) {
      fresh = false
      if (loose) lying.open(SETS.filter((s) => s.mesh.visible).map((s) => [s.mesh.geometry, s.skin]), top, loose.rim, loose.deep, loose.shape, one)
      else lying.close()
    }
    if (loose) { const c = coats.at(-1); lying.amount(c.soon ?? c.much, c.now ?? c.much) }
    if (wetTop !== null) look.uWetK.value.x = wetTop
    const l = Math.hypot(sun.x, sun.z) || 1, k = Math.min(l / Math.max(sun.y, 0.02), reachMax)
    U.uFormL.value.set((sun.x / l) * k, (sun.z / l) * k)
    layM.uniforms.uLow.value = sstep(0.9, 2.2, k) // (from 48 degrees down to 24)
    U.uFormS.value = layRT.texture
    U.uFormSR.value.copy(rect)
    U.uRock.value = fieldRT.texture
    U.uRockRect.value.copy(rect)
    const at = level === null ? -1e3 : Math.round(level * 250) / 250, wet = at !== cut
    if (wet) {
      cut = nearM.uniforms.uCutAt.value = at
      drawTo(nearScene, cam, nearRT, 0, BLACK)
    }
    const lay = `${U.uFormL.value.x.toFixed(3)} ${U.uFormL.value.y.toFixed(3)}`, now = `${lay} ${strength.toFixed(2)} ${by}`
    if (now === drawn && !wet) return false
    drawn = now
    if (lay !== laid) { laid = lay; drawTo(layScene, cam, layRT, 0, NONE) }
    pass(fieldM, fieldRT)
    return true
  }
  const BLACK = new THREE.Color(0, 0, 0)
  // something else that stands in the light's way, laid down with the rocks (a headland's drop: cliff.js; null: nothing)
  // (from1: the same as it is drawn from above, for what lies on it: lying.js)
  // (by1: the same as how near it is, 0.6 m less how far off, over the ground as nearRT has it: canyon.js)
  // (thin1: that of it that is seen through, for front; where it stands before the camera it always does)
  let more = null, top = null, by = null, veil = null
  function also(m, from1 = null, by1 = null, thin1 = null) {
    if (m === more) return
    if (veil) thinScene.remove(veil)
    if ((veil = thin1)) thinScene.add(veil)
    top = from1
    fresh = true
    if (more) layScene.remove(more)
    if ((more = m)) layScene.add(m)
    if (by) nearScene.remove(by)
    if ((by = by1)) { by.material.uniforms.uRect.value = rect; nearScene.add(by) }
    cut = NaN
    drawn = laid = ''
  }
  function leave() {
    also(null)
    lying.close()
    if (!on) return
    on = group.visible = false
    U.uRockRect.value.set(0, 0, 0, 0)
    for (const rt of [layRT, nearRT, fieldRT]) rt.dispose() // (what a shape looks like is kept, for when one comes back)
  }

  // ---- met by the cursor and the clippings ----------------------------------------------------------------------
  // a world point in a rock's own frame
  function into(o, x, y, z, p) {
    const h = y - o.y, dx = x - o.x, dz = z - o.z
    p[0] = (dx * o.c + dz * o.s - o.lx * h) / o.L
    p[1] = h / o.H
    p[2] = ((-dx * o.s + dz * o.c - o.lz * h) / o.W) * o.flip
    return p
  }
  const _p = [0, 0, 0]
  const inside = (o, x, y, z) => { into(o, x, y, z, _p); return _p[1] >= 0 && reach(o.v, _p[0], _p[1], _p[2]) > 1 }
  const wide = (o) => 1.35 * Math.max(o.L, o.W) + 0.15 * o.H
  // how high the rock o stands over (x, z), or -Infinity
  function heightOf(o, x, z) {
    let hi = o.y + 1.25 * o.H, lo = o.y, step = (hi - lo) / 14
    let y = hi
    while (y > lo && !inside(o, x, y, z)) y -= step
    if (y <= lo) return -Infinity
    lo = y; hi = y + step
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (inside(o, x, m, z)) lo = m; else hi = m }
    return lo
  }
  const clampS = (g) => Math.max(-2.5, Math.min(2.5, g))
  // The top of the highest rock over (x, z), where it stands higher than o.y: how high (o.y) and how it slopes there
  // (o.gx, o.gz). False: there is none (as rocks.js has it)
  function topAt(x, z, o) {
    if (!on) return false
    let found = false
    for (const k of rocks) {
      const w = wide(k)
      if (k.y + 1.25 * k.H < o.y || Math.abs(x - k.x) > w || Math.abs(z - k.z) > w) continue
      const h = heightOf(k, x, z)
      if (h <= o.y) continue
      const e = 0.05 * k.r + 0.01, a = heightOf(k, x + e, z), b = heightOf(k, x - e, z), c = heightOf(k, x, z + e), d = heightOf(k, x, z - e)
      o.y = h
      o.gx = clampS((Math.max(a, k.y) - Math.max(b, k.y)) / (2 * e))
      o.gz = clampS((Math.max(c, k.y) - Math.max(d, k.y)) / (2 * e))
      found = true
    }
    return found
  }
  // how far the rock o stands in front of the middle of the view, seen from (x, z) (0 .. 1: as in stonesVert)
  function inFront(o, x, z) {
    const M = U.uAim.value, bx = x - M.x, bz = z - M.z
    return o.solid || o.y + o.H - M.y < Math.max(SEE.tall * Math.min(1, Math.max(0.7, U.uCamPos.value.distanceTo(M) / 11)), STONE_UP * Math.hypot(o.x - M.x, o.z - M.z)) ? 0 : 1 - sstep(SEE.near, SEE.far, ((x - o.x) * bx + (z - o.z) * bz) / Math.max(bx * bx + bz * bz, 1e-6))
  }
  // Those that do, into target, for main.js to lay over the picture. False: there is none in view
  const _frustum = new THREE.Frustum(), _m4 = new THREE.Matrix4(), _ball = new THREE.Sphere(), _was = new THREE.Color()
  function front(target) {
    if (!on || !eye || !thin) return false
    _frustum.setFromProjectionMatrix(_m4.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse))
    const { x, z } = eye.position
    if (!veil && !rocks.some((o) => {
      if (inFront(o, x, z) <= 0) return false
      _ball.center.set(o.x, o.y + 0.5 * o.H, o.z)
      _ball.radius = Math.hypot(wide(o), 0.62 * o.H)
      return _frustum.intersectsSphere(_ball)
    })) return false
    const a = renderer.getClearAlpha()
    renderer.getClearColor(_was)
    renderer.setClearColor(0, 0)
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(thinScene, eye)
    renderer.setClearColor(_was, a)
    return true
  }
  // Whether the rock o is seen through, more than not, the way a ray goes from the eye (as in stonesFrag)
  const _v = new THREE.Vector3()
  function clearAt(o, from, way) {
    if (!eye || eye.position.distanceToSquared(from) > 1e-4) return false
    const k = inFront(o, eye.position.x, eye.position.z)
    if (k <= 0) return false
    _v.set(way.x, way.y, way.z).transformDirection(eye.matrixWorldInverse)
    const t = -_v.z * Math.tan((eye.fov * Math.PI) / 360)
    return t > 0 && 1 - k * (1 - sstep(SEE.clear, SEE.whole, Math.hypot(_v.x / t / SEE.wide, _v.y / t))) < 0.5
  }
  // The first rock a ray from the eye meets (it goes through one where that is seen through), no further off than far (m): { rock, t, x, y, z }, or null. from, way: { x, y, z }, way of length 1
  function meets(from, way, far) {
    if (!on) return null
    let best = null
    for (const o of rocks) {
      if (o.H < 0.12 || clearAt(o, from, way)) continue
      // (past its middle by no more than it is wide)
      const cy = o.y + 0.5 * o.H, dx = o.x - from.x, dy = cy - from.y, dz = o.z - from.z, t = dx * way.x + dy * way.y + dz * way.z, R = Math.hypot(wide(o), 0.62 * o.H)
      const off2 = dx * dx + dy * dy + dz * dz - t * t
      if (off2 > R * R || t + R < 0) continue
      const h = Math.sqrt(Math.max(R * R - off2, 0)), t1 = Math.min(t + h, best ? best.t : far), n = 32
      let a = Math.max(t - h, 0)
      if (a >= t1) continue
      const step = (t1 - a) / n, at = (s) => inside(o, from.x + way.x * s, from.y + way.y * s, from.z + way.z * s)
      let hit = false
      for (let i = 0; i <= n; i++) { const s = a + step * i; if (at(s)) { hit = true; a = s; break } }
      if (!hit) continue
      let lo = Math.max(a - step, 0), hi = a
      for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (at(m)) hi = m; else lo = m }
      best = { rock: o, t: hi, x: from.x + way.x * hi, y: from.y + way.y * hi, z: from.z + way.z * hi }
    }
    return best
  }

  // ---- met by the water (flow.js) ----
  // How far out the shape v reaches at the height h (over its own), the way of bearing j of RIMN: over how far it does at its foot
  function rimOf(v) {
    if (K.rims[v]) return K.rims[v]
    const T = (K.rims[v] = new Float32Array(RIMS * RIMN))
    for (let i = 0; i < RIMS; i++) for (let j = 0; j < RIMN; j++) {
      const a = (j / RIMN) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), h = (i / (RIMS - 1)) * 1.1
      let lo = 0, hi = 1.5
      for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (reach(v, c * m, h, s * m) > 1) lo = m; else hi = m }
      T[i * RIMN + j] = lo
    }
    return T
  }
  // the same of the rock o where the level y (m) cuts it, at RIMN bearings in its own frame, into out. False: it stands under it
  function rim(o, y, out) {
    const T = rimOf((o.v ??= K.list.indexOf(SHAPE[o.shape]))), f = Math.max(0, ((y - o.y) / o.H / 1.1) * (RIMS - 1)), i = Math.floor(f), g = f - i
    if (i >= RIMS - 1) return false
    let some = 0
    for (let j = 0; j < RIMN; j++) some += out[j] = T[i * RIMN + j] * (1 - g) + T[(i + 1) * RIMN + j] * g
    return some / RIMN > 0.06
  }

  // Everything it draws with, for compileAhead (main.js): [what, into what, seen by, in what scene] (no more than the first: the picture itself). as, seen: as wear has them
  const ahead = ({ as = 'dry', seen = false, coats: list } = {}) => {
    const mesh = (m) => new THREE.Mesh(quad.geometry, m)
    return [[pointM, depthRT[2][0]], [depthM, depthRT[2][0]], [easeM, depthRT[2][0]], [smoothM, depthRT[2][0]], [meshM, depthRT[2][0]], [skinM, fieldRT], [markM, fieldRT], [fieldM, fieldRT], [layM, layRT], [nearM, nearRT]].map(([m, rt]) => [mesh(m), rt, cam, scene]).concat([...skinsOf(as, false, !!looseOf(list)), ...(seen ? skinsOf(as, true, !!looseOf(list)) : [])].map((m) => [mesh(m)]), looseOf(list) ? lying.ahead(fieldRT) : [])
  }
  return { tops, lying, rows: look.uStoneR, get depth() { return uDepth }, get loose() { return loose }, group, open, also, wear, coat, update, front, behind(u) { uDepth = u }, leave, topAt, meets, rim, ahead, layRT, nearRT, get fieldRT() { return fieldRT }, drawTo, SETS, K, get rocks() { return rocks }, own, look, reach }
}
