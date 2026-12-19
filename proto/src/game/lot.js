/**
 * Backyard mown lawn (§61). Cross-hatch shading only — no paved zones.
 * uLotActive gates the look to plot 0; views 1–7 hold it at 0.
 */

export const BACKYARD_VIEW = 0

export const LOT_DEFAULTS = Object.freeze({
  mowHeight: 0.34,    // blade height of the cut sward, world units (~5 cm)
  mowStripe: 0.15,    // ± tone either side of a band pair
  mowStripeW: 4.5,    // band width in world units — slightly larger hatch
  mowLay: 0.32,       // how far a pass lays the tip over, as a fraction of height
  mowTurf: 1.25,      // soil lift under the sward — keep darker than the blades
  mowTrailScale: 0.5, // cursor-trail bend multiplier (short sward)
})

/** Dev-tunable copy; Scene panel + uniform sync read this. */
export const lotState = { ...LOT_DEFAULTS }

export function resetLotDefaults() {
  Object.assign(lotState, LOT_DEFAULTS)
}
resetLotDefaults()

export function setLotBounds(partial) {
  for (const k of Object.keys(LOT_DEFAULTS)) {
    if (partial[k] != null) lotState[k] = partial[k]
  }
}

/**
 * Shared GLSL — inject into grass / clover / ground shaders.
 * When uLotActive < 0.5 (views 1–7), mowTone returns 1.0.
 */
export const LOT_GLSL = /* glsl */`
uniform float uLotActive;
uniform float uMowHeight;
uniform float uMowStripe;
uniform float uMowStripeW;
uniform float uMowLay;
uniform float uMowTurf;
uniform float uMowTrailScale;

// ── Mown cross-hatch ──────────────────────────────────────────────────────
// Shading and posture only — never gates planting or economy.

float mowBand(float u) {
  float f = abs(fract(u * 0.5) * 2.0 - 1.0);
  return smoothstep(0.44, 0.56, f) * 2.0 - 1.0;
}

vec2 mowLayDir(vec2 p) {
  float w = max(uMowStripeW, 0.5);
  return vec2(mowBand(p.y / w), mowBand(p.x / w));
}

float mowTone(vec2 p) {
  if (uLotActive < 0.5) return 1.0;
  vec2 lay = mowLayDir(p);
  return 1.0 + uMowStripe * (lay.x * 0.7 - lay.y * 0.3);
}
`

/** Uniform bag for Three materials (values from lotState). */
export function lotUniforms(active) {
  const s = lotState
  return {
    uLotActive:  { value: active ? 1.0 : 0.0 },
    uMowHeight:  { value: s.mowHeight },
    uMowStripe:  { value: s.mowStripe },
    uMowStripeW: { value: s.mowStripeW },
    uMowLay:     { value: s.mowLay },
    uMowTurf:    { value: s.mowTurf },
    uMowTrailScale: { value: active ? s.mowTrailScale : 1.0 },
  }
}

export function syncLotUniforms(uniforms, active) {
  const s = lotState
  uniforms.uLotActive.value = active ? 1.0 : 0.0
  uniforms.uMowHeight.value = s.mowHeight
  uniforms.uMowStripe.value = s.mowStripe
  uniforms.uMowStripeW.value = s.mowStripeW
  uniforms.uMowLay.value = s.mowLay
  uniforms.uMowTurf.value = s.mowTurf
  uniforms.uMowTrailScale.value = active ? s.mowTrailScale : 1.0
}
