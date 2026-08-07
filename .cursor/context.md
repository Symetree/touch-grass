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
| `proto/src/game/lot.js` | Suburban lot zones — shared `groundKindAt` JS+GLSL |
| `proto/src/game/lawn.js` | Backyard dock stamp from lot zones; playable cell count |
| `proto/src/three/backyard.js` | Backyard house wall prop (view 0) |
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

## Plot-specific wild grass & terrain looks

Wild species (`speciesIdx == 0`) is the fallback sward on every plot. **Never
retune `speciesLook.wild` for a single biome** — use plot-scoped uniforms instead
(`uWildMode`, `uWildPlotTint*`, patch tints, `weather.js` palette overrides).

Wiring lives in `index.js` (per-frame, from `game.S.run.view`). Shaders:
`grass.vert.js` (height/clump/cover), `grass.frag.js` (tint + patch colour).

### `uWildMode`

| Value | Plot | Behaviour |
|-------|------|-----------|
| **0** | Default, Nullarbor, Sinai | Sparse scrub via `uWildCover` (< 1) |
| **1** | Svalbard (view **4**) | Coarse tussock slumps on terrain peaks; ~38% cover |
| **2** | Chernobyl (view **6**) | Full overgrown sward — height variance, no sparse cull |

### Nullarbor / Sinai (unchanged pattern)

- `uWildCover`: Nullarbor **0.28**, Sinai **0.08**
- `uGroundGrain`: **1** ochre soil (Nullarbor), **2** sand (Sinai)
- Terrain amp: Nullarbor **0.35**, Sinai **2.0** (dunes)

### Svalbard (view 4)

| Piece | Detail |
|-------|--------|
| Terrain | Style **3** (`terrainSvalbard`), amp **0.62**, multi-octave tussock relief |
| Ground | `uGroundGrain = 3` — patchy snow (~65–75%); cerulean snow shadows vs warm soil |
| Grass palette | `SVALBARD_GRASS_*` in `weather.js` — dark olive-brown tundra |
| Wild tint | `SVALBARD_WILD_TINT` in `speciesLook.js` |
| Cover | `uWildCover = 0.38`, `uWildMode = 1`, `uWildClumpBoost = 2.0` |

Slumps use terrain height + coarse noise — bare snow in hollows, tussocks on peaks.

### Chernobyl (view 6)

| Piece | Detail |
|-------|--------|
| Terrain | Amp **0.4** — flat overgrown plain |
| Grass palette | `CHERNOBYL_GRASS_*` — dark rust-red baseline, grey-pink overcast sky |
| Wild tint | `CHERNOBYL_WILD_TINT` — pushes red, cuts green (not in global `wild`) |
| Patch colours | `CHERNOBYL_PATCH_BROWN` / `CHERNOBYL_PATCH_GREEN` — spatial noise in frag shader mixes rust, chocolate brown, and dark olive-green (green stronger at blade base) |
| Height | `uWildMode = 2`, `uWildHeightScale = 1.52`, `uWildClumpBoost = 2.65` |
| Cover | `uWildCover = 1.0` — dense field, no sparse cull |

Height variance: per-blade draw, three-octave spatial patches, blade jitter. **Asymmetric clumping** — tufts can grow tall but dips are capped so negative `tuftPatch` never zeroes whole neighbourhoods (that caused circular bald spots). Minimum blade height floor: `heightLo + 0.06`.

Radiation sign (above) is separate presentation — no interaction hooks.

---

## Backyard suburban lot (§60)

Plot **0 only**. Reference overlay: lawn + poured pavement (no house). Broom
finish, aggregate speckle, mottling — no expansion-joint grid. Zone-boundary
scored joints only.

**One zone function** — `groundKindAt` in `game/lot.js` (`LOT_GLSL` + `groundKindAtJS`).

| Zone | Layout (defaults) | Look |
|------|-------------------|------|
| Lawn | everything unpaved | **Mown cross-hatch** — see below |
| Driveway | z −72→−48, x −70→25 (off left → apron; not over asphalt) | Poured concrete |
| Sidewalk | x 8→15, parallel to street | Poured concrete |
| Parkway | x 15→25 | **Playable grass buffer** (wider) |
| Kerb | x 25→26 | Concrete lip |
| Road | x 26→70 (past right frame) | Asphalt + gutter seal |
| Apron | polyline (26, −73.4) → (25, −68.6) → (25, −48) | Kerb depressed at the crossing; far corner chamfered |
| Apron wing | (15, −72) → (24, −68.6) | Flare shaded `wingShade` (0.82×) |
| Terrain amp | **0.1** | Nearly flat lawn |

No cross-sidewalk band (that put grass through the driveway). No house prop. Cut/sow/mow/inspector dead on paved cells.

**`roadEdgeX(z)`** is the asphalt's inner edge: the kerb line everywhere, except across the apron where it steps in to `apronX`. Three tunable vertices (panel: *Apron X / far Z / knee Z / near Z*):

- **far** `apronFarZ` — edge leaves the kerb line, starting the chamfer
- **knee** `apronKneeZ` — chamfer reaches `apronX`
- **near** `apronNearZ` — square corner, edge returns to the kerb line

The far **chamfer is load-bearing**: it is what reads on screen as a rotated trapezoid biting the driveway. A square far corner instead projects to a hard step and misses the reference by ~0.25u. Since `apronX` = `vergeMaxX`, the kerb lip vanishes across the crossing — a depressed kerb, so asphalt meets concrete flush.

### Scored joints and the apron wing

Shading only, in the ground fragment shader — `groundKindAt` is untouched, so planting is unaffected. **`visualGroundKind`** wobbles driveway/sidewalk edges (~±0.04 wu) for joints, bevel, ground colour, and grass crop only. `hairline()` divides by the screen-space gradient, so a joint stays ~1.3px at any depth instead of fattening toward the camera. Panel: *Joint ink* / *Wing shade*.

`jointInk` is **0.58, not the traced 0.2**. The reference's lines were drawn on by hand in near-black, which renders as a wireframe over the pour; a saw-cut joint is a shadowed groove, so the ink is lifted until it reads as a gap. The wing's own joint lies inside the wing, so there the two factors compound to ~0.48×.

Joints, all traced off the reference:

- `x = sidewalkMinX` and `x = sidewalkMaxX` — the sidewalk's edges score straight through the driveway crossing
- `z = driveMinZ` and `z = driveMaxZ` — the driveway's edges score through the sidewalk
- `x = roadEdgeX(z)` — paving ↔ asphalt, inked from **both** sides so it stays symmetric
- `x = roadEdgeX(z) − kerbWidth()` — the kerb's inner edge. The kerb keeps its width but rides the road edge, so across the apron the band shears with the chamfer; that shear is the lozenge at the crossing
- `z = wingEdgeZ(x)` — closes the wing

Everything except the asphalt edge is **concrete-only**, or the driveway's edges would run on across the road.

### Poured concrete and asphalt

Ground fragment only — `groundKindAt` untouched. Panel: *Joint ink / Wing shade* under Pavement detail.

**Concrete** (`concretePour`): warm grey-beige mottling; aggregate specks; **broom finish** striations; sparse pits. **Bevel lighting** at scored joints (driveway ↔ sidewalk crossing, sidewalk edges through the strip) and grass-facing perimeter lips — rim catches `uSunDir`, applied after joint ink. Extra **shadow lip** on the grass-facing near driveway edge (`driveMaxZ`), west/east of the walk.

**Edge wobble** (`visualGroundKind`, `LOT_GLSL`): driveway/sidewalk render boundaries wander ~±0.04 wu; `groundKindAt` and planting stay sharp. **`lawnEdgeCull`** hides blades where wobbled pour overlaps lawn cells.

**Asphalt** (`asphaltSurface`): deep matte charcoal seal coat — fine **roller/paver streaks** along Z (same line family as sidewalk broom finish), aggregate grit, broad sealant swirls, faint tire ghosts, kerb contact shadow, dull grazing sheen.

Zone-boundary scored joints (`hairline` + `jointInk`) are the only joint lines.

### Mown cross-hatch lawn

Plot 0's sward is a **kept lawn**, not meadow: cut short, evened out, greener, and
striped by two perpendicular mower passes. All of it rides `uLotActive`, so Wild
stays olive scrub on Nullarbor/Sinai — **never retune `speciesLook.wild` for
this**, that entry is every plot's fallback. Panel: *Mow height / Stripe ± /
Stripe w / Mow lay / Turf lift*.

Bands are defined in **world XZ** (`mowBand` / `mowLayDir` / `mowTone` in
`LOT_GLSL`), so they converge under the locked camera for free — there is no
screen-space term anywhere in this. Shading and posture only; `groundKindAt`
never consults them, so planting is unaffected and there is no JS mirror.

| Piece | Where | Note |
|-------|-------|------|
| Cut to height | `grass.vert` | `mix` to `uMowHeight*(0.74+0.26*heightT)` — **not** a scale on the draw |
| Even sward | `grass.vert` | Wild's clump ×0.1, lean → 0.5 |
| Lay | `grass.vert` | Static world bend, after wind so a gust rides over it |
| Lawn tint | `grass.frag` | `LAWN_MOW_TINT` **replaces** the species tint (mix on `vMowAmt`) |
| Band tone | `grass.frag` | `vMowTone` is per **blade**, so a boundary never halves one |
| Turf lift | ground frag | `uMowTurf` ×2.6 — meadow soil is ~5× darker than the sward |

Three things are load-bearing and each was got wrong first:

- **Band width comes off the NEAR edge, not the field.** This camera sees x ±11
  at the bottom of frame against ±63 at the back. 6.5u (sized off the 127u field)
  gave three alternations up front; 3u gives ~8, fining off with depth.
- **`mowLay` stays under ~0.4.** It reads far stronger than its size suggests,
  because neighbouring bands lean *apart* and open a furrow to the soil. At 0.9
  the lawn went corduroy and the geometry swamped the tone.
- **`mowTone`'s weights are lopsided (0.7 X / 0.3 Z), and that is what makes it a
  hatch.** The Z pass lays blades toward/away from the camera, so it already
  reads as that furrow; the X pass lays them sideways, which barely changes the
  silhouette, so tone is nearly all it has. Even weights give corduroy one way
  and nothing the other.

### Matching the lot to a screenshot

Screenshots are the 16:9 canvas centre-cropped to the window, so `render_x = shot_x + (renderW − shotW)/2`.

| Step | Command |
|------|---------|
| Zones headless (incl. traced-edge regression) | `node scripts/verify-lot-zones.mjs` |
| Live screenshot, UI hidden | `node scripts/shot-lot.mjs out.png 1600 900` |
| Does a render follow the apron? (world units) | `node scripts/verify-apron-match.mjs shot.png` |
| Do a render's joints / wing hit their tones? | `node scripts/verify-joints.mjs shot.png` |
| Read drawn joint lines as world x / z | `node scripts/trace-joints.mjs img.png --scale S --origin X,Y` |
| Stamp the joint model on a screenshot | `node scripts/overlay-joints.mjs shot.png` |
| Rasterise zones through the locked camera | `node scripts/preview-lot-zones.mjs out.png 1087 611` |
| Stamp zone edges on a screenshot | `node scripts/overlay-lot-zones.mjs shot.png preview.png out.png` |
| Read a road edge as world XZ vertices | `node scripts/trace-apron.mjs shot.png` |
| Locate a zoomed crop inside a frame | `node scripts/align-crop.mjs crop.png frame.png` |
| Surface runs / row-by-row edges | `node scripts/lot-image-scan.mjs img.png` |

Measure in **world units, not pixels** — `verify-apron-match.mjs` reports shape error after removing the constant edge-blur bias, so grain and time-of-day don't read as drift. JPEGs need `sips -s format png` first.

Two limits on the image checks, both about the road edge rather than the geometry. `verify-apron-match.mjs` scans **in from the asphalt**: coming the other way it latches onto the kerb's inner joint, one unit short. And it only reads the apron's own span, because at both corners the verge grass abuts the edge and its pale blade-base fringe is neither grass by hue nor road by tone. The exact gate on the polyline is the analytic trace regression in `verify-lot-zones.mjs` §3b/§3c (0.1u / 0.25u).

---

## Rain weather system

`rainT` (0 = dry, 1 = raining) with bilinear lerp across sunny/rain × day/night snapshots. Streaks, canopy tremor, rebound clips, and `rain.mp3` / thunder as in the three modules. See `weather.js` / `rain.js`.

---

## UI (proto)

Hud / shop / research in React. Scene `?dev`: FPS, **Scene** Card (camera + terrain/water + lot, bottom-right). Mode cursors cut/sow on the grass canvas. Backtick (`Hide UI`) hides all game chrome for screenshots.

On the Backyard, Lot zones sit in **collapsed-by-default** groups (`DevGroup`): Street & sidewalk · Driveway · Apron · Pavement detail · Mown lawn. Mono summaries under the groups stay visible without opening anything.

---

## Animation loop (proto rAF)

1. Gust → grass uniforms.
2. Plot TOD/weather sync + transitions; terrain/water uniforms for view; lot uniforms (`uLotActive` on view 0); radiation sign `sync(view)`.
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
- Mow bands sized off the field width, or an even X/Z tone split (see §60 — three alternations up front, corduroy one way and nothing the other).
- Retuning `speciesLook.wild` to green the backyard (Wild is every plot's fallback — it would green Nullarbor and Sinai scrub too).
- Scaling the blade draw for a mow instead of cutting to a height (keeps Wild's 11:1 spread; reads as shorter scrub, not lawn).
- Boosting Chernobyl/Svalbard clump with symmetric `tuftPatch` dips (negative multiplier zeroes whole patches → circular bald spots). Use asymmetric clump or a height floor on view 6.

---

## Not in build / deferred

- `brief-aspect.md` — 16:9 render + 16:10 safe area + Tauri aspect lock (grid pin is the prerequisite).
- Canvas 2D field draw as primary view — retired; `render.js` orphaned.
- Camera intro pan.
