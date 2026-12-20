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
`

// ---- bakes: fullscreen passes over a field window -------------------------------------------
// ---- pixel art --------------------------------------------------------------------------------------
// The finished frame (glow, grade and all) as pixel art. This pass draws one art pixel per fragment
// into a canvas that the browser scales up square: it averages the detail² frame texels the art pixel
// covers, finds the two nearest palette colours in OKLab, and picks between them with a 4x4 Bayer
// threshold by how far along from the nearest toward the second the colour lies. So a tone between two
// palette colours becomes a checker of the two, as a pixel artist mixes, and anything on a palette
// colour stays flat. `dither` 1 is the full mix; toward 0 it narrows to a hard step at the halfway point.
// `outline` darkens an art pixel that sits under a much lighter one (lit blade tips over shade, a petal
// against the grass): pixel art's dark edge, one palette step down.
export const pixelFrag = /* glsl */ `
uniform sampler2D uFinal; // the finished frame, detail x detail texels per art pixel
uniform int uSS;          // detail
uniform vec3 uPalLab[48];
uniform vec3 uPalRgb[48];
uniform int uPalN;
uniform vec4 uPixK;       // dither, outline, -, -
out vec4 o;
const int BAYER[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
vec3 toLab(vec3 c) {
  c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  vec3 lms = vec3(dot(c, vec3(0.4122214708, 0.5363325363, 0.0514459929)),
                  dot(c, vec3(0.2119034982, 0.6806995451, 0.1073969566)),
                  dot(c, vec3(0.0883024619, 0.2817188376, 0.6299787005)));
  lms = pow(max(lms, vec3(0.0)), vec3(1.0 / 3.0));
  return vec3(dot(lms, vec3(0.2104542553, 0.793617785, -0.0040720468)),
              dot(lms, vec3(1.9779984951, -2.428592205, 0.4505937099)),
              dot(lms, vec3(0.0259040371, 0.7827717662, -0.808675766)));
}
vec3 cell(ivec2 p) {
  ivec2 hi = textureSize(uFinal, 0) - 1;
  vec3 s = vec3(0.0);
  for (int j = 0; j < 4; j++) {
    if (j >= uSS) break;
    for (int i = 0; i < 4; i++) {
      if (i >= uSS) break;
      s += texelFetch(uFinal, min(p * uSS + ivec2(i, j), hi), 0).rgb;
    }
  }
  return s / float(uSS * uSS);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 lab = toLab(cell(p));
  if (uPixK.y > 0.0) {
    // a much lighter art pixel above: this one is an edge, so it steps down
    vec3 up = toLab(texelFetch(uFinal, min((p + ivec2(0, 1)) * uSS, textureSize(uFinal, 0) - 1), 0).rgb);
    lab.x -= smoothstep(0.1, 0.25, up.x - lab.x) * uPixK.y * 0.12;
  }
  float d1 = 1e9, d2 = 1e9;
  int a = 0, b = 0;
  for (int k = 0; k < 48; k++) {
    if (k >= uPalN) break;
    vec3 e = lab - uPalLab[k];
    e.yz *= 1.5; // hold hue a little harder than lightness
    float d = dot(e, e);
    if (d < d1) { d2 = d1; b = a; d1 = d; a = k; }
    else if (d < d2) { d2 = d; b = k; }
  }
  vec3 ab = uPalLab[b] - uPalLab[a];
  float f = clamp(dot(lab - uPalLab[a], ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
  f = clamp((f - 0.5) / max(uPixK.x, 1e-3) + 0.5, 0.0, 1.0);
  float th = (float(BAYER[(p.y & 3) * 4 + (p.x & 3)]) + 0.5) / 16.0;
  o = vec4(uPalRgb[f > th ? b : a], 1.0);
}
`
export const bakeVert = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

export const terrainBakeFrag = TERRAIN + /* glsl */ `
uniform vec4 uRect;
uniform float uTexel;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw;
  float e = uTexel;
  float hx = theight(p + vec2(e, 0.0)) - theight(p - vec2(e, 0.0));
  float hz = theight(p + vec2(0.0, e)) - theight(p - vec2(0.0, e));
  o = vec4(theight(p), normalize(vec3(-hx, 2.0 * e, -hz)));
}
`

// the painted colour field: big masses, mid variation, teal clusters (off by default), yellow
// flushes, streaks along the comb, plus hand painting (uHand, fixed edit window)
export const paintBakeFrag = NOISE + /* glsl */ `
uniform vec4 uRect;
uniform vec4 uEditRect;
uniform vec4 uPaintA; // largeScale, largeLo, largeHi, medScale
uniform vec4 uPaintB; // medAmt, darkScale, darkThresh, darkAmt
uniform vec4 uPaintC; // yellowScale, yellowThresh, yellowAmt, edge
uniform vec4 uStreak; // scale, amount, stretch, -
uniform vec4 uComb;   // base dir (rad), turn (rad), flow scale, -
uniform sampler2D uHand;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw;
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
  vec2 hu = (p - uEditRect.xy) / uEditRect.zw;
  if (all(greaterThan(hu, vec2(0.0))) && all(lessThan(hu, vec2(1.0)))) t += clamp(texture(uHand, hu).r, -0.6, 0.6);
  o = vec4(t, cd, 1.0);
}
`

// per frame: wind gusts (r) and cloud light (g, 1 = sunlit)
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
in vec2 vUv;
out vec4 o;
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
      float r = sz * (0.45 + 0.75 * hash12(c + 9.3));
      float open = smoothstep(0.15, 0.55, 0.5 + 0.5 * sin(t * (0.5 + 1.3 * h) * uCan2.z + h * 40.0));
      float d = length(l - ctr) / r;
      best = max(best, (1.0 - smoothstep(0.62, 1.0, d)) * mix(0.35, 1.0, open));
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
  float m = fbm(q * uCan.x + 41.0);
  // leafy outline: finer noise breaks the edge into clusters of leaves, finer still into single leaves
  float leaf = (vnoise(q * uCan.x * 6.0 + 3.0) - 0.5) * 0.65 + (vnoise(q * uCan.x * 17.0 + 9.0 + t * 0.15 * uCan2.z) - 0.5) * 0.35;
  m += leaf * uCan.w * 0.12;
  float shade = smoothstep(uCan.y - uCan.z, uCan.y + uCan.z, m);
  // gaps open up toward the thin edge of the canopy more than in its thick middle
  float thick = smoothstep(uCan.y, uCan.y + 0.12, m);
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
  o = vec4(g, 1.0 - shade, 0.0, 1.0);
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
uniform vec4 uWind;  // strength, flutter, -, -
uniform float uCombAmt;
uniform vec4 uSheen; // toward sun, toward camera, -, -
uniform sampler2D uSpField; // r old species + 1 (0 = the field's), g incoming + 1 (0 = none), b sown at
uniform sampler2D uSpTab;   // species table (species.js): 5 texels per species
uniform vec4 uSpK;          // the field's species, sprout jitter s, cut-to-sprout s, ramp rows
uniform float uWitherRow;

vec2 rectUv(vec2 xz, vec4 r) { return (xz - r.xy) / r.zw; }
float inside(vec2 uv, float m) { vec2 a = abs(uv - 0.5); return 1.0 - smoothstep(0.5 - m, 0.5, max(a.x, a.y)); }
vec4 terrainAt(vec2 xz) { return texture(uTerrain, rectUv(xz, uTerrRect)); }
vec4 paintAt(vec2 xz) {
  vec2 uv = rectUv(xz, uPaintRect);
  return mix(vec4(uPaintMean.x, uPaintMean.yz, 1.0), texture(uPaint, uv), inside(uv, 0.06));
}
vec4 dynAt(vec2 xz) {
  vec2 uv = rectUv(xz, uDynRect);
  return mix(vec4(0.3, 1.0, 0.0, 1.0), texture(uDyn, uv), inside(uv, 0.05));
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
`

// ---- blades ------------------------------------------------------------------------------
// position.x: -1..1 across the blade, position.y: 0 root .. 1 tip
export const bladeVert = NOISE + FIELDS + /* glsl */ `
in vec4 aRoot; // root xz on the tile, fan (outward from the clump centre) xz
in vec4 aSeed; // height, width, yaw, tone
in vec4 aClump; // clump centre xz on the tile, this blade's place in the clump's order (0..1), clump hash
uniform float uTime;
uniform vec4 uBlade;  // height, width, fan, taper
uniform vec4 uBlade2; // bend, heightVar, yawJitter, facing
uniform vec4 uPushK;  // strength, per-blade variety, -, -
uniform vec4 uShade;  // deep-blade amount, skew, near shade, near distance
uniform vec4 uTile;   // wrap centre xz, tile size, LOD mode (0 near, 1 far)
uniform vec2 uBladeK; // width, height multipliers (the far blades are wider)
out float vTone;
out float vFog;
flat out vec2 vRows; // ramp rows: the species', and the one it mixes toward (withering)
out float vMix;

void main() {
  vRows = vec2(0.0);
  vMix = 0.0;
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

  vec4 ter = terrainAt(r);
  vec4 dyn = dynAt(r);
  vec3 mw = mowAt(r, s1.x * (1.0 - s1.y));
  float grow = mw.x * (1.0 - pl.cut); // sowing cuts the old plant to stubble first

  // the mower cuts at one height whatever grows there
  float hf = mix(uMowP.x / s0.x, 1.0, grow);
  float H = uBlade.x * s0.x * (1.0 + (aSeed.x - 0.5) * 2.0 * uBlade2.y * s3.x) * hf * vis * uBladeK.y * lf * sink * tuft;

  // facing: mostly toward the camera so every blade shows its width (no aliasing slivers)
  vec2 cd = camDirXZ(r);
  float camYaw = atan(cd.y, cd.x);
  float yaw = mix(aSeed.z * 6.2831853, camYaw + (aSeed.z - 0.5) * uBlade2.z, uBlade2.w);
  vec2 side = vec2(-sin(yaw), cos(yaw));

  // lean: clump fan + comb + wind (steady + gust + flutter) + mower + the cursor's push
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 2.6 + along * 1.6 + aSeed.w * 6.2831853);
  vec4 pf = paintAt(r);
  // a young plant stands upright; its blades fan out as it fills in
  float fanG = smoothstep(0.3, 0.8, g);
  vec2 lean = aRoot.zw * uBlade.z * s0.z * fanG + pf.gb * uCombAmt * (0.75 + 0.5 * aSeed.y) * s0.z;
  lean += aRoot.zw * (s0.w + 0.7 * pl.wither);
  lean += uWindDir * uWind.x * s1.w * (0.2 + 0.9 * dyn.r + uWind.y * flutter);
  lean += mw.yz * (1.0 - grow);
  // each blade gives a little more or less and lags or leads a touch (from the push's rate of
  // change), so the parting isn't a perfect ring and the spring-back ripples rather than moves as one
  vec4 ps = pushAt(r);
  float give = 1.0 + (fract(aSeed.w * 5.31 + aSeed.x * 2.93) - 0.5) * uPushK.y;
  float lag = (fract(aSeed.z * 9.13 + aSeed.y * 4.71) - 0.5) * 0.06 * uPushK.y;
  vec2 lead = ps.zw * lag;
  float ll = length(lead);
  if (ll > 0.25) lead *= 0.25 / ll;
  lean += (ps.xy - lead) * give * uPushK.x;
  float l = length(lean);
  if (l > 1.25) lean *= 1.25 / l;

  float t = position.y;
  float bt = pow(t, uBlade2.x);
  vec3 p = vec3(r.x, ter.x, r.y);
  p.xz += lean * H * bt;
  // the blade drops as it leans; past a lean of ~0.6 (the cursor, the mower) it arcs over keeping its
  // length instead of stretching sideways
  float l2 = min(dot(lean, lean), 1.0);
  float drop = mix(0.42 * l2, 1.0 - sqrt(max(1.0 - min(l2, 0.96), 0.0)), smoothstep(0.36, 0.81, l2));
  p.y += H * t * (1.0 - drop * t);
  float w = uBlade.y * uBladeK.x * s0.y * (0.7 + 0.6 * aSeed.y) * pow(1.0 - t, uBlade.w * s3.y) * mix(0.6, 1.0, hf) * mix(0.4, 1.0, vis) * inversesqrt(keep) * mix(0.45, 1.0, lf);
  p.xz += side * position.x * w * 0.5;

  // tone: one value per blade from its root, then a base-to-tip gradient
  float tone = baseTone(pf.r, ter.yzw, dyn) + (aSeed.w - 0.5) * uLight2.y;
  tone += (1.0 - grow) * uMowP.z + dot(mw.yz, cd) * uMowP.w;
  float sun = mix(0.2, 1.0, dyn.g); // sheen, tip light and gust glints need direct sun
  tone += sheenAt(pf, dyn, cd) * (0.35 + 0.65 * t) * sun * s1.z;
  tone += (1.0 - lf) * 0.05; // a leaf still coming out of its sheath is paler
  tone -= uShade.x * pow(fract(aSeed.w * 7.13 + aSeed.y * 3.71 + aSeed.x * 1.37), uShade.y);
  float camDist = length(vec3(r.x, ter.x, r.y) - uCamPos);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
  tone += brushRing(r) * 0.22 + rayLift(vec3(r.x, ter.x, r.y), dyn);
  vTone = tone + t * uLight.z * mix(0.5, 1.0, dyn.g) + t * dyn.r * uLight2.x * sun - (1.0 - t) * (1.0 - t) * uLight.w * s3.w;
  vRows = vec2(s2.x, uWitherRow);
  vMix = pl.wither * mix(0.85, 0.4, pl.cut);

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
export const stalkVert = NOISE + FIELDS + /* glsl */ `
in vec4 aClump; // clump centre xz on the tile, clump hash, -
uniform float uTime;
uniform vec4 uBlade, uBlade2, uPushK, uShade, uTile;
out float vTone;
out float vFog;
flat out vec2 vRows;
out float vMix;
const float HEAD0 = 0.66;
// half-width of a head at u (0 its base .. 1 its tip), as a share of the head's full width
float headW(float kind, float u) {
  if (kind < 1.5) return pow(sin(3.14159 * u), 0.8) * 0.45;                      // spike: a slim spindle
  if (kind < 2.5) return sin(3.14159 * pow(u, 0.6));                               // open panicle
  if (kind < 3.5) return smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.78, u) * 0.6; // foxtail: a soft cylinder
  if (kind < 4.5) return pow(1.0 - u, 0.6) * smoothstep(0.0, 0.3, u) * 0.8;         // plume: full low, fine at the tip
  return sqrt(max(0.0, 1.0 - (2.0 * u - 1.0) * (2.0 * u - 1.0)));                  // globe: a round flower head
}
void none() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; vRows = vec2(0.0); vMix = 0.0; }
void main() {
  vec2 r = uTile.xy + mod(aClump.xy - uTile.xy + 0.5 * uTile.z, uTile.z) - 0.5 * uTile.z;
  float rnd = fract(aClump.z * 13.7 + 0.31);
  float vis = smoothstep(rnd * 0.7, rnd * 0.7 + 0.3, nearZone(r));
  float keep = keepAt(r);
  vis *= 1.0 - smoothstep(keep - 0.1, keep, fract(aClump.z * 31.7 + 0.53) * 0.92);
  if (vis <= 0.001) { none(); return; }
  Plant pl = plantAt(r);
  vec4 s2 = spRow(pl.id, 2);
  if (aClump.z >= s2.y) { none(); return; }
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s3 = spRow(pl.id, 3), s4 = spRow(pl.id, 4);
  vec3 mw = mowAt(r, s1.x * (1.0 - s1.y));
  float e = min(pl.age / s1.x, s1.y + (1.0 - s1.y) * mw.x);
  float stem = smoothstep(0.75, 0.86, e) * (1.0 - pl.wither) * (1.0 - pl.cut);
  if (stem < 0.002) { none(); return; }
  float head = smoothstep(0.84, 0.93, e), ripe = smoothstep(0.92, 1.0, e);
  float h2 = fract(aClump.z * 17.31 + 0.7);

  vec4 ter = terrainAt(r);
  vec4 dyn = dynAt(r);
  vec4 pf = paintAt(r);
  float H = uBlade.x * s0.x * s4.x * (0.88 + 0.24 * h2) * stem * mix(0.6, 1.0, vis);

  vec2 cd = camDirXZ(r);
  float yaw = atan(cd.y, cd.x) + (h2 - 0.5) * 0.6;
  vec2 side = vec2(-sin(yaw), cos(yaw));

  // a stalk is whippier than a leaf at the top: wind and the cursor move its head, and a ripe head
  // nods (away from the wind's side a little, and each its own way)
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 3.1 + along * 1.6 + h2 * 6.2831853);
  vec2 nodDir = normalize(uWindDir * 0.6 + vec2(cos(h2 * 40.0), sin(h2 * 40.0)) + vec2(1e-4));
  vec2 lean = pf.gb * uCombAmt * 0.35 * s0.z + nodDir * s4.y * ripe;
  lean += uWindDir * uWind.x * s1.w * (0.25 + 1.1 * dyn.r + 1.4 * uWind.y * flutter);
  lean += pushAt(r).xy * uPushK.x * 0.8;
  float l = length(lean);
  if (l > 1.1) lean *= 1.1 / l;

  float t = position.y;
  float bt = pow(t, 1.8);
  vec3 p = vec3(r.x, ter.x, r.y);
  p.xz += lean * H * bt;
  float l2 = min(dot(lean, lean), 1.0);
  p.y += H * t * (1.0 - 0.42 * l2 * t);
  float u = clamp((t - HEAD0) / (1.0 - HEAD0), 0.0, 1.0);
  float stemW = 0.014 * (1.0 - 0.4 * t);
  // spikelets: a panicle's outline steps in and out most, a plume's a little, a spike's barely
  float zig = mix(s2.z > 1.5 && s2.z < 2.5 ? 0.55 : s2.z > 4.5 ? 0.8 : s2.z > 3.5 ? 0.7 : s2.z < 1.5 ? 0.8 : 1.0, 1.0, position.z);
  // an open panicle is airy: narrower than its envelope; a globe is as wide as it is tall
  float size = s2.z > 4.5 ? 0.16 * H : s2.z > 1.5 && s2.z < 2.5 ? 0.03 : 0.045;
  float w = max(stemW, headW(s2.z, u) * size * zig * head * (t > HEAD0 ? 1.0 : 0.0)) * inversesqrt(keep) * mix(0.4, 1.0, vis);
  p.xz += side * position.x * w;

  float sun = mix(0.2, 1.0, dyn.g);
  float tone = baseTone(pf.r, ter.yzw, dyn) + (h2 - 0.5) * uLight2.y;
  tone += sheenAt(pf, dyn, cd) * (0.35 + 0.65 * t) * sun * s1.z;
  float camDist = length(vec3(r.x, ter.x, r.y) - uCamPos);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
  tone += rayLift(vec3(r.x, ter.x, r.y), dyn);
  // the head stands above the canopy in the open light: lighter than the leaves below it
  tone += t * uLight.z * mix(0.5, 1.0, dyn.g) * 1.3 + t * dyn.r * uLight2.x * sun - (1.0 - t) * (1.0 - t) * uLight.w * s3.w;
  // a clover head's lower florets are older, folding down and shaded under the fresh ones on top
  if (s2.z > 4.5) tone -= (1.0 - u) * 0.14 * step(HEAD0, t);
  vTone = tone;
  vRows = vec2(s2.x, s2.w);
  vMix = step(HEAD0 - 0.001, t) * (s2.z > 4.5 ? mix(0.3, 0.92, ripe) * smoothstep(0.0, 0.3, u) : mix(0.15, 0.8, ripe));

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

// ---- clover: trefoil leaves on runners --------------------------------------------------------------
// Three leaves per plant: one at its centre, then one out along each of two runners as the plant
// spreads (white clover creeps over the ground on stolons and puts up a leaf at each node). A leaf comes
// up folded, its leaflets pressed upward together on a short stalk, then the stalk lengthens and the
// leaflets open out flat (centre leaf 4-30% of the grow time, the runners' 30-55% and 50-75%). The
// flowers are seed stalks with a round head (75-100%). Leaves lie nearly flat and tip a little toward
// the camera (posture) so they read from above; each has a paler centre, the white clover's chevron.
// The mower takes the leaves that stand above its height; they come back folded and open again as the
// plant regrows from its runners.
export const trefoilVert = NOISE + FIELDS + /* glsl */ `
in vec4 aClump; // clump centre xz on the tile, leaf's place (0, 1/3, 2/3), clump hash
in vec4 aLeaf;  // runner direction, how far out along it, the leaf's own turn, jitter
uniform float uTime;
uniform vec4 uBlade, uBlade2, uPushK, uShade, uTile;
out float vTone;
out float vFog;
flat out vec2 vRows;
out float vMix;
void none() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; vRows = vec2(0.0); vMix = 0.0; }
void main() {
  vec2 c = uTile.xy + mod(aClump.xy - uTile.xy + 0.5 * uTile.z, uTile.z) - 0.5 * uTile.z;
  float rnd = fract(aClump.w * 13.7 + aLeaf.w * 3.1 + 0.31);
  float vis = smoothstep(rnd * 0.7, rnd * 0.7 + 0.3, nearZone(c));
  float keep = keepAt(c);
  vis *= 1.0 - smoothstep(keep - 0.1, keep, fract(aClump.w * 31.7 + aLeaf.w * 7.7 + 0.53) * 0.92);
  if (vis <= 0.001) { none(); return; }
  Plant pl = plantAt(c);
  vec4 s4 = spRow(pl.id, 4);
  if (abs(s4.z - 3.0) > 0.5) { none(); return; }
  vec4 s0 = spRow(pl.id, 0), s1 = spRow(pl.id, 1), s2 = spRow(pl.id, 2);
  float g = pl.age / s1.x;
  float k = aClump.z * 3.0;
  float st = k < 0.5 ? 0.04 : k < 1.5 ? 0.3 : 0.5;
  // the runner reaches the node first, then the leaf comes up there and opens
  float reach = smoothstep(st - 0.12, st, g);
  float u = smoothstep(st, st + 0.25, g);
  if (u <= 0.001) { none(); return; }
  vec2 rd = vec2(cos(aLeaf.x), sin(aLeaf.x));
  vec2 r = c + rd * aLeaf.y * reach * (0.85 + 0.3 * s0.y);

  vec4 ter = terrainAt(r);
  vec4 dyn = dynAt(r);
  vec4 pf = paintAt(r);
  vec3 mw = mowAt(r, s1.x * (1.0 - s1.y));
  float sink = 1.0 - mix(0.55, 1.0, pl.cut) * pl.wither;
  // the leaf: its stalk's height and its size, both growing as it opens
  float Hfull = uBlade.x * s0.x * (0.65 + 0.5 * aLeaf.w) * (k < 0.5 ? 1.0 : 0.85);
  float cut = uMowP.x * uBlade.x;
  // a leaf standing above the mower's height was taken: it comes back folded and opens again
  if (Hfull > cut) u *= mix(0.15, 1.0, mw.x * (1.0 - pl.cut));
  float H = Hfull * mix(0.2, 1.0, u) * sink * mix(0.6, 1.0, vis);
  float L = 0.075 * s0.y * (0.85 + 0.3 * fract(aLeaf.w * 7.3)) * mix(0.3, 1.0, u) * inversesqrt(keep) * mix(0.4, 1.0, vis);

  // wind and the cursor's push carry the leaf over on its stalk
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 2.2 + along * 1.6 + aLeaf.w * 6.2831853);
  vec2 lean = uWindDir * uWind.x * s1.w * (0.15 + 0.7 * dyn.r + uWind.y * flutter) + pushAt(r).xy * uPushK.x * 0.7;
  lean += rd * 0.25 * pl.wither;
  float ll = length(lean);
  if (ll > 0.9) lean *= 0.9 / ll;
  vec3 top = vec3(r.x + lean.x * H * 0.6, ter.x + H * (1.0 - 0.3 * dot(lean, lean)), r.y + lean.y * H * 0.6);

  vec2 cd = camDirXZ(r);
  vec3 p;
  float band = 0.0;
  if (position.z > 2.5) {
    // the leaf's stalk: a thin card from the ground to the leaf, facing the camera
    vec2 side = vec2(-cd.y, cd.x);
    vec3 base = vec3(r.x, ter.x, r.y);
    p = mix(base, top, position.y);
    p.xz += side * position.x * 0.006;
  } else {
    // a leaflet: along its midrib from the leaf's centre, folded up toward the others while young,
    // nearly flat once open (a slight cup), trembling a little in the wind
    float a = aLeaf.z + position.z * 2.0943951;
    vec2 ax = vec2(cos(a), sin(a)), ac = vec2(-ax.y, ax.x);
    float fold = mix(1.25, 0.12, u) + 0.06 * flutter * uWind.x + 0.5 * pl.wither;
    vec3 dir = vec3(ax.x * cos(fold), sin(fold), ax.y * cos(fold));
    p = top + dir * position.y * L + vec3(ac.x, 0.0, ac.y) * position.x * L * 0.62 * mix(0.55, 1.0, u);
    // the whole leaf tips toward the camera so its face reads from the game's view
    p.y -= dot(p.xz - top.xz, cd) * 0.55 * s0.z;
    band = max(0.0, 1.0 - 2.2 * length(vec2(position.x, position.y - 0.5)));
  }

  // tone: the canopy's, as an upper blade has it (a leaf faces the sky), a paler centre band,
  // paler while it opens; the stalk darker
  float sun = mix(0.2, 1.0, dyn.g);
  float tone = baseTone(pf.r, ter.yzw, dyn) + (fract(aLeaf.w * 5.31) - 0.5) * uLight2.y * 1.2;
  tone += uLight.z * mix(0.5, 1.0, dyn.g) * 0.85 + band * 0.07 * sun + (1.0 - u) * 0.05;
  tone += sheenAt(pf, dyn, cd) * 0.6 * sun * s1.z;
  tone -= position.z > 2.5 ? 0.12 : 0.0;
  float camDist = length(top - uCamPos);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
  tone += brushRing(r) * 0.22 + rayLift(vec3(r.x, ter.x, r.y), dyn);
  vTone = tone;
  vRows = vec2(s2.x, uWitherRow);
  vMix = pl.wither * 0.85;

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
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
export const clipVert = FIELDS + /* glsl */ `
in vec3 iPos;   // centre
in vec4 iQuat;  // orientation
in vec4 iShape; // length, width, scale, tone offset
in vec3 iExtra; // where along the blade the piece starts (t0), 1 = a top / 0 = a fleck, ramp row
uniform vec4 uBlade; // height, width, fan, taper
uniform vec4 uShade; // deep-blade amount, skew, near shade, near distance
out float vTone;
out float vFog;
flat out vec2 vRows;
out float vMix;
vec3 qrot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  float len = iShape.x * iShape.z, wid = iShape.y * iShape.z;
  bool top = iExtra.y > 0.5;
  float t = top ? mix(iExtra.x, 1.0, position.y) : iExtra.x + 0.3 * position.y; // place on the blade
  float across = top ? pow(max(1.0 - t, 0.0), uBlade.w) : 1.0 - 0.45 * position.y;
  vec3 lp = vec3(position.x * wid * 0.5 * across, (position.y - 0.5) * len, 0.0);
  vec3 wp = iPos + qrot(iQuat, lp);
  vec2 xz = iPos.xz;
  vec4 ter = terrainAt(xz);
  vec4 dyn = dynAt(xz);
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
  vec3 n = qrot(iQuat, vec3(0.0, 0.0, 1.0));
  tone += (abs(dot(n, uSunDir)) - 0.5) * (top ? 0.04 : 0.1) * sun;
  vTone = tone + rayLift(iPos, dyn);
  vRows = vec2(iExtra.z, 0.0);
  vMix = 0.0;
  vFog = fogAt(wp);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`

// colour from the ramp
export const toneFrag = /* glsl */ `
uniform sampler2D uLut;
uniform vec3 uBg;
uniform vec4 uSpK; // w: rows in the ramp texture
in float vTone;
in float vFog;
flat in vec2 vRows; // the species' row and the one it mixes toward by vMix (a head, withering)
in float vMix;
out vec4 o;
void main() {
  float x = clamp(vTone, 0.002, 0.998);
  vec3 c = texture(uLut, vec2(x, (vRows.x + 0.5) / uSpK.w)).rgb;
  if (vMix > 0.001) c = mix(c, texture(uLut, vec2(x, (vRows.y + 0.5) / uSpK.w)).rgb, vMix);
  o = vec4(mix(c, uBg, vFog), 1.0);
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
export const groundFrag = FIELDS + /* glsl */ `
uniform sampler2D uLut;
uniform vec2 uGroundOrigin;
uniform float uGroundR;
uniform vec3 uBg;
in vec2 vXZ;
in vec3 vN;
in vec3 vWP;
out vec4 o;
void main() {
  vec4 dyn = dynAt(vXZ);
  vec4 pf = paintAt(vXZ);
  vec3 mw = mowAt(vXZ, uMowP.y);
  float base = baseTone(pf.r, vN, dyn);
  float root = base - uLight.w * 0.9 + (1.0 - mw.x) * uMowP.z * 1.5;
  float sun = mix(0.2, 1.0, dyn.g);
  float canopy = base + uLight.z * 0.6 + sheenAt(pf, dyn, camDirXZ(vXZ)) * 0.7 * sun + dyn.r * uLight2.x * 0.5 * sun;
  float nz = nearZone(vXZ) * mix(0.35, 1.0, keepAt(vXZ));
  float k = mix(0.65, 1.0, 1.0 - farZone(vXZ)) * (1.0 - nz);
  // the ground under a fresh sowing keeps the old grass's colour and turns to the new species' as
  // its plants fill in (over the first 40% of their grow time)
  vec3 gs = groundSpecies(vXZ);
  float dom = gs.z > 0.5 ? gs.y : gs.x;
  // under a low carpet (clover) the gaps show its lower leaves in shade, not the deep roots of a sward
  if (abs(spRow(dom, 4).z - 3.0) < 0.5) k = max(k, 0.5);
  float tone = mix(root, canopy, k) + brushRing(vXZ) * 0.22 + rayLift(vWP, dyn);
  float gx = clamp(tone, 0.002, 0.998);
  vec3 c = mix(texture(uLut, vec2(gx, lutY(spRow(gs.x, 2).x))).rgb, texture(uLut, vec2(gx, lutY(spRow(gs.y, 2).x))).rgb, gs.z);
  float edge = smoothstep(0.9, 1.0, length(vXZ - uGroundOrigin) / uGroundR);
  o = vec4(mix(c, uBg, max(fogAt(vWP), edge)), 1.0);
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
  float d = min(min(viewDepth(vUv + vec2(-t.x, -t.y)), viewDepth(vUv + vec2(t.x, -t.y))),
                min(viewDepth(vUv + vec2(-t.x, t.y)), viewDepth(vUv + vec2(t.x, t.y))));
  o = vec4(withRays(texture(uScene, vUv).rgb, vUv, d), cocAt(d, vUv));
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
// The bright pass reads the half-res scene (godray haze included) with a soft knee.
export const brightFrag = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;  // the source's texel
uniform vec4 uBloomK; // threshold, knee, -, -
in vec2 vUv;
out vec4 o;
void main() {
  vec3 c = 0.25 * (texture(uSrc, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture(uSrc, vUv + uTexel * vec2(0.5, -0.5)).rgb
                 + texture(uSrc, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture(uSrc, vUv + uTexel * vec2(0.5, 0.5)).rgb);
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
  col = max(mix(vec3(l), col, uGrade.w), 0.0);
  // the corners settle into cool shade, as a painting's edges fall away from its lit middle
  vec2 q = (uv - 0.5) * vec2(uAspect, 1.0) / max(uAspect, 1.0) * 2.0;
  float v = smoothstep(0.55, 1.45, length(q * vec2(0.9, 1.1)));
  col = mix(col, col * uVigTint, v * uGrade.y);
  // a fine canvas grain, fixed to the screen like the tooth of the paper
  col += (gHash(floor(gl_FragCoord.xy)) - 0.5) * uGrade.z;
  return col;
}
`
export const compositeFrag = COC + RAY_AIR + GRADE + /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uBlur;
uniform float uOn;
uniform float uDebug;
in vec2 vUv;
out vec4 o;
void main() {
  vec4 s = texture(uScene, vUv);
  float d = viewDepth(vUv);
  float c = cocAt(d, vUv);
  vec3 col = withRays(s.rgb, vUv, d);
  if (uOn > 0.5) {
    vec4 b = texture(uBlur, vUv);
    col = mix(col, b.rgb, max(smoothstep(0.0, 0.18, abs(c)), b.a));
  }
  col = grade(col, vUv);
  if (uDebug > 0.5) col = mix(col, c < 0.0 ? vec3(0.25, 0.45, 1.0) : vec3(1.0, 0.45, 0.2), abs(c) * 0.75);
  o = vec4(col, 1.0);
}
`
