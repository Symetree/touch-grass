import * as THREE from 'three'

/**
 * Ground markers for machines on the active plot — UV → world.
 * Kept above the canopy (depthTest off) so travel is visible in the 3D
 * field; the old 2D canvas drew large discs that the tiny y=0.04 discs
 * replaced poorly after scene-default.
 */
export function createMachineMarkers({ scene, fieldBounds }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const fieldW = fieldMaxX - fieldMinX
  const fieldD = fieldMaxZ - fieldMinZ

  const group = new THREE.Group()
  scene.add(group)

  const geo = new THREE.CircleGeometry(0.55, 20)
  geo.rotateX(-Math.PI / 2)
  const matIdle = new THREE.MeshBasicMaterial({
    color: 0xf2f0e6,
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false,
  })
  const matPaused = new THREE.MeshBasicMaterial({
    color: 0x6b7280,
    transparent: true,
    opacity: 0.55,
    depthTest: false,
    depthWrite: false,
  })
  const matCore = new THREE.MeshBasicMaterial({
    color: 0x1a1f18,
    transparent: true,
    opacity: 0.75,
    depthTest: false,
    depthWrite: false,
  })
  const coreGeo = new THREE.CircleGeometry(0.22, 16)
  coreGeo.rotateX(-Math.PI / 2)

  const pool = []

  function acquire(paused) {
    let root = pool.pop()
    if (!root) {
      root = new THREE.Group()
      const disc = new THREE.Mesh(geo, matIdle)
      disc.position.y = 0.08
      disc.renderOrder = 6
      const core = new THREE.Mesh(coreGeo, matCore)
      core.position.y = 0.09
      core.renderOrder = 7
      root.add(disc)
      root.add(core)
      root.userData.disc = disc
    }
    root.userData.disc.material = paused ? matPaused : matIdle
    group.add(root)
    return root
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
      const root = acquire(!!m.paused)
      const u = (m.x + 0.5) / f.w
      const v = (m.y + 0.5) / f.h
      root.position.x = fieldMinX + u * fieldW
      root.position.z = fieldMinZ + v * fieldD
      root.position.y = 0
    }
  }

  function dispose() {
    releaseAll()
    scene.remove(group)
    geo.dispose()
    coreGeo.dispose()
    matIdle.dispose()
    matPaused.dispose()
    matCore.dispose()
    pool.length = 0
  }

  return { update, dispose }
}
