/**
 * Tiangong tray-gap deck — Cupola / growth-chamber rib liner between grass beds.
 * Layered channel+bevel, discrete bolts, channel hose runs, sparse light strips.
 * Grass trays discarded; window lip untouched.
 */

import * as THREE from 'three'
import { TIANGONG_VIEW } from './scene.js'
import { TRAY_GLSL, trayUniforms, syncTrayUniforms, TRAY_GAP_PAD } from '../game/tiangong.js'
import {
  terrainState,
  TIANGONG_CYL_AXIS_Y_DEFAULT,
  TIANGONG_CYL_RADIUS_DEFAULT,
  TIANGONG_CYL_OPEN_Z_DEFAULT,
} from './terrain.js'

const SEG_RADIAL = 96
const SEG_LEN = 48

const deckVert = /* glsl */`
varying vec3 vWorldPos;
varying vec3 vNormalW;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normalize(position));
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
${TRAY_GLSL}

varying vec3 vWorldPos;
varying vec3 vNormalW;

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

// Soft bolt head only — no bright rim (rim×dual-lip became 4 vertical grey streaks).
float boltDisc(vec2 f, float rHead) {
  vec2 a = abs(f);
  float hex = max(a.x * 0.866 + a.y * 0.5, a.y);
  return 1.0 - smoothstep(rHead * 0.45, rHead, hex);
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

  // Z grade: match dark Cupola rim at openZ → slightly darker toward camera.
  // Rim/hull screens as charcoal (~L45–65), NOT lit mid-grey — colNear was too bright.
  float zGrade = smoothstep(uCylOpenZ + 28.0, uCylOpenZ + 1.5, vWorldPos.z);
  float dayF = clamp(uEarthDayFacing, 0.0, 1.0);
  vec3 colNear = vec3(0.20, 0.22, 0.26); // ≈ matHull / outer rim charcoal
  vec3 colFar  = mix(vec3(0.055, 0.06, 0.075), vec3(0.10, 0.105, 0.12), dayF);
  vec3 col = mix(colFar, colNear, zGrade);

  // Soft trough — keep subtle; don't blow the Z grade.
  float channel = 1.0 - smoothstep(0.0, 0.42, across);
  float midPlate = smoothstep(0.28, 0.5, across) * (1.0 - smoothstep(0.58, 0.78, across));
  float lip = smoothstep(0.58, 0.82, across) * (1.0 - smoothstep(0.9, 1.02, across));
  float plateJoin = smoothstep(0.48, 0.56, across) * (1.0 - smoothstep(0.6, 0.7, across));

  float grain = valueNoise(vec2(alongArc * 3.5, vWorldPos.z * 3.5));
  col *= mix(0.96, 1.04, grain);

  // Layered Cupola / growth-chamber profile.
  col = mix(col, col * 0.42, channel * 0.85);
  col = mix(col, col * 1.12 + vec3(0.008, 0.01, 0.014), midPlate * 0.55);
  col = mix(col, col * 1.18 + vec3(0.012, 0.014, 0.02), lip * 0.5);
  col *= mix(1.0, 0.62, plateJoin * 0.7);

  // Recessed mounting rail in trough.
  float railA = gapA * (1.0 - smoothstep(0.0, 0.18, acrossA));
  float railZ = gapZ * (1.0 - smoothstep(0.0, 0.18, acrossZ));
  col = mix(col, col * 0.55, max(railA, railZ) * channel * 0.55);

  // --- Ordered discrete bolts (Cupola / chamber: lip rows, not continuous streaks) ---
  float boltPitch = 0.85;
  float bolt = 0.0;
  float lipAcross = 0.74;

  // Arc ribs: bolts march along Z on both lips.
  if (gapA > 0.5) {
    float fZ = fract(vWorldPos.z / boltPitch) - 0.5;
    float alongGate = 1.0 - smoothstep(0.12, 0.26, abs(fZ));
    float onLip = 1.0 - smoothstep(0.035, 0.095, abs(across - lipAcross));
    bolt = max(bolt, boltDisc(vec2((across - lipAcross) * 10.0, fZ * 1.7), 0.2) * onLip * alongGate);
  }
  // Z ribs: bolts march along arc.
  if (gapZ > 0.5) {
    float fA = fract(alongArc / boltPitch) - 0.5;
    float alongGate = 1.0 - smoothstep(0.12, 0.26, abs(fA));
    float onLip = 1.0 - smoothstep(0.035, 0.095, abs(across - lipAcross));
    bolt = max(bolt, boltDisc(vec2(fA * 1.7, (across - lipAcross) * 10.0), 0.2) * onLip * alongGate);
  }
  if (gapA > 0.5 && gapZ > 0.5) {
    float nearCross = (1.0 - smoothstep(0.0, 0.4, acrossA))
                    * (1.0 - smoothstep(0.0, 0.4, acrossZ));
    vec2 jc = fract(vec2(alongArc, vWorldPos.z) / boltPitch) - 0.5;
    float cellHit = 1.0 - smoothstep(0.08, 0.24, length(jc));
    bolt = max(bolt, boltDisc(jc * 1.35, 0.22) * nearCross * cellHit * 0.75);
  }

  // Gunmetal heads — readable against charcoal, still not streak-white.
  vec3 boltCol = mix(vec3(0.38, 0.4, 0.46), vec3(0.52, 0.56, 0.62), zGrade);
  col = mix(col, boltCol, clamp(bolt, 0.0, 1.0) * 0.85);

  // --- Hose / cable runs in the channel (always on, high contrast) ---
  // Dark braid + blue conduit sit in the trough on every rib.
  float hoseAlong = gapA > 0.5 ? vWorldPos.z : alongArc;
  float hoseCore = 1.0 - smoothstep(0.0, 0.16, across); // in trough
  // Primary dark hose — lighter than trough so it reads as a tube.
  float hose1 = hoseCore * (1.0 - smoothstep(0.02, 0.09, abs(across - 0.1)));
  float braid = 0.5 + 0.5 * sin(hoseAlong * 32.0);
  vec3 hoseCol = vec3(0.14, 0.15, 0.18) * mix(0.75, 1.2, braid);
  // Specular ridge on hose top.
  hoseCol += vec3(0.08, 0.09, 0.11) * (1.0 - smoothstep(0.0, 0.04, abs(across - 0.1)));
  col = mix(col, hoseCol, hose1 * 0.95);
  // Blue Cupola-style conduit beside it.
  float hose2 = hoseCore * (1.0 - smoothstep(0.02, 0.08, abs(across - 0.26)));
  vec3 blueCol = vec3(0.22, 0.48, 0.78);
  blueCol += vec3(0.1, 0.15, 0.2) * (1.0 - smoothstep(0.0, 0.035, abs(across - 0.26)));
  col = mix(col, blueCol, hose2 * 0.9);
  // Metal clip rings at fixed interval along every hose.
  float clipF = fract(hoseAlong / 0.7) - 0.5;
  float clip = hoseCore * (1.0 - smoothstep(0.06, 0.14, abs(clipF)))
             * (1.0 - smoothstep(0.0, 0.32, across));
  col = mix(col, vec3(0.5, 0.53, 0.58), clip * 0.85);

  // --- Light strips on vertical (A) ribs — Cupola-style segments between Z-bands.
  // Centered in the trough; stop short of horizontal ribs so gaps read clearly.
  float edgeDistZ = 0.0;
  if (fz > gz && fz < 1.0 - padZ) {
    edgeDistZ = min(fz - gz, (1.0 - padZ) - fz);
  }
  float alongClear = smoothstep(0.04, 0.12, edgeDistZ);
  float lightGate = gapA * alongClear;
  float lightCore = lightGate * (1.0 - smoothstep(0.02, 0.08, acrossA));
  vec3 lightCol = mix(vec3(0.78, 0.9, 1.05), vec3(0.95, 1.0, 1.12), zGrade);

  // Rare label plate (grid-aligned, quiet).
  vec2 labelCell = floor(vec2(alongArc / px, vWorldPos.z / (pz * 2.0)));
  float wantLabel = step(0.94, hash21(labelCell + 5.1)) * gapA * (1.0 - gapZ);
  float labelMask = wantLabel
    * (1.0 - smoothstep(0.08, 0.22, abs(across - 0.4)))
    * (1.0 - smoothstep(0.15, 0.38, abs(fract(vWorldPos.z / (pz * 2.0)) - 0.5)));
  col = mix(col, vec3(0.55, 0.56, 0.58) * mix(0.7, 1.0, zGrade), labelMask * 0.4);

  // Soft wrap — trough AO, lip catch without knife-edge streaks.
  // Earthshine from the porthole dims when night faces the window.
  vec3 N = normalize(vNormalW);
  vec3 Ldir = normalize(vec3(0.05, 0.28, 0.96));
  float ndl = abs(dot(N, Ldir));
  float wrap = 0.6 + 0.4 * ndl;
  wrap *= mix(1.0, 0.62, channel);
  wrap *= mix(1.0, 1.08, lip * ndl);
  wrap *= mix(0.78, 1.0, dayF);
  col *= wrap;
  // Tiny matte sheen on lips / bolts only.
  float sheen = pow(ndl, 24.0) * (lip * 0.12 + bolt * 0.18);
  col += vec3(0.06, 0.07, 0.09) * sheen;

  // Stay on rim charcoal into the junction — no bright flange lift.
  col = mix(col, colNear * (0.85 + 0.15 * ndl), endFlange * 0.5);

  // Bright strip core; soft spill lives on the additive pass.
  col = mix(col, lightCol, lightCore * 0.92);
  col += lightCol * lightCore * 0.55;

  gl_FragColor = vec4(col, 1.0);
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
${TRAY_GLSL}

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
  float padN = max(uTrayGapPad / px, 0.0);
  float padZ = max(uTrayGapPad * 0.5 / pz, 0.0);
  float gapN = clamp(uTrayGapX / px, 0.0, 0.9);
  float gapZN = clamp(uTrayGapZ / pz, 0.0, 0.9);
  float gx = clamp(gapN + padN, 0.0, 0.95);
  float gz = clamp(gapZN + padZ, 0.0, 0.95);
  float fx = fract(alongArc / px);
  float fz = fract(vWorldPos.z / pz);

  float gapA = (fx < gx || fx > 1.0 - padN) ? 1.0 : 0.0;
  float gapZ = (fz < gz || fz > 1.0 - padZ) ? 1.0 : 0.0;

  // Across on vertical rib (0 = trough center).
  float ribW = gapN + 2.0 * padN;
  float acrossA = 1.0;
  if (gapA > 0.5 && ribW > 1e-4) {
    float ribPos = fx >= 1.0 - padN ? fx - (1.0 - padN) : padN + fx;
    acrossA = abs(ribPos - ribW * 0.5) / max(ribW * 0.5, 1e-3);
  }

  // Segment ends (match opaque strip inset) — glow continues past tips.
  float inset = 0.08;
  float zLo = gz + inset;
  float zHi = 1.0 - padZ - inset;
  float dZ = 0.0;
  if (fz < zLo) dZ = (zLo - fz) * pz;
  else if (fz > zHi) dZ = (fz - zHi) * pz;

  // Lateral meters from strip center (trough of nearest A-rib).
  float dLat = 1e3;
  if (gapA > 0.5 && ribW > 1e-4) {
    dLat = acrossA * ribW * 0.5 * px;
  } else if (fx >= gx && fx <= 1.0 - padN) {
    dLat = (ribW * 0.5 + min(fx - gx, (1.0 - padN) - fx)) * px;
  }

  float zGrade = smoothstep(uCylOpenZ + 28.0, uCylOpenZ + 1.5, vWorldPos.z);
  vec3 lightCol = mix(vec3(0.42, 0.58, 0.72), vec3(0.58, 0.74, 0.88), zGrade);

  // Tight bloom from the whole segment including ends (capsule falloff).
  float dist = sqrt(dLat * dLat + dZ * dZ);
  float fill = exp(-dist / 0.28);
  // Quiet on the bright core; faint fill off-strip and past the tips.
  float onCore = gapA * step(zLo, fz) * step(fz, zHi) * (1.0 - smoothstep(0.0, 0.07, dLat));
  float tip = exp(-dZ / 0.22) * exp(-dLat / 0.24) * smoothstep(0.0, 0.06, dZ);
  float intensity = fill * mix(0.07, 0.015, onCore) + tip * 0.05;
  if (intensity < 0.004) discard;

  gl_FragColor = vec4(lightCol * intensity, 1.0);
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
  hotMats.add(glowMat)
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  root.add(mesh)
  const glowMesh = new THREE.Mesh(geo, glowMat)
  glowMesh.frustumCulled = false
  glowMesh.renderOrder = 6
  root.add(glowMesh)

  function applyPose(spin = 0) {
    const axisY = terrainState.cylAxisY || TIANGONG_CYL_AXIS_Y_DEFAULT
    const openZ = terrainState.cylOpenZ ?? TIANGONG_CYL_OPEN_Z_DEFAULT
    const cylR = terrainState.cylRadius || TIANGONG_CYL_RADIUS_DEFAULT
    const midZ = (fieldMinZ + fieldMaxZ) * 0.5
    // Glow slightly inside the deck so depth test accepts it over grass/deck.
    const r = cylR * 0.988
    const rGlow = cylR * 0.986
    mesh.rotation.x = Math.PI / 2
    mesh.position.set(0, axisY, midZ)
    mesh.scale.set(r, len, r)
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

  function update(spin, dayFacing = 1) {
    if (!root.visible) return
    applyPose(spin)
    uniforms.uEarthDayFacing.value = dayFacing
  }

  function dispose() {
    hotMats.delete(mat)
    hotMats.delete(glowMat)
    if (root.parent) root.parent.remove(root)
    geo.dispose()
    mat.dispose()
    glowMat.dispose()
  }

  return { root, mesh, sync, update, dispose }
}

if (import.meta.hot) {
  import.meta.hot.accept()
  for (const m of hotMats) {
    const isGlow = m.blending === THREE.AdditiveBlending
    m.vertexShader = deckVert
    m.fragmentShader = isGlow ? glowFrag : deckFrag
    if (isGlow) {
      m.depthTest = false
      m.depthWrite = false
      m.toneMapped = false
    }
    m.needsUpdate = true
  }
}
