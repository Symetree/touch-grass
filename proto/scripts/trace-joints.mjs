/**
 * Find thin dark lines drawn on paving in a screenshot and unproject them onto
 * the ground plane, so joint lines can be specified as world XZ instead of
 * pixels. Reports peaks in world x (joints running in z) and world z (joints
 * running in x), plus any leftover diagonals.
 *
 * Run: node scripts/trace-joints.mjs <img.png> [--scale S] [--origin X,Y]
 *                                    [--shot-width W] [--render-width W]
 */
import * as THREE from 'three'
import { readPng, pixelAt, luma, autoThreshold } from './lib/png.mjs'
import {
  CAM_INTRO_END_Y, CAM_INTRO_END_Z, CAM_LOOK_Y, CAM_LOOK_Z,
  CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT,
} from '../src/three/scene.js'

const args = process.argv.slice(2)
const file = args[0]
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1] }
if (!file) {
  console.error('usage: node scripts/trace-joints.mjs <img.png> [--scale S] [--origin X,Y] [--shot-width W] [--render-width W]')
  process.exit(1)
}
const scale = Number(flag('scale', 1))
const [originX, originY] = String(flag('origin', '0,0')).split(',').map(Number)
const SHOT_W = Number(flag('shot-width', 1024))
const RENDER_W = Number(flag('render-width', 1087))
const RENDER_H = Math.round(RENDER_W / FIELD_REFERENCE_ASPECT)
const OFF = (RENDER_W - SHOT_W) / 2

const img = readPng(file)
const split = autoThreshold(img)
const isGrass = (r, g, b) => g > r + 8 && g > b + 20
const lumaAt = (x, y) => {
  const [r, g, b] = pixelAt(img, x, y)
  return isGrass(r, g, b) ? -1 : luma(r, g, b)
}

const camera = new THREE.PerspectiveCamera(CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT, 0.1, 200)
camera.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
camera.lookAt(0, CAM_LOOK_Y, CAM_LOOK_Z)
camera.updateProjectionMatrix()
camera.updateMatrixWorld(true)
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const ray = new THREE.Ray(), hit = new THREE.Vector3(), ndc = new THREE.Vector3()

function world(imgX, imgY) {
  const shotX = originX + imgX / scale
  const shotY = originY + imgY / scale
  ndc.set(((shotX + OFF) / RENDER_W) * 2 - 1, -((shotY / RENDER_H) * 2 - 1), 0.5)
  ndc.unproject(camera)
  ray.origin.copy(camera.position)
  ray.direction.copy(ndc).sub(camera.position).normalize()
  if (ray.direction.y >= -1e-6 || !ray.intersectPlane(plane, hit)) return null
  return { x: hit.x, z: hit.z }
}

// A drawn joint is darker than the concrete it sits on, thin, and has concrete
// on BOTH sides — which rules out the paving's outer edges against grass/road.
const CONCRETE = split + 12
const REACH = 7
const pixels = []
for (let y = 1; y < img.H - 1; y++) {
  for (let x = REACH; x < img.W - REACH; x++) {
    const L = lumaAt(x, y)
    if (L < 0 || L > split + 2) continue
    let horiz = false, vert = false
    for (let k = 2; k <= REACH && !horiz; k++) {
      if (lumaAt(x - k, y) >= CONCRETE && lumaAt(x + k, y) >= CONCRETE) horiz = true
    }
    for (let k = 2; k <= REACH && !vert; k++) {
      if (lumaAt(x, y - k) >= CONCRETE && lumaAt(x, y + k) >= CONCRETE) vert = true
    }
    if (!horiz && !vert) continue
    const w = world(x, y)
    if (w) pixels.push({ x, y, ...w, horiz, vert })
  }
}

console.log(`${file} ${img.W}x${img.H} split=${split} — ${pixels.length} joint pixels`)

/** Histogram peaks of a world axis, for joints running along the other axis. */
function peaks(values, binSize, minCount) {
  const bins = new Map()
  for (const v of values) {
    const b = Math.round(v / binSize)
    bins.set(b, (bins.get(b) || 0) + 1)
  }
  const out = []
  for (const [b, n] of [...bins].sort((a, b2) => a[0] - b2[0])) {
    if (n < minCount) continue
    const prev = out[out.length - 1]
    if (prev && b - prev.b <= 1) {
      prev.sum += b * binSize * n
      prev.n += n
      prev.b = b
    } else {
      out.push({ b, sum: b * binSize * n, n })
    }
  }
  return out.map((p) => ({ at: p.sum / p.n, n: p.n })).sort((a, b) => b.n - a.n)
}

// Joints running in z appear as vertical-ish lines → concrete left and right.
console.log('\njoints running in Z (constant world x):')
for (const p of peaks(pixels.filter((q) => q.horiz).map((q) => q.x), 0.25, 25)) {
  console.log(`  x ≈ ${p.at.toFixed(2)}   (${p.n} px)`)
}

// Joints running in x appear as horizontal-ish lines → concrete above and below.
console.log('\njoints running in X (constant world z):')
for (const p of peaks(pixels.filter((q) => q.vert && !q.horiz).map((q) => q.z), 0.25, 25)) {
  console.log(`  z ≈ ${p.at.toFixed(2)}   (${p.n} px)`)
}

// Extent of each x-joint, to tell a full-length joint from a short one.
console.log('\nextents of the strongest x-joints:')
for (const p of peaks(pixels.filter((q) => q.horiz).map((q) => q.x), 0.25, 25).slice(0, 6)) {
  const on = pixels.filter((q) => q.horiz && Math.abs(q.x - p.at) < 0.4)
  const zs = on.map((q) => q.z)
  console.log(`  x ≈ ${p.at.toFixed(2)}:  z ${Math.min(...zs).toFixed(1)} → ${Math.max(...zs).toFixed(1)}`)
}
