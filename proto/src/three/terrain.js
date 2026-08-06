// Terrain + pooled water (brief-water-swap.md).
//
// Gates:
//   uTerrainAmp  — bump / island height. Normandy ~1.5, Everglades ~0.8, others 0.
//   uWaterLevel  — standing water plane. Everglades on (~0.03), independent of amp.
//   uPoolDepth   — Everglades only: deepens hollows without raising peaks.
//                  h = s*amp - poolDepth*max(-s,0). Normandy / dry plots: 0.
//
// Normandy: rolling swells + fall, NO channel.
// Everglades: irregular medium-wavelength hollows; water pools where
//   depth = max(0, uWaterLevel - terrainH). Blade cull gives grass islands.
//
// terrainHeightJS MUST stay numerically identical to TERRAIN_GLSL's bed
// (or rendered surface when waterLevel > 0 for the raycast). Touch both.
export const TERRAIN_GLSL = /* glsl */`
uniform float uTerrainAmp;
uniform float uWaterLevel;
uniform float uPoolDepth;

// Normandy — rolling swells + overall fall. No channel groove.
float terrainNormandy(vec2 p) {
  float h = sin(p.x * 0.19  + 0.7) * cos(p.y * 0.16  - 0.3) * 0.55
          + sin(p.x * 0.071 - 1.1) * cos(p.y * 0.058 + 2.2) * 0.45;
  h += -p.y * 0.012;
  return h;
}

// Everglades — irregular medium-wavelength hollows, no directional fall.
// Braided pools emerge from this + a water level; nothing authored as a path.
float terrainEverglades(vec2 p) {
  float h = sin(p.x * 0.31 + 0.4) * cos(p.y * 0.27 - 1.1) * 0.45
          + sin(p.x * 0.17 - 2.0) * cos(p.y * 0.19 + 0.6) * 0.40
          + sin(p.x * 0.52 + p.y * 0.41 + 1.3) * 0.25
          + sin(p.x * 0.09 + 3.1) * cos(p.y * 0.11 - 0.7) * 0.30;
  return h;
}

// The BED. grass.vert / clover.vert place blades on this.
// Shape picks Everglades hollows when water is on, Normandy rolls otherwise.
// Amp scales bumps; uPoolDepth only pulls hollows down (Everglades).
float terrainH(vec2 p) {
  if (uTerrainAmp <= 0.0) return 0.0;
  float s = uWaterLevel > 0.0 ? terrainEverglades(p) : terrainNormandy(p);
  float h = s * uTerrainAmp;
  if (uWaterLevel > 0.0 && uPoolDepth > 0.0) {
    h -= uPoolDepth * max(-s, 0.0);
  }
  return h;
}

// Standing-water depth. Cap at 0.8 — a foot deep; bed should show nearly
// everywhere. Gated on uWaterLevel so Normandy (and every other plot) is 0.
float waterDepth(vec2 p) {
  if (uWaterLevel <= 0.0) return 0.0;
  return min(0.8, max(0.0, uWaterLevel - terrainH(p)));
}

// Ground MESH display height: flat water surface where submerged, bed elsewhere.
float terrainRenderedH(vec2 p) {
  float bed = terrainH(p);
  if (uWaterLevel <= 0.0) return bed;
  return max(bed, uWaterLevel);
}

// Analytic bed height gradient (∂h/∂x, ∂h/∂z) — same derivatives as
// terrainNormal, returned unnormalized. Used by shoreline reflection
// (brief-water-swap.md): shoreDist ≈ depth / |∇h|.
vec2 terrainGradH(vec2 p) {
  if (uTerrainAmp <= 0.0) return vec2(0.0);
  float dhdx;
  float dhdz;
  float scale = uTerrainAmp;
  if (uWaterLevel > 0.0) {
    dhdx = 0.31 * cos(p.x * 0.31 + 0.4) * cos(p.y * 0.27 - 1.1) * 0.45
         + 0.17 * cos(p.x * 0.17 - 2.0) * cos(p.y * 0.19 + 0.6) * 0.40
         + 0.52 * cos(p.x * 0.52 + p.y * 0.41 + 1.3) * 0.25
         + 0.09 * cos(p.x * 0.09 + 3.1) * cos(p.y * 0.11 - 0.7) * 0.30;
    dhdz = -0.27 * sin(p.x * 0.31 + 0.4) * sin(p.y * 0.27 - 1.1) * 0.45
         + -0.19 * sin(p.x * 0.17 - 2.0) * sin(p.y * 0.19 + 0.6) * 0.40
         + 0.41 * cos(p.x * 0.52 + p.y * 0.41 + 1.3) * 0.25
         + -0.11 * sin(p.x * 0.09 + 3.1) * sin(p.y * 0.11 - 0.7) * 0.30;
    // Hollows: h = s*(amp+poolDepth). Peaks: h = s*amp.
    float s = terrainEverglades(p);
    if (s < 0.0) scale = uTerrainAmp + uPoolDepth;
  } else {
    dhdx = 0.19  * cos(p.x * 0.19  + 0.7) * cos(p.y * 0.16  - 0.3) * 0.55
         + 0.071 * cos(p.x * 0.071 - 1.1) * cos(p.y * 0.058 + 2.2) * 0.45;
    dhdz = -0.16  * sin(p.x * 0.19  + 0.7) * sin(p.y * 0.16  - 0.3) * 0.55
         + -0.058 * sin(p.x * 0.071 - 1.1) * sin(p.y * 0.058 + 2.2) * 0.45;
    dhdz += -0.012;
  }
  return vec2(dhdx, dhdz) * scale;
}

// Analytic normal of the BED (active shape). Water gets its own rippled
// normal in the fragment shader.
vec3 terrainNormal(vec2 p) {
  if (uTerrainAmp <= 0.0) return vec3(0.0, 1.0, 0.0);
  vec2 g = terrainGradH(p);
  return normalize(vec3(-g.x, 1.0, -g.y));
}
`

// Everglades defaults — amp = bump height only; water + pool depth are separate
// so deepening pools does not raise islands.
export const EVERGLADES_TERRAIN_AMP = 0.8
export const EVERGLADES_WATER_LEVEL = 0.03
export const EVERGLADES_POOL_DEPTH = 2.0

// Dev-tunable. Normandy: amplitude only. Everglades: amp / water / poolDepth.
export const terrainState = {
  amplitude: 1.5,
  evergladesAmplitude: EVERGLADES_TERRAIN_AMP,
  evergladesWaterLevel: EVERGLADES_WATER_LEVEL,
  evergladesPoolDepth: EVERGLADES_POOL_DEPTH,
}

export function terrainAmpForView(view) {
  if (view === 1) return terrainState.amplitude
  if (view === 2) return terrainState.evergladesAmplitude
  return 0
}

export function waterLevelForView(view) {
  if (view !== 2) return 0
  return terrainState.evergladesWaterLevel
}

export function poolDepthForView(view) {
  if (view !== 2) return 0
  return terrainState.evergladesPoolDepth
}

/** Amp the slider should show/edit for this view (null if plot has no terrain). */
export function editableAmpForView(view) {
  if (view === 1) return terrainState.amplitude
  if (view === 2) return terrainState.evergladesAmplitude
  return null
}

export function setAmpForView(view, value) {
  if (view === 1) terrainState.amplitude = value
  else if (view === 2) terrainState.evergladesAmplitude = value
}

export function setWaterLevelForView(view, value) {
  if (view === 2) terrainState.evergladesWaterLevel = value
}

export function setPoolDepthForView(view, value) {
  if (view === 2) terrainState.evergladesPoolDepth = value
}

// Numeric mirror of terrainH / terrainRenderedH. When waterLevel > 0 the
// raycast wants the visible surface (flat water over pools).
export function terrainHeightJS(x, z, amp, waterLevel = 0, poolDepth = 0) {
  if (amp <= 0.0) return 0.0
  let s
  if (waterLevel > 0.0) {
    s = Math.sin(x * 0.31 + 0.4) * Math.cos(z * 0.27 - 1.1) * 0.45
      + Math.sin(x * 0.17 - 2.0) * Math.cos(z * 0.19 + 0.6) * 0.40
      + Math.sin(x * 0.52 + z * 0.41 + 1.3) * 0.25
      + Math.sin(x * 0.09 + 3.1) * Math.cos(z * 0.11 - 0.7) * 0.30
  } else {
    s = Math.sin(x * 0.19 + 0.7) * Math.cos(z * 0.16 - 0.3) * 0.55
      + Math.sin(x * 0.071 - 1.1) * Math.cos(z * 0.058 + 2.2) * 0.45
    s += -z * 0.012
  }
  let bed = s * amp
  if (waterLevel > 0.0 && poolDepth > 0.0 && s < 0.0) {
    bed -= poolDepth * (-s)
  }
  if (waterLevel > 0.0) return Math.max(bed, waterLevel)
  return bed
}

/** Standing-water depth at (x,z). 0 on dry land / when water is off. */
export function waterDepthJS(x, z, amp, waterLevel = 0, poolDepth = 0) {
  if (waterLevel <= 0.0 || amp <= 0.0) return 0.0
  const s = Math.sin(x * 0.31 + 0.4) * Math.cos(z * 0.27 - 1.1) * 0.45
    + Math.sin(x * 0.17 - 2.0) * Math.cos(z * 0.19 + 0.6) * 0.40
    + Math.sin(x * 0.52 + z * 0.41 + 1.3) * 0.25
    + Math.sin(x * 0.09 + 3.1) * Math.cos(z * 0.11 - 0.7) * 0.30
  let bed = s * amp
  if (poolDepth > 0.0 && s < 0.0) bed -= poolDepth * (-s)
  return Math.min(0.8, Math.max(0.0, waterLevel - bed))
}
