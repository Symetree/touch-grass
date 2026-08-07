/**
 * Trace the concrete→asphalt boundary in a screenshot and unproject it onto the
 * ground plane, so the road edge can be read as world XZ vertices instead of
 * pixels. Feeds the apron polygon in game/lot.js.
 *
 * A screenshot is the 16:9 canvas centre-cropped to the window; a zoom is a
 * further crop. Both are described by --scale / --origin / --shot-width.
 *
 * Run: node scripts/trace-apron.mjs <img.png> [--scale S] [--origin X,Y]
 *                                   [--shot-width W] [--render-width W]
 */
import * as THREE from 'three'
import { readPng, pixelAt, surfaceOf, autoThreshold } from './lib/png.mjs'
import {
  CAM_INTRO_END_Y, CAM_INTRO_END_Z, CAM_LOOK_Y, CAM_LOOK_Z,
  CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT,
} from '../src/three/scene.js'

const args = process.argv.slice(2)
const file = args[0]
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? def : args[i + 1]
}
if (!file) {
  console.error('usage: node scripts/trace-apron.mjs <img.png> [--scale S] [--origin X,Y] [--shot-width W] [--render-width W]')
  process.exit(1)
}
const scale = Number(flag('scale', 1))
const [originX, originY] = String(flag('origin', '0,0')).split(',').map(Number)
const shotWidth = Number(flag('shot-width', 1024))
const renderWidth = Number(flag('render-width', 1087))
// Screenshots are centre-cropped from the 16:9 canvas.
const cropOffset = (renderWidth - shotWidth) / 2

const img = readPng(file)
const split = autoThreshold(img)
const kindAt = (x, y) => surfaceOf(...pixelAt(img, x, y), split)

const camera = new THREE.PerspectiveCamera(CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT, 0.1, 200)
camera.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
camera.lookAt(0, CAM_LOOK_Y, CAM_LOOK_Z)
camera.updateProjectionMatrix()
camera.updateMatrixWorld(true)

const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const ray = new THREE.Ray()
const hit = new THREE.Vector3()
const ndc = new THREE.Vector3()
const renderHeight = Math.round(renderWidth / FIELD_REFERENCE_ASPECT)

/** shot pixel → world XZ on the ground plane */
function unprojectShot(shotX, shotY) {
  const px = shotX + cropOffset
  ndc.set((px / renderWidth) * 2 - 1, -((shotY / renderHeight) * 2 - 1), 0.5)
  ndc.unproject(camera)
  ray.origin.copy(camera.position)
  ray.direction.copy(ndc).sub(camera.position).normalize()
  if (ray.direction.y >= -1e-6 || !ray.intersectPlane(plane, hit)) return null
  return { x: hit.x, z: hit.z }
}

/** first x starting a sustained asphalt run — the road edge on this row */
function roadEdge(y, minRun = 30) {
  for (let x = 0; x < img.W; x++) {
    if (kindAt(x, y) !== 'asphalt') continue
    let run = 0
    while (x + run < img.W && kindAt(x + run, y) === 'asphalt') run++
    if (run >= minRun) return x
    x += run
  }
  return -1
}

console.log(`${file} ${img.W}x${img.H} split=${split} scale=${scale} origin=(${originX},${originY})`)
console.log(`\n  imgY   shotXY            world x    world z   note`)

const rows = []
for (let y = 0; y < img.H; y++) {
  const ex = roadEdge(y)
  if (ex <= 0) continue
  // Grass overhangs the paving edge; skip rows whose edge abuts grass.
  const leftKind = kindAt(ex - 1, y)
  const shotX = originX + ex / scale
  const shotY = originY + y / scale
  const w = unprojectShot(shotX, shotY)
  if (!w) continue
  rows.push({ y, shotX, shotY, ...w, clean: leftKind === 'concrete' })
}

const step = Math.max(1, Math.round(img.H / 40))
for (const r of rows) {
  if (r.y % step) continue
  console.log(
    `  ${String(r.y).padStart(4)}  (${r.shotX.toFixed(1).padStart(6)},${r.shotY.toFixed(1).padStart(6)})` +
    `  ${r.x.toFixed(2).padStart(8)}  ${r.z.toFixed(2).padStart(9)}  ${r.clean ? '' : '(grass edge)'}`
  )
}

// Cluster by world x: the road edge is piecewise constant-x (kerb line, apron).
const clean = rows.filter((r) => r.clean)
console.log('\nworld-x segments (constant-x runs, tolerance 0.25u):')
let run = []
const flush = () => {
  if (run.length < 3) { run = []; return }
  const xs = run.map((r) => r.x)
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  const zs = run.map((r) => r.z)
  console.log(
    `  x ≈ ${mean.toFixed(2)}  (±${Math.max(...xs.map((v) => Math.abs(v - mean))).toFixed(2)})` +
    `  z ${Math.min(...zs).toFixed(1)} → ${Math.max(...zs).toFixed(1)}  rows ${run[0].y}..${run[run.length - 1].y}`
  )
  run = []
}
for (const r of clean) {
  if (!run.length) { run.push(r); continue }
  const mean = run.reduce((a, b) => a + b.x, 0) / run.length
  if (Math.abs(r.x - mean) <= 0.25) run.push(r)
  else flush(), run.push(r)
}
flush()
