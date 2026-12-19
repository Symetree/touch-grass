# Cursor brief — Step 0: make the Three.js toy a module of the React app

**Scope: plumbing only. No behaviour changes, no visual changes, no number changes.**
If the result looks even slightly different from `index.html` today, something is wrong.

---

## What these two things are

| | |
|---|---|
| `index.html` | 142 KB single file. The original WebGL toy — Three.js from esm.sh, 295k instanced grass blades in three distance tiers, custom vertex + fragment shaders, ping-pong render targets for the cursor trail and the mow state, four weather palettes, day/night, rain, fireflies. **This is the product.** Its look and feel are the asset. |
| `proto/` | Vite + React + Tailwind + shadcn. A working prototype of the whole game economy — 18 species, 8 plots, machines, mastery, save/load. Its renderer (`src/game/render.js`) is a deliberately lo-fi 2D canvas built for measurement, and is being deleted later. |

The end goal is that `proto/` keeps the economy and the React UI, and the Three.js
scene replaces the 2D canvas. **This brief is only the first step of that**: get the
scene running as a module inside the Vite app, unchanged.

---

## The task

### 1. Three.js becomes a real dependency

Remove the esm.sh import. `npm i three` in `proto/`, import normally. Pin the version
to whatever esm.sh was resolving so the behaviour is identical.

### 2. Split `index.html` into ES modules under `proto/src/three/`

Suggested split — adjust if the code disagrees, but keep the seams roughly here:

```
proto/src/three/
  index.js        createScene(canvas) → { mount, resize, dispose, uniforms, tick }
  scene.js        renderer, camera, lights, the ground plane
  grass.js        the three instanced tiers, buildGrassGeometry, populateGrassMesh,
                  field bounds, the bounding-sphere helpers
  shaders/
    grass.vert.js   the vertex shader string, unchanged
    grass.frag.js   the fragment shader string, unchanged
    trail.js        trail + mow shader strings
  trail.js        the ping-pong render targets, renderTrailPass, renderMowPass
  weather.js      SUNNY_DAY / SUNNY_NIGHT / RAIN_DAY / RAIN_NIGHT and applyWeather
  rain.js         rain streaks
  fireflies.js    firefly points + glow
  input.js        pointer → cursorTrailUV plumbing
```

### 3. Mount it as a React component

A `<GrassCanvas />` that creates the scene on mount, drives it from the existing
`requestAnimationFrame` loop in `App.jsx`, and disposes cleanly on unmount. React
StrictMode double-mounts in dev — make sure `dispose()` actually tears down the
renderer and the render targets, or you will leak a WebGL context on every reload.

For this step the scene can render standalone; it does **not** need to read game
state yet. That is step 1 and it is not in this brief.

---

## Everything else in the file — the default is MOVE, not drop

The module list above covers the render path only. That was an omission, not a
statement that the rest is out of scope. **The governing rule for step 0: nothing
in `index.html` is dropped, deleted or rewritten.** If you find something the list
does not name, move it to the nearest sensible module and say so in your summary.

### Audio (~550 lines) — move it. It is product.

`audio.js`. This is not scaffolding — §1 of the design log names "ASMR snips" as
part of what makes the toy work, and §6.3 plans a per-biome audio bed. Move the
Web Audio graph, the gain nodes and the `MediaElementSource` unchanged, and keep
it triggered exactly where it is triggered now.

**Assets move to `proto/public/audio/`** — `day.mp3`, `night.mp3`, `rain.mp3`,
`thunder.mp3` currently live in `/audio/` at the repo root.

⚠️ **The paths are inconsistent and one of them will break.** Some are absolute
(`fetch('/audio/day.mp3')`), one is relative (`new Audio('audio/rain.mp3')`).
Under Vite the relative one resolves against the current route and 404s the
moment the app is not at `/`. **Normalise every audio path to absolute `/audio/…`.**
This is the one place in step 0 where you are allowed to change a line rather than
move it — note it in the summary.

Rewiring cut-snips to fire from `core.harvest()` rather than from the renderer is
step 1 and later. Do not start it.

### Custom SVG cursor — move it, but leave it UNMOUNTED

`cursor.js`, exporting a `createCursor()` that nothing calls yet.

**There are now two cursor systems.** `index.html` has a DOM overlay
(`#custom-cursor`, `assets/Hand32.svg`, `assets/Sci32.svg`); `proto/src/App.jsx`
uses CSS classes (`cursor-cell` / `cursor-crosshair`). Running both gives you two
cursors on screen. Which one wins is a design decision, not plumbing, so it is
step 5 — **leave proto's active and index.html's dormant.**

For context, the log expects index.html's to win eventually: §4.5 says a third
sowing cursor "slots straight into the existing custom-cursor system." Do not act
on that now.

**Assets move to `proto/public/assets/`.**

### Time-of-day and weather toggles — move, but put them behind `?dev`

In the merged game these are **not player-controllable**. Time of day comes from
each plot's own clock (`plotPhase`) and weather from `plotWeather`, both derived
from wall time in `core.js`. The toggles survive as *test affordances* only —
flipping palettes by hand is genuinely useful — so gate them with the existing
`?dev` check rather than shipping them as UI.

The info button goes with them for now.

### Loading overlay — keep it as it is. It is designed behaviour.

§9: *"the field renders immediately with the title and a Play prompt over the top,
fading on first input."* That is the intended front door, not a placeholder. Move
it unchanged. It becomes a React component in step 5, when React owns the DOM.

### Dev panels (`?dev`) — keep them, gated

Worth pre-empting a misreading: §31.2 of the log **deleted** the prototype's dev
panel, with the line *"a dev affordance kept just in case is how a prototype
accumulates two of everything."* That deletion was about **economy** dials that
headless measurement had replaced. `index.html`'s panel tunes **render** things —
fps, frame timing, camera, firefly counts — which nothing replaces, and §8's
thermal budget makes perf profiling load-bearing rather than optional. Different
thing. Keep it.

⚠️ `const devMode = window.location.search.includes('dev')` is a substring test,
not a query-param parse, so any URL containing "dev" anywhere in its query string
turns it on. **Preserve the behaviour** — do not fix it in step 0 — but note it.

---

## Hard constraints

**The camera pose is non-negotiable.** Position `(0, 18, 4)`, look-at `(0, 1, -29)`,
FOV `35`. The design doc calls this the single most protected thing in the project —
the framing is what makes individual blades legible, and it is the asset. Do not
adjust it, do not "improve" it, do not let a resize handler drift it.

**Change no constants.** Blade counts, tier distributions, wind strengths, gust
timing, palette RGB values, decay rates, `NEAR_SEGS`, field bounds — every number
moves across unchanged. If a number looks wrong to you, leave it and say so in the
summary rather than fixing it.

**Keep every comment.** The comments in the shaders and the weather code record why
things are the way they are. They move with the code verbatim.

**Do not touch `proto/src/game/*.js`.** That is the game core — species, plots,
mastery, config, and `core.js` itself. It is the source of truth for all game state
and it must remain importable under plain Node with no DOM, because the whole
economy is verified headlessly. Nothing in this step needs it. Do not import it from
the renderer, and do not move any logic into the render layer.

**Do not delete `src/game/render.js` or the 2D canvas yet.** They stay until step 1
proves the new path works.

---

## Known landmines

- `grassMaterial.side` is `FrontSide` on all three tiers and is **committed, not a
  working-tree change** — an earlier version of this brief said otherwise and was
  wrong. `.cursor/context.md` still lists `grassNear` as `DoubleSide` and records
  the `FrontSide` change as reverted for visible culling artefacts. **Preserve
  whatever the file does** — see §55.3.
- `fieldMinX/MaxX/MinZ/MaxZ` are computed once at init and feed the grass, trail and
  mow UVs via `uFieldMinX/Z` and `uFieldInvW/D`. They stay global for now. Making
  them per-plot is step 4.
- The trail and mow render targets ping-pong. Make sure the swap survives the module
  split — a stale reference here produces a trail that works for one frame.
- `clock.getDelta()` is clamped with `Math.min(delta, 0.05)`. Keep the clamp.

---

## How to verify

1. `cd proto && npm run dev` — the scene renders inside the React app.
2. **Side-by-side against the original `index.html`.** Same density, same colours,
   same wind, same day/night, same rain. Take screenshots of both and compare.
3. Dragging the cursor bends and cuts grass exactly as before, and the cut patch
   regrows on the same ~20 s clock.
4. `npm run lint` — no new warnings. There are 6 pre-existing ones; that number
   should not go up.
5. `node --input-type=module -e "import('./src/game/core.js').then(m => console.log('core still headless:', typeof m.createGame))"` — must still print, proving the
   core has not picked up a DOM dependency.
6. Hot-reload the page twenty times and check the browser has not accumulated WebGL
   contexts (Chrome warns at ~16).

---

## Out of scope — do not start these

- Wiring game state into the shader (step 1)
- Deleting the 2D renderer (step 1)
- Splitting the simulation off `requestAnimationFrame` (step 2)
- Per-species blade shapes, taper, seed heads (step 3)
- Multiple plots (step 4)
- Tauri packaging

---

## What to report back

- The module boundaries you actually landed on, if they differ from the suggestion.
- Any constant or behaviour you could not move across cleanly.
- Anything in the original that looked like a bug. **Report it, do not fix it.**
