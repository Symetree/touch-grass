> **SUPERSEDED — do not implement this file.**
> Replaced by [`brief-stream-rewrite.md`](brief-stream-rewrite.md). This pass landed,
> but as another layer on an already patch-laden shader; the result needed deleting
> rather than extending. Kept for the reasoning only.

# Cursor brief — stream water: bed, transmission, fine ripple, refraction

**Supersedes `.cursor/brief-stream-tuning.md` and `.cursor/brief-stream-translucency.md`.**
Both were written as separate passes; they interlock and must be done together.
Ignore those two files — everything from them that still applies is restated here.

## Starting point

`scene.js` currently has the **surface pass only** (`brief-stream-surface.md`):

```glsl
float w1 = sin(dot(p, flowDir) * 2.3 - uTime * 1.9);
float w2 = sin(dot(p, flowDir) * 5.1 - uTime * 3.1 + dot(p, crossDir) * 1.7);
vec2  slope = flowDir * (w1 * 0.06 + w2 * 0.03) + crossDir * (w2 * 0.02);
...
col = mix(uDeepWaterColor, col, trans);      // `col` here is the flat ground gradient
```

Two faults, and they have a shared cause — **there is nothing in the water and nothing
under it**:

- the ripple is ~10x too coarse and perfectly regular, so it reads as corrugated satin
- `col` going into the transmission mix is the smooth `uGroundNear → uGroundFar`
  gradient, so extinction fades a flat wash into a flat colour and no translucency is
  visible

## Why this build gets refraction cheaply

Standard stylised water reads the scene depth texture for depth, and **grabs the
framebuffer** to sample what is behind the surface for refraction. You need neither:

| standard | needs | here |
|---|---|---|
| water depth | scene depth texture | `channelDepth(x,z)`, closed form |
| refraction | framebuffer grab + sample | bed colour is a function in this shader |
| flow direction | authored flow map | derivative of `channelX(z)`, analytic |

**No depth-buffer or framebuffer reads anywhere in this task.** If you reach for a
grab pass, something has gone wrong.

---

## Do it in this order — each step needs the one before

### 1. Give the bed detail

The foundation. Nothing downstream is visible without it. Shade the channel bed as its
own material, distinct from bank soil, evaluated only where `channelDepth > 0`:

- **darker and browner** than the bank — silt, not turf
- **procedural variation** at a scale resolvable through water: a few octaves of cheap
  value noise, wavelength ~0.3–1.0 world units
- **darker toward the channel centre**, tracking `channelDepth`

Procedural, not a texture.

### 2. Transmission grading

`col = mix(uDeepWaterColor, col, trans)` stays structurally, but `col` becomes the
**bed colour from step 1**, not the ground gradient.

Tune `uExtinction` so the bed is **clearly readable at the margins and gone in the
middle**. That margin-to-centre gradient is the strongest translucency cue there is —
stronger than refraction.

> This replaces the old tuning brief's "return the base to its previous darkness."
> There is no flat base colour any more. Do not set one.

### 3. Ripple: an order of magnitude finer, and irregular

Two separate faults.

**Scale.** `2.3` and `5.1` give wavelengths of ~2.7 and ~1.2 world units, against
grass 0.4–1.2 tall and blades 0.026 wide — each ripple is ~3x the height of the grass.
The field's identity is high-frequency (185k blades at ~1.5px); the water must live at
a comparable detail scale or it reads as a different material.

```
  k      amplitude    wavelength
  14     0.020        ~0.45 wu
  29     0.012        ~0.22 wu
  61     0.006        ~0.10 wu
```

Total slope ≈0.038 against the current ~0.09. **Less displacement, more detail.**
Fade the top octave with distance or it aliases into crawling shimmer at the far end.

**Regularity.** The chevrons are a beat pattern — two clean sines crossing at an angle
produce a V grid by construction, and no frequency change removes it. Give each octave
a slightly different direction (a few degrees off the flow axis), add a slow domain
warp so the pattern wanders, and vary phase by a cheap positional hash.

Keep the cursor disturbance layered on top of the ambient flow, as now.

### 4. Refraction

Now that `N` is fine-grained, offset the position where the bed is evaluated:

```glsl
vec2 refracted = p + Nwater.xz * depth * uRefractStrength;
vec3 bedColour = bedShade(refracted);     // same function as step 1, offset
```

Scaling by `depth` is what sells it as a volume: margins barely distort, the centre
wobbles most. Use **the same `Nwater`** the specular uses — same surface, so the
wobble and the glints must agree.

### 5. Tighten the specular

`uWaterSpecExponent` to ~250–400, and lower `uWaterSpecStrength`. Small bright points
that catch and vanish, not a satin band.

Step 3 does half of this on its own — a slowly-varying normal gives broad highlights
even under a tight exponent, which is why the current one looks like brushed metal.

The water should be among the **darkest** things in frame with sparse glints on top,
not the brightest. Useful check with no colour picker needed: **if your eye goes to
the stream before the grass, the value is still wrong.**

### 6. Wet margin

The grass/water boundary is a hard cut. `waterMask = smoothstep(0.20, 0.30, depth)`
and the blade cull at `0.25` land on top of each other, so there is no transition.

```glsl
float margin = smoothstep(0.22, 0.0, depth);   // 1 at bank, 0 in channel
```

Darken and slightly saturate the ground just outside the water — wet soil is darker
than dry — extending a little **past** the blade cull, so the read is soil → wet soil
→ water. Keep foam restrained or absent; a Normandy farm ditch is not whitewater, and
white would fight the palette the same way the pale sheen does.

---

## Out of scope

Caustics, planar reflections, SSR, any depth-buffer or framebuffer read, any other
plot. The channel shape, blade cull, flat water surface and deeper groove are all
correct — leave them.

## Verification

1. **The bed is visible at the channel edges and gone in the middle.**
2. **The bed has resolvable detail** — silt and gravel, not a smooth wash.
3. **No repeating unit** in the ripple. No chevrons, bands or grid.
4. **Ripple detail is comparable in scale to the grass**, not 3x its height.
5. **Distortion increases with depth** — barely any at the margin, most at the centre.
6. **Wobble and glints move together** — one normal, or they will disagree.
7. **Your eye lands on the field first.**
8. **No hard line at the bank:** soil → wet soil → water.
9. **No shimmer crawl at the far end** (top octave fading with distance).
10. Dawn/Dusk/Night correct. Other plots unchanged. Lint, build, headless core.

## Report back

- A still, plus the same frame at Dusk.
- Octave set, extinction, refraction strength and specular exponent you settled on.
- Whether the domain warp broke the grid or it needed a positional hash.
- Whether procedural bed noise was enough or it wants a texture.
