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
in vec2 vUv;
out vec4 o;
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
    vec2 c = (vec2(hash12(vec2(fi, 3.7)), hash12(vec2(fi, 9.1))) - 0.5) * D + d * uTime * uCloud.z;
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
      r *= 1.0 + uCloud2.z * sin(uTime * 0.35 + float(j) * 1.7 + fi * 2.3);
      cs = smin(cs, length(l - on) - r, R * 0.08);
    }
    s = min(s, cs);
  }
  return s + (fbm(p * 0.9 - d * uTime * uCloud.z) - 0.5) * uCloud2.y;
}
void main() {
  vec2 p = uRect.xy + vUv * uRect.zw;
  vec2 d = uWindDir, pd = vec2(-d.y, d.x);
  float along = dot(p, d), across = dot(p, pd);
  float g = fbm(vec2(along * uGust.x - uTime * uGust.y, across * uGust.x * 0.45 + uTime * 0.02));
  g = smoothstep(0.32, 0.78, g);
  float shade = uCloud2.x > 0.5 ? 1.0 - smoothstep(-uCloud.w, uCloud.w, cloudSdf(p, d)) : 0.0;
  o = vec4(g, 1.0 - shade * uCloudDensity, 0.0, 1.0);
}
`

// ---- GPU brushes into the edit textures --------------------------------------------------------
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
uniform vec4 uPaintRect, uDynRect, uTerrRect, uEditRect;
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
vec3 mowAt(vec2 xz) {
  vec2 uv = rectUv(xz, uEditRect);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec3(1.0, 0.0, 0.0);
  vec4 m = texture(uMow, uv);
  float cut = clamp((m.a - uNow) / max(uMowP.y, 1e-3), 0.0, 1.0);
  return vec3(smoothstep(0.0, 1.0, 1.0 - cut), m.rg);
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
uniform float uTime;
uniform vec4 uBlade;  // height, width, fan, taper
uniform vec4 uBlade2; // bend, heightVar, yawJitter, facing
uniform vec4 uCursor; // xz, strength, radius
uniform vec4 uShade;  // deep-blade amount, skew, near shade, near distance
uniform vec4 uTile;   // wrap centre xz, tile size, LOD mode (0 near, 1 far)
uniform vec2 uBladeK; // width, height multipliers (the far blades are wider)
out float vTone;
out float vFog;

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
  if (vis <= 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTone = 0.0; vFog = 0.0; return; }

  vec4 ter = terrainAt(r);
  vec4 dyn = dynAt(r);
  vec3 mw = mowAt(r);
  float grow = mw.x;

  float hf = mix(uMowP.x, 1.0, grow);
  float H = uBlade.x * (1.0 + (aSeed.x - 0.5) * 2.0 * uBlade2.y) * hf * vis * uBladeK.y;

  // facing: mostly toward the camera so every blade shows its width (no aliasing slivers)
  vec2 cd = camDirXZ(r);
  float camYaw = atan(cd.y, cd.x);
  float yaw = mix(aSeed.z * 6.2831853, camYaw + (aSeed.z - 0.5) * uBlade2.z, uBlade2.w);
  vec2 side = vec2(-sin(yaw), cos(yaw));

  // lean: clump fan + comb + wind (steady + gust + flutter) + mower + cursor
  float along = dot(r, uWindDir);
  float flutter = sin(uTime * 2.6 + along * 1.6 + aSeed.w * 6.2831853);
  vec4 pf = paintAt(r);
  vec2 lean = aRoot.zw * uBlade.z + pf.gb * uCombAmt * (0.75 + 0.5 * aSeed.y);
  lean += uWindDir * uWind.x * (0.2 + 0.9 * dyn.r + uWind.y * flutter);
  lean += mw.yz * (1.0 - grow);
  vec2 cdel = r - uCursor.xy;
  float cr = length(cdel);
  lean += cr > 1e-4 ? cdel / cr * uCursor.z * (1.0 - smoothstep(uCursor.w * 0.3, uCursor.w, cr)) * 1.3 : vec2(0.0);
  float l = length(lean);
  if (l > 1.25) lean *= 1.25 / l;

  float t = position.y;
  float bt = pow(t, uBlade2.x);
  vec3 p = vec3(r.x, ter.x, r.y);
  p.xz += lean * H * bt;
  p.y += H * t * (1.0 - 0.42 * min(dot(lean, lean), 1.0) * t);
  float w = uBlade.y * uBladeK.x * (0.7 + 0.6 * aSeed.y) * pow(1.0 - t, uBlade.w) * mix(0.6, 1.0, hf) * mix(0.4, 1.0, vis) * inversesqrt(keep);
  p.xz += side * position.x * w * 0.5;

  // tone: one value per blade from its root, then a base-to-tip gradient
  float tone = baseTone(pf.r, ter.yzw, dyn) + (aSeed.w - 0.5) * uLight2.y;
  tone += (1.0 - grow) * uMowP.z + dot(mw.yz, cd) * uMowP.w;
  float sun = mix(0.2, 1.0, dyn.g); // sheen, tip light and gust glints need direct sun
  tone += sheenAt(pf, dyn, cd) * (0.35 + 0.65 * t) * sun;
  tone -= uShade.x * pow(fract(aSeed.w * 7.13 + aSeed.y * 3.71 + aSeed.x * 1.37), uShade.y);
  float camDist = length(vec3(r.x, ter.x, r.y) - uCamPos);
  tone -= uShade.z * (1.0 - smoothstep(uShade.w * 0.4, uShade.w, camDist));
  tone += brushRing(r) * 0.22 + rayLift(vec3(r.x, ter.x, r.y), dyn);
  vTone = tone + t * uLight.z * mix(0.5, 1.0, dyn.g) + t * dyn.r * uLight2.x * sun - (1.0 - t) * (1.0 - t) * uLight.w;

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vFog = fogAt(wp.xyz);
  vec4 vp = viewMatrix * wp;
  gl_Position = projectionMatrix * vp;
}
`

// colour from the ramp
export const toneFrag = /* glsl */ `
uniform sampler2D uLut;
uniform vec3 uBg;
in float vTone;
in float vFog;
out vec4 o;
void main() {
  vec3 c = texture(uLut, vec2(clamp(vTone, 0.002, 0.998), 0.5)).rgb;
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
  vec3 mw = mowAt(vXZ);
  float base = baseTone(pf.r, vN, dyn);
  float root = base - uLight.w * 0.9 + (1.0 - mw.x) * uMowP.z * 1.5;
  float sun = mix(0.2, 1.0, dyn.g);
  float canopy = base + uLight.z * 0.6 + sheenAt(pf, dyn, camDirXZ(vXZ)) * 0.7 * sun + dyn.r * uLight2.x * 0.5 * sun;
  float nz = nearZone(vXZ) * mix(0.35, 1.0, keepAt(vXZ));
  float k = mix(0.65, 1.0, 1.0 - farZone(vXZ)) * (1.0 - nz);
  float tone = mix(root, canopy, k) + brushRing(vXZ) * 0.22 + rayLift(vWP, dyn);
  vec3 c = texture(uLut, vec2(clamp(tone, 0.002, 0.998), 0.5)).rgb;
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
export const compositeFrag = COC + RAY_AIR + /* glsl */ `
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
  if (uDebug > 0.5) col = mix(col, c < 0.0 ? vec3(0.25, 0.45, 1.0) : vec3(1.0, 0.45, 0.2), abs(c) * 0.75);
  o = vec4(col, 1.0);
}
`
