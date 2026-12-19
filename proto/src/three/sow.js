import * as THREE from 'three'
import { trailVertShader, sowFragShader } from './shaders/trail.js'
import { MAP_TEX_SIZE } from './trail.js'
import { brushStrokeSegments } from './cylBrush.js'

/**
 * Continuous sow ping-pong RT — stamps the same hard circle as the mow brush
 * while sowing. R = coverage, G = species/255, at 256×256 with the RT's
 * default linear filtering — far finer than the 134×75 economy grid, so a
 * freshly sown patch traces a smooth circle like the mow scar instead of
 * blocky cell steps.
 *
 * Grass/clover shaders treat this as a plain, unblended override: wherever
 * coverage clears a threshold, show the painted species; otherwise show the
 * real cell. Never mixed. Height/maturity are never touched here — they
 * always come straight from uField, with the (shared) mow scar giving the
 * "just disturbed" dip. There is no intermediate state for either system to
 * animate through, so there is nothing to snap or fake-grow.
 *
 * Coverage decays like the mow scar (not paint-driven, always-on) so any
 * long-lived drift between this map and the real per-cell tier — e.g. the
 * "spread" crown mechanic retiling a neighbour outside any sow stroke —
 * corrects itself instead of lying forever. By the time it decays, uField
 * has long since caught up almost everywhere (immediate refill on sow), so
 * the correction is invisible except in the rare, thin, genuinely-unsown
 * fringe.
 */
export function createSowRTs(mapTexSize = MAP_TEX_SIZE) {
  const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat }
  return [
    new THREE.WebGLRenderTarget(mapTexSize, mapTexSize, opts),
    new THREE.WebGLRenderTarget(mapTexSize, mapTexSize, opts),
  ]
}

export function createSowSystem({
  renderer, grassMaterial, fieldBounds, sowPair, getBrushSizeUV,
}) {
  const { fieldMaxX, fieldMinX, fieldMaxZ, fieldMinZ } = fieldBounds
  const fieldW = fieldMaxX - fieldMinX
  const fieldD = fieldMaxZ - fieldMinZ

  let sowRead = sowPair[0]
  let sowWrite = sowPair[1]

  const sowScene = new THREE.Scene()
  const sowCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const sowMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uPrevSow:      { value: sowRead.texture },
      uMouse:        { value: new THREE.Vector2(-10, -10) },
      uMousePrev:    { value: new THREE.Vector2(-10, -10) },
      uBrushSize:    { value: 0.007 },
      uSowMode:      { value: 0.0 },
      uSpeciesNorm:  { value: 0.0 },
      uDecayOnly:    { value: 0.0 },
      uDecayDelta:   { value: 0.0 },
      uFieldAspect:  { value: 1.0 },
    },
    vertexShader: trailVertShader,
    fragmentShader: sowFragShader,
  })

  const sowQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sowMaterial)
  sowScene.add(sowQuad)

  sowMaterial.uniforms.uFieldAspect.value = fieldD / fieldW

  grassMaterial.uniforms.uSowMap.value = sowRead.texture
  grassMaterial.uniforms.uSowActive.value = 0.0

  let sowHasActive = false
  let sowElapsed = 0
  let lastSowTime = -999
  // Same decay window as the mow scar — slightly past it so uSowActive can
  // drop once the map is fully faded.
  const DECAY_SEC = 20.0
  const MAX_ACTIVE_TIME = 22.0

  function swapSowRT() {
    const tmp = sowRead
    sowRead = sowWrite
    sowWrite = tmp
    grassMaterial.uniforms.uSowMap.value = sowRead.texture
  }

  function renderSowPass(endU, endV, startU, startV, sowMode, decayOnly, decayDelta) {
    sowMaterial.uniforms.uPrevSow.value = sowRead.texture
    sowMaterial.uniforms.uMouse.value.set(endU, endV)
    sowMaterial.uniforms.uMousePrev.value.set(startU, startV)
    sowMaterial.uniforms.uSowMode.value = sowMode ? 1.0 : 0.0
    sowMaterial.uniforms.uDecayOnly.value = decayOnly ? 1.0 : 0.0
    sowMaterial.uniforms.uDecayDelta.value = decayDelta || 0.0
    renderer.setRenderTarget(sowWrite)
    renderer.render(sowScene, sowCamera)
    renderer.setRenderTarget(null)
    swapSowRT()
  }

  function syncBrushSize() {
    const uv = typeof getBrushSizeUV === 'function' ? getBrushSizeUV() : 0.007
    sowMaterial.uniforms.uBrushSize.value = uv
  }

  function setArmedSpecies(ti) {
    sowMaterial.uniforms.uSpeciesNorm.value = Math.max(0, Math.min(255, ti | 0)) / 255
  }

  function markSow() {
    sowHasActive = true
    lastSowTime = sowElapsed
  }

  function updateSow(safeDelta, input, sowing, armedTi) {
    syncBrushSize()
    if (armedTi != null) setArmedSpecies(armedTi)
    sowElapsed += safeDelta
    if (sowHasActive && (sowElapsed - lastSowTime) > MAX_ACTIVE_TIME) {
      sowHasActive = false
    }
    if (!sowHasActive && !sowing) {
      grassMaterial.uniforms.uSowActive.value = 0.0
      return
    }

    // Continuous decay every frame, same as the mow scar — see the module
    // doc for why this is safe even though species selection never blends.
    renderSowPass(-10, -10, -10, -10, false, true, safeDelta / DECAY_SEC)

    const onGrass =
      input.cursorTrailUV.x >= 0 && input.cursorTrailUV.x <= 1 &&
      input.cursorTrailUV.y >= 0 && input.cursorTrailUV.y <= 1

    if (sowing && onGrass) {
      const endU = input.cursorTrailUV.x
      const endV = input.cursorTrailUV.y
      const startU = input.prevMowUV.x
      const startV = input.prevMowUV.y
      if (startU < -1 || startV < -1) {
        renderSowPass(endU, endV, endU, endV, true, false, 0)
        markSow()
      } else {
        const wrapU = (grassMaterial.uniforms.uCylRadius?.value ?? 0) > 0
        const brush = sowMaterial.uniforms.uBrushSize.value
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
            renderSowPass(u1, v1, u0, v0, true, false, 0)
          }
        }
        markSow()
      }
    }

    grassMaterial.uniforms.uSowActive.value = sowHasActive ? 1.0 : 0.0
  }

  function clearResidual() {
    const prevColor = new THREE.Color()
    renderer.getClearColor(prevColor)
    const prevAlpha = renderer.getClearAlpha()
    for (const rt of sowPair) {
      renderer.setRenderTarget(rt)
      renderer.setClearColor(0x000000, 1)
      renderer.clear()
    }
    renderer.setRenderTarget(null)
    renderer.setClearColor(prevColor, prevAlpha)
    sowRead = sowPair[0]
    sowWrite = sowPair[1]
    grassMaterial.uniforms.uSowMap.value = sowRead.texture
    sowHasActive = false
    lastSowTime = -999
    grassMaterial.uniforms.uSowActive.value = 0.0
  }

  function dispose() {
    for (const rt of sowPair) rt.dispose()
    sowMaterial.dispose()
    sowQuad.geometry.dispose()
  }

  return {
    sowMaterial,
    updateSow,
    clearResidual,
    syncBrushSize,
    setArmedSpecies,
    dispose,
  }
}
