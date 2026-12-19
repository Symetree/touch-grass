# Cursor brief — real planar reflection on the Everglades water

Replaces the procedural shoreline band in `brief-water-swap.md` (the "Shoreline
reflection" section and its three corrections). Everything else in that brief still
stands — in particular **the water palette section, which must be done first.**

---

## Do the palette first, or this will be invisible too

The procedural band failed because its luminance matched the water it sat on. A real
mirror lands on the same rock if the water underneath has no value range. Fix
`uBedColor` / `uDeepWaterColor` / the shallow-darker-than-deep inversion **before**
building this, or you will pay for a mirror and see nothing.

## Set expectations: the near field stays subtle, and that is correct

Physically correct Fresnel against reflected grass at luminance ~0.35, over water at
~0.13:

| z | angle | Fresnel | adds | vs water | |
|---|---|---|---|---|---|
| −9 | 54° | 0.020 | 0.007 | 5% | marginal |
| −20 | 37° | 0.030 | 0.011 | 8% | marginal |
| −40 | 22° | 0.111 | 0.039 | 30% | visible |
| −70 | 14° | 0.275 | 0.096 | 74% | dominant |
| −106 | 9° | 0.426 | 0.149 | 115% | dominant |

**Do not expect a near-field mirror.** Near water shows its bed; distance is where the
reflection takes over. That is exactly the reference photograph — the far water is the
mirror, the near water is brown and transparent. If you find yourself boosting the
near field to match the photo, you are fighting the geometry.

If you do boost above Schlick, make it an explicit named `uReflectBoost` so the cheat
is visible in the code rather than buried in the Fresnel expression.

---

## Planar gives you "camera-facing only" for free

**Do not port `sideMask`, `shoreDist`, `uShoreReflectColor`, `uShoreBladeH`, the
view-dependent reach or the ragged fingers. Delete all of it.**

Those existed to fake *where* a reflection appears. A mirrored render sampled in screen
space puts it exactly where the physics puts it, with no mask: grass behind an island
reflects to a point the island itself occludes, so it never shows. The requirement you
were hand-coding disappears.

## Implementation

**Reference `three/examples/jsm/objects/Reflector.js`** (present in three 0.169.0) for
the matrix work — it handles the mirrored camera, the handedness flip and the oblique
near-plane clip correctly. **Do not use it directly**: it renders the whole scene and
creates its own mirror mesh, and you need the result composited into the existing
ground shader. Take its reflection-camera and `textureMatrix` construction, not the
object.

**Pipeline**, once per frame, before the main render:

1. mirror the camera across `y = uWaterLevel`
2. render **grass only** into an RT at full resolution
3. main render; the ground shader samples that RT

**Use layers to isolate the grass.** Put `grassNear` / `grassFar` / `grassVeryFar` on
a dedicated layer and set the reflection camera to that layer alone. The ground must
not appear in its own reflection.

**Cull to near-shore blades with a uniform, not a second mesh.** Add `uReflectionPass`
to the grass material; set it before the reflection render and clear it after (the
passes are sequential, so one shared material is fine). When set, cull blades whose
distance from water exceeds the reflection reach.

Put that test **first in the vertex shader**, before the wind, trail and gust work, and
branch around all of it for culled blades. You still pay 185,000 vertex invocations,
but only ~33% do real work. A second InstancedMesh would avoid the invocations at the
cost of duplicate instance buffers and a load-time pass — not worth it unless profiling
says otherwise.

**Sampling**, in the ground shader:

```glsl
vec2 reflUV = (uReflTextureMatrix * vec4(vWorldPos, 1.0)).xy / w;   // from Reflector
reflUV += N.xz * uReflDistort * depth;      // SAME N as refraction and specular
vec3 refl = texture2D(uReflectionMap, reflUV).rgb;
water = mix(water, refl, F);                 // real Schlick, no clamp
```

Distortion scaled by `depth` for the same reason refraction is: shallow edges barely
distort, deeper water wobbles more.

## Cost

~+33–40% grass vertex work (the culled subset), one 1280×720 RT (~2.7 MB), one extra
pass. Fill is low — reflected grass only covers the shoreline bands. Report the
measured frame time before and after; if it is worse than +40%, the cull is not working.

## Verification

1. **No reflection behind islands** — and you wrote no mask to achieve it. If there is
   one, the screen-space sampling is wrong.
2. **Reflections strengthen with distance**, matching the table above. Near water shows
   bed, far water shows grass.
3. **Individual blade streaks are visible** in the mid-to-far field. This is the entire
   reason for doing planar over the procedural band — if you cannot see blades, the RT
   resolution or the cull is wrong.
4. **The reflection sways with the grass**, because it is the actual grass.
5. **Distortion agrees with refraction and specular** — one normal.
6. **The ground does not appear in its own reflection** (layers).
7. Other six plots untouched; the reflection pass must not run when water is off.
8. Dawn/Dusk/Night. Lint, build, headless core.

## Report back

- Frame time before and after, and the blade count surviving the cull.
- A still of the far field where reflection dominates, and one near where it should not.
- Whether you needed `uReflectBoost`, and what value.
