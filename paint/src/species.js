// The game's twenty species, as data on six growth forms (see README, "Species").
//
// Every species is defined against Fescue, which is today's grass and stays exactly as tuned. Shapes
// come from proto/blade-shapes.html (heights, posture, colour shift); grow times map the game's
// 25-380 s onto 10-40 s on a log scale, keeping the order. A species' colours are never its own: its
// ramp is the live ramp (the palette as the time of day has it) turned in OKLab by `shift`
// [hue degrees, chroma x, lightness x], so the day reaches every species.
//
//   form      tuft | cereal | panicle | runner | culm | spine (tuft and runner are built so far)
//   growT     seconds from seed to fully grown; mown plants regrow over growT x (1 - regrow)
//   h, w      height and blade width x Fescue
//   posture   how much of the clump's fan and the comb the blades follow (rye stands combed upright)
//   droop     extra lean outward from the clump (limp blades lie over)
//   hVar      blade-to-blade height spread x Fescue's; clump: tufts of shared height (Wild's patchiness)
//   taper     taper exponent x Fescue's (lower = blunter tip); root: root darkening x
//   sheen     sun sheen x; wind: how hard gusts move it
//   sweep     in place of shift, for a grass of no earthly colour: its ramp keeps one hue, and turns to another in its lightest tones
//   stalk     seed stalks: share of clumps that send one up, head shape, head colour, height x the
//             plant, how far the ripe head nods
//   cut       what is its own about what it sheds when it is mown, by kind of piece (cut.js, PARTS and SHEDS); all
//             the rest is its form's. A species without one sheds what its form does, in its own size and colours
//
// A runner (clover) grows no blades: each plant is a few trefoil leaves on creeping runners (stolons).
// For it, w is the leaf's size, posture how far its leaves turn toward the sun (they lie nearly flat,
// fixed in the world), and its stalk is the flower: share, accent and h as for a tuft's, drawn by the
// clover's own mesh as a stem and a flat painted head of florets (head 'globe'), whose lowest
// florets turn the accent 'aged' and droop as it ripens.

import { oklab, fromOklab } from './daylight.js'

export const FORMS = ['tuft', 'cereal', 'panicle', 'runner', 'culm', 'spine']
export const BUILT = new Set(['tuft', 'runner'])

// head shapes, as the stalk shader knows them
export const HEADS = { none: 0, spike: 1, panicle: 2, foxtail: 3, plume: 4, globe: 5 } // globe: clover's head

// accent ramps: the live ramp turned further, for heads, flowers and withering
export const ACCENTS = {
  straw: [-40, 0.5, 1.06],
  paleStraw: [-35, 0.45, 1.12],
  foxtail: [-30, 0.3, 1.2],
  ashPlume: [175, 0.35, 1.08],
  redHead: [-80, 0.5, 1.02], // red fescue's heads: a muted purple-straw
  wither: [-45, 0.5, 1.0], // an old plant giving way to the new: dry straw, not rust
  cloverWhite: [-25, 0.38, 1.12], // white clover's head: a soft warm cream in its light (never paper white), a pale olive in its shade
  cloverAged: [-105, 0.38, 1.1], // its spent florets, drooping from the bottom of the head up: dusty rose-tan
  // wildflower petals (ref5's meadow: white daisies, blue forget-me-nots, orange poppies, buttercups,
  // a little pink). A turn of the ramp would drag a petal's hue along the ramp's own swing (teal shade
  // to lemon light) and turn an orange poppy green in the shade, so these hold their own hue: the
  // ramp's lightness (x light), chroma at the light end, and only `keep` of the ramp's hue swing, so
  // shade still cools them a little. Colour { hue: OKLab degrees, chroma, light, keep }
  petalBlue: { hue: 262, chroma: 0.13, light: 0.8, keep: 0.25 },
  petalOrange: { hue: 52, chroma: 0.165, light: 0.95, keep: 0.12 },
  petalPink: { hue: 352, chroma: 0.1, light: 1.02, keep: 0.2 },
  petalGold: { hue: 96, chroma: 0.17, light: 1.0, keep: 0.12 },
  opal: { hue: 300, chroma: 0.08, light: 0.84, keep: 0.4 }, // opalgrass's heads: a soft violet, a little lighter than its leaves
  samphire: { hue: 24, chroma: 0.12, light: 0.8, keep: 0.3 }, // what glasswort turns to by the salt: a rusty rose
}

const T = (o) => ({ form: 'tuft', regrow: 0.1, h: 1, w: 1, posture: 1, droop: 0, hVar: 1, clump: 0, taper: 1, root: 1, sheen: 1, wind: 1, shift: [0, 1, 1], stalk: null, ...o })
// runners regrow fast after a cut: the stolons lie under the mower and only the leaves go
const R = (o) => ({ form: 'runner', regrow: 0.45, h: 1, w: 1, posture: 1, droop: 0, hVar: 1, clump: 0, taper: 1, root: 1, sheen: 1, wind: 1, shift: [0, 1, 1], stalk: null, ...o })
// shift lightness is given as the game's lift (+/- on 0..1) and applied as a factor on L
const lift = (x) => 1 + x * 2

export const SPECIES = [
  T({ key: 'wild', name: 'Wild', real: 'annual meadow grass', growT: 10, h: 0.7, w: 1.2, posture: 1.3, droop: 0.5, hVar: 1.6, clump: 0.35,
    shift: [-14, 0.78, lift(-0.02)], stalk: { share: 0.5, head: 'panicle', accent: 'paleStraw', h: 1.0, nod: 0.3 },
    cut: { leaf: { n: 84, len: [0.12, 0.3], curl: [0.6, 1.7] }, also: [{ part: 'stem', n: 10, len: [0.1, 0.22], wide: 0.12 }] } }), // (short, soft and mixed)
  T({ key: 'fescue', name: 'Fescue', real: 'red fescue', growT: 14,
    stalk: { share: 0, head: 'panicle', accent: 'redHead', h: 1.3, nod: 0.15 } }),
  T({ key: 'rye', name: 'Ryegrass', real: 'perennial ryegrass', growT: 22, h: 1.5, w: 1.35, posture: 0.4, hVar: 0.8, taper: 0.6, sheen: 1.6,
    shift: [-14, 1.14, lift(0.035)], stalk: { share: 0.25, head: 'spike', accent: 'straw', h: 1.25, nod: 0.05 },
    cut: { leaf: { gloss: 0.9, fold: [0.45, 0.85], curl: [0.4, 1.1], len: [0.18, 0.46] }, sliver: { n: 6 } } }), // (broad, and it shines)
  // clover's leaves are the grass's own colours, a touch cooler and greyer (the species plan's shift);
  // its shape, not a darker colour, sets a patch apart: dark only comes from cloud shadow
  R({ key: 'clover', name: 'Clover', real: 'white clover', growT: 16, h: 0.4, w: 1, posture: 1, wind: 0.6, sheen: 1,
    shift: [8, 0.86, lift(0.01)], stalk: { share: 0.02, head: 'globe', accent: 'cloverWhite', aged: 'cloverAged', h: 1.35, nod: 0 } }),
  { key: 'sunwheat', name: 'Sunwheat', real: 'bread wheat', form: 'cereal', growT: 23, h: 1.5, shift: [-48, 0.88, lift(0.04)] },
  { key: 'rainreed', name: 'Rainreed', real: 'common reed', form: 'panicle', growT: 36, h: 1.8, shift: [14, 0.66, lift(-0.01)] },
  { key: 'bamboo', name: 'Bamboo', real: 'running bamboo', form: 'culm', growT: 26, h: 2, shift: [2, 0.94, lift(0.02)] },
  T({ key: 'moonfescue', name: 'Moonfescue', real: 'blue fescue', growT: 23, h: 1.4, w: 0.9, posture: 1.4, droop: 0.35,
    shift: [104, 0.45, lift(0.03)], stalk: { share: 0.35, head: 'panicle', accent: 'straw', h: 1.1, nod: 0.15 },
    cut: { leaf: { n: 104, fold: [1, 1.3], curl: [0.5, 1.5] }, sliver: { n: 20 } } }), // (fine: its leaves are rolled in on themselves)
  T({ key: 'stormgrass', name: 'Stormgrass', real: 'marram', growT: 37, h: 1.9, w: 1.2, posture: 1.3, droop: 0.4, wind: 1.6,
    shift: [30, 0.72, lift(-0.05)], stalk: { share: 0.25, head: 'spike', accent: 'straw', h: 1.15, nod: 0.1 },
    cut: { leaf: { fold: [0.95, 1.25], curl: [0.1, 0.55], twist: 0.3, len: [0.2, 0.5], fall: 1.2, stiff: 0.75 } } }), // (stiff as wire: it hardly bends, and falls hard)
  { key: 'duskbloom', name: 'Duskbloom', real: 'spinifex', form: 'spine', growT: 25, h: 1.2, shift: [-26, 0.52, lift(-0.01)] },
  { key: 'barley', name: 'Barley', real: 'six-row barley', form: 'cereal', growT: 25, h: 1.4, shift: [-38, 0.98, lift(0.04)] },
  { key: 'sandthorn', name: 'Sandthorn', real: 'Ephedra', form: 'spine', growT: 31, h: 1.1, shift: [-30, 0.6, 1] },
  { key: 'caesia', name: 'Caesia', real: 'pale grass-lily', form: 'panicle', growT: 30, h: 1.2, shift: [58, 0.32, lift(0.02)] },
  T({ key: 'ashgrass', name: 'Ashgrass', real: 'reed-grass', growT: 40, h: 2.0, w: 1.35, posture: 1.1, droop: 0.3, root: 1.8, trick: true,
    shift: [168, 0.32, lift(-0.1)], stalk: { share: 0.4, head: 'plume', accent: 'ashPlume', h: 1.2, nod: 0.1 },
    cut: { leaf: { len: [0.18, 0.46], curl: [0.3, 1.1], fall: 0.85 } } }), // (and its plumes come to down)
  { key: 'stalwart', name: 'Stalwart', real: 'dwarf wheat', form: 'cereal', growT: 27, h: 0.6, shift: [-40, 1, lift(0.05)] },
  { key: 'halflight', name: 'Halflight', real: 'orbit-grown', form: 'panicle', growT: 37, h: 2.0, trick: true, shift: [148, 0.54, lift(-0.04)] },
  { key: 'dawnbrome', name: 'Dawnbrome', real: 'nodding brome', form: 'panicle', growT: 25, h: 1.4, shift: [-20, 0.52, lift(-0.01)] },
  T({ key: 'snowbend', name: 'Snowbend', real: 'arctic foxtail', growT: 26, h: 1.25, w: 1.2, posture: 2.0, droop: 0.9,
    shift: [42, 0.28, lift(0.06)], stalk: { share: 0.3, head: 'foxtail', accent: 'foxtail', h: 1.15, nod: 0.2 },
    cut: { leaf: { curl: [0.9, 2], twist: 1, fall: 0.8, stiff: 0.1 }, sliver: { curl: [0.8, 1.6] } } }), // (limp: it curls up)
  // the Exotic Dunes' own: narrow, arching, glossy leaves, deep teal in their shade and violet where the light lies on them
  T({ key: 'opalgrass', name: 'Opalgrass', real: 'from no meadow here', growT: 28, h: 1.3, w: 0.95, posture: 1.6, droop: 0.55, hVar: 1.3, clump: 0.25, taper: 0.9, sheen: 1.9, wind: 1.1, trick: true,
    sweep: { from: 200, to: 280, chroma: 0.075, light: 0.74 }, stalk: { share: 0.14, head: 'spike', accent: 'opal', h: 1.2, nod: 0.3 },
    cut: { leaf: { gloss: 0.9, curl: [0.5, 1.4], len: [0.14, 0.36] } } }),
  // the Exotic Stream's own: low, crowded, upright shoots, thick and blunt, olive green and rosy at their tips
  T({ key: 'glasswort', name: 'Glasswort', real: 'samphire', growT: 26, h: 0.8, w: 1.25, posture: 0.75, droop: 0.1, hVar: 1.25, clump: 0.3, taper: 0.5, sheen: 0.7, wind: 0.5, root: 1.3,
    sweep: { from: 118, to: 28, chroma: 0.095, light: 0.8 },
    cut: { leaf: { len: [0.08, 0.2], curl: [0.05, 0.4], twist: 0.2, fall: 1.25, stiff: 0.7 } } }), // (juicy: short, heavy pieces)
]
export const SP = Object.fromEntries(SPECIES.map((s, i) => [s.key, i]))
export const FESCUE = SP.fescue
export const built = (s) => BUILT.has(s.form)

// ---- colour rows -------------------------------------------------------------------------------
// Row 0 is the live ramp itself (the ground and anything species-less read it). Rows 1..20 are the
// species, then one row per accent, then the snow's own ramp (not turned from the grass's: it comes
// from the snow keys in daylight.js). Fescue's row is row 0 exactly: an identity shift is copied,
// never sent through OKLab, so today's grass keeps every bit of its colour.
export const ROW = { base: 0 }
SPECIES.forEach((s, i) => (ROW[s.key] = 1 + i))
Object.keys(ACCENTS).forEach((k, i) => (ROW[k] = 1 + SPECIES.length + i))
ROW.snow = 1 + SPECIES.length + Object.keys(ACCENTS).length
// the water's own ramp (the Marsh's and the Stream's cover; the Dunes' puddles), and a lush summer green
// (the meadow's own ramp: the grass by the puddles)
ROW.water = ROW.snow + 1
ROW.lush = ROW.water + 1
// and the Volcano's magma, by how hot it is (its bare rock has the water's row)
ROW.magma = ROW.lush + 1
// and the rocky maps': the stone in its three hues, the two crusts that grow or weather on it, and the soil round it (rockkinds.js)
export const STONY = ['stone', 'stone2', 'stone3', 'crust', 'crust2', 'moss', 'soil']
STONY.forEach((k, i) => (ROW[k] = ROW.magma + 1 + i))
export const LUT_ROWS = ROW.magma + 1 + STONY.length

const D2R = Math.PI / 180
// The game's shifts were set for its own colour space and, taken at face value in OKLab, turn whole
// patches yellow, cyan or white. A species keeps their direction at a fraction of their size: hue x0.35
// (at most 25 degrees, so every species stays one green family), lightness halfway, and chroma three
// quarters of the way down (greying reads as silver and sits in this style) but only halfway up. The
// two whose colour is their trick (Ashgrass, Halflight) keep all of it. Accents are taken at full size.
export const SHIFT = { hue: 0.35, hueMax: 25, greyer: 0.75, richer: 0.5, light: 0.5 }
export function speciesShift([hue, chroma, light], trick) {
  if (trick) return [hue, chroma, light]
  const h = Math.max(-SHIFT.hueMax, Math.min(SHIFT.hueMax, hue * SHIFT.hue))
  return [h, 1 + (chroma - 1) * (chroma < 1 ? SHIFT.greyer : SHIFT.richer), 1 + (light - 1) * SHIFT.light]
}
export function turn(stops, [hue, chroma, light]) {
  if (hue === 0 && chroma === 1 && light === 1) return stops.slice()
  const h = hue * D2R
  const c = Math.cos(h), s = Math.sin(h)
  return stops.map((hex) => {
    const [L, A, B] = oklab(hex)
    return fromOklab([Math.min(0.98, L * light), (A * c - B * s) * chroma, (A * s + B * c) * chroma])
  })
}
// a ramp in a colour of its own (petals): the ramp's lightness, a fixed hue and chroma, and `keep` of
// the ramp's own hue swing (measured from its light end) so the shade still leans cool
export function hold(stops, { hue, chroma, light, keep }) {
  const labs = stops.map(oklab)
  const top = labs[labs.length - 1]
  const hTop = Math.atan2(top[2], top[1]), cTop = Math.max(Math.hypot(top[1], top[2]), 1e-3)
  return labs.map(([L, A, B]) => {
    const dh = Math.atan2(Math.sin(Math.atan2(B, A) - hTop), Math.cos(Math.atan2(B, A) - hTop))
    const H = hue * D2R + dh * keep
    // a grey ramp (night, blue hour) gives grey petals: chroma follows the ramp's own, gently, and the
    // whole flower greys with the light's own colour (the ramp's light end: ~0.1 by day, 0.04 by moonlight)
    const C = chroma * Math.min(1, cTop / 0.1) * Math.min(1.4, Math.sqrt(Math.hypot(A, B) / cTop))
    return fromOklab([Math.min(0.98, L * light), C * Math.cos(H), C * Math.sin(H)])
  })
}
// a ramp of one hue that turns to another in its lightest tones only, as a sheen does (opalgrass), as rich as the ramp's own light is.
// It stays deeper than the ramp: light, how light its lightest is
export function sweep(stops, { from, to, chroma, light }) {
  const labs = stops.map(oklab), L0 = labs[0][0], L1 = labs[labs.length - 1][0], rich = chroma * Math.min(1, Math.max(...labs.map((l) => Math.hypot(l[1], l[2]))) / 0.1)
  return labs.map(([L]) => {
    const x = (L - L0) / Math.max(L1 - L0, 1e-3), t = Math.min(1, Math.max(0, (x - 0.86) / 0.16)), h = (from + (to - from) * t * t * (3 - 2 * t)) * D2R, C = rich * (1 - 0.18 * t)
    return fromOklab([Math.min(0.98, L * (0.92 + (light - 0.92) * x)), C * Math.cos(h), C * Math.sin(h)])
  })
}
// every row's stops, for the ramp `stops` as the time of day has it (and the snow's, if any)
// (dry: a turn of its own for straw, on a map whose grass is already half way there: the Dunes')
// (own: rows a map gives colours of their own, by name: the Volcano's Ashgrass)
export function rows(stops, snow, water = null, lush = null, dry = null, magma = null, own = null) {
  const out = [stops.slice()]
  for (const s of SPECIES) out.push(own?.[s.key]?.slice() ?? (s.sweep ? sweep(stops, s.sweep) : turn(stops, speciesShift(s.shift, s.trick))))
  for (const [k, a] of Object.entries(ACCENTS)) out.push(own?.[k]?.slice() ?? (Array.isArray(a) ? turn(stops, (k === 'straw' && dry) || a) : hold(stops, a)))
  out.push((snow || stops).slice())
  out.push((water || snow || stops).slice())
  out.push((own?.lush || lush || stops).slice())
  out.push((magma || stops).slice())
  for (const k of STONY) out.push((own?.[k] || stops).slice())
  return out
}

// ---- the table the shaders read: 5 texels per species ------------------------------------------
//   0: h, w, posture, droop
//   1: grow seconds (after the speed), regrow stage, sheen, wind
//   2: LUT row, stalk share, head shape, head LUT row
//   3: hVar, taper, clump, root
//   4: stalk height, nod, form, spent-head LUT row
export const TAB_W = 5
export function table(P, out = new Float32Array(TAB_W * 4 * SPECIES.length)) {
  const speed = Math.max(0.05, P.species.speed)
  SPECIES.forEach((s, i) => {
    const st = s.stalk || { share: 0, head: 'none', accent: 'straw', h: 1, nod: 0 }
    const share = s.key === 'fescue' ? P.species.fescueStalks : st.share
    const v = [
      s.h, s.w ?? 1, s.posture ?? 1, s.droop ?? 0,
      s.growT / speed, s.regrow ?? 0.1, s.sheen ?? 1, s.wind ?? 1,
      ROW[s.key], built(s) ? share : 0, HEADS[st.head], ROW[st.accent],
      s.hVar ?? 1, s.taper ?? 1, s.clump ?? 0, s.root ?? 1,
      st.h, st.nod, FORMS.indexOf(s.form), ROW[st.aged ?? st.accent],
    ]
    out.set(v, i * TAB_W * 4)
  })
  return out
}
// seconds a mown plant of species i takes to regrow
export const regrowS = (P, i) => (SPECIES[i].growT * (1 - (SPECIES[i].regrow ?? 0.1))) / Math.max(0.05, P.species.speed)
// and how long the quickest of them takes: a plant that isn't one of them (the Marsh's reeds) grows back in this time
const QUICKEST = Math.min(...SPECIES.filter(built).map((s) => s.growT * (1 - (s.regrow ?? 0.1))))
export const quickS = (P) => QUICKEST / Math.max(0.05, P.species.speed)
