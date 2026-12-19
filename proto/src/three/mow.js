import * as THREE from 'three'
import { trailVertShader, mowFragShader } from './shaders/trail.js'
import { MAP_TEX_SIZE } from './trail.js'
import { brushStrokeSegments } from './cylBrush.js'

/**
 * Continuous mow ping-pong RT — stamps a hard circle matching the trail brush
 * while cutting, then decays so maturity-driven regrowth can take over.
 *
 * Must be HalfFloat (as in index.html): UnsignedByte quantizes
 * `prev - safeDelta/20` (~0.0008) back to the same byte, so scars never fade
 * and blades stay stuck at the cut floor forever.
 */
export function createMowRTs(mapTexSize = MAP_TEX_SIZE) {
  const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat }
  return [
    new THREE.WebGLRenderTarget(mapTexSize, mapTexSize, opts),
    new THREE.WebGLRenderTarget(mapTexSize, mapTexSize, opts),
  ]
}

export function createMowSystem({
  renderer, grassMaterial, fieldBounds, mowPair, getBrushSizeUV,
}) {
  const { fieldMaxX, fieldMinX, fieldMaxZ, fieldMinZ } = fieldBounds
  const fieldW = fieldMaxX - fieldMinX
  const fieldD = fieldMaxZ - fieldMinZ

  let mowRead = mowPair[0]
  let mowWrite = mowPair[1]

  const mowScene = new THREE.Scene()
  const mowCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const mowMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uPrevMow:    { value: mowRead.texture },
      uMouse:      { value: new THREE.Vector2(-10, -10) },
      uMousePrev:  { value: new THREE.Vector2(-10, -10) },
      uBrushSize:  { value: 0.007 },
      uCutMode:    { value: 0.0 },
      uDecayOnly:  { value: 0.0 },
      uDecayDelta: { value: 0.0 },
      uFieldAspect: { value: 1.0 },
    },
    vertexShader: trailVertShader,
    fragmentShader: mowFragShader,
  })

  const mowQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mowMaterial)
  mowScene.add(mowQuad)

  const fieldAspect = fieldD / fieldW
  mowMaterial.uniforms.uFieldAspect.value = fieldAspect

  grassMaterial.uniforms.uMowMap.value = mowRead.texture
  grassMaterial.uniforms.uMowActive.value = 0.0

  let mowHasActive = false
  let mowElapsed = 0
  let lastMowTime = -999
  // Slightly past the 20s decay so uMowActive can drop once scars are gone.
  const MAX_REGROW_TIME = 22.0

  function swapMowRT() {
    const tmp = mowRead
    mowRead = mowWrite
    mowWrite = tmp
    grassMaterial.uniforms.uMowMap.value = mowRead.texture
  }

  function renderMowPass(endU, endV, startU, startV, cutMode, decayOnly) {
    mowMaterial.uniforms.uPrevMow.value = mowRead.texture
    mowMaterial.uniforms.uMouse.value.set(endU, endV)
    mowMaterial.uniforms.uMousePrev.value.set(startU, startV)
    mowMaterial.uniforms.uCutMode.value = cutMode ? 1.0 : 0.0
    mowMaterial.uniforms.uDecayOnly.value = decayOnly ? 1.0 : 0.0
    renderer.setRenderTarget(mowWrite)
    renderer.render(mowScene, mowCamera)
    renderer.setRenderTarget(null)
    swapMowRT()
  }

  function syncBrushSize() {
    const uv = typeof getBrushSizeUV === 'function' ? getBrushSizeUV() : 0.007
    mowMaterial.uniforms.uBrushSize.value = uv
  }

  function markMow() {
    mowHasActive = true
    lastMowTime = mowElapsed
  }

  function updateMow(safeDelta, input, cutting) {
    syncBrushSize()
    mowElapsed += safeDelta
    if (mowHasActive && (mowElapsed - lastMowTime) > MAX_REGROW_TIME) {
      mowHasActive = false
    }
    if (!mowHasActive && !cutting) {
      grassMaterial.uniforms.uMowActive.value = 0.0
      return
    }

    mowMaterial.uniforms.uDecayDelta.value = safeDelta / 20.0
    renderMowPass(
      input.cursorTrailUV.x, input.cursorTrailUV.y,
      input.prevMowUV.x, input.prevMowUV.y,
      false, true,
    )

    const onGrass =
      input.cursorTrailUV.x >= 0 && input.cursorTrailUV.x <= 1 &&
      input.cursorTrailUV.y >= 0 && input.cursorTrailUV.y <= 1

    if (cutting && onGrass) {
      const endU = input.cursorTrailUV.x
      const endV = input.cursorTrailUV.y
      const startU = input.prevMowUV.x
      const startV = input.prevMowUV.y
      // Skip invalid prev (cleared / off-field sentinel).
      if (startU < -1 || startV < -1) {
        renderMowPass(endU, endV, endU, endV, true, false)
        markMow()
      } else {
        const wrapU = (grassMaterial.uniforms.uCylRadius?.value ?? 0) > 0
        const brush = mowMaterial.uniforms.uBrushSize.value
        const stepLenWorld = brush * 0.25 * Math.min(fieldW, fieldD)
        for (const seg of brushStrokeSegments(startU, startV, endU, endV, { wrapU })) {
          const distWorld = Math.hypot(
            (seg.u1 - seg.u0) * fieldW,
            (seg.v1 - seg.v0) * fieldD,
          )
          const steps = Math.min(
            48,
            Math.max(1, Math.ceil(distWorld / Math.max(1e-6, stepLenWorld))),
          )
          for (let i = 1; i <= steps; i++) {
            const t0 = (i - 1) / steps
            const t1 = i / steps
            const u0 = seg.u0 + (seg.u1 - seg.u0) * t0
            const v0 = seg.v0 + (seg.v1 - seg.v0) * t0
            const u1 = seg.u0 + (seg.u1 - seg.u0) * t1
            const v1 = seg.v0 + (seg.v1 - seg.v0) * t1
            renderMowPass(u1, v1, u0, v0, true, false)
          }
        }
        markMow()
      }
    }

    grassMaterial.uniforms.uMowActive.value = mowHasActive ? 1.0 : 0.0
  }

  function clearResidual() {
    mowMaterial.uniforms.uMouse.value.set(-10, -10)
    mowMaterial.uniforms.uMousePrev.value.set(-10, -10)
    mowMaterial.uniforms.uDecayDelta.value = 1.0
    for (let i = 0; i < 3; i++) {
      renderMowPass(-10, -10, -10, -10, false, true)
    }
    mowHasActive = false
    lastMowTime = -999
    grassMaterial.uniforms.uMowActive.value = 0.0
  }

  // Point stamp (machines / one-shot deck cuts). brushUV is field-V radius.
  function stampAt(u, v, brushUV) {
    const brush = Math.max(0.004, brushUV)
    const saved = mowMaterial.uniforms.uBrushSize.value
    mowMaterial.uniforms.uBrushSize.value = brush
    renderMowPass(u, v, u, v, true, false)
    mowMaterial.uniforms.uBrushSize.value = saved
    markMow()
    grassMaterial.uniforms.uMowActive.value = 1.0
  }

  function dispose() {
    for (const rt of mowPair) rt.dispose()
    mowMaterial.dispose()
    mowQuad.geometry.dispose()
  }

  return {
    mowMaterial,
    updateMow,
    stampAt,
    clearResidual,
    syncBrushSize,
    dispose,
  }
}
