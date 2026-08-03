# Cursor brief — pin the cell grid

Self-contained. Touches `proto/src/game/core.js` and `proto/src/game/config.js`.
Nothing in `proto/src/three/`.

**Land this before `brief-aspect.md`.** That brief maps the grid to the 16:10 safe
area and assumes the grid is a fixed thing to map. Right now it isn't.

---

## The bug

```js
// config.js
cellPx: 12,   // "render size of one cell"

// core.js — computeFieldDims()
fieldW = Math.max(4, Math.ceil(W / CFG.cellPx))
fieldH = Math.max(4, Math.ceil(H / CFG.cellPx))
```

`W` and `H` are the live browser window — `createGame({ width: innerWidth, height:
innerHeight })` at startup, and the `resize` listener on every change. So **the number
of simulation cells is a function of the player's window size.** 134 × 75 is only what
1600 × 900 happens to produce.

Nothing visual works this way. The 3D build is fixed in every dimension that matters:

```
NEAR_COUNT = 50000   FAR_COUNT = 80000   VERY_FAR_COUNT = 55000     fixed blade counts
FIELD_REFERENCE_ASPECT                                              fixed
computeFieldBounds()   logs "Field bounds (fixed, aspect …)"        fixed world ground
```

Same ground, same 185k blades, same camera pose at every window size. The picture really
is one image rescaled. The only thing that grows with the window is the maturity
DataTexture's resolution — and the economy counts *those* cells.

**This is a leftover from the 2D prototype**, where it was correct. `proto/` used to be a
flat canvas of literal 12-pixel squares, so a bigger window showed *more field*, the way
an RTS shows more map when maximised. `computeFieldDims` came through the 3D port
unchanged into a build where the window is no longer a viewport onto anything.

---

## What it costs, measured

Endgame — all 8 plots, all upgrades maxed, best-fit species everywhere, every slot filled:

| window | grid | cells | machines | coins/s | vs 1600×900 |
|---|---|---|---|---|---|
| 1280×800 Deck | 107×67 | 7,169 | 24 | 3,232 | 0.75× |
| **1600×900** | 134×75 | 10,050 | 32 | 4,290 | 1.00× |
| 1920×1080 | 160×90 | 14,400 | 48 | 6,403 | 1.49× |
| 2560×1440 | 214×120 | 25,680 | 80 | 10,598 | 2.47× |
| 3840×2160 | 320×180 | 57,600 | 184 | 23,785 | **5.54×** |

Income tracks machine count almost exactly — §47's battery holds per-machine throughput
flat, so this is purely *more machines*. `machineSlots = round(cells / 2500)`.

Costs do not scale with it. `MACHINE_BASE × 1.12ⁿ` is exponential in machine *count*, and
the count is what the window moves:

| window | machines | all machines | time to buy all | vs §33.4's 24-min target |
|---|---|---|---|---|
| 1280×800 Deck | 24 | 2.6e6 | 13 min | 0.6× |
| **1600×900** | 32 | 6.7e6 | 26 min | 1.1× ✓ |
| 1920×1080 | 48 | 4.2e7 | 1.8 h | 4.5× |
| 2560×1440 | 80 | 1.6e9 | 2 days | 104× |
| 3840×2160 | 184 | 2.1e14 | **278 years** | 6,000,000× |

1920×1080 is the most common resolution on Steam, and it is 4.5× off target. The 184th
machine costs 22 trillion; the 32nd costs 738 thousand.

Two more consequences, both data loss:

- **`resize()` destroys grass.** It rebuilds every field and copies only the overlapping
  top-left rectangle. Measured: plant all 10,050 cells at 1600×900, resize to 1280×800,
  resize back → 7,169 planted, 2,881 gone permanently.
- **`load()` silently discards the field** when the grid does not match:
  `if (c && c.w === f.w && c.h === f.h)`. Play at one window size, reopen at another, and
  every plot comes back bare with the save otherwise intact.

---

## The change

**Pin the grid. Demote `cellPx` to a derived render scale.**

```js
// config.js — the grid is a design constant, not a display artifact
export const FIELD_W = 134, FIELD_H = 75      // 10,050 cells (§38)
```

```js
// core.js
function computeFieldDims() {
  fieldW = FIELD_W
  fieldH = FIELD_H
}
```

Keep `computeFieldDims()` as a function and keep the `fieldW` / `fieldH` module vars —
every call site stays valid and the diff stays small.

`CFG.cellPx` stops deciding anything. Where it is still read as a screen measure, derive
it: `cellPx = safeAreaWidthPx / FIELD_W`.

### Call sites, and what each needs

| where | what to do |
|---|---|
| `core.js:340-341` `computeFieldDims` | the change above |
| `core.js:1210` `resize(w,h)` | **stop rebuilding fields.** Set `W`/`H`, recompute the derived scale, return. Delete the field-copy loop and the machine-clamp block — with a pinned grid there is nothing to clamp and nothing to lose |
| `core.js:1104` `setCfg('cellPx')` | drop the `resize()` side effect; `cellPx` no longer changes the grid |
| `core.js:619-621` `cellAtScreen` | 2D screen→cell mapping. Dead in the 3D build (`setUVBrush(true)` disables `applyBrush`), but keep it correct against the derived scale |
| `core.js:1342` `stats()` `passes` / `lap` | dev-panel figures using `W` and `cellPx`. Recompute against the derived scale so the numbers stay meaningful |
| `load()` `c.w === f.w && c.h === f.h` guard | see migration below |
| `render.js` (5 uses) | **orphaned — nothing imports it.** Leave it alone in this task; do not delete it, and do not spend time on it |

### Save migration

Existing saves carry `{w, h}` per plot. After this change every field is 134 × 75, so:

- Saves made at 1600×900 load unchanged.
- Saves made at any other size currently hit the guard and load as **bare fields**, which
  is already the status quo for anyone who ever resized. Nearest-neighbour resample
  `c.t` / `c.c` into 134 × 75 instead of discarding — roughly ten lines, and it is the
  difference between a player losing their field on update and not noticing anything.

Do not add a save-version bump for this; the `{w, h}` already in the payload is enough to
detect and convert.

---

## What must not change

- **`machDeck` and the UV brush radius keep their `f.h` term.** `0.007 × 0.6 × f.h` is
  correct — it converts a UV radius into cells, and with `f.h` pinned it simply becomes
  the constant 0.315 it was always meant to be. Do not hardcode the result.
- **No re-pricing.** `MACHINE_BASE`, `MACHINE_GROWTH`, `landCost`, `slotCells` all stay.
  This restores the numbers §38 and §48 were solved against; it does not re-solve them.
- **No rendering changes.** Blade counts, field bounds, camera, `xHalfAtZ` — untouched.
- **Core stays headless.** No `window` reference may enter the grid path.

---

## Verification

1. **Identical economy at every window size.** Run the endgame harness at 1280×800,
   1600×900, 1920×1080, 2560×1440 and 3840×2160: same 10,050 cells, same 4 slots/plot,
   same 32 machines, and coins/s equal within sim noise. This is the headline requirement
   — the table above should collapse to one row.
2. **Resizing does not touch the save.** Plant a full plot, resize through several sizes
   and aspects, resize back: same planted cell count, same machine count, same coins.
3. **A save survives a window change between sessions.** Save at one size, reload at
   another, confirm the field comes back rather than coming back bare.
4. **First machine still lands in §4.8's 45–90s band** at 1600×900 — this should be
   unchanged there, and the check is that it is now also true everywhere else.
5. `npm run lint` unchanged at 6. Production build clean. Core still imports headless
   under plain Node.

---

## Report back

- The collapsed table from step 1 — all five sizes, one row each.
- Whether you resampled old saves or discarded them, and why.
- Anything else that read the grid as a display quantity rather than a design constant.
