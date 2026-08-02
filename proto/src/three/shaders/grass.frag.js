// Grass fragment shader.
//
// LOCK: the uniform palette (uBaseColor… / bent / weather snapshots) IS the
// Fescue baseline look. Geometry is the shared ribbon. Do not retune those
// uniforms to "improve" grass — change only per-species tints below.
// Wild (species index 0) is a brownish-olive colour shift; shape unchanged.
export const grassFragmentShader = /* glsl */`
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
varying vec2 vUv;
varying float vRandom;
varying vec2 vWorldNormal;
varying float vCursorBend;
varying float vMow;
varying float vBladeHeight;
varying vec3 vWorldPos;
varying float vSpecies;

// Relative brownish shift — multiplies whatever weather/TOD already lerped
// onto the Fescue baseline, so night/rain still read correctly on Wild.
// Kept close to Fescue so adjacent patches do not jar.
vec3 wildOlive(vec3 c) {
  return clamp(c * vec3(1.14, 0.88, 0.55) + vec3(0.028, 0.012, -0.01), 0.0, 1.0);
}

void main() {
  float randVar = (vRandom - 0.5) * 2.0 * (10.0 / 255.0);

  vec3 baseColor = uBaseColor + vec3(randVar);
  vec3 midColor  = uMidColor;
  vec3 tipPale = uTipPale;
  vec3 tipBright = uTipBright;
  vec3 bentBase = uBentBase;
  vec3 bentMid = uBentMid;
  vec3 bentTipLo = uBentTipLo;
  vec3 bentTipHi = uBentTipHi;

  // Species 0 = Wild — colour only. All others keep the Fescue baseline.
  if (vSpecies < 0.5) {
    baseColor = wildOlive(baseColor);
    midColor = wildOlive(midColor);
    tipPale = wildOlive(tipPale);
    tipBright = wildOlive(tipBright);
    bentBase = wildOlive(bentBase);
    bentMid = wildOlive(bentMid);
    bentTipLo = wildOlive(bentTipLo);
    bentTipHi = wildOlive(bentTipHi);
  }

  float cursorBendAmt = pow(clamp(vCursorBend, 0.0, 1.0), 1.4);
  vec3 tipColor = mix(tipPale, tipBright, smoothstep(0.70, 1.0, vUv.y));

  vec3 col = baseColor;
  col = mix(col, midColor, smoothstep(0.35, 0.50, vUv.y));
  col = mix(col, tipColor, smoothstep(0.70, 0.85, vUv.y));

  vec3 bentCol = bentBase;
  bentCol = mix(bentCol, bentMid, smoothstep(0.35, 0.50, vUv.y));
  bentCol = mix(bentCol, bentTipLo, smoothstep(0.70, 0.85, vUv.y));
  bentCol = mix(bentCol, bentTipHi, smoothstep(0.85, 1.00, vUv.y));

  float bentBlend = cursorBendAmt * (1.0 - uPerfMode);
  col = mix(col, bentCol, bentBlend);

  float ao = smoothstep(0.0, 0.25, vUv.y);
  col *= (uAOMin + (1.0 - uAOMin) * ao);

  float sunDot = dot(normalize(vWorldNormal), uSunDir);
  float light = uLightMin + (1.0 - uLightMin) * sunDot;
  col *= light;

  float specular = pow(max(0.0, vUv.y - 0.85) / 0.15, 2.0) * 0.4;
  specular *= 1.0 - cursorBendAmt * 0.9;
  col += uSpecColor * specular * (1.0 - uPerfMode);

  float depthT = clamp((vWorldPos.z - uFieldMinZ) / (uFieldMaxZ - uFieldMinZ), 0.0, 1.0);
  float hazeMix = uPerfMode > 0.5
    ? clamp(0.35 + depthT * 0.40, 0.0, 1.0)
    : clamp((0.55 - uHazeDensity * 0.30) + depthT * (0.45 - uHazeDensity * 0.10), 0.0, 1.0);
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

  gl_FragColor = vec4(col, 1.0);
}
`;
