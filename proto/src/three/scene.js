import * as THREE from 'three'
import { TERRAIN_GLSL } from './terrain.js'
import { LOT_GLSL, lotUniforms } from '../game/lot.js'

// Camera pose is locked — position (0, 18, 4), look-at (0, 1, -29), FOV 35.
// This is the single most protected constant set in the project. Do not adjust it,
// do not "improve" it, and do not let a resize handler drift it.
export const CAM_INTRO_END_Y = 18
export const CAM_INTRO_END_Z = 4
export const CAM_LOOK_Y = 1.0
export const CAM_LOOK_Z = -29
export const CAM_INTRO_END_FOV = 35
export const FIELD_REFERENCE_ASPECT = 16 / 9

// Tiangong (view 7) — FOV only. Pose matches the locked intro camera; field
// bounds / economy stay on CAM_INTRO_END_FOV via computeFieldBounds().
export const TIANGONG_VIEW = 7
export const TIANGONG_FOV_DEFAULT = 35
export const TIANGONG_CAM_DEFAULTS = Object.freeze({
  fov: TIANGONG_FOV_DEFAULT,
  camY: CAM_INTRO_END_Y,
  camZ: CAM_INTRO_END_Z,
  lookY: CAM_LOOK_Y,
  lookZ: CAM_LOOK_Z,
})
export const tiangongCamState = { ...TIANGONG_CAM_DEFAULTS }

/** Per-view camera FOV. Everything except Tiangong stays at 35. */
export function fovForView(view) {
  return view === TIANGONG_VIEW ? tiangongCamState.fov : CAM_INTRO_END_FOV
}

/** Per-view camera pose. Other plots keep the locked intro pose. */
export function camPoseForView(view) {
  if (view === TIANGONG_VIEW) {
    const s = tiangongCamState
    return {
      camY: s.camY,
      camZ: s.camZ,
      lookY: s.lookY,
      lookZ: s.lookZ,
    }
  }
  return {
    camY: CAM_INTRO_END_Y,
    camZ: CAM_INTRO_END_Z,
    lookY: CAM_LOOK_Y,
    lookZ: CAM_LOOK_Z,
  }
}

export function createRenderer(canvas) {
  // stencil:true so Tiangong's Earth aperture mask can clip three-globe
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    stencil: true,
  })
  return renderer
}

export function updateDPR(renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0))
}

export function updateRendererSize(renderer) {
  const TARGET_ASPECT = 16 / 9
  const winW = window.innerWidth
  const winH = window.innerHeight
  if (winW === 0 || winH === 0) return
  const isWider = (winW / winH) > TARGET_ASPECT
  const renderW = isWider ? winW : Math.ceil(winH * TARGET_ASPECT)
  const renderH = isWider ? Math.ceil(winW / TARGET_ASPECT) : winH
  renderer.setSize(renderW, renderH)
  updateDPR(renderer)
}

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(
    CAM_INTRO_END_FOV,
    16 / 9,
    0.1,
    200
  )
  camera.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
  const lookAt = new THREE.Vector3(0, CAM_LOOK_Y, CAM_LOOK_Z)
  camera.lookAt(lookAt)
  camera.aspect = 16 / 9
  camera.updateProjectionMatrix()
  return { camera, lookAt }
}

// Ground mesh reused across every plot. uTerrainAmp / uWaterLevel gate
// relief and standing water independently (brief-water-swap.md).
const groundVertShader = /* glsl */`
${TERRAIN_GLSL}

varying float vWorldZ;
varying vec3 vNormal;
varying vec3 vWorldPos;
// True terrain bed (before water clamp) — frag water depth without re-noise.
varying float vBed;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  float restX = worldPos.x;
  float restZ = worldPos.z;
  // Tube keep in rest frame before spin (spin preserves on-cylinder points).
  float bed;
  vec3 N0;
  // Shared-center bed+normal (3 height taps) instead of H + separate N.
  float style = uWaterLevel > 0.0 ? 1.0 : uTerrainStyle;
  if (uCylRadius <= 0.0 && uTerrainAmp > 0.0 && style > 1.5 && style < 2.5) {
    terrainSinaiBedNormal(vec2(restX, restZ), bed, N0);
    vBed = bed;
  } else if (uCylRadius <= 0.0 && uTerrainAmp > 0.0 && (uWaterLevel > 0.0 || (style > 0.5 && style < 1.5))) {
    float trueBed;
    terrainEvergladesBedNormal(vec2(restX, restZ), trueBed, N0);
    vBed = trueBed;
    bed = uWaterLevel > 0.0 ? max(trueBed, uWaterLevel) : trueBed;
  } else {
    bed = terrainRenderedH(vec2(restX, restZ));
    N0 = terrainNormal(vec2(restX, restZ));
    vBed = (uWaterLevel > 0.0) ? terrainH(vec2(restX, restZ)) : bed;
  }
  if (uCylRadius > 0.0) {
    vec2 spun = cylSpinXY(restX, bed);
    worldPos.x = spun.x;
    worldPos.y = spun.y;
    vec2 Ns = cylSpinVec(N0.x, N0.y);
    vNormal = normalize(vec3(Ns.x, Ns.y, N0.z));
  } else {
    worldPos.y += bed;
    vNormal = N0;
  }
  vWorldZ = restZ;
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`

const groundFragShader = /* glsl */`
${TERRAIN_GLSL}
${LOT_GLSL}

uniform vec3 uGroundNear;
uniform vec3 uGroundFar;
uniform float uFieldMinX;
uniform float uFieldMinZ;
uniform float uFieldMaxZ;
uniform float uFieldInvW;
uniform float uFieldInvD;
uniform vec2 uHouseXZ;
uniform float uFenceLineZ;
uniform vec3 uRainFogColor;
uniform float uRainFogStrength;
uniform vec3 uHazeColor;
uniform float uHazeDensity;
uniform vec2 uSunDir;
uniform float uSunElev;
uniform float uLightMin;
uniform vec3 uDeepWaterColor;
uniform vec3 uWaterSkyColor;
uniform float uTime;
uniform sampler2D uTrail;
uniform float uTrailActive;
uniform vec3 uWaterSunDir;
uniform vec3 uWaterSpecColor;
uniform float uWaterSpecStrength;
uniform float uWaterSpecExponent;
uniform vec3 uBedColor;
uniform float uExtinction;
uniform float uRefractStrength;
uniform sampler2D uReflectionMap;
uniform mat4 uReflTextureMatrix;
uniform float uReflectionActive;
uniform float uReflDistort;
uniform float uReflectDarken;
uniform float uReflectBoost;
// Night-only: sparse star glints in the sky-in-water term (plot sky has no starfield).
uniform float uStarReflect;
uniform float uAmbientStrength;
uniform float uAmbientDirX;
uniform float uAmbientDirZ;
// Cursor water wake — up to 6 ring centers (xy=world xz, z=birth time, w=strength).
uniform vec4 uWakeCenters[6];
uniform float uWakeActive;
// Rain-on-water rings (Everglades). 0 elsewhere / dry.
uniform float uRainT;
// Nullarbor ochre (1) · Sinai sand (2) · Svalbard patchy snow (3). Off at 0.
uniform float uGroundGrain;
varying float vWorldZ;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vBed;

// Positional hash — same convention as Wild tufting in grass.vert.js.
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
// Integer hash — same as rain.js rainHash (CPU droplets spawn on these cells).
float rainHash(float ix, float iy) {
  float n = ix * 127.0 + iy * 311.0;
  n = n - 1024.0 * floor(n / 1024.0);
  n = n * 139.0 + ix * 17.0 + iy;
  n = n - 1024.0 * floor(n / 1024.0);
  return n / 1024.0;
}
float valueNoise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  // Quintic — C2; cubic fade left visible noise-cell kinks in Sinai lighting.
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n00 = hash2(c);
  float n10 = hash2(c + vec2(1.0, 0.0));
  float n01 = hash2(c + vec2(0.0, 1.0));
  float n11 = hash2(c + vec2(1.0, 1.0));
  return mix(mix(n00, n10, f.x), mix(n01, n11, f.x), f.y);
}

// Bed material — depth from vBed (no waterDepth / terrain re-sample).
// No valueNoise grain: square cells read as a diamond lattice through the
// water column (open-water close-ups). Depth mix alone is enough.
vec3 bedShade(vec2 p, vec3 bankCol, float depth) {
  float depthNorm = clamp(depth / 0.8, 0.0, 1.0);
  return mix(bankCol, uBedColor, smoothstep(0.0, 0.55, depthNorm));
}

void main() {
  // Tiangong — only the curved tube bed (no flat |x|≥R shelf, no far floor).
  // After spin, on-tube verts keep radial ≈ R; coarse 128×128 tris chord
  // inside (radial < R). Near openZ those chords paint black rectangles
  // across the window lip — discard aperture-side chord interiors.
  if (uCylRadius > 0.0) {
    float radial = length(vec2(vWorldPos.x, vWorldPos.y - uCylAxisY));
    if (vWorldZ < uCylOpenZ || radial > uCylRadius * 1.02) discard;
    if (vWorldZ < uCylOpenZ + 1.4 && radial < uCylRadius * 0.982) discard;
  }

  float depthT = clamp((vWorldZ - uFieldMinZ) / (uFieldMaxZ - uFieldMinZ), 0.0, 1.0);
  vec3 col = mix(uGroundFar, uGroundNear, depthT);
  float snowMask = 0.0;

  // Backyard mown lawn (§61): cross-hatch ground tone under the sward.
  // Views 1–7 leave uLotActive at 0.
  if (uLotActive > 0.5) {
    vec2 p = vWorldPos.xz;
    col *= uMowTurf * mowTone(p);

    float hazeMix = clamp((0.55 - uHazeDensity * 0.30) + depthT * (0.45 - uHazeDensity * 0.10), 0.0, 1.0);
    col = mix(uHazeColor, col, hazeMix);
  }

  // Dry-plain grain — Nullarbor ochre (1), Sinai sand (2), Svalbard snow (3).
  if (uGroundGrain > 2.5) {
    // Svalbard — full snow cover (no soil). Light grain only.
    vec2 gp = vWorldPos.xz;
    snowMask = 1.0;
    vec3 snowCol = vec3(0.93, 0.95, 0.98);
    float grain = valueNoise(gp * 9.0) * 0.55
                + valueNoise(gp * 18.0 + 3.0) * 0.45;
    snowCol *= mix(0.94, 1.02, grain);
    col = snowCol;
  } else if (uGroundGrain > 1.5) {
    // Sinai — aeolian sand. One normal for grain + lighting (was 2×).
    // Far field uses vertex N — height-field normals are near-only detail.
    vec2 gp = vWorldPos.xz;
    vec3 Nsand = depthT > 0.55
      ? normalize(vNormal)
      : terrainNormal(gp);
    float wx = gp.x * 0.88 + gp.y * 0.47;
    float wz = gp.x * -0.47 + gp.y * 0.88;
    float warp = (valueNoise(gp * 0.28 + 2.0) - 0.5) * 2.4
               + (valueNoise(gp * 0.75 + 7.0) - 0.5) * 1.1;
    float freq = 5.5 + valueNoise(gp * 0.18 + 1.0) * 3.5;
    float rip1 = sin(wx * freq + warp);
    float rip2 = sin(wx * (freq * 1.7) - wz * 0.4 + warp * 1.3 + 1.1);
    float rip = mix(rip1, rip2, 0.28);
    float ripShade = rip * 0.5 + 0.5;
    // Continuous coverage — low-freq ripCover read as soft dark blobs.
    float ripCover = mix(0.40, 1.0, valueNoise(gp * 0.55 + 5.0));
    float steep = 1.0 - smoothstep(0.78, 0.96, abs(Nsand.y));
    float distFade = 1.0 - smoothstep(0.40, 0.95, depthT);
    float ripAmt = ripCover * (1.0 - steep) * distFade;
    // Night: quieter grain overall — deep lee bowls go smooth like the ref.
    float nightGate = 1.0 - smoothstep(0.20, 0.45, uSunElev);
    ripAmt *= mix(1.0, 0.40, nightGate);
    // Fine tonal grain only — large-scale valueNoise macro looked like
    // blurry dark smudges unrelated to dune lighting.
    float tone = valueNoise(gp * 3.2) * 0.55
               + valueNoise(gp * 7.5 + 4.0) * 0.45;
    col *= mix(0.97, 1.03, mix(tone, 0.5, nightGate * 0.7));
    float grain = valueNoise(gp * 5.5) * 0.55
                + valueNoise(gp * 13.0 + 3.0) * 0.45;
    col *= mix(0.97, 1.03, mix(grain, 0.5, nightGate * 0.7));
    vec3 ripDark = col * vec3(0.93, 0.90, 0.94);
    vec3 ripLit = col * vec3(1.06, 1.03, 0.98);
    col = mix(col, mix(ripDark, ripLit, ripShade), ripAmt * 0.22);
    // Lighting uses the same normal (grain + light share one terrainNormal).
    float drip = cos(wx * freq + warp) * freq * 0.003 * ripAmt;
    Nsand = normalize(Nsand + vec3(-drip * 0.88, 0.0, -drip * 0.47));
    {
      // Hard desert sun by day; dawn/dusk (low sun) soften + cool lees.
      // Dawn = east (+X), dusk = west (−X). lowSun gates out Sinai day lateral sun.
      vec3 sunDir3 = normalize(vec3(uSunDir.x, max(uSunElev, 0.16), uSunDir.y));
      float ndotl = clamp(dot(Nsand, sunDir3), 0.0, 1.0);
      float lowSun = 1.0 - smoothstep(0.30, 0.46, uSunElev);
      // Strong E/W only — Sinai night moon (~0.82) must not read as dusk.
      float dawnAmt = smoothstep(0.88, 0.98, max(uSunDir.x, 0.0)) * lowSun;
      float duskAmt = smoothstep(0.88, 0.98, max(-uSunDir.x, 0.0)) * lowSun;
      float twAmt = max(dawnAmt, duskAmt);
      float nightAmt = (1.0 - twAmt) * (1.0 - smoothstep(0.20, 0.45, uSunElev));
      float shadeHard = pow(ndotl, 1.35);
      float shadeSoft = ndotl * 0.55 + 0.45;
      // Night: soft wrap, deep bowls (ref moonlit dunes).
      float shadeNight = ndotl * 0.58 + 0.20;
      float shade = mix(shadeHard, mix(shadeSoft, shadeNight, nightAmt), max(twAmt, nightAmt));
      float ambMul = mix(0.92, 0.72, smoothstep(0.30, 0.48, uLightMin));
      float litHi = mix(1.48, 1.40, twAmt);
      litHi = mix(litHi, 0.92, nightAmt);
      float litLo = uLightMin * mix(ambMul, 0.42, nightAmt);
      float lit = mix(litLo, litHi, shade);
      col *= lit;
      float sunTHard = smoothstep(0.06, 0.48, ndotl);
      float sunTSoft = smoothstep(0.0, 0.68, ndotl);
      float sunTNight = smoothstep(0.0, 0.78, ndotl);
      float sunT = mix(sunTHard, sunTSoft, twAmt);
      sunT = mix(sunT, sunTNight, nightAmt);
      sunT = sunT * sunT * (3.0 - 2.0 * sunT);
      float leeFloor = mix(0.34, 0.44, smoothstep(0.28, 0.50, uLightMin));
      leeFloor = mix(leeFloor, 0.46, twAmt);
      leeFloor = mix(leeFloor, 0.14, nightAmt);
      float coolLee = 1.0 - smoothstep(0.30, 0.48, uLightMin);
      vec3 sunDay = col * vec3(1.48, 1.22, 0.82);
      // Sunrise peach / sunset orange / pale lavender moonlight (ref).
      vec3 sunDawn = col * vec3(1.52, 1.26, 0.94);
      vec3 sunDusk = col * vec3(1.58, 1.16, 0.68);
      vec3 sunNight = mix(col, vec3(0.48, 0.58, 0.82), 0.68) * 0.98;
      vec3 sunSand = sunDay;
      sunSand = mix(sunSand, sunDawn, dawnAmt);
      sunSand = mix(sunSand, sunDusk, duskAmt);
      sunSand = mix(sunSand, sunNight, nightAmt);
      vec3 leeWarm = vec3(leeFloor * 0.88, leeFloor * 0.78, leeFloor * 0.72);
      vec3 leeCool = vec3(leeFloor * 0.58, leeFloor * 0.70, leeFloor * 1.12);
      vec3 leeMul = mix(leeWarm, leeCool, 0.20 + coolLee * 0.75);
      vec3 dawnLee = vec3(0.30, 0.36, 0.54) * (0.72 + leeFloor * 0.55);
      vec3 duskLee = vec3(0.28, 0.32, 0.48) * (0.70 + leeFloor * 0.55);
      // Near-black navy bowls that still keep a blue cast.
      vec3 nightLee = vec3(0.012, 0.02, 0.065);
      vec3 leeSand = col * leeMul;
      leeSand = mix(leeSand, mix(leeSand, dawnLee, 0.58), dawnAmt);
      leeSand = mix(leeSand, mix(leeSand, duskLee, 0.62), duskAmt);
      leeSand = mix(leeSand, mix(leeSand, nightLee, 0.94), nightAmt);
      col = mix(leeSand, sunSand, sunT);
    }
  } else if (uGroundGrain > 0.5) {
    // Nullarbor — soft terracotta grain + sparse cream flecks (no cellular
    // Worley / hard macro bands — those read as jagged tiles in-game).
    vec2 gp = vWorldPos.xz;
    float distFade = 1.0 - smoothstep(0.40, 0.96, depthT);

    // Gentle domain warp so low-freq mottling does not square up.
    vec2 warp = vec2(
      valueNoise(gp * 0.35 + 2.1),
      valueNoise(gp * 0.35 + 9.7)
    ) - 0.5;
    vec2 gq = gp + warp * 2.8;

    // Soft multi-octave dust — low amplitude so bands never look painted.
    float mott = valueNoise(gq * 0.70) * 0.45
               + valueNoise(gq * 1.55 + 5.0) * 0.35
               + valueNoise(gq * 3.40 + 11.0) * 0.20;
    col *= mix(0.94, 1.07, mott);

    // Fine near-field grit.
    float fine = valueNoise(gp * 11.0) * 0.50
               + valueNoise(gp * 22.0 + 4.0) * 0.50;
    col *= mix(1.0, mix(0.96, 1.04, fine), distFade * 0.85);

    // Sparse cream flecks — soft valueNoise peaks, not pebble cells.
    float fleck = valueNoise(gp * 6.5 + 17.0);
    float fleckMask = smoothstep(0.82, 0.94, fleck)
                    * smoothstep(0.35, 0.70, valueNoise(gp * 1.1 + 23.0))
                    * distFade;
    vec3 limestone = mix(vec3(0.74, 0.68, 0.56), vec3(0.90, 0.84, 0.72), fleck);
    col = mix(col, limestone, fleckMask * 0.45);

    // Soft sun wrap — hard N·L on a low-amp mesh showed triangle edges.
    // Dawn/dusk/night cast mirrors Sinai so terracotta tracks TOD with scrub.
    vec3 Npl = normalize(vNormal);
    vec3 sunDir3 = normalize(vec3(uSunDir.x, max(uSunElev, 0.18), uSunDir.y));
    float ndotl = clamp(dot(Npl, sunDir3), 0.0, 1.0);
    float lowSun = 1.0 - smoothstep(0.22, 0.50, uSunElev);
    float dawnAmt = smoothstep(0.70, 0.94, max(uSunDir.x, 0.0)) * lowSun;
    float duskAmt = smoothstep(0.70, 0.94, max(-uSunDir.x, 0.0)) * lowSun;
    float twAmt = max(dawnAmt, duskAmt);
    float nightAmt = (1.0 - twAmt) * (1.0 - smoothstep(0.18, 0.55, uSunElev));

    float shade = ndotl * mix(0.55, 0.42, nightAmt) + mix(0.45, 0.48, nightAmt);
    float lit = mix(uLightMin * mix(0.88, 1.05, nightAmt), mix(1.10, 1.05, nightAmt), shade);
    col *= lit;

    vec3 sunCol = col * vec3(1.04, 1.01, 0.96);
    vec3 leeCol = col * vec3(0.94, 0.92, 0.90);
    sunCol = mix(sunCol, col * vec3(1.10, 0.90, 0.78), dawnAmt);
    leeCol = mix(leeCol, col * vec3(0.78, 0.82, 0.98), dawnAmt);
    sunCol = mix(sunCol, col * vec3(1.08, 0.86, 0.68), duskAmt);
    leeCol = mix(leeCol, col * vec3(0.74, 0.72, 0.94), duskAmt);
    sunCol = mix(sunCol, col * vec3(0.72, 0.80, 0.98), nightAmt);
    leeCol = mix(leeCol, col * vec3(0.42, 0.50, 0.72), nightAmt);
    col = mix(leeCol, sunCol, smoothstep(0.10, 0.78, ndotl));
    col *= mix(1.0, 1.02, nightAmt);
  }

  // Terrain lighting. Svalbard: cool snow shadows. Sinai: warm dune lee.
  // Cylinder (uCylRadius) needs normals even with amp 0.
  if (uTerrainAmp > 0.0 || uCylRadius > 0.0) {
    vec3 N = normalize(vNormal);
    if (uCylRadius > 0.0 || uTerrainStyle > 3.5) {
      vec3 sunDir3 = normalize(vec3(uSunDir.x, uSunElev, uSunDir.y));
      float ndotl = clamp(dot(N, sunDir3), 0.0, 1.0);
      col *= uLightMin + (1.0 - uLightMin) * ndotl;
    } else if (uTerrainStyle > 2.5) {
      // Svalbard snow — soft form lee + Sinai-style dawn/dusk colour cast.
      // Svalbard Day is ~11% phase (low sun): lee is relative to flat N·L so
      // open snow stays white; dawn/dusk gate on E/W sunDir (not elev alone).
      vec2 gp = vWorldPos.xz;
      vec3 Nsv = N;
      if (depthT < 0.68) {
        float e = 0.14;
        float s0 = terrainSvalbard(gp);
        float sx = terrainSvalbard(gp + vec2(e, 0.0));
        float sz = terrainSvalbard(gp + vec2(0.0, e));
        float dhdx = (sx - s0) / e * uTerrainAmp;
        float dhdz = (sz - s0) / e * uTerrainAmp;
        Nsv = normalize(vec3(-dhdx, 1.0, -dhdz));
      }
      float dayHi = smoothstep(0.22, 0.55, uSunElev);
      vec3 Nlit = normalize(vec3(Nsv.x, mix(Nsv.y, max(Nsv.y * 0.40, 0.32), dayHi), Nsv.z));
      vec3 sunDir3 = normalize(vec3(uSunDir.x, max(uSunElev, 0.08), uSunDir.y));
      float ndotl = clamp(dot(Nlit, sunDir3), 0.0, 1.0);
      float ndotlFlat = clamp(sunDir3.y, 0.0, 1.0);

      float lowSun = 1.0 - smoothstep(0.22, 0.50, uSunElev);
      // Wider E/W gate so dawn/dusk cast engages like the snow refs.
      float dawnAmt = smoothstep(0.70, 0.94, max(uSunDir.x, 0.0)) * lowSun;
      float duskAmt = smoothstep(0.70, 0.94, max(-uSunDir.x, 0.0)) * lowSun;
      float twAmt = max(dawnAmt, duskAmt);
      // Weather remaps night elev to ~0.38 — use a wide gate so arctic night still lands.
      float nightAmt = (1.0 - twAmt) * (1.0 - smoothstep(0.18, 0.55, uSunElev));

      // Twilight: longer form lee (refs = low sun, warm crest / cool trough).
      float leeDen = max(ndotlFlat * mix(0.55, 0.28, twAmt) + 0.10, 0.14);
      float lee = clamp((ndotlFlat - ndotl) / leeDen, 0.0, 1.0);
      float shadeAmt = smoothstep(0.04, 0.82, lee);

      // Day soft wrap; twilight keeps hard warm/cool split; night stays soft.
      shadeAmt = mix(shadeAmt, clamp(shadeAmt * 1.12 + 0.10, 0.0, 1.0), twAmt);
      shadeAmt = mix(shadeAmt, shadeAmt * 0.58 + 0.22, nightAmt);

      // Lit snow — day cool white / dawn peach-rose / dusk salmon / Sinai moonlight.
      vec3 snowSunDay = vec3(0.95, 0.97, 0.99);
      vec3 snowSunDawn = vec3(1.00, 0.80, 0.72);
      vec3 snowSunDusk = vec3(0.99, 0.82, 0.70);
      vec3 snowSunNight = vec3(0.46, 0.56, 0.78);
      vec3 snowSun = snowSunDay;
      snowSun = mix(snowSun, snowSunDawn, dawnAmt);
      snowSun = mix(snowSun, snowSunDusk, duskAmt);
      snowSun = mix(snowSun, snowSunNight, nightAmt);

      // Lee — luminous saturated pastel periwinkle / violet (refs), not grey.
      vec3 snowLeeDay = vec3(0.58, 0.72, 0.94);
      vec3 snowLeeDawn = vec3(0.56, 0.66, 0.92);
      vec3 snowLeeDusk = vec3(0.54, 0.60, 0.88);
      vec3 snowLeeNight = vec3(0.10, 0.18, 0.38);
      vec3 snowShade = snowLeeDay;
      snowShade = mix(snowShade, snowLeeDawn, dawnAmt);
      snowShade = mix(snowShade, snowLeeDusk, duskAmt);
      snowShade = mix(snowShade, snowLeeNight, nightAmt);

      float shadeW = shadeAmt * mix(0.55, mix(0.90, 0.78, nightAmt), max(twAmt, nightAmt));
      col = mix(snowSun, snowShade, shadeW);
      // Gentle night dim — keep readable blue, not charcoal.
      col *= mix(1.0, 0.88, nightAmt);
    } else if (uTerrainStyle > 1.5) {
      // Sinai lighting is applied in the uGroundGrain sand block (one normal).
      // Fallback if grain is ever disabled:
      if (uGroundGrain < 1.5) {
        vec2 gp = vWorldPos.xz;
        N = depthT > 0.55 ? normalize(vNormal) : terrainNormal(gp);
        vec3 sunDir3 = normalize(vec3(uSunDir.x, max(uSunElev, 0.16), uSunDir.y));
        float ndotl = clamp(dot(N, sunDir3), 0.0, 1.0);
        float lowSun = 1.0 - smoothstep(0.30, 0.46, uSunElev);
        float dawnAmt = smoothstep(0.88, 0.98, max(uSunDir.x, 0.0)) * lowSun;
        float duskAmt = smoothstep(0.88, 0.98, max(-uSunDir.x, 0.0)) * lowSun;
        float twAmt = max(dawnAmt, duskAmt);
        float nightAmt = (1.0 - twAmt) * (1.0 - smoothstep(0.20, 0.45, uSunElev));
        float shadeHard = pow(ndotl, 1.35);
        float shadeSoft = ndotl * 0.55 + 0.45;
        float shadeNight = ndotl * 0.58 + 0.20;
        float shade = mix(shadeHard, mix(shadeSoft, shadeNight, nightAmt), max(twAmt, nightAmt));
        float ambMul = mix(0.92, 0.72, smoothstep(0.30, 0.48, uLightMin));
        float litHi = mix(1.48, 1.40, twAmt);
        litHi = mix(litHi, 0.92, nightAmt);
        float litLo = uLightMin * mix(ambMul, 0.42, nightAmt);
        float lit = mix(litLo, litHi, shade);
        col *= lit;
        float sunTHard = smoothstep(0.06, 0.48, ndotl);
        float sunTSoft = smoothstep(0.0, 0.68, ndotl);
        float sunTNight = smoothstep(0.0, 0.78, ndotl);
        float sunT = mix(sunTHard, sunTSoft, twAmt);
        sunT = mix(sunT, sunTNight, nightAmt);
        sunT = sunT * sunT * (3.0 - 2.0 * sunT);
        float leeFloor = mix(0.34, 0.44, smoothstep(0.28, 0.50, uLightMin));
        leeFloor = mix(leeFloor, 0.46, twAmt);
        leeFloor = mix(leeFloor, 0.14, nightAmt);
        float coolLee = 1.0 - smoothstep(0.30, 0.48, uLightMin);
        vec3 sunDay = col * vec3(1.48, 1.22, 0.82);
        vec3 sunDawn = col * vec3(1.52, 1.26, 0.94);
        vec3 sunDusk = col * vec3(1.58, 1.16, 0.68);
        vec3 sunNight = mix(col, vec3(0.48, 0.58, 0.82), 0.68) * 0.98;
        vec3 sunSand = sunDay;
        sunSand = mix(sunSand, sunDawn, dawnAmt);
        sunSand = mix(sunSand, sunDusk, duskAmt);
        sunSand = mix(sunSand, sunNight, nightAmt);
        vec3 leeWarm = vec3(leeFloor * 0.88, leeFloor * 0.78, leeFloor * 0.72);
        vec3 leeCool = vec3(leeFloor * 0.58, leeFloor * 0.70, leeFloor * 1.12);
        vec3 leeMul = mix(leeWarm, leeCool, 0.20 + coolLee * 0.75);
        vec3 dawnLee = vec3(0.30, 0.36, 0.54) * (0.72 + leeFloor * 0.55);
        vec3 duskLee = vec3(0.28, 0.32, 0.48) * (0.70 + leeFloor * 0.55);
        vec3 nightLee = vec3(0.012, 0.02, 0.065);
        vec3 leeSand = col * leeMul;
        leeSand = mix(leeSand, mix(leeSand, dawnLee, 0.58), dawnAmt);
        leeSand = mix(leeSand, mix(leeSand, duskLee, 0.62), duskAmt);
        leeSand = mix(leeSand, mix(leeSand, nightLee, 0.94), nightAmt);
        col = mix(leeSand, sunSand, sunT);
      }
    } else {
      vec3 sunDir3 = normalize(vec3(uSunDir.x, uSunElev, uSunDir.y));
      float ndotl = clamp(dot(N, sunDir3), 0.0, 1.0);
      col *= uLightMin + (1.0 - uLightMin) * ndotl;
    }
  }

  // Standing water (brief-water-swap.md) — gated on uWaterLevel, independent
  // of uTerrainAmp. Closed form; no framebuffer/depth read.
  // Compiled out on dry plots (GROUND_STANDING_WATER=0). The runtime
  // if stays so Everglades can still skip when the uniform is 0.
#if GROUND_STANDING_WATER
  if (uWaterLevel > 0.0) {
    // True bathymetry — used for shore foam / wet lip / coverage.
    float depth = min(0.8, max(0.0, uWaterLevel - vBed));
    float above = vBed - uWaterLevel;
    // Canopy shade on the bank — grass over the waterline darkens the lip
    // (dry peat + very shallow shelf). Reach ~0.45 wu inland; soft noise
    // so it does not read as a hard ring.
    float dryShade = (1.0 - smoothstep(0.02, 0.45, above)) * step(depth, 0.001);
    float wetLip   = (1.0 - smoothstep(0.0, 0.14, depth)) * step(0.001, depth);
    float shade = max(dryShade, wetLip * 0.7);
    // Soft lip darken — no valueNoise (square cells quilt the lip).
    float shadeN = 0.90 + 0.10 * sin(dot(vWorldPos.xz, vec2(0.31, 0.22)));
    col *= mix(1.0, 0.46 * shadeN, shade);

    if (depth > 0.001) {
      vec2 p = vWorldPos.xz;
      vec3 groundCol = col;

      // Standing marsh — open water stays flat. Any ambient slope (sines or
      // valueNoise finite-diff) imprints a diamond/cell lattice under Fresnel
      // + specular. Motion is wakes / shore only.
      vec2 slope = vec2(0.0);

      // Cursor wake — shoreline-style circular crests expanding from recent
      // path samples (not a solid trail blob). Slope feeds Nw; crest tint later.
      float wakeCrest = 0.0;
      if (uWakeActive > 0.5) {
        for (int i = 0; i < 6; i++) {
          vec4 c = uWakeCenters[i];
          if (c.w < 0.01) continue;
          float age = uTime - c.z;
          if (age < 0.0 || age > 2.6) continue;
          vec2 toC = p - c.xy;
          float r = length(toC);
          if (r > 1.6) continue;
          float life = (1.0 - age / 2.6) * c.w;
          float rW = r
            + (valueNoise(p * 2.4 + c.xy) - 0.5) * 0.04
            + (valueNoise(p * 5.0 + 3.0) - 0.5) * 0.014;
          float ang = atan(toC.y, toC.x);
          float alongW = ang * 2.8
                       + valueNoise(p * 0.55 + c.xy) * 4.0
                       + valueNoise(p * 1.6 + 7.0) * 2.0;
          float dashW = smoothstep(0.12, 0.42, abs(sin(alongW * 2.4 + age * 0.4)))
                      * smoothstep(0.22, 0.55, valueNoise(p * 0.9 + c.xy * 0.3 + age * 0.05));
          float wave1 = sin(rW * 52.0 - age * 5.2 + alongW * 0.25);
          float wave2 = sin(rW * 38.0 - age * 3.6 + alongW * 0.45 + 1.7);
          float crest1 = pow(max(0.0, wave1), 8.0);
          float crest2 = pow(max(0.0, wave2), 11.0) * 0.55;
          float crest = (crest1 + crest2) * dashW;
          crest *= 0.65 + 0.35 * valueNoise(p * 2.2 + age * 0.1);
          float envelope = smoothstep(0.02, 0.12, r) * exp(-r * 1.85) * life;
          wakeCrest += crest * envelope;
          if (r > 0.001) {
            float wr = crest1 * cos(rW * 52.0 - age * 5.2) * envelope;
            slope += (toC / r) * wr * 0.018;
          }
        }
      }

      // Rain splashes — dense procedural rings (not the 24-slot particle budget).
      // rainHash matches rain.js so droplets spawn at the same cell centers.
      if (uRainT > 0.01) {
        float keepGate = mix(0.84, 0.58, uRainT);
        float nAlong = valueNoise(p * 1.6 + 7.0);
        float nDash = valueNoise(p * 0.9 + uTime * 0.05);
        float nCrest = valueNoise(p * 2.2 + uTime * 0.1);
        float nWarpA = valueNoise(p * 2.4);
        float nWarpB = valueNoise(p * 5.0 + 3.0);

        float cell = 1.55;
        vec2 sc = floor(p / cell);
        float sid = rainHash(sc.x, sc.y);
        vec2 center = (sc + 0.24 + 0.52 * vec2(rainHash(sc.x + 17.0, sc.y), rainHash(sc.x, sc.y + 91.0))) * cell;
        vec2 toRaw = p - center;
        vec2 toC = toRaw * vec2(0.94 + 0.10 * rainHash(sc.x + 1.0, sc.y), 0.95 + 0.08 * rainHash(sc.x, sc.y + 2.0));
        float ang = atan(toC.y, toC.x);
        float r = length(toC);
        r *= 1.0 + 0.07 * sin(ang * 2.0 + sid * 8.0);
        r += (nWarpA - 0.5) * 0.04 + (nWarpB - 0.5) * 0.016;
        float keep = step(keepGate, sid) * step(r, 0.95);
        float age = fract(uTime * (0.9 + sid * 0.5) + sid * 4.7);
        float alongW = ang * 2.2 + nAlong * 4.0;
        float dashW = smoothstep(0.16, 0.46, abs(sin(alongW * 2.1 + age * 1.6)))
                    * smoothstep(0.22, 0.55, nDash);
        float ringR = 0.05 + age * 0.40;
        float wave1 = sin((r - ringR) * 26.0 + alongW * 0.35 - age * 4.0);
        float crest1 = pow(max(0.0, wave1), 8.0);
        float crest = (crest1 + pow(max(0.0, sin((r - ringR) * 17.0 + alongW * 0.55 - age * 2.6 + 1.7)), 11.0) * 0.55) * dashW;
        crest *= 0.65 + 0.35 * nCrest;
        float envelope = smoothstep(0.012, 0.055, r)
                       * exp(-abs(r - ringR) * 7.5)
                       * (1.0 - age) * smoothstep(0.0, 0.08, age);
        wakeCrest += keep * crest * envelope * uRainT;
        if (r > 0.001) {
          slope += normalize(toRaw) * crest1 * envelope * keep * uRainT * 0.014;
        }

        float cell2 = 2.35;
        vec2 sc2 = floor(p / cell2);
        float sid2 = rainHash(sc2.x + 4.0, sc2.y);
        vec2 center2 = (sc2 + 0.24 + 0.52 * vec2(rainHash(sc2.x + 5.0, sc2.y), rainHash(sc2.x, sc2.y + 19.0))) * cell2;
        vec2 toRaw2 = p - center2;
        vec2 toC2 = toRaw2 * vec2(0.93 + 0.12 * rainHash(sc2.x + 4.0, sc2.y), 0.94 + 0.10 * rainHash(sc2.x, sc2.y + 6.0));
        float ang2 = atan(toC2.y, toC2.x);
        float r2 = length(toC2);
        r2 *= 1.0 + 0.08 * sin(ang2 * 2.0 + sid2 * 7.0);
        r2 += (nWarpA - 0.5) * 0.05 + (nWarpB - 0.5) * 0.02;
        float keep2 = step(keepGate + 0.08, sid2) * step(r2, 1.25);
        float age2 = fract(uTime * (0.55 + sid2 * 0.4) + sid2 * 2.9);
        float along2 = ang2 * 2.2 + nAlong * 4.0;
        float dash2 = smoothstep(0.16, 0.46, abs(sin(along2 * 2.1 + age2 * 1.3)))
                    * smoothstep(0.22, 0.55, nDash);
        float ringR2 = 0.06 + age2 * 0.52;
        float w1b = sin((r2 - ringR2) * 22.0 + along2 * 0.35 - age2 * 3.2);
        float c1b = pow(max(0.0, w1b), 8.0);
        float crestB = (c1b + pow(max(0.0, sin((r2 - ringR2) * 14.0 + along2 * 0.55 - age2 * 2.1 + 1.7)), 11.0) * 0.55) * dash2;
        crestB *= 0.65 + 0.35 * nCrest;
        float env2 = smoothstep(0.015, 0.065, r2)
                   * exp(-abs(r2 - ringR2) * 6.2)
                   * (1.0 - age2) * smoothstep(0.0, 0.10, age2);
        wakeCrest += keep2 * crestB * env2 * 0.85 * uRainT;
        if (r2 > 0.001) {
          slope += normalize(toRaw2) * c1b * env2 * keep2 * uRainT * 0.012;
        }
      }

      // Shallow bed anchors toward lit marl — constant tone (no spatial grain).
      vec3 bankSoil = mix(groundCol, vec3(0.32, 0.30, 0.22), 0.45) * 0.96;

      // Flat open water; wakes tilt locally.
      vec3 Nw = normalize(vec3(slope.x, 1.0, slope.y));

      // WHY the diamond survived prior fixes: terrainEverglades is valueNoise,
      // so bathymetry is a square-cell quilt. Beer-Lambert used that depth
      // directly → lighter/darker diamonds across open water (esp. with
      // uPoolDepth amplifying hollows). Only the immediate wet shelf keeps
      // true depth for the brown bank; everything deeper is a flat body.
      float shoreW = 1.0 - smoothstep(0.015, 0.085, depth);
      float depthBody = mix(0.52, depth, shoreW);

      vec3 bed = bedShade(p, bankSoil, depthBody);

      // Beer-Lambert on flattened optical depth.
      float trans = exp(-depthBody * uExtinction);
      vec3 water = mix(uDeepWaterColor, bed, trans);

      // Real Schlick for sky. Grass uses F * uReflectBoost — explicit cheat
      // (brief-planar-reflection.md) so near water can show dark blade
      // streaks; physical F alone is ~0.02 up close and reads as lit bed.
      vec3 V = normalize(cameraPosition - vWorldPos);
      float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, Nw), 0.0), 5.0);
      // Constant sky tint — any spatial modulation reintroduced a grid.
      vec3 skyRefl = uWaterSkyColor;
      water = mix(water, skyRefl, F);

      // Night: vague star reflections. Cell-hash sparkles (not valueNoise) so we
      // do not revive the mid-channel diamond lattice. Raw Schlick F≈0.02 when
      // looking down — stars must use a floored weight or they are invisible.
      if (uStarReflect > 0.001) {
        float starF = mix(0.35, 0.85, clamp(F * 4.0, 0.0, 1.0));
        vec2 sp = p * 2.15;
        vec2 sc = floor(sp);
        vec2 sf = fract(sp);
        float sid = hash2(sc);
        float keep = step(0.94, sid);
        vec2 soff = vec2(hash2(sc + 17.31), hash2(sc + 91.17));
        float d = length(sf - soff);
        float spark = keep * (smoothstep(0.055, 0.0, d) + 0.22 * smoothstep(0.14, 0.0, d));
        spark *= 0.55 + 0.45 * sin(uTime * (0.85 + sid * 2.6) + sid * 40.0);
        vec2 sp2 = p * 0.82 + 41.0;
        vec2 sc2 = floor(sp2);
        float sid2 = hash2(sc2 + 3.7);
        float keep2 = step(0.975, sid2);
        float d2 = length(fract(sp2) - vec2(hash2(sc2 + 5.1), hash2(sc2 + 19.3)));
        float spark2 = keep2 * (smoothstep(0.035, 0.0, d2) + 0.28 * smoothstep(0.11, 0.0, d2));
        spark2 *= 0.6 + 0.4 * sin(uTime * (0.65 + sid2 * 1.9) + sid2 * 33.0);
        float stars = spark * 0.55 + spark2 * 0.9;
        water += vec3(0.72, 0.80, 0.95) * stars * starF * uStarReflect * 1.35;
      }

      // Planar grass — silhouette darken + boosted weight. Sky keeps real F;
      // only the grass term is boosted so near bed isn't washed by pale sky.
      if (uReflectionActive > 0.5) {
        vec4 reflCoord = uReflTextureMatrix * vec4(vWorldPos, 1.0);
        vec2 reflUV = reflCoord.xy / max(reflCoord.w, 1e-4);
        reflUV += Nw.xz * uReflDistort * depth;
        float inBounds = step(0.0, reflUV.x) * step(reflUV.x, 1.0)
                       * step(0.0, reflUV.y) * step(reflUV.y, 1.0);
        vec3 grassRefl = texture2D(uReflectionMap, reflUV).rgb;
        float hasGrass = step(0.02, max(grassRefl.r, max(grassRefl.g, grassRefl.b))) * inBounds;
        // Darker near silhouettes (was too grey against lit bed).
        grassRefl *= uReflectDarken;
        float Fg = min(F * uReflectBoost, 0.55);
        // Close-up: physical F≈0.02 → Fg≈0.14 is invisible. Lift mix weight
        // when grazing angle is high so dark shore streaks actually read.
        float nearAmt = 1.0 - smoothstep(0.025, 0.14, F);
        Fg = mix(Fg, max(Fg, 0.48), nearAmt);
        water = mix(water, grassRefl, hasGrass * Fg);
      }

      // Soft broad specular.
      vec3 H = normalize(uWaterSunDir + V);
      water += uWaterSpecColor * (uWaterSpecStrength * 0.55)
             * pow(max(dot(Nw, H), 0.0), min(uWaterSpecExponent, 64.0));
      water += vec3(0.95, 0.97, 1.0) * wakeCrest * 0.72;

      // Shoreline wavefronts — true depth (not depthBody) so foam hugs banks.
      float shoreBand = (1.0 - smoothstep(0.02, 0.26, depth)) * smoothstep(0.0, 0.03, depth);
      float depthW = depth
        + (valueNoise(p * 2.4) - 0.5) * 0.035
        + (valueNoise(p * 5.0 + 3.0) - 0.5) * 0.012;
      float along = valueNoise(p * 0.55) * 4.0
                  + valueNoise(p * 1.6 + 7.0) * 2.0
                  + valueNoise(p * 3.5 + 2.0);
      float dash = smoothstep(0.12, 0.42, abs(sin(along * 2.4 + uTime * 0.15)))
                 * smoothstep(0.25, 0.55, valueNoise(p * 0.9 + uTime * 0.04));
      float wave1 = sin(depthW * 52.0 - uTime * 2.0 + along * 0.35);
      float wave2 = sin(depthW * 38.0 - uTime * 1.35 + along * 0.55 + 1.7);
      float crest1 = pow(max(0.0, wave1), 8.0);
      float crest2 = pow(max(0.0, wave2), 11.0) * 0.55;
      float crest = (crest1 + crest2) * dash;
      crest *= 0.65 + 0.35 * valueNoise(p * 2.2 + uTime * 0.08);
      water += vec3(0.95, 0.97, 1.0) * shoreBand * crest * 0.68;

      col = mix(col, water, smoothstep(0.0, 0.12, depth));
    }
  }
#endif

  float rainFog = uRainFogStrength * pow(clamp(1.0 - depthT, 0.0, 1.0), 1.8);
  col = mix(col, uRainFogColor, rainFog);
  gl_FragColor = vec4(col, 1.0);
}
`

export function createGround(fieldBounds) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  const groundMaterial = new THREE.ShaderMaterial({
    vertexShader: groundVertShader,
    fragmentShader: groundFragShader,
    // 0 on views 0,1,3–7 — compiles the standing-water block out so those
    // plots do not pay its register pressure. 1 on Everglades (view 2).
    defines: { GROUND_STANDING_WATER: 0 },
    uniforms: {
      uFieldMinX:  { value: fieldMinX },
      uFieldMinZ:  { value: fieldMinZ },
      uFieldMaxZ:  { value: fieldMaxZ },
      uFieldInvW:  { value: 1.0 / (fieldMaxX - fieldMinX) },
      uFieldInvD:  { value: 1.0 / (fieldMaxZ - fieldMinZ) },
      uHouseXZ:     { value: new THREE.Vector2(0, 0) },
      uFenceLineZ:  { value: -38 },
      ...lotUniforms(false),
      uGroundNear:      { value: new THREE.Color().setRGB(0.039, 0.078, 0.024) },
      uGroundFar:       { value: new THREE.Color().setRGB(0.082, 0.149, 0.055) },
      uRainFogColor:    { value: new THREE.Vector3(0.72, 0.75, 0.68) },
      uRainFogStrength: { value: 0.0 },
      uHazeColor:       { value: new THREE.Vector3(0.13, 0.22, 0.09) },
      uHazeDensity:     { value: 0.0 },
      uTerrainAmp:      { value: 0.0 },
      uTerrainStyle:    { value: 0.0 },
      uCylRadius:       { value: 0.0 },
      uCylAxisY:        { value: 0.0 },
      uCylOpenZ:        { value: -1e6 },
      uCylSpin:         { value: 0.0 },
      uWaterLevel:      { value: 0.0 },
      uPoolDepth:       { value: 0.0 },
      uBedMap:          { value: null },
      uBedMapActive:    { value: 0.0 },
      uBedMapRect:      { value: new THREE.Vector4(0, 0, 1, 1) },
      uSunDir:          { value: new THREE.Vector2(0.35, 0.75) },
      uSunElev:         { value: 0.82 },
      uLightMin:        { value: 0.62 },
      // Everglades pooled water (brief-water-swap.md). Palette: lit bed >>
      // deep body >> shore vegetation. Deep body is intentionally dark so
      // mid-depth pools read "deep" via uPoolDepth + this body colour,
      // without raising island bumps (amp stays ~1.3).
      // Everglades pooled water. Sapphire body + clear cerulean sky mirror
      // (aerial refs); bed stays warm marl for the brown grass lip.
      uDeepWaterColor:    { value: new THREE.Color(0.015, 0.045, 0.145) },
      // Authored reflection sky — cerulean, not the green clear colour.
      // Open water picks this up via Fresnel (far field), matching the
      // Everglades photo where blue is sky-in-water, not dye.
      uWaterSkyColor:     { value: new THREE.Color(0.42, 0.64, 0.90) },
      uTime:            { value: 0 },
      uTrail:           { value: null },
      uTrailActive:     { value: 0.0 },
      uWakeCenters: {
        value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0)),
      },
      uWakeActive:      { value: 0.0 },
      uRainT:           { value: 0.0 },
      uGroundGrain:     { value: 0.0 },
      uWaterSunDir:       { value: new THREE.Vector3(-0.15, 0.75, -0.64).normalize() },
      uWaterSpecColor:    { value: new THREE.Vector3(0.9, 0.95, 1.0) },
      uWaterSpecStrength: { value: 0.24 },
      uWaterSpecExponent: { value: 180.0 },
      // Lit silt/marl — stays bright so shallows still read correctly.
      uBedColor:          { value: new THREE.Color(0.28, 0.26, 0.20) },
      // Stronger extinction: bed drops out sooner → deeper body read at
      // foot-scale depths (same geometry, darker water).
      uExtinction:        { value: 2.1 },
      uRefractStrength:   { value: 1.2 },
      // Planar grass reflection (brief-planar-reflection.md).
      uReflectionMap:     { value: null },
      uReflTextureMatrix: { value: new THREE.Matrix4() },
      uReflectionActive:  { value: 0.0 },
      uReflDistort:       { value: 0.35 },
      // Lit grass RT → darker silhouette so close-up streaks punch.
      uReflectDarken:     { value: 0.09 },
      // Multiplies Schlick F for the grass term only (1 = physical). Cap in
      // shader at 0.55 so far field does not become a solid black slab.
      uReflectBoost:      { value: 8.0 },
      // Night star glints in sky-in-water (weather drives; 0 off-plot / day).
      uStarReflect:       { value: 0.0 },
      uAmbientStrength:   { value: 1.0 },
      uAmbientDirX:       { value: 0.92 },
      uAmbientDirZ:       { value: 0.38 },
    },
  })

  // 256×256 — enough for soft dunes; 512×512 × Sinai noise normals was the hitch.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(fieldMaxX - fieldMinX, fieldMaxZ - fieldMinZ, 256, 256),
    groundMaterial
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.set((fieldMinX + fieldMaxX) / 2, 0, (fieldMinZ + fieldMaxZ) / 2)
  ground.frustumCulled = false

  return { ground, groundMaterial }
}

/** True if the define flipped (caller should renderer.compile before draw). */
export function setGroundStandingWater(groundMaterial, on) {
  const next = on ? 1 : 0
  if (Number(groundMaterial.defines.GROUND_STANDING_WATER) === next) return false
  groundMaterial.defines.GROUND_STANDING_WATER = next
  groundMaterial.needsUpdate = true
  return true
}

/** Compile both water on/off programs so the first plot switch hits the cache. */
export function prewarmGroundWaterPrograms(renderer, scene, camera, groundMaterial) {
  const cur = Number(groundMaterial.defines.GROUND_STANDING_WATER) || 0
  for (const v of [1, 0]) {
    groundMaterial.defines.GROUND_STANDING_WATER = v
    groundMaterial.needsUpdate = true
    renderer.compile(scene, camera)
  }
  groundMaterial.defines.GROUND_STANDING_WATER = cur
  groundMaterial.needsUpdate = true
  renderer.compile(scene, camera)
}

