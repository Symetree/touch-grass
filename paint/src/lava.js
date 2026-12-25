import * as THREE from 'three'
import { lavaTileFrag, lavaChartFrag, lavaLightFrag, lavaTearFrag, bakeVert } from './shaders.js'
import { LAVA_LAND, LAVA_W, lavaC, lavaDC, lavaHW, lavaEdge, lavaFrame } from './fields.js'

// The Volcano's magma: a river of it a stride or two wide, and cracks that run off it into its banks, glowing. The
// ground's shader draws it (magma, in groundFrag); here is what that reads, baked once as the map opens:
//   the tile   the magma's surface: its plates of crust, its marbling, how both lie (lavaTileFrag)
//   the chart  what lies where: the magma's edge, the ash, the cracks, its own frame round the rocks standing in it, and its
//              banks' height, for how far it reaches when it rises (lavaChartFrag)
//              (the cracks themselves are drawn from their lines, uSegs: a picture of them would be too coarse)
//   the light  what all of it sheds on the land round it (lavaLightFrag)
// and what moves: how far the surface has run, and where a stroke has torn its crust (tear, lavaTearFrag).

const TILE = [12, 4.125] // m along the flow, across it
const TRES = [2048, 704]
const CHART = 64, CRES = 1024 // m, texels
const LRES = 512
const SKIN = [48, 5.28], SRES = [1200, 132] // the crust as it is torn: m (along the flow it repeats, long after a tear has closed), texels
const HEALS = 55 // s till a tear has closed
const ALONG = 1.13 // about how far its course runs for each m of x (uAlong)
const TAU = Math.PI * 2
const lerp = (a, b, t) => a + (b - a) * t
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// The cracks: they start at the magma's edge and run off across the bank and into the ash, in straight runs that turn at
// each joint, as cooled rock breaks; some fork. Widest and hottest at the river, closing toward their ends.
// Each piece: [x0, z0, x1, z1, half-width at each end, heat at each end]
const PIECES = 2000 // (a piece's number has to fit a half float)
function makeCracks(amount) {
  const r01 = rng(90210), out = []
  const run = (x, z, dir, len, wide, heat, fork) => {
    let left = len, side = r01() < 0.5 ? -1 : 1, on = dir
    let w0 = wide, h0 = heat
    while (left > 0.05 && out.length < PIECES - 12) {
      const l = Math.min(left, lerp(0.3, 1.0, r01())), a = on + side * lerp(0.08, 0.45, r01()), n = Math.max(1, Math.round(l / 0.09))
      // (each straight run is broken a little along its way, and pinched here and there)
      for (let i = 1; i <= n; i++) {
        const j = i < n ? (r01() - 0.5) * 0.035 : 0, k = (left - (l * i) / n) / len, d = l / n
        const x1 = x + Math.cos(a) * d - Math.sin(a) * j, z1 = z + Math.sin(a) * d + Math.cos(a) * j
        const w1 = wide * Math.pow(k, 0.65) * lerp(0.6, 1.25, r01()), h1 = heat * Math.pow(k, 0.45)
        out.push([x, z, x1, z1, w0, w1, h0, h1])
        x = x1; z = z1; w0 = w1; h0 = h1
      }
      left -= l
      const k1 = left / len, w = (k) => wide * Math.pow(k, 0.65), h = (k) => heat * Math.pow(k, 0.45)
      if (fork < 2 && left > 0.5 && r01() < 0.2) run(x, z, a - side * lerp(0.55, 1.1, r01()), left * lerp(0.35, 0.75, r01()), w(k1) * 0.75, h(k1) * 0.9, fork + 1)
      side = r01() < 0.78 ? -side : side
      on += (r01() - 0.5) * 0.3
    }
  }
  for (let x = -27; x < 27; x += lerp(1, 2.6, r01())) {
    const side = r01() < 0.5 ? -1 : 1, dc = lavaDC(x), il = 1 / Math.sqrt(1 + dc * dc)
    // (from just inside the edge, wherever that lies)
    let ac = lavaHW(x) - 0.45
    const at = () => [x - dc * il * side * ac, lavaC(x) + il * side * ac]
    for (let i = 0; i < 30 && lavaEdge(...at()) < -0.04; i++) ac += 0.04
    const out90 = Math.atan2(il * side, -dc * il * side), lean = (r01() < 0.5 ? -1 : 1) * lerp(0.15, 0.85, r01())
    const go = r01() < amount // (drawn, so the rest stay where they are as the amount changes)
    const n = out.length, [x0, z0] = at()
    run(x0, z0, out90 + lean, lerp(1.6, 5.2, Math.pow(r01(), 1.3)), lerp(0.014, 0.042, r01() ** 1.4), lerp(0.75, 1, r01()), 0)
    if (!go) out.length = n
  }
  return out
}

// which piece of crack is nearest each texel of the chart: how far off its edge is, how hot it is there, its number + 1
const REACH = 0.6 // m, as far as that is worked out
function nearest(cracks) {
  const map = new Float32Array(CRES * CRES * 4), px = CHART / CRES, at = (m) => (m + CHART / 2) / px - 0.5
  for (let i = 0; i < map.length; i += 4) map[i] = REACH
  cracks.forEach(([x0, z0, x1, z1, w0, w1, h0, h1], n) => {
    const dx = x1 - x0, dz = z1 - z0, l2 = Math.max(dx * dx + dz * dz, 1e-9)
    const i0 = Math.max(0, Math.ceil(at(Math.min(x0, x1) - REACH))), i1 = Math.min(CRES - 1, Math.floor(at(Math.max(x0, x1) + REACH)))
    const j0 = Math.max(0, Math.ceil(at(Math.min(z0, z1) - REACH))), j1 = Math.min(CRES - 1, Math.floor(at(Math.max(z0, z1) + REACH)))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const vx = (i + 0.5) * px - CHART / 2 - x0, vz = (j + 0.5) * px - CHART / 2 - z0
      const t = Math.min(1, Math.max(0, (vx * dx + vz * dz) / l2)), d = Math.hypot(vx - dx * t, vz - dz * t) - lerp(w0, w1, t), o = (j * CRES + i) * 4
      if (d < map[o]) { map[o] = d; map[o + 1] = lerp(h0, h1, t); map[o + 2] = n + 1 }
    }
  })
  return map
}

export function createLava(renderer, U) {
  const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const mat = (frag, uniforms, defines) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: bakeVert, fragmentShader: frag, uniforms, ...(defines && { defines }), depthTest: false, depthWrite: false })
  function draw(m, rt, layer = 0) {
    const was = renderer.getRenderTarget(), auto = renderer.autoClear
    quad.material = m
    renderer.autoClear = false
    renderer.setRenderTarget(rt, layer)
    renderer.render(scene, cam)
    renderer.autoClear = auto
    renderer.setRenderTarget(was)
  }
  const dummy = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  dummy.needsUpdate = true

  // (nothing of it is kept on the card until the map is first opened)
  // (each in one texture, layer on layer: the ground's shader reads as many as it is allowed as it is)
  const stack = (w, h, n, o) => {
    const rt = new THREE.WebGLArrayRenderTarget(w, h, n, { depthBuffer: false })
    return Object.assign(rt.texture, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }, o), rt
  }
  const tileRT = stack(TRES[0], TRES[1], 3, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 })
  const chartRT = stack(CRES, CRES, 3, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping })
  const shrink = (tex) => { // (three makes no smaller copies of a stack it has drawn)
    const gl = renderer.getContext()
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(tex).__webglTexture)
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
    renderer.state.unbindTexture()
  }
  const lightRT = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(LRES, LRES, half)) // (what glows; near, mid, wide; all of it)
  const swapRT = new THREE.WebGLRenderTarget(LRES, LRES, half)
  const rect = new THREE.Vector4(-CHART / 2, -CHART / 2, CHART, CHART)

  const tileU = { uSize: { value: new THREE.Vector2(...TILE) }, uSrc: { value: dummy } }
  const tileM = [0, 1, 2].map((PASS) => mat(lavaTileFrag, tileU, { PASS }))
  const chartU = { uRect: { value: rect }, uAlong: { value: ALONG }, uNear: { value: dummy }, uStones: { value: dummy }, uCount: { value: 0 } }
  const chartM = [0, 1, 2].map((LAYER) => mat(lavaChartFrag, chartU, { LAYER, LAND: 4 }))
  const lightU = { uSrc: { value: dummy }, uChart: { value: chartRT.texture }, uDir: { value: new THREE.Vector4() }, uNear: { value: lightRT[1].texture }, uMid: { value: lightRT[2].texture }, uWide: { value: lightRT[3].texture }, uMagL: U.uMagL }
  const lightM = [0, 1, 2].map((PASS) => mat(lavaLightFrag, lightU, { PASS }))

  U.uMagS.value = tileRT.texture
  U.uChart.value = chartRT.texture
  U.uSegs.value = dummy
  U.uChartR.value = rect
  U.uMagT.value.set(TILE[0], TILE[1], ALONG)

  const skinRT = new THREE.WebGLRenderTarget(SRES[0], SRES[1], { ...half, type: THREE.FloatType, wrapS: THREE.RepeatWrapping })
  const tearU = { uStroke: { value: new THREE.Vector4() }, uBack: { value: new THREE.Vector4() }, uTear: { value: new THREE.Vector4() }, uSkinK: U.uSkinK }
  const tearM = Object.assign(mat(lavaTearFrag, tearU), { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })
  U.uSkin.value = skinRT.texture
  U.uSkinK.value.set(SKIN[0], SKIN[1], HEALS, 0)

  const table = (rows, w, h) => {
    const t = new THREE.DataTexture(rows instanceof Float32Array ? rows : new Float32Array(rows), w, h, THREE.RGBAFormat, THREE.FloatType)
    t.minFilter = t.magFilter = THREE.NearestFilter
    t.needsUpdate = true
    return t
  }
  let cracks = [], made = ''
  // everything that lies still, for so many cracks and these rocks ([{ x, z, r: their radius where the magma meets them }])
  function bake(amount, stones) {
    const key = [amount, ...stones.map((s) => [s.x, s.z, s.r])].join()
    if (key === made) return
    if (!made) {
      // (the other two are worked out from the first, which can't be read while its stack is drawn to)
      const first = new THREE.WebGLRenderTarget(TRES[0], TRES[1], { ...half, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping })
      draw(tileM[0], first)
      draw(tileM[0], tileRT, 0)
      tileU.uSrc.value = first.texture
      draw(tileM[1], tileRT, 1)
      draw(tileM[2], tileRT, 2)
      tileU.uSrc.value = dummy
      first.dispose()
      shrink(tileRT.texture)
    }
    made = key
    cracks = makeCracks(amount)
    for (const u of [U.uSegs, chartU.uStones]) if (u.value !== dummy) u.value.dispose()
    U.uSegs.value = cracks.length ? table(cracks.flat(), 2, cracks.length) : dummy
    chartU.uStones.value = stones.length ? table(stones.flatMap((s) => [s.x, s.z, s.r, 0]), stones.length, 1) : dummy
    chartU.uCount.value = stones.length
    chartU.uNear.value = table(nearest(cracks), CRES, CRES)
    chartM.forEach((m, i) => draw(m, chartRT, i))
    chartU.uNear.value.dispose()
    chartU.uNear.value = dummy
    shine()
  }
  // its light, from as far out as it reaches now
  let shone = 0
  function shine() {
    shone = U.uMagL.value.x
    lightU.uSrc.value = dummy
    draw(lightM[0], lightRT[0])
    const blur = (from, to, m) => {
      const d = m / CHART
      lightU.uSrc.value = from.texture; lightU.uDir.value.set(d, 0, 0, 0)
      draw(lightM[1], swapRT)
      lightU.uSrc.value = swapRT.texture; lightU.uDir.value.set(0, d, 0, 0)
      draw(lightM[1], to)
    }
    blur(lightRT[0], lightRT[1], 0.55)
    blur(lightRT[1], lightRT[2], 1.5)
    blur(lightRT[2], lightRT[3], 4)
    draw(lightM[2], lightRT[4])
  }

  // ---- what moves -------------------------------------------------------------------------------------------
  // run: how far the surface has gone (m in its own frame); slow: the clock its crust gathers and breaks up by
  const at = { run: 0, slow: 0 }
  function step(dt, speed) {
    // (its light is worked out again for every centimetre it rises or falls)
    const L = U.uMagL.value.x
    if (made && (Math.abs(L - shone) > 0.01 || (L === 0 && shone !== 0))) shine()
    at.run += dt * speed
    at.slow += dt
    // (kept small, for the shader's floats: a whole number of tiles, for every scale the tile is read at)
    U.uMag.value.x = at.run % (TILE[0] * 20)
    U.uMag.value.y = at.slow
  }
  // a stroke from (x0, z0) to (x1, z1), R to either side, k how hard (0..1), tears the crust there
  function tear(x0, z0, x1, z1, R, k) {
    const e = 0.04, a = lavaFrame(x0, z0), b = lavaFrame(x1, z1), bx = lavaFrame(x1 + e, z1), bz = lavaFrame(x1, z1 + e), run = U.uMag.value.x
    const ux = (bx[0] - b[0]) / e, vx = (bx[1] - b[1]) / e, uz = (bz[0] - b[0]) / e, vz = (bz[1] - b[1]) / e, d = ux * vz - uz * vx
    tearU.uStroke.value.set(a[0] - run, a[1], b[0] - run, b[1])
    tearU.uBack.value.set(vz / d, -vx / d, -uz / d, ux / d)
    tearU.uTear.value.set(R, k, at.slow, 0)
    draw(tearM, skinRT)
  }
  function heal() { // (all of it closed at once: a field started afresh)
    const was = renderer.getRenderTarget(), c = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha()
    renderer.setRenderTarget(skinRT)
    renderer.setClearColor(0, 0)
    renderer.clear(true, false, false)
    renderer.setClearColor(c, a)
    renderer.setRenderTarget(was)
  }
  const mats = () => [[tearM, skinRT], ...tileM.map((m) => [m, tileRT]), ...chartM.map((m) => [m, chartRT]), [lightM[0], lightRT[0]], [lightM[1], swapRT], [lightM[2], lightRT[4]]]
  return { bake, step, tear, heal, mats, scene, cam, quad, rect, light: lightRT[4], at, get cracks() { return cracks }, tileRT, chartRT, lightRT, skinRT }
}
