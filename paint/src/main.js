import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { DEFAULTS, clone, merged } from './params.js'
import { createLut, createFields, createSpeciesTable, terrainHeight } from './fields.js'
import { buildBlades, buildStalks, buildTrefoils, buildFlowers } from './grass.js'
import { SPECIES, SP, ROW, LUT_ROWS, built, regrowS } from './species.js'
import { createClippings } from './clippings.js'
import { sunAt, keyAt, clock, oklab, fromOklab } from './daylight.js'
import * as S from './shaders.js'
import { createPanel } from './panel.js'
import { icon, cat, cursor, DAY_BAND } from './ui.js'

THREE.ColorManagement.enabled = false

// sowing cuts the old plants to stubble, which holds 0.3 s and sinks away over 0.8 s before the new
// plants start from seed (shaders: plantAt)
const SOW_CUT = 1.1
const params = new URLSearchParams(location.search)
const P = params.get('preset') ? merged(JSON.parse(decodeURIComponent(params.get('preset')))) : clone(DEFAULTS)

// ---- renderer --------------------------------------------------------------------------------
const canvas = document.getElementById('view')
// no canvas MSAA: the scene renders into a multisampled target, then the depth-of-field passes
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
renderer.outputColorSpace = THREE.LinearSRGBColorSpace // colours are authored in display space
renderer.getContext().getExtension('EXT_float_blend') // the mow texture blends in 32-bit float
const hexVec = (hex, v = new THREE.Vector3()) => {
  const n = parseInt(hex.slice(1), 16)
  return v.set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
const D2R = Math.PI / 180

// ---- fields ----------------------------------------------------------------------------------
const lut = createLut()
const spTable = createSpeciesTable()
const fields = createFields(renderer)
const GROUND_R = 64 // ground disc when panning is on (the field is endless)

const U = {
  uTime: { value: 0 },
  uNow: { value: 0 },
  uPaint: { value: fields.paintTex },
  uDyn: { value: fields.dynTex },
  uTerrain: { value: fields.terrainTex },
  uMow: { value: fields.mowTex() },
  uPush: { value: fields.pushTex() },
  uPushRect: { value: fields.W.push.rect },
  uPushK: { value: new THREE.Vector4() },
  uLut: { value: lut.tex },
  // species: what grows where (fields), the table of their shapes (species.js), the field's species,
  // sprout jitter, cut-to-sprout time, and the ramp rows
  uSpField: { value: fields.spTex() },
  uSpTab: { value: spTable.tex },
  uSpK: { value: new THREE.Vector4(SP.fescue, 0.6, SOW_CUT, LUT_ROWS) },
  uWitherRow: { value: ROW.wither },
  uPaintRect: { value: fields.W.paint.rect },
  uDynRect: { value: fields.W.dyn.rect },
  uTerrRect: { value: fields.W.terrain.rect },
  uEditRect: { value: fields.W.edit.rect },
  uPaintMean: { value: new THREE.Vector4() },
  uSunDir: { value: new THREE.Vector3() },
  uLight: { value: new THREE.Vector4() },
  uLight2: { value: new THREE.Vector4() },
  uMowP: { value: new THREE.Vector4() },
  uCamPos: { value: new THREE.Vector3() },
  uCamRight: { value: new THREE.Vector2(1, 0) },
  uCamFwd: { value: new THREE.Vector2(0, -1) },
  uNearC: { value: new THREE.Vector4(0, 0, 7, 7) },
  uNearFade: { value: 0.3 },
  uFarC: { value: new THREE.Vector4(0, 0, 16, 4) },
  uThin: { value: new THREE.Vector4(9, 0.25, 0, 0) },
  uBrush: { value: new THREE.Vector4() },
  uWindDir: { value: new THREE.Vector2(1, 0) },
  uWind: { value: new THREE.Vector4() },
  uBlade: { value: new THREE.Vector4() },
  uBlade2: { value: new THREE.Vector4() },
  uCombAmt: { value: 0 },
  uSheen: { value: new THREE.Vector4() },
  uShade: { value: new THREE.Vector4() },
  uBg: { value: new THREE.Vector3() },
  uGroundOrigin: { value: new THREE.Vector2() },
  uGroundR: { value: GROUND_R },
  // godrays (see updateRays)
  uRayA: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
  uRayS: { value: new Array(6).fill(0) },
  uRayP: { value: new THREE.Vector4() },
  uRayCol: { value: new THREE.Vector3() },
  uRayTime: { value: 0 },
}
const mat = (vert, frag, extra = {}, own = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...own }, vertexShader: vert, fragmentShader: frag, ...extra })

// ---- scene -------------------------------------------------------------------------------------
const scene = new THREE.Scene()

// the ground: a grid that follows the focus, fine in the middle and coarse at the rim
{
  const N = 220
  const g = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2)
  const a = g.attributes.position
  const warp = (u) => Math.sign(u) * Math.pow(Math.abs(u), 1.6) // unit disc; the shader scales it to uGroundR
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), z = a.getZ(i)
    const r = Math.max(Math.abs(x), Math.abs(z)), l = Math.hypot(x, z)
    const k = l > 1e-6 ? r / l : 1 // square grid pulled into a disc
    a.setXYZ(i, warp(x * k), 0, warp(z * k))
  }
  const ground = new THREE.Mesh(g, mat(S.groundVert, S.groundFrag))
  ground.frustumCulled = false
  scene.add(ground)
}

const bladeMat = (mode) => mat(S.bladeVert, S.toneFrag, { side: THREE.DoubleSide }, {
  uTile: { value: new THREE.Vector4(0, 0, 1, mode) },
  uBladeK: { value: new THREE.Vector2(1, 1) },
})
const near = new THREE.Mesh(new THREE.BufferGeometry(), bladeMat(0))
const far = new THREE.Mesh(new THREE.BufferGeometry(), bladeMat(1))
for (const m of [near, far]) { m.frustumCulled = false; scene.add(m) }
// seed stalks over the near blades' clumps (they wrap with the near tile)
const stalks = new THREE.Mesh(new THREE.BufferGeometry(), mat(S.stalkVert, S.toneFrag, { side: THREE.DoubleSide }, { uTile: near.material.uniforms.uTile }))
stalks.frustumCulled = false
scene.add(stalks)
// clover's trefoil leaves, three per near clump (only drawn where clover grows)
const trefoils = new THREE.Mesh(new THREE.BufferGeometry(), mat(S.trefoilVert, S.toneFrag, { side: THREE.DoubleSide }, { uTile: near.material.uniforms.uTile }))
trefoils.frustumCulled = false
scene.add(trefoils)
// wildflowers over the near clumps (they wrap with the near tile); petal edges by alpha to coverage
const flowers = new THREE.Mesh(new THREE.BufferGeometry(), mat(S.flowerVert, S.flowerFrag, { side: THREE.DoubleSide, alphaToCoverage: true }, {
  uTile: near.material.uniforms.uTile,
  uFlower: { value: new THREE.Vector4() },
  uPetalRows: { value: new THREE.Vector4(ROW.cloverWhite, ROW.petalBlue, ROW.petalOrange, ROW.petalPink) },
  uGoldRow: { value: ROW.petalGold },
}))
flowers.frustumCulled = false
scene.add(flowers)
const clippings = createClippings(mat(S.clipVert, S.toneFrag, { side: THREE.DoubleSide }), terrainHeight)
scene.add(clippings.mesh)
function rebuildBlades() {
  const B = P.blades, L = P.lod
  near.geometry.dispose()
  near.geometry = buildBlades({ tile: L.nearTile, density: B.density, perClump: B.perClump, clumpR: B.clumpR, rows: 5 })
  near.material.uniforms.uTile.value.z = L.nearTile
  stalks.geometry.dispose()
  stalks.geometry = buildStalks(near.geometry.userData.clumps)
  trefoils.geometry.dispose()
  trefoils.geometry = buildTrefoils(near.geometry.userData.clumps)
  indexTrefoils()
  flowers.geometry.dispose()
  flowers.geometry = buildFlowers(near.geometry.userData.clumps)
  far.geometry.dispose()
  far.geometry = buildBlades({ tile: L.farTile, density: L.farDensity, perClump: Math.max(2, Math.round(B.perClump / 2)), clumpR: B.clumpR * 1.6, rows: 3, seed: 11 })
  far.material.uniforms.uTile.value.z = L.farTile
}

// ---- depth of field ----------------------------------------------------------------------------
// 8-bit colour, 4x MSAA, and a depth texture the blur passes read
const sceneRT = new THREE.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) })
const halfOpts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }
const halfRT = new THREE.WebGLRenderTarget(1, 1, halfOpts)
const blurRT = new THREE.WebGLRenderTarget(1, 1, halfOpts)
const DOF = { uDof: { value: new THREE.Vector4() }, uSide: { value: new THREE.Vector4() }, uDepth: { value: sceneRT.depthTexture }, uClip: { value: new THREE.Vector2(0.1, 300) } }
// the godray haze is added in the post passes: it needs the beams, the cloud light and the camera ray
const RAYU = { uRayTime: U.uRayTime, uRayA: U.uRayA, uRayS: U.uRayS, uRayP: U.uRayP, uRayCol: U.uRayCol, uSunDir: U.uSunDir, uDyn: U.uDyn, uDynRect: U.uDynRect, uCamPos: U.uCamPos, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() } }
const post = (frag, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.bakeVert, fragmentShader: frag, uniforms: { ...DOF, ...RAYU, ...u }, depthTest: false, depthWrite: false })
const cocMat = post(S.cocFrag, { uScene: { value: sceneRT.texture } })
const gatherMat = post(S.gatherFrag, { uHalf: { value: halfRT.texture }, uTexel: { value: new THREE.Vector2() } })
// the glow: bright parts of the half-res scene, blurred at a quarter and at an eighth of the resolution
const bloomRT = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(1, 1, halfOpts)) // quarter A, B; eighth A, B
const brightMat = post(S.brightFrag, { uSrc: { value: halfRT.texture }, uTexel: { value: new THREE.Vector2() }, uBloomK: { value: new THREE.Vector4() } })
const blurMat = post(S.blurFrag, { uSrc: { value: null }, uDir: { value: new THREE.Vector2() } })
const GRADEU = {
  uBloom1: { value: bloomRT[0].texture }, uBloom2: { value: bloomRT[2].texture },
  uGrade: { value: new THREE.Vector4() }, uBloomTint: { value: new THREE.Vector3() }, uVigTint: { value: new THREE.Vector3() }, uAspect: { value: 1 },
}
const compMat = post(S.compositeFrag, { uScene: { value: sceneRT.texture }, uBlur: { value: blurRT.texture }, uOn: { value: 1 }, uDebug: { value: 0 }, ...GRADEU })
// pixel art: the finished frame at detail x detail texels per art pixel, then one art pixel per fragment
// into the (small) canvas, snapped to the palette
const finalRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
const PAL_N = 48
const pixMat = post(S.pixelFrag, {
  uFinal: { value: finalRT.texture }, uSS: { value: 2 }, uPalN: { value: 0 }, uPixK: { value: new THREE.Vector4() },
  uPalLab: { value: Array.from({ length: PAL_N }, () => new THREE.Vector3()) },
  uPalRgb: { value: Array.from({ length: PAL_N }, () => new THREE.Vector3()) },
})
const pix = { px: 1, ss: 1, n: 0 }
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
postQuad.frustumCulled = false
const postScene = new THREE.Scene().add(postQuad)
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
function pass(material, rt) {
  postQuad.material = material
  renderer.setRenderTarget(rt)
  renderer.render(postScene, postCam)
}

// ---- cameras -----------------------------------------------------------------------------------
// low: the orbit camera used for the reference-match views
const low = new THREE.PerspectiveCamera(38, 1, 0.05, 300)
low.position.set(0, 1.5, 9.5)
const controls = new OrbitControls(low, canvas)
controls.target.set(0, 0.15, 0)
controls.enableDamping = true
controls.enablePan = false
controls.minDistance = 1.5
controls.maxDistance = 30
controls.maxPolarAngle = 1.53
controls.update()

// game: perspective, close and low, orbiting a focus point on the ground. Zoom and turns ease in.
const game = new THREE.PerspectiveCamera(P.cam.fov, 1, 0.1, 300)
const G = {
  goal: { x: 0, z: 0, yaw: 0, pitch: P.cam.pitch, dist: P.cam.dist },
  cur: { x: 0, z: 0, yaw: 0, pitch: P.cam.pitch, dist: P.cam.dist },
  y: 0,
}
function clampGoal() {
  const g = G.goal, C = P.cam
  g.dist = Math.min(C.maxDist, Math.max(C.minDist, g.dist))
  g.pitch = C.pitch // the tilt is fixed: only zoom and turn are the player's
}
function placeGame(dt) {
  const k = dt < 0 ? 1 : 1 - Math.exp(-dt * 9)
  for (const key of ['x', 'z', 'yaw', 'pitch', 'dist']) G.cur[key] += (G.goal[key] - G.cur[key]) * k
  const c = G.cur
  G.y += (terrainHeight(c.x, c.z) - G.y) * (dt < 0 ? 1 : 1 - Math.exp(-dt * 4)) // ride the ground softly
  const pitch = c.pitch * D2R, yaw = c.yaw * D2R
  const fh = Math.cos(pitch) * c.dist
  game.position.set(c.x - Math.sin(yaw) * fh, G.y + Math.sin(pitch) * c.dist, c.z + Math.cos(yaw) * fh)
  game.lookAt(c.x, G.y, c.z)
  if (game.fov !== P.cam.fov) { game.fov = P.cam.fov; game.updateProjectionMatrix() }
}
const camera = () => (P.view.camera === 'game' ? game : low)
// The focus stays at the origin and the tilt is fixed, so the map only needs to reach as far as the
// camera can ever see: the top corners of the screen at the farthest zoom, on a wide screen.
function mapRadius() {
  const C = P.cam, p = C.pitch * D2R, half = (C.fov * D2R) / 2, d = C.maxDist
  const dep = p - half
  if (dep < 0.03) return GROUND_R
  const h = Math.sin(p) * d, slant = h / Math.sin(dep)
  const ahead = h / Math.tan(dep) - Math.cos(p) * d
  const side = slant * Math.tan(half) * Math.max(game.aspect, 16 / 9)
  // + room for dips in the terrain (a 0.5 m dip carries a grazing ray ~3 m further) and the edge fade
  return Math.min(GROUND_R, (Math.hypot(ahead, side) + 2) * 1.25)
}
const bounded = () => P.view.camera === 'game'
const focusPoint = (v) => (P.view.camera === 'game' ? v.set(G.cur.x, G.y, G.cur.z) : v.copy(controls.target))

function resize() {
  const w = window.innerWidth, h = window.innerHeight
  const dpr = Math.min(window.devicePixelRatio || 1, 2) * P.view.renderScale
  // pixel art: the canvas holds the art pixels themselves (the browser scales it up square, no
  // smoothing), and the scene is drawn at `detail` samples per art pixel each way and averaged down
  const X = P.pixel
  pix.px = X.on ? Math.max(2, Math.round((h * dpr) / X.lines)) : 1
  pix.ss = X.on ? Math.max(1, Math.min(4, pix.px, Math.round(X.detail))) : 1
  renderer.setPixelRatio(dpr / pix.px)
  renderer.setSize(w, h, false)
  canvas.style.width = w + 'px'
  canvas.style.height = h + 'px'
  canvas.style.imageRendering = X.on ? 'pixelated' : ''
  const W = renderer.domElement.width * pix.ss, H = renderer.domElement.height * pix.ss
  finalRT.setSize(X.on ? W : 1, X.on ? H : 1)
  pixMat.uniforms.uSS.value = pix.ss
  sceneRT.setSize(W, H)
  halfRT.setSize(W >> 1, H >> 1)
  blurRT.setSize(W >> 1, H >> 1)
  bloomRT[0].setSize(Math.max(1, W >> 2), Math.max(1, H >> 2))
  bloomRT[1].setSize(Math.max(1, W >> 2), Math.max(1, H >> 2))
  bloomRT[2].setSize(Math.max(1, W >> 3), Math.max(1, H >> 3))
  bloomRT[3].setSize(Math.max(1, W >> 3), Math.max(1, H >> 3))
  GRADEU.uAspect.value = W / H
  gatherMat.uniforms.uTexel.value.set(1 / (W >> 1), 1 / (H >> 1))
  for (const c of [low, game]) { c.aspect = w / h; c.updateProjectionMatrix() }
}
window.addEventListener('resize', () => { resize(); paceReset() })

// named poses for the reference-match tool and quick looks (low camera)
const VIEWS = {
  low: { pos: [0, 1.5, 9.5], target: [0, 0.15, 0], fov: 38 },
  ref1: { pos: [0.4, 1.15, 7.2], target: [0, 0.35, 0], fov: 42 }, // eye level, looking across
  ref2: { pos: [0, 0.75, 7.6], target: [0, 0.55, -2], fov: 45 }, // crouched, looking into the distance
  ref4: { pos: [-2.5, 7.5, 10.5], target: [0, 0, 0.5], fov: 40 }, // high three-quarter
}
function setView(name) {
  const v = typeof name === 'string' ? VIEWS[name] : name
  if (!v) return
  P.view.camera = 'low'
  controls.enabled = true
  low.position.set(...v.pos)
  controls.target.set(...v.target)
  low.fov = v.fov
  low.updateProjectionMatrix()
  controls.update()
}
// jump the game camera there (no easing)
function setGame(o = {}) {
  P.view.camera = 'game'
  controls.enabled = false
  Object.assign(G.goal, o)
  G.goal.x = G.goal.z = 0 // the focus never moves
  clampGoal()
  Object.assign(G.cur, G.goal)
  G.y = terrainHeight(G.cur.x, G.cur.z)
  placeGame(-1)
}

// ---- uniforms from params ------------------------------------------------------------------------
const _sun = new THREE.Vector3()
function syncUniforms() {
  const L = P.light, B = P.blades, W = P.wind, M = P.mow
  const az = L.sunAz * D2R, el = L.sunEl * D2R
  U.uSunDir.value.copy(_sun.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)))
  U.uLight.value.set(L.slopeK, L.cloudShadow, L.tipLift, L.rootDark)
  U.uLight2.value.set(L.gustLift, L.jitter, L.fog, L.fogStart)
  // the ground regrows on the field species' clock (each plant on its own species')
  U.uMowP.value.set(M.height, regrowS(P, SP[P.species.field] ?? SP.fescue), M.lift, M.stripe)
  U.uSpK.value.set(SP[P.species.field] ?? SP.fescue, P.species.jitter, SOW_CUT, LUT_ROWS)
  spTable.set(P)
  const wd = W.dirDeg * D2R
  U.uWindDir.value.set(Math.cos(wd), Math.sin(wd))
  U.uWind.value.set(W.strength, W.flutter, 0, 0)
  U.uBlade.value.set(B.height, B.width, B.fan, B.taper)
  U.uBlade2.value.set(B.bend, B.heightVar, B.yawJitter, B.facing)
  U.uCombAmt.value = B.comb
  U.uSheen.value.set(L.sheen, L.sheenView, 0, 0)
  U.uShade.value.set(L.deepBlade, L.deepSkew, L.nearShade, L.nearDist)
  U.uNearFade.value = P.lod.fade
  far.material.uniforms.uBladeK.value.set(P.lod.farWidth, P.lod.farHeight)
  fields.paintMean(P, U.uPaintMean.value)
  hexVec(P.bg, U.uBg.value)
  renderer.setClearColor(new THREE.Color().setRGB(...U.uBg.value.toArray()), 1)
  U.uPushK.value.set(P.push.strength, P.push.variety, 0, 0)
  fields.setDynRes(Number(P.view.shadowRes) || 1024)
  U.uRayP.value.set(P.rays.air, P.rays.ground, P.rays.height, P.rays.streaks)
  const Fl = P.flowers
  flowers.material.uniforms.uFlower.value.set(Fl.share, Fl.size, Fl.height, Fl.patchy)
  flowers.visible = Fl.share > 0
  hexVec(P.rays.color, U.uRayCol.value)
  compMat.uniforms.uOn.value = P.dof.on ? 1 : 0
  compMat.uniforms.uDebug.value = P.dof.debug ? 1 : 0
  const Gr = P.grade
  brightMat.uniforms.uBloomK.value.set(Gr.threshold, 0.12, 0, 0)
  // in pixel art the dither is the grain
  GRADEU.uGrade.value.set(Gr.bloom, Gr.corners, P.pixel.on ? 0 : Gr.grain, Gr.saturation)
  pixMat.uniforms.uPixK.value.set(P.pixel.dither, P.pixel.outline, 0, 0)
  hexVec(Gr.glow, GRADEU.uBloomTint.value)
  hexVec(Gr.cornerTint, GRADEU.uVigTint.value)
  clampGoal()
  applyDay()
  updatePalette()
}
// Time of day on top of the tuned values: the blended colour key, the sun (or moon), how much the
// light shapes the tone, and the godray haze. At midday it changes nothing.
function applyDay() {
  if (!P.tod.on) return
  const k = keyAt(P, P.tod.hour)
  lut.set(k.palette, P.steps)
  sunAt(P, P.tod.hour, U.uSunDir.value)
  U.uLight.value.x *= k.shade
  U.uLight.value.y *= k.shade
  U.uSheen.value.x *= k.shade
  hexVec(k.bg, U.uBg.value)
  renderer.setClearColor(new THREE.Color().setRGB(...U.uBg.value.toArray()), 1)
  U.uRayP.value.x *= k.rays
  U.uRayP.value.y *= k.rays
  // the haze fades out by a height; with the sun low that height lies far along the beam, so cap the
  // beam at its tuned (midday) length instead of letting it stretch across the field
  U.uRayP.value.z *= Math.min(1, U.uSunDir.value.y / Math.sin(P.light.sunEl * D2R))
  hexVec(k.rayCol, U.uRayCol.value)
  day.applied = P.tod.hour
  day.name = k.name
  hud.swatches()
  updatePalette()
}
// The palette pixel art snaps to: what the meadow can be at this hour. The live ramp and the midpoint
// of each pair of its stops; the species growing (the field's and every one sown) with their heads'
// colours; the petals (daisies wear clover's white) in shade and light; the light's own colour for the
// haze. Merged where two are within a just-visible step (OKLab 0.03, widened until they fit in
// P.pixel.colors, at most 48). The ramp goes first, so it is never what gets merged away. A species
// that isn't growing stays out: its colours would only turn up as stray specks in the dither.
const _labMid = (a, b) => a.map((v, i) => (v + b[i]) / 2)
const _rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) }
const _hexOf = (v) => '#' + [v.x, v.y, v.z].map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('')
const growing = new Set()
function updatePalette() {
  if (!P.pixel.on) return
  const rows = lut.rows(), base = rows[0]
  const cand = []
  base.forEach((hex, i) => {
    cand.push(oklab(hex))
    if (i < base.length - 1) cand.push(_labMid(oklab(hex), oklab(base[i + 1])))
  })
  growing.clear()
  growing.add(SP[P.species.field] ?? SP.fescue)
  for (const c of sown.values()) { growing.add(c.id); if (c.old >= 0) growing.add(c.old) }
  const accents = new Set(['cloverWhite', 'petalBlue', 'petalOrange', 'petalPink', 'petalGold'])
  for (const id of growing) {
    for (const i of [1, 3, 5, 7]) cand.push(oklab(rows[ROW[SPECIES[id].key]][i]))
    if (SPECIES[id].stalk) accents.add(SPECIES[id].stalk.accent)
  }
  for (const a of accents) for (const i of [3, 5, 7]) cand.push(oklab(rows[ROW[a]][i]))
  cand.push(oklab(_hexOf(U.uRayCol.value)))
  let tol = 0.03, kept
  do {
    kept = []
    for (const c of cand) if (kept.every((k) => Math.hypot(k[0] - c[0], k[1] - c[1], k[2] - c[2]) > tol)) kept.push(c)
    tol *= 1.08
  } while (kept.length > Math.min(PAL_N, P.pixel.colors))
  const u = pixMat.uniforms
  kept.forEach((lab, i) => {
    u.uPalLab.value[i].set(...lab)
    u.uPalRgb.value[i].set(..._rgbOf(fromOklab(lab)))
  })
  u.uPalN.value = pix.n = kept.length
}
const day = { applied: -1, name: '', lastHour: P.tod.hour, cloud: 0 }

function onChange(kind) {
  if (kind === 'lut' || kind === 'all') { lut.set(P.palette, P.steps); hud.swatches() }
  if (kind === 'paint' || kind === 'all') fields.bakePaint(P)
  if (kind === 'blades' || kind === 'all') rebuildBlades()
  if (kind === 'size' || kind === 'all') { resize(); paceReset() }
  if (kind === 'ref' || kind === 'all') showRef()
  controls.enabled = P.view.camera === 'low'
  syncUniforms()
  hud.stats()
}

// ---- focus, blur and level of detail ------------------------------------------------------------
const _f = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3()
// the lens: how blurred a point at view distance d is (0 sharp .. 1 fully), exactly as the DOF pass sees it
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t) }
// sideways blur at screen x, y (-1 .. 1; y = -1 is the bottom), as cocAt() in the shader
const sideBlur = (x, y = 0) => (blurOn() ? smooth(P.dof.sideFrom, 1, Math.abs(x)) * P.dof.sideAmt * (P.dof.sideBottom + (1 - P.dof.sideBottom) * smooth(0, 0.55, (y + 1) / 2)) : 0)
const blurOn = () => P.dof.on && (P.view.camera === 'game' || P.dof.lowCam)
function blurAt(d, F, x = 0, y = 0) {
  const rel = Math.abs(d - F) / Math.max(d, 1e-3)
  const a = Math.min(1, Math.max(0, (rel - P.dof.band) * P.dof.aperture))
  return Math.max(a, sideBlur(x, y))
}
// how strongly the tools act at a ground point: full where sharp, easing out through the blur
function reachAt(x, z) {
  const cam = camera(), F = cam.position.distanceTo(focusPoint(_f))
  const d = cam.position.distanceTo(_p.set(x, terrainHeight(x, z), z))
  _p.project(cam)
  const I = P.interact
  const t = Math.min(1, Math.max(0, (blurAt(d, F, _p.x, _p.y) - I.blurLo) / (I.blurHi - I.blurLo)))
  return 1 - t * t * (3 - 2 * t)
}
// Size the near zone from the camera each frame: from the screen's bottom edge (where the ground
// first shows) out to where the blur reaches lod.blurReach. Far blades take over beyond, in the blur.
function updateZones() {
  const cam = camera(), L = P.lod
  focusPoint(_f)
  const F = cam.position.distanceTo(_f)
  cam.getWorldDirection(_d)
  const fwd = U.uCamFwd.value.set(_d.x, _d.z)
  if (fwd.lengthSq() < 1e-6) fwd.set(0, -1)
  fwd.normalize()
  U.uCamRight.value.set(-fwd.y, fwd.x)
  const h = Math.max(0.3, cam.position.y - _f.y)
  const fh = Math.hypot(_f.x - cam.position.x, _f.z - cam.position.z)
  const pitch = Math.atan2(h, fh), half = (cam.fov * D2R) / 2
  const bottom = pitch + half < Math.PI / 2 - 0.01 ? h / Math.tan(pitch + half) : 0
  const back = Math.max(1.5, fh - bottom + 1.2) // focus to the screen's bottom edge, plus blade lean
  const rel = P.dof.band + L.blurReach / Math.max(P.dof.aperture, 0.01)
  const dReach = rel < 0.95 ? F / (1 - rel) : F * 20
  const ahead = Math.max(2, Math.sqrt(Math.max(0, dReach * dReach - h * h)) - fh + 1)
  // the squared ellipse reaches 2^(1/4) x its radius on the diagonal: keep that inside the tile at any yaw
  const maxR = (L.nearTile / 2 - 0.3) / 1.19
  // radius so the fully dense part (inside the edge fade) spans back..ahead; when the tile caps it,
  // keep the foreground covered and let the far end come in sooner
  const solid = 1 - L.fade
  const along = Math.min(maxR, (back + ahead) / 2 / solid)
  // across: out to where the side blur reaches the same amount (or the screen edge)
  let xReach = 1
  if (blurOn() && P.dof.sideAmt > L.blurReach) {
    let lo = P.dof.sideFrom, hi = 1
    for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (sideBlur(m) < L.blurReach) lo = m; else hi = m }
    xReach = lo
  }
  const wide = Math.min(maxR, (dReach * Math.tan(half) * cam.aspect * xReach + 1) / solid)
  const c = along * solid - back
  U.uNearC.value.set(_f.x + fwd.x * c, _f.z + fwd.y * c, wide, along)
  near.material.uniforms.uTile.value.x = U.uNearC.value.x
  near.material.uniforms.uTile.value.y = U.uNearC.value.y
  // far ring: from just behind the near zone out into the blur
  let fr = Math.min(L.farRadius, L.farTile / 2 - 0.3)
  let fc = fr - back - 2
  if (bounded()) { // keep the far ring inside the map
    const R = mapRadius()
    if (fc + fr > R) { fr = Math.max(4, (R + back + 2) / 2); fc = fr - back - 2 }
  }
  U.uFarC.value.set(_f.x + fwd.x * fc, _f.z + fwd.y * fc, fr, fr * 0.3)
  far.material.uniforms.uTile.value.x = U.uFarC.value.x
  far.material.uniforms.uTile.value.y = U.uFarC.value.y
  // thin the near blades past the focus (lod.thinFrom x the focus distance)
  U.uThin.value.set(F * L.thinFrom, L.thinMin, _f.y, 0)
  // the lens
  DOF.uDof.value.set(F, P.dof.band, P.dof.aperture, (P.dof.maxBlur / 2) * (sceneRT.height / 1080))
  DOF.uClip.value.set(cam.near, cam.far)
  DOF.uSide.value.set(P.dof.sideFrom, P.dof.sideAmt, P.dof.sideBottom, 0)
}

// ---- HUD, tools, input ------------------------------------------------------------------------
const state = { paused: false, speed: 1, time: 0, now: 0, dt: 1 / 60, cursorK: 0, reach: 1 }
const hudEl = document.getElementById('hud')
// An old carriage ticket in ref5's colours (the cat's cream, the benches' rust, moss and sunlight), with
// pixel-art icons and the white cat sitting on its top edge
hudEl.innerHTML = `
  <section class="ticket" aria-label="Touch Grass">
    <div class="perch" title="the carriage cat">${cat(3)}</div>
    <header>
      <div class="stamp">No. 5 &middot; Meadow line &middot; single</div>
      <div class="title"><h1>Touch Grass</h1>
        <div class="seg look" role="group" aria-label="art style">
          <button data-act="painted" title="P: painted">Paint</button><button data-act="pixel" title="P: pixel art">Pixel</button>
        </div>
      </div>
    </header>
    <div class="row tools">
      <div class="seg" role="group" aria-label="left-drag tool">
        <button data-act="mow" title="mow with left-drag">${icon('mow')}<span>Mow</span></button>
        <button data-act="sow" title="sow with left-drag (or hold S)">${icon('sow')}<span>Sow</span></button>
      </div>
      <button data-act="clear" class="icon" title="clear the mowing, sowing and painting">${icon('clear')}</button>
      <button data-act="cam" class="icon" title="C: game camera / low orbit camera">${icon('cam')}<b></b></button>
    </div>
    <div class="row seeds"><span class="swatches"></span><b class="spname"></b></div>
    <div class="tear" aria-hidden="true"></div>
    <div class="row day">
      <button data-act="play" class="icon" title="T: let the day run"></button>
      <label class="tod" title="time of day"><input type="range" min="0" max="24" step="0.05" aria-label="time of day"></label>
      <div class="clock"><b></b><span></span></div>
      <button data-act="speed" class="icon" title="F: world speed 1× / 2× / 4× (wind, leaves, godrays, growth, the day)">${icon('speed')}<b></b></button>
    </div>
  </section>
  <div class="hint"></div>
  <div class="stats"></div>`
hudEl.querySelector('.tod').style.setProperty('--day', `linear-gradient(90deg, ${DAY_BAND})`)
// pixel cursors over the meadow: scissors to mow, a sprout to sow, a hand while turning
for (const [k, c] of Object.entries({ mow: cursor('mow', 6, 6), sow: cursor('sow', 5, 11), turn: cursor('grab', 6, 6) })) document.documentElement.style.setProperty(`--cur-${k}`, c)
const statsEl = hudEl.querySelector('.stats')
const hintEl = hudEl.querySelector('.hint')
const camLabel = hudEl.querySelector('[data-act=cam] b')
const refEl = document.getElementById('ref')
const todEl = hudEl.querySelector('.tod input'), clockEl = hudEl.querySelector('.clock b'), dayEl = hudEl.querySelector('.clock span')
const playEl = hudEl.querySelector('[data-act=play]')
const speedEl = hudEl.querySelector('[data-act=speed]')
const mowEl = hudEl.querySelector('[data-act=mow]')
const paintedEl = hudEl.querySelector('[data-act=painted]'), pixelEl = hudEl.querySelector('[data-act=pixel]')
const sowEl = hudEl.querySelector('[data-act=sow]'), swEl = hudEl.querySelector('.swatches'), spNameEl = hudEl.querySelector('.spname')
// the species you can sow so far (forms not built yet are left out)
swEl.innerHTML = SPECIES.filter(built).map((s) => `<button data-sp="${s.key}" title="${s.name} (${s.real})"></button>`).join('')
const sow = { on: false }
const sowing = () => sow.on || keys.has('s')
todEl.addEventListener('input', () => { P.tod.hour = +todEl.value; P.tod.on = true; syncUniforms(); hud.clock() })
const hud = {
  clock() {
    todEl.value = P.tod.hour
    clockEl.textContent = clock(P.tod.hour)
    dayEl.textContent = P.tod.on ? day.name : 'off'
    const running = P.tod.speed > 0
    if (playEl.dataset.icon !== String(running)) {
      playEl.innerHTML = icon(running ? 'pause' : 'play')
      playEl.dataset.icon = String(running)
      playEl.classList.toggle('on', running)
    }
  },
  // each swatch in its species' colour as the light has it now
  swatches() {
    for (const b of swEl.children) {
      b.style.background = lut.at(ROW[b.dataset.sp], 0.7)
      b.classList.toggle('on', b.dataset.sp === P.species.sow)
    }
    const sp = SPECIES[SP[P.species.sow]]
    spNameEl.textContent = sp ? sp.name : ''
    sowEl.classList.toggle('on', sowing())
    mowEl.classList.toggle('on', !sowing() && P.interact.drag === 'mow')
    document.body.classList.toggle('sowing', sowing())
  },
  // the world's speed, highlighted while it runs fast
  speed() {
    speedEl.querySelector('b').textContent = `${state.speed}×`
    speedEl.classList.toggle('on', state.speed > 1)
  },
  // painted or pixel art
  look() {
    paintedEl.classList.toggle('on', !P.pixel.on)
    pixelEl.classList.toggle('on', P.pixel.on)
    document.body.classList.toggle('pixel', P.pixel.on)
  },
  stats() {
    hud.clock()
    hud.speed()
    hud.look()
    camLabel.textContent = P.view.camera
    hintEl.style.display = P.view.camera === 'game' ? '' : 'none'
    hintEl.innerHTML = '<b>left-drag</b> mow &middot; <b>S</b> + drag sow &middot; <b>right-drag</b> or <b>A</b> / <b>D</b> turn &middot; <b>wheel</b> zoom &middot; <b>P</b> pixel art &middot; <b>H</b> hide'
    hud.swatches()
  },
}
function showRef() {
  refEl.style.display = P.view.ref ? 'block' : 'none'
  if (P.view.ref) refEl.src = '/refs/' + P.view.ref
}
// left-drag mows, so the low camera turns with the right button too
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
// let the day run (a day in 12 minutes) or hold it
function togglePlay() {
  P.tod.speed = P.tod.speed > 0 ? 0 : 2
  P.tod.on = true
  syncUniforms()
  hud.clock()
}
// run the world 1× → 2× → 4× → 1× (frame() scales its clocks)
const SPEEDS = [1, 2, 4]
function cycleSpeed() {
  state.speed = SPEEDS[(SPEEDS.indexOf(state.speed) + 1) % SPEEDS.length]
  hud.speed()
}
function setPixel(on) {
  P.pixel.on = on
  onChange('size')
  panel.gui.controllersRecursive().forEach((c) => c.updateDisplay())
}
function toggleCam() {
  P.view.camera = P.view.camera === 'game' ? 'low' : 'game'
  onChange('camera')
  panel.gui.controllersRecursive().forEach((c) => c.updateDisplay())
}
hudEl.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.act === 'cam') toggleCam()
  if (b.dataset.act === 'play') togglePlay()
  if (b.dataset.act === 'speed') cycleSpeed()
  if (b.dataset.act === 'painted' || b.dataset.act === 'pixel') setPixel(b.dataset.act === 'pixel')
  if (b.dataset.act === 'clear') { fields.clearHand(); fields.clearMow(); fields.clearSpecies(); fields.bakePaint(P); clippings.clear(); cutAt.clear(); sown.clear(); runnerCells.clear(); tref.dirty = true }
  if (b.dataset.act === 'sow') { sow.on = !sow.on; hud.swatches() }
  if (b.dataset.act === 'mow') { sow.on = false; P.interact.drag = 'mow'; hud.swatches(); panel.gui.controllersRecursive().forEach((c) => c.updateDisplay()) }
  if (b.dataset.sp) { P.species.sow = b.dataset.sp; sow.on = true; hud.swatches(); panel.gui.controllersRecursive().forEach((c) => c.updateDisplay()) }
})
const keys = new Set()
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return
  if (e.key === 'c' || e.key === 'C') toggleCam()
  if (e.key === 't' || e.key === 'T') togglePlay()
  if ((e.key === 'f' || e.key === 'F') && !e.repeat) cycleSpeed()
  if ((e.key === 'p' || e.key === 'P') && !e.repeat) setPixel(!P.pixel.on)
  if (e.key === '`') panel.gui.show(panel.gui._hidden)
  if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('clean')
  if (e.key === ' ') state.paused = !state.paused
  keys.add(e.key.toLowerCase())
  if (e.key === 's' || e.key === 'S') hud.swatches()
})
window.addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); if (e.key === 's' || e.key === 'S') hud.swatches() })
window.addEventListener('blur', () => keys.clear())

// picking: walk the camera ray onto the terrain
const ray = new THREE.Raycaster()
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const hitV = new THREE.Vector3()
function pick(cx, cy) {
  const ndc = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1)
  ray.setFromCamera(ndc, camera())
  plane.constant = -focusPoint(_f).y
  if (!ray.ray.intersectPlane(plane, hitV)) return null
  for (let i = 0; i < 12; i++) {
    plane.constant = -terrainHeight(hitV.x, hitV.z)
    if (!ray.ray.intersectPlane(plane, hitV)) return null
  }
  return hitV.distanceTo(ray.ray.origin) < 120 ? { x: hitV.x, z: hitV.z } : null
}
const pointer = { over: false, down: false, last: null, x: 0, z: 0, turnX: null, sx: -1, sy: -1, inside: false, moving: 0 }
// What each pass of the mower cut, on a coarse grid of "fully regrown at" times kept beside the GPU's
// mow texture, so clippings fly only where there was standing grass to cut.
const CELL = 0.125
const cutAt = new Map()
const cellKey = (i, j) => (i + 32768) * 65536 + (j + 32768)
function grownAt(key, R) {
  const a = cutAt.get(key)
  if (a === undefined) return 1
  const c = Math.min(1, Math.max(0, (a - state.now) / Math.max(R, 1e-3)))
  return smooth(0, 1, 1 - c)
}
// What was sown where, on the same grid, beside the GPU's species field: the clippings and the
// mower's regrow time read the species from it. { old, id, at }: old -1 = the field's species.
const sown = new Map()
// Clover's leaves: all 107k trefoil instances cost ~1.6 ms of vertex work even where nothing is clover,
// so only the clumps that can grow it are drawn. Every cell a runner was sown on (with a margin for the
// sowing's soft rim) is kept until Clear; the clumps whose centres fall there (on the wrapping near
// tile, a world spot is its position modulo the tile) are copied into the drawn instances. A clover
// field draws them all.
const runnerCells = new Map()
const tref = { full: null, buckets: null, dirty: true, B: 0.25 }
function indexTrefoils() {
  const g = trefoils.geometry, L = P.lod.nearTile, B = tref.B, n = Math.ceil(L / B)
  tref.full = { clump: g.attributes.aClump.array.slice(), leaf: g.attributes.aLeaf.array.slice(), count: g.instanceCount }
  tref.buckets = new Map()
  const per = 3, cl = tref.full.clump
  for (let c = 0; c < tref.full.count / per; c++) {
    const x = cl[c * per * 4], z = cl[c * per * 4 + 1]
    const k = (Math.floor(x / B) % n) * n + (Math.floor(z / B) % n)
    if (!tref.buckets.has(k)) tref.buckets.set(k, [])
    tref.buckets.get(k).push(c)
  }
  tref.dirty = true
}
function updateTrefoils() {
  tref.dirty = false
  tref.field = P.species.field
  const g = trefoils.geometry, F = tref.full
  if (!F) return
  const ac = g.attributes.aClump, al = g.attributes.aLeaf
  if (SPECIES[SP[P.species.field] ?? SP.fescue].form === 'runner') {
    ac.array.set(F.clump); al.array.set(F.leaf); g.instanceCount = F.count
  } else {
    const L = P.lod.nearTile, B = tref.B, n = Math.ceil(L / B), per = 3, pick = new Set()
    for (const [i, j] of runnerCells.values()) {
      const lx = ((((i + 0.5) * CELL) % L) + L) % L, lz = ((((j + 0.5) * CELL) % L) + L) % L
      const bi = Math.floor(lx / B), bj = Math.floor(lz / B)
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const list = tref.buckets.get((((bi + di) % n) + n) % n * n + ((((bj + dj) % n) + n) % n))
        if (list) for (const c of list) pick.add(c)
      }
    }
    let m = 0
    for (const c of pick) {
      ac.array.set(F.clump.subarray(c * per * 4, (c + 1) * per * 4), m * 4)
      al.array.set(F.leaf.subarray(c * per * 4, (c + 1) * per * 4), m * 4)
      m += per
    }
    g.instanceCount = m
  }
  ac.needsUpdate = true
  al.needsUpdate = true
}
function speciesAt(key) {
  const c = sown.get(key), field = SP[P.species.field] ?? SP.fescue
  if (!c) return field
  const cur = state.now > c.at + SOW_CUT + P.species.jitter * 0.5 ? c.id : c.old
  return cur < 0 ? field : cur
}
// how grown the plants on a cell are, from seed (for how much there is to cut): nothing while it is
// stubble, then the new plants as they come up and grow
function seedGrownAt(key) {
  const c = sown.get(key)
  if (!c) return 1
  const S = P.species, age = state.now - c.at - SOW_CUT
  const inShare = Math.min(1, Math.max(0, age / Math.max(S.jitter, 0.01))) // plants of the new species so far
  const g = Math.min(1, Math.max(0, (age - S.jitter * 0.5) / (SPECIES[c.id].growT / S.speed)))
  return inShare * g
}
function sowStamp(x, z, R, dx = 0, dz = 0) {
  const S = P.species, id = SP[S.sow]
  if (id === undefined) return
  // cut what grows here first: clippings fly from every cell of another species with grass to cut
  mowStamp(x, z, R * 0.8, dx, dz, 1, id)
  if (SPECIES[id].form === 'runner') {
    const m = R + 0.2, a0 = Math.floor((x - m) / CELL), a1 = Math.floor((x + m) / CELL), b0 = Math.floor((z - m) / CELL), b1 = Math.floor((z + m) / CELL)
    for (let i = a0; i <= a1; i++) for (let j = b0; j <= b1; j++) {
      const cx = (i + 0.5) * CELL - x, cz = (j + 0.5) * CELL - z, key = cellKey(i, j)
      if (cx * cx + cz * cz <= m * m && !runnerCells.has(key)) { runnerCells.set(key, [i, j]); tref.dirty = true }
    }
  }
  fields.sowAt(x, z, R, id, state.now, SP[S.field] ?? SP.fescue, SOW_CUT + S.jitter)
  const i0 = Math.floor((x - R) / CELL), i1 = Math.floor((x + R) / CELL)
  const j0 = Math.floor((z - R) / CELL), j1 = Math.floor((z + R) / CELL)
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const cx = (i + 0.5) * CELL - x, cz = (j + 0.5) * CELL - z
      if (cx * cx + cz * cz > R * R * 0.6) continue
      const key = cellKey(i, j), c = sown.get(key)
      if (c && c.id === id) continue
      const cur = speciesAt(key)
      if (cur === id) { sown.delete(key); continue }
      sown.set(key, { old: cur === (SP[S.field] ?? SP.fescue) ? -1 : cur, id, at: state.now })
    }
  }
  if (P.pixel.on && !growing.has(id)) updatePalette() // a new species in the ground: its colours join
}
// one pass of the mower at (x, z) along (dx, dz) at strength k (it fades into the blur)
// sowId: this is the sow brush cutting before it sows (species sowId): no mow mark is left (the stubble
// is the sowing's, in the species field), and cells already growing that species aren't cut
function mowStamp(x, z, R, dx, dz, k, sowId = -1) {
  const M = P.mow
  // the grass under the stroke's centre sets its regrow time (each plant then regrows on its own clock)
  const here = speciesAt(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))), RG = regrowS(P, here)
  if (sowId < 0) fields.mowAt(x, z, R, state.now, dx * k, dz * k, RG * k)
  const until = state.now + (sowId < 0 ? RG * k : SOW_CUT), after = smooth(0, 1, 1 - k)
  const C = P.clip, B = P.blades, cam = camera().position, area = CELL * CELL
  const sp = SPECIES[here]
  const cutH = Math.min(1, M.height / sp.h) // the mower cuts at one height whatever grows there
  const now = cutH + (1 - cutH) * after // blade height left, as a fraction
  const o = { tops: 0, flecks: 0, dx, dz, H: B.height * sp.h, was: 1, now, width: B.width * (sp.w ?? 1), heightVar: B.heightVar, camX: cam.x, camZ: cam.z, row: ROW[sp.key] }
  const i0 = Math.floor((x - R) / CELL), i1 = Math.floor((x + R) / CELL)
  const j0 = Math.floor((z - R) / CELL), j1 = Math.floor((z + R) / CELL)
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const cx = (i + 0.5) * CELL - x, cz = (j + 0.5) * CELL - z
      if (cx * cx + cz * cz > R * R) continue
      const key = cellKey(i, j), g = grownAt(key, RG) * seedGrownAt(key)
      if (sowId >= 0 && speciesAt(key) === sowId) continue
      if ((cutAt.get(key) ?? -Infinity) >= until) continue
      cutAt.set(key, until)
      // the grass cut here flies off from this very cell, as tall as it stood
      const lost = g - after
      if (lost <= 0.02) continue
      o.was = cutH + (1 - cutH) * g
      // clover's cut leaves fly as small bits, not as blade tops
      const runner = sp.form === 'runner'
      o.tops = runner ? 0 : Math.floor(lost * area * C.tops + Math.random())
      o.flecks = Math.floor(lost * area * C.flecks * (runner ? 1.6 : 1) + Math.random())
      if (o.tops + o.flecks) clippings.emit((i + 0.5) * CELL, (j + 0.5) * CELL, CELL, o, C)
    }
  }
  if (cutAt.size > 200000) for (const [key, a] of cutAt) if (a < state.now) cutAt.delete(key)
}
const brushR = (tool) => (tool === 'sow' ? P.species.radius : tool === 'mow' ? P.mow.radius : P.mow.radius * 1.6)
// a stroke of the left-drag tool from the last point to h
function strokeTo(h) {
  const from = pointer.last || h
  const dx = h.x - from.x, dz = h.z - from.z
  const len = Math.hypot(dx, dz)
  const n = Math.max(1, Math.ceil(len / (P.mow.radius * 0.3)))
  const dir = len > 1e-4 ? [dx / len, dz / len] : [0, 0]
  const tool = sowing() ? 'sow' : P.interact.drag
  const R = brushR(tool)
  for (let i = 1; i <= n; i++) {
    const x = from.x + (dx * i) / n, z = from.z + (dz * i) / n
    const k = reachAt(x, z) // the brush weakens as it moves into the blur
    if (k < 0.01) continue
    if (tool === 'mow') mowStamp(x, z, R, dir[0], dir[1], k)
    else if (tool === 'sow') sowStamp(x, z, R * Math.sqrt(k), dir[0], dir[1])
    else fields.paintAt(x, z, R, (tool === 'lighten' ? 0.012 : -0.012) * k)
  }
  if (tool !== 'mow' && tool !== 'sow') fields.bakePaint(P, [Math.min(from.x, h.x) - R, Math.min(from.z, h.z) - R, Math.max(from.x, h.x) + R, Math.max(from.z, h.z) + R])
  pointer.last = h
}
// left button: mow; right button: turn the game camera (the low camera's OrbitControls turn it there).
// Read from e.buttons on every event, so pressing one button while holding the other works too.
function onPointer(e) {
  pointer.sx = e.clientX
  pointer.sy = e.clientY
  pointer.inside = true
  const h = pick(e.clientX, e.clientY)
  pointer.over = !!h
  if (h) { pointer.x = h.x; pointer.z = h.z }
  const left = (e.buttons & 1) !== 0, right = (e.buttons & 2) !== 0
  if (left && !pointer.down) { pointer.down = true; pointer.last = null }
  if (!left && pointer.down) { pointer.down = false; pointer.last = null }
  if (pointer.down && h) strokeTo(h)
  document.body.classList.toggle('turning', right)
  if (right && P.view.camera === 'game') {
    // drag right and the ground in front swings right with the cursor; one screen height = 300°
    if (pointer.turnX !== null) G.goal.yaw += ((e.clientX - pointer.turnX) / window.innerHeight) * 300
    pointer.turnX = e.clientX
  } else pointer.turnX = null
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault())
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); onPointer(e) })
canvas.addEventListener('pointermove', onPointer)
canvas.addEventListener('pointerup', onPointer)
canvas.addEventListener('pointercancel', () => { pointer.down = false; pointer.last = null; pointer.turnX = null; document.body.classList.remove('turning') })
canvas.addEventListener('pointerleave', () => { pointer.over = false; pointer.inside = false })
canvas.addEventListener('wheel', (e) => {
  if (P.view.camera !== 'game') return
  e.preventDefault()
  G.goal.dist *= Math.exp(e.deltaY * 0.0012)
  clampGoal()
}, { passive: false })
function keyMove(dt) {
  if (P.view.camera !== 'game' || !keys.size) return
  // A / D turn around the focus too
  G.goal.yaw += ((keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0)) * 70 * dt
}

// When the camera moves (turning, zooming) the ground slides under a still cursor. Find what the cursor
// is over now, so the brush ring stays under it and a held mow or sow keeps working along the way; and
// lift the cursor's push while the view moves, since the ground sweeping past isn't the hand moving
// through the grass (it read as a fast flick and dragged a parting wave across the field). The push
// comes back softly once the view settles.
const camWas = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), set: false }
function followCursor(dt) {
  const c = camera()
  c.updateMatrixWorld()
  const moved = camWas.set ? c.position.distanceTo(camWas.pos) + c.quaternion.angleTo(camWas.quat) * 6 : 0
  camWas.pos.copy(c.position)
  camWas.quat.copy(c.quaternion)
  camWas.set = true
  // how much the view is moving: 1 while it turns or zooms, easing to 0 over ~0.3 s once it settles
  const now = moved / Math.max(dt, 1e-3) > 0.15 || pointer.turnX !== null ? 1 : 0
  pointer.moving = now ? 1 : Math.max(0, pointer.moving - dt / 0.3)
  if (!moved || !pointer.inside) return
  const h = pick(pointer.sx, pointer.sy)
  pointer.over = !!h
  if (h) { pointer.x = h.x; pointer.z = h.z }
  if (pointer.down && h) strokeTo(h)
}
// the cursor's push: its path since last frame, its speed and direction, then one spring step
const trail = { has: false, x: 0, z: 0, vx: 0, vz: 0 }
function stepPush(dt) {
  const k = state.cursorK * state.reach
  let ax = pointer.x, az = pointer.z
  if (trail.has && Math.hypot(pointer.x - trail.x, pointer.z - trail.z) < 2) { ax = trail.x; az = trail.z }
  trail.has = pointer.over && pointer.moving === 0 // no sweep or speed from the view moving
  const s = Math.min(1, dt * 12), idt = 1 / Math.max(dt, 1e-3)
  trail.vx += ((pointer.x - ax) * idt - trail.vx) * s
  trail.vz += ((pointer.z - az) * idt - trail.vz) * s
  trail.x = pointer.x
  trail.z = pointer.z
  const speed = Math.hypot(trail.vx, trail.vz)
  const Pp = P.push
  fields.stepPush(_f.x, _f.z, dt, {
    ax, az, bx: pointer.x, bz: pointer.z,
    radius: Pp.radius, strength: k, sweep: Pp.sweep * Math.min(1, speed / 2.5),
    vx: speed > 1e-3 ? trail.vx / speed : 0, vz: speed > 1e-3 ? trail.vz / speed : 0,
  }, Pp)
  U.uPush.value = fields.pushTex()
}

// ---- godrays ----------------------------------------------------------------------------------
// Each beam slot runs its own cycle (period x 0.8-1.2). At the start of a cycle it lands on a spot of
// light grass near the focus; for the first `life` of the cycle it eases in, holds with a slow flicker
// (thin cloud passing) and eases out, then waits for its next cycle.
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x) }
const PROBE = 64
const probeRT = new THREE.WebGLRenderTarget(PROBE, PROBE, { type: THREE.FloatType, depthBuffer: false })
const probeBuf = new Float32Array(PROBE * PROBE * 4)
const probeMat = mat(S.bakeVert, S.rayProbeFrag, { depthTest: false, depthWrite: false }, { uProbeRect: { value: new THREE.Vector4() } })
const slots = Array.from({ length: 6 }, () => ({ cycle: NaN, x: 0, y: 0, z: 0, r: 1 }))
let probeFrame = -1, frameNo = 0
// the canopy tone on a grid around the focus (read back only when a beam needs a spot)
function probe() {
  if (probeFrame === frameNo) return
  probeFrame = frameNo
  const half = P.rays.spread + 1
  probeMat.uniforms.uProbeRect.value.set(_f.x - half, _f.z - half, half * 2, half * 2)
  const prev = renderer.getRenderTarget()
  pass(probeMat, probeRT)
  renderer.readRenderTargetPixels(probeRT, 0, 0, PROBE, PROBE, probeBuf)
  renderer.setRenderTarget(prev)
}
// a spot on light grass: cells weighted by how far their lasting tone reaches into ramp step `step` and up
// (the ramp runs 0..1 over its 8 colours), in sun now, away from the other beams and from the camera.
// No light grass in reach: the lightest there is.
function pickSpot(i, k) {
  probe()
  const R = P.rays, half = R.spread + 1, cell = (half * 2) / PROBE
  const lo = (R.step - 0.5) / 7, hi = (R.step + 0.5) / 7
  const cam = U.uCamPos.value, sun = U.uSunDir.value
  const others = slots.filter((o, j) => j !== i && j < R.count && U.uRayS.value[j] > 0)
  const w = new Float32Array(PROBE * PROBE)
  let sum = 0, best = -1, bestTone = -Infinity
  for (let c = 0; c < PROBE * PROBE; c++) {
    const x = _f.x - half + ((c % PROBE) + 0.5) * cell, z = _f.z - half + (Math.floor(c / PROBE) + 0.5) * cell
    if (Math.hypot(x - _f.x, z - _f.z) > R.spread) continue
    if (others.some((o) => Math.hypot(o.x - x, o.z - z) < 2.5)) continue
    const tone = probeBuf[c * 4 + 2], lit = probeBuf[c * 4 + 1]
    if (lit < 0.9) continue // not under cloud shade
    // not where the beam's axis would pass by the camera (it would read as a wash, not a shaft)
    const cy = terrainHeight(x, z)
    const wx = cam.x - x, wy = cam.y - cy, wz = cam.z - z, ws = wx * sun.x + wy * sun.y + wz * sun.z
    if (wx * wx + wy * wy + wz * wz - ws * ws < 16) continue
    const t = Math.min(1, Math.max(0, (tone - lo) / (hi - lo)))
    w[c] = t * t * (3 - 2 * t)
    sum += w[c]
    if (tone > bestTone) { bestTone = tone; best = c }
  }
  let pick = best
  if (sum > 1e-3) {
    let u = hash(k, 3) * sum
    for (let c = 0; c < w.length; c++) { u -= w[c]; if (u <= 0 && w[c] > 0) { pick = c; break } }
  }
  const s = slots[i]
  if (pick < 0) { s.x = _f.x; s.z = _f.z } else {
    s.x = _f.x - half + ((pick % PROBE) + hash(k, 6)) * cell
    s.z = _f.z - half + (Math.floor(pick / PROBE) + hash(k, 7)) * cell
  }
  s.y = terrainHeight(s.x, s.z)
  s.r = R.radius * (0.7 + 0.6 * hash(k, 5))
}
function updateRays(t) {
  frameNo++
  const R = P.rays
  U.uRayTime.value = t
  for (let i = 0; i < 6; i++) {
    if (i >= R.count) { U.uRayS.value[i] = 0; slots[i].cycle = NaN; continue }
    const per = R.period * (0.8 + 0.4 * hash(i, 1))
    const u = t / per + hash(i, 2)
    const cyc = Math.floor(u), x = (u - cyc) / R.life
    if (x >= 1) { U.uRayS.value[i] = 0; continue }
    if (cyc !== slots[i].cycle) { slots[i].cycle = cyc; pickSpot(i, i * 101 + cyc) }
    const ease = (e) => e * e * (3 - 2 * e)
    const env = ease(Math.min(1, x / 0.3)) * (1 - ease(Math.max(0, (x - 0.55) / 0.45)))
    const flicker = 0.85 + 0.15 * Math.sin(t * 0.37 + i * 2.1) * Math.sin(t * 0.23 + i * 5.7)
    const s = slots[i]
    U.uRayA.value[i].set(s.x, s.y, s.z, s.r)
    U.uRayS.value[i] = env * flicker
  }
}

// ---- loop ----------------------------------------------------------------------------------
const perf = { last: performance.now(), acc: 0, frames: 0, fps: 0 }
// the GPU the browser actually renders on, shown in the HUD: on a laptop with two GPUs, Windows may run
// the browser on the integrated one (Settings → Display → Graphics), which costs several times the frame time
const gpuName = (() => {
  const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info')
  const r = (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '').replace(/\((TM|R)\)/g, '')
  const m = /ANGLE \([^,]*, ([^(]*?)\s*(\(0x|Direct3D|,)/.exec(r)
  return (m ? m[1] : r).replace(/\s+Graphics$/, '').trim()
})()
function frameUniforms() {
  const cam = camera()
  focusPoint(_f)
  fields.follow(_f.x, _f.z)
  U.uMow.value = fields.mowTex()
  U.uSpField.value = fields.spTex()
  const t = fields.W.terrain.texel * 4 // the ground grid follows the focus in whole terrain texels
  U.uGroundOrigin.value.set(Math.round(_f.x / t) * t, Math.round(_f.z / t) * t)
  U.uGroundR.value = bounded() ? mapRadius() : GROUND_R
  updateZones()
  U.uCamPos.value.copy(cam.position)
  cam.updateMatrixWorld()
  RAYU.uInvProj.value.copy(cam.projectionMatrixInverse)
  RAYU.uCamWorld.value.copy(cam.matrixWorld)
  U.uTime.value = state.time
  U.uNow.value = state.now
  // the cursor parts the grass, and shows the brush while dragging; both ease out into the blur
  if (pointer.over) state.reach = reachAt(pointer.x, pointer.z)
  const k = state.cursorK * state.reach
  stepPush(state.dt)
  // while sowing the ring shows where it will land before the drag starts
  const tool = sowing() ? 'sow' : P.interact.drag
  U.uBrush.value.set(pointer.x, pointer.z, brushR(tool), pointer.down ? k * 0.45 : tool === 'sow' ? k * 0.3 : 0)
  // the clouds' clock: the wind's, plus the drift every hour of the day that has passed (played or
  // dragged; wrapped so midnight is no jump)
  if (P.tod.on) {
    let dh = P.tod.hour - day.lastHour
    dh -= Math.round(dh / 24) * 24
    day.cloud += dh * P.clouds.perHour
  }
  day.lastHour = P.tod.hour
  fields.bakeDyn(P, state.time, U.uWindDir.value, state.time + day.cloud, U.uSunDir.value)
  updateRays(state.time) // after the cloud bake: new beams pick their spot from this frame's light
}
function render() {
  if (tref.dirty || tref.field !== P.species.field) updateTrefoils()
  trefoils.visible = trefoils.geometry.instanceCount > 0
  frameUniforms()
  // the low camera serves the reference-match views, which have no depth of field
  const blur = blurOn()
  compMat.uniforms.uOn.value = blur ? 1 : 0
  compMat.uniforms.uDebug.value = P.dof.debug ? 1 : 0
  renderer.setRenderTarget(sceneRT)
  renderer.clear()
  renderer.render(scene, camera())
  const glow = P.grade.bloom > 0
  if (blur || P.dof.debug || glow) pass(cocMat, halfRT)
  if (blur || P.dof.debug) pass(gatherMat, blurRT)
  if (glow) bloom()
  if (P.pixel.on) {
    pass(compMat, finalRT)
    pass(pixMat, null)
  } else pass(compMat, null)
}
// the glow: threshold the half-res scene into a quarter, blur it there, then again at an eighth (wider)
function bloom() {
  const h = halfRT.texture.image
  brightMat.uniforms.uTexel.value.set(1 / h.width, 1 / h.height)
  pass(brightMat, bloomRT[0])
  const blurTo = (src, dst, dx, dy) => {
    blurMat.uniforms.uSrc.value = src.texture
    blurMat.uniforms.uDir.value.set(dx / src.texture.image.width, dy / src.texture.image.height)
    pass(blurMat, dst)
  }
  blurTo(bloomRT[0], bloomRT[1], 1, 0)
  blurTo(bloomRT[1], bloomRT[0], 0, 1)
  blurTo(bloomRT[0], bloomRT[2], 1.5, 0)
  blurTo(bloomRT[2], bloomRT[3], 0, 1.5)
  blurTo(bloomRT[3], bloomRT[2], 1.5, 0)
  blurTo(bloomRT[2], bloomRT[3], 0, 1.5)
  GRADEU.uBloom2.value = bloomRT[3].texture
}
// the cursor's strength: in when it is over the grass and the view is still, out quickly when the
// view moves, back in gently
function easeCursor(dt) {
  const goal = pointer.over ? 1 - pointer.moving : 0
  state.cursorK += (goal - state.cursorK) * Math.min(1, dt * (goal < state.cursorK ? 14 : 6))
}
// Frame pacing. When the GPU can't hold a fast display's every refresh (a 240 Hz laptop screen and
// ~6-8 ms frames), frames land 1, 2 or 3 refreshes apart at random, and anything moving judders. In
// auto, after a couple of seconds of watching, it draws on every n-th refresh instead, stepping n up
// until frames fit, so they come evenly spaced (120 fps on a 240 Hz screen here).
// If frames still run late (a bigger window, more grass) it steps to the next n. *frame pacing* in
// View: auto, every refresh, 60 or 30 fps.
const pace = { raw: [], drawn: [], prevRaw: 0, every: 1, vsync: 16.7, from: 0 }
function paceFrame(now) {
  const raw = now - pace.prevRaw
  pace.prevRaw = now
  if (raw > 0.5 && raw < 100) { pace.raw.push(raw); if (pace.raw.length > 90) pace.raw.shift() }
  if (pace.raw.length >= 30) { const s = pace.raw.slice().sort((a, b) => a - b); pace.vsync = s[Math.floor(s.length * 0.1)] }
  const mode = P.view.pacing
  const want = mode === '60' ? 1000 / 60 : mode === '30' ? 1000 / 30 : mode === 'auto' ? pace.every * pace.vsync : 0
  return !(want > pace.vsync * 1.2 && now - perf.last < want - pace.vsync * 0.5) // draw on this refresh?
}
function paceCheck(now, iv) {
  if (P.view.pacing !== 'auto' || pace.vsync > 12.5) return // a 60 Hz screen: missing a refresh is 30 fps, not worth it
  if (!pace.from) pace.from = now + 2000 // let loading hitches pass
  if (now < pace.from) return
  pace.drawn.push(iv)
  if (pace.drawn.length < 120) return
  const late = pace.drawn.filter((x) => x > pace.every * pace.vsync * 1.4).length / pace.drawn.length
  pace.drawn.length = 0
  if (late < 0.1) return
  // one step at a time: frames drawn back to back queue up on the GPU and run later than they would
  // evenly spaced, so the unpaced intervals overstate what is needed
  pace.every = Math.min(pace.every + 1, Math.floor(34 / pace.vsync))
}
function paceReset() { pace.every = 1; pace.drawn.length = 0; pace.from = 0 }
function frame(now) {
  requestAnimationFrame(frame)
  if (!paceFrame(now)) return
  paceCheck(now, now - perf.last)
  const dt = Math.min(0.05, (now - perf.last) / 1000)
  perf.last = now
  // the world runs at the chosen speed (1×, 2×, 4×): wind, clouds, godrays, regrowth, growth, the day
  // and the clippings. The camera, the cursor and its push (state.dt) and the frame pacing stay real-time.
  const worldDt = dt * state.speed
  if (!state.paused) state.time += worldDt
  state.now += worldDt
  state.dt = dt
  if (P.tod.on && P.tod.speed > 0) {
    P.tod.hour = (P.tod.hour + (worldDt * P.tod.speed) / 60) % 24
    if (Math.abs(P.tod.hour - day.applied) > 0.004) { syncUniforms(); hud.clock() }
  }
  const wd = P.wind.strength * 0.9
  clippings.update(worldDt, U.uWindDir.value.x * wd, U.uWindDir.value.y * wd)
  keyMove(dt)
  if (P.view.camera === 'low') controls.update()
  else placeGame(dt)
  followCursor(dt)
  easeCursor(dt)
  render()
  perf.acc += dt
  perf.frames++
  if (perf.acc > 0.5) {
    perf.fps = perf.frames / perf.acc
    statsEl.textContent = `${perf.fps.toFixed(0)} fps${pace.every > 1 && P.view.pacing === 'auto' ? ' (even pacing)' : ''} · ${((near.geometry.instanceCount + far.geometry.instanceCount) / 1000).toFixed(0)}k blades · ${renderer.domElement.width}×${renderer.domElement.height}${gpuName ? ' · ' + gpuName : ''}`
    perf.acc = 0
    perf.frames = 0
  }
}

// value-sorted ramp and value shares of a list of [r, g, b] (0..255) pixels
function toneStats(arr) {
  const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
  const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
  const hsv = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn
    let h = 0
    if (d > 0) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360 }
    return [h, mx ? d / mx : 0, mx]
  }
  const s = arr.slice().sort((a, b) => lum(a) - lum(b))
  const ramp = []
  for (let k = 0; k < 8; k++) {
    const a = Math.floor((k * s.length) / 8), b = Math.floor(((k + 1) * s.length) / 8), acc = [0, 0, 0]
    for (let i = a; i < b; i++) for (let c = 0; c < 3; c++) acc[c] += s[i][c]
    ramp.push(hex(acc.map((v) => v / Math.max(1, b - a))))
  }
  const band = (q) => {
    const sub = s.slice(Math.floor((q - 0.08) * s.length), Math.floor((q + 0.08) * s.length)).map(hsv)
    const m = (i) => sub.reduce((a, b) => a + b[i], 0) / Math.max(1, sub.length)
    return `${m(0).toFixed(0)}/${m(1).toFixed(2)}/${m(2).toFixed(2)}`
  }
  const share = (f) => +(arr.filter(f).length / arr.length).toFixed(3)
  return { ramp, bright: share((p) => hsv(p)[2] > 0.75), dark: share((p) => hsv(p)[2] < 0.35), bands: [band(0.1), band(0.5), band(0.9)] }
}

// ---- go ----------------------------------------------------------------------------------------
const panel = createPanel(P, onChange)
if (params.has('clean')) { document.body.classList.add('clean'); panel.gui.hide() }
resize()
onChange('all')
setGame()
if (params.get('view')) setView(params.get('view'))
else if (params.get('cam') === 'low') { P.view.camera = 'low'; onChange('camera') }
requestAnimationFrame(frame)

// for the scripts in scripts/: deterministic frames, views, strokes, timing
window.__paint = {
  P, U, G, state, renderer, fields, VIEWS, scene, near, far, stalks, sceneRT, clippings, pointer, SP, pace, trefoils, flowers,
  // sow species `key` along a path of [x, z] points (as a sowing drag does)
  sow(key, points, radius = P.species.radius) {
    P.species.sow = key
    let last = null
    for (const [x, z] of points) {
      if (!last) sowStamp(x, z, radius)
      else {
        const dx = x - last[0], dz = z - last[1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.3)))
        const len = Math.hypot(dx, dz) || 1
        for (let i = 1; i <= n; i++) sowStamp(last[0] + (dx * i) / n, last[1] + (dz * i) / n, radius, dx / len, dz / len)
      }
      last = [x, z]
    }
  },
  // godray spots and the canopy tone probe they are picked from (r tone, g cloud light), for tuning
  rays: { slots, probe() { probeFrame = -1; probe(); return { size: PROBE, half: P.rays.spread + 1, data: probeBuf } } },
  apply: (next) => panel.apply(merged(next)),
  setPixel,
  palette: () => pixMat.uniforms.uPalRgb.value.slice(0, pix.n).map(_hexOf),
  setView,
  setGame,
  setCamera: (c) => (c === 'game' ? setGame() : (P.view.camera = 'low', onChange('camera'))),
  reachAt,
  mapRadius,
  // render one frame at a fixed animation time (for stills and A/B)
  frameAt(t, now = state.now) { state.time = t; state.now = now; render() },
  // advance n frames of dt as the loop does (clippings, the cursor's spring), then draw
  step(n = 1, dt = 1 / 60) {
    for (let i = 0; i < n; i++) {
      state.time += dt; state.now += dt; state.dt = dt
      clippings.update(dt, U.uWindDir.value.x * P.wind.strength * 0.9, U.uWindDir.value.y * P.wind.strength * 0.9)
      keyMove(dt)
      if (P.view.camera === 'game') placeGame(dt)
      followCursor(dt)
      easeCursor(dt)
      render()
    }
  },
  mow(points, radius = P.mow.radius) {
    let last = null
    for (const [x, z] of points) {
      if (last) {
        const dx = x - last[0], dz = z - last[1], len = Math.hypot(dx, dz)
        const n = Math.max(1, Math.ceil(len / (radius * 0.3)))
        for (let i = 1; i <= n; i++) {
          const px = last[0] + (dx * i) / n, pz = last[1] + (dz * i) / n, k = reachAt(px, pz)
          if (k > 0.01) mowStamp(px, pz, radius, dx / len, dz / len, k)
        }
      }
      last = [x, z]
    }
  },
  // hue/value histogram of the grass in a screen box (fractions), same bins and mask as match.py
  measure(box) {
    const gl = renderer.getContext()
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
    const x0 = Math.floor(box[0] * W), x1 = Math.floor(box[2] * W)
    const y0 = Math.floor((1 - box[3]) * H), y1 = Math.floor((1 - box[1]) * H)
    const w = x1 - x0, h = y1 - y0
    const px = new Uint8Array(w * h * 4)
    gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    const hist = new Float64Array(24 * 16), sh = new Float64Array(16)
    const vals = []
    let n = 0
    for (let i = 0; i < w * h; i += 2) {
      const r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn + 1e-9
      let hue = mx === r ? ((((g - b) / d) % 6) + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
      hue *= 60
      const sat = mx > 0 ? (mx - mn) / (mx + 1e-9) : 0
      if ((hue > 178 && hue < 260 && sat > 0.3) || sat <= 0.12) continue
      const hb = Math.floor(((hue - 40) / 160) * 24), vb = Math.min(15, Math.floor(mx * 16))
      if (hb >= 0 && hb < 24) hist[hb * 16 + vb]++
      sh[Math.min(15, Math.floor(sat * 16))]++
      vals.push(mx)
      n++
    }
    for (let i = 0; i < hist.length; i++) hist[i] /= n || 1
    for (let i = 0; i < 16; i++) sh[i] /= n || 1
    vals.sort((a, b) => a - b)
    const q = (f) => vals[Math.floor(f * (vals.length - 1))] || 0
    return { hist: Array.from(hist), sat: Array.from(sh), p5: q(0.05), p50: q(0.5), p95: q(0.95), cover: n / ((w * h) / 2) }
  },
  // the frame's own value-sorted 8-step ramp, the share of bright (v > 0.75) and dark (v < 0.35)
  // pixels and hue/sat/value at the 10th, 50th and 90th percentile of value, in a screen box, for
  // matching ref5 (the same numbers as for the reference's grass)
  tones(box = [0, 0, 1, 1]) {
    render()
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
    const x0 = Math.floor(box[0] * W), x1 = Math.floor(box[2] * W), y0 = Math.floor((1 - box[3]) * H), y1 = Math.floor((1 - box[1]) * H)
    const px = new Uint8Array((x1 - x0) * (y1 - y0) * 4)
    gl.readPixels(x0, y0, x1 - x0, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, px)
    const arr = []
    for (let i = 0; i < px.length; i += 16) arr.push([px[i], px[i + 1], px[i + 2]])
    return toneStats(arr)
  },
  toneStats,
  // fraction of the dyn window in cloud shadow, sampled at several times
  shadowCover(times = [0, 20, 40, 60, 80, 100, 120, 140]) {
    const rt = fields.dynRT, n = rt.width, buf = new Uint16Array(n * n * 4), out = []
    for (const t of times) {
      fields.bakeDyn(P, t, U.uWindDir.value, t, U.uSunDir.value)
      renderer.readRenderTargetPixels(rt, 0, 0, n, n, buf)
      let sh = 0
      for (let i = 0; i < n * n; i += 3) sh += 1 - THREE.DataUtils.fromHalfFloat(buf[i * 4 + 1])
      out.push(sh / (n * n / 3))
    }
    return { mean: +(out.reduce((a, b) => a + b) / out.length).toFixed(3), min: +Math.min(...out).toFixed(3), max: +Math.max(...out).toFixed(3) }
  },
  // median ms per frame with a GPU sync each frame
  bench(n = 120) {
    const gl = renderer.getContext(), px = new Uint8Array(4), times = []
    for (let i = 0; i < n; i++) {
      const t0 = performance.now()
      state.time += 1 / 60
      render()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      times.push(performance.now() - t0)
    }
    times.sort((a, b) => a - b)
    return { msMedian: +times[n >> 1].toFixed(2), blades: [near.geometry.instanceCount, far.geometry.instanceCount, stalks.geometry.instanceCount, trefoils.geometry.instanceCount], size: [renderer.domElement.width, renderer.domElement.height] }
  },
}
