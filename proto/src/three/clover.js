import * as THREE from 'three'
import { cloverVertexShader } from './shaders/clover.vert.js'
import { cloverFragmentShader } from './shaders/clover.frag.js'
import { REFLECTION_LAYER } from './waterMirror.js'

// Plant total height at leafR=1: petiole × (1 + 1.053R).
// Leaflet span ≈ 2×1.053×petiole — sized to read from the field camera.
export const CLOVER_PLANT_H = 0.95
export const CLOVER_CLUSTER_ABOVE = 1.053
export const CLOVER_PETIOLE = CLOVER_PLANT_H / (1 + CLOVER_CLUSTER_ABOVE)

// Single ellipse per leaflet (simplified from the two-ellipse notch union).
// Centre on the radial axis; long axis points outward from the petiole tip.
const LEAFLET = { cx: 0, cy: 0.50, rx: 0.32, ry: 0.42 }

// Outer tip along the leaflet axis — midrib stops short of this.
export const LEAFLET_TIP = LEAFLET.cy + LEAFLET.ry

// Density tracks footprint. Linear size ≈ 0.95/1.15 of the prior tall pass;
// ρ scaled for coverage, then nudged again so the near-biased depth skew
// still leaves the far edge filled.
export const CLOVER_PER_WU2 = 3.2

/** Parametric single-ellipse contour in leaflet-local (lx, ly). */
function sampleLeafletContour(segments = 40) {
  const { cx, cy, rx, ry } = LEAFLET
  const pts = []
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2
    pts.push({
      x: cx + rx * Math.cos(t),
      y: cy + ry * Math.sin(t),
    })
  }
  return pts
}

function appendFan(positions, normals, uvs, leaflets, veins, indices, contour, angle, leafletIdx) {
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)
  function toWorld(lx, ly, y = 1) {
    const wx = lx * ca + ly * sa
    const wz = -lx * sa + ly * ca
    return [wx, y, wz]
  }

  const base = positions.length / 3
  {
    const [wx, wy, wz] = toWorld(LEAFLET.cx, LEAFLET.cy)
    positions.push(wx, wy, wz)
    normals.push(0, 1, 0)
    uvs.push(0.5, 0.5)
    leaflets.push(leafletIdx)
    veins.push(0)
  }
  for (const p of contour) {
    const [wx, wy, wz] = toWorld(p.x, p.y)
    positions.push(wx, wy, wz)
    normals.push(0, 1, 0)
    // Radial 0 at petiole → 1 at tip — leaf shading, not grass tip stops.
    const radial = Math.max(0, Math.min(1, p.y / LEAFLET_TIP))
    uvs.push(0.5 + p.x * 0.5, radial)
    leaflets.push(leafletIdx)
    veins.push(0)
  }
  const n = contour.length
  for (let i = 0; i < n; i++) {
    const i0 = base
    const i1 = base + 1 + i
    const i2 = base + 1 + ((i + 1) % n)
    indices.push(i0, i1, i2)
  }
}

function appendMidrib(positions, normals, uvs, leaflets, veins, indices, angle, leafletIdx) {
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)
  // Stay clear of the centre (no drawn "Y") and short of the tip.
  const y0 = LEAFLET_TIP * 0.22
  const y1 = LEAFLET_TIP * 0.86
  const hw = 0.012
  const lift = 0.002
  const corners = [
    [-hw, y0], [hw, y0], [hw, y1], [-hw, y1],
  ]
  const base = positions.length / 3
  for (const [lx, ly] of corners) {
    const wx = lx * ca + ly * sa
    const wz = -lx * sa + ly * ca
    positions.push(wx, 1 + lift, wz)
    normals.push(0, 1, 0)
    uvs.push(0.5, (ly - y0) / (y1 - y0))
    leaflets.push(leafletIdx)
    veins.push(1)
  }
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
}

function appendPetiole(positions, normals, uvs, leaflets, veins, indices, segs = 6) {
  // Two crossed ribbons so the stem reads from any yaw — a single plane is
  // often edge-on to the field camera and vanishes as a "stub".
  function ribbon(ax, az, nx, nz) {
    const hw0 = 0.025
    const base = positions.length / 3
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const y = t
      const hw = hw0 * (1 - 0.30 * t)
      positions.push(-hw * ax, y, -hw * az)
      normals.push(nx, 0, nz)
      uvs.push(0, t)
      leaflets.push(-1)
      veins.push(0)
      positions.push(hw * ax, y, hw * az)
      normals.push(nx, 0, nz)
      uvs.push(1, t)
      leaflets.push(-1)
      veins.push(0)
    }
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2
      indices.push(a, a + 1, a + 3, a, a + 3, a + 2)
    }
  }
  ribbon(1, 0, 0, 1) // face ±Z
  ribbon(0, 1, 1, 0) // face ±X
}

/** Bake petiole + three single-ellipse leaflets + midribs into one geometry. */
export function buildCloverGeometry() {
  const positions = []
  const normals = []
  const uvs = []
  const leaflets = []
  const veins = []
  const indices = []

  appendPetiole(positions, normals, uvs, leaflets, veins, indices)

  const contour = sampleLeafletContour(40)
  const angles = [0, (2 * Math.PI) / 3, -(2 * Math.PI) / 3]
  for (let li = 0; li < 3; li++) {
    appendFan(positions, normals, uvs, leaflets, veins, indices, contour, angles[li], li)
    appendMidrib(positions, normals, uvs, leaflets, veins, indices, angles[li], li)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setAttribute('aLeaflet', new THREE.Float32BufferAttribute(leaflets, 1))
  geo.setAttribute('aVein', new THREE.Float32BufferAttribute(veins, 1))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return geo
}

export function cloverCountForBounds(fieldBounds) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const area = (fieldMaxX - fieldMinX) * (fieldMaxZ - fieldMinZ)
  return Math.max(1, Math.round(area * CLOVER_PER_WU2))
}

export function populateCloverMesh(mesh, count, fieldBounds, xHalfAtZ) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const geo = mesh.geometry
  const aRandom = new Float32Array(count)
  const aScale = new Float32Array(count)
  geo.setAttribute('aRandom', new THREE.InstancedBufferAttribute(aRandom, 1))
  geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(aScale, 1))

  const fieldCenterX = (fieldMinX + fieldMaxX) / 2
  const dummy = new THREE.Object3D()

  for (let n = 0; n < count; n++) {
    // depthT: 0 = far edge (fieldMinZ), 1 = near edge (fieldMaxZ, camera side).
    // k < 1 biases toward the camera — mid/near need more absolute plants
    // because each covers less screen area up close. Far still gets a share;
    // perspective already packs world-area into fewer pixels out there.
    const depthT = Math.pow(Math.random(), 0.85)
    const z = fieldMinZ + depthT * (fieldMaxZ - fieldMinZ)
    const xHalf = xHalfAtZ(z)
    const x = fieldCenterX + (Math.random() * 2 - 1) * xHalf
    aRandom[n] = Math.random()
    // Near plants read a bit smaller (so a handful up close don't dominate
    // the shot as giant blobs); far ones stay closer to full size.
    const depthScale = 0.75 + 0.35 * (1 - depthT)
    aScale[n] = depthScale * (0.72 + Math.random() * 0.48)
    dummy.position.set(x, 0, z)
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0)
    dummy.updateMatrix()
    mesh.setMatrixAt(n, dummy.matrix)
  }
  mesh.instanceMatrix.needsUpdate = true
  mesh.count = count
}

export function createCloverSystem({ scene, fieldBounds, xHalfAtZ, grassMaterial }) {
  const count = cloverCountForBounds(fieldBounds)
  console.log(
    'Clover instances:', count,
    `(ρ=${CLOVER_PER_WU2}/wu², area=${((fieldBounds.fieldMaxX - fieldBounds.fieldMinX) * (fieldBounds.fieldMaxZ - fieldBounds.fieldMinZ)).toFixed(1)})`
  )

  const cloverMaterial = new THREE.ShaderMaterial({
    vertexShader: cloverVertexShader,
    fragmentShader: cloverFragmentShader,
    side: THREE.DoubleSide,
    // Separate near-coplanar overlapping plants / leaflets in the depth
    // buffer so DoubleSide discs don't flicker when the canopy stacks.
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    uniforms: grassMaterial.uniforms,
  })

  const geometry = buildCloverGeometry()
  const mesh = new THREE.InstancedMesh(geometry, cloverMaterial, count)
  mesh.frustumCulled = false
  populateCloverMesh(mesh, count, fieldBounds, xHalfAtZ)

  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const cx = (fieldMinX + fieldMaxX) * 0.5
  const cz = (fieldMinZ + fieldMaxZ) * 0.5
  const rx = (fieldMaxX - fieldMinX) * 0.5
  const rz = (fieldMaxZ - fieldMinZ) * 0.5
  mesh.geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(cx, CLOVER_PLANT_H * 0.5, cz),
    Math.sqrt(rx * rx + rz * rz + CLOVER_PLANT_H * CLOVER_PLANT_H)
  )
  mesh.frustumCulled = true

  scene.add(mesh)
  // Main camera: layer 0. Reflection camera: REFLECTION_LAYER only.
  mesh.layers.enable(0)
  mesh.layers.enable(REFLECTION_LAYER)

  return {
    mesh,
    count,
    dispose() {
      if (mesh.parent) mesh.parent.remove(mesh)
      mesh.geometry.dispose()
      // Do not dispose cloverMaterial — it shares grassMaterial.uniforms;
      // grassSystem.dispose owns that lifetime.
    },
  }
}
