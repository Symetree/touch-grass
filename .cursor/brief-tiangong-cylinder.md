# Cursor brief — Tiangong: curve the ground into a module cylinder

**Landed** (defaults evolved: R **15**, axis Y **13**, open Z **−48**, FOV **35**).
See `.cursor/context.md` § Tiangong.

**Landed (tray soil):** Wall/ceiling beds get an opaque soil shell at `1.003·R`
(`tiangongDeck.js`) — ground mesh is trough-only. Ribs stay `0.988·R`. Dark charcoal
floors + night crush; cut stubs stay visible (soil must sit *outside* grass feet).

Adds to `brief-tiangong-lab-crop.md`. Composes with it — the tray gaps, mow bands and
lean are all world-XZ, so they drape over the curve for free.

The ground becomes the floor of a cylinder whose **axis runs along Z**, so you are
looking down the length of a module. Grass climbs the walls and leaves the top of frame
as the tube recedes, which is what looking down a tube actually does.

## The shape

    y = R − sqrt(R² − x²)        for |x| < R
    clamp beyond that            (never visible — see below)

New terrain **style 4**, returned by `terrainStyleForView(view)` for view 7.

### Radius

Real Tiangong modules are ~4.2 m across — R ≈ 14 wu — which is far narrower than the
visible field and would put the camera inside a fully enclosed tube with grass overhead.
**Pick for the read, not for accuracy.** Measured at FOV 25 (visible half-width 10.8 near,
19.0 mid, 27.1 far):

| R | at z −20 | at z −40 | at z −64 |
|---|---|---|---|
| 25 | +2.5 wu (ndc −0.45) | +8.8 (ndc 1.24, **out of frame**) | outside the tube |
| 35 | +1.7 (−0.55) | +5.6 (0.92) | +12.9 (out) |
| **45** | **+1.3 (−0.60)** | **+4.2 (0.78)** | **+9.1 (out)** |
| 60 | +1.0 (−0.64) | +3.1 (0.68) | +6.5 (out) |
| 90 | +0.7 (−0.68) | +2.0 (0.58) | +4.2 (out) |

**Start at R = 45**, slider 25–90. The walls leaving frame at the back is correct and
wanted; the thing to tune is how much floor is left at mid depth.

At any R ≥ 30 the whole visible range (|x| ≤ 27.1) sits inside the tube, so the clamp
beyond |x| ≥ R never appears on screen. Do not spend effort on it.

## Four implementation catches

### 1. The `uTerrainAmp` early-outs will silently kill it

Three functions bail before doing anything when amp is zero, and Tiangong's amp is zero:

    terrain.js:95    terrainH        if (uTerrainAmp <= 0.0) return 0.0;
    terrain.js:116   terrainGrad     if (uTerrainAmp <= 0.0) return vec2(0.0);
    terrain.js:168   terrainNormal   if (uTerrainAmp <= 0.0) return vec3(0.0, 1.0, 0.0);

Add a `uCylRadius` uniform (0 = off) and take the cylinder path **before** each guard.
Do not solve this by giving Tiangong a nonzero amp — amp scales noise, and the cylinder
is not noise.

### 2. Normals are the whole point — do them analytically

`terrainNormal` returning a flat up-vector is what makes the curve invisible. The
gradient is closed-form, so there is no excuse for a numerical one:

    dy/dx = x / sqrt(R² − x²)
    N     = normalize(vec3(−dy/dx, 1.0, 0.0))

Without this the wall gets floor shading and the curve does not read at all.

### 3. `terrainHeightJS` must mirror it exactly

The file header is explicit: *"terrainHeightJS MUST stay numerically identical to
TERRAIN_GLSL's bed."* Same closed form, same clamp, same radius uniform. Machine docks,
markers and prop placement all read the JS side.

### 4. The cursor raycast is a flat plane — this one is a blocker

`input.js:18` intersects a hard-coded plane at y = 0:

    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

On raised ground the ray passes through the real surface and keeps going to y = 0, so the
cursor lands **beyond** where you are pointing. The error is `h · d / (18 − h)`:

    Normandy   h 1.5, d 44   ->  4.0 wu off     (already wrong; nobody noticed)
    cylinder   h 4.2, d 44   -> 13.4 wu off     (wider than a whole tray)

At 13 wu the cut lands in the wrong bed entirely. **Replace the plane intersection with a
march against the height field** — step the ray until `ray.y` crosses
`terrainHeightJS(x, z)`, then bisect a few times. `terrainHeightJS` is already imported
in `input.js`.

This fixes Normandy and the Everglades at the same time, so verify those did not shift in
a way that breaks the water gate — `waterDepthJS` reads the same cursor position.

## Blades on the walls — a decision, not a bug

Grass is displaced in Y but not rotated to the surface normal, so on the walls it will
stand world-up rather than perpendicular to the ground. On any other plot that would be
wrong. Here it is **canon**: §44.2 says roots cannot tell which way is down, and the lab-
crop brief already amplifies lean for the same reason.

Ship it world-up, put surface-aligned behind a dev toggle, and look at both. World-up on a
curving wall may read as the strongest microgravity cue in the plot — or as broken. It is
worth five minutes to find out rather than guessing.

## What is unaffected

Field UV mapping is XZ-only, so Y displacement changes nothing about cells, the 134×75
grid, playable count or §38. The ground mesh is `PlaneGeometry(…, 128, 128)` — about 1 wu
per segment, far finer than the curvature at R ≥ 25, so no tessellation work is needed.
Tiangong has no water, so the `uWaterLevel > 0.0` style override never fires.

## Verification

1. Views 1–6 unchanged **except** the raycast fix — confirm Normandy and Everglades
   cursor accuracy improved and the Everglades water gate still refuses cuts on pools.
2. Cursor lands where you point at the top of the wall, not past it. Test at the extreme
   left and right of frame at mid depth — that is where the old error was largest.
3. The curve is legible through shading, not just silhouette — check the wall is lit
   differently from the floor.
4. Playable cell count on Tiangong stays 10,050; `verify-pinned-grid` passes.
5. Tray gaps and mow bands follow the curve without stretching artefacts.
6. Machines path and dock correctly on the curved floor.
7. Lint, build, headless core — including a JS/GLSL agreement check on the new style, the
   way the existing terrain styles are covered.

## Report back

- Screenshot at R = 30 / 45 / 60, FOV 25.
- Whether blades read better world-up or surface-aligned on the walls.
- Confirmation the raycast march did not regress the Everglades water gate.
