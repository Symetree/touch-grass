# Cursor brief — Tiangong: Earth through the module's end window

**Landed.** Uses **`three-globe`** (not the globe.gl DOM widget) in
`proto/src/three/earthWindow.js`, stencil-clipped to the Cupola aperture.
Defaults: Earth Z **−71**, R **30**, Off X/Y **9 / −37**, spin **0.0004**;
cylinder R **15**, axis Y **13**, open Z **−48**, FOV **35**. Textures under
`proto/public/assets/earth/`. See `.cursor/context.md` § Tiangong.

Adds to the tube (`brief-tiangong-cylinder.md`, shipped as radius 15 / axis y 10 /
open z −48). A slowly turning Earth sits beyond the tube's open end so the plot reads as
a module with a viewport.

## Do not use globe.gl

`globe.gl` is a standalone widget: it constructs its **own** `WebGLRenderer`, `Scene`,
`PerspectiveCamera` and controls, and expects to own a DOM element. This project has a
locked camera, a custom render loop, a planar-reflection pass and one shared depth
buffer. Mounting globe.gl means fighting all of it.

Two viable routes:

**`three-globe`** — the layer underneath globe.gl. It exports a `THREE.Object3D` you add
to an existing scene. Correct if you want its bundled Blue Marble textures and its
atmosphere shader.

**A plain sphere** — `SphereGeometry` + a texture + a lambert terminator is about five
lines and adds no dependency to a game that ships offline through Tauri (§53.1).

**Start with the sphere.** The only thing `three-globe` really buys here is the limb
glow, and that is a cheap rim term in the fragment shader. Pull the dependency in only if
faking the atmosphere proves unconvincing.

## Placement — only the lower arc is ever on screen

Measured against the shipped tube (r 15, axis y 10, open z −48) at FOV 25:

    opening centre   ndc (0.00, 1.51)   ← ABOVE the top of frame
    opening bottom   ndc (0.00, 0.27)
    opening left/right          ndc x ±0.76

So the viewport's geometric centre is off-screen and **you only ever see the arc between
ndc y 0.27 and 1.0.** That matches both reference images — Earth is cut by the top of
frame, not floating clear of it. Do not try to "fix" this by moving the opening down; the
partial view is what sells the scale.

Centre Earth on the tube axis so it sits square in the opening:

    position   (0, 10, z)      z ≈ −150
    radius     ≈ 37 wu          ~85% of the opening's angular size

| Earth z | distance | fill of opening | radius |
|---|---|---|---|
| −120 | 124 | 65% | 22.7 |
| −150 | 154 | 65% | 28.1 |
| **−150** | **154** | **85%** | **37.1** |
| −170 | 174 | 65% | 31.8 |

85% leaves a thin dark ring of module structure around the limb, which is the read in the
mockup. Put z and radius on dev sliders.

**The camera far plane is 200** (`scene.js`, camera constructed with `0.1, 200`). z ≈ −150
sits comfortably inside it — do not push Earth further out "for realism". The camera is
locked, so distance buys nothing visually and only costs depth precision.

## Occlusion — use ordinary depth, not a skybox

Draw Earth as a normal opaque mesh with depth test and depth write on. The tube bed and
the grass then occlude it for free, and it shows only through the opening.

**Do not render it as a background/skybox pass with `depthTest: false`.** The tray gaps
from `brief-tiangong-lab-crop.md` cull grass but leave the bed behind them, and a
depth-less Earth would punch through every one of those gaps as well as the window.

## Two things that will go wrong

**The tube spins.** `scene.js` already has a spin term. Earth must live in world space and
must **not** be parented to anything carrying that rotation, or it will wheel around with
the module.

**Bundle the texture; do not hotlink.** `three-globe`'s examples point at
`//unpkg.com/three-globe/example/img/…`, and this game ships offline. Use NASA Blue Marble
(public domain) checked into the repo.

Size it for what is actually on screen: the visible arc is about 36% of frame height and
±0.76 ndc wide — roughly 970 × 390 px at 1080p. **A 2K map is ample, 4K is generous, 8K is
waste** in both bundle size and VRAM.

## Rotation, and a free win

"Slowly rotating" wants a terminator, so give it a lambert against a sun direction rather
than a flat `MeshBasicMaterial`.

**Tie the rotation and the terminator to the plot clock.** Tiangong runs a 180 s cycle at
50% daylight (§46.2), and §46.7 open item 4 has been asking for that cycle to have *any*
visual presence since it shipped. If the lit face of Earth swings round in step with the
plot's day/night phase, the thermal cycle becomes legible through the window instead of
through a HUD label — the same diegetic move §53.2 made for `shape`.

Optional later: a second night-lights texture blended in on the dark side.

## Verification

1. Earth visible only through the opening — check the tray gaps and confirm none of them
   show it.
2. It does not rotate with the tube spin.
3. Its lit face tracks the 180 s plot cycle.
4. Views 1–6 unaffected; nothing added to their scene graph.
5. Frame time — one sphere and one texture should be free; confirm the texture is not
   being decoded per frame.
6. Bundle size delta from the Earth map, stated explicitly.
7. Lint, build, headless core.

## Report back

- Screenshot at both halves of the cycle.
- Final z and radius.
- Whether the rim glow needed `three-globe` or a shader term was enough.

## Landed follow-ups (post-ship)

Day/night terminator with offline `earth-day.jpg` / `earth-night.jpg`, city-light luma
boost, density-graded clouds (night silhouettes visible), one world-space sun (clouds
parented under the −π/2 earth mesh; UV drift not mesh spin), soft peach dusk, porthole
Earthshine driving lab brightness + Tiangong grass TOD, no fireflies on view 7. Day
grade: soft navy oceans (~`#2D4A8E`) + dusty muted land (not electric/pastel). Full
notes in `.cursor/context.md` § Tiangong.
