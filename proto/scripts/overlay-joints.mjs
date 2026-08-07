/**
 * Draw the joint-line / wing-shade model over a screenshot, so a hand-drawn
 * annotation can be checked line by line against what the shader will produce.
 *
 * Run: node scripts/overlay-joints.mjs <img.png> [--scale S] [--origin X,Y]
 *        [--shot-width W] [--render-width W] [--out path]
 */
import * as THREE from 'three'
import { readPng, writePng, pixelAt } from './lib/png.mjs'
import { lotState, roadEdgeXJS, groundKindAtJS, KIND_LAWN, KIND_ROAD } from '../src/game/lot.js'
import {
  CAM_INTRO_END_Y, CAM_INTRO_END_Z, CAM_LOOK_Y, CAM_LOOK_Z,
  CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT,
} from '../src/three/scene.js'

const args = process.argv.slice(2)
const file = args[0]
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1] }
if (!file) {
  console.error('usage: node scripts/overlay-joints.mjs <img.png> [--scale S] [--origin X,Y] [--out p]')
  process.exit(1)
}
const scale = Number(flag('scale', 1))
const [OX, OY] = String(flag('origin', '0,0')).split(',').map(Number)
const SHOT_W = Number(flag('shot-width', 1024))
const RENDER_W = Number(flag('render-width', 1087))
const RENDER_H = Math.round(RENDER_W / FIELD_REFERENCE_ASPECT)
const OFF = (RENDER_W - SHOT_W) / 2
const out = flag('out', 'scripts/out/joints-overlay.png')

const camera = new THREE.PerspectiveCamera(CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT, 0.1, 200)
camera.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
camera.lookAt(0, CAM_LOOK_Y, CAM_LOOK_Z)
camera.updateProjectionMatrix()
camera.updateMatrixWorld(true)
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const ray = new THREE.Ray(), hit = new THREE.Vector3(), ndc = new THREE.Vector3()

function world(imgX, imgY) {
  ndc.set((((OX + imgX / scale) + OFF) / RENDER_W) * 2 - 1,
          -((((OY + imgY / scale)) / RENDER_H) * 2 - 1), 0.5)
  ndc.unproject(camera)
  ray.origin.copy(camera.position)
  ray.direction.copy(ndc).sub(camera.position).normalize()
  if (ray.direction.y >= -1e-6 || !ray.intersectPlane(plane, hit)) return null
  return { x: hit.x, z: hit.z }
}

const s = lotState
const kerbW = s.kerbMaxX - s.vergeMaxX
const wingSlope = (s.apronKneeZ - s.driveMinZ) / ((s.apronX - kerbW) - s.sidewalkMaxX)
const wingZ = (wx) => s.driveMinZ + wingSlope * (wx - s.sidewalkMaxX)

const isConcrete = (wx, wz) => {
  const k = groundKindAtJS(wx, wz, s, true)
  return k !== KIND_LAWN && k !== KIND_ROAD
}
const inWingArea = (wx, wz) =>
  isConcrete(wx, wz) && wx >= s.sidewalkMaxX && wz >= s.driveMinZ && wz <= wingZ(wx)

/** Signed world distances to every modelled joint, at world point (wx, wz). */
function joints(wx, wz) {
  const edge = roadEdgeXJS(wz, s)
  const list = [['edge', wx - edge]]
  if (!isConcrete(wx, wz)) return list
  list.push(
    ['kerbInner', wx - (edge - kerbW)],
    ['swMin', wx - s.sidewalkMinX],
    ['swMax', wx - s.sidewalkMaxX],
    ['driveFar', wz - s.driveMinZ],
    ['driveNear', wz - s.driveMaxZ],
  )
  if (wx >= s.sidewalkMaxX) list.push(['wing', wz - wingZ(wx)])
  return list
}

const img = readPng(file)
const rgb = Buffer.alloc(img.W * img.H * 3)
for (let y = 0; y < img.H; y++) {
  for (let x = 0; x < img.W; x++) {
    const [r, g, b] = pixelAt(img, x, y)
    const o = (y * img.W + x) * 3
    rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b
    const w = world(x, y)
    if (!w) continue
    const wr = world(x + 1, y), wd = world(x, y + 1)
    if (!wr || !wd) continue
    // world units per pixel, for a screen-space-constant line width
    const dx = Math.max(Math.abs(wr.x - w.x), Math.abs(wd.x - w.x), 1e-4)
    const dz = Math.max(Math.abs(wr.z - w.z), Math.abs(wd.z - w.z), 1e-4)

    if (inWingArea(w.x, w.z)) {
      rgb[o] = Math.min(255, r + 60); rgb[o + 1] = g; rgb[o + 2] = Math.min(255, b + 60)
    }

    for (const [name, d] of joints(w.x, w.z)) {
      const per = (name === 'driveFar' || name === 'driveNear' || name === 'wing') ? dz : dx
      if (Math.abs(d) < per * 0.8) {
        rgb[o] = 255; rgb[o + 1] = 40; rgb[o + 2] = 40
        break
      }
    }
  }
}
writePng(out, img.W, img.H, rgb)
console.log(`wrote ${out}  (red = modelled joints, magenta tint = wing shade)`)
console.log(`wing runs (${s.sidewalkMaxX}, ${s.driveMinZ}) → (${s.apronX - kerbW}, ${s.apronKneeZ}), slope ${wingSlope.toFixed(3)}`)
