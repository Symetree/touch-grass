/**
 * Tiangong lab crop (view 7) — tray visual cull + lean scale.
 * Visual only: gaps never block cells. All 10,050 stay playable.
 */

export const TRAY_DEFAULTS = Object.freeze({
  // World-XZ cull — drapes on the cylinder via terrainH (no special UV warp).
  // pitchZ larger → fewer horizontal gap lines (gapZ thickness unchanged).
  pitchZ: 12.0,
  gapZ: 0.7,
  // 14 lit ribs around the default tube (R=15): 2πR/14 ≈ 6.73.
  // Unlit skip-ribs removed so grass beds are ~2× wider; every rib is lit.
  pitchX: (Math.PI * 30) / 14,
  // Narrow ribs → wider grass beds (rib ≈ gapX + 2·pad along arc).
  gapX: 0.45,
  // Match other plots — no exaggerated lean / out-of-plane splay.
  leanScale: 1.0,
  // Surface-aligned on the cylinder so wall beds read as tube, not flat
  // vertical hedges (world-up remains available via the Scene Align toggle).
  alignToTerrain: 1,
  // rad/s around the tube axis — patches orbit the circle (~40s / rev at 0.15).
  spinSpeed: 0.02,
})

/** Inset grass from both bed edges so blades don't overhang ribs (world units). */
export const TRAY_GAP_PAD = 0.16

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

/**
 * Every A-rib carries a light strip (unlit skip-ribs removed for wider beds).
 */
export const STRIP_RIB_GLSL = /* glsl */`
float stripRibLit(float alongArc, float px) {
  return 1.0;
}
`

/**
 * Analytic line lights on tray ribs — grass fibres use Kajiya-Kay (sin),
 * not Lambert. Blades and strips share the cylinder wall, so L is tangential
 * and dot(N,L)≈0; sin(T,L)≈1 for a side-lit vertical fibre.
 * Host must declare uCylRadius / uCylAxisY / uCylSpin / uFieldMinX /
 * uFieldInvW + the tray block before injecting this.
 */
export const STRIP_LIGHT_DEFAULTS = Object.freeze({
  // 0.7 wu ≈ 10 cm (1 wu ≈ 0.147 m). Soft edge lift only — not a bed wash.
  reach: 0.7,
  intensity: 0.22,
  wrap: 0.18,
  colorR: 0.62,
  colorG: 0.84,
  colorB: 1.12,
})

export const stripState = { ...STRIP_LIGHT_DEFAULTS }

export function resetStripDefaults() {
  Object.assign(stripState, STRIP_LIGHT_DEFAULTS)
}
resetStripDefaults()

/** dayFacing (gated) above this → day-short; below → night-long. */
const STRIP_DAY_ENTER = 0.55
const STRIP_NIGHT_ENTER = 0.40
/** Seconds to grow/shrink between day-short and night-long. */
const STRIP_LENGTH_DUR = 5.0

export const stripAnimState = {
  lengthT: 0,
  lengthTarget: 0,
  transitioning: false,
}

/**
 * Chase strip length over a few seconds once lab day/night crosses thresholds.
 * Pass majority-gated dayFacing (same signal as Cupola / TOD) — ungated raw
 * sits in a hysteresis dead-band during day and never triggers shrink.
 */
export function updateStripAnim(dayFacing, delta) {
  const d = Math.max(0, Math.min(1, dayFacing))
  // High = day → short (0); low = night → long (1).
  if (d >= STRIP_DAY_ENTER) stripAnimState.lengthTarget = 0
  else if (d <= STRIP_NIGHT_ENTER) stripAnimState.lengthTarget = 1

  const step = Math.max(0, delta) / STRIP_LENGTH_DUR
  const t = stripAnimState.lengthT
  const tgt = stripAnimState.lengthTarget
  if (t < tgt) stripAnimState.lengthT = Math.min(tgt, t + step)
  else if (t > tgt) stripAnimState.lengthT = Math.max(tgt, t - step)

  stripAnimState.transitioning = Math.abs(stripAnimState.lengthT - tgt) > 0.012
  return stripAnimState
}

/**
 * Strip length + pulse. Length from uStripLengthT (JS time-chase).
 * Day (short, idle): smooth breathe only. Transition/night: steady (no blink).
 * Needs uTime, uStripLengthT, uStripTransition.
 */
export const STRIP_ANIM_GLSL = /* glsl */`
uniform float uStripLengthT;
uniform float uStripTransition;

float stripLengthT(float dayF) {
  return clamp(uStripLengthT, 0.0, 1.0);
}

float stripPulse(float dayF) {
  float d = clamp(dayF, 0.0, 1.0);
  float lenT = clamp(uStripLengthT, 0.0, 1.0);
  float trans = clamp(uStripTransition, 0.0, 1.0);

  // Day idle only — deep trough → bright peak so inhale/exhale is obvious.
  float dayIdle = (1.0 - trans) * (1.0 - smoothstep(0.08, 0.35, lenT));
  float breathe = 0.5 - 0.5 * cos(uTime * 0.97);
  float dayGlow = mix(0.18, 2.05, breathe);

  float base = mix(1.75, 0.55, d);
  base = mix(base, dayGlow, dayIdle * d);

  return base;
}
`

export const STRIP_LIGHT_GLSL = /* glsl */`
uniform float uStripLit;
uniform float uStripReach;
uniform float uStripWrap;
uniform float uStripIntensity;
uniform vec3 uStripColor;
uniform float uEarthDayFacing;

${STRIP_RIB_GLSL}
${STRIP_ANIM_GLSL}

// Closest point on the nearest LIT A-rib segment (every rib is lit).
vec3 nearestStripPoint(vec3 P, out float d) {
  const float TAU = 6.28318530718;
  float R = uCylRadius;
  float fieldCenterX = uFieldMinX + 0.5 / uFieldInvW;
  float ly = P.y - uCylAxisY;
  float worldTh = atan(P.x - fieldCenterX, -ly);
  float restTh = fract((worldTh - uCylSpin) / TAU + 1.0) * TAU;

  float px = max(uTrayPitchX, 0.5);
  float pz = max(uTrayPitchZ, 0.5);
  float gapN = clamp(uTrayGapX / px, 0.0, 0.9);
  float padZ = max(uTrayGapPad * 0.5 / pz, 0.0);
  float gapZN = clamp(uTrayGapZ / pz, 0.0, 0.9);
  float gz = clamp(gapZN + padZ, 0.0, 0.95);

  float alongArc = R * restTh;
  // Lit rib centres every pitch at n·px + gapN/2·px.
  float halfGap = gapN * 0.5;
  float litSpan = px;
  float n = floor((alongArc - halfGap * px) / litSpan + 0.5);
  float centreArc = n * litSpan + halfGap * px;

  // Length grows day→night via stripLengthT (dusk blink is intensity-only).
  float inset = mix(0.42, 0.26, stripLengthT(uEarthDayFacing));
  float zLo = gz + inset;
  float zHi = 1.0 - padZ - inset;
  float zBase = floor(P.z / pz) * pz;
  float segLo = zBase + zLo * pz;
  float segHi = zBase + zHi * pz;
  float z0 = clamp(P.z, segLo, segHi);
  float z1 = zBase - pz + zHi * pz;
  float z2 = zBase + pz + zLo * pz;
  float zStrip = z0;
  float best = abs(P.z - z0);
  float d1 = abs(P.z - z1);
  if (d1 < best) { best = d1; zStrip = z1; }
  float d2 = abs(P.z - z2);
  if (d2 < best) zStrip = z2;

  float centreRest = centreArc / max(R, 1e-3);
  float centreWorld = centreRest + uCylSpin;
  vec3 Ps = vec3(
    fieldCenterX + R * sin(centreWorld),
    uCylAxisY - R * cos(centreWorld),
    zStrip
  );
  d = length(Ps - P);
  return Ps;
}

// Fibre diffuse — use for grass blades only.
vec3 stripLightHair(vec3 P, vec3 T) {
  if (uStripLit < 0.5 || uCylRadius <= 0.0) return vec3(0.0);
  float d;
  vec3 Ps = nearestStripPoint(P, d);
  vec3 D = Ps - P;
  float reach = max(uStripReach, 1e-3);
  float atten = 1.0 / (1.0 + (d / reach) * (d / reach));
  float lt = dot(normalize(T), D / max(d, 1e-4));
  float sinTL = sqrt(max(0.0, 1.0 - lt * lt));
  float shaped = mix(uStripWrap, 1.0, sinTL);
  return uStripColor * (uStripIntensity * shaped * atten);
}
`

export function stripLightUniforms(active) {
  const s = stripState
  return {
    uStripLit: { value: active ? 1.0 : 0.0 },
    uStripReach: { value: s.reach },
    uStripWrap: { value: s.wrap },
    uStripIntensity: { value: s.intensity },
    uStripColor: { value: { x: s.colorR, y: s.colorG, z: s.colorB } },
    uStripLengthT: { value: stripAnimState.lengthT },
    uStripTransition: { value: 0.0 },
  }
}

export function syncStripLightUniforms(uniforms, active) {
  if (!uniforms.uStripLit) return
  const s = stripState
  uniforms.uStripLit.value = active ? 1.0 : 0.0
  uniforms.uStripReach.value = s.reach
  uniforms.uStripWrap.value = s.wrap
  uniforms.uStripIntensity.value = s.intensity
  const c = uniforms.uStripColor.value
  if (c.set) c.set(s.colorR, s.colorG, s.colorB)
  else {
    c.x = s.colorR
    c.y = s.colorG
    c.z = s.colorB
  }
  if (uniforms.uStripLengthT) uniforms.uStripLengthT.value = stripAnimState.lengthT
  if (uniforms.uStripTransition) {
    uniforms.uStripTransition.value = stripAnimState.transitioning ? 1.0 : 0.0
  }
}
