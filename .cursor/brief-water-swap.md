# Cursor brief — move the water to Everglades, give Normandy its terrain back

**Absorbs `.cursor/brief-stream-rewrite.md`** — do not run that separately. The water
block is being rewritten anyway; writing it for Everglades from the start is no harder
than writing it for Normandy and then moving it. Everything from the rewrite brief
(the delete list, the one-model rebuild, channel-space animation, the foam rules)
still applies and is referenced below rather than repeated.

## Why

Normandy is `water=0`. Everglades is `water=+1` with the blurb *"A river of grass a
hundred miles wide and a foot deep"* — and currently no water at all. The water is on
the wrong plot.

**Normandy** (index 1) → rolling terrain, **no water**.
**Everglades** (index 2) → flat, **broad shallow water**.

## Separate the two gates

`uTerrainAmp > 0` currently gates terrain *and* water together. After the swap those
are different plots, so they need independent gates:

```
uTerrainAmp   Normandy 1.5   Everglades 0.35   others 0
uWaterLevel   Normandy  off  Everglades  on    others off
```

Everything must stay provably inert on the other six plots.

---

## Normandy — terrain only

Keep the rolling swells and the fall. **Delete the channel entirely**: `channelX`,
`channelXDeriv`, `channelDist`, `channelDepth`, `channelDepthMul`, the groove term in
`terrainH`, and `terrainRenderedH`'s water-surface branch. Normandy becomes the plain
terrain spike it was before the stream landed.

## Everglades — flat, and the shape emerges

**Do not author a channel.** The braided look comes from geometry, not a path:

```
terrain     low amplitude (~0.35), irregular medium-wavelength noise — gentle hollows
waterLevel  a constant, set so roughly half to two-thirds of the plot is submerged
depth       max(0.0, uWaterLevel - terrainH(p))
```

Water pools in the hollows and the high spots stay dry. Irregular interconnected
water with grass islands between it — the reference image — falls out of a noise field
and a level. Nothing to author, and it varies naturally across the plot instead of
repeating a channel.

Cap max depth around **0.8** and keep most of it under 0.4. It is a foot deep; the
whole point is that you see the bed nearly everywhere.

The depth-based blade cull already gives you the islands for free — dry high ground
keeps its grass, submerged ground loses it.

## Slower and calmer

This is standing water, not a stream.

- **Ripple speed** down hard — roughly a quarter of the stream's.
- **Ripple amplitude** down too. Still water is closer to a mirror than to chop.
- **No flow direction.** Nothing advects. Drop `flowDir`/`crossDir` and the
  channel-space `along`/`across` frame with them — those existed for a channel and
  Everglades has none. Ripple becomes a slow isotropic wander, and the cursor
  disturbance from `uTrail` becomes the main source of movement.
- **Foam: none.** It had a cause in a stream (riffles). Standing water has none.

## Sky reflections — the part that needs a decision

The reference photo reads as a mirror because **a bright sky sits above dark water**.
It is a contrast effect, not a Fresnel one.

`SUNNY_DAY.sky` is `0x0d1a09` — a very dark green. It is the *clear colour* behind a
frame that grass fills completely, so it was never meant to be a sky. Reflecting it
gives you dark-on-dark, which is exactly why the earlier Fresnel work was numerically
correct and invisible.

So: add a **separate `uWaterSkyColor`**, brighter than the clear colour, reflected only
by water. Games do this routinely — a cubemap sky you never see directly.

**But do not copy the photograph's value.** It is a bright blue image; this game is
dark green, and a bright blue band would break the palette exactly the way the pale
mint sheen did two passes ago. Aim for a desaturated pale green-grey — bright enough
to read as reflection against the dark bed, quiet enough to stay in the family. If
your eye goes to the water before the grass, it is too bright.

With real Schlick (from the rewrite brief) this gives ~2% reflection near and ~43% at
the far edge, so distant water sheets over into sky and near water shows the bed. That
gradient is the effect; it needs no help.

Optional if it wants more life: a very slow low-frequency brightness variation in the
reflected colour, reading as cloud. Keep it subtle and slow.

## Shoreline reflection — the cheap version, which is the right one here

Vegetation reflected at the water's edge is a strong cue and worth having. The
technique is a **planar reflection** — mirror the camera across the water plane and
redraw. **Do not do that.** It takes grass geometry from 730k to 1.46M triangles, and
culling to near-shore blades still pays 185,000 vertex transforms for the ones
discarded.

You do not need it, because at this camera there is nothing in the expensive version
you could see:

| blade height | reflection reaches | px at near edge |
|---|---|---|
| 0.4 | 0.77 wu | 45 |
| 0.8 | 1.55 wu | 89 |
| 1.2 | 2.32 wu | 134 |

A visible band — but a blade is **1.5 px wide**, and the ripple breaks the reflection
further. The honest read is a dark, vertically-streaky band fading out from the bank,
not resolvable blades. That is reproducible directly in the water shader.

**Distance to shore is analytic.** In pooled mode `depth = max(0, uWaterLevel - h)`, so
the distance to where depth crosses zero is approximately `depth / |∇h|` — and you
already compute the terrain gradient for `terrainNormal`:

```glsl
float shoreDist = depth / max(length(gradH), 0.001);
float refl      = exp(-shoreDist / uShoreReflectFalloff);   // ~2 wu falloff
```

Then:

- tint toward a **dark** version of the grass palette (`uShoreReflectColor`) — a
  vegetation reflection is darker than the vegetation, never brighter
- **offset `shoreDist` by `Nwater.xz`** before the falloff, exactly as refraction
  offsets the bed, so the band breaks up with the same ripple and cannot disagree with
  it
- add cheap noise to the falloff distance so the outer edge is **ragged** — real grass
  varies in height, so its reflection does not end on a clean line
- fold it in **before** Fresnel, since this is part of what the surface reflects
- **make it sway.** This is the one thing a real planar pass would give that the band
  otherwise does not: a true reflection moves as the grass bends, and a static smear
  under swaying blades reads as wrong. Modulate the falloff distance by the same
  ambient wind term `grass.vert` already computes, so the band breathes with the grass
  above it. One line, and it closes the only honest gap in the approximation.

Five lines, no geometry, no second pass, no render target.

### Three corrections to the shoreline band as first implemented

**1. It must not ring the island.** A reflection appears *between* the object and the
camera, never behind it — a blade at z=-20 puts its reflection at z=-18.7, on the
camera side. Mask it:

```glsl
// in water, land lies in the direction of +gradH
float facing = dot(normalize(gradH.xz), normalize(cameraPosition.xz - p.xz));
// reflection only where land is AWAY from the camera
float sideMask = smoothstep(0.1, -0.3, facing);
```

**2. The falloff distance is not constant — this was an error in the brief.** It
specified a fixed `uShoreReflectFalloff`, quoting a flat 45-134 px derived from the
camera's *look* pitch of 27.3 degrees. That pitch does not apply to individual ground
points; the elevation angle to a fragment runs from 54 degrees at the near edge to 9
at the far, so reflection reach varies **8x** across the field:

| z | angle | reach / blade height |
|---|---|---|
| -9 | 54.2 deg | 0.72x |
| -40 | 22.2 deg | 2.44x |
| -106 | 9.3 deg | 6.11x |

A constant falloff therefore produces a uniform-width band, which is a large part of
why it reads as a halo. No trig required:

```glsl
float reach = bladeH * length(cameraPosition.xz - p.xz) / (cameraPosition.y - uWaterLevel);
```

**3. A smooth exponential is a halo by definition.** Real reflected grass is a comb of
fingers at varying lengths, because blades vary in height. Modulate `reach` by noise
along the shoreline and use a harder cutoff, so the outer edge is ragged fingers rather
than a gradient. Streaks should run **along the reflection direction** — away from the
shore toward the camera — not vertically in screen space.

### Why not low-res planar over just the edges

Worth recording, because it is the obvious next idea and it fails twice:

- **Reduced resolution removes the payoff.** A blade is 1.50 px at full res, 0.75 at
  half, 0.38 at quarter — sub-pixel. Resolving blades is the *only* advantage a planar
  pass has over the band, so a low-res planar pass converges to the same blurry smear
  at far greater cost. There is no middle setting; resolving blades means full res.
- **Edge-culling saves little here.** A braided field is mostly edge: at water patch
  scales of 10-25 wu, 40-100% of the ground lies within 2.5 wu of a shoreline.

Both would have gone the other way for a single narrow channel — the old Normandy
stream would have culled to ~10% of blades and could have afforded full res on them.
Braided water is what makes it not worth it.

What you give up: individual blade silhouettes, and reflections of anything not at the
water's edge. Neither is visible at 27 degrees through a rippled surface.

## The water palette has no value range — fix this before any more shape work

Measured from the landed values:

| | luminance |
|---|---|
| `uBedColor` (0.12, 0.12, 0.09) | 0.118 |
| `uDeepWaterColor` (0.04, 0.18, 0.22) | 0.153 |
| `uShoreReflectColor` (0.10, 0.18, 0.07) | **0.155** |

Three problems, in order of severity.

**1. The shore reflection is invisible by construction.** Its luminance (0.155) matches
the water it sits on (0.153) to within 1%. Mixing toward it shifts hue slightly and
value not at all. No shape or mask work can rescue a tint that has the same brightness
as its background. A reflection of vegetation should be roughly **a third the
luminance** of the surface it appears on.

**2. Depth reads backwards.** `waterCol = mix(bodyWater, bedColour, trans)` with the bed
darker than the water means:

```
shallow  ->  trans ~0.93  ->  0.118   (dark)
deep     ->  trans ~0.57  ->  0.133   (lighter)
```

Shallow water is darker than deep water. In life it is the reverse — shallows are bright
because you are looking at a sunlit bed, depths are dark. This inversion alone flattens
the pool, and it is why no amount of ripple or reflection makes it read.

**`uBedColor` must be substantially LIGHTER than `uDeepWaterColor`.** Lit silt or marl,
warm, around 0.28–0.35 luminance — try `(0.30, 0.28, 0.20)` against a deep water of
roughly `(0.03, 0.09, 0.10)`.

**3. The bed's texture cannot show on a near-black base.** The grain modulation is
±14%; on a luminance of 0.118 that is ±0.017, invisible. On a lit bed at 0.30 the same
±14% is ±0.042 and reads.

Extinction is *not* at fault — at 1.35 over a 0.41-deep pool, 57–93% of the bed
transmits. The bed is being drawn; it is simply black on black.

### Where the image should come from

This is a foot of water at a steep viewing angle, so Fresnel is 2–10% in the near field.
**The bed carries the picture, not the reflection.** Depth is too shallow to produce a
strong tonal range on its own, so the variation has to come from the bed itself: light
marl, darker peat patches, submerged weed, at a scale you can resolve. Give the bed a
real tonal range and the pool gets its depth back.

Sky reflection only becomes significant toward the far edge, where the angle goes
grazing. That is correct and needs no help.

## The water model itself

Unchanged from `brief-stream-rewrite.md` — read it. Summarised:

- one normal, shared by refraction, Fresnel and specular
- Beer–Lambert with a **constant** extinction
- real Schlick, no clamp, no `distReflect`, no `shoreF`
- **no suppression factors** — if a term needs multiplying down, the term under it is wrong
- the shore needs no special case: depth → 0 makes water transparent on its own
- no depth-buffer or framebuffer reads; everything closed form

Keep `bedShade`, the pebble and grain noise, and the blade cull.

## Verification

1. **Normandy has no water anywhere** and keeps its rolling terrain.
2. **Everglades reads as broad shallow water with grass islands**, not a channel.
3. **The bed is visible through most of the water** — it is a foot deep.
4. **Nothing flows.** No directional drift at all; movement comes from slow ripple and
   the cursor.
5. **Distant water reflects sky, near water shows the bed.**
6. **Your eye lands on the grass first.** If the water dominates, `uWaterSkyColor` is
   too bright.
7. The other six plots are untouched — both gates zero.
8. Dawn/Dusk/Night. Lint, build, headless core.

## Report back

- Stills of both plots.
- The `uWaterLevel` and terrain amplitude that gave a good island/water balance.
- The `uWaterSkyColor` you settled on, and whether it fights the palette.
- Line count of the final water block.
