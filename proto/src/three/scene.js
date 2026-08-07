import * as THREE from 'three'
import { TERRAIN_GLSL } from './terrain.js'
import { LOT_GLSL, lotUniforms } from '../game/lot.js'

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
${LOT_GLSL}

uniform vec3 uGroundNear;
uniform vec3 uGroundFar;
uniform float uFieldMinX;
uniform float uFieldMinZ;
uniform float uFieldMaxZ;
uniform float uFieldInvW;
uniform float uFieldInvD;
uniform vec2 uHouseXZ;
uniform float uFenceLineZ;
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
uniform float uReflectDarken;
uniform float uReflectBoost;
uniform float uAmbientStrength;
uniform float uAmbientDirX;
uniform float uAmbientDirZ;
// Cursor water wake — up to 6 ring centers (xy=world xz, z=birth time, w=strength).
uniform vec4 uWakeCenters[6];
uniform float uWakeActive;
// Nullarbor dry-soil grain (0 = off). Mottles ochre + sparse rock flecks.
uniform float uGroundGrain;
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

// Scored joint in paving: d is a signed world distance to the joint, so the
// screen-space gradient keeps the line ~widthPx wide at any depth. A fixed world
// width would instead fatten toward the camera and vanish at the far edge.
float hairline(float d, float widthPx) {
  return 1.0 - smoothstep(0.0, max(fwidth(d), 1e-5) * widthPx, abs(d));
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

  // Suburban lot (§60): pavement — grain, scored joints, no tiles.
  // Views 1–7 leave uLotActive at 0 so this never runs.
  if (uLotActive > 0.5) {
    vec2 p = vWorldPos.xz; // p.y = world Z
    float kind = groundKindAt(p);

    if (kind > 0.5) {
      bool road = kind > 2.5 && kind < 3.5;
      if (road) {
        // Asphalt — darker, coarser grit (still flat, no markings).
        vec3 asphalt = vec3(0.40, 0.40, 0.42);
        float grit = valueNoise(p * 3.2) * 0.45
                   + valueNoise(p * 7.5 + 2.0) * 0.35
                   + valueNoise(p * 18.0 + 9.0) * 0.20;
        col = asphalt * (0.88 + grit * 0.18);
        float fleck = smoothstep(0.82, 0.95, valueNoise(p * 28.0 + 4.0));
        col = mix(col, vec3(0.55, 0.54, 0.52), fleck * 0.12);
      } else {
        // Concrete (sidewalk / driveway / kerb) — mottled slab + fine aggregate.
        // Matches a weathered light-grey pour: soft blotches, sandy grain, sparse pits.
        vec3 base = vec3(0.64, 0.63, 0.61);
        float blotch = valueNoise(p * 0.55) * 0.45
                     + valueNoise(p * 1.15 + 3.0) * 0.35
                     + valueNoise(p * 2.4 + 7.0) * 0.20;
        vec3 light = base * vec3(1.06, 1.05, 1.03);
        vec3 dark  = base * vec3(0.88, 0.87, 0.86);
        col = mix(dark, light, blotch);

        // Fine sandy aggregate (high-frequency grain).
        float sand = valueNoise(p * 9.0) * 0.40
                   + valueNoise(p * 22.0 + 5.0) * 0.35
                   + valueNoise(p * 48.0 + 11.0) * 0.25;
        col *= 0.94 + sand * 0.12;

        // Sparse dark pits / air bubbles.
        float pit = smoothstep(0.90, 0.98, valueNoise(p * 36.0 + 17.0))
                  * (0.55 + 0.45 * valueNoise(p * 61.0 + 2.0));
        col = mix(col, vec3(0.42, 0.41, 0.40), pit * 0.35);

        // Faint cooler/warmer cast variation between panels of pour.
        float hue = valueNoise(p * 0.28 + 13.0);
        col *= mix(vec3(0.98, 0.99, 1.01), vec3(1.02, 1.01, 0.97), hue);
      }

      // Joints traced off the reference (scripts/trace-joints.mjs; check a render
      // with scripts/overlay-joints.mjs). The paving↔asphalt edge is inked from
      // both sides so it stays symmetric; every other joint is concrete-only,
      // otherwise the driveway's edges would run on across the road.
      float edgeX = roadEdgeX(p.y);
      float ink = hairline(p.x - edgeX, 1.4);
      if (!road) {
        ink = max(ink, hairline(p.x - (edgeX - kerbWidth()), 1.3));
        // Sidewalk edges score straight through the driveway crossing.
        ink = max(ink, hairline(p.x - uSidewalkMinX, 1.3));
        ink = max(ink, hairline(p.x - uSidewalkMaxX, 1.3));
        ink = max(ink, hairline(p.y - uDriveMinZ, 1.3));
        ink = max(ink, hairline(p.y - uDriveMaxZ, 1.3));
        if (p.x >= uSidewalkMaxX) ink = max(ink, hairline(p.y - wingEdgeZ(p.x), 1.3));
        if (inApronWing(p)) col *= uWingShade;
      }
      col *= mix(1.0, uJointInk, ink);
    } else {
      // Cropped blades let the soil through, so the cross-hatch has to be on
      // the ground as well or the bands wash out wherever the sward is thin.
      // The meadow soil is ~5× darker than the sward, which under short blades
      // reads as dirt between them rather than thatch — hence the lift. Keep it
      // a multiply so the TOD-lerped ground colour still carries.
      col *= uMowTurf * mowTone(p);
    }
  }

  // Dry-plain grain — Nullarbor ochre (1) or Sinai smooth sand (2). Off at 0.
  if (uGroundGrain > 1.5) {
    // Sinai — even sand only. No brown rock patches.
    vec2 gp = vWorldPos.xz;
    float g = valueNoise(gp * 0.55) * 0.6
            + valueNoise(gp * 1.3 + 3.0) * 0.4;
    col *= mix(0.97, 1.03, g);
  } else if (uGroundGrain > 0.5) {
    vec2 gp = vWorldPos.xz;
    float g = valueNoise(gp * 1.6) * 0.50
            + valueNoise(gp * 3.8 + 5.0) * 0.32
            + valueNoise(gp * 8.5 + 11.0) * 0.18;
    vec3 burnt = col * vec3(0.78, 0.70, 0.62);
    vec3 tan = col * vec3(1.14, 1.10, 0.98);
    col = mix(burnt, tan, g);
    float rock = smoothstep(0.88, 0.96, valueNoise(gp * 7.2 + 19.0))
               * (0.55 + 0.45 * valueNoise(gp * 14.0 + 3.0));
    col = mix(col, vec3(0.58, 0.52, 0.44), rock * 0.40);
  }

  // Terrain lighting. Sinai: soft wrap with enough lee darkening that
  // dune crests read (not flat sand, not hard hill cliffs).
  if (uTerrainAmp > 0.0) {
    vec3 N = normalize(vNormal);
    if (uTerrainStyle > 1.5) {
      vec3 sunDir3 = normalize(vec3(uSunDir.x, 0.75, uSunDir.y));
      float ndotl = clamp(dot(N, sunDir3), 0.0, 1.0);
      // Wrap keeps faces plantable-looking; floor still dark enough for form.
      float wrap = ndotl * 0.55 + 0.45;
      col *= mix(0.55, 1.15, wrap);
      // Warm lee vs sunlit crest — classic dune read.
      vec3 sunSand = col * vec3(1.08, 1.04, 0.96);
      vec3 leeSand = col * vec3(0.72, 0.62, 0.48);
      col = mix(leeSand, sunSand, smoothstep(0.25, 0.85, wrap));
    } else {
      vec3 sunDir3 = normalize(vec3(uSunDir.x, 0.6, uSunDir.y));
      float ndotl = clamp(dot(N, sunDir3), 0.0, 1.0);
      col *= uLightMin + (1.0 - uLightMin) * ndotl;
    }
  }

  // Standing water (brief-water-swap.md) — gated on uWaterLevel, independent
  // of uTerrainAmp. Closed form; no framebuffer/depth read.
  if (uWaterLevel > 0.0) {
    float depth = waterDepth(vWorldPos.xz);
    float above = terrainH(vWorldPos.xz) - uWaterLevel;
    // Canopy shade on the bank — grass over the waterline darkens the lip
    // (dry peat + very shallow shelf). Reach ~0.45 wu inland; soft noise
    // so it does not read as a hard ring.
    float dryShade = (1.0 - smoothstep(0.02, 0.45, above)) * step(depth, 0.001);
    float wetLip   = (1.0 - smoothstep(0.0, 0.14, depth)) * step(0.001, depth);
    float shade = max(dryShade, wetLip * 0.7);
    float shadeN = 0.86 + 0.14 * valueNoise(vWorldPos.xz * 3.1 + 9.0);
    col *= mix(1.0, 0.46 * shadeN, shade);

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

      // Cursor wake — shoreline-style circular crests expanding from recent
      // path samples (not a solid trail blob). Slope feeds Nw; crest tint later.
      float wakeCrest = 0.0;
      if (uWakeActive > 0.5) {
        for (int i = 0; i < 6; i++) {
          vec4 c = uWakeCenters[i];
          if (c.w < 0.01) continue;
          float age = uTime - c.z;
          if (age < 0.0 || age > 2.6) continue;
          vec2 toC = p - c.xy;
          float r = length(toC);
          if (r > 1.6) continue;
          float life = (1.0 - age / 2.6) * c.w;
          float rW = r
            + (valueNoise(p * 2.4 + c.xy) - 0.5) * 0.04
            + (valueNoise(p * 5.0 + 3.0) - 0.5) * 0.014;
          float ang = atan(toC.y, toC.x);
          float alongW = ang * 2.8
                       + valueNoise(p * 0.55 + c.xy) * 4.0
                       + valueNoise(p * 1.6 + 7.0) * 2.0;
          float dashW = smoothstep(0.12, 0.42, abs(sin(alongW * 2.4 + age * 0.4)))
                      * smoothstep(0.22, 0.55, valueNoise(p * 0.9 + c.xy * 0.3 + age * 0.05));
          float wave1 = sin(rW * 52.0 - age * 5.2 + alongW * 0.25);
          float wave2 = sin(rW * 38.0 - age * 3.6 + alongW * 0.45 + 1.7);
          float crest1 = pow(max(0.0, wave1), 8.0);
          float crest2 = pow(max(0.0, wave2), 11.0) * 0.55;
          float crest = (crest1 + crest2) * dashW;
          crest *= 0.65 + 0.35 * valueNoise(p * 2.2 + age * 0.1);
          float envelope = smoothstep(0.02, 0.12, r) * exp(-r * 1.85) * life;
          wakeCrest += crest * envelope;
          if (r > 0.001) {
            float wr = crest1 * cos(rW * 52.0 - age * 5.2) * envelope;
            slope += (toC / r) * wr * 0.018;
          }
        }
      }

      // Shallow bed anchors toward lit marl, but keeps enough groundCol that
      // the dry peat lip does not hard-step into a brighter underwater soil.
      float bankGrain = valueNoise(p * 2.2 + 31.0) * 0.45
                       + valueNoise(p * 4.8 + 47.0) * 0.35
                       + valueNoise(p * 9.0 + 61.0) * 0.20;
      vec3 bankSoil = mix(groundCol, vec3(0.32, 0.30, 0.22), 0.45) * (0.90 + bankGrain * 0.22);

      // ONE normal — refraction, Fresnel, specular.
      vec3 Nw = normalize(vec3(slope.x, 1.0, slope.y));

      vec3 bed = bedShade(p + Nw.xz * depth * uRefractStrength, bankSoil);

      // Beer-Lambert. uExtinction is constant.
      float trans = exp(-depth * uExtinction);
      vec3 water = mix(uDeepWaterColor, bed, trans);

      // Real Schlick for sky. Grass uses F * uReflectBoost — explicit cheat
      // (brief-planar-reflection.md) so near water can show dark blade
      // streaks; physical F alone is ~0.02 up close and reads as lit bed.
      vec3 V = normalize(cameraPosition - vWorldPos);
      float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, Nw), 0.0), 5.0);
      float cloud = 0.94 + 0.06 * valueNoise(vec2(p.x * 0.018, p.y * 0.018 - uTime * 0.008));
      vec3 skyRefl = uWaterSkyColor * cloud;
      water = mix(water, skyRefl, F);

      // Planar grass — silhouette darken + boosted weight. Sky keeps real F;
      // only the grass term is boosted so near bed isn't washed by pale sky.
      if (uReflectionActive > 0.5) {
        vec4 reflCoord = uReflTextureMatrix * vec4(vWorldPos, 1.0);
        vec2 reflUV = reflCoord.xy / max(reflCoord.w, 1e-4);
        reflUV += Nw.xz * uReflDistort * depth;
        float inBounds = step(0.0, reflUV.x) * step(reflUV.x, 1.0)
                       * step(0.0, reflUV.y) * step(reflUV.y, 1.0);
        vec3 grassRefl = texture2D(uReflectionMap, reflUV).rgb;
        float hasGrass = step(0.02, max(grassRefl.r, max(grassRefl.g, grassRefl.b))) * inBounds;
        grassRefl *= uReflectDarken;
        float Fg = min(F * uReflectBoost, 0.55);
        water = mix(water, grassRefl, hasGrass * Fg);
      }

      vec3 H = normalize(uWaterSunDir + V);
      water += uWaterSpecColor * uWaterSpecStrength * pow(max(dot(Nw, H), 0.0), uWaterSpecExponent);
      water += vec3(0.95, 0.97, 1.0) * wakeCrest * 0.72;

      // Shoreline wavefronts — follow the bank, travel outward, but break into
      // irregular segments so they do not read as stiff continuous rings.
      float shoreBand = (1.0 - smoothstep(0.02, 0.26, depth)) * smoothstep(0.0, 0.03, depth);
      // Warp depth so iso-lines wobble with the bank instead of perfect parallels.
      float depthW = depth
        + (valueNoise(p * 2.4) - 0.5) * 0.035
        + (valueNoise(p * 5.0 + 3.0) - 0.5) * 0.012;
      float along = valueNoise(p * 0.55) * 4.0
                  + valueNoise(p * 1.6 + 7.0) * 2.0
                  + valueNoise(p * 3.5 + 2.0);
      // Dash / gap along the shore — incomplete arcs, not a closed loop.
      float dash = smoothstep(0.12, 0.42, abs(sin(along * 2.4 + uTime * 0.15)))
                 * smoothstep(0.25, 0.55, valueNoise(p * 0.9 + uTime * 0.04));
      float wave1 = sin(depthW * 52.0 - uTime * 2.0 + along * 0.35);
      float wave2 = sin(depthW * 38.0 - uTime * 1.35 + along * 0.55 + 1.7);
      float crest1 = pow(max(0.0, wave1), 8.0);
      float crest2 = pow(max(0.0, wave2), 11.0) * 0.55;
      // Soften crest tips so they feather instead of drawing wire.
      float crest = (crest1 + crest2) * dash;
      crest *= 0.65 + 0.35 * valueNoise(p * 2.2 + uTime * 0.08);
      water += vec3(0.95, 0.97, 1.0) * shoreBand * crest * 0.68;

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
      uHouseXZ:     { value: new THREE.Vector2(0, 0) },
      uFenceLineZ:  { value: -38 },
      ...lotUniforms(false),
      uGroundNear:      { value: new THREE.Color().setRGB(0.039, 0.078, 0.024) },
      uGroundFar:       { value: new THREE.Color().setRGB(0.082, 0.149, 0.055) },
      uRainFogColor:    { value: new THREE.Vector3(0.72, 0.75, 0.68) },
      uRainFogStrength: { value: 0.0 },
      uTerrainAmp:      { value: 0.0 },
      uTerrainStyle:    { value: 0.0 },
      uWaterLevel:      { value: 0.0 },
      uPoolDepth:       { value: 0.0 },
      uSunDir:          { value: new THREE.Vector2(0.8, 0.6) },
      uLightMin:        { value: 0.62 },
      // Everglades pooled water (brief-water-swap.md). Palette: lit bed >>
      // deep body >> shore vegetation. Deep body is intentionally dark so
      // mid-depth pools read "deep" via uPoolDepth + this body colour,
      // without raising island bumps (amp stays ~1.3).
      // Everglades pooled water. Body leans navy (reference channels); bed
      // stays warm marl so shallows keep a brown shelf at the grass lip.
      uDeepWaterColor:    { value: new THREE.Color(0.02, 0.05, 0.10) },
      // Authored reflection sky — cerulean, not the green clear colour.
      // Open water picks this up via Fresnel (far field), matching the
      // Everglades photo where blue is sky-in-water, not dye.
      uWaterSkyColor:     { value: new THREE.Color(0.38, 0.58, 0.78) },
      uTime:            { value: 0 },
      uTrail:           { value: null },
      uTrailActive:     { value: 0.0 },
      uWakeCenters: {
        value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0)),
      },
      uWakeActive:      { value: 0.0 },
      uGroundGrain:     { value: 0.0 },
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
      // Lit grass RT → dark silhouette (overhead cam, not grazing).
      uReflectDarken:     { value: 0.14 },
      // Multiplies Schlick F for the grass term only (1 = physical). Cap in
      // shader at 0.55 so far field does not become a solid black slab.
      uReflectBoost:      { value: 7.0 },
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
