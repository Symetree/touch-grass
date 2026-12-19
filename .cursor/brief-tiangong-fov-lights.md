# Cursor brief — Tiangong: wider FOV, and side grow-lights

View **7 only**. Every other plot must render byte-identically.

Two changes that together give the orbital plot its identity **without a single
man-made surface**. That constraint is the point: §61 records six passes of procedural
concrete and asphalt failing to convince, while per-blade tone on real geometry worked
first time. Light and framing play to what this renderer is good at. Hard surfaces do
not. **Do not model lamp housings, deck plating, module walls or rails.**

---

## Part 1 — Plot-specific FOV

The plot should read as a small grow bed in orbit rather than a field. Widening the FOV
does that, and it earns something free: past FOV 42 the ground plane's far edge comes
inside the frame and there is simply **nothing beyond it**. On Earth plots that would be
a bug. In orbit it is the correct answer, and it needs no assets.

    FOV 35   far edge at ndc ±1.07   field fills the frame (today)
    FOV 42   ±0.88                   void appears at the far corners
    FOV 46   ±0.80, ndc y 0.76       whole far edge in frame, void above it  ← start here
    FOV 50   ±0.72                   more void
    FOV 55   ±0.65                   field reads as an island

### What must not change

**`computeFieldBounds()` reads the constant `CAM_INTRO_END_FOV`, not `camera.fov`.**
Leave that constant at 35. Field bounds, the 134×75 cell grid, trail/mow UV mapping and
the entire economy then stay fixed — only the render camera widens. This is the whole
reason the change is cheap; do not "tidy" it by wiring the constant to the live FOV.

Clips, fireflies and the grass materials copy `camera.projectionMatrix` every frame
(`index.js` ~500–505), so they follow automatically. `waterMirror.js:106` copies
`camera.fov` — Tiangong has no water so the mirror never runs there, but re-verify the
Everglades anyway.

### How

Follow the existing per-view pattern — `terrainAmpForView` / `terrainStyleForView` in
`terrain.js` — with a `fovForView(view)` returning 35 for everything except view 7.
Apply it in the animate loop next to the other per-view syncs.

**Ease it on plot change**, do not snap. `index.js:380` already has a `viewChanged` hook;
a hard FOV pop between plots will read as a glitch. A short ease (~400 ms) is enough.

**The dev panel already has an FOV slider** (`SceneDevPanel`, range 10–90). Tune with it
before committing a number.

### The one real catch — look before fixing it

`xHalfAtZ` places blades in a trapezoid matched to the **FOV 35** frustum. Widen past
that and the frame reaches further sideways than the blades do, leaving bare ground in
the bottom corners:

| FOV | gap at z −14 | z −20 | z −30 | z −50 |
|---|---|---|---|---|
| 42 | 2.4 | 2.7 | 3.1 | 3.9 |
| **46** | **4.2** | **4.8** | **5.9** | **8.0** |
| 50 | 6.0 | 7.0 | 8.7 | 12.1 |

**Screenshot it before doing anything.** `uGroundNear` is `(0.039, 0.078, 0.024)` — very
dark — so those wedges may simply read as the bed's edge in shadow, which is fine and
free. Only if they read as a mistake, fix it with a constant-width `xHalfAtZ` for view 7
plus `repopulateGrassTier`. Be aware that spreads the same 185k blades over ~1.64× the
area, dropping density ~39%, so the blade count has to rise with it. That is a real cost
for a cosmetic gap — hence: look first.

### The void needs to be black

Beyond the field the renderer clear colour shows through, and that comes from
`weather.js` sky entries — `SUNNY_DAY.sky` is `0x0d1a09`, a dark **green**. Revealed as
"space" it will read as a green backdrop, not a void. **Tiangong needs a per-plot clear
colour at or near black.** Without this the FOV change actively looks broken, so treat
it as part of the same step, not a follow-up.

A starfield is optional and probably wants its own pass. Plain black first.

---

## Part 2 — Side grow-lights

The one artificial element that is not a surface. It is also the cheapest way to close
**§46.7 open item 4** — the 90-second thermal cycle currently has no visual presence at
all.

**Design:** the grow-lights are *constant* — a laboratory holds its own light — while the
existing sun term keeps swinging with the plot's 3-minute, 50%-daylight cycle. The
contrast between steady artificial light and a sun that comes and goes **is** the read,
and it makes §46.2's bake/freeze legible without a HUD label.

### Where it plugs in

`grass.frag.js` currently has a two-line lambert:

    float sunDot = dot(normalize(vWorldNormal), uSunDir);
    float light  = uLightMin + (1.0 - uLightMin) * sunDot;

Add two spot terms alongside it. These are custom `ShaderMaterial`s, so Three's light
system is not available — pass position, direction, cone angle, falloff, colour and
intensity as uniforms and evaluate manually.

### Apply it to all three surfaces, or it will look wrong

**This is the important instruction.** The same lambert exists in three places:

    shaders/grass.frag.js    line ~150
    shaders/clover.frag.js   lines 64-65   (identical)
    scene.js  ground         uLightMin at line ~446

Light the grass and not the ground and you reproduce exactly the bug found in
`brief-paving-realism.md` — two surfaces side by side responding to different lighting
models, which reads as composited rather than co-located. That single mismatch was the
dominant cause of the Backyard paving looking fake. Do not repeat it.

### Parameters

Everything on `?dev` sliders — this is a look that wants tuning by eye, the way the water
took four passes:

    position / height       two fixtures, left and right, above the bed
    aim                     raking across the grass, not straight down; a low angle
                            catches blade sides and is most of the effect
    cone angle + falloff    soft edge; a hard circle reads as a decal
    colour                  start cool white key, cooler fill. Horticultural LEDs are
                            magenta in reality, which is recognisable but fights the
                            grass green hard — expose a magenta dial, default it low.
    intensity               relative to uLightMin so the two never double-expose

Gate all of it behind view 7 the way `radiationSign.sync(view)` gates Chernobyl.

**Not in scope:** volumetric beams. They would sell it further and they want their own
pass; get the surface response right first.

---

## Verification

1. **Views 1–6 pixel-identical**, and Everglades water plus planar reflection unaffected.
2. Field bounds, playable cell count and `verify-pinned-grid.mjs` unchanged — the FOV
   must not have leaked into `computeFieldBounds`.
3. Plot switching in and out of Tiangong eases rather than pops.
4. Void beyond the field reads black, not dark green, at every TOD.
5. Grass, clover and ground all respond to the spotlights consistently — sample a
   ground pixel and a blade pixel in the same lit area and confirm they agree.
6. The sun term still swings across Tiangong's 180 s cycle with the lights steady.
7. Lint, build, headless core.

## Report back

- Screenshots at FOV 35 / 42 / 46 / 50 before the lights, so the framing can be judged
  on its own.
- **Whether the bare-corner wedges actually read as a problem** — this decides whether
  per-plot blade placement is needed at all, and it is the main open question here.
- Then screenshots with the lights, at both halves of the cycle.
- Frame time; two extra per-fragment spot terms across 185k blades should be small, but
  measure rather than assume.
