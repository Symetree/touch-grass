# Cursor brief — aspect ratio and resize

Self-contained. Can run in parallel with the merge steps; it touches
`proto/src/three/scene.js` and `grass.js` and nothing in `proto/src/game/`.

---

## What it does today, and why it is wrong

```
camera.aspect = 16 / 9      hardcoded, and never updated on resize
onResize()                  calls updateRendererSize() only — never touches the camera
updateRendererSize()        sizes the canvas to COVER the window at 16:9
canvas CSS                  absolute, centred, translate(-50%, -50%)
body                        overflow: hidden      ← this is what crops
```

An oversized 16:9 canvas centred under `overflow: hidden`. Not letterboxing —
**cover-crop**, and content is silently lost:

| window | canvas | lost |
|---|---|---|
| 21:9 ultrawide 2560×1097 | 2560×1440 | **24% vertically** |
| 16:10 Steam Deck 1280×800 | 1423×800 | 10% horizontally |
| 4:3 1024×768 | 1366×768 | 25% horizontally |
| narrow resize 1000×1000 | 1778×1000 | 44% horizontally |

The ultrawide case is the serious one. The bottom of frame is the near-field grass
that the whole camera pose exists to show, and a 21:9 monitor — the nicest display
a player is likely to own — currently gets the worst version of the composition.

---

## The rule

**Vertical framing is fixed. Horizontal extends.**

The composition is a field receding to a horizon: near grass at the bottom, horizon
near the top. **Vertical is where the depth cue lives**, so cropping either end
destroys the frame. Horizontal is only *how much field is beside you*, which is
safe to vary.

So:

```
camera.fov     stays 35, at every aspect, always
camera.aspect  follows the window, clamped to [4/3, 21/9]
renderer       sized to the window exactly. No overscan, no crop.
```

- **Wider than 21:9** — clamp the camera to 21:9 and pillarbox the remainder. 32:9
  exists but is rare, and supporting it doubles the instance budget for a fraction
  of a percent of displays.
- **Narrower than 4:3** — you can no longer fit the field's width at a fixed
  vertical FOV, and a player who cannot see part of their own plot is a real
  failure. Below the floor, **reduce vertical FOV** until the gameplay field width
  fits. Grass gets smaller, which we accept only at aspects nobody chooses.

Also set a minimum window size and, if Tauri exposes it, a minimum aspect — clamp
the pathological case rather than engineering for 1:1.

---

## The complication: the grass is a trapezoid

`xHalfAtZ(worldZ)` lerps the field half-width from `_grassXHalfFar` at the back to
`_grassXHalfNear` at the front, plus a margin lerping 2.5 → 1.5. **Grass is placed
to exactly fill the 16:9 frustum's footprint on the ground.**

So widening the horizontal FOV does not reveal more field — **it reveals the edge of
where grass was placed.** There is nothing out there.

Repopulating ~185,000 instances on every `resize` event would hitch badly while a
window is being dragged. Do not do that.

### Populate for the widest aspect once, then cull by count

1. **Build the trapezoid for 21:9** at startup — `xHalfAtZ` scaled by
   `(21/9) / (16/9) = 1.3125`. That is ~243,000 instances against today's 185,000,
   so +31% memory and +31% draw at the widest aspect and zero cost at 16:9.

2. **Sort the instance buffer by normalised lateral position**, ascending:

   ```
   u = |x| / xHalfAtZ(z)        0 at the centre line, 1 at the trapezoid edge
   ```

   Centre blades first, outermost last. **This sort is the whole trick** — today
   instances are placed in random order, so lowering `.count` would delete blades
   from the middle of the field rather than from the edges.

3. **On resize, set `mesh.count` per tier and nothing else:**

   ```
   count = floor(N * aspectNow / aspectWidest)
   ```

   `x` is uniform in `[-xHalf, xHalf]`, so `u` is uniform in `[0, 1]` and this is
   exact. No repopulate, no reallocation, no hitch — one integer per tier.

Do the sort once at populate time. `InstancedMesh.count` is free to change.

---

## Gameplay bounds do not move

**`FIELD_REFERENCE_ASPECT` stays 16/9 and keeps defining the playable field.** The
extra grass revealed at wider aspects is **scenery outside the plot** — it renders,
it waves, it is never cuttable and never part of the 134 × 75 cell grid.

This matters more than it looks. Every plot is exactly 10,050 cells so that land
buys income linearly, and the moment the playfield's size depends on the player's
monitor, ultrawide becomes an economic advantage. Keep the two decoupled: **aspect
changes what you see, never what you own.**

⚠️ It follows that dragging outside the plot does nothing. **Do not try to solve
that here** — how the plot's edge reads (a fence, a mown line, wilder grass beyond)
belongs with the per-plot surround work. Just make sure the boundary is *derived
from* `FIELD_REFERENCE_ASPECT` rather than from the window, so it stays put.

---

## Pixel ratio — make it a parameter, then measure

```js
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0))
```

Capped at **1.0**, so the game never renders above CSS resolution and every retina
or 4K display gets an upscale. Defensible for 185k blades; it will read as *blurry*
in a Steam review.

**Do not change the default in this task.** Make the cap a parameter on
`createScene`, keep it at 1.0, and **report measured frame time at 1.0 / 1.5 / 2.0**
at both 16:9 and 21:9 using the existing `?dev` perf panel. That turns an open
question into a number someone can decide on. A quality setting comes later.

---

## Also

There is only a `resize` listener — no `orientationchange`, no `visualViewport`.
Irrelevant for Steam, wrong for any web build, and cheap to add now.

---

## Verification

1. **Nothing crops at any aspect.** Resize from 1:1 through 32:9 and confirm the
   horizon and the near-field grass stay in frame throughout. The bottom edge of
   the composition is the thing being protected.
2. **Blade angular size is constant** relative to window height across 4:3 → 21:9.
   Screenshot at three aspects and compare a near blade's pixel height as a
   fraction of window height.
3. **Density is constant.** The field must not thin out on ultrawide, and blades
   must not vanish from the middle — that is the sort being wrong.
4. **No hitch while dragging a window resize.** If there is one, something is
   repopulating that should be counting.
5. **Gameplay is aspect-independent.** Cut the same patch at 4:3 and at 21:9 and
   confirm identical coins and identical cells affected.
6. `npm run lint` unchanged at 6. Core still imports headless.

---

## Report back

- Measured frame time at DPR 1.0 / 1.5 / 2.0, at 16:9 and 21:9.
- Actual instance counts before and after, per tier.
- The vertical FOV you end up at for 4:3 and anything narrower.
- Anything that assumed 16:9 that this did not catch — there may be more of it in
  the trail and mow UV mapping than the two constants named here.
