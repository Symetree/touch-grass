import * as THREE from 'three'
import { paintBakeFrag, dynBakeFrag, terrainBakeFrag, bakeVert, stampVert, mowStampFrag, handStampFrag, fillFrag, pushSimFrag, sowFrag } from './shaders.js'
import { rows, LUT_ROWS, SPECIES, TAB_W, table } from './species.js'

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
export function terrainHeight(x, z) {
  return (tfbm(x * 0.11 + 4, z * 0.11 + 9) - 0.5) * 1.1 + (tfbm(x * 0.32 + 21, z * 0.32) - 0.5) * 0.25
}

// ---- colour ramp ---------------------------------------------------------------------------------
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
// One row per ramp: row 0 the live ramp, then each species' turn of it and the accents (species.js).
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
  function set(stops, st = steps) {
    steps = st
    rowStops = rows(stops)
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

export function createFields(renderer) {
  const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }
  const W = {
    terrain: fieldWindow(128, 512), // 25 cm: the ground rolls over metres
    paint: fieldWindow(96, 1536), // 6.25 cm: one tone per blade root
    dyn: fieldWindow(80, 1024), // 7.8 cm: gusts, the leaf shade's outline and its sunflecks
    edit: fieldWindow(48, 1024), // 4.7 cm: mowing (hand paint at half that)
    push: fieldWindow(24, 384), // 6.25 cm: the cursor's push (only acts where the view is sharp)
  }
  const terrainRT = new THREE.WebGLRenderTarget(512, 512, half)
  const paintRT = new THREE.WebGLRenderTarget(1536, 1536, half)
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
  const cur = { mow: 0, hand: 0, push: 0, sp: 0 }

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  const scene = new THREE.Scene()
  scene.add(quad)
  const mat = (frag, uniforms, vert = bakeVert, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra })

  const terrainMat = mat(terrainBakeFrag, { uRect: { value: W.terrain.rect }, uTexel: { value: W.terrain.texel } })
  const paintMat = mat(paintBakeFrag, {
    uRect: { value: W.paint.rect },
    uEditRect: { value: W.edit.rect },
    uPaintA: { value: new THREE.Vector4() },
    uPaintB: { value: new THREE.Vector4() },
    uPaintC: { value: new THREE.Vector4() },
    uStreak: { value: new THREE.Vector4() },
    uComb: { value: new THREE.Vector4() },
    uHand: { value: handRT[0].texture },
  })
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
    uCanSun: { value: new THREE.Vector4(1, 0, 1, 1) },
    uCanShift: { value: new THREE.Vector2() },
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
  // cloudTime: the clouds' clock (defaults to the wind's); sun: the light's direction (leaf shade)
  function bakeDyn(P, time, windDir, cloudTime = time, sun = null) {
    const u = dynMat.uniforms
    u.uTime.value = time
    u.uCloudT.value = cloudTime
    u.uWindDir.value.copy(windDir)
    u.uGust.value.set(P.wind.gustScale, P.wind.gustSpeed, 0, 0)
    const c = P.clouds
    u.uCloud.value.set(c.size, c.stretch, c.speed, c.soft)
    u.uCloud2.value.set(P.light.cloudShadow > 0 ? c.count : 0, c.puff, c.sway, c.domain)
    u.uCloudDensity.value = c.density
    // leaf shade: the canopy's noise threshold for the wanted cover (fbm plus the leafy outline is ~normal around 0.5, sd ~0.16; measured with shadowCover)
    const k = P.canopy, leaves = c.mode !== 'clouds'
    const cover = Math.min(0.98, Math.max(0.02, k.cover))
    u.uCan.value.set(1 / Math.max(k.size, 0.5), 0.5 + 0.16 * invNorm(1 - cover), k.soft, k.leaf)
    u.uCan2.value.set(k.flecks, k.fleck, k.flutter, leaves ? 1 : 0)
    if (leaves) {
      u.uCloud2.value.x = P.light.cloudShadow > 0 && k.density > 0 ? 1 : 0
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
  // a mower pass: the grass here is fully regrown at now + regrow; the lean follows the stroke
  function mowAt(x, z, radius, now, dx, dz, regrow) {
    mowStamp.uniforms.uVal.value.set(dx * 0.55, dz * 0.55, 0, now + regrow)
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

  // the dyn bake runs every frame at a fixed cost (about 4 ms at 1024² on an Iris Xe, 1 ms at 512²):
  // P.view.shadowRes trades the leaf shade's crispness for it
  function setDynRes(res) {
    if (dynRT.width === res) return
    dynRT.setSize(res, res)
    W.dyn.texel = W.dyn.size / res
  }

  return {
    W, dynRT, setDynRes,
    terrainTex: terrainRT.texture, paintTex: paintRT.texture, dynTex: dynRT.texture,
    mowTex: () => mowRT[cur.mow].texture,
    pushTex: () => pushRT[cur.push].texture,
    pushRT: () => pushRT[cur.push],
    stepPush,
    mowRT: () => mowRT[cur.mow],
    spTex: () => spRT[cur.sp].texture,
    spRT: () => spRT[cur.sp],
    sowAt, clearSpecies,
    bakePaint, paintMean, bakeDyn, follow, mowAt, paintAt, clearHand, clearMow,
  }
}
