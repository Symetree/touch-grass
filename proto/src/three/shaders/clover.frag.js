// Clover fragment shader.
// Solid fill per leaflet/petiole — no internal gradient. The only colour
// variation across plants is real: sunDot (one flat bearing per leaflet,
// set in clover.vert) and canopy height (vCanopyT) — taller/more mature
// plants sit on top of the mat and read lighter than short ones in the
// shadowed recesses, same as a real clover carpet.
export const cloverFragmentShader = /* glsl */`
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
varying float vBladeHeight;
varying vec3 vWorldPos;
varying float vSpecies;
varying float vVein;
varying float vMaturity;
varying float vIsLeaf;
varying float vCanopyT;
varying float vStemT;

// One flat leaf colour mixed from the field's own base/mid green — a small
// nudge, not a hue shift — so clover reads as part of the same lawn instead
// of a separate palette dropped on top of it.
vec3 cloverLeaf(vec3 c) {
  return clamp(c * vec3(0.94, 1.05, 0.88) + vec3(-0.006, 0.010, -0.006), 0.0, 1.0);
}

void main() {
  float randVar = (vRandom - 0.5) * 2.0 * (10.0 / 255.0);

  vec3 leafColor = cloverLeaf(mix(uBaseColor, uMidColor, 0.5) + vec3(randVar));
  vec3 stemColor = cloverLeaf(uBaseColor) * 0.82;

  vec3 col = vIsLeaf > 0.5 ? leafColor : stemColor;

  // Canopy depth: on-top plants lighter, recessed ones darker. Solid per part.
  float canopyLight = mix(0.72, 1.12, vCanopyT);
  col *= canopyLight;

  float cursorBendAmt = pow(clamp(vCursorBend, 0.0, 1.0), 1.4);
  vec3 bent = cloverLeaf(mix(uBentBase, uBentMid, 0.55));
  col = mix(col, bent, cursorBendAmt * (1.0 - uPerfMode) * 0.6);

  float sunDot = dot(normalize(vWorldNormal), uSunDir);
  float light = uLightMin + (1.0 - uLightMin) * sunDot;
  col *= mix(1.0, light, 0.6);

  // Midrib: a touch lighter than the leaf it sits on, faint, fades in with maturity.
  vec3 veinCol = clamp(col * 1.15 + vec3(0.02, 0.03, 0.0), 0.0, 1.0);
  float veinAlpha = 0.28 * smoothstep(0.22, 0.55, vMaturity);
  col = mix(col, veinCol, vVein * veinAlpha);

  float depthT = clamp((vWorldPos.z - uFieldMinZ) / (uFieldMaxZ - uFieldMinZ), 0.0, 1.0);
  float hazeMix = uPerfMode > 0.5
    ? clamp(0.35 + depthT * 0.40, 0.0, 1.0)
    : clamp((0.55 - uHazeDensity * 0.30) + depthT * (0.45 - uHazeDensity * 0.10), 0.0, 1.0);
  if (uNoHaze > 0.5) hazeMix = 1.0;
  col = mix(uHazeColor, col, hazeMix);

  float rainFog = uRainFogStrength * pow(clamp(1.0 - depthT, 0.0, 1.0), 1.8)
                * (1.0 - uPerfMode);
  col = mix(col, uRainFogColor, rainFog);

  // Fresh-cut tip flash — same idea as grass.frag; without it stubs blend
  // into the ground plane under the field camera.
  float cutAmt = clamp((vMow - 0.25) * (1.0 / 0.35), 0.0, 1.0);
  if (cutAmt > 0.001) {
    float nightCut = smoothstep(0.52, 0.34, uLightMin);
    col *= mix(1.0, mix(1.0, 1.14, nightCut), cutAmt);
    float atTip = 1.0 - vIsLeaf;
    atTip *= smoothstep(0.55, 1.0, vStemT);
    col = mix(col, col * mix(1.35, 1.55, nightCut), atTip * 0.75 * cutAmt);
  }

  gl_FragColor = vec4(col, 1.0);
}
`;
