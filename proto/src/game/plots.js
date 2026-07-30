// ─── The nine plots ──────────────────────────────────────────────────────────
// Finite and authored, not a formula. Backyard → hostile Earth → orbit → Mars,
// ending on the greening. (GDD §18.2)
//
// ─── Climate axes (§21) ──────────────────────────────────────────────────────
// A plot is NOT a problem with a correct answer. It is a CLIMATE. There is no
// such thing as an unsolved plot, so there is nothing to "fix".
//
// Every axis is signed and runs −1 … +1 through a temperate 0. A counter does
// not repair a plot, it SLIDES it along an axis. Heating the Moor does not undo
// cold — it makes the Moor warm, so the frost grass that thrived there stops
// thriving and heat-lovers move in. Both are valid ways to farm the Moor.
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
  temp:  { name:'Temperature', neg:'Cold',      pos:'Heat',        down:'shade',     up:'heating'    },
  water: { name:'Water',       neg:'Arid',      pos:'Waterlogged', down:'drainage',  up:'irrigation' },
  fert:  { name:'Fertility',   neg:'Barren',    pos:'Rich',        down:null,        up:'compost'    },
  light: { name:'Light',       neg:'Dim',       pos:'Blazing',     down:'netting',   up:'lamps'      },
  wind:  { name:'Exposure',    neg:'Sheltered', pos:'Windswept',   down:'windbreak', up:null         },
  rad:   { name:'Radiation',   neg:'Shielded',  pos:'Irradiated',  down:'shielding', up:null         },
  grav:  { name:'Gravity',     neg:'Low',       pos:'High',        down:null,        up:'ballast'    },
  atm:   { name:'Atmosphere',  neg:'Thin',      pos:'Dense',       down:null,        up:'dome'       },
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

// Counters install PER PLOT, in tiers — a spending dial, not a yes/no.
export const COUNTER_TIERS = [0, 0.45, 0.72, 0.90]
export const COUNTERS = {
  heating:    { name:'Heating',       axis:'temp',  dir:+1, tiers:['Cloche','Heated soil','Greenhouse'] },
  shade:      { name:'Shade',         axis:'temp',  dir:-1, tiers:['Netting','Canopy','Louvred roof'] },
  irrigation: { name:'Irrigation',    axis:'water', dir:+1, tiers:['Standpipe','Sprinklers','Drip lines'] },
  drainage:   { name:'Drainage',      axis:'water', dir:-1, tiers:['Ditches','Raised beds','Tile drains'] },
  compost:    { name:'Compost',       axis:'fert',  dir:+1, tiers:['Muck heap','Compost run','Deep beds'] },
  lamps:      { name:'Lamps',         axis:'light', dir:+1, tiers:['Work lamps','Grow lights','Full spectrum'] },
  netting:    { name:'Sun netting',   axis:'light', dir:-1, tiers:['Mesh','Shade cloth','Blackout'] },
  windbreak:  { name:'Windbreak',     axis:'wind',  dir:-1, tiers:['Hurdles','Hedgerow','Shelter belt'] },
  shielding:  { name:'Shielding',     axis:'rad',   dir:-1, tiers:['Lead sheet','Berms','Sarcophagus'] },
  ballast:    { name:'Ballast',       axis:'grav',  dir:+1, tiers:['Weighted beds','Spin floor','Full rotation'] },
  dome:       { name:'Pressure dome', axis:'atm',   dir:+1, tiers:['Cold frame','Pressure tent','Full dome'] },
}

// EVERY piece of climate kit installs on EVERY plot. Heating is not "the
// answer to the Moor" — it is a thing you can put on any ground, including
// ground that is already warm. A plot is a starting climate, not a puzzle with
// a matching key. (§21.8)
//
// REACH is how far kit can drive an axis from wherever it starts. Full kit
// lands you around ±0.45, short of the ±0.65–0.9 that native extremes reach —
// so a heated Backyard is a mild warm plot and never a Dust Plain. That gap is
// what stops every plot being terraformed into one globally best climate.
export const REACH = 0.5

// A plot's base multiplier is partly EARNED BY ITS CLIMATE. Mars pays ×20
// because it is Mars; flatten it to a temperate field and you keep only
// BASE_FLOOR of that. Without this, terraforming is strictly dominant — you
// would neutralise every plot and grow one common everywhere at ×20, which is
// the convergence failure the model has to prevent. (§21.4)
export const BASE_FLOOR = 0.70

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
    climate: {},
    blurb: 'Where it starts. Small, and yours already.',
  },
  {
    key: 'meadow', name: 'The Meadow', base: 1.19, cells: 1.0,
    cycleSec: 1200, daylight: 0.55, wet: 0.22, storm: 0.08,
    climate: { fert: 0.5 },
    blurb: 'Good ground, freely given. Enjoy it while it lasts.',
  },
  {
    key: 'riverbank', name: 'Riverbank', base: 1.25, cells: 1.0,
    cycleSec: 1200, daylight: 0.50, wet: 0.55, storm: 0.18,
    climate: { water: 0.7, fert: 0.15 },
    blurb: 'Wet ground with a low ceiling. Grow something that likes it, or drain it and grow something that does not.',
  },
  {
    key: 'chalk', name: 'Chalk Hill', base: 6.6, cells: 1.0,
    cycleSec: 1440, daylight: 0.65, wet: 0.15, storm: 0.05,
    climate: { fert: -0.7, light: 0.25, water: -0.2 },
    blurb: 'Thin white soil over rock, under an open sky. Young grass is worth nothing here — wait for it, or feed the ground.',
  },
  {
    key: 'moor', name: 'The Moor', base: 4.9, cells: 1.1,
    cycleSec: 1800, daylight: 0.35, wet: 0.45, storm: 0.30,
    climate: { temp: -0.65, wind: 0.6, light: -0.15 },
    blurb: 'Long cold nights and a wind that will not let seed settle.',
  },
  {
    key: 'dust', name: 'Dust Plain', base: 5.21, cells: 1.15,
    cycleSec: 1800, daylight: 0.72, wet: 0.06, storm: 0.02,
    climate: { water: -0.8, fert: 0.35, light: 0.5, temp: 0.3 },
    blurb: 'Mineral-rich and almost rainless. Barely grows; pays enormously.',
  },
  {
    key: 'exclusion', name: 'Exclusion Zone', base: 8.9, cells: 1.1,
    cycleSec: 1200, daylight: 0.55, wet: 0.30, storm: 0.10,
    climate: { rad: 0.8, fert: 0.45 },
    blurb: 'Left alone for decades, and the ground came back on its own. Little will set seed here.',
  },
  {
    key: 'orbital', name: 'Orbital Farm', base: 34.5, cells: 0.8,
    cycleSec: 180, daylight: 0.50, wet: 0, storm: 0,
    climate: { fert: -0.85, grav: -0.7, light: 0.4, atm: -0.9 },
    blurb: 'Sixteen sunrises a day. Nothing to root in, and no ceiling to speak of.',
  },
  {
    key: 'mars', name: 'Mars', base: 20, cells: 1.25,
    cycleSec: 2400, daylight: 0.50, wet: 0, storm: 0,
    climate: { atm: -0.65, temp: -0.8, light: -0.6, fert: 0.5, grav: -0.4 },
    blurb: 'Iron-red, airless, and cold. Grow enough Pioneer and it will not stay that way.',
  },
]

export const PLOT_BY_KEY = Object.fromEntries(PLOTS.map((p, i) => [p.key, i]))
export const landCost = (owned) => Math.floor(3200 * Math.pow(2.05, owned - 1))
export const counterCost = (plotIdx, tier) =>
  Math.floor(900 * Math.pow(1.9, plotIdx * 0.5) * Math.pow(3.1, tier))
