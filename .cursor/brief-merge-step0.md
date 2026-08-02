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

- There is an uncommitted `grassMaterial.side` change from `DoubleSide` to
  `FrontSide` in the working tree. `.cursor/context.md` records that this was
  reverted once for causing visible culling artefacts. **Preserve whatever the file
  currently does** — do not resolve it either way in this step.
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
