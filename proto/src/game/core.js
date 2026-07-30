import {
  CFG, UPGRADES, SPECIES, SP, PRIMES, primePrice, OFF_PRIME_SEED,
  startingSpecies, buyable, discoverable, seedBuyable,
  PLOTS, AXES, AXIS_KEYS, AXIS_MODS, COUNTERS, COUNTER_TIERS,
  REACH, BASE_FLOOR, THRIVE, THRIVE_WIDTH, MISFIT_GROWTH, MISFIT_VALUE, SEVERITY_RAMP,
  landCost, counterCost, MACHINE_BASE, MACHINE_GROWTH,
} from './config.js'

export { CFG, UPGRADES, SPECIES, SP, PLOTS, AXES, COUNTERS }
export const TIERS = SPECIES          // legacy alias for render/UI
export const MODES = ['cut', 'sow']   // fertilizer is gone (§17.3)

const SAVE_KEY = 'tg_proto_v7'   // v5 saves keyed 'altered' by old effect names

// ─── State ───────────────────────────────────────────────────────────────────
export function freshState() {
  return {
    run: {
      coins: 0,
      seeds: SPECIES.map((sp) => (sp.key === 'fescue' ? 80 : 0)),
      up: { swath:0, keen:0, soil:0, turf:0, roots:0, wheels:0, silo:0 },
      ownedCount: 1,
      view: 0,
      machines: [],
      silos: {},
      counters: {},        // "plotIdx:counterKey" -> tier 0..3
      altered: {},         // "plotIdx:effectKey"  -> how much has been undone
      armed: SP.fescue,
      threshold: CFG.threshold,
      spent: 0,            // coins spent on seed this stroke, for the HUD
    },
    meta: {
      unlocked: startingSpecies(),
      totalCut: 0, totalCoins: 0, totalSeed: 0, playtime: 0,
      firstRun: true, taughtSow: false,
      ripeHarvests: 0, perfectHarvests: 0, nightHarvests: 0, stormHarvests: 0,
      primeHarvests: 0, biomeHarvests: {},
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
export function createGame({ storage = null, width = 1600, height = 900 } = {}) {
  const store = storage
  let S = freshState()
  let fields = {}
  let fieldW = 0, fieldH = 0
  let W = width, H = height
  let now = Date.now()
  let camY = 0, turn = 0, turnFrom = 0
  let mode = 'cut'
  const mouse = { x: 0, y: 0, down: false, px: 0, py: 0 }
  const motes = []

  // ── derived
  const lv = id => S.run.up[id] || 0
  const growthMul = () => 1 + lv('soil')  * 0.22
  const valueMul  = () => 1 + lv('turf')  * 0.08
  const handMul   = () => 1 + lv('keen')  * 0.07
  const brushR    = () => CFG.brushRadius + lv('swath') * 0.82
  const machSpeed = () => CFG.machineSpeed * (1 + lv('wheels') * 0.34)
  const machWork  = () => CFG.machineWork / (1 + lv('wheels') * 0.34)
  const siloCap   = () => CFG.siloCap * (1 + lv('silo') * 0.6)
  const upCost    = u  => Math.floor(u.base * Math.pow(u.growth, lv(u.id)))
  const machineCost = () => Math.floor(MACHINE_BASE * Math.pow(MACHINE_GROWTH, S.run.machines.length))
  const ownsField = i => i >= 0 && i < S.run.ownedCount && i < PLOTS.length
  const plotOf = i => PLOTS[Math.min(i, PLOTS.length - 1)]

  // ── plot clocks and weather, DERIVED from wall time — no stored state, so
  //    they work offline for free and survive save/load trivially (§19.4)
  function plotPhase(idx, t = now) {
    const p = plotOf(idx)
    return ((t / 1000) % p.cycleSec) / p.cycleSec
  }
  function plotWeather(idx, t = now) {
    const p = plotOf(idx)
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
      // Continuous, not boolean: heating the Moor should fade Rimegrass out,
      // not switch it off between one counter tier and the next. (§21.1)
      coldness: Math.min(1, Math.max(0, -axisPos(idx, 'temp')) / SEVERITY_RAMP),
      rads:     Math.min(1, Math.max(0,  axisPos(idx, 'rad'))  / SEVERITY_RAMP),
      daylight: p.daylight,
    }
  }

  // ── climate (§21)
  // Where a plot currently sits on one signed axis, after its counters and
  // after any ground-altering species has dragged it. A counter does not
  // "remove" anything — it slides the plot toward, and a capped distance past,
  // temperate. So heating the Moor makes the Moor warm rather than un-cold.
  function axisPos(idx, k) {
    const v = (plotOf(idx).climate?.[k] ?? 0) + (S.run.altered[idx + ':' + k] || 0)
    const ax = AXES[k]
    // The two kits on an axis push against each other and NET OUT, so the
    // result never depends on install order, and buying both at equal tiers
    // simply cancels rather than doing something surprising.
    const push = (ck) => (ck ? COUNTER_TIERS[S.run.counters[idx + ':' + ck] || 0] : 0)
    const net = push(ax.up) - push(ax.down)
    if (Math.abs(net) < 1e-6) return Math.max(-1, Math.min(1, v))
    const out = v * (1 - Math.abs(net)) + Math.sign(net) * Math.abs(net) * REACH
    return Math.max(-1, Math.min(1, out))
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
    const hard = sp.hardiness ?? 1
    let misfit = 0, axes = 0
    for (const k of AXIS_KEYS) {
      const want = sp.climate?.[k] ?? 0
      const have = axisPos(idx, k)
      if (Math.abs(want) < 0.02 && Math.abs(have) < 0.02) continue
      axes++
      const off = (have - want) * hard
      if (Math.abs(off) > 1e-6) {
        const mod = AXIS_MODS[k](off)
        for (const s in mod) m[s] *= mod[s]
      }
      misfit += off * off
      const d = Math.abs(have - want)
      if (Math.abs(want) > 0.15 && d < THRIVE_WIDTH)
        m.value *= 1 + THRIVE * Math.abs(want) * (1 - d / THRIVE_WIDTH)
    }
    // MEAN, not sum. Summing meant Mars — extreme on five axes at once —
    // stacked five penalties, so any partial terraforming left a chimera
    // climate nothing could farm and one purchase tanked the plot until you
    // had bought them all. Misfit is how wrong the ground is on average.
    misfit /= Math.max(1, axes)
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
    const hard = sp.hardiness ?? 1
    let misfit = 0, axes = 0
    for (const k of AXIS_KEYS) {
      const want = sp.climate?.[k] ?? 0, have = axisPos(idx, k)
      if (Math.abs(want) < 0.02 && Math.abs(have) < 0.02) continue
      axes++
      const off = (have - want) * hard
      misfit += off * off
    }
    return 1 / (1 + 2.6 * (misfit / Math.max(1, axes)))
  }

  function computeFieldDims() {
    fieldW = Math.max(4, Math.ceil(W / CFG.cellPx))
    fieldH = Math.max(4, Math.ceil(H / CFG.cellPx))
  }
  // Backyard is physically smaller, which sells the journey (§19.4)
  const plotCells = idx => {
    const s = plotOf(idx).cells
    return { w: Math.max(4, Math.round(fieldW * Math.sqrt(s))), h: Math.max(4, Math.round(fieldH * Math.sqrt(s))) }
  }

  function makeField(idx) {
    const { w, h } = plotCells(idx)
    const n = w * h
    const f = { idx, w, h, tier: new Uint8Array(n), cutAt: new Float64Array(n) }
    const t0 = Date.now()
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const nz = vnoise(x*0.055, (idx*h + y)*0.055)*0.6 + vnoise(x*0.14, (idx*h + y)*0.14)*0.4
      f.cutAt[y*w + x] = t0 - (0.10 + nz*0.90) * SPECIES[0].growT * 2 * 1000
    }
    return f
  }
  const getField = i => (fields[i] ||= makeField(i))

  // ── growth
  // How much of a plot's headline multiplier is still standing. Terraforming
  // toward temperate spends it — the ×20 belongs to Mars, not to the field.
  function baseMul(idx) {
    const cl = plotOf(idx).climate || {}
    let was = 0, is = 0
    for (const k of AXIS_KEYS) { was += Math.abs(cl[k] ?? 0); is += Math.abs(axisPos(idx, k)) }
    const kept = was <= 1e-6 ? 1 : Math.max(0, Math.min(1, is / was))
    return plotOf(idx).base * (BASE_FLOOR + (1 - BASE_FLOOR) * kept)
  }

  // One value, one timer. There is no ready/ripe split any more: grass grows to
  // grown and holds there. (§21.14)
  function speciesValues(ti, idx) {
    const sp = SPECIES[ti]
    const m = plotMods(idx, ti)
    return {
      value:  sp.value * baseMul(idx) * valueMul() * m.value * m.ready * m.cap,
      growth: growthMul() * m.growth,
      seed:   m.seed,
    }
  }
  // Deeper Roots softens the curve, so young grass is worth more. It can never
  // push a species below 1.0, where cutting early would become free.
  const shapeOf = (sp) => Math.max(1, 1 + (sp.shape - 1) * (1 - lv('roots') * 0.06))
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
    const cold = Math.min(1, Math.max(0, -axisPos(idx, 'temp')) / SEVERITY_RAMP)
    return primePrice(PRIMES[k].open(plotOf(idx), CFG.twilight, cold))
  }
  const primeMult = (ti, idx, t = now) => 1 + (primeWorth(ti, idx) - 1) * primePower(ti, idx, t)
  const isPriming = (ti, idx, t = now) => primePower(ti, idx, t) > 0

  // The best a species could ever prime on THIS plot as it currently stands.
  // For clock and weather conditions that is always full strength; for the two
  // severity-derived ones it is capped by how much of the effect is left, so
  // the UI can never promise a ×3.2 that heating has already spent. (§21.1)
  function primeCeiling(ti, idx) {
    const b = SPECIES[ti].prime
    if (!b) return 1
    const { coldness, rads } = conditions(idx)
    const best = [
      { isDay: true,  weather: 'clear' }, { isDay: false, weather: 'clear' },
      { isDay: true,  weather: 'storm' }, { isDay: false, weather: 'rain'  },
      { isDay: true,  weather: 'clear', isDusk: true }, { isDay: true, weather: 'clear', isDawn: true },
    ].reduce((mx, c) => Math.max(mx, PRIMES[b].test({ coldness, rads, ...c })), 0)
    return 1 + (primeWorth(ti, idx) - 1) * Math.max(0, Math.min(1, best))
  }

  // A patch only comes into its prime once it is FULLY GROWN. Half-grown grass
  // in an open window used to collect the whole multiplier, which made the
  // window worth catching early and undercut the point of waiting. Now the
  // window and maturity have to land together.
  function maturity(f, i, t) {
    const ti = f.tier[i]
    const v = speciesValues(ti, f.idx)
    const dt = (t - f.cutAt[i]) / 1000
    if (dt <= 0) return 0
    const gt = SPECIES[ti].growT / Math.max(0.05, v.growth)
    if (dt < gt) return v.value * Math.pow(dt / gt, shapeOf(SPECIES[ti]))
    return v.value * primeMult(ti, f.idx, t)
  }
  // Is this patch grown AND in its window — the only state that pays the prime
  // multiplier and sheds seed freely.
  function isPrimed(f, i, t) {
    const v = speciesValues(f.tier[i], f.idx)
    const gt = SPECIES[f.tier[i]].growT / Math.max(0.05, v.growth)
    return (t - f.cutAt[i]) / 1000 >= gt ? primePower(f.tier[i], f.idx, t) : 0
  }
  // How much of its worth this patch is currently carrying, 0..1.
  function maturityFrac(f, i, t) {
    const v = speciesValues(f.tier[i], f.idx)
    const gt = SPECIES[f.tier[i]].growT / Math.max(0.05, v.growth)
    const dt = (t - f.cutAt[i]) / 1000
    if (dt <= 0 || v.value <= 0) return 0
    return Math.pow(Math.min(1, dt / gt), shapeOf(SPECIES[f.tier[i]]))
  }

  // ── harvest / sow
  // Cutting takes the CROP, not the plant: the same species regrows for free.
  // Seed is only ever spent to change what a patch grows. (§17.2)
  function harvest(f, i, t, byHand, sx, sy) {
    const val = maturity(f, i, t)
    if (val < 0.02) return 0
    const ti = f.tier[i]
    const frac = maturityFrac(f, i, t)
    const power = isPrimed(f, i, t)
    const priming = power > 0
    const v = speciesValues(ti, f.idx)

    // A species sheds most of its seed in its prime (§19.1), in proportion to
    // how strongly it is priming (§21.1) — but never nothing outside it.
    const seedGate = SPECIES[ti].prime ? OFF_PRIME_SEED + (1 - OFF_PRIME_SEED) * power : 1
    if (Math.random() < Math.pow(frac, CFG.seedExp) * SPECIES[ti].seedYield * v.seed * seedGate) {
      S.run.seeds[ti]++; S.meta.totalSeed++
    }

    const coins = val * (byHand ? handMul() : 1)
    if (byHand) {
      S.run.coins += coins; S.meta.totalCoins += coins
      if (CFG.motesOn && Math.random() < 0.18) motes.push({ sx, sy, t: 0, dur: 0.6, wob: (Math.random()-0.5)*90 })
    }
    if (ti > 0) {
      const c = conditions(f.idx, t)
      if (frac >= 0.90) S.meta.ripeHarvests++      // 90%+ of full value
      if (frac >= 0.995) S.meta.perfectHarvests++
      if (!c.isDay) S.meta.nightHarvests++
      if (c.weather === 'storm') S.meta.stormHarvests++
      if (priming) S.meta.primeHarvests++
      S.meta.biomeHarvests[f.idx] = (S.meta.biomeHarvests[f.idx] || 0) + 1
      // Ground-altering species drag their axis toward temperate as they are
      // worked — Clover enriches, Caesia decontaminates, Pioneer thickens the
      // air. They can reach neutral and no further: the grass heals the ground,
      // it does not overshoot into a new extreme. (§18.4)
      const alt = SPECIES[ti].alters
      if (alt) for (const k in alt) {
        const key = f.idx + ':' + k
        const base = plotOf(f.idx).climate?.[k] ?? 0
        const dir = Math.sign(alt[k])
        const next = (S.run.altered[key] || 0) + dir * 0.00025
        S.run.altered[key] = dir > 0 ? Math.min(Math.max(0, -base), next)
                                     : Math.max(Math.min(0, -base), next)
      }
    }
    f.cutAt[i] = t                       // same species, straight back into growth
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
    if (f.tier[i] === ti) return false                            // already this
    if (S.run.seeds[ti] < 1 && !ensureSeed(ti)) return false
    S.run.seeds[ti]--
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

  function applyBrush() {
    if (!mouse.down || turn > 0) return
    const ax = mouse.px, ay = mouse.py, bx = mouse.x, by = mouse.y
    mouse.px = bx; mouse.py = by
    const steps = Math.max(1, Math.ceil(Math.hypot(bx-ax, by-ay) / (CFG.cellPx*0.5)))
    const r = brushR(), rC = Math.ceil(r)
    const seen = new Set()
    for (let s = 0; s <= steps; s++) {
      const t = s/steps, px = ax + (bx-ax)*t, py = ay + (by-ay)*t
      for (let oy = -rC; oy <= rC; oy++) for (let ox = -rC; ox <= rC; ox++) {
        if (ox*ox + oy*oy > r*r) continue
        const cx = px + ox*CFG.cellPx, cy = py + oy*CFG.cellPx
        const hit = cellAtScreen(cx, cy)
        if (!hit) continue
        const key = hit.f.idx + '_' + hit.i
        if (seen.has(key)) continue
        seen.add(key)
        if (mode === 'cut') harvest(hit.f, hit.i, now, true, cx, cy)
        else                sow(hit.f, hit.i, S.run.armed)
      }
    }
  }

  // ── machines: cut only. The ground replants itself. (§17.3)
  const machineWants = (f, i, t) => f.tier[i] !== 0 && maturityFrac(f, i, t) >= (S.run.threshold ?? CFG.threshold)
  function retarget(f, m, claimed, t) {
    const n = f.w * f.h
    let best = -1, bestD = Infinity
    for (let i = 0; i < n; i++) {
      if (claimed.has(i) || !machineWants(f, i, t)) continue
      const cx = i % f.w, cy = (i / f.w) | 0
      const d = (cx - m.x)**2 + (cy - m.y)**2
      if (d < bestD) { bestD = d; best = i }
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
        if (m.target >= 0 && !machineWants(f, m.target, now)) { claimed.delete(m.target); m.target = -1; m.work = 0 }
        if (m.target < 0) { retarget(f, m, claimed, now); m.work = 0 }
        if (m.target < 0) continue
        const tx = m.target % f.w, ty = (m.target / f.w) | 0
        const dx = tx - m.x, dy = ty - m.y
        const dist = Math.hypot(dx, dy)
        if (dist > 0.05) {
          const step = speed * dt
          if (dist <= step) { m.x = tx; m.y = ty } else { m.x += dx/dist*step; m.y += dy/dist*step }
          continue
        }
        m.work += dt
        if (m.work < work) continue
        m.work = 0
        if (banked < cap) banked += harvest(f, m.target, now, false, 0, 0)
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
      S.run.coins -= c; S.run.up[id]++; return true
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
    buyCounter(idx, ck) {
      if (!COUNTERS[ck]) return false
      const k = idx + ':' + ck
      const tier = S.run.counters[k] || 0
      if (tier >= 3) return false
      const c = counterCost(idx, tier)
      if (S.run.coins < c) return false
      S.run.coins -= c; S.run.counters[k] = tier + 1; return true
    },
    buyMachine() {
      const c = machineCost()
      if (S.run.coins < c || !ownsField(S.run.view)) return false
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
      for (const m of S.run.machines) { m.f = S.run.view; m.target = -1; m.work = 0; m.x = f.w/2; m.y = f.h/2 }
    },
    pauseAllHere(p) { for (const m of S.run.machines) if (m.f === S.run.view) m.paused = p },
    setThreshold(v) { S.run.threshold = Math.max(0.05, Math.min(1, v)) },
    armSeed(i) { if (i > 0 && S.meta.unlocked[i]) S.run.armed = i },
    armSeedNth(n) {
      const list = SPECIES.map((_, i) => i).filter(i => i > 0 && S.meta.unlocked[i])
        .sort((a, b) => fit(S.run.view, b) - fit(S.run.view, a))
      if (list[n - 1] != null) S.run.armed = list[n - 1]
    },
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
      S = freshState(); fields = {}
      computeFieldDims(); getField(0)
      camY = 0; turn = 0; motes.length = 0; mouse.down = false; mode = 'cut'
    },
    setCfg(k, v) { CFG[k] = v; if (k === 'cellPx') resize(W, H) },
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
    const raw = store?.getItem(SAVE_KEY)
    if (!raw) { getField(0); return null }
    try {
      const d = JSON.parse(raw)
      S = { run: d.run, meta: d.meta, savedAt: d.savedAt }
      S.run.ownedCount ??= 1; S.run.view ??= 0; S.run.spent ??= 0
      S.run.machines ??= []; S.run.counters ??= {}; S.run.altered ??= {}
      S.run.threshold ??= CFG.threshold
          S.meta.unlocked ??= startingSpecies(); S.meta.biomeHarvests ??= {}
      for (const k of ['ripeHarvests','perfectHarvests','nightHarvests','stormHarvests','primeHarvests'])
        S.meta[k] ??= 0
      if (S.run.seeds.length !== SPECIES.length) {
        const o = S.run.seeds; S.run.seeds = SPECIES.map((_, i) => o[i] || 0)
      }
      fields = {}
      for (let i = 0; i < S.run.ownedCount; i++) {
        const f = makeField(i), c = d.cells?.[i]
        if (c && c.w === f.w && c.h === f.h) {
          f.tier.set(c.t)
          for (let j = 0; j < c.c.length; j++) f.cutAt[j] = d.savedAt + c.c[j] * 1000
        }
        fields[i] = f
      }
      return applyOffline(Date.now() - (d.savedAt || Date.now()))
    } catch (e) {
      console.warn('save load failed', e)
      S = freshState(); fields = {}; getField(0); return null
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
    const old = fields
    computeFieldDims()
    fields = {}
    for (const k in old) {
      const idx = +k, o = old[k], nf = makeField(idx)
      const cw = Math.min(o.w, nf.w), ch = Math.min(o.h, nf.h)
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        nf.tier[y*nf.w + x] = o.tier[y*o.w + x]
        nf.cutAt[y*nf.w + x] = o.cutAt[y*o.w + x]
      }
      fields[idx] = nf
    }
    for (const m of S.run.machines) {
      const f = fields[m.f]
      if (f) { m.x = Math.min(m.x, f.w-1); m.y = Math.min(m.y, f.h-1) }
      m.target = -1
    }
    camY = S.run.view * H
  }

  function step(dt) {
    now = Date.now()
    S.meta.playtime += dt
    if (turn > 0) turn = Math.max(0, turn - dt / CFG.scrollSec)
    applyBrush(); updateAutomation(dt); collectVisibleSilos()
    for (let i = motes.length - 1; i >= 0; i--) {
      motes[i].t += dt
      if (motes[i].t >= motes[i].dur) motes.splice(i, 1)
    }
  }

  function inspect() {
    const hit = turn > 0 ? null : cellAtScreen(mouse.x, mouse.y)
    if (!hit) return null
    const { f, i } = hit
    const ti = f.tier[i]
    const sp = SPECIES[ti]
    const v = speciesValues(ti, f.idx)
    const elapsed = (now - f.cutAt[i]) / 1000
    const gt = sp.growT / Math.max(0.05, v.growth)
    const grownNow = elapsed >= gt
    const power = grownNow ? primePower(ti, f.idx) : 0
    const priming = power > 0
    const armedSp = SPECIES[S.run.armed]
    return {
      tier: ti, name: sp.name, rarity: sp.rarity, blurb: sp.blurb,
      value: maturity(f, i, now), valueByHand: maturity(f, i, now) * handMul(),
      frac: maturityFrac(f, i, now),
      grown: elapsed >= gt, toGrown: Math.max(0, gt - elapsed),
      priming, primePower: power, primeMult: grownNow ? primeMult(ti, f.idx) : 1,
      primeLabel: sp.prime ? PRIMES[sp.prime].label : null,
      seedChance: Math.min(1, Math.pow(maturityFrac(f, i, now), CFG.seedExp)
        * sp.seedYield * v.seed * (sp.prime ? OFF_PRIME_SEED + (1 - OFF_PRIME_SEED) * power : 1)),
      machineWants: ti !== 0 && maturityFrac(f, i, now) >= (S.run.threshold ?? CFG.threshold),
      sowable: ti !== S.run.armed,
      armedFit: fit(f.idx, S.run.armed),
      armedName: armedSp.name,
    }
  }

  function stats() {
    const f = getField(S.run.view)
    const passes = W / (brushR() * 2 * CFG.cellPx)
    return {
      fieldW: f.w, fieldH: f.h, cells: f.w * f.h,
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
      }
    })
    // One row per axis this plot actually sits off-centre on, in either
    // direction, each offering the two counters that slide it.
    const kit = (ck) => {
      if (!ck) return null
      const tier = S.run.counters[idx + ':' + ck] || 0
      return { key: ck, name: COUNTERS[ck].name, tier,
        label: COUNTERS[ck].tiers[tier] || null,
        cost: tier < 3 ? counterCost(idx, tier) : null }
    }
    const climate = AXIS_KEYS.map(k => {
      const base = p.climate?.[k] ?? 0
      const now = axisPos(idx, k)
      const ax = AXES[k]
      return { key: k, name: ax.name, base, now,
        native: Math.abs(base) >= 0.02,
        label: now < -0.02 ? ax.neg : now > 0.02 ? ax.pos : 'Temperate',
        neg: ax.neg, pos: ax.pos, down: kit(ax.down), up: kit(ax.up) }
    })
    return {
      coins: S.run.coins, seeds: [...S.run.seeds], armed: S.run.armed, spent: S.run.spent,
      up: { ...S.run.up }, ownedCount: S.run.ownedCount, view: idx, maxPlots: PLOTS.length,
      unlocked: [...S.meta.unlocked], discovery: SPECIES.map((_, i) => discoveryProgress(i)),
      mode, turn, threshold: S.run.threshold ?? CFG.threshold,
      plot: { key: p.key, name: p.name, blurb: p.blurb, base: p.base }, climate,
      cond: c,
      machines: S.run.machines.map((m, i) => ({ i, f: m.f, paused: m.paused })),
      machinesHere: S.run.machines.filter(m => m.f === idx).length,
      siloHere: S.run.silos[idx] || 0, siloCap: siloCap(),
      costs: {
        land: S.run.ownedCount < PLOTS.length ? landCost(S.run.ownedCount) : null,
        machine: machineCost(),
        up: Object.fromEntries(UPGRADES.map(u => [u.id, upCost(u)])),
        species: SPECIES.map(sp => (buyable(sp) ? sp.source.buy : null)),
      },
      rates, stats: stats(), hover: inspect(), meta: { ...S.meta },
      nextPlot: S.run.ownedCount < PLOTS.length ? PLOTS[S.run.ownedCount] : null,
    }
  }

  computeFieldDims()

  return {
    get S() { return S }, set S(v) { S = v },
    get fields() { return fields }, set fields(v) { fields = v },
    get camY() { return camY }, get turn() { return turn }, get turnFrom() { return turnFrom },
    get mode() { return mode }, get motes() { return motes }, get mouse() { return mouse },
    get now() { return now }, set now(v) { now = v },
    getField, makeField, computeFieldDims, plotOf, plotPhase, plotWeather, conditions,
    axisPos, fit, baseMul, plotMods, primeWorth, isPrimed, speciesValues, isPriming, primePower, primeMult,
    maturity, maturityFrac, machineWants,
    harvest, sow, ensureSeed, applyBrush, updateAutomation, collectVisibleSilos,
    lv, brushR, machSpeed, machWork, siloCap, machineCost, upCost, ownsField,
    growthMul, valueMul, shapeOf, handMul,
    actions, save, load, applyOffline, resize, step, snapshot, stats, inspect,
    checkDiscoveries, discoveryProgress,
    W: () => W, H: () => H,
  }
}
