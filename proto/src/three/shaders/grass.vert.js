// Grass vertex shader. Shape is the locked Fescue ribbon for every species
// except Clover (index 3), which scales to zero here — clover.vert draws it.
export const grassVertexShader = /* glsl */`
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

attribute float aHeight;
attribute float aWidth;
attribute float aLean;
attribute float aRandom;

varying vec2 vUv;
varying float vRandom;
varying vec2 vWorldNormal;
varying float vCursorBend;
varying float vMow;
varying float vBladeHeight;
varying vec3 vWorldPos;
varying float vSpecies;

void main() {
  vUv = uv;
  vRandom = aRandom;
  vWorldNormal = vec2(cos(aLean), sin(aLean));

  vec3 pos = position;
  pos.x *= aWidth;
  pos.y *= aHeight;

  pos.x += sin(aLean * uv.y * 0.4) * aHeight * 0.25;
  pos.x += sin(aLean * pow(uv.y, 0.7)) * aHeight * 0.65;

  float instanceX = instanceMatrix[3][0];
  float instanceZ = instanceMatrix[3][2];

  vec2 fieldUV = vec2(
    (instanceX - uFieldMinX) * uFieldInvW,
    (instanceZ - uFieldMinZ) * uFieldInvD
  );
  // core.js owns regrowth: R is maturityFrac(f, i, now) (0..1, per-species
  // growth rate already folded in), B is the dock flag — docked ground
  // grows nothing regardless of what R says (§47).
  // G is species index — Wild tint in frag; Clover (3) is drawn by clover.vert.
  // Continuous mow scar (uMowMap) drives cut height so strokes match the trail
  // brush; when the scar fades, maturity takes over for regrowth.
  vec4 fieldSample = texture2D(uField, fieldUV);
  float maturity = fieldSample.r * (1.0 - fieldSample.b);
  vSpecies = floor(fieldSample.g * 255.0 + 0.5);
  float mowIntensity = uMowActive > 0.5 ? texture2D(uMowMap, fieldUV).r : 0.0;
  // Scar only shortens; regrowth is maturity (cutAt → growT). mix keeps a
  // visible stub while hot even if the field tex has not refreshed yet.
  float cutH = uCutHeight;
  float effectiveHeightScale = mowIntensity > 0.01
    ? mix(maturity, cutH, mowIntensity)
    : maturity;

  // Clover cells: collapse the ribbon so only the trefoil mesh is visible.
  float notClover = step(0.5, abs(vSpecies - 3.0));
  effectiveHeightScale *= notClover;

  pos.y = min(pos.y, aHeight * effectiveHeightScale);
  float effectiveScale = effectiveHeightScale;
  vMow = max(1.0 - maturity, mowIntensity);
  vBladeHeight = aHeight;

  vec3 transformed = pos;
  transformed *= notClover;

  float windUvY = mowIntensity > 0.01 ? min(uv.y, effectiveHeightScale) : uv.y;
  float windStrength = pow(windUvY, 2.0);

  vec4 trailSample = uTrailActive > 0.5 ? texture2D(uTrail, fieldUV) : vec4(0.0);
  float trailIntensity = trailSample.b;
  vec2 trailDir = trailSample.rg * 2.0 - 1.0;

  float push = trailIntensity * windStrength * uTrailStrengthX * 2.5 * effectiveScale;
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
  // Ambient displacement — always in fixed ambient direction, independent of gust
  float ambWindX = (ambientBreeze + ambientX) * windStrength * aHeight * effectiveScale;

  vec4 worldPos = instanceMatrix * vec4(transformed, 1.0);
  worldPos.x += gustDispX * uGustDirX - gustDispZ * uGustDirZ;
  worldPos.z += gustDispX * uGustDirZ + gustDispZ * uGustDirX;
  worldPos.x += ambWindX * uAmbientDirX;
  worldPos.z += ambWindX * uAmbientDirZ;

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
    worldPos.x += impactDisp * cos(impactAngle);
    worldPos.z += impactDisp * sin(impactAngle);
  }

  vWorldPos = worldPos.xyz;

  vCursorBend = pow(trailIntensity, 3.5);

  gl_Position = projectionMatrix * modelViewMatrix * worldPos;
}
`;
