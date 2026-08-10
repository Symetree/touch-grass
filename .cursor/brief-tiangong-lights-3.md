# Cursor brief — Tiangong grow-lights: brighter, and six of them

Follows `brief-tiangong-fov-lights-2.md`. FOV 25 and the cone correction landed. Two
things left: the lights are too dim, and two fixtures do not cover the bed.

## The cone is now correct — do not touch it

Measured at the current values (`coneOuter: 20`, distance 18.5): pool radius **6.7 wu**
against a visible width of ~37 wu at mid-field. That is a real pool with real edges. The
last brief's problem is fixed; this one is only about magnitude and count.

## 1. Brightness — the number is simply small

    growSpot = atten × wrap × intensity
             = 0.784 × 0.70 × 0.16   =  0.088       at a pool centre, ground
             = 0.784 × 0.45 × 0.16   =  0.056       on a side-on blade

    RGB added at the centre: (0.069, 0.077, 0.088)

Grass base colour sits around **0.20–0.50**, so that is a 15–25% lift — visible if you
know to look, invisible if you do not. It reads as a slight wash rather than a light.

**Raise `intensity` roughly 3×, to ~0.45**, which puts the centre contribution near 0.25
and gives a 50–100% lift where the pools land. Tune from there by eye.

**Also drop the `wrap` floor.** It is currently

    float wrap = ndotl * 0.75 + 0.25;

so a surface facing directly away still receives 25% of full. That was there to keep
blades and flat ground both responding, but it is actively flattening the contrast
between lit and unlit. Try `ndotl * 0.9 + 0.1` and expose the floor as a dev slider —
the lit/unlit ratio is most of what makes a spot read as a spot.

**Watch for stacking.** Six lights whose pools overlap will add. Keep the pools mostly
distinct (see the layout below) and check the brightest overlap for blowout before
committing an intensity.

## 2. Six fixtures, three per side

The visible band at FOV 25 runs z −17.6 to −64.3 — about 47 wu deep. Two fixtures at a
single z leave most of it dark. Three pairs down the length reads as a fitted-out grow
module, which is the look.

Sized against the visible half-width at each depth:

| pair | z | visible half-width | fixture x | aim x |
|---|---|---|---|---|
| near | −26 | 13.8 | ±18 | ±7 |
| mid | −40 | 18.7 | ±23 | ±9 |
| far | −54 | 23.6 | ±28 | ±12 |

Fixtures sit just outside the frame edge at their own depth, so light rakes in from
off-screen. Height 14 keeps every fixture above the top of frame beyond ~7.6 wu, so they
are never visible — **still no housings**, per §61.

### Structural change

`growLightRGB` currently hardcodes two calls. Convert to uniform arrays with a
compile-time count:

    #define GROW_COUNT 6
    uniform vec3 uGrowPos[GROW_COUNT];
    uniform vec3 uGrowDir[GROW_COUNT];

and loop. Keep `GROW_COUNT` a `#define` so the loop unrolls — a runtime-length loop will
be slower and may not compile on older GLES targets.

`fixtureDirs()` becomes a generator over the three z values, mirroring X, with per-fixture
aims as it already does since the last brief.

## 3. Perf — move the grass evaluation to the vertex shader

You reported **~20 ms/frame (~50 fps)** with two spots. Six triples the per-fragment light
math on 185k blades with heavy overdraw, and there is no headroom at 50 fps.

    grass    per-fragment  ->  PER-VERTEX, pass as a varying
    clover   per-fragment  ->  PER-VERTEX
    ground   per-fragment      keep — one plane, and the pool edges read here

This is a safe approximation. `NEAR_SEGS = 3`, so a near blade is 8 vertices at a single
XZ position — effectively one light sample per blade, with a vertical gradient from base
to tip. The pools are ~13 wu across and blade density is far finer than that, so nothing
is lost. Vertex count across all tiers is on the order of 1M against several million
overdrawn fragments, so this should more than pay for the extra four lights.

Measure it. If six per-vertex lights still cost more than two per-fragment ones,
something is wrong with the assumption and it is worth saying so rather than absorbing it.

`uPerfMode` already exists — consider dropping to the mid pair only when it is set.

## Verification

1. Six distinct pools down the bed, with clearly unlit ground between them.
2. Blades inside a pool are visibly keyed from the side; blades between pools are not.
3. No blowout where adjacent pools overlap.
4. Frame time at six per-vertex lights vs the current two per-fragment — report both.
5. Views 1–6 unaffected; `uGrowActive` still 0 everywhere but view 7.
6. Sun still swings across the 180 s cycle with the lab key steady.
7. Lint, build, headless core.

## Report back

- Screenshot at FOV 25, day and night halves, with all six lit.
- Final `intensity` and wrap floor.
- Frame time before/after the per-vertex move — this is the number that decides whether
  six is affordable or whether it should be four.
