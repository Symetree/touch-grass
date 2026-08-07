# Touch Grass — project context

Barley-like tall grass field: cursor trail, travelling wind gusts, grass cutting with clip particles, day/night TOD, fireflies, rain weather system, ASMR audio, and an idle economy (plots, species, machines).

**Active build:** `proto/` — Vite + React + Three.js modules (`npm run dev` from `proto/`). `?dev` gates cheats / camera / weather panels.

**Legacy toy:** root `index.html` — single-file WebGL scene (no economy). Kept for reference; not the game.

## Files (proto)

| Path | Role |
|------|------|
| `proto/src/game/core.js` | Headless sim — cells, harvest, machines, save/load |
| `proto/src/game/config.js` | Tunables; **`FIELD_W` / `FIELD_H` pinned grid** |
| `proto/src/three/` | Three scene — grass, trail, mow, field bridge, machines |
| `proto/src/three/terrain.js` | Shared GLSL+JS height / water depth; plot amp & water gates |
| `proto/src/three/waterMirror.js` | Planar grass+clover reflection RT (Everglades) |
| `proto/src/three/radiationSign.js` | Chernobyl-only radiation warning prop (canvas trefoil) |
| `proto/src/three/mow.js` | Continuous mow HalfFloat ping-pong RT |
| `proto/src/three/field.js` | Maturity DataTexture bridge (12 Hz) |
| `proto/src/components/SceneDevPanel.jsx` | `?dev` combined camera + terrain Card |
| `proto/scripts/verify-pinned-grid.mjs` | Grid pin / economy invariance checks |
| `.cursor/design.md` | Colour values, TOD targets, geometry |
| `.cursor/context.md` | This file |
| `.cursor/brief-grid.md` | Pin-grid brief (landed) |
| `.cursor/brief-water-swap.md` | Everglades water + Normandy terrain gates (landed) |
| `.cursor/brief-planar-reflection.md` | Real planar mirror (landed) |
| `.cursor/brief-aspect.md` | Aspect / safe-area brief (next; assumes pinned grid) |
| `.cursor/gdd.md` | Game design doc |

Serve: `cd proto && npm run dev`. Legacy toy: `npx serve .` → `index.html`.

---

## Simulation grid (pinned)

Economy cell count is a **design constant**, not a function of window size (brief-grid):

```js
// config.js
export const FIELD_W = 134, FIELD_H = 75  // 10,050 cells (§38)
```

- Every plot is 134×75 (`plot.cells === 1.0` → `plotCells` returns that size).
- `machineSlots = round(cells / slotCells)` → **4 slots/plot**, **32 machines** endgame at all window sizes.
- `CFG.cellPx` is a **derived render scale** (`W / FIELD_W` on resize) for orphaned 2D maps / stats — it does **not** drive the grid.
- `resize(w,h)` only updates `W`/`H` + `cellPx` + `camY` — **does not rebuild fields** (no grass loss on resize).
- `load()` nearest-neighbour-resamples mismatched save `{w,h}` into 134×75; exact matches copy straight through. Machines clamped into bounds after load.

---

## Hybrid cut model (cells + continuous mow)

**Sim is still cells.** Per cell: `tier`, `cutAt`, `dock`. Growth, pay, sow, machine AI all use the grid.

**View is continuous UV** over the fixed 3D field bounds:

| Layer | What |
|-------|------|
| `uField` DataTexture | One texel/cell, NearestFilter — R=maturity, G=species, B=dock; refilled ~12 Hz |
| `uMowMap` HalfFloat RT | Continuous scar; stamp radius `uBrushSize * 0.6`; decays ~20 s |
| `uTrail` byte RT | Cursor bend only |

Blade height:

```
scar hot  →  mix(maturity, uCutHeight, scar)   // uCutHeight ≈ 0.20
scar gone →  maturity                         // per-cell regrowth
```

Hand economy brush radius matches the rendered scar: `0.007 * 0.6 * f.h * (brushR / CFG.brushRadius)`. Snip/clip FX use a **3 s per-cell cooldown** (stationary click does not spam).

---

## Machines

- Target any non-dock cell at full maturity — **including Wild**.
- Deck radius = **base hand mow** (`0.007 * 0.6 * f.h`); Wider Swath is hand-only; Geared Wheels affects speed/work only.
- After deck harvest, queue a mow stamp so the 3D scar matches.
- Idle when silo full (no busy-loop on one cell). Battery → return to dock → recharge.
- Markers: depth-test-off discs above the canopy (`machines.js`).

---

## Stack (proto three)

- Three.js **0.169** (npm dependency).
- ~185k instanced blades across three tiers (near / far / very-far — see `grass.js` counts).
- DPR capped; field bounds from locked frustum + `FIELD_REFERENCE_ASPECT`, expanded 6%.

---

## Field & camera

**No intro pan** — camera starts locked at final pose.

| | Value |
|---|--------|
| Position | `(0, 18, 4)` |
| Look-at | `(0, 1, -29)` |
| FOV | 35 |

Field bounds are computed once from the locked frustum raycast to **Y=0**, using a **16:9 reference aspect** (`FIELD_REFERENCE_ASPECT`), then expanded **6% on all sides** (X, near Z, far Z):

- `fieldMinX`, `fieldMaxX`, `fieldMinZ`, `fieldMaxZ`.
- Grass/trail/mow UVs: `(world - fieldMin) * uFieldInvW/D`.
- Ground plane sized/positioned to match field bounds.
- Window resize rescales the picture; it does **not** change sim cell count or blade placement.

---

## Grass tiers

Three `InstancedMesh` layers share one vertex/fragment shader (separate materials for culling). Counts live in `proto/src/three/grass.js` (not the older 295k `index.html` totals).

Per-instance attributes: `aHeight`, `aWidth`, `aLean`, `aRandom`. Z placement is near-/far-biased within field bounds.

---

## Grass vertex shader — displacement order

1. Scale width/height, S-curve lean in local X.
2. **Height** — sample `uField` (maturity) and `uMowMap` (scar); `mix` while scar hot, else maturity. `uCutHeight` ≈ 20% stub.
3. **Trail displacement** (local space): sample `uTrail` at same `fieldUV`.
4. **Gust band** (world space): early-out when blend/strength ≈ 0.
5. **Ambient wind** — fixed `uAmbientDirX/Z`.
6. **`vCursorBend`:** for fragment bent-colour mix.

**Key uniforms:** `uTime`, gust/spring, ambient, `uTrail`, `uMowMap`, `uField`, `uFieldMinX/Z`, `uFieldInvW/D`, `uTrailStrengthX/Z`, `uCutHeight`, `uMowActive`.

---

## Grass fragment shader

Procedural barley gradient with TOD-lerpable palette uniforms.

- AO via `uAOMin`; directional light via **`uSunDir` pre-normalised on CPU**.
- Distance haze via `uHazeColor`.
- Mow cut brightening when `vMow` is high.
- Cursor bend mixes toward bent palette using `vCursorBend`.

---

## Gust system (CPU)

State machine: `CALM` → `BUILDING` → `ACTIVE` → `FADING` → `CALM`.

Visual strength is **`springPos`** (underdamped spring), not raw `gust.strength`. Audio uses `gust.strength`.

| Constant | Value |
|----------|-------|
| `SPRING_STIFFNESS` | 1.8 |
| `SPRING_DAMPING` | 0.9 (×4 overdamping in CALM after 5 s) |
| `TRAIL_STIFFNESS` | 3.0 |
| `TRAIL_DAMPING` | 3.5 |

Smoothed uniforms: `currentDirX/Z`, `currentWidth`, `gustBlend` → `uGustBlend`.

---

## Mouse trail (256×256 ping-pong RT)

- Write pass: fade `prev.b *= uFade` (default **0.996**), brush at cursor UV.
- `uBrushSize` base **0.007**, scaled by Wider Swath (`brushR / CFG.brushRadius`).
- Feel only — no economy.

---

## Mow system (proto)

| Layer | Resolution | Role |
|-------|-----------|------|
| Mow RT (`uMowMap`) | 256×256 **HalfFloat** ping-pong | Continuous scar / cut stub |
| Field DataTexture | `FIELD_W` × `FIELD_H` | Maturity / species / dock |
| Per-cell FX cooldown | 3 s | Snip + clips (not UnsignedByte mow — byte RTs cannot decay `safeDelta/20`) |

- **Decay:** `safeDelta / 20.0` full-screen; intensity 1→0 over ~20 s; `uMowActive` clears ~22 s after last stamp.
- **Stamps:** full-screen `max(prev, brush)` (no scissor — scissor undid field-wide decay). Brush `step(dist, uBrushSize * 0.6)`.
- **Hand:** sub-stepped stroke while cutting in cut mode.
- **Machines:** `pendingMowStamps` → `stampAt` on viewed plot.
- **FX:** `field.js` diffs `cutAt`, gates with 3 s cooldown, max 3 FX/frame.

---

## TOD, fireflies, audio

- Plot clock owns sky — `weatherSystem.syncFromPlot(conditions(view))`.
- TOD / rain transitions lerp grass palette, haze, sun, sky, ground.
- Fireflies suppressed in rain and during dawn/dusk as configured in weather.
- Audio: cursor rustle, wind layers, cut-drag loop, snip (`fireCutSnip`, 50 ms throttle + cell cooldown).
- **Standing water mutes grass rustle + cut-drag** (`onWater` into `updateAudioFromTrail` / `updateCutDrag`).

---

## Everglades standing water

Independent gates in `terrain.js` (other plots stay inert):

| Uniform | Normandy | Everglades | Others |
|---------|----------|------------|--------|
| `uTerrainAmp` | ~1.5 (rolling) | ~0.8 (gentle hollows) | 0 |
| `uWaterLevel` | 0 | ~0.03 | 0 |
| `uPoolDepth` | 0 | ~2 | 0 |

- Depth = `waterLevel − bed` (pool hollows deepen where noise is negative). Cap ~0.8.
- Ground water: Beer-Lambert bed → deep navy body; Schlick sky; shoreline iso-depth crests (dashed, noise-warped).
- **Planar reflection** (`waterMirror.js`): mirrored cam + Lengyel oblique clip; grass+clover on `REFLECTION_LAYER`; sample with `uReflectDarken` + **`uReflectBoost`** (cheat — physical near F≈0.02 is invisible). **Never `.copy()` into grass `projectionMatrix`** — it is a live ref to the main camera; swap the uniform pointer for the pass.
- Canopy shade on dry bank / shallow lip.
- Defaults (dev-tunable via Scene panel): Amp **0.8**, Water **0.03**, Depth **2**.

### Cursor over water

`waterDepthJS(...) > 0.008` → `cursorOnWater`:

| Behaviour | Rule |
|-----------|------|
| Cut / sow / mow scar | No-op |
| Grass rustle + cut-drag | Muted |
| Cell inspector | Hidden — `setHoverUV(null)`; `inspect()` uses **hoverUV only** (no `cellAtScreen` fallback) |
| Wake | Up to 6 expanding circular crest centers (`uWakeCenters`) — same dashed language as shoreline, not a solid trail blob |
| Splash | Light clip flecks while moving (`spawnSplash`) |

---

## Chernobyl radiation sign

Plot-dressing prop — **view index 6 only** (`radiationSign.js`, wired from `index.js`).

- Mustard triangle + ISO trefoil (60° annular blades, central disc) on a canvas texture; square plane + alpha (no triangle UV warp).
- Post matches sign yellow (`#c9a832`).
- Placement: mid-X, nearer third of the field (`depthT ≈ 0.72`); Y from `terrainHeightJS`.
- `sync(view)` toggles visibility; no economy / interaction hooks.

---

## Rain weather system

`rainT` (0 = dry, 1 = raining) with bilinear lerp across sunny/rain × day/night snapshots. Streaks, canopy tremor, rebound clips, and `rain.mp3` / thunder as in the three modules. See `weather.js` / `rain.js`.

---

## UI (proto)

Hud / shop / research in React. Scene `?dev`: FPS, **Scene** Card (camera + terrain/water, bottom-right). Mode cursors cut/sow on the grass canvas.

---

## Animation loop (proto rAF)

1. Gust → grass uniforms.
2. Plot TOD/weather sync + transitions; terrain/water uniforms for view; radiation sign `sync(view)`.
3. Trail + mow update; machine markers; consume mow stamps; pointer brush → core (gated by water).
4. Water wake seeds + splash; field texture fill (throttled); clips; fireflies; rain/snow.
5. Planar mirror pass (if water on) → main render.

Sim steps on a **wall-clock interval** (`App.jsx`, ~40 ms) so machines keep running in a background tab; rAF is render + input only.

---

## Performance notes

| Fix | Mechanism |
|-----|-----------|
| Gust early-out | Skip when blend/strength ≈ 0 |
| Firefly day skip | Skip sim + glow when faded and day |
| Clip active-list | No full 1200-slot scan; GPU `mesh.count` packed to active |
| Static grass MVP | Skip per-frame `updateMatrixWorld` on identity grass meshes |
| Field UV dedup / inv W/D | Single sample path |
| Mow HalfFloat | Required for scar decay |
| Mow full-screen stamps | Avoid scissor ping-pong corruption |
| Field fill 12 Hz | Maturity bridge cost; cutAt snapshot reuses one buffer |
| Pinned grid | Economy invariant to window size |
| Reflection cull | `uReflectReach` early-out in grass/clover vert (~⅓ do real work) |

---

## Known bad approaches

- Deriving sim `fieldW/H` from `W/H / cellPx` (window-sized economy; destroyed grass on resize; bare loads).
- UnsignedByte mow RT (decay steps round away → scars never fade).
- Scissored mow stamps without a full copy (undoes field-wide decay).
- Economy brush larger than visual scar (blocky cell edges after scar fades).
- Snip on every `cutAt` rewrite without cooldown (stationary click spam).
- Solid-fill blades; global sine wind only; `readRenderTargetPixels` on trail/mow hot paths.
- Rain streak perp CCW / width in raw NDC (invisible or aspect-dependent thickness).
- Copying into grass `projectionMatrix` during the mirror pass (corrupts main projection — live uniform ref).
- Solid trail foam on water (reads as a bright blob; use expanding crest rings).
- `inspect()` falling back to `cellAtScreen` when `hoverUV` is null (shows plant card over pools).

---

## Not in build / deferred

- `brief-aspect.md` — 16:9 render + 16:10 safe area + Tauri aspect lock (grid pin is the prerequisite).
- Canvas 2D field draw as primary view — retired; `render.js` orphaned.
- Camera intro pan.
