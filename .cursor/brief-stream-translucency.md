> **SUPERSEDED — do not implement this file.**
> Merged into [`brief-stream-water.md`](brief-stream-water.md). This pass and the
> other were written separately but interlock: the value tuning here is replaced by
> the bed-and-extinction work there, and refraction needs the retuned normal from
> here. Running either alone wastes a round trip. Kept for the reasoning only.

# Cursor brief — translucency: give the stream a bed to see through to

Follows `.cursor/brief-stream-tuning.md`. Keep everything from the surface and tuning
passes. This adds the missing half: **you cannot currently see into the water.**

## Why your case is cheaper than the standard approach

The usual stylised-water pipeline is: read the scene depth texture for water depth →
Beer–Lambert absorption → **grab the framebuffer and sample it at a normal-offset UV**
for refraction → Fresnel → an authored flow-map texture → foam from shallow depth.

Three of those are texture lookups you do not need:

| standard | needs | here |
|---|---|---|
| water depth | scene depth texture | `channelDepth(x,z)`, closed form |
| refraction | framebuffer grab + sample | bed colour is a **function in this shader** |
| flow direction | authored flow map | derivative of `channelX(z)`, analytic |

Refraction is normally the most expensive part of realistic water because it needs a
copy of what is behind the surface. Yours is shaded on the ground mesh, so "behind
the surface" is a function you can evaluate a second time. **Implement the full stack,
not a reduced one** — you can afford all of it.

---

## 1. Give the bed something to look at — do this first

This is the real cause. The bed is a smooth `uGroundNear` → `uGroundFar` gradient with
no detail. Perfect refraction through clear water onto a flat wash still reads as
paint, because there is nothing in there to see.

Shade the channel bed as its own material, distinct from the bank soil:

- **darker and browner** than the bank — silt, not turf
- **coarse variation** at a scale you can actually resolve through the water: gravel
  and silt patches, a few octaves of cheap value noise, wavelength around 0.3–1.0
  world units
- **darker toward the channel centre**, tracking `channelDepth`, so the deepest line
  reads as the deepest line even before extinction is applied

Keep this cheap — it is procedural, not a texture, and it is only evaluated where
`channelDepth > 0`.

## 2. Depth-graded transmission

You already have Beer–Lambert. It has been invisible because it was fading a flat
gradient into a flat colour. With item 1 in place it starts doing real work:

```glsl
float trans = exp(-depth * uExtinction);
col = mix(uDeepWaterColour, bedColour, trans);
```

Tune `uExtinction` so the bed is **clearly visible at the margins and gone in the
middle**. That gradient from readable to opaque across the channel width is the single
strongest translucency cue — more than refraction is.

## 3. Refraction — free here, so do it properly

Offset the position at which you evaluate the bed, by the surface normal, scaled by
depth:

```glsl
vec2 refracted = p.xz + N.xz * depth * uRefractStrength;
vec3 bedColour = bedShade(refracted);        // the same function, offset
```

Scaling by `depth` matters: shallow edges barely distort, the deep centre wobbles
most. That depth-dependence is what makes it read as a volume rather than a
distorted decal.

Feed it the **same `N`** the specular uses, so the wobble and the glints agree. They
are the same surface.

## 4. A wet margin, to kill the hard edge

The grass/water boundary is currently a hard cut. Standard practice is shoreline foam
from shallow depth; here a **wet margin** suits the palette better than white foam:

```glsl
float margin = smoothstep(0.22, 0.0, depth);   // 1 at the bank, 0 in the channel
```

Use it to darken and slightly saturate the ground just outside the water — wet soil
is darker than dry. A thin brighter line right at the waterline if it needs more
definition, but keep foam restrained; a Normandy farm stream is not whitewater.

Note the blade cull threshold (0.25) currently creates a hard vegetation edge. The wet
margin should extend a little **past** the cull so the transition is soil → wet soil →
water, not grass → water.

---

## Out of scope

- Caustics. They need light through a volume onto a bed and will not pay for
  themselves at this camera distance.
- Planar reflections or SSR. Fresnel against the sky colour is enough.
- Depth-buffer or framebuffer reads of any kind. Everything here is closed form —
  if you find yourself reaching for a grab pass, something has gone wrong.
- Any other plot.

## Verification

1. **You can see the bed at the channel edges** and not in the middle. That gradient
   is the whole point.
2. **The bed has visible detail** — gravel, silt variation — not a smooth wash.
3. **Distortion increases with depth**: barely any at the margin, most in the centre.
4. **The wobble matches the glints** — they are driven by the same normal, so they
   must move together. If they disagree, two different normals are in play.
5. **No hard line at the bank.** Soil → wet soil → water.
6. **Still reads as one material family with the grass** — the tuning brief's test
   still applies: your eye should land on the field first.
7. Dawn, Dusk, Night still correct. Other plots unchanged. Lint, build, headless core.

## Report back

- A still showing the margin-to-centre transmission gradient.
- The extinction and refraction strengths you settled on.
- Whether procedural bed noise was enough, or it wants a texture.
