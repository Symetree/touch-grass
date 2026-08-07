// Headless: JS groundKindAt zones + dock stamp (brief-suburban-lot.md).
// Run: node scripts/verify-lot-zones.mjs  (from proto/)
import {
  groundKindAtJS,
  isPlayableGrassJS,
  KIND_LAWN,
  KIND_SIDEWALK,
  KIND_DRIVEWAY,
  KIND_ROAD,
  KIND_KERB,
  KIND_NAMES,
  LOT_DEFAULTS,
  LOT_GLSL,
  lotState,
  resetLotDefaults,
  roadEdgeXJS,
  wingEdgeZJS,
  inApronWingJS,
} from '../src/game/lot.js'
import { createGame } from '../src/game/core.js'
import { FIELD_W, FIELD_H } from '../src/game/config.js'
import {
  setLawnFieldBounds, playableCellCount, BACKYARD_VIEW,
} from '../src/game/lawn.js'
import { computeFieldBounds } from '../src/three/grass.js'

let failures = 0
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg) }
  else console.log('  ok:', msg)
}

resetLotDefaults()

console.log('\n=== 1. Point samples (JS zones) ===')
const samples = [
  // front lawn
  [-10, -20, KIND_LAWN],
  [0, -25, KIND_LAWN],
  // sidewalk longitudinal (outside driveway band)
  [10, -25, KIND_SIDEWALK],
  [12, -80, KIND_SIDEWALK],
  // grass parkway buffer between sidewalk and street
  [20, -28, KIND_LAWN],
  [20, -80, KIND_LAWN],
  // kerb (outside driveway band)
  [25.5, -30, KIND_KERB],
  // road
  [30, -30, KIND_ROAD],
  [40, -80, KIND_ROAD],
  [60, -80, KIND_ROAD],
  // left of lot is lawn (no house), except inside driveway strip
  [-30, -20, KIND_LAWN],
  [-40, -25, KIND_LAWN],
  // driveway — continuous strip up to the apron
  [0, -60, KIND_DRIVEWAY],
  [10, -60, KIND_DRIVEWAY],
  [-50, -60, KIND_DRIVEWAY],
  [13, -60, KIND_DRIVEWAY],
  [20, -70, KIND_DRIVEWAY],
  [24.5, -48.5, KIND_DRIVEWAY],
  // apron: kerb width reads as asphalt across the crossing (depressed kerb)
  [25.5, -60, KIND_ROAD],
  [25.5, -48.5, KIND_ROAD],
  // far chamfer — concrete still holds past apronX where the edge is slanted…
  [25.5, -71.5, KIND_DRIVEWAY],
  // …and asphalt bites the kerb lip just beyond the strip's far edge
  [25.9, -72.5, KIND_ROAD],
  [25.4, -72.5, KIND_KERB],
  // ...but the driveway never reaches into the road proper
  [22.5, -60, KIND_DRIVEWAY],
  [30, -60, KIND_ROAD],
]

for (const [x, z, expect] of samples) {
  const got = groundKindAtJS(x, z)
  assert(got === expect, `(${x},${z}) → ${KIND_NAMES[got]} (want ${KIND_NAMES[expect]})`)
}

console.log('\n=== 2. Dense field sample — playable ⟺ LAWN ===')
{
  let bad = 0
  const bounds = computeFieldBounds()
  for (let ix = 0; ix < 80; ix++) {
    for (let iz = 0; iz < 80; iz++) {
      const wx = bounds.fieldMinX + (ix + 0.5) / 80 * (bounds.fieldMaxX - bounds.fieldMinX)
      const wz = bounds.fieldMinZ + (iz + 0.5) / 80 * (bounds.fieldMaxZ - bounds.fieldMinZ)
      const kind = groundKindAtJS(wx, wz)
      const play = isPlayableGrassJS(wx, wz)
      if (play !== (kind === KIND_LAWN)) bad++
    }
  }
  assert(bad === 0, `playable iff LAWN on 80×80 grid (bad=${bad})`)
}

console.log('\n=== 3. LOT_GLSL ↔ JS kind constant lockstep ===')
assert(LOT_GLSL.includes('KIND_LAWN     = 0.0'), 'GLSL KIND_LAWN = 0')
assert(LOT_GLSL.includes('KIND_SIDEWALK = 1.0'), 'GLSL KIND_SIDEWALK = 1')
assert(LOT_GLSL.includes('KIND_DRIVEWAY = 2.0'), 'GLSL KIND_DRIVEWAY = 2')
assert(LOT_GLSL.includes('KIND_ROAD     = 3.0'), 'GLSL KIND_ROAD = 3')
assert(LOT_GLSL.includes('float groundKindAt(vec2 p)'), 'GLSL defines groundKindAt')
assert(LOT_GLSL.includes('bool isPlayableGrass(vec2 p)'), 'GLSL defines isPlayableGrass')
assert(LOT_DEFAULTS.sidewalkMinX === 8, 'default sidewalkMinX 8')
assert(LOT_DEFAULTS.sidewalkMaxX === 15, 'default sidewalkMaxX 15')
assert(LOT_DEFAULTS.vergeMaxX === 25, 'default vergeMaxX 25 (grass buffer)')
assert(LOT_DEFAULTS.kerbMaxX === 26, 'default kerbMaxX 26')
assert(LOT_DEFAULTS.roadMaxX >= 65, 'road past right frame edge')
assert(LOT_DEFAULTS.driveMinX <= -60, 'driveway runs off left')
assert(LOT_DEFAULTS.apronX <= LOT_DEFAULTS.kerbMaxX, 'driveway does not cover asphalt')
assert(LOT_DEFAULTS.driveMaxZ - LOT_DEFAULTS.driveMinZ >= 20, 'driveway is wide')
assert(LOT_DEFAULTS.driveMaxZ <= -46, 'driveway sits up-frame')
assert(
  LOT_DEFAULTS.apronX === LOT_DEFAULTS.vergeMaxX,
  'apron ends on the kerb line — kerb is depressed through the driveway',
)
assert(
  LOT_DEFAULTS.apronFarZ < LOT_DEFAULTS.apronKneeZ
  && LOT_DEFAULTS.apronKneeZ < LOT_DEFAULTS.apronNearZ,
  'apron vertices ordered far → knee → near',
)
assert(LOT_GLSL.includes('float roadEdgeX(float z)'), 'GLSL defines roadEdgeX')

// Road edge traced off the reference screenshot with scripts/trace-apron.mjs
// (sub-pixel luma crossing, unprojected onto the ground plane). Guards the
// apron chamfer: a square far corner misses these by ~0.25u.
console.log('\n=== 3b. Road edge matches the traced reference ===')
{
  const traced = [
    [-79.6, 26.00], [-76.6, 26.00], [-73.7, 26.00], [-73.1, 26.00],
    [-72.4, 25.79], [-71.7, 25.67], [-71.1, 25.50], [-70.4, 25.37],
    [-69.8, 25.25], [-69.2, 25.11], [-68.6, 24.95],
    [-66.2, 25.00], [-63.5, 25.00], [-55.0, 25.00],
  ]
  let worst = 0
  let worstAt = 0
  for (const [z, x] of traced) {
    const d = Math.abs(roadEdgeXJS(z) - x)
    if (d > worst) { worst = d; worstAt = z }
  }
  // 0.1u ≈ 1.2px at this depth — inside the screenshot's own edge blur.
  assert(worst < 0.1, `road edge within 0.1u of trace (worst ${worst.toFixed(3)} at z=${worstAt})`)
}
console.log('\n=== 3c. Apron wing matches the traced reference ===')
{
  // Centres of the drawn line closing the wing (scripts/trace-joints.mjs).
  const traced = [
    [16.48, -71.56], [17.21, -71.40], [17.91, -71.08], [18.60, -70.77],
    [19.29, -70.45], [20.01, -70.30], [20.69, -69.98], [21.36, -69.68],
    [22.03, -69.37], [22.73, -69.22], [23.39, -68.92],
  ]
  let worst = 0
  let worstAt = 0
  for (const [x, z] of traced) {
    const d = Math.abs(wingEdgeZJS(x) - z)
    if (d > worst) { worst = d; worstAt = x }
  }
  assert(worst < 0.25, `wing edge within 0.25u of trace (worst ${worst.toFixed(3)} at x=${worstAt})`)
  // The wing closes on the inner corner of the depressed kerb, not the apron edge.
  const tip = LOT_DEFAULTS.apronX - (LOT_DEFAULTS.kerbMaxX - LOT_DEFAULTS.vergeMaxX)
  assert(
    Math.abs(wingEdgeZJS(tip) - LOT_DEFAULTS.apronKneeZ) < 1e-6,
    'wing tip sits on the apron knee',
  )
  assert(inApronWingJS(20, -70.5), 'wing covers the flare')
  assert(!inApronWingJS(20, -60), 'wing stops short of the driveway body')
  assert(!inApronWingJS(10, -71.5), 'wing starts at the sidewalk edge')
}
assert(LOT_DEFAULTS.crossMinZ > LOT_DEFAULTS.crossMaxZ, 'cross band disabled')
assert(LOT_DEFAULTS.houseMaxX < -100, 'no house zone')
assert(groundKindAtJS(20, -80) === KIND_LAWN, 'parkway is playable grass')
assert(groundKindAtJS(20, -70) === KIND_DRIVEWAY, 'driveway cuts through parkway')
assert(groundKindAtJS(32, -60) === KIND_ROAD, 'asphalt visible beside driveway apron')
assert(groundKindAtJS(60, -90) === KIND_ROAD, 'far-right is asphalt, not lawn')

console.log('\n=== 4. Inactive lot (views 1–7) → always LAWN ===')
{
  let n = 0
  for (const [x, z] of [[40, -80], [-30, -35], [18, -43]]) {
    if (groundKindAtJS(x, z, lotState, false) !== KIND_LAWN) n++
  }
  assert(n === 0, 'uLotActive off → LAWN everywhere')
}

console.log('\n=== 5. Dock stamp uses zones ===')
{
  const bounds = computeFieldBounds()
  setLawnFieldBounds(bounds)
  const store = {
    data: null,
    getItem() { return this.data },
    setItem(_k, v) { this.data = v },
    removeItem() { this.data = null },
  }
  const G = createGame({ storage: store, width: 1600, height: 900 })
  G.restampBackyardDocks()
  const f0 = G.getField(0)
  const playable = playableCellCount(f0)
  const total = FIELD_W * FIELD_H
  assert(total === f0.w * f0.h, `grid ${FIELD_W}×${FIELD_H}`)
  assert(playable > total * 0.15, `playable substantial (${playable})`)
  assert(playable < total, `something blocked (${total - playable})`)

  const fieldW = bounds.fieldMaxX - bounds.fieldMinX
  const fieldD = bounds.fieldMaxZ - bounds.fieldMinZ
  function cellAt(wx, wz) {
    const cx = Math.floor(((wx - bounds.fieldMinX) / fieldW) * f0.w)
    const cy = Math.floor(((wz - bounds.fieldMinZ) / fieldD) * f0.h)
    return cy * f0.w + cx
  }
  assert(f0.dock[cellAt(32, -55)] === 1, 'road docked')
  assert(f0.dock[cellAt(5, -60)] === 1, 'driveway docked')
  assert(f0.dock[cellAt(-50, -60)] === 1, 'driveway far-left docked')
  assert(f0.dock[cellAt(20, -80)] === 0, 'parkway verge playable')
  assert(f0.dock[cellAt(0, -25)] === 0, 'front lawn playable')
  assert(BACKYARD_VIEW === 0, 'BACKYARD_VIEW is 0')
  console.log(`  playable cells: ${playable} / ${total}`)
}

if (failures) {
  console.error(`\n${failures} failure(s)`)
  process.exit(1)
}
console.log('\nAll lot-zone checks passed.')
