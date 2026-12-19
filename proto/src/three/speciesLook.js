import { SPECIES } from '../game/species.js'

// Per-species look — render data only, keyed by species `key` so it stays
// decoupled from `game/species.js` (core.js must stay headless). Indices
// line up with `vSpecies` in the shaders because that's decoded from the
// field texture's G channel, which is filled from this same SPECIES array's
// order (see field.js).
//
// Height is a lo/hi remap of the shared aHeight draw (0.4..1.2 identity =
// Fescue). Clump is a spatial height modulator — nonzero only for Wild,
// because tufts need neighbouring blades to agree (per-blade random = fuzz).
// Lean is posture only (never vWorldNormal). Gloss/tint are frag shading.
// Head is 0 (plain ribbon) or 1 (gold the ribbon by vEar; ear mesh is
// wheat.js — a grass tip cannot carry a readable head).
const LOOK_BY_KEY = {
  // brief-wild-look.md — colour left exactly as the old wildOlive() branch;
  // silhouette is what was missing. Wider height range + spatial clump =
  // tufts; limp lean = lies over where Fescue swirls.
  wild: {
    heightLo: 0.10, heightHi: 1.15, lean: 1.64, clump: 0.35,
    tintMul: [1.14, 0.88, 0.55], tintAdd: [0.028, 0.012, -0.01],
  },
  // brief-species-look.md — ×1.50 height becomes lo/hi 0.60..1.80
  // (same mean scale, now expressed as a range so Wild's remap fits).
  rye: {
    heightLo: 0.60, heightHi: 1.80, lean: 0.40, gloss: 1.60,
    tintMul: [1.10, 0.93, 1.13], tintAdd: [0.08, 0.10, -0.02],
  },
  // Height lo=hi=0 collapses the shared ribbon on clover cells; clover.js
  // draws the trefoil instead.
  clover: { heightLo: 0, heightHi: 0 },
  // blade-shapes.html — Triticum. Lean matches Rye; gold tint on the
  // ribbon, ear mesh in wheat.js (a grass tip cannot carry a head).
  sunwheat: {
    heightLo: 0.58, heightHi: 1.72, lean: 0.40, gloss: 1.35, head: 1,
    tintMul: [1.48, 0.68, 0.16], tintAdd: [0.22, 0.06, -0.06],
  },
}

// Fescue baseline is identity by construction: lo 0.40 / hi 1.20 recovers
// aHeight unchanged, lean/gloss/tint/clump are no-ops.
const DEFAULT_LOOK = {
  heightLo: 0.40, heightHi: 1.20, lean: 1, gloss: 1, clump: 0, head: 0,
  tintMul: [1, 1, 1], tintAdd: [0, 0, 0],
}

export const SPECIES_LOOK = SPECIES.map((s) => ({ ...DEFAULT_LOOK, ...LOOK_BY_KEY[s.key] }))
export const SPECIES_LOOK_COUNT = SPECIES_LOOK.length

// Backyard mown lawn (§60). A groundskeeping treatment, not a species, so it
// sits beside the table rather than in it: on plot 0 it replaces whatever tint
// the cell's species carries. Cooler and greener than Wild's olive — the same
// TOD-lerped palette underneath, only kept rather than gone over.
export const LAWN_MOW_TINT = Object.freeze({
  tintMul: [0.90, 1.07, 0.82],
  tintAdd: [0.0, 0.018, 0.0],
})

// Svalbard only — plot uniform replaces Wild's default olive tint on view 4.
// Dark olive-brown base, muted straw tips; must not live in LOOK_BY_KEY or
// Nullarbor/Sinai scrub would inherit it.
export const SVALBARD_WILD_TINT = Object.freeze({
  tintMul: [0.82, 0.90, 0.58],
  tintAdd: [-0.02, 0.004, -0.028],
})

// Nullarbor only — dusty sage / silvery bluebush on view 3 (refs).
// Keep RGB mul close so terracotta soil doesn't vibrate against lime.
export const NULLARBOR_WILD_TINT = Object.freeze({
  tintMul: [0.88, 0.90, 0.82],
  tintAdd: [-0.008, 0.006, 0.004],
})

// Chernobyl only — rust-red overgrown wild on view 6.
export const CHERNOBYL_WILD_TINT = Object.freeze({
  tintMul: [1.06, 0.74, 0.54],
  tintAdd: [0.008, -0.014, -0.032],
})

// Chernobyl patch variants — spatial brown / dark-green clumps on view 6.
export const CHERNOBYL_PATCH_BROWN = Object.freeze({
  tintMul: [0.78, 0.74, 0.58],
  tintAdd: [0.018, -0.022, -0.048],
})
export const CHERNOBYL_PATCH_GREEN = Object.freeze({
  tintMul: [0.58, 0.96, 0.50],
  tintAdd: [-0.038, 0.022, -0.042],
})
