# Cursor brief — per-species look, with Ryegrass as its first user

Touches `proto/src/three/shaders/grass.vert.js`, `grass.frag.js`, `grass.js`, and a
new `proto/src/three/speciesLook.js`. Reference values are in
`proto/blade-shapes.html` (the `S` table).

The ask is "change how Ryegrass looks." Ryegrass is species index **2**. But the
build has **no per-species look system** — there are exactly two hardcoded
branches:

```glsl
grass.frag:  if (vSpecies < 0.5) { ... wildOlive(...) ... }        // Wild's tint
grass.vert:  float notClover = step(0.5, abs(vSpecies - 3.0));     // Clover collapse
```

Adding Ryegrass as a third hardcode is the wrong move. **Build the channel, land
Ryegrass on it, and migrate those two into it.** After this, the remaining fifteen
species are data, not code.

---

## What Ryegrass should become

Fescue is the locked baseline and does not move (§16.2 — *Fescue IS the locked
palette*), so all separation comes from Ryegrass. Express everything as a **ratio
to Fescue**, because that is what the shader can apply on top of the baseline:

| channel | Fescue | Ryegrass | factor |
|---|---|---|---|
| height | .48 | .72 | **× 1.50** |
| lean (posture) | .55 | .22 | **× 0.40** |
| gloss (specular) | 1.0 | 1.6 | **× 1.60** |
| tint | baseline | — | `× vec3(1.10, 0.93, 1.13) + vec3(0.08, 0.10, -0.02)` |

The tint is a least-squares fit onto the same `clamp(c * vec3 + vec3, 0.0, 1.0)`
form `wildOlive()` already uses, so it drops straight into the existing slot.

**Ryegrass stands upright and combed; Fescue flops into a swirl.** That posture
difference is the primary signal — it is silhouette, so haze cannot touch it, and
it still reads at the far edge where a blade is a quarter-pixel wide.

---

## Do NOT wire up width

The prototype has Ryegrass at `w .040` against Fescue's `.019`, and it is the
primary *botanical* difference between these two. Measured through this camera it
is a **non-channel**:

```
z = -9  (nearest row)   blade width 1.50 px
z = -106 (far edge)     blade width 0.28 px
```

Doubling it buys almost nothing on screen. It reads in the prototype tiles only
because those zoom to a 3.4-unit strip the real camera never shows. Leave `aWidth`
alone; spend the difference on posture, height and tint, which survive.

## The lean / lighting gotcha

`aLean` currently does two jobs:

```glsl
pos.x += sin(aLean * uv.y * 0.4) * aHeight * 0.25;      // posture
pos.x += sin(aLean * pow(uv.y, 0.7)) * aHeight * 0.65;  // posture
vWorldNormal = vec2(cos(aLean), sin(aLean));            // LIGHTING
```

Apply the species lean factor to the **two sine terms only**. Leave
`vWorldNormal` on the raw `aLean`.

Scaling Ryegrass's lean to 0.40× narrows its range from roughly `[-0.25, 0.45]`
to `[-0.10, 0.18]`. Feeding that into the normal would flatten its per-blade sun
variation — and that variation is the entire reason one locked palette can carry
185,000 blades without reading as flat paint. Posture should change; the shimmer
should not.

If you disagree after seeing it, say so with a screenshot rather than changing it
silently.

## Height interacts with maturity — that is accepted

`worldH` already multiplies by maturity, so height carries ripeness. Scaling it
per species is **deliberate and approved**: within a plot every blade shares the
species factor, so it is a constant offset there and ripeness still reads
normally. It is only ambiguous on a mixed-species plot, which is not the common
case. Do not add a compensation for this.

---

## Mechanism

Put the look data in a new **`proto/src/three/speciesLook.js`**, keyed by species
key, not in `proto/src/game/species.js` — `core.js` must stay headless and this is
render data. Import `SPECIES` only to fix the ordering so indices line up with the
`vSpecies` the shader already decodes.

Feed it to the shaders as a small lookup rather than a branch per species. Either
is acceptable:

- a `THREE.DataTexture` of N×1 (or N×2 for mul and add), sampled by `vSpecies` —
  matches how `uField` already works, and no uniform-array indexing concerns;
- or uniform arrays indexed by `int(vSpecies)`. This is WebGL2 (confirmed:
  `ANGLE Metal Renderer`), so dynamic indexing is legal.

Whichever you pick, **one source of truth**. A species' numbers should appear once.

### Migrate the two existing special-cases

- **Wild** (index 0): `wildOlive()` becomes a tint row like any other. Its current
  values are `c * vec3(1.14, 0.88, 0.55) + vec3(0.028, 0.012, -0.01)`, which is
  already the right shape — it just moves into the table.
- **Clover** (index 3): the `notClover` collapse becomes a per-species height
  factor of **0**, so the blade ribbon vanishes on clover cells exactly as it does
  now, without a bespoke line.

Both should come out of the shader as branches and go in as data. Verify Wild and
Clover look **identical** before and after — this is a refactor for them, not a
change.

---

## Verification

1. **Ryegrass and Fescue read as different grasses at a glance**, from the far
   edge of the field as well as the near — upright and combed against flopping
   and swirled.
2. **They still read as the same field.** If Ryegrass looks like a different
   biome, the tint has gone too far; it should be one green family.
3. **Wild is pixel-identical to before.** Its tint moved from a branch to a table
   and nothing else.
4. **Clover is unchanged** — no grass ribbons on clover cells, trefoils only.
5. **Per-blade shimmer is intact on Ryegrass.** Blades should still vary in
   brightness with their own lean. If the field went flat, `vWorldNormal` picked
   up the lean factor and should not have.
6. The other fifteen species are visually unchanged (identity factors).
7. `npm run lint` unchanged. Production build clean. Core still imports headless
   under plain Node.

## Report back

- Which lookup mechanism you chose and why.
- Confirmation that Wild and Clover are unchanged, not just "look fine."
- A before/after of Ryegrass beside Fescue, ideally at both near and far depth.
- Anything else in the shaders that is a per-species special case I have not
  listed — I found two, there may be more.
