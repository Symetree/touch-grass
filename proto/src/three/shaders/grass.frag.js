import { SPECIES_LOOK_COUNT } from '../speciesLook.js'
import { TERRAIN_GLSL } from '../terrain.js'
import { STRIP_ANIM_GLSL } from '../../game/tiangong.js'

// Grass fragment shader.
//
// LOCK: the uniform palette (uBaseColor… / bent / weather snapshots) IS the
// Fescue baseline look. Geometry is the shared ribbon. Do not retune those
// uniforms to "improve" grass — change only per-species tints below, in
// speciesLook.js. Species without a LOOK_BY_KEY row carry identity factors.
export const grassFragmentShader = /* glsl */`
#define SPECIES_COUNT ${SPECIES_LOOK_COUNT}

${TERRAIN_GLSL}

uniform float uTime;
uniform vec3 uBaseColor;
uniform vec3 uMidColor;
uniform vec3 uTipPale;
uniform vec3 uTipBright;
uniform vec3 uSpecColor;
uniform vec2 uSunDir;
uniform float uLightMin;
uniform float uAOMin;
uniform float uCutHeight;
uniform vec3 uBentBase;
uniform vec3 uBentMid;
uniform vec3 uBentTipLo;
uniform vec3 uBentTipHi;
uniform float uFieldMinZ;
uniform float uFieldMaxZ;
uniform vec3 uHazeColor;
uniform float uHazeDensity;
uniform vec3  uRainFogColor;
uniform float uRainFogStrength;
uniform float uPerfMode;
uniform float uNoHaze;
uniform float uSpeciesGloss[SPECIES_COUNT];
uniform float uSpeciesHead[SPECIES_COUNT];
uniform vec3 uSpeciesTintMul[SPECIES_COUNT];
uniform vec3 uSpeciesTintAdd[SPECIES_COUNT];
// Mown backyard lawn (§60) — LAWN_MOW_TINT in speciesLook.js.
uniform vec3 uLawnTintMul;
uniform vec3 uLawnTintAdd;
// Plot-specific Wild tint (Svalbard view 4, Chernobyl view 6).
uniform float uWildMode;
uniform vec3 uWildPlotTintMul;
uniform vec3 uWildPlotTintAdd;
uniform vec3 uWildPatchBrownMul;
uniform vec3 uWildPatchBrownAdd;
uniform vec3 uWildPatchGreenMul;
uniform vec3 uWildPatchGreenAdd;
uniform float uEarthDayFacing;
${STRIP_ANIM_GLSL}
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

// Species tint — multiplies whatever weather/TOD already lerped onto the
// Fescue baseline, so night/rain still read correctly on every species.
// Identity (mul 1,1,1 / add 0,0,0) is a no-op through clamp(), which is how
// the fifteen non-Wild/Ryegrass species stay pixel-identical to before.
vec3 applyTint(vec3 c, vec3 mulF, vec3 addF) {
  return clamp(c * mulF + addF, 0.0, 1.0);
}

float wildPatchNoise(vec2 xz, float scale, vec2 seed) {
  vec2 cell = floor(xz * scale + seed);
  vec2 f = fract(xz * scale + seed);
  f = f * f * (3.0 - 2.0 * f);
  float n00 = fract(sin(dot(cell + vec2(0.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
  float n10 = fract(sin(dot(cell + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5);
  float n01 = fract(sin(dot(cell + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
  float n11 = fract(sin(dot(cell + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5);
  return mix(mix(n00, n10, f.x), mix(n01, n11, f.x), f.y);
}

void main() {
  float randVar = (vRandom - 0.5) * 2.0 * (10.0 / 255.0);
  // Tiangong lab crop — flatten per-blade colour noise for an even sward.
  if (uCylRadius > 0.0) randVar *= 0.12;

  vec3 baseColor = uBaseColor + vec3(randVar);
  vec3 midColor  = uMidColor;
  vec3 tipPale = uTipPale;
  vec3 tipBright = uTipBright;
  vec3 bentBase = uBentBase;
  vec3 bentMid = uBentMid;
  vec3 bentTipLo = uBentTipLo;
  vec3 bentTipHi = uBentTipHi;

  int speciesIdx = int(clamp(vSpecies, 0.0, float(SPECIES_COUNT) - 1.0));
  vec3 speciesTintMul = uSpeciesTintMul[speciesIdx];
  vec3 speciesTintAdd = uSpeciesTintAdd[speciesIdx];
  float speciesGloss = uSpeciesGloss[speciesIdx];
  float speciesHead = uSpeciesHead[speciesIdx];

  // The mow REPLACES the species tint rather than compounding with it: Wild's
  // olive is exactly what makes a meadow read dry, and a kept lawn is the
  // opposite. vMowAmt is 0 on every plot but the backyard, so this is a no-op
  // there and Wild scrub is untouched.
  vec3 tintMul = mix(speciesTintMul, uLawnTintMul, vMowAmt);
  vec3 tintAdd = mix(speciesTintAdd, uLawnTintAdd, vMowAmt);
  // Wheat golds as it fills. Young blades still carry a little of the table
  // tint so an immature stand reads yellow-green, not Fescue.
  if (speciesHead > 0.5) {
    const float youngGold = 0.28;
    tintMul = mix(mix(vec3(1.0), speciesTintMul, youngGold), speciesTintMul, vEar);
    tintAdd = mix(mix(vec3(0.0), speciesTintAdd, youngGold), speciesTintAdd, vEar);
    tintMul = mix(tintMul, uLawnTintMul, vMowAmt);
    tintAdd = mix(tintAdd, uLawnTintAdd, vMowAmt);
  }
  if (speciesIdx == 0 && uWildMode > 0.5) {
    tintMul = uWildPlotTintMul;
    tintAdd = uWildPlotTintAdd;
    // Chernobyl — rust default with brown clumps and dark-green pockets.
    if (uWildMode > 1.5 && uWildMode < 2.5) {
      vec2 patchXZ = vWorldPos.xz;
      float patchCoarse = wildPatchNoise(patchXZ, 0.085, vec2(1.7, 4.3));
      float patchFine = wildPatchNoise(patchXZ, 0.21, vec2(9.1, 2.6));
      float patchMix = patchCoarse * 0.72 + patchFine * 0.28;
      float brownW = smoothstep(0.50, 0.62, patchMix) * (1.0 - smoothstep(0.72, 0.84, patchMix));
      float greenW = smoothstep(0.76, 0.88, patchMix);
      greenW *= 0.55 + (1.0 - vUv.y) * 0.45;
      tintMul = mix(tintMul, uWildPatchBrownMul, brownW);
      tintAdd = mix(tintAdd, uWildPatchBrownAdd, brownW);
      tintMul = mix(tintMul, uWildPatchGreenMul, greenW);
      tintAdd = mix(tintAdd, uWildPatchGreenAdd, greenW);
    }
    // Nullarbor — slight dusty lift at the very tip only (saltbush frost, not
    // white). Extra silver from mid-blade was stacking on pale tip colors.
    if (uWildMode > 2.5) {
      float tipW = smoothstep(0.78, 0.98, vUv.y);
      tintMul = mix(tintMul, vec3(0.96, 0.95, 0.90), tipW * 0.18);
      tintAdd = mix(tintAdd, vec3(0.012, 0.010, 0.006), tipW * 0.18);
    }
  }
  // Tiangong — even crop tint; slight cool shift, not teal.
  if (uCylRadius > 0.0) {
    tintMul = vec3(0.96, 1.04, 0.98);
    tintAdd = vec3(-0.01, 0.012, 0.008);
    speciesGloss = mix(speciesGloss, 0.85, 0.5);
  }

  baseColor = applyTint(baseColor, tintMul, tintAdd);
  midColor = applyTint(midColor, tintMul, tintAdd);
  tipPale = applyTint(tipPale, tintMul, tintAdd);
  tipBright = applyTint(tipBright, tintMul, tintAdd);
  bentBase = applyTint(bentBase, tintMul, tintAdd);
  bentMid = applyTint(bentMid, tintMul, tintAdd);
  bentTipLo = applyTint(bentTipLo, tintMul, tintAdd);
  bentTipHi = applyTint(bentTipHi, tintMul, tintAdd);

  vec3 tipColor = mix(tipPale, tipBright, smoothstep(0.70, 1.0, vUv.y));

  vec3 col = baseColor;
  col = mix(col, midColor, smoothstep(0.35, 0.50, vUv.y));
  col = mix(col, tipColor, smoothstep(0.70, 0.85, vUv.y));

  vec3 bentCol = bentBase;
  bentCol = mix(bentCol, bentMid, smoothstep(0.35, 0.50, vUv.y));
  bentCol = mix(bentCol, bentTipLo, smoothstep(0.70, 0.85, vUv.y));
  bentCol = mix(bentCol, bentTipHi, smoothstep(0.85, 1.00, vUv.y));

  // depthT → 1 near camera, 0 at back of field (same as rain fog below).
  float depthT = clamp((vWorldPos.z - uFieldMinZ) / (uFieldMaxZ - uFieldMinZ), 0.0, 1.0);
  float farT = 1.0 - depthT;

  float cursorBendAmt = pow(clamp(vCursorBend, 0.0, 1.0), 1.4);
  // Mown backyard: near — light bent (short blades); far — darker hover so the
  // stroke reads through haze (vMowAmt is 0 on every other plot).
  bentCol = mix(bentCol, col, vMowAmt * mix(0.35, 0.0, farT));
  float bentBlend = cursorBendAmt * (1.0 - uPerfMode)
    * mix(1.0, mix(0.65, 1.0, farT), vMowAmt);
  col = mix(col, bentCol, bentBlend);
  col *= mix(1.0, 0.52, mix(0.35, 1.0, farT) * cursorBendAmt * vMowAmt * (1.0 - uPerfMode));

  float ao = smoothstep(0.0, 0.25, vUv.y);
  col *= (uAOMin + (1.0 - uAOMin) * ao);

  float sunDot = dot(normalize(vWorldNormal), uSunDir);
  // uLightMin is an ambient floor — never let signed sunDot pull below it
  // (dusk↔day was flashing black while sun swung and lightMin dipped).
  float light = uLightMin + (1.0 - uLightMin) * max(sunDot, 0.0);
  col *= light;

  float specular = pow(max(0.0, vUv.y - 0.85) / 0.15, 2.0) * 0.4;
  specular *= 1.0 - cursorBendAmt * 0.9;
  specular *= speciesGloss;
  col += uSpecColor * specular * (1.0 - uPerfMode);

  // Cross-hatch band tone — per blade, not per fragment, so a band boundary
  // never cuts a single blade in half. 1.0 off the backyard. Before the haze so
  // the far field's bands wash out with everything else.
  col *= vMowTone;

  // Nullarbor far: 2-seg LOD blades are a few pixels, so pale tips + spec
  // read as frost. Pull toward sunlit dusty mid so the distant band stays olive.
  if (uWildMode > 2.5) {
    vec3 farBody = mix(baseColor, midColor, 0.55) * light;
    col = mix(col, farBody, farT * 0.62);
  }

  float hazeMix = uPerfMode > 0.5
    ? clamp(0.35 + depthT * 0.40, 0.0, 1.0)
    : clamp((0.55 - uHazeDensity * 0.30) + depthT * (0.45 - uHazeDensity * 0.10), 0.0, 1.0);
  // Tiangong is airless — no atmospheric perspective (far stays as crisp as near).
  if (uNoHaze > 0.5) hazeMix = 1.0;
  // Nullarbor: keep more of the dusty sage at distance (not a pale sky wash).
  if (uWildMode > 2.5) {
    hazeMix = mix(max(hazeMix, 0.78), 1.0, depthT);
  }
  col = mix(uHazeColor, col, hazeMix);

  // Rain fog: bleaches far field to grey-white veil (depthT=0 is far)
  float rainFog = uRainFogStrength * pow(clamp(1.0 - depthT, 0.0, 1.0), 1.8)
                * (1.0 - uPerfMode);
  col = mix(col, uRainFogColor, rainFog);

  float cutAmt = clamp((vMow - 0.35) * (1.0 / 0.2), 0.0, 1.0);
  if (cutAmt > 0.001) {
    float nightCut = smoothstep(0.52, 0.34, uLightMin);
    col *= mix(1.0, mix(1.0, 1.12, nightCut), cutAmt);
    float atTop = smoothstep(uCutHeight * 0.85, uCutHeight, vUv.y * vBladeHeight);
    col = mix(col, col * mix(1.35, 1.48, nightCut), atTop * 0.6 * cutAmt);
  }

  // Wet base of blades that dip into standing water. Depth from vertex
  // (no per-fragment terrainH — Everglades noise is expensive).
  float waterDepthHere = vWaterDepth;
  if (waterDepthHere > 0.001) {
    float waterY = uWaterLevel;
    float submerged = smoothstep(waterY + 0.03, waterY - 0.06, vWorldPos.y);
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 wetColor = mix(col, vec3(luma), 0.6) * 0.55;
    col = mix(col, wetColor, submerged);
    float lineBand = 1.0 - smoothstep(0.0, 0.05, abs(vWorldPos.y - waterY));
    col += vec3(0.75, 0.9, 1.0) * lineBand * 0.35;
  }

  // Tiangong: porthole key — darker deep in the tube, brighter near openZ.
  // Scaled by Earth day-side facing the window (Earthshine).
  if (uCylRadius > 0.0) {
    float winLit = 1.0 - smoothstep(uCylOpenZ + 2.0, uCylOpenZ + 34.0, vWorldPos.z);
    float dayF = clamp(uEarthDayFacing, 0.0, 1.0);
    float nightAmt = 1.0 - dayF;
    float brightHi = mix(0.42, 1.14, dayF);
    float brightLo = mix(0.18, 0.52, dayF);
    col *= mix(brightLo, brightHi, winLit);
    vec3 earthShine = vec3(0.88, 0.96, 1.04);
    col = mix(col, col * earthShine + vec3(0.01, 0.02, 0.03) * winLit, winLit * 0.4 * dayF);
    // Night Earthshine — cooler lab tone (milder crush than before).
    col *= mix(vec3(1.0), vec3(0.62, 0.78, 1.0), nightAmt * 0.65);
  }

  // Artificial strip lights — AFTER Earthshine so night-facing beds stay lit.
  // Day breathe / night bright (shared stripPulse; no extend blink).
  float stripGain = (uCylRadius > 0.0)
    ? stripPulse(clamp(uEarthDayFacing, 0.0, 1.0))
    : 1.0;
  col += vStripLight * stripGain;

  gl_FragColor = vec4(col, 1.0);
}
`;
