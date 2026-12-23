// What comes off a plant when it is cut, as data: the kinds of piece there are (PARTS), which of them each growth form
// sheds (SHEDS, and HEADS_OFF for what stands on its stalks), and a species' own changes to that (`cut` in species.js).
// clippings.js throws and moves them; clipVert in shaders.js draws them.
//
// A new species needs nothing here: it sheds what its form does, in its own size, width and colours. To make its
// cuttings its own, give it a `cut` in species.js, by part, with only what differs:
//
//   cut: { leaf: { curl: [0.8, 1.5], fold: [1, 1.2] }, sliver: { n: 0 }, also: [{ part: 'fluff', n: 12, len: [0.1, 0.2], wide: 0.3 }] }
//
// (also: more kinds of piece off its leaves; withHead: the same, off each of its stalks)

import { SPECIES } from './species.js'

// ---- the kinds of piece --------------------------------------------------------------------------------
// Its outline, from the end it was cut at (or joined by) to its tip:
//   tip, late   how wide its tip end is (0 a point .. 1 as wide as the rest), and how late it narrows to it (1 evenly
//               all the way .. 6 only at the very end). A length of blade's own tip is worked out as it is cut
//   base, soon  the same for its other end
//   jag         how far its edge steps in and out on the way (spikelets, florets)
//   slant       how far askew it was cut through (x its width)
// What it is:
//   round       0 a leaf, folding along its midrib; 1 a stalk or a spike, as wide from every side; 2 a ball
//   hinge       the point it turns about: 0.5 its middle, 0 its base (a leaflet on its leaf)
//   opens       a leaf that comes up small and folded and opens: it is as big as it had grown
//   arms        how many of it are joined there, evenly round (a trefoil's three)
//   stands      it stands up as it is cut, as it did on its stalk
//   gloss       how much it glints as it turns
//   lift        how much lighter it is than the grass it came out of (a ripe head in the open light, a petal)
//   fold        how far it has closed along its midrib in the air, and once it has lain a while (radians)
//   curl        how far it curves along its length (radians from end to end: least, most)
//   twist       how far it turns on itself along its length (radians, at most)
// How it falls (clippings.js, fly):
//   falls       'roll' a strip turning about its own length, which is level; 'sway' rocking from side to side; 'spin'
//               turning flat, as a maple key does; 'tumble' end over end
//   fall        how fast it comes down through still air (m/s)
//   drag        how quickly the air takes it over (1/s): a light thing stops at once, a heavy one flies on
//   sail        how fast it slides off sideways as it falls (m/s)
//   turn        how fast it turns (rad/s: least, most)
//   stiff       0 limp: it lies down over what is under it .. 1 it keeps its shape
const LEAF = { tip: 0, late: 1.6, base: 0.72, soon: 2.6, jag: 0, slant: 0.4, round: 0, hinge: 0.5, gloss: 0.4, lift: 0, fold: [0.65, 1.05], curl: [0.5, 1.5], twist: 0.8, falls: 'roll', fall: 0.95, drag: 5, sail: 0.5, turn: [6, 12], stiff: 0.3 }
const STALK = { ...LEAF, tip: 0.9, late: 1, slant: 0.7, round: 1, gloss: 0.3, fold: [0, 0], curl: [0, 0.14], twist: 0, falls: 'tumble', fall: 1.7, drag: 3, sail: 0, turn: [3, 8], stiff: 1 }
const HEAD = { ...STALK, stands: true, slant: 0, tip: 0, lift: 0.11, curl: [0.05, 0.3], fall: 1.5, turn: [2, 6], stiff: 0.6 }
export const PARTS = {
  // a length of blade: each blade is cut into a few of these, from the cut up to its tip
  leaf: LEAF,
  // a fine shred of one
  sliver: { ...LEAF, tip: 0, late: 1.7, base: 0.35, soon: 2.2, slant: 0, fold: [0.5, 0.8], curl: [0.3, 1], fall: 0.75, drag: 6, sail: 0.4, turn: [9, 16] },
  // clover: a leaf's three leaflets still together, one come loose, the thin stalk they stood on
  trefoil: { ...LEAF, opens: true, arms: 3, late: 5.5, base: 0.1, soon: 1.35, slant: 0, hinge: 0, gloss: 0.15, lift: 0.19, fold: [0.12, 0.5], curl: [-0.45, -0.1], twist: 0, falls: 'spin', fall: 0.7, drag: 6.5, sail: 0.1, turn: [5, 10], stiff: 0.5 },
  leaflet: { ...LEAF, opens: true, tip: 0, late: 5.5, base: 0.1, soon: 1.35, slant: 0, gloss: 0.15, lift: 0.2, fold: [0.3, 0.8], curl: [-0.4, 0.4], twist: 0.2, falls: 'sway', fall: 0.62, drag: 7, sail: 0.6, turn: [6, 10] },
  stem: STALK,
  // a cereal's straw; a length of bamboo; a bamboo's lance of a leaf; a spinifex's or an ephedra's needle
  straw: { ...STALK, gloss: 0.6 },
  culm: { ...STALK, tip: 0.92, slant: 1.1, curl: [0, 0], gloss: 0.7, lift: -0.06, fall: 3, drag: 1.6, turn: [2, 5] },
  lance: { ...LEAF, tip: 0, late: 1.9, base: 0.06, soon: 0.6, slant: 0, fold: [0.25, 0.6], curl: [0.1, 0.5], twist: 0.3, falls: 'spin', fall: 0.8, sail: 0.2, turn: [7, 13] },
  needle: { ...STALK, tip: 0, late: 3.5, curl: [0.05, 0.35], falls: 'roll', fall: 1.3, sail: 0.25, turn: [5, 10] },
  // the heads on their stalks, by their shapes in species.js (HEADS), and a cereal's ear
  spike: { ...HEAD, late: 2.2, base: 0.25, soon: 2.5, jag: 0.35 },
  panicle: { ...HEAD, late: 1.2, base: 0.15, soon: 2.2, jag: 0.6, fall: 1.1 },
  foxtail: { ...HEAD, tip: 0.35, late: 5, base: 0.4, soon: 4, fall: 1.2 },
  plume: { ...HEAD, late: 1.1, base: 0.2, soon: 3, jag: 0.35, fall: 0.8, drag: 4.5, falls: 'sway', turn: [3, 5], sail: 0.5 },
  ear: { ...HEAD, tip: 0.12, late: 2.2, base: 0.4, soon: 3, jag: 0.26, lift: 0.02, curl: [0.15, 0.5], fall: 2.1, drag: 2.4 },
  globe: { ...HEAD, round: 2, curl: [0, 0], fall: 1.6, lift: 0.15 },
  cattail: { ...HEAD, tip: 0.55, late: 7, base: 0.55, soon: 7, lift: 0, curl: [0, 0.06], fall: 2.6, drag: 2 },
  // a plume's down, carried off on the wind; a flower's petal, and its heart
  fluff: { ...LEAF, tip: 0, late: 1.3, base: 0, soon: 1.3, slant: 0, gloss: 0, lift: -0.02, fold: [0.2, 0.3], curl: [0.5, 1.2], falls: 'sway', fall: 0.24, drag: 9, sail: 0.3, turn: [2, 4], stiff: 0 },
  petal: { ...LEAF, tip: 0.1, late: 4, base: 0.3, soon: 1.6, slant: 0, gloss: 0, lift: 0.08, fold: [0.3, 0.45], curl: [0.3, 0.8], twist: 0.2, falls: 'sway', fall: 0.45, drag: 8, sail: 0.55, turn: [6, 9] },
  heart: { ...HEAD, round: 2, curl: [0, 0], fall: 1.8, lift: 0 },
}

// ---- what each growth form sheds --------------------------------------------------------------------------
//   part   one of PARTS (and any of its settings, changed)
//   n      how many a square metre of it, fully grown, sheds
//   len    how long: for lengths of blade and stalk in m (least, most), as many as the plant's height gives; for the
//          rest x their natural size, which is `size` (m, of a plant 1 x Fescue's height; it goes with the root of it).
//          Whatever it says, no piece is longer than what had grown over the cut (clippings.js, stood)
//   when   from how much of its growth on the plant has any of it, and from when on all (0 seed, or just cut .. 1 grown):
//          straw and culms shoot up late. Without it: from the first
//   wide   x how long it is (or, for a length of blade, x its own width)
export const SHEDS = {
  tuft: [
    { part: 'leaf', n: 96, len: [0.16, 0.42], wide: 1 },
    { part: 'sliver', n: 14, size: 0.12, len: [0.7, 1.3], wide: 0.12, when: [0.3, 0.8] },
  ],
  runner: [
    { part: 'trefoil', n: 26, size: 0.09, len: [0.75, 1.1], wide: 0.62 },
    { part: 'leaflet', n: 60, size: 0.09, len: [0.7, 1.05], wide: 0.58 },
    { part: 'stem', n: 12, size: 0.11, len: [0.6, 1.2], wide: 0.07 },
  ],
  cereal: [
    { part: 'straw', n: 44, len: [0.12, 0.34], wide: 0.17, when: [0.5, 0.85] },
    { part: 'leaf', n: 44, len: [0.13, 0.3], wide: 0.7 },
    { part: 'sliver', n: 14, size: 0.12, len: [0.7, 1.3], wide: 0.12, when: [0.3, 0.8] },
  ],
  panicle: [
    { part: 'leaf', n: 66, len: [0.15, 0.36], wide: 0.75 },
    { part: 'stem', n: 24, len: [0.12, 0.3], wide: 0.13, when: [0.5, 0.85] },
    { part: 'sliver', n: 12, size: 0.12, len: [0.7, 1.3], wide: 0.12, when: [0.3, 0.8] },
  ],
  culm: [
    { part: 'lance', n: 70, size: 0.17, len: [0.7, 1.2], wide: 0.19 },
    { part: 'culm', n: 8, len: [0.16, 0.36], wide: 0.27, when: [0.5, 0.9] },
    { part: 'stem', n: 14, size: 0.16, len: [0.6, 1.2], wide: 0.05 },
  ],
  spine: [
    { part: 'needle', n: 96, len: [0.1, 0.26], wide: 0.16 },
    { part: 'sliver', n: 18, size: 0.07, len: [0.6, 1.2], wide: 0.14, when: [0.3, 0.8] },
  ],
}
// what comes off with one of its stalks, by the head it carries: { part, n: how many, len, wide as above (x the head) }
export const HEADS_OFF = {
  none: [],
  spike: [{ part: 'spike', n: 1, len: [0.75, 1], wide: 0.14 }, { part: 'stem', n: 1.4, len: [0.4, 0.9], wide: 0.05 }],
  panicle: [{ part: 'panicle', n: 1, len: [0.75, 1], wide: 0.25 }, { part: 'stem', n: 1.2, len: [0.4, 0.8], wide: 0.05 }],
  foxtail: [{ part: 'foxtail', n: 1, len: [0.7, 1], wide: 0.22 }, { part: 'stem', n: 1.2, len: [0.4, 0.9], wide: 0.05 }],
  plume: [{ part: 'plume', n: 1, len: [0.6, 0.9], wide: 0.2 }, { part: 'fluff', n: 1.2, len: [0.16, 0.3], wide: 0.34 }, { part: 'stem', n: 1.2, len: [0.3, 0.6], wide: 0.04 }],
  globe: [{ part: 'globe', n: 1, len: [0.8, 0.95], wide: 1 }, { part: 'petal', n: 3, len: [0.3, 0.42], wide: 0.4 }, { part: 'stem', n: 1, len: [1.2, 2.2], wide: 0.05 }],
  ear: [{ part: 'ear', n: 1, len: [0.8, 1], wide: 0.17 }],
}
// (a flower of the wild meadow: its petals, as many as its kind has, and its heart; x how far across it is from its middle)
export const PETAL_OFF = { part: 'petal', n: 1, len: [0.75, 1.05], wide: 0.46 }, HEART_OFF = { part: 'heart', n: 1, len: [0.5, 0.6], wide: 1 }
// (a clump of the Marsh's reeds: lengths of its straps, and the head off a stem)
export const REED_OFF = [{ part: 'leaf', n: 7, len: [0.2, 0.46], wide: 0.1, curl: [0.2, 0.7], fold: [0.35, 0.7], fall: 1.1 }, { part: 'stem', n: 2, len: [0.18, 0.4], wide: 0.05 }]
export const CATTAIL_OFF = { part: 'cattail', n: 1, len: [0.9, 1.05], wide: 0.12 }

// ---- put together, for clippings.js and its shader -----------------------------------------------------------
const FALLS = { roll: 0, sway: 1, spin: 2, tumble: 3 }
const DRAWN = ['tip', 'late', 'base', 'soon', 'jag', 'slant', 'round', 'hinge', 'gloss', 'lift'] // what the shader reads: a row of its table
export const kinds = [] // (each a part as it is drawn, by its row)
const seen = new Map()
// a part with its changes, and the row of the shader's table that draws it
export function piece(part, ...changes) {
  if (!PARTS[part]) throw new Error(`cut.js: no part '${part}'`)
  const p = Object.assign({}, PARTS[part], ...changes)
  const key = DRAWN.map((k) => p[k]).join()
  if (!seen.has(key)) { seen.set(key, kinds.length); kinds.push(p) }
  p.part = part
  p.kind = seen.get(key)
  p.how = FALLS[p.falls]
  if (p.how === undefined) throw new Error(`cut.js: a piece can't fall by '${p.falls}'`)
  return p
}
const list = (off, cut = {}) => [...off, ...(cut.also ?? [])].map((s) => piece(s.part, s, cut[s.part] ?? {})).filter((p) => p.n > 0)
const made = new Map()
// what species s sheds: { plant: the pieces its leaves come off in, stalk: what comes off with one of its stalks }
export function shedOf(s) {
  if (!made.has(s)) {
    for (const k in s.cut) if (k !== 'also' && k !== 'withHead' && !PARTS[k]) throw new Error(`species.js: ${s.key}'s cut names no part '${k}' (see PARTS in cut.js)`)
    const head = s.form === 'cereal' ? 'ear' : s.stalk?.head ?? 'none'
    made.set(s, { plant: list(SHEDS[s.form] ?? SHEDS.tuft, s.cut), stalk: list(HEADS_OFF[head] ?? [], { ...s.cut, also: s.cut?.withHead }) })
  }
  return made.get(s)
}
export const petalOff = [piece('petal', PETAL_OFF)], heartOff = [piece('heart', HEART_OFF)], reedOff = REED_OFF.map((s) => piece(s.part, s)), cattailOff = [piece(CATTAIL_OFF.part, CATTAIL_OFF)]

// the table the shader reads: 3 texels to a kind (see DRAWN)
export const KIND_W = 3, KIND_MAX = 64
export function kindTable(out = new Float32Array(KIND_W * KIND_MAX * 4)) {
  for (const s of SPECIES) shedOf(s) // (each kind there is gets its row now)
  if (kinds.length > KIND_MAX) throw new Error(`cut.js: more than ${KIND_MAX} kinds of piece`)
  kinds.forEach((p, i) => out.set([p.late, p.base, p.soon, p.jag, p.slant, p.round, p.hinge, p.gloss, p.lift, p.tip, 0, 0], i * KIND_W * 4))
  return out
}
