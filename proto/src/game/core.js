import {
  CFG, FIELD_W, FIELD_H, UPGRADES, SPECIES, SP, PRIMES, PRIME_PAY, OFF_PRIME_SEED,
  startingSpecies, buyable, discoverable, seedBuyable,
  PLOTS, AXES, AXIS_KEYS, AXIS_MODS,
  THRIVE, THRIVE_WIDTH, MISFIT_GROWTH, MISFIT_VALUE, MISMATCH,
  RICH_VALUE, BARREN_SLOW, BARREN_TOLERATED, WINDY_SEED, WINDY_TOLERATED,
  LOWG_VALUE, LOWG_GROWTH, LOWG_TOLERATED, OFF_PHASE, PHASE_NORM,
  landCost, MACHINE_BASE, MACHINE_GROWTH, BATTERY,
} from './config.js'
import {
  TRUNK, BRANCHES, CROWNS, MASTERY, trunkCost, branchCost, crownCost,
  BRANCH_GATE, CROWN_GATE, FREE_ALL_GATE,
} from './mastery.js'
import {
  BACKYARD_VIEW,
} from './lot.js'

export { CFG, UPGRADES, SPECIES, SP, PLOTS, AXES }
export { TRUNK, BRANCHES, CROWNS, MASTERY }
export const TIERS = SPECIES          // legacy alias for render/UI
export const MODES = ['cut', 'sow']   // fertilizer is gone (§17.3)

const SAVE_KEY = 'tg_proto_v17'  // v12 predates equal-sized plots (§38)

// ─── State ───────────────────────────────────────────────────────────────────
export function freshState() {
  return {
    run: {
      coins: 0,
      seeds: SPECIES.map((sp) => (sp.key === 'fescue' ? 80 : 0)),
      up: { swath:0, keen:0, soil:0, turf:0, roots:0, wheels:0, silo:0, battery:0, solar:0 },
      ownedCount: 1,
      view: 0,
      machines: [],
      silos: {},
      mastery: {},         // speciesKey -> { trunk:{}, branch, nodes:{}, crown }
      armed: SP.fescue,
      spent: 0,            // coins spent on seed this stroke, for the HUD
    },
    meta: {
      unlocked: startingSpecies(),
      totalCut: 0, totalCoins: 0, totalSeed: 0, playtime: 0,
      firstRun: true, taughtSow: false,
      ripeHarvests: 0, perfectHarvests: 0, nightHarvests: 0, stormHarvests: 0, dawnHarvests: 0,
      primeHarvests: 0, biomeHarvests: {}, speciesHarvests: {},
    },
    savedAt: Date.now(),
  }
}

// Must stay in int32 the whole way. The previous version multiplied into
// floats past 2^53 and its output clustered low, so `r > wet` almost never
// fired: the Riverbank rained permanently and the Moor sat in permanent
// thunderstorm, silently inflating every weather-primed species.
function vhash(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y)
  const xf = x - xi, yf = y - yi
  const u = xf*xf*(3-2*xf), v = yf*yf*(3-2*yf)
  const a = vhash(xi,yi), b = vhash(xi+1,yi), c = vhash(xi,yi+1), d = vhash(xi+1,yi+1)
  return (a*(1-u)+b*u)*(1-v) + (c*(1-u)+d*u)*v
}

// ─── Engine ──────────────────────────────────────────────────────────────────
export function createGame({ storage = null, width = 1600, height = 900, devMode = false } = {}) {
  const store = storage
  let S = freshState()
  let fields = {}
  let fieldW = 0, fieldH = 0
  let W = width, H = height
  let now = Date.now()
  let lastWall = now
  let timeScale = 1
  let camY = 0, turn = 0, turnFrom = 0
  let mode = 'cut'
  const mouse = { x: 0, y: 0, down: false, px: 0, py: 0 }
  const motes = []
  // Continuous mow scars for the 3D view (hand + machine). Consumed each frame
  // by mow.js — { view, cx, cy, rCells } in cell-space centre + deck radius.
  const pendingMowStamps = []
  function takeMowStamps() {
    if (!pendingMowStamps.length) return []
    return pendingMowStamps.splice(0, pendingMowStamps.length)
  }

  // ── derived
  const lv = id => S.run.up[id] || 0
  const growthMul = () => 1 + lv('soil')  * 0.22
  const valueMul  = () => 1 + lv('turf')  * 0.08
  const handMul   = () => 1 + lv('keen')  * 0.07
  const brushR    = () => CFG.brushRadius + lv('swath') * 0.82
  const machSpeed = () => CFG.machineSpeed * (1 + lv('wheels') * 0.34)
  const machWork  = () => CFG.machineWork / (1 + lv('wheels') * 0.34)
  // Same footprint as the continuous hand mow at base swath (mowFragShader:
  // step(dist, uBrushSize * 0.6) with uBrushSize = 0.007). Wider Swath is
  // hand-only — machines stay on the initial cut size.
  const machDeck  = (f) => 0.007 * 0.6 * Math.max(1, (f || getField(S.run.view)).h)
  const siloCap   = () => CFG.siloCap * (1 + lv('silo') * 0.6)
  const battCap   = () => BATTERY.cap * (1 + lv('battery') * 0.30)
  // Solar covers driving and idling. It never touches `drainWork` — see the
  // note in config.js; an upgrade that offset the cutting term would hand back
  // §33.6 in the endgame, which is the one place it must not come back.
  const battBase  = () => BATTERY.drainBase * Math.max(0, 1 - lv('solar') * 0.11)
  const upCost    = u  => Math.floor(u.base * Math.pow(u.growth, lv(u.id)))
  const machineCost = () => Math.floor(MACHINE_BASE * Math.pow(MACHINE_GROWTH, S.run.machines.length))
  // ── how much land pays (§33.4, §38)
  // A machine is work- and travel-limited, not land-limited: on a field twice
  // the size one mower earns exactly the same. So ground buys SLOTS — a plot
  // supports one machine per `slotCells` of area, and machines fill the ceiling
  // that land raises.
  //
  // Since §38 every plot is the same size, so every plot has the same four
  // slots. Land still buys income, just LINEARLY: nine equal plots are nine
  // fields regrowing at once, so owning N is N times the ceiling. The formula
  // is unchanged and still reads the real grid, so it stays correct if plots
  // are ever given different sizes again.
  const machinesOn = idx => S.run.machines.reduce((n, m) => n + (m.f === idx ? 1 : 0), 0)
  const machineSlots = idx => { const f = getField(idx); return Math.max(1, Math.round(f.w * f.h / CFG.slotCells)) }
  const ownsField = i => i >= 0 && i < S.run.ownedCount && i < PLOTS.length
  const plotOf = i => PLOTS[Math.min(i, PLOTS.length - 1)]

  // ── plot clocks and weather, DERIVED from wall time — no stored state, so
  //    they work offline for free and survive save/load trivially (§19.4)
  // Dev overrides (?dev panel) freeze phase/weather per plot; not saved.
  const forceClock = {} // idx -> { phase?: number, weather?: string }

  function seedDevClockDefaults() {
    if (!devMode) return
    for (let i = 0; i < PLOTS.length; i++) {
      const p = PLOTS[i]
      forceClock[i] = {
        phase: p.daylight * 0.45,
        weather: p.airless ? 'none' : 'clear',
      }
    }
  }
  seedDevClockDefaults()

  function plotPhase(idx, t = now) {
    const forced = forceClock[idx]
    if (forced && typeof forced.phase === 'number') return forced.phase
    const p = plotOf(idx)
    return ((t / 1000) % p.cycleSec) / p.cycleSec
  }
  function plotWeather(idx, t = now) {
    const forced = forceClock[idx]
    if (forced && forced.weather != null) return forced.weather
    const p = plotOf(idx)
    // 'none' rather than 'clear' where there is no sky (§51) — a sealed station
    // has no weather to be clear OF, and calling it clear handed every
    // `clear`-priming species a permanently open window up there.
    if (p.airless) return 'none'
    if (p.wet <= 0) return 'clear'
    const spell = Math.floor(t / 1000 / CFG.weatherSec)
    const r = vhash(idx * 7919 + 13, spell)
    if (r > p.wet) return 'clear'
    return vhash(idx * 104729 + 7, spell) < p.storm / Math.max(0.001, p.wet) ? 'storm' : 'rain'
  }
  // Everything a prime condition needs to know about a plot right now.
  function conditions(idx, t = now) {
    const p = plotOf(idx)
    const ph = plotPhase(idx, t)
    const isDay = ph < p.daylight
    const tw = CFG.twilight
    return {
      phase: ph, isDay,
      isDusk: ph >= p.daylight - tw && ph < p.daylight + tw,
      isDawn: ph >= 1 - tw || ph < tw,
      weather: plotWeather(idx, t),
      // Flags now, so these are simply on or off (§29). The severity ramp of
      // §21.1 existed because counters could leave a half-cold plot; nothing
      // moves a climate any more, so there is no half to fade through.
      // Tiangong's temperature MOVES with its own light (§46) — the sunlit face
      // bakes and the shadowed one freezes, ninety minutes apart. This is the
      // only place a plot's warmth is not a constant, and it is confined to
      // `conditions()` on purpose: the prime atoms read it, `fit` and
      // `plotMods` never do, so the two lab crops are not stranded at home and
      // §33.5's per-cell memo stays valid.
      coldness:  p.tempCycles ? (isDay ? 0 : 1) : (axisPos(idx, 'temp') < 0 ? 1 : 0),
      warmth:    p.tempCycles ? (isDay ? 1 : 0) : (axisPos(idx, 'temp') > 0 ? 1 : 0),
      rads:      axisPos(idx, 'rad')   > 0 ? 1 : 0,
      daylight: p.daylight,
    }
  }

  // ── climate (§21, §24)
  // A plot's climate is FIXED. Nothing installs on it and nothing growing in it
  // will change it — you bring grass that suits the ground or you don't. (§24)
  const axisPos = (idx, k) => plotOf(idx).climate?.[k] ?? 0

  // ── mastery (§23) — what a species' own tree is doing for it
  const mast = (ti) => (S.run.mastery[SPECIES[ti].key] ||= { trunk: {}, branch: null, nodes: {}, crown: false })
  const trunkLv = (ti, id) => mast(ti).trunk[id] || 0
  const hasNode = (ti, id) => !!mast(ti).nodes[id]
  const harvestsOf = (ti) => S.meta.speciesHarvests[ti] || 0
  const crownOf = (ti) => (mast(ti).crown ? MASTERY[SPECIES[ti].key]?.crown : null)

  // Everything the tree contributes, gathered once.
  function masteryMods(ti) {
    const m = { growth: 1, value: 1, seedYield: 1, hardiness: 1, misfit: 1,
                offPrime: 1, sowCells: 1, ceiling: 1, shapeFloor: 0 }
    m.growth    *= 1 + trunkLv(ti, 'vigour') * 0.06
    m.value     *= 1 + trunkLv(ti, 'body') * 0.07
    m.seedYield *= 1 + trunkLv(ti, 'setting') * 0.12
    if (hasNode(ti, 'brisk'))    m.growth *= 1.15
    if (hasNode(ti, 'lenient'))  m.shapeFloor = 1
    if (hasNode(ti, 'heavy'))    m.value *= 1.25
    if (hasNode(ti, 'keeping'))  m.ceiling *= 1.20
    if (hasNode(ti, 'weather'))  m.hardiness *= 0.6
    if (hasNode(ti, 'prolific')) m.seedYield *= 1.6
    if (hasNode(ti, 'anytime'))  m.offPrime *= 4
    if (hasNode(ti, 'broadcast'))m.sowCells = 3
    if (hasNode(ti, 'rooted'))   m.hardiness *= 0.7
    if (hasNode(ti, 'thrifty'))  m.misfit *= 0.6
    if (hasNode(ti, 'settled'))  m.hardiness *= 0.5
    const crown = crownOf(ti)
    if (crown === 'steadfast') m.shapeFloor = 1
    if (crown === 'endless')   m.ceiling *= 1.6
    return m
  }

  // Composed modifiers for one species on one plot.
  //
  // Everything is measured RELATIVE to what the species wants, so there is no
  // separate notion of tolerance or dependency — a cold-adapted grass standing
  // in the cold sees offset zero and takes no penalty, and heating that ground
  // moves it AWAY from what it wants, which reduces it. That is §18.6's
  // dependent species falling out of the model instead of being hand-marked.
  //
  // Preferring an extreme and standing in it also pays a thriving premium, so
  // adaptation is upside rather than merely the absence of a penalty. A species
  // that prefers temperate earns it nowhere — which is what makes Ryegrass the
  // control the rest of the roster is judged against.
  function plotMods(idx, ti) {
    const sp = SPECIES[ti]
    const m = { growth: 1, value: 1, ready: 1, cap: 1, seed: 1 }
    const mm = masteryMods(ti)
    // Boolean axes (§29): a plot is cold or it is not, and a species wants cold
    // or it does not. The offset is CLAMPED to ±1 rather than halved — wanting
    // a condition the ground lacks is a full penalty, the same as it was under
    // continuous values. Halving it let vacuum grasses leak onto Earth plots,
    // because neutral ground stopped counting as genuinely wrong.
    //
    // Hardiness is now the only thing expressing DEGREE, and the only way to
    // soften a plot at all, so mastery may never drop it below half. Without
    // the floor a fully mastered Legendary grows well everywhere and the nine
    // plots collapse into one. (§23.5)
    const hard = (sp.hardiness ?? 1) * Math.max(0.5, mm.hardiness)
    let misfit = 0, axes = 0, thrive = 0, thriveN = 0
    // FERTILITY IS NOT A PREFERENCE (§34.1). Everyone wants rich ground and
    // nothing thrives in barren soil that would sulk in good soil, so it never
    // enters the two-sided loop below: rich pays everyone, barren is slow for
    // everyone, and `fert: -1` on a species buys most of that penalty off. It
    // costs no thriving premium and no misfit either way — a barren-tolerant
    // grass moved somewhere better is simply better off, as it should be.
    const ground = axisPos(idx, 'fert')
    if (ground > 0) m.value *= 1 + RICH_VALUE
    else if (ground < 0) {
      const tolerant = (sp.climate?.fert ?? 0) < 0
      m.ready *= 1 - (tolerant ? BARREN_TOLERATED : BARREN_SLOW)
    }
    // WIND, the same shape of thing (§35.2). It only ever touched seed, and now
    // it only ever costs it — no grass enjoys being blown about, some merely
    // cope. Sheltered no longer exists: a plot that is not windy is normal.
    if (axisPos(idx, 'wind') > 0) {
      const tolerant = (sp.climate?.wind ?? 0) > 0
      m.seed *= 1 - (tolerant ? WINDY_TOLERATED : WINDY_SEED)
    }
    // LOW GRAVITY, same shape again (§43). Microgravity is not a gift — roots
    // lose their sense of down and water will not drain — so it costs everyone,
    // and only the species built for it get most of that back.
    if (axisPos(idx, 'grav') < 0) {
      const tolerant = (sp.climate?.grav ?? 0) < 0
      m.value  *= 1 + LOWG_VALUE                                    // taller, for everyone
      m.growth *= 1 - (tolerant ? LOWG_TOLERATED : LOWG_GROWTH)     // but slower to get there
    }
    for (const k of AXIS_KEYS) {
      if (k === 'fert' || k === 'wind' || k === 'grav') continue
      const want = sp.climate?.[k] ?? 0
      const have = axisPos(idx, k)
      if (Math.abs(want) < 0.02 && Math.abs(have) < 0.02) continue
      axes++
      const off = Math.max(-1, Math.min(1, (have - want) * MISMATCH)) * hard
      if (Math.abs(off) > 1e-6) {
        const mod = AXIS_MODS[k](off)
        for (const s in mod) m[s] *= mod[s]
      }
      misfit += off * off
      const d = Math.abs(have - want)
      if (Math.abs(want) > 0.15) {
        thriveN++
        if (d < THRIVE_WIDTH) thrive += Math.abs(want) * (1 - d / THRIVE_WIDTH)
      }
    }
    // MEAN, not product. Thriving used to multiply once PER MATCHED AXIS, so it
    // paid 1.55^n — ×1.55 for a one-flag species at home and ×8.95 for a
    // five-flag one. Flag count rises with how late a species is, so this was
    // the rarity income ladder rebuilt inside the fit system, invisibly, right
    // after §32.2 removed it from `value`. Being home is a flat premium now;
    // naming more conditions is already rewarded by the mismatches you dodge,
    // and already punished everywhere else by hardiness. (§32.5)
    if (thriveN) m.value *= 1 + THRIVE * (thrive / thriveN)
    // Native: ground that already suits it suits it half again as well
    if (crownOf(ti) === 'native' && fit(idx, ti) > 0.7) m.value *= 1.5
    // MEAN, not sum. Summing meant a five-axis plot like Mars stacked five
    // stacked five penalties, so any partial terraforming left a chimera
    // climate nothing could farm and one purchase tanked the plot until you
    // had bought them all. Misfit is how wrong the ground is on average.
    misfit = (misfit / Math.max(1, axes)) * mm.misfit
    // Total misfit stretches maturity. This is what replaced the soil gate:
    // the wrong grass in the wrong place creeps rather than being forbidden.
    m.growth /= 1 + MISFIT_GROWTH * misfit
    m.value  /= 1 + MISFIT_VALUE  * misfit
    // Drags on efficiency, never destruction (pillar 3). Nothing reaches zero.
    for (const s in m) m[s] = Math.max(0.02, m[s])
    return m
  }

  // 0..1 — how well a species suits a plot as it currently stands. Replaces the
  // old boolean "grows here": the picker shows a gradient, not a lock.
  function fit(idx, ti) {
    const sp = SPECIES[ti]
    const mm = masteryMods(ti)
    // Boolean axes (§29): a plot is cold or it is not, and a species wants cold
    // or it does not. The offset is CLAMPED to ±1 rather than halved — wanting
    // a condition the ground lacks is a full penalty, the same as it was under
    // continuous values. Halving it let vacuum grasses leak onto Earth plots,
    // because neutral ground stopped counting as genuinely wrong.
    //
    // Hardiness is now the only thing expressing DEGREE, and the only way to
    // soften a plot at all, so mastery may never drop it below half. Without
    // the floor a fully mastered Legendary grows well everywhere and the nine
    // plots collapse into one. (§23.5)
    const hard = (sp.hardiness ?? 1) * Math.max(0.5, mm.hardiness)
    let misfit = 0, axes = 0
    for (const k of AXIS_KEYS) {
      // Fertility is a quality, not a preference (§34.1), so it cannot make a
      // species fit a plot better or worse. Leaving it in here would have this
      // read 0.82 for Ashgrass in Chernobyl while `plotMods` applied no penalty
      // at all — the number on screen disagreeing with the simulation under it.
      if (k === 'fert' || k === 'wind' || k === 'grav') continue
      const want = sp.climate?.[k] ?? 0, have = axisPos(idx, k)
      if (Math.abs(want) < 0.02 && Math.abs(have) < 0.02) continue
      axes++
      const off = Math.max(-1, Math.min(1, (have - want) * MISMATCH)) * hard
      misfit += off * off
    }
    return 1 / (1 + 2.6 * (misfit / Math.max(1, axes)))
  }

  function computeFieldDims() {
    fieldW = FIELD_W
    fieldH = FIELD_H
  }
  // Screen px per cell for orphaned 2D maps / stats — never drives the grid.
  function syncCellPx() {
    CFG.cellPx = W / FIELD_W
  }
  // Every plot is the same size now (§38) — this stays because `cells` is still
  // the dial, and because a plot drawn at a different scale to its neighbours
  // was the thing that made area-as-progression cost more than it bought.
  const plotCells = idx => {
    const s = plotOf(idx).cells
    return { w: Math.max(4, Math.round(fieldW * Math.sqrt(s))), h: Math.max(4, Math.round(fieldH * Math.sqrt(s))) }
  }

  function makeField(idx) {
    const { w, h } = plotCells(idx)
    const n = w * h
    // `dock` marks ground given over to machine docking. It grows nothing —
    // choosing automation costs you field, which is what makes it a trade
    // rather than a pure addition (§5's design guard, §47).
    const f = { idx, w, h, tier: new Uint8Array(n), cutAt: new Float64Array(n), dock: new Uint8Array(n) }
    const t0 = Date.now()
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const nz = vnoise(x*0.055, (idx*h + y)*0.055)*0.6 + vnoise(x*0.14, (idx*h + y)*0.14)*0.4
      // Age spans 0.62..1.00 of growT, so maturity spans ~0.51..1.00.
      //
      // Was `(0.10 + nz*0.90) * growT * 2`, which had two faults that only
      // showed once a plot had visible terrain to contrast against. It bottomed
      // out at maturity 0.105, where a blade is 1-3 px tall at mid field — and
      // 185,000 blades that short are not grass, they are a flat green mat. And
      // 56% of the noise range saturated at maturity 1.0, so the patchiness it
      // exists to create was only using the bottom half of its own input.
      //
      // This floors the shortest grass at ~51% (5-15 px, legible as blades) and
      // spends the whole noise range on visible variation. Mean maturity moves
      // 0.78 -> 0.75, so the opening is very slightly leaner, not richer.
      f.cutAt[y*w + x] = t0 - (0.62 + nz*0.38) * SPECIES[0].growT * 1000
    }
    return f
  }
  const getField = i => (fields[i] ||= makeField(i))

  /** Re-apply machine pad docks (dock is derived, not saved). */
  function restampMachineDocksOn(f) {
    for (const m of S.run.machines) {
      if (!m.dock || m.f !== f.idx) continue
      const r = BATTERY.dockR
      for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
        const cx = m.dock.x + ox, cy = m.dock.y + oy
        if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h) continue
        const j = cy * f.w + cx
        f.dock[j] = 1; f.tier[j] = 0
      }
    }
  }

  function restampBackyardDocks() {
    const f = fields[BACKYARD_VIEW] || (ownsField(BACKYARD_VIEW) ? getField(BACKYARD_VIEW) : null)
    if (!f) return 0
    restampMachineDocksOn(f)
    return 0
  }

  // ── growth
  // One value, one timer. There is no ready/ripe split any more: grass grows to
  // grown and holds there. (§21.14)
  // MEMOISED. This is called once PER CELL by the machine targeting scan, and
  // `plotMods` inside it loops eight axes and rebuilds the mastery table every
  // time. With plots now up to ~85,000 cells (§33.1) that was ~85,000 full
  // climate solves per machine per retarget — enough to stall the sim outright.
  // Nothing in here changes except when an upgrade or a mastery node is bought,
  // so an epoch counter is all the invalidation it needs.
  let svCache = new Map()
  const bumpMods = () => { svCache = new Map() }
  function speciesValues(ti, idx) {
    const k = ti * 1000 + idx
    const hit = svCache.get(k)
    if (hit !== undefined) return hit
    const sp = SPECIES[ti]
    const m = plotMods(idx, ti)
    const out = {
      value:  sp.value * valueMul() * m.value * m.ready * m.cap * masteryMods(ti).value,
      growth: growthMul() * m.growth * masteryMods(ti).growth,
      seed:   m.seed,
    }
    svCache.set(k, out)
    return out
  }
  // Deeper Roots softens the curve, so young grass is worth more. It can never
  // push a species below 1.0, where cutting early would become free.
  const shapeOf = (sp, ti) => {
    const t = ti == null ? SPECIES.indexOf(sp) : ti
    if (t >= 0 && masteryMods(t).shapeFloor === 1) return 1
    return Math.max(1, 1 + (sp.shape - 1) * (1 - lv('roots') * 0.06))
  }
  // How strongly a species is in prime right now, 0..1 (§21.1).
  function primePower(ti, idx, t = now) {
    const b = SPECIES[ti].prime
    if (!b) return 0
    return Math.max(0, Math.min(1, PRIMES[b].test(conditions(idx, t))))
  }
  // A window is priced by how open it actually is ON THIS PLOT (§21.13), so a
  // species can never outgrow its price by living somewhere that supplies its
  // own condition. Cheap: `open` is analytic rather than sampled.
  function primeWorth(ti, idx) {
    const k = SPECIES[ti].prime
    if (!k) return 1
    // Flat now (§36.1) — a prime pays the same per cut on every plot. What
    // differs is how OFTEN the window comes round, and that is the whole of the
    // location effect. `open` is still used, but only to price the species at
    // build time (see homeAverage in species.js), never at harvest.
    return PRIME_PAY
  }
  const primeMult = (ti, idx, t = now) =>
    1 + (primeWorth(ti, idx) - 1) * primePower(ti, idx, t) * (crownOf(ti) === 'windfall' ? 1.5 : 1)
  const isPriming = (ti, idx, t = now) => primePower(ti, idx, t) > 0

  // The best a species could ever prime on THIS plot as it currently stands.
  // For clock and weather conditions that is always full strength; for the two
  // severity-derived ones it is capped by how much of the effect is left, so
  // the UI can never promise a ×3.2 that heating has already spent. (§21.1)
  function primeCeiling(ti, idx) {
    const b = SPECIES[ti].prime
    if (!b) return 1
    // Ground atoms are fixed for this plot, so they carry through unchanged; only
    // the clock and weather get swung to their best case. (§34.3)
    const g = conditions(idx)
    // Only weathers this plot can actually produce (§51). An airless plot makes
    // none of them, so a weather-primed species must read a ceiling of 1 there
    // rather than being promised a window that can never open.
    const p = plotOf(idx)
    const skies = p.airless ? ['none']
      : p.wet <= 0 ? ['clear']
      : ['clear', 'rain', ...(p.storm > 0 ? ['storm'] : [])]
    const best = [
      ...skies.flatMap((w) => [{ isDay: true, weather: w }, { isDay: false, weather: w }]),
      ...skies.flatMap((w) => [{ isDay: true, weather: w, isDusk: true },
                               { isDay: true, weather: w, isDawn: true }]),
    ].reduce((mx, c) => Math.max(mx, PRIMES[b].test({ ...g, ...c })), 0)
    return 1 + (primeWorth(ti, idx) - 1) * Math.max(0, Math.min(1, best))
  }

  // ── how long a patch has effectively been growing (§35.1)
  // A day-grower banks full seconds while the sun is up and only OFF_PHASE of a
  // second after dark; a night-grower the reverse. Integrated analytically over
  // the plot's cycle rather than sampled, so it is exact and costs nothing.
  //
  // The plot's `daylight` fraction is therefore the whole of what light means
  // now: 72% in the Sinai, 25% on Svalbard. A day-grower reaches full size in
  // roughly 1/0.86 of its stated time in the Sinai and 1/0.86 on Svalbard.
  function phaseElapsed(idx, fromMs, toMs, growsBy) {
    const secs = (toMs - fromMs) / 1000
    if (!growsBy || secs <= 0) return Math.max(0, secs)
    const p = plotOf(idx), T = p.cycleSec, d = p.daylight
    const rDay = (growsBy === 'day' ? 1 : OFF_PHASE) * PHASE_NORM
    const rNight = (growsBy === 'day' ? OFF_PHASE : 1) * PHASE_NORM
    const dayLen = d * T, perCycle = dayLen * rDay + (T - dayLen) * rNight
    // Both times are shifted onto a nearby cycle boundary first — epoch seconds
    // are ~1e9 and differencing two integrals that large loses precision.
    const from = fromMs / 1000, base = Math.floor(from / T) * T
    const F = (x) => {
      const n = Math.floor(x / T), rem = x - n * T
      return n * perCycle + (rem <= dayLen ? rem * rDay : dayLen * rDay + (rem - dayLen) * rNight)
    }
    return F(toMs / 1000 - base) - F(from - base)
  }
  const grownSecs = (f, i, t) =>
    phaseElapsed(f.idx, f.cutAt[i], t, SPECIES[f.tier[i]].growsBy)

  // How much REAL time is left, which is not the growing time left once a
  // species only counts half the clock. Monotonic, so a short bisection inverts
  // it exactly; it runs for one hovered cell, so the cost is nothing. (§37)
  function timeToGrown(f, i, needed) {
    if (needed <= 0) return 0
    const gb = SPECIES[f.tier[i]].growsBy
    if (!gb) return needed
    let lo = 0, hi = needed / (OFF_PHASE * PHASE_NORM) + plotOf(f.idx).cycleSec
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2
      if (phaseElapsed(f.idx, now, now + mid * 1000, gb) < needed) lo = mid; else hi = mid
    }
    return (lo + hi) / 2
  }

  // A patch only comes into its prime once it is FULLY GROWN. Half-grown grass
  // in an open window used to collect the whole multiplier, which made the
  // window worth catching early and undercut the point of waiting. Now the
  // window and maturity have to land together.
  function maturity(f, i, t) {
    const ti = f.tier[i]
    const v = speciesValues(ti, f.idx)
    const dt = grownSecs(f, i, t)
    if (dt <= 0) return 0
    const gt = SPECIES[ti].growT / Math.max(0.05, v.growth)
    if (dt < gt) return v.value * Math.pow(dt / gt, shapeOf(SPECIES[ti], ti))
    const ceil = masteryMods(ti).ceiling
    const over = ceil > 1 ? Math.min(ceil, 1 + (ceil - 1) * Math.min(1, (dt / gt - 1) / 3)) : 1
    return v.value * over * primeMult(ti, f.idx, t)
  }
  // Is this patch grown AND in its window — the only state that pays the prime
  // multiplier and sheds seed freely.
  function isPrimed(f, i, t) {
    const v = speciesValues(f.tier[i], f.idx)
    const gt = SPECIES[f.tier[i]].growT / Math.max(0.05, v.growth)
    return grownSecs(f, i, t) >= gt ? primePower(f.tier[i], f.idx, t) : 0
  }
  // How much of its worth this patch is currently carrying, 0..1.
  function maturityFrac(f, i, t) {
    const v = speciesValues(f.tier[i], f.idx)
    const gt = SPECIES[f.tier[i]].growT / Math.max(0.05, v.growth)
    const dt = grownSecs(f, i, t)
    if (dt <= 0 || v.value <= 0) return 0
    return Math.pow(Math.min(1, dt / gt), shapeOf(SPECIES[f.tier[i]], f.tier[i]))
  }

  // ── harvest / sow
  // Cutting takes the CROP, not the plant: the same species regrows for free.
  // Seed is only ever spent to change what a patch grows. (§17.2)
  function harvest(f, i, t, byHand, sx, sy) {
    if (f.dock[i]) return 0
    const val = maturity(f, i, t)
    if (val < 0.02) return 0
    const ti = f.tier[i]
    const frac = maturityFrac(f, i, t)
    const power = isPrimed(f, i, t)
    const priming = power > 0
    const v = speciesValues(ti, f.idx)

    // A species sheds most of its seed in its prime (§19.1), in proportion to
    // how strongly it is priming (§21.1) — but never nothing outside it.
    const mm = masteryMods(ti)
    const off = Math.min(1, OFF_PRIME_SEED * mm.offPrime)
    const seedGate = SPECIES[ti].prime ? off + (1 - off) * power : 1
    if (Math.random() < Math.pow(frac, CFG.seedExp) * SPECIES[ti].seedYield * mm.seedYield * v.seed * seedGate) {
      S.run.seeds[ti]++; S.meta.totalSeed++
      // Openhanded: this plant sets seed for whatever else shares the plot
      if (crownOf(ti) === 'universal' && Math.random() < 0.5) {
        const others = [...new Set(Array.from(f.tier).filter(x => x > 0 && x !== ti))]
        if (others.length) { const o = others[(Math.random() * others.length) | 0]
          S.run.seeds[o]++; S.meta.totalSeed++ }
      }
    }
    // Volunteer: a grown patch quietly seeds the bare ground beside it
    if (crownOf(ti) === 'spread' && Math.random() < 0.04) {
      const w = f.w, n = f.w * f.h
      const nb = [i - 1, i + 1, i - w, i + w].filter(j => j >= 0 && j < n && f.tier[j] === 0)
      if (nb.length) { const j = nb[(Math.random() * nb.length) | 0]; f.tier[j] = ti; f.cutAt[j] = t }
    }

    const coins = val * (byHand ? handMul() : 1)
    if (byHand) {
      S.run.coins += coins; S.meta.totalCoins += coins
      if (CFG.motesOn && Math.random() < 0.18) {
        const lowG = S.run.view === 7
        motes.push({
          sx, sy,
          born: performance.now(),
          // Tiangong: longer linger (matches micro-g clip lifetime).
          dur: lowG ? 3.0 : 0.95,
          popX: (Math.random() - 0.5) * (lowG ? 52 : 32),
          // Vacuum: kick any direction, not a hard ground bounce upward.
          popY: lowG
            ? (Math.random() - 0.5) * 40
            : -16 - Math.random() * 18,
          wob: (Math.random() - 0.5) * (lowG ? 44 : 28),
          lowG,
        })
      }
    }
    if (ti > 0) {
      const c = conditions(f.idx, t)
      if (frac >= 0.90) S.meta.ripeHarvests++      // 90%+ of full value
      if (frac >= 0.995) S.meta.perfectHarvests++
      if (!c.isDay) S.meta.nightHarvests++
      if (c.weather === 'storm') S.meta.stormHarvests++
      if (c.isDawn) S.meta.dawnHarvests++
      if (priming) S.meta.primeHarvests++
      S.meta.biomeHarvests[f.idx] = (S.meta.biomeHarvests[f.idx] || 0) + 1
      S.meta.speciesHarvests[ti] = (S.meta.speciesHarvests[ti] || 0) + 1
    }
    // Aftercut: it comes back part-grown rather than from bare
    if (hasNode(ti, 'aftercut')) {
      const gt = SPECIES[ti].growT / Math.max(0.05, v.growth)
      f.cutAt[i] = t - gt * 0.30 * 1000
    } else f.cutAt[i] = t              // same species, straight back into growth
    S.meta.totalCut++
    return coins
  }

  // Common seed is buyable so you can never stall; Rare and above must be
  // farmed, which is what makes seed a progression gate. (§17.4)
  function ensureSeed(ti) {
    if (S.run.seeds[ti] >= 1) return true
    const sp = SPECIES[ti]
    if (!seedBuyable(sp)) return false
    const c = sp.seedCost * 20
    if (S.run.coins < c) return false
    S.run.coins -= c; S.run.seeds[ti] += 20; S.run.spent += c
    return true
  }
  function sow(f, i, ti) {
    if (ti <= 0 || !S.meta.unlocked[ti]) return false
    if (f.dock[i]) return false                                   // docking ground grows nothing
    if (f.tier[i] === ti) return false                            // already this
    const cells = masteryMods(ti).sowCells
    if (!(f._sowCredit > 0)) {
      if (S.run.seeds[ti] < 1 && !ensureSeed(ti)) return false
      S.run.seeds[ti]--
      f._sowCredit = cells - 1
    } else f._sowCredit--
    f.tier[i] = ti
    f.cutAt[i] = now
    return true
  }

  // ── coords
  const cellAtScreen = (sx, sy) => {
    const wy = sy + camY
    const idx = Math.floor(wy / H)
    if (!ownsField(idx)) return null
    const f = getField(idx)
    // smaller plots are centred in the viewport
    const ox = (W - f.w * CFG.cellPx) / 2, oy = (H - f.h * CFG.cellPx) / 2
    const lx = Math.floor((sx - ox) / CFG.cellPx)
    const ly = Math.floor((wy - idx * H - oy) / CFG.cellPx)
    if (lx < 0 || ly < 0 || lx >= f.w || ly >= f.h) return null
    return { f, i: ly * f.w + lx }
  }

  // Coverage weight of a cell center under a circular brush of radius r (cells).
  function coverageWeight(distCells, r) {
    if (r <= 0 || distCells >= r) return 0
    const t = 1 - distCells / r
    return t * t
  }

  // Hand brush radius in cell-space — must match trail/mow:
  // step(dist, uBrushSize * 0.6) with uBrushSize = 0.007 * (brushR/CFG.brushRadius).
  function handBrushRadiusCells(f) {
    return 0.007 * 0.6 * f.h * (brushR() / CFG.brushRadius)
  }

  // Walk a continuous stroke in cell-space; visit every cell under the
  // circular brush with its best coverage weight along the stroke (cut pay
  // needs the max; sow ignores the weight).
  function forEachBrushCell(ax, ay, bx, by, f, visit) {
    const r = handBrushRadiusCells(f)
    const rC = Math.ceil(r) + 1
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5))
    const best = new Map()
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps
      const px = ax + (bx - ax) * t
      const py = ay + (by - ay) * t
      // Always hit the cell containing the brush point — same guarantee as
      // before, so a small radius between cell centers still lands.
      const lx = Math.floor(px), ly = Math.floor(py)
      if (lx >= 0 && ly >= 0 && lx < f.w && ly < f.h) {
        const ci = ly * f.w + lx
        best.set(ci, Math.max(best.get(ci) || 0, 1))
      }
      const x0 = Math.floor(px - rC), x1 = Math.ceil(px + rC)
      const y0 = Math.floor(py - rC), y1 = Math.ceil(py + rC)
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h) continue
          const i = cy * f.w + cx
          const dist = Math.hypot((cx + 0.5) - px, (cy + 0.5) - py)
          const w = coverageWeight(dist, r)
          if (w <= 0) continue
          best.set(i, Math.max(best.get(i) || 0, w))
        }
      }
    }
    for (const [i, w] of best) visit(i, w)
  }

  // Area-weighted hand cut: pay ∝ maturity × coverage under the brush footprint.
  // cutAt must reset for every cell under the stroke — otherwise the continuous
  // mow scar fades and blades snap back to full maturity with no gradual grow.
  function harvestWeighted(f, i, t, w, sx, sy) {
    if (w <= 0.001 || f.dock[i]) return 0
    const val = maturity(f, i, t) * w
    // Always reset growth when this cell is in the stroke, even if payout is
    // tiny (bare / aftercut stubs) — visual height is driven by maturityFrac.
    const ti = f.tier[i]
    const frac = maturityFrac(f, i, t)
    const power = isPrimed(f, i, t)
    const priming = power > 0
    const v = speciesValues(ti, f.idx)

    if (hasNode(ti, 'aftercut')) {
      const gt = SPECIES[ti].growT / Math.max(0.05, v.growth)
      f.cutAt[i] = t - gt * 0.30 * 1000
    } else {
      f.cutAt[i] = t
    }

    if (val < 0.01) {
      S.meta.totalCut++
      return 0
    }

    const mm = masteryMods(ti)
    const off = Math.min(1, OFF_PRIME_SEED * mm.offPrime)
    const seedGate = SPECIES[ti].prime ? off + (1 - off) * power : 1
    const seedChance = Math.pow(frac, CFG.seedExp) * SPECIES[ti].seedYield * mm.seedYield * v.seed * seedGate * w
    if (Math.random() < seedChance) {
      S.run.seeds[ti]++; S.meta.totalSeed++
      if (crownOf(ti) === 'universal' && Math.random() < 0.5) {
        const others = [...new Set(Array.from(f.tier).filter(x => x > 0 && x !== ti))]
        if (others.length) {
          const o = others[(Math.random() * others.length) | 0]
          S.run.seeds[o]++; S.meta.totalSeed++
        }
      }
    }
    if (crownOf(ti) === 'spread' && Math.random() < 0.04 * w) {
      const ww = f.w, n = f.w * f.h
      const nb = [i - 1, i + 1, i - ww, i + ww].filter(j => j >= 0 && j < n && f.tier[j] === 0)
      if (nb.length) {
        const j = nb[(Math.random() * nb.length) | 0]
        f.tier[j] = ti; f.cutAt[j] = t
      }
    }
    if (ti > 0) {
      const c = conditions(f.idx, t)
      if (frac >= 0.90) S.meta.ripeHarvests++
      if (frac >= 0.995) S.meta.perfectHarvests++
      if (!c.isDay) S.meta.nightHarvests++
      if (c.weather === 'storm') S.meta.stormHarvests++
      if (c.isDawn) S.meta.dawnHarvests++
      if (priming) S.meta.primeHarvests++
      S.meta.biomeHarvests[f.idx] = (S.meta.biomeHarvests[f.idx] || 0) + 1
      S.meta.speciesHarvests[ti] = (S.meta.speciesHarvests[ti] || 0) + 1
    }
    S.meta.totalCut++

    const coins = val * handMul()
    if (CFG.motesOn && Math.random() < 0.18 * w) {
      const lowG = S.run.view === 7
      motes.push({
        sx, sy,
        born: performance.now(),
        dur: lowG ? 3.0 : 0.95,
        popX: (Math.random() - 0.5) * (lowG ? 52 : 32),
        popY: lowG
          ? (Math.random() - 0.5) * 40
          : -16 - Math.random() * 18,
        wob: (Math.random() - 0.5) * (lowG ? 44 : 28),
        lowG,
      })
    }
    return coins
  }

  function areaCutStamp(ax, ay, bx, by, f, sx, sy) {
    // Must match the rendered mow circle exactly. See handBrushRadiusCells.
    // Cell-center coverage can still miss a cell entirely at small radii —
    // forEachBrushCell always marks the point's own cell.
    let pay = 0
    forEachBrushCell(ax, ay, bx, by, f, (i, w) => {
      pay += harvestWeighted(f, i, now, w, sx, sy)
    })
    if (pay > 0) {
      S.run.coins += pay
      S.meta.totalCoins += pay
    }
  }

  // Sow under the same continuous circle as cut — previously used a discrete
  // cell walker that did not match the UV cursor footprint.
  function areaSowStamp(ax, ay, bx, by, f) {
    const ti = S.run.armed
    forEachBrushCell(ax, ay, bx, by, f, (i) => { sow(f, i, ti) })
  }

  // When true, field strokes come from applyBrushUV (3D scene) — never from
  // mouse.down / applyBrush(). Prevents double harvest if both paths fire.
  let uvBrush = false
  let brushing = false
  let hoverUV = null // { u, v } from the 3D cursor, or null
  function setUVBrush(on) { uvBrush = !!on }
  function setBrushing(on) { brushing = !!on }
  function isBrushing() { return brushing || mouse.down }
  function setHoverUV(u, v) {
    if (u == null || v == null || u < 0 || u > 1 || v < 0 || v > 1) hoverUV = null
    else hoverUV = { u, v }
  }

  function applyBrush() {
    if (uvBrush || !mouse.down || turn > 0) return
    const ax = mouse.px, ay = mouse.py, bx = mouse.x, by = mouse.y
    mouse.px = bx; mouse.py = by
    // Resolve screen drag into the viewed field's cell space (cut and sow).
    const hitA = cellAtScreen(ax, ay)
    const hitB = cellAtScreen(bx, by)
    const f = hitB?.f || hitA?.f
    if (!f) return
    const toCell = (sx, sy) => {
      const hit = cellAtScreen(sx, sy)
      if (!hit || hit.f !== f) return null
      return { x: hit.i % f.w + 0.5, y: ((hit.i / f.w) | 0) + 0.5 }
    }
    const a = toCell(ax, ay), b = toCell(bx, by)
    if (!a || !b) return
    if (mode === 'cut') areaCutStamp(a.x, a.y, b.x, b.y, f, bx, by)
    else areaSowStamp(a.x, a.y, b.x, b.y, f)
  }

  // 0..1 field-UV coordinates for the currently viewed plot (S.run.view).
  function applyBrushUV(u0, v0, u1, v1) {
    if (!ownsField(S.run.view) || turn > 0) return
    const f = getField(S.run.view)
    const ax = u0 * f.w, ay = v0 * f.h, bx = u1 * f.w, by = v1 * f.h
    if (mode === 'cut') areaCutStamp(ax, ay, bx, by, f, mouse.x, mouse.y)
    else areaSowStamp(ax, ay, bx, by, f)
  }

  // ── machines: cut only. The ground replants itself. (§17.3)
  // Wild (tier 0) is fair game — starter fields are wild, and machines should
  // keep working there the same as on sown crops.
  const machineWants = (f, i, t) =>
    !f.dock[i] && maturityFrac(f, i, t) >= CFG.threshold

  // A dock is placed once, when the machine is bought, and the ground under it
  // stops growing. Spread them out so a plot does not end up with one dead
  // patch, and keep them off the edge so a machine is never cornered.
  function placeDock(f, n) {
    const r = BATTERY.dockR
    const cols = Math.ceil(Math.sqrt(n + 1))
    const gx = Math.round(f.w * ((n % cols) + 1) / (cols + 1))
    const gy = Math.round(f.h * (Math.floor(n / cols) + 1) / (cols + 1))
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      const cx = gx + ox, cy = gy + oy
      if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h) continue
      const i = cy * f.w + cx
      f.dock[i] = 1; f.tier[i] = 0
    }
    return { x: gx, y: gy }
  }
  // Nearest ripe cell, found by EXPANDING RINGS from the machine rather than by
  // scanning the whole field. The old version was O(cells) per retarget and ran
  // several times a second per machine; once §33.1 grew plots to ~85,000 cells
  // that was millions of maturity solves a second and the sim stalled outright.
  //
  // Same answer, because a cell in ring r is at least r away: once the best
  // Euclidean distance found is under r, no later ring can beat it. On a field
  // with grass standing this reads a handful of rings; only a nearly-bare field
  // degrades to the full sweep it used to do every time.
  function retarget(f, m, claimed, t) {
    const mx = Math.round(m.x), my = Math.round(m.y)
    const maxR = Math.max(f.w, f.h)
    let best = -1, bestD = Infinity
    const consider = (cx, cy) => {
      if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h) return
      const i = cy * f.w + cx
      if (claimed.has(i) || !machineWants(f, i, t)) return
      const d = (cx - m.x) ** 2 + (cy - m.y) ** 2
      if (d < bestD) { bestD = d; best = i }
    }
    for (let r = 0; r <= maxR; r++) {
      if (best >= 0 && (r - 1) * (r - 1) > bestD) break
      if (r === 0) { consider(mx, my); continue }
      for (let dx = -r; dx <= r; dx++) { consider(mx + dx, my - r); consider(mx + dx, my + r) }
      for (let dy = -r + 1; dy <= r - 1; dy++) { consider(mx - r, my + dy); consider(mx + r, my + dy) }
    }
    m.target = best
    if (best >= 0) claimed.add(best)
  }
  function updateAutomation(dt) {
    const speed = machSpeed(), work = machWork(), cap = siloCap()
    const byField = new Map()
    for (const m of S.run.machines) {
      if (m.paused || !ownsField(m.f)) continue
      if (!byField.has(m.f)) byField.set(m.f, [])
      byField.get(m.f).push(m)
    }
    for (const [idx, list] of byField) {
      const f = getField(idx)
      let banked = S.run.silos[idx] || 0
      const claimed = new Set()
      for (const m of list) if (m.target >= 0) claimed.add(m.target)
      for (const m of list) {
        m.charge ??= battCap()
        if (!m.dock) m.dock = placeDock(f, list.indexOf(m))
        // ── docked and charging: nothing else happens until it is full
        if (m.charging) {
          m.charge = Math.min(battCap(), m.charge + BATTERY.recharge * dt)
          if (m.charge >= battCap() - 1e-6) m.charging = false
          else continue
        }
        // ── flat, out of charge: head for the dock rather than for grass
        if (m.charge <= 0) {
          if (m.target >= 0) { claimed.delete(m.target); m.target = -1; m.work = 0 }
          const dx = m.dock.x - m.x, dy = m.dock.y - m.y
          const dist = Math.hypot(dx, dy)
          if (dist > 0.05) {
            const step = speed * dt
            if (dist <= step) { m.x = m.dock.x; m.y = m.dock.y } else { m.x += dx/dist*step; m.y += dy/dist*step }
          } else m.charging = true
          continue
        }
        if (m.target >= 0 && !machineWants(f, m.target, now)) { claimed.delete(m.target); m.target = -1; m.work = 0 }
        // No point driving to ripe grass when the silo cannot take another cut —
        // retargeting the same cell made machines look frozen in place.
        if (m.target < 0 && banked < cap) { retarget(f, m, claimed, now); m.work = 0 }
        if (m.target < 0) continue
        const tx = m.target % f.w, ty = (m.target / f.w) | 0
        const dx = tx - m.x, dy = ty - m.y
        const dist = Math.hypot(dx, dy)
        // Driving and idling burn the base rate, which solar can cover entirely.
        m.charge -= battBase() * dt
        if (dist > 0.05) {
          const step = speed * dt
          if (dist <= step) { m.x = tx; m.y = ty } else { m.x += dx/dist*step; m.y += dy/dist*step }
          continue
        }
        m.work += dt
        if (m.work < work) continue
        m.work = 0
        // the deck takes a swathe, not a single cell
        if (banked >= cap) {
          // Silo full: do not busy-loop the same ripe cell (arrive → skip cut →
          // retarget same cell → look stuck). Clear target and wait until
          // collectVisibleSilos frees capacity.
          claimed.delete(m.target)
          m.target = -1
          continue
        }
        {
          const r = machDeck(f), rC = Math.ceil(r)
          const tx = m.target % f.w, ty = (m.target / f.w) | 0
          let took = 0
          for (let oy = -rC; oy <= rC; oy++) for (let ox = -rC; ox <= rC; ox++) {
            if (ox * ox + oy * oy > r * r) continue
            const cx = tx + ox, cy = ty + oy
            if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h) continue
            if (banked >= cap) break
            const got = harvest(f, cy * f.w + cx, now, false, 0, 0)
            banked += got; took += got
          }
          if (took > 0) {
            pendingMowStamps.push({ view: idx, cx: tx + 0.5, cy: ty + 0.5, rCells: r })
          }
          // THE TERM THAT BOUNDS MACHINE INCOME (§47). Charge spent scales with
          // what was actually cut, so heavy grass empties the battery sooner and
          // buys fewer cells per charge. Solar never offsets this.
          m.charge -= took * BATTERY.drainWork
        }
        claimed.delete(m.target)
        m.target = -1
      }
      S.run.silos[idx] = Math.min(banked, cap)
    }
  }
  function collectVisibleSilos() {
    const idx = S.run.view
    const banked = S.run.silos[idx] || 0
    if (banked <= 0 || !ownsField(idx)) return
    const take = Math.min(banked, Math.max(40, banked * 0.06))
    S.run.silos[idx] = banked - take
    S.run.coins += take; S.meta.totalCoins += take
  }

  // ── discovery
  function checkDiscoveries() {
    const found = []
    SPECIES.forEach((sp, i) => {
      if (S.meta.unlocked[i] || !discoverable(sp)) return
      const d = sp.source.discover
      const have = d.stat === 'biomeHarvests' ? (S.meta.biomeHarvests[d.biome] || 0) : (S.meta[d.stat] || 0)
      if (have >= d.need) {
        S.meta.unlocked[i] = true
        S.run.seeds[i] += 300           // starter packet, or farmed-only is a trap
        found.push(i)
      }
    })
    return found
  }
  function discoveryProgress(i) {
    const sp = SPECIES[i]
    if (!discoverable(sp)) return null
    const d = sp.source.discover
    const have = d.stat === 'biomeHarvests' ? (S.meta.biomeHarvests[d.biome] || 0) : (S.meta[d.stat] || 0)
    return { have: Math.min(have, d.need), need: d.need, hint: d.hint }
  }

  // ── actions
  const actions = {
    buyUpgrade(id) {
      const u = UPGRADES.find(x => x.id === id)
      if (!u || lv(id) >= u.max) return false
      const c = upCost(u); if (S.run.coins < c) return false
      S.run.coins -= c; S.run.up[id]++; bumpMods(); return true
    },
    buyField() {
      if (S.run.ownedCount >= PLOTS.length) return false
      const c = landCost(S.run.ownedCount)
      if (S.run.coins < c) return false
      S.run.coins -= c; getField(S.run.ownedCount); S.run.ownedCount++; return true
    },
    buySeed(ti, qty) {
      if (!seedBuyable(SPECIES[ti])) return false
      const c = SPECIES[ti].seedCost * qty
      if (S.run.coins < c) return false
      S.run.coins -= c; S.run.seeds[ti] += qty; return true
    },
    buySpecies(ti) {
      const sp = SPECIES[ti]
      if (!buyable(sp) || S.meta.unlocked[ti]) return false
      const c = sp.source.buy; if (S.run.coins < c) return false
      S.run.coins -= c; S.meta.unlocked[ti] = true; S.run.seeds[ti] += 300; return true
    },
    buyTrunk(ti, id) {
      const sp = SPECIES[ti], node = TRUNK.find(n => n.id === id)
      const m = mast(ti), l = m.trunk[id] || 0
      if (!node || l >= node.max) return false
      const c = trunkCost(sp, l)
      if (S.run.seeds[ti] < c) return false
      S.run.seeds[ti] -= c; m.trunk[id] = l + 1; bumpMods(); return true
    },
    chooseBranch(ti, key) {
      const m = mast(ti)
      if (m.branch || !MASTERY[SPECIES[ti].key]?.branches.includes(key)) return false
      m.branch = key; return true
    },
    buyNode(ti, key, depth) {
      const sp = SPECIES[ti], m = mast(ti)
      const spec = MASTERY[sp.key]
      if (!spec?.branches.includes(key)) return false
      // depth 0 is open to both branches; deeper needs the branch committed,
      // until FREE_ALL_GATE harvests relax it (§23.1)
      const freed = harvestsOf(ti) >= FREE_ALL_GATE
      // depth 0 is free on both branches; buying deeper is what commits you
      if (depth > 0 && !freed && m.branch && m.branch !== key) return false
      if (harvestsOf(ti) < BRANCH_GATE[depth]) return false
      const node = BRANCHES[key].nodes[depth]
      if (!node || m.nodes[node.id]) return false
      if (depth > 0 && !m.nodes[BRANCHES[key].nodes[depth - 1].id]) return false
      const c = branchCost(sp, depth)
      if (S.run.seeds[ti] < c) return false
      S.run.seeds[ti] -= c
      m.nodes[node.id] = true; bumpMods()
      if (depth > 0 && !m.branch) m.branch = key
      return true
    },
    buyCrown(ti) {
      const sp = SPECIES[ti], m = mast(ti)
      if (m.crown || harvestsOf(ti) < CROWN_GATE) return false
      const c = crownCost(sp)
      if (S.run.seeds[ti] < c) return false
      S.run.seeds[ti] -= c; m.crown = true; bumpMods(); return true
    },
    buyMachine() {
      const c = machineCost()
      if (S.run.coins < c || !ownsField(S.run.view)) return false
      if (machinesOn(S.run.view) >= machineSlots(S.run.view)) return false
      S.run.coins -= c
      const k = S.run.machines.length
      const f = getField(S.run.view)
      S.run.machines.push({ f: S.run.view, target: -1, work: 0, paused: false,
        x: (f.w * (0.2 + 0.6*((k*0.37)%1))) | 0, y: (f.h * (0.2 + 0.6*((k*0.61)%1))) | 0 })
      return true
    },
    toggleMachine(i) { const m = S.run.machines[i]; if (m) m.paused = !m.paused },
    gatherMachinesHere() {
      const f = getField(S.run.view)
      let room = machineSlots(S.run.view) - machinesOn(S.run.view)
      for (const m of S.run.machines) {
        if (m.f === S.run.view || room <= 0) continue
        m.f = S.run.view; m.target = -1; m.work = 0; m.x = f.w/2; m.y = f.h/2; room--
      }
    },
    pauseAllHere(p) { for (const m of S.run.machines) if (m.f === S.run.view) m.paused = p },
    armSeed(i) { if (i > 0 && S.meta.unlocked[i]) S.run.armed = i },
    setMode(m) { if (MODES.includes(m)) mode = m },
    cycleMode() { mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length] },
    clearSpent() { S.run.spent = 0 },
    gotoField(i) {
      const target = Math.max(0, Math.min(Math.min(S.run.ownedCount, PLOTS.length - 1), i))
      if (target === S.run.view) return
      turnFrom = S.run.view; S.run.view = target
      camY = target * H; turn = 1; mouse.down = false
    },
    reset() {
      store?.removeItem(SAVE_KEY)
      S = freshState(); fields = {}; bumpMods()
      computeFieldDims(); syncCellPx(); getField(0)
      camY = 0; turn = 0; motes.length = 0; mouse.down = false; mode = 'cut'
      for (const k of Object.keys(forceClock)) delete forceClock[k]
      timeScale = 1
      lastWall = Date.now()
      now = lastWall
      seedDevClockDefaults()
    },
    setCfg(k, v) { CFG[k] = v },
    // ── ?dev cheats — not persisted
    forcePhase(phase) {
      const i = S.run.view
      const f = (forceClock[i] ||= {})
      if (phase == null || Number.isNaN(phase)) delete f.phase
      else f.phase = Math.max(0, Math.min(0.999999, +phase))
      if (f.phase == null && f.weather == null) delete forceClock[i]
    },
    forceWeather(weather) {
      const i = S.run.view
      const f = (forceClock[i] ||= {})
      if (weather == null || weather === 'auto') delete f.weather
      else f.weather = weather
      if (f.phase == null && f.weather == null) delete forceClock[i]
    },
    clearForceClock() { delete forceClock[S.run.view] },
    setTimeScale(s) {
      const wall = Date.now()
      now += (wall - lastWall) * timeScale
      lastWall = wall
      timeScale = Math.max(0.5, Math.min(4, +s || 1))
    },
    addCoins(n) {
      const amt = Math.max(0, Math.floor(+n || 0))
      S.run.coins += amt
      S.meta.totalCoins += amt
    },
    unlockAllSpecies() {
      let n = 0
      for (let i = 0; i < SPECIES.length; i++) {
        if (S.meta.unlocked[i]) continue
        S.meta.unlocked[i] = true
        // Same starter packet as shop buy / discovery — otherwise Rare+ can't sow.
        S.run.seeds[i] += 300
        n++
      }
      return n
    },
  }

  // ── save / load
  function save() {
    if (!store) return
    S.savedAt = Date.now()
    const cells = {}
    for (let i = 0; i < S.run.ownedCount; i++) {
      const f = fields[i]; if (!f) continue
      cells[i] = { w: f.w, h: f.h, t: Array.from(f.tier),
        c: Array.from(f.cutAt, v => Math.round((v - S.savedAt) / 1000)) }
    }
    store.setItem(SAVE_KEY, JSON.stringify({ run: S.run, meta: S.meta, savedAt: S.savedAt, cells }))
  }
  function load() {
    computeFieldDims()
    syncCellPx()
    const raw = store?.getItem(SAVE_KEY)
    if (!raw) { getField(0); return null }
    try {
      const d = JSON.parse(raw)
      S = { run: d.run, meta: d.meta, savedAt: d.savedAt }; bumpMods()
      S.run.ownedCount ??= 1; S.run.view ??= 0; S.run.spent ??= 0
      S.run.machines ??= []; S.run.mastery ??= {}
      // Backfill upgrade levels the save predates. Without this, `up[id]++` on a
      // missing key yields NaN, and `lv()` reads NaN back as 0 through `|| 0` —
      // so the upgrade silently does nothing while still charging, forever. That
      // is exactly what happened to `battery` and `solar` between §47 and now.
      // Driven off UPGRADES rather than a fixed list so the next one added is
      // covered without anyone having to remember this.
      S.run.up ??= {}
      for (const u of UPGRADES) S.run.up[u.id] ??= 0
      S.meta.speciesHarvests ??= {}
          S.meta.unlocked ??= startingSpecies(); S.meta.biomeHarvests ??= {}
      for (const k of ['ripeHarvests','perfectHarvests','nightHarvests','stormHarvests','dawnHarvests','primeHarvests'])
        S.meta[k] ??= 0
      if (S.run.seeds.length !== SPECIES.length) {
        const o = S.run.seeds; S.run.seeds = SPECIES.map((_, i) => o[i] || 0)
      }
      fields = {}
      for (let i = 0; i < S.run.ownedCount; i++) {
        const f = makeField(i), c = d.cells?.[i]
        if (c && c.t && c.c) {
          if (c.w === f.w && c.h === f.h) {
            f.tier.set(c.t)
            for (let j = 0; j < c.c.length; j++) f.cutAt[j] = d.savedAt + c.c[j] * 1000
          } else if (c.w > 0 && c.h > 0) {
            // Nearest-neighbour resample — window-sized saves into the pinned
            // 134×75 grid. Without this, any non-matching {w,h} loaded bare.
            for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
              const sx = Math.min(c.w - 1, (x * c.w / f.w) | 0)
              const sy = Math.min(c.h - 1, (y * c.h / f.h) | 0)
              const si = sy * c.w + sx
              const di = y * f.w + x
              f.tier[di] = c.t[si] ?? 0
              f.cutAt[di] = d.savedAt + (c.c[si] ?? 0) * 1000
            }
          }
        }
        fields[i] = f
      }
      // Clamp machines that were saved against a larger window grid.
      for (const m of S.run.machines) {
        if (!ownsField(m.f)) continue
        const f = getField(m.f)
        m.x = Math.max(0, Math.min(f.w - 1, m.x))
        m.y = Math.max(0, Math.min(f.h - 1, m.y))
      }
      // Docked ground is not in the save — derived from machine pads (§47).
      restampBackyardDocks()
      for (const m of S.run.machines) {
        if (!m.dock || !ownsField(m.f) || m.f === BACKYARD_VIEW) continue
        const f = getField(m.f), r = BATTERY.dockR
        for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
          const cx = m.dock.x + ox, cy = m.dock.y + oy
          if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h) continue
          const j = cy * f.w + cx
          f.dock[j] = 1; f.tier[j] = 0
        }
      }
      return applyOffline(Date.now() - (d.savedAt || Date.now()))
    } catch (e) {
      console.warn('save load failed', e)
      S = freshState(); fields = {}; bumpMods(); getField(0); return null
    }
  }
  function applyOffline(elapsedMs) {
    if (elapsedMs < 5000 || !S.run.machines.length) return null
    const secs = Math.min(elapsedMs / 1000, 86400 * 7)
    const speed = machSpeed(), work = machWork()
    let gained = 0
    const counts = new Map()
    for (const m of S.run.machines) if (!m.paused && ownsField(m.f)) counts.set(m.f, (counts.get(m.f) || 0) + 1)
    for (const [idx, count] of counts) {
      const f = fields[idx]; if (!f) continue
      const n = f.w * f.h
      let ripe = 0, samples = 0
      for (let i = 0; i < n; i += 7) { if (machineWants(f, i, now)) ripe++; samples++ }
      const density = Math.max(1 / n, samples ? ripe / samples : 0)
      const perCell = (0.5 / Math.sqrt(density)) / Math.max(0.01, speed) + work
      const cutsPerSec = count / perCell
      let avg = 0, k = 0
      for (let i = 0; i < n; i += 17) { avg += maturity(f, i, now); k++ }
      avg = (avg / (k || 1)) || 0
      const before = S.run.silos[idx] || 0
      const banked = Math.min(siloCap(), before + cutsPerSec * secs * avg)
      gained += banked - before
      S.run.silos[idx] = banked
    }
    return gained > 0 ? { secs, gained } : null
  }

  function resize(w, h) {
    W = w; H = h
    syncCellPx()
    camY = S.run.view * H
  }

  function step(dt) {
    const wall = Date.now()
    now += (wall - lastWall) * timeScale
    lastWall = wall
    const simDt = dt * timeScale
    S.meta.playtime += dt
    if (turn > 0) turn = Math.max(0, turn - dt / CFG.scrollSec)
    applyBrush(); updateAutomation(simDt); collectVisibleSilos()
    for (let i = motes.length - 1; i >= 0; i--) {
      if ((performance.now() - motes[i].born) / 1000 >= motes[i].dur) motes.splice(i, 1)
    }
  }

  // Screen-space coin mote — pop from the cut, hold, then ease up to the HUD.
  // Driven by wall-clock (born) so rAF draw stays smooth; sim only culls.
  // Tiangong (m.lowG): long free-float like cut clips, then accelerate to HUD.
  function moteFrame(m, nowMs = performance.now()) {
    const mt = Math.min(1, Math.max(0, (nowMs - m.born) / 1000 / m.dur))
    const lowG = !!m.lowG
    // Low-g timeline: brief pop → long vacuum float → late accelerate to chip.
    const POP_END = lowG ? 0.10 : 0.16
    const HOLD_END = lowG ? 0.72 : 0.38
    const tx = 60, ty = 44
    const ox = m.sx + (m.popX || 0)
    const oy = m.sy + (m.popY || 0)

    if (mt < POP_END) {
      // Ease-out — lowG softer, less overshoot (no hard kick)
      const u = mt / POP_END
      const e = 1 - Math.pow(1 - u, lowG ? 2.0 : 3.0)
      const over = 1 + (lowG ? 0.06 : 0.18) * Math.sin(u * Math.PI)
      return {
        x: m.sx + (ox - m.sx) * e * over,
        y: m.sy + (oy - m.sy) * e * over,
        a: 0.35 + 0.65 * e,
        r: (lowG ? 1.5 : 1.8) + (lowG ? 1.3 : 1.6) * e,
      }
    }
    if (mt < HOLD_END) {
      const u = (mt - POP_END) / (HOLD_END - POP_END)
      // Low-g: free-float in place (clip-like linger) before HUD pull
      if (lowG) {
        const tSec = (nowMs - m.born) / 1000
        const driftX = Math.sin(tSec * 0.85 + (m.wob || 0) * 0.1) * (m.wob || 0) * 0.22
          + Math.sin(tSec * 0.37) * 6.5
        const driftY = Math.sin(tSec * 0.55 + 1.2) * 9.0
          + Math.cos(tSec * 0.28) * 4.0
          - u * 3.0
        return {
          x: ox + driftX,
          y: oy + driftY,
          a: 1,
          r: 3.05 + Math.sin(tSec * 1.1) * 0.28,
        }
      }
      return {
        x: ox + Math.sin(u * Math.PI * 2) * (m.wob || 0) * 0.04,
        y: oy + Math.sin(u * Math.PI) * 2.2,
        a: 1,
        r: 3.3,
      }
    }
    // Fly to coin chip — lowG: ease-in accelerate (idle then pull); Earth: ease-in-out
    const u = (mt - HOLD_END) / (1 - HOLD_END)
    const e = lowG
      ? Math.pow(u, 2.6)
      : (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)
    const lift = Math.sin(u * Math.PI) * (lowG ? 8 : 28)
    const wob = Math.sin(u * (lowG ? 1.1 : 2.4)) * (m.wob || 0) * (1 - e) * (lowG ? 1.1 : 1)
    // Continue free-float origin into the pull so the handoff isn't a snap
    let fx = ox
    let fy = oy
    if (lowG) {
      const tSec = (nowMs - m.born) / 1000
      fx += Math.sin(tSec * 0.85 + (m.wob || 0) * 0.1) * (m.wob || 0) * 0.22 * (1 - e)
        + Math.sin(tSec * 0.37) * 6.5 * (1 - e)
      fy += Math.sin(tSec * 0.55 + 1.2) * 9.0 * (1 - e)
        + Math.cos(tSec * 0.28) * 4.0 * (1 - e)
    }
    return {
      x: fx + (tx - fx) * e + wob,
      y: fy + (ty - fy) * e - lift,
      a: 1 - e * (lowG ? 0.82 : 0.88),
      r: (lowG ? 3.15 : 3.3) * (1 - e * 0.45),
    }
  }

  function inspectHit(hit) {
    if (!hit) return null
    const { f, i } = hit
    const ti = f.tier[i]
    const sp = SPECIES[ti]
    const v = speciesValues(ti, f.idx)
    // Phase-weighted, like maturity() — this read raw wall time, so the panel
    // could show a patch as grown while the simulation disagreed. (§37)
    const elapsed = grownSecs(f, i, now)
    const gt = sp.growT / Math.max(0.05, v.growth)
    const grownNow = elapsed >= gt
    const power = grownNow ? primePower(ti, f.idx) : 0
    const priming = power > 0
    const armedSp = SPECIES[S.run.armed]
    return {
      tier: ti, name: sp.name, rarity: sp.rarity, blurb: sp.blurb,
      value: maturity(f, i, now), valueByHand: maturity(f, i, now) * handMul(),
      frac: maturityFrac(f, i, now),
      grown: grownNow, toGrown: timeToGrown(f, i, gt - elapsed),
      growsBy: sp.growsBy || null,
      inPhase: !sp.growsBy || (conditions(f.idx).isDay === (sp.growsBy === 'day')),
      priming, primePower: power, primeMult: grownNow ? primeMult(ti, f.idx) : 1,
      primeLabel: sp.prime ? PRIMES[sp.prime].label : null,
      seedChance: Math.min(1, Math.pow(maturityFrac(f, i, now), CFG.seedExp)
        * sp.seedYield * v.seed * (sp.prime ? OFF_PRIME_SEED + (1 - OFF_PRIME_SEED) * power : 1)),
      machineWants: maturityFrac(f, i, now) >= CFG.threshold,
      sowable: ti !== S.run.armed,
      armedFit: fit(f.idx, S.run.armed),
      armedName: armedSp.name,
    }
  }

  function cellAtUV(u, v) {
    if (!ownsField(S.run.view)) return null
    const f = getField(S.run.view)
    const lx = Math.floor(u * f.w), ly = Math.floor(v * f.h)
    if (lx < 0 || ly < 0 || lx >= f.w || ly >= f.h) return null
    return { f, i: ly * f.w + lx }
  }

  function inspect() {
    if (turn > 0) return null
    // 3D cursor is the source of truth (input.js setHoverUV). Do not fall
    // back to cellAtScreen — that still hits submerged cells when hoverUV
    // was cleared over standing water.
    if (!hoverUV) return null
    return inspectHit(cellAtUV(hoverUV.u, hoverUV.v))
  }

  function stats() {
    const f = getField(S.run.view)
    const passes = W / (brushR() * 2 * CFG.cellPx)
    return {
      fieldW: f.w, fieldH: f.h, cells: f.w * f.h,
      slots: machineSlots(S.run.view), slotsUsed: machinesOn(S.run.view),
      lap: passes * (H / 900), brushR: brushR(), passes,
      growth: growthMul(), value: valueMul(),
      machSpeed: machSpeed(), machWork: machWork(),
    }
  }

  function snapshot() {
    const idx = S.run.view
    const p = plotOf(idx)
    const c = conditions(idx)
    const rates = SPECIES.map((sp, ti) => {
      const v = speciesValues(ti, idx)
      return {
        ti, unlocked: !!S.meta.unlocked[ti], fit: fit(idx, ti),
        sell: v.value * handMul(), growSec: sp.growT / Math.max(0.05, v.growth),
        shape: shapeOf(sp),
        priming: isPriming(ti, idx), primeMult: primeMult(ti, idx),
        primeMax: primeCeiling(ti, idx),
        primeLabel: sp.prime ? PRIMES[sp.prime].label : null,
        growsBy: sp.growsBy || null,
        inPhase: !sp.growsBy || (conditions(idx).isDay === (sp.growsBy === 'day')),
      }
    })
    // A read-only portrait of the ground. Nothing to install; this is simply
    // what the plot is like, so you can decide what to bring to it.
    const climate = AXIS_KEYS.map(k => {
      const at = axisPos(idx, k)
      if (Math.abs(at) < 0.02) return null
      const ax = AXES[k]
      return { key: k, name: ax.name, now: at,
        label: at < 0 ? ax.neg : ax.pos, neg: ax.neg, pos: ax.pos }
    }).filter(Boolean)
    const st = stats()

    return {
      coins: S.run.coins, seeds: [...S.run.seeds], armed: S.run.armed, spent: S.run.spent,
      up: { ...S.run.up }, ownedCount: S.run.ownedCount, view: idx, maxPlots: PLOTS.length,
      unlocked: [...S.meta.unlocked], discovery: SPECIES.map((_, i) => discoveryProgress(i)),
      mode, turn,
      plot: { key: p.key, name: p.name, country: p.country, blurb: p.blurb, climate: p.climate }, climate,
      cond: c,
      // Owned + next unclaimed — flag picker rows need each plot's own sky.
      plotOptions: Array.from(
        { length: Math.min(S.run.ownedCount + 1, PLOTS.length) },
        (_, i) => {
          const pl = PLOTS[i]
          return {
            i,
            key: pl.key,
            name: pl.name,
            country: pl.country,
            climate: pl.climate,
            unclaimed: i >= S.run.ownedCount,
            cond: conditions(i),
          }
        },
      ),
      machines: S.run.machines.map((m, i) => ({ i, f: m.f, paused: m.paused })),
      machinesHere: S.run.machines.filter(m => m.f === idx).length,
      siloHere: S.run.silos[idx] || 0, siloCap: siloCap(),
      costs: {
        land: S.run.ownedCount < PLOTS.length ? landCost(S.run.ownedCount) : null,
        machine: machineCost(),
        up: Object.fromEntries(UPGRADES.map(u => [u.id, upCost(u)])),
        species: SPECIES.map(sp => (buyable(sp) ? sp.source.buy : null)),
      },
      mastery: SPECIES.map((sp, ti) => {
        if (ti === 0 || !S.meta.unlocked[ti]) return null
        const m = mast(ti), spec = MASTERY[sp.key], h = harvestsOf(ti)
        const freed = h >= FREE_ALL_GATE
        return {
          ti, key: sp.key, name: sp.name, rarity: sp.rarity,
          seeds: S.run.seeds[ti], harvests: h, branch: m.branch, crown: m.crown,
          trunk: TRUNK.map(n => ({ ...n, level: m.trunk[n.id] || 0,
            cost: (m.trunk[n.id] || 0) < n.max ? trunkCost(sp, m.trunk[n.id] || 0) : null })),
          branches: spec.branches.map(key => ({
            key, name: BRANCHES[key].name, blurb: BRANCHES[key].blurb,
            chosen: m.branch === key, locked: !!m.branch && m.branch !== key && !freed,
            nodes: BRANCHES[key].nodes.map((n, d) => ({
              ...n, depth: d, owned: !!m.nodes[n.id], cost: branchCost(sp, d),
              gate: BRANCH_GATE[d], ready: h >= BRANCH_GATE[d],
              prev: d === 0 || !!m.nodes[BRANCHES[key].nodes[d - 1].id],
            })),
          })),
          crownInfo: { ...CROWNS[spec.crown], key: spec.crown,
            cost: crownCost(sp), gate: CROWN_GATE, ready: h >= CROWN_GATE },
          freed,
        }
      }).filter(Boolean),
      rates, stats: st, hover: inspect(), meta: { ...S.meta },
      nextPlot: S.run.ownedCount < PLOTS.length ? PLOTS[S.run.ownedCount] : null,
      // Shop reads cells/slots at top level
      cells: st.cells, slots: st.slots, slotsUsed: st.slotsUsed,
      timeScale,
      force: forceClock[idx] ? { phase: forceClock[idx].phase ?? null, weather: forceClock[idx].weather ?? null } : null,
    }
  }

  computeFieldDims()
  syncCellPx()

  return {
    get S() { return S }, set S(v) { S = v },
    get fields() { return fields }, set fields(v) { fields = v },
    get camY() { return camY }, get turn() { return turn }, get turnFrom() { return turnFrom },
    get mode() { return mode }, get motes() { return motes }, get mouse() { return mouse },
    get now() { return now }, set now(v) { now = v },
    getField, makeField, computeFieldDims, plotOf, plotPhase, plotWeather, conditions,
    axisPos, fit, plotMods, primeWorth, isPrimed, masteryMods, harvestsOf, speciesValues, isPriming, primePower, primeMult,
    maturity, maturityFrac, machineWants, phaseElapsed,
    harvest, sow, ensureSeed, applyBrush, applyBrushUV, updateAutomation, collectVisibleSilos,
    lv, brushR, machSpeed, machWork, machDeck, siloCap, machineCost, upCost, ownsField,
    machineSlots, machinesOn,
    growthMul, valueMul, shapeOf, handMul,
    actions, save, load, applyOffline, resize, step, snapshot, stats, inspect, moteFrame,
    setUVBrush, setBrushing, isBrushing, setHoverUV, takeMowStamps,
    checkDiscoveries, discoveryProgress,
    restampBackyardDocks,
    W: () => W, H: () => H,
  }
}
