// Headless, no-DOM verification for the step 1 core -> shader bridge
// (.cursor/brief-merge-step1.md, "Verification" #1). Exercises the real
// field.js code path (not a re-implementation of it) against a field seeded
// with several species at staggered cutAt values, and times one full
// buffer fill to decide the full-rate-vs-throttle question.
//
// Run: node proto/scripts/verify-field-bridge.mjs

import { performance } from 'node:perf_hooks'
import { createGame } from '../src/game/core.js'
import { computeFieldBounds } from '../src/three/grass.js'
import { createFieldTexture, createFieldSystem } from '../src/three/field.js'

let failures = 0
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg) }
}

const G = createGame({ storage: null, width: 1600, height: 900 })
const view = G.S.run.view
const f = G.getField(view)
const n = f.w * f.h

// Several species with very different growT (Wild 25s .. Ashgrass 380s),
// staggered cutAt spanning "just cut" to "long overdue", plus scattered
// docked cells.
const SPECIES_TO_TRY = [0, 1, 4, 8, 13]
const now = Date.now()
for (let i = 0; i < n; i++) {
  f.tier[i] = SPECIES_TO_TRY[i % SPECIES_TO_TRY.length]
  const ageMs = (i * 7919) % 420000 // up to ~420s ago — past Ashgrass's 380s growT
  f.cutAt[i] = now - ageMs
  if (i % 97 === 0) f.dock[i] = 1
}
G.now = now

const fieldBounds = computeFieldBounds() // the real camera-frustum bounds, not a guess
const grassMaterialStub = { uniforms: { uField: { value: null } } }
const fieldSystem = createFieldSystem({
  grassMaterial: grassMaterialStub, fieldBounds, texture: createFieldTexture(),
})

// field.js throttles the real rebuild to 12Hz (see field.js) — pass a huge
// safeDelta here so every call in this measurement actually fills, since
// what we want is the raw fill() cost the throttle decision was based on,
// not however much of it a given safeDelta lets through.
const FORCE_FILL_DT = 1

// One cold call (first-ever fill, includes texture allocation), then a
// steady-state average over many warmed-up calls — 60fps means this runs on
// every tick, so steady-state is the number that actually matters.
const coldStart = performance.now()
fieldSystem.update(G, FORCE_FILL_DT)
const coldMs = performance.now() - coldStart

const WARM_RUNS = 300
let warmTotal = 0, warmMin = Infinity, warmMax = 0
for (let r = 0; r < WARM_RUNS; r++) {
  for (let i = 0; i < n; i++) f.cutAt[i] = now - ((i * 7919 + r * 104729) % 420000) // vary input, avoid dead-code elim
  const t0 = performance.now()
  fieldSystem.update(G, FORCE_FILL_DT)
  const dt = performance.now() - t0
  warmTotal += dt
  if (dt < warmMin) warmMin = dt
  if (dt > warmMax) warmMax = dt
}
const warmAvgMs = warmTotal / WARM_RUNS

const texture = grassMaterialStub.uniforms.uField.value
assert(texture, 'grassMaterial.uniforms.uField.value was never set')
assert(
  texture.image.width === f.w && texture.image.height === f.h,
  `texture ${texture.image.width}x${texture.image.height} !== field ${f.w}x${f.h}`
)

const buf = texture.image.data
let mismatches = 0
for (let i = 0; i < n; i++) {
  const m = G.maturityFrac(f, i, now)
  const expectedR = m <= 0 ? 0 : m >= 1 ? 255 : (m * 255) | 0
  const expectedG = f.tier[i]
  const expectedB = f.dock[i] ? 255 : 0
  const o = i * 4
  const ok = buf[o] === expectedR && buf[o + 1] === expectedG && buf[o + 2] === expectedB && buf[o + 3] === 255
  if (!ok) {
    mismatches++
    if (mismatches <= 5) {
      console.error(
        `cell ${i} (tier ${f.tier[i]}, dock ${f.dock[i]}): got [${buf[o]},${buf[o + 1]},${buf[o + 2]},${buf[o + 3]}]`,
        `expected R=${expectedR} G=${expectedG} B=${expectedB} A=255 (maturityFrac=${m})`
      )
    }
  }
}
assert(mismatches === 0, `${mismatches} of ${n} cells mismatched R/G/B/A`)

// A second pass, unrelated cutAt values, to catch any state left over
// between fills (stale buffer reuse, wrong field reference, etc).
for (let i = 0; i < n; i++) f.cutAt[i] = now - ((i * 104729) % 420000)
fieldSystem.update(G, FORCE_FILL_DT)
let mismatches2 = 0
for (let i = 0; i < n; i++) {
  const m = G.maturityFrac(f, i, now)
  const expectedR = m <= 0 ? 0 : m >= 1 ? 255 : (m * 255) | 0
  if (buf[i * 4] !== expectedR) mismatches2++
}
assert(mismatches2 === 0, `${mismatches2} of ${n} cells mismatched R on the second fill`)

// Throttle behaviour: small safeDeltas should NOT trigger a rebuild until
// they accumulate past the 12Hz interval.
const IDX = 500
f.cutAt[IDX] = now - 100000 // long overdue -> grown, nonzero maturity
fieldSystem.update(G, 1) // force an immediate fill so buf reflects this
const grownR = buf[IDX * 4]
assert(grownR > 0, 'expected a long-overdue cell to have nonzero maturity')

f.cutAt[IDX] = now // freshly cut
for (let i = 0; i < 5; i++) fieldSystem.update(G, 0.01) // 50ms total, < 1/12s
assert(buf[IDX * 4] === grownR, 'throttle did not hold — buffer refilled before 1/12s accumulated')
fieldSystem.update(G, 1) // plenty to cross the threshold
assert(buf[IDX * 4] !== grownR, 'throttle never let a rebuild through once past 1/12s')

const worldAspect = (fieldBounds.fieldMaxZ - fieldBounds.fieldMinZ) / (fieldBounds.fieldMaxX - fieldBounds.fieldMinX)
console.log(`field: ${f.w} x ${f.h} = ${n} cells`)
console.log(`fill time — cold: ${coldMs.toFixed(3)} ms, warm avg/min/max over ${WARM_RUNS}: ${warmAvgMs.toFixed(3)} / ${warmMin.toFixed(3)} / ${warmMax.toFixed(3)} ms`)
console.log(`perf branch: ${warmAvgMs <= 2 ? 'under 2ms -> upload every frame' : 'over 2ms -> throttle to 10-15Hz'}`)
console.log(`world-space cell aspect ((maxZ-minZ)/(maxX-minX)): ${worldAspect.toFixed(4)}`)
console.log(`core grid aspect (f.h/f.w): ${(f.h / f.w).toFixed(4)}`)
console.log(failures === 0 ? 'PASS' : `FAIL (${failures} assertion(s))`)
process.exitCode = failures === 0 ? 0 : 1
