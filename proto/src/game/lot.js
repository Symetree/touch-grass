/**
 * Suburban lot zones (§60 / brief-suburban-lot.md).
 *
 * One source for playable vs paved: `LOT_GLSL` + `groundKindAtJS` must stay
 * numerically identical (same pattern as terrain.js height). Consumers:
 *   dock stamp · grass/clover crop · input gate · ground fragment
 *
 * Layout: street on the right, sidewalk parallel with a grass parkway
 * buffer between them, one driveway strip left off-screen → road.
 */

export const BACKYARD_VIEW = 0

/** Kind codes — floats in GLSL, ints in JS. */
export const KIND_LAWN = 0
export const KIND_SIDEWALK = 1
export const KIND_DRIVEWAY = 2
export const KIND_ROAD = 3
export const KIND_KERB = 4
/** Reserved — unused; no house on this lot. */
export const KIND_HOUSE = 5

export const KIND_NAMES = Object.freeze([
  'LAWN', 'SIDEWALK', 'DRIVEWAY', 'ROAD', 'KERB', 'HOUSE',
])

/**
 * Default zone bounds (world XZ) — American suburban section:
 *   lawn | sidewalk | grass verge | kerb | road
 * Driveway = one continuous lateral strip (left off-screen → road),
 * cutting through sidewalk/verge without a grass gap in the strip itself.
 */
export const LOT_DEFAULTS = Object.freeze({
  // Sidewalk shifted left — wider grass parkway before the street
  sidewalkMinX: 8,
  sidewalkMaxX: 15,
  vergeMaxX: 25,      // ~10u playable grass buffer
  kerbMaxX: 26,       // thin lip
  roadMaxX: 70,       // past right frame edge — no grass snippet at top-right
  // Unused (no house) — kept so uniforms / panel stay stable
  houseMaxX: -999,
  // One driveway strip: left off-screen → apron (does not cover asphalt).
  driveMinZ: -72,
  driveMaxZ: -48,
  driveMinX: -70,

  // ── Apron: the road's edge where it meets the driveway ──────────────────
  // Three vertices, far → near, traced off the reference screenshot
  // (scripts/trace-apron.mjs). The kerb is depressed through the crossing, so
  // the edge leaves the kerb line entirely rather than keeping a lip:
  //
  //   x=kerbMaxX ──┐ apronFarZ         (V0: edge leaves the kerb line)
  //                 \  chamfer
  //                  └── apronKneeZ    (V1: edge reaches apronX)
  //                  │
  //                  └── apronNearZ    (V2: square corner, back to the kerb)
  //
  // The chamfer is what reads on screen as a rotated trapezoid biting the
  // driveway. A square far corner instead projects to a hard step.
  apronX: 25,
  apronFarZ: -73.4,
  apronKneeZ: -68.6,
  apronNearZ: -48,
  // Cross band disabled (impossible range)
  crossMinZ: 1,
  crossMaxZ: 0,

  // ── Scored joints + apron wing (visual only) ────────────────────────────
  // Multiplies the paving tone at a joint hairline / inside the wing. The
  // reference's lines were drawn on by hand at ~0.2× the slab, which renders as
  // near-black wireframe; a saw-cut joint is a shadowed groove, so the ink is
  // lifted to read as a gap in the pour. Wing is as traced (0.82×).
  jointInk: 0.58,
  wingShade: 0.82,

  // ── Mown cross-hatch lawn (visual only) ─────────────────────────────────
  // Two perpendicular mower passes. Bands live in WORLD XZ, so they converge
  // under the locked camera for free — nothing here is screen-space. Each pass
  // lays the blades one way on the way out and the other on the way back, and
  // blades laid away from the camera show their backs and read pale: that is
  // the whole trick, and why a crossing gives three tones rather than two.
  // Band width is set from the NEAR edge, not the field: this camera only sees
  // x ±11 at the bottom of the frame against ±63 at the back, so a band sized
  // off the field's 127u width gives three alternations up front and a moiré at
  // the horizon. 3u ≈ 8 bands near, fining off with depth as in the reference.
  // Keep the lay small. It reads far stronger than its size suggests, because
  // neighbouring bands lean APART and open a furrow to the soil — past ~0.4 the
  // lawn goes corduroy and the geometry swamps the tone the bands are meant to
  // be made of.
  mowHeight: 0.34,    // blade height of the cut sward, world units (~5 cm)
  mowStripe: 0.15,    // ± tone either side of a band pair
  mowStripeW: 3,      // band width in world units — same on both axes, so square
  mowLay: 0.32,       // how far a pass lays the tip over, as a fraction of height
  mowTurf: 2.6,       // soil lift under the sward — cropped blades expose it
})

/** Dev-tunable copy; Scene panel + uniform sync read this. */
export const lotState = { ...LOT_DEFAULTS }

export function resetLotDefaults() {
  Object.assign(lotState, LOT_DEFAULTS)
}
resetLotDefaults()

export function setLotBounds(partial) {
  for (const k of Object.keys(LOT_DEFAULTS)) {
    if (partial[k] != null) lotState[k] = partial[k]
  }
}

/**
 * Shared GLSL — inject into grass / clover / ground shaders.
 * When uLotActive < 0.5 (views 1–7), everything is LAWN.
 */
export const LOT_GLSL = /* glsl */`
uniform float uLotActive;
uniform float uHouseMaxX;
uniform float uSidewalkMinX;
uniform float uSidewalkMaxX;
uniform float uVergeMaxX;
uniform float uKerbMaxX;
uniform float uRoadMaxX;
uniform float uDriveMinX;
uniform float uDriveMinZ;
uniform float uDriveMaxZ;
uniform float uApronX;
uniform float uApronFarZ;
uniform float uApronKneeZ;
uniform float uApronNearZ;
uniform float uCrossMinZ;
uniform float uCrossMaxZ;
uniform float uJointInk;
uniform float uWingShade;
uniform float uMowHeight;
uniform float uMowStripe;
uniform float uMowStripeW;
uniform float uMowLay;
uniform float uMowTurf;

const float KIND_LAWN     = 0.0;
const float KIND_SIDEWALK = 1.0;
const float KIND_DRIVEWAY = 2.0;
const float KIND_ROAD     = 3.0;
const float KIND_KERB     = 4.0;
const float KIND_HOUSE    = 5.0;

// Inner edge of the asphalt at depth z: the kerb line everywhere except across
// the apron, where it steps in to uApronX via the far chamfer.
float roadEdgeX(float z) {
  if (z < uApronFarZ || z > uApronNearZ) return uKerbMaxX;
  if (z >= uApronKneeZ) return uApronX;
  float t = (z - uApronFarZ) / max(uApronKneeZ - uApronFarZ, 1e-4);
  return mix(uKerbMaxX, uApronX, t);
}

// Kerb keeps its width but rides the road edge, so across the apron the band
// steps in with it — that shear is the lozenge visible at the crossing.
float kerbWidth() { return uKerbMaxX - uVergeMaxX; }

// Far wing of the apron: the flare between the driveway's far edge and the
// inner corner of the depressed kerb. Shading only — the wing is still
// driveway as far as groundKindAt (and therefore planting) is concerned.
float wingEdgeZ(float x) {
  float run = max((uApronX - kerbWidth()) - uSidewalkMaxX, 1e-4);
  return uDriveMinZ + (uApronKneeZ - uDriveMinZ) * (x - uSidewalkMaxX) / run;
}

bool inApronWing(vec2 p) {
  return p.x >= uSidewalkMaxX && p.y >= uDriveMinZ && p.y <= wingEdgeZ(p.x);
}

// Priority: road (apron edge) → driveway strip → kerb / sidewalk → lawn.
// Verge (sidewalkMaxX → vergeMaxX) falls through to LAWN — grass buffer.
// No house. No cross band. p = (worldX, worldZ).
float groundKindAt(vec2 p) {
  if (uLotActive < 0.5) return KIND_LAWN;

  // Road first: across the apron its edge cuts inside the kerb line, so it wins
  // over both the driveway strip and the kerb lip.
  if (p.x >= roadEdgeX(p.y) && p.x <= uRoadMaxX) return KIND_ROAD;

  // Driveway is one continuous strip — including through sidewalk + verge.
  if (p.y >= uDriveMinZ && p.y <= uDriveMaxZ && p.x >= uDriveMinX) return KIND_DRIVEWAY;

  if (p.x >= uVergeMaxX && p.x < uKerbMaxX) return KIND_KERB;
  if (p.x >= uSidewalkMinX && p.x < uSidewalkMaxX) return KIND_SIDEWALK;
  // uSidewalkMaxX → uVergeMaxX is playable grass (parkway buffer)
  return KIND_LAWN;
}

bool isPlayableGrass(vec2 p) {
  if (uLotActive < 0.5) return true;
  return groundKindAt(p) < 0.5; // KIND_LAWN only — no overhang onto paving
}

// ── Edge wobble (visual only) ─────────────────────────────────────────────
// Saw cuts and form edges wander slightly. groundKindAt / planting stay sharp;
// joints, bevel, ground colour, and grass crop share these wobbled lines.

float lotHash1(float n) { return fract(sin(n) * 43758.5453); }

float edgeWobble(float along, float seed) {
  float t = along * 0.09 + seed * 1.71;
  float w = lotHash1(t * 127.1 + seed * 311.7) * 2.0 - 1.0;
  w += (lotHash1(t * 293.0 + seed * 47.0 + 19.0) * 2.0 - 1.0) * 0.22;
  return w * 0.04;
}

float wobbledLineX(float lineX, float z, float seed) {
  return lineX + edgeWobble(z, seed);
}

float wobbledLineZ(float lineZ, float x, float seed) {
  return lineZ + edgeWobble(x, seed);
}

float wobbledWingEdgeZ(float x) {
  return wingEdgeZ(x) + edgeWobble(x, 41.0) * 0.03;
}

// Render-time zones — wobbled driveway / sidewalk vs sharp road / kerb / lawn.
float visualGroundKind(vec2 p) {
  if (uLotActive < 0.5) return KIND_LAWN;

  float trueK = groundKindAt(p);
  if (trueK >= KIND_ROAD) return trueK;

  float dx  = wobbledLineX(uDriveMinX, p.y, 51.0);
  float sz0 = wobbledLineZ(uDriveMinZ, p.x, 21.0);
  float sz1 = wobbledLineZ(uDriveMaxZ, p.x, 23.0);
  if (p.y >= sz0 && p.y <= sz1 && p.x >= dx) return KIND_DRIVEWAY;

  float sx0 = wobbledLineX(uSidewalkMinX, p.y, 11.0);
  float sx1 = wobbledLineX(uSidewalkMaxX, p.y, 13.0);
  if (p.x >= sx0 && p.x < sx1) return KIND_SIDEWALK;

  return KIND_LAWN;
}

// Hide lawn blades where the wobbled pour would cover them.
float lawnEdgeCull(vec2 p) {
  if (uLotActive < 0.5) return 0.0;
  if (groundKindAt(p) >= 0.5) return 1.0;
  return visualGroundKind(p) > 0.5 ? 1.0 : 0.0;
}

// ── Mown cross-hatch ──────────────────────────────────────────────────────
// Shading and posture only — groundKindAt never consults these, so what is
// plantable is unchanged. No JS mirror for the same reason.

// One mower pass across a band coordinate: +1 on the way out, -1 on the way
// back. A triangle through smoothstep rather than mod() gives the boundary a
// soft edge, so it reads as the mower's overlap and not a cut line.
float mowBand(float u) {
  float f = abs(fract(u * 0.5) * 2.0 - 1.0);
  return smoothstep(0.44, 0.56, f) * 2.0 - 1.0;
}

// Direction the two passes laid the blades at p. x is from the pass that ran
// along X (its bands are therefore separated in Z, hence p.y), y is world Z
// from the pass that ran along Z.
vec2 mowLayDir(vec2 p) {
  float w = max(uMowStripeW, 0.5);
  return vec2(mowBand(p.y / w), mowBand(p.x / w));
}

// Tone at p. Laid toward the camera (+Z) the blade shows its face and reads
// dark, away from it pale — hence the minus on the Z term. The lateral pass
// splits pale/dark off the sun side by the same convention. The two sum, which
// is why the cross-hatch has three tones and a single-direction mow has two.
//
// The weights are deliberately lopsided, and this is what makes it a cross-hatch
// rather than plain stripes. The Z pass lays blades toward and away from the
// camera, so it already reads as geometry — the furrow between two bands leaning
// apart. The X pass lays them sideways, which at this camera barely changes the
// silhouette at all, so the tone is nearly the only thing carrying it. Split the
// tone evenly and you get corduroy one way and nothing the other.
float mowTone(vec2 p) {
  if (uLotActive < 0.5) return 1.0;
  vec2 lay = mowLayDir(p);
  return 1.0 + uMowStripe * (lay.x * 0.7 - lay.y * 0.3);
}
`

/** JS mirror of roadEdgeX — keep in lockstep with LOT_GLSL. */
export function roadEdgeXJS(wz, state = lotState) {
  const s = state
  if (wz < s.apronFarZ || wz > s.apronNearZ) return s.kerbMaxX
  if (wz >= s.apronKneeZ) return s.apronX
  const t = (wz - s.apronFarZ) / Math.max(s.apronKneeZ - s.apronFarZ, 1e-4)
  return s.kerbMaxX + (s.apronX - s.kerbMaxX) * t
}

/** JS mirrors of the wing helpers — keep in lockstep with LOT_GLSL. */
export function kerbWidthJS(state = lotState) {
  return state.kerbMaxX - state.vergeMaxX
}

export function wingEdgeZJS(wx, state = lotState) {
  const s = state
  const run = Math.max((s.apronX - kerbWidthJS(s)) - s.sidewalkMaxX, 1e-4)
  return s.driveMinZ + ((s.apronKneeZ - s.driveMinZ) * (wx - s.sidewalkMaxX)) / run
}

export function inApronWingJS(wx, wz, state = lotState) {
  return wx >= state.sidewalkMaxX && wz >= state.driveMinZ && wz <= wingEdgeZJS(wx, state)
}

/**
 * JS mirror of groundKindAt — keep in lockstep with LOT_GLSL.
 */
export function groundKindAtJS(wx, wz, state = lotState, lotActive = true) {
  if (!lotActive) return KIND_LAWN
  const s = state

  if (wx >= roadEdgeXJS(wz, s) && wx <= s.roadMaxX) return KIND_ROAD

  if (wz >= s.driveMinZ && wz <= s.driveMaxZ && wx >= s.driveMinX) return KIND_DRIVEWAY

  if (wx >= s.vergeMaxX && wx < s.kerbMaxX) return KIND_KERB
  if (wx >= s.sidewalkMinX && wx < s.sidewalkMaxX) return KIND_SIDEWALK
  // sidewalkMaxX → vergeMaxX is playable grass (parkway buffer)
  return KIND_LAWN
}

export function isPlayableGrassJS(wx, wz, state = lotState, lotActive = true) {
  return groundKindAtJS(wx, wz, state, lotActive) === KIND_LAWN
}

/** Uniform bag for Three materials (values from lotState). */
export function lotUniforms(active) {
  const s = lotState
  return {
    uLotActive:     { value: active ? 1.0 : 0.0 },
    uHouseMaxX:     { value: s.houseMaxX },
    uSidewalkMinX:  { value: s.sidewalkMinX },
    uSidewalkMaxX:  { value: s.sidewalkMaxX },
    uVergeMaxX:     { value: s.vergeMaxX },
    uKerbMaxX:      { value: s.kerbMaxX },
    uRoadMaxX:      { value: s.roadMaxX },
    uDriveMinX:     { value: s.driveMinX },
    uDriveMinZ:     { value: s.driveMinZ },
    uDriveMaxZ:     { value: s.driveMaxZ },
    uApronX:        { value: s.apronX },
    uApronFarZ:     { value: s.apronFarZ },
    uApronKneeZ:    { value: s.apronKneeZ },
    uApronNearZ:    { value: s.apronNearZ },
    uCrossMinZ:     { value: s.crossMinZ },
    uCrossMaxZ:     { value: s.crossMaxZ },
    uJointInk:      { value: s.jointInk },
    uWingShade:     { value: s.wingShade },
    uMowHeight:     { value: s.mowHeight },
    uMowStripe:     { value: s.mowStripe },
    uMowStripeW:    { value: s.mowStripeW },
    uMowLay:        { value: s.mowLay },
    uMowTurf:       { value: s.mowTurf },
  }
}

export function syncLotUniforms(uniforms, active) {
  const s = lotState
  uniforms.uLotActive.value = active ? 1.0 : 0.0
  uniforms.uHouseMaxX.value = s.houseMaxX
  uniforms.uSidewalkMinX.value = s.sidewalkMinX
  uniforms.uSidewalkMaxX.value = s.sidewalkMaxX
  uniforms.uVergeMaxX.value = s.vergeMaxX
  uniforms.uKerbMaxX.value = s.kerbMaxX
  uniforms.uRoadMaxX.value = s.roadMaxX
  uniforms.uDriveMinX.value = s.driveMinX
  uniforms.uDriveMinZ.value = s.driveMinZ
  uniforms.uDriveMaxZ.value = s.driveMaxZ
  uniforms.uApronX.value = s.apronX
  uniforms.uApronFarZ.value = s.apronFarZ
  uniforms.uApronKneeZ.value = s.apronKneeZ
  uniforms.uApronNearZ.value = s.apronNearZ
  uniforms.uCrossMinZ.value = s.crossMinZ
  uniforms.uCrossMaxZ.value = s.crossMaxZ
  uniforms.uJointInk.value = s.jointInk
  uniforms.uWingShade.value = s.wingShade
  uniforms.uMowHeight.value = s.mowHeight
  uniforms.uMowStripe.value = s.mowStripe
  uniforms.uMowStripeW.value = s.mowStripeW
  uniforms.uMowLay.value = s.mowLay
  uniforms.uMowTurf.value = s.mowTurf
}
