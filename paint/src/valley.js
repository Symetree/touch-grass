import * as THREE from 'three'
import { bakeVert, valeLandFrag, valeSkinFrag, valeSunFrag, valleyVert, valleyFrag } from './shaders.js'
import { crags } from './crags.js'

// What a headland (the Rocky Snow's: CRAGS.frost.edge in crags.js) looks down on: a valley of its true size, some sixty metres deep and wide enough to fill all one sees past the rim. The headland's
// foot runs down in ridges to a frozen river, and on the river's other side the mountains go up again, out of the picture. Nobody walks there, and the lens never has it sharp: so all of it is worked
// out beforehand, into three small pictures, and what is spent there goes into its large shapes and its light, which is what the blur leaves
//   land    how high it lies, with gullies run down its slopes, and which way it faces (valeLandFrag)
//   skin    where it is snow, where rock, where ice, and how much sky it sees (valeSkinFrag)
//   sun     where the sun reaches: past its ridges, the headland and the great rocks (valeSunFrag; drawn anew as the sun moves)
// The cliff that goes down to it: cliff.js. The air in between, and the mist that comes with the weather: deepAir in shaders.js

const N = 1024, SUN = 1024
export const VALE_R = 250 // (m each way from the middle)
const RINGS = 120, ROUND = 288
const STACKS = 24
// how high the headland's foot lies there, but for its gullies (valeBase in shaders.js: the same)
export const valeFoot = (x, z, deep) => { const d = Math.max(0, Math.hypot(x - Math.min(60, Math.max(0, x)), z) - 9), k = Math.max(0, 1 - d / 84); return -deep + (deep - 25) * k ** 1.35 }

export function createValley(renderer, mat, U, stones) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const own = { uValeL: { value: null }, uValeS: { value: null }, uValeN: { value: null }, uValeD: { value: new THREE.Vector4(80, VALE_R, 0, 0) }, uValeSun: { value: new THREE.Vector3(0, 1, 0) }, uValeRows: { value: new THREE.Vector3() }, uStack: { value: Array.from({ length: STACKS }, () => new THREE.Vector4(0, 0, 0, -1e3)) } }
  const bakeMat = (frag) => mat(bakeVert, frag, { depthTest: false, depthWrite: false, defines: { RIM: 1 } }, own)
  const landM = bakeMat(valeLandFrag), skinM = bakeMat(valeSkinFrag), sunM = bakeMat(valeSunFrag)
  const map = (n, type, format = THREE.RGBAFormat) => new THREE.WebGLRenderTarget(n, n, { type, format, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: true })
  const rts = { land: null, skin: null, sun: null }, pass = (m, rt) => { quad.material = m; stones.drawTo(scene, cam, rt) }
  let mesh = null, of = '', lit = ''
  function build() {
    if (mesh) return mesh
    // (rings round the middle, further apart the further out)
    const g = new THREE.BufferGeometry(), at = new Float32Array((RINGS + 1) * ROUND * 3), index = []
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i < ROUND; i++) {
      const r = 5 + (VALE_R - 6) * (j / RINGS) ** 1.35, a = ((i + (j & 1) * 0.5) / ROUND) * Math.PI * 2
      at.set([Math.cos(a) * r, 0, Math.sin(a) * r], (j * ROUND + i) * 3)
      if (j < RINGS) { const b = j * ROUND + ((i + 1) % ROUND), c = j * ROUND + i; index.push(c, b, c + ROUND, b, b + ROUND, c + ROUND) }
    }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3))
    g.setIndex(index)
    mesh = new THREE.Mesh(g, mat(valleyVert, valleyFrag, { side: THREE.DoubleSide, defines: { ABYSS: 1 } }, own))
    mesh.frustumCulled = false
    mesh.visible = false
    return mesh
  }
  return {
    // Once a headland's land is laid out (crags.js) and its plan is there to be read (uRim). r: the ramp rows of its stone and of its slate
    open(r) {
      build()
      own.uValeRows.value.set(r[0], r[1], 0)
      if (of === crags.map) return mesh
      of = crags.map
      own.uValeD.value.x = crags.spec.edge.vale
      own.uStack.value.forEach((v, i) => { const s = crags.stacks[i]; if (s) v.set(s.x, s.z, s.r, s.y); else v.set(0, 0, 0, -1e3) })
      own.uStack.value.forEach((v, i) => { const s = crags.stacks[i]; if (s) v.w = s.y })
      rts.land ??= map(N, THREE.HalfFloatType)
      rts.skin ??= map(N, THREE.UnsignedByteType)
      rts.sun ??= map(SUN, THREE.UnsignedByteType)
      own.uValeL.value = own.uValeS.value = own.uValeN.value = null
      pass(landM, rts.land)
      own.uValeL.value = rts.land.texture
      pass(skinM, rts.skin)
      own.uValeS.value = rts.skin.texture
      own.uValeN.value = rts.sun.texture
      lit = ''
      return mesh
    },
    // everything it draws with, for compileAhead (main.js), as stones.ahead has it
    ahead() { build(); const m = (x) => new THREE.Mesh(quad.geometry, x); return [...[landM, skinM, sunM].map((x) => [m(x), stones.fieldRT, cam, scene]), [mesh]] },
    get mesh() { return mesh },
    // deep: how far under the headland it lies (m; 0: none here). fair: how clear the weather is (1 .. 0: mist up to under the rim); drift: how far the wind has carried the mist (m); sun: the way to the light
    update(deep, { fair = 1, drift = 0, sun = null } = {}) {
      if (!deep) { if (mesh) mesh.visible = false; U.uAbyss.value.x = -1e3; return }
      build().visible = true
      const m = 1 - fair
      // the mist's top, how soon it thins over that (m), how thick it is (1/m), how deep the valley lies
      U.uAbyss.value.set(-deep + 4 + (deep - 10.5) * m ** 0.6, 5 - 1.6 * m, 0.02 + 0.3 * m ** 1.5, deep)
      U.uAbyss2.value.set(drift, m, 0, 0)
      const now = `${sun.x.toFixed(2)} ${sun.y.toFixed(2)} ${sun.z.toFixed(2)}`
      if (now !== lit && rts.sun && of) {
        lit = now
        own.uValeSun.value.copy(sun)
        own.uValeN.value = null
        pass(sunM, rts.sun)
        own.uValeN.value = rts.sun.texture
      }
    },
  }
}
