import * as THREE from 'three'
import { wheatVertexShader } from './shaders/wheat.vert.js'
import { wheatFragmentShader } from './shaders/wheat.frag.js'

// Icon wheat: thin stalk + one elongated hex ear. Zigzag is painted in the
// fragment shader (the two-rank kernels), not extra geometry.
export const WHEAT_PLANT_H = 2.42
export const WHEAT_PER_WU2 = 1.5

function appendQuad(positions, normals, uvs, parts, indices, corners, nx, ny, nz, part) {
  const base = positions.length / 3
  for (const [x, y, z, u, v] of corners) {
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
    uvs.push(u, v)
    parts.push(part)
  }
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
}

function appendRibbon(positions, normals, uvs, parts, indices, ax, az, nx, nz, rows, part) {
  const base = positions.length / 3
  for (let i = 0; i < rows.length; i++) {
    const [y, hw] = rows[i]
    const t = i / (rows.length - 1)
    positions.push(-hw * ax, y, -hw * az)
    normals.push(nx, 0, nz)
    uvs.push(0, t)
    parts.push(part)
    positions.push(hw * ax, y, hw * az)
    normals.push(nx, 0, nz)
    uvs.push(1, t)
    parts.push(part)
  }
  for (let i = 0; i < rows.length - 1; i++) {
    const a = base + i * 2
    indices.push(a, a + 1, a + 3, a, a + 3, a + 2)
  }
}

export function buildWheatGeometry() {
  const positions = []
  const normals = []
  const uvs = []
  const parts = []
  const indices = []

  const stalk = [[0, 0.009], [1.68, 0.006]]
  appendRibbon(positions, normals, uvs, parts, indices, 1, 0, 0, 1, stalk, 0)

  // Bounding quad; frag cuts the elongated hex. UV.x −1..1, UV.y 0..1.
  // Crossed so a random yaw doesn't vanish the card edge-on.
  const y0 = 1.62
  const y1 = 2.18
  const hw = 0.048
  appendQuad(positions, normals, uvs, parts, indices, [
    [-hw, y0, 0, -1, 0],
    [hw, y0, 0, 1, 0],
    [hw, y1, 0, 1, 1],
    [-hw, y1, 0, -1, 1],
  ], 0, 0, 1, 1)
  appendQuad(positions, normals, uvs, parts, indices, [
    [0, y0, -hw, -1, 0],
    [0, y0, hw, 1, 0],
    [0, y1, hw, 1, 1],
    [0, y1, -hw, -1, 1],
  ], 1, 0, 0, 1)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return geo
}

export function wheatCountForBounds(fieldBounds) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const area = (fieldMaxX - fieldMinX) * (fieldMaxZ - fieldMinZ)
  return Math.max(1, Math.round(area * WHEAT_PER_WU2))
}

export function populateWheatMesh(mesh, count, fieldBounds, xHalfAtZ) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const geo = mesh.geometry
  const aRandom = new Float32Array(count)
  const aScale = new Float32Array(count)
  geo.setAttribute('aRandom', new THREE.InstancedBufferAttribute(aRandom, 1))
  geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(aScale, 1))

  const fieldCenterX = (fieldMinX + fieldMaxX) / 2
  const dummy = new THREE.Object3D()

  for (let n = 0; n < count; n++) {
    const depthT = Math.pow(Math.random(), 0.82)
    const z = fieldMinZ + depthT * (fieldMaxZ - fieldMinZ)
    const xHalf = xHalfAtZ(z)
    const x = fieldCenterX + (Math.random() * 2 - 1) * xHalf
    aRandom[n] = Math.random()
    aScale[n] = 0.74 + Math.random() * 0.22
    dummy.position.set(x, 0, z)
    dummy.rotation.set(0, 0, 0)
    dummy.updateMatrix()
    mesh.setMatrixAt(n, dummy.matrix)
  }
  mesh.instanceMatrix.needsUpdate = true
  mesh.count = count
}

export function createWheatSystem({ scene, fieldBounds, xHalfAtZ, grassMaterial }) {
  const count = wheatCountForBounds(fieldBounds)
  const wheatMaterial = new THREE.ShaderMaterial({
    vertexShader: wheatVertexShader,
    fragmentShader: wheatFragmentShader,
    side: THREE.DoubleSide,
    uniforms: grassMaterial.uniforms,
  })

  const geometry = buildWheatGeometry()
  console.log(
    'Wheat instances:', count,
    `verts/instance=${geometry.getAttribute('position').count}`,
    `(ρ=${WHEAT_PER_WU2}/wu²)`,
  )
  const mesh = new THREE.InstancedMesh(geometry, wheatMaterial, count)
  mesh.name = 'wheat'
  mesh.frustumCulled = false
  populateWheatMesh(mesh, count, fieldBounds, xHalfAtZ)

  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const cx = (fieldMinX + fieldMaxX) * 0.5
  const cz = (fieldMinZ + fieldMaxZ) * 0.5
  const rx = (fieldMaxX - fieldMinX) * 0.5
  const rz = (fieldMaxZ - fieldMinZ) * 0.5
  mesh.geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(cx, WHEAT_PLANT_H * 0.5, cz),
    Math.sqrt(rx * rx + rz * rz + WHEAT_PLANT_H * WHEAT_PLANT_H),
  )
  mesh.frustumCulled = true

  scene.add(mesh)
  mesh.renderOrder = 2
  mesh.layers.enable(0)

  return {
    mesh,
    count,
    dispose() {
      if (mesh.parent) mesh.parent.remove(mesh)
      mesh.geometry.dispose()
    },
  }
}
