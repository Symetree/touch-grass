import * as THREE from 'three'

// ---- the bed under the water: its stones --------------------------------------------------------------
// The Stream's cobbles and gravel and the Marsh's half-buried stones all come off one tile of packed stones,
// drawn once, from above, when a map with a bed is first shown: cobbles thrown down first, shoulder to
// shoulder, pebbles filling the gaps they leave, and gravel in what is left. Each is a worn stone with flat
// facets (as the rocks above the water are: rocks.js), and where two overlap the higher covers the lower, so
// they lie on and against each other. Two textures come of it, both repeating: uBedN, how the surface lies
// (rg its slant, b its height, BED_H m at most), and uBedC, its colour at midday's light.
// The ground's shader (bedAt in shaders.js) lays it out: sand or silt stands at some level in the stones, so
// where it stands high only their tops show, where it stands low they lie bare with dark gaps between them
// That is the natural look. The painted one (P.marsh.look) has a tile of its own: a few large, smooth stones lying in
// groups, no gravel. uBedP holds how they slant (rg), how high they stand (b, BED_PH m at most) and a number of each
// one's own (a), which bedPaint in shaders.js gives a flat tone or two
export const BED_T = 3, BED_H = 0.08 // the tile (m), its tallest stone (m)
export const BED_PT = 5, BED_PH = 0.1 // the painted look's
const RES = 1536
const TAU = Math.PI * 2

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// where they lie: thrown at random and kept where there is room, on a tile that wraps
function scatter(T = BED_T, CELL = 0.15, painted = false) {
  const r = rng(41), out = []
  const N = Math.round(T / CELL), grid = Array.from({ length: N * N }, () => [])
  const wrap = (d) => d - T * Math.round(d / T)
  const fits = (x, z, R, k) => {
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL)
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      for (const s of grid[((cj + j + N) % N) * N + ((ci + i + N) % N)]) {
        const d = (R + s.R) * k
        if (wrap(s.x - x) ** 2 + wrap(s.z - z) ** 2 < d * d) return false
      }
    }
    return true
  }
  // tries: how many are thrown; R from a to b (more small than large); k: how close they may lie (1 touching)
  const layer = (tries, a, b, k, bias, top, where = () => true) => {
    // (the large ones first, so there is room for them)
    const sizes = Array.from({ length: tries }, () => a + (b - a) * r() ** bias).sort((p, q) => q - p)
    for (const R of sizes) {
      const x = r() * T, z = r() * T
      if (!where(x, z) || !fits(x, z, R, k)) continue
      const s = { x, z, R, a: R * (1 + 0.28 * r()), b: R * (0.74 + 0.26 * r()), yaw: r() * TAU, h: r(), top: top(R, r()) }
      grid[Math.floor(z / CELL) % N * N + (Math.floor(x / CELL) % N)].push(s)
      out.push(s)
    }
  }
  if (painted) {
    // (in groups, with open sand between them: where a few slow waves across the tile run high)
    const w = (x, z, a, b, p) => Math.sin(((a * x + b * z) / T) * TAU + p)
    const near = (lim) => (x, z) => w(x, z, 1, 1, 0.4) + w(x, z, 2, -1, 2.1) + w(x, z, -1, 3, 4) + 0.8 * w(x, z, 3, 2, 1.2) > lim
    layer(700, 0.13, 0.27, 0.94, 1.6, (R, q) => BED_PH * (0.62 + 0.38 * q), near(0.1))
    layer(1500, 0.05, 0.12, 0.98, 1.4, (R, q) => BED_PH * (0.4 + 0.3 * q), near(-0.35))
    return out
  }
  layer(5200, 0.036, 0.13, 0.9, 2.2, (R, q) => BED_H * Math.min(0.42 + 4.2 * R, 1) * (0.72 + 0.28 * q))
  layer(16000, 0.014, 0.036, 0.88, 1.3, (R, q) => 0.007 + R * (0.45 + 0.4 * q))
  layer(26000, 0.005, 0.014, 0.8, 1, (R, q) => 0.002 + R * (0.35 + 0.5 * q))
  return out
}

const vert = (T) => /* glsl */ `
in vec4 iA; // where (x, z, m), its turn, its hash
in vec4 iB; // half its length and breadth, its top (m), how tall it is (0: the floor under them all)
out vec2 vQ;
flat out vec4 vA, vB;
void main() {
  vA = iA;
  vB = iB;
  vQ = position.xy * 1.06;
  float c = cos(iA.z), s = sin(iA.z);
  vec2 l = vQ * iB.xy;
  vec2 w = iA.xy + (iB.w > 0.0 ? vec2(c * l.x - s * l.y, s * l.x + c * l.y) : l);
  gl_Position = vec4(w / ${T.toFixed(1)} * 2.0 - 1.0, 0.0, 1.0);
}
`
const frag = /* glsl */ `
precision highp float;
in vec2 vQ;
flat in vec4 vA, vB;
layout(location = 0) out vec4 oN;
layout(location = 1) out vec4 oC;
float h1(float n) { return fract(sin(n * 12.9898 + vA.w * 311.7) * 43758.5453); }
float h2(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
}
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// how high the stone stands at q (0 at its rim, 1 its top; under 0 off it), seen from above. Its outline is
// a rounded polygon; over it a dome, worn flat by a top facet and two or three across its shoulders
float stone(vec2 q) {
  float s = 0.0;
  for (int k = 0; k < 7; k++) {
    float a = (float(k) + 0.75 * (h1(float(k)) - 0.5)) * 0.8976, r = 0.8 + 0.2 * h1(float(k) + 20.0);
    s += pow(max(dot(q, vec2(cos(a), sin(a))) / r, 0.0), 9.0);
  }
  float d = pow(s, 1.0 / 9.0);
  if (d >= 1.0) return -1.0;
  float y = pow(1.0 - pow(d, 2.3), 0.55);
  float t = h1(31.0) * 6.283;
  y = smin(y, 0.84 + 0.2 * dot(q, vec2(cos(t), sin(t))), 0.09);
  for (int k = 0; k < 3; k++) {
    float a = t + 1.2 + (float(k) + 0.6 * h1(float(k) + 41.0)) * 2.1;
    y = smin(y, 1.18 + 0.2 * h1(float(k) + 51.0) - (0.75 + 0.5 * h1(float(k) + 61.0)) * dot(q, vec2(cos(a), sin(a))), 0.07);
  }
  return y;
}
void main() {
  vec2 xz = vA.xy + vQ * vB.xy;
  if (vB.w <= 0.0) { // the floor: coarse sand, a shade dark, as little light reaches down between them
    oN = vec4(0.5, 0.5, 0.0, 1.0);
    oC = vec4(vec3(0.42, 0.37, 0.29) * (0.8 + 0.3 * h2(floor(vQ * 400.0))), 1.0);
    gl_FragDepth = 0.9999;
    return;
  }
  float y = stone(vQ);
  if (y < 0.0) discard;
  float h = vB.z - vB.w * (1.0 - y);
  if (h <= 0.0) discard;
  const float E = 0.03;
  vec2 g = vec2(max(stone(vQ + vec2(E, 0.0)), 0.0) - max(stone(vQ - vec2(E, 0.0)), 0.0), max(stone(vQ + vec2(0.0, E)), 0.0) - max(stone(vQ - vec2(0.0, E)), 0.0)) / (2.0 * E);
  g *= vB.w / vB.xy;
  float c = cos(vA.z), s = sin(vA.z);
  g = vec2(c * g.x - s * g.y, s * g.x + c * g.y);
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  oN = vec4(n.xz * 0.5 + 0.5, h / ${BED_H.toFixed(3)}, 1.0);
  // its colour: a creek's stones are much of a kind (warm greys, sandstone, slate, umber); a rusty or a white
  // one only here and there. They differ more in how light they are than in hue
  float k = h1(3.0), v = h1(5.0);
  vec3 a = k < 0.3 ? vec3(0.6, 0.57, 0.5) : k < 0.52 ? vec3(0.65, 0.57, 0.44) : k < 0.74 ? vec3(0.43, 0.46, 0.47)
    : k < 0.86 ? vec3(0.4, 0.34, 0.28) : k < 0.93 ? vec3(0.5, 0.5, 0.37) : k < 0.965 ? vec3(0.56, 0.41, 0.31) : vec3(0.77, 0.74, 0.67);
  vec2 m = vQ * vB.xy + vA.w * 57.0; // (where on it, m)
  float big = vn(m * 26.0), fine = vn(m * 95.0);
  a *= 0.78 + 0.4 * v;
  a *= 0.88 + 0.18 * big + 0.1 * fine;
  a = mix(a, a * vec3(1.08, 0.98, 0.86), smoothstep(0.45, 0.75, big) * h1(7.0));  // (stained in patches)
  // a pale band or two through some
  float t = h1(9.0) * 6.283, b = dot(m, vec2(cos(t), sin(t))) + 0.012 * (big - 0.5);
  a = mix(a, vec3(0.74, 0.72, 0.66), step(0.86, h1(11.0)) * (1.0 - smoothstep(0.0012, 0.0035, abs(b - vA.w * 57.0 * (cos(t) + sin(t)) - 0.3 * vB.x * (h1(13.0) - 0.5)))) * 0.7);
  oC = vec4(a, 1.0);
  gl_FragDepth = 1.0 - h / 0.1;
}
`

// The painted look's stones: a rounded outline, a broad top worn nearly flat and a soft shoulder down to the sand
const fragP = /* glsl */ `
precision highp float;
in vec2 vQ;
flat in vec4 vA, vB;
layout(location = 0) out vec4 oP;
float h1(float n) { return fract(sin(n * 12.9898 + vA.w * 311.7) * 43758.5453); }
float stone(vec2 q) {
  float s = 0.0;
  for (int k = 0; k < 6; k++) {
    float a = (float(k) + 0.6 * (h1(float(k)) - 0.5)) * 1.0472, r = 0.86 + 0.14 * h1(float(k) + 20.0);
    s += pow(max(dot(q, vec2(cos(a), sin(a))) / r, 0.0), 6.0);
  }
  float d = pow(s, 1.0 / 6.0), t = h1(31.0) * 6.283;
  if (d >= 1.0) return -1.0;
  return (1.0 - smoothstep(0.5, 1.02, d)) * (0.93 + 0.12 * dot(q, vec2(cos(t), sin(t))));
}
void main() {
  if (vB.w <= 0.0) { oP = vec4(0.5, 0.5, 0.0, 0.5); gl_FragDepth = 0.9999; return; } // (the sand)
  float y = stone(vQ), h = vB.z * y;
  if (h <= 0.0) discard;
  const float E = 0.04;
  vec2 g = vec2(max(stone(vQ + vec2(E, 0.0)), 0.0) - max(stone(vQ - vec2(E, 0.0)), 0.0), max(stone(vQ + vec2(0.0, E)), 0.0) - max(stone(vQ - vec2(0.0, E)), 0.0)) / (2.0 * E);
  g *= vB.z / vB.xy;
  float c = cos(vA.z), s = sin(vA.z);
  g = vec2(c * g.x - s * g.y, s * g.x + c * g.y);
  oP = vec4(normalize(vec3(-g.x, 1.0, -g.y)).xz * 0.5 + 0.5, h / ${(BED_PH * 1.06).toFixed(4)}, vA.w);
  gl_FragDepth = 1.0 - h / 0.2;
}
`

// U.uBedN, U.uBedC: the tile, once build has been called (a map with a bed: main.js compileAhead); U.uBedP the painted
// look's, once build(true) has. Each is drawn when its look is first shown
export function createBed(renderer, mat, U) {
  const rts = {}
  function build(painted = false) {
    if (rts[painted]) return
    const T = painted ? BED_PT : BED_T, res = painted ? 1024 : RES
    const rt = (rts[painted] = new THREE.WebGLRenderTarget(res, res, { count: painted ? 1 : 2, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 }))
    const list = []
    const put = (s, dx, dz) => list.push([s.x + dx, s.z + dz, s.yaw, s.h, s.a, s.b, s.top, s.tall ?? Math.max(s.top + 0.004, s.R * 0.9)])
    put({ x: T / 2, z: T / 2, yaw: 0, h: 0, a: T / 2, b: T / 2, top: 0, R: 0, tall: 0 }, 0, 0)
    for (const s of painted ? scatter(T, 0.3125, true) : scatter()) {
      const m = s.a * 1.1
      const xs = [0], zs = [0]
      if (s.x < m) xs.push(T); else if (s.x > T - m) xs.push(-T)
      if (s.z < m) zs.push(T); else if (s.z > T - m) zs.push(-T)
      for (const dx of xs) for (const dz of zs) put(s, dx, dz)
    }
    const A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4)
    list.forEach((s, i) => { A.set(s.slice(0, 4), i * 4); B.set(s.slice(4), i * 4) })
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 2, 3, 0])
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4))
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4))
    g.instanceCount = list.length
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert(T), fragmentShader: painted ? fragP : frag, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false
    const sc = new THREE.Scene()
    sc.add(mesh)
    const was = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.setRenderTarget(rt)
    renderer.autoClear = true
    renderer.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1))
    renderer.autoClear = auto
    renderer.setRenderTarget(was)
    g.dispose()
    m.dispose()
    if (painted) U.uBedP.value = rt.texture
    else {
      U.uBedN.value = rt.textures[0]
      U.uBedC.value = rt.textures[1]
    }
  }
  return { build, rts }
}
