export {
  SPECIES, SP, RARITIES, PRIMES, PRIME_MAX, primePrice, OFF_PRIME_SEED,
  startingSpecies, buyable, discoverable, seedBuyable,
} from './species.js'
export {
  PLOTS, PLOT_BY_KEY, AXES, AXIS_KEYS, AXIS_MODS, COUNTERS, COUNTER_TIERS,
  REACH, BASE_FLOOR, THRIVE, THRIVE_WIDTH, MISFIT_GROWTH, MISFIT_VALUE, SEVERITY_RAMP, landCost, counterCost,
} from './plots.js'

import { SPECIES as _SP } from './species.js'
export const TIERS = _SP      // legacy alias — render and UI still say TIERS

// ─── Tunables ────────────────────────────────────────────────────────────────
export const CFG = {
  cellPx:         12,   // render size of one cell
  brushRadius:   2.6,   // cells, before Wider Swath
  seedExp:       1.6,   // seed-drop probability exponent

  // Machines cut only — the ground replants itself now (§17.3)
  machineSpeed:  1.1,   // cells/sec of travel, before Geared Wheels
  machineWork:   1.4,   // seconds spent cutting each cell
  threshold:     0.7,   // machines cut at this fraction of full ripeness

  siloCap:     60000,
  scrollSec:    0.55,
  smoothField:     1,
  fieldBlur:     0.6,
  motesOn:         1,
  weatherSec:    240,   // how long one weather spell lasts
  twilight:     0.06,   // fraction of the cycle counted as dawn / dusk
}

export const UPGRADES = [
  { id:'swath', axis:'A', name:'Wider Swath',   desc:'More ground per pass.',
    base: 350, growth:1.15, max:16, eff:l => `radius ${(CFG.brushRadius + l*0.82).toFixed(2)}` },
  { id:'keen',  axis:'A', name:'Keen Blade',    desc:'Hand-cut grass is worth more. Does not help machines.',
    base: 700, growth:1.16, max:14, eff:l => `+${l*7}% by hand` },

  { id:'soil',  axis:'B', name:'Richer Soil',   desc:'Everything grows faster.',
    base: 870, growth:1.17, max:12, eff:l => `×${(1 + l*0.22).toFixed(2)} growth` },
  { id:'turf',  axis:'B', name:'Denser Turf',   desc:'More blades per cell. Raises all values.',
    base: 760, growth:1.16, max:12, eff:l => `+${l*8}% value` },
  { id:'roots', axis:'B', name:'Deeper Roots',  desc:'Young grass is worth more — cutting early costs less.',
    base: 990, growth:1.16, max:12, eff:l => `−${l*6}% early-cut penalty` },

  { id:'wheels',axis:'D', name:'Geared Wheels', desc:'Machines travel faster and work each cell quicker.',
    base:2000, growth:1.18, max:14, eff:l => `${(CFG.machineSpeed*(1+l*0.34)).toFixed(1)} cells/s` },
  { id:'silo',  axis:'D', name:'Bigger Silos',  desc:'Machines bank more before filling up.',
    base:2600, growth:1.15, max:12, eff:l => `${Math.round(CFG.siloCap*(1+l*0.6))} cap` },
]

export const MACHINE_BASE = 5200, MACHINE_GROWTH = 1.22

export const DEV_ROWS = [
  ['cellPx', 8, 44, 1],
  ['brushRadius', 0.5, 20, 0.1],
  ['seedExp', 0.5, 4, 0.1],
  ['machineSpeed', 0.1, 20, 0.1],
  ['machineWork', 0, 8, 0.1],
  ['siloCap', 2000, 400000, 2000],
  ['scrollSec', 0.05, 1.5, 0.05],
  ['weatherSec', 30, 900, 10],
  ['twilight', 0.01, 0.25, 0.01],
  ['smoothField', 0, 1, 1],
  ['fieldBlur', 0, 1.5, 0.05],
  ['motesOn', 0, 1, 1],
]
