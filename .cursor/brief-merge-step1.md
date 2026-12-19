# Cursor brief — Step 1: the core drives the grass

**This is the load-bearing step of the whole merge.** Everything after it is
downstream. Step 0 was plumbing and could be redone cheaply; this one decides how
game state reaches the shader, and getting the abstraction wrong poisons steps 2–5.

The design decisions are already made and are written out below. **Your job is to
execute them, not to choose between them.** If something here looks wrong, stop and
say so rather than picking an alternative.

---

## What you are building

Today the shader computes its own regrowth: a 48×48 ping-pong render target holds
`mowIntensity`, decays it at `safeDelta / 20.0`, and the vertex shader turns that
into blade height. It is a self-contained twenty-second springback that knows
nothing about the game.

After this step, **`core.js` owns maturity and the shader reads it.** Cut grass
regrows at its own species' rate — 25 s for Wild, 380 s for Ashgrass — because that
is what the economy already says, and blade height becomes a truthful readout of
what a patch is worth.

---

## The decision, already taken: height IS value

Recorded in §53.2 of the design log. Blade height tracks a cell's **worth**, with
no compression curve and no fixed springback. A slow crop leaves the plot visibly
bare for minutes. **That is intended, not a bug** — it is what makes the choice
between a fast and a slow crop something you look at rather than calculate.

**The good news: the core already computes exactly the number you need.**

```js
maturityFrac(f, i, t)   // core.js — returns 0..1
  = Math.pow(min(1, grownSecs / growT), shapeOf(species))
```

That single call already folds in **all** of it: the species' own `growT`, the
plot's growth modifiers, the day/night growth phase, mastery's shape floor, and the
`roots` upgrade. It is value-weighted, so a high-`shape` crop hugs the ground and
then surges near ripeness — which is the point.

**Do not recompute any of this in the renderer, and do not add a curve on top of
it.** `R = maturityFrac(f, i, now)` is the whole bridge.

---

## The bridge: one `DataTexture`

Replace the mow render target with a single **`THREE.DataTexture`, 134 × 75, RGBA8**,
written from the core each update:

| channel | value | used for |
|---|---|---|
| **R** | `maturityFrac(f, i, now) * 255` | blade height, and the ripeness gradient |
| **G** | reserved — write 0 | *not species. See below.* |
| **B** | `f.dock[i] ? 255 : 0` | docked ground grows nothing (§47) |
| **A** | reserved — write 255 | |

`NearestFilter` on both min and mag — this is data, not an image, and interpolating
between two cells' maturity produces blades at heights no cell actually has.

**There is deliberately no species channel.** §53.3 decided the field encodes
ripeness and nothing else, in every mode, including sow mode. Species never colours
grass. It does not need a channel because per-species growth rate is *already
inside* `maturityFrac`, so a mixed plot regrows at mixed rates for free.

### Sampling

The shader already computes `fieldUV` from world position for the trail. Reuse it
unchanged — it is 0..1 across the field, which is exactly the texture's domain.

⚠️ The core grid is 134 × 75 (aspect 1.787) and the field's world aspect is set by
the camera frustum. They are close but probably not identical, so cells will not be
perfectly square in world space. **Accept this for step 1** and report the actual
world-space cell aspect you measure.

---

## What to delete

- The mow ping-pong render targets, `renderMowPass`, `updateMow`, `swapMowRT`
- `uDecayDelta` and the `safeDelta / 20.0` decay
- The `mowCells` grid and `applyMowAtPoint`'s mow-writing half
- In the vertex shader, the two-stage springback:

```glsl
// DELETE this — the core owns regrowth now
if (mowIntensity > 0.5) { effectiveHeightScale = 0.5; }
else                    { effectiveHeightScale = 1.0 - mowIntensity; }
```

It becomes, straightforwardly:

```glsl
float maturity = texture2D(uField, fieldUV).r;
float effectiveHeightScale = maturity;
```

Note the current code only clamps `pos.y` when `mowIntensity > 0.01`. Height is now
**always** scaled by maturity, so that branch goes with it.

`vMow` currently feeds the fragment shader's cut-highlight. Keep the highlight, but
drive it from `1.0 - maturity` so freshly-cut ground still reads as freshly cut.

**Keep the trail render target exactly as it is.** Cursor push is pure render, it
does not touch game state, and it is the feel being protected. Do not refactor it.

---

## What to add to `core.js` — and only this

`applyBrush()` is entirely screen-space: it walks `mouse.px/py → mouse.x/y` in
pixels, steps in `CFG.cellPx` units, and calls `cellAtScreen()`. The 3D scene has a
completely different screen→cell mapping, so it cannot use it.

**Extract the inner loop into a cell-space helper, and add a UV entry point that
reuses it:**

```js
// new — 0..1 field coordinates, interpolating the drag the same way
function applyBrushUV(u0, v0, u1, v1) { … }
```

Both `applyBrush()` (screen, used by the 2D canvas) and `applyBrushUV()` must call
the same underlying cell loop, so cut and sow behave identically through either
path. **`applyBrush()`'s existing behaviour must not change** — the 2D prototype
keeps working throughout this step.

This is the *only* permitted change to `core.js`. **Adding a method is fine;
altering existing behaviour is not.** `proto/src/game/*.js` must still import under
plain Node with no DOM — that property is how essentially every real bug in this
project was caught, and it is not negotiable.

---

## Wiring the input

`input.js` already maintains `cursorTrailUV` for the trail. Feed the same UV to
`applyBrushUV()` while the pointer is down, using the previous frame's UV as the
segment start so drags interpolate rather than dot.

Cut/sow mode comes from the core (`G.mode`), not from a second copy in the renderer.

---

## Scope

- **One plot** — whatever `S.run.view` is. No per-plot bounds, no plot switching.
- **All 18 species work automatically.** You do not need to special-case any of
  them; the rate differences are already in `maturityFrac`.
- Machines, docks beyond the B channel, the HUD, and the 2D renderer's deletion are
  **all out of scope.** `render.js` stays until this is proven.

---

## Performance — measure, then decide

Filling 10,050 cells means 10,050 `maturityFrac()` calls, each of which does a
memoised `speciesValues` lookup and an analytic phase integral in `grownSecs`. At
60 fps that is 600k calls a second and **it may well be too slow.**

**Measure it before optimising.** Time one full buffer fill and report the number.

- Under ~2 ms — upload every frame, done.
- Over that — **throttle the buffer rebuild to 10–15 Hz** and leave rendering at
  full rate. Grass growth is slow enough that 15 Hz is imperceptible, and this is
  much preferable to caching maturity in the renderer, which would put game state
  in two places.

Do not reach for a dirty-cell scheme in this step. Report the timing and take the
simple branch.

---

## Verification

**1 · Headless, and this is the one that matters.** A plain Node script, no DOM,
that builds the same buffer the renderer would upload and asserts it matches
`maturityFrac` for every one of the 10,050 cells, on a field seeded with several
species at staggered `cutAt` values. If the bridge function cannot be tested
without a browser, it is in the wrong place — move it until it can be.

**2 · Rates are visibly different per species.** Sow Fescue (35 s) and Ashgrass
(380 s) side by side, cut both, and confirm Fescue is back long before Ashgrass has
visibly moved. **Ashgrass leaving bare ground for six minutes is correct.**

**3 · Cutting moves game state.** Coins go up, `core`'s cell `tier`/`cutAt` change,
and the blades follow. The 3D and the 2D canvas must agree — run both and check the
same cells are cut.

**4 · Docked ground stays bare.** Place a machine, confirm its dock renders as dead
ground and never grows.

**5 · The regressions.** `npm run lint` still at exactly 6. Production build clean.
`node --input-type=module -e "import('./src/game/core.js').then(m => console.log(typeof m.createGame))"` still prints. Twenty StrictMode reloads, no context accumulation.

---

## What will look wrong and is not

- **Slow crops leave the field bare for minutes.** §53.2, deliberate.
- **The twenty-second springback is gone** for everything except the fastest
  species. Also deliberate — it was uniform before because the shader did not know
  what was planted.
- **High-`shape` crops stay flat and then surge.** That is Duskbloom's *"opens as
  the light goes, and not before"* becoming visible for the first time.

---

## Report back

- The measured buffer-fill time, and which branch you took.
- The world-space cell aspect ratio.
- Anything the core did not expose that you needed — **name it, do not work around
  it by moving logic into the renderer.**
- Anything that looked like a bug. Report, do not fix.
