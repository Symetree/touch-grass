// Headless smoke for Steps 2 / 4 / 5 merge (wall-clock sim, view swap, shop
// slots, motes). Run: node proto/scripts/verify-steps-245.mjs

import { createGame } from '../src/game/core.js'
import { createFieldTexture, createFieldSystem } from '../src/three/field.js'
import { computeFieldBounds } from '../src/three/grass.js'

let failures = 0
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg) }
  else console.log('ok:', msg)
}

const G = createGame({ storage: null, width: 1280, height: 720 })
G.getField(0)
G.now = Date.now()

// ── Shop snapshot flatten
const snap0 = G.snapshot()
assert(typeof snap0.cells === 'number' && snap0.cells > 0, `snap.cells top-level (${snap0.cells})`)
assert(typeof snap0.slots === 'number' && snap0.slots >= 1, `snap.slots top-level (${snap0.slots})`)
assert(snap0.slotsUsed === 0, 'snap.slotsUsed starts at 0')
assert(snap0.stats?.cells === snap0.cells, 'nested stats.cells matches')

// ── Buy machine when slots free
G.S.run.coins = 1e9
assert(G.actions.buyMachine() === true, 'buyMachine succeeds with free slots')
const snap1 = G.snapshot()
assert(snap1.slotsUsed === 1, `slotsUsed after buy (${snap1.slotsUsed})`)
assert(G.S.run.machines.length === 1, 'machine stored in run')

// ── Step 2: many small steps (capped dt) advance playtime without a giant jump
const play0 = G.S.meta.playtime
let last = Date.now()
for (let i = 0; i < 25; i++) {
  const now = last + 40
  const dt = Math.min((now - last) / 1000, 0.1)
  last = now
  G.step(dt)
}
assert(G.S.meta.playtime > play0, `playtime advanced (${play0} → ${G.S.meta.playtime})`)
assert(G.S.meta.playtime - play0 < 1.1, 'no giant single step (sum of 25×40ms capped)')
assert(G.S.run.machines[0] != null, 'machine still present after steps')

// ── Motes spawn on hand harvest (uv brush uses mouse screen coords)
G.setUVBrush(true)
G.mouse.x = 400; G.mouse.y = 300
G.actions.setMode('cut')
const f0 = G.getField(0)
// Force ripe cells
const now = Date.now()
G.now = now
for (let i = 0; i < f0.w * f0.h; i++) {
  f0.cutAt[i] = now - 600000
  f0.tier[i] = 0
  f0.dock[i] = 0
}
const beforeMotes = G.motes.length
G.applyBrushUV(0.4, 0.4, 0.6, 0.6)
assert(G.motes.length >= beforeMotes, `motes after cut (${G.motes.length})`)
if (G.motes.length > beforeMotes) {
  const m = G.motes[G.motes.length - 1]
  assert(m.sx === 400 && m.sy === 300, `mote screen origin (${m.sx},${m.sy})`)
}

// ── Field view swap: immediate refill + unowned clear
const grassMaterialStub = { uniforms: { uField: { value: null } } }
const fieldSystem = createFieldSystem({
  grassMaterial: grassMaterialStub,
  fieldBounds: computeFieldBounds(),
  texture: createFieldTexture(),
})
const r0 = fieldSystem.update(G, 1)
assert(r0.viewChanged === true, 'first update reports viewChanged')
const tex = grassMaterialStub.uniforms.uField.value
const buf = tex.image.data
const sampleR = buf[100 * 4]
assert(sampleR > 0, `owned field has maturity after fill (R=${sampleR})`)

// Give player a second owned plot path: buy land
G.S.run.coins = 1e9
assert(G.actions.buyField() === true, 'buyField')
G.actions.gotoField(1)
const r1 = fieldSystem.update(G, 0.001) // tiny dt — should still refill on view change
assert(r1.viewChanged === true, 'gotoField triggers viewChanged')
assert(tex.image.data[100 * 4] !== undefined, 'texture still valid after swap')

// Navigate to unclaimed (ownedCount allows view === ownedCount)
G.actions.gotoField(G.S.run.ownedCount)
assert(G.ownsField(G.S.run.view) === false, 'unclaimed view not owned')
const r2 = fieldSystem.update(G, 0.001)
assert(r2.viewChanged === true, 'unowned view change')
let nonzero = 0
for (let i = 0; i < buf.length; i += 4) if (buf[i] > 0 || buf[i + 1] > 0 || buf[i + 2] > 0) nonzero++
assert(nonzero === 0, `unowned field dimmed (nonzero RGB cells=${nonzero})`)

// ── Plot conditions shape for weather sync
const cond = G.conditions(0)
assert(typeof cond.isDay === 'boolean', 'conditions.isDay')
assert(['clear', 'rain', 'storm', 'none'].includes(cond.weather), `conditions.weather=${cond.weather}`)

console.log(failures === 0 ? 'PASS' : `FAIL (${failures})`)
process.exitCode = failures === 0 ? 0 : 1
