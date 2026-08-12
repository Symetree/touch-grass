import * as THREE from 'three'

// Terrain + pooled water (brief-water-swap.md) + Tiangong cylinder (style 4).
//
// Gates:
//   uTerrainAmp   — bump height. Every plot has a default; Everglades also uses
//                   water + pool. Tiangong amp is 0 — cylinder is not noise.
//   uTerrainStyle — 0 Normandy, 1 Everglades, 2 Sinai, 3 Svalbard, 4 Tiangong
//                   cylinder. Water on forces style 1.
//   uCylRadius    — Tiangong only (>0). Cylinder path runs BEFORE amp early-outs.
//   uCylAxisY     — cylinder axis height (circle center). Floor:
//                   y = axisY − sqrt(R² − x²). Default places the center on the
//                   top edge of the Tiangong frame (camera untouched).
//   uCylOpenZ     — far cut of the tube (world Z). Grass/ground past the
//                   opening (z < openZ) are culled. Full circumference is kept.
//   uCylSpin      — radians; rotates beds around the tube axis (Tiangong).
//   uWaterLevel   — standing water plane. Everglades on (~0.03), independent of amp.
//   uPoolDepth    — Everglades only: deepens hollows without raising peaks.
//   uBedMap*      — Everglades baked shape (1 texel vs noise); amp/pool stay live.
//
// terrainHeightJS MUST stay numerically identical to TERRAIN_GLSL's bed
// (or rendered surface when waterLevel > 0 for the raycast). Touch both.
export const TERRAIN_GLSL = /* glsl */`
uniform float uTerrainAmp;
uniform float uTerrainStyle;
uniform float uWaterLevel;
uniform float uPoolDepth;
uniform float uCylRadius;
uniform float uCylAxisY;
uniform float uCylOpenZ;
uniform float uCylSpin;
// Everglades shape bake — 1 texel fetch vs 2 noise taps per sample.
uniform sampler2D uBedMap;
uniform float uBedMapActive;
uniform vec4 uBedMapRect; // minX, minZ, invW, invD

// 1 on the tube segment (camera side of the opening). Full circle — no |x| cull.
float cylTubeKeep(vec2 p) {
  if (uCylRadius <= 0.0) return 1.0;
  if (p.y < uCylOpenZ) return 0.0;
  return 1.0;
}

// Rotate a cross-section point (x, y) around the cylinder axis at (0, axisY).
vec2 cylSpinXY(float x, float y) {
  float lx = x;
  float ly = y - uCylAxisY;
  float cs = cos(uCylSpin);
  float sn = sin(uCylSpin);
  return vec2(
    cs * lx - sn * ly,
    uCylAxisY + sn * lx + cs * ly
  );
}

// Rotate a cross-section vector (e.g. normal) by the same spin.
vec2 cylSpinVec(float vx, float vy) {
  float cs = cos(uCylSpin);
  float sn = sin(uCylSpin);
  return vec2(cs * vx - sn * vy, sn * vx + cs * vy);
}

// Normandy — rolling swells + overall fall. No channel groove.
float terrainNormandy(vec2 p) {
  float h = sin(p.x * 0.19  + 0.7) * cos(p.y * 0.16  - 0.3) * 0.55
          + sin(p.x * 0.071 - 1.1) * cos(p.y * 0.058 + 2.2) * 0.45;
  h += -p.y * 0.012;
  return h;
}

float tHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5);
}
float tValueNoise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  // Quintic fade — C2 so lighting doesn't pick up noise-cell rectangles.
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n00 = tHash(c);
  float n10 = tHash(c + vec2(1.0, 0.0));
  float n01 = tHash(c + vec2(0.0, 1.0));
  float n11 = tHash(c + vec2(1.0, 1.0));
  return mix(mix(n00, n10, f.x), mix(n01, n11, f.x), f.y);
}

// Cheap cubic valueNoise for Everglades (quintic is for Sinai lighting).
float tValueNoiseLite(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n00 = tHash(c);
  float n10 = tHash(c + vec2(1.0, 0.0));
  float n01 = tHash(c + vec2(0.0, 1.0));
  float n11 = tHash(c + vec2(1.0, 1.0));
  return mix(mix(n00, n10, f.x), mix(n01, n11, f.x), f.y);
}

// Everglades — river-of-grass marsh mosaic. Prefers baked uBedMap (1 fetch);
// procedural path is the bake source + fallback (2 lite-noise taps + sine warp).
float terrainEverglades(vec2 p) {
  if (uBedMapActive > 0.5) {
    vec2 uv = vec2(
      (p.x - uBedMapRect.x) * uBedMapRect.z,
      (p.y - uBedMapRect.y) * uBedMapRect.w
    );
    return texture2D(uBedMap, clamp(uv, 0.0, 1.0)).r;
  }
  float fx = p.x * 0.94 + p.y * 0.22;
  float fz = p.x * -0.22 + p.y * 0.94;

  float warp = sin(fx * 0.055 + 1.1) * cos(fz * 0.048 - 0.7) * 7.5
             + sin(fx * 0.12 - fz * 0.08 + 2.3) * 3.8;
  vec2 q = vec2(fx + warp, fz + warp * 0.62);

  float land = tValueNoiseLite(q * 0.068);
  float meander = tValueNoiseLite(vec2(fx * 0.026, fz * 0.068 + 2.1));
  float trough = smoothstep(0.48, 0.88, 1.0 - abs(meander - 0.50) * 2.0);

  float h = (land - 0.40) * 1.55;
  h -= trough * 0.52;
  h += sin(q.x * 1.65 + q.y * 1.25) * cos(q.x * 0.95 - q.y * 1.15) * 0.08;
  h += sin(q.x * 0.31 - q.y * 0.27 + 1.4) * 0.10;
  return h;
}

// Polynomial smooth-max — avoids hard crest seams when nesting dunes.
float tSmoothMax(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(a, b, h) + k * h * (1.0 - h);
}

// Sinai dune cross-section — real transverse-dune morphology:
//   stoss (windward) ~70–78% of the wavelength, gentle (~5–15°)
//   brink = sharp crest (derivative break)
//   slip face (lee) ~22–30% of wavelength, steep (~angle of repose feel)
// leeBias 0..1 pushes the brink further downwind (shorter, steeper lee).
float duneAsym(float phase, float leeBias) {
  float t = fract(phase);
  float peak = 0.70 + leeBias * 0.08; // 0.70–0.78
  float sStoss = clamp(t / peak, 0.0, 1.0);
  float sLee = clamp((t - peak) / max(1.0 - peak, 1e-4), 0.0, 1.0);
  // Smooth cosine-ish stoss (keeps long windward curve) + milder lee.
  float stoss = 0.5 - 0.5 * cos(3.14159265 * pow(sStoss, 1.05));
  float lee = pow(1.0 - sLee, 1.08);
  // Wide brink blend — curved ridges need several tris or they read as a fold.
  float brink = smoothstep(peak - 0.12, peak + 0.12, t);
  float h = mix(stoss, lee, brink);
  return h * 1.22 - 0.24;
}

// Sinai — transverse dune field. One strong wind train + crest-height
// modulation + lighter nested dunes. Avoid stacking rounded waves that
// cancel the stoss/slip asymmetry. Keep plantable (lee readable, not cliffs).
float terrainSinai(vec2 p) {
  float wx = p.x * 0.88 + p.y * 0.47;
  float wz = p.x * -0.47 + p.y * 0.88;

  // Crest path: sine bends (cheap) + few noise taps (was ~12 valueNoise).
  float bend = sin(wz * 0.026 + 0.35) * 6.4
             + cos(wz * 0.041 + 2.05) * 3.8
             + sin(wz * 0.063 - 1.15) * 2.2
             + cos(wz * 0.088 + 0.7) * 1.15;
  float drift = (tValueNoise(vec2(wz * 0.036, 3.1)) - 0.5) * 3.8;
  float w1 = tValueNoise(p * 0.035 + 1.7) - 0.5;
  float wwx = wx + bend + drift + w1 * 2.2;
  float wwz = wz + cos(wz * 0.024 + 0.8) * 1.35 + w1 * 1.4;

  float crestH = 0.52 + 0.48 * tValueNoise(vec2(wwz * 0.048, wwx * 0.012) + 4.0);
  float brinkShift = (crestH - 0.52) * 0.9;
  float d1 = duneAsym(wwx * 0.031 + 0.12 + brinkShift, 0.58) * crestH;

  // Secondary from same crest noise (no extra sample).
  float d2 = duneAsym(wwx * 0.048 - wwz * 0.008 + 0.85, 0.35) * crestH * 0.14;

  float bowl = (tValueNoise(p * 0.028 + 2.4) - 0.5) * 0.42;
  float env = 0.82 + 0.18 * tValueNoise(p * 0.028 + 3.0);
  float und = sin(wwx * 0.18 + w1 * 1.2) * 0.022;

  float ridges = tSmoothMax(d1, d2 + d1 * 0.08, 0.18);
  return (ridges + bowl * 0.35 + und) * env * 1.05;
}

// Svalbard — soft natural snow rolls. Light domain warp + three smooth
// octaves (no sharp threshold blobs). Mid octave breaks Day lee into
// smaller patches so shade doesn't pool into large blue smudges.
float terrainSvalbard(vec2 p) {
  float wx = tValueNoise(p * 0.055 + 1.3);
  float wz = tValueNoise(p * 0.055 + 6.7);
  vec2 q = p + vec2(wx - 0.5, wz - 0.5) * 7.5;

  float h = tValueNoise(q * 0.08) * 0.48
          + tValueNoise(q * 0.19 + 4.0) * 0.32
          + tValueNoise(q * 0.42 + 9.0) * 0.20;
  h -= 0.50;

  float env = 0.72 + 0.28 * tValueNoise(p * 0.026 + 3.0);
  return h * env;
}

// Tiangong — cylinder floor, axis along Z at y = uCylAxisY.
// y = axisY − sqrt(R² − x²). (Legacy trough-at-0 was axisY = R.)
float terrainCylinder(vec2 p) {
  float R = uCylRadius;
  float axisY = uCylAxisY;
  float ax = abs(p.x);
  if (ax >= R) return axisY;
  return axisY - sqrt(max(R * R - p.x * p.x, 0.0));
}

float terrainShape(vec2 p) {
  float style = uWaterLevel > 0.0 ? 1.0 : uTerrainStyle;
  if (style > 3.5) return 0.0; // cylinder is closed-form in terrainH, not noise
  if (style > 2.5) return terrainSvalbard(p);
  if (style > 1.5) return terrainSinai(p);
  if (style > 0.5) return terrainEverglades(p);
  return terrainNormandy(p);
}

// The BED. Cylinder path BEFORE amp early-out (Tiangong amp is 0).
float terrainH(vec2 p) {
  if (uCylRadius > 0.0) return terrainCylinder(p);
  if (uTerrainAmp <= 0.0) return 0.0;
  float s = terrainShape(p);
  float h = s * uTerrainAmp;
  if (uWaterLevel > 0.0 && uPoolDepth > 0.0) {
    h -= uPoolDepth * max(-s, 0.0);
  }
  return h;
}

float waterDepth(vec2 p) {
  if (uWaterLevel <= 0.0) return 0.0;
  return min(0.8, max(0.0, uWaterLevel - terrainH(p)));
}

float terrainRenderedH(vec2 p) {
  float bed = terrainH(p);
  if (uWaterLevel <= 0.0) return bed;
  return max(bed, uWaterLevel);
}

vec2 terrainGradH(vec2 p) {
  // Analytical cylinder gradient — dy/dx = x / sqrt(R² − x²), dy/dz = 0.
  if (uCylRadius > 0.0) {
    float R = uCylRadius;
    float inside = R * R - p.x * p.x;
    if (inside <= 1e-6) return vec2(sign(p.x) * 1e3, 0.0);
    return vec2(p.x / sqrt(inside), 0.0);
  }
  if (uTerrainAmp <= 0.0) return vec2(0.0);
  float dhdx;
  float dhdz;
  float scale = uTerrainAmp;
  float style = uWaterLevel > 0.0 ? 1.0 : uTerrainStyle;
  if (style > 2.5) {
    float e = 0.06;
    dhdx = (terrainSvalbard(p + vec2(e, 0.0)) - terrainSvalbard(p - vec2(e, 0.0))) / (2.0 * e);
    dhdz = (terrainSvalbard(p + vec2(0.0, e)) - terrainSvalbard(p - vec2(0.0, e))) / (2.0 * e);
  } else if (style > 1.5) {
    // Forward differences sharing the center sample (3 evals vs central 4).
    float e = 0.14;
    float s0 = terrainSinai(p);
    dhdx = (terrainSinai(p + vec2(e, 0.0)) - s0) / e;
    dhdz = (terrainSinai(p + vec2(0.0, e)) - s0) / e;
  } else if (style > 0.5) {
    // Everglades — shape only (flat N in bedNormal path; grad unused on GPU
    // ground). Keep a cheap finite-diff for any fallback terrainNormal call.
    float e = 0.20;
    float s0 = terrainEverglades(p);
    dhdx = (terrainEverglades(p + vec2(e, 0.0)) - s0) / e;
    dhdz = (terrainEverglades(p + vec2(0.0, e)) - s0) / e;
    if (s0 < 0.0) scale = uTerrainAmp + uPoolDepth;
  } else {
    dhdx = 0.19  * cos(p.x * 0.19  + 0.7) * cos(p.y * 0.16  - 0.3) * 0.55
         + 0.071 * cos(p.x * 0.071 - 1.1) * cos(p.y * 0.058 + 2.2) * 0.45;
    dhdz = -0.16  * sin(p.x * 0.19  + 0.7) * sin(p.y * 0.16  - 0.3) * 0.55
         + -0.058 * sin(p.x * 0.071 - 1.1) * sin(p.y * 0.058 + 2.2) * 0.45;
    dhdz += -0.012;
  }
  return vec2(dhdx, dhdz) * scale;
}

vec3 terrainNormal(vec2 p) {
  if (uCylRadius > 0.0) {
    // N = normalize(−dy/dx, 1, 0) — closed form; numerical would flatten the wall.
    vec2 g = terrainGradH(p);
    return normalize(vec3(-g.x, 1.0, 0.0));
  }
  if (uTerrainAmp <= 0.0) return vec3(0.0, 1.0, 0.0);
  vec2 g = terrainGradH(p);
  return normalize(vec3(-g.x, 1.0, -g.y));
}

// Sinai bed + normal sharing one center height (3 terrainSinai vs separate
// terrainH + 4-tap central normal). Vertex ground path uses this.
void terrainSinaiBedNormal(vec2 p, out float bed, out vec3 N) {
  float e = 0.14;
  float s0 = terrainSinai(p);
  float sx = terrainSinai(p + vec2(e, 0.0));
  float sz = terrainSinai(p + vec2(0.0, e));
  bed = s0 * uTerrainAmp;
  float dhdx = (sx - s0) / e * uTerrainAmp;
  float dhdz = (sz - s0) / e * uTerrainAmp;
  N = normalize(vec3(-dhdx, 1.0, -dhdz));
}

// Everglades bed — 1 shape tap. Flat normal (marsh amp is low; lighting
// uses soft wrap). Saves 2× terrainEverglades vs finite-diff N.
void terrainEvergladesBedNormal(vec2 p, out float bed, out vec3 N) {
  float s0 = terrainEverglades(p);
  bed = s0 * uTerrainAmp;
  if (uWaterLevel > 0.0 && uPoolDepth > 0.0 && s0 < 0.0) {
    bed -= uPoolDepth * (-s0);
  }
  N = vec3(0.0, 1.0, 0.0);
}
`

// Everglades defaults — amp = bump height only; water + pool depth are separate
// so deepening pools does not raise islands.
export const EVERGLADES_TERRAIN_AMP = 0.8
export const EVERGLADES_WATER_LEVEL = 0.03
export const EVERGLADES_POOL_DEPTH = 2.0

// Per-plot amp defaults (index = PLOTS order).
export const DEFAULT_PLOT_AMPS = [
  0.1,  // backyard — nearly flat suburban lawn
  1.5,  // normandy — rolling pasture
  EVERGLADES_TERRAIN_AMP, // everglades — low islands / hollows
  0.18, // nullarbor — flat limestone plain (refs)
  0.85, // svalbard — soft rolls with readable Day form shade
  2.6,  // sinai — dunes: readable stoss / slip-face silhouette
  0.4,  // chernobyl — flat overgrown plain
  0,    // tiangong — cylinder via uCylRadius, not noise amp
]

// Tiangong cylinder defaults (dev-tunable via Scene panel).
export const TIANGONG_CYL_RADIUS_DEFAULT = 15
export const TIANGONG_CYL_AXIS_Y_DEFAULT = 13
export const TIANGONG_CYL_OPEN_Z_DEFAULT = -48

/** 0 Normandy · 1 Everglades · 2 Sinai · 3 Svalbard · 4 Tiangong cylinder */
export function terrainStyleForView(view) {
  if (view === 2) return 1
  if (view === 4) return 3
  if (view === 5) return 2
  if (view === 7) return 4
  return 0
}

// Dev-tunable. plotAmps[i] for every view; Everglades also water / poolDepth.
// `amplitude` / `evergladesAmplitude` stay as aliases for older scripts.
export const terrainState = {
  plotAmps: DEFAULT_PLOT_AMPS.slice(),
  evergladesWaterLevel: EVERGLADES_WATER_LEVEL,
  evergladesPoolDepth: EVERGLADES_POOL_DEPTH,
  cylRadius: TIANGONG_CYL_RADIUS_DEFAULT,
  cylAxisY: TIANGONG_CYL_AXIS_Y_DEFAULT,
  cylOpenZ: TIANGONG_CYL_OPEN_Z_DEFAULT,
  get amplitude() { return this.plotAmps[1] },
  set amplitude(v) { this.plotAmps[1] = v },
  get evergladesAmplitude() { return this.plotAmps[2] },
  set evergladesAmplitude(v) { this.plotAmps[2] = v },
}

/** Cylinder radius for view 7; 0 elsewhere (off). */
export function cylRadiusForView(view) {
  return view === 7 ? terrainState.cylRadius : 0
}

export function setCylRadius(value) {
  terrainState.cylRadius = value
}

/** Axis height for view 7; 0 elsewhere (unused when radius is 0). */
export function cylAxisYForView(view) {
  return view === 7 ? terrainState.cylAxisY : 0
}

export function setCylAxisY(value) {
  terrainState.cylAxisY = value
}

/** Opening plane Z for view 7; unused when radius is 0. */
export function cylOpenZForView(view) {
  return view === 7 ? terrainState.cylOpenZ : -1e6
}

export function setCylOpenZ(value) {
  terrainState.cylOpenZ = value
}

export function terrainAmpForView(view) {
  if (view == null || view < 0 || view >= terrainState.plotAmps.length) return 0
  return terrainState.plotAmps[view]
}

export function waterLevelForView(view) {
  if (view !== 2) return 0
  return terrainState.evergladesWaterLevel
}

export function poolDepthForView(view) {
  if (view !== 2) return 0
  return terrainState.evergladesPoolDepth
}

/** Amp the slider should show/edit for this view (null if unknown plot). */
export function editableAmpForView(view) {
  if (view == null || view < 0 || view >= terrainState.plotAmps.length) return null
  return terrainState.plotAmps[view]
}

export function setAmpForView(view, value) {
  if (view == null || view < 0 || view >= terrainState.plotAmps.length) return
  terrainState.plotAmps[view] = value
}

export function setWaterLevelForView(view, value) {
  if (view === 2) terrainState.evergladesWaterLevel = value
}

export function setPoolDepthForView(view, value) {
  if (view === 2) terrainState.evergladesPoolDepth = value
}

function tHashJS(x, y) {
  return ((Math.sin(x * 127.1 + y * 311.7) * 43758.5) % 1 + 1) % 1
}

function tValueNoiseJS(x, y) {
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  let fx = x - cx
  let fy = y - cy
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const n00 = tHashJS(cx, cy)
  const n10 = tHashJS(cx + 1, cy)
  const n01 = tHashJS(cx, cy + 1)
  const n11 = tHashJS(cx + 1, cy + 1)
  return (n00 * (1 - fx) + n10 * fx) * (1 - fy) + (n01 * (1 - fx) + n11 * fx) * fy
}

function tValueNoiseLiteJS(x, y) {
  const cx = Math.floor(x)
  const cy = Math.floor(y)
  let fx = x - cx
  let fy = y - cy
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const n00 = tHashJS(cx, cy)
  const n10 = tHashJS(cx + 1, cy)
  const n01 = tHashJS(cx, cy + 1)
  const n11 = tHashJS(cx + 1, cy + 1)
  return (n00 * (1 - fx) + n10 * fx) * (1 - fy) + (n01 * (1 - fx) + n11 * fx) * fy
}

/** Numeric mirror of terrainEverglades — keep identical to TERRAIN_GLSL. */
export function terrainEvergladesShapeJS(x, z) {
  const fx = x * 0.94 + z * 0.22
  const fz = x * -0.22 + z * 0.94
  const warp = Math.sin(fx * 0.055 + 1.1) * Math.cos(fz * 0.048 - 0.7) * 7.5
    + Math.sin(fx * 0.12 - fz * 0.08 + 2.3) * 3.8
  const qx = fx + warp
  const qz = fz + warp * 0.62

  const land = tValueNoiseLiteJS(qx * 0.068, qz * 0.068)
  const meander = tValueNoiseLiteJS(fx * 0.026, fz * 0.068 + 2.1)
  let trough = 1.0 - Math.abs(meander - 0.50) * 2.0
  trough = Math.min(Math.max((trough - 0.48) / (0.88 - 0.48), 0), 1)
  trough = trough * trough * (3 - 2 * trough)

  let h = (land - 0.40) * 1.55
  h -= trough * 0.52
  h += Math.sin(qx * 1.65 + qz * 1.25) * Math.cos(qx * 0.95 - qz * 1.15) * 0.08
  h += Math.sin(qx * 0.31 - qz * 0.27 + 1.4) * 0.10
  return h
}

function tSmoothMaxJS(a, b, k) {
  const h = Math.min(Math.max(0.5 + 0.5 * (b - a) / k, 0), 1)
  return a * (1 - h) + b * h + k * h * (1 - h)
}

/** Numeric mirror of duneAsym — keep identical to TERRAIN_GLSL. */
function duneAsymJS(phase, leeBias) {
  const t = phase - Math.floor(phase)
  const peak = 0.70 + leeBias * 0.08
  const sStoss = Math.min(Math.max(t / peak, 0), 1)
  const sLee = Math.min(Math.max((t - peak) / Math.max(1 - peak, 1e-4), 0), 1)
  const stoss = 0.5 - 0.5 * Math.cos(Math.PI * Math.pow(sStoss, 1.05))
  const lee = Math.pow(1 - sLee, 1.08)
  const edge = 0.12
  let brink = (t - (peak - edge)) / (2 * edge)
  brink = Math.min(Math.max(brink, 0), 1)
  brink = brink * brink * (3 - 2 * brink)
  const h = stoss * (1 - brink) + lee * brink
  return h * 1.22 - 0.24
}

/** Numeric mirror of terrainSinai — keep identical to TERRAIN_GLSL. */
export function terrainSinaiShapeJS(x, z) {
  const wx = x * 0.88 + z * 0.47
  const wz = x * -0.47 + z * 0.88
  const bend = Math.sin(wz * 0.026 + 0.35) * 6.4
    + Math.cos(wz * 0.041 + 2.05) * 3.8
    + Math.sin(wz * 0.063 - 1.15) * 2.2
    + Math.cos(wz * 0.088 + 0.7) * 1.15
  const drift = (tValueNoiseJS(wz * 0.036, 3.1) - 0.5) * 3.8
  const w1 = tValueNoiseJS(x * 0.035 + 1.7, z * 0.035 + 1.7) - 0.5
  const wwx = wx + bend + drift + w1 * 2.2
  const wwz = wz + Math.cos(wz * 0.024 + 0.8) * 1.35 + w1 * 1.4
  const crestH = 0.52 + 0.48 * tValueNoiseJS(wwz * 0.048 + 4.0, wwx * 0.012 + 4.0)
  const brinkShift = (crestH - 0.52) * 0.9
  const d1 = duneAsymJS(wwx * 0.031 + 0.12 + brinkShift, 0.58) * crestH
  const d2 = duneAsymJS(wwx * 0.048 - wwz * 0.008 + 0.85, 0.35) * crestH * 0.14
  const bowl = (tValueNoiseJS(x * 0.028 + 2.4, z * 0.028 + 2.4) - 0.5) * 0.42
  const env = 0.82 + 0.18 * tValueNoiseJS(x * 0.028 + 3.0, z * 0.028 + 3.0)
  const und = Math.sin(wwx * 0.18 + w1 * 1.2) * 0.022
  const ridges = tSmoothMaxJS(d1, d2 + d1 * 0.08, 0.18)
  return (ridges + bowl * 0.35 + und) * env * 1.05
}

/** Numeric mirror of terrainSvalbard — keep identical to TERRAIN_GLSL. */
export function terrainSvalbardShapeJS(x, z) {
  const wx = tValueNoiseJS(x * 0.055 + 1.3, z * 0.055 + 1.3)
  const wz = tValueNoiseJS(x * 0.055 + 6.7, z * 0.055 + 6.7)
  const qx = x + (wx - 0.5) * 7.5
  const qz = z + (wz - 0.5) * 7.5

  let h = tValueNoiseJS(qx * 0.08, qz * 0.08) * 0.48
    + tValueNoiseJS(qx * 0.19 + 4.0, qz * 0.19 + 4.0) * 0.32
    + tValueNoiseJS(qx * 0.42 + 9.0, qz * 0.42 + 9.0) * 0.20
  h -= 0.50

  const env = 0.72 + 0.28 * tValueNoiseJS(x * 0.026 + 3.0, z * 0.026 + 3.0)
  return h * env
}

/** Numeric mirror of terrainCylinder — keep identical to TERRAIN_GLSL. */
export function terrainCylinderJS(x, cylRadius, cylAxisY = cylRadius) {
  const R = cylRadius
  const axisY = cylAxisY
  const ax = Math.abs(x)
  if (ax >= R) return axisY
  return axisY - Math.sqrt(Math.max(R * R - x * x, 0))
}

// Numeric mirror of terrainH / terrainRenderedH. When waterLevel > 0 the
// raycast wants the visible surface (max(bed, waterLevel)).
export function terrainHeightJS(x, z, amp, waterLevel = 0, poolDepth = 0, style = 0, cylRadius = 0, cylAxisY = 0) {
  if (cylRadius > 0) return terrainCylinderJS(x, cylRadius, cylAxisY)
  if (amp <= 0.0) return 0.0
  const useStyle = waterLevel > 0.0 ? 1 : style
  let s
  if (useStyle === 1) {
    s = terrainEvergladesShapeJS(x, z)
  } else if (useStyle === 2) {
    s = terrainSinaiShapeJS(x, z)
  } else if (useStyle === 3) {
    s = terrainSvalbardShapeJS(x, z)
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
  const s = terrainEvergladesShapeJS(x, z)
  let bed = s * amp
  if (poolDepth > 0.0 && s < 0.0) bed -= poolDepth * (-s)
  return Math.min(0.8, Math.max(0.0, waterLevel - bed))
}

/**
 * Bake Everglades shape into a float R texture (amp/pool stay uniforms).
 * Grass/ground sample this instead of re-running noise every vertex.
 */
export function createEvergladesBedMap(fieldBounds, res = 192) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const data = new Float32Array(res * res)
  const w = fieldMaxX - fieldMinX
  const d = fieldMaxZ - fieldMinZ
  for (let j = 0; j < res; j++) {
    const z = fieldMinZ + ((j + 0.5) / res) * d
    for (let i = 0; i < res; i++) {
      const x = fieldMinX + ((i + 0.5) / res) * w
      data[j * res + i] = terrainEvergladesShapeJS(x, z)
    }
  }
  const texture = new THREE.DataTexture(data, res, res, THREE.RedFormat, THREE.FloatType)
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.needsUpdate = true
  return {
    texture,
    rect: new THREE.Vector4(fieldMinX, fieldMinZ, 1 / w, 1 / d),
  }
}
