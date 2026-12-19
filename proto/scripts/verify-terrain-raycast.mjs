// One-off analysis for brief-normandy-terrain.md point 2 (not part of the
// build): does the ground become genuinely unreachable by the camera ray
// at some amplitude, and does that match the brief's tan(27.3deg)=0.516
// slope prediction? Uses the exact locked camera + the same terrainH used
// by the shaders/raycast (copy-verified against terrain.js by eye below).
import * as THREE from 'three'

function terrainH(x, z, amp) {
  if (amp <= 0) return 0
  const h = Math.sin(x * 0.19 + 0.7) * Math.cos(z * 0.16 - 0.3) * 0.55
          + Math.sin(x * 0.071 - 1.1) * Math.cos(z * 0.058 + 2.2) * 0.45
  return h * amp
}

const camPos = new THREE.Vector3(0, 18, 4)
const lookAt = new THREE.Vector3(0, 1, -29)
const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 200)
camera.position.copy(camPos)
camera.lookAt(lookAt)
camera.updateMatrixWorld(true)

const raycaster = new THREE.Raycaster()
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

// The exact 3-step refinement landed in input.js.
function refinedHit(ndcX, ndcY, amp) {
  raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera)
  plane.constant = 0
  const hit = new THREE.Vector3()
  if (!raycaster.ray.intersectPlane(plane, hit)) return null
  for (let i = 0; i < 3; i++) {
    plane.constant = -terrainH(hit.x, hit.z, amp)
    raycaster.ray.intersectPlane(plane, hit)
  }
  return { hit, ray: raycaster.ray.clone() }
}

// True occlusion test: march the camera ray in small steps out to the
// resolved hit distance; if the ray's height ever dips BELOW the terrain
// height at that (x,z) before reaching the target, the target is hidden
// behind a nearer rise — "ground you cannot put the cursor on."
function isOccluded(ray, target, amp) {
  const dist = ray.origin.distanceTo(target)
  const steps = 400
  for (let i = 1; i < steps; i++) {
    const t = (dist * i) / steps
    const p = ray.origin.clone().addScaledVector(ray.direction, t)
    const groundY = terrainH(p.x, p.z, amp)
    if (p.y < groundY - 0.01) return true
  }
  return false
}

// Sample a grid of NDC points across the viewport (skip the very top edge
// — that is sky, not ground, at this camera pitch).
const ndcSamples = []
for (let xi = -0.95; xi <= 0.95; xi += 0.10) {
  for (let yi = -0.95; yi <= 0.6; yi += 0.08) {
    ndcSamples.push([xi, yi])
  }
}

function worstOcclusionAt(amp) {
  let occludedCount = 0
  let checked = 0
  for (const [xi, yi] of ndcSamples) {
    const r = refinedHit(xi, yi, amp)
    if (!r) continue
    checked++
    if (isOccluded(r.ray, r.hit, amp)) occludedCount++
  }
  return { occludedCount, checked }
}

console.log('amp   occluded/checked   maxSlope(amp*0.19)')
for (let amp = 0; amp <= 4.01; amp += 0.25) {
  const { occludedCount, checked } = worstOcclusionAt(amp)
  const maxSlope = amp * 0.19
  console.log(
    amp.toFixed(2).padStart(5), ' ',
    `${occludedCount}/${checked}`.padStart(9), ' ',
    maxSlope.toFixed(3), maxSlope > 0.516 ? '  <-- over 0.516' : ''
  )
}
