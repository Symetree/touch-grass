/**
 * Backyard lot (§60 / brief-suburban-lot.md).
 * Playable grass = groundKindAt === LAWN (front lawn, side yards, verge).
 * Zone logic lives in lot.js (shared JS + GLSL).
 */

export { BACKYARD_VIEW } from './lot.js'
export {
  groundKindAtJS,
  isPlayableGrassJS,
  lotState,
  setLotBounds,
  resetLotDefaults,
  KIND_LAWN,
  KIND_NAMES,
  LOT_DEFAULTS,
} from './lot.js'

import { BACKYARD_VIEW, isPlayableGrassJS, lotState } from './lot.js'

/** @deprecated rect API — kept for Scene panel migration; zones use lotState. */
export const DEFAULT_LAWN_RECT = Object.freeze({
  minX: -24,
  maxX: 17,
  minZ: -90,
  maxZ: -10,
})

/** @deprecated — use lotState / setLotBounds */
export const lawnState = {
  get minX() { return -60 },
  get maxX() { return lotState.roadMaxX },
  get minZ() { return -110 },
  get maxZ() { return -8 },
}

export function resetLawnRectDefaults() {
  // no-op: lot zones own the layout
}

/** @deprecated */
export function lawnRectForView(view, fieldBounds) {
  if (view !== BACKYARD_VIEW || !fieldBounds) {
    return {
      minX: fieldBounds.fieldMinX,
      maxX: fieldBounds.fieldMaxX,
      minZ: fieldBounds.fieldMinZ,
      maxZ: fieldBounds.fieldMaxZ,
    }
  }
  return {
    minX: -60,
    maxX: lotState.roadMaxX,
    minZ: fieldBounds.fieldMinZ,
    maxZ: fieldBounds.fieldMaxZ,
  }
}

/** Playable grass test — replaces worldInLawn rect. */
export function worldInLawn(wx, wz, _rect) {
  return isPlayableGrassJS(wx, wz, lotState, true)
}

/** @deprecated */
export function setLawnRect(_partial) {
  // Zones are tuned via setLotBounds
}

/** Field frustum bounds — set by createScene / verify script before getField(0). */
let lawnFieldBounds = null

export function setLawnFieldBounds(bounds) {
  lawnFieldBounds = bounds
}

export function getLawnFieldBounds() {
  return lawnFieldBounds
}

/**
 * Dock every non-LAWN cell on the Backyard. LAWN cells cleared to undocked —
 * callers must re-stamp machine docks afterward.
 */
export function stampOffLawnDocks(f, bounds = lawnFieldBounds) {
  if (!f || f.idx !== BACKYARD_VIEW || !bounds) return 0
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = bounds
  const fieldW = fieldMaxX - fieldMinX
  const fieldD = fieldMaxZ - fieldMinZ
  let blocked = 0
  for (let i = 0; i < f.w * f.h; i++) {
    const cx = i % f.w
    const cy = (i / f.w) | 0
    const wx = fieldMinX + ((cx + 0.5) / f.w) * fieldW
    const wz = fieldMinZ + ((cy + 0.5) / f.h) * fieldD
    if (isPlayableGrassJS(wx, wz)) {
      f.dock[i] = 0
      continue
    }
    f.dock[i] = 1
    f.tier[i] = 0
    blocked++
  }
  return blocked
}

/** Count playable (non-dock) cells. */
export function playableCellCount(f) {
  if (!f) return 0
  let n = 0
  for (let i = 0; i < f.dock.length; i++) if (!f.dock[i]) n++
  return n
}
