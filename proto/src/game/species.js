import { PLOTS, PLOT_BY_KEY, OFF_PHASE, PHASE_NORM } from './plots.js'
// ─── The roster ──────────────────────────────────────────────────────────────
// EIGHTEEN species across four rarity brackets. It was twenty-seven, and twenty
// of those wanted LITERALLY the same ground as something else — fifteen distinct
// climate vectors between them. Within each of those groups the only difference
// was the number, so the lower-rarity member existed purely to be obsoleted.
// That is what made the roster read as bloat rather than choice. (§32.3)
//
// What survives is at most TWO species per climate, and where there are two they
// are a RHYTHM PAIR (§27): same ground, same coins per second, opposite lap.
// Bamboo is 110 seconds in the Everglades and Rainreed is 260 — you pick the one
// that matches how often you intend to come back, not the one that pays more.
//
// Rarity IS the bracket, not a second ladder beside one. Common→Legendary is
// instantly readable in a way bespoke tier names are not. (GDD §16.1)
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
//   value           DERIVED — see the block under the array. Every species earns
//                   the same coins per second; value is just rate × growT.
//   pay             optional, default 1. The only licence to sit off that line.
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
//   hardiness       DERIVED from how many flags it names — fussiness follows
//                   specialisation, not rank. Override only for character.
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
// What per-plot pricing costs: §19.4's "Moonfescue is superb where the nights
// run long" no longer shows up as more income. It shows up as more OPPORTUNITY —
// on Svalbard you can cut it through most of a session, in the Sinai you get a
// narrow scramble for the same total.
// ─── Prime CONDITIONS, composed from atoms (§34.3) ───────────────────────────
// These used to be eight fixed windows — day, night, rain, storm and so on — so
// a species could only ever ask for one thing. A condition is now a LIST of
// atoms that all have to hold at once, which makes "cold nights" and "storms
// after dark" expressible without inventing a bespoke entry for each.
//
// Two kinds of atom, and the difference matters for pricing:
//   CLOCK and WEATHER atoms turn on and off as a plot runs.
//   GROUND atoms (cold, heat, rads) read the plot's fixed climate, so they are
//   1 or 0 for the whole life of that plot. (`blazing`, `dim` and `still` were
//   deleted with the light and wind axes in §35; only these three remain.)
// A ground atom therefore does not narrow the window on the plot that has it —
// it decides WHICH plots the species can prime on at all. Somewhere it does not
// hold, the species simply never primes and pays the plain rate forever.
// THE ONE EXCEPTION is a plot whose temperature cycles (§46): there `heat` and
// `cold` do narrow the window, because they follow that plot's own light.
//
// `open` multiplies, which assumes the atoms are independent. Clock and weather
// are driven by separate generators so that holds; ground atoms are constants.
const ATOM = {
  day:    { label: 'daylight',    open: (p) => p.daylight,           test: (c) => (c.isDay ? 1 : 0) },
  night:  { label: 'darkness',    open: (p) => 1 - p.daylight,       test: (c) => (c.isDay ? 0 : 1) },
  dusk:   { label: 'dusk',        open: (p, tw) => Math.min(1, 2*tw), test: (c) => (c.isDusk ? 1 : 0) },
  dawn:   { label: 'first light', open: (p, tw) => Math.min(1, 2*tw), test: (c) => (c.isDawn ? 1 : 0) },
  // Weather atoms cannot fire where there is no weather (§51). `clear` in
  // particular: a plot with `wet: 0` used to read as permanently clear, which
  // made it a free always-open window in orbit — the inert-atom fault §45.3
  // caught on Reveille, arriving by the opposite route.
  clear:  { label: 'clear skies', open: (p) => (p.airless ? 0 : 1 - p.wet), test: (c) => (c.weather === 'clear' ? 1 : 0) },
  rain:   { label: 'rain',        open: (p) => (p.airless ? 0 : p.wet),     test: (c) => (c.weather === 'rain' || c.weather === 'storm' ? 1 : 0) },
  storm:  { label: 'a storm',     open: (p) => (p.airless ? 0 : p.storm),   test: (c) => (c.weather === 'storm' ? 1 : 0) },
  // Ground atoms — constants per plot, EXCEPT on a plot whose temperature
  // cycles (§46). There `heat` and `cold` stop being ground atoms and behave
  // like clock atoms, open for exactly the share of the cycle their phase runs.
  // Tiangong is the only such plot, and it is why `warmDawn` finally means
  // something in orbit and why `coldNight` is no longer an orphan.
  cold:   { label: 'cold ground', test: (c) => c.coldness,
            open: (p) => (p.tempCycles ? 1 - p.daylight : p.climate?.temp < 0 ? 1 : 0) },
  heat:   { label: 'warm ground', test: (c) => c.warmth,
            open: (p) => (p.tempCycles ? p.daylight : p.climate?.temp > 0 ? 1 : 0) },
  rads:   { label: 'radiation',   open: (p) => (p.climate?.rad > 0 ? 1 : 0),   test: (c) => c.rads },
}

// ─── THE WHOLE PALETTE, for grass added later (§42.3) ────────────────────────
// Ten atoms in three families. Of 175 combinations of one to three atoms, 115
// can actually happen on some plot; the rest are contradictions. Only ten are
// spoken for, so almost the entire space is free.
//
//   CLOCK  narrows the window, works on every plot
//     day    25–72%     night  28–75%     dusk  12%     dawn  12%
//     day+dusk · night+dusk · day+dawn · night+dawn   6% each — the narrowest
//     windows available without tying the species to one place.
//     (day and night are exactly complementary; Svalbard supplies both extremes,
//     its 25% day being the same fact as its 75% night.)
//
//   WEATHER  narrows it further, works wherever that weather falls
//     clear  45–100%    rain   0–55%      storm 0–35%
//     (§42.3 wrote 0–59% and 0–39% here by hand; read off the plots they are
//      0–55% and 0–35%. The workbook's "How it works" sheet computes these.)
//
//   GROUND  does NOT narrow anything — it decides WHICH PLOTS can prime at all
//     heat   Everglades · Nullarbor · Sinai
//     cold   Svalbard only
//     rads   Chernobyl only
//
// IMPOSSIBLE *AS AN AND*: day+night · dusk+dawn · clear+rain · clear+storm ·
//             cold+heat
// REDUNDANT:  rain+storm — `rain` tests weather !== clear, so storm implies it
//
// THE ONE OR (§45.4). `either()` composes the same atoms with ANY instead of
// ALL, which turns two of the impossible ANDs into the most useful shape in the
// palette: `dusk or dawn` is 23% on EVERY plot, because both twilights turn
// wherever you plant it. That is the only way the system can express REACH —
// a window that survives being carried — as opposed to the ground atoms, which
// express the exact opposite. Halflight holds it and nothing else should without
// a reason, since an OR is the one composition that gets WIDER as you travel.
//
// AN ATOM THAT IS >90% OPEN AT HOME IS NOT A CONDITION, IT IS DECORATION.
// `clear` was on four species and did real work on one: 78% for Sunwheat on
// Normandy, but 94% for Sandthorn in the Sinai and a flat 100% for Halflight on
// Tiangong, which has no weather at all. Both were stripped in §45.3.
//
// THE ONE THING TO KNOW WHEN CHOOSING. A species is priced against its home
// window (§36.2), so width is not power — it is CHARACTER. A wide window means
// low value per cut collected constantly; a narrow one means high value per cut
// you only collect by being there. Picking `dawn` (12%) over `clear` (up to
// 100%) is choosing a different game for that crop, not a different flavour.
//
// A ground atom on top of a wide clock window gives the rarest shape of all:
// `storm+night+cold` is 30% ON SVALBARD and zero everywhere else — a crop that
// is superb at home and completely inert anywhere it is carried.

const sentence = (parts) =>
  parts.length === 1 ? parts[0]
    : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]

// `open` multiplies, which is only valid while the atoms are INDEPENDENT. On a
// plot whose temperature follows its own light (§46) they stop being: `heat` is
// `day` and `cold` is `night`, the same fact stated twice. Collapse them before
// multiplying or `day + heat` prices at 0.25 where it truly opens 0.50 — and a
// collapsed pair that lands on both day and night is a contradiction worth zero,
// which `test` already returns but the product never would.
const effectiveAtoms = (keys, p) => {
  if (!p?.tempCycles) return keys
  const same = { heat: 'day', cold: 'night' }
  const out = [...new Set(keys.map((k) => same[k] ?? k))]
  return out.includes('day') && out.includes('night') ? null : out
}
const openOf = (keys, p, tw) => {
  const eff = effectiveAtoms(keys, p)
  return eff ? eff.reduce((a, k) => a * ATOM[k].open(p, tw), 1) : 0
}

const condition = (...keys) => ({
  atoms: keys,
  label: sentence(keys.map((k) => ATOM[k].label)),
  open: (p, tw) => openOf(keys, p, tw),
  // ALL of them, so the weakest atom governs.
  test: (c) => keys.reduce((a, k) => Math.min(a, ATOM[k].test(c)), 1),
})

// ANY of them, not all (§45.4). The only OR in the system, and it exists so a
// species can hold a window that TRAVELS: `dusk or dawn` is 23% on every plot in
// the game rather than 12% on one, because both twilights turn regardless of
// where you carry it. That is reach expressed as a capability instead of as a
// bigger number, which is the only thing §32.2 lets rarity buy.
// CONSTRAINT: the atoms must be MUTUALLY EXCLUSIVE, so that `open` is their sum.
// `dusk` and `dawn` sit at opposite ends of the cycle and can never both hold,
// which makes 12% + 12% = 24% exact. Do not reach for `either` with atoms that
// can overlap — `day` and `dusk` do, since dusk straddles the boundary — because
// summing would then double-count the overlap. The independent-union form
// (1 − ∏(1−p)) is what you would want there, and it is wrong here: it returns
// 22.6% for the twilights, underpricing the window and quietly making the one
// species that holds it stronger than the going rate.
const either = (...keys) => ({
  atoms: keys,
  any: true,
  label: keys.map((k) => ATOM[k].label).join(' or '),
  open: (p, tw) => {
    const eff = effectiveAtoms(keys, p) ?? keys   // an OR of day and night is 1, not 0
    return Math.min(1, eff.reduce((a, k) => a + ATOM[k].open(p, tw), 0))
  },
  test: (c) => keys.reduce((a, k) => Math.max(a, ATOM[k].test(c)), 0),
})

export const PRIMES = {
  day:        condition('day'),
  night:      condition('night'),
  clearDay:   condition('day', 'clear'),
  coldNight:  condition('night', 'cold'),
  warmRain:   condition('rain', 'heat'),
  nightStorm: condition('storm', 'night'),
  clear:      condition('clear'),
  clearDusk:  condition('dusk', 'clear'),
  dawn:       condition('dawn'),
  hotDay:     condition('day', 'heat'),
  warmDawn:   condition('dawn', 'heat'),
  coldNightStorm: condition('storm', 'night', 'cold'),
  radNight:   condition('night', 'rads'),
  twilight:   either('dawn', 'dusk'),
}

// ─── A prime pays the SAME per cut, everywhere (§36.1) ───────────────────────
// It used to pay MORE where the window was narrower — priced so that every
// window averaged ×1.6 wherever it was planted. That killed the bug it was aimed
// at (a plot quietly supplying its own species' window) but it over-corrected:
// day length ended up affecting only RHYTHM and never income, which is precisely
// why §35.1 then needed a separate growth-phase mechanic to make daylight mean
// anything at all. Two systems pulling against each other.
//
// Now the multiplier is a constant. A narrow window does not pay more per cut —
// it simply comes round less often, so the window WIDTH is the income effect and
// no second mechanic is needed to supply one. It also means the number on screen
// is the same number everywhere, which the old formula could never say.
export const PRIME_PAY = 2.2

// THE PLOT EACH SPECIES WAS BUILT FOR. Two separate calibrations read this, and
// both exist for the same reason — a species should earn the going rate AT HOME
// and a location effect away from it, rather than being permanently rich or
// permanently poor for a property it did not choose.
//
//   homeAverage  its prime window, open 10% of the time or 70% (§36.2)
//   homePhase    its growth phase against that plot's day length (§50)
//
// It was `WINDOW_HOME` until §50, when the phase calibration needed the same
// fact and Stalwart and Snowbend had no entry — they hold a growth phase but
// no window, so a window-only map could not price them.
export const HOME = {
  sunwheat: 'normandy', moonfescue: 'backyard', rainreed: 'everglades',
  duskbloom: 'nullarbor', sandthorn: 'sinai', stormgrass: 'svalbard', barley: 'sinai',
  ashgrass: 'chernobyl', halflight: 'orbit', dawnbrome: 'backyard',
  stalwart: 'orbit', snowbend: 'svalbard',
}

// Grass out of its prime still sets *some* seed — just far less. A hard zero
// made every off-window harvest feel wasted, which punishes exactly the casual
// player pillar 2 protects; a trickle keeps the window a strong reason to show
// up without making the rest of the day worthless.
export const OFF_PRIME_SEED = 0.12

export const SPECIES = [
  // ── Plain grass. Wants nothing, grows anywhere, the dependable spine.
  {
    key: 'wild', name: 'Wild', rarity: 0, mapHue: 68, blurb: 'Whatever creeps back on its own.',
    growT: 25, shape: 1.4, seedYield: 1, prime: null, pay: 0.13,
    climate: {}, hardiness: 0.15, seedCost: 0.1, source: 'start',
    role: 'A trickle, not a living. There so you can never be stuck.',
  },
  {
    key: 'fescue', name: 'Fescue', rarity: 0, mapHue: 88, blurb: 'Quick, cheap, unfussy.',
    growT: 35, shape: 1.4, seedYield: 1, prime: null,
    climate: {}, source: 'start',
    role: 'The workhorse, and the tight half of the Backyard. Wants nothing, minds nothing, and pays the same rate as anything else — you simply have to come back for it.',
  },
  {
    key: 'rye', name: 'Ryegrass', rarity: 0, mapHue: 104, blurb: 'Ripens flat and even, anywhere.',
    growT: 75, shape: 1.0, seedYield: 0.9, prime: null,
    climate: {}, source: { buy: 4000 },
    role: 'The long half of the Backyard, and the machine common — shape 1.0, so it is worth the same rate whenever it is cut, which means a mower loses nothing to it and neither do you when you arrive early.',
  },

  // ── One condition each. These are the TRAVELLERS: a single flag is a subset
  //    of several plots at once, so they stay live across the whole game where
  //    the specialists below are pinned to one address. (§32.4)
  {
    key: 'clover', name: 'Clover', rarity: 0, mapHue: 128, blurb: 'Copes with soil nothing else will.',
    growT: 45, shape: 1.4, seedYield: 1.7, prime: null, pay: 0.85,
    climate: { fert: -1 }, source: { buy: 1200 },
    role: 'The first thing you buy, and the reason you can afford to sow a whole plot. Its barren mark is a TOLERANCE, not a taste — it shrugs off thin ground and still takes the bonus on good ground like anything else.',
  },

  // ── Rare and above buy a WINDOW or a SEED HABIT, never a bigger number. Every
  //    window averages ×1.6 wherever it is planted, and their base value is
  //    divided by exactly that — so a primed species pays the common rate if you
  //    ignore the window, and beats it only if you show up. (§32.2)
  {
    key: 'sunwheat', name: 'Sunwheat', rarity: 1, mapHue: 52, blurb: 'Opens to full sun and closes without it.',
    growT: 80, shape: 1.4, seedYield: 1, prime: 'clearDay',
    climate: {}, growsBy: 'day',
    source: { discover: { stat: 'biomeHarvests', biome: 1, need: 200, hint: 'Harvest 200 patches in Normandy.' } },
    role: 'Wants light and pays in daylight, which most plots supply for half the cycle. The gentlest window in the game and the one that teaches the mechanic.',
  },
  {
    key: 'rainreed', name: 'Rainreed', rarity: 2, mapHue: 168, blurb: 'Drinks while it can.',
    growT: 260, shape: 1.4, seedYield: 1.2, prime: 'warmRain',
    climate: { temp: 1, water: 1 },
    source: { discover: { stat: 'biomeHarvests', biome: 2, need: 400, hint: 'Harvest 400 patches in the Everglades.' } },
    role: 'The LONG lap in the Everglades, against Bamboo the short one. Its whole payoff is timing — taken in warm rain it is the biggest single cut on the plot, and taken dry you waited four minutes for very little. Its window comes on the weather rather than the clock, so it rewards being there over being punctual.',
  },
  {
    key: 'bamboo', name: 'Bamboo', rarity: 1, mapHue: 148, blurb: 'The fastest-growing plant on earth.',
    growT: 110, shape: 1.8, seedYield: 0.7, prime: null,
    climate: { temp: 1, water: 1 },
    source: { discover: { stat: 'biomeHarvests', biome: 2, need: 220, hint: 'Harvest 220 patches in the Everglades.' } },
    role: 'The SHORT lap in the Everglades, and the quickest thing in the game — a real culm can put on the better part of a metre in a day. Shape 1.8 keeps it honest: a half-height culm is worth almost nothing, so being fast is no excuse for arriving early. No window, so it pays the same whenever you come.',
  },
  {
    key: 'moonfescue', name: 'Moonfescue', rarity: 1, mapHue: 196, blurb: 'Comes up silver after dark.',
    growT: 85, shape: 1.4, seedYield: 1, prime: 'night',
    climate: {}, growsBy: 'night',
    source: { discover: { stat: 'nightHarvests', need: 250, hint: 'Harvest 250 patches at night.' } },
    role: 'Wants low sun and nothing else — the cold belongs to Stormgrass. That one mark makes it a traveller: decent on Svalbard, decent in orbit, and a tight lap wherever you are actually sitting and watching the clock.',
  },
  {
    key: 'stormgrass', name: 'Stormgrass', rarity: 2, mapHue: 210, blurb: 'Waits all week for one bad night.',
    growT: 300, shape: 1.4, seedYield: 0.9, prime: 'nightStorm', pay: 1.4,
    // NOTHING PREFERS TO BE COLD (§52). It wants the WEATHER — wet ground and a
    // sky that breaks — so it names water and nothing else, and its window drops
    // the `cold` gate to become `nightStorm`: a storm after dark, wherever one
    // falls. It is the roster's STORM CHASER, live on all eight plots at 2–26%
    // rather than superb on one and inert everywhere else.
    //
    // `pay: 1.4` is the first pay ABOVE the line in the game, and §32.2's rule
    // still holds — a licence to sit off the line must be bought back somewhere
    // visible. What buys it here is that Stormgrass HAS NO PERFECT HOME: its best
    // fit anywhere is 0.88, where every other plot's specialist reads 1.00. It is
    // paid for owning nothing. At 1.0 it never exceeded 60% of the best crop on
    // any plot, which is outside §32.7's viability band.
    climate: { water: 1 }, growsBy: 'night',
    source: { discover: { stat: 'stormHarvests', need: 90, hint: 'Harvest 90 patches during thunderstorms.' } },
    role: 'Cold, snow-fed and dark — it takes all three of Svalbard\u2019s marks, which nothing else does. Its condition is the narrowest in the game: a blizzard, after dark. Enormous when it lands, ordinary grass if you ignore the weather.',
  },
  {
    key: 'duskbloom', name: 'Duskbloom', rarity: 1, mapHue: 20, blurb: 'Opens as the light goes, and not before.',
    growT: 100, shape: 2.6, seedYield: 0.9, prime: 'clearDusk',
    climate: { temp: 1, fert: -1, wind: 1 }, growsBy: 'day',
    source: { discover: { stat: 'biomeHarvests', biome: 3, need: 200, hint: 'Harvest 200 patches on the Nullarbor.' } },
    role: 'Wants the heat and tolerates both the thin soil and the wind, which is the Nullarbor entire. Shape 2.6 means a young Duskbloom is worth almost nothing — the most demanding grass to cut well, and the largest window premium in return.',
  },
  {
    key: 'barley', name: 'Barley', rarity: 1, mapHue: 44, blurb: 'Ripens all at once, or not at all.',
    growT: 95, shape: 2.2, seedYield: 1.1, prime: 'warmDawn',
    // The barren mark is a TOLERANCE and costs nothing (§45.2 counts only the
    // preference axes toward hardiness), so Barley stays the unfussy Rare you
    // can simply buy. It is also true: barley is the classic thin-soil grain,
    // grown on marginal ground precisely because it copes with what wheat will
    // not. Without it, it took Sinai's full -45% ready where Sandthorn — which
    // does carry the mark — took -10%, and that alone was the 2.06x gap. (§52)
    climate: { water: -1, fert: -1 }, growsBy: 'day', source: { buy: 22000 },
    role: 'Cut at first light, the way grain is in hot country — while the dew still holds the ear together and before the day cracks it open. A hard curve on top: it holds its value back until nearly grown. The short lap in the Sinai, and the one Rare you can simply buy.',
  },
  {
    key: 'sandthorn', name: 'Sandthorn', rarity: 2, mapHue: 36, blurb: 'Spines instead of leaves, and it keeps what it drinks.',
    growT: 175, shape: 1.4, seedYield: 0.8, prime: 'hotDay',
    climate: { temp: 1, water: -1, fert: -1 }, growsBy: 'day',
    source: { discover: { stat: 'biomeHarvests', biome: 5, need: 200, hint: 'Harvest 200 patches in the Sinai.' } },
    role: 'Matches the Sinai on all four flags — the long lap there, against Barley the short one. Thorns are the honest desert adaptation: spines lose far less water than leaves. It rains six days in a hundred here, so its hot daylight window stands open for most of the cycle and its premium is modest but nearly constant.',
  },
  {
    key: 'caesia', name: 'Caesia', rarity: 2, mapHue: 132, blurb: 'Comes up grey, and breeds true where nothing else will.',
    growT: 150, shape: 1.4, seedYield: 4.2, prime: null, pay: 0.55,
    climate: { rad: 1 },
    source: { discover: { stat: 'biomeHarvests', biome: 6, need: 200, hint: 'Harvest 200 patches in Chernobyl.' } },
    role: 'Pays barely half the going rate in coins and four times over in seed. The engine that funds every mastery tree you own — and the only thing that still sets seed under radiation.',
  },
  {
    key: 'ashgrass', name: 'Ashgrass', rarity: 2, mapHue: 288, blurb: 'Thrives on what drove everything else out.',
    growT: 380, shape: 2.2, seedYield: 0.6, prime: 'radNight',
    climate: { rad: 1 }, growsBy: 'night',
    source: { discover: { stat: 'biomeHarvests', biome: 6, need: 350, hint: 'Harvest 350 patches in Chernobyl.' } },
    role: 'The long lap in Chernobyl, against Caesia the fast one. Six minutes and a hard curve for the single largest patch value on Earth.',
  },
  {
    key: 'stalwart', name: 'Stalwart', rarity: 3, mapHue: 172, blurb: 'Bakes, freezes, and does not mind either.',
    growT: 120, shape: 1.0, seedYield: 1.0, prime: null,
    climate: { grav: -1 }, growsBy: 'day',
    source: { discover: { stat: 'biomeHarvests', biome: 7, need: 200, hint: 'Harvest 200 patches on Tiangong.' } },
    role: 'The SPECIALIST half of the Legendary pair — unbeatable on Tiangong and ordinary anywhere else. Shape 1.0 means it is worth the same rate whenever it is cut, so a machine loses nothing to it, and it holds no window at all. On the one plot whose temperature swings from bake to freeze every ninety minutes, having no opinion about the cycle IS the trick: it is the crop bred to ignore where in the orbit you happen to be.',
  },
  {
    key: 'halflight', name: 'Halflight', rarity: 3, mapHue: 264, blurb: 'Wants the moment the light turns, either way it is going.',
    growT: 280, shape: 1.4, seedYield: 1.0, prime: 'twilight',
    climate: { grav: -1 }, growsBy: 'night', source: { buy: 120000 },
    role: 'The TRAVELLER half of the Legendary pair, and the only crop whose trick survives being carried. `dusk or dawn` is the one OR-condition in the game: 23% open on every plot rather than 12% on one, because both twilights turn wherever you plant it. In orbit those are the moments the hull crosses between +120 and −100, thirty-two times a day. Its trick is frequency rather than size. Grows by night against Stalwart’s day, so the pair splits the cycle between them.',
  },

  // ── The dawn pair, added in §45. Dawn was read by two species and named by
  //    none, while day, night and dusk each had one. It is a 12% window against
  //    day/night's 25–75%, so it can never be a gentle teacher — it is the
  //    Backyard's DEMANDING crop instead, and it hands plot 1 a late-game job
  //    back after §38 equalised the plot sizes and took its old one away.
  {
    key: 'dawnbrome', name: 'Dawnbrome', rarity: 1, mapHue: 340, blurb: 'Up with the first light, gone by the second.',
    growT: 95, shape: 1.4, seedYield: 1, prime: 'dawn',
    climate: {},
    source: { discover: { stat: 'dawnHarvests', need: 200, hint: 'Harvest 200 patches at first light.' } },
    role: 'The Backyard’s hard crop. Fescue has no window, Moonfescue has a wide one that teaches the mechanic, and Dawnbrome has a 12% one that tests whether you learned it — on the shortest cycle in the game, so its window comes round more often than any other dawn on Earth. It is also the crop that makes Barley and Halflight legible later.',
  },

  // ── Svalbard's short lap. §41.2 cut Mars and took Pioneer and Aftergrass with
  //    it, leaving `cold` with ONE plot and ONE species — the thinnest axis in
  //    the game and the only plot whose rhythm pair was a traveller passing
  //    through rather than a native. This is the Bamboo to Stormgrass's
  //    Rainreed, and it restores the shape every other paired plot has.
  {
    key: 'snowbend', name: 'Snowbend', rarity: 1, mapHue: 240,
    blurb: 'Bowed under the drifts all winter, and up on the days the sky lifts.',
    growT: 110, shape: 1.4, seedYield: 1, prime: 'clear',
    climate: { temp: -1, water: 1 }, growsBy: 'day',
    source: { discover: { stat: 'biomeHarvests', biome: 4, need: 220, hint: 'Harvest 220 patches on Svalbard.' } },
    role: 'The SHORT lap on Svalbard, and the only pair in the game split on OPPOSITE WEATHER. It wants the sky to clear; Stormgrass wants it to break. Half of Svalbard is clear and a third of it is blizzard, so the two crops are never both worth taking and a visit is always worth something to one of them. A wide window collected calmly against a narrow one you have to chase — It is bent double under snow most of the year and stands up the moment the weather does.',
  },
]

// ─── Value, hardiness and seed price are DERIVED, not authored (§32.2) ───────
//
// Every species used to carry a hand-written `value`, and rarity quietly became
// a second income ladder beside the plots' own. The two multiplied: the base
// multiplier climbs 1.0 → 29.5 across the nine plots, and value climbed another
// 37× across the roster, so an endgame crop out-earned the starting one roughly
// a thousandfold and every species was obsolete the moment the next one landed.
//
// Measured, the per-cut spread was 37× while the per-SECOND spread was only
// 4.8× — meaning most of the gap was already just growth time, honestly earned
// by waiting. The rest was rarity, and rarity should not sell income.
//
// So value is now a function, and there is no way to hand a species a bigger
// number. Every species earns the SAME coins per second at full growth. What
// rarity buys instead is a WINDOW or a SEED HABIT — capability, not magnitude.
export const BASE_RATE = 0.15        // coins/sec at full growth, before plot and upgrades
// What this species' prime is worth ON AVERAGE at home — the divisor that keeps
// a primed species on the flat rate there. Openness is read off the real plot,
// so it tracks automatically when a plot's weather or day length is retuned.
const homeAverage = (sp) => {
  if (!sp.prime) return 1
  const p = PLOTS[PLOT_BY_KEY[HOME[sp.key]]]
  if (!p) return 1 + (PRIME_PAY - 1) * 0.45   // fallback: a middling window
  return 1 + (PRIME_PAY - 1) * PRIMES[sp.prime].open(p, 0.06)
}

// What this species' GROWTH PHASE is worth at home — the same idea as
// `homeAverage`, for the other half of §35.1, and it was missing until §50.
//
// A day-grower banks a full second while the sun is up and OFF_PHASE of one
// after dark; a night-grower the reverse. `PHASE_NORM` makes that exactly
// neutral at daylight 0.5 — but that is a GLOBAL normalisation, and no plot has
// to be at 0.5. Svalbard runs 0.25 and the Sinai 0.72, so on those a phase
// preference was a flat uncompensated penalty or bonus: measured, Stormgrass
// (night) beat its day-growing partner by 1.34x on Svalbard for no reason either
// them chose, and the two were built as an equal-rate rhythm pair.
//
// Dividing by the multiplier at home restores the shape §36.1 chose for windows:
// neutral where the species belongs, a location effect everywhere else. A
// sun grass carried somewhere dark still suffers — that is the point — it simply
// is not born poor for living where it was designed to live.
const homePhase = (sp) => {
  if (!sp.growsBy) return 1
  const p = PLOTS[PLOT_BY_KEY[HOME[sp.key]]]
  if (!p) return 1
  const rDay   = (sp.growsBy === 'day' ? 1 : OFF_PHASE) * PHASE_NORM
  const rNight = (sp.growsBy === 'day' ? OFF_PHASE : 1) * PHASE_NORM
  return p.daylight * rDay + (1 - p.daylight) * rNight
}

// A hard curve is worth more per cut because you cannot bank it early: at the
// old 0.7 machine threshold, shape 1.0 yielded 70% of full and shape 2.6 yielded
// 41%. Without this, high-shape species are strictly worse at equal value.
const shapeComp = (shape) => 1 + 0.15 * (shape - 1)

// FUSSINESS FOLLOWS SPECIALISATION, NOT RANK. It used to rise with rarity,
// which made "Legendary" mean "fussy" as well as "valuable" — two promises from
// one word. A species minds being on the wrong ground in proportion to how
// specific its demands are, whatever bracket it sits in. Ryegrass wants nothing
// and travels anywhere; Aftergrass names five conditions and is dreadful
// wherever they are not all met.
export const HARDINESS_BY_FLAGS = [0.35, 0.60, 0.90, 1.10, 1.25, 1.40]

// FUSSINESS FOLLOWS PREFERENCES, NOT MARKS (§45.2). The count used to read every
// key in `climate`, which quietly charged the QUALITY tolerances — `fert: -1`,
// `wind: 1`, `grav: -1` — as though they were demands. They are not: §34.1
// defines a tolerance as costing nothing and earning nothing on ground that
// lacks the condition, so holding one cannot make a species fussier. Stalwart and
// Halflight were paying 0.60 for a single tolerance and landing at fit 0.779 on
// every conditioned plot, where Fescue — which names nothing at all — reads
// 0.912. They were strictly fussier than plain grass in exchange for a mark that
// pays on exactly one plot, which is the whole of why a Legendary felt weak.
export const PREFERENCE_AXES = ['temp', 'water', 'rad']

// SEED PRICE TRACKS RARITY, NOT GROWTH TIME (§45.2). It used to be `value / 16`,
// and `value` is derived from `growT` — so the slow crops, which are the endgame
// crops, were charged a second time for being slow. Ashgrass cost 3.3x Caesia to
// convert the same field, both Epic, both on Chernobyl, differing only in lap.
// A conversion is a ONE-TIME capital cost (§17.2), so it should price the
// progression step it represents and nothing else.
export const SEED_COST_BY_RARITY = [0.35, 0.70, 1.10, 1.50]

for (const s of SPECIES) {
  const flags = PREFERENCE_AXES.filter((k) => s.climate?.[k]).length
  s.hardiness ??= HARDINESS_BY_FLAGS[Math.min(flags, HARDINESS_BY_FLAGS.length - 1)]
  // `pay` is the ONLY licence to sit off the line, and it must be bought back
  // somewhere visible — Caesia pays 0.55 and returns it four times over in
  // seed; Wild pays 0.13 because it is a fallback, not a crop.
  s.value = +(BASE_RATE * s.growT * shapeComp(s.shape) * (s.pay ?? 1) /
              (homeAverage(s) * homePhase(s))).toFixed(2)
  s.seedCost ??= SEED_COST_BY_RARITY[s.rarity]
}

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
