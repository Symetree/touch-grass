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
| `proto/src/three/earthWindow.js` | Tiangong Cupola + three-globe Earth (Blue Marble, clouds, stencil) |
| `proto/src/three/tiangongDeck.js` | Tray-gap deck liner (charcoal ribs + outer tray soil) |
| `proto/src/three/cylBrush.js` | Cylinder mow/sow stroke: shortest-arc U + wrap split |
| `proto/src/game/tiangong.js` | Tray pitch/gap/spin uniforms + GLSL keep |
| `proto/public/assets/earth/` | Blue Marble, topology bump, clouds (offline) |
| `proto/src/three/water.js` | Everglades standing-water mesh (Beer-Lambert + wake + reflection) |
| `proto/src/three/waterMirror.js` | Planar far-LOD grass reflection RT (Everglades) |
| `proto/src/three/radiationSign.js` | Chernobyl-only radiation warning prop (canvas trefoil) |
| `proto/src/game/lot.js` | Backyard mown lawn — `LOT_GLSL`, mow tunables, `uLotActive` gate |
| `proto/scripts/verify-lot-removal.mjs` | Headless checks for §61 lot removal + mow lawn |
| `proto/src/three/mow.js` | Continuous mow HalfFloat ping-pong RT |
| `proto/src/three/field.js` | Maturity DataTexture bridge (12 Hz) |
| `proto/src/three/wheat.js` | Sunwheat instanced culm + hex ear (species 4) |
| `proto/src/three/shaders/wheat.vert.js` / `wheat.frag.js` | Heading grow-in; ear green→gold |
| `proto/src/components/DevCheats.jsx` | `?dev` left cheat panel (TOD freeze, **time scale 0.5–4×**) |
| `proto/src/components/SceneDevPanel.jsx` | `?dev` combined camera + terrain Card |
| `proto/src/components/ClimateStrip.jsx` | Shared climate icon+label strip (PlotRow + SeedPicker) |
| `proto/scripts/verify-pinned-grid.mjs` | Grid pin / economy invariance checks |
| `proto/scripts/verify-climate-strip.mjs` | Plot climate readout labels + icon keys vs brief table |
| `proto/scripts/shot-ground-water-define.mjs` | Ground-water `#define` identity harness (`before` / `after` / `recheck` / `bench`) |
| `proto/scripts/shot-clover-geometry.mjs` | Clover geo before/after stills + `cloverMs` bench |
| `.cursor/design.md` | Colour values, TOD targets, geometry |
| `.cursor/context.md` | This file |
| `.cursor/brief-grid.md` | Pin-grid brief (landed) |
| `.cursor/brief-water-swap.md` | Everglades water + Normandy terrain gates (landed) |
| `.cursor/brief-ground-shader-perf.md` | Ground-frag register pressure; dry-plot compile-out then water-mesh split (landed) |
| `.cursor/brief-water-mesh-split.md` | Everglades water on its own mesh (landed) |
| `.cursor/brief-plot-climate-readout.md` | Plot climate labels + icons in PlotRow (landed) |
| `.cursor/brief-tiangong-cylinder.md` | View-7 cylindrical lab (landed) |
| `.cursor/brief-tiangong-window.md` | Earth through end window via three-globe (landed) |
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
**No loading overlay** — proto jumps straight into the scene (no 2 s headphones bar / fade). Legacy `index.html` still has its own loader.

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
- **Sunwheat** (`head: 1`): gold table tint mixed by `vEar` (`smoothstep(0.48, 0.88, growth)`). Young blades keep **28%** of that gold so an immature stand reads yellow-green, not Fescue.

---

## Sunwheat (species 4)

Home plot **Normandy** (view 1). `growsBy: 'day'`. Pattern matches clover: **shared grass ribbon** for the sward, **separate `InstancedMesh`** for the plant (`wheat.js`). Shader culls to species 4; shares `grassMaterial.uniforms`.

| Piece | Where | Note |
|-------|--------|------|
| Sward | grass ribbon | `heightLo/Hi` 0.58–1.72, lean 0.40, gold `tintMul/Add` in `speciesLook.js` |
| Culm + ear | `wheat.js` | Thin ochre stalk + **two crossed hex quads** (~12 verts). Zigzag is a painted two-rank, not geo. No awns. `WHEAT_PLANT_H = 2.42`, `WHEAT_PER_WU2 = 1.5` |
| Heading | `wheat.vert` | Ear grows from the stem tip over maturity **0.28–0.68** (no `step()` pop). Culm rises with the first notch of heading. Hidden on Tiangong (`uCylRadius`) |
| Ear colour | `wheat.frag` | **Green → gold** (`vRipe` 0.42–0.90). Young ear uses blade mid/tip (same 28% gold floor), not ochre straw |
| Cut clips | `clips.js` | ~1/3 hex ears + ochre stems. Species 4. |

Growth-stage preview: `proto/blade-shapes.html` habit `wheat` (hex head, earlier gate). Barley / Stalwart stay on the cereal ear/awn path.

**Do not** retune `speciesLook.wild` for this. **Do not** collapse the sunwheat ribbon to height 0 (young/cut still needs the sward).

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
- **Plot swap snaps** weather + TOD + twilight instantly (`snapToPlot`); same-plot clock changes still ease rain/TOD/dawn/dusk.
- TOD / rain transitions (same plot) lerp grass palette, haze, sun, sky, ground.
- Dawn / dusk sun heading swings east→west (`uSunDir` + `uSunElev`) so dune faces flip which side is lit.
- Dawn reads as sunrise (cool residual sky + peach-gold haze, slightly darker). Dusk is warm sunset with a purple cast (also slightly darker). Terrestrial night is brighter blue; **Sinai night is its own dark moonlit blue** (see Sinai section). **Tiangong night stays its own dark lab palette** (`TIANGONG_GRASS_NIGHT` + black void), slightly lifted for readable crop/deck.
- `?dev` Dawn/Dusk presets sit on the **day** side of the twilight window so `todT` stays day-bright (landing on `daylight` / `1−tw` used to snap night soil).
- Grass blade lighting (`grass.frag`): `uLightMin + (1 − uLightMin) * max(sunDot, 0)` — `uLightMin` is a hard ambient floor. Signed `sunDot` used to pull below the floor and flash blades black mid dusk↔day while the sun swung.
- Palette pitfall: `uBaseColor` / mid / tips are **Vector3**. Never `Vector3.lerp(Color)` — that writes NaN → pitch-black blades. Lerp via a `Color` temp (`_wFinal`) then `.set(r,g,b)` (Nullarbor/Sinai night washes).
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
- **Land shape** (`terrainEverglades`): baked `uBedMap` (192² float R, 1 texel/sample) + procedural fallback (2 lite-noise taps). Ground flat N + `vBed` varying (frag does not re-noise). Organic warp/meander — not stacked sines.
- **Day palette** (`EVERGLADES_WATER_DAY`): sapphire deep body + clear cerulean sky-in-water (aerial marsh refs); warm marl bed at the grass lip. TOD bridges dawn·dusk·night like Nullarbor soil; rain day stays cooler/greyer.
- Ground water: flat open-water normals (wakes/shore only — ambient ripple/noise normals quilted a diamond lattice); optical depth crushed mid-channel so Beer-Lambert does not paint bathymetry cells; night sparse hash star glints (`uStarReflect`, floored Fresnel weight).
- **Planar reflection** (`waterMirror.js`): full-res RT; hard UV/luma `step`; near field lifts Fg (floor ~0.48) + darker `uReflectDarken` 0.09 so close-up shore streaks read. **Never `.copy()` into grass `projectionMatrix`**. Mirror pass draws **far + veryFar grass only** — clover (~3.7 ms) and `grassNear` stay off `REFLECTION_LAYER`; neither is visibly missed in the water (clover reads as lawn; near-blade detail crawls on ripples). Step-1 scissor is a no-op at the locked camera (coverage 1.0).
- Canopy shade on dry bank / shallow lip.
- Defaults (dev-tunable via Scene panel): Amp **0.8**, Water **0.03**, Depth **2**.
- **Own mesh.** Standing water is `water.js` — a flat plane at `Y = uWaterLevel`, CustomBlending (not `transparent`, so it sorts under grass). Ground keeps a ~15-line bank darken (`dryShade` / `wetLip`). `GROUND_STANDING_WATER` stays 0 on every plot.

### Cursor over water

`waterDepthJS(...) > 0.008` → `cursorOnWater`:

| Behaviour | Rule |
|-----------|------|
| Cut / sow / mow scar | No-op |
| Grass rustle + cut-drag | Muted |
| Cell inspector | Hidden — `setHoverUV(null)`; `inspect()` uses **hoverUV only** (no `cellAtScreen` fallback) |
| Wake | Up to 6 expanding circular crest centers (`uWakeCenters`) — same dashed language as shoreline, not a solid trail blob |
| Splash | Light clip flecks while moving (`spawnSplash`) |
| Rain | Dense procedural rings on open water (`uRainT` / `rainHash`). Droplets spawn at those cell centers when a ring is born (`syncRippleSplashes`). Canopy rebound stays on dry grass. |

---

## Chernobyl radiation sign

Plot-dressing prop — **view index 6 only** (`radiationSign.js`, wired from `index.js`).

- Mustard triangle + ISO trefoil (60° annular blades, central disc) on a canvas texture; square plane + alpha (no triangle UV warp).
- Post matches sign yellow (`#c9a832`). Unlit `MeshBasicMaterial` — `sync(view, weather)` multiplies post + map by TOD (peach dawn, sunset dusk, dim navy night).
- Placement: mid-X, nearer third of the field (`depthT ≈ 0.72`); Y from `terrainHeightJS`.
- Visibility gated to view 6; no economy / interaction hooks.

---

## Plot-local fireflies

Derived from climate axes in `plots.js` (`fireflyHabitat`), not a per-plot table.
`index.js` consumes it; `fireflies.js` only takes an active count (buffers stay at
`FF_PERM` / `FF_TEMP` / `FF_GLOW`).

    warmth   : temp −1 → 0    temp 0 → 0.7    temp +1 → 1
    moisture : water −1 → 0   water 0 → 0.8   water +1 → 1
    shelter  : wind +1 → 0.2  wind 0 → 1      wind −1 → 1
    chance   = warmth × moisture × shelter
    density  = chance²  (Everglades 1.0 swarm; temperate handful; Nullarbor specks)

| Plot | chance | notes |
|------|--------|--------|
| Everglades | 1.00 | every clear night, full count |
| Backyard / Normandy / Chernobyl | 0.56 | some nights, sparse |
| Nullarbor | 0.16 | rare |
| Sinai / Svalbard | 0.00 | never |
| Tiangong | 0.00 | `p.airless`, same never-spawn gate |

Night roll is deterministic (`plot.key` + `floor(t / cycleSec)`). Rain/storm fade them (`rainT > 0.5`). Chance-0 nights snap `fireflyFadeT` to 0 and skip sim — not mesh-hidden.

---

## Plot climate readout

Labels + icons — climate is authored and static (`axisPos` reads `PLOTS`, nothing writes it).
`climateStrip(p)` in `plots.js` returns `{ axis, label, value, icon }[]` in `AXIS_KEYS`
order (`icon` is a lucide export *name*, not a component — `plots.js` must not import lucide).
The same helper describes a **species** (`climateStrip(sp)`): empty climate is Temperate.
`ClimateStrip.jsx` maps names → glyphs. Plot dropdown: list is icon+text, trigger is icons only.
Seed picker shows those traits instead of a "thrives here" fit line (sort is still by fit).
Mild (all `|v| < 0.25`) is **"Temperate"** (`Thermometer`). Poles that don't name the quality
(`Low` / `High`) append the axis (`Low gravity`). Unowned preview rows show the full strip.

Sky rule: weather icons contain a cloud or sun; climate never uses a standalone cloud/sun/`Snowflake`
(`Snowflake` is already the cold-weather glyph). Cold → `ThermometerSnowflake`, Waterlogged → `Droplets`
(not `Waves` — `ZodiacAquarius` already owns the wavy-line shape for Barren). Colour tints icon and
label to the pole (Hot orange, Cold indigo, Rich lime, Waterlogged sky, Arid sand, Barren ochre,
Windswept cyan, Irradiated yellow, Low gravity violet, Temperate teal); the · stays muted.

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
| **0** | Default, Sinai | Sparse scrub via `uWildCover` (< 1) |
| **1** | Svalbard (view **4**) | Coarse tussock slumps on terrain peaks; ~42% cover |
| **2** | Chernobyl (view **6**) | Full overgrown sward — height variance, no sparse cull |
| **3** | Nullarbor (view **3**) | Coarse bluebush hummocks, bare red earth between; ~36% cover |

### Nullarbor / Sinai

- `uWildCover`: Nullarbor **0.36**, Sinai **0.08**
- `uGroundGrain`: **1** ochre soil (Nullarbor), **2** sand (Sinai)
- Terrain amp: Nullarbor **0.18**, Sinai **2.6** (transverse dunes)
- Nullarbor scrub: `NULLARBOR_SCRUB_*` sky/haze/blade palette + `NULLARBOR_WILD_TINT` (olive-sage mul, not grey-even); height ×0.78, clump ×2.1; mode **3** hummocks; cream flecks + soft sun in ground grain. Day haze is dusty olive (not pale taupe); far LOD pulls toward mid body so distant hummocks don't bleach.
- Nullarbor TOD (`weather.js` + ground grain in `scene.js`):
  - Soil/sky/haze bridges: peach dawn / amber dusk / moonlit navy (`NULLARBOR_SOIL_*`, `NULLARBOR_*_SKY/HAZE`)
  - Scrub tracks TOD: day sage → tint-compensated dawn/dusk tip cast (`NULLARBOR_SCRUB_DAWN/DUSK`) → readable periwinkle night (`NULLARBOR_SCRUB_NIGHT` + soft `NULLARBOR_GRASS_NIGHT` wash)
  - Day: high overhead sun (short scrub shadows). Dawn/dusk: lower elev + E/W lean. Night: soft lateral moonlight, high `lightMin`
  - Ground grain gets Sinai-style warm/cool TOD cast (not day-only wrap)
  - Night wash must lerp Vector3←Color via `_wFinal` (see TOD pitfall above)

### Sinai dunes (view **5**, style **2**)

- Height: `terrainSinai` — wind-frame `duneAsym` (long soft stoss / milder lee), sine crest meander + light noise drift, soft-max nested secondary. GLSL + `terrainSinaiShapeJS` stay mirrored.
- Normals: finite-diff / shared-center `terrainSinaiBedNormal` on the ground vertex path; near-field sand lighting uses one per-pixel normal (far uses vertex N).
- Ground mesh: **256×256** (was 512 — too expensive with Sinai noise). Sand grain + lighting share one normal; height function trimmed to fewer `valueNoise` taps. Sand albedo uses fine tonal grain only (large-scale macro blotches read as blurry dark spots).
- TOD soil/sky: `SINAI_SOIL_*` + `SINAI_*_SKY` / `HAZE` in `weather.js` (plot-only bridges). Day golden honey; dawn peach-gold / cool-blue bowls; dusk gold / steel-blue bowls; night near-black navy bowls + pale lavender-blue crests.
- TOD lighting (`scene.js` sand block): day = hard N·L + hot lit / cool lee, lateral + lower sun. Dawn/dusk = soft wrap (east/west + low elev); sunrise peach lit + residual-night blue lee; sunset orange lit + steel-indigo lee. Night = soft moonlight wrap, lavender lit faces, near-black navy lees, quieter grain in bowls; darker `lightMin` + `SINAI_GRASS_NIGHT` scrub.
- Further cheap wins (not landed): bake height+normal texture; pre-cull grass instances to Wild cover.

### Svalbard (view 4)

| Piece | Detail |
|-------|--------|
| Terrain | Style **3** (`terrainSvalbard`), amp **0.85** — soft 3-octave rolls (mid breaks shade pools) |
| Ground | `uGroundGrain = 3` — full snow; dawn peach / softer dusk peach lit + luminous periwinkle lee; Sinai-blue night |
| Grass palette | `SVALBARD_GRASS_*` in `weather.js` — dark olive-brown tundra |
| Wild tint | `SVALBARD_WILD_TINT` in `speciesLook.js` |
| Cover | `uWildCover = 0.42`, `uWildMode = 1`, `uWildClumpBoost = 2.0` |

Slumps use terrain height + coarse clump noise — grass on rolls, open snow between.

### Chernobyl (view 6)

| Piece | Detail |
|-------|--------|
| Terrain | Amp **0.4** — flat overgrown plain |
| Grass palette | `CHERNOBYL_GRASS_*` — brighter rust day; cooler peach dawn (low `lightMin`); sunset-orange / violet dusk; blue night (`weather.js`) |
| Wild tint | `CHERNOBYL_WILD_TINT` — pushes red, cuts green (not in global `wild`) |
| Patch colours | `CHERNOBYL_PATCH_BROWN` / `CHERNOBYL_PATCH_GREEN` — spatial noise in frag shader mixes rust, chocolate brown, and dark olive-green (green stronger at blade base) |
| Height | `uWildMode = 2`, `uWildHeightScale = 1.52`, `uWildClumpBoost = 2.65` |
| Cover | `uWildCover = 1.0` — dense field, no sparse cull |

Height variance: per-blade draw, three-octave spatial patches, blade jitter. **Asymmetric clumping** — tufts can grow tall but dips are capped so negative `tuftPatch` never zeroes whole neighbourhoods (that caused circular bald spots). Minimum blade height floor: `heightLo + 0.06`.

Radiation sign (above) is separate presentation — no interaction hooks.

---

## Backyard mown lawn (§61)

Plot **0 only**. Full **134×75** field — no sidewalk, road, driveway, or paved
zones. The suburban lot (§60) was removed; the **mown cross-hatch** is the plot's
whole identity.

**`game/lot.js`** — mow tunables + `LOT_GLSL` (`mowBand` / `mowLayDir` / `mowTone`).
`uLotActive` gates the look to view 0; views 1–7 hold it at 0.

| Piece | Where | Note |
|-------|-------|------|
| Cut to height | `grass.vert` | `mix` to `uMowHeight*(0.74+0.26*heightT)` |
| Even sward | `grass.vert` | Wild clump ×0.1, lean → 0.5 |
| Lay | `grass.vert` | Static world bend after wind |
| Lawn tint | `grass.frag` | `LAWN_MOW_TINT` replaces species tint |
| Band tone | `grass.frag` | `vMowTone` per blade |
| Turf lift | ground frag | `uMowTurf` **1.25** × `mowTone(p)` — darker soil under the sward |
| Cursor hover | `grass.vert` / `grass.frag` | Trail push × `bladeHeight` × `uMowTrailScale` (0.5 on plot 0); bent-colour mix depth-weighted — lighter near camera, darker far so stroke reads through haze |

Panel (*Scene* dev, Backyard): *Mow height / Stripe ± / Stripe w (~4.5u) / Mow lay / Turf lift*.

Playable cells on plot 0 = **10,050** (full grid; machine pads only dock cells).

Verify: `node scripts/verify-pinned-grid.mjs` · `node scripts/verify-lot-removal.mjs` (dev server on `:5173` for screenshots).

---

## Rain weather system

`rainT` (0 = dry, 1 = raining) with bilinear lerp across sunny/rain × day/night snapshots. Streaks, canopy tremor, rebound clips, and `rain.mp3` / thunder as in the three modules. See `weather.js` / `rain.js`.

**Everglades rain-on-water** — dense procedural rings stay in the ground water shader (`uRainT`, `rainHash`). Droplets hop at those cell centers when a ring is born (`rain.js` `syncRippleSplashes` → `spawnRainSplash`). Canopy rebound stays on dry grass. Do not drive the rings from a small CPU hit buffer — that thins the field.

---

## UI (proto)

Hud / shop / research in React. Plot switcher is a **top-center flag + location dropdown** (shared `PANEL` / `CHROME_TRIGGER` in `lib/chrome.js`). SkyChip always reserves TOD + weather columns so Day stays aligned; airless (`weather === 'none'`) reads **No weather** with `CloudOff`, not a missing chip and not Clear. Seed picker lists climate traits (`climateStrip` on the species, same glyphs as PlotRow) instead of a "thrives here" fit line; sort is still by fit. Name row holds coins / grow / seed in fixed columns so values align; traits sit on the line below. Bottom ModeBar is a two-row pill: coins over four cells (cut · sow · armed seed · shop). Seed chip is always visible; opening it switches to sow. Seed tip + 1–9 `armSeedNth` removed. Dialog header peers **Shop | Research** (`E` / `R`). **Wheel still switches plots** (ignores shop/menus); rail UI removed. Scene `?dev`: FPS, **Scene** Card; left **Dev** cheats freeze TOD/weather and scale sim time **0.5–4×** (`setTimeScale`, not persisted). Mode cursors cut/sow on the grass canvas. Backtick (`Hide UI`) hides all game chrome for screenshots.

---

## Tiangong (view 7) — orbital grass lab

Cylindrical module: grass on the inner wall in tray patches, charcoal deck in the gaps, dark tray soil under beds (full tube), Cupola-style end window looking at Earth.

| | Default |
|---|--------|
| Cylinder R / axis Y / open Z | **15** / **13** / **−48** |
| FOV | **35** (pose locked; FOV-only override) |
| Earth Z / R / Off X / Off Y | **−71** / **30** / **9** / **−37** |
| Earth spin | **0.0004** rad/frame (`earthState.spin`) |

**Earth** (`earthWindow.js` + `proto/public/assets/earth/`) — `three-globe` Object3D, stencil-clipped to the Cupola aperture. Fresnel glass pane (`depthTest` off, aperture stencil): perspective-correct strip ghosts via reflection-ray ∩ cylinder (same rib/length/pulse as deck; tracks `uCylSpin`), plus Earth limb/city tint. `syncGlassStrips(stripAnim)` after `updateStripAnim`.

| | |
|---|---|
| Terrain | **clouds example**: Phong Blue Marble + topology bump. **day-night-cycle**: mix `earth-night.jpg` over the lit day by sun (`smoothstep(-0.1,0.1)`), city lights from the night map. |
| Sun | Geographic sun → world dir for night-mix + Phong lights. `DirectionalLight` target = globeRoot origin. Earth mesh **−π/2 Y**; clouds parented to that mesh. |
| Clouds | `MeshPhongMaterial` + `clouds.png` ([globe.gl/clouds](https://github.com/vasturiano/globe.gl/tree/master/example/clouds)); night hemisphere dimmed with the same sun. Alt **0.004**, drift **−0.006** deg/frame. |
| Cycle pace | **3** sun cycles per orbit (visual; not true ISS insolation). |
| Limb / space | Soft sky-blue atmosphere; starfield + dark plate behind Earth. |

**Lighting** — cool Earthshine near `openZ` on grass (`uEarthDayFacing`), deck, Cupola metals, tray soil. `dayFacing` = illuminated fraction of the porthole-facing disc (aperture→globe, biased to match the marble), majority-gated so the lab trails the framed day/night. Tiangong grass TOD tracks that factor (not plot `isDay`). Night floors stay dark vs terrestrial blue night, but slightly lifted so crop/deck remain readable; strip lights stay the key sources. Day strip pulse breathes; length extend/shrink is steady (no blink).

**Deck ribs** (`tiangongDeck.js`) — Cupola metal map×tint + tonemap/colorspace chunks. Lip rivets (world-meter radius via halfRib; quiet gunmetal + soft strip spill) + A×Z joint plates with corner bolts keyed off pre-recess metal. **14** vertical ribs (`pitchX = 2πR/14`); every rib lit (unlit skip-ribs removed → ~2× grass beds). Continuous strip core/glow (no on-core intensity dip). Narrow gaps (`gapX` 0.45, pad 0.16). Porthole materials unchanged.

**Tray soil** — ground mesh is trough-only (`terrainCylinder`); wall/ceiling beds get an opaque soil shell at **`1.003·R`** (just outside grass feet at `R`) so cut stubs stay in front of the dirt. Rib shell stays **`0.988·R`** for the Cupola junction. Charcoal-brown floors with a slight Earthshine lift; night crush `× mix(0.28, 0.72, dayFacing)`. Trough `uGroundNear/Far` in `index.js` match the same dark grade.

**Lab crop** — Tiangong-only natural green by day; cooler/darker blue-green under night Earthshine (`TIANGONG_GRASS_NIGHT` + frag winLit). Height/lean compressed for even trays. Kajiya-Kay strip spill on blades (`STRIP_LIGHT_GLSL`).

**Vacuum physics** — no ambient/gust sway (`uAmbientStrength` 0 + shader hard-gate; idle `ambientX` no longer leaks at strength 0). Fireflies never appear: `p.airless` yields chance 0 (`fireflyHabitat`), same never-fade-in/spawn gate as Sinai / empty nights — not a second view-7 mechanism. Cut clips use micro-g (~6% gravity, long linger, low drag). Clip floor is per-spawn (tube trough is below y=0 — a hard floor at 0 killed middle-screen bursts). Coin motes (`core.js` / HUD overlay) also low-g: ~3s life, brief soft pop, long free-float like clips, then ease-in accelerate to the HUD chip.

**Cursor / trail** — tube UV is rest **θ / 2π** (arc length), matching grass `fieldUV` — not `R·sin(θ)` (that crushed wall brush size and left the trough particle-starved). Each frame after `uCylSpin`, `refreshCylTrailUV()` re-derives UV; spin-only drift syncs `prevMowUV` so holding still point-stamps instead of stroking a long arc. Mow/sow/brush strokes use **shortest-arc U** (`cylBrush.js`) and split at the 0/1 seam — a linear lerp across the wrap was cutting the entire ring. Cut clips spawn at the ray hit.

**Dev (Lab · cylinder)** — cyl R / axis Y / open Z / tube spin / trays / Earth Z·R·Off X·Y / **E.spin**.

Do **not** mount `globe.gl`'s own renderer. Do **not** set atmosphere `hollowRadius` without × scale (halo vanishes). Three.js enables stencil test only when `material.stencilWrite === true`.

---

## Animation loop (proto rAF)

1. Gust → grass uniforms.
2. Plot TOD/weather sync + transitions (firefly tonight-gate first so snap/fade match this frame); terrain/water uniforms for view; lot uniforms (`uLotActive` on view 0); radiation sign `sync(view, weather)` / earth window / Tiangong deck `sync(view)`.
3. After `uCylSpin`: `refreshCylTrailUV()` → trail + mow update; machine markers; consume mow stamps; pointer brush → core (gated by water).
4. Water wake seeds + splash; rain-on-water ripple births (`syncRippleSplashes`); field texture fill (throttled); clips; fireflies; rain/snow.
5. Planar mirror pass (if water on) → main render.

Sim steps on a **wall-clock interval** (`App.jsx`, ~40 ms) so machines keep running in a background tab; rAF is render + input only. `?dev` **time scale** (0.5–4×) advances virtual `now` and machine `dt`; wind / rAF stay 1×. Not saved.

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
| Reflection cull | `uReflectReach` early-out in grass vert (~⅓ do real work) |
| Reflection LOD | Clover + `grassNear` off `REFLECTION_LAYER`; far/veryFar only |
| Clover geo | 20 verts/instance (ellipse-quad leaflets + 1-seg stem); `DoubleSide` (flat cards; FrontSide culled them) |
| Everglades bed bake | `uBedMap` 192² — 1 texel vs multi-tap procedural noise on ground/grass |
| Everglades water mesh | Own material in `water.js` — ground no longer compiles the 227-line water block |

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
- Mow bands sized off the field width, or an even X/Z tone split (see §61 — three alternations up front, corduroy one way and nothing the other).
- Retuning `speciesLook.wild` to green the backyard (Wild is every plot's fallback — it would green Nullarbor and Sinai scrub too).
- Scaling the blade draw for a mow instead of cutting to a height (keeps Wild's 11:1 spread; reads as shorter scrub, not lawn).
- Boosting Chernobyl/Svalbard clump with symmetric `tuftPatch` dips (negative multiplier zeroes whole patches → circular bald spots). Use asymmetric clump or a height floor on view 6.
- Mounting `globe.gl`'s own canvas/renderer inside Tiangong (fights locked camera + shared depth). Use `three-globe` as an Object3D.
- Atmosphere `hollowRadius` left at unscaled 100 while the globe Object3D is scaled (angular discard eats the limb glow).
- Stencil Equal on Earth materials with `stencilWrite: false` (Three.js never enables `GL_STENCIL_TEST`).
- Radial stroke scratches on the Cupola metal canvas map (read as spokes around the porthole; refs don't have them).
- Lighting clouds in a different object frame than the earth mesh (three-globe mesh is −π/2 Y) — reads as two terminators. Parent clouds to the earth mesh; one world-space sun.
- Globe `DirectionalLight` left with default target at world (0,0,0) while `globeRoot` is offset — Phong cloud rays diverge from the marble `sunDirection` (~40°). Parent `sun.target` under `globeRoot` and convert world sun → local before setting `sun.position`.
- High globe ambient (~0.5) — re-lights Phong clouds over the night hemisphere (day clouds on city lights).
- `fract()` on cloud UVs for drift (mipmap streak on the wrap). Offset + `RepeatWrapping` only.
- Stacked orange terminator lobes / glow on marble+clouds (harsh streak + double edge). One wide phase + soft peach dusk.
- Keying city-light boost on warmth (`r−b`) — night-map cities are cool gray; use luma and reject blue wash.
- Hiding fireflies with `mesh.visible = false` on Tiangong — gate fade/sim so they never appear instead.
- Driving Everglades rain rings from a small CPU hit list (`uRainHits`) so droplets and ripples share slots — thins the marsh to a handful of circles. Keep dense `rainHash` rings; spawn droplets at ring birth instead.
- Sculpting a wheat ear on the shared 8-vert grass ribbon (does not read). A 5×-wide tip looked like flowers; side-flaring awns read as stars from the locked camera; per-kernel teardrop geo (60–168 verts) was too expensive. Ear is `wheat.js` (hex + painted zigzag).
- Young sunwheat ears mixed from ochre straw (`straw * 0.90`) — reads dark orange before gold. Ear goes blade-green → husk gold.
- Heading with `step(0.04, headAmt)` — ear pops on at nearly full size. Grow the hex from the stem tip over 0.28–0.68.
- Leaving the Everglades water block in `groundFragShader`. The block's *presence* inflates register allocation (~20 ms) even when `uWaterLevel = 0`. Water is a separate mesh (`water.js`); ground keeps only bank darken.
- `transparent: true` on the water mesh — Three.js draws all transparents after opaque grass, so water would cover blades. Use CustomBlending with `transparent: false` and renderOrder between ground and grass.
- Baking `valueNoise` into a texture to speed the ground frag — those taps sit inside `uLotActive` / `uWaterLevel`; toggling both off saves **0.4 ms**. The cost is the water block existing.
- Trusting `gpuMs` from `devPanels.js` (`EXT_disjoint_timer_query_webgl2` returns a frozen constant). Use the `readPixels` bench in `brief-ground-shader-perf.md`. If puppeteer reports SwiftShader, shots are valid for identity only.

---

## Not in build / deferred

- `brief-aspect.md` — 16:9 render + 16:10 safe area + Tauri aspect lock (grid pin is the prerequisite).
- Canvas 2D field draw as primary view — retired; `render.js` orphaned.
- Camera intro pan.
