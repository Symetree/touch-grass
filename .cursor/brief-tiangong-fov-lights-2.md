# Cursor brief — Tiangong corrections: FOV 25, and the grow-light cone is 5× too wide

Corrections to `brief-tiangong-fov-lights.md`. The plumbing all landed correctly — per-view
FOV easing, bounds staying on 35, the shared spot term across grass/clover/ground, dev
sliders. Two values are wrong.

---

## 1. FOV goes to 25, not 46

Narrower, not wider. The plot should read as **close and confined** — a grow tray you are
right on top of — rather than a field seen from further back.

    FOV 46   visible ground z −14 .. −200   half-width  18 → 143    (shipped)
    FOV 35   visible ground z −14 .. −101   half-width  14 →  57    (other plots)
    FOV 25   visible ground z −18 ..  −64   half-width  11 →  27    ← target

Three consequences, all fine, but know them going in:

**The void is no longer visible.** At FOV 25 the ground plane covers the entire frame —
the field runs to z −105.9 and you only see to −64.3. **Keep the black clear colour
anyway.** It is correct for the plot, it costs nothing, and it is the right value the
moment anyone touches FOV again. Just do not expect to see it.

**The bare-corner wedge problem disappears.** Verified: at z −17.6 the frame needs half-
width 10.8 and `xHalfAtZ` supplies 16.1; at z −64.3 it needs 27.2 and supplies 42.6.
Fully covered at both ends, so no placement or density work is needed. Good — the FOV 46
finding that the wedges read acceptably is now moot rather than wrong.

**Screen-space blade density drops.** You are magnifying a smaller patch, so the same
blades cover fewer screen pixels each... but there are fewer of them in frame. The near
tier is already near-biased (`zT = 0.28 + pow(rand, 0.22) * 0.72`) and the visible band
at FOV 25 is exactly that near half, so it will probably hold up. **Check it** — if the
sward reads thin or gappy at 25, that is the one thing that would need a blade-count
bump, and it is worth knowing before the lights are tuned on top.

---

## 2. The grow-light cone is calibrated against the field, not the frame

The lights are working. They are not reading as *spotlights* because the cone is enormous:

    fixture (±52, 16, −38)  →  shared aim (0, 0.15, −55)     distance 57.0
    coneOuter 58°           →  pool RADIUS at the bed = 91 wu

**The whole field is 127 wu wide. The visible width at FOV 25 mid-field is 37 wu.** A
91-unit-radius pool over a 37-unit-wide view is uniform coverage — it is a flat additive
lift with no edge anywhere on screen. That is the "not showing".

This codebase has already hit this exact failure and written it down. From `lot.js`, on
the mow cross-hatch:

> *"Band width is set from the NEAR edge, not the field: this camera only sees x ±11 at
> the bottom of the frame against ±63 at the back, so a band sized off the field's 127u
> width gives three alternations up front and a moiré at the horizon."*

Same rule, same reason. **Size the cone from the visible width at the aim depth, never
from the field bounds.**

### There is also a second bug: both fixtures share one aim point

`fixtureDirs()` aims left and right at the same `(aimX, aimY, aimZ)`. The two cones
converge on one spot and overlap almost completely, which flattens them further. Give
each fixture **its own aim**, mirrored in X, so there are two distinct pools.

### Starting values

Visible half-width at FOV 25 is 10.8 near, 19.0 mid, 27.2 far. Aim into the mid band and
make each pool roughly half the visible width so there is lit and unlit ground on screen:

    xOffset      52  →  26        fixture just outside the frame edge at mid depth
    height       16  →  14
    z            −38 →  −40
    aim          per-fixture, mirrored:  (±10, 0, −42)
    coneOuter    58° →  26°
    coneInner    32° →  14°
    intensity    0.38 → ~0.12      see below

**Intensity must come down by about 3×.** `falloff: 0.0008` is quadratic, and moving the
fixtures from distance 57 to ~21 changes the attenuation term from `1/(1+0.0008·3249) =
0.235` to `1/(1+0.0008·454) = 0.734`. That is 3.12× more light arriving for the same
intensity value. Tune by eye from ~0.12, not from 0.38.

Fixtures at height 14 sit above the top of the frame at any distance beyond ~7.6 wu, so
they are never visible. Still **no housings** — light only, per §61.

---

## Verification

1. FOV 25 on view 7; views 1–6 still ease back to 35 and stay pixel-identical.
2. `computeFieldBounds` still reads the constant 35; `verify-pinned-grid` passes.
3. **Two distinct light pools with visible edges**, and unlit ground between or around
   them. If the ground is uniformly brighter with no discernible pool, the cone is still
   too wide.
4. The pools sit inside the visible trapezoid, not off-frame — check at both the near and
   far ends of the visible band.
5. Blades pick up a raking side response, not just the ground.
6. Sun still swings across the 180 s cycle with the lab key steady.
7. **Sward density at FOV 25** — report whether it reads thin.
8. Lint, build, headless core.

## Report back

- Screenshot at FOV 25 with the lights, day and night halves of the cycle.
- The cone and intensity values you actually settled on.
- Whether blade density at 25 needs a count bump — this is the main open question.
