import * as THREE from 'three'

/**
 * Lightweight ground discs for machines on the active plot — UV → world,
 * no pathing mesh. Core remains authority for position.
 */
export function createMachineMarkers({ scene, fieldBounds }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const fieldW = fieldMaxX - fieldMinX
  const fieldD = fieldMaxZ - fieldMinZ

  const group = new THREE.Group()
  scene.add(group)

  const geo = new THREE.CircleGeometry(0.22, 16)
  geo.rotateX(-Math.PI / 2)
  const matIdle = new THREE.MeshBasicMaterial({
    color: 0xd4b87a, transparent: true, opacity: 0.85, depthWrite: false,
  })
  const matPaused = new THREE.MeshBasicMaterial({
    color: 0x6b7280, transparent: true, opacity: 0.55, depthWrite: false,
  })

  const pool = []

  function acquire(paused) {
    let mesh = pool.pop()
    if (!mesh) {
      mesh = new THREE.Mesh(geo, matIdle)
      mesh.position.y = 0.04
    }
    mesh.material = paused ? matPaused : matIdle
    group.add(mesh)
    return mesh
  }

  function releaseAll() {
    while (group.children.length) {
      const mesh = group.children[0]
      group.remove(mesh)
      pool.push(mesh)
    }
  }

  function update(G) {
    releaseAll()
    if (!G || !G.ownsField(G.S.run.view)) return
    const view = G.S.run.view
    const f = G.getField(view)
    for (const m of G.S.run.machines) {
      if (m.f !== view) continue
      const mesh = acquire(!!m.paused)
      const u = (m.x + 0.5) / f.w
      const v = (m.y + 0.5) / f.h
      mesh.position.x = fieldMinX + u * fieldW
      mesh.position.z = fieldMinZ + v * fieldD
    }
  }

  function dispose() {
    releaseAll()
    scene.remove(group)
    geo.dispose()
    matIdle.dispose()
    matPaused.dispose()
    pool.length = 0
  }

  return { update, dispose }
}
