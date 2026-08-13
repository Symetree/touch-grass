// Sunwheat — thin stalk (aPart 0) + one hex ear (aPart 1). Zigzag is a
// painted two-rank, not geometry.
export const wheatFragmentShader = /* glsl */`
uniform vec3 uBaseColor;
uniform vec3 uMidColor;
uniform vec3 uTipPale;
uniform vec3 uTipBright;
uniform vec2 uSunDir;
uniform float uLightMin;
uniform float uAOMin;
uniform vec3 uBentBase;
uniform vec3 uBentMid;
uniform float uFieldMinZ;
uniform float uFieldMaxZ;
uniform vec3 uHazeColor;
uniform float uHazeDensity;
uniform vec3  uRainFogColor;
uniform float uRainFogStrength;
uniform float uPerfMode;
uniform float uNoHaze;

varying vec2 vUv;
varying float vRandom;
varying vec2 vWorldNormal;
varying float vCursorBend;
varying float vMow;
varying vec3 vWorldPos;
varying float vPart;
varying float vRipe;

void main() {
  // Elongated hex: pointed ends, flat middle (icon).
  if (vPart > 0.5) {
    float ty = vUv.y;
    float halfW = ty < 0.20 ? ty / 0.20
                : ty > 0.80 ? (1.0 - ty) / 0.20
                : 1.0;
    if (abs(vUv.x) > halfW) discard;
  }

  float randVar = (vRandom - 0.5) * 2.0 * (8.0 / 255.0);
  // Stem stays ochre. Ear goes grass-green → gold (never through straw).
  vec3 straw = clamp(uBaseColor * vec3(1.76, 0.60, 0.12) + vec3(0.28, 0.08, -0.05) + randVar, 0.0, 1.0);
  vec3 tip = mix(uTipPale, uTipBright, 0.55);
  vec3 husk = clamp(tip * vec3(1.48, 0.68, 0.16) + vec3(0.22, 0.06, -0.06) + randVar, 0.0, 1.0);
  vec3 zipCol = clamp(uTipBright * vec3(1.48, 0.68, 0.16) + vec3(0.22, 0.06, -0.06), 0.0, 1.0);
  vec3 youngEar = mix(uMidColor, uTipPale, 0.55);
  youngEar = clamp(youngEar * mix(vec3(1.0), vec3(1.48, 0.68, 0.16), 0.28)
                 + mix(vec3(0.0), vec3(0.22, 0.06, -0.06), 0.28) + randVar, 0.0, 1.0);

  vec3 col = straw;
  if (vPart > 0.5) {
    col = mix(youngEar, husk, vRipe);
    float zig = abs(vUv.x - 0.42 * sin(vUv.y * 22.0));
    float mark = 1.0 - smoothstep(0.055, 0.14, zig);
    col = mix(col, zipCol, mark * 0.7 * vRipe);
  }

  float ao = vPart < 0.5 ? mix(0.55, 1.0, vUv.y) : 1.0;
  col *= (uAOMin + (1.0 - uAOMin) * ao);

  float cursorBendAmt = pow(clamp(vCursorBend, 0.0, 1.0), 1.4);
  vec3 bent = mix(uBentBase, uBentMid, 0.55);
  bent = clamp(bent * vec3(1.22, 0.66, 0.28) + vec3(0.14, 0.04, -0.03), 0.0, 1.0);
  col = mix(col, bent, cursorBendAmt * (1.0 - uPerfMode) * 0.45);

  float sunDot = dot(normalize(vWorldNormal), uSunDir);
  float light = uLightMin + (1.0 - uLightMin) * max(sunDot, 0.0);
  col *= mix(1.0, light, vPart > 0.5 ? 0.32 : 0.55);

  float depthT = clamp((vWorldPos.z - uFieldMinZ) / (uFieldMaxZ - uFieldMinZ), 0.0, 1.0);
  float hazeMix = uPerfMode > 0.5
    ? clamp(0.35 + depthT * 0.40, 0.0, 1.0)
    : clamp((0.55 - uHazeDensity * 0.30) + depthT * (0.45 - uHazeDensity * 0.10), 0.0, 1.0);
  if (uNoHaze > 0.5) hazeMix = 1.0;
  col = mix(uHazeColor, col, hazeMix);

  float rainFog = uRainFogStrength * pow(clamp(1.0 - depthT, 0.0, 1.0), 1.8)
                * (1.0 - uPerfMode);
  col = mix(col, uRainFogColor, rainFog);

  gl_FragColor = vec4(col, 1.0);
}
`;
