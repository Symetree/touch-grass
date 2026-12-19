# Cursor brief — Tiangong: remove the grow-lights, build the lab crop

Replaces the grow-light approach in `brief-tiangong-fov-lights.md` /
`-2.md` / `-3.md`. **FOV 25 and the black clear colour stay.** Everything else about the
lights comes out.

The plot's identity moves from *lighting* to *how the grass itself grows* — which is the
category this renderer has never failed at, and three of the four changes below are
already written into the design doc as rules with no visual presence.

## 0. Remove the grow-lights

    game/growLights.js              delete
    grass.frag.js / clover.frag.js  the growLightRGB call + GROW_LIGHT_GLSL include
    scene.js ground                 same
    grass.js / index.js             uGrow* uniforms and their per-frame sync
    SceneDevPanel.jsx               the grow-light slider section

Keep `fovForView`, the FOV easing, and the Tiangong clear colour exactly as they are.

---

Do the rest **in this order**. The first three are nearly free and change the feel a lot;
judge the plot after them before building the trays.

## 1. No wind — the plot is airless

`plots.js:273` already carries `airless: true` for Tiangong. Ambient sway is a global
uniform set in `index.js` (~265–272, `uAmbientStrength: 0.18`, `uAmbientDirX: 0.92`).
**Zero it for view 7.**

§55.2 records that the gust state machine is entirely commented out, so ambient sway is
*all* the motion in the scene. Killing it gives total stillness.

**The cursor trail must keep working** — that is mechanical contact, not air. Grass that
never moves on its own but parts under the cursor is the whole effect. Do not gate the
trail.

## 2. No distance haze — airless means no atmospheric perspective

`grass.frag.js` (~164) does

    float hazeMix = clamp(0.55 + depthT * 0.45, 0.0, 1.0);
    col = mix(uHazeColor, col, hazeMix);

Force `hazeMix` to 1.0 on view 7. Vacuum has nothing to scatter through; the far field
should stay as crisp as the near.

Apply it to **clover as well**, and note that the ground shader has no haze at all today
— so on Tiangong specifically, killing the grass haze makes grass and ground *agree*
rather than diverge. That is the opposite of the bug in `brief-paving-realism.md`, and
worth confirming rather than assuming.

## 3. No clover — a sealed laboratory has no volunteers

`index.js` currently reads

    cloverSystem.mesh.visible = view !== 3 && view !== 5

Add view 7.

## 4. Blades that do not know which way is up

§43.2: *"roots lose their sense of down."* §44.2: *"Roots without gravity cannot tell
which way is down."* Both are live economy rules with no visual presence. This is the
same move §53.2 made when it turned `shape` into something you watch happen.

`aLean` is baked per instance at `-0.25 + random * 0.7`, and the vertex shader already
multiplies it by `speciesLean` — so add a **`uLeanScale`** uniform beside it, 1.0
everywhere, ~3.0 on view 7. No repopulation needed.

**Also splay it out of plane.** Real lean is confined to local X because gravity defines
a plane to bend in; without a down reference it should not be. Add a Z component using
`aRandom` as an azimuth, gated so it only engages above `uLeanScale` ~1.2:

    float az = aRandom * 6.2832;
    pos.z += sin(L * pow(uv.y, 0.7)) * h * 0.65 * sin(az);

That is what stops it reading as "windblown" and starts it reading as "no down."

## 5. Trays — grass in beds with gaps

The structural change, last because it is the only one with real cost.

A periodic world-space cull in the grass vertex shader. **This is `mowBand()` from
`lot.js` with a cull instead of a tint** — same function shape, already proven against
this camera.

    if (fract(iz / uTrayPitchZ) lands in the gap) discard
    if (fract(ix / uTrayPitchX) lands in the gap) discard

Starting values, sized against the FOV 25 visible band (z −17.6 to −64.3, 47 deep,
half-width 10.8 near → 27.2 far):

    pitchZ  6.0    gapZ  1.4        ~8 beds across the visible depth
    pitchX  7.0    gapX  1.6        ~3 columns near, ~8 far

**No aliasing risk here.** Measured at 1920×1080: a 6 wu Z pitch is 292px near, 115px
mid, 55px far. Even 2 wu holds 18px at the back. This is a dividend of FOV 25 — at 46 it
would have been marginal.

Note the `lot.js` lesson still applies in principle — *"band width is set from the NEAR
edge, not the field"* — but at FOV 25 the visible half-width only varies 2.5× across the
frame (against 5.8× at FOV 35), so a fixed world pitch converges believably without
special handling.

### Two rules for the gaps

**Visual only. Do not block cells.** All 10,050 stay playable. Blocking them would
re-break §38 the same way the Backyard lot did, and that was just reverted. Yes, this
means the cursor can cut in a gap where nothing is drawn; the gaps are narrow and this is
much the lesser evil.

**Darken the ground on view 7, toward black.** `uGroundNear` is `(0.039, 0.078, 0.024)`.
The gaps are the one place ground is deliberately exposed, and exposed ground is exactly
what sank the Backyard. It must read as *shadow between beds*, not as dirt. If it reads
as a surface, take it further toward black — **do not give it a texture.**

## 6. Optional — engineered cultivar

Blade height is `0.4 + random * 0.8`. A lab cultivar is uniform in a way wild grass never
is; narrowing that spread on view 7 is one more cheap differentiator. Add it behind a dev
slider and judge it last.

---

## Verification

1. Views 1–6 pixel-identical. Wind, haze, clover, lean and trays all gated to view 7.
2. **Playable cell count on Tiangong stays 10,050**; `verify-pinned-grid` passes.
3. Grass is completely still, and still parts under the cursor.
4. Far field is as crisp as the near — no haze gradient.
5. Gaps read as shadow, not as ground. Screenshot the near beds at 1:1.
6. Blades splay in varied directions, not all bending the same way.
7. Lint, build, headless core.

## Report back

- Screenshot after step 3 (stillness + no haze + no clover, before lean and trays) and
  again after step 5. **Which of the two did more** is the useful finding.
- Whether the gaps read as shadow or as dirt.
- Final tray pitch/gap.

*`proto/tiangong-proto.html` is an unrun standalone sandbox with these parameters on
sliders — useful for eyeballing values, but it has never been executed. Verify or delete
it; do not trust it as reference.*
