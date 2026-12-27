import { FIELDS } from './shaders.js'

// ---- the falling water (falls.js) ----
const FALL = /* glsl */ `
uniform vec4 uFallK; // the time (s), how hard it rains, how it is drawn down (m/s2), how the air holds it (1/s)
uniform sampler2D uTile; // what it bunches into: great heads, small ones, the brush, broad noise (whitewater.js: 3.2 m across, 3 s along)
uniform sampler2D uBillow; // (whitewater.js: round billows heaped close, great ones with lesser on them: r; the lesser alone: g; broad noise: b)
// (where in that a place along the edge lies: what falls far is a great body of water, and bunches into broader shapes)
float greatOf(float drop) { return smoothstep(3.6, 6.4, drop); }
float across(float m, float s, float drop) { return m / mix(2.7, 4.6, greatOf(drop)) + s * 0.173; }
float hash1(float n) { return fract(sin(n) * 43758.5453); }
// How far what it bunches into stands out of it (about 0 .. 1.2): broad swells, the heads that drop ahead in them, and billows; its forms only, soft: how they are painted is another matter (bodyFrag). k: how far it has broken up
float relief(vec2 q, float k) {
  vec4 W = TAKE(uTile, q * vec2(0.8, 0.5) + 0.21);
  q += vec2(0.05 * (W.a - 0.5), 0.035 * (W.a - 0.5));
  return 0.66 * (W.a - 0.35) + 0.50 * TAKE(uTile, q).r + mix(0.16, 0.40, k) * TAKE(uBillow, q * vec2(1.0, 2.6) + 0.13).r;
}
`
const COARSE = '#define TAKE(tex, q) textureLod(tex, q, 3.4)\n', FINE = '#define TAKE(tex, q) textureLod(tex, q, uSoft)\nfloat uSoft = 3.0;\n'
// how much of its light the rock before it keeps off (stones.js: how high what stands in the light's way does, on every ray of it)
const SHADE = /* glsl */ `
uniform sampler2D uFormS;
uniform vec4 uFormSR;
uniform vec2 uFormL;
float shaded(vec3 p, float a, float b) { vec2 u = (p.xz - uFormL * p.y - uFormSR.xy) / uFormSR.zw, c = abs(u - 0.5); return max(c.x, c.y) < 0.5 ? smoothstep(a, b, textureLod(uFormS, u, 1.0).r - p.y) : 0.0; }
`
// A fall is a body of water, with a front, two sides and a back: a ring of points (falls.js) that is carried over the edge and down, swells as air gets into it, and stands out wherever a head of water comes by
export const bodyVert = COARSE + FALL + SHADE + /* glsl */ `
in vec4 aA, aB, aC, aD; // where it leaves the edge (x, y, z), how fast; which way (x, z), how much further to the side it has got at its foot (x, z, m); how far round it (m), which way it faces there (1, 0: ahead, 0, +-1: to a side), down it (0 .. 1); how far it falls (m), how long its edge is (m), its own number, whether it goes on down into the mist
out vec4 vAt;           // how far round it (m), since it left the edge (s), how far down (m), how fast (m/s)
out vec4 vTo;           // which way it faces there, how far from its end (m), how much of its light the rock keeps off
out vec3 vWP, vFace, vRound, vDown; // (the frame its shapes stand on: out, round it, down it)
flat out vec4 vOwn;     // how far it falls (m), its own number, how long its edge is if it ends in the mist (m, or 0), how far its shapes stand out at most (m)
void main() {
  float T = sqrt(2.0 * aD.x / uFallK.z) * 1.05, t = mix(-0.5, 1.06 * T, pow(aC.w, 0.8)), f = max(t, 0.0), s = aD.z;
  float down = 0.5 * uFallK.z * f * f, away = exp(-uFallK.w * f), out1 = t < 0.0 ? aA.w * t : aA.w * (1.0 - away) / uFallK.w, share = clamp(down / aD.x, 0.0, 1.0);
  vec2 way = aB.xy, side = vec2(-way.y, way.x), go = vec2(aA.w * away, uFallK.z * f);
  float fast = length(go);
  // ahead of it, square to the way it goes: up where it leaves the edge, outward where it falls
  vec3 ahead = normalize(vec3(way.x * go.y, go.x, way.y * go.y)), along = normalize(vec3(way.x * go.x, -go.y, way.y * go.x)), over = vec3(side.x, 0.0, side.y);
  vec3 face = ahead * aC.y + over * aC.z, round1 = over * aC.y - ahead * aC.z;
  // how thick it is, and how far its shapes stand out
  float thick0 = 0.07, swell = 0.115 * sqrt(down) + 0.022 * down, most = 0.16 + 0.085 * sqrt(aD.x) + 0.08 * greatOf(aD.x), up = most * smoothstep(0.02, 1.5, down);
  float H = relief(vec2(across(aC.x, s, aD.x), (uFallK.x - t) / 3.0), smoothstep(0.5, 1.5, t));
  // (its sides hang back a little, and its back is smooth)
  float r = thick0 + swell + up * (H - 0.22) * mix(0.45, 1.0, smoothstep(-0.6, 0.4, aC.y));
  vec3 p = vec3(aA.x, aA.y, aA.z);
  p.xz += way * out1 + aB.zw * pow(share, 0.75);
  p.y -= down;
  vWP = p + face * r - ahead * thick0 + vec3(0.0, 0.02 * smoothstep(0.35, 0.05, down), 0.0);
  vAt = vec4(aC.x, t, down, fast);
  vTo = vec4(aC.yz, 0.0, shaded(vWP + face * 0.2, 0.15, 1.0));
  vFace = face; vRound = round1; vDown = along;
  vOwn = vec4(aD.x, s, aD.w * aD.y, most);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.0);
}
`
// The light on white water, as the river's pass has it (waterFrag); and how much of the sun gets down into the gorge
const LIGHT = /* glsl */ `
uniform sampler2D uLut, uValeN;
uniform float uWaterRow;
uniform vec4 uWater2, uPlunge, uValeD; // -, -, steel (grey under rain cloud), sun; where the fall comes down (x, z)
uniform vec3 uBg, uSky, uRayCol;
vec3 ramp(float t) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), uWaterRow), 0.0).rgb; }
float dayNow() { return smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257); }
// how much sun there is y m up or down
float sunAt(vec3 p) {
  float low = textureLod(uValeN, (p.xz - uValeD.zw) / (2.0 * uValeD.y) + 0.5, 2.0).r;
  return mix(low, 1.0, smoothstep(-15.0, -1.0, p.y) * smoothstep(0.15, 0.7, dot(uSunDir.xz, vec2(0.811, 0.585)))) * uKey.x * uWater2.w;
}
vec3 whiteNow(float sun, float dayK) {
  vec3 sky = mix(mix(uBg, ramp(0.88), 0.5), uSky, 0.35);
  return mix(mix(sky, vec3(1.0), 0.72), ramp(0.98), 0.28) * mix(0.77, 1.0, sun) * mix(0.55, 1.0, dayK) * mix(vec3(0.76, 0.94, 1.1), vec3(1.0), dayK * mix(0.5, 1.0, sun));
}
// The tones white water is painted in: cream over a pale blue grey where the sun is on it, lavender over blue where it is not. to: 0 .. 1, how light; laid in four flat steps with a soft edge (w) to each
vec3 painted(float to, float w, float sun, float dayK) {
  vec3 S = whiteNow(0.0, dayK), W = whiteNow(1.0, dayK) * vec3(1.05, 1.0, 1.03) * mix(vec3(1.0), uRayCol / max(max(uRayCol.r, uRayCol.g), uRayCol.b), 0.14);
  vec3 c = mix(S * vec3(0.51, 0.60, 0.73), W * vec3(0.52, 0.61, 0.74), sun);
  c = mix(c, mix(S * vec3(0.64, 0.72, 0.84), W * vec3(0.70, 0.77, 0.85), sun), smoothstep(0.25 - w, 0.25 + w, to));
  c = mix(c, mix(S * vec3(0.79, 0.85, 0.94), W * vec3(0.87, 0.90, 0.92), sun), smoothstep(0.5 - w, 0.5 + w, to));
  return mix(c, mix(S * vec3(1.0, 1.02, 1.05), W * vec3(1.04, 1.02, 0.97), sun), smoothstep(0.75 - w, 0.75 + w, to)) * mix(1.22, 1.0, dayK);
}
vec3 greyed(vec3 c) { return mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.96, 1.0, 1.04), uWater2.z * 0.35); } // (under rain cloud, as the river does)
// what the light makes of a shape in it: n: which way that faces, h: how far it stands out (0 .. 1). x: how light it is painted, y: how much of the sun it has
vec2 lit(vec3 n, float h, float high) {
  float d = dot(n, uSunDir), sun = smoothstep(-0.15, 0.55, d);
  return vec2(0.36 + 0.20 * n.y + 0.34 * mix(0.35, sun, high) + 0.42 * (h - 0.42), high * smoothstep(-0.30, 0.35, d + 0.25 * (h - 0.4)));
}
`
export const bodyFrag = FIELDS + FINE + FALL + LIGHT + /* glsl */ `
in vec4 vAt, vTo;
in vec3 vWP, vFace, vRound, vDown;
flat in vec4 vOwn;
out vec4 o;
void main() {
  float m = vAt.x, t = vAt.y, down = vAt.z, drop = vOwn.x, s = vOwn.y, share = clamp(down / drop, 0.0, 1.0), great = greatOf(drop), k = smoothstep(0.5, 1.5, t), left = uFallK.x - t, fw = fwidth(m);
  vec3 F = normalize(vFace), R = normalize(vRound), D = normalize(vDown), eye = normalize(cameraPosition - vWP);
  // (where it bends away from the eye all its shapes close up, and would be a comb of hairs: calmer there)
  uSoft = max(log2(max(fw, 1e-4) * 160.0) + 0.8, 3.6) + 1.2 * smoothstep(0.45, 0.1, abs(dot(F, eye)));
  float ex = 0.09, et = 0.10 / max(vAt.w, 1.0), scale = across(1.0, 0.0, drop);
  vec2 q = vec2(across(m, s, drop), left / 3.0);
  float H = relief(q, k), Hx = relief(q + vec2(ex * scale, 0.0), k), Hy = relief(q - vec2(0.0, et / 3.0), k), up = vOwn.w * smoothstep(0.02, 1.5, down);
  vec3 n = normalize(F - 1.1 * (R * clamp((Hx - H) * up / ex, -1.3, 1.3) + D * clamp((Hy - H) * up / 0.10, -0.9, 0.9)));
  // (how it is painted: its heads, great ones first, then the pieces they have broken into, torn by the brush)
  float calm = 4.0 * smoothstep(0.6, 0.15, abs(dot(F, eye)));
  vec4 Wp = texture(uTile, q * vec2(0.6, 0.45) + 0.21, calm), Fp = texture(uTile, q * vec2(1.3, 0.5) + 0.6, calm);
  vec2 qp = q + vec2(0.05 * (Wp.a - 0.5) + 0.018 * (Fp.b - 0.5), 0.035 * (Fp.b - 0.5));
  vec4 Ap = texture(uTile, qp, calm), Bp = texture(uTile, qp * vec2(1.65, 2.3) + vec2(0.37, 0.11), calm);
  float head = mix(max(Ap.r, 0.62 * Ap.g), max(0.85 * Bp.r, 0.7 * Bp.g), k), brush = Fp.b - 0.5, broad = texture(uTile, vec2(m / 7.3 + s * 0.31, left * 0.13)).a, soft = 0.05 + min(0.6 * fw, 0.2);
  // ---- where there is none: before it breaks, over the edge; and its foot, where that goes down into the mist ----
  float a = 1.0, n1 = textureLod(uTile, vec2(m / 15.0 + s, uFallK.x * 0.017 + s), 3.6).a, n3 = textureLod(uTile, vec2(m / 6.3 + 1.7 * s, uFallK.x * 0.03 + 0.4), 4.2).a, n2 = texture(uTile, vec2(m / 6.5 + s * 0.7, left * 0.22)).b;
  // (it turns white little by little, further back here than there: pale water first, wide or narrow, through which the pool still shows, then the white itself)
  float from1 = t + 0.02 + 0.21 * smoothstep(0.25, 0.75, n1) + 0.06 * n3, pale = 0.03 + 0.19 * smoothstep(0.3, 0.7, textureLod(uTile, vec2(m / 7.0 + 0.6 * s, left * 0.10), 3.0).a);
  a *= 0.5 * smoothstep(-pale, 0.3 * pale, from1) + 0.5 * smoothstep(-0.02, 0.12, from1);
  if (vOwn.z > 0.5) a *= (1.0 - smoothstep(0.35, 0.8, share + 0.2 * brush)) * smoothstep(0.0, 0.5, min(m, vOwn.z - m) / 2.6 - 0.5 * n1);
  if (a < 0.02) discard;
  // ---- its light ----
  float dayK = dayNow(), high = sunAt(vWP) * (1.0 - 0.9 * smoothstep(0.25, 0.75, vTo.w + 0.35 * brush)) * mix(1.0, 0.7, smoothstep(0.5, 1.0, share)), gorge = smoothstep(4.0, 6.0, drop) * smoothstep(-5.2, -9.5, vWP.y);
  high *= 1.0 - 0.4 * gorge;
  vec2 L = lit(n, H, high);
  // (its back, and what looks in under it, has only what comes through it)
  float under = smoothstep(0.1, -0.7, vTo.x);
  L.y *= 1.0 - 0.8 * under;
  float to = L.x + 0.55 * (head - 0.42) * smoothstep(0.1, 0.9, down) + 0.16 * brush + 0.14 * (broad - 0.5) - 0.22 * under - 0.10 * smoothstep(0.4, 1.0, share);
  // over the edge it is one smooth roll of white, that parts little by little into the shapes it falls in
  float whole = 0.12 + 0.30 * sqrt(2.0 * drop / uFallK.z), crest = smoothstep(whole + 0.14, whole - 0.14, t + 0.8 * whole * (n2 - 0.5) + 0.45 * whole * (0.6 - H)) * (1.0 - under);
  to = mix(to, 0.62 + 0.30 * n.y + 0.2 * L.y, crest * 0.7);
  vec3 c = mix(painted(to, soft, L.y, dayK), painted(0.5 + 0.5 * smoothstep(0.25, 0.75, to), 0.3, L.y, dayK), 0.3);
  // (between its heads one looks into it: water, not white)
  float into = smoothstep(0.34, 0.10, H + 0.5 * (head - 0.3)) * smoothstep(0.1, 0.8, down) * smoothstep(1.0, 0.4, share);
  vec3 clear1 = mix(ramp(0.42), ramp(0.70), 0.5 * high + 0.3) * mix(0.42, 1.0, dayK) * mix(0.78, 1.05, high);
  c = mix(c, clear1 * vec3(0.92, 0.98, 1.10), 0.30 * into * (1.0 - 0.6 * great));
  c = mix(mix(ramp(0.66) * vec3(0.72, 1.02, 1.06) * mix(0.42, 1.0, dayK) * mix(0.8, 1.05, high), painted(0.8, soft, L.y, dayK), 0.42), c, smoothstep(-0.02, 0.14, from1));
  // and blue with its own mist, the further down
  vec3 air = mix(whiteNow(0.0, dayK) * vec3(0.45, 0.58, 0.78), whiteNow(1.0, dayK) * vec3(0.66, 0.77, 0.88), 0.7 * high);
  c = mix(c, air, (0.42 + 0.25 * gorge) * smoothstep(0.35, 1.0, share + 0.1 * gorge) * smoothstep(1.5, 5.0, drop));
  // (and white with air where it strikes, higher up here than there)
  if (vOwn.z < 0.5) c = mix(c, mix(painted(0.70 + 0.4 * (head - 0.3), 0.2, max(L.y, 0.7 * high), dayK), whiteNow(high, dayK), 0.4), 0.9 * smoothstep(0.42 + 0.06 * drop, 0.0, drop - down - (0.20 + 0.04 * drop) * (0.55 * head + brush)));
  o = vec4(mix(deepAir(greyed(c), vWP), uBg, fogAt(vWP)), a);
}
`
// ---- the surge where it comes down ----
// What comes down there drives the pool before it: white water wells up along the foot of the fall and runs outward in low swells, one for each head of water that lands, and those spend themselves in the pool. It is the
// pool's own water that rises so, painted as the pool is, with the foam that drifts on it (poolFrag, SURGE): so it has no edge
export const surgeVert = '#define SURGE 1\n' + COARSE + FALL + SHADE + /* glsl */ `
uniform highp sampler2D uLow; // (cascade.js: how high the water stands, z)
uniform sampler2D uLowS;      // (how near an edge it goes over, z)
in vec4 aA, aB, aC; // where the fall comes down (x, y, z), how far it fell (m); which way this goes out from there (x, z), how far out it gets (m), how long the fall takes (s); how far round (m), out along it (0 .. 1), the fall's own number, which way it goes (1: ahead, 0: to a side, -1: back)
in float aD;        // how hard it strikes (falls.js: force)
out vec3 vWP, vLie;  // (which way it leans)
out vec4 vUp;        // how high it stands (m; and 0 .. 1 of what it does at most), how far out (0 .. 1), how much white there is in it
out vec2 vRun;       // how far round (m), when what is there came down (s)
flat out float vLevel; // how high the pool stands
// how high it stands there. x: m, y: 0 .. 1, how much of a swell. m: how far round, r: how far out (m)
vec2 swell(float m, float r) {
  float drop = aA.w, r1 = clamp(r / aB.z, 0.0, 1.0), v = 1.5 + 0.45 * sqrt(drop), out1 = -log(max(1.0 - r * 0.7 / v, 0.08)) / 0.7, t = uFallK.x - aB.w - out1;
  // (a great one first, as long as an arm is wide or two; close in it is choppier)
  vec4 A = textureLod(uTile, vec2(across(m, aC.z, drop) * 0.8, t / 3.4), 4.6), B = textureLod(uTile, vec2(m / 2.6 + 0.37 * aC.z, t / 2.1 + 0.4), 4.3);
  float head = smoothstep(0.20, 0.52, mix(0.8, 0.6, exp(-6.0 * r1)) * A.r + mix(0.2, 0.4, exp(-6.0 * r1)) * B.r + 0.22 * (A.a - 0.5)), most = (0.03 + 0.045 * aD + 0.010 * aD * aD) * (1.0 + 0.3 * uFallK.y) * mix(0.25, 1.0, smoothstep(-0.2, 0.8, aC.w));
  return vec2(most * (0.25 + 0.95 * head) * pow(1.0 - r1, 1.2) * smoothstep(-0.12, 0.28, r1), head);
}
void main() {
  float r = aC.y * aB.z, m = aC.x, e = 0.10;
  vec3 O = vec3(aB.x, 0.0, aB.y), S = vec3(-O.z, 0.0, O.x), p = aA.xyz + O * r;
  vec2 h = swell(m, r), hx = swell(m + e, r), hy = swell(m, r + e);
  // (it leans forward as it runs)
  p += O * 0.35 * h.x * h.y;
  // (level again before the rim it goes on over; and there is none past that)
  vec2 uv = p.xz / 44.0 + 0.5;
  float calm = abs(textureLod(uLow, uv, 0.0).b - aA.y) < 0.06 ? smoothstep(0.22, 0.0, textureLod(uLowS, uv, 0.0).b) : 0.0;
  p.y += h.x * calm;
  vWP = p;
  vLie = (S * (hx.x - h.x) + O * (hy.x - h.x)) / e * calm;
  vUp = vec4(h.x * calm, calm * h.x / (0.03 + 0.045 * aD + 0.010 * aD * aD), aC.y, h.y);
  vRun = vec2(m + 7.0 * aC.z, uFallK.x + log(max(1.0 - r * 0.7 / (1.5 + 0.45 * sqrt(aA.w)), 0.08)) / 0.7);
  vLevel = aA.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`
// ---- what is thrown up there ----
const DEPTH = /* glsl */ `
uniform sampler2D uDepth;
uniform vec2 uClip;
float off(float z) { z = z * 2.0 - 1.0; return 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x)); }
`, SOFT = DEPTH + /* glsl */ `
float before() { return off(texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) - off(gl_FragCoord.z); } // how far it is before what stands there (m)
`
const FROM = /* glsl */ `
in vec4 iA, iB, iC; // where (x, y, z), how far the fall is (m); which way the water came (x, z), how far along the edge (m), how long that takes to fall (s); its own number, how often it comes (s), how large it is (m), the fall's number
uniform vec4 uFallW; // the wind: how hard (1: as usual), which way (x, z)
uniform highp sampler2D uLow; // (cascade.js: how high the water stands, z)
uniform sampler2D uLowS;      // (how high whatever stands there does, x)
float wetAt(vec2 p) { return step(abs(textureLod(uLow, p / 44.0 + 0.5, 0.0).b - iA.y), 0.12); } // (whether that is the pool it fell into)
// how strong what came down there s ago has been (0 .. 1)
float hitThen(float ago) { return smoothstep(0.05, 0.6, textureLod(uTile, vec2(across(iB.z, iC.w, iA.w), (uFallK.x - ago - iB.w) / 3.0), 3.0).r); }
`
const MIST = /* glsl */ `
uniform highp sampler2D uMist; // the mist on the lowest pool: how thick it lies, that times how high it reaches (vapourFrag)
uniform vec4 uBank; // how high that pool stands (m), how high over it the mist may reach (m), and the veil before the falls (m), -
vec3 mistNow(vec3 at, float shade, float tone) {
  float dayK = dayNow(), lit = max(sunAt(at), 0.95 * uKey.x * uWater2.w) * (1.0 - 0.32 * shade);
  return mix(whiteNow(0.0, dayK) * mix(vec3(0.78, 0.88, 0.97), vec3(1.18, 1.17, 1.13), tone), whiteNow(1.0, dayK) * mix(vec3(0.82, 0.91, 0.98), vec3(1.07, 1.06, 1.03), tone), lit);
}
`
// The hardest of it is thrown up: a ragged fan that leaves fast, hangs for no time at all, and falls back
export const burstVert = COARSE + FALL + SHADE + FROM + DEPTH + /* glsl */ `
in float iD;        // how hard the fall strikes (falls.js: force)
out vec2 vQ;        // how fast to the side (-1 .. 1), how fast up (0 .. 1), of what is seen there
out vec3 vWP;
flat out vec4 vP; // its number, how far its time has gone (0 .. 1), how plainly it is seen, shade
flat out float vFoot; // how high the pool stands it came down into (m)
flat out vec3 vIn; // how far the water that comes down may stand before it (m), how great it is (0 .. 1), how light it is painted (-1 .. 1)
void main() {
  float n = uFallK.x / iC.y + iC.x, id = floor(n), r1 = hash1(id * 1.31 + iC.x), r2 = hash1(id * 2.17 + iC.x * 1.7), r3 = hash1(id * 3.91 + iC.x * 2.3), m = sqrt(iA.w), t = fract(n) * iC.y;
  // (how high each goes is told in falls.js (bursts); higher where a great head of it has just landed)
  float hard = smoothstep(0.30, 0.85, hitThen(t)), k = mix(0.68, 1.15, hard) * mix(0.8, 1.15, r3), up = 3.0 * iC.y * k, ph = 3.0 * t / up, wide = (0.45 + 0.24 * m + 0.09 * iD) * mix(0.75, 1.25, r1), size = iC.z * mix(0.8, 1.2, r2);
  vec2 way = iB.xy, side = vec2(-way.y, way.x), q = position.xy;
  vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), p = iA.xyz;
  p.xz += side * (r1 - 0.5) * 0.6 + way * (0.08 + 0.12 * m);
  float wet = wetAt(p.xz + way * 0.35), here = wetAt(p.xz) * wet;
  p.xz += way * (0.25 + 0.28 * m + 0.15 * iD) * mix(0.4, 1.2, r2) * t * wet;
  vQ = vec2(q.x, 0.5 * q.y + 0.5);
  vWP = p + X * (q.x * (wide * t + size) + (r3 - 0.5) * 0.6 * wide * t) + vec3(0.0, (vQ.y * 1.25 - 0.25) * (up * t + 1.1 * size) - 3.0 * t * t * vQ.y, 0.0);
  // (where rock hides its foot, none of it is to be seen: it would hang there with nothing under it)
  vIn = vec3(0.30 + 0.17 * m, smoothstep(2.0, 6.0, iD), 2.0 * hash1(id * 5.3 + iC.x * 3.1) - 1.0);
  vec4 at = projectionMatrix * viewMatrix * vec4(p.x, iA.y + 0.05, p.z, 1.0);
  vec2 uv = at.xy / at.w * 0.5 + 0.5;
  // (nor where the water goes on down over the next edge)
  here *= smoothstep(0.95, 0.6, textureLod(uLowS, p.xz / 44.0 + 0.5, 0.0).b);
  vec2 eye = normalize(cameraPosition.xz - p.xz);
  here *= smoothstep(0.30, 0.05, max(textureLod(uLowS, (p.xz + eye * 0.25) / 44.0 + 0.5, 0.0).r, textureLod(uLowS, (p.xz + eye * 0.5) / 44.0 + 0.5, 0.0).r) - iA.y);
  here *= smoothstep(vIn.x + 0.5, vIn.x + 0.15, off(at.z / at.w * 0.5 + 0.5) - off(textureLod(uDepth, clamp(uv, 0.002, 0.998), 0.0).r));
  vP = vec4(iC.x + 0.37 * id, ph, here, shaded(p, 0.1, 0.8));
  vFoot = iA.y;
  gl_Position = here > 0.02 && ph < 1.0 ? projectionMatrix * viewMatrix * vec4(vWP, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`
export const burstFrag = FIELDS + FINE + FALL + LIGHT + SOFT + MIST + /* glsl */ `
in vec2 vQ;
in vec3 vWP;
flat in vec4 vP;
flat in vec3 vIn;
flat in float vFoot;
out vec4 o;
void main() {
  float near = before() + vIn.x, ph = vP.y, s = vP.x, y = clamp(vQ.y * 1.25 - 0.25, 0.0, 1.0);
  if (near < 0.0) discard;
  // (a fan of it, thick and white low down, that tears into a few broad tongues toward its tip, and those into nothing; each part of it goes on the way it flew off)
  float ang = vQ.x / (0.60 + 0.40 * y);
  float tongue = sfbm(vec2(ang * 1.5 + 5.3 * s, y * 0.7 + 2.9 * s)), torn = sfbm(vec2(ang * 3.4 + 2.3 * s, y * 2.1 + 7.9 * s - 0.6 * ph)), feather = 0.6 * tongue + 0.4 * torn, aside = ang * (1.55 - torn), e = max(1.0 - aside * aside, 0.0), tip = (0.30 + 0.95 * smoothstep(0.25, 0.72, tongue)) * mix(0.35, 1.0, smoothstep(0.0, 0.8, e));
  float d = (1.0 - y / tip) * smoothstep(0.0, 0.9, e) + 0.7 * (torn - 0.5) - 0.5 * ph * ph - 0.45 * smoothstep(0.85, 0.0, e), crown = smoothstep(0.10, 0.75, y / tip + 0.5 * (torn - 0.5));
  // (a great one is firmer at its crown, and thin at its foot: so one is seen behind the other)
  float a = smoothstep(-0.06, mix(0.55, 0.34, vIn.y), d) * mix(1.0, mix(0.35, 1.0, crown), vIn.y) * smoothstep(0.0, 0.10, ph) * smoothstep(1.0, 0.6, ph) * smoothstep(0.0, 0.25, near) * smoothstep(1.0, 0.75, abs(vQ.x)) * smoothstep(1.0, 0.8, vQ.y) * smoothstep(0.0, 0.2, vQ.y) * 0.9 * vP.z;
  if (a < 0.01) discard;
  // (thrown high it comes out into the light, and stands white before the shade of the gorge)
  float dayK = dayNow(), high = max(sunAt(vWP) * (1.0 - 0.9 * vP.w), 0.6 * vIn.y * uKey.x * uWater2.w * smoothstep(0.1, 0.8, crown));
  vec3 c = mix(painted(mix(0.60, 0.42, vIn.y) + mix(0.42, 0.55, vIn.y) * crown + 0.7 * (feather - 0.5) + 0.30 * vIn.z * vIn.y, 0.16, high, dayK), whiteNow(high, dayK) * vec3(0.97, 1.0, 1.0), mix(0.4, 0.2, vIn.y));
  // (what stands in the mist is seen through some of it)
  if (abs(vFoot - uBank.x) < 0.1) { vec2 m = textureLod(uMist, vWP.xz / 44.0 + 0.5, 0.0).rg; c = mix(c, mistNow(vWP, 0.5 * vP.w, 0.40 + 0.85 * crown), 0.7 * smoothstep(0.05, 0.6, m.r) * exp(-pow(max(vWP.y - uBank.x, 0.0) / (1.6 * m.g / max(m.r, 1e-3) + 0.05), 1.8))); }
  o = vec4(mix(deepAir(greyed(c), vWP), uBg, fogAt(vWP)), 1.0) * a;
}
`
// ---- the mist they come down into ----
// One low bank of it along the feet of them all (falls.js: haze), looked through from what stands there back toward the eye
export const hazeFrag = FIELDS + FINE + FALL + LIGHT + /* glsl */ `
uniform sampler2D uDepth;
uniform highp sampler2D uHaze; // how thick it is, how high it lies (m), how high the pool stands there (m), -
uniform vec2 uClip;
in vec3 vWP;
out vec4 o;
void main() {
  vec3 v = vWP - uCamPos;
  float L = length(v);
  v /= L;
  float z = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0, dist = 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x));
  vec3 ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float far = min(L, dist / max(dot(v, ahead), 0.1)), t = uFallK.x;
  vec3 at = uCamPos + v * far;
  if (max(max(textureLod(uHaze, at.xz / 44.0 + 0.5, 3.0).r, textureLod(uHaze, (at - v * 2.0).xz / 44.0 + 0.5, 3.0).r), textureLod(uHaze, (at - v * 4.0).xz / 44.0 + 0.5, 3.0).r) < 0.004) discard;
  float seen = 1.0, high = 0.0, sum = 0.0;
  int n = LOOP_N(uHaze, 12);
  for (int i = 0; i < n; i++) {
    float a = (float(i) + 0.5) / float(n), back = 5.0 * a * a, dl = 5.0 * 2.0 * a / float(n);
    vec3 p = at - v * back;
    vec4 H = textureLod(uHaze, p.xz / 44.0 + 0.5, 0.0);
    if (H.r < 0.003) continue;
    float y = p.y - H.b, n1 = textureLod(uTile, vec2(dot(p.xz, vec2(0.62, 0.78)) / 7.0 - 0.03 * t, (p.y * 1.3 + dot(p.xz, vec2(-0.78, 0.62)) * 0.8) / 7.0 - 0.055 * t), 3.0).a, n2 = textureLod(uTile, vec2(dot(p.xz, vec2(-0.55, 0.83)) / 3.2 + 0.05 * t, (p.y * 1.5 + dot(p.xz, vec2(0.83, 0.55))) / 3.2 - 0.12 * t), 3.0).a;
    float puff = 0.65 * n1 + 0.35 * n2, tall = H.g * mix(0.45, 1.6, smoothstep(0.25, 0.75, puff)), d = H.r * exp(-pow(max(y, 0.0) / tall, 1.6)) * smoothstep(-0.7, 0.0, y) * mix(0.6, 1.3, puff) * 1.9;
    float k = 1.0 - exp(-d * dl);
    high += seen * k * clamp(y / (1.6 * H.g), 0.0, 1.0);
    sum += seen * k;
    seen *= 1.0 - k;
  }
  float a = min(sum, 0.94);
  if (a < 0.004) discard;
  high /= max(sum, 1e-3);
  float dayK = dayNow(), sun = sunAt(at);
  vec3 S = whiteNow(0.0, dayK) * vec3(0.72, 0.82, 0.95), W = whiteNow(1.0, dayK) * mix(vec3(0.84, 0.90, 0.95), vec3(1.0, 0.99, 0.96), smoothstep(0.1, 0.8, high));
  vec3 c = mix(S, W, sun * 0.9);
  o = vec4(mix(deepAir(greyed(c), at), uBg, fogAt(at)), 1.0) * a;
}
`
// ---- the mist that comes off all that, and lies on the lowest pool (vapour.js) ----
export const vapourFrag = /* glsl */ `
precision highp float;
uniform sampler2D uWas, uFoam, uTile; // as it was; broad noise (whitewater.js: foamTile, b); what the falls bunch into (whitewater.js: fallTile)
uniform highp sampler2D uFrom, uLow, uLowF; // where it comes from (vapour.js: open); how high the water stands (z); which way it runs (m/s), how near a fall comes down (1: as far as its white water goes), how far the shore is (m)
uniform vec4 uStep; // the step (s), the time (s), how hard it rains, how high this pool stands (m)
uniform vec4 uFallW; // the wind: how hard (1: as usual), which way (x, z)
in vec2 vUv;
out vec4 o; // how thick it lies (0 .. 1), that times how high it reaches (m)
const float M = 44.0;
bool open(vec2 uv) { return abs(textureLod(uLow, uv, 0.0).b - uStep.w) < 0.05 && textureLod(uLowF, uv, 0.0).a > -0.05; }
vec2 whirl(vec2 q) { const float d = 0.03; float n = textureLod(uFoam, q, 3.0).b; return vec2(textureLod(uFoam, q + vec2(0.0, d), 3.0).b - n, n - textureLod(uFoam, q + vec2(d, 0.0), 3.0).b) / d; }
void main() {
  float e = 1.0 / float(textureSize(uWas, 0).x), dt = uStep.x, T = uStep.y;
  vec2 round4 = 0.25 * (texture(uWas, vUv + vec2(e, 0.0)).rg + texture(uWas, vUv - vec2(e, 0.0)).rg + texture(uWas, vUv + vec2(0.0, e)).rg + texture(uWas, vUv - vec2(0.0, e)).rg);
  // (it comes a little way over what stands in the water and round it: no clear rim is left there)
  if (!open(vUv)) { o = vec4(round4 * 0.985, 0.0, 1.0); return; }
  vec4 F = textureLod(uLowF, vUv, 0.0), S = texelFetch(uFrom, ivec2(gl_FragCoord.xy), 0);
  vec2 p = vUv * M, way = F.xy * 0.30 + uFallW.yz * uFallW.x * 0.10;
  // driven outward by what comes down, the faster the harder that strikes, and held back by the air
  if (F.b < 3.4) {
    float f = 1.0 / float(textureSize(uLowF, 0).x);
    vec2 out1 = vec2(textureLod(uLowF, vUv + vec2(f, 0.0), 0.0).b - textureLod(uLowF, vUv - vec2(f, 0.0), 0.0).b, textureLod(uLowF, vUv + vec2(0.0, f), 0.0).b - textureLod(uLowF, vUv - vec2(0.0, f), 0.0).b);
    way += out1 / max(length(out1), 1e-4) * (0.30 + 0.15 * S.a) * smoothstep(3.4, 0.6, F.b);
  }
  way += whirl(p * 0.055 + vec2(0.013, -0.009) * T) * 0.13 + whirl(p * 0.15 + vec2(-0.02, 0.017) * T + 0.4) * 0.05;
  vec2 was = vUv - way * dt / M, W = open(was) ? texture(uWas, was).rg : round4;
  float odd = textureLod(uFoam, p * 0.09 + vec2(0.017, 0.012) * T, 2.0).b, tall = W.g / max(W.r, 1e-3);
  // it thins, here sooner and there later, and rises a little as it does
  float d = max(W.r * exp(-dt * mix(0.02, 0.32, smoothstep(0.35, 0.65, odd))) - 0.010 * dt, 0.0);
  tall += 0.10 * dt;
  // and new mist comes off what has just landed
  float hit = smoothstep(0.08, 0.6, textureLod(uTile, vec2(S.g, (T - S.b - 0.15) / 3.0), 3.0).r), clump = smoothstep(0.38, 0.62, textureLod(uFoam, p * 0.16 + vec2(0.11, -0.07) * T, 2.0).b), more = S.r * (0.15 + 1.85 * hit) * (0.15 + 1.6 * clump) * (1.0 + 0.3 * uStep.z) * dt * 1.7;
  d += (1.0 - d) * more;
  tall = mix(tall, (0.34 + 0.15 * S.a) * mix(0.45, 1.3, 0.5 * hit + 0.5 * clump), clamp(more * 2.5 / max(d, 0.05), 0.0, 1.0));
  o = vec4(d, d * tall, 0.0, 1.0);
}
`
export const bankFrag = FIELDS + FINE + FALL + LIGHT + SHADE + MIST + /* glsl */ `
uniform sampler2D uDepth;
uniform vec2 uClip;
in vec3 vWP;
out vec4 o;
void main() {
  vec3 v = normalize(vWP - uCamPos), ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  if (v.y > -0.05) discard;
  float z = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0, dist = 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x));
  float a = max((uBank.x + uBank.y - uCamPos.y) / v.y, 0.0), b = min((uBank.x - uCamPos.y) / v.y, dist / max(dot(v, ahead), 0.1));
  if (b <= a) discard;
  float seen = 1.0, sum = 0.0, high = 0.0, side = 0.0, t = uFallK.x;
  int n = LOOP_N(uMist, 10);
  float dl = (b - a) / float(n);
  vec2 sun = normalize(uSunDir.xz + 1e-4) * 0.6;
  for (int i = 0; i < n; i++) {
    vec3 p = uCamPos + v * (b - (float(i) + 0.5) * dl); // (from what stands there back toward the eye)
    vec2 uv = p.xz / 44.0 + 0.5, m = textureLod(uMist, uv, 0.0).rg;
    if (m.r < 0.004) continue;
    float tall = m.g / m.r, y = (p.y - uBank.x) / tall, d = m.r * smoothstep(-0.2, 0.45, m.r) * exp(-pow(max(y, 0.0), 1.8)) * 2.4, k = 1.0 - exp(-d * dl);
    vec2 s = textureLod(uMist, uv + sun / 44.0, 0.0).rg;
    sum += k * (1.0 - sum);
    high += k * (clamp(y * 0.7, 0.0, 1.0) - high);
    side += k * (clamp(0.5 + 3.0 * (m.g - s.g), 0.0, 1.0) - side);
  }
  if (sum < 0.004) discard;
  vec3 at = uCamPos + v * b;
  float shade = 0.0, tone = clamp(0.22 + 0.95 * high + 1.3 * (side - 0.5), 0.0, 1.0);
  // (the light goes round in it: the shade of the rock lies in it soft, and never dark)
  for (int i = 0; i < LOOP_N(uMist, 5); i++) { float g = 2.399 * float(i); shade += 0.2 * shaded(at + vec3(cos(g), 0.5, sin(g)) * sqrt(float(i) * 0.25) * vec3(1.6, 0.0, 1.6) + vec3(0.0, 0.5, 0.0), -0.4, 2.4); }
  vec3 c = mistNow(at, shade, tone);
  o = vec4(mix(deepAir(greyed(c), at), uBg, fogAt(at)), 1.0) * min(sum, 0.92);
}
`
// ---- and the veil that stands before the feet of the falls there: fine spray, that rises off what comes down and hides where that ends (falls.js: rise) ----
export const veilFrag = FIELDS + FINE + FALL + LIGHT + SHADE + MIST + /* glsl */ `
uniform sampler2D uDepth;
uniform highp sampler2D uVeil; // how thick it stands, how high it reaches (m)
uniform vec2 uClip;
in vec3 vWP;
out vec4 o;
void main() {
  vec3 v = normalize(vWP - uCamPos), ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  if (v.y > -0.05) discard;
  float z = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0, dist = 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x));
  float a = max((uBank.x + uBank.z - uCamPos.y) / v.y, 0.0), b = min((uBank.x - uCamPos.y) / v.y, dist / max(dot(v, ahead), 0.1));
  if (b <= a) discard;
  a = max(a, b - 9.0);
  float seen = 1.0, high = 0.0, form = 0.0, t = uFallK.x;
  int n = LOOP_N(uVeil, 12);
  for (int i = 0; i < n; i++) {
    float s = (float(i) + 0.5) / float(n), dl = (b - a) * 2.0 * s / float(n);
    vec3 p = uCamPos + v * (b - (b - a) * s * s); // (from what stands there back toward the eye, close steps first)
    vec2 uv = p.xz / 44.0 + 0.5, V = textureLod(uVeil, uv, 0.0).rg;
    if (V.r < 0.004) continue;
    // (it rises, and leans off with the wind; where much has just landed there is more of it)
    float y = p.y - uBank.x, n1 = textureLod(uTile, vec2(dot(p.xz, vec2(0.62, 0.78)) / 9.0 - 0.02 * t, (p.y + dot(p.xz, vec2(-0.78, 0.62)) * 0.8) / 9.0 - 0.050 * t), 3.0).a, n2 = textureLod(uTile, vec2(dot(p.xz, vec2(-0.55, 0.83)) / 4.2 + 0.03 * t, (p.y * 1.2 + dot(p.xz, vec2(0.83, 0.55))) / 4.2 - 0.110 * t), 3.0).a;
    float puff = smoothstep(0.30, 0.70, 0.62 * n1 + 0.38 * n2), tall = V.g * mix(0.50, 1.45, puff), d = V.r * exp(-pow(max(y, 0.0) / tall, 1.5)) * mix(0.30, 1.50, puff) * (0.70 + 0.5 * textureLod(uMist, uv, 0.0).r), k = 1.0 - exp(-0.90 * d * dl);
    high += k * (clamp(y / (1.3 * V.g), 0.0, 1.0) - high);
    form += k * (puff - form);
    seen *= 1.0 - k;
  }
  float w = 1.0 - seen;
  if (w < 0.004) discard;
  vec3 at = uCamPos + v * b;
  float shade = 0.0;
  for (int i = 0; i < LOOP_N(uVeil, 5); i++) { float g = 2.399 * float(i); shade += 0.2 * shaded(at + vec3(cos(g) * 1.8, 1.2, sin(g) * 1.8) * vec3(sqrt(float(i) * 0.25), 1.0, sqrt(float(i) * 0.25)), -0.4, 3.0); }
  vec3 c = mistNow(at, shade, clamp(0.42 + 0.45 * high + 0.9 * (form - 0.4), 0.0, 1.0));
  o = vec4(mix(deepAir(greyed(c), at), uBg, fogAt(at)), 1.0) * min(w, 0.90);
}
`
// ---- mist that rolls out from there ----
export const mistVert = COARSE + FALL + SHADE + /* glsl */ `
uniform vec4 uFallW; // the wind: how hard (1: as usual), which way (x, z)
in vec4 iA, iB, iC; // where (x, y, z), how strong; which way the water came (x, z), how far along the edge (m), how long that takes to fall (s); its own number, how long it lasts (s), how large it is (m), -
out vec2 vQ;
out vec3 vWP;
flat out vec4 vP; // its number, how far its time has gone (0 .. 1), how strong, shade
flat out float vS; // (m)
void main() {
  float n = uFallK.x / iC.y + iC.x, id = floor(n), ph = fract(n), r1 = hash1(id * 1.31 + iC.x), r2 = hash1(id * 2.17 + iC.x * 1.7), r3 = hash1(id * 3.91 + iC.x * 2.3), t = ph * iC.y;
  vec2 way = iB.xy, side = vec2(-way.y, way.x), q = position.xy;
  vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), p = iA.xyz;
  // driven out low over the water by what comes down, held back by the air, then up and off with the wind
  float shot = (1.0 - exp(-1.6 * t)) / 1.6;
  p.xz += side * ((r1 - 0.5) * 1.3 + (r2 - 0.5) * 1.1 * shot) + way * (0.45 * iC.z + (0.5 + 1.0 * r3) * iC.z * shot) + uFallW.yz * uFallW.x * 0.16 * t * t;
  float size = iC.z * (0.5 + 0.8 * sqrt(ph));
  p.y += 0.55 * size + iC.z * (0.16 + 0.30 * r2) * t;
  vWP = p + (X * q.x * 1.25 + Y * q.y * 0.85) * size;
  vQ = q;
  vP = vec4(iC.x + 0.37 * id, ph, iA.w * (1.0 + 0.3 * uFallK.y), shaded(p, 0.1, 0.8));
  vS = size;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.0);
}
`
export const mistFrag = FIELDS + FINE + FALL + LIGHT + SOFT + /* glsl */ `
in vec2 vQ;
in vec3 vWP;
flat in vec4 vP;
flat in float vS;
out vec4 o;
void main() {
  float r = length(vQ), near = before() + 0.6 * vS * sqrt(max(1.0 - r * r, 0.0)), s = vP.x, ph = vP.y;
  if (r > 1.0 || near < 0.0) discard;
  vec2 q = vQ * 0.12 + vec2(s * 0.391, s * 0.173 - 0.07 * ph);
  float billow = 0.62 * texture(uTile, q).a + 0.38 * texture(uTile, q * 2.1 + 0.4).a, d = 1.0 - r + 1.1 * (billow - 0.5);
  float a = smoothstep(0.1 + 0.3 * ph, 0.9 + 0.2 * ph, d) * smoothstep(1.0, 0.7, r) * smoothstep(0.0, 0.12, ph) * pow(1.0 - ph, 1.2) * 0.8 * min(1.0, vP.z) * smoothstep(0.0, 0.6 * vS, near);
  if (a < 0.004) discard;
  float dayK = dayNow(), high = sunAt(vWP) * (1.0 - 0.9 * vP.w);
  vec3 c = painted(0.70 + 0.22 * vQ.y + 0.4 * (billow - 0.5), 0.3, high * (0.6 + 0.4 * smoothstep(-0.3, 0.5, vQ.y)), dayK);
  o = vec4(mix(deepAir(greyed(c), vWP), uBg, fogAt(vWP)), 1.0) * a;
}
`
// ---- the spray ----
export const sprayVert = /* glsl */ `
out vec3 vWP;
void main() { vWP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.0); }
`
export const sprayFrag = FIELDS + FINE + FALL + LIGHT + /* glsl */ `
uniform sampler2D uDepth;
uniform vec4 uSpray[8], uSprayS[8]; // its clouds: where (x, y, z), how thick (1/m); one over how far each way
uniform vec4 uSprayK;               // how much of it there is, how plainly the bow shows, the wind, -
uniform vec2 uClip;
uniform float uFloor; // how high the pool stands (m)
uniform vec4 uBow; // the bow's arch: round where (x, y, z), how far (m)
in vec3 vWP;
out vec4 o;
float erfNear(float x) { return sign(x) * sqrt(1.0 - exp(-1.27324 * x * x)); }
void main() {
  vec3 v = vWP - uCamPos;
  float L = length(v);
  v /= L;
  // (as far as what stands there lets one see)
  float z = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0, dist = 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x));
  vec3 ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float far = min(L, dist / max(dot(v, ahead), 0.1)), thick = 0.0, high = 0.0;
  int n = LOOP_N(uSandN, 8);
  for (int i = 0; i < n; i++) {
    vec3 k = uSprayS[i].xyz, p = (uCamPos - uSpray[i].xyz) * k, d = v * k;
    float dd = length(d), b = dot(p, d) / dd, c = exp(-max(dot(p, p) - b * b, 0.0));
    if (c < 0.002) continue;
    float way = c * 0.8862 / dd * max(erfNear(dd * far + b) - erfNear(b), 0.0);
    // (it billows: where the eye passes nearest to its middle, carried up out of the pool and off down the wind)
    vec3 at = uCamPos + v * clamp(-b / dd, 0.0, far);
    float T = uFallK.x * (0.5 + 0.5 * uSprayK.z);
    vec2 q = vec2(dot(at.xz, vec2(0.62, 0.78)) - T * (i < 2 ? 0.25 : 0.7), at.y - T * (i < 2 ? 0.7 : 0.16)) + float(i) * 5.3;
    float puff = 0.6 * sfbm(q * 0.17 + 0.05 * T) + 0.4 * sfbm(q * 0.47 - vec2(0.0, 0.08 * T));
    thick += uSpray[i].w * way * mix(0.35, 2.0, smoothstep(0.3, 0.72, puff));
    high += uSpray[i].w * way * at.y;
  }
  thick *= uSprayK.x;
  float a = 1.0 - exp(-thick);
  if (a < 0.003 && uSprayK.y <= 0.0) discard;
  float dayK = dayNow(), y = high * uSprayK.x / max(thick, 1e-4), sun = sunAt(vec3(uPlunge.x + 2.0, clamp(y, -24.0, 0.0), uPlunge.y));
  vec3 c = mix(whiteNow(sun, dayK) * mix(vec3(0.8, 0.88, 0.95), vec3(1.0), 0.55 * a + 0.3 * sun), uDeepB, 0.34);
  a *= 0.88;
  o = vec4(c, 1.0) * a;
  // the bow: an arch that stands in the spray, red outside and violet in
  if (uSprayK.y > 0.0) {
    vec3 to = uBow.xyz - uCamPos, face = normalize(to), at = uCamPos + v * dot(to, face) / max(dot(v, face), 0.1);
    float x = (length(at - uBow.xyz) - uBow.w) / 0.75;
    vec3 hue = exp(-(vec3(x - 0.55, x - 0.05, x + 0.5) * vec3(x - 0.55, x - 0.05, x + 0.5)) / vec3(0.17, 0.15, 0.17));
    // (it stands in what is too fine to be seen as well, and is gone before it reaches the pool: over dark water its yellow looked like dirt)
    float fine = max(smoothstep(0.02, 0.16, thick) * (1.0 - exp(-4.0 * thick)), 0.42 * smoothstep(9.5, 4.0, length(at.xz - uPlunge.xy)));
    o.rgb += hue * vec3(1.0, 0.82, 0.95) * uSprayK.y * 0.27 * fine * smoothstep(3.2, 2.2, length(at - uCamPos) - far) * smoothstep(uFloor + 0.8, uFloor + 3.6, at.y);
  }
}
`
// ---- the foam on the pools (drift.js) ----
export const driftVert = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`
export const driftFrag = /* glsl */ `
precision highp float;
uniform sampler2D uWas, uLowF, uTile; // as it was; which way the water runs (m/s), how near a fall comes down (1: as far as its white water goes), how far the shore is (m); foam (whitewater.js: foamTile)
uniform highp sampler2D uLow;
uniform vec4 uStep; // the step (s), the time (s), how hard it rains, -
in vec2 vUv;
out vec4 o; // how thick the foam is that has come here (its threads 1, the middle of its holes 0), how long ago it came up (s / 12)
const float M = 44.0;
// as it was there, between the points of the picture (Catmull and Rom's curve, in five looks: so it stays as sharp as it was for as long as it drifts)
vec2 wasAt(vec2 uv) {
  vec2 n = vec2(textureSize(uWas, 0)), g = uv * n, c = floor(g - 0.5) + 0.5, f = g - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
  vec2 a = (c - 1.0) / n, b = (c + w2 / w12) / n, d = (c + 2.0) / n;
  vec3 s = vec3(texture(uWas, vec2(b.x, a.y)).rg, 1.0) * w12.x * w0.y + vec3(texture(uWas, vec2(a.x, b.y)).rg, 1.0) * w0.x * w12.y + vec3(texture(uWas, b).rg, 1.0) * w12.x * w12.y + vec3(texture(uWas, vec2(d.x, b.y)).rg, 1.0) * w3.x * w12.y + vec3(texture(uWas, vec2(b.x, d.y)).rg, 1.0) * w12.x * w3.y;
  return s.xy / s.z;
}
bool open(vec2 uv) { return abs(textureLod(uLow, uv, 0.0).b - textureLod(uLow, vUv, 0.0).b) < 0.05 && textureLod(uLowF, uv, 0.0).a > -0.03; } // (whether that is water, and of the same pool)
vec2 whirl(vec2 q) { const float d = 0.02; float n = textureLod(uTile, q, 2.0).b; return vec2(textureLod(uTile, q + vec2(0.0, d), 2.0).b - n, n - textureLod(uTile, q + vec2(d, 0.0), 2.0).b) / d; }
void main() {
  vec4 F = texture(uLowF, vUv);
  // (nothing drifts on land, nor where the water stands still and no fall is near)
  if (F.a < -0.1 || (F.b > 3.5 && dot(F.xy, F.xy) < 4e-4)) { o = vec4(0.0, 1.0, 0.0, 1.0); return; }
  float e = 1.0 / float(textureSize(uLowF, 0).x), dt = uStep.x, T = uStep.y, near = F.b;
  vec2 p = vUv * M, way = F.xy * 0.55;
  // outward from where a fall comes down, held back as it goes
  if (near < 2.4) {
    vec2 out1 = vec2(texture(uLowF, vUv + vec2(e, 0.0)).b - texture(uLowF, vUv - vec2(e, 0.0)).b, texture(uLowF, vUv + vec2(0.0, e)).b - texture(uLowF, vUv - vec2(0.0, e)).b);
    way += out1 / max(length(out1), 1e-4) * 0.7 * smoothstep(2.4, 0.8, near);
  }
  // and round in eddies, great slow ones and lesser: they draw it out, fold it and tear it
  way += (whirl(p * 0.085 + vec2(0.011, -0.008) * T) * 0.045 + whirl(p * 0.23 + vec2(-0.03, 0.022) * T + 0.4) * 0.022) * smoothstep(0.0, 0.3, F.a);
  vec2 was = vUv - way * dt / M;
  // (its own pool's only: what lies on another, higher up or further down, does not come over. From the shore comes clear water; but behind a stone comes what has met it on its other side, or its wake would stay open like a road)
  vec2 back = way / max(length(way), 0.05) / M, one = was - back * 0.55, two = was - back * 1.1;
  vec2 W = open(was) ? wasAt(was) : open(one) ? wasAt(one) : open(two) ? wasAt(two) : vec2(0.0, 1.0);
  float h = clamp(W.x, 0.0, 1.0), age = clamp(W.y, 0.0, 1.0), odd = textureLod(uTile, p * 0.13 + vec2(0.02, 0.013) * T, 1.0).b;
  // New foam comes up where the water comes down: burst after burst, here and then there, each with threads and holes and rafts of its own; it goes along with the water from the first, so it keeps its shape as it is carried off
  if (near < 1.8) {
    float t = T / 0.36, k = floor(t);
    vec2 q = p - way * fract(t) * 0.36 + vec2(fract(k * 0.618), fract(k * 0.383 + 0.31)) * 9.0;
    float raft = textureLod(uTile, q * 0.23, 2.5).b - 0.5, here = max(smoothstep(0.42, 0.56, textureLod(uTile, q * 0.14 + 0.37, 2.5).b), smoothstep(1.30, 1.05, near)), fresh = here * smoothstep(1.5, 1.05, near + 0.6 * raft) * (1.0 - exp(-14.0 * dt));
    h = mix(h, clamp(0.50 + 0.95 * (0.80 * textureLod(uTile, q * 0.17, 2.0).r + 0.20 * textureLod(uTile, q * 0.19 + 0.5, 2.0).g - 0.52) + 0.8 * raft, 0.0, 1.0), fresh);
    age = mix(age, 0.0, fresh);
  }
  // (and as it is drawn out it tears anew: a little of another pattern comes into it, that goes along with it too)
  {
    float t = T / 1.1 + 0.5, k = floor(t);
    vec2 q = p - way * fract(t) * 1.1 + vec2(fract(k * 0.727), fract(k * 0.291 + 0.17)) * 7.0;
    h = mix(h, clamp(h + 0.8 * (textureLod(uTile, q * 0.10, 2.0).r - 0.58) + 0.8 * (textureLod(uTile, q * 0.13 + 0.3, 2.0).b - 0.5), 0.0, 1.0), (1.0 - exp(-0.7 * dt)) * smoothstep(0.08, 0.3, age) * (1.0 - abs(2.0 * fract(t) - 1.0)) * 2.0);
  }
  o = vec4(h, min(age + dt / 12.0 * (0.55 + 0.9 * odd), 1.0), 0.0, 1.0);
}
`
// ---- the pools (pools.js): each a level sheet of water, that ends where its shelf of rock does ----
export const poolVert = /* glsl */ `
out vec3 vWP;
void main() { vWP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
`
export const poolFrag = FIELDS + /* glsl */ `
uniform highp sampler2D uLow;  // how high the land lies, -, how high the water stands there (m), how open it lies (cascade.js)
uniform sampler2D uLowF; // which way the water runs (m/s), how near a fall comes down (1: as far as its white water goes), how far the shore is (m)
uniform sampler2D uLowS; // how high whatever stands there does, how high falling water is there (m; -99: none), how near an edge it goes over (0 .. 1)
uniform sampler2D uDrift; // the foam that drifts on it: how thick it is, how long ago it came up (s / 12) (drift.js)
uniform float uAhead; // (how long ago that was worked out, s)
uniform sampler2D uFoam; // foam as it thins, the same finer, broad noise, heaps of lobes (whitewater.js: 4 m each way)
uniform sampler2D uLut, uValeN, uFormS;
uniform sampler2D uWave; // the water as the cursor stirs it (fields.stepWave)
uniform vec4 uWaveRect, uFormSR;
uniform vec2 uFormL;
uniform float uWaterRow, uTime;
uniform vec4 uWater2, uValeD;
uniform vec3 uBg, uSky;
in vec3 vWP;
#ifdef SURGE
in vec3 vLie;
in vec4 vUp;
in vec2 vRun;
flat in float vLevel;
uniform sampler2D uTile;
#else
#define vLevel vWP.y
#endif
out vec4 o;
vec3 ramp(float t) { return textureLod(uLut, vec2(clamp(t, 0.002, 0.998), uWaterRow), 0.0).rgb; }
float hash1(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
// Rain on it: in each place of a grid (two of them) a drop strikes now and then, and a ring runs out from that and fades
float drops(vec2 xz, float w) {
  float s = 0.0;
  int n = LOOP_N(uLut, 2);
  for (int k = 0; k < n; k++) {
    vec2 q = xz / 0.62 + 0.37 * float(k), id = floor(q), at = fract(q);
    float t = uTime / (0.8 + 0.25 * float(k)) + 7.0 * hash1(id + 3.1 * float(k)), age = fract(t), h = floor(t);
    if (hash1(id + 0.17 * h) > 0.55 * uRain.z) continue;
    float r = length((at - 0.35 - 0.3 * vec2(hash1(id + h), hash1(id - h))) * 0.62), R = 0.2 * sqrt(age);
    s += smoothstep(w + 0.014, 0.4 * w, abs(r - R)) * (1.0 - age) * (1.0 - age);
  }
  return s;
}
#ifdef SURGE
#define RISEN smoothstep(0.006, 0.07, vUp.x) // (as flat as the pool it is the pool)
#define WELL (RISEN * (0.45 * vUp.y + 0.10 * vUp.w * smoothstep(1.0, 0.6, vUp.z)))
#else
#define WELL 0.0
#endif
void main() {
#ifdef SURGE
  if (vUp.x < 0.006 || vWP.y < vLevel) discard;
#endif
  vec2 p = vWP.xz, uv = p / 44.0 + 0.5, g = uv * vec2(textureSize(uLow, 0)) - 0.5, f = fract(g);
  ivec2 i = ivec2(floor(g)), top1 = textureSize(uLow, 0) - 1;
  // (its own only: its edge between the picture's points)
  vec4 own = vec4(texelFetch(uLow, clamp(i, ivec2(0), top1), 0).b, texelFetch(uLow, clamp(i + ivec2(1, 0), ivec2(0), top1), 0).b, texelFetch(uLow, clamp(i + ivec2(0, 1), ivec2(0), top1), 0).b, texelFetch(uLow, clamp(i + ivec2(1), ivec2(0), top1), 0).b);
  own = step(abs(own - vLevel), vec4(0.05));
  if (mix(mix(own.x, own.y, f.x), mix(own.z, own.w, f.x), f.y) < 0.5) discard;
  vec4 L = textureLod(uLow, uv, 0.0), F = texture(uLowF, uv), S = texture(uLowS, uv);
  // (nor in under the banks and rims, that are narrow: it would stand out on their far side. Under rock it goes on a little)
  float over = S.r - vLevel;
  if (F.a < -(over < -0.02 ? 0.02 : mix(0.04, 0.085, smoothstep(0.1, 0.25, over)))) discard;
  float deep = max(vLevel - L.r, 0.0), shore = max(F.a, 0.0), near = F.b, fw = length(fwidth(p)), lip = S.b;
  vec3 v = normalize(vWP - uCamPos);
  float dayK = smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257);
  float sun = texture(uValeN, (p - uValeD.zw) / (2.0 * uValeD.y) + 0.5).r * dynAt(p).g * uKey.x * uWater2.w, open1 = clamp(L.a, 0.0, 1.0);
  {
    // (the shade of the rock that stands in its light: softer the further off that is)
    vec2 q = rectUv(p - uFormL * vLevel, uFormSR);
    float s = 0.0;
    int n = LOOP_N(uLut, 5);
    for (int k = 0; k < n; k++) { vec2 a = k == 0 ? vec2(0.0) : vec2(k < 3 ? 1.0 : -1.0, (k & 1) == 0 ? 1.0 : -1.0); s += 0.2 * smoothstep(0.02, 0.3, textureLod(uFormS, q + mat2(0.87, 0.5, -0.5, 0.87) * a * 0.09 / uFormSR.zw, 0.0).r - vLevel); }
    sun *= 1.0 - 0.85 * s * inside(q, 0.01);
  }
  float rd = 0.6 - rockField(p).r, still = texture(uFoam, p * 0.11 + 0.3).b;
  // What drifts on it is carried by its current: read twice, each for a while (not all over at once, and elsewhere each time), so nothing is drawn out for long. streak: the light on it, drawn out along the way it runs
  vec2 way = F.xy;
  float speed = length(way), time = uTime / 2.2 + 0.5 * still, fa = fract(time), fb = fract(time + 0.5), wa = 1.0 - abs(2.0 * fa - 1.0), waves = 0.0, small = 0.0, streak = 0.0;
  vec2 dir = way / max(speed, 0.05);
  int m = LOOP_N(uLut, 2);
  for (int k = 0; k < m; k++) {
    vec2 q = p - way * 0.55 * ((k == 0 ? fa : fb) - 0.5) * 2.2 + (k == 0 ? floor(time) : floor(time + 0.5) + 0.5) * vec2(3.17, 1.93);
    float w = k == 0 ? wa : 1.0 - wa;
    waves += w * texture(uFoam, q * 0.19).b;
    small += w * texture(uFoam, q * vec2(0.62, 0.8) + 0.71).b;
    if (speed > 0.12) for (int j = 0; j < 4; j++) streak += 0.25 * w * texture(uFoam, (q + dir * (float(j) - 1.5) * 0.17) * 0.9 + 0.13).b;
    else streak += 0.5 * w;
  }
  // its own colour, by how deep it stands: turquoise in the shallows and where it draws out over an edge, blue in the deep, with broad flat patches of a lighter blue
  float light = mix(0.76, 1.04, sun) * mix(0.76, 1.0, open1) * mix(0.42, 1.0, dayK), high = smoothstep(-9.5, -4.4, vLevel);
  float d1 = deep + 0.5 * (waves - 0.5);
  vec3 body = mix(ramp(0.68) * vec3(0.80, 1.05, 1.02), ramp(0.46) * vec3(0.62, 1.02, 1.08), smoothstep(0.1, 0.55, d1));
  vec3 deepest = mix(ramp(0.54) * vec3(0.86, 1.02, 1.12), ramp(0.33) * vec3(0.92, 0.94, 1.52), high); // (the pools at the sides are green, the lake is blue, and the basin under the great fall)
  deepest = mix(deepest, ramp(0.33) * vec3(1.02, 0.90, 1.24), smoothstep(-10.5, -10.9, vLevel));
  body = mix(body, deepest, smoothstep(0.6, 1.35, d1));
  float patch1 = smoothstep(0.55, 0.61, 0.78 * waves + 0.22 * small) * (1.0 - 0.6 * lip);
  body = mix(body, mix(ramp(0.52) * vec3(0.72, 0.98, 1.32), ramp(0.6) * vec3(0.86, 1.05, 1.06), 1.0 - high), 0.55 * patch1 * smoothstep(0.25, 0.8, deep));
  body = mix(body, ramp(0.62) * vec3(0.62, 1.04, 1.10), 0.75 * smoothstep(0.25, 1.0, lip + 0.35 * (small - 0.5)));
  // (what lies on the bed shows through, softly, where that is near)
  body *= 1.0 - 0.26 * smoothstep(0.42, 0.62, texture(uFoam, p * 0.12 + 0.55).a) * smoothstep(1.0, 0.35, deep) * smoothstep(0.05, 0.25, deep);
  // (all of it is a little milky with the air the falls beat into it: the quiet pools the most, the deep the least)
  body = mix(body, vec3(0.42, 0.62, 0.76), mix(0.18, 0.40, smoothstep(-10.9, -9.8, vLevel) * (1.0 - 0.6 * high)) * mix(1.1, 0.85, smoothstep(0.5, 1.4, d1)));
  body *= mix(vec3(1.0), vec3(0.93, 0.92, 1.05), high);
  body *= light;
  // ---- what stands round it is seen in it: rock dark, falling water white, and between them the sky, all of it broken by its ripples ----
  vec3 sky = mix(mix(uBg, ramp(0.88), 0.5), uSky, 0.4) * mix(0.6, 1.0, dayK);
  vec2 tilt = vec2(texture(uFoam, p * vec2(0.5, 0.66) + uTime * vec2(0.021, 0.013)).b, texture(uFoam, p * vec2(0.66, 0.5) + 0.5 - uTime * vec2(0.012, 0.019)).b) - 0.5;
  vec2 along = normalize(v.xz + 0.55 * tilt);
  float up = max(-v.y, 0.05) / length(v.xz), far = 0.13, before = 0.0, rock = 0.0, fall = 0.0;
  int steps = LOOP_N(uLut, 11);
  for (int k = 0; k < steps; k++) {
    vec4 q = textureLod(uLowS, (p + along * far) / 44.0 + 0.5, 0.0);
    float y = vLevel + 0.04 + up * far;
    if (q.r > y) { rock = 1.0; break; }
    if (q.g > y) { fall = 1.0; break; }
    before = far;
    far *= 1.4;
  }
  if (rock + fall > 0.0) {
    // (how far off that is, more nearly: what stands further off is seen in it the less, and not at all where this looks no further)
    for (int k = LOOP_N(uLut, 4); k > 0; k--) {
      float mid = 0.5 * (before + far);
      vec4 q = textureLod(uLowS, (p + along * mid) / 44.0 + 0.5, 0.0);
      if (max(q.r, q.g) > vLevel + 0.04 + up * mid) far = mid; else before = mid;
    }
    float faint = smoothstep(3.7, 1.0, far + 1.1 * (small - 0.5)), in1 = far + 0.12;
    rock *= faint * smoothstep(-0.05, 0.2, textureLod(uLowS, (p + along * in1) / 44.0 + 0.5, 0.0).r - vLevel - 0.04 - up * in1);
    fall *= faint;
  }
  float fres = 0.05 + 0.6 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 3.0), calm = 1.0 - 0.75 * smoothstep(1.9, 0.6, near);
  body = mix(body, body * vec3(0.44, 0.47, 0.56) + vec3(0.018, 0.016, 0.012) * light, 0.78 * rock * calm);
  // (with the sun low the sky's own colour lies on it in broad patches, and between them it is the bluer)
  float dusk = (1.0 - smoothstep(0.1, 0.45, uSunDir.y)) * dayK * uKey.x;
  body *= mix(vec3(1.0), vec3(0.90, 1.06, 1.26), dusk);
  body = mix(body, sky * mix(vec3(0.94, 0.96, 1.08), vec3(1.16, 1.04, 1.02), sun), 0.66 * dusk * (1.0 - 0.8 * rock) * mix(0.22, 1.0, smoothstep(0.42, 0.58, 0.72 * waves + 0.28 * streak)) * mix(0.6, 1.0, open1));
  body = mix(body, sky * mix(0.75, 1.0, sun), clamp(0.5 * fall * calm + (1.0 - rock) * fres * (0.55 + 2.2 * (small - 0.5)), 0.0, 0.7) * mix(0.4, 1.0, open1));
  // where the cursor stirs it, and where drops strike it, its ripples catch the sky
#ifndef SURGE
  {
    vec2 q = (p - uWaveRect.xy) / uWaveRect.zw;
    float e = 1.0 / float(textureSize(uWave, 0).x), px = length(fwidth(p)), stir = 0.0;
    if (all(greaterThan(q, vec2(0.01))) && all(lessThan(q, vec2(0.99)))) stir = dot(vec2(texture(uWave, q + vec2(e, 0.0)).r - texture(uWave, q - vec2(e, 0.0)).r, texture(uWave, q + vec2(0.0, e)).r - texture(uWave, q - vec2(0.0, e)).r) / (2.0 * e * uWaveRect.z), vec2(0.6, 0.8));
    body = mix(body, mix(ramp(0.9), sky, 0.4) * light, clamp(3.0 * stir - 0.05, 0.0, 0.75)) * (1.0 - clamp(-2.6 * stir - 0.05, 0.0, 0.42)); // (light on the side of a ripple that leans to the sky, dark on its other)
    if (uRain.z > 0.01) body = mix(body, mix(ramp(0.85), sky, 0.5) * light, min(drops(p, px), 1.0) * 0.55 * (1.0 - smoothstep(0.02, 0.045, px)));
  }
#endif
  // the light on its ripples, drawn out along the way it runs, the more the faster
  float lines = smoothstep(0.58, 0.70, streak + 0.10 * lip) * smoothstep(0.15, 0.9, speed + 1.2 * lip);
  body = mix(body, mix(ramp(0.8), sky, 0.5) * light, 0.4 * lines);
  // (and dark close under what stands in it)
  float at = min(shore, max(rd, 0.0));
  body *= 1.0 - 0.36 * exp(-at / 0.1);
  // ---- white: the foam that drifts on it (drift.js): whole where it has just come up, then its holes open, then there are threads, and those tear ----
  vec2 lies = texture(uDrift, uv - way * 0.55 * uAhead / 44.0).rg;
  float old = lies.g * 12.0, s = 0.035 + 0.09 * smoothstep(1.5, 6.0, old) + min(1.2 * fw, 0.2), th = 0.07 + 0.47 * (1.0 - exp(-old / 1.4)) + 0.062 * old - 0.07 * uRain.x, foam = smoothstep(th - s, th + s, lies.r + WELL) * smoothstep(8.5, 4.0, old), thick = smoothstep(0.10, 0.30, lies.r - th) * smoothstep(5.0, 1.5, old);
  // (full of air there: milky, turquoise)
  body = mix(body, ramp(0.74) * vec3(0.80, 1.04, 1.06) * light, 0.62 * exp(-old / 2.6) * smoothstep(1.0, 0.7, lies.g));
  // along its shore a thin line of light, broken; and one that laps out from it
  float curl = still + 0.5 * (small - 0.5), lap = fract(uTime * 0.16 + 2.0 * still), w1 = 0.028 + 0.7 * fw;
  float edge = smoothstep(w1, 0.35 * w1, abs(at - 0.045 - 0.03 * (small - 0.5))) * smoothstep(0.42, 0.5, curl + 0.08 * sin(uTime * 0.8 + p.x * 1.7 + p.y * 1.3));
  edge = max(edge, 0.55 * smoothstep(w1, 0.35 * w1, abs(at - 0.08 - 0.3 * lap - 0.08 * (waves - 0.5))) * smoothstep(1.0, 0.3, lap) * smoothstep(0.0, 0.15, lap) * smoothstep(0.54, 0.62, curl));
  float white = max(foam * mix(0.96, 0.42, smoothstep(1.2, 6.5, old)), 0.75 * edge * (1.0 - smoothstep(0.3, 0.8, lip)));
  vec3 S1 = mix(vec3(0.60, 0.70, 0.88), vec3(1.0, 0.995, 0.97), mix(0.35, 1.0, sun) * mix(0.75, 1.0, open1)), wc = mix(mix(mix(mix(uBg, ramp(0.88), 0.5), uSky, 0.35), vec3(1.0), 0.72), ramp(0.97), 0.28) * mix(vec3(0.80), S1, dayK) * mix(mix(0.62, 0.46, smoothstep(0.6, 4.5, old)), 1.0, dayK) * mix(vec3(0.72, 0.92, 1.12), vec3(1.0), dayK); // (by night as light as the heap it comes out of, and darker as it thins)
  // (two tones of it: heaped up white, and thin)
  wc *= mix(vec3(0.74, 0.86, 0.94), vec3(1.0), max(thick, 0.3 * edge));
  vec3 c = mix(body, wc, white);
#ifdef SURGE
  // Its swells: warm white on their crowns and wherever they lean to the sun, paler where they lean from it; and in the hollows between them one looks into the water, turquoise and milky with air. In flat tones, with a soft edge to each
  {
    vec3 n = normalize(vec3(-vLie.x, 1.0, -vLie.z));
    float lean = dot(n, uSunDir) - uSunDir.y, off = 1.0 - n.y, on = smoothstep(0.0, 0.25, vUp.y), w = 0.09 + min(1.2 * fw, 0.15), froth = lies.r - 0.5 + 0.7 * (small - 0.5), to = 0.5 + 0.8 * lean * mix(0.35, 1.0, sun) - 0.35 * off + (0.6 * (vUp.w - 0.45) + 0.45 * froth) * on;
    vec3 into = ramp(0.72) * vec3(0.80, 1.04, 1.08) * light;
    c = mix(c, mix(into, wc, 0.25), 0.62 * smoothstep(0.30 + w, 0.30 - w, to) * RISEN);
    c = mix(c, mix(into, wc, 0.68), 0.55 * smoothstep(0.46 + w, 0.46 - w, to) * on * RISEN);
    c = mix(c, wc * vec3(1.07, 1.05, 1.0), 0.9 * smoothstep(0.62 - w, 0.62 + w, to) * RISEN);
    // (white is shot out over it from the foot, in strokes of a brush, that thin as they run)
    float lod = max(log2(max(fw, 1e-4) * 160.0) + 0.5, 3.0), dash = 0.45 * textureLod(uTile, vec2(vRun.x / 4.6, vRun.y / 2.6), lod).b + 0.55 * textureLod(uTile, vec2(vRun.x / 2.9 + 0.3, vRun.y / 1.9 + 0.6), lod).r, near1 = 1.0 - vUp.z, th1 = mix(0.72, 0.30, near1 * near1);
    c = mix(c, wc * vec3(1.08, 1.06, 1.01), 0.85 * smoothstep(th1 - 0.10, th1 + 0.10, dash) * smoothstep(0.0, 0.35, near1) * RISEN);
  }
#endif
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.96, 1.0, 1.04), uWater2.z * 0.35);
  o = vec4(mix(deepAir(c, vWP), uBg, fogAt(vWP)), 1.0);
}
`
export const surgeFrag = '#define SURGE 1\n' + poolFrag
