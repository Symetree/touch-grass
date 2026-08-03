# Cursor brief — aspect ratio and resize

Self-contained. Touches `proto/src/three/scene.js`, the Tauri shell, and nothing in
`proto/src/game/`.

> **This supersedes an earlier version of this brief** that proposed widening the
> grass trapezoid, sorting the instance buffer and culling by count to render more
> field at wider aspects. **Do not do any of that.** If you find it in git history,
> it is dead. The grass placement does not change at all in this task.

---

## What it does today, and why it is wrong

```
camera.aspect = 16 / 9      hardcoded, and never updated on resize
onResize()                  calls updateRendererSize() only — never touches the camera
updateRendererSize()        sizes the canvas to COVER the window at 16:9
canvas CSS                  absolute, centred, translate(-50%, -50%)
body                        overflow: hidden      ← this is what crops
```

An oversized 16:9 canvas centred under `overflow: hidden`. Content is silently lost:

| window | lost |
|---|---|
| 21:9 ultrawide 2560×1097 | **24% vertically** |
| 16:10 Steam Deck 1280×800 | 10% horizontally |
| 4:3 1024×768 | 25% horizontally |
| narrow resize 1000×1000 | 44% horizontally |

The ultrawide case is the serious one: the bottom of frame is the near-field grass
the whole camera pose exists to show.

---

## The policy

```
window          locked to 16:9 where the OS allows it
render          always 16:9. Never more, never less.
safe area       the central 16:10 — composition AND gameplay bounds live here
────────────────────────────────────────────────────────────────────────────
16:9 surface    exact fill                                  no bands
16:10 surface   scale to height, crop 10% of width          no bands
anything else   16:9 centred, empty space around it         bands
```

**Both supported aspects fill the screen completely.** The 10% cropped at 16:10 is
bleed at the sides that nothing depends on.

### Why only these two

Steam hardware survey, July 2026 — primary display by aspect:

    16:9   81.34%        21:9 ultrawide    3.83%       3:2       0.82%
    16:10   9.80%        Other (unlisted)  3.03%       portrait  0.55%
    ─────────────        32:9              0.42%       5:4 / 4:3 0.20%
    91.14%

16:9 and 16:10 are **11% apart**, so the whole problem is one axis and ten percent.
Ultrawide is under 4% and 4:3 is a rounding error at 0.2% — do not build a branch
for it.

---

## Locking the window

> **DEFERRED — this section is not actionable yet.** There is no `proto/src-tauri/` and
> no tauri dependency in `package.json`. §54 chose Tauri, but scaffolding the shell is
> its own task and is not part of this one. **Do not scaffold it here**, and do not
> substitute a JS resize handler for the native lock. Skip to the fallback below, build
> everything else in this brief against the browser, and leave verification step 6
> unchecked with a note.
>
> Everything else here — the 16:9 render, the safe area, the sky-coloured surround,
> the pixel-ratio parameter — is fully testable in the browser today, and the fallback
> path is what runs when the lock is absent. Which is currently always.

**Tauri cannot do this in config.** [Issue #5332](https://github.com/tauri-apps/tauri/issues/5332)
requesting `preserveAspectRatio` has been open since October 2022 with no PRs.

Do it from the Rust side using the native handles Tauri exposes. All three
platforms support it natively, and natively means the window *resists* as it is
dragged rather than snapping back afterwards:

```
macOS      window.ns_window()    → NSWindow.setContentAspectRatio
Windows    window.hwnd()         → handle WM_SIZING
Linux      window.gtk_window()   → gtk_window_set_geometry_hints, GDK_HINT_ASPECT
```

**Do not use a JS resize handler that corrects the size after the fact.** That is
the janky version — the window judders while being dragged.

Two things locking does not solve, which is why the fallback below still exists:

- **Fullscreen gives you the monitor's aspect** regardless of the window lock.
- **Tiling window managers ignore aspect hints.** i3 and sway assign sizes and the
  app cannot refuse.

---

## The fallback: centre and leave empty space

Anything outside `[16:10, 16:9]` — ultrawide fullscreen, 3:2, a tiling WM — renders
the 16:9 frame centred with empty space around it. **Never crop to fit.** Cropping
a 21:9 surface costs 24% vertically, and what it takes is always the composition.

**Fill that space with the plot's sky colour, not black.** Each weather snapshot
already carries a `sky` value and `applyWeather` already lerps between them, so the
surround shifts with day, night and rain for free. That is the difference between
framing that reads as deliberate and bars that read as a limitation.

---

## The safe area, and the grid it maps to

**The central 16:10 of the 16:9 render is the safe area.** Both the composition and
the gameplay bounds live inside it. Nothing the player must see or reach may sit in
the outer 5% either side.

That rule is not theoretical. At ultrawide, Stardew Valley players
[report](https://forums.stardewvalley.net/threads/help-bug-unviewable-area-in-ultrawide.1324/)
that *"the farmer can walk around in the black part of the screen blindly."* That is
exactly what happens when the crop and the gameplay bounds disagree.

### The cell grid — see `brief-grid.md`, and land that first

> **Prerequisite.** An earlier version of this brief said "**keep** the cell grid at
> 134 × 75", as if that were the status quo. It is not — the grid is derived from the
> live window, and pinning it is now its own task in
> [`brief-grid.md`](brief-grid.md). **Do that one first.** This section is kept as
> background for why; the instructions live there.

The grid is derived from the live window:

```js
fieldW = Math.ceil(W / CFG.cellPx)     // CFG.cellPx = 12
fieldH = Math.ceil(H / CFG.cellPx)
```

`createGame({ width: innerWidth, height: innerHeight })` and the `resize` listener both
feed it the real window. 134 × 75 is only what you get at exactly 1600 × 900. So this is
**the single most load-bearing change in this brief**, not an aside.

Two things follow from it, both measured:

**1. The window size is an economy multiplier.** `machineSlots = round(w × h / 2500)`,
so a bigger window buys more machine slots on every plot:

| window | grid | cells | slots × 8 plots | vs baseline |
|---|---|---|---|---|
| 1600×900 baseline | 134×75 | 10,050 | 32 | 1.00× |
| 1280×800 Steam Deck | 107×67 | 7,169 | 24 | 0.75× |
| 1920×1080 | 160×90 | 14,400 | 48 | 1.50× |
| 2560×1440 | 214×120 | 25,680 | 80 | 2.50× |
| 3840×2160 4K | 320×180 | 57,600 | 184 | **5.75×** |

§48 solved the machine price ladder against 32 machines. A 4K player gets 184 slots and
a Steam Deck player gets 24 — the same ladder, a 7.7× spread in what it is priced
against. `machDeck = 0.007 × 0.6 × fieldH` compounds it: 0.32 cells/harvest at baseline,
0.76 at 4K.

**2. Resizing permanently destroys grass.** `resize` rebuilds every field and copies only
the overlapping top-left rectangle. Measured: plant all 10,050 cells at 1600×900, resize
to 1280×800, resize back — 7,169 planted, 2,881 gone and not recoverable.

**The fix is `brief-grid.md`** — pin `fieldW`/`fieldH`, demote `cellPx` to a derived
render scale. Once that has landed, the grid is a fixed 134 × 75 and this brief's only
remaining job is to **map it to the 16:10 safe area** rather than to the full frame.
Cells become ~10% narrower in world space; the count stays 10,050 and no economy value
moves.

**The grass placement does not change.** `xHalfAtZ` and the trapezoid stay exactly
as they are; they are already built for 16:9, which is what is always rendered.

---

## Pixel ratio — make it a parameter, then measure

```js
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0))
```

Capped at **1.0**, so the game never renders above CSS resolution and every retina
or 4K display gets an upscale. Defensible for 185k blades; it will read as *blurry*
in a Steam review.

**Do not change the default here.** Make the cap a parameter on `createScene`, keep
it at 1.0, and **report measured frame time at 1.0 / 1.5 / 2.0** using the `?dev`
perf panel. That turns an open question into a number someone can decide on.

---

## Also

Only a `resize` listener exists — no `orientationchange`, no `visualViewport`.
Cheap to add, and wrong to omit for any web build.

---

## Verification

1. **No bands at 16:9 or 16:10.** Both fill the surface completely. This is the
   headline requirement.
2. **Nothing in the safe area is ever cropped.** At 16:10, confirm the full gameplay
   field and the horizon are visible and that only bleed is lost.
3. **Every cell is reachable at both aspects.** Cut the four corners of the field at
   16:9 and at 16:10 — same cells, same coins.
4. **The scar and the cut still agree** (§57.1 — added after this brief was first
   written). The cut stroke is stamped in cell space and the visible scar in field UV
   space, deliberately at the same radius, so what you see cut is what you are paid for.
   Mapping the grid to the 16:10 safe area makes cells ~10% narrower in world space
   while the UV brush stays circular in UV — enough to make a round scar sit over an
   oval cut. Cut a single dot at 16:9 and at 16:10 and confirm the coins and the mark
   still line up.
5. **Resizing no longer touches the save.** Plant a full plot, resize the window
   through several aspects, resize back — same 10,050 planted cells, same machine
   count, same slot count. This is currently broken and is the reason the grid is
   being fixed.
6. **The window resists resizing smoothly**, without judder or snap-back, on
   whichever platforms you can test.
7. **Ultrawide fullscreen centres with a sky-coloured surround**, and the surround
   changes with day / night / rain.
8. `npm run lint` unchanged at 6. Production build clean. Core still imports headless
   under plain Node.

---

## Report back

- Measured frame time at DPR 1.0 / 1.5 / 2.0.
- Which platforms you could actually test the window lock on.
- Anything that assumed 16:9 that this did not catch — there may be more of it in the
  trail and mow UV mapping than the constants named here.
