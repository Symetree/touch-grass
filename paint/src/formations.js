import * as THREE from 'three'
import { formPointFrag, formSkinFrag, formVert, formFrag, formLayVert, formLayFrag, formNearVert, formNearFrag, formFieldFrag, mineralFrag, mineralLightFrag, mineralReadFrag, bakeVert, SEE } from './shaders.js'
import { exotic, lay, GIANTS, KIND } from './exotic.js'

// The Exotic Dunes' rocks: made, drawn, and what everything round them reads. Where each stands is the map's plan (exotic.js).
//
// A rock is a few convex bodies run together (the main one, the skirt at its foot, a buttress), broken into faces,
// and built of layers that dip the way the wind blows: on its long back they have come away one after another, each
// leaving a ragged edge, and on its sides the harder ones stand out. That is worked out on the card, once, as the
// map opens (form, in shaders.js). Seen from the middle of its foot every shape shows each of its points once,
// so it is kept as a picture of a half sphere of directions:
//   points   how far out it reaches each way (uFormP): the mesh, and what the cursor and the clippings meet
//   skin     which way its surface faces there, its worn edges and creases, and where the mineral clings (uFormN)
// And for the others:
//   lay      the rocks laid down along the light: how high up a rock stands in the way of each ray (uFormS). What lies
//            lower on that ray is in its shadow, on the ground, on another rock or on itself. (Under a low sun they cast only as much as
//            they would at the height they were laid out at, or the open sand would lie in the shade from four in the afternoon)
//   field    how near the nearest rock is, and the shadow on the ground, softer the higher what casts it (uRock, as rocks.js has it)
//   mineral  where the mineral lies (uMin), and the light it sheds round it after dark (glow: uFlyL)

const N = 129 // points to a side of a shape
const SKIN = [768, 384] // the skins' texels to a side: the giants', the others'
const WIN = 44 // the window of the shadows and the field (m)
const LRES = 2048, FRES = 1536, MRES = 1536, MWIN = 48, GRES = 384
const FOOT = 96 // how many ways round a foot its edge is kept
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// ---- the shapes --------------------------------------------------------------------------------------------
// Each in its own frame: x down its back (-1 .. 1), y up (0 .. 1), z across it. A body is up to 12 planes, each given by the way it
// faces and a point on it; the first body's first is the back, whose way is the layers' too.
//   asp     how long and how wide it is for its height (exotic.js: BUILD), so what breaks it is as broad as it is high
//   layer   a layer's thickness (share of its height), gone: how many have come away by the foot, rag: how raggedly; side: how far
//           the hard ones stand out on its sides
//   round   how softly its planes meet, sway: how uneven it all is, chips: how deep its broken faces are, large and small, how
//           many to its height; join: how softly its bodies run together
// (Few and broad: they are to read as a painter's planes at the size the game shows them)
const SHAPES = [
  { // monolith: a blade of rock, steep to the wind, its long back running down to the ground
    asp: [0.42, 0.36], layer: 0.05, gone: 5.5, rag: 1.44, side: 0.043, round: 0.07, sway: 0.13, chips: [0.038, 0.012, 3.1, 8.5], join: 0.14,
    bodies: [
      [[0.62, 0.78, 0.03, -0.3, 0.98, 0], [-0.985, 0.16, 0.06, -0.84, 0, 0], [-0.12, 0.98, 0.08, -0.45, 0.985, 0], [0.05, 0.27, 0.96, 0, 0, 0.84], [0.02, 0.32, -0.94, 0, 0, -0.88],
        [-0.66, 0.15, 0.73, -0.66, 0, 0.6], [-0.6, 0.24, -0.76, -0.62, 0, -0.64], [0.5, 0.48, 0.72, 0.55, 0.1, 0.6], [0.55, 0.4, -0.73, 0.55, 0.1, -0.6], [0.2, 0.74, 0.64, -0.32, 0.86, 0.28], [0.08, 0.68, -0.73, -0.36, 0.86, -0.3], [-0.88, 0.42, 0.24, -0.73, 0.74, 0.2]],
      [[0.32, 0.94, 0, 0.5, 0.3, 0], [0.05, 0.5, 0.86, 0, 0, 1.0], [0.05, 0.52, -0.85, 0, 0, -1.02], [0.84, 0.54, 0.05, 1.04, 0, 0], [-0.8, 0.6, 0, -0.95, 0, 0], [0.62, 0.46, 0.64, 0.78, 0, 0.72], [0.62, 0.46, -0.64, 0.76, 0, -0.74]],
      [[-0.1, 0.94, 0.33, -0.35, 0.44, 0.5], [-0.42, 0.3, 0.86, -0.45, 0, 1.04], [0.86, 0.3, 0.42, 0.06, 0, 0.86], [-0.88, 0.24, -0.4, -0.9, 0, 0.3], [-0.72, 0.3, 0.62, -0.8, 0, 0.78], [0.1, 0.3, -0.95, 0, 0, -0.5]],
    ],
  },
  { // tower: blunter, thick to the top
    asp: [0.36, 0.34], layer: 0.06, gone: 3.6, rag: 1.2, side: 0.055, round: 0.084, sway: 0.15, chips: [0.045, 0.014, 2.7, 7.5], join: 0.13,
    bodies: [
      [[0.4, 0.92, 0.05, 0.05, 0.94, 0], [-0.99, 0.1, -0.05, -0.82, 0, 0], [0.95, 0.3, 0.1, 0.92, 0, 0], [0.08, 0.2, 0.97, 0, 0, 0.82], [0.02, 0.17, -0.98, 0, 0, -0.84], [-0.7, 0.12, 0.7, -0.6, 0, 0.6], [-0.68, 0.2, -0.7, -0.6, 0, -0.62], [0.66, 0.3, 0.68, 0.62, 0, 0.6], [0.7, 0.24, -0.67, 0.64, 0, -0.58], [-0.35, 0.93, 0.1, -0.5, 0.93, 0], [0.1, 0.8, 0.6, 0, 0.84, 0.4], [0.15, 0.78, -0.62, 0, 0.82, -0.42]],
      [[0.2, 0.96, 0.05, 0.3, 0.24, 0], [0, 0.55, 0.84, 0, 0, 1.0], [0, 0.5, -0.86, 0, 0, -1.02], [0.82, 0.56, 0, 1.06, 0, 0], [-0.84, 0.54, 0, -0.98, 0, 0], [0.6, 0.5, 0.62, 0.76, 0, 0.72], [0.6, 0.5, -0.62, 0.74, 0, -0.76]],
      [[0.25, 0.94, -0.22, 0.45, 0.5, -0.4], [0.5, 0.3, -0.82, 0.5, 0, -1.02], [-0.85, 0.25, -0.46, -0.1, 0, -0.86], [0.9, 0.26, 0.34, 0.92, 0, -0.3], [-0.1, 0.3, 0.95, 0, 0, 0.4]],
    ],
  },
  { // wedge: a slab of the plain's own rock tipped up: a cliff to the wind, layers running down its back into the sand
    asp: [0.92, 0.6], layer: 0.05, gone: 4.8, rag: 1.62, side: 0.038, round: 0.063, sway: 0.12, chips: [0.035, 0.011, 3.0, 8.0], join: 0.13,
    bodies: [
      [[0.565, 0.825, 0.04, -0.5, 0.96, 0], [-0.96, 0.27, 0.05, -0.86, 0, 0], [-0.3, 0.95, 0.05, -0.62, 0.95, 0], [0.1, 0.36, 0.93, 0, 0, 0.84], [0.06, 0.42, -0.9, 0, 0, -0.86], [-0.64, 0.25, 0.73, -0.68, 0, 0.6], [-0.6, 0.32, -0.74, -0.64, 0, -0.64], [0.38, 0.62, 0.69, 0.2, 0.36, 0.5], [0.36, 0.6, -0.72, 0.18, 0.36, -0.52], [0.06, 0.78, 0.62, -0.5, 0.82, 0.34], [-0.84, 0.5, -0.2, -0.76, 0.68, -0.2]],
      [[0.36, 0.93, 0, 0.5, 0.2, 0], [0.05, 0.6, 0.8, 0, 0, 1.0], [0.05, 0.56, -0.83, 0, 0, -1.0], [0.75, 0.66, 0, 1.08, 0, 0], [-0.72, 0.7, 0, -1.0, 0, 0], [0.5, 0.6, 0.62, 0.72, 0, 0.72], [0.5, 0.6, -0.62, 0.74, 0, -0.72]],
      [[0.46, 0.84, 0.28, -0.1, 0.52, 0.55], [0.12, 0.3, 0.95, 0, 0, 1.08], [-0.86, 0.26, 0.44, -0.5, 0, 0.88], [0.86, 0.3, 0.4, 0.62, 0, 0.8], [0, 0.3, -0.95, 0, 0, -0.4]],
    ],
  },
  { // whale: long and low, a step at its windward end
    asp: [1.35, 0.85], layer: 0.09, gone: 2.4, rag: 1.32, side: 0.051, round: 0.126, sway: 0.13, chips: [0.038, 0.014, 2.6, 7.0], join: 0.2,
    bodies: [
      [[0.46, 0.885, 0.04, -0.25, 0.93, 0], [-0.84, 0.54, 0.05, -0.9, 0, 0], [-0.16, 0.98, 0.08, -0.4, 0.97, 0], [0.08, 0.6, 0.79, 0, 0, 0.92], [0.04, 0.66, -0.75, 0, 0, -0.94], [-0.56, 0.5, 0.66, -0.66, 0, 0.64], [-0.54, 0.56, -0.62, -0.64, 0, -0.66], [0.4, 0.64, 0.65, 0.5, 0.2, 0.5], [0.42, 0.62, -0.66, 0.5, 0.2, -0.5]],
      [[0.3, 0.95, 0, 0.62, 0.3, 0], [0, 0.64, 0.76, 0, 0, 0.96], [0, 0.6, -0.8, 0, 0, -0.98], [0.74, 0.67, 0, 1.06, 0, 0], [-0.7, 0.72, 0, -1.0, 0, 0], [0.52, 0.56, 0.64, 0.74, 0, 0.7], [0.5, 0.58, -0.64, 0.74, 0, -0.7]],
    ],
  },
  { // stump: flat-topped, its flanks breaking down into a skirt
    asp: [0.5, 0.46], layer: 0.085, gone: 1.3, rag: 0.96, side: 0.051, round: 0.07, sway: 0.13, chips: [0.042, 0.014, 2.9, 8.0], join: 0.14,
    bodies: [
      [[0.2, 0.975, 0.06, -0.1, 0.94, 0], [-0.985, 0.17, 0.05, -0.8, 0, 0], [0.88, 0.47, 0.05, 0.9, 0, 0], [0.06, 0.27, 0.96, 0, 0, 0.8], [0.02, 0.3, -0.95, 0, 0, -0.82], [-0.7, 0.2, 0.69, -0.6, 0, 0.6], [-0.66, 0.26, -0.7, -0.6, 0, -0.62], [0.6, 0.42, 0.68, 0.6, 0, 0.62], [0.64, 0.38, -0.67, 0.6, 0, -0.6], [-0.5, 0.84, 0.2, -0.6, 0.9, 0.1], [0.3, 0.8, -0.52, 0.1, 0.86, -0.4]],
      [[0.3, 0.95, 0.03, 0.4, 0.34, 0], [0.05, 0.54, 0.84, 0, 0, 1.02], [0.05, 0.5, -0.86, 0, 0, -1.04], [0.8, 0.6, 0, 1.08, 0, 0], [-0.82, 0.57, 0, -0.98, 0, 0], [0.6, 0.5, 0.62, 0.78, 0, 0.74], [0.6, 0.5, -0.62, 0.78, 0, -0.76]],
      [[0.5, 0.78, 0.36, 0.42, 0.56, 0.4], [0.5, 0.26, 0.82, 0.4, 0, 0.98], [-0.86, 0.2, 0.46, -0.2, 0, 0.84], [0.9, 0.3, -0.3, 0.94, 0, 0.2], [0, 0.3, -0.95, 0, 0, -0.4]],
    ],
  },
  { // fin: a sharp ridge, one plain face to the wind
    asp: [0.74, 0.36], layer: 0.06, gone: 4.4, rag: 1.44, side: 0.038, round: 0.049, sway: 0.1, chips: [0.03, 0.01, 2.9, 8.0], join: 0.12,
    bodies: [
      [[0.6, 0.8, 0.02, -0.42, 0.97, 0], [-0.955, 0.24, 0.16, -0.82, 0, 0], [-0.25, 0.96, 0.1, -0.55, 0.965, 0], [-0.14, 0.33, 0.935, -0.2, 0, 0.84], [0.1, 0.5, -0.86, 0, 0, -0.88], [-0.7, 0.2, -0.68, -0.68, 0, -0.56], [0.4, 0.56, 0.72, 0.36, 0.2, 0.5], [0.4, 0.62, -0.67, 0.3, 0.26, -0.5], [0.02, 0.74, 0.67, -0.44, 0.86, 0.22]],
      [[0.34, 0.94, 0, 0.5, 0.24, 0], [0, 0.56, 0.83, 0, 0, 1.0], [0, 0.56, -0.83, 0, 0, -1.02], [0.78, 0.62, 0, 1.06, 0, 0], [-0.76, 0.65, 0, -0.96, 0, 0], [0.55, 0.55, 0.62, 0.74, 0, 0.72], [0.55, 0.55, -0.62, 0.74, 0, -0.72]],
    ],
  },
  { // block: a boulder with a tipped flat top over steep flanks
    asp: [0.98, 0.82], layer: 0.13, gone: 1.7, rag: 0.9, side: 0.06, round: 0.112, sway: 0.16, chips: [0.049, 0.017, 2.0, 5.2], join: 0.2,
    bodies: [
      [[0.3, 0.95, 0.06, -0.1, 0.94, 0], [-0.9, 0.42, 0.06, -0.92, 0, 0], [0.84, 0.54, 0, 0.98, 0, 0], [0.08, 0.42, 0.9, 0, 0, 0.92], [0, 0.46, -0.89, 0, 0, -0.93], [-0.66, 0.36, 0.66, -0.68, 0, 0.66], [-0.62, 0.42, -0.66, -0.66, 0, -0.68], [0.6, 0.5, 0.62, 0.7, 0, 0.7], [0.62, 0.46, -0.64, 0.7, 0, -0.68], [-0.42, 0.88, 0.2, -0.6, 0.84, 0.1], [0.2, 0.78, 0.6, 0.1, 0.8, 0.5]],
    ],
  },
  { // round: worn, a dome with a few flats
    asp: [1.05, 0.95], layer: 0.16, gone: 1.0, rag: 0.84, side: 0.043, round: 0.238, sway: 0.15, chips: [0.049, 0.017, 1.9, 5.0], join: 0.2,
    bodies: [
      [[0.24, 0.96, 0.1, 0, 0.94, 0], [-0.78, 0.62, 0.05, -0.95, 0.05, 0], [0.8, 0.6, 0.02, 0.97, 0.05, 0], [0.05, 0.56, 0.83, 0, 0, 0.95], [0, 0.6, -0.8, 0, 0, -0.96], [-0.56, 0.5, 0.66, -0.7, 0, 0.68], [-0.54, 0.56, -0.63, -0.68, 0, -0.7], [0.56, 0.54, 0.63, 0.72, 0, 0.7], [0.58, 0.5, -0.64, 0.7, 0, -0.7], [-0.4, 0.88, -0.26, -0.45, 0.8, -0.2]],
    ],
  },
  { // long: a loaf lying down the wind
    asp: [1.4, 0.8], layer: 0.14, gone: 1.7, rag: 1.08, side: 0.06, round: 0.154, sway: 0.15, chips: [0.045, 0.017, 1.9, 5.2], join: 0.2,
    bodies: [
      [[0.26, 0.96, 0.05, -0.1, 0.94, 0], [-0.8, 0.6, 0.08, -0.95, 0, 0], [0.7, 0.71, 0.05, 1.0, 0, 0], [0.04, 0.54, 0.84, 0, 0, 0.92], [0, 0.6, -0.8, 0, 0, -0.94], [-0.5, 0.5, 0.7, -0.74, 0, 0.6], [-0.48, 0.56, -0.67, -0.72, 0, -0.64], [0.46, 0.6, 0.65, 0.74, 0, 0.62], [0.48, 0.56, -0.67, 0.74, 0, -0.62], [-0.34, 0.92, 0.12, -0.6, 0.82, 0]],
      [[0.12, 0.96, -0.24, -0.4, 0.62, -0.35], [-0.6, 0.4, -0.7, -0.6, 0, -0.92], [-0.9, 0.4, 0.1, -0.98, 0, 0], [0.7, 0.4, -0.6, 0.3, 0, -0.95], [0, 0.3, 0.95, 0, 0, 0.4]],
    ],
  },
  { // slab: a plate of one layer, lying nearly flat
    asp: [2.0, 1.4], layer: 0.3, gone: 1.3, rag: 0.78, side: 0.076, round: 0.14, sway: 0.13, chips: [0.042, 0.017, 1.5, 4.0], join: 0.2,
    bodies: [
      [[0.12, 0.99, 0.03, 0, 0.92, 0], [-0.62, 0.78, 0.06, -0.95, 0, 0], [0.55, 0.83, 0.02, 0.98, 0, 0], [0.05, 0.75, 0.66, 0, 0, 0.94], [0, 0.78, -0.62, 0, 0, -0.95], [-0.46, 0.7, 0.54, -0.72, 0, 0.66], [-0.44, 0.74, -0.5, -0.7, 0, -0.7], [0.42, 0.74, 0.52, 0.74, 0, 0.68], [0.44, 0.7, -0.56, 0.74, 0, -0.66]],
    ],
  },
  { // cobble
    asp: [1.15, 0.95], layer: 0.3, gone: 0.6, rag: 0.54, side: 0.043, round: 0.182, sway: 0.2, chips: [0.07, 0.017, 1.5, 4.0], join: 0.2,
    bodies: [
      [[0.26, 0.95, 0.12, 0, 0.92, 0], [-0.84, 0.54, 0.05, -0.93, 0, 0], [0.76, 0.64, 0.05, 0.95, 0, 0], [0.1, 0.5, 0.86, 0, 0, 0.92], [0, 0.56, -0.83, 0, 0, -0.94], [-0.6, 0.45, 0.66, -0.68, 0, 0.66], [0.6, 0.5, -0.62, 0.7, 0, -0.68]],
    ],
  },
  { // pebble: rounder
    asp: [1.2, 1.0], layer: 0.3, gone: 0.4, rag: 0.48, side: 0.025, round: 0.336, sway: 0.18, chips: [0.059, 0.014, 1.4, 4.0], join: 0.2,
    bodies: [
      [[0.1, 0.99, 0.05, 0, 0.92, 0], [-0.74, 0.67, 0.05, -0.95, 0.05, 0], [0.74, 0.67, 0, 0.96, 0.05, 0], [0.05, 0.62, 0.78, 0, 0, 0.95], [0, 0.62, -0.78, 0, 0, -0.95], [-0.55, 0.5, -0.66, -0.7, 0, -0.68], [0.55, 0.5, 0.66, 0.7, 0, 0.7]],
    ],
  },
  { // shard: split off a face, sharp
    asp: [1.3, 0.75], layer: 0.26, gone: 0.8, rag: 0.6, side: 0.051, round: 0.07, sway: 0.15, chips: [0.049, 0.017, 1.7, 4.5], join: 0.2,
    bodies: [
      [[0.46, 0.88, 0.1, -0.35, 0.95, 0], [-0.9, 0.42, 0.1, -0.9, 0, 0], [0.12, 0.5, 0.86, 0, 0, 0.9], [-0.05, 0.62, -0.78, 0, 0, -0.92], [-0.64, 0.3, 0.7, -0.64, 0, 0.6], [0.52, 0.5, -0.69, 0.6, 0, -0.6]],
    ],
  },
]
const TAB = 41 // texels to a shape: 36 planes, then its numbers
function table() {
  const data = new Float32Array(TAB * 4 * SHAPES.length)
  SHAPES.forEach((s, v) => {
    const r01 = rng(4409 + v * 131), at = (i) => (v * TAB + i) * 4, asp = [s.asp[0], 1, s.asp[1]]
    for (let i = 0; i < 36; i++) data.set([0, 1, 0, 99], at(i)) // (99: no plane there)
    s.bodies.forEach((planes, b) => planes.forEach(([nx, ny, nz, x, y, z], i) => {
      const j = b + i ? 0.05 : 0, n = [nx + (r01() - 0.5) * j, ny + (r01() - 0.5) * j, nz + (r01() - 0.5) * j], l = Math.hypot(...n)
      data.set([n[0] / l, n[1] / l, n[2] / l, (n[0] * x + n[1] * y + n[2] * z) / l], at(b * 12 + i))
    }))
    const back = data.subarray(at(0), at(0) + 3), dip = [back[0] / asp[0], back[1], back[2] / asp[2]], k = Math.hypot(...dip)
    data.set([dip[0] / k, dip[1] / k, dip[2] / k, s.layer], at(36))
    data.set([s.gone, s.rag, s.side, s.round], at(37))
    data.set([s.sway, s.chips[0], s.chips[1], s.join], at(38))
    data.set([100 + v * 40, 0, s.chips[2], s.chips[3]], at(39))
    data.set([asp[0], asp[1], asp[2], k], at(40))
  })
  const tex = new THREE.DataTexture(data, TAB, SHAPES.length, THREE.RGBAFormat, THREE.FloatType)
  tex.needsUpdate = true
  return tex
}

export function createFormations(renderer, mat, U) {
  const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const bakeMat = (frag, uniforms, defines) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: bakeVert, fragmentShader: frag, uniforms, ...(defines && { defines }), depthTest: false, depthWrite: false })
  // (drawn with nothing cleared but what clear says)
  const black = new THREE.Color(0, 0, 0)
  function drawTo(what, eye, rt, layer = 0, clear = null) {
    const was = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(rt, layer)
    if (clear !== null) {
      const c = renderer.getClearColor(new THREE.Color()), a = renderer.getClearAlpha()
      renderer.setClearColor(clear, 1)
      renderer.clear()
      renderer.setClearColor(c, a)
    }
    renderer.render(what, eye)
    renderer.autoClear = auto
    renderer.setRenderTarget(was)
  }
  const pass = (m, rt, layer = 0) => { quad.material = m; drawTo(scene, cam, rt, layer) }

  // ---- what is kept (nothing of it on the card until the map is first opened) ----------------------------
  const one = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  one.needsUpdate = true
  const pointRT = new THREE.WebGLRenderTarget(N, N * SHAPES.length, { ...half, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  const stack = (n, layers) => {
    const rt = new THREE.WebGLArrayRenderTarget(n, n, layers, { depthBuffer: false })
    return Object.assign(rt.texture, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, anisotropy: 4 }), rt
  }
  const skinRT = [stack(SKIN[0], GIANTS), stack(SKIN[1], SHAPES.length - GIANTS)]
  const shrink = (tex) => { // (three makes no smaller copies of a stack it has drawn)
    const gl = renderer.getContext()
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(tex).__webglTexture)
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
    renderer.state.unbindTexture()
  }
  const layRT = new THREE.WebGLRenderTarget(LRES, LRES, { ...half, format: THREE.RedFormat })
  const nearRT = new THREE.WebGLRenderTarget(FRES, FRES, { ...half, format: THREE.RedFormat })
  const fieldRT = new THREE.WebGLRenderTarget(FRES, FRES, { ...half, format: THREE.RGFormat })
  const minRT = new THREE.WebGLRenderTarget(MRES, MRES, { ...half, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 })
  const glowRT = new THREE.WebGLRenderTarget(GRES, GRES, { ...half, format: THREE.RGFormat })
  const readRT = new THREE.WebGLRenderTarget(GRES, GRES, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  const rect = new THREE.Vector4(-WIN / 2, -WIN / 2, WIN, WIN)

  // ---- the shapes, made once ------------------------------------------------------------------------------
  const own = { uForm: { value: null }, uFormP: { value: pointRT.texture }, uShape: { value: 0 }, uSide: { value: N }, uSee: { value: 1 } }
  const pointM = bakeMat(formPointFrag, own, { SOLID: 1 }), skinM = bakeMat(formSkinFrag, own)
  const K = { points: null, foot: null, footTex: null } // (the points again, for what is worked out here)
  function build() {
    if (K.points) return
    own.uForm.value = table()
    pass(pointM, pointRT)
    const all = SHAPES.length
    for (let v = 0; v < all; v++) {
      const small = v >= GIANTS ? 1 : 0
      own.uShape.value = v
      own.uSide.value = SKIN[small]
      pass(skinM, skinRT[small], small ? v - GIANTS : v)
    }
    own.uSide.value = N
    skinRT.forEach((rt) => shrink(rt.texture))
    K.points = new Float32Array(N * N * all * 4)
    renderer.readRenderTargetPixels(pointRT, 0, 0, N, N * all, K.points)
    // where the edge of each one's foot lies, a tenth of its height up (its foot is sunk that far in the sand)
    K.foot = new Float32Array(FOOT * all)
    for (let v = 0; v < all; v++) for (let i = 0; i < FOOT; i++) {
      const a = (i / FOOT) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), up = v < GIANTS ? 0.08 : 0.16
      let q = 1
      for (let k = 0; k < 8; k++) q *= reach(v, c * q, up, s * q) // (out, or in, to where its surface is)
      K.foot[v * FOOT + i] = q
    }
    K.footTex = new THREE.DataTexture(K.foot, FOOT, all, THREE.RedFormat, THREE.FloatType)
    K.footTex.needsUpdate = true
    nearM.uniforms.uFoot.value = K.footTex
  }
  // How far out the surface lies the way of (x, y, z) from the middle of its foot, over how far that point does: more than 1,
  // the point is inside
  function reach(v, x, y, z) {
    const m = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1e-9, px = x / m, pz = z / m, P = K.points
    const u = clamp01((px + pz + 1) / 2) * (N - 1), w = clamp01((px - pz + 1) / 2) * (N - 1)
    const i = Math.min(N - 2, Math.floor(u)), j = Math.min(N - 2, Math.floor(w)), f = u - i, g = w - j, at = (a, b) => P[((v * N + b) * N + a) * 4 + 3]
    const r = (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
    return r / Math.max(Math.hypot(x, y, z), 1e-6)
  }
  const clamp01 = (x) => Math.min(1, Math.max(0, x))

  // ---- the rocks --------------------------------------------------------------------------------------------
  const group = new THREE.Group()
  group.visible = false
  const skins = [0, 1].map((k) => mat(formVert, formFrag, { side: THREE.DoubleSide, ...(k && { defines: { SMALL: 1 } }) }, { uFormP: own.uFormP, uFormN: { value: skinRT[k].texture }, uSee: own.uSee }))
  // (and those of the tall ones that stand in the way of the view: main.js lays them over the picture)
  const thinM = mat(formVert, formFrag, { side: THREE.DoubleSide, defines: { THIN: 1 } }, { uFormP: own.uFormP, uFormN: { value: skinRT[0].texture }, uSee: own.uSee })
  const layM = mat(formLayVert, formLayFrag, { side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, { uFormP: own.uFormP, uLow: { value: 0 } })
  const nearM = mat(formNearVert, formNearFrag, { side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, { uFoot: { value: one } })
  const grid = (step) => { // a shape's points, every step-th of them
    const g = new THREE.InstancedBufferGeometry(), n = (N - 1) / step + 1, at = new Float32Array(n * n * 3), idx = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) at.set([i * step, j * step, 0], (j * n + i) * 3)
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1
      if ((i < (n - 1) / 2) === (j < (n - 1) / 2)) idx.push(a, c, b, b, c, d) // (its diagonals run round the foot, not across it)
      else idx.push(a, c, d, a, d, b)
    }
    g.setAttribute('position', new THREE.BufferAttribute(at, 3))
    g.setIndex(idx)
    g.instanceCount = 0
    return g
  }
  // by how finely they are drawn: the giants within the player's reach, those beyond; boulders near and far; stones
  const SETS = [
    { skin: 0, step: 1, of: (o) => o.kind < GIANTS && Math.hypot(o.x, o.z) < 11.5 },
    { skin: 0, step: 2, of: (o) => o.kind < GIANTS && Math.hypot(o.x, o.z) >= 11.5 },
    { skin: 1, step: 2, of: (o) => o.kind >= GIANTS && o.r > 0.2 && Math.hypot(o.x, o.z) < 8 },
    { skin: 1, step: 4, of: (o) => o.kind >= GIANTS && ((o.r > 0.2) !== (Math.hypot(o.x, o.z) < 8)) },
    { skin: 1, step: 8, of: (o) => o.kind >= GIANTS && o.r <= 0.2 && Math.hypot(o.x, o.z) >= 8 },
  ]
  const layScene = new THREE.Scene(), nearScene = new THREE.Scene(), thinScene = new THREE.Scene()
  let nearMesh = null
  const give = (g, list) => {
    g.dispose() // (three never draws more of them than it held the first time, until it is)
    const A = new Float32Array(list.length * 4), B = A.slice(), C = A.slice(), D = new Float32Array(list.length)
    list.forEach((o, i) => {
      A.set([o.x, o.y, o.z, o.yaw], i * 4)
      B.set([o.L, o.H, o.W, o.kind], i * 4)
      C.set([o.lx, o.lz, o.flip, o.h], i * 4)
      D[i] = o.low / o.H
    })
    for (const [name, a, n] of [['iA', A, 4], ['iB', B, 4], ['iC', C, 4], ['iD', D, 1]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, n))
    g.instanceCount = list.length
  }
  function raise() {
    build()
    if (!SETS[0].mesh) {
      for (const s of SETS) {
        const g = grid(s.step)
        s.mesh = new THREE.Mesh(g, skins[s.skin])
        s.laid = new THREE.Mesh(g, layM)
        s.mesh.frustumCulled = s.laid.frustumCulled = false
        group.add(s.mesh)
        if (!s.skin) {
          s.thin = new THREE.Mesh(g, thinM)
          s.thin.frustumCulled = false
          thinScene.add(s.thin)
        }
        layScene.add(s.laid)
      }
      const g = new THREE.InstancedBufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3))
      g.setIndex([0, 1, 2, 2, 1, 3])
      nearMesh = new THREE.Mesh(g, nearM)
      nearMesh.frustumCulled = false
      nearScene.add(nearMesh)
    }
    for (const s of SETS) {
      const list = exotic.rocks.filter(s.of)
      give(s.mesh.geometry, list)
      s.mesh.visible = s.laid.visible = list.length > 0
    }
    give(nearMesh.geometry, exotic.rocks)
  }

  // ---- what the others read ------------------------------------------------------------------------------------
  const fieldU = { uNear: { value: nearRT.texture }, uFormS: { value: layRT.texture }, uFormL: U.uFormL, uRect: { value: rect }, uTerrain: U.uTerrain, uTerrRect: U.uTerrRect, uKey: U.uKey }
  const fieldM = bakeMat(formFieldFrag, { ...fieldU, uCutAt: { value: -1e3 } }) // (no water there)
  const minU = { uPlan: { value: exotic.tex }, uRect: { value: new THREE.Vector4(-MWIN / 2, -MWIN / 2, MWIN, MWIN) }, uNear: { value: nearRT.texture }, uNearR: { value: rect } }
  const minM = bakeMat(mineralFrag, minU, { LAND: 5 })
  const glowM = bakeMat(mineralLightFrag, { uMin: { value: minRT.texture }, uRect: minU.uRect, uMinK: U.uMinK }), readM = bakeMat(mineralReadFrag, { uMin: { value: minRT.texture } })
  const cover = new Uint8Array(GRES * GRES * 4)
  let spread = NaN // (as its light was last worked out)
  // how much of what lies at world (x, z) is the mineral (0..1)
  function lies(x, z) {
    const u = (x / MWIN + 0.5) * GRES - 0.5, v = (z / MWIN + 0.5) * GRES - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j
    if (!on || i < 0 || j < 0 || i > GRES - 2 || j > GRES - 2) return 0
    const at = (a, b) => cover[(b * GRES + a) * 4], m = (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
    const t = clamp01(((m / 255 - 0.5) * 2 + U.uMinK.value.x + 0.08) / 0.16)
    return t * t * (3 - 2 * t)
  }
  U.uMin.value = minRT.texture
  U.uMinR.value.copy(minU.uRect.value)
  U.uFormS.value = layRT.texture
  U.uFormSR.value.copy(rect)

  let drawn = '', on = false
  // the map opens (or its rocks have changed: how many, how tall): its plan, its rocks, and what of the rest never changes. The plan has
  // to be there before the land is baked (fields.setLand), and the land before this
  function open(amount, tall) {
    if (!lay(amount, tall) && K.points) return
    minU.uPlan.value = exotic.tex
    stand()
  }
  // (what is round the rocks, as they stand now)
  function stand() {
    raise()
    drawTo(nearScene, cam, nearRT, 0, black)
    pass(minM, minRT)
    pass(readM, readRT)
    renderer.readRenderTargetPixels(readRT, 0, 0, GRES, GRES, cover)
    drawn = ''
    spread = NaN
  }
  // Each frame: the shadows, when the light has moved. x, z: the light's way for each m up (its height held, so no shadow runs off
  // over the whole map). cam: the game's camera (null: seen by another, which sees all of them)
  let eye = null
  function update(sun, strength, cam) {
    group.visible = on = true
    eye = cam
    own.uSee.value = cam ? 1 : 0
    const l = Math.hypot(sun.x, sun.z) || 1, k = Math.min(l / Math.max(sun.y, 0.02), 5.5)
    U.uFormL.value.set((sun.x / l) * k, (sun.z / l) * k)
    const low = clamp01((k - 0.9) / 1.3) // (from 48 degrees down to 24)
    layM.uniforms.uLow.value = low * low * (3 - 2 * low)
    U.uFormS.value = layRT.texture // (the rocky maps have rocks of another make: stones.js)
    U.uFormSR.value.copy(rect)
    U.uRock.value = fieldRT.texture
    U.uRockRect.value.copy(rect)
    if (!(Math.abs(U.uMinK.value.x - spread) < 0.015)) {
      spread = U.uMinK.value.x
      pass(glowM, glowRT)
    }
    const now = `${U.uFormL.value.x.toFixed(3)} ${U.uFormL.value.y.toFixed(3)} ${(strength > 0) | 0}`
    if (now === drawn) return
    drawn = now
    drawTo(layScene, cam, layRT, 0, DEEP)
    pass(fieldM, fieldRT)
  }
  const DEEP = new THREE.Color(-9, -9, -9) // (lower than anything stands)
  function leave() {
    if (!on) return
    on = group.visible = false
  }

  // ---- met by the cursor and the clippings ----------------------------------------------------------------------
  // a world point in a rock's own frame
  function into(o, x, y, z, p) {
    const h = y - o.y, dx = x - o.x, dz = z - o.z
    p[0] = (dx * o.c + dz * o.s - o.lx * h) / o.L
    p[1] = h / o.H
    p[2] = ((-dx * o.s + dz * o.c - o.lz * h) / o.W) * o.flip
    return p
  }
  const _p = [0, 0, 0]
  const inside = (o, x, y, z) => { into(o, x, y, z, _p); return _p[1] >= 0 && reach(o.kind, _p[0], _p[1], _p[2]) > 1 }
  const wide = (o) => 1.35 * Math.max(o.L, o.W) + 0.15 * o.H
  // how high the rock o stands over (x, z), or -Infinity
  function heightOf(o, x, z) {
    let hi = o.y + 1.25 * o.H, lo = o.y, step = (hi - lo) / 14
    let y = hi
    while (y > lo && !inside(o, x, y, z)) y -= step
    if (y <= lo) return -Infinity
    lo = y; hi = y + step
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (inside(o, x, m, z)) lo = m; else hi = m }
    return lo
  }
  // The top of the highest rock over (x, z), where it stands higher than o.y: how high (o.y) and how it slopes there
  // (o.gx, o.gz). False: there is none (as rocks.js has it)
  function topAt(x, z, o) {
    if (!on) return false
    let found = false
    for (const k of exotic.rocks) {
      const w = wide(k)
      if (k.y + 1.25 * k.H < o.y || Math.abs(x - k.x) > w || Math.abs(z - k.z) > w) continue
      const h = heightOf(k, x, z)
      if (h <= o.y) continue
      const e = 0.05 * k.r + 0.01, a = heightOf(k, x + e, z), b = heightOf(k, x - e, z), c = heightOf(k, x, z + e), d = heightOf(k, x, z - e)
      o.y = h
      o.gx = clampS((Math.max(a, k.y) - Math.max(b, k.y)) / (2 * e))
      o.gz = clampS((Math.max(c, k.y) - Math.max(d, k.y)) / (2 * e))
      found = true
    }
    return found
  }
  const clampS = (g) => Math.max(-2.5, Math.min(2.5, g))
  // how far the rock o stands in front of the middle, seen from (x, z) (0 .. 1: as in formVert)
  function inFront(o, x, z) {
    const M = U.uAim.value, bx = x - M.x, bz = z - M.z
    return o.H < Math.max(SEE.tall, SEE.up * Math.hypot(o.x - M.x, o.z - M.z)) ? 0 : 1 - sstep(SEE.near, SEE.far, ((x - o.x) * bx + (z - o.z) * bz) / Math.max(bx * bx + bz * bz, 1e-6))
  }
  // Those that do, into target, for main.js to lay over the picture. False: there is none in view
  const _frustum = new THREE.Frustum(), _m4 = new THREE.Matrix4(), _ball = new THREE.Sphere(), _was = new THREE.Color()
  function front(target) {
    if (!on || !eye) return false
    _frustum.setFromProjectionMatrix(_m4.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse))
    const { x, z } = eye.position
    if (!exotic.rocks.some((o) => {
      if (o.kind >= GIANTS || inFront(o, x, z) <= 0) return false
      _ball.center.set(o.x, o.y + 0.5 * o.H, o.z)
      _ball.radius = Math.hypot(wide(o), 0.62 * o.H)
      return _frustum.intersectsSphere(_ball)
    })) return false
    const a = renderer.getClearAlpha()
    renderer.getClearColor(_was)
    renderer.setClearColor(0, 0)
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(thinScene, eye)
    renderer.setClearColor(_was, a)
    return true
  }
  // Whether the rock o is seen through, more than not, the way a ray goes from the eye (as in formFrag)
  const _v = new THREE.Vector3()
  function clearAt(o, from, way) {
    if (!eye || o.kind >= GIANTS || eye.position.distanceToSquared(from) > 1e-4) return false
    const k = inFront(o, eye.position.x, eye.position.z)
    if (k <= 0) return false
    _v.set(way.x, way.y, way.z).transformDirection(eye.matrixWorldInverse)
    const t = -_v.z * Math.tan((eye.fov * Math.PI) / 360)
    return t > 0 && 1 - k * (1 - sstep(SEE.clear, SEE.whole, Math.hypot(_v.x / t / SEE.wide, _v.y / t))) < 0.5
  }
  const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
  // The first rock a ray from the eye meets (it goes through one where that is seen through), no further off than far (m): { rock, t, x, y, z }, or null. from, way: { x, y, z }, way of length 1
  function meets(from, way, far) {
    if (!on) return null
    let best = null
    for (const o of exotic.rocks) {
      if (o.H < 0.12 || clearAt(o, from, way)) continue
      // (past its middle by no more than it is wide)
      const cy = o.y + 0.5 * o.H, dx = o.x - from.x, dy = cy - from.y, dz = o.z - from.z, t = dx * way.x + dy * way.y + dz * way.z, R = Math.hypot(wide(o), 0.62 * o.H)
      const off2 = dx * dx + dy * dy + dz * dz - t * t
      if (off2 > R * R || t + R < 0) continue
      const h = Math.sqrt(Math.max(R * R - off2, 0)), t1 = Math.min(t + h, best ? best.t : far), n = 28
      let a = Math.max(t - h, 0)
      if (a >= t1) continue
      const step = (t1 - a) / n, at = (s) => inside(o, from.x + way.x * s, from.y + way.y * s, from.z + way.z * s)
      let hit = false
      for (let i = 0; i <= n; i++) { const s = a + step * i; if (at(s)) { hit = true; a = s; break } }
      if (!hit) continue
      let lo = Math.max(a - step, 0), hi = a
      for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (at(m)) hi = m; else lo = m }
      best = { rock: o, t: hi, x: from.x + way.x * hi, y: from.y + way.y * hi, z: from.z + way.z * hi }
    }
    return best
  }

  // Everything it draws with, for compileAhead (main.js): [what, into what, seen by, in what scene] (no more than the first: the picture itself)
  const ahead = () => {
    const as = (m) => new THREE.Mesh(quad.geometry, m)
    return [[skinM, skinRT[0]], [pointM, pointRT], [minM, minRT], [fieldM, fieldRT], [layM, layRT], [nearM, nearRT], [readM, readRT], [glowM, glowRT]].map(([m, rt]) => [as(m), rt, cam, scene]).concat([...skins, thinM].map((m) => [as(m)]))
  }
  return { group, open, update, front, thinM, leave, topAt, meets, lies, ahead, glow: glowRT, glowRect: minU.uRect.value, quad, scene, cam, skins, layM, nearM, layRT, nearRT, fieldRT, minRT, pointRT, skinRT, SETS, layScene, nearScene, K, SHAPES, reach, stand }
}
