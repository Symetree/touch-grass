import { TERRAIN_GLSL } from '../terrain.js'
import { LOT_GLSL } from '../../game/lot.js'

// Sunwheat ear + straw. Species 4 only — other cells scale to zero.
export const wheatVertexShader = /* glsl */`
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
uniform float uLeanScale;

attribute float aRandom;
attribute float aScale;
attribute float aPart;

varying vec2 vUv;
varying float vRandom;
varying vec2 vWorldNormal;
varying float vCursorBend;
varying float vMow;
varying vec3 vWorldPos;
varying float vPart;
varying float vRipe;

void main() {
  float instanceX = instanceMatrix[3][0];
  float instanceZ = instanceMatrix[3][2];

  float bedH = 0.0;
  bool haveBed = false;
  if (uWaterLevel > 0.0 || uReflectionPass > 0.5) {
    bedH = terrainH(vec2(instanceX, instanceZ));
    haveBed = true;
  }
  if (uReflectionPass > 0.5) {
    float above = bedH - uWaterLevel;
    if (above > uReflectReach) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
  }

  vUv = uv;
  vRandom = aRandom;
  vPart = aPart;
  vWorldNormal = vec2(1.0, 0.0);

  vec2 fieldUV = vec2(
    (instanceX - uFieldMinX) * uFieldInvW,
    (instanceZ - uFieldMinZ) * uFieldInvD
  );
  vec4 fieldSample = texture2D(uField, fieldUV);
  float maturity = fieldSample.r * (1.0 - fieldSample.b);
  float species = floor(fieldSample.g * 255.0 + 0.5);
  if (uSowActive > 0.5) {
    vec4 sowSample = texture2D(uSowMap, fieldUV);
    if (sowSample.r > 0.5) {
      species = floor(sowSample.g * 255.0 + 0.5);
    }
  }
  float mowIntensity = uMowActive > 0.5 ? texture2D(uMowMap, fieldUV).r : 0.0;
  vMow = max(1.0 - maturity, mowIntensity);

  float isWheat = 1.0 - step(0.5, abs(species - 4.0));
  // Ear grows out from the tip over heading; gold comes later (vRipe).
  float headAmt = smoothstep(0.28, 0.68, maturity) * (1.0 - mowIntensity) * (1.0 - uLotActive);
  vRipe = smoothstep(0.42, 0.90, maturity);
  float live = isWheat;
  if (uCylRadius > 0.0) live = 0.0;

  float streamDepth = 0.0;
  if (uWaterLevel > 0.0) {
    if (!haveBed) { bedH = terrainH(vec2(instanceX, instanceZ)); haveBed = true; }
    streamDepth = min(0.8, max(0.0, uWaterLevel - bedH));
    if (streamDepth > 0.06 && uReflectionPass < 0.5) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
  }
  live *= step(streamDepth, 0.04);

  float plantScale = aScale * mix(0.88, 1.04, headAmt);
  vec3 pos = position;
  pos *= plantScale;
  // Culm rises with heading; the hex elongates from the stem tip so the
  // ear does not pop on at full size.
  if (aPart > 0.5) {
    float y0 = 1.62 * plantScale;
    pos.y = y0 + (pos.y - y0) * headAmt;
    pos.x *= headAmt;
    pos.z *= headAmt;
  } else {
    pos *= smoothstep(0.0, 0.18, headAmt);
  }
  pos *= live;

  // Same lean as the grass ribbon (aLean draw × sunwheat 0.40). Wind/gust/
  // trail below then push the tip the same way the sward goes.
  float aLean = -0.25 + aRandom * 0.7;
  float L = aLean * 0.40 * uLeanScale;
  if (uCylRadius > 0.0) L *= 0.22;
  float along = clamp(position.y / 2.42, 0.0, 1.0);
  pos.x += sin(L * along * 0.4) * plantScale * 0.25;
  pos.x += sin(L * pow(along, 0.7)) * plantScale * 0.65;

  vec3 transformed = pos;

  float windMask = pow(clamp(position.y / 2.42, 0.0, 1.0), 1.6) * live;
  if (aPart > 0.5) windMask = live;

  vec4 trailSample = uTrailActive > 0.5 ? texture2D(uTrail, fieldUV) : vec4(0.0);
  float trailIntensity = trailSample.b;
  vec2 trailDir = trailSample.rg * 2.0 - 1.0;
  float push = trailIntensity * windMask * uTrailStrengthX * 1.6 * live;
  transformed.x += trailDir.x * push;
  transformed.z += trailDir.y * push;

  float t = uTime;
  float rPhase = aRandom * 6.2832;
  float heightProxy = max(plantScale * 0.9, 0.2);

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
  if (uCylRadius > 0.0) {
    gustDispX = 0.0;
    gustDispZ = 0.0;
    ambWind = 0.0;
  }

  vec4 worldPos = instanceMatrix * vec4(transformed, 1.0);
  if (!haveBed) bedH = terrainH(vec2(instanceX, instanceZ));
  worldPos.y += bedH;
  worldPos.x += gustDispX * uGustDirX - gustDispZ * uGustDirZ;
  worldPos.z += gustDispX * uGustDirZ + gustDispZ * uGustDirX;
  worldPos.x += ambWind * uAmbientDirX;
  worldPos.z += ambWind * uAmbientDirZ;

  vWorldNormal = vec2(cos(aLean), sin(aLean));

  vWorldPos = worldPos.xyz;
  vCursorBend = pow(trailIntensity, 3.5);
  gl_Position = projectionMatrix * modelViewMatrix * worldPos;
}
`;
