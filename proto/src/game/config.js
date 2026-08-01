export {
  SPECIES, SP, RARITIES, PRIMES, PRIME_PAY, WINDOW_HOME, OFF_PRIME_SEED,
  startingSpecies, buyable, discoverable, seedBuyable,
} from './species.js'
export {
  PLOTS, PLOT_BY_KEY, AXES, AXIS_KEYS, AXIS_MODS,
  THRIVE, THRIVE_WIDTH, MISFIT_GROWTH, MISFIT_VALUE, MISMATCH,
  RICH_VALUE, BARREN_SLOW, BARREN_TOLERATED,
  WINDY_SEED, WINDY_TOLERATED, LOWG_VALUE, LOWG_GROWTH, LOWG_TOLERATED, OFF_PHASE, PHASE_NORM, landCost,
} from './plots.js'

import { SPECIES as _SP } from './species.js'
export const TIERS = _SP      // legacy alias — render and UI still say TIERS

// ─── Tunables ────────────────────────────────────────────────────────────────
export const CFG = {
  cellPx:         12,   // render size of one cell
  brushRadius:   2.6,   // cells, before Wider Swath
  seedExp:       1.6,   // seed-drop probability exponent

  // Machines cut only — the ground replants itself now (§17.3)
  // A mower has a cutting DECK. Harvesting one cell at a time could never
  // approach a hand that sweeps a brush radius, so the ratio ran to 200x
  // whatever the speed. The deck is what makes the comparison meaningful. (§28)
  machineSpeed:  4.0,   // cells/sec of travel, before Geared Wheels
  machineWork:   0.30,  // seconds spent cutting each swathe
  machineDeck:   2.4,   // cells, radius of the cut
  threshold:     0.7,   // machines cut at this fraction of full ripeness

  slotCells:    2500,   // ground per machine slot (§33.4, regrained in §38)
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
    base:22000, growth:1.18, max:14, eff:l => `${(CFG.machineSpeed*(1+l*0.34)).toFixed(1)} cells/s · deck ${(CFG.machineDeck*(1+l*0.06)).toFixed(1)}` },
  { id:'silo',  axis:'D', name:'Bigger Silos',  desc:'Machines bank more before filling up.',
    base:28000, growth:1.15, max:12, eff:l => `${Math.round(CFG.siloCap*(1+l*0.6))} cap` },
]

// Machines are now the main sink, because slots are what land buys (§33.4).
// At the old 1.22 growth the 49th machine cost 960M against ~19k/s of income —
// the slots a full map opens up could never have been filled. A gentler ladder
// makes filling a plot a real project rather than an impossible one: all 49
// cost ~27M together, against ~24 minutes of endgame income.
export const MACHINE_BASE = 12000, MACHINE_GROWTH = 1.12
