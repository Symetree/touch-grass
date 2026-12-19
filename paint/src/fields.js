import * as THREE from 'three'
import { paintBakeFrag, dynBakeFrag, terrainBakeFrag, bakeVert, stampVert, mowStampFrag, handStampFrag, fillFrag } from './shaders.js'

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
export function createLut() {
  const data = new Uint8Array(256 * 4)
  const tex = new THREE.DataTexture(data, 256, 1, THREE.RGBAFormat)
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.colorSpace = THREE.NoColorSpace
  function set(stops) {
    const cols = stops.map(hexRgb)
    for (let i = 0; i < 256; i++) {
      const f = (i / 255) * (cols.length - 1)
      const k = Math.min(cols.length - 2, Math.floor(f)), u = f - k
      const s = u * u * (3 - 2 * u) // smoothstep between stops so the ramp has no visible kinks
      for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(cols[k][c] + (cols[k + 1][c] - cols[k][c]) * s)
      data[i * 4 + 3] = 255
    }
    tex.needsUpdate = true
  }
  return { tex, set }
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
    dyn: fieldWindow(80, 512), // 15.6 cm: gusts and the soft cloud penumbra
    edit: fieldWindow(48, 1024), // 4.7 cm: mowing (hand paint at half that)
  }
  const terrainRT = new THREE.WebGLRenderTarget(512, 512, half)
  const paintRT = new THREE.WebGLRenderTarget(1536, 1536, half)
  const dynRT = new THREE.WebGLRenderTarget(512, 512, half)
  // edits ping-pong so their window can shift without losing what was done
  const mowOpts = { ...half, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
  const mowRT = [new THREE.WebGLRenderTarget(1024, 1024, mowOpts), new THREE.WebGLRenderTarget(1024, 1024, mowOpts)]
  const handRT = [new THREE.WebGLRenderTarget(512, 512, half), new THREE.WebGLRenderTarget(512, 512, half)]
  const cur = { mow: 0, hand: 0 }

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
  function bakeDyn(P, time, windDir) {
    const u = dynMat.uniforms
    u.uTime.value = time
    u.uWindDir.value.copy(windDir)
    u.uGust.value.set(P.wind.gustScale, P.wind.gustSpeed, 0, 0)
    const c = P.clouds
    u.uCloud.value.set(c.size, c.stretch, c.speed, c.soft)
    u.uCloud2.value.set(P.light.cloudShadow > 0 ? c.count : 0, c.puff, c.sway, c.domain)
    u.uCloudDensity.value = c.density
    bake(dynMat, dynRT)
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
    if (W.edit.follow(x, z, 6, 8)) { shiftEdit(mowRT, 'mow'); shiftEdit(handRT, 'hand'); moved.edit = true }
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

  bakeTerrain()
  clearHand()
  clearMow()

  return {
    W, dynRT,
    terrainTex: terrainRT.texture, paintTex: paintRT.texture, dynTex: dynRT.texture,
    mowTex: () => mowRT[cur.mow].texture,
    mowRT: () => mowRT[cur.mow],
    bakePaint, paintMean, bakeDyn, follow, mowAt, paintAt, clearHand, clearMow,
  }
}
