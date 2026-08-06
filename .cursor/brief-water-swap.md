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
