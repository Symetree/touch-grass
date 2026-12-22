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
//   cover     56    m @ 1024² (snow and sand: their relief and the tussocks in it, with mipmaps)
//   dyn       80    m @ 1024² (gusts, light and the tussocks' shadows, rebaked each frame, snapped to its texels)
//   edit      64    m @ 1536² mowing / 512² hand paint, fixed around the origin (edits persist)
// Blades live on two repeating tiles that wrap around the focus: dense near blades inside an
// ellipse around the focus, sparse wide far blades in a ring beyond, plain ground past that.
// The DOF pass blurs everything outside the focus band, so the far LOD is never seen sharp.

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
export const TERRAIN = /* glsl */ `
float ihash(ivec2 c) {
  uvec2 u = uvec2(c + 32768);
  uint h = u.x * 374761393u + u.y * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float(h ^ (h >> 16u)) * (1.0 / 4294967296.0);
}
float tnoise(vec2 p) {
  vec2 fl = floor(p);
  ivec2 i = ivec2(fl);
  vec2 f = p - fl;
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = ihash(i), b = ihash(i + ivec2(1, 0)), c = ihash(i + ivec2(0, 1)), d = ihash(i + ivec2(1, 1));
  return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y;
}
float tfbm(vec2 p) {
  return tnoise(p) * 0.55 + tnoise(p * 2.03 + vec2(13.1, 5.2)) * 0.28 + tnoise(p * 4.1 + vec2(7.7, 1.3)) * 0.17;
}
float theight(vec2 p) {
  return (tfbm(p * 0.11 + vec2(4.0, 9.0)) - 0.5) * 1.1 + (tfbm(p * 0.32 + vec2(21.0, 0.0)) - 0.5) * 0.25;
}
// The Dunes (also duneH() in fields.js): ridges across the wind (25°, as P.wind.dirDeg), their crests
// snaking in two meanders. Each rises gently on its windward side (the stoss, ~10°) to a sharp
// brink, then drops as a steep slip face (up to ~35°) to its toe. 0.4-1.6 m tall (lower where a crest
// breaks between crescents), ~9 m apart, on a slow swell: scaled to the close game camera, so a few
// crest lines cross every view.
// hn: the height as a share of the dune's own (0 trough .. 1 crest); amp: the dune's height
const vec2 DUNE_W = vec2(0.9063078, 0.4226183);
const float CREST = 0.75; // where in a dune's cycle its crest stands (0 trough .. 1 the next trough)
float duneH(vec2 p, out float hn, out float amp) {
  vec2 q = vec2(dot(p, DUNE_W), dot(p, vec2(-DUNE_W.y, DUNE_W.x)));
  float warp = (tfbm(q * vec2(0.021, 0.057) + vec2(3.0, 7.0)) - 0.5) * 13.5 + (tfbm(q * vec2(0.057, 0.14) + vec2(8.0, 1.0)) - 0.5) * 4.5;
  float u = (q.x + warp) / 9.0;
  float f = u - floor(u);
  amp = 0.4 + 1.2 * smoothstep(0.28, 0.68, tfbm(q * vec2(0.047, 0.11) + vec2(11.0, 2.0)));
  if (f < CREST) { float s = f / CREST; hn = s + (0.5 - 0.5 * cos(3.14159265 * s) - s) * 0.55; }
  else hn = pow(1.0 - (f - CREST) / (1.0 - CREST), 1.15);
  return amp * hn + (tfbm(p * 0.035 + vec2(5.0, 1.0)) - 0.5) * 1.1 + (tfbm(p * 0.5 + vec2(2.0, 8.0)) - 0.5) * 0.05;
}
// where dune grass can grow (0..1): the hollows (troughs and the feet of the slip faces), more of them
// where the dunes run low, in loose patches
float duneVeg(vec2 p) {
  float hn, amp;
  duneH(p, hn, amp);
  float v = max(1.0 - smoothstep(0.04, 0.26, hn), 0.7 * (1.0 - smoothstep(0.5, 0.95, amp)) * (1.0 - smoothstep(0.2, 0.5, hn)));
  return v * smoothstep(0.4, 0.62, tfbm(p * 0.3 + vec2(17.0, 3.0)));
}
// The Marsh (also marshH() in fields.js): low, nearly flat land with broad hollows (pools ~10-15 m
// across) that run into each other, gentler rises between, and a little hummocky detail on the banks
float marshH(vec2 p) {
  return (tfbm(p * 0.062 + vec2(3.0, 8.0)) - 0.5) * 1.6 + (tfbm(p * 0.17 + vec2(11.0, 2.0)) - 0.5) * 0.5 + (tfbm(p * 0.47 + vec2(5.0, 1.0)) - 0.5) * 0.1;
}
// The Stream (also in fields.js): a winding creek through meadow. Its course is in world xz (the map's
// stretch of noise, STREAM_LAND, is taken off first): the centre line z = streamC(x), flowing toward +x,
// meandering up to ~50° off it; its half-width wanders 0.75..1.65 m (a 1.5-3.3 m creek)
const vec2 STREAM_LAND = vec2(517.3, -233.9);
float streamC(float x) { return 2.6 * sin(x * 0.16 + 0.7) + 1.4 * sin(x * 0.37 + 2.1) + 0.6 * sin(x * 0.71) - 2.0; }
float streamDC(float x) { return 0.416 * cos(x * 0.16 + 0.7) + 0.518 * cos(x * 0.37 + 2.1) + 0.426 * cos(x * 0.71); }
float streamHW(float x) { return 1.2 + 0.3 * sin(x * 0.23 + 1.3) + 0.15 * sin(x * 0.61); }
// across it at world w: x the signed distance from the centre line (m, + on the flow's left), y the
// half-width there, z the centre line's slope dz/dx
vec3 streamAt(vec2 w) { float dc = streamDC(w.x); return vec3((w.y - streamC(w.x)) * inversesqrt(1.0 + dc * dc), streamHW(w.x), dc); }
// its current at world w (m/s, along its course): fastest in the middle and in the narrows, slowing
// toward the banks
vec2 streamFlow(vec2 w) {
  vec3 s = streamAt(w);
  float q = min(abs(s.x) / s.y, 1.0);
  return normalize(vec2(1.0, s.z)) * 0.75 * (1.25 / s.y) * (1.0 - 0.75 * q * q);
}
// its rocks: one in some of the 1.7 m steps along x, off the middle. xy where, z its radius (m), w 1 if
// there is one (the rock mesh and the water's white water both read them here)
vec4 streamRock(int i) {
  float h0 = ihash(ivec2(i, 91)), h1 = ihash(ivec2(i, 92)), h2 = ihash(ivec2(i, 93));
  float x = (float(i) + 0.2 + 0.6 * h1) * 1.7;
  float dc = streamDC(x);
  vec2 c = vec2(x, streamC(x)) + vec2(-dc, 1.0) * inversesqrt(1.0 + dc * dc) * (h2 - 0.5) * 1.3 * streamHW(x);
  return vec4(c, 0.13 + 0.17 * fract(h0 * 7.1), step(h0, 0.5));
}
// the land: the channel (a rounded bed 0.42 m under the water's line in its middle), a bank rising
// 28 cm over its first 90 cm, then meadow, rising farther off into low hills (never under the bank, so
// the water stands only in the channel). w world xz, p the same in the map's noise
float streamH(vec2 w, vec2 p) {
  vec3 s = streamAt(w);
  float d = abs(s.x), e = d - s.y, k = d / s.y;
  float bed = -0.42 * pow(max(1.0 - k * k, 0.0), 0.7) + (tfbm(p * 0.9 + vec2(3.0, 1.0)) - 0.5) * 0.06 * (1.0 - smoothstep(0.6, 1.0, k));
  float bank = 0.28 * smoothstep(0.0, 0.9, e) + (tfbm(p * 0.5 + vec2(9.0, 4.0)) - 0.5) * 0.04 * smoothstep(0.2, 0.9, e);
  float hills = max(tfbm(p * 0.06 + vec2(2.0, 7.0)) - 0.3, 0.0) * 2.2 * smoothstep(1.5, 7.0, e);
  return (e < 0.0 ? bed : bank) + hills;
}
// The oasis on the Dunes (also in fields.js): a hollow at o.xy (in the map's noise), about o.z m across
// at the waterline, the water standing at o.w. Its outline is no circle: drawn out along one way, with
// broad lobes and bays round it and smaller coves in its shore. oasisR: how far out p lies (1 at the
// waterline)
float oasisR(vec2 p, vec4 o) {
  vec2 q = p - o.xy;
  q = mat2(0.76, 0.65, -0.65, 0.76) * q / vec2(1.3, 0.78);
  float l = length(q);
  vec2 dir = q / max(l, 1e-4);
  float edge = 1.0 + 1.2 * (tfbm(dir * 0.95 + vec2(31.0, 7.0)) - 0.5) + 0.3 * (tfbm(p * 0.7 + vec2(13.0, 29.0)) - 0.5);
  return l / (0.5 * o.z * edge);
}
// a bowl 0.55 m deep, its banks rising gently (0.35 m a metre) out to meet the dunes (a smooth minimum,
// so the two run into each other)
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float oasisH(vec2 p, float h, vec4 o) {
  float r = oasisR(p, o);
  float bowl = r < 1.0 ? o.w - 0.55 * (1.0 - r * r) : o.w + 0.35 * (r - 1.0) * 0.5 * o.z;
  return smin(h, bowl, 0.5);
}
// and grass all round it, in a ring from its waterline out to about twice its radius
float oasisVeg(vec2 p, float v, vec4 o) {
  float r = oasisR(p, o);
  return max(v, smoothstep(0.92, 1.05, r) * (1.0 - smoothstep(1.35, 2.1, r + 0.4 * (tfbm(p * 0.4 + vec2(6.0, 2.0)) - 0.5))));
}
// the land's height: 0 the rolling hills of the Meadow and the Snowfield, 1 the Dunes, 2 the Marsh,
// 3 the Stream
float landHeight(vec2 p, float kind) {
  // one exit, set up front: called in a loop (the terrain bake), early returns had Direct3D's compiler
  // warn the result might be left unset
  float h = 0.0;
  if (kind > 2.5) h = streamH(p - STREAM_LAND, p);
  else if (kind > 1.5) h = marshH(p);
  else if (kind > 0.5) { float hn, amp; h = duneH(p, hn, amp); }
  else h = theight(p);
  return h;
}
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
uniform float uKind; // its land: 0 rolling hills, 1 dunes, 2 marsh, 3 stream
uniform vec4 uOasis; // the Dunes' oasis (oasisH), or z 0 for none
uniform int uOne; // 1, as a loop count the compiler can't see (see FIELDS' uOne)
in vec2 vUv;
out vec4 o;
float lh(vec2 p) { float h = landHeight(p, uKind); return uOasis.z > 0.0 ? oasisH(p, h, uOasis) : h; }
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw + uLand;
  float e = uTexel;
  // the height at its four neighbours and here, in a loop the Direct3D compiler keeps as one (it
  // builds the whole land at every call, and five copies of the Dunes took it 3.7 s)
  float h[5];
  for (int i = 0; i < 5 * uOne; i++) {
    vec2 d = i == 0 ? vec2(e, 0.0) : i == 1 ? vec2(-e, 0.0) : i == 2 ? vec2(0.0, e) : i == 3 ? vec2(0.0, -e) : vec2(0.0);
    h[i] = lh(p + d);
  }
  float hx = h[0] - h[1];
  float hz = h[2] - h[3];
  o = vec4(h[4], normalize(vec3(-hx, 2.0 * e, -hz)));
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
uniform float uKind; // its land: 0 rolling hills, 1 dunes, 2 marsh, 3 stream
uniform vec4 uOasis; // the Dunes' oasis (oasisVeg), or z 0 for none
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
  float lie = uKind > 0.5 && uKind < 1.5 ? (uOasis.z > 0.0 ? oasisVeg(p, duneVeg(p), uOasis) : duneVeg(p)) : fbm(p * 0.18 + 41.0) * 0.65 + fbm(p * 0.55 + 63.0) * 0.35;
  o = vec4(t, cd, lie);
}
`

// The Snowfield's and the Dunes' ground cover, baked once for a map: where grass stands through it and how
// the snow or the sand lies. Grass there stands in tussocks, round clumps each with a middle and a
// ragged rim, thick together where it can grow well and scattered singly toward a patch's edge.
//   r  how far a tussock stands here (0 .. ~1.2, highest in its middle); it shows where that is over the
//      map's threshold (uSandK.x, uSnowK.y), so as snow or sand piles up the small ones go under first
//      and the big ones shrink
//   g  the same reaching wider: how near a tussock is (the shade at its foot)
//   ba the slope of the cover's own relief (x, z): on the sand the land itself, four times finer than the
//      ground's grid, so a crest keeps its edge; on the snow its drifts, blown into long low ridges across
//      the wind. Round each tussock what the wind does there: the sand it holds in a low mound, the
//      hollow scoured round it in the snow, and the tail that settles in its lee
export const coverBakeFrag = NOISE + TERRAIN + /* glsl */ `
uniform vec4 uRect;
uniform vec2 uLand;
uniform float uKind, uCoverKind; // its land; 1 sand, 2 snow
uniform vec4 uOasis;
uniform vec2 uWindDir;
uniform int uOne;
in vec2 vUv;
out vec4 o;
float lieAt(vec2 p) { return fbm(p * 0.18 + 41.0) * 0.65 + fbm(p * 0.55 + 63.0) * 0.35; }
// how well grass grows round p
float growsAt(vec2 p) {
  float g;
  if (uCoverKind > 1.5) g = 0.55 * (1.0 - lieAt(p)) + 0.45 * vnoise(p * 0.42 + 5.3);
  else {
    g = duneVeg(p);
    if (uOasis.z > 0.0) g = oasisVeg(p, g, uOasis);
    g *= 0.72 + 0.28 * fbm(p * 0.8 + 5.3);
  }
  return g;
}
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw + uLand;
  bool snow = uCoverKind > 1.5;
  // the tussocks: one to a cell at most, off its middle
  float C = snow ? 0.8 : 0.6, q = 0.0, near = 0.0;
  vec2 cell = floor(p / C), wp = vec2(-uWindDir.y, uWindDir.x), lee = vec2(0.0);
  float fray = vnoise(p * 7.0) - 0.5 + 0.6 * (vnoise(p * 17.0) - 0.5);
  for (int i = 0; i < 9 * uOne; i++) {
    vec2 c = cell + vec2(float(i % 3 - 1), float(i / 3 - 1));
    vec2 at = (c + 0.1 + 0.8 * vec2(hash12(c + 3.1), hash12(c + 7.7))) * C;
    float h1 = hash12(c + 1.3), h2 = hash12(c + 9.1), g = growsAt(at);
    float peak = snow ? 0.5 + 1.35 * (g - 0.5) + 0.2 * (h1 - 0.5) : 1.2 * g - 0.3 * h1;
    float r = C * (snow ? 0.5 + 0.32 * h2 : 0.55 + 0.4 * h2), d = length(p - at) / r;
    q = max(q, peak - (snow ? 0.26 : 0.5) * d * d * (1.0 + 0.7 * fray));
    near = max(near, peak - 0.3 * max(d - 0.6, 0.0));
    // (the slopes of: a tail A high that starts at its middle, is highest half a radius downwind and dies
    // out over three or four; and a mound or a hollow B)
    float stands = smoothstep(0.4, 0.9, peak);
    vec2 v = p - at;
    float a = max(dot(v, uWindDir) / (0.6 * r) + 0.2, 0.0), b = dot(v, wp) / (0.62 * r);
    float A = (snow ? 0.075 : 0.05) * stands, tail = A * exp(1.0 - a - b * b);
    lee += uWindDir * tail * (1.0 - a) / (0.6 * r) * step(1e-4, a) - wp * tail * a * 2.0 * b / (0.62 * r);
    float ring = snow ? (d - 1.0) / 0.3 : d, B = (snow ? -0.03 : 0.045) * stands * exp(-ring * ring);
    lee -= v / max(d * r * r, 1e-3) * B * 2.0 * ring / (snow ? 0.3 : 1.0);
  }
  // the relief, from its height at the four points round here (a loop, so the land is built once: see
  // terrainBakeFrag)
  const float E = 0.09;
  float h[4];
  for (int i = 0; i < 4 * uOne; i++) {
    vec2 s = p + (i < 2 ? vec2(i == 0 ? E : -E, 0.0) : vec2(0.0, i == 2 ? E : -E));
    if (snow) {
      // drifts: long ridges across the wind, soft on the side it comes from and steeper in their lee,
      // wandering and dying out; and the snow's broad swells
      vec2 w = vec2(dot(s, uWindDir), dot(s, vec2(-uWindDir.y, uWindDir.x)));
      float u = (w.x + (fbm(w * vec2(0.09, 0.2) + 7.0) - 0.5) * 9.0) / 3.1, f = fract(u);
      float ridge = f < 0.7 ? smoothstep(0.0, 0.7, f) : 1.0 - smoothstep(0.7, 1.0, f);
      h[i] = 0.55 * lieAt(s) + 0.1 * ridge * smoothstep(0.36, 0.6, fbm(s * 0.14 + 17.0)) + 0.02 * fbm(w * vec2(1.1, 0.5) + 2.0);
    } else {
      float l = landHeight(s, uKind);
      h[i] = uOasis.z > 0.0 ? oasisH(s, l, uOasis) : l;
    }
  }
  o = vec4(q, near, vec2(h[0] - h[1], h[2] - h[3]) / (2.0 * E) + lee);
}
`

// per frame: wind gusts (r) and cloud light (g, 1 = sunlit). With snow, the light also falls through a
// forest and past mountains out of view (treeShade, mountainShade). Where tussocks stand in snow or sand,
// also the shadows they throw on it (b: tuftsOver) and how each one turns to the sun (a: domeAt)
// Cloud shadows are cumulus footprints: each cloud is a core plus a ring of round lobes, stretched
// along the drift, wrapped over a domain. Lobes breathe slowly (sway); a little noise puckers the
// outline. High clouds: the edge is a wide penumbra and density lets some sun through.
export const dynBakeFrag = NOISE + /* glsl */ `
uniform vec4 uRect;
uniform float uTime;
uniform vec2 uWindDir;
uniform vec4 uGust;   // scale, speed, -, -
uniform vec4 uCloud;  // size (m), stretch, drift (m/s), edge softness (m)
uniform vec4 uCloud2; // count, puff, sway, domain (m)
uniform float uCloudDensity;
uniform float uCloudT; // the clouds' own clock: real time plus the time of day's passing
// leaf shade (mode 1): a canopy overhead
uniform vec4 uCan;      // 1 / mass size (1/m), noise threshold, edge softness, leafy fringe
uniform vec4 uCan2;     // fleck density 0..1, fleck size (m), flutter, mode (1 leaves, 0 clouds)
uniform vec4 uCanSun;   // sun azimuth xz (unit), stretch along it (1 / sin elevation), leaf density
uniform vec2 uCanShift; // where the canopy casts onto the ground: sun xz / sun y x canopy height
uniform vec3 uSunDir;
uniform vec4 uWoods;  // how dark the trees' shadows fall, the mountains', -, - (0 = none: no snow)
uniform vec4 uDesert; // the Dunes: how dark the dunes' shadows on each other fall, the mesa's, the tall dunes' out of view (0 = none)
uniform sampler2D uTerrain, uCover;
uniform vec4 uTerrRect, uCoverRect;
uniform vec4 uStand; // the tussocks: the threshold they show at, how tall they stand (m; 0 none), the focus xz
uniform vec4 uCut;   // the mower's clocks: now, how long grass takes to grow back (s; 0: nothing is cut), the snowfall's, how long it takes to bury a path (0: no snow)
uniform vec4 uSown;  // how long a sowing takes to come up (s), how tall a plant of height 1 stands (x a tussock), 1: it stands clear wherever it is sown (on sand), 1: something is sown
uniform sampler2D uMow, uSpField, uSpTab; // the mower's field, the sown one (as the plants read them), the species' table
uniform vec4 uEditRect;
const int NTREE = 48;
uniform vec4 uTreeA[NTREE]; // x, z, height, crown radius (height 0: no tree)
uniform vec4 uTreeB[NTREE]; // 0 pine / 1 birch, seed, crown base (share of the height), trunk radius
in vec2 vUv;
out vec4 o;
// Snow: a forest stands in a ring around the clearing, 40-56 m out, past where the ground ends, and a
// range of mountains far off; only their shadows reach the field. A tree's shadow runs away from the
// sun, as long as the tree is tall over the tangent of the sun's height: its trunk a straight stripe,
// then its crown: a pine's a cone narrowing to the tip in tiers of branches, a birch's a round crown
// of bare branches the sun comes through in flecks. The penumbra widens away from the tree (by about a
// third of what the sun's width would make it, so a shadow this far off still has its tree's shape).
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
    float pen = 0.05 + max(a, 0.0) * 0.0035;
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
// how much of the grass at p a mower stroke has cut (1 just cut .. 0 grown back): in snow it stays cut for as
// long as its path lies open (as mowHeld)
float cutDown(vec2 p) {
  vec2 uv = (p - uEditRect.xy) / uEditRect.zw;
  vec4 m = textureLod(uMow, uv, 0.0);
  float c = clamp((m.a - uCut.x) / max(uCut.y, 1e-3), 0.0, 1.0);
  c = c * c * (3.0 - 2.0 * c);
  if (uCut.w > 0.0 && m.b > 0.0) c = max(c, 1.0 - smoothstep(0.0, uCut.w, uCut.z - m.b));
  return all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) ? c : 0.0;
}
// what is sown at p stands there in place of the tussock (q): how tall it has grown, as a share of one
float sownOver(vec2 p, float q) {
  vec2 uv = (p - uEditRect.xy) / uEditRect.zw;
  vec4 s = textureLod(uSpField, uv, 0.0);
  float sp = s.g > 0.5 ? s.g : s.r;
  int id = int(max(sp - 0.5, 0.0));
  float h = texelFetch(uSpTab, ivec2(0, id), 0).x, growT = texelFetch(uSpTab, ivec2(1, id), 0).x;
  float up = s.g > 0.5 ? smoothstep(0.1, 0.9, (uCut.x - s.b - uSown.x) / max(growT, 1e-3)) : 1.0;
  float clear = abs(texelFetch(uSpTab, ivec2(4, id), 0).z - 3.0) < 0.5 ? 1.0 : uSown.z; // (clover spreads over the snow)
  bool here = sp > 0.5 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)));
  return here ? mix(q, 1.0, clear) * min(h * uSown.y, 1.0) * up : q;
}
// How far p lies under the tops of the tussocks that stand between it and the sun (0 clear of their
// shadows .. 1 right at the foot of one): walk from p toward the sun over the cover. The cover draws the
// shadow itself from this (tuftShade). Only near the focus, where it can be seen.
// The steps reach as far as the tallest one's shadow; under a low sun they are long, and read the cover
// that much softer, so none falls between them. What the mower has cut throws no shadow but its
// stubble's, and what is sown throws its own.
float tuftsOver(vec2 p) {
  const float N = 18.0;
  int steps = uStand.y > 0.0 ? int(N) : 0, mown = uCut.y > 0.0 ? 1 : 0, grown = uSown.w > 0.0 ? 1 : 0; // (loops, so the compiler makes one copy and nothing is read that isn't wanted)
  vec2 s = normalize(uSunDir.xz + vec2(1e-5));
  float tanEl = max(uSunDir.y, 0.05) / max(length(uSunDir.xz), 1e-3);
  float far = min(uStand.y / tanEl, 6.0), px = uCoverRect.z / float(textureSize(uCover, 0).x), m = 0.0;
  for (int i = 0; i < steps; i++) {
    float u = (float(i) + 0.5) / N, t = far * u * (0.4 + 0.6 * u);
    float lod = max(log2(far / N * (0.4 + 1.2 * u) / px) - 0.3, 0.0);
    float q = smoothstep(uStand.x - 0.04, uStand.x + 0.26, textureLod(uCover, (p + s * t - uCoverRect.xy) / uCoverRect.zw, lod).r);
    for (int k = 0; k < grown; k++) q = sownOver(p + s * t, q);
    for (int k = 0; k < mown; k++) q *= 1.0 - 0.9 * cutDown(p + s * t);
    m = max(m, q - t * tanEl / uStand.y);
  }
  return m;
}
// How a tussock turns to the sun at p: each is a dome of leaves, with a side to the light and a side from
// it. The sun that falls on the dome here, less what falls on level ground (its blades take it: bladeVert)
float domeAt(vec2 p) {
  const float E = 0.12;
  vec2 s = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    float sg = (i & 1) == 0 ? 1.0 : -1.0;
    vec2 d = i < 2 ? vec2(sg, 0.0) : vec2(0.0, sg);
    s += d * textureLod(uCover, (p + d * E - uCoverRect.xy) / uCoverRect.zw, 1.5).r;
  }
  s *= uStand.y * 1.6 / (2.0 * E);
  return dot(normalize(vec3(-s.x, 1.0, -s.y)), uSunDir) - uSunDir.y;
}
float sq(float x) { return x * x; }
float wrapDeg(float d) { return d - 360.0 * floor(d / 360.0 + 0.5); }
// the mountains' skyline seen from the clearing: degrees above the horizon at azimuth az (degrees, as
// the sun's): low hills all round, a tall peak just past the noon sun with a shoulder beside it, and
// another peak where the morning sun climbs, all with smaller teeth along their slopes. They stand under
// the winter sun from soon after it rises until it sets, so the snow lies in its light all day and what
// falls across it is the forest's shade.
float skyline(float az) {
  float e = 3.0 + 1.6 * fbm(vec2(az * 0.08, 3.0));
  e += 15.0 * exp(-0.5 * sq(wrapDeg(az - 213.0) / 5.0));
  e += 8.0 * exp(-0.5 * sq(wrapDeg(az - 234.0) / 9.0));
  e += 8.0 * exp(-0.5 * sq(wrapDeg(az - 160.0) / 8.0));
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
// tall dunes out of view, ~110 m off all round: their skyline (degrees above the horizon at azimuth az,
// as the sun's) is a run of crests, each rising gently to a sharp top and falling steeply, so their
// shadows come in with the low sun as a scalloped edge that sweeps across the field; low enough that the
// last light still rakes over the crests between them
float duneSkyline(float az) {
  float u = az / 31.0 + 0.8 * fbm(vec2(az * 0.03, 2.0));
  float f = fract(u);
  float prof = f < 0.72 ? pow(f / 0.72, 1.4) : pow((1.0 - f) / 0.28, 0.8);
  return 1.4 + prof * (2.4 + 3.2 * hash12(vec2(floor(u), 5.0)));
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
// flecks are ellipses stretched along the sun's azimuth by 1 / sin(elevation). They open and close as
// the leaves stir. l: ground position squashed along the azimuth (circles there are those ellipses).
float flecks(vec2 l, float t) {
  float sz = uCan2.y, cell = sz * 3.2, best = 0.0;
  vec2 g = floor(l / cell);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 c = g + vec2(float(i), float(j));
      float h = hash12(c * 1.37 + 5.1);
      if (h > uCan2.x) continue;
      vec2 ctr = (c + 0.2 + 0.6 * vec2(hash12(c + 3.1), hash12(c + 7.7))) * cell;
      // each its own size and strength: a few bright pools among many faint glints, not a polka dot
      float h2 = hash12(c + 9.3), h3 = hash12(c + 2.2);
      float r = sz * (0.3 + 1.0 * h2 * h2);
      float open = smoothstep(0.15, 0.55, 0.5 + 0.5 * sin(t * (0.5 + 1.3 * h) * uCan2.z + h * 40.0));
      float d = length(l - ctr) / r;
      best = max(best, (1.0 - smoothstep(0.55, 1.0, d)) * mix(0.35, 1.0, open) * mix(0.4, 1.0, h3 * h3));
    }
  }
  return best;
}
// the canopy's shade at ground point p (1 = full shade)
float leafShade(vec2 p, float t) {
  vec2 s = uCanSun.xy, sp = vec2(-s.y, s.x);
  // the canopy point whose shadow falls here: up along the sun, squashed along its azimuth (a low
  // sun stretches shadows away from it)
  vec2 q = p + uCanShift;
  q = s * dot(q, s) / uCanSun.z + sp * dot(q, sp);
  // the leaves stir: the canopy sways a few centimetres
  q += (vec2(vnoise(q * 0.8 + t * 0.4), vnoise(q * 0.8 - t * 0.33 + 17.0)) - 0.5) * 0.14 * uCan2.z;
  // crowns: the masses warped by a coarser noise, so they lobe and branch as crowns do instead of
  // rounding off into blobs
  vec2 qc = q * uCan.x;
  vec2 warp = vec2(vnoise(qc * 0.55 + 7.3), vnoise(qc * 0.55 + 19.1)) - 0.5; // one octave: only the coarse bend
  float m = fbm(qc + warp * 1.4 + 41.0);
  // leafy outline: finer noise breaks the edge into clusters of leaves, finer still into single leaves
  float leaf = (vnoise(qc * 6.0 + 3.0) - 0.5) * 0.65 + (vnoise(qc * 17.0 + 9.0 + t * 0.15 * uCan2.z) - 0.5) * 0.35;
  m += leaf * uCan.w * 0.12;
  // gaps between the branches: in the thick of a crown, pockets where the light comes through
  float gap = smoothstep(0.62, 0.8, vnoise(qc * 2.3 + warp * 2.0 + 5.0));
  m -= gap * 0.07 * smoothstep(uCan.y, uCan.y + 0.1, m);
  float shade = smoothstep(uCan.y - uCan.z, uCan.y + uCan.z, m);
  // the canopy thins toward a crown's edge and lets more of the sun through there; its heart is dense
  float thick = smoothstep(uCan.y, uCan.y + 0.12, m);
  shade *= mix(0.72, 1.0, smoothstep(uCan.y, uCan.y + 0.08, m));
  // sunflecks open up toward the thin edge of the canopy more than in its thick middle
  vec2 l = vec2(dot(p, s) / uCanSun.z, dot(p, sp));
  shade *= 1.0 - flecks(l, t) * mix(1.0, 0.55, thick);
  return shade * uCanSun.w;
}
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float cloudSdf(vec2 p, vec2 d) {
  vec2 pd = vec2(-d.y, d.x);
  float D = uCloud2.w, s = 1e3;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= uCloud2.x) break;
    float fi = float(i);
    vec2 c = (vec2(hash12(vec2(fi, 3.7)), hash12(vec2(fi, 9.1))) - 0.5) * D + d * uCloudT * uCloud.z;
    vec2 q = p - c;
    q -= D * floor(q / D + 0.5);
    vec2 l = vec2(dot(q, d), dot(q, pd));
    float R = uCloud.x * (0.75 + 0.5 * hash12(vec2(fi, 1.3)));
    vec2 E = vec2(uCloud.y, 0.75) * R;
    // far from this cloud: a lower bound on its distance is all the shade needs
    float bound = 0.8 * max(E.x, E.y) + 0.47 * R;
    float far = length(l) - bound;
    if (far > uCloud.w + uCloud2.y + 0.5) { s = min(s, far); continue; }
    float cs = (length(l / E) - 0.62) * min(E.x, E.y);
    for (int j = 0; j < 11; j++) {
      float k = fi * 11.0 + float(j);
      float a = (float(j) + 0.6 * hash12(vec2(k, 5.1))) / 11.0 * 6.2831853;
      vec2 on = vec2(cos(a), sin(a)) * E * (0.62 + 0.18 * hash12(vec2(k, 8.3)));
      float r = R * (0.2 + 0.22 * hash12(vec2(k, 2.9)));
      r *= 1.0 + uCloud2.z * sin(uCloudT * 0.35 + float(j) * 1.7 + fi * 2.3);
      cs = smin(cs, length(l - on) - r, R * 0.08);
    }
    s = min(s, cs);
  }
  return s + (fbm(p * 0.9 - d * uCloudT * uCloud.z) - 0.5) * uCloud2.y;
}
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw;
  vec2 d = uWindDir, pd = vec2(-d.y, d.x);
  float along = dot(p, d), across = dot(p, pd);
  float g = fbm(vec2(along * uGust.x - uTime * uGust.y, across * uGust.x * 0.45 + uTime * 0.02));
  g = smoothstep(0.32, 0.78, g);
  float shade;
  if (uCan2.w > 0.5) shade = uCloud2.x > 0.5 ? leafShade(p, uTime) : 0.0;
  else shade = uCloud2.x > 0.5 ? (1.0 - smoothstep(-uCloud.w, uCloud.w, cloudSdf(p, d))) * uCloudDensity : 0.0;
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
  float over = 0.0, dome = 0.0;
  if (uStand.y > 0.0 && length(p - uStand.zw) < 24.0) { over = tuftsOver(p); dome = domeAt(p); }
  o = vec4(g, light, over, dome);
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
export const waveSimFrag = TERRAIN + /* glsl */ `
uniform sampler2D uPrev;
uniform vec4 uFlow;   // the Stream: x how fast its current runs (× streamFlow; 0 still water)
uniform vec4 uRect, uPrevRect;
uniform vec4 uSeg;    // the cursor's path this step: from xz, to xz
uniform vec4 uWaveC;  // footprint radius (m), push (m/s down), -, dt
uniform vec4 uWaveK;  // wave speed (m/s), damping (1/s), the water's level (m), pull back (1/s^2)
uniform sampler2D uTerrain;
uniform vec4 uTerrRect;
in vec2 vUv;
out vec4 o;
vec2 at(vec2 xz) {
  vec2 pu = (xz - uPrevRect.xy) / uPrevRect.zw;
  return any(lessThan(pu, vec2(0.0))) || any(greaterThan(pu, vec2(1.0))) ? vec2(0.0) : texture(uPrev, pu).rg;
}
void main() {
  vec2 xz = uRect.xy + vUv * uRect.zw;
  float t = uRect.z / float(textureSize(uPrev, 0).x);
  float dt = uWaveC.w, C = uWaveK.x * dt / t;
  // on the Stream the water carries its rings and wake off downstream: they are read from where the
  // current brought this water from
  vec2 xs = uFlow.x > 0.0 ? xz - streamFlow(xz) * uFlow.x * dt : xz;
  vec2 s = at(xs);
  float h = s.x, hp = s.y;
  float lap = at(xs + vec2(t, 0.0)).x + at(xs - vec2(t, 0.0)).x + at(xs + vec2(0.0, t)).x + at(xs - vec2(0.0, t)).x - 4.0 * h;
  float hn = h + (h - hp) * (1.0 - uWaveK.y * dt) + C * C * lap - uWaveK.w * dt * dt * h;
  vec2 a = uSeg.xy, ab = uSeg.zw - uSeg.xy;
  float k = clamp(dot(xz - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
  float q = length(xz - (a + ab * k)) / max(uWaveC.x, 1e-3);
  hn -= uWaveC.y * dt * exp(-q * q * 2.5);
  float ground = texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r;
  hn *= smoothstep(uWaveK.z + 0.002, uWaveK.z - 0.012, ground);
  vec2 e = abs(vUv - 0.5);
  hn *= 1.0 - smoothstep(0.4, 0.5, max(e.x, e.y));
  o = vec4(clamp(hn, -0.2, 0.2), h, 0.0, 1.0);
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
const FIELDS = /* glsl */ `
uniform sampler2D uPaint;
uniform sampler2D uDyn;
uniform sampler2D uTerrain; // rgba: height, normal xyz
uniform sampler2D uMow;     // rg lean, a regrown-at time
uniform sampler2D uPush;    // the cursor's push: rg bend, ba its rate of change
uniform vec4 uPaintRect, uDynRect, uTerrRect, uEditRect, uPushRect;
uniform vec4 uPaintMean;    // mean tone, base comb dir xy: used past the paint window's edge
uniform vec3 uSunDir;
uniform vec4 uLight;  // slopeK, cloudShadow, tipLift, rootDark
uniform vec4 uLight2; // gustLift, jitter, fog density, fog start
uniform vec4 uMowP;   // height, regrow s, lift, stripe
uniform float uNow;
uniform vec3 uCamPos;
uniform vec2 uCamRight, uCamFwd; // camera axes on the ground plane
uniform vec4 uNearC; // near zone: centre xz, half-size across, half-size along
uniform float uNearFade; // fraction of the near zone's radius its edge fades over
uniform vec4 uFarC;  // far ring centre xz, radius, fade width
uniform vec4 uThin;  // thinning: full-density distance, fewest kept, focus height, -
uniform vec4 uBrush; // xz, radius, alpha: the brush ring drawn on the grass
uniform vec2 uWindDir;
uniform vec4 uWind;  // strength, flutter, the share of the sun that cloud or dust takes (0 clear .. 1), -
uniform float uCombAmt;
uniform vec4 uSheen; // toward sun, toward camera, light through a leaf toward the sun, low sun's self-shade
uniform sampler2D uSpField; // r old species + 1 (0 = the field's), g incoming + 1 (0 = none), b sown at
uniform sampler2D uSpTab;   // species table (species.js): 5 texels per species
uniform vec4 uSpK;          // the field's species, sprout jitter s, cut-to-sprout s, ramp rows
uniform float uWitherRow;
uniform sampler2D uCover;  // the Snowfield's and the Dunes' cover (coverBakeFrag)
uniform vec4 uCoverRect;
uniform sampler2D uRip;    // grain.js: the wind's ripples (rg slope, b height, a speckle)
uniform sampler2D uGrainT; // grain.js: r even noise, g turf seen from above, a a slow noise

vec2 rectUv(vec2 xz, vec4 r) { return (xz - r.xy) / r.zw; }
float inside(vec2 uv, float m) { vec2 a = abs(uv - 0.5); return 1.0 - smoothstep(0.5 - m, 0.5, max(a.x, a.y)); }
vec4 terrainAt(vec2 xz) { return texture(uTerrain, rectUv(xz, uTerrRect)); }
vec4 paintAt(vec2 xz) {
  vec2 uv = rectUv(xz, uPaintRect);
  return mix(vec4(uPaintMean.x, uPaintMean.yz, 0.5), texture(uPaint, uv), inside(uv, 0.06));
}
vec4 dynAt(vec2 xz) {
  vec2 uv = rectUv(xz, uDynRect);
  return mix(vec4(0.3, 1.0, 0.0, 0.0), texture(uDyn, uv), inside(uv, 0.05));
}
// the cover at xz (coverBakeFrag); past its window none of it
vec4 coverAt(vec2 xz) { vec2 uv = rectUv(xz, uCoverRect); return texture(uCover, uv) * inside(uv, 0.03); }
// The shadows the tussocks throw over the cover (dyn.b: tuftsOver): single leaves' at the far end, drawn
// out along the sun, closing to one mass toward the foot. m: how far under their tops this point lies;
// frag: per pixel (a blade's root only wants the mass)
float tuftShade(vec2 xz, float m, bool frag) {
  if (!frag) return smoothstep(0.05, 0.6, m);
  vec2 s = normalize(uSunDir.xz + vec2(1e-5));
  float n = texture(uGrainT, vec2(dot(xz, vec2(-s.y, s.x)), dot(xz, s) * clamp(uSunDir.y * 0.22, 0.02, 0.14)) * 0.62).r;
  return smoothstep(0.0, 0.14, m - 0.62 * n * n);
}
// The light field (dyn.g) holds the shadows cast on the ground. A point h m above it meets the canopy
// (or the cloud, tree or dune crest) along the sun from a ground point h / tan(elevation) nearer the
// sun, so its shadow edge lies that much farther toward the sun: at a shade's edge the tips of the grass
// reach into the light while their roots stay in shade, and the shadows slant through the sward instead
// of lying on it like a decal. (Capped near the horizon, where the shift would run off to metres.)
vec2 shadeShift() { return uSunDir.xz / max(uSunDir.y, 0.1); }
float lightAt(vec2 xz, float h) { return dynAt(xz - shadeShift() * h).g; }
// The light on a leaf: as cloud takes the sun it is left the sky's, the same in and out of the trees' shade
float leafLight(float g) { return mix(g, 0.15, uWind.z); }
// What the sward does to the light it lets in, at a point t (0 root .. 1 tip) up a leaf in light lit:
// a low sun skims the tops, so the lower leaf sits in its neighbours' shade (uSheen.w); and a leaf
// between the eye and the sun glows with the light coming through it (uSheen.z), most at its tip. The
// leaves stand upright, so what counts is the sun's side as the eye sees it across the ground: looking
// down toward a low sun the whole sward rims with light (as backlit leaves do), not only the far field.
// The glow fills the shade; a leaf the sun already lights keeps its colour rather than bleaching
float grassLight(vec3 p, float t, float lit, float tone) {
  float low = 1.0 - smoothstep(0.08, 0.6, uSunDir.y);
  vec3 v = normalize(p - uCamPos);
  float back = max(dot(v, uSunDir), 0.0);
  float side = max(dot(normalize(v.xz + 1e-4), normalize(uSunDir.xz + 1e-4)), 0.0) * (1.0 - smoothstep(0.12, 0.7, uSunDir.y));
  float glow = (back * back + 0.7 * side * side) * t * uSheen.z * (1.0 - smoothstep(0.5, 0.9, tone));
  return (-(1.0 - t) * (1.0 - t) * uSheen.w * low + glow) * lit;
}
float baseTone(float paint, vec3 n, vec4 dyn) {
  float t = paint;
  // in cloud shadow only sky light remains: the sun-facing slope term mostly fades
  t += (dot(normalize(n), uSunDir) - 0.55) * uLight.x * mix(0.3, 1.0, dyn.g);
  t -= (1.0 - dyn.g) * uLight.y;
  return t;
}
// grow: 0 just cut .. 1 fully regrown; yz: the lean the mower left
// R: how long this plant takes to regrow (its species')
vec3 mowAt(vec2 xz, float R) {
  vec2 uv = rectUv(xz, uEditRect);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(1.0, 0.0, 0.0);
  vec4 m = texture(uMow, uv);
  float cut = clamp((m.a - uNow) / max(R, 1e-3), 0.0, 1.0);
  return vec3(smoothstep(0.0, 1.0, 1.0 - cut), m.rg);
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
float fogAt(vec3 wp) { return 1.0 - exp(-max(length(wp - uCamPos) - uLight2.w, 0.0) * uLight2.z); }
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
// Always 1. Under Direct3D (ANGLE on Windows) the shader compiler unrolls every loop of a fixed count
// and builds a whole copy of a function at every call, so a heavy read called in many places multiplies
// the program: the ground took 20 s to compile on a cold cache, its trench variant 41 s. The cover's
// repeated reads (the soft edge's nine taps, the trench's slope and march) therefore run in loops of
// n * uOne, which it can't unroll, so it builds each body once. Write new repeated heavy reads the same
// way: one call a pass (it builds both sides of a ?:), and where only some pixels need the loop, give it
// the condition as its count (cond ? n * uOne : 0) rather than an if around it, which made the trench
// program's ground draw twice as slow (cutAt, dipHit). scripts/compiles.mjs times every program cold.
uniform int uOne;
uniform vec4 uSnow;  // how much has fallen (0..1), frost on the blades, ground cover, winter
uniform vec4 uSnowK; // depth (m), tuft threshold, drift relief, shadow depth on the snow's ramp
uniform vec4 uSnowC; // a cleared path fills back in over (s of steady snowfall), the snow's ramp row, the snowfall's clock, a mown trench's depth (share of the snow; on the Dunes a raked groove's, m)
uniform vec4 uSand;  // the Dunes' sand: on, ripples, a raked groove's depth (m), drift (streams of sand on the move)
uniform vec4 uSandK; // the threshold a tussock shows at (coverAt.r), how deep it stands in the sand (m), slope light, shadow depth on the ramp
uniform vec4 uSandW; // the weather's sun (1 clear .. low in dust), base tone, the streams' clock (m along the wind), -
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
  const float o = 0.04;
  float c = 0.0;
  for (int i = 0; i < 9 * uOne; i++) {
    vec2 d = vec2(float(i % 3 - 1), float(i / 3 - 1));
    c += (2.0 - abs(d.x)) * (2.0 - abs(d.y)) * sandRaked(xz + d * o); // 4 the middle, 2 the sides, 1 the corners
  }
  return c / 16.0;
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
float coverCleared = 0.0;
float coverDip = 0.0;
// how far the tussock at xz stands over the cover (0 none .. 1 its middle). q: the cover there
// (coverAt.r); h: a plant's hash (0.5 for none), which frays the rim
float standing(float q, float h) {
  float T = uSand.x > 0.0 ? uSandK.x : uSnowK.y;
  return smoothstep(T - 0.04, T + 0.26, q + 0.14 * (h - 0.5));
}
// the snow lying at xz with no plant in it (m): the blanket the ground shows. lie: the drifts there
// (paint alpha); h: a plant's hash (0.5 for none). It lies shallow where a tussock stands; it fills the
// drifts first and the hollows last.
float snowBlanketOver(float st, float lie, float h) {
  float full = mix(1.0, uSnowW.y, st) * (0.85 + 0.3 * h);
  float prog = smoothstep(0.0, 1.0, clamp((uSnow.x - 0.12 - 0.3 * (1.0 - lie)) / 0.58, 0.0, 1.0));
  return uSnowK.x * full * prog;
}
float snowBlanket(vec2 xz, float lie, float h) { return snowBlanketOver(standing(coverAt(xz).r, h), lie, h); }
float snowDepth(vec2 xz, vec2 at, float lie, float h) {
  float st = standing(coverAt(xz).r, h);
  float b = snowBlanketOver(st, lie, h);
  coverCleared = snowCleared(at); // one read: a vertex shader runs this for every point of every blade
  coverDip = uSnowC.w * b * smoothstep(0.0, 1.0, coverCleared); // a mown path is a share of the snow deep
  // between the tussocks the grass lies pressed under the snow: only a sprig here and there comes through
  if (st <= 0.0 && h < 0.965) b += 0.6 * smoothstep(0.3, 0.9, uSnow.x);
  return b * (1.0 - coverCleared);
}
// the snow's tone on its own ramp: lit by the land's slope, tipped by the drifts' relief (so they
// model softly in the low sun), and the shade of clouds, trees and mountains and of the tussocks on it,
// where only the sky's light is left. (Not the painted tone: its comb streaks read as fingerprint swirls
// on bare snow.) How deep it lies shows (uSnowW.z: 0 patchy .. 1 deep): a deep blanket smooths the land's
// own bumps away and its drifts stand out more; thin, the land's shape shows through. frag (the ground,
// per pixel): the caller has smoothed n already (so a mown path's walls keep their tilt), and what a
// blade's root doesn't need is added: the wind's ripples in patches over the drifts, the crust's fine
// speckle, and the shade at a tussock's foot.
float snowTone(vec2 xz, vec3 n, vec4 dyn, vec4 pf, bool frag) {
  vec4 cv = coverAt(xz);
  vec3 nl = frag ? normalize(n) : normalize(mix(normalize(n), vec3(0.0, 1.0, 0.0), 0.65 * uSnowW.z));
  vec2 g = cv.ba * uSnowK.z * (0.6 + 0.8 * uSnowW.z);
  float lit = dyn.g * (1.0 - (0.2 + 0.7 * uSnowW.x) * tuftShade(xz, dyn.b, frag)), t = 0.85 - 0.2 * (1.0 - uSnowW.x);
  if (frag) {
    vec2 wd = uWindDir, wp = vec2(-wd.y, wd.x);
    float slow = texture(uGrainT, xz * 0.043).a;
    vec4 rp = texture(uRip, vec2(dot(xz, wd) + slow * 1.1, dot(xz, wp)) / 11.0);
    float k = smoothstep(0.35, 0.8, slow) * (1.0 - smoothstep(0.1, 0.5, cv.g - uSnowK.y + 0.3));
    vec2 rs = rp.rg * 2.0 - 1.0;
    g += (wd * rs.x + wp * rs.y) * 0.16 * k;
    t += (rp.b - 0.5) * 0.02 * k + (texture(uRip, xz * 0.9).a - 0.5) * 0.05;
    t -= 0.07 * smoothstep(uSnowK.y - 0.3, uSnowK.y + 0.1, cv.g);
  }
  vec3 ns = normalize(nl + vec3(-g.x, 0.0, -g.y));
  // how much sun falls here, 1 on level snow: a slope turned from it goes the same way down to the
  // shade's blue as a shadow does, the sooner the lower it stands, and a slope turned to it a little
  // lighter. Under cloud this fades and the snow sits lower and even, a soft pale blue (so the flakes, at
  // the ramp's light, read against it)
  float slope = dot(ns, uSunDir) - uSunDir.y;
  float x = slope / max(uSunDir.y, 0.2) * uSnowW.x;
  float e = lit * (x > -0.6 ? 1.0 + x : 0.4 * exp((x + 0.6) / 0.4)); // (easing into the shade, not cut off at it)
  t += slope * 0.25 * (1.0 - lit) * uSnowW.x;
  return t + uSnowK.w * (e < 1.0 ? e - 1.0 : 0.4 * (1.0 - exp(1.5 - 1.5 * e)));
}
// ---- sand (P.sand: the Dunes) ----
// The sand is the Dunes' ground cover, on the snow's row of the ramp (uSnowC.y). A raked trail fills
// back in by the same mechanism as a path through snow (snowCleared), on the wind's clock.
// how far a mown path's floor lies below the snow around it, or a raked groove's below the sand (m):
// where it was just cleared, a share (uSnowC.w) of the snow lying there, or uSnowC.w m in the sand;
// shallowing as it fills back in, its walls sloping over the soft edge (the ground's; a plant stands
// on coverDip). snowDipOf: the same from xz's clearedSoft, already read.
float snowDipOf(float cs, vec2 xz) {
  float c = smoothstep(0.0, 1.0, cs);
  return uSand.x > 0.0 ? uSnowC.w * c : uSnowC.w * c * snowBlanket(xz, paintAt(xz).a, 0.5);
}
float snowDip(vec2 xz) { return snowDipOf(clearedSoft(xz), xz); }
// For a pixel near a mown path or a raked groove (atCut): how cleared it is (clearedSoft) and the slope
// of the floor there, read E m to either side (snowDip), as (cleared, slope x, slope z); elsewhere 0.
// One loop of five reads, so the Direct3D compiler builds the read once, and its count is 0 where the
// pixel isn't near one, which costs it nothing (an if around a loop of these reads made the trench
// program's ground draw twice as slow).
vec3 cutAt(vec2 xz, float E, bool atCut) {
  float c = 0.0;
  vec2 g = vec2(0.0);
  for (int i = 0; i < (atCut ? 5 * uOne : 0); i++) {
    float sg = (i & 1) == 1 ? 1.0 : -1.0; // 1 +x, 2 -x, 3 +z, 4 -z
    vec2 p = i == 0 ? xz : xz + (i < 3 ? vec2(E * sg, 0.0) : vec2(0.0, E * sg));
    float cs = clearedSoft(p);
    if (i == 0) { c = cs; continue; }
    float d = sg * snowDipOf(cs, p);
    if (i < 3) g.x += d; else g.y += d;
  }
  return vec3(c, g / (2.0 * E));
}
// how deep the sand lies over a plant at xz (m): in a tussock (coverAt) it stands uSandK.y deep (marram
// grows up through the sand that buries it: deeper as the wind heaps it over them), deeper toward the
// rim, so each stands as a mound of leaves; everywhere else the sand buries it
float sandDepth(vec2 xz, vec2 at, float h) {
  coverCleared = uSnowC.w > 0.0 ? snowCleared(at) : 0.0; // raked here: it stands on the groove's floor
  coverDip = uSnowC.w * smoothstep(0.0, 1.0, coverCleared);
  float st = standing(coverAt(xz).r, h);
  return st <= 0.0 ? 1.5 : mix(0.7, uSandK.y, sqrt(st));
}
// The sand's tone on its own ramp: lit by the land's slope (the cover's own, so a crest stays crisp), so
// a slip face turned from the sun sits low in the umber, and down the ramp in shadow, the tussocks' too.
// Soft painted masses laid along the wind. frag (the ground, per pixel) adds what a blade's root doesn't
// need: a raked groove, whose walls tip the light; the wind's ripples (uRip), running across it over the
// open slopes, each lit on the side it turns to the sun, so they stand out most when it is low; the slip
// faces' fine runnels, where sand has slid; the grains' speckle; and the shade at a tussock's foot.
// Streams of sand on the move lighten the windward slopes and the crests.
float sandTone(vec2 xz, vec4 dyn, bool frag) {
  vec2 wd = uWindDir, wp = vec2(-wd.y, wd.x);
  float a = dot(xz, wd), b = dot(xz, wp);
  vec4 cv = coverAt(xz);
  vec2 g = cv.ba;
  // the groove: the sand lies uSnowC.w m lower where the rake has just been (snowDip, the ground traces
  // into it), its walls tipping the light; read smoothly, so its edge curves rather than steps
  bool atCut = frag && uSnowC.w > 0.0 && nearCleared(xz);
  vec3 cg = cutAt(xz, 0.06, atCut);
  float c = cg.x;
  if (atCut) g -= vec2(cg.y, cg.z) * 0.45; // half the wall's tilt: the sand's slope light is strong, and a full turn reads as a hard dark band
  float sun = uSandW.x;
  float lit = dyn.g * (1.0 - (0.2 + 0.7 * sun) * tuftShade(xz, dyn.b, frag));
  float t = uSandW.y + (texture(uGrainT, vec2(a, b * 1.9) * 0.0115).a - 0.5) * 0.09;
  t -= 0.04 * c; // freshly raked sand is a touch darker
  if (frag) {
    float slow = texture(uGrainT, xz * 0.031 + 0.4).a, steep = dot(g, -wd); // (steep: how far it falls away downwind)
    vec4 rp = texture(uRip, vec2(a + slow * 1.3, b) / 5.6);
    float k = uSand.y * (1.0 - c) * (1.0 - smoothstep(0.2, 0.42, steep)) * mix(0.35, 1.0, smoothstep(0.25, 0.7, slow));
    k *= 1.0 - smoothstep(0.0, 0.4, cv.g - uSandK.x + 0.25);
    vec2 rs = rp.rg * 2.0 - 1.0;
    g += (wd * rs.x + wp * rs.y) * 0.26 * k;
    t += (rp.b - 0.5) * 0.045 * k;
    t += (texture(uGrainT, vec2(b * 0.7, a * 0.1)).r - 0.5) * 0.1 * smoothstep(0.22, 0.45, steep);
    t += (texture(uRip, xz * 0.9).a - 0.5) * 0.11;
    t -= 0.1 * (1.0 - c) * smoothstep(uSandK.x - 0.3, uSandK.x + 0.15, cv.g);
  }
  vec3 ns = normalize(vec3(-g.x, 1.0, -g.y));
  t += (dot(ns, uSunDir) - uSunDir.y) * uSandK.z * mix(0.3, 1.0, lit) * sun;
  if (uSand.w > 0.0) {
    float m = sfbm(vec2((a - uSandW.z) * 0.3, b * 1.6) + 51.0);
    float st = smoothstep(0.5, 0.78, m) * smoothstep(-0.1, 0.25, 0.1 + dot(cv.ba, wd));
    t += st * uSand.w * 0.06;
  }
  return t - (1.0 - lit) * uSandK.w;
}
// the map's ground cover, snow or sand
// how much of the wind's and the cursor's sway a plant H m tall keeps with sd m of it buried: the cover
// holds its lower part, so it sways less the deeper it stands (1 in the open; hold: uPushK.z)
float swayKept(float sd, float H, float hold) { return 1.0 - hold * clamp(sd / H, 0.0, 1.0); }
float coverDepth(vec2 xz, vec2 at, float lie, float h) { return uSand.x > 0.0 ? sandDepth(xz, at, h) : snowDepth(xz, at, lie, h); }
float coverTone(vec2 xz, vec3 n, vec4 dyn, vec4 pf) { return uSand.x > 0.0 ? sandTone(xz, dyn, false) : snowTone(xz, n, dyn, pf, false); }
// ---- the Marsh's water (P.marsh) ----
// The water itself is drawn after the scene (waterFrag); here the land knows where it stands.
uniform vec4 uMarsh; // on, the water's level (m), the pools' lowest level (after rain), -
uniform vec4 uOasisK; // the Dunes' oasis: how much the grass by its water turns lush, the lush row, the damp line (m: the sand under it is still wet from the water that stood there), how wet the rain has left the sand
uniform vec4 uRain;  // the Marsh's rain: how wet everything is, drops glinting on the grass, rain (drops on the water), mist
uniform vec3 uBed;   // the silt under the water, at this hour
// whether a clump standing at land height h is inside the pools that never dry (below their lowest
// level): bare silt there. The land is flat, so a few centimetres are metres of shore: the grass thins
// out over a band from 6 cm above that level to 3 cm below it (each clump by its hash), so the
// shoreline is ragged rather than a contour line, and a few clumps stand out into the shallows.
bool inPool(float h, float hash) { return uMarsh.x > 0.0 && h < uMarsh.z - 0.03 + 0.09 * hash; }
// the mower's grow (mowAt) for a plant: in snow, what a stroke cut regrows only as the snow fills back
// over it, so the path holds its stubble and nothing comes back tall and bare while it lies open
vec3 mowHeld(vec2 xz, float R) {
  vec3 m = mowAt(xz, R);
  if (uSnow.x > 0.0 && uSand.x <= 0.0) m.x *= 1.0 - snowCleared(xz);
  return m;
}
`

// ---- a leaf up close -------------------------------------------------------------------------------
// The grass is drawn after a photo: an overgrown station in a wood, in afternoon sun. What makes its grass
// is the light in the sward. The tips and the arched backs of the long leaves stand in full sun, their
// neighbours lie in their shadows, and within a hand's depth it goes dark; so every leaf is a mix of light
// and shade, not one colour. The vertex shaders say where a point of a leaf lies in that light (here);
// toneFrag draws it per pixel.
const LEAF = /* glsl */ `
out float vTone;     // its place on the ramp, lit by all the sun that reaches the sward here
out float vFog;
out vec2 vRows;      // ramp rows: the species', and the one it mixes toward (withering). (The same all over a leaf, but not "flat": see main.js, firstCorner)
out float vMix;
out float vSnow;     // how much of it is snow (mixed toward the snow's ramp)
out float vSnowTone; // the snow's tone there
out vec4 vShade;     // its neighbours' shadows: its place on their pattern (xy), the share of the sun that gets this deep, how far a shadow drops the tone
out vec2 vOn;        // its place on the leaf: across (-1..1), along (0 root .. 1 tip)
out vec3 vLook;      // how far the leaf's two halves differ in the light, its own colour (-1 cool .. 1 warm), its midrib
uniform vec4 uLeaf;  // how far a neighbour's shadow drops the tone (share of a tree's), how dense the sward is (1/m), how much a leaf's face to the light counts, how far the leaves differ in colour
uniform float uPx;   // a pixel's width 1 m from the eye (m)
void noLeaf() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vTone = 0.0; vFog = 0.0; vRows = vec2(0.0); vMix = 0.0; vSnow = 0.0; vSnowTone = 0.0;
  vShade = vec4(0.0); vOn = vec2(0.0); vLook = vec3(0.0);
}
// The shadows the leaves throw on each other: a pattern of slips of light laid across the sun's rays (so
// every point on one ray has the same place on it, and a shadow runs on from leaf to leaf), thinning with
// the depth the ray has come through. deep: how far p lies under the sward's top (m); lit: the light there
void shadeLeaf(vec3 p, float deep, float lit) {
  vec3 a = normalize(vec3(-uSunDir.z, 0.0, uSunDir.x) + vec3(1e-5, 0.0, 0.0)), b = cross(uSunDir, a);
  vShade = vec4(vec2(dot(p, a), dot(p, b)) * 0.77, exp(-deep * uLeaf.y / max(uSunDir.y, 0.5)), lit * uLight.y * uLeaf.x);
}
// How a leaf lies to the light. S across it, T along it. Its face to the sun is bright; seen from behind
// against the sun it glows, warmer, with the light through it; what light the sky gives falls on what faces
// up. own: its own hash; fold: how far its halves are folded up along the midrib. Sets vLook, returns the tone it adds
float faceLight(vec3 p, vec3 S, vec3 T, float lit, float own, float fold, float rib) {
  vec3 n = normalize(cross(S, T));
  float d = dot(n, uSunDir), toEye = smoothstep(-0.25, 0.25, dot(n, normalize(uCamPos - p)));
  float seen = d > 0.0 ? toEye : 1.0 - toEye; // 1 its sunny face to the eye .. 0 its far one (turning edge-on it goes from one to the other smoothly)
  float sun = abs(d) * mix(0.24, 0.34, seen) - 0.12;
  float sky = 0.4 * abs(n.y) - 0.16;
  vLook = vec3(fold * dot(S, uSunDir) * (0.35 + 0.65 * lit), (own - 0.5) * 2.0 * uLeaf.w + (lit - 0.45) * 0.8 + abs(d) * (1.0 - seen) * lit * 0.5, rib);
  return mix(sky, sun, lit) * uLeaf.z;
}
// Leaves too thin for the screen (k: 1 wide enough .. 0) take on their neighbours' mean: their shadows,
// folds and own colours even out, as the eye blends them far off. Drawn in full they glitter as they move
void evenOut(float k, inout float tone) {
  tone -= (1.0 - k) * vShade.w * (1.0 - vShade.z);
  vShade.w *= k;
  vLook *= k;
}
`

// ---- blades ------------------------------------------------------------------------------
// position.x: -1..1 across the blade, position.y: 0 root .. 1 tip
export const bladeVert = NOISE + FIELDS + LEAF + /* glsl */ `
in vec4 aRoot; // root xz on the tile, fan (outward from the clump centre) xz
in vec4 aSeed; // height, width, yaw, tone
in vec4 aClump; // clump centre xz on the tile, this blade's place in the clump's order (0..1), clump hash
uniform float uTime;
uniform vec4 uBlade;  // height, width, fan, taper
uniform vec4 uBlade2; // how far a leaning leaf arches, heightVar, tufts (how uneven the sward stands), facing
uniform vec4 uPushK;  // strength, per-blade variety, how firmly snow or sand holds what stands in it (hold), how tall the tussocks there stand (x the sward; 0 on the other maps)
uniform vec4 uShade;  // deep-blade amount, skew, near shade, near distance
uniform vec4 uTile;   // wrap centre xz, tile size, LOD mode (0 near, 1 far)
uniform vec2 uBladeK; // width, height multipliers (the far blades are wider)
uniform vec4 uUnder;  // the undergrowth: the share of low broad leaves where it is thickest, a leaf's length (m), how high it stands (m), straw (share of the blades gone dry)

void main() {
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
  if (vis <= 0.001) { noLeaf(); return; }

  // the plant this blade belongs to (its clump), and how far it has grown. A tuft grows leaf by leaf:
  // the first leaves of the main shoot one at a time (10-45% of its grow time), then the tillers
  // around it (45-75%), each lengthening out of its sheath over a fifth of the grow time.
  vec2 cpos = r - (aRoot.xy - aClump.xy);
  Plant pl = plantAt(cpos);
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s2 = spRow(pl.id, 2), s3 = spRow(pl.id, 3);
  // a runner (clover) grows no blades: near the camera its trefoils stand there instead (trefoilVert);
  // in the far ring, inside the blur, low blades in its colour stand in for the leaves
  float runner = abs(spRow(pl.id, 4).z - 3.0) < 0.5 ? 1.0 : 0.0;
  if (runner > 0.5 && uTile.w < 0.5) { noLeaf(); return; }
  float g = pl.age / s1.x;
  float j = aClump.z;
  float st = j < 0.4 ? 0.02 + j * 0.825 : 0.45 + (j - 0.4) * 0.4167;
  float lf = smoothstep(st, st + 0.2, g);
  if (lf <= 0.001) { noLeaf(); return; }
  float sink = 1.0 - mix(0.55, 1.0, pl.cut) * pl.wither; // an old plant's stubble sinks away
  // what stands in snow or sand grows as tussocks: taller, dense and dark within, their leaves all long,
  // broader and stiffer
  bool tussock = uPushK.w > 0.0;
  // the sward stands uneven: mounds and hollows about a metre across
  float tuft = 1.0 + (s3.z + uBlade2.z * (tussock ? 0.3 : 1.0)) * (vnoise(cpos * 1.1) - 0.5) * 2.0;

  vec4 ter = terrainAt(r);
  // on the Marsh nothing grows in the pools that never dry (the clump goes as one)
  if (uMarsh.x > 0.0 && inPool(terrainAt(cpos).x, aClump.w)) { noLeaf(); return; }
  vec4 dyn = dynAt(r);
  vec3 mw = mowHeld(r, s1.x * (1.0 - s1.y));
  float grow = mw.x * (1.0 - pl.cut); // sowing cuts the old plant to stubble first

  // Most leaves make a short turf; a few in each tuft grow long and stand over it. The mower cuts at one
  // height whatever grows there, so what it leaves is even.
  float hf = mix(uMowP.x / s0.x, 1.0, grow);
  float hv = tussock ? 1.1 + (aSeed.x - 0.5) * 1.2 * uBlade2.y * s3.x * mix(0.3, 1.0, grow)
    : max(1.0 + (pow(aSeed.x, 1.6) - 0.36) * 2.0 * uBlade2.y * s3.x * mix(0.3, 1.0, grow), 0.25);
  float sward = uBlade.x * s0.x * hf * uBladeK.y * mix(1.0, tuft, grow) * (tussock ? uPushK.w : 1.0);
  float H = sward * hv * vis * lf * sink;
  // along the water's edge the sward comes down to the bank blade by blade, shorter and thinner, instead
  // of ending in a wall
  if (uMarsh.x > 0.0) {
    float bank = smoothstep(-0.01, 0.015, ter.x - (uMarsh.z - 0.03 + 0.09 * aClump.w));
    if (bank < fract(aSeed.y * 7.13 + aSeed.x * 3.71) * 0.6) { noLeaf(); return; }
    H *= mix(0.5, 1.0, bank);
  }
  // snow lies sd m deep over this clump: the blade stands in it (its surface hides what is under it),
  // and a blade wholly under it is not drawn
  vec4 pf = paintAt(r);
  float sd = 0.0;
  if (uSnow.x > 0.0) {
    sd = coverDepth(cpos, r, pf.a, aClump.w);
    if (uSand.x > 0.0 && pl.age < 1e5) sd = min(sd, 0.03); // what is sown on the sand grows there
    if (H < sd) { noLeaf(); return; }
  }
  // the undergrowth: in patches, and here and there between the tufts, some of the field's own leaves are
  // low broad ones (as clover's and ivy's), each on a thin stalk; none stand in water or at its edge
  bool leaf = false;
  if (uUnder.x > 0.0 && uTile.w < 0.5 && pl.age > 1e5) {
    float share = uUnder.x * mix(0.15, 1.0, smoothstep(0.36, 0.56, vnoise(cpos * 0.8 + 31.0)));
    if (uMarsh.x > 0.0) share *= smoothstep(0.02, 0.12, ter.x - uMarsh.y);
    leaf = fract(aSeed.y * 9.7 + aSeed.w * 3.3) < share;
  }

  vec2 cd = camDirXZ(r);
  vec2 own = vec2(cos(aSeed.z * 6.2831853), sin(aSeed.z * 6.2831853)); // a way of its own
  float camDist = length(vec3(r.x, ter.x, r.y) - uCamPos);
  // wind (steady + gust + flutter) and the cursor's push. Each blade gives a little more or less and lags
  // or leads a touch (from the push's rate of change), so the parting isn't a perfect ring and the
  // spring-back ripples rather than moves as one
  float flutter = sin(uTime * 2.6 + dot(r, uWindDir) * 1.6 + aClump.w * 6.2831853 + (aSeed.w - 0.5) * 1.6); // (a tuft's blades nearly together)
  float kept = sd > 0.0 ? swayKept(sd, H, uPushK.z) : 1.0; // held by the snow or sand it stands in
  vec4 ps = pushAt(r);
  float give = 1.0 + (fract(aSeed.w * 5.31 + aSeed.x * 2.93) - 0.5) * uPushK.y;
  float lag = (fract(aSeed.z * 9.13 + aSeed.y * 4.71) - 0.5) * 0.06 * uPushK.y;
  vec2 lead = ps.zw * lag;
  float ll = length(lead);
  if (ll > 0.25) lead *= 0.25 / ll;
  vec2 sway = (uWindDir * uWind.x * s1.w * (0.2 + 0.9 * dyn.r + uWind.y * flutter) + (ps.xy - lead) * give * uPushK.x) * kept;

  float t = position.y;
  vec3 p = vec3(r.x, ter.x, r.y), S, T; // the point; across the leaf, and along it
  float above, w, rib, wide = uBlade.y * s0.y * (0.65 + 0.7 * aSeed.y) * (tussock ? 1.5 : 1.0); // (wide: how broad the leaf is at its broadest)
  vec2 swayed; // how far the wind and the cursor have moved this point
  if (leaf) {
    float u = max(t - 0.2, 0.0) / 0.8; // the first row is its stalk's foot, the rest the leaf
    float sz = uUnder.y * uBladeK.x * (0.65 + 0.7 * aSeed.y) * mix(0.55, 1.0, grow) * mix(0.5, 1.0, vis) * lf * sink * inversesqrt(keep);
    float hl = uUnder.z * (0.35 + 0.9 * aSeed.x) * mix(0.5, 1.0, grow) * lf * sink * tuft;
    // it reaches out from its stalk with its face to the sky, tipped its own way, its end hanging a little
    float tilt = 0.55 - 0.75 * fract(aSeed.w * 7.7) + 0.12 * flutter * uWind.x - 0.9 * u;
    vec3 o = vec3(own.x, 0.0, own.y);
    T = o * cos(tilt) + vec3(0.0, sin(tilt), 0.0);
    S = normalize(vec3(-own.y, (fract(aSeed.y * 5.3 + aSeed.x) - 0.5) * 0.7, own.x));
    if (t > 0.1) p += vec3(0.0, hl, 0.0) + (o * cos(tilt * 0.6) + vec3(0.0, sin(tilt * 0.6), 0.0)) * sz * u;
    swayed = sway * hl * step(0.1, t);
    p.xz += swayed;
    above = p.y - ter.x;
    wide = sz * 0.72;
    w = t < 0.1 ? 0.0 : sz * 0.72 * (u < 0.01 ? 0.3 : u < 0.3 ? 0.92 : u < 0.6 ? 1.0 : 0.78);
    rib = 0.07;
  } else {
    // how it leans at rest: outward from its clump's centre and a little its own way, the long leaves
    // most, along the comb a touch, and as the mower left it; a young plant stands upright and fans out as
    // it fills in
    float fanG = smoothstep(0.3, 0.8, g);
    vec2 rest = (aRoot.zw * (0.45 + aSeed.x) + own * 0.7) * uBlade.z * s0.z * fanG + pf.gb * uCombAmt * (0.75 + 0.5 * aSeed.y) * s0.z;
    rest += aRoot.zw * (s0.w + 0.7 * pl.wither) + mw.yz * (1.0 - grow);
    vec2 lean = rest + sway;
    float l = length(lean);
    if (l > 1.25) { lean *= 1.25 / l; l = 1.25; }
    vec2 ld = l > 1e-3 ? lean / l : own;
    // It bends in an arc that keeps its length, its tip turned a radians over: a leaf that leans far
    // hangs its tip. In snow or sand it bends from where it comes out of it (u: along its free part above
    // the surface, hfree long), not from its buried root: the surface holds it upright below that
    float hfree = H - sd;
    float u = sd > 0.0 ? clamp((H * t - sd) / hfree, 0.0, 1.0) : t;
    float a = max(uBlade2.x * l * (tussock ? 0.7 : 1.0), 0.01), au = a * u;
    p.xz += ld * hfree * (1.0 - cos(au)) / a;
    swayed = sway * hfree * a / max(l, 0.01) * 0.5 * u * u;
    float rise = hfree * sin(au) / a;
    if (sd > 0.0) rise = u > 0.0 ? sd + rise : H * t;
    p.y += rise;
    above = rise - sd; // how far this point of the blade stands above the snow
    p.y -= sd + coverDip; // (in a mown path, on its floor)
    T = vec3(ld.x * sin(au), cos(au), ld.y * sin(au));
    // it bends across its flat face, so that lies across its lean; turned part of the way to the eye, so a
    // blade shows some of its width from any side
    vec2 rl = rest + own * 0.02, cs = vec2(-cd.y, cd.x);
    vec2 sd2 = normalize(vec2(-rl.y, rl.x));
    vec2 al = sd2 * dot(sd2, cs);
    vec2 side = normalize(mix(al, cs, uBlade2.w) + 1e-4);
    S = vec3(side.x, 0.0, side.y);
    w = wide * uBladeK.x * pow(1.0 - t, uBlade.w * s3.y) * mix(0.7, 1.0, hf) * mix(0.4, 1.0, vis) * inversesqrt(keep) * mix(0.45, 1.0, lf);
    // never finer than the screen can draw (a tip under a pixel wide breaks up into dots)
    w = max(w, 1.3 * uPx * camDist * step(t, 0.95));
    rib = 0.025;
  }
  p += S * position.x * w * 0.5;

  // the light where this point of the blade stands (lightAt): read per point, so a shadow's edge
  // crosses the blades at their own heights
  dyn.g = leafLight(lightAt(p.xz, max(p.y - ter.x, 0.0)));
  // how far it lies under the sward's top, and the light its neighbours leave it there (a sward is densest
  // low down, so it goes dark sooner in what a mower leaves)
  float topH = max(0.8 * sward - sd, 0.02);
  // (the leaves that throw these shadows sway with it, so they stay on it)
  float deep = max(topH - max(above, 0.0), 0.0);
  shadeLeaf(p - vec3(swayed.x, 0.0, swayed.y), deep * (tussock ? 2.5 : 1.0) / mix(0.2, 1.0, hf), dyn.g);
  float fine = clamp(wide / (4.0 * uPx * camDist), 0.45, 1.0);
  // tone: one value per blade from its root, then a base-to-tip gradient
  float tone = baseTone(pf.r, ter.yzw, dyn) + (aSeed.w - 0.5) * uLight2.y * fine;
  // (a cut blade shows its pale inside; the low leaves are the old ones from under the sward, darker)
  tone += (1.0 - grow) * (leaf ? -0.2 : uMowP.z) + dot(mw.yz, cd) * uMowP.w;
  float sun = mix(0.2, 1.0, dyn.g); // sheen, tip light and gust glints need direct sun
  tone += sheenAt(pf, dyn, cd) * (0.35 + 0.65 * t) * sun * s1.z;
  tone += (1.0 - lf) * 0.05; // a leaf still coming out of its sheath is paler
  tone -= uShade.x * pow(fract(aSeed.w * 7.13 + aSeed.y * 3.71 + aSeed.x * 1.37), uShade.y);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
  float rl = rayLift(vec3(r.x, ter.x, r.y), dyn);
  tone += brushRing(r) * 0.22 + rl;
  float dk = deep / topH;
  tone += (leaf ? 0.5 : t) * (uLight.z * mix(0.5, 1.0, dyn.g) + dyn.r * uLight2.x * sun) - dk * dk * uLight.w * s3.w;
  tone += faceLight(p, S, T, dyn.g, fract(aSeed.w * 17.3 + aSeed.y * 11.9), leaf ? 0.12 : 0.075, rib) * fine;
  if (tussock) tone += dyn.a * mix(0.2, 0.55, dyn.g) * mix(0.3, 1.0, grow); // each stands as one dome of leaves in the light (domeAt)
  evenOut(fine, tone);
  vTone = tone + grassLight(p, t, dyn.g, tone);
  vOn = vec2(position.x, t);
  vRows = vec2(s2.x, uWitherRow);
  vMix = pl.wither * mix(0.85, 0.4, pl.cut);
  // here and there a blade has gone dry
  if (!leaf && vMix < 0.01 && fract(aSeed.z * 23.1 + aSeed.x * 7.9) < uUnder.w) vMix = 0.35 + 0.5 * t;
  // by the oasis's water the dune grass turns lush (toward the summer meadow's own green)
  else if (uOasisK.x > 0.0 && vMix < 0.01) {
    vRows.y = uOasisK.y;
    vMix = uOasisK.x * (1.0 - smoothstep(0.35, 1.6, ter.x - uMarsh.y));
  }
  if (uMarsh.x > 0.0) {
    // wet grass: rain deepens it, lower on the ramp (more so low down, where the water runs and
    // gathers). (Drops glinting on it are drawn over the scene: waterFrag's dropGlints.)
    vTone -= uRain.x * (0.08 + 0.1 * (1.0 - t));
  }
  vSnow = 0.0;
  vSnowTone = 0.0;
  if (uSnow.x > 0.0) {
    // the blade melts into the snow where it stands in it, and holds a little on its upper part
    float line = sd > 0.0 ? (1.0 - smoothstep(0.0, 0.04 + 0.12 * sd, above)) * (1.0 - coverCleared) : 0.0;
    vSnow = max(line, uSnow.y * (0.25 + 0.6 * t) * (0.5 + 0.5 * pf.a));
    vSnowTone = coverTone(r, ter.yzw, dyn, pf) + t * 0.03 - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist)) + rl;
  }

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  vec4 vp = viewMatrix * wp;
  gl_Position = projectionMatrix * vp;
}
`

// ---- seed stalks: a tuft left to grow sends a few up (75-100% of its grow time) -------------------------
// One card per clump, standing over the leaves: a thin stem, then the head. The stem rises first
// (75-86%) with the head still inside it; the head pushes out (84-93%), then ripens from green to
// its own colour and nods (92-100%). After a cut the plant starts again from its regrow stage, so
// stalks only come back once it has grown that far again.
// position.x: -1..1 across, position.y: 0 root .. 1 tip; the head is the part above HEAD0.
export const stalkVert = NOISE + FIELDS + LEAF + /* glsl */ `
in vec4 aClump; // clump centre xz on the tile, clump hash, -
uniform float uTime;
uniform vec4 uBlade, uBlade2, uPushK, uShade, uTile;
out vec2 vHead; // the head's kind (0: none out yet), its own number (0..63)
const float HEAD0 = 0.66; // (the geometry's own: its rows from here up are the head's)
// half-width of a head (m) at u (0 its base .. 1 its tip): the reach of its spikelets, which stalkFrag draws
float headW(float kind, float u) {
  if (kind < 1.5) return smoothstep(-0.02, 0.08, u) * mix(1.0, 0.55, u) * 0.014;       // spike: slim, a little narrower up
  if (kind < 2.5) return sin(3.14159 * pow(u * 0.96 + 0.02, 0.55)) * 0.034;            // open panicle: broadest low down
  if (kind < 3.5) return smoothstep(-0.02, 0.16, u) * smoothstep(1.04, 0.8, u) * 0.014; // foxtail: a soft cylinder
  return pow(1.0 - u * 0.97, 0.6) * smoothstep(-0.02, 0.28, u) * 0.044;                // plume: full low, fine at the tip
}
void main() {
  vHead = vec2(0.0);
  vec2 r = uTile.xy + mod(aClump.xy - uTile.xy + 0.5 * uTile.z, uTile.z) - 0.5 * uTile.z;
  float rnd = fract(aClump.z * 13.7 + 0.31);
  float vis = smoothstep(rnd * 0.7, rnd * 0.7 + 0.3, nearZone(r));
  float keep = keepAt(r);
  vis *= 1.0 - smoothstep(keep - 0.1, keep, fract(aClump.z * 31.7 + 0.53) * 0.92);
  if (vis <= 0.001) { noLeaf(); return; }
  Plant pl = plantAt(r);
  vec4 s2 = spRow(pl.id, 2), s4 = spRow(pl.id, 4);
  // clover (a runner) draws its own flowers with its leaves (trefoilVert)
  if (aClump.z >= s2.y || abs(s4.z - 3.0) < 0.5) { noLeaf(); return; }
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s3 = spRow(pl.id, 3);
  vec3 mw = mowHeld(r, s1.x * (1.0 - s1.y));
  float e = min(pl.age / s1.x, s1.y + (1.0 - s1.y) * mw.x);
  float stem = smoothstep(0.75, 0.86, e) * (1.0 - pl.wither) * (1.0 - pl.cut);
  if (stem < 0.002) { noLeaf(); return; }
  float head = smoothstep(0.84, 0.93, e), ripe = smoothstep(0.92, 1.0, e);
  float h2 = fract(aClump.z * 17.31 + 0.7);

  vec4 ter = terrainAt(r);
  if (inPool(ter.x, 0.5)) { noLeaf(); return; } // (none in the water)
  vec4 dyn = dynAt(r);
  vec4 pf = paintAt(r);
  float H = uBlade.x * s0.x * s4.x * (0.88 + 0.24 * h2) * stem * mix(0.6, 1.0, vis);
  float sd = uSnow.x > 0.0 ? coverDepth(r, r, pf.a, aClump.z) : 0.0;
  if (H < sd) { noLeaf(); return; }

  vec2 cd = camDirXZ(r);
  float yaw = atan(cd.y, cd.x) + (h2 - 0.5) * 0.6;
  vec2 side = vec2(-sin(yaw), cos(yaw));

  // a stalk is whippier than a leaf at the top: wind and the cursor move its head, and a ripe head
  // nods (away from the wind's side a little, and each its own way)
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 3.1 + along * 1.6 + h2 * 6.2831853);
  vec2 nodDir = normalize(uWindDir * 0.6 + vec2(cos(h2 * 40.0), sin(h2 * 40.0)) + vec2(1e-4));
  vec2 lean = pf.gb * uCombAmt * 0.35 * s0.z + nodDir * s4.y * ripe;
  float kept = sd > 0.0 ? swayKept(sd, H, uPushK.z) : 1.0;
  lean += uWindDir * uWind.x * s1.w * (0.18 + 0.8 * dyn.r + 1.3 * uWind.y * flutter) * kept;
  lean += pushAt(r).xy * uPushK.x * 0.8 * kept;
  float l = length(lean);
  if (l > 1.1) lean *= 1.1 / l;

  // as a blade's: it bends from where it comes out of the snow or sand. (The head's share of the stalk is
  // its kind's own: a plume is long, a foxtail short.)
  float u = clamp((position.y - HEAD0) / (1.0 - HEAD0), 0.0, 1.0);
  float h0 = s2.z < 1.5 ? 0.74 : s2.z < 2.5 ? 0.7 : s2.z < 3.5 ? 0.8 : 0.62;
  bool inHead = position.y > HEAD0 - 0.001;
  float t = inHead ? mix(h0, 1.0, u) : position.y * h0 / HEAD0;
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
  float stemW = 0.003 * (1.0 - 0.4 * t);
  float camDist = length(vec3(r.x, ter.x, r.y) - uCamPos);
  stemW = max(stemW, 0.65 * uPx * camDist); // (half its width: never under 1.3 pixels)
  float w = max(stemW, inHead ? headW(s2.z, u) * head * (0.8 + 0.4 * h2) : 0.0) * inversesqrt(keep) * mix(0.4, 1.0, vis);
  vHead = vec2(head > 0.01 ? s2.z : 0.0, floor(h2 * 64.0));
  p.xz += side * position.x * w;

  dyn.g = leafLight(lightAt(p.xz, max(p.y - ter.x, 0.0)));
  shadeLeaf(p, max(0.8 * uBlade.x * s0.x - above, 0.0), dyn.g);
  vOn = vec2(position.x, (position.y - HEAD0) / (1.0 - HEAD0)); // (under 0 on the stem)
  vLook = vec3(position.x == 0.0 ? 0.0 : 0.06 * dot(side, uSunDir.xz), (h2 - 0.5) * uLeaf.w, 0.0);
  float sun = mix(0.2, 1.0, dyn.g);
  // (dry stuff is duller than a leaf with the sun in it)
  float tone = baseTone(pf.r, ter.yzw, dyn) + (h2 - 0.5) * uLight2.y - (inHead ? 0.16 * dyn.g : 0.08 * dyn.g);
  tone += sheenAt(pf, dyn, cd) * (0.35 + 0.65 * t) * sun * s1.z;
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
  tone += rayLift(vec3(r.x, ter.x, r.y), dyn);
  // the head stands above the canopy in the open light: lighter than the leaves below it
  tone += t * uLight.z * mix(0.5, 1.0, dyn.g) * 1.3 + t * dyn.r * uLight2.x * sun - (1.0 - t) * (1.0 - t) * uLight.w * s3.w;
  vTone = tone + grassLight(p, t, dyn.g, tone);
  vRows = vec2(s2.x, s2.w);
  vMix = inHead ? mix(0.15, 0.9, ripe) : 0.5 * t * ripe;
  vSnow = 0.0;
  vSnowTone = 0.0;
  if (uSnow.x > 0.0) {
    vSnow = max(sd > 0.0 ? (1.0 - smoothstep(0.0, 0.04 + 0.12 * sd, above)) * (1.0 - coverCleared) : 0.0, uSnow.y * 0.5 * t);
    vSnowTone = coverTone(r, ter.yzw, dyn, pf) + t * 0.03 - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist)) + rayLift(vec3(r.x, ter.x, r.y), dyn);
  }

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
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
export const trefoilVert = NOISE + FIELDS + LEAF + /* glsl */ `
in vec4 aClump; // clump centre xz on the tile, leaf's place (0, 1/3, 2/3), clump hash
in vec4 aLeaf;  // runner direction, how far out along it, the leaf's own turn, jitter
out float vPart; // 0 a leaflet, 1 a stalk or stem, 2 the flower's head
uniform float uTime;
uniform vec4 uBlade, uBlade2, uPushK, uShade, uTile;
// the flower: from 75% of the grow time a stem rises from the plant's centre and leans with the wind
// and the cursor; then the head opens: a green bud swells, and its florets open from the bottom up
// into a cream head. A head is a ball of florets, painted as two flat shapes: its outline, seven soft
// lobes in the head's shade (the florets show only there, as the grass's blades show only at a mass's
// edge), and a dab of light over most of it, toward the sun, so the shade is a crescent. As the head ripens its lowest lobes droop and blush the
// spent accent (dusty rose-tan), each head a little further on than the next (white clover's florets
// brown and hang down from the bottom of the head up). A head looks the same from every side, so it
// is drawn facing the eye, hanging with gravity; its light follows the sun, not the camera.
void flowerAt(vec2 c, Plant pl, vec4 s0, vec4 s1, vec4 s2, vec4 s4, float vis, float keep) {
  if (aClump.w >= s2.y || uSnow.w > 0.5 || uSand.x > 0.0) { noLeaf(); return; } // none in winter, nor in the desert
  vec3 mw = mowHeld(c, s1.x * (1.0 - s1.y));
  float e = min(pl.age / s1.x, s1.y + (1.0 - s1.y) * mw.x);
  float stem = smoothstep(0.75, 0.86, e) * (1.0 - pl.wither) * (1.0 - pl.cut);
  if (stem < 0.002) { noLeaf(); return; }
  float open = smoothstep(0.84, 0.97, e), ripe = smoothstep(0.92, 1.0, e);
  float h2 = fract(aClump.w * 17.31 + 0.7);
  int part = position.z < 4.5 ? -1 : int(position.z - 4.5); // -1 stem, 0 the head, 1 its light
  vec4 ter = terrainAt(c), dyn = dynAt(c), pf = paintAt(c);
  if (inPool(ter.x, 0.5)) { noLeaf(); return; } // (none in the water)
  float H = uBlade.x * s0.x * s4.x * (0.88 + 0.24 * h2) * stem * mix(0.6, 1.0, vis);
  float along = dot(c, uWindDir);
  float flutter = sin(uTime * 3.1 + along * 1.6 + h2 * 6.2831853);
  float sd = uSnow.x > 0.0 ? coverDepth(c, c, pf.a, h2) : 0.0;
  if (H < sd) { noLeaf(); return; }
  vec2 lean = (uWindDir * uWind.x * s1.w * (0.25 + 1.1 * dyn.r + 1.4 * uWind.y * flutter) + pushAt(c).xy * uPushK.x * 0.8) * (sd > 0.0 ? swayKept(sd, H, uPushK.z) : 1.0);
  float l = length(lean);
  if (l > 1.1) lean *= 1.1 / l;
  float l2 = min(dot(lean, lean), 1.0);
  vec3 base = vec3(c.x, ter.x, c.y);
  float t = part < 0 ? position.y : 1.0;
  float bt = pow(t, 1.8);
  vec3 p = base + vec3(lean.x * H * bt, H * t * (1.0 - 0.42 * l2 * t), lean.y * H * bt);
  float grow = inversesqrt(keep) * mix(0.4, 1.0, vis);
  dyn.g = leafLight(lightAt(p.xz, max(p.y - ter.x, 0.0)));
  shadeLeaf(p, max(0.8 * uBlade.x * s0.x - (p.y - ter.x), 0.0), dyn.g);
  vPart = part < 0 ? 1.0 : 2.0;
  vOn = part < 0 ? vec2(0.0) : position.xy;
  vLook = vec3(0.0);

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
    vec2 toLight = normalize(ls + vec2(0.0, 0.45));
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
      if (k < 0.01) { noLeaf(); return; }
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
  vTone = tone;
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
  vFog = fogAt(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
void main() {
  vPart = position.z > 2.5 ? 1.0 : 0.0;
  // only the centre leaf's instance carries the plant's flower
  bool flower = position.z > 3.5;
  if (flower && aClump.z > 0.1) { noLeaf(); return; }
  vec2 c = uTile.xy + mod(aClump.xy - uTile.xy + 0.5 * uTile.z, uTile.z) - 0.5 * uTile.z;
  float rnd = fract(aClump.w * 13.7 + aLeaf.w * 3.1 + 0.31);
  float vis = smoothstep(rnd * 0.7, rnd * 0.7 + 0.3, nearZone(c));
  float keep = keepAt(c);
  vis *= 1.0 - smoothstep(keep - 0.1, keep, fract(aClump.w * 31.7 + aLeaf.w * 7.7 + 0.53) * 0.92);
  // fewer, larger leaves than there are clumps, so gaps show between them and each reads as three
  if (!flower && fract(aClump.w * 7.13 + aLeaf.w * 0.37 + 0.2) > 0.45) { noLeaf(); return; }
  if (vis <= 0.001) { noLeaf(); return; }
  Plant pl = plantAt(c);
  vec4 s4 = spRow(pl.id, 4);
  if (abs(s4.z - 3.0) > 0.5) { noLeaf(); return; }
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s2 = spRow(pl.id, 2);
  if (flower) { flowerAt(c, pl, s0, s1, s2, s4, vis, keep); return; }
  float g = pl.age / s1.x;
  float k = aClump.z * 3.0;
  float st = k < 0.5 ? 0.04 : k < 1.5 ? 0.3 : 0.5;
  // the runner reaches the node first, then the leaf comes up there and opens
  float reach = smoothstep(st - 0.12, st, g);
  float u = smoothstep(st, st + 0.25, g);
  if (u <= 0.001) { noLeaf(); return; }
  vec2 rd = vec2(cos(aLeaf.x), sin(aLeaf.x));
  vec2 r = c + rd * aLeaf.y * reach * (0.85 + 0.3 * s0.y);

  vec4 ter = terrainAt(r);
  vec4 dyn = dynAt(r);
  vec4 pf = paintAt(r);
  vec3 mw = mowHeld(r, s1.x * (1.0 - s1.y));
  float sink = 1.0 - mix(0.55, 1.0, pl.cut) * pl.wither;
  // the leaf: its stalk's height and its size, both growing as it opens
  float Hfull = uBlade.x * s0.x * (0.65 + 0.5 * aLeaf.w) * (k < 0.5 ? 1.0 : 0.85);
  float cut = uMowP.x * uBlade.x;
  // a leaf standing above the mower's height was taken: it comes back folded and opens again
  if (Hfull > cut) u *= mix(0.15, 1.0, mw.x * (1.0 - pl.cut));
  float H = Hfull * mix(0.2, 1.0, u) * sink * mix(0.6, 1.0, vis);
  // clover keeps its meadow height on snow and sand: it spreads over the surface rather than standing
  // in it as the straw and dune grass do (as what is sown on the sand does), sunk only a couple of cm
  float sd = uSnow.x > 0.0 ? min(coverDepth(c, r, pf.a, aClump.w), 0.02) : 0.0;
  if (H < sd) { noLeaf(); return; }
  float L = 0.09 * s0.y * (0.85 + 0.3 * fract(aLeaf.w * 7.3)) * mix(0.3, 1.0, u) * inversesqrt(keep) * mix(0.4, 1.0, vis);

  // wind and the cursor's push carry the leaf over on its stalk
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 2.2 + along * 1.6 + aLeaf.w * 6.2831853);
  vec2 lean = (uWindDir * uWind.x * s1.w * (0.15 + 0.7 * dyn.r + uWind.y * flutter) + pushAt(r).xy * uPushK.x * 0.7) * (sd > 0.0 ? swayKept(sd, H, uPushK.z) : 1.0);
  lean += rd * 0.25 * pl.wither;
  float ll = length(lean);
  if (ll > 0.9) lean *= 0.9 / ll;
  vec3 top = vec3(r.x + lean.x * H * 0.6, ter.x + H * (1.0 - 0.3 * dot(lean, lean)), r.y + lean.y * H * 0.6);
  dyn.g = leafLight(lightAt(top.xz, max(H - sd, 0.0)));

  // the leaf's set in the world: its face turned its own way by 10-26 degrees, and toward the sun by
  // posture (about 10 degrees), settling in as it opens; the wind rocks it a little
  float ta = fract(aLeaf.w * 3.71 + aClump.w * 1.93) * 6.2831853;
  vec2 sunXZ = normalize(uSunDir.xz + vec2(1e-4));
  vec2 face = vec2(cos(ta), sin(ta)) * (0.18 + 0.28 * fract(aLeaf.w * 9.17)) + sunXZ * 0.18 * s0.z;
  face = face * u + lean * 0.3;

  vec2 cd = camDirXZ(r);
  vec3 p, S = vec3(-cd.y, 0.0, cd.x), T = vec3(0.0, 1.0, 0.0); // the point; across the leaflet, and along it
  float band = 0.0;
  if (position.z > 2.5) {
    // the leaf's stalk: a thin card from the ground to the leaf, facing the camera
    vec2 side = vec2(-cd.y, cd.x);
    vec3 base = vec3(r.x, ter.x, r.y);
    p = mix(base, top, position.y);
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
    S = normalize(vec3(ac.x, -dot(ac, face), ac.y));
    T = normalize(vec3(dir.x, dir.y - dot(dir.xz, face), dir.z));
    band = position.y - 0.55;
  }

  // tone: the painted field's where the leaf stands, as for a blade; then its light, by each leaflet's own
  // lie to the sun or the sky (faceLight), the field's sheen, the low leaves darker than the high ones as
  // a blade's root is darker than its tip, each leaflet a touch lighter toward its tip, paler while it
  // opens; the stalk a little darker low down. A leaf lying flat takes the sun full on: it sits a little
  // lower than the blades so its faces keep their colour
  float sun = mix(0.2, 1.0, dyn.g);
  shadeLeaf(p, 2.2 * max(0.95 * uBlade.x * s0.x - (p.y - ter.x), 0.0), dyn.g);
  vOn = vec2(position.z > 2.5 ? position.x : position.x * 2.0, position.y);
  float t = mix(0.5, 1.0, aLeaf.w) * mix(0.6, 1.0, u);
  if (position.z > 2.5) t *= mix(0.55, 1.0, position.y);
  float tone = baseTone(pf.r, ter.yzw, dyn) + (fract(aLeaf.w * 5.31) - 0.5) * uLight2.y * 1.6 - 0.4 * dyn.g - 0.05;
  tone += faceLight(p, S, T, dyn.g, fract(aLeaf.w * 13.7 + position.z * 0.37), position.z > 2.5 ? 0.0 : 0.13, position.z > 2.5 ? 0.0 : 0.05);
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
  vTone = tone;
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
  gl_Position = projectionMatrix * viewMatrix * wp;
}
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
export const reedVert = NOISE + FIELDS + LEAF + /* glsl */ `
in vec4 aClump; // place on the tile (xz), hash, -
uniform float uTime;
uniform vec4 uPushK;
uniform vec4 uReedTile; // wrap centre xz, tile size, fade start (share of half the tile)
uniform vec4 uReed;     // height (m), leaf width (m), beds (0 none .. 1 the whole margin), heads (share of stems out)
uniform vec4 uReedRows; // the leaves' ramp row, the heads' (rust), the heads' (straw), -
const float HEAD0 = 0.7, HEAD1 = 0.88;
float rh(float x) { return fract(sin(x * 91.345 + 3.1) * 43758.5453); }
void main() {
  if (uMarsh.x <= 0.0) { noLeaf(); return; }
  vec2 r = uReedTile.xy + mod(aClump.xy - uReedTile.xy + 0.5 * uReedTile.z, uReedTile.z) - 0.5 * uReedTile.z;
  float hc = aClump.z;
  vec4 ter = terrainAt(r);
  // from 17 cm under the pools' lowest level (standing in the water) to 5 cm over it, in beds
  float band = smoothstep(uMarsh.z - 0.17, uMarsh.z - 0.11, ter.x) * (1.0 - smoothstep(uMarsh.z + 0.0, uMarsh.z + 0.05, ter.x));
  float cut = fract(hc * 7.31) * 0.7 + 0.1;
  if (band <= cut) { noLeaf(); return; } // most clumps: off the margin (one texel, before the noise)
  float bedN = vnoise(r * 0.08 + 3.7) * 0.7 + vnoise(r * 0.29 + 1.1) * 0.3;
  float bed = smoothstep(1.0 - uReed.z, 1.15 - uReed.z, bedN);
  float far = 1.0 - smoothstep(uReedTile.w, 1.0, length(r - uReedTile.xy) / (0.5 * uReedTile.z));
  float vis = band * bed * far;
  if (vis <= cut) { noLeaf(); return; }
  float grow = smoothstep(cut, cut + 0.3, vis);
  float part = position.z;
  bool leaf = part < 6.5;
  float k = leaf ? part : mod(part - 7.0, 2.0);
  float ph = hc * 37.0 + k * 1.618 + (leaf ? 0.0 : 100.0);
  // a stem is out in a share of the clumps (the second in fewer)
  if (!leaf && rh(ph) > uReed.w * (k < 0.5 ? 1.0 : 0.45)) { noLeaf(); return; }
  // the mower cuts a clump down to a stubble of leaves; its stems and heads go, and it grows back
  float mown = mowAt(r, 20.0).x;
  if (!leaf && mown < 0.85) { noLeaf(); return; }
  float H = uReed.x * (0.75 + 0.5 * fract(hc * 3.7)) * mix(0.5, 1.0, grow) * (leaf ? 0.6 + 0.45 * rh(ph + 2.0) : 1.1) * mix(0.16, 1.0, mown);
  // along the whole plant: a stem's parts share one length
  float u = leaf ? position.y : part < 8.5 ? position.y * HEAD0 : part < 10.5 ? mix(HEAD0, HEAD1, position.y) : mix(HEAD1, 1.0, position.y);
  vec2 base = r + (vec2(rh(ph + 4.0), rh(ph + 5.0)) - 0.5) * 0.2;
  float yaw = rh(ph + 6.0) * 6.2831853;
  vec2 outD = vec2(cos(yaw), sin(yaw));
  float arch = leaf ? 0.12 + 0.4 * rh(ph + 7.0) * rh(ph + 7.0) : 0.04;
  vec4 dyn = dynAt(r);
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * (leaf ? 2.3 : 1.6) + along * 0.9 + rh(ph + 8.0) * 6.2831853);
  vec2 lean = outD * arch + uWindDir * uWind.x * (leaf ? 0.2 : 0.13) * (0.35 + 0.9 * dyn.r + 0.8 * uWind.y * flutter);
  lean += pushAt(r).xy * uPushK.x * 0.45;
  float l = length(lean);
  if (l > 1.0) lean /= l;
  float bt = u * u;
  vec3 p = vec3(base.x, ter.x, base.y);
  p.xz += lean * H * bt;
  p.y += H * u * (1.0 - 0.45 * dot(lean, lean) * u);
  // widths: a leaf's strap tapers to its tip; a stem is thin; the head a soft cylinder; the spike finer
  float w = leaf ? uReed.y * pow(1.0 - u, 0.7) * (0.8 + 0.4 * rh(ph + 9.0))
          : part < 8.5 ? 0.007 : part < 10.5 ? 0.028 * pow(sin(3.14159 * position.y), 0.3) : 0.004 * (1.0 - position.y);
  vec2 cd = camDirXZ(base);
  vec2 side = vec2(-cd.y, cd.x);
  // a leaf turns its face partly to the camera (a strap, not a sliver), partly across its own arch
  if (leaf) side = normalize(mix(side, vec2(-outD.y, outD.x), 0.35));
  if (leaf || part < 8.5) w = max(w, 1.3 * uPx * length(p - uCamPos) * step(position.y, 0.95));
  p.xz += side * position.x * w * 0.5;
  // tone: darker low down, lighter up the leaf; its lie to the sun, cloud shade, gust glints, the godrays,
  // the rain's wet
  dyn.g = leafLight(dyn.g);
  float sun = mix(0.2, 1.0, dyn.g);
  float tone = 0.38 + 0.4 * u + 0.16 * sun + (rh(ph + 10.0) - 0.5) * 0.14;
  tone -= (1.0 - dyn.g) * uLight.y * 0.8;
  tone += u * dyn.r * uLight2.x * sun;
  tone += rayLift(vec3(base.x, ter.x, base.y), dyn);
  tone -= uRain.x * 0.07;
  vRows = vec2(uReedRows.x);
  vMix = 0.0;
  shadeLeaf(p, 0.45 * max(0.7 * uReed.x - (p.y - ter.x), 0.0), dyn.g);
  vOn = vec2(position.x, u);
  tone += faceLight(p, vec3(side.x, 0.0, side.y), normalize(vec3(lean.x * 2.0 * u, 1.0 - 0.9 * dot(lean, lean) * u, lean.y * 2.0 * u)), dyn.g, rh(ph + 11.0), leaf ? 0.09 : 0.03, leaf ? 0.03 : 0.0);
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
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

// ---- the Marsh's stones: real ones along the banks and in the shallows ---------------------------------
// One instance per candidate spot on a grid that wraps around the focus (uStoneTile): out where the land
// lies from 18 cm under the pools' lowest level to 14 cm over it, in clusters (a slow noise; more of
// them with uStone.x). A stone is a sphere pushed out of round by noise, flattened underneath, wide and
// low, turned its own way, sunk a third into the ground; most are small, a few boulders. Painted as
// the references paint them: a warm lit face with a soft terminator, a cool shade side lit by the sky,
// darker where wet at the waterline and under it.
export const stoneVert = NOISE + TERRAIN + FIELDS + /* glsl */ `
in vec4 aStone; // place on the tile (xz), hash, threshold
uniform vec4 uStoneTile; // wrap centre xz, tile size, fade start (share of half the tile)
uniform vec4 uStone;     // how many (0 none .. 1 many), the sun (1 clear .. low under rain cloud), 1 the Stream's rocks, -
out vec3 vN;
out vec3 vWP;
out float vFog;
out float vShade;
flat out float vH;
void none() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vN = vec3(0.0, 1.0, 0.0); vWP = vec3(0.0); vFog = 0.0; vShade = 1.0; vH = 0.0; }
void main() {
  if (uMarsh.x <= 0.0 || uStone.x <= 0.0) { none(); return; }
  if (uStone.z > 0.5) {
    // the Stream's rocks (streamRock): a run of 48 steps along it around the focus, each standing on the
    // bed and breaking the surface by 6-20 cm (at the water's after-rain level: a downpour, 12 cm up,
    // covers the lowest)
    vec4 rk = streamRock(int(floor(uStoneTile.x / 1.7)) - 24 + int(aStone.x));
    if (rk.w < 0.5) { none(); return; }
    vec4 tr = terrainAt(rk.xy);
    float hh = fract(rk.z * 41.7 + rk.x * 0.137);
    // a low, broad dome over the water; under it the rock runs down into the bed
    float top = uMarsh.z + 0.06 + 0.14 * hh;
    float up = rk.z * (0.55 + 0.25 * fract(hh * 3.1)), cy = top - up;
    float down = max(cy - tr.x + 0.06, 0.05);
    vec3 rd = normalize(position);
    float rb = 1.0 + 0.3 * (vnoise(rd.xz * 1.6 + rd.y * 1.3 + hh * 40.0) - 0.5) + 0.16 * (vnoise(rd.xy * 3.4 + rd.z * 2.0 + hh * 17.0) - 0.5);
    vec3 rp = rd * rb;
    // facets: flatten its top a little, as a worn stone's
    rp.y = min(rp.y, 0.9 + 0.1 * vnoise(rd.xz * 2.0 + hh * 9.0));
    vec3 rs = vec3(rk.z * 1.2, rp.y > 0.0 ? up : down, rk.z * (0.8 + 0.35 * fract(hh * 5.3)));
    float ry = hh * 18.85;
    mat2 RR = mat2(cos(ry), -sin(ry), sin(ry), cos(ry));
    vec3 rn = rd / rs;
    rp *= rs;
    rp.xz = RR * rp.xz;
    rn.xz = RR * rn.xz;
    vN = normalize(rn);
    vec3 rw = vec3(rk.x, cy, rk.y) + rp;
    vWP = rw;
    vFog = fogAt(rw);
    vShade = dynAt(rk.xy).g;
    vH = hh;
    gl_Position = projectionMatrix * viewMatrix * vec4(rw, 1.0);
    return;
  }
  vec2 r = uStoneTile.xy + mod(aStone.xy - uStoneTile.xy + 0.5 * uStoneTile.z, uStoneTile.z) - 0.5 * uStoneTile.z;
  vec4 ter = terrainAt(r);
  float band = smoothstep(uMarsh.z - 0.2, uMarsh.z - 0.12, ter.x) * (1.0 - smoothstep(uMarsh.z + 0.07, uMarsh.z + 0.15, ter.x));
  if (band <= aStone.w) { none(); return; }
  float cl = vnoise(r * 0.16 + 5.0) * 0.65 + vnoise(r * 0.55 + 1.3) * 0.35;
  float far = 1.0 - smoothstep(uStoneTile.w, 1.0, length(r - uStoneTile.xy) / (0.5 * uStoneTile.z));
  float vis = band * smoothstep(1.0 - 0.9 * uStone.x, 1.15 - 0.9 * uStone.x, cl) * far;
  if (vis <= aStone.w) { none(); return; }
  float h = aStone.z;
  float s = (0.08 + 0.34 * pow(fract(h * 7.31), 3.0)) * mix(0.6, 1.0, smoothstep(aStone.w, aStone.w + 0.3, vis));
  vec3 sc = vec3(1.0 + 0.45 * fract(h * 3.7), 0.62 + 0.3 * fract(h * 5.9), 0.75 + 0.3 * fract(h * 11.3)) * s;
  vec3 dir = normalize(position);
  float bump = 1.0 + 0.24 * (vnoise(dir.xz * 1.8 + dir.y * 1.3 + h * 40.0) - 0.5) + 0.1 * (vnoise(dir.xy * 3.4 + dir.z + h * 17.0) - 0.5);
  vec3 pos = dir * bump;
  pos.y = max(pos.y, -0.45);
  float yaw = h * 18.85;
  mat2 R = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw));
  vec3 p = pos * sc;
  p.xz = R * p.xz;
  vec3 nn = dir / sc;
  nn.xz = R * nn.xz;
  vN = normalize(nn);
  vec3 wp = vec3(r.x, ter.x - 0.22 * sc.y, r.y) + p;
  vWP = wp;
  vFog = fogAt(wp);
  vShade = dynAt(r).g;
  vH = h;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`
export const stoneFrag = /* glsl */ `
uniform vec3 uBed;
uniform vec3 uBg;
uniform vec3 uSunDir;
uniform vec4 uStone;
uniform vec4 uMarsh;
uniform vec4 uRain;
in vec3 vN;
in vec3 vWP;
in float vFog;
in float vShade;
flat in float vH;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  float h = vH;
  // mostly pale stone, some warm ochre and rust, a few slate; lit as the hour lights the bed
  vec3 base = h < 0.45 ? vec3(0.78, 0.75, 0.66) : h < 0.65 ? vec3(0.72, 0.64, 0.5) : h < 0.8 ? vec3(0.66, 0.44, 0.33) : vec3(0.52, 0.54, 0.52);
  base *= 0.92 + 0.16 * fract(h * 23.0);
  vec3 hour = uBed / max(dot(uBed, vec3(0.3333)), 1e-3);
  base *= mix(vec3(1.0), hour, 0.3) * dot(uBed, vec3(0.3333)) / 0.257;
  float sun = uStone.y * mix(0.3, 1.0, vShade) * smoothstep(-0.05, 0.15, uSunDir.y);
  float lt = smoothstep(-0.05, 0.3, dot(n, uSunDir)) * sun;
  vec3 c = base * (0.52 + 0.2 * n.y) * vec3(0.86, 0.93, 1.06);        // the shade side, lit by the sky
  c = mix(c, base * (1.08 + 0.12 * max(dot(n, uSunDir), 0.0)), lt);  // the lit face
  c *= 0.62 + 0.38 * smoothstep(-0.35, 0.75, n.y);                   // its underside, in its own shade
  // moss on the tops of some, wet and darker at the waterline and below it, and in the rain
  c = mix(c, vec3(0.36, 0.46, 0.2) * dot(base, vec3(0.3333)) * 1.6, step(0.82, fract(h * 4.7)) * smoothstep(0.55, 0.9, n.y) * 0.6);
  float wet = smoothstep(uMarsh.y + 0.05, uMarsh.y - 0.005, vWP.y);
  c *= mix(1.0, 0.72, max(wet, uRain.x * 0.4));
  o = vec4(mix(c, uBg, vFog), 1.0);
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
  o = vec4(mix(c, uBg, vFog), 1.0);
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
  vec4 ter = terrainAt(r);
  if (inPool(ter.x, 0.5)) { none(); return; } // (none in the water)
  vec4 dyn = dynAt(r);
  vec4 pf = paintAt(r);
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
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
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
in float vOpen;
flat in vec4 vKind;
out vec4 o;
vec3 ramp(float row, float t) { return texture(uLut, vec2(clamp(t, 0.002, 0.998), (row + 0.5) / uSpK.w)).rgb; }
void main() {
  if (vKind.w < 0.5) { o = vec4(mix(ramp(vKind.z, vTone), uBg, vFog), 1.0); return; }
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
  o = vec4(mix(c, uBg, vFog), alpha);
}
`

// ---- clippings: cut blade tops and flecks, one quad each, placed and turned on the CPU ---------------
// position.x: -1..1 across, position.y: 0..1 along. A top is the blade above the cut: the same taper and
// the same tone gradient as the blade from the cut (t0) to the tip, so it reads as the blade itself.
// A fleck is a small chopped bit. Both glint as they tumble through the sun.
export const clipVert = FIELDS + LEAF + /* glsl */ `
in vec3 iPos;   // centre
in vec4 iQuat;  // orientation
in vec4 iShape; // length, width, scale, tone offset
in vec3 iExtra; // where along the blade the piece starts (t0), 1 = a top / 0 = a fleck, ramp row
uniform vec4 uBlade; // height, width, fan, taper
uniform vec4 uShade; // deep-blade amount, skew, near shade, near distance
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  float len = iShape.x * iShape.z, wid = iShape.y * iShape.z;
  bool top = iExtra.y > 0.5;
  float t = top ? mix(iExtra.x, 1.0, position.y) : iExtra.x + 0.3 * position.y; // place on the blade
  float across = top ? pow(max(1.0 - t, 0.0), uBlade.w) : 1.0 - 0.45 * position.y;
  vec3 lp = vec3(position.x * wid * 0.5 * across, (position.y - 0.5) * len, 0.0);
  vec3 wp = iPos + qrot(iQuat, lp);
  vec2 xz = iPos.xz;
  if (uSnowC.w > 0.0) wp.y -= uSnowC.w * smoothstep(0.0, 1.0, snowCleared(xz)) * (uSand.x > 0.0 ? 1.0 : snowBlanket(xz, paintAt(xz).a, 0.5)); // over a mown path through snow, down in its trench
  vec4 ter = terrainAt(xz);
  vec4 dyn = dynAt(xz);
  dyn.g = leafLight(lightAt(xz, max(wp.y - ter.x, 0.0)));
  vec4 pf = paintAt(xz);
  float sun = mix(0.2, 1.0, dyn.g);
  // the blade's own tone at t (as bladeVert), but with less of the dark lower blade and deep-blade
  // shading: those read as shadow inside the canopy, and as dark chunks once a piece is in the air
  float tone = baseTone(pf.r, ter.yzw, dyn) + iShape.w;
  tone += sheenAt(pf, dyn, camDirXZ(xz)) * (0.35 + 0.65 * t) * sun;
  tone -= 0.5 * uShade.x / (uShade.y + 1.0);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(iPos - uCamPos)));
  tone += t * uLight.z * mix(0.5, 1.0, dyn.g) + t * dyn.r * uLight2.x * sun - (1.0 - t) * (1.0 - t) * uLight.w * 0.35;
  if (!top) tone += uMowP.z; // fresh chopped bits are lighter
  tone += 0.7 * faceLight(wp, qrot(iQuat, vec3(1.0, 0.0, 0.0)), qrot(iQuat, vec3(0.0, 1.0, 0.0)), dyn.g, fract(iShape.w * 91.7), 0.05, 0.02);
  float rl = rayLift(iPos, dyn);
  vTone = tone + rl;
  vRows = vec2(iExtra.z, 0.0);
  vMix = 0.0;
  // (in the air and on the stubble it lies in the open: no neighbour's shadow on it)
  vShade = vec4(0.0, 0.0, 2.0, 0.0);
  vOn = position.xy;
  // snow the mower threw up: lit as the snow it came from, a touch lighter in the air
  vSnow = 0.0;
  vSnowTone = 0.0;
  if (uMarsh.x > 0.0 && uSand.x <= 0.0 && abs(iExtra.z - uSnowC.y) < 0.5) {
    // on the Marsh that row is the water's: a splash's drops, lit pale as the water's light
    vSnow = 1.0;
    vSnowTone = 0.82 + 0.12 * sun + iShape.w + rl;
  } else if (abs(iExtra.z - uSnowC.y) < 0.5) {
    vSnow = 1.0;
    vSnowTone = coverTone(xz, ter.yzw, dyn, pf) + 0.05 - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(iPos - uCamPos))) + rl;
  }
  vFog = fogAt(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`

// A leaf's colour, from the ramp: its tone in the full light, less its neighbours' shadows on it (LEAF),
// its two halves folded along a pale midrib, and its own lean toward yellow or toward blue-green.
const leafFrag = (head) => /* glsl */ `
uniform sampler2D uLut;
uniform sampler2D uGrain; // r: noise spread evenly over 0..1 (grain.js)
uniform vec3 uBg;
uniform vec4 uSpK; // w: rows in the ramp texture
uniform vec4 uSnowC; // y: the snow's row
in float vTone;
in float vFog;
in vec2 vRows; // the species' row and the one it mixes toward by vMix (a head, withering)
in float vMix;
in float vSnow;     // how much of it is snow, and the snow's tone there
in float vSnowTone;
in vec4 vShade;
in vec2 vOn;
in vec3 vLook;
out vec4 o;
${head}
void main() {
  float cover = 1.0; // (how much of the pixel it covers: a leaf all of it)
  float sh = smoothstep(vShade.z - 0.2, vShade.z + 0.2, texture(uGrain, vShade.xy).r) * vShade.w;
  float ac = clamp(vOn.x, -1.0, 1.0);
  float x = vTone - sh + ac * vLook.x + vLook.z * (1.0 - smoothstep(0.0, 0.34, abs(ac)));
${head ? '  x += spikelets(cover);\n  if (cover < 0.1) discard;' : ''}
  // (toward the ramp's light end it eases off, so leaves in full sun still differ and only a few turn pale)
  x = clamp(x < 0.7 ? x : 0.7 + 0.3 * (1.0 - exp((0.7 - x) / 0.3)), 0.002, 0.998);
  vec3 c = texture(uLut, vec2(x, (vRows.x + 0.5) / uSpK.w)).rgb;
  if (vMix > 0.001) c = mix(c, texture(uLut, vec2(x, (vRows.y + 0.5) / uSpK.w)).rgb, vMix);
  // (the lightest parts are the light's own colour, whatever the leaf's)
  c *= 1.0 + vLook.y * (1.0 - 0.75 * smoothstep(0.55, 0.9, x)) * vec3(0.17, 0.0, -0.24);
  if (vSnow > 0.001) c = mix(c, texture(uLut, vec2(clamp(vSnowTone, 0.002, 0.998), (uSnowC.y + 0.5) / uSpK.w)).rgb, min(vSnow, 1.0));
  o = vec4(mix(c, uBg, vFog), cover);
}
`
export const toneFrag = leafFrag('')
// A clover leaflet wears its pale chevron and fine side veins; the flower's head is a ball of florets, each
// a slim pale tooth, lighter at its tip and dark where it goes in
export const cloverFrag = leafFrag(/* glsl */ `
in float vPart; // 0 a leaflet, 1 a stalk or stem, 2 the flower's head
float spikelets(inout float cover) {
  if (vPart > 1.5) {
    float r = length(vOn), k = floor(r * 3.6), n = 5.0 + 6.0 * k;
    float f = abs(fract(atan(vOn.x, vOn.y + 1e-4) / 6.2831853 * n + k * 0.5) - 0.5) * 2.0;
    return (0.5 - f) * 0.14 * min(r * 3.0, 1.0) + (fract(r * 3.6) - 0.6) * 0.12;
  }
  if (vPart > 0.5) return 0.0;
  float v = min(abs(vOn.x), 1.0), y = vOn.y;
  float mark = smoothstep(0.13, 0.03, abs(y - 0.6 + 0.34 * v)) * smoothstep(1.0, 0.7, v);
  return mark * 0.09 + (abs(fract((y - v * 0.35) * 7.0) - 0.5) - 0.25) * 0.05;
}
`)
// A seed head is drawn on its card as what it is made of: spikelets (or hairs) in two ranks up a thin
// axis, each slanting up and out, those of one side half a step above the other's. The card's edge is as
// far as they reach. cover is antialiased by how fast the pattern runs across the screen, and the stalks'
// material turns it into covered samples (alphaToCoverage), so a far head thins out instead of sparkling.
export const stalkFrag = leafFrag(/* glsl */ `
in vec2 vHead; // the head's kind (0: none out yet), its own number (0..63)
float spikelets(inout float cover) {
  float kind = vHead.x, own = floor(vHead.y + 0.5);
  if (kind < 0.5 || vOn.y < 0.0) return 0.0; // the stem
  float v = min(abs(vOn.x), 1.0), side = vOn.x > 0.0 ? 1.0 : 0.0;
  float n = kind < 1.5 ? 11.0 : kind < 2.5 ? 8.0 : kind < 3.5 ? 24.0 : 17.0;    // how many up each side
  float slant = kind < 1.5 ? 0.9 : kind < 2.5 ? 1.5 : kind < 3.5 ? 1.9 : 3.2;   // how far up they reach, in steps
  float s = vOn.y * n - v * slant + side * 0.5 + own * 0.11;
  float f = fract(s) - 0.5, id = floor(s) + side * 57.0;
  float h = fract(sin(id * 91.345 + own * 4.953) * 43758.5453);
  // how thick a spikelet is along its length (0 at the axis .. 1 its tip), in steps
  float th = kind < 1.5 ? 0.5 * pow(max(sin(3.14159 * min(v * 0.8 + 0.2, 1.0)), 0.0), 0.6)      // plump grains, close
           : kind < 2.5 ? (v < 0.35 ? 0.05 : 0.05 + 0.3 * sin(3.14159 * (v - 0.35) / 0.65))      // grains out on fine branches
           : kind < 3.5 ? 0.42 * (1.0 - v * v * 0.85)                                              // short dense hairs
           : 0.42 * (1.0 - v) + 0.07;                                                               // long silky ones
  th *= 0.7 + 0.6 * h;
  float fw = max(fwidth(vOn.y) * n + fwidth(vOn.x) * slant, 1e-3);
  cover = clamp((th - abs(f)) / fw + 0.5, 0.0, 1.0);
  cover = max(cover, clamp((0.1 - v) / max(fwidth(vOn.x), 1e-3) + 0.5, 0.0, 1.0)); // the axis
  // each lit along its upper side, dark where it joins the axis, and none quite as light as the next
  return f * 0.3 * min(1.0, 1.0 / (fw * 2.0)) + (h - 0.5) * 0.16 - 0.12 * (1.0 - v);
}
`)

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
  dyn.g = leafLight(lightAt(xz, 0.3));
  vec4 pf = paintAt(xz);
  float t = 0.75; // upper blade: what the eye reads as the field's colour
  vec4 calm = vec4(0.3, 1.0, 0.0, 1.0);
  float tone = canopyTone(pf, ter, dyn, xz, t);
  o = vec4(tone, dyn.g, canopyTone(pf, ter, calm, xz, t), 1.0);
}
`

// ---- the ground: a grid that follows the focus, shaded per pixel ------------------------------------
export const groundVert = FIELDS + /* glsl */ `
uniform vec2 uGroundOrigin;
uniform float uGroundR;
out vec2 vXZ;
out vec3 vN;
out vec3 vWP;
void main() {
  vec2 xz = position.xz * uGroundR + uGroundOrigin;
  vec4 ter = terrainAt(xz);
  vec4 wp = vec4(xz.x, ter.x, xz.y, 1.0);
  vXZ = xz;
  vN = ter.yzw;
  vWP = wp.xyz;
  vec4 vp = viewMatrix * wp;
  gl_Position = projectionMatrix * vp;
}
`
// Under the near blades the ground is the dark root layer. Where blades thin out (far ring) and
// stop (beyond), it takes on the canopy's own tone, so the field doesn't go dark in the distance.
// Snow covers it as it settles.
export const groundFrag = FIELDS + /* glsl */ `
uniform sampler2D uLut;
uniform vec2 uGroundOrigin;
uniform float uGroundR;
uniform vec3 uBg;
uniform vec4 uShade;
uniform vec2 uClip; // camera near, far
uniform vec4 uLeaf;
uniform vec4 uSparkle;  // how much the cover glints (the hour's), share of its facets that can, -, -
uniform vec3 uSparkCol; // the glint's colour (the light's)
in vec2 vXZ;
in vec3 vN;
in vec3 vWP;
out vec4 o;
// Glints: snow's crystals (and the sand's quartz) are tiny mirrors; the few turned just so flash the
// sun or the moon at the eye, a point each, and change as the eye moves. One facet per cell at most, the
// cells about four pixels across (never under 3 cm) on power-of-two sizes blended into each other, so a
// glint stays a pixel or so wide and they stay as thick on the screen at any distance.
float glintAt(vec2 xz, vec3 hp, float C, float px) {
  vec2 cell = floor(xz / C);
  if (spHash(cell * 1.17 + 3.3) > uSparkle.y) return 0.0;
  vec2 at = (cell + 0.2 + 0.6 * vec2(spHash(cell + 7.1), spHash(cell + 1.9))) * C;
  float dotk = 1.0 - smoothstep(0.5, 1.3, length(xz - at) / max(px, 1e-4));
  if (dotk <= 0.0) return 0.0;
  vec3 n = normalize(vec3(spHash(cell + 3.7) - 0.5, 0.45, spHash(cell + 5.9) - 0.5));
  vec3 H = normalize(normalize(uCamPos - hp) + uSunDir);
  float own = spHash(cell + 11.7); // (most of them faint, a few bright)
  return pow(max(dot(n, H), 0.0), 48.0) * dotk * (0.12 + 0.88 * own * own * own);
}
float glint(vec2 xz, vec3 hp, float px, float lit) {
  if (uSparkle.x <= 0.0 || lit < 0.3) return 0.0;
  float lv = log2(max(px * 4.0 / 0.03, 1.0));
  float l0 = floor(lv), C0 = 0.03 * exp2(l0);
  float g = mix(glintAt(xz, hp, C0, px), glintAt(xz + 0.37 * C0, hp, 2.0 * C0, px), lv - l0);
  return g * smoothstep(0.3, 0.8, lit) * uSparkle.x;
}
#ifdef SNOW_DIP
// A mown path through snow is a real trench: the ground is drawn at the snow's surface, so along the
// view ray from where this pixel meets it, find where the ray reaches the trench's floor or far wall
// (marched, then halved down), and draw and depth that point instead. Returns the point, or vWP.
// One loop with one read of the trench, as the Direct3D compiler builds a whole copy of snowDip at
// every call: first whether this pixel is over a trench at all, then up to 12 steps along the ray
// until it is under the snow, then 5 halvings of the last step. Where the pixel isn't near a path
// (atCut) it runs 0 times, as cutAt's does.
vec3 dipHit(bool atCut) {
  vec3 v = normalize(vWP - uCamPos);
  float down = max(-v.y, 0.06);
  float B = min((uSnowC.w * (uSand.x > 0.0 ? 1.0 : 1.2 * uSnowK.x) + 0.02) / down, 2.0);
  float a = 0.0, b = B;
  int walk = 0, halves = 0; // the step along the ray (1-12, 13 once under), the halvings done
  for (int i = 0; i < (atCut ? 18 * uOne : 0); i++) {
    float s = walk <= 12 ? B * float(walk) / 12.0 : 0.5 * (a + b);
    float d = snowDip(i == 0 ? vXZ : vWP.xz + v.xz * s);
    if (i == 0) { if (d < 0.002) return vWP; walk = 1; continue; }
    bool under = down * s >= d;
    if (walk <= 12) {
      if (under) { b = s; walk = 13; } else { a = s; walk++; }
    } else {
      if (under) b = s; else a = s;
      halves++;
      if (halves == 5) break;
    }
  }
  return walk == 0 ? vWP : vWP + v * b;
}
#endif
// The Marsh's pebble bed: round stones, one to a cell of jittered points (the nearest point's).
// cs m across. x: how far the point lies from that stone's centre (m), y: the stone's hash, zw: the
// offset from its centre (m)
vec4 pebbleCell(vec2 p, float cs) {
  vec2 gp = p / cs, i = floor(gp), f = fract(gp);
  float d1 = 9.0, h1 = 0.0;
  vec2 o1 = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(float(x), float(y));
    vec2 pt = c + 0.5 + 0.5 * (vec2(spHash(i + c + 1.7), spHash(i + c + 9.1)) - 0.5);
    vec2 d = f - pt;
    float l = dot(d, d);
    if (l < d1) { d1 = l; o1 = d; h1 = spHash(i + c + 0.37); }
  }
  return vec4(sqrt(d1) * cs, h1, o1 * cs);
}
// a stone's colour (at midday's light): pale sandstone, warm ochre, rust, slate, olive, umber
vec3 stoneTone(float h) {
  return h < 0.2 ? vec3(0.74, 0.69, 0.56) : h < 0.4 ? vec3(0.62, 0.52, 0.34) : h < 0.55 ? vec3(0.6, 0.36, 0.24)
       : h < 0.72 ? vec3(0.4, 0.42, 0.4) : h < 0.88 ? vec3(0.46, 0.46, 0.28) : vec3(0.36, 0.28, 0.2);
}
// one layer of stones over col: round (a little oval), lit on their sunward side with a light top, a
// soft shadow cast beside them away from the sun; only in a share of the cells (dens)
vec3 stones(vec3 col, vec2 xz, float cs, float dens, vec3 hour, float bright, vec2 sd, float px, float light) {
  vec4 c = pebbleCell(xz, cs);
  if (fract(c.y * 13.7) > dens) return col;
  float sq = 0.75 + 0.25 * fract(c.y * 5.3);                 // oval: squashed along its own direction
  float an = c.y * 31.0;
  vec2 o = c.zw * mat2(cos(an), -sin(an), sin(an), cos(an));
  float d = length(vec2(o.x, o.y / sq));
  float r = cs * (0.26 + 0.16 * fract(c.y * 3.1));
  float side = dot(c.zw / max(length(c.zw), 1e-4), sd);
  float sh = (1.0 - smoothstep(r, r + 0.35 * r, d)) * smoothstep(0.0, 0.6, -side);
  col *= 1.0 - 0.3 * sh * light;
  float inS = 1.0 - smoothstep(r - px - 0.004, r, d);
  float t = clamp(d / r, 0.0, 1.0);
  vec3 st = stoneTone(c.y) * mix(vec3(1.0), hour, 0.35) * bright * (0.9 + 0.2 * fract(c.y * 17.0));
  st *= 0.9 + (0.42 * side * t - 0.14 * t * t) * light + 0.2 * (1.0 - t);
  return mix(col, st, inS);
}
// the bed at xz: silt with pebbles and a few larger stones on it, green weed in patches; px: a pixel's
// width there (m), so stones too small to see settle to their average; k: how much of it is stones
vec3 pebbleBed(vec2 xz, vec3 silt, float light, float px, float k) {
  vec3 hour = uBed / max(dot(uBed, vec3(0.3333)), 1e-3);
  float bright = dot(uBed, vec3(0.3333)) / 0.257 * light;
  vec2 sd = normalize(uSunDir.xz + vec2(1e-4));
  float patchN = sfbm(xz * 0.35 + 2.0);
  vec3 avg = vec3(0.52, 0.46, 0.34) * mix(vec3(1.0), hour, 0.35) * bright;
  // a clear pool's bed is light, sandy olive between its stones (the dark silt only where none lie)
  vec3 col = mix(silt, vec3(0.62, 0.58, 0.38) * mix(vec3(1.0), hour, 0.35) * bright * (0.85 + 0.3 * sfbm(xz * 1.3 + 5.0)), 0.6 * k);
  float dens = k * (0.25 + 0.7 * smoothstep(0.3, 0.7, patchN));
  float fs = 1.0 - smoothstep(0.01, 0.025, px), fb = 1.0 - smoothstep(0.03, 0.07, px);
  col = mix(mix(col, avg, 0.3 * dens), stones(col, xz + 7.3, 0.09, dens, hour, bright, sd, px, light), fs);
  col = mix(mix(col, avg, 0.2 * dens), stones(col, xz, 0.26, dens * 0.8, hour, bright, sd, px, light), fb);
  float weed = smoothstep(0.55, 0.75, sfbm(xz * 0.8 + 23.0));
  col = mix(col, vec3(0.25, 0.36, 0.16) * bright * (0.8 + 0.4 * spNoise(xz * 9.0)), weed * 0.55 * k);
  return col;
}

void main() {
#ifdef SNOW_DIP
  gl_FragDepth = gl_FragCoord.z;
#endif
  vec4 dyn = dynAt(vXZ);
  vec4 pf = paintAt(vXZ);
  vec3 mw = mowAt(vXZ, uMowP.y);
  float base = baseTone(pf.r, vN, dyn);
  float root = base - uLight.w * 0.9 + (1.0 - mw.x) * uMowP.z * 1.5;
  // the canopy's tone (where the blades thin out, the ground stands in for them) is the light at
  // the sward's top, not at its roots
  vec4 dynC = vec4(dyn.r, leafLight(lightAt(vXZ, 0.3)), dyn.ba);
  float sun = mix(0.2, 1.0, dynC.g);
  float canopy = baseTone(pf.r, vN, dynC) + uLight.z * 0.6 + sheenAt(pf, dynC, camDirXZ(vXZ)) * 0.7 * sun + dyn.r * uLight2.x * 0.5 * sun;
  float nz = nearZone(vXZ) * mix(0.35, 1.0, keepAt(vXZ));
  float k = mix(0.65, 1.0, 1.0 - farZone(vXZ)) * (1.0 - nz);
  // the ground under a fresh sowing keeps the old grass's colour and turns to the new species' as
  // its plants fill in (over the first 40% of their grow time)
  vec3 gs = groundSpecies(vXZ);
  float dom = gs.z > 0.5 ? gs.y : gs.x;
  // under a low carpet (clover) the gaps show its lower leaves, not the deep roots of a sward: nearly
  // the canopy's tone, so a clover patch is no darker (nor bluer) than the grass around it
  if (abs(spRow(dom, 4).z - 3.0) < 0.5) k = max(k, 0.8);
  // between the leaves it is turf: low blades and leaves over each other, in their neighbours' shade but
  // for flecks of sun; far off, where the ground stands in for the sward, the same as its top
  vec3 sa = normalize(vec3(-uSunDir.z, 0.0, uSunDir.x) + vec3(1e-5, 0.0, 0.0));
  float thru = mix(exp(-0.4 * mw.x * uLeaf.y / max(uSunDir.y, 0.5)), 0.62, k);
  float fleck = smoothstep(thru - 0.15, thru + 0.15, texture(uGrainT, vec2(dot(vWP, sa), dot(vWP, cross(uSunDir, sa))) * 0.77).r);
  float turf = texture(uGrainT, vXZ * 0.8).g - 0.5;
  float tone = mix(root, canopy, k) + brushRing(vXZ) * 0.22 + rayLift(vWP, dyn);
  tone += turf * 0.34 - fleck * dynC.g * uLight.y * uLeaf.x;
  float gx = clamp(tone, 0.002, 0.998);
  vec3 c = mix(texture(uLut, vec2(gx, lutY(spRow(gs.x, 2).x))).rgb, texture(uLut, vec2(gx, lutY(spRow(gs.y, 2).x))).rgb, gs.z);
  // a mown path through snow, or a raked groove in the sand, is a real trench (uSnowC.w m deep,
  // shallower in thin snow): traced per pixel (dipHit) so what was cut stands on its floor and its
  // walls hide what is behind them. Its edge is read smoothly.
  vec3 hp = vWP;
  bool cut = uSnowC.w > 0.0 && nearCleared(vXZ);
#ifdef SNOW_DIP
  hp = dipHit(cut);
  if (hp != vWP) {
    float k = length(hp - uCamPos) / length(vWP - uCamPos); // view depth grows along the ray in step
    float A = (uClip.y + uClip.x) / (uClip.y - uClip.x);
    gl_FragDepth = 0.5 * (A - (A - (2.0 * gl_FragCoord.z - 1.0)) / k) + 0.5;
  }
#endif
  vec2 xz = hp.xz;
  float px = length(fwidth(vXZ)); // the pixel's footprint on the ground (m)
  float gw = 0.0; // how much the cover glints here
  if (uSand.x > 0.0) {
    // the Dunes: all sand, lit per pixel by the land (so a crest's brink stays crisp), and the painter's
    // darker foreground
    float st = sandTone(xz, dyn, true);
    st += brushRing(xz) * 0.22 - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(hp - uCamPos)));
    c = texture(uLut, vec2(clamp(st, 0.002, 0.998), lutY(uSnowC.y))).rgb;
    gw = 0.8;
    // wet sand is darker: in a band a few centimetres over the oasis's water, below the line the water
    // stood at not long ago (still damp as it goes down), and all over in the rain
    if (uMarsh.x > 0.0) {
      float wetS = max(smoothstep(uMarsh.y + 0.14, uMarsh.y + 0.01, vWP.y), 0.8 * smoothstep(uOasisK.z + 0.04, uOasisK.z - 0.03, vWP.y));
      c *= mix(vec3(1.0), vec3(0.74, 0.72, 0.7), max(wetS, 0.45 * uOasisK.w));
    }
  } else if (uSnow.z > 0.0) {
    // snow on the ground, with the painter's darker foreground as the grass has; where a mower stroke
    // has just cleared it, it lies thin and the cut straw shows through; a mown path's walls tip the
    // light, and its floor sits a touch into the shade
    vec3 sn = normalize(mix(normalize(vN), vec3(0.0, 1.0, 0.0), 0.65 * uSnowW.z)); // the land, smoothed by the blanket
    vec3 cg = cutAt(xz, 0.06, cut);
    float cl = cg.x;
    if (cut) sn = normalize(sn + vec3(cg.y, 0.0, cg.z));
    float st = snowTone(xz, sn, dyn, pf, true) - 0.05 * cl - 0.5 * uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, length(hp - uCamPos)));
    st += rayLift(hp, dyn) + brushRing(xz) * 0.22;
    vec3 sc = texture(uLut, vec2(clamp(st, 0.002, 0.998), lutY(uSnowC.y))).rgb;
    // where it lies only a few cm deep (the tufts' hollows, in thin snow) the straw shows through
    float cov = smoothstep(0.015, 0.09, snowBlanket(xz, paintAt(xz).a, 0.5));
    c = mix(c, sc, uSnow.z * cov * (1.0 - 0.6 * cl));
    gw = uSnow.z * cov * (1.0 - cl);
  } else if (uMarsh.x > 0.0) {
    // the Marsh: the pools' beds are silt (olive-brown, mottled in soft dabs, lit by their slope and
    // shaded by cloud), and the mud along the water's edge and under the flooded grass is wet and darker.
    // The water over them is drawn after the scene (waterFrag).
    float h = vWP.y;
    float bed = smoothstep(uMarsh.z + 0.05, uMarsh.z - 0.04, h);
    float lit = 0.84 + (dot(normalize(vN), uSunDir) - 0.55) * 0.5 * uLight.x - (1.0 - dyn.g) * 0.22;
    vec3 silt = uBed * lit * (0.86 + 0.28 * sfbm(xz * 0.75 + 3.0));
    // and pebbles and stones over the silt (uMarsh.w: how many), out onto a pebbly shore a little
    // above the pools' lowest level
    if (uMarsh.w > 0.0) {
      float shoreB = smoothstep(uMarsh.z + 0.06 + 0.05 * sfbm(xz * 0.5 + 4.0), uMarsh.z - 0.01, h);
      silt = pebbleBed(xz, silt, clamp(lit / 0.84, 0.4, 1.3), length(fwidth(vXZ)), uMarsh.w);
      bed = max(bed, shoreB * uMarsh.w);
    }
    c = mix(c, silt, bed);
    float wet = smoothstep(uMarsh.y + 0.07, uMarsh.y + 0.005, h) * (1.0 - bed);
    c = mix(c, c * vec3(0.74, 0.78, 0.8), max(wet * 0.65, uRain.x * 0.35)); // the rain wets it all a little
  }
  // (once, not in each branch: the Direct3D compiler inlines every call, and the ground's compile time
  // grows much faster than its code)
  if (gw > 0.0) c += uSparkCol * glint(xz, hp, px, dyn.g) * gw;
  float edge = smoothstep(0.9, 1.0, length(vXZ - uGroundOrigin) / uGroundR);
  o = vec4(mix(c, uBg, max(fogAt(vWP), edge)), 1.0);
}
`

// ---- snowfall and flying sand: small dashes carried on the wind in a box around the focus ----------
// Each faces the camera and is drawn along its flight, in the cover's light. Drawn opaque with alpha
// to coverage, so they have depth. They move by how far the wind has carried them (uTravel), not by
// speed x time, so when the weather eases from a storm to calm they slow down rather than jump.
export const flakeVert = /* glsl */ `
in vec4 aFlake; // place in the box (x, z 0..1), height phase, size and speed
uniform float uFlakeT; // world time (for the swirl)
uniform vec4 uTravel;  // how far the wind has carried them (m at speed 1 of uGrain.z), how far they have fallen (m at speed 1 of uFlake.z), -, -
uniform vec4 uFlake;   // box width (m), height (m), fall speed (m/s), flake size (m)
uniform vec4 uFlake2;  // focus xyz, how many of the high ones are out (share of them: sand's dust, falling snow)
uniform float uStreak; // how far a driven flake smears along its flight (0 round .. 3)
uniform vec4 uGrain;   // 1 the Dunes' flying sand, 2 snow, 3 rain; hop height (m), speed (m/s), how many of the low ones are out (share of them: hopping sand, skimming snow, rain's splashes)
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
void main() {
  vUv = position.xy;
  vFog = 0.0;
  vTone = 0.0;
  vAlpha = 1.0;
  float ph = aFlake.w * 37.0;
  // each keeps its part for good (high: sand's dust, falling snow or rain; low: hopping sand, skimming
  // snow or rain's splashes), and is out while its part's share is above its own threshold, shrinking
  // away as it nears it: as the weather changes they thin or gather one by one, and none switches part
  bool high = fract(ph * 7.1) < (uGrain.x > 2.5 ? 0.8 : uGrain.x > 1.5 ? 0.65 : 0.5);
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
      float ground = max(texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r, uMarsh.y);
      float y = uFlake.y * (1.0 - fract(aFlake.z + uTravel.y * fk / uFlake.y));
      c = vec3(xz.x, ground + y, xz.y);
      vel = vec3(uWindDir.x * uGrain.z * fk, -uFlake.z * fk, uWindDir.y * uGrain.z * fk);
      // ~1/25 s of its fall, and about a pixel and a half wide wherever it is
      half_ = vec2(0.0018 + 0.00022 * length(c - uCamPos), length(vel) * 0.02);
      vAlpha = 0.55 * smoothstep(0.0, 0.25, y);
    } else {
      // a splash: each a droplet thrown up where a drop lands, a new spot every time (a short hop, then
      // gone until the next)
      float per = 0.5 + 0.4 * fract(ph * 2.9);
      float tt = uFlakeT / per + aFlake.z, cyc = floor(tt), a = fract(tt) * 2.2;
      if (a >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec2 h = fract(sin(vec2(cyc * 12.9898 + ph * 78.233, cyc * 39.346 + ph * 11.135)) * 43758.5453);
      xz = uFlake2.xz + (h - 0.5) * uFlake.x * 0.6;
      float ground = max(texture(uTerrain, (xz - uTerrRect.xy) / uTerrRect.zw).r, uMarsh.y);
      float ang = fract(ph * 5.7) * 6.2831853, Hh = uGrain.y * (0.4 + 0.6 * fract(ph * 1.9));
      vec2 out_ = vec2(cos(ang), sin(ang)) * 0.05 * a;
      c = vec3(xz.x + out_.x, ground + 0.005 + Hh * 4.0 * a * (1.0 - a), xz.y + out_.y);
      vel = vec3(out_.x, Hh * 4.0 * (1.0 - 2.0 * a), out_.y);
      half_ = vec2(0.004, 0.006 + 0.01 * abs(1.0 - 2.0 * a));
      vAlpha = 0.8;
    }
    float d = length(c - uCamPos);
    half_ *= smoothstep(2.0, 5.0, d) * clamp((dens - r) / 0.04, 0.0, 1.0);
    vec2 sv = vec2(dot(vel, camR), dot(vel, camU));
    vec2 dir = dot(sv, sv) > 1e-6 ? normalize(sv) : vec2(0.0, 1.0);
    vec2 q = dir * position.y * half_.y + vec2(dir.y, -dir.x) * position.x * half_.x;
    vec3 p = c + camR * q.x + camU * q.y;
    vFog = 0.75 * (1.0 - exp(-max(d - uLight2.w, 0.0) * uLight2.z));
    vTone = 0.9 + 0.08 * fract(ph * 5.3);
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
  vec3 p = c + (camR * q.x + camU * q.y) * s;
  vFog = 0.6 * (1.0 - exp(-max(d - uLight2.w, 0.0) * uLight2.z)); // lit, they hold out in the haze a little longer
  vTone = uGrain.x > 1.5 ? 0.88 + 0.1 * fract(ph * 5.3) : uGrain.x > 0.5 ? 0.72 + 0.16 * fract(ph * 5.3) : 0.93 + 0.06 * fract(ph * 5.3);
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
out vec4 o;
void main() {
  float a = 1.0 - smoothstep(0.5, 1.0, length(vUv));
  if (vAlpha < 1.0) a *= vAlpha; // rain: faint (snow and sand keep exactly their own)
  if (a <= 0.01) discard;
  vec3 c = texture(uLut, vec2(vTone, (uSnowC.y + 0.5) / uSpK.w)).rgb;
  o = vec4(mix(c, uBg, vFog), a);
}
`

// ---- fireflies: warm sparks drifting over the meadow at night ------------------------------------------
// Each wanders about its own spot in a disc around the focus, at 0.3-1.2 m over the grass, and glows on
// its own slow beat: a breath of light, then a rest. A camera-facing card with a bright core and a soft
// halo, added onto the scene (the glow pass spreads it further). uFire: the share of them out.
export const fireflyVert = NOISE + FIELDS + /* glsl */ `
in vec4 aFly; // four randoms
uniform float uTime;
uniform float uFire;  // how many are out (0..1, by the hour)
uniform vec4 uFlyC;   // focus xz, radius of the disc they keep to (m), card size (m)
out vec2 vQ;
out float vGlow;
out vec3 vCol;
void main() {
  vec4 h = aFly;
  float s1 = fract(h.z * 7.13 + h.y), s2 = fract(h.w * 3.71 + h.x), s3 = fract(h.y * 5.3 + h.z * 2.1);
  float out_ = 1.0 - smoothstep(uFire - 0.08, uFire, h.w);
  float a = h.x * 6.2831853, rr = sqrt(h.y) * uFlyC.z;
  vec2 home = uFlyC.xy + vec2(cos(a), sin(a)) * rr;
  vec2 wander = vec2(sin(uTime * (0.21 + 0.17 * s1) + s2 * 40.0) + 0.5 * sin(uTime * (0.53 + 0.3 * s3) + s1 * 13.0),
                     cos(uTime * (0.19 + 0.15 * s2) + s3 * 31.0) + 0.5 * cos(uTime * (0.47 + 0.2 * s1) + s2 * 17.0)) * 0.6;
  vec2 xz = home + wander;
  float y = terrainAt(xz).x + 0.3 + 0.9 * s3 + 0.15 * sin(uTime * (0.6 + 0.5 * s1) + s2 * 23.0);
  float per = 3.0 + 4.5 * s2;
  float ph = fract(uTime / per + h.x * 5.0);
  float beat = smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.25, 0.5, ph));
  vGlow = (0.08 + 0.92 * beat) * out_;
  // most are a yellow-green; a few run warmer, toward amber
  vCol = mix(vec3(0.82, 1.0, 0.42), vec3(1.0, 0.86, 0.45), smoothstep(0.6, 0.95, s1));
  vQ = position.xy;
  if (vGlow < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = vec3(xz.x, y, xz.y) + (camR * position.x + camU * position.y) * uFlyC.w;
  vGlow *= 1.0 - fogAt(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`
export const fireflyFrag = /* glsl */ `
in vec2 vQ;
in float vGlow;
in vec3 vCol;
out vec4 o;
void main() {
  float r2 = dot(vQ, vQ);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 70.0), halo = exp(-r2 * 7.0) * (1.0 - r2);
  vec3 c = vCol * (core * 1.6 + halo * 0.45) + vec3(1.0, 1.0, 0.85) * core * 0.8;
  o = vec4(c * vGlow, 1.0);
}
`
// the Marsh's rain: the same quads, drawn after the water's pass (so a streak over a pool shows the
// water behind it, not the bare bed), see-through, and hidden by hand where the scene stands in front
export const rainFrag = /* glsl */ `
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
  vec3 behind = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0).rgb;
  float bl = dot(behind, vec3(0.2126, 0.7152, 0.0722));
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
// Godray haze: each pixel's camera ray, from the eye to the surface it hits, is integrated through
// every beam's Gaussian profile in closed form (the squared distance to a beam axis is quadratic
// along the ray, so the integral is an erf). How much of the beams' light it meets (airFrag adds it).
const RAY_AIR = /* glsl */ `
uniform vec3 uSunDir;
uniform sampler2D uDyn;
uniform vec4 uDynRect;
uniform vec3 uCamPos;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uRayCol;
` + RAYS + /* glsl */ `
float erfa(float x) { return tanh(1.2027606 * x); }
// v: the ray, T: how far it runs (m)
float beamsAlong(vec3 v, float T) {
  if (uRayP.x <= 0.0) return 0.0;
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
  return sum * uRayP.x;
}
`
// full -> half resolution, CoC into alpha
export const cocFrag = COC + /* glsl */ `
uniform sampler2D uScene;
in vec2 vUv;
out vec4 o;
void main() {
  // the four full-res depths under this half-res pixel: keep the nearest, so thin near blades keep their blur
  vec2 t = 0.25 / vec2(textureSize(uDepth, 0)) * 2.0;
  float d = min(min(viewDepth(vUv + vec2(-t.x, -t.y)), viewDepth(vUv + vec2(t.x, -t.y))),
                min(viewDepth(vUv + vec2(-t.x, t.y)), viewDepth(vUv + vec2(t.x, t.y))));
  o = vec4(texture(uScene, vUv).rgb, cocAt(d, vUv));
}
`
// ---- the light in the air ---------------------------------------------------------------------------
// What the three references glow with: haze that the sun lights wherever nothing stands in its way. Each
// view ray is walked from the eye to the surface it meets, through the light field sheared along the sun
// (lightAt: the shadows of leaves, clouds, trees and dunes as they stand in the air, not only where they
// fall), so the pools of sun on the ground rise off it as soft shafts, and the air in the shade between
// them stays clear (a ray glows by the share of its way that lies in sun, so shade never greys over). The
// haze lies low, thins with height, hangs in slow uneven banks, thickens with distance past the focus (what
// is looked at stays clear), and glows most toward the sun. There it
// breaks into beams, as light through leaves and branches does: parallel shafts seen from one eye fan out
// from the sun, so they are drawn by the angle round the sun's axis at which a ray leaves the eye. The
// godrays are added to it. At a quarter of the resolution, in 12 steps a ray, each pixel of a 4 x 4 block
// starting a sixteenth of a step on from the last; airBlurFrag then averages each block, which takes the
// pattern out exactly and leaves 192 steps' worth of smoothness.
// rgb the light it adds, a how much of what lies behind it hides (less than it adds: light in the air
// brightens what is seen through it more than it hides it, so the leaves keep their drawing).
export const airFrag = COC + RAY_AIR + /* glsl */ `
uniform sampler2D uTerrain, uGrain;
uniform vec4 uTerrRect;
uniform vec2 uWindDir;
uniform int uOne;
uniform vec4 uAir;  // how much haze (1/m), the height it thins over (m), how much more it glows looking into the sun, how much of the light is the sun's own (0 the sky's, even everywhere .. 1)
uniform vec4 uAir2; // the ground's height at the focus (m), how far the wind has carried it (m), how uneven its banks are, the sky's share of its light
uniform vec4 uAir3; // how far the glow breaks into beams, their clock, how far off the focus is (m), -
uniform vec3 uAirSky; // the shaded air's colour (uRayCol: the sunlit air's)
in vec2 vUv;
out vec4 o;
int b2(ivec2 c) { return ((c.x ^ c.y) & 1) * 2 + (c.y & 1); }
void main() {
  vec4 q = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(q.xyz / q.w), v = normalize(mat3(uCamWorld) * dv);
  float T = min(viewDepth(vUv) / max(-dv.z, 1e-3), 60.0);
  // only from where the ray comes down into the haze
  float t0 = v.y < -1e-3 ? clamp((uAir2.x + 3.5 * uAir.y - uCamPos.y) / v.y, 0.0, T) : 0.0;
  ivec2 c = ivec2(gl_FragCoord.xy);
  float j = (float(b2(c & 1) * 4 + b2((c >> 1) & 1)) + 0.5) / 16.0;
  const int N = 12;
  float dt = (T - t0) / float(N), sun = 0.0, all = 0.0;
  vec2 sh = uSunDir.xz / max(uSunDir.y, 0.1);
  for (int i = 0; i < N * uOne; i++) {
    float t = t0 + (float(i) + j) * dt;
    vec3 p = uCamPos + v * t;
    float h = max(p.y - textureLod(uTerrain, (p.xz - uTerrRect.xy) / uTerrRect.zw, 0.0).r, 0.0);
    float n = textureLod(uGrain, (p.xz - uWindDir * uAir2.y) * 0.021 + p.y * 0.013, 0.0).a;
    float d = exp(-h / uAir.y) * mix(1.0, 0.25 + 1.5 * n, uAir2.z) * mix(0.15, 1.3, smoothstep(0.7, 1.9, t / uAir3.z));
    float l = textureLod(uDyn, (p.xz - sh * h - uDynRect.xy) / uDynRect.zw, 0.0).g;
    all += d;
    sun += d * mix(0.5, smoothstep(0.15, 0.95, l), uAir.w);
  }
  float share = sun / max(all, 1e-4); // how much of the way through the haze lies in the sun
  all *= dt;
  float s = max(dot(v, uSunDir), 0.0);
  float az = 0.5 + 0.5 * dot(normalize(v.xz + 1e-5), normalize(uSunDir.xz + 1e-5));
  az *= az;
  // the beams: broad ones and finer ones within them, each waxing and waning on its own
  vec3 e1 = normalize(vec3(-uSunDir.z, 0.0, uSunDir.x) + vec3(1e-5, 0.0, 0.0)), e2 = cross(uSunDir, e1);
  float th = atan(dot(v, e2), dot(v, e1)) / 6.2831853;
  float f = 0.62 * textureLod(uGrain, vec2(th * 3.0, 0.31 + uAir3.y * 0.004), 0.0).a
          + 0.38 * textureLod(uGrain, vec2(th * 9.0 + 0.4, 0.74 - uAir3.y * 0.006), 0.0).a;
  float fan = mix(1.0, 2.6 * smoothstep(0.42, 0.78, f), uAir3.x * az);
  float g = uAir.x * all * share * share * (0.2 + 0.8 * az + uAir.z * s * s * s) * fan;
  float lit = 1.0 - exp(-g - min(beamsAlong(v, T), 0.6));
  float veil = 1.0 - exp(-uAir.x * all * uAir2.w);
  o = vec4(uAirSky * veil * (1.0 - lit) + uRayCol * lit, veil + 0.6 * lit * (1.0 - veil));
}
`
export const airBlurFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
in vec2 vUv;
out vec4 o;
void main() {
  // (each read falls between four texels and averages them: 16 in all, each of the 16 starts once)
  o = 0.25 * (texture(uSrc, vUv + uTexel * vec2(-0.5, -0.5)) + texture(uSrc, vUv + uTexel * vec2(1.5, -0.5))
            + texture(uSrc, vUv + uTexel * vec2(-0.5, 1.5)) + texture(uSrc, vUv + uTexel * vec2(1.5, 1.5)));
}
`
// Scatter-as-gather disc blur at half resolution. A tap counts when its own blur disc reaches this
// pixel, so blurred foreground spreads over sharp things behind it. Taps farther than this pixel
// may spread no further than this pixel's own disc, so a sharp subject never gets haloed by the
// blurred background. Alpha returns how much nearer blur covers the pixel.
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
  o = vec4(acc / ws, clamp(nearW / float(N) * 2.5, 0.0, 1.0));
}
`
// ---- the painter's finish: glow, colour and the corners ------------------------------------------
// ref5's sunlit grass glows: light spills over its edges into the shade (bloom from the bright parts,
// in two widths, warm). A screen blend, so the glow lifts the darks it reaches but never clips the light.
// The bright pass reads the half-res scene, the light in the air over it, with a soft knee.
export const brightFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;  // the source's texel
uniform vec4 uBloomK; // threshold, knee, -, -
uniform sampler2D uAirTex;
in vec2 vUv;
out vec4 o;
void main() {
  vec3 c = 0.25 * (texture(uSrc, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture(uSrc, vUv + uTexel * vec2(0.5, -0.5)).rgb
                 + texture(uSrc, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture(uSrc, vUv + uTexel * vec2(0.5, 0.5)).rgb);
  vec4 air = texture(uAirTex, vUv);
  c = c * (1.0 - air.a) + air.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = clamp(l - uBloomK.x + uBloomK.y, 0.0, 2.0 * uBloomK.y);
  soft = soft * soft / (4.0 * uBloomK.y + 1e-4);
  o = vec4(c * max(soft, l - uBloomK.x) / max(l, 1e-4), 1.0);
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
// The finish is graded as a film is, in the hour's own colours (the keys in daylight.js):
//  - the glow spills from the light into the shade around it, but spares the light itself, so sunlit
//    grass keeps its strokes instead of washing to a pale sheet
//  - the painter's colour drift: over the land, in patches metres across, the hue leans a little
//    toward blue-green or toward yellow-green, as a painted field mixes many greens (the Ghibli
//    backgrounds); fixed to the land, so it never crawls
//  - a split tone: the darks lean toward the hour's shade colour, the lights toward its light colour,
//    which ties the grass, the water, the sand and the snow into one light
//  - colour, a gentle film contrast and a soft shoulder, so the brightest lights roll off into cream
//    instead of clipping to white
//  - the light from the sun's side: the side of the frame toward the sun (or the moon) glows a little
//    with its light, most when the view looks into it, as air and lens do against the light
//  - the corners settle into the hour's shade, and a fine canvas grain
const GRADE = /* glsl */ `
uniform sampler2D uBloom1, uBloom2; // the glow: a quarter-res and a wider eighth-res
uniform vec4 uGrade;     // glow strength, corner settle, canvas grain, saturation
uniform vec4 uGrade2;    // split tone, contrast, the shoulder (where it starts), colour drift (radians)
uniform vec4 uGrade3;    // the light from the sun's side, -, -, -
uniform vec3 uBloomTint; // the glow's colour (warm sunlight)
uniform vec3 uVigTint;   // what the corners lean toward (cool shade)
uniform vec3 uLift, uGain; // the colours the darks and the lights lean toward
uniform float uAspect;
uniform vec3 uSunDir;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uCamPos;
float gHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), u.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), u.x), u.y);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// the hue turned by a (radians) about the grey axis of YIQ: the value stays, the colour turns
vec3 turnHue(vec3 c, float a) {
  float y = dot(c, vec3(0.299, 0.587, 0.114));
  vec2 iq = vec2(dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312)));
  float cs = cos(a), sn = sin(a);
  iq = vec2(iq.x * cs - iq.y * sn, iq.x * sn + iq.y * cs);
  return vec3(y + 0.956 * iq.x + 0.621 * iq.y, y - 0.272 * iq.x - 0.647 * iq.y, y - 1.106 * iq.x + 1.703 * iq.y);
}
// wp: the world point under the pixel; dist: how far away it is
vec3 grade(vec3 col, vec2 uv, vec3 wp, float dist) {
  float l0 = luma(col);
  vec3 b = texture(uBloom1, uv).rgb * 0.6 + texture(uBloom2, uv).rgb * 0.85;
  b *= mix(1.0, 0.4, smoothstep(0.5, 0.95, l0));
  col = 1.0 - (1.0 - col) * (1.0 - clamp(b * uBloomTint * uGrade.x, 0.0, 1.0));
  if (uGrade2.w > 0.0) {
    float n = gNoise(wp.xz * 0.11) * 0.65 + gNoise(wp.xz * 0.29 + 7.1) * 0.35 - 0.5;
    col = max(turnHue(col, 2.0 * n * uGrade2.w * (1.0 - smoothstep(26.0, 44.0, dist))), 0.0);
  }
  // the light from the sun's side of the frame (the sun in the camera's own axes: x right, y up): more
  // light on what is there, and only a little in front of it, so the shade glows warmer but never greys
  vec2 q = (uv - 0.5) * vec2(uAspect, 1.0) / max(uAspect, 1.0) * 2.0;
  if (uGrade3.x > 0.0) {
    vec3 sv = transpose(mat3(uCamWorld)) * uSunDir;
    float sl = length(sv.xy);
    float g = smoothstep(-0.45, 1.05, dot(q, sv.xy / max(sl, 1e-3)));
    float ahead = clamp(0.55 - 0.6 * sv.z, 0.3, 1.0);
    float k = g * g * ahead * smoothstep(0.02, 0.3, sl) * uGrade3.x;
    col = col * (1.0 + uBloomTint * k * 0.8 * (1.0 - 0.75 * luma(col))) + uBloomTint * k * 0.12;
  }
  // (as a grader's lift and gain: each adds its tint's own colour, never more than the tint has, so a
  // blue shade colour can't turn the darks electric)
  float l = luma(col);
  col += uGrade2.x * ((uLift - luma(uLift)) * (1.0 - smoothstep(0.04, 0.5, l)) + (uGain - luma(uGain)) * smoothstep(0.45, 1.0, l));
  l = luma(col);
  float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b));
  float vib = 1.0 + 0.1 * (1.0 - smoothstep(0.1, 0.5, (mx - mn) / max(mx, 1e-3)));
  col = max(mix(vec3(l), col, uGrade.w * vib), 0.0);
  // past the shoulder the light rolls off (paper white lands on cream: 0.82 puts it at 0.93). Mostly the
  // whole colour together, by its strongest part, so bright gold stays gold; each part on its own would
  // turn it lemon, then white
  float s = min(uGrade2.z, 0.999);
  mx = max(col.r, max(col.g, col.b));
  if (mx > s) {
    vec3 whole = col * ((s + (1.0 - s) * (1.0 - exp((s - mx) / (1.0 - s)))) / mx);
    vec3 each = min(col, vec3(s)) + (1.0 - s) * (1.0 - exp(-max(col - s, 0.0) / (1.0 - s)));
    col = mix(whole, each, 0.3);
  }
  col = mix(col, col * col * (3.0 - 2.0 * col), uGrade2.y);
  // the corners settle into the hour's shade, as a painting's edges fall away from its lit middle
  float v = smoothstep(0.55, 1.45, length(q * vec2(0.9, 1.1)));
  col = mix(col, col * uVigTint, v * uGrade.y);
  // a fine canvas grain, fixed to the screen like the tooth of the paper
  col += (gHash(floor(gl_FragCoord.xy)) - 0.5) * uGrade.z;
  return col;
}
`
export const compositeFrag = COC + GRADE + /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uBlur;
uniform float uOn;
uniform float uDebug;
uniform vec4 uShimmer; // heat haze over the far sand: amount (px at 1080p), its clock, -, -
uniform sampler2D uAirTex; // the light in the air (airFrag)
in vec2 vUv;
out vec4 o;
void main() {
  // heat haze: the far ground wavers, in fine bands rising and drifting, nothing near the eye
  vec2 uv = vUv;
  if (uShimmer.x > 0.0) {
    float k = smoothstep(11.0, 26.0, viewDepth(vUv)) * uShimmer.x / 1080.0;
    float w = sin(vUv.y * 380.0 - uShimmer.y * 9.0 + sin(vUv.x * 37.0 + uShimmer.y * 1.3) * 2.5);
    uv += vec2(0.35 * sin(vUv.y * 170.0 + uShimmer.y * 4.0 + vUv.x * 23.0), w) * k;
  }
  vec4 s = texture(uScene, uv);
  float d = viewDepth(uv);
  float c = cocAt(d, uv);
  vec3 col = s.rgb;
  if (uOn > 0.5) {
    vec4 b = texture(uBlur, uv);
    col = mix(col, b.rgb, max(smoothstep(0.0, 0.18, abs(c)), b.a));
  }
  // (over what is bright already the light in the air covers rather than adds, so gold stays gold there and
  // doesn't burn out to lemon)
  vec4 air = texture(uAirTex, vUv);
  col = col * (1.0 - min(air.a * (1.0 + 0.7 * luma(col)), 1.0)) + air.rgb;
  // the world point under the pixel, for the colour drift laid over the land
  vec4 q4 = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(q4.xyz / q4.w);
  float dist = min(d / max(-dv.z, 1e-3), 120.0);
  col = grade(col, vUv, uCamPos + normalize(mat3(uCamWorld) * dv) * dist, dist);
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
export const waterFrag = COC + TERRAIN + /* glsl */ `
uniform sampler2D uScene;
uniform vec4 uFlow;      // the Stream: 1 if its water runs, how fast (× streamFlow), white water at its rocks, flecks carried on it
uniform sampler2D uLut;
uniform sampler2D uDyn;
uniform vec4 uDynRect;
uniform float uWaterRow;  // the water's ramp row, as a v coordinate
uniform mat4 uInvProj, uCamWorld, uViewProj;
uniform vec3 uCamPos, uSunDir, uBg, uSky, uRayCol;
uniform vec4 uMarsh;   // on, level (m), lowest level, -
uniform vec4 uWater;   // absorption (1/m), ripples, reflection face-on, reflection at a grazing view
uniform vec4 uWater2;  // wind (weather's), painted clouds in the reflected sky, steel (0 clear .. 1 grey under rain cloud), sun
uniform vec4 uRain;    // wet, glints, rain (0 none .. 1.2 a downpour), mist
uniform vec3 uBed;     // the silt under the water, at this hour
uniform vec4 uDrops;   // rings' strength, rain veils' strength, mist's strength, -
uniform sampler2D uRefl; // the scene from the camera's mirror image under the surface (clear where no land)
uniform mat4 uReflVP;     // that camera's view and projection
uniform sampler2D uTerrain; // the land's height (r), for how deep the water stands over its bed
uniform vec4 uTerrRect;
uniform vec4 uReflK;      // how much the land and reeds outweigh the sky in the mirror, -, -, -
uniform vec4 uClear;      // the clear water: sunlight on the bed, ripple light lines, sun sparkle, broken reflections
uniform sampler2D uWave; // the stirred water's height (waveSimFrag)
uniform vec4 uWaveRect;
uniform vec4 uWaveK2;  // how much its slopes tilt the surface, how much its crests catch the light, its texel (m), -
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

float wHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), u.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), u.x), u.y);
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
  float hx = waveH(xz + vec2(E, 0.0)) - waveH(xz - vec2(E, 0.0));
  float hz = waveH(xz + vec2(0.0, E)) - waveH(xz - vec2(0.0, E));
  return normalize(vec3(-hx * amp, 2.0 * E, -hz * amp));
}
vec3 ramp(float t) { return texture(uLut, vec2(clamp(t, 0.002, 0.998), uWaterRow)).rgb; }
float cloudsAt(vec2 p) { return wNoise(p) * 0.55 + wNoise(p * 2.1 + 5.3) * 0.3 + wNoise(p * 4.3 + 1.7) * 0.15; }
// the painted strokes laid in direction k (0..7: k x 22.5 degrees on the water): long along it and short
// across it, wavering (a slow warp, and octaves turned off the noise's grid, so it never shows as
// steps). x: the strokes on the mirror, y: the dashes of the sun's path
vec2 strokesAt(vec2 xz, float k) {
  float a = k * 0.3927;
  vec2 d = vec2(cos(a), sin(a));
  vec2 q = vec2(dot(xz, d), dot(xz, vec2(-d.y, d.x))) + vec2(13.7, 5.3) * k;
  q += vec2(0.6, 0.12) * (vec2(wNoise(xz * 0.7 + 21.0 + k * 3.1), wNoise(xz * 0.7 + 37.0 + k * 3.1)) - 0.5);
  float s = wNoise(vec2(q.x * 0.9, q.y * 7.0)) * 0.6 + wNoise(mat2(0.99, 0.12, -0.12, 0.99) * vec2(q.x * 2.2, q.y * 17.0) + 4.0) * 0.4;
  float dsh = wNoise(mat2(0.99, -0.1, 0.1, 0.99) * vec2(q.x * 2.8, q.y * 22.0) + 11.0);
  return vec2(s, dsh);
}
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
// how much light the bed at xz gathers (0..~1.5); fw: a pixel's width there (m): where the lines would
// be finer than a pixel or two they widen and fade, rather than flicker
float caustics(vec2 xz, float fw) {
  // (warped strongly, so the cells' borders bend into curves as light on a bed does)
  vec2 p = xz * 2.3 + 1.2 * (vec2(wNoise(xz * 2.0 + uTime * 0.22), wNoise(xz * 2.0 + 9.0 - uTime * 0.18)) - 0.5);
  float a = causticLayer(p, uTime * 0.9);
  float b = causticLayer(mat2(0.8, -0.6, 0.6, 0.8) * p * 1.4 + 4.0, uTime * 0.75 + 3.0);
  float w = 0.05 + fw * 2.3 * 1.5;   // the lines' half-width, in cells
  float l = (1.0 - smoothstep(0.0, w, a)) + 0.4 * (1.0 - smoothstep(0.0, w, b));
  return l * clamp(0.09 / w, 0.0, 1.0);
}
// thin light lines on the surface where the ripples catch the sky, as a painter flicks in a lake's
// surface: contours of a slowly drifting, warped field, in clusters (they come and go where the light
// catches). fw: a pixel's width there (m)
float rippleField(vec2 xz) {
  vec2 wd = uWindDir, wp = vec2(-wd.y, wd.x);
  vec2 q = vec2(dot(xz, wd), dot(xz, wp)) * 2.4;  // (round: the view's own foreshortening lays them across it)
  q += 0.8 * vec2(wNoise(q * 0.6 + 3.0 + uTime * 0.05), wNoise(q * 0.6 + 11.0 - uTime * 0.05));
  return wNoise(q - vec2(uTime * 0.6, 0.0)) * 0.7 + wNoise(q * 2.4 + vec2(-uTime * 0.9, 5.0)) * 0.3;
}
float rippleLines(vec2 xz, float fw) {
  const float E = 0.012;
  float f = rippleField(xz);
  vec2 gr = vec2(rippleField(xz + vec2(E, 0.0)) - f, rippleField(xz + vec2(0.0, E)) - f) / E;
  float d = abs(f - 0.56) / max(length(gr), 0.1);   // how far the contour is (m)
  float w = 0.005 + fw * 0.9;
  float line = 1.0 - smoothstep(w * 0.3, w, d);
  // broken into short squiggles: a finer noise cuts them, a broad one gathers them in clusters
  float cut = smoothstep(0.3, 0.45, wNoise(xz * 1.7 + uWindDir * uTime * 0.2 + 51.0));
  float pres = smoothstep(0.3, 0.65, wNoise(xz * 0.4 + uWindDir * uTime * 0.05 + 31.0));
  return line * cut * pres * clamp(0.014 / w, 0.0, 1.0);
}
// the sun glinting on the ripples: small four-pointed stars, each flashing a moment where a ripple's
// face turns the sun to the eye (mostly along the sun's path, a few anywhere in the sun). Placed on the
// screen, in cells, so each is drawn whole; one shows only where its spot is sunlit water
vec3 waterSparkle(vec3 col, float amt) {
  if (amt <= 0.0 || uWater2.w <= 0.0 || uSunDir.y <= 0.0) return col;
  vec2 res = vec2(textureSize(uScene, 0));
  vec2 px = vUv * res;
  float CS = 24.0 * res.y / 1080.0;
  vec2 id = floor(px / CS);
  float h = wHash(id * 1.71 + 0.53);
  float per = 0.8 + 1.3 * h;
  float tt = uTime / per + h * 5.0, cyc = floor(tt), a = fract(tt);
  if (a > 0.3) return col;
  vec2 hc = id * 0.731 + cyc * vec2(0.37, 0.61);
  vec2 sp = (id + 0.25 + 0.5 * vec2(wHash(hc + 1.3), wHash(hc + 2.9))) * CS;
  vec2 suv = sp / res;
  vec4 qs = uInvProj * vec4(suv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dvs = normalize(qs.xyz / qs.w);
  vec3 vs = normalize(mat3(uCamWorld) * dvs);
  if (vs.y > -1e-3) return col;
  float tS = (uMarsh.y - uCamPos.y) / vs.y;
  if (tS >= viewDepth(suv) / max(-dvs.z, 1e-4)) return col;   // land or a reed stands there
  vec3 Sp = uCamPos + vs * tS;
  vec3 rS = reflect(vs, waterNormal(Sp.xz, 7.0));
  float al = pow(max(dot(rS, uSunDir), 0.0), 5.0);
  if (wHash(hc + 4.7) > (0.05 + 0.8 * al) * amt * uWater2.w * uWater2.w) return col;
  vec2 duv = (Sp.xz - uDynRect.xy) / uDynRect.zw;
  float litS = smoothstep(0.55, 0.85, texture(uDyn, duv).g) * smoothstep(0.03, 0.15, uSunDir.y) * (1.0 - smoothstep(20.0, 34.0, tS));
  if (litS <= 0.0) return col;
  float life = sin(3.14159 * a / 0.3);
  vec2 d = (px - sp) / (CS * 0.42 * mix(1.0, 0.55, smoothstep(6.0, 24.0, tS)) * (0.5 + 0.5 * life));
  float core = 1.0 - smoothstep(0.06, 0.24, length(d));
  float rays = max((1.0 - smoothstep(0.0, 0.06, abs(d.y))) * (1.0 - smoothstep(0.05, 1.0, abs(d.x))),
                   (1.0 - smoothstep(0.0, 0.06, abs(d.x))) * (1.0 - smoothstep(0.05, 1.0, abs(d.y))));
  return mix(col, mix(uRayCol, vec3(1.0), 0.8), max(core, rays * 0.85) * life * litS);
}

// The Stream's white water (streamRock): where the current meets a rock, a bow of foam hugging its
// upstream side and white slashes torn past its flanks and carried off behind it; behind it a V of
// light ripple lines spreading downstream at about 20 degrees. x: how white, y: the V's light lines
vec2 riffles(vec2 xz, float fw) {
  vec2 acc = vec2(0.0);
  int i0 = int(floor(xz.x / 1.7));
  for (int k = -3; k <= 1; k++) {
    vec4 rk = streamRock(i0 + k);
    if (rk.w < 0.5) continue;
    vec2 rel = xz - rk.xy;
    if (dot(rel, rel) > 20.0) continue;
    vec2 fv = streamFlow(rk.xy) * uFlow.y;
    float sp = length(fv);
    vec2 t = fv / max(sp, 1e-3), nn = vec2(-t.y, t.x);
    float a = dot(rel, t), b = dot(rel, nn);
    // its waterline: where the water's level cuts its dome (as stoneVert shapes it); once the water rises
    // over it, it boils up over its top instead, fading as it goes deeper
    float hh = fract(rk.z * 41.7 + rk.x * 0.137);
    float top = uMarsh.z + 0.06 + 0.14 * hh, hu = rk.z * (0.55 + 0.25 * fract(hh * 3.1));
    float yy = (uMarsh.y - top + hu) / hu;
    float r = rk.z * 1.1 * sqrt(max(1.0 - yy * yy, 0.0)) + 0.015;
    float sub = uMarsh.y - top;
    if (sub > -0.005) {
      float g = 1.0 - smoothstep(0.02, 0.2, sub);
      float boil = (1.0 - smoothstep(0.3, 1.0, length((rel - t * rk.z * 0.5) / vec2(rk.z * 1.1)))) * smoothstep(0.3, 0.6, wNoise(rel * 9.0 - fv * uTime * 3.0 + float(i0 + k) * 7.0));
      float tail = (1.0 - smoothstep(rk.z * 0.4, rk.z * 0.9, abs(b))) * smoothstep(0.0, rk.z, a) * (1.0 - smoothstep(0.0, 0.5 + sp, a));
      tail *= smoothstep(0.4, 0.62, wNoise(vec2(a * 2.6 - uTime * sp * 3.2, b * 15.0) + float(i0 + k) * 13.1));
      acc.x += (boil + tail * 0.8) * g;
      continue;
    }
    float d = length(rel) - r;
    float up = 1.0 - smoothstep(-0.8, 0.5, a / r);
    // slashes: streaks torn off its flanks, long along the current and thin across it, racing past
    float sid = float(i0 + k) * 13.1;
    float slash = smoothstep(0.36, 0.6, wNoise(vec2(a * 2.6 - uTime * sp * 3.2, b * 15.0) + sid));
    slash = max(slash, 0.8 * smoothstep(0.45, 0.66, wNoise(vec2(a * 4.5 - uTime * sp * 5.5, b * 26.0) + sid + 5.0)));
    // the pillow of foam it pushes up on its upstream side, broken at its outer edge
    float bw = 0.03 + 0.16 * up * (0.6 + 0.4 * sp);
    float bow = (1.0 - smoothstep(bw * (0.4 + 0.6 * wNoise(vec2(atan(rel.y, rel.x) * 3.0, uTime * 2.0) + sid)), bw, d)) * step(-0.01, d);
    // the white water streaming off both flanks: widest just past it, tapering and breaking up behind
    float L = 0.5 + 1.4 * sp;
    float wid = r * (1.0 + 0.5 * smoothstep(0.0, L, a)) + 0.06;
    float side = (1.0 - smoothstep(wid * 0.55, wid, abs(b))) * smoothstep(-r * 0.9, -r * 0.2, a) * (1.0 - smoothstep(0.2 * L, L, a)) * step(0.0, d);
    side *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, r * 0.7, abs(b))) * smoothstep(r, 2.0 * r, a); // (calmer right behind it)
    acc.x += bow * (0.65 + 0.35 * slash) + side * slash;
    if (a > 0.0) {
      float vb = abs(b) - (r * 0.8 + a * 0.36);
      float w = 0.018 + fw;
      acc.y += (1.0 - smoothstep(w * 0.4, w, abs(vb))) * exp(-a * 0.7) * clamp(0.03 / w, 0.0, 1.0) * (0.6 + 0.4 * sin(a * 9.0 - uTime * 6.0));
    }
  }
  return min(acc, vec2(1.0));
}
// The Stream's flecks: small bits of foam and the odd leaf floating down, each in its own lane across
// the stream (0.3 m wide) at that lane's speed, turning a little as they go. rgb its colour (at
// midday's light), a how much it covers the pixel
vec4 flecks(vec2 xz, float fw) {
  vec3 s = streamAt(xz);
  if (abs(s.x) > s.y) return vec4(0.0);
  float lane = floor(s.x / 0.3), lc = (lane + 0.5) * 0.3;
  float q = min(abs(lc) / s.y, 1.0);
  float sp = 0.75 * (1.25 / s.y) * (1.0 - 0.75 * q * q) * uFlow.y;
  float u = xz.x - sp * 0.85 * uTime + lane * 3.7;
  float cell = floor(u / 1.3);
  float h = ihash(ivec2(int(cell), int(lane) + 300));
  if (h > 0.45 * uFlow.w) return vec4(0.0);
  float h2 = fract(h * 7.31), h3 = fract(h * 13.7);
  vec2 d = vec2(u - (cell + 0.25 + 0.5 * h2) * 1.3, s.x - lc - (h3 - 0.5) * 0.14);
  float an = h * 40.0 + uTime * (h2 - 0.5) * 0.8;
  d = mat2(cos(an), -sin(an), sin(an), cos(an)) * d;
  float aa = fw * 0.8 + 0.002;
  if (h3 < 0.3) {
    // a leaf: a pointed oval, green to autumn gold, a darker vein down it
    vec2 e = d / vec2(0.075, 0.034);
    float l = length(e) + 0.25 * abs(e.x) * e.x * e.x * 0.3;
    float m = 1.0 - smoothstep(1.0 - aa / 0.034, 1.0, l);
    vec3 c = mix(vec3(0.42, 0.52, 0.16), vec3(0.78, 0.55, 0.16), fract(h * 3.3)) * (1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.004 + aa, abs(d.y))));
    return vec4(c, m * clamp(0.03 / (fw + 1e-4), 0.0, 1.0));
  }
  // foam: a few small blobs clustered
  float m = 0.0;
  for (int j = 0; j < 3; j++) {
    vec2 o = (vec2(fract(h * 17.0 * float(j + 1)) * 2.0, fract(h * 29.0 * float(j + 1))) - vec2(1.0, 0.5)) * 0.1;
    float rr = 0.022 + 0.02 * fract(h * 5.0 * float(j + 2));
    m = max(m, 1.0 - smoothstep(rr - aa, rr, length(d - o)));
  }
  return vec4(vec3(0.95, 0.96, 0.94), m * 0.85 * clamp(0.025 / (fw + 1e-4), 0.0, 1.0));
}

// Rain on the water: in each cell of a grid (three, offset) a drop lands at its own spot and time, a
// new spot each time, and a ring runs out from it and fades. Each drop stays within its cell's
// neighbourhood, so only the four nearest cells are looked at. Returns the rings' slope (to tilt the
// surface by) in xy; z the rings' crests (catching the light), w the moment of impact (a bright dot).
vec4 dropRings(vec2 xz, float rate) {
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
      float env = (1.0 - age) * (1.0 - age) * exp(-x * x * 1500.0);
      float s = -sin(x * 110.0) * env;
      acc.xy += dd / max(dist, 1e-4) * s;
      acc.z += max(s, 0.0) + 0.6 * exp(-x * x * 6000.0) * (1.0 - age);
      acc.w += (1.0 - smoothstep(0.01, 0.03, dist)) * (1.0 - smoothstep(0.0, 0.1, age));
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
  col = mix(col, mix(uBg, vec3(1.0), 0.12), mist);
  // rain veils: fine slanting streaks in screen space, moving down, only far off and in the rain
  if (uRain.z > 0.0) {
    vec2 sp = vUv * vec2(textureSize(uScene, 0)) / float(textureSize(uScene, 0).y);
    float slant = -0.18 * uWindDir.x;
    vec2 g = vec2((sp.x + sp.y * slant) * 160.0, sp.y * 3.0 + uTime * 2.6);
    float st = smoothstep(0.55, 0.95, wNoise(g)) * wNoise(g * vec2(0.13, 0.5) + 3.0);
    vec2 g2 = vec2((sp.x + sp.y * slant) * 90.0 + 50.0, sp.y * 2.0 + uTime * 1.8);
    st += 0.7 * smoothstep(0.6, 0.95, wNoise(g2)) * wNoise(g2 * vec2(0.11, 0.4) + 8.0);
    float far = smoothstep(9.0, 40.0, d);
    col = mix(col, mix(uBg, vec3(1.0), 0.25), st * far * min(uRain.z, 1.2) * 0.35 * uDrops.y);
  }
  return col;
}

// drops left on the grass glinting in the sun (after rain most): small four-pointed stars (a bright
// core and short rays, as a painter flicks in sparkle), each flashing a moment at its own spot and then
// at another. Placed on the screen, in cells, so each is drawn whole wherever it falls; one shows only
// where its spot is sunlit grass, not too far off (the scene there, before the water)
vec3 dropGlints(vec3 col) {
  if (uRain.y <= 0.0 || uWater2.w <= 0.0 || uSunDir.y <= 0.0) return col;
  vec2 res = vec2(textureSize(uScene, 0));
  vec2 px = vUv * res;
  float CS = 40.0 * res.y / 1080.0; // cell size (px), the same share of the screen at any resolution
  vec2 id = floor(px / CS);
  float h = wHash(id * 1.37 + 0.37);
  float per = 1.4 + 1.6 * h;
  float tt = uTime / per + h * 7.0, cyc = floor(tt), a = fract(tt);
  if (a > 0.22) return col;                    // it flashes over the first part of its period
  vec2 hc = id * 0.913 + cyc * vec2(0.71, 0.29);
  if (wHash(hc + 3.3) > 0.6 * min(uRain.y, 1.5)) return col;
  vec2 sp = (id + 0.3 + 0.4 * vec2(wHash(hc + 1.1), wHash(hc + 2.2))) * CS;
  vec2 suv = sp / res;
  // the spot: grass (not the pools' dark beds), out of cloud shadow; on its darker blades a glint
  // stands out most, so they are not left out
  vec3 at = texture(uScene, suv).rgb;
  float d0 = viewDepth(suv);
  vec4 qs = uInvProj * vec4(suv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dvs = normalize(qs.xyz / qs.w);
  vec3 Ps = uCamPos + normalize(mat3(uCamWorld) * dvs) * d0 / max(-dvs.z, 1e-4);
  if (Ps.y < uMarsh.y + 0.01) return col;
  vec2 duv = (Ps.xz - uDynRect.xy) / uDynRect.zw;
  float shade = texture(uDyn, duv).g;
  float lit = smoothstep(0.3, 0.45, dot(at, vec3(0.2126, 0.7152, 0.0722))) * smoothstep(0.6, 0.9, shade) * (1.0 - smoothstep(18.0, 32.0, d0)) * smoothstep(0.02, 0.15, uSunDir.y); // and only in sunlight: none once the sun is low
  if (lit <= 0.0) return col;
  float life = sin(3.14159 * a / 0.22);
  vec2 d = (px - sp) / (CS * 0.36 * mix(1.0, 0.55, smoothstep(6.0, 24.0, d0)) * (0.6 + 0.4 * life));
  float core = 1.0 - smoothstep(0.06, 0.22, length(d));
  float rays = max((1.0 - smoothstep(0.0, 0.06, abs(d.y))) * (1.0 - smoothstep(0.05, 1.0, abs(d.x))),
                   (1.0 - smoothstep(0.0, 0.06, abs(d.x))) * (1.0 - smoothstep(0.05, 1.0, abs(d.y))));
  return mix(col, mix(uRayCol, vec3(1.0), 0.75), max(core, rays * 0.9) * life * lit);
}

void main() {
  vec4 sc = texture(uScene, vUv);
  o = sc;
  if (uMarsh.x <= 0.0) return;
  vec4 q = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(q.xyz / q.w);
  vec3 v = normalize(mat3(uCamWorld) * dv);
  float T = viewDepth(vUv) / max(-dv.z, 1e-4); // how far along the ray the scene lies
  float ts = v.y < -1e-3 ? (uMarsh.y - uCamPos.y) / v.y : -1.0; // and the water's surface
  // the scene stands above the water here (or the ray never meets it): only the air over it
  if (ts <= 0.0 || ts >= T) { o = vec4(marshAir(dropGlints(sc.rgb), v, T), 1.0); return; }
  vec3 S = uCamPos + v * ts;
  float path = min(T - ts, 20.0);              // through the water, to what lies under it
  // how deep the water stands here: over its bed, as the land lies under it (not to whatever the pixel
  // shows behind the surface: a reed's stem just under it would read as shore, and take the bank's
  // pale rim and shallow colour in a sleeve round every stem)
  vec4 land = texture(uTerrain, (S.xz - uTerrRect.xy) / uTerrRect.zw);
  float under = max(path * -v.y, uMarsh.y - land.r);
  // and roughly how far the shore is (m): the depth over the land's slope there. Where a downpour
  // floods flat grass a few centimetres deep, that is metres, not the shore's edge
  vec3 ln = normalize(land.gba);
  float shore = max(uMarsh.y - land.r, 0.0) / max(length(ln.xz) / max(ln.y, 0.05), 0.03);
  // how wide a pixel is on the water here (m): any detail finer than about two of them only flickers
  vec2 res = vec2(textureSize(uScene, 0));
  vec4 q1 = uInvProj * vec4((vUv + vec2(0.0, 1.0 / res.y)) * 2.0 - 1.0, 1.0, 1.0);
  float fw = length(normalize(q1.xyz / q1.w) - dv) * ts / max(-v.y, 0.04);
  // painted strokes: they break the reflections and the sun's path into dashes as a painter lays water
  // in, long across the view and short in depth. They are fixed on the water, drifting slowly downwind,
  // so they stay put as the view turns (once they were laid along the camera's axes, and swung round
  // the map's middle with every turn). The water holds them in eight directions 22.5 degrees apart
  // and shows the two lying most across the view, crossfaded, so they always run across it.
  // Faded out where they would be finer than a few pixels.
  vec2 sxz = S.xz - uWindDir * uTime * 0.06;
  float strokeK = 1.0 - smoothstep(0.012, 0.035, fw);
  float st = (atan(v.z, v.x) + 1.5708) / 0.3927;   // across the view, in steps of 22.5 degrees
  float sk = floor(st), sf = smoothstep(0.15, 0.85, st - sk);
  vec2 sA = strokesAt(sxz, mod(sk, 8.0)), sB = strokesAt(sxz, mod(sk + 1.0, 8.0));
  vec2 sAB = 0.5 + ((sA - 0.5) * (1.0 - sf) + (sB - 0.5) * sf) / sqrt((1.0 - sf) * (1.0 - sf) + sf * sf);
  float stroke = mix(0.5, sAB.x, strokeK);
  float dash = mix(0.5, sAB.y, strokeK);

  // the Stream's current: what drifts on its surface (ripples, light lines, the light on its bed) is
  // carried along it. Carried by time alone it would shear apart where the current is faster than beside
  // it, so it is read twice, each carried for only a while and then started afresh, half a period apart,
  // and the two are crossfaded (each fades out as it starts afresh): a flow map
  bool flowing = uFlow.x > 0.0;
  vec2 fv = flowing ? streamFlow(S.xz) * uFlow.y : vec2(0.0);
  const float FT = 1.2;
  float fa = fract(uTime / FT), fb = fract(uTime / FT + 0.5);
  float wa = 1.0 - abs(2.0 * fa - 1.0);
  vec2 oa = -fv * (fa - 0.5) * FT, ob = -fv * (fb - 0.5) * FT + vec2(7.3, 3.1);
  float fsp = min(length(fv) / 0.8, 1.6);
  // and in running water its ripples are drawn out along the current
  vec2 tf = fv / max(length(fv), 1e-3), nf = vec2(-tf.y, tf.x);
  #define ALONG(x) (tf * dot(x, tf) * 0.5 + nf * dot(x, nf) * 1.3)

  vec2 duv = (S.xz - uDynRect.xy) / uDynRect.zw;
  vec2 da = abs(duv - 0.5);
  float lit = mix(1.0, texture(uDyn, duv).g, 1.0 - smoothstep(0.45, 0.5, max(da.x, da.y))); // cloud shade on it
  float sun = uWater2.w;
  float steel = uWater2.z;
  // how bright the hour is (by its bed's light: 1 by day, 0 at night), for the sun's own effects: the
  // moon gathers no caustics and strikes no glints
  float dayK = smoothstep(0.45, 0.9, dot(uBed, vec3(0.3333)) / 0.257);

  // (what is under the water is laid in below, once the surface's tilt is known)

  // wind slicks: broad patches drifting downwind where gusts roughen the water (they catch more of the
  // sky, light, beside calm patches that mirror darker), as a painter lays the water in a few bands
  float slick = smoothstep(0.38, 0.72, wNoise(S.xz * vec2(0.11, 0.16) - uWindDir * uTime * 0.12 + 7.0));
  // the surface: ripples (rougher in the wind and in the slicks; fading into the distance, where they
  // would only shimmer)
  // rain pocks the water: rings near by; farther off, where they would be under a pixel, a fine
  // roughness that catches more of the sky
  float rf = (1.0 - smoothstep(14.0, 32.0, ts)) * uDrops.x;
  float amp = uWater.y * (0.3 + uWater2.x) * (0.45 + 1.1 * slick) * mix(1.0, 0.35, smoothstep(5.0, 28.0, ts));
  amp *= 1.0 + 1.5 * min(uRain.z, 1.2) * smoothstep(14.0, 32.0, ts);
  amp *= mix(1.0, 0.45, smoothstep(0.01, 0.04, fw));
  rf *= 1.0 - smoothstep(0.025, 0.05, fw); // the rings: only where a ring is several pixels wide
  // (a running stream is choppier, most where it runs fastest)
  amp *= 1.0 + 1.3 * fsp;
  vec3 n = flowing ? normalize(waterNormal(S.xz + oa, amp) * wa + waterNormal(S.xz + ob, amp) * (1.0 - wa)) : waterNormal(S.xz, amp);
  // (on the Dunes' oasis, blown sand dimples it as rain would: uDrops.w)
  float dRate = max(uRain.z * 0.8, uDrops.w);
  vec4 dr = dRate > 0.0 && rf > 0.0 ? dropRings(S.xz, min(dRate, 0.95)) : vec4(0.0);
  n = normalize(n - vec3(dr.x, 0.0, dr.y) * 0.45 * rf);
  // where the cursor stirred it: its rings and wake tilt the surface (so they show in the reflection)
  vec3 wv = waveAt(S.xz);
  n = normalize(n - vec3(wv.x, 0.0, wv.y) * uWaveK2.x);
  // what is under the water, through it: the bed, bent by the ripples (looked up where the surface's
  // tilt carries the ray on the bed; not where that lands on something standing over the water)
  vec3 B = uCamPos + v * T;
  vec2 uvB = vUv;
  {
    vec4 cb = uViewProj * vec4(B + vec3(n.x, 0.0, n.z) * min(under, 0.4) * 1.6, 1.0);
    vec2 u2 = cb.xy / cb.w * 0.5 + 0.5;
    vec4 q2 = uInvProj * vec4(u2 * 2.0 - 1.0, 1.0, 1.0);
    vec3 d2 = normalize(q2.xyz / q2.w);
    vec3 P2 = uCamPos + normalize(mat3(uCamWorld) * d2) * viewDepth(u2) / max(-d2.z, 1e-4);
    if (P2.y < uMarsh.y - 0.005) uvB = u2;
  }
  vec3 bedc = texture(uScene, uvB).rgb;
  // the sun's rippling light on it, strongest in the shallows, gone under cloud and as the sun sets
  float cK = uClear.x * dayK * sun * lit * (1.0 - steel) * smoothstep(0.0, 0.03, under) * exp(-under * 2.5) * smoothstep(0.03, 0.2, uSunDir.y);
  if (cK > 0.0) {
    float ca = (flowing ? caustics(B.xz + oa, fw) * wa + caustics(B.xz + ob, fw) * (1.0 - wa) : caustics(B.xz, fw)) * cK;
    bedc += bedc * ca * 1.1 + mix(uRayCol, vec3(1.0), 0.5) * ca * 0.1;
  }
  // a clear water by its depth: the bed shows through it, the water taking the reds first and the
  // blues last, as far as the eye looks through it (so the stones keep their contrast, only tinted and
  // darkened); the turquoise light the water itself scatters gathers over it, and only the deepest
  // middle goes to the deep teal (lit by the sky: lighter in the sun than under cloud)
  vec3 deep = ramp(0.22 + 0.2 * lit * sun);
  vec3 turq = ramp(0.5 + 0.15 * lit * sun);
  vec3 clear = ramp(0.6);
  vec3 tint = clear / max(dot(clear, vec3(0.3333)), 1e-3);
  vec3 trans = exp(-path * uWater.x * vec3(1.5, 0.5, 0.42));
  vec3 col = bedc * trans + turq * (1.0 - dot(trans, vec3(0.3333))) * 0.85;
  col = mix(col, deep, smoothstep(0.25, 0.55, under) * 0.85);

  vec3 r = reflect(v, n);
  r.y = max(r.y, 0.03);
  r = normalize(r);
  // the sky it reflects: the haze at the horizon, the sky overhead higher up (through the water's own
  // light, so it stays in the ramp's family), and soft clouds drifting
  vec3 sky = mix(mix(uBg, ramp(0.88), 0.5), uSky, smoothstep(0.04, 0.6, r.y));
  vec2 cp = r.xz / (r.y + 0.2) * 1.4 + uWindDir * uTime * 0.015;
  float cl = smoothstep(0.42, 0.78, cloudsAt(cp)) * uWater2.y * (1.0 - 0.7 * steel);
  sky = mix(sky, mix(ramp(0.97), vec3(1.0), 0.15), cl * 0.55);
  // what stands over the water: the mirrored scene (main.js renderReflection), looked up where the
  // rippled reflection carries the ray a metre and a half on (the unrippled ray lands back on the
  // surface point itself), so the ripples bend it; nudged sideways by the strokes and smeared down a
  // little, as a painter drags a reflection down. Where it meets no land, the sky.
  vec2 ub = reflUv(S + r * 1.4);
  ub.x += (stroke - 0.5) * 0.004 * strokeK;
  // where the ripples run (in the slicks most), they break it into dashes across the view: the bands
  // shift up and down against each other, and the sky shows in the gaps between them
  float brk = uClear.w * strokeK * (0.35 + 0.65 * slick);
  ub.y += (stroke - 0.5) * 0.018 * brk;
  vec4 rc = reflSmear(ub, 1.5 + 2.0 * strokeK + 40.0 * amp);
  rc *= mix(1.0, smoothstep(0.3, 0.6, stroke), min(0.6 * brk, 0.9));
  rc.rgb = max(mix(vec3(dot(rc.rgb, vec3(0.2126, 0.7152, 0.0722))), rc.rgb, 1.0 + 0.3 * min(uClear.w, 1.5)), 0.0); // (a little more colour)
  vec3 refl = sky * (1.0 - rc.a) + rc.rgb;
  // face-on the water shows what is under it, and the mirror grows toward a grazing view; in the
  // shallows at the edge it fades in over the first few centimetres
  float cosT = clamp(dot(-v, n), 0.0, 1.0);
  float F = mix(uWater.z, uWater.w, pow(1.0 - cosT, 3.0)) * (0.6 + 0.65 * slick) * smoothstep(0.0, 0.05, under);
  // the strokes lighten and darken the mirror a little, in bands; the water colours what it mirrors a
  // little with its own clear teal; over the shallows the mirror gives way so their jade shows
  refl *= 0.93 + 0.14 * stroke;
  refl = mix(refl, refl * tint, 0.3 * smoothstep(-0.05, 0.1, tint.b - tint.r)); // (only a cool tint: a warm one only muddies it)
  F *= mix(0.45, 1.0, smoothstep(0.02, 0.16, under));
  // the land and reeds it mirrors hold stronger than the sky does (a painter lays them in darker and
  // fuller: over the light teal they would otherwise only ghost)
  F = mix(F, min(1.0, F * 1.5 + 0.15), rc.a * uReflK.x);
  col = mix(col, refl, F);
  // the sun's path on the water: a broad lobe broken into short light dashes (no per-pixel sparkle)
  vec3 rs = reflect(v, normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.5)));
  float spath = pow(max(dot(rs, uSunDir), 0.0), 60.0);
  float sdash = smoothstep(0.55, 0.75, dash + 0.25 * spath);
  col = mix(col, mix(uRayCol, vec3(1.0), 0.45), min(spath * sdash * 1.4, 0.85) * lit * sun * step(0.0, uSunDir.y) * mix(0.35, 1.0, strokeK) * (1.0 - rc.a)); // (not where reeds or land stand in its way)
  // a light line where the water meets the bank (the meniscus catching the sky), wavering as a painted
  // line does, with a soft lighter band just inside it
  // (by the distance to the shore, so it stays a line however flat the land is)
  float rim = 0.05 + 0.05 * wNoise(S.xz * 2.3 + 3.0);
  col = mix(col, mix(sky, ramp(0.95), 0.4), (1.0 - smoothstep(0.012, rim, shore)) * 0.45);
  col = mix(col, mix(col, sky, 0.5), (1.0 - smoothstep(rim, rim * 5.0, shore)) * 0.25);
  // the rings' crests catch the light, and where a drop has just struck, a bright dot
  col = mix(col, mix(sky, ramp(0.97), 0.5), min(dr.z * 0.35, 0.5) * rf);
  col = mix(col, mix(ramp(0.98), vec3(1.0), 0.3), min(dr.w, 1.0) * 0.8 * rf);
  // the stirred water's steep faces catch the light
  float wc = length(wv.xy) * uWaveK2.y;
  col = mix(col, mix(sky, ramp(0.97), 0.5), clamp(wc * 0.5, 0.0, 0.4));
  // the ripples' light lines (fewer under rain cloud, none in the edge's first centimetres)
  if (uClear.y > 0.0) {
    // (in the water's own lightest colour, and faint once the sun is low: at sunset and at night a white
    // line would only stand out)
    float rl = (flowing ? rippleLines(ALONG(S.xz + oa), fw * 1.3) * wa + rippleLines(ALONG(S.xz + ob), fw * 1.3) * (1.0 - wa) : rippleLines(S.xz, fw)) * uClear.y * (0.45 + 0.4 * sun * lit) * (1.0 - 0.75 * steel) * smoothstep(0.01, 0.05, under);
    rl *= (0.25 + 0.75 * smoothstep(0.03, 0.3, uSunDir.y)) * mix(0.3, 1.0, dayK);
    col = mix(col, mix(sky, mix(ramp(0.98), vec3(1.0), 0.5 * smoothstep(0.1, 0.4, uSunDir.y)), 0.7), min(rl * 0.75, 0.9));
  }
  if (flowing) {
    // the Stream's white water at its rocks, foam streaking along its banks where it runs fast, and the
    // flecks it carries (all lit as the hour and the weather light the water)
    float light = mix(0.55, 1.0, sun * lit) * mix(0.35, 1.0, dayK);
    vec3 white = mix(mix(sky, vec3(1.0), 0.75), ramp(0.98), 0.25) * light;
    vec2 rf2 = riffles(S.xz, fw) * uFlow.z;
    col = mix(col, white, min(rf2.x, 1.0) * 0.92);
    col = mix(col, mix(sky, white, 0.5), min(rf2.y * 0.55, 0.6));
    vec2 qf = vec2(dot(S.xz + oa, tf), dot(S.xz + oa, vec2(-tf.y, tf.x))), qg = vec2(dot(S.xz + ob, tf), dot(S.xz + ob, vec2(-tf.y, tf.x)));
    float streak = smoothstep(0.5, 0.75, wNoise(qf * vec2(3.0, 18.0)) * wa + wNoise(qg * vec2(3.0, 18.0)) * (1.0 - wa));
    col = mix(col, white, (1.0 - smoothstep(0.01, 0.12, shore)) * streak * fsp * 0.6 * uFlow.z);
    vec4 fk = flecks(S.xz, fw);
    col = mix(col, fk.rgb * light * dot(uBed, vec3(0.3333)) / 0.257 * 1.1, fk.a);
  }
  col = waterSparkle(col, uClear.z * dayK);
  // under rain cloud the water greys toward steel
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, vec3(l) * vec3(0.96, 1.0, 1.04), steel * 0.4);
  float fog = 1.0 - exp(-max(ts - uLight2.w, 0.0) * uLight2.z);
  float edge = smoothstep(0.9, 1.0, length(S.xz - uGroundOrigin) / uGroundR);
  o = vec4(marshAir(mix(col, uBg, max(fog, edge)), v, ts), 1.0);
}
`
