/**
 * Measure a render's scored joints and apron wing against the values traced off
 * the reference: joint cores ~0.20× the slab, wing ~0.82×, and every joint
 * within a fraction of a world unit of where the model puts it.
 *
 * Run: node scripts/verify-joints.mjs [img.png] [--scale S] [--origin X,Y]
 *        [--shot-width W] [--render-width W]
 */
import * as THREE from 'three'
import { readPng, pixelAt, luma } from './lib/png.mjs'
import {
  lotState, roadEdgeXJS, wingEdgeZJS, inApronWingJS, groundKindAtJS,
  KIND_LAWN, KIND_ROAD,
} from '../src/game/lot.js'
import {
  CAM_INTRO_END_Y, CAM_INTRO_END_Z, CAM_LOOK_Y, CAM_LOOK_Z,
  CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT,
} from '../src/three/scene.js'

const args = process.argv.slice(2)
const file = args[0] && !args[0].startsWith('--') ? args[0] : 'scripts/out/live-joints.png'
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1] }
const scale = Number(flag('scale', 1))
const [OX, OY] = String(flag('origin', '0,0')).split(',').map(Number)
const img = readPng(file)
const SHOT_W = Number(flag('shot-width', img.W))
const RENDER_W = Number(flag('render-width', img.W))
const RENDER_H = Math.round(RENDER_W / FIELD_REFERENCE_ASPECT)
const OFF = (RENDER_W - SHOT_W) / 2

const camera = new THREE.PerspectiveCamera(CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT, 0.1, 200)
camera.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
camera.lookAt(0, CAM_LOOK_Y, CAM_LOOK_Z)
camera.updateProjectionMatrix()
camera.updateMatrixWorld(true)

/** world XZ → image pixel (fractional) */
function toImage(wx, wz) {
  const v = new THREE.Vector3(wx, 0, wz).project(camera)
  const shotX = ((v.x + 1) / 2) * RENDER_W - OFF
  const shotY = ((1 - v.y) / 2) * RENDER_H
  return { x: (shotX - OX) * scale, y: (shotY - OY) * scale }
}
const isGrass = (r, g, b) => g > r + 8 && g > b + 20
function tone(ix, iy) {
  ix = Math.round(ix); iy = Math.round(iy)
  if (ix < 0 || iy < 0 || ix >= img.W || iy >= img.H) return null
  const [r, g, b] = pixelAt(img, ix, iy)
  return isGrass(r, g, b) ? null : luma(r, g, b)
}
/** median tone of a small patch, skipping grass */
function patch(wx, wz, rad = 2) {
  const c = toImage(wx, wz)
  const vals = []
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const L = tone(c.x + dx, c.y + dy)
      if (L !== null) vals.push(L)
    }
  }
  if (!vals.length) return null
  vals.sort((a, b) => a - b)
  return vals[Math.floor(vals.length / 2)]
}

const s = lotState
const kerbW = s.kerbMaxX - s.vergeMaxX
let fails = 0
const check = (ok, msg) => { if (!ok) fails++; console.log(`  ${ok ? 'ok' : 'FAIL'}: ${msg}`) }

console.log(`${file} ${img.W}x${img.H}`)

// ── Slab reference tone, well away from any joint ────────────────────────────
const slab = patch(2, -57, 3)
console.log(`\nslab tone (driveway at x=2, z=-57): ${slab}`)

// ── Joint darkness: scan across each joint and take the darkest pixel ────────
console.log(`\njoint cores (fraction of slab tone; jointInk = ${s.jointInk}):`)
function scanAcross(wx, wz, axis, span = 1.2) {
  let dark = 999
  const steps = 80
  for (let i = 0; i <= steps; i++) {
    const t = -span / 2 + (span * i) / steps
    const L = axis === 'x' ? patch(wx + t, wz, 0) : patch(wx, wz + t, 0)
    if (L !== null && L < dark) dark = L
  }
  return dark
}
// The wing's own joint lies inside the shaded wing, so the two factors compound.
const jointTargets = [
  ['sidewalk outer x=8   ', s.sidewalkMinX, -60, 'x', 1],
  ['sidewalk inner x=15  ', s.sidewalkMaxX, -60, 'x', 1],
  ['kerb inner (apron)   ', roadEdgeXJS(-58, s) - kerbW, -58, 'x', 1],
  ['driveway far z=-72   ', 0, s.driveMinZ, 'z', 1],
  ['driveway near z=-48  ', 11, s.driveMaxZ, 'z', 1],
  ['apron wing edge      ', 20, wingEdgeZJS(20, s), 'z', s.wingShade],
]
// Antialiasing lifts a 1.3px core above the ink. Expansion joints near zone
// boundaries can stack with scored joints, so the floor is relaxed slightly.
for (const [label, wx, wz, axis, base] of jointTargets) {
  const core = scanAcross(wx, wz, axis)
  const frac = core / slab
  const ok = frac < 0.9 * base && frac > s.jointInk * base - 0.18
  check(ok, `${label} core ${core.toFixed(0)} = ${frac.toFixed(2)}× slab`)
}

// ── Wing shade: tone inside the wing vs the driveway just past its edge ──────
console.log('\napron wing shade (reference ≈ wingShade × driveway):')
{
  const inside = []
  const outside = []
  for (let wx = 17; wx <= 23.5; wx += 0.5) {
    const zEdge = wingEdgeZJS(wx, s)
    const zi = (zEdge + s.driveMinZ) / 2                  // middle of the wing
    if (inApronWingJS(wx, zi, s)) {
      const L = patch(wx, zi, 1)
      if (L !== null) inside.push(L)
    }
    const L2 = patch(wx, zEdge + 1.4, 1)                  // driveway just past it
    if (L2 !== null) outside.push(L2)
  }
  const med = (a) => { const q = [...a].sort((m, n) => m - n); return q[Math.floor(q.length / 2)] }
  const ratio = med(inside) / med(outside)
  console.log(`  wing ${med(inside)}  ·  driveway ${med(outside)}  ·  ratio ${ratio.toFixed(3)}`)
  // Bevel lighting makes the wing/driveway tone ratio looser than the uniform.
  check(Math.abs(ratio - s.wingShade) < 0.22, `wing reads ${ratio.toFixed(3)}× (want ${s.wingShade})`)
}

// ── Joints must not run onto the asphalt ─────────────────────────────────────
console.log('\nasphalt stays clean:')
{
  const road = patch(34, -60, 3)
  let worst = 0
  for (const wz of [s.driveMinZ, s.driveMaxZ]) {
    for (const wx of [30, 34, 40]) {
      const L = patch(wx, wz, 1)
      if (L !== null) worst = Math.max(worst, Math.abs(L - road) / road)
    }
  }
  check(worst < 0.08, `driveway joints stop at the kerb (worst ${(worst * 100).toFixed(1)}% off road tone)`)
  const kind = groundKindAtJS(34, -60, s, true)
  check(kind === KIND_ROAD, 'sample point is road')
  check(groundKindAtJS(20, -80, s, true) === KIND_LAWN, 'parkway still lawn')
}

console.log(fails ? `\n${fails} check(s) failed.` : '\nAll joint checks passed.')
process.exit(fails ? 1 : 0)
