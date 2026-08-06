// Verbatim port of index.html's trail + mow ping-pong shader strings.

export const trailVertShader = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const trailFragShader = /* glsl */`
uniform vec2 uMouse;
uniform vec2 uCursorDir;
uniform float uCursorSpeed;
uniform sampler2D uPrevTrail;
uniform float uFade;
uniform float uBrushSize;
uniform float uBrushStrength;
uniform float uFieldAspect;
varying vec2 vUv;
void main() {
  vec4 prev = texture2D(uPrevTrail, vUv);
  prev.b *= uFade;
  prev.rg = mix(vec2(0.5), prev.rg, prev.b);
  if (prev.b < 0.012) prev = vec4(0.5, 0.5, 0.0, 1.0);

  vec2 encodedDir = uCursorDir * 0.5 + 0.5;

  float farBoost = 1.0 + (1.0 - uMouse.y) * 0.9;
  float boostedBrush = uBrushSize * farBoost;
  float dist = length((vUv - uMouse) * vec2(uFieldAspect, 1.0));
  float brush = smoothstep(boostedBrush, 0.0, dist);
  float boostedStrength = (uBrushStrength * farBoost) * (0.4 + uCursorSpeed * 0.6);
  brush *= boostedStrength;

  vec2 existingDir = prev.rg * 2.0 - 1.0;
  float trailAlignment = dot(existingDir, uCursorDir);
  float dirMixRate = brush * (trailAlignment > 0.0 ? 0.35 : 0.08);

  vec3 newColor = prev.rgb;
  if (brush > 0.0) {
    newColor.r = mix(prev.r, encodedDir.x, dirMixRate);
    newColor.g = mix(prev.g, encodedDir.y, dirMixRate);
    newColor.b = min(1.0, prev.b + brush);
  } else {
    newColor.b = prev.b;
  }
  gl_FragColor = vec4(newColor, 1.0);
}
`;

export const mowFragShader = /* glsl */`
uniform sampler2D uPrevMow;
uniform vec2 uMouse;
uniform vec2 uMousePrev;
uniform float uBrushSize;
uniform float uCutMode;
uniform float uDecayOnly;
uniform float uDecayDelta;
uniform float uFieldAspect;
varying vec2 vUv;
void main() {
  float prev = texture2D(uPrevMow, vUv).r;
  if (uDecayOnly > 0.5) {
    float faded = max(0.0, prev - uDecayDelta);
    gl_FragColor = vec4(faded, 0.0, 0.0, 1.0);
    return;
  }
  vec2 pa = vUv - uMousePrev;
  pa.x *= uFieldAspect;
  vec2 ba = uMouse - uMousePrev;
  ba.x *= uFieldAspect;
  float baLen2 = dot(ba, ba);
  float dist;
  if (baLen2 < 0.00001) {
    dist = length(pa);
  } else {
    float h = clamp(dot(pa, ba) / baLen2, 0.0, 1.0);
    dist = length(pa - ba * h);
  }
  float brush = uCutMode > 0.5
    ? step(dist, uBrushSize * 0.6)
    : 0.0;
  gl_FragColor = vec4(max(prev, brush), 0.0, 0.0, 1.0);
}
`;

// Continuous sow scar — same circle as mow, but R = coverage and G =
// species/255. Grass/clover sample this at 256×256 with the RT's default
// linear filtering (far finer than the 134×75 economy grid) and use it as a
// plain step override, never blended with the real cell — see sow.js.
export const sowFragShader = /* glsl */`
uniform sampler2D uPrevSow;
uniform vec2 uMouse;
uniform vec2 uMousePrev;
uniform float uBrushSize;
uniform float uSowMode;
uniform float uSpeciesNorm;
uniform float uDecayOnly;
uniform float uDecayDelta;
uniform float uFieldAspect;
varying vec2 vUv;
void main() {
  vec4 prev = texture2D(uPrevSow, vUv);
  if (uDecayOnly > 0.5) {
    float faded = max(0.0, prev.r - uDecayDelta);
    gl_FragColor = vec4(faded, prev.g, 0.0, 1.0);
    return;
  }
  vec2 pa = vUv - uMousePrev;
  pa.x *= uFieldAspect;
  vec2 ba = uMouse - uMousePrev;
  ba.x *= uFieldAspect;
  float baLen2 = dot(ba, ba);
  float dist;
  if (baLen2 < 0.00001) {
    dist = length(pa);
  } else {
    float h = clamp(dot(pa, ba) / baLen2, 0.0, 1.0);
    dist = length(pa - ba * h);
  }
  float brush = uSowMode > 0.5
    ? step(dist, uBrushSize * 0.6)
    : 0.0;
  float r = max(prev.r, brush);
  // Newest winning stamp owns the species channel.
  float g = (brush > 0.0 && brush >= prev.r) ? uSpeciesNorm : prev.g;
  gl_FragColor = vec4(r, g, 0.0, 1.0);
}
`;
