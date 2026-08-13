import * as THREE from 'three'
import { brushStrokeSegments, shortestDu } from './cylBrush.js'
import { cylRadiusForView } from './terrain.js'

/**
 * The step 1 bridge: core.js owns grass maturity, this module reads it into
 * a single THREE.DataTexture the grass vertex shader samples.
 *
 *   R  maturityFrac(f, i, now) * 255 — blade height + the ripeness gradient.
 *      Folds in the species' own growT, plot growth modifiers, day/night
 *      growth phase, mastery's shape floor and the roots upgrade — nothing
 *      here recomputes any of that.
 *   G  species index (f.tier[i]) — Wild olive tint; Clover (3) swaps to the
 *      trefoil mesh via scale-to-zero mutual exclusion with grass.vert.
 *   B  f.dock[i] ? 255 : 0 — docked ground grows nothing (§47), independent
 *      of whatever R says (core.js does not know about dock in maturityFrac).
 *   A  reserved, always 255.
 *
 * NearestFilter on both axes — this is data, not an image; interpolating
 * between two cells' maturity would invent blade heights no cell has.
 *
 * Equal-size plots map into one frustum (`fieldBounds`). On view change the
 * buffer refills immediately (bypass 12 Hz); unowned views clear/dim so the
 * buy card is not drawn over the previous plot's grass.
 *
 * Measured (scripts/verify-field-bridge.mjs, headless): filling this buffer
 * via maturityFrac() for a ~10k cell field is ~2.8ms steady state — throttled
 * to 12Hz rather than every frame. Rendering stays at full rate.
 */

// Buffer rebuild rate — see the perf note above.
const FILL_HZ = 12
const FILL_INTERVAL = 1 / FILL_HZ

// createFieldTexture() builds a throwaway 1x1 placeholder so grassMaterial
// always has a real texture at construction time — mirrors how trail.js's
// ping-pong RT pre-exists before createGrassMaterials() runs. field.js
// replaces it with a correctly-sized texture on the first update() once the
// game engine (and its field dimensions) are known.
export function createFieldTexture() {
  const texture = new THREE.DataTexture(
    new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType
  )
  texture.minFilter = THREE.NearestFilter
  texture.magFilter = THREE.NearestFilter
  texture.needsUpdate = true
  return texture
}

// Cells newly cut within one applyPointerBrush() call fire clip particles +
// the cut-snip sound via onCut(worldX, worldZ, species) — same feel as index.html's
// applyMowAtPoint, capped at 3/frame so a fast drag across many cells can't
// spam the clip pool/audio the way the old cap guarded against. The cap is
// on FX only; every cell in the drag is still cut in core.js regardless.
const MAX_CUT_FX_PER_FRAME = 3

// Reused snapshot of cutAt before a brush stroke — avoids allocating a fresh
// ~10k Float64Array via .slice() on every cut frame.
let cutAtBefore = null

// areaCutStamp always resets cutAt for the cell under the cursor so a small
// brush never misses a cell centre (see core.js). That means a held-still
// click reruns the same cell's cutAt every frame, and a naive before/after
// diff would treat that as "freshly cut" and fire the snip sound every frame
// even with zero movement. index.html gated this with a 3s "recently cut"
// per-cell timer before allowing clip/audio FX again — same fix here.
const FX_COOLDOWN_MS = 3000

// Stands in for the old CPU mow-grid's 10s "recently cut" timer, which
// audio.js's updateAudioFromTrail used to pick an "over cut" (already-short
// grass) audio timbre. Real maturity at the cursor's cell is a more direct
// signal for the same idea now that it's actually available.
const OVER_CUT_MATURITY = 0.12

export function createFieldSystem({ grassMaterial, fieldBounds, texture }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const fieldW = fieldMaxX - fieldMinX
  const fieldD = fieldMaxZ - fieldMinZ

  let current = texture
  let buffer = current.image.data
  let bufW = current.image.width
  let bufH = current.image.height
  let accum = 0
  let filled = false
  let lastView = -1

  function rebuild(w, h) {
    current.dispose()
    buffer = new Uint8Array(w * h * 4)
    current = new THREE.DataTexture(buffer, w, h, THREE.RGBAFormat, THREE.UnsignedByteType)
    current.minFilter = THREE.NearestFilter
    current.magFilter = THREE.NearestFilter
    bufW = w; bufH = h
    grassMaterial.uniforms.uField.value = current
  }

  function fill(G, f) {
    const n = f.w * f.h, now = G.now
    for (let i = 0; i < n; i++) {
      const o = i * 4
      const m = G.maturityFrac(f, i, now)
      buffer[o]     = m <= 0 ? 0 : m >= 1 ? 255 : (m * 255) | 0
      buffer[o + 1] = f.tier[i] // species index — Wild tint / clover trefoil swap
      buffer[o + 2] = f.dock[i] ? 255 : 0
      buffer[o + 3] = 255
    }
    current.needsUpdate = true
  }

  // Empty / dock-like field so the buy-land card is not sitting on the
  // previous plot's grass (instant room-change, no fold).
  function clearDim(w, h) {
    if (w !== bufW || h !== bufH) rebuild(w, h)
    buffer.fill(0)
    for (let i = 3; i < buffer.length; i += 4) buffer[i] = 255
    current.needsUpdate = true
  }

  // Equal-size plots map into one frustum. On view change: immediate refill
  // (bypass 12 Hz throttle). Unowned views clear instead of showing stale grass.
  function update(G, safeDelta) {
    const view = G.S.run.view
    const viewChanged = view !== lastView
    lastView = view

    if (!G.ownsField(view)) {
      // Prefer the plot's own dims when known; else keep current buffer size.
      const f = G.getField(view)
      if (viewChanged || !filled) {
        clearDim(f.w, f.h)
        accum = 0
        filled = true
      }
      return { viewChanged }
    }

    const f = G.getField(view)
    const resized = f.w !== bufW || f.h !== bufH
    if (resized) rebuild(f.w, f.h)
    accum += safeDelta
    const due = !resized && filled && !viewChanged && accum < FILL_INTERVAL
    if (due) return { viewChanged }
    accum = 0
    filled = true
    fill(G, f)
    return { viewChanged }
  }

  function cellIndexAtUV(f, u, v) {
    const cx = Math.floor(u * f.w), cy = Math.floor(v * f.h)
    if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h) return -1
    return cy * f.w + cx
  }

  function cellCenterWorld(f, i) {
    const cx = i % f.w, cy = (i / f.w) | 0
    return {
      worldX: fieldMinX + ((cx + 0.5) / f.w) * fieldW,
      worldZ: fieldMinZ + ((cy + 0.5) / f.h) * fieldD,
    }
  }

  // Feeds the pointer drag straight into core.js's applyBrushUV() — the
  // same cell loop applyBrush() (2D canvas) uses, so both canvases agree on
  // which cells are hit. `input` is input.js's shared state (cursorTrailUV,
  // prevMowUV, isMouseDown, isTouchMowing); prevMowUV bookkeeping here
  // mirrors exactly what the old trail.js updateMow() did with it. Diffs
  // f.cutAt before/after to find which cells were freshly cut (aftercut-
  // mastery cells still change cutAt, just not to `now`) and fires onCut FX
  // for those. core.js stays headless: this never moves clip/audio logic
  // into it, only observes a public array.
  function applyPointerBrush(G, input, onCut, { onWater = false } = {}) {
    const { cursorTrailUV, prevMowUV, isMouseDown, isTouchMowing } = input
    const onGrass =
      !onWater &&
      cursorTrailUV.x >= 0 && cursorTrailUV.x <= 1 &&
      cursorTrailUV.y >= 0 && cursorTrailUV.y <= 1
    const cutting = isMouseDown || isTouchMowing
    if (!cutting) {
      if (onGrass) prevMowUV.set(cursorTrailUV.x, cursorTrailUV.y)
      return
    }
    // Standing water: no cut / sow — brush is a no-op over pools.
    if (onWater || !onGrass || !G.ownsField(G.S.run.view)) return

    const f = G.getField(G.S.run.view)
    const cuttingMode = G.mode === 'cut'
    if (cuttingMode) {
      if (!cutAtBefore || cutAtBefore.length !== f.cutAt.length) {
        cutAtBefore = new Float64Array(f.cutAt.length)
      }
      cutAtBefore.set(f.cutAt)
    }
    const wrapU = cylRadiusForView(G.S.run.view) > 0
    if (prevMowUV.x < -1 || prevMowUV.y < -1) {
      G.applyBrushUV(cursorTrailUV.x, cursorTrailUV.y, cursorTrailUV.x, cursorTrailUV.y)
    } else {
      for (const seg of brushStrokeSegments(
        prevMowUV.x, prevMowUV.y, cursorTrailUV.x, cursorTrailUV.y, { wrapU },
      )) {
        G.applyBrushUV(seg.u0, seg.v0, seg.u1, seg.v1)
      }
    }
    prevMowUV.set(cursorTrailUV.x, cursorTrailUV.y)
    if (!cuttingMode) {
      // Sow changes tier — refill this frame so the new species reads under
      // the cursor instead of lagging on the 12 Hz bridge.
      accum = FILL_INTERVAL
      return
    }
    // Immediate field refill so maturity drops this frame — otherwise the 12Hz
    // bridge can leave R=1 until the scar fades and height snaps to full.
    accum = FILL_INTERVAL
    if (!f._fxAt || f._fxAt.length !== f.cutAt.length) {
      f._fxAt = new Float64Array(f.cutAt.length).fill(-Infinity)
    }
    const fxAt = f._fxAt, now = G.now
    // Prefer cells nearest the cursor so FX aren't stolen by left-side
    // indices when a wide stroke (or spin remnant) cuts many cells.
    const cursorU = cursorTrailUV.x
    const cursorV = cursorTrailUV.y
    const candidates = []
    for (let i = 0; i < cutAtBefore.length; i++) {
      if (f.cutAt[i] === cutAtBefore[i]) continue
      if (now - fxAt[i] < FX_COOLDOWN_MS) continue
      const cx = ((i % f.w) + 0.5) / f.w
      const cy = (((i / f.w) | 0) + 0.5) / f.h
      const du = wrapU ? shortestDu(cursorU, cx) : cx - cursorU
      const dv = cy - cursorV
      candidates.push({ i, d2: du * du + dv * dv })
    }
    candidates.sort((a, b) => a.d2 - b.d2)
    let fired = 0
    for (let k = 0; k < candidates.length && fired < MAX_CUT_FX_PER_FRAME; k++) {
      const i = candidates[k].i
      fxAt[i] = now
      const { worldX, worldZ } = cellCenterWorld(f, i)
      // Species drives clip shape — clover sheds leaflets, sunwheat sheds
      // ochre stems and hex ears.
      onCut(worldX, worldZ, f.tier[i])
      fired++
    }
  }

  function mowCellCut(G, worldX, worldZ) {
    if (!G.ownsField(G.S.run.view)) return false
    const f = G.getField(G.S.run.view)
    const u = (worldX - fieldMinX) / fieldW, v = (worldZ - fieldMinZ) / fieldD
    const i = cellIndexAtUV(f, u, v)
    if (i < 0) return false
    return G.maturityFrac(f, i, G.now) < OVER_CUT_MATURITY
  }

  function dispose() {
    current.dispose()
  }

  return { applyPointerBrush, mowCellCut, update, dispose }
}
