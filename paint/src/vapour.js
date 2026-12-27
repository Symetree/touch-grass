import * as THREE from 'three'
import { driftVert, vapourFrag } from './fallshaders.js'

// The mist on the lowest of the Rocky Falls' pools: a picture of it from above (44 m each way), of how thick it lies and how high, carried on from frame to frame as the foam is (drift.js). It comes off the splashes: each head of
// water that lands gives off some, the more the harder that fall strikes (from: falls.js); what comes down drives it outward, low over the water; there it slows, goes along with the current and the wind, is drawn out
// in slow eddies, thins and is gone (vapourFrag). So what one sees roll out over the pool is one and the same mist, from the splash it came off to where it ends. bankFrag draws it
export const WIDE = 384 // (its points across)
const STEP = 1 / 30, WARM = 260
export function createVapour(renderer, pool, own) {
  const target = () => new THREE.WebGLRenderTarget(WIDE, WIDE, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  const from = new THREE.DataTexture(new Uint16Array(4 * WIDE * WIDE), WIDE, WIDE, THREE.RGBAFormat, THREE.HalfFloatType), out = { value: null }
  const U = { uWas: { value: null }, uFrom: { value: from }, uStep: { value: new THREE.Vector4() }, uLow: pool.uLow, uLowF: pool.uLowF, uFoam: pool.uFoam, uTile: own.uTile, uFallW: own.uFallW }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: driftVert, fragmentShader: vapourFrag, uniforms: U, depthTest: false, depthWrite: false })), scene = new THREE.Scene().add(mesh), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  mesh.frustumCulled = false
  let rt = null, now = 0, clock = null
  const step = (t, rain) => {
    const was = renderer.getRenderTarget()
    U.uWas.value = rt[now].texture
    now = 1 - now
    U.uStep.value.set(STEP, t, rain, U.uStep.value.w)
    renderer.setRenderTarget(rt[now])
    renderer.render(scene, cam)
    renderer.setRenderTarget(was)
    out.value = rt[now].texture
  }
  return {
    out, mesh, scene, cam,
    // data: where it comes from [how much, how far along that fall's edge (as `across` has it), how long that takes to fall (s), how hard what is near strikes]; level: how high the pool stands (m)
    fill(data, level) {
      for (let i = 0; i < data.length; i++) from.image.data[i] = THREE.DataUtils.toHalfFloat(data[i])
      from.needsUpdate = true
      U.uStep.value.w = level
      clock = null
    },
    open() {
      if (rt) return
      rt = [target(), target()]
      out.value = rt[now].texture
      clock = null
    },
    close() { rt?.forEach((r) => r.dispose()); rt = null; out.value = null },
    // (it lies there as it would after a while when the map is opened)
    update(t, rain) {
      if (!rt) return
      if (clock === null || Math.abs(t - clock) > 2) { clock = t; for (let i = WARM; i > 0; i--) step(t - i * STEP, rain) }
      for (let i = 0; i < 4 && clock + STEP <= t; i++) step((clock += STEP), rain)
      if (clock + STEP <= t) clock = t
    },
  }
}
