/**
 * Tiangong tray-gap deck — Cupola / growth-chamber rib liner between grass beds.
 * Charcoal ribs + bolts + strip lights at 0.988·R; opaque tray soil at 1.003·R
 * (outside grass feet so cut stubs stay visible). Window lip untouched.
 */

import * as THREE from 'three'
import { TIANGONG_VIEW } from './scene.js'
import { TRAY_GLSL, trayUniforms, syncTrayUniforms, TRAY_GAP_PAD, STRIP_RIB_GLSL, STRIP_ANIM_GLSL } from '../game/tiangong.js'
import {
  terrainState,
  TIANGONG_CYL_AXIS_Y_DEFAULT,
  TIANGONG_CYL_RADIUS_DEFAULT,
  TIANGONG_CYL_OPEN_Z_DEFAULT,
} from './terrain.js'

const SEG_RADIAL = 96
const SEG_LEN = 48
const _hullTint = new THREE.Color(0x9aa3ae)
const _darkTint = new THREE.Color(0x6a7380)
const _litTint = new THREE.Color(0xc8d6e8)
/** Placeholder until earthWindow.metalMap is wired — spill-band approx of Cupola canvas. */
const _fallbackMetal = (() => {
  const data = new Uint8Array([60, 68, 80, 255])
  const t = new THREE.DataTexture(data, 1, 1)
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
})()

const deckVert = /* glsl */`
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec2 vUv;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normalize(position));
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const deckFrag = /* glsl */`
uniform float uCylRadius;
uniform float uCylAxisY;
uniform float uCylOpenZ;
uniform float uCylSpin;
uniform float uFieldMinX;
uniform float uFieldInvW;
uniform float uEarthDayFacing;
uniform float uTime;
uniform sampler2D uMetalMap;
uniform vec3 uHullTint;
uniform vec3 uDarkTint;
uniform vec3 uLitTint;
${TRAY_GLSL}
${STRIP_RIB_GLSL}
${STRIP_ANIM_GLSL}

varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec2 vUv;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float valueNoise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n00 = hash21(c);
  float n10 = hash21(c + vec2(1.0, 0.0));
  float n01 = hash21(c + vec2(0.0, 1.0));
  float n11 = hash21(c + vec2(1.0, 1.0));
  return mix(mix(n00, n10, f.x), mix(n01, n11, f.x), f.y);
}

// Soft circular rivet: fat soft disc + thick dark collar (Cupola flange look).
float rivetHead(vec2 f) {
  float d = length(f);
  return 1.0 - smoothstep(0.15, 1.15, d);
}
float rivetCollar(vec2 f) {
  float d = length(f);
  return smoothstep(0.55, 0.95, d) * (1.0 - smoothstep(0.95, 1.75, d));
}

void main() {
  if (uCylRadius <= 0.0 || uTrayActive < 0.5) discard;

  // Must match grass: θ ∈ [0, 2π), foot at (centerX + R·sinθ, axisY − R·cosθ).
  const float TAU = 6.28318530718;
  float fieldCenterX = uFieldMinX + 0.5 / uFieldInvW;
  float ly = vWorldPos.y - uCylAxisY;
  float worldTh = atan(vWorldPos.x - fieldCenterX, -ly);
  float restTh = fract((worldTh - uCylSpin) / TAU + 1.0) * TAU;

  float keep = trayKeep(vec2(0.0, vWorldPos.z), restTh);
  float endFlange = 1.0 - smoothstep(uCylOpenZ + 0.02, uCylOpenZ + 1.05, vWorldPos.z);
  // Ribs only — tray soil is a separate outer shell so cut stubs stay visible.
  if (keep > 0.5 && endFlange < 0.02) discard;
  if (vWorldPos.z < uCylOpenZ) discard;

  float alongArc = uCylRadius * restTh;
  float px = max(uTrayPitchX, 0.5);
  float pz = max(uTrayPitchZ, 0.5);
  // Rib spans structural gap + symmetric pads (matches trayKeep cull).
  float padN = max(uTrayGapPad / px, 0.0);
  float padZ = max(uTrayGapPad * 0.5 / pz, 0.0);
  float gapN = clamp(uTrayGapX / px, 0.0, 0.9);
  float gapZN = clamp(uTrayGapZ / pz, 0.0, 0.9);
  float gx = clamp(gapN + padN, 0.0, 0.95);
  float gz = clamp(gapZN + padZ, 0.0, 0.95);
  float fx = fract(alongArc / px);
  float fz = fract(vWorldPos.z / pz);

  // Left rib (gap+left pad) or right pad margin before next period.
  float gapA = (fx < gx || fx > 1.0 - padN) ? 1.0 : 0.0;
  float gapZ = (fz < gz || fz > 1.0 - padZ) ? 1.0 : 0.0;

  // Across: 0 at rib center, 1 at grass edge — continuous across period wrap.
  float ribW = gapN + 2.0 * padN;
  float acrossA = 1.0;
  if (gapA > 0.5 && ribW > 1e-4) {
    float ribPos = fx >= 1.0 - padN ? fx - (1.0 - padN) : padN + fx;
    acrossA = abs(ribPos - ribW * 0.5) / max(ribW * 0.5, 1e-3);
  }
  float ribWZ = gapZN + 2.0 * padZ;
  float acrossZ = 1.0;
  if (gapZ > 0.5 && ribWZ > 1e-4) {
    float ribPos = fz >= 1.0 - padZ ? fz - (1.0 - padZ) : padZ + fz;
    acrossZ = abs(ribPos - ribWZ * 0.5) / max(ribWZ * 0.5, 1e-3);
  }
  float across = mix(acrossZ, acrossA, gapA);
  if (gapA > 0.5 && gapZ > 0.5) across = min(acrossA, acrossZ);

  // Same product + output path as Cupola MeshBasic (junction sleeve):
  // map × live tint, then tonemap + colorspace chunks (ShaderMaterial omits these
  // unless included — that encoding gap was the persistent hue/value mismatch).
  float zGrade = smoothstep(uCylOpenZ + 28.0, uCylOpenZ + 1.5, vWorldPos.z);
  float dayF = clamp(uEarthDayFacing, 0.0, 1.0);
  vec3 metal = texture2D(uMetalMap, vUv).rgb;
  float litW = mix(0.05, 0.45, endFlange);
  vec3 tintNear = mix(uHullTint, uLitTint, litW);
  vec3 tintFar = mix(uDarkTint, uHullTint, 0.45);
  // Cylinder fill UVs read darker than ring spill; lift calibrated so masked
  // plates sit with the visible rim mid-body (not only the bright junction sleeve).
  float fillLift = mix(0.88, 1.15, dayF);
  vec3 colNear = metal * tintNear * fillLift;
  vec3 colFar = metal * tintFar * fillLift;
  vec3 col = mix(colFar, colNear, zGrade);

  // Soft trough only — do not crush bezel value.
  float channel = 1.0 - smoothstep(0.0, 0.42, across);
  col *= mix(1.0, 0.97, channel * 0.2);
  // Lip bevel — reads as a machined edge (Cupola ribs have beveled lips).
  float lipEdge = smoothstep(0.82, 0.96, across);
  col *= mix(1.0, 0.78, lipEdge);

  // --- Light strips on vertical (A) ribs — Cupola-style segments between Z-bands.
  // Centered in the trough; stop short of horizontal ribs so gaps read clearly.
  float edgeDistZ = 0.0;
  if (fz > gz && fz < 1.0 - padZ) {
    edgeDistZ = min(fz - gz, (1.0 - padZ) - fz);
  }
  float lenT = stripLengthT(dayF);
  float clearLo = mix(0.34, 0.18, lenT);
  float clearHi = mix(0.50, 0.30, lenT);
  float alongClear = smoothstep(clearLo, clearHi, edgeDistZ);
  float lightGate = gapA * alongClear * stripRibLit(alongArc, px);
  float lightCore = lightGate * (1.0 - smoothstep(0.0, 0.22, acrossA));
  vec3 lightCol = mix(vec3(0.62, 0.82, 1.12), vec3(0.78, 0.92, 1.18), zGrade);

  // Lock plates to bezel metal at the open-Z junction (no AO).
  col = mix(col, colNear, endFlange);

  // Strip core — soft continuous falloff into halo (no hard core/halo seam).
  float stripGain = stripPulse(dayF);
  float lightHalo = lightGate * (1.0 - smoothstep(0.0, 0.55, acrossA));
  // Lift trough under the strip so charcoal doesn't flash a dark rim at the core edge.
  col *= mix(1.0, 1.35, lightHalo * 0.55 * stripGain);
  col += lightCol * lightHalo * 0.08 * stripGain;
  col = mix(col, lightCol, lightCore * (0.38 + 0.20 * stripGain));
  col += lightCol * lightCore * 0.18 * stripGain;

  // --- Rivets AFTER strips (Cupola: mid-size quiet discs + soft dark collar).
  // across is 0@center to 1@edge; meters across = deltaAcross * halfRib.
  float ribMetersA = uTrayGapX + 2.0 * uTrayGapPad;
  float ribMetersZ = uTrayGapZ + uTrayGapPad;
  float halfRibA = ribMetersA * 0.5;
  float halfRibZ = ribMetersZ * 0.5;
  float rivet = 0.0;
  float rivetRing = 0.0;
  if (gapA > 0.5) {
    float rivetR = halfRibA * 0.22;
    float rivetPitch = rivetR * 7.0;
    float alongM = (fract(vWorldPos.z / rivetPitch) - 0.5) * rivetPitch;
    float acrossM = (across - 0.74) * halfRibA;
    vec2 rf = vec2(acrossM, alongM) / max(rivetR, 1e-4);
    float onLip = smoothstep(0.28, 0.44, across) * (1.0 - smoothstep(0.96, 1.02, across));
    float cell = 1.0 - smoothstep(rivetR * 0.9, rivetR * 1.35, abs(alongM));
    float gate = onLip * cell;
    rivet = max(rivet, rivetHead(rf) * gate);
    rivetRing = max(rivetRing, rivetCollar(rf) * gate);
  }
  if (gapZ > 0.5) {
    float rivetR = halfRibZ * 0.22;
    float rivetPitch = rivetR * 7.0;
    float alongM = (fract(alongArc / rivetPitch) - 0.5) * rivetPitch;
    float acrossM = (across - 0.74) * halfRibZ;
    vec2 rf = vec2(alongM, acrossM) / max(rivetR, 1e-4);
    float onLip = smoothstep(0.28, 0.44, across) * (1.0 - smoothstep(0.96, 1.02, across));
    float cell = 1.0 - smoothstep(rivetR * 0.9, rivetR * 1.35, abs(alongM));
    float gate = onLip * cell;
    rivet = max(rivet, rivetHead(rf) * gate);
    rivetRing = max(rivetRing, rivetCollar(rf) * gate);
  }

  // --- Connecting joints at A×Z crossings (recessed plate + corner bolts) ---
  float joint = 0.0;
  float jointBolt = 0.0;
  float jointBoltRing = 0.0;
  if (gapA > 0.5 && gapZ > 0.5) {
    float plateA = 1.0 - smoothstep(0.0, 0.78, acrossA);
    float plateZ = 1.0 - smoothstep(0.0, 0.78, acrossZ);
    float plate = plateA * plateZ;
    float seamA = 1.0 - smoothstep(0.006, 0.035, abs(acrossA - 0.38));
    float seamZ = 1.0 - smoothstep(0.006, 0.035, abs(acrossZ - 0.38));
    float border = max(
      (1.0 - smoothstep(0.55, 0.72, acrossA)) * plateZ * step(0.15, acrossA),
      (1.0 - smoothstep(0.55, 0.72, acrossZ)) * plateA * step(0.15, acrossZ)
    );
    joint = max(plate * 0.7, plate * (0.35 + 0.65 * max(seamA, seamZ)));
    joint = max(joint, border * 0.85);
    float boltR = min(halfRibA, halfRibZ) * 0.28;
    vec2 b0 = vec2((acrossA - 0.30) * halfRibA, (acrossZ - 0.30) * halfRibZ) / boltR;
    vec2 b1 = vec2((acrossA - 0.70) * halfRibA, (acrossZ - 0.30) * halfRibZ) / boltR;
    vec2 b2 = vec2((acrossA - 0.30) * halfRibA, (acrossZ - 0.70) * halfRibZ) / boltR;
    vec2 b3 = vec2((acrossA - 0.70) * halfRibA, (acrossZ - 0.70) * halfRibZ) / boltR;
    jointBolt = max(jointBolt, rivetHead(b0) * plate);
    jointBolt = max(jointBolt, rivetHead(b1) * plate);
    jointBolt = max(jointBolt, rivetHead(b2) * plate);
    jointBolt = max(jointBolt, rivetHead(b3) * plate);
    jointBoltRing = max(jointBoltRing, rivetCollar(b0) * plate);
    jointBoltRing = max(jointBoltRing, rivetCollar(b1) * plate);
    jointBoltRing = max(jointBoltRing, rivetCollar(b2) * plate);
    jointBoltRing = max(jointBoltRing, rivetCollar(b3) * plate);
  }

  // Soft gunmetal heads; strip spill is subtle so lit rivets stay metal, not lamps.
  // Joint bolts use pre-recess metal — plate is ~0.35× so same lift would read near-black.
  float rivetStrip = lightGate * stripGain * (1.0 - smoothstep(0.22, 0.90, acrossA));
  vec3 metalBeforeJoint = col;
  vec3 jointPlate = metalBeforeJoint * 0.35;
  col = mix(col, jointPlate, clamp(joint, 0.0, 1.0) * 0.95);
  vec3 rivetHeadCol = col * 1.56 + vec3(0.008, 0.009, 0.010);
  vec3 boltHeadCol = metalBeforeJoint * 1.78 + vec3(0.011, 0.012, 0.013);
  rivetHeadCol = mix(rivetHeadCol, rivetHeadCol * 1.05 + lightCol * 0.03, clamp(rivetStrip, 0.0, 1.0));
  boltHeadCol = mix(boltHeadCol, boltHeadCol * 1.05 + lightCol * 0.03, clamp(rivetStrip, 0.0, 1.0));
  col *= mix(1.0, 0.70, clamp(rivetRing, 0.0, 1.0));
  col *= mix(1.0, 0.82, clamp(jointBoltRing, 0.0, 1.0));
  col = mix(col, rivetHeadCol, clamp(rivet, 0.0, 1.0) * 0.56);
  col = mix(col, boltHeadCol, clamp(jointBolt, 0.0, 1.0) * 0.72);
  col += lightCol * clamp(rivet, 0.0, 1.0) * rivetStrip * 0.015;
  col += lightCol * clamp(jointBolt, 0.0, 1.0) * rivetStrip * 0.015;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

// Additive glow pass — NOT trayKeep-discarded, so halo can bleed onto grass beds.
const glowFrag = /* glsl */`
uniform float uCylRadius;
uniform float uCylAxisY;
uniform float uCylOpenZ;
uniform float uCylSpin;
uniform float uFieldMinX;
uniform float uFieldInvW;
uniform float uEarthDayFacing;
uniform float uTime;
${TRAY_GLSL}
${STRIP_RIB_GLSL}
${STRIP_ANIM_GLSL}

varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  if (uCylRadius <= 0.0 || uTrayActive < 0.5) discard;
  if (vWorldPos.z < uCylOpenZ) discard;

  const float TAU = 6.28318530718;
  float fieldCenterX = uFieldMinX + 0.5 / uFieldInvW;
  float ly = vWorldPos.y - uCylAxisY;
  float worldTh = atan(vWorldPos.x - fieldCenterX, -ly);
  float restTh = fract((worldTh - uCylSpin) / TAU + 1.0) * TAU;

  float alongArc = uCylRadius * restTh;
  float px = max(uTrayPitchX, 0.5);
  float pz = max(uTrayPitchZ, 0.5);
  float padZ = max(uTrayGapPad * 0.5 / pz, 0.0);
  float gapN = clamp(uTrayGapX / px, 0.0, 0.9);
  float gapZN = clamp(uTrayGapZ / pz, 0.0, 0.9);
  float gz = clamp(gapZN + padZ, 0.0, 0.95);
  float fz = fract(vWorldPos.z / pz);

  // Segment ends (match opaque strip inset) — glow continues past tips.
  float dayF = clamp(uEarthDayFacing, 0.0, 1.0);
  float inset = mix(0.42, 0.26, stripLengthT(dayF));
  float zLo = gz + inset;
  float zHi = 1.0 - padZ - inset;
  float dZ = 0.0;
  if (fz < zLo) dZ = (zLo - fz) * pz;
  else if (fz > zHi) dZ = (fz - zHi) * pz;

  // Lateral meters from nearest LIT rib trough (every A-rib is lit).
  float halfGap = gapN * 0.5;
  float litSpan = px;
  float nLit = floor((alongArc - halfGap * px) / litSpan + 0.5);
  float centreArc = nLit * litSpan + halfGap * px;
  float dLat = abs(alongArc - centreArc);

  float zGrade = smoothstep(uCylOpenZ + 28.0, uCylOpenZ + 1.5, vWorldPos.z);
  // Cool ice-blue core (less white punch than near-white).
  vec3 lightCol = mix(vec3(0.55, 0.78, 1.08), vec3(0.68, 0.88, 1.15), zGrade);

  // Soft capsule glow — continuous with opaque core (no on-core intensity dip /
  // dark edge trench). Slightly quieter fill so additive + opaque don't double.
  float dist = sqrt(dLat * dLat + dZ * dZ);
  float fill = exp(-dist / 0.95);
  float tip = exp(-dZ / 0.38) * exp(-dLat / 0.42) * smoothstep(0.0, 0.08, dZ);
  float intensity = fill * 0.28 + tip * 0.12;
  intensity *= stripPulse(dayF);
  if (intensity < 0.002) discard;

  gl_FragColor = vec4(lightCol * intensity, 1.0);
}
`

// Tray soil — full-tube beds. Drawn just OUTSIDE grass feet (r > R) so cut
// stubs at R stay in front; the rib shell at 0.988·R was eating them.
const soilFrag = /* glsl */`
uniform float uCylRadius;
uniform float uCylAxisY;
uniform float uCylOpenZ;
uniform float uCylSpin;
uniform float uFieldMinX;
uniform float uFieldInvW;
uniform float uEarthDayFacing;
${TRAY_GLSL}

varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec2 vUv;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float valueNoise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n00 = hash21(c);
  float n10 = hash21(c + vec2(1.0, 0.0));
  float n01 = hash21(c + vec2(0.0, 1.0));
  float n11 = hash21(c + vec2(1.0, 1.0));
  return mix(mix(n00, n10, f.x), mix(n01, n11, f.x), f.y);
}

void main() {
  if (uCylRadius <= 0.0 || uTrayActive < 0.5) discard;
  if (vWorldPos.z < uCylOpenZ) discard;

  const float TAU = 6.28318530718;
  float fieldCenterX = uFieldMinX + 0.5 / uFieldInvW;
  float ly = vWorldPos.y - uCylAxisY;
  float worldTh = atan(vWorldPos.x - fieldCenterX, -ly);
  float restTh = fract((worldTh - uCylSpin) / TAU + 1.0) * TAU;
  float keep = trayKeep(vec2(0.0, vWorldPos.z), restTh);
  if (keep < 0.5) discard;

  float dayF = clamp(uEarthDayFacing, 0.0, 1.0);
  float zGrade = smoothstep(uCylOpenZ + 28.0, uCylOpenZ + 1.5, vWorldPos.z);
  vec3 soilFar = vec3(0.006 + 0.008 * dayF, 0.004 + 0.005 * dayF, 0.003 + 0.004 * dayF);
  vec3 soilNear = vec3(0.003 + 0.003 * dayF, 0.002 + 0.002 * dayF, 0.0015 + 0.0015 * dayF);
  vec3 col = mix(soilNear, soilFar, zGrade * 0.35);
  float g = valueNoise(vec2(restTh * uCylRadius * 0.35, vWorldPos.z * 0.35));
  col *= mix(0.82, 0.95, g);
  col *= mix(0.28, 0.72, dayF);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

const hotMats = import.meta.hot?.data?.deckMats ?? new Set()
if (import.meta.hot) import.meta.hot.data.deckMats = hotMats

export function createTiangongDeck({ scene, fieldBounds }) {
  const { fieldMinZ, fieldMaxZ, fieldMinX, fieldMaxX } = fieldBounds
  const len = Math.max(fieldMaxZ - fieldMinZ, 1)

  const root = new THREE.Group()
  root.visible = false
  scene.add(root)

  const geo = new THREE.CylinderGeometry(1, 1, 1, SEG_RADIAL, SEG_LEN, true)
  const uniforms = {
    uCylRadius: { value: 0 },
    uCylAxisY: { value: TIANGONG_CYL_AXIS_Y_DEFAULT },
    uCylOpenZ: { value: TIANGONG_CYL_OPEN_Z_DEFAULT },
    uCylSpin: { value: 0 },
    uFieldMinX: { value: fieldMinX },
    uFieldInvW: { value: 1 / Math.max(fieldMaxX - fieldMinX, 1e-3) },
    uEarthDayFacing: { value: 1.0 },
    uTime: { value: 0 },
    uMetalMap: { value: _fallbackMetal },
    uHullTint: { value: _hullTint.clone() },
    uDarkTint: { value: _darkTint.clone() },
    uLitTint: { value: _litTint.clone() },
    uStripLengthT: { value: 0 },
    uStripTransition: { value: 0 },
    ...trayUniforms(false),
  }
  const mat = new THREE.ShaderMaterial({
    vertexShader: deckVert,
    fragmentShader: deckFrag,
    uniforms,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    // Same tonemap path as Cupola MeshBasic rim.
    toneMapped: true,
  })
  const soilMat = new THREE.ShaderMaterial({
    vertexShader: deckVert,
    fragmentShader: soilFrag,
    uniforms,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: true,
    toneMapped: true,
  })
  // Additive glow: no tray discard. depthTest OFF — grass blades grow inward
  // past this shell (~0.2 m) and would otherwise hard-clip the halo.
  // toneMapped OFF — ACES was crushing soft additive spill on mid-green grass
  // so the halo looked hard-cut at the rib edge.
  const glowMat = new THREE.ShaderMaterial({
    vertexShader: deckVert,
    fragmentShader: glowFrag,
    uniforms,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  hotMats.add(mat)
  hotMats.add(soilMat)
  hotMats.add(glowMat)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  root.add(mesh)
  // Outside grass feet (R) so stubs depth-test in front of the dirt.
  const soilMesh = new THREE.Mesh(geo, soilMat)
  soilMesh.frustumCulled = false
  soilMesh.renderOrder = 1
  root.add(soilMesh)
  const glowMesh = new THREE.Mesh(geo, glowMat)
  glowMesh.frustumCulled = false
  glowMesh.renderOrder = 6
  root.add(glowMesh)

  function applyPose(spin = 0) {
    const axisY = terrainState.cylAxisY || TIANGONG_CYL_AXIS_Y_DEFAULT
    const openZ = terrainState.cylOpenZ ?? TIANGONG_CYL_OPEN_Z_DEFAULT
    const cylR = terrainState.cylRadius || TIANGONG_CYL_RADIUS_DEFAULT
    const midZ = (fieldMinZ + fieldMaxZ) * 0.5
    // Ribs match Cupola junction (0.988). Soil sits just outside grass at R.
    const r = cylR * 0.988
    const rSoil = cylR * 1.003
    const rGlow = cylR * 0.986
    mesh.rotation.x = Math.PI / 2
    mesh.position.set(0, axisY, midZ)
    mesh.scale.set(r, len, r)
    soilMesh.rotation.x = Math.PI / 2
    soilMesh.position.set(0, axisY, midZ)
    soilMesh.scale.set(rSoil, len, rSoil)
    glowMesh.rotation.x = Math.PI / 2
    glowMesh.position.set(0, axisY, midZ)
    glowMesh.scale.set(rGlow, len, rGlow)
    uniforms.uCylRadius.value = cylR
    uniforms.uCylAxisY.value = axisY
    uniforms.uCylOpenZ.value = openZ
    uniforms.uCylSpin.value = spin
  }
  applyPose(0)

  function sync(view, spin = 0) {
    const on = view === TIANGONG_VIEW
    root.visible = on
    // Same pad as grass so deck fills both bed-edge insets (no one-sided void).
    syncTrayUniforms(uniforms, on, on ? TRAY_GAP_PAD : 0)
    if (on) applyPose(spin)
  }

  function update(spin, dayFacing = 1, elapsed = 0, stripAnim = null, opts = null) {
    if (!root.visible) return
    applyPose(spin)
    uniforms.uEarthDayFacing.value = dayFacing
    uniforms.uTime.value = elapsed
    if (opts?.metalMap && uniforms.uMetalMap.value !== opts.metalMap) {
      uniforms.uMetalMap.value = opts.metalMap
    }
    if (opts?.hullTint) uniforms.uHullTint.value.copy(opts.hullTint)
    if (opts?.darkTint) uniforms.uDarkTint.value.copy(opts.darkTint)
    if (opts?.litTint) uniforms.uLitTint.value.copy(opts.litTint)
    if (stripAnim) {
      uniforms.uStripLengthT.value = stripAnim.lengthT
      uniforms.uStripTransition.value = stripAnim.transitioning ? 1 : 0
    }
  }

  function dispose() {
    hotMats.delete(mat)
    hotMats.delete(soilMat)
    hotMats.delete(glowMat)
    if (root.parent) root.parent.remove(root)
    geo.dispose()
    mat.dispose()
    soilMat.dispose()
    glowMat.dispose()
  }

  return { root, mesh, sync, update, dispose }
}

if (import.meta.hot) {
  import.meta.hot.accept()
  for (const m of hotMats) {
    const isGlow = m.blending === THREE.AdditiveBlending
    const isSoil = !isGlow && m.fragmentShader.includes('Tray soil')
    m.vertexShader = deckVert
    m.fragmentShader = isGlow ? glowFrag : isSoil ? soilFrag : deckFrag
    if (isGlow) {
      m.depthTest = false
      m.depthWrite = false
      m.toneMapped = false
    } else {
      m.toneMapped = true
    }
    m.needsUpdate = true
  }
}
