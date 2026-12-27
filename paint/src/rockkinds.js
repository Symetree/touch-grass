import { oklab, fromOklab } from './daylight.js'

// What rocks there are, in numbers: how each kind breaks and wears (SHAPES), what it is coloured like (STONES), and what comes to lie or
// grow on it (COATS). stones.js makes and draws them; a map's plan (crags.js) says which stand where.
//
// Rock breaks along its joints: three sets of them, about square to each other, and the same way round through a whole
// outcrop. How far apart they lie is what tells one kind from another:
//   massive (granite)     far apart every way: big blunt blocks. The weather gets at a corner from three sides, at an edge from two, so
//                         it rounds them: boulders, and stacks of them (tors)
//   bedded (sandstone)    close together up through it: ledges, the hard beds standing out, the soft ones hollowed
//   jointed (limestone)   beds and upright joints alike: walls of blocks, steps
//   leaved (slate)        very close one way: thin plates, tipped
//   columns (basalt)      upright, in fives and sixes
// And what has worn it since: frost splits it sharp, water rolls it round, the wind and the salt eat at its foot and in hollows

export const PLANES = 14, BODIES = 5 // (how many planes a body has, and bodies a shape)
const TAU = Math.PI * 2
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const lerp = (a, b, t) => a + (b - a) * t
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l) }
const D = Math.PI / 180

// ---- the shapes --------------------------------------------------------------------------------------------
// All in m for a rock 1 m high, standing on y = 0 round the origin. A body is up to 14 planes [nx, ny, nz, how far off]; the rock is what
// lies behind all of a body's planes, for up to five bodies run together.

// A plane facing the way of az (rad) and leaning back by up (rad: 0 upright, 90 degrees level), through a point r out along az, y up
const plane = (az, up, r, y = 0) => {
  const n = [Math.cos(up) * Math.cos(az), Math.sin(up), Math.cos(up) * Math.sin(az)]
  return [...n, n[0] * Math.cos(az) * r + n[1] * y + n[2] * Math.sin(az) * r]
}
// how far out an ellipse a x b reaches the way of az
const oval = (a, b, az) => (a * b) / Math.hypot(b * Math.cos(az), a * Math.sin(az))
// A body: its sides (as many as sides, or at the given bearings), a top, and shoulders cut between them.
//   a, b half its length and width at the foot; h its height; back: how far its sides lean back [from, to] (degrees); tip: how far its top
//   is tipped (degrees), and which way (tipAz); cut: how many shoulders, how much they take [from, to] (share of the height), slant: how
//   steep they are (degrees); at: where its middle is; ragged: how unevenly its sides stand
function body(r01, { a, b, h = 1, sides = 6, bearings = null, back = [6, 22], tip = 8, tipAz = null, cut = 4, bite = [0.08, 0.26], slant = [35, 62], at = [0, 0], ragged = 0.12, turn = null }) {
  const out = [], t0 = turn ?? r01() * TAU, azs = bearings ? bearings.map((d) => d * D + (r01() - 0.5) * 0.16) : Array.from({ length: sides }, (_, i) => t0 + ((i + (r01() - 0.5) * 0.55) / sides) * TAU)
  for (const az of azs) out.push(plane(az, lerp(back[0], back[1], r01()) * D, oval(a, b, az) * (1 - ragged * r01())))
  const ta = tipAz === null ? r01() * TAU : tipAz * D
  out.push(plane(ta, (90 - tip) * D, 0, h))
  // (a shoulder: from a point on the edge between the top and the side there, taken in and down by its bite)
  const c0 = r01() * TAU
  for (let i = 0; i < cut; i++) {
    const az = c0 + ((i + (r01() - 0.5) * 0.7) / cut) * TAU, w = lerp(bite[0], bite[1], r01())
    out.push(plane(az, lerp(slant[0], slant[1], r01()) * D, oval(a, b, az) * 0.86, h * (1 - w) - 0.02))
  }
  // (put where it stands)
  return out.map(([x, y, z, d]) => [x, y, z, d + x * at[0] + z * at[1]])
}

// A shape: { name, size: 'giant' | 'boulder' | 'stone', asp: [half length, half width] (what its half-sphere is measured by), bodies, and:
//   joints: { dip, to (degrees: how far its beds are tipped, and which way), strike (which way its upright joints run), every: [along,
//     across, up] (how far apart, m), uneven (how unevenly, 0..1), brick: how far each bed's joints are off the last one's,
//     step: how far one block stands out past the next, ledge: how far one bed does, lost: the share of blocks fallen out,
//     hole: how deep that leaves it, bevel: how rounded a block's edges are, gap: how far they gape, deep: how far in,
//     blocky: how far it breaks by whole blocks (0: its planes are worn across them all .. 1: every face is a joint),
//     tilt: how far each block's face is tipped its own way, one: how many of its joints never opened (every other one can be: 0..1),
//     skew: how far off square its upright joints cross (degrees: the more, the less it breaks into boxes) }
//   round: how softly its planes meet; sway: how uneven all of it is; chips: [how deep, large and small, how many to 1 m]
//   hollow: [how deep, how many to 1 m]; under: [how far its foot is eaten in, up to how high]; flute: [how deep, how many to 1 m]
//   worn: how far it has been rolled into a plain round (0..1); join: how softly its bodies run together; bands: how far its beds differ in colour (0..1)
//   marks: how many of its broad markings and of its fine ones to its height (MARKS) }
const JOINTS = { dip: 0, to: 0, strike: 0, every: [9, 9, 9], uneven: 0.5, brick: 0.5, step: 0, ledge: 0, lost: 0, hole: 0.1, bevel: 0.03, gap: 0.006, deep: 0.08, blocky: 0, tilt: 0.1, one: 0.5, skew: 0 }
const shape = (name, size, seed, asp, make) => {
  const r01 = rng(seed), s = { name, size, seed, asp, round: 0.05, sway: 0.08, chips: [0.02, 0.008, 2.6, 7], hollow: [0, 3], under: [0, 0.2], flute: [0, 5], worn: 0, join: 0.08, bands: 0, ...make(r01) }
  s.joints = { ...JOINTS, ...s.joints }
  s.flat ??= Math.min(0.6, Math.max(0, (Math.sqrt(asp[0] * asp[1]) - 0.9) * 0.75)) // (how far out its rays start: stoneRay in stoneshaders.js)
  return s
}

export const SHAPES = [
  // ---- massive: granite, gneiss. Blunt boulders that ice has carried, or that have weathered out round ----
  ...[[11, 0.98, 0.8, 0.13], [23, 1.12, 0.86, 0.17], [31, 0.86, 0.78, 0.1], [47, 1.3, 0.84, 0.15]].map(([seed, a, b, round], i) => shape(`boulder${i}`, 'boulder', 5100 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a, b, sides: 6, back: [2, 24], tip: lerp(8, 20, r01()), cut: 5, bite: [0.14, 0.34], slant: [36, 64] })],
    joints: { strike: 20 + 70 * r01(), dip: 10, to: 360 * r01(), every: [1.1, 0.9, 0.7], uneven: 0.8, step: 0.03, ledge: 0.02, lost: 0.08, hole: 0.06, bevel: 0.02, gap: 0.006, deep: 0.04, blocky: 0.06, one: 0.85 },
    round, sway: 0.1, chips: [0.04, 0.011, 1.9, 5.2], under: [0.1, 0.26],
  }))),
  // the same, great: a rock the size of a cottage
  ...[[7, 0.92, 0.72], [19, 1.15, 0.8]].map(([seed, a, b], i) => shape(`erratic${i}`, 'giant', 5300 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a, b, sides: 6, back: [-4, 20], tip: 16, cut: 5, bite: [0.12, 0.36], slant: [34, 62] }), body(r01, { a: a * 0.5, b: b * 0.55, h: 0.5, sides: 5, at: [a * 0.5, b * 0.3], cut: 3, tip: 18 })],
    joints: { strike: 30, dip: 14, to: 200, every: [0.62, 0.55, 0.42], uneven: 0.8, step: 0.03, ledge: 0.02, lost: 0.1, hole: 0.06, bevel: 0.018, gap: 0.005, deep: 0.05, blocky: 0.16, one: 0.8 },
    round: 0.09, sway: 0.13, chips: [0.028, 0.009, 2.6, 7], under: [0.12, 0.22], join: 0.05,
  }))),
  // a tor: blocks stacked as they stood, the joints between them weathered wide
  ...[[3, 0.62, 0.5, 0.3], [13, 0.86, 0.56, 0.36]].map(([seed, a, b, up], i) => shape(`tor${i}`, 'giant', 5500 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a: a * 0.8, b: b * 0.82, sides: 6, back: [3, 16], tip: 12, cut: 4, bite: [0.1, 0.34] }), body(r01, { a: a * 0.95, b: b * 0.95, h: 0.6, sides: 6, back: [4, 18], at: [-a * 0.16, b * 0.12], cut: 3, tip: 9 }), body(r01, { a: a * 0.6, b: b * 0.6, h: 0.34, sides: 5, at: [a * 0.5, b * 0.4], cut: 2, tip: 14 })],
    joints: { strike: 25, dip: 6, to: 80, every: [0.46, 0.4, up], uneven: 0.7, brick: 0.9, step: 0.05, ledge: 0.045, lost: 0.12, hole: 0.12, bevel: 0.06, gap: 0.01, deep: 0.1, blocky: 0.5, tilt: 0.14, one: 0.45 },
    round: 0.07, sway: 0.08, chips: [0.022, 0.008, 2.4, 6.5], join: 0.03,
  }))),
  // ---- jointed: limestone, dolomite, hard sandstone. Walls and steps of blocks ----
  // a cliff's length: its face looks along +z, its back stands in the hill
  ...[[5, 1.45, 0.6], [17, 1.15, 0.66], [29, 1.8, 0.55]].map(([seed, a, b], i) => shape(`cliff${i}`, 'giant', 5700 + seed, [a, b], (r01) => ({
    bodies: [
      body(r01, { a, b, bearings: [90, 74 + 10 * r01(), 112, 180, 0, 270, 228], back: [3, 12], tip: 5, tipAz: 90, cut: 4, bite: [0.05, 0.2], ragged: 0.2 }),
      body(r01, { a: a * 0.55, b: b * 0.8, h: lerp(0.52, 0.7, r01()), bearings: [90, 40, 140, 180, 0, 270], back: [4, 16], at: [a * lerp(-0.4, 0.4, r01()), b * 0.42], tip: 9, tipAz: 90, cut: 2 }),
      body(r01, { a: a * 0.32, b: b * 0.6, h: lerp(0.24, 0.4, r01()), sides: 5, at: [a * lerp(-0.5, 0.5, r01()), b * 0.7], tip: 14, cut: 2 }),
    ],
    joints: { strike: 0, dip: 6, to: 60, every: [0.42, 0.36, 0.27], uneven: 0.9, brick: 0.6, step: 0.05, ledge: 0.03, lost: 0.12, hole: 0.1, bevel: 0.016, gap: 0.005, deep: 0.07, blocky: 0.66, tilt: 0.14, one: 0.62 },
    round: 0.03, sway: 0.06, chips: [0.022, 0.008, 3.2, 8.5], join: 0.015, flute: [0.02, 4],
  }))),
  // a block fallen from one: square, sharp
  ...[[9, 0.92, 0.78], [21, 1.15, 0.72], [37, 0.8, 0.74], [43, 1.02, 0.9]].map(([seed, a, b], i) => shape(`block${i}`, 'boulder', 5900 + seed, [a, b], (r01) => {
    const t = 90 * r01()
    return {
      bodies: [body(r01, { a, b, bearings: [t, t + 88, t + 180, t + 272, t + 40 + 20 * r01()], back: [-3, 13], tip: lerp(6, 20, r01()), cut: 3, bite: [0.1, 0.3], slant: [30, 60], ragged: 0.08 })],
      joints: { strike: t, dip: 12, to: t, every: [0.68, 0.6, 0.46], uneven: 0.7, step: 0.04, ledge: 0.02, lost: 0.12, hole: 0.1, bevel: 0.016, gap: 0.005, deep: 0.06, blocky: 0.25 },
      round: 0.026, sway: 0.045, chips: [0.036, 0.012, 2.2, 6.2],
    }
  })),
  // a monolith: one great splinter, all planes and cracks
  ...[[15, 0.5, 0.38, 14], [27, 0.42, 0.34, 26], [33, 0.6, 0.4, 20]].map(([seed, a, b, tip], i) => shape(`monolith${i}`, 'giant', 6100 + seed, [a, b], (r01) => ({
    bodies: [
      body(r01, { a, b, sides: 6, back: [4, 19], tip: tip + 6, cut: 5, bite: [0.14, 0.56], slant: [16, 46], ragged: 0.2 }),
      body(r01, { a: a * 0.72, b: b * 0.7, h: lerp(0.4, 0.62, r01()), sides: 5, back: [4, 18], at: [a * 0.42 * (r01() < 0.5 ? -1 : 1), b * 0.36], tip: 24, cut: 2, slant: [20, 50] }),
    ],
    joints: { strike: 35, dip: 24, to: 40, every: [0.26, 0.22, 0.4], uneven: 0.85, brick: 0.35, step: 0.025, ledge: 0.015, lost: 0.08, hole: 0.06, bevel: 0.011, gap: 0.004, deep: 0.05, blocky: 0.34, tilt: 0.16, one: 0.5 },
    round: 0.018, sway: 0.05, chips: [0.026, 0.01, 3.4, 9], join: 0.01,
  }))),
  // a great slab tipped up out of the ground, its front hanging over
  ...[[41, 1.25, 0.74, 26], [53, 1.05, 0.8, 34]].map(([seed, a, b, tip], i) => shape(`leaning${i}`, 'giant', 6300 + seed, [a, b], (r01) => ({
    bodies: [
      // (its broad back runs down toward -x; its end, at +x, faces out and a little down)
      [plane(Math.PI, (90 - tip) * D, 0, 0.72), plane(0.06, -16 * D, a * 0.72, 0), plane(-0.62, -4 * D, a * 0.82, 0), plane(Math.PI / 2, 10 * D, b * 0.9), plane(-Math.PI / 2, 6 * D, b * 0.92), plane(2.3, 30 * D, a * 0.86, 0.02), plane(-2.35, 26 * D, a * 0.86, 0.02), plane(0.9, 28 * D, a * 0.8, 0.42)],
      body(r01, { a: a * 0.42, b: b * 0.7, h: 0.34, sides: 5, at: [a * 0.52, b * 0.12], tip: 12, cut: 2 }),
    ],
    joints: { strike: 0, dip: tip, to: 180, every: [0.85, 0.6, 0.23], uneven: 0.8, brick: 0.3, step: 0.03, ledge: 0.035, lost: 0.08, hole: 0.08, bevel: 0.018, gap: 0.005, deep: 0.06, blocky: 0.5 },
    round: 0.03, sway: 0.07, chips: [0.02, 0.008, 2.6, 7], join: 0.01,
  }))),
  // a slab lying flat, broken off along its beds
  ...[[57, 2.0, 1.35], [61, 1.7, 1.25], [67, 2.4, 1.3]].map(([seed, a, b], i) => shape(`slab${i}`, 'boulder', 6500 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a, b, sides: 7, back: [4, 28], tip: 5, cut: 3, bite: [0.05, 0.3], slant: [40, 70], ragged: 0.2 })],
    joints: { strike: 40 * r01(), dip: 5, to: 90, every: [1.5, 1.2, 0.42], uneven: 0.8, step: 0.07, ledge: 0.12, lost: 0.12, hole: 0.18, bevel: 0.045, gap: 0.01, deep: 0.1, blocky: 0.4 },
    round: 0.06, sway: 0.13, chips: [0.05, 0.016, 1.5, 4.2],
  }))),
  // ---- bedded: red sandstone. Ledges, and towers left standing ----
  ...[[71, 0.36, 0.31], [79, 0.46, 0.33]].map(([seed, a, b], i) => shape(`tower${i}`, 'giant', 6700 + seed, [a * 1.5, b * 1.5], (r01) => ({
    bodies: [
      body(r01, { a, b, sides: 7, back: [1, 6], tip: 6, cut: 3, bite: [0.03, 0.16], slant: [24, 54], ragged: 0.16 }),
      body(r01, { a: a * 1.15, b: b * 1.15, h: lerp(0.5, 0.66, r01()), sides: 6, back: [2, 8], at: [a * 0.2, -b * 0.16], tip: 9, cut: 3, ragged: 0.2 }),
      body(r01, { a: a * 1.75, b: b * 1.75, h: 0.24, sides: 7, back: [34, 46], tip: 10, cut: 2, slant: [50, 66] }), // (the slope of what has come down off it)
    ],
    joints: { strike: 15, dip: 3, to: 30, every: [0.17, 0.15, 0.145], uneven: 0.85, brick: 0.12, step: 0.03, ledge: 0.022, lost: 0.07, hole: 0.05, bevel: 0.016, gap: 0.004, deep: 0.05, blocky: 0.55 },
    round: 0.03, sway: 0.06, chips: [0.014, 0.005, 4, 10], join: 0.03, flute: [0.028, 6], bands: 0.55,
  }))),
  ...[[83, 0.95, 0.66], [89, 1.25, 0.8]].map(([seed, a, b], i) => shape(`butte${i}`, 'giant', 6900 + seed, [a * 1.12, b * 1.12], (r01) => ({
    bodies: [
      body(r01, { a, b, sides: 7, back: [2, 9], tip: 4, cut: 4, bite: [0.04, 0.2], slant: [28, 58], ragged: 0.24 }),
      body(r01, { a: a * 1.06, b: b * 1.04, h: 0.6, sides: 7, back: [6, 16], tip: 6, cut: 3, at: [a * 0.06, b * 0.06], ragged: 0.2 }),
      body(r01, { a: a * 1.24, b: b * 1.24, h: 0.27, sides: 7, back: [32, 46], tip: 9, cut: 2, slant: [50, 66] }),
    ],
    joints: { strike: 20, dip: 4, to: 50, every: [0.42, 0.36, 0.155], uneven: 0.95, brick: 0.6, step: 0.03, ledge: 0.04, lost: 0.08, hole: 0.07, bevel: 0.016, gap: 0.004, deep: 0.05, blocky: 0.5, one: 0.72 },
    round: 0.04, sway: 0.08, chips: [0.016, 0.006, 3.4, 9], join: 0.03, flute: [0.02, 5], hollow: [0.05, 3.2], bands: 0.55,
  }))),
  // a ledge: a few beds of it coming out of the ground, step over step, facing +z
  ...[[97, 2.5, 1.1], [101, 3.1, 1.25]].map(([seed, a, b], i) => shape(`ledge${i}`, 'giant', 7100 + seed, [a, b], (r01) => ({
    bodies: [
      body(r01, { a: a * 0.94, b: b * 0.6, bearings: [90, 66, 116, 180, 0, 270], back: [4, 14], at: [0, -b * 0.3], tip: 4, tipAz: 90, cut: 3, ragged: 0.22 }),
      body(r01, { a: a * 0.84, b: b * 0.6, h: 0.66, bearings: [90, 60, 122, 180, 0, 270], back: [4, 16], at: [a * lerp(-0.12, 0.12, r01()), b * 0.02], tip: 4, tipAz: 90, cut: 2, ragged: 0.22 }),
      body(r01, { a: a * 0.72, b: b * 0.6, h: 0.32, bearings: [90, 58, 126, 180, 0, 270], back: [6, 18], at: [a * lerp(-0.2, 0.2, r01()), b * 0.36], tip: 5, tipAz: 90, cut: 2, ragged: 0.22 }),
    ],
    joints: { strike: 0, dip: 4, to: 90, every: [1.0, 0.85, 0.27], uneven: 0.92, brick: 0.7, step: 0.07, ledge: 0.06, lost: 0.1, hole: 0.16, bevel: 0.032, gap: 0.006, deep: 0.08, blocky: 0.66, one: 0.7 },
    round: 0.045, sway: 0.13, chips: [0.026, 0.01, 2.2, 6], join: 0.02,
  }))),
  // slickrock: a dome of it the wind has rubbed smooth across its beds
  ...[[103, 1.5, 1.15], [107, 1.9, 1.2]].map(([seed, a, b], i) => shape(`dome${i}`, 'giant', 7300 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a, b, sides: 7, back: [22, 40], tip: 8, cut: 6, bite: [0.1, 0.36], slant: [44, 72], ragged: 0.12 })],
    joints: { strike: 30, dip: 13, to: 20, every: [3, 3, 0.19], uneven: 0.85, step: 0, ledge: 0.024, bevel: 0.04, gap: 0.002, deep: 0.04, blocky: 0, tilt: 0, one: 0.4 },
    round: 0.22, sway: 0.15, chips: [0.012, 0.004, 2, 5], hollow: [0.05, 2.2], bands: 0.5,
  }))),
  // what is left of a bed of soft sandstone under a hard one: a low, wide block with that for a lid, hanging over a little; rounded at its corners, the beds worn into it all the way round, its
  // sides running down in folds to a foot that spreads out into the sand
  ...[[401, 1.0, 0.72], [409, 0.86, 0.78]].map(([seed, a, b], i) => shape(`layered${i}`, 'giant', 11100 + seed, [a * 1.42, b * 1.42], (r01) => {
    const lid = body(r01, { a: a * 1.06, b: b * 1.08, sides: 9, back: [-3, 5], tip: 3.5, cut: 3, bite: [0.02, 0.07], slant: [40, 62], ragged: 0.13 })
    return {
      bodies: [
        [...lid.slice(0, 13), [0, -1, 0, -0.8]],
        body(r01, { a: a * 0.94, b: b * 0.95, h: 0.95, sides: 9, back: [3, 10], tip: 3, cut: 2, bite: [0.02, 0.08], ragged: 0.12 }),
        body(r01, { a: a * 1.2, b: b * 1.2, h: 0.56, sides: 13, back: [24, 34], tip: 6, cut: 1, bite: [0.02, 0.1], slant: [44, 60], ragged: 0.1 }),
        body(r01, { a: a * 1.42, b: b * 1.42, h: 0.26, sides: 13, back: [44, 54], tip: 5, cut: 0, ragged: 0.1 }),
      ],
      joints: { strike: 20, dip: 3, to: 40, every: [1.2, 1.0, 0.08], uneven: 0.95, brick: 0, step: 0.01, ledge: 0.045, lost: 0, hole: 0, bevel: 0.018, gap: 0.003, deep: 0.035, blocky: 0.04, tilt: 0.03, one: 0.35 },
      round: 0.1, sway: 0.11, chips: [0.01, 0.004, 2.4, 7], join: 0.12, flute: [0.05, 4.5], bands: 0.7, marks: [2.6, 9],
    }
  })),
  // a rock on a foot the blown sand has eaten thin
  shape('pedestal0', 'giant', 7501, [0.72, 0.6], (r01) => ({
    bodies: [body(r01, { a: 0.7, b: 0.58, sides: 7, back: [-6, 6], tip: 7, cut: 5, bite: [0.06, 0.24], ragged: 0.12 })],
    joints: { strike: 10, dip: 4, to: 0, every: [0.8, 0.8, 0.17], uneven: 0.85, step: 0.03, ledge: 0.06, bevel: 0.035, gap: 0.004, deep: 0.05, blocky: 0.1, tilt: 0.04 },
    round: 0.08, sway: 0.09, under: [0.36, 0.5], chips: [0.018, 0.006, 3, 8], hollow: [0.04, 4], bands: 0.5,
  })),
  // ---- leaved: slate, schist. Plates standing on edge ----
  ...[[109, 0.6, 0.2], [113, 0.8, 0.26]].map(([seed, a, b], i) => shape(`plate${i}`, 'boulder', 7700 + seed, [a, b * 1.5], (r01) => ({
    bodies: [body(r01, { a, b, bearings: [90, 270, 0, 180, 38, 215], back: [2, 12], tip: 24, tipAz: 10, cut: 2, bite: [0.1, 0.4], slant: [20, 45], ragged: 0.12 })],
    joints: { strike: 0, dip: 84, to: 90, every: [0.7, 0.5, 0.085], uneven: 0.8, step: 0.025, ledge: 0.06, lost: 0.1, hole: 0.08, bevel: 0.01, gap: 0.004, deep: 0.05, blocky: 0.35 },
    round: 0.015, sway: 0.05, chips: [0.022, 0.008, 3, 8],
  }))),
  // ---- columns: basalt ----
  ...[[127, 0.62, 0.56], [131, 0.86, 0.6]].map(([seed, a, b], i) => shape(`columns${i}`, 'giant', 7900 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a, b, sides: 7, back: [0, 5], tip: 14, cut: 3, bite: [0.1, 0.4], slant: [20, 46], ragged: 0.16 }), body(r01, { a: a * 0.8, b: b * 0.8, h: 0.5, sides: 6, back: [0, 6], at: [a * 0.34, b * 0.3], tip: 12, cut: 2 })],
    joints: { strike: 12, dip: 3, to: 60, every: [0.24, 0.24, 0.5], uneven: 0.6, brick: 0, step: 0.12, ledge: 0, lost: 0, bevel: 0.02, gap: 0.007, deep: 0.1, blocky: 0.75 },
    round: 0.02, sway: 0.04, chips: [0.01, 0.005, 4, 9], join: 0.01,
  }))),
  // a slab of it, broken off a sheet that has cooled: flat on top, sheer at its sides, hardly worn
  ...[[181, 1.0, 0.84], [191, 1.2, 0.8]].map(([seed, a, b], i) => shape(`raft${i}`, 'boulder', 8000 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a, b, sides: 7, back: [-3, 12], tip: lerp(2, 6, r01()), cut: 3, bite: [0.04, 0.24], slant: [34, 58], ragged: 0.14 })],
    joints: { strike: 60 * r01(), dip: 4, to: 40, every: [0.95, 0.8, 0.27], uneven: 0.85, step: 0.03, ledge: 0.045, lost: 0.08, hole: 0.08, bevel: 0.014, gap: 0.005, deep: 0.06, blocky: 0.22, one: 0.7 },
    round: 0.022, sway: 0.05, chips: [0.026, 0.009, 2.4, 6.5],
  }))),
  // ---- what water has rolled ----
  ...[[137, 1.35, 1.0], [139, 1.15, 0.92], [149, 1.6, 1.05]].map(([seed, a, b], i) => shape(`rolled${i}`, 'boulder', 8100 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a, b, sides: 6, back: [0, 26], tip: 8, cut: 6, bite: [0.12, 0.34], slant: [38, 68], ragged: 0.06 })],
    joints: { strike: 30, dip: 14, to: 100, every: [1.4, 1.2, 0.9], uneven: 0.6, step: 0.01, ledge: 0.01, bevel: 0.03, gap: 0.001, deep: 0.02 },
    round: 0.3, sway: 0.1, chips: [0.01, 0.003, 1.8, 5], worn: 0.62, under: [0.14, 0.34],
  }))),
  // ---- stones: off the big ones, sharp, or worn ----
  ...[[151, 1.15, 0.85], [157, 1.45, 0.9], [163, 1.05, 0.95]].map(([seed, a, b], i) => shape(`shard${i}`, 'stone', 8300 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a, b, sides: 5, back: [2, 30], tip: 20, cut: 3, bite: [0.1, 0.45], slant: [26, 60], ragged: 0.14 })],
    joints: { strike: 60 * r01(), dip: 20, to: 40, every: [1, 0.9, 0.6], uneven: 0.7, step: 0.05, ledge: 0.04, bevel: 0.02, gap: 0.004, deep: 0.05, blocky: 0.15 },
    round: 0.045, sway: 0.1, chips: [0.05, 0.014, 1.8, 5],
  }))),
  ...[[167, 1.2, 0.95], [173, 1.35, 1.0]].map(([seed, a, b], i) => shape(`cobble${i}`, 'stone', 8500 + seed, [a, b], (r01) => ({
    bodies: [body(r01, { a, b, sides: 6, back: [4, 32], tip: 10, cut: 5, bite: [0.14, 0.36], slant: [38, 66], ragged: 0.08 })],
    round: 0.22, sway: 0.13, chips: [0.03, 0.008, 1.6, 4.4], worn: 0.35,
  }))),
  // ---- the great ones: what a mountain shows where it breaks off. None of them is a box: their joints cross at a slant, they are pillars, wedges and
  // splinters run together, each to its own height, and there are many cracks to their height, so they read as large ----
  // a buttress: a cliff's length of upright pillars, the weather in the cracks between them, their heads rounded off; its front looks along +z
  ...[[211, 0.34, 0.24, 16], [223, 0.42, 0.26, -22], [227, 0.3, 0.28, 8], [229, 0.48, 0.24, 30]].map(([seed, a, b, strike], i) => shape(`buttress${i}`, 'giant', 9100 + seed, [a * 1.35, b * 1.45], (r01) => {
    const pillar = (x, z, w, h, o) => body(r01, { a: w * lerp(0.9, 1.15, r01()), b: w * lerp(0.8, 1.1, r01()), h, sides: 6, back: [0, 8], tip: lerp(12, 30, r01()), tipAz: lerp(20, 160, r01()), cut: 4, bite: [0.03, 0.18], slant: [34, 66], at: [x, z], ragged: 0.22, ...o }), s = r01() < 0.5 ? -1 : 1
    return {
      bodies: [
        pillar(-0.3 * a * s, -0.3 * b, 0.62 * a, 1), pillar(0.52 * a * s, -0.2 * b, 0.52 * a, lerp(0.84, 0.94, r01())), pillar(0.12 * a * s, 0.42 * b, 0.4 * a, lerp(0.6, 0.78, r01())),
        pillar(-0.78 * a * s, 0.3 * b, 0.38 * a, lerp(0.42, 0.6, r01())), pillar(0.1 * a, 0.2 * b, 1.05 * a, lerp(0.16, 0.26, r01()), { back: [16, 34], cut: 3 }),
      ],
      joints: { strike, dip: 9, to: 200 + 60 * r01(), every: [0.13, 0.105, 0.24], uneven: 0.95, brick: 0.45, step: 0.014, ledge: 0.012, lost: 0.07, hole: 0.035, bevel: 0.009, gap: 0.0026, deep: 0.035, blocky: 0.2, tilt: 0.16, one: 0.55, skew: 28 },
      round: 0.028, sway: 0.075, chips: [0.024, 0.007, 4.5, 13], join: 0.008, flute: [0.02, 7], marks: [5, 18],
    }
  })),
  // a sheer wall of great plates, one before another, split off along the hill's own face; its front looks along +z
  ...[[233, 0.52, 0.2, 14], [239, 0.6, 0.22, -18]].map(([seed, a, b, strike], i) => shape(`face${i}`, 'giant', 9300 + seed, [a * 1.2, b * 1.7], (r01) => {
    const plate = (x, z, w, h, lean) => body(r01, { a: w, b: b * 0.75, h, bearings: [90 + lerp(-14, 14, r01()), 48 + 24 * r01(), 128 + 24 * r01(), 182, 268, -4], back: [1, 7], tip: lerp(14, 30, r01()), tipAz: lean, cut: 4, bite: [0.03, 0.26], slant: [18, 52], at: [x, z], ragged: 0.24 })
    return {
      bodies: [plate(-0.36 * a, -0.4 * b, 0.62 * a, 1, 30), plate(0.42 * a, -0.25 * b, 0.56 * a, lerp(0.8, 0.92, r01()), 150), plate(0.02, 0.22 * b, 0.44 * a, lerp(0.56, 0.72, r01()), 60), plate(-0.6 * a, 0.42 * b, 0.36 * a, lerp(0.34, 0.5, r01()), 120), plate(0.5 * a, 0.6 * b, 0.4 * a, lerp(0.2, 0.32, r01()), 80)],
      joints: { strike, dip: 14, to: 30, every: [0.17, 0.09, 0.2], uneven: 0.95, brick: 0.5, step: 0.012, ledge: 0.01, lost: 0.06, hole: 0.03, bevel: 0.006, gap: 0.0022, deep: 0.03, blocky: 0.26, tilt: 0.16, one: 0.5, skew: -24 },
      round: 0.014, sway: 0.06, chips: [0.022, 0.007, 5, 14], join: 0.006, flute: [0.012, 8], marks: [5, 18],
    }
  })),
  // a crag: splinters leaning on each other, up to a broken point
  ...[[241, 0.6, 0.48, 40], [251, 0.72, 0.5, 200], [257, 0.52, 0.5, 120]].map(([seed, a, b, way], i) => shape(`crag${i}`, 'giant', 9500 + seed, [a * 1.12, b * 1.15], (r01) => {
    const splinter = (x, z, w, h, tipAz, tip) => body(r01, { a: w * lerp(0.9, 1.2, r01()), b: w * lerp(0.7, 0.95, r01()), h, sides: 5, back: [3, 26], tip, tipAz, cut: 3, bite: [0.12, 0.5], slant: [14, 44], at: [x, z], ragged: 0.2 })
    const c = Math.cos(way * D), s = Math.sin(way * D)
    return {
      bodies: [splinter(-0.12 * c, -0.12 * s, 0.6 * a, 1, way, 38), splinter(0.34 * a * c, 0.34 * b * s, 0.52 * a, 0.74, way + 30, 34), splinter(-0.4 * a * s, 0.42 * b * c, 0.46 * a, 0.56, way - 50, 30), splinter(0.6 * a * c + 0.2 * a * s, 0.5 * b * s - 0.2 * b * c, 0.42 * a, 0.36, way + 10, 26), splinter(0.5 * a * s, -0.5 * b * c, 0.4 * a, 0.28, way + 90, 24)],
      joints: { strike: way, dip: 34, to: way, every: [0.24, 0.2, 0.13], uneven: 0.95, brick: 0.5, step: 0.016, ledge: 0.02, lost: 0.06, hole: 0.04, bevel: 0.009, gap: 0.0035, deep: 0.04, blocky: 0.2, tilt: 0.18, one: 0.5, skew: 26 },
      round: 0.016, sway: 0.06, chips: [0.032, 0.01, 3.6, 10], join: 0.006, marks: [3.6, 13],
    }
  })),
  // an outcrop: beds tipped up out of the hill. A long easy back (toward -z), a broken front (toward +z), and a crest that climbs and drops
  ...[[263, 1.9, 1.0], [269, 2.3, 1.05], [271, 1.5, 1.1]].map(([seed, a, b], i) => shape(`outcrop${i}`, 'giant', 9700 + seed, [a, b], (r01) => {
    // (one bed's broken end: its back slopes off, its front stands steep, its two sides break off anyhow)
    const wedge = (x, z, w, h, fall) => {
      const deg = (lo, hi) => lerp(lo, hi, r01()) * D
      return [plane(-Math.PI / 2 + deg(-24, 24), deg(56, 70), 0, h), plane(Math.PI / 2 + deg(-26, 26), deg(-6, 16), 0.42 * b), plane(deg(20, 50), deg(4, 24), 1.25 * w), plane(Math.PI - deg(16, 48), deg(4, 26), 1.25 * w), plane(fall > 0 ? 0.3 : Math.PI - 0.3, deg(66, 78), 0, h * 1.02), plane(Math.PI / 2 + deg(-50, 50), deg(38, 58), 0.2 * b, h * 0.86), plane(deg(-60, -30), deg(10, 30), 1.35 * w), plane(Math.PI + deg(30, 60), deg(10, 30), 1.35 * w)]
        .map(([nx, ny, nz, d]) => [nx, ny, nz, d + nx * x + nz * z])
    }
    return {
      bodies: [wedge(-0.2 * a, -0.1 * b, 0.46 * a, 1, 1), wedge(0.36 * a, 0.02 * b, 0.42 * a, lerp(0.68, 0.84, r01()), 1), wedge(-0.64 * a, 0.12 * b, 0.34 * a, lerp(0.5, 0.7, r01()), -1), wedge(0.08 * a, 0.36 * b, 0.34 * a, lerp(0.36, 0.5, r01()), -1), wedge(0.68 * a, 0.2 * b, 0.28 * a, lerp(0.3, 0.44, r01()), 1)],
      joints: { strike: 8, dip: 27, to: 262, every: [0.52, 0.4, 0.17], uneven: 0.95, brick: 0.6, step: 0.03, ledge: 0.045, lost: 0.08, hole: 0.09, bevel: 0.018, gap: 0.006, deep: 0.06, blocky: 0.24, tilt: 0.16, one: 0.55, skew: 30 },
      round: 0.03, sway: 0.11, chips: [0.055, 0.016, 2.2, 6.5], join: 0.012, marks: [2.6, 10],
    }
  })),
  // a hulk: a boulder as large as a house, its corners long gone, cracked through, one side sheared off
  ...[[277, 0.98, 0.82], [281, 1.2, 0.86], [283, 0.84, 0.8]].map(([seed, a, b], i) => shape(`hulk${i}`, 'giant', 9900 + seed, [a, b], (r01) => ({
    bodies: [
      body(r01, { a: a * 0.92, b: b * 0.92, sides: 7, back: [-6, 24], tip: lerp(14, 30, r01()), cut: 7, bite: [0.14, 0.5], slant: [26, 60], ragged: 0.24 }),
      body(r01, { a: a * 0.5, b: b * 0.6, h: lerp(0.4, 0.62, r01()), sides: 6, at: [a * 0.42, b * 0.34], back: [2, 26], cut: 4, tip: 24, bite: [0.1, 0.4] }),
      body(r01, { a: a * 0.42, b: b * 0.4, h: lerp(0.24, 0.36, r01()), sides: 5, at: [-a * 0.5, b * 0.44], back: [8, 30], cut: 3, tip: 26 }),
    ],
    joints: { strike: 70 * r01(), dip: 24, to: 360 * r01(), every: [0.5, 0.42, 0.34], uneven: 0.95, step: 0.018, ledge: 0.014, lost: 0.05, hole: 0.05, bevel: 0.014, gap: 0.0045, deep: 0.05, blocky: 0.06, tilt: 0.12, one: 0.72, skew: 32 },
    round: 0.075, sway: 0.14, chips: [0.045, 0.012, 2.4, 6.5], under: [0.1, 0.2], join: 0.02, marks: [2.6, 10],
  }))),
  // a wedge: a boulder split off a crag, one flat side, one sharp end (the block's place where no boxes are wanted)
  ...[[293, 1.05, 0.72], [307, 0.9, 0.8], [311, 1.25, 0.76], [313, 0.95, 0.66]].map(([seed, a, b], i) => shape(`wedge${i}`, 'boulder', 10100 + seed, [a, b], (r01) => {
    const t = TAU * r01()
    return {
      bodies: [
        [plane(t, lerp(50, 64, r01()) * D, 0, 0.98), ...body(r01, { a, b, sides: 5, back: [-6, 30], tip: 34, tipAz: t / D + 150, cut: 3, bite: [0.16, 0.6], slant: [20, 56], ragged: 0.2 })].slice(0, PLANES),
        body(r01, { a: a * 0.5, b: b * 0.55, h: lerp(0.3, 0.5, r01()), sides: 5, at: [a * 0.4 * Math.cos(t), b * 0.4 * Math.sin(t)], back: [4, 30], tip: 28, cut: 2 }),
      ],
      joints: { strike: 90 * r01(), dip: 28, to: t / D, every: [0.7, 0.6, 0.4], uneven: 0.9, step: 0.03, ledge: 0.02, lost: 0.06, hole: 0.07, bevel: 0.014, gap: 0.005, deep: 0.05, blocky: 0.08, tilt: 0.16, one: 0.7, skew: 34 },
      round: 0.035, sway: 0.08, chips: [0.05, 0.014, 2.2, 6], join: 0.014,
    }
  })),
  // ---- what a river leaves standing where it has cut down: each with a broad, nearly level head, that turf can lie on; its front (toward +z) broken off in steps ----
  // a holm: a low islet, broader than it is high
  ...[[331, 0.78, 0.62], [337, 0.9, 0.64], [347, 0.7, 0.62]].map(([seed, a, b], i) => shape(`holm${i}`, 'giant', 11100 + seed, [a, b], (r01) => {
    const s = i & 1 ? -1 : 1
    return {
      bodies: [
        body(r01, { a: a * 0.98, b: b * 0.94, sides: 7, back: [3, 15], tip: 3 + 4 * r01(), tipAz: 90, cut: 4, bite: [0.05, 0.26], slant: [34, 60], at: [0, -0.06 * b], ragged: 0.2 }),
        body(r01, { a: a * 0.56, b: b * 0.5, h: lerp(0.7, 0.82, r01()), sides: 6, back: [4, 18], at: [a * 0.34 * s, b * 0.5], tip: 9, tipAz: 90, cut: 3, bite: [0.08, 0.26] }),
        body(r01, { a: a * 0.4, b: b * 0.42, h: lerp(0.44, 0.6, r01()), sides: 5, back: [6, 22], at: [-a * 0.52 * s, b * 0.52], tip: 16, cut: 2 }),
      ],
      joints: { strike: 40 * r01(), dip: 8, to: 80, every: [0.46, 0.4, 0.26], uneven: 0.95, brick: 0.5, step: 0.018, ledge: 0.018, lost: 0.06, hole: 0.05, bevel: 0.012, gap: 0.0045, deep: 0.05, blocky: 0.2, tilt: 0.16, one: 0.6, skew: 28 },
      round: 0.028, sway: 0.09, chips: [0.034, 0.01, 2.8, 8], join: 0.012, marks: [2.8, 10],
    }
  })),
  // a stump: about as high as it is across, great slabs leaning on each other, the foremost broken off lower
  ...[[353, 0.46, 0.38, 20], [359, 0.52, 0.4, -26], [367, 0.44, 0.42, 48]].map(([seed, a, b, strike], i) => shape(`stump${i}`, 'giant', 11300 + seed, [a, b], (r01) => {
    const s = i & 1 ? -1 : 1
    return {
      bodies: [
        body(r01, { a: a * 0.94, b: b * 0.86, sides: 6, back: [1, 9], tip: 3 + 4 * r01(), tipAz: 90, cut: 4, bite: [0.04, 0.24], slant: [28, 58], at: [0, -0.12 * b], ragged: 0.2 }),
        body(r01, { a: a * 0.52, b: b * 0.52, h: lerp(0.76, 0.88, r01()), sides: 6, back: [1, 12], at: [a * 0.36 * s, b * 0.46], tip: 10, tipAz: 90, cut: 3, bite: [0.06, 0.24], slant: [26, 56] }),
        body(r01, { a: a * 0.4, b: b * 0.44, h: lerp(0.52, 0.66, r01()), sides: 5, back: [2, 15], at: [-a * 0.5 * s, b * 0.52], tip: 18, tipAz: 100, cut: 3, bite: [0.08, 0.3], slant: [22, 52] }),
        body(r01, { a: a * 0.44, b: b * 0.4, h: lerp(0.24, 0.36, r01()), sides: 5, back: [6, 26], at: [a * 0.12 * s, b * 0.76], tip: 20, cut: 2 }),
      ],
      joints: { strike, dip: 14, to: 150, every: [0.3, 0.25, 0.24], uneven: 0.95, brick: 0.5, step: 0.014, ledge: 0.013, lost: 0.06, hole: 0.035, bevel: 0.009, gap: 0.003, deep: 0.04, blocky: 0.18, tilt: 0.17, one: 0.6, skew: 30 },
      round: 0.02, sway: 0.07, chips: [0.026, 0.008, 3.6, 10], join: 0.009, marks: [3.6, 13],
    }
  })),
  // a spur: the end of a ridge, that the water has cut down on both sides of: tall, in upright slabs that lean, each before a higher one
  ...[[373, 0.32, 0.25, 12], [379, 0.36, 0.28, -34], [383, 0.3, 0.29, 30], [389, 0.38, 0.26, 62]].map(([seed, a, b, strike], i) => shape(`spur${i}`, 'giant', 11500 + seed, [a, b], (r01) => {
    const s = i & 1 ? -1 : 1, slab = (x, z, w, h, o) => body(r01, { a: a * w * lerp(0.92, 1.12, r01()), b: b * w * lerp(0.86, 1.08, r01()), h, sides: 5 + (r01() < 0.5 ? 1 : 0), back: [0, 7], at: [a * x, b * z], cut: 3, bite: [0.04, 0.24], slant: [22, 56], ragged: 0.2, ...o })
    return {
      bodies: [
        slab(0, -0.14, 0.92, 1, { tip: 3 + 4 * r01(), tipAz: 90, sides: 7, cut: 4, bite: [0.03, 0.16] }),
        slab(0.36 * s, 0.4, 0.58, lerp(0.8, 0.9, r01()), { tip: 10, tipAz: 90 }),
        slab(-0.46 * s, 0.42, 0.5, lerp(0.58, 0.72, r01()), { tip: 18, tipAz: 80 }),
        slab(0.05 * s, 0.7, 0.46, lerp(0.36, 0.48, r01()), { tip: 20, tipAz: 100, back: [2, 13] }),
        slab(-0.2 * s, 0.1, 1.02, lerp(0.12, 0.2, r01()), { back: [14, 32], tip: 16, cut: 2 }),
      ],
      joints: { strike, dip: 11, to: 210, every: [0.17, 0.14, 0.2], uneven: 0.95, brick: 0.5, step: 0.011, ledge: 0.01, lost: 0.06, hole: 0.026, bevel: 0.007, gap: 0.0024, deep: 0.03, blocky: 0.18, tilt: 0.17, one: 0.6, skew: 30 },
      round: 0.015, sway: 0.055, chips: [0.02, 0.0065, 4.8, 14], join: 0.007, marks: [5, 18],
    }
  })),
]
export const SHAPE = Object.fromEntries(SHAPES.map((s, i) => [s.name, i]))

// ---- as the shader reads them (stones.js: uForm): a row to a shape, its bodies' planes, then its numbers ----
const NUM = PLANES * BODIES
export const ROWT = NUM + 12
const MARKS = { giant: [2.4, 9], boulder: [1.5, 5.5], stone: [1, 3] } // (how many of its broad markings and of its fine ones to its height: so they are about as large on any)
export function shapeTable(list) {
  const data = new Float32Array(ROWT * 4 * list.length)
  list.forEach((v, row) => {
    const s = SHAPES[v], at = (i) => (row * ROWT + i) * 4, j = s.joints
    for (let i = 0; i < NUM; i++) data.set([0, 1, 0, 99], at(i)) // (99: no plane there)
    s.bodies.forEach((planes, b) => planes.slice(0, PLANES).forEach(([x, y, z, d], i) => { const l = Math.hypot(x, y, z); data.set([x / l, y / l, z / l, d / l], at(b * PLANES + i)) }))
    // its joints' own axes: c up through the beds, a along the strike, b across
    const dip = j.dip * D, to = j.to * D, c = [Math.sin(dip) * Math.cos(to), Math.cos(dip), Math.sin(dip) * Math.sin(to)], st = j.strike * D
    const f = [Math.cos(st), 0, Math.sin(st)], k = f[0] * c[0] + f[1] * c[1] + f[2] * c[2], a = unit([f[0] - k * c[0], f[1] - k * c[1], f[2] - k * c[2]])
    const b0 = [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]], sk = j.skew * D, b = b0.map((v, i) => v * Math.cos(sk) + a[i] * Math.sin(sk))
    data.set([s.asp[0], 1, s.asp[1], s.seed % 997], at(NUM + 0))
    data.set([...a, j.every[0]], at(NUM + 1))
    data.set([...b, j.every[1]], at(NUM + 2))
    data.set([...c, j.every[2]], at(NUM + 3))
    data.set([j.uneven, j.brick, j.step, j.ledge], at(NUM + 4))
    data.set([j.lost, j.hole, j.bevel, j.gap], at(NUM + 5))
    data.set([j.deep, s.round, s.sway, s.join], at(NUM + 6))
    data.set(s.chips, at(NUM + 7))
    data.set([...s.hollow, ...s.under], at(NUM + 8))
    data.set([...s.flute, s.worn, s.flat], at(NUM + 9))
    data.set([j.blocky, s.bands, ...(s.marks ?? MARKS[s.size])], at(NUM + 10))
    data.set([j.tilt, j.one, 0, 0], at(NUM + 11))
  })
  return data
}

// ---- the stones --------------------------------------------------------------------------------------------
// Each kind of stone's colours as a painter would mix them by day, from its deepest gap to its sunlit edge (8 stops, as every ramp here): the
// shade cool, the light warm. A stone is never one colour: broad patches of it go over into a second and a third pile of the
// same lightness (piles). keep: how much of its own colour it holds against that of the light (relight)
export const STONES = {
  // pale limestone and granite: cream in the sun, blue-violet in the shade
  pale: {
    ramp: ['#262a4a', '#3d446a', '#5b648c', '#828aa9', '#aaacba', '#d0c9bf', '#ece2ce', '#fbf5e6'],
    piles: [['#2c274e', '#463f6d', '#686090', '#8f87ad', '#b4a9be', '#d6c7c5', '#eedfd0', '#fbf2e4'], ['#1f3046', '#354c62', '#526c7f', '#7a929a', '#a5b0a8', '#cccbb2', '#e8e1c4', '#f9f3da']],
  },
  // the boulders by the Marsh's pools and the Stream: honey and rose in the sun, lilac in the shade
  honey: {
    ramp: ['#2e2f52', '#4c4d76', '#6e6f98', '#9594b3', '#c6b2a8', '#e8cfab', '#f8e6c0', '#fef5de'],
    piles: [['#342b50', '#554a74', '#7a6c96', '#a08fae', '#cdafa6', '#ecccb0', '#f9e2c6', '#fff3e2'], ['#28344e', '#44546c', '#65778c', '#8e9ca7', '#bab5a5', '#dfd4a9', '#f5eabf', '#fdf7dd']],
  },
  // a grey mountain stone, weathered brown where the damp gets in
  grey: {
    ramp: ['#23222f', '#393746', '#555261', '#787379', '#9b948f', '#bdb3a6', '#dad0be', '#f1e9d8'],
    piles: [['#202637', '#343d50', '#4f5b6c', '#728086', '#979f9a', '#bab9a9', '#d8d3bf', '#efead8'], ['#2c2229', '#47363a', '#67504d', '#8b7163', '#ae937b', '#cdb397', '#e4cfb2', '#f5e8d0']],
  },
  // red sandstone: orange and cream in the sun, going to wine and violet in the shade
  red: {
    ramp: ['#38182f', '#582539', '#7f353d', '#a84c3f', '#cb6b4a', '#e59463', '#f5bd8c', '#fde2bf'],
    piles: [['#351b3c', '#532a4c', '#783e54', '#a05858', '#c37a66', '#dfa07f', '#f1c4a3', '#fce4cb'], ['#3b1c28', '#5e2c2e', '#884132', '#b15c39', '#d47d49', '#eba066', '#f8c892', '#fee7c2']],
  },
  // the cold one: slate blue and lavender under the snow (keep: as blue as it is, a blue dawn would make it glare)
  violet: {
    keep: 0.6,
    ramp: ['#1e1f45', '#313463', '#4b5082', '#6f749f', '#989bb9', '#bfbccd', '#ded9de', '#f5f0ee'],
    piles: [['#241d48', '#3b3067', '#594c88', '#8070a6', '#a697bd', '#c9b9cd', '#e4d7dc', '#f8efec'], ['#1b2946', '#2c4163', '#466082', '#6b869f', '#96a9b6', '#bfc6c8', '#e0dfd8', '#f6f2e8']],
  },
  // mountain stone: slate and umber, blue-violet in the shade, warm where the sun has it
  umber: {
    keep: 0.3,
    ramp: ['#1d1f3b', '#33324e', '#4d465a', '#6d5b5f', '#8f7466', '#ae8b72', '#cba98c', '#e8cfb4'],
    piles: [['#1a2340', '#2b3a57', '#455772', '#627285', '#828d97', '#a3a7a6', '#c6c3b8', '#e6ddcd'], ['#2a1c33', '#48303f', '#69443f', '#8b5945', '#a86f50', '#c18a69', '#d8ab8b', '#eed0b3']],
  },
  // the rock of a wet gorge: violet-grey in the shade, tan and ochre where the sun has it
  gorge: {
    ramp: ['#1f2038', '#36344c', '#554c5d', '#786766', '#9c826f', '#bc9f80', '#d6bd9a', '#efdfc2'],
    piles: [['#212241', '#393957', '#58536c', '#7a7079', '#9b8b84', '#b9a794', '#d3c3ab', '#eee1ca'], ['#251f31', '#41343f', '#64504a', '#8a6c54', '#ad8a62', '#caa878', '#e0c594', '#f4e4bf']],
  },
  // old lava, weathered: a dark blue-grey, brown where the sun has it and red-brown where it has rusted
  lava: {
    keep: 0.15,
    ramp: ['#161928', '#26293a', '#3a3b49', '#524f57', '#716962', '#948574', '#b9a68b', '#dccbaf'],
    piles: [['#151d2b', '#243140', '#374754', '#4f5f69', '#6d7a7e', '#919791', '#b7b5a5', '#dad3c0'], ['#221723', '#39252d', '#543834', '#72503f', '#91694d', '#b08863', '#cbaa83', '#e6cfac']],
  },
  // black lava stone
  basalt: {
    ramp: ['#12141d', '#1e212c', '#2e323d', '#454850', '#62626a', '#858184', '#a9a29f', '#cdc4bb'],
    piles: [['#17131f', '#272030', '#3b3142', '#564955', '#76666d', '#988689', '#b8a7a3', '#d6c7bd'], ['#111a1e', '#1c2a2e', '#2d3d40', '#465557', '#667070', '#8b8f89', '#b0ae9f', '#d3ccb9']],
  },
}
// what lies on them that has no ramp of its own on the map: crusts of lichen, and rust
export const CRUSTS = {
  mint: ['#1b3a44', '#2c5458', '#46726f', '#6b9488', '#94b5a2', '#bad0b8', '#d9e4cb', '#eff3df'],
  ochre: ['#3a2a2a', '#5c4230', '#836034', '#ab823b', '#cba34b', '#e2c069', '#f0d891', '#faecc0'],
  rust: ['#341a26', '#54282b', '#7a3a2c', '#a25330', '#c2703d', '#d99156', '#ebb57d', '#f7d8ad'],
  // iron that the damp has drawn out of a grey stone: between the two
  iron: ['#37222a', '#58352e', '#805033', '#a86d3b', '#c88c4e', '#dfac6d', '#efca95', '#f9e5c2'],
  // moss: a little duller and darker than any grass
  moss: ['#142a26', '#203f30', '#325a38', '#4b773f', '#6b9348', '#90ae57', '#b9c97a', '#dfe5ad'],
  // the dark the water leaves where it runs down a cliff
  streak: ['#15172e', '#23253f', '#353650', '#4c4a5e', '#686069', '#887b78', '#ab9c91', '#cfc0b0'],
  varnish: ['#1f1226', '#341d33', '#4e2b3a', '#6b3d42', '#86524d', '#a26c5e', '#bd8b77', '#d8ae97'],
}
const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)), sr = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - 0.055)
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => lin(v / 255)) }
const hexOf = (c) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, sr(v))) * 255).toString(16).padStart(2, '0')).join('')
// A ramp mixed for midday, in another hour's light: what that light has done to a white or a pale ground (its ramp now over its ramp at noon,
// stop by stop) it does to the stone. keep: how much of the stone's own colour is held against it
export function relight(day, noon, now, keep = 0.15) {
  return day.map((c, i) => {
    const a = rgb(c), n = rgb(noon[i]), h = rgb(now[i]), lit = hexOf(a.map((v, k) => v * Math.min(3, h[k] / Math.max(n[k], 0.004))))
    if (keep <= 0) return lit
    const [L, A, B] = oklab(lit), [, a0, b0] = oklab(c)
    return fromOklab([L, lerp(A, a0, keep), lerp(B, b0, keep)])
  })
}

// ---- the coats ----------------------------------------------------------------------------------------------
// What comes to lie or grow on a rock, each as how much it wants a place (stones.js adds them up; over 0 it is there):
//   up: that it faces up; side: [how much, bearing (degrees)] that it faces that way; low: [how much, up to about how high (m)] near the
//   ground; crease: in the gaps; edge: on worn edges; broad, dab: by a broad noise and a finer one; line: how much of all that it takes; soft:
//   how softly it ends; share: how much a rock's own share of it (0..1) counts
//   row: its ramp; tone: where on it, in the shade; sun: how much the light adds; strong: how well it covers; own: 0 its tone is the stone's
//   own under it (a stain), 1 its own; thick: how much shade its rim throws
//   loose: it only lies there, in a layer of its own that a stroke clears (lying.js), where it is the last of a map's coats: { rim: how far in from where it ends it comes to its full
//     depth (m), deep: that (m), line, soft: how deep it has to be before it covers, and how softly it ends (m), shape: how plainly the light models it, shade: how much it throws }
// (moss keeps to the damp: the tops that hold water, the side away from the sun, the gaps, down by the ground. Lichen is a flat crust on
// dry, bare faces, in patches. Dust and sand lie on what faces up, most on the ledges and in the lee. Snow lies on all that isn't steep)
export const COATS = {
  moss: { up: 0.62, side: [0.26, 270], low: [0.34, 0.3], crease: 0.34, edge: -0.2, broad: 0.7, dab: 0.34, line: 0.74, soft: 0.1, share: 0.9, row: 'moss', tone: 0.3, sun: 0.34, strong: 0.92, own: 1, thick: 0.8 },
  lichen: { up: 0.3, side: [0.12, 90], low: [-0.3, 0.12], crease: -0.4, edge: 0.05, broad: 0.75, dab: 0.6, line: 0.66, soft: 0.05, share: 0.6, row: 'crust', tone: 0.06, sun: 0, strong: 0.6, own: 0, thick: 0 },
  spots: { up: 0.24, side: [0.2, 90], low: [-0.4, 0.12], crease: -0.3, edge: 0.1, broad: -0.7, dab: 0.75, line: 0.74, soft: 0.05, share: 0.6, row: 'crust2', tone: 0.05, sun: 0, strong: 0.62, own: 0, thick: 0 },
  rust: { up: -0.1, side: [0, 0], low: [0.2, 0.5], crease: 0.5, edge: -0.1, broad: 0.8, dab: 0.3, line: 0.5, soft: 0.16, share: 0.5, row: 'crust2', tone: 0, sun: 0, strong: 0.55, own: 0, thick: 0 },
  varnish: { up: -0.5, side: [0, 0], low: [-0.3, 0.4], crease: 0.1, edge: -0.2, broad: 0.9, dab: 0.2, line: 0.42, soft: 0.2, share: 0.5, row: 'crust', tone: -0.03, sun: 0, strong: 0.5, own: 0, thick: 0 },
  dust: { up: 0.85, side: [0.1, 25], low: [0.35, 0.16], crease: 0.5, edge: -0.4, broad: 0.5, dab: 0.16, line: 0.86, soft: 0.13, share: 0.5, row: 'cover', tone: 0.42, sun: 0.4, strong: 0.86, own: 1, thick: 0.25, loose: { rim: 0.26, deep: 0.035, line: 0.012, soft: 0.012, shape: 1.6, shade: 0.35 } },
  snow: { up: 1.1, side: [0.1, 25], low: [0.18, 0.16], crease: 0.25, edge: -0.12, broad: 0.3, dab: 0.1, line: 0.66, soft: 0.045, share: 0.24, row: 'cover', tone: 0.48, sun: 0.39, strong: 1, own: 1, thick: 1, loose: { rim: 0.2, deep: 0.15, line: 0.014, soft: 0.0015, shape: 1.15, shade: 0.8 } },
}
