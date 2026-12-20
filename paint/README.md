# Painted grass — test plot

A standalone high-fidelity prototype of the painterly grass look (references 1, 2 and 4 in
`public/refs/`). Shares no code with `proto/` or `pixel/`. A gently rolling field with no sky, props
or flowers, seen through a low, close, Tiny Glade-style camera with tilt-shift depth of field. The
camera only turns (A / D) and zooms (wheel) around a fixed focus, and the map ends just past what it
can ever see.

```
npm install
npm run dev          # http://localhost:5190   (or preview "paint" from .claude/launch.json)
```

## Controls
| | |
|---|---|
| game camera (default) | A / D turn around the focus · wheel zooms (5–13 m). Nothing is draggable; the tilt is set in the panel |
| `1` Look | hover only in the game camera; drag orbits the low camera |
| `2` Mow | drag to mow; grass regrows over *regrow (s)* |
| `3` / `4` Paint ± | paint the colour field lighter / darker by hand |
| `C` | game camera ↔ low orbit camera (the reference-match views) |
| hover | blades part around the cursor; the brush ring shows for Mow and Paint |
| `` ` `` / `H` / space | hide panel / hide HUD / pause wind |

In the game camera every tool is full strength in the sharp band and fades smoothly through the
blur (*Game camera & focus → tools fade from / gone at blur*): the ring dims, pushing weakens, mowing
cuts shallower and paint goes on thinner. Nothing stops abruptly.

The panel (lil-gui) edits every parameter live. **Presets** saves named looks in localStorage and
copies or pastes them as JSON. **View → reference overlay** pins a reference in the corner.

## How the look is made
Colour comes from a painted field, not from the blade. Each blade reads one tone at its root, then
runs a short base-to-tip gradient through a hue-shifted ramp (`palette`, blue-teal → yellow). It is
lit with the terrain's normal, so inside a mass the blades melt together and show only at
transitions, as spiky fringes.

- **Calm shading.** Blades share their mass's colour: per-blade jitter, deep-shade blades and the
  base-to-tip gradient are kept small, and sun sheen follows the lean the whole mass shares, not each
  blade's own. Individual blades show only as spiky fringes at shadow edges and along silhouettes.
- **Painted field** (baked once): big soft gradients, soft yellow light flushes, faint brush streaks
  laid along the comb, plus hand painting. It also stores the **comb**: the grass's resting lean
  follows a slowly turning flow field. The old dark grass clusters are off (`darkAmt 0`). Darks come
  only from shadow.
- **Cloud shadows** are the only dark shapes: cumulus footprints, each a core plus a ring of round
  lobes, so the outline scallops.
  - They drift gently with the wind and their lobes breathe slightly.
  - About a third of the plot is shaded at any moment; `scripts/cover.mjs` measures this.
  - They are high clouds, so the shade is light and the edge is a wide penumbra rather than a line. `density 0.6` lets 40% of the sun through, and `soft 0.8 m` sets the fade. Raise density and lower soft to get crisp, blade-fringed shadows back.
  - Inside a shadow, sheen, tip light, gust glints and most of the slope light fade, so shadows are flat teal masses.
- **Godrays** are sporadic, subtle beams of hazy light slanting down along the sun onto the light grass.
  - Each of `count` beams runs its own cycle (`period` ±20%). At the start of a cycle it lands on a spot whose
    lasting tone (paint, land and sun, without passing gusts or clouds) reaches ramp step `step` (default 6,
    i.e. the two lightest colours), in sun, within `spread` of the focus, away from the other beams and from
    the camera. The spots come from a 64² probe of the canopy tone, read back only when a beam lands.
  - It eases in, holds with a slow flicker (thin cloud passing) and eases out over the first `life` of
    the cycle; the defaults keep 0–2 in view. A cloud drifting over its spot fades it.
  - A beam is a bundle of finer shafts: brightness varies across it, never along it (`streaks`).
  - The haze is integrated along each camera ray through every beam's Gaussian profile in closed form (an
    erf), in the depth-of-field passes, so blades in front cut it and the blur softens it. It eases in just
    above the grass, thins out by `height` (3 m keeps the shaft near its landing spot), fades within a few
    metres of the camera, and leans toward the haze colour, never past it (at most 40%).
  - Where a beam lands, sunlit grass moves up the ramp by `ground`.
  - Cost: about 1 ms with all six beams on (4070, 3186×1842).
- **Light** shifts tone along the ramp instead of darkening:
  - slope to the sun;
  - sheen;
  - a painter's darker foreground.
- **Wind** bakes the gust and cloud field each frame (512² pass). It bends blades and brightens
  sunlit tips; motion is continuous.
- **Blades**: instanced tapered cards in clumps that fan outward, mostly turned to face the
  camera so none degrade into aliasing slivers. 4× MSAA at full resolution.

## The game camera, the endless field and the blur
- **Camera.** Perspective, 35° field of view, 32° down (panel *tilt°*), 9 m from a fixed focus point
  on the ground (zoom 5–13 m). A / D turn and the wheel zooms, both easing in.
- **Depth of field** (`dof`, game camera only unless *blur the low camera too*). Blur follows a lens: `(d − F) / d` against the focus distance F, so the
  foreground blurs fast and the distance approaches a maximum. A band of ±0.2 stays fully sharp
  (about the middle third of the screen at any zoom). A half-resolution scatter-as-gather disc blur
  (64 taps, reading the scene's depth texture) lets blurred foreground spread over sharp grass behind it, and never haloes sharp grass
  with blurred background. *show blur map* tints near blur blue and far blur orange.
- **Side blur.** The left and right also soften: from 45% of the way out (*side blur starts*) to 0.55
  at the edges (*side blur at the edge*). The side blur tapers to 30% of that toward the bottom
  (*side blur kept at the bottom*), where the foreground is already blurred, and it doesn't stack
  with the lens blur (the larger wins), so the bottom corners stay no softer than the bottom middle.
  It costs nothing measurable.
- **Bounded map.** The focus stays at the origin, so the ground ends where the camera's widest view
  does: the top corners of the screen at the farthest zoom, on a 16:9 or wider screen, plus 25% for
  terrain dips and the edge fade (about 37 m at the default tilt). It saves nothing per frame. The
  distant ground and far blades were already almost free; the cost is the near blades the close
  camera shows large, which is why the near density is 650/m² with 0.09 m blades (950/m² at
  0.075 m looked nearly the same and cost 1.4 ms more).
- **Field windows.** Every field texture is a window that follows the focus and recentres in whole
  texels, so nothing shifts when it moves: terrain 160 m, paint 96 m, gusts and clouds 80 m (every
  frame), and mowing and hand paint 48 m. Edits are carried along when the edit window recentres;
  ones more than ~24 m behind are dropped. The terrain height is an integer-hash noise computed the
  same way in JS and GLSL, so picking lands exactly on the drawn ground.
- **Level of detail** (`lod`). All of it fades blade by blade, and all of it sits inside the blur.
  - Near blades: 650/m², on a 21 m tile that wraps around the focus. They fill a squared ellipse
    sized from the camera each frame, from the screen's bottom edge out to where blur reaches 0.5.
    When the tile caps it, the foreground stays covered and the far end comes in sooner. Across, it
    stops where the side blur reaches the same amount.
  - Past the focus, near blades thin by (F / d)² and the survivors widen, down to 30% kept.
  - Far blades: 110/m², 2.4× wider, 3 rows, on a 36 m tile, in a ring beyond the near zone.
  - Past that, the ground takes the canopy's tone, fading into haze at 64 m.
  - A clip that turns 144° while zooming 6–12 m shows no pops: no frame changes more than 1% beyond
    its neighbours.

## Tools (`scripts/`, need the dev server running and Chrome installed)

The browser scripts launch Chrome through `scripts/chrome.mjs`, which finds it on macOS, Windows or Linux
(set `CHROME=<path to the executable>` to override) and picks the WebGL backend: Metal on macOS, Direct3D 11 on Windows.

| | |
|---|---|
| `node scripts/shot.mjs <tag> [views]` | stills at 1920×1080 → `.shots/<tag>/` (views: low game ref1 ref2 ref4). `PRESET=file.json` or inline JSON |
| `python3 scripts/match.py .shots/<tag>` | measures renders against the references, at the reference's resolution. Reports hue/sat/value per band, value spread, stroke direction, mottle, **blade noise** (single-blade-scale variation ÷ mass-scale; how much blades read individually), and a 0–1 colour-distribution distance. Writes `compare-<ref>.png` side-by-sides with ramps and value histograms |
| `node scripts/cover.mjs ['{...}']` | fraction of the plot in cloud shadow over time, for any override |
| `python3 scripts/match.py --ramp` | each reference's own 7-step colour ramp |
| `scripts/tune.sh <tag> [preset]` | shot + match in one go |
| `node scripts/fit.mjs [start.json]` | auto-fits tone and palette knobs to the references (coordinate descent on the in-page histogram; ~9 s a pass) → `presets/fit.json`. Art-direction choices are not fitted: per-blade jitter, deep blades and dark clusters are excluded, streaks are capped at 0.18, and sheen and cloud shade have floors |
| `node scripts/clip.mjs <view> <out.mp4> [secs]` | deterministic 30 fps motion clip |
| `node scripts/bench.mjs` | median GPU-synced ms per frame per view |
| `node scripts/abbench.mjs '<A>' '<B>'` | A/B two settings in one session, interleaved, so machine load hits both alike |
| `node scripts/mowtest.mjs` | real mouse strokes from the near blur through the focus into the far blur; prints tool strength by screen height and width |
| `node scripts/pushtest.mjs`, `inputtest.mjs` | cursor push; checks that only A / D and the wheel move the camera |
| `node scripts/parts.mjs`, `probe.mjs cases.json` | frame cost with parts hidden / of any named setups |
| `node scripts/vsold.mjs` | the game view against the previous version (serve `.shots/oldsite` on :5191) |
| `CAM='({yaw: s*18, dist: 9})' node scripts/clip.mjs game out.mp4 8` | clip with a scripted camera move |

Re-run `python3 scripts/match.py --export` if the references or their crop boxes change.

## Where it stands (M4, Chrome, 1920×1080, MSAA)
- **Frame cost, game camera:** about 8 ms with the lens and side blur (against 5.5 ms for the old
  fixed orthographic view and 9.0 ms before the lighter density), measured interleaved. The machine
  sometimes runs everything ~3× slower for minutes at a time, so compare only interleaved runs
  (`abbench`, `vsold`).
- **Blade noise** at reference resolution (reference → ours):

  | View | Reference | Before calm shading | Now |
  |---|---|---|---|
  | Ref 1 | 0.34 | — | 0.35 |
  | Ref 4 | 0.18 | 0.47 | 0.24 |
  | Ref 2 | 0.27 | 0.49 | 0.43 |

  Ref 2's remaining gap is its long wind-combed foreground blades.
- **Colour distance:** ref1 0.41, ref2 0.61, ref4 0.42.
  - It's a little higher than when dark spots were baked into the grass, because the darks are now only cloud shadows and the streaks are kept faint by choice.
