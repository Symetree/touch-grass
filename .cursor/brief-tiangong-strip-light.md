# Cursor brief — make the Tiangong light strips actually light

> **Landed (follow-ups):** Grass gets Kajiya-Kay strip spill (`STRIP_LIGHT_GLSL`). Deck strip
> core/glow is continuous (no on-core intensity dip). Day breathe only — no blink on length
> extend. **14** vertical ribs (`pitchX = 2πR/14`); every rib lit (unlit skip-ribs removed).
> Glass porthole reflects strips via ray ∩ cylinder (`syncGlassStrips`). See `.cursor/context.md`
> Tiangong section.

View 7. The strips currently look like a painted bright line with a decal halo, because
that is exactly what they are. Five findings, then the fix.

## Findings

### 1. The strips contribute nothing to the grass. At all.

`shaders/grass.frag.js` has no strip term — grepped. Grass on Tiangong is lit by
`uLightMin + (1-uLightMin)*sunDot` and the `uEarthDayFacing` Earthshine tint, and nothing
else. **The blades beside a light strip are lit identically to blades on the far wall.**
That is the whole of the "it does not light the grass patches" complaint.

### 2. The halo dies before it reaches the first blade

The additive pass falls off as `exp(-dist / 0.28)` with `dist` in **world units**:

    rib width          1.14 wu = 16.8 cm
    strip -> bed edge  0.57 wu =  8.4 cm      halo already down to 13%
    discard threshold  0.80 wu = 11.8 cm
    grass bed width    2.36 wu = 34.7 cm

So the halo **reaches 10% of the way across a bed and then hits the discard threshold.**
It never meaningfully touches grass.

### 3. The falloff constant is off by ~6.8×

The comment reads *"very tight faint capsule bloom (~0.28 m)"*, but `0.28` is in world
units, and this project runs **1 wu ≈ 0.147 m** (`lot.js`: `mowHeight 0.34 wu = ~5 cm`;
independently, cylinder R 15 → a 4.4 m module, which is correct for Tiangong).

`0.28 wu = 4.1 cm`. To mean 0.28 m the constant would need to be **1.9**. Whatever the
final number, **state the unit in the comment** — this is the second time a Tiangong
constant has been authored as if 1 wu = 1 m.

### 4. The halo is a 2D decal, not a light

`glowFrag` measures `dLat` / `dZ` in the **cylinder shell's own surface parameterisation**
and paints the result on a shell at `cylR * 0.986`. Consequences:

- no dependence on the surface normal — a blade facing the strip and one facing away get
  identical treatment
- no true 3D distance — a blade tip 0.2 m off the wall is treated as though it were on it
- `depthTest: false`, so the halo composites **over** blades that are in front of it

That last one is why it reads as fog rather than illumination. Light does not draw on top
of the things between you and it.

### 5. There is no bloom, and a stale comment claims otherwise

No `EffectComposer` / `UnrealBloomPass` anywhere in the project — the "bloom" is entirely
the additive shell. Separately, `glowMat` carries `toneMapped: false` with a comment about
ACES crushing the spill, but **`renderer.toneMapping` is never set**, so the renderer is
`NoToneMapping` and that flag does nothing. Delete the comment or the flag; it is
misleading either way.

---

## The fix: analytic line lights, driven off the periodic grid

A strip is a **line light**, not a point and not a decal. Use the *representative point*
approximation (the standard UE4-style tube-light trick):

1. find the closest point on the nearest strip segment to the shaded point
2. treat that as a point light — `L = normalize(Pstrip - P)`, `d = length(Pstrip - P)`
3. diffuse `max(dot(N, L), 0)` with a wrap term (blades are thin; some wrap is correct)
4. falloff `1.0 / (1.0 + (d / uStripReach)^2)`
5. multiply by strip colour and intensity

**This is affordable because the strips are periodic.** They sit on the tray grid, so
"nearest strip segment" is a modulo, not a light loop — no arrays, no iteration. The deck
fragment shader already derives exactly this (`fract()` → `dLat` / `dZ`); grass needs the
same derivation from world position.

### Apply to all three surfaces

    grass      per-VERTEX (grass.vert -> varying)
    tray soil  ground fragment
    deck       deck fragment

Per-vertex is right for grass: each blade is one instance, so it becomes one light sample
per blade, and the 8 verts up a near blade give the vertical gradient for free. Blade
density is far finer than the falloff, so nothing is lost.

**Do not light only some of them.** Grass lit and deck unlit reproduces exactly the
failure diagnosed in `brief-paving-realism.md` — surfaces side by side answering to
different lighting models, which is what made the Backyard paving read as pasted on.

There is prior art for the injection pattern in the deleted `game/growLights.js` (shared
GLSL string injected into grass / clover / ground). **Reuse the plumbing shape, not the
content** — that was fixture spotlights, this is a periodic line light.

### The additive shell

Once the light term exists, the shell is doing the wrong job. Either delete it, or cut it
back to a **tight over-bright core only** and turn `depthTest` back **on** so blades in
front of a strip occlude it. Keep `depthWrite: false`.

### Suggested starting values

    uStripReach     ~2.0 wu (≈30 cm)   crosses most of a 2.36 wu bed
    wrap            0.15-0.25 floor    thin blades catch light from behind
    specular        narrow, along the blade — a strip highlight is elongated
                    and is a strong cue; grass.frag already has a specular term

All on the Lab dev panel beside the cylinder controls.

## Optional phase 2 — real bloom

A genuine emissive strip sells itself partly through bloom, but that needs an HDR target,
a threshold/blur chain and an `EffectComposer`, and it has to coexist with the planar
reflection pass in `waterMirror.js`. **Do not start here.** Get the environmental
lighting right first — most of what reads as "bloom" on a real strip is actually the
falloff gradient on nearby surfaces, which item 1 above is currently missing entirely.

## Verification

1. Blades beside a rib are visibly brighter than blades mid-bed, with a smooth gradient.
2. A blade's lit side faces the strip; the opposite side stays dark. Rotate the tube spin
   and confirm the lighting tracks, rather than the pattern sliding over the blades.
3. Grass in front of a strip **occludes** it — no halo painted over foreground blades.
4. Deck, tray soil and grass agree in brightness where they meet at a rib edge.
5. Segment gaps throw distinct pools; the spill is not continuous down the rib.
6. Views 1–6 untouched.
7. Frame time — per-vertex on 185k blades plus a modulo should be small; measure.
8. Lint, build, headless core.

## Report back

- Screenshot before/after at the same framing, plus one close on a single rib.
- Final `uStripReach` **in world units**, with the metres conversion in the comment.
- Whether the additive shell was deleted or kept as a core.
- Whether specular along the blade was needed, or diffuse alone carried it.

---

# Implementation notes

Written after a full working implementation (built clean, lint clean, then reverted so
Cursor can land it properly). Everything below is de-risked — the traps are real ones
that were hit, not anticipated ones.

## The trap that would have made this look broken

**Lambert is the wrong model for the grass and would silently return ~zero.**

Blades and strips both sit ON the cylinder wall, so light from a strip travels
*tangentially*. A blade ribbon spans (tangent × inward), which puts its face normal along
the tube **axis**. So a strip beside a blade hits it edge-on: `dot(N, L) ≈ 0`, and the
effect vanishes exactly where it should be strongest. It would look like the feature
failed rather than like it was mis-tuned.

Grass blades are fibres, so use the **Kajiya-Kay diffuse** term — `sin` of the angle
between the light and the blade axis:

```glsl
float lt = dot(normalize(T), D / d);          // T = blade axis
float sinTL = sqrt(max(0.0, 1.0 - lt * lt));
float shaped = mix(uStripWrap, 1.0, sinTL);   // floor so head-on isn't black
```

A vertical blade lit from the side returns ~1, which is both physically right and the
read we want. **Ship two functions:** `stripLight(P, N)` (Lambert — deck liner and tube
bed, which are real surfaces) and `stripLightHair(P, T)` (fibre — grass).

The blade axis must be rebuilt, not read from a varying: `vWorldNormal` in `grass.vert`
is a **vec2 bearing** (`vec2(cos(aLean), sin(aLean))`), not a 3D normal. Use
`vec3(-sin(th), abs(cos(th)), 0)` with `th = aCylTheta + uCylSpin` when
`uAlignToTerrain > 0.5`, world-up otherwise — matching how the blade was actually built.

## Finding the nearest strip

**Resolve nearest-rib in `fx` space, not unwrapped arc length.** `TAU * R = 94.25` is not
a whole multiple of `pitchX = 3.5` (26.93 periods), so the rib pattern has a seam. Working
in `fx` makes the light land on the strip that is actually drawn, seam and all:

```glsl
float alongArc = R * restTh;
float dfx = fract(alongArc / px) - gapN * 0.5;   // rib centre is at fx = gapN/2
dfx -= floor(dfx + 0.5);
float centreArc = alongArc - dfx * px;
```

The `gapN / 2` centre is not arbitrary — it falls out of the `acrossA` derivation in
`tiangongDeck.js`, where the rib spans `[1-padN, 1) ∪ [0, gx)`.

**Z segments need three candidates**, not one. A point sitting inside a Z gap must be able
to find the segment on the far side of it, so test the current period clamped to
`[zLo, zHi]` plus the previous period's `zHi` and the next period's `zLo`, and take the
nearest. Use `inset = 0.08` to match the opaque strip's own inset.

`restTh` must be derived identically to the deck:
`fract((worldTh - uCylSpin) / TAU + 1.0) * TAU`, with
`worldTh = atan(P.x - centreX, -(P.y - uCylAxisY))`.

## Wiring

Put the shared GLSL in `src/game/tiangong.js` beside `TRAY_GLSL`, declaring **only** the
strip uniforms and leaning on the host shader for `uCylRadius` / `uCylAxisY` / `uCylSpin` /
`uFieldMinX` / `uFieldInvW` / the tray block — the same way `TRAY_GLSL` already leans on
`uCylRadius`. Export `stripLightUniforms()` / `syncStripLightUniforms()` mirroring the
tray helpers.

| File | Change |
|---|---|
| `game/tiangong.js` | `STRIP_LIGHT_GLSL`, `stripState`, uniform helpers |
| `shaders/grass.vert.js` | inject GLSL; `varying vec3 vStripLight`; compute after all wind/lay/tremor displacement, using final `worldPos3` |
| `shaders/grass.frag.js` | declare varying; `col += vStripLight` |
| `three/grass.js` | `...stripLightUniforms(false)` into the material |
| `three/tiangongDeck.js` | inject into the **opaque** `deckFrag` only; `col += stripLight(vWorldPos, N)` before the core mix |
| `three/scene.js` | ground frag needs **`TRAY_GLSL` too** — it does not currently carry the tray uniforms |
| `three/index.js` | sync for grass and ground; deck syncs in its own `sync()` |
| `SceneDevPanel.jsx` | Strip lit / reach / wrap in *Lab · cylinder* |

**In `grass.frag`, add the term AFTER the Earthshine dim block.** Strips are artificial and
stay lit when the porthole faces night, so on the dark half of the orbit they become the
dominant light on the beds — which is what a lab should do. Adding before would let the
Earthshine multiplier crush them.

## Fix the additive shell in the same pass

Set `depthTest: true` (keep `depthWrite: false`). With it off the shell composites over
any blade standing in front of a strip, which is the "reads as fog" half of the complaint.
Once the real light exists the shell only needs to be a tight core bleed.

Also: the comment claiming ACES was crushing the spill is wrong — `renderer.toneMapping`
is **never set anywhere in this project**, so it is `NoToneMapping` and `toneMapped: false`
does nothing. Correct or delete it.

## Starting values

    reach      2.0 wu (≈29 cm)   crosses most of a 2.36 wu bed
    intensity  0.55
    wrap       0.35              doubles as the Kajiya-Kay floor
    colour     0.78 / 0.90 / 1.05  cool lab white, matching the strip core

## Status

Compiled and linted clean with no warnings in any touched file. **Never visually
verified** — it was reverted before it could be looked at. Treat the numbers above as
starting points, not as tuned values.
