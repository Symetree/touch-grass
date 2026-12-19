# Cursor brief — make the Normandy stream read as water

Follows `.cursor/brief-normandy-stream.md`. The channel shape and the blade cull
are right and should not change. The water **surface** is the problem: it renders
as a uniform dark fill and reads as a hole in the field rather than as water.

**The previous brief mis-ranked this.** It marked ripples a stretch goal. They are
not polish — they are load-bearing, and here is why:

- the surface normal is constant `(0,1,0)` across the whole channel
- so Fresnel varies only with view direction, which changes smoothly and slowly
- and there is no specular term at all, because the brief never asked for one
- therefore every water pixel gets essentially the same colour

A mirror-flat surface reflecting a uniform dark sky **is** a flat colour. That is
not a bug in `N`/`V` — the Fresnel numbers verified as correct. It is that ambient
reflection was doing all the work and it cannot carry this alone, least of all
against a `SUNNY_DAY.sky` of `0x0d1a09`.

Fix in this order. Items 1 and 2 are a pair — neither works without the other.

---

## 1. A specular sun glint

The single largest missing cue. Even very dark water has a bright sun highlight, and
it is the primary signal for "this is a wet surface".

**You cannot reuse `uSunDir` directly.** It is a `vec2` feeding the grass's fake 2D
lighting model (`dot(vec2(cos(aLean), sin(aLean)), uSunDir)`), not a world-space
light. Add a real 3D direction for the water — a new uniform is fine, and since the
camera is locked you can author its azimuth and elevation to put the glint where it
looks best. That is a legitimate art choice, not a hack.

```glsl
vec3  L    = normalize(uSunDir3);
vec3  H    = normalize(L + V);
float spec = pow(max(dot(N, H), 0.0), 140.0);     // tight — water, not plastic
col += uWaterSpecColour * spec * waterMask;
```

Keep the exponent high. A broad lobe reads as wet plastic; a tight one reads as
water.

## 2. Perturb the normal — flow first, cursor second

With a constant `N` the specular above is one smooth blob. Structure in `N` is what
breaks it into the moving glitter that says water.

**A stream is never still**, so the flow texture matters more here than cursor
ripples do. Undisturbed running water still has constant moving surface structure —
that is precisely what separates a stream from a pond, and it is currently absent.

Two scrolling wave sets along the channel tangent (analytic — you already have
`channelX`), plus a cross-stream term so it does not band:

```glsl
vec2  f = flowDir;                       // channel tangent
vec2  q = vec2(-f.y, f.x);               // across the channel
float w1 = sin(dot(p, f) * 2.3 - uTime * 1.9);
float w2 = sin(dot(p, f) * 5.1 - uTime * 3.1 + dot(p, q) * 1.7);
vec2  slope = f * (w1 * 0.06 + w2 * 0.03) + q * (w2 * 0.02);
N = normalize(vec3(slope.x, 1.0, slope.y));
```

Scroll **downstream**, i.e. toward the camera, matching the fall the terrain already
has. Amplitude should stay small — this is a farm stream, not surf.

Then layer the cursor on top: `uTrail`'s `rg` is already a decaying directional field
over the ground. Read it as an additional slope and add it to `N`. That gives you
disturbance where the player touches, over a base that is always alive.

## 3. Render the water SURFACE, not the bed

Structural, and it will look wrong once items 1–2 land even though it is invisible
today.

The ground mesh is displaced by `terrainH`, which now includes the groove — so the
shaded "water" follows the **dished bed**. Real water surfaces are flat across their
width. Once there are highlights, they will curve down into the dish and give it away.

Inside the channel, displace the mesh to the **water surface** rather than the bed:

```
renderedHeight = max(bedHeight, waterSurfaceHeight)
```

where `waterSurfaceHeight` follows the channel's downhill fall but is **flat across
its width**. The bed is then only used to compute `depth` for extinction, which is
what it is for. No new geometry, and the shallows still fade correctly because
extinction handles them.

Keep `terrainH` itself returning the **bed** — grass placement and the cursor
raycast both want the ground, not the water.

## 4. Cut the channel deeper

Currently groove 1.2, water depth 0.6, so the surface sits only 0.6 below the bank —
less than a blade of grass, which is why there is no visible bank at all.

```
groove depth   1.2  ->  2.8
water depth    0.6  ->  1.4
```

That puts the surface 1.4 below the bank top, against grass 0.4–1.2 tall: a bank
taller than the sward, so the stream reads as *cut into* the land.

**The occlusion rule from the terrain brief does not bite here**, and it is worth
knowing why rather than assuming. The channel runs roughly toward the camera, so its
banks face left and right — they are seen edge-on and cannot hide the water. The
meander only deviates about 20° from the view axis at its worst. Verify it anyway at
the meander extremes, where the outer bank turns most toward the camera.

---

## Out of scope

- Foam, caustics, refraction of the bed.
- Any other plot.
- Grass leaning with the current.

## Verification

1. **It reads as water in a still frame**, not a dark band. If it still looks like a
   hole, the specular is missing or its exponent is too low.
2. **The surface is visibly moving when nothing is touching it.** This is the stream
   test — a pond can be still, a stream cannot.
3. **Highlights sit on a flat plane**, not curving down into a dish. If they dish,
   item 3 is not done.
4. **There is a visible bank** where the grass edge drops to the water.
5. **Dragging the cursor across it disturbs the surface**, over the top of the
   ambient flow rather than instead of it.
6. Check it at Dawn, Dusk and Night too — the specular should track the light, and
   this is where a fixed-colour highlight would show up as wrong.
7. Other seven plots unchanged. Lint clean, build clean, core headless.

## Report back

- A still and, if you can, two frames a few hundred ms apart showing the surface has
  moved.
- The specular exponent and sun elevation you settled on.
- Whether the deeper channel occludes anything at the meander extremes.
