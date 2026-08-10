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

// Everglades — irregular medium-wavelength hollows, no directional fall.
float terrainEverglades(vec2 p) {
  float h = sin(p.x * 0.31 + 0.4) * cos(p.y * 0.27 - 1.1) * 0.45
          + sin(p.x * 0.17 - 2.0) * cos(p.y * 0.19 + 0.6) * 0.40
          + sin(p.x * 0.52 + p.y * 0.41 + 1.3) * 0.25
          + sin(p.x * 0.09 + 3.1) * cos(p.y * 0.11 - 0.7) * 0.30;
  return h;
}

// Sinai — sand-dune field. Keep crest/trough gentle so lee faces stay
// plantable (high variance was making the backside uncuttable).
float terrainSinai(vec2 p) {
  float windX = p.x * 0.88 + p.y * 0.47;
  float windZ = p.x * -0.47 + p.y * 0.88;
  // Nearly symmetric primary dunes — no strong lee bias.
  float d1 = sin(windX * 0.26 + 0.4);
  float d2 = sin(windX * 0.40 - windZ * 0.06 + 1.7)
           * (0.85 + 0.15 * cos(windZ * 0.10 + 0.5));
  float bowl = sin(windZ * 0.14 + 0.9) * 0.30
             + sin(windZ * 0.08 - windX * 0.03 + 2.1) * 0.18;
  float rip = sin(windX * 0.85 + 0.2) * 0.025
            + sin(windZ * 0.6 - 0.6) * 0.015;
  // Lower shape weights → milder slopes at the same amp.
  return d1 * 0.42 + d2 * 0.22 + bowl * 0.22 + rip;
}

float tHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5);
}
float tValueNoise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n00 = tHash(c);
  float n10 = tHash(c + vec2(1.0, 0.0));
  float n01 = tHash(c + vec2(0.0, 1.0));
  float n11 = tHash(c + vec2(1.0, 1.0));
  return mix(mix(n00, n10, f.x), mix(n01, n11, f.x), f.y);
}

// Svalbard — irregular tussock mounds. Incommensurate sines + noise break the
// sin(x)*cos(y) grid; a slow envelope clusters larger and smaller slumps.
float terrainSvalbard(vec2 p) {
  float h = sin(p.x * 0.37 + 0.4) * cos(p.y * 0.31 - 1.1) * 0.38
          + sin(p.x * 0.59 - 1.7) * cos(p.y * 0.47 + 2.3) * 0.28
          + sin(p.x * 0.23 - 0.5) * cos(p.y * 0.67 + 0.8) * 0.22
          + sin(p.x * 0.81 + p.y * 0.53 + 1.9) * 0.18
          + sin(p.x * 1.07 - p.y * 0.41 + 0.6) * 0.12;
  float n = tValueNoise(p * 0.22) * 0.32
          + tValueNoise(p * 0.51 + 7.0) * 0.18
          + tValueNoise(p * 1.05 + 13.0) * 0.08;
  h += n - 0.29;
  h *= 0.72 + 0.28 * tValueNoise(p * 0.09 + 3.0);
  h += sin(p.x * 2.1 + p.y * 0.17) * 0.022
     + sin(p.x * 0.13 + p.y * 1.9) * 0.018;
  return h;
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
    float wx = 0.88, wz = 0.47;
    float windX = p.x * wx + p.y * wz;
    float windZ = p.x * -wz + p.y * wx;
    float d1_dwx = cos(windX * 0.26 + 0.4) * 0.26;
    float th2 = windX * 0.40 - windZ * 0.06 + 1.7;
    float s2 = sin(th2);
    float c2 = cos(th2);
    float lat = 0.85 + 0.15 * cos(windZ * 0.10 + 0.5);
    float dlat_dwz = -0.15 * sin(windZ * 0.10 + 0.5) * 0.10;
    float d2_dwx = c2 * 0.40 * lat;
    float d2_dwz = c2 * (-0.06) * lat + s2 * dlat_dwz;
    float bowl_dwx = cos(windZ * 0.08 - windX * 0.03 + 2.1) * (-0.03) * 0.18;
    float bowl_dwz = cos(windZ * 0.14 + 0.9) * 0.14 * 0.30
                   + cos(windZ * 0.08 - windX * 0.03 + 2.1) * 0.08 * 0.18;
    float rip_dwx = cos(windX * 0.85 + 0.2) * 0.85 * 0.025;
    float rip_dwz = cos(windZ * 0.6 - 0.6) * 0.6 * 0.015;
    float dH_dwx = d1_dwx * 0.42 + d2_dwx * 0.22 + bowl_dwx * 0.22 + rip_dwx;
    float dH_dwz = d2_dwz * 0.22 + bowl_dwz * 0.22 + rip_dwz;
    dhdx = dH_dwx * wx + dH_dwz * (-wz);
    dhdz = dH_dwx * wz + dH_dwz * wx;
  } else if (style > 0.5) {
    dhdx = 0.31 * cos(p.x * 0.31 + 0.4) * cos(p.y * 0.27 - 1.1) * 0.45
         + 0.17 * cos(p.x * 0.17 - 2.0) * cos(p.y * 0.19 + 0.6) * 0.40
         + 0.52 * cos(p.x * 0.52 + p.y * 0.41 + 1.3) * 0.25
         + 0.09 * cos(p.x * 0.09 + 3.1) * cos(p.y * 0.11 - 0.7) * 0.30;
    dhdz = -0.27 * sin(p.x * 0.31 + 0.4) * sin(p.y * 0.27 - 1.1) * 0.45
         + -0.19 * sin(p.x * 0.17 - 2.0) * sin(p.y * 0.19 + 0.6) * 0.40
         + 0.41 * cos(p.x * 0.52 + p.y * 0.41 + 1.3) * 0.25
         + -0.11 * sin(p.x * 0.09 + 3.1) * sin(p.y * 0.11 - 0.7) * 0.30;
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
  0.35, // nullarbor — nearly flat limestone plain
  0.62, // svalbard — knee-high tussocks
  2.0,  // sinai — dunes with readable lee shadow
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
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const n00 = tHashJS(cx, cy)
  const n10 = tHashJS(cx + 1, cy)
  const n01 = tHashJS(cx, cy + 1)
  const n11 = tHashJS(cx + 1, cy + 1)
  return (n00 * (1 - fx) + n10 * fx) * (1 - fy) + (n01 * (1 - fx) + n11 * fx) * fy
}

/** Numeric mirror of terrainSvalbard — keep identical to TERRAIN_GLSL. */
export function terrainSvalbardShapeJS(x, z) {
  let h = Math.sin(x * 0.37 + 0.4) * Math.cos(z * 0.31 - 1.1) * 0.38
    + Math.sin(x * 0.59 - 1.7) * Math.cos(z * 0.47 + 2.3) * 0.28
    + Math.sin(x * 0.23 - 0.5) * Math.cos(z * 0.67 + 0.8) * 0.22
    + Math.sin(x * 0.81 + z * 0.53 + 1.9) * 0.18
    + Math.sin(x * 1.07 - z * 0.41 + 0.6) * 0.12
  const n = tValueNoiseJS(x * 0.22, z * 0.22) * 0.32
    + tValueNoiseJS(x * 0.51 + 7.0, z * 0.51 + 7.0) * 0.18
    + tValueNoiseJS(x * 1.05 + 13.0, z * 1.05 + 13.0) * 0.08
  h += n - 0.29
  h *= 0.72 + 0.28 * tValueNoiseJS(x * 0.09 + 3.0, z * 0.09 + 3.0)
  h += Math.sin(x * 2.1 + z * 0.17) * 0.022
    + Math.sin(x * 0.13 + z * 1.9) * 0.018
  return h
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
    s = Math.sin(x * 0.31 + 0.4) * Math.cos(z * 0.27 - 1.1) * 0.45
      + Math.sin(x * 0.17 - 2.0) * Math.cos(z * 0.19 + 0.6) * 0.40
      + Math.sin(x * 0.52 + z * 0.41 + 1.3) * 0.25
      + Math.sin(x * 0.09 + 3.1) * Math.cos(z * 0.11 - 0.7) * 0.30
  } else if (useStyle === 2) {
    const windX = x * 0.88 + z * 0.47
    const windZ = x * -0.47 + z * 0.88
    const d1 = Math.sin(windX * 0.26 + 0.4)
    const d2 = Math.sin(windX * 0.40 - windZ * 0.06 + 1.7)
      * (0.85 + 0.15 * Math.cos(windZ * 0.10 + 0.5))
    const bowl = Math.sin(windZ * 0.14 + 0.9) * 0.30
      + Math.sin(windZ * 0.08 - windX * 0.03 + 2.1) * 0.18
    const rip = Math.sin(windX * 0.85 + 0.2) * 0.025
      + Math.sin(windZ * 0.6 - 0.6) * 0.015
    s = d1 * 0.42 + d2 * 0.22 + bowl * 0.22 + rip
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
  const s = Math.sin(x * 0.31 + 0.4) * Math.cos(z * 0.27 - 1.1) * 0.45
    + Math.sin(x * 0.17 - 2.0) * Math.cos(z * 0.19 + 0.6) * 0.40
    + Math.sin(x * 0.52 + z * 0.41 + 1.3) * 0.25
    + Math.sin(x * 0.09 + 3.1) * Math.cos(z * 0.11 - 0.7) * 0.30
  let bed = s * amp
  if (poolDepth > 0.0 && s < 0.0) bed -= poolDepth * (-s)
  return Math.min(0.8, Math.max(0.0, waterLevel - bed))
}
