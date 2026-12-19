# Cursor brief — the Backyard becomes a suburban lot

Replaces the layout in `brief-backyard-layout-3.md`, `brief-paving-frame.md` and the
"beige border + courtyard walls" currently in `groundFragShader`. **Keeps the material
techniques in `brief-paving-relief.md`** — parallax, bevel, joint AO and tone variation
are exactly what the concrete needs, and they apply unchanged.

Reference is an aerial photograph of American suburbia: lawns, concrete sidewalks and
driveways, asphalt road. Light grey is concrete, dark grey is asphalt.

## What changes conceptually

The plot stops being *a lawn with a decorative border* and becomes *a lot with paving
running through it*. Two consequences, and the first is architectural:

**Playable grass is no longer a rectangle.** It is "every green area" — front lawn, side
yards and the verge between sidewalk and road, all cuttable and sowable. The driveway
splits the lawn in two and that is intended.

## The architecture — do this first

`worldInLawn(wx, wz, rect)` in `game/lawn.js` cannot express this. Replace it with a
single zone function:

    groundKindAt(wx, wz) -> LAWN | SIDEWALK | DRIVEWAY | ROAD | KERB | HOUSE

**It must exist once, in both JS and GLSL, from one source** — the same pattern
`terrain.js` already uses for height and water depth (`TERRAIN_GLSL` string plus
`terrainHeightJS`). That file is the model to copy; do not write the zone test twice and
hope they agree, because five things consume it:

    dock stamp (core)        blocked cells = anything not LAWN
    grass vertex crop        discard blades off LAWN
    clover vertex crop       same
    input gate               cut / sow / mow scar no-op off LAWN
    ground fragment          which material to paint

A drift between the JS and GLSL copies would put grass on the road or make paving
harvestable, and it would be silent. One source.

The `uLawn*` rect uniforms go away. Zone bounds become uniforms in their place.

## The zones

Interpreting the arrangement in your screenshot: **road and sidewalk run away from the
camera on the right**, one **lateral sidewalk crosses the lot**, and the **driveway runs
from the road across the lawn to the house on the left.** Say if that reading is wrong —
it is the one thing here I am inferring rather than measuring.

Longitudinal, running the full depth in Z. These keep their width at every depth, which
is why the layout works at true proportions:

| zone | x range | material | measured screen width |
|---|---|---|---|
| lawn / side yard | < 17 | grass | 39% at z −30, 17% at z −85 |
| sidewalk | 17 → 21 | concrete | 9% → 4% |
| verge | 21 → 25 | **grass, playable** | 1% → 4% |
| kerb | 25 → 26 | concrete lip | 1% |
| road | 26 → 46 | asphalt | off frame at z −30, 12% at −55, 20% at −85 |

The road only enters frame from about `z = −45`. That is correct and matches the
reference, where the near foreground is lawn.

Lateral, running in X:

| zone | z range | screen height |
|---|---|---|
| driveway | −30 → −38 | **13%** |
| cross sidewalk | −50 → −54 | 3% — too thin, see below |

**A lateral sidewalk at true width does not read.** Four units at `z = −52` is a 3% band.
Either widen it to 7–8 units, or move it nearer to around `z = −42`, or drop it. Your
call — I would move it nearer rather than widen it, since widening makes it read as a
path rather than a sidewalk.

The driveway spans `x −24 → 26`, crossing the verge and sidewalk to reach the road, as it
does in the reference. Where it crosses the sidewalk the concrete is continuous — switch
to the sidewalk's joint pitch there rather than butting two panel grids together.

Everything above goes on `?dev` sliders.

## Materials — this is what was unsatisfying

Flat grey ribbons are the actual complaint. Each surface needs its own treatment, all
built on the relief brief's parallax + bevel + joint AO:

**Concrete (sidewalk, driveway).** Warm light grey. Expansion joints **across** the run
every 4–5 units, plus a centre control joint on the driveway. Per-panel tone variation
around ±8%, fine aggregate grain. Joints are thin, dark and recessed — that is where the
AO shoulder earns its keep. Panel joints should divide the run evenly so no panel is cut
at a zone boundary — that is the one idea worth keeping from `brief-paving-frame.md`.

**Asphalt (road).** Darker and cooler than the concrete, coarser grain, no panel joints.
Dashed centre line at `x = 36`. Add a slightly darker, grittier strip in the first ~1.5
units off the kerb where road grit collects — cheap, and it stops the asphalt reading as
flat fill.

**Kerb.** The one element that sells the height difference between road and verge. It
needs a lit top face and a shadowed vertical face, not a tint — reuse the bevel normal
with a much sharper ramp so it reads as a step rather than a chamfer.

## Grass edge comes into scope

It has been deferred three times. With paving now weaving through the plot instead of
ringing it, hard billboard edges are visible along every zone boundary in the middle of
frame. Add a density falloff and an overhanging tuft line at the grass-to-concrete
transition. Grass overhangs concrete slightly in reality and it hides the cut.

## What must not change

`computeFieldBounds()`, `xHalfAtZ`, the cell grid, `handBrushRadiusCells`, the water and
reflection path, the locked camera. Views 1–7 stay byte-identical.

Playable cell count will go **up** from the current figure, since verge and side yards
are now playable. Report it and update §60 and `context.md`.

## Verification

1. Headless: `groundKindAt` in JS and the GLSL copy agree on a dense sample of the field.
   This is the test that matters — write it and keep it.
2. No grass on road, sidewalk, driveway or kerb; verge and side yards fully playable.
3. Cut, sow, mow scar and inspector all dead on every paved zone.
4. Kerb reads as a step at Day, Dawn and Night.
5. No cut concrete panel at any zone boundary.
6. Views 1–7 pixel-identical; Everglades water and reflection unaffected.
7. Lint, build, `verify-pinned-grid.mjs`.

## Report back

- Screenshot at Day, and one at Dawn for the kerb shadow.
- New playable cell count.
- Whether the lateral sidewalk was moved nearer, widened, or dropped.
- Frame time — the zone test now runs per grass vertex as well as per ground fragment.
