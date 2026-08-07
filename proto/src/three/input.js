import * as THREE from 'three'
import { terrainAmpForView, waterLevelForView, poolDepthForView, terrainHeightJS, waterDepthJS, terrainStyleForView } from './terrain.js'
import { BACKYARD_VIEW, worldInLawn } from '../game/lawn.js'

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

  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const raycaster = new THREE.Raycaster()
  const mouseNdc = new THREE.Vector2()
  const hitPoint = new THREE.Vector3()

  const state = {
    cursorTrailUV: { x: -10, y: -10 },
    prevMowUV: new THREE.Vector2(-10, -10),
    mouseScreenX: 0,
    mouseScreenY: 0,
    isMouseDown: false,
    isTouchMowing: false,
    cursorWorldX: 0,
    cursorWorldZ: -50,
    // Raw smoothed cursor speed (pre-clamp) — audio.js's cutDragGain block
    // reads this directly, mirroring index.html's shared top-level var.
    smoothSpeed: 0,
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
    else {
      const offLawn = view === BACKYARD_VIEW
        && !worldInLawn(state.cursorWorldX, state.cursorWorldZ)
      if (offLawn) G.setHoverUV(null, null)
      else G.setHoverUV(state.cursorTrailUV.x, state.cursorTrailUV.y)
    }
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
    state.cursorWorldZ = -50
    prevCursorWorldX = 0
    prevCursorWorldZ = -50
    getGame?.()?.setHoverUV(null, null)
  }

  function updateMouseFromEvent(clientX, clientY) {
    tryInitAudio()
    const rect = canvas.getBoundingClientRect()
    state.mouseScreenX = clientX
    state.mouseScreenY = clientY
    mouseNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    mouseNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(mouseNdc, camera)
    // Must reset every call — a refined constant left over from a Normandy
    // frame would otherwise corrupt the next frame's flat-plot guess.
    groundPlane.constant = 0
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
      const G = getGame?.()
      const terrainAmp = terrainAmpForView(G?.S?.run?.view)
      const terrainStyle = terrainStyleForView(G?.S?.run?.view)
      const waterLevel = waterLevelForView(G?.S?.run?.view)
      const poolDepth = poolDepthForView(G?.S?.run?.view)
      if (terrainAmp > 0) {
        // Ground shader/grass.vert use the same height — iterate to converge
        // on steep relief (Sinai amp 3 needs a few more passes).
        const iters = terrainAmp > 1.5 ? 5 : 3
        for (let i = 0; i < iters; i++) {
          groundPlane.constant = -terrainHeightJS(
            hitPoint.x, hitPoint.z, terrainAmp, waterLevel, poolDepth, terrainStyle,
          )
          raycaster.ray.intersectPlane(groundPlane, hitPoint)
        }
      }
      state.cursorWorldX = hitPoint.x
      state.cursorWorldZ = hitPoint.z
      state.cursorTrailUV.x = (hitPoint.x - fieldMinX) / (fieldMaxX - fieldMinX)
      state.cursorTrailUV.y = (hitPoint.z - fieldMinZ) / (fieldMaxZ - fieldMinZ)
      trailMaterial.uniforms.uMouse.value.set(state.cursorTrailUV.x, state.cursorTrailUV.y)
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
  }
}

