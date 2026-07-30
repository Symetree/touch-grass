// ─── The nine plots ──────────────────────────────────────────────────────────
// Finite and authored, not a formula. Backyard → hostile Earth → orbit → Mars.
// (GDD §18.2)
//
// ─── Climate axes (§21, §24) ─────────────────────────────────────────────────
// A plot is NOT a problem with a correct answer. It is a PLACE, and its climate
// is FIXED. There is no kit to install and no species that will change it: you
// bring grass that suits the ground, or you bring grass that does not.
//
// Every axis is signed and runs −1 … +1 through a temperate 0.
//
// Each direction bends DIFFERENT stats, which is the load-bearing idea carried
// over from §18.1:
//     growth ↓ punishes slow species   ·  cap ↓ punishes back-loaded ones
//     ready  ↓ punishes fast lapping   ·  seed ↓ punishes your expansion
//
// A species reads an axis RELATIVE TO ITS OWN PREFERENCE. The offset that
// drives every penalty is `plotPosition − speciesPreference`, so a cold-adapted
// grass standing in the cold sees an offset of zero and takes no penalty at
// all. Tolerance, dependency and the old hand-marked lists all fall out of this
// one rule instead of being authored per species. (§21.2)

export const AXES = {
  temp:  { name:'Temperature', neg:'Cold',      pos:'Heat'        },
  water: { name:'Water',       neg:'Arid',      pos:'Waterlogged' },
  fert:  { name:'Fertility',   neg:'Barren',    pos:'Rich'        },
  light: { name:'Light',       neg:'Dim',       pos:'Blazing'     },
  wind:  { name:'Exposure',    neg:'Sheltered', pos:'Windswept'   },
  rad:   { name:'Radiation',   neg:'Shielded',  pos:'Irradiated'  },
  grav:  { name:'Gravity',     neg:'Low',       pos:'High'        },
  atm:   { name:'Atmosphere',  neg:'Thin',      pos:'Dense'       },
}
export const AXIS_KEYS = Object.keys(AXES)

// x is the SIGNED offset from what the species wants. x<0 means the ground sits
// on the negative side of that species' preference, x>0 the positive side.
export const AXIS_MODS = {
  temp:  (x) => (x < 0 ? { growth: 1 + 0.62 * x }
                       : { growth: 1 + 0.30 * x, value: 1 - 0.42 * x }),
  water: (x) => (x < 0 ? { growth: 1 + 0.72 * x, cap: 1 - 0.25 * x }
                       : { cap:    1 - 0.55 * x }),
  fert:  (x) => (x < 0 ? { ready:  1 + 0.75 * x }
                       : { value:  1 + 0.55 * x }),
  light: (x) => (x < 0 ? { growth: 1 + 0.50 * x }
                       : { growth: 1 + 0.22 * x, value: 1 - 0.18 * x }),
  wind:  (x) => (x < 0 ? { seed:   1 - 0.35 * x }
                       : { seed:   1 - 0.70 * x }),
  rad:   (x) => (x < 0 ? { seed:   1 - 0.30 * x }
                       : { seed:   1 - 0.85 * x, value: 1 - 0.40 * x }),
  grav:  (x) => (x < 0 ? { cap:    1 - 0.60 * x }
                       : { cap:    1 - 0.35 * x, ready: 1 + 0.25 * x }),
  atm:   (x) => (x < 0 ? { growth: 1 + 0.88 * x }
                       : { growth: 1 + 0.35 * x }),
}

// Being adapted to an EXTREME and standing in it pays a premium. A species that
// prefers temperate (want ≈ 0) never earns this anywhere — which is exactly
// what makes Ryegrass the control. (§21.3)
export const THRIVE = 0.55
export const THRIVE_WIDTH = 0.6   // how far off-target the premium survives

// There is no soil whitelist any more: anything may be sown anywhere. What
// stops you planting Rainreed on Mars is that badly-mismatched grass CREEPS —
// total climate misfit stretches maturity AND thins the crop, so the wrong
// plant in the wrong place takes forever and pays little, without ever being
// forbidden. These two carry the whole weight the hard gate used to. (§21.5)
export const MISFIT_GROWTH = 3.4
export const MISFIT_VALUE  = 2.2

// Axis-derived prime conditions ramp to full strength at this offset from
// neutral, instead of tripping over a threshold. (§21.1)
export const SEVERITY_RAMP = 0.4

export const PLOTS = [
  {
    key: 'backyard', name: 'Backyard', base: 1.0, cells: 0.45,
    cycleSec: 960, daylight: 0.55, wet: 0.18, storm: 0.05,
    climate: { wind: -0.30 },
    blurb: 'Where it starts. Small, sheltered, and yours already.',
  },
  {
    key: 'meadow', name: 'The Meadow', base: 1.03, cells: 1.0,
    cycleSec: 1200, daylight: 0.55, wet: 0.22, storm: 0.08,
    climate: { fert: 0.5 },
    blurb: 'Good ground, freely given. Enjoy it while it lasts.',
  },
  {
    key: 'riverbank', name: 'Riverbank', base: 1.5, cells: 1.0,
    cycleSec: 1200, daylight: 0.50, wet: 0.55, storm: 0.18,
    climate: { water: 0.7, fert: 0.15, temp: 0.35 },
    blurb: 'Warm, wet ground with a low ceiling. Bring something that likes its feet wet.',
  },
  {
    key: 'chalk', name: 'Chalk Hill', base: 5.05, cells: 1.0,
    cycleSec: 1440, daylight: 0.65, wet: 0.15, storm: 0.05,
    climate: { fert: -0.7, light: 0.25, water: -0.2 },
    blurb: 'Thin white soil over rock, under an open sky. Young grass is worth nothing here — patience is the only answer.',
  },
  {
    key: 'moor', name: 'The Moor', base: 6.35, cells: 1.1,
    cycleSec: 1800, daylight: 0.35, wet: 0.45, storm: 0.30,
    climate: { temp: -0.65, wind: 0.6, light: -0.15 },
    blurb: 'Long cold nights and a wind that will not let seed settle.',
  },
  {
    key: 'dust', name: 'Dust Plain', base: 7.7, cells: 1.15,
    cycleSec: 1800, daylight: 0.72, wet: 0.06, storm: 0.02,
    climate: { water: -0.8, fert: 0.35, light: 0.5, temp: 0.3 },
    blurb: 'Mineral-rich and almost rainless. Barely grows; pays enormously.',
  },
  {
    key: 'exclusion', name: 'Exclusion Zone', base: 19.9, cells: 1.1,
    cycleSec: 1200, daylight: 0.55, wet: 0.30, storm: 0.10,
    climate: { rad: 0.8, fert: 0.45, wind: -0.40 },
    blurb: 'Left alone for decades, and the ground came back on its own — grown up enough to break the wind. Little will set seed here, and one thing loves it.',
  },
  {
    key: 'orbital', name: 'Orbital Farm', base: 29.5, cells: 0.8,
    cycleSec: 180, daylight: 0.50, wet: 0, storm: 0,
    climate: { fert: -0.85, grav: -0.7, light: 0.4, atm: -0.9 },
    blurb: 'Sixteen sunrises a day. Nothing to root in, and no ceiling to speak of.',
  },
  {
    key: 'mars', name: 'Mars', base: 20, cells: 1.25,
    cycleSec: 2400, daylight: 0.50, wet: 0, storm: 0,
    climate: { atm: -0.65, temp: -0.8, light: -0.6, fert: 0.5, grav: -0.4 },
    blurb: 'Iron-red, airless, and cold. Nothing here has ever grown, and almost nothing will.',
  },
]

export const PLOT_BY_KEY = Object.fromEntries(PLOTS.map((p, i) => [p.key, i]))
export const landCost = (owned) => Math.floor(3200 * Math.pow(2.05, owned - 1))
