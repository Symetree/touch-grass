/**
 * Rasterise groundKindAtJS through the LOCKED camera so lot geometry can be
 * compared against a reference screenshot without opening a browser. Feed the
 * output to lot-image-scan.mjs / overlay-lot-zones.mjs.
 *
 * Run: node scripts/preview-lot-zones.mjs [out.png] [width] [height]
 */
import * as THREE from 'three'
import { writePng } from './lib/png.mjs'
import { groundKindAtJS, KIND_NAMES, setLotBounds } from '../src/game/lot.js'
import {
  CAM_INTRO_END_Y, CAM_INTRO_END_Z, CAM_LOOK_Y, CAM_LOOK_Z,
  CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT,
} from '../src/three/scene.js'

const outPath = process.argv[2] || 'scripts/out/lot-zones-preview.png'
const W = Number(process.argv[3] || 1024)
const H = Number(process.argv[4] || 584)

// LOT_OVERRIDE='{"driveMaxX":23}' lets a sweep probe layouts without edits.
if (process.env.LOT_OVERRIDE) setLotBounds(JSON.parse(process.env.LOT_OVERRIDE))

// Tones picked to read like the reference: grass, concrete, asphalt.
const KIND_RGB = [
  [58, 92, 32],     // LAWN
  [168, 168, 168],  // SIDEWALK
  [168, 168, 168],  // DRIVEWAY
  [92, 92, 96],     // ROAD
  [168, 168, 168],  // KERB
  [40, 36, 32],     // HOUSE
]

const camera = new THREE.PerspectiveCamera(
  CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT, 0.1, 200,
)
camera.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
camera.lookAt(0, CAM_LOOK_Y, CAM_LOOK_Z)
camera.updateProjectionMatrix()
camera.updateMatrixWorld(true)

const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const ray = new THREE.Ray()
const hit = new THREE.Vector3()
const ndc = new THREE.Vector3()

/** @returns {{x:number,z:number}|null} ground point under a pixel */
function groundAtPixel(px, py) {
  ndc.set((px + 0.5) / W * 2 - 1, -((py + 0.5) / H * 2 - 1), 0.5)
  ndc.unproject(camera)
  ray.origin.copy(camera.position)
  ray.direction.copy(ndc).sub(camera.position).normalize()
  if (ray.direction.y >= -1e-6) return null
  if (!ray.intersectPlane(plane, hit)) return null
  return { x: hit.x, z: hit.z }
}

const rgb = Buffer.alloc(W * H * 3)
const kindAtPixel = new Int8Array(W * H).fill(-1)

for (let py = 0; py < H; py++) {
  for (let px = 0; px < W; px++) {
    const g = groundAtPixel(px, py)
    const i = py * W + px
    let c = [12, 12, 12]
    if (g) {
      const kind = groundKindAtJS(g.x, g.z)
      kindAtPixel[i] = kind
      c = KIND_RGB[kind] || c
    }
    rgb[i * 3] = c[0]
    rgb[i * 3 + 1] = c[1]
    rgb[i * 3 + 2] = c[2]
  }
}

writePng(outPath, W, H, rgb)
console.log(`wrote ${outPath} (${W}x${H})`)

const counts = new Map()
for (let i = 0; i < kindAtPixel.length; i++) {
  const k = kindAtPixel[i]
  if (k < 0) continue
  counts.set(k, (counts.get(k) || 0) + 1)
}
console.log('\npixel share:')
for (const [k, n] of [...counts].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${KIND_NAMES[k].padEnd(9)} ${(n / (W * H) * 100).toFixed(1)}%`)
}

// Trace the concrete→asphalt boundary along each row: leftmost ROAD pixel.
console.log('\nleftmost ROAD pixel per row (asphalt edge):')
for (let py = 0; py < H; py += 20) {
  let firstRoad = -1
  let kindLeftOfRoad = -1
  for (let px = 0; px < W; px++) {
    if (kindAtPixel[py * W + px] === 3) { firstRoad = px; break }
  }
  if (firstRoad > 0) kindLeftOfRoad = kindAtPixel[py * W + firstRoad - 1]
  const label = firstRoad < 0 ? 'none' : `x=${firstRoad} (left of it: ${KIND_NAMES[kindLeftOfRoad] ?? '—'})`
  console.log(`  y=${String(py).padStart(3)}  ${label}`)
}
