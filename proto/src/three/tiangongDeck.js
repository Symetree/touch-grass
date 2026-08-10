/**
 * Tiangong tray-gap deck — full-tube liner that draws only in the gaps between
 * grass beds. Gives Cupola / ISS materiality (charcoal panels, seams, rivets,
 * cable channels, cool rim flecks) so gaps stop reading as empty void.
 *
 * Grass trays are discarded; the window lip is untouched.
 */

import * as THREE from 'three'
import { TIANGONG_VIEW } from './scene.js'
import { TRAY_GLSL, trayUniforms, syncTrayUniforms } from '../game/tiangong.js'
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

void main() {
  if (uCylRadius <= 0.0 || uTrayActive < 0.5) discard;

  // Must match grass: θ ∈ [0, 2π), foot at (centerX + R·sinθ, axisY − R·cosθ).
  // atan returns [-π, π]; raw R·θ desyncs ribs from patches when 2πR/pitchX
  // is non-integer (reads as left gap / right overflow).
  const float TAU = 6.28318530718;
  float fieldCenterX = uFieldMinX + 0.5 / uFieldInvW;
  float ly = vWorldPos.y - uCylAxisY;
  float worldTh = atan(vWorldPos.x - fieldCenterX, -ly);
  float restTh = fract((worldTh - uCylSpin) / TAU + 1.0) * TAU;

  float keep = trayKeep(vec2(0.0, vWorldPos.z), restTh);
  // Solid end flange at the porthole — joins the window junction (same length).
  float endFlange = 1.0 - smoothstep(uCylOpenZ + 0.02, uCylOpenZ + 1.05, vWorldPos.z);
  if (keep > 0.5 && endFlange < 0.02) discard;
  if (vWorldPos.z < uCylOpenZ) discard;

  float alongArc = uCylRadius * restTh;
  float px = max(uTrayPitchX, 0.5);
  float pz = max(uTrayPitchZ, 0.5);
  float gx = clamp(uTrayGapX / px, 0.0, 0.9);
  float gz = clamp(uTrayGapZ / pz, 0.0, 0.9);
  float fx = fract(alongArc / px);
  float fz = fract(vWorldPos.z / pz);

  float gapA = 1.0 - step(gx, fx);
  float gapZ = 1.0 - step(gz, fz);

  vec3 col = vec3(0.09, 0.095, 0.11);
  float brush = valueNoise(vec2(alongArc * 0.35, vWorldPos.z * 2.4)) * 0.55
              + valueNoise(vec2(alongArc * 1.1, vWorldPos.z * 6.0)) * 0.45;
  col *= mix(0.85, 1.12, brush);
  float circ = valueNoise(vec2(alongArc * 3.5, vWorldPos.z * 0.2));
  col += vec3(0.015, 0.018, 0.022) * circ;

  float seamA = 1.0 - smoothstep(0.0, 0.012, abs(fx - gx * 0.5));
  float seamZ = 1.0 - smoothstep(0.0, 0.02, abs(fz - gz * 0.5));
  float seam = max(seamA * gapA, seamZ * gapZ);
  col *= mix(1.0, 0.40, seam * 0.95);

  float edgeBandA = gapA * (1.0 - smoothstep(0.0, 0.06, min(fx, gx - fx)));
  float edgeBandZ = gapZ * (1.0 - smoothstep(0.0, 0.08, min(fz, gz - fz)));
  float lip = max(edgeBandA, edgeBandZ);
  col = mix(col, col * vec3(1.45, 1.5, 1.58) + vec3(0.035, 0.04, 0.05), lip * 0.62);

  float channel = max(
    gapA * (1.0 - smoothstep(0.0, gx * 0.22, abs(fx - gx * 0.5))),
    gapZ * (1.0 - smoothstep(0.0, gz * 0.22, abs(fz - gz * 0.5)))
  );
  col = mix(col, vec3(0.035, 0.038, 0.045), channel * 0.75);
  float cable = step(0.82, hash21(floor(vec2(alongArc * 1.2, vWorldPos.z * 1.2))))
              * channel;
  col = mix(col, vec3(0.10, 0.22, 0.42), cable * 0.55);
  float cableW = step(0.88, hash21(floor(vec2(alongArc * 1.2, vWorldPos.z * 1.2)) + 3.1))
               * channel;
  col = mix(col, vec3(0.35, 0.37, 0.40), cableW * 0.4);

  float rivetU = alongArc / 0.55;
  float rivetV = vWorldPos.z / 0.55;
  float nearEdgeA = gapA * (
    smoothstep(0.02, 0.0, fx) + smoothstep(0.02, 0.0, gx - fx)
  );
  nearEdgeA = clamp(nearEdgeA, 0.0, 1.0);
  float nearEdgeZ = gapZ * (
    smoothstep(0.025, 0.0, fz) + smoothstep(0.025, 0.0, gz - fz)
  );
  nearEdgeZ = clamp(nearEdgeZ, 0.0, 1.0);
  vec2 rivCell = floor(vec2(rivetU, rivetV));
  vec2 rivF = fract(vec2(rivetU, rivetV)) - 0.5;
  float rivDist = length(rivF);
  float rivOn = step(0.55, hash21(rivCell));
  float rivet = rivOn * (1.0 - smoothstep(0.08, 0.16, rivDist)) * max(nearEdgeA, nearEdgeZ);
  col = mix(col, vec3(0.42, 0.45, 0.52), rivet * 0.9);
  col += vec3(0.12, 0.13, 0.15) * rivet * (1.0 - smoothstep(0.0, 0.06, rivDist));

  float cross = gapA * gapZ;
  vec2 padCell = floor(vec2(alongArc / px, vWorldPos.z / pz));
  float padWant = step(0.72, hash21(padCell + 9.0)) * cross;
  float padMask = padWant * (1.0 - smoothstep(0.15, 0.42, length(fract(vec2(alongArc / px, vWorldPos.z / pz)) - 0.5)));
  vec2 q = fract(vec2(alongArc, vWorldPos.z) * 1.8) - 0.5;
  float quilt = abs(q.x) + abs(q.y);
  vec3 padCol = vec3(0.28, 0.25, 0.20) * mix(0.9, 1.05, valueNoise(vec2(alongArc, vWorldPos.z) * 3.0));
  padCol *= mix(0.8, 1.0, smoothstep(0.15, 0.45, quilt));
  col = mix(col, padCol, padMask * 0.75);

  // Volume: soft key + specular glints so dark ribs still read as 3D beams.
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(vec3(0.12, 0.62, 0.78));
  float wrap = 0.48 + 0.52 * abs(dot(N, L));
  col *= wrap;
  vec3 H = normalize(L + vec3(0.0, 0.15, 1.0));
  float spec = pow(clamp(abs(dot(N, H)), 0.0, 1.0), 32.0);
  col += vec3(0.16, 0.18, 0.22) * spec * 0.5;
  float streak = pow(1.0 - abs(N.z), 2.5);
  col += vec3(0.05, 0.055, 0.07) * streak * 0.35;
  float openProx = smoothstep(uCylOpenZ + 18.0, uCylOpenZ + 1.0, vWorldPos.z);
  // Cool Earthshine spill on ribs near the porthole.
  col += vec3(0.045, 0.08, 0.14) * openProx * 0.55;
  col = mix(col, col * vec3(0.88, 0.94, 1.12), openProx * 0.35);

  gl_FragColor = vec4(col, 1.0);
}
`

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
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  root.add(mesh)

  function applyPose(spin = 0) {
    const axisY = terrainState.cylAxisY || TIANGONG_CYL_AXIS_Y_DEFAULT
    const openZ = terrainState.cylOpenZ ?? TIANGONG_CYL_OPEN_Z_DEFAULT
    const cylR = terrainState.cylRadius || TIANGONG_CYL_RADIUS_DEFAULT
    const midZ = (fieldMinZ + fieldMaxZ) * 0.5
    // Radius inside the bed so gap deck sits in front of trough ground.
    const r = cylR * 0.988
    mesh.rotation.x = Math.PI / 2
    mesh.position.set(0, axisY, midZ)
    mesh.scale.set(r, len, r)
    uniforms.uCylRadius.value = cylR
    uniforms.uCylAxisY.value = axisY
    uniforms.uCylOpenZ.value = openZ
    uniforms.uCylSpin.value = spin
  }
  applyPose(0)

  function sync(view, spin = 0) {
    const on = view === TIANGONG_VIEW
    root.visible = on
    syncTrayUniforms(uniforms, on)
    if (on) applyPose(spin)
  }

  function update(spin) {
    if (!root.visible) return
    applyPose(spin)
  }

  function dispose() {
    if (root.parent) root.parent.remove(root)
    geo.dispose()
    mat.dispose()
  }

  return { root, mesh, sync, update, dispose }
}
