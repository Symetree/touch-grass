# Cursor brief — a stream on Normandy (spike)

**Depends on `.cursor/brief-normandy-terrain.md`.** Land that first — the stream is
cut into the height field, so without terrain there is no bed for it to run in.

Same scope discipline: Normandy (plot index **1**) only, everything gated on
`uTerrainAmp > 0` so the other seven plots are untouched by construction. This is a
look-see, not a water system.

---

## Correction to an earlier idea: a stream's surface is not level

I previously suggested deriving depth as `waterLevel − terrainHeight` — a global
water level. **That is right for a pond and wrong for a stream.** Standing water is
level; running water follows the land downhill. A constant level over sloping ground
would flood the low end of the plot and leave the high end dry.

So there are two water modes, and this brief is the second:

| mode | depth from | use |
|---|---|---|
| pooled | `max(0, waterLevel − h)` | Everglades, a future lake |
| **channelled** | **the channel's own profile** | **a stream** |

Derive depth from distance to the channel path, not from a global level.

## Terrain needs two additions

Both go in the shared `terrainH` from the terrain spike — still one function, still
mirrored in GLSL and JS, still never pasted three times.

**1. A fall.** Water in a flat channel is a pond. The plot needs an overall tilt:

```glsl
h += -p.y * 0.012;     // p.y is world z; far edge ~1.2 units higher than near
```

Field z runs −106 (far) to −9 (near), so this makes the stream run **toward the
camera**, which reads better than away.

**2. A channel.** Carve a meandering groove:

```glsl
float channelX(float z) { return 8.0 * sin(z * 0.045); }        // gentle S across the plot
float d = abs(p.x - channelX(p.y));                              // distance to the path
h -= 1.2 * exp(-(d*d) / (4.0*4.0));                              // ~4 units wide, 1.2 deep
```

At ~4 world units the stream is roughly 2–4 m of farm ditch — right for bocage, and
about 230 px wide at the near edge, 43 px at the far one.

## The four render pieces

**1. Depth and extinction** — in the ground shader, from the same channel profile:

```glsl
float depth = 0.6 * exp(-(d*d) / (3.4*3.4));      // slightly narrower than the groove
float trans = exp(-depth * 2.2);                   // Beer–Lambert
col = mix(deepWaterColour, col, trans);            // `col` is the ground colour you already compute
```

**2. Fresnel sky reflection.** Your locked camera does the work — near water shows the
bed at ~2% reflectance, far water becomes a sheet of sky at ~43%:

```glsl
vec3  V = normalize(cameraPosition - vWorldPos);
float c = max(dot(V, N), 0.0);
float F = 0.02 + 0.98 * pow(1.0 - c, 5.0);
col = mix(col, skyColour, F * waterMask);
```

Use the weather snapshot's own `sky` value so the reflection tracks day, night and
rain for free.

**3. A waterline on the grass.** In `grass.frag`, darken and desaturate below the
water surface height, with a thin bright line right at it. You already have
`vWorldPos`. One `smoothstep`, and it is the cue that sells standing water more than
the surface itself does.

**4. Cull blades in the channel — do not skip this.** Without it the grass grows
straight through the water and it reads as a wet stripe, not a stream. Same trick
`grass.vert` already uses for clover:

```glsl
effectiveHeightScale *= step(depthAtBlade, 0.25);
```

The clear channel through the sward *is* the stream, visually.

## Ripples — stretch goal, do the above first

`uTrail` is already a cursor-driven decaying field over the ground. Read its `rg` as a
surface slope, perturb `N` before the Fresnel term, and the cursor disturbs the water.

For flow, advect it: sample the previous frame at `vUv − flowDir * uFlowScale * dt`
instead of `vUv`. Ripples then drift downstream. Flow direction is the channel
tangent — analytic, since you know `channelX(z)`.

Do not use `−∇h` for flow here: inside the channel it is correct, but on the banks it
points sideways into the water, and the surface will shear oddly at the edges.

## Explicitly out of scope

- Everglades, or any pooled-water mode.
- Foam, refraction, caustics.
- A general per-plot water map. This is one analytic channel on one plot.
- Grass leaning with the current. Tempting and cheap later; not now.

## Verification

1. **It reads as running water, not a wet stripe.** If it does not, the blade cull in
   point 4 is missing or its threshold is too high.
2. **Near water shows the bed, far water shows sky.** That gradient is the Fresnel
   term working; if the whole stream looks the same, `N` or `V` is wrong.
3. **The channel is continuous** across the plot — no dry gaps where the swells from
   the terrain spike out-rise the groove. If there are, deepen the groove or flatten
   the swells near the path.
4. **Water sits in the channel, not on the bank.** If it creeps uphill, depth is being
   derived from a global level rather than the channel profile.
5. **Cells under the stream still behave.** Cutting and sowing along the bank should
   work exactly as before — the water is shading only, the cell grid is untouched.
6. **The other seven plots are unchanged.**
7. `npm run lint` unchanged. Production build clean. Core imports headless.

## Report back

- A screenshot from the near edge and one looking down the plot.
- Whether the blade cull threshold needed tuning, and what you settled on.
- Whether the terrain swells fought the channel anywhere.
