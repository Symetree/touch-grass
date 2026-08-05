# Cursor brief — rolling terrain on Normandy (spike)

**This is a look-see, not a feature.** The goal is to get gentle relief on one plot,
on screen, tunable by eye, without touching anything else. Do not build a general
terrain system, do not author heightmaps, do not wire it to water yet.

Normandy is plot index **1**. Every other plot must come out bit-identical.

---

## The safety property that makes this cheap

All of it hangs off one uniform, `uTerrainAmp`:

```glsl
float terrainH(vec2 p) {
  if (uTerrainAmp <= 0.0) return 0.0;      // every other plot: provably a no-op
  ...
}
```

Set it from `game.S.run.view === 1` in the render loop — `index.js:254` already syncs
per-plot state each frame (`weatherSystem.syncFromPlot(game.conditions(game.S.run.view))`),
so put it beside that. Amplitude 0 everywhere else means the function returns 0 and
nothing downstream changes. That is the whole regression story.

## One height function, three consumers — they MUST NOT drift

This is the bug that will happen if it isn't guarded. The height is needed in
**three** places:

| consumer | where |
|---|---|
| the ground mesh | `scene.js` ground vertex shader |
| every grass blade | `grass.vert.js` |
| the cursor raycast | `input.js:107` (JS, not GLSL) |

If the ground and the grass disagree by even a little, **the grass floats above the
hills or sinks into them** — and it will read as a rendering bug, not as terrain.

Export the GLSL as a single string and inject it into both shaders. Mirror it in JS
immediately adjacent, with a comment that the two must match. Do not paste the
expression three times.

Starting function — tune by eye, this is only a shape to begin from:

```glsl
float terrainH(vec2 p) {
  if (uTerrainAmp <= 0.0) return 0.0;
  float h = sin(p.x * 0.19  + 0.7) * cos(p.y * 0.16  - 0.3) * 0.55
          + sin(p.x * 0.071 - 1.1) * cos(p.y * 0.058 + 2.2) * 0.45;
  return h * uTerrainAmp;                  // roughly +/- uTerrainAmp
}
```

Start `uTerrainAmp` at **1.5** world units. Grass is 0.4–1.2 tall, so that is swells
you read *against* the blades, not hills.

## Keep the slope under the camera pitch — this is a hard constraint

The camera sits 27.3° below horizontal, so ground is hidden behind a rise only when
the terrain slope **exceeds** that. Occlusion in this game is not cosmetic: the
cursor raycast is how cells are reached, so a hidden cell is an **uncuttable** cell.

The rule, and it is checkable rather than a matter of taste:

```
max slope  =  amplitude x wavenumber  <  tan(27.3°)  =  0.516
```

At amp 1.5 and the 0.19 term above: `1.5 x 0.19 = 0.285`. Comfortably clear.
At amp 3.0: `0.57` — over the line, and ground starts disappearing.

**If you raise the amplitude, lower the frequencies to compensate.** If you ever see
ground you cannot put the cursor on, this is why.

---

## The three edits

**1. Tessellate the ground.** `scene.js:94` is currently
`new THREE.PlaneGeometry(w, d)` — default segments, i.e. **2 triangles**. It cannot
show relief. Give it ~128 x 128 (≈32k triangles, against 185k blades — noise) and
displace in its vertex shader. Recompute the normal from the height gradient, or the
lighting will stay flat and give the whole thing away.

**2. Lift the grass.** In `grass.vert.js`, add the offset **after**
`worldPos = instanceMatrix * vec4(transformed, 1.0)` — not before. Everything above
that line (lean, the two sine terms, wind, trail push) is computed in blade-local
space and must stay there:

```glsl
worldPos.y += terrainH(vec2(instanceX, instanceZ));
```

Sample at the **instance** position, not the vertex position, so the whole blade
lifts rigidly instead of shearing.

**3. Iterate the cursor raycast.** `input.js:107` does a closed-form
`ray.intersectPlane(groundPlane, hitPoint)` against y=0. Refine it:

```
hit = intersect(ray, y = 0)
repeat 3x:  h = terrainH(hit.xz);  hit = intersect(ray, y = h)
```

Three steps converges for relief this gentle. It runs once per pointer event, not
per pixel — do not reach for GPU picking, the readback stalls the frame.

Note the `fieldMinX/fieldMaxX` UV mapping just below it is height-independent, so
`uField`, the trail, the mow scar and the whole cell/economy layer need no changes.

## Make the amplitude live

The point of this spike is judging whether it looks nice, so put `uTerrainAmp` on the
existing `?dev` panel (`devPanels.js`) as a slider, 0 → 3. Tuning by eye beats a
recompile per guess, and it also makes the occlusion threshold something you can
watch appear.

---

## Explicitly out of scope

- Water. Terrain will eventually give depth and flow for free (`depth = waterLevel −
  height`, `flow = −∇height`) but not in this spike.
- Any other plot. They pass amplitude 0.
- Authored heightmaps, erosion, per-plot wavelength tables.
- Machines sitting on the terrain — they will hover for now. Fine for a look.

## Verification

1. **Grass sits on the ground.** Walk the cursor over a crest and a hollow. No
   floating, no sinking. This is the failure mode to hunt for.
2. **Every cell is still reachable.** Sweep the cursor across the whole plot,
   especially behind rises. If any ground cannot be reached, the slope constraint
   above has been violated.
3. **Cutting still lands where the cursor is** on a slope — the mow scar should
   appear under the cursor, not offset uphill.
4. **The other seven plots are unchanged.** Switch to each and confirm. Amplitude 0
   should make this true by construction; verify rather than assume.
5. Ground lighting varies across the swells — if the terrain is visible only in
   silhouette, the normals were not recomputed.
6. `npm run lint` unchanged. Production build clean. Core imports headless.

## Report back

- A screenshot of Normandy at amplitude 0, 1.5 and 3.0.
- The amplitude where ground first becomes unreachable, and whether it matched the
  0.516 slope prediction.
- Whether the grass/ground alignment held, and how you kept the two height functions
  in sync.
