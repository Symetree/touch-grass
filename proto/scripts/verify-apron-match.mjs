/**
 * Compare the road edge in a screenshot against roadEdgeXJS, in world units.
 *
 * Finds the sub-pixel concrete→asphalt crossing on each row, unprojects it onto
 * the ground plane, and diffs against the lot's own apron polyline. Rows where
 * grass overhangs the edge are skipped — blades bias the crossing by pixels.
 *
 * Run: node scripts/verify-apron-match.mjs <shot.png> [--shot-width W]
 *                                          [--render-width W] [--tolerance U]
 */
import * as THREE from 'three'
import { readPng, pixelAt, luma, autoThreshold } from './lib/png.mjs'
import { roadEdgeXJS, lotState } from '../src/game/lot.js'
import {
  CAM_INTRO_END_Y, CAM_INTRO_END_Z, CAM_LOOK_Y, CAM_LOOK_Z,
  CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT,
} from '../src/three/scene.js'

const args = process.argv.slice(2)
const file = args[0]
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1] }
if (!file) {
  console.error('usage: node scripts/verify-apron-match.mjs <shot.png> [--shot-width W] [--render-width W] [--tolerance U]')
  process.exit(1)
}
const img = readPng(file)
const SHOT_W = Number(flag('shot-width', img.W))
const RENDER_W = Number(flag('render-width', img.W))
const RENDER_H = Math.round(RENDER_W / FIELD_REFERENCE_ASPECT)
const OFF = (RENDER_W - SHOT_W) / 2
// The joint inked along the edge reaches ~1.4px into the asphalt, so the tone
// leaves the road band that far out from the true edge.
const EDGE_BIAS_PX = 1.4
// The chamfer runs obliquely on screen and has the kerb's inner joint and the
// wing's joint crowding within ~2u, which at that depth is only ~16px — so the
// image can pin the edge to about a third of a unit there. LOT_DEFAULTS is
// gated far tighter than this by verify-lot-zones §3b, which compares
// roadEdgeXJS against the trace analytically.
const tolerance = Number(flag('tolerance', 0.4))

const camera = new THREE.PerspectiveCamera(CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT, 0.1, 200)
camera.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
camera.lookAt(0, CAM_LOOK_Y, CAM_LOOK_Z)
camera.updateProjectionMatrix()
camera.updateMatrixWorld(true)
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const ray = new THREE.Ray(), hit = new THREE.Vector3(), ndc = new THREE.Vector3()

function world(shotX, shotY) {
  ndc.set(((shotX + OFF) / RENDER_W) * 2 - 1, -((shotY / RENDER_H) * 2 - 1), 0.5)
  ndc.unproject(camera)
  ray.origin.copy(camera.position)
  ray.direction.copy(ndc).sub(camera.position).normalize()
  if (ray.direction.y >= -1e-6 || !ray.intersectPlane(plane, hit)) return null
  return { x: hit.x, z: hit.z }
}

const isGrass = (r, g, b) => g > r + 8 && g > b + 20
const at = (x, y) => pixelAt(img, x, y)

/** world XZ → shot pixel, for anchoring the tone split to known surfaces */
function shotPixel(wx, wz) {
  const v = new THREE.Vector3(wx, 0, wz).project(camera)
  return {
    x: Math.round(((v.x + 1) / 2) * RENDER_W - OFF),
    y: Math.round(((1 - v.y) / 2) * RENDER_H),
  }
}
function toneAt(wx, wz) {
  const p = shotPixel(wx, wz)
  const vals = []
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const x = p.x + dx, y = p.y + dy
      if (x < 0 || y < 0 || x >= img.W || y >= img.H) continue
      const [r, g, b] = at(x, y)
      if (isGrass(r, g, b)) continue
      vals.push(luma(r, g, b))
    }
  }
  if (!vals.length) return null
  vals.sort((a, b) => a - b)
  return vals[Math.floor(vals.length / 2)]
}

// Anchor the split near the asphalt rather than midway between the two tones:
// the apron's wing is shaded partway down, so a midpoint split reads the wing
// itself as road and the crossing lands ~2u inside the driveway.
const roadTone = toneAt(34, -60)
const slabTone = toneAt(4, -60)
const split = (roadTone != null && slabTone != null && slabTone - roadTone > 12)
  ? roadTone + (slabTone - roadTone) * 0.35
  : autoThreshold(img)

// Walking out from the asphalt is the only reliable direction now that joints
// are inked: coming the other way, the kerb's inner joint sits one world unit
// short of the edge and reads darker than the road, so a concrete→dark scan
// latches onto it and reports the edge ~1.5u too far in.
const ROAD_BAND = 14

/** sub-pixel road→paving crossing on a row, or NaN if grass fouls it */
function edgeAt(y) {
  let prev = null
  let onRoad = 0
  for (let x = img.W - 12; x > Math.floor(img.W * 0.4); x--) {
    const [r, g, b] = at(x, y)
    if (isGrass(r, g, b)) return NaN
    const L = luma(r, g, b)
    if (Math.abs(L - roadTone) <= ROAD_BAND) { onRoad++; prev = L; continue }
    // Needs a real stretch of road behind it, else this is grit or a fleck.
    if (onRoad < 8 || prev === null) { onRoad = 0; prev = L; continue }
    // Crossing sits where the tone leaves the road band, between x and x+1.
    const from = Math.abs(prev - roadTone)
    const to = Math.abs(L - roadTone)
    const t = (ROAD_BAND - from) / Math.max(to - from, 1e-6)
    return x + 1 - t + EDGE_BIAS_PX
  }
  return NaN
}

// Build the measured z → world x profile. Shadows and the sidewalk's far edge
// can also read as concrete→dark, so only keep crossings near the kerb line.
const NEAR_KERB = 4
const samples = []
for (let y = 0; y < RENDER_H; y++) {
  const ex = edgeAt(y)
  if (Number.isNaN(ex)) continue
  const w = world(ex, y)
  if (!w) continue
  if (Math.abs(w.x - lotState.kerbMaxX) > NEAR_KERB) continue
  samples.push(w)
}
samples.sort((a, b) => a.z - b.z)

// Grass overhang drops whole runs of rows, and the apron's near corner steps a
// full unit — interpolating across such a gap invents an edge that is neither.
const MAX_GAP_Z = 1.5

function measuredAt(z) {
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].z < z) continue
    const a = samples[i - 1], b = samples[i]
    if (a.z > z) return null
    if (b.z - a.z > MAX_GAP_Z) return null
    const t = (z - a.z) / Math.max(b.z - a.z, 1e-6)
    return a.x + (b.x - a.x) * t
  }
  return null
}

console.log(`${file} ${img.W}x${img.H} split=${split} — ${samples.length} clean edge rows`)
console.log(`apron: (${lotState.kerbMaxX}, ${lotState.apronFarZ}) → (${lotState.apronX}, ${lotState.apronKneeZ}) → (${lotState.apronX}, ${lotState.apronNearZ})`)
// Only the apron's own span is measurable. At both corners the verge grass abuts
// the road edge, and its pale blade-base fringe is neither grass by hue nor road
// by tone, so the scan stops on it a good unit early whatever the geometry is.
const rows = []
const FAR_LIMIT = Math.round(lotState.apronFarZ) - 1
const NEAR_LIMIT = lotState.apronNearZ - 4
for (let z = FAR_LIMIT; z <= NEAR_LIMIT; z += 1) {
  const m = measuredAt(z)
  if (m == null) continue
  rows.push({ z, m, want: roadEdgeXJS(z) })
}

// Grain and antialiasing shift every crossing the same way, so a constant
// offset says nothing about geometry — the shape error is what matters.
const deltas = rows.map((r) => r.m - r.want).sort((a, b) => a - b)
const bias = deltas.length ? deltas[Math.floor(deltas.length / 2)] : 0

console.log('\n  world z   measured x   lot x       Δ    Δ−bias')
let worst = 0, worstAt = 0, worstRaw = 0
for (const r of rows) {
  const d = r.m - r.want
  const s = d - bias
  if (Math.abs(s) > worst) { worst = Math.abs(s); worstAt = r.z }
  worstRaw = Math.max(worstRaw, Math.abs(d))
  console.log(
    `  ${r.z.toFixed(1).padStart(7)}   ${r.m.toFixed(2).padStart(8)}   ${r.want.toFixed(2).padStart(6)}` +
    `  ${(d >= 0 ? '+' : '') + d.toFixed(2)}     ${(s >= 0 ? '+' : '') + s.toFixed(2)}${Math.abs(s) > tolerance ? '  <-- off' : ''}`
  )
}

console.log(`\n${rows.length} samples · constant bias ${bias >= 0 ? '+' : ''}${bias.toFixed(3)}u (edge blur, not geometry)`)
console.log(`shape error: worst ${worst.toFixed(3)}u at z=${worstAt}   ·   raw worst ${worstRaw.toFixed(3)}u   ·   tolerance ${tolerance}u`)
if (worst > tolerance) {
  console.log('MISMATCH — the rendered road edge does not follow the apron polyline')
  process.exit(1)
}
console.log('MATCH')
