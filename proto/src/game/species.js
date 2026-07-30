// ─── The roster ──────────────────────────────────────────────────────────────
// Twenty-seven species across four rarity brackets. Rarity IS the bracket, not a
// second ladder beside one. Common→Legendary is instantly readable in a way
// bespoke tier names are not. (GDD §16.1)
//
// Every species carries TWO rules, following Terraria's herbs (§19.1):
//   climate — where it GROWS WELL. Not a gate: anything may be sown anywhere,
//             but grass far from the climate it wants creeps along and pays
//             little. The old per-plot whitelist is gone; ground you have
//             terraformed genuinely opens up to whatever now suits it. (§21.5)
//   prime   — when it is worth taking. Multiplies value, and is the only time
//             it sheds seed.
//
// NAMING IS A SIGNAL: a plain name means plain grass with no condition; an
// evocative name means it has a trick. The player reads that before any text.
//
//   growT           seconds from cut to fully grown (before Richer Soil)
//   value           coins when fully grown (before plot and upgrade mults)
//   shape           HOW HARD IT IS TO CUT EARLY, ≥1. Value accrues as
//                   (elapsed/growT)^shape, so 1.0 is forgiving — the same coins
//                   per second whenever you cut, which is what machines want —
//                   and 2.6 is worth almost nothing until nearly grown, so it
//                   pays only if you match your lap to it. Peak rate is
//                   value/growT at every shape; shape is purely what you lose
//                   by arriving early. (§21.14)
//   seedYield       multiplier on seed drop chance. >1 self-sustaining.
//   prime           null, or a condition key from PRIMES below
//   climate         where on each signed axis this species WANTS to be. Every
//                   penalty is measured as plotPosition − this, so a species
//                   standing in the climate it prefers takes none at all. An
//                   unlisted axis means it wants temperate (0). Preferring an
//                   extreme AND standing in it also pays a thriving premium —
//                   which is why Ryegrass, preferring nothing, is the control.
//                   This one field replaced `tolerates`, `needs` and
//                   `dependency`: all three now fall out of it. (§21.2)
//   hardiness       how sharply it feels being off its preference. It RISES
//                   with rarity: Wild (0.15) barely notices where it is, while
//                   Pioneer (1.75) is dreadful anywhere but Mars. That fussiness
//                   is what earns a Legendary its ceiling — without it, the
//                   endgame species is simply the best plant on every plot.
//   alters          axis this species drags as it grows, e.g. { fert: +1 }
//                   (§18.4 — Clover enriches, Caesia decontaminates, Pioneer
//                   thickens the air)
//   source          'start' | { buy: cost } | { discover: … }

// UI-only palette. Cards, borders, dots — never grass. (§16.2)
export const RARITIES = [
  { key: 'common',    name: 'Common',    css: '#5fbf6a' },
  { key: 'rare',      name: 'Rare',      css: '#4d94e8' },
  { key: 'epic',      name: 'Epic',      css: '#a874e0' },
  { key: 'legendary', name: 'Legendary', css: '#e8b23c' },
]

// Prime conditions, evaluated against a plot's own clock and weather (§19.4).
//
// `test` returns a STRENGTH in 0..1, not a boolean (§21.1). Conditions the
// player cannot buy their way out of — time of day, weather — stay binary.
// The two that read a climate axis ramp instead, because that axis is a
// spending dial: a threshold there means an upgrade can silently delete a
// species, which is the one outcome §4.9 forbids.
//
// THE PAYOFF IS PRICED OFF THE WINDOW, PER PLOT (§21.13). `open` returns how
// much of the time the condition actually holds on a given plot, and the
// multiplier is derived from it: an easy window pays a little, a rare one pays
// a lot, and every window averages the same wherever it is planted.
//
// Pricing GLOBALLY was not enough. A window is supplied by the very plot its
// species was built for — Stormgrass primes on thunderstorms and lives on the
// Moor, which storms 32% of the time against the 11% its price assumed, so it
// collected ×2.72 where ×1.60 was intended. Weather- and temperature-gated
// species all drifted that way while clock-gated ones landed on their price.
// That is the `always` bug one layer down: not permanently open, merely far
// more open than paid for. Pricing per plot closes it for good, including for
// species added later.
//
// What per-plot pricing costs: §19.4's "Moonfescue is superb on the Moor
// because its nights run long" no longer shows up as more income. It shows up
// as more OPPORTUNITY — on the Moor you can cut it through most of a session,
// on the Dust Plain you get a narrow scramble for the same total.
const WINDOW_VALUE = 0.6      // every window averages ×1.6 on its own plot
const MIN_OPEN = 0.02

export const PRIMES = {
  day:       { label: 'Daylight',          open: (p) => p.daylight,
               test: (c) => (c.isDay ? 1 : 0) },
  night:     { label: 'Night',             open: (p) => 1 - p.daylight,
               test: (c) => (c.isDay ? 0 : 1) },
  dusk:      { label: 'Dusk',              open: (p, tw) => Math.min(1, 2 * tw),
               test: (c) => (c.isDusk ? 1 : 0) },
  dawn:      { label: 'Dawn',              open: (p, tw) => Math.min(1, 2 * tw),
               test: (c) => (c.isDawn ? 1 : 0) },
  rain:      { label: 'Rain',              open: (p) => p.wet,
               test: (c) => (c.weather !== 'clear' ? 1 : 0) },
  storm:     { label: 'Thunderstorms',     open: (p) => p.storm,
               test: (c) => (c.weather === 'storm' ? 1 : 0) },
  clearDay:  { label: 'Clear daylight',    open: (p) => p.daylight * (1 - p.wet),
               test: (c) => (c.isDay && c.weather === 'clear' ? 1 : 0) },
  coldNight: { label: 'Clear cold nights', open: (p, tw, cold) => (1 - p.daylight) * (1 - p.wet) * cold,
               test: (c) => (!c.isDay && c.weather === 'clear' ? c.coldness : 0) },
}

// The ceiling any window can reach, for UI copy and sanity clamps.
export const PRIME_MAX = 7
export const primePrice = (open) =>
  Math.min(PRIME_MAX, 1 + WINDOW_VALUE / Math.max(MIN_OPEN, open))

// Grass out of its prime still sets *some* seed — just far less. A hard zero
// made every off-window harvest feel wasted, which punishes exactly the casual
// player pillar 2 protects; a trickle keeps the window a strong reason to show
// up without making the rest of the day worthless.
export const OFF_PRIME_SEED = 0.12

export const SPECIES = [
  // ── Plain grass. No conditions, grows anywhere, the dependable spine.
  {
    key: 'wild', name: 'Wild', rarity: 0, mapHue: 68, blurb: 'Whatever creeps back on its own.',
    growT: 25, value: 0.5, seedCost: 0,
    shape: 1.4, seedYield: 1, prime: null,
    climate: {}, hardiness: 0.15, source: 'start',
    role: 'A trickle, not a living. There so you can never be stuck.',
  },
  {
    key: 'fescue', name: 'Fescue', rarity: 0, mapHue: 88, blurb: 'Quick, cheap, unfussy.',
    growT: 35, value: 4, seedCost: 0.3,
    shape: 1.4, seedYield: 1, prime: null,
    climate: { temp: -0.30 }, hardiness: 0.65, source: 'start',
    role: 'The workhorse. Suits a tight lap and a thin wallet, and shrugs off a chill.',
  },
  {
    key: 'timothy', name: 'Timothy', rarity: 0, mapHue: 104, blurb: 'Runs to seed readily.',
    growT: 50, value: 5, seedCost: 0.5,
    shape: 1.4, seedYield: 2.6, prime: null,
    climate: { wind: 0.50 }, hardiness: 0.80, source: { buy: 1200 },
    role: 'Drops far more seed than it costs. Infrastructure — plant it to fund planting.',
  },
  {
    key: 'rye', name: 'Ryegrass', rarity: 0, mapHue: 118, blurb: 'Dependable in every respect.',
    growT: 60, value: 8, seedCost: 0.9,
    shape: 1.4, seedYield: 1, prime: null,
    climate: {}, hardiness: 1.00, source: { buy: 4000 },
    role: 'No gimmick at all — the baseline everything else is judged against.',
  },
  {
    key: 'bent', name: 'Bentgrass', rarity: 0, mapHue: 140, blurb: 'Ripens flat and even.',
    growT: 70, value: 11.25, seedCost: 1.2,
    shape: 1.0, seedYield: 0.8, prime: null,
    climate: { wind: 0.40 }, hardiness: 0.85, source: { buy: 9000 },
    role: 'Most of its value arrives early, then it plateaus. Machines love it; by hand there is nothing to wait for.',
  },
  {
    key: 'clover', name: 'Clover', rarity: 0, mapHue: 128, blurb: 'Leaves the ground better than it found it.',
    growT: 45, value: 3.5, seedCost: 0.4,
    shape: 1.4, seedYield: 1.3, prime: null,
    climate: {}, hardiness: 0.70, alters: { fert: 1 },
    source: { discover: { stat: 'totalCut', need: 4000, hint: 'Cut 4,000 patches of anything.' } },
    role: 'Pays little, but enriches the soil it grows in. The first hint that grass can change ground.',
  },

  // ── Conditioned grass. Evocative names, strong climate preferences, prime
  //    windows. Sowable anywhere; worth planting only where they fit.
  {
    key: 'sunwheat', name: 'Sunwheat', rarity: 1, mapHue: 48, blurb: 'Turns its head all day.',
    growT: 80, value: 10, seedCost: 1.6,
    shape: 1.4, seedYield: 1, prime: 'day',
    climate: { light: 0.35 }, hardiness: 1.00, source: { discover: { stat: 'biomeHarvests', biome: 1, need: 200, hint: 'Harvest 200 patches in the Meadow.' } },
    role: 'Ordinary by moonlight, excellent by daylight. The first plant that asks you when.',
  },
  {
    key: 'moonfescue', name: 'Moonfescue', rarity: 1, mapHue: 168, blurb: 'Opens after dark.',
    growT: 85, value: 10.5, seedCost: 1.7,
    shape: 1.4, seedYield: 1.1, prime: 'night',
    climate: { temp: -0.40, light: -0.30 }, hardiness: 1.00, source: { discover: { stat: 'nightHarvests', need: 250, hint: 'Harvest 250 patches at night.' } },
    role: "Sunwheat's opposite. On the Moor, where nights run long, it is quietly superb.",
  },
  {
    key: 'rainreed', name: 'Rainreed', rarity: 1, mapHue: 186, blurb: 'Wants its feet wet.',
    growT: 110, value: 12.5, seedCost: 2.4,
    shape: 1.4, seedYield: 1.2, prime: 'rain',
    climate: { water: 0.75 }, hardiness: 1.15,
    source: { discover: { stat: 'biomeHarvests', biome: 2, need: 220, hint: 'Harvest 220 patches on the Riverbank.' } },
    role: 'Needs standing water, not merely survives it. Drain the plot and you lose it — that is the point.',
  },
  {
    key: 'duskthorn', name: 'Duskthorn', rarity: 1, mapHue: 22, blurb: 'Everything happens at the last moment.',
    growT: 100, value: 7.5, seedCost: 2.0,
    shape: 2.6, seedYield: 1, prime: 'dusk',
    climate: { fert: -0.60, water: -0.30 }, hardiness: 1.10,
    source: { discover: { stat: 'perfectHarvests', need: 120, hint: 'Harvest 120 patches at full ripeness.' } },
    role: 'Worth little until the very end, then a great deal — and only at dusk. Machines cut it far too early.',
  },
  {
    key: 'barley', name: 'Barley', rarity: 1, mapHue: 44, blurb: 'Heavy in the ear, thin in the packet.',
    growT: 95, value: 10, seedCost: 1.9,
    shape: 2.2, seedYield: 0.1, prime: null,
    climate: { water: -0.65, light: 0.35, temp: 0.25 }, hardiness: 1.05, source: { buy: 22000 },
    role: 'Worth little until nearly grown, then a great deal — and almost no seed either way. The Dust Plain crop you leave to the machines while you cut Dustbloom by hand.',
  },
  {
    key: 'hushgrass', name: 'Hushgrass', rarity: 1, mapHue: 158, blurb: 'Will not set a seed in a breeze.',
    growT: 105, value: 11, seedCost: 2.1,
    shape: 1.4, seedYield: 1.4, prime: 'dawn',
    climate: { wind: -0.55 }, hardiness: 1.10,
    source: { discover: { stat: 'primeHarvests', need: 200, hint: 'Harvest 200 patches while they are in prime.' } },
    role: 'Wants still air, and opens at first light. A windbreak is not a repair here — it is the entire reason to plant it.',
  },
  {
    key: 'marram', name: 'Marram', rarity: 1, mapHue: 56, blurb: 'Holds sand together for a living.',
    growT: 90, value: 13.75, seedCost: 0.8,
    shape: 1.0, seedYield: 1.8, prime: null,
    climate: { water: -0.70, temp: 0.25 }, hardiness: 1.00,
    source: { buy: 18000 },
    role: 'The coloniser. Cheap seed, quick returns and plenty of it — volume where Dustbloom plays for value.',
  },
  {
    key: 'stormgrass', name: 'Stormgrass', rarity: 2, mapHue: 210, blurb: 'Waits for thunder.',
    growT: 140, value: 15, seedCost: 3.2,
    shape: 1.4, seedYield: 1, prime: 'storm',
    climate: { wind: 0.55, water: 0.30 }, hardiness: 1.10,
    source: { discover: { stat: 'stormHarvests', need: 90, hint: 'Harvest 90 patches during thunderstorms.' } },
    role: 'The narrowest window in the game, and it pays for it. Storms are rare; be there.',
  },
  {
    key: 'rimegrass', name: 'Rimegrass', rarity: 2, mapHue: 196, blurb: 'Sweetens in the frost.',
    growT: 150, value: 16.25, seedCost: 3.4,
    shape: 1.4, seedYield: 0.9, prime: 'coldNight',
    climate: { temp: -0.75, wind: 0.40 }, hardiness: 1.25,
    source: { discover: { stat: 'biomeHarvests', biome: 4, need: 200, hint: 'Harvest 200 patches on the Moor.' } },
    role: 'Needs the cold it grows in. Heat the Moor and Rimegrass is the price you pay.',
  },
  {
    key: 'dustbloom', name: 'Dustbloom', rarity: 2, mapHue: 36, blurb: 'Opens under a hard sun.',
    growT: 170, value: 20, seedCost: 4.2,
    shape: 1.4, seedYield: 0.8, prime: 'clearDay',
    climate: { water: -0.70, light: 0.50, temp: 0.30 }, hardiness: 1.20,
    source: { discover: { stat: 'biomeHarvests', biome: 5, need: 200, hint: 'Harvest 200 patches on the Dust Plain.' } },
    role: 'Hardy, patient, and comes into its prime only when the sky is clear. The Dust Plain runs long days for a reason.',
  },
  {
    key: 'bamboo', name: 'Bamboo', rarity: 2, mapHue: 150, blurb: 'Slow, and then enormous.',
    growT: 260, value: 22.5, seedCost: 5.5,
    shape: 1.8, seedYield: 0.7, prime: null,
    climate: { temp: 0.65, water: 0.30 }, hardiness: 1.20,
    source: { discover: { stat: 'biomeHarvests', biome: 5, need: 220, hint: 'Harvest 220 patches on the Dust Plain.' } },
    role: 'Far too slow to lap — plant it before you walk away. It wants real heat, which on most ground means installing it.',
  },
  {
    key: 'cleargrass', name: 'Cleargrass', rarity: 2, mapHue: 132, blurb: 'Breeds true, and only in clean ground.',
    growT: 150, value: 15.5, seedCost: 3.0,
    shape: 1.4, seedYield: 3.2, prime: null,
    climate: { rad: -0.55 }, hardiness: 1.15,
    source: { discover: { stat: 'totalSeed', need: 3000, hint: 'Gather 3,000 seed of any kind.' } },
    role: 'Sheds seed like nothing else, and refuses to do it on tainted ground. Shielding the Exclusion Zone is what turns that plot into a seed farm.',
  },
  {
    key: 'ironroot', name: 'Ironroot', rarity: 2, mapHue: 20, blurb: 'Grows short and holds on hard.',
    growT: 120, value: 18.75, seedCost: 3.4,
    shape: 1.0, seedYield: 0.9, prime: null,
    climate: { grav: 0.55 }, hardiness: 1.20,
    source: { discover: { stat: 'biomeHarvests', biome: 7, need: 200, hint: 'Harvest 200 patches on the Orbital Farm.' } },
    role: 'Squat, dense and quick under weight, then it plateaus. Ballast is what makes orbit worth handing to machines.',
  },
  {
    key: 'pampas', name: 'Pampas', rarity: 2, mapHue: 12, blurb: 'All plume, and easily spoiled.',
    growT: 175, value: 18, seedCost: 4.4,
    shape: 1.8, seedYield: 0.85, prime: null,
    climate: { wind: -0.50, water: -0.30 }, hardiness: 1.15,
    source: { discover: { stat: 'perfectHarvests', need: 200, hint: 'Harvest 200 patches at full ripeness.' } },
    role: 'Its plumes are the whole crop and wind strips them. The payoff for sheltering a plot rather than merely enduring it.',
  },
  {
    key: 'sedge', name: 'Sedge', rarity: 2, mapHue: 174, blurb: 'Thick, fast, and everywhere the water is.',
    growT: 130, value: 22.5, seedCost: 3.0,
    shape: 1.0, seedYield: 1.0, prime: null,
    climate: { water: 0.70, fert: 0.20 }, hardiness: 1.05,
    source: { discover: { stat: 'biomeHarvests', biome: 2, need: 220, hint: 'Harvest 220 patches on the Riverbank.' } },
    role: 'Rainreed for machines. No window to wait for and nearly all its value arrives early — the Riverbank crop you leave running.',
  },
  {
    key: 'tussock', name: 'Tussock', rarity: 2, mapHue: 88, blurb: 'Coarse, slow, and worth the wait.',
    growT: 145, value: 11.25, seedCost: 3.3,
    shape: 2.2, seedYield: 1.0, prime: null,
    climate: { temp: -0.60, wind: 0.55 }, hardiness: 1.15,
    source: { discover: { stat: 'biomeHarvests', biome: 4, need: 220, hint: 'Harvest 220 patches on the Moor.' } },
    role: 'Rimegrass without the window — worth little until nearly grown, then a great deal. The Moor crop for someone who would rather not watch the sky.',
  },
  {
    key: 'ashgrass', name: 'Ashgrass', rarity: 2, mapHue: 300, blurb: 'Came back first, and never left.',
    growT: 165, value: 17.5, seedCost: 4.0,
    shape: 2.2, seedYield: 0.8, prime: null,
    climate: { rad: 0.60, fert: 0.35 }, hardiness: 1.25,
    source: { discover: { stat: 'biomeHarvests', biome: 6, need: 200, hint: 'Harvest 200 patches in the Exclusion Zone.' } },
    role: 'Tolerates the ground rather than feeding on it, so shielding never costs you. Back-loaded — the patient half of the Exclusion Zone.',
  },
  {
    key: 'caesia', name: 'Caesia', rarity: 3, mapHue: 282, blurb: 'Draws the poison up.',
    growT: 200, value: 27.5, seedCost: 7,
    // No prime: `prime: 'radiation'` on the one plot that always has radiation
    // was the same idea said twice, and shielding then counted against it
    // twice over. Said once, in its climate preference. (§21.3)
    shape: 1.4, seedYield: 1.1, prime: null,
    climate: { rad: 0.80, fert: 0.30 }, hardiness: 1.50, alters: { rad: -1 },
    source: { discover: { stat: 'biomeHarvests', biome: 6, need: 150, hint: 'Harvest 150 patches in the Exclusion Zone.' } },
    role: 'Feeds on radiation and pulls it out of the ground as it grows. Shield the plot and you lose it — and it slowly makes itself unnecessary.',
  },
  {
    key: 'nullgrass', name: 'Nullgrass', rarity: 3, mapHue: 264, blurb: 'Grows without reference to the ground.',
    growT: 260, value: 40, seedCost: 11,
    shape: 1.4, seedYield: 1, prime: null,
    climate: { atm: -0.80, fert: -0.80, grav: -0.50, rad: 0.40 }, hardiness: 1.60,
    source: { buy: 120000 },
    role: 'The only thing that grows out there before you can afford a dome.',
  },
  {
    key: 'pioneer', name: 'Pioneer', rarity: 3, mapHue: 96, blurb: 'Breaks the red ground open.',
    growT: 300, value: 85, seedCost: 16,
    shape: 1.4, seedYield: 1.2, prime: null,
    climate: { atm: -0.50, temp: -0.60, light: -0.50, fert: 0.30, grav: -0.30 }, hardiness: 1.75, alters: { atm: 1 },
    source: { discover: { stat: 'biomeHarvests', biome: 8, need: 300, hint: 'Harvest 300 patches on Mars.' } },
    role: 'Its roots free the CO₂ locked in the regolith. Grow enough and Mars warms, thickens, and greens — and stops needing it.',
  },
  {
    key: 'aftergrass', name: 'Aftergrass', rarity: 3, mapHue: 112, blurb: 'What comes up once the air is thick.',
    growT: 220, value: 37.5, seedCost: 9,
    shape: 1.4, seedYield: 1.3, prime: null,
    climate: { atm: 0.55, temp: 0.20, fert: 0.30 }, hardiness: 1.50,
    source: { discover: { stat: 'biomeHarvests', biome: 8, need: 500, hint: 'Harvest 500 patches on Mars.' } },
    role: 'The crop of the world after. It wants thick air — which on Mars means Pioneer has already done its work, or you have built a dome over it.',
  },
]

export const SP = Object.fromEntries(SPECIES.map((s, i) => [s.key, i]))
export const startingSpecies = () => SPECIES.map((s) => s.source === 'start')
export const buyable = (s) => typeof s.source === 'object' && 'buy' in s.source
export const discoverable = (s) => typeof s.source === 'object' && 'discover' in s.source

// EVERY species' seed is purchasable, at a price that climbs steeply with
// rarity. §17.4 made Rare and above farm-only to keep seed a progression gate
// rather than a coin gate; in play that produced 14–30 minutes of cutting to
// convert a single field, with no way to pay past it. This restores §4.5's
// original bargain instead: "patient players farm their own supply, impatient
// players buy it — time or money, same input." Farming stays the cheap route;
// coins are the impatient one. (§21.16)
export const seedBuyable = () => true
