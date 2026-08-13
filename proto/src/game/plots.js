// ─── The nine plots ──────────────────────────────────────────────────────────
// Finite and authored, not a formula. Backyard → hostile Earth → orbit.
// Mars is cut from the first version (§41); its design notes stay in the GDD.
// (GDD §18.2)
//
// ─── Climate axes (§21, §24) ─────────────────────────────────────────────────
// A plot is NOT a problem with a correct answer. It is a PLACE, and its climate
// is FIXED. There is no kit to install and no species that will change it: you
// bring grass that suits the ground, or you bring grass that does not.
//
// Every axis is a FLAG: −1, 0 or +1. A plot is cold or it is not; a species
// wants cold or it does not. Decimal severities were doing no work a player
// could see — nothing moves a climate any more, so there was no gradient left
// to express — and their removal makes a plot's hostility read as a simple
// count: the Backyard has NO condition at all, and Tiangong has three. (§29, §32)
//
// DEGREE now lives entirely in `hardiness`, per species. The axis says WHICH
// conditions a plant wants; hardiness says how much it minds being wrong.
//
// Each direction bends DIFFERENT stats, which is the load-bearing idea carried
// over from §18.1:
//     growth ↓ punishes slow species   ·  cap ↓ punishes back-loaded ones
//     ready  ↓ punishes fast lapping   ·  seed ↓ punishes your expansion
//
// A species reads an axis RELATIVE TO ITS OWN PREFERENCE. The offset that
// drives every penalty is `plotFlag − speciesFlag`, so a cold-adapted grass
// standing in the cold sees an offset of zero and takes no penalty at all.
// Tolerance, dependency and the old hand-marked lists all fall out of this one
// rule instead of being authored per species. (§21.2)

export const AXES = {
  temp:  { name:'Temperature', neg:'Cold',      pos:'Heat'        },
  water: { name:'Water',       neg:'Arid',      pos:'Waterlogged' },
  fert:  { name:'Fertility',   neg:'Barren',    pos:'Rich'        },
  wind:  { name:'Exposure',    neg:'Sheltered', pos:'Windswept'   },
  rad:   { name:'Radiation',   neg:'Shielded',  pos:'Irradiated'  },
  grav:  { name:'Gravity',     neg:'Low',       pos:'High'        },
}
export const AXIS_KEYS = Object.keys(AXES)

// x is the SIGNED offset from what the species wants. x<0 means the ground sits
// on the negative side of that species' preference, x>0 the positive side.
export const AXIS_MODS = {
  temp:  (x) => (x < 0 ? { growth: 1 + 0.62 * x }
                       : { growth: 1 + 0.30 * x, value: 1 - 0.42 * x }),
  water: (x) => (x < 0 ? { growth: 1 + 0.72 * x, cap: 1 - 0.25 * x }
                       : { cap:    1 - 0.55 * x }),
  rad:   (x) => (x < 0 ? { seed:   1 - 0.30 * x }
                       : { seed:   1 - 0.85 * x, value: 1 - 0.40 * x }),
}

// ─── Fertility is not a preference, it is a QUALITY (§34.1) ──────────────────
// Every other axis is two-sided: a plant genuinely wants cold or wants heat, and
// neither end is better. Fertility is not like that. ALL grass would rather have
// good soil. A plant that copes on thin ground is exhibiting TOLERANCE, not a
// preference — nothing thrives in barren soil that would sulk in rich, and the
// old model claimed exactly that, penalising a chalk grass for being moved
// somewhere better.
//
// So fert left the preference table above and works one way only:
//   rich ground   pays everyone, no exceptions and no way to want otherwise
//   barren ground is slow for everyone EXCEPT the species that tolerate it
// A species writing `fert: -1` is therefore declaring a TOLERANCE. It is never
// punished on rich soil for holding it, and it still collects the rich bonus
// there like anything else.
//
// This is also the one honest "this ground is better" dial left in the game
// after §33.1 deleted the base multiplier — and it is motivated, which the
// multiplier never was: fertile places pay more because they are fertile.
// WIND IS THE SAME SHAPE OF THING (§35.2). Nothing enjoys being blown about;
// wind strips seed, and a grass that copes is tolerating it. As a preference it
// was actually INVERTED — measured, a wind-loving grass collected 1.12x seed on
// ordinary ground and only 1.00x on the windy plot, so preferring a condition
// meant being punished everywhere else rather than rewarded where it held.
// `wind: 1` on a species now reads as "tolerates wind". Sheltered is gone: a
// plot that is not windy is simply normal.
// ─── Gravity is a quality too, and atmosphere is gone (§43) ──────────────────
// Both axes existed to describe ONE plot once Mars was cut, and both were held
// by the same two species with identical vectors — two whole axes for one place.
//
// ATMOSPHERE is deleted. Nothing can prefer thin air: it is CO2 partial
// pressure, and less of it is worse for every plant that has ever lived. Alpine
// species tolerate altitude through adaptation; none of them thrive on it and
// sulk in thick air. As a preference it was claiming something impossible, and
// as a quality it would only ever have described Tiangong, so it earns nothing.
//
// GRAVITY converts instead of deleting, because unlike thin air it genuinely
// does something a plant can be built around. The physics cuts BOTH ways and so
// does the rule, which is what stops it being just another penalty:
//
//   less load to fight        →  the grass grows TALLER, so a patch is worth more
//   roots lose their down     →  water will not drain, so it grows SLOWER
//
// A first pass made low gravity a flat penalty on the reasoning that
// microgravity harms plants — true, but it left Tiangong as barren-plus-low-g
// with no preference to thrive on, a pure-penalty plot. Measured, its best crop
// fell to 0.129/cell against the Backyard's 0.159: the ENDGAME plot paying worse
// than the tutorial one. Two-sided fixes that and earns the axis its keep.
//
// A second pass put the downside on SEED, which was wrong for a different
// reason: wind already costs seed, and two qualities bending the same stat is
// the duplication that got the light axis deleted. GROWTH is the only stat no
// quality touches — and it is the best-documented real problem up there, since
// roots without gravity cannot tell which way is down and the water around them
// will not drain, so the root zone goes hypoxic and uptake crawls.
//
// `grav: -1` on a species reads as "built for microgravity" — it barely feels
// the slowdown. Everyone gets the height.
export const LOWG_VALUE     = 0.40   // low gravity makes everything taller
export const LOWG_GROWTH    = 0.45   // and everything slower to get there
export const LOWG_TOLERATED = 0.12   // how much slower, if you are built for it

export const WINDY_SEED      = 0.55   // a windy plot costs everyone this much seed
export const WINDY_TOLERATED = 0.15   // what it still costs if you tolerate it

// ─── Light left the climate entirely (§35.1) ─────────────────────────────────
// Dim and Blazing were about INTENSITY and bent growth and value, while a
// separate `daylight` fraction decided how much of the cycle was day. Two light
// numbers, unconnected, and only one of them visible: low orbit read
// "Blazing" on a 50% day and Svalbard read "Dim" on a 25% day.
//
// Now there is one. A species may prefer to grow BY DAY or BY NIGHT, and it
// banks full seconds in its own phase and only OFF_PHASE seconds in the other.
// The plot's daylight fraction is therefore the whole story — 72% in the Sinai,
// 25% on Svalbard — and the light flag is deleted from every plot.
//
// It does NOT force the prime: a grass may grow by day and prime after dark,
// which means leaving it standing through the light and cutting it in the dark.
export const OFF_PHASE = 0.55  // growth rate outside a species' preferred phase (§36.2)
// NORMALISED against an even day, or a light preference would be a pure penalty:
// unnormalised, a day-grower and a night-grower both banked 0.65 on a 50/50 plot
// while a species with no preference banked 1.00, so Sunwheat was strictly worse
// than Ryegrass everywhere. At daylight 0.5 a preference is now exactly neutral;
// it pays above that in its own phase and costs below it. (§35.1)
export const PHASE_NORM = 1 / (0.5 + 0.5 * OFF_PHASE)

export const RICH_VALUE  = 0.35   // rich soil pays everyone this much more
export const BARREN_SLOW = 0.45   // barren soil costs this, unless tolerated
export const BARREN_TOLERATED = 0.10   // what it still costs if you do tolerate it

// Being adapted to an EXTREME and standing in it pays a premium. A species that
// prefers temperate (want ≈ 0) never earns this anywhere — which is exactly
// what makes Ryegrass the control. (§21.3)
export const THRIVE = 0.55
export const THRIVE_WIDTH = 0.6   // how far off-target the premium survives

// There is no soil whitelist any more: anything may be sown anywhere. What
// stops you planting Rainreed in orbit is that badly-mismatched grass CREEPS —
// total climate misfit stretches maturity AND thins the crop, so the wrong
// plant in the wrong place takes forever and pays little, without ever being
// forbidden. These two carry the whole weight the hard gate used to. (§21.5)
export const MISFIT_GROWTH = 3.4
export const MISFIT_VALUE  = 2.2

// How hard a mismatched flag bites (§29). 1.0 means wanting a condition the
// ground lacks is as bad as the ground having its opposite — which crushes any
// species that matches a plot only partly. Below ~0.6 it stops mattering and
// vacuum grasses drift onto Earth. This is the single dial that decides how
// many species are live on each plot.
export const MISMATCH = 0.55

// ─── There is no base multiplier any more (§33.1) ────────────────────────────
// Each plot used to carry a flat income multiplier climbing 1.0 → 56.8, and
// after §32 removed the ladders hidden in species values and in thriving, it was
// the ONLY income ladder left. It was also the least motivated thing in the
// game: nothing in the fiction explains why the same work pays fifty-seven times
// more on Mars, and it drove per-cut values to 13,656 coins, which is not a
// number a game about mowing a lawn should ever print.
//
// ─── AND EVERY PLOT IS NOW THE SAME SIZE (§38) ───────────────────────────────
// §33.4 made `cells` the replacement ladder — area buys machine slots, so a
// bigger place is somewhere you can work harder. It worked, but it cost the
// thing it was drawn on: the field is scaled to fit one viewport, so Mars at
// 8.5 was a 391×219 grid drawn in the same box as the Backyard's 90×50 and its
// cells rendered about a quarter the size. The later the plot, the mushier it
// looked, which is backwards.
//
// Every plot is 1.0 now, ~10,000 cells on a 134×75 grid, and a cell draws at
// exactly the same size everywhere.
//
// LAND STILL BUYS INCOME, just linearly instead of by area: nine equal plots
// are nine independent fields regrowing at once, so owning N of them is N times
// the ceiling and N times the machine slots. That is a gentler curve than area
// gave, so `landCost` was re-derived to match it (see below) — a steep price on
// a plot that adds the same income as the last one is just a wall.
export const PLOTS = [
  {
    key: 'backyard', name: 'Backyard', country: 'England', cells: 1.0,
    cycleSec: 960, daylight: 0.55, wet: 0.18, storm: 0.05,
    // ORDINARY GROUND — no flags at all, and it is the only plot like that.
    // It used to be `wind: -1`, which made the tutorial plot the EASIEST in the
    // game to match perfectly: one flag, so anything wanting exactly shelter
    // scored a flawless fit and collected the thriving premium on turn one.
    // Three species did, two of them Epic. Under boolean flags, hostility is a
    // count, and a count of one is not a mild climate — it is a narrow lock
    // with a cheap key. Zero is the mild climate. (§32)
    climate: {},
    blurb: 'Where it starts. Small, plain, and yours already.',
  },
  {
    key: 'normandy', name: 'Normandy', country: 'France', cells: 1.0,
    cycleSec: 1200, daylight: 0.55, wet: 0.22, storm: 0.08,
    climate: { fert: 1 },
    blurb: 'Deep pasture and hedgerow, mild and damp, worked for a thousand years. Freely given — enjoy it while it lasts.',
  },
  {
    key: 'everglades', name: 'Everglades', country: 'United States', cells: 1.0,
    cycleSec: 1200, daylight: 0.50, wet: 0.55, storm: 0.18,
    climate: { water: 1, temp: 1 },
    blurb: 'A river of grass a hundred miles wide and a foot deep. It rains more than half the time and thunders through a fifth of it.',
  },
  {
    key: 'nullarbor', name: 'Nullarbor', country: 'Australia', cells: 1.0,
    cycleSec: 1440, daylight: 0.65, wet: 0.15, storm: 0.05,
    // Needs one real PREFERENCE, or nothing can belong here: fert and wind are
    // both qualities now (§34.1, §35.2), so without this the Nullarbor had no
    // climate at all and Duskbloom — its own specialist — was left with no
    // marks and therefore no penalty anywhere, topping the Backyard. (§35.4)
    climate: { temp: 1, fert: -1, wind: 1 },
    blurb: 'Latin for no trees, and it means it. Limestone to the horizon, barely a finger of soil over the rock, and nothing anywhere to break the wind.',
  },
  {
    // SNOW, and the counterweight to the Nullarbor (§33.3). These two used to be
    // the Moor and Chalk Hill, and both were WINDSWEPT — the same headline
    // condition on two plots one step apart, which is why they read as the same
    // place twice. Svalbard trades wind for DIM: at 78°N the sun barely clears
    // the horizon, so the light is the hostile thing, not the exposure.
    key: 'svalbard', name: 'Svalbard', country: 'Norway', cells: 1.0,
    cycleSec: 1800, daylight: 0.25, wet: 0.50, storm: 0.35,
    climate: { temp: -1, water: 1 },
    blurb: 'Seventy-eight degrees north. The sun barely clears the horizon, the snow never fully goes, and a third of the year is weather.',
  },
  {
    // Rich → BARREN (§33.2). A dust plain that is fertile is a contradiction the
    // blurb had to argue its way around; sand and scoured rock are barren, and
    // saying so costs nothing and reads instantly.
    key: 'sinai', name: 'Sinai', country: 'Egypt', cells: 1.0,
    cycleSec: 1800, daylight: 0.72, wet: 0.06, storm: 0.02,
    climate: { water: -1, fert: -1, temp: 1 },
    blurb: 'Sand, scoured rock and seventy-two per cent daylight. It rains six days in a hundred.',
  },
  {
    key: 'chernobyl', name: 'Chernobyl', country: 'Ukraine', cells: 1.0,
    cycleSec: 1200, daylight: 0.55, wet: 0.30, storm: 0.10,
    climate: { rad: 1, fert: 1 },
    blurb: 'Left alone for forty years, and the forest came back on its own — grown tall enough to break the wind. Little will set seed here, and two things love it.',
  },
  {
    key: 'orbit', name: 'Tiangong', country: 'China · 400 km up', cells: 1.0,
    cycleSec: 180, daylight: 0.50, wet: 0, storm: 0,
    climate: { fert: 1, grav: -1 },
    // THE ONLY PLOT WHOSE TEMPERATURE MOVES (§46). In low orbit the sunlit face
    // runs to about +120°C and the shadowed one to −100°C, and Tiangong crosses
    // that line every ninety minutes. It is the one true thermal fact about the
    // place — "space is cold" is not; vacuum has no temperature, and a station's
    // real problem is SHEDDING heat, which is what the radiator panels are for.
    // A farm module is the one place you would let it swing, because active
    // control is a power cost and passive is free.
    //
    // It is deliberately NOT a `climate.temp` flag. That would make the plot's
    // temperature live in `axisPos`, which `fit` and `plotMods` read per cell
    // behind §33.5's memo — so it would strand Stalwart and Halflight at home
    // (they name only `grav`, exactly as Ashgrass and Caesia name only `rad`),
    // and it would invalidate the cache that stopped the browser stalling. This
    // flag is read ONLY by `conditions()`, which already recomputes every tick,
    // so it reaches the prime atoms and nothing else.
    tempCycles: true,
    // NO SKY AT ALL (§51). `wet: 0` used to be the way to say this, but a plot
    // with no rain still counted as CLEAR — which made `clear` a permanently
    // open window up here, the same inert-atom fault §45.3 found on Reveille.
    // A sealed station has no weather to be clear OF, so weather atoms simply
    // cannot fire: not clear, not rain, not storm.
    airless: true,
    blurb: 'A laboratory three hundred and ninety kilometres up, sixteen sunrises a day. Every root sits in engineered solution — the richest ground you will ever farm. The sunlit face bakes and the shadowed one freezes, ninety minutes apart, and nothing up here is allowed to mind.',
  },
]

export const PLOT_BY_KEY = Object.fromEntries(PLOTS.map((p, i) => [p.key, i]))

// WATER FALLING ONTO COLD GROUND IS SNOW (§51). The simulation has one wet axis
// and one storm axis, which is right — snow and rain are the same event to the
// grass, and splitting them would double the weather system to say one thing.
// What differs is what you SEE, so the difference lives here, in the name.
//
// Svalbard is cold and half of it is weather; calling that "rain" was the last
// place the plots said something the fiction did not. Stormgrass's own role text
// has called it a blizzard since §34.2 while the HUD said Storm.
export const weatherName = (p, w) => {
  if (!p || p.airless) return 'none'
  const cold = (p.climate?.temp ?? 0) < 0
  if (w === 'storm') return cold ? 'blizzard' : 'storm'
  if (w === 'rain')  return cold ? 'snow' : 'rain'
  return w
}

// Climate readout — non-zero axes in AXIS_KEYS order, labels from AXES poles.
// Mild (every |v| < threshold) is a real state, not a blank. Pole words that
// do not name the quality (Low / High) take the axis name. Temp +pos is Hot
// so it pairs with Cold; AXES.pos 'Heat' is the species-side noun.
const CLIMATE_AXIS_MIN = 0.25
const POLE_NEEDS_AXIS = new Set(['Low', 'High'])

// Lucide export names as strings — Hud maps these. Weather owns cloud/sun/
// Snowflake; climate never uses those glyphs. Unused poles (Sheltered,
// Shielded, High gravity) still return a part so a future plot does not
// crash; they have no designed glyph yet.
const CLIMATE_ICON = {
  Temperate:     'Thermometer',
  Cold:          'ThermometerSnowflake',
  Hot:           'ThermometerSun',
  Arid:          'DropletOff',
  Waterlogged:   'Droplets',
  Rich:          'Sprout',
  Barren:        'ZodiacAquarius',
  Windswept:     'Wind',
  Irradiated:    'Radiation',
  'Low gravity': 'Feather',
}

export function climateStrip(p) {
  const c = p?.climate || {}
  const parts = []
  for (const axis of AXIS_KEYS) {
    const value = c[axis] ?? 0
    if (Math.abs(value) < CLIMATE_AXIS_MIN) continue
    const def = AXES[axis]
    let label = value < 0 ? def.neg : def.pos
    if (axis === 'temp' && value > 0) label = 'Hot'
    if (POLE_NEEDS_AXIS.has(label)) label = `${label} ${def.name.toLowerCase()}`
    parts.push({ axis, label, value, icon: CLIMATE_ICON[label] ?? null })
  }
  if (parts.length === 0) {
    return [{ axis: null, label: 'Temperate', value: 0, icon: CLIMATE_ICON.Temperate }]
  }
  return parts
}

// Fireflies need warmth, moisture, and shelter from wind — the same climate
// axes the plot already carries (§21). Chance (does tonight have any) and
// density (how many) both fall out of that product, so this is not a per-plot
// table. Vacuum cannot host an insect: exclude on `p.airless`, the same
// predicate weatherName uses, not on the plot key.
function axisLerp(v, atNeg, atZero, atPos) {
  const x = v ?? 0
  if (x <= 0) return atNeg + (atZero - atNeg) * (x + 1)
  return atZero + (atPos - atZero) * x
}

export function fireflyHabitat(p) {
  if (!p || p.airless) {
    return { chance: 0, density: 0, warmth: 0, moisture: 0, shelter: 0 }
  }
  const c = p.climate || {}
  const warmth   = axisLerp(c.temp  ?? 0, 0.0, 0.7, 1.0)
  const moisture = axisLerp(c.water ?? 0, 0.0, 0.8, 1.0)
  const shelter  = axisLerp(c.wind  ?? 0, 1.0, 1.0, 0.2)
  const chance   = warmth * moisture * shelter
  // Same product, squared: Everglades (1.0) keeps the swarm; temperate 0.56
  // nights stay a handful; Nullarbor's rare 0.16 night is a few specks.
  const density  = chance * chance
  return { chance, density, warmth, moisture, shelter }
}

export function fireflyDayNumber(p, tMs) {
  const cycle = p?.cycleSec || 1
  return Math.floor((tMs || 0) / 1000 / cycle)
}

export function fireflyNightOn(p, dayNumber) {
  const { chance } = fireflyHabitat(p)
  if (chance <= 0) return false
  if (chance >= 1) return true
  // Deterministic per plot-night so save/reload mid-evening cannot flip.
  let h = 2166136261
  const s = `${p.key}:${dayNumber | 0}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) / 4294967296) < chance
}
// Land is the MINORITY sink — it raises a ceiling that machines then cost real
// money to fill, so pricing it as the main purchase would double-charge for the
// same income.
//
// The growth rate dropped from 1.95 to 1.45 with §38. Under area-scaling each
// plot was bigger than the last and could carry a steeply rising price; equal
// plots each add the SAME income, so a steep curve would mean every plot paying
// back worse than the one before, forever. 1.45 still slows expansion down —
// upgrades and mastery are what outrun it — without making the ninth plot a wall.
export const landCost = (owned) => Math.floor(20000 * Math.pow(1.45, owned - 1))
