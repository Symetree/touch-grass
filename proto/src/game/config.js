export {
  SPECIES, SP, RARITIES, PRIMES, PRIME_PAY, HOME, OFF_PRIME_SEED,
  startingSpecies, buyable, discoverable, seedBuyable,
} from './species.js'
export {
  PLOTS, PLOT_BY_KEY, AXES, AXIS_KEYS, AXIS_MODS,
  THRIVE, THRIVE_WIDTH, MISFIT_GROWTH, MISFIT_VALUE, MISMATCH,
  RICH_VALUE, BARREN_SLOW, BARREN_TOLERATED,
  WINDY_SEED, WINDY_TOLERATED, LOWG_VALUE, LOWG_GROWTH, LOWG_TOLERATED, OFF_PHASE, PHASE_NORM, landCost,
  fireflyHabitat, fireflyNightOn, fireflyDayNumber, climateStrip,
} from './plots.js'

import { SPECIES as _SP } from './species.js'
export const TIERS = _SP      // legacy alias — render and UI still say TIERS

// Simulation grid is a design constant (§38), not a display artifact. Window
// size must not change cell count, machine slots, or income. 134 × 75 = 10,050
// cells — the grid §38 / §48 were solved against (what 1600×900 used to produce).
export const FIELD_W = 134, FIELD_H = 75

// ─── Tunables ────────────────────────────────────────────────────────────────
export const CFG = {
  // Derived render scale (px per cell for orphaned 2D maps / stats). Core sets
  // this to W / FIELD_W on resize — it does NOT drive the simulation grid.
  cellPx:         12,
  brushRadius:   2.6,   // cells, before Wider Swath
  seedExp:       1.6,   // seed-drop probability exponent

  // Machines cut only — the ground replants itself now (§17.3)
  // Deck radius matches the continuous hand mow brush at base swath
  // (trail/mow UV 0.007 × 0.6 × fieldH cells) — see machDeck() in core.js.
  machineSpeed:  4.0,   // cells/sec of travel, before Geared Wheels
  machineWork:   0.30,  // seconds spent cutting each swathe
  // MACHINES TAKE FULLY GROWN GRASS ONLY (§47). This was a player-set slider —
  // "low for volume, high for value" — but it was never a real choice: under a
  // travel-bounded machine, low simply meant harvesting the same cells for less,
  // so high always won and the dial was solved on sight. Fixing it at 1.0 also
  // makes the battery do its job, since what now varies between crops is how
  // MANY cuts a charge buys rather than what each one was worth.
  threshold:     1.0,

  slotCells:    2500,   // ground per machine slot (§33.4, regrained in §38)
  siloCap:     60000,
  scrollSec:    0.55,
  smoothField:     1,
  fieldBlur:     0.6,
  motesOn:         1,
  weatherSec:    240,   // how long one weather spell lasts
  twilight:     0.06,   // fraction of the cycle counted as dawn / dusk
}

// ─── Machine batteries and docks (§47) ───────────────────────────────────────
// This is the fix for §33.6, and the whole of it is `drainWork`.
//
// A machine's cycle was bounded by TRAVEL and a fixed dwell, neither of which
// depends on the crop — so its income was decided entirely by value-per-cut,
// and value is derived as `0.15 × growT × …`, i.e. linear in growth time. The
// slow half of every rhythm pair therefore won under automation, always, by up
// to 3x. Measured, not theorised.
//
// A battery that drains PER SECOND would not fix it: that is a duty cycle, a
// flat multiplier on both halves of the pair. A battery that drains PER UNIT OF
// GRASS CUT does, because heavy grass empties it sooner and buys fewer cells
// per charge. With travel and recharge in the cycle the ceiling lands at
//
//     income  →  cap / (drainWork × (travel + recharge))
//
// which is finite and does not care how valuable the crop is. Note `cap`
// appears in the numerator: a bigger battery raises the ceiling by amortising
// the trip over more cutting, it never removes it. That is the property §4.9
// needs — every upgrade is a straightforward improvement, and none of them
// hands back the unbounded behaviour.
//
// SOLAR OFFSETS `drainBase` ONLY, NEVER `drainWork`. A panel is a trickle; it
// covers driving and idling but cannot keep a cutting deck fed in heavy growth.
// That is physically honest and it is also the thing that keeps the fix alive
// into the endgame — an upgrade that offset the work term would restore §33.6
// exactly where it matters most. Pleasant side effect: because solar only pays
// off where the base term dominates, it helps CHEAP fast crops most, which is
// the correction the machine economy wants anyway.
export const BATTERY = {
  cap:        140,    // charge units, before Bigger Battery
  drainBase:  1.2,    // per second of operation — travel and idling
  drainWork:  0.020,  // per coin of value cut  ← the term that bounds income
  recharge:   9,      // units per second while docked
  dockR:      2,      // dock radius in cells; this ground grows nothing
}

export const UPGRADES = [
  { id:'swath', axis:'A', name:'Wider Swath',   desc:'More ground per pass.',
    base: 3600, growth:1.15, max:16, eff:l => `radius ${(CFG.brushRadius + l*0.82).toFixed(2)}` },
  { id:'keen',  axis:'A', name:'Keen Blade',    desc:'Hand-cut grass is worth more. Does not help machines.',
    base: 7000, growth:1.16, max:14, eff:l => `+${l*7}% by hand` },

  { id:'soil',  axis:'B', name:'Richer Soil',   desc:'Everything grows faster.',
    base: 8700, growth:1.17, max:12, eff:l => `×${(1 + l*0.22).toFixed(2)} growth` },
  { id:'turf',  axis:'B', name:'Denser Turf',   desc:'More blades per cell. Raises all values.',
    base: 7600, growth:1.16, max:12, eff:l => `+${l*8}% value` },
  { id:'roots', axis:'B', name:'Deeper Roots',  desc:'Young grass is worth more — cutting early costs less.',
    base: 9900, growth:1.16, max:12, eff:l => `−${l*6}% early-cut penalty` },

  { id:'wheels',axis:'D', name:'Geared Wheels', desc:'Machines travel faster and work each cell quicker.',
    base:22000, growth:1.18, max:14, eff:l => `${(CFG.machineSpeed*(1+l*0.34)).toFixed(1)} cells/s · work ${(CFG.machineWork/(1+l*0.34)).toFixed(2)}s` },
  { id:'silo',  axis:'D', name:'Bigger Silos',  desc:'Machines bank more before filling up.',
    base:28000, growth:1.15, max:12, eff:l => `${Math.round(CFG.siloCap*(1+l*0.6))} cap` },
  { id:'battery',axis:'D', name:'Bigger Battery', desc:'Machines run longer between charges.',
    base:19000, growth:1.16, max:12, eff:l => `${Math.round(BATTERY.cap*(1+l*0.30))} charge` },
  { id:'solar', axis:'D', name:'Solar Deck',    desc:'Panels cover driving and idling. Cutting still costs.',
    base:26000, growth:1.17, max:10, eff:l => `−${Math.round(Math.min(1, l*0.11)*100)}% idle drain` },
]

// Machines are now the main sink, because slots are what land buys (§33.4).
// At the old 1.22 growth the 49th machine cost 960M against ~19k/s of income —
// the slots a full map opens up could never have been filled. A gentler ladder
// makes filling a plot a real project rather than an impossible one: all 49
// cost ~27M together, against ~24 minutes of endgame income.
// Re-solved in §48 after the battery (§47) roughly halved machine throughput:
// endgame fell from 13,380/s to 4,630/s while the price ladder stood still, so
// all 32 machines had drifted to 13.2 minutes of endgame income against the
// 24-minute target this line was set to in §33.4. 22,000 restores it exactly
// (24.1 min) and still leaves the first machine at 0.9 min of opening income,
// inside §4.8's 45–90s pacing band.
//
// GROWTH STAYS AT 1.12. §33.4 chose it deliberately — at the old 1.22 the last
// machine cost 960M and the slots a full map opens could never be filled — and
// nothing about the battery changes that reasoning. The base is the right dial.
export const MACHINE_BASE = 22000, MACHINE_GROWTH = 1.12
