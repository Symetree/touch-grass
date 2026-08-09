// Headless verification for brief-grid — pinned 134×75 simulation grid.
// Run: node scripts/verify-pinned-grid.mjs  (from proto/)
import { createGame } from '../src/game/core.js'
import { CFG, FIELD_W, FIELD_H, UPGRADES, PLOTS, SPECIES, MACHINE_BASE } from '../src/game/config.js'

let failures = 0
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg) }
  else console.log('  ok:', msg)
}

function fillEndgame(G) {
  G.S.run.coins = 1e15
  while (G.S.run.ownedCount < PLOTS.length) G.actions.buyField()
  for (const u of UPGRADES) {
    G.S.run.up[u.id] ??= 0
    while ((G.S.run.up[u.id] || 0) < u.max) {
      if (!G.actions.buyUpgrade(u.id)) break
    }
  }
  // Best-ish crop on every cell, fully grown; fill every slot.
  const fescue = SPECIES.findIndex(s => s.key === 'fescue')
  for (let i = 0; i < PLOTS.length; i++) {
    const f = G.getField(i)
    for (let c = 0; c < f.w * f.h; c++) {
      if (f.dock[c]) continue
      f.tier[c] = fescue
      f.cutAt[c] = G.now - SPECIES[fescue].growT * 3 * 1000
    }
    while (G.machinesOn(i) < G.machineSlots(i)) {
      G.S.run.view = i
      if (!G.actions.buyMachine()) break
    }
  }
  G.S.run.view = 0
}

function measureCoinsPerSec(G, secs = 8) {
  const before = Object.values(G.S.run.silos || {}).reduce((a, b) => a + (b || 0), 0)
    + G.S.run.coins
  const steps = Math.round(secs / 0.05)
  for (let t = 0; t < steps; t++) {
    G.now += 50
    G.updateAutomation(0.05)
    G.collectVisibleSilos()
  }
  const after = Object.values(G.S.run.silos || {}).reduce((a, b) => a + (b || 0), 0)
    + G.S.run.coins
  return (after - before) / secs
}

const SIZES = [
  [1280, 800],
  [1600, 900],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
]

console.log('\n=== 1. Identical economy at every window size ===')
const rows = []
for (const [w, h] of SIZES) {
  const G = createGame({ storage: null, width: w, height: h })
  fillEndgame(G)
  const f = G.getField(0)
  const cells = f.w * f.h
  let slots = 0
  for (let i = 0; i < PLOTS.length; i++) slots += G.machineSlots(i)
  const cps = measureCoinsPerSec(G)
  rows.push({ w, h, cells, slots, machines: G.S.run.machines.length, cps })
}

console.log('window\t\tcells\tslots\tmachines\tcoins/s')
for (const r of rows) {
  console.log(`${r.w}×${r.h}\t${r.cells}\t${r.slots}\t${r.machines}\t\t${r.cps.toFixed(1)}`)
}
const base = rows[1] // 1600×900
for (const r of rows) {
  assert(r.cells === FIELD_W * FIELD_H, `${r.w}×${r.h} cells ${r.cells} === ${FIELD_W * FIELD_H}`)
  assert(r.slots === 32, `${r.w}×${r.h} slots ${r.slots} === 32`)
  assert(r.machines === 32, `${r.w}×${r.h} machines ${r.machines} === 32`)
  const ratio = r.cps / base.cps
  assert(ratio > 0.85 && ratio < 1.15, `${r.w}×${r.h} coins/s ${r.cps.toFixed(1)} within ~15% of baseline ${base.cps.toFixed(1)} (ratio ${ratio.toFixed(3)})`)
}

console.log('\n=== 2. Resizing does not touch the field ===')
{
  const G = createGame({ storage: null, width: 1600, height: 900 })
  const f = G.getField(0)
  const rye = SPECIES.findIndex(s => s.key === 'rye')
  for (let i = 0; i < f.w * f.h; i++) { f.tier[i] = rye; f.cutAt[i] = G.now }
  const planted = [...f.tier].filter(t => t === rye).length
  G.S.run.coins = 1e9
  G.actions.buyMachine()
  const machinesBefore = G.S.run.machines.length
  for (const [w, h] of SIZES) G.resize(w, h)
  G.resize(1600, 900)
  const f2 = G.getField(0)
  const plantedAfter = [...f2.tier].filter(t => t === rye).length
  assert(f2.w === FIELD_W && f2.h === FIELD_H, `after resize grid ${f2.w}×${f2.h}`)
  assert(plantedAfter === planted, `planted ${plantedAfter} === ${planted}`)
  assert(G.S.run.machines.length === machinesBefore, `machines ${G.S.run.machines.length} === ${machinesBefore}`)
  assert(f2 === f, 'resize did not replace field object')
}

console.log('\n=== 3. Save survives a window-size change (NN resample) ===')
{
  // Fabricate a non-134×75 save (old 1920×1080-shaped grid) and load into pinned game.
  const store = {
    data: null,
    setItem(_k, v) { this.data = v },
    getItem() { return this.data },
    removeItem() { this.data = null },
  }
  const ow = 160, oh = 90 // old window-derived size
  const n = ow * oh
  const tier = new Array(n).fill(0)
  const cutRel = new Array(n).fill(-100)
  const fi = SPECIES.findIndex(s => s.key === 'fescue')
  for (let i = 0; i < n; i++) {
    if (i % 3 === 0) { tier[i] = fi; cutRel[i] = -200 }
  }
  const plantedSrc = tier.filter(t => t === fi).length
  const savedAt = Date.now()
  store.setItem('x', JSON.stringify({
    run: {
      coins: 1000, seeds: SPECIES.map(() => 0), up: {}, ownedCount: 1, view: 0,
      armed: 1, spent: 0, machines: [{ f: 0, target: -1, work: 0, paused: false, x: 150, y: 80 }],
      silos: {}, mastery: {},
    },
    meta: { unlocked: SPECIES.map((_, i) => i === 0 || i === 1), firstRun: false,
      totalCoins: 0, totalCut: 0, totalSeed: 0, playtime: 0,
      speciesHarvests: {}, biomeHarvests: {} },
    savedAt,
    cells: { 0: { w: ow, h: oh, t: tier, c: cutRel } },
  }))

  const G = createGame({ storage: store, width: 1280, height: 800 })
  G.load()
  const f = G.getField(0)
  assert(f.w === FIELD_W && f.h === FIELD_H, `loaded grid ${f.w}×${f.h}`)
  const planted = [...f.tier].filter(t => t === fi).length
  assert(planted > 0, `resampled field not bare (planted ${planted}, src had ${plantedSrc})`)
  // Rough density preservation
  const densSrc = plantedSrc / n
  const densDst = planted / (f.w * f.h)
  assert(Math.abs(densSrc - densDst) < 0.05, `density ${densDst.toFixed(3)} ≈ src ${densSrc.toFixed(3)}`)
  const m = G.S.run.machines[0]
  assert(m.x <= f.w - 1 && m.y <= f.h - 1, `machine clamped to ${m.x},${m.y} within ${f.w}×${f.h}`)
}

console.log('\n=== 4. First machine cost band at 1600×900 ===')
{
  const G = createGame({ storage: null, width: 1600, height: 900 })
  const cost = G.machineCost()
  assert(cost === MACHINE_BASE, `first machine cost ${cost} === MACHINE_BASE ${MACHINE_BASE}`)
  // §4.8 45–90s band is pacing against hand income; cost itself is unchanged by the pin.
  console.log(`  first machine costs ${cost} (unchanged; pacing depends on hand cps)`)
}

console.log('\n=== 5. Derived cellPx ===')
{
  const G = createGame({ storage: null, width: 1600, height: 900 })
  assert(Math.abs(CFG.cellPx - 1600 / FIELD_W) < 1e-9, `cellPx ${CFG.cellPx} === ${1600 / FIELD_W}`)
  G.resize(1920, 1080)
  assert(Math.abs(CFG.cellPx - 1920 / FIELD_W) < 1e-9, `after resize cellPx ${CFG.cellPx}`)
  assert(G.getField(0).w === FIELD_W, 'resize did not change fieldW')
}

console.log('\n=== 6. Backyard full field (§61) — no off-lawn docks ===')
{
  const G = createGame({ storage: null, width: 1600, height: 900 })
  const f = G.getField(0)
  const total = f.w * f.h
  let playable = 0
  for (let i = 0; i < total; i++) if (!f.dock[i]) playable++
  assert(total === FIELD_W * FIELD_H, `plot 0 cells ${total} === ${FIELD_W * FIELD_H}`)
  assert(playable === total, `plot 0 playable ${playable} === ${total} (no paved dock stamp)`)
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASSED')
process.exit(failures ? 1 : 0)
