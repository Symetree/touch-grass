import * as THREE from 'three'
import { tfbm, tnoise } from './fields.js'
import { SHAPES, SHAPE, STONES, CRUSTS, relight } from './rockkinds.js'
import { valeFoot } from './valley.js'
import { keyAt, overcast, oklab, fromOklab, COAST, DESERT, WINTER, RED_SAND } from './daylight.js'
import { turn } from './species.js'

// The rocky maps: the Rocky Meadow, the Rocky Highland, the Rocky Dunes and the Rocky Snow. Each is laid out here, in numbers, as the map
// is opened: its land, with more rise and fall than the other maps have, and every rock on it. stones.js makes and draws the rocks,
// and the shaders read the land from the plan (cragPlan).
//
// They are composed, not strewn. The game's camera only turns round the middle, and sees no more than some 10 m past it and 5 m before it, so each of them is laid
// across a slope: the middle lies on a shelf of it, with the land rising in steps to one side and falling away to the other. The land comes first, soft, out of a few hills and hollows
// (hills); then rock breaks out of it: where it rises through certain heights it steps (scarps), here as a wall of rock, there, where that has worn
// away, as a slope one could walk up. What has come down off a wall lies at its foot, the largest furthest out. And here and there a rock stands by itself, with its own round it (families).
//
// The land on the way to the middle keeps under what the camera sees over (LOOK), from whichever side it looks

export const CRAG_LAND = [811.7, -402.3] // (where in the noise their land lies: the shaders' too)
export const CRAG = { size: 80, n: 512 } // the plan's window round the middle (m), its points across
const TAU = Math.PI * 2, D = Math.PI / 180
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
// how high the land may stand r m from the middle and still be looked over from behind it
const LOOK = (r) => 0.36 * Math.hypot(r, 3) - 0.05
const WIND = [Math.cos(25 * D), Math.sin(25 * D)] // (as P.wind.dirDeg)

// ---- the four of them ----------------------------------------------------------------------------------------
// hills: { at, r: [half length, half width], turn (degrees), h: how many steps over the middle it is (less than 0: under it), flat: the share of it that is its top }. dunes: the same, of
//   sand and in m, their steep sides downwind
// scarps: the steps: { at: how many steps over the middle (or under it) the land breaks, rise: by how much (m), share: how much of its length is rock, of: what stands there, over: how much
//   taller that is than the step }; keep: how much the land goes on rising from one step to the next (m); roll: how it rolls all over (m); lie: how steeply the ground can lie (m for
//   each m along) where rock holds it
// edge: where the land ends, in a sheer drop (frost has it: cliff.js, valley.js); look: how high the land may stand r m from the middle (LOOK); stacks: great rocks beyond the edge; wide: the window of the rocks' shadows (m)
// pave: rock that lies bare in the ground, hardly standing out of it { n, H, of, out: how much of it does (share) }
// big: rocks placed one by one: { of, at, H, face (degrees: which way its front looks; none: any), lean, sink }
// families: { at, H, of, n: how many smaller ones round it, near: how close }; strew: single stones over the land { n, H: [from, to], of, by: how much they keep to the rocks }
// grass(x, z, slope, rocky, h): how well grass grows (0..1); sward: [how short it is where it grows worst (its share), how much gravel lies in the bare ground]
// stone, crusts: which of STONES and CRUSTS; coats: what lies on it, lowest first (COATS; the last lies deep m thick where that is given); moss: a rock's usual share of the first of them;
// foot: what the ground throws up under them; k: how far their faces differ in tone, how much of the other hues there is, how plainly its tones part; lit: whose ground tells the hour's light
export const CRAGS = {
  // A green dell among pale limestone: ledges with grass on their backs and moss on their tops, boulders ice has left on the turf
  crag: {
    seed: 11, stone: 'pale', crusts: ['mint', 'ochre'], coats: [['moss'], ['lichen', 0.95], ['spots', 0.9]], foot: [0.93, 1.0, 0.8], k: [0.07, 0.8, 0.6], sward: [0.5, 1], lit: COAST, soil: ['#1d2526', '#2f3a33', '#48503c', '#686a48', '#8a8357', '#aea06c', '#cdbf88', '#e6dcab'],
    roll: 1.1, keep: 0.42, lie: 1.5,
    hills: [
      { at: [-7.5, -14.4], r: [22, 17.6], turn: 18, h: 3.6, flat: 0.15 },
      { at: [8, 13], r: [19, 16], turn: -30, h: -2.6, flat: 0.2 },
      { at: [14.5, -4.5], r: [9, 8], turn: -30, h: 1.9, flat: 0.3 },
      { at: [-14, 7], r: [9.5, 10], turn: 10, h: 2.1, flat: 0.3 },
    ],
    scarps: [
      { at: -1.7, rise: 1.2, share: 0.7, of: ['cliff2', 'ledge1', 'cliff1'], over: [1.15, 1.45] },
      { at: -0.7, rise: 0.95, share: 0.7, of: ['cliff2', 'ledge0', 'block1', 'cliff1'], over: [1.15, 1.5] },
      { at: 0.8, rise: 0.8, share: 0.65, of: ['ledge0', 'ledge1', 'block1', 'cliff2'], over: [1.15, 1.5] },
      { at: 1.8, rise: 1.5, share: 0.9, of: ['cliff0', 'cliff1', 'cliff2', 'tor1'], over: [1.15, 1.45] },
      { at: 2.8, rise: 1.6, share: 0.8, of: ['cliff0', 'cliff1', 'cliff2'], over: [1.15, 1.5] },
    ],
    pave: { n: 9, H: [0.4, 0.75], of: ['slab0', 'slab1', 'slab2', 'boulder3'], out: [0.24, 0.42] },
    talus: { of: ['block0', 'block1', 'block3', 'boulder1', 'shard0', 'shard1'], n: 0.8, H: [0.16, 0.62] },
    big: [
      { of: 'erratic0', at: [-5.6, -4.4], H: 1.75, sink: 0.12 },
      { of: 'erratic1', at: [6.6, 4.4], H: 1.3, sink: 0.14 },
      { of: 'tor1', at: [13, -7], H: 2.5, sink: 0.08 },
      { of: 'erratic1', at: [-10.5, 6.2], H: 1.9, sink: 0.12 },
      { of: 'slab0', at: [1.9, -4.7], H: 0.42, sink: 0.25 },
    ],
    families: [
      { at: [-5.6, -4.4], H: 0.8, n: 9 }, { at: [6.6, 4.4], H: 0.6, n: 7 }, { at: [3.6, -7.4], H: 0.95, n: 6 }, { at: [-2.9, 4.9], H: 0.62, n: 5 }, { at: [-10.5, 6.2], H: 0.9, n: 7 },
      { at: [0.6, 9.8], H: 1.05, n: 7 }, { at: [10.4, 0.6], H: 0.85, n: 6 }, { at: [-14.4, -4.4], H: 1.1, n: 6 }, { at: [7.2, 13.6], H: 1.2, n: 6 }, { at: [-6.4, 13.4], H: 1.15, n: 6 }, { at: [18, 3], H: 1.4, n: 6 },
    ],
    familyOf: ['boulder0', 'boulder1', 'boulder2', 'boulder3', 'block0', 'block3'], smallOf: ['boulder2', 'cobble0', 'cobble1', 'shard1'],
    strew: { n: 70, H: [0.07, 0.3], of: ['cobble0', 'cobble1', 'shard0', 'boulder2'], by: 0.75 },
    grass: (x, z, slope, rocky) => 1.15 - 0.55 * sstep(0.7, 1.3, slope) - 0.5 * rocky * tnoise(x * 0.8 + 3, z * 0.8 + 5),
    moss: 0.62,
  },
  // High, stony ground: grey monoliths split by the frost, tipped slabs, screes run out below them, and the thin grass that finds hold between
  scree: {
    seed: 23, stone: 'grey', crusts: ['mint', 'iron'], coats: [['moss', 0.95], ['lichen'], ['spots'], ['rust', 1, { line: 0.44, strong: 0.68, crease: 0.7, low: [0.35, 0.5] }]], foot: [0.98, 0.97, 0.86], k: [0.08, 0.85, 0.65], sward: [0.42, 1.4], lit: COAST, soil: ['#26262f', '#3b3a43', '#555154', '#746c65', '#948a7a', '#b3a78f', '#cfc3a8', '#e8dec6'],
    roll: 1.3, keep: 0.75, lie: 1.2,
    hills: [
      { at: [9.5, -13.8], r: [21, 17], turn: -20, h: 3.4, flat: 0.15 },
      { at: [-10.5, 11], r: [18, 15], turn: 30, h: -2.6, flat: 0.2 },
      { at: [-15, -8], r: [10, 10], turn: 14, h: 2.2, flat: 0.25 },
      { at: [14.5, 9.5], r: [10, 9], turn: 30, h: 2.0, flat: 0.25 },
    ],
    scarps: [
      { at: -1.7, rise: 1.3, share: 0.7, of: ['cliff1', 'block0', 'cliff2', 'block3'], over: [1.15, 1.6] },
      { at: -0.7, rise: 0.95, share: 0.65, of: ['block0', 'cliff2', 'slab1', 'block3'], over: [1.15, 1.6] },
      { at: 0.85, rise: 0.95, share: 0.65, of: ['block0', 'cliff1', 'slab1', 'cliff2', 'block3'], over: [1.15, 1.6] },
      { at: 1.85, rise: 1.9, share: 0.9, of: ['cliff0', 'cliff1', 'monolith1', 'monolith2', 'cliff2'], over: [1.15, 1.6] },
      { at: 2.85, rise: 1.7, share: 0.8, of: ['cliff0', 'cliff1', 'monolith0'], over: [1.15, 1.7] },
    ],
    pave: { n: 12, H: [0.4, 0.8], of: ['slab0', 'slab1', 'slab2', 'block1'], out: [0.2, 0.45] },
    talus: { of: ['block0', 'block1', 'block2', 'block3', 'slab1', 'shard0', 'shard1', 'shard2', 'plate0'], n: 2.1, H: [0.12, 0.75] },
    big: [
      { of: 'monolith2', at: [6.2, -9.4], H: 3.9, face: 110, sink: 0.08 },
      { of: 'monolith0', at: [8.7, -10.2], H: 4.6, face: 80, sink: 0.08 },
      { of: 'monolith1', at: [4.0, -10.8], H: 3.0, face: 130, sink: 0.08 },
      { of: 'leaning0', at: [-8.8, -2.6], H: 2.2, yaw: 200, sink: 0.12 },
      { of: 'leaning1', at: [-10.4, 1.6], H: 1.9, yaw: 230, sink: 0.12 },
      { of: 'monolith1', at: [12.4, 7.6], H: 2.9, face: 200, sink: 0.1 },
      { of: 'monolith0', at: [14.0, 9.2], H: 3.3, face: 230, sink: 0.1 },
      { of: 'leaning0', at: [-3.4, 13.2], H: 1.7, yaw: 100, sink: 0.14 },
      { of: 'slab2', at: [3.4, 3.4], H: 0.36, sink: 0.25 },
      { of: 'slab0', at: [-3.6, -4.6], H: 0.5, sink: 0.2 },
    ],
    families: [
      { at: [5.8, -7.2], H: 1.0, n: 12 }, { at: [-6.6, -1.2], H: 0.9, n: 11 }, { at: [-3.6, -4.6], H: 0.7, n: 8 }, { at: [3.4, 3.4], H: 0.5, n: 7 }, { at: [9.6, 5.6], H: 1.0, n: 10 }, { at: [-3.4, 11.4], H: 0.9, n: 9 },
      { at: [0.4, -10.2], H: 1.2, n: 10 }, { at: [-8.4, 7.2], H: 1.0, n: 8 }, { at: [5.2, 11.8], H: 1.1, n: 9 }, { at: [-14.2, 5.4], H: 1.3, n: 8 }, { at: [16.4, -2.4], H: 1.3, n: 9 },
    ],
    familyOf: ['block0', 'block1', 'block2', 'block3', 'slab0', 'slab1', 'plate1'], smallOf: ['shard0', 'shard1', 'shard2', 'block2', 'plate0'],
    strew: { n: 230, H: [0.05, 0.32], of: ['shard0', 'shard1', 'shard2', 'cobble1'], by: 0.8 },
    grass: (x, z, slope, rocky) => 0.36 + 0.9 * (tfbm(x * 0.21 + 31, z * 0.21 + 8) - 0.42) * 1.6 + 0.35 * (tnoise(x * 0.9 + 4, z * 0.9 + 12) - 0.5) - 0.35 * sstep(0.5, 1.1, slope) - 0.42 * rocky,
    moss: 0.3,
  },
  // A bowl of orange sand between towering cliffs of bedded sandstone (canyon.js); at both its ends the sand winds on out of it, past a tower
  mesa: {
    seed: 37, stone: 'red', crusts: ['varnish', 'rust'], coats: [['varnish'], ['dust', 1, { line: 0.55, broad: 0.7, dab: 0.08, low: [-0.9, 0.14], edge: -0.4, share: 0.25, loose: { rim: 0.34, deep: 0.11, line: 0.014, soft: 0.012, shape: 1.5, shade: 0.5 } }]], foot: [1.08, 0.94, 0.84], k: [0.05, 0.8, 0.6], lit: DESERT, rich: 0.13, tuft: [-34, 0.85, 1.05], sand: true, soil: null, wide: 60,
    roll: 0.5, keep: 1, lie: 0.62, meet: 0.4,
    // the line its cliffs stand on, from above (m; x to the right, z toward whoever looks at yaw 0): down one side, up the other. bed: where the water would run, and the sand lies lowest;
    // ridges: its dunes, by their crests { at, h (m), wide: how far their easy side reaches (m) }, their steep sides to the right as one goes along
    canyon: {
      at: [[-19, -40], [-14, -30], [-10, -22.5], [-6.6, -17.5], [-5.0, -13.4], [-6.0, -10.2], [-8.2, -7.6], [-8.9, -4], [-8.2, -0.6], [-6.9, 2.6], [-7.3, 6.4], [-6.0, 10], [-4.6, 13.4], [-3.4, 18], [-0.5, 24], [2.5, 31], [6, 40],
        [21, 40], [15, 30], [11, 23], [8.2, 17.6], [6.9, 13.6], [7.9, 10], [8.3, 6.2], [7.0, 2.4], [6.3, -1.4], [6.0, -5], [7.1, -8.6], [5.6, -12.4], [4.4, -16], [1.6, -20.6], [-1.6, -27], [-5, -40]],
      bed: [[-12, -30], [-6.6, -22], [-1.6, -16.5], [-1.2, -11.5], [2.2, -7.4], [1.6, -3.4], [-1.8, 0.6], [-1.4, 5], [2.0, 9], [2.6, 14], [4, 20], [8, 30]],
      ridges: [
        { at: [[-3.0, 10.4], [0.6, 7.6], [3.4, 4.6], [4.2, 1.2], [3.7, -2.2]], h: 1.0, wide: 3.6 },
        { at: [[-6.4, 6.6], [-4.7, 3.7], [-4.5, 0.6], [-5.5, -2.0]], h: 1.05, wide: 2.8 },
        { at: [[-5.4, -14.6], [-3.4, -11.6], [-1.2, -9.4], [0.4, -8.4]], h: 1.0, wide: 3.2 },
      ],
    },
    hills: [],
    scarps: [],
    pave: { n: 0, H: [0.5, 0.9], of: ['dome0', 'dome1'], out: [0.2, 0.4] },
    talus: { of: ['wedge0', 'wedge1', 'shard0', 'shard1'], n: 0, H: [0.12, 0.5] },
    big: [
      { of: 'layered0', at: [-4.7, -4.6], H: 2.5, yaw: 24, sink: 0.05 },
      // the towers the sand winds out past
      { of: 'buttress1', at: [-0.4, -17.6], top: 9.5, r: [1.7, 1.4], face: 110 },
      { of: 'buttress3', at: [2.6, 18.2], top: 8.5, r: [1.6, 1.3], face: 250 },
      // what has come down off the cliffs
      { of: 'hulk1', at: [4.9, -7.2], H: 1.9, sink: 0.16 },
      { of: 'wedge2', at: [5.6, 4.4], H: 1.35, sink: 0.14 },
      { of: 'hulk0', at: [-5.2, 7.9], H: 1.7, sink: 0.16 },
      { of: 'hulk2', at: [-2.4, -13.4], H: 1.5, sink: 0.2 },
    ],
    families: [
      { at: [4.9, -7.2], H: 0.8, n: 7 }, { at: [5.6, 4.4], H: 0.6, n: 6 }, { at: [-5.2, 7.9], H: 0.75, n: 7 }, { at: [-4.7, -4.6], H: 0.55, n: 5 }, { at: [5.0, -2.6], H: 0.5, n: 4 }, { at: [-0.4, -17.6], H: 0.9, n: 6 }, { at: [2.6, 18.2], H: 0.9, n: 6 },
    ],
    familyOf: ['wedge0', 'wedge1', 'wedge2', 'wedge3', 'boulder0', 'boulder2'], smallOf: ['shard0', 'shard1', 'cobble0', 'cobble1'],
    strew: { n: 46, H: [0.05, 0.24], of: ['shard0', 'shard1', 'cobble0'], by: 0.8 },
    // (dry tufts: a few together along the bed, and where the cliffs and the rocks hold what damp there is)
    grass: (x, z, slope, rocky, h, damp, inland) => clamp(Math.max(0.62 * damp, 0.7 * sstep(4.6, 2.4, inland), 0.8 * rocky - 0.1)) * sstep(0.46, 0.64, tfbm(x * 0.24 + 17, z * 0.24 + 3)) * (1 - sstep(0.3, 0.5, slope)),
    moss: 0.5,
  },
  // A headland in winter, high over a valley: sheer drops on three of its sides, a great crag behind it, bare rock and deep snow between
  frost: {
    seed: 53, stone: 'umber', crusts: ['streak', 'rust'], deep: 0.16, foot: [0.96, 1.0, 1.08], k: [0.08, 0.95, 0.65], lit: WINTER, snow: true, soil: null, wide: 76,
    coats: [['rust', 1, { line: 0.54, strong: 0.45, up: -0.2, crease: 0.3, low: [0, 0.5], down: 0.5 }], ['varnish', 1, { line: 0.5, strong: 0.72, up: -0.6, low: [0, 0.4], down: 1.3 }], ['snow', 1, { line: 0.7, broad: 0.62, dab: 0.2, up: 1.15 }]],
    roll: 1.0, keep: 1, lie: 0.85, meet: 0.6, look: (r) => 0.5 * r - 0.4,
    // its edge, from above (m; x to the right, z toward whoever looks at yaw 0), and what it falls away to
    edge: {
      at: [[34, -20], [17, -12.5], [9.5, -9], [3.8, -7.4], [-0.8, -5.6], [-4.6, -6.9], [-8.4, -5.0], [-9.4, -1.4], [-7.4, 1.0], [-5.2, 2.4], [-4.8, 4.8], [-1.6, 6.4], [2.8, 5.6], [7.4, 7.2], [13, 10.6], [34, 20]],
      deep: 24, vale: 58, // (how far down past it the land counts as lying; how deep the valley's floor lies: valley.js. The rock in between: cliff.js)
    },
    hills: [
      { at: [17, -2], r: [11.5, 13], turn: 0, h: 3.0, flat: 0.3 },
      { at: [6.6, -5.4], r: [5, 4.2], turn: 24, h: 0.8, flat: 0.15 },
      { at: [-6.6, -3.2], r: [4.6, 4], turn: 0, h: 0.8, flat: 0.1 },
      { at: [-1, 3.4], r: [5, 3.4], turn: 10, h: -0.55, flat: 0.1 },
    ],
    scarps: [],
    pave: { n: 6, H: [0.7, 1.2], of: ['outcrop0', 'outcrop1', 'outcrop2'], out: [0.28, 0.45] },
    talus: { of: ['wedge0', 'wedge1', 'shard0'], n: 0, H: [0.2, 0.85] },
    big: [
      // the great crag: a wall that looks at the middle, and what towers behind it
      { of: 'face1', at: [8.7, -4.4], top: 4.1, r: [3.0, 1.8], face: 158 },
      { of: 'buttress1', at: [9.3, 0.2], top: 4.6, r: [2.7, 2.0], face: 182 },
      { of: 'crag1', at: [8.9, 4.4], top: 3.7, r: [2.5, 2.0], face: 205 },
      { of: 'crag0', at: [12.6, -2.2], top: 6.4, r: [3.4, 3.0], face: 180 },
      { of: 'buttress3', at: [13.0, -7.2], top: 6.3, r: [3.0, 2.4], face: 165 },
      { of: 'crag2', at: [13.8, 4.2], top: 6.8, r: [3.4, 3.0], face: 190 },
      { of: 'buttress0', at: [17.4, -1], top: 8.6, r: [4.4, 3.6], face: 180 },
      // what has come down off it, large as a house
      { of: 'hulk1', at: [6.3, -1.6], top: 2.5, r: [1.7, 1.4] },
      // and what stands out on the headland
      { of: 'outcrop1', at: [-5.1, -3.7], H: 2.5, face: 60, sink: 0.16 },
      { of: 'hulk0', at: [4.5, 4.3], top: 2.5, r: [1.75, 1.5] },
      { of: 'crag2', at: [3.0, -6.0], top: 3.0, r: [1.35, 1.2] },
    ],
    // other great rocks out over the valley: top: how high their heads stand
    stacks: [
      { of: 'crag1', at: [-14.6, -11.4], top: -0.6, H: 25, r: [3.6, 2.7] }, { of: 'buttress1', at: [-11.6, -14.2], top: -4.2, H: 21, r: [4.1, 3.1] }, { of: 'buttress3', at: [-3.4, -17.6], top: -3.4, H: 22, r: [4.9, 3.3] }, { of: 'crag0', at: [-18.6, 4.6], top: -2.6, H: 23, r: [4.6, 3.4] },
      { of: 'buttress2', at: [-15.4, 8.2], top: -6.5, H: 19, r: [3.4, 2.2] }, { of: 'crag2', at: [-9.6, 15.6], top: -3.8, H: 22, r: [4.1, 3.0] }, { of: 'crag0', at: [5.6, -23], top: -6.5, H: 20, r: [4.8, 4.0] }, { of: 'buttress1', at: [3.6, 18.6], top: -5.4, H: 20, r: [5.7, 4.5] },
      { of: 'crag1', at: [-29, -22], top: -8, H: 19, r: [5.8, 4.4] }, { of: 'crag2', at: [-34, -3], top: -9, H: 18, r: [6.8, 5.2] }, { of: 'buttress3', at: [-28, 20], top: -9, H: 18, r: [7.0, 6.1] }, { of: 'crag0', at: [-13, -37], top: -10, H: 17, r: [6.6, 4.3] }, { of: 'crag1', at: [-6, 35], top: -10, H: 17, r: [7.3, 5.5] }, { of: 'crag2', at: [20, -38], top: -9, H: 18, r: [6.1, 4.0] }, { of: 'crag0', at: [22, 34], top: -9, H: 18, r: [5.6, 3.7] },
      { of: 'hulk1', at: [-44, -28], top: -15, H: 12, r: [5.6, 3.7] }, { of: 'crag1', at: [-50, 14], top: -14, H: 13, r: [6.6, 5.6] }, { of: 'hulk0', at: [-26, 46], top: -16, H: 11, r: [7.5, 5.0] }, { of: 'crag2', at: [-30, -52], top: -13, H: 14, r: [7.5, 6.5] }, { of: 'crag0', at: [2, -58], top: -14, H: 13, r: [7.5, 6.5] }, { of: 'crag1', at: [8, 58], top: -14, H: 13, r: [6.1, 4.0] },
    ],
    families: [
      { at: [-4.9, -3.6], H: 0.8, n: 7 }, { at: [4.4, 4.0], H: 0.7, n: 6 }, { at: [2.9, -5.6], H: 0.8, n: 5 }, { at: [7.4, 0.8], H: 1.1, n: 7 }, { at: [-3.4, 3.2], H: 0.62, n: 5 }, { at: [7.6, -4.6], H: 0.9, n: 6 },
    ],
    familyOf: ['wedge0', 'wedge1', 'wedge2', 'wedge3', 'boulder0', 'boulder2'], smallOf: ['shard0', 'shard1', 'shard2', 'cobble0'],
    strew: { n: 70, H: [0.07, 0.3], of: ['shard0', 'shard1', 'shard2', 'cobble0'], by: 0.8 },
    grass: (x, z, slope, rocky) => sstep(0.42, 0.66, 0.6 * tfbm(x * 0.2 + 9, z * 0.2 + 31) + 0.4 * tfbm(x * 0.62 + 5, z * 0.62 + 77)) * (1 - 0.6 * rocky) * (1 - sstep(0.35, 0.7, slope)),
    moss: 0.4,
  },
}

// how a map's rocks are painted (stones.js: wear)
export function cragLook(map, ROW) {
  const S = CRAGS[map]
  return { rows: { stone: ROW.stone, stone2: ROW.stone2, stone3: ROW.stone3, crust: ROW.crust, crust2: ROW.crust2, moss: ROW.moss, cover: ROW.snow }, coats: S.coats, deep: S.deep ?? 0, k: S.k, foot: S.foot, meet: S.meet ?? 1, joins: true, as: S.sand ? 'sandy' : S.edge ? 'high' : 'dry', wets: Boolean(S.sand), seen: true } // (the Rocky Dunes have pools in the rain)
}
// Their colours at this hour (rows of the ramp by name: species.js): as they are by day, in the light that this hour's ground lies in. clear: how clear the sky is;
// grass: the grass's ramp now (moss turns with it, half the way)
export function cragRamps(P, map, hour, clear = 1, grass = null) {
  const S = CRAGS[map], noon = keyAt(P, 12, 1, 1, S.lit).cover, now = keyAt(P, hour, 1, 1, S.lit).cover // (by the light of the map whose hours it has)
  const at = (ramp, keep) => { const r = relight(ramp, noon, now, keep); return clear < 1 ? overcast(r, 0.6 * (1 - clear)) : r }
  // (rich: its light tones deeper and more of its own colour by so much, so that the sand lying on it is told from it)
  const own = (ramp) => (S.rich ? ramp.map((c, i) => { const [L, a, b] = oklab(c), k = (S.rich * i) / (ramp.length - 1); return fromOklab([L * (1 - 0.42 * k), a * (1 + 2.6 * k), b * (1 + 1.1 * k)]) }) : ramp)
  const stone = STONES[S.stone], mixed = (a, b, t) => a.map((c, i) => { const p = oklab(c), q = oklab(b[i]); return fromOklab(p.map((v, k) => lerp(v, q[k], t))) })
  // (tuft: its grass is dry, straw and olive, and stays that at every hour: as light as the hour's, in midday's hues by the hour's light. The hour's own turn green toward evening)
  const dry = S.tuft && at(turn(keyAt(P, 12, 1, 1, S.lit).palette, S.tuft), 0.12).map((c, i) => { const [L, a, b] = oklab(c), l = oklab(turn(grass, S.tuft)[i])[0], k = Math.min(l / Math.max(L, 0.01), 1); return fromOklab([l, a * k, b * k]) })
  return { ...(dry && { stormgrass: dry }), stone: at(own(stone.ramp), stone.keep), stone2: at(own(stone.piles[0]), stone.keep), stone3: at(own(stone.piles[1]), stone.keep), crust: at(CRUSTS[S.crusts[0]]), crust2: at(CRUSTS[S.crusts[1]]), moss: grass ? mixed(at(CRUSTS.moss), grass, 0.45) : at(CRUSTS.moss), soil: at(S.soil ?? stone.ramp) }
}

// The Rocky Dunes' own hour k (keyAt, of the Dunes'), changed in place: its sand, and the air over that
export function redSand(P, k, hour) {
  const noon = keyAt(P, 12, 1, 1, DESERT).cover, toward = (a, b, t) => { const p = oklab(a), q = oklab(b); return fromOklab(p.map((v, i) => lerp(v, q[i], i ? t : 0.3 * t))) }
  const was = k.cover
  k.cover = relight(RED_SAND, noon, was, 0.2)
  k.bg = toward(k.bg, k.cover[5], 0.5)
  if (k.dust) k.dust = toward(k.dust, k.cover[4], 0.55)
  if (k.corner) k.corner = toward(k.corner, k.cover[1], 0.4)
}

// ---- the plan, as it is read: each point weighs on the nine round it, so nothing in it has an edge (as cragPlan in shaders.js) ----
let plan = null
export function cragAt(x, z, ch) {
  if (!plan) return 0
  const n = CRAG.n, u = clamp(((x + CRAG.size / 2) / CRAG.size) * n - 0.5, 1, n - 2), v = clamp(((z + CRAG.size / 2) / CRAG.size) * n - 0.5, 1, n - 2)
  const i = Math.min(n - 2, Math.floor(u + 0.5)), j = Math.min(n - 2, Math.floor(v + 0.5)), f = u - i, g = v - j
  const x0 = 0.5 * (0.5 - f) * (0.5 - f), x1 = 0.75 - f * f, x2 = 0.5 * (0.5 + f) * (0.5 + f), z0 = 0.5 * (0.5 - g) * (0.5 - g), z1 = 0.75 - g * g, z2 = 0.5 * (0.5 + g) * (0.5 + g)
  const k = ((j - 1) * n + i - 1) * 4 + ch, w = n * 4
  return z0 * (x0 * plan[k] + x1 * plan[k + 4] + x2 * plan[k + 8]) + z1 * (x0 * plan[k + w] + x1 * plan[k + w + 4] + x2 * plan[k + w + 8]) + z2 * (x0 * plan[k + 2 * w] + x1 * plan[k + 2 * w + 4] + x2 * plan[k + 2 * w + 8])
}
export const cragH = (x, z) => cragAt(x, z, 0)
// how well grass grows at world (x, z) (0..1): on the sand in tussocks (as cragVeg in shaders.js)
export function cragVeg(x, z) {
  const dens = cragAt(x, z, 1), t0 = 0.73 - 0.36 * dens
  return sstep(t0, t0 + 0.07, tfbm((x + CRAG_LAND[0]) * 1.25 + 5, (z + CRAG_LAND[1]) * 1.25 + 11)) * sstep(0.04, 0.2, dens)
}

// ---- laid out ------------------------------------------------------------------------------------------------
// A headland's rim: a closed line through its points, rounded off between them; how far in from it any place lies (m, less than 0: past it), read off a grid
function rimOf(at, size) {
  const n = at.length, pts = []
  for (let i = 0; i < n; i++) {
    const [p, q, r, s] = [at[(i + n - 1) % n], at[i], at[(i + 1) % n], at[(i + 2) % n]], m = Math.ceil(Math.hypot(r[0] - q[0], r[1] - q[1]) / 0.35)
    for (let k = 0; k < m; k++) { const t = k / m; pts.push([0, 1].map((c) => 0.5 * (2 * q[c] + (r[c] - p[c]) * t + (2 * p[c] - 5 * q[c] + 4 * r[c] - s[c]) * t * t + (3 * q[c] - p[c] - 3 * r[c] + s[c]) * t * t * t))) }
  }
  // (uneven, as rock breaks)
  const line = pts.map(([x, z], i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, out = 1.3 * (tfbm(x * 0.4 + 7, z * 0.4 + 3) - 0.5); return [x + ((b[1] - a[1]) / l) * out, z - ((b[0] - a[0]) / l) * out] })
  const N = 200, grid = new Float32Array(N * N), c = size / (N - 1)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * c - size / 2, z = j * c - size / 2
    let best = 1e9, inside = false
    for (let k = 0, o = line.length - 1; k < line.length; o = k++) {
      const p = line[k], q = line[o], d = (p[0] - x) ** 2 + (p[1] - z) ** 2
      if (d < best) best = d
      if (p[1] > z !== q[1] > z && x < ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0]) inside = !inside
    }
    grid[j * N + i] = Math.sqrt(best) * (inside ? 1 : -1)
  }
  const inland = (x, z) => {
    const u = clamp((x + size / 2) / c, 0, N - 1.001), v = clamp((z + size / 2) / c, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j
    return lerp(lerp(grid[j * N + i], grid[j * N + i + 1], f), lerp(grid[(j + 1) * N + i], grid[(j + 1) * N + i + 1], f), g)
  }
  return { line, inland }
}
const giant = (name) => SHAPES[SHAPE[name]].size === 'giant'
export const crags = { tex: null, map: '', rocks: [], stacks: [], kit: [], spec: null, inland: null, rim: null, lip: null }
export function openCrag(map) {
  if (crags.map === map) return crags
  const S = CRAGS[map], n = CRAG.n, size = CRAG.size, cell = size / n, r01 = rng(S.seed * 7919), at = (i) => (i + 0.5) * cell - size / 2
  const ring = S.edge ?? S.canyon, rim = ring ? rimOf(ring.at, size) : null, inland = rim ? rim.inland : () => 99, bowl = S.canyon ? bowlOf(S.canyon, inland) : null // (inland: in a canyon, how far out from the foot of its cliffs)
  const soft = new Float32Array(n * n), rest = new Float32Array(n * n), data = new Float32Array(n * n * 4)
  // ---- the soft land: how many steps up it is, and what else there is to it (m) ----
  const hills = S.hills.map((o) => ({ ...o, c: Math.cos((o.turn ?? 0) * D), s: Math.sin((o.turn ?? 0) * D) }))
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = at(i), z = at(j), px = x + CRAG_LAND[0], pz = z + CRAG_LAND[1], r = Math.hypot(x, z)
    // (their outlines are uneven: the land is read a little aside from where it is)
    const wx = x + 5.2 * (tfbm(px * 0.085 + 3, pz * 0.085 + 7) - 0.5) + 1.7 * (tfbm(px * 0.3 + 13, pz * 0.3 + 2) - 0.5), wz = z + 5.2 * (tfbm(px * 0.085 + 43, pz * 0.085 + 17) - 0.5) + 1.7 * (tfbm(px * 0.3 + 53, pz * 0.3 + 22) - 0.5)
    let h = 0, low = 0, sand = 0
    for (const o of hills) {
      const dx = wx - o.at[0], dz = wz - o.at[1], d = Math.hypot((dx * o.c + dz * o.s) / o.r[0], (-dx * o.s + dz * o.c) / o.r[1])
      if (d < 1) { const q = Math.abs(o.h) * (1 - sstep(o.flat, 1, d)); if (o.h < 0) low = Math.max(low, q) + 0.3 * Math.min(low, q); else h = Math.max(h, q) + 0.3 * Math.min(h, q) }
    }
    for (const o of S.dunes ?? []) sand += dune(o, wx, wz)
    soft[j * n + i] = h - low
    rest[j * n + i] = sand * sstep(1.5, 6, r) + S.roll * (tfbm(px * 0.1 + 4, pz * 0.1 + 9) - 0.5) + 0.22 * (tfbm(px * 0.33 + 21, pz * 0.33) - 0.5)
  }
  // ---- where it breaks ----
  const REACH = 33 // (m from the middle: past that nothing is seen)
  const slope = (i, j) => {
    const a = Math.max(i - 1, 0), b = Math.min(i + 1, n - 1), c = Math.max(j - 1, 0), d = Math.min(j + 1, n - 1)
    return [(soft[j * n + b] - soft[j * n + a]) / ((b - a) * cell), (soft[d * n + i] - soft[c * n + i]) / ((d - c) * cell)]
  }
  const pick = (a) => a[Math.floor(r01() * a.length) % a.length], among = (a, b) => lerp(a, b, r01())
  const grid = (A, x, z) => { // (between its points)
    const u = clamp((x + size / 2) / cell - 0.5, 0, n - 1.001), v = clamp((z + size / 2) / cell - 0.5, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j
    return lerp(lerp(A[j * n + i], A[j * n + i + 1], f), lerp(A[(j + 1) * n + i], A[(j + 1) * n + i + 1], f), g)
  }
  // whether scarp k is rock at (x, z), or has worn down to a slope
  const walled = (k, x, z) => tfbm((x + CRAG_LAND[0]) * 0.13 + 19 * k + 5, (z + CRAG_LAND[1]) * 0.13 + 31 * k + 3) < 0.5 + 0.3 * (S.scarps[k].share - 0.5)
  // Its walls: along each line where the land breaks, one piece after another, large ones first and lesser ones in what is left between them. dx, dz: down the hill; len: half its length
  const walls = []
  S.scarps.forEach((s, k) => {
    const on = [], line0 = s.at
    for (let j = 1; j < n - 1; j += 2) for (let i = 1; i < n - 1; i += 2) {
      const a = soft[j * n + i] - line0, b = soft[j * n + i + 2] - line0, c = soft[Math.min(j + 2, n - 1) * n + i] - line0
      if (a * b < 0) on.push([at(i) + (2 * cell * a) / (a - b), at(j)])
      if (a * c < 0) on.push([at(i), at(j) + (2 * cell * a) / (a - c)])
    }
    const line = on.filter(([x, z]) => Math.hypot(x, z) < REACH && walled(k, x, z)).map(([x, z]) => ({ x, z, by: r01() })).sort((a, b) => a.by - b.by), had = []
    for (const scale of [1, 0.72, 0.5]) for (const p of line) {
      const gx = (grid(soft, p.x + 0.6, p.z) - grid(soft, p.x - 0.6, p.z)) / 1.2, gz = (grid(soft, p.x, p.z + 0.6) - grid(soft, p.x, p.z - 0.6)) / 1.2, g = Math.hypot(gx, gz)
      if (g < 0.05) continue
      const shape = pick(s.of), asp = SHAPES[SHAPE[shape]].asp, step = s.rise + S.keep * g * 1.6, len = clamp(step * lerp(...s.over, 0.5) * asp[0] * among(0.85, 1.15) * scale, 0.5, 4.6)
      if (had.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 0.74 * (o.len + len)) || Math.hypot(p.x, p.z) < 2.4 + 0.3 * len) continue
      const w = { k, shape, step, x: p.x, z: p.z, dx: -gx / g, dz: -gz / g, len, over: among(...s.over) }
      had.push(w)
      walls.push(w)
    }
  })
  // The land: it rises through a scarp at once where a piece of wall holds it, and over a long slope where none does (sand has slipped down already behind the wall's low ends)
  const held = S.scarps.map(() => new Float32Array(n * n)), [e0, e1] = S.sand ? [0.4, 1.4] : [0.72, 0.9]
  for (const w of walls) {
    const R = w.len * 1.15 + 2.6, i0 = Math.max(0, Math.floor((w.x - R + size / 2) / cell)), i1 = Math.min(n - 1, Math.ceil((w.x + R + size / 2) / cell)), j0 = Math.max(0, Math.floor((w.z - R + size / 2) / cell)), j1 = Math.min(n - 1, Math.ceil((w.z + R + size / 2) / cell)), A = held[w.k]
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = at(i) - w.x, z = at(j) - w.z, a = Math.abs(-x * w.dz + z * w.dx), b = Math.abs(x * w.dx + z * w.dz), m = (1 - sstep(e0 * w.len, e0 * w.len + e1, a)) * (1 - sstep(1.4, 2.6, b))
      if (m > A[j * n + i]) A[j * n + i] = m
    }
  }
  const H = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [gx, gz] = slope(i, j), q = j * n + i, h = soft[q], g = Math.hypot(gx, gz)
    let up = S.keep * h + rest[q]
    if (bowl) up += bowl.land(at(i), at(j))
    S.scarps.forEach((s, k) => { const w = clamp((0.75 * s.rise * g) / S.lie, 0.03, 0.6); up += s.rise * lerp(sstep(s.at - 0.65, s.at + 0.65, h), sstep(s.at - w, s.at + w, h), held[k][q]) })
    H[q] = up
  }
  // (the middle stands at 0, as the other maps' lands do; what is higher keeps under what is looked over from there)
  const mid = H[(n / 2) * n + n / 2]
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = smin(H[j * n + i] - mid, (S.look ?? LOOK)(S.look ? Math.max(Math.hypot(at(i), at(j)), 2.4) : Math.hypot(at(i), at(j))) - (S.look ? 0 : 0.5), 0.9)
  const land = (x, z) => grid(H, x, z)
  const rise = (x, z, e = 0.25) => [(land(x + e, z) - land(x - e, z)) / (2 * e), (land(x, z + e) - land(x, z - e)) / (2 * e)]

  // ---- the rocks ----
  const rocks = []
  // set one down: of its shape, its foot's middle at (x, z), H m high. o: yaw (rad), sx, sz (how much longer and wider than its kind), sink (the share of it in the ground),
  // lean ([along, across], m for each m up), foot (where the ground at its foot is, if not under it), flip
  // (one stands on the lowest ground under it, near enough: none hangs in the air)
  function stand(x, z, L, W, c, sn) {
    let low = land(x, z), sum = low
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, u = Math.cos(a) * L * 0.8, v = Math.sin(a) * W * 0.8, g = land(x + u * c - v * sn, z + u * sn + v * c)
      low = Math.min(low, g)
      sum += g
    }
    return lerp(low, sum / 9, 0.2)
  }
  function put(shape, x, z, h, o = {}) {
    const s = SHAPES[SHAPE[shape]], yaw = o.yaw ?? r01() * TAU, L = h * s.asp[0] * (o.sx ?? among(0.86, 1.16)), W = h * s.asp[1] * (o.sz ?? among(0.86, 1.16)), c = Math.cos(yaw), sn = Math.sin(yaw)
    const y = o.foot ?? stand(x, z, L, W, c, sn)
    const k = { shape, x, z, y: y - (o.sink ?? 0.1) * h, H: h, L, W, yaw, lx: o.lean?.[0] ?? among(-0.07, 0.07), lz: o.lean?.[1] ?? among(-0.07, 0.07), flip: o.flip ?? (r01() < 0.5 ? -1 : 1), h: r01(), hue: among(-0.28, 0.28), share: clamp(S.moss + among(-0.45, 0.45)), tone: among(-0.035, 0.035), low: Math.min(h, giant(shape) ? 2.2 : 1.4), r: Math.sqrt(L * W) }
    rocks.push(k)
    return k
  }
  // whether one of r m can go at (x, z): not into another about as large, nor right in the middle
  const free = (x, z, r, k = 0.72) => Math.hypot(x, z) > 1.7 + r && inland(x, z) > 0.5 + 0.9 * r && rocks.every((o) => o.r < 0.45 * r || (o.r > 4 * r ? Math.hypot(o.x - x, o.z - z) > 0.62 * o.r : Math.hypot(o.x - x, o.z - z) > k * (o.r + r)))

  for (const b of S.big) {
    const yaw = b.yaw !== undefined ? b.yaw * D : b.face !== undefined ? Math.atan2(-Math.cos(b.face * D), Math.sin(b.face * D)) : undefined
    if (!b.r) { put(b.of, b.at[0], b.at[1], b.H, { yaw, sink: b.sink, sx: 1, sz: 1, lean: b.lean }); continue }
    // (or by how high its head stands and how far it reaches along and across: its foot well in the ground)
    const asp = SHAPES[SHAPE[b.of]].asp, h = 1.18 * (b.top - land(...b.at)) + 0.4
    put(b.of, b.at[0], b.at[1], h, { yaw, sx: b.r[0] / (h * asp[0]), sz: b.r[1] / (h * asp[1]), foot: b.top - h, sink: 0, lean: b.lean ?? [among(-0.04, 0.04), among(-0.04, 0.04)] })
  }
  // great rocks out beyond it, each down to its own heap in the valley (valeFoot in valley.js)
  const stacks = (S.stacks ?? []).map((s) => {
    const [x, z] = s.at, H1 = Math.max(s.H, s.top - (valeFoot(x, z, S.edge.vale) + 10)), asp = SHAPES[SHAPE[s.of]].asp
    put(s.of, x, z, H1, { sx: s.r[0] / (H1 * asp[0]), sz: s.r[1] / (H1 * asp[1]), foot: s.top - H1, sink: 0, lean: [among(-0.03, 0.03), among(-0.03, 0.03)] }).solid = true
    return { x, z, r: Math.sqrt(s.r[0] * s.r[1]), y: s.top - H1 }
  })
  // the walls' pieces: each from the lowest ground along its front to a good way over the highest behind it, its back in the hill
  for (const w of walls) {
    const asp = SHAPES[SHAPE[w.shape]].asp, by = (a, b) => land(w.x - w.dz * a * w.len + w.dx * b, w.z + w.dx * a * w.len + w.dz * b), r = Math.hypot(w.x, w.z)
    const low = Math.min(...[-0.75, 0, 0.75].flatMap((a) => [by(a, 0.7), by(a, 1.1)])), up = Math.max(by(-0.5, -0.8), by(0, -0.8), by(0.5, -0.8)), h = Math.min(up - low, 1.35 * w.step) * w.over + 0.14
    // (and no higher than the middle is seen over it)
    w.h = up - low < 0.25 ? 0 : clamp(Math.min(h, (Math.max(LOOK(r) + 0.3, 0.7 * r - 1.6) - low) / 0.9), 0.35, 5)
    if (!w.h) continue
    const wide = clamp(w.h * asp[1], 0.5, 1.35)
    put(w.shape, w.x + w.dx * (0.5 - 0.72 * wide), w.z + w.dz * (0.5 - 0.72 * wide), w.h, { yaw: Math.atan2(-w.dx, w.dz) + among(-0.2, 0.2), sx: clamp((w.len * 1.06) / (w.h * asp[0]), 0.6, 1.7), sz: (wide / (w.h * asp[1])) * among(0.95, 1.15), foot: low, sink: 0.1, flip: 1, lean: [among(-0.05, 0.05), among(-0.1, 0.02)] }).solid = true
  }
  // what has come down off them: the largest have rolled furthest
  const T = S.talus
  for (const w of walls) if (w.h) {
    const many = Math.round(T.n * (w.len * 1.6 + w.h) * among(0.4, 1.5))
    for (let i = 0; i < many; i++) {
      const u = r01() ** 0.8, out = 0.5 + u * (1.1 + 1.3 * w.h), a = among(-1.05, 1.05) * w.len, h = lerp(T.H[0], T.H[1], clamp(0.65 * u + 0.75 * r01() ** 2.2 - 0.18)) * lerp(0.75, 1.15, clamp(w.h / 2.5)), shape = pick(T.of)
      const x = w.x + w.dx * out - w.dz * a, z = w.z + w.dz * out + w.dx * a
      if (free(x, z, h * 0.9)) put(shape, x, z, h, { sink: among(0.08, 0.3), lean: [among(-0.2, 0.2), among(-0.2, 0.2)] })
    }
  }
  // one rock and its own round it: a second and a third a good deal smaller, then what is smaller still, close in
  for (const f of S.families) {
    const [X, Z] = f.at, lone = !rocks.some((o) => Math.hypot(o.x - X, o.z - Z) < 0.5 && o.H > f.H)
    let R = rocks.reduce((m, o) => (Math.hypot(o.x - X, o.z - Z) < 0.5 ? Math.max(m, o.r) : m), 0)
    if (lone && free(X, Z, f.H * 0.8, 0.5)) R = put(pick(S.familyOf), X, Z, f.H, { sink: among(0.1, 0.2) }).r
    const [gx, gz] = rise(X, Z, 0.8), down = Math.atan2(-gz, -gx), steep = clamp(Math.hypot(gx, gz) * 1.6)
    for (let i = 0; i < f.n; i++) for (let t = 0; t < 8; t++) {
      const lead = i < 2, h = f.H * (lead ? among(0.42, 0.66) : 0.42 * r01() ** 1.6 + 0.12), a = (r01() < steep ? down + among(-1, 1) : r01() * TAU), d = (R + h * 0.8) * among(0.86, lead ? 1.15 : 1.9)
      const x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d
      if (!free(x, z, h * 0.85, 0.66)) continue
      put(pick(h > 0.3 ? S.familyOf : S.smallOf), x, z, h, { sink: among(0.1, 0.32) })
      break
    }
  }
  // rock lying bare in the ground, most of it near the middle, where nothing much else stands
  const V = S.pave
  for (let i = 0, t = 0; i < V.n && t < V.n * 40; t++) {
    const a = r01() * TAU, d = lerp(2.2, 12, r01() ** 0.8), x = Math.cos(a) * d, z = Math.sin(a) * d, [gx, gz] = rise(x, z, 0.6), g = Math.hypot(gx, gz), h = among(...V.H)
    if (g > 0.4 || !free(x, z, h * 1.3, 0.8)) continue
    // (it lies as the land does)
    const yaw = r01() * TAU, c = Math.cos(yaw), s = Math.sin(yaw)
    put(pick(V.of), x, z, h, { yaw, foot: land(x, z) - h * (1 - among(...V.out)), sink: 0 }).bare = true
    i++
  }
  // how rocky it is round a point (0..1): by what stands there
  const rocky = new Float32Array(n * n)
  for (const o of rocks) {
    if (o.H < 0.3) continue
    const R = 1.2 * o.r + 1.1, i0 = Math.max(0, Math.floor((o.x - R + size / 2) / cell)), i1 = Math.min(n - 1, Math.ceil((o.x + R + size / 2) / cell)), j0 = Math.max(0, Math.floor((o.z - R + size / 2) / cell)), j1 = Math.min(n - 1, Math.ceil((o.z + R + size / 2) / cell))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(at(i) - o.x, at(j) - o.z) / R
      if (d < 1) { const q = 1 - d * d, k = j * n + i; rocky[k] = 1 - (1 - rocky[k]) * (1 - clamp(0.35 + 0.5 * o.H) * q * q) }
    }
  }
  // and single stones, most of them near the rocks
  const E = S.strew
  for (let i = 0, t = 0; i < E.n && t < E.n * 30; t++) {
    const a = r01() * TAU, d = REACH * Math.sqrt(r01()) * among(0.7, 1), x = Math.cos(a) * d, z = Math.sin(a) * d
    if (r01() > lerp(1, clamp(grid(rocky, x, z) * 1.6), E.by)) continue
    const h = lerp(E.H[0], E.H[1], r01() ** 2.4)
    if (!free(x, z, h * 0.9, 0.9)) continue
    put(pick(E.of), x, z, h, { sink: among(0.12, 0.4) })
    i++
  }
  // ---- what the wind has banked up against them: sand, or snow ----
  const small = rocks.filter((o) => o.H < 0.6 && !o.solid && !o.bare), on = (o) => stand(o.x, o.z, o.L, o.W, Math.cos(o.yaw), Math.sin(o.yaw)), was = small.map(on)
  if (S.sand || S.snow) {
    const add = new Float32Array(n * n)
    for (const o of rocks) {
      if (o.H < 0.45 || o.solid || o.bare) continue
      const r = Math.min(o.r, 2.6), hi = (S.snow ? 0.3 : 0.24) * Math.min(o.H, 1.6) ** 0.8, R = 3.4 * r + 0.6, i0 = Math.max(0, Math.floor((o.x - R + size / 2) / cell)), i1 = Math.min(n - 1, Math.ceil((o.x + R + size / 2) / cell)), j0 = Math.max(0, Math.floor((o.z - R + size / 2) / cell)), j1 = Math.min(n - 1, Math.ceil((o.z + R + size / 2) / cell))
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = at(i) - o.x, dz = at(j) - o.z, a = (dx * WIND[0] + dz * WIND[1]) / r, b = (-dx * WIND[1] + dz * WIND[0]) / r
        // (a bank before it, with a hollow swept out right at its foot; and a tail in its lee)
        const front = 0.85 * Math.exp(-(((a + 1.5) / 0.62) ** 2) - (b / 1.0) ** 2), tail = a > 0 ? 1.0 * Math.exp(-(((a - 1.15) / 1.0) ** 2) - (b / (0.72 + 0.1 * a)) ** 2) : 0
        add[j * n + i] += (hi * Math.max(front, tail)) ** 3 // (where two run together neither has an edge)
      }
    }
    for (let i = 0; i < n * n; i++) H[i] += Math.cbrt(add[i])
  }
  // (the snow sinks a little toward a rim: as rimSag in shaders.js)
  if (S.edge) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] -= 0.26 * sstep(1.7, -0.1, inland(at(i), at(j)))
  // (the small stones lie on all that: they were set down before it was there, and would be buried)
  small.forEach((o, i) => { o.y += on(o) - was[i] })
  // ---- kept ----
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = at(i), z = at(j)
    const a = Math.max(i - 1, 0), b = Math.min(i + 1, n - 1), c = Math.max(j - 1, 0), d = Math.min(j + 1, n - 1), s = Math.hypot(H[j * n + b] - H[j * n + a], H[d * n + i] - H[c * n + i]) / (2 * cell)
    data[k * 4] = S.edge ? lerp(-S.edge.deep, H[k], sstep(-0.6, 0.05, inland(x, z))) : H[k]
    data[k * 4 + 1] = clamp(S.grass(x + CRAG_LAND[0], z + CRAG_LAND[1], s, rocky[k], H[k], bowl ? bowl.damp(x, z) : 0, inland(x, z))) * (bowl ? sstep(1.9, 2.7, inland(x, z)) : sstep(0.3, 1.2, inland(x, z)))
    data[k * 4 + 2] = S.edge ? H[k] : rocky[k]
    data[k * 4 + 3] = S.edge ? clamp(inland(x, z), -8, 8) : s
  }
  if (!crags.tex) crags.tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType)
  crags.tex.image.data = data
  crags.tex.needsUpdate = true
  plan = data
  Object.assign(crags, { map, spec: S, rocks, stacks, inland, rim: rim?.line ?? null, lip: (x, z) => grid(H, x, z), kit: [...new Set(rocks.map((o) => o.shape))] })
  return crags
}
// The sand between a canyon's cliffs: a bowl. It lies lowest along its bed, runs up against the cliffs in banks, higher here than there, rises toward both ends, and carries a few dunes
function bowlOf(C, inland) {
  const smooth = (at) => { const out = []; for (let i = 0; i < at.length - 1; i++) { const p = at[Math.max(0, i - 1)], q = at[i], r = at[i + 1], s = at[Math.min(at.length - 1, i + 2)]; for (let k = 0; k < 8; k++) { const t = k / 8; out.push([0, 1].map((c) => 0.5 * (2 * q[c] + (r[c] - p[c]) * t + (2 * p[c] - 5 * q[c] + 4 * r[c] - s[c]) * t * t + (3 * q[c] - p[c] - 3 * r[c] + s[c]) * t * t * t))) } } return [...out, at.at(-1)] }
  // how far off a line (x, z) is, on which side of it (over 0: to its right), and how far along it (0 .. 1)
  const by = (L, x, z) => {
    let best = 1e9, side = 1, along = 0
    for (let i = 0; i < L.length - 1; i++) {
      const [ax, az] = L[i], bx = L[i + 1][0] - ax, bz = L[i + 1][1] - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)), dx = x - ax - bx * t, dz = z - az - bz * t, d = dx * dx + dz * dz
      if (d < best) { best = d; side = bx * dz - bz * dx > 0 ? 1 : -1; along = (i + t) / (L.length - 1) }
    }
    return [Math.sqrt(best), side, along]
  }
  const bed = smooth(C.bed), ridges = C.ridges.map((r) => ({ ...r, line: smooth(r.at) }))
  const crest = (r, x, z) => {
    const [d, side, along] = by(r.line, x, z)
    if (d > r.wide + 1.5) return 0
    const h = r.h * Math.sin(Math.PI * clamp(along * 0.94 + 0.03)) ** 0.8 * (0.82 + 0.36 * tnoise(along * 5 + 3, r.h * 7))
    if (side < 0) { const t = d / (r.wide * (0.6 + 0.4 * h / r.h)); return t >= 1 ? 0 : h * (0.5 + 0.5 * Math.cos(Math.PI * t)) ** 0.85 }
    // (its steep side: as steeply as sand lies)
    const s = h - 0.62 * (d < 0.2 ? (d * d) / 0.4 : d - 0.1), f = 0.3 * h + 1e-3
    return s > f ? s : s > -f ? ((s + f) * (s + f)) / (4 * f) : 0
  }
  return {
    land(x, z) {
      const d = inland(x, z), r = Math.hypot(x, z), px = x + CRAG_LAND[0], pz = z + CRAG_LAND[1]
      const bank = lerp(0.35, 1.7, sstep(0.34, 0.66, tfbm(px * 0.12 + 31, pz * 0.12 + 5))) * sstep(4.6, 0.2, d) ** 1.4 - 0.5 * sstep(-1.2, -4, d)
      return bank - 0.55 * sstep(3.0, 0.4, by(bed, x, z)[0]) + 1.3 * sstep(9, 25, r) * sstep(-2.5, 0, d) + ridges.reduce((s, q) => s + crest(q, x, z), 0)
    },
    // how near its bed is (0 .. 1)
    damp: (x, z) => sstep(3.4, 1.0, by(bed, x, z)[0]),
  }
}
// a dune: up the wind's way at an easy slope, over a bowed crest, and down as steeply as sand lies
function dune(o, x, z) {
  const dx = x - o.at[0], dz = z - o.at[1], u0 = dx * WIND[0] + dz * WIND[1], v = (-dx * WIND[1] + dz * WIND[0]) / o.r[0]
  if (Math.abs(v) >= 1) return 0
  const tall = (1 - v * v) ** 1.2, h = o.h * tall, u = u0 - 0.28 * o.r[1] * v * v * 1.6
  if (u < 0) { const t = -u / (o.r[1] * (0.55 + 0.45 * tall)); return t >= 1 ? 0 : h * (0.5 + 0.5 * Math.cos(Math.PI * t)) ** 0.9 }
  const s = h - 0.6 * (u < 0.3 ? (u * u) / 0.6 : u - 0.15), f = 0.25 * h + 1e-3
  return s > f ? s : s > -f ? ((s + f) * (s + f)) / (4 * f) : 0
}
