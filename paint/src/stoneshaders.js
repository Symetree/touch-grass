import { LOOPS, TNOISE, FIELDS, SEEN } from './shaders.js'
import { PLANES, BODIES } from './rockkinds.js'

// The rocks' shaders (stones.js): how a shape is worked out from its recipe (rockkinds.js), how it is kept, and how it is painted.

// ---- a shape ------------------------------------------------------------------------------------------------
// It is worked out once and kept as a picture: how far out it reaches along each of a fan of rays. The ones at the picture's edge leave its foot, out along the
// ground, and those further in leave from higher up and steeper, to straight up in the middle: so they meet its sides about square on, and a step in
// them shows, where from one point at its foot half of its steps would be hidden behind others. In a flat shape they start further out from its axis, too (flat: how far,
// for those at the edge), so its wide top is seen from over it. stoneRay gives the ray of a point of that picture (e: -1 .. 1 both ways): where it starts, and its
// way; no two of them cross. p: a point as that sees it, 1 to each side and 1 up; r: the same in its true proportions, 1 m high.
// (keep in step with stones.js: reach)
export const RAY_S = 0.55, RAY_C = 0.4 // (how high up they start, and how soon)
const RAYS = /* glsl */ `
#define NPL ${PLANES}
#define NBO ${BODIES}
#define NUM (NPL * NBO)
#define RAY_S ${RAY_S.toFixed(3)}
#define RAY_C ${RAY_C.toFixed(3)}
void stoneRay(vec2 e, float flat1, out vec3 from, out vec3 d) {
  vec2 p = vec2(e.x + e.y, e.x - e.y) * 0.5;
  float far = min(abs(p.x) + abs(p.y), 1.0), y = 1.0 - far, l = max(length(p), 1e-5);
  d = normalize(vec3(p.x, y, p.y));
  from = vec3(p.x / l * flat1 * far, RAY_S * y / (y + RAY_C * l), p.y / l * flat1 * far);
}
// the point r out along the ray of e
vec3 stoneOut(vec2 e, float flat1, float r) { vec3 a, d; stoneRay(e, flat1, a, d); return a + d * r; }
`
const STONE = LOOPS + TNOISE + RAYS + /* glsl */ `
uniform highp sampler2D uForm; // a row to a shape: NBO bodies of NPL planes, then its numbers (rockkinds.js: shapeTable)
uniform int uShape;
vec4 row(int i) { return texelFetch(uForm, ivec2(i, uShape), 0); }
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
    float w = exp(-20.0 * dot(at, at));
    sw += w;
    sum += w * (dot(at, g / max(length(g), 0.05)) + 0.5 * (fh(i + c, s + 6) - 0.5));
  }
  return sum / max(sw, 1e-6);
}
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// where joint j of the set ax lies (they lie unevenly)
float jointAt(int j, int ax, float uneven, int s) { return float(j) + 0.9 * uneven * (ihash(ivec2(j * 3 + ax, s + 71)) - 0.5); }
// (what stone() found where it was last asked: which of its planes lies nearest, and which block between its joints it is in)
int aPlane;
ivec3 aBlock;
// How far r lies outside the shape, about; less than 0 inside.
// The rock is what its planes leave (its outline), broken along its joints: three sets of them cut it into blocks, and a block is there or
// gone as a whole, by where its middle lies to the outline (K.x: how far that goes. 0: the outline is worn across them all, 1: only whole
// blocks). So its faces come to lie along the joints, and its edges step, as rock's do
float stone(vec3 r) {
  vec4 A0 = row(NUM), J1 = row(NUM + 4), J2 = row(NUM + 5), J3 = row(NUM + 6), CH = row(NUM + 7), HU = row(NUM + 8), FL = row(NUM + 9), K = row(NUM + 10), TH = row(NUM + 11);
  int s = int(A0.w + 0.5);
  vec3 way = vec3(fn(r * 2.1, s), fn(r * 2.1 + 9.7, s + 1), fn(r * 2.1 + 19.1, s + 2)) - 0.5, q = r + J3.z * way, g = r + 0.4 * J3.z * way;
  q.xz *= 1.0 + HU.z * (1.0 - smoothstep(0.0, HU.w, q.y)); // (its foot eaten in)
  // ---- the block it is in: up through the beds first, then along them and across, each bed's joints shifted against the last one's ----
  ivec3 c = ivec3(0);
  vec3 e = vec3(9.0), mid = q;
  int n = LOOP_N(uForm, 3);
  for (int i = 0; i < n; i++) {
    int ax = (i + 2) % 3;
    vec4 J = row(NUM + 1 + ax);
    float x = dot(g, J.xyz) / J.w + (ax == 2 ? 0.0 : 0.25 + 0.5 * ihash(ivec2(ax, s + 59)) + J1.y * ihash(ivec2(c.z * 7 + ax * 31, s + 61))); // (none runs right through its middle)
    int j = int(floor(x));
    j += x < jointAt(j, ax, J1.x, s) ? -1 : x > jointAt(j + 1, ax, J1.x, s) ? 1 : 0; // (it may be past the one that should bound it)
    // (every other joint may never have opened: what it would part is one block, so some are twice as large as others any way)
    bool odd = (j & 1) == 1;
    bool one = ihash(ivec2((odd ? j : j + 1) * 5 + ax, s + 67 + (ax == 2 ? 0 : c.z * 13))) < TH.y;
    if (one && odd) j--;
    float a = jointAt(j, ax, J1.x, s), b = jointAt(j + (one ? 2 : 1), ax, J1.x, s);
    c[ax] = j;
    e[ax] = min(x - a, b - x) * J.w;
    mid += J.xyz * (0.5 * (a + b) - x) * J.w;
  }
  aBlock = c;
  float own = fh(c, s + 83), gone = step(fh(c, s + 89), J2.x), bed = ihash(ivec2(c.z, s + 97));
  float inset = J1.z * (2.0 * own - 1.0) + J1.w * (2.0 * bed - 1.0) + J2.y * gone;
  // ---- its outline ----
  vec3 at = mix(q, mid, K.x);
  float groove = FL.x > 0.0 ? FL.x * 2.0 * (fn(vec3(dot(r, row(NUM + 1).xyz) * FL.y, r.y * 0.6, dot(r, row(NUM + 2).xyz) * FL.y), s + 95) - 0.5) : 0.0;
  float m = 1e3, f = -1e3, most = -1e3;
  int id = 0;
  n = LOOP_N(uForm, NBO * NPL + 1);
  for (int i = 0; i < n; i++) {
    if (i % NPL == 0) {
      if (f > -1e2) {
        if (f < m) aPlane = id;
        m = smin(m, f, max(J3.w, 1e-3));
      }
      f = most = -1e3;
      if (i == NBO * NPL) break;
    }
    vec4 pl = row(i);
    if (pl.w > 50.0) continue;
    float d = dot(pl.xyz, at) - pl.w + groove * (1.0 - abs(pl.y));
    if (d > most) { most = d; id = i; }
    f = -smin(-f, -d, max(J3.y, 1e-3));
  }
  m = m / (1.0 - 0.75 * K.x) + inset + TH.x * dot(clamp(q - mid, -0.3, 0.3), 2.0 * vec3(fh(c, s + 103), fh(c, s + 104), fh(c, s + 105)) - 1.0); // (and each block's face is tipped its own way)
  // ---- its joints: each block's edges worn round, and here and there one gaping ----
  float least = min(e.x, min(e.y, e.z)), bev = J2.z * mix(0.25, 1.0, smoothstep(0.38, 0.62, fn(r * 2.3 + 11.0, s + 109))); // (plain here, closed there)
  m = max(m, length(max(bev - e, 0.0)) + min(bev - least, 0.0) - bev);
  m = max(m, min(J2.w * smoothstep(0.36, 0.62, fn(r * 3.1 + 5.0, s + 101)) - least, m + J3.x));
  // ---- broken faces, hollows; rolled round; and its foot ends in a face, not in a feather edge ----
  m -= CH.x * chip(r * CH.z, s + 11) + 0.6 * CH.y * chip(r * CH.w, s + 23);
  if (HU.x > 0.0) m += HU.x * smoothstep(0.52, 0.8, fn(r * HU.y, s + 107)) * smoothstep(0.08, 0.3, r.y) * (1.0 - smoothstep(0.7, 0.95, r.y));
  if (FL.z > 0.0) m = mix(m, (length((q - vec3(0.0, 0.42, 0.0)) / vec3(A0.x, 0.58, A0.z)) - 1.0) * 0.58, FL.z);
  return -smin(-m, 1.04 - length(r.xz / A0.xz), 0.1);
}
// How far out the surface lies the way of d, looked for from hi in to lo, a look at a time (as formations.js has it): so whoever looks calls
// stone() in one place only, as the compiler pastes it in wherever it is called
#define OUT_LOOKS 8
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
export const stonePointFrag = STONE.replace('uniform int uShape;', 'int uShape = 0;') + /* glsl */ `
uniform int uSide; // points to a side
out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  uShape = t.y / uSide;
  vec3 a, d, asp = row(NUM).xyz;
  stoneRay(vec2(t.x, t.y % uSide) / float(uSide - 1) * 2.0 - 1.0, row(NUM + 9).w, a, d);
  Out k = outFrom(1.9, 0.02, 94);
  int n = LOOP_N(uForm, 94 + OUT_LOOKS);
  for (int i = 0; i < n && !outDone(k); i++) outSaw(k, stone((a + d * outAt(k)) * asp));
  float r = 0.5 * (k.a + k.b);
  o = vec4(a + d * r, r);
}
`
// how far out it lies, as finely as its skin is kept (looked for only about where its points have it)
export const stoneDepthFrag = STONE + /* glsl */ `
uniform int uSide;
uniform highp sampler2D uFormP;
out vec4 o;
void main() {
  vec2 e = gl_FragCoord.xy / float(uSide) * 2.0 - 1.0;
  int N = textureSize(uFormP, 0).x;
  ivec2 t = clamp(ivec2((e * 0.5 + 0.5) * float(N - 1) + 0.5), ivec2(0), ivec2(N - 1));
  float r0 = 9.0, r1 = 0.0;
  int n = LOOP_N(uForm, 9);
  for (int i = 0; i < n; i++) {
    float x = texelFetch(uFormP, clamp(t + ivec2(i % 3, i / 3) - 1, ivec2(0), ivec2(N - 1)) + ivec2(0, uShape * N), 0).a;
    r0 = min(r0, x);
    r1 = max(r1, x);
  }
  vec3 a, d, asp = row(NUM).xyz;
  stoneRay(e, row(NUM + 9).w, a, d);
  Out k = outFrom(r1 + 0.04, max(r0 - 0.04, 0.01), 18);
  n = LOOP_N(uForm, 18 + OUT_LOOKS);
  for (int i = 0; i < n && !outDone(k); i++) outSaw(k, stone((a + d * outAt(k)) * asp));
  o = vec4(0.5 * (k.a + k.b), 0.0, 0.0, 1.0);
}
`
// Where the picture jumps, from the rim of a block to what lies far behind it, it is eased: filled in from the rim down at a steep slope (uSteep: m in for each m along), over a few passes, each
// looking half as far as the last (uStep texels). What is drawn there would be a sliver stretched from the one to the other
export const stoneEaseFrag = /* glsl */ `
uniform highp sampler2D uDepthMap;
uniform float uSteep;
uniform int uStep;
out vec4 o;
void main() {
  ivec2 n = textureSize(uDepthMap, 0), t = ivec2(gl_FragCoord.xy);
  float r = texelFetch(uDepthMap, t, 0).r, was = r;
  for (int i = 0; i < 9; i++) {
    ivec2 a = ivec2(i % 3, i / 3) - 1;
    r = max(r, texelFetch(uDepthMap, clamp(t + a * uStep, ivec2(0), n - 1), 0).r - uSteep * was * length(vec2(a)) * float(uStep) * 3.1416 / float(n.x));
  }
  o = vec4(r, 0.0, 0.0, 1.0);
}
`
// (then smoothed a little, and more on those slopes: the rim they come down from runs over the texels in steps, and each step went on down as a rib. Those twice, uStep 1 and 0:
// what a few looks about a jump say is itself uneven from texel to texel)
export const stoneSmoothFrag = /* glsl */ `
uniform highp sampler2D uDepthMap, uRawMap; // (as eased, and as it was)
uniform int uStep;
out vec4 o;
void main() {
  ivec2 n = textureSize(uDepthMap, 0), t = ivec2(gl_FragCoord.xy);
  float near = 0.0, wide = 0.0, all = 0.0, filled = 0.0, turn = 0.4, k = float(n.x) / 768.0;
  for (int i = 0; i < 9; i++) {
    ivec2 a = ivec2(i % 3, i / 3) - 1;
    near += (2.0 - abs(float(a.x))) * (2.0 - abs(float(a.y))) / 16.0 * texelFetch(uDepthMap, clamp(t + a * uStep, ivec2(0), n - 1), 0).r;
  }
  float lo = near, hi = near;
  for (int i = 0; i < 20; i++) { // (how much of what lies about it was filled in; or how steeply it falls away there)
    float q = (float(i) + 0.5) / 20.0;
    vec2 a = vec2(cos(turn), sin(turn)) * 7.0 * k * sqrt(q);
    ivec2 g = clamp(t + ivec2(round(a)), ivec2(0), n - 1);
    turn += 2.39996;
    float r = texelFetch(uDepthMap, g, 0).r;
    filled += smoothstep(0.002, 0.012, r - texelFetch(uRawMap, g, 0).r) / 20.0;
    lo = min(lo, r);
    hi = max(hi, r);
  }
  filled = max(smoothstep(0.02, 0.3, filled), smoothstep(1.3, 2.4, (hi - lo) / (max(near, 0.05) * 14.0 * k * 3.1416 / float(n.x))));
  for (int i = 0; i < 28 && filled > 0.0; i++) {
    float q = (float(i) + 0.5) / 28.0, w = 1.0 - q;
    vec2 a = vec2(cos(turn), sin(turn)) * 9.0 * k * sqrt(q);
    turn += 2.39996;
    wide += w * texelFetch(uDepthMap, clamp(t + ivec2(round(a)), ivec2(0), n - 1), 0).r;
    all += w;
  }
  o = vec4(mix(near, wide / max(all, 1e-3), filled), 0.0, 0.0, 1.0);
}
`
// and its mesh points, out of that: each over what lies nearer to it than to the next, so an edge that crosses them at a slant comes out straight, not in teeth
export const stoneMeshFrag = RAYS + /* glsl */ `
uniform highp sampler2D uDepthMap, uForm;
uniform int uShape, uSide;
out vec4 o;
void main() {
  vec2 e = vec2(ivec2(gl_FragCoord.xy) - ivec2(0, uShape * uSide)) / float(uSide - 1);
  int n = textureSize(uDepthMap, 0).x;
  float r = 0.0, all = 0.0, cell = float(n) / float(uSide - 1);
  for (int i = 0; i < 25; i++) {
    vec2 a = vec2(i % 5, i / 5) - 2.0;
    float w = (3.0 - abs(a.x)) * (3.0 - abs(a.y));
    r += w * texelFetch(uDepthMap, clamp(ivec2(e * float(n) + 0.45 * cell * a), ivec2(0), ivec2(n - 1)), 0).r;
    all += w;
  }
  r /= all;
  o = vec4(stoneOut(e * 2.0 - 1.0, texelFetch(uForm, ivec2(NUM + 9, uShape), 0).w, r), r);
}
`
// Its skin, worked out from that picture alone, so it is always of the very surface that is drawn: which way it faces (xy, folded out: as formSkinFrag), how
// worn an edge (over 0) or how deep a crease it is (under 0), and how much of the sky it sees
export const stoneSkinFrag = LOOPS + RAYS + /* glsl */ `
uniform highp sampler2D uDepthMap, uForm;
uniform int uShape, uSide;
uniform float uSpan; // how many texels a finger's breadth of it takes (0.01 of its height)
out vec4 o;
vec3 asp;
float flat1;
// (t: in the skin's texels. The picture of how far out it reaches is finer than that: a crack no wider than one of them would come and go along its length)
float outThere(vec2 t) {
  int n = textureSize(uDepthMap, 0).x;
  vec2 g = clamp(t / float(uSide) * float(n) - 0.5, vec2(0.0), vec2(float(n) - 1.001)), f = fract(g);
  ivec2 i = ivec2(g);
  return mix(mix(texelFetch(uDepthMap, i, 0).r, texelFetch(uDepthMap, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uDepthMap, i + ivec2(0, 1), 0).r, texelFetch(uDepthMap, i + ivec2(1, 1), 0).r, f.x), f.y);
}
vec3 at(vec2 t) {
  t = clamp(t, vec2(0.5), vec2(float(uSide) - 0.5));
  return stoneOut(t / float(uSide) * 2.0 - 1.0, flat1, outThere(t)) * asp;
}
void main() {
  asp = texelFetch(uForm, ivec2(NUM, uShape), 0).xyz;
  flat1 = texelFetch(uForm, ivec2(NUM + 9, uShape), 0).w;
  vec2 t = gl_FragCoord.xy;
  vec3 p = at(t), dx = vec3(0.0), dy = vec3(0.0);
  int n = LOOP_N(uForm, 6);
  for (int i = 0; i < n; i++) {
    float k = float(i % 3) - 1.0, w = k == 0.0 ? 2.0 : 1.0;
    if (i < 3) dx += w * (at(t + vec2(1.0, k)) - at(t + vec2(-1.0, k))); else dy += w * (at(t + vec2(k, 1.0)) - at(t + vec2(k, -1.0)));
  }
  vec3 nr = normalize(cross(dy, dx));
  vec3 from, way;
  stoneRay(t / float(uSide) * 2.0 - 1.0, flat1, from, way);
  if (dot(nr, way * asp) < 0.0) nr = -nr;
  // round it, near and far: what rises over its own plane keeps the sky off it; where all falls away it is an edge
  float bend = 0.0, all = 0.0, shut = 0.0, turn = 0.7;
  n = LOOP_N(uForm, 44);
  for (int i = 0; i < n; i++) {
    float q = (float(i) + 0.5) / 44.0, R = uSpan * mix(1.2, 26.0, q * q);
    vec3 v = at(t + R * vec2(cos(turn), sin(turn))) - p;
    float l = length(v), up = dot(v, nr) / max(l, 1e-4);
    turn += 2.39996;
    if (i < 26) { float w = exp(-l * l * 120.0); bend += w * up; all += w; }
    shut += max(up - 0.06, 0.0) * (1.0 - smoothstep(0.1, 0.5, l));
  }
  bend /= max(all, 9.0); // (where it falls away steeply under the ray few of them are near enough to tell, and each texel had it otherwise)
  float edge = bend < 0.0 ? smoothstep(0.13, 0.45, -bend) : -smoothstep(0.1, 0.46, bend); // (only where faces truly meet: with every slight bend drawn it lay under a net of lines)
  vec3 f = normalize(nr * asp);
  f /= abs(f.x) + abs(f.y) + abs(f.z);
  vec2 g = f.y >= 0.0 ? f.xz : (1.0 - abs(f.zx)) * vec2(f.x >= 0.0 ? 1.0 : -1.0, f.z >= 0.0 ? 1.0 : -1.0);
  o = vec4(g, edge, clamp(1.0 - 2.6 * shut / 44.0, 0.0, 1.0));
}
`
// and its markings, all 0..1: x a tone for each of its blocks and faces (with bands: for each bed), y a broad noise, z one drawn out down its sides, w a fine one
export const stoneMarkFrag = STONE + /* glsl */ `
uniform highp sampler2D uDepthMap;
uniform int uSide;
out vec4 o;
void main() {
  vec4 K = row(NUM + 10), A0 = row(NUM);
  int s = int(A0.w + 0.5);
  vec3 asp = A0.xyz, p = vec3(0.0);
  float tone = 0.0, bed = 0.0;
  int n = LOOP_N(uForm, 9);
  for (int i = 0; i < n; i++) {
    // (over the texels round it: where one face goes over into the next so does the tone, the softer the rounder the rock)
    float a = float(i) * 2.39996, R = i == 0 ? 0.0 : (1.0 + 60.0 * row(NUM + 6).y * float(uSide) / 384.0 * 0.3) * sqrt(float(i) / 8.0);
    vec2 t = clamp(gl_FragCoord.xy + R * vec2(cos(a), sin(a)), vec2(0.5), vec2(float(uSide) - 0.5));
    vec3 q = stoneOut(t / float(uSide) * 2.0 - 1.0, row(NUM + 9).w, max(texelFetch(uDepthMap, ivec2(t / float(uSide) * float(textureSize(uDepthMap, 0).x)), 0).r - 0.012, 0.0)) * asp;
    if (i == 0) p = q;
    stone(q);
    tone += 0.55 * fh(aBlock, s + 131) + 0.45 * ihash(ivec2(aPlane, s + 137));
    bed += ihash(ivec2(aBlock.z, s + 139));
  }
  tone /= 9.0;
  bed /= 9.0;
  vec2 F = K.zw; // (how many of the broad and of the fine to its height)
  float broad = 0.68 * fn(p * F.x, s + 151) + 0.32 * fn(p * F.x * 2.3 + 3.0, s + 152), fine = 0.62 * fn(p * F.y, s + 153) + 0.38 * fn(p * F.y * 2.2 + 7.0, s + 154);
  float down = 0.6 * fn(vec3(p.x * F.y * 0.9, p.y * F.x * 0.5, p.z * F.y * 0.9), s + 155) + 0.4 * fn(vec3(p.x * F.y * 2.0, p.y * F.x, p.z * F.y * 2.0), s + 156);
  // (noise keeps to the middle: spread it)
  o = vec4(clamp(mix(tone, bed, K.y), 0.0, 1.0), clamp(vec3(mix(broad, bed, 0.45 * K.y), down, fine) * 1.7 - 0.35, 0.0, 1.0));
}
`

// ---- drawn --------------------------------------------------------------------------------------------------
// One instance per rock: iA where its foot is (xyz) and its turn; iB its half length, height, half width and its shape (its row); iC how far it
// leans (m for each m up, along it and across), whether it is mirrored, its hash. A mesh point is a texel of its shape's points
export const STAND = /* glsl */ `
in vec4 iA, iB, iC;
uniform highp sampler2D uFormP;
vec3 standAt(out vec3 p) {
  int N = textureSize(uFormP, 0).x;
  p = texelFetch(uFormP, ivec2(position.xy + 0.5) + ivec2(0, int(iB.w + 0.5) * N), 0).xyz;
  float h = p.y * iB.y, a = p.x * iB.x + iC.x * h, b = p.z * iC.z * iB.z + iC.y * h, c = cos(iA.w), s = sin(iA.w);
  return iA.xyz + vec3(a * c - b * s, h, a * s + b * c);
}
`
// what lies or grows on it (rockkinds.js: COATS; stones.js: wear), five numbers of four to each, the lowest first
export const COATED = /* glsl */ `
#define NCOAT 5
uniform vec4 uCoat[NCOAT * 5];
uniform int uCoats;
// how far over its line coat i is here. n: the way the stone faces, h: m over the ground, S: its skin's (z: edge or crease), M: its markings, own: this rock's share
float coatAt(int i, vec3 n, float h, vec4 S, vec4 M, float own) {
  vec4 a = uCoat[i * 5], b = uCoat[i * 5 + 1], d = uCoat[i * 5 + 2], g = uCoat[i * 5 + 4];
  return a.x * n.y + dot(a.yz, n.xz) + a.w * exp(-max(h, 0.0) / b.x) + b.y * max(-S.z, 0.0) + b.z * max(S.z, 0.0) + b.w * (M.y - 0.5) + d.x * (M.w - 0.5)
    + g.w * (M.z - 0.5) * (1.0 - abs(n.y)) + d.w * (own - 0.5) - d.y + (g.z - 1.0) * 1.6;
}
// (each rock has its own share of each: the first as it was placed, the others by its hash)
float shareOf(int i, float first, float hash) { return i == 0 ? first : fract(hash * (7.31 + 6.17 * float(i)) + 0.37 * float(i)); }
// which way it faces, out of its own frame into the world (vB, vC: iB, iC; turn: the cosine and sine of its turn)
vec3 facing(vec2 f, vec4 B, vec4 C, vec2 turn) {
  vec3 n = vec3(f.x, 1.0 - abs(f.x) - abs(f.y), f.y);
  float under = max(-n.y, 0.0);
  n.x += n.x >= 0.0 ? -under : under;
  n.z += n.z >= 0.0 ? -under : under;
  n = vec3(n.x / B.x, n.y / B.y, C.z * n.z / B.z);
  n.y -= C.x * n.x + C.y * n.z;
  n.xz = mat2(turn.x, turn.y, -turn.y, turn.x) * n.xz;
  return normalize(n);
}
`
// ---- a headland's drop: one sheet of rock, all along its rim (cliff.js) -----------------------------------------------------
export const NCP = 10 // planes to a piece
export const WALL_TALL = 15 // (m: how high a canyon's walls stand, about)
// Along the rim s (m), up y (0: the land there), out a (0: the rim). A row of the picture is a ray: from where, and which way (in y and a). The first come up out of the ground behind the rim, then
// they turn over the shoulder, and from there down all go out and up
const SHEET = LOOPS + TNOISE + /* glsl */ `
#define NCP ${NCP}
uniform highp sampler2D uForm, uBins, uLine; // its pieces (a row to each: their planes; then where along the rim, half its width, how round its edges are worn, its hash), which of them reach over each metre, the rim (its points and which way is out; how it bends)
uniform float uLong; // how long it is (m)
uniform vec4 uFall; // where a river falls over it: how far along (m), how wide the hollow behind that is, x, z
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
#ifdef WALL
// A canyon's wall, the other way up (canyon.js): out of the sand at its foot (y 0), in even rays out and a little up, close together low down where one comes near; round over its crest; and back over its top
#define TALL ${WALL_TALL.toFixed(1)}
void sheetRay(float v, out vec2 from, out vec2 way) {
  float f = clamp(v / 0.84, 0.0, 1.0), g = clamp((v - 0.84) / 0.05, 0.0, 1.0), h = clamp((v - 0.89) / 0.11, 0.0, 1.0), turn = mix(0.55, 1.5708, g);
  way = vec2(sin(turn), cos(turn));
  from = vec2(-7.6 + 8.4 * f + (TALL - 5.1) * f * f * f, -8.0 - 9.0 * h);
}
#else
void sheetRay(float v, out vec2 from, out vec2 way) {
  float turn = mix(1.5708, 0.68, clamp((v - 0.06) / 0.24, 0.0, 1.0)), d = clamp((v - 0.3) / 0.42, 0.0, 1.0), e = clamp((v - 0.72) / 0.28, 0.0, 1.0);
  way = vec2(sin(turn), cos(turn));
  from = vec2(-1.6 - 7.4 * d - 7.0 * e - 19.0 * e * e, -1.4 - 1.6 * (1.0 - min(v / 0.06, 1.0)));
}
#endif
`
export const cliffShapeFrag = FIELDS + SHEET + /* glsl */ `
out vec4 o;
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// broken faces: a point to a cell, and round each the surface cut off flat its own way (as STONE has it)
float chip(vec3 p, int s) {
  vec3 fl = floor(p), f = p - fl;
  ivec3 i = ivec3(fl);
  float sw = 0.0, sum = 0.0;
  int n = LOOP_N(uForm, 27);
  for (int k = 0; k < n; k++) {
    ivec3 c = ivec3(k % 3, (k / 3) % 3, k / 9) - 1;
    vec3 at = f - vec3(c) - 0.12 - 0.76 * vec3(fh(i + c, s), fh(i + c, s + 1), fh(i + c, s + 2));
    vec3 g = vec3(fh(i + c, s + 3), fh(i + c, s + 4), fh(i + c, s + 5)) - 0.5;
    float w = exp(-20.0 * dot(at, at));
    sw += w;
    sum += w * (dot(at, g / max(length(g), 0.05)) + 0.5 * (fh(i + c, s + 6) - 0.5));
  }
  return sum / max(sw, 1e-6);
}
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(${'4096.0, 512.0'}), from, way;
  float s = uv.x * uLong;
  sheetRay(uv.y, from, way);
  // (nothing in it runs quite straight)
  vec3 q0 = vec3(s, from.x + 1.6, 0.0);
  float ws = s + 0.7 * (fn(q0 * 0.36, 3) - 0.5) + 0.2 * (fn(q0 * 1.3, 4) - 0.5), wy = 0.5 * (fn(q0 * 0.4 + 7.0, 5) - 0.5) + 0.14 * (fn(q0 * 1.5 + 3.0, 6) - 0.5);
  vec2 at = from + vec2(wy, 0.0);
  // ---- how far out the outermost of its pieces comes along the ray; and the wall they all stand in ----
  float t = smin((-0.2 - from.x) / way.x, (-1.1 - 0.08 * from.x - from.y) / (way.y + 0.08 * way.x + 1e-4), 0.2), hash = 0.37, edge = 0.0;
  int bin = clamp(int(floor(ws)), 0, textureSize(uBins, 0).y - 1), nb = textureSize(uBins, 0).x;
  int n = LOOP_N(uForm, 28);
  for (int i = 0; i < n; i++) {
    int id = int(texelFetch(uBins, ivec2(min(i, nb - 1), bin), 0).r + 0.5);
    if (id < 0 || i >= nb || texelFetch(uBins, ivec2(i, bin), 0).r < 0.0) break;
    vec4 K = texelFetch(uForm, ivec2(NCP, id), 0);
    float t0 = -1e3, t1 = 1e3;
    int m = LOOP_N(uForm, NCP);
    for (int k = 0; k < m; k++) {
      vec4 pl = texelFetch(uForm, ivec2(k, id), 0);
      float d = pl.w - pl.x * (ws - K.x) - dot(pl.yz, at), r = dot(pl.yz, way);
      if (r > 1e-3) t1 = smin(t1, d / r, K.z); else if (r < -1e-3) t0 = max(t0, d / r); else if (d < 0.0) t1 = -1e3;
    }
    if (t1 > t0 && t1 > t) { t = t1; hash = K.w; }
  }
  // ---- its lesser joints: each piece parted into blocks, one standing back a little from the next, with a crack here and there between them ----
  vec3 q = vec3(ws, at.x + way.x * t, at.y + way.y * t);
  float wide = mix(0.8, 2.0, fract(hash * 17.3)), tall = mix(1.5, 3.8, fract(hash * 31.7));
  float gx = (q.x + (fract(hash * 7.1) - 0.5) * 0.5 * q.y + 0.5 * (fn(q * 0.8 + 5.0, 11) - 0.5)) / wide + hash * 9.0;
  int cx = int(floor(gx)), sd = int(hash * 977.0);
  float gy = (q.y + (fract(hash * 11.3) - 0.5) * 0.5 * q.x + 0.4 * (fn(q * 0.7 + 15.0, 12) - 0.5)) / tall + 3.0 * ihash(ivec2(cx, sd));
  int cy = int(floor(gy));
  float b = ihash(ivec2(cx * 7 + cy * 31, sd + 5)), ex = min(fract(gx), 1.0 - fract(gx)) * wide, ey = min(fract(gy), 1.0 - fract(gy)) * tall, open1 = smoothstep(0.4, 0.62, fn(q * 0.9 + 31.0, 13));
  open1 *= 1.0 - smoothstep(0.74, 0.9, way.x); // (none across the tops: snow has filled them)
  float in1 = 0.2 * b * b + 0.075 * open1 * (1.0 - smoothstep(0.0, 0.1, ex)) + 0.05 * open1 * (1.0 - smoothstep(0.0, 0.09, ey));
#ifdef HOLLOW
  // (behind a fall the spray has hollowed it out)
  float beside = (ws - uFall.x) / uFall.y;
  in1 += smoothstep(-0.9, -0.1, q.z) * 2.6 * exp(-beside * beside) * smoothstep(1.6, 5.5, -q.y) * (1.0 - smoothstep(15.0, 23.0, -q.y));
#endif
  // (hardly any of it back under the snow: that lies on it)
  t -= (in1 + 0.13 * chip(q * 0.85, 21) + 0.045 * chip(q * 2.3, 22) + 0.1 * (fn(q * 0.55, 23) - 0.5)) * max(smoothstep(-1.5, -0.6, q.z), smoothstep(-0.05, 0.15, q.y));
  // ---- and out into the world: off the rim, its rays drawn together where they would cross ----
  vec2 p = from + way * t; // (y, a)
  vec4 L = mix(texelFetch(uLine, ivec2(uv.x * 1023.0, 0), 0), texelFetch(uLine, ivec2(min(uv.x * 1023.0 + 1.0, 1023.0), 0), 0), fract(uv.x * 1023.0));
  float bend = texelFetch(uLine, ivec2(uv.x * 1023.0, 1), 0).r, a = p.y / (1.0 + max(-p.y * bend, 0.0));
  vec2 out1 = normalize(L.zw), xz = L.xy + out1 * a;
  vec4 land = rimPlan(L.xy + out1 * min(a, 0.0));
  o = vec4(xz.x, p.x + land.b + rimSag(land.a), xz.y, 0.55 * hash + 0.45 * b);
}
`
// (then smoothed a little: rock's edges are worn, and what jumps from one texel to the next would come out in teeth)
export const cliffSoftFrag = LOOPS + /* glsl */ `
uniform highp sampler2D uWhere;
out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy), n = textureSize(uWhere, 0) - 1;
  vec4 s = vec4(0.0);
  int m = LOOP_N(uWhere, 25);
  for (int i = 0; i < m; i++) {
    ivec2 a = ivec2(i % 5, i / 5) - 2;
    s += vec2(6.0, 4.0)[abs(a.x) & 1] * vec2(6.0, 4.0)[abs(a.y) & 1] * (abs(a.x) == 2 ? 1.0 / 6.0 : 1.0) * (abs(a.y) == 2 ? 1.0 / 6.0 : 1.0) / 256.0 * texelFetch(uWhere, clamp(t + a, ivec2(0), n), 0);
  }
  o = s;
}
`
// which way it faces (folded out), how worn an edge or how deep a crease it is, how much sky it sees: as stoneSkinFrag
export const cliffSkinFrag = SHEET + /* glsl */ `
uniform highp sampler2D uWhere;
out vec4 o;
vec3 at(vec2 t) { return texelFetch(uWhere, clamp(ivec2(t), ivec2(0), textureSize(uWhere, 0) - 1), 0).xyz; }
void main() {
  vec2 t = gl_FragCoord.xy;
  vec3 p = at(t), dx = vec3(0.0), dy = vec3(0.0);
  int n = LOOP_N(uWhere, 6);
  for (int i = 0; i < n; i++) {
    float k = float(i % 3) - 1.0, w = k == 0.0 ? 2.0 : 1.0;
    if (i < 3) dx += w * (at(t + vec2(1.0, k)) - at(t + vec2(-1.0, k))); else dy += w * (at(t + vec2(k, 1.0)) - at(t + vec2(k, -1.0)));
  }
  vec3 nr = normalize(cross(dx, dy));
  vec2 from, way, size = vec2(textureSize(uWhere, 0)), out1 = texelFetch(uLine, ivec2(t.x / size.x * 1023.0, 0), 0).zw;
  sheetRay(t.y / size.y, from, way);
  if (dot(nr, vec3(out1.x * way.y, way.x, out1.y * way.y)) < 0.0) nr = -nr;
  float bend = 0.0, all = 0.0, shut = 0.0, turn = 0.7;
  n = LOOP_N(uWhere, 60);
  for (int i = 0; i < n; i++) {
    float q = (float(i) + 0.5) / 60.0, R = mix(1.5, 80.0, q * q);
    vec3 v = at(t + R * vec2(cos(turn), sin(turn))) - p;
    float l = length(v), up = dot(v, nr) / max(l, 1e-4);
    turn += 2.39996;
    if (i < 30) { float w = exp(-l * l * 40.0); bend += w * up; all += w; }
    shut += max(up - 0.08, 0.0) * (1.0 - smoothstep(0.6, 2.4, l));
  }
  bend /= max(all, 9.0);
  float edge = bend < 0.0 ? smoothstep(0.13, 0.45, -bend) : -smoothstep(0.1, 0.46, bend);
  vec3 f = nr / (abs(nr.x) + abs(nr.y) + abs(nr.z));
  vec2 g = f.y >= 0.0 ? f.xz : (1.0 - abs(f.zx)) * vec2(f.x >= 0.0 ? 1.0 : -1.0, f.z >= 0.0 ? 1.0 : -1.0);
  o = vec4(g, edge, clamp(1.0 - 2.4 * shut / 60.0, 0.0, 1.0));
}
`
// its markings: as stoneMarkFrag
export const cliffMarkFrag = SHEET + /* glsl */ `
uniform highp sampler2D uWhere;
out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy), n = textureSize(uWhere, 0) - 1;
  vec4 P = texelFetch(uWhere, t, 0);
  float tone = 0.0;
  for (int i = 0; i < 9; i++) tone += texelFetch(uWhere, clamp(t + 2 * (ivec2(i % 3, i / 3) - 1), ivec2(0), n), 0).a / 9.0;
  vec3 p = P.xyz;
#ifdef WALL
  float s = texelFetch(uLine, ivec2(gl_FragCoord.x / float(n.x + 1) * 1023.0, 1), 0).g;
#else
  float s = gl_FragCoord.x / float(n.x + 1) * uLong;
#endif
  float broad = 0.5 * fn(p * 0.32, 151) + 0.5 * fn(p * 0.85 + 3.0, 152), fine = 0.62 * fn(p * 1.2, 153) + 0.38 * fn(p * 2.7 + 7.0, 154);
  float down = 0.6 * fn(vec3(s * 0.8, p.y * 0.1, 3.0), 155) + 0.4 * fn(vec3(s * 1.9, p.y * 0.2, 9.0), 156);
  o = vec4(clamp(tone, 0.0, 1.0), clamp(vec3(broad, down, fine) * 1.7 - 0.35, 0.0, 1.0));
}
`
// its mesh points, each over what lies nearer to it than to the next
export const cliffMeshFrag = LOOPS + /* glsl */ `
uniform highp sampler2D uWhere;
out vec4 o;
void main() {
  ivec2 n = textureSize(uWhere, 0);
  vec2 cell = vec2(4.0, 3.2), at = floor(gl_FragCoord.xy) * vec2(4.0, 3.2);
  vec3 s = vec3(0.0);
  for (int i = 0; i < 9; i++) s += (i == 4 ? 4.0 : i % 2 == 1 ? 2.0 : 1.0) / 16.0 * texelFetch(uWhere, clamp(ivec2(at + 0.45 * cell * (vec2(i % 3, i / 3) - 1.0)), ivec2(0), n - 1), 0).xyz;
  o = vec4(s, 1.0);
}
`
// Broken stone, worked out where it is drawn, in m in the rock's own frame: a picture wrapped round a rock is drawn out wherever the rock turns away
// from it, and a great rock's is coarse; this is as fine and as even on any rock, however large, and from however near it is seen.
// A point to a cell, and each part of the stone goes with the nearest: that is one face. It is tipped its own way (tilt) and has a number of its own (own); at: its point,
// so what is read there is the same all over the face, and changes where the next one begins; gap: how far off that is; fold: whether they meet in a ridge (over 0) or a crease
export const ROUGH = 32 // (points a side of uRough: a power of two)
const CUT = /* glsl */ `
uniform highp sampler3D uRough; // (chance, ${ROUGH} points a side, 0 .. 1: stones.js)
#define ROUGH ${ROUGH}
vec4 chance(ivec3 c) { return texelFetch(uRough, c & (ROUGH - 1), 0); }
// three noises at once, 0 .. 1 (one look: the points between are the card's own work, eased as a noise's are)
vec3 n3(vec3 p) {
  vec3 fl = floor(p), f = p - fl;
  return textureLod(uRough, (fl + f * f * (3.0 - 2.0 * f) + 0.5) / float(ROUGH), 0.0).rgb;
}
struct Face { vec3 at, tilt; float own, gap, fold; };
// (px: how much of a cell a pixel takes: over that a face's edge is drawn even)
Face faceAt(vec3 p, float px) {
  ivec3 b = ivec3(floor(p - 0.5)), c1 = b, c2 = b;
  vec4 s1 = vec4(0.0), s2 = vec4(1.0);
  float d1 = 1e3, d2 = 1e3;
  int n = LOOP_N(uTerrain, 8);
  for (int i = 0; i < n; i++) {
    ivec3 c = b + ivec3(i & 1, (i >> 1) & 1, i >> 2);
    vec4 s = chance(c);
    s.xyz = vec3(c) + 0.5 + 0.74 * (s.xyz - 0.5);
    vec3 v = s.xyz - p;
    float d = dot(v, v);
    if (d < d1) { d2 = d1; s2 = s1; c2 = c1; d1 = d; s1 = s; c1 = c; } else if (d < d2) { d2 = d; s2 = s; c2 = c; }
  }
  vec3 t1 = chance(c1 + ivec3(19, 7, 31)).xyz * 2.0 - 1.0, t2 = chance(c2 + ivec3(19, 7, 31)).xyz * 2.0 - 1.0, e = s1.xyz - s2.xyz;
  float l = max(length(e), 1e-3), gap = (d2 - d1) / (2.0 * l), w = clamp(0.5 + 0.5 * gap / max(px, 1e-4), 0.5, 1.0);
  return Face(mix(s2.xyz, s1.xyz, w), mix(t2, t1, w), mix(s2.w, s1.w, w), gap, dot(t1 - t2, e) / l);
}
`
// Bedded sandstone (BEDS): sand that was laid down in sheets, a set of them at a time, each set at its own slant; the hard sheets stand out and the soft ones are worn back, in lines that run on
// along a wall, round its pillars and on into the next. bedAt: how high up through them q lies (m); bedOf: which bed that is of those about thick (m) thick (x), how far up it (y: 0 .. 1), how thick
// it is (z)
const BED = /* glsl */ `
float bedAt(vec3 q) {
  vec3 w = n3(q / vec3(7.0, 9.0, 7.0) + 2.0) - 0.5, v = n3(q / vec3(1.7, 2.6, 1.7) + 9.0) - 0.5;
  return q.y + 0.045 * q.x - 0.03 * q.z + 1.1 * w.x + 0.13 * v.y;
}
vec3 bedOf(float b, float thick, int salt) {
  float x = b / thick, i = floor(x), a = i + 0.62 * (chance(ivec3(int(i), salt, 3)).x - 0.5), c = i + 1.0 + 0.62 * (chance(ivec3(int(i) + 1, salt, 3)).x - 0.5);
  if (x < a) { c = a; i -= 1.0; a = i + 0.62 * (chance(ivec3(int(i), salt, 3)).x - 0.5); }
  else if (x >= c) { a = c; i += 1.0; c = i + 1.0 + 0.62 * (chance(ivec3(int(i) + 1, salt, 3)).x - 0.5); }
  return vec3(i, (x - a) / (c - a), (c - a) * thick);
}
`
// What lies loose on it (lying.js): r how deep, g how high the stone stands under it, ba how its top slopes. Only on what is seen from above: under is how far
// this lies over that
const LYING = /* glsl */ `
#ifdef LIES
uniform sampler2D uLie, uLie0;
uniform float uLieT; // (how far on it is from uLie0 to uLie)
uniform vec4 uLieR, uLieK; // (its window; how deep it has to be before it covers (m), how softly it ends (m), 1: it is one with what lies on the ground (joinAt), how much shade it throws)
float lieIn(vec2 xz) { return inside(rectUv(xz, uLieR), 0.02); }
vec4 lieAt(vec2 xz) { vec2 uv = rectUv(xz, uLieR); return mix(textureLod(uLie0, uv, 0.0), textureLod(uLie, uv, 0.0), uLieT); }
// the same read more evenly (each point weighs on the sixteen round it): down a steep side its points lie far apart, and what goes by them would have teeth
vec4 lieSmooth(vec2 xz) {
  vec2 n = vec2(textureSize(uLie, 0)), p = rectUv(xz, uLieR) * n - 0.5, i = floor(p), f = p - i, g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0, w3 = f * f * f / 6.0, w1 = 2.0 / 3.0 - 0.5 * f * f * (2.0 - f), w2 = 1.0 - w0 - w1 - w3, a = w0 + w1, b = w2 + w3;
  vec4 u = vec4(i - 0.5 + w1 / a, i + 1.5 + w3 / b), q = u / n.xyxy;
  vec4 s = vec4(0.0);
  int k = LOOP_N(uLie, 4);
  for (int j = 0; j < k; j++) {
    vec2 at = vec2(j % 2 == 0 ? q.x : q.z, j / 2 == 0 ? q.y : q.w);
    s += (j % 2 == 0 ? a.x : b.x) * (j / 2 == 0 ? a.y : b.y) * mix(textureLod(uLie0, at, 0.0), textureLod(uLie, at, 0.0), uLieT);
  }
  return s;
}
float onTop(float under, float deep) { return smoothstep(-0.13 - deep, -0.05 - 0.6 * deep, under); } // (what lies deep fills the cracks)
#endif
`
export const STONE_UP = 0.5 // (how high one may stand for each m it is off the middle, before it is seen through: the line of sight runs at 0.62)
export const stonesVert = SEEN + FIELDS + STAND + COATED + LYING + /* glsl */ `
in vec4 iE;       // its own: how far its hue is off the others', its share of the first coat, how much lighter it is, whether it holds the land up (1: it is never seen through)
uniform highp sampler2DArray uSkinA;
uniform sampler2DArray uSkinB;
uniform float uFirst;
uniform vec4 uDeepK; // the coat that lies deep on it (snow): which, how deep (m), -, -
#define STONE_UP ${STONE_UP.toFixed(3)}
out vec3 vWP;
out vec3 vQ;      // where in the rock itself (m, in its own frame)
out vec2 vE;      // where on its skin
out vec3 vF;      // its fog, the land's height under it, how high up it this is (0 .. 1)
flat out vec4 vB, vC, vI;
flat out vec2 vR; // its turn
// A tall one that comes between the lens and the middle is seen through where it stands before the middle of the picture (as formVert).
// vP: where in the picture (over z; in halves of its height), vK: how far it stands in front (0 .. 1)
uniform float uSee;   // 1: seen by the game's camera
uniform vec3 uAim;    // what the camera looks at: the middle of the view
#ifdef LIES
out float vUnder;     // how high the stone itself is here
#endif
out vec3 vP;
flat out float vK;
void main() {
  vec3 p, w = standAt(p);
  vE = position.xy / float(textureSize(uFormP, 0).x - 1);
  vB = iB;
  vC = iC;
  vI = iE;
  vR = vec2(cos(iA.w), sin(iA.w));
  vQ = p * vec3(iB.x, iB.y, iB.z * iC.z);
  float ground = terrainAt(w.xz).x, old = uDeepK.y;
#ifdef LIES
  vUnder = w.y;
  vec4 Y = lieAt(w.xz);
  float here = lieIn(w.xz);
  w.y += Y.r * here * onTop(vUnder - Y.g, Y.r) * smoothstep(0.0, 0.14, vUnder - ground); // (down to nothing at its foot: there it goes over into what lies on the ground)
  old *= 1.0 - here; // (past its window: by the way the stone faces)
#endif
  if (old > 0.0) {
    vec3 on = vec3(vE, iB.w - uFirst);
    // (read broadly: over the mesh's points, whatever its size, it has to come and go gently, or its rim comes out in teeth)
    float wide = log2(float(textureSize(uSkinA, 0).x) / 24.0);
    vec4 S = textureLod(uSkinA, on, wide), M = textureLod(uSkinB, on, wide);
    vec3 n = facing(S.xy, iB, iC, vR);
    int k = int(uDeepK.x + 0.5);
    float lies = smoothstep(-0.12, 0.36, coatAt(k, n, w.y - ground, S, M, shareOf(k, iE.y, iC.w)));
    w += (vec3(0.0, 0.9, 0.0) + 0.35 * n) * lies * old * min(iB.y * 1.6, 1.0) * (0.6 + 0.8 * M.y);
  }
  vWP = w;
  vF = vec3(fogAt(w), ground, p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  vec2 back = uCamPos.xz - uAim.xz;
  vK = uSee * (1.0 - smoothstep(SEE_NEAR, SEE_FAR, dot(uCamPos.xz - iA.xz, back) / max(dot(back, back), 1e-6)));
  if (iA.y + iB.y - uAim.y < max(SEE_TALL * clamp(length(uCamPos - uAim) / 11.0, 0.7, 1.0), STONE_UP * length(iA.xz - uAim.xz)) || iE.w > 0.5) vK = 0.0; // (too low to be in the way: the middle is seen over it)
  vP = vec3(gl_Position.x * projectionMatrix[1][1] / projectionMatrix[0][0], gl_Position.yw);
  // (each is drawn once: into the picture, or into the layer that is laid over it: THIN)
#ifdef THIN
  if (vK <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#else
  if (vK > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
#endif
}
`
// Painted as a painter blocks in a rock: a few plain masses first (the side the light is on, the side it isn't, and what turns between
// them), every face a little its own tone; broad patches of another hue at the same lightness; then only where faces meet a
// dark gap or a worn edge the light catches. And over that what has come to lie on it
// (what else there is on a map is compiled for that map alone: WET where there is water, HOT by the Volcano's magma)
// (SHEET: a headland's drop, that is one sheet: its skin is a picture of its own, and it lies in the world as it is)
export const stonesFrag = SEEN + FIELDS + COATED + CUT + LYING + `
#ifdef BEDS
${BED}#endif
` + /* glsl */ `
uniform sampler2D uLut;
#ifdef WET
uniform vec4 uWetK;   // how high over the water it is wet (m), how much darker that leaves it, how it shines, how green the film on it is low down
uniform vec3 uWaterC; // what the water throws up under it
#ifdef ABYSS
uniform sampler2D uPools; // (among the pools down in a gorge: -, how high water falls past there (m; -99: none does), -, how high it stands (m): cascade.js)
#endif
#endif
#ifdef HOT
uniform vec4 uMagK;
uniform vec2 uMagRow;
#endif
#ifdef SHEET
uniform highp sampler2D uSheetA;
uniform sampler2D uSheetB;
#ifdef SPRAY
uniform vec4 uFall; // (where a river falls over it: -, -, x, z: cliff.js)
#endif
#else
uniform highp sampler2DArray uSkinA;
uniform sampler2DArray uSkinB;
#endif
uniform sampler2D uFormS;
uniform float uFirst;
uniform vec4 uFormSR, uShade, uStoneR; // (rows: the stone's own ramp, its two other hues'; how dark it is down where it meets the ground)
uniform vec4 uStoneK; // how clear the sun is, how far its faces differ in tone, how much of its other hues, how plainly its tones part
uniform vec3 uFootC;  // what the ground round it is like (its light thrown up under it)
uniform vec2 uFormL;
uniform vec3 uBg;
in vec3 vWP, vF, vP, vQ;
in vec2 vE;
#ifdef LIES
in float vUnder;
#endif
#ifdef SHEET
in vec4 vLand; // the way the land by it faces, as if it did not end; how far over that this is (m)
#ifdef WALL
in float vK; // (0: it is out of the way; 1: it stands right before the camera, and is seen through)
#ifdef THIN
in float vPart; // (0: its face; 2: the rock cut open level with the sand, behind that)
#endif
#define SIZE 4.0
#else
#define SIZE 2.0
#endif
const vec4 vB = vec4(SIZE), vC = vec4(0.0, 0.0, 1.0, 0.37), vI = vec4(0.0, 0.5, 0.0, 1.0);
const vec2 vR = vec2(1.0, 0.0);
#else
flat in vec4 vB, vC, vI;
flat in vec2 vR;
flat in float vK;
#endif
#ifdef THIN
uniform highp sampler2D uDepth; // the picture's
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 oGlow;
#else
out vec4 o;
#endif
vec3 rampAt(float t, float row) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), lutY(row)), 0.0).rgb; }
// how much of the light gets past the rocks to p, facing n: none where one stands higher on the same ray (uFormS)
#if defined(SPRAY) || defined(MASS)
const vec2 SHY = vec2(0.3, 0.9); // (a high wall of many ledges: it would comb itself with shade)
#elif defined(WET) && defined(ABYSS)
const vec2 SHY = vec2(0.04, 0.34); // (among the pools of a gorge the rocks are steep, and lie further apart in the light's picture)
#else
const vec2 SHY = vec2(0.02, 0.12);
#endif
#ifdef MASS
#define SUNK smoothstep(0.42, 0.8, S.a) // (little of it gets down into a crack, that the light's picture is too coarse to know of)
#else
#define SUNK 1.0
#endif
float stoneSun(vec3 p, vec3 n) {
#ifdef SHEET
  p += n * 0.05;
#endif
  p += n * (0.03 + 0.02 * min(vB.y, 2.0)) * (2.6 - 1.6 * smoothstep(0.0, 0.45, dot(n, uSunDir))); // (further off it where the light only grazes it: there each texel would draw out into a tooth)
  vec2 uv = rectUv(p.xz - uFormL * p.y, uFormSR), g = uv * float(textureSize(uFormS, 0).x) - 0.5, m = floor(g + 0.5), f = g - m;
  // (each of the nine texels round it is looked at by itself, and what they say is weighed: so its edge is even, not in steps)
  vec2 w0 = 0.5 * (0.5 - f) * (0.5 - f), w1 = 0.75 - f * f, w2 = 0.5 * (0.5 + f) * (0.5 + f);
  float s = 0.0;
  int k = LOOP_N(uFormS, 9);
  for (int i = 0; i < k; i++) {
    int a = i % 3, b = i / 3;
    s += (a == 0 ? w0.x : a == 1 ? w1.x : w2.x) * (b == 0 ? w0.y : b == 1 ? w1.y : w2.y) * smoothstep(SHY.x, SHY.y, texelFetch(uFormS, ivec2(m) + ivec2(a, b) - 1, 0).r - p.y);
  }
  return 1.0 - s * inside(uv, 0.01);
}
#ifdef SIFT
// how much of a rock that stands in the way is left: in the middle of the picture, and out toward its rim
#define SIFT_MID 0.12
#define SIFT_RIM 0.55
// 0 .. 15/16, another for each pixel of four by four, so that any part of them lies evenly spread
float sieve(ivec2 p) {
  int v = 0;
  for (int i = 0; i < 2; i++) { int x = (p.x >> i) & 1, y = (p.y >> i) & 1; v = v * 4 + ((x ^ y) * 2 + y); }
  return float(v) / 16.0;
}
#endif
void main() {
#ifdef WALL
  // (each part of it is drawn once: into the picture, or into the layer that is laid over it: THIN)
#ifdef THIN
  if (vK <= 0.0 || (vPart > 0.001 && vPart < 1.999)) discard;
#else
  if (vK > 0.0) discard;
#endif
#endif
#ifdef THIN
  // (how much of it is there; and none of it right before the lens)
  float whole = smoothstep(SEE_CLEAR, SEE_WHOLE, length(vP.xy / vP.z / vec2(SEE_WIDE, 1.0)));
#ifdef WALL
  // (its face goes as it rises, or it would lie over all of the picture like a veil: it is there where it comes out of the sand)
  whole = SIFT_RIM * (vPart > 1.0 ? 0.8 : mix(0.55, 1.0, whole) * (1.0 - smoothstep(0.2, mix(2.2, 4.2, whole), vWP.y - vF.y)));
#elif defined(SIFT)
  whole = mix(SIFT_MID, SIFT_RIM, whole);
#endif
  whole = mix(1.0, whole, vK) * smoothstep(0.5, 1.6, length(vWP - uCamPos));
#ifdef SIFT
  // (all or nothing at each pixel, by the sieve: so what stands behind it of others that are seen through shows as well. The layer is smoothed as it is laid over the picture: compositeFrag)
  if (whole <= max(sieve(ivec2(gl_FragCoord.xy)), 0.01)) discard;
  whole = whole * 16.0 / ceil(whole * 16.0); // (what the pixels that are left are too many by: the sixteen together are as much as there is of it to the hair)
#endif
  if (whole < 0.01 || gl_FragCoord.z > texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) discard;
#endif
#ifdef SHEET
  vec4 S = texture(uSheetA, vE), M = texture(uSheetB, vE), S1 = texture(uSheetA, vE, 2.2); // (S1: broadly: what lies on it goes by that, and not by every edge)
#else
  vec3 on = vec3(vE, vB.w - uFirst);
  vec4 S = texture(uSkinA, on), M = texture(uSkinB, on);
#endif
  vec3 n = facing(S.xy, vB, vC, vR);
#ifdef SHEET
  vec3 n1 = facing(S1.xy, vB, vC, vR);
#else
#define n1 n
#define S1 S
#endif
#ifdef BEDS
  // (the same more broadly yet, with no crack or crease in it: where what lies on it ends)
#ifdef SHEET
  vec3 n0 = facing(texture(uSheetA, vE, 3.0).xy, vB, vC, vR);
#else
  vec3 n0 = facing(texture(uSkinA, on, 3.0).xy, vB, vC, vR);
#endif
#endif
  float up = vWP.y - vF.y, h = vC.w;
#ifdef WET
  // (in the water it stands on that, not on the bed)
#ifdef ABYSS
  // (what stands down in the gorge stands in the water there; and where water falls past it, it is wet as high as that)
  float sea = uMarsh.y, fell = 0.0;
  if (vWP.y < -1.2) {
    vec4 po = texelFetch(uPools, ivec2(clamp((vWP.xz + n1.xz * 0.34 + 0.3 * (vec2(M.x, M.w) - 0.5)) / 44.0 + 0.5, 0.001, 0.999) * vec2(textureSize(uPools, 0))), 0);
    sea = po.a < -90.0 ? -uAbyss.w : po.a;
    fell = smoothstep(0.5, -0.7, vWP.y - po.g + 0.8 * (M.y - 0.5));
  }
#else
#define sea uMarsh.y
#endif
  float over = vWP.y - sea, onLand = uMarsh.x > 0.0 ? smoothstep(-0.01, 0.05, vF.y - sea) : 1.0;
  float wTop = uWetK.x * (1.0 + 0.9 * (M.w - 0.5) + 0.8 * (M.y - 0.5)), wet = uMarsh.x > 0.0 ? smoothstep(wTop + 0.012, wTop - 0.012, over) : 0.0;
#ifdef ABYSS
  wet = max(wet, fell);
#endif
  up = mix(over + 0.12, up, onLand);
#endif
#ifdef HOT
  float over = vWP.y - uMagL.x, onLand = smoothstep(0.02, 0.09, lavaEdgeNow(vWP.xz));
  up = mix(over + 0.12, up, onLand);
#endif
  // ---- how it is broken: in great faces, and here and there in lesser ones; by how large the rock is ----
  float size = min(vB.y, 1.5 * sqrt(vB.x * vB.z)), cell = clamp(0.42 * pow(size, 0.7), 0.1, 1.5), cell2 = 0.36 * cell;
  vec3 q = vQ + 40.0 * fract(h * vec3(1.0, 7.7, 3.3)), dq = max(abs(dFdx(vQ)), abs(dFdy(vQ)));
  float px = length(dq), far1 = 1.0 - smoothstep(0.12, 0.5, px / cell), far2 = 1.0 - smoothstep(0.12, 0.5, px / cell2);
  // (they are longer than they are wide, and lie at a slant of the rock's own; and none of their edges is quite straight)
#ifdef BEDS
  // (in bedded stone they are low and long, and lie along the beds)
  float lean = 0.16 * (h - 0.5), lc = cos(lean), ls = sin(lean);
  vec3 bent = n3(q / (1.7 * cell)) - 0.5, frayed = n3(q / (0.3 * cell) + 5.0) - 0.5, long1 = vec3(0.6, 1.15, 0.6);
#else
  float lean = 2.2 * (h - 0.5) + (h > 0.5 ? 0.35 : -0.35), lc = cos(lean), ls = sin(lean);
  vec3 bent = n3(q / (1.7 * cell)) - 0.5, frayed = n3(q / (0.3 * cell) + 5.0) - 0.5, long1 = vec3(1.25, 0.55, 1.0);
#endif
  q.xy = mat2(lc, -ls, ls, lc) * q.xy;
  Face F1 = faceAt((q + cell * (1.3 * bent + 0.16 * frayed)) * long1 / cell, px / cell), F2 = faceAt((q + cell * (0.5 * bent.zxy + 0.14 * frayed.yzx)) * long1 / cell2, px / cell2);
  vec3 at1 = F1.at * cell / long1, at2 = F2.at * cell2 / long1;
  vec3 snap = mix(q, at2, 0.75 * far2); // (what is read here is the same over most of a lesser face)
  float patchy = clamp(0.9 * pow(size, 0.55), 0.3, 2.4);
  vec3 N1 = n3(snap / patchy + 3.0), N2 = n3(snap / (0.36 * patchy) + 11.0), fine = n3(q / vec3(0.055, 0.075, 0.055)), run = n3(vec3(vQ.x, 0.13 * vQ.y, vQ.z) / (0.3 * patchy) + 23.0 * h);
  float grain = mix(0.5, fine.x, 1.0 - smoothstep(0.01, 0.05, px));
  // (in place of what its skin has of them: that is drawn out with it)
#ifdef BEDS
  grain = mix(N2.y, grain, 0.35); // (less of it: along the beds' thin seams it would come out as a row of dots)
#endif
  M.yzw = clamp((vec3(0.7 * N1.x + 0.3 * N2.x, run.x, 0.65 * N2.y + 0.35 * grain) - 0.5) * 1.75 + 0.5, 0.0, 1.0);
  float broken = smoothstep(0.42, 0.58, n3(at1 / (2.2 * cell) + 31.0).x);
  vec3 tilt = 0.34 * far1 * F1.tilt + 0.3 * far2 * broken * F2.tilt;
  // (its bends come out as planes too: each part takes the way of the nearest of a few)
  vec3 off = 9.0 * fract(h * vec3(3.1, 5.3, 7.9)), dn = max(abs(dFdx(n)), abs(dFdy(n)));
  Face F3 = faceAt((n + 0.18 * F1.tilt) * 1.9 + off, 1.9 * length(dn));
  tilt.xy = mat2(lc, ls, -ls, lc) * tilt.xy;
  tilt.xz = mat2(vR.x, vR.y, -vR.y, vR.x) * tilt.xz;
  vec3 even = n; // (as it is without them)
#ifdef BEDS
  // ---- its beds: each a little its own tone and hue, a dark seam where a hard one stands out over a soft, and in some of them fine lines ----
  float ta = 6.2832 * h, tl = 0.32 * smoothstep(0.75, 0.2, vB.y) + 0.05;
  vec3 bq = vQ + (0.2 + 9.0 * h) * vec3(1.0, 0.31, 0.7), bw = vec3(0.45 * length(vWP - uCamPos) * abs(dFdy(vP.y / vP.z))); // (how much of it a pixel takes in, by how far off it is: by its own slope it leaps from one of the mesh's triangles to the next, and the finest lines come out in dots)
  float bb = bedAt(bq) + tl * (cos(ta) * vQ.x + sin(ta) * vQ.z), steep = 1.0 - smoothstep(0.6, 0.86, max(abs(even.y), abs(n0.y))); // (broadly: a crack in a flat top is no bed's edge)
  vec3 b1 = bedOf(bb, 0.62, 1), b2 = bedOf(bb, 0.17, 2);
  vec4 c1 = chance(ivec3(int(b1.x), 4, 6)), c2 = chance(ivec3(int(b2.x), 5, 8));
  vec3 bn = n3(vQ / vec3(1.1, 0.5, 1.1) + 17.0);
  float bfar1 = 1.0 - smoothstep(0.1, 0.4, bw.x / b1.z), bfar2 = 1.0 - smoothstep(0.12, 0.42, bw.x / b2.z), fineAt = smoothstep(0.25, 0.5, 0.6 * c1.y + 0.5 * bn.x);
  // (m down from the top of the bed, m up from its foot)
  float dn1 = (1.0 - b1.y) * b1.z, up1 = b1.y * b1.z, up2 = b2.y * b2.z;
  float seam = exp(-dn1 / 0.05) * smoothstep(0.32, 0.52, bn.y + 0.3 * (c1.z - 0.5)), lip = exp(-up1 / 0.045) * smoothstep(0.35, 0.6, bn.z), thin1 = exp(-up2 / 0.022) * smoothstep(0.3, 0.55, n3(vQ / vec3(0.7, 0.3, 0.7) + 5.0).x);
  float beds = steep * (bfar1 * (0.1 * (c1.x - 0.5) - 0.1 * seam + 0.06 * lip) + bfar2 * fineAt * (0.07 * (c2.x - 0.5) - 0.11 * thin1));
  float bedHue = steep * bfar1 * 0.55 * (c1.w - 0.5);
  n = normalize(mix(n, normalize(F3.at - off), 0.4) + 0.62 * tilt + vec3(0.0, steep * bfar1 * (0.22 * lip - 0.16 * seam), 0.0));
#else
  n = normalize(mix(n, normalize(F3.at - off), 0.55) + tilt);
#endif
  // ---- the light ----
  // (what stands in the light's way by the ground it would have met: the plants' shadows climb its foot)
  vec2 gr = vWP.xz - uFormL * max(up, 0.0) * uCastL;
  vec4 dyn = dynAt(gr);
  float nl = dot(n, uSunDir), open = stoneSun(vWP, even) * SUNK, low = 1.0 - smoothstep(0.05, 0.4, up);
#ifdef LIES
  // ---- what lies on it: how deep here, how far over the stone's top this is; and whether it stands between this and the sun ----
  vec4 Y = lieSmooth(vWP.xz);
  float here = lieIn(vWP.xz), under = vUnder - Y.g, top = onTop(under, Y.r), lay = min(Y.r * top, 0.12 * (even.y - 0.3) + 0.7 * Y.r), line = uLieK.x * (0.25 + 1.5 * M.w), fade = max(0.75 * fwidth(lay), uLieK.y);
#ifdef BEDS
  // (its beds stand out by a hand's breadth all the way up: none of it hangs down over their edges, nor shows as a thread where its depth leaps)
  lay = mix(-0.05, lay, smoothstep(0.4, 0.68, n0.y));
  fade = min(fade, 0.03);
#endif
  float covers = here * smoothstep(line - fade, line + fade, lay);
#ifdef WET
  covers *= 1.0 - wet;
#endif
  float flatSun = max(length(uSunDir.xz), 0.05);
  vec4 Y2 = lieAt(vWP.xz + uSunDir.xz / flatSun * 0.07);
  float by = Y2.g + Y2.r - vUnder - 0.07 * min(uSunDir.y / flatSun, 2.0);
  open *= 1.0 - uLieK.w * here * (1.0 - covers) * smoothstep(0.0, 0.03, by) * smoothstep(0.015, 0.05, Y2.r) * (1.0 - smoothstep(0.12, 0.3, Y2.g - vUnder));
#endif
  float lit = dyn.g * (1.0 - (1.0 - open) * uKey.x);
  if (low > 0.0) lit *= 1.0 - 0.6 * low * castShade(gr, 0.0) * uCastK.x;
  float clear = uKey.x * uStoneK.x, sun = lit * smoothstep(-0.02, 0.2, min(nl, 1.5 * dot(even, uSunDir) + 0.02)) * clear; // (a face tipped into the light lies in the shade all the same where the rock turns away from it)
  float dim = 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(vWP - uCamPos)));
  // ---- the stone ----
  float seen = S.w * mix(0.55, 1.0, smoothstep(-0.02, 0.35 * min(vB.y, 1.0), up + 0.12 * max(n.y, 0.0))), own = mix(2.0 * M.x - 1.0, 0.7 * (F1.own - 0.5) + 0.9 * broken * (F2.own - 0.5), 0.75); // (how much sky it sees: less close down by the ground)
  float shade = 0.29 + 0.15 * n.y + 0.13 * (1.0 - clear), light = 0.6 + 0.29 * max(nl, 0.0);
  float t = mix(shade, light, sun) + uStoneK.y * own * mix(0.7, 1.0, sun) + 0.05 * (M.w - 0.5) + vI.z;
  t -= (1.0 - seen) * mix(0.3, 0.2, sun);
#ifdef BEDS
  t += beds * mix(0.75, 1.0, sun);
#endif
  // (where two of its faces meet: a worn ridge, or a crease. Not all of them, and a crease is a crack only here and there)
  float ridge = (1.0 - smoothstep(0.0, max(0.05 * cell, 1.5 * px) / cell, F1.gap)) * far1 * smoothstep(0.35, 0.65, N2.z);
  t += ridge * (F1.fold > 0.0 ? 0.06 * smoothstep(0.1, 1.0, F1.fold) * (0.3 + sun) : -0.13 * smoothstep(-0.2, -1.1, F1.fold));
  t += S.z > 0.0 ? S.z * mix(0.07, 0.15, sun) * smoothstep(0.25, 0.7, M.w) : S.z * mix(0.14, 0.2, sun);
  // (in a few plain tones, each running over softly into the next)
  t = mix(t, (floor(t * 7.0) + smoothstep(0.22, 0.78, fract(t * 7.0))) / 7.0, uStoneK.w);
#ifdef WET
  t -= uWetK.y * wet * (0.6 + 0.4 * sun);
#endif
  float hue = 2.0 * M.y - 1.0 + 0.55 * own + vI.x;
#ifdef BEDS
  hue += bedHue;
#endif
  vec3 c = mix(mix(rampAt(t - dim, uStoneR.x), rampAt(t - dim, uStoneR.y), uStoneK.z * smoothstep(0.12, 0.62, hue)), rampAt(t - dim, uStoneR.z), uStoneK.z * smoothstep(0.12, 0.62, -hue));
#ifdef SPRAY
  // (by the fall it is wet, and dark)
  vec2 by = (vWP.xz - uFall.zw) / (1.06 * uFall.y);
  c *= mix(vec3(1.0), vec3(0.56, 0.62, 0.7), 0.85 * exp(-dot(by, by)) * smoothstep(0.6, 3.0, -vWP.y));
#endif
  // (what the ground round it throws up under it)
  float thrown = exp(-max(up, 0.0) / (0.35 + 0.25 * vB.y)) * clamp(0.62 - 0.6 * n.y, 0.0, 1.0);
#ifdef WET
  c = mix(c, c * mix(uWaterC, uFootC, onLand), 0.6 * thrown * mix(0.6, 1.0, dyn.g));
  c *= mix(vec3(1.0), vec3(0.84, 0.93, 1.02), wet);
  c = mix(c, c * vec3(0.8, 0.98, 0.86), uWetK.w * smoothstep(0.6 * wTop, -0.06, over) * (0.4 + 0.6 * M.y));
#else
  c = mix(c, c * uFootC, 0.6 * thrown * mix(0.6, 1.0, dyn.g));
#endif
#ifdef LIES
  // (the dark right under its rim)
  c *= 1.0 - uLieK.w * 0.5 * here * (1.0 - covers) * smoothstep(0.01, 0.06, Y.r) * exp(min(under, 0.0) / 0.09);
#endif
  // ---- what lies on it ----
  vec3 face = n, sn = vec3(0.0, 1.0, 0.0), even1 = sn; // (the way the outermost of it faces; the way what lies on the ground does, and would with no rock there)
  float foot = 0.0;
  // (the rain on the sand maps: as it wets the ground's sand it wets what lies on the rocks, and the stone; that dries as the ground does, the high ones first)
  float damp = 0.0, sandy = 0.0;
#ifndef ABYSS
  if (uSand.x * uDamp.x > 0.0) {
    float s = 1.45 * (1.0 - sqrt(max(1.0 - uDamp.x, 0.0)));
    damp = mix(0.6 * smoothstep(0.0, 0.45, s - sfbm(vWP.xz * 7.0)), 1.0, smoothstep(0.12, 0.9, uDamp.x));
    damp *= smoothstep(-0.13, 0.13, uDamp.y * 1.45 - 0.2 - 0.7 * clamp((vWP.y - uMarsh.y) / 1.7, 0.0, 1.0) - 0.35 * drySoon(vWP.xz));
  }
#endif
  int k = LOOP_N(uTerrain, uCoats);
  for (int i = 0; i < k; i++) {
    vec4 d = uCoat[i * 5 + 2], e = uCoat[i * 5 + 3], g = uCoat[i * 5 + 4];
    float at = coatAt(i, n1, up, S1, M, shareOf(i, vI.y, h));
#ifdef WET
    at -= 0.7 * wet;
#endif
    float lies = smoothstep(-d.z, d.z, at), rim = 0.3 * g.y * smoothstep(-0.2, -0.03, at) * (1.0 - lies), calm = 1.0;
    // (what lies thick is round, and faces up more than the stone under it)
    vec3 nc = normalize(n + vec3(0.0, 0.7 * g.y, 0.0));
#ifdef LIES
    if (i == uCoats - 1 && here > 0.0) {
      // (a layer of its own: it faces its own way)
      vec2 rise = Y.ba / (1.0 + 0.25 * length(Y.ba));
      // (down at its foot the way what lies on the ground faces there: the two are one)
#if defined(SHEET) && !defined(WALL)
      vec3 land = vLand.xyz;
      foot = here * covers * (1.0 - smoothstep(0.02, 0.4, abs(vLand.w))) * uLieK.z;
#else
      vec3 land = terrainAt(vWP.xz).yzw;
      foot = here * covers * (1.0 - smoothstep(0.02, 0.35 + 0.35 * smoothstep(0.5, 1.5, vB.y), up)) * uLieK.z;
#endif
      even1 = snowFace(land, vec2(0.0));
      if (foot > 0.0) sn = snowFace(land, joinAt(vWP.xz).ba * (uSand.x > 0.0 ? 0.5 : 1.0));
      nc = normalize(mix(normalize(mix(nc, normalize(vec3(-rise.x, 1.0, -rise.y)), here)), sn, foot));
      lies = mix(lies, covers, here);
      rim *= 1.0 - here;
      at = mix(at, 0.25, here);
      calm = mix(1.0, 0.35, here);
    }
#endif
    c *= 1.0 - rim; // (the shade under its rim)
    float cs = lit * smoothstep(-0.05, 0.45, dot(nc, uSunDir)) * clear;
    float ct = mix(t, e.z * cs + 0.12 * (nc.y - 0.6) + 0.1 * calm * (M.w - 0.5) - 0.16 * calm * (1.0 - seen) + 0.1 * (1.0 - clear) - 0.07 * g.y * (1.0 - smoothstep(0.0, 0.25, at)), g.x) + e.y;
#ifdef LIES
    // (and in the ground's own tone)
    if (i == uCoats - 1 && here * covers * uLieK.z > 0.0) {
      float as = mix(0.6 * here, 1.0, foot);
      if (uSnow.z > 0.0) ct = mix(ct, snowTone(vWP.xz, nc, vec4(dyn.r, lit, dyn.ba), paintAt(vWP.xz), true), as) + here * snowForm(nc, even1);
      else if (uSand.x > 0.0) ct = mix(ct, sandLit(uSandW.y, lit, dot(nc, uSunDir), nc), as);
      face = normalize(mix(n, normalize(mix(vec3(0.0, 1.0, 0.0), nc, mix(0.5, 1.0, foot))), lies)); // (up on it the sky's own light shows less of how it bends)
    }
#endif
    vec3 own = rampAt(ct - dim, e.x);
    if (i == uCoats - 1 && damp > 0.0) {
      float plain = 1.0;
#ifdef BEDS
      plain = foot; // (as the ground's down where it meets that; up on the orange stone warmer, for beside that the same brown looks a greenish grey)
#endif
      own *= mix(vec3(1.0), mix(vec3(0.765, 0.66, 0.56), wetSand(), plain), damp);
      own = soakSand(own, damp * smoothstep(0.4, 1.0, uDamp.x) * mix(0.4, 1.0, plain), filmAt(vWP.xz), nc, normalize(uCamPos - vWP), uBg);
      sandy = lies * e.w;
    }
    c = mix(c, own, lies * e.w);
  }
  // ---- rain on it, and the ground at its foot ----
  c *= mix(vec3(1.0), vec3(0.68, 0.7, 0.74), 0.75 * max(uRain.x, damp * (1.0 - sandy)) * smoothstep(-0.5, 0.4, n.y));
  float meets = uStoneR.w * mix(0.5, 0.3, lit) * exp(-max(up, 0.0) / (0.05 + 0.03 * min(vB.y, 2.0)));
#ifdef LIES
  meets *= 1.0 - covers; // (snow meets snow there)
#endif
  c *= 1.0 - meets;
  c *= skyLit(face, lit);
  float glow = 0.0;
#ifdef WET
  // (wet stone mirrors a little of the sky, most at a slant, and the sun)
  if (uWetK.z > 0.0) {
    vec3 v = normalize(uCamPos - vWP);
    float fr = pow(1.0 - clamp(dot(v, n), 0.0, 1.0), 4.0), shiny = max(wet, 0.7 * uRain.x) * uWetK.z;
    c = mix(c, mix(uBg, vec3(1.0), 0.15), shiny * (0.05 + 0.34 * fr));
    c += (1.0 - c) * vec3(1.0, 0.97, 0.9) * 0.4 * shiny * sun * smoothstep(0.35, 0.85, pow(max(dot(reflect(-v, n), uSunDir), 0.0), 18.0));
  }
#endif
#ifdef HOT
  // ---- the magma's light: up under it and on the side the magma is on, no higher than a stride; strongest just over it, dull and red up at the shoulders ----
  vec4 L = textureLod(uFlyL, rectUv(vWP.xz, uFlyR), 0.0);
  vec2 from = L.ba / (length(L.ba) + 0.06);
  float near = exp(-max(over, 0.0) / 0.13), f = L.r * clamp(0.62 - 0.8 * n.y + 1.1 * dot(n.xz, from) * (1.0 - 0.5 * near), 0.0, 1.4);
  c += (vec3(1.0, 0.4, 0.09) * near + vec3(0.8, 0.2, 0.06) * 0.62 * exp(-max(over, 0.0) / 0.5)) * f * uMagK.x;
  // where one stands in it its foot is red hot, and it shows in the seams above
  float hot = (1.0 - onLand) * max(0.66 * exp(-max(over, 0.0) / 0.028) * (0.75 + 0.5 * M.w), 0.62 * smoothstep(0.25, 0.8, -S.z) * exp(-max(over, 0.0) / 0.12));
  glow = smoothstep(0.12, 0.42, hot);
  c = mix(c, rampAt(hot, uMagRow.x), glow);
#endif
#ifdef ABYSS
  o = vec4(mix(deepAir(c, vWP), uBg, (uAbyss2.z > 0.0 ? 1.0 : 0.35) * vF.x), 1.0); // (down among the pools it is no further off than all else there)
#else
  o = vec4(mix(c, uBg, vF.x), 1.0 - 0.8 * glow * (1.0 - vF.x)); // (alpha: how much of it is light of its own)
#endif
#ifdef THIN
  oGlow = vec4(0.0);
  o = vec4(o.rgb * whole, whole);
#endif
}
`
// ---- the sheet, drawn: into the picture; along the light, with the rocks (uFormS); and from above, as high as it stands to the snow -----
export const SHEETV = /* glsl */ `
uniform highp sampler2D uSheetP;
vec3 sheetAt() { return texelFetch(uSheetP, ivec2(position.xy + 0.5), 0).xyz; }
`
export const sheetVert = FIELDS + SHEETV + COATED + LYING + /* glsl */ `
uniform highp sampler2D uSheetA;
uniform sampler2D uSheetB;
uniform vec4 uDeepK;
out vec3 vWP, vF, vP, vQ;
out vec2 vE;
out vec4 vLand;
#ifdef LIES
out float vUnder;
#endif
void main() {
  vec3 w = sheetAt();
  float old = uDeepK.y;
#ifdef LIES
  vUnder = w.y;
  vec4 Y = lieAt(w.xz);
  float here = lieIn(w.xz);
  old *= 1.0 - here;
#endif
  vQ = w;
  vE = (position.xy * vec2(4.0, 3.2) + 0.5) / vec2(4096.0, 512.0);
  if (old > 0.0) {
    vec4 S = textureLod(uSheetA, vE, 2.5), M = textureLod(uSheetB, vE, 2.5);
    vec3 n = facing(S.xy, vec4(1.0), vec4(0.0, 0.0, 1.0, 0.0), vec2(1.0, 0.0));
    int k = int(uDeepK.x + 0.5);
    float lies = smoothstep(-0.12, 0.36, coatAt(k, n, 2.0, S, M, shareOf(k, 0.5, 0.37))), over = w.y - rimPlan(w.xz).b;
    // (none on what is under the land's own snow, or hardly out of it: it would come up through that in a sheet)
    lies *= max(smoothstep(0.05, 0.3, over), smoothstep(-0.3, -0.5, over));
    w += (vec3(0.0, 0.9, 0.0) + 0.35 * n) * lies * old * (0.6 + 0.8 * M.y);
  }
#ifdef LIES
  w.y += Y.r * here * onTop(vUnder - Y.g, Y.r);
#endif
  vWP = w;
  vF = vec3(fogAt(w), w.y - 2.0, 0.5);
  float by = rimPlan(w.xz).b;
  vLand = vec4(normalize(vec3(by - rimPlan(w.xz + vec2(0.3, 0.0)).b, 0.3, by - rimPlan(w.xz + vec2(0.0, 0.3)).b)), w.y - by);
  vP = vec3(0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}
`
// ---- a canyon's walls (canyon.js) ----
// uLine: a row of the points its foot runs along and which way is out into the open; one of how it bends there, how far along it that is (m), how high the sand lies at its foot; one of which way is
// out, broadly
export const wallShapeFrag = FIELDS + SHEET + CUT + BED + /* glsl */ `
uniform float uSeed;
out vec4 o;
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float once(int i, int j, int k) { return ihash(ivec2(i * 7 + 131 * j + int(uSeed) * 17, k * 53 + j * 11)); }
// How far in the stone stands at (s, y), over how far in a is: over 0 it is rock there. A few rows of pillars, one before the other. s: along the foot, y: up from the sand, a: out (m)
float hash1; // (the pillar it is of: its number)
float rock(float s, float y, float a, float bed, vec4 run) {
  // ---- the beds: hard ones out, soft ones back; here and there a thick soft one worn right in, with the next hanging over it ----
  vec3 b1 = bedOf(bed, 0.62, 1), b2 = bedOf(bed, 0.17, 2), b3 = bedOf(bed + 0.8, 3.1, 7);
  float hard = chance(ivec3(int(b1.x), 4, 6)).x, worn = 0.17 * smoothstep(0.3, 0.9, hard) * smoothstep(0.0, 0.3, b1.y) * smoothstep(1.0, 0.82, b1.y);
  worn += (0.03 + 0.05 * chance(ivec3(int(b2.x), 5, 8)).x) * (1.0 - sin(3.1416 * b2.y)) * smoothstep(0.3, 0.6, run.z);
  worn += 0.5 * smoothstep(0.5, 0.85, chance(ivec3(int(b3.x), 9, 9)).x) * smoothstep(0.05, 0.55, b3.y) * smoothstep(0.9, 0.72, b3.y) * smoothstep(0.7, 1.6, y) * smoothstep(0.35, 0.6, run.w);
  // (its foot spreads, in folds that run down into the sand)
  float spread = exp(-max(y, 0.0) / 1.15) * (0.35 + 0.9 * run.x) + 0.13 * (run.y - 0.5) * (1.0 - 0.6 * smoothstep(1.0, 6.0, y));
  float best = -1e3;
  int n = LOOP_N(uForm, 5);
  for (int j = 0; j < n; j++) {
    //                  how wide they are, how far out, how deep the clefts between them, how steep they lie back
    vec4 K = j == 0 ? vec4(7.5, -1.4, 1.5, 0.05) : j == 1 ? vec4(4.6, -0.6, 1.45, 0.055) : j == 2 ? vec4(3.5, 0.1, 1.15, 0.08) : j == 3 ? vec4(2.6, 0.7, 0.95, 0.13) : vec4(3.6, 1.0, 0.6, 0.18);
    float x = (s + 1.5 * sin(s * 0.41 + 2.1 * float(j)) + (0.09 - 0.05 * float(j)) * y) / K.x + 0.37 * float(j), i = floor(x), p = i + 0.6 * (once(int(i), j, 1) - 0.5), q = i + 1.0 + 0.6 * (once(int(i) + 1, j, 1) - 0.5);
    if (x < p) { q = p; i -= 1.0; p = i + 0.6 * (once(int(i), j, 1) - 0.5); } else if (x >= q) { p = q; i += 1.0; q = i + 1.0 + 0.6 * (once(int(i) + 1, j, 1) - 0.5); }
    int c = int(i);
    float u = 2.0 * (x - p) / (q - p) - 1.0, half1 = 0.5 * (q - p) * K.x, r = once(c, j, 2), r2 = once(c, j, 3), r3 = once(c, j, 4);
    // how high it goes: the great ones right up; of the others some do, and the rest have broken off, the further out the lower
    float top = j == 0 ? TALL - 1.6 * r : j == 1 ? (r < 0.62 ? TALL - 0.6 - 2.2 * r2 : mix(5.0, 11.0, r2)) : j == 2 ? (r < 0.3 ? mix(6.0, 13.0, r2) : r < 0.86 ? mix(1.9, 5.0, r2) : -3.0) : j == 3 ? (r < 0.62 ? mix(0.8, 2.7, r2 * r2) : -3.0) : (r < 0.55 ? mix(0.25, 0.95, r2) : -3.0);
    top += (r3 - 0.5) * 0.35 * u * half1 - 0.12 * max(a - K.y, 0.0) - (j < 2 ? 0.5 : 0.22 * min(top, 2.5)) * u * u;
    float round1 = K.z * (0.45 + 0.9 * r3) * pow(abs(u), 1.9) * mix(0.4, 1.1, run.w), front = K.y + 0.9 * (r3 - 0.5) * (j < 2 ? 1.2 : 0.7) - round1 - K.w * y + spread - worn * (j == 4 ? 0.5 : 1.0);
    // (a hard bed on top of it, that hangs over a little)
    front += 0.12 * smoothstep(top - 0.5, top - 0.38, y);
    float f = smin(smin(top - y, front - a, 0.16), (1.0 - abs(u)) * half1 + (j < 2 ? 1.0 : 0.0), 0.1);
    if (f > best) { best = f; hash1 = once(c, j, 5); }
  }
  return best;
}
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(4096.0, 512.0), from, way;
  sheetRay(uv.y, from, way);
  float l = uv.x * 1023.0, lf = fract(l);
  ivec2 l0 = ivec2(l, 0), l1 = ivec2(min(l + 1.0, 1023.0), 0);
  vec4 L = mix(texelFetch(uLine, l0, 0), texelFetch(uLine, l1, 0), lf), T = mix(texelFetch(uLine, l0 + ivec2(0, 1), 0), texelFetch(uLine, l1 + ivec2(0, 1), 0), lf);
  vec2 out1 = normalize(L.zw);
  float s = T.g;
  // (nothing in it runs quite straight)
  float far1 = min((3.6 - from.y) / max(way.y, 1e-3), (TALL + 2.0 - from.x) / max(way.x, 1e-3)), t = far1, was = far1;
  vec4 run = vec4(tnoise(vec2(s * 0.23, 3.0)), 0.6 * tnoise(vec2(s * 1.35, 8.0)) + 0.4 * tnoise(vec2(s * 3.1, 5.0)), 0.0, 0.0);
  bool met = false;
  int n = LOOP_N(uLine, 106);
  float step1 = far1 / 96.0;
  for (int i = 0; i < n; i++) {
    // (in even steps from the open in; and where it has met the stone, by halves)
    float at = met ? 0.5 * (t + was) : t - step1;
    if (i >= 96 && !met) break;
    vec2 p = from + way * at; // (y, a)
    vec3 q = vec3(L.x + out1.x * p.y, p.x + T.b, L.y + out1.y * p.y);
    run.zw = vec2(tnoise(vec2(s * 0.31, p.x * 0.55 + 4.0)), tnoise(vec2(s * 0.4 + 9.0, p.x * 0.33)));
    float ws = s + 0.5 * (n3(q / 3.1).x - 0.5) + 0.07 * p.x * (tnoise(vec2(s * 0.11, 2.0)) - 0.5);
    float f = rock(ws, p.x, p.y, bedAt(q + 0.2 * vec3(1.0, 0.31, 0.7) + 9.0 * 0.37 * vec3(1.0, 0.31, 0.7)), run);
    if (!met) { if (f > 0.0) { met = true; was = t; t = at; } else t = at; }
    else if (f > 0.0) t = at; else was = at;
  }
  vec2 p = from + way * t;
  vec3 q = vec3(L.x + out1.x * p.y, p.x, L.y + out1.y * p.y);
  // (a little uneven all over)
  t -= 0.11 * (n3(q / 0.9 + 3.0).y - 0.5) + 0.05 * (n3(q / 0.37 + 7.0).z - 0.5);
  p = from + way * t;
  float a = p.y / (1.0 + max(-p.y * T.r, 0.0));
  o = vec4(L.x + out1.x * a, p.x + T.b, L.y + out1.y * a, hash1);
}
`
export const wallVert = SEEN + FIELDS + SHEETV + COATED + LYING + TNOISE + /* glsl */ `
uniform highp sampler2D uLine;
uniform float uSee; // 1: seen by the game's camera
out vec3 vWP, vF, vP, vQ;
out vec2 vE;
out vec4 vLand;
out float vK;
#ifdef THIN
out float vPart;
#endif
#ifdef LIES
out float vUnder;
#endif
void main() {
  vec3 w = sheetAt();
  int l = int((position.x * 4.0 + 0.5) / 4096.0 * 1023.0);
  vec4 L = texelFetch(uLine, ivec2(l, 0), 0), T = texelFetch(uLine, ivec2(l, 1), 0), B = texelFetch(uLine, ivec2(l, 2), 0);
  vQ = w;
  vE = (position.xy * vec2(4.0, 3.2) + 0.5) / vec2(4096.0, 512.0);
  float ground = terrainAt(w.xz).x;
#ifdef LIES
  vUnder = w.y;
  // (evenly, and only where the sheet itself lies flat: its points stand far apart, and at the back of a ledge every other one would be raised, in a crown of teeth)
  ivec2 at = ivec2(position.xy + 0.5), end = textureSize(uSheetP, 0) - 1;
  vec3 ds = texelFetch(uSheetP, min(at + ivec2(1, 0), end), 0).xyz - texelFetch(uSheetP, max(at - ivec2(1, 0), ivec2(0)), 0).xyz, dt = texelFetch(uSheetP, min(at + ivec2(0, 1), end), 0).xyz - texelFetch(uSheetP, max(at - ivec2(0, 1), ivec2(0)), 0).xyz, nw = cross(ds, dt);
  vec4 Y = lieAt(w.xz);
  float deep = 0.4 * Y.r + 0.15 * (lieAt(w.xz + vec2(0.1, 0.0)).r + lieAt(w.xz - vec2(0.1, 0.0)).r + lieAt(w.xz + vec2(0.0, 0.1)).r + lieAt(w.xz - vec2(0.0, 0.1)).r);
  w.y += deep * lieIn(w.xz) * onTop(vUnder - Y.g, Y.r) * smoothstep(0.0, 0.14, vUnder - ground) * smoothstep(0.35, 0.8, abs(nw.y) / max(length(nw), 1e-6));
#endif
  // Where the camera stands behind it, or close beside it, it is seen through (as main has it: canyon.js, clear)
  vec2 to = uCamPos.xz - L.xy;
  float away = length(to), by = smoothstep(16.0, 9.0, away);
  vK = uSee * smoothstep(mix(-0.03, 0.4, by), mix(-0.3, 0.02, by), dot(to, B.xy) / max(away, 1.0));
#ifdef THIN
  // Seen through, one looks into it from behind: there its top lies down level with the sand, from its foot back, as if it were cut open there. So it stays one solid rock and has no sand in it
  vPart = position.y < 133.5 ? 0.0 : position.y > 142.5 ? 2.0 : 1.0;
  if (vPart > 1.5) {
    vec3 F = w;
    int n = LOOP_N(uLine, 30);
    for (int j = 0; j < n; j++) { vec3 q = texelFetch(uSheetP, ivec2(int(position.x), j * 2), 0).xyz; if (q.y > T.b + 0.05) { F = q; break; } }
    float b = (position.y - 143.0) / 17.0, back = 15.0 * b * (0.35 + 0.65 * b);
    w.xz = F.xz - B.xy * back;
    ground = terrainAt(w.xz).x;
    w.y = max(ground, T.b - 0.3) + (0.12 + 0.5 * tnoise(w.xz * 0.45)) * smoothstep(0.0, 0.5, back);
    vQ = w;
#ifdef LIES
    vUnder = w.y;
#endif
  }
#endif
  vWP = w;
  vF = vec3(fogAt(w), ground, 0.5);
  vLand = vec4(0.0, 1.0, 0.0, 9.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  vP = vec3(gl_Position.x * projectionMatrix[1][1] / projectionMatrix[0][0], gl_Position.yw);
}
`
// (their shadows go no further than a few metres, however low the sun stands: else hardly any light came down between them. And further here than there, as light comes through between their heads)
export const wallLayVert = SHEETV + TNOISE + /* glsl */ `
uniform highp sampler2D uLine;
uniform vec2 uFormL;
uniform vec4 uFormSR;
out float vH;
void main() {
  vec3 w = sheetAt();
  vec4 T = texelFetch(uLine, ivec2(int((position.x * 4.0 + 0.5) / 4096.0 * 1023.0), 1), 0);
  float n = tnoise(vec2(T.g * 0.16, 6.0)), reach = mix(2.0, 7.5, smoothstep(0.25, 0.75, n)) + 1.1 * (tnoise(vec2(T.g * 0.7, 1.0)) - 0.5);
  w.y = min(w.y, T.b + reach / max(length(uFormL), 0.2));
  vH = w.y;
  gl_Position = vec4((w.xz - uFormL * w.y - uFormSR.xy) / uFormSR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const wallTopVert = SHEETV + /* glsl */ `
uniform vec4 uTopR;
out float vH;
void main() {
  vec3 w = sheetAt();
  vH = w.y;
  gl_Position = vec4((w.xz - uTopR.xy) / uTopR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const wallTopFrag = /* glsl */ `
in float vH;
out vec4 o;
void main() { o = vec4(vH, 0.0, 0.0, 1.0); }
`
export const sheetLayVert = SHEETV + /* glsl */ `
uniform vec2 uFormL;
uniform vec4 uFormSR;
out float vH;
void main() {
  vec3 w = sheetAt();
  w.y -= 0.13; // (what hardly comes up through the snow casts nothing on it: that would lie round it in dots and steps)
  vH = w.y;
  gl_Position = vec4((w.xz - uFormL * w.y - uFormSR.xy) / uFormSR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const sheetTopVert = FIELDS + SHEETV + /* glsl */ `
uniform vec4 uTopR;
out float vH;
void main() {
  vec3 w = sheetAt();
  vH = w.y - rimPlan(w.xz).b;
  gl_Position = vec4((w.xz - uTopR.xy) / uTopR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const sheetTopFrag = /* glsl */ `
in float vH;
out vec4 o;
void main() { o = vec4(clamp(vH, -1.0, 1.0), 0.0, 0.0, 1.0); }
`

// ---- what the others read -------------------------------------------------------------------------------------
// The rocks laid down along the light (uFormS): each point where its ray would have met level ground, with how high it stands
export const stoneLayVert = STAND + /* glsl */ `
in float iD;         // how much of its height it casts under a low sun
uniform float uLow;  // how low the light stands (0 .. 1)
uniform vec2 uFormL; // the light's way for each m up
uniform vec4 uFormSR;
out float vH;
void main() {
  vec3 p, w = standAt(p);
  w.y = iA.y + (w.y - iA.y) * mix(1.0, iD, uLow);
  vH = w.y;
  gl_Position = vec4((w.xz - uFormL * w.y - uFormSR.xy) / uFormSR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const stoneLayFrag = /* glsl */ `
in float vH;
out vec4 o;
void main() { o = vec4(vH, 0.0, 0.0, 1.0); }
`
// How near the rocks are (as rocks.js has it: 0.6 m less how far off the edge of the nearest is, more inside it): a quad over each one's foot and 0.6 m round
// it. Its edge is where the ground, however it lies there, or the water, where that stands higher, meets the rock
export const stoneNearVert = /* glsl */ `
in vec4 iA, iB, iC;
uniform vec4 uFormSR;
out vec2 vXZ;
flat out vec4 vA, vB, vC;
void main() {
  vA = iA;
  vB = iB;
  vC = iC;
  vec2 q = (position.xy * 2.0 - 1.0) * (1.3 * iB.xz + 0.62 + 0.2 * iB.y);
  float c = cos(iA.w), s = sin(iA.w);
  vXZ = iA.xz + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  gl_Position = vec4((vXZ - uFormSR.xy) / uFormSR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const stoneNearFrag = LOOPS + RAYS + /* glsl */ `
uniform highp sampler2D uFormP;
uniform sampler2D uTerrain;
uniform vec4 uTerrRect;
uniform float uCutAt; // the water's level (m; far down where there is none)
in vec2 vXZ;
flat in vec4 vA, vB, vC;
out vec4 o;
// how far p lies outside the shape v, along the ray that passes through it (which one does: looked for by halves)
float outside(vec3 p, int v) {
  int N = textureSize(uFormP, 0).x;
  vec4 rim = texelFetch(uFormP, ivec2(N - 1, N / 2 + v * N), 0); // (one at the picture's edge: it lies as far out as its ray starts, and its length)
  float flat1 = max(length(rim.xz) - rim.a, 0.0), q = length(p.xz), y = max(p.y, 0.0), a = 0.0, b = 1.0;
  vec2 h = q > 1e-6 ? p.xz / q : vec2(1.0, 0.0);
  float A = abs(h.x) + abs(h.y);
  int m = LOOP_N(uFormP, 12);
  for (int i = 0; i < m; i++) {
    float c = 0.5 * (a + b);
    if ((q - flat1 * c) * (1.0 - c) > (y - RAY_S * (1.0 - c) / (1.0 - c + RAY_C * c / A)) * c / A) a = c; else b = c;
  }
  float far = 0.5 * (a + b);
  vec2 from = vec2(flat1 * far, RAY_S * (1.0 - far) / (1.0 - far + RAY_C * far / A));
  h *= far / A;
  vec2 g = clamp(vec2(h.x + h.y, h.x - h.y) * 0.5 + 0.5, 0.0, 1.0) * float(N - 1), f = g - vec2(min(ivec2(g), ivec2(N - 2)));
  ivec2 i = min(ivec2(g), ivec2(N - 2)) + ivec2(0, v * N);
  return length(vec2(q, y) - from) - mix(mix(texelFetch(uFormP, i, 0).a, texelFetch(uFormP, i + ivec2(1, 0), 0).a, f.x), mix(texelFetch(uFormP, i + ivec2(0, 1), 0).a, texelFetch(uFormP, i + ivec2(1, 1), 0).a, f.x), f.y);
}
void main() {
  float c = cos(vA.w), s = sin(vA.w), E = 0.03 + 0.03 * min(vB.x, vB.z);
  vec3 F = vec3(0.0);
  int n = LOOP_N(uFormP, 3);
  for (int i = 0; i < n; i++) {
    vec2 w = vXZ + (i == 1 ? vec2(E, 0.0) : i == 2 ? vec2(0.0, E) : vec2(0.0));
    float g = max(textureLod(uTerrain, (w - uTerrRect.xy) / uTerrRect.zw, 0.0).r, uCutAt), h = max(g - vA.y, 0.02 * vB.y);
    vec2 d = w - vA.xz;
    vec3 p = vec3((d.x * c + d.y * s - vC.x * h) / vB.x, h / vB.y, (-d.x * s + d.y * c - vC.y * h) / vB.z * vC.z);
    F[i] = outside(p, int(vB.w + 0.5));
  }
  float grow = length(F.yz - F.x) / E;
  // (and round a small stone it all lies closer in)
  o = vec4(max(0.6 - F.x / max(grow, 0.35 / max(vB.x, vB.z)) * mix(6.0, 1.0, smoothstep(0.03, 0.5, vB.y)), 0.0), 0.0, 0.0, 1.0);
}
`

// ---- the Rocky Falls' ridges: many skins of rock in one picture, in bands (massif.js) -----------------------------------------
// uCols: two rows to a band, a column to each of its texels: where on the skin's line and which way is out there; how high the turf lies there, how far down it goes from that, how far in its rays start (m), which row of uBins
export const MASS_BAND = 256
const MASS = SHEET + /* glsl */ `
#define BAND ${MASS_BAND}
uniform highp sampler2D uCols;
// (up over the turf, out)
void massRay(float v, vec4 K, out vec2 from, out vec2 way) {
  float turn = mix(1.5708, 0.68, clamp((v - 0.02) / 0.16, 0.0, 1.0)), d = clamp((v - 0.12) / 0.88, 0.0, 1.0);
  way = vec2(sin(turn), cos(turn));
  from = vec2(-0.7 - (max(K.y - 0.7, 0.1) + 0.81 * K.z) * d, -K.z);
}
`
export const massShapeFrag = MASS + /* glsl */ `
out vec4 o;
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// broken faces (as cliffShapeFrag has them)
float chip(vec3 p, int s) {
  vec3 fl = floor(p), f = p - fl;
  ivec3 i = ivec3(fl);
  float sw = 0.0, sum = 0.0;
  int n = LOOP_N(uForm, 27);
  for (int k = 0; k < n; k++) {
    ivec3 c = ivec3(k % 3, (k / 3) % 3, k / 9) - 1;
    vec3 at = f - vec3(c) - 0.12 - 0.76 * vec3(fh(i + c, s), fh(i + c, s + 1), fh(i + c, s + 2));
    vec3 g = vec3(fh(i + c, s + 3), fh(i + c, s + 4), fh(i + c, s + 5)) - 0.5;
    float w = exp(-20.0 * dot(at, at));
    sw += w;
    sum += w * (dot(at, g / max(length(g), 0.05)) + 0.5 * (fh(i + c, s + 6) - 0.5));
  }
  return sum / max(sw, 1e-6);
}
void main() {
  ivec2 t0 = ivec2(gl_FragCoord.xy);
  int band = t0.y / BAND;
  vec4 L = texelFetch(uCols, ivec2(t0.x, band * 2), 0), K = texelFetch(uCols, ivec2(t0.x, band * 2 + 1), 0);
  if (K.w < 0.0) { o = vec4(0.0, -99.0, 0.0, 0.5); return; }
  vec2 from, way;
  massRay((float(t0.y - band * BAND) + 0.5) / float(BAND), K, from, way);
  vec3 O = vec3(L.x + L.z * from.y, K.x + from.x, L.y + L.w * from.y), D = vec3(L.z * way.y, way.x, L.w * way.y);
  // (nothing in it runs quite straight)
  vec3 q0 = vec3(L.x, O.y + 0.8, L.y) + 60.0;
  vec3 W1 = O + 0.34 * (vec3(fn(q0 * 0.36, 3), fn(q0 * 0.4 + 7.0, 5), fn(q0 * 0.36 + 13.0, 7)) - 0.5) + 0.13 * (vec3(fn(q0 * 1.3, 4), fn(q0 * 1.5 + 3.0, 6), fn(q0 * 1.3 + 9.0, 8)) - 0.5);
  // ---- how far out the outermost of its pieces comes along the ray; and the wall they all stand in ----
  float t = smin((-0.08 - from.x) / way.x, (-0.42 - from.y) / (way.y + 1e-4), 0.1), hash = 0.37, along = 0.0;
  int bin = int(K.w + 0.5), nb = textureSize(uBins, 0).x, n = LOOP_N(uForm, 40);
  for (int i = 0; i < n; i++) {
    if (i >= nb) break;
    float id0 = texelFetch(uBins, ivec2(i, bin), 0).r;
    if (id0 < 0.0) break;
    int id = int(id0 + 0.5);
    vec4 I = texelFetch(uForm, ivec2(NCP, id), 0);
    float a = -1e3, b = 1e3;
    int m = LOOP_N(uForm, NCP);
    for (int k = 0; k < m; k++) {
      vec4 pl = texelFetch(uForm, ivec2(k, id), 0);
      float d = pl.w - dot(pl.xyz, W1), r = dot(pl.xyz, D);
      if (r > 1e-3) b = smin(b, d / r, I.z); else if (r < -1e-3) a = max(a, d / r); else if (d < 0.0) b = -1e3;
    }
    if (b > a && b > t && b < 900.0) { t = b; hash = I.w; along = I.x; }
  }
  // ---- its lesser joints: each piece parted into blocks, one standing back a little from the next, with a crack here and there between them ----
  vec3 q = W1 + D * t;
  float u = dot(q.xz, vec2(cos(along), sin(along))), wide = mix(0.8, 1.9, fract(hash * 17.3)), tall = mix(1.4, 3.4, fract(hash * 31.7));
  float gx = (u + (fract(hash * 7.1) - 0.5) * 0.3 * q.y + 0.35 * (fn(q * 0.8 + 65.0, 11) - 0.5)) / wide + hash * 9.0;
  int cx = int(floor(gx)), sd = int(hash * 977.0);
  float gy = (q.y + (fract(hash * 11.3) - 0.5) * 0.4 * u + 0.3 * (fn(q * 0.7 + 75.0, 12) - 0.5)) / tall + 3.0 * ihash(ivec2(cx, sd));
  int cy = int(floor(gy));
  float b1 = ihash(ivec2(cx * 7 + cy * 31, sd + 5)), ex = min(fract(gx), 1.0 - fract(gx)) * wide, ey = min(fract(gy), 1.0 - fract(gy)) * tall, open1 = smoothstep(0.46, 0.62, fn(q * 0.9 + 91.0, 13));
  open1 *= 1.0 - smoothstep(0.74, 0.9, way.x); // (none across the tops)
  float in1 = 0.17 * b1 * b1 + 0.07 * open1 * (1.0 - smoothstep(0.0, 0.14, ex)) + 0.045 * open1 * (1.0 - smoothstep(0.0, 0.12, ey));
  // ---- its beds: at the same heights in all of it, each standing back from the next by its own share; and the soft seam between two of them, worn out here and there ----
  float bed = (q.y + 0.045 * q.x - 0.03 * q.z + 0.55 * (fn(q * 0.17 + 40.0, 31) - 0.5)) / 1.9 + 50.0, bf = fract(bed), under = (1.0 - bf) * 1.9;
  in1 += 0.13 * ihash(ivec2(int(bed), 7)) + 0.09 * smoothstep(0.02, 0.07, under) * smoothstep(0.34, 0.12, under) * smoothstep(0.42, 0.6, fn(vec3(q.x, bed, q.z) * 0.42 + 23.0, 33));
  // (hardly any of it up under the turf: that lies on it)
  t -= (in1 + 0.1 * chip(q * 0.85 + 60.0, 21) + 0.035 * chip(q * 2.3 + 60.0, 22) + 0.08 * (fn(q * 0.55 + 60.0, 23) - 0.5)) * mix(0.25, 1.0, smoothstep(0.95, 0.75, way.x));
  o = vec4(max(t, 0.02), 0.55 * hash + 0.45 * b1, 0.0, 0.0);
}
`
// Then out into the world. Where a side of a piece lies along the rays the next one goes right past it, and one strip of the skin would have to cover all of that side, drawn out: so nowhere does it fall back
// from one ray to the next by more than a slope (uCell: how far apart they start (m))
export const massPlaceFrag = MASS + /* glsl */ `
uniform highp sampler2D uWhere;
uniform float uCell;
out vec4 o;
void main() {
  ivec2 t0 = ivec2(gl_FragCoord.xy);
  int band = t0.y / BAND, wide = textureSize(uWhere, 0).x - 1;
  vec4 L = texelFetch(uCols, ivec2(t0.x, band * 2), 0), K = texelFetch(uCols, ivec2(t0.x, band * 2 + 1), 0);
  if (K.w < 0.0) { o = vec4(0.0, -99.0, 0.0, 0.5); return; }
  vec2 best = texelFetch(uWhere, t0, 0).rg;
  float own = best.x;
  int n = LOOP_N(uWhere, 48);
  for (int i = 0; i < n; i++) {
    int d = i / 2 + 1, x = t0.x + (i % 2 == 0 ? d : -d);
    if (x < 0 || x > wide || texelFetch(uCols, ivec2(x, band * 2 + 1), 0).w < 0.0) continue;
    vec2 a = texelFetch(uWhere, ivec2(x, t0.y), 0).rg;
    a.x -= 2.0 * uCell * float(d);
    if (a.x > best.x) best = a;
  }
  n = LOOP_N(uWhere, 20);
  for (int i = 0; i < n; i++) {
    int d = i / 2 + 1, y = t0.y + (i % 2 == 0 ? d : -d);
    if (y < band * BAND || y > band * BAND + BAND - 1) continue;
    vec2 a = texelFetch(uWhere, ivec2(t0.x, y), 0).rg;
    a.x -= 3.0 * (K.y + 0.8) / float(BAND) * float(d);
    if (a.x > best.x) best = a;
  }
  vec2 from, way;
  massRay((float(t0.y - band * BAND) + 0.5) / float(BAND), K, from, way);
  o = vec4(vec3(L.x + L.z * from.y, K.x + from.x, L.y + L.w * from.y) + vec3(L.z * way.y, way.x, L.w * way.y) * best.x, best.y + (best.x > own + 0.01 ? 2.0 : 0.0)); // (2 more: that is what it was drawn out to)
}
`
const BANDED = LOOPS + /* glsl */ `
#define BAND ${MASS_BAND}
uniform highp sampler2D uWhere;
ivec2 inBand(ivec2 t, int band) { return ivec2(clamp(t.x, 0, textureSize(uWhere, 0).x - 1), clamp(t.y, band * BAND, band * BAND + BAND - 1)); }
`
export const massSoftFrag = BANDED + /* glsl */ `
out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  int band = t.y / BAND;
  vec4 s = texelFetch(uWhere, t, 0);
  if (s.a > 1.5) {
    // (where it was drawn out it goes in small steps, as the edge it was drawn from does from texel to texel: evened out along that)
    vec3 sum = vec3(0.0);
    float w = 0.0;
    int m = LOOP_N(uWhere, 63);
    for (int i = 0; i < m; i++) {
      ivec2 a = ivec2(i % 7 - 3, i / 7);
      if (t.y - a.y < band * BAND || t.y + a.y > band * BAND + BAND - 1) continue;
      vec4 p = texelFetch(uWhere, inBand(t + a, band), 0), q = texelFetch(uWhere, inBand(t - a, band), 0);
      if (p.a < 1.5 || q.a < 1.5) continue;
      float k = float(4 - abs(a.x)) * float(9 - a.y);
      sum += k * (p.xyz + q.xyz);
      w += 2.0 * k;
    }
    o = vec4(sum / max(w, 1.0), s.a - 2.0);
    return;
  }
  s = vec4(0.0);
  int m = LOOP_N(uWhere, 9);
  for (int i = 0; i < m; i++) {
    ivec2 a = ivec2(i % 3, i / 3) - 1;
    s += float((2 - abs(a.x)) * (2 - abs(a.y))) / 16.0 * vec4(texelFetch(uWhere, inBand(t + a, band), 0).xyz, mod(texelFetch(uWhere, inBand(t + a, band), 0).a, 2.0));
  }
  o = s;
}
`
export const massSkinFrag = MASS + /* glsl */ `
uniform highp sampler2D uWhere;
out vec4 o;
int band;
vec3 at(vec2 t) { ivec2 q = ivec2(t); return texelFetch(uWhere, ivec2(clamp(q.x, 0, textureSize(uWhere, 0).x - 1), clamp(q.y, band * BAND, band * BAND + BAND - 1)), 0).xyz; }
void main() {
  vec2 t = gl_FragCoord.xy;
  band = int(t.y) / BAND;
  vec4 L = texelFetch(uCols, ivec2(int(t.x), band * 2), 0), K = texelFetch(uCols, ivec2(int(t.x), band * 2 + 1), 0);
  if (K.w < 0.0) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 p = at(t), dx = vec3(0.0), dy = vec3(0.0);
  int n = LOOP_N(uWhere, 6);
  for (int i = 0; i < n; i++) {
    float k = float(i % 3) - 1.0, w = k == 0.0 ? 2.0 : 1.0;
    if (i < 3) dx += w * (at(t + vec2(1.0, k)) - at(t + vec2(-1.0, k))); else dy += w * (at(t + vec2(k, 1.0)) - at(t + vec2(k, -1.0)));
  }
  vec2 from, way;
  massRay((t.y - float(band * BAND)) / float(BAND), K, from, way);
  vec3 D = vec3(L.z * way.y, way.x, L.w * way.y), c = cross(dx, dy), nr = length(c) > 1e-9 ? normalize(c) : D;
  if (dot(nr, D) < 0.0) nr = -nr;
  float bend = 0.0, all = 0.0, shut = 0.0, turn = 0.7;
  n = LOOP_N(uWhere, 60);
  for (int i = 0; i < n; i++) {
    float q = (float(i) + 0.5) / 60.0, R = mix(1.5, 70.0, q * q);
    vec3 v = at(t + R * vec2(cos(turn), sin(turn))) - p;
    float l = length(v), up = dot(v, nr) / max(l, 1e-4);
    turn += 2.39996;
    if (i < 30) { float w = exp(-l * l * 60.0); bend += w * up; all += w; }
    shut += max(up - 0.08, 0.0) * (1.0 - smoothstep(0.5, 2.0, l));
  }
  bend /= max(all, 9.0);
  float edge = bend < 0.0 ? smoothstep(0.13, 0.45, -bend) : -smoothstep(0.1, 0.46, bend);
  vec3 f = nr / (abs(nr.x) + abs(nr.y) + abs(nr.z));
  vec2 g = f.y >= 0.0 ? f.xz : (1.0 - abs(f.zx)) * vec2(f.x >= 0.0 ? 1.0 : -1.0, f.z >= 0.0 ? 1.0 : -1.0);
  o = vec4(g, edge, clamp(1.0 - 2.4 * shut / 60.0, 0.0, 1.0));
}
`
export const massMarkFrag = SHEET + BANDED.replace(LOOPS, '') + /* glsl */ `
out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  int band = t.y / BAND;
  vec4 P = texelFetch(uWhere, t, 0);
  float tone = 0.0;
  for (int i = 0; i < 9; i++) tone += texelFetch(uWhere, inBand(t + ivec2(i % 3, i / 3) - 1, band), 0).a / 9.0;
  vec3 p = P.xyz + 60.0;
  float broad = 0.5 * fn(p * 0.32, 151) + 0.5 * fn(p * 0.85 + 3.0, 152), fine = 0.62 * fn(p * 1.2, 153) + 0.38 * fn(p * 2.7 + 7.0, 154), down = fn(p * vec3(1.1, 0.12, 1.1), 155);
  o = vec4(clamp(tone, 0.0, 1.0), clamp(vec3(broad, down, fine) * 1.7 - 0.35, 0.0, 1.0));
}
`
// its mesh points (a: how far down that skin goes)
export const massMeshFrag = BANDED + /* glsl */ `
uniform highp sampler2D uCols;
out vec4 o;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy) * 4;
  int band = t.y / BAND;
  vec3 s = vec3(0.0);
  for (int i = 0; i < 9; i++) s += (i == 4 ? 4.0 : i % 2 == 1 ? 2.0 : 1.0) / 16.0 * texelFetch(uWhere, inBand(t + ivec2(i % 3, i / 3) - 1, band), 0).xyz;
  vec4 K = texelFetch(uCols, ivec2(t.x, band * 2 + 1), 0);
  o = vec4(s, K.x - K.y);
}
`
export const massVert = FIELDS + /* glsl */ `
out vec3 vWP, vF, vP, vQ;
out vec2 vE;
out vec4 vLand;
void main() {
  vQ = vWP = position;
  vE = uv;
  vF = vec3(fogAt(position), position.y - 2.0, 0.5);
  vP = vec3(0.0);
  vLand = vec4(0.0, 1.0, 0.0, 9.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`
export const massLayVert = /* glsl */ `
in float foot;
uniform vec2 uFormL;
uniform vec4 uFormSR;
out float vH;
void main() {
  vec3 w = position;
  // (under a low sun it does not cast all of its height, as the rocks do not)
  w.y = min(w.y, foot + max(w.y - foot, 0.0) * mix(1.0, 0.62, smoothstep(0.9, 2.2, length(uFormL))));
  vH = w.y;
  gl_Position = vec4((w.xz - uFormL * w.y - uFormSR.xy) / uFormSR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
export const massTopVert = /* glsl */ `
uniform vec4 uTopR;
out float vH;
void main() {
  vH = position.y;
  gl_Position = vec4((position.xz - uTopR.xy) / uTopR.zw * 2.0 - 1.0, 0.0, 1.0);
}
`
