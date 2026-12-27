import * as THREE from 'three'
import { bakeVert, valeLandFrag, valeSkinFrag, valeSunFrag, valleyVert, valleyFrag, gorgeLandFrag, gorgeSkinFrag } from './shaders.js'
import { crags, waterOf, endOf } from './crags.js'

// What a headland (the Rocky Snow's: CRAGS.frost.edge in crags.js) looks down on: a valley of its true size, some sixty metres deep and wide enough to fill all one sees past the rim. The headland's
// foot runs down in ridges to a frozen river, and on the river's other side the mountains go up again, out of the picture. Nobody walks there, and the lens never has it sharp: so all of it is worked
// out beforehand, into three small pictures, and what is spent there goes into its large shapes and its light, which is what the blur leaves
//   land    how high it lies, with gullies run down its slopes, and which way it faces (valeLandFrag)
//   skin    where it is snow, where rock, where ice, and how much sky it sees (valeSkinFrag)
//   sun     where the sun reaches: past its ridges, the headland and the great rocks (valeSunFrag; drawn anew as the sun moves)
// The Rocky Falls look down into a gorge instead (gorgeLandFrag, gorgeSkinFrag): a green one, with the pool their river falls into and the river that runs off out of it. How far any place in it lies
// from its walls and from its water is worked out here (gorgeOf).
// The cliff that goes down to it: cliff.js. The air in between, and the mist that comes with the weather: deepAir in shaders.js

const N = 1024, SUN = 1024
export const VALE_R = 250 // (m each way from the middle)
const ROUND = 288 // (points round each of its rings)
const STACKS = 24
const GORGE = { r: 80, x: 62, z: 0, n: 192 } // (its pictures: how far they reach each way (m), about where; and the points across of what is worked out here)
// how high the headland's foot lies there, but for its gullies (valeBase in shaders.js: the same)
export const valeFoot = (x, z, deep) => { const d = Math.max(0, Math.hypot(x - Math.min(60, Math.max(0, x)), z) - 9), k = Math.max(0, 1 - d / 84); return -deep + (deep - 25) * k ** 1.35 }

// A line through its points, rounded off between them; w: what else goes along it (0: nothing)
export function lineOf(at, w = null) {
  const out = []
  for (let i = 0; i < at.length - 1; i++) {
    const [p, q, r, s] = [at[Math.max(0, i - 1)], at[i], at[i + 1], at[Math.min(at.length - 1, i + 2)]], m = Math.max(2, Math.ceil(Math.hypot(r[0] - q[0], r[1] - q[1]) / 1.2))
    for (let k = 0; k < m; k++) { const t = k / m; out.push([...[0, 1].map((c) => 0.5 * (2 * q[c] + (r[c] - p[c]) * t + (2 * p[c] - 5 * q[c] + 4 * r[c] - s[c]) * t * t + (3 * q[c] - p[c] - 3 * r[c] + s[c]) * t * t * t)), w ? w[i] + (w[i + 1] - w[i]) * t : 0]) }
  }
  return out
}
// Of a gorge (edge, in CRAGS: crags.js), point by point: how far in from its rim it lies (m; less than 0: up on the plateau), how far outside the water, how far down along that
function gorgeOf(E, rim) {
  const { r, x: cx, z: cz, n } = GORGE, water = waterOf(E), end = endOf(E), data = new Float32Array(n * n * 4), edge = rim.filter((_, i) => i % 3 === 0 || Math.hypot(...rim[i]) > 36)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = cx - r + ((i + 0.5) / n) * 2 * r, z = cz - r + ((j + 0.5) / n) * 2 * r
    let best = 1e9, inside = false
    for (let k = 0, o = edge.length - 1; k < edge.length; o = k++) {
      const p = edge[k], q = edge[o], bx = q[0] - p[0], bz = q[1] - p[1], t = Math.min(1, Math.max(0, ((x - p[0]) * bx + (z - p[1]) * bz) / (bx * bx + bz * bz + 1e-9))), d = (x - p[0] - bx * t) ** 2 + (z - p[1] - bz * t) ** 2
      if (d < best) best = d
      if (p[1] > z !== q[1] > z && x < ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0]) inside = !inside
    }
    data.set([Math.sqrt(best) * (inside ? -1 : 1), ...water(x, z), end(x, z)], (j * n + i) * 4)
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType)
  Object.assign(t, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true })
  return t
}

export function createValley(renderer, mat, U, stones) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const own = { uValeL: { value: null }, uValeS: { value: null }, uValeN: { value: null }, uValeD: { value: new THREE.Vector4(80, VALE_R, 0, 0) }, uValeSun: { value: new THREE.Vector3(0, 1, 0) }, uValeRows: { value: new THREE.Vector4() }, uValeRow2: { value: new THREE.Vector4() }, uGorge: { value: null }, uPlunge: { value: new THREE.Vector4(0, 0, 1, -1e3) }, uPlunge2: { value: new THREE.Vector4() }, uStack: { value: Array.from({ length: STACKS }, () => new THREE.Vector4(0, 0, 0, -1e3)) } }
  const bakeMat = (frag) => mat(bakeVert, frag, { depthTest: false, depthWrite: false, defines: { RIM: 1 } }, own)
  const lands = { snow: bakeMat(valeLandFrag), green: bakeMat(gorgeLandFrag) }, skins = { snow: bakeMat(valeSkinFrag), green: bakeMat(gorgeSkinFrag) }, sunM = bakeMat(valeSunFrag), shown = {}
  const kindOf = (map) => (map === 'falls' ? 'green' : 'snow')
  const map = (n, type, format = THREE.RGBAFormat) => new THREE.WebGLRenderTarget(n, n, { type, format, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: true })
  const rts = { land: null, skin: null, sun: null }, pass = (m, rt) => { quad.material = m; stones.drawTo(scene, cam, rt) }
  let mesh = null, of = '', lit = ''
  // kind: 'snow' or 'green'; about: where its rings lie closest (x, z)
  function build(kind, about = [0, 0]) {
    if (shown[kind]) {
      if (mesh !== shown[kind] && mesh) mesh.visible = false
      return (mesh = shown[kind])
    }
    if (mesh) mesh.visible = false
    // (rings round the middle, or round the pool, further apart the further out)
    const RINGS = kind === 'green' ? 210 : 120, g = new THREE.BufferGeometry(), at = new Float32Array((RINGS + 1) * ROUND * 3), index = [], green = kind === 'green', from = green ? 0.2 : 5, reach = green ? 134 : VALE_R - 6, by = green ? 1.7 : 1.35
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i < ROUND; i++) {
      const r = from + reach * (j / RINGS) ** by, a = ((i + (j & 1) * 0.5) / ROUND) * Math.PI * 2
      at.set([about[0] + Math.cos(a) * r, 0, about[1] + Math.sin(a) * r], (j * ROUND + i) * 3)
      if (j < RINGS) { const b = j * ROUND + ((i + 1) % ROUND), c = j * ROUND + i; index.push(c, b, c + ROUND, b, b + ROUND, c + ROUND) }
    }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3))
    g.setIndex(index)
    mesh = new THREE.Mesh(g, mat(valleyVert, valleyFrag, { side: THREE.DoubleSide, defines: { ABYSS: 1, ...(green && { GREEN: 1 }) } }, own))
    mesh.frustumCulled = false
    mesh.visible = false
    return (shown[kind] = mesh)
  }
  return {
    // Once a headland's land is laid out (crags.js) and its plan is there to be read (uRim). r: the ramp rows of its stone and of its slate (a gorge's: of its stone, the red-brown, the ochre, the soil, the moss, the grass, the water)
    open(r) {
      const kind = kindOf(crags.map), E = crags.spec.edge, green = kind === 'green'
      build(kind, E.pool?.at)
      own.uValeRows.value.set(r[0], r[1], r[2] ?? 0, r[3] ?? 0)
      if (green) own.uValeRow2.value.set(r[4], r[5], r[6], 1)
      if (of === crags.map) return mesh
      of = crags.map
      own.uValeD.value.set(E.vale, green ? GORGE.r : VALE_R, green ? GORGE.x : 0, green ? GORGE.z : 0)
      own.uGorge.value?.dispose()
      own.uGorge.value = green ? gorgeOf(E, crags.rim) : null
      if (green) own.uPlunge.value.set(...(E.plunge ?? E.pool.at), 2.5, -E.vale)
      own.uStack.value.forEach((v, i) => { const s = crags.stacks[i]; if (s) v.set(s.x, s.z, s.r, s.y); else v.set(0, 0, 0, -1e3) })
      own.uStack.value.forEach((v, i) => { const s = crags.stacks[i]; if (s) v.w = s.y })
      rts.land ??= map(N, THREE.HalfFloatType)
      rts.skin ??= map(N, THREE.UnsignedByteType)
      rts.sun ??= map(SUN, THREE.UnsignedByteType)
      own.uValeL.value = own.uValeS.value = own.uValeN.value = null
      pass(lands[kind], rts.land)
      own.uValeL.value = rts.land.texture
      pass(skins[kind], rts.skin)
      own.uValeS.value = rts.skin.texture
      own.uValeN.value = rts.sun.texture
      lit = ''
      return mesh
    },
    // everything it draws with, for compileAhead (main.js), as stones.ahead has it
    ahead(map, about) { const kind = kindOf(map); build(kind, about); const m = (x) => new THREE.Mesh(quad.geometry, x); return [...[lands[kind], skins[kind], sunM].map((x) => [m(x), stones.fieldRT, cam, scene]), [mesh]] },
    get mesh() { return mesh }, own,
    // deep: how far under the headland it lies (m; 0: none here). fair: how clear the weather is (1 .. 0: mist up to under the rim); drift: how far the wind has carried the mist (m); sun: the way to the light
    update(deep, { fair = 1, drift = 0, sun = null } = {}) {
      if (!deep) { if (mesh) mesh.visible = false; U.uAbyss.value.x = -1e3; return }
      build(kindOf(of)).visible = true
      const m = 1 - fair
      // the mist's top, how soon it thins over that (m), how thick it is (1/m), how deep the valley lies
      U.uAbyss.value.set(-deep + 4 + (deep - 10.5) * m ** 0.6, 5 - 1.6 * m, 0.02 + 0.3 * m ** 1.5, deep)
      if (kindOf(of) === 'green') U.uAbyss.value.set(-deep + 2 + 0.45 * deep * m ** 0.7, 7 - 1.5 * m, 0.018 + 0.045 * m ** 1.5, deep) // (the spray hangs in it on the clearest day)
      if (crags.spec.edge?.low) U.uAbyss.value.set(-deep - 3.5 + 3 * m, 4, 0.14, deep) // (past its second edge: mist, whatever the weather)
      U.uAbyss2.value.set(drift, m, kindOf(of) === 'green' && crags.spec.edge?.low ? deep - 0.8 : 0, 0)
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
