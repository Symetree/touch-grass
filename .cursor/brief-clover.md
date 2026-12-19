# Cursor brief — give Clover its own form in the build

Touches `proto/src/three/` and `proto/src/three/shaders/`. Reference implementation
is `proto/blade-shapes.html` (`drawTrefoil`, `leafletGeom`, `LEAFLET_NOTCH`).

Clover is currently drawn as the shared grass ribbon with a colour tint — species
index **3**, tinted through `vSpecies`. It is not a grass. It should be a short
petiole carrying three **horizontal** leaflets.

---

## Do NOT port the prototype's projection math

The prototype hand-builds a ground-plane basis from projection derivatives
(`bl.gx` / `bl.gy` / `bl.gz`, and `LEAF_TILT`) because canvas 2D has no camera —
a horizontal leaf had to be sheared onto the ground by hand. **Three.js has a
camera.** Orient the leaflet geometry horizontally in world space and the
perspective, foreshortening and near/far variation are free. Deleting that
machinery is the single largest simplification in this task; do not translate it.

The same applies to per-leaflet colour. The prototype fakes it by feeding each
leaflet's bearing into `bladeLight` — because a 2D canvas has no normals. In the
build each leaflet is real geometry with a real normal, so the existing
`sunDot` term in `grass.frag` produces the variation on its own. Do not add a
per-leaflet tint uniform.

---

## Geometry

A leaflet is the filled **union of two ellipses**, in the leaf's own plane, with
`R` = the leaflet cluster's radius:

```
centres      (±0.150R, 0.480R)
semi-axes    rx 0.300R, ry 0.500R
tilt         ∓0.35 rad          ← the sign matters, see below
leaflets     3, at 0° and ±120°
R            1.00 × plant scale
```

**The tilt sign is load-bearing.** Tilting each ellipse by `-sign × 0.35` splays
the *outer* ends apart, so the notch forms at the **tip** and the inner ends
converge at the petiole. The opposite sign puts the notch at the base — an
upside-down leaf. This was a real bug in the prototype; do not rediscover it.

**Union, not two overlapping shapes.** Where the two ellipses cross *is* the
leaflet's midline. It must fall out of the geometry, not be drawn on.

**There is no outline anywhere on this plant.** No dark edge on the leaflet, none
on the petiole. A real leaflet has no outline, and the earlier version that
stroked one to force the seam to read looked wrong.

Triangulate the trefoil once at load. Prefer baking all three leaflets into a
single geometry over instancing a leaflet three times.

## The midrib

A **pale** line up each leaflet's own axis, from 0.22 to 0.86 of the notch depth.
Notch depth is 0.814R — the crossing point of the two ellipses on the leaflet
axis; solve it rather than hardcoding if the constants above move.

Colour is the palest stop of the species ramp, fine and faint (≈0.45 alpha).
**Do not run all three veins to a single point** — they read as a drawn "Y"
rather than three leaves. Starting each clear of the centre is what fixes it.

## Petiole

Short, tapered, filled, no outline. Bare visible stem should be about **23%** of
plant height. That ratio is not authored directly — it falls out of R against the
petiole length, as `(1 - 0.527R) / (1 + 1.053R)`, because the cluster spans
0.527R below the petiole tip and 1.053R above it. If you change R, that ratio
moves with it.

## Scale

Plant total height **0.31 world units**, against a fescue blade's 0.80. Clover
sits *under* the grass canopy — it does not compete with it. Note that total
height is `petiole × (1 + 1.053R)`, so enlarging the leaves to shorten the stem
also inflates the whole plant; the prototype hit exactly that and had to bring
its height dial down to compensate.

## Growth

Drive off the maturity the vertex shader already samples,
`fieldSample.r * (1.0 - fieldSample.b)`:

```
leaflets    1 while m < 0.52, then 3
leafR       0.46 + 0.54 × smoothstep(0.05, 0.78, m)
vein alpha  ramps on smoothstep(0.22, 0.55, m)
```

Stage labels for reference: cotyledon 0.12, unifoliate 0.34, trifoliate 0.60,
spreading 0.84, mature 1.00. Note the plant is **one** leaflet until 0.52 — it
passes through a unifoliate stage before it is ever a trefoil.

---

## The swap

`grass.vert` already decodes `vSpecies = floor(fieldSample.g * 255.0 + 0.5)`, and
clover is species index **3**.

- In `grass.vert`: scale the blade to zero where `vSpecies == 3`.
- In the clover mesh: scale to zero where it is not 3.

Both read the same `uField`, so sowing, growth and cutting stay in sync for free —
no second source of truth, no CPU-side bookkeeping. An instance at scale zero
costs a vertex transform and nothing else.

## Density — re-derive, do not port

The prototype's `dens: 0.34` is relative to a canvas-only constant (119 blades per
world unit², measured for the 2D patch) and **has been re-tuned five times**, every
time downstream of a leaf-geometry change. It will not transfer. Derive the clover
instance count against the build's own placement, and expect to re-check it if the
leaflet geometry moves.

## Leave alone

The locked palette. Clover keeps its harmonised offset — hue +8, saturation ×0.86,
lift +0.01 against the `SUNNY_DAY` baseline — which collapses into the same
`clamp(c * vec3 + vec3, 0.0, 1.0)` form `wildOlive()` already uses. Do not author a
separate clover palette.

---

## Verification

1. **Leaves lie flat.** They foreshorten with depth, and a near plant's leaf is a
   visibly different shape from a far one's. If every clover looks identical
   regardless of depth, the geometry is still billboarded.
2. **No outline anywhere**, on leaflet or petiole.
3. **Three distinct leaflets**, notch at the tip, converging at the petiole — not
   one fused disc, and not three shapes floating apart on stubs.
4. **Clover cells show no grass blades**, and grass cells show no clover.
5. **Sow, grow and cut a clover cell** — both meshes follow, including the
   one-leaflet stage below maturity 0.52.
6. Clover reads as shorter than the surrounding grass, not taller.
7. `npm run lint` unchanged. Production build clean. Core still imports headless.

## Report back

- How you handled the grass/clover mutual exclusion, and whether it cost a draw call.
- The clover instance count you settled on and what you derived it from.
- Anything in the prototype you found that only made sense as a 2D workaround —
  there is more of that in this file than the projection basis alone.
