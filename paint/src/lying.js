import * as THREE from 'three'
import { bakeVert, LOOPS, TNOISE, FIELDS } from './shaders.js'
import { STAND, COATED, SHEETV } from './stoneshaders.js'

// What lies loose on the rocks: snow, sand, ash. It is no colour of theirs but a layer with a depth of its own, kept from above as the ground's is: how
// deep it lies at each place (uLie), and how high the rock stands under it. The rocks are drawn that much higher there (stoneshaders.js: LIES), it is
// rounded off where it ends, and it throws a shadow on the stone. A stroke of the brush clears it: some is shoved up into a ridge round that, the rest goes
// off the rock (main.js: sandsplash.js throws it). It comes back as the ground's does, as it snows or as the wind brings it: first where it settles first, and
// from there outward, thin at its front and deeper behind it (grown). So does what the weather adds; what it takes away melts off.
//
//   top     the rocks from above: how high the highest stands, and how much the layer wants to lie there (by the coat's own numbers: rockkinds.js)
//   want    the same, a little evened out; and nowhere that the rock breaks away
//   depth   by how far each place is from where it ends: so it lies in caps, thick in the middle and round at the rim, each as wide as its ledge
//   moved   r: how much of its way back is still before it (-1: all of it, just cleared .. 0: none), or what a stroke has heaped on it (m); g: what is melting off (m)
//   lie     what there is of it now, all told; and lie0, a step ago: the rocks go from that to this by uLieT, so that it moves in every frame

const N = 2048, WIN = 46, SMALL = 256, JOIN = 512 // (points to a side; how wide a window round the middle they cover, m)
const STEP = 0.006, MELT = 0.25 // (it goes a step on for each such share of its way back, or while some melts off, each so many s)
const NONE = -900 // (no rock there)
const BURY = 1024, BURIED = 0.6 // (uBury: so many points a side, and how far down it looks, m)
const BASE = LOOPS + TNOISE + /* glsl */ `
#define NONE ${NONE.toFixed(1)}
uniform highp sampler2D uTop;
uniform sampler2D uTerrain;
uniform vec4 uTerrRect, uRect;
in vec2 vUv;
out vec4 o;
ivec2 inIt(ivec2 t) { return clamp(t, ivec2(0), textureSize(uTop, 0) - 1); }
float ground(ivec2 t) { return textureLod(uTerrain, (uRect.xy + (vec2(t) + 0.5) / vec2(textureSize(uTop, 0)) * uRect.zw - uTerrRect.xy) / uTerrRect.zw, 0.0).r; }
float cell() { return uRect.z / float(textureSize(uTop, 0).x); }
// how much of its depth it has come to (0 .. 1), c of its way still before it, where it settles at a (0 first .. 1 - FRONT last)
#define FRONT 0.5
float grown(float c, float a) { float q = clamp((1.0 - c - a) / FRONT, 0.0, 1.0); return q * (2.0 - q); }
`
const wantFrag = BASE + /* glsl */ `
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec2 T = texelFetch(uTop, t, 0).rg;
  if (T.r < NONE) { o = vec4(-2.0); return; }
  float s = 0.0, all = 0.0, drop = 0.0;
  int n = LOOP_N(uTop, 25);
  for (int i = 0; i < n; i++) {
    ivec2 a = ivec2(i % 5, i / 5) - 2;
    vec2 q = texelFetch(uTop, inIt(t + a * 2), 0).rg;
    if (q.r < NONE) continue;
    float w = (3.0 - abs(float(a.x))) * (3.0 - abs(float(a.y))) * (1.0 - smoothstep(0.1, 0.3, abs(q.r - T.r)));
    s += w * q.g;
    all += w;
  }
  // (where it breaks away beside this: a drop steeper than about 65 degrees)
  for (int i = 0; i < 4; i++) {
    ivec2 a = i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(-1, 0) : i == 2 ? ivec2(0, 1) : ivec2(0, -1);
    float h = texelFetch(uTop, inIt(t + a), 0).r;
    drop = max(drop, T.r - (h < NONE ? ground(inIt(t + a)) : h));
  }
  s /= max(all, 1e-3);
  o = vec4(mix(s, -1.0, smoothstep(1.3, 2.2, drop / cell())));
}
`
// how far it is to where it ends (m, no more than uRim): along the rows first, then across them. What stands higher is no end of it: it lies up against that
const reachFrag = BASE + /* glsl */ `
uniform sampler2D uWant, uAlong;
uniform float uMore, uRim;
uniform int uWay;
#define REACH 14
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  float h = texelFetch(uTop, t, 0).r, c = cell(), here = texelFetch(uWant, t, 0).r + uMore, far = uRim;
  if (h < NONE || (uWay == 0 && here <= 0.0)) { o = vec4(0.0); return; }
  int n = LOOP_N(uTop, 2 * REACH + 1);
  for (int i = 0; i < n; i++) {
    int k = i - REACH;
    ivec2 q = inIt(t + (uWay == 0 ? ivec2(k, 0) : ivec2(0, k)));
    float g = texelFetch(uTop, q, 0).r, d = float(abs(k)) * c;
    if (d > far) continue;
    if (uWay == 0) {
      if (k == 0) continue;
      if (g < NONE) { if (ground(q) < h - 0.12) far = min(far, d - 0.5 * c); }
      else if (g < h + 0.12) {
        float w = texelFetch(uWant, q, 0).r + uMore;
        if (w <= 0.0) { float b = texelFetch(uWant, q - ivec2(sign(float(k)), 0), 0).r + uMore; far = min(far, max(d - c * clamp(-w / max(b - w, 1e-3), 0.0, 1.0), 0.0)); }
      }
    } else if (g < NONE) { if (ground(q) < h - 0.12) far = min(far, d - 0.5 * c); }
    else if (g < h + 0.12) {
      float a = texelFetch(uAlong, q, 0).r, w = texelFetch(uWant, q, 0).r + uMore;
      // (where it ends between two rows: else that is a stair of a point each)
      if (k != 0 && w <= 0.0) { float b = texelFetch(uWant, q - ivec2(0, k > 0 ? 1 : -1), 0).r + uMore; far = min(far, max(d - c * clamp(-w / max(b - w, 1e-3), 0.0, 1.0), 0.0)); }
      else far = min(far, sqrt(a * a + d * d));
    }
  }
  o = vec4(max(far, 0.0));
}
`
// (r: how deep; g: how late it settles there: later out in the open than in its nooks and up from its foot, and by a noise)
const depthFrag = BASE + /* glsl */ `
uniform sampler2D uAlong;
uniform float uRim, uDeep;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  float h = texelFetch(uTop, t, 0).r, d = 0.0, all = 0.0, held = 0.0;
  vec2 p = uRect.xy + vUv * uRect.zw;
  float late = clamp((0.68 * tnoise(p * 1.7 + 21.0) + 0.32 * tnoise(p * 4.3 + 5.0) - 0.5) * 1.7 + 0.5, 0.0, 1.0);
  if (h < NONE) { o = vec4(0.0, (1.0 - FRONT) * late, 0.0, 0.0); return; }
  int n = LOOP_N(uTop, 25);
  for (int i = 0; i < n; i++) {
    ivec2 a = ivec2(i % 5, i / 5) - 2, q = inIt(t + a);
    float g = texelFetch(uTop, q, 0).r, w = (3.0 - abs(float(a.x))) * (3.0 - abs(float(a.y)));
    if (g > h + 0.2 || (g < NONE && ground(q) > h - 0.12)) continue; // (what lies on a step above is not of this; and at its foot it goes on into what lies on the ground)
    d += w * texelFetch(uAlong, q, 0).r;
    all += w;
    // (deeper where the rock stands up round it)
    float k = texelFetch(uTop, inIt(t + a * 6), 0).r;
    held += k < NONE ? 0.0 : clamp(k - h, -0.06, 0.16) / 25.0;
  }
  // (none of it hangs over the edge: seen from the side it would come down the rock there in teeth, a texel each)
  d = clamp((d / max(all, 1.0) - 1.5 * cell()) / (uRim - 1.5 * cell()), 0.0, 1.0);
  float full = 0.72 + 0.56 * tnoise(p * 1.3 + 7.0) + 5.0 * max(held, 0.0);
  o = vec4(uDeep * full * mix(d * (2.0 - d), sqrt(d * (2.0 - d)), 0.35 * smoothstep(0.0, 0.3, d)), (1.0 - FRONT) * clamp(late - 4.0 * max(held, 0.0) - 0.3 * (1.0 - smoothstep(0.0, 0.16, h - ground(t))), 0.0, 1.0), 0.0, 0.0);
}
`
// A step on (uGrow: of its way back; uKeep, uMelt: what is left of a heap, and of what melts off), and a stroke from uA to uB (xyz; how wide, how hard). That takes
// what is within its reach, not what lies on a ledge over it or under it
const moveFrag = BASE + /* glsl */ `
uniform sampler2D uWas, uBase;
uniform vec4 uA, uB;
uniform float uGrow, uKeep, uMelt, uDeep;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec2 was = texelFetch(uWas, t, 0).rg, base = texelFetch(uBase, t, 0).rg;
  was = vec2(was.r < 0.0 ? min(was.r + uGrow, 0.0) : was.r * uKeep, max(was.g * uMelt - 0.04 * (1.0 - uMelt), 0.0));
  if (-was.r <= 1.0 - base.g - FRONT) was.r = max(was.r, 0.0); // (it is all there again)
  o = vec4(was, 0.0, 0.0);
  if (uA.w <= 0.0) return;
  vec2 p = uRect.xy + vUv * uRect.zw;
  vec3 d = uB.xyz - uA.xyz;
  float h = texelFetch(uTop, t, 0).r;
  bool bare = h < NONE;
  float stays = 1.0; // (what is shoved onto a steep side falls off it)
  if (bare) h = ground(t); // (what goes on past a rock's foot: lieFrag)
  else {
    // (evened out: down a steep side it stands in steps of a point each, and what is shoved up there would come out in teeth)
    vec2 s = vec2(0.0), up = vec2(0.0);
    int n = LOOP_N(uTop, 25);
    for (int i = 0; i < n; i++) {
      ivec2 b = ivec2(i % 5, i / 5) - 2;
      float g = texelFetch(uTop, inIt(t + b), 0).r;
      if (abs(g - h) < 0.25) { s += vec2(g, 1.0); up += (g - h) * vec2(b); }
    }
    h = s.x / max(s.y, 1.0);
    stays = 1.0 - smoothstep(0.55, 1.1, length(up) / (50.0 * cell()));
  }
  vec3 at = vec3(p.x, h, p.y);
  float s = clamp(dot(at - uA.xyz, d) / max(dot(d, d), 1e-6), 0.0, 1.0);
  vec3 off = at - uA.xyz - d * s;
  off.y *= 0.7;
  float e = length(off) / uA.w + 0.16 * (tnoise(p * 5.3) - 0.5) + 0.03 * (tnoise(p * 15.0 + 4.7) - 0.5);
  if (e > 1.7) return;
  float cut = (1.0 - smoothstep(0.7, 0.98, e)) * uB.w;
  o.rg = vec2(min(was.r, mix(was.r, -1.0, cut)), was.g * (1.0 - cut));
  // (a faint stroke takes its share of what lies there, as it does on the ground. By how far it has to come back alone that would be next to none: the first half of that way hardly shows)
  if (uB.w < 1.0) {
    float left = grown(max(-was.r, 0.0), base.g) * (1.0 - uB.w);
    o.r = min(was.r, mix(was.r, -clamp(1.0 - base.g - FRONT * (1.0 - sqrt(1.0 - left)), 0.0, 1.0), 1.0 - smoothstep(0.7, 0.98, e)));
  }
  if (bare || o.r < -0.02) return;
  // (and round it what was shoved aside; not into what was cleared before)
  float ridge = 0.85 * uB.w * stays * smoothstep(0.96, 1.16, e) * (1.0 - smoothstep(1.18, 1.68, e)) * smoothstep(0.3, 0.8, (base.r + max(was.r, 0.0)) / max(uDeep, 1e-3));
  o.r = max(o.r, min(ridge * base.r * (0.7 + 0.6 * tnoise(p * 11.0 + 9.0)), 0.7 * uDeep));
}
`
// What it is to come to has changed (uBase0: what that was): it lies as deep as it did, and goes on from there. Where there was none it begins anew, the sooner the nearer some lies already
const carryFrag = BASE + /* glsl */ `
uniform sampler2D uWas, uBase, uBase0;
float lain(ivec2 t) { vec2 w = texelFetch(uWas, t, 0).rg, b = texelFetch(uBase0, t, 0).rg; return max(b.r, 0.0) * grown(max(-w.r, 0.0), b.g) + w.g; }
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  vec2 was = texelFetch(uWas, t, 0).rg, b = texelFetch(uBase, t, 0).rg;
  float lay = lain(t), heap = max(was.r, 0.0);
  if (b.r <= 1e-4) o = vec4(0.0, lay + heap, 0.0, 0.0);
  else if (lay >= b.r) o = vec4(heap, lay - b.r, 0.0, 0.0);
  else if (heap > 0.0 && lay > 0.9 * b.r) o = vec4(heap, 0.0, 0.0, 0.0);
  else {
    float c = 1.0 - b.g - FRONT * (1.0 - sqrt(1.0 - lay / b.r));
    if (lay < 2e-4) {
      float near = 0.0;
      int n = LOOP_N(uTop, 60);
      for (int i = 0; i < n; i++) {
        float r = 0.05 * float(i / 12 + 1), a = 0.5236 * float(i) + 0.26 * float(i / 12);
        near = max(near, smoothstep(0.0, 0.02, lain(inIt(t + ivec2(round(vec2(cos(a), sin(a)) * r / cell()))))) * (1.0 - r / 0.3));
      }
      c = max(1.0 - b.g * near, -was.r);
    }
    o = vec4(-c, heap, 0.0, 0.0);
  }
}
`
// all told: how deep, how high the rock stands under it, and how its top slopes (m up for each m): broadly as the rock does, with none of that's small bumps, and round where it ends
const lieFrag = BASE + /* glsl */ `
uniform sampler2D uBase, uWas;
uniform float uShape;
float deep(vec2 uv) { vec2 b = textureLod(uBase, uv, 0.0).rg, m = textureLod(uWas, uv, 0.0).rg; return max(b.r, 0.0) * grown(max(-m.r, 0.0), b.g) + max(m.r, 0.0) + m.g; }
float next(vec2 uv, float own) { return textureLod(uTop, uv, 0.0).r < NONE ? own : deep(uv); }
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  float h = texelFetch(uTop, t, 0).r;
  vec2 e = 2.5 / vec2(textureSize(uTop, 0));
  if (h < NONE) {
    // (past a rock's foot it goes on as it lay there, a few points far: else its end there would be as ragged as the points are)
    o = vec4(0.0, ground(t), 0.0, 0.0);
    float near = NONE - 1.0;
    for (int i = 0; i < 8; i++) near = max(near, texelFetch(uTop, inIt(t + ivec2(round(vec2(cos(float(i) * 0.7854), sin(float(i) * 0.7854)) * 2.4))), 0).r);
    if (near < NONE) return;
    vec2 s = vec2(0.0);
    int n = LOOP_N(uTop, 49);
    for (int i = 0; i < n; i++) {
      ivec2 a = ivec2(i % 7, i / 7) - 3, q = inIt(t + a);
      float g = texelFetch(uTop, q, 0).r;
      if (g < NONE || g > o.g + 0.3) continue;
      s += vec2(deep((vec2(q) + 0.5) / vec2(textureSize(uTop, 0))), 1.0) / (0.5 + dot(vec2(a), vec2(a)));
    }
    if (s.y > 0.0) o.r = s.x / s.y;
    return;
  }
  vec4 g2 = vec4(0.0, 0.0, 1e-3, 1e-3);
  vec2 even = vec2(0.0, 1e-3);
  int n = LOOP_N(uTop, 25);
  for (int i = 0; i < n; i++) {
    ivec2 a = ivec2(i % 5, i / 5) - 2;
    vec2 b = vec2(a);
    float g = texelFetch(uTop, inIt(t + a * 3), 0).r - h, w = (3.0 - abs(b.x)) * (3.0 - abs(b.y)) * (1.0 - smoothstep(0.12, 0.24, abs(g)));
    g2 += w * vec4(b * g, b * b);
    even += w * vec2(g, 1.0);
  }
  // (down a steep side it stands as evenly as that does, not in steps of a point each: what lies there would end in teeth)
  h += min(even.x / even.y, 0.0) * smoothstep(0.9, 1.8, length(g2.xy / g2.zw) / (3.0 * cell()));
  // (and nor does it show there how its depth changes: from above that lies in stripes)
  float d = deep(vUv), shows = uShape * (1.0 - smoothstep(0.3, 0.75, length(g2.xy / g2.zw) / (3.0 * cell())));
  o = vec4(d, h, 0.8 * g2.xy / g2.zw / (3.0 * cell()) + shows * vec2(next(vUv + vec2(e.x, 0.0), d) - next(vUv - vec2(e.x, 0.0), d), next(vUv + vec2(0.0, e.y), d) - next(vUv - vec2(0.0, e.y), d)) / (5.0 * cell()));
}
`
// (the same, few enough points for the processor to know it by)
const smallFrag = BASE + /* glsl */ `
uniform sampler2D uWas;
void main() {
  float s = 0.0;
  for (int i = 0; i < 4; i++) s += textureLod(uWas, vUv + (vec2(i & 1, i >> 1) - 0.5) * 0.5 / ${SMALL.toFixed(1)}, 0.0).r;
  o = vec4(s / 4.0);
}
`
// How far under the ground the rock at a place lies (uBury; m, BURIED: there is none, or none so near): a groove in what lies on the ground goes no deeper than that. A little
// wider than the rock, and eased
const buryFrag = BASE + /* glsl */ `
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy) * ${N / BURY};
  float s = 0.0;
  int n = LOOP_N(uTop, 9);
  for (int i = 0; i < n; i++) {
    ivec2 a = ivec2(i % 3, i / 3) - 1;
    float u = ${BURIED.toFixed(2)};
    for (int k = 0; k < 4; k++) {
      ivec2 q = inIt(t + a * ${N / BURY} + ivec2(k & 1, k >> 1) * 3 - 1);
      u = min(u, max(ground(q) - texelFetch(uTop, q, 0).r, 0.0));
    }
    s += u * float((2 - abs(a.x)) * (2 - abs(a.y)));
  }
  o = vec4(s / 16.0);
}
`
// Where it comes down to a rock's foot it runs on into what lies on the ground, as one: how much of the feet round a place it covers, how high it stands over the ground there, and how that slopes
// (uJoin: rock and ground both go by it). First in few points, then evened out over a stride, along and across
const footFrag = BASE + /* glsl */ `
uniform sampler2D uLie, uLie0;
uniform float uLieT;
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy) * ${N / JOIN};
  vec4 s = vec4(0.0);
  int n = LOOP_N(uTop, ${(N / JOIN) ** 2});
  for (int i = 0; i < n; i++) {
    ivec2 q = t + ivec2(i % ${N / JOIN}, i / ${N / JOIN});
    float h = texelFetch(uTop, q, 0).r;
    if (h < NONE) continue;
    float up = h - ground(q), d = mix(texelFetch(uLie0, q, 0).r, texelFetch(uLie, q, 0).r, uLieT), on = smoothstep(0.004, 0.02, d);
    up += d * smoothstep(0.0, 0.14, up);
    s += vec4(vec2(on, 1.0) * (1.0 - smoothstep(0.1, 0.4, up)), on * up * vec2(1.0 - smoothstep(0.35, 0.7, up), 1.0 - smoothstep(0.6, 1.3, up)));
  }
  o = s / float(max(n, 1));
}
`
const joinFrag = BASE + /* glsl */ `
uniform sampler2D uAlong;
uniform int uWay;
// (near: 13 cm, and wide: 38 cm. What banks up against a rock is steep close to it and runs out a long way)
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy), end = textureSize(uAlong, 0) - 1;
  if (uWay == 2) {
    // (how the two together slope)
    #define TALL(a) dot(texelFetch(uAlong, clamp(t + a, ivec2(0), end), 0).ba, vec2(0.5, 0.75))
    o = vec4(texelFetch(uAlong, t, 0).r, TALL(ivec2(0)), vec2(TALL(ivec2(1, 0)) - TALL(ivec2(-1, 0)), TALL(ivec2(0, 1)) - TALL(ivec2(0, -1))) / ${((2 * WIN) / JOIN).toFixed(6)});
    return;
  }
  vec4 s = vec4(0.0);
  vec2 all = vec2(0.0);
  int n = LOOP_N(uTop, 23);
  for (int i = 0; i < n; i++) {
    int k = i - 11;
    vec2 w = exp(-0.5 * float(k * k) / vec2(2.25, 18.0));
    vec4 v = texelFetch(uAlong, clamp(t + (uWay == 0 ? ivec2(k, 0) : ivec2(0, k)), ivec2(0), end), 0);
    s += w.xxxy * v;
    all += w;
  }
  s /= all.xxxy;
  o = uWay == 0 ? s : vec4(smoothstep(0.1, 0.7, s.r / max(s.g, 1e-3)), s.g, s.ba);
}
`
// ---- from above -----
const upTo = 'gl_Position = vec4((w.xz - uRect.xy) / uRect.zw * 2.0 - 1.0, clamp(-w.y / 40.0, -1.0, 1.0), 1.0);'
const topVert = FIELDS + STAND + /* glsl */ `
in vec4 iE;
uniform vec4 uRect;
out vec3 vWP;
out vec2 vE;
flat out vec4 vB, vC;
flat out vec3 vR;
void main() {
  vec3 p, w = standAt(p);
  vWP = w;
  vE = position.xy / float(textureSize(uFormP, 0).x - 1);
  vB = iB;
  vC = iC;
  vR = vec3(cos(iA.w), sin(iA.w), iE.y);
  ${upTo}
}
`
// how much it wants to lie here: by the coat's own numbers, with noises that lie over the land, not over the rock
const WANTS = /* glsl */ `
uniform vec4 uDeepK;
float wants(vec3 p, vec3 n, float up, vec4 S, float share, float hash) {
  int k = int(uDeepK.x + 0.5);
  vec4 M = vec4(0.5, clamp((tfbm(p.xz * 0.8 + 3.0) - 0.5) * 1.9 + 0.5, 0.0, 1.0), 0.5, clamp((tfbm(p.xz * 2.6 + 17.0) - 0.5) * 1.9 + 0.5, 0.0, 1.0));
  return coatAt(k, n, up, S, M, shareOf(k, share, hash)) - (uCoat[k * 5 + 4].z - 1.0) * 1.6;
}
`
const topFrag = FIELDS + TNOISE + COATED + WANTS + /* glsl */ `
uniform highp sampler2DArray uSkinA;
uniform float uFirst, uWhole;
in vec3 vWP;
in vec2 vE;
flat in vec4 vB, vC;
flat in vec3 vR;
out vec4 o;
void main() {
  float up = vWP.y - terrainAt(vWP.xz).x;
  if (uWhole > 0.5) {
    // (all of it, under the ground too, for uBury; but a small stone stands bare in a groove, down to its floor)
    if (max(vB.x, vB.z) < 0.6) discard;
    o = vec4(vWP.y, 0.0, 0.0, 1.0);
    return;
  }
  if (up < 0.0) discard;
  vec4 S = texture(uSkinA, vec3(vE, vB.w - uFirst), 1.0);
  // (the small ones keep less of it: else nothing of them would be seen)
  o = vec4(vWP.y, wants(vWP, facing(S.xy, vB, vC, vR.xy), up, S, vR.z, vC.w) - 0.45 * (1.0 - smoothstep(0.12, 0.4, vB.y)), 0.0, 1.0);
}
`
// (a headland's drop: only where it stands well out of the land's own snow)
const sheetTopVert2 = FIELDS + SHEETV + /* glsl */ `
uniform vec4 uRect;
out vec3 vWP;
out vec2 vE;
void main() {
  vec3 w = sheetAt();
  vWP = w;
  vE = (position.xy * vec2(4.0, 3.2) + 0.5) / vec2(4096.0, 512.0);
  ${upTo}
}
`
const sheetTopFrag2 = FIELDS + TNOISE + COATED + WANTS + /* glsl */ `
uniform highp sampler2D uSheetA;
uniform float uWhole;
in vec3 vWP;
in vec2 vE;
out vec4 o;
void main() {
#ifdef WALL
  float over = vWP.y - terrainAt(vWP.xz).x;
#else
  float over = vWP.y - rimPlan(vWP.xz).b;
#endif
  if (uWhole < 0.5 && over > -0.4 && over < 0.03) discard;
  vec4 S = texture(uSheetA, vE, 1.5);
  o = vec4(vWP.y, wants(vWP, facing(S.xy, vec4(1.0), vec4(0.0, 0.0, 1.0, 0.0), vec2(1.0, 0.0)), 2.0, S, 0.5, 0.37), 0.0, 1.0);
}
`

// rocks: () => [[a mesh of them, which size of skin], ..]; skins: each size's uSkinA, uFirst; own: uFormP; look: the coats (uCoat, uDeepK)
export function createLying(renderer, mat, U, { own, look, skins }) {
  const L = { uLie: { value: null }, uLie0: { value: null }, uLieT: { value: 1 }, uLieR: { value: new THREE.Vector4(0, 0, 0, 0) } } // (what the rocks read)
  const rect = new THREE.Vector4(-WIN / 2, -WIN / 2, WIN, WIN), uRect = { value: rect }, uWhole = { value: 0 }
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), topScene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const B = { uTop: { value: null }, uTerrain: U.uTerrain, uTerrRect: U.uTerrRect, uRect, uWant: { value: null }, uAlong: { value: null }, uBase: { value: null }, uWas: { value: null }, uMore: { value: 0 }, uRim: { value: 0.2 }, uDeep: { value: 0.1 }, uWay: { value: 0 }, uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() }, uGrow: { value: 0 }, uKeep: { value: 1 }, uMelt: { value: 1 }, uBase0: { value: null }, uShape: { value: 1 }, uLie: L.uLie, uLie0: L.uLie0, uLieT: L.uLieT }
  const passM = (frag) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: bakeVert, fragmentShader: frag, uniforms: B, depthTest: false, depthWrite: false })
  const wantM = passM(wantFrag), reachM = passM(reachFrag), depthM = passM(depthFrag), moveM = passM(moveFrag), carryM = passM(carryFrag), lieM = passM(lieFrag)
  const side = { side: THREE.DoubleSide }
  let topM = null
  const tops = () => (topM ??= skins.map((s) => mat(topVert, topFrag, side, { ...own, ...look, ...s, uRect, uWhole })))
  const sheetTop = (own2, defines = { RIM: 1 }) => mat(sheetTopVert2, sheetTopFrag2, { ...side, defines }, { ...look, ...own2, uRect, uWhole })
  const rt = (n, format, more) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...more })
  const smallM = passM(smallFrag), footM = passM(footFrag), joinM = passM(joinFrag), buryM = passM(buryFrag)
  let R = null, on = false, rim = 0.2, deep = 0.1, much = NaN, cur = 0, one = false
  let way = 0, melts = 0, t = 1, owed = 0, since = 0, whole = false // (the longest way back any of it has before it, how much of it may still melt off; how far on it is from lie0 to lie; what it is behind by, of its way and s; it is to lie at once as the weather leaves it)
  const _c = new THREE.Color(), NOWHERE = new THREE.Vector4(0, 0, 0, 0)
  function draw(what, eye, to, box = null, clear = null) {
    const was = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.autoClear = false
    to.scissorTest = !!box
    if (box) to.scissor.set(...box)
    renderer.setRenderTarget(to)
    if (clear !== null) {
      const a = renderer.getClearAlpha()
      renderer.getClearColor(_c)
      const c = _c.clone()
      renderer.setClearColor(clear, 1)
      renderer.clear()
      renderer.setClearColor(c, a)
    }
    if (what) renderer.render(what, eye)
    renderer.autoClear = auto
    renderer.setRenderTarget(was)
  }
  const pass = (m, to, box) => { quad.material = m; draw(scene, cam, to, box) }
  // The layer of the map that has just opened. meshes: the rocks', [geometry, which size's skin]; more: others to draw from above (a headland's drop); rim1: how far in from where it ends it
  // grows to its full depth (m), deep1: that depth
  // shape: how plainly it is rounded at its ends; joins: it runs on into what lies on the ground (uJoin)
  function open(meshes, more, rim1, deep1, shape = 1, joins = false) {
    if (!R) R = { top: rt(N, THREE.RGFormat, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), want: rt(N, THREE.RedFormat), a: rt(N, THREE.RedFormat), b: rt(N, THREE.RedFormat), base: rt(N, THREE.RGFormat), base0: rt(N, THREE.RGFormat), lie: rt(N, THREE.RGBAFormat), lie0: rt(N, THREE.RGBAFormat), small: rt(SMALL, THREE.RGBAFormat), bury: rt(BURY, THREE.RedFormat), foot: rt(JOIN, THREE.RGBAFormat), along: rt(JOIN, THREE.RGBAFormat), join: rt(JOIN, THREE.RGBAFormat), moved: [rt(N, THREE.RGFormat), rt(N, THREE.RGFormat)] }
    on = true
    rim = rim1
    deep = deep1
    B.uShape.value = shape
    topScene.clear()
    for (const [g, k] of meshes) { const m = new THREE.Mesh(g, tops()[k]); m.frustumCulled = false; topScene.add(m) }
    if (more) topScene.add(more)
    B.uTop.value = R.top.texture
    if (joins) {
      uWhole.value = 1
      draw(topScene, cam, R.top, null, new THREE.Color(NONE - 100, 0, 0))
      uWhole.value = 0
      pass(buryM, R.bury)
    }
    draw(topScene, cam, R.top, null, new THREE.Color(NONE - 100, 0, 0))
    pass(wantM, R.want)
    B.uWant.value = R.want.texture
    still()
    much = NaN
    L.uLieR.value.copy(rect)
    one = joins
    U.uJoinR.value.copy(one ? rect : NOWHERE)
    U.uBury.value = one ? R.bury.texture : null
  }
  // nothing of it moved
  function still() {
    if (!R) return
    for (const r of R.moved) draw(null, null, r, null, new THREE.Color(0, 0, 0))
    way = melts = owed = since = 0
  }
  // How much of it there is to be (1: as its coat has it): k as the weather will leave it, k0 as it has now. It comes to that in time (settle); at once as a map opens, or after now()
  // (k is the weather's own, not what that has come to: else it would have to be laid out anew over and over, a thin strip more each time)
  function amount(k, k0 = k) {
    if (!on) return
    const once = Number.isNaN(much) || whole
    whole = false
    if (once) k = k0
    if (!once && Math.abs(k - much) < 0.012) return
    much = k
    B.uMore.value = (k - 1) * 1.6
    B.uRim.value = rim
    B.uDeep.value = deep * Math.min(1.35, Math.max(0.35, 1 + 1.6 * (k - 1)))
    B.uWay.value = 0
    pass(reachM, R.a)
    B.uAlong.value = R.a.texture
    B.uWay.value = 1
    pass(reachM, R.b)
    B.uAlong.value = R.b.texture
    ;[R.base, R.base0] = [R.base0, R.base]
    pass(depthM, R.base)
    B.uBase.value = R.base.texture
    if (once) { still(); t = 1; return tell() }
    B.uBase0.value = R.base0.texture
    B.uWas.value = R.moved[cur].texture
    pass(carryM, R.moved[1 - cur])
    cur = 1 - cur
    way = melts = 1
  }
  const now = () => { whole = true }
  function show() {
    L.uLie.value = R.lie.texture
    L.uLie0.value = R.lie0.texture
    join()
  }
  // (as it is now, between lie0 and lie: in every frame it moves)
  function join() {
    L.uLieT.value = t
    if (!one) return
    pass(footM, R.foot)
    B.uAlong.value = R.foot.texture
    B.uWay.value = 0
    pass(joinM, R.along)
    B.uAlong.value = R.along.texture
    B.uWay.value = 1
    pass(joinM, R.foot)
    B.uAlong.value = R.foot.texture
    B.uWay.value = 2
    pass(joinM, R.join)
    U.uJoin.value = R.join.texture
  }
  // (what there is of it, drawn into lie; into lie0 as well: at once)
  function tell(box, both = true) {
    B.uWas.value = R.moved[cur].texture
    pass(lieM, R.lie, box)
    if (both) pass(lieM, R.lie0, box)
    stale = true
    show()
  }
  // How deep it lies at (x, z), m: as it was a quarter of a second ago or so (read back from the graphics card, without waiting for it)
  let stale = false, asked = -Infinity, reading = false, known = null
  function ask() {
    if (!stale || reading || performance.now() - asked < 250) return
    stale = false
    reading = true
    asked = performance.now()
    B.uWas.value = R.lie.texture
    pass(smallM, R.small)
    const of = R, to = new Uint16Array(SMALL * SMALL * 4)
    const read = renderer.readRenderTargetPixelsAsync(R.small, 0, 0, SMALL, SMALL, to), gl = renderer.getContext()
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null) // (three leaves that bound while it waits, and whatever else is read meanwhile would fail)
    read.then(() => { if (R === of) known = to }, () => {}).finally(() => { reading = false })
  }
  function depthAt(x, z) {
    if (!on || !known) return 0
    const i = Math.floor(((x - rect.x) / WIN) * SMALL), j = Math.floor(((z - rect.y) / WIN) * SMALL)
    return i < 0 || j < 0 || i >= SMALL || j >= SMALL ? 0 : THREE.DataUtils.fromHalfFloat(known[(j * SMALL + i) * 4])
  }
  const boxOf = (a, b, r, n) => {
    const at = (v, o) => ((v - o) / WIN) * n, x0 = Math.max(0, Math.floor(at(Math.min(a.x, b.x) - r, rect.x))), y0 = Math.max(0, Math.floor(at(Math.min(a.z, b.z) - r, rect.y)))
    return [x0, y0, Math.min(n, Math.ceil(at(Math.max(a.x, b.x) + r, rect.x))) - x0, Math.min(n, Math.ceil(at(Math.max(a.z, b.z) + r, rect.y))) - y0]
  }
  // A stroke from a to b ({ x, y, z }), r to either side, k how hard (0 .. 1)
  function brush(a, b, r, k = 1) {
    if (!on || !R || Number.isNaN(much)) return
    const box = boxOf(a, b, 2 * r + 0.1, N)
    if (box[2] <= 0 || box[3] <= 0) return
    B.uA.value.set(a.x, a.y, a.z, r)
    B.uB.value.set(b.x, b.y, b.z, k)
    B.uGrow.value = 0
    B.uKeep.value = B.uMelt.value = 1
    // (both hold the same but for what the last stroke changed: this one reads that, so it is copied over first)
    const from = R.moved[cur], to = R.moved[1 - cur]
    B.uWas.value = from.texture
    pass(moveM, to, box)
    B.uWas.value = to.texture
    B.uA.value.w = 0
    pass(moveM, from, box)
    way = 1
    tell(boxOf(a, b, 2 * r + 0.2, N))
  }
  // It comes back: k is the share of its way it has come in this frame (0 .. 1), dt how long that took (s)
  function settle(k, dt) {
    if (!on || Number.isNaN(much)) return
    ask()
    if (!way && !melts && t >= 1) return
    owed += k
    since += dt
    t += way || melts ? Math.max(k / STEP, melts ? dt / MELT : 0) : dt / MELT
    if (t < 1 || (!way && !melts)) { t = Math.min(t, 1); join(); return }
    // (it has come to lie: from there a step on)
    t = Math.min(t - 1, 0.99)
    B.uGrow.value = owed < STEP / 2 ? 0 : owed // (less than that would be lost in how finely it is kept)
    B.uKeep.value = Math.exp(-3.2 * B.uGrow.value)
    B.uMelt.value = Math.exp(-since / 2.5)
    way = Math.max(0, way - B.uGrow.value)
    melts = melts * B.uMelt.value < 0.02 ? 0 : melts * B.uMelt.value
    if (B.uGrow.value) owed = 0
    since = 0
    B.uA.value.w = 0
    if (!way && !melts) still()
    else {
      B.uWas.value = R.moved[cur].texture
      pass(moveM, R.moved[1 - cur])
      cur = 1 - cur
    }
    ;[R.lie, R.lie0] = [R.lie0, R.lie]
    tell(null, false)
  }
  // it lies as it fell again
  function clear() {
    if (!on || Number.isNaN(much)) return
    still()
    t = 1
    tell()
  }
  function close() {
    if (!on) return
    on = false
    known = null
    L.uLieR.value.set(0, 0, 0, 0)
    U.uJoinR.value.set(0, 0, 0, 0)
    L.uLie.value = L.uLie0.value = U.uJoin.value = U.uBury.value = null
    for (const r of [R.top, R.want, R.a, R.b, R.base, R.base0, R.lie, R.lie0, R.small, R.bury, R.foot, R.along, R.join, ...R.moved]) r.dispose()
    R = null
  }
  // everything it draws with, for compileAhead (main.js), as stones.ahead has it
  function ahead(half) {
    const m = (x) => [new THREE.Mesh(quad.geometry, x), half, cam, scene]
    return [wantM, reachM, depthM, moveM, carryM, lieM, smallM, footM, joinM, buryM, ...tops()].map(m)
  }
  return { L, open, amount, now, brush, settle, depthAt, clear, close, ahead, sheetTop, get on() { return on }, get R() { return R } }
}
