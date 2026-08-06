import * as THREE from 'three'
import { TERRAIN_GLSL } from './terrain.js'

// Camera pose is locked — position (0, 18, 4), look-at (0, 1, -29), FOV 35.
// This is the single most protected constant set in the project. Do not adjust it,
// do not "improve" it, and do not let a resize handler drift it.
export const CAM_INTRO_END_Y = 18
export const CAM_INTRO_END_Z = 4
export const CAM_LOOK_Y = 1.0
export const CAM_LOOK_Z = -29
export const CAM_INTRO_END_FOV = 35
export const FIELD_REFERENCE_ASPECT = 16 / 9

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  return renderer
}

export function updateDPR(renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0))
}

export function updateRendererSize(renderer) {
  const TARGET_ASPECT = 16 / 9
  const winW = window.innerWidth
  const winH = window.innerHeight
  if (winW === 0 || winH === 0) return
  const isWider = (winW / winH) > TARGET_ASPECT
  const renderW = isWider ? winW : Math.ceil(winH * TARGET_ASPECT)
  const renderH = isWider ? Math.ceil(winW / TARGET_ASPECT) : winH
  renderer.setSize(renderW, renderH)
  updateDPR(renderer)
}

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(
    CAM_INTRO_END_FOV,
    16 / 9,
    0.1,
    200
  )
  camera.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
  const lookAt = new THREE.Vector3(0, CAM_LOOK_Y, CAM_LOOK_Z)
  camera.lookAt(lookAt)
  camera.aspect = 16 / 9
  camera.updateProjectionMatrix()
  return { camera, lookAt }
}

// Ground mesh reused across every plot. uTerrainAmp / uWaterLevel gate
// relief and standing water independently (brief-water-swap.md).
const groundVertShader = /* glsl */`
${TERRAIN_GLSL}

varying float vWorldZ;
varying vec3 vNormal;
varying vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  // terrainRenderedH = bed, or flat uWaterLevel where submerged.
  worldPos.y += terrainRenderedH(worldPos.xz);
  vNormal = terrainNormal(worldPos.xz);
  vWorldZ = worldPos.z;
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`

const groundFragShader = /* glsl */`
${TERRAIN_GLSL}

uniform vec3 uGroundNear;
uniform vec3 uGroundFar;
uniform float uFieldMinX;
uniform float uFieldMinZ;
uniform float uFieldMaxZ;
uniform float uFieldInvW;
uniform float uFieldInvD;
uniform vec3 uRainFogColor;
uniform float uRainFogStrength;
uniform vec2 uSunDir;
uniform float uLightMin;
uniform vec3 uDeepWaterColor;
uniform vec3 uWaterSkyColor;
uniform float uTime;
uniform sampler2D uTrail;
uniform float uTrailActive;
uniform vec3 uWaterSunDir;
uniform vec3 uWaterSpecColor;
uniform float uWaterSpecStrength;
uniform float uWaterSpecExponent;
uniform vec3 uBedColor;
uniform float uExtinction;
uniform float uRefractStrength;
uniform sampler2D uReflectionMap;
uniform mat4 uReflTextureMatrix;
uniform float uReflectionActive;
uniform float uReflDistort;
uniform float uAmbientStrength;
uniform float uAmbientDirX;
uniform float uAmbientDirZ;
varying float vWorldZ;
varying vec3 vNormal;
varying vec3 vWorldPos;

// Positional hash — same convention as Wild tufting in grass.vert.js.
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float valueNoise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n00 = hash2(c);
  float n10 = hash2(c + vec2(1.0, 0.0));
  float n01 = hash2(c + vec2(0.0, 1.0));
  float n11 = hash2(c + vec2(1.0, 1.0));
  return mix(mix(n00, n10, f.x), mix(n01, n11, f.x), f.y);
}
vec2 hash2v(vec2 p) {
  float n1 = fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  float n2 = fract(sin(dot(p, vec2(269.5, 183.3))) * 43758.5453);
  return vec2(n1, n2);
}

vec2 pebbleField(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float minD = 8.0;
  float id = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = hash2v(cell + g);
      vec2 r = g + o * 0.65 - f;
      float d = length(r);
      if (d < minD) { minD = d; id = hash2(cell + g + vec2(91.0, 7.0)); }
    }
  }
  return vec2(minD, id);
}

// Bed material — anchored to bankCol at depth 0 so transmission is seamless.
vec3 bedShade(vec2 p, vec3 bankCol) {
  float depthNorm = clamp(waterDepth(p) / 0.8, 0.0, 1.0);
  vec3 bed = mix(bankCol, uBedColor, smoothstep(0.0, 0.55, depthNorm));
  float grain = valueNoise(p * 1.3) * 0.5
              + valueNoise(p * 2.2 + 11.0) * 0.3
              + valueNoise(p * 3.3 + 23.0) * 0.2;
  bed *= (0.85 + grain * 0.28);
  vec2 peb = pebbleField(p * 2.0);
  float pebbleMask = 1.0 - smoothstep(0.34, 0.52, peb.x);
  float pebbleShade = 1.0 - smoothstep(0.0, 0.42, peb.x) * 0.18;
  // Darker peat/pebble patches on the lit bed — tonal range, not near-black.
  vec3 pebbleTone = mix(vec3(0.18, 0.16, 0.12), vec3(0.26, 0.24, 0.18), peb.y) * pebbleShade;
  bed = mix(bed, pebbleTone, pebbleMask * depthNorm * 0.4);
  return bed;
}

void main() {
  float depthT = clamp((vWorldZ - uFieldMinZ) / (uFieldMaxZ - uFieldMinZ), 0.0, 1.0);
  vec3 col = mix(uGroundFar, uGroundNear, depthT);

  // Terrain lighting — any plot with relief (Normandy or Everglades).
  if (uTerrainAmp > 0.0) {
    vec3 N = normalize(vNormal);
    vec3 sunDir3 = normalize(vec3(uSunDir.x, 0.6, uSunDir.y));
    float ndotl = clamp(dot(N, sunDir3), 0.0, 1.0);
    col *= uLightMin + (1.0 - uLightMin) * ndotl;
  }

  // Standing water (brief-water-swap.md) — gated on uWaterLevel, independent
  // of uTerrainAmp. Closed form; no framebuffer/depth read.
  if (uWaterLevel > 0.0) {
    float depth = waterDepth(vWorldPos.xz);
    if (depth > 0.001) {
      vec2 p = vWorldPos.xz;
      vec3 groundCol = col;

      // Slow isotropic ripple — standing water, no flow frame. Speeds ~1/4
      // of the old stream; amplitudes lower (closer to a mirror). Cursor
      // trail is the main movement. Static warp; time only in -uTime*speed.
      vec2 warp = (vec2(
        valueNoise(p * 1.3),
        valueNoise(p * 1.3 + 5.0)
      ) - 0.5) * 0.4;
      vec2 pw = p + warp;
      float ph1 = valueNoise(pw * 2.6 + 3.1) * 6.2832;
      float ph2 = valueNoise(pw * 2.6 + 7.7) * 6.2832;
      float ph3 = valueNoise(pw * 2.6 + 1.3) * 6.2832;
      float topFade = smoothstep(0.0, 0.35, depthT);
      vec2 d1 = normalize(vec2(1.0, 0.25));
      vec2 d2 = normalize(vec2(-0.35, 1.0));
      vec2 d3 = normalize(vec2(0.7, -0.55));
      float w1 = sin(dot(pw, d1) * 14.0 - uTime * 0.55 + ph1);
      float w2 = sin(dot(pw, d2) * 29.0 - uTime * 0.85 + ph2);
      float w3 = sin(dot(pw, d3) * 61.0 - uTime * 1.15 + ph3);
      // Calm vs stream, but not invisible — enough normal tilt for Fresnel
      // and specular to mark the surface against the bed.
      vec2 slope = d1 * (w1 * 0.007) + d2 * (w2 * 0.004) + d3 * (w3 * 0.002 * topFade);

      if (uTrailActive > 0.5) {
        vec2 fieldUV = vec2(
          (p.x - uFieldMinX) * uFieldInvW,
          (p.y - uFieldMinZ) * uFieldInvD
        );
        vec4 trailSample = texture2D(uTrail, fieldUV);
        vec2 trailDir = (trailSample.rg * 2.0 - 1.0) * trailSample.b;
        slope += trailDir * 0.45;
      }

      // Lit silt/marl under shallow water — must stay LIGHTER than deep water
      // so depth reads correctly (brief-water-swap.md palette). bedShade
      // anchors to this at depth 0.
      float bankGrain = valueNoise(p * 2.2 + 31.0) * 0.45
                       + valueNoise(p * 4.8 + 47.0) * 0.35
                       + valueNoise(p * 9.0 + 61.0) * 0.20;
      vec3 bankSoil = mix(groundCol, vec3(0.32, 0.30, 0.22), 0.88) * (0.90 + bankGrain * 0.22);

      // ONE normal — refraction, Fresnel, specular.
      vec3 Nw = normalize(vec3(slope.x, 1.0, slope.y));

      vec3 bed = bedShade(p + Nw.xz * depth * uRefractStrength, bankSoil);

      // Beer-Lambert. uExtinction is constant.
      float trans = exp(-depth * uExtinction);
      vec3 water = mix(uDeepWaterColor, bed, trans);

      // Real Schlick. Optional slow cloud brightness in the reflected sky.
      vec3 V = normalize(cameraPosition - vWorldPos);
      float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, Nw), 0.0), 5.0);
      float cloud = 0.94 + 0.06 * valueNoise(vec2(p.x * 0.018, p.y * 0.018 - uTime * 0.008));
      vec3 refl = uWaterSkyColor * cloud;

      // Planar grass reflection (brief-planar-reflection.md). No sideMask /
      // shoreDist / procedural fingers — the mirrored pass puts grass on the
      // correct side by construction. Same N as refraction + specular.
      if (uReflectionActive > 0.5) {
        vec4 reflCoord = uReflTextureMatrix * vec4(vWorldPos, 1.0);
        vec2 reflUV = reflCoord.xy / max(reflCoord.w, 1e-4);
        reflUV += Nw.xz * uReflDistort * depth;
        float inBounds = step(0.0, reflUV.x) * step(reflUV.x, 1.0)
                       * step(0.0, reflUV.y) * step(reflUV.y, 1.0);
        vec3 grassRefl = texture2D(uReflectionMap, reflUV).rgb;
        float hasGrass = step(0.02, max(grassRefl.r, max(grassRefl.g, grassRefl.b))) * inBounds;
        refl = mix(refl, grassRefl, hasGrass);
      }

      water = mix(water, refl, F);

      vec3 H = normalize(uWaterSunDir + V);
      water += uWaterSpecColor * uWaterSpecStrength * pow(max(dot(Nw, H), 0.0), uWaterSpecExponent);

      // No foam — standing water has no riffle cause.
      col = mix(col, water, smoothstep(0.0, 0.12, depth));
    }
  }

  float rainFog = uRainFogStrength * pow(clamp(1.0 - depthT, 0.0, 1.0), 1.8);
  col = mix(col, uRainFogColor, rainFog);
  gl_FragColor = vec4(col, 1.0);
}
`

export function createGround(fieldBounds) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  const groundMaterial = new THREE.ShaderMaterial({
    vertexShader: groundVertShader,
    fragmentShader: groundFragShader,
    uniforms: {
      uFieldMinX:  { value: fieldMinX },
      uFieldMinZ:  { value: fieldMinZ },
      uFieldMaxZ:  { value: fieldMaxZ },
      uFieldInvW:  { value: 1.0 / (fieldMaxX - fieldMinX) },
      uFieldInvD:  { value: 1.0 / (fieldMaxZ - fieldMinZ) },
      uGroundNear:      { value: new THREE.Color().setRGB(0.039, 0.078, 0.024) },
      uGroundFar:       { value: new THREE.Color().setRGB(0.082, 0.149, 0.055) },
      uRainFogColor:    { value: new THREE.Vector3(0.72, 0.75, 0.68) },
      uRainFogStrength: { value: 0.0 },
      uTerrainAmp:      { value: 0.0 },
      uWaterLevel:      { value: 0.0 },
      uPoolDepth:       { value: 0.0 },
      uSunDir:          { value: new THREE.Vector2(0.8, 0.6) },
      uLightMin:        { value: 0.62 },
      // Everglades pooled water (brief-water-swap.md). Palette: lit bed >>
      // deep body >> shore vegetation. Deep body is intentionally dark so
      // mid-depth pools read "deep" via uPoolDepth + this body colour,
      // without raising island bumps (amp stays ~1.3).
      uDeepWaterColor:    { value: new THREE.Color(0.012, 0.045, 0.055) },
      // Reflection sky — pale green-grey, bright enough that Fresnel at
      // this camera (~0.15 far) lifts the surface into a water read.
      uWaterSkyColor:     { value: new THREE.Color(0.62, 0.68, 0.58) },
      uTime:            { value: 0 },
      uTrail:           { value: null },
      uTrailActive:     { value: 0.0 },
      uWaterSunDir:       { value: new THREE.Vector3(-0.15, 0.75, -0.64).normalize() },
      uWaterSpecColor:    { value: new THREE.Vector3(0.9, 0.95, 1.0) },
      uWaterSpecStrength: { value: 0.22 },
      uWaterSpecExponent: { value: 180.0 },
      // Lit silt/marl — stays bright so shallows still read correctly.
      uBedColor:          { value: new THREE.Color(0.30, 0.28, 0.20) },
      // Stronger extinction: bed drops out sooner → deeper body read at
      // foot-scale depths (same geometry, darker water).
      uExtinction:        { value: 2.1 },
      uRefractStrength:   { value: 1.2 },
      // Planar grass reflection (brief-planar-reflection.md).
      uReflectionMap:     { value: null },
      uReflTextureMatrix: { value: new THREE.Matrix4() },
      uReflectionActive:  { value: 0.0 },
      uReflDistort:       { value: 0.35 },
      uAmbientStrength:   { value: 1.0 },
      uAmbientDirX:       { value: 0.92 },
      uAmbientDirZ:       { value: 0.38 },
    },
  })

  // 128x128 segments so Normandy/Everglades relief has something to show.
  // Other plots keep both gates at 0 — pixel-identical to a flat plane.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(fieldMaxX - fieldMinX, fieldMaxZ - fieldMinZ, 128, 128),
    groundMaterial
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.set((fieldMinX + fieldMaxX) / 2, 0, (fieldMinZ + fieldMaxZ) / 2)
  ground.frustumCulled = false

  return { ground, groundMaterial }
}
