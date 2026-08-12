import { TERRAIN_GLSL } from '../terrain.js'
import { LOT_GLSL } from '../../game/lot.js'

// Clover trefoil vertex shader.
// Species 3 only — all other cells scale the plant to zero.
// Leaflets stay horizontal in world XZ; no canvas ground-plane basis.
export const cloverVertexShader = /* glsl */`
${TERRAIN_GLSL}
${LOT_GLSL}

uniform float uTime;
uniform float uGustFrontX;
uniform float uGustStrength;
uniform float uGustWidth;
uniform float uGustBlend;
uniform float uGustDirX;
uniform float uGustDirZ;
uniform float uAmbientStrength;
uniform float uAmbientDirX;
uniform float uAmbientDirZ;
uniform sampler2D uTrail;
uniform float uTrailStrengthX;
uniform float uTrailStrengthZ;
uniform float uFieldMinX;
uniform float uFieldMinZ;
uniform float uFieldInvW;
uniform float uFieldInvD;
uniform sampler2D uField;
uniform sampler2D uMowMap;
uniform float uCutHeight;
uniform float uHazeDensity;
uniform float uTrailActive;
uniform float uMowActive;
uniform sampler2D uSowMap;
uniform float uSowActive;
uniform float uReflectionPass;
uniform float uReflectReach;

attribute float aRandom;
attribute float aScale;
attribute float aLeaflet;
attribute float aVein;

varying vec2 vUv;
varying float vRandom;
varying vec2 vWorldNormal;
varying float vCursorBend;
varying float vMow;
varying float vBladeHeight;
varying vec3 vWorldPos;
varying float vSpecies;
varying float vVein;
varying float vMaturity;
varying float vIsLeaf;
varying float vCanopyT;
varying float vStemT;

const float PLANT_H = 0.95;
const float CLUSTER_ABOVE = 1.053;
const float PETIOLE_BASE = PLANT_H / (1.0 + CLUSTER_ABOVE);

void main() {
  float instanceX = instanceMatrix[3][0];
  float instanceZ = instanceMatrix[3][2];

  // One bed sample — waterDepth + footing + reflection cull share it.
  float bedH = 0.0;
  bool haveBed = false;
  if (uWaterLevel > 0.0 || uReflectionPass > 0.5) {
    bedH = terrainH(vec2(instanceX, instanceZ));
    haveBed = true;
  }

  // Same near-shore cull as grass.vert — shared uReflectionPass / reach.
  if (uReflectionPass > 0.5) {
    float above = bedH - uWaterLevel;
    if (above > uReflectReach) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
  }

  vUv = uv;
  vRandom = aRandom;
  vVein = aVein;

  vec2 fieldUV = vec2(
    (instanceX - uFieldMinX) * uFieldInvW,
    (instanceZ - uFieldMinZ) * uFieldInvD
  );
  vec4 fieldSample = texture2D(uField, fieldUV);
  float maturity = fieldSample.r * (1.0 - fieldSample.b);
  vSpecies = floor(fieldSample.g * 255.0 + 0.5);
  // See grass.vert.js — plain step override, never blended.
  if (uSowActive > 0.5) {
    vec4 sowSample = texture2D(uSowMap, fieldUV);
    if (sowSample.r > 0.5) {
      vSpecies = floor(sowSample.g * 255.0 + 0.5);
    }
  }
  float mowIntensity = uMowActive > 0.5 ? texture2D(uMowMap, fieldUV).r : 0.0;

  // --- Fresh-cut stub -------------------------------------------------
  // Prior attempts failed because: (1) stem width was ~0.009 wu — thinner
  // than a grass blade; (2) a single ribbon was often edge-on to camera;
  // (3) leaflet size scaled with the short petiole, so the "25% look"
  // collapsed to a pin. Scar now forces a fixed readable stub: thick
  // crossed stem + early leaflet at absolute size, not length-coupled.
  float stubAmt = smoothstep(0.04, 0.45, mowIntensity);
  float growScale = maturity;
  // Stub height ≈ early-growth stem that already reads on this field.
  float stubScale = 0.42;
  float effectiveHeightScale = mix(growScale, stubScale, stubAmt);

  vMow = max(1.0 - maturity, mowIntensity);
  vMaturity = maturity;
  float plantScale = max(aScale, 0.01);
  // Stream bank taper — shorten into the same band as grass.vert.js before
  // petiole/leaflet sizes are derived from plantScale.
  vec2 edgeCell = floor(vec2(instanceX, instanceZ) * 1.6);
  vec2 edgeF = fract(vec2(instanceX, instanceZ) * 1.6);
  edgeF = edgeF * edgeF * (3.0 - 2.0 * edgeF);
  float b00 = fract(sin(dot(edgeCell + vec2(0.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
  float b10 = fract(sin(dot(edgeCell + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
  float b01 = fract(sin(dot(edgeCell + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
  float b11 = fract(sin(dot(edgeCell + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
  float edgeNoise = mix(mix(b00, b10, edgeF.x), mix(b01, b11, edgeF.x), edgeF.y) * 2.0 - 1.0;
  float streamCullEdge = 0.04 + edgeNoise * 0.015;
  float streamDepth = 0.0;
  if (uWaterLevel > 0.0) {
    if (!haveBed) { bedH = terrainH(vec2(instanceX, instanceZ)); haveBed = true; }
    streamDepth = min(0.8, max(0.0, uWaterLevel - bedH));
    // Deep water — same early out as grass.vert (skip petiole/wind work).
    if (streamDepth > 0.06 && uReflectionPass < 0.5) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
  }
  float bankTaper = 1.0 - smoothstep(0.0, streamCullEdge, streamDepth);
  plantScale *= mix(0.2, 1.0, bankTaper);
  vBladeHeight = PLANT_H * plantScale;

  float isClover = 1.0 - step(0.5, abs(vSpecies - 3.0));
  // Growing leaf form from true maturity; stub overrides size below.
  float leafR = mix(0.18, 1.0, smoothstep(0.02, 0.78, maturity));
  float sideGrow = smoothstep(0.38, 0.64, maturity);
  float leafFade = smoothstep(0.04, 0.18, maturity);
  float isPetiole = step(aLeaflet, -0.5);
  vIsLeaf = 1.0 - isPetiole;

  float petioleLen = PETIOLE_BASE * effectiveHeightScale * plantScale;
  // Absolute stem half-width in world units (unit geo hw = 0.025).
  // ~0.038 matches a thick grass blade; scars push thicker so stubs pop.
  float stemHalfW = mix(0.032, 0.048, stubAmt) * plantScale;
  float widthScale = stemHalfW / 0.025;
  float waterCull = step(streamDepth, streamCullEdge) * step(
    smoothstep(0.0, streamCullEdge, streamDepth) * 0.35,
    aRandom
  );
  float live = isClover * step(0.001, max(effectiveHeightScale, stubAmt * 0.5)) * waterCull;

  float canopyRef = PETIOLE_BASE * 1.2;
  vCanopyT = clamp(petioleLen / canopyRef, 0.0, 1.0);

  vec3 pos = position;
  float localY = position.y;
  vStemT = isPetiole > 0.5 ? localY : 0.85;
  if (isPetiole > 0.5) {
    pos.y *= petioleLen;
    pos.x *= widthScale;
    pos.z *= widthScale;
    vWorldNormal = vec2(1.0, 0.0);
  } else {
    float leafletGrow = (aLeaflet < 0.5 ? 1.0 : sideGrow) * leafFade;
    // Growing: leaflet span tracks petiole. Scarred: keep only a faint
    // remnant — stem stub carries the cut read; a full early leaflet on
    // every stub was too loud next to the shortened plants.
    float growCluster = petioleLen * leafR * leafletGrow;
    float stubCluster = PETIOLE_BASE * plantScale * 0.12 * stubAmt;
    // Side leaflets off on stubs; primary shrinks hard under the scar.
    if (aLeaflet >= 0.5) stubCluster = 0.0;
    float cluster = mix(growCluster, stubCluster, stubAmt);
    pos.x *= cluster;
    pos.z *= cluster;
    pos.y = petioleLen + pos.y * cluster + aLeaflet * 0.008 * cluster;
    float bearing = aLeaflet < 0.5 ? 0.0 : (aLeaflet < 1.5 ? 2.0943951 : -2.0943951);
    vWorldNormal = vec2(cos(bearing), sin(bearing));
  }

  pos *= live;

  vec3 transformed = pos;

  // Wind must be rigid on the leaflet cluster. A per-vertex radial mask
  // (outer edge moves more than the stem tip) warps the flat planes and
  // shears overlapping leaflets through each other — the "clipping" look.
  // Petiole still tapers with height like grass; every leaflet vert takes
  // the tip displacement so the trefoil translates as one piece.
  float tipMask = effectiveHeightScale;
  float windMask = isPetiole > 0.5
    ? pow(clamp(localY, 0.0, 1.0), 2.0) * tipMask
    : tipMask;

  vec4 trailSample = uTrailActive > 0.5 ? texture2D(uTrail, fieldUV) : vec4(0.0);
  float trailIntensity = trailSample.b;
  vec2 trailDir = trailSample.rg * 2.0 - 1.0;
  float push = trailIntensity * windMask * uTrailStrengthX * 1.4 * live;
  transformed.x += trailDir.x * push;
  transformed.z += trailDir.y * push;

  float t = uTime;
  float rPhase = aRandom * 6.2832;
  // Short plant height proxy — keeps sway in the same ballpark as grass
  // blades (aHeight × windStrength) without towering the cluster.
  float heightProxy = max(petioleLen * 2.8, 0.12);

  float gustDispX = 0.0;
  float gustDispZ = 0.0;
  if (uGustBlend > 0.001 && abs(uGustStrength) > 0.001) {
    float projectedPos = instanceX * uGustDirX + instanceZ * uGustDirZ;
    float distFromFront = projectedPos - uGustFrontX;
    float lead = 1.0 - smoothstep(-15.0, 0.0, distFromFront);
    float trailEdge = smoothstep(-uGustWidth, -uGustWidth * 0.5, distFromFront);
    float inGust = lead * trailEdge * uGustBlend;
    float scroll = instanceX * uGustDirX + instanceZ * uGustDirZ;
    float cross = -instanceZ * uGustDirX + instanceX * uGustDirZ;
    float freqVar = 0.7 + aRandom * 0.35;
    float baseDisp = (0.9 + sin(scroll * 0.09 + rPhase * 0.2) * 0.2) * uGustStrength;
    float turb = sin(scroll * 0.19 + t * 1.2 * freqVar + rPhase) * 0.6
               + sin(cross * 0.14 + t * 0.8 * freqVar + rPhase * 0.7 + 2.1) * 0.4;
    float crossDisp = sin(cross * 0.11 + t * 0.6 + rPhase * 0.5 + 1.8)
                    * uGustStrength * 0.12;
    gustDispX = inGust * (baseDisp + turb * uGustStrength * 0.15) * windMask * heightProxy * live;
    gustDispZ = inGust * crossDisp * windMask * heightProxy * live;
  }

  // Idle ambient breeze — same structure as grass.vert (fixed heading,
  // patchy lean, slow modulation). Displacement is instance-uniform on
  // leaflets (tipMask) so siblings cannot shear through each other.
  float px = instanceX * 0.0613 + instanceZ * 0.0421;
  float ambientFreq = 0.55 + aRandom * 0.25;
  float ambientX = sin(px + rPhase * 0.5 + t * 1.4 * ambientFreq) * 0.09
                 + sin(px * 1.4 + rPhase + t * 0.85 * ambientFreq + 1.4) * 0.045;

  float ambientScroll = instanceX * uAmbientDirX + instanceZ * uAmbientDirZ;
  float ambientCross = -instanceZ * uAmbientDirX + instanceX * uAmbientDirZ;
  float ambientPatch = sin(ambientScroll * 0.07 + rPhase * 0.15)
                     * sin(ambientCross * 0.05 + rPhase * 0.22 + 2.1);
  float ambientLean = uAmbientStrength * (1.0 + ambientPatch * 0.25);
  float ambientBreeze = ambientLean
                      * (0.85 + sin(ambientScroll * 0.04 + t * 0.22 + rPhase * 0.3) * 0.15);

  float ambWind = (ambientBreeze + ambientX * uAmbientStrength) * windMask * heightProxy * live;
  // Tiangong vacuum — no air motion (clover hidden there, but keep consistent).
  if (uCylRadius > 0.0) {
    gustDispX = 0.0;
    gustDispZ = 0.0;
    ambWind = 0.0;
  }

  vec4 worldPos = instanceMatrix * vec4(transformed, 1.0);
  // Normandy terrain spike — see grass.vert.js. Not in the brief's consumer
  // table, but clover shares grassMaterial.uniforms and the same field, so
  // it needs the identical lift or it floats if ever sown on Normandy.
  if (!haveBed) bedH = terrainH(vec2(instanceX, instanceZ));
  worldPos.y += bedH;
  worldPos.x += gustDispX * uGustDirX - gustDispZ * uGustDirZ;
  worldPos.z += gustDispX * uGustDirZ + gustDispZ * uGustDirX;
  worldPos.x += ambWind * uAmbientDirX;
  worldPos.z += ambWind * uAmbientDirZ;
  // No vertical bob — Y order must stay fixed. Lifting leaflets with the
  // breeze constantly swapped depth between overlapping leaves and flashed.

  if (uHazeDensity > 0.001) {
    float tickPhase = t * 5.0 + rPhase * 3.0;
    float tickFloor = floor(tickPhase);
    float tickFrac = fract(tickPhase);
    float tickRand = fract(sin(tickFloor * 127.1 + aRandom * 311.7) * 43758.5);
    float isHit = step(0.90, tickRand);
    float impact = isHit * exp(-tickFrac * 2.5) * (1.0 - exp(-tickFrac * 4.0));
    float impactAngle = aRandom * 6.2832;
    float impactDisp = impact * uHazeDensity * 0.22 * heightProxy * windMask;
    worldPos.x += impactDisp * cos(impactAngle);
    worldPos.z += impactDisp * sin(impactAngle);
  }

  // Rotate the 2D normal by instance yaw (Y-rotation: col0=(c,0,-s)).
  float yawC = instanceMatrix[0][0];
  float yawS = -instanceMatrix[0][2];
  vec2 n2 = vWorldNormal;
  vWorldNormal = vec2(n2.x * yawC - n2.y * yawS, n2.x * yawS + n2.y * yawC);

  vWorldPos = worldPos.xyz;
  vCursorBend = pow(trailIntensity, 3.5);

  gl_Position = projectionMatrix * modelViewMatrix * worldPos;
}
`;
