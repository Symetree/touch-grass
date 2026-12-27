import * as THREE from 'three'
import { driftVert, driftFrag } from './fallshaders.js'

// The foam on the Rocky Falls' pools: a picture of all of them (44 m each way) of its threads, rafts and holes, and of how long ago each came up, carried on from frame to frame. It comes up where falling water comes down, burst after burst;
// from there the water takes it along, outward from the fall and then down its current (cascade.js: flow), round in slow eddies, past the stones; so what one sees go down the stream is one and the same foam, and never a pattern that starts over (driftFrag).
// As it grows old its holes open, then only threads are left, and those tear and fade (poolFrag). ahead: how long after its last step this frame is (s): it is drawn that much further on
const SIZE = 2048, STEP = 1 / 30, WARM = 300
export function createDrift(renderer, tile) {
  const target = () => new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  const U = { uWas: { value: null }, uLow: { value: null }, uLowF: { value: null }, uTile: { value: null }, uStep: { value: new THREE.Vector4() } }, out = { value: null }, ahead = { value: 0 }
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: driftVert, fragmentShader: driftFrag, uniforms: U, depthTest: false, depthWrite: false })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), scene = new THREE.Scene().add(quad), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false
  let rt = null, now = 0, clock = null
  const step = (t, rain) => {
    const was = renderer.getRenderTarget()
    U.uWas.value = rt[now].texture
    now = 1 - now
    U.uStep.value.set(STEP, t, rain, 0)
    renderer.setRenderTarget(rt[now])
    renderer.render(scene, cam)
    renderer.setRenderTarget(was)
    out.value = rt[now].texture
  }
  return {
    out, ahead, mesh: quad, scene, cam,
    // (it lies there as it would after a while when the map is opened)
    open(cascade) {
      if (!cascade) { rt?.forEach((r) => r.dispose()); rt = null; clock = null; return }
      if (U.uLowF.value === cascade.flow && rt) return
      U.uLow.value = cascade.tex
      U.uLowF.value = cascade.flow
      U.uTile.value = tile()
      rt ??= [target(), target()]
      out.value = rt[now].texture
      clock = null
    },
    update(t, rain) {
      if (!rt) return
      if (clock === null || Math.abs(t - clock) > 2) { clock = t; for (let i = WARM; i > 0; i--) step(t - i * STEP, rain) }
      for (let i = 0; i < 4 && clock + STEP <= t; i++) step((clock += STEP), rain)
      if (clock + STEP <= t) clock = t
      ahead.value = Math.max(0, t - clock)
    },
  }
}
