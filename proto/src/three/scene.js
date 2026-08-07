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

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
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

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  // terrainRenderedH = bed, or flat uWaterLevel where submerged.
  worldPos.y += terrainRenderedH(worldPos.xz);
  vNormal = terrainNormal(worldPos.xz);
  vWorldZ = worldPos.z;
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
uniform vec2 uSunDir;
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
uniform float uAmbientStrength;
uniform float uAmbientDirX;
uniform float uAmbientDirZ;
// Cursor water wake — up to 6 ring centers (xy=world xz, z=birth time, w=strength).
uniform vec4 uWakeCenters[6];
uniform float uWakeActive;
// Nullarbor ochre (1) · Sinai sand (2) · Svalbard patchy snow (3). Off at 0.
uniform float uGroundGrain;
varying float vWorldZ;
varying vec3 vNormal;
varying vec3 vWorldPos;

// Positional hash — same convention as Wild tufting in grass.vert.js.
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float valueNoise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n00 = hash2(c);
  float n10 = hash2(c + vec2(1.0, 0.0));
  float n01 = hash2(c + vec2(0.0, 1.0));
  float n11 = hash2(c + vec2(1.0, 1.0));
  return mix(mix(n00, n10, f.x), mix(n01, n11, f.x), f.y);
}
vec2 hash2v(vec2 p) {
  float n1 = fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  float n2 = fract(sin(dot(p, vec2(269.5, 183.3))) * 43758.5453);
  return vec2(n1, n2);
}

vec2 pebbleField(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float minD = 8.0;
  float id = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash2v(cell + g);
      vec2 r = g + o * 0.65 - f;
      float d = length(r);
      if (d < minD) { minD = d; id = hash2(cell + g + vec2(91.0, 7.0)); }
    }
  }
  return vec2(minD, id);
}

// Scored joint in paving: d is a signed world distance to the joint, so the
// screen-space gradient keeps the line ~widthPx wide at any depth. A fixed world
// width would instead fatten toward the camera and vanish at the far edge.
float hairline(float d, float widthPx) {
  return 1.0 - smoothstep(0.0, max(fwidth(d), 1e-5) * widthPx, abs(d));
}

// Bevel lighting at scored joints and grass-facing perimeter lips.
// Every concrete↔concrete groove (driveway ↔ sidewalk crossing included) gets
// a sun-lit/shadowed rim on both sides; interior returns 1.0. Applied after ink.
float concreteEdgeBevel(vec2 p, float kind, vec3 L) {
  if (kind > 2.5) return 1.0; // road + kerb stay flat

  bool driveway = kind > 1.5;
  float reach = driveway ? 0.36 : 0.24;
  float inset = 0.04;
  float tilt  = driveway ? 1.65 : 1.20;

  float edgeDist = 1e6;
  vec2 outward = vec2(0.0, 1.0);

  // Scored joints — wobbled lips (crossing cuts through sidewalk included).
  float d;
  float sx0 = wobbledLineX(uSidewalkMinX, p.y, 11.0);
  d = abs(p.x - sx0);
  if (d < edgeDist) { edgeDist = d; outward = vec2(-sign(p.x - sx0 + 1e-5), 0.0); }
  float sx1 = wobbledLineX(uSidewalkMaxX, p.y, 13.0);
  d = abs(p.x - sx1);
  if (d < edgeDist) { edgeDist = d; outward = vec2(-sign(p.x - sx1 + 1e-5), 0.0); }
  float sz0 = wobbledLineZ(uDriveMinZ, p.x, 21.0);
  d = abs(p.y - sz0);
  if (d < edgeDist) { edgeDist = d; outward = vec2(0.0, sign(p.y - sz0 + 1e-5)); }
  float sz1 = wobbledLineZ(uDriveMaxZ, p.x, 23.0);
  d = abs(p.y - sz1);
  if (d < edgeDist) { edgeDist = d; outward = vec2(0.0, sign(p.y - sz1 + 1e-5)); }

  // Grass-facing left perimeter — west of the sidewalk strip only.
  if (p.x < uSidewalkMinX - 0.01) {
    float dx = wobbledLineX(uDriveMinX, p.y, 51.0);
    d = p.x - dx;
    if (d > 0.0 && d < edgeDist) { edgeDist = d; outward = vec2(-1.0, 0.0); }
  }

  // Apron wing hypotenuse.
  if (p.x >= uSidewalkMaxX && p.y >= uDriveMinZ) {
    float dW = wobbledWingEdgeZ(p.x) - p.y;
    if (dW > 0.0 && dW < edgeDist) {
      edgeDist = dW;
      outward = normalize(vec2(uApronX - uSidewalkMaxX, uApronKneeZ - uDriveMinZ));
    }
  }

  float edgeW = smoothstep(0.0, inset, edgeDist)
              * (1.0 - smoothstep(inset, reach, edgeDist));
  if (edgeW < 1e-4) return 1.0;

  vec3 N = normalize(vec3(outward * edgeW * tilt, 1.0));
  float lam = clamp(dot(N, L), 0.0, 1.0);
  float rim = driveway ? (0.62 + 0.48 * lam) : (0.68 + 0.40 * lam);
  float mul = mix(1.0, rim, edgeW);
  float add = edgeW * lam * (driveway ? 0.06 : 0.04);
  return mul + add;
}

// Shadow lip on the grass-facing near edge of the driveway (driveMaxZ). The
// crossing through the sidewalk keeps the joint bevel; this adds depth on the
// long lawn-facing runs west and east of the walk.
float drivewayBottomBevel(vec2 p, float kind, vec3 L) {
  if (kind < 1.5 || kind > 2.5) return 1.0;
  if (p.x >= uSidewalkMinX && p.x < uSidewalkMaxX) return 1.0;

  float sz1 = wobbledLineZ(uDriveMaxZ, p.x, 23.0);
  float into = sz1 - p.y;
  if (into <= 0.0) return 1.0;

  float reach = 0.32;
  float inset = 0.03;
  float edgeW = smoothstep(0.0, inset, into)
              * (1.0 - smoothstep(inset, reach, into));
  if (edgeW < 1e-4) return 1.0;

  // Vertical face tilts toward -Z (into the pour); sun from +Z reads as shadow.
  vec3 N = normalize(vec3(0.0, -edgeW * 1.7, 1.0));
  float lam = clamp(dot(N, L), 0.0, 1.0);
  return mix(1.0, 0.46 + 0.40 * lam, edgeW);
}

// Poured concrete — broom finish, aggregate, mottling. No slab grid; zone-
// boundary scored joints are applied separately in main().
vec3 concretePour(vec2 p, vec3 L, vec3 V) {
  // Warm light grey — suburban pour reads beige in sun, not blue-grey.
  vec3 base = vec3(0.73, 0.71, 0.67);
  float blotch = valueNoise(p * 0.42) * 0.50
               + valueNoise(p * 0.95 + 3.0) * 0.32
               + valueNoise(p * 2.1 + 7.0) * 0.18;
  vec3 col = mix(base * vec3(0.89, 0.87, 0.85), base * vec3(1.06, 1.04, 1.02), blotch);

  // Visible aggregate — sand and small gravel flecks.
  vec2 agg = pebbleField(p * 3.8);
  float speck = 1.0 - smoothstep(0.36, 0.54, agg.x);
  vec3 speckCol = mix(vec3(0.52, 0.50, 0.47), vec3(0.84, 0.82, 0.78), agg.y);
  col = mix(col, speckCol, speck * 0.38);

  // Broom finish — fine striations across the pour (perpendicular to sidewalk run).
  float broomPhase = hash2(floor(p * vec2(0.07, 0.35)) + vec2(5.0, 11.0)) * 6.2832;
  float broom = sin(p.x * 52.0 + broomPhase) * 0.5 + 0.5;
  col *= 0.88 + broom * 0.14;

  // Broom-ridge micro lighting + matte sheen on sun-facing striations.
  float broomDeriv = cos(p.x * 52.0 + broomPhase) * 0.14;
  vec3 broomN = normalize(vec3(broomDeriv, 1.0, 0.0));
  float broomLit = clamp(dot(broomN, L), 0.0, 1.0);
  col *= 0.86 + 0.20 * broomLit;
  vec3 R = reflect(-L, broomN);
  col += vec3(0.94, 0.96, 1.0) * pow(max(dot(R, V), 0.0), 10.0) * 0.10;

  // Sparse pits / air bubbles in the pour.
  float pit = smoothstep(0.87, 0.97, valueNoise(p * 26.0 + 17.0))
            * (0.50 + 0.50 * valueNoise(p * 55.0 + 2.0));
  col = mix(col, vec3(0.46, 0.45, 0.43), pit * 0.28);

  return col;
}

// Asphalt — fresh-seal charcoal: aggregate grain, squeegee streaks, tire ghosts,
// kerb contact shadow, dull matte sheen. Road runs along world Z.
vec3 asphaltSurface(vec2 p, vec3 L, vec3 V, float innerEdgeX) {
  vec3 base = vec3(0.17, 0.17, 0.175);

  // Broad tone wash — sealant passes and roller swirls along the street (Z).
  float roll = valueNoise(p * vec2(0.05, 0.014) + 1.0) * 0.50
             + valueNoise(p * vec2(0.11, 0.032) + 7.0) * 0.35
             + valueNoise(p * vec2(0.22, 0.065) + 13.0) * 0.15;
  float streakPh = hash2(floor(p * vec2(0.04, 0.016)) + vec2(3.0, 9.0)) * 6.2832;
  float streak = sin(p.y * 0.42 + streakPh) * 0.5 + 0.5;
  streak *= 0.82 + 0.18 * valueNoise(p * vec2(0.07, 0.024) + 5.0);
  vec3 col = base * (0.92 + roll * 0.14 + streak * 0.08);

  // Fine paver/roller lines along the street — parallel to world Z (cf. broom
  // striations on the sidewalk, which run the same way across the pour).
  float linePhase = hash2(floor(p * vec2(0.07, 0.35)) + vec2(17.0, 5.0)) * 6.2832;
  float paver = sin(p.x * 50.0 + linePhase) * 0.5 + 0.5;
  col *= 0.90 + paver * 0.12;

  // Ridge micro-lighting on the streaks — catches sun like sealed aggregate rows.
  float paverDeriv = cos(p.x * 50.0 + linePhase) * 0.12;
  vec3 paverN = normalize(vec3(paverDeriv, 1.0, 0.0));
  float paverLit = clamp(dot(paverN, L), 0.0, 1.0);
  col *= 0.87 + 0.18 * paverLit;
  vec3 paverR = reflect(-L, paverN);
  col += vec3(0.08, 0.08, 0.09) * pow(max(dot(paverR, V), 0.0), 12.0) * 0.07;

  // Fine aggregate — tight pebbly grit, mostly matte.
  float grain = valueNoise(p * 3.4) * 0.50
              + valueNoise(p * 9.0 + 2.0) * 0.32
              + valueNoise(p * 21.0 + 9.0) * 0.18;
  col *= 0.94 + grain * 0.12;
  vec2 peb = pebbleField(p * 4.0);
  float agg = 1.0 - smoothstep(0.34, 0.52, peb.x);
  col = mix(col, col * vec3(1.10, 1.08, 1.05), agg * 0.10);

  // Faint tire ghosts — wide, low-contrast bands drifting along the lane.
  float band = valueNoise(vec2(p.x * 0.06 + sin(p.y * 0.04) * 0.35, p.y * 0.018));
  col *= 0.97 + band * 0.06;

  // Occasional sand / debris flecks near the gutter.
  float speck = smoothstep(0.90, 0.97, valueNoise(p * 29.0 + 17.0))
              * (0.55 + 0.45 * valueNoise(p * 58.0 + 3.0));
  col = mix(col, vec3(0.20, 0.19, 0.18), speck * 0.22);

  // Kerb contact shadow + darker fresh seal at the lip.
  float intoRoad = p.x - innerEdgeX;
  col *= mix(1.0, 0.78, smoothstep(0.07, 0.0, intoRoad));
  float seal = smoothstep(0.45, 0.06, intoRoad);
  col = mix(col, vec3(0.10, 0.10, 0.105), seal * 0.45);

  // Dull sealed-asphalt sheen — visible at grazing angles only.
  vec3 N = vec3(0.0, 1.0, 0.0);
  float ndotl = clamp(dot(N, L), 0.0, 1.0);
  col *= 0.90 + ndotl * 0.18;
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 56.0);
  float graze = 1.0 - abs(dot(V, N));
  col += vec3(0.05, 0.05, 0.055) * spec * graze * 0.35;

  return col;
}

// Bed material — anchored to bankCol at depth 0 so transmission is seamless.
vec3 bedShade(vec2 p, vec3 bankCol) {
  float depthNorm = clamp(waterDepth(p) / 0.8, 0.0, 1.0);
  vec3 bed = mix(bankCol, uBedColor, smoothstep(0.0, 0.55, depthNorm));
  float grain = valueNoise(p * 1.3) * 0.5
              + valueNoise(p * 2.2 + 11.0) * 0.3
              + valueNoise(p * 3.3 + 23.0) * 0.2;
  bed *= (0.85 + grain * 0.28);
  vec2 peb = pebbleField(p * 2.0);
  float pebbleMask = 1.0 - smoothstep(0.34, 0.52, peb.x);
  float pebbleShade = 1.0 - smoothstep(0.0, 0.42, peb.x) * 0.18;
  // Darker peat/pebble patches on the lit bed — tonal range, not near-black.
  vec3 pebbleTone = mix(vec3(0.18, 0.16, 0.12), vec3(0.26, 0.24, 0.18), peb.y) * pebbleShade;
  bed = mix(bed, pebbleTone, pebbleMask * depthNorm * 0.4);
  return bed;
}

void main() {
  float depthT = clamp((vWorldZ - uFieldMinZ) / (uFieldMaxZ - uFieldMinZ), 0.0, 1.0);
  vec3 col = mix(uGroundFar, uGroundNear, depthT);
  float snowMask = 0.0;

  // Suburban lot (§60): poured concrete + asphalt — broom finish, aggregate,
  // mottling. Scored zone boundaries only (no expansion-joint grid). Views 1–7
  // leave uLotActive at 0 so this never runs.
  if (uLotActive > 0.5) {
    vec2 p = vWorldPos.xz; // p.y = world Z
    float kind = visualGroundKind(p);

    if (kind > 0.5) {
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec3 L = normalize(vec3(uSunDir.x, 0.78, uSunDir.y));

      bool road = kind > 2.5 && kind < 3.5;
      float edgeX = roadEdgeX(p.y);
      if (road) {
        col = asphaltSurface(p, L, V, edgeX);
      } else {
        col = concretePour(p, L, V);
      }

      // Zone-boundary scored joints (scripts/trace-joints.mjs). The paving↔
      // asphalt edge is inked from both sides; every other joint is concrete-
      // only, otherwise the driveway's edges would run on across the road.
      float ink = hairline(p.x - edgeX, 1.4);
      if (!road) {
        ink = max(ink, hairline(p.x - (edgeX - kerbWidth()), 1.3));
        ink = max(ink, hairline(p.x - wobbledLineX(uSidewalkMinX, p.y, 11.0), 1.3));
        ink = max(ink, hairline(p.x - wobbledLineX(uSidewalkMaxX, p.y, 13.0), 1.3));
        ink = max(ink, hairline(p.y - wobbledLineZ(uDriveMinZ, p.x, 21.0), 1.3));
        ink = max(ink, hairline(p.y - wobbledLineZ(uDriveMaxZ, p.x, 23.0), 1.3));
        if (p.x >= uSidewalkMaxX) ink = max(ink, hairline(p.y - wobbledWingEdgeZ(p.x), 1.3));
      }
      col *= mix(1.0, uJointInk, ink);
      // Rim bevel after joints — groove ink was washing out the driveway lip.
      if (!road) {
        col *= concreteEdgeBevel(p, kind, L);
        col *= drivewayBottomBevel(p, kind, L);
      }
      // Wing shade after joints so the flare tints the whole panel, grooves included.
      if (!road && inApronWing(p)) col *= uWingShade;
    } else {
      // Cropped blades let the soil through, so the cross-hatch has to be on
      // the ground as well or the bands wash out wherever the sward is thin.
      // The meadow soil is ~5× darker than the sward, which under short blades
      // reads as dirt between them rather than thatch — hence the lift. Keep it
      // a multiply so the TOD-lerped ground colour still carries.
      col *= uMowTurf * mowTone(p);
    }
  }

  // Dry-plain grain — Nullarbor ochre (1), Sinai sand (2), Svalbard snow (3).
  if (uGroundGrain > 2.5) {
    // Svalbard — patchy snow over straw-brown tussocks (~65–75% coverage).
    vec2 gp = vWorldPos.xz;
    float macro = valueNoise(gp * 0.35) * 0.55
                + valueNoise(gp * 0.85 + 4.0) * 0.45;
    float micro = valueNoise(gp * 2.2 + 8.0) * 0.50
                + valueNoise(gp * 5.5 + 2.0) * 0.50;
    float h = terrainH(gp);
    // Snow fills hollows; tussock peaks stay straw-brown where grass slumps sit.
    float heightBias = 1.0 - smoothstep(-0.02, 0.12, h);
    snowMask = smoothstep(0.26, 0.52, macro * 0.55 + micro * 0.30 + heightBias * 0.45);
    snowMask = clamp(snowMask + uRainFogStrength * 0.12, 0.0, 1.0);
    vec3 snowCol = vec3(0.94, 0.96, 0.99);
    float grain = valueNoise(gp * 11.0) * 0.50
                + valueNoise(gp * 24.0 + 3.0) * 0.50;
    snowCol *= mix(0.94, 1.02, grain);
    col = mix(col, snowCol, snowMask);
  } else if (uGroundGrain > 1.5) {
    // Sinai — even sand only. No brown rock patches.
    vec2 gp = vWorldPos.xz;
    float g = valueNoise(gp * 0.55) * 0.6
            + valueNoise(gp * 1.3 + 3.0) * 0.4;
    col *= mix(0.97, 1.03, g);
  } else if (uGroundGrain > 0.5) {
    vec2 gp = vWorldPos.xz;
    float g = valueNoise(gp * 1.6) * 0.50
            + valueNoise(gp * 3.8 + 5.0) * 0.32
            + valueNoise(gp * 8.5 + 11.0) * 0.18;
    vec3 burnt = col * vec3(0.78, 0.70, 0.62);
    vec3 tan = col * vec3(1.14, 1.10, 0.98);
    col = mix(burnt, tan, g);
    float rock = smoothstep(0.88, 0.96, valueNoise(gp * 7.2 + 19.0))
               * (0.55 + 0.45 * valueNoise(gp * 14.0 + 3.0));
    col = mix(col, vec3(0.58, 0.52, 0.44), rock * 0.40);
  }

  // Terrain lighting. Svalbard: cool snow shadows. Sinai: warm dune lee.
  if (uTerrainAmp > 0.0) {
    vec3 N = normalize(vNormal);
    if (uTerrainStyle > 2.5) {
      vec3 sunDir3 = normalize(vec3(uSunDir.x, 0.78, uSunDir.y));
      float ndotl = clamp(dot(N, sunDir3), 0.0, 1.0);
      float soilWrap = ndotl * 0.46 + 0.54;
      float soilSunT = smoothstep(0.12, 0.78, soilWrap);

      // Exposed tussock soil — warm brown lee.
      vec3 soilSun = col * vec3(1.05, 1.01, 0.96);
      vec3 soilLee = col * vec3(0.70, 0.60, 0.48);
      vec3 soilOut = mix(soilLee, soilSun, soilSunT);

      // Snow — cerulean shade. Must use ndotl directly: a wrap floor (e.g.
      // ndotl*0.4+0.5) keeps sunT ≥ ~0.64 even in full shadow and kills blue.
      float snowSunT = smoothstep(0.26, 0.62, ndotl);
      float snowShadeT = 1.0 - snowSunT;
      vec3 snowSun = mix(col, vec3(0.96, 0.97, 0.99), 0.45) * vec3(1.05, 1.02, 1.0);
      vec3 snowDeep = vec3(0.38, 0.54, 0.78);
      vec3 snowMid = vec3(0.46, 0.62, 0.84);
      vec3 snowShade = mix(snowDeep, snowMid, pow(snowShadeT, 0.80));
      vec3 snowOut = mix(snowShade, snowSun, snowSunT);

      float snowW = smoothstep(0.30, 0.68, snowMask);
      col = mix(soilOut, snowOut, snowW);
    } else if (uTerrainStyle > 1.5) {
      vec3 sunDir3 = normalize(vec3(uSunDir.x, 0.75, uSunDir.y));
      float ndotl = clamp(dot(N, sunDir3), 0.0, 1.0);
      // Wrap keeps faces plantable-looking; floor still dark enough for form.
      float wrap = ndotl * 0.55 + 0.45;
      col *= mix(0.55, 1.15, wrap);
      // Warm lee vs sunlit crest — classic dune read.
      vec3 sunSand = col * vec3(1.08, 1.04, 0.96);
      vec3 leeSand = col * vec3(0.72, 0.62, 0.48);
      col = mix(leeSand, sunSand, smoothstep(0.25, 0.85, wrap));
    } else {
      vec3 sunDir3 = normalize(vec3(uSunDir.x, 0.6, uSunDir.y));
      float ndotl = clamp(dot(N, sunDir3), 0.0, 1.0);
      col *= uLightMin + (1.0 - uLightMin) * ndotl;
    }
  }

  // Standing water (brief-water-swap.md) — gated on uWaterLevel, independent
  // of uTerrainAmp. Closed form; no framebuffer/depth read.
  if (uWaterLevel > 0.0) {
    float depth = waterDepth(vWorldPos.xz);
    float above = terrainH(vWorldPos.xz) - uWaterLevel;
    // Canopy shade on the bank — grass over the waterline darkens the lip
    // (dry peat + very shallow shelf). Reach ~0.45 wu inland; soft noise
    // so it does not read as a hard ring.
    float dryShade = (1.0 - smoothstep(0.02, 0.45, above)) * step(depth, 0.001);
    float wetLip   = (1.0 - smoothstep(0.0, 0.14, depth)) * step(0.001, depth);
    float shade = max(dryShade, wetLip * 0.7);
    float shadeN = 0.86 + 0.14 * valueNoise(vWorldPos.xz * 3.1 + 9.0);
    col *= mix(1.0, 0.46 * shadeN, shade);

    if (depth > 0.001) {
      vec2 p = vWorldPos.xz;
      vec3 groundCol = col;

      // Slow isotropic ripple — standing water, no flow frame. Speeds ~1/4
      // of the old stream; amplitudes lower (closer to a mirror). Cursor
      // trail is the main movement. Static warp; time only in -uTime*speed.
      vec2 warp = (vec2(
        valueNoise(p * 1.3),
        valueNoise(p * 1.3 + 5.0)
      ) - 0.5) * 0.4;
      vec2 pw = p + warp;
      float ph1 = valueNoise(pw * 2.6 + 3.1) * 6.2832;
      float ph2 = valueNoise(pw * 2.6 + 7.7) * 6.2832;
      float ph3 = valueNoise(pw * 2.6 + 1.3) * 6.2832;
      float topFade = smoothstep(0.0, 0.35, depthT);
      vec2 d1 = normalize(vec2(1.0, 0.25));
      vec2 d2 = normalize(vec2(-0.35, 1.0));
      vec2 d3 = normalize(vec2(0.7, -0.55));
      float w1 = sin(dot(pw, d1) * 14.0 - uTime * 0.55 + ph1);
      float w2 = sin(dot(pw, d2) * 29.0 - uTime * 0.85 + ph2);
      float w3 = sin(dot(pw, d3) * 61.0 - uTime * 1.15 + ph3);
      // Calm vs stream, but not invisible — enough normal tilt for Fresnel
      // and specular to mark the surface against the bed.
      vec2 slope = d1 * (w1 * 0.007) + d2 * (w2 * 0.004) + d3 * (w3 * 0.002 * topFade);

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

      // Shallow bed anchors toward lit marl, but keeps enough groundCol that
      // the dry peat lip does not hard-step into a brighter underwater soil.
      float bankGrain = valueNoise(p * 2.2 + 31.0) * 0.45
                       + valueNoise(p * 4.8 + 47.0) * 0.35
                       + valueNoise(p * 9.0 + 61.0) * 0.20;
      vec3 bankSoil = mix(groundCol, vec3(0.32, 0.30, 0.22), 0.45) * (0.90 + bankGrain * 0.22);

      // ONE normal — refraction, Fresnel, specular.
      vec3 Nw = normalize(vec3(slope.x, 1.0, slope.y));

      vec3 bed = bedShade(p + Nw.xz * depth * uRefractStrength, bankSoil);

      // Beer-Lambert. uExtinction is constant.
      float trans = exp(-depth * uExtinction);
      vec3 water = mix(uDeepWaterColor, bed, trans);

      // Real Schlick for sky. Grass uses F * uReflectBoost — explicit cheat
      // (brief-planar-reflection.md) so near water can show dark blade
      // streaks; physical F alone is ~0.02 up close and reads as lit bed.
      vec3 V = normalize(cameraPosition - vWorldPos);
      float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, Nw), 0.0), 5.0);
      float cloud = 0.94 + 0.06 * valueNoise(vec2(p.x * 0.018, p.y * 0.018 - uTime * 0.008));
      vec3 skyRefl = uWaterSkyColor * cloud;
      water = mix(water, skyRefl, F);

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
        grassRefl *= uReflectDarken;
        float Fg = min(F * uReflectBoost, 0.55);
        water = mix(water, grassRefl, hasGrass * Fg);
      }

      vec3 H = normalize(uWaterSunDir + V);
      water += uWaterSpecColor * uWaterSpecStrength * pow(max(dot(Nw, H), 0.0), uWaterSpecExponent);
      water += vec3(0.95, 0.97, 1.0) * wakeCrest * 0.72;

      // Shoreline wavefronts — follow the bank, travel outward, but break into
      // irregular segments so they do not read as stiff continuous rings.
      float shoreBand = (1.0 - smoothstep(0.02, 0.26, depth)) * smoothstep(0.0, 0.03, depth);
      // Warp depth so iso-lines wobble with the bank instead of perfect parallels.
      float depthW = depth
        + (valueNoise(p * 2.4) - 0.5) * 0.035
        + (valueNoise(p * 5.0 + 3.0) - 0.5) * 0.012;
      float along = valueNoise(p * 0.55) * 4.0
                  + valueNoise(p * 1.6 + 7.0) * 2.0
                  + valueNoise(p * 3.5 + 2.0);
      // Dash / gap along the shore — incomplete arcs, not a closed loop.
      float dash = smoothstep(0.12, 0.42, abs(sin(along * 2.4 + uTime * 0.15)))
                 * smoothstep(0.25, 0.55, valueNoise(p * 0.9 + uTime * 0.04));
      float wave1 = sin(depthW * 52.0 - uTime * 2.0 + along * 0.35);
      float wave2 = sin(depthW * 38.0 - uTime * 1.35 + along * 0.55 + 1.7);
      float crest1 = pow(max(0.0, wave1), 8.0);
      float crest2 = pow(max(0.0, wave2), 11.0) * 0.55;
      // Soften crest tips so they feather instead of drawing wire.
      float crest = (crest1 + crest2) * dash;
      crest *= 0.65 + 0.35 * valueNoise(p * 2.2 + uTime * 0.08);
      water += vec3(0.95, 0.97, 1.0) * shoreBand * crest * 0.68;

      col = mix(col, water, smoothstep(0.0, 0.12, depth));
    }
  }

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
      uTerrainAmp:      { value: 0.0 },
      uTerrainStyle:    { value: 0.0 },
      uWaterLevel:      { value: 0.0 },
      uPoolDepth:       { value: 0.0 },
      uSunDir:          { value: new THREE.Vector2(0.8, 0.6) },
      uLightMin:        { value: 0.62 },
      // Everglades pooled water (brief-water-swap.md). Palette: lit bed >>
      // deep body >> shore vegetation. Deep body is intentionally dark so
      // mid-depth pools read "deep" via uPoolDepth + this body colour,
      // without raising island bumps (amp stays ~1.3).
      // Everglades pooled water. Body leans navy (reference channels); bed
      // stays warm marl so shallows keep a brown shelf at the grass lip.
      uDeepWaterColor:    { value: new THREE.Color(0.02, 0.05, 0.10) },
      // Authored reflection sky — cerulean, not the green clear colour.
      // Open water picks this up via Fresnel (far field), matching the
      // Everglades photo where blue is sky-in-water, not dye.
      uWaterSkyColor:     { value: new THREE.Color(0.38, 0.58, 0.78) },
      uTime:            { value: 0 },
      uTrail:           { value: null },
      uTrailActive:     { value: 0.0 },
      uWakeCenters: {
        value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0)),
      },
      uWakeActive:      { value: 0.0 },
      uGroundGrain:     { value: 0.0 },
      uWaterSunDir:       { value: new THREE.Vector3(-0.15, 0.75, -0.64).normalize() },
      uWaterSpecColor:    { value: new THREE.Vector3(0.9, 0.95, 1.0) },
      uWaterSpecStrength: { value: 0.22 },
      uWaterSpecExponent: { value: 180.0 },
      // Lit silt/marl — stays bright so shallows still read correctly.
      uBedColor:          { value: new THREE.Color(0.30, 0.28, 0.20) },
      // Stronger extinction: bed drops out sooner → deeper body read at
      // foot-scale depths (same geometry, darker water).
      uExtinction:        { value: 2.1 },
      uRefractStrength:   { value: 1.2 },
      // Planar grass reflection (brief-planar-reflection.md).
      uReflectionMap:     { value: null },
      uReflTextureMatrix: { value: new THREE.Matrix4() },
      uReflectionActive:  { value: 0.0 },
      uReflDistort:       { value: 0.35 },
      // Lit grass RT → dark silhouette (overhead cam, not grazing).
      uReflectDarken:     { value: 0.14 },
      // Multiplies Schlick F for the grass term only (1 = physical). Cap in
      // shader at 0.55 so far field does not become a solid black slab.
      uReflectBoost:      { value: 7.0 },
      uAmbientStrength:   { value: 1.0 },
      uAmbientDirX:       { value: 0.92 },
      uAmbientDirZ:       { value: 0.38 },
    },
  })

  // 128x128 segments so Normandy/Everglades relief has something to show.
  // Other plots keep both gates at 0 — pixel-identical to a flat plane.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(fieldMaxX - fieldMinX, fieldMaxZ - fieldMinZ, 128, 128),
    groundMaterial
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.set((fieldMinX + fieldMaxX) / 2, 0, (fieldMinZ + fieldMaxZ) / 2)
  ground.frustumCulled = false

  return { ground, groundMaterial }
}
