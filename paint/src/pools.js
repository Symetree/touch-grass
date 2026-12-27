import * as THREE from 'three'
import { poolVert, poolFrag } from './fallshaders.js'
import { foamTile } from './whitewater.js'

// The water that stands in the Rocky Falls' pools: for each height one stands at, one level sheet over all of it. Where the land comes up through it, that hides it; where its shelf of rock ends, it does too (poolFrag),
// and from there it falls (falls.js). How the land lies under it, and which way it runs: cascade.js
export function createPools(mat, own, drift) {
  const PU = { uLow: { value: null }, uLowF: { value: null }, uLowS: { value: null }, uFoam: { value: null }, uDrift: drift.out, uAhead: drift.ahead }, mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat(poolVert, poolFrag, { defines: { ABYSS: 1, STONY: 1 } }, { ...own, ...PU }))
  mesh.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
  mesh.frustumCulled = mesh.visible = false
  let of = null
  return {
    mesh, PU,
    open(cascade) {
      mesh.visible = Boolean(cascade)
      drift.open(cascade)
      if (!cascade || of === cascade) return
      of = cascade
      PU.uLow.value = cascade.tex
      PU.uLowF.value = cascade.flow
      PU.uLowS.value = cascade.seen
      PU.uFoam.value ??= foamTile()
      const at = []
      for (const p of cascade.pools) {
        const R = p.blobs ? p.blobs.map((b) => [b.at[0] - b.reach - 1.2, b.at[0] + b.reach + 1.2, b.at[1] - b.reach - 1.2, b.at[1] + b.reach + 1.2]) : [[-21.9, 21.9, -21.9, 21.9]], [a, b, c, d] = [0, 1, 2, 3].map((i) => (i % 2 ? Math.min(21.9, Math.max(...R.map((r) => r[i]))) : Math.max(-21.9, Math.min(...R.map((r) => r[i])))))
        at.push(a, p.y, c, a, p.y, d, b, p.y, c, b, p.y, c, a, p.y, d, b, p.y, d)
      }
      mesh.geometry.dispose()
      mesh.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3))
    },
  }
}
