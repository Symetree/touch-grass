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
