/**
 * Tiangong lab crop (view 7) — tray visual cull + lean scale.
 * Visual only: gaps never block cells. All 10,050 stay playable.
 */

export const TRAY_DEFAULTS = Object.freeze({
  // World-XZ cull — drapes on the cylinder via terrainH (no special UV warp).
  // pitchZ larger → fewer horizontal gap lines (gapZ thickness unchanged).
  pitchZ: 12.0,
  gapZ: 1.1,
  pitchX: 3.5,
  // Narrow ribs → wider grass beds (rib ≈ gapX + 2·pad along arc).
  gapX: 0.7,
  // Match other plots — no exaggerated lean / out-of-plane splay.
  leanScale: 1.0,
  // Surface-aligned on the cylinder so wall beds read as tube, not flat
  // vertical hedges (world-up remains available via the Scene Align toggle).
  alignToTerrain: 1,
  // rad/s around the tube axis — patches orbit the circle (~40s / rev at 0.15).
  spinSpeed: 0.02,
})

/** Inset grass from both bed edges so blades don't overhang ribs (world units). */
export const TRAY_GAP_PAD = 0.22

/** Dev-tunable copy. */
export const trayState = { ...TRAY_DEFAULTS }

export function resetTrayDefaults() {
  Object.assign(trayState, TRAY_DEFAULTS)
}
resetTrayDefaults()

export function setTrayBounds(partial) {
  for (const k of Object.keys(TRAY_DEFAULTS)) {
    if (partial[k] != null) trayState[k] = partial[k]
  }
}

/**
 * Shared GLSL — inject into grass.vert / deck. When uTrayActive < 0.5, trayKeep = 1.
 * Structural gap at the start of each pitch; uTrayGapPad insets grass equally
 * from both bed edges (avoids a one-sided void to the left of each patch).
 */
export const TRAY_GLSL = /* glsl */`
uniform float uTrayActive;
uniform float uTrayPitchX;
uniform float uTrayPitchZ;
uniform float uTrayGapX;
uniform float uTrayGapZ;
uniform float uTrayGapPad;
uniform float uLeanScale;

float trayKeep(vec2 p, float cylTheta) {
  if (uTrayActive < 0.5) return 1.0;
  // Full-tube: columns spaced by arc length using rest-frame angle.
  float alongX = p.x;
  if (uCylRadius > 0.0) {
    alongX = uCylRadius * cylTheta;
  }
  float px = max(uTrayPitchX, 0.5);
  float fx = fract(alongX / px);
  float gap = clamp(uTrayGapX / px, 0.0, 0.9);
  float pad = max(uTrayGapPad / px, 0.0);
  // Rib gap at period start.
  if (fx < gap) return 0.0;
  // Symmetric grass inset: left of bed (after gap) and right of bed (before next gap).
  if (pad > 1e-5) {
    if (fx < gap + pad) return 0.0;
    if (fx > 1.0 - pad) return 0.0;
  }
  if (uTrayGapZ > 0.001) {
    float pz = max(uTrayPitchZ, 0.5);
    float fz = fract(p.y / pz);
    float gapz = clamp(uTrayGapZ / pz, 0.0, 0.9);
    float padz = max(uTrayGapPad * 0.5 / pz, 0.0);
    if (fz < gapz) return 0.0;
    if (padz > 1e-5) {
      if (fz < gapz + padz) return 0.0;
      if (fz > 1.0 - padz) return 0.0;
    }
  }
  return 1.0;
}
`

export function trayUniforms(active) {
  const s = trayState
  return {
    uTrayActive: { value: active ? 1.0 : 0.0 },
    uTrayPitchX: { value: s.pitchX },
    uTrayPitchZ: { value: s.pitchZ },
    uTrayGapX:   { value: s.gapX },
    uTrayGapZ:   { value: s.gapZ },
    uTrayGapPad: { value: 0.0 },
    uLeanScale:  { value: active ? s.leanScale : 1.0 },
  }
}

export function syncTrayUniforms(uniforms, active, gapPad = 0) {
  const s = trayState
  uniforms.uTrayActive.value = active ? 1.0 : 0.0
  uniforms.uTrayPitchX.value = s.pitchX
  uniforms.uTrayPitchZ.value = s.pitchZ
  uniforms.uTrayGapX.value = s.gapX
  uniforms.uTrayGapZ.value = s.gapZ
  if (uniforms.uTrayGapPad) uniforms.uTrayGapPad.value = active ? gapPad : 0.0
  uniforms.uLeanScale.value = active ? s.leanScale : 1.0
  if (uniforms.uAlignToTerrain) {
    uniforms.uAlignToTerrain.value = active && s.alignToTerrain ? 1.0 : 0.0
  }
}
