// GLSL for the painted-grass look.
//
// The idea (from the reference analysis): grass is coloured by a painted field, not per
// blade. Every blade reads one tone at its root (paint field + light + cloud shade), runs a
// short gradient from a darker base to a lighter tip, and is lit with the TERRAIN's normal.
// Inside a mass blades therefore melt together; they only show as spiky silhouettes where the
// tone behind them differs. Tones index a hue-shifted gradient (uLut), so shade turns teal and
// light turns yellow instead of just darker and lighter.
//
// The field is endless. Every field texture is a window that follows the camera's focus:
//   terrain  163.84 m @ 512²  (recentred every 16 m)
//   paint     76.8  m @ 1536² (recentred every 8 m)
//   dyn       96    m @ 768²  (gusts + cloud light, rebaked each frame, snapped to its texels)
//   edit      64    m @ 1536² mowing / 512² hand paint, fixed around the origin (edits persist)
// Blades live on two repeating tiles that wrap around the focus: dense near blades inside an
// ellipse around the focus, sparse wide far blades in a ring beyond, plain ground past that.
// The DOF pass blurs everything outside the focus band, so the far LOD is never seen sharp.
//
// Compile time. On Windows the browser hands these to Direct3D's compiler, which pastes in every call and
// unrolls every loop it can count, and slows down far faster than the code grows: the first load once took a
// minute and a half. So (see "Compile time" in README.md):
//   - what is worked out several times over is a loop whose length the compiler can't know (LOOPS), not
//     several calls;
//   - the land's noise hashes its cell's four corners at once, as vectors;
//   - a shader holds only its own map's code (LAND, COVER and FLOWING, set by its material).
// A loop's length, written so the compiler can't know it and unroll the loop (tex: any texture bound there)
export const LOOPS = /* glsl */ `
#define LOOP_N(tex, n) (textureSize(tex, 0).x > 0 ? (n) : 0)
`

export const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x),
             mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
// octaves rotated against each other so masses don't line up on the grid
const mat2 ROT = mat2(0.8, -0.6, 0.6, 0.8);
float fbm(vec2 p) {
  float a = vnoise(p) * 0.55;
  p = ROT * p * 2.03 + 13.1;
  a += vnoise(p) * 0.28;
  p = ROT * p * 2.07 + 7.7;
  a += vnoise(p) * 0.17;
  return a;
}
`

// terrain height: bit-identical to terrainHeight() in fields.js (integer hash), so picking on the
// CPU lands exactly where the GPU draws the ground
// The running waters, in numbers (fields.js reads them too): the Stream's creek, the Exotic Stream's river, broader and in
// wider bends, and the Rocky Falls' river, that comes to an edge (lip: where, narrow: how much of its width it has there: it spreads out toward it). The centre line is z = the sum of a sin(k x + p), and mid; the half-width w and the sum of wa sin(wk x + wp)
export const COURSES = {
  creek: { a: [2.6, 1.4, 0.6], k: [0.16, 0.37, 0.71], p: [0.7, 2.1, 0], mid: -2, w: 1.2, wa: [0.3, 0.15], wk: [0.23, 0.61], wp: [1.3, 0], land: [517.3, -233.9] },
  // (the third runs three times to the second's once, in step with it, and rounds its turns off: they were sharp corners)
  salt: { a: [1.4, 2.7, 0.108], k: [0.16, 0.44, 1.32], p: [2.5, 3.3, 9.9], mid: -0.1, w: 1.2, wa: [0.2, 0.1], wk: [0.27, 0.58], wp: [0.4, 2], land: [861.7, 143.9] },
  // (way: which way it goes over)
  falls: { a: [12.4666, 0.3714, 0.0333], k: [0.05, 0.21, 0.6], p: [0.5839, 2.4524, 7.0068], mid: -8.4247, w: 2.7, wa: [0.14, 0.08], wk: [0.31, 0.77], wp: [7.084, 12.7795], land: [811.7, -402.3], lip: -11.678, narrow: 1.34, way: [0.811, 0.585],
    // (two arms that part from it, one to each side, and go over the edge beside it; the left one as the right one, seen in a mirror, but a little further out. In the frame of the fall, u the way that goes, v to the right of whoever faces it: at: from where to where along u it leaves (0, 1), and where across it begins and ends (2, 3); w: half its width there and at its end; end: where along u it goes over)
    arm: { at: [-25, -16.8, 0.3, 6.6], w: [1.4, 1.9], end: -14.2 },
    // (and further round the rim, to each side, a river of its own, straight at it: where it goes over (u, how far to either side) and which way; half its width)
    side: { at: [-10.1, 14.4], way: [0.70711, -0.70711], w: 2.45 } },
}
const glNum = (v) => { const s = String(+v.toFixed(7)); return /[.e]/.test(s) ? s : s + '.0' }, glVec = (a) => `vec${a.length}(${a.map(glNum).join(', ')})`
const courseOf = (c) => `const vec2 STREAM_LAND = ${glVec(c.land)};
const vec3 BEND_A = ${glVec(c.a)}, BEND_K = ${glVec(c.k)}, BEND_P = ${glVec(c.p)}; // (its three bends: how wide, how often, from where)
const float BEND_M = ${glNum(c.mid)}, STREAM_W = ${glNum(c.w)};
const vec2 WIDE_A = ${glVec(c.wa)}, WIDE_K = ${glVec(c.wk)}, WIDE_P = ${glVec(c.wp)};
`
const COURSE = `
#ifdef LAND
#if LAND == 6
#define SALT
#endif
#endif
#ifdef SALT
${courseOf(COURSES.salt)}#elif defined(FALLS)
${courseOf(COURSES.falls)}const float LIP = ${glNum(COURSES.falls.lip)};
const vec2 ARM_WAY = ${glVec(COURSES.falls.way)};
const vec4 ARM_AT = ${glVec(COURSES.falls.arm.at)};
const vec3 ARM_K = ${glVec([...COURSES.falls.arm.w, COURSES.falls.arm.end])};
const vec4 SIDE_AT = ${glVec([...COURSES.falls.side.at, ...COURSES.falls.side.way])};
const float SIDE_W = ${glNum(COURSES.falls.side.w)};
#else
${courseOf(COURSES.creek)}#endif
` + /* glsl */ `
// The Stream (also in fields.js): a winding creek through meadow. Its course is in world xz (the map's
// stretch of noise, STREAM_LAND, is taken off first): the centre line z = streamC(x), flowing toward +x,
// meandering up to ~50° off it; its half-width wanders 0.75..1.65 m (a 1.5-3.3 m creek).
// With SALT, the Exotic Stream's: 1.8-3 m across, in wider, rounder bends, up to ~57° off it
float streamC(float x) { return dot(BEND_A, sin(BEND_K * x + BEND_P)) + BEND_M; }
float streamDC(float x) { return dot(BEND_A * BEND_K, cos(BEND_K * x + BEND_P)); }
#ifdef FALLS
float streamHW(float x) { return (STREAM_W + dot(WIDE_A, sin(WIDE_K * x + WIDE_P))) * mix(1.0, ${glNum(COURSES.falls.narrow)}, smoothstep(LIP - 4.0, LIP, x)); }
// the arms that part from it, and the rivers beside it (arm in crags.js): how far outside the nearer one a place lies (m; less than 0: in it), how far it has yet to go to the edge (m), and which way it runs there
vec4 armAt(vec2 w) {
  float u = dot(w, ARM_WAY), v0 = w.x * ARM_WAY.y - w.y * ARM_WAY.x, m = v0 < 0.0 ? -0.82 : 1.0, v = m * v0, s = clamp((u - ARM_AT.x) / (ARM_AT.y - ARM_AT.x), 0.0, 1.0), k = s * s * (3.0 - 2.0 * s);
  float dc = 6.0 * s * (1.0 - s) * (ARM_AT.w - ARM_AT.z) / (ARM_AT.y - ARM_AT.x), il = inversesqrt(1.0 + dc * dc);
  vec4 a = vec4(abs(v - mix(ARM_AT.z, ARM_AT.w, k)) * il - mix(ARM_K.x, ARM_K.y, k) + max(ARM_AT.x - u, 0.0), ARM_K.z - u, (ARM_WAY + sign(m) * dc * vec2(ARM_WAY.y, -ARM_WAY.x)) * il);
  vec2 q = vec2(u, abs(v0)) - SIDE_AT.xy;
  float on = dot(q, SIDE_AT.zw), e = abs(q.x * SIDE_AT.w - q.y * SIDE_AT.z) - SIDE_W - 0.22 * sin(0.55 * on + 1.0) + max(on - 1.5, 0.0);
  return e < a.x ? vec4(e, -on, SIDE_AT.z * ARM_WAY + sign(m) * SIDE_AT.w * vec2(ARM_WAY.y, -ARM_WAY.x)) : a;
}
// how far along the nearer of them a place lies, and how far across it (m): what drifts on it is drawn out by that
vec2 armRun(vec2 w) {
  float u = dot(w, ARM_WAY), v0 = w.x * ARM_WAY.y - w.y * ARM_WAY.x, m = v0 < 0.0 ? -0.82 : 1.0, s = clamp((u - ARM_AT.x) / (ARM_AT.y - ARM_AT.x), 0.0, 1.0), k = s * s * (3.0 - 2.0 * s);
  float dc = 6.0 * s * (1.0 - s) * (ARM_AT.w - ARM_AT.z) / (ARM_AT.y - ARM_AT.x), v = (m * v0 - mix(ARM_AT.z, ARM_AT.w, k)) * inversesqrt(1.0 + dc * dc);
  vec2 q = vec2(u, abs(v0)) - SIDE_AT.xy;
  float on = dot(q, SIDE_AT.zw), e = q.x * SIDE_AT.w - q.y * SIDE_AT.z;
  return (abs(e) - SIDE_W + max(on - 1.5, 0.0) < abs(v) - mix(ARM_K.x, ARM_K.y, k) + max(ARM_AT.x - u, 0.0) ? vec2(on + 90.0, e) : vec2(u, v)) + (v0 < 0.0 ? 37.3 : 0.0);
}
#else
float streamHW(float x) { return STREAM_W + dot(WIDE_A, sin(WIDE_K * x + WIDE_P)); }
#endif
// across it at world w: x the signed distance from the centre line (m, + on the flow's left), y the
// half-width there, z the centre line's slope dz/dx
vec3 streamAt(vec2 w) { float dc = streamDC(w.x); return vec3((w.y - streamC(w.x)) * inversesqrt(1.0 + dc * dc), streamHW(w.x), dc); }
// how far along its course the centre line has run by x (m): the integral of sqrt(1 + dc^2), taken as
// 1 + 0.435 dc^2 (within 1% on average, 7% at worst), which integrates in closed form
float streamS(float x) {
  const vec3 A = BEND_A * BEND_K, K = BEND_K;
  vec3 th = K * x + BEND_P;
  float i2 = dot(A * A, vec3(0.5)) * x + dot(A * A, sin(2.0 * th) / (4.0 * K))
    + A.x * A.y * (sin(th.x - th.y) / (K.x - K.y) + sin(th.x + th.y) / (K.x + K.y))
    + A.x * A.z * (sin(th.x - th.z) / (K.x - K.z) + sin(th.x + th.z) / (K.x + K.z))
    + A.y * A.z * (sin(th.y - th.z) / (K.y - K.z) + sin(th.y + th.z) / (K.y + K.z));
  return x + 0.435 * i2;
}
// the centre line's run weighted by the half-width as it goes, the integral of hw ds (m^2): STREAM_W times
// its run (streamS) plus the integral of hw's waves (leaving out their small product with the bends).
// The current runs at k / hw along a streamline (streamFlow), so the time it takes to carry the
// surface anywhere grows as this does (streamDrift)
float streamHS(float x) { return STREAM_W * streamS(x) - dot(WIDE_A / WIDE_K, cos(WIDE_K * x + WIDE_P)); }
// the stream's own frame at world w, in metres: x along its course, y across it (s from streamAt).
// Along is the centre line's run (streamS) plus the slope times the distance across, so the two axes
// stand square to each other and to the course, and a metre is a metre both ways, at every bend
vec2 streamFrame(vec2 w, vec3 s) { return vec2(streamS(w.x) + s.z * s.x, s.x); }
// its current at world w (m/s, along its course): fastest in the middle and in the narrows, slowing
// toward the banks
vec2 streamFlow(vec2 w) {
  vec3 s = streamAt(w);
  float q = min(abs(s.x) / s.y, 1.0);
  return normalize(vec2(1.0, s.z)) * 0.75 * (1.25 / s.y) * (1.0 - 0.75 * q * q);
}
// how hard it bends at x (dc its slope there), -1..1: over 0 where its outer bank is on the left
float streamBend(float x, float dc) {
  float q = 2.4 * dot(BEND_A * BEND_K * BEND_K, sin(BEND_K * x + BEND_P)) * pow(1.0 + dc * dc, -1.5);
  return q / sqrt(1.0 + q * q);
}
// across its bed (s from streamAt, bend from streamBend): x how far from its deepest line (0) toward the bank (1),
// y how much of a bar it is there (0..1). The current swings wide in a bend: it cuts the bed deep close under
// the outer bank, and drops what it carries on the inside, where the bed shelves up gently as a bar
vec2 streamAcross(vec3 s, float bend) {
  float q = clamp(s.x / s.y, -1.0, 1.0), t = 0.4 * bend;
  return vec2(q > t ? (q - t) / (1.0 - t) : (t - q) / (1.0 + t), abs(bend) * smoothstep(0.0, 0.35, (t - q) * sign(bend)));
}
`
// How far out over its banks the Volcano's magma lies when it has risen L m (0 as it lies on a calm day): up to where the bank stands as
// high as that (lavaH), and where the bank is lower it spills over and creeps on in lobes. k: how high the bank is here, how far
// a lobe gets (0..1). (also lavaReach() in fields.js: keep the two in step)
const RISEN = /* glsl */ `
uniform vec4 uMagL; // how far it has risen (m), how far it had when the ash it laid bare was last covered, -, -
float lavaReach(float L, vec2 k) {
  if (L <= 0.0) return 0.0;
  return 0.34 * (0.5 - sin(asin(1.0 - 2.0 * min(L / k.x, 1.0)) / 3.0)) + max(L - k.x, 0.0) * (2.0 + 9.0 * k.y);
}
`
// The Volcano's river of magma (also lavaC() .. in fields.js: keep the two in step). As the Stream's, its course is in world
// xz (LAVA_LAND, the map's stretch of the noise, taken off first): the centre line z = lavaC(x), running toward +x and
// winding up to ~47° off it; its half-width wanders 1.2 .. 2.1 m
const LAVA = /* glsl */ `
const vec2 LAVA_LAND = vec2(-391.7, 268.3);
const float LAVA_W = 1.65; // its half-width where it is neither wide nor narrow: what its surface's pattern is drawn for
float lavaC(float x) { return 2.3 * sin(x * 0.19 + 2.4) + 1.1 * sin(x * 0.43 + 0.6) + 0.22 * sin(x * 0.8 + 4.0) - 1.35; }
float lavaDC(float x) { return 0.437 * cos(x * 0.19 + 2.4) + 0.473 * cos(x * 0.43 + 0.6) + 0.176 * cos(x * 0.8 + 4.0); }
float lavaHW(float x) { return LAVA_W + 0.32 * sin(x * 0.31 + 0.4) + 0.16 * sin(x * 0.83 + 2.0); }
// across it at world w (p the same in the map's noise): x the signed distance from the centre line (m, + on the flow's
// left), y the half-width there, z the centre line's slope dz/dx, w how far outside its edge w lies (m; less than 0 on
// the magma). The banks are lobes of cooled rock, so the edge is uneven
vec4 lavaAt(vec2 w, vec2 p) {
  float dc = lavaDC(w.x), hw = lavaHW(w.x), ac = (w.y - lavaC(w.x)) * inversesqrt(1.0 + dc * dc);
  return vec4(ac, hw, dc, abs(ac) - hw + 0.6 * (tfbm(p * 0.85 + vec2(3.0, 6.0)) - 0.5) + 0.2 * (tnoise(p * 2.9 + vec2(8.0, 1.0)) - 0.5));
}
// how far along its course the centre line has run by x (m), weighted by the half-width as it goes (/ LAVA_W): the
// surface is carried on evenly in this measure, so it runs faster in the narrows and slower where it is wide, and is
// drawn out or bunched up as it goes (as streamHS)
float lavaU(float x) {
  const vec3 A = vec3(0.437, 0.473, 0.176), K = vec3(0.19, 0.43, 0.8), P = vec3(2.4, 0.6, 4.0);
  vec3 th = K * x + P;
  float i2 = dot(A * A, vec3(0.5)) * x + dot(A * A, sin(2.0 * th) / (4.0 * K))
    + A.x * A.y * (sin(th.x - th.y) / (K.x - K.y) + sin(th.x + th.y) / (K.x + K.y))
    + A.x * A.z * (sin(th.x - th.z) / (K.x - K.z) + sin(th.x + th.z) / (K.x + K.z))
    + A.y * A.z * (sin(th.y - th.z) / (K.y - K.z) + sin(th.y + th.z) / (K.y + K.z));
  return x + 0.435 * i2 - 0.625611 * cos(0.31 * x + 0.4) - 0.116831 * cos(0.83 * x + 2.0);
}
// the magma's own frame at world w, in m (a from lavaAt): x along it, y across it, each square to the other, and the
// banks at y = -+LAVA_W wherever it is wide or narrow
vec2 lavaFrame(vec2 w, vec4 a) { return vec2(lavaU(w.x) + a.z * a.x * a.y / LAVA_W, a.x * LAVA_W / a.y); }
`
// the Dunes (duneAt below, and duneH in fields.js), all in m unless said. AT: where in the noise the map opens; H: how
// tall a ridge stands at its tallest; A: how far apart the ridges run; SWEEP, SF: how far their crests swing from side to
// side, and how fast (rad/m along them); FORK: how far every other ridge swings over to join its neighbour (1 all the
// way); BOW: how far their low ends reach ahead of the tall parts; HF: how fast their height comes and goes (rad/m); LO,
// HI: how little of that leaves bare ground, and how much a full height; LW: the climb from the flat to the crest; LL:
// how long the far side is, falling softly (LEE: how much steeper under the crest than at its foot), and SLIP: how much
// of it is instead the steep fall at the angle sand rests at (0..1), whose foot is a curve over FOOT of its height;
// MELT: over how much height ridges run together where they meet; WARP: how far all of it wanders; ROLL, SWELL: the roll
// of the ground under them; DIP: how far the hollows between them sink toward the dunes' feet, and BAYS: how uneven the
// ground is down there (both only there: rain gathers in them, and it gives the puddles their shores). DUSK: how gradually a slope turning from the sun goes into its own shade, and SHADE: how
// deep that is (1 as a cast shadow's)
export const DUNE = { AT: [84, 2], H: 1.2, A: 7.6, SWEEP: 1.9, SF: 0.2, FORK: 0.9, BOW: 0.8, HF: 0.2, LO: -0.7, HI: 0.85, LW: 6, LL: 5, LEE: 1.35, SLIP: 0.3, FOOT: 0.8, MELT: 0.18, WARP: 0.7, ROLL: 0.1, SWELL: 0.12, DIP: 0.07, BAYS: 0.05, DUSK: 0.16, SHADE: 0.75 }
// The Beach (beachAt below, and beach.js): pale sand with the open sea on one side, over a bit less than half of the map, and low dunes
// on the other, all in m. LAND: where in the noise it lies. Its middle line is z = the sum of A sin(K x + P), and MID: a bay facing the sea, that
// is -z (where the sun goes down). Out from it, on either side, its bends straighten: waves come in straight, and turn into the bay as
// they near it. S, and SA sin(SK x + SP): how far from that line the sea's edge lies at half tide, and G ..: a lagoon's behind it (so far off that there
// is none). SLOPE: how steeply the beach climbs out of the sea, through the tide's reach and a little on.
// CUSP: how far apart the scallops along it are, HORN: how far their points reach out. TIDE: how far the sea rises and falls about its middle.
// And its waves (SURF, below): RUN, how slowly they come in (s/m at the edge; faster farther out), UP and DOWN: how much of the time from one
// to the next the wash runs up the sand, and back (together over 1: the next meets the last of it)
export const BEACH = {
  LAND: [689.3, -815.8],
  A: [2.7, 0.7, 0.25], K: [0.185, 0.45, 0.93], P: [-0.6, 0.4, 2.6], MID: -1.75,
  S: -0.2, SA: [1.1, 0.3], SK: [0.16, 0.41], SP: [3.5, 1],
  G: 300, GA: [0, 0], GK: [0.15, 0.37], GP: [3.5, 4.2],
  SLOPE: 0.1, CUSP: 3.7, HORN: 0.36, TIDE: 0.16,
  RUN: 1.8, UP: 0.34, DOWN: 0.74,
}
// The Exotic Beach's windows round the middle (m across): its plan and the swell's way round it, and its columns' tops as they are
// seen from above; and the ways its two swells run (basalt.js)
export const HEADLAND = { PLAN: 96, TOPS: 64, THIN: 0.17, SWELL: [[-0.42, 0.9075], [0.31, -0.9507]] }
// Sand dug out of the Dunes, as their water sees it: a raked groove is lower ground, so a pool beside it runs into it
// (over a second or so, from the pool's side on), takes its shape, and drains out of it again as the pools dry.
// As the ground's own groove (snowDip), read off the same field through the same soft filter
const DUG = /* glsl */ `
uniform sampler2D uMow;
uniform vec4 uEditRect;
uniform vec4 uDug; // how deep a groove is to the water (m; 0 no pools, or nothing dug), the wind fills it in over, its clock, when what is dug now is full
float dugTexel(ivec2 t) {
  ivec2 sz = textureSize(uMow, 0);
  if (t.x < 0 || t.y < 0 || t.x >= sz.x || t.y >= sz.y) return 0.0;
  vec4 m = texelFetch(uMow, t, 0);
  return m.b <= 0.0 ? 0.0 : (1.0 - smoothstep(0.0, uDug.y, uDug.z - m.b)) * smoothstep(0.05, 1.5, uDug.w - m.a);
}
float dugRaw(vec2 xz) {
  vec2 p = (xz - uEditRect.xy) / uEditRect.zw * vec2(textureSize(uMow, 0)) - 0.5, f = fract(p);
  ivec2 i = ivec2(floor(p));
  float c = 0.0;
  int n = textureSize(uMow, 0).x > 0 ? 4 : 0; // (loops the compiler can't count, here and below: README, Compile time)
  for (int k = 0; k < n; k++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    c += (o.x > 0 ? f.x : 1.0 - f.x) * (o.y > 0 ? f.y : 1.0 - f.y) * dugTexel(i + o);
  }
  return c;
}
// a groove runs out as it goes under the Exotic Stream's river, which smooths its bed at once (h: the land there; as in snowDip)
#ifdef SALT
#define DUG_ON(h) smoothstep(-0.13, 0.05, h)
#elif defined(SEA)
#define DUG_ON(h) smoothstep(-0.12, 0.03, (h) - uMarsh.y)
#else
#define DUG_ON(h) 1.0
#endif
// how much lower it lies at xz (m)
float dugAt(vec2 xz) {
  if (uDug.x <= 0.0) return 0.0;
  float c = 0.0;
  int n = textureSize(uMow, 0).x > 0 ? 9 : 0;   // (in a loop the compiler can't count: README, Compile time)
  for (int i = 0; i < n; i++) {
    vec2 d = vec2(float(i % 3 - 1), float(i / 3 - 1));
    c += (2.0 - abs(d.x)) * (2.0 - abs(d.y)) * dugRaw(xz + d * 0.04);
  }
  return uDug.x * smoothstep(0.0, 1.0, c / 16.0);
}
// (whether any is within reach of xz: five cheap reads)
bool dugNear(vec2 xz) {
  if (uDug.x <= 0.0) return false;
  float c = 0.0;
  int n = textureSize(uMow, 0).x > 0 ? 5 : 0;
  for (int i = 0; i < n; i++) c += dugRaw(xz + (i == 0 ? vec2(0.0) : vec2((i & 1) > 0 ? 0.12 : -0.12, i < 3 ? 0.12 : -0.12)));
  return c > 0.0;
}
`
export const TNOISE = /* glsl */ `
float ihash(ivec2 c) {
  uvec2 u = uvec2(c + 32768);
  uint h = u.x * 374761393u + u.y * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float(h ^ (h >> 16u)) * (1.0 / 4294967296.0);
}
// (its cell's four corners hashed at once, each as ihash)
float tnoise(vec2 p) {
  vec2 fl = floor(p);
  uvec2 i = uvec2(ivec2(fl) + 32768);
  vec2 f = p - fl;
  vec2 u = f * f * (3.0 - 2.0 * f);
  uvec4 h = uvec4(i.x, i.x + 1u, i.x, i.x + 1u) * 374761393u + uvec4(i.y, i.y, i.y + 1u, i.y + 1u) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  vec4 v = vec4(h ^ (h >> 16u)) * (1.0 / 4294967296.0);
  return v.x + (v.y - v.x) * u.x + (v.z - v.x) * u.y + (v.x - v.y - v.z + v.w) * u.x * u.y;
}
float tfbm(vec2 p) {
  return tnoise(p) * 0.55 + tnoise(p * 2.03 + vec2(13.1, 5.2)) * 0.28 + tnoise(p * 4.1 + vec2(7.7, 1.3)) * 0.17;
}
`
// The Exotic Stream's banks (also saltAt() in fields.js: keep the two in step): a strip of pale sand along the water, now narrow,
// now broad, then the pink salt, and patches of scrub on the sand that the pink keeps clear of. w: world, p: the same in the map's
// noise. Gives how far outside the water's line w lies (m), how far into the pink, how far into a patch of scrub, and how far
// across from the river's middle (+ on the flow's left)
const SALTY = /* glsl */ `
vec4 saltAt(vec2 w, vec2 p) {
  float dc = streamDC(w.x), ac = (w.y - streamC(w.x)) * inversesqrt(1.0 + dc * dc), e = abs(ac) - streamHW(w.x);
  float wide = 0.3 + 0.5 * tnoise(p * 0.23 + vec2(7.0, 3.0)) + 0.2 * (tnoise(p * 0.8 + vec2(2.0, 9.0)) - 0.5) + 0.1 * (tnoise(p * 2.6 + vec2(5.0, 1.0)) - 0.5);
  float f = tnoise(p * 0.17 + vec2(21.0, 5.0)) + 0.26 * (tnoise(p * 0.6 + vec2(3.0, 14.0)) - 0.5) - 0.05 * max(e - 4.0, 0.0);
  float patchy = (f - 0.63) * 6.0;
  return vec4(e, e - wide, min(patchy, (e - wide - 0.15) * 1.4), ac);
}
`
export const TERRAIN = TNOISE + /* glsl */ `
float theight(vec2 p) {
  return (tfbm(p * 0.11 + vec2(4.0, 9.0)) - 0.5) * 1.1 + (tfbm(p * 0.32 + vec2(21.0, 0.0)) - 0.5) * 0.25;
}
// The Dunes (also duneH() in fields.js: keep the two in step). Soft ridges of sand across the wind (25°, as
// P.wind.dirDeg), one after another downwind and small enough that the game's camera takes in crest, hollow and the next.
// Each has a crest line of its own (duneRidge), sweeping from side to side, and a height that comes and goes along it;
// every other one swings over to join its neighbour and parts from it again, so they fork.
// Across a crest the sand climbs from the flat on one smooth curve up to it, and falls on a softer one, steepest just
// under the crest, partly at the angle dry sand comes to rest at (REPOSE, 32°). Where ridges meet they melt into one
// valley (DUNE_MELT), which dips toward their feet and is gently uneven, where rain gathers.
// hn: the height as a share of the ridge's own (0 the flat .. 1 the crest); amp: the ridge's height; lee: how far p
// lies past the crest, down the steep side (m; 0 or less on the windward side), and which part of the crest it is below
const vec2 DUNE_W = vec2(0.9063078, 0.4226183);
${Object.entries(DUNE).filter(([, v]) => typeof v === 'number').map(([k, v]) => `const float DUNE_${k} = ${v.toFixed(4)};`).join(' ')}
const float REPOSE = 0.63;
// ridge i at v along it: how far its crest lies past its row's line, and how tall it stands there (0..1)
vec2 duneRidge(int i, float v) {
  float p1 = 6.2832 * ihash(ivec2(i, 5)), p2 = 6.2832 * ihash(ivec2(i, 23)), p3 = 6.2832 * ihash(ivec2(i, 71)), fi = float(i);
  float n = 0.5 + 0.3 * sin(v * DUNE_HF + p1) + 0.24 * sin(v * DUNE_HF * 1.73 + p2) + 0.3 * (tnoise(vec2(v * DUNE_HF * 0.45 + 31.7 * ihash(ivec2(i, 9)), fi * 7.31 + 0.5)) - 0.5);
  float tall = smoothstep(DUNE_LO, DUNE_HI, n);
  // (every other ridge swings over to join its neighbour now and then, and parts from it again farther on)
  float fork = DUNE_FORK * DUNE_A * float(i & 1) * (ihash(ivec2(i, 131)) < 0.5 ? -1.0 : 1.0) * smoothstep(0.12, 0.92, 0.5 + 0.5 * sin(v * 0.135 + p2 + 1.7));
  return vec2(fork + DUNE_SWEEP * (0.62 * sin(v * DUNE_SF + p3 + 0.9 * fi) + 0.38 * sin(v * DUNE_SF * 1.9 + p1 + 2.1)) + DUNE_BOW * (1.0 - tall) * (1.0 - tall), tall);
}
// how high up the windward side is (t: 0 the crest .. 1 its foot)
float duneUp(float t) { return 0.5 + 0.5 * cos(3.14159265 * min(t, 1.0)); }
// and how high d m past a crest hz high, tall of the tallest
float duneDown(float d, float hz, float tall) {
  float soft = hz * pow(duneUp(d / (DUNE_LL * (0.5 + 0.5 * tall))), DUNE_LEE);
  float g = REPOSE * mix(0.35, 1.0, smoothstep(0.06, 0.4, tall)), rr = 0.05 + 1.1 * (1.0 - smoothstep(0.1, 0.5, tall));
  float s = hz - g * (d < rr ? 0.5 * d * d / rr : d - 0.5 * rr), ft = DUNE_FOOT * hz + 1e-4, o = max(ft - abs(s), 0.0);
  return mix(soft, min(hz, max(s, 0.0) + o * o / (4.0 * ft)), DUNE_SLIP);
}
float duneAt(vec2 p, out float hn, out float amp, out vec3 lee) {
  float u = dot(p, DUNE_W), v = dot(p, vec2(-DUNE_W.y, DUNE_W.x));
  u += DUNE_WARP * (tnoise(vec2(u * 0.17 + 7.3, v * 0.17 + 2.9)) - 0.5);
  v += 2.0 * DUNE_WARP * (tnoise(vec2(u * 0.11 + 41.7, v * 0.11 + 19.1)) - 0.5);
  float best = 0.0, sum = 0.0, row = floor(u / DUNE_A);
  amp = 0.0; lee = vec3(0.0);
  // (two rows either way: a ridge joining its neighbour comes that far)
  for (int k = -2; k <= 2; k++) {
    int i = int(row) + k;
    vec2 r = duneRidge(i, v);
    if (r.y <= 0.0) { sum += 1.0; continue; }
    // (how far past the crest p lies, straight across it: by how much the crest runs askew there)
    float skew = (duneRidge(i, v + 0.1).x - r.x) / 0.1, d = u - (float(i) + 0.5) * DUNE_A - r.x, tall = r.y, hz = DUNE_H * tall, e;
    if (d <= 0.0) e = hz * duneUp(-d / (DUNE_LW * (0.5 + 0.5 * tall)));
    else { d /= sqrt(1.0 + skew * skew); e = duneDown(d, hz, tall); }
    if (e > best) { best = e; amp = hz; lee = vec3(DUNE_SLIP * d, r.x, v); }
    // (the ridges run together in one smooth curve, so where two meet lies a soft valley: no crease, no ledge)
    sum += exp(e / DUNE_MELT);
  }
  float h = DUNE_MELT * log(sum / 5.0);
  hn = h / max(amp, 0.01);
  // (all on a slow, slight swell, the open ground rolling a little too, the finer roll turned across the broader one)
  vec2 r2 = vec2(0.8 * p.x + 0.6 * p.y, 0.8 * p.y - 0.6 * p.x);
  float hollow = 1.0 - smoothstep(0.0, 0.3, h);
  return h + hollow * (DUNE_BAYS * (tnoise(r2 * 0.75 + vec2(3.0, 61.0)) - 0.5) - DUNE_DIP) + (tfbm(p * 0.035 + vec2(5.0, 1.0)) - 0.5) * DUNE_SWELL + (0.6 * tnoise(p * 0.14 + vec2(31.0, 3.0)) + 0.6 * tnoise(r2 * 0.31 + vec2(12.0, 47.0)) - 0.6) * DUNE_ROLL;
}
float duneH(vec2 p, out float hn, out float amp) { vec3 lee; return duneAt(p, hn, amp, lee); }
// What has slid down a steep side (m, over the bare slope): here and there, by where on the brink it let go, a broad
// tongue of sand, thickening down to the foot. Between them it is smooth. (Only in how the sand catches the light, as
// the ripples are: coverBakeFrag)
float slideAt(vec3 lee, float amp) {
  float foot = amp / REPOSE;
  return 0.0125 * amp * smoothstep(0.45, 0.75, amp / DUNE_H) * smoothstep(0.5, 0.78, tnoise(lee.yz * 0.8 + vec2(3.0, 17.0))) * smoothstep(0.1, 0.7, lee.x / foot) * (1.0 - smoothstep(0.8, 1.0, lee.x / foot));
}
// Where dune grass grows (also in fields.js): the low ground between the dunes, thinning out up their
// slopes (and on low, flat dunes), in broad ragged patches; within them in tussocks, close-set where it
// grows best and scattered, one here and one there, where it barely does
// (bare: the lowest ground, where the rain stands, is left bare: the heights between which it thins out)
float duneVeg(vec2 p, vec2 bare) {
  float hn, amp, h = duneH(p, hn, amp);
  float low = (1.0 - smoothstep(0.04, 0.24, hn * amp / DUNE_H)) * smoothstep(bare.x, bare.y, h);
  float dens = low * smoothstep(0.5, 0.78, tfbm(p * 0.22 + vec2(17.0, 3.0)));
  float t0 = 0.73 - 0.36 * dens;
  return smoothstep(t0, t0 + 0.07, tfbm(p * 1.25 + vec2(5.0, 11.0))) * smoothstep(0.04, 0.2, dens);
}
// The Marsh (also marshH() in fields.js): low, nearly flat land with broad hollows (pools ~10-15 m
// across) that run into each other, gentler rises between, and a little hummocky detail on the banks.
// Under the pools' lowest line (-0.18 m, under the water at its lowest) their beds fall away, softly
// at first, so they shelve from the shallows to a deep middle (about a metre at the deepest; the
// water's levels, which go by the share of the land each leaves under water, are not changed by it)
float marshH(vec2 p) {
  float h = (tfbm(p * 0.062 + vec2(3.0, 8.0)) - 0.5) * 1.6 + (tfbm(p * 0.17 + vec2(11.0, 2.0)) - 0.5) * 0.5 + (tfbm(p * 0.47 + vec2(5.0, 1.0)) - 0.5) * 0.1;
  float x = max(-0.18 - h, 0.0);
  return h - 2.4 * x * x / (x + 0.04);
}
${COURSE}// the land: the channel (45 to 65 cm deep: shallower between the bends, a pool in each, with its deepest line
// toward the outer bank and a bar shelving up to the inner one: streamAcross), a bank rising
// 28 cm over its first 90 cm, then meadow, rising farther off into low hills (never under the bank, so
// the water stands only in the channel). w world xz, p the same in the map's noise
float streamH(vec2 w, vec2 p) {
  vec3 s = streamAt(w);
  float d = abs(s.x), e = d - s.y, bend = streamBend(w.x, s.z);
  vec2 k = streamAcross(s, bend);
  float bed = -0.62 * (0.74 + 0.34 * abs(bend)) * pow(max(1.0 - k.x * k.x, 0.0), 0.9 + 0.9 * k.y) + (tfbm(p * 0.9 + vec2(3.0, 1.0)) - 0.5) * 0.06 * (1.0 - smoothstep(0.6, 1.0, k.x));
  float bank = 0.28 * smoothstep(0.0, 0.9, e) + (tfbm(p * 0.5 + vec2(9.0, 4.0)) - 0.5) * 0.04 * smoothstep(0.2, 0.9, e);
  float hills = max(tfbm(p * 0.06 + vec2(2.0, 7.0)) - 0.3, 0.0) * 2.2 * smoothstep(1.5, 7.0, e);
  return (e < 0.0 ? bed : bank) + hills;
}
${LAVA}${RISEN}// The Volcano's land: the magma lies level at 0 in its channel, and rises over its banks in an eruption (uMagL). It has built its own banks out of what it spilled and
// what cooled at its sides: they rise a hand's breadth to two over a stride (lavaBank), and fall off behind to a plain of ash that
// rolls a little, with humps of older rock standing through it (lavaHump), and farther off low hills
float lavaBank(vec2 p) { return 0.14 + 0.3 * tnoise(p * 0.55 + vec2(31.0, 12.0)); }
float lavaHump(vec2 p) { return smoothstep(0.55, 0.76, tfbm(p * 0.42 + vec2(19.0, 5.0))); }
vec2 lavaLobe(vec2 p) { return vec2(lavaBank(p), smoothstep(0.25, 0.75, tnoise(p * 1.7 + vec2(3.0, 27.0)))); }
float lavaDry(float e, vec2 p) {
  if (e <= 0.0) return 0.0;
  float plain = 0.15 + 0.3 * (tfbm(p * 0.22 + vec2(5.0, 9.0)) - 0.5) + 0.2 * lavaHump(p) * smoothstep(0.7, 2.2, e);
  float hills = max(tfbm(p * 0.06 + vec2(2.0, 7.0)) - 0.3, 0.0) * 1.9 * smoothstep(2.0, 9.0, e);
  return smoothstep(0.0, 0.34, e) * mix(lavaBank(p), plain, smoothstep(0.45, 2.3, e)) + hills;
}
float lavaH(vec2 w, vec2 p) {
  float e = lavaAt(w, p).w, h = lavaDry(e, p), L = uMagL.x;
  if (L <= 0.0) return h;
  vec2 k = lavaLobe(p);
  float d = lavaReach(L, k) - e;
  return d <= 0.0 ? h : h + max(L - h, 0.0) * smoothstep(0.0, 0.03 + min(1.6 * max(L - k.x, 0.0), 0.14), d); // (where it has spilled over it ends in a rounded lip)
}
#ifdef SALT
${SALTY}// The Exotic Stream's land (also saltH() and saltVeg() in fields.js: keep the two in step). A smooth bed of sand, shelving gently
// from both banks; low banks; and beyond them a plain, nearly flat, the salt lying a little lower than the sand round it
float saltH(vec2 w, vec2 p) {
  vec3 s = streamAt(w);
  vec4 a = saltAt(w, p);
  // (nowhere steeper than the game's camera looks down: a steeper bank would hide the bed at its foot, and show a hard lip)
  float t = 0.15 * streamBend(w.x, s.z), e = a.x, q = clamp(s.x / s.y, -1.0, 1.0), k = q > t ? (q - t) / (1.0 - t) : (t - q) / (1.0 + t);
  float bed = -0.33 * s.y * pow(1.0 - k * k, 1.5);
  float land = 0.2 * smoothstep(0.0, 0.85, e) - 0.045 * smoothstep(-0.5, 0.5, a.y) + 0.07 * smoothstep(0.0, 0.9, a.z) + (tfbm(p * 0.3 + vec2(9.0, 4.0)) - 0.5) * 0.09 * smoothstep(0.3, 1.6, e);
  return (e < 0.0 ? bed : land) + max(tfbm(p * 0.05 + vec2(2.0, 7.0)) - 0.36, 0.0) * 1.7 * smoothstep(6.0, 18.0, e);
}
// where its grass grows, as duneVeg: out of the pink itself, thick in patches, and in a low strip here and there along its shore
float saltVeg(vec2 w, vec2 p) {
  vec4 a = saltAt(w, p);
  float strip = smoothstep(0.1, 0.35, a.y) * (1.0 - smoothstep(0.8, 1.4, a.y)) * smoothstep(0.52, 0.66, tnoise(p * 0.31 + vec2(17.0, 8.0)));
  float dens = max(smoothstep(0.0, 0.8, a.z), 0.75 * strip), t0 = 0.72 - 0.42 * dens;
  return smoothstep(t0, t0 + 0.07, tfbm(p * 1.25 + vec2(5.0, 11.0))) * smoothstep(0.04, 0.2, dens);
}
#endif
#ifdef LAND
#if LAND == 7
// The Beach's land (also beachAt() .. beachVeg() in beach.js: keep the two in step). All of it goes by two distances (m): how far out to
// sea from where the sea stands at half tide w lies (e), and how far in from the lagoon's edge (l). The beach climbs a hand's breadth to
// the metre through all the tide reaches, so how high a place lies is as good a measure of how far the water has to come as the distance is
const vec2 BEACH_LAND = ${glVec(BEACH.LAND)};
const vec3 BCH_A = ${glVec(BEACH.A)}, BCH_K = ${glVec(BEACH.K)}, BCH_P = ${glVec(BEACH.P)};
const vec4 BCH_WA = ${glVec([...BEACH.SA, ...BEACH.GA])}, BCH_WK = ${glVec([...BEACH.SK, ...BEACH.GK])}, BCH_WP = ${glVec([...BEACH.SP, ...BEACH.GP])};
float bmin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
vec2 beachAt(vec2 w, vec2 p) {
  vec3 th = BCH_K * w.x + BCH_P;
  float off = smoothstep(3.0, 15.0, abs(dot(BCH_A, sin(th)) + ${glNum(BEACH.MID)} - w.y)), q = 1.0 - 0.8 * off;
  vec3 a = BCH_A * vec3(1.0 - 0.6 * off, 1.0 - off, 1.0 - off);
  float dc = dot(a * BCH_K, cos(th)), d = (dot(a, sin(th)) + ${glNum(BEACH.MID)} - w.y) * inversesqrt(1.0 + dc * dc);
  vec4 wide = BCH_WA * sin(BCH_WK * w.x + BCH_WP);
  float e = d - ${glNum(BEACH.S)} - q * (wide.x + wide.y) + 0.9 * (tnoise(p * 0.23 + vec2(7.0, 3.0)) - 0.5);
  // the scallops: round bays between horns that point out to sea, no two alike, gone a little way under water
  float s = sin(3.14159265 * (w.x + 1.1 * tnoise(vec2(p.x * 0.23 + 3.0, 12.0))) / ${glNum(BEACH.CUSP)}), horn = 0.7 - 1.4 * s * s; // (round, points and bays alike: come to a point, each was a crease up the sand)
  e -= ${glNum(BEACH.HORN)} * horn * (0.35 + tnoise(p * 0.17 + vec2(19.0, 5.0))) * (1.0 - smoothstep(0.4, 3.0, e)) * smoothstep(-3.7, -2.0, e);
  return vec2(e, ${glNum(BEACH.G)} + q * (wide.z + wide.w) + d + 1.3 * (tnoise(p * 0.21 + vec2(2.0, 27.0)) - 0.5) + 0.5 * (tnoise(p * 0.7 + vec2(9.0, 1.0)) - 0.5));
}
// how well grass grows there before its tussocks are counted: on the high sand, in broad ragged patches
float beachDens(vec2 a, vec2 p) {
  float f = tnoise(p * 0.24 + vec2(21.0, 5.0)) + 0.34 * (tnoise(p * 0.71 + vec2(3.0, 14.0)) - 0.5);
  return smoothstep(-3.1, -4.3, a.x) * smoothstep(4.1, 5.4, a.y) * smoothstep(0.36, 0.66, f);
}
float beachH(vec2 w, vec2 p) {
  vec2 a = beachAt(w, p);
  float e = a.x, l = a.y;
  float sea = e < 0.0 ? -${glNum(BEACH.SLOPE)} * e : -0.36 * (1.0 - exp(-e / 3.6)) - 1.25 * smoothstep(4.5, 15.0, e);
  float lag = l > 0.0 ? 0.058 * l + 0.035 * max(l - 2.2, 0.0) : -0.3 * (1.0 - exp(l / 5.0)) - 0.4 * smoothstep(6.0, 17.0, -l);
  // (inland it goes over into low soft dunes)
  float dunes = smoothstep(5.0, 16.0, -e) * (0.25 + 0.9 * (tfbm(p * 0.15 + vec2(9.0, 23.0)) - 0.5));
  float h = bmin(bmin(sea, lag, 0.14), 0.43 + 0.16 * (tnoise(p * 0.13 + vec2(6.0, 31.0)) - 0.5) + dunes, 0.16);
  h += 0.2 * beachDens(a, p) + 0.07 * (tfbm(p * 0.45 + vec2(4.0, 8.0)) - 0.5) * smoothstep(0.18, 0.4, h);
  // (the beds: the sea's in low broad banks, the lagoon's in flats and pools)
  return h + 0.16 * (tfbm(p * 0.21 + vec2(14.0, 2.0)) - 0.5) * smoothstep(0.8, 4.0, e) + 0.3 * (tfbm(p * 0.19 + vec2(1.0, 16.0)) - 0.47) * smoothstep(0.2, 3.5, -l);
}
// where its grass stands, as duneVeg: in tussocks
float beachVeg(vec2 w, vec2 p) {
  float dens = beachDens(beachAt(w, p), p), t0 = 0.7 - 0.26 * dens;
  return (0.56 + 0.3 * dens) * smoothstep(t0, t0 + 0.1, tfbm(p * 1.25 + vec2(5.0, 11.0))) * smoothstep(0.04, 0.2, dens);
}
#endif
#endif
// where grass has taken hold in the ash (also lavaVeg() in fields.js), as duneVeg: off the hot banks and the bare humps,
// in broad ragged patches, and in tussocks within them
float lavaVeg(vec2 w, vec2 p) {
  float e = lavaAt(w, p).w, low = smoothstep(0.3, 1.2, e) * (1.0 - 0.6 * lavaHump(p));
  float dens = low * smoothstep(0.4, 0.68, tfbm(p * 0.22 + vec2(17.0, 3.0)));
  dens = max(dens, 0.45 * smoothstep(0.2, 0.55, e) * (1.0 - smoothstep(0.9, 1.9, e))); // (a few tufts all along its banks, up on them)
  float t0 = 0.73 - 0.36 * dens;
  return smoothstep(t0, t0 + 0.07, tfbm(p * 1.25 + vec2(5.0, 11.0))) * smoothstep(0.04, 0.2, dens);
}
#ifdef LAND
#if LAND == 5
// The Exotic Dunes (also exoBase() .. exoVeg() in exotic.js: keep the two in step): a plain, nearly flat. Where its rocks stand
// is laid out there, and what they do to the sand, the mineral and the grass round them comes from it as the map's plan
// (w: world, p: the same in the map's noise)
const vec2 EXO_LAND = vec2(233.9, 611.3);
uniform sampler2D uPlan; // r the sand banked against the rocks (m), g how thick the mineral lies, b how well grass grows, a how near the rocks are
float exoBase(vec2 p) {
  vec2 q = vec2(dot(p, DUNE_W), dot(p, vec2(-DUNE_W.y, DUNE_W.x)));
  return (tfbm(p * 0.08 + vec2(4.0, 9.0)) - 0.5) * 0.5 + (tnoise(q * vec2(0.1, 0.36) + vec2(31.0, 7.0)) - 0.5) * 0.12;
}
// (each of its points weighs on the nine round it, so nothing in it has an edge)
vec4 exoPlan(vec2 w) {
  int N = textureSize(uPlan, 0).x;
  vec2 p = (w / 52.0 + 0.5) * float(N) - 0.5, i = floor(p + 0.5), f = p - i;
  if (N < 3 || any(lessThan(i, vec2(1.0))) || any(greaterThan(i, vec2(float(N - 2))))) return vec4(0.0);
  vec2 W[3] = vec2[3](0.5 * (0.5 - f) * (0.5 - f), 0.75 - f * f, 0.5 * (0.5 + f) * (0.5 + f));
  vec4 s = vec4(0.0);
  for (int k = 0; k < 9; k++) s += W[k % 3].x * W[k / 3].y * texelFetch(uPlan, ivec2(i) + ivec2(k % 3 - 1, k / 3 - 1), 0);
  return s;
}
float exoH(vec2 w, vec2 p) { return exoBase(p) + exoPlan(w).r; }
// where its grass can grow (0..1): in tussocks, by the rocks
float exoVeg(vec2 w, vec2 p) {
  float dens = exoPlan(w).b, t0 = 0.73 - 0.36 * dens;
  return smoothstep(t0, t0 + 0.07, tfbm(p * 1.25 + vec2(5.0, 11.0))) * smoothstep(0.04, 0.2, dens);
}
#endif
#if LAND == 8
// The Exotic Beach: a headland of basalt columns. All of it is worked out in basalt.js and read here as pictures: its plan, and its
// columns' tops as they are seen from above
uniform sampler2D uShoreP; // r how high the stone lies, smoothly (m), g how far out from its edge (m), b how well grass grows
uniform sampler2D uColT;   // r how high (m), g how far in from the column's rim (m), b the column's own number (columnFrag)
uniform vec4 uColTR;
vec4 headland(vec2 w) { return textureLod(uShoreP, w / ${HEADLAND.PLAN.toFixed(1)} + 0.5, 0.0); }
// where its grass can grow (0..1) (also basaltVeg() in basalt.js: keep the two in step)
float basaltVeg(vec2 w) {
  float dens = headland(w).b;
  return clamp(1.12 * dens + 1.1 * (tfbm(w * 1.25 + vec2(5.0, 11.0)) - 0.5), 0.0, 1.0) * smoothstep(0.02, 0.14, dens);
}
#endif
#endif
#ifdef LAND
#if LAND == 9
// The rocky maps: their land is laid out in crags.js, rocks and all, and read from there as the map's plan (keep cragPlan, cragVeg in step with cragAt, cragVeg)
const vec2 CRAG_LAND = vec2(811.7, -402.3);
uniform sampler2D uPlan; // r how high the land lies (m), g how well grass grows (0..1), b how rocky it is round here (0..1), a how steep
// where in the plan (its points) a place w lies. Past its end it is read back again, as in a mirror: from the hilltops one sees further than that
vec2 landFold(vec2 w, int N) {
  vec2 p = abs((w / 80.0 + 0.5) * float(N) - 1.5) + 1.0;
  return clamp(float(N - 2) - abs(float(N - 2) - p), 1.0, float(N - 2));
}
vec4 cragPlan(vec2 w) {
  int N = textureSize(uPlan, 0).x;
  vec2 p = landFold(w, N), i = min(floor(p + 0.5), float(N - 2)), f = p - i;
  vec2 W[3] = vec2[3](0.5 * (0.5 - f) * (0.5 - f), 0.75 - f * f, 0.5 * (0.5 + f) * (0.5 + f));
  vec4 s = vec4(0.0);
  for (int k = 0; k < 9; k++) s += W[k % 3].x * W[k / 3].y * texelFetch(uPlan, ivec2(i) + ivec2(k % 3 - 1, k / 3 - 1), 0);
  return s;
}
// where the tussocks can grow on the sand (0..1)
float cragVeg(vec2 w, vec2 p) {
  float dens = cragPlan(w).g, t0 = 0.73 - 0.36 * dens;
  return smoothstep(t0, t0 + 0.07, tfbm(p * 1.25 + vec2(5.0, 11.0))) * smoothstep(0.04, 0.2, dens);
}
#endif
#endif
// the land's height: 0 the rolling hills of the Meadow and the Snowfield, 1 the Dunes, 2 the Marsh,
// 3 the Stream, 4 the Volcano, 5 the Exotic Dunes, 6 the Exotic Stream, 7 the Beach, 8 the Exotic Beach, 9 the rocky maps
// (LAND: set by the material, so a shader holds only its own map's land)
#ifdef LAND
float landHeight(vec2 p) {
#if LAND == 9
  return cragPlan(p - CRAG_LAND).r;
#elif LAND == 8
  return headland(p).r;
#elif LAND == 7
  return beachH(p - BEACH_LAND, p);
#elif LAND == 6
  return saltH(p - STREAM_LAND, p);
#elif LAND == 5
  return exoH(p - EXO_LAND, p);
#elif LAND == 4
  return lavaH(p - LAVA_LAND, p);
#elif LAND == 3
  return streamH(p - STREAM_LAND, p);
#elif LAND == 2
  return marshH(p);
#elif LAND == 1
  float hn, amp;
  return duneH(p, hn, amp);
#else
  return theight(p);
#endif
}
#endif
`

// ---- bakes: fullscreen passes over a field window -------------------------------------------
export const bakeVert = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

export const terrainBakeFrag = TERRAIN + /* glsl */ `
uniform vec4 uRect;
uniform float uTexel;
uniform vec2 uLand; // where in the noise this map's country lies
in vec2 vUv;
out vec4 o;
float lh(vec2 p) {
#if LAND == 1
  float hn, amp;
  return duneH(p, hn, amp);
#else
  return landHeight(p);
#endif
}
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw + uLand;
  float e = uTexel;
  // the height here (i 4), and a texel to either side along x (0, 1) and z (2, 3) for the slope
  float h = 0.0;
  vec2 g = vec2(0.0);
  int n = e > 0.0 ? 5 : 0; // (always 5: see LOOPS)
  for (int i = 0; i < n; i++) {
    vec2 a = i > 3 ? vec2(0.0) : (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
    float y = lh(p + a * e);
    if (i > 3) h = y; else g += a * y;
  }
#ifdef HEADS
  // (the turf on the heads of the Rocky Falls' rock: each of those leans one way or another, and with the sun low its grass would be black on every one that leans away. It is lit as if they lay more level)
  if (h < -1.5) g *= 0.4;
#endif
  o = vec4(h, normalize(vec3(-g.x, 2.0 * e, -g.y)));
}
`

// The Exotic Beach's columns as they are seen from above (their mesh: basalt.js), drawn as the map opens: as its terrain (the height, and the way
// it faces), and finer, with which column is where (TOPS: r how high, g how far in from its rim, b its own number)
export const columnVert = /* glsl */ `
uniform vec4 uRect;
in vec4 aCol;
in vec2 aRim;
out vec3 vN;
out vec3 vTop;
void main() {
  vN = normal;
  vTop = vec3(position.y, aRim.x, aCol.w);
  gl_Position = vec4((position.xz - uRect.xy) / uRect.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const columnFrag = /* glsl */ `
in vec3 vN;
in vec3 vTop;
out vec4 o;
void main() {
#ifdef TOPS
  o = vec4(vTop, 1.0);
#else
  o = vec4(vTop.x, normalize(vN));
#endif
}
`

// How the Beach's sea lies to its shore, baked as the map opens: r how far out to sea from where its edge is at half tide (m), g how far
// in from the lagoon's, ba the way in to the shore
export const shoreBakeFrag = TERRAIN + /* glsl */ `
uniform vec4 uRect;
uniform vec2 uLand;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 w = uRect.xy + vUv * uRect.zw, a = vec2(0.0), g = vec2(0.0);
  int n = uRect.z > 0.0 ? 5 : 0; // (always 5: see LOOPS)
  for (int i = 0; i < n; i++) {
    vec2 d = i > 3 ? vec2(0.0) : (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
    vec2 b = beachAt(w + d * 0.35, w + d * 0.35 + uLand);
    if (i > 3) a = b; else g -= d * b.x;
  }
  o = vec4(a, g / max(length(g), 1e-4));
}
`

// White water in the round, for the Beach's breaking waves (seaFrag): a block of heaps that repeats every FROTH m, drawn a slice at a time.
// r broad heaps, g some half as wide, b half of that again, each round on top with soft creases between, and none quite a ball; 0..1
const FROTH = 0.72
export const frothFrag = /* glsl */ `
uniform float uZ;
uniform int uCount; // (27, in a loop the compiler can't count: README, Compile time)
in vec2 vUv;
out vec4 o;
vec3 hash3(ivec3 c, int n, uint seed) {
  uvec3 u = uvec3((c % n + n) % n);
  uint h = u.x * 374761393u + u.y * 668265263u + u.z * 2246822519u + seed * 3266489917u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h = (h ^ (h >> 16u)) * 2654435769u;
  h ^= h >> 15u;
  return vec3(h & 1023u, (h >> 10u) & 1023u, (h >> 20u) & 1023u) / 1023.0;
}
void main() {
  vec3 p = vec3(vUv, uZ);
  // (each a little out of round)
  p += 0.035 * sin(6.28318 * (p.yzx * 2.0 + vec3(0.1, 0.4, 0.7))) + 0.02 * sin(6.28318 * (p.zxy * 5.0 + vec3(0.8, 0.2, 0.5)));
  vec3 r = vec3(1.0);
  for (int j = 0; j < uCount / 9; j++) {
    int n = 4 << j;
    vec3 q = p * float(n);
    ivec3 i = ivec3(floor(q));
    float sum = 0.0;
    for (int k = 0; k < uCount; k++) {
      ivec3 c = i + ivec3(k % 3, (k / 3) % 3, k / 9) - 1;
      vec3 d = vec3(c) + 0.1 + 0.8 * hash3(c, n, uint(7 + n)) - q;
      sum += exp(-11.0 * dot(d, d));
    }
    r = j == 0 ? vec3(1.0 + log(sum) / 11.0 / 0.6, r.yz) : j == 1 ? vec3(r.x, 1.0 + log(sum) / 11.0 / 0.6, r.z) : vec3(r.xy, 1.0 + log(sum) / 11.0 / 0.6);
  }
  o = vec4(r, 1.0);
}
`

// The Beach's waves (also surfPhase() .. washRise() in beach.js: keep the two in step). They come in from deep water one after another, each
// crest a line along the shore, a little uneven, slower the shallower it gets, till it can stand no higher and breaks; and what is left of
// it runs up the sand and back. Everything goes by the time: where a wave is, how large, when its wash was here (needs TNOISE)
const SURF = /* glsl */ `
uniform sampler2D uShore;  // (shoreBakeFrag)
uniform vec4 uShoreRect;
uniform vec4 uSurf;   // the waves' clock (how many have come in), s from one to the next, how high they stand as they break (m), how far up the sand they run (m of height)
uniform vec4 uSurf2;  // how far out from its middle the sea's edge lies now (m), how much foam they leave, how rough the sea is (0 calm .. 1 a storm), -
const float UP = ${glNum(BEACH.UP)}, DOWN = ${glNum(BEACH.DOWN)}, RUN = ${glNum(BEACH.RUN)};
vec4 shoreAt(vec2 xz) { return textureLod(uShore, clamp((xz - uShoreRect.xy) / uShoreRect.zw, vec2(0.002), vec2(0.998)), 0.0); }
// (1 on the beach's slope and out from it, 0 up on the bar, where it levels out, and past its crest, on the lagoon's side: no waves come
// there. A storm's wash that went by the height alone lay in the hollows on top of it)
float seaward(vec4 sh) { return smoothstep(0.7, 1.7, sh.x + sh.y) * smoothstep(-4.6, -3.6, sh.x); }
// how long before one reaches the edge it is x m out from it, in waves
float surfLag(float x) { return 2.0 * RUN * (sqrt(max(x, 0.0) + 1.0) - 1.0) / uSurf.y; }
// how many have come by, x m out and s m along the shore: whole as a crest passes
float surfPhase(float x, float s) {
  float p = uSurf.x + surfLag(x) + 0.02 * s;
  return p + 0.5 * (tnoise(vec2(s * 0.13 + 5.0, p * 0.55)) - 0.5);
}
// how large the i-th is there (about 1): some are larger than others, in sets, and each is uneven along its length
float surfSize(float i, float s) {
  return (1.0 + 0.16 * sin(2.4 * i) + 0.14 * sin(0.83 * i)) * (0.6 + 0.8 * tnoise(vec2(s * 0.21 + 3.0, mod(i, 997.0) * 5.37)));
}
// where the edge of its wash stands (m over the level), f of the time between two waves after it came to the edge: up to R, and back below the level
float washRise(float R, float f) {
  float a = f < UP ? 1.0 - f / UP : pow(clamp((f - UP) / DOWN, 0.0, 1.0), 0.85);
  return R * (1.0 - 1.15 * a * a);
}
`

// the painted colour field: big masses, mid variation, teal clusters (off by default), yellow
// flushes, streaks along the comb, plus hand painting (uHand, fixed edit window); in alpha, the lie
// of the snow's drifts (on the Dunes: where dune grass can grow)
export const paintBakeFrag = NOISE + TERRAIN + /* glsl */ `
uniform vec4 uRect;
uniform vec4 uEditRect;
uniform vec4 uPaintA; // largeScale, largeLo, largeHi, medScale
uniform vec4 uPaintB; // medAmt, darkScale, darkThresh, darkAmt
uniform vec4 uPaintC; // yellowScale, yellowThresh, yellowAmt, edge
uniform vec4 uStreak; // scale, amount, stretch, -
uniform vec4 uComb;   // base dir (rad), turn (rad), flow scale, -
uniform sampler2D uHand;
uniform vec2 uLand; // where in the noise this map's country lies
uniform vec2 uBare; // (duneVeg)
in vec2 vUv;
out vec4 o;
void main() {
  vec2 w = uRect.xy + vUv * uRect.zw, p = w + uLand;
  float e = max(uPaintC.w, 1e-3);
  float t = mix(uPaintA.y, uPaintA.z, smoothstep(0.3, 0.7, fbm(p * uPaintA.x + 3.1)));
  t += (fbm(p * uPaintA.w + 11.7) - 0.5) * uPaintB.x;
  t -= smoothstep(uPaintB.z - e, uPaintB.z + e, fbm(p * uPaintB.y + 31.0)) * uPaintB.w;
  // light flushes fade in softly (4x the patch edge) so they read as sun warmth, not stains
  t += smoothstep(uPaintC.y - 4.0 * e, uPaintC.y + 4.0 * e, fbm(p * uPaintC.x + 77.0)) * uPaintC.z;
  // comb: the grass's resting lean follows a slowly turning flow field (the combed look)
  float ang = uComb.x + (fbm(p * uComb.z + 57.0) - 0.5) * 2.0 * uComb.y;
  vec2 cd = vec2(cos(ang), sin(ang));
  // streaks: tone noise stretched along the comb, like brush strokes laid with the grain
  vec2 q = vec2(dot(p, cd) * uStreak.x, dot(p, vec2(-cd.y, cd.x)) * uStreak.x * uStreak.z);
  t += (fbm(q + 91.0) - 0.5) * uStreak.y;
  vec2 hu = (w - uEditRect.xy) / uEditRect.zw;
  if (all(greaterThan(hu, vec2(0.0))) && all(lessThan(hu, vec2(1.0)))) t += clamp(texture(uHand, hu).r, -0.6, 0.6);
  // the lie of the snow (only snow reads it): soft drifts over metres, high where it piles up
#if LAND == 1
  float lie = duneVeg(p, uBare);
#elif LAND == 4
  float lie = lavaVeg(p - LAVA_LAND, p);
#elif LAND == 5
  float lie = exoVeg(w, p);
#elif LAND == 6
  float lie = saltVeg(w, p);
#elif LAND == 7
  float lie = beachVeg(w, p);
#elif LAND == 8
  float lie = basaltVeg(w);
#elif LAND == 9 && GROWS == 2
  float lie = cragVeg(w, p);
#elif LAND == 9 && GROWS == 1
  float lie = cragPlan(w).g;
#elif LAND == 9
  float lie = clamp((fbm(p * 0.18 + 41.0) * 0.65 + fbm(p * 0.55 + 63.0) * 0.35) * 0.72 + 0.62 * (1.0 - cragPlan(w).g) - 0.06, 0.0, 1.0); // (deep where hardly any grass grows)
#else
  float lie = fbm(p * 0.18 + 41.0) * 0.65 + fbm(p * 0.55 + 63.0) * 0.35;
#endif
  o = vec4(t, cd, lie);
}
`

// The Dunes' ground cover, baked as its window follows the focus: where grass stands through the sand and how the
// sand lies. The grass stands in tussocks, round clumps each with a middle and a ragged rim, thick together where
// it can grow well (the paint map's alpha) and scattered singly toward a patch's edge.
//   r  how far a tussock stands here (0 .. ~1.2, highest in its middle); it shows where that is over the map's
//      threshold (uSandK.x), so as sand heaps up the small ones go under first and the big ones shrink
//   g  the same reaching wider: how near a tussock is (the shade at its foot)
//   ba the slope of the sand's own relief (x, z): the land itself, finer than the ground's grid, so a crest keeps
//      its edge; and round each tussock what the wind does there: the sand it holds in a low mound, and the
//      tail that settles in its lee
export const coverBakeFrag = LOOPS + NOISE + TERRAIN + /* glsl */ `
uniform vec4 uRect;
uniform vec2 uLand;
uniform vec2 uWindDir;
uniform sampler2D uPaint;
uniform vec4 uPaintRect;
in vec2 vUv;
out vec4 o;
// how well grass grows round p
float growsAt(vec2 p) { return textureLod(uPaint, (p - uLand - uPaintRect.xy) / uPaintRect.zw, 0.0).a * (0.72 + 0.28 * vnoise(p * 0.8 + 5.3)); }
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw + uLand;
  // the tussocks: one to a cell at most, off its middle (every one within 0.96 m of p is looked at, and what they
  // do to the sand ends there)
  const float C = 0.6;
  float q = 0.0, near = 0.0;
  vec2 cell = floor(p / C + 0.5), wp = vec2(-uWindDir.y, uWindDir.x), lee = vec2(0.0);
  float fray = vnoise(p * 7.0) - 0.5 + 0.6 * (vnoise(p * 17.0) - 0.5);
  int n16 = LOOP_N(uPaint, 16);
  for (int i = 0; i < n16; i++) {
    vec2 c = cell + vec2(float((i & 3) - 2), float((i >> 2) - 2));
    vec2 at = (c + 0.1 + 0.8 * vec2(hash12(c + 3.1), hash12(c + 7.7))) * C, v = p - at;
#if LAND == 8
    float peak = 1.3 * growsAt(at) - 0.5 * hash12(c + 1.3), r = C // (here and there one by itself, where it grows less well)
#else
    float peak = 1.2 * growsAt(at) - 0.3 * hash12(c + 1.3), r = C
#endif
     * (0.55 + 0.4 * hash12(c + 9.1)), d = length(v) / r;
    q = max(q, peak - 0.5 * d * d * (1.0 + 0.7 * fray));
    float ends = 1.0 - smoothstep(0.45, 0.95, length(v));
    near = max(near, (peak - 0.3 * max(d - 0.6, 0.0)) * ends);
    // (the slopes of: a tail that starts at its middle, is highest half a radius downwind and dies out over
    // three or four; and a mound)
    float stands = smoothstep(0.4, 0.9, peak);
    float a = max(dot(v, uWindDir) / (0.6 * r) + 0.2, 0.0), b = dot(v, wp) / (0.62 * r);
    float tail = 0.05 * stands * exp(1.0 - a - b * b) * ends;
    lee += uWindDir * tail * (1.0 - a) / (0.6 * r) * step(1e-4, a) - wp * tail * a * 2.0 * b / (0.62 * r);
    lee -= v / (r * r) * 0.09 * stands * exp(-d * d);
  }
  // the land's slope, from its height to either side
  const float E = 0.09;
  vec2 g = vec2(0.0);
#if LAND == 8
  // (on stone nothing drifts. It roots in the joints between the columns first, and closes over their tops only where it grows well)
  {
    vec2 w = p - uLand;
    float rim = textureLod(uColT, (w - uColTR.xy) / uColTR.zw, 1.0).g, open = 1.0 - smoothstep(0.35, 0.9, headland(w).b);
    q -= 0.55 * open * smoothstep(0.03, 0.14, rim);
    near -= 0.4 * open * smoothstep(0.05, 0.2, rim);
    lee = vec2(0.0);
  }
  int n4 = 0;
#else
  int n4 = LOOP_N(uPaint, 4);
#endif
  for (int i = 0; i < n4; i++) {
    vec2 a = (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
#if LAND >= 4
    g += a * landHeight(p + a * E);
#else
    float hn, amp;
    vec3 at;
    float h = duneAt(p + a * E, hn, amp, at);
    // (gone toward the hollow: there the next ridge is the nearer, whose slides lie elsewhere, and the step showed as a dark streak)
    g += a * (h + (at.x > 0.0 && amp > 0.45 * DUNE_H ? slideAt(at, amp) * smoothstep(0.2, 0.45, hn) : 0.0));
#endif
  }
  o = vec4(q, near, g / (2.0 * E) + lee);
}
`

// ---- the Exotic Dunes' rocks and its mineral (formations.js) ---------------------------------------------
// A rock's shape is worked out once and kept as a picture of a half sphere of directions, seen from the middle of its
// foot: formDir gives the way a point of that picture looks (e: -1 .. 1 both ways), straight up in its middle and out along the
// ground all round its edge
const FORM = LOOPS + TERRAIN + /* glsl */ `
uniform sampler2D uForm; // a row to a shape: three bodies of 12 planes (which way it faces, how far off it lies), then its numbers (formations.js: table)
uniform int uShape;
vec3 formDir(vec2 e) {
  vec2 p = vec2(e.x + e.y, e.x - e.y) * 0.5;
  return normalize(vec3(p.x, max(1.0 - abs(p.x) - abs(p.y), 0.0), p.y));
}
float fh(ivec3 c, int s) { return ihash(ivec2(c.x + 71 * c.z + 17 * s, c.y + 113 * c.z - 29 * s)); }
float fn(vec3 p, int s) {
  vec3 fl = floor(p), f = p - fl, u = f * f * (3.0 - 2.0 * f);
  ivec3 i = ivec3(fl);
  float a = 0.0;
  int n = LOOP_N(uForm, 8);
  for (int k = 0; k < n; k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, k >> 2);
    vec3 w = mix(1.0 - u, u, vec3(o));
    a += w.x * w.y * w.z * fh(i + o, s);
  }
  return a;
}
// broken faces: a point to a cell, and round each the surface cut off flat its own way
float chip(vec3 p, int s) {
  vec3 fl = floor(p), f = p - fl;
  ivec3 i = ivec3(fl);
  float sw = 0.0, sum = 0.0;
  int n = LOOP_N(uForm, 27);
  for (int k = 0; k < n; k++) {
    ivec3 c = ivec3(k % 3, (k / 3) % 3, k / 9) - 1;
    vec3 at = f - vec3(c) - 0.12 - 0.76 * vec3(fh(i + c, s), fh(i + c, s + 1), fh(i + c, s + 2));
    vec3 g = vec3(fh(i + c, s + 3), fh(i + c, s + 4), fh(i + c, s + 5)) - 0.5;
    float w = exp(-11.0 * dot(at, at));
    sw += w;
    sum += w * (dot(at, g / max(length(g), 0.05)) + 0.5 * (fh(i + c, s + 6) - 0.5));
  }
  return sum / max(sw, 1e-6);
}
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// how far p (in the shape's own frame) lies outside it, about; less than 0 inside
float form(vec3 p) {
  vec4 K0 = texelFetch(uForm, ivec2(36, uShape), 0), K1 = texelFetch(uForm, ivec2(37, uShape), 0), K2 = texelFetch(uForm, ivec2(38, uShape), 0);
  vec4 K3 = texelFetch(uForm, ivec2(39, uShape), 0), K4 = texelFetch(uForm, ivec2(40, uShape), 0);
  int s = int(K3.x + 0.5);
  // (uneven all over)
  vec3 r = p * K4.xyz, way = vec3(fn(r * 2.1, s), fn(r * 2.1 + 9.7, s + 1), fn(r * 2.1 + 19.1, s + 2)) - 0.5;
  vec3 q = p + K2.x * way;
  r = q * K4.xyz; // (r: in its true proportions)
  // its layers: up through them, down their dip, and across it
  vec3 down = normalize(vec3(K0.y, -K0.x, 0.0)), across = cross(K0.xyz, down);
  float up = dot(r, K0.xyz), a = dot(r, down), b = dot(r, across);
  // on its back they have come away one after another toward the foot, each with a ragged edge drawn out in lobes down the dip
  float L = K1.x * (a + 0.5 * K4.x) / (1.5 * K4.x) + K1.y * (1.5 * (fn(vec3(a * 1.2, b * 3.6, 3.0), s + 3) - 0.5) + 0.4 * (fn(vec3(a * 2.6, b * 7.0, 7.0), s + 4) - 0.5));
  L = max(L, 0.0);
#ifdef SOLID
  const float LEDGE = 0.3; // (its points stand too far apart for a steep step)
#else
  const float LEDGE = 0.35;
#endif
  // (a step here and there; over the rest they run out into the slope. As even steps, all the way across, they read as lines ruled on it)
  float gone = mix(L, floor(L) + smoothstep(LEDGE, 1.0, fract(L)), 0.85 * smoothstep(0.42, 0.62, fn(r * 1.6 + 5.0, s + 8))) * K0.w;
  // on its sides a few harder ones stand out: no two as thick, and none of them all the way round
  float y = up / (2.4 * K0.w) + 1.5 * (fn(r * 1.3, s + 5) - 0.5), yl = floor(y), edge = 0.05 + 0.65 * ihash(ivec2(int(yl), s + 41));
  float hard = mix(ihash(ivec2(int(yl), s)), ihash(ivec2(int(yl) + 1, s)), smoothstep(edge, edge + 0.22, y - yl));
  float side = K1.z * (1.0 - hard) * smoothstep(0.46, 0.7, fn(r * 1.5 + 3.0, s + 6));
  vec3 back = texelFetch(uForm, ivec2(0, uShape), 0).xyz;
  float m = 1e3, f = -1e3;
  int n = LOOP_N(uForm, 36);
  for (int i = 0; i < n; i++) {
    vec4 pl = texelFetch(uForm, ivec2(i, uShape), 0);
    if (i % 12 == 0) { if (f > -1e2) m = smin(m, f, K2.w); f = -1e3; }
    if (pl.w > 50.0) continue;
    float d = dot(pl.xyz, q) - pl.w + (i == 0 ? gone * K4.w : side * (1.0 - abs(dot(pl.xyz, back))));
    f = -smin(-f, -d, K1.w);
  }
  if (f > -1e2) m = smin(m, f, K2.w);
  // (its foot ends in a face, not in a feather edge)
  m = -smin(-m, 1.04 - length(q.xz), 0.12);
  m -= K2.y * chip(r * K3.z, s + 11) + K2.z * chip(r * K3.w, s + 23);
  // worn in shallow flutes down the dip
  m += 0.045 * (fn(vec3(a * 1.1, b * 9.0, up * 2.2), s + 31) - 0.5) * smoothstep(-0.6, -0.1, q.x);
  return m;
}
// How far out the surface lies the way of d, looked for from hi in to lo: a look at a time (OUT_LOOKS of them at most, and the steps),
// so whoever looks calls form() in one place only. The compiler pastes it in wherever it is called, and it is long: with five calls
// the skin's shader took 11 s
#define OUT_LOOKS 12
struct Out { float r, a, b, by, lo, hi; int left, halved; };
Out outFrom(float hi, float lo, int steps) { return Out(hi, lo, hi, (hi - lo) / float(steps), lo, hi, steps, 0); }
bool outDone(Out k) { return k.halved >= OUT_LOOKS; }
float outAt(Out k) { return k.left > 0 ? k.r : 0.5 * (k.a + k.b); } // (where to look next)
void outSaw(inout Out k, float f) {                                  // (and what was seen there)
  if (k.left > 0) {
    k.left--;
    if (f < 0.0) k.left = 0; else k.r -= k.by;
    if (k.left == 0) { k.a = max(k.r, k.lo); k.b = min(k.r + k.by, k.hi); }
  } else {
    if (f < 0.0) k.a = 0.5 * (k.a + k.b); else k.b = 0.5 * (k.a + k.b);
    k.halved++;
  }
}
`
// its points, one shape under another: where each lies, and how far out
export const formPointFrag = FORM.replace('uniform int uShape;', 'int uShape = 0;') + /* glsl */ `
uniform int uSide; // points to a side
out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  uShape = t.y / uSide;
  vec3 d = formDir(vec2(t.x, t.y % uSide) / float(uSide - 1) * 2.0 - 1.0);
  Out k = outFrom(1.9, 0.02, 90);
  int n = LOOP_N(uForm, 90 + OUT_LOOKS);
  for (int i = 0; i < n && !outDone(k); i++) outSaw(k, form(d * outAt(k)));
  float r = 0.5 * (k.a + k.b);
  o = vec4(d * r, r);
}
`
// its skin: which way the surface faces there (xy, folded out: formFace), how worn an edge (over 0) or how deep a crease it is (under
// 0), and how readily the mineral clings: on what faces up and down the wind, in creases and on ledges, with a ragged edge
export const formSkinFrag = FORM + /* glsl */ `
uniform int uSide;
uniform sampler2D uFormP;
out vec4 o;
void main() {
  vec2 e = gl_FragCoord.xy / float(uSide) * 2.0 - 1.0;
  vec3 d = formDir(e);
  // (looked for only about where its points have it)
  int N = textureSize(uFormP, 0).x;
  vec2 g = (e * 0.5 + 0.5) * float(N - 1), fr = fract(g);
  ivec2 t = min(ivec2(g), ivec2(N - 2)) + ivec2(0, uShape * N);
  vec4 q = vec4(texelFetch(uFormP, t, 0).a, texelFetch(uFormP, t + ivec2(1, 0), 0).a, texelFetch(uFormP, t + ivec2(0, 1), 0).a, texelFetch(uFormP, t + ivec2(1, 1), 0).a);
  float r0 = min(min(q.x, q.y), min(q.z, q.w)), r1 = max(max(q.x, q.y), max(q.z, q.w));
  vec3 K = texelFetch(uForm, ivec2(40, uShape), 0).xyz, p = vec3(0.0), n = vec3(0.0), nr = vec3(0.0);
  Out k = outFrom(r1 + 0.05, max(r0 - 0.05, 0.01), 22);
  float worn = 0.0, deep = 0.0, flatly = 1.0;
  // then which way it faces, over about a hundredth of its height (0 .. 3), and its edges and creases: how much less than a flat
  // face's its distance grows a little way out, and a little way in (4 .. 7)
  int look = -1, looks = LOOP_N(uForm, 22 + OUT_LOOKS + 8);
  for (int i = 0; i < looks && look < 8; i++) {
    vec3 a = vec3(look == 0 || look == 3 ? 1.0 : -1.0, look >= 2 ? 1.0 : -1.0, look == 1 || look == 3 ? 1.0 : -1.0);
    float h = look < 6 ? 0.035 : 0.1, w = look < 6 ? 0.55 : 0.45, in_ = float(1 - 2 * (look & 1));
    float f = form(look < 0 ? d * outAt(k) : look < 4 ? p + a * 0.006 / K : p + in_ * nr * h / K);
    if (look < 0) {
      outSaw(k, f);
      if (outDone(k)) { p = d * 0.5 * (k.a + k.b); look = 0; }
      continue;
    }
    if (look < 4) n += a * f;
    if (look == 3) { nr = normalize(n); n = normalize(nr * K); flatly = length(n / K); } // (as it stands; and in the shape's own frame)
    if (look > 3) { if (in_ > 0.0) deep += w * clamp(1.0 - f / (h * flatly), 0.0, 1.0); else worn += w * clamp(1.0 + f / (h * flatly), 0.0, 1.0); }
    look++;
  }
  vec3 r = p * K;
  int s = 700 + 40 * uShape;
  float cling = nr.y * 0.74 + nr.x * 0.54 + 0.42 * (fn(r * 3.3, s) - 0.5) + 0.34 * (fn(r * 8.5, s + 1) - 0.5) + 0.2 * (fn(r * 21.0, s + 2) - 0.5) + 0.5 * deep - 0.18 * worn;
  n /= abs(n.x) + abs(n.y) + abs(n.z);
  vec2 f = n.y >= 0.0 ? n.xz : (1.0 - abs(n.zx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0);
  o = vec4(f, worn - deep, cling);
}
`
// What the others read of the rocks: how near the nearest one is (r, uNear), and the shadow they cast on the ground (g). A
// point of the ground lies in it where a rock stands in the way of its light (uFormS: how high, on every ray); the
// further up what is in the way, the softer
export const formFieldFrag = /* glsl */ `
uniform sampler2D uNear, uFormS, uTerrain;
uniform vec4 uRect, uTerrRect, uKey;
uniform vec2 uFormL;
uniform float uCutAt; // the water's level: the shadow lies on that where there is some (m; far down where there is none)
uniform float uShy;   // how much higher than the ground a thing has to stand in its light to be in its way (m): where turf lies on the rock itself, its own unevenness is not
uniform sampler2D uRim; // a headland's plan (RIM): by its rim the land's own height is taken from there, as it lay before it fell away
uniform float uBrink;
uniform sampler2D uSod; // where grass roots on the rock itself (rootAt), its light is that up there
uniform float uSodK;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 xz = uRect.xy + vUv * uRect.zw;
  float h = max(textureLod(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw, 0.0).r, uCutAt);
  if (uBrink > -100.0) {
    vec2 c = (xz / 80.0 + 0.5) * vec2(textureSize(uRim, 0)) - 0.5, f = fract(c);
    ivec2 i = ivec2(floor(c));
    vec2 a = texelFetch(uRim, i, 0).ba, b = texelFetch(uRim, i + ivec2(1, 0), 0).ba, d = texelFetch(uRim, i + ivec2(0, 1), 0).ba, e = texelFetch(uRim, i + ivec2(1), 0).ba, r = mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
    if (r.y < 3.2 && min(min(a.y, b.y), min(d.y, e.y)) > -7.9) h = r.x;
  }
  if (uSodK > 0.0) {
    vec2 c = xz / 44.0 + 0.5;
    if (all(greaterThan(c, vec2(0.0))) && all(lessThan(c, vec2(1.0)))) { float s = texelFetch(uSod, ivec2(c * vec2(textureSize(uSod, 0))), 0).r; if (abs(s) < 900.0) h = s; }
  }
  vec2 g = (xz - uFormL * h - uRect.xy) / uRect.zw;
  float high = 0.0, n = 0.0, dark = 0.0, turn = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 a = vec2(cos(turn), sin(turn)) * 0.1 * sqrt(float(i) / 9.0);
    float up = textureLod(uFormS, g + a / uRect.zw, 0.0).r - h;
    if (up > 0.02 + uShy) { high += up; n += 1.0; }
    turn += 2.39996;
  }
  if (n > 0.0) {
    float w = clamp(0.02 + 0.016 * high / n * sqrt(1.0 + dot(uFormL, uFormL)), 0.035, 0.18), all = 0.0;
    turn = 0.0;
    for (int i = 0; i < 32; i++) {
      float at = (float(i) + 0.5) / 32.0, k = 1.15 - at;
      vec2 a = vec2(cos(turn), sin(turn)) * w * sqrt(at);
      dark += k * smoothstep(0.0, 0.05, textureLod(uFormS, g + a / uRect.zw, 0.0).r - h - 0.012 - uShy);
      all += k;
      turn += 2.39996;
    }
    dark /= all;
  }
  o = vec4(texture(uNear, vUv).r, dark * uKey.x, 0.0, 0.0);
}
`
// Where the mineral lies: r how far it lies over the line it shows at (less than 0: bare sand), before the weather and the rake; g
// how thick; ba how it lies, in broad swells (its colour goes by that). The wind has drawn it out in tongues that close to points
export const mineralFrag = NOISE + TERRAIN + /* glsl */ `
uniform vec4 uRect;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 w = uRect.xy + vUv * uRect.zw, p = w + EXO_LAND;
  vec4 pl = exoPlan(w);
  vec2 q = vec2(dot(p, DUNE_W), dot(p, vec2(-DUNE_W.y, DUNE_W.x)));
  q.y += 0.55 * (vnoise(q * vec2(0.17, 0.32) + 3.0) - 0.5) + 0.16 * (vnoise(q * vec2(0.8, 1.2) + 19.0) - 0.5);
  float s = 0.46 * vnoise(q * vec2(0.24, 1.35) + 11.0) + 0.3 * vnoise(q * vec2(0.55, 3.7) + 5.0) + 0.16 * vnoise(q * vec2(1.3, 9.0) + 37.0) + 0.08 * vnoise(p * 5.0 + 2.0);
  s = smoothstep(0.23, 0.77, s); // (spread evenly over 0 .. 1)
  float swell = vnoise(p * 0.55 + 71.0), swell2 = vnoise(p * 0.55 + 133.0);
  o = vec4(pl.g * 1.1 - 0.05 - s, clamp(pl.g + 0.35 * (swell - 0.5), 0.0, 1.0), swell - 0.5 + 0.5 * (vnoise(p * 2.3 + 7.0) - 0.5), swell2 - 0.5 + 0.5 * (vnoise(p * 2.3 + 41.0) - 0.5));
}
`
// How much of the mineral lies round about a spot, the nearer the more: what its light falls on after dark goes by that (uFlyL:
// flyLight; g, the height it comes from, is the ground's)
export const mineralLightFrag = /* glsl */ `
uniform sampler2D uMin;
uniform vec4 uRect, uMinK;
in vec2 vUv;
out vec4 o;
void main() {
  float s = 0.0, all = 0.0;
  for (int i = 0; i < 48; i++) {
    float r = 1.4 * sqrt((float(i) + 0.5) / 48.0), a = 2.39996 * float(i), w = 1.0 / (0.08 + r * r);
    vec4 m = textureLod(uMin, vUv + vec2(cos(a), sin(a)) * r / uRect.zw, 2.0);
    s += w * smoothstep(-0.1, 0.12, m.r + uMinK.x) * (0.3 + 0.7 * m.g);
    all += w;
  }
  o = vec4(s / all, 0.0, 0.0, 1.0);
}
`
// (and how far it lies over the line it shows at, to be read back)
export const mineralReadFrag = /* glsl */ `
uniform sampler2D uMin;
in vec2 vUv;
out vec4 o;
void main() { o = vec4(clamp(textureLod(uMin, vUv, 1.0).r * 0.5 + 0.5, 0.0, 1.0)); }
`

// ---- the Volcano's magma (lava.js) ---------------------------------------------------------------------
// What the ground's shader paints it from (magma, in groundFrag). All but the skin is baked once, as the map opens.
//
// The tile: a stretch of the magma's surface, uSize m (along it, across it), that repeats along the flow and is
// carried down it as one piece. A channel's middle does run so, as a raft; what shears is its margins.
// Pass 0. Its crust lies in plates. The current pulls them apart, and in the gaps the magma shows, bright where it has
// just opened and already skinning over on the side it opened first. So:
//   r  how far it is to the edge of the plate here (m), and g to the finer cracks across it, which only show where it is
//      hot
//   b  the magma's marbling: where it is hotter and where cooler, drawn out along the flow
//   a  the crust's own unevenness, over metres (rafts of it, and open magma between)
// Pass 1. How the crust and the cooled rock lie: rg the slope of a plate's skin (its folds, its edges curling up),
// ba that of the broken blocks the banks are made of. Pass 2: of the blocks, r how high, g each one's own number, b how
// far to its edge (m); a a fine unevenness.
export const lavaTileFrag = LOOPS + /* glsl */ `
uniform vec2 uSize;
uniform sampler2D uSrc; // (pass 0's, for the others)
in vec2 vUv;
out vec4 o;
float ih(ivec2 c, int k) {
  uint h = uint(c.x) * 374761393u + uint(c.y) * 668265263u + uint(k) * 2246822519u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float(h ^ (h >> 16u)) * (1.0 / 4294967296.0);
}
ivec2 wrap(ivec2 c, ivec2 n) { return (c % n + n) % n; }
// a noise that repeats with the tile, n cells across it
float pn(vec2 uv, ivec2 n, int k) {
  vec2 p = uv * vec2(n), fl = floor(p), f = p - fl, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 i = ivec2(fl);
  return mix(mix(ih(wrap(i, n), k), ih(wrap(i + ivec2(1, 0), n), k), u.x), mix(ih(wrap(i + ivec2(0, 1), n), k), ih(wrap(i + ivec2(1, 1), n), k), u.x), u.y);
}
float pf(vec2 uv, ivec2 n, int k) { return pn(uv, n, k) * 0.55 + pn(uv + 0.37, n * 2, k + 1) * 0.28 + pn(uv + 0.71, n * 4, k + 2) * 0.17; }
// Plates of many sizes, one round each of n points strewn over the tile (lop: how unevenly; big: how much some outgrow their
// neighbours). Some (whole: the share) are one piece with the plate beside them, so they are not all alike.
// x: how far P is from the edge (m; eased in the corners, so they come round: over about this many m), y: the plate's
// number, zw: from its point to P (m)
float kin(ivec2 w, ivec2 n, int k, float whole) {
  if (ih(w, k + 3) >= whole) return ih(w, k + 4);
  float d = ih(w, k + 5);
  return ih(wrap(w + (d < 0.4 ? ivec2(1, 0) : d < 0.7 ? ivec2(0, 1) : d < 0.85 ? ivec2(1, 1) : ivec2(-1, 1)), n), k + 4);
}
vec4 plates(vec2 uv, ivec2 n, int k, float lop, float big, float whole, float corner) {
  vec2 C = uSize / vec2(n), P = uv * uSize, A = vec2(0.0);
  ivec2 at = ivec2(floor(uv * vec2(n))), own = ivec2(0);
  float L = sqrt(C.x * C.y), best = 1e9;
  // (whole ones reach further: they have to be looked for further off)
  int W = whole > 0.0 ? 7 : 5, n25 = LOOP_N(uSrc, W * W);
  for (int i = 0; i < n25; i++) {
    ivec2 c = at + ivec2(i % W, i / W) - W / 2, w = wrap(c, n);
    vec2 s = (vec2(c) + 0.5 + (vec2(ih(w, k), ih(w, k + 1)) - 0.5) * lop) * C, v = s - P;
    float d = dot(v, v) - ih(w, k + 2) * big * L * L;
    if (d < best) { best = d; A = s; own = w; }
  }
  float mine = kin(own, n, k, whole), sum = 0.0;
  for (int i = 0; i < n25; i++) {
    ivec2 c = at + ivec2(i % W, i / W) - W / 2, w = wrap(c, n);
    vec2 s = (vec2(c) + 0.5 + (vec2(ih(w, k), ih(w, k + 1)) - 0.5) * lop) * C, v = s - P;
    if (dot(s - A, s - A) < 1e-6 || kin(w, n, k, whole) == mine) continue;
    sum += exp(-(dot(v, v) - ih(w, k + 2) * big * L * L - best) / (2.0 * L * corner));
  }
  return vec4(clamp(-corner * log(max(sum, 1e-20)), 0.0, 1.0), mine, P - A);
}
void main() {
#if PASS == 0
  // (the plates' edges broken: by a hand's breadth, a thumb's and a crumb's)
  vec2 w = (vec2(pf(vUv, ivec2(17, 6), 11), pf(vUv, ivec2(17, 6), 21)) - 0.5) * 0.42 + (vec2(pn(vUv, ivec2(75, 26), 31), pn(vUv, ivec2(75, 26), 37)) - 0.5) * 0.09
    + (vec2(pn(vUv, ivec2(230, 79), 41), pn(vUv, ivec2(230, 79), 43)) - 0.5) * 0.028;
  vec2 p = vUv + w / uSize;
  float a = plates(p, ivec2(17, 6), 101, 0.85, 0.55, 0.36, 0.035).x;
  float b = plates(p + 0.13, ivec2(44, 15), 201, 0.85, 0.4, 0.3, 0.012).x;
  // (long tongues of it, folded over one another as it is drawn out)
  vec2 q = vec2(pf(vUv, ivec2(9, 5), 51), pf(vUv, ivec2(9, 5), 57)) - 0.5;
  float m = pf(vUv + q * vec2(1.9, 1.1) / uSize, ivec2(7, 7), 61);
  vec2 r = vec2(pf(vUv + q / uSize, ivec2(20, 11), 71), pf(vUv + q / uSize, ivec2(20, 11), 77)) - 0.5;
  m = 0.52 * m + 0.48 * pf(vUv + (q * vec2(2.2, 0.9) + r * vec2(0.8, 0.45)) / uSize, ivec2(9, 17), 67);
  o = vec4(a, b, smoothstep(0.3, 0.7, m), smoothstep(0.28, 0.72, pf(vUv, ivec2(5, 3), 81)));
#elif PASS == 1
  const float E = 0.02;
  vec2 g = vec2(0.0), k = vec2(0.0);
  int n4 = LOOP_N(uSrc, 4);
  for (int i = 0; i < n4; i++) {
    vec2 a = (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1)), u = vUv + a * E / uSize;
    // a plate's skin: thin at its edge, which curls up a little, then sagging; and folds across the flow, bowed the way it runs
    float d = textureLod(uSrc, u, 0.0).r;
    float bow = pf(u, ivec2(7, 5), 121), fold = pn(vec2(u.x + (bow - 0.5) * 0.09, u.y * 0.999), ivec2(52, 5), 131);
    g += a * (0.022 * smoothstep(0.0, 0.07, d) - 0.012 * smoothstep(0.05, 0.28, d) + 0.03 * fold * smoothstep(0.35, 0.65, pf(u, ivec2(9, 5), 141)) * smoothstep(0.0, 0.12, d) + 0.02 * pf(u, ivec2(26, 9), 151));
    // the blocks: each with its own flat top, tipped its own way, its edges worn off
    vec2 w = (vec2(pf(u, ivec2(30, 10), 161), pf(u, ivec2(30, 10), 171)) - 0.5) * 0.2;
    vec4 b = plates(u + w / uSize, ivec2(33, 11), 301, 0.9, 0.7, 0.0, 0.012);
    vec2 tip = vec2(fract(b.y * 7.31), fract(b.y * 31.7)) - 0.5;
    k += a * (dot(tip, b.zw) * 0.62 + 0.075 * (1.0 - exp(-b.x / 0.035)) + 0.03 * pf(u, ivec2(60, 21), 181));
  }
  o = vec4(g, k) / (2.0 * E);
#else
  vec2 w = (vec2(pf(vUv, ivec2(30, 10), 161), pf(vUv, ivec2(30, 10), 171)) - 0.5) * 0.2;
  vec4 b = plates(vUv + w / uSize, ivec2(33, 11), 301, 0.9, 0.7, 0.0, 0.012);
  vec2 tip = vec2(fract(b.y * 7.31), fract(b.y * 31.7)) - 0.5;
  float low = pf(vUv, ivec2(12, 4), 191);
  o = vec4(clamp(0.5 + 1.6 * dot(tip, b.zw) + 0.5 * (b.y - 0.5) + 0.5 * (low - 0.5) - 0.45 * exp(-b.x / 0.04), 0.0, 1.0), b.y, b.x, pf(vUv, ivec2(110, 38), 197));
#endif
}
`
// The chart: what lies where, uRect. Layer 0: r how far outside the magma's edge (m; less than 0 on it), g how deep the
// ash would lie here over the rock (-1 .. 1: it shows where that is more than the rock's own unevenness), b how far from the nearest crack's edge
// (m; less than 0 in it), a how hot that crack is here. Layer 1, on the magma: where it is in its own frame (lavaFrame:
// r along, less uAlong x; g across), b how much hotter than elsewhere what stands in it leaves it; a the nearest piece of crack (its row in
// uSegs + 1; 0 none near). Layer 2: how high its bank is here (m), how far it creeps on from there where it spills over (lavaLobe)
export const lavaChartFrag = LOOPS + TERRAIN + /* glsl */ `
uniform vec4 uRect;
uniform float uAlong;     // (what is taken off the run along the course, for the sake of its precision: x this)
uniform sampler2D uNear;  // the cracks, as lava.js has worked them out: how far from the nearest one's edge, how hot it is there, which piece of it
uniform sampler2D uStones; // the rocks standing in the magma: x, z, radius where they meet it, -
uniform float uCount;     // how many
in vec2 vUv;
out vec4 o;
void main() {
  vec2 w = uRect.xy + vUv * uRect.zw, p = w + LAVA_LAND;
  vec4 a = lavaAt(w, p);
  vec4 cr = texelFetch(uNear, ivec2(gl_FragCoord.xy), 0);
#if LAYER == 0
  float cd = cr.r, ch = cr.g;
  float ash = 1.2 * smoothstep(0.25, 1.35, a.w) - 0.75 * (1.0 - smoothstep(0.0, 0.2, cd)) * smoothstep(0.004, 0.03, ch) + 1.1 * (tfbm(p * 0.75 + vec2(41.0, 3.0)) - 0.5) - 0.18;
  o = vec4(a.w, ash, cd, ch);
#elif LAYER == 2
  o = vec4(lavaLobe(p), 0.0, 0.0);
#else
  vec2 f = lavaFrame(w, a), along = normalize(vec2(1.0, a.z));
  float heat = 0.0, push = 0.0;
  int n = LOOP_N(uStones, int(uCount));
  for (int i = 0; i < n; i++) {
    vec4 s = texelFetch(uStones, ivec2(i, 0), 0);
    vec2 v = w - s.xy;
    float u = dot(v, along), y = dot(v, vec2(-along.y, along.x)), R = s.z;
    // the surface parts round it, as a current does, and closes behind
    push += y * R * R / max(u * u + y * y, R * R);
    // behind it the crust stays torn open for a way; before it, it is held up and lies thicker
    heat += smoothstep(-0.3 * R, 0.6 * R, u) * exp(-max(u, 0.0) / (3.2 * R)) * exp(-y * y / (R * R * (0.7 + 0.5 * max(u, 0.0) / R)));
    heat -= 0.45 * exp(-(u + 1.5 * R) * (u + 1.5 * R) / (R * R)) * exp(-y * y / (R * R * 1.6));
  }
  o = vec4(f.x - uAlong * w.x, f.y - push * LAVA_W / a.y, heat, cr.b);
#endif
}
`
// The light it sheds (as drawFlyLight's, and in its place: flyLight): how much, that x how high it comes from, and which way it
// is brighter (x, z). First what glows (PASS 0), then blurred to three widths and added up (1, 2)
// Its crust as a stroke tears it (lava.js: tear), kept in the surface's own frame, so a tear is carried along with it: r, when
// it will have closed again. Written with MAX blending: a fresh tear counts over an old one
export const lavaTearFrag = /* glsl */ `
uniform vec4 uStroke; // from, to (in the surface's frame, m)
uniform vec4 uBack;   // from there back to the world, by columns
uniform vec4 uTear;   // the brush's radius (m), how hard (0..1), the clock, -
uniform vec4 uSkinK;  // how much of the surface it covers (m), how long a tear takes to close (s), -
in vec2 vUv;
out vec4 o;
float ph(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pn(vec2 p, float n) { // (it repeats every n along the flow, as the picture does)
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), a = vec2(mod(i.x, n), i.y), b = vec2(mod(i.x + 1.0, n), i.y);
  return mix(mix(ph(a), ph(b), u.x), mix(ph(a + vec2(0, 1)), ph(b + vec2(0, 1)), u.x), u.y);
}
void main() {
  vec2 p = (vUv - vec2(0.0, 0.5)) * uSkinK.xy, a = p - uStroke.xy;
  a.x -= uSkinK.x * floor(a.x / uSkinK.x + 0.5);
  mat2 B = mat2(uBack.xy, uBack.zw);
  vec2 w = B * a, ab = B * (uStroke.zw - uStroke.xy);
  float t = clamp(dot(w, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  // (crust breaks: its edge is ragged)
  float q = length(w - ab * t) / uTear.x + 0.5 * (pn(p * 4.0, uSkinK.x * 4.0) - 0.5) + 0.3 * (pn(p * 11.0 + 5.0, uSkinK.x * 11.0) - 0.5);
  if (q > 1.5) discard;
  o = vec4(uTear.z + uSkinK.z * uTear.y * (1.0 - smoothstep(0.55, 1.2, q)), 0.0, 0.0, 0.0);
}
`
export const lavaLightFrag = LOOPS + RISEN + /* glsl */ `
uniform sampler2D uSrc;
uniform sampler2DArray uChart;
uniform vec4 uDir;   // a step (uv), -, -
uniform sampler2D uNear, uMid, uWide;
in vec2 vUv;
out vec4 o;
void main() {
#if PASS == 0
  vec4 a = textureLod(uChart, vec3(vUv, 0.0), 0.0);
  a.r -= lavaReach(uMagL.x, textureLod(uChart, vec3(vUv, 2.0), 0.0).rg);
  float hot = smoothstep(0.03, -0.1, a.r) * (0.75 + 0.35 * exp(min(a.r, 0.0) / 0.3) + 0.2 * clamp(textureLod(uChart, vec3(vUv, 1.0), 0.0).b, -1.0, 1.5));
  float crack = a.a * smoothstep(0.06, -0.03, a.b);
  o = vec4(max(hot, crack));
#elif PASS == 1
  vec4 s = vec4(0.0);
  float w = 0.0;
  int n = LOOP_N(uSrc, 17);
  for (int i = 0; i < n; i++) {
    float t = float(i - 8) / 8.0, k = exp(-3.0 * t * t);
    s += k * textureLod(uSrc, vUv + uDir.xy * t, 0.0);
    w += k;
  }
  o = s / w;
#else
  vec2 px = 1.0 / vec2(textureSize(uNear, 0));
  float l[5];
  for (int i = 0; i < 5; i++) {
    vec2 u = vUv + vec2(float(i == 1) - float(i == 2), float(i == 3) - float(i == 4)) * px * 2.0;
    l[i] = 0.5 * textureLod(uNear, u, 0.0).r + 0.55 * textureLod(uMid, u, 0.0).r + 0.5 * textureLod(uWide, u, 0.0).r;
  }
  // (the picture is worked in tones as the eye sees them, not in light: so it falls off as slowly as it looks to)
  float lum = pow(max(l[0], 0.0), 0.62);
  o = vec4(lum, lum * 0.12, l[1] - l[2], l[3] - l[4]);
#endif
}
`

// per frame: wind gusts (r) and cloud light (g, 1 = sunlit). With snow, the light also falls through a
// forest and past mountains out of view (treeShade, mountainShade)
// Cloud shadows (cloudShade): soft, uneven shade as deep as the cloud is thick, drifting and slowly changing.
// On the Dunes (TUFTS) also the shadows the tussocks throw on the sand (b: tuftsOver)
export const dynBakeFrag = LOOPS + NOISE + /* glsl */ `
uniform vec4 uRect;
uniform float uTime;
uniform vec2 uWindDir;
uniform vec4 uGust;   // scale, speed, -, -
uniform vec4 uCloud;  // 1 / size (1/m), stretch, drift (m/s), how quickly the shade deepens in from an edge
uniform vec4 uCloud2; // on, how ragged, how fast they change, how thick the noise has to be to make a cloud
uniform float uCloudDensity;
uniform float uCloudTuft; // how much the edge catches on the tufts
uniform float uCloudT; // the clouds' own clock: real time plus the time of day's passing
// leaf shade (mode 1): a canopy overhead
uniform vec4 uCan;      // 1 / mass size (1/m), noise threshold, edge softness, leafy fringe
uniform vec4 uCan2;     // fleck density 0..1, fleck size (m), flutter, mode (1 leaves, 0 clouds)
uniform vec4 uCanSun;   // sun azimuth xz (unit), stretch along it (1 / sin elevation), leaf density
uniform vec4 uCanShift; // where the canopy casts onto the ground: from its middle, and half its depth more
uniform float uCanGain;  // the contrast its depth smears away, brought back
uniform float uDirect;   // how strong the sun's (the moon's) own light is: 0 in the blue hours, and no shadows
uniform vec3 uSunDir;
uniform vec4 uWoods;  // how dark the trees' shadows fall, the mountains', -, - (0 = none: no snow)
uniform vec4 uDesert; // the Dunes: how dark the dunes' shadows on each other fall, the mesa's, the tall dunes' out of view; the Exotic Dunes' canyon wall's (0 = none)
uniform sampler2D uTerrain;
uniform vec4 uTerrRect;
const int NTREE = 48;
uniform vec4 uTreeA[NTREE]; // x, z, height, crown radius (height 0: no tree)
uniform vec4 uTreeB[NTREE]; // 0 pine / 1 birch, seed, crown base (share of the height), trunk radius
in vec2 vUv;
out vec4 o;
#ifdef TUFTS
uniform sampler2D uCover;
uniform vec4 uCoverRect;
uniform vec4 uStand; // the tussocks: the threshold they show at, how tall they stand (m), the focus xz
uniform vec2 uCut;   // the mower's clock: now, how long grass takes to grow back (s; 0: nothing is cut)
uniform vec3 uSown;  // how long a sowing takes to come up (s), how tall a plant of height 1 stands (x a tussock), 1: something is sown
uniform sampler2D uMow, uSpField, uSpTab; // the mower's field, the sown one (as the plants read them), the species' table
uniform vec4 uEditRect;
// how much of the grass at p a mower stroke has cut (1 just cut .. 0 grown back)
float cutDown(vec2 p) {
  vec2 uv = (p - uEditRect.xy) / uEditRect.zw;
  float c = clamp((textureLod(uMow, uv, 0.0).a - uCut.x) / max(uCut.y, 1e-3), 0.0, 1.0);
  return all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) ? c * c * (3.0 - 2.0 * c) : 0.0;
}
// what is sown at p stands there in place of the tussock (q): how tall it has grown, as a share of one
float sownOver(vec2 p, float q) {
  vec2 uv = (p - uEditRect.xy) / uEditRect.zw;
  vec4 s = textureLod(uSpField, uv, 0.0);
  float sp = s.g > 0.5 ? s.g : s.r;
  int id = int(max(sp - 0.5, 0.0));
  float h = texelFetch(uSpTab, ivec2(0, id), 0).x, growT = texelFetch(uSpTab, ivec2(1, id), 0).x;
  float up = s.g > 0.5 ? smoothstep(0.1, 0.9, (uCut.x - s.b - uSown.x) / max(growT, 1e-3)) : 1.0;
  bool here = sp > 0.5 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)));
  return here ? min(h * uSown.y, 1.0) * up : q;
}
// How far p lies under the tops of the tussocks that stand between it and the sun (0 clear of their shadows .. 1
// right at the foot of one): walk from p toward the sun over the cover. The sand draws the shadow itself from
// this (tuftShade). Only near the focus, where it can be seen.
// The steps reach as far as the tallest one's shadow; under a low sun they are long, and read the cover that much
// softer, so none falls between them. What the mower has cut throws no shadow but its stubble's, and what is
// sown throws its own.
float tuftsOver(vec2 p) {
  const float N = 18.0;
  int steps = LOOP_N(uCover, 18), mown = uCut.y > 0.0 ? 1 : 0, grown = uSown.z > 0.0 ? 1 : 0; // (loops, so nothing is read that isn't wanted)
  vec2 s = normalize(uSunDir.xz + vec2(1e-5));
  float tanEl = max(uSunDir.y, 0.05) / max(length(uSunDir.xz), 1e-3);
  float far = min(uStand.y / tanEl, 6.0), px = uCoverRect.z / float(textureSize(uCover, 0).x), m = 0.0;
  for (int i = 0; i < steps; i++) {
    float u = (float(i) + 0.5) / N, t = far * u * (0.4 + 0.6 * u);
    float lod = max(log2(far / N * (0.4 + 1.2 * u) / px) - 0.3, 0.0);
    vec2 at = p + s * t;
    float q = smoothstep(uStand.x - 0.04, uStand.x + 0.26, textureLod(uCover, (at - uCoverRect.xy) / uCoverRect.zw, lod).r);
    for (int k = 0; k < grown; k++) q = sownOver(at, q);
    for (int k = 0; k < mown; k++) q *= 1.0 - 0.9 * cutDown(at);
    m = max(m, q - t * tanEl / uStand.y);
  }
  return m;
}
#endif
// Snow: a forest stands in a ring around the clearing, 40-56 m out, past where the ground ends, and a
// range of mountains far off; only their shadows reach the field. A tree's shadow runs away from the
// sun, as long as the tree is tall over the tangent of the sun's height: its trunk a straight stripe,
// then its crown: a pine's a cone narrowing to the tip in tiers of branches, a birch's a round crown
// of bare branches the sun comes through in flecks. The penumbra widens away from the tree.
float treeShade(vec2 p) {
  vec2 sd = -normalize(uSunDir.xz + vec2(1e-5));
  vec2 sp = vec2(-sd.y, sd.x);
  float k = sqrt(max(1.0 - uSunDir.y * uSunDir.y, 0.0)) / max(uSunDir.y, 0.03);
  float s = 0.0;
  for (int i = 0; i < NTREE; i++) {
    vec4 A = uTreeA[i];
    if (A.z <= 0.0) continue;
    vec2 v = p - A.xy;
    float a = dot(v, sd), b = dot(v, sp), H = A.z, R = A.w;
    if (a < -R || a > H * k + R || abs(b) > R + 0.6) continue;
    vec4 B = uTreeB[i];
    float pen = 0.06 + max(a, 0.0) * 0.01;
    float z = a / k; // the height on the tree this part of the shadow comes from
    float c0 = H * B.z;
    float trunk = (1.0 - smoothstep(B.w - pen, B.w + pen, abs(b))) * smoothstep(-0.3, 0.0, a) * (1.0 - smoothstep(c0 + 0.5, c0 + 1.5, z));
    float crown;
    if (B.x < 0.5) {
      float r = R * clamp((H - z) / (H - c0), 0.0, 1.0) * smoothstep(c0 - 0.5, c0 + 1.0, z);
      r *= 0.72 + 0.28 * smoothstep(-0.4, 0.8, sin(z * 1.7 + B.y));
      r *= 0.85 + 0.3 * vnoise(vec2(a * 0.6, b * 1.5) + B.y);
      crown = 1.0 - smoothstep(r - pen, r + pen, abs(b));
    } else {
      float rv = (H - c0) * 0.5;
      float along = sqrt(R * R + rv * rv * k * k);
      float d = length(vec2((a - (c0 + rv) * k) / along, b / R));
      crown = 1.0 - smoothstep(1.0 - pen / R, 1.0 + pen / R, d);
      // the branches' lace, stretched along the shadow as the light comes in low
      crown *= 0.15 + 0.85 * smoothstep(0.42, 0.56, fbm(vec2(a / (1.0 + 0.5 * k), b) * 1.4 + B.y));
    }
    s = max(s, max(trunk, crown));
  }
  return s;
}
#ifdef BERGS
uniform sampler2D uTops; // (how high the Exotic Ice stands: fields.js, topsRT)
uniform vec4 uTopsR;
// its blocks' shadows, on whatever lies at p: on each other, or on the sea at uTopsLevel. A shadow's edge is the softer the further off what throws it
float bergShade(vec2 p) {
  if (max(abs(p.x), abs(p.y)) > 30.0) return 0.0;
  vec2 d = normalize(uSunDir.xz + vec2(1e-5));
  float px = uTopsR.z / float(textureSize(uTops, 0).x), h0 = max(textureLod(uTops, (p - uTopsR.xy) / uTopsR.zw, 0.0).r, 0.0);
  float rise = max(uSunDir.y / max(length(uSunDir.xz), 1e-3), 0.16), far = min(7.0 / rise, 26.0), s = 0.0;
  int n = LOOP_N(uTops, 20);
  for (int i = 0; i < n; i++) {
    float f = (float(i) + 0.5) / 20.0, t = 0.08 + far * f * f, step = far * f * 0.1;
    float h = textureLod(uTops, (p + d * t - uTopsR.xy) / uTopsR.zw, max(log2(step / px), 0.0)).r;
    s = max(s, smoothstep(-0.02 - 0.03 * t, 0.05 + 0.05 * t, h - h0 - rise * t));
  }
  return s * mix(0.5, 1.0, smoothstep(0.1, 0.36, uSunDir.y)); // (a low sun's light comes from half the sky)
}
#endif
float sq(float x) { return x * x; }
float wrapDeg(float d) { return d - 360.0 * floor(d / 360.0 + 0.5); }
// the mountains' skyline seen from the clearing: degrees above the horizon at azimuth az (degrees, as
// the sun's): low hills all round, a tall peak just past the noon sun with a shoulder beside it, and
// another peak where the morning sun climbs, all with smaller teeth along their slopes
float skyline(float az) {
  float e = 3.0 + 1.6 * fbm(vec2(az * 0.08, 3.0));
  e += 27.0 * exp(-0.5 * sq(wrapDeg(az - 213.0) / 5.0));
  e += 13.0 * exp(-0.5 * sq(wrapDeg(az - 234.0) / 9.0));
  e += 20.0 * exp(-0.5 * sq(wrapDeg(az - 160.0) / 8.0));
  return e * (0.9 + 0.2 * fbm(vec2(az * 0.7, 7.0)));
}
// in the mountains' shadow where the sun stands lower than their skyline seen from p (420 m off: the
// line toward the sun meets the range a little to one side, and it stands a little higher nearer to it)
float mountainShade(vec2 p) {
  const float D = 420.0;
  vec2 s = normalize(uSunDir.xz + vec2(1e-5));
  float el = degrees(asin(clamp(uSunDir.y, -1.0, 1.0)));
  float az = degrees(atan(s.y, s.x)) + degrees((s.x * p.y - s.y * p.x) / D);
  float e = degrees(atan(tan(radians(skyline(az))) * D / (D - dot(p, s))));
  return 1.0 - smoothstep(-0.6, 0.6, el - e);
}
// ---- the Dunes' shadows ----
// The low dunes shade each other once the sun is low: march from p toward the sun over the land; p lies
// in shadow where the land rises above the line to the sun. Steps lengthen with distance (to ~45 m, a
// 3 m crest's shadow at 4°), and so does the penumbra.
float duneShadow(vec2 p) {
  vec2 s = normalize(uSunDir.xz + vec2(1e-5));
  float tanEl = uSunDir.y / max(length(uSunDir.xz), 1e-3);
  float h0 = texture(uTerrain, (p - uTerrRect.xy) / uTerrRect.zw).r;
  float occ = 0.0, t = 0.2;
  for (int i = 0; i < 26; i++) {
    float h = texture(uTerrain, (p + s * t - uTerrRect.xy) / uTerrRect.zw).r;
    occ = max(occ, (h - h0 - t * tanEl - 0.015) / (0.09 + 0.014 * t)); // (a little to spare: the land's small bumps don't blotch a slope the sun just skims)
    t = t * 1.17 + 0.12;
  }
  return smoothstep(0.0, 1.0, occ);
}
// A mesa out of view: a long flat-topped cliff MESA_D m off toward MESA_AZ (near the noon sun's side),
// MESA_H m tall, its ends falling away in talus. Where the line toward the sun meets its face below the
// top, p is in its shadow: steady, hard-edged (the sun's own width blurs it ~6 mm a metre), the top a
// little uneven.
const float MESA_AZ = 200.0, MESA_D = 42.0, MESA_H = 26.0, MESA_L = 150.0;
float mesaShade(vec2 p) {
  vec2 nW = vec2(cos(radians(MESA_AZ)), sin(radians(MESA_AZ))), tW = vec2(-nW.y, nW.x);
  vec2 s = normalize(uSunDir.xz + vec2(1e-5));
  float sn = dot(s, nW);
  if (sn < 0.02 || uSunDir.y <= 0.0) return 0.0;
  float d = (MESA_D - dot(p, nW)) / sn;
  float along = dot(p + s * d, tW) + 20.0;
  float top = MESA_H * (1.0 - smoothstep(0.5 * MESA_L - 30.0, 0.5 * MESA_L, abs(along)));
  top *= 0.95 + 0.05 * fbm(vec2(along * 0.12, 4.0)) - 0.06 * smoothstep(0.55, 0.7, fbm(vec2(along * 0.04, 9.0)));
  float rise = d * uSunDir.y / max(length(uSunDir.xz), 1e-3);
  float pen = 0.15 + d * 0.006;
  return 1.0 - smoothstep(top - pen, top + pen, rise);
}
#ifdef TUFTS
// The Exotic Dunes' canyon wall, out of view: a cliff WALL_D m off to the north, that stands between them and the sun from
// morning till past noon. Its shadow lies over the far ground with a hard, ragged edge, which draws back as the sun climbs
// but never comes nearer than about WALL_HOLD m to the middle, however low the sun
const float WALL_D = 19.5, WALL_H = 26.0, WALL_HOLD = 5.5;
float wallShade(vec2 p) {
  const vec2 nW = vec2(-0.24, -0.9708), tW = vec2(-nW.y, nW.x);
  float h = max(length(uSunDir.xz), 1e-3), k = dot(uSunDir.xz / h, nW);
  if (k < 0.02 || uSunDir.y <= 0.0) return 0.0;
  float on = dot(p, nW), along = dot(p, tW) + dot(uSunDir.xz / h, tW) * (WALL_D - on) / k; // (where on its top the light comes over)
  float e = WALL_D - WALL_H * k * h / uSunDir.y - WALL_HOLD;
  e = WALL_HOLD + 0.5 * (e + sqrt(e * e + 9.0));
  e += 2.6 * (fbm(vec2(along * 0.1, 4.0)) - 0.5) + 1.2 * smoothstep(0.52, 0.66, fbm(vec2(along * 0.23, 9.0)));
  float pen = 0.1 + 0.006 * max(WALL_D - on, 0.0) / k;
  return smoothstep(-pen, pen, on - e) * smoothstep(0.02, 0.1, k);
}
#endif
// tall dunes out of view, ~110 m off all round: their skyline (degrees above the horizon at azimuth az,
// as the sun's) is a run of crests, each rising gently to a sharp top and falling steeply, so their
// shadows come in with the low sun as a scalloped edge that sweeps across the field
float duneSkyline(float az) {
  float u = az / 31.0 + 0.8 * fbm(vec2(az * 0.03, 2.0));
  float f = fract(u);
  float prof = f < 0.72 ? pow(f / 0.72, 1.4) : pow((1.0 - f) / 0.28, 0.8);
  return 1.4 + prof * (2.4 + 3.2 * hash12(vec2(floor(u), 5.0))); // (low enough that the last light still rakes over the crests between them)
}
float duneRangeShade(vec2 p) {
  const float D = 110.0;
  vec2 s = normalize(uSunDir.xz + vec2(1e-5));
  float el = degrees(asin(clamp(uSunDir.y, -1.0, 1.0)));
  float az = degrees(atan(s.y, s.x)) + degrees((s.x * p.y - s.y * p.x) / D);
  float e = degrees(atan(tan(radians(duneSkyline(az))) * D / (D - dot(p, s))));
  return 1.0 - smoothstep(-0.25, 0.25, el - e);
}
// Sunflecks: where the leaves leave a gap, the sun throws its own round image (a pinhole camera), so
// flecks are ellipses stretched along the sun's azimuth by 1 / sin(elevation), each about its own middle.
// They open and close as the leaves stir. l: the point of the canopy whose shadow falls here.
float flecks(vec2 l, float t) {
  vec2 s = uCanSun.xy, sp = vec2(-s.y, s.x);
  float sz = uCan2.y, cell = sz * 3.2, best = 0.0;
  vec2 g = floor(l / cell);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 c = g + vec2(float(i), float(j));
      float h = hash12(c * 1.37 + 5.1);
      if (h > uCan2.x) continue;
      vec2 ctr = (c + 0.2 + 0.6 * vec2(hash12(c + 3.1), hash12(c + 7.7))) * cell;
      float r = sz * (0.45 + 0.75 * hash12(c + 9.3));
      float open = smoothstep(0.15, 0.55, 0.5 + 0.5 * sin(t * (0.5 + 1.3 * h) * uCan2.z + h * 40.0));
      vec2 v = l - ctr;
      float d = length(vec2(dot(v, s) / uCanSun.z, dot(v, sp))) / r;
      best = max(best, (1.0 - smoothstep(0.62, 1.0, d)) * mix(0.35, 1.0, open));
    }
  }
  return best;
}
// the canopy's shade at ground point p (1 = full shade)
float leafShade(vec2 p, float t) {
  // the canopy point whose shadow falls here: up along the sun (+ which stretch of canopy stands over the
  // focus: one that leaves it about half in sun at every hour)
  vec2 q = p + uCanShift.xy + vec2(16.0, 12.0);
  vec2 l = q;
  // the leaves stir: the canopy sways a few centimetres
  q += (vec2(vnoise(q * 0.8 + t * 0.4), vnoise(q * 0.8 - t * 0.33 + 17.0)) - 0.5) * 0.14 * uCan2.z;
  // The canopy has some depth, and the light comes down through all of it: its underside, its middle and
  // its top cast side by side along the sun, which runs the masses together that way, longer the lower the
  // sun. (They were stretched along the sun about the map's middle instead. As the sun went round, that
  // stretch turned with it and swirled the whole pattern round, twice as fast as the sun.)
  float m = (fbm((q - uCanShift.zw) * uCan.x + 41.0) + fbm(q * uCan.x + 41.0) + fbm((q + uCanShift.zw) * uCan.x + 41.0)) / 3.0;
  m = 0.5 + (m - 0.5) * uCanGain;
  // leafy outline: finer noise breaks the edge into clusters of leaves, finer still into single leaves
  float leaf = (vnoise(q * uCan.x * 6.0 + 3.0) - 0.5) * 0.65 + (vnoise(q * uCan.x * 17.0 + 9.0 + t * 0.15 * uCan2.z) - 0.5) * 0.35;
  m += leaf * uCan.w * 0.12;
  float shade = smoothstep(uCan.y - uCan.z, uCan.y + uCan.z, m);
  // gaps open up toward the thin edge of the canopy more than in its thick middle
  float thick = smoothstep(uCan.y, uCan.y + 0.12, m);
  shade *= 1.0 - flecks(l, t) * mix(1.0, 0.55, thick);
  return shade * uCanSun.w;
}
// gradient noise, about -0.7..0.7 (the value noise's masses sit square on their grid, which shows in big shapes)
float gnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a0 = hash12(i) * 6.2831853, a1 = hash12(i + vec2(1, 0)) * 6.2831853;
  float a2 = hash12(i + vec2(0, 1)) * 6.2831853, a3 = hash12(i + vec2(1, 1)) * 6.2831853;
  return mix(mix(dot(vec2(cos(a0), sin(a0)), f), dot(vec2(cos(a1), sin(a1)), f - vec2(1, 0)), u.x),
             mix(dot(vec2(cos(a2), sin(a2)), f - vec2(0, 1)), dot(vec2(cos(a3), sin(a3)), f - vec2(1, 1)), u.x), u.y);
}
// How much of the sun the clouds over p stop (0 .. 1, x their density). There is no outline: the shade is how thick the
// cloud overhead is (Beer's law), so it thins out to nothing at the rim and deepens toward its thick parts, and
// inside it is as uneven as the cloud. The masses are noise bent by noise, in groups with clear sky between; four
// sizes of it, each about half the last, so they heap and tear. Some of their edges come on quickly and others
// trail off over metres (lost and found, as a painter leaves them). They change slowly as they drift.
float cloudShade(vec2 p, vec2 d) {
  float tm = uCloudT * uCloud2.z;
  vec2 q = vec2((dot(p, d) - uCloudT * uCloud.z) / uCloud.y, dot(p, vec2(-d.y, d.x))) * uCloud.x;
  vec2 b = q + 0.5 * vec2(gnoise(q * 0.7 + 11.3 + tm * 0.3), gnoise(q * 0.7 + 47.9 - tm * 0.3));
  float m = 0.6 * gnoise(b + tm * 0.2 + 1.7) + 0.35 * gnoise(q * 0.37 + 3.7 + tm * 0.1);
  m += uCloud2.y * (0.5 * gnoise(ROT * b * 2.1 + 17.0 - tm * 0.4) + 0.28 * gnoise(b * 4.4 + 5.1 + tm * 0.7) + 0.15 * gnoise(ROT * b * 9.1 + 2.3 - tm));
  float x = max(m - uCloud2.w, 0.0) * uCloud.w * mix(0.42, 1.0, smoothstep(-0.2, 0.2, gnoise(q * 0.9 + 71.0 - tm * 0.2)));
  float s = 1.0 - exp(-x * sqrt(x));
  // in the half-light the edge catches on the grass: its tufts, which stay where they are, darken and light up one
  // after another as it passes over them
  float tufts = gnoise(p * 1.5 + 3.1) * 0.65 + gnoise(ROT * p * 3.7 + 9.4) * 0.45;
  return clamp(s + uCloudTuft * tufts * 4.0 * s * (1.0 - s), 0.0, 1.0);
}
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw;
  vec2 d = uWindDir, pd = vec2(-d.y, d.x);
  float along = dot(p, d), across = dot(p, pd);
  float g = fbm(vec2(along * uGust.x - uTime * uGust.y, across * uGust.x * 0.45 + uTime * 0.02));
  g = smoothstep(0.32, 0.78, g);
  float shade;
  if (uCan2.w > 0.5) shade = uCloud2.x > 0.5 ? leafShade(p, uTime) : 0.0;
  else shade = uCloud2.x > 0.5 ? cloudShade(p, d) * uCloudDensity : 0.0;
  float light = 1.0 - shade;
  if (uWoods.x > 0.0) light *= 1.0 - treeShade(p) * uWoods.x;
  if (uWoods.y > 0.0) light *= 1.0 - mountainShade(p) * uWoods.y;
  if (uDesert.x + uDesert.y + uDesert.z > 0.0) {
    // a shadow is a shadow: where two fall together it is no darker
    float sh = uDesert.x > 0.0 ? duneShadow(p) * uDesert.x : 0.0;
    if (uDesert.y > 0.0) sh = max(sh, mesaShade(p) * uDesert.y);
    if (uDesert.z > 0.0) sh = max(sh, duneRangeShade(p) * uDesert.z);
    light *= 1.0 - sh;
  }
  float over = 0.0;
#ifdef TUFTS
  if (uDirect > 0.0 && length(p - uStand.zw) < 24.0) over = tuftsOver(p) * uDirect;
  if (uDesert.w > 0.0) light *= 1.0 - wallShade(p) * uDesert.w;
#endif
  o = vec4(g, 1.0 - (1.0 - light) * uDirect, over, 1.0);
#ifdef BERGS
  o.a = o.g; // (a: without the ice's shadows, for the ice's own sides, which are at no one height)
  o.g *= 1.0 - bergShade(p) * uDirect;
#endif
}
`

// ---- GPU brushes into the edit textures --------------------------------------------------------
// ---- the cursor's push: a damped spring per texel --------------------------------------------------
// rg = how far the grass here is bent (as a lean), ba = how fast that is changing. Under the cursor the
// spring's rest point is the parted shape and it is stiff (the grass gives way at once); once the
// cursor has passed the rest point is upright again and the spring is soft and underdamped, so the
// grass comes back over about a second with a little overshoot. The cursor is swept along this frame's
// segment, so a fast flick still parts everything it crossed.
export const pushSimFrag = /* glsl */ `
uniform sampler2D uPrev;
uniform vec4 uRect, uPrevRect;
uniform vec4 uSeg;    // cursor last frame xz, this frame xz
uniform vec4 uPushC;  // radius, strength (0 = no cursor), sweep (0..1, already x speed), dt
uniform vec2 uVelDir; // the cursor's direction of travel
uniform vec4 uSpring; // spring back (rad/s), damping, give way (rad/s), -
in vec2 vUv;
out vec4 o;
void main() {
  vec2 xz = uRect.xy + vUv * uRect.zw;
  vec2 pu = (xz - uPrevRect.xy) / uPrevRect.zw;
  vec4 s = any(lessThan(pu, vec2(0.0))) || any(greaterThan(pu, vec2(1.0))) ? vec4(0.0) : texture(uPrev, pu);
  vec2 d = s.xy, v = s.zw;

  vec2 a = uSeg.xy, ab = uSeg.zw - uSeg.xy;
  float h = clamp(dot(xz - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
  vec2 off = xz - (a + ab * h);
  float R = uPushC.x, r = length(off), q = r / R;
  // how firmly the cursor holds the grass here: a soft round footprint
  float w = uPushC.y * (1.0 - smoothstep(0.45, 1.0, q));
  // the parted shape: out from the centre, rising from a small tuft in the middle to a peak at a
  // third of the radius and easing to nothing at the rim; plus a sweep along the motion
  vec2 dir = r > 1e-5 ? off / r : vec2(0.0);
  float outAmt = smoothstep(0.0, 0.32, q) * (1.0 - smoothstep(0.35, 1.0, q) * 0.85);
  vec2 target = dir * outAmt * 1.05 + uVelDir * uPushC.z * (1.0 - smoothstep(0.1, 1.0, q));
  float tl = length(target);
  if (tl > 1.1) target *= 1.1 / tl;

  float om = mix(uSpring.x, uSpring.z, w);
  float ze = mix(uSpring.y, 0.9, w);
  float dt = uPushC.w;
  vec2 acc = om * om * (target * w - d) - 2.0 * ze * om * v;
  v += acc * dt;
  d += v * dt;
  float dl = length(d);
  if (dl > 1.3) d *= 1.3 / dl;
  o = vec4(d, v);
}
`

// The Marsh's water, stirred: a height field over a window around the focus (the push's size), one
// step of the wave equation per call (Verlet: r this step's height, g the last's). The cursor's path this
// step pushes the water down under a soft round footprint by how fast it moves, so a moving cursor
// leaves a trough behind it that runs out as rings and, faster than the waves, as a V-shaped wake. Dry
// land holds no water (the waves turn back off the shore); a slow pull back to the level keeps it from
// drifting, and the window's rim swallows what reaches it.
export const waveSimFrag = TERRAIN + DUG + /* glsl */ `
uniform sampler2D uPrev;
uniform vec4 uFlow;   // the Stream: x how fast its current runs (× streamFlow; 0 still water)
uniform vec4 uRect, uPrevRect;
uniform vec4 uSeg;    // the cursor's path this step: from xz, to xz
uniform vec4 uWaveC;  // footprint radius (m), push (m/s down), how much salt a stroke by the Exotic Stream lets into it, dt
uniform vec4 uWaveK;  // wave speed (m/s), damping (1/s), the water's level (m), pull back (1/s^2)
uniform sampler2D uTerrain;
uniform vec4 uTerrRect;
uniform sampler2D uRock;    // (rocks.js)
uniform vec4 uRockRect;
in vec2 vUv;
out vec4 o;
#ifdef SALT
uniform vec4 uDyeSeg; // (from xz, to xz)
#endif
vec3 at(vec2 xz) {
  vec2 pu = (xz - uPrevRect.xy) / uPrevRect.zw;
  return any(lessThan(pu, vec2(0.0))) || any(greaterThan(pu, vec2(1.0))) ? vec3(0.0) : texture(uPrev, pu).rgb;
}
void main() {
  vec2 xz = uRect.xy + vUv * uRect.zw;
  float t = uRect.z / float(textureSize(uPrev, 0).x);
  float dt = uWaveC.w, C = uWaveK.x * dt / t;
  // on the Stream the water carries its rings and wake off downstream: they are read from where the
  // current brought this water from
  vec2 xs = uFlow.x > 0.0 ? xz - streamFlow(xz) * uFlow.x * dt : xz;
#ifdef FALLS
  if (texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r < -1.4) xs = xz; // (the pools under the river lie still)
#endif
  vec3 s = at(xs);
  float h = s.x, hp = s.y;
  float lap = at(xs + vec2(t, 0.0)).x + at(xs - vec2(t, 0.0)).x + at(xs + vec2(0.0, t)).x + at(xs - vec2(0.0, t)).x - 4.0 * h;
  float hn = h + (h - hp) * (1.0 - uWaveK.y * dt) + C * C * lap - uWaveK.w * dt * dt * h;
  vec2 a = uSeg.xy, ab = uSeg.zw - uSeg.xy;
  float k = clamp(dot(xz - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
  float q = length(xz - (a + ab * k)) / max(uWaveC.x, 1e-3);
  hn -= uWaveC.y * dt * exp(-q * q * 2.5);
  float ground = texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r;
  ground -= dugAt(xz) * DUG_ON(ground);
  float inWater = smoothstep(uWaveK.z + 0.002, uWaveK.z - 0.012, ground), dye = 0.0;
  hn *= inWater;
#ifdef SALT
  // the pink a stroke lets into the river: the current draws it out and carries it off, and it thins away over some seconds
  vec2 da = uDyeSeg.xy, db = uDyeSeg.zw - da;
  float dq = length(xz - da - db * clamp(dot(xz - da, db) / max(dot(db, db), 1e-8), 0.0, 1.0)) / 0.38;
  dye = min((s.z * exp(-dt / 1.5) + uWaveC.z * dt * exp(-dq * dq * 2.2) * mix(0.35, 1.0, smoothstep(0.2, 0.75, tnoise(xz * 2.3) + 0.35 * (tnoise(xz * 6.1) - 0.5)))) * inWater, 1.2);
#endif
  if (uRockRect.z > 0.0) hn *= 1.0 - smoothstep(0.58, 0.62, textureLod(uRock, (xz - uRockRect.xy) / uRockRect.zw, 0.0).r); // (its rings turn back off the rocks too)
  vec2 e = abs(vUv - 0.5);
  hn *= 1.0 - smoothstep(0.4, 0.5, max(e.x, e.y));
  o = vec4(clamp(hn, -0.2, 0.2), h, dye * (1.0 - smoothstep(0.4, 0.5, max(e.x, e.y))), 1.0);
}
`

// a unit quad placed over the brush in the edit texture; uStamp = centre uv, radius in uv
export const stampVert = /* glsl */ `
uniform vec4 uStamp;
out vec2 vLocal;
void main() {
  vLocal = position.xy;
  vec2 uv = uStamp.xy + position.xy * uStamp.zw;
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}
`
// mowing: rg = lean the mower left, a = time the grass is fully regrown again. Alpha is written
// with MAX blending, so a weaker stroke never undoes a stronger, more recent cut.
export const mowStampFrag = /* glsl */ `
uniform vec4 uVal;
in vec2 vLocal;
out vec4 o;
void main() { if (dot(vLocal, vLocal) > 1.0) discard; o = uVal; }
`
// The Dunes' rake: sand holds no wall steeper than about 34°, and what is dug slumps into a bowl. The field keeps only
// when a spot was cut, and a groove shallows as that lies longer ago (snowCleared): so each stamp is dated further back
// toward its rim, by just as much as gives a bowl's section (the inverses of the two smoothsteps it is read through).
// Written with MAX blending, so a stroke's stamps run together in one smooth trough, and an older one deeper than it stays
export const rakeStampFrag = /* glsl */ `
uniform vec4 uVal; // how far out the grass is cut (share of the bowl), how long a groove takes to fill in (s), when it was cut (the wind's clock), when the grass is regrown
uniform vec4 uPack; // snow: the stamp's middle (world x, z), its radius (m), 1 (sand: 0)
uniform vec3 uLean; // which way is uphill (x, z), by how steep (0..1); the stamp's reach, in bowls
in vec2 vLocal;
out vec4 o;
float ph(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pn(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(ph(i), ph(i + vec2(1, 0)), u.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), u.x), u.y);
}
float unstep(float y) { return 0.5 - sin(asin(clamp(1.0 - 2.0 * y, -1.0, 1.0)) / 3.0); }
void main() {
  // on a slope the sand above a hole runs down into it: its upper side reaches further up, sloping gently, and it ends
  // shallower (or that side would stand as steep as the slope and the bowl's own together)
  vec2 p = vLocal * uLean.z;
  float k = length(uLean.xy), up = k > 1e-3 ? dot(p, uLean.xy) / k : 0.0, far = length(p);
  if (up > 0.0) p -= uLean.xy / k * up * (1.0 - 1.0 / (1.0 + 0.8 * k));
  float q = length(p);
  if (q >= 1.0) discard;
  float deep = (1.0 - smoothstep(0.1, 1.0, q)) * (1.0 - 0.15 * k); // (1 in the middle, level there and at the rim)
  // Snow isn't pushed aside, it packs down underfoot, and it holds together: a flat floor, sides that stand steep under
  // a rounded shoulder, and a rim that has broken a little unevenly (by where it is, so a stroke's stamps agree)
  if (uPack.w > 0.5) {
    vec2 at = uPack.xy + vLocal * uPack.z;
    float e = q + 0.13 * (pn(at * 3.1) - 0.5) + 0.09 * (pn(at * 8.3 + 4.7) - 0.5);
    deep = 1.0 - smoothstep(0.66, 0.97, e);
    deep *= 0.94 + 0.06 * pn(at * 5.3 + 9.1);
  }
  // (r, in snow: that the brush itself was here, and when. The snow gives way further out, where the grass still stands)
  o = vec4(uPack.w > 0.5 && far < uVal.x ? uVal.z : 0.0, 0.0, uVal.z - uVal.y * unstep(1.0 - unstep(deep)), far < uVal.x ? uVal.w : 0.0);
}
`
// Sand can't stand as a thin ridge: where two strokes' bowls meet, what is left between them slumps into both. So a
// spot with lower ground on two opposite sides sinks toward the higher of those two (dates run with depth, the later
// the deeper). The side of a groove has that on one side only, and stays as it is, as does untouched sand broader than
// twice the reach. A little each step (uSlump.x), so it is seen to run, for a moment after a stroke
export const slumpFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform vec4 uNear;  // where it is cut now (uv: min, max); elsewhere it is only carried over
uniform vec4 uSlump; // how far this step, how long a groove takes to fill in (s), the wind's clock, how broad a ridge falls (1 sand's)
in vec2 vUv;
out vec4 o;
float cutAt(ivec2 t) { return texelFetch(uSrc, clamp(t, ivec2(0), textureSize(uSrc, 0) - 1), 0).b; }
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  o = texelFetch(uSrc, t, 0);
  if (any(lessThan(vUv, uNear.xy)) || any(greaterThan(vUv, uNear.zw))) return;
  float low = 0.0, level = uSlump.z - uSlump.y; // (as old as this, a groove is full)
  int n = textureSize(uSrc, 0).x > 0 ? 24 : 0; // (as LOOP_N)
  for (int i = 0; i < n; i++) {
    float a = float(i % 8) * 0.392699, r = (i < 8 ? 1.5 : i < 16 ? 3.0 : 5.0) * uSlump.w; // (texels of 4.7 cm: to 23 cm)
    ivec2 d = ivec2(round(vec2(cos(a), sin(a)) * r));
    low = max(low, min(cutAt(t + d), cutAt(t - d)));
  }
  float now = max(o.b, level);
  if (low > now + 0.01) o.b = mix(now, low, uSlump.x);
}
`
// The Beach's waves carry sand off. Where a wash runs, and under the sea, they do not fill what was raked: they wear down what stands round it,
// so its walls fall away outward and it opens into a broad smooth hollow, that runs out over the beach round it and is gone after a wave or
// two: the beach lies even again, at the height it has been worn to, which passes for its own. A wash runs farther up a groove than up the sand beside it, and
// works there too (uWash.x: how much of that in this step)
export const washFrag = TNOISE + SURF + /* glsl */ `
uniform sampler2D uSrc, uTerrain;
uniform vec4 uRect, uTerrRect;
uniform vec4 uWash; // how much this step, how long a groove takes to fill in (s), the wind's clock, the sea's level
uniform float uDeep; // how deep a groove is (m)
in vec2 vUv;
out vec4 o;
// how much of a groove's depth is dug at a texel (0 .. 1)
float dugOf(ivec2 t) { return 1.0 - smoothstep(0.0, uWash.y, uWash.z - texelFetch(uSrc, clamp(t, ivec2(0), textureSize(uSrc, 0) - 1), 0).b); }
void main() {
  o = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0);
  ivec2 t = ivec2(gl_FragCoord.xy);
  float d0 = dugOf(t), near = 0.0, deep = d0;
  int n = textureSize(uSrc, 0).x > 0 ? 8 : 0; // (as LOOP_N)
  for (int i = 0; i < n; i++) {
    float a = float(i) * 0.785398, d = dugOf(t + ivec2(round(vec2(cos(a), sin(a)) * 2.5))); // (texels of 4.7 cm)
    near += d / 8.0;
    deep = max(deep, d);
  }
  if (deep <= 0.0) return;
  vec2 xz = uRect.xy + vUv * uRect.zw;
  vec4 sh = shoreAt(xz);
  float y = texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r - uWash.w, sea = seaward(sh);
  float p = surfPhase(0.0, xz.x), i = floor(p), f = p - i;
  float rise = max(washRise(uSurf.w * surfSize(i, xz.x), f), washRise(uSurf.w * surfSize(i - 1.0, xz.x), f + 1.0));
  float over = sea * smoothstep(-0.004, 0.012, max(rise, 0.0) - y + uDeep * d0);
  if (over <= 0.0) return;
  // (what stands higher than what lies beside it goes; what is low is not raised)
  float d = mix(d0, max(d0, mix(near, deep, 0.75)), over * uWash.x);
  // (and all of it together comes to pass for the beach's own height)
  d *= pow(1.0 - uWash.x, 0.06 * over);
  o.b = d < 0.01 ? min(o.b, uWash.z - uWash.y) : uWash.z - uWash.y * (0.5 - sin(asin(clamp(2.0 * d - 1.0, -1.0, 1.0)) / 3.0));
}
`
// How wet the Beach's waves have left its sand (r: 1 just now .. 0 dry): all they touch, and down a groove as far as they run in it. It dries
// within seconds (the pattern it goes in is the ground's: soakedAt), so between two waves it pales, and what only the largest reach is dry before
// the next of those. g: the same, but going as slowly as the wet of rain does: where they have lately smoothed the wind's ripples away
export const seaWetFrag = TNOISE + SURF + /* glsl */ `
uniform sampler2D uSrc, uTerrain, uDugOut; // (as it was; the land; the mower's field)
uniform vec4 uTerrRect, uDugRect;
uniform vec4 uWet;  // how much of it dries in this step, the sea's level, how deep a groove is (m), how much of g goes (-1: as it would be if it had long been like this)
uniform vec2 uFill; // how long a groove takes to fill in (s), the wind's clock
in vec2 vUv;
out vec4 o;
float dugOf(ivec2 t) { return 1.0 - smoothstep(0.0, uFill.x, uFill.y - texelFetch(uDugOut, clamp(t, ivec2(0), textureSize(uDugOut, 0) - 1), 0).b); }
void main() {
  vec2 xz = uShoreRect.xy + vUv * uShoreRect.zw, uv = (xz - uDugRect.xy) / uDugRect.zw;
  vec2 was = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0).rg;
  float sea = seaward(shoreAt(xz));
  float y = texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r - uWet.y;
  if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) {
    // (between the four texels round it: the field holds clocks, so it is not blended itself)
    vec2 q = uv * vec2(textureSize(uDugOut, 0)) - 0.5, k = fract(q);
    ivec2 t = ivec2(floor(q));
    y -= uWet.z * mix(mix(dugOf(t), dugOf(t + ivec2(1, 0)), k.x), mix(dugOf(t + ivec2(0, 1)), dugOf(t + 1), k.x), k.y);
  }
  float p = surfPhase(0.0, xz.x), i = floor(p), f = p - i;
  bool settle = uWet.w < 0.0;
  float rise = settle ? uSurf.w * (0.95 + 0.35 * tnoise(vec2(xz.x * 0.4 + 9.0, 3.0)))
    : max(washRise(uSurf.w * surfSize(i, xz.x), f), washRise(uSurf.w * surfSize(i - 1.0, xz.x), f + 1.0));
  float touched = max(sea * smoothstep(-0.009, 0.004, max(rise, 0.0) - y), smoothstep(0.0, -0.01, y));
  // (long so, it is the drier the higher up, where fewer of them come)
  o = settle ? vec4(touched * mix(1.0, 0.15, smoothstep(0.3, 1.0, y / max(rise, 1e-3))), touched, 0.0, 1.0) : vec4(max(vec2(touched), was - uWet.xw), 0.0, 1.0);
}
`
// hand paint: additive tone, soft falloff
export const handStampFrag = /* glsl */ `
uniform float uAmount;
in vec2 vLocal;
out vec4 o;
void main() {
  float d2 = dot(vLocal, vLocal);
  if (d2 > 1.0) discard;
  o = vec4(uAmount * (1.0 - d2), 0.0, 0.0, 0.0);
}
`
// sowing: a full pass over the species field (it reads what stands there now). Texels near the centre
// are all sown; over the rim fewer and fewer are, so a sowing blends into its neighbours. What stands
// there becomes the old species (the incoming one, once most of it has come in), and the clock starts.
export const sowFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform vec4 uStamp; // centre uv, radius uv
uniform vec4 uVal;   // species + 1, now, field species + 1, time until a sowing has mostly come in
in vec2 vUv;
out vec4 o;
float h12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
void main() {
  vec4 s = texture(uSrc, vUv);
  o = s;
  float d = length((vUv - uStamp.xy) / uStamp.zw);
  if (d > 1.0 || h12(gl_FragCoord.xy) > 1.0 - smoothstep(0.55, 1.0, d)) return;
  if (abs(s.g - uVal.x) < 0.5) return; // already coming in
  float cur = s.r > 0.5 ? s.r : uVal.z;
  if (s.g > 0.5 && uVal.y > s.b + uVal.w) cur = s.g;
  float keep = abs(cur - uVal.z) < 0.5 ? 0.0 : cur; // 0 = follows the field's species
  if (abs(cur - uVal.x) < 0.5) { o = vec4(keep, 0.0, 0.0, 0.0); return; }
  o = vec4(keep, uVal.x, uVal.y, 0.0);
}
`
export const fillFrag = /* glsl */ `
uniform vec4 uVal;
out vec4 o;
void main() { o = uVal; }
`

// ---- godrays: a few narrow beams slanting down along the sun, at random spots ---------------------
// Each beam is an axis through its ground spot along the sun direction with a Gaussian profile of
// radius r. Its strength fades in and out over its life (set per frame on the CPU), and it fades
// where its ground spot lies in cloud shade.
const RAYS = /* glsl */ `
#define NRAYS 6
uniform vec4 uRayA[NRAYS]; // ground spot xyz, radius (m)
uniform float uRayS[NRAYS]; // strength 0..1 (0 = off)
uniform vec4 uRayP; // air haze, ground lift, height the haze fades out by (m), streak depth
uniform float uRayTime;
// squared distance from p to beam i's axis
float rayD2(vec3 p, int i) {
  vec3 w = p - uRayA[i].xyz;
  float ws = dot(w, uSunDir);
  return dot(w, w) - ws * ws;
}
float rayHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float rayNoise(float x) {
  float i = floor(x), f = x - i;
  return mix(rayHash(i), rayHash(i + 1.0), f * f * (3.0 - 2.0 * f));
}
// A beam is a bundle of finer shafts, as light through broken cloud is: brightness varies across the
// beam (never along it), so it reads as streaks running down the light. x = metres across the beam.
float rayStreaks(float x, int i, float time) {
  float seed = dot(uRayA[i].xz, vec2(3.7, 5.3));
  float n = 0.6 * rayNoise(x * 2.4 + seed) + 0.4 * rayNoise(x * 6.1 + seed * 1.7 + time * 0.07);
  return mix(1.0 - uRayP.w, 1.0, smoothstep(0.25, 0.75, n));
}
// metres across beam i at p (horizontal, perpendicular to the sun)
float rayAcross(vec3 p, int i) {
  vec3 u = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)) + vec3(1e-5));
  return dot(p - uRayA[i].xyz, u);
}
`

// ---- shared by blades and ground -----------------------------------------------------------------
export const FIELDS = LOOPS + /* glsl */ `
uniform sampler2D uPaint;
uniform sampler2D uDyn;
uniform sampler2D uTerrain; // rgba: height, normal xyz
uniform sampler2D uMow;     // rg lean (on the Snowfield r is when the brush cut the grass, on the snowfall's clock), b when the snow or sand was cut away, a regrown-at time
uniform sampler2D uPush;    // the cursor's push: rg bend, ba its rate of change
uniform vec4 uPaintRect, uDynRect, uTerrRect, uEditRect, uPushRect;
uniform vec4 uPaintMean;    // mean tone, base comb dir xy: used past the paint window's edge
uniform vec3 uSunDir;  // the way to what lights the land: the sun by day, the moon by night
uniform vec4 uKey;     // how strong that light is (0 in the blue hours: only the sky's), the sine of its height, -, -
uniform vec4 uLight;  // slopeK, cloudShadow, tipLift, rootDark
uniform vec4 uLight2; // gustLift, jitter, fog density, fog start
uniform vec4 uMowP;   // height, regrow s, lift, stripe
// what the mower leaves standing (P.stubble): a stub's width (m), how far the cut slants across it (x its width), how far
// the tops stray from one level (share of the cut's height), how much of the wind's and the cursor's push it feels
uniform vec4 uStub;
uniform vec4 uStub2; // how much of a whole blade's dark foot it loses, how much lighter the ground between them is, how far each leans its own way, how much of the mower's lean it keeps
uniform vec4 uStub3; // how close a tuft's stand together, how much of the snow stays on a mown path's floor (share), how long the quickest plant takes to grow back (s), -
uniform float uNow;
uniform vec3 uCamPos;
uniform vec2 uCamRight, uCamFwd; // camera axes on the ground plane
uniform vec4 uNearC; // near zone: centre xz, half-size across, half-size along
uniform float uNearFade; // fraction of the near zone's radius its edge fades over
uniform vec4 uFarC;  // far ring centre xz, radius, fade width
uniform vec4 uThin;  // thinning: full-density distance, fewest kept, focus height, -
uniform vec4 uBrush; // xz, radius, alpha: the brush ring drawn on the grass
uniform vec2 uWindDir;
uniform vec4 uWind;  // strength, flutter, -, -
uniform float uCombAmt;
uniform vec4 uSheen; // toward sun, toward camera, -, -
uniform sampler2D uSpField; // r old species + 1 (0 = the field's), g incoming + 1 (0 = none), b sown at
uniform sampler2D uSpTab;   // species table (species.js): 5 texels per species
uniform vec4 uSpK;          // the field's species, sprout jitter s, cut-to-sprout s, ramp rows
uniform float uWitherRow;
uniform sampler2D uCover;   // the Dunes' cover (coverBakeFrag)
uniform vec4 uCoverRect;
uniform sampler2D uSandN;   // two noises, spread evenly over 0..1 (grain.js): r fine, g over metres
uniform sampler2D uRip;     // the wind's ripples (grain.js)
uniform sampler2D uPit;     // the dabs rain leaves on sand (grain.js)

#ifdef RIM
// The headland's own land, up to its rim (crags.js): r as the maps read it, g how well grass grows, b how high it would lie if it did not end, a how far in from the rim (m; less than 0: past it)
uniform sampler2D uRim;
#if !defined(LAND) || LAND != 9
// where in the plan (its points) a place w lies. Past its end it is read back again, as in a mirror: from the hilltops one sees further than that
vec2 landFold(vec2 w, int N) {
  vec2 p = abs((w / 80.0 + 0.5) * float(N) - 1.5) + 1.0;
  return clamp(float(N - 2) - abs(float(N - 2) - p), 1.0, float(N - 2));
}
#endif
vec4 rimPlan(vec2 w) {
  int N = textureSize(uRim, 0).x;
  vec2 p = landFold(w, N), i = min(floor(p + 0.5), float(N - 2)), f = p - i;
  vec2 W[3] = vec2[3](0.5 * (0.5 - f) * (0.5 - f), 0.75 - f * f, 0.5 * (0.5 + f) * (0.5 + f));
  vec4 s = vec4(0.0);
  for (int k = 0; k < 9; k++) s += W[k % 3].x * W[k / 3].y * texelFetch(uRim, ivec2(i) + ivec2(k % 3 - 1, k / 3 - 1), 0);
  return s;
}
// how much its snow sinks toward the rim, d m in from it (as in crags.js)
float rimSag(float d) { return 0.26 * smoothstep(1.7, -0.1, d); }
// how high the rock stands to the snow there (m; -1: it has fallen away. cliff.js)
uniform sampler2D uRimTop;
uniform vec4 uRimTopR;
float rimTop(vec2 w) { return texture(uRimTop, (w - uRimTopR.xy) / uRimTopR.zw).r; }
#endif
#ifdef ABYSS
// Past a headland's rim (valley.js): the air one looks down through. What lies deep goes blue with it, and mist lies there, that rises as the weather
// turns: thick under its top, thinning out over it, in slow banks. Walked in one step, as its thickness falls off evenly with height
uniform vec4 uAbyss;  // how high the mist's top is, how soon it thins over that (m), how thick it is (1/m), how deep the valley lies (m)
uniform vec4 uAbyss2; // how far the wind has carried it (m), how much of it there is (0: a clear day .. 1), -, -
uniform vec3 uDeepA, uDeepB; // the air's colour in the shade, and in the light
vec3 deepAir(vec3 c, vec3 p) {
  float under = -p.y - 1.2 - uAbyss2.z; // (z: how far down it is still the land one plays on)
  if (under <= 0.0) return c;
  vec3 v = p - uCamPos;
  float L = length(v);
  v /= L;
  // (where the way there passes through the mist's top its banks are read; and once more further down, so they lie behind each other)
  float t1 = clamp((uAbyss.x + 1.0 - uCamPos.y) / min(v.y, -0.02), 0.0, L), t2 = clamp((uAbyss.x - 3.0 - uCamPos.y) / min(v.y, -0.02), 0.0, L);
  vec2 q1 = uCamPos.xz + v.xz * t1 - uWindDir * uAbyss2.x, q2 = uCamPos.xz + v.xz * t2 - uWindDir * uAbyss2.x * 0.6;
  float n1 = textureLod(uSandN, q1 * 0.013, 0.0).g, n2 = textureLod(uSandN, q2 * 0.021 + 0.37, 0.0).g, bank = 0.6 * n1 + 0.4 * n2;
  float top = uAbyss.x + (bank - 0.5) * (2.0 + 5.0 * uAbyss2.y), a = min((p.y - top) / uAbyss.y, 60.0), b = min((uCamPos.y - top) / uAbyss.y, 60.0);
  // (its thickness: 1 under its top, falling off over it)
  float A = a > 0.0 ? exp(-a) : 1.0 - a, B = b > 0.0 ? exp(-b) : 1.0 - b, way = uAbyss.y * (A - B) / max(-v.y, 0.06);
  float mist = 1.0 - exp(-uAbyss.z * max(way, 0.0) * (0.55 + 0.9 * bank));
  // the blue of the air itself: by how far down, and how far off
  float blue = 1.0 - exp(-under * 0.0032 - max(L - 26.0, 0.0) * (0.0026 + 0.004 * uAbyss2.y));
  c = mix(c, uDeepA, 0.85 * blue * smoothstep(0.0, 5.0, under));
  float lit = smoothstep(0.25, 0.8, bank + 0.22 * dot(v.xz, uSunDir.xz) + 0.1);
  return mix(c, mix(uDeepA, uDeepB, 0.25 + 0.75 * lit), mist * smoothstep(0.0, 2.5, under));
}
#endif
vec2 rectUv(vec2 xz, vec4 r) { return (xz - r.xy) / r.zw; }
float inside(vec2 uv, float m) { vec2 a = abs(uv - 0.5); return 1.0 - smoothstep(0.5 - m, 0.5, max(a.x, a.y)); }
vec4 terrainAt(vec2 xz) { return texture(uTerrain, rectUv(xz, uTerrRect)); }
// the ground a plant roots in: the land; and among the Rocky Falls' rock the top of that, wherever anything grows on it (cascade.js: sod), else far down, where nothing does. lit: where it has its light from, on
// a rock's edge from a little way in, as the land falls away there; z 1: the land lies far under it, and what light that has is no matter (the rocks' shade up here: rockField)
#if !defined(EMBERLIT) && !defined(VIOLET) && !defined(SALT) // (the plants of the maps with a look of their own read as many pictures as they may already)
uniform sampler2D uSod;
uniform float uSodK; // 0: there is none
#endif
vec4 rootAt(vec2 xz, out vec3 lit) {
  lit = vec3(xz, 0.0);
  vec4 t = terrainAt(xz);
#if !defined(EMBERLIT) && !defined(VIOLET) && !defined(SALT)
  if (uSodK > 0.0) {
    vec2 uv = xz / 44.0 + 0.5;
    if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
      vec4 s = texelFetch(uSod, ivec2(uv * vec2(textureSize(uSod, 0))), 0);
      if (s.r < 900.0) {
        lit = vec3(xz + s.ba, s.g);
        t = vec4(s.r, s.g > 0.5 ? vec3(0.0, 1.0, 0.0) : terrainAt(lit.xy).yzw);
      }
    }
  }
#endif
  return t;
}
float castShade(vec2 xz, float far);
uniform float uBrink; // nothing grows lower than this (m): past the rim of the Rocky Snow's headland
uniform float uOneShade; // 1: the Rocky Dunes' sand: a dune's own shade and what the cliffs throw on it are one (sandSees)
uniform float uDusk; // 1: the Beach's sand: its own shade fades with the light (sandTone), and what is thrown up of it is fainter (sandVert)
uniform vec4 uCastK; // the shadows the plants cast (below): how dark on the ground (0: nothing casts), on the plants, how far a shadow softens (m to each m up), a texel (m)
vec4 paintAt(vec2 xz) {
  vec2 uv = rectUv(xz, uPaintRect);
  return mix(vec4(uPaintMean.x, uPaintMean.yz, 0.5), textureLod(uPaint, uv, 0.0), inside(uv, 0.06)); // (Lod: it is read inside loops, where the compiler can't take a slope; the texture has one size)
}
vec4 dynAt(vec2 xz) {
  vec2 uv = rectUv(xz, uDynRect);
  return mix(vec4(0.3, 1.0, 0.0, 1.0), texture(uDyn, uv), inside(uv, 0.05));
}
// The shadows the tussocks throw over the sand (dyn.b: tuftsOver): single leaves' at the far end, drawn out along
// the sun, closing to one mass toward the foot. m: how far under their tops this point lies; frag: per pixel (a
// blade's root only wants the mass)
float tuftShade(vec2 xz, float m, bool frag) {
  return castShade(xz, smoothstep(0.05, 0.6, m)) * min(uCastK.x * 1.25, 1.0);
}
float baseTone(float paint, vec3 n, vec4 dyn) {
  float t = paint;
  // in cloud shadow only sky light remains: the sun-facing slope term mostly fades
  t += ((dot(normalize(n), uSunDir) - uSunDir.y) * uKey.x + uKey.y - 0.55) * uLight.x * mix(0.3, 1.0, dyn.g);
  t -= (1.0 - dyn.g) * uLight.y;
  return t;
}
// What the light from the sky does to a surface's colour, over the hour's own ramp: the sky's light falling on
// it, facing n (uSkyL: skyLight in daylight.js), and the sun's where it reaches (lit 0..1), beside the light
// the ramps were tuned in, midday's in full sun (uSkyR), which it leaves alone. So a shade fills with the colour of
// the sky over it, and a side turned to the sunset takes its orange. The ramps hold the hour's general colour
// already, so what the light is on level ground shows only in part, and what a surface's own facing adds
// to that in full, most with the sun low (uKey.z). It turns the hue; how light a surface is
// stays its tone's, but for a little: the side the sky's brighter part lights is lighter.
uniform vec3 uSkyL[4];
uniform vec3 uSkyR[2];
uniform vec4 uSkyS; // the sun's (or the moon's) light beside the sky's, and how strongly all this shows
vec3 skyLit(vec3 n, float lit) {
  if (uSkyS.w <= 0.0) return vec3(1.0);
  const vec3 Y = vec3(0.3, 0.55, 0.15);
  vec3 e0 = uSkyL[0] + uSkyL[2] * n.y, e = e0 + uSkyL[1] * n.x + uSkyL[3] * n.z;
  float s = clamp(1.0 + 0.8 * (dot(n, uSunDir) - uSunDir.y), 0.2, 1.6);
  vec3 r = 1.0 / (uSkyR[0] + uSkyR[1] * n.y);
  vec3 t0 = (e0 + uSkyS.rgb * lit) * r, t = (e + uSkyS.rgb * s * lit) * r;
  t0 /= max(dot(t0, Y), 1e-3);
  t /= max(dot(t, Y), 1e-3);
  t = ((t - t0) * 1.1 + (dot(e, Y) / max(dot(e0, Y), 1e-3) - 1.0) * 0.8) * uKey.z;
  t0 -= 1.0;
  t0 /= 1.0 + 1.2 * max(max(abs(t0.r), abs(t0.g)), abs(t0.b)); // (a night's deep blue held back)
  return max(1.0 + (t0 * 0.36 + t) * uSkyS.w, 0.0);
}
// grow: 0 just cut .. 1 fully regrown; yz: the lean the mower left
// R: how long this plant takes to regrow (its species')
vec3 mowAt(vec2 xz, float R) {
  vec2 uv = rectUv(xz, uEditRect);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(1.0, 0.0, 0.0);
  vec4 m = texture(uMow, uv);
  float cut = clamp((m.a - uNow) / max(R, 1e-3), 0.0, 1.0);
  return vec3(smoothstep(0.0, 1.0, 1.0 - cut), m.r > 10.0 ? vec2(0.0) : m.rg); // (a clock, not a lean: they start at 1000)
}
float nearZone(vec2 xz);
// ---- the shadows the grass throws (P.grassShade) ----
// (uGrassSh) r: how high the shadow stands over the ground here (m), g: how tall the grass itself does (grassShadeFrag)
uniform sampler2D uGrassSh;
uniform vec4 uGrassShRect;
uniform vec4 uGrassK; // how far they drop the tone (0: none on this map, or no sun), how deep under their edge they fill (m), how uneven the tufts stand, how high they reach on average in a level sward (x its height)
vec2 grassShAt(vec2 xz) {
  vec2 uv = rectUv(xz, uGrassShRect);
  return mix(textureLod(uGrassSh, vec2(0.5), 12.0).rg, textureLod(uGrassSh, uv, 0.0).rg, inside(uv, 0.08)); // (past the window, the mean)
}
// how dark it is d m under a shadow's edge (0 .. 1)
float shadeUnder(float d) { return 1.0 - exp(-max(d - 0.015, 0.0) / uGrassK.y); }
// how much more of the sun the grass round it keeps from a point y m over the ground at xz than a level sward H m tall
// would at that height (less than 0: it stands clearer). Every sward shades its own feet, and the ramp and the
// root's dark (uLight.w) were tuned with that in them, so only what differs shows: the field keeps its colours, its
// tufts' lit sides rising as their far sides sink. H 0: all of it. One look-up for each blade, where it stands: so a
// shadow's edge runs along whole blades, and never as a line drawn over them
float grassShade(vec2 xz, float y, float H, vec4 dyn) {
  if (uGrassK.x <= 0.0) return 0.0;
  float s = shadeUnder(grassShAt(xz).r - y) - shadeUnder(H * uGrassK.w - y);
  // the light sides rise less, and never far (a bank with open water on its sunny side has nothing to shade its feet,
  // and would glow; the palest lemon is near white), and not at all in a cloud's shade
  return s < 0.0 ? 0.2 * (exp(4.0 * s) - 1.0) * dyn.g : s * mix(0.3, 1.0, dyn.g);
}
// ---- the shadows the plants cast (P.grassShade.cast) ----
// The plants drawn a second time each frame, by the very shaders that draw them (CAST), but laid down along the light onto
// the ground: so a shadow is the plant's own, as grown, cut, bent by the wind or parted by the cursor as it is.
// uCast: r how much of the ground here lies in one's shadow, g how high over the ground what throws it is (x CAST_H m)
#define CAST_H 2.0
uniform sampler2D uCast;
uniform vec4 uCastRect;
uniform float uCastL; // how far they reach from the light: 1, or in the blue hours, with only the sky's light, toward 0: a plant then shades just the ground under it
#ifndef CAST_LEAST
#define CAST_LEAST 0.17 // (with the light lower than this, up for each m along, shadows grow no longer)
#endif
// where the shadow of what is h m over the ground at xz falls, the land there facing n
vec2 castTo(vec2 xz, float h, vec3 n) {
  vec2 s = normalize(uSunDir.xz + vec2(1e-5));
  float t = max(uSunDir.y / max(length(uSunDir.xz), 1e-3) + dot(n.xz, s) / max(n.y, 0.2), CAST_LEAST);
  return xz - s * h / t * uCastL;
}
#ifdef CAST
out float vCast; // (m over the ground)
vec4 castPos(vec3 p, vec4 ter, float dip) {
  vCast = p.y + dip - ter.x;
  return vec4((castTo(p.xz, vCast, ter.yzw) - uCastRect.xy) / uCastRect.zw * 2.0 - 1.0, 0.0, 1.0);
}
#endif
// how far the ground at xz lies in the plants' shadow (0..1): crisp at a plant's foot, softer the higher what throws it.
// Past the near plants, far (what the map has for the distance)
float castShade(vec2 xz, float far) {
  float k = smoothstep(0.1, 0.7, nearZone(xz));
  if (uCastK.x <= 0.0 || uCastRect.z <= 0.0 || k <= 0.0) return far;
  vec2 uv = rectUv(xz, uCastRect), b = textureLod(uCast, uv, 3.0).rg;
  float MIN = 1.4, C0 = 0.1;
#ifdef COVER
#if COVER == 2 || COVER >= 5
  MIN = 3.4; // (thin ends broke up into slivers on the bright snow, and on the Exotic Dunes' pale sand)
  C0 = 0.2;
#endif
#endif
  float h = b.g / max(b.r, 0.01) * CAST_H;
  float soft = uCastK.z, faint = 0.72;
#if defined(COVER) && COVER == 7
  // (a palm's crown, two metres up: with the sun high its fronds still show over the pale sand; with it low their shadows,
  // and the far ends of the grass's, come from far off, and are soft and fainter)
  float low = 1.0 - smoothstep(0.16, 0.5, uSunDir.y), most = mix(0.7, 3.0, low);
  b = mix(textureLod(uCast, uv, 3.0 + 2.0 * low).rg, b, smoothstep(0.0, 0.12, b.r));
  h = b.g / max(b.r, 0.01) * CAST_H;
  h = most * (1.0 - exp(-h / most));
  soft *= 1.0 + 2.0 * low;
  faint -= 0.12 * low;
#endif
  float w = max(h * soft, uCastK.w * MIN), lod = log2(w / uCastK.w);
#if defined(COVER) && COVER >= 5
  // (read more often, from the next finer copy: under a low sun a leaf's shadow is long and thin, and it came out as a string of beads)
  float c = 0.0, turn = 0.6;
  int taps = b.r > 0.002 ? LOOP_N(uCast, 10) : 0;
  for (int i = 0; i < taps; i++) {
    c += 0.1 * textureLod(uCast, uv + vec2(cos(turn), sin(turn)) * sqrt((float(i) + 0.5) * 0.1) * 0.62 * w / uCastRect.z, max(lod - 1.0, 0.0)).r;
    turn += 2.39996;
  }
#else
  vec2 e = vec2(0.36, 0.14) * w / uCastRect.z;
  float c = 0.25 * (textureLod(uCast, uv + e, lod).r + textureLod(uCast, uv - e, lod).r + textureLod(uCast, uv + vec2(-e.y, e.x), lod).r + textureLod(uCast, uv + vec2(e.y, -e.x), lod).r);
#endif
  return mix(far, smoothstep(C0, 0.8, c) * mix(1.0, faint, smoothstep(0.25, 1.0, h)), k);
}
// and how far a point of a plant, h m over the ground, lies in the shadow of the ones between it and the light
float castOver(vec2 xz, float h, vec3 n) {
  if (uCastK.y <= 0.0 || uCastRect.z <= 0.0) return 0.0;
  vec2 uv = rectUv(castTo(xz, h, n), uCastRect), c = textureLod(uCast, uv, 2.5).rg;
  return c.r * smoothstep(0.0, 0.16, c.g / max(c.r, 0.01) * CAST_H - h) * inside(uv, 0.05);
}
// ---- species (species.js) ----
vec4 spRow(float id, int c) { return texelFetch(uSpTab, ivec2(c, int(id + 0.5)), 0); }
float lutY(float row) { return (row + 0.5) / uSpK.w; }
float spHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float spNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(spHash(i), spHash(i + vec2(1, 0)), u.x), mix(spHash(i + vec2(0, 1)), spHash(i + vec2(1, 1)), u.x), u.y);
}
// how unevenly tall the grass stands (-1 .. 1), in tufts a stride across and smaller ones between
float tuftRise(vec2 p) {
  p = mat2(0.8, -0.6, 0.6, 0.8) * p;
  return (spNoise(p * 1.15 + 3.1) * 0.7 + spNoise(mat2(0.6, 0.8, -0.8, 0.6) * p * 2.6 + 17.3) * 0.3 - 0.5) * 2.0;
}
// three octaves of it, turned against each other (the sand's masses, streaks and ripples)
float sfbm(vec2 p) {
  float a = spNoise(p) * 0.55;
  p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.03 + 13.1;
  a += spNoise(p) * 0.28;
  p = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.07 + 7.7;
  return a + spNoise(p) * 0.17;
}
// a plant's place in the queue when a sowing comes in (0 first .. 1 last): neighbours tend to go
// together, so the new species arrives as small clumps rather than salt and pepper
float plantRank(vec2 c) { return smoothstep(0.12, 0.88, 0.5 * spHash(c * 91.7) + 0.5 * spNoise(c * 1.7)); }
// what grows at clump centre c: species, age (s; 1e6 = long grown); and while a sowing comes in, the
// old plant is cut to stubble (cut = 1) that holds a moment, then sinks into the ground (wither 0..1)
// over the last 0.8 s before the new plant starts from seed there
struct Plant { float id; float age; float wither; float cut; };
Plant plantAt(vec2 c) {
  Plant p = Plant(uSpK.x, 1e6, 0.0, 0.0);
  vec2 uv = rectUv(c, uEditRect);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return p;
  vec4 s = texture(uSpField, uv);
  if (s.r > 0.5) p.id = s.r - 1.0;
  if (s.g < 0.5) return p;
  float tsw = s.b + uSpK.z + max(plantRank(c) - 0.1, 0.0) / 0.9 * uSpK.y;
  if (uNow < tsw) { p.cut = 1.0; p.wither = smoothstep(tsw - 0.8, tsw, uNow); return p; }
  p.id = s.g - 1.0;
  p.age = uNow - tsw;
  return p;
}
// the species most of the ground at xz carries (for the ground's tone and clippings)
float dominantAt(vec2 xz) {
  vec2 uv = rectUv(xz, uEditRect);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return uSpK.x;
  vec4 s = texture(uSpField, uv);
  if (s.g > 0.5 && uNow > s.b + uSpK.z + 0.5 * uSpK.y) return s.g - 1.0;
  return s.r > 0.5 ? s.r - 1.0 : uSpK.x;
}
// the ground's species at xz: what grew there before a sowing, what was sown, and how far the new
// plants have filled in (0..1)
vec3 groundSpecies(vec2 xz) {
  vec2 uv = rectUv(xz, uEditRect);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(uSpK.x, uSpK.x, 0.0);
  vec4 s = texture(uSpField, uv);
  float old = s.r > 0.5 ? s.r - 1.0 : uSpK.x;
  if (s.g < 0.5) return vec3(old, old, 0.0);
  float id = s.g - 1.0;
  float t = (uNow - s.b - uSpK.z - 0.5 * uSpK.y) / max(0.4 * spRow(id, 1).x, 1e-3);
  return vec3(old, id, smoothstep(0.0, 1.0, t));
}
vec4 pushAt(vec2 xz) {
  vec2 uv = rectUv(xz, uPushRect);
  return mix(vec4(0.0), texture(uPush, uv), inside(uv, 0.02));
}
vec2 camDirXZ(vec2 xz) {
#ifdef CAST
  return normalize(uSunDir.xz + vec2(1e-5)); // (a card faces the light it casts in: so its shadow stays as it is while the camera turns)
#endif
  vec2 d = uCamPos.xz - xz;
  float l = length(d);
  return l > 1e-4 ? d / l : vec2(0.0, 1.0);
}
// LOD zones: 1 inside the near zone (a squared ellipse facing the camera), fading to 0 at its rim
float nearZone(vec2 xz) {
  vec2 dv = xz - uNearC.xy;
  vec2 q = abs(vec2(dot(dv, uCamRight) / uNearC.z, dot(dv, uCamFwd) / uNearC.w));
  q *= q;
  float e = sqrt(sqrt(dot(q, q)));
  return 1.0 - smoothstep(1.0 - uNearFade, 1.0, e);
}
float farZone(vec2 xz) { return 1.0 - smoothstep(uFarC.z - uFarC.w, uFarC.z, length(xz - uFarC.xy)); }
// the lean a whole mass shares (comb + wind), which sheen reads so masses brighten as one shape
float sheenAt(vec4 pf, vec4 dyn, vec2 cd) {
  vec2 sunXZ = normalize(uSunDir.xz + vec2(1e-4));
  vec2 shared = pf.gb * uCombAmt + uWindDir * uWind.x * (0.2 + 0.9 * dyn.r);
  return dot(shared, sunXZ) * uSheen.x - dot(shared, cd) * uSheen.y;
}
// Past the focus a blade covers fewer pixels, so fewer are kept (with wider cards), by (ref / d)^2.
// It all happens inside the blur, where the thinning can't be seen.
float keepAt(vec2 xz) {
  float d = length(vec3(xz.x - uCamPos.x, uCamPos.y - uThin.z, xz.y - uCamPos.z));
  float k = uThin.x / max(d, 1e-3);
  return clamp(k * k, uThin.y, 1.0);
}
float brushRing(vec2 xz) {
  if (uBrush.w <= 0.0) return 0.0;
  float d = length(xz - uBrush.xy);
  float w = max(0.05, uBrush.z * 0.14);
  return uBrush.w * (1.0 - smoothstep(0.0, w, abs(d - uBrush.z)));
}
// ---- the fireflies' light (fireflies.js; the Meadow at night) ----
// (uFlyL) what falls on the tops of the grass, all of it added up: r how much, g the same x how high over the ground it comes
// from (m). It works as the hour's own light does: it lifts the tone up the ramp, and turns its colour toward its own
uniform sampler2D uFlyL;
uniform vec4 uFlyR; // the window it covers
uniform vec4 uFlyK; // how far it lifts the tone (0: none is alight); and what it turns the hour's colours by, in full light
// on what is y m over the ground at xz; open: how much of it gets in there (1 out in the open .. 0)
void flyLight(inout float tone, inout vec3 sky, vec2 xz, float y, float open) {
  if (uFlyK.x <= 0.0) return;
  vec2 uv = rectUv(xz, uFlyR);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return;
  vec2 l = textureLod(uFlyL, uv, 0.0).rg;
  if (l.r < 0.002) return;
  float h = l.g / l.r, a = (h - 0.35) * 1.6, b = (h - y) * 1.6;
  float f = 1.0 - exp(-l.r * open * (1.0 + a * a) / (1.0 + b * b));
  tone += uFlyK.x * f;
  sky *= mix(vec3(1.0), uFlyK.yzw, f);
}
float fogAt(vec3 wp) { return 1.0 - exp(-max(length(wp - uCamPos) - uLight2.w, 0.0) * uLight2.z); }
#ifdef COVER
#if COVER == 4
#define FIRES
#endif
#endif
#ifdef EMBERLIT
#define FIRES
#endif
#ifdef FIRES
// ---- how high the Volcano's magma stands ----
` + RISEN + `
uniform sampler2DArray uChart; // what lies where (lavaChartFrag: its layers), over
uniform vec4 uChartR;
// how far outside its edge xz lies, as far as it reaches now (m; less than 0 on it)
float lavaEdgeNow(vec2 xz) {
  vec2 uv = rectUv(xz, uChartR);
  return textureLod(uChart, vec3(uv, 0.0), 0.0).r - lavaReach(uMagL.x, textureLod(uChart, vec3(uv, 2.0), 0.0).rg);
}
// ---- tufts on fire (fires.js; the Volcano) ----
// up to eight of them, one to a component: where, how far across (m), how hot it burns there now, how charred it is, how much light it gives
uniform vec4 uFireX[2], uFireZ[2], uFireR[2], uFireH[2], uFireC[2], uFireL[2];
// at xz: how hot, how charred, how much light from them falls there
vec3 fireAt(vec2 xz) {
  vec4 h = vec4(0.0), c = vec4(0.0), l = vec4(0.0);
  for (int i = 0; i < 2; i++) {
    vec4 dx = uFireX[i] - xz.x, dz = uFireZ[i] - xz.y, d2 = dx * dx + dz * dz, k = 1.0 - smoothstep(uFireR[i] * 0.75, uFireR[i] * 1.15, sqrt(d2));
    h = max(h, k * uFireH[i]);
    c = max(c, k * uFireC[i]);
    l += uFireL[i] / (1.0 + d2 * 3.5);
  }
  return vec3(max(max(h.x, h.y), max(h.z, h.w)), max(max(c.x, c.y), max(c.z, c.w)), dot(l, vec4(1.0)));
}
#endif
` + RAYS + /* glsl */ `
// how far a beam lifts the grass tone at p (sunlit grass only: shade has no direct sun to carry it)
float rayLift(vec3 p, vec4 dyn) {
  float s = 0.0;
  for (int i = 0; i < NRAYS; i++) {
    if (uRayS[i] <= 0.0) continue;
    float r = uRayA[i].w;
    s += uRayS[i] * exp(-rayD2(p, i) / (r * r)) * rayStreaks(rayAcross(p, i), i, uRayTime);
  }
  return min(s, 1.0) * uRayP.y * smoothstep(0.45, 0.95, dyn.g);
}
// ---- snow (P.snow) ----
uniform vec4 uSnow;  // how much has fallen (0..1), frost on the blades, ground cover, winter
uniform vec4 uSnowK; // depth (m), tuft threshold, drift relief, shadow depth on the snow's ramp
uniform vec4 uSnowC; // a cleared path fills back in over (s of steady snowfall), the snow's ramp row, the snowfall's clock, a mown trench's depth (share of the snow; on the Dunes a raked groove's, m)
uniform vec4 uSnowW; // the weather: sun (1 clear .. low overcast), how deep the tufts stand in it (share of the blanket), how deep it lies (0 patchy .. 1 deep), -
// how much of the snow a mower stroke has cleared at xz (1 just cut .. 0 filled back in): the mow
// texture's b keeps the snowfall's clock when it was cut, so a path fills only while it snows
float snowCleared(vec2 xz) {
  vec2 uv = rectUv(xz, uEditRect);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
  float at = texture(uMow, uv).b;
  if (at <= 0.0) return 0.0; // never cut
  return 1.0 - smoothstep(0.0, uSnowC.x, uSnowC.z - at);
}
// the same, read smoothly: the mow field holds clocks, so it is sampled nearest and its edges step from
// texel to texel (4.7 cm); a raked groove's walls are shaded from this one, its cleared amounts blended
// between the four texels around xz, so they run straight along the stroke
float clearedAt(ivec2 t) {
  float at = texelFetch(uMow, clamp(t, ivec2(0), textureSize(uMow, 0) - 1), 0).b;
  return at <= 0.0 ? 0.0 : 1.0 - smoothstep(0.0, uSnowC.x, uSnowC.z - at);
}
float sandRaked(vec2 xz) {
  vec2 uv = rectUv(xz, uEditRect);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
  vec2 p = uv * vec2(textureSize(uMow, 0)) - 0.5, f = fract(p);
  ivec2 i = ivec2(floor(p));
  return mix(mix(clearedAt(i), clearedAt(i + ivec2(1, 0)), f.x), mix(clearedAt(i + ivec2(0, 1)), clearedAt(i + ivec2(1, 1)), f.x), f.y);
}
// the same, softer still (a 3x3 tent of smooth reads 4 cm apart, about a texel): the edge of a mown
// path rounds off over about 15 cm instead of following the texels' stair-steps
float clearedSoft(vec2 xz) {
  float c = 0.0;
  int n = LOOP_N(uMow, 9);
  for (int i = 0; i < n; i++) {
    vec2 d = vec2(float(i % 3 - 1), float(i / 3 - 1));
    c += (2.0 - abs(d.x)) * (2.0 - abs(d.y)) * sandRaked(xz + d * 0.04);
  }
  return c / 16.0;
}
// on the Snowfield: how much of what lies at xz the brush itself trod (1 .. 0 snowed over, or it only gave way there),
// read softly, over about 15 cm
float troddenAt(ivec2 t) {
  float at = texelFetch(uMow, clamp(t, ivec2(0), textureSize(uMow, 0) - 1), 0).r;
  return at <= 10.0 ? 0.0 : 1.0 - smoothstep(0.0, uSnowC.x, uSnowC.z - at);
}
float trodden(vec2 xz) {
  float c = 0.0;
  int n = LOOP_N(uMow, 4);
  for (int k = 0; k < n; k++) {
    vec2 p = rectUv(xz + (vec2(float(k & 1), float(k >> 1)) - 0.5) * 0.07, uEditRect) * vec2(textureSize(uMow, 0)) - 0.5, f = fract(p);
    ivec2 i = ivec2(floor(p));
    c += mix(mix(troddenAt(i), troddenAt(i + ivec2(1, 0)), f.x), mix(troddenAt(i + ivec2(0, 1)), troddenAt(i + ivec2(1, 1)), f.x), f.y);
  }
  return c * 0.25;
}
// whether a mown path is within reach of xz (10 cm, past the soft edge): five cheap reads, so the
// ground spends its trench work only where there is one
bool nearCleared(vec2 xz) {
  const float o = 0.1;
  return snowCleared(xz) + snowCleared(xz + vec2(o, o)) + snowCleared(xz + vec2(-o, o)) + snowCleared(xz + vec2(o, -o)) + snowCleared(xz + vec2(-o, -o)) > 0.0;
}
// how deep the snow lies at xz (m). lie: the drifts there (paint alpha), h: a hash of the plant; at:
// where its blade or leaf stands, so a mower stroke clears the snow exactly where it cuts (read at the
// clump's centre, the clumps along a stroke's edge would lose their snow but keep their full height).
// The drifts fill first and the hollows last; in the hollows it lies shallow, and tufts stand
// through it there.
// how much of the snow over the last plant asked (snowDepth) a mower stroke has cleared: its snow line
// fades there, so the stubble along a path's edge doesn't stand as white spikes. coverDip: how far
// below the cover's surface that plant then stands (m), on a mown path's or raked groove's floor.
// mowHere: whether the mower cut the grass there (mowHeld). The snow also goes where it only gives way (a hollow's
// sides, a ridge between two strokes): there the plant stands as it stood, and only more of it shows
float coverCleared = 0.0;
float coverDip = 0.0;
float mowHere = 1.0;
// the snow lying at xz with no plant in it (m): the blanket the ground shows. lie: the drifts there
// (paint alpha); h: a plant's hash (0.5 for none). Tufts stand in loose clusters (the hollows, a finer
// noise) where it lies shallow; it fills the drifts first and the hollows last.
float snowBlanket(vec2 xz, float lie, float h) {
  float tn = 0.4 * (1.0 - lie) + 0.35 * spNoise(xz * 1.1 + 5.3) + 0.25 * h;
  float tuft = smoothstep(uSnowK.y - 0.05, uSnowK.y + 0.05, tn);
  float full = mix(1.0, uSnowW.y, tuft) * (0.85 + 0.3 * h);
  float prog = smoothstep(0.0, 1.0, clamp((uSnow.x - 0.12 - 0.3 * (1.0 - lie)) / 0.58, 0.0, 1.0));
  return uSnowK.x * full * prog;
}
float snowDepth(vec2 xz, vec2 at, float lie, float h) {
  float b = snowBlanket(xz, lie, h);
  coverCleared = snowCleared(at); // one read: a vertex shader runs this for every point of every blade
  coverDip = uSnowC.w * b * smoothstep(0.0, 1.0, coverCleared); // a mown path is a share of the snow deep
  float sd = mix(b - coverDip, b * (1.0 - coverCleared * (1.0 - uStub3.y)), mowHere); // (some is left on the path's floor: where it lay deep it covers what was cut, and where a tuft stood, that shows)
  coverCleared *= mowHere;
  return sd;
}
// the snow's tone on its own ramp: lit by the land's slope, tipped by the drifts' relief (so they
// shade softly with the low sun), and the shade of clouds, trees and mountains, where only sky light
// is left on it. (Not the painted tone: its comb streaks read as fingerprint swirls on bare snow.)
// How deep it lies shows (uSnowW.z: 0 patchy .. 1 deep): a deep blanket smooths the land's own bumps
// away and its drifts stand out more; thin, the land's shape shows through. frag (the ground, per
// pixel): the caller has smoothed n already (so a mown path's walls keep their tilt), and its surface
// also follows the blanket's own depth, so tufts sit in little dips and the drifts swell, more as it
// deepens.
float snowTone(vec2 xz, vec3 n, vec4 dyn, vec4 pf, bool frag) {
  // the slope over 1.2 m: only the broad drifts, so the snow stays calm
  const float E = 1.2;
  vec2 g = vec2(paintAt(xz + vec2(E, 0.0)).a - paintAt(xz - vec2(E, 0.0)).a, paintAt(xz + vec2(0.0, E)).a - paintAt(xz - vec2(0.0, E)).a) / (2.0 * E);
  vec3 nl = frag ? normalize(n) : normalize(mix(normalize(n), vec3(0.0, 1.0, 0.0), 0.65 * uSnowW.z));
  vec3 ns = normalize(nl + vec3(-g.x, 0.0, -g.y) * uSnowK.z * (0.6 + 0.8 * uSnowW.z));
  if (frag) {
    const float D = 0.3;
    vec2 gb = vec2(snowBlanket(xz + vec2(D, 0.0), paintAt(xz + vec2(D, 0.0)).a, 0.5) - snowBlanket(xz - vec2(D, 0.0), paintAt(xz - vec2(D, 0.0)).a, 0.5),
                   snowBlanket(xz + vec2(0.0, D), paintAt(xz + vec2(0.0, D)).a, 0.5) - snowBlanket(xz - vec2(0.0, D), paintAt(xz - vec2(0.0, D)).a, 0.5)) / (2.0 * D);
    ns = normalize(ns + vec3(-gb.x, 0.0, -gb.y));
  }
  // under cloud the sun's modelling fades and the snow sits lower and even, a soft lavender-grey (so the
  // flakes, at the ramp's light, read against it)
  float t = 0.85 - 0.2 * (1.0 - uSnowW.x) + (dot(ns, uSunDir) - uSunDir.y) * 0.7 * mix(0.3, 1.0, dyn.g) * uSnowW.x * uKey.x;
  return t - (1.0 - dyn.g) * uSnowK.w;
}
// ---- sand (P.sand: the Dunes) ----
// The sand is the Dunes' ground cover, on the snow's row of the ramp (uSnowC.y). A raked trail fills
// back in by the same mechanism as a path through snow (snowCleared), on the wind's clock.
uniform vec4 uSand;  // on, ripples, a raked groove's depth (m), drift (streams of sand on the move)
uniform vec4 uSandK; // the threshold a tussock shows at (coverAt.r), how deep it stands in the sand (m), slope light, shadow depth on the ramp
uniform vec4 uDamp;  // rain on the sand: the share of it drops have struck, how wet that still is (1 .. 0 dry), the share whose ripples it has beaten, how flat they still are (1 .. 0 the wind has drawn them again)
// (what the rain does to sand, the ground's and what lies on the rocks alike: how dark it leaves it, for a drop on dry sand deepens its colour and soaked it greys; how much sooner than elsewhere
// it dries at xz, in soft patches; and soaked through (0 .. 1), how it dulls and mirrors the sky, film: where it stands on it)
vec3 wetSand() { return mix(vec3(0.73, 0.665, 0.59), vec3(0.66, 0.635, 0.61), smoothstep(0.4, 1.0, uDamp.x)); }
float drySoon(vec2 xz) { return texture(uSandN, xz * 0.043 + 0.7).g + 0.3 * texture(uSandN, xz * 0.21).g - 0.65; }
float filmAt(vec2 xz) { return 0.6 * smoothstep(0.25, 0.8, texture(uSandN, xz * 0.05 + 0.2).g); }
vec3 soakSand(vec3 c, float soaked, float film, vec3 n, vec3 v, vec3 sky) {
  c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), 0.2 * soaked);
  return mix(c, sky, soaked * (0.3 + film) * 0.75 * pow(1.0 - max(dot(n, v), 0.0), 2.0));
}
uniform vec4 uDrop;  // the drops landing now: the share of the splashes' cells one lands in (0: no rain), how hard it rains, the splashes' clock (s), a tile of dabs across (m)
#if defined(COVER) && COVER == 7
uniform vec4 uMarsh;
#define HAS_MARSH
#endif
uniform vec4 uSandW; // the weather's sun (1 clear .. low in dust), base tone, the streams' clock (m along the wind), on the Exotic Dunes how strongly the lines the wind has drawn in it show
// how far a mown path's floor lies below the snow around it, or a raked groove's below the sand (m):
// where it was just cleared, a share (uSnowC.w) of the snow lying there, or uSnowC.w m in the sand;
// shallowing as it fills back in, its walls sloping over the soft edge (the ground's; a plant stands
// on coverDip)
#if defined(STONY) && defined(COVER) && COVER == 2
#define OVER_ROCK
uniform sampler2D uBury; // how far under the ground the rock at a place lies (lying.js; m)
uniform vec4 uJoinR;
// (d deep, but no deeper than just over what a rock runs on to under the ground: else that came bare in it, cut off along the path's near side. In sand a groove is too shallow for that)
float overRock(vec2 xz, float d) {
  if (d <= 0.0 || uJoinR.z <= 0.0) return d;
  float u = max(textureLod(uBury, rectUv(xz, uJoinR), 0.0).r - 0.04, 0.0), h = max(0.04 - abs(d - u), 0.0);
  return max(min(d, u) - h * h / 0.16, 0.0);
}
#endif
float snowDip(vec2 xz) {
  float c = smoothstep(0.0, 1.0, clearedSoft(xz));
#ifdef COVER
#if COVER == 4
  c *= smoothstep(0.03, 0.12, lavaEdgeNow(xz)); // (no groove is cut in the magma)
#elif COVER == 6
  c *= smoothstep(-0.13, 0.05, textureLod(uTerrain, rectUv(xz, uTerrRect), 0.0).x); // (it runs out under the river: DUG_ON)
#elif COVER == 7
  c *= smoothstep(-0.12, 0.03, textureLod(uTerrain, rectUv(xz, uTerrRect), 0.0).x - uMarsh.y); // (and under the sea, wherever the tide has it)
#endif
#endif
  c *= uSand.x > 0.0 ? uSnowC.w : uSnowC.w * snowBlanket(xz, paintAt(xz).a, 0.5);
#ifdef OVER_ROCK
  c = overRock(xz, c);
#endif
  return c;
}
// where what falls at xz comes to rest: the cover's surface, or a path's floor as it is now, so what already lies there
// goes down with it when it is cut away (m)
float floorAt(vec2 xz) { return terrainAt(xz).x - (uSnowC.w > 0.0 ? snowDip(xz) : 0.0); }
// the trench at xz: which way its floor falls away (xy, for its walls' tilt), and how much of the cover is
// cleared there (z). Read softly, so its edge curves rather than steps
vec3 trenchAt(vec2 xz) {
  const float E = 0.06;
  vec2 g = vec2(0.0), lip = vec2(0.0);
  float full = uSnowC.w * (uSand.x > 0.0 ? 1.0 : snowBlanket(xz, paintAt(xz).a, 0.5)); // (as deep as it is cut here)
  int n = LOOP_N(uMow, 4);
  for (int i = 0; i < n; i++) {
    vec2 a = (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
    float d = snowDip(xz + a * E);
    // (round it what it threw out lies in a low lip. Only in how it takes the light)
    float s = d / max(full, 1e-3) * 9.0;
    lip += a * (uSand.x > 0.0 ? 0.026 : 0.035 * full) * s * exp(1.0 - s);
    g += a * d;
  }
  // (on a slope most of it lands below the hole, and little above)
  vec3 l = terrainAt(xz).yzw;
  g -= lip * clamp(1.0 + 2.2 * dot(g / (length(g) + 1e-4), -l.xz / max(l.y, 0.2)), 0.2, 2.2);
  g /= 2.0 * E;
  if (uSand.x <= 0.0) g /= 1.0 + 0.45 * length(g); // (the light goes on into the snow and comes out again: its steep sides are never hard)
  return vec3(g, clearedSoft(xz));
}
// the Dunes' cover at xz (coverBakeFrag); past its window no grass, and the slope n's own
vec4 coverAt(vec2 xz, vec3 n) {
  vec2 uv = rectUv(xz, uCoverRect);
  return mix(vec4(0.0, 0.0, -n.xz / max(n.y, 0.2)), texture(uCover, uv), inside(uv, 0.03));
}
// how deep the sand lies over a plant at xz (m): in a tussock it stands uSandK.y deep (marram grows up through the
// sand that buries it: deeper as the wind heaps it over them), deeper toward the rim, so each stands as a mound
// of leaves; everywhere else the sand buries it. A groove raked there is dug out round it, so what the
// rake cut stands on its floor. h: the plant's own hash, which frays the rim
float sandDepth(vec2 xz, vec2 at, float h) {
  coverCleared = uSnowC.w > 0.0 ? snowCleared(at) : 0.0; // raked here: it stands on the groove's floor
  coverDip = uSnowC.w * smoothstep(0.0, 1.0, coverCleared);
  float st = smoothstep(uSandK.x - 0.04, uSandK.x + 0.26, coverAt(xz, vec3(0.0, 1.0, 0.0)).r + 0.14 * (h - 0.5));
  return st <= 0.0 ? 1.5 : mix(mix(0.7, uSandK.y, sqrt(st)), 0.03, smoothstep(0.0, 1.0, coverCleared));
}
// what rain has left on the sand here (rainedOn, in the ground's shader; nothing elsewhere)
float sandBeaten = 0.0;          // how far it has beaten the ripples flat (0..1)
float sandUnder = 0.0;           // under a pool's water (0..1): there it lies smooth
// The sand's tone on its own ramp: lit by the land's slope (the cover's own, so a crest stays crisp), so a slip
// face turned from the sun sits low in the umber, and down the ramp in shadow, the tussocks' too. Soft painted
// masses laid along the wind. frag (the ground, per pixel) adds what a blade's root doesn't need: a raked groove
// (tr: trenchAt), whose walls tip the light; the wind's ripples (uRip), running across it over the open slopes, each
// lit on the side it turns to the sun, so they stand out most when it is low (none on the slip faces, which lie
// smooth but for a few slides: slideAt); the grains' speckle; and the shade at a tussock's foot. Streams of sand on the move lighten the
// windward slopes and the crests.
// Gives the tone, how much of the sun reaches it, and its slope (x, z) without the ripples.
// How light sand is that t would be on level ground: lit: how much of the sun gets there, facing: how its broad lie faces that, ns: how it faces
// How much of the sun a place in the sand sees (0 .. 1), where great rocks throw their shadows over the dunes (uOneShade): no light is no light, whatever keeps it off, the rock (which leaves
// lit at 0.15) or the dune itself
float sandSees(float lit, float facing) { return clamp((lit - 0.15) / 0.85, 0.0, 1.0) * mix(1.0, smoothstep(${(-DUNE.DUSK).toFixed(4)}, 0.62 * max(uSunDir.y, 0.02), facing), uKey.x); }
float sandLit(float t, float lit, float facing, vec3 ns) {
  float sun = uSandW.x * uKey.x;
  // (DUSK: on soft dunes the shade deepens little by little as they turn away, on past where the sun leaves them: with
  // one dark tone from there on, a rounded side under a low sun looked like a pit with a ring round it)
  float sees = lit * smoothstep(${(-DUNE.DUSK).toFixed(4)}, 0.62 * max(uSunDir.y, 0.02), facing);
#if defined(VIOLET) || defined(SALT)  || defined(COVER) && COVER == 5
  sees = mix(lit, sees, uKey.x); // (on the Exotic Dunes it fades with the light: none in the blue hours, when that passes from the sun to the moon)
#else
  sees = mix(sees, mix(lit, sees, uKey.x), uDusk); // (and so it does on the Beach)
#endif
  // (in the light, by how it faces the sun; in the shade that light is gone, and what is left comes back off the bright
  // sand across from it: a steep side in its own shade is a little lighter where it looks out at that, and so keeps its form)
  float to = dot(ns, uSunDir) - uSunDir.y;
  if (uOneShade > 0.5) {
    // (one tone for both, so that where they meet neither shows inside the other; and what turns from the sun goes over into that without passing through anything darker)
    float none = to * uSandK.z * (to < 0.0 ? -0.05 : 0.15) * sun - 0.85 * uSandK.w;
    t += mix(none, max(to * uSandK.z * sun, none), sandSees(lit, facing));
    float most = max(t - 0.83, 0.0);
    return t - most + most / (1.0 + 4.5 * most);
  }
  t += to * uSandK.z * mix(to < 0.0 ? -0.05 : 0.15, 1.0, sees) * sun;
  // (the ramp ends at 1: what comes near it is eased in, so a slope square to a low sun keeps its ripples)
  float over = max(t - 0.83, 0.0);
  t -= over - over / (1.0 + 4.5 * over);
  // (and on soft dunes a slope's own shade is lighter than a shadow cast on it)
  return t - (1.0 - mix(lit, sees, ${DUNE.SHADE.toFixed(4)})) * uSandK.w;
}
vec4 sandTone(vec2 xz, vec3 n, vec4 dyn, bool frag, vec3 tr) {
  vec2 wd = uWindDir, wp = vec2(-wd.y, wd.x);
  float a = dot(xz, wd), b = dot(xz, wp);
  vec4 cv = coverAt(xz, n);
  // the groove: the sand lies uSnowC.w m lower where the rake has just been (snowDip, the ground traces into
  // it), its sides tipping the light as they slope
  float c = tr.z;
  vec2 lie = cv.ba - tr.xy * 0.7, g = lie;
  float lit = dyn.g * (1.0 - (0.2 + 0.7 * uSandW.x) * tuftShade(xz, dyn.b, frag));
  float t = uSandW.y + (texture(uSandN, vec2(a, b * 1.9) * 0.0115).g - 0.5) * 0.09;
  t -= 0.07 * c * c; // freshly raked sand is a touch darker, and less of the sky reaches down into the groove
  if (frag) {
    float slow = texture(uSandN, xz * 0.031 + 0.4).g, steep = dot(g, -wd); // (steep: how far it falls away downwind)
    vec4 rp = texture(uRip, vec2(a + slow * 1.3, b) / 5.6);
    float k = uSand.y * (1.0 - c) * (1.0 - smoothstep(0.05, 0.26, steep)) * mix(0.35, 1.0, smoothstep(0.25, 0.7, slow));
    k *= 1.0 - smoothstep(-0.02, 0.24, cv.g - uSandK.x); // (none round a tussock's foot, where one stands)
    k *= (1.0 - 0.5 * sandBeaten) * (1.0 - sandUnder);
    t += (rp.b - 0.5) * 0.07 * k * sandBeaten; // (they show through in the grey light too)
    vec2 rs = rp.rg * 2.0 - 1.0;
    g += (wd * rs.x + wp * rs.y * 0.4) * 0.26 * k; // (across it only a little: with the sun along them, the forks would show as rows of dots)
        t += (rp.b - 0.5) * 0.045 * k;
    t += (texture(uRip, xz * 0.9).a - 0.5) * 0.11;
    t -= 0.1 * (1.0 - c) * smoothstep(uSandK.x, uSandK.x + 0.3, cv.g);
  }
  vec3 ns = normalize(vec3(-g.x, 1.0, -g.y));
  // (a slope that turns away from a low sun goes over into its own shade softly: by where the sun only grazes it, it is
  // as dark as the shade beyond)
  // (by the land's broad lie, so neither the slides nor the mounds round the tussocks are picked out in black; at a
  // brink, where the fine lie leaves it by far, by that, so it stays crisp)
  vec3 broad = n / max(n.y, 0.2), fine = vec3(-lie.x, 1.0, -lie.y);
  float facing = dot(normalize(mix(broad, fine, smoothstep(0.16, 0.36, length(fine.xz - broad.xz)))), uSunDir);
  if (uSand.w > 0.0) {
    float m = sfbm(vec2((a - uSandW.z) * 0.3, b * 1.6) + 51.0);
    float st = smoothstep(0.5, 0.78, m) * smoothstep(-0.1, 0.25, 0.1 + dot(cv.ba, wd));
    t += st * uSand.w * 0.06;
  }
  return vec4(sandLit(t, lit, facing, ns), uOneShade > 0.5 ? 0.15 + 0.85 * sandSees(lit, facing) : lit, lie);
}
// the map's ground cover, snow or sand
// how much of the wind's and the cursor's sway a plant H m tall keeps with sd m of it buried: the cover
// holds its lower part, so it sways less the deeper it stands (1 in the open; hold: uPushK.z)
float swayKept(float sd, float H, float hold) { return 1.0 - hold * clamp(sd / H, 0.0, 1.0); }
float coverDepth(vec2 xz, vec2 at, float lie, float h) { return uSand.x > 0.0 ? sandDepth(xz, at, h) : snowDepth(xz, at, lie, h); }
float coverTone(vec2 xz, vec3 n, vec4 dyn, vec4 pf) { return uSand.x > 0.0 ? sandTone(xz, n, dyn, false, vec3(0.0)).x : snowTone(xz, n, dyn, pf, false); }
// ---- the Marsh's water (P.marsh) ----
// The water itself is drawn after the scene (waterFrag); here the land knows where it stands.
#ifndef HAS_MARSH
uniform vec4 uMarsh; // on, the water's level (m), the pools' lowest level (after rain), -
#endif
uniform float uUnder; // land lower than this (m) lies far under the water's level, and dry: what the Rocky Falls' river comes down to
uniform float uRoots; // nothing takes root on land lower than this (m): the Exotic Beach's deep sea
uniform vec4 uTurf;  // the margin at the water (P.marsh.margin..): how far the grass steps down to it, how dark the shade under its edge, moss on its bank, -
uniform vec4 uOasisK; // the Dunes' puddles: how much the grass by them turns lush, the lush row, the damp line (m: the sand under it is still wet from the water that stood there), how much of a raked groove's depth their water fills (0 no pools .. 1)
uniform vec4 uEdgeK;  // the waterline's glint (1 faint), how wet the ground at the water is (1), 1 on the Dunes, -
uniform vec4 uRain;  // the Marsh's rain: how wet everything is, -, rain (drops on the water), mist
uniform vec3 uBed;   // the silt under the water, at this hour
// ---- the rocks (stones.js; the Exotic Dunes': formations.js) ----
uniform sampler2D uRock;  // r: 0.6 m less how far off the nearest rock's edge is (more inside it), g the shadow it casts, ba the Stream's white water at it
uniform vec4 uRockRect;   // its window (z 0: no rocks on this map)
uniform vec4 uStony;      // the rocky maps' sward: 1 where it grows as the plan has it (paintAt's a), how short it is where it grows worst, the soil's row on the ramp, how much gravel lies in it
// how well a plant does at a place that is a good for growing (0..1), by its hash: 0 it isn't there at all
float thrives(float a, float hash) { return uStony.x > 0.0 ? smoothstep(0.0, 0.3, a - 0.06 - 0.5 * hash) : 1.0; }
vec4 rockField(vec2 xz) {
  if (uRockRect.z <= 0.0) return vec4(0.0);
  vec2 u = rectUv(xz, uRockRect), off = abs(u - 0.5);
  return textureLod(uRock, u, 0.0) * smoothstep(0.5, 0.49, max(off.x, off.y)); // (no rock past its edge: one that stands across that would smear out over all the land beyond)
}
// Where what lies loose on a rock comes down to its foot, it and what lies on the ground are one (lying.js): r how much of the rocks' feet near here it covers, g how high it
// stands there over the ground (m), ba how that slopes. Rock and ground both go by it, so nothing shows where the one ends and the other begins
uniform sampler2D uJoin;
#ifndef OVER_ROCK
uniform vec4 uJoinR; // its window (z 0: there is none)
#endif
#ifdef FALLS
vec4 joinAt(vec2 xz) { return vec4(0.0); } // (nothing lies loose on its rocks)
#else
vec4 joinAt(vec2 xz) { vec2 uv = rectUv(xz, uJoinR); return uJoinR.z > 0.0 ? textureLod(uJoin, uv, 0.0) * inside(uv, 0.02) : vec4(0.0); }
#endif
// the way what lies on the ground faces there, n the land's (snow evens that out)
vec3 snowFace(vec3 n, vec2 rise) { n = normalize(mix(normalize(n), vec3(0.0, 1.0, 0.0), 0.65 * uSnowW.z * step(0.001, uSnow.z))); return normalize(n / n.y - vec3(rise.x, 0.0, rise.y)); }
// what its shape does to its tone beside the sun's light on it (snowTone): a little darker the steeper it is, and under a grey sky a little lighter toward where the sun stands. land: as it would face with no rock there
float snowForm(vec3 n, vec3 land) { vec3 d = n - land; float grey = 1.0 - uSnowW.x * uKey.x; return clamp((0.45 + 0.1 * grey) * d.y + 0.2 * grey * dot(d.xz, uSunDir.xz) / max(length(uSunDir.xz), 0.05), -0.12, 0.06); }
// A plant H m tall growing d m from a rock, leaning by lean: turned a little away from the stone, as what grows at
// its foot reaches out for light, and never let into it (the wind, the comb or the cursor may press it that way):
// its tip stops at the rock's edge
vec2 rockLean(vec2 lean, vec2 xz, float d, float H) {
  vec2 g = vec2(0.0);
  int n = LOOP_N(uTerrain, 4);
  for (int i = 0; i < n; i++) {
    vec2 a = (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
    g -= a * rockField(xz + a * 0.04).r;
  }
  vec2 away = g / max(length(g), 1e-5);
  float k = 1.0 - smoothstep(0.0, 0.35, d);
  lean += away * 0.34 * k * k;
  return lean + away * max(-(d - 0.01) / max(H, 0.05) - dot(lean, away), 0.0);
}
// whether a clump standing at land height h is inside the pools that never dry (below their lowest
// level): bare silt there. The land is flat, so a few centimetres are metres of shore: the grass thins
// out over a band from 6 cm above that level to 3 cm below it (each clump by its hash), so the
// shoreline is ragged rather than a contour line, and a few clumps stand out into the shallows.
// (and a few out as small tufts a little farther: the square root)
float poolLine(float hash) { return uMarsh.z - 0.03 + 0.09 * hash - 0.02 * uTurf.x * (1.0 - hash) * (1.0 - hash); }
// how far a plant stands into the open sward (0 the last at the water .. 1 a metre or so in): the margin. ter: the land there
// (by the distance, from its height and slope: on the Marsh's flats a few centimetres of height are metres)
float inland(vec4 ter) { return ter.x < uUnder ? 1.0 : smoothstep(-0.15, 0.95, (ter.x - uMarsh.z + 0.01) / max(length(ter.yw) / max(ter.z, 0.2), 0.05)); }
bool inPool(float h, float hash) { return h < uRoots || (h > uUnder && uMarsh.x > 0.0 && uSand.x <= 0.0 && h < poolLine(hash)); } // (the Dunes' grass stands on in their puddles)
// the mower's grow (mowAt) for a plant: in snow, what a stroke cut regrows only as the snow fills back
// over it, so the path holds its stubble and nothing comes back tall and bare while it lies open
vec3 mowHeld(vec2 xz, float R) {
  vec3 m = mowAt(xz, R);
  if (uSnow.x > 0.0 && uSand.x <= 0.0) {
    vec2 uv = rectUv(xz, uEditRect);
    float at = any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) ? 0.0 : texture(uMow, uv).r;
    mowHere = at <= 10.0 ? 0.0 : 1.0 - smoothstep(0.0, uSnowC.x, uSnowC.z - at);
    m.x *= 1.0 - mowHere;
  }
  return m;
}
`

// ---- blades ------------------------------------------------------------------------------
// position.x: -1..1 across the blade, position.y: 0 root .. 1 tip, position.z: 1 for its end (what a cut leaves of it is
// drawn with the same points: see stub)
// (the Exotic Dunes': how much of what lies at xz is the mineral, not sand)
const VIOLET = /* glsl */ `
#ifdef VIOLET
uniform sampler2D uMin;
uniform vec4 uMinR, uMinK;
float inMineral(vec2 xz) { return smoothstep(-0.12, 0.08, textureLod(uMin, rectUv(xz, uMinR), 0.0).r + uMinK.x); }
#endif
`
// (with SALT, on the Exotic Stream: how much of the pink lies at a blade's foot, and how red that turns it)
const SALTED = `
#ifdef SALT
${TNOISE}${COURSE}${SALTY}vec2 saltedAt(vec2 xz, float own) {
  vec4 s = saltAt(xz, xz + STREAM_LAND);
  float near = 1.0 - smoothstep(-0.1, 1.3, s.z + 0.8 * (own - 0.5) + 0.9 * (tnoise(xz * 0.9 + 40.0) - 0.5)); // (toward a patch's rim)
  return vec2(smoothstep(-0.16, 0.34, s.y), max(near, 0.55 * smoothstep(0.55, 0.75, tnoise(xz * 0.45 + 11.0))));
}
#endif
`
export const bladeVert = NOISE + FIELDS + VIOLET + SALTED + /* glsl */ `
in vec4 aRoot; // root xz on the tile, fan (outward from the clump centre) xz
in vec4 aSeed; // height, width, yaw, tone
in vec4 aClump; // clump centre xz on the tile, this blade's place in the clump's order (0..1), clump hash
uniform float uTime;
uniform vec4 uBlade;  // height, width, fan, taper
uniform vec4 uSurf2; // w: 1 on the Beach
uniform vec4 uBlade2; // bend, heightVar, yawJitter, facing
uniform vec4 uPushK;  // strength, per-blade variety, how firmly snow or sand holds what stands in it (hold), -
uniform vec4 uShade;  // deep-blade amount, skew, near shade, near distance
uniform vec4 uTile;   // wrap centre xz, tile size, LOD mode (0 near, 1 far)
uniform vec2 uBladeK; // width, height multipliers (the far blades are wider)
#ifdef EMBERLIT
uniform vec2 uMagRow;
out float vGlow; // how much of it glows of itself
#endif
out float vTone;
out float vFog;
out vec3 vSky; // the sky's light on it (skyLit)
flat out vec2 vRows; // ramp rows: the species', and the one it mixes toward (withering)
out float vMix;
out float vSnow;     // how much of it is snow (mixed toward the snow's ramp)
out float vSnowTone; // the snow's tone there

void main() {
  vRows = vec2(0.0);
  vMix = 0.0;
  vSnow = 0.0;
  vSnowTone = 0.0;
#ifdef EMBERLIT
  vGlow = 0.0;
#endif
  // wrap the tile around its centre: the field is endless and blades stay put in the world
  vec2 r = uTile.xy + mod(aRoot.xy - uTile.xy + 0.5 * uTile.z, uTile.z) - 0.5 * uTile.z;
  float nz = nearZone(r);
  float v = uTile.w < 0.5 ? nz : (1.0 - nz) * farZone(r);
  // per-blade dither so a zone's edge thins out blade by blade, each one growing in smoothly
  float rnd = fract(aSeed.w * 13.7 + aSeed.z * 7.3 + aSeed.x * 3.1);
  float vis = smoothstep(rnd * 0.7, rnd * 0.7 + 0.3, v);
  float keep = uTile.w < 0.5 ? keepAt(r) : 1.0;
  float r2 = fract(aSeed.w * 31.7 + aSeed.y * 17.3 + aSeed.z * 5.9);
  vis *= 1.0 - smoothstep(keep - 0.1, keep, r2 * 0.92);
  if (vis <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; }

  // the plant this blade belongs to (its clump), and how far it has grown. A tuft grows leaf by leaf:
  // the first leaves of the main shoot one at a time (10-45% of its grow time), then the tillers
  // around it (45-75%), each lengthening out of its sheath over a fifth of the grow time.
  vec2 cpos = r - (aRoot.xy - aClump.xy);
  Plant pl = plantAt(cpos);
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s2 = spRow(pl.id, 2), s3 = spRow(pl.id, 3);
  // a runner (clover) grows no blades: near the camera its trefoils stand there instead (trefoilVert);
  // in the far ring, inside the blur, low blades in its colour stand in for the leaves
  float runner = abs(spRow(pl.id, 4).z - 3.0) < 0.5 ? 1.0 : 0.0;
  if (runner > 0.5 && uTile.w < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; }
  float g = pl.age / s1.x;
  float j = aClump.z;
  float st = j < 0.4 ? 0.02 + j * 0.825 : 0.45 + (j - 0.4) * 0.4167;
  float lf = smoothstep(st, st + 0.2, g);
  if (lf <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; }
  float sink = 1.0 - mix(0.55, 1.0, pl.cut) * pl.wither; // an old plant's stubble sinks away
  float tuft = 1.0 + s3.z * (vnoise(cpos * 1.1) - 0.5) * 2.0;
  if (uGrassK.z > 0.0) tuft += uGrassK.z * tuftRise(cpos);

  vec3 litAt;
  vec4 ter = rootAt(r, litAt);
  if (ter.x < uBrink || (uBrink > -100.0 && (ter.z < 0.62 || (pl.age > 1e5 && paintAt(cpos).a > 0.36 + 0.36 * aClump.w * aClump.w)))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; } // (past the rim of a headland, nor on it where the snow lies deep)
#ifdef EMBERLIT
  if (lavaEdgeNow(r) < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; } // (nor does any on the magma, wherever that has got to)
#endif
  // on the Marsh nothing grows in the pools that never dry (the clump goes as one), nor in the Exotic Beach's sea (each blade by the column it is on)
  if (uMarsh.x > 0.0 && (ter.x < uRoots || inPool(terrainAt(cpos).x, aClump.w))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; }
  // nothing grows under a rock; at its foot, in its shade and on its stony soil, the grass is shorter
  vec4 rk = rockField(r);
  float rd = 0.6 - rk.r;
  if (rd < 0.015 + 0.035 * r2) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; }
  vec4 dyn = dynAt(litAt.xy);
  dyn.g = max(dyn.g, litAt.z);
  dyn.g *= 1.0 - 0.62 * rk.g;
  vec3 mw = mowHeld(r, s1.x * (1.0 - s1.y));
  float grow = mw.x * (1.0 - pl.cut); // sowing cuts the old plant to stubble first

  // The mower cuts at one height whatever grows there, and passes over what is shorter. What it leaves is a blade cut
  // off, not a whole one made small: narrower than it was painted, its sides straight up to a blunt end, stiff, one
  // tone, all their tops near one level. stub: how far this blade still is that (1 just cut); as the grass grows back it
  // gets its point again, each blade in its own time. own: this blade's chance, for how it was cut
  float hf = mix(uMowP.x / s0.x, 1.0, grow);
  float H = uBlade.x * s0.x * (1.0 + (aSeed.x - 0.5) * 2.0 * uBlade2.y * s3.x) * uBladeK.y * lf * tuft;
  H *= 1.0 - 0.42 * (1.0 - smoothstep(0.03, 0.42, rd));
  float stub = 0.0, own = fract(aSeed.w * 23.3 + aSeed.x * 9.7 + aSeed.y * 3.3);
  float brim = 0.0, short1 = 1.0; // (1 at the water's edge; how much shorter it is there)
  bool margin = uMarsh.x > 0.0 && uSand.x <= 0.0 && uTurf.x > 0.0;
  if (margin) brim = (1.0 - inland(ter)) * min(uTurf.x, 1.0);
  if (grow < 1.0) {
    float Hc = uBlade.x * uMowP.x * uBladeK.y * (1.0 + (own - 0.5) * uStub.z);
    stub = smoothstep(0.9, 1.15, H / Hc) * (1.0 - smoothstep(0.03, 0.3, grow - 0.3 * fract(own * 7.7)));
    H = mix(min(H, Hc), H, grow);
    // (a tuft's blades come out of one crown, which their fan hid: its stubs stand closer together, the more so on
    // the bare bank at the water)
    vec2 d = (cpos - r) * mix(uStub3.x, 0.6, brim) * stub;
    r += d;
    ter.x -= dot(ter.yw, d) / max(ter.z, 0.2);
  }
  H *= vis * sink;
  if (margin) {
    short1 = mix(1.0, mix(0.42, 0.95, aClump.w) * mix(0.75, 1.15, aSeed.y), brim * grow); // (the mower cuts all at one height)
    H *= short1;
  }
  // snow lies sd m deep over this clump: the blade stands in it (its surface hides what is under it),
  // and a blade wholly under it is not drawn
  vec4 pf = paintAt(r);
  if (uStony.x > 0.0) {
    float th = thrives(pf.a, aClump.w);
    if (th <= 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; }
    H *= mix(uStony.y, 1.0, th * smoothstep(0.1, 0.9, pf.a));
  }
  float sd = 0.0;
  if (uSnow.x > 0.0) {
    sd = coverDepth(cpos, r, pf.a, aClump.w);
    if (uSand.x > 0.0 && pl.age < 1e5) sd = min(sd, 0.03); // what is sown on the sand grows there
    if (H < sd) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; }
  }

  // facing: mostly toward the camera so every blade shows its width (no aliasing slivers)
  vec2 cd = camDirXZ(r);
  float camYaw = atan(cd.y, cd.x);
  float yaw = mix(aSeed.z * 6.2831853, camYaw + (aSeed.z - 0.5) * uBlade2.z, uBlade2.w);
  vec2 side = vec2(-sin(yaw), cos(yaw));

  // lean: clump fan + comb + wind (steady + gust + flutter) + mower + the cursor's push
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 2.6 + along * 1.6 + aSeed.w * 6.2831853);
  // a young plant stands upright; its blades fan out as it fills in
  float fanG = smoothstep(0.3, 0.8, g);
  vec2 lean = aRoot.zw * uBlade.z * s0.z * fanG + pf.gb * uCombAmt * (0.75 + 0.5 * aSeed.y) * s0.z;
  lean += aRoot.zw * (s0.w + 0.7 * pl.wither);
  float kept = sd > 0.0 ? swayKept(sd, H, uPushK.z) : 1.0; // held by the snow or sand it stands in
  if (stub > 0.0) {
    float oa = own * 91.0;
    lean = mix(lean, 0.6 * lean + uStub2.z * sqrt(fract(own * 13.7)) * vec2(cos(oa), sin(oa)), stub);
    kept *= mix(1.0, uStub.w, stub);
  }
  lean += uWindDir * uWind.x * s1.w * (0.2 + 0.9 * dyn.r + uWind.y * flutter) * kept;
  lean += mw.yz * (1.0 - grow) * mix(1.0, uStub2.w, stub);
  // heavy rain weighs the grass down and knocks it about: its blades splay and droop a little under the
  // water on them, and each, struck now and then by a drop (more often the harder it rains; hardly ever
  // in drizzle), is knocked down and springs back, ringing a moment, so the sward shivers under it
  float hr = smoothstep(0.25, 1.1, uRain.z);
  if (hr > 0.0) {
    lean += aRoot.zw * 0.16 * hr * kept;
    float hh = fract(aSeed.w * 17.31 + aSeed.x * 7.77 + aSeed.z * 3.13);
    float per = 0.8 + 1.2 * hh;
    float tq = uTime / per + hh * 5.0, cyc = floor(tq), as = fract(tq) * per; // (s since it was struck)
    float hit = step(fract(sin(cyc * 12.9898 + hh * 78.233) * 43758.5453), 0.55 * hr);
    float knock = hit * smoothstep(0.0, 0.03, as) * exp(-as * 6.5) * cos(as * 19.0 - 0.35);
    float ka = fract(hh * 7.3 + cyc * 0.37) * 6.2831853;
    lean += (aRoot.zw + 0.6 * vec2(cos(ka), sin(ka))) * knock * 0.42 * (0.6 + 0.4 * hh) * kept;
  }
  // each blade gives a little more or less and lags or leads a touch (from the push's rate of
  // change), so the parting isn't a perfect ring and the spring-back ripples rather than moves as one
  vec4 ps = pushAt(r);
  float give = 1.0 + (fract(aSeed.w * 5.31 + aSeed.x * 2.93) - 0.5) * uPushK.y;
  float lag = (fract(aSeed.z * 9.13 + aSeed.y * 4.71) - 0.5) * 0.06 * uPushK.y;
  vec2 lead = ps.zw * lag;
  float ll = length(lead);
  if (ll > 0.25) lead *= 0.25 / ll;
  lean += (ps.xy - lead) * give * uPushK.x * kept;
  if (brim > 0.0) lean += ter.yw / max(length(ter.yw), 0.02) * smoothstep(0.0, 0.05, length(ter.yw)) * brim * (0.12 + 0.5 * aSeed.w * aSeed.w);
  if (rk.r > 0.1) lean = rockLean(lean, r, rd, H);
  float l = length(lean);
  if (l > 1.25) lean *= 1.25 / l;

  // in snow or sand the blade bends from where it comes out of it (u: along its free part above the
  // surface, hfree long), not from its buried root: the surface holds it upright below that
  float t = position.y, wStub = 0.0;
  if (stub > 0.0) {
    // the blade's last row and its point (position.z) meet in the cut: straight across it, a little aslant
    // (a young shoot's is thinner: it was a post)
    wStub = uStub.x * uBladeK.x * s0.y * (0.7 + 0.6 * aSeed.y) * mix(0.4, 1.0, vis) * inversesqrt(keep) * mix(0.45, 1.0, lf);
    float aslant = min(uStub.y * wStub / max(H, 1e-3) * (0.4 + 1.2 * fract(own * 5.3)), 0.33);
    float end = 1.0 - aslant * (0.5 + 0.5 * position.x * (fract(own * 3.1) < 0.5 ? -1.0 : 1.0));
    t = mix(t, mix(t, end, position.z), stub);
    // (it comes out of the ground narrower than it is where it is cut)
    wStub *= mix(mix(0.85, 0.5, brim), 1.0, smoothstep(0.0, 0.6, t));
  }
  float hfree = H - sd;
  float u = sd > 0.0 ? clamp((H * t - sd) / hfree, 0.0, 1.0) : t;
  float bt = mix(pow(u, uBlade2.x), u, 0.8 * stub); // (a stub leans; it is too short to bend)
  vec3 p = vec3(r.x, ter.x, r.y);
  p.xz += lean * hfree * bt;
  // the blade drops as it leans; past a lean of ~0.6 (the cursor, the mower) it arcs over keeping its
  // length instead of stretching sideways
  float l2 = min(dot(lean, lean), 1.0);
  float drop = mix(0.42 * l2, 1.0 - sqrt(max(1.0 - min(l2, 0.96), 0.0)), smoothstep(0.36, 0.81, l2));
  float rise = sd > 0.0 ? (u > 0.0 ? sd + hfree * u * (1.0 - drop * u) : H * t) : H * t * (1.0 - drop * t);
  p.y += rise;
  float above = rise - sd; // how far this point of the blade stands above the snow
  p.y -= sd + coverDip; // (in a mown path, on its floor)
  float w = uBlade.y * uBladeK.x * s0.y * (0.7 + 0.6 * aSeed.y) * pow(1.0 - position.y, uBlade.w * s3.y) * mix(0.6, 1.0, hf) * mix(0.4, 1.0, vis) * inversesqrt(keep) * mix(0.45, 1.0, lf);
  // (at the water the grass's feet are seen, not hidden in the sward: a blade comes out of the ground narrow)
  if (uMarsh.x > 0.0 && uSand.x <= 0.0) w *= mix(1.0, mix(0.22, 1.0, smoothstep(0.0, 0.45, t)), (1.0 - smoothstep(0.05, 0.22, ter.x - uMarsh.y)) * step(uUnder, ter.x));
  if (uSurf2.w > 0.0) w *= mix(0.3, 1.0, smoothstep(0.0, 0.5, u)); // (nor in the Beach's pale sand, where they stand apart)
  w *= min(short1, 1.0) * mix(1.0, 0.8, brim); // (and as slender as the rest: a short wide one was a chip)
  // (what is coming up, or sinking away, is slender: at a grown blade's width it was a little tent, or a chip)
  if (lf < 1.0) w = min(w, H * mix(0.14, 0.36, lf) / max(1.0 - smoothstep(0.75, 1.0, lf), 1e-3));
  w = mix(w, min(wStub, 0.3 * hfree), stub);
  p.xz += side * position.x * w * 0.5;
#ifdef CAST
  gl_Position = castPos(p, ter, coverDip); // (its shadow has no colour)
}
#else

  // tone: one value per blade from its root, then a base-to-tip gradient
  float t0 = t; // (how far up the blade; t from here on, how light)
  t = mix(t, mix(uStub2.x * (1.0 - brim), 0.85, t), stub); // (a stub has no pale tip, and less of a dark foot)
  if (lf < 1.0) t *= mix(0.35, 1.0, smoothstep(0.1, 0.6, lf)); // (nor a shoot just out of the ground: it was a bright tick on it)
  float tone = baseTone(pf.r, ter.yzw, dyn) + (aSeed.w - 0.5) * uLight2.y;
  tone += (1.0 - grow) * uMowP.z + dot(mw.yz, cd) * uMowP.w;
  float sun = mix(0.2, 1.0, dyn.g); // sheen, tip light and gust glints need direct sun
  tone += sheenAt(pf, dyn, cd) * (0.35 + 0.65 * t) * sun * s1.z;
  tone += (1.0 - lf) * 0.05; // a leaf still coming out of its sheath is paler
  tone -= uShade.x * pow(fract(aSeed.w * 7.13 + aSeed.y * 3.71 + aSeed.x * 1.37), uShade.y);
  float camDist = length(vec3(r.x, ter.x, r.y) - uCamPos);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
  float rl = rayLift(vec3(r.x, ter.x, r.y), dyn);
  tone += brushRing(r) * 0.22 + rl;
  vTone = tone + t * uLight.z * mix(0.5, 1.0, dyn.g) + t * dyn.r * uLight2.x * sun - (1.0 - t) * (1.0 - t) * uLight.w * s3.w * (1.0 - 0.45 * uSurf2.w); // (the pale sand lights their feet)
  vTone -= 0.13 * (1.0 - smoothstep(0.0, 0.2, rd)) * (1.0 - t); // (its foot in the rock's shade)
  float gsh = grassShade(r, rise, uBlade.x * s0.x * hf, dyn) * mix(0.55, 1.0, grow); // (light off the sunlit grass beside it reaches into a mown path)
  vTone -= uGrassK.x * gsh;
  float csh = castOver(p.xz, rise - sd, ter.yzw) * mix(0.3, 1.0, dyn.g);
  vTone -= uCastK.y * csh;
  vRows = vec2(s2.x, uWitherRow);
  vMix = pl.wither * mix(0.85, 0.4, pl.cut);
  // by the Dunes' puddles the dune grass turns lush (toward the summer meadow's own green): in them and
  // on the ground up to about 12 cm over the line they stood at not long ago (a metre or so out, on the
  // low ground's gentle slopes)
  if (uOasisK.x > 0.0 && vMix < 0.01) {
    vRows.y = uOasisK.y;
    vMix = uOasisK.x * (1.0 - smoothstep(0.0, 0.07, ter.x - uOasisK.z));
  }
#ifdef SALT
  vec2 salted = saltedAt(r, fract(aSeed.w * 3.7 + aSeed.x));
  if (vMix < 0.01 && abs(s2.x - uOasisK.w) < 0.5) { // (the grass that is this map's own reddens by the salt, its tips first)
    vRows.y = uOasisK.y;
    vMix = salted.y * mix(0.45, 1.0, t0);
  }
#endif
  // wet grass: rain deepens it, lower on the ramp (more so low down, where the water runs and
  // gathers)
  vTone -= uRain.x * (0.08 + 0.1 * (1.0 - t));
  if (uMarsh.x > 0.0) {
    // where it stands at the water's edge its feet are wet: a touch darker low down
    vTone -= 0.08 * uEdgeK.y * (1.0 - smoothstep(0.0, 0.08, ter.x - uMarsh.y)) * step(uUnder, ter.x) * (1.0 - t0) * (1.0 - t0);
    if (brim > 0.0) {
      float foot = brim * pow(1.0 - t0, 2.5);
      vMix = max(vMix, 0.75 * foot);
      vTone -= 0.3 * brim * (1.0 - smoothstep(0.45, 0.8, short1)); // (the shortest stand in the others' shade: lit, they were specks on the dark bank)
      vTone = mix(vTone, max(vTone, 0.2 + 0.12 * dyn.g), foot); // (no darker than the shaded bank it stands on)
    }
  }
  if (uSnow.x > 0.0) {
    // the blade melts into the snow where it stands in it, and holds a little on its upper part
    float line = sd > 0.0 ? (1.0 - smoothstep(0.0, 0.04 + 0.12 * sd, above)) * (1.0 - mix(1.0, 0.7, stub) * coverCleared) : 0.0;
#ifdef VIOLET
    line *= 1.0 - inMineral(r); // (there it stands in its own dark foot)
#endif
#ifdef SALT
    line *= 1.0 - salted.x;
#endif
    vSnow = max(line, uSnow.y * (0.25 + 0.6 * t) * (0.5 + 0.5 * pf.a));
    vSnowTone = coverTone(r, ter.yzw, dyn, pf) + t * 0.03 - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist)) + rl;
  }

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  // (a blade faces the way it is turned, over the lie of the land; the light comes through its thin tip)
  vSky = skyLit(normalize(ter.yzw + 0.8 * vec3(cos(yaw), 0.0, sin(yaw))), dyn.g * mix(0.8, 1.2, t) * (1.0 - 0.6 * max(gsh, csh)));
  // (a sward keeps it from its own feet; the way it is turned, a blade catches more or less of it)
  float takes = 0.45 + 1.1 * fract(aSeed.w * 11.3 + aSeed.z * 3.7);
#ifdef EMBERLIT
  // (the magma's comes from the side: a blade turned to it takes it, one turned away hardly any)
  vec2 to = textureLod(uFlyL, rectUv(r, uFlyR), 0.0).ba;
  takes = 0.3 + 1.7 * smoothstep(-0.1, 1.0, dot(vec2(cos(yaw), sin(yaw)), to / (length(to) + 0.004)));
#endif
#ifdef EMBERLIT
  takes *= 1.0 - 0.5 * stub; // (stubble stands low, in the bank's own shade)
#endif
#ifdef VIOLET
  flyLight(vTone, vSky, p.xz, rise, mix(1.0, 0.25, t0) * takes); // (what it stands in lights it from under)
#else
  flyLight(vTone, vSky, p.xz, rise, mix(mix(0.22, 1.0, t0), 0.85, stub) * takes);
#endif
#ifdef EMBERLIT
  // (tufts on fire: their light on the ones round them; and one that burns chars from its tip down, a line of it glowing.
  // What is left stands black, its ends alight a while, till it grows again)
  vec3 fr = fireAt(r);
  float fl = min(fr.z, 1.0) * mix(0.35, 1.0, t0);
  vTone += 0.2 * fl;
  vSky *= mix(vec3(1.0), vec3(1.5, 0.92, 0.6), fl);
  if (fr.y > 0.01) {
    float lit = smoothstep(0.0, 0.25, fr.x) * smoothstep(1.0, 0.9, grow), black = fr.y * max(1.0 - smoothstep(0.12, 0.6, grow), lit);
    float down = mix(smoothstep(0.35, 0.8, t0), 1.0, 1.0 - smoothstep(0.1, 0.45, grow)) * black;
    float line = smoothstep(mix(0.88, mix(0.45, 0.72, fr.x), 1.0 - smoothstep(0.1, 0.45, grow)), 1.0, t0) * lit * (0.7 + 0.3 * sin(uTime * (2.0 + 3.0 * own) + own * 60.0)) * step(mix(0.72, 0.3, smoothstep(0.3, 0.8, fr.x)), fract(own * 13.1));
    vTone = mix(vTone, 0.1 + 0.08 * t0 + (0.26 + 0.34 * fr.x) * line, down);
    vMix = down;
    vRows.y = uMagRow.x;
    vSnow *= 1.0 - down;
    vSky = mix(vSky, vec3(1.0), down * line);
    vGlow = down * line * smoothstep(0.1, 0.4, fr.x);
  }
#endif
  vec4 vp = viewMatrix * wp;
  gl_Position = projectionMatrix * vp;
}
#endif
`

// ---- seed stalks: a tuft left to grow sends a few up (75-100% of its grow time) -------------------------
// One card per clump, standing over the leaves: a thin stem, then the head. The stem rises first
// (75-86%) with the head still inside it; the head pushes out (84-93%), then ripens from green to
// its own colour and nods (92-100%). After a cut the plant starts again from its regrow stage, so
// stalks only come back once it has grown that far again; till the leaves close over it, the foot of the cut stem
// stands in the stubble.
// position.x: -1..1 across, position.y: 0 root .. 1 tip; the head is the part above HEAD0.
export const stalkVert = NOISE + FIELDS + VIOLET + /* glsl */ `
in vec4 aClump; // clump centre xz on the tile, clump hash, -
uniform float uTime;
uniform vec4 uBlade, uBlade2, uPushK, uShade, uTile;
#ifdef EMBERLIT
uniform vec2 uMagRow;
out float vGlow;
#endif
out float vTone;
out float vFog;
out vec3 vSky; // the sky's light on it (skyLit)
flat out vec2 vRows;
out float vMix;
out float vSnow;     // how much of it is snow (mixed toward the snow's ramp)
out float vSnowTone; // the snow's tone there
const float HEAD0 = 0.66;
// half-width of a head at u (0 its base .. 1 its tip), as a share of the head's full width
float headW(float kind, float u) {
  if (kind < 1.5) return pow(sin(3.14159 * u), 0.8) * 0.45;                      // spike: a slim spindle
  if (kind < 2.5) return sin(3.14159 * pow(u, 0.6));                               // open panicle
  if (kind < 3.5) return smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.78, u) * 0.6; // foxtail: a soft cylinder
  return pow(1.0 - u, 0.6) * smoothstep(0.0, 0.3, u) * 0.8;                        // plume: full low, fine at the tip
}
void none() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; vRows = vec2(0.0); vMix = 0.0; vSnow = 0.0; vSnowTone = 0.0; }
void main() {
#ifdef EMBERLIT
  vGlow = 0.0;
#endif
  vec2 r = uTile.xy + mod(aClump.xy - uTile.xy + 0.5 * uTile.z, uTile.z) - 0.5 * uTile.z;
  float rnd = fract(aClump.z * 13.7 + 0.31);
  float vis = smoothstep(rnd * 0.7, rnd * 0.7 + 0.3, nearZone(r));
  float keep = keepAt(r);
  vis *= 1.0 - smoothstep(keep - 0.1, keep, fract(aClump.z * 31.7 + 0.53) * 0.92);
  if (vis <= 0.001) { none(); return; }
  Plant pl = plantAt(r);
  vec4 s2 = spRow(pl.id, 2), s4 = spRow(pl.id, 4);
  // clover (a runner) draws its own flowers with its leaves (trefoilVert)
  if (aClump.z >= s2.y || abs(s4.z - 3.0) < 0.5) { none(); return; }
  if (uMarsh.x > 0.0 && inPool(terrainAt(r).x, aClump.z)) { none(); return; } // (no stalk where its leaves don't grow)
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s3 = spRow(pl.id, 3);
  vec3 mw = mowHeld(r, s1.x * (1.0 - s1.y));
  float e = min(pl.age / s1.x, s1.y + (1.0 - s1.y) * mw.x);
  float stem = smoothstep(0.75, 0.86, e) * (1.0 - pl.wither) * (1.0 - pl.cut);
  float cut = stem < 0.002 && pl.age > 0.86 * s1.x ? (1.0 - smoothstep(0.3, 0.6, mw.x)) * (1.0 - pl.wither) : 0.0;
  if (max(stem, cut) < 0.002) { none(); return; }
  float head = smoothstep(0.84, 0.93, e), ripe = smoothstep(0.92, 1.0, e);
  float h2 = fract(aClump.z * 17.31 + 0.7);

  vec3 litAt;
  vec4 ter = rootAt(r, litAt);
  if (ter.x < uBrink || (uBrink > -100.0 && (ter.z < 0.62 || paintAt(r).a > 0.56))) { none(); return; }
  vec4 rk = rockField(r);
  if (inPool(ter.x, 0.5) || rk.r > 0.57) { none(); return; } // (none in the water, nor under a rock)
  vec4 dyn = dynAt(litAt.xy);
  dyn.g = max(dyn.g, litAt.z);
  dyn.g *= 1.0 - 0.62 * rk.g;
  vec4 pf = paintAt(r);
  if (thrives(pf.a, aClump.z) < 0.6) { none(); return; }
  float H = uBlade.x * (cut > 0.0 ? uMowP.x * (1.0 + 0.2 * h2) * cut : s0.x * s4.x * (0.88 + 0.24 * h2) * stem) * mix(0.6, 1.0, vis);
  float sd = uSnow.x > 0.0 ? coverDepth(r, r, pf.a, aClump.z) : 0.0;
  if (H < sd) { none(); return; }

  vec2 cd = camDirXZ(r);
  float yaw = atan(cd.y, cd.x) + (h2 - 0.5) * 0.6;
  vec2 side = vec2(-sin(yaw), cos(yaw));

  // a stalk is whippier than a leaf at the top: wind and the cursor move its head, and a ripe head
  // nods (away from the wind's side a little, and each its own way)
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 3.1 + along * 1.6 + h2 * 6.2831853);
  vec2 nodDir = normalize(uWindDir * 0.6 + vec2(cos(h2 * 40.0), sin(h2 * 40.0)) + vec2(1e-4));
  vec2 lean = pf.gb * uCombAmt * 0.35 * s0.z + nodDir * s4.y * ripe;
  float kept = (sd > 0.0 ? swayKept(sd, H, uPushK.z) : 1.0) * (cut > 0.0 ? uStub.w : 1.0);
  if (cut > 0.0) lean += 0.7 * uStub2.z * vec2(cos(h2 * 40.0), sin(h2 * 40.0)) + mw.yz * uStub2.w;
  lean += uWindDir * uWind.x * s1.w * (0.25 + 1.1 * dyn.r + 1.4 * uWind.y * flutter) * kept;
  lean += pushAt(r).xy * uPushK.x * 0.8 * kept;
  if (rk.r > 0.1) lean = rockLean(lean, r, 0.6 - rk.r, H);
  float l = length(lean);
  if (l > 1.1) lean *= 1.1 / l;

  // as a blade's: it bends from where it comes out of the snow or sand
  float t = position.y;
  float hfree = H - sd;
  float ub = sd > 0.0 ? clamp((H * t - sd) / hfree, 0.0, 1.0) : t;
  float bt = pow(ub, 1.8);
  vec3 p = vec3(r.x, ter.x, r.y);
  p.xz += lean * hfree * bt;
  float l2 = min(dot(lean, lean), 1.0);
  float rise = sd > 0.0 ? (ub > 0.0 ? sd + hfree * ub * (1.0 - 0.42 * l2 * ub) : H * t) : H * t * (1.0 - 0.42 * l2 * t);
  p.y += rise;
  float above = rise - sd;
  p.y -= sd + coverDip;
  float u = clamp((t - HEAD0) / (1.0 - HEAD0), 0.0, 1.0);
  float stemW = 0.014 * (1.0 - 0.4 * t);
  if (cut > 0.0) stemW = min(stemW, 0.15 * hfree); // (one that hardly comes out of the snow was a dot on it)
  // spikelets: a panicle's outline steps in and out most, a plume's a little, a spike's barely
  float zig = mix(s2.z > 1.5 && s2.z < 2.5 ? 0.55 : s2.z > 3.5 ? 0.7 : s2.z < 1.5 ? 0.8 : 1.0, 1.0, position.z);
  // an open panicle is airy: narrower than its envelope
  float size = s2.z > 1.5 && s2.z < 2.5 ? 0.03 : 0.045;
  float w = max(stemW, headW(s2.z, u) * size * zig * head * (t > HEAD0 ? 1.0 : 0.0)) * inversesqrt(keep) * mix(0.4, 1.0, vis);
  p.xz += side * position.x * w;
#ifdef CAST
  gl_Position = castPos(p, ter, coverDip); // (its shadow has no colour)
}
#else

  float sun = mix(0.2, 1.0, dyn.g);
  float tone = baseTone(pf.r, ter.yzw, dyn) + (h2 - 0.5) * uLight2.y;
  tone += sheenAt(pf, dyn, cd) * (0.35 + 0.65 * t) * sun * s1.z;
  float camDist = length(vec3(r.x, ter.x, r.y) - uCamPos);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
  tone += rayLift(vec3(r.x, ter.x, r.y), dyn);
  // the head stands above the canopy in the open light: lighter than the leaves below it
  tone += t * uLight.z * mix(0.5, 1.0, dyn.g) * 1.3 + t * dyn.r * uLight2.x * sun - (1.0 - t) * (1.0 - t) * uLight.w * s3.w;
  vTone = tone - uGrassK.x * grassShade(r, rise, uBlade.x * s0.x, dyn) - uCastK.y * castOver(p.xz, rise - sd, ter.yzw) * mix(0.3, 1.0, dyn.g);
  vRows = vec2(s2.x, s2.w);
  vMix = step(HEAD0 - 0.001, t) * mix(0.15, 0.8, ripe);
  if (cut > 0.0) { vMix = 0.12; vTone -= 0.14; } // (a cut stem shows a little of its straw; no paler than the stubs round it, or it was a white tick)
  vSnow = 0.0;
  vSnowTone = 0.0;
  if (uSnow.x > 0.0) {
    vSnow = max(sd > 0.0 ? (1.0 - smoothstep(0.0, 0.04 + 0.12 * sd, above)) * (1.0 - coverCleared) : 0.0, uSnow.y * 0.5 * t);
#ifdef VIOLET
    vSnow *= 1.0 - inMineral(r);
#endif
    vSnowTone = coverTone(r, ter.yzw, dyn, pf) + t * 0.03 - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist)) + rayLift(vec3(r.x, ter.x, r.y), dyn);
  }

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  vSky = skyLit(normalize(ter.yzw + 0.8 * vec3(cos(yaw), 0.0, sin(yaw))), dyn.g);
  flyLight(vTone, vSky, p.xz, rise, mix(0.3, 1.0, t));
#ifdef EMBERLIT
  vec3 fr = fireAt(r);
  vTone += 0.2 * min(fr.z, 1.0) * t;
  if (fr.y * fr.x > 0.01) { // (it catches from its head down; the head's own colour goes first, the row it lies in being the magma's from here)
    float k = smoothstep(0.0, 0.12, fr.y * fr.x) * smoothstep(1.0, 0.96, mw.x) * smoothstep(0.3, 0.6, t), end = smoothstep(0.86, 1.0, t);
    vTone = mix(vTone, 0.13 + 0.42 * end, k);
    vMix = k;
    vRows.y = uMagRow.x;
    vSnow *= 1.0 - k;
    vSky = mix(vSky, vec3(1.0), k * end);
    vGlow = k * end;
  }
#endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}
#endif
`

// ---- clover: trefoil leaves on runners --------------------------------------------------------------
// Three leaves per plant: one at its centre, then one out along each of two runners as the plant
// spreads (white clover creeps over the ground on stolons and puts up a leaf at each node). A leaf comes
// up folded, its leaflets pressed upward together on a short stalk, then the stalk lengthens and the
// leaflets open out flat (centre leaf 4-30% of the grow time, the runners' 30-55% and 50-75%).
// The leaves keep the field's painted look. A leaf lies nearly flat in the world, tipped its own way and
// a little toward the sun (the leaflets follow the light): fixed in the world, so nothing turns with the
// camera, and the game's low camera still sees their faces. Each leaf takes its tone from the painted
// field where it stands, as a blade does, so the field's gradients, flushes and cloud shadows run on
// across the patch; a leaf facing the sun sits higher on the ramp, one facing away lower, and the low
// leaves sit in the shade of the high ones, so the leaves read as painted dabs without any patch going
// dark.
// The flower (75-100%, on one plant in fifty): a thin stem from the plant's centre, then a small
// head painted as two flat shapes, its lowest lobes drooping and blushing rose-tan as it ripens
// (flowerAt).
// The mower takes the leaves that stand above its height; they come back folded and open again as the
// plant regrows from its runners.
export const trefoilVert = NOISE + FIELDS + /* glsl */ `
in vec4 aClump; // clump centre xz on the tile, leaf's place (0, 1/3, 2/3), clump hash
in vec4 aLeaf;  // runner direction, how far out along it, the leaf's own turn, jitter
uniform float uTime;
uniform vec4 uBlade, uBlade2, uPushK, uShade, uTile;
out float vTone;
out float vFog;
out vec3 vSky; // the sky's light on it (skyLit)
flat out vec2 vRows;
out float vMix;
out float vSnow;     // how much of it is snow (mixed toward the snow's ramp)
out float vSnowTone; // the snow's tone there
void none() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; vRows = vec2(0.0); vMix = 0.0; vSnow = 0.0; vSnowTone = 0.0; }
// the flower: from 75% of the grow time a stem rises from the plant's centre and leans with the wind
// and the cursor; then the head opens: a green bud swells, and its florets open from the bottom up
// into a cream head. A head is a ball of florets, painted as two flat shapes: its outline, seven soft
// lobes in the head's shade (the florets show only there, as the grass's blades show only at a mass's
// edge), and a dab of light over most of it, toward the sun, so the shade is a crescent. As the head ripens its lowest lobes droop and blush the
// spent accent (dusty rose-tan), each head a little further on than the next (white clover's florets
// brown and hang down from the bottom of the head up). A head looks the same from every side, so it
// is drawn facing the eye, hanging with gravity; its light follows the sun, not the camera.
void flowerAt(vec2 c, Plant pl, vec4 s0, vec4 s1, vec4 s2, vec4 s4, float vis, float keep) {
  if (aClump.w >= s2.y || uSnow.w > 0.5 || uSand.x > 0.0) { none(); return; } // none in winter, nor in the desert
  vec3 mw = mowHeld(c, s1.x * (1.0 - s1.y));
  float e = min(pl.age / s1.x, s1.y + (1.0 - s1.y) * mw.x);
  float stem = smoothstep(0.75, 0.86, e) * (1.0 - pl.wither) * (1.0 - pl.cut);
  if (stem < 0.002) { none(); return; }
  float open = smoothstep(0.84, 0.97, e), ripe = smoothstep(0.92, 1.0, e);
  float h2 = fract(aClump.w * 17.31 + 0.7);
  int part = position.z < 4.5 ? -1 : int(position.z - 4.5); // -1 stem, 0 the head, 1 its light
  vec3 litAt;
  vec4 ter = rootAt(c, litAt), dyn = dynAt(litAt.xy), pf = paintAt(c);
  dyn.g = max(dyn.g, litAt.z);
  if (inPool(ter.x, 0.5) || rockField(c).r > 0.57 || thrives(pf.a, aClump.w) < 0.6) { none(); return; } // (none in the water, nor under a rock, nor on bare ground)
  float H = uBlade.x * s0.x * s4.x * (0.88 + 0.24 * h2) * stem * mix(0.6, 1.0, vis);
  float along = dot(c, uWindDir);
  float flutter = sin(uTime * 3.1 + along * 1.6 + h2 * 6.2831853);
  float sd = uSnow.x > 0.0 ? coverDepth(c, c, pf.a, h2) : 0.0;
  if (H < sd) { none(); return; }
  vec2 lean = (uWindDir * uWind.x * s1.w * (0.25 + 1.1 * dyn.r + 1.4 * uWind.y * flutter) + pushAt(c).xy * uPushK.x * 0.8) * (sd > 0.0 ? swayKept(sd, H, uPushK.z) : 1.0);
  float l = length(lean);
  if (l > 1.1) lean *= 1.1 / l;
  float l2 = min(dot(lean, lean), 1.0);
  vec3 base = vec3(c.x, ter.x, c.y);
  float t = part < 0 ? position.y : 1.0;
  float bt = pow(t, 1.8);
  vec3 p = base + vec3(lean.x * H * bt, H * t * (1.0 - 0.42 * l2 * t), lean.y * H * bt);
  float grow = inversesqrt(keep) * mix(0.4, 1.0, vis);

  float tone;
  vRows = vec2(s2.x, s2.w);
  vMix = 0.0;
  if (part < 0) {
    // the stem: a thin card facing the camera, the leaves' colours, darker low down
    vec2 cd = camDirXZ(c);
    p.xz += vec2(-cd.y, cd.x) * position.x * 0.0045 * grow;
    tone = baseTone(pf.r, ter.yzw, dyn) + t * uLight.z * mix(0.5, 1.0, dyn.g) - (1.0 - t) * (1.0 - t) * uLight.w - 0.03;
  } else {
    vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 camB = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    float R = 0.115 * H * grow * mix(0.4, 1.0, open);
    // the light falls on the head from the sun's side (as it crosses the screen) and from the sky above
    vec2 ls = vec2(dot(uSunDir, camR), dot(uSunDir, camU));
    vec2 toLight = normalize(ls * uKey.x + vec2(0.0, 0.45));
    // in a cloud's shadow the sun-side steps sink and the head goes flat
    float lit = smoothstep(0.35, 1.0, dyn.g);
    float flush = (baseTone(pf.r, ter.yzw, dyn) - uPaintMean.x) * 0.4 + (h2 - 0.5) * 0.04;
    vMix = mix(0.15, 1.0, open);
    int f = part - 2; // -2 the head, -1 its light
    vec2 q;
    float depth = 0.0;
    if (f == -2) {
      // the head: its lobed outline in the head's shade, a cool pale green, a touch lighter at the
      // rim on the sun's side; it fills out from the bottom up as it opens
      float rim = step(0.01, dot(position.xy, position.xy));
      float ht = position.y * 0.5 + 0.5;
      q = position.xy * mix(0.6, 1.0, smoothstep(ht * 0.4, ht * 0.4 + 0.5, open));
      float facing = smoothstep(-0.4, 0.9, dot(normalize(position.xy + vec2(1e-4)), toLight)) * lit * rim;
      tone = 0.63 + 0.06 * facing + flush;
      // a ripe head's lowest florets hang down and turn the spent accent (dusty rose-tan): its lower
      // lobes droop and blush toward the rim, up to this head's own share (about one head in eight
      // still fresh, the rest up to half spent)
      float level = ripe * max(0.0, 0.6 * fract(h2 * 5.7 + 0.3) - 0.08);
      if (level > 0.001) {
        float sp = rim * (1.0 - smoothstep(level - 0.2, level, ht));
        q.y -= 0.18 * sp;
        q.x *= 1.0 - 0.1 * sp;
        tone -= 0.06 * sp;
        vRows = vec2(s4.w, s2.w);
        vMix = 1.0 - sp;
      }
    } else {
      // the light: a cream dab over most of the head, leaving its shade a crescent away from the sun
      float k = smoothstep(0.4, 0.9, open);
      if (k < 0.01) { none(); return; }
      q = (position.xy * 0.72 + toLight * 0.17) * k;
      depth = 0.3;
      tone = 0.66 + 0.17 * lit + flush;
    }
    p += (camR * q.x + camU * q.y) * R + camB * R * depth;
  }
  float near = uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(base - uCamPos)));
  float rl = rayLift(base, dyn);
  tone -= near;
  tone += rl + brushRing(c) * 0.22;
  vTone = tone - 0.6 * uGrassK.x * grassShade(c, p.y - ter.x, uBlade.x * s0.x, dyn);
  vSnow = 0.0;
  vSnowTone = 0.0;
  if (uSnow.x > 0.0) {
    // the stem stands in the snow as a blade does; the head stays itself
    float above = p.y - ter.x - sd;
    vSnow = part < 0 ? 1.0 - smoothstep(0.0, 0.04 + 0.12 * sd, above) : 0.0;
    vSnowTone = coverTone(c, ter.yzw, dyn, pf) - 0.5 * near + rl;
    p.y -= sd;
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz); // (the flower)
  vSky = skyLit(normalize(ter.yzw), dyn.g);
  flyLight(vTone, vSky, p.xz, p.y - ter.x, part < 0 ? mix(0.3, 1.0, t) : 0.8);
  gl_Position = projectionMatrix * viewMatrix * wp;
#ifdef CAST
  gl_Position = castPos(p, ter, 0.0);
#endif
}
void main() {
  // only the centre leaf's instance carries the plant's flower
  bool flower = position.z > 3.5;
  if (flower && aClump.z > 0.1) { none(); return; }
  vec2 c = uTile.xy + mod(aClump.xy - uTile.xy + 0.5 * uTile.z, uTile.z) - 0.5 * uTile.z;
  float rnd = fract(aClump.w * 13.7 + aLeaf.w * 3.1 + 0.31);
  float vis = smoothstep(rnd * 0.7, rnd * 0.7 + 0.3, nearZone(c));
  float keep = keepAt(c);
  vis *= 1.0 - smoothstep(keep - 0.1, keep, fract(aClump.w * 31.7 + aLeaf.w * 7.7 + 0.53) * 0.92);
  // fewer, larger leaves than there are clumps, so gaps show between them and each reads as three
  if (!flower && fract(aClump.w * 7.13 + aLeaf.w * 0.37 + 0.2) > 0.45) { none(); return; }
  if (vis <= 0.001) { none(); return; }
  Plant pl = plantAt(c);
  vec4 s4 = spRow(pl.id, 4);
  if (abs(s4.z - 3.0) > 0.5) { none(); return; }
  if (uMarsh.x > 0.0 && inPool(terrainAt(c).x, aClump.w)) { none(); return; } // (nor does clover grow under the water)
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s2 = spRow(pl.id, 2);
  if (flower) { flowerAt(c, pl, s0, s1, s2, s4, vis, keep); return; }
  float g = pl.age / s1.x;
  float k = aClump.z * 3.0;
  float st = k < 0.5 ? 0.04 : k < 1.5 ? 0.3 : 0.5;
  // the runner reaches the node first, then the leaf comes up there and opens
  float reach = smoothstep(st - 0.12, st, g);
  float u = smoothstep(st, st + 0.25, g);
  if (u <= 0.001) { none(); return; }
  vec2 rd = vec2(cos(aLeaf.x), sin(aLeaf.x));
  vec2 r = c + rd * aLeaf.y * reach * (0.85 + 0.3 * s0.y);

  vec4 rk = rockField(r);
  if (rk.r > 0.56) { none(); return; } // (nor under a rock)
  vec3 litAt;
  vec4 ter = rootAt(r, litAt);
  if (ter.x < uRoots) { none(); return; }
  vec4 dyn = dynAt(litAt.xy);
  dyn.g = max(dyn.g, litAt.z);
  dyn.g *= 1.0 - 0.62 * rk.g;
  vec4 pf = paintAt(r);
  vec3 mw = mowHeld(r, s1.x * (1.0 - s1.y));
  float sink = 1.0 - mix(0.55, 1.0, pl.cut) * pl.wither;
  // the leaf: its stalk's height and its size, both growing as it opens
  float Hfull = uBlade.x * s0.x * (0.65 + 0.5 * aLeaf.w) * (k < 0.5 ? 1.0 : 0.85);
  float H = Hfull * mix(0.2, 1.0, u), size = 1.0;
  // The mower takes the leaves that stand over its cut and leaves the feet of their stalks; as it grows back, those
  // come up into leaf again, folded, and open. About half the leaves sat lower, under the others: they were out of
  // its reach, and with the taller ones gone it is they that show
  float cut = uMowP.x * uBlade.x, back = mw.x * (1.0 - pl.cut);
  if (back < 1.0 && H > 0.3 * cut) {
    float q = fract(aLeaf.w * 5.7 + aClump.w * 3.3);
    if (q < 0.55) {
      H = mix(min(H, cut * (0.35 + q)), H, back);
      size = mix(0.85, 1.0, back);
    } else {
      H = mix(min(H, cut * q), H, back);
      size = smoothstep(0.1, 0.8, back);
      u *= size;
    }
  }
  H *= sink * mix(0.6, 1.0, vis);
  // clover keeps its meadow height on snow and sand: it spreads over the surface rather than standing
  // in it as the straw and dune grass do (as what is sown on the sand does), sunk only a couple of cm
  float sd = uSnow.x > 0.0 ? min(coverDepth(c, r, pf.a, aClump.w), 0.02) : 0.0;
  if (H < sd) { none(); return; }
  float L = 0.09 * s0.y * (0.85 + 0.3 * fract(aLeaf.w * 7.3)) * mix(0.3, 1.0, u) * size * inversesqrt(keep) * mix(0.4, 1.0, vis);

  // wind and the cursor's push carry the leaf over on its stalk
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 2.2 + along * 1.6 + aLeaf.w * 6.2831853);
  vec2 lean = (uWindDir * uWind.x * s1.w * (0.15 + 0.7 * dyn.r + uWind.y * flutter) + pushAt(r).xy * uPushK.x * 0.7) * (sd > 0.0 ? swayKept(sd, H, uPushK.z) : 1.0);
  lean += rd * 0.25 * pl.wither;
  float ll = length(lean);
  if (ll > 0.9) lean *= 0.9 / ll;
  vec3 top = vec3(r.x + lean.x * H * 0.6, ter.x + H * (1.0 - 0.3 * dot(lean, lean)), r.y + lean.y * H * 0.6);

  // the leaf's set in the world: its face turned its own way by 10-26 degrees, and toward the sun by
  // posture (about 10 degrees), settling in as it opens; the wind rocks it a little
  float ta = fract(aLeaf.w * 3.71 + aClump.w * 1.93) * 6.2831853;
  vec2 sunXZ = normalize(uSunDir.xz + vec2(1e-4));
  vec2 face = vec2(cos(ta), sin(ta)) * (0.18 + 0.28 * fract(aLeaf.w * 9.17)) + sunXZ * 0.18 * s0.z * uKey.x;
  face = face * u + lean * 0.3;

  vec2 cd = camDirXZ(r);
  vec3 p;
  float band = 0.0;
  if (position.z > 2.5) {
    // the leaf's stalk: a thin card from the ground to the leaf, facing the camera
    vec2 side = vec2(-cd.y, cd.x);
    vec3 base = vec3(r.x, ter.x, r.y);
    p = mix(base, top, position.y);
#ifdef CAST
    side *= smoothstep(0.15, 0.7, size); // (a bare stalk's shadow was a scratch on the ground: it comes with the leaf)
#endif
    p.xz += side * position.x * 0.0045;
  } else {
    // a leaflet: along its midrib from the leaf's centre, folded up toward the others while young,
    // nearly flat once open (a slight cup), trembling a little in the wind
    float a = aLeaf.z + position.z * 2.0943951;
    vec2 ax = vec2(cos(a), sin(a)), ac = vec2(-ax.y, ax.x);
    float fold = mix(1.25, 0.1, u) + 0.06 * flutter * uWind.x + 0.5 * pl.wither;
    vec3 dir = vec3(ax.x * cos(fold), sin(fold), ax.y * cos(fold));
    p = top + dir * position.y * L + vec3(ac.x, 0.0, ac.y) * position.x * L * 0.62 * mix(0.55, 1.0, u);
    p.y -= dot(p.xz - top.xz, face);
    band = position.y - 0.55;
  }

#ifdef CAST
  gl_Position = castPos(p, ter, -sd);
}
#else
  // tone: the painted field's where the leaf stands, as for a blade; then its light: higher on the
  // ramp the more it faces the sun (and only in sunlight), the field's sheen, the low leaves darker
  // than the high ones as a blade's root is darker than its tip, each leaflet a touch lighter toward
  // its tip, paler while it opens; the stalk a little darker low down
  float sun = mix(0.2, 1.0, dyn.g);
  vec3 n = normalize(vec3(face.x, 1.0, face.y));
  float t = mix(0.5, 1.0, aLeaf.w) * mix(0.6, 1.0, u);
  if (position.z > 2.5) t *= mix(0.55, 1.0, position.y);
  float tone = baseTone(pf.r, ter.yzw, dyn) + (fract(aLeaf.w * 5.31) - 0.5) * uLight2.y;
  tone += (dot(n, uSunDir) - uSunDir.y) * 0.3 * sun * uKey.x;
  // the sheen the whole mass shares, as the grass around it has (its sun side only: nothing that
  // changes as the camera turns)
  vec2 shared = pf.gb * uCombAmt + uWindDir * uWind.x * (0.2 + 0.9 * dyn.r);
  tone += dot(shared, sunXZ) * uSheen.x * (0.35 + 0.65 * t) * sun * s1.z;
  tone += t * uLight.z * mix(0.5, 1.0, dyn.g) + t * dyn.r * uLight2.x * sun - (1.0 - t) * (1.0 - t) * uLight.w;
  tone += band * 0.04 * sun + (1.0 - u) * 0.04;
  float camDist = length(top - uCamPos);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
  float rl = rayLift(vec3(r.x, ter.x, r.y), dyn);
  tone += brushRing(r) * 0.22 + rl;
  vTone = tone - uGrassK.x * grassShade(r, p.y - ter.x, uBlade.x * s0.x, dyn) - uCastK.y * castOver(p.xz, p.y - ter.x, ter.yzw) * mix(0.3, 1.0, dyn.g);
  vRows = vec2(s2.x, uWitherRow);
  vMix = pl.wither * 0.85;
  vSnow = 0.0;
  vSnowTone = 0.0;
  if (uSnow.x > 0.0) {
    // a leaf meets the snow as a blade does, and its flat face holds a little of it while it snows
    float above = p.y - ter.x - sd;
    vSnow = max(sd > 0.0 ? (1.0 - smoothstep(0.0, 0.04 + 0.12 * sd, above)) * (1.0 - coverCleared) : 0.0, uSnow.y * 0.4);
    p.y -= coverDip;
    vSnowTone = coverTone(r, ter.yzw, dyn, pf) - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist)) + rl;
    p.y -= sd;
  }

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  vSky = skyLit(normalize(ter.yzw), dyn.g);
  flyLight(vTone, vSky, p.xz, p.y - ter.x, mix(0.35, 1.0, t));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
#endif
`

// ---- the Marsh's reeds: beds of reed-mace (cattails) along the water's edge ------------------------
// One instance per clump, on a grid that wraps around the focus (uReedTile). A clump stands where the
// land lies in a band around the pools' lowest level (in the shallows and on the wet margin) and in a bed
// (a slow noise), thinning clump by clump toward a bed's edge, smaller there. Each clump has seven strap
// leaves arching out (some much more than others) and up to two stems, each with its brown head (the
// cattail: a soft cylinder) and a fine spike above it. The wind sways them, the gusts more, and the
// cursor parts them. They take the grass's ramp turned as the common reed's (duller, cooler), the heads
// a deep rust brown (the orange petals' ramp low down).
// position: x across (-1..1), y along its part (0..1), z the part: 0..6 a leaf; 7, 8 a stem up to its
// head; 9, 10 the head; 11, 12 the spike (the stem's k = (z - 7) mod 2)
export const reedVert = NOISE + FIELDS + /* glsl */ `
in vec4 aClump; // place on the tile (xz), hash, -
uniform float uTime;
uniform vec4 uPushK;
uniform vec4 uReedTile; // wrap centre xz, tile size, fade start (share of half the tile)
uniform vec4 uBlade;
uniform vec4 uReed;     // height (m), leaf width (m), beds (0 none .. 1 the whole margin), heads (share of stems out)
uniform vec4 uReedRows; // the leaves' ramp row, the heads' (rust), the heads' (straw), -
out float vTone;
out float vFog;
out vec3 vSky; // the sky's light on it (skyLit)
flat out vec2 vRows;
out float vMix;
out float vSnow;
out float vSnowTone;
const float HEAD0 = 0.7, HEAD1 = 0.88;
void none() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; vRows = vec2(0.0); vMix = 0.0; vSnow = 0.0; vSnowTone = 0.0; }
float rh(float x) { return fract(sin(x * 91.345 + 3.1) * 43758.5453); }
void main() {
  if (uMarsh.x <= 0.0) { none(); return; }
  vec2 r = uReedTile.xy + mod(aClump.xy - uReedTile.xy + 0.5 * uReedTile.z, uReedTile.z) - 0.5 * uReedTile.z;
  float hc = aClump.z;
  vec4 ter = terrainAt(r);
  // from 17 cm under the pools' lowest level (standing in the water) to 5 cm over it, in beds
  float band = smoothstep(uMarsh.z - 0.17, uMarsh.z - 0.11, ter.x) * (1.0 - smoothstep(uMarsh.z + 0.0, uMarsh.z + 0.05, ter.x));
  float cut = fract(hc * 7.31) * 0.7 + 0.1;
  if (band <= cut) { none(); return; } // most clumps: off the margin (one texel, before the noise)
  vec4 rk = rockField(r);
  if (rk.r > 0.54) { none(); return; } // (nor under a rock)
  float bedN = vnoise(r * 0.08 + 3.7) * 0.7 + vnoise(r * 0.29 + 1.1) * 0.3;
  float bed = smoothstep(1.0 - uReed.z, 1.15 - uReed.z, bedN);
  float far = 1.0 - smoothstep(uReedTile.w, 1.0, length(r - uReedTile.xy) / (0.5 * uReedTile.z));
  float vis = band * bed * far;
  if (vis <= cut) { none(); return; }
  float grow = smoothstep(cut, cut + 0.3, vis);
  float part = position.z;
  bool leaf = part < 6.5;
  float k = leaf ? part : mod(part - 7.0, 2.0);
  float ph = hc * 37.0 + k * 1.618 + (leaf ? 0.0 : 100.0);
  // a stem is out in a share of the clumps (the second in fewer)
  if (!leaf && rh(ph) > uReed.w * (k < 0.5 ? 1.0 : 0.45)) { none(); return; }
  float H = uReed.x * (0.75 + 0.5 * fract(hc * 3.7)) * mix(0.5, 1.0, grow) * (leaf ? 0.6 + 0.45 * rh(ph + 2.0) : 1.1);
  // The mower cuts a clump off straight across, over the water where it stands in it: what was under the cut stands as it
  // did, the feet of its stems too, and above it there is nothing (upTo: how far up its length a leaf or stem still
  // goes). It grows back from there; a stem's head comes last
  float mown = mowAt(r, uStub3.z).x, cutAt = max(1.3 * uMowP.x * uBlade.x, uMarsh.y - ter.x + 0.07) * (0.9 + 0.2 * rh(ph + 11.0));
  float upTo = mix(min(cutAt / H, 1.0), 1.0, mown);
  if (part > 8.5 && mown < 0.85) { none(); return; }
  // along the whole plant: a stem's parts share one length
  float u = leaf ? position.y * upTo : part < 8.5 ? position.y * min(HEAD0, upTo) : part < 10.5 ? mix(HEAD0, HEAD1, position.y) : mix(HEAD1, 1.0, position.y);
  // (the cut runs a little aslant across a leaf)
  if (leaf && position.y > 0.99) u -= (1.0 - mown) * (0.5 + 0.5 * position.x * (rh(ph + 12.0) < 0.5 ? -1.0 : 1.0)) * min(0.9 * uReed.y / H, 0.3 * upTo);
  vec2 base = r + (vec2(rh(ph + 4.0), rh(ph + 5.0)) - 0.5) * 0.2;
  float yaw = rh(ph + 6.0) * 6.2831853;
  vec2 outD = vec2(cos(yaw), sin(yaw));
  float arch = leaf ? 0.12 + 0.4 * rh(ph + 7.0) * rh(ph + 7.0) : 0.04;
  vec4 dyn = dynAt(r);
  dyn.g *= 1.0 - 0.62 * rk.g;
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * (leaf ? 2.3 : 1.6) + along * 0.9 + rh(ph + 8.0) * 6.2831853);
  vec2 lean = outD * arch + uWindDir * uWind.x * (leaf ? 0.2 : 0.13) * (0.35 + 0.9 * dyn.r + 0.8 * uWind.y * flutter);
  lean += pushAt(r).xy * uPushK.x * 0.45;
  if (rk.r > 0.1) lean = rockLean(lean, r, 0.6 - rk.r, H);
  float l = length(lean);
  if (l > 1.0) lean /= l;
  float bt = u * u;
  vec3 p = vec3(base.x, ter.x, base.y);
  p.xz += lean * H * bt;
  p.y += H * u * (1.0 - 0.45 * dot(lean, lean) * u);
  // widths: a leaf's strap tapers to its tip; a stem is thin; the head a soft cylinder (it fills out as it comes back); the spike finer
  float w = leaf ? uReed.y * pow(1.0 - u, 0.7) * (0.8 + 0.4 * rh(ph + 9.0))
          : part < 8.5 ? 0.007 : (part < 10.5 ? 0.028 * pow(sin(3.14159 * position.y), 0.3) : 0.004 * (1.0 - position.y)) * smoothstep(0.85, 1.0, mown);
  vec2 cd = camDirXZ(base);
  vec2 side = vec2(-cd.y, cd.x);
  // a leaf turns its face partly to the camera (a strap, not a sliver), partly across its own arch
  if (leaf) side = normalize(mix(side, vec2(-outD.y, outD.x), 0.35));
  float foot = min(uTurf.x, 1.0) * (1.0 - smoothstep(0.0, 0.2, p.y - ter.x));
  w *= 1.0 - 0.6 * foot;
  p.xz += side * position.x * w * 0.5;
#ifdef CAST
  gl_Position = castPos(p, ter, 0.0); // (its shadow has no colour)
}
#else
  // tone: darker low down, lighter up the leaf; cloud shade, gust glints, the godrays, the rain's wet
  float sun = mix(0.2, 1.0, dyn.g);
  float tone = 0.3 + 0.42 * u + 0.14 * sun + (rh(ph + 10.0) - 0.5) * 0.14 + ((dot(normalize(vec3(outD.x, 1.5, outD.y)), uSunDir) - 0.83 * uSunDir.y) * uKey.x + 0.83 * uKey.y - 0.6) * 0.25 * sun;
  tone -= (1.0 - dyn.g) * uLight.y;
  tone += u * dyn.r * uLight2.x * sun;
  tone += rayLift(vec3(base.x, ter.x, base.y), dyn);
  tone -= uRain.x * 0.07;
  tone -= 0.1 * foot;
  vRows = vec2(uReedRows.x, uReedRows.z);
  vMix = 0.7 * foot;
  if (!leaf && part > 8.5 && part < 10.5) {
    // the head: deep brown (the dry straw's ramp toward the rust of the orange petals'), lit on its upper side
    tone = 0.1 + 0.14 * position.y * sun + 0.1 * sun - (1.0 - dyn.g) * 0.05 + 0.5 * rayLift(vec3(base.x, ter.x, base.y), dyn);
    vRows = vec2(uReedRows.z, uReedRows.y);
    vMix = 0.45;
  }
  vTone = tone;
  vSnow = 0.0;
  vSnowTone = 0.0;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  vSky = skyLit(normalize(ter.yzw + 0.8 * vec3(camDirXZ(base), 0.0).xzy), dyn.g);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
#endif
`

// ---- the Beach's palms (palms.js) ----------------------------------------------------------------------
// aN: which way its upper side faces; aK: how far along its frond (0 at the crown .. 1 at the tip) or up the trunk, how far out along its
// leaflet, its frond's hash, a tone of its own; aPart: 0 a frond, 1 a withered one, 2 a nut, 3 the trunk
// (CAST_LEAST: under a low sun its shadow stays about three times as long as it is tall, or a frond's came out as one long spike)
export const palmVert = '#define CAST_LEAST 0.36\n' + NOISE + FIELDS + /* glsl */ `
in vec3 aN;
in vec4 aK;
in float aPart;
uniform float uTime;
uniform vec4 uFoot;    // where it stands, its hash
uniform vec4 uCrown;   // where its crown hangs in still air, how long its fronds are (m)
uniform vec4 uPalmK;   // the ramp's rows: its green, what is withered on it, its trunk; how clear the weather's sun is
uniform float uStem;   // (seen through: how much of its trunk is there, by where its crown stands in the picture)
flat out float vStem;
out float vTone;
out float vFog;
out vec3 vSky;
flat out vec2 vRows;
out float vMix;
out vec3 vWP;
void main() {
  vec3 p = position;
  bool trunk = aPart > 2.5;
  vStem = trunk ? uStem : 1.0;
  vec4 dyn = dynAt(uCrown.xz);
  float W = uWind.x * (0.3 + 0.9 * dyn.r), s = aK.x, h = aK.z;
  vec3 wd = vec3(uWindDir.x, 0.0, uWindDir.y);
  if (!trunk) {
    // a frond is swung about the crown, the more the further out, and keeps its length; its leaflets shiver
    vec3 d = p - uCrown.xyz;
    float l = length(d), bob = sin(uTime * (1.3 + 0.8 * h) + h * 37.0 - s * 1.6), sway = sin(uTime * (0.9 + 0.5 * h) + h * 61.0 - s * 1.1);
    vec3 off = (wd * (0.62 + 0.3 * sway) + vec3(-wd.z, 0.0, wd.x) * 0.16 * bob + vec3(0.0, 0.2 * bob - 0.1, 0.0)) * W * s * s * uCrown.w;
    off += (wd * 0.6 + vec3(0.0, 0.5, 0.0)) * aK.y * aK.y * W * 0.075 * sin(uTime * 6.0 + h * 91.0 + s * 29.0);
    p = uCrown.xyz + normalize(d + off + vec3(1e-5)) * l;
  }
  // the trunk gives a little, and takes the crown with it
  float u = trunk ? s : 1.0;
  p += wd * W * (0.075 + 0.035 * sin(uTime * 0.8 + uFoot.w * 6.283)) * u * u * (uCrown.y - uFoot.y);
#ifdef CAST
  // (where its shadow falls the land lies at a height of its own)
  vec2 q = p.xz;
  for (int i = 0; i < 3; i++) q = castTo(p.xz, max(p.y - terrainAt(q).x, 0.0), vec3(0.0, 1.0, 0.0));
  vCast = p.y - terrainAt(p.xz).x;
  gl_Position = vec4((q - uCastRect.xy) / uCastRect.zw * 2.0 - 1.0, 0.0, 1.0);
}
#else
  vec4 ter = terrainAt(p.xz), dy = dynAt(p.xz);
  float high = p.y - ter.x, lit = mix(0.2, 1.0, dy.g), sun = lit * uKey.x * uPalmK.w, under = castOver(p.xz, high, vec3(0.0, 1.0, 0.0));
  float nl = dot(aN, uSunDir), on = smoothstep(-0.1, 0.85, nl) * sun * (1.0 - 0.8 * under);
  // (light comes through a leaf turned from it, too)
  float through = smoothstep(0.1, 0.7, -nl) * sun * 0.35;
  vec2 rows = vec2(uPalmK.x, uPalmK.y);
  vMix = 0.0;
  if (trunk) {
    vTone = 0.2 + 0.4 * on + 0.06 * aN.y + aK.w - 0.12 * smoothstep(0.75, 1.0, s) - 0.1 * (1.0 - smoothstep(0.0, 0.12, high));
    rows = vec2(uPalmK.z, uPalmK.y);
    vMix = 0.3;
  } else if (aPart > 1.5) {
    vTone = 0.26 + 0.34 * on + 0.1 * aN.y + aK.w;
    vMix = 0.6;
  } else {
    vTone = 0.34 + 0.36 * on + 0.12 * through + 0.07 * aN.y + aK.w + 0.05 * s + 0.05 * dy.r * uLight2.x * sun - 0.06 * under;
    vMix = aPart > 0.5 ? 0.95 : 0.28 * smoothstep(0.82, 1.0, aK.y) + 0.1 * smoothstep(0.6, 1.0, s);
  }
  vTone -= uRain.x * 0.05;
  vRows = rows;
  vWP = p;
  vFog = fogAt(p);
  vSky = skyLit(aN, lit);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
#endif
`
export const palmFrag = () => SEEN + /* glsl */ `
uniform sampler2D uLut;
uniform vec3 uBg;
uniform vec4 uSpK; // w: rows in the ramp texture
in float vTone;
in float vFog;
in vec3 vSky;
flat in vec2 vRows;
in float vMix;
#ifdef THIN
in vec3 vWP;
uniform vec3 uCamPos;
uniform float uSee;             // how far it stands in front of the middle of the view
flat in float vStem;
uniform highp sampler2D uDepth; // the picture's
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 oGlow;
#else
out vec4 o;
#endif
void main() {
#ifdef THIN
  // (how much of it is there: as the Exotic Dunes' tall rocks, formFrag)
  vec2 sz = vec2(textureSize(uDepth, 0)), at = (gl_FragCoord.xy * 2.0 - sz) / sz.y;
  float whole = mix(1.0, smoothstep(SEE_CLEAR, SEE_WHOLE, length(at / vec2(SEE_WIDE, 1.0))), uSee) * smoothstep(0.5, 1.6, length(vWP - uCamPos));
  whole = min(whole, vStem); // (the trunk goes with its crown: the foot of one alone looked like a log on the sand)
  if (whole < 0.01 || gl_FragCoord.z > texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) discard;
#endif
  float x = clamp(vTone, 0.002, 0.998);
  vec3 c = mix(texture(uLut, vec2(x, (vRows.x + 0.5) / uSpK.w)).rgb, texture(uLut, vec2(x, (vRows.y + 0.5) / uSpK.w)).rgb, vMix);
  o = vec4(mix(c * vSky, uBg, vFog), 1.0);
#ifdef THIN
  oGlow = vec4(0.0);
  o = vec4(o.rgb * whole, whole);
#endif
}
`

// The mineral's look, on the ground and on the rocks. Its grains are coated in films so thin that their colour goes by how the
// light comes off them: pale cyan where it comes straight back to the eye, through blue to violet at a slant. So a drift slides
// from the one to the other as the view turns, over every swell in it, and with each gust that stirs it
const MINCOL = /* glsl */ `
uniform vec3 uMinRow; // the ramp's rows: the mineral's violet and its cyan, and the rocks' own
uniform vec4 uMinK;   // how far it has spread (0: as it was laid), how far its colour slides, how dark a shadow on it is, how strongly it glows (0 by day)
uniform vec3 uMinG;   // (what its light is tinted with)
uniform vec3 uMinL;   // the way to the light its colour goes by: the sun's or the moon's, and the sky's overhead while neither lights the land
vec3 rampAt(float t, float row) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), lutY(row)), 0.0).rgb; }
// how far along its colours it is (0 violet, half way blue, 1 pale cyan): by how the light meets the eye off it, and by
// what it is of itself (own)
float filmAt(vec3 n, vec3 p, float gust, float own) {
  float f = dot(n, normalize(normalize(uCamPos - p) + uMinL));
  return (f - 0.7) / 0.36 + own + uMinK.y * (gust - 0.35);
}
// (in soft steps, as a painter lays three piles of colour)
vec3 mineralAt(float t, float film) {
  film = clamp(film, 0.0, 1.0) * 2.0;
  film = 0.5 * mix(film, floor(film) + smoothstep(0.2, 0.8, fract(film)), 0.55);
  return mix(rampAt(t, uMinRow.x), rampAt(t, uMinRow.y), film);
}
`
const MINERAL = MINCOL + /* glsl */ `
uniform float uTime;
uniform vec3 uSpark; // its sparkle: how much, the share of its grains that can, how wide each flashes
uniform vec3 uSparkCol;
// What it gives off after dark: violet where it looks violet, blue-green where it is pale, in a slow swell that goes over it
// with the wind
vec3 glowOf(vec2 xz, float film) {
  float swell = texture(uSandN, (xz - uWindDir * uTime * 0.2) * 0.019).g;
  return uMinG * mix(vec3(0.46, 0.27, 0.92), vec3(0.13, 0.55, 0.9), clamp(film, 0.0, 1.0)) * (0.45 + 1.1 * swell);
}
// The light that runs out through it from where the cursor has brushed a rock: a soft ring, slowing as it widens (x), and what
// it leaves behind it, dying away (y). off: how uneven it runs (m)
const float TOUCH = 3.4; // (s)
uniform vec4 uTouch[6]; // where, and when
uniform int uTouchN;
vec2 touched(vec3 p, float off) {
  vec2 g = vec2(0.0);
  int n = LOOP_N(uTerrain, uTouchN);
  for (int i = 0; i < n; i++) {
    float age = uTime - uTouch[i].w, f = age / TOUCH;
    if (f <= 0.0 || f >= 1.0) continue;
    float R = 2.0 * (1.0 - exp(-0.6 * age)), d = length(p - uTouch[i].xyz) + off, w = 0.07 + 0.09 * age, a = smoothstep(0.0, 0.05, f) * pow(1.0 - f, 1.6);
    g += a * vec2(exp(-(d - R) * (d - R) / (w * w)), smoothstep(R + 0.04, R - 0.1, d) * exp(-max(R - d, 0.0) / 0.5));
  }
  return min(g, 1.0);
}
const vec3 WAKE = vec3(0.62, 0.9, 1.0), AFTER = vec3(0.6, 0.45, 1.0); // (its colours)
// How it lies at xz, where its chart (uMin) reads m: how far over the line it shows at, how thick, how far along its colours of
// itself, and how much lighter or darker. The wind has drawn it out in streaks, and it is all fine grains
vec4 lieAt(vec2 xz, vec4 m) {
  vec2 q = vec2(dot(xz, uWindDir), dot(xz, vec2(-uWindDir.y, uWindDir.x)));
  q.y += 0.3 * (texture(uSandN, xz * 0.085).g - 0.5); // (no wind blows as straight as a ruler)
  float drawn = texture(uSandN, vec2(q.x * 0.045, q.y * 0.5 + 0.02 * q.x)).r - 0.5, fine = texture(uSandN, xz * 1.7).r - 0.5;
  float over = m.r + uMinK.x - 0.05 + 0.12 * (texture(uSandN, xz * 0.83).r - 0.5) + 0.2 * drawn;
  float thick = clamp(m.g * 0.75 + 0.5 * smoothstep(0.0, 0.5, over), 0.0, 1.0);
  // (here and there a paler grain among them)
  float g = texture(uSandN, mat2(0.8, -0.6, 0.6, 0.8) * xz * 4.3).r, fleck = smoothstep(0.7, 0.95, g);
  return vec4(over, thick, 1.1 * m.b + 0.3 * (thick - 0.6) + 0.3 * drawn + 0.26 * fine + 0.32 * fleck, 0.1 * fine + 0.1 * drawn + 0.19 * (fleck - 0.4 * smoothstep(0.3, 0.05, g)));
}
// Its coarser grains flash, each when it is turned just so: one to a cell at most, the cells about four pixels across (never under
// 2 cm) on power-of-two sizes blended into each other, as the sand's glints (glint)
vec3 sparkAt(vec2 q, vec3 hp, float C, float px) {
  vec2 cell = floor(q / C), at = (cell + 0.05 + 0.9 * vec2(spHash(cell + 7.1), spHash(cell + 1.9))) * C;
  float h = spHash(cell * 1.17 + 3.3), own = spHash(cell + 11.7);
  if (h > uSpark.y) return vec3(0.0);
  vec3 n = normalize(vec3(spHash(cell + 3.7) - 0.5, 0.45, spHash(cell + 5.9) - 0.5));
  float f = pow(max(dot(n, normalize(normalize(uCamPos - hp) + uSunDir)), 0.0), uSpark.z) * (1.0 - smoothstep(0.5, 1.3, length(q - at) / max(px, 1e-4)));
  float hue = fract(own * 17.0);
  return f * (0.2 + 0.8 * own * own) * (hue < 0.4 ? vec3(0.78, 0.72, 1.0) : hue < 0.75 ? vec3(0.7, 0.93, 1.0) : vec3(1.0));
}
vec3 sparkle(vec2 q, vec3 hp, float px, float lit) {
  float lv = log2(max(px * 4.0 / 0.02, 1.0)), l0 = floor(lv), C = 0.02 * exp2(l0);
  vec3 g = vec3(0.0);
  int n = LOOP_N(uTerrain, uSpark.x > 0.0 ? 2 : 0);
  for (int i = 0; i < n; i++) g += sparkAt(q + 0.37 * C * float(i), hp, C * float(i + 1), px) * abs(float(1 - i) - (lv - l0));
  return g * uSparkCol * smoothstep(0.25, 0.8, lit) * uSpark.x;
}
`
// ---- the Exotic Dunes' rocks, drawn ----
// One instance per rock (formations.js): iA where its foot is (xyz) and its turn; iB its half length, height, half width and
// its kind; iC how far it leans (m for each m up, along it and across), whether it is mirrored, its hash. A mesh point is a texel
// of its kind's points
const FORMAT = /* glsl */ `
in vec4 iA, iB, iC;
uniform highp sampler2D uFormP;
vec3 formAt(out vec3 p) {
  int N = textureSize(uFormP, 0).x;
  p = texelFetch(uFormP, ivec2(position.xy + 0.5) + ivec2(0, int(iB.w + 0.5) * N), 0).xyz;
  float h = p.y * iB.y, a = p.x * iB.x + iC.x * h, b = p.z * iC.z * iB.z + iC.y * h, c = cos(iA.w), s = sin(iA.w);
  return iA.xyz + vec3(a * c - b * s, h, a * s + b * c);
}
`
// What of a tall rock is seen through: all of it within SEE.clear of the middle of the picture (in halves of the picture's height; the
// clearing is SEE.wide times as wide as high), nothing from SEE.whole on; and only of one nearer the lens than SEE.far of the way to the
// middle of the map, wholly from SEE.near on. Lower ones than SEE.tall (m), or than SEE.up of how far out they stand (the view goes over
// a spot r m out at 0.625 r), are never in the way
export const SEE = { clear: 0.42, whole: 1.05, wide: 1.35, near: 0.6, far: 0.78, tall: 1.4, up: 0.28 }
export const SEEN = Object.entries({ SEE_CLEAR: SEE.clear, SEE_WHOLE: SEE.whole, SEE_WIDE: SEE.wide, SEE_NEAR: SEE.near, SEE_FAR: SEE.far, SEE_TALL: SEE.tall, SEE_UP: SEE.up }).map(([k, v]) => `#define ${k} ${v.toFixed(3)}\n`).join('')
export const formVert = SEEN + FIELDS + FORMAT + /* glsl */ `
out vec3 vWP;
out vec2 vE;      // where on its skin
out vec3 vF;      // its fog, the land's height under it, how high up it this is (0 .. 1)
flat out vec4 vB, vC;
flat out vec2 vR, vO; // its turn, and where it stands
#ifndef SMALL
// A tall one that comes between the lens and the middle is seen through where it stands before the middle of the picture (formFrag; as
// clearAt in formations.js). vP: where in the picture (over z; in halves of its height), vK: how far it stands in front (0 .. 1)
uniform float uSee;   // 1: seen by the game's camera
uniform vec3 uAim;    // what the camera looks at: the middle of the view
out vec3 vP;
flat out float vK;
#endif
void main() {
  vec3 p, w = formAt(p);
  vWP = w;
  vE = position.xy / float(textureSize(uFormP, 0).x - 1);
  vF = vec3(fogAt(w), terrainAt(w.xz).x, p.y);
  vB = iB;
  vC = iC;
  vR = vec2(cos(iA.w), sin(iA.w));
  vO = iA.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
#ifndef SMALL
  vec2 back = uCamPos.xz - uAim.xz;
  vK = uSee * (1.0 - smoothstep(SEE_NEAR, SEE_FAR, dot(uCamPos.xz - iA.xz, back) / max(dot(back, back), 1e-6)));
  if (iB.y < max(SEE_TALL, SEE_UP * length(iA.xz - uAim.xz))) vK = 0.0; // (too low to be in the way)
  vP = vec3(gl_Position.x * projectionMatrix[1][1] / projectionMatrix[0][0], gl_Position.yw);
  // (each is drawn once: into the picture, or into the layer that is laid over it: THIN)
#ifdef THIN
  if (vK <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#else
  if (vK > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#endif
#endif
}
`
// Painted in as few tones as the other maps' rocks: rust, a light side, a half tone and a dark one, each a plain mass with a soft edge; paler
// along its worn edges, darker in its creases. The mineral lies on what faces up and down the wind, on every ledge, and
// the sand is drifted up round its foot
export const formFrag = SEEN + FIELDS + `uniform sampler2D uLut;
` + MINERAL + /* glsl */ `
uniform highp sampler2DArray uFormN;
uniform sampler2D uFormS, uMin;
uniform vec4 uFormSR, uMinR, uShade;
uniform vec2 uFormL;
uniform vec3 uBg;
in vec3 vWP;
in vec2 vE;
in vec3 vF;
flat in vec4 vB, vC;
flat in vec2 vR, vO;
#ifdef THIN
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 oGlow; // how much of it glows of itself
#else
out vec4 o;
#endif
#ifdef SMALL
#define FIRST 6.0
#else
#define FIRST 0.0
in vec3 vP;
flat in float vK;
#endif
#ifdef THIN
uniform highp sampler2D uDepth; // the picture's
#endif
// How much of the light gets past the rocks to p, facing n: none where one stands higher on the same ray (uFormS)
float formSun(vec3 p, vec3 n) {
  p += n * 0.04;
  vec2 uv = rectUv(p.xz - uFormL * p.y, uFormSR);
  float s = 0.0;
  int k = LOOP_N(uFormS, 5);
  for (int i = 0; i < k; i++) {
    vec2 a = i == 4 ? vec2(0.0) : vec2(float(i & 1), float(i >> 1)) - 0.5;
    s += smoothstep(0.02, 0.1, textureLod(uFormS, uv + mat2(0.87, 0.5, -0.5, 0.87) * a * 0.06 / uFormSR.zw, 0.0).r - p.y);
  }
  return 1.0 - s / 5.0 * inside(uv, 0.01);
}
void main() {
#ifdef THIN
  // (how much of it is there; and none of it right before the lens)
  float whole = mix(1.0, smoothstep(SEE_CLEAR, SEE_WHOLE, length(vP.xy / vP.z / vec2(SEE_WIDE, 1.0))), vK) * smoothstep(0.5, 1.6, length(vWP - uCamPos));
  if (whole < 0.01 || gl_FragCoord.z > texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) discard;
#endif
  vec4 S = texture(uFormN, vec3(vE, vB.w - FIRST));
  // which way it faces (as formSkinFrag folded it), out of the shape's frame into the world
  vec3 n = vec3(S.x, 1.0 - abs(S.x) - abs(S.y), S.y);
  float under = max(-n.y, 0.0);
  n.x += n.x >= 0.0 ? -under : under;
  n.z += n.z >= 0.0 ? -under : under;
  n = vec3(n.x / vB.x, n.y / vB.y, vC.z * n.z / vB.z);
  n.y -= vC.x * n.x + vC.y * n.z;
  n.xz = mat2(vR.x, vR.y, -vR.y, vR.x) * n.xz;
  n = normalize(n);
  float up = vWP.y - vF.y, px = max(length(fwidth(vWP)), 1e-4), h = vC.w;
  // (what stands in the light's way by the ground it would have met: the grass's shadows climb its foot. In the blue hours, with
  // only the sky's light, nothing goes by the light's way: it passes from the sun to the moon in them)
  vec2 gr = vWP.xz - uFormL * max(up, 0.0) * uCastL;
  vec4 dyn = dynAt(gr);
  float lit = dyn.g * (1.0 - (1.0 - formSun(vWP, n)) * uKey.x) * (1.0 - (0.15 + 0.4 * uSandW.x) * tuftShade(gr, dyn.b, true) * (1.0 - smoothstep(0.05, 0.3, up))), nl = dot(n, uSunDir), sun = lit * smoothstep(-0.03, 0.2, nl) * uKey.x * uSandW.x;
  float dim = 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(vWP - uCamPos)));
  // (two slow noises over it, laid on from the side it faces)
  vec2 q = abs(n.y) > 0.55 ? vWP.xz : abs(n.x) > abs(n.z) ? vWP.zy : vWP.xy;
  vec4 na = texture(uSandN, q * 0.23 + h * 7.0), nb = texture(uSandN, q * 0.9 + h * 3.0);
  // ---- the rock ----
  float t = 0.21 + 0.07 * n.y + sun * (0.2 + 0.28 * max(nl, 0.0)) + 0.12 * S.z * mix(0.6, 1.0, sun) + 0.1 * (na.g - 0.5) + 0.05 * (nb.r - 0.5) + 0.05 * (h - 0.5);
  // (in a few plain tones, each running over softly into the next)
  t = mix(t, (floor(t * 6.0) + smoothstep(0.2, 0.8, fract(t * 6.0))) / 6.0, 0.6);
  vec3 c = rampAt(t - dim, uMinRow.z);
  // ---- the mineral on it: thinner toward a giant's top ----
#ifdef SMALL
  float over = S.w - 0.3 - 0.34 * h + 0.12 * (nb.r - 0.5); // (boulders are half covered by it, some more, some less)
#else
  float over = S.w - 0.55 - 0.16 * h - 0.2 * smoothstep(1.5, 4.0, up) + 0.12 * (nb.r - 0.5);
#endif
  float lies = smoothstep(-0.05, 0.1, over);
  float mt = uSandW.y - 0.1 + (nl - uSunDir.y) * 0.5 * lit * uKey.x * uSandW.x - (1.0 - lit) * uMinK.z + 0.12 * (na.g - 0.5) - 0.08 * (1.0 - smoothstep(0.0, 0.3, over));
  float fine = texture(uSandN, q * 1.7).r - 0.5, film = filmAt(n, vWP, dyn.r, -0.52 + 0.8 * (na.r - 0.5) + 0.6 * fine);
  c = mix(c, mineralAt(mt - 0.12 + 0.18 * fine - dim, film), 0.84 * lies);
  // ---- its foot, in the sand ----
  float foot = min(1.0, 2.6 * vB.y), bank = smoothstep(foot * (0.07 + 0.1 * (na.r - 0.5)) + 0.04 * vB.y, 0.0, up);
  // (the grains on a wall lie as they would were it folded down onto the ground; heaped against it, they lie less steep than it)
  vec4 m = texture(uMin, rectUv(vWP.xz, uMinR)), lie = lieAt(vWP.xz - normalize(vWP.xz - vO + 1e-4) * up, m);
  float to = (dot(normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.6)), uSunDir) - uSunDir.y) * 0.4 * lit * uKey.x - (1.0 - lit) * uSandK.w;
  c = mix(c, mix(rampAt(uSandW.y - 0.05 + to - dim, uSnowC.y), mineralAt(uSandW.y - 0.3 + lie.w + to - dim, filmAt(vec3(0.0, 1.0, 0.0), vWP, dyn.r, lie.z)), smoothstep(-0.05, 0.09, lie.x)), bank * smoothstep(-0.1, 0.4, n.y + 0.3));
  c *= 1.0 - mix(0.42, 0.2, lit) * exp(-max(up, 0.0) / (0.07 * foot));
  c *= skyLit(n, lit);
  c += sparkle(q, vWP, px, lit * smoothstep(-0.1, 0.3, nl)) * lies;
  // after dark its crust glows, and what lies round its foot lights it from there; and the light a touch sends through it
  float gl = uMinK.w * max(lies, bank * smoothstep(-0.05, 0.09, lie.x)), from = textureLod(uFlyL, rectUv(vWP.xz, uFlyR), 0.0).r;
  c += (1.0 - c) * glowOf(vWP.xz + up, film + 0.15) * gl * (0.3 + 0.75 * na.r);
  c += (1.0 - c) * uMinG * vec3(0.3, 0.27, 0.8) * uMinK.w * from * exp(-max(up, 0.0) / 0.28) * clamp(0.75 - 0.6 * n.y, 0.0, 1.0) * 0.7;
  vec2 wake = touched(vWP, 0.22 * (na.r - 0.5) + 0.1 * (nb.r - 0.5)) * mix(0.1, 1.0, lies);
  c = mix(mix(c, AFTER, 0.42 * wake.y), WAKE, 0.8 * wake.x);
  float glow = clamp(gl * (0.25 + 0.35 * na.r) + 0.75 * wake.x + 0.2 * wake.y, 0.0, 0.9);
  o = vec4(mix(c, uBg, vF.x), 1.0 - glow * (1.0 - vF.x));
#ifdef THIN
  oGlow = vec4((1.0 - o.a) * whole);
  o = vec4(o.rgb * whole, whole);
#endif
}
`
// The rocks laid down along the light (uFormS): each point where its ray would have met level ground, with how high it stands
export const formLayVert = FORMAT + /* glsl */ `
in float iD;         // how much of its height it casts under a low sun
uniform float uLow;  // how low the light stands (0 .. 1)
uniform vec2 uFormL; // the light's way for each m up
uniform vec4 uFormSR;
out float vH;
void main() {
  vec3 p, w = formAt(p);
  w.y = iA.y + (w.y - iA.y) * mix(1.0, iD, uLow);
  vH = w.y;
  gl_Position = vec4((w.xz - uFormL * w.y - uFormSR.xy) / uFormSR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const formLayFrag = /* glsl */ `
in float vH;
out vec4 o;
void main() { o = vec4(vH, 0.0, 0.0, 1.0); }
`
// How near the rocks are (uNear): a quad over each one's foot and 0.6 m round it. uFoot: a row to a kind, how far out its foot reaches each
// way round
export const formNearVert = /* glsl */ `
in vec4 iA, iB, iC;
uniform vec4 uFormSR;
out vec2 vP; // (m from its middle, along it and across)
flat out vec4 vB, vC;
void main() {
  vP = (position.xy * 2.0 - 1.0) * (1.4 * iB.xz + 0.62);
  vB = iB;
  vC = iC;
  float c = cos(iA.w), s = sin(iA.w);
  vec2 w = iA.xz + vec2(vP.x * c - vP.y * s, vP.x * s + vP.y * c);
  gl_Position = vec4((w - uFormSR.xy) / uFormSR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const formNearFrag = /* glsl */ `
uniform highp sampler2D uFoot;
in vec2 vP;
flat in vec4 vB, vC;
out vec4 o;
float footAt(float a, int v) {
  int n = textureSize(uFoot, 0).x;
  float x = (a / 6.2831853 + 1.0) * float(n), f = fract(x);
  int i = int(floor(x));
  return mix(texelFetch(uFoot, ivec2(i % n, v), 0).r, texelFetch(uFoot, ivec2((i + 1) % n, v), 0).r, f);
}
void main() {
  vec2 k = vec2(1.0 / vB.x, vC.z / vB.z), u = vP * k;
  float l = max(length(u), 1e-4), a = atan(u.y, u.x);
  int v = int(vB.w + 0.5);
  float d = l - footAt(a, v), turn = (footAt(a + 0.07, v) - footAt(a - 0.07, v)) / 0.14;
  // (how fast that grows, in m)
  vec2 g = u * k / l - turn * vec2(-u.y, u.x) * k / (l * l);
  // (and round a small stone it all lies closer in)
  o = vec4(max(0.6 - d / max(length(g), 0.05) * mix(6.0, 1.0, smoothstep(0.03, 0.5, vB.y)), 0.0), 0.0, 0.0, 1.0);
}
`

// ---- the Stream's white water at its rocks (rocks.js) ----
// A quad to a rock, along the current from just above it to well below: iA where it stands (xz) and the current's way there, iB how fast that runs, how far across it finds the
// rock, how deep the rock's top stands under the water (m; less than 0: over it), half its length. Into b and a of the rocks' field: the most of what is there
export const wakeVert = /* glsl */ `
in vec4 iA, iB;
uniform vec4 uRockRect;
out vec2 vR; // how far down the current off its middle, and across it
flat out vec4 vB;
void main() {
  vB = iB;
  bool out1 = iB.y > 0.05; // (it stands out of the water)
  float far = out1 ? 12.0 * iB.y + 1.0 : 1.7 * iB.w, wide = out1 ? 1.4 * iB.y + 0.36 * far + 0.1 : 1.2 * iB.w;
  vR = vec2(mix(-1.4 * max(iB.y, 0.5 * iB.w) - 0.1, far, position.x), mix(-wide, wide, position.y));
  vec2 p = iA.xy + iA.zw * vR.x + vec2(-iA.w, iA.z) * vR.y;
  gl_Position = vec4((p - uRockRect.xy) / uRockRect.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const wakeFrag = /* glsl */ `
in vec2 vR;
flat in vec4 vB;
out vec4 o;
void main() {
  float sp = vB.x, Rm = vB.y, run = smoothstep(0.4, 0.85, sp), a = vR.x, bb = abs(vR.y);
  o = vec4(0.0);
  if (Rm > 0.05) {
    // the streaks torn off its shoulders, along the edges of its wake (which widens a little as it goes)
    float L = Rm * (1.5 + 4.0 * sp) * run, eb = bb - Rm * (0.95 + 0.15 * max(a, 0.0) / Rm);
    o.b = max(1.0 - abs(eb) / (0.05 + 0.04 * smoothstep(0.0, L, a)), 0.0) * smoothstep(-0.3 * Rm, 0.2 * Rm, a) * (1.0 - smoothstep(0.3 * L, L, a)) * run;
    // and the waves standing behind it: a V of light lines spreading at about 20 degrees
    o.a = max(1.0 - abs(bb - (Rm * 0.9 + a * 0.36)) / 0.06, 0.0) * step(0.0, a) * exp(-a * 0.7) * smoothstep(0.0, 0.15, a) * run;
  } else if (vB.z > 0.0) {
    // under water: it boils up over its top, less as it goes deeper
    o.b = (1.0 - smoothstep(0.3, 1.0, length(vec2(a - 0.5 * vB.w, bb)) / (vB.w * 1.1))) * (1.0 - smoothstep(0.02, 0.2, vB.z)) * run;
  }
}
`

// ---- the Marsh's lily pads: floating on the pools that never dry, in colonies ----------------------
// One instance per pad, on a grid that wraps around the focus (uLilyTile): out where the land lies 5 cm
// or more under the pools' lowest level and a slow noise has a colony, riding the water's level as it
// rises and falls, each turning and drifting a little. A pad is a disc with its notch, veins from its
// heart, a lighter rim. A share of them carries a water lily: two rings of pointed petals (cream,
// blushing pink toward their tips) round a golden heart, closing in the rain and at night.
// position: x y on the part, z the part: 0 the pad (x y in its radii), 1..8 the outer petals, 9..14
// the inner ones (x across -1..1, y along 0..1), 15 the heart (x y in its radii)
export const lilyVert = NOISE + FIELDS + /* glsl */ `
in vec4 aPad; // place on the tile (xz), hash, flower hash (in flower under uLily.z)
uniform float uTime;
uniform vec4 uLilyTile; // wrap centre xz, tile size, fade start
uniform vec4 uLily;     // pad radius (m), colonies (0 none .. 1 every pool), flowers (share of pads), open (0 shut .. 1)
uniform vec4 uLilyRows; // the pad's ramp row, the petals', their tips', the heart's
uniform sampler2D uWave; // the stirred water's height (waveSimFrag)
uniform vec4 uWaveRect;
uniform vec4 uPushK;
float waveH(vec2 xz) {
  vec2 uv = (xz - uWaveRect.xy) / uWaveRect.zw;
  return any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) ? 0.0 : texture(uWave, uv).r;
}
out vec2 vUv;
flat out float vKind;
out float vTone;
out float vFog;
out vec3 vSky; // the sky's light on it (skyLit)
flat out vec2 vRows;
out float vMix;
void none() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = vec2(0.0); vKind = 0.0; vTone = 0.0; vFog = 0.0; vRows = vec2(0.0); vMix = 0.0; }
float lh(float x) { return fract(sin(x * 78.233 + 1.7) * 43758.5453); }
void main() {
  if (uMarsh.x <= 0.0) { none(); return; }
  vec2 r = uLilyTile.xy + mod(aPad.xy - uLilyTile.xy + 0.5 * uLilyTile.z, uLilyTile.z) - 0.5 * uLilyTile.z;
  float h = aPad.z;
  float ground = terrainAt(r).x;
  float deep = smoothstep(uMarsh.z - 0.05, uMarsh.z - 0.09, ground);
  float cut = fract(h * 5.77) * 0.7 + 0.05;
  if (deep <= cut || (position.z > 0.5 && aPad.w >= uLily.z)) { none(); return; } // dry land, or a petal of a pad not in flower
  float col = smoothstep(1.0 - uLily.y, 1.12 - uLily.y, vnoise(r * 0.13 + 9.1) * 0.75 + vnoise(r * 0.45 + 4.2) * 0.25);
  float far = 1.0 - smoothstep(uLilyTile.w, 1.0, length(r - uLilyTile.xy) / (0.5 * uLilyTile.z));
  float vis = deep * col * far;
  if (vis <= cut) { none(); return; }
  float part = position.z;
  float R = uLily.x * (0.6 + 0.7 * lh(h * 3.0)) * mix(0.7, 1.0, vis);
  float rot = lh(h * 5.0) * 6.2831853 + 0.25 * sin(uTime * 0.13 + h * 40.0);
  vec2 drift = uWindDir * 0.04 * sin(uTime * 0.31 + h * 23.0) + (vec2(lh(h * 7.0), lh(h * 8.0)) - 0.5) * 0.5;
  // the cursor pushes them aside as it parts the grass
  drift += pushAt(r).xy * uPushK.x * 0.14;
  // just over the water (each a hair apart, so overlapping pads don't flicker)
  vec3 c = vec3(r.x + drift.x, uMarsh.y + 0.004 + 0.002 * lh(h * 9.0), r.y + drift.y);
  c.y += waveH(c.xz); // they ride the stirred water
  vec4 dyn = dynAt(c.xz);
  float sun = mix(0.2, 1.0, dyn.g);
  vec3 p;
  vec2 dr = vec2(cos(rot), sin(rot));
  mat2 m = mat2(dr.x, dr.y, -dr.y, dr.x);
  vMix = 0.0;
  if (part < 0.5) {
    p = c + vec3((m * position.xy).x, 0.0, (m * position.xy).y) * R;
    vUv = position.xy;
    vKind = 0.0;
    vRows = vec2(uLilyRows.x);
    vTone = 0.3 + 0.22 * sun - (1.0 - dyn.g) * uLight.y * 0.6 + (lh(h * 11.0) - 0.5) * 0.12 - uRain.x * 0.05;
  } else {
    // the flower: beside the pad's heart, a little over the water
    vec3 fc = c + vec3((m * vec2(0.25, -0.2)).x, 0.012, (m * vec2(0.25, -0.2)).y) * vec3(R, 1.0, R);
    float open = uLily.w;
    if (part > 14.5) {
      p = fc + vec3(position.x, 0.0, position.y) * 0.014 + vec3(0.0, 0.016 * open, 0.0);
      vUv = position.xy;
      vKind = 2.0;
      vRows = vec2(uLilyRows.w);
      vTone = 0.55 + 0.3 * sun;
    } else {
      bool outer = part < 8.5;
      float i = outer ? part - 1.0 : part - 9.0;
      float a = rot + (outer ? i / 8.0 : (i + 0.5) / 6.0) * 6.2831853;
      vec2 dir = vec2(cos(a), sin(a));
      // open: the outer petals lie out, the inner ones cup; shut: all stand up together
      float e = outer ? mix(1.2, 0.3, open) : mix(1.35, 0.85, open);
      float L = outer ? 0.075 : 0.06;
      vec3 along = vec3(dir.x * cos(e), sin(e), dir.y * cos(e));
      vec3 across = vec3(-dir.y, 0.0, dir.x);
      p = fc + vec3(dir.x, 0.0, dir.y) * 0.008 + along * position.y * L + across * position.x * (outer ? 0.017 : 0.014);
      vUv = position.xy;
      vKind = 1.0;
      vRows = vec2(uLilyRows.y, uLilyRows.z);
      vMix = position.y * position.y * 0.7;
      vTone = 0.62 + 0.18 * position.y + 0.2 * sun * (outer ? 1.0 : 0.8);
    }
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  vSky = skyLit(vec3(0.0, 1.0, 0.0), dyn.g);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`
export const lilyFrag = /* glsl */ `
uniform sampler2D uLut;
uniform vec3 uBg;
uniform vec4 uSpK;
in vec2 vUv;
flat in float vKind;
in float vTone;
in float vFog;
in vec3 vSky;
flat in vec2 vRows;
in float vMix;
out vec4 o;
void main() {
  float t = vTone;
  if (vKind < 0.5) {
    // the pad: a disc with its notch (a wedge to its heart), veins out from the heart, a lighter rim
    float rr = length(vUv);
    if (rr > 1.0) discard;
    float ang = atan(vUv.y, vUv.x);
    if (abs(ang) < 0.2 && rr > 0.03) discard;
    t += pow(abs(cos(ang * 7.0)), 24.0) * smoothstep(0.15, 0.7, rr) * 0.06;
    t += smoothstep(0.8, 0.97, rr) * 0.08 - (1.0 - rr) * 0.05;
  } else if (vKind < 1.5) {
    // a petal: pointed at its tip, narrow at its base
    if (abs(vUv.x) > pow(sin(3.14159 * clamp(vUv.y, 0.0, 1.0) * 0.92 + 0.12), 0.9)) discard;
  } else {
    if (length(vUv) > 1.0) discard;
  }
  float x = clamp(t, 0.002, 0.998);
  vec3 c = texture(uLut, vec2(x, (vRows.x + 0.5) / uSpK.w)).rgb;
  if (vMix > 0.001) c = mix(c, texture(uLut, vec2(x, (vRows.y + 0.5) / uSpK.w)).rgb, vMix);
  o = vec4(mix(c * vSky, uBg, vFog), 1.0);
}
`

// ---- wildflowers ---------------------------------------------------------------------------------
// ref5's meadow: small white daisies, blue forget-me-nots, orange poppies, a few buttercups and pink
// campion, standing at the top of the grass. They come in drifts: a slow noise thins them (patchy sets
// how much) and leans each drift toward one kind, with strays of the others. A flower belongs to the
// plant it stands in: it blooms as that plant matures (55-90% of its grow time, a bud first), the mower
// takes it and it blooms again once the plant has regrown, and a sowing cuts it with the old plant.
// Clover carries its own flowers, so none stand in it. Colour comes from the petal rows (species.js
// ACCENTS: a hue of their own, the live ramp's lightness), so sun, shade and the hour reach them.
export const flowerVert = NOISE + TERRAIN + FIELDS + /* glsl */ `
in vec4 aFlower; // root xz on the tile, rank (0..1, thinned into drifts), the flower's own pick
in vec4 aJit;    // size, height, turn, lean
uniform float uTime;
uniform vec4 uBlade, uBlade2, uPushK, uShade, uTile;
uniform vec4 uFlower;    // share kept at the densest, size x, height x, patchy (0 even .. 1 drifts)
uniform vec4 uPetalRows; // ramp rows: white, blue, orange, pink
uniform float uGoldRow;
out vec2 vUv;
out float vTone;
out float vFog;
out vec3 vSky; // the sky's light on it (skyLit)
out float vOpen;
flat out vec4 vKind; // kind (0 daisy, 1 forget-me-not, 2 poppy, 3 campion, 4 buttercup), petal row, eye
                     // row (the stem: its plant's row), 1 head / 0 stem
void none() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; vOpen = 0.0; vUv = vec2(0.0); vKind = vec4(0.0); }
// each drift leans to one kind; a third of flowers are strays of any kind
// (shares: daisy 45%, forget-me-not 22%, poppy 15%, buttercup 10%, campion 8%)
float kindAt(vec2 xz, float pick) {
  float u = fract(tfbm(xz * 0.21 + vec2(51.0, 7.0)) * 3.1 + tfbm(xz * 0.47 + vec2(3.0, 77.0)) * 0.7);
  if (pick < 0.33) u = fract(pick * 3.37 + 0.13);
  return u < 0.45 ? 0.0 : u < 0.67 ? 1.0 : u < 0.82 ? 2.0 : u < 0.92 ? 4.0 : 3.0;
}
void main() {
  vec2 r = uTile.xy + mod(aFlower.xy - uTile.xy + 0.5 * uTile.z, uTile.z) - 0.5 * uTile.z;
  float rnd = fract(aFlower.w * 13.7 + 0.31);
  float vis = smoothstep(rnd * 0.7, rnd * 0.7 + 0.3, nearZone(r));
  float keep = keepAt(r);
  vis *= 1.0 - smoothstep(keep - 0.1, keep, fract(aFlower.w * 31.7 + 0.53) * 0.92);
  if (vis <= 0.001) { none(); return; }
  // drifts: dense where the slow noise is high, sparse between
  float drift = smoothstep(0.36, 0.66, tfbm(r * 0.33 + vec2(17.0, 31.0)));
  float share = uFlower.x * mix(1.0 - uFlower.w * 0.85, 1.0 + uFlower.w * 1.6, drift);
  if (aFlower.z > share) { none(); return; }

  Plant pl = plantAt(r);
  vec4 s4 = spRow(pl.id, 4);
  if (abs(s4.z - 3.0) < 0.5) { none(); return; } // clover flowers on its own
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s2 = spRow(pl.id, 2);
  vec3 mw = mowAt(r, s1.x * (1.0 - s1.y));
  float e = min(pl.age / s1.x, s1.y + (1.0 - s1.y) * mw.x);
  float bloom = smoothstep(0.55, 0.72, e) * (1.0 - pl.cut) * (1.0 - pl.wither);
  if (bloom < 0.01) { none(); return; }
  float open = smoothstep(0.7, 0.9, e);

  float kind = kindAt(r, aFlower.w);
  vec3 litAt;
  vec4 ter = rootAt(r, litAt);
  vec4 rk = rockField(r);
  if (inPool(ter.x, 0.5) || rk.r > 0.57) { none(); return; } // (none in the water, nor under a rock)
  vec4 dyn = dynAt(litAt.xy);
  dyn.g = max(dyn.g, litAt.z);
  dyn.g *= 1.0 - 0.62 * rk.g;
  vec4 pf = paintAt(r);
  if (thrives(pf.a, aFlower.w) < 0.6) { none(); return; }
  float H = uBlade.x * s0.x * (0.66 + 0.42 * aJit.y) * uFlower.z * bloom * mix(0.6, 1.0, vis);
  // head radius (m): a daisy is the biggest, a forget-me-not the smallest
  float R = (kind < 0.5 ? 0.042 : kind < 1.5 ? 0.027 : kind < 2.5 ? 0.04 : kind < 3.5 ? 0.031 : 0.03)
    * (0.8 + 0.4 * aJit.x) * uFlower.y * mix(0.4, 1.0, open) * mix(0.5, 1.0, vis) * inversesqrt(keep);

  // a stem is whippy: the wind and the cursor carry the head, and each leans a little its own way
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 2.8 + along * 1.6 + aJit.z * 6.2831853);
  vec2 own = vec2(cos(aJit.z * 6.2831853), sin(aJit.z * 6.2831853));
  vec2 lean = uWindDir * uWind.x * s1.w * (0.2 + 0.9 * dyn.r + 1.3 * uWind.y * flutter) + own * 0.16 * aJit.w;
  lean += pushAt(r).xy * uPushK.x * 0.9;
  if (rk.r > 0.1) lean = rockLean(lean, r, 0.6 - rk.r, H);
  float l = length(lean);
  if (l > 1.0) lean /= l;
  float l2 = dot(lean, lean);

  vec3 base = vec3(r.x, ter.x, r.y);
  vec3 top = base + vec3(lean.x * H * 0.85, H * (1.0 - 0.35 * l2), lean.y * H * 0.85);
  vec2 cd = camDirXZ(r);
  vec3 p;
  float head = position.z;
  if (head < 0.5) {
    float t = position.y, bt = pow(t, 1.6);
    p = base + vec3(lean.x * H * 0.85 * bt, H * t * (1.0 - 0.35 * l2 * t), lean.y * H * 0.85 * bt);
    p.xz += vec2(-cd.y, cd.x) * position.x * 0.0045 * inversesqrt(keep);
    vUv = position.xy;
  } else {
    // the face turns to the camera, squashed a little (it looks up at the sky, seen from above)
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    p = top + right * position.x * R + up * position.y * R * 0.8;
    float a = aJit.z * 6.2831853;
    vUv = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
  }

  // light: the flower stands in the open, so its petals are lighter than the grass around it and keep
  // some sky light in the shade
  float tone = baseTone(pf.r, ter.yzw, dyn) + rayLift(top, dyn);
  float camDist = length(top - uCamPos);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist)) + 0.6 * uGrassK.x * grassShade(r, p.y - ter.x, uBlade.x * s0.x, dyn);
  float petal = kind < 0.5 ? uPetalRows.x : kind < 1.5 ? uPetalRows.y : kind < 2.5 ? uPetalRows.z : kind < 3.5 ? uPetalRows.w : uGoldRow;
  float eye = kind > 2.5 && kind < 3.5 ? uPetalRows.x : kind > 1.5 && kind < 2.5 ? uPetalRows.z : uGoldRow;
  if (head > 0.5) {
    vTone = tone + uLight.z + 0.15 + 0.14 * (1.0 - dyn.g);
    vKind = vec4(kind, petal, eye, 1.0);
  } else {
    vTone = tone - 0.04 + position.y * uLight.z;
    vKind = vec4(kind, petal, s2.x, 0.0);
  }
  vOpen = open;

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  vSky = skyLit(normalize(ter.yzw), dyn.g);
  flyLight(vTone, vSky, p.xz, p.y - ter.x, head > 0.5 ? 0.8 : mix(0.3, 1.0, position.y));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`
export const flowerFrag = /* glsl */ `
uniform sampler2D uLut;
uniform vec3 uBg;
uniform vec4 uSpK;
in vec2 vUv;
in float vTone;
in float vFog;
in vec3 vSky;
in float vOpen;
flat in vec4 vKind;
out vec4 o;
vec3 ramp(float row, float t) { return texture(uLut, vec2(clamp(t, 0.002, 0.998), (row + 0.5) / uSpK.w)).rgb; }
void main() {
  if (vKind.w < 0.5) { o = vec4(mix(ramp(vKind.z, vTone) * vSky, uBg, vFog), 1.0); return; }
  float k = vKind.x;
  float r = length(vUv), a = atan(vUv.y, vUv.x);
  // n petals around the eye: how deep the gaps between them cut, and how round each petal is
  float n = k < 0.5 ? 13.0 : k < 2.5 && k > 1.5 ? 6.0 : 5.0;
  float lobe = abs(cos(a * n * 0.5));
  float notch = k < 0.5 ? 0.55 : k < 1.5 ? 0.22 : k < 2.5 ? 0.14 : k < 3.5 ? 0.4 : 0.18;
  float rp = 1.0 - notch * (1.0 - pow(lobe, k < 0.5 ? 0.7 : 0.45));
  rp *= mix(0.5, 1.0, vOpen); // a bud: small and round, the petals spread as it opens
  float aa = fwidth(r) * 1.2 + 0.015;
  float alpha = 1.0 - smoothstep(rp - aa, rp, r);
  if (alpha < 0.01) discard;
  float eyeR = (k < 0.5 ? 0.3 : k < 1.5 ? 0.25 : k < 2.5 ? 0.3 : k < 3.5 ? 0.16 : 0.3) * mix(1.5, 1.0, vOpen);
  float eye = 1.0 - smoothstep(eyeR - aa, eyeR + aa * 0.5, r);
  // the cup darkens toward the eye, the upper petals (facing the light) a touch lighter, and a fine
  // darker line between petals so they read as petals at a glance
  float t = vTone - 0.12 * (1.0 - smoothstep(0.0, rp, r)) + 0.05 * vUv.y;
  t -= 0.09 * (1.0 - lobe) * smoothstep(0.35, 0.85, r / rp);
  vec3 c = ramp(vKind.y, t);
  // eyes: gold (a poppy's dark, deep in its own orange)
  float et = vTone - (k > 1.5 && k < 2.5 ? 0.6 : 0.06) - 0.12 * r / eyeR;
  c = mix(c, ramp(vKind.z, et), eye);
  o = vec4(mix(c * vSky, uBg, vFog), alpha);
}
`

// ---- cuttings (clippings.js) -------------------------------------------------------------------------------
// Each is one strip, placed and turned on the CPU and shaped here: cut out to its kind's outline (cut.js), folded along
// its midrib, curled along its length and twisted. As it is cut it is still that part of the standing blade, with its
// width, taper and tones; over the next fifth of a second it takes its own shape, and the light its own way: its two
// halves are two clear tones, one side of the fold to the sun and the other turned from it, which change as it turns.
// Lying, it wilts: closes, curls up, dries and sinks into the stubble, and is gone (by the world's clock, so what lies
// about costs nothing on the CPU).
// position.x: -1..1 across it, y: 0 the end it was cut at .. 1 its tip, z: which half (the midrib is there twice)
export const clipVert = FIELDS + /* glsl */ `
in vec4 iA; // where it is, and when it came down (the world's clock; -1 in the air, -2 there is none)
in vec4 iB; // which way it points (yaw), how steeply up (pitch), how far it has rolled about its length, how far it has taken its own shape (0..1)
in vec4 iC; // how far folded, how far curled (radians), what it is on (ON in clippings.js), when it is gone
in vec4 iD; // length, width, twist, a blade's taper (0: its kind's own outline)
in vec4 iE; // the part of the plant it was (from, to: 0 the root .. 1 the tip), its kind, its own touch lighter or darker
in vec4 iF; // its ramp row, the one it mixes toward, how far, its seed
uniform sampler2D uKinds; // the kinds of piece (cut.js, kindTable), three texels each: late, base, soon, jag; slant, round, hinge, gloss; lift, tip
uniform sampler2D uWave; // the stirred water's height (waveSimFrag)
uniform vec4 uWaveRect;
uniform vec4 uBlade; // height, width, fan, taper
uniform vec4 uShade; // deep-blade amount, skew, near shade, near distance
uniform vec2 uMagRow; // the magma's row of the ramp
#ifdef EMBERLIT
out float vGlow;
#endif
out float vTone;
out float vFog;
out vec3 vSky; // the sky's light on it (skyLit)
flat out vec2 vRows;
out float vMix;
out float vSnow;     // how much of it lies under the snow or the sand (mixed toward its ramp)
out float vSnowTone; // the snow's (the sand's) tone there
const float ROWS = 6.0, GONE = 1.4;
void none() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; vRows = vec2(0.0); vMix = 0.0; vSnow = 0.0; vSnowTone = 0.0; vSky = vec3(1.0); }
void main() {
#ifdef EMBERLIT
  vGlow = 0.0;
#endif
  if (iA.w < -1.5) { none(); return; }
  int kind = int(iE.z + 0.5) * 3;
  vec4 k0 = texelFetch(uKinds, ivec2(kind, 0), 0), k1 = texelFetch(uKinds, ivec2(kind + 1, 0), 0), k2 = texelFetch(uKinds, ivec2(kind + 2, 0), 0);
  bool lies = iA.w >= 0.0, turf = iC.z > 0.5 && iC.z < 1.5, afloat = iC.z > 2.5 && iC.z < 3.5, cover = iC.z > 4.5 && iC.z < 5.5, burns = iC.z > 5.5 && lies, leaf = k1.y < 0.5;
  float open = iB.w;
  float life = lies ? clamp((uNow - iA.w) / max(iC.w - iA.w, 0.1), 0.0, 1.0) : 0.0; // how far through its time down there
  float gone = lies ? smoothstep(0.0, 1.0, 1.0 - (iC.w - uNow) / GONE) : 0.0;
  float wilt = leaf ? life * (turf ? 1.0 : 0.35) : 0.0;

  // its outline
  float u = position.y, x = position.x, t = mix(iE.x, iE.y, u), rest = 1.0 - iE.x;
  float tip = iD.w > 0.0 ? 0.62 * pow((1.0 - iE.y) / rest, iD.w) : k2.y; // (where it was cut through higher up, it draws in there too)
  float w = (1.0 - (1.0 - tip) * pow(u, k0.x)) * (1.0 - (1.0 - k0.y) * pow(1.0 - u, k0.z));
  if (iD.w > 0.0 && open < 1.0) w = mix(pow(max(1.0 - t, 0.0) / rest, iD.w), w, open);
  if (k1.y > 1.5) w = sqrt(max(4.0 * u * (1.0 - u), 0.0)); // (a ball)
  w *= 1.0 - k0.w * mod(floor(u * ROWS + 0.5), 2.0);
  float len = iD.x * (1.0 - 0.3 * gone), hw = 0.5 * iD.y * w * (1.0 - gone);

  // the way it lies: its length A, the side S and the face N it has rolled round to
  float sy = sin(iB.x), cy = cos(iB.x), sp = sin(iB.y), cp = cos(iB.y), sr = sin(iB.z), cr = cos(iB.z);
  vec3 A = vec3(cp * sy, sp, cp * cy), S0 = vec3(cy, 0.0, -sy), N0 = cross(A, S0);
  vec3 S = S0 * cr + N0 * sr, N = N0 * cr - S0 * sr;
#ifdef CAST
  vec3 V = uSunDir;
#else
  vec3 V = normalize(uCamPos - iA.xyz);
#endif
  vec3 p, n;
  if (k1.y > 1.5) {
    // a ball: a disc that faces the eye, in two clear tones as the heads on their stalks are: its light, and round the
    // far side from the sun a crescent in its shade
    vec3 R = uSunDir - V * dot(uSunDir, V);
    R = normalize(length(R) > 0.05 ? R : cross(V, vec3(0.0, 1.0, 0.0)) + vec3(1e-4)); // (toward the sun, as it is seen)
    p = iA.xyz + cross(V, R) * (u - 0.5) * len + R * (abs(x) < 0.5 ? -0.45 : x) * hw;
    n = normalize(V * 0.7 + R * position.z);
  } else {
    // its midrib: an arc
    float c = iC.y * open * (1.0 + 0.6 * wilt), th = c * (u - k1.z);
    float al = u - k1.z, ri = 0.0;
    if (abs(c) > 0.01) { al = sin(th) / c; ri = (cos(th) - 1.0) / c; }
    vec3 D = A * cos(th) - N * sin(th), M = N * cos(th) + A * sin(th);
    p = iA.xyz + (A * al + N * (ri + c * 0.04)) * len;
    if (leaf) {
      // and its halves, each turned up from there by the fold
      float tw = iD.z * open * (u - 0.5), f = mix(iC.x * open, 1.36, 0.5 * wilt);
      vec3 Q = S * cos(tw) + M * sin(tw), K = M * cos(tw) - S * sin(tw);
      p += (Q * (position.z * cos(f)) + K * sin(f)) * abs(x) * hw;
      n = K * cos(f) - Q * (position.z * sin(f));
    } else {
      // (a stalk or a spike: as wide from every side)
      vec3 Q = normalize(cross(D, V) + vec3(1e-5, 0.0, 0.0));
      p += Q * x * hw;
      n = normalize(cross(Q, D) + Q * position.z * 0.7);
    }
    // cut through askew
    p += D * x * hw * k1.x * open * (iF.w > 0.5 ? 1.0 : -1.0) * (pow(1.0 - u, 4.0) + (iE.y < 0.999 ? pow(u, 4.0) : 0.0));
  }

  vec2 xz = iA.xz;
  vec4 ter = terrainAt(xz);
  float dip = 0.0;
  // over a mown path through snow it comes down into its trench. Its sides are too steep to lie on: it slides to their
  // foot, and lies as the ground there does
  float low = uSnowC.w > 0.0 ? 1.0 - smoothstep(0.03, 0.4, iA.y - ter.x) : 0.0;
  if (low > 0.0) {
    vec2 off = p.xz - iA.xz;
    if (snowDip(xz) > 0.003) {
      const vec2 E = vec2(0.09, 0.0);
      vec2 g = vec2(snowDip(xz + E.xy) - snowDip(xz - E.xy), snowDip(xz + E.yx) - snowDip(xz - E.yx)) / (2.0 * E.x);
      float s = length(g);
      xz += g / max(s, 1e-4) * 0.24 * smoothstep(0.12, 0.6, s) * low;
    }
    float y = floorAt(xz), m = 0.35 * length(off);
    p.xz = xz + off;
    p.y += (y - ter.x + clamp(floorAt(p.xz) - y, -m, m)) * low;
    dip = (ter.x - y) * low;
  }
  float buried = cover ? smoothstep(0.45, 1.0, life) : 0.0; // (snowed over, or the wind has blown sand over it)
  p.y -= 0.02 * buried + (turf ? 0.03 * smoothstep(0.3, 1.0, life) : 0.0) + (afloat ? 0.1 : 0.02) * gone * gone;
  if (afloat) {
    vec2 uv = (xz - uWaveRect.xy) / uWaveRect.zw;
    if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) p.y += texture(uWave, uv).r;
  }
#ifdef CAST
  gl_Position = castPos(p, ter, dip); // (its shadow has no colour)
}
#else

  vec4 dyn = dynAt(xz), rk = rockField(xz);
  dyn.g *= 1.0 - 0.62 * rk.g * (1.0 - smoothstep(0.5, 0.62, rk.r)); // (a rock's shade is beside it, not on top of it)
  vec4 pf = paintAt(xz);
  float sun = mix(0.2, 1.0, dyn.g), high = p.y + dip - ter.x; // (how high over the ground this point is)
  if (afloat) ter.yzw = vec3(0.0, 1.0, 0.0); // (it lies as the water does, not as its bed)
  // the tone it had in the plant (as bladeVert), its lower part out of the dark of the sward as it comes free
  float near = uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(iA.xyz - uCamPos)));
  float base = baseTone(pf.r, ter.yzw, dyn) + iE.w - near - 0.5 * uShade.x / (uShade.y + 1.0), tone = base;
  tone += sheenAt(pf, dyn, camDirXZ(xz)) * (0.35 + 0.65 * t) * sun * (1.0 - 0.25 * open);
  tone += t * uLight.z * mix(0.5, 1.0, dyn.g) + t * dyn.r * uLight2.x * sun - (1.0 - t) * (1.0 - t) * uLight.w * mix(1.0, 0.3, open);
  // and as it faces the light: a side turned to the sun light, one turned from it in its own shade, but for the sun that
  // comes through the leaf; a glint off it as it turns; in the sky's light alone, by how far it looks up
  if (dot(n, V) < 0.0) n = -n;
  float d = dot(n, uSunDir), face = max(d, 0.0) + (leaf ? 0.45 : 0.1) * max(-d, 0.0);
  float glint = pow(max(dot(reflect(-uSunDir, n), V), 0.0), 9.0) * step(0.0, d);
  tone += open * (((face - 0.44) * 0.3 + k1.w * 0.16 * glint) * sun * uKey.x + (n.y - 0.6) * 0.1 * (1.0 - 0.6 * sun * uKey.x) + k2.x);
  // the shade it lies in: as the grass standing here has it, and darker the farther down among that it is
  float tall = uGrassK.x > 0.0 ? grassShAt(xz).g : 0.0, sunk = tall > 0.12 ? 1.0 - clamp(high / tall, 0.0, 1.0) : 0.0;
  float gsh = grassShade(xz, max(high, 0.0), tall, dyn), csh = castOver(p.xz, high, ter.yzw) * mix(0.3, 1.0, dyn.g);
  if (afloat) { gsh *= 0.4; csh *= 0.4; sunk = 0.0; } // (out on the water the open sky lights it)
  tone -= uGrassK.x * gsh + uCastK.y * csh + sunk * sunk * uLight.w * 0.6;
  if (turf) tone -= 0.17 * (1.0 - smoothstep(0.0, 0.09, high)); // (down among the stubble)
  tone -= 0.05 * wilt + uRain.x * 0.09 + (afloat ? 0.05 : 0.0);
  float rl = rayLift(iA.xyz, dyn);
  tone += rl;
  // (never a white chip, nor a black one: however many of these come together, it goes no darker than the sward's own deepest strokes)
  float drop = base + rl - tone;
  if (drop > 0.0) tone = base + rl - 0.34 * (1.0 - exp(-drop / 0.34));
  vTone = tone - 0.6 * max(tone - 0.8, 0.0);
  vRows = iF.xy;
  vMix = max(k1.y > 1.5 && position.z < 0.0 ? min(1.0, iF.z * 2.5) : iF.z, 0.45 * wilt); // (a clover's head is browned on its under side)
  vSnow = buried * 0.92;
  vSnowTone = cover ? coverTone(xz, ter.yzw, dyn, pf) - 0.5 * near + rl : 0.0;
  vFog = fogAt(p);
  vSky = skyLit(normalize(ter.yzw + (afloat ? 0.3 : 0.7) * n * open), dyn.g * (1.0 - 0.6 * max(gsh, csh)));
  flyLight(vTone, vSky, p.xz, max(high, 0.0), 1.0 - 0.7 * sunk);
#ifdef EMBERLIT
  if (burns) { // (down on the magma: it chars, flares from its ends in, and is gone)
    float b = uNow - iA.w, k = smoothstep(0.0, 0.18, b), ends = abs(u - 0.5) * 2.0;
    float flare = smoothstep(0.08, 0.3, b + 0.12 * ends) * (1.0 - smoothstep(0.65, 1.3, b));
    vRows.y = uMagRow.x;
    vMix = k;
    vTone = mix(vTone, 0.1 + (0.62 + 0.1 * ends) * flare, k);
    vSky = mix(vSky, vec3(1.0), k);
    vGlow = k * flare;
  }
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
#endif
`

// colour from the ramp
// (laid down along the light: castPos. Drawn so that the higher of two stays)
export const castFrag = /* glsl */ `
in float vCast;
out vec4 o;
void main() {
  if (vCast < 0.0) discard; // (what is under the sand or the snow)
  o = vec4(1.0, vCast / 2.0, 0.0, 1.0);
}
`
export const toneFrag = /* glsl */ `
uniform sampler2D uLut;
uniform vec3 uBg;
uniform vec4 uSpK; // w: rows in the ramp texture
uniform vec4 uSnowC; // y: the snow's row
uniform vec4 uDamp;  // (as in the ground's: how wet the rain has left the Dunes' sand)
#ifdef EMBERLIT
in float vGlow; // how much of it glows of itself (on the Volcano, where the scene's alpha is 1 less that)
#endif
in float vTone;
in float vFog;
in vec3 vSky;
flat in vec2 vRows; // the species' row and the one it mixes toward by vMix (a head, withering)
in float vMix;
in float vSnow;     // how much of it is snow, and the snow's tone there
in float vSnowTone;
out vec4 o;
void main() {
  float x = clamp(vTone, 0.002, 0.998);
  vec3 c = texture(uLut, vec2(x, (vRows.x + 0.5) / uSpK.w)).rgb;
  if (vMix > 0.001) c = mix(c, texture(uLut, vec2(x, (vRows.y + 0.5) / uSpK.w)).rgb, vMix);
  if (vSnow > 0.001) {
    vec3 s = texture(uLut, vec2(clamp(vSnowTone, 0.002, 0.998), (uSnowC.y + 0.5) / uSpK.w)).rgb;
    // (its foot is the colour of the wet sand it stands in)
    if (uDamp.x > 0.0) s = mix(s, mix(s, vec3(dot(s, vec3(0.3, 0.55, 0.15))), 0.2) * vec3(0.66, 0.635, 0.61), min(uDamp.x * 1.5, 1.0) * min(uDamp.y * 2.0, 1.0));
    c = mix(c, s, min(vSnow, 1.0));
  }
  o = vec4(mix(c * vSky, uBg, vFog), 1.0);
#ifdef EMBERLIT
  o.a = 1.0 - clamp(vGlow, 0.0, 1.0) * (1.0 - vFog);
#endif
}
`

// ---- godray probe: the canopy's visible tone on a coarse grid around the focus ----------------------
// Read back on the CPU when a beam needs a new spot, so beams land on the light grass (ramp steps 6-7).
// r = tone now (the ramp's 0..1, blade tips' sheen and light included), g = cloud light,
// b = the lasting tone: the same in full sun with average wind, so spots are picked by the paint and
// the land, not by a passing gust.
export const rayProbeFrag = FIELDS + /* glsl */ `
uniform vec4 uProbeRect;
float canopyTone(vec4 pf, vec4 ter, vec4 dyn, vec2 xz, float t) {
  float sun = mix(0.2, 1.0, dyn.g);
  float tone = baseTone(pf.r, ter.yzw, dyn) + sheenAt(pf, dyn, camDirXZ(xz)) * (0.35 + 0.65 * t) * sun;
  return tone + t * uLight.z * mix(0.5, 1.0, dyn.g) + t * dyn.r * uLight2.x * sun;
}
in vec2 vUv;
out vec4 o;
void main() {
  vec2 xz = uProbeRect.xy + vUv * uProbeRect.zw;
  vec4 ter = terrainAt(xz);
  vec4 dyn = dynAt(xz);
  vec4 pf = paintAt(xz);
  float t = 0.75; // upper blade: what the eye reads as the field's colour
  vec4 calm = vec4(0.3, 1.0, 0.0, 1.0);
  float tone = canopyTone(pf, ter, dyn, xz, t);
  o = vec4(tone, dyn.g, canopyTone(pf, ter, calm, xz, t), 1.0);
}
`

// ---- the shadows the grass throws -----------------------------------------------------------------
// Two passes a frame over a window round the near blades. The first draws how tall the grass stands there (r, m): its
// tufts, where the blades have them (uTops: clumpTops), as cut, sown or pressed down as they are.
export const grassTopFrag = NOISE + FIELDS + /* glsl */ `
uniform sampler2D uTops;
uniform float uTopTile; // the tile's size (m)
uniform vec4 uBlade, uBlade2, uPushK;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 p = uGrassShRect.xy + vUv * uGrassShRect.zw;
  Plant pl = plantAt(p);
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s3 = spRow(pl.id, 3);
  float grow = mowAt(p, s1.x * (1.0 - s1.y)).x * (1.0 - pl.cut);
  float h = uBlade.x * s0.x * mix(uMowP.x / s0.x, 1.0, grow);
  // (the wind leans the tufts over, so in a gust their shadows go with them: these are the tops over p now, not its roots)
  vec2 q = p - uWindDir * uWind.x * s1.w * (0.2 + 0.9 * dynAt(p).r) * h * 0.8;
  h *= 1.0 + (texture(uTops, q / uTopTile).r - 0.5) * 2.0 * uBlade2.y * s3.x;
  h *= 1.0 + s3.z * (vnoise(q * 1.1) - 0.5) * 2.0 + uGrassK.z * tuftRise(q);
  h *= smoothstep(0.05, 0.75, pl.age / s1.x) * (1.0 - mix(0.55, 1.0, pl.cut) * pl.wither);
  vec2 lean = pushAt(p).xy * uPushK.x;
  h *= 1.0 - smoothstep(0.0, 1.3, dot(lean, lean));
  float rd = 0.6 - rockField(p).r;
  h *= smoothstep(0.0, 0.04, rd) * (1.0 - 0.42 * (1.0 - smoothstep(0.03, 0.42, rd)));
  if (uMarsh.x > 0.0) { float low = terrainAt(p).x; if (low > uUnder) h *= smoothstep(uMarsh.z - 0.03, uMarsh.z + 0.06, low); }
  if (uStony.x > 0.0) { float a = paintAt(p).a, th = thrives(a, 0.5); h *= th * mix(uStony.y, 1.0, th * smoothstep(0.1, 0.9, a)); } // (thin and short where the ground is poor: bladeVert)
  o = vec4(h, 0.0, 0.0, 1.0);
}
`
// The second walks from each spot toward the sun over those tops, and keeps how high above the ground the shadow of
// the tallest thing on the way passes. Whatever stands there compares its own height with that (grassShade). The steps
// lengthen, and read the tops that much softer, so a shadow softens as it falls further
export const grassShadeFrag = FIELDS + /* glsl */ `
uniform sampler2D uTop;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 p = uGrassShRect.xy + vUv * uGrassShRect.zw;
  vec2 s = normalize(uSunDir.xz + vec2(1e-5));
  vec3 n = terrainAt(p).yzw;
  // (over the lie of the land: on a slope turned from the sun they fall further)
  float tanEl = max(uSunDir.y / max(length(uSunDir.xz), 1e-3) + dot(n.xz, s) / max(n.y, 0.2), 0.14);
  float own = textureLod(uTop, vUv, 0.0).r, S = 0.0, px = uGrassShRect.z / float(textureSize(uTop, 0).x);
  float far = min(0.85 / tanEl, 3.2);
  const float N = 14.0;
  int steps = LOOP_N(uTop, 14);
  for (int i = 0; i < steps; i++) {
    float u = (float(i) + 0.5) / N, t = 0.02 + far * u * (0.3 + 0.7 * u);
    float lod = max(log2(far / N * (0.3 + 1.4 * u) / px) - 0.5, 0.0);
    S = max(S, textureLod(uTop, vUv + s * t / uGrassShRect.zw, lod).r - t * tanEl);
  }
  o = vec4(S, own, 0.0, 1.0);
}
`

// ---- the ground: a grid that follows the focus, shaded per pixel ------------------------------------
export const groundVert = FIELDS + /* glsl */ `
uniform vec2 uGroundOrigin;
uniform float uGroundR;
#ifdef LOWER
in vec4 aRim; // how far off the turf's end is (m, less than 0: past it), how high it lies over the water of its nearest pool (m), how open (cascade.js)
uniform sampler2D uValeN; // where the sun reaches (valley.js)
uniform vec4 uValeD;
out vec4 vRim; // the same; and how much sun
#endif
out vec2 vXZ;
out vec3 vN;
out vec3 vWP;
void main() {
  vec2 xz = position.xz * uGroundR + uGroundOrigin;
  vec4 ter = terrainAt(xz);
  vec4 wp = vec4(xz.x, ter.x, xz.y, 1.0);
  vXZ = xz;
  vN = ter.yzw;
#ifdef LOWER
  wp.xyz = position;
  vXZ = position.xz;
  vRim = vec4(aRim.xyz, textureLod(uValeN, (position.xz - uValeD.zw) / (2.0 * uValeD.y) + 0.5, 0.0).r);
  vN = normal;
#elif defined(RIM)
  // (on to its rim and past it, as if it did not end: groundFrag cuts it off where the rock under it does. cliff.js)
  vec4 rp = rimPlan(xz);
  if (rp.a < 3.2) { wp.y = rp.b; vN = normalize(vec3(rp.b - rimPlan(xz + vec2(0.3, 0.0)).b, 0.3, rp.b - rimPlan(xz + vec2(0.0, 0.3)).b)); }
#endif
  vWP = wp.xyz;
  vec4 vp = viewMatrix * wp;
  gl_Position = projectionMatrix * vp;
}
`
// ---- the valley a headland looks down on (valley.js): worked out into three small pictures, then drawn out of them -----------
const VALE = /* glsl */ `
uniform vec4 uValeD;        // how deep its floor lies (m), how far its pictures reach each way (m), about where (x, z)
uniform highp sampler2D uValeL; // how high it lies (m), which way it faces (x, z), how high what stands there reaches (the headland, a great rock)
uniform sampler2D uValeS;   // how much of it is rock, its tone, how much is ice, how much sky it sees
uniform sampler2D uValeN;   // where the sun reaches
uniform vec4 uStack[24];    // the great rocks out there: x, z, how far across (m), how high their feet lie
vec2 valeUv(vec2 p) { return (p - uValeD.zw) / (2.0 * uValeD.y) + 0.5; }
`
export const valeLandFrag = FIELDS + TNOISE + VALE + /* glsl */ `
in vec2 vUv;
out vec4 o;
// how far off the headland's own mass, that runs back into the mountains behind it (m)
float valeOff(vec2 p) { return max(length(p - vec2(clamp(p.x, 0.0, 60.0), 0.0)) - 9.0, 0.0); }
// how far past the river's middle, over how far the river is off (m)
vec2 valeRiver(vec2 p) { float D = valeOff(p), m = 108.0 + 46.0 * (tfbm(p * 0.0085 + vec2(3.0, 11.0)) - 0.5) + 9.0 * (tnoise(p * 0.03 + 5.0) - 0.5); return vec2(D - m, m); }
// its lie, before anything has run down it: the headland's foot, the valley's floor, the mountains across it
float valeBase(vec2 p) {
  float D = valeOff(p);
  vec2 R = valeRiver(p);
  float k = max(1.0 - D / 84.0, 0.0), roll = tfbm(p * 0.011 + 21.0) - 0.5;
  // (the mountains come down to it in spurs, with side valleys between them)
  float spur = 1.0 - abs(2.0 * tnoise(p * 0.0135 + 41.0) - 1.0), e = max(R.x - 40.0 + 34.0 * spur, 0.0), far = 1.0 - exp(-e / 84.0);
  spur = spur * spur * (3.0 - 2.0 * spur);
  float up = (uValeD.x - 25.0) * pow(k, 1.35) + (uValeD.x + 10.0) * far * (0.6 + 0.85 * spur) + 26.0 * roll * smoothstep(0.0, 40.0, e) + 20.0 * roll * smoothstep(8.0, 30.0, D) * smoothstep(-20.0, -50.0, R.x) + 2.4 * (tnoise(p * 0.045) - 0.5);
  return -uValeD.x + up * smoothstep(3.0, 20.0, abs(R.x));
}
vec2 hash2(vec2 c) { return vec2(ihash(ivec2(c)), ihash(ivec2(c) + ivec2(37, 91))); }
// furrows that run the way of d (their number to a unit is its length): waves laid over each other, a patch to a cell. Gives how high, and how it slopes
vec3 furrow(vec2 p, vec2 d) {
  vec2 i = floor(p), f = p - i;
  vec4 s = vec4(0.0);
  int n = LOOP_N(uSandN, 16);
  for (int k = 0; k < n; k++) {
    vec2 c = vec2(k & 3, k >> 2) - 1.0, at = f - c - 0.1 - 0.8 * hash2(i + c);
    float w = exp(-2.2 * dot(at, at)), a = 6.2832 * dot(at, d);
    s += w * vec4(cos(a), -sin(a) * d * 6.2832, 1.0);
  }
  return s.xyz / max(s.w, 1e-4);
}
float valeH(vec2 p) {
  const float E = 3.0;
  float h = valeBase(p);
  vec2 g = vec2(valeBase(p + vec2(E, 0.0)) - valeBase(p - vec2(E, 0.0)), valeBase(p + vec2(0.0, E)) - valeBase(p - vec2(0.0, E))) / (2.0 * E);
  // (what runs down cuts gullies, the lesser into the sides of the greater: each lot goes by the slope the ones before have left)
  float size = 46.0, sum = 0.0, much = 0.125;
  int n = LOOP_N(uSandN, 5);
  for (int k = 0; k < n; k++) {
    float steep = length(g), hold = smoothstep(0.08, 0.6, steep);
    vec2 across = vec2(-g.y, g.x) / max(steep, 1e-3) * min(steep * 1.6, 1.0);
    vec3 f = furrow(p / size + float(k) * 7.3, across);
    // (sharp above, broad below)
    float high = f.x * 0.5 + 0.5;
    sum += much * size * hold * (high - 0.55) * (1.0 + 0.35 * high);
    g += much * hold * 0.6 * f.yz;
    size *= 0.5;
    much *= 0.92;
  }
  h += sum;
  // the heaps the great rocks stand on: what has come down off them
  n = LOOP_N(uSandN, 24);
  for (int k = 0; k < n; k++) {
    vec4 S = uStack[k];
    if (S.w < -500.0) continue;
    float d = length(p - S.xy) - 0.8 * S.z, heap = S.w + 5.0 - 0.72 * max(d, 0.0) - 0.004 * max(d, 0.0) * d + 1.6 * (tnoise(p * 0.22) - 0.5), q = max(6.0 - abs(h - heap), 0.0) / 6.0;
    h = max(h, heap) + 1.5 * q * q;
  }
  return h;
}
void main() {
  vec2 p = (vUv - 0.5) * 2.0 * uValeD.y;
  float h = 0.0, hx = 0.0, hz = 0.0, E = 0.8;
  int n = LOOP_N(uSandN, 5);
  for (int k = 0; k < n; k++) {
    float v = valeH(p + (k == 0 ? vec2(0.0) : k < 3 ? vec2(k == 1 ? E : -E, 0.0) : vec2(0.0, k == 3 ? E : -E)));
    if (k == 0) h = v; else if (k < 3) hx += k == 1 ? v : -v; else hz += k == 3 ? v : -v;
  }
  vec3 nr = normalize(vec3(-hx, 2.0 * E, -hz));
  // what stands there and throws a shadow
  float top = h;
  if (max(abs(p.x), abs(p.y)) < 38.0 && rimPlan(p).a > 0.0) top = max(top, rimPlan(p).b); else if (p.x > 30.0 && abs(p.y) < 20.0) top = 8.0;
  n = LOOP_N(uSandN, 24);
  for (int k = 0; k < n; k++) if (uStack[k].w > -500.0 && length(p - uStack[k].xy) < 0.8 * uStack[k].z) top = max(top, uStack[k].w + 22.0);
  o = vec4(h, nr.xz, top);
}
`
// ---- the gorge the Rocky Falls' river falls into: the same three pictures of it, but another land ----
const GORGE = /* glsl */ `
uniform highp sampler2D uGorge; // how far in from its rim a place lies (m; less than 0: up on the plateau), how far outside its water (m), how far down along that (m)
uniform vec4 uPlunge;           // where the fall comes down (x, z), how far it reaches to each side there (m), how high the water stands (m)
uniform vec4 uPlunge2;          // and where the thin one beside it does (x, z)
const vec2 FALL_WAY = ${glVec(COURSES.falls.way)};
`
// how high a boulder stands at p (0 .. 1), on the gorge's floor and what has come down off its walls
const BOULDERS = /* glsl */ `
float boulderAt(vec2 p) {
  vec2 q = p + 0.8 * (vec2(tnoise(p * 0.7 + 5.0), tnoise(p * 0.7 + 25.0)) - 0.5);
  return max(smoothstep(0.7, 0.8, tnoise(q * 0.44 + 3.0)), 0.55 * smoothstep(0.71, 0.82, tnoise(q * 0.95 + 17.0)));
}
`
export const gorgeLandFrag = FIELDS + TNOISE + VALE + GORGE + BOULDERS + /* glsl */ `
in vec2 vUv;
out vec4 o;
float gorgeH(vec2 p) {
  vec4 G = textureLod(uGorge, valeUv(p), 0.0);
  float r = length(p), off = length(p - uPlunge.xy), n1 = tfbm(p * 0.1 + 3.0) - 0.5, n2 = tfbm(p * 0.42 + 9.0) - 0.5, far = smoothstep(28.5, 32.5, r);
  float d = G.x + 2.6 * n1 * far, e = G.y + (0.5 + 1.0 * smoothstep(20.0, 28.0, r)) * n2 * smoothstep(3.0, 8.0, off) + 0.7 * n2;
  // the water's bed; the bars of gravel along it, and the low, mossy ground behind them
  float h = e < 0.0 ? -1.3 * smoothstep(0.0, -2.4, e) - 2.7 * smoothstep(-0.6, -4.4, e) * smoothstep(12.0, 1.5, off) : 0.5 * smoothstep(0.0, 2.2, e) + 0.05 * e + 1.5 * max(tfbm(p * 0.2 + 21.0) - 0.44, 0.0) * smoothstep(0.3, 3.0, e);
  // what has come down off its walls, in fans against their feet, with blocks lying on it; none of it where the fall comes down
  float fan = (3.0 + 7.5 * tnoise(p * 0.055 + 31.0) + 2.0 * n1) * smoothstep(3.0, 11.0, off), heap = 0.5 * max(fan - max(d, -1.0), 0.0);
  heap = heap * heap / (heap + 1.2) * smoothstep(25.0, 31.0, r);
  h += heap + 0.8 * boulderAt(p) * max(smoothstep(0.1, 1.0, heap), 0.8 * smoothstep(-0.6, 0.5, e)) * smoothstep(-1.4, -0.4, e) * mix(0.4, 1.0, smoothstep(20.0, 28.0, r)) + 0.12 * n2;
  h -= uValeD.x + 0.6 * smoothstep(0.9, 2.4, e) * smoothstep(27.0, 25.0, r);
  // (where that floor ends the land falls away once more, down into the mist)
  h = mix(h, -uValeD.x - 24.0 + 7.0 * n1, smoothstep(0.0, 1.5, G.w + 0.7 * n2));
  // further on its walls, in steps, where the skin of rock (cliff.js) has come to its end; and the plateau they hold up, that rises to hills
  float at = d + 1.5 * (tnoise(vec2(dot(p, vec2(0.12, 0.05)), 3.0)) - 0.5) + 1.1 * n2, wall = smoothstep(1.4, -2.8, at + 0.5 * sin(at * 3.0));
  float top = -0.9 + 2.0 * n1 + 26.0 * smoothstep(14.0, 95.0, -d) * (tfbm(p * 0.02 + 5.0) - 0.18);
  return mix(h, top, wall * far);
}
void main() {
  vec2 p = (vUv - 0.5) * 2.0 * uValeD.y + uValeD.zw;
  float h = 0.0, hx = 0.0, hz = 0.0, E = 0.3;
  int n = LOOP_N(uSandN, 5);
  for (int k = 0; k < n; k++) {
    float v = gorgeH(p + (k == 0 ? vec2(0.0) : k < 3 ? vec2(k == 1 ? E : -E, 0.0) : vec2(0.0, k == 3 ? E : -E)));
    if (k == 0) h = v; else if (k < 3) hx += k == 1 ? v : -v; else hz += k == 3 ? v : -v;
  }
  vec3 nr = normalize(vec3(-hx, 2.0 * E, -hz));
  float top = h;
  if (max(abs(p.x), abs(p.y)) < 38.0) {
    vec4 rp = rimPlan(p);
    if (rp.a > 0.0) top = max(top, rp.b);
    else if (rp.a < -1.7 && textureLod(uGorge, valeUv(p), 0.0).w < 0.0) h = top = max(rp.b, -uValeD.x); // (the pools and the islets: cascade.js)
  }
  o = vec4(h, nr.xz, top);
}
`
export const gorgeSkinFrag = FIELDS + TNOISE + VALE + GORGE + BOULDERS + /* glsl */ `
in vec2 vUv;
out vec4 o;
void main() {
  vec2 p = (vUv - 0.5) * 2.0 * uValeD.y + uValeD.zw;
  vec4 L = textureLod(uValeL, vUv, 0.0), G = textureLod(uGorge, vUv, 0.0);
  float ny = sqrt(max(1.0 - dot(L.yz, L.yz), 0.0)), broad = tfbm(p * 0.09 + 3.0), fine = tfbm(p * 0.36 + 9.0), over = L.x + uValeD.x;
  float shut = 0.0, turn = 0.3;
  int n = LOOP_N(uValeL, 40);
  for (int i = 0; i < n; i++) {
    float r = mix(0.6, 34.0, pow((float(i) + 0.5) / 40.0, 1.7));
    // (what stands there counts too: the walls close it in)
    vec4 M = textureLod(uValeL, vUv + r * vec2(cos(turn), sin(turn)) / (2.0 * uValeD.y), log2(1.0 + r * 0.3));
    turn += 2.39996;
    shut += max(atan(mix(M.x, M.a, 0.6) - L.x, r) - 0.05, 0.0);
  }
  // bare rock where it is steep; moss and grass over what is not, in patches, but for the gravel by the water
  float rock = max(smoothstep(0.76, 0.6, ny + 0.2 * (fine - 0.5)) * smoothstep(27.0, 31.0, length(p)), smoothstep(0.25, 0.6, boulderAt(p)) * smoothstep(-1.4, -0.4, G.y));
  rock = max(rock, smoothstep(0.8, 0.62, ny + 0.2 * (fine - 0.5)) * smoothstep(-0.6, 0.3, G.w));
  float green = smoothstep(0.42, 0.56, 0.6 * broad + 0.4 * fine + 0.22 * (ny - 0.8)) * smoothstep(0.5, 2.6, G.y + 2.6 * (fine - 0.5)) * smoothstep(2.0, 8.0, length(p - uPlunge.xy));
  green = max(green, smoothstep(-6.0, -2.0, L.x)); // (up on the plateau all of it is)
  o = vec4(rock, clamp(0.5 + 0.9 * (broad - 0.5) + 0.7 * (fine - 0.5), 0.0, 1.0), green, clamp(1.0 - 1.5 * shut / 40.0, 0.0, 1.0));
}
`
export const valeSkinFrag = FIELDS + TNOISE + VALE + /* glsl */ `
in vec2 vUv;
out vec4 o;
void main() {
  vec2 p = (vUv - 0.5) * 2.0 * uValeD.y;
  vec4 L = textureLod(uValeL, vUv, 0.0);
  float ny = sqrt(max(1.0 - dot(L.yz, L.yz), 0.0)), broad = tfbm(p * 0.035 + 3.0), fine = tfbm(p * 0.16 + 9.0);
  // how much of the sky it sees: what rises over it, near and far
  float shut = 0.0, hold = 0.0, turn = 0.3;
  int n = LOOP_N(uValeL, 48);
  for (int i = 0; i < n; i++) {
    float r = mix(2.0, 60.0, pow((float(i) + 0.5) / 48.0, 1.7));
    vec4 M = textureLod(uValeL, vUv + r * vec2(cos(turn), sin(turn)) / (2.0 * uValeD.y), log2(1.0 + r * 0.12));
    turn += 2.39996;
    shut += max(atan(M.x - L.x, r) - 0.05, 0.0);
    hold += clamp((M.x - L.x) / r, -1.0, 1.0) * (1.0 - smoothstep(10.0, 24.0, r)); // (over 0: it lies in a hollow, where snow gathers)
  }
  // (rock on all that is steep, in great faces; snow in their gullies and on their ledges)
  float wide = 0.0;
  n = LOOP_N(uValeL, 9);
  for (int i = 0; i < n; i++) { vec2 g = textureLod(uValeL, vUv + 7.0 * (vec2(i % 3, i / 3) - 1.0) / (2.0 * uValeD.y), 3.0).yz; wide += (1.0 - sqrt(max(1.0 - dot(g, g), 0.0))) / 9.0; }
  // (the ledges lie along the beds of the rock, that dip one way; each runs on for some way, and is lost again)
  float bed = L.x * 0.17 + dot(p, vec2(0.034, 0.021)) + 1.6 * (broad - 0.5), ledge = smoothstep(0.62, 0.84, tnoise(vec2(bed, dot(p, vec2(0.011, -0.017)) + 7.0)));
  float rock = smoothstep(0.2, 0.27, 0.45 * wide + 0.75 * (1.0 - ny) + 0.16 * (fine - 0.5) + 0.3 * (broad - 0.5) - 0.02 * hold - 0.3 * ledge * smoothstep(0.42, 0.62, tfbm(p * 0.05 + 61.0)));
  float beds = tnoise(vec2(bed * 0.8 + 31.0, dot(p, vec2(0.006, -0.009)) + 3.0)); // (stone and slate in beds too)
  // the river: ice, blown clear in reaches, with snow over it from its banks
  float D = max(length(p - vec2(clamp(p.x, 0.0, 60.0), 0.0)) - 9.0, 0.0), e = abs(D - (108.0 + 46.0 * (tfbm(p * 0.0085 + vec2(3.0, 11.0)) - 0.5) + 9.0 * (tnoise(p * 0.03 + 5.0) - 0.5)));
  float ice = 1.0 - smoothstep(6.4, 8.6, e + 7.0 * (broad - 0.5) + 3.0 * (fine - 0.5));
  o = vec4(rock * (1.0 - ice), clamp(0.5 + 0.7 * (broad - 0.5) + 0.7 * (fine - 0.5) + 0.8 * (beds - 0.5), 0.0, 1.0), ice, clamp(1.0 - 2.2 * shut / 48.0, 0.0, 1.0));
}
`
export const valeSunFrag = FIELDS + VALE + /* glsl */ `
uniform vec3 uValeSun;
in vec2 vUv;
out vec4 o;
void main() {
  float h = textureLod(uValeL, vUv, 0.0).x + 0.6, l = max(length(uValeSun.xz), 1e-3), rise = max(uValeSun.y, 0.03) / l, lit = 1.0;
  vec2 way = uValeSun.xz / l / (2.0 * uValeD.y);
  int n = LOOP_N(uValeL, 56);
  for (int i = 0; i < n; i++) {
    float d = 1.5 + 260.0 * pow((float(i) + 0.5) / 56.0, 2.0);
    vec2 uv = vUv + way * d;
    if (max(abs(uv.x - 0.5), abs(uv.y - 0.5)) > 0.5) break;
    // (softer the further off what stands in its way is)
    lit = min(lit, smoothstep(-0.025, 0.045, rise - (textureLod(uValeL, uv, 0.0).a - h) / d));
  }
  o = vec4(lit, 0.0, 0.0, 1.0);
}
`
export const valleyVert = FIELDS + VALE + GORGE + /* glsl */ `
out vec3 vWP;
void main() {
  vWP = vec3(position.x, textureLod(uValeL, valeUv(position.xz), 0.0).x, position.z);
#ifdef GREEN
  if (length(position.xz) < 27.0 && textureLod(uGorge, valeUv(position.xz), 0.0).w < 0.12) vWP.y = -uValeD.x - 9.0; // (where the pools and the islets are the land is drawn by itself: groundFrag, LOWER)
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.0);
}
`
export const valleyFrag = FIELDS + VALE + GORGE + /* glsl */ `
uniform sampler2D uLut;
uniform vec4 uValeRows; // the ramp's rows of the stone and of the slate (GREEN: of the stone, its red-brown, its ochre; and of the soil)
uniform float uTime;
uniform vec3 uBg;
uniform vec4 uValeRow2; // (GREEN: of the moss, the grass, the water; how hard the river runs)
in vec3 vWP;
out vec4 o;
vec3 rampAt(float t, float row) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), lutY(row)), 0.0).rgb; }
#ifdef GREEN
void main() {
  vec2 p = vWP.xz, uv = valeUv(p);
  vec4 L = texture(uValeL, uv), S = texture(uValeS, uv), G = texture(uGorge, uv);
  vec3 n = vec3(L.y, sqrt(max(1.0 - dot(L.yz, L.yz), 0.0)), L.z);
  float far = length(vWP - uCamPos), px = clamp(1.0 - far / 70.0, 0.0, 1.0);
  float cloud = smoothstep(0.52, 0.66, textureLod(uSandN, p * 0.0021 - uWindDir * uAbyss2.x * 0.004, 0.0).g);
  // (on the floor one plays on the walls' shade is read very soft: the grass there has none of it, and by its edge the pool and the stream were two waters)
  float ground1 = smoothstep(29.0, 25.0, length(p)), shade1 = mix(texture(uValeN, uv).r, mix(textureLod(uValeN, uv, 5.0).r, 1.0, 0.35 + 0.65 * smoothstep(3.0, 13.0, length(p - uPlunge.xy))), ground1);
  // (on a wall what varies goes by how high it is there, not by the plan, which would draw it out into streaks; its shade is read soft for the same reason)
  float upright = smoothstep(0.62, 0.45, n.y);
  shade1 = mix(shade1, textureLod(uValeN, uv, 5.0).r, upright);
  float nl = dot(n, uSunDir), sun = shade1 * smoothstep(0.0, 0.34, nl) * uKey.x * (1.0 - 0.7 * cloud), sky = mix(0.35, 1.0, S.a);
  vec2 pw = vec2(abs(n.x) > abs(n.z) ? p.y : p.x, vWP.y * 1.3);
  float d1 = mix(sfbm(p * 0.55 + 3.0), sfbm(pw * 0.4 + 3.0), upright), d2 = mix(sfbm(p * 1.9 + 11.0), sfbm(pw * 1.3 + 11.0), upright), dab = mix(0.5, 0.55 * d1 + 0.45 * d2, 0.4 + 0.6 * px);
  // ---- the land: gravel, moss and grass, rock ----
  float t = mix(0.24 + 0.24 * sky + 0.07 * n.y, 0.44 + 0.3 * nl, sun) + 0.12 * (S.g - 0.5) + 0.3 * (dab - 0.5);
  t = mix(t, (floor(t * 8.0) + smoothstep(0.2, 0.8, fract(t * 8.0))) / 8.0, 0.45);
  vec3 c = rampAt(t + 0.05 + 0.12 * smoothstep(3.0, 0.2, G.y), uValeRows.w); // (washed clean and pale by the water)
  float down = -vWP.y + 2.6 * (sfbm(p * 0.13 + 7.0) - 0.5), bed = sfbm(vec2(down * 0.16, dot(p, vec2(0.02, 0.013)) + 3.0)), up1 = smoothstep(5.0, 2.0, down);
  vec3 rock = mix(rampAt(t - 0.06, uValeRows.x), rampAt(t - 0.06, uValeRows.y), 0.55 * smoothstep(0.42, 0.6, bed + 0.3 * (d1 - 0.5)) * (1.0 - up1) * upright);
  rock = mix(rock, rampAt(t - 0.08, uValeRows.z), 0.4 * smoothstep(0.55, 0.7, S.g + 0.6 * (bed - 0.5)) * (1.0 - up1) * upright);
  c = mix(c, rock, S.r);
  // (moss and low grass on it: two greens, light and dark in dabs, coming apart into tufts at their edges)
  float tufts = sfbm(p * 0.9 + 31.0), green = smoothstep(0.34, 0.6, S.b + 1.1 * (tufts - 0.5) + 0.7 * (d2 - 0.5)) * (1.0 - 0.75 * S.r);
  float gt = t - 0.07 + 0.34 * (tufts - 0.5) + 0.2 * (d2 - 0.5);
  c = mix(c, mix(rampAt(gt, uValeRow2.x), rampAt(gt + 0.02, uValeRow2.y), max(smoothstep(-7.0, -2.0, vWP.y) * 0.8, 0.6 * smoothstep(0.46, 0.6, d1))), 0.9 * green);
  // ---- the water ----
  float deep = uPlunge.w - L.x, wet = smoothstep(-0.05, 0.04, deep) * smoothstep(0.6, 0.1, G.y) * smoothstep(0.7, 0.1, G.w);
  c *= 1.0 - 0.3 * smoothstep(0.35, 0.0, -deep) * (1.0 - wet); // (dark at its edge)
  if (wet > 0.0) {
    vec3 v = normalize(vWP - uCamPos);
    vec2 o1 = p - uPlunge.xy, broad = vec2(-FALL_WAY.y, FALL_WAY.x);
    o1 -= broad * clamp(dot(o1, broad), -uPlunge.z, uPlunge.z); // (it comes down along a line, not at a point)
    float r = length(o1), T = uTime * uValeRow2.w, near = exp(-r / 3.4);
    // (what drifts on it goes out from under the fall, and then on down the river: read twice, each for a while)
    float ga = 0.6;
    vec2 e1 = vec2(textureLod(uGorge, valeUv(p + vec2(ga, 0.0)), 0.0).z - G.z, textureLod(uGorge, valeUv(p + vec2(0.0, ga)), 0.0).z - G.z);
    vec2 way = normalize(e1 + 1e-4) * mix(0.35, 0.8, smoothstep(4.0, 11.0, r)) + o1 / max(r, 0.4) * 1.5 * near;
    float fa = fract(T / 3.0), fb = fract(T / 3.0 + 0.5), wa = 1.0 - abs(2.0 * fa - 1.0), foam = 0.0, waves = 0.0;
    int m = LOOP_N(uSandN, 2);
    for (int i = 0; i < m; i++) {
      vec2 q = p - way * ((i == 0 ? fa : fb) - 0.5) * 3.0 + (i == 0 ? 0.0 : 17.3);
      float w = i == 0 ? wa : 1.0 - wa;
      foam += w * (0.6 * sfbm(q * 0.62) + 0.4 * sfbm(q * 1.7 + 5.0));
      waves += w * sfbm(q * vec2(1.0, 1.4) + 9.0);
    }
    foam = 0.5 + (foam - 0.5) * inversesqrt(wa * wa + (1.0 - wa) * (1.0 - wa));
    // (the rings that go out over it)
    float ring = sin(r * 2.7 - T * 3.4 + 5.0 * (sfbm(p * 0.3) - 0.5)) * near * smoothstep(1.4, 3.0, r);
    float ws = mix(0.62, 1.0, shade1 * uKey.x * (1.0 - 0.7 * cloud)) * mix(0.6, 1.0, S.a);
    vec3 body = mix(mix(rampAt(0.52, uValeRow2.z), rampAt(0.24, uValeRow2.z), smoothstep(0.05, 1.0, deep)), rampAt(0.1, uValeRow2.z), smoothstep(1.1, 3.2, deep)) * ws * (1.0 + 0.35 * (waves - 0.5) + 0.12 * ring);
    float F = 0.07 + 0.6 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 3.0);
    body = mix(body, mix(uBg, rampAt(0.8, uValeRow2.z), 0.4), F * (0.8 + 0.5 * (waves - 0.5) + 0.2 * ring));
    // white: boiling where the fall comes down, going out in rafts that part and thin; and where the river runs over a bar
    float reach = 0.16 + 0.5 * smoothstep(0.4, 3.4, r), white = smoothstep(reach - 0.08, reach + 0.22, foam) * (1.0 - smoothstep(2.2, 5.0, r)), r2 = length(p - uPlunge2.xy);
    white = max(white, smoothstep(0.24 + 0.4 * smoothstep(0.2, 1.3, r2), 0.5 + 0.4 * smoothstep(0.2, 1.3, r2), foam) * (1.0 - smoothstep(0.7, 1.7, r2)));
    float bar = smoothstep(0.6, 0.72, sfbm(vec2(G.z * 0.085 + 0.3, 5.0))) * smoothstep(9.0, 14.0, r);
    white = max(white, bar * smoothstep(0.5, 0.66, foam + 0.12 * (1.0 - smoothstep(0.1, 0.7, deep))));
    body = mix(body, mix(rampAt(0.97, uValeRow2.z), vec3(1.0), 0.45) * mix(vec3(0.6, 0.7, 0.78), vec3(1.0), ws) * mix(0.35, 1.0, smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257)), 0.8 * white);
    // (and where it goes over the second edge it breaks up)
    float over2 = smoothstep(-3.4, -0.4, G.w + 2.6 * (foam - 0.5));
    body = mix(body, mix(rampAt(0.97, uValeRow2.z), vec3(1.0), 0.45) * mix(vec3(0.6, 0.7, 0.78), vec3(1.0), ws) * mix(0.35, 1.0, smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257)), 0.85 * over2);
    c = mix(c, body, wet);
  }
  // (far out it all goes into the haze, before its pictures end)
  // (and the gorge's far walls, that are only roughly made, into the mist that hangs before them, sooner the lower down)
  o = vec4(mix(deepAir(c, vWP), uBg, max(0.9 * smoothstep(48.0, 78.0, length(p)), 0.95 * smoothstep(23.0, 31.0, length(p)) * max(smoothstep(0.5, -5.0, vWP.y), smoothstep(0.75, 0.5, n.y)))), 1.0);
}
#else
void main() {
  vec2 p = vWP.xz, uv = valeUv(p);
  vec4 L = texture(uValeL, uv), S = texture(uValeS, uv);
  vec3 n = vec3(L.y, sqrt(max(1.0 - dot(L.yz, L.yz), 0.0)), L.z);
  // the sun, and the shadows of a few broad clouds that pass over it
  float cloud = smoothstep(0.52, 0.66, textureLod(uSandN, p * 0.0021 - uWindDir * uAbyss2.x * 0.004, 0.0).g);
  float nl = dot(n, uSunDir), sun = texture(uValeN, uv).r * smoothstep(0.0, 0.34, nl) * uKey.x * (1.0 - 0.75 * cloud);
  float sky = mix(0.4, 1.0, S.a);
  // snow: warm and light where the sun lies on it, blue in the shade, deeper the less sky it sees
  // (in the shade too its slopes differ: the sky is lighter over against the sun)
  float turned = dot(n.xz, -normalize(uSunDir.xz + 1e-4)) - 0.35 * n.x;
  float t = mix(0.13 + 0.3 * sky + 0.05 * n.y + 0.14 * turned, 0.72 + 0.26 * nl, sun) + 0.07 * (S.g - 0.5);
  t = mix(t, (floor(t * 9.0) + smoothstep(0.2, 0.8, fract(t * 9.0))) / 9.0, 0.4);
  vec3 c = rampAt(t, uSnowC.y);
  // the rock that is too steep for it
  float r = mix(0.15 + 0.18 * sky + 0.16 * turned, 0.36 + 0.3 * nl, sun) + 0.2 * (S.g - 0.5);
  c = mix(c, mix(rampAt(r, uValeRows.y), rampAt(r, uValeRows.x), smoothstep(0.36, 0.56, S.g)), S.r);
  // the river's ice: green-blue, lighter where it lies in the sun, with a sheen toward it
  vec3 v = normalize(uCamPos - vWP);
  float shine = pow(max(dot(reflect(-v, vec3(0.0, 1.0, 0.0)), uSunDir), 0.0), 24.0);
  vec3 ice = rampAt(0.34 + 0.3 * sun + 0.14 * (S.g - 0.5), uSnowC.y) * vec3(0.69, 0.93, 0.98);
  c = mix(c, ice + shine * sun * 0.2, 0.92 * S.b);
  // (with the sun low all of it lies in the shade, a whole valley of one blue: held back)
  c = deepAir(c, vWP);
  c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))) * vec3(0.98, 0.99, 1.1), 0.42 * (1.0 - smoothstep(0.08, 0.32, uSunDir.y)));
  o = vec4(c, 1.0);
}
#endif
`
// Under the near blades the ground is the dark root layer. Where blades thin out (far ring) and
// stop (beyond), it takes on the canopy's own tone, so the field doesn't go dark in the distance.
// Snow covers it as it settles. COVER, set by the material, is what this map's ground carries besides
// grass (0 nothing, 1 the Dunes' sand, 2 snow, 3 the Marsh's and the Stream's beds and wet banks, 4 the
// Volcano's magma, rock and ash, 5 the Exotic Dunes' sand and mineral, 6 the Exotic Stream's sand and pink salt, 7 the Beach's sand), so each map compiles only its own.
// STONY: rocks stand on it (stones.js). SOIL: it is bare earth where the grass grows badly
export const groundFrag = `#ifdef COVER
#if COVER == 6
#define SALT
#endif
#endif
` + FIELDS + COURSE + `#if COVER == 4
float lavaDC(float x) { return 0.437 * cos(x * 0.19 + 2.4) + 0.473 * cos(x * 0.43 + 0.6) + 0.176 * cos(x * 0.8 + 4.0); }
#endif
` + /* glsl */ `
uniform sampler2D uLut;
uniform vec2 uGroundOrigin;
uniform float uGroundR;
uniform vec3 uBg;
uniform vec4 uShade;
uniform vec2 uClip; // camera near, far
in vec2 vXZ;
in vec3 vN;
in vec3 vWP;
out vec4 o;
#if COVER == 1 || COVER == 7
// Rain on the sand (P.sand.weather; P.beach.weather). Each drop leaves a small soft dab of wet, flat, as a brush would.
// At first each is a spot of its own; more and more of them land, till they have run together and all the sand is dark
// and the wind's ripples are half beaten flat. Once the rain is over it dries from the crests down, in soft patches,
// the low ground last; and the wind draws the ripples again, the crests first there too.
float sandWet = 0.0; // how wet it is here (0 dry .. 1): set by rainedOn
void rainedOn(vec2 xz, float y, float px) {
  sandWet = 0.0;
  sandBeaten = 0.0;
  if (uDamp.x + uDamp.z <= 0.0) return;
  vec2 T = xz / uDrop.w;
  float up = clamp((y - uMarsh.y) / 1.7, 0.0, 1.0);
  float slow = drySoon(xz);
  // (two tiles, so no pattern repeats, half as many landing in each; where two dabs lie over each other the tone is
  // deeper, as with two washes)
  vec2 A = texture(uPit, T).rg, B = texture(uPit, mat2(0.74, 0.67, -0.67, 0.74) * T * 1.31 + 0.37).rg;
  if (uDamp.x > 0.0) {
    float wide = 0.1 + 0.35 * smoothstep(0.012, 0.04, px), s = (1.0 - sqrt(max(1.0 - uDamp.x, 0.0))) * (1.0 + wide);
    vec2 since = smoothstep(0.0, 1.0, clamp((s - vec2(A.x, B.x)) / wide, 0.0, 1.0)) * mix(vec2(0.3), vec2(0.62), vec2(A.y, B.y));
    float hit = 1.0 - (1.0 - since.x) * (1.0 - since.y);
    hit = mix(hit, 1.0, smoothstep(0.12, 0.9, uDamp.x)); // (and as they crowd, the sand takes up the wet all over)
    // (rain on sand half dried takes it back drop by drop)
    float wait = 0.7 * up + 0.35 * slow + (uDrop.x > 0.0 ? 0.3 * (A.x - 0.5) : 0.0);
    sandWet = hit * smoothstep(-0.13, 0.13, uDamp.y * 1.45 - 0.2 - wait);
  }
  sandBeaten = uDamp.z * clamp(uDamp.w * 1.6 - 0.6 * (0.7 * up + 0.3 * slow + 0.15), 0.0, 1.0); // (its ripples beaten half flat)
}
// a drop as it lands (z how wet, w a pale ring that opens round it and is gone): a dab of wet spreading from where it
// struck, that fades into the marks round it. Where and when each lands is flakeVert's (its splashes), by the same hashes
vec4 dropsLanding(vec2 xz, float seen) {
  vec4 o = vec4(0.0);
  const float CELL = 1.2;
  int n12 = LOOP_N(uPit, uDrop.x * seen > 0.0 ? 12 : 0);
  for (int i = 0; i < n12; i++) {
    float fk = float(i % 3), second = float((i / 3) & 1), before = float(i / 6), per = 0.75 + 0.2 * fk;
    vec2 id = floor(xz / CELL + vec2(0.37, 0.71) * fk);
    float tt = uDrop.z / per + spHash(id * 1.17 + fk * 31.7) + 0.5 * second, cyc = floor(tt);
    float age = (tt - cyc + before) * per;
    vec2 hc = id + fk * 7.3 + (cyc - before) * vec2(0.123, 0.311) + 17.7 * second;
    float in_ = uDrop.x - spHash(hc + 5.1); // (as the rain eases off the marks fade, none at a stroke)
    if (in_ <= 0.0) continue;
    vec2 v = xz - (id + 0.5 + (vec2(spHash(hc), spHash(hc + 2.7)) - 0.5) * 0.5 - vec2(0.37, 0.71) * fk) * CELL;
    float R = mix(0.03, 0.045, uDrop.y) * (0.75 + 0.5 * spHash(hc + 9.3)), d = length(v) / R, open = 1.0 - exp(-age * 14.0);
    if (d > 2.4) continue;
    float here = min(in_ * 12.0, 1.0) * (1.0 - smoothstep(0.35 * per, 2.0 * per, age));
    o.z = max(o.z, here * (1.0 - smoothstep(0.75, 1.0, d / max(open, 0.05))));
    float ring = (d - 1.0 - 1.0 * open) / 0.22;
    o.w = max(o.w, min(in_ * 12.0, 1.0) * exp(-ring * ring) * (1.0 - smoothstep(0.1, 0.3, age)));
  }
  return o;
}
#endif
#if COVER == 1 || COVER == 2
// Glints: the sand's quartz grains, and the flat faces of the snow's crystals, are tiny mirrors; the few turned just so flash the sun or the moon at the eye, a
// point each, and change as the eye moves. One facet per cell at most, the cells about four pixels across (never
// under 3 cm) on power-of-two sizes blended into each other, so a glint stays a pixel or so wide and they stay as
// thick on the screen at any distance.
uniform vec2 uSparkle;  // how much the sand or the snow glints (the hour's), the share of its facets that can
uniform vec3 uSparkCol; // the glint's colour (the light's)
float glintAt(vec2 xz, vec3 hp, float C, float px) {
  vec2 cell = floor(xz / C);
  vec2 at = (cell + 0.2 + 0.6 * vec2(spHash(cell + 7.1), spHash(cell + 1.9))) * C;
  float dotk = step(spHash(cell * 1.17 + 3.3), uSparkle.y) * (1.0 - smoothstep(0.5, 1.3, length(xz - at) / max(px, 1e-4)));
  vec3 n = normalize(vec3(spHash(cell + 3.7) - 0.5, 0.45, spHash(cell + 5.9) - 0.5));
  float own = spHash(cell + 11.7); // (most of them faint, a few bright)
  return pow(max(dot(n, normalize(normalize(uCamPos - hp) + uSunDir)), 0.0), 48.0) * dotk * (0.12 + 0.88 * own * own * own);
}
float glint(vec2 xz, vec3 hp, float px, float lit) {
  float lv = log2(max(px * 4.0 / 0.03, 1.0)), l0 = floor(lv), C = 0.03 * exp2(l0), g = 0.0;
  int n = LOOP_N(uTerrain, uSparkle.x > 0.0 ? 2 : 0);
  for (int i = 0; i < n; i++) g += glintAt(xz + 0.37 * C * float(i), hp, C * float(i + 1), px) * abs(float(1 - i) - (lv - l0));
#if COVER == 2
  return g * mix(0.35, 1.0, smoothstep(0.3, 0.8, lit)) * uSparkle.x; // (in the shade the snow's faces still catch the sky)
#else
  return g * smoothstep(0.3, 0.8, lit) * uSparkle.x;
#endif
}
#endif
#ifdef SNOW_DIP
// A mown path through snow is a real trench: the ground is drawn at the snow's surface, so along the
// view ray from where this pixel meets it, find where the ray reaches the trench's floor or far wall
// (marched, then halved down), and draw and depth that point instead. Returns the point, or vWP.
vec3 dipHit() {
  if (snowDip(vXZ) < 0.002) return vWP;
  vec3 v = normalize(vWP - uCamPos);
  // (how fast the ray sinks under the land, which rises or falls along it: on a dune's face the groove follows the face)
  float down = clamp(-dot(v, normalize(vN)) / max(vN.y / length(vN), 0.2), 0.06, 4.0);
  float a = 0.0, b = min((uSnowC.w * (uSand.x > 0.0 ? 1.0 : 1.2 * uSnowK.x) + 0.02) / down, 2.0);
  for (int i = 1; i <= 12; i++) {
    float s = b * float(i) / 12.0;
    if (down * s >= snowDip(vWP.xz + v.xz * s)) { b = s; break; }
    a = s;
  }
  for (int i = 0; i < 5; i++) {
    float m = 0.5 * (a + b);
    if (down * m >= snowDip(vWP.xz + v.xz * m)) b = m; else a = m;
  }
  return vWP + v * b;
}
#endif
#if COVER == 3
// ---- the bed under the water ----
// What a creek's bed is made of goes by how hard the water runs over it: where it runs fast it carries off all
// but the cobbles, which lie packed, with gravel in the gaps between them and dark in the deepest of those;
// where it slackens it drops first the gravel, then the sand. A pond's still water drops everything, down to
// the mud, and only at its rim, where the ripples wash, do stones lie bare. All of it is one tile of packed
// stones (bed.js), and sand or silt standing in it at some height: high, and only the tops of the largest
// show, half buried; low, and they lie bare
uniform sampler2D uBedN; // rg how it lies, b its height (BED_H m at most)
uniform sampler2D uBedC; // its colour
uniform vec4 uBedK; // 1 on the Stream (0 the Marsh), how much algae, -, -
uniform sampler2D uBedP; // the painted look's stones: rg how they lie, b their height, a each one's own number
uniform float uLook; // 1: the painted look (bedPaint), 0 the natural
const float BED_T = 3.0, BED_H = 0.08, BED_S = 2.3;   // (the tile, m; the gravel is the same stones, BED_S times smaller, turned)
const mat2 BED_R = mat2(0.8, -0.6, 0.6, 0.8);
vec2 bedUvB(vec2 xz) { return BED_R * xz * (BED_S / BED_T) + 0.37; }
// how high the cobbles and the gravel stand at xz over the sand (m), each sunk k into it; lod: the tile's level for each
vec2 bedHs(vec2 xz, vec2 k, vec2 lod) {
  return vec2(textureLod(uBedN, xz / BED_T, lod.x).b * BED_H, textureLod(uBedN, bedUvB(xz), lod.y).b * (BED_H / BED_S)) - k;
}
// how it is laid at xz, the land h high there: how deep the cobbles (x) and the gravel (y) are sunk (m), how slack
// the water over them is (z, 0..1: there silt and algae settle), how rippled the sand is (w); along: the way it flows
vec4 bedLay(vec2 xz, float h, out vec2 along) {
  float g, slack, rip = 0.0;
  along = vec2(1.0, 0.0);
  if (uBedK.x > 0.5) {
    vec3 s = streamAt(xz);
    float bend = streamBend(xz.x, s.z);
    vec2 a = streamAcross(s, bend), f = streamFrame(xz, s);
    along = normalize(vec2(1.0, s.z));
    // (behind a rock, a tail of sand)
    float lee = smoothstep(0.5, 0.6, max(rockField(xz - along * 0.2).r, rockField(xz - along * 0.42).r));
    g = 0.8 - 0.55 * a.x * a.x - 0.35 * a.y * a.x + 0.18 * (1.0 - abs(bend)) - 0.4 * lee + (sfbm(f * vec2(0.5, 0.95) + 5.0) - 0.5) * 1.3;
    slack = clamp(0.25 + 0.75 * a.x * a.x + 0.3 * lee, 0.0, 1.0);
    rip = 1.0 - 0.6 * a.x;
  } else {
    float deep = smoothstep(0.0, 0.4, uMarsh.z - h);
    g = 0.52 - 0.5 * deep + (sfbm(xz * 0.55 + 5.0) - 0.5) * 1.1;
    slack = 0.75 + 0.25 * deep;
  }
  float fine = sfbm(xz * 2.7 + 1.0) - 0.5, land = smoothstep(-0.02, 0.1, h - uMarsh.z);   // (up the bank the soil covers them)
  float bury = (1.0 - uMarsh.w) * BED_H;
  return vec4(mix(0.078, 0.006, smoothstep(0.34, 0.74, g + 0.3 * fine)) + 0.04 * land + bury, mix(0.036, 0.003, smoothstep(0.08, 0.36, g + 0.4 * fine)) + 0.008 * land + bury, slack, rip);
}
// The painted look (P.marsh.look): smooth pale sand in two close tones, and on it groups of large, soft stones, each
// a light top and one cooler side, with a soft shade beside it. They lie where the current is quick, as the natural
// bed's do (k: bedLay), and sink away into the sand where it slackens; nothing finer than that is drawn
vec3 bedPaint(vec3 P, vec3 vn, float sun, vec4 k, vec2 dx, vec2 dy, out vec3 n) {
  const float T = 5.0, H = 0.106;
  vec2 q = P.xz, uv = q / T;
  float sunk = 0.012 + 0.085 * smoothstep(0.012, 0.085, k.x), broad = sfbm(q * 0.8 + 9.0);
  vec4 s = textureGrad(uBedP, uv, dx / T, dy / T);
  float isStone = smoothstep(-0.003, 0.005, s.b * H - sunk);
  vec2 tilt = (s.rg * 2.0 - 1.0) * isStone;
  n = normalize(vec3(tilt.x, sqrt(max(1.0 - dot(tilt, tilt), 0.05)), tilt.y) + vec3(vn.x, 0.0, vn.z) / max(vn.y, 0.3));
  vec3 sand = (uBedK.x > 0.5 ? vec3(0.86, 0.78, 0.59) : vec3(0.68, 0.64, 0.46)) * mix(0.9, 1.06, smoothstep(0.42, 0.58, broad));
  float land = smoothstep(-0.04, 0.05, P.y - uMarsh.z);
  sand = mix(sand, vec3(0.36, 0.35, 0.25) * mix(0.9, 1.1, smoothstep(0.42, 0.58, broad)), land);
  // the stones: cream, pale blue-grey or lilac-grey, all near one another in value; softly green in some places
  float id = fract(s.a * 7.31);
  vec3 st = id < 0.45 ? vec3(0.96, 0.87, 0.66) : id < 0.75 ? vec3(0.93, 0.79, 0.68) : vec3(0.76, 0.8, 0.8);
  st *= 0.9 + 0.16 * fract(s.a * 31.7);
  st = mix(st, vec3(0.5, 0.6, 0.36), 0.45 * min(uBedK.y, 2.0) * smoothstep(0.5, 0.62, sfbm(q * 0.9 + 21.0)));
  vec2 sd = uSunDir.xz / max(length(uSunDir.xz), 1e-3);
  st *= mix(vec3(1.06, 1.05, 1.02), vec3(0.72, 0.77, 0.87), smoothstep(0.02, 0.3, -dot(tilt, sd)));
  vec3 c = mix(sand, st, isStone);
  // (its shade on the sand beside it, away from the sun)
  float by = textureLod(uBedP, (q + sd * 0.045) / T, 3.0).b * H - sunk;
  c *= mix(vec3(1.0), vec3(0.66, 0.72, 0.82), smoothstep(-0.012, 0.03, by) * (1.0 - isStone));
  vec3 hour = uBed / max(dot(uBed, vec3(0.3333)), 1e-3);
  float bedL = dot(uBed, vec3(0.3333)) / 0.257;
  c *= mix(vec3(0.72, 1.0, 1.1), vec3(1.0), smoothstep(0.45, 0.9, bedL));   // (moonlight is blue)
  return c * mix(vec3(1.0), hour, 0.3) * bedL * mix(vec3(0.6, 0.68, 0.78), vec3(0.94), sun * uKey.x);
}
// the bed at P (on the land's surface, which slants vn), in the light there (sun: how much of it is not shaded):
// its colour, and in n the way it faces
vec3 bedAt(vec3 P, vec3 vn, float sun, vec4 k, vec2 along, vec2 dx, vec2 dy, out vec3 n) {
  float px = sqrt(max(length(dx) * length(dy), 1e-10));   // a pixel's width there (m)
  float l0 = log2(px / (BED_T / float(textureSize(uBedN, 0).x))) - 0.5;
  vec2 lod = max(vec2(l0, l0 + log2(BED_S)), 0.0);
  // The stones stand up to a hand's breadth over the sand, so along the view the near ones hide what lies
  // behind them: follow the ray down from the height of their tops to where it first meets one
  vec3 v = normalize(uCamPos - P);
  vec2 go = v.xz / max(v.y, 0.25);
  go /= max(1.0 + dot(vn.xz / max(vn.y, 0.3), go), 0.4);
  float top = max(BED_H - k.x, BED_H / BED_S - k.y) * (1.0 - smoothstep(0.012, 0.022, px)), y = 0.0, was = 1.0, yw = top;
  if (top > 0.002) {
    int n10 = LOOP_N(uBedN, 11);
    for (int i = 1; i < n10; i++) {
      float yi = top * (1.0 - float(i) / 10.0);
      vec2 h = bedHs(P.xz + go * yi, k.xy, lod);
      float d = max(h.x, h.y) - yi;
      if (d >= 0.0) { y = mix(yi, yw, d / (d + was)); break; }
      was = -d;
      yw = yi;
    }
  }
  vec2 q = P.xz + go * y;
  vec2 h = bedHs(q, k.xy, lod);
  float m = max(h.x, h.y);
  float isStone = smoothstep(-0.002, 0.002, m), isA = smoothstep(-0.0015, 0.0015, h.x - h.y);
  y = max(m, 0.0);
  // the sand between: grainy, in dabs, and where the current runs over it combed into little ripples across it
  float dab = sfbm(q * 1.7 + 9.0), grain = mix(0.5, spNoise(q * 210.0), 1.0 - smoothstep(0.003, 0.007, px));
  vec2 sl = vec2(0.0);
  float rk = k.w * smoothstep(0.35, 0.6, dab) * (1.0 - smoothstep(0.012, 0.025, px));
  float ph = 0.5;
  if (rk > 0.0) {
    float u = dot(q, along) + 0.05 * sfbm(q * 4.0 + 2.0) + 0.25 * sfbm(q * 1.1);
    ph = fract(u / 0.085);
    sl = along * (ph < 0.68 ? 0.2 : -0.42) * rk * smoothstep(0.0, 0.12, ph) * smoothstep(1.0, 0.9, ph);
  }
  vec3 sand = (uBedK.x > 0.5 ? vec3(0.62, 0.55, 0.43) : vec3(0.46, 0.42, 0.3)) * (0.82 + 0.36 * dab) * (0.93 + 0.14 * grain);
  sand *= 1.0 - 0.1 * rk * smoothstep(0.7, 1.0, ph);
  // (up out of the water it is the bank's own dark earth)
  float land = smoothstep(-0.04, 0.05, P.y - uMarsh.z);
  sand = mix(sand, vec3(0.27, 0.275, 0.19) * (0.7 + 0.6 * dab) * (0.9 + 0.2 * grain), land);
  // the stones: how they lie and their colour
  vec2 ua = q / BED_T, ub = bedUvB(q);
  vec2 ax = dx / BED_T, ay = dy / BED_T, bx = BED_R * dx * (BED_S / BED_T), by = BED_R * dy * (BED_S / BED_T);
  vec2 na = textureGrad(uBedN, ua, ax, ay).rg * 2.0 - 1.0, nb = (textureGrad(uBedN, ub, bx, by).rg * 2.0 - 1.0) * BED_R;
  vec3 st = mix(textureGrad(uBedC, ub, bx, by).rgb, textureGrad(uBedC, ua, ax, ay).rgb, isA);
  st *= 0.9 + 0.2 * sfbm(q * 0.8 + 3.0);
  vec2 tilt = mix(-sl, mix(nb, na, isA), isStone);
  n = normalize(vec3(tilt.x, sqrt(max(1.0 - dot(tilt, tilt), 0.05)), tilt.y) + vec3(vn.x, 0.0, vn.z) / max(vn.y, 0.3));
  // silt settled on their tops in slack water, and algae: a soft olive-brown film, thick in some places and none
  // in others, that takes the stones' own colours toward one another
  float up = smoothstep(0.6, 0.97, n.y);
  st = mix(st, sand * 0.95, 0.4 * k.z * up * isStone);
  float al = uBedK.y * smoothstep(0.42, 0.68, sfbm(q * 1.15 + 21.0) + 0.16 * (k.z - 0.5)) * (0.35 + 0.65 * smoothstep(0.35, 0.6, sfbm(q * 9.0 + 4.0)));
  st = mix(st, vec3(0.33, 0.38, 0.17) * (0.7 + 0.6 * dot(st, vec3(0.3333))), 0.72 * al * mix(0.35, 1.0, up));
  sand = mix(sand, vec3(0.4, 0.41, 0.22), 0.4 * al);
  vec3 c = mix(sand, st, isStone);
  // the gaps: the lower a spot lies among what stands round it (the tile's own mean height there), the less light
  // reaches it
  vec2 mean = bedHs(q, k.xy, max(lod, vec2(5.0, 5.0)));
  float sunk = max(max(mean.x, mean.y), 0.0) - y;
  float ao = 1.0 - 0.62 * smoothstep(-0.004, 0.024, sunk);
  // and the shadows they throw on each other and on the sand
  vec2 sd = uSunDir.xz / max(length(uSunDir.xz), 1e-3);
  float te = max(uSunDir.y / max(length(uSunDir.xz), 1e-3), 0.45), sh = 0.0;
  int n3 = LOOP_N(uBedN, 3);
  for (int i = 0; i < n3; i++) {
    float r = i == 0 ? 0.01 : i == 1 ? 0.024 : 0.05;
    vec2 hs = bedHs(q + sd * r, k.xy, lod + float(i) * 0.7);
    sh = max(sh, smoothstep(0.0, 0.004 + 0.12 * r, max(hs.x, hs.y) - y - r * te));
  }
  sun *= uKey.x * (1.0 - 0.85 * sh);
  vec3 hour = uBed / max(dot(uBed, vec3(0.3333)), 1e-3);
  float bright = dot(uBed, vec3(0.3333)) / 0.257;
  float nl = max(dot(n, uSunDir), 0.0);
  c = mix(dot(c, vec3(0.3, 0.55, 0.15)) * vec3(0.72, 1.06, 1.16), c, mix(0.35, 1.0, smoothstep(0.45, 0.9, bright))); // (moonlight: colours pale to its blue-green)
  return c * mix(vec3(1.0), hour, 0.35) * bright * ((0.38 + 0.2 * n.y) * mix(vec3(0.86, 0.95, 1.08), vec3(1.0), 0.5 + 0.5 * sun) * ao + (0.06 + 0.4 * nl) * sun * (0.55 + 0.45 * ao));
}
#endif

#if COVER == 4
// ---- the Volcano: magma, the rock it leaves as it cools, and ash (lava.js) ----
uniform sampler2DArray uMagS;  // the tile of its surface (lavaTileFrag: its passes)
uniform sampler2D uSegs; // the cracks, in straight pieces, two texels each: its ends; its half-width and its heat at each
uniform vec3 uMagT; // the tile's size (m), uAlong
uniform vec2 uMagRow; // their rows of the ramp: the magma's by how hot it is, the rock's
uniform vec4 uMag;  // how far the surface has run (m), the clock its crust gathers and breaks up by (s), how hot it runs (0 a calm day's), how much crust it carries (1)
uniform sampler2D uSkin; // where its crust has been torn (lavaTearFrag)
uniform vec4 uSkinK;
uniform vec4 uMagK; // its light on the land: on ash and rock, on what stands over them, how much of a glow lies in the finish, how dark the hour is (0 day .. 1 night)
vec4 magAt(int l, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(uMagS, vec3(uv, float(l)), dx, dy); }
// The cracks, from the lines they run along and not from a picture of them, so they are sharp however near the eye comes:
// how far from the nearest one's edge (m; less than 0 in it), how hot it is there
vec2 crackAt(vec2 xz, vec2 uv, float rag) {
  vec2 near = vec2(1.0, 0.0);
  ivec2 at = ivec2(floor(uv * vec2(textureSize(uChart, 0).xy) - 0.5));
  int was = -1, n = LOOP_N(uSegs, 4);
  for (int i = 0; i < n; i++) {
    int id = int(texelFetch(uChart, ivec3(at + ivec2(i & 1, i >> 1), 1), 0).a + 0.5) - 1;
    if (id < 0 || id == was) continue;
    was = id;
    vec4 s = texelFetch(uSegs, ivec2(0, id), 0), k = texelFetch(uSegs, ivec2(1, id), 0);
    vec2 ab = s.zw - s.xy, v = xz - s.xy;
    float t = clamp(dot(v, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0), d = length(v - ab * t) - mix(k.x, k.y, t) * (1.0 + rag);
    if (d < near.x) near = vec2(d, mix(k.z, k.w, t));
  }
  return near;
}
// whether a tuft stands between the ground at p and the eye (0..1). A crack goes dark there: as thin a line as that showed
// between the blades as a row of bright beads
float behindGrass(vec3 p) {
  vec2 back = (uCamPos.xz - p.xz) / max(uCamPos.y - p.y, 0.1); // (m along the ground to each m up)
  float k = 0.0;
  int n = LOOP_N(uCover, 6);
  for (int i = 0; i < n; i++) {
    float h = 0.1 + 0.18 * float(i); // (up to 1 m: as tall as Ashgrass stands)
    vec2 q = p.xz + back * h;
    float cut = clamp((textureLod(uMow, rectUv(q, uEditRect), 0.0).a - uNow) / max(uMowP.y, 1e-3), 0.0, 1.0);
    // (the cover's bake a few sizes down, for how far the blades lean out; what is mown hides nothing)
    k = max(k, smoothstep(-0.28, -0.05, textureLod(uCover, rectUv(q, uCoverRect), 3.0).g - uSandK.x - 0.12 * h) * (1.0 - cut));
  }
  return k;
}
vec3 rampAt(float t, float row) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), lutY(row)), 0.0).rgb; }
// The magma's surface at P (its own frame, carried along with it; dx, dy: a pixel there), d m in from its edge, rd m from the
// nearest rock, stir how much hotter than elsewhere what stands in it leaves it. Its middle runs as a raft: plates of
// dark crust with the magma bright in the gaps between them. At the sides, where it drags on the banks, round the rocks
// and behind them the crust never holds: there it runs open, and hottest.
// Gives how hot it is (0 cold crust .. 1), how much of it is crust, and how that lies (along, across)
float crustAge = 0.0; // (and how long since it formed: 0 just now .. 1)
vec4 magma(vec2 P, vec2 dx, vec2 dy, float d, float rd, float stir) {
  vec2 T = 1.0 / uMagT.xy;
  vec4 a = magAt(0, P * T, dx * T, dy * T);
  float raft = textureLod(uMagS, vec3(P * T * vec2(0.45, 0.6) + vec2(0.0, uMag.y * 0.0021), 0.0), 1.0).a;
  float marb = 0.62 * a.b + 0.38 * textureLod(uMagS, vec3(P * T * vec2(0.35, 0.8) + vec2(0.0, 0.37 - uMag.y * 0.0034), 0.0), 1.0).b;
  float side = 1.0 - smoothstep(0.04, 0.62, d + 0.36 * (marb - 0.5)), rim = 1.0 - smoothstep(0.0, 0.26, rd + 0.26 * (marb - 0.45));
  // (torn by a stroke: open and bright at first; then it dulls, and plates gather on it and close)
  float left = clamp((textureLod(uSkin, P / uSkinK.xy + vec2(0.0, 0.5), 0.0).r - uMag.y) / uSkinK.z, 0.0, 1.0);
  float torn = smoothstep(0.02, 0.6, left), fresh = smoothstep(0.78, 1.0, left);
  float hold = 0.62 * uMag.w + 1.1 * (raft - 0.5) - 0.95 * side - 0.8 * rim - 0.7 * stir - 0.5 * uMag.z - 1.9 * torn; // (how firmly the crust holds here: 1 closed .. 0 gone)
  float give = max(1.0 - hold, 0.0);
  // the gaps between the plates (here and there one has closed again); as the crust gives way the plates shrink from their edges, and fine cracks run across them
  float gap = 0.055 * give - 0.004 + 0.55 * pow(max(0.62 - hold, 0.0), 1.5), aa = fwidth(a.r);
  float open = 1.0 - smoothstep(gap - aa * 0.7, gap + aa * 0.7 + 0.004 + 0.035 * give, a.r);
  open = max(open, 0.8 * (1.0 - open) * (1.0 - open) * (1.0 - smoothstep(0.0, fwidth(a.g) + 0.009, a.g)) * smoothstep(0.7, 0.5, hold));
  // A plate's edge glows through where it is thinnest. It reaches further in on the side that opened last: there the skin is youngest
  float young = min(a.r, 0.55 * magAt(0, (P - vec2(0.085, 0.02)) * T, dx * T, dy * T).r);
  float thin = exp(-max(young - gap, 0.0) / (0.016 + 0.075 * give));
  // (the melt in a few broad tones, laid over one another as a brush would, not one smooth ramp)
  float hot = 0.5 + 0.34 * (marb - 0.38) + 0.2 * side + 0.16 * rim + 0.1 * clamp(stir, 0.0, 1.0) + 0.12 * uMag.z + 0.28 * fresh - 0.16 * torn * (1.0 - smoothstep(0.45, 0.85, left)), n = hot * 11.0;
  hot = mix(hot, (floor(n) + smoothstep(0.2, 0.8, fract(n))) / 11.0, 0.75);
  // (a gap no wider than a hand has cooled further than open magma)
  hot -= 0.14 * smoothstep(0.62, 0.95, hold);
  float temp = mix(0.05 + 0.43 * thin * smoothstep(1.35, 0.6, hold) + 0.04 * (marb - 0.5), hot, open);
  vec2 lie = magAt(1, P * T, dx * T, dy * T).rg;
  crustAge = smoothstep(0.02, 0.34, young - gap) * (0.6 + 0.8 * raft);
  return vec4(temp, 1.0 - open, lie);
}
void main() {
#ifdef SNOW_DIP
  gl_FragDepth = gl_FragCoord.z;
#endif
  vec4 dyn = dynAt(vXZ), rk = rockField(vXZ);
  float rd = 0.6 - rk.r;
  dyn.g *= 1.0 - 0.85 * rk.g;
  vec3 hp = vWP, n = normalize(vN);
  bool cut = uSnowC.w > 0.0 && nearCleared(vXZ);
#ifdef SNOW_DIP
  if (cut) hp = dipHit();
  if (hp != vWP) {
    float k = length(hp - uCamPos) / length(vWP - uCamPos), A = (uClip.y + uClip.x) / (uClip.y - uClip.x);
    gl_FragDepth = 0.5 * (A - (A - (2.0 * gl_FragCoord.z - 1.0)) / k) + 0.5;
  }
#endif
  vec2 xz = hp.xz, cuv = rectUv(xz, uChartR);
  vec4 c0 = textureLod(uChart, vec3(cuv, 0.0), 0.0), c1 = textureLod(uChart, vec3(cuv, 1.0), 0.0), L = textureLod(uFlyL, cuv, 0.0);
  // (it has risen: its edge lies further out. And where it has been and gone, the ash it took is only slowly laid again)
  vec2 lobe = textureLod(uChart, vec3(cuv, 2.0), 0.0).rg;
  float been = c0.r - lavaReach(uMagL.y, lobe);
  c0.g -= 1.2 * (smoothstep(0.25, 1.35, c0.r) - smoothstep(0.25, 1.35, been)) + 0.5 * smoothstep(0.04, -0.04, been) * step(1e-4, uMagL.y);
  c0.r -= lavaReach(uMagL.x, lobe);
  vec2 P = vec2(c1.r + uMagT.z * xz.x - uMag.x, c1.g), Px = dFdx(P), Py = dFdy(P), Bx = dFdx(vXZ), By = dFdy(vXZ);
  float we = max(fwidth(c0.r), 1e-4), wc = max(max(length(Bx), length(By)), 1e-4);
  float dim = 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(hp - uCamPos))); // (the painter's darker foreground)
  // where the light it sheds comes from
  vec2 from = L.ba / (length(L.ba) + 0.02);
  vec3 c = vec3(0.0), face = n;
  float glow = 0.0, on = smoothstep(0.5 * we, -0.5 * we, c0.r);
  if (on < 1.0) {
    // ---- the land: rock, and ash lying over it ----
    // the rock is what the magma left: broken into blocks, each with its own flat top, tipped its own way
    const mat2 TURN = mat2(0.78, 0.6258, -0.6258, 0.78);
    vec2 T = 1.0 / uMagT.xy, q = TURN * xz * T, qx = TURN * Bx * T, qy = TURN * By * T;
    vec4 bk = magAt(2, q, qx, qy);
    vec2 tip = magAt(1, q, qx, qy).ba * TURN;
    vec4 cv = coverAt(xz, n);
    float lit = dyn.g * (1.0 - (0.2 + 0.7 * uSandW.x) * tuftShade(xz, dyn.b, true));
    vec2 g = cv.ba + tip * 0.8;
    vec3 rn = normalize(vec3(-g.x, 1.0, -g.y));
    float near = exp(-max(c0.r, 0.0) / 0.5);
    float rt = 0.4 + 0.24 * (bk.r - 0.5) - 0.16 * exp(-bk.b / 0.03) + (dot(rn, uSunDir) - uSunDir.y) * 0.55 * uKey.x * mix(0.3, 1.0, lit) * uSandW.x - (1.0 - lit) * 0.12 - 0.12 * near;
    vec3 rock = rampAt(rt - dim, uMagRow.y);
    // the ash: as the Dunes' sand
    vec3 tr = cut && nearCleared(xz) ? trenchAt(xz) : vec3(0.0);
    vec4 sd = sandTone(xz, n, dyn, true, vec3(tr.xy * 2.0, tr.z)); // (its walls as if twice as steep: the light through the smoke is soft)
    // (it lies where the rock lets it: over the low blocks first, none on a steep side)
    float steep = length(n.xz) / max(n.y, 0.1);
    float lies = smoothstep(-0.1, 0.1, c0.g - 0.85 * (bk.r - 0.5) - 0.2 * (bk.a - 0.5) - 1.6 * smoothstep(0.32, 0.85, steep));
    // (what a stroke turns up from under the surface has not bleached yet: in the smoke's flat light a groove shows by that as much as by its shape)
    vec3 ash = rampAt(sd.x - dim + 0.05 * (bk.a - 0.5) - 0.11 * smoothstep(0.1, 0.8, tr.z + 0.5 * (bk.a - 0.5) * tr.z) + brushRing(xz) * 0.22, uSnowC.y);
    c = mix(rock, ash, lies);
    g = mix(g, sd.zw, lies);
    face = normalize(vec3(-g.x, 1.0, -g.y));
    c *= 1.0 - 0.45 * exp(-max(rd, 0.0) / 0.06);
    c *= skyLit(face, mix(lit, sd.y, lies));
    // (where a tuft burns, or has: black with its soot, and lit by its flames)
    vec3 fr = fireAt(xz + 0.16 * (vec2(bk.a, bk.r) - 0.5));
    c = mix(c, rampAt(0.12 + 0.1 * bk.a, uMagRow.y), 0.72 * fr.y * smoothstep(0.2, 0.7, bk.a + 0.4 * fr.y));
    c += (0.35 + c) * vec3(1.0, 0.36, 0.1) * min(fr.z, 1.2) * mix(0.22, 0.62, uMagK.w);
    // the magma's light on it: low, from the side, so what faces it takes it and what turns away has none
    float f = L.r * clamp(0.36 - 1.1 * dot(g, from), 0.0, 1.35);
    c += vec3(1.0, 0.34, 0.085) * f * uMagK.x * mix(0.3, 0.62, lies);
    // the banks' feet are hot themselves, and glow a dull red
    float foot = 0.5 * exp(-max(c0.r, 0.0) / 0.045) * (0.7 + 0.6 * bk.r);
    // ---- the cracks: magma a little way down ----
    float t = foot;
    if (c0.b < 0.16) {
      vec2 ck = crackAt(xz, cuv, 0.7 * (bk.a - 0.5));
      ck.y = mix(ck.y, min(ck.y, 0.16), behindGrass(hp));
      float beat = 0.86 + 0.14 * sin(uMag.y * 0.5 + 12.5664 * textureLod(uMagS, vec3(xz * 0.031, 0.0), 2.0).a);
      float in_ = smoothstep(0.6 * wc, -0.6 * wc, ck.x) * smoothstep(0.03, 0.25, ck.y);
      // (it opens a dark lip in the ash, and glows a little on its walls before the magma itself)
      c *= 1.0 - (0.25 + 0.4 * ck.y) * exp(-max(ck.x, 0.0) / (0.006 + 0.024 * ck.y * ck.y)) * smoothstep(0.0, 0.3, ck.y);
      float ct = ck.y * beat * (0.48 + 0.34 * smoothstep(0.0, -0.03, ck.x)), warm = ck.y * beat * exp(-max(ck.x, 0.0) / 0.014) * 0.36;
      t = max(foot, max(warm, in_ * ct));
    }
    float e = smoothstep(0.1, 0.42, t);
    c = mix(c, rampAt(t, uMagRow.x), e);
    glow = e * smoothstep(0.2, 0.75, t);
  }
  if (on > 0.0) {
    vec4 m = magma(P, Px, Py, max(-c0.r, 0.0), max(rd, 0.0), c1.b);
    // its crust: as the banks' rock, blacker, lit by the sky and by the glow between its plates
    float s = lavaDC(xz.x);
    vec2 along = normalize(vec2(1.0, s)), g = along * m.z + vec2(-along.y, along.x) * m.w;
    vec3 cn = normalize(vec3(-g.x, 1.0, -g.y));
    float ct = 0.24 + 0.16 * crustAge + (dot(cn, uSunDir) - uSunDir.y) * 0.8 * uKey.x * mix(0.35, 1.0, dyn.g) * uSandW.x - (1.0 - dyn.g) * 0.1;
    vec3 crust = rampAt(ct - dim, uMagRow.y) * skyLit(cn, dyn.g);
    crust += vec3(1.0, 0.3, 0.07) * uMagK.x * (0.05 + 0.1 * m.x);
    float e = smoothstep(0.1, 0.4, m.x);
    vec3 mc = mix(crust, rampAt(m.x, uMagRow.x), e);
    c = mix(c, mc, on);
    glow = mix(glow, e * smoothstep(0.25, 0.8, m.x), on);
  }
  float edge = smoothstep(0.9, 1.0, length(vXZ - uGroundOrigin) / uGroundR), fog = max(fogAt(vWP), edge);
  o = vec4(mix(c, uBg, fog), 1.0 - glow * (1.0 - fog));
}
#elif COVER == 5
${MINERAL}// ---- the Exotic Dunes: sand, and the mineral the wind has drawn out over it (exotic.js, formations.js) ----
uniform sampler2D uMin; // where it lies (mineralFrag)
uniform vec4 uMinR;
void main() {
#ifdef SNOW_DIP
  gl_FragDepth = gl_FragCoord.z;
#endif
  vec4 dyn = dynAt(vXZ), rk = rockField(vXZ);
  float rd = 0.6 - rk.r;
  dyn.g *= 1.0 - 0.94 * rk.g;
  vec3 hp = vWP, n = normalize(vN);
  bool cut = uSnowC.w > 0.0 && nearCleared(vXZ);
#ifdef SNOW_DIP
  if (cut) hp = dipHit();
  if (hp != vWP) {
    float k = length(hp - uCamPos) / length(vWP - uCamPos), A = (uClip.y + uClip.x) / (uClip.y - uClip.x);
    gl_FragDepth = 0.5 * (A - (A - (2.0 * gl_FragCoord.z - 1.0)) / k) + 0.5;
  }
#endif
  vec2 xz = hp.xz;
  float px = max(length(fwidth(vXZ)), 1e-4);
  float dim = 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(hp - uCamPos))) - brushRing(xz) * 0.22; // (the painter's darker foreground; and the brush)
  vec3 tr = cut && nearCleared(xz) ? trenchAt(xz) : vec3(0.0);
  vec4 sd = sandTone(xz, n, dyn, true, tr);
  float lit = sd.y;
  // (and long faint lines the wind has drawn in the sand (uSandW.w). Where the ramp turns from the sand's colour to the shade's they
  // would come out as hard stripes: so hardly any in a shadow, whose tone may lie just there, as under a storm's weak sun, and
  // few after dark, when the open sand's does)
  vec2 q = vec2(dot(xz, uWindDir), dot(xz, vec2(-uWindDir.y, uWindDir.x)));
  float line = 0.55 * (texture(uSandN, vec2(q.x * 0.016, q.y * 0.3 + 0.008 * q.x)).g - 0.5) + 0.45 * (texture(uSandN, vec2(q.x * 0.024, q.y * 0.36 + 0.011 * q.x + 0.37)).r - 0.5);
  vec3 c = rampAt(sd.x - dim + uSandW.w * line * (1.0 - tr.z) * mix(0.15, 1.0, lit), uSnowC.y);
  // ---- the mineral ----
  // it thins out at its edges grain by grain; a stroke rakes it aside, into a rim along either side, and it comes back
  // as it was laid, its longest tongues first
  vec4 m = texture(uMin, rectUv(xz, uMinR)), lie = lieAt(xz, m);
  float rake = tr.z * tr.z * (3.0 - 2.0 * tr.z), rim = 4.0 * tr.z * (1.0 - tr.z), thick = lie.y;
  float lies = smoothstep(-0.05, 0.09, lie.x - 1.5 * rake + 0.2 * rim * smoothstep(-0.25, 0.1, m.r)) * inside(rectUv(xz, uMinR), 0.02);
  vec2 g = sd.zw + 0.5 * m.ba * thick;
  vec3 face = normalize(vec3(-g.x, 1.0, -g.y));
  float film = filmAt(face, hp, dyn.r, lie.z);
  float mt = uSandW.y - 0.25 + 0.12 * (clamp(film, 0.0, 1.0) - 0.4) + lie.w + (dot(face, uSunDir) - uSunDir.y) * 0.5 * uKey.x * uSandW.x * mix(0.2, 1.0, lit) - (1.0 - lit) * uMinK.z + 0.08 * rim;
  c = mix(c, mineralAt(mt - dim, film), 0.94 * lies);
  // dark close in against the rocks, less where the light gets in
  c *= 1.0 - mix(0.42, 0.2, lit) * exp(-max(rd, 0.0) / 0.055);
  c *= skyLit(mix(normalize(vec3(-sd.z, 1.0, -sd.w)), face, lies), lit);
  c += sparkle(xz, hp, px, lit) * lies;
  // after dark it glows, brightest where it lies thick and where it has just been stirred, and lights the sand by it; and a
  // rock's touch runs on out into it
  float gl = uMinK.w * lies * (0.3 + 0.7 * thick) * (1.0 + 1.5 * rim), spill = uMinK.w * textureLod(uFlyL, rectUv(xz, uFlyR), 0.0).r * (1.0 - lies);
  c += (1.0 - c) * (glowOf(xz, film) * gl * (0.75 + 0.9 * lie.w) + uMinG * vec3(0.3, 0.27, 0.8) * spill * 0.4);
  vec2 wake = touched(hp, 0.3 * lie.w) * lies * 0.6;
  c = mix(mix(c, AFTER, 0.42 * wake.y), WAKE, 0.8 * wake.x);
  float edge = smoothstep(0.9, 1.0, length(vXZ - uGroundOrigin) / uGroundR), fog = max(fogAt(vWP), edge);
  o = vec4(mix(c, uBg, fog), 1.0 - clamp(gl * 0.6 + 0.75 * wake.x + 0.2 * wake.y, 0.0, 0.9) * (1.0 - fog));
}
#elif COVER == 6
${TNOISE}${SALTY}// ---- the Exotic Stream: pale sand along the water, and the pink salt beyond it ----
uniform float uTime;
uniform vec3 uMinRow; // the ramp's rows: the salt where it is deep, where it is light, and the water's
uniform vec4 uMinK;   // how deep the pink's colour is (0 as it is), how far a stroke stirs it, how much white crust, how strongly it glows (0 by day)
uniform vec3 uMinG;   // (what its glow is tinted with)
vec3 rampAt(float t, float row) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), lutY(row)), 0.0).rgb; }
void main() {
#ifdef SNOW_DIP
  gl_FragDepth = gl_FragCoord.z;
#endif
  vec4 dyn = dynAt(vXZ);
  vec3 hp = vWP, n = normalize(vN);
  bool cut = uSnowC.w > 0.0 && nearCleared(vXZ);
#ifdef SNOW_DIP
  if (cut) hp = dipHit();
  if (hp != vWP) {
    float k = length(hp - uCamPos) / length(vWP - uCamPos), A = (uClip.y + uClip.x) / (uClip.y - uClip.x);
    gl_FragDepth = 0.5 * (A - (A - (2.0 * gl_FragCoord.z - 1.0)) / k) + 0.5;
  }
#endif
  vec2 xz = hp.xz;
  float dim = 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(hp - uCamPos))) - brushRing(xz) * 0.22; // (the painter's darker foreground; and the brush)
  vec3 tr = cut && nearCleared(xz) ? trenchAt(xz) : vec3(0.0);
  float high = hp.y - uMarsh.y;
  sandUnder = smoothstep(0.03, -0.03, high);
  vec4 sd = sandTone(xz, n, dyn, true, tr), s = saltAt(xz, xz + STREAM_LAND);
  float lit = sd.y, t = sd.x - dim;
  vec3 face = normalize(vec3(-sd.z, 1.0, -sd.w));
  // (three sizes of soft patches, for everything that varies)
  float big = texture(uSandN, xz * 0.013 + 0.31).g - 0.5, mid = texture(uSandN, xz * 0.047 + 0.67).g - 0.5, fine = texture(uSandN, xz * 0.21).r - 0.5;
  // ---- the sand ----
  vec3 c = rampAt(t + 0.1 * mid, uSnowC.y);
  // ---- the salt ----
  float into = s.y + 0.5 * mid + 0.16 * fine, lies = smoothstep(-0.16, 0.34, into);
  // (one pink, going over slowly, across many metres, from light zones to deep ones and back; lightest toward its shore)
  vec2 zp = xz + STREAM_LAND;
  float zone = 0.7 * tnoise(zp * 0.1 + vec2(13.0, 4.0)) + 0.3 * tnoise(zp * 0.23 + vec2(2.0, 17.0)) + 0.12 * smoothstep(0.0, 5.0, s.y) - 0.06;
  float hot = smoothstep(0.22, 0.78, zone + 0.12 * mid), pt = t - 0.2 - uMinK.x - 0.05 * smoothstep(-0.2, 0.7, s.z) + 0.3 * big + 0.16 * mid + 0.05 * fine;
  if (lies > 0.0) {
    vec3 pink = mix(rampAt(pt, uMinRow.y), rampAt(pt, uMinRow.x), hot);
    // (toward its shore it thins out over the sand, and is coral there)
    vec3 coral = rampAt(pt + 0.1, uSnowC.y) * mix(vec3(1.0, 0.76, 0.78), vec3(0.97, 0.66, 0.71), hot);
    pink = mix(coral, pink, smoothstep(-0.1, 0.55, into + 0.4 * big));
    // what a stroke turns up: paler and deeper salt from under it, run through one another in swirls
    if (tr.z > 0.0) {
      vec2 q = xz + 0.5 * (vec2(texture(uSandN, xz * 0.11).g, texture(uSandN, xz * 0.11 + 0.5).g) - 0.5);
      float m = texture(uSandN, q * 0.19 + 0.13).g - 0.5 + 0.4 * fine;
      vec3 deep = mix(mix(rampAt(pt - 0.03, uMinRow.y), rampAt(pt, uMinRow.x), 0.5), rampAt(pt - 0.12, uMinRow.x), hot);
      vec3 pale = mix(rampAt(pt + 0.17, uMinRow.y), mix(rampAt(pt + 0.18, uMinRow.x), rampAt(pt + 0.08, uMinRow.y), 0.5), hot);
      pink = mix(pink, mix(deep, pale, smoothstep(-0.22, 0.22, m)), min(0.85 * uMinK.y, 1.0) * smoothstep(0.1, 0.75, tr.z));
    }
    c = mix(c, pink, lies);
  }
  // ---- the crust ----
  // where the water has stood and dried the salt has come out white: along the waterline, and along the pink's shore, in soft broken bands
  float at1 = s.x + 0.3 * mid, at2 = into + 0.3;
  float crust = smoothstep(0.05, 0.16, at1) * (1.0 - smoothstep(0.24, 0.5, at1)) * smoothstep(-0.16, 0.1, big + 0.6 * mid + 0.3 * fine + 0.06);
  crust = max(crust, 0.85 * smoothstep(-0.2, 0.0, at2) * (1.0 - smoothstep(0.05, 0.3, at2)) * smoothstep(-0.1, 0.14, 0.05 - big + 0.6 * fine));
  crust *= (1.0 - smoothstep(0.2, 0.7, tr.z)) * smoothstep(0.0, 0.03, high) * uMinK.z;
  c = mix(c, mix(rampAt(t + 0.16, uSnowC.y), vec3(dot(rampAt(t + 0.2, uSnowC.y), vec3(0.3, 0.5, 0.2))) * vec3(1.06, 1.03, 1.03), 0.6), 0.9 * clamp(crust, 0.0, 1.0));
  // the ground at the water is wet, a few centimetres up
  float wet = smoothstep(0.012 + 0.05 * (fine + 0.5) * uEdgeK.y, 0.004, high) * smoothstep(-0.16, -0.02, high) * min(uEdgeK.y, 1.0);
  c *= mix(vec3(1.0), vec3(0.86, 0.77, 0.73), wet);
  c *= skyLit(face, lit);
  // after dark the salt gives off a faint light, in a slow swell, brighter where it has just been stirred
  float swell = texture(uSandN, (xz - uWindDir * uTime * 0.12) * 0.021).g;
  float gl = uMinK.w * lies * (0.35 + 0.9 * swell) * (1.0 + 1.6 * tr.z);
  c += (1.0 - c) * uMinG * mix(vec3(0.76, 0.42, 0.64), vec3(0.8, 0.28, 0.55), hot) * gl;
  float edge = smoothstep(0.9, 1.0, length(vXZ - uGroundOrigin) / uGroundR), fog = max(fogAt(vWP), edge);
  o = vec4(mix(c, uBg, fog), 1.0 - clamp(gl * 0.6, 0.0, 0.9) * (1.0 - fog));
}
#elif COVER == 7
${TNOISE}${SURF}// ---- the Beach: pale sand, darker where the sea or the rain has wet it. (The water, its foam and the shine it leaves on the sand are drawn after the scene: seaFrag) ----
uniform sampler2D uSeaWet; // (seaWetFrag)
// how wet the waves have left it at xz (x: paling all the while as it dries, sooner in some patches than in others), and how smooth (y)
vec2 soakedAt(vec2 xz) {
  // (the wet creeps a little way into the sand beside it: its edge is soft, and nowhere quite straight)
  vec2 w = vec2(0.0);
  vec2 at = xz + 0.1 * (vec2(texture(uSandN, xz * 0.31).g, texture(uSandN, xz * 0.31 + 0.5).g) - 0.5);
  int n = textureSize(uSeaWet, 0).x > 0 ? 8 : 0; // (as LOOP_N)
  for (int i = 0; i < n; i++) {
    float a = float(i) * 0.785398;
    w += 0.125 * textureLod(uSeaWet, clamp((at + vec2(cos(a), sin(a)) * ((i & 1) > 0 ? 0.13 : 0.06) - uShoreRect.xy) / uShoreRect.zw, vec2(0.002), vec2(0.998)), 0.0).rg;
  }
  float wait = 0.6 * (texture(uSandN, xz * 0.043 + 0.7).g + 0.45 * texture(uSandN, xz * 0.21).g - 0.72);
  return vec2(smoothstep(0.08, 0.95, w.x - wait * (1.0 - w.x)) * min(w.x * 4.0, 1.0), smoothstep(0.1, 0.45, w.y));
}
vec3 rampAt(float t, float row) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), lutY(row)), 0.0).rgb; }
void main() {
#ifdef SNOW_DIP
  gl_FragDepth = gl_FragCoord.z;
#endif
  vec4 dyn = dynAt(vXZ), rk = rockField(vXZ);
  float rd = 0.6 - rk.r, px = length(fwidth(vXZ)); // (m from the nearest boulder; how wide a pixel is here)
  dyn.g *= 1.0 - 0.85 * rk.g;
  vec3 hp = vWP, n = normalize(vN);
  bool cut = uSnowC.w > 0.0 && nearCleared(vXZ);
#ifdef SNOW_DIP
  if (cut) hp = dipHit();
  if (hp != vWP) {
    float k = length(hp - uCamPos) / length(vWP - uCamPos), A = (uClip.y + uClip.x) / (uClip.y - uClip.x);
    gl_FragDepth = 0.5 * (A - (A - (2.0 * gl_FragCoord.z - 1.0)) / k) + 0.5;
  }
#endif
  vec2 xz = hp.xz;
  float dim = 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(hp - uCamPos))) - brushRing(xz) * 0.22; // (the painter's darker foreground; and the brush)
  vec3 tr = cut && nearCleared(xz) ? trenchAt(xz) : vec3(0.0);
  // (three sizes of soft patches, for everything that varies)
  float big = texture(uSandN, xz * 0.013 + 0.31).g - 0.5, mid = texture(uSandN, xz * 0.047 + 0.67).g - 0.5, fine = texture(uSandN, xz * 0.21).r - 0.5;
  float high = vWP.y - uMarsh.y, sea = seaward(shoreAt(xz));
  // ---- how wet it is ----
  // (what the waves have touched, till it has dried)
  vec2 soak = soakedAt(xz);
  float washed = soak.x;
  rainedOn(xz, hp.y, px);
  float near = (1.0 - smoothstep(0.01, 0.02, px)) * smoothstep(-0.02, 0.01, high);
  vec4 dl = dropsLanding(xz, near) * near;
  sandBeaten *= smoothstep(-0.05, 0.0, high);
  sandWet = max(sandWet, 0.85 * dl.z) * smoothstep(-0.02, 0.01, high);
  sandUnder = max(soak.y, smoothstep(0.03, -0.03, high)); // (no ripples of the wind's where the sea has been)
  // ---- the sand ----
  vec4 sd = sandTone(xz, n, dyn, true, tr);
  float lit = sd.y, t = sd.x - dim + 0.12 * mid + 0.09 * big;
  vec3 face = normalize(vec3(-sd.z, 1.0, -sd.w));
  // (wet, it is mauve: a colour of its own, mixed in; and paler again under water, where the light plays on it)
  float wet = washed * mix(1.0, 0.35, smoothstep(0.0, mix(-0.07, -0.16, sea), high)), soaked = smoothstep(0.4, 1.0, uDamp.x);
  float rained = sandWet * mix(0.82, 1.0, soaked);
  float byRain = smoothstep(-0.25, 0.45, rained - wet); // (what the rain wets is a plain grey-brown: all of the bar in mauve looked like another planet's)
  wet = max(wet, rained);
  wet = max(wet, 0.5 * smoothstep(0.3 + 0.25 * fine, 0.85 + 0.25 * fine, tr.z)); // (a hand down it is damp: raked up, it shows)
  // (and in the rain what the sea wets is that too, only darker)
  vec3 bySea = mix(rampAt(t - 0.34, uSnowC.y) * vec3(0.9, 0.9, 0.955), rampAt(t - 0.27, uSnowC.y) * vec3(0.79, 0.805, 0.795), 0.8 * soaked * smoothstep(0.0, 0.5, uDamp.y));
  vec3 c = mix(rampAt(t, uSnowC.y), mix(bySea, rampAt(t - 0.25, uSnowC.y) * vec3(0.87, 0.885, 0.86), byRain), wet);
  c *= mix(vec3(1.02, 1.0, 0.96), vec3(0.985, 1.0, 1.02), smoothstep(-0.3, 0.3, big)); // (a little warmer here, cooler there)
  c *= 1.0 + 0.07 * dl.w * (1.0 - wet);
  c *= 1.0 - 0.45 * exp(-max(rd, 0.0) / 0.06); // (dark close in against a boulder)
  c *= skyLit(face, lit);
  float edge = smoothstep(0.9, 1.0, length(vXZ - uGroundOrigin) / uGroundR), fog = max(fogAt(vWP), edge);
  o = vec4(mix(c, uBg, fog), 0.0); // (0: so the picture's a is how much of a pixel what stands on the sand covers, for seaFrag)
}
#else
#ifdef LOWER
in vec4 vRim; // (how far off its end is (m); how high it lies over its pool (m); how open; how much sun)
uniform vec4 uStoneR; // (the ramps' rows of the rock that stands on it: stones.js)
// Points strewn through the space, each the middle of a facet: what is random of the nearest one to q; gap: how far it is to where the next begins
vec3 facetAt(vec3 q, out float gap) {
  vec3 from = floor(q - 0.5), own = vec3(0.5);
  float a = 9.0, b = 9.0;
  int n = LOOP_N(uLut, 8);
  for (int k = 0; k < n; k++) {
    vec3 c = from + vec3(k & 1, (k >> 1) & 1, k >> 2), h = fract(c * vec3(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yxz + 33.33);
    h = fract((h.xxy + h.yxx) * h.zyx);
    vec3 d = q - c - 0.5 - 0.66 * (h - 0.5);
    float l = dot(d, d);
    if (l < a) { b = a; a = l; own = h; } else if (l < b) b = l;
  }
  gap = sqrt(b) - sqrt(a);
  return own;
}
#endif
void main() {
#ifdef SNOW_DIP
  gl_FragDepth = gl_FragCoord.z;
#endif
#ifdef RIM
  // (the snow ends where the rock under it falls away: cliff.js)
#ifdef LOWER
  if (vRim.x < 0.0) discard; // (where the rock under it breaks off)
  const float inland1 = 9.0, onRock = -1.0;
#else
  float inland1 = rimPlan(vXZ).a, onRock = -1.0;
#ifdef FALLS
  if (inland1 < -1.5 || vWP.y < -1.35) discard; // (nor drawn out down the drop)
#endif
#endif
#ifndef LOWER
  if (inland1 < 2.5) {
    vec2 a = vec2(0.05, 0.02); // (four looks at it: the snow's edge would show the picture's points as steps)
    onRock = length(vXZ) < 31.0 ? 0.25 * (rimTop(vXZ + a) + rimTop(vXZ - a) + rimTop(vXZ + vec2(-a.y, a.x)) + rimTop(vXZ + vec2(a.y, -a.x))) : inland1 < 0.0 ? -1.0 : -0.3;
    if (inland1 < 1.5 && onRock < -0.34) discard;
  }
#endif
#endif
  vec4 dyn = dynAt(vXZ);
#if COVER == 3 || defined(STONY)
  vec4 rk = rockField(vXZ);
  float rd = 0.6 - rk.r; // (m from the nearest rock)
#ifdef FALLS
  rd = mix(0.6, rd, smoothstep(0.6, 2.0, inland1)); // (the rock under its rim is one with it: no gap is dark there)
#endif
#if defined(STONY) && COVER != 0
  vec4 join = joinAt(vXZ);
  // (where what lies on a rock comes down to the ground it shades no strip of that right at its foot: only what is in its shade a stride off as well)
  if (join.r > 0.0) rk.g = mix(rk.g, min(rk.g, rockField(vXZ - 0.3 * join.ba / max(length(join.ba), 0.02)).g), join.r);
#endif
  dyn.g *= 1.0 - 0.85 * rk.g;
#endif
#ifdef LOWER
  dyn.g *= mix(1.0, 0.12 + 0.88 * vRim.w, uKey.x); // (the walls' and the islets' own shade)
#endif
  vec4 pf = paintAt(vXZ);
  vec3 mw = mowAt(vXZ, uMowP.y);
#if COVER != 1
  // the plants' shadows on it: where it lies open (mown, or while a sowing comes up; under a standing sward it is dark
  // already), and on the snow and the bare banks
  float csh = castShade(vXZ, 0.0) * uCastK.x, sunny = dyn.g * (1.0 - csh);
  Plant hp0 = plantAt(vXZ);
  float young = max(hp0.cut, 1.0 - smoothstep(0.3, 0.9, hp0.age / spRow(hp0.id, 1).x));
  float bare = max(1.0 - mw.x, young);
  dyn.g *= 1.0 - 0.6 * csh * bare; // (the ground there is its dark root layer already)
#else
  const float bare = 0.0;
#endif
  float base = baseTone(pf.r, vN, dyn);
  float root = base - uLight.w * 0.9 + (1.0 - mw.x) * uStub2.y; // (mown, the light gets down to it)
  float sun = mix(0.2, 1.0, dyn.g);
  float canopy = base + uLight.z * 0.6 + sheenAt(pf, dyn, camDirXZ(vXZ)) * 0.7 * sun + dyn.r * uLight2.x * 0.5 * sun;
  // the grass's shadows: where it is mown (its roots are dark enough where it stands), and on the canopy it stands in for
  if (uGrassK.x > 0.0) {
    vec2 gs = grassShAt(vXZ);
    root -= 0.55 * (1.0 - bare * step(0.001, uCastK.x)) * uGrassK.x * mix(0.3, 1.0, dyn.g) * shadeUnder(gs.r - gs.g * 1.12);
    canopy -= uGrassK.x * grassShade(vXZ, gs.g * 0.75, gs.g, dyn);
  }
  float nz = nearZone(vXZ) * mix(0.35, 1.0, keepAt(vXZ));
  float k = mix(0.65, 1.0, 1.0 - farZone(vXZ)) * (1.0 - nz);
  // the ground under a fresh sowing keeps the old grass's colour and turns to the new species' as
  // its plants fill in (over the first 40% of their grow time)
  vec3 gs = groundSpecies(vXZ);
  float dom = gs.z > 0.5 ? gs.y : gs.x;
  // under a low carpet (clover) the gaps show its lower leaves, not the deep roots of a sward: nearly
  // the canopy's tone, so a clover patch is no darker (nor bluer) than the grass around it
  if (abs(spRow(dom, 4).z - 3.0) < 0.5) k = max(k, 0.8);
  float tone = mix(root, canopy, k) + brushRing(vXZ) * 0.22 + rayLift(vWP, dyn);
#if COVER == 0
  tone -= uRain.x * 0.1; // (the Meadow in the rain: as wet as its grass)
  vec3 flySky = vec3(1.0);
  flyLight(tone, flySky, vXZ, k * 0.35, mix(0.22, 0.85, max(bare, k)));
#endif
  float gx = clamp(tone, 0.002, 0.998);
  vec3 c = mix(texture(uLut, vec2(gx, lutY(spRow(gs.x, 2).x))).rgb, texture(uLut, vec2(gx, lutY(spRow(gs.y, 2).x))).rgb, gs.z);
  // a mown path through snow, or a raked groove in the sand, is a real trench (uSnowC.w m deep,
  // shallower in thin snow): traced per pixel (dipHit) so what was cut stands on its floor and its
  // walls hide what is behind them. Its edge is read smoothly.
  vec3 hp = vWP;
  bool cut = uSnowC.w > 0.0 && nearCleared(vXZ);
#ifdef SNOW_DIP
  if (cut) hp = dipHit();
  if (hp != vWP) {
    float k = length(hp - uCamPos) / length(vWP - uCamPos); // view depth grows along the ray in step
    float A = (uClip.y + uClip.x) / (uClip.y - uClip.x);
    gl_FragDepth = 0.5 * (A - (A - (2.0 * gl_FragCoord.z - 1.0)) / k) + 0.5;
  }
#endif
  vec2 xz = hp.xz;
  vec3 face = normalize(vN); // the way the surface drawn faces
#ifdef FALLS
  face = normalize(mix(vec3(0.0, 1.0, 0.0), face, smoothstep(0.8, 2.2, inland1))); // (at its rim the land's own picture has it falling away already)
#endif
#ifdef SOIL
  {
    // Bare ground: soil and gravel, where the grass is thin and close in round the rocks, in soft ragged patches. Three plain tones of it, and the
    // light on it as on the land
    float ragged = 0.62 * sfbm(xz * 1.3 + 3.0) + 0.38 * sfbm(xz * 4.6 + 9.0), broad = sfbm(xz * 0.5 + 17.0);
    float soil = smoothstep(-0.1, 0.12, 0.66 - pf.a - 1.1 * (ragged - 0.5));
    soil = max(soil, (1.0 - smoothstep(0.02, 0.07 + 0.16 * sfbm(xz * 3.1 + 1.0), rd)) * 0.9);
#ifdef LOWER
    soil = max(soil, smoothstep(0.86, 0.74, vN.y / length(vN)));
#endif
    float st = 0.53 + ((dot(face, uSunDir) - uSunDir.y) * uKey.x) * 0.5 * mix(0.3, 1.0, dyn.g) - 0.24 * (1.0 - dyn.g) + 0.2 * (broad - 0.5) + uStony.w * 0.3 * (sfbm(xz * 7.0 + 5.0) - 0.5);
    st = mix(st, (floor(st * 8.0) + smoothstep(0.2, 0.8, fract(st * 8.0))) / 8.0, 0.5);
    st -= uRain.x * 0.12 + 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(hp - uCamPos)));
    st += brushRing(xz) * 0.22 + rayLift(hp, dyn);
    vec3 sc = texture(uLut, vec2(clamp(st, 0.002, 0.998), lutY(uStony.z))).rgb;
#ifdef FALLS
    // the plateau of the falls: over the bare ground low, yellow-green moss in broad cushions, and between them the old lava lies open, smooth and dark
    {
      float warm = 0.0, cushion = 0.6 * sfbm(xz * 0.62 + 21.0) + 0.4 * sfbm(xz * 1.9 + 6.0), stone1 = smoothstep(0.55, 0.62, 0.7 * sfbm(xz * 0.46 + 31.0) + 0.3 * ragged);
#ifdef LOWER
      // (the steep sides of its ledges: there is rock of the kit before the most of them, and this shows in the gaps between: painted as that is, in facets, each turned its own way)
      float sheer = smoothstep(0.84, 0.7, vN.y / length(vN));
      vec3 wall = vec3(0.0);
      if (sheer > 0.0) {
        vec2 q1 = abs(vN.x) > abs(vN.z) ? vec2(xz.y, vWP.y) : vec2(xz.x, vWP.y);
        float gap, gap2, m1 = sfbm(q1 * 0.9 + 4.0) - 0.5, m2 = sfbm(q1 * vec2(2.6, 1.7) + 17.0) - 0.5;
        vec3 big = facetAt(vWP / vec3(0.66, 1.25, 0.66) + 0.5 * m1, gap), small = facetAt(vWP / vec3(0.27, 0.46, 0.27) + 0.4 * m2 + 7.0, gap2);
        vec3 out1 = normalize(vec3(vN.x, 0.18 * length(vN.xz), vN.z)), turned = normalize(out1 + 1.25 * (big - 0.5) + 0.5 * (small - 0.5));
        float nl = dot(turned, uSunDir), lit = dyn.g * smoothstep(-0.02, 0.2, nl) * uKey.x;
        float wt = mix(0.27 + 0.15 * turned.y, 0.56 + 0.29 * max(nl, 0.0), lit) + 0.09 * (big.x - 0.5) + 0.07 * (small.y - 0.5) + 0.22 * m1 + 0.14 * m2;
        wt -= (0.12 * smoothstep(0.10, 0.0, gap) * smoothstep(0.35, 0.6, big.y) + 0.05 * smoothstep(0.12, 0.0, gap2)) * (0.7 + 0.5 * lit);
        wt = mix(wt, (floor(wt * 7.0) + smoothstep(0.22, 0.78, fract(wt * 7.0))) / 7.0, 0.6) - 0.1 * uRain.x;
        float hue = 1.5 * (big.z - 0.5) + 2.0 * m1, ht = clamp(wt, 0.002, 0.998);
        wall = mix(mix(texture(uLut, vec2(ht, lutY(uStoneR.x))).rgb, texture(uLut, vec2(ht, lutY(uStoneR.y))).rgb, 0.8 * smoothstep(0.12, 0.62, hue)), texture(uLut, vec2(ht, lutY(uStoneR.z))).rgb, 0.8 * smoothstep(0.12, 0.62, -hue));
        st = mix(st, wt - 0.02, sheer);
        // (moss where a facet leans back enough for it)
        cushion = mix(cushion, 0.1 + 0.5 * smoothstep(0.42, 0.54, turned.y + 0.5 * m2 + 0.6 * m1), sheer);
        face = normalize(mix(face, turned, sheer));
      }
#endif
#ifdef LOWER
      cushion += 0.22 * (1.0 - sheer); // (the banks of the pools are as green as the heads of the rock)
#endif
      vec3 lava = texture(uLut, vec2(clamp(st - 0.06 + 0.1 * (ragged - 0.5), 0.002, 0.998), lutY(uStony.z - 6.0))).rgb;
      if (warm > 0.0) lava = mix(lava, texture(uLut, vec2(clamp(st, 0.002, 0.998), lutY(uStony.z - 4.0))).rgb, 0.75 * warm); // (tan where the sun has weathered it)
      stone1 = max(stone1, smoothstep(0.8, 0.66, vN.y / length(vN) + 0.16 * (ragged - 0.5)));
      sc = mix(sc, lava, stone1);
#ifdef LOWER
      sc = mix(sc, wall, sheer);
#endif
      float grown = smoothstep(0.38, 0.47, cushion + 0.1 * (ragged - 0.5) - 0.14 * stone1);
#ifndef LOWER
      grown *= smoothstep(0.04, 0.14, rd + 0.1 * (ragged - 0.5));
#endif
      vec3 green = texture(uLut, vec2(clamp(st + 0.05 + 0.22 * (cushion - 0.5), 0.002, 0.998), lutY(uStony.z - 1.0))).rgb;
      sc = mix(sc, green, grown);
    }
#endif
    c = mix(c, sc, soil * mix(1.0, 0.75, k));
  }
#endif
#if COVER == 1
  {
    // the Dunes: all sand, lit per pixel by the land (so a crest's brink stays crisp), and the painter's darker
    // foreground
    float px = length(fwidth(vXZ));
    rainedOn(xz, hp.y, px);
    // (how high the sand lies against the water: a raked groove's floor as far as the pools fill it, as DUG has it. Every
    // question of wet, dry or under water below goes by this one height, or a groove by a pool is left dry in the rain)
    float hy = mix(vWP.y, hp.y, uOasisK.w);
    sandUnder = uOasisK.w * smoothstep(uMarsh.y + 0.02, uMarsh.y - 0.02, hy);
    float near = (1.0 - smoothstep(0.01, 0.02, px)) * smoothstep(uMarsh.y - 0.02, uMarsh.y + 0.01, hy);
    vec4 dl = dropsLanding(xz, near) * near; // (none looked for under the water, nor far off)
    sandBeaten *= smoothstep(uMarsh.y - 0.05, uMarsh.y, hy);
    vec3 dug = cut && nearCleared(xz) ? trenchAt(xz) : vec3(0.0);
#ifdef STONY
    dug.xy -= 0.5 * join.ba / 0.7; // (sandTone takes a groove's sides that much less steep; and half as steep as it is: a low sun would make a bright ring of it)
#endif
    vec4 sd = sandTone(xz, normalize(vN), dyn, true, dug);
    float st = sd.x;
    face = normalize(vec3(-sd.z, 1.0, -sd.w));
    dyn.g = sd.y; // (what the tussocks shade is lit by the sky alone)
    st += brushRing(xz) * 0.22 - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(hp - uCamPos)));
    c = texture(uLut, vec2(clamp(st, 0.002, 0.998), lutY(uSnowC.y))).rgb;
    float dry = 1.0;
    float over = smoothstep(uMarsh.y - 0.02, uMarsh.y + 0.01, hy); // (none of it under water)
    float sandSoaked = smoothstep(0.4, 1.0, uDamp.x);
    vec3 WET = wetSand();
    sandWet = max(sandWet, 0.85 * dl.z) * over;
    c *= 1.0 + 0.07 * dl.w;
    // wet sand is darker: where rain has struck it (rainedOn), in a band a few centimetres over the puddles' water,
    // and below the line the water stood at not long ago (still damp as it goes down)
    if (uMarsh.x > 0.0) {
      // (its top ragged, where the lapping and the damp creeping up reach unevenly)
      float wetS = max(smoothstep(uMarsh.y + 0.01 + (0.015 + 0.04 * sfbm(xz * 1.9 + 2.0)) * max(uEdgeK.y, 0.01), uMarsh.y + 0.005, hy), 0.8 * smoothstep(uOasisK.z + 0.015, uOasisK.z - 0.015, hy));
      // (one wet with what the rain has soaked, so no ring shows round the water; and the sand under it is as dark)
      sandWet = max(sandWet, wetS);
      c *= mix(vec3(1.0), mix(vec3(0.72, 0.68, 0.62), WET, sandSoaked), sandWet);
      // Under the water it lies smooth, with fine dark silt settled in soft patches over the deeper middle. (It had
      // ripples of its own there, a hand's breadth apart: through the water they read as wriggling lines)
      float under = uMarsh.y - hy;
      if (under > 0.0) {
        c *= mix(vec3(1.0), vec3(0.7, 0.74, 0.6), 0.75 * smoothstep(0.04, 0.25, under) * smoothstep(0.42, 0.66, sfbm(xz * 1.2 + 8.0) + 0.05));
      }
      dry = (1.0 - wetS) * step(under, 0.0);
    } else c *= mix(vec3(1.0), WET, sandWet);
    // (soaked, its colour is quieter, and where the rain stands in it, in the hollows and in patches, it gleams with the sky)
    float soaked = sandWet * sandSoaked;
    if (soaked > 0.0) {
      float film = filmAt(xz) * smoothstep(-0.05, 0.0, hy - uMarsh.y) + 0.6 * (1.0 - smoothstep(0.0, 0.5, hy - uMarsh.y));
      c = soakSand(c, soaked, film, normalize(vec3(-sd.z, 1.0, -sd.w)), normalize(uCamPos - hp), uBg);
    }
    c += uSparkCol * glint(xz, hp, px, dyn.g) * dry * (1.0 - sandWet);
  }
#elif COVER == 2
  if (uSnow.z > 0.0) {
    // snow on the ground, with the painter's darker foreground as the grass has; where a mower stroke
    // has just cleared it, it lies thin and the cut straw shows through; a mown path's walls tip the
    // light, and its floor sits a touch into the shade
    dyn.g = sunny;
#ifdef STONY
    vec3 sn = snowFace(vN, join.ba);
#else
    vec3 sn = normalize(mix(normalize(vN), vec3(0.0, 1.0, 0.0), 0.65 * uSnowW.z)); // the land, smoothed by the blanket
#endif
    float cl = 0.0;
    if (cut) {
      vec3 tr = trenchAt(xz);
      cl = tr.z;
      sn = normalize(sn + vec3(tr.x, 0.0, tr.y));
    }
    face = sn;
    float st = snowTone(xz, sn, dyn, pf, true) - 0.09 * cl * cl - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(hp - uCamPos)));
    st += rayLift(hp, dyn) + brushRing(xz) * 0.22;
#ifdef STONY
    st += snowForm(snowFace(vN, join.ba), snowFace(vN, vec2(0.0)));
#endif
    vec3 sc = texture(uLut, vec2(clamp(st, 0.002, 0.998), lutY(uSnowC.y))).rgb;
    // where it lies only a few cm deep (the tufts' hollows, in thin snow) the straw shows through
    float lies = snowBlanket(xz, paintAt(xz).a, 0.5), cov = smoothstep(0.015, 0.09, lies);
    // (on a path's floor the snow is packed: bluer, as the light in it has come further through the ice; where a tuft
    // stood little of it is left, and the cut straw shows through in patches. Its sides are clean snow)
    float pack = smoothstep(0.3, 0.95, cl);
    if (pack > 0.0) pack *= smoothstep(0.1, 0.9, trodden(xz)); // (a ridge that gave way is clean snow too)
    sc *= mix(vec3(1.0), vec3(0.86, 0.93, 1.03), pack);
    float straw = pack * mix(0.2, 0.44, smoothstep(0.2, 0.8, 0.6 * spNoise(xz * 2.7 + 1.3) + 0.4 * spNoise(xz * 9.0 + 4.1)));
    straw *= mix(1.0, 0.12, smoothstep(0.015, 0.055, lies * uStub3.y));
    c = mix(c, sc, uSnow.z * cov * (1.0 - straw));
    c += uSparkCol * glint(xz, hp, length(fwidth(vXZ)), dyn.g) * uSnow.z * cov;
  }
#elif COVER == 3
  if (uMarsh.x > 0.0) {
    // the Marsh and the Stream: the bed under the water (bedAt) and a stony shore, and the mud along the water's edge and under the flooded grass is wet and darker.
    // The water over them is drawn after the scene (waterFrag).
    float h = vWP.y;
#ifdef FALLS
#ifdef LOWER
    h = vRim.y + uMarsh.y; // (its own pool's water, not the river's)
#else
    if (h < uUnder) h += 100.0;
#endif
#endif
    float bed = smoothstep(uMarsh.z + 0.05, uMarsh.z - 0.04, h);
    // (out onto a stony shore, and on up the bank as bare dark earth between the feet of the grass at the water)
    bed = max(bed, smoothstep(uMarsh.y + 0.17 + 0.08 * sfbm(xz * 0.5 + 4.0), uMarsh.y + 0.08, h));
#ifdef FALLS
#ifndef LOWER
    vec3 fs = streamAt(xz);
    bed *= smoothstep(1.4, 0.8, min(abs(fs.x) - fs.y, armAt(xz).x)); // (not down the edge)
#else
    bed *= smoothstep(0.7, 0.86, vN.y / length(vN)); // (nor on its walls)
#endif
#endif
    vec3 silt = uBed;
    // The margin. m from where the grass gives out (+ out toward the water), by the land's height and slope there, its
    // line uneven; and what stands right by, from the plants' own shadow map read very soft (single tufts and reeds)
    float lie = max(length(vN.xz) / max(vN.y, 0.2), 0.05);
    float out1 = (uMarsh.z + 0.01 - h) / lie + (sfbm(xz * 2.1 + 3.0) - 0.5) * 0.3;
#ifdef FALLS
    out1 = min(out1, 0.5 * step(h, uMarsh.z + 0.01));
#endif
    float by = uCastK.x > 0.0 && uCastRect.z > 0.0 ? textureLod(uCast, rectUv(xz, uCastRect), 4.6).r * smoothstep(0.1, 0.7, nearZone(xz)) : 0.0;
    float under1 = uTurf.y * max(1.0 - smoothstep(-0.1, 0.42, out1), 0.85 * smoothstep(0.05, 0.75, by));
    under1 *= 1.0 - 0.75 * bare; // (mown, there is no edge to stand under: bright stubble on black soil was confetti)
    vec2 bdx = dFdx(xz), bdy = dFdy(xz);
    if (bed > 0.0 || rd < 0.25) {
      vec3 bn;
      vec2 along;
      vec4 bk = bedLay(xz, h, along);
      if (uLook > 0.5) silt = bedPaint(vWP, normalize(vN), mix(0.2, 1.0, sunny), bk, bdx, bdy, bn);
      else silt = bedAt(vWP, normalize(vN), mix(0.2, 1.0, sunny), bk, along, bdx, bdy, bn);
      face = normalize(mix(face, bn, 0.5 * bed));
    }
    // at a rock's foot the soil lies bare, with gravel washed up against it, out to a ragged edge a hand's breadth off
    float soil = 1.0 - smoothstep(0.03, 0.09 + 0.12 * sfbm(xz * 3.3 + 1.0), rd);
    silt *= mix(vec3(1.0), vec3(0.55, 0.6, 0.6), soil * smoothstep(0.0, 0.05, h - uMarsh.y)); // (damp and shaded, up on the land)
    bed = max(bed, 0.92 * soil);
    if (uTurf.y > 0.0 || uTurf.z > 0.0) {
      // Up the bank from the pale bed: dark silt first, then moss and creeping green in soft patches, closing toward the
      // grass's feet, so the green runs down to the water in steps rather than stopping at a line
      silt *= mix(vec3(1.0), vec3(0.76, 0.78, 0.7), min(uTurf.y, 1.0) * (1.0 - smoothstep(0.1, 0.85, out1)));
      float patchy = 0.62 * sfbm(xz * 2.6 + 11.0) + 0.38 * sfbm(xz * 7.5 + 4.0);
      float moss = smoothstep(0.0, 0.16, patchy - 0.33 + 0.25 * bare - 0.3 * smoothstep(-0.2, 0.55, out1)) * (1.0 - 0.75 * soil);
      moss *= smoothstep(uMarsh.y - 0.07, uMarsh.y + 0.01, h) * min(uTurf.z, 1.0);
      vec3 green = texture(uLut, vec2(clamp(base * mix(0.72, 0.95, bare) - 0.02 + 0.1 * (patchy - 0.5), 0.002, 0.998), lutY(spRow(gs.x, 2).x))).rgb;
      // the shade under the grass's edge and round each tuft: what the sky doesn't reach. (Thinner where the wet darkens it
      // too: both in full made black holes with a hard rim at the waterline)
      silt *= mix(vec3(1.0), mix(vec3(0.47, 0.54, 0.55), vec3(0.72, 0.8, 0.76), smoothstep(uMarsh.y - 0.01, uMarsh.y + 0.03, h)), under1);
      silt = mix(silt, mix(green * mix(1.0, 0.72, under1), silt, 0.25), 0.85 * moss);
    }
    c = mix(c, silt, bed);
    // The ground at the water is wet: darker and richer for a band a few centimetres over it, ragged
    // at its top (where splashes and the damp creeping up reach unevenly), the shore's pebbles and mud
    // as much as the grass's ground; and on under the water a little way, so the edge of the bed in the
    // clear shallows goes on from it (further out the bed keeps its own colour through the water). With
    // a faint sheen, as a wet surface mirrors a little of the sky, most seen at a slant. (It was only on
    // the grass's ground, hidden under the grass, and the shore's pebbles stood pale and dry right down
    // to the water.) The rain wets it all a little
    float wTop = uMarsh.y + 0.008 + (0.04 + 0.06 * sfbm(xz * 2.3 + 8.0)) * uEdgeK.y;
    float wet = smoothstep(wTop, uMarsh.y + 0.004, h) * max(1.0 - bed, smoothstep(uMarsh.y - 0.1, uMarsh.y - 0.02, h)) * step(0.001, uEdgeK.y);
    vec3 cw = c * vec3(0.64, 0.62, 0.57);
    cw = max(mix(vec3(dot(cw, vec3(0.3333))), cw, mix(1.25, 0.95, bed)), 0.0);
    c = mix(c, cw, max(wet * 0.9, uRain.x * 0.35));
    float fr = pow(1.0 - clamp(dot(normalize(uCamPos - hp), normalize(vN)), 0.0, 1.0), 4.0);
    c = mix(c, uBg, wet * (0.03 + 0.3 * fr));
    // and dark close in against the rock, where hardly any sky reaches it
    c *= 1.0 - 0.6 * exp(-max(rd, 0.0) / 0.05);
  }
#endif
#ifdef STONY
  // (dark close in against the rock, where hardly any sky reaches it; sand and snow lie up against it, and leave no such gap)
#if COVER == 0
  c *= 1.0 - 0.55 * exp(-max(rd, 0.0) / 0.055);
#else
#if COVER == 1
  float close = exp(-abs(rd) / 0.07); // (where a canyon's wall is seen through, so is the sand under it)
#else
  float close = exp(-max(rd, 0.0) / 0.07);
#endif
#ifdef RIM
  // (toward the rim the snow doesn't lie as the land does, by which the rocks' edges are known: there they may lie deep under it, and none is drawn)
  if (inland1 < 2.5) close = exp(-max(rd, -0.4 * rd) / 0.07) * smoothstep(0.7, 2.0, inland1);
#endif
  c *= 1.0 - (COVER == 1 ? 0.2 : 0.3) * close * (1.0 - join.r); // (and where it goes on up over the rock's foot there is none)
#endif
#ifdef RIM
  if (inland1 < 2.5) c *= 1.0 - 0.13 * smoothstep(-0.03, 0.04, onRock) * (1.0 - join.r); // (and round the rock of the rim, where that comes up through it)
#endif
#endif
  c *= skyLit(face, dyn.g);
#ifdef LOWER
  c *= mix(vec3(0.5, 0.56, 0.68), vec3(1.0), clamp(vRim.z, 0.0, 1.0)); // (closed in by what stands round it: darker and bluer)
#endif
#if COVER == 0
  c *= flySky;
#endif
#ifdef ABYSS
  o = vec4(mix(deepAir(c, vWP), uBg, fogAt(vWP)), 1.0);
#else
  float edge = smoothstep(0.9, 1.0, length(vXZ - uGroundOrigin) / uGroundR);
  o = vec4(mix(c, uBg, max(fogAt(vWP), edge)), 1.0);
#endif
}
#endif
`

// ---- snowfall and flying sand: small dashes carried on the wind in a box around the focus ----------
// Each faces the camera and is drawn along its flight, in the cover's light. Drawn opaque with alpha
// to coverage, so they have depth. They move by how far the wind has carried them (uTravel), not by
// speed x time, so when the weather eases from a storm to calm they slow down rather than jump.
export const flakeVert = DUG + /* glsl */ `
in vec4 aFlake; // place in the box (x, z 0..1), height phase, size and speed
uniform float uFlakeT; // world time (for the swirl)
uniform vec4 uTravel;  // how far the wind has carried them (m at speed 1 of uGrain.z), how far they have fallen (m at speed 1 of uFlake.z), -, -
uniform vec4 uFlake;   // box width (m), height (m), fall speed (m/s), flake size (m)
uniform vec4 uFlake2;  // focus xyz, how many of the high ones are out (share of them: sand's dust, falling snow)
uniform float uPale; // how much lighter than the ground's the grains are (on the ramp: the Exotic Stream's salt)
uniform float uStreak; // how far a driven flake smears along its flight (0 round .. 3)
uniform vec4 uGrain;   // 1 the Dunes' flying sand, 2 snow, 3 rain; hop height (m), speed (m/s), how many of the low ones are out (share of them: hopping sand, skimming snow, rain's splashes)
uniform sampler2D uDyn; // (g: how much of the sun reaches the ground)
uniform vec4 uDynRect;
uniform float uUnder;  // (as inPool has it)
uniform vec4 uSplash;  // rain's splashes: the share of cells a drop lands in (as the water's drop rings), how hard it rains (0..1), the grass tops over the ground (m), the first splash's instance
uniform vec4 uMarsh;   // on, the water's level (m), -, -
uniform sampler2D uTerrain;
uniform vec4 uTerrRect;
uniform vec2 uWindDir;
uniform vec4 uWind;
uniform vec3 uCamPos;
uniform vec4 uLight2;
out vec2 vUv;
out float vFog;
out float vTone;
out float vAlpha;
#ifdef VIOLET
uniform sampler2D uLut;
uniform vec4 uSpK;
uniform vec3 uSunDir, uSpark, uSparkCol;
float lutY(float row) { return (row + 0.5) / uSpK.w; }
${MINCOL}flat out vec3 vOwn;
#endif
// (waterFrag's wHash, so a splash lands where the water's own drop ring starts)
float sHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vUv = position.xy;
  vFog = 0.0;
  vTone = 0.0;
  vAlpha = 1.0;
  float ph = aFlake.w * 37.0;
  // each keeps its part for good (high: sand's dust, falling snow or rain; low: hopping sand, skimming
  // snow or rain's splashes), and is out while its part's share is above its own threshold, shrinking
  // away as it nears it: as the weather changes they thin or gather one by one, and none switches part
  // (rain's splashes are the last fifth, in order: each four are one drop's)
  bool high = uGrain.x > 2.5 ? gl_InstanceID < int(uSplash.w) : fract(ph * 7.1) < (uGrain.x > 1.5 ? 0.65 : 0.5);
  float dens = high ? uFlake2.w : uGrain.w, r = fract(ph * 11.3);
  if (r >= dens) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 c, vel;
  if (uGrain.x > 2.5) {
    // rain: drops falling fast, slanting downwind, each drawn as a long thin streak along its flight
    // (as the eye smears it), pale; where they land, a drop's splash throws up a droplet or two
    vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float fk = 0.8 + 0.4 * fract(ph * 4.3);
    vec2 xz, half_;
    if (high) {
      xz = aFlake.xy * uFlake.x + uWindDir * fk * uTravel.x;
      xz = uFlake2.xz + mod(xz - uFlake2.xz + 0.5 * uFlake.x, uFlake.x) - 0.5 * uFlake.x;
      float ground = texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r;
      if (ground > uUnder) ground = max(ground, uMarsh.y);
      float y = uFlake.y * (1.0 - fract(aFlake.z + uTravel.y * fk / uFlake.y));
      c = vec3(xz.x, ground + y, xz.y);
      vel = vec3(uWindDir.x * uGrain.z * fk, -uFlake.z * fk, uWindDir.y * uGrain.z * fk);
      // ~1/25 s of its fall, and about a pixel and a half wide wherever it is
      half_ = vec2(0.0018 + 0.00022 * length(c - uCamPos), length(vel) * 0.02);
      vAlpha = 0.55 * smoothstep(0.0, 0.25, y);
    } else {
      // a splash where a drop lands: the very drops that ring the water (waterFrag's dropRings: in each
      // 1.2 m cell of its three offset grids a drop lands at its own spot and time, a new spot each time),
      // so on the water each ring starts with its splash. Six droplets to a drop, in 289 cells of each
      // grid round the focus (20 m across), flying as thrown things do (falling at g). On the water a
      // crown of droplets thrown up and out, and from its middle a jet that rises a moment later; on the
      // grass a spray off the blade tops it strikes, on bare sand a low one. The harder it rains the
      // bigger the drops and the higher and wider they throw (in drizzle hardly a hop). Painted larger
      // than real ones, as the rings are, so they read from the game camera.
      int sid = gl_InstanceID - int(uSplash.w), slot = sid / 6, jd = sid - slot * 6;
      int gk = slot % 3, cc = slot / 3;
      float fk = float(gk);
      const float CELL = 1.2;
      vec2 id = floor(uFlake2.xz / CELL + vec2(0.37, 0.71) * fk) - 8.0 + vec2(float(cc % 17), float(cc / 17));
      float per = 0.75 + 0.2 * fk;
      float tt = uFlakeT / per + sHash(id * 1.17 + fk * 31.7), cyc = floor(tt), age = fract(tt) * per; // (s since it landed)
      vec2 hc = id + fk * 7.3 + cyc * vec2(0.123, 0.311);
      vec2 dp = (id + 0.5 + (vec2(sHash(hc), sHash(hc + 2.7)) - 0.5) * 0.5 - vec2(0.37, 0.71) * fk) * CELL;
      float ground = texture(uTerrain, (dp - uTerrRect.xy) / uTerrRect.zw).r - dugAt(dp);
      bool onW = ground < uMarsh.y && ground > uUnder;
      float fj = float(jd), jn = 6.0; // (this droplet's place in its splash, of jn)
      if (!onW) {
        // on land the grass is struck far more often than the rings show the water struck: there the six
        // make two splashes of three, the second half a period after the first, at a spot of its own
        if (jd >= 3) {
          tt += 0.5; cyc = floor(tt); age = fract(tt) * per;
          hc = id + fk * 7.3 + cyc * vec2(0.123, 0.311) + 17.7;
          dp = (id + 0.5 + (vec2(sHash(hc), sHash(hc + 2.7)) - 0.5) * 0.5 - vec2(0.37, 0.71) * fk) * CELL;
          ground = texture(uTerrain, (dp - uTerrRect.xy) / uTerrRect.zw).r - dugAt(dp);
          if (ground < uMarsh.y && ground > uUnder) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        }
        fj = float(jd % 3); jn = 3.0;
      }
      if (cc >= 289 || sHash(hc + 5.1) >= uSplash.x) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float hv = uSplash.y;
      float s1 = sHash(hc + fj * 3.37 + 0.71), s2 = sHash(hc + fj * 5.91 + 2.3);
      bool jet = onW && jd == 0;
      float y0, H, reach, t0 = 0.0;
      if (onW) {
        y0 = uMarsh.y;
        // (the jet: straight up from where it struck, after the crown has risen and fallen in)
        if (jet) { H = mix(0.03, 0.17, hv) * (0.7 + 0.3 * s1); reach = 0.0; t0 = 0.04 + 0.03 * s2; }
        else { H = mix(0.015, 0.08, hv) * (0.5 + 0.5 * s1); reach = mix(0.04, 0.17, hv) * (0.6 + 0.4 * s2); }
      } else {
        y0 = ground + uSplash.z * (0.8 + 0.3 * s2);
        H = mix(0.01, 0.055, hv) * (0.5 + 0.5 * s1); reach = mix(0.04, 0.15, hv) * (0.6 + 0.4 * s1);
      }
      float v0 = sqrt(19.6 * H), tf = v0 / 4.9, ts = age - t0;
      if (ts <= 0.0 || ts >= tf) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float ang = (sHash(hc + 8.8) + fj / jn + 0.15 * s1) * 6.2831853;
      vec2 dir = vec2(cos(ang), sin(ang));
      float vo = reach / tf;
      vec2 o2 = jet ? vec2(0.0) : dir * (0.02 + vo * ts);
      c = vec3(dp.x + o2.x, y0 + v0 * ts - 4.9 * ts * ts, dp.y + o2.y);
      vel = vec3(jet ? vec2(0.0) : dir * vo, v0 - 9.8 * ts).xzy;
      // (two pixels or so across wherever it is, and smeared along its flight as the eye smears it, so a
      // splash reads as a little burst of dashes)
      float w = (0.005 + 0.00028 * length(c - uCamPos)) * mix(0.9, 1.35, hv) * (jet ? 1.3 : 1.0);
      half_ = vec2(w, w + length(vel) * 0.03);
      vAlpha = 0.9 * smoothstep(0.0, 0.02, ts) * (1.0 - smoothstep(0.8, 1.0, ts / tf));
      vTone = 2.0; // (a splash: drawn as a droplet catching the light, rainFrag)
      if (!onW && uSplash.z <= 0.0) { vTone = 3.0; half_ = vec2(w, w + length(vel) * 0.012) * 1.2; } // (off bare sand: wet grains, small and round)
    }
    float d = length(c - uCamPos);
    half_ *= smoothstep(2.0, 5.0, d) * clamp((dens - r) / 0.04, 0.0, 1.0);
    vec2 sv = vec2(dot(vel, camR), dot(vel, camU));
    vec2 dir = dot(sv, sv) > 1e-6 ? normalize(sv) : vec2(0.0, 1.0);
    vec2 q = dir * position.y * half_.y + vec2(dir.y, -dir.x) * position.x * half_.x;
    vec3 p = c + camR * q.x + camU * q.y;
    vFog = 0.75 * (1.0 - exp(-max(d - uLight2.w, 0.0) * uLight2.z));
    vTone += 0.9 + 0.08 * fract(ph * 5.3);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    return;
  }
  if (uGrain.x > 1.5) {
    // snow, carried the way the sand is: most of it flakes borne along by the wind, drifting down slowly
    // as they go and swirling, and the rest snow lifted off the surface, skimming low in long hops
    float spk = 0.6 + 0.8 * fract(ph * 2.3), sp = uGrain.z * spk;
    vec2 wp = vec2(-uWindDir.y, uWindDir.x);
    vec2 xz = aFlake.xy * uFlake.x + uWindDir * spk * uTravel.x + wp * sin(uFlakeT * 0.6 + ph) * 0.6;
    xz = uFlake2.xz + mod(xz - uFlake2.xz + 0.5 * uFlake.x, uFlake.x) - 0.5 * uFlake.x;
    float ground = texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r;
    if (high) {
      float fk = 0.6 + 0.8 * fract(ph * 4.3), fall = uFlake.z * fk;
      float y = uFlake.y * (1.0 - fract(aFlake.z + uTravel.y * fk / uFlake.y)) + sin(uFlakeT * 0.9 + ph * 3.0) * 0.35;
      c = vec3(xz.x, ground + max(y, 0.05), xz.y);
      vel = vec3(uWindDir.x * sp, -fall + 0.315 * cos(uFlakeT * 0.9 + ph * 3.0), uWindDir.y * sp);
    } else {
      float L = 1.0 + 2.0 * fract(ph * 3.7);
      float hp = fract(aFlake.z + uTravel.x * spk / L);
      float Hh = uGrain.y * (0.3 + 0.7 * fract(ph * 1.9));
      c = vec3(xz.x, ground + 0.03 + Hh * 4.0 * hp * (1.0 - hp), xz.y);
      vel = vec3(uWindDir.x * sp, Hh * 4.0 * (1.0 - 2.0 * hp) * sp / L, uWindDir.y * sp);
    }
  } else if (uGrain.x > 0.5) {
    // sand: grains hopping downwind low over the surface (saltation), each in its own arcs, and with
    // the wind up some carried high as dust, drifting and swirling
    float spk = 0.6 + 0.8 * fract(ph * 2.3), sp = uGrain.z * spk;
    vec2 wp = vec2(-uWindDir.y, uWindDir.x);
    vec2 xz = aFlake.xy * uFlake.x + uWindDir * spk * uTravel.x + wp * sin(uFlakeT * 0.7 + ph) * 0.5;
    xz = uFlake2.xz + mod(xz - uFlake2.xz + 0.5 * uFlake.x, uFlake.x) - 0.5 * uFlake.x;
    float ground = texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r;
    if (high) {
      float y = uFlake.y * (0.04 + 0.96 * aFlake.z * aFlake.z) + sin(uFlakeT * 1.1 + ph * 3.0) * 0.4;
      c = vec3(xz.x, ground + max(y, 0.1), xz.y);
      vel = vec3(uWindDir.x * sp, 0.44 * cos(uFlakeT * 1.1 + ph * 3.0), uWindDir.y * sp);
    } else {
      float L = 0.5 + 1.2 * fract(ph * 3.7); // one hop's length (m)
      float hp = fract(aFlake.z + uTravel.x * spk / L);
      float Hh = uGrain.y * (0.3 + 0.7 * fract(ph * 1.9));
      c = vec3(xz.x, ground + 0.02 + Hh * 4.0 * hp * (1.0 - hp), xz.y);
      vel = vec3(uWindDir.x * sp, Hh * 4.0 * (1.0 - 2.0 * hp) * sp / L, uWindDir.y * sp);
      // (only where the wind reaches: over a brink they drop into the still air behind it and are gone)
      vec2 up = xz - uWindDir * 0.6;
      vAlpha = 0.6 * (1.0 - smoothstep(0.06, 0.2, texture(uTerrain, (up - uTerrRect.xy) / uTerrRect.zw).r - ground));
      vAlpha *= mix(0.2, 1.0, texture(uDyn, (xz - uDynRect.xy) / uDynRect.zw).g); // (and in the shade they hardly show)
    }
  } else { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float d = length(c - uCamPos);
  // none right against the lens (the depth of field would blow them up into discs)
  // (snow fills the air up to the camera, so its near ones thin out sooner)
  float s = uFlake.w * (0.6 + 0.8 * fract(ph * 3.1)) * (uGrain.x > 1.5 ? smoothstep(2.5, 6.5, d) : smoothstep(1.2, 4.0, d));
  // drawn along its flight on screen, smeared by the streak (a blizzard drives them into dashes)
  vec2 sv = vec2(dot(vel, camR), dot(vel, camU));
  vec2 dir = dot(sv, sv) > 1e-6 ? normalize(sv) : vec2(0.0, 1.0);
  vec2 q = dir * position.y * (1.0 + uStreak) + vec2(dir.y, -dir.x) * position.x; // a turn, not a mirror (the quad keeps facing us)
  s *= clamp((dens - r) / 0.04, 0.0, 1.0);
#ifdef VIOLET
  // (the finest specks, never much under a pixel and then fainter instead, and none of them near the lens)
  float D = length(uCamPos - uFlake2.xyz), least = 0.00034 * d;
  s *= smoothstep(0.45, 0.8, d / D);
  vAlpha *= min(s / least, 1.0);
  s = max(s, least);
#endif
  vec3 p = c + (camR * q.x + camU * q.y) * s;
  vFog = 0.6 * (1.0 - exp(-max(d - uLight2.w, 0.0) * uLight2.z)); // lit, they hold out in the haze a little longer
  vTone = uGrain.x > 1.5 ? 0.88 + 0.1 * fract(ph * 5.3) : uGrain.x > 0.5 ? 0.72 + 0.16 * fract(ph * 5.3) : 0.93 + 0.06 * fract(ph * 5.3);
#ifdef VIOLET
  // (the Exotic Dunes': grains of the mineral, turning from violet to pale and back as they go, and now and then one flashes)
  float sun = texture(uDyn, (c.xz - uDynRect.xy) / uDynRect.zw).g, turn = 0.5 + 0.5 * sin(uFlakeT * (3.0 + 5.0 * fract(ph * 2.9)) + ph);
  vOwn = mix(mineralAt(vTone + uPale - (0.08 + 0.2 * (1.0 - sun)) * step(uPale, 0.0), turn), uSparkCol, 0.9 * pow(turn, 16.0) * min(uSpark.x, 1.0) * sun);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`
export const flakeFrag = /* glsl */ `
uniform sampler2D uLut;
uniform vec4 uSpK;
uniform vec4 uSnowC;
uniform vec3 uBg;
in vec2 vUv;
in float vFog;
in float vTone;
in float vAlpha;
#ifdef VIOLET
flat in vec3 vOwn;
#endif
out vec4 o;
void main() {
  float a = 1.0 - smoothstep(0.5, 1.0, length(vUv));
  if (vAlpha < 1.0) a *= vAlpha; // rain: faint (snow and sand keep exactly their own)
  if (a <= 0.01) discard;
#ifdef VIOLET
  vec3 c = vOwn;
#else
  vec3 c = texture(uLut, vec2(vTone, (uSnowC.y + 0.5) / uSpK.w)).rgb;
#endif
  o = vec4(mix(c, uBg, vFog), a);
}
`

// ---- what floats down the Stream (flow.js): flakes of foam and leaves, a quad each lying on the water,
// drawn over it after its pass (as the rain is), hidden by hand where the scene stands in front (a rock,
// a bank, the grass on it) -------------------------------------------------------------------------
export const floatVert = /* glsl */ `
in vec4 aA; // where (x, z), its turn, its size (m)
in vec4 aB; // how drawn out along its turn, how far through its life (0..1, foam), seed, 0 foam / 1 a leaf
uniform vec4 uMarsh;
out vec2 vL;
out vec3 vW;
flat out vec4 vB;
void main() {
  vec2 l = position.xy * vec2(aB.x, 1.0 / aB.x) * aA.w;
  float c = cos(aA.z), s = sin(aA.z);
  vec2 w = aA.xy + vec2(c * l.x - s * l.y, s * l.x + c * l.y);
  vW = vec3(w.x, uMarsh.y, w.y);
  vL = position.xy;
  vB = aB;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`
// A flake of foam is a clump of bubbles: a few round lumps run together (so its edge is lumpy, never a
// clean round), thinner and see-through toward that edge, cream rather than white, the bubbles' films
// a fine lace in it where it is near enough to show them; flakes gather in patches, streaks and rafts
// (loosely, gaps between them: flow.js keeps them from piling up), so the foam's shapes are theirs. It pops
// away all its life (vB.y, 0..1): its bubbles burst one at a time, each opening a little hole where the water
// shows, its lumps go one after another, and what is left thins to a see-through film. A leaf is a pointed oval, green to gold or brown, a
// darker vein down it. Both lit as the water is (the hour, the sun, cloud and leaf shade), in its haze.
export const floatFrag = NOISE + /* glsl */ `
uniform sampler2D uDepth;
uniform sampler2D uLut;
uniform float uWaterRow;
uniform sampler2D uDyn;
uniform vec4 uDynRect;
uniform vec3 uCamPos, uBg, uSky;
uniform vec4 uWater2; // wind, clouds, steel (grey under rain cloud), sun
uniform vec3 uBed;
uniform vec4 uLight2;
uniform vec2 uGroundOrigin;
uniform float uGroundR;
in vec2 vL;
in vec3 vW;
flat in vec4 vB;
out vec4 o;
vec3 ramp(float t) { return texture(uLut, vec2(clamp(t, 0.002, 0.998), uWaterRow)).rgb; }
void main() {
  if (gl_FragCoord.z > texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) discard;
  float h = vB.z;
  float px = length(fwidth(vL)); // a pixel, in the quad's units
  // the light here, as the water's pass lights its foam
  vec2 duv = (vW.xz - uDynRect.xy) / uDynRect.zw;
  vec2 da = abs(duv - 0.5);
  float lit = mix(1.0, texture(uDyn, duv).g, 1.0 - smoothstep(0.45, 0.5, max(da.x, da.y)));
  float dayK = smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257);
  float light = mix(0.64, 1.0, uWater2.w * lit) * mix(0.35, 1.0, dayK);
  vec3 sky = mix(mix(uBg, ramp(0.88), 0.5), uSky, 0.5);
  float a;
  vec3 col;
  if (vB.w < 0.5) {
    vec2 q = vL;
    float f = -1.0, u = vB.y;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      // (when this lump goes: the first soon after it was churned up, the middle one last)
      float te = i == 0 ? 1.0 : 0.25 + 0.7 * hash12(vec2(h * 29.0 + fi, fi * 9.1)), left = 1.0 - smoothstep(te - 0.22, te, u);
      vec2 c = (vec2(hash12(vec2(h * 97.0, fi * 7.1)), hash12(vec2(fi * 3.7, h * 61.0))) - 0.5) * (i == 0 ? 0.3 : 0.95);
      float r = (i == 0 ? 0.42 : 0.2) + 0.26 * hash12(vec2(h * 13.0 + fi, fi * 5.3));
      f = max(f, r * (0.35 + 0.65 * left) * step(0.001, left) - length(q - c) - (1.0 - step(0.001, left)));
    }
    f += (vnoise(q * 3.0 + h * 40.0) - 0.5) * 0.1;
    a = smoothstep(-px, px + 0.1, f) * mix(0.62, 0.94, smoothstep(0.0, 0.22, f)) * (1.0 - 0.5 * smoothstep(0.35, 1.0, u)) * smoothstep(0.0, 0.03, u);
    // the lace: cells about a seventh of its width
    vec2 cp = q * 3.6 + h * 91.0;
    vec2 ci = floor(cp), cf = fract(cp);
    float d1 = 9.0, d2 = 9.0, hc = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = vec2(float(x), float(y));
      float h1 = hash12(ci + c), h2 = hash12(ci + c + 17.3);
      vec2 d = cf - c - 0.5 - 0.8 * (vec2(h1, h2) - 0.5);
      float l = dot(d, d);
      if (l < d1) { d2 = d1; d1 = l; hc = h1; } else if (l < d2) d2 = l;
    }
    float cpx = px * 3.6;
    float film = 1.0 - smoothstep(0.0, 0.18 + cpx, sqrt(d2) - sqrt(d1));
    // (each bubble's own moment to burst, hc: a hole opens in it, wide in a blink, and stays)
    float hole = smoothstep(hc * 1.05, hc * 1.05 + 0.05, u) * (1.0 - smoothstep(0.34 - cpx, 0.42 + cpx, sqrt(d1)));
    float lace = mix(0.75, 1.0, film) * (1.0 - 0.9 * hole);
    lace = mix(0.9 - 0.5 * u, lace, 1.0 - smoothstep(0.25, 0.6, cpx));
    a *= lace;
    vec3 white = mix(mix(sky, vec3(1.0), 0.7), ramp(0.98), 0.3) * light * 0.96;
    col = white * mix(vec3(0.7, 0.95, 1.15), vec3(1.0, 0.965, 0.89), dayK * mix(0.45, 1.0, uWater2.w)) * mix(0.92, 1.03, film) * mix(0.94, 1.0, smoothstep(0.0, 0.3, f));
  } else {
    // along x its length (to the tips at +-1), y across it
    vec2 q = vL;
    float wd = sqrt(max(1.0 - q.x * q.x, 0.0)) * (1.0 + 0.22 * q.x) * 0.92;
    float e = max(abs(q.y) - wd, abs(q.x) - 1.0);
    a = 1.0 - smoothstep(-px, px, e);
    vec3 leaf = fract(h * 5.7) < 0.3 ? vec3(0.5, 0.33, 0.17) : mix(vec3(0.42, 0.52, 0.16), vec3(0.78, 0.55, 0.16), fract(h * 3.3));
    leaf *= 1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.05 + px, abs(q.y))) * step(abs(q.x), 0.9);
    leaf *= 1.0 - 0.15 * smoothstep(-0.25, 0.0, e);
    col = leaf * light * dot(uBed, vec3(0.3333)) / 0.257 * 1.1;
  }
  if (a <= 0.004) discard;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, vec3(l) * vec3(0.96, 1.0, 1.04), uWater2.z * 0.4);
  float fog = 1.0 - exp(-max(length(vW - uCamPos) - uLight2.w, 0.0) * uLight2.z);
  float edge = smoothstep(0.9, 1.0, length(vW.xz - uGroundOrigin) / uGroundR);
  o = vec4(mix(col, uBg, max(fog, edge)), a);
}
`

// ---- drops of water in the air (the rain's splashes, a stroke's: splash.js) ----
// A drop has no colour of its own. It is a little lens: its lower half shows what lies behind it, its upper gathers
// the sky, and the sun or the moon stands in it as one small glint. So by day it is pale and at dusk rosy, and at night
// barely lighter than the water it left. (It was nearly white at every hour.)
const BEAD = /* glsl */ `
uniform vec3 uSkyZen, uSkyHor;
uniform vec4 uSkyC; // the colour of the sun's (the moon's) light, and how clear the sky is
uniform vec3 uBed;
float beadDay() { return smoothstep(0.42, 0.95, dot(uBed, vec3(0.3333)) / 0.257); }
// the light the water throws back there: k of the sky's over what is behind, and the sun's or the moon's on top
vec3 beadLight(vec3 behind, float k, float glint) {
  float day = beadDay();
  vec3 key = mix(vec3(dot(uSkyC.rgb, vec3(0.3333))), uSkyC.rgb, uSkyC.w) * mix(vec3(0.66, 1.0, 1.08), vec3(1.0), day); // (moonlight is blue)
  return mix(behind, mix(uSkyHor, uSkyZen, 0.45), k) + key * glint * mix(0.62, 1.0, day) * mix(0.75, 1.0, uSkyC.w);
}
// one drop, uv across it (-1..1, y up along its flight)
vec3 bead(vec2 uv, vec3 behind) {
  return beadLight(behind, 0.48 + 0.22 * uv.y, 0.07 + 0.27 * (1.0 - smoothstep(0.1, 0.65, length(uv - vec2(-0.15, 0.25)))));
}
`
// a stroke's splash (splash.js): each drop flies as it was thrown, and where it comes down on the water a small ring
// runs out from it
export const splashVert = /* glsl */ `
in vec4 iA; // where it left the water (x, z), when, its radius (m; < 0: a sheet, half its width)
in vec4 iB; // its velocity (m/s), how long it flies (s; < 0: it comes down on the land)
in float iL; // how high the water stood there
uniform float uSplashT; // now
uniform vec4 uLight2;
uniform vec3 uCamPos;
out vec2 vUv;
out float vAlpha, vFog;
out float vRing; // -1 a drop in the air, -2 a sheet; 0..1 how far on its ring is
out vec2 vSheet; // a sheet: how far through its rise and fall (0..1), a number of its own
out float vPx;   // a pixel, across the ring's quad
const float RING_S = 0.75;
void main() {
  vUv = position.xy;
  vRing = -1.0;
  vPx = 0.0;
  vSheet = vec2(0.0);
  float age = uSplashT - iA.z, T = abs(iB.w);
  if (iA.w < 0.0 && age >= T) age = -1.0;
  if (age <= 0.0 || age >= T + RING_S || (age >= T && (iB.w < 0.0 || iA.w < 0.0055))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p;
  if (iA.w < 0.0) {
    // a sheet stands on the water across the way it is thrown; its foot creeps outward, its top flies as a drop would
    vec2 v = iB.xz, across = normalize(vec2(-v.y, v.x) + 1e-5);
    float y = position.y * 0.5 + 0.5, f = age / T;
    vec2 at = iA.xy + v * age * mix(0.35, 1.0, y) + across * position.x * -iA.w * (1.0 + 0.5 * f) * mix(0.85, 1.1, y);
    p = vec3(at.x, iL + max(iB.y * age - 4.905 * age * age, 0.0) * y, at.y);
    vRing = -2.0;
    vSheet = vec2(f, fract(iA.x * 7.13 + iA.y * 3.71 + iA.z * 1.9));
    vAlpha = smoothstep(0.0, 0.03, age);
  } else if (age < T) {
    vec3 c = vec3(iA.x, iL, iA.y) + vec3(iB.x, iB.y - 4.905 * age, iB.z) * age, vel = vec3(iB.x, iB.y - 9.81 * age, iB.z);
    vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    // (never under a pixel or so, and smeared along its flight as the eye smears it, the small ones most)
    float d = length(c - uCamPos), w = iA.w + 0.00022 * d;
    vec2 sv = vec2(dot(vel, camR), dot(vel, camU)), dir = dot(sv, sv) > 1e-6 ? normalize(sv) : vec2(0.0, 1.0);
    if (dir.y < 0.0) dir = -dir;
    vec2 q = dir * position.y * (w + length(sv) * 0.007) + vec2(dir.y, -dir.x) * position.x * w;
    p = c + camR * q.x + camU * q.y;
    vAlpha = smoothstep(0.0, 0.02, age) * mix(0.75, 1.0, smoothstep(0.005, 0.012, iA.w));
  } else {
    vRing = (age - T) / RING_S;
    float r = (0.02 + iA.w * 9.0) * (0.25 + 0.75 * sqrt(vRing));
    vec2 at = iA.xy + iB.xz * T;
    p = vec3(at.x + position.x * r, iL + 0.002, at.y + position.y * r);
    vPx = length(p - uCamPos) * 0.0008 / r;
    vAlpha = (1.0 - vRing) * (1.0 - vRing) * mix(0.5, 1.0, smoothstep(0.0055, 0.011, iA.w));
  }
  vFog = 0.75 * (1.0 - exp(-max(length(p - uCamPos) - uLight2.w, 0.0) * uLight2.z));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`
export const splashFrag = BEAD + /* glsl */ `
uniform sampler2D uDepth, uScene;
uniform vec3 uBg;
in vec2 vUv;
in float vAlpha, vFog, vRing, vPx;
in vec2 vSheet;
out vec4 o;
float h11(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float n11(float x) { float i = floor(x), f = fract(x); return mix(h11(i), h11(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void main() {
  if (gl_FragCoord.z > texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r + (vRing < 0.0 ? 0.0 : 1e-5)) discard;
  vec3 behind = texelFetch(uScene, ivec2(gl_FragCoord.xy * vec2(textureSize(uScene, 0)) / vec2(textureSize(uDepth, 0))), 0).rgb, c;
  float r = length(vUv), a;
  if (vRing < -1.5) {
    // the sheet: clear, so mostly what is behind it, a little lighter; its torn top edge, where it is thickest, catches
    // the light. It tears down from there, and thins to nothing as it falls
    float x = vUv.x, y = vUv.y * 0.5 + 0.5, s = vSheet.y * 57.0, f = vSheet.x;
    float lobes = 0.72 * n11(x * 1.7 + s) + 0.28 * n11(x * 3.9 + s * 1.7);
    float top = sqrt(max(1.0 - x * x, 0.0)) * mix(0.72 + 0.28 * lobes, 0.25 + 0.75 * lobes * lobes, smoothstep(0.15, 0.9, f));
    float e = top - y, w = fwidth(y) * 1.2 + 0.02;
    float body = smoothstep(-w, w, e), rim = body * (1.0 - smoothstep(0.0, 0.42 + w, e)) * smoothstep(0.05, 0.3, top);
    a = body * (0.38 * smoothstep(0.0, 0.4, y) + 0.38 * rim) * smoothstep(1.0, 0.55, abs(x)) * vAlpha * (1.0 - smoothstep(0.5, 1.0, f));
    c = beadLight(behind, 0.42 + 0.2 * rim, 0.06 + 0.2 * rim * rim);
  } else if (vRing < 0.0) {
    a = (1.0 - smoothstep(0.62, 1.0, r)) * vAlpha;
    c = bead(vUv, behind);
  } else {
    // its crest catches the sky; inside it a trough, a shade darker
    float w = max(0.1, vPx), x = r - 0.86 + w * 0.5, crest = exp(-x * x / (w * w)), y = r - 0.86 + w * 2.4, dip = exp(-y * y / (w * w * 1.6));
    a = max(crest * 0.52, dip * 0.28) * vAlpha;
    c = mix(behind * 0.72, beadLight(behind, 0.6, 0.14), crest / max(crest + dip * 0.6, 1e-3));
  }
  if (a <= 0.004) discard;
  o = vec4(mix(c, uBg, vFog), a);
}
`

// ---- the sand a stroke throws up on the Dunes (sandsplash.js) ------------------------------------------
// In the sand's own colour where it was thrown from (coverTone), so it goes with the hour, the shade and the wet.
export const sandVert = FIELDS + /* glsl */ `
in vec4 iA; // where from, when
in vec4 iB; // its velocity (m/s), how long it flies (s)
in vec4 iC; // 0 a grain, 1 a stream of them, 2 dust, 3 a lump of snow; its size (m); a number of its own; how wet
uniform float uSplashT; // now
uniform float uSnowy; // 1: it is snow
out vec2 vUv;
out float vAlpha, vFog, vTone;
out vec3 vSky;
out vec3 vS; // how far through its flight, a number of its own, what it is
flat out float vWet;
#ifdef VIOLET
uniform sampler2D uLut;
${MINCOL}uniform float uByHand; // (1 on the Exotic Stream: see sandFrag)
flat out vec4 vOwn; // (the Exotic Dunes: the mineral's colour, and 1 if it is a grain of that: iC.w is how much of it lay there. On the Exotic Stream the salt's)
#endif
const float REST = 0.35, LIES = 2.4;
// where a grain or a lump is, t after it left (nothing yet in its way)
vec3 flight(float t) {
  vec3 v = iB.xyz;
  // (a crystal is all face and no weight: the air stops it at once, and it sinks from there at a walk, on the wind)
  if (uSnowy > 0.5 && iC.x < 0.5) {
    float s = 0.24 * (1.0 - exp(-t / 0.24));
    return iA.xyz + vec3(v.x * s, (v.y + 0.8) * s - 0.8 * t, v.z * s) + vec3(uWindDir.x, 0.0, uWindDir.y) * 0.3 * uWind.x * (t - s);
  }
  return iA.xyz + v * t - vec3(0.0, 4.905 * t * t, 0.0);
}
void main() {
  vUv = position.xy;
  float age = uSplashT - iA.w, T = iB.w, f = age / T, kind = iC.x;
  vWet = iC.w;
  vS = vec3(f, iC.z, kind);
  bool lands = kind < 0.5 || kind > 2.5;
  float lies = kind < 0.5 ? REST : lands ? LIES : 0.0;
  if (lands && age > 0.0 && age < T + lies + 0.5) {
    // (T is till it is back at the uncut surface: over a path it has further to fall, to the floor there)
    vec3 l = flight(T);
    float d = max(l.y - floorAt(l.xz), 0.0), vd = max(9.81 * T - iB.y, 0.1);
    T += min(uSnowy > 0.5 && kind < 0.5 ? d / 0.8 : (sqrt(vd * vd + 19.62 * d) - vd) / 9.81, 0.5);
  }
  if (age <= 0.0 || age >= T + lies) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 p, v0 = iB.xyz;
  float t = min(age, T), fall = 4.905 * t * t, off;
  vec2 way = normalize(v0.xz + 1e-5);
  if (kind < 0.5) {
    vec3 c = flight(t), vel = age < T ? v0 - vec3(0.0, 9.81 * t, 0.0) : vec3(0.0);
    float g = floorAt(c.xz);
    c.y = age < T ? max(c.y, g) : g;
    if (uSnowy > 0.5) vel = age < T ? v0 * exp(-t / 0.24) * 0.5 : vec3(0.0);
    // (never much under a pixel, and then fainter instead; drawn out a little along its flight, as the eye smears it)
    float d = length(c - uCamPos), w = max(iC.y, 0.00036 * d);
    vec2 sv = vec2(dot(vel, camR), dot(vel, camU)), dir = dot(sv, sv) > 1e-6 ? normalize(sv) : vec2(0.0, 1.0);
    vec2 q = dir * position.y * (w + length(sv) * 0.0035) + vec2(dir.y, -dir.x) * position.x * w;
    p = c + camR * q.x + camU * q.y;
    vAlpha = min(iC.y / w * 1.25, 1.0) * smoothstep(0.0, 0.03, age) * (1.0 - smoothstep(0.0, REST, age - T));
    // (on the Beach nearer to the sand's own tone, and fainter: its sand is so pale that they were specks, dark on the light and white on the shade)
    off = mix(mix(-0.3, -0.12, uDusk), mix(0.12, 0.03, uDusk), fract(iC.z * 7.3)) * (1.0 - 0.35 * iC.w);
    vAlpha *= 1.0 - 0.35 * uDusk;
  } else if (kind < 1.5) {
    // a stream: what left there slowest lies low at its foot, what left fastest leads at its tip, and the line they
    // make leans outward and lengthens as they fly; it spreads as it goes
    float s = mix(0.22, 1.0, position.y * 0.5 + 0.5);
    p = iA.xyz + v0 * s * t - vec3(0.0, fall, 0.0);
    vec3 along = normalize(v0), look = normalize(p - uCamPos), across = normalize(mix(vec3(-way.y, 0.0, way.x), normalize(cross(along, look)), 0.6));
    p += across * position.x * iC.y * (0.55 + 1.1 * s * f);
    vAlpha = smoothstep(0.0, 0.03, age);
    // (the far side of the ring shows its inner, shaded face; the near side is seen from above, lit)
    off = -0.14 + 0.08 * dot(way, normalize(uCamPos.xz - iA.xz)) + 0.08 * (fract(iC.z * 5.1) - 0.5);
  } else if (kind > 2.5) {
    // a lump that broke off: heavy enough to fly its arc, and it lies where it drops till it has sunk in
    vec3 c = flight(t);
    float g = floorAt(c.xz);
    c.y = age < T ? max(c.y, g) : g;
    float left = 1.0 - smoothstep(LIES * 0.45, LIES, age - T), w = max(iC.y, 0.0011 * length(c - uCamPos)) * (0.55 + 0.45 * left);
    p = c + (camR * position.x + camU * (position.y * 0.85 + 0.35 * left)) * w;
    vAlpha = left;
    vS.x = t * (iC.z - 0.5) * 14.0; // (how far it has tumbled)
    off = -0.13;
  } else {
    // dust: slows at once in the air, then drifts off on the wind, spreading
    float tau = mix(0.16, 0.26, uSnowy), slow = tau * (1.0 - exp(-age / tau));
    p = iA.xyz + v0 * slow + vec3(uWindDir.x, 0.12, uWindDir.y) * 0.22 * uWind.x * age;
    float r = iC.y * (0.5 + 1.1 * sqrt(f));
    p += camR * position.x * r + camU * (position.y * 0.7 + 0.35) * r;
    // (the snow's powder is thicker, and hangs. Up in the light it is brighter than the snow it came from.
    // It settles, into the path where there is one)
    p.y -= uSnowy * (0.13 * age * age + 0.6 * smoothstep(0.0, 0.7, f) * (terrainAt(p.xz).x - floorAt(p.xz)));
    p += uSnowy * vec3(uWindDir.x, 0.0, uWindDir.y) * 0.18 * uWind.x * age;
    vAlpha = smoothstep(0.0, 0.12, f) * (1.0 - f) * (1.0 - f) * (1.0 + 1.5 * uSnowy);
    off = mix(0.03, 0.07 + 0.1 * (fract(iC.z * 9.7) - 0.5), uSnowy);
  }
  vec4 dyn = dynAt(iA.xz);
  vec3 n = terrainAt(iA.xz).yzw;
  // (the side of the curtain turned to the sun is lit, the other in its own shade)
  float side = dot(way, normalize(uSunDir.xz + 1e-5)) * (1.0 - uSunDir.y);
  vTone = coverTone(iA.xz, n, dyn, vec4(0.5)) + off * (1.0 - 0.4 * iC.w) + 0.1 * side * dyn.g * uKey.x;
  vSky = skyLit(normalize(n + vec3(way.x, 0.0, way.y) * 0.4), dyn.g);
#ifdef VIOLET
  // (it turns as it flies: now violet, now pale)
  // (the salt's single grains are light: darker than the ground they were specks)
  float own = uByHand < 0.5 ? vTone - 0.03 : iC.x < 0.5 ? max(vTone, 0.72) : vTone - 0.14;
  vOwn = vec4(mineralAt(own, fract(iC.z * 11.3) + 0.35 * sin(age * 11.0 + iC.z * 60.0)), step(fract(iC.z * 3.7 + 0.13), iC.w));
  vWet = 0.0;
#endif
  vFog = fogAt(p);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`
export const sandFrag = /* glsl */ `
uniform sampler2D uLut, uDepth;
uniform float uSnowy;
uniform float uByHand; // 1: hidden by the scene's depth by hand (drawn over the water pass, which has none of its own)
uniform vec4 uSpK, uSnowC;
uniform vec3 uBg;
in vec2 vUv;
in float vAlpha, vFog, vTone;
in vec3 vSky;
in vec3 vS;
flat in float vWet;
#ifdef VIOLET
flat in vec4 vOwn;
uniform vec3 uSpark, uSparkCol;
#endif
out vec4 o;
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
}
void main() {
  if (uByHand > 0.5 && gl_FragCoord.z > texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) discard;
  float a, t = vTone, r = length(vUv);
  if (vS.z < 0.5) a = 1.0 - smoothstep(0.5, 1.0, r * mix(0.8, 1.35, n2(vUv * 1.4 + vS.y * 53.0)));   // (no two alike, none quite round)
  else if (vS.z < 1.5) {
    // the stream's grains: close together at first, a soft body; then it frays into threads along its flight, and they
    // into grains, till nothing holds together
    float y = vUv.y * 0.5 + 0.5, s = vS.y * 61.0, f = vS.x;
    float thread = 0.6 * n2(vec2(vUv.x * 3.0 + s, y * 2.0 + s)) + 0.4 * n2(vec2(vUv.x * 7.0 + s * 1.7, y * 5.0));
    float grain = n2(vec2(vUv.x * 9.0 + s, y * 40.0 + s * 2.3));
    // (it thins to a point: fewer and fewer left as fast as its tip)
    float body = (1.0 - smoothstep(0.1, 1.0, abs(vUv.x) + 0.75 * y * y)) * (1.0 - smoothstep(0.2, 0.95, y + 0.25 * (thread - 0.5))) * smoothstep(0.0, 0.35, y);
    float left = body * mix(1.0, 0.35 + 0.65 * grain, 0.4 + 0.6 * f);
    a = smoothstep(0.0, 0.7, left - mix(0.0, 0.95, smoothstep(0.1, 0.95, f)) * (1.0 - thread)) * mix(0.7, 0.45, f) * mix(1.0, 0.7, vWet);
    t += 0.2 * (grain - 0.5) + 0.16 * (y - 0.2);
  } else if (vS.z < 2.5) {
    a = 0.2 * smoothstep(1.0, 0.1, r + 0.5 * (n2(vUv * 1.6 + vS.y * 41.0) - 0.5));
    if (uSnowy > 0.5) {
      // a billow of powder: it curls as it opens and wears away in wisps, light on top and shaded under
      float curl = 0.65 * n2(vUv * 1.9 + vS.y * 41.0 - vec2(0.0, vS.x)) + 0.35 * n2(vUv * 4.6 + vS.y * 17.0 + vec2(vS.x, 0.0));
      a = 0.42 * smoothstep(1.0, 0.15, r + 0.9 * (curl - 0.45)) * smoothstep(0.0, 0.35, curl - 0.45 * vS.x + 0.1);
      t += 0.13 * vUv.y + 0.2 * (curl - 0.5);
    }
  } else {
    // a lump: broken, not round, its top in the light and its under side in the shade
    vec2 q = mat2(cos(vS.x), sin(vS.x), -sin(vS.x), cos(vS.x)) * vUv;
    float rough = n2(q * 1.7 + vS.y * 47.0);
    a = 1.0 - smoothstep(0.62, 0.8, r + 0.75 * (rough - 0.5));
    t += 0.34 * vUv.y + 0.2 * (rough - 0.5);
  }
  a *= vAlpha;
  if (a <= 0.004) discard;
#ifdef VIOLET
  if (uByHand > 0.5 && vS.z < 0.5) t = max(t, 0.72); // (light, as the salt's: sandVert)
#endif
  // (wet, as groundFrag has it)
  vec3 c = texture(uLut, vec2(clamp(t, 0.002, 0.998), (uSnowC.y + 0.5) / uSpK.w)).rgb * mix(vec3(1.0), vec3(0.66, 0.635, 0.61), vWet);
  c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), 0.3 * vWet) * vSky;
#ifdef VIOLET
  c = mix(c, vOwn.rgb * vSky * (1.0 + 1.2 * (t - vTone)), vOwn.a);
  if (vS.z < 0.5) c = mix(c, uSparkCol, vOwn.a * step(0.8, fract(vS.y * 17.0)) * pow(0.5 + 0.5 * sin(vS.x * 25.0 + vS.y * 80.0), 6.0) * min(uSpark.x, 1.0));
#endif
  o = vec4(mix(c, uBg, vFog), a);
}
`

// ---- fireflies (fireflies.js) ------------------------------------------------------------------------
// One alight: a soft warm-green glow, a card facing the camera, paler at its heart but never white, and laid over the scene more
// than added onto it, so the silver grass behind can't burn it out. Its light on the land is the rest of it (flyLight).
export const fireflyVert = FIELDS + /* glsl */ `
in vec4 aAt;  // where it is, how bright (0..1)
in vec4 aHow; // how warm its light, its size (x), how high over the ground (m), -
uniform float uFlySize; // (m)
out vec2 vQ;
out vec4 vGlow; // its colour, how bright
void main() {
  float d = length(uCamPos - aAt.xyz);
  // (far off it shrinks slower than the rest, or it would be a speck there)
  float s = uFlySize * aHow.y * mix(0.72, 1.0, aAt.w) * max(1.0, sqrt(d / 7.0));
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = aAt.xyz + (camR * position.x + camU * position.y) * s;
  vQ = position.xy;
  vGlow = vec4(mix(vec3(0.62, 0.86, 0.3), vec3(0.84, 0.84, 0.32), aHow.x * aHow.x), aAt.w * (1.0 - fogAt(aAt.xyz)));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  // (a blade's edge just in front of it would cut the glow into slivers: it is held against what stands well before it only)
  vec4 q = projectionMatrix * viewMatrix * vec4(wp + (uCamPos - wp) / d * 0.22, 1.0);
  gl_Position.z = q.z / q.w * gl_Position.w;
}
`
export const fireflyFrag = /* glsl */ `
in vec2 vQ;
in vec4 vGlow;
out vec4 o;
void main() {
  float r2 = dot(vQ, vQ);
  if (r2 > 1.0) discard;
  float rim = (1.0 - r2) * (1.0 - r2), heart = exp(-r2 * 60.0), halo = exp(-r2 * 7.0) * rim;
  vec3 c = mix(vGlow.rgb, vec3(0.88, 0.96, 0.46), heart);
  float a = max(heart * 0.9, halo * 0.55) * vGlow.a;
  o = vec4(c * a, a * 0.8);
}
`
// The light it sheds on the tops of the grass round it, into the window uFlyR: a pool, close and strong with the insect low
// over them, wide and faint as it climbs
export const flyLightVert = /* glsl */ `
in vec4 aAt, aHow;
uniform vec4 uFlyR;
uniform float uFlyReach; // (m)
out vec2 vD;
flat out vec2 vL;
void main() {
  vD = position.xy * uFlyReach;
  vL = vec2(aAt.w * aHow.y, aHow.z);
  gl_Position = vec4((aAt.xz + vD - uFlyR.xy) / uFlyR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const flyLightFrag = /* glsl */ `
uniform float uFlyReach;
in vec2 vD;
flat in vec2 vL;
out vec4 o;
void main() {
  float d2 = dot(vD, vD), w = max(1.0 - d2 / (uFlyReach * uFlyReach), 0.0), h = vL.y - 0.35;
  float e = vL.x * w * w * 0.2 / (d2 + h * h + 0.13);
  o = vec4(e, e * vL.y, 0.0, 1.0);
}
`
// ---- what flies off the Volcano's magma and its fires, and the dust on its wind (embers.js) -------------------------
// One card each, flown from what it left with. Those that glow (sparks, thrown melt, tongues of flame) and those that don't
// (smoke, dust: SMOKY) are drawn apart: the first lower the scene's alpha as the magma does, so they lie in the glow
export const emberVert = FIELDS + /* glsl */ `
in vec4 iA; // where from, when
in vec4 iB; // how fast it left (m/s), how long it lasts (s)
in vec4 iC; // what it is (KIND in embers.js), its size (m), a number of its own, how hot it leaves (smoke: how much a fire lights it from under)
uniform float uSplashT; // now
uniform sampler2D uLut;
uniform vec4 uMagK;
uniform vec3 uBg;
out vec2 vUv;
out vec3 vS; // how far through its life, its number, how hot it is now
out float vAlpha, vFog, vAge;
flat out float vKind;
#ifdef SMOKY
out vec3 vTop, vUnder; // its colour in the light, and lit from under
#endif
#ifdef VIOLET
uniform vec3 uRayCol;
${MINCOL}out vec3 vPale; // (the Exotic Dunes: the mineral's other colour)
out float vShine;  // (how much of it flashes)
#endif
void main() {
  float age = uSplashT - iA.w, T = iB.w, f = age / T, kind = iC.x, s = iC.z;
#ifdef SMOKY
  bool mine = kind > 2.5;
#else
  bool mine = kind < 2.5;
#endif
  if (!mine || age <= 0.0 || age >= T) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vUv = position.xy;
  vKind = kind;
  vAge = age;
  float pull = 0.0; // (how much nearer to the eye it is held against what stands there)
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), p;
  vec2 wind = uWindDir * uWind.x;
  float hot = iC.w;
  vAlpha = 1.0;
#ifndef SMOKY
  if (kind < 0.5) {
    // a spark: flung up, then borne on the hot air. It rises, wanders, goes off on the wind, and cools
    vec3 way = vec3(0.0);
    for (int i = 0; i < 2; i++) { // (now, and a moment ago: which way it goes)
      float a = max(age - 0.025 * float(i), 0.0), kick = 0.35 * (1.0 - exp(-a / 0.35));
      vec3 q = iA.xyz + iB.xyz * kick + vec3(0.0, (0.42 + 0.5 * s) * a * (1.0 - 0.3 * a / T), 0.0);
      vec2 w = vec2(sin(a * (1.7 + 1.3 * s) + s * 40.0), cos(a * (1.3 + 1.7 * fract(s * 7.0)) + s * 70.0)) - vec2(sin(s * 40.0), cos(s * 70.0));
      q.xz += w * 0.13 * min(a, 1.6) + wind * 0.3 * a * smoothstep(0.0, 1.4, a);
      if (i == 0) p = way = q; else way -= q;
    }
    hot *= pow(1.0 - f, 0.6) * (0.86 + 0.14 * sin(age * (9.0 + 7.0 * s) + s * 90.0));
    float d = length(p - uCamPos), full = iC.y * (1.0 - 0.4 * f), w = max(full, 0.0005 * d);
    vec2 sv = vec2(dot(way, camR), dot(way, camU));
    float l = length(sv);
    vec2 dir = l > 1e-5 ? sv / l : vec2(0.0, 1.0), q = dir * position.y * (w + min(l * 0.5, w * 1.1)) + vec2(dir.y, -dir.x) * position.x * w;
    p += camR * q.x + camU * q.y;
    vAlpha = min(full / w * 1.2, 1.0) * smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.75, 1.0, f));
  } else if (kind < 1.5) {
    // thrown melt: heavy, it only flies its arc, and cools a little on the way
    vec3 v = iB.xyz - vec3(0.0, 9.81 * age, 0.0);
    p = iA.xyz + iB.xyz * age - vec3(0.0, 4.905 * age * age, 0.0);
    vec2 sv = vec2(dot(v, camR), dot(v, camU));
    float l = length(sv), w = max(iC.y, 0.0007 * length(p - uCamPos));
    vec2 dir = l > 1e-4 ? sv / l : vec2(0.0, 1.0), q = dir * position.y * w * (1.0 + 0.28 * min(l, 2.5)) + vec2(dir.y, -dir.x) * position.x * w * (1.0 - 0.07 * min(l, 2.5));
    p += camR * q.x + camU * q.y;
    hot -= 0.26 * f + 0.1 * age;
    vAlpha = smoothstep(0.0, 0.03, age) * (1.0 - smoothstep(0.92, 1.0, f));
  } else {
    // a sheet of flame: it stands on its foot and leans on the wind, and its tongues lick up through it (emberFrag)
    float y = position.y * 0.5 + 0.5, H = iC.y * (0.6 + 0.4 * smoothstep(0.0, 0.4, f)), W = iC.y * 0.42;
    p = iA.xyz + iB.xyz * age + (vec3(0.0, 1.0, 0.0) + vec3(wind.x, 0.0, wind.y) * 0.34 * y) * y * H + camR * position.x * W;
    vAlpha = smoothstep(0.0, 0.1, f);
    pull = 0.2;
  }
#else
  float r;
  vec4 dyn = dynAt(iA.xz);
  if (kind < 3.5) {
    // smoke: it slows in the air at once, rises, and goes off on the wind as it spreads
    float slow = 0.3 * (1.0 - exp(-age / 0.3));
    p = iA.xyz + iB.xyz * slow + vec3(0.0, 0.62 * age * (1.0 - 0.3 * f), 0.0) + vec3(wind.x, 0.0, wind.y) * 0.34 * age * smoothstep(0.0, 1.6, age);
    p.xz += 0.1 * age * vec2(sin(age * 1.1 + s * 40.0), cos(age * 0.9 + s * 60.0));
    r = iC.y * (0.6 + 1.5 * sqrt(f));
    vAlpha = smoothstep(0.0, 0.14, f) * (1.0 - f) * (1.0 - f) * 1.5;
  } else {
    // ash a stroke has thrown up: it billows out of the groove, stops at once in the air, hangs, and goes off on the wind as it settles
    float slow = 0.2 * (1.0 - exp(-age / 0.2));
    p = iA.xyz + iB.xyz * slow + vec3(wind.x, 0.0, wind.y) * 0.3 * age;
    r = iC.y * (0.55 + 1.15 * sqrt(f));
#ifdef VIOLET
    p.y += r * 0.3 + 0.24 * age - 0.075 * age * age; // (lighter: it lifts, and settles slowly)
#else
    p.y += r * 0.3 + 0.1 * age - 0.11 * age * age;
#endif
    vAlpha = smoothstep(0.0, 0.08, f) * pow(1.0 - f, 1.5) * 1.6;
  }
  // in the colour of the ash, lighter up in the air and into the distance; what is under it lights it from there
  float tone = kind < 3.5 ? 0.2 + 0.2 * dyn.g * uKey.x : coverTone(iA.xz, vec3(0.0, 1.0, 0.0), dyn, vec4(0.5)) + 0.13;
  vec3 ash = textureLod(uLut, vec2(clamp(tone, 0.002, 0.998), lutY(uSnowC.y)), 0.0).rgb * skyLit(vec3(0.0, 1.0, 0.0), dyn.g);
  vTop = mix(ash, uBg, kind < 3.5 ? 0.18 : 0.1);
  float high = max(p.y - terrainAt(p.xz).x, 0.0);
  vUnder = vec3(1.0, 0.36, 0.1) * (textureLod(uFlyL, rectUv(p.xz, uFlyR), 0.0).r * exp(-high / 0.8) * uMagK.x * 0.55 + iC.w * exp(-age * 1.1) * 0.8);
#ifdef VIOLET
  // the mineral, stirred up (iC.w: how much of it there was; the rest is sand): both its colours at once, sliding from the one to
  // the other as it turns; light shows through it where it hangs before the sun, and after dark it glows a little
  float film = 0.2 + 0.7 * (s - 0.5) + 0.3 * f, mt = uSandW.y - 0.02 - (1.0 - dyn.g) * 0.22, m = iC.w, through = pow(max(dot(normalize(p - uCamPos), uSunDir), 0.0), 2.0) * dyn.g * uKey.x;
  vec3 sky = skyLit(vec3(0.0, 1.0, 0.0), dyn.g), sunny = uRayCol * 0.3 * through;
  vPale = mix(mix(ash * 1.06, mineralAt(mt + 0.08, film + 0.5) * sky, m), uBg, 0.1) + sunny;
  vTop = mix(mix(ash, mineralAt(mt, film - 0.25) * sky, m), uBg, 0.1) + sunny;
  vUnder = uMinG * vec3(0.3, 0.32, 0.85) * uMinK.w * m * (1.0 - 0.6 * f);
  vShine = m * dyn.g;
#endif
  p += camR * position.x * r + camU * position.y * r * (kind < 3.5 ? 0.92 : 0.72);
#endif
  vS = vec3(f, s, hot);
  vFog = fogAt(p);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
#ifdef SMOKY
  pull = r * 0.6; // (so neither the ground nor a blade cuts a straight edge through it)
#endif
  if (pull > 0.0) {
    vec4 q = projectionMatrix * viewMatrix * vec4(p + normalize(uCamPos - p) * pull, 1.0);
    gl_Position.z = q.z / q.w * gl_Position.w;
  }
}
`
export const emberFrag = /* glsl */ `
uniform sampler2D uLut;
uniform vec4 uSpK;
uniform vec2 uMagRow;
uniform vec3 uBg;
in vec2 vUv;
in vec3 vS;
in float vAlpha, vFog, vAge;
flat in float vKind;
#ifdef SMOKY
in vec3 vTop, vUnder;
#endif
#ifdef VIOLET
in vec3 vPale;
in float vShine;
uniform vec3 uSpark, uSparkCol;
#endif
out vec4 o;
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
}
vec3 heat(float t) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), (uMagRow.x + 0.5) / uSpK.w), 0.0).rgb; }
void main() {
  float a, r = length(vUv), f = vS.x, s = vS.y;
  vec3 c;
#ifdef SMOKY
  // a billow: it curls as it opens and wears away in wisps
  float curl = 0.65 * n2(vUv * 1.8 + s * 41.0 - vec2(0.0, f * 1.4)) + 0.35 * n2(vUv * 4.3 + s * 17.0 + vec2(f, 0.0));
  a = smoothstep(1.0, 0.1, r + 0.95 * (curl - 0.45)) * smoothstep(0.0, 0.4, curl - 0.4 * f + 0.1) * vAlpha * (vKind < 3.5 ? 0.5 : 0.62);
  float up = smoothstep(-0.7, 0.7, vUv.y + 1.6 * (curl - 0.5));
#ifdef VIOLET
  c = mix(vTop, vPale, smoothstep(0.3, 0.72, curl + 0.2 * vUv.x + 0.14 * vUv.y)) * mix(0.86, 1.08, up) + vUnder * mix(0.9, 0.4, up);
  a *= 0.8;
#else
  c = vTop * (vKind < 3.5 ? mix(0.76, 1.08, up) : mix(0.84, 1.1, up)) + vUnder * mix(0.95, 0.12, up);
#endif
#else
  if (vKind < 0.5) {
    a = 1.0 - smoothstep(0.35, 1.0, r * mix(0.85, 1.25, n2(vUv * 1.3 + s * 53.0)));
    c = heat(vS.z + 0.1 * (1.0 - r));
  } else if (vKind < 1.5) {
    // (a blob of it: hottest where it is thickest)
    a = 1.0 - smoothstep(0.68, 0.95, r * mix(0.85, 1.25, n2(vUv * 1.2 + s * 53.0)));
    c = heat(vS.z + 0.16 * (0.55 - r));
  } else {
    // Three tongues of it side by side, each round at its foot, bent by the air that runs up it and drawn out to a point; at the
    // end they come away from what burns and are gone. In a few flat tones, the hottest low down at its heart
    float y = vUv.y * 0.5 + 0.5, t = vAge, late = smoothstep(0.5, 1.0, f), in_ = 0.0;
    for (int i = 0; i < 3; i++) {
      float n = float(i) - 1.0, k = fract(s * (37.0 + 23.0 * n) + 0.31 * n), k2 = fract(k * 7.3), foot = (0.04 + 0.12 * k2) * abs(n) + 0.34 * late;
      float h = (0.6 + 0.4 * k2) * (1.0 - 0.36 * abs(n)) * (0.84 + 0.16 * sin(t * (5.0 + 4.0 * k) + k * 30.0)) - foot, v = (y - foot) / h;
      if (v <= 0.0 || v >= 1.0) continue;
      float bend = v * (0.26 * sin(y * 4.6 - t * 7.5 + k * 40.0) + 0.12 * sin(y * 11.0 - t * 12.0 + k2 * 40.0)) - 0.16 * n * v;
      float w = 0.38 * sqrt(min(v * 3.6, 1.0)) * pow(1.0 - v, 0.85) * (1.0 - 0.7 * late) * (1.0 - 0.2 * abs(n));
      in_ = max(in_, (w - abs(vUv.x - 0.4 * n - 0.2 * (k - 0.5) - bend)) / 0.38);
    }
    // (its rim is thin: one flame in front of another darkens it but little)
    a = smoothstep(0.0, 0.07, in_) * mix(0.32, 0.94, smoothstep(0.1, 0.26, in_)) * mix(0.4, 1.0, smoothstep(0.0, 0.25, y)) * (1.0 - 0.75 * late * late);
    c = heat(vS.z * (0.47 + 0.16 * smoothstep(0.12, 0.2, in_) + 0.14 * smoothstep(0.36, 0.48, in_) + 0.1 * smoothstep(0.62, 0.76, in_)) - 0.13 * y);
  }
  a *= vAlpha;
#endif
  a *= 1.0 - 0.7 * vFog;
  if (a <= 0.004) discard;
  o = vec4(mix(c, uBg, vFog) * a, a);
#ifdef VIOLET
  // here and there a grain in it flashes as it turns
  vec2 q = vUv * 9.0 + s * vec2(37.0, 91.0) - vec2(0.0, 2.0 * f), cell = floor(q);
  float k = h2(cell + 9.1), flash = pow(0.5 + 0.5 * sin(vAge * (5.0 + 7.0 * k) + k * 60.0), 14.0) * step(h2(cell + 2.7), 0.3);
  flash *= smoothstep(0.15, 0.05, length(q - cell - 0.25 - 0.5 * vec2(h2(cell), h2(cell + 5.3))));
  o.rgb += uSparkCol * mix(vec3(0.8, 0.74, 1.0), vec3(0.74, 0.95, 1.0), k) * flash * vShine * min(uSpark.x, 1.0) * smoothstep(0.03, 0.2, a);
#endif
}
`
// ---- falling ash (the Volcano) -------------------------------------------------------------------------------
// Flakes of it coming down round the focus, light and slow, each rocking from side to side as a leaf does, now broad to the eye and
// now edge on. Grey, the colour of what they fall on, a few of them dark cinders; over the magma it lights them from below.
export const ashVert = FIELDS + /* glsl */ `
in vec4 aFlake; // its place in the box (0..1), its height there, a number of its own
uniform vec4 uFall;   // the box's width and height (m), a flake's size (m), how many are out (share of them)
uniform vec4 uFallAt; // the focus (m), the clock (s)
uniform vec2 uFallen; // how far the wind has carried them, how far they have fallen (m)
uniform vec4 uMagK;
out vec2 vUv;
out float vTone, vFog, vAlpha;
flat out float vOwn;
out vec3 vSky;
void main() {
  float ph = aFlake.w * 37.0, r = fract(ph * 11.3), out_ = uFall.w - r;
  if (out_ <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float k = fract(ph * 4.3), sw = uFallAt.w * (1.2 + 1.1 * fract(ph * 2.3)) + ph * 6.0, a = ph * 9.0;
  vec2 xz = aFlake.xy * uFall.x + uWindDir * (0.7 + 0.6 * fract(ph * 1.7)) * uFallen.x + vec2(cos(a), sin(a)) * 0.1 * sin(sw);
  xz = uFallAt.xz + mod(xz - uFallAt.xz + 0.5 * uFall.x, uFall.x) - 0.5 * uFall.x;
  float ground = max(terrainAt(xz).x, 0.0), y = uFall.y * (1.0 - fract(aFlake.z + uFallen.y * (0.6 + 0.8 * k) / uFall.y));
  vec3 c = vec3(xz.x, ground + y - 0.03 * cos(2.0 * sw), xz.y);
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float d = length(c - uCamPos), turn = a + 0.8 * sin(sw * 0.7), edge = mix(0.3, 1.0, abs(cos(sw + 0.6)));
  float big = pow(fract(ph * 3.1), 2.5), s = max(uFall.z * (0.6 + 1.7 * big), 0.00045 * d) * smoothstep(2.5, 6.0, d) * clamp(out_ / 0.04, 0.0, 1.0);
  vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (position.xy * vec2(1.0, edge)) * s;
  vec3 p = c + camR * q.x + camU * q.y;
  vUv = position.xy;
  vOwn = ph;
  vAlpha = smoothstep(0.0, 0.12, y) * mix(0.42, 0.85, smoothstep(0.05, 0.5, big));
  vec4 dyn = dynAt(xz);
  vTone = (fract(ph * 5.3) < 0.3 ? 0.14 : 0.36) + 0.16 * fract(ph * 8.9) + 0.1 * (edge - 0.6);
  vSky = skyLit(vec3(0.0, 1.0, 0.0), dyn.g) + vec3(2.4, 0.75, 0.15) * textureLod(uFlyL, rectUv(xz, uFlyR), 0.0).r * exp(-y / 0.9) * uMagK.x;
  vFog = 0.7 * fogAt(p);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`
export const ashFrag = /* glsl */ `
uniform sampler2D uLut;
uniform vec4 uSpK, uSnowC;
uniform vec3 uBg;
in vec2 vUv;
in float vTone, vFog, vAlpha;
flat in float vOwn;
in vec3 vSky;
out vec4 o;
void main() {
  float q = atan(vUv.y, vUv.x), r = length(vUv) * (1.2 + 0.2 * sin(2.0 * q + vOwn * 5.0) + 0.16 * sin(3.0 * q + vOwn * 11.0) + 0.1 * sin(5.0 * q + vOwn * 17.0));
  float a = (1.0 - smoothstep(0.45, 1.0, r)) * vAlpha;
  if (a <= 0.01) discard;
  o = vec4(mix(texture(uLut, vec2(clamp(vTone, 0.002, 0.998), (uSnowC.y + 0.5) / uSpK.w)).rgb * vSky, uBg, vFog), a);
}
`
export const copyFrag = /* glsl */ `
uniform sampler2D uSrc;
in vec2 vUv;
out vec4 o;
void main() { o = texture(uSrc, vUv); }
`
// the Marsh's rain: the same quads, drawn after the water's pass (so a streak over a pool shows the
// water behind it, not the bare bed), see-through, and hidden by hand where the scene stands in front
export const rainFrag = BEAD + /* glsl */ `
uniform sampler2D uLut;
uniform sampler2D uDepth;
uniform sampler2D uScene; // the scene before the water (over land, what the eye sees behind a streak)
uniform vec4 uSand;
uniform vec4 uSpK;
uniform vec4 uSnowC;
uniform vec3 uBg;
in vec2 vUv;
in float vFog;
in float vTone;
in float vAlpha;
out vec4 o;
void main() {
  if (gl_FragCoord.z > texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) discard;
  // full across most of its width, tapering toward both ends
  float a = (1.0 - smoothstep(0.5, 1.0, abs(vUv.x))) * (1.0 - smoothstep(0.3, 1.0, abs(vUv.y))) * vAlpha;
  if (a <= 0.004) discard;
  // the rain's colour, as a painter sets a streak against what is behind it: the water's light over
  // dark water and shade, and over bright grass a cool light grey just lighter than the grass (once a
  // darker grey there, which read as dark scratches)
  vec3 behind = texelFetch(uScene, ivec2(gl_FragCoord.xy * vec2(textureSize(uScene, 0)) / vec2(textureSize(uDepth, 0))), 0).rgb;
  float bl = dot(behind, vec3(0.2126, 0.7152, 0.0722));
  if (vTone > 1.5) {
    // a splash's droplet: a bead of water, round (a little drawn out along its flight), in the light of the hour
    float ad = (1.0 - smoothstep(0.45, 1.0, length(vUv))) * vAlpha;
    if (ad <= 0.004) discard;
    vec3 cd = bead(vUv, behind);
    if (vTone > 3.5) cd = mix(cd, behind * mix(vec3(1.5, 1.46, 1.4), vec3(0.66, 0.62, 0.58), smoothstep(0.35, 0.6, bl)), 0.65); // (grains: pale over wet sand, dark over dry)
    else if (uSand.x > 0.0) cd = mix(cd, behind * vec3(0.8, 0.84, 0.92), smoothstep(0.55, 0.75, bl));
    o = vec4(mix(cd, uBg, vFog), ad);
    return;
  }
  vec3 light = mix(texture(uLut, vec2(vTone, (uSnowC.y + 0.5) / uSpK.w)).rgb, uBg, 0.3);
  vec3 c = mix(light, mix(behind, mix(uBg, vec3(1.0), 0.55), 0.5), smoothstep(0.42, 0.62, bl));
  // (over pale sand nothing is lighter: there the streak is a cool grey a little darker than the sand)
  if (uSand.x > 0.0) c = mix(c, behind * vec3(0.8, 0.84, 0.92), smoothstep(0.5, 0.7, bl));
  o = vec4(mix(c, uBg, vFog), a);
}
`

// ---- depth of field ------------------------------------------------------------------------
// Circle of confusion from view depth d against the focus distance F: (d - F) / d, the way a lens
// does it (foreground blurs fast, the distance approaches a maximum). A band of |rel| < sharp stays
// fully crisp; negative = nearer than focus.
const COC = /* glsl */ `
uniform vec4 uDof; // focus distance, sharp band, aperture, max radius (half-res px)
uniform sampler2D uDepth;
uniform vec2 uClip; // camera near, far
float viewDepth(vec2 uv) {
  float z = texture(uDepth, uv).r;
  return (uClip.x * uClip.y) / (uClip.y - z * (uClip.y - uClip.x));
}
// The Exotic Beach's sea hides how far off its bed lies, and in the deep there is none: what is seen there goes by its surface. (uSeaP: that
// as a plane, by where on the screen; w 0: no such sea)
uniform vec4 uSeaP;
float seenDepth(vec2 uv) {
  float d = viewDepth(uv);
  if (uSeaP.w <= 0.0) return d;
  float k = dot(uSeaP.xyz, vec3(uv * 2.0 - 1.0, 1.0));
  return k > 1e-4 ? min(d, uSeaP.w / k) : d;
}
uniform vec4 uSide; // side blur: starts at this |x| (0 centre .. 1 screen edge), strength at the edge,
                    // share kept at the bottom edge (the foreground already blurs), -
float cocOf(float d) {
  float rel = (d - uDof.x) / max(d, 1e-3);
  return sign(rel) * clamp((abs(rel) - uDof.y) * uDof.z, 0.0, 1.0);
}
// the lens blur plus a gentler blur toward the left and right edges. The larger of the two wins (they
// don't stack), and the side blur tapers off toward the bottom, where the foreground is blurred anyway.
float cocAt(float d, vec2 uv) {
  float rel = (d - uDof.x) / max(d, 1e-3);
  float a = clamp((abs(rel) - uDof.y) * uDof.z, 0.0, 1.0);
  float b = smoothstep(uSide.x, 1.0, abs(uv.x * 2.0 - 1.0)) * uSide.y * mix(uSide.z, 1.0, smoothstep(0.0, 0.55, uv.y));
  // side blur counts as background; only where the lens blur leads does nearness decide the order
  return (rel < 0.0 && a >= b ? -1.0 : 1.0) * max(a, b);
}
`
// ---- the sky -------------------------------------------------------------------------------------
// One function of the direction looked in, for the water's mirror (waterFrag) and the dome (skyFrag). It
// turns with the sun: see SKY in daylight.js.
const SKY = /* glsl */ `
uniform vec3 uSkySun;   // the way to the sun, below the horizon too
uniform vec3 uSkyZen, uSkyHor, uSkyGlow, uSkyAnti;
uniform vec4 uSkyK;     // the glow toward the sun, the rosy band across from it, the wisps, the stars
uniform vec4 uSkyC;     // the colour of the sun's (the moon's) light, and how clear the sky is
float kHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float kNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(kHash(i), kHash(i + vec2(1, 0)), u.x), mix(kHash(i + vec2(0, 1)), kHash(i + vec2(1, 1)), u.x), u.y);
}
// what the sun's place adds to the plain gradient c in the direction d: the glow along the horizon under
// it and round it, and across from it the rosy band
vec3 skyTurn(vec3 c, vec3 d) {
  float up = max(d.y, 0.0);
  float a = 0.5 + 0.5 * dot(normalize(d.xz + vec2(1e-5)), normalize(uSkySun.xz + vec2(1e-5)));  // 1 toward the sun .. 0 away
  c = mix(c, uSkyAnti, uSkyK.y * (1.0 - a) * (1.0 - a) * smoothstep(0.02, 0.16, up) * exp(-up * 1.6));
  float h = max(dot(d, uSkySun), 0.0);
  c = mix(c, uSkyGlow, min(uSkyK.x * (0.85 * a * a * a * exp(-up * 2.2) + 0.35 * pow(h, 10.0)), 1.0));
  return c;
}
// A few thin clouds, brushed out along the wind: long soft strokes, thick in the middle and drawn out to
// nothing at the ends, in patches with wide clear sky between. 0..1
float skyWisps(vec3 d, vec2 wd, float t) {
  vec2 p = d.xz / (max(d.y, 0.0) + 0.22) * 1.5 - wd * t * 0.012;
  vec2 q = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
  q.y += (kNoise(q * vec2(0.7, 0.9) + 3.0) - 0.5) * 0.55;   // (the strokes bow a little)
  float s = kNoise(q * vec2(0.8, 4.2)) * 0.6 + kNoise(q * vec2(1.9, 10.0) + 7.0) * 0.4;
  return smoothstep(0.46, 0.82, s) * smoothstep(0.42, 0.68, kNoise(q * vec2(0.45, 0.8) + 19.0));
}
// their colour: pale, warmed by the sun on its side of the sky, and at dusk lit from under in its glow
vec3 wispCol(vec3 c, vec3 d) {
  float a = 0.5 + 0.5 * dot(normalize(d.xz + vec2(1e-5)), normalize(uSkySun.xz + vec2(1e-5)));
  return mix(mix(c, uSkyC.rgb, 0.55), uSkyGlow, 0.6 * a * min(uSkyK.x, 1.0));
}
`
// the dome, for a view that reaches over the horizon (the game camera's doesn't)
export const skyVert = /* glsl */ `
out vec3 vD;
void main() {
  vD = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}
`
export const skyFrag = SKY + /* glsl */ `
uniform vec3 uSunDir, uBg;
uniform vec4 uKey;
uniform vec2 uWindDir;
uniform float uTime, uNight;
in vec3 vD;
out vec4 o;
void main() {
  vec3 d = normalize(vD);
  float up = max(d.y, 0.0);
  vec3 c = mix(uSkyHor, uSkyZen, 1.0 - exp(-up * 3.2));
  // stars: a few of them bright, each in its own cell of the sky, none low in the haze
  if (uSkyK.w > 0.0 && up > 0.05) {
    vec2 sp = vec2(atan(d.z, d.x) * 28.0 * sqrt(max(1.0 - up * up, 0.05)), asin(up) * 28.0), id = floor(sp);
    float h = kHash(id + 3.7);
    vec2 at = id + 0.2 + 0.6 * vec2(kHash(id + 1.3), kHash(id + 8.1));
    float r = 0.03 + 0.05 * h * h * h;
    c += vec3(0.85, 0.92, 1.0) * step(0.45, h) * (1.0 - smoothstep(r * 0.4, r, length(sp - at))) * (0.35 + 0.65 * h * h) * uSkyK.w * smoothstep(0.05, 0.3, up);
  }
  c = skyTurn(c, d);
  float w = skyWisps(d, uWindDir, uTime) * uSkyK.z;
  float cd = dot(d, uSunDir), seen = uSkyC.w * smoothstep(0.0, 0.3, uKey.x);
  // the sun, or the moon, and the light round it: a soft disc, painted larger than life
  c = mix(c, uSkyC.rgb, seen * (0.4 * pow(max(cd, 0.0), 90.0) + 0.12 * pow(max(cd, 0.0), 12.0)) * mix(1.0, 0.5, uNight));
  c = mix(c, mix(uSkyC.rgb, vec3(1.0), 0.6), seen * smoothstep(0.99935, 0.99955, cd));
  c = mix(c, wispCol(c, d), w * 0.6);
  o = vec4(mix(uBg, c, smoothstep(0.0, 0.07, d.y)), 1.0);
}
`

// Godray haze: each pixel's camera ray, from the eye to the surface it hits, is integrated through
// every beam's Gaussian profile in closed form (the squared distance to a beam axis is quadratic
// along the ray, so the integral is an erf). The colour leans toward the haze colour, never past it.
const RAY_AIR = /* glsl */ `
uniform vec3 uSunDir;
uniform sampler2D uDyn;
uniform vec4 uDynRect;
uniform vec3 uCamPos;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uRayCol;
` + RAYS + /* glsl */ `
float erfa(float x) { return tanh(1.2027606 * x); }
vec3 withRays(vec3 col, vec2 uv, float depth) {
  if (uRayP.x <= 0.0) return col;
  vec4 q = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(q.xyz / q.w);
  vec3 v = normalize(mat3(uCamWorld) * dv);
  float T = min(depth / max(-dv.z, 1e-3), 80.0);
  float vs = dot(v, uSunDir);
  float A = max(1.0 - vs * vs, 0.02);
  float sum = 0.0;
  for (int i = 0; i < NRAYS; i++) {
    if (uRayS[i] <= 0.0) continue;
    vec3 G = uRayA[i].xyz;
    float r = uRayA[i].w;
    vec3 w0 = uCamPos - G;
    float ws = dot(w0, uSunDir);
    float B = dot(w0, v) - ws * vs;
    float C = dot(w0, w0) - ws * ws;
    float tc = -B / A;
    float dmin2 = max(C - B * B / A, 0.0);
    if (dmin2 > 9.0 * r * r) continue;
    float k = sqrt(A) / r;
    // path length through the beam in units of its own width, so a beam seen across reads about 1
    float through = 0.5 * (erfa((T - tc) * k) - erfa(-tc * k)) / sqrt(A);
    // even along its length: it only eases in just above the grass, where the light lands, and
    // thins out toward uRayP.z
    vec3 pc = uCamPos + clamp(tc, 0.0, T) * v;
    float h = pc.y - G.y;
    float fade = smoothstep(-0.1, 0.7, h) * (1.0 - smoothstep(0.35 * uRayP.z, uRayP.z, h));
    fade *= rayStreaks(rayAcross(pc, i), i, uRayTime);
    // a beam the camera stands in would wash the whole view: haze within a few metres of the eye fades
    fade *= smoothstep(1.5, 4.5, tc);
    vec2 duv = (G.xz - uDynRect.xy) / uDynRect.zw;
    float lit = smoothstep(0.45, 0.95, texture(uDyn, duv).g);
    sum += uRayS[i] * lit * fade * through * exp(-dmin2 / (r * r));
  }
  return mix(col, uRayCol, clamp(sum * uRayP.x, 0.0, 0.4));
}
`
// full -> half resolution, CoC into alpha
export const cocFrag = COC + RAY_AIR + /* glsl */ `
uniform sampler2D uScene;
in vec2 vUv;
out vec4 o;
void main() {
  // the four full-res depths under this half-res pixel: keep the nearest, so thin near blades keep their blur
  vec2 t = 0.25 / vec2(textureSize(uDepth, 0)) * 2.0;
  float d = min(min(seenDepth(vUv + vec2(-t.x, -t.y)), seenDepth(vUv + vec2(t.x, -t.y))),
                min(seenDepth(vUv + vec2(-t.x, t.y)), seenDepth(vUv + vec2(t.x, t.y))));
  o = vec4(withRays(texture(uScene, vUv).rgb, vUv, d), cocAt(d, vUv));
}
`
// ---- the light in the air (the Dunes) ------------------------------------------------------------------
// Haze that the sun lights wherever nothing stands in its way. Each view ray is walked from the eye to the surface
// it meets, through the light field sheared along the sun (the shadows of dunes and tussocks as they stand in the
// air, not only where they fall), so the sunlit sand glows off the ground and the air in the shade stays clear (a
// ray glows by the share of its way that lies in sun, so shade never greys over). The haze lies low, thins with
// height, hangs in slow uneven banks, thickens with distance past the focus (what is looked at stays clear), and
// glows most toward the sun. It lies over the sunlight on the land and takes none of it away: what the sun lights
// and the shadows it throws are the ground's own, drawn before this. At a quarter of the resolution, in 12 steps a
// ray, each pixel of a 4 x 4 block starting a sixteenth of a step on from the last; airBlurFrag then averages each
// block, which takes the pattern out exactly and leaves 192 steps' worth of smoothness.
// rgb the light it adds, a how much of what lies behind it hides (less than it adds: light in the air brightens
// what is seen through it more than it hides it, so the sand and the leaves keep their drawing).
export const airFrag = COC + LOOPS + /* glsl */ `
uniform sampler2D uTerrain, uDyn, uSandN;
uniform vec4 uTerrRect, uDynRect;
uniform vec3 uSunDir, uCamPos;
uniform mat4 uInvProj, uCamWorld;
uniform vec2 uWindDir;
uniform vec4 uAir;  // how much haze (1/m), the height it thins over (m), how much more it glows looking into the sun, how much of the light is the sun's own (0 the sky's, even everywhere .. 1)
uniform vec4 uAir2; // the ground's height at the focus (m), how far the wind has carried it (m), how uneven its banks are, the sky's share of its light
uniform float uAirF; // how far off the focus is (m)
uniform vec3 uRayCol, uBg; // the sunlit air's colour, the shaded air's
#ifdef HOT
uniform sampler2D uFlyL; // the magma's light on the land (lava.js)
uniform vec4 uFlyR, uMagK;
uniform vec2 uDust; // the ash on the wind: how much of it, how far it has come (m)
#endif
#ifdef MIST
uniform sampler2D uFlyL; // how much of the mineral lies round about (mineralLightFrag)
uniform vec4 uFlyR;
uniform vec2 uDust; // what the wind has lifted of it: how much, how far it has come (m)
uniform vec3 uMistA, uMistB; // its colours
#endif
in vec2 vUv;
out vec4 o;
int b2(ivec2 c) { return ((c.x ^ c.y) & 1) * 2 + (c.y & 1); }
void main() {
  vec4 q = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(q.xyz / q.w), v = normalize(mat3(uCamWorld) * dv);
  float T = min(seenDepth(vUv) / max(-dv.z, 1e-3), 60.0);
  // only from where the ray comes down into the haze
  float t0 = v.y < -1e-3 ? clamp((uAir2.x + 3.5 * uAir.y - uCamPos.y) / v.y, 0.0, T) : 0.0;
  ivec2 c = ivec2(gl_FragCoord.xy);
  float j = (float(b2(c & 1) * 4 + b2((c >> 1) & 1)) + 0.5) / 16.0;
  float dt = (T - t0) / 12.0, sun = 0.0, all = 0.0;
  vec2 sh = uSunDir.xz / max(uSunDir.y, 0.1);
  int n = LOOP_N(uTerrain, 12);
  for (int i = 0; i < n; i++) {
    float t = t0 + (float(i) + j) * dt;
    vec3 p = uCamPos + v * t;
    float h = max(p.y - textureLod(uTerrain, (p.xz - uTerrRect.xy) / uTerrRect.zw, 0.0).r, 0.0);
    float bank = textureLod(uSandN, (p.xz - uWindDir * uAir2.y) * 0.021 + p.y * 0.013, 0.0).g;
    float d = exp(-h / uAir.y) * mix(1.0, 0.25 + 1.5 * bank, uAir2.z) * mix(0.15, 1.3, smoothstep(0.7, 1.9, t / uAirF));
    float l = textureLod(uDyn, (p.xz - sh * h - uDynRect.xy) / uDynRect.zw, 0.0).g;
    all += d;
    sun += d * mix(0.5, smoothstep(0.15, 0.95, l), uAir.w);
  }
  float share = sun / max(all, 1e-4); // how much of the way through the haze lies in the sun
  all *= dt;
  float s = max(dot(v, uSunDir), 0.0);
  float az = 0.5 + 0.5 * dot(normalize(v.xz + 1e-5), normalize(uSunDir.xz + 1e-5));
  az *= az;
  float lit = 1.0 - exp(-uAir.x * all * share * share * (0.2 + 0.8 * az + uAir.z * s * s * s));
  float veil = 1.0 - exp(-uAir.x * all * uAir2.w);
  o = vec4(uBg * veil * (1.0 - lit) + uRayCol * lit, veil + 0.6 * lit * (1.0 - veil));
#ifdef HOT
  // the fumes that lie over the magma, lit from under: thickest just off it, in wisps that rise and drift
  vec3 hit = uCamPos + v * T;
  float hs = max(hit.y - textureLod(uTerrain, (hit.xz - uTerrRect.xy) / uTerrRect.zw, 0.0).r, 0.0), hot = 0.0;
  int n4 = LOOP_N(uTerrain, 4);
  for (int i = 0; i < n4; i++) {
    float h = 0.1 + 0.3 * float(i) * (1.0 + 0.3 * float(i));
    if (h < hs) continue;
    vec2 q = hit.xz - v.xz * (h - hs) / max(-v.y, 0.15);
    float wisp = textureLod(uSandN, (q - uWindDir * (uAir2.y * 1.4 + h * 0.8)) * vec2(0.055, 0.055) - h * 0.05, 0.0).g;
    hot += textureLod(uFlyL, (q - uFlyR.xy) / uFlyR.zw, 0.0).r * exp(-h / 0.7) * (0.25 + 1.5 * smoothstep(0.3, 0.75, wisp));
  }
  hot = 1.0 - exp(-hot * uMagK.y);
  o.rgb += vec3(0.98, 0.36, 0.12) * hot * (1.0 - 0.6 * o.a);
  o.a = min(o.a + 0.35 * hot * (1.0 - o.a), 1.0);
  // and the ash the wind drives along the ground: low banks of it, drawn out the way they go, thickest where a gust passes,
  // that open and close as they run. The sky and the sun light them, and the magma, from under, where they cross it
  int nd = uDust.x > 0.0 ? n4 : 0;
  float dust = 0.0, under = 0.0;
  for (int i = 0; i < nd; i++) {
    float h = 0.05 + 0.2 * float(i) * (1.0 + 0.3 * float(i));
    if (h < hs) continue;
    vec2 q = hit.xz - v.xz * (h - hs) / max(-v.y, 0.15), w = vec2(dot(q, uWindDir) - uDust.y * (0.9 + 0.3 * h), dot(q, vec2(-uWindDir.y, uWindDir.x)));
    float a = textureLod(uSandN, w * vec2(0.022, 0.056) + vec2(0.0, 0.06 * h), 0.0).g, b = textureLod(uSandN, vec2(w.x + 0.3 * uDust.y, w.y) * vec2(0.05, 0.12) + 0.37, 0.0).g;
    float gust = textureLod(uDyn, (q - uDynRect.xy) / uDynRect.zw, 0.0).r, d = smoothstep(0.62, 1.05, a + 0.45 * (b - 0.5) + 0.3 * gust) * exp(-h / 0.42);
    dust += d;
    under += d * textureLod(uFlyL, (q - uFlyR.xy) / uFlyR.zw, 0.0).r;
  }
  under /= max(dust, 1e-4);
  dust = 0.62 * (1.0 - exp(-1.1 * dust * uDust.x));
  vec3 ash = mix(uBg, uRayCol, 0.25 + 0.4 * share * uAir.w) + vec3(1.0, 0.38, 0.1) * under * uMagK.x * 0.6;
  o.rgb = mix(o.rgb, ash, dust);
  o.a = mix(o.a, 1.0, dust);
#endif
#ifdef MIST
  // the finest of the mineral, that the wind keeps in the air: low banks of it over where it lies, violet and pale by turns, drawn
  // out the way they go, that open and close as they run. Looking toward the sun, the light shows through them
  vec3 hit = uCamPos + v * T;
  float hs = max(hit.y - textureLod(uTerrain, (hit.xz - uTerrRect.xy) / uTerrRect.zw, 0.0).r, 0.0), mist = 0.0, pale = 0.0;
  int nd = LOOP_N(uTerrain, uDust.x > 0.0 ? 5 : 0);
  for (int i = 0; i < nd; i++) {
    float h = 0.07 + 0.17 * float(i) * (1.0 + 0.3 * float(i)), over = smoothstep(-0.5, 0.5, (h - hs) / (0.2 + 0.21 * float(i)));
    if (over <= 0.0) continue;
    vec2 q = hit.xz - v.xz * (h - hs) / max(-v.y, 0.15), w = vec2(dot(q, uWindDir) - uDust.y * (0.75 + 0.3 * h), dot(q, vec2(-uWindDir.y, uWindDir.x)));
    float a = textureLod(uSandN, w * vec2(0.022, 0.08) + vec2(0.0, 0.07 * h), 0.0).g, b = textureLod(uSandN, vec2(w.x + 0.3 * uDust.y, w.y) * vec2(0.05, 0.19) + 0.37, 0.0).g;
    float gust = textureLod(uDyn, (q - uDynRect.xy) / uDynRect.zw, 0.0).r, from = textureLod(uFlyL, (q - uFlyR.xy) / uFlyR.zw, 0.0).r;
    float d = over * smoothstep(0.45, 1.05, a + 0.5 * (b - 0.5) + 0.3 * gust) * (0.1 + 1.2 * from) * exp(-h / 0.45);
    mist += d;
    pale += d * b;
  }
  pale /= max(mist, 1e-4);
  mist = 0.52 * (1.0 - exp(-1.2 * mist * uDust.x));
  vec3 col = mix(uMistA, uMistB, smoothstep(0.35, 0.7, pale)) * mix(0.8, 1.04, share) + uRayCol * 0.35 * share * uAir.w * s * s;
  o.rgb = mix(o.rgb, col, mist);
  o.a = mix(o.a, 1.0, mist);
#endif
}
`
export const airBlurFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 o;
#ifdef MIST
// (never over a rock's edge: the haze behind it ends there)
uniform sampler2D uDepth;
uniform vec2 uClip;
float farAt(vec2 uv) { return (uClip.x * uClip.y) / (uClip.y - textureLod(uDepth, uv, 0.0).r * (uClip.y - uClip.x)); }
void main() {
  float d = farAt(vUv), all = 0.0;
  o = vec4(0.0);
  int n = textureSize(uSrc, 0).x > 0 ? 16 : 0;
  for (int i = 0; i < n; i++) {
    vec2 at = vUv + uTexel * (vec2(float(i % 4), float(i / 4)) - 1.0);
    float k = exp(-abs(farAt(at) - d) * 5.0);
    o += textureLod(uSrc, at, 0.0) * k;
    all += k;
  }
  o /= max(all, 1e-4);
}
#else
void main() {
  // (each read falls between four texels and averages them: 16 in all, each of the 16 starts once)
  o = 0.25 * (texture(uSrc, vUv + uTexel * vec2(-0.5, -0.5)) + texture(uSrc, vUv + uTexel * vec2(1.5, -0.5))
            + texture(uSrc, vUv + uTexel * vec2(-0.5, 1.5)) + texture(uSrc, vUv + uTexel * vec2(1.5, 1.5)));
}
#endif
`
// Scatter-as-gather disc blur at half resolution. A tap counts when its own blur disc reaches this
// pixel, so blurred foreground spreads over sharp things behind it. Taps farther than this pixel
// may spread no further than this pixel's own disc, so a sharp subject never gets haloed by the
// blurred background. Alpha returns how much nearer blur covers the pixel. (MIST: and its own, where it is near and blurred itself. A
// tall rock near the eye had a line of the sharp sand behind it along its edge)
export const gatherFrag = COC + /* glsl */ `
uniform sampler2D uHalf;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 o;
const int N = 64;
const float GA = 2.39996323;
void main() {
  vec4 c0 = texture(uHalf, vUv);
  float maxR = uDof.w;
  float r0 = abs(c0.a) * maxR;
  vec3 acc = c0.rgb;
  float ws = 1.0, nearW = 0.0;
  for (int i = 0; i < N; i++) {
    float fi = float(i);
    float rr = sqrt((fi + 0.5) / float(N)) * maxR;
    vec2 off = vec2(cos(fi * GA), sin(fi * GA)) * rr;
    vec4 s = texture(uHalf, vUv + off * uTexel);
    float rs = abs(s.a) * maxR;
    if (s.a > c0.a) rs = min(rs, r0);
    float w = smoothstep(rr - 1.0, rr + 0.5, rs);
    acc += s.rgb * w;
    ws += w;
    if (s.a < c0.a - 0.05) nearW += w;
  }
#ifdef MIST
  nearW = max(nearW, float(N) * smoothstep(0.0, 0.18, -c0.a));
#endif
  o = vec4(acc / ws, clamp(nearW / float(N) * 2.5, 0.0, 1.0));
}
`
// The Exotic Dunes' rocks that are seen through (formFrag: THIN), out of focus as they are that near the lens: apart from the picture they are laid over, so that what
// is behind them stays as sharp as it is. (Thinned out dot by dot in the picture itself, its blur made frosted glass of them, with a hard
// edge where the dots began.) rgb times a, a. uDepth: how far off they are
export const thinBlurFrag = COC + /* glsl */ `
uniform sampler2D uThin;
uniform vec2 uTexel;
uniform float uThinOn; // (2: it is there or not pixel by pixel: SIFT in stoneshaders.js)
in vec2 vUv;
out vec4 o;
const float GA = 2.39996323;
void main() {
  // how far the nearest of it spreads to here
  float R = 0.0, m = uDof.w;
  for (int i = 0; i < 32; i++) {
    float fi = float(i), rr = sqrt(fi / 32.0) * m;
    vec2 at = vUv + vec2(cos(fi * GA), sin(fi * GA)) * rr * uTexel;
    float z = uThinOn > 1.5 ? texelFetch(uDepth, ivec2(at * vec2(textureSize(uDepth, 0))) & ~3, 0).r : textureLod(uDepth, at, 0.0).r, r = abs(cocAt((uClip.x * uClip.y) / (uClip.y - z * (uClip.y - uClip.x)), at)) * m;
    if (z < 1.0) R = max(R, r * smoothstep(rr - 1.0, rr + 0.5, r));
  }
  o = textureLod(uThin, vUv, 0.0);
  if (uThinOn > 1.5) R = max(R, 3.0);
  if (R < 0.05) return;
  for (int i = 0; i < 63; i++) {
    float fi = float(i) + 1.0;
    o += textureLod(uThin, vUv + vec2(cos(fi * GA), sin(fi * GA)) * sqrt(fi / 63.0) * R * uTexel, 0.0);
  }
  o /= 64.0;
}
`
// ---- the painter's finish: glow, colour and the corners ------------------------------------------
// ref5's sunlit grass glows: light spills over its edges into the shade (bloom from the bright parts,
// in two widths, warm). A screen blend, so the glow lifts the darks it reaches but never clips the light.
// The bright pass reads the half-res scene (godray haze included) with a soft knee.
export const brightFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;  // the source's texel
uniform vec4 uBloomK; // threshold, knee, 1: the light in the air lies over it, how strongly what glows of itself does (GLOW)
uniform sampler2D uAirTex;
#ifdef GLOW
uniform sampler2D uGlowTex; // the scene: its alpha is 1 less how much of what is there glows of itself (the Volcano's magma)
#endif
#ifdef MIST
uniform sampler2D uThin, uThinG; // the rocks laid over it (formFrag: THIN), and how much of them glows
uniform float uThinOn;
#endif
in vec2 vUv;
out vec4 o;
void main() {
  vec3 c = 0.25 * (texture(uSrc, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture(uSrc, vUv + uTexel * vec2(0.5, -0.5)).rgb
                 + texture(uSrc, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture(uSrc, vUv + uTexel * vec2(0.5, 0.5)).rgb);
  if (uBloomK.z > 0.0) { vec4 air = texture(uAirTex, vUv); c = c * (1.0 - air.a) + air.rgb; }
#ifdef MIST
  vec3 under = c;
  vec4 thin = vec4(0.0);
  float thinG = 0.0;
  if (uThinOn > 0.5) {
    vec2 q = 0.5 * uTexel;
    for (int i = 0; i < 4; i++) {
      vec2 at = vUv + q * (vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0);
      thin += 0.25 * texture(uThin, at);
      thinG += 0.25 * texture(uThinG, at).r;
    }
    c = c * (1.0 - thin.a) + thin.rgb;
  }
#endif
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = clamp(l - uBloomK.x + uBloomK.y, 0.0, 2.0 * uBloomK.y);
  soft = soft * soft / (4.0 * uBloomK.y + 1e-4);
  o = vec4(c * max(soft, l - uBloomK.x) / max(l, 1e-4), 1.0);
#ifdef GLOW
  vec2 px = 1.0 / vec2(textureSize(uGlowTex, 0));
  float g = 1.0 - 0.25 * (texture(uGlowTex, vUv - px).a + texture(uGlowTex, vUv + px).a + texture(uGlowTex, vUv + vec2(px.x, -px.y)).a + texture(uGlowTex, vUv + vec2(-px.x, px.y)).a);
#ifdef MIST
  o.rgb = max(o.rgb, (under * g * (1.0 - thin.a) + thin.rgb * thinG / max(thin.a, 0.01)) * uBloomK.w);
#else
  o.rgb = max(o.rgb, c * g * uBloomK.w);
#endif
#endif
}
`
// separable Gaussian (9 taps through 5 linear fetches); reading a bigger texture into a smaller target
// also halves the resolution on the way
export const blurFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uDir; // one source texel along the blur
in vec2 vUv;
out vec4 o;
void main() {
  vec3 c = texture(uSrc, vUv).rgb * 0.2270270270;
  c += (texture(uSrc, vUv + uDir * 1.3846153846).rgb + texture(uSrc, vUv - uDir * 1.3846153846).rgb) * 0.3162162162;
  c += (texture(uSrc, vUv + uDir * 3.2307692308).rgb + texture(uSrc, vUv - uDir * 3.2307692308).rgb) * 0.0702702703;
  o = vec4(c, 1.0);
}
`
const GRADE = /* glsl */ `
uniform sampler2D uBloom1, uBloom2; // the glow: a quarter-res and a wider eighth-res
uniform vec4 uGrade;     // glow strength, corner settle, canvas grain, saturation
uniform vec3 uBloomTint; // the glow's colour (warm sunlight)
uniform vec3 uVigTint;   // what the corners lean toward (cool shade)
uniform float uAspect;
float gHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 grade(vec3 col, vec2 uv) {
  vec3 b = texture(uBloom1, uv).rgb * 0.6 + texture(uBloom2, uv).rgb * 0.85;
  col = 1.0 - (1.0 - col) * (1.0 - clamp(b * uBloomTint * uGrade.x, 0.0, 1.0));
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  return max(mix(vec3(l), col, uGrade.w), 0.0);
}
vec3 settle(vec3 col, vec2 uv) {
  // the corners settle into cool shade, as a painting's edges fall away from its lit middle
  vec2 q = (uv - 0.5) * vec2(uAspect, 1.0) / max(uAspect, 1.0) * 2.0;
  float v = smoothstep(0.55, 1.45, length(q * vec2(0.9, 1.1)));
  col = mix(col, col * uVigTint, v * uGrade.y);
  // a fine canvas grain, fixed to the screen like the tooth of the paper
  col += (gHash(floor(gl_FragCoord.xy)) - 0.5) * uGrade.z;
  return col;
}
`
// The Dunes' finish, graded as a film is, in the hour's own colours (DESERT in daylight.js):
//  - the light in the air lies over the picture (airFrag); over what is bright already it covers rather than adds,
//    so gold stays gold there and doesn't burn out to lemon
//  - the glow spills from the light into the shade around it, but spares the light itself, so sunlit sand keeps its
//    ripples instead of washing to a pale sheet
//  - the painter's colour drift: over the land, in patches metres across, the hue leans a little one way or the
//    other, as a painted field mixes many colours; fixed to the land, so it never crawls
//  - the light from the sun's side: the side of the frame toward the sun (or the moon) glows a little with its light,
//    most when the view looks into it, as air and lens do against the light
//  - a split tone: the darks lean toward the hour's shade colour, the lights toward its light colour, which ties the
//    sand, the grass and the water into one light
//  - colour, a gentle film contrast and a soft shoulder, so the brightest lights roll off into cream instead of
//    clipping to white
// The corners and the canvas grain are every map's (grade).
const FILM = /* glsl */ `
uniform vec4 uFilm;    // 1 on, contrast, the shoulder (where it starts), colour drift (radians)
uniform vec3 uFilm2;   // split tone, the light from the sun's side, 1: there is light in the air (airFrag)
uniform vec3 uLift, uGain; // the colours the darks and the lights lean toward
uniform sampler2D uAirTex;
float fNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), u.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), u.x), u.y);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// the hue turned by a (radians) about the grey axis of YIQ: the value stays, the colour turns
vec3 turnHue(vec3 c, float a) {
  float y = dot(c, vec3(0.299, 0.587, 0.114)), cs = cos(a), sn = sin(a);
  vec2 iq = vec2(dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312)));
  iq = vec2(iq.x * cs - iq.y * sn, iq.x * sn + iq.y * cs);
  return vec3(y + 0.956 * iq.x + 0.621 * iq.y, y - 0.272 * iq.x - 0.647 * iq.y, y - 1.106 * iq.x + 1.703 * iq.y);
}
// wp: the world point under the pixel; dist: how far away it is
vec3 film(vec3 col, vec2 uv, vec3 wp, float dist) {
  vec3 b = texture(uBloom1, uv).rgb * 0.6 + texture(uBloom2, uv).rgb * 0.85;
  b *= mix(1.0, 0.4, smoothstep(0.5, 0.95, luma(col)));
  col = 1.0 - (1.0 - col) * (1.0 - clamp(b * uBloomTint * uGrade.x, 0.0, 1.0));
  float n = fNoise(wp.xz * 0.11) * 0.65 + fNoise(wp.xz * 0.29 + 7.1) * 0.35 - 0.5;
  col = max(turnHue(col, 2.0 * n * uFilm.w * (1.0 - smoothstep(26.0, 44.0, dist))), 0.0);
  // (the sun in the camera's own axes: x right, y up. More light on what is there, and only a little in front of
  // it, so the shade glows warmer but never greys)
  vec3 sv = transpose(mat3(uCamWorld)) * uSunDir;
  float sl = length(sv.xy), g = smoothstep(-0.45, 1.05, dot((uv - 0.5) * vec2(uAspect, 1.0) / max(uAspect, 1.0) * 2.0, sv.xy / max(sl, 1e-3)));
  float k = g * g * clamp(0.55 - 0.6 * sv.z, 0.3, 1.0) * smoothstep(0.02, 0.3, sl) * uFilm2.y;
  col = col * (1.0 + uBloomTint * k * 0.8 * (1.0 - 0.75 * luma(col))) + uBloomTint * k * 0.12;
  // (as a grader's lift and gain: each adds its tint's own colour, never more than the tint has)
  float l = luma(col);
  col += uFilm2.x * ((uLift - luma(uLift)) * (1.0 - smoothstep(0.04, 0.5, l)) + (uGain - luma(uGain)) * smoothstep(0.45, 1.0, l));
  l = luma(col);
  float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b));
  col = max(mix(vec3(l), col, uGrade.w * (1.0 + 0.1 * (1.0 - smoothstep(0.1, 0.5, (mx - mn) / max(mx, 1e-3))))), 0.0);
  // past the shoulder the light rolls off (paper white lands on cream: 0.82 puts it at 0.93). Mostly the whole
  // colour together, by its strongest part, so bright gold stays gold; each part on its own would turn it lemon,
  // then white
  float s = min(uFilm.z, 0.999);
  mx = max(col.r, max(col.g, col.b));
  vec3 whole = col * ((s + (1.0 - s) * (1.0 - exp((s - max(mx, s)) / (1.0 - s)))) / max(mx, s));
  vec3 each = min(col, vec3(s)) + (1.0 - s) * (1.0 - exp(-max(col - s, 0.0) / (1.0 - s)));
  col = mix(whole, each, 0.3);
  return mix(col, col * col * (3.0 - 2.0 * col), uFilm.y);
}
`
export const compositeFrag = `#ifdef MIST
#define THIN
#endif
` + COC + RAY_AIR + GRADE + FILM + /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uBlur;
uniform float uOn;
uniform float uDebug;
uniform vec4 uShimmer; // heat haze over the far sand: amount (px at 1080p), its clock, -, -
uniform vec4 uStars;   // the sun's stars on the water (sunStars): how many (0 none), the clock (s), -, -
#ifdef HOT
uniform sampler2D uFlyL; // the magma's light on the land (lava.js)
uniform vec4 uFlyR;
#endif
in vec2 vUv;
out vec4 o;
#ifdef THIN
// The rocks that stand in the way of the view, or the palms, seen through round its middle (formFrag, palmFrag: THIN; thinBlurFrag)
uniform sampler2D uThin, uThinB, uThinD;
uniform float uThinOn;
// four by four of its texels together (from right between them, or some would count for more)
vec4 sifted(sampler2D of, vec2 uv) {
  vec2 a = 1.0 / vec2(textureSize(of, 0)), p = (floor(uv / a) + 0.5) * a;
  return 0.25 * (texture(of, p - 0.5 * a) + texture(of, p + 1.5 * a) + texture(of, p + vec2(1.5, -0.5) * a) + texture(of, p + vec2(-0.5, 1.5) * a));
}
#endif
#ifdef MIST
uniform sampler2D uThinAir;
// (the light in the air before them: of its texels only those that lie on them)
vec4 thinAir(vec2 uv) {
  vec2 sz = vec2(textureSize(uThinAir, 0)), p = uv * sz - 0.5, b = floor(p), f = p - b;
  vec4 s = vec4(0.0);
  float all = 0.0;
  int n = sz.x > 0.0 ? 4 : 0;
  for (int i = 0; i < n; i++) {
    vec2 e = vec2(float(i & 1), float(i >> 1)), at = (b + e + 0.5) / sz, g = mix(1.0 - f, f, e);
    if (textureLod(uThinD, at, 0.0).r >= 1.0) continue;
    s += textureLod(uThinAir, at, 0.0) * (g.x * g.y + 0.02);
    all += g.x * g.y + 0.02;
  }
  return s / max(all, 1e-3);
}
// The air is drawn small. At a rock's edge it is read from those of its texels that lie as far off as this pixel does
vec4 airAt(vec2 uv, float d) {
  vec2 sz = vec2(textureSize(uAirTex, 0)), p = uv * sz - 0.5, b = floor(p), f = p - b;
  vec4 s = vec4(0.0);
  float all = 0.0;
  int n = sz.x > 0.0 ? 4 : 0;
  for (int i = 0; i < n; i++) {
    vec2 e = vec2(float(i & 1), float(i >> 1)), at = (b + e + 0.5) / sz, g = mix(1.0 - f, f, e);
    float far = (uClip.x * uClip.y) / (uClip.y - textureLod(uDepth, at, 0.0).r * (uClip.y - uClip.x)), k = (g.x * g.y + 0.02) * (exp(-abs(far - d) * 5.0) + 1e-3);
    s += textureLod(uAirTex, at, 0.0) * k;
    all += k;
  }
  return s / all;
}
#endif
// The sun glinting in the water's highlights: stars of light (a bright core, a soft glow and four short
// rays, upright, as a painter flicks in sparkle and a lens draws the sun's glint), each flashing for a
// moment at a spot and then at another, only where the water pass found its surface mirroring the sun
// squarely in direct sunlight (its alpha: 1 - how squarely), so they twinkle in the highlights along the
// sun's path and nowhere else: none on the grass, the stones or the banks, none in shade, under rain
// cloud or at night, and none when the view is turned from the sun. Placed on the screen, in cells, so
// each is drawn whole wherever it falls; the more squarely the larger, smaller far off, and none where
// the picture is blurred. (They were round points on the water, a few anywhere on it and faint ones in
// shade; and stars flicked over the sunlit grass, the stones and the banks after rain, as drops glinting
// there: all over the picture.)
vec3 sunStars(vec3 col) {
  vec2 res = vec2(textureSize(uScene, 0));
  vec2 px = vUv * res;
  float pxK = res.y / 1080.0;   // (the same share of the screen at any resolution)
  float CS = 40.0 * pxK / sqrt(max(uStars.x, 1.0));   // a cell (px; smaller for more than 1, so 2 has twice as many)
  vec2 c0 = floor(px / CS);
  float best = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = c0 + vec2(float(i), float(j));
      float h = gHash(id * 1.37 + 0.37);
      float per = 0.7 + 1.1 * h;
      float tt = uStars.y / per + h * 7.0, cyc = floor(tt), a = fract(tt);
      if (a > 0.3) continue;   // (it flashes over the first part of its period)
      vec2 hc = id * 0.913 + cyc * vec2(0.71, 0.29);
      if (gHash(hc + 3.3) > uStars.x) continue;   // (fewer for less than 1)
      vec2 sp = (id + 0.3 + 0.4 * vec2(gHash(hc + 1.1), gHash(hc + 2.2))) * CS;
      vec2 suv = sp / res;
      float k = 1.0 - texture(uScene, suv).a;
      if (k < 0.02) continue;
      float d0 = viewDepth(suv);
      k *= (1.0 - smoothstep(22.0, 34.0, d0)) * (uOn > 0.5 ? 1.0 - smoothstep(0.04, 0.16, abs(cocAt(d0, suv))) : 1.0);
      float life = sin(3.14159 * a / 0.3);
      float R = 20.0 * pxK * mix(1.0, 0.5, smoothstep(6.0, 22.0, d0)) * (0.5 + 0.5 * k);
      vec2 q = (px - sp) / (R * (0.6 + 0.4 * life));
      float wq = max(0.06, 0.7 / R);   // (a ray at least a pixel or so wide, however small)
      float core = max(1.0 - smoothstep(0.06, 0.22, length(q)), 0.3 * (1.0 - smoothstep(0.1, 0.5, length(q))));
      float rays = max((1.0 - smoothstep(0.0, wq, abs(q.y))) * (1.0 - smoothstep(0.05, 1.0, abs(q.x))),
                       (1.0 - smoothstep(0.0, wq, abs(q.x))) * (1.0 - smoothstep(0.05, 1.0, abs(q.y))));
      best = max(best, max(core, rays * 0.9) * life * k);
    }
  }
  return mix(col, mix(uRayCol, vec3(1.0), 0.75), min(best, 1.0));
}
void main() {
  // heat haze: the far ground wavers, in fine bands rising and drifting, nothing near the eye
  vec2 uv = vUv;
#ifdef HOT
  if (uShimmer.x > 0.0) {
    // what is seen through the hot air that stands over the magma wavers (it is taken where the eye's way passes 0.4 m over it)
    vec4 h4 = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 hv = normalize(mat3(uCamWorld) * (h4.xyz / h4.w));
    vec2 q = uCamPos.xz + hv.xz * (uCamPos.y - 0.4) / max(-hv.y, 0.1);
    // (and nothing that stands before it: that air's depth, against what is there)
    float at = (uCamPos.y - 0.4) / max(-hv.y, 0.1) * dot(hv, -uCamWorld[2].xyz);
    float k = smoothstep(0.3, 0.95, textureLod(uFlyL, (q - uFlyR.xy) / uFlyR.zw, 0.0).r) * smoothstep(0.1, 0.5, viewDepth(vUv) - at) * uShimmer.x / 1080.0, t = uShimmer.y;
    if (uOn > 0.5) k *= 1.0 - smoothstep(0.0, 0.3, textureLod(uBlur, vUv, 0.0).a); // (nor the soft edge round what is out of focus there)
    uv += vec2(sin(vUv.y * 92.0 - t * 5.2 + 2.2 * sin(vUv.x * 23.0 + t * 0.9)), 0.6 * sin(vUv.y * 61.0 - t * 4.1 + 2.7 * sin(vUv.x * 31.0 - t * 0.7))) * k;
    if (viewDepth(uv) < at) uv = vUv;
  }
#else
  if (uShimmer.x > 0.0) {
    float k = smoothstep(11.0, 26.0, viewDepth(vUv)) * uShimmer.x / 1080.0;
    float w = sin(vUv.y * 380.0 - uShimmer.y * 9.0 + sin(vUv.x * 37.0 + uShimmer.y * 1.3) * 2.5);
    uv += vec2(0.35 * sin(vUv.y * 170.0 + uShimmer.y * 4.0 + vUv.x * 23.0), w) * k;
  }
#endif
  vec4 s = texture(uScene, uv);
  float d = seenDepth(uv);
  float c = cocAt(d, uv);
#ifdef HOT
  // (the pixels along the edge of a blade that is out of focus near the eye hold some of its colour, and the depth of what
  // is behind it: they go with the blade, or over the dark crust they were a fine dotted line round it)
  vec2 e = 1.0 / vec2(textureSize(uDepth, 0));
  c = max(abs(c), -cocAt(min(min(viewDepth(uv + vec2(e.x, 0.0)), viewDepth(uv - vec2(e.x, 0.0))), min(viewDepth(uv + vec2(0.0, e.y)), viewDepth(uv - vec2(0.0, e.y)))), uv));
#endif
  vec3 col = withRays(s.rgb, uv, d);
#ifdef MIST
  float rim = 0.0; // how much of what is here is the soft edge of something nearer
#endif
  if (uOn > 0.5) {
    vec4 b = texture(uBlur, uv);
    col = mix(col, b.rgb, max(smoothstep(0.0, 0.18, abs(c)), b.a));
#ifdef MIST
    if (c >= 0.0) rim = b.a;
#endif
  }
  if (uStars.x > 0.0) col = sunStars(col);
  if (uFilm2.z > 0.0) {
#ifdef MIST
    vec4 air = airAt(vUv, d) * (1.0 - rim);
#else
    vec4 air = texture(uAirTex, vUv);
#endif
    col = col * (1.0 - min(air.a * (1.0 + 0.7 * luma(col)), 1.0)) + air.rgb;
  }
#ifdef THIN
  if (uThinOn > 0.5) {
    vec4 l = texture(uThin, uv);
    // (2: it is there or not pixel by pixel, sifted: SIFT in stoneshaders.js. Four by four of them together are as much as there is of it)
    if (uThinOn > 1.5) l = sifted(uThin, uv);
    float z = texture(uThinD, uv).r;
    if (uThinOn > 1.5) { // (how far off it is, by the one of the sixteen that has some of it wherever there is any; past its edge by the nearest of them)
      ivec2 at = ivec2(uv * vec2(textureSize(uThinD, 0))), end = textureSize(uThinD, 0) - 1;
      z = texelFetch(uThinD, min((at + 2) & ~3, end), 0).r;
      if (z >= 1.0) for (int i = 0; i < 16; i++) z = min(z, texelFetch(uThinD, clamp(at + ivec2(i % 4, i / 4) - 1, ivec2(0), end), 0).r);
    }
    float e = z < 1.0 ? cocAt((uClip.x * uClip.y) / (uClip.y - z * (uClip.y - uClip.x)), uv) : 1.0;
    if (uOn > 0.5) l = mix(l, uThinOn > 1.5 ? sifted(uThinB, uv) : texture(uThinB, uv), uThinOn > 1.5 ? smoothstep(0.1, 0.3, abs(e)) : smoothstep(0.0, 0.18, abs(e)));
#ifdef MIST
    if (uFilm2.z > 0.0) {
      vec4 air = thinAir(vUv);
      l.rgb = l.rgb * (1.0 - min(air.a * (1.0 + 0.7 * luma(l.rgb / max(l.a, 0.01))), 1.0)) + air.rgb * l.a;
    }
#endif
    col = col * (1.0 - l.a) + l.rgb;
    if (l.a > 0.5 && z < 1.0) c = e;
  }
#endif
  if (uFilm.x > 0.0) {
    vec4 q4 = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
    vec3 dv = normalize(q4.xyz / q4.w);
    float dist = min(d / max(-dv.z, 1e-3), 120.0);
    col = film(col, vUv, uCamPos + normalize(mat3(uCamWorld) * dv) * dist, dist);
  } else col = grade(col, vUv);
  col = settle(col, vUv);
  if (uDebug > 0.5) col = mix(col, c < 0.0 ? vec3(0.25, 0.45, 1.0) : vec3(1.0, 0.45, 0.2), abs(c) * 0.75);
  o = vec4(col, 1.0);
}
`

// ---- the Marsh's water: drawn over the finished scene, before the blur ------------------------------
// The water is a level plane (uMarsh.y). Each pixel's view ray is met with it in closed form: where the
// scene behind the pixel lies under that plane, the ray crossed water first. What the eye sees through it
// (the silt, the stems of flooded grass) is tinted by how much water the ray went through, toward the
// water's own deep colour, so the shallows show their bed and the deep pools close over. On top, the
// surface reflects: the ray, turned about the rippled surface, is marched through the scene's depth (the
// banks, reeds and grass standing over the water, smeared by the ripples like a brush dragged down), and
// where it finds nothing on screen it shows the sky, with soft painted clouds in it. The reflection is
// a painter's, not a physicist's: face-on it is faint, so the near water shows its bed, and toward the
// distance it takes over (uWater.zw). Colours come from the water's ramp (the snow's row: the Marsh's
// cover keys in daylight.js), so they follow the hour. Rain greys it toward steel (uWater2.z).
const VEILS = /* glsl */ `
float wHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), u.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), u.x), u.y);
}
// rain veils: fine slanting streaks in screen space (sp: in screen heights), moving down, only far off (d m) and in
// the rain. pale: how pale the sky's light lets them be
vec3 rainVeils(vec3 col, vec2 sp, float d, float pale) {
  float slant = -0.18 * uWindDir.x;
  vec2 g = vec2((sp.x + sp.y * slant) * 160.0, sp.y * 3.0 + uTime * 2.6);
  float st = smoothstep(0.55, 0.95, wNoise(g)) * wNoise(g * vec2(0.13, 0.5) + 3.0);
  vec2 g2 = vec2((sp.x + sp.y * slant) * 90.0 + 50.0, sp.y * 2.0 + uTime * 1.8);
  st += 0.7 * smoothstep(0.6, 0.95, wNoise(g2)) * wNoise(g2 * vec2(0.11, 0.4) + 8.0);
  float far = smoothstep(9.0, 40.0, d);
  return mix(col, mix(uBg, vec3(1.0), 0.25 * pale), st * far * min(uRain.z, 1.2) * 0.35 * uDrops.y);
}
`
// The air in the rain where there is no water (the Meadow): the scene, with the veils over it. It stands in for the
// water's pass there, which the drops are then drawn over (rainFrag)
export const showerFrag = COC + /* glsl */ `
uniform sampler2D uScene;
uniform mat4 uInvProj;
uniform vec3 uBg;
uniform vec4 uRain, uDrops;
uniform vec2 uWindDir;
uniform float uTime;
in vec2 vUv;
out vec4 o;
` + VEILS + /* glsl */ `
void main() {
  o = texture(uScene, vUv);
  vec4 q = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  float d = viewDepth(vUv) / max(-normalize(q.xyz / q.w).z, 1e-4);
  vec2 size = vec2(textureSize(uScene, 0));
  o.rgb = rainVeils(o.rgb, vUv * size / size.y, d, mix(0.2, 1.0, smoothstep(0.15, 0.6, dot(uBg, vec3(0.3333)))));
}
`
const WATER = COC + NOISE + TERRAIN + SKY + /* glsl */ `
#ifdef SANDY
${DUG}
#endif
uniform sampler2D uScene;
// Set by the material: FLOWING, the Stream's running water (without it, still water); SANDY, the Dunes' puddles, which
// run into what is raked beside them. Each holds only its own code (README, Compile time)
#ifdef FLOWING
const bool flowing = true;
#else
const bool flowing = false;
#endif
uniform vec4 uFlow;      // the Stream: 1 if its water runs, how fast (× streamFlow), white water at its rocks, foam carried on it (flow.js)
uniform float uFlowT;    // the current's clock: its speed (uFlow.y) summed over time, so what it carries moves on smoothly as that changes
uniform sampler2D uLut;
uniform sampler2D uDyn;
uniform vec4 uDynRect;
uniform float uWaterRow;  // the water's ramp row, as a v coordinate
uniform mat4 uInvProj, uCamWorld, uViewProj;
uniform vec3 uCamPos, uSunDir, uBg, uSky, uRayCol;
uniform vec4 uMarsh;   // on, level (m), lowest level, -
uniform vec4 uWater;   // absorption (1/m), ripples, reflection face-on, reflection at a grazing view
uniform vec4 uWater2;  // wind (weather's), -, steel (0 clear .. 1 grey under rain cloud), sun
uniform vec4 uRain;    // wet, -, rain (0 none .. 1.2 a downpour), mist
uniform vec3 uBed;     // the silt under the water, at this hour
uniform vec4 uDrops;   // rings' strength, rain veils' strength, mist's strength, -
uniform sampler2D uRefl; // the scene from the camera's mirror image under the surface (clear where no land)
uniform mat4 uReflVP;     // that camera's view and projection
uniform sampler2D uTerrain; // the land's height (r), for how deep the water stands over its bed
uniform vec4 uTerrRect;
uniform sampler2D uRock;  // the rocks (rocks.js): r 0.6 m less how far off the nearest one's edge is, g its shadow, ba the Stream's white water at it
uniform vec4 uRockRect;
uniform vec4 uReflK;      // how much the land and reeds outweigh the sky in the mirror, -, the light's path on the water, night (1 the moon's)
uniform vec4 uKey;        // how strong the sun's (the moon's) own light is (0 in the blue hours), -, -, -
uniform vec4 uEdgeK;      // the waterline's glint (1 faint), the wet ground at the water (groundFrag), 1 on the Dunes, -
uniform vec4 uClear;      // the clear water: sunlight on the bed, ripple light lines, -, broken reflections
uniform sampler2D uWave; // the stirred water's height (waveSimFrag)
uniform vec4 uWaveRect;
uniform vec4 uWaveK2;  // how much its slopes tilt the surface, how much its crests catch the light, its texel (m), -
#ifdef SALT
uniform float uDyeRow; // (the ramp's row, as a v coordinate, of the pink that strokes let into the river: waveSimFrag)
#endif
// the stirred water here: slope xz, height
vec3 waveAt(vec2 xz) {
  vec2 uv = (xz - uWaveRect.xy) / uWaveRect.zw;
  if (uWaveK2.x <= 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(0.0);
  float e = uWaveK2.z / uWaveRect.z;
  float hx = texture(uWave, uv + vec2(e, 0.0)).r - texture(uWave, uv - vec2(e, 0.0)).r;
  float hz = texture(uWave, uv + vec2(0.0, e)).r - texture(uWave, uv - vec2(0.0, e)).r;
  return vec3(vec2(hx, hz) / (2.0 * uWaveK2.z), texture(uWave, uv).r);
}
uniform vec2 uWindDir;
uniform float uTime;
uniform vec4 uLight2;  // -, -, fog density, fog start
uniform vec2 uGroundOrigin;
uniform float uGroundR;
in vec2 vUv;
out vec4 o;

` + VEILS + /* glsl */ `
// Value noise that changes as time goes on: the pattern at each whole step of tau blended into the
// next, as a third dimension of noise would, keeping its contrast through the blend (so what is cut out
// of it at a threshold never thins away midway). tau may differ from place to place, so it does not
// all change at once. What is cut out of it comes and goes: grows, lasts a while, fades
float wNoiseT(vec2 p, float tau) {
  float i = floor(tau), w = tau - i;
  w = w * w * (3.0 - 2.0 * w);
  float ia = mod(i, 53.0), ib = mod(i + 1.0, 53.0);
  float s = 0.0;
  int n2 = (textureSize(uDyn, 0).x > 0 ? 2 : 0);   // (in a loop the compiler can't count: README, Compile time)
  for (int k = 0; k < n2; k++) s += (wNoise(p + (k == 0 ? ia : ib) * vec2(7.31, 3.97)) - 0.5) * (k == 0 ? 1.0 - w : w);
  return 0.5 + s * inversesqrt((1.0 - w) * (1.0 - w) + w * w);
}
// the surface's height over the level (m): wind ripples running downwind, longer across the wind than
// along it, in two sizes, over a slow swell that wanders
float waveH(vec2 xz) {
  vec2 wd = uWindDir, wp = vec2(-wd.y, wd.x);
  vec2 q = vec2(dot(xz, wd), dot(xz, wp));
  float a = wNoise(vec2(q.x * 1.7 - uTime * 1.2, q.y * 0.8));
  float b = wNoise(vec2(q.x * 3.9 - uTime * 2.4, q.y * 1.9) + 17.0);
  float c = wNoise(xz * 0.32 + vec2(uTime * 0.05, -uTime * 0.04) + 40.0);
  return (a * 0.62 + b * 0.3) * 0.012 + c * 0.008;
}
vec3 waterNormal(vec2 xz, float amp) {
  const float E = 0.035;
  vec2 h = vec2(0.0);
  int n = textureSize(uDyn, 0).x > 0 ? 4 : 0; // (in a loop the compiler can't count: README, Compile time)
  for (int i = 0; i < n; i++) {
    vec2 d = (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
    h += d * waveH(xz + d * E);
  }
  return normalize(vec3(-h.x * amp, 2.0 * E, -h.y * amp));
}
vec3 ramp(float t) { return texture(uLut, vec2(clamp(t, 0.002, 0.998), uWaterRow)).rgb; }
// where the mirror camera sees the point p (texture coordinates of uRefl)
vec2 reflUv(vec3 p) { vec4 c = uReflVP * vec4(p, 1.0); return c.xy / c.w * 0.5 + 0.5; }
// the mirrored scene smeared down the screen (r: the smear's half-length, in screen pixels)
vec4 reflSmear(vec2 uv, float r) {
  float t = r / float(textureSize(uScene, 0).y);
  vec4 c = texture(uRefl, uv) * 2.0;
  c += texture(uRefl, uv + vec2(0.0, t * 0.5)) + texture(uRefl, uv - vec2(0.0, t * 0.5));
  c += (texture(uRefl, uv + vec2(0.0, t)) + texture(uRefl, uv - vec2(0.0, t))) * 0.5;
  return c / 5.0;
}

// The sun's light on the bed through the rippled surface (caustics): a network of bright lines where the
// ripples gather it, as the borders of cells (a Voronoi diagram of points wandering on their own
// circles) in two layers turned against each other, the whole warped and drifting. 0 on a border.
float causticLayer(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y));
    vec2 h = vec2(wHash(i + c), wHash(i + c + 17.3));
    vec2 d = f - (c + 0.5 + 0.38 * sin(t * (0.6 + 0.5 * h) + 6.2831853 * h));
    float l = dot(d, d);
    if (l < d1) { d2 = d1; d1 = l; } else if (l < d2) d2 = l;
  }
  return sqrt(d2) - sqrt(d1);
}
// how much light the bed at xz gathers (0..~1.2): soft, broad webs (as the reference paintings lay
// light on a pond's bed, not a fine net); fw: a pixel's width there (m): where the lines would be finer
// than a pixel or two they widen and fade, rather than flicker
float caustics(vec2 xz, float fw) {
  // (warped strongly, so the cells' borders bend into curves as light on a bed does)
  vec2 p = xz * 3.1;
  const vec4 at = vec4(0.0, 9.0, 0.0, 5.0), rate = vec4(0.22, -0.18, -0.4, 0.35);
  int n4 = (textureSize(uDyn, 0).x > 0 ? 4 : 0);   // (in a loop the compiler can't count: README, Compile time)
  for (int k = 0; k < n4; k++) p[k & 1] += (wNoise(xz * (k < 2 ? 2.0 : 7.0) + at[k] + uTime * rate[k]) - 0.5) * (k < 2 ? 1.5 : 0.55);
  float a = causticLayer(p, uTime * 0.9);
  float b = causticLayer(mat2(0.8, -0.6, 0.6, 0.8) * p * 1.4 + 4.0, uTime * 0.75 + 3.0);
  float w = 0.2 + fw * 3.4;   // the lines' half-width, in cells
  float l = (1.0 - smoothstep(w * 0.2, w, a)) + 0.3 * (1.0 - smoothstep(w * 0.2, w, b));
  // (gathered here, spread thin there: pieces of a web that come and go, never the whole net)
  return l * clamp(0.18 / w, 0.0, 1.0) * smoothstep(0.25, 0.75, wNoiseT(xz * 1.6 + 2.0, uTime * 0.35)) * 1.25;
}
// The surface's broken light, as stylized ponds are laid in (after the reference paintings): the
// ripples' faces turned to the sky mirror it in broad blotches, and those between show the water's own
// colour, so the surface reads in two tones (and a third, the palest, in the brightest faces). A field
// of soft blobs in two layers drifting against each other (as two panned ripple maps are), warped so
// their edges curl, with a finer layer to fray them; thresholded in main(). Ripples ~0.4-0.7 m across.
// tk: how fast they drift (the wind's; on the Stream the current carries them instead)
float patchH(vec2 xz, float tk) {
  vec2 wd = uWindDir, wp = vec2(-wd.y, wd.x);
  vec2 q = vec2(dot(xz, wd), dot(xz, wp)) * 0.75;
  float t = uTime * tk;
  q += 0.6 * (vec2(wNoise(q * 0.8 + vec2(t * 0.07, 3.0)), wNoise(q * 0.8 + vec2(11.0, -t * 0.06))) - 0.5);
  float a = wNoise(q * vec2(2.1, 2.8) - vec2(t * 0.32, 0.0));
  float b = wNoise(mat2(0.8, -0.6, 0.6, 0.8) * q * vec2(3.0, 2.4) + vec2(t * 0.18, -t * 0.12) + 31.0);
  float c = wNoise(q * 6.5 + vec2(-t * 0.5, t * 0.2) + 57.0);
  return a * 0.52 + b * 0.38 + c * 0.1;
}
// The Stream's blotches, in its own frame (sc: x along its course, y across it, m): drawn out along the
// current into streaks about three times as long as wide, warped so they wander, and slowly boiling (the
// flow map carries them downstream); a little more broken where it runs fast (fsp)
float streamPatchH(vec2 sc, float fsp) {
  vec2 q = sc * vec2(1.1, 3.4);
  float t = uTime * 0.25;
  q += vec2(1.2, 0.5) * (vec2(wNoise(q * vec2(0.35, 0.25) + vec2(3.0, t)), wNoise(q * vec2(0.35, 0.25) + vec2(11.0, -t))) - 0.5);
  float a = wNoise(q);
  float b = wNoise(q * vec2(1.8, 1.5) + vec2(31.0, t * 0.6));
  float c = wNoise(q * vec2(3.5, 3.0) + 57.0);
  float kc = 0.12 + 0.08 * min(fsp, 1.0);
  return a * (0.88 - kc) * 0.58 + b * (0.88 - kc) * 0.42 + c * kc + 0.06;
}

// What rides the current on the Stream (the glints along its banks) is placed by how long the
// current takes to bring the surface there. Along a streamline at rho (its share of the half-width, -1
// on one bank to 1 on the other) the water runs at k / hw, k = 0.9375 (1 - 0.75 rho^2) (as streamFlow),
// so it reaches a point at time streamHS / k, and a thing it carries is wherever that time less the
// current's clock (uFlowT) holds still: each moves at the speed of the water where it is, speeding up
// through the narrows and slowing where the stream widens, and its streamline spreads and closes with
// the banks. (They were placed by distance less the speed times time, the speed taken where each pixel
// lies, not where the thing was: as time ran on, every place the stream narrows or widens folded them
// over, within seconds, so they stretched, ran together and slid back upstream; and as the time was the
// whole time since the page opened, every change of speed, as a downpour's water drains away, sent them
// all racing.) hs: streamHS at the point, carried across to it; returns that time less the clock, in
// metres along the course (times k, which is the same all along a streamline, over the mean half-width)
float streamDrift(float hs, float rho) {
  float k = 0.9375 * (1.0 - 0.75 * rho * rho);
  return (hs - uFlowT * k) / STREAM_W;
}

// The Stream's rocks where they break its current: x white water, y the light lines of the waves standing
// behind them. Where the current runs fast it piles up against a rock's upstream face in a pillow of white water,
// torn at its edge (the tears sliding round the rock with the water) and thinning round its shoulders, where thin
// broken streaks tear off along the edges of its wake; in slow water (along the banks) there is none, only the
// water meeting the stone. The pillow is drawn by how far off the rock's own waterline lies, so it hugs the stone;
// the streaks, the boil over a rock the water has risen over and the standing waves are where the rock field has
// them (rk.ba: rocks.js). Its foam is carried off down the current by flow.js, which churns it up where this is
// drawn. d how far the rock is (m), away the way out from it, sr the place in the stream's own frame
vec2 riffles(vec2 xz, float fw, vec4 rk, float d, vec2 away, vec2 fv, vec2 sr) {
  float sp = length(fv), run = smoothstep(0.4, 0.85, sp);
  if (run <= 0.0) return vec2(0.0);
  vec2 t = fv / sp, acc = vec2(0.0);
  if (d < 0.3) {
    float face = -dot(away, t), side = dot(away, vec2(-t.y, t.x));   // (1 at its upstream face, -1 behind it)
    float bw = (0.012 + 0.042 * sp) * run * smoothstep(-0.25, 0.6, face);
    float tear = wNoise(vec2((acos(clamp(face, -1.0, 1.0)) * 0.24 - uTime * sp) * 22.0, d * 30.0 + dot(xz, vec2(1.7, 0.9))) + (side > 0.0 ? 0.0 : 37.0));
    // (it surges: a stretch of it froths up, and pops away again within a second or two; between surges the water
    // only darkens against the stone. It never closed: a white line drawn round every rock)
    float be = bw * smoothstep(0.3, 0.75, tear) * smoothstep(0.42, 0.7, wNoiseT(xz * 5.0 + 3.0, uTime * 0.55));
    acc.x = (1.0 - smoothstep(be - fw, be + fw, d)) * smoothstep(0.1, 0.8, be / max(fw, 1e-4)) * (0.55 + 0.4 * tear);
  }
  // (torn off in bursts: a patch of streaks boils up, and its bubbles pop, from its thin parts in, over a second
  // or two; between bursts the water runs clear)
  float burst = wNoiseT(vec2(sr.x * 1.7 - uTime * sp * 1.4, sr.y * 5.0), uTime * 0.45);
  acc.x += 0.8 * smoothstep(0.3, 0.8, rk.b) * smoothstep(0.0, 0.16, wNoise(vec2(sr.x * 3.0 - uTime * sp * 3.5, sr.y * 34.0)) - 1.02 + 0.62 * smoothstep(0.38, 0.78, burst));
  acc.y = smoothstep(0.1, 0.75, rk.a) * (0.6 + 0.4 * sin(sr.x * 9.0 - uTime * 6.0));
  return min(acc, vec2(1.0));
}
// Foam's texture up close: bubbles packed together (cells of a jittered grid, uneven in size), near
// white all through, a little shaded toward each one's rim and along the films where they meet (never
// the bright net of films with dark holes that read as a doily); here and there one has burst, a round
// opening where the water shows, a few small ones and now and then a larger (a second grid, coarser).
// They burst and close: each bubble now and then opens at once, stays open a few seconds and closes
// up as the foam round it shifts in, a fresh pick of them each time round, about as many open at any
// moment as before (when they stood open for good). (Closing slowly, it left too many half-shut ones,
// which speckled the foam grey.) p in cells (the small bubbles); px a pixel's width in cells:
// what would be finer than a few pixels evens out to its mean; t the time (s)
float foamLace(vec2 p, float px, float t) {
  float c = 1.0;
  for (int s = 0; s < 2; s++) {
    float sc = s == 0 ? 1.0 : 0.42;
    vec2 q = p * sc + float(s) * 7.3, i = floor(q), f = fract(q);
    float qx = px * sc, d1 = 9.0, d2 = 9.0;
    vec2 hc = vec2(0.0), ic = vec2(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 h = vec2(wHash(i + o), wHash(i + o + 17.3));
      vec2 d = f - o - h;
      float l = dot(d, d);
      if (l < d1) { d2 = d1; d1 = l; hc = h; ic = i + o; } else if (l < d2) d2 = l;
    }
    float r = sqrt(d1), e = sqrt(d2) - r;
    float k = 1.0 - smoothstep(0.3, 0.7, qx); // (how much of this grid shows from here)
    if (s == 0) c *= mix(0.95, mix(0.87, 1.0, smoothstep(0.0, 0.4 + qx, e)), k);
    float cy = t / (5.0 + 6.0 * hc.x) + wHash(ic * 1.31 + 4.7) * 13.0;
    float burst = step(wHash(ic * 2.71 + floor(cy) * 0.37 + 1.3), s == 0 ? 0.38 : 0.68) * (1.0 - smoothstep(0.25, 0.4, fract(cy)));
    float rh = (0.22 + 0.12 * hc.y) * mix(0.5, 1.0, burst);
    float hole = smoothstep(0.0, 0.25, burst) * (1.0 - smoothstep(rh - qx, rh + qx + 0.04, r));
    float rim = smoothstep(0.0, 0.25, burst) * (1.0 - smoothstep(0.0, 0.07 + qx, abs(r - rh - 0.05)));
    c = c * mix(1.0, 1.0 - 0.8 * hole, k) + 0.06 * rim * k;
  }
  return min(c, 1.0);
}

// Rain on the water: in each cell of a grid (three, offset) a drop lands at its own spot and time, a
// new spot each time, and a ring runs out from it and fades. Each drop stays within its cell's
// neighbourhood, so only the four nearest cells are looked at. Returns the rings' slope (to tilt the
// surface by) in xy; z the rings' crests (catching the light), w the moment of impact (a bright dot, and
// in heavier rain a crown: the ring of water a big drop throws up as it strikes, which flashes out and
// falls back within a tenth of a second or so while its droplets fly, rain's splashes in flakeVert). The
// harder it rains, the bigger the drops, so the deeper their rings. fw: a pixel's footprint (m).
vec4 dropRings(vec2 xz, float rate, float fw) {
  float hv = clamp(uRain.z, 0.0, 1.0);
  vec4 acc = vec4(0.0);
  const float CELL = 1.2, RMAX = 0.28; // (painted large, so they read from the game camera)
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float per = 0.75 + 0.2 * fk;
    vec2 p = xz / CELL + vec2(0.37, 0.71) * fk - 0.5; // (the four cells whose centres are nearest)
    vec2 base = floor(p);
    for (int j = 0; j < 4; j++) {
      vec2 id = base + vec2(float(j & 1), float(j >> 1));
      float h0 = wHash(id * 1.17 + fk * 31.7);
      float tt = uTime / per + h0, cyc = floor(tt), age = fract(tt);
      vec2 hc = id + fk * 7.3 + cyc * vec2(0.123, 0.311);
      if (wHash(hc + 5.1) >= rate) continue;
      vec2 dp = (id + 0.5 + (vec2(wHash(hc), wHash(hc + 2.7)) - 0.5) * 0.5 - vec2(0.37, 0.71) * fk) * CELL;
      vec2 dd = xz - dp;
      float dist = length(dd);
      float R = RMAX * sqrt(age) * (0.6 + 0.4 * wHash(hc + 9.3));
      float x = dist - R;
      float env = (1.0 - age) * (1.0 - age) * exp(-x * x * 1500.0) * mix(0.8, 1.3, hv);
      float s = -sin(x * 110.0) * env;
      acc.xy += dd / max(dist, 1e-4) * s;
      acc.z += max(s, 0.0) + 0.6 * exp(-x * x * 6000.0) * (1.0 - age);
      acc.w += (1.0 - smoothstep(0.01, 0.03, dist)) * (1.0 - smoothstep(0.0, 0.1, age));
      float as = age * per, rc = 0.02 + mix(0.025, 0.06, hv) * sqrt(min(as / 0.1, 1.0)), cw = max(0.01, fw * 0.8);
      acc.w += hv * (1.0 - smoothstep(0.05, 0.14, as)) * exp(-(dist - rc) * (dist - rc) / (cw * cw)) * 0.9;
    }
  }
  return acc;
}

// the air over the Marsh: low mist lying over the water (wisps drifting), and far off, veils of rain
// falling (lighter streaks in the haze); both over whatever the pixel shows, d m away along the ray v
vec3 marshAir(vec3 col, vec3 v, float d) {
  // mist: in a layer up to 0.8 m over the water, by how far the ray runs through it
  float y0 = uCamPos.y - uMarsh.y, top = 0.8;
  float inL = 0.0;
  if (v.y < 0.0) {
    float t0 = max((y0 - top) / -v.y, 0.0), t1 = min(y0 / -v.y, d);
    inL = max(t1 - t0, 0.0);
    float tm = 0.5 * (t0 + max(t1, t0));
    vec3 m = uCamPos + v * tm;
    float wisp = wNoise(m.xz * 0.09 + uWindDir * uTime * 0.05) * 0.7 + wNoise(m.xz * 0.23 - uWindDir * uTime * 0.03 + 9.0) * 0.5;
    inL *= smoothstep(0.25, 0.9, wisp) * smoothstep(4.0, 14.0, tm);
  }
  float mist = (1.0 - exp(-inL * 0.06 * uRain.w)) * uDrops.z;
  // (both take their paleness from the sky's light: at night they are no whiter than it)
  float pale = mix(0.2, 1.0, smoothstep(0.15, 0.6, dot(uBg, vec3(0.3333))));
  col = mix(col, mix(uBg, vec3(1.0), 0.12 * pale), mist);
  // and rain veils far off
  if (uRain.z > 0.0) col = rainVeils(col, vUv * vec2(textureSize(uScene, 0)) / float(textureSize(uScene, 0).y), d, pale);
  return col;
}
`
export const waterFrag = WATER + /* glsl */ `
void main() {
  vec4 sc = texture(uScene, vUv);
  o = sc;
  if (uMarsh.x <= 0.0) return;
  vec4 q = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(q.xyz / q.w);
  vec3 v = normalize(mat3(uCamWorld) * dv);
  float T = viewDepth(vUv) / max(-dv.z, 1e-4); // how far along the ray the scene lies
  float ts = v.y < -1e-3 ? (uMarsh.y - uCamPos.y) / v.y : -1.0; // and the water's surface
  vec3 S = uCamPos + v * max(ts, 0.0);
  // The waterline: where the land's own height (the terrain, smooth) passes the level, not where the
  // ground's mesh does. The mesh is a grid of triangles 10-40 cm across, so the water was cut along it
  // in straight runs, zigzagging where their diagonals cross a bank, and in or out by the whole pixel,
  // so it stepped along every pixel too: a hard, jagged edge. Here how far the waterline is (m, across
  // the land, + out over the water) is read where the ray meets the level, with a few centimetres of
  // wobble so it is not a contour line, and its slope on the screen gives it in pixels: the water covers
  // a pixel by that share, so its edge is smooth.
  vec2 tuv = (S.xz - uTerrRect.xy) / uTerrRect.zw;
  vec4 land = texture(uTerrain, tuv);
  vec3 ln = normalize(land.gba);
#ifdef SANDY
  if (dugNear(S.xz)) {   // (sand dug out here lies lower, and its walls are steep)
    const float DE = 0.04;
    float d0 = dugAt(S.xz), on = DUG_ON(land.r);
    vec2 down = ln.xz / max(ln.y, 0.05) + (vec2(dugAt(S.xz + vec2(DE, 0.0)), dugAt(S.xz + vec2(0.0, DE))) - d0) * on / DE;
    d0 *= on;
    ln = normalize(vec3(down.x, 1.0, down.y));
    land.r -= d0;
  }
#endif
  float slope = max(length(ln.xz) / max(ln.y, 0.05), 0.03);
  float wob = (wNoise(S.xz * 7.0 + 3.1) - 0.5) * 0.05 + (wNoise(S.xz * 23.0 + 8.7) - 0.5) * 0.02;
  // And it laps. Small waves run up the bank and drain back (swash and backwash), so the waterline comes
  // and goes, by more on a gentle bank than a steep one, in sets of larger and smaller ones. On a pond
  // and a puddle they come in with the wind, on the shores it blows onto, more as it blows harder and a
  // little more in rain; on the Stream its riffles run down along the banks. lapH: how far up the bank
  // the water has run now (m, across the land; - where it has drained back below its level); lapV,
  // whether it is running up (+1) or draining (-1). What lies at the edge rides it: the glint, the foam
  vec2 upL = -ln.xz / max(length(ln.xz), 1e-3);           // (the way the bank rises)
  float onW = smoothstep(-0.3, 0.7, dot(upL, uWindDir));   // (a shore the wind blows onto)
  float sdh = (uMarsh.y - land.r) / slope + wob;
  float lapA = 0.0, lapH = 0.0, lapV = 0.0;
  if (abs(sdh) < 0.25 && uEdgeK.w > 0.0) {   // (only near the waterline: it moves by 6 cm at most)
    vec2 kd = flowing ? vec2(1.0, 0.0) : uWindDir, kp = vec2(-kd.y, kd.x);
    float l1 = dot(S.xz, kd) * 7.0 + dot(S.xz, kp) * 1.5 - uTime * 6.0 + 4.0 * wNoise(S.xz * 0.4 + 2.0);
    float l2 = dot(S.xz, kd) * 11.0 - dot(S.xz, kp) * 2.5 - uTime * 8.3 + 3.0 * wNoise(S.xz * 0.6 + 7.0);
    float sets = mix(0.35, 1.0, smoothstep(0.3, 0.7, wNoiseT(S.xz * 0.45 - kd * uTime * 0.4, uTime * 0.12)));
    lapA = uEdgeK.w * (flowing ? 0.0006 + 0.0006 * uFlow.z
      : (0.001 + 0.006 * min(uWater2.x, 1.5) + 0.002 * min(uRain.z, 1.0)) * mix(0.3, 1.0, onW));
    float lapM = flowing ? 0.03 : 0.06;   // (a stream's riffles lift its edge only a millimetre or two)
    lapH = clamp(lapA * sets * (0.62 * sin(l1) + 0.38 * sin(l2)) / slope, -lapM, lapM);
    lapV = -(3.72 * cos(l1) + 3.15 * cos(l2)) / 6.87;
  }
  sdh += lapH;
  float dpx = sdh / max(length(vec2(dFdx(sdh), dFdy(sdh))), 1e-5);   // pixels from the waterline, + into the water
  bool inT = all(greaterThan(tuv, vec2(0.002))) && all(lessThan(tuv, vec2(0.998)));
  float cov = inT ? clamp(0.5 + dpx, 0.0, 1.0) : (ts < T ? 1.0 : 0.0);
#ifdef FALLS
  // (it ends at the edge, where it goes over: falls.js draws it from there on. And past that the land lies far below, but not under water)
  vec3 fs = streamAt(S.xz);
  float fx = S.x + fs.x * fs.z * inversesqrt(1.0 + fs.z * fs.z), fout = LIP + 0.016 * fs.x * fs.x - 0.27 - fx; // (fx: where on the middle line that is: it goes over square to its course)
  float cov1 = smoothstep(mix(1.2, 0.02, smoothstep(LIP - 3.0, LIP - 1.5, fx)), mix(0.8, -0.12, smoothstep(LIP - 3.0, LIP - 1.5, fx)), abs(fs.x) - fs.y) * clamp(0.5 + fout / max(length(vec2(dFdx(fout), dFdy(fout))), 1e-5), 0.0, 1.0);
  vec4 arm = armAt(S.xz);
  float aout = arm.y - 0.2, anear = smoothstep(2.6, 1.2, arm.y);
  cov *= max(cov1, smoothstep(mix(0.9, 0.04, anear), mix(0.55, -0.08, anear), arm.x) * clamp(0.5 + aout / max(length(vec2(dFdx(aout), dFdy(aout))), 1e-5), 0.0, 1.0));
#endif
  // the scene stands above the water here (or the ray never meets it): only the air over it. (The
  // ground's mesh may stand a little over the land's own height and still be the land at the waterline,
  // under the water: what the pixel shows within a centimetre of the land's height, and only a couple of
  // centimetres over the level. A stone or a blade standing over the water hides it.)
  vec3 P = uCamPos + v * T;
  float overLand = P.y - (land.r - dot(ln.xz / max(ln.y, 0.05), P.xz - S.xz));
  bool front = T < ts && (overLand > 0.012 || T < ts - 0.025 / max(-v.y, 0.05));
  if (ts <= 0.0 || front || cov <= 0.0) { o = vec4(marshAir(sc.rgb, v, T), 1.0); return; }
  float path = clamp(T - ts, 0.0, 20.0);       // through the water, to what lies under it
  // how deep the water stands here: over its bed, as the land lies under it (not to whatever the pixel
  // shows behind the surface: a reed's stem just under it would read as shore, and take the bank's
  // pale rim and shallow colour in a sleeve round every stem)
  float under = max(max(path * -v.y, uMarsh.y - land.r), 0.0);
  // The rocks (rocks.js): how far off the nearest one's edge is, and the way out from it. Its own flank does show
  // through the water, going down into it, so there the depth is to what the pixel shows
  vec4 rk = uRockRect.z > 0.0 ? textureLod(uRock, (S.xz - uRockRect.xy) / uRockRect.zw, 0.0) : vec4(0.0);
  float rd = 0.6 - rk.r, flank = 0.0;   // (flank: how much of what shows here is a rock going down)
  vec2 away = vec2(0.0);
  if (rd < 0.55) {
    flank = smoothstep(0.03, 0.08, overLand) * (1.0 - smoothstep(0.35, 0.55, rd));
    const float RE = 0.035;
    int n4 = textureSize(uRock, 0).x > 0 ? 4 : 0;
    for (int i = 0; i < n4; i++) {
      vec2 a = (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
      away -= a * textureLod(uRock, (S.xz + a * RE - uRockRect.xy) / uRockRect.zw, 0.0).r;
    }
    away /= max(length(away), 1e-5);
    // (near the surface; farther down it is lost in the water, whose colour there goes by its own depth again)
    float dn = max(path * -v.y, 0.0);
    under = mix(under, dn, smoothstep(0.03, 0.08, overLand) * (1.0 - smoothstep(0.1, 0.25, rd)) * (1.0 - smoothstep(0.03, 0.24, dn)));
  }
  // and roughly how far the shore is (m): the depth over the land's slope there. Where a downpour
  // floods flat grass a few centimetres deep, that is metres, not the shore's edge
  float shore = max(uMarsh.y - land.r, 0.0) / slope;
  // how wide a pixel is on the water here (m): any detail finer than about two of them only flickers
  vec2 res = vec2(textureSize(uScene, 0));
  vec4 q1 = uInvProj * vec4((vUv + vec2(0.0, 1.0 / res.y)) * 2.0 - 1.0, 1.0, 1.0);
  float fw = length(normalize(q1.xyz / q1.w) - dv) * ts / max(-v.y, 0.04);

  // the Stream's current: what drifts on its surface (its blotches of light, the light on its bed, the
  // foam at its banks) is carried along it. Carried by time alone it would shear apart where the
  // current is faster than beside it, so it is read twice, each carried for only a while and then
  // started afresh, half a period apart, and the two are crossfaded (each fades out as it starts
  // afresh): a flow map
  vec2 fv = flowing ? streamFlow(S.xz) * uFlow.y : vec2(0.0);
#ifdef FALLS
  fv = mix(fv, arm.zw * 0.7 * uFlow.y, smoothstep(0.0, 0.5, abs(fs.x) - fs.y));
#endif
  const float FT = 1.2;
  float fa = fract(uTime / FT), fb = fract(uTime / FT + 0.5);
  float wa = 1.0 - abs(2.0 * fa - 1.0);
  vec2 oa = -fv * (fa - 0.5) * FT, ob = -fv * (fb - 0.5) * FT + vec2(7.3, 3.1);
  float fsp = min(length(fv) / 0.8, 1.6);
  // On the Stream its surface is read in the stream's own frame (scr, streamFrame): x along its course,
  // y across it (the distance from its centre line), both in metres, so what drifts on it follows its
  // bends. (It was read in the world's axes, turned to the current at each pixel, which swirled it
  // against the flow at every bend; and then with world x for along, which stretched everything on it
  // up to 1.7 times along the course at the bends and carried it that much faster there.) The current
  // carries it along at its own speed there, as a flow map, as above
  vec3 sAt = flowing ? streamAt(S.xz) : vec3(0.0, 1.0, 0.0);
  vec2 scr = flowing ? streamFrame(S.xz, sAt) : S.xz;
  float fl = length(fv);
  vec2 sca = scr - vec2(fl * (fa - 0.5) * FT, 0.0), scb = scr - vec2(fl * (fb - 0.5) * FT, 0.0) + vec2(7.3, 3.1);
  float iL = inversesqrt(1.0 + sAt.z * sAt.z);
  // (and how long the current takes to get here, streamHS carried across to this point, and the
  // distance across: what the current carries on it is placed by these, streamDrift)
  vec2 sdr = flowing ? vec2(streamHS(S.x) + sAt.y * sAt.z * sAt.x, sAt.x) : vec2(0.0);
  vec2 alg = vec2(1.0, sAt.z) * iL, acr = vec2(-sAt.z, 1.0) * iL; // the frame's axes in the world

  vec2 duv = (S.xz - uDynRect.xy) / uDynRect.zw;
  vec2 da = abs(duv - 0.5);
  float lit = mix(1.0, texture(uDyn, duv).g, 1.0 - smoothstep(0.45, 0.5, max(da.x, da.y))) * (1.0 - 0.85 * rk.g); // cloud and tree shade on it, and the rocks'
  float sun = uWater2.w;
  float steel = uWater2.z;
  // how bright the hour is (by its bed's light: 1 by day, 0 at night), for the sun's own effects: the
  // moon gathers no caustics and strikes no glints
  float dayK = smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257);
  // how much sunlight reaches the water here (1 in the open sun; in shade, under cloud, at night less)
  float sunLit = mix(1.0, smoothstep(0.35, 0.95, lit), sun) * mix(0.7, 1.0, sun);

  // wind slicks: broad patches drifting downwind where gusts roughen the water
  float slick = smoothstep(0.38, 0.72, wNoise(S.xz * vec2(0.11, 0.16) - uWindDir * uTime * 0.12 + 7.0));
  // the surface: ripples (rougher in the wind and in the slicks; fading into the distance, where they
  // would only shimmer). Rain pocks the water: rings near by; farther off, where they would be under a
  // pixel, a fine roughness
  float rf = (1.0 - smoothstep(14.0, 32.0, ts)) * uDrops.x;
  float amp = uWater.y * (0.3 + uWater2.x) * (0.45 + 1.1 * slick) * mix(1.0, 0.35, smoothstep(5.0, 28.0, ts));
  amp *= 1.0 + 1.5 * min(uRain.z, 1.2) * smoothstep(14.0, 32.0, ts);
  amp *= mix(1.0, 0.45, smoothstep(0.01, 0.04, fw));
  rf *= 1.0 - smoothstep(0.025, 0.05, fw); // the rings: only where a ring is several pixels wide
  // (on the Stream the wind's ripples are only a light texture under the current's own: its streaks, below)
  // (on still water too they are now only the fine texture on the broad ripples, which shape its light)
  amp *= flowing ? 0.35 : 0.45;
  vec3 n = flowing ? normalize(waterNormal(S.xz + oa, amp) * wa + waterNormal(S.xz + ob, amp) * (1.0 - wa)) : waterNormal(S.xz, amp);
  // (on the Dunes' pools, blown sand dimples it as rain would: uDrops.w)
  float dRate = max(uRain.z * 0.8, uDrops.w);
  vec4 dr = dRate > 0.0 && rf > 0.0 ? dropRings(S.xz, min(dRate, 0.95), fw) : vec4(0.0);
  n = normalize(n - vec3(dr.x, 0.0, dr.y) * 0.45 * rf);
  // where the cursor stirred it: its rings and wake tilt the surface (so they show in the reflection)
  vec3 wv = waveAt(S.xz);
  n = normalize(n - vec3(wv.x, 0.0, wv.y) * uWaveK2.x);
  // and round a rock: the wavelets that lap at it run off it again as faint rings, in arcs that come and go,
  // more on the side the wind drives them onto (on the Stream, the side the current does), gone within a
  // hand or two
  if (rd < 0.5) {
    vec2 on = flowing ? normalize(fv + vec2(1e-5)) : uWindDir;
    float ra = (flowing ? 0.05 + 0.07 * min(fsp, 1.0) : 0.05 + 0.05 * min(uWater2.x, 1.5)) * exp(-max(rd, 0.0) * 6.5) * mix(0.45, 1.0, smoothstep(-0.5, 0.7, -dot(away, on)));
    ra *= smoothstep(0.3, 0.6, wNoiseT(S.xz * 2.6 + 3.0, uTime * 0.45)) * (1.0 - smoothstep(0.02, 0.045, fw));
    n = normalize(n + vec3(away.x, 0.0, away.y) * ra * cos(rd * 58.0 - uTime * 5.0));
  }

  // the surface's broad ripples (patchH; on the Stream streamPatchH): their height here and its slope,
  // which tilts the surface. The blotches of light are read off that tilt below, so they are the
  // surface's own faces. (They were the ripples' crests, cut out of the height at a threshold, while the
  // surface took only a trace of the slope: light shapes painted on, which did not turn with the view and
  // bent nothing they lay over.) Where they would be finer than a few pixels they flatten out, as a
  // painter lays distant water flat
  // (in rain the drops break them up; with the sun low they soften, so the warm sky they mirror then
  // lies over the water in washes rather than a dappling of pink on green)
  float pS = uClear.y * (1.0 - 0.45 * min(uRain.z, 1.0)) * mix(0.45, 1.0, smoothstep(0.06, 0.35, uKey.y));
  float pK = 1.0 - smoothstep(0.03, 0.08, fw);
  float ph = 0.5;
  vec2 pg = vec2(0.0);
  if (pS > 0.0 && pK > 0.0) {
    const float PE = 0.03;
    if (flowing) {
      // the Stream's: streaks along the current, in its own frame (streamPatchH), the slope turned back
      // into the world's axes
      ph = streamPatchH(sca, fsp);
      vec2 ga = vec2(streamPatchH(sca + vec2(PE, 0.0), fsp) - ph, streamPatchH(sca + vec2(0.0, PE), fsp) - ph) / PE;
      float hb = streamPatchH(scb, fsp);
      vec2 gb = vec2(streamPatchH(scb + vec2(PE, 0.0), fsp) - hb, streamPatchH(scb + vec2(0.0, PE), fsp) - hb) / PE;
      // (crossfaded keeping their contrast: two blended fields are flatter than either)
      float nrm = inversesqrt(wa * wa + (1.0 - wa) * (1.0 - wa));
      ph = 0.5 + ((ph - 0.5) * wa + (hb - 0.5) * (1.0 - wa)) * nrm;
      vec2 g = (ga * wa + gb * (1.0 - wa)) * nrm;
      pg = alg * g.x + acr * g.y;
    } else {
      float tk = 0.5 + 0.9 * uWater2.x;
      ph = patchH(S.xz, tk);
      pg = vec2(patchH(S.xz + vec2(PE, 0.0), tk) - ph, patchH(S.xz + vec2(0.0, PE), tk) - ph) / PE;
    }
  }
  // (the water lies slack along a bank: its ripples die down there, so the bank's dark image lies whole beside it, instead of
  // broken into loose dark lashes)
  float calm = mix(0.25, 1.0, smoothstep(0.05, 0.8, shore));
  pg *= calm;
  n = normalize(vec3(n.x * calm, n.y, n.z * calm));
  // (their faces slope up to about 1 in 8; on the Stream steeper where it runs fast)
  n = normalize(n + vec3(-pg.x, 0.0, -pg.y) * (flowing ? 0.09 + 0.05 * fsp : 0.09) * pK * min(pS, 1.5));
  // The blotches of light: a face sloping away from the eye mirrors the sky lower down, nearer the bright
  // horizon; one sloping toward it, the deeper sky overhead (and lets more of the water's own colour
  // through). How far each face lowers the mirrored ray against a flat surface's (dY), cut into three
  // tones, crisp but a pixel or two soft (to sit with the soft grass and the depth of field): the
  // blotches, their palest faces, and the troughs a shade deeper. Every tilt of the surface counts (the
  // broad ripples, the wind's, rain rings, the cursor's wake), so the light follows the water's shape and
  // shifts as the view turns, and what the water mirrors bends with the same faces
  float dY = -v.y - reflect(v, n).y;
  float aa = 0.012 + fw * 2.5;
  float p1 = smoothstep(0.05 - aa, 0.05 + aa, dY);
  float p2 = smoothstep(0.17 - aa, 0.17 + aa, dY);
  float p0 = 1.0 - smoothstep(-0.09 - aa, -0.09 + aa, dY);

  // what is under the water, through it: the bed, bent by the ripples (looked up where the surface's
  // tilt carries the ray on the bed; not where that lands on something standing over the water). A ray turns
  // by about a quarter of the slope it meets, so over a shallow bed that is a wavering, a stone's edge
  // swaying and its shape kept. (It was seven times as much: every stone was folded over into rings.)
  vec3 B = uCamPos + v * T;
  vec2 uvB = vUv;
  {
    vec4 cb = uViewProj * vec4(B + vec3(n.x, 0.0, n.z) * min(under, 0.5) * 0.5, 1.0);
    vec2 u2 = cb.xy / cb.w * 0.5 + 0.5;
    vec4 q2 = uInvProj * vec4(u2 * 2.0 - 1.0, 1.0, 1.0);
    vec3 d2 = normalize(q2.xyz / q2.w);
    vec3 P2 = uCamPos + normalize(mat3(uCamWorld) * d2) * viewDepth(u2) / max(-d2.z, 1e-4);
    if (P2.y < uMarsh.y - 0.005) uvB = u2;
  }
  vec3 bedc = texture(uScene, uvB).rgb;
  // the sun's rippling light on it: soft bright webs in the sunny shallows, none in shade or under cloud
  float cK = uClear.x * dayK * sun * lit * (1.0 - steel) * smoothstep(0.0, 0.03, under) * exp(-under * 3.0) * smoothstep(0.03, 0.2, uSunDir.y) * uKey.x;
  if (cK > 0.0) {
    float ca = 0.0;
    int nc = (textureSize(uDyn, 0).x > 0 ? (flowing ? 2 : 1) : 0);   // (in a loop the compiler can't count: README, Compile time)
    for (int i = 0; i < nc; i++) ca += caustics(flowing ? B.xz + (i == 0 ? oa : ob) : B.xz, fw) * (flowing ? (i == 0 ? wa : 1.0 - wa) : 1.0);
    ca *= cK;
    bedc += bedc * ca * 0.55 + mix(uRayCol, vec3(1.0), 0.5) * ca * 0.03;
  }

  // the water's own colour, by how deep it stands (the vertical depth, so it holds still as the view
  // turns): pale jade over the first centimetres, a full green-turquoise over the shelf, a dark teal
  // in the deep middle. The bed shows through it, the water taking the reds first and the blues last.
  // The light it scatters back is the sun's: in shade it falls away to a dark blue-green, while what
  // it mirrors stays, so a tree's shadow lies across the water as clearly as across the grass
  float dn = 1.0 - exp(-under * 2.2);
  vec3 scat = mix(ramp(0.7), ramp(0.56), smoothstep(0.0, 0.45, dn));
  scat = mix(scat, ramp(0.14), smoothstep(0.5, 0.95, dn));
#ifdef SALT
  // (the Exotic Stream: a pale green over the sand, emerald over the shelf, and a dark petrol in the middle)
  scat = mix(mix(ramp(0.78), ramp(0.6), smoothstep(0.0, 0.06, under)), mix(ramp(0.5), ramp(0.22), smoothstep(0.16, 0.42, under)), smoothstep(0.04, 0.16, under));
#endif
  scat *= mix(vec3(1.0), vec3(0.86, 1.06, 0.9), 0.45 * (1.0 - smoothstep(0.6, 0.95, dn)));   // (a little greener over the shelf)
#ifdef FALLS
  // (over the Rocky Falls runs the water of the lake under them: turquoise over its shallows, blue where it is deep)
  scat = mix(ramp(0.66) * vec3(0.66, 1.04, 1.08), ramp(0.4) * vec3(0.52, 0.98, 1.34), smoothstep(0.1, 0.42, under));
#endif
  float bodyL = mix(0.25, 1.0, sunLit);
  // (clear as glass over the first hand's breadth, so the bed lies plain to see along the banks and over the
  // bars; its colour closes over it toward the deep middle)
  // (a rock's flank is lost in it within a couple of hands, taking the bed's tone and depth there: seen as clearly
  // as the bed all the way down, it stood in the water like a box of glass)
  float sunk = flank * smoothstep(0.03, 0.26, path * -v.y);
  bedc = mix(bedc, uBed * mix(0.45, 0.75, sunLit), sunk);
#ifdef SALT
  const vec4 CLOSES = vec4(0.5, 1.5, 0.02, 0.16); // (its colour closes over the bed within a hand's breadth: the pale sand through it went violet)
#else
  const vec4 CLOSES = vec4(0.12, 0.72, 0.15, 0.65);
#endif
  vec3 trans = exp(-mix(under, mix(path, under / max(-v.y, 0.2), sunk), 0.35) * uWater.x * mix(CLOSES.x, CLOSES.y, smoothstep(CLOSES.z, CLOSES.w, under)) * vec3(1.9, 0.9, 0.8));
  float tA = dot(trans, vec3(0.3333));
  // (clear to the very edge, where the wet bed shows through: there was a pale veil over the first
  // 10 cm, which read as a milky band cut off hard at the bank)
  vec3 col = bedc * trans + scat * bodyL * (1.0 - tA);
#ifdef SALT
  // the pink that a stroke has let into it, in a cloud with soft folds
  float dye = textureLod(uWave, (S.xz - uWaveRect.xy) / uWaveRect.zw, 0.0).b;
  dye = smoothstep(0.02, 0.95, dye * (0.45 + 1.1 * ph));
  if (dye > 0.0) col = mix(col, textureLod(uLut, vec2(0.68 + 0.12 * ph, uDyeRow), 0.0).rgb * mix(0.55, 1.0, sunLit), 0.3 * dye);
#endif

  vec3 r = reflect(v, n);
  r.y = max(r.y, 0.03);
  r = normalize(r);
  // the sky it reflects: the haze at the horizon, the sky overhead higher up (through the water's own
  // light, so it stays in the ramp's family), and soft clouds drifting
  vec3 sky = mix(mix(uBg, ramp(0.88), 0.5), uSky, smoothstep(0.04, 0.6, r.y));
  // it turns with the sun: warm toward it, a dusky rose across from it at dawn and dusk (skyTurn)
  // (read lower down than the flat surface would mirror: the ripples' far faces tilt it toward the horizon,
  // where the glow is)
  sky = skyTurn(sky, normalize(vec3(r.x, r.y * 0.5, r.z)));
  // (the clouds as calmer water mirrors them, a third of the ripples' tilt, as the moon is below, and gone where their
  // strokes would be squeezed to a pixel or two: a steep ripple sweeps over half the sky, and each stroke came
  // back as a dotted hairline round it, plainest at night)
  vec3 rw = reflect(v, normalize(vec3(n.x * 0.35, 1.0, n.z * 0.35)));
  rw.y = max(rw.y, 0.03);
  float cw = length(fwidth(rw.xz / (rw.y + 0.22) * 1.5));
  float cl = skyWisps(rw, uWindDir, uTime) * uSkyK.z * (1.0 - smoothstep(0.02, 0.07, cw));
  sky = mix(sky, mix(wispCol(sky, r), ramp(0.97), 0.35), min(cl, 1.0) * (1.0 - 0.8 * uEdgeK.z)); // (a puddle on the Dunes is too small to show a cloud as more than a blot)
  // what stands over the water: the mirrored scene (main.js renderReflection), looked up where the
  // rippled reflection carries the ray a metre and a half on (the unrippled ray lands back on the
  // surface point itself), so the ripples bend it; the blotches' faces break it up a little more, and
  // it is smeared down a touch, as a painter drags a reflection down. Where it meets no land, the sky.
  vec2 ub = reflUv(S + r * 1.4) + pg * 0.003 * uClear.w * pK;
  vec4 rc = reflSmear(ub, flowing ? 14.0 + 30.0 * amp : 2.0 + 30.0 * amp);
  // (water draws what it mirrors toward the middle tones: the sunlit tips of the grass come back darker, or each
  // ripple's image of the bank wears a bright yellow rim)
  rc.rgb *= 1.0 - vec3(0.5, 0.36, 0.3) * smoothstep(0.3, 0.75, dot(rc.rgb, vec3(0.3, 0.6, 0.1)) / max(rc.a, 0.05));
  vec3 refl = sky * (1.0 - rc.a) + rc.rgb;
  // face-on the water shows what is under it, and the mirror grows toward a grazing view. It holds right
  // up to the bank, as a mirror does however shallow it is: under a grassy bank its dark image lies in the
  // water beside it. (It faded out over the last few centimetres, so the edge was all pale bed.)
  float cosT = clamp(dot(-v, n), 0.0, 1.0);
  float F = mix(uWater.z, uWater.w, pow(1.0 - cosT, 4.0));
  // the land and reeds it mirrors hold stronger than the sky does (a painter lays them in darker and
  // fuller: over the light teal they would otherwise only ghost)
  F = mix(F, min(1.0, F * 1.5 + 0.12), rc.a * uReflK.x);
  // toward a low sun the sky along the horizon is far brighter than the water, so its glow carries nearer the
  // eye: the warm side of the sky lies over the water as far as the foreground, thinner there, so the bed shows through
  float sunward = 0.5 + 0.5 * dot(normalize(r.xz + vec2(1e-5)), normalize(uSkySun.xz + vec2(1e-5)));
  F = min(1.0, F + 0.44 * mix(0.45, 1.0, smoothstep(0.3, 0.7, 1.0 + v.y)) * min(uSkyK.x, 1.5) * sunward * sunward * sunward * (1.0 - smoothstep(0.1, 0.4, uSkySun.y)) * (1.0 - rc.a) * smoothstep(0.0, 0.06, under));
  F *= 1.0 - uEdgeK.z * (1.0 - smoothstep(0.0, 0.016, under)); // (the Dunes' puddles thin out to nothing but wet sand at their edge)
  // the blotches: in them the ripples' faces mirror the sky fully; between them the water's own colour
  // shows. In the sun that is pale green on green; in shade, grey-blue on dark. Like any reflection they
  // hold strongest toward a grazing view and fade looking down into the water near the eye (gz), where
  // it is mostly what lies under it that shows
  float gz = mix(0.3, 1.0, smoothstep(0.3, 0.75, 1.0 + v.y));
#ifdef SALT
  // (the Exotic Stream lies calm and dark: its own colour shows, not the sky's)
  F = mix(F * 0.18, F * 0.7, rc.a);
  pS *= 0.35;
#endif
  float Fp = mix(F, mix(F * mix(1.0, 0.55, gz), min(1.0, F + 0.21 * gz), p1), min(pS, 1.0) * smoothstep(0.0, 0.04, under));
  // (in the sun they take the water's own light too, so they read as a lighter green, not grey)
  vec3 reflP = mix(refl, mix(refl, ramp(0.8), 0.72), p1 * gz * sunLit * (1.0 - rc.a));
  col = mix(col, reflP, clamp(Fp, 0.0, 1.0));
  // close in against a rock the water darkens: the stone stands over it there, and its dark foot shows through it
  col *= 1.0 - 0.5 * exp(-max(rd, 0.0) / 0.045);
  // the troughs between them a shade deeper (the third tone)
  col *= 1.0 - 0.1 * p0 * min(pS, 1.5) * smoothstep(0.02, 0.1, under);
  // and the palest tone in their brightest faces (the sky's light, warmed in the sun by the water)
  vec3 hiC = mix(mix(sky, vec3(1.0), 0.2), ramp(0.94), 0.5 * sunLit);
  col = mix(col, hiC, p2 * 0.3 * gz * min(pS, 1.5) * smoothstep(0.02, 0.1, under) * (1.0 - 0.6 * rc.a));
  // the sun caught in the faces turned to it: hard little highlights clustered along its path
  float spec = pow(max(dot(r, uSunDir), 0.0), 230.0);
  col = mix(col, mix(uRayCol, vec3(1.0), 0.6), smoothstep(0.35, 0.95, spec) * 0.46 * (1.0 - 0.85 * uEdgeK.z) * sun * lit * dayK * uKey.x * (1.0 - rc.a));
  // The path of light the sun, or the moon, lays on the water toward the eye. Each ripple mirrors it to the
  // eye where its face is tilted just so (need: half way between the two), and the ripples tilt every way
  // up to a few degrees, more in the wind. So the light spreads from the spot a flat surface would mirror
  // it at, along the line to the sun: a round patch under a high sun, a long narrow path under a low one
  // (as wide for its length as the sine of the sun's height: Cox and Munk's glitter). A soft wash of the
  // light's colour, and over it the faces that catch it, laid in as the blotches are
  vec3 hv = normalize(uSunDir - v);
  vec2 need = hv.xz / max(hv.y, 0.05), off = need - n.xz / max(n.y, 0.2) * 1.8;
  float sg = 0.11 + 0.05 * min(uWater2.x, 1.5) + 0.04 * min(uRain.z, 1.0);
  float wash = exp(-dot(need, need) / (2.5 * sg * sg)), face = exp(-dot(off, off) / (2.0 * sg * sg));
  // (by day only as the sun gets low: a high one shows as its highlights, above, and would only bleach the water)
  float lowL = max(1.0 - smoothstep(0.12, 0.42, uSunDir.y), uReflK.w);
  float glade = (0.38 * wash + 0.24 * smoothstep(0.55 - aa * 2.0, 0.7 + aa * 2.0, face)) * lowL;
  col = mix(col, uSkyC.rgb, min(glade * uReflK.z * mix(1.0, 0.5, uReflK.w), 0.9) * sun * lit * uKey.x * (1.0 - rc.a) * smoothstep(0.0, 0.05, under));
  // and in still water the moon itself, wavering
  if (uReflK.w > 0.5) {
    float md = dot(reflect(v, normalize(vec3(n.x * 0.35, 1.0, n.z * 0.35))), uSunDir);
    col = mix(col, mix(uSkyC.rgb, vec3(1.0), 0.5), smoothstep(0.99935, 0.9996, md) * 0.85 * uKey.x * uSkyC.w * uReflK.z * (1.0 - rc.a) * (1.0 - min(uRain.z, 1.0)));
  }
  // and within them (from where they start, most where they mirror it most squarely), in direct sunlight
  // (not in a tree's or a cloud's shade, nor under rain cloud, nor at night), the sun glints: the
  // composite flashes a star there now and then (sunStars). How squarely goes out in the alpha, as 1 - it,
  // so what is drawn over the water after this pass (the Stream's foam and leaves, the rain) hides it as
  // far as it covers it
  float star = smoothstep(0.3, 0.6, spec) * smoothstep(0.6, 0.9, lit) * (1.0 - rc.a)
    * smoothstep(0.4, 0.9, sun) * dayK * uKey.x;

  // the light the scene takes on the water (for its foam and white water)
  float light = mix(0.64, 1.0, sun * lit) * mix(0.35, 1.0, dayK);
  vec3 white = mix(mix(sky, vec3(1.0), 0.75), ramp(0.98), 0.25) * light * mix(vec3(0.7, 0.95, 1.15), vec3(1.0), dayK * mix(0.45, 1.0, sun)); // (blue under the moon, cool under rain cloud)
  // Foam blown onto the banks (still water). On a pond the foam and scum drift downwind and gather
  // against the bank the wind blows onto, in patches (wider where more has piled up, none between them,
  // so never a line along the bank), packed bubbles with a few burst open, thick and thin in streaks
  // along the wind (as it lays foam out in windrows), frayed toward the open water down to single
  // bubbles' bumps. Elsewhere the water meets its
  // bank clear: only the ground above it is wet and darker (groundFrag). (It was a thin white line along
  // every bank, all the way round, and a fainter one lapping out from it.) On the Stream what floats is
  // carried by its current instead, and gathers where that leaves it (flow.js)
  // It is never still. Where it meets the bank it rides the wavelets in and out (lapH, above), and all of it jostles a few centimetres
  // to and fro; the wind carries it slowly downwind (so it creeps along a shore the wind runs along, and
  // is pressed into one it blows onto, breaking up at the waterline); its patches grow, shrink, split and
  // join over a quarter of a minute or so; its outer edge frays and mends as bits break off and are blown
  // back; its bubbles burst and close (foamLace); and a few loose flecks drift in to it, each lasting a
  // few seconds
  if (uReflK.y > 0.0 && !flowing && shore < 2.0) {
    float onto = smoothstep(0.05, 0.7, dot(upL, uWindDir)) * smoothstep(0.015, 0.06, length(ln.xz) / max(ln.y, 0.05));
    float wnd = min(uWater2.x, 1.5);
    vec2 jo = (vec2(wNoise(S.xz * 0.3 + vec2(uTime * 0.11, 1.0)), wNoise(S.xz * 0.3 + vec2(9.0, uTime * 0.13))) - 0.5) * (0.05 + 0.05 * wnd);
    float ride = lapH * 0.85 * (1.0 - smoothstep(0.06, 0.2, shore));   // (the swash moves what is at the edge; out on the water it barely shifts)
    vec2 dq = S.xz - uWindDir * uTime * (0.012 + 0.03 * wnd) - jo;
    float tz = 2.0 * wNoise(dq * 0.35 + 6.1);   // (so its parts do not all change at once)
    float pn = wNoiseT(dq * 0.7 + 3.0, uTime * 0.05 + tz) * 0.6 + wNoiseT(dq * 1.9 + 11.0, uTime * 0.08 + 0.5 + tz) * 0.4;
    float wid = 0.42 * smoothstep(0.44, 0.82, pn) * onto * (0.4 + 0.6 * wnd) * uReflK.y;
    if (wid > 0.0) {
      vec2 fq = dq - upL * ride;   // (where the mat's own stuff here has come from)
      float rag = (wNoiseT(fq * 7.0 + 5.0, uTime * 0.3 + tz) - 0.5) * 0.5 + (wNoiseT(fq * 19.0 + 2.0, uTime * 0.55 + tz) - 0.5) * 0.25
        + (wNoise(fq * 45.0 + 9.0) - 0.5) * 0.3;
      float past = shore + ride - wid * (1.0 + rag);   // (m out past its edge, as it rides the wavelets)
      float band = smoothstep(0.0, 0.03, wid) * (1.0 - smoothstep(-0.01, 0.01 + fw, past));
      vec2 wa = vec2(dot(fq, uWindDir), dot(fq, vec2(-uWindDir.y, uWindDir.x)));
      // (and as a patch passes its height its bubbles pop: it opens into clusters, then single bubbles, then
      // clear water, rather than its edge drawing in)
      float thick = mix(0.35, 1.0, smoothstep(0.3, 0.65, wNoiseT(wa * vec2(2.5, 9.0) + 1.7, uTime * 0.1 + tz))) * smoothstep(0.42, 0.7, pn);
      // where it is thin it is not a film the bed shows through but clusters of bubbles with clear water
      // between them (about 5 cm, shifting as they go); where it is thick, all of it
      float clus = wNoiseT(fq * 20.0 + 7.7, uTime * 0.2 + tz);
      float cover = smoothstep(1.05 - 1.1 * thick, 1.2 - 1.1 * thick + fw * 8.0, clus);
      vec2 kq = S.xz - uWindDir * uTime * (0.04 + 0.08 * wnd);
      float fleck = smoothstep(0.8, 0.88, wNoiseT(kq * 16.0 + 3.3, uTime * 0.35 + 2.0 * wNoise(kq * 2.0)))
        * step(0.0, past) * (1.0 - smoothstep(0.0, 0.2 + 0.25 * wnd, past)) * smoothstep(0.05, 0.2, wid);
      float fm = max(band * cover * (0.7 + 0.3 * thick) * foamLace(fq / 0.03 + 5.0, fw / 0.03, uTime), fleck * 0.8);
      col = mix(col, white * vec3(1.0, 0.975, 0.92), fm * 0.9);
      star *= 1.0 - fm;
    }
  }
  // The waterline's glint: a thin broken line of light where the water meets the land, as the wet edge
  // and the little curve of water drawn up onto it (its meniscus) catch the sky. That curve tilts the
  // surface toward the eye at a bank across the water, so it mirrors the sky higher up, over the bank,
  // while the water just out from it mirrors the bank: a thin light line between the bank and its dark
  // image, as painters draw it. Faint, a third of the way to white at most (uEdgeK.x 1), a little brighter
  // where the bank faces the sun, dimmer in shade, and only in pieces, which come and go: each lasts a
  // second or two (less as the wind or the current gets up) while it is carried along, so the line is
  // never the same twice (wNoiseT). On the Stream they slide down along its banks with the slow water
  // there (carried as streamDrift carries what rides it, on the streamline by the bank), more of them
  // where it runs faster; on a pond and a puddle the wind carries them along its shores, more of them on
  // the shores it blows onto and as it blows harder, livelier in rain (and on the Dunes when blown sand
  // dimples the water). They ride the lapping edge (lapH), brightest as a wavelet runs up the bank (a
  // fresh film of water at its front) and dimmer as it drains back, and some are brighter than others.
  // About two pixels wide wherever it is, from the edge in (dpx), and none far off, where it would only
  // outline the water
  // (and round the rocks, along their own waterline: rpx, pixels from it)
  vec2 vh = normalize(v.xz + vec2(1e-5));
  float rpx = rd / max(fw * length(vec2(dot(away, vh), dot(away, vec2(-vh.y, vh.x)) * v.y)), 1e-5);
  float ePx = rd < 0.3 ? min(dpx, rpx) : dpx;
  float gK = uEdgeK.x * smoothstep(-0.3, 0.5, ePx) * (1.0 - smoothstep(1.2, 2.4, ePx)) * (1.0 - smoothstep(14.0, 30.0, ts));
  if (gK > 0.0 && inT) {
    float seg = 0.0, th;
    vec4 sq;                     // (its two readings of the noise: where, how fast it changes, how much of each)
    vec2 st, sw = vec2(0.7, 0.3);
    float tq = 3.0 * wNoise(S.xz * 0.7 + 1.3);   // (so they do not all change at once)
    if (flowing) {
      float rho = clamp(sAt.x / sAt.y, -1.0, 1.0);
      float u = streamDrift(sdr.x, rho);   // (m along its course, carried at the current's speed by the bank)
      float rt = 0.6 + 0.9 * smoothstep(0.12, 0.35, fl);
      sq = vec4(u * 3.2, rho * 5.0, u * 9.0 + 3.0, rho * 2.0);
      st = vec2(rt, rt * 1.7);
      th = mix(0.6, 0.46, smoothstep(0.12, 0.35, fl));
    } else {
      float wnd = min(uWater2.x, 1.5);
      vec2 lp = S.xz - uWindDir * uTime * (0.08 + 0.3 * wnd);
      float rt = (uEdgeK.z > 0.5 ? 0.3 + 1.5 * uDrops.w : 0.35) + 1.1 * wnd + 0.8 * min(uRain.z, 1.0);
      sq = vec4(lp * 3.0, lp * 8.0 + 5.0);
      st = vec2(rt, rt * 1.6);
      th = uEdgeK.z > 0.5 ? 0.54 : mix(0.66, 0.44, onW * smoothstep(0.1, 0.9, uWater2.x));
    }
    // (round a rock in short pieces, never the whole way round: it read as a white outline)
    if (rpx < dpx) { sq = vec4(S.xz * 13.0 + 7.0, 0.0, 0.0); st = vec2(0.9, 0.0); sw = vec2(1.0, 0.0); th = 0.56; }
    int ns = (textureSize(uDyn, 0).x > 0 ? (sw.y > 0.0 ? 2 : 1) : 0);
    for (int k = 0; k < ns; k++) seg += wNoiseT(k == 0 ? sq.xy : sq.zw, uTime * (k == 0 ? st.x : st.y) + tq) * (k == 0 ? sw.x : sw.y);
    float run = mix(1.0, mix(0.65, 1.2, smoothstep(-0.5, 0.5, lapV)), smoothstep(0.0, 0.003, lapA));
    float var = mix(0.7, 1.1, wNoise(S.xz * 1.7 + 4.0));
    float facing = dot(ln.xz / max(length(ln.xz), 1e-3), normalize(uSunDir.xz + vec2(1e-4)));
    float shine = mix(0.45, 1.0, sunLit) * mix(0.85, 1.0, smoothstep(-0.3, 0.4, facing) * sun * uKey.x);
    vec3 gc = mix(mix(uSky, sky, 0.4), vec3(1.0), mix(0.2, 0.45, dayK)) * mix(0.6, 1.0, dayK);   // (at dusk the sky's own colour)
    col = mix(col, gc, min(gK * smoothstep(th, th + 0.1, seg) * shine * run * var, 1.0) * 0.33);
  }
  // the rings' crests catch the sky, and where a drop has just struck, a bright dot
  // (over the Dunes' sandy water the sky's colour alone: the water's own light tone stood out on it as cyan)
  vec3 crest = mix(sky, ramp(0.97), uEdgeK.z > 0.5 ? 0.08 : 0.4);
  col = mix(col, crest, min(dr.z * 0.35, 0.5) * rf);
  col = mix(col, mix(ramp(0.98), vec3(1.0), 0.3 * dayK), min(dr.w, 1.0) * mix(0.5, 0.8, dayK) * rf);
  // the stirred water's steep faces catch the sky
  float wc = length(wv.xy) * uWaveK2.y;
  col = mix(col, crest, clamp(wc * 0.5, 0.0, 0.4) * (uEdgeK.z > 0.5 ? 0.7 : 1.0));
  if (flowing) {
    // the Stream's white water at its rocks (lit as the hour and the weather light the water). (What floats
    // down it, its foam and leaves, is drawn over the water after this pass: flow.js)
    vec2 rf2 = riffles(S.xz, fw, rk, rd, away, fv, scr);
    col = mix(col, white, min(rf2.x * uFlow.z, 1.0) * 0.9);
    star *= 1.0 - min(rf2.x * uFlow.z, 1.0);
    col = mix(col, mix(sky, white, 0.4), min(rf2.y * uFlow.z * 0.45, 0.5));
#ifdef FALLS
    // toward the edge it quickens, and is drawn out into long smooth bands that run over it, light and dark, white where it is thinnest
    bool byArm = arm.x < abs(fs.x) - fs.y;
    vec2 rq = byArm ? armRun(S.xz) : sdr;
    float go = smoothstep(8.0, 0.8, byArm ? aout : fout), wide = smoothstep(0.03, 0.14, under);
    rq.x -= uTime * 1.8;
    float band = 0.55 * wNoise(vec2(rq.x * 0.24, rq.y * 2.6) + 4.0) + 0.45 * wNoise(vec2(rq.x * 0.5, rq.y * 6.3) + 19.0);
    col *= 1.0 - (0.06 + 0.10 * go) * smoothstep(0.46, 0.38, band) * wide;
    col = mix(col, ramp(0.64) * vec3(0.66, 1.04, 1.12) * light, (0.25 + 0.3 * go) * smoothstep(0.50, 0.60, band) * wide);
    col = mix(col, white, 0.6 * smoothstep(0.8, 1.0, go) * smoothstep(0.62, 0.72, band + 0.2 * (wNoise(rq * vec2(2.2, 9.0) + 31.0) - 0.5)) * wide);
#endif
  }
  // under rain cloud the water greys toward steel
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // (the Dunes' puddles less, and not where they thin out over the sand)
  col = mix(col, vec3(l) * vec3(0.96, 1.0, 1.04), steel * 0.4 * (1.0 - uEdgeK.z * (1.0 - 0.6 * smoothstep(0.0, 0.08, under))));
  float fog = 1.0 - exp(-max(ts - uLight2.w, 0.0) * uLight2.z);
  float edge = smoothstep(0.9, 1.0, length(S.xz - uGroundOrigin) / uGroundR);
  vec3 oc = marshAir(mix(col, uBg, max(fog, edge)), v, ts);
  // (at the waterline, the share of the pixel it covers)
  if (cov < 1.0) oc = mix(marshAir(sc.rgb, v, T), oc, cov);
  o = vec4(oc, 1.0 - star * cov * (1.0 - max(fog, edge)));
}
`

// A wave's shape, for both of the shaders that draw the Beach's sea: the water (seaFrag) and the white water on it (bankFrag)
const SWELL = /* glsl */ `
// how deep the sea stands x m out from its edge, but for the banks on its bed (m)
float seaDeep(float x) {
  float e = x + uSurf2.x;
  return uMarsh.y + (e < 0.0 ? ${glNum(BEACH.SLOPE)} * e : 0.36 * (1.0 - exp(-e / 3.6)) + 1.25 * smoothstep(4.5, 15.0, e));
}
// how high a wave of size z stands x m out (m), and how far it is breaking: it can stand no higher than so much of the depth
// (gB: here a little sooner, there later, along its length)
float gB;
vec2 stands(float x, float z) {
  float h = uSurf.z * z * mix(1.0, 0.6, smoothstep(2.0, 12.0, x)), m = 0.62 * max(seaDeep(x), 0.0) + 0.012;
  return vec2(min(h, m), smoothstep(0.66, 1.12, h / m * gB));
}
`
// (the block of froth, frothFrag)
const FROTHY = /* glsl */ `
uniform sampler3D uFroth; // (frothFrag)
const float FROTH = ${glNum(FROTH)};
const mat3 TURN = mat3(0.746, 0.533, -0.399, -0.192, 0.752, 0.638, 0.638, -0.389, 0.658); // (so no row of the block's own shows)
`
// The Beach's sea and its lagoon (P.beach): the water's shader (WATER) with waves. They stand up out of the level, so where a ray meets the
// water is found along it; past the still water's edge the wash of each lies over the sand, thin, and leaves it wet, a mirror till it drains.
// Foam: where a crest breaks it is white, and what it leaves on the water draws out into a web (createLace in grain.js), is carried up the
// sand with the wash and down again, and is gone within a few seconds
export const seaFrag = WATER + SURF + SWELL + FROTHY + /* glsl */ `
uniform sampler2D uLace; // (createLace)
uniform sampler2D uSandN; // (createGrain)
const float LACE = 4.0;
// what goes for the whole of a ray: the waves' phase there but for how far out it is, the number of the last to have passed, and the sizes of
// the one before it .. the second after
float gP, gK;
vec4 gS;
float sizeOf(float k) { float i = k - gK; return i < -0.5 ? gS.x : i < 0.5 ? gS.y : i < 1.5 ? gS.z : gS.w; }
// the waves x m out: x how high the water stands (m over the level), y the phase, z, w how far the last crest and the next are breaking
vec4 swell(float x) {
  float th = gP + surfLag(x), k = floor(th), f = th - k, len = uSurf.y * sqrt(max(x, 0.0) + 1.0) / RUN; // (len: m from one crest to the next)
  vec2 a = stands(x, sizeOf(k)), b = stands(x, sizeOf(k + 1.0));
  float back = f * len / 1.0, fore = (1.0 - f) * len / mix(0.5, 0.2, b.y);
  back = 1.0 / (1.0 + back * back);
  fore = 1.0 / (1.0 + fore * fore);
  return vec4(a.x * back * back + b.x * fore * fore, th, a.y, b.y);
}
// The wash that runs up to R m over the level, f of the time between two waves since it came to the edge, at a place y m over the level: x how
// deep it stands there (m; - none), y s since its front came by, z s since it drew off again (both - if it has not)
vec3 washOf(float R, float f, float y) {
  float d = washRise(R, f) - y, u = clamp((1.0 - y / R) / 1.15, 0.0, 1.0);
  if (y > R) return vec3(d, -1.0, -1.0);
  return vec3(d > 0.0 ? min(d, 0.012 + 0.22 * d) : d, f - UP * (1.0 - sqrt(u)), f - UP - DOWN * pow(u, 0.588)) * vec3(1.0, uSurf.y, uSurf.y);
}
// How much of the water its foam covers at q (m), of the web that closes over as F goes from 0 to 1: a mat of froth while it is young, in
// which small holes open, grow and leave the web. gx, gy: how q runs across the screen
float gFine; // (its small holes: how near the middle of one, 0 .. 1)
float webbed(vec2 q, float F, vec2 gx, vec2 gy) {
  const vec2 K = vec2(0.85, 1.2) / LACE;
  vec4 t = textureGrad(uLace, q * K, gx * K, gy * K);
  float f = F * mix(0.55, 1.4, t.b), v = max(t.r, t.g * smoothstep(0.3, 0.75, f) * 0.97);
  v += (0.5 - gFine) * mix(0.25, 0.75, smoothstep(0.2, 0.8, f));
  float d = v - 1.0 + f;
  return smoothstep(-0.07, 0.07, d) * smoothstep(0.02, 0.16, f) * mix(0.58, 1.0, smoothstep(0.0, 0.42, d));
}
vec2 shifted(float k) { return vec2(wHash(vec2(k, 3.1)), wHash(vec2(k, 7.7))) * LACE; } // (each wave's foam its own part of the web)

void main() {
  vec4 sc = texture(uScene, vUv);
  o = vec4(sc.rgb, 1.0);
  if (uMarsh.x <= 0.0) return;
  vec4 q = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(q.xyz / q.w), v = normalize(mat3(uCamWorld) * dv);
  float L = uMarsh.y, T = viewDepth(vUv) / max(-dv.z, 1e-4); // (how far along the ray the scene lies)
  // Where something covers a pixel in part (sc.a: the sand leaves 0 there), as a blade does at its edge and all along its tip, the colour is of
  // both and the depth of one or the other: taken for the blade's, mostly sand stood out on the white foam as brown specks; for the sand's, the
  // blade broke off. So the sea is laid on the land behind it, as the pixels beside it have that, and what covers it goes back over it (below)
  bool part = sc.a > 0.02 && sc.a < 0.98;
  vec3 behind = sc.rgb;
  float tn = T;
  if (part) {
    vec2 px = 1.0 / vec2(textureSize(uDepth, 0));
    vec4 sum = vec4(0.0);
    int n8 = textureSize(uShore, 0).x > 0 ? 9 : 0;
    for (int i = 0; i < n8; i++) {
      vec2 at = vUv + vec2(float(i % 3 - 1), float(i / 3 - 1)) * px;
      vec4 c = textureLod(uScene, at, 0.0);
      float bare = 1.0 - c.a, t = (uClip.x * uClip.y) / (uClip.y - textureLod(uDepth, at, 0.0).r * (uClip.y - uClip.x)) / max(-dv.z, 1e-4);
      sum += vec4(c.rgb, 1.0) * (bare * bare * bare + 1e-5);
      T = max(T, t);
      tn = min(tn, t);
    }
    behind = sum.rgb / sum.a;
  }
  float ts = v.y < -1e-3 ? (L - uCamPos.y) / v.y : -1.0;     // (and the still water)
  if (ts <= 0.0) { o = vec4(marshAir(sc.rgb, v, T), 1.0); return; }
  vec3 P = uCamPos + v * T, S0 = uCamPos + v * ts, Q = T < ts ? P : S0;
  vec2 gx = dFdx(S0.xz), gy = dFdy(S0.xz);
  float fw = max(min(length(gx), length(gy)), 1e-4), fl = max(length(gx), length(gy)); // how wide a pixel is on the water here, and how long (m)

  // ---- the waves along this ray ----
  vec4 sh = shoreAt(Q.xz);
  float sea = seaward(sh), x = sh.x - uSurf2.x, s = Q.x;
  gP = surfPhase(x, s) - surfLag(x);
  gK = floor(gP + surfLag(x));
  gB = 0.7 + 0.6 * tnoise(vec2(s * 0.7 + 11.0, gP * 0.31));
  int n4 = textureSize(uShore, 0).x > 0 ? 4 : 0; // (in a loop the compiler can't count: README, Compile time)
  for (int i = 0; i < n4; i++) gS[i] = surfSize(gK + float(i) - 1.0, s) * sea;
  // the wash on the shore here: of the wave that came to the edge last, and of the one before it
  float p0 = surfPhase(0.0, s), i0 = floor(p0), f0 = p0 - i0;
  vec2 R = mix(vec2(0.006 + 0.004 * sin(uTime * 1.1 + s * 1.7)), uSurf.w * vec2(surfSize(i0, s), surfSize(i0 - 1.0, s)), sea);
  float ra = washRise(R.x, f0), rb = washRise(R.y, f0 + 1.0), w0 = max(ra, rb);
  if (w0 > 0.0) w0 = min(w0, 0.012 + 0.22 * w0);
  w0 *= sea;
  // where it meets the water: from over the highest crest down
  float tw = -1.0;
  {
    float hi = 1.4 * uSurf.z * sea + 0.01, lo = 0.2 * uSurf.w * sea + 0.01;
    float ta = (L + hi - uCamPos.y) / v.y, tb = min((L - lo - uCamPos.y) / v.y, T);
    if (ta < tb) {
      float pt = ta, pf = 1.0;
      int nm = textureSize(uShore, 0).x > 0 ? (sea > 0.01 ? 12 : 1) : -1;
      for (int i = 0; i <= nm; i++) {
        float t = mix(ta, tb, float(i) / float(nm)), xt = x - dot(sh.ba, (uCamPos + v * t).xz - Q.xz);
        float f = uCamPos.y + v.y * t - L - mix(w0, swell(xt).x, smoothstep(0.0, 1.5, xt));
        if (i > 0 && f <= 0.0) { tw = mix(pt, t, clamp(pf / max(pf - f, 1e-5), 0.0, 1.0)); break; }
        pt = t; pf = f;
      }
    }
  }
  bool hit = tw > 0.0;
  part = part && !(hit && tn > tw); // (what stands under the water is seen through it)
  if (!part) behind = sc.rgb;
  vec3 S = hit ? uCamPos + v * tw : P;
  // the land there
  vec4 land = texture(uTerrain, (S.xz - uTerrRect.xy) / uTerrRect.zw);
#ifdef SANDY
  if (dugNear(S.xz)) land.r -= dugAt(S.xz) * DUG_ON(land.r); // (sand dug out here lies lower)
#endif
  // what stands over the water, or over the sand, here: only the air over it
  if (!hit && P.y - land.r > 0.03 + 0.002 * T) { o = vec4(marshAir(sc.rgb, v, T), 1.0); return; }
  sh = shoreAt(S.xz);
  x = sh.x - uSurf2.x;
  float y = land.r - L; // (how high the land lies over the still water)
  if (!hit && y > max(R.x, R.y) + 0.02) { o = vec4(marshAir(sc.rgb, v, T), 1.0); return; } // (and up where none of it comes, the sand as it is)
  vec4 rk = uRockRect.z > 0.0 ? textureLod(uRock, (S.xz - uRockRect.xy) / uRockRect.zw, 0.0) : vec4(0.0);
  float rd = 0.6 - rk.r;
  vec2 away = vec2(0.0);
  if (rd < 0.55) {
    int nr = textureSize(uRock, 0).x > 0 ? 4 : 0;
    for (int i = 0; i < nr; i++) {
      vec2 a = (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
      away -= a * textureLod(uRock, (S.xz + a * 0.035 - uRockRect.xy) / uRockRect.zw, 0.0).r;
    }
    away /= max(length(away), 1e-5);
  }
  float edge = smoothstep(0.9, 1.0, length(S.xz - uGroundOrigin) / uGroundR);

  // ---- how deep the water stands here ----
  float wob = ((wNoise(S.xz * 7.0 + 3.1) - 0.5) * 0.05 + (wNoise(S.xz * 23.0 + 8.7) - 0.5) * 0.02) * 0.09; // (its edge no contour line)
  vec4 w = swell(x);
  vec3 wa = washOf(R.x, f0, y + wob), wb = washOf(R.y, f0 + 1.0, y + wob);
  bool first = wa.x > wb.x;
  vec3 wn = first ? wa : wb; // (the wash that lies here)
  float D = hit ? max(S.y - land.r - wob, y > 0.0 ? wn.x : -1.0) : y > 0.0 ? wn.x : L + mix(w0, w.x, smoothstep(0.0, 1.5, x)) - land.r - wob;
  float cov = clamp(0.5 + D / max(fwidth(D), 1e-5), 0.0, 1.0);
  float under = max(D, 0.0);

  // ---- the light ----
  vec2 duv = (S.xz - uDynRect.xy) / uDynRect.zw, da = abs(duv - 0.5);
  float lit = mix(1.0, texture(uDyn, duv).g, 1.0 - smoothstep(0.45, 0.5, max(da.x, da.y))) * (1.0 - 0.85 * rk.g);
  float sun = uWater2.w, steel = uWater2.z;
  float dayK = smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257);
  float sunLit = mix(1.0, smoothstep(0.35, 0.95, lit), sun) * mix(0.7, 1.0, sun);
  float light = mix(0.64, 1.0, sun * lit) * mix(0.35, 1.0, dayK);

  // ---- the surface ----
  float slick = smoothstep(0.38, 0.72, wNoise(S.xz * vec2(0.11, 0.16) - uWindDir * uTime * 0.12 + 7.0));
  float rf = (1.0 - smoothstep(14.0, 32.0, ts)) * uDrops.x * (1.0 - smoothstep(0.025, 0.05, fw)) * smoothstep(0.0, 0.02, under);
  float thin = smoothstep(0.0, 0.12, under); // (a film over the sand lies smooth)
  float amp = uWater.y * (0.3 + uWater2.x) * (0.45 + 1.1 * slick) * mix(1.0, 0.35, smoothstep(5.0, 28.0, ts)) * mix(1.0, 0.45, smoothstep(0.01, 0.04, fw)) * 0.45 * mix(0.25, 1.0, thin);
  vec3 n = waterNormal(S.xz, amp);
  vec4 dr = uRain.z > 0.0 && rf > 0.0 ? dropRings(S.xz, min(uRain.z * 0.8, 0.95), fw) : vec4(0.0);
  n = normalize(n - vec3(dr.x, 0.0, dr.y) * 0.45 * rf);
  vec3 wv = waveAt(S.xz) * smoothstep(0.0, 0.03, under);
  n = normalize(n - vec3(wv.x, 0.0, wv.y) * uWaveK2.x);
  if (rd < 0.5) {
    float rr = (0.05 + 0.05 * min(uWater2.x, 1.5)) * exp(-max(rd, 0.0) * 6.5) * smoothstep(0.3, 0.6, wNoiseT(S.xz * 2.6 + 3.0, uTime * 0.45)) * (1.0 - smoothstep(0.02, 0.045, fw));
    n = normalize(n + vec3(away.x, 0.0, away.y) * rr * cos(rd * 58.0 - uTime * 5.0));
  }
  // the waves' own faces: up which way the water rises, out to sea
  const float WE = 0.05;
  float rise = x > -0.2 && sea > 0.0 ? (swell(x + WE).x - w.x) / WE * smoothstep(0.0, 1.5, x) : 0.0;
  rise = clamp(rise, -1.2, 1.2);
  n = normalize(n + vec3(sh.b, 0.0, sh.a) * rise);
  // the broad ripples, for the blotches of light they lay on it (patchH, as on still water)
  float pS = uClear.y * (1.0 - 0.45 * min(uRain.z, 1.0)) * mix(0.45, 1.0, smoothstep(0.06, 0.35, uKey.y)), pK = 1.0 - smoothstep(0.03, 0.08, fw), ph = 0.5;
  vec2 pg = vec2(0.0);
  if (pS > 0.0 && pK > 0.0 && under > 0.02) {
    const float PE = 0.03;
    float tk = 0.5 + 0.9 * uWater2.x;
    int n3 = textureSize(uShore, 0).x > 0 ? 3 : 0;
    for (int i = 0; i < n3; i++) {
      vec2 d = i == 0 ? vec2(0.0) : i == 1 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      float h = patchH(S.xz + d * PE, tk);
      if (i == 0) ph = h;
      pg += d * (h - ph) / PE * thin;
    }
  }
  n = normalize(n + vec3(-pg.x, 0.0, -pg.y) * 0.09 * pK * min(pS, 1.5));
  float dY = -v.y - reflect(v, n).y, aa = 0.012 + fw * 2.5;
  float p1 = smoothstep(0.05 - aa, 0.05 + aa, dY), pLow = 1.0 - smoothstep(-0.09 - aa, -0.09 + aa, dY);

  // ---- foam ----
  // What a crest leaves as it goes by: white where it broke, then its web, thinning; and the white water that tumbles down the face of
  // the next one coming. Each wave's keeps to its own part of the web, so one is drawn over the other's as it comes through
  float foam = 0.0, solid = 0.0, shF = 0.0, shS = 0.0; // (shF, shS: how the web shades the bed)
  vec4 wNow = vec4(0.0), wBy = vec4(0.0), wOut = vec4(0.0), wRock = vec4(0.0), wSand = vec4(0.0), wBed = vec4(0.0); // (the webs there are here: xy where in it, z how far closed, w how much of it is seen)
  float k = floor(w.y), f = w.y - k, len = uSurf.y * sqrt(max(x, 0.0) + 1.0) / RUN, FK = uSurf2.y * sea;
  // (carried in to the shore and out again with the wash, less the farther out it is)
  vec2 sway = sh.ba * clamp(max(washRise(uSurf.w, f0), washRise(uSurf.w, f0 + 1.0)) / ${glNum(BEACH.SLOPE)}, -0.3, 1.8) * 0.75;
  vec2 qf = S.xz - sway * exp(-max(x, 0.0) / 4.0);
  float ragged = tnoise(vec2(s * 1.9 + k * 3.7, k * 1.3)) * 0.6 + tnoise(vec2(s * 5.3 + 2.0, k * 2.1)) * 0.4;
  gFine = mix(0.5, dot(textureLod(uFroth, TURN * vec3(qf.x, 0.012 * uTime, qf.y) / FROTH, 0.0).rgb, vec3(0.25, 0.45, 0.3)), smoothstep(0.05, 0.02, fl));
  if (FK > 0.0) {
    if (y < 0.015) {
      float past = f * len, toGo = (1.0 - f) * len, spent = 2.2 + 3.0 * uSurf2.z; // (spent: s it lasts)
      float heap = 0.6 + 0.85 * smoothstep(0.25, 0.7, tnoise(vec2(s * 0.85 + k * 5.1, k * 0.7 + 3.0)));
      float now = w.z * (heap * exp(-past / (0.16 + 0.5 * ragged)) + (0.62 + 0.2 * uSurf2.z) * exp(-f * uSurf.y / spent));
      float next = w.w * mix(0.75, 1.0, ragged) * clamp(1.5 - toGo / (0.07 + 0.55 * uSurf.z * (0.35 + 1.3 * ragged)), 0.0, 1.3);
      float old = stands(x, sizeOf(k - 1.0)).y * (0.62 + 0.2 * uSurf2.z) * exp(-(f + 1.0) * uSurf.y / spent);
      float out0 = smoothstep(0.015, -0.055, y); // (where the beach is nearly level it goes over into the wash's, with no line between)
      wNow = vec4(qf + shifted(k), now * FK, out0);
      wBy = vec4(qf + shifted(next > old ? k + 1.0 : k - 1.0), max(next, old) * FK, out0);
      solid = clamp(max(now, next) - 0.75, 0.0, 1.0) * out0;
      // (its shadow on the bed, off to the side away from the sun: it floats, over water one can see into)
      shS = sun * lit * dayK * smoothstep(0.015, 0.07, under) * exp(-under * 2.4);
      wBed = vec4(qf + shifted(now > old ? k : k - 1.0) + uSunDir.xz / max(uSunDir.y, 0.35) * (min(under, 0.4) + 0.03), shS > 0.02 ? max(now, old) * FK * out0 : 0.0, 1.0);
      // and out past where they break, threads of it adrift in patches
      float adrift = smoothstep(0.52, 0.8, wNoise(S.xz * 0.16 + vec2(uTime * 0.012, 4.0))) * (0.1 + 0.16 * uSurf2.z) * smoothstep(1.0, 4.0, x);
      wOut = vec4(S.xz + vec2(uTime * 0.03, uTime * 0.05) + 1.7, adrift * FK, 0.6 * out0);
    }
    // round a boulder: each wave breaks on it as it comes by, highest on the side it comes to, and its white draws off
    if (rd < 0.58) {
      float g = f < 0.86 ? f : f - 1.0, size = clamp(uSurf.z * sizeOf(g < 0.0 ? k + 1.0 : k) * 9.0, 0.15, 1.6) * mix(0.55, 1.0, smoothstep(1.0, -0.6, dot(away, sh.ba)));
      float come = g < 0.0 ? smoothstep(-0.14, 0.0, g) : exp(-g * uSurf.y / (1.3 + 0.6 * uSurf2.z)), wide = 0.04 + (0.13 + 0.36 * come) * size * (0.6 + 0.8 * ragged);
      float ring = clamp(1.4 - max(rd, 0.0) / wide, 0.0, 1.3) * (0.45 + 0.85 * come) * smoothstep(-0.12, 0.05, x);
      wRock = vec4(qf * 1.15 + shifted(k + 5.0), ring * FK, 1.0);
      solid = max(solid, clamp(ring - 0.8, 0.0, 0.6) * come);
    }
    // on the sand: the front of the wash, a thin uneven line; behind it what it carries
    if (y > -0.055 && wn.x > 0.0) {
      float j = first ? i0 : i0 - 1.0, behind = (washRise(first ? R.x : R.y, first ? f0 : f0 + 1.0) - y - wob) / ${glNum(BEACH.SLOPE)};
      float go = first ? smoothstep(UP * 1.5, UP * 0.5, f0) : 0.0; // (running up: its front stands up white)
      float line = clamp(1.6 - behind / ((0.025 + 0.11 * ragged) * mix(0.5, 1.0, go)), 0.0, 1.2) * mix(0.45, 1.0, go);
      float web = 0.95 * exp(-behind / (0.25 + 0.5 * ragged)) * mix(0.55, 1.0, go) + 0.42 * exp(-max(wn.y, 0.0) / 1.7);
      float here = smoothstep(-0.055, 0.005, y);
      wSand = vec4(qf + shifted(j), max(line, web) * FK, here);
      solid = max(solid, here * clamp(line - 0.7, 0.0, 0.5));
    }
    // (one web a turn, so the compiler pastes it in once)
    int n6 = textureSize(uShore, 0).x > 0 ? 6 : 0;
    for (int i = 0; i < n6; i++) {
      vec4 a = i == 0 ? wNow : i == 1 ? wBy : i == 2 ? wOut : i == 3 ? wRock : i == 4 ? wSand : wBed;
      if (a.z < 0.03) continue;
      float c = a.w * webbed(a.xy, a.z, gx, gy);
      if (i < 5) foam = max(foam, c);
      else shF = c;
    }
  }
  foam *= smoothstep(0.0, 0.004, under) * cov;

  // ---- what lies under it ----
  float path = hit ? clamp(T - tw, 0.0, 20.0) : under / max(-v.y, 0.15);
  vec2 uvB = vUv;
  if (under > 0.01) {
    vec4 cb = uViewProj * vec4(P + vec3(n.x, 0.0, n.z) * min(under, 0.5) * 0.4, 1.0);
    vec2 u2 = cb.xy / cb.w * 0.5 + 0.5;
    vec4 q2 = uInvProj * vec4(u2 * 2.0 - 1.0, 1.0, 1.0);
    vec3 d2 = normalize(q2.xyz / q2.w);
    if ((uCamPos + normalize(mat3(uCamWorld) * d2) * viewDepth(u2) / max(-d2.z, 1e-4)).y < L - 0.005) uvB = u2;
  }
  vec4 bed4 = texture(uScene, uvB);
  vec3 bedc = part && bed4.a > 0.02 ? behind : bed4.rgb;
  bedc *= 1.0 - vec3(0.2, 0.16, 0.11) * shS * shF;
  float cK = uClear.x * dayK * sun * lit * (1.0 - steel) * smoothstep(0.02, 0.1, under) * exp(-under * 2.2) * smoothstep(0.03, 0.2, uSunDir.y) * uKey.x;
  if (cK > 0.01) {
    float ca = caustics((uCamPos + v * T).xz * 0.7, fw) * cK;
    bedc += bedc * ca * 0.4 + mix(uRayCol, vec3(1.0), 0.5) * ca * 0.03;
  }
  // Its colour, by how deep it stands: pale aqua over the sand, turquoise, then blue. Soft patches a shade deeper and greener lie on it,
  // as weed and the banks between them lie on the bed
  float weed = smoothstep(0.5, 0.78, wNoise(S.xz * vec2(0.2, 0.27) + 3.3) * 0.68 + wNoise(S.xz * 0.61 + 9.1) * 0.32) * smoothstep(0.12, 0.4, under);
  float tone = 0.1 + 0.78 * exp(-under * 1.45);
  tone += clamp(rise, -0.3, 0.75) * 0.2 * smoothstep(0.03, 0.12, uSurf.z); // (a face held up against the light glows, and a wave's back lies darker)
  vec3 scat = ramp(tone - 0.11 * weed) * mix(vec3(1.0), vec3(0.88, 1.02, 0.94), weed);
  float bodyL = mix(0.3, 1.0, sunLit);
  vec3 trans = exp(-mix(under, path, 0.4) * uWater.x * mix(0.55, 1.0, smoothstep(0.02, 0.3, under)) * (1.0 + 0.8 * weed) * vec3(1.9, 0.85, 0.75));
  float tA = dot(trans, vec3(0.3333));
  vec3 col = bedc * trans + scat * bodyL * (1.0 - tA);

  // ---- what it mirrors ----
  vec3 r = reflect(v, n);
  r.y = max(r.y, 0.03);
  r = normalize(r);
  vec3 sky = mix(mix(uBg, ramp(0.88), 0.4), uSky, smoothstep(0.04, 0.6, r.y));
  sky = skyTurn(sky, normalize(vec3(r.x, r.y * 0.5, r.z)));
  vec3 rw = reflect(v, normalize(vec3(n.x * 0.35, 1.0, n.z * 0.35)));
  rw.y = max(rw.y, 0.03);
  float cl = skyWisps(rw, uWindDir, uTime) * uSkyK.z * (1.0 - smoothstep(0.02, 0.07, length(fwidth(rw.xz / (rw.y + 0.22) * 1.5))));
  sky = mix(sky, mix(wispCol(sky, r), ramp(0.97), 0.35), min(cl, 1.0));
  vec4 rc = reflSmear(reflUv(S + r * 1.4) + pg * 0.003 * uClear.w * pK, 3.0 + 30.0 * amp);
  rc.rgb *= 1.0 - vec3(0.5, 0.36, 0.3) * smoothstep(0.3, 0.75, dot(rc.rgb, vec3(0.3, 0.6, 0.1)) / max(rc.a, 0.05));
  vec3 refl = sky * (1.0 - rc.a) + rc.rgb;
  float cosT = clamp(dot(-v, n), 0.0, 1.0), F = mix(uWater.z, uWater.w, pow(1.0 - cosT, 4.0));
  F = mix(F, min(1.0, F * 1.5 + 0.12), rc.a * uReflK.x);
  float sunward = 0.5 + 0.5 * dot(normalize(r.xz + vec2(1e-5)), normalize(uSkySun.xz + vec2(1e-5)));
  F = min(1.0, F + 0.08 * mix(0.35, 1.0, smoothstep(0.4, 0.8, 1.0 + v.y)) * min(uSkyK.x, 1.5) * sunward * sunward * sunward * (1.0 - smoothstep(0.1, 0.4, uSkySun.y)) * (1.0 - rc.a) * smoothstep(0.0, 0.06, under));
  float gz = mix(0.3, 1.0, smoothstep(0.3, 0.75, 1.0 + v.y)), pU = min(pS, 1.0) * smoothstep(0.02, 0.2, under);
  float Fp = mix(F, mix(F * mix(1.0, 0.6, gz), min(1.0, F + 0.17 * gz), p1), pU);
  vec3 reflP = mix(refl, mix(refl, ramp(0.8), 0.72), p1 * gz * sunLit * (1.0 - rc.a) * pU);
  // (a film as thin as the wash's front is the mirror the wet sand is: below)
  col = mix(col, reflP, mix(mix(0.12, 0.8, pow(1.0 - clamp(-v.y, 0.0, 1.0), 3.0)), clamp(Fp, 0.0, 1.0), smoothstep(0.0, 0.03, under)));
  col *= 1.0 - 0.5 * exp(-max(rd, 0.0) / 0.045);
  col *= 1.0 - 0.07 * pLow * pU;
  // the sun in it, and its path, or the moon's
  float spec = pow(max(dot(r, uSunDir), 0.0), 230.0) * smoothstep(0.02, 0.1, under);
  col = mix(col, mix(uRayCol, vec3(1.0), 0.6), smoothstep(0.35, 0.95, spec) * 0.4 * sun * lit * dayK * uKey.x * (1.0 - rc.a));
  vec3 hv = normalize(uSunDir - v);
  vec2 need = hv.xz / max(hv.y, 0.05), off = need - n.xz / max(n.y, 0.2) * 1.8;
  float sg = 0.11 + 0.05 * min(uWater2.x, 1.5) + 0.04 * min(uRain.z, 1.0);
  float wash = exp(-dot(need, need) / (2.5 * sg * sg)), face = exp(-dot(off, off) / (2.0 * sg * sg)), lowL = max(1.0 - smoothstep(0.12, 0.42, uSunDir.y), uReflK.w);
  float glade = (0.38 * wash + 0.24 * smoothstep(0.55 - aa * 2.0, 0.7 + aa * 2.0, face)) * lowL;
  col = mix(col, uSkyC.rgb, min(glade * uReflK.z * mix(1.0, 0.5, uReflK.w), 0.9) * sun * lit * uKey.x * (1.0 - rc.a) * smoothstep(0.0, 0.05, under));

  // ---- rain, the cursor's wake, and the foam over it all ----
  vec3 crest = mix(sky, ramp(0.97), 0.4);
  col = mix(col, crest, min(dr.z * 0.35, 0.5) * rf);
  col = mix(col, mix(ramp(0.98), vec3(1.0), 0.3 * dayK), min(dr.w, 1.0) * mix(0.5, 0.8, dayK) * rf);
  col = mix(col, crest, clamp(length(wv.xy) * uWaveK2.y * 0.5, 0.0, 0.4));
  // (off-white in the sun, the sky's blue in its shade and where it lies thin)
  // (and in the shade of the wave itself, on the face it turns from the sun)
  // (by night the palest of the water's own tones, as moonlight has it)
  vec3 white = mix(ramp(0.99), vec3(1.0), 0.72 * dayK) * mix(0.8, 1.0, sun * lit) * mix(vec3(0.95, 0.99, 1.04), vec3(1.0), sun);
  float thick = clamp(solid * 2.0, 0.0, 1.0), nl = dot(normalize(vec3(sh.b * rise, 1.0, sh.a * rise)), uSunDir) / max(uSunDir.y, 0.15);
  float turned = (1.0 - smoothstep(0.45, 1.0, nl + 0.25 * (ragged - 0.5))) * sun * uKey.x;
  col = mix(col, white * mix(mix(vec3(0.9, 0.95, 1.0), vec3(0.975, 0.99, 1.0), thick), vec3(0.7, 0.81, 0.93), turned), foam * mix(0.8, 0.96, thick));
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, vec3(l) * vec3(0.96, 1.0, 1.04), steel * 0.4 * smoothstep(0.0, 0.1, under));

  // ---- the sand it has just drawn off ----
  if (cov < 1.0) {
    vec3 bare = behind;
    float gone = max(wa.z, 0.0), gb = max(wb.z, 0.0);
    // (s since the last wash that reached here drew off: a mirror at first, dull within a few seconds as it drains)
    float since = wa.y > 0.0 ? gone : wb.y > 0.0 ? gb : 99.0;
    float shine = exp(-since / 1.9) * sea * step(y - 0.002, max(R.x, R.y));
    if (shine > 0.01) {
      vec3 rs = vec3(v.x, -v.y, v.z);
      vec3 ss = skyTurn(mix(mix(uBg, ramp(0.88), 0.25), uSky, smoothstep(0.04, 0.6, rs.y)), normalize(vec3(rs.x, rs.y * 0.5, rs.z)));
      vec4 rg = reflSmear(reflUv(P + rs * 1.4), 9.0);
      rg.rgb *= 1.0 - vec3(0.4, 0.3, 0.25) * smoothstep(0.3, 0.75, dot(rg.rgb, vec3(0.3, 0.6, 0.1)) / max(rg.a, 0.05));
      float Fs = mix(0.12, 0.8, pow(1.0 - clamp(-v.y, 0.0, 1.0), 3.0));
      bare = mix(bare, ss * (1.0 - rg.a) + rg.rgb, Fs * shine);
    }
    col = mix(bare, col, cov);
  }
  float dist = hit ? tw : T, fog = 1.0 - exp(-max(dist - uLight2.w, 0.0) * uLight2.z);
  col = cov > 0.0 ? mix(col, mix(col, uBg, max(fog, edge)), cov) : col;
  if (part) col = max(sc.rgb + (1.0 - sc.a) * (col - behind), 0.0);
  o = vec4(marshAir(col, v, dist), 1.0);
}
`

// White water with a body to it, for the two below: each ray is walked through what within() tells of (how far inside it a place in the world is, m;
// - outside), so its heaps hide one another, and what the sun reaches is told from what it doesn't
const LATHER = FROTHY + /* glsl */ `
float gN, gY; // how full the froth is where within() last looked, and how high over what it stands on
float within(vec3 at);
float lClear, lFirst; // how much still shows through it, and how far along the ray it begins (m; - nowhere)
vec2 lSum;            // the light on what is seen of it: x the sun's, y the sky's
float lEnd, lSoft;    // how far along the ray something solid stands, and over how much before that it thins out (m), so it isn't cut off there
// along v from ta to tb, by steps of fine (m) in it and of far at most outside; dense: how soon it hides what is behind it; high: how high it stands (m)
void walk(vec3 v, float ta, float tb, float fine, float far, float dense, float high) {
  lClear = 1.0; lFirst = -1.0; lSum = vec2(0.0);
  float t = ta, tp = ta, dp = -1.0, yp = 1.0, d0 = 0.0, y0 = 0.0, d1 = 0.0, w = 0.0, full = 0.0;
  // (one look at it a turn, so the compiler pastes it in once: on along the ray, look 0; and where that is in it, a little and farther toward the sun, 1 and 2)
  int look = 0, nw = textureSize(uTerrain, 0).x > 0 ? 64 : 0;
  for (int i = 0; i < nw; i++) {
    float d = within(uCamPos + v * t + uSunDir * (look == 0 ? 0.0 : look == 1 ? 0.035 : 0.1));
    if (look == 1) { d1 = d; look = 2; continue; }
    if (look == 0) {
      y0 = gY;
      if (i == 0) dp = min(d, -1e-4);
      // (where it comes into it, it begins again from there, so its steps are counted from the froth's own face and leave no lines on it)
      if (d > 0.0 && dp < 0.0 && y0 > 0.0) { float k = dp / (dp - d); tp = mix(tp, t, k); yp = mix(yp, y0, k); dp = 0.0; t = min(tp + fine, tb); continue; }
      // (it ends at the water, or at the sand)
      if (y0 < 0.0) { float k = clamp(yp / max(yp - y0, 1e-5), 0.0, 1.0); t = mix(tp, t, k); d = mix(dp, d, k); }
      d0 = d;
      float in0 = (t - tp) * 0.5 * (d > 0.0 ? (dp > 0.0 ? d + dp : d * d / (d - dp)) : dp > 0.0 ? dp * dp / (dp - d) : 0.0);
      if (in0 > 0.0) { w = lClear * (1.0 - exp(-dense * in0 * clamp((lEnd - tp) / lSoft, 0.0, 1.0))); full = gN; look = 1; if (lFirst < 0.0) lFirst = t; continue; }
    } else {
      lSum += w * vec2(smoothstep(-0.25, 1.05, (d0 - d1) / 0.035) * (1.0 - 0.55 * smoothstep(-0.02, 0.05, d)), smoothstep(0.0, 0.9, y0 / high) * 0.6 + 0.4 * smoothstep(0.25, 0.75, full));
      lClear -= w;
      look = 0;
    }
    if (t >= tb || y0 < 0.0 || lClear < 0.02) break;
    tp = t; dp = d0; yp = y0;
    t = min(t + (d0 > 0.0 ? fine : clamp(-0.7 * d0, 0.7 * fine, far)), tb);
  }
  if (lClear < 1.0) lSum /= 1.0 - lClear;
}
// its white in that light, over the ground at xz: warm of the sun on top, the sky's blue in its shade; under cloud the whole sky lights it, paler, greyer,
// brightest on top; by night the palest of the water's own tones. And the air before it
vec3 latherCol(vec2 xz, vec3 v) {
  float day = smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257), sun = uWater2.w, dull = 1.0 - sun, lit = textureLod(uDyn, clamp((xz - uDynRect.xy) / uDynRect.zw, 0.0, 1.0), 0.0).g * sun * day;
  vec3 white = mix(ramp(0.99), vec3(1.0), 0.72 * day) * mix(vec3(0.95, 0.99, 1.04), vec3(1.0), sun);
  vec3 c = white * mix(mix(vec3(0.74, 0.85, 0.94), vec3(0.74, 0.81, 0.85), dull) * mix(0.84, 1.08, lSum.y), mix(vec3(0.985, 0.995, 1.0), vec3(0.94, 0.965, 0.97), dull), max(lSum.x * lit, (0.9 * dull * day + 0.6 * (1.0 - day)) * mix(lSum.y, lSum.x, 0.45)));
  float fog = 1.0 - exp(-max(lFirst - uLight2.w, 0.0) * uLight2.z);
  return marshAir(mix(c, uBg, max(fog, smoothstep(0.9, 1.0, length(xz - uGroundOrigin) / uGroundR))), v, lFirst);
}
`
// The white water of the Beach's breaking waves: a bank of froth that stands on a crest and tumbles on ahead of it, and runs on up the sand as
// the front of its wash, till it has thinned away; against a boulder it piles up. Laid over the sea once that is drawn (a shader of its own: the two
// compile side by side)
export const bankFrag = WATER + SURF + SWELL + LATHER + /* glsl */ `
float bX;   // where the line its front goes along lies (m out; - up the sand)
float bHi;  // how high it stands on the water (m)
float bF, bK; // how far it reaches ahead of that line, and behind (m)
float bW, bOn; // how high the wave under it stands, how far it has broken
vec3 bAt;   // (each wave's its own part of the block)
vec2 bM, bTo; // (a place on the ground near there, and the way the wave goes there)
vec2 bE0, bE1; float bE; // which way "along the shore" runs there: the nearest two of a few set ways (0.7 rad apart, so the froth is nowhere pulled aslant by much), and how much of the second
float bPh, bG; // how far ahead of the line that place is (m), and how high the land lies there over the still water
// where the line is along which the wave that is lag waves behind the one now at the sea's edge has its front: m out, or - up the sand, by its R
float frontAt(float lag, float R) {
  float q = 1.0 + lag * uSurf.y / (2.0 * RUN);
  return lag > 0.0 ? q * q - 1.0 : -max(washRise(R, -lag), 0.0) / ${glNum(BEACH.SLOPE)};
}
// (tongues of it run ahead here, hang back there, and change)
float tongue(float s) { return 1.7 * tnoise(vec2(s * 2.3, uTime * 0.5) + bAt.xy * 9.0) + 0.8 * tnoise(vec2(s * 6.1, uTime * 0.9) + bAt.yz * 9.0); }
float tongues(vec2 xz) {
  xz *= mix(1.0, 0.6, smoothstep(0.15, 0.32, uSurf.z)); // (a high wave's are broad, and no longer than they are broad)
  return bHi / (1.0 + 5.0 * max(bHi - 0.08, 0.0)) * (mix(bE < 1.0 ? tongue(dot(bE0, xz)) : 0.0, bE > 0.0 ? tongue(dot(bE1, xz)) : 0.0, bE) - 1.25);
}
float within(vec3 at) {
  float on = dot(bTo, at.xz - bM), ph = bPh + on, h = at.y - uMarsh.y, g = bG + ${glNum(BEACH.SLOPE)} * on;
  float w = ph > 0.0 ? ph / mix(0.5, 0.2, bOn) : ph;
  w = 1.0 / (1.0 + w * w);
  float y = h - max(bW * w * w, g), p = ph + tongues(at.xz), u = p > 0.0 ? p / bF : p / bK;
  float top = p > 0.0 ? sqrt(max(1.0 - u * u, 0.0)) : smoothstep(-2.3, -1.5, u) / (1.0 + u * u);
  // (its front rolls on with the wave and down; what is behind is left where it was)
  float left = smoothstep(-0.3, -1.0, u), size = FROTH * mix(1.0, 1.5, smoothstep(0.15, 0.32, uSurf.z)); // (a storm's heaps are bigger)
  vec3 n = vec3(0.0);
  vec2 roll = vec2(ph - 0.3 * uTime, y + 0.2 * uTime);
  if (left > 0.0) n += left * textureLod(uFroth, TURN * vec3(at.xz, y) / size + bAt, 0.0).rgb;
  if (left < 1.0 && bE < 1.0) n += (1.0 - left) * (1.0 - bE) * textureLod(uFroth, TURN * vec3(dot(bE0, at.xz), roll) / size + bAt, 0.0).rgb;
  if (left < 1.0 && bE > 0.0) n += (1.0 - left) * bE * textureLod(uFroth, TURN * vec3(dot(bE1, at.xz), roll) / size + bAt, 0.0).rgb;
  gN = dot(n, mix(mix(vec3(0.3, 0.42, 0.28), vec3(0.7, 0.24, 0.06), smoothstep(0.015, 0.08, bHi)), vec3(0.48, 0.34, 0.18), smoothstep(0.12, 0.3, bHi))); // (a low one is finer, and a storm's more broken)
  gY = y;
  float up = bHi * top * (1.35 * gN - 0.1 - 0.45 * left) - 0.003;
  // (as a wave begins to break it hangs over its face, a lip with the dark water under it, and has tumbled down that by the time it is all white)
  float hang = 0.75 * bW * (1.0 - smoothstep(0.35, 1.0, bOn)) * smoothstep(0.05, 0.9, u);
  return min(min(up - y + 0.9 * max(bHi - 0.1, 0.0) * (gN - 0.62), 2.0 * up), hang > 0.002 ? 1.5 * (y - hang * (0.7 + 0.6 * gN)) : 1.0); // (none where it has no height)
}
void main() {
  vec4 q = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(q.xyz / q.w), v = normalize(mat3(uCamWorld) * dv);
  if (v.y > -1e-3) discard;
  float L = uMarsh.y, T = viewDepth(vUv) / max(-dv.z, 1e-4), Tn = T, ca = texture(uScene, vUv).a;
  // (what covers a pixel only in part, a blade's edge, is laid over what is behind it: seaFrag)
  if (ca > 0.02 && ca < 0.98) {
    vec2 px = 1.0 / vec2(textureSize(uDepth, 0));
    int n8 = textureSize(uShore, 0).x > 0 ? 9 : 0;
    for (int i = 0; i < n8; i++) {
      float t = (uClip.x * uClip.y) / (uClip.y - textureLod(uDepth, vUv + vec2(float(i % 3 - 1), float(i / 3 - 1)) * px, 0.0).r * (uClip.y - uClip.x)) / max(-dv.z, 1e-4);
      T = max(T, t); Tn = min(Tn, t);
    }
  } else ca = 0.0;
  // the wave nearest to where the ray comes by it, up at the height of the waves
  vec2 M = (uCamPos + v * min((L + 0.8 * uSurf.z - uCamPos.y) / v.y, T)).xz;
  vec4 sm = shoreAt(M);
  float sea = seaward(sm), x = sm.x - uSurf2.x, lead = surfPhase(x, M.x) - surfLag(x), bn = floor(lead + surfLag(x) + 0.5), bLag = bn - lead;
  if (sea < 0.01) discard;
  float bZ = surfSize(bn, M.x) * sea;
  gB = 0.7 + 0.6 * tnoise(vec2(M.x * 0.7 + 11.0, lead * 0.31));
  bX = frontAt(bLag, uSurf.w * bZ);
  vec2 st = stands(max(bX, 0.0), bZ);
  bW = st.x; bOn = st.y;
  // (against a boulder it breaks, wherever that stands, and piles up on the side it comes to)
  float rd = uRockRect.z > 0.0 ? 0.6 - textureLod(uRock, (M - uRockRect.xy) / uRockRect.zw, 0.0).r : 1.0, pile = 0.0;
  if (rd < 0.55) {
    vec2 away = vec2(0.0);
    int nr = textureSize(uRock, 0).x > 0 ? 4 : 0;
    for (int i = 0; i < nr; i++) {
      vec2 a = (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
      away -= a * textureLod(uRock, (M + a * 0.05 - uRockRect.xy) / uRockRect.zw, 0.0).r;
    }
    pile = smoothstep(0.55, 0.05, rd) * smoothstep(0.7, -0.6, dot(away / max(length(away), 1e-5), sm.ba));
    bOn = max(bOn, 0.9 * pile);
  }
  bHi = 0.85 * uSurf.z * bZ * bOn * (1.0 + 0.9 * pile * smoothstep(0.3, 0.12, uSurf.z)) * min(uSurf2.y, 1.3) * (bLag > 0.0 ? mix(0.45, 1.0, smoothstep(0.0, 1.4, bX)) : 0.45 * pow(max(1.0 + bLag / UP, 0.0), 0.8));
  bHi *= 0.6 + 0.75 * smoothstep(0.15, 0.85, tnoise(vec2(M.x * 0.9 + bn * 7.3, uTime * 0.2)));
  if (bHi < 0.004) discard;
  bF = 0.05 + 0.9 * bHi;
  bK = min(0.12 + 1.9 * bHi, 0.75);
  bAt = vec3(wHash(vec2(bn, 1.7)), wHash(vec2(bn, 5.3)), wHash(vec2(bn, 8.9)));
  // (its line doesn't run quite along the shore, some of it is always ahead: so which way is square to it, from how far ahead of it two places close by are)
  vec3 by = vec3(bX - x);
  int n2 = textureSize(uShore, 0).x > 0 ? 3 : 0;
  for (int i = 1; i < n2; i++) {
    vec2 m = M + (i == 1 ? vec2(0.1, 0.0) : vec2(0.0, 0.1));
    float xm = shoreAt(m).x - uSurf2.x;
    by[i] = frontAt(bn - surfPhase(xm, m.x) + surfLag(xm), uSurf.w * bZ) - xm;
  }
  bM = M; bTo = 10.0 * (by.yz - by.x);
  float even = 1.0 / max(length(bTo), 0.4);
  bTo *= even;
  float way = atan(bTo.x, bTo.y) / 0.7;
  bE = smoothstep(0.3, 0.7, way - floor(way));
  way = floor(way) * 0.7;
  bE0 = vec2(cos(way), -sin(way)); bE1 = vec2(cos(way + 0.7), -sin(way + 0.7));
  bG = textureLod(uTerrain, (M - uTerrRect.xy) / uTerrRect.zw, 0.0).r - L + 0.005;
  bPh = even * (bX - mix(x, (0.005 - bG) / ${glNum(BEACH.SLOPE)}, smoothstep(0.7, 0.0, bX))); // (up the sand by how high the land lies, as the wash itself runs)
  // ---- through it ----
  float ta = (L + max(bW, -${glNum(BEACH.SLOPE)} * bX) + 1.35 * bHi + 0.01 - uCamPos.y) / v.y, tb = T, dph = dot(bTo, v.xz), ph0 = bPh + dot(bTo, uCamPos.xz - M), lo = -2.3 * bK - 1.3 * bHi, hi = bF + 1.3 * bHi;
  if (abs(dph) > 1e-3) { vec2 r = (vec2(lo, hi) - ph0) / dph; ta = max(ta, min(r.x, r.y)); tb = min(tb, max(r.x, r.y)); }
  else if (ph0 < lo || ph0 > hi) tb = -1.0;
  lClear = 1.0;
  lEnd = T; lSoft = rd < 0.12 ? 0.1 : 1e-3;
  float fine = mix(0.0068, 0.013, smoothstep(0.5, 1.0, bOn));
  if (ta < tb) walk(v, ta, tb, fine, 3.8 * fine, 2200.0 * clamp(0.06 / bHi, 1.0, 7.0), bHi); // (a low one no less white)
  if (lClear < 1.0 && lFirst < Tn - 0.02) ca = 0.0; // (it stands before that)
  // ---- the shade at its foot: it lies on what is close before it, farther with the sun low behind it ----
  float shade = 0.0;
  if (lClear > 0.05) {
    vec3 at = uCamPos + v * min((L - uCamPos.y) / v.y, T);
    vec4 sh = shoreAt(at.xz);
    float xs = sh.x - uSurf2.x, g = textureLod(uTerrain, (at.xz - uTerrRect.xy) / uTerrRect.zw, 0.0).r - L;
    float fs = frontAt(bn - surfPhase(xs, at.x) + surfLag(xs), uSurf.w * bZ), reach = 0.5 * bF + bHi * clamp(-dot(sh.ba, uSunDir.xz) / max(uSunDir.y, 0.2), 0.0, 1.6) * uWater2.w;
    float p = even * (fs - mix(xs, -g / ${glNum(BEACH.SLOPE)}, smoothstep(0.7, 0.0, fs))) + tongues(at.xz) - 0.7 * bF;
    if (at.y - L < max(g, 0.0) + 0.04) shade = 0.26 * smoothstep(reach + 0.12, -0.05, p) * mix(0.35, 1.0, smoothstep(-0.8 * bF, 0.0, p)) * smoothstep(-0.5 * bF - bK, -0.5 * bF, p) * smoothstep(0.0, 0.11, bHi);
  }
  float a = (1.0 - lClear) * (1.0 - ca);
  vec3 col = a > 0.0 ? latherCol(M, v) : vec3(0.0);
  o = vec4(col * a, 1.0 - (1.0 - a) * (1.0 - shade * (1.0 - ca)));
  if (o.a < 0.003) discard;
}
`

// The splash of a wave against a boulder (createPlumes in splash.js): the white water it throws up that face of it. All of it leaves at once, each
// part as fast as it does, and then only falls; so what is at a place now is what left at the one speed that brings it there, and the whole fan of
// it spreads, stretches into fingers, tears and falls back as it would. Walked through as the waves' white water is
const DRIFT = /* glsl */ `
const float DRIFT = 0.45; // m/s, how fast the wave carries it on over the rock
`
export const plumeVert = DRIFT + /* glsl */ `
in vec4 iP; // the boulder's middle (x, z), its radius, how high the water stands
in vec4 iQ; // the way to the sea from it (x, z), when, how fast its fastest is (m/s)
in vec2 iR; // a number of its own, how far round the boulder it goes (radians to either side)
uniform float uSplashT;
flat out vec4 vP, vQ;
flat out vec3 vR; // iR, and how far through its flight it is
flat out vec3 vLo, vHi; // the box it is in, as its boulder sees it: along the shore, to the sea, up
out vec3 vW;
out vec2 vUv;
void main() {
  float a = uSplashT - iQ.z, T = 2.0 * iQ.w / 9.81;
  vUv = position.xy;
  vP = iP; vQ = vec4(iQ.xy, a, iQ.w); vR = vec3(iR, a / T);
  if (a <= 0.0 || a >= T) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float r = iP.z + (0.12 + 0.17 * iQ.w) * a + 0.2, top = max(iQ.w * a - 4.905 * a * a, 0.0), on = DRIFT * a;
  vLo = vec3(-r * (iR.y > 1.5 ? 1.0 : sin(iR.y)) - 0.1, min(cos(iR.y), 0.0) * r - 0.1 + (iR.y < 1.4 ? iP.z * cos(iR.y) * 0.8 - 0.07 * iQ.w * a : 0.0) - on, -0.04);
  vHi = vec3(-vLo.x, r - on, top + 0.14);
  vec3 q = mix(vLo, vHi, position * 0.5 + 0.5);
  vW = vec3(iP.x, iP.w + q.z, iP.y);
  vW.xz += iQ.xy * q.y + vec2(-iQ.y, iQ.x) * q.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`
export const plumeFrag = WATER + LATHER + DRIFT + /* glsl */ `
flat in vec4 vP, vQ;
flat in vec3 vR, vLo, vHi;
in vec3 vW;
uniform vec4 uGlow; // (the Exotic Beach's light by night: deepFrag)
float within(vec3 at) {
  vec2 h = at.xz - vP.xy + vQ.xy * DRIFT * vQ.z;
  float R = vP.z, a = vQ.z, V = vQ.w, r = length(h), turn = atan(dot(h, vec2(-vQ.y, vQ.x)), dot(h, vQ.xy)), y = at.y - vP.w;
  float up = clamp((y + 4.905 * a * a) / (a * V), 0.0, 1.3); // how fast what is here now left (1: as fast as any)
  // it leaves close to the rock and fans out as it goes, the faster the wider
  float fan = 0.085 * V * up, mid = R * 0.93 + (0.04 + fan) * a, deep = 0.07 + (0.08 + fan) * a, over = (r - mid) / deep;
  // (it opens to the sides as well; and no two parts of it go quite the same way)
  turn = turn / (1.0 + 1.1 * up * a) + 0.55 * a * (tnoise(vec2(up * 4.0 + vR.x * 13.0, turn * 1.7 + over * 0.6)) - 0.5);
  float side = min(abs(turn / vR.y), 1.0);
  // the heaps go with it, drawn out as it flies; and it tears, finer and finer, till only shreds of it come down
  vec3 n = textureLod(uFroth, TURN * vec3(turn * (R + 0.2), r - mid, up * V * 0.24) / (FROTH * max(V / 5.0, 0.8)) + vR.x, 0.0).rgb;
  gN = dot(n, mix(vec3(0.52, 0.34, 0.14), vec3(0.34, 0.38, 0.28), vR.z));
  gY = y + 0.03;
  // the fastest of it here: in fingers, and ever less to the sides
  float fin = 0.62 * tnoise(vec2(turn * 2.2 + vR.x * 17.0, over * 0.9 + vR.x * 5.0)) + 0.38 * tnoise(vec2(turn * 5.3 + vR.x * 31.0, over * 2.1 + vR.x * 9.0));
  float most = (0.46 + 0.7 * fin + 0.5 * (gN - 0.6)) * (1.0 - side * side * (0.6 + 0.4 * side)) * (1.0 - 0.3 * over * over);
  return min(0.8 * (deep - abs(r - mid)), 0.5 * ((most - up) * V * a)) + (0.1 + 0.1 * V * a) * (gN - 0.6) - 0.1 * V * vR.z * sqrt(vR.z) * (0.12 + up * up);
}
void main() {
  vec3 v = normalize(vW - uCamPos);
  // where the ray is in its box, before what stands there
  vec3 c = vec3(vP.x, vP.w, vP.y), from = uCamPos - c;
  vec3 ro = vec3(dot(from.xz, vec2(-vQ.y, vQ.x)), dot(from.xz, vQ.xy), from.y), rd = vec3(dot(v.xz, vec2(-vQ.y, vQ.x)), dot(v.xz, vQ.xy), v.y);
  rd += vec3(lessThan(abs(rd), vec3(1e-4))) * 1e-4;
  vec3 t0 = (vLo - ro) / rd, t1 = (vHi - ro) / rd, tn = min(t0, t1), tf = max(t0, t1);
  vec4 cv = vec4(uCamWorld[2].xyz, 0.0);
  float T = viewDepth(gl_FragCoord.xy / vec2(textureSize(uDepth, 0))) / max(dot(v, -normalize(cv.xyz)), 1e-4);
  float ta = max(max(max(tn.x, tn.y), tn.z), 0.0), tb = min(min(min(tf.x, tf.y), tf.z), T);
  if (ta >= tb) discard;
  lEnd = T; lSoft = 0.13;
  walk(v, ta, tb, 0.0036 * max(vQ.w, 4.0), 0.03 * max(vQ.w, 4.0), mix(1500.0, 200.0, vR.z), 0.85 * vHi.z);
  float a = (1.0 - lClear) * smoothstep(1.0, 0.75, vR.z);
  if (a < 0.003) discard;
  o = vec4((latherCol(vP.xy, v) + uGlow.rgb * uGlow.w * 0.3 * (1.0 - vR.z)) * a, a);
}
`

// ==== the Exotic Beach (P.basalt): its basalt columns, and the deep sea round them ================================================
// The columns are a mesh of their own (basalt.js), and so is how the swell runs in among them; here are the stone's look, what the sea leaves on
// it from one wave to the next, and the sea.

// Its swell (also swellAt() in basalt.js: keep the two in step): two trains of waves, the main one's three and the lesser one's two. Each runs
// round the headland along a way worked out for it
const SWELLS = /* glsl */ `
uniform sampler2D uSwT;  // how much longer that way is here than if nothing stood in it (m: r the main swell's, b the lesser one's), and how much of the swell is left (g, a)
uniform vec3 uSwA[5];    // the main one's waves: crests to a metre (x 2 pi), how far aslant they run, how high they stand (m), where in their beat they are, how fast that goes (rad/s)
uniform vec2 uSwB[5];    // the lesser one's
uniform vec4 uSwK;       // the sea at rest (m), how high the highest crest stands over it (m), how rough it is (0 calm .. 1 a storm), how much foam it leaves
uniform sampler2D uShoreP; // r how high the stone lies, smoothly (m)
const vec2 SW_A = vec2(${glNum(HEADLAND.SWELL[0][0])}, ${glNum(HEADLAND.SWELL[0][1])}), SW_B = vec2(${glNum(HEADLAND.SWELL[1][0])}, ${glNum(HEADLAND.SWELL[1][1])});
void beats(vec2 xz, out vec4 w, out vec3 a, out vec2 b) {
  w = textureLod(uSwT, xz / ${glNum(HEADLAND.PLAN)} + 0.5, 0.0);
  a = uSwA[0] * (dot(xz, SW_A) + w.r + uSwA[1] * dot(xz, vec2(-SW_A.y, SW_A.x))) - uSwA[3];
  b = uSwB[0] * (dot(xz, SW_B) + w.b + uSwB[1] * dot(xz, vec2(-SW_B.y, SW_B.x))) - uSwB[3];
}
// how high the sea stands (m)
float swellAt(vec2 xz) {
  vec4 w; vec3 a; vec2 b;
  beats(xz, w, a, b);
  a += 0.42 * (1.0 - cos(a));
  b += 0.42 * (1.0 - cos(b));
  float y = uSwK.x + w.g * dot(uSwA[2], 2.1 * pow(max(0.5 + 0.5 * cos(a), 1e-4), vec3(1.4)) - 0.9) + w.a * dot(uSwB[2], 2.1 * pow(max(0.5 + 0.5 * cos(b), 1e-4), vec2(1.4)) - 0.9);
  // (it thins out as it runs up over the stone, to nothing at its front: so there it finds its way between the columns)
  float g = textureLod(uShoreP, xz / ${glNum(HEADLAND.PLAN)} + 0.5, 0.0).r;
  return y > g ? g + (y - g) * (1.0 - exp((g - y) / ${glNum(HEADLAND.THIN)})) : y;
}
float headH(vec2 xz) { return textureLod(uShoreP, xz / ${glNum(HEADLAND.PLAN)} + 0.5, 0.0).r; } // how high the stone lies there, smoothly (m)
// xy how far from its place at rest the water here is carried just now, to and fro with each wave (m); z how fast it rises (m/s)
vec3 swayAt(vec2 xz) {
  vec4 w; vec3 a; vec2 b;
  beats(xz, w, a, b);
  vec3 a1 = a + 0.42 * (1.0 - cos(a)), ra = 1.47 * pow(max(0.5 + 0.5 * cos(a1), 1e-4), vec3(0.4)) * sin(a1) * (1.0 + 0.42 * sin(a));
  vec2 b1 = b + 0.42 * (1.0 - cos(b)), rb = 1.47 * pow(max(0.5 + 0.5 * cos(b1), 1e-4), vec2(0.4)) * sin(b1) * (1.0 + 0.42 * sin(b));
  return vec3(-SW_A * w.g * dot(uSwA[2], sin(a)) - SW_B * w.a * dot(uSwB[2], sin(b)), w.g * dot(uSwA[2] * uSwA[4], ra) + w.a * dot(uSwB[2] * uSwB[4], rb));
}
`
// The tops as they are seen from above, and what the sea has left (swashFrag)
const TOPPED = /* glsl */ `
uniform sampler2D uColT;  // r how high (m), g how far in from the column's rim (m), b the column's own number (columnFrag)
uniform vec4 uColTR;
uniform sampler2D uSwash; // r water still on the stone, g how wet that is; and on the sea, b foam, a the air beaten into it, that leaves it milky
uniform vec4 uSwashR;
vec4 topAt(vec2 xz, float lod) { return textureLod(uColT, (xz - uColTR.xy) / uColTR.zw, lod); }
vec4 swashAt(vec2 xz) {
  vec2 uv = (xz - uSwashR.xy) / uSwashR.zw, a = abs(uv - 0.5);
  return textureLod(uSwash, uv, 0.0) * (1.0 - smoothstep(0.46, 0.5, max(a.x, a.y)));
}
`

// What the swell leaves, a step at a time (fields.stepSwash). On the stone: the water that lies on it till it has run off, and how wet it is. On the
// sea: foam, made where rising water comes up against stone that stands over it, where it runs thin and fast over a top, and in a storm where a crest
// breaks; and the air that beats into it there. Those two are kept where the water they are on lies at rest, so they ride to and fro with it
export const swashFrag = LOOPS + SWELLS + TOPPED + /* glsl */ `
uniform sampler2D uPrev;
uniform vec4 uRect;
uniform vec4 uStep;  // how long this step is (s), how long the stone stays wet (s), -, -
uniform vec4 uStirAt; // the cursor's way through the water in it (x, z, x, z)
uniform vec4 uStirK; // how wide (m), how hard it churns it
in vec2 vUv;
out vec4 o;
void main() {
  vec2 xz = uRect.xy + vUv * uRect.zw;
  vec4 was = textureLod(uPrev, vUv, 0.0);
  float dt = uStep.x;
  // ---- the stone here ----
  vec4 top = topAt(xz, 0.0);
  float over = swellAt(xz) - top.r;
  // (it runs off the rim at once, and stands a while in the hollow of a top, longer in one than in another)
  float film = max(smoothstep(-0.01, 0.02, over), was.r * exp(-dt / mix(0.45, mix(1.6, 7.0, top.b * top.b), smoothstep(0.02, 0.22, top.g))));
  float wet = max(smoothstep(-0.05 - 0.22 * uSwK.z, 0.0, over), was.g - dt / uStep.y);
  // ---- the water that rests here ----
  vec3 sw = swayAt(xz);
  vec2 p = xz + sw.xy;
  float y = swellAt(p), deep = y - topAt(p, 0.0).r, there = smoothstep(0.0, 0.03, deep), wall = 0.0, round = 0.0;
  int n = LOOP_N(uPrev, 8);
  for (int i = 0; i < n; i++) {
    float a = 0.785398 * float(i) + 0.3;
    vec2 d = vec2(cos(a), sin(a));
    wall += smoothstep(0.0, 0.14, topAt(p + d * ((i & 1) > 0 ? 0.34 : 0.16), 1.5).r - y) * ((i & 1) > 0 ? 0.6 : 1.0);
    round += 0.125 * textureLod(uPrev, vUv + d * 0.13 / uRect.zw, 0.0).a;
  }
  wall = min(wall * 0.36, 1.0);
  float make = wall * (0.1 + 2.8 * max(sw.z, 0.0) + 0.9 * max(-sw.z, 0.0));
  make += (1.0 - smoothstep(0.05, 0.2, deep)) * 2.0 * abs(sw.z);
  make += 5.0 * smoothstep(0.42, 1.0, uSwK.z) * smoothstep( // (only a rough sea breaks out there)
    0.68 - 0.24 * uSwK.z, 0.95 - 0.15 * uSwK.z, (y - uSwK.x) / max(uSwK.y, 0.05));
  if (uStirK.y > 0.0) {
    vec2 ab = uStirAt.zw - uStirAt.xy, q = p - uStirAt.xy;
    float d = length(q - ab * clamp(dot(q, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0));
    make += uStirK.y * (1.0 - smoothstep(0.35, 1.0, d / uStirK.x));
  }
  make *= there * uSwK.w;
  float foam = was.b * exp(-dt / (mix(1.0, 3.5, smoothstep(0.05, 0.6, deep)) * (1.0 + 0.7 * uSwK.z) * mix(0.3, 1.0, there)));
  foam += (1.0 - foam) * (1.0 - exp(-make * dt));
  float milk = mix(was.a, round, 1.0 - exp(-1.6 * dt)) * exp(-dt / 7.0);
  milk += (1.0 - milk) * (1.0 - exp(-0.55 * make * dt));
  o = vec4(film, wet, foam, milk);
}
`

export const stoneVert = /* glsl */ `
in vec4 aCol;
in vec2 aRim;
out vec3 vWP;
out vec3 vN;
out vec2 vRim;
flat out vec4 vCol;
void main() {
  vWP = position;
  vN = normal;
  vRim = aRim;
  vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`
// The stone, in the painted look of everything else: one tone to a column, a little off its neighbours', broken by soft patches. Charcoal where it stands
// dry; pale and salt-worn where the waves reach it; bright with weed where it lies under water, darker the deeper
export const stoneFrag = FIELDS + SWELLS + TOPPED + /* glsl */ `
uniform sampler2D uLut;
uniform vec3 uBg;
uniform vec4 uShade;
uniform float uStoneRow, uTime;
uniform vec2 uGroundOrigin;
uniform float uGroundR;
uniform vec4 uGlow; // the light the sea and its weed give off by night, and how much
uniform vec3 uSkyUp; // the colour of the sky high up
in vec3 vWP;
in vec3 vN;
in vec2 vRim;  // x how far in from the rim, on a top, or down from it, on a side (m); y 1 on a side
flat in vec4 vCol; // the column: its middle, how high it stands, a number of its own
out vec4 o;
vec3 rampAt(float t, float row) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), lutY(row)), 0.0).rgb; }
// how much of the sun's light gets to p, past the columns that stand toward it
float sunOn(vec3 p) {
  vec2 d = normalize(uSunDir.xz + vec2(1e-5));
  float rise = max(uSunDir.y / max(length(uSunDir.xz), 1e-3), 0.14), far = min(1.7 / rise, 5.0), s = 1.0;
  int n = LOOP_N(uColT, 9);
  for (int i = 0; i < n; i++) {
    float f = (float(i) + 0.5) / 9.0, t = 0.03 + far * f * f;
    s = min(s, 1.0 - smoothstep(-0.01, 0.02 + 0.1 * t, topAt(p.xz + d * t, log2(1.0 + t * 4.0)).r - p.y - rise * t));
  }
  return s;
}
// how much of the sky a wet stone at p mirrors along r, past the columns that stand that way (0 .. 1)
float skyIn(vec3 p, vec3 r) {
  float s = 1.0, l = max(length(r.xz), 0.05);
  int n = LOOP_N(uColT, 6);
  for (int i = 0; i < n; i++) {
    float t = 0.06 + 0.2 * float(i) + 0.02 * float(i * i);
    s = min(s, smoothstep(-0.1, 0.06, p.y + r.y / l * t - topAt(p.xz + r.xz / l * t, 2.0).r));
  }
  return s;
}
void main() {
  vec2 xz = vWP.xz;
  vec4 dyn = dynAt(xz);
  vec3 n = normalize(vN);
  float side = vRim.y, own = vCol.w, y = vWP.y - uSwK.x, px = length(fwidth(xz)) + 1e-4;
  // (soft patches: broad ones over many columns, and smaller ones that stop at the joints)
  vec2 at = side > 0.5 ? vec2(dot(xz, vec2(-n.z, n.x)), vWP.y * 0.55) : xz;
  float big = texture(uSandN, xz * 0.043 + 0.67).g - 0.5, mid = texture(uSandN, at * 0.27 + own * vec2(7.3, 3.1)).g - 0.5, fine = texture(uSandN, at * 0.8 + own).r - 0.5;
  // ---- the light ----
  float shade = castShade(xz, 0.0) * uCastK.x * (1.0 - side * smoothstep(0.0, 0.25, vRim.x));
  float lit = dyn.g * sunOn(vWP + n * 0.015) * (1.0 - 0.75 * shade), sun = uSandW.x * uKey.x;
  float nl = max(dot(n, uSunDir), 0.0);
  // (what stands round it takes the sky from it: most down in a pit, and in the joints)
  float pit = 0.55 * smoothstep(0.0, 0.5, topAt(xz, 5.0).r - vWP.y) + 0.45 * smoothstep(0.0, 0.2, topAt(xz + n.xz * 0.12, 2.5).r - vWP.y);
  float t = 0.13 + 0.37 * nl * mix(0.12, 1.0, lit * sun) + 0.18 * n.y;
  t += 0.13 * (own - 0.5) * (1.0 - 0.4 * side) + 0.1 * mid + 0.07 * big + 0.03 * fine;
  t -= 0.12 * pit;
  t -= 0.09 * (1.0 - side) * (1.0 - smoothstep(0.0, 0.035 + px, vRim.x)) * (1.0 - smoothstep(0.02, 0.05, px)); // (the joint)
  t += 0.05 * smoothstep(0.1, 0.35, mid) * smoothstep(0.3, 0.8, y) * n.y; // (weathered pale here and there, high and dry)
  float dim = 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(vWP - uCamPos))) - brushRing(xz) * 0.2;
  t -= dim;
  // ---- how the sea has marked it ----
  vec4 sw = swashAt(side > 0.5 ? xz - n.xz * 0.1 : xz);
  float now = swellAt(xz), under = smoothstep(0.02, -0.02, vWP.y - now), lie = y + 0.2 * mid + 0.16 * big + 0.1 * (own - 0.5);
  // (it dries from its rim in and its high places down, till only a dark patch is left about the middle of a top)
  float holds = mix(smoothstep(-0.02, 0.22, vRim.x), 0.45, side) * 0.7 + 0.55 * mid + 0.06 * fine + 0.18;
  float wet = max(max(smoothstep(0.0, 0.42, sw.g * 1.45 - 0.9 * (1.0 - clamp(holds, 0.0, 1.0)) - 0.05), under), 0.7 * uRain.x), salt = smoothstep(0.38, 0.1, lie) * smoothstep(-0.55, -0.12, lie), weed = smoothstep(0.04, -0.2, lie) * mix(1.0, 0.5, side);
  float deep = smoothstep(-0.35, -1.7, y);
  vec3 c = rampAt(t - 0.14 * wet, uSnowC.y);
  c = mix(c, rampAt(t + 0.16 - 0.33 * wet, uStoneRow), 0.86 * salt);
  c = mix(c, rampAt(t + 0.2 - 0.42 * deep + 0.14 * (own - 0.5) + 0.3 * big + 0.1 * mid, uOasisK.y), weed);
  // (a film of it on the low steps too, where they hardly dry)
  c = mix(c, c * vec3(0.86, 1.0, 0.74), 0.4 * smoothstep(0.2, 0.0, lie) * (1.0 - weed));
  // ---- where grass grows ----
  vec4 cv = coverAt(xz, vec3(0.0, 1.0, 0.0));
  // (moss about its feet, thick in the joints; dark only where it stands close)
  float near = smoothstep(uSandK.x - 0.42, uSandK.x + 0.12, cv.g + 0.35 * mid + 0.2 * fine) * (1.0 - 0.8 * side * smoothstep(0.0, 0.15, vRim.x)) * smoothstep(0.1, 0.35, y), close = smoothstep(uSandK.x - 0.05, uSandK.x + 0.35, cv.r);
  float turf = near * mix(0.85, 0.42, smoothstep(0.02, 0.12, vRim.x) * (1.0 - close));
  c = mix(c, rampAt(mix(0.3, 0.14, close) + 0.14 * lit * sun + 0.2 * mid - dim, 0.0), turf);
  c *= mix(vec3(1.0), skyLit(n, lit), 0.45 + 0.55 * turf); // (its ramps hold the hour's warmth already: with all of the light's on top the charcoal went brown)
  // ---- wet, it mirrors the sky, where no column stands before that: softly all over, and clearly in what lies in the hollow of a top, which draws in as it
  // runs off; and where a wave has just drawn off, that pours down its sides ----
  float bare = (1.0 - turf) * (1.0 - under), film = sw.r * bare;
  if (max(wet * bare, film) > 0.01) {
    vec3 v = normalize(uCamPos - vWP);
    // (it gathers in the hollow and on the side a top leans to, and sinks as it runs off; some hold next to none)
    float low = vCol.z - vWP.y + 0.012 * mid, pool = (1.0 - side) * bare * smoothstep(0.03, 0.075, vRim.x + 0.03 * mid) * smoothstep(0.0, 0.0035, low + mix(-0.034, 0.012, smoothstep(0.1, 0.95, sw.r)) + 0.02 * (fract(own * 7.31) - 0.62));
    vec2 rp = xz * 0.9 + uTime * vec2(0.05, 0.035);
    vec2 stir = vec2(texture(uSandN, rp).g - 0.5, texture(uSandN, rp.yx + 0.37).g - 0.5) * 0.22 * smoothstep(0.35, 0.95, sw.r);
    vec3 nw = normalize(mix(n + vec3(mid, 0.0, big) * 0.1, vec3(stir.x, 1.0, stir.y), pool)), r = reflect(-v, nw);
    float fr = pow(1.0 - clamp(dot(v, nw), 0.0, 1.0), 3.0), open = skyIn(vWP + vec3(0.0, 0.01, 0.0), r);
    vec3 sky = mix(mix(uBg, vec3(1.0), 0.1), uSkyUp, smoothstep(0.04, 0.75, r.y));
    c = mix(c, mix(c * 0.6, sky, open), max(wet * bare * (0.05 + 0.5 * fr), pool * (0.24 + 0.7 * fr) * mix(0.7, 1.0, sun)));
    c += (1.0 - c) * vec3(1.0, 0.97, 0.9) * 0.4 * max(0.5 * wet * bare, pool) * sun * lit * smoothstep(0.35, 0.85, pow(max(dot(r, uSunDir), 0.0), 16.0));
    float pour = side * smoothstep(0.25, 0.8, film) * smoothstep(0.03, 0.16, vWP.y - now) * smoothstep(0.45, 0.85, texture(uSandN, vec2(at.x * 0.17 + own * 5.0, vWP.y * 0.07 + uTime * 0.13)).g + 0.15 * film);
    c = mix(c, mix(uBg, vec3(1.0), 0.3) * mix(0.72, 1.0, lit), 0.4 * pour);
  }
  c += uGlow.rgb * uGlow.w * weed * (1.0 - under) * wet * 0.25;
  float edge = smoothstep(0.9, 1.0, length(xz - uGroundOrigin) / uGroundR), fog = max(fogAt(vWP), edge);
  o = vec4(mix(c, uBg, fog), 0.0); // (0: so the picture's a is how much of a pixel what stands on the stone covers, for deepFrag)
}
`

// The Exotic Ice's blocks (ice.js), as the Exotic Beach's stone is drawn (stoneVert). A floe rides on the swell, and tips with it
export const iceVert = LOOPS + SWELLS + /* glsl */ `
in vec4 aCol;
in vec3 aIce, aEdge, aCrease, aFace;
in vec2 aRim;
out vec3 vWP;
out vec3 vN;
out vec2 vRim;  // x how far from the rim (m); y 1 on a side
out vec2 vIce;  // x how deep in a hollow (-1: snow), y how clear
out vec3 vEdge; // how far to each edge of its face (m)
out vec4 vFace; // xy along the side and up it (m), z how light its face is (-1 .. 1), w how freshly broken
flat out vec3 vCrease; // how sharp a corner each of those edges is (+ standing out, - folded in)
flat out vec3 vOf; // whose it is: its middle, its own number
void main() {
  vWP = position;
  vN = normal;
  if (aIce.z > 0.5) {
    float at = swellAt(aCol.xy);
    vec2 slope = 1.4 * (vec2(swellAt(aCol.xy + vec2(0.5, 0.0)), swellAt(aCol.xy + vec2(0.0, 0.5))) - at);
    vWP.y += at + dot(position.xz - aCol.xy, slope);
    vN = normalize(vN - vec3(slope.x, 0.0, slope.y) * vN.y);
  }
  vRim = aRim;
  vIce = aIce.xy;
  vEdge = aEdge;
  vFace = vec4(aFace.x, position.y, aFace.yz);
  vCrease = aCrease;
  vOf = vec3(aCol.xy, aCol.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.0);
}
`
// Snow on whatever is level, and ice on the sides: flat faces, each lit as it stands to the sun, whose colour is worked out from how far the light has come through them (iceBack, iceThrough).
// Under water it is dim, and soon lost in the deep. A stroke brushes the snow off, down to the ice, till more has fallen (uMow's b); what shadow the blocks throw on level snow, on the grass
// and on the sea is baked (bergShade)
export const iceFrag = FIELDS + SWELLS + TOPPED + /* glsl */ `
uniform sampler2D uLut;
uniform sampler2D uIceN; // (createIce, grain.js)
uniform vec3 uBg;
uniform vec4 uShade;
uniform float uTime, uNight, uSeaRow; // (the sea's own colours)
uniform vec4 uIce; // x how much snow has lately fallen on it (0 .. 1), y 1: some of it has been brushed off
uniform vec2 uGroundOrigin;
uniform float uGroundR;
in vec3 vWP;
in vec3 vN;
in vec4 vFace;
in vec2 vRim, vIce;
in vec3 vEdge;
flat in vec3 vCrease, vOf;
out vec4 o;
vec3 rampAt(float t, float row) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), lutY(row)), 0.0).rgb; }
uniform sampler2D uBergT; // how far off the nearest ice is, as the sun sees it, 0 .. 1 over uBergZ m (drawBergs, main.js)
uniform mat4 uBergM;
uniform float uBergZ;
// x how much of the sun gets to p, y how much ice its light has come through on the way there (m, were it one block all the way)
vec2 sunOn(vec3 p) {
  vec3 q = (uBergM * vec4(p, 1.0)).xyz;
  vec2 t = q.xy * vec2(textureSize(uBergT, 0)) - 1.0, f = fract(t), s = vec2(0.0);
  if (max(abs(q.x - 0.5), abs(q.y - 0.5)) > 0.49) return vec2(1.0, 0.0);
  int n = LOOP_N(uBergT, 9);
  for (int i = 0; i < n; i++) { // (three texels wide, some 10 cm: as soft as a shadow from a few metres off)
    ivec2 k = ivec2(i % 3, i / 3);
    float w = (k.x == 0 ? 1.0 - f.x : k.x == 2 ? f.x : 1.0) * (k.y == 0 ? 1.0 - f.y : k.y == 2 ? f.y : 1.0), d = (q.z - texelFetch(uBergT, ivec2(floor(t)) + k, 0).r) * uBergZ;
    s += w * vec2(1.0 - clamp(d * 25.0, 0.0, 1.0), max(d, 0.0));
  }
  return s / 4.0;
}
// ---- light in the ice ----
// Ice has no blue in it: it takes the red out of what light goes through it, some of the green and hardly any blue (ICE_K, for a metre: after Warren & Brandt 2008, with
// a little more taken of the blue, as by ice that isn't pure). What it looks like is a matter of how far the light has come. Bubbles throw it back: near a weathered
// face, full of them, it is out again within a few cm, and that ice is white; in old clear ice it goes metres, and that is blue
const vec3 ICE_K = vec3(0.5, 0.048, 0.025);
// how much of the light that falls on a deep body of it comes back (Kubelka and Munk). white: 0 clear .. 1 a crust full of bubbles
vec3 iceBack(float white) { vec3 k = ICE_K / exp(mix(-2.1, 3.1, clamp(white, 0.0, 1.0))); return 1.0 + k - sqrt(k * k + 2.0 * k); }
// and how much of it comes through d metres (a diffuse light's: sqrt(K (K + 2 S)), S 0.8 in a block's body)
vec3 iceThrough(float d) { return exp(-sqrt(ICE_K * (ICE_K + 1.6)) * d); }
float iceHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// The web of light the rippled sea throws up onto the ice: bright along the sides of cells that wander (as causticLayer, 0 .. 1)
float webAt(vec2 p) {
  p += 1.1 * (texture(uSandN, p * 0.07 + uTime * vec2(0.006, -0.004)).rg - 0.5);
  vec2 g = floor(p), f = p - g;
  float d1 = 9.0, d2 = 9.0;
  int n = LOOP_N(uColT, 9);
  for (int i = 0; i < n; i++) {
    vec2 c = vec2(float(i % 3 - 1), float(i / 3 - 1)), h = vec2(iceHash(g + c), iceHash(g + c + 17.3)), d = f - c - 0.5 - 0.38 * sin(uTime * (0.5 + 0.5 * h) + 6.2831853 * h);
    float l = dot(d, d);
    if (l < d1) { d2 = d1; d1 = l; } else if (l < d2) d2 = l;
  }
  return 1.0 - smoothstep(0.02, 0.34, sqrt(d2) - sqrt(d1));
}
// hairline cracks in what lies level: the sides of cells some 4 m wide, only some of them
float cracksAt(vec2 p) {
  p = p / 4.2 + 0.02 * (texture(uSandN, p * 0.1).rg - 0.5);
  vec2 g = floor(p), a = vec2(0.0), ia = vec2(0.0);
  float d1 = 9.0, e = 9.0, k = 0.0;
  int n = LOOP_N(uColT, 9);
  for (int i = 0; i < n; i++) { vec2 c = g + vec2(float(i % 3 - 1), float(i / 3 - 1)), q = c + 0.15 + 0.7 * vec2(iceHash(c), iceHash(c + 31.7)); float d = distance(p, q); if (d < d1) { d1 = d; a = q; ia = c; } }
  for (int i = 0; i < n; i++) { vec2 c = g + vec2(float(i % 3 - 1), float(i / 3 - 1)), q = c + 0.15 + 0.7 * vec2(iceHash(c), iceHash(c + 31.7)); if (c == ia) continue; float d = dot(p - 0.5 * (a + q), normalize(a - q)); if (d < e) { e = d; k = iceHash(c + ia); } }
  float wide = 0.0015 + 0.005 * smoothstep(0.86, 0.96, k);
  return (1.0 - smoothstep(wide, wide + 0.8 * fwidth(p.x) + 0.002, abs(e))) * step(0.62, k);
}
// Sheets of clear ice right through a block, where it cracked long ago and froze again: on its sides they are blue bands that run on round its corners
float veinsAt(vec3 p) {
  float v = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 h = fract(vec3(vOf.z * 91.7, vOf.z * 47.3, vOf.z * 73.1) + float(i) * vec3(0.37, 0.71, 0.13)), nv = normalize(vec3(h.x - 0.5, 0.35 + 0.5 * h.y, h.z - 0.5));
    float d = abs(dot(p - vec3(vOf.x, 1.2, vOf.y), nv) + 3.0 * (h.x + h.z - 1.0) + 0.06 * (texture(uSandN, p.xz * 0.05 + p.y * 0.03).g - 0.5)), w = 0.015 + 0.07 * h.y * h.z;
    v = max(v, (1.0 - smoothstep(w, w + 0.02 + fwidth(d), d)) * step(0.35, h.y));
  }
  return v;
}
void main() {
  vec2 xz = vWP.xz;
  vec3 n0 = normalize(vN), n = n0, toEye = normalize(uCamPos - vWP);
  float y = vWP.y - uSwK.x, px = length(fwidth(vWP)) * 0.7, own = vOf.z, clear = vIce.y, hollow = clamp(vIce.x, 0.0, 1.0);
  // (snow: whatever is level, ledges too, and the lip over the rim)
  float side = max(vRim.y * (1.0 - smoothstep(0.55, 0.78, n0.y)), step(0.9, clear)) * smoothstep(-0.5, -0.1, vIce.x);
  float big = texture(uSandN, xz * 0.043 + 0.67).g - 0.5, mid = texture(uSandN, side > 0.5 ? vFace.xy * vec2(0.25, 0.13) + own * 3.1 : xz * 0.23 + own * 3.1).g - 0.5, fine = texture(uSandN, side > 0.5 ? vFace.xy * vec2(0.75, 0.4) + own : xz * 0.7 + own).r - 0.5;
  // ---- the light ----
  vec4 dyn = dynAt(xz);
  vec2 ray = side > 0.01 ? sunOn(vWP + n0 * 0.035) : vec2(1.0, 0.0);
  float sun = uSandW.x * uKey.x, face = dot(n0, uSunDir), lit = mix(dyn.g, dyn.a * ray.x, side);
  lit *= 1.0 - 0.75 * castShade(xz, 0.0) * uCastK.x * (1.0 - side);
  float on = max(dot(n, uSunDir), 0.0) * mix(0.08, 1.0, lit * sun);
  float pit = smoothstep(0.0, 1.6, topAt(xz + n0.xz * 0.5, 5.0).r - vWP.y) * (1.0 - side);
  float dim = 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(vWP - uCamPos))) - brushRing(xz) * 0.2;
  // (the wind has ribbed the snow, and here and there it has cracked without coming apart)
  float drift = 0.0, crack = 0.0;
  if (side < 0.99) {
    vec2 q = vec2(dot(xz, vec2(0.906, 0.423)), dot(xz, vec2(-0.423, 0.906))), l = normalize(uSunDir.xz + vec2(1e-5)), to = vec2(dot(l, vec2(0.906, 0.423)), dot(l, vec2(-0.423, 0.906)));
    vec2 q1 = q * vec2(0.055, 0.17) + 0.05 * mid, q2 = q * vec2(0.17, 0.6) + 0.04 * mid;
    drift = (1.3 * (texture(uSandN, q1).g - texture(uSandN, q1 + to * vec2(0.02, 0.06)).g) + 0.7 * smoothstep(0.35, 0.75, texture(uSandN, q1 + 0.4).g) * (texture(uSandN, q2).g - texture(uSandN, q2 + to * vec2(0.03, 0.09)).g)) * (1.0 - side) * mix(0.35, 1.0, lit * sun);
  }
  if (side < 0.5 && y > 0.3 && vRim.y < 0.5) crack = cracksAt(xz) * (1.0 - side);
  // (where the snow has been brushed off, ragged along its edge; the edge is a low bank, in shade on the side toward the sun and bright on the other)
  float swept = 0.0, bank = 0.0;
  if (uIce.y > 0.5 && side < 0.5 && y > 0.0) {
    swept = clearedSoft(xz);
    vec2 sd = normalize(uSunDir.xz + vec2(1e-5));
    float to = clearedSoft(xz + sd * 0.13), rough = 0.22 * mid + 0.3 * fine;
    bank = swept - to;
    swept = smoothstep(0.1, 0.34, swept + 0.6 * rough * smoothstep(0.0, 0.1, swept)) * (1.0 - side);
  }
  float laid = uIce.x * (1.0 - swept); // (what has fallen lies on the ledges too, and hides the cracks)
  crack *= mix(1.0 - 0.85 * laid, 0.35, swept);
  // ---- snow, and the ice under it ----
  vec3 snow = rampAt(0.3 + 0.76 * on + 0.05 * n.y * uSandW.x + 0.17 * drift + 0.04 * mid + 0.1 * big - 0.16 * pit - 0.4 * crack - dim, uSnowC.y);
  float body = max(side, swept);
  vec3 ice = vec3(0.0);
  if (body > 0.0) {
    // The sun's light and the sky's are the snow's own, lit and in the shade (in linear light, as they are added up here)
    vec3 skyE = pow(rampAt(0.36 - 0.5 * dim, uSnowC.y), vec3(2.2)), sunE = max(pow(rampAt(0.99 - 0.5 * dim, uSnowC.y), vec3(2.2)) - skyE, 0.0) * sun, seaE = pow(rampAt(0.6, uSeaRow), vec3(2.2));
    float dusk = smoothstep(0.5, 0.15, uSunDir.y) * (1.0 - uNight);
    sunE = mix(sunE, mix(vec3(1.0), vec3(1.14, 0.95, 0.9), dusk) * dot(sunE, vec3(0.3, 0.55, 0.15)), mix(0.4, 0.75, dusk)); // (what the snow's own light leaves for the sun is yellower than the sun is; low down it is peach)
    sunE = mix(sunE, vec3(0.7, 1.0, 1.4) * dot(sunE, vec3(0.3, 0.55, 0.15)), max(0.85 * uNight, 0.7 * smoothstep(0.95, 0.5, uSandW.x))); // (and the moon's, and the sun's through cloud, are as blue as the snow they light)
    // ---- its surface ----
    vec3 T = normalize(vec3(-n0.z, 0.0, n0.x) + vec3(1e-4, 0.0, 0.0)), B = cross(n0, T);
    B *= B.y < 0.0 ? -1.0 : 1.0;
    vec2 at = vFace.xy * 0.25 + fract(own * vec2(7.3, 3.7));
    vec4 D = texture(uIceN, at);
    float fresh = clamp(vFace.w, 0.0, 1.0), rough = side * (1.0 - 0.8 * clear) * (1.0 - 0.6 * fresh);
    vec2 s = (D.rg * 2.0 - 1.0) * rough;
    n = normalize(n0 - T * s.x * 1.1 - B * s.y * 0.9);
    // (its corners are worn: pale where they stand out, blue where they fold in)
    vec3 e = vec3(1.0) - smoothstep(vec3(0.0), vec3(0.018 + 0.03 * fine + 1.3 * px), vEdge);
    float ridge = max(max(e.x * vCrease.x, e.y * vCrease.y), e.z * vCrease.z) * side, fold = max(max(-e.x * vCrease.x, -e.y * vCrease.y), -e.z * vCrease.z) * side;
    ridge = max(ridge, 0.0); fold = max(fold, 0.0);
    // ---- how white: a weathered face nearly all; clear only where it has freshly broken, down in its slots and pits, where the sea has washed it, and in its veins. In faint beds, as it was laid down ----
    float bed = vWP.y + dot(xz - vOf.xy, 0.24 * (fract(own * vec2(17.7, 29.3)) - 0.5)), beds = (texture(uSandN, vec2(own * 5.0 + 0.012 * vFace.x, bed * 0.1)).r - 0.5) * side, vein = side > 0.5 ? veinsAt(vWP) : 0.0;
    float white = 0.97 + 0.06 * vFace.z + 0.12 * big + 0.3 * beds + 0.1 * mid - 0.5 * fresh - 0.85 * hollow - 0.55 * D.b * rough - 0.4 * vein - 0.35 * D.a * rough + 0.25 * ridge - 0.3 * fold + 0.2 * laid;
    white = mix(white, 0.1 + 0.18 * vFace.z + 0.3 * mid + 0.3 * ridge, max(clear, swept));
    float cave = clamp(0.8 * hollow + 0.3 * D.b * rough + 0.25 * fold, 0.0, 1.0) * side;
    if (clear > 0.3) { // (one sees into it: old cracks in there, and the faces they part, catch the light)
      vec3 v = vec3(dot(toEye, T), dot(toEye, B), max(dot(toEye, n0), 0.25)) / 1.31;
      vec4 D1 = texture(uIceN, at * 0.8 - v.xy / v.z * 0.05 + 0.31), D2 = texture(uIceN, at * 0.55 - v.xy / v.z * 0.12 + 0.67);
      white += clear * (0.7 * max(D1.a, 0.6 * D2.a) + 1.1 * (D1.r - 0.5) + 0.8 * (D2.r - 0.5));
    }
    vec3 back = pow(iceBack(white), vec3(1.0 + 1.2 * cave)); // (in a hollow what comes back falls on the ice again, and again: the deeper, the bluer)
    // ---- what falls on it ----
    float open = 1.0 - 0.45 * side * smoothstep(0.0, 1.6, topAt(xz + n0.xz * 1.3, 4.5).r - vWP.y), low = exp(-max(y, 0.0) / 1.6) * side;
    // (the sun, on each face as it stands to it; a worn corner catches it whichever way its faces look)
    // (it spreads under the surface, blue the furthest: so what small relief shades is blue and not grey)
    float turned = dot(n, uSunDir) - face;
    vec3 hit = clamp(mix(2.0, 1.15, dusk) * (face + turned * (turned < 0.0 ? vec3(1.0, 0.62, 0.42) : vec3(0.7))), 0.0, 1.1) * (1.0 - 0.5 * uNight); // (the moon's falls on the sides from low down, and they shone)
    vec3 Es = sunE * mix(hit, max(hit, 0.85 * smoothstep(-0.35, 0.3, face)), 0.75 * ridge) * lit, E = vec3(0.0);
    // (the sky: half of it stands before a side; and the sea's own light from below, turquoise, and the sun's off its ripples in a web that wanders over the wall)
    E += skyE * (0.52 + 0.45 * n.y + 0.25 * ridge) * open * (1.0 - 0.4 * cave) * (1.0 - 0.25 * fold);
    if (side > 0.0) {
      vec2 from = xz + n0.xz * (0.3 + 0.5 * max(y, 0.0));
      float sea = smoothstep(0.3, -0.1, topAt(from, 3.0).r - uSwK.x), sunny = dynAt(from).g * sun;
      E += seaE * (0.07 + (0.35 + 0.45 * cave) * low * max(sea, cave)) * (0.45 + 0.55 * sunny) * (0.6 - 0.4 * n.y);
      if (y > -0.1 && y < 2.5) E += mix(sunE, seaE * 1.6, 0.4) * webAt((xz + n0.xz * 0.8 * max(y, 0.0)) * 1.15) * low * low * sea * sunny * 0.3 * smoothstep(0.05, 0.25, uSunDir.y);
    }
    // (and what has come through the ice itself: by the rim, where it is thin, into its hollows, and right through a clear block; paler than it went in, or a yellow light came out green)
    vec3 pale = mix(vec3(dot(sunE, vec3(0.3, 0.55, 0.15))), sunE, 0.35);
    float way = clear > 0.3 ? ray.y + 0.25 : 0.3 + 1.6 * vRim.x + 0.6 * (1.0 - cave);
    float ahead = clear > 0.3 ? 0.5 + 0.7 * pow(max(dot(toEye, -normalize(uSunDir + 0.4 * n0)), 0.0), 3.0) : 0.1 + 0.6 * cave;
    ahead *= 1.0 - 0.6 * uNight;
    E += pale * iceThrough(way) * ahead * dyn.a * side;
    ice = back * E + mix(back, vec3(dot(back, vec3(0.3, 0.55, 0.15))), 0.45 * dusk * (1.0 - clear)) * Es; // (a low sun's is thrown back by the crust itself: from any deeper, orange came out green)
    // ---- what it mirrors: clear or freshly broken it is smooth, and has the sun's glint, the sky, and low down the sea before it ----
    float smooth_ = side * clamp(1.15 - white, 0.0, 1.0), fres = 0.03 + 0.5 * pow(1.0 - max(dot(n, toEye), 0.0), 4.0);
    ice += sunE * 0.6 * smooth_ * pow(max(dot(n, normalize(uSunDir + toEye)), 0.0), 90.0) * lit;
    vec3 eye = reflect(-toEye, n);
    float wave = textureLod(uSandN, (xz + eye.xz * min((y + 0.1) / max(-eye.y, 0.12), 9.0)) * vec2(0.05, 0.07) + uTime * vec2(0.006, 0.004), 3.0).g - 0.5;
    ice = mix(ice, eye.y < 0.0 ? pow(rampAt(clamp(0.46 + 0.8 * wave, 0.2, 0.7), uSeaRow), vec3(2.2)) : skyE * 1.3, fres * smooth_);
    ice *= mix(1.0, 0.72, swept); // (a plate is thin: some of the light goes out through its foot, into the sea)
    ice = pow(ice, vec3(1.0 / 2.2));
    ice = max(mix(vec3(dot(ice, vec3(0.3, 0.55, 0.15))), ice, 1.1 + 0.35 * dusk), 0.0); // (as rich as the rest of the picture: warm light and blue shade, half and half, came out grey)
  }
  // (what falls gathers on the ledges)
  float crust = laid * smoothstep(0.15, 0.45, n0.y + 0.3 * mid) * side;
  vec3 c = mix(snow, mix(ice, snow, crust * (1.0 - clear)), side);
  if (swept > 0.0 || bank != 0.0) {
    float left = smoothstep(0.12, 0.3, fine + 0.4 * mid); // (a little snow left in the brush's streaks)
    c = mix(c, mix(ice, snow, 0.3 * left), 0.92 * swept);
    c = mix(c, rampAt(0.24 + 0.3 * on - dim, uSnowC.y), 0.6 * lit * smoothstep(0.1, 0.55, bank));
    c = mix(c, rampAt(0.6 + 0.45 * on - dim, uSnowC.y), 0.7 * lit * smoothstep(0.1, 0.55, -bank));
  }
  // ---- the waterline: wet, and a shade darker ----
  float now = swellAt(xz), under = smoothstep(0.02, -0.02, vWP.y - now), wet = smoothstep(0.22, 0.0, vWP.y - now + 0.08 * mid) * side;
  c *= mix(vec3(1.0), vec3(0.78, 0.9, 0.94), wet);
  // (under water it is the same ice, dimmer and greener at once, and soon lost)
  vec3 deep = rampAt(0.24 + 0.2 * on + 0.1 * mid + 0.1 * big - 0.22 * smoothstep(-0.2, -1.6, y) - dim, uOasisK.y);
  c = mix(c, mix(c * vec3(0.42, 0.68, 0.72), deep, smoothstep(0.0, -0.7, y)), max(under, smoothstep(0.03, -0.05, y)));
  // ---- where grass grows: the ground about its feet ----
  vec4 cv = coverAt(xz, vec3(0.0, 1.0, 0.0));
  float close = smoothstep(uSandK.x - 0.12, uSandK.x + 0.3, cv.r) * (1.0 - side) * smoothstep(0.1, 0.3, y);
  c = mix(c, rampAt(0.34 + 0.2 * lit * sun + 0.2 * mid - dim, 0.0), 0.55 * close);
  c *= mix(vec3(1.0), skyLit(n, lit), 0.4);
  float edge = smoothstep(0.9, 1.0, length(xz - uGroundOrigin) / uGroundR), fog = max(fogAt(vWP), edge);
  // (a: what stands over the water, so that deepFrag lays the sea behind its edge and not over it, and the water mirrors it; 0 what lies under it)
  o = vec4(mix(c, uBg, fog), step(now, vWP.y));
}
`

// The deep sea (P.basalt). It is a surface that really stands up and sinks, so where a ray meets it is found along the ray; under it the columns go down out of
// sight, their weed bright just below the surface, then green, then lost in the dark. Its foam and its milk are where the swell has beaten it (swashFrag)
// Its fish (fish.js): dark shapes under the water, a shade below the deep's own dark at every hour. One that leans over in a turn shows its flank, which is pale.
// (They are drawn with the stone, before the sea, and marked in its alpha, which is 0 for whatever lies under the water: the sea veils them less than it would)
const FISH = 0.008
export const fishVert = /* glsl */ `
in vec4 iAt;  // where it is (x, y, z), and which way it heads
in vec4 iHow; // how long it is (m), where in its stroke, how hard it swims, how far it leans over
out vec2 vSide; // how much of a flank this is, and how far up it faces
out float vHard;
void main() {
  vec3 p = position, n = normal;
  float s = 0.5 - p.z, ca = cos(iAt.w), sa = sin(iAt.w), cl = cos(iHow.w), sl = sin(iHow.w);
  p.x += (0.015 + 0.15 * s * s) * iHow.z * sin(iHow.y - 5.0 * s); // (it bends from side to side, the more the farther back)
  p.xy = vec2(p.x * cl - p.y * sl, p.x * sl + p.y * cl);
  vSide = vec2(abs(n.x), n.x * sl + n.y * cl);
  vHard = iHow.z;
  p = iAt.xyz + iHow.x * vec3(p.x * ca + p.z * sa, p.y, p.z * ca - p.x * sa);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`
export const fishFrag = /* glsl */ `
uniform sampler2D uLut;
uniform float uWaterRow;
uniform vec4 uGlow; // (the sea's light by night, which it stirs up as it goes: deepFrag)
const float FISH = ${FISH};
in vec2 vSide;
in float vHard;
out vec4 o;
void main() {
  vec3 c = texture(uLut, vec2(0.004, uWaterRow)).rgb * 0.3 + texture(uLut, vec2(0.4, uWaterRow)).rgb * vec3(0.05, 0.16, 0.17); // (with a little of the water's green in it: bare dark went orange in a warm sky's glare)
  c = mix(c, texture(uLut, vec2(0.62, uWaterRow)).rgb, 0.7 * smoothstep(0.5, 0.95, vSide.x) * smoothstep(0.3, 0.75, vSide.y));
  o = vec4(c + uGlow.rgb * uGlow.w * smoothstep(0.35, 1.0, vHard) * 0.9, FISH);
}
`
export const deepFrag = WATER + SWELLS + TOPPED + /* glsl */ `
uniform sampler2D uLace;  // (createLace)
uniform sampler2D uSandN; // (grain.js)
uniform vec4 uDeep; // how fast it takes the light (x), how much of the light it holds up a crest lets through, how strong the sun's shafts in it are, how much less it brightens over what is shallow and where air is beaten into it (0 .. 1)
uniform vec4 uGlow; // the light it gives off by night where it is stirred, and how much
const float LACE = 4.0, FISH = ${FISH};
// The sun's shafts in the deep: its light comes in here and there, where the swell gathers it, and goes down aslant from there. Seen from S, along the bent way
// of the eye down through the water: what each depth on that way gets came in at the surface some way toward the sun, so a gap up there stands in the water as
// a beam. (0 .. 1; D: how deep it is there)
float shaftsAt(vec2 xz, vec3 v, float D) {
  vec3 e = refract(v, vec3(0.0, 1.0, 0.0), 0.752);
  vec2 l = uSunDir.xz * 0.752, K = e.xz / max(-e.y, 0.2) + l / sqrt(max(1.0 - dot(l, l), 0.1));
  float s = 0.0, all = 0.0;
  int n = textureSize(uDyn, 0).x > 0 ? 14 : 0;
  for (int i = 0; i < n; i++) {
    float y = (float(i) + 0.5) / 14.0 * D, w = exp(-0.34 * y);
    s += w * textureLod(uSandN, (xz + K * y) * 0.085 + uTime * vec2(0.0035, 0.002), 2.3).r;
    all += w;
  }
  // (in sheaves a few metres apart, that come and go)
  float there = textureLod(uSandN, (xz + K) * 0.045 - uTime * vec2(0.003, 0.0015), 1.0).g;
  return smoothstep(0.5, 0.74, s / max(all, 1e-3) + 0.16 * (there - 0.5)) * smoothstep(0.2, 0.6, there);
}
// (as in seaFrag: how much of the water its foam covers, of a web that closes over as F goes from 0 to 1)
float webbed(vec2 q, float F, vec2 gx, vec2 gy) {
  const vec2 K = vec2(0.85, 1.2) / LACE;
  vec4 t = textureGrad(uLace, q * K, gx * K, gy * K);
  float f = F * mix(0.55, 1.4, t.b), d = max(t.r, t.g * smoothstep(0.3, 0.75, f) * 0.97) - 1.0 + f;
  return smoothstep(-0.07, 0.07, d) * smoothstep(0.02, 0.16, f) * mix(0.58, 1.0, smoothstep(0.0, 0.42, d));
}
void main() {
  vec4 sc = texture(uScene, vUv);
  o = vec4(sc.rgb, 1.0);
  vec4 q = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(q.xyz / q.w), v = normalize(mat3(uCamWorld) * dv);
  float L = uSwK.x, T = viewDepth(vUv) / max(-dv.z, 1e-4); // (how far along the ray the scene lies)
  if (v.y > -1e-3) { o = vec4(marshAir(sc.rgb, v, T), 1.0); return; }
  // (a pixel a blade covers in part: the sea is laid on what lies behind it, as the pixels beside it have that, and the blade goes back over it: seaFrag)
  bool part = sc.a > 0.02 && sc.a < 0.98;
  vec3 behind = sc.rgb;
  float tn = T;
  if (part) {
    vec2 px = 1.0 / vec2(textureSize(uDepth, 0));
    vec4 sum = vec4(0.0);
    int n9 = textureSize(uDyn, 0).x > 0 ? 9 : 0;
    for (int i = 0; i < n9; i++) {
      vec2 at = vUv + vec2(float(i % 3 - 1), float(i / 3 - 1)) * px;
      vec4 c = textureLod(uScene, at, 0.0);
      float bare = 1.0 - c.a, t = (uClip.x * uClip.y) / (uClip.y - textureLod(uDepth, at, 0.0).r * (uClip.y - uClip.x)) / max(-dv.z, 1e-4);
      sum += vec4(c.rgb, 1.0) * (bare * bare * bare + 1e-5);
      T = max(T, t);
      tn = min(tn, t);
    }
    behind = sum.rgb / sum.a;
  }

  // ---- where the ray meets it: from over the highest crest down ----
  float hi = uSwK.y + 0.03, ta = max((L + hi - uCamPos.y) / v.y, 0.0), tb = min((L - hi - uCamPos.y) / v.y, T), tw = -1.0;
  vec2 gx = dFdx(uCamPos.xz + v.xz * ta), gy = dFdy(uCamPos.xz + v.xz * ta);
  if (ta < tb) {
    float pt = ta, pf = 1.0;
    int nm = textureSize(uDyn, 0).x > 0 ? 12 : -1;
    for (int i = 0; i <= nm + 8; i++) {
      // (a dozen steps to find it, then as many between the last two, eight at most, as place it to a millimetre or two: a sheet a few cm thin came out in combs)
      float t = i <= nm ? mix(ta, tb, float(i) / float(nm)) : tw;
      vec3 p = uCamPos + v * t;
      float f = p.y - swellAt(p.xz);
      if (i <= nm) {
        if (f <= 0.0) { tw = i == 0 ? t : mix(pt, t, clamp(pf / max(pf - f, 1e-5), 0.0, 1.0)); i = nm; tb = t; continue; }
        pt = t; pf = f;
        if (i == nm) break;
      } else {
        if (abs(f) < 0.0015) break;
        if (f > 0.0) { pt = t; pf = f; tw = mix(t, tb, 0.5); } else { tb = t; tw = mix(pt, t, clamp(pf / max(pf - f, 1e-5), 0.0, 1.0)); }
      }
    }
  }
  if (tw < 0.0) { o = vec4(marshAir(sc.rgb, v, T), 1.0); return; } // (stone, or grass, in front of it)
  part = part && tn <= tw; // (what stands under the water is seen through it)
  if (!part) behind = sc.rgb;
  vec3 S = uCamPos + v * tw, P = uCamPos + v * T;
  float fw = max(min(length(gx), length(gy)), 1e-4), path = min(T - tw, 24.0), cov = smoothstep(0.0, 0.004 + 1.6 * fw, path);
  // (a crest that stands up before what lies behind it is thin along its top: the ray comes out of it again soon, and it lets that through)
  float body = 0.0;
  int nb = textureSize(uDyn, 0).x > 0 ? 3 : 0;
  for (int i = 0; i < nb; i++) {
    float s = min(i == 0 ? 0.1 : i == 1 ? 0.28 : 0.65, T - tw);
    vec3 p = uCamPos + v * (tw + s);
    float dp = swellAt(p.xz) - p.y;
    body = max(body, dp);
    if (dp < 0.0) path = min(path, s);
    if (dp < 0.0 || tw + s >= T) break;
  }
  vec3 sway = swayAt(S.xz);
  vec2 rest = S.xz - sway.xy; // (where the water here lies at rest: its ripples and its foam ride on it)
  // (and where it runs out over the stone its front is ragged, here a tongue and there a gap; less than a film of it doesn't show: in the joints it broke up into dots)
  float rag = 0.034 * smoothstep(0.3, 0.75, 0.65 * wNoise(rest * 2.1 + 5.0) + 0.35 * wNoise(rest * 5.3)) * smoothstep(0.16, 0.05, S.y - headH(S.xz));
  float deep = max(S.y - topAt(S.xz, 0.0).r, 0.0), under = min(deep, path), fade = smoothstep(30.0, 14.0, tw);
  cov *= smoothstep(0.0, 0.012 + 0.8 * fw, under - rag);
  float thin = smoothstep(0.0, 0.045, body); // (its foam shows where the water itself is too thin to)

  // ---- the light ----
  vec2 duv = (S.xz - uDynRect.xy) / uDynRect.zw, da = abs(duv - 0.5);
  float lit = mix(1.0, texture(uDyn, duv).g, 1.0 - smoothstep(0.45, 0.5, max(da.x, da.y)));
  float sun = uWater2.w, steel = uWater2.z, dayK = smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257);
  float sunLit = mix(1.0, smoothstep(0.35, 0.95, lit), sun) * mix(0.7, 1.0, sun);

  // ---- the surface ----
  const float E = 0.11;
  vec2 slope = vec2(0.0);
  int n4 = textureSize(uDyn, 0).x > 0 ? 4 : 0; // (in a loop the compiler can't count: README, Compile time)
  for (int i = 0; i < n4; i++) {
    vec2 d = (i < 2 ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * float(1 - 2 * (i & 1));
    slope += d * swellAt(S.xz + d * E);
  }
  slope /= 2.0 * E;
  float slick = smoothstep(0.36, 0.7, wNoise(rest * vec2(0.13, 0.19) - uWindDir * uTime * 0.1 + 7.0));
  float amp = uWater.y * (0.35 + uWater2.x) * (0.45 + 1.1 * slick) * mix(1.0, 0.35, smoothstep(5.0, 28.0, tw)) * mix(1.0, 0.45, smoothstep(0.01, 0.04, fw)) * 0.55;
  vec3 n = waterNormal(rest, amp);
  n = normalize(n - vec3(slope.x, 0.0, slope.y) * 0.9);
  float rf = (1.0 - smoothstep(14.0, 32.0, tw)) * uDrops.x * (1.0 - smoothstep(0.025, 0.05, fw)) * smoothstep(0.0, 0.03, under);
  vec4 dr = uRain.z > 0.0 && rf > 0.0 ? dropRings(S.xz, min(uRain.z * 0.8, 0.95), fw) : vec4(0.0);
  n = normalize(n - vec3(dr.x, 0.0, dr.y) * 0.45 * rf);
  vec3 wv = waveAt(S.xz) * smoothstep(0.0, 0.05, under);
  n = normalize(n - vec3(wv.x, 0.0, wv.y) * uWaveK2.x);
  // (the chop: broad facets, whose blotches of light and dark are most of what the eye takes for the sea's surface)
  float pS = uClear.y * (1.0 - 0.45 * min(uRain.z, 1.0)) * mix(0.45, 1.0, smoothstep(0.06, 0.35, uKey.y)), pK = 1.0 - smoothstep(0.03, 0.09, fw), ph = 0.5;
  vec2 pg = vec2(0.0);
  if (pS > 0.0 && pK > 0.0) {
    const float PE = 0.03;
    float tk = 0.5 + 0.9 * uWater2.x;
    int n3 = textureSize(uDyn, 0).x > 0 ? 3 : 0;
    for (int i = 0; i < n3; i++) {
      vec2 d = i == 0 ? vec2(0.0) : i == 1 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      float h = patchH(rest * 0.8 + d * PE, tk);
      if (i == 0) ph = h;
      pg += d * (h - ph) / PE;
    }
  }
  n = normalize(n + vec3(-pg.x, 0.0, -pg.y) * 0.11 * pK * min(pS, 1.5));
  float dY = -v.y - reflect(v, n).y, aa = 0.012 + fw * 2.5;
  float p1 = smoothstep(0.05 - aa, 0.05 + aa, dY), pLow = 1.0 - smoothstep(-0.09 - aa, -0.09 + aa, dY);

  // ---- its foam ----
  vec4 st = swashAt(rest);
  float foam = 0.0, solid = smoothstep(0.62, 0.95, st.b);
  vec2 qf = rest + 0.35 * (vec2(wNoise(rest * 0.9 + uTime * 0.05), wNoise(rest * 0.9 + vec2(17.0, -uTime * 0.05))) - 0.5) + uWindDir * uTime * 0.03;
  // (and the front of a wave that runs up over the stone is all broken up)
  float lip = (1.0 - smoothstep(0.03, 0.2, under)) * smoothstep(0.02, 0.3, sway.z + 0.5 * uSwK.z * sway.z), F0 = min(st.b * 1.12 + 0.62 * lip * uSwK.w, 1.0);
  if (F0 > 0.03) foam = webbed(qf, F0, gx, gy) * smoothstep(0.0, 0.012, under);

  // ---- what lies under it ----
  vec2 uvB = vUv;
  if (under > 0.02 && T < 0.6 * uClip.y) {
    vec4 cb = uViewProj * vec4(P + vec3(n.x, 0.0, n.z) * min(under, 1.2) * 0.35, 1.0);
    vec2 u2 = cb.xy / cb.w * 0.5 + 0.5;
    vec4 q2 = uInvProj * vec4(u2 * 2.0 - 1.0, 1.0, 1.0);
    vec3 d2 = normalize(q2.xyz / q2.w), P2 = uCamPos + normalize(mat3(uCamWorld) * d2) * viewDepth(u2) / max(-d2.z, 1e-4);
    if (P2.y < S.y - 0.02 && textureLod(uScene, u2, 0.0).a < 0.02) uvB = u2;
  }
  vec3 bedc = part ? behind : texture(uScene, uvB).rgb;
  float fishy = sc.a < 2.0 * FISH ? min(sc.a / FISH, 1.0) : 0.0;
  bedc = mix(bedc, sc.rgb, fishy);
  float cK = uClear.x * dayK * sun * lit * (1.0 - steel) * smoothstep(0.03, 0.2, under) * exp(-under * 0.75) * smoothstep(0.03, 0.2, uSunDir.y) * uKey.x;
  if (cK > 0.01) {
    float ca = caustics(P.xz * 0.62 + 0.2 * sway.xy, fw) * cK;
    bedc += bedc * ca * 0.75 + mix(uRayCol, vec3(1.0), 0.5) * ca * 0.03;
  }
  // Its colour, by how deep it stands: clear over the weed, emerald, then the deep's own dark blue. A crest held up against the light is brighter, and a trough
  // darker; and where air has been beaten into it, it is pale and milky
  float rise = (S.y - L) / max(uSwK.y, 0.08), eff = mix(under, path, 0.4) * uDeep.x * (1.0 - 0.8 * fishy);
  vec3 trans = exp(-eff * vec3(1.15, 0.7, 0.86));
  float tA = dot(trans, vec3(0.3333)), tone = 0.05 + (0.5 - 0.35 * uDeep.w) * exp(-deep * 1.05);
  tone += (0.05 + 0.16 * smoothstep(0.03, 0.25, uSwK.y)) * rise * uDeep.y * mix(0.4, 1.0, sunLit) + 0.05 * (slick - 0.5);
  float beams = uDeep.z * sun * lit * uKey.x * smoothstep(0.06, 0.3, uSunDir.y) * smoothstep(0.5, 1.6, deep) * smoothstep(26.0, 13.0, tw) * (1.0 - 0.7 * st.a);
  if (beams > 0.01) {
    beams = min(beams * shaftsAt(S.xz + n.xz * 0.3, v, min(deep, 5.5)), 1.0);
    tone = mix(tone, max(tone, 0.6), 0.9 * beams); // (no paler than emerald)
  } else beams = 0.0;
  vec3 scat = ramp(tone) * mix(0.42, 1.0, sunLit);
  vec3 col = bedc * trans + scat * (1.0 - tA) * (1.0 + 0.22 * beams);
  float milk = st.a * (1.0 - uDeep.w) * (1.0 - 0.25 * steel) * smoothstep(0.0, 0.15, under);
  col = mix(col, mix(ramp(0.52), ramp(0.9), 0.35) * mix(0.5, 1.0, sunLit), 0.62 * milk);

  // ---- what it mirrors ----
  vec3 r = reflect(v, n);
  r.y = max(r.y, 0.03);
  r = normalize(r);
  vec3 sky = mix(mix(uBg, ramp(0.8), 0.25), uSky, smoothstep(0.04, 0.6, r.y));
  sky = skyTurn(sky, normalize(vec3(r.x, r.y * 0.5, r.z)));
  vec4 rc = reflSmear(reflUv(vec3(S.x, L, S.z) + r * 1.2) + pg * 0.003 * uClear.w * pK - slope * 0.02, 3.0 + 30.0 * amp);
  if (uDeep.w > 0.0) { // (about the ice both take on the water's own hue: white ice, and a warm sky, went brown over the navy)
    sky = mix(sky, dot(sky, vec3(0.3, 0.55, 0.15)) * vec3(0.8, 0.96, 1.2), 0.75 * smoothstep(-0.05, 0.25, sky.r - sky.b)) * mix(vec3(1.0), vec3(0.7, 0.93, 1.0), uDeep.w);
    rc.rgb *= mix(vec3(1.0), vec3(0.5, 0.92, 1.0), uDeep.w);
  }
  vec3 refl = sky * (1.0 - rc.a) + rc.rgb;
  float cosT = clamp(dot(-v, n), 0.0, 1.0), F = mix(uWater.z, uWater.w, pow(1.0 - cosT, 4.0));
  F = mix(F, min(1.0, F * 1.3 + 0.05 + 0.12 * uDeep.w), rc.a * uReflK.x);
  float sunward = 0.5 + 0.5 * dot(normalize(r.xz + vec2(1e-5)), normalize(uSkySun.xz + vec2(1e-5)));
  F = min(1.0, F + 0.08 * mix(0.35, 1.0, smoothstep(0.4, 0.8, 1.0 + v.y)) * min(uSkyK.x, 1.5) * sunward * sunward * sunward * (1.0 - smoothstep(0.1, 0.4, uSkySun.y)) * (1.0 - rc.a));
  float gz = mix(0.3, 1.0, smoothstep(0.3, 0.75, 1.0 + v.y)), pU = min(pS, 1.0) * smoothstep(0.02, 0.3, under);
  float Fp = mix(F, mix(F * mix(1.0, 0.6, gz), min(1.0, F + 0.16 * gz), p1), pU);
  col = mix(col, refl, clamp(Fp, 0.0, 1.0) * smoothstep(0.0, 0.03, under));
  col *= 1.0 - 0.1 * pLow * pU;
  // the sun in it, and its path, or the moon's
  vec3 hv = normalize(uSunDir - v);
  vec2 need = hv.xz / max(hv.y, 0.05), off = need - n.xz / max(n.y, 0.2) * 1.8;
  float sg = 0.11 + 0.05 * min(uWater2.x, 1.5) + 0.04 * min(uRain.z, 1.0);
  float wash = exp(-dot(need, need) / (2.5 * sg * sg)), face = exp(-dot(off, off) / (2.0 * sg * sg)), lowL = max(1.0 - smoothstep(0.12, 0.42, uSunDir.y), uReflK.w);
  float glade = (0.38 * wash + 0.24 * smoothstep(0.55 - aa * 2.0, 0.7 + aa * 2.0, face)) * lowL;
  col = mix(col, uSkyC.rgb, min(glade * uReflK.z * mix(1.0, 0.5, uReflK.w), 0.9) * sun * lit * uKey.x * (1.0 - rc.a));

  // ---- rain, the cursor's wake, and the foam over it all ----
  vec3 crest = mix(sky, ramp(0.97), 0.4);
  col = mix(col, crest, min(dr.z * 0.35, 0.5) * rf);
  col = mix(col, mix(ramp(0.98), vec3(1.0), 0.3 * dayK), min(dr.w, 1.0) * mix(0.5, 0.8, dayK) * rf);
  col = mix(col, crest, clamp(length(wv.xy) * uWaveK2.y * 0.5, 0.0, 0.4));
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, vec3(l) * vec3(0.96, 1.0, 1.04), steel * 0.4);
  vec3 white = mix(ramp(0.99), vec3(1.0), 0.72 * dayK) * mix(0.8, 1.0, sun * lit) * mix(vec3(0.95, 0.99, 1.04), vec3(1.0), sun);
  float turned = (1.0 - smoothstep(0.45, 1.0, dot(n, uSunDir) / max(uSunDir.y, 0.15))) * sun * uKey.x;
  col = mix(col, white * mix(mix(vec3(0.88, 0.95, 0.98), vec3(0.985, 0.995, 1.0), solid), vec3(0.72, 0.83, 0.93), 0.7 * turned), foam * mix(0.78, 0.96, solid));
  // by night what stirs it lights it
  if (uGlow.w > 0.0) {
    float here = smoothstep(0.25, 0.8, wNoiseT(rest * 0.55 + 3.0, uTime * 0.12));
    float bloom = (foam * mix(0.16, 0.78, smoothstep(0.35, 1.0, F0)) + 0.55 * milk) * mix(0.35, 1.0, here) + 0.12 * exp(-abs(deep - 0.3) * 2.6) * smoothstep(0.35, 0.75, wNoiseT(rest * 1.1, uTime * 0.25));
    col *= 1.0 - 0.4 * uGlow.w * foam;
    col += uGlow.rgb * uGlow.w * (bloom + min(length(wv.xy) * uWaveK2.y, 0.6));
  }

  float edge = smoothstep(0.86, 1.0, length(S.xz - uGroundOrigin) / uGroundR), fog = 1.0 - exp(-max(tw - uLight2.w, 0.0) * uLight2.z);
  col = mix(col, uBg, max(fog, edge));
  col = mix(behind, col, cov * mix(thin, smoothstep(0.0, 0.012, body), foam));
  if (part) col = max(sc.rgb + (1.0 - sc.a) * (col - behind), 0.0);
  o = vec4(marshAir(col, v, tw), 1.0);
}
`
