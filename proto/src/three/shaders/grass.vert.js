import { SPECIES_LOOK_COUNT } from '../speciesLook.js'
import { TERRAIN_GLSL } from '../terrain.js'
import { LOT_GLSL } from '../../game/lot.js'
import { TRAY_GLSL, STRIP_LIGHT_GLSL } from '../../game/tiangong.js'

// Grass vertex shader. Shape is the locked Fescue ribbon for every species;
// per-species look (height lo/hi + lean + clump + head) is a data lookup from
// speciesLook.js. Clover still collapses via heightHi=0; clover.vert draws
// the trefoil. Sunwheat (head=1) golds this ribbon; wheat.js draws the ear.
export const grassVertexShader = /* glsl */`
#define SPECIES_COUNT ${SPECIES_LOOK_COUNT}

${TERRAIN_GLSL}
${LOT_GLSL}
${TRAY_GLSL}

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
uniform float uCursorSpeed;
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
// Fraction of field area that keeps Wild (1 = full sward). Nullarbor ~0.28.
uniform float uWildCover;
// 0 = sparse scrub. 1 = Svalbard tussock slumps. 2 = Chernobyl overgrown sward.
uniform float uWildMode;
uniform float uWildHeightScale;
uniform float uWildClumpBoost;
uniform float uAlignToTerrain;
uniform float uSpeciesHeightLo[SPECIES_COUNT];
uniform float uSpeciesHeightHi[SPECIES_COUNT];
uniform float uSpeciesLean[SPECIES_COUNT];
uniform float uSpeciesClump[SPECIES_COUNT];
uniform float uSpeciesHead[SPECIES_COUNT];

${STRIP_LIGHT_GLSL}

attribute float aHeight;
attribute float aWidth;
attribute float aLean;
attribute float aRandom;
// Rest-frame angle on the Tiangong tube (0 = trough). Unused when flat.
attribute float aCylTheta;

varying vec2 vUv;
varying float vRandom;
varying vec2 vWorldNormal;
varying float vCursorBend;
varying float vMow;
varying float vBladeHeight;
varying vec3 vWorldPos;
varying float vSpecies;
varying float vMowAmt;
varying float vMowTone;
varying vec3 vStripLight;
varying float vWaterDepth;
varying float vEar;

void main() {
  vStripLight = vec3(0.0);
  vWaterDepth = 0.0;
  vEar = 0.0;
  float instanceX = instanceMatrix[3][0];
  float instanceZ = instanceMatrix[3][2];

  // One bed sample for Everglades (waterDepth + footing share it).
  float bedH = 0.0;
  bool haveBed = false;
  if (uWaterLevel > 0.0 || uReflectionPass > 0.5) {
    bedH = terrainH(vec2(instanceX, instanceZ));
    haveBed = true;
    if (uWaterLevel > 0.0) {
      vWaterDepth = min(0.8, max(0.0, uWaterLevel - bedH));
      // Deep water never keeps blades (cull edge ≤ ~0.055) — bail before
      // field/wind/posture work (~half the Everglades instances).
      if (vWaterDepth > 0.06 && uReflectionPass < 0.5) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
      }
    }
  }

  // Planar reflection pass (brief-planar-reflection.md): cull blades far
  // from the waterline BEFORE wind/trail/gust work. Still pay the invocation;
  // only near-shore blades do real vertex work (~34% at uReflectReach 0.15).
  if (uReflectionPass > 0.5) {
    float above = bedH - uWaterLevel;
    if (above > uReflectReach) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
  }

  vUv = uv;
  vRandom = aRandom;
  // Lighting normal uses the RAW per-blade lean, never the species factor
  // below — that per-blade variation is what keeps 185,000 blades sharing
  // one locked palette from reading as flat paint. Posture changes; the
  // per-blade shimmer must not.
  vWorldNormal = vec2(cos(aLean), sin(aLean));

  vec2 fieldUV = vec2(
    (instanceX - uFieldMinX) * uFieldInvW,
    (instanceZ - uFieldMinZ) * uFieldInvD
  );
  // Tube: sample field/mow/trail by rest θ (arc length), not R·sin(θ).
  // Sin-space crushed brush size at the walls and left the trough starved.
  if (uCylRadius > 0.0) {
    fieldUV.x = fract(aCylTheta / 6.28318530718);
  }
  // core.js owns regrowth: R is maturityFrac(f, i, now) (0..1, per-species
  // growth rate already folded in), B is the dock flag — docked ground
  // grows nothing regardless of what R says (§47).
  // G is species index — feeds the per-species look table below.
  // Continuous mow scar (uMowMap) drives cut height so strokes match the trail
  // brush; when the scar fades, maturity takes over for regrowth.
  vec4 fieldSample = texture2D(uField, fieldUV);
  float maturity = fieldSample.r * (1.0 - fieldSample.b);
  vSpecies = floor(fieldSample.g * 255.0 + 0.5);
  // Sow map is a plain step override, never blended with the real cell —
  // it only exists so a fresh stroke traces a smooth circle (256x256,
  // linear-filtered) instead of the blocky 134x75 economy grid. Maturity
  // always comes from uField regardless; the shared mow scar below gives
  // the "just cut" dip for either mode. No intermediate state, so nothing
  // to grow or snap.
  if (uSowActive > 0.5) {
    vec4 sowSample = texture2D(uSowMap, fieldUV);
    if (sowSample.r > 0.5) {
      vSpecies = floor(sowSample.g * 255.0 + 0.5);
    }
  }
  float mowIntensity = uMowActive > 0.5 ? texture2D(uMowMap, fieldUV).r : 0.0;

  int speciesIdx = int(clamp(vSpecies, 0.0, float(SPECIES_COUNT) - 1.0));
  float heightLo = uSpeciesHeightLo[speciesIdx];
  float heightHi = uSpeciesHeightHi[speciesIdx];
  float speciesLean = uSpeciesLean[speciesIdx];
  float speciesClump = uSpeciesClump[speciesIdx];
  float speciesHead = uSpeciesHead[speciesIdx];

  // Backyard mown lawn (§60). A kept sward is short and even, so the mow irons
  // out the species' own tufting and flop before the height cut below. Views
  // 1–7 hold uLotActive at 0, so Wild stays meadow scrub everywhere else.
  float mow = uLotActive;
  vMowAmt = mow;
  vMowTone = mowTone(vec2(instanceX, instanceZ));
  speciesClump *= 1.0 - mow * 0.9;
  speciesLean = mix(speciesLean, 0.5, mow);
  if (uWildMode > 0.5 && speciesIdx == 0) {
    speciesClump *= uWildClumpBoost;
  }
  if (uWildMode > 1.5 && uWildMode < 2.5 && speciesIdx == 0) {
    speciesLean *= 1.22;
  }
  // Nullarbor bluebush — less flop, denser rounded hummocks.
  if (uWildMode > 2.5 && speciesIdx == 0) {
    speciesLean *= 0.38;
  }

  vec3 pos = position;
  pos.x *= aWidth;
  // Remap the shared aHeight draw (0.4..1.2) into a per-species range.
  // Fescue's 0.40..1.20 is identity by construction. Do NOT widen per-blade
  // randomness here — that is fuzz. Tufting comes from the spatial term below.
  float heightT = (aHeight - 0.4) / 0.8;
  float bladeHeight = heightLo + heightT * (heightHi - heightLo);
  // Spatial clump — neighbours agree (world XZ, not aRandom). Products of
  // sines leave a lattice of zeros that still reads as a checkerboard even
  // when rotated; use a SUM of incommensurate directional waves plus a
  // cheap value-noise layer so clumps are irregular blobs, not tiles.
  float tuftWave =
      0.45 * sin(instanceX * 0.95 + instanceZ * 0.42 + 1.7)
    + 0.32 * sin(instanceX * -0.61 + instanceZ * 1.13 + 0.4)
    + 0.23 * sin(instanceX * 1.37 + instanceZ * -0.88 + 2.6);
  // Value noise on ~4 wu cells — breaks residual periodicity of the waves.
  vec2 tuftCell = floor(vec2(instanceX, instanceZ) * 0.25);
  vec2 tuftF = fract(vec2(instanceX, instanceZ) * 0.25);
  tuftF = tuftF * tuftF * (3.0 - 2.0 * tuftF);
  float n00 = fract(sin(dot(tuftCell + vec2(0.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
  float n10 = fract(sin(dot(tuftCell + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
  float n01 = fract(sin(dot(tuftCell + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
  float n11 = fract(sin(dot(tuftCell + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
  float tuftNoise = mix(mix(n00, n10, tuftF.x), mix(n01, n11, tuftF.x), tuftF.y) * 2.0 - 1.0;
  float tuftPatch = tuftWave * 0.55 + tuftNoise * 0.45;
  float clumpAmt = speciesClump;
  if (uWildMode > 1.5 && uWildMode < 2.5 && speciesIdx == 0) {
    // Asymmetric clump — tall tufts yes, but never cull whole patches to zero.
    float tuftUp = max(0.0, tuftPatch) * clumpAmt * 1.45;
    float tuftDn = min(0.0, tuftPatch) * clumpAmt * 0.32;
    bladeHeight *= 1.0 + tuftUp + tuftDn;
  } else {
    bladeHeight *= 1.0 + clumpAmt * tuftPatch;
  }
  if (uWildMode > 1.5 && uWildMode < 2.5 && speciesIdx == 0) {
    // Per-blade draw — lodged short stalks beside tall plumes in the same clump.
    float bladeDraw = mix(0.52, 1.28, pow(aRandom, 0.78));
    bladeHeight *= bladeDraw;
    bladeHeight *= uWildHeightScale;
    vec2 wp = vec2(instanceX, instanceZ);
    vec2 ogCell = floor(wp * 0.11 + 2.3);
    vec2 ogF = fract(wp * 0.11 + 2.3);
    ogF = ogF * ogF * (3.0 - 2.0 * ogF);
    float og00 = fract(sin(dot(ogCell + vec2(0.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
    float og10 = fract(sin(dot(ogCell + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
    float og01 = fract(sin(dot(ogCell + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float og11 = fract(sin(dot(ogCell + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float ogN0 = mix(mix(og00, og10, ogF.x), mix(og01, og11, ogF.x), ogF.y);
    vec2 ogCell2 = floor(wp * 0.31 + 7.1);
    vec2 ogF2 = fract(wp * 0.31 + 7.1);
    ogF2 = ogF2 * ogF2 * (3.0 - 2.0 * ogF2);
    float og20 = fract(sin(dot(ogCell2 + vec2(0.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
    float og21 = fract(sin(dot(ogCell2 + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
    float og22 = fract(sin(dot(ogCell2 + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float og23 = fract(sin(dot(ogCell2 + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float ogN1 = mix(mix(og20, og21, ogF2.x), mix(og22, og23, ogF2.x), ogF2.y);
    vec2 ogCell3 = floor(wp * 0.68 + 13.7);
    vec2 ogF3 = fract(wp * 0.68 + 13.7);
    ogF3 = ogF3 * ogF3 * (3.0 - 2.0 * ogF3);
    float og30 = fract(sin(dot(ogCell3 + vec2(0.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
    float og31 = fract(sin(dot(ogCell3 + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
    float og32 = fract(sin(dot(ogCell3 + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float og33 = fract(sin(dot(ogCell3 + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float ogN2 = mix(mix(og30, og31, ogF3.x), mix(og32, og33, ogF3.x), ogF3.y);
    float overgrown = ogN0 * 0.46 + ogN1 * 0.34 + ogN2 * 0.20;
    bladeHeight *= 0.58 + overgrown * 0.78;
    // Neighbour blades in the same patch still disagree in height.
    float bladeJitter = aRandom * 6.28318 + instanceX * 0.17 + instanceZ * 0.23;
    bladeHeight *= 0.90 + sin(bladeJitter) * 0.14 + (aRandom - 0.5) * 0.12;
    bladeHeight = max(bladeHeight, heightLo + 0.06);
  }
  // Nullarbor — low rounded scrub (refs: ankle-to-knee bluebush).
  if (uWildMode > 2.5 && speciesIdx == 0) {
    bladeHeight *= uWildHeightScale;
    bladeHeight = max(bladeHeight, heightLo * 0.35 + 0.02);
  }

  // A mow cuts TO a height; it does not scale the draw. Collapse the species
  // range into a narrow band at uMowHeight, keeping just enough of heightT that
  // the sward is not a plateau. Scaling Wild's 0.10..1.15 instead would preserve
  // its 11:1 spread and still read as scrub, only shorter.
  bladeHeight = mix(bladeHeight, uMowHeight * (0.74 + 0.26 * heightT), mow);

  // Tiangong lab crop — even canopy (compress height + kill clump spread).
  if (uCylRadius > 0.0) {
    float meanH = mix(heightLo, heightHi, 0.58);
    bladeHeight = mix(bladeHeight, meanH, 0.78);
  }

  // Water edge raggedness (brief-water-swap.md). vWaterDepth is 0 wherever
  // uWaterLevel is off, so this is a no-op on Normandy and dry plots.
  // Cull threshold is shallow — Everglades pools are foot-deep; any real
  // water clears blades. Taper shortens survivors approaching the lip.
  float streamDepth = vWaterDepth;
  vec2 edgeCell = floor(vec2(instanceX, instanceZ) * 1.6);
  vec2 edgeF = fract(vec2(instanceX, instanceZ) * 1.6);
  edgeF = edgeF * edgeF * (3.0 - 2.0 * edgeF);
  float b00 = fract(sin(dot(edgeCell + vec2(0.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
  float b10 = fract(sin(dot(edgeCell + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
  float b01 = fract(sin(dot(edgeCell + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
  float b11 = fract(sin(dot(edgeCell + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
  float edgeNoise = mix(mix(b00, b10, edgeF.x), mix(b01, b11, edgeF.x), edgeF.y) * 2.0 - 1.0;
  float streamCullEdge = 0.04 + edgeNoise * 0.015;
  float bankTaper = 1.0 - smoothstep(0.0, streamCullEdge, streamDepth);
  bladeHeight *= mix(0.22, 1.0, bankTaper);
  pos.y *= bladeHeight;

  // uLeanScale: 1 = normal posture (other plots + Tiangong default).
  float L = aLean * speciesLean * uLeanScale;
  // Lab trays — upright uniform blades, not meadow flop.
  if (uCylRadius > 0.0) L *= 0.22;
  pos.x += sin(L * uv.y * 0.4) * aHeight * 0.25;
  pos.x += sin(L * pow(uv.y, 0.7)) * aHeight * 0.65;
  // Optional out-of-plane splay when lean is dialed up in the Scene panel.
  if (uLeanScale > 1.2) {
    float az = aRandom * 6.2832;
    pos.z += sin(L * pow(uv.y, 0.7)) * aHeight * 0.65 * sin(az);
  }

  // Scar only shortens; regrowth is maturity (cutAt → growT). mix keeps a
  // visible stub while hot even if the field tex has not refreshed yet.
  float cutH = uCutHeight;
  float growthFraction = mowIntensity > 0.01
    ? mix(maturity, cutH, mowIntensity)
    : maturity;

  // Cull blades in standing water — dry high ground keeps grass (islands).
  float edgeProx = smoothstep(0.0, streamCullEdge, streamDepth);
  float densKeep = step(edgeProx * 0.35, aRandom);
  float waterCull = step(streamDepth, streamCullEdge) * densKeep;

  // Sparse Wild cover — sown species are untouched. Nullarbor (uWildMode ≈ 3)
  // uses coarse bluebush hummocks with bare red earth between. Svalbard (≈ 1)
  // uses coarse tussock slumps on terrain peaks. Chernobyl (≈ 2) keeps full
  // cover — wildness comes from clump/height variation above. Sinai stays on
  // the fine multi-octave scrub path (mode 0).
  float wildKeep = 1.0;
  if (uWildCover < 0.999 && speciesIdx == 0) {
    vec2 wp = vec2(instanceX, instanceZ);
    if (uWildMode > 0.5 && uWildMode < 1.5) {
      float peakKeep = smoothstep(-0.06, 0.10, terrainH(wp));
      // Coarse clusters + mid/fine detail — dense tussock patches with larger
      // bare-snow pools between (refs: irregular clump spacing, not a grid).
      vec2 c0 = floor(wp * 0.048); vec2 f0 = fract(wp * 0.048);
      f0 = f0 * f0 * (3.0 - 2.0 * f0);
      float a00 = fract(sin(dot(c0, vec2(127.1, 311.7))) * 43758.5);
      float a10 = fract(sin(dot(c0 + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
      float a01 = fract(sin(dot(c0 + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
      float a11 = fract(sin(dot(c0 + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
      float n0 = mix(mix(a00, a10, f0.x), mix(a01, a11, f0.x), f0.y);
      vec2 c1 = floor(wp * 0.13 + 5.0); vec2 f1 = fract(wp * 0.13 + 5.0);
      f1 = f1 * f1 * (3.0 - 2.0 * f1);
      float b00n = fract(sin(dot(c1 + vec2(19.0, 7.0), vec2(127.1, 311.7))) * 43758.5);
      float b10n = fract(sin(dot(c1 + vec2(20.0, 7.0), vec2(127.1, 311.7))) * 43758.5);
      float b01n = fract(sin(dot(c1 + vec2(19.0, 8.0), vec2(127.1, 311.7))) * 43758.5);
      float b11n = fract(sin(dot(c1 + vec2(20.0, 8.0), vec2(127.1, 311.7))) * 43758.5);
      float n1 = mix(mix(b00n, b10n, f1.x), mix(b01n, b11n, f1.x), f1.y);
      vec2 c2 = floor(wp * 0.31 + 12.0); vec2 f2 = fract(wp * 0.31 + 12.0);
      f2 = f2 * f2 * (3.0 - 2.0 * f2);
      float d00 = fract(sin(dot(c2 + vec2(3.0, 41.0), vec2(127.1, 311.7))) * 43758.5);
      float d10 = fract(sin(dot(c2 + vec2(4.0, 41.0), vec2(127.1, 311.7))) * 43758.5);
      float d01 = fract(sin(dot(c2 + vec2(3.0, 42.0), vec2(127.1, 311.7))) * 43758.5);
      float d11 = fract(sin(dot(c2 + vec2(4.0, 42.0), vec2(127.1, 311.7))) * 43758.5);
      float n2 = mix(mix(d00, d10, f2.x), mix(d01, d11, f2.x), f2.y);
      float slump = n0 * 0.50 + n1 * 0.32 + n2 * 0.18;
      float thr = 1.0 - uWildCover;
      wildKeep = smoothstep(thr - 0.08, thr + 0.18, slump) * peakKeep;
      wildKeep = pow(wildKeep, 0.88);
    } else if (uWildMode > 2.5) {
      // Nullarbor bluebush — coarse irregular hummocks, bare earth between.
      // Same thr convention as other sparse modes (thr = 1 − cover). The prior
      // thr+0.04..thr+0.24 gate only kept the top ~5–10% of blades.
      vec2 warp = vec2(
        fract(sin(dot(wp * 0.09, vec2(12.9, 78.2))) * 43758.5),
        fract(sin(dot(wp * 0.09, vec2(39.1, 14.3))) * 43758.5)
      ) - 0.5;
      vec2 wq = wp + warp * 3.2;
      vec2 c0 = floor(wq * 0.052); vec2 f0 = fract(wq * 0.052);
      f0 = f0 * f0 * (3.0 - 2.0 * f0);
      float a00 = fract(sin(dot(c0, vec2(127.1, 311.7))) * 43758.5);
      float a10 = fract(sin(dot(c0 + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
      float a01 = fract(sin(dot(c0 + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
      float a11 = fract(sin(dot(c0 + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
      float n0 = mix(mix(a00, a10, f0.x), mix(a01, a11, f0.x), f0.y);
      vec2 c1 = floor(wq * 0.14 + 6.0); vec2 f1 = fract(wq * 0.14 + 6.0);
      f1 = f1 * f1 * (3.0 - 2.0 * f1);
      float b00n = fract(sin(dot(c1 + vec2(19.0, 7.0), vec2(127.1, 311.7))) * 43758.5);
      float b10n = fract(sin(dot(c1 + vec2(20.0, 7.0), vec2(127.1, 311.7))) * 43758.5);
      float b01n = fract(sin(dot(c1 + vec2(19.0, 8.0), vec2(127.1, 311.7))) * 43758.5);
      float b11n = fract(sin(dot(c1 + vec2(20.0, 8.0), vec2(127.1, 311.7))) * 43758.5);
      float n1 = mix(mix(b00n, b10n, f1.x), mix(b01n, b11n, f1.x), f1.y);
      float hummock = n0 * 0.68 + n1 * 0.32;
      float thr = 1.0 - uWildCover;
      wildKeep = smoothstep(thr - 0.04, thr + 0.10, hummock);
    } else {
    vec2 c0 = floor(wp * 0.11); vec2 f0 = fract(wp * 0.11);
    f0 = f0 * f0 * (3.0 - 2.0 * f0);
    float a00 = fract(sin(dot(c0, vec2(127.1, 311.7))) * 43758.5);
    float a10 = fract(sin(dot(c0 + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
    float a01 = fract(sin(dot(c0 + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float a11 = fract(sin(dot(c0 + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
    float n0 = mix(mix(a00, a10, f0.x), mix(a01, a11, f0.x), f0.y);
    vec2 c1 = floor(wp * 0.28); vec2 f1 = fract(wp * 0.28);
    f1 = f1 * f1 * (3.0 - 2.0 * f1);
    float b00n = fract(sin(dot(c1 + vec2(19.0, 7.0), vec2(127.1, 311.7))) * 43758.5);
    float b10n = fract(sin(dot(c1 + vec2(20.0, 7.0), vec2(127.1, 311.7))) * 43758.5);
    float b01n = fract(sin(dot(c1 + vec2(19.0, 8.0), vec2(127.1, 311.7))) * 43758.5);
    float b11n = fract(sin(dot(c1 + vec2(20.0, 8.0), vec2(127.1, 311.7))) * 43758.5);
    float n1 = mix(mix(b00n, b10n, f1.x), mix(b01n, b11n, f1.x), f1.y);
    vec2 c2 = floor(wp * 0.55); vec2 f2 = fract(wp * 0.55);
    f2 = f2 * f2 * (3.0 - 2.0 * f2);
    float d00 = fract(sin(dot(c2 + vec2(3.0, 41.0), vec2(127.1, 311.7))) * 43758.5);
    float d10 = fract(sin(dot(c2 + vec2(4.0, 41.0), vec2(127.1, 311.7))) * 43758.5);
    float d01 = fract(sin(dot(c2 + vec2(3.0, 42.0), vec2(127.1, 311.7))) * 43758.5);
    float d11 = fract(sin(dot(c2 + vec2(4.0, 42.0), vec2(127.1, 311.7))) * 43758.5);
    float n2 = mix(mix(d00, d10, f2.x), mix(d01, d11, f2.x), f2.y);
    float coverN = n0 * 0.55 + n1 * 0.30 + n2 * 0.15;
    float thr = 1.0 - uWildCover;
    wildKeep = smoothstep(thr - 0.05, thr + 0.12, coverN);
    }
  }

  // Collapse when the species height range is zero (Clover) — data-driven
  // analog of the old notClover gate. Also carries the water cull above,
  // since collapse is what actually zeroes transformed/effectiveScale.
  // Tray gaps: visual cull only — cells stay playable.
  float collapse = step(0.0001, heightHi) * waterCull * wildKeep * trayKeep(vec2(instanceX, instanceZ), aCylTheta) * cylTubeKeep(vec2(instanceX, instanceZ));
  float effectiveHeightScale = growthFraction * collapse;

  pos.y = min(pos.y, bladeHeight * growthFraction);
  float effectiveScale = effectiveHeightScale;
  vMow = max(1.0 - maturity, mowIntensity);
  vBladeHeight = bladeHeight;

  // Gold ripens on the shared ribbon; the ear itself is wheat.js (a 1.5px
  // blade cannot carry a readable head at this camera).
  vEar = 0.0;
  if (speciesHead > 0.5) {
    vEar = smoothstep(0.48, 0.88, growthFraction * (1.0 - mow));
  }

  vec3 transformed = pos;
  transformed *= collapse;

  float windUvY = mowIntensity > 0.01 ? min(uv.y, effectiveHeightScale) : uv.y;
  float windStrength = pow(windUvY, 2.0);

  vec4 trailSample = uTrailActive > 0.5 ? texture2D(uTrail, fieldUV) : vec4(0.0);
  float trailIntensity = trailSample.b;
  vec2 trailDir = trailSample.rg * 2.0 - 1.0;

  // Scale lateral bend by blade height — push was tuned for ~1u meadow blades;
  // on the mown sward (~0.34u) the same offset turns FrontSide ribbons
  // edge-on and they vanish under the cursor. uMowTrailScale is 1.0 off plot 0.
  float push = trailIntensity * windStrength * uTrailStrengthX * 2.5 * effectiveScale * bladeHeight * uMowTrailScale;
  transformed.x += trailDir.x * push;
  transformed.z += trailDir.y * push;

  float t = uTime;
  float rPhase = aRandom * 6.2832;

  float gustDispX = 0.0;
  float gustDispZ = 0.0;
  if (uGustBlend > 0.001 && abs(uGustStrength) > 0.001) {
    float projectedPos = instanceX * uGustDirX + instanceZ * uGustDirZ;
    float distFromFront = projectedPos - uGustFrontX;

    float lead = 1.0 - smoothstep(-15.0, 0.0, distFromFront);
    float trailEdge = smoothstep(-uGustWidth, -uGustWidth * 0.5, distFromFront);
    float inGust = lead * trailEdge * uGustBlend;

    float freqVar = 0.7 + aHeight * 0.5 + aRandom * 0.3;

    float scroll = instanceX * uGustDirX + instanceZ * uGustDirZ;
    float cross = -instanceZ * uGustDirX + instanceX * uGustDirZ;

    float patchA = sin(scroll * 0.09 + rPhase * 0.2) * sin(cross * 0.07 + rPhase * 0.3 + 1.4);
    float baseLean = 0.9 + patchA * 0.3;
    float baseDisp = baseLean * uGustStrength;

    float turbAmp = uGustStrength * 0.15;
    float turb = sin(scroll * 0.19 + t * 1.2 * freqVar + rPhase) * 0.6
               + sin(cross * 0.14 + t * 0.8 * freqVar + rPhase * 0.7 + 2.1) * 0.4;
    float turbDisp = turb * turbAmp;

    float crossDisp = sin(cross * 0.11 + t * 0.6 + rPhase * 0.5 + 1.8)
                    * uGustStrength * 0.12;

    gustDispX = inGust * (baseDisp + turbDisp) * windStrength * aHeight * effectiveScale;
    gustDispZ = inGust * crossDisp * windStrength * aHeight * effectiveScale;
  }

  float px = instanceX * 0.0613 + instanceZ * 0.0421;
  float ambientFreq = 0.4 + aHeight * 0.4 + aRandom * 0.2;
  float ambientX = sin(px + rPhase * 0.5 + t * 1.4 * ambientFreq) * 0.10
                 + sin(px * 1.4 + rPhase + t * 0.85 * ambientFreq + 1.4) * 0.05;

  float ambientScroll = instanceX * uAmbientDirX + instanceZ * uAmbientDirZ;
  float ambientCross = -instanceZ * uAmbientDirX + instanceX * uAmbientDirZ;
  float ambientPatch = sin(ambientScroll * 0.07 + rPhase * 0.15)
                     * sin(ambientCross * 0.05 + rPhase * 0.22 + 2.1);
  float ambientLean = uAmbientStrength * (1.0 + ambientPatch * 0.25);
  float ambientBreeze = ambientLean
                      * (0.85 + sin(ambientScroll * 0.04 + t * 0.22 + rPhase * 0.3) * 0.15);

  // Gust displacement — rotates with gust direction
  // Ambient displacement — always in fixed ambient direction, independent of gust.
  // ambientX must be gated by strength (was leaking idle sway at strength 0).
  float ambWindX = (ambientBreeze + ambientX * uAmbientStrength)
                 * windStrength * aHeight * effectiveScale;
  // Tiangong is vacuum — no air motion at all.
  if (uCylRadius > 0.0) {
    gustDispX = 0.0;
    gustDispZ = 0.0;
    ambWindX = 0.0;
  }

  // Optional surface-align on the cylinder wall (dev toggle).
  // Continuous frame — never hard-flip N/T (that twitched along the trough
  // as blades spun through N.y=0 / T.y=0). N = (−sin, |cos|) matches the
  // old lower-half heightfield and keeps tips screen-up on the upper arc.
  vec4 localPos = vec4(transformed, 1.0);
  vec3 worldPos3;
  if (uCylRadius > 0.0) {
    float fieldCenterX = uFieldMinX + 0.5 / uFieldInvW;
    float th = aCylTheta + uCylSpin;
    float R = uCylRadius;
    float sTh = sin(th);
    float cTh = cos(th);
    float acTh = abs(cTh);
    vec2 foot = vec2(
      fieldCenterX + R * sTh,
      uCylAxisY - R * cTh
    );
    // Unit: s² + |c|² = 1. T ⟂ N and continuous in θ.
    vec2 N = vec2(-sTh, acTh);
    vec2 T = vec2(acTh, sTh);
    vec2 blade = vec2(localPos.x, localPos.y);
    if (uAlignToTerrain > 0.5) {
      float px = blade.x;
      float py = blade.y;
      blade.x = T.x * px + N.x * py;
      blade.y = T.y * px + N.y * py;
    }
    worldPos3 = vec3(foot.x + blade.x, foot.y + blade.y, instanceZ + localPos.z);
  } else {
    if (!haveBed) bedH = terrainH(vec2(instanceX, instanceZ));
    vec4 wp = instanceMatrix * localPos;
    wp.y += bedH;
    worldPos3 = wp.xyz;
  }
  worldPos3.x += gustDispX * uGustDirX - gustDispZ * uGustDirZ;
  worldPos3.z += gustDispX * uGustDirZ + gustDispZ * uGustDirX;
  worldPos3.x += ambWindX * uAmbientDirX;
  worldPos3.z += ambWindX * uAmbientDirZ;

  // Mow lay — the geometry half of the cross-hatch, and what keeps a band
  // reading at this camera's grazing angle where a flat tone would not. Static,
  // and added after wind so a gust rides over the lay instead of replacing it.
  if (mow > 0.5) {
    vec2 lay = mowLayDir(vec2(instanceX, instanceZ));
    float layAmt = uMowLay * windStrength * bladeHeight * effectiveScale;
    worldPos3.x += lay.x * layAmt;
    worldPos3.z += lay.y * layAmt;
  }

  // Rain impact tremor — independent per-blade raindrop hits
  // Each blade has its own tick schedule; ~15% of ticks fire as a hit
  if (uHazeDensity > 0.001) {
    float tickRate  = 5.0;
    float tickPhase = t * tickRate + rPhase * 3.0;
    float tickFloor = floor(tickPhase);
    float tickFrac  = fract(tickPhase);
    float tickRand  = fract(sin(tickFloor * 127.1 + aRandom * 311.7) * 43758.5);
    float isHit     = step(0.90, tickRand); // ~10% hit rate — mostly still, occasional tap
    // gradual lean-in, full decay within one tick so no carry-over to next
    float impact    = isHit * exp(-tickFrac * 2.5) * (1.0 - exp(-tickFrac * 4.0));
    float impactAngle = aRandom * 6.2832;
    float impactDisp  = impact * uHazeDensity * 0.38 * aHeight * windStrength;
    worldPos3.x += impactDisp * cos(impactAngle);
    worldPos3.z += impactDisp * sin(impactAngle);
  }

  vec4 worldPos = vec4(worldPos3, 1.0);

  vWorldPos = worldPos.xyz;

  // Strip spill on Tiangong — Kajiya-Kay fibre term. Rebuild blade axis;
  // vWorldNormal is only a vec2 lean bearing.
  if (uCylRadius > 0.0 && uStripLit > 0.5) {
    vec3 bladeAxis = vec3(0.0, 1.0, 0.0);
    if (uAlignToTerrain > 0.5) {
      float th = aCylTheta + uCylSpin;
      bladeAxis = vec3(-sin(th), abs(cos(th)), 0.0);
    }
    vStripLight = stripLightHair(worldPos3, bladeAxis);
  }

  vCursorBend = pow(trailIntensity, 3.5);

  gl_Position = projectionMatrix * modelViewMatrix * worldPos;
}
`;
