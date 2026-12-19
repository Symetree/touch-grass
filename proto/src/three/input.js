import * as THREE from 'three'
import {
  terrainAmpForView, waterLevelForView, poolDepthForView,
  terrainHeightJS, waterDepthJS, terrainStyleForView, cylRadiusForView, cylAxisYForView, cylOpenZForView,
} from './terrain.js'
import { shortestDu } from './cylBrush.js'

/**
 * Pointer/touch → cursorTrailUV plumbing, mouse-down/two-finger mow
 * triggering, and the cursor-direction smoothing that feeds trail/grass
 * uniforms. `state` is the single shared mutable object other modules read
 * (field.js's applyPointerBrush, audio.js's updateAudioFromTrail, ui/devPanels).
 * `tryInitAudio` is injected so this module never imports audio.js.
 * `onBuyField` / `getGame` wire economy actions without importing core.js.
 */
export function createInputSystem({
  canvas, camera, fieldBounds, trailMaterial, grassMaterial, tryInitAudio,
  getGame, onBuyField,
}) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  const raycaster = new THREE.Raycaster()
  const mouseNdc = new THREE.Vector2()
  const hitPoint = new THREE.Vector3()
  const _origin = new THREE.Vector3()
  const _dir = new THREE.Vector3()

  /**
   * March the camera ray against terrainHeightJS until ray.y crosses the bed,
   * then bisect. Replaces the flat y=0 plane (and the old iterative-plane
   * refine) so raised ground — Normandy, Everglades, Tiangong cylinder —
   * lands the cursor where you point.
   */
  function intersectTerrain(ray, amp, waterLevel, poolDepth, style, cylRadius, cylAxisY, out) {
    _origin.copy(ray.origin)
    _dir.copy(ray.direction)
    // Looking upward never hits a bed below the camera.
    if (_dir.y >= -1e-5) return false

    const tMax = 220
    const steps = 56
    const dt = tMax / steps
    let prevT = 0
    let prevAbove = true
    let crossed = false
    let lo = 0
    let hi = 0

    for (let i = 1; i <= steps; i++) {
      const t = i * dt
      const x = _origin.x + _dir.x * t
      const y = _origin.y + _dir.y * t
      const z = _origin.z + _dir.z * t
      const h = terrainHeightJS(x, z, amp, waterLevel, poolDepth, style, cylRadius, cylAxisY)
      const above = y > h
      if (prevAbove && !above) {
        lo = prevT
        hi = t
        crossed = true
        break
      }
      prevT = t
      prevAbove = above
      if (y < -5) break
    }
    if (!crossed) return false

    for (let b = 0; b < 10; b++) {
      const mid = (lo + hi) * 0.5
      const x = _origin.x + _dir.x * mid
      const y = _origin.y + _dir.y * mid
      const z = _origin.z + _dir.z * mid
      const h = terrainHeightJS(x, z, amp, waterLevel, poolDepth, style, cylRadius, cylAxisY)
      if (y > h) lo = mid
      else hi = mid
    }
    const tHit = (lo + hi) * 0.5
    out.set(
      _origin.x + _dir.x * tHit,
      _origin.y + _dir.y * tHit,
      _origin.z + _dir.z * tHit,
    )
    return true
  }

  const state = {
    cursorTrailUV: { x: -10, y: -10 },
    prevMowUV: new THREE.Vector2(-10, -10),
    mouseScreenX: 0,
    mouseScreenY: 0,
    isMouseDown: false,
    isTouchMowing: false,
    // World-space ray hit (spun tube surface) — clips / FX spawn here.
    cursorWorldX: 0,
    cursorWorldY: 0,
    cursorWorldZ: -50,
    // Raw smoothed cursor speed (pre-clamp) — audio.js's cutDragGain block
    // reads this directly, mirroring index.html's shared top-level var.
    smoothSpeed: 0,
    _hitValid: false,
  }

  let touch0PrevX = 0
  let touch0PrevY = 0
  let touch1PrevX = 0
  let touch1PrevY = 0
  let touch0HasPrev = false
  let touch1HasPrev = false

  let prevCursorWorldX = 0
  let prevCursorWorldZ = -50
  let smoothDirX = 0
  let smoothDirZ = 0
  // Set by pointer/touch move; cleared after refreshCylTrailUV. Distinguishes
  // real cursor motion (stroke) from spin-only UV drift (point stamp).
  let pointerMoved = false

  function syncGamePointer(clientX, clientY) {
    const G = getGame?.()
    if (!G) return
    G.mouse.x = clientX
    G.mouse.y = clientY
    const onGrass =
      state.cursorTrailUV.x >= 0 && state.cursorTrailUV.x <= 1 &&
      state.cursorTrailUV.y >= 0 && state.cursorTrailUV.y <= 1
    if (!onGrass) {
      G.setHoverUV(null, null)
      return
    }
    // Standing water is not a cell — hide the plant inspector.
    const view = G.S?.run?.view
    const waterLevel = waterLevelForView(view)
    const onWater = waterLevel > 0 && waterDepthJS(
      state.cursorWorldX,
      state.cursorWorldZ,
      terrainAmpForView(view),
      waterLevel,
      poolDepthForView(view),
    ) > 0.008
    if (onWater) G.setHoverUV(null, null)
    else G.setHoverUV(state.cursorTrailUV.x, state.cursorTrailUV.y)
  }

  function updateCursorDirection() {
    const onGrass =
      state.cursorTrailUV.x >= 0 && state.cursorTrailUV.x <= 1 &&
      state.cursorTrailUV.y >= 0 && state.cursorTrailUV.y <= 1

    if (onGrass) {
      const dxRaw = state.cursorWorldX - prevCursorWorldX
      const dzRaw = state.cursorWorldZ - prevCursorWorldZ
      const rawSpeed = Math.sqrt(dxRaw * dxRaw + dzRaw * dzRaw)
      state.smoothSpeed = state.smoothSpeed * 0.65 + rawSpeed * 0.35
      if (rawSpeed > 0.08) {
        const newDirX = dxRaw / rawSpeed
        const newDirZ = dzRaw / rawSpeed
        const alignment = newDirX * smoothDirX + newDirZ * smoothDirZ
        const mixRate = alignment > 0 ? 0.12 : 0.03
        smoothDirX = smoothDirX * (1 - mixRate) + newDirX * mixRate
        smoothDirZ = smoothDirZ * (1 - mixRate) + newDirZ * mixRate
      }
      prevCursorWorldX = state.cursorWorldX
      prevCursorWorldZ = state.cursorWorldZ
    }

    const cursorSpeed = Math.min(1.0, state.smoothSpeed * 0.8)
    trailMaterial.uniforms.uCursorDir.value.set(smoothDirX, smoothDirZ)
    trailMaterial.uniforms.uCursorSpeed.value = cursorSpeed
    grassMaterial.uniforms.uCursorSpeed.value = cursorSpeed
  }

  function clearCursorTrail() {
    trailMaterial.uniforms.uMouse.value.set(-10, -10)
    state.cursorTrailUV.x = -10
    state.cursorTrailUV.y = -10
    state.cursorWorldX = 0
    state.cursorWorldY = 0
    state.cursorWorldZ = -50
    state._hitValid = false
    prevCursorWorldX = 0
    prevCursorWorldZ = -50
    getGame?.()?.setHoverUV(null, null)
  }

  /** Rest-frame θ from a world hit on the spun tube (matches grass aCylTheta). */
  function restThFromWorldHit(wx, wy, cylRadius, cylAxisY, spin) {
    const centerX = (fieldMinX + fieldMaxX) * 0.5
    const ly = wy - cylAxisY
    let worldTh = Math.atan2(wx - centerX, -ly)
    const TAU = Math.PI * 2
    let restTh = worldTh - spin
    restTh = ((restTh % TAU) + TAU) % TAU
    return restTh
  }

  function writeTrailUVFromWorld(wx, wy, wz, cylRadius, cylAxisY) {
    if (cylRadius > 0) {
      const spin = grassMaterial.uniforms.uCylSpin?.value ?? 0
      const restTh = restThFromWorldHit(wx, wy, cylRadius, cylAxisY, spin)
      // Arc-length U — same space grass.vert uses for field/mow/trail.
      state.cursorTrailUV.x = restTh / (Math.PI * 2)
      state.cursorTrailUV.y = (wz - fieldMinZ) / (fieldMaxZ - fieldMinZ)
    } else {
      state.cursorTrailUV.x = (wx - fieldMinX) / (fieldMaxX - fieldMinX)
      state.cursorTrailUV.y = (wz - fieldMinZ) / (fieldMaxZ - fieldMinZ)
    }
    trailMaterial.uniforms.uMouse.value.set(state.cursorTrailUV.x, state.cursorTrailUV.y)
  }

  /**
   * Re-derive trail/mow UV from the last world hit with the current tube spin.
   * Call each frame AFTER uCylSpin updates — otherwise scars/hover drift while
   * the pointer is still and the beds keep rotating.
   *
   * When the pointer has not moved, UV change is spin-only: sync prevMowUV
   * so we point-stamp the blade under the cursor instead of stroking a long
   * arc through every bed that spun past.
   */
  function refreshCylTrailUV() {
    const G = getGame?.()
    const view = G?.S?.run?.view
    const cylRadius = cylRadiusForView(view)
    if (cylRadius <= 0 || !state._hitValid) {
      pointerMoved = false
      return
    }
    writeTrailUVFromWorld(
      state.cursorWorldX, state.cursorWorldY, state.cursorWorldZ,
      cylRadius, cylAxisYForView(view),
    )
    // Spin-only: keep prev glued so we point-stamp. Also treat a huge U jump
    // (seam / hit regain) as discontinuous even if the pointer twitched.
    const cutting = state.isMouseDown || state.isTouchMowing
    const jumpU = Math.abs(shortestDu(state.prevMowUV.x, state.cursorTrailUV.x))
    if (cutting && (!pointerMoved || jumpU > 0.2)) {
      state.prevMowUV.set(state.cursorTrailUV.x, state.cursorTrailUV.y)
    }
    pointerMoved = false
    // Hover uses the same rest UV — keep inspector locked under the cursor.
    syncGamePointer(state.mouseScreenX, state.mouseScreenY)
  }

  function updateMouseFromEvent(clientX, clientY) {
    tryInitAudio()
    const rect = canvas.getBoundingClientRect()
    state.mouseScreenX = clientX
    state.mouseScreenY = clientY
    mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(mouseNdc, camera)
    const G = getGame?.()
    const view = G?.S?.run?.view
    const terrainAmp = terrainAmpForView(view)
    const terrainStyle = terrainStyleForView(view)
    const waterLevel = waterLevelForView(view)
    const poolDepth = poolDepthForView(view)
    const cylRadius = cylRadiusForView(view)
    const cylAxisY = cylAxisYForView(view)
    const cylOpenZ = cylOpenZForView(view)
    if (intersectTerrain(
      raycaster.ray, terrainAmp, waterLevel, poolDepth, terrainStyle, cylRadius, cylAxisY, hitPoint,
    ) && hitPoint.z >= cylOpenZ && (cylRadius <= 0 || Math.abs(hitPoint.x - (fieldMinX + fieldMaxX) * 0.5) < cylRadius * 0.998)) {
      // Keep WORLD hit for clips/FX; UV is rest-frame θ (grass fieldUV).
      state.cursorWorldX = hitPoint.x
      state.cursorWorldY = hitPoint.y
      state.cursorWorldZ = hitPoint.z
      state._hitValid = true
      pointerMoved = true
      writeTrailUVFromWorld(hitPoint.x, hitPoint.y, hitPoint.z, cylRadius, cylAxisY)
    } else {
      state._hitValid = false
    }
    syncGamePointer(clientX, clientY)
  }

  function seedPointerVelocity() {
    // index.html's seedPointerVelocity(clientX, clientY) only ever wrote
    // audio.js's lastMouseX/lastMouseY — kept as a no-op hook here so the
    // call sites below still mirror the original structure; audio.js seeds
    // its own velocity tracker from its first updateAudioFromTrail() call.
  }

  function twoFingerSameDirection(t0, t1) {
    if (!touch0HasPrev || !touch1HasPrev) return false
    const v0x = t0.clientX - touch0PrevX
    const v0y = t0.clientY - touch0PrevY
    const v1x = t1.clientX - touch1PrevX
    const v1y = t1.clientY - touch1PrevY
    const v0mag = Math.hypot(v0x, v0y)
    const v1mag = Math.hypot(v1x, v1y)
    if (v0mag < 0.5 || v1mag < 0.5) return false
    return v0x * v1x + v0y * v1y > 0
  }

  function storeTouchFingerPrev(t0, t1) {
    touch0PrevX = t0.clientX
    touch0PrevY = t0.clientY
    touch1PrevX = t1.clientX
    touch1PrevY = t1.clientY
    touch0HasPrev = true
    touch1HasPrev = true
  }

  function handleTouchStart(e) {
    e.preventDefault()
    tryInitAudio()
    if (e.touches.length === 1) {
      state.isTouchMowing = false
      touch0HasPrev = false
      touch1HasPrev = false
      const t = e.touches[0]
      seedPointerVelocity(t.clientX, t.clientY)
      updateMouseFromEvent(t.clientX, t.clientY)
      const G = getGame?.()
      if (G && !G.ownsField(G.S.run.view)) onBuyField?.()
    } else if (e.touches.length === 2) {
      state.isTouchMowing = false
      const t0 = e.touches[0]
      const t1 = e.touches[1]
      storeTouchFingerPrev(t0, t1)
      const midX = (t0.clientX + t1.clientX) * 0.5
      const midY = (t0.clientY + t1.clientY) * 0.5
      seedPointerVelocity(midX, midY)
      updateMouseFromEvent(midX, midY)
      state.prevMowUV.set(state.cursorTrailUV.x, state.cursorTrailUV.y)
      beginStroke()
    }
  }

  function handleTouchMove(e) {
    e.preventDefault()
    if (e.touches.length === 1) {
      state.isTouchMowing = false
      const t = e.touches[0]
      updateMouseFromEvent(t.clientX, t.clientY)
    } else if (e.touches.length === 2) {
      const t0 = e.touches[0]
      const t1 = e.touches[1]
      const sameDir = twoFingerSameDirection(t0, t1)
      const wasTouchMowing = state.isTouchMowing
      state.isTouchMowing = sameDir
      const midX = (t0.clientX + t1.clientX) * 0.5
      const midY = (t0.clientY + t1.clientY) * 0.5
      if (sameDir) {
        updateMouseFromEvent(midX, midY)
        if (!wasTouchMowing) state.prevMowUV.set(state.cursorTrailUV.x, state.cursorTrailUV.y)
      }
      storeTouchFingerPrev(t0, t1)
    }
  }

  function handleTouchEnd(e) {
    e.preventDefault()
    if (e.touches.length === 0) {
      state.isTouchMowing = false
      touch0HasPrev = false
      touch1HasPrev = false
      endStroke()
      clearCursorTrail()
    } else if (e.touches.length === 1) {
      state.isTouchMowing = false
      touch0HasPrev = false
      touch1HasPrev = false
      const t = e.touches[0]
      seedPointerVelocity(t.clientX, t.clientY)
      updateMouseFromEvent(t.clientX, t.clientY)
    } else if (e.touches.length === 2) {
      state.isTouchMowing = false
      const t0 = e.touches[0]
      const t1 = e.touches[1]
      storeTouchFingerPrev(t0, t1)
    }
  }

  function beginStroke() {
    const G = getGame?.()
    if (!G) return
    if (!G.ownsField(G.S.run.view)) {
      onBuyField?.()
      return
    }
    G.actions.clearSpent()
    G.setBrushing(true)
  }

  function endStroke() {
    state.isMouseDown = false
    getGame?.()?.setBrushing(false)
  }

  function onMouseMove(e) {
    updateMouseFromEvent(e.clientX, e.clientY)
  }
  function onMouseDown(e) {
    tryInitAudio()
    updateMouseFromEvent(e.clientX, e.clientY)
    const G = getGame?.()
    if (G && !G.ownsField(G.S.run.view)) {
      onBuyField?.()
      return
    }
    state.isMouseDown = true
    state.prevMowUV.set(state.cursorTrailUV.x, state.cursorTrailUV.y)
    beginStroke()
  }
  function onMouseUp() {
    endStroke()
  }
  function onClick() {
    tryInitAudio()
  }
  function onMouseLeave() {
    endStroke()
    clearCursorTrail()
  }

  const touchOpts = { passive: false }

  function attach() {
    canvas.addEventListener('mousemove', onMouseMove)
    canvas.addEventListener('mousedown', onMouseDown)
    canvas.addEventListener('mouseup', onMouseUp)
    canvas.addEventListener('click', onClick)
    canvas.addEventListener('mouseleave', onMouseLeave)
    canvas.addEventListener('touchstart', handleTouchStart, touchOpts)
    canvas.addEventListener('touchmove', handleTouchMove, touchOpts)
    canvas.addEventListener('touchend', handleTouchEnd, touchOpts)
    canvas.addEventListener('touchcancel', handleTouchEnd, touchOpts)
  }

  function dispose() {
    canvas.removeEventListener('mousemove', onMouseMove)
    canvas.removeEventListener('mousedown', onMouseDown)
    canvas.removeEventListener('mouseup', onMouseUp)
    canvas.removeEventListener('click', onClick)
    canvas.removeEventListener('mouseleave', onMouseLeave)
    canvas.removeEventListener('touchstart', handleTouchStart, touchOpts)
    canvas.removeEventListener('touchmove', handleTouchMove, touchOpts)
    canvas.removeEventListener('touchend', handleTouchEnd, touchOpts)
    canvas.removeEventListener('touchcancel', handleTouchEnd, touchOpts)
  }

  return {
    state,
    attach,
    dispose,
    updateCursorDirection,
    clearCursorTrail,
    refreshCylTrailUV,
  }
}

