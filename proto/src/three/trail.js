import * as THREE from 'three'
import { trailVertShader, trailFragShader } from './shaders/trail.js'

function createTrailRT(size) {
  return new THREE.WebGLRenderTarget(size, size)
}

// Trail RT skip: track frames since cursor left field.
// 0.996^750 ≈ 0.05 — trail is visually negligible after ~750 frames (~12.5 s at 60 fps).
const TRAIL_FADE_FRAMES = 750

export const MAP_TEX_SIZE = 256

// grassMaterial's uTrail uniform needs a real texture at *construction*
// time, so the RT pair is built before grassMaterial exists and handed into
// createTrailSystem() below — mirrors index.html's actual load order.
export function createTrailRTs(mapTexSize = MAP_TEX_SIZE) {
  return [createTrailRT(mapTexSize), createTrailRT(mapTexSize)]
}

/**
 * Ping-pong render target for the mouse trail (cursor bend). Cursor push is
 * pure render — it never touches game state — and is kept byte-for-byte as
 * it was before step 1. Blade height/regrowth (formerly the mow ping-pong
 * target here) is now driven by core.js via field.js's DataTexture.
 */
export function createTrailSystem({ renderer, grassMaterial, groundMaterial, fieldBounds, trailPair }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  let trailRead  = trailPair[0]
  let trailWrite = trailPair[1]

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

  const fieldAspect = (fieldMaxZ - fieldMinZ) / (fieldMaxX - fieldMinX)
  trailMaterial.uniforms.uFieldAspect.value = fieldAspect

  grassMaterial.uniforms.uTrail.value = trailRead.texture
  // Stream surface (brief-stream-surface.md) — the water's cursor
  // disturbance reads the same decaying directional field grass does, so
  // it mirrors onto groundMaterial at every point below that reassigns it.
  groundMaterial.uniforms.uTrail.value = trailRead.texture

  let trailOffFieldFrames = 0
  let trailHasResidual = false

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
    groundMaterial.uniforms.uTrail.value = trailRead.texture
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
    grassMaterial.uniforms.uTrailActive.value = trailHasResidual ? 1.0 : 0.0
    groundMaterial.uniforms.uTrailActive.value = trailHasResidual ? 1.0 : 0.0
  }

  // Instant plot swap — wipe ping-pong residual so the old stroke does not
  // bleed onto the new field for a frame.
  function clearResidual() {
    trailMaterial.uniforms.uMouse.value.set(-10, -10)
    trailMaterial.uniforms.uCursorSpeed.value = 0
    trailMaterial.uniforms.uPrevTrail.value = trailRead.texture
    // Fade fully cleared: render a few zero-strength passes, then mark idle.
    const savedFade = trailMaterial.uniforms.uFade.value
    const savedStrength = trailMaterial.uniforms.uBrushStrength.value
    trailMaterial.uniforms.uFade.value = 0
    trailMaterial.uniforms.uBrushStrength.value = 0
    for (let i = 0; i < 2; i++) {
      trailMaterial.uniforms.uPrevTrail.value = trailRead.texture
      renderer.setRenderTarget(trailWrite)
      renderer.render(trailScene, trailCamera)
      renderer.setRenderTarget(null)
      const tmp = trailRead
      trailRead = trailWrite
      trailWrite = tmp
    }
    trailMaterial.uniforms.uFade.value = savedFade
    trailMaterial.uniforms.uBrushStrength.value = savedStrength
    grassMaterial.uniforms.uTrail.value = trailRead.texture
    groundMaterial.uniforms.uTrail.value = trailRead.texture
    trailHasResidual = false
    trailOffFieldFrames = TRAIL_FADE_FRAMES
    grassMaterial.uniforms.uTrailActive.value = 0.0
    groundMaterial.uniforms.uTrailActive.value = 0.0
  }

  function dispose() {
    for (const rt of trailPair) rt.dispose()
    trailMaterial.dispose()
    trailQuad.geometry.dispose()
  }

  return {
    trailMaterial,
    updateTrail,
    updateIdleSkipTracking,
    clearResidual,
    get trailHasResidual() { return trailHasResidual },
    dispose,
  }
}
