import * as THREE from 'three'
import { trailVertShader, trailFragShader, mowFragShader } from './shaders/trail.js'

function createTrailRT(size) {
  return new THREE.WebGLRenderTarget(size, size)
}
function createMowRT(size) {
  return new THREE.WebGLRenderTarget(size, size, {
    type:   THREE.HalfFloatType,
    format: THREE.RGBAFormat,
  })
}

const MOW_CELLS_X = 48
const MOW_CELLS_Z = 48

// MAX_REGROW_TIME slightly exceeds the 20 s regrowth constant.
const MAX_REGROW_TIME = 22.0

// Trail RT skip: track frames since cursor left field.
// 0.996^750 ≈ 0.05 — trail is visually negligible after ~750 frames (~12.5 s at 60 fps).
const TRAIL_FADE_FRAMES = 750

export const MAP_TEX_SIZE = 256

// grassMaterial's uTrail/uMowMap uniforms need a real texture at
// *construction* time, so the RT pairs are built before grassMaterial exists
// and handed into createTrailMowSystem() below — mirrors index.html's actual
// load order (trail/mow RTs are created long before grassMaterial).
export function createTrailMowRTs(mapTexSize = MAP_TEX_SIZE) {
  const trailPair = [createTrailRT(mapTexSize), createTrailRT(mapTexSize)]
  const mowPair   = [createMowRT(mapTexSize), createMowRT(mapTexSize)]
  return { trailPair, mowPair }
}

/**
 * Ping-pong render targets for the mouse trail (cursor bend) and mow (cut
 * height) maps, plus the CPU mow-cell grid used only for FX gating (snip
 * audio + clip particles). `onCut(worldX, worldZ)` is called once per fresh
 * cut cell per frame (up to 3/frame) — the composition root wires this to
 * clips.spawnClips + audio.fireCutSnip so trail.js never imports either.
 */
export function createTrailMowSystem({ renderer, grassMaterial, fieldBounds, onCut, trailPair, mowPair }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const mapTexSize = MAP_TEX_SIZE

  let trailRead  = trailPair[0]
  let trailWrite = trailPair[1]
  let mowRead    = mowPair[0]
  let mowWrite   = mowPair[1]

  const trailScene = new THREE.Scene()
  const trailCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const trailMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMouse:         { value: new THREE.Vector2(-10, -10) },
      uCursorDir:     { value: new THREE.Vector2(0, 0) },
      uCursorSpeed:   { value: 0 },
      uPrevTrail:     { value: trailRead.texture },
      uFade:          { value: 0.996 },
      uBrushSize:     { value: 0.007 },
      uBrushStrength: { value: 0.85 },
      uFieldAspect:   { value: 1.0 },
    },
    vertexShader: trailVertShader,
    fragmentShader: trailFragShader,
  })

  const trailQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), trailMaterial)
  trailScene.add(trailQuad)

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
    vertexShader:   trailVertShader,
    fragmentShader: mowFragShader,
  })

  const mowScene = new THREE.Scene()
  const mowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mowMaterial)
  mowScene.add(mowMesh)

  const fieldAspect = (fieldMaxZ - fieldMinZ) / (fieldMaxX - fieldMinX)
  trailMaterial.uniforms.uFieldAspect.value = fieldAspect
  mowMaterial.uniforms.uFieldAspect.value = fieldAspect

  function bindTrailMowUniforms() {
    trailMaterial.uniforms.uPrevTrail.value = trailRead.texture
    mowMaterial.uniforms.uPrevMow.value = mowRead.texture
    grassMaterial.uniforms.uTrail.value = trailRead.texture
    grassMaterial.uniforms.uMowMap.value = mowRead.texture
  }
  bindTrailMowUniforms()

  const mowCells = new Float32Array(MOW_CELLS_X * MOW_CELLS_Z)
  let mowElapsed = 0
  let mowHasActive = false
  let lastMowTime = -999

  let trailOffFieldFrames = 0
  let trailHasResidual = false

  function mowCellIdx(wx, wz) {
    const u = Math.max(0, Math.min(1, (wx - fieldMinX) / (fieldMaxX - fieldMinX)))
    const v = Math.max(0, Math.min(1, (wz - fieldMinZ) / (fieldMaxZ - fieldMinZ)))
    const cx = Math.min(MOW_CELLS_X - 1, Math.floor(u * MOW_CELLS_X))
    const cz = Math.min(MOW_CELLS_Z - 1, Math.floor(v * MOW_CELLS_Z))
    return cz * MOW_CELLS_X + cx
  }

  function mowCellCut(wx, wz) {
    const idx = mowCellIdx(wx, wz)
    if (idx < 0) return false
    if (mowCells[idx] <= 0) return false
    const elapsed = mowElapsed - mowCells[idx]
    return elapsed < 10.0
  }

  function mowCellMark(wx, wz) {
    mowCells[mowCellIdx(wx, wz)] = mowElapsed
  }

  function applyMowAtPoint(worldX, worldZ, distWorld, clipsThisFrame) {
    const u = (worldX - fieldMinX) / (fieldMaxX - fieldMinX)
    const v = (worldZ - fieldMinZ) / (fieldMaxZ - fieldMinZ)
    if (u < 0 || u > 1 || v < 0 || v > 1) return clipsThisFrame
    const idx = mowCellIdx(worldX, worldZ)
    const recentlyCut = mowCells[idx] > 0 && (mowElapsed - mowCells[idx]) < 3.0
    if (!recentlyCut && clipsThisFrame < 3) {
      onCut(worldX, worldZ)
      clipsThisFrame++
    }
    mowCellMark(worldX, worldZ)
    mowHasActive = true
    lastMowTime  = mowElapsed
    return clipsThisFrame
  }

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
    renderer.render(mowScene, trailCamera)
    renderer.setRenderTarget(null)
    swapMowRT()
  }

  function updateMow(safeDelta, input) {
    const { cursorTrailUV, prevMowUV, isMouseDown, isTouchMowing } = input
    mowElapsed += safeDelta
    const cutting = isMouseDown || isTouchMowing
    if (!mowHasActive && !cutting) return

    mowMaterial.uniforms.uBrushSize.value = trailMaterial.uniforms.uBrushSize.value
    mowMaterial.uniforms.uDecayDelta.value = safeDelta / 20.0
    renderMowPass(
      cursorTrailUV.x, cursorTrailUV.y,
      prevMowUV.x, prevMowUV.y,
      false, true
    )

    const onGrass =
      cursorTrailUV.x >= 0 && cursorTrailUV.x <= 1 &&
      cursorTrailUV.y >= 0 && cursorTrailUV.y <= 1

    if (cutting && onGrass) {
      const endU = cursorTrailUV.x
      const endV = cursorTrailUV.y
      const startU = prevMowUV.x
      const startV = prevMowUV.y
      const fieldW = fieldMaxX - fieldMinX
      const fieldD = fieldMaxZ - fieldMinZ
      const brush = mowMaterial.uniforms.uBrushSize.value
      const distWorld = Math.hypot(
        (endU - startU) * fieldW,
        (endV - startV) * fieldD
      )
      const stepLenWorld = brush * 0.25 * Math.min(fieldW, fieldD)
      const steps = Math.min(48, Math.max(1, Math.ceil(distWorld / stepLenWorld)))

      const brushRadius = brush * 0.6
      const pad = 2
      let clipsThisFrame = 0
      for (let i = 1; i <= steps; i++) {
        const t0 = (i - 1) / steps
        const t1 = i / steps
        const u1 = startU + (endU - startU) * t1
        const v1 = startV + (endV - startV) * t1
        if (i === 1) {
          const u0 = startU + (endU - startU) * t0
          const v0 = startV + (endV - startV) * t0
          clipsThisFrame = applyMowAtPoint(fieldMinX + u0 * fieldW, fieldMinZ + v0 * fieldD, distWorld, clipsThisFrame)
        }
        clipsThisFrame = applyMowAtPoint(fieldMinX + u1 * fieldW, fieldMinZ + v1 * fieldD, distWorld, clipsThisFrame)
        const bx = Math.floor((u1 - brushRadius) * mapTexSize) - pad
        const by = Math.floor((v1 - brushRadius) * mapTexSize) - pad
        const bw = Math.ceil(brushRadius * 2 * mapTexSize) + pad * 2
        const bh = Math.ceil(brushRadius * 2 * mapTexSize) + pad * 2
        renderer.setScissorTest(true)
        renderer.setScissor(Math.max(0, bx), Math.max(0, by), Math.min(mapTexSize, bw), Math.min(mapTexSize, bh))
        renderMowPass(
          startU + (endU - startU) * t1,
          startV + (endV - startV) * t1,
          startU + (endU - startU) * t0,
          startV + (endV - startV) * t0,
          true, false
        )
        renderer.setScissorTest(false)
      }
      prevMowUV.set(endU, endV)
    } else if (onGrass) {
      prevMowUV.set(cursorTrailUV.x, cursorTrailUV.y)
    }
  }

  function updateTrail() {
    if (!trailHasResidual) return
    trailMaterial.uniforms.uPrevTrail.value = trailRead.texture
    renderer.setRenderTarget(trailWrite)
    renderer.render(trailScene, trailCamera)
    renderer.setRenderTarget(null)
    const tmp = trailRead
    trailRead = trailWrite
    trailWrite = tmp
    grassMaterial.uniforms.uTrail.value = trailRead.texture
  }

  // Mirrors animate()'s "RT idle-skip tracking" block in index.html.
  function updateIdleSkipTracking(cursorOnField) {
    if (cursorOnField) {
      trailOffFieldFrames = 0
      trailHasResidual    = true
    } else {
      trailOffFieldFrames++
      if (trailOffFieldFrames >= TRAIL_FADE_FRAMES) trailHasResidual = false
    }
    if (mowHasActive && (mowElapsed - lastMowTime) > MAX_REGROW_TIME) mowHasActive = false

    grassMaterial.uniforms.uMowActive.value   = mowHasActive ? 1.0 : 0.0
    grassMaterial.uniforms.uTrailActive.value = trailHasResidual ? 1.0 : 0.0
  }

  function dispose() {
    for (const rt of [...trailPair, ...mowPair]) rt.dispose()
    trailMaterial.dispose()
    mowMaterial.dispose()
    trailQuad.geometry.dispose()
    mowMesh.geometry.dispose()
  }

  return {
    trailMaterial,
    mowMaterial,
    mowCellCut,
    applyMowAtPoint,
    updateMow,
    updateTrail,
    updateIdleSkipTracking,
    get mowHasActive() { return mowHasActive },
    get trailHasResidual() { return trailHasResidual },
    dispose,
  }
}
