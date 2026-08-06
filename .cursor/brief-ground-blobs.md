# Cursor brief — lavender blobs on fresh terrain plots

## Diagnosis — this is not a water or terrain bug

On refresh, Everglades (and Normandy) show large pale-lavender blobs that shrink as the
grass grows in. Chain, all verified:

1. **`makeField` seeds `cutAt` with value noise**, scales 0.055 and 0.14 — feature sizes
   of ~18 and ~7 cells, giving roughly 7 large blobs across a 134-cell plot. This is
   deliberate and long-standing: a fresh plot is meant to look patchy, not uniform.
2. Low-maturity cells produce short blades (`pos.y = min(pos.y, bladeHeight *
   growthFraction)`), so **bare ground shows through**.
3. `SUNNY_DAWN.groundFar` is `(0.18, 0.12, 0.22)` linear, which displays as sRGB
   **(0.46, 0.38, 0.51)** — the exact lavender on screen.
4. **Ground lighting lives inside `if (uTerrainAmp > 0.0)`** in `scene.js`, so only
   terrain plots get a lit, structured ground. On the six flat plots the same exposed
   soil is a flat dark wash and nobody notices.
5. As maturity rises the grass covers it, so the blobs shrink.

**Nothing here was introduced by the water or terrain passes.** Three pre-existing
behaviours became visible at once. Do not revert terrain lighting or `makeField`.

## The actual fault

You should never see **brightly lit soil** through a sward. In real grass the gaps
between blades read as shadow, because the surrounding blades occlude them. The ground
shader currently lights bare soil as though it were an open hillside.

## Fix — occlude the ground by the grass standing on it

The ground shader already has `uFieldMinX` / `uFieldInvW` / `uFieldMinZ` / `uFieldInvD`,
so it can compute the same `fieldUV` the grass vertex shader uses. Bind `uField` to it
if it is not already, sample maturity, and darken the ground accordingly:

```glsl
vec2 fieldUV = vec2((p.x - uFieldMinX) * uFieldInvW, (p.y - uFieldMinZ) * uFieldInvD);
vec4 fs      = texture2D(uField, fieldUV);
float grassM = fs.r * (1.0 - fs.b);          // same maturity the blades use
col *= mix(1.0, uGroundCanopyAO, grassM);    // ~0.25 fully grown
```

Two properties worth having:

- It is **self-correcting**. Where grass is tall the ground is dark and mostly hidden
  anyway; where grass is short the ground is exposed but the blobs no longer read as a
  different material, because the value gap has closed.
- It costs one texture sample on one quad.

**Also reduce the ground's lighting contrast.** `uLightMin` is 0.46 at dawn, so lit
ground spans 0.46–1.0, a 2.2x range that is what turns exposed soil into structured
blobs. Under a canopy the ground is close to uniformly shadowed — compress that range
hard for the ground specifically (it does not affect grass, which has its own
`uLightMin` path).

## Check the dawn palette while you are here

`groundFar (0.18, 0.12, 0.22)` is markedly lighter and more purple than the other
snapshots' ground colours (`SUNNY_DAY` is `(0.082, 0.149, 0.055)`). It was authored when
the ground was never visible. It is worth darkening toward the day value's luminance so
that any exposed soil at dawn does not read as a different surface. Do not change the
grass palette — this is the ground only.

## Verification

1. **Refresh on Everglades at Dawn.** No pale blobs. Exposed ground reads as shadow
   between blades, not as lit soil.
2. **Refresh at Day, Dusk and Night** too — dawn is the worst case but not the only one.
3. **The patchiness is still there** in the grass itself. `makeField`'s noise is a
   feature; the fix is that bare ground stops looking like a different material, not
   that fields start uniformly grown.
4. **Normandy shows the same improvement** — it is a terrain plot too.
5. **The six flat plots are unchanged**, since their ground was never lit.
6. Grass lighting untouched. Lint, build, headless core.

## Report back

- Before/after on Everglades at Dawn, immediately after a refresh.
- The canopy-AO value and the ground light range you settled on.
- Whether the dawn `groundFar` needed changing once the AO was in.
