import * as THREE from 'three'
import { paintBakeFrag, coverBakeFrag, swardBakeFrag, dynBakeFrag, terrainBakeFrag, bakeVert, stampVert, mowStampFrag, handStampFrag, fillFrag, pushSimFrag, waveSimFrag, sowFrag } from './shaders.js'
import { rows, LUT_ROWS, SPECIES, TAB_W, table } from './species.js'
import { createDapple } from './grain.js'

// ---- terrain height on the CPU: bit-identical to theight() in shaders.js -------------------------
function ihash(x, y) {
  let h = (Math.imul(x + 32768, 374761393) + Math.imul(y + 32768, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function tnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  const a = ihash(ix, iy), b = ihash(ix + 1, iy), c = ihash(ix, iy + 1), d = ihash(ix + 1, iy + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const tfbm = (x, y) => tnoise(x, y) * 0.55 + tnoise(x * 2.03 + 13.1, y * 2.03 + 5.2) * 0.28 + tnoise(x * 4.1 + 7.7, y * 4.1 + 1.3) * 0.17
// the Dunes: as duneH() in shaders.js (the same integer-hash noise; the rest in doubles, so within a
// hair of the GPU's). [height, share of the dune's height, the dune's height]
const DW = [0.9063078, 0.4226183], CREST = 0.75
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
function duneH(x, y) {
  const qx = x * DW[0] + y * DW[1], qy = -x * DW[1] + y * DW[0]
  const warp = (tfbm(qx * 0.021 + 3, qy * 0.057 + 7) - 0.5) * 13.5 + (tfbm(qx * 0.057 + 8, qy * 0.14 + 1) - 0.5) * 4.5
  const u = (qx + warp) / 9, f = u - Math.floor(u)
  const amp = 0.4 + 1.2 * sstep(0.28, 0.68, tfbm(qx * 0.047 + 11, qy * 0.11 + 2))
  let hn
  if (f < CREST) { const s = f / CREST; hn = s + (0.5 - 0.5 * Math.cos(Math.PI * s) - s) * 0.55 }
  else hn = Math.pow(1 - (f - CREST) / (1 - CREST), 1.15)
  return [amp * hn + (tfbm(x * 0.035 + 5, y * 0.035 + 1) - 0.5) * 1.1 + (tfbm(x * 0.5 + 2, y * 0.5 + 8) - 0.5) * 0.05, hn, amp]
}
// the Marsh: as marshH() in shaders.js. Low, nearly flat land with broad hollows (pools ~10-15 m across)
// that run into each other, gentler rises between them, and a little hummocky detail on the banks
const marshH = (x, y) => (tfbm(x * 0.062 + 3, y * 0.062 + 8) - 0.5) * 1.6 + (tfbm(x * 0.17 + 11, y * 0.17 + 2) - 0.5) * 0.5 + (tfbm(x * 0.47 + 5, y * 0.47 + 1) - 0.5) * 0.1
// the Stream: as streamC() .. streamH() in shaders.js. A winding creek through meadow, its course in
// world xz (STREAM_LAND: where its map's noise lies)
export const STREAM_LAND = [517.3, -233.9]
export const streamC = (x) => 2.6 * Math.sin(x * 0.16 + 0.7) + 1.4 * Math.sin(x * 0.37 + 2.1) + 0.6 * Math.sin(x * 0.71) - 2.0
const streamDC = (x) => 0.416 * Math.cos(x * 0.16 + 0.7) + 0.518 * Math.cos(x * 0.37 + 2.1) + 0.426 * Math.cos(x * 0.71)
const streamHW = (x) => 1.2 + 0.3 * Math.sin(x * 0.23 + 1.3) + 0.15 * Math.sin(x * 0.61)
function streamH(wx, wz, px, pz) {
  const dc = streamDC(wx), hw = streamHW(wx)
  const d = Math.abs((wz - streamC(wx)) / Math.sqrt(1 + dc * dc)), e = d - hw, k = d / hw
  const bed = -0.42 * Math.pow(Math.max(1 - k * k, 0), 0.7) + (tfbm(px * 0.9 + 3, pz * 0.9 + 1) - 0.5) * 0.06 * (1 - sstep(0.6, 1, k))
  const bank = 0.28 * sstep(0, 0.9, e) + (tfbm(px * 0.5 + 9, pz * 0.5 + 4) - 0.5) * 0.04 * sstep(0.2, 0.9, e)
  const hills = Math.max(tfbm(px * 0.06 + 2, pz * 0.06 + 7) - 0.3, 0) * 2.2 * sstep(1.5, 7, e)
  return (e < 0 ? bed : bank) + hills
}
// the Dunes' oasis: as oasisH() and oasisVeg() in shaders.js (o: x, z in the map's noise, d across at
// the waterline, level)
const smin = (a, b, k) => { const h = Math.min(1, Math.max(0, 0.5 + 0.5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h) }
function oasisR(px, pz, o) {
  const dx = px - o.x, dz = pz - o.z
  const qx = (0.76 * dx - 0.65 * dz) / 1.3, qz = (0.65 * dx + 0.76 * dz) / 0.78
  const l = Math.hypot(qx, qz), il = 1 / Math.max(l, 1e-4)
  const edge = 1 + 1.2 * (tfbm(qx * il * 0.95 + 31, qz * il * 0.95 + 7) - 0.5) + 0.3 * (tfbm(px * 0.7 + 13, pz * 0.7 + 29) - 0.5)
  return l / (0.5 * o.d * edge)
}
function oasisH(px, pz, h, o) {
  const r = oasisR(px, pz, o)
  return smin(h, r < 1 ? o.level - 0.55 * (1 - r * r) : o.level + 0.35 * (r - 1) * 0.5 * o.d, 0.5)
}
function oasisVeg(px, pz, v, o) {
  const r = oasisR(px, pz, o)
  return Math.max(v, sstep(0.92, 1.05, r) * (1 - sstep(1.35, 2.1, r + 0.4 * (tfbm(px * 0.4 + 6, pz * 0.4 + 2) - 0.5))))
}
// where in the noise the map's land lies (each map is its own stretch of country; the meadow at 0), and
// what land it is (kind: 0 rolling hills, 1 dunes, 2 marsh, 3 stream); oasis: the Dunes' (or null)
export const land = { x: 0, z: 0, kind: 0, oasis: null }
// the land without the oasis (where to put it)
export function duneHeight(x, z) { return duneH(x + land.x, z + land.z)[0] }
export function terrainHeight(x, z) {
  const wx = x, wz = z
  x += land.x; z += land.z
  if (land.kind === 1) { const h = duneH(x, z)[0]; return land.oasis ? oasisH(x, z, h, land.oasis) : h }
  if (land.kind === 2) return marshH(x, z)
  if (land.kind === 3) return streamH(wx, wz, x, z)
  return (tfbm(x * 0.11 + 4, z * 0.11 + 9) - 0.5) * 1.1 + (tfbm(x * 0.32 + 21, z * 0.32) - 0.5) * 0.25
}
// the land's heights below which each share of it lies (shares 0..1, sorted or not), measured at the
// points xz (a flat list x, z, x, z, ...: where the game camera's pixels land): the water level that
// leaves that share of what is seen under water
export function landShares(shares, xz) {
  const h = new Float32Array(xz.length / 2)
  for (let i = 0; i < h.length; i++) h[i] = terrainHeight(xz[i * 2], xz[i * 2 + 1])
  h.sort()
  return shares.map((s) => h[Math.min(h.length - 1, Math.max(0, Math.round(s * (h.length - 1))))])
}
// where dune grass can grow at (x, z) (0..1), as duneVeg() in shaders.js
export function duneVeg(x, z) {
  x += land.x; z += land.z
  const [, hn, amp] = duneH(x, z)
  const v = Math.max(1 - sstep(0.04, 0.26, hn), 0.7 * (1 - sstep(0.5, 0.95, amp)) * (1 - sstep(0.2, 0.5, hn))) * sstep(0.4, 0.62, tfbm(x * 0.3 + 17, z * 0.3 + 3))
  return land.oasis ? oasisVeg(x, z, v, land.oasis) : v
}

// ---- colour ramp ---------------------------------------------------------------------------------
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
// One row per ramp: row 0 the grass's, then each species' turn of it and the accents (species.js).
// Shaders sample a row at its texel centre, so rows never bleed into each other.
export function createLut() {
  const data = new Uint8Array(256 * 4 * LUT_ROWS)
  const tex = new THREE.DataTexture(data, 256, LUT_ROWS, THREE.RGBAFormat)
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.colorSpace = THREE.NoColorSpace
  let rowStops = [], steps = 0
  // steps 0: smoothstep between stops, so the ramp has no visible kinks; toward 1 each stop holds over
  // more of its span and the change between two gathers in the middle, so tones settle into the
  // palette's colours as a painter's mixed piles (never a hard band: the change keeps a quarter)
  function fillRow(r, stops) {
    const cols = stops.map(hexRgb), o = r * 256 * 4
    const w = 0.5 - 0.38 * Math.min(1, Math.max(0, steps))
    for (let i = 0; i < 256; i++) {
      const f = (i / 255) * (cols.length - 1)
      const k = Math.min(cols.length - 2, Math.floor(f))
      const u = Math.min(1, Math.max(0, (f - k - 0.5 + w) / (2 * w)))
      const s = u * u * (3 - 2 * u)
      for (let c = 0; c < 3; c++) data[o + i * 4 + c] = Math.round(cols[k][c] + (cols[k + 1][c] - cols[k][c]) * s)
      data[o + i * 4 + 3] = 255
    }
  }
  function set(stops, snow, st = steps, water = null, lush = null) {
    steps = st
    rowStops = rows(stops, snow, water, lush)
    rowStops.forEach((st, r) => fillRow(r, st))
    tex.needsUpdate = true
  }
  // a row's colour at tone t, for swatches
  const at = (r, t) => { const i = Math.round(t * 255) * 4 + r * 1024; return `rgb(${data[i]},${data[i + 1]},${data[i + 2]})` }
  return { tex, set, at, rows: () => rowStops }
}

// the species table as a float texture: TAB_W texels per species, one species per row
export function createSpeciesTable() {
  const data = new Float32Array(TAB_W * 4 * SPECIES.length)
  const tex = new THREE.DataTexture(data, TAB_W, SPECIES.length, THREE.RGBAFormat, THREE.FloatType)
  tex.magFilter = tex.minFilter = THREE.NearestFilter
  return { tex, set(P) { table(P, data); tex.needsUpdate = true } }
}

// the standard normal's inverse CDF (Acklam's rational approximation, ample for a coverage dial)
function invNorm(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const lo = 0.02425
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
  if (p > 1 - lo) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1) }
  const q = p - 0.5, r = q * q
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

// ---- field windows that follow the focus --------------------------------------------------------
// A window of `size` metres at `res` texels. It recentres in steps of `snap` metres (a whole number
// of texels), so a world point keeps exactly the same texel value and nothing shimmers.
function fieldWindow(size, res) {
  const rect = new THREE.Vector4(-size / 2, -size / 2, size, size)
  return {
    rect, prev: rect.clone(), size, texel: size / res, cx: 0, cz: 0,
    follow(x, z, snap, slack) {
      if (Math.abs(x - this.cx) <= slack && Math.abs(z - this.cz) <= slack) return false
      const nx = Math.round(x / snap) * snap, nz = Math.round(z / snap) * snap
      if (nx === this.cx && nz === this.cz) return false
      this.prev.copy(rect)
      this.cx = nx
      this.cz = nz
      rect.set(nx - size / 2, nz - size / 2, size, size)
      return true
    },
  }
}

// The snow's forest, out of view: groves of pines and birches in a ring 40-56 m out, with open
// stretches between them, so their shadows come across the snow as stripes and cones with sun between.
// A: x, z, height, crown radius; B: 0 pine / 1 birch, seed, crown base (share of the height), trunk
// radius. Fixed (seeded), padded with height-0 trees to NTREE.
const NTREE = 48
function forest() {
  let seed = 20261220
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const A = [], B = []
  const groves = 11
  for (let g = 0; g < groves && A.length < NTREE; g++) {
    const c = ((g + 0.6 * rnd()) / groves) * Math.PI * 2, spread = 0.12 + 0.22 * rnd()
    const n = 3 + Math.floor(rnd() * 5)
    for (let k = 0; k < n && A.length < NTREE; k++) {
      const a = c + (rnd() - 0.5) * spread, r = 40 + 16 * rnd(), pine = rnd() < 0.6
      const H = pine ? 20 + 12 * rnd() : 13 + 7 * rnd()
      const R = pine ? 2.2 + 1.4 * rnd() : 3 + 2 * rnd()
      A.push(new THREE.Vector4(Math.cos(a) * r, Math.sin(a) * r, H, R))
      B.push(new THREE.Vector4(pine ? 0 : 1, rnd() * 100, pine ? 0.3 : 0.45, pine ? 0.22 : 0.15))
    }
  }
  while (A.length < NTREE) { A.push(new THREE.Vector4()); B.push(new THREE.Vector4()) }
  return { A, B }
}

// Ready `material`'s program for `obj` as it's drawn with `cam` in `scene` into `target`, without
// stalling a frame: compile it in the background (KHR_parallel_shader_compile), then make the queries
// three.js makes at a program's first draw (its logs, where its uniforms are), which can hold that
// frame 0.1-0.4 s under Direct3D even once the program is compiled. For the page's background compile
// after load (main.js: prewarm).
export async function warmUp(renderer, obj, material, cam, scene, target) {
  const was = obj.material, prev = renderer.getRenderTarget()
  obj.material = material
  renderer.setRenderTarget(target)
  const done = renderer.compileAsync(obj, cam, scene)
  obj.material = was
  renderer.setRenderTarget(prev)
  await done.catch(() => {})
  if (material) renderer.properties.get(material).currentProgram?.getUniforms()
}

export function createFields(renderer) {
  const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }
  const W = {
    terrain: fieldWindow(128, 512), // 25 cm: the ground rolls over metres
    paint: fieldWindow(96, 1536), // 6.25 cm: one tone per blade root
    cover: fieldWindow(56, 1024), // 5.5 cm: the snow's and the sand's relief, and the tussocks in it
    dyn: fieldWindow(80, 1024), // 7.8 cm: gusts, the leaf shade's outline and its sunflecks
    edit: fieldWindow(48, 1024), // 4.7 cm: mowing (hand paint at half that)
    push: fieldWindow(24, 384), // 6.25 cm: the cursor's push (only acts where the view is sharp)
    wave: fieldWindow(24, 384), // 6.25 cm: the Marsh's water as the cursor stirs it
  }
  const terrainRT = new THREE.WebGLRenderTarget(512, 512, half)
  const paintRT = new THREE.WebGLRenderTarget(1536, 1536, half)
  const coverRT = new THREE.WebGLRenderTarget(1024, 1024, { ...half, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true })
  const dynRT = new THREE.WebGLRenderTarget(1024, 1024, half)
  // edits ping-pong so their window can shift without losing what was done
  const mowOpts = { ...half, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
  const mowRT = [new THREE.WebGLRenderTarget(1024, 1024, mowOpts), new THREE.WebGLRenderTarget(1024, 1024, mowOpts)]
  const handRT = [new THREE.WebGLRenderTarget(512, 512, half), new THREE.WebGLRenderTarget(512, 512, half)]
  // what grows where, over the edit window at 9.4 cm: r old species + 1 (0 = the field's species),
  // g incoming species + 1 (0 = none), b when it was sown. Float, for the time.
  const spRT = [new THREE.WebGLRenderTarget(512, 512, mowOpts), new THREE.WebGLRenderTarget(512, 512, mowOpts)]
  // the push spring steps every frame, reading last frame's state
  const pushRT = [new THREE.WebGLRenderTarget(384, 384, half), new THREE.WebGLRenderTarget(384, 384, half)]
  // the stirred water steps too (only on the Marsh): r height, g last step's
  const waveRT = [new THREE.WebGLRenderTarget(384, 384, half), new THREE.WebGLRenderTarget(384, 384, half)]
  const cur = { mow: 0, hand: 0, push: 0, sp: 0, wave: 0 }

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(quad)
  const mat = (frag, uniforms, vert = bakeVert, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra })

  const uLand = { value: new THREE.Vector2() }, uKind = { value: 0 }, uOasis = { value: new THREE.Vector4() }
  const terrainMat = mat(terrainBakeFrag, { uRect: { value: W.terrain.rect }, uTexel: { value: W.terrain.texel }, uLand, uKind, uOasis, uOne: { value: 1 } })
  const paintMat = mat(paintBakeFrag, {
    uLand, uKind, uOasis,
    uRect: { value: W.paint.rect },
    uEditRect: { value: W.edit.rect },
    uPaintA: { value: new THREE.Vector4() },
    uPaintB: { value: new THREE.Vector4() },
    uPaintC: { value: new THREE.Vector4() },
    uStreak: { value: new THREE.Vector4() },
    uComb: { value: new THREE.Vector4() },
    uHand: { value: handRT[0].texture },
  })
  const coverMat = mat(coverBakeFrag, {
    uLand, uKind, uOasis, uOne: { value: 1 },
    uRect: { value: W.cover.rect },
    uCoverKind: { value: 0 },
    uWindDir: { value: new THREE.Vector2(1, 0) },
  })
  const swardMat = mat(swardBakeFrag, { uLand, uOne: { value: 1 }, uRect: { value: W.cover.rect }, uMounds: { value: new THREE.Vector4(1.2, 0, 0, 0) } })
  const woods = forest()
  const dynMat = mat(dynBakeFrag, {
    uRect: { value: W.dyn.rect },
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(1, 0) },
    uGust: { value: new THREE.Vector4() },
    uCloud: { value: new THREE.Vector4() },
    uCloud2: { value: new THREE.Vector4() },
    uCloudDensity: { value: 1 },
    uCloudT: { value: 0 },
    uCan: { value: new THREE.Vector4() },
    uCan2: { value: new THREE.Vector4() },
    uDapple: { value: createDapple() },
    uCanSun: { value: new THREE.Vector4(1, 0, 1, 1) },
    uCanShift: { value: new THREE.Vector2() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uWoods: { value: new THREE.Vector4() },
    uTreeA: { value: woods.A },
    uTreeB: { value: woods.B },
    uDesert: { value: new THREE.Vector4() },
    uTerrain: { value: terrainRT.texture },
    uTerrRect: { value: W.terrain.rect },
    uCover: { value: coverRT.texture },
    uCoverRect: { value: W.cover.rect },
    uStand: { value: new THREE.Vector4() },
    uCut: { value: new THREE.Vector4(0, 1, 0, 0) },
    uSown: { value: new THREE.Vector4() },
    uMow: { value: null },
    uSpField: { value: null },
    uSpTab: { value: null },
    uEditRect: { value: W.edit.rect },
  })
  const stamp = new THREE.Vector4()
  // rgb replaced (latest stroke's lean), alpha MAX (the latest regrow time wins)
  const mowStamp = mat(mowStampFrag, { uStamp: { value: stamp }, uVal: { value: new THREE.Vector4() } }, stampVert, {
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
    blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  })
  const handStamp = mat(handStampFrag, { uStamp: { value: stamp }, uAmount: { value: 0 } }, stampVert, {
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  })
  const fill = mat(fillFrag, { uVal: { value: new THREE.Vector4() } })
  const pushMat = mat(pushSimFrag, {
    uPrev: { value: null },
    uRect: { value: W.push.rect },
    uPrevRect: { value: W.push.prev },
    uSeg: { value: new THREE.Vector4() },
    uPushC: { value: new THREE.Vector4() },
    uVelDir: { value: new THREE.Vector2() },
    uSpring: { value: new THREE.Vector4() },
  })
  const waveMat = mat(waveSimFrag, {
    uPrev: { value: null },
    uRect: { value: W.wave.rect },
    uPrevRect: { value: W.wave.prev },
    uSeg: { value: new THREE.Vector4() },
    uWaveC: { value: new THREE.Vector4() },
    uWaveK: { value: new THREE.Vector4() },
    uFlow: { value: new THREE.Vector4() },
    uTerrain: { value: terrainRT.texture },
    uTerrRect: { value: W.terrain.rect },
  })
  const sowMat = mat(sowFrag, { uSrc: { value: null }, uStamp: { value: new THREE.Vector4() }, uVal: { value: new THREE.Vector4() } })
  const shift = mat(/* glsl */ `
    uniform sampler2D uSrc;
    uniform vec2 uOff;
    in vec2 vUv;
    out vec4 o;
    void main() {
      vec2 s = vUv + uOff;
      o = any(lessThan(s, vec2(0.0))) || any(greaterThan(s, vec2(1.0))) ? vec4(0.0) : texture(uSrc, s);
    }`, { uSrc: { value: null }, uOff: { value: new THREE.Vector2() } })

  function bake(material, rt, scissor) {
    quad.material = material
    const prev = renderer.getRenderTarget()
    if (scissor) { rt.scissor.copy(scissor); rt.scissorTest = true }
    const auto = renderer.autoClear
    renderer.autoClear = false // full-screen bakes overwrite everything; brush stamps must keep it
    renderer.setRenderTarget(rt)
    renderer.render(scene, cam)
    renderer.autoClear = auto
    rt.scissorTest = false
    renderer.setRenderTarget(prev)
  }

  // ---- bakes ----
  const bakeTerrain = () => bake(terrainMat, terrainRT)
  // the ground cover (cover: 1 sand, 2 snow; 0 none: the sward's mounds): once for a map, and as its window
  // follows the focus
  function bakeCover() {
    if (!coverMat.uniforms.uCoverKind.value) {
      swardMat.uniforms.uMounds.value.x = lastP ? lastP.sward.size : 1.2
      return bake(swardMat, coverRT)
    }
    const a = ((lastP ? lastP.wind.dirDeg : 25) * Math.PI) / 180
    coverMat.uniforms.uWindDir.value.set(Math.cos(a), Math.sin(a))
    bake(coverMat, coverRT)
  }
  // move to another map's stretch of country: its own hills (kind 0) or dunes (1) and painted masses, and
  // what covers its ground
  function setLand(x, z, P, kind = 0, cover = 0) {
    coverMat.uniforms.uCoverKind.value = cover
    land.x = x; land.z = z; land.kind = kind; land.oasis = null
    uLand.value.set(x, z)
    uKind.value = kind
    uOasis.value.set(0, 0, 0, 0)
    bakeTerrain()
    bakePaint(P)
    bakeCover()
  }
  // the Dunes' oasis (o: x, z in the map's noise, d across at the waterline, level), or null for none
  function setOasis(o) {
    land.oasis = o
    uOasis.value.set(o ? o.x : 0, o ? o.z : 0, o ? o.d : 0, o ? o.level : 0)
    bakeTerrain()
    if (lastP) bakePaint(lastP)
    bakeCover()
  }
  let lastP = null
  // worldBox [x0, z0, x1, z1]: rebake only the texels a brush stroke touched
  function bakePaint(P, worldBox) {
    lastP = P
    const p = P.paint, b = P.blades
    const u = paintMat.uniforms
    u.uPaintA.value.set(p.largeScale, p.largeLo, p.largeHi, p.medScale)
    u.uPaintB.value.set(p.medAmt, p.darkScale, p.darkThresh, p.darkAmt)
    u.uPaintC.value.set(p.yellowScale, p.yellowThresh, p.yellowAmt, p.edge)
    u.uStreak.value.set(p.streakScale, p.streakAmt, p.streakStretch, 0)
    u.uComb.value.set((b.combDeg * Math.PI) / 180, b.combTurn, b.combScale, 0)
    u.uHand.value = handRT[cur.hand].texture
    let sc = null
    if (worldBox) {
      const r = W.paint.rect, n = paintRT.width
      const x0 = Math.max(0, Math.floor(((worldBox[0] - r.x) / r.z) * n) - 2)
      const y0 = Math.max(0, Math.floor(((worldBox[1] - r.y) / r.w) * n) - 2)
      const x1 = Math.min(n, Math.ceil(((worldBox[2] - r.x) / r.z) * n) + 2)
      const y1 = Math.min(n, Math.ceil(((worldBox[3] - r.y) / r.w) * n) + 2)
      if (x1 <= x0 || y1 <= y0) return
      sc = new THREE.Vector4(x0, y0, x1 - x0, y1 - y0)
    }
    bake(paintMat, paintRT, sc)
  }
  // a tone and comb to fall back on past the paint window's edge (far out in the blur)
  function paintMean(P, out) {
    const p = P.paint, a = (P.blades.combDeg * Math.PI) / 180
    return out.set((p.largeLo + p.largeHi) / 2 + p.yellowAmt * 0.2, Math.cos(a), Math.sin(a), 0)
  }
  // cloudTime: the clouds' clock (defaults to the wind's)
  // woods: what stands out of view ({ sun, trees, mountains, dunes, mesa, range, clouds }: the sun's
  // direction; how dark the shadows fall (0 = none) of the snow's forest and mountains, and of the
  // Dunes' own dunes on each other, the mesa and the tall dunes beyond; clouds false: a clear sky; soft:
  // few, thin clouds whose shade has no edge to it (over the smooth snow a cloud's lobes would show))
  // sun: the light's direction (leaf shade); canopy: leaf shade overhead (the Meadow) or clouds
  // stand: the tussocks that throw shadows on snow or sand ({ at: the threshold they show at, h: how tall
  // they stand (m), cut, sown: the mower's clocks and the sowing's (uCut, uSown in dynBakeFrag), species: the
  // species' table }), or null
  function bakeDyn(P, time, windDir, cloudTime = time, woods = null, sun = null, canopy = true, stand = null) {
    const u = dynMat.uniforms
    u.uWoods.value.set(woods ? woods.trees : 0, woods ? woods.mountains : 0, 0, 0)
    u.uDesert.value.set(woods?.dunes ?? 0, woods?.mesa ?? 0, woods?.range ?? 0, 0)
    if (woods) u.uSunDir.value.copy(woods.sun)
    u.uStand.value.set(stand ? stand.at : 0, stand ? stand.h : 0, W.dyn.cx, W.dyn.cz)
    if (stand) {
      u.uCut.value.fromArray(stand.cut)
      u.uSown.value.fromArray(stand.sown)
      u.uSpTab.value = stand.species
    }
    u.uMow.value = mowRT[cur.mow].texture
    u.uSpField.value = spRT[cur.sp].texture
    u.uTime.value = time
    u.uCloudT.value = cloudTime
    u.uWindDir.value.copy(windDir)
    u.uGust.value.set(P.wind.gustScale, P.wind.gustSpeed, 0, 0)
    const c = P.clouds
    const thin = !!woods?.soft
    u.uCloud.value.set(c.size, c.stretch, c.speed, thin ? c.size * 0.6 : c.soft)
    u.uCloud2.value.set(woods?.clouds !== false ? (thin ? Math.ceil(c.count * 0.5) : c.count) : 0, c.puff, c.sway, c.domain)
    u.uCloudDensity.value = thin ? c.density * 0.6 : c.density
    // leaf shade: the canopy's noise threshold for the wanted cover (its fbm is ~normal around 0.5, sd ~0.16;
    // the flecks let a little more light in: measured)
    const k = P.canopy, leaves = canopy && c.mode !== 'clouds'
    const cover = Math.min(0.98, Math.max(0.02, k.cover))
    u.uCan.value.set(1 / Math.max(k.size, 0.5), 0.5 + 0.16 * invNorm(1 - cover), k.soft, k.leaf)
    u.uCan2.value.set(k.flecks, k.fleck, k.flutter, leaves ? 1 : 0)
    if (leaves) {
      u.uCloud2.value.x = k.density > 0 ? 1 : 0
      const sx = sun ? sun.x : 0.6, sy = sun ? Math.max(sun.y, 0.06) : 0.64, sz = sun ? sun.z : -0.4
      const h = Math.hypot(sx, sz) || 1
      // a low sun stretches the shade away from it, by 1 / sin(elevation) (capped, so dawn stays legible)
      u.uCanSun.value.set(sx / h, sz / h, Math.min(3, 1 / Math.max(sy, 1e-3)), k.density)
      u.uCanShift.value.set((sx / sy) * k.height, (sz / sy) * k.height)
    }
    bake(dynMat, dynRT)
  }

  // One step of the push spring around (x, z). c = { ax, az, bx, bz (this frame's cursor segment),
  // radius, strength, sweep, vx, vz (travel direction) }; P.push gives the springs.
  function stepPush(x, z, dt, c, Pp) {
    const w = W.push, t = w.texel
    w.prev.copy(w.rect)
    w.cx = Math.round(x / t) * t
    w.cz = Math.round(z / t) * t
    w.rect.set(w.cx - w.size / 2, w.cz - w.size / 2, w.size, w.size)
    const u = pushMat.uniforms
    u.uPrev.value = pushRT[cur.push].texture
    u.uSeg.value.set(c.ax, c.az, c.bx, c.bz)
    u.uPushC.value.set(c.radius, c.strength, c.sweep, Math.min(dt, 1 / 30))
    u.uVelDir.value.set(c.vx, c.vz)
    u.uSpring.value.set(Pp.spring, Pp.damping, Pp.grab, 0)
    cur.push = 1 - cur.push
    bake(pushMat, pushRT[cur.push])
  }

  // The stirred water around (x, z): steps of at most 1/60 s over this frame. c = { ax, az, bx, bz (the
  // cursor's path this frame), radius, push (m/s) }; k = { speed, damping, level, pull }
  function stepWave(x, z, dt, c, k) {
    const w = W.wave, t = w.texel, u = waveMat.uniforms
    const n = Math.min(3, Math.max(1, Math.ceil(dt * 60))), h = Math.min(dt, 1 / 20) / n
    u.uWaveK.value.set(k.speed, k.damping, k.level, k.pull)
    u.uFlow.value.x = k.flow ?? 0
    for (let i = 0; i < n; i++) {
      w.prev.copy(w.rect)
      if (i === 0) {
        w.cx = Math.round(x / t) * t
        w.cz = Math.round(z / t) * t
        w.rect.set(w.cx - w.size / 2, w.cz - w.size / 2, w.size, w.size)
      }
      // the path is shared out over the steps
      const f0 = i / n, f1 = (i + 1) / n
      u.uSeg.value.set(c.ax + (c.bx - c.ax) * f0, c.az + (c.bz - c.az) * f0, c.ax + (c.bx - c.ax) * f1, c.az + (c.bz - c.az) * f1)
      u.uWaveC.value.set(c.radius, c.push, 0, h)
      u.uPrev.value = waveRT[cur.wave].texture
      cur.wave = 1 - cur.wave
      bake(waveMat, waveRT[cur.wave])
    }
  }
  const clearWave = () => waveRT.forEach(clearRT)

  // ---- follow the focus: returns what moved ----
  function shiftEdit(rts, key) {
    const r = W.edit.rect, p = W.edit.prev
    shift.uniforms.uSrc.value = rts[cur[key]].texture
    shift.uniforms.uOff.value.set((r.x - p.x) / r.z, (r.y - p.y) / r.w)
    cur[key] = 1 - cur[key]
    bake(shift, rts[cur[key]])
  }
  function follow(x, z) {
    const moved = { terrain: false, paint: false, edit: false }
    if (W.terrain.follow(x, z, 16, 20)) { bakeTerrain(); moved.terrain = true }
    if (W.edit.follow(x, z, 6, 8)) { shiftEdit(mowRT, 'mow'); shiftEdit(handRT, 'hand'); shiftEdit(spRT, 'sp'); moved.edit = true }
    if (W.paint.follow(x, z, 8, 14) || moved.edit) { if (lastP) bakePaint(lastP); moved.paint = true }
    if (W.cover.follow(x, z, 7, 9)) bakeCover()
    const t = W.dyn.texel // the dyn window snaps to its own texels every frame
    W.dyn.cx = Math.round(x / t) * t
    W.dyn.cz = Math.round(z / t) * t
    W.dyn.rect.set(W.dyn.cx - W.dyn.size / 2, W.dyn.cz - W.dyn.size / 2, W.dyn.size, W.dyn.size)
    return moved
  }

  // ---- edits ----
  function stampAt(material, rt, x, z, radius) {
    const r = W.edit.rect
    stamp.set((x - r.x) / r.z, (z - r.y) / r.w, radius / r.z, radius / r.w)
    bake(material, rt)
  }
  // a mower pass: the grass here is fully regrown at now + regrow; the lean follows the stroke; b keeps
  // when it was cut (cleared: when the snow it threw up started to settle back, for a weaker stroke
  // a little before now)
  function mowAt(x, z, radius, now, dx, dz, regrow, cleared = now) {
    mowStamp.uniforms.uVal.value.set(dx * 0.55, dz * 0.55, cleared, now + regrow)
    stampAt(mowStamp, mowRT[cur.mow], x, z, radius)
  }
  // sow `id` around (x, z): texels near the centre all, thinning out over the rim (soft edge). v: field
  // species, and when a sowing counts as come in (`settle`), which decide what already stands there
  // settle: seconds after which a sowing counts as come in (sowing again over it then cuts the new plants)
  function sowAt(x, z, radius, id, now, fieldId, settle) {
    const r = W.edit.rect
    sowMat.uniforms.uSrc.value = spRT[cur.sp].texture
    sowMat.uniforms.uStamp.value.set((x - r.x) / r.z, (z - r.y) / r.w, radius / r.z, radius / r.w)
    sowMat.uniforms.uVal.value.set(id + 1, now, fieldId + 1, settle)
    cur.sp = 1 - cur.sp
    bake(sowMat, spRT[cur.sp])
  }
  function paintAt(x, z, radius, amount) {
    handStamp.uniforms.uAmount.value = amount
    stampAt(handStamp, handRT[cur.hand], x, z, radius)
  }
  function clearRT(rt) {
    fill.uniforms.uVal.value.set(0, 0, 0, 0)
    bake(fill, rt)
  }
  const clearHand = () => handRT.forEach(clearRT)
  const clearMow = () => mowRT.forEach(clearRT)
  const clearSpecies = () => spRT.forEach(clearRT)

  bakeTerrain()
  clearHand()
  clearMow()
  clearSpecies()
  pushRT.forEach(clearRT)
  waveRT.forEach(clearRT)

  // the dyn bake runs every frame at a fixed cost (about 4 ms at 1024² on an Iris Xe, 1 ms at 512²):
  // P.view.shadowRes trades the leaf shade's crispness for it
  function setDynRes(res) {
    if (dynRT.width === res) return
    dynRT.setSize(res, res)
    W.dyn.texel = W.dyn.size / res
  }

  // For the page's background compile after load (main.js: prewarm): the passes drawn only at an edit
  // or a long move (a mow's stamp, a sowing, the hand's stamp, the edit window's shift), so the first
  // of each doesn't stall a frame. One at a time, each as bake() draws it: on the quad, into a field
  // target (any of them gives the same program).
  async function prewarm() {
    for (const m of [mowStamp, sowMat, handStamp, shift]) await warmUp(renderer, quad, m, cam, scene, mowRT[0])
  }

  return {
    W, dynRT, paintRT, setDynRes, prewarm,
    terrainTex: terrainRT.texture, paintTex: paintRT.texture, coverTex: coverRT.texture, dynTex: dynRT.texture,
    mowTex: () => mowRT[cur.mow].texture,
    pushTex: () => pushRT[cur.push].texture,
    pushRT: () => pushRT[cur.push],
    stepPush,
    waveTex: () => waveRT[cur.wave].texture,
    stepWave, clearWave,
    mowRT: () => mowRT[cur.mow],
    spTex: () => spRT[cur.sp].texture,
    spRT: () => spRT[cur.sp],
    sowAt, clearSpecies,
    bakePaint, bakeCover, paintMean, bakeDyn, setLand, setOasis, follow, mowAt, paintAt, clearHand, clearMow,
  }
}
