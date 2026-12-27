import * as THREE from 'three'
import { FIELDS, NOISE } from './shaders.js'
import { stoneLayFrag } from './stoneshaders.js'
import { terrainHeight } from './fields.js'

// The green that stands about the top of the Rocky Falls: bushes and pines along its rim, behind and beside the falls, as a backdrop to them (backdropOf in crags.js says which stands where)
//
// A bush is a heap of domes, each set all over with broad pointed leaves that stand out from it and up, like strokes of a brush. A leaf takes the light that its dome has where it grows, not what it would by the way
// it is turned itself, and all of it one tone: so a side of a dome is one shape of one tone, that ends in a ragged edge where the next begins. In between one sees into the dark of it. A pine is a thin trunk and
// rings of short boughs, each a few of the same strokes.
//
// It is all one mesh, as it stands in still air: bushVert turns each stroke about its own length to face the lens, and moves it in the wind. Laid down along the light with the rocks (stones.also) it is the shadow of it

const TAU = 2 * Math.PI, LEAF = 0, DARK = 1, WOOD = 2
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const rng = (s) => () => { // (mulberry32)
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const bushVert = NOISE + FIELDS + /* glsl */ `
in vec3 aN;         // the way its dome faces there
in vec4 aA, aK, aF; // the way a stroke runs, how far to its side (m); how far along it (m), how far up the plant (0 .. 1), its hash, its own tone; where the plant stands, what this is
uniform float uTime;
uniform vec4 uPushK;
uniform vec4 uBush; // the ramp's rows: its leaves, the moss, its wood; how clear the sun is
uniform sampler2D uFormS;
uniform vec4 uFormSR;
uniform vec2 uFormL;
out vec4 vC; // its tone, how far along the stroke, how much of the moss's hue, what it is
out vec3 vSky, vWP;
out float vH;
void main() {
  vec3 p = position, root = p - aA.xyz * aK.x, wd = vec3(uWindDir.x, 0.0, uWindDir.y);
  float along = aK.x / 0.3, up = aK.y, h = aK.z, what = aF.w;
#ifdef LAID
  vec3 look = normalize(vec3(-uFormL.x, 1.0, -uFormL.y));
#else
  vec4 dyn = dynAt(aF.xz);
  float W = uWind.x * (0.3 + 0.9 * dyn.r), own = fract(aF.x * 0.37 + aF.z * 0.71), tall = max(p.y - aF.y, 0.0);
  // all of it sways, the more the higher up, one side after the other; each leaf flutters; and the cursor pushes it aside
  p += wd * W * up * (0.06 + 0.075 * tall) * (0.55 + 0.45 * sin(uTime * 1.15 + own * 40.0 + 1.4 * dot(aN, wd)));
  p += (wd * 0.5 + vec3(0.0, 0.4, 0.0)) * W * min(along * along, 1.2) * 0.055 * sin(uTime * (4.2 + 2.0 * h) + h * 71.0);
  p.xz += pushAt(aF.xz).xy * uPushK.x * 0.22 * up * min(tall, 1.2);
  vec3 look = normalize(uCamPos - p);
#endif
  if (aA.w != 0.0) p += normalize(cross(aA.xyz, look) + vec3(1e-5, 0.0, 0.0)) * aA.w;
#ifdef LAID
  vH = p.y;
  gl_Position = vec4((p.xz - uFormL * p.y - uFormSR.xy) / uFormSR.zw * 2.0 - 1.0, 0.0, 1.0);
#else
  // the light that gets to where the stroke grows, past the rocks and the rest of the bush
  vec3 q = root + aN * 0.14;
  vec2 uv = rectUv(q.xz - uFormL * q.y, uFormSR);
  float over = smoothstep(0.12, 0.55, textureLod(uFormS, uv, 0.0).r - q.y) * inside(uv, 0.01), lit = mix(0.2, 1.0, dyn.g) * uBush.w, nl = dot(aN, uSunDir), sun = smoothstep(-0.2, 0.8, nl) * (1.0 - over) * lit * uKey.x;
  float t = 0.125 + 0.36 * sun * mix(0.75, 1.0, smoothstep(0.35, 0.95, up)) + 0.09 * aN.y + 0.10 * (h - 0.5) + aK.w - 0.15 * (1.0 - smoothstep(0.0, 0.6, up)) + 0.05 * smoothstep(0.2, 0.8, -nl) * (1.0 - over) * lit * uKey.x;
  if (what > 1.5) t = 0.2 + 0.36 * sun + aK.w;
  else if (what > 0.5) t = 0.09 + 0.13 * sun + 0.04 * aN.y;
  vC = vec4(t - 0.05 * uRain.x, along, 0.1 + 0.5 * fract(own * 7.3), what);
  vSky = skyLit(aN, lit * (1.0 - over));
  vWP = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
#endif
}
`
const bushFrag = FIELDS + /* glsl */ `
uniform sampler2D uLut;
uniform vec3 uBg;
uniform vec4 uBush;
in vec4 vC;
in vec3 vSky, vWP;
out vec4 o;
void main() {
  // (a few flat tones, and little between them)
  float s = (vC.x + 0.035 * vC.y * step(vC.w, 0.5)) * 6.0, t = clamp((floor(s) + smoothstep(0.3, 0.7, fract(s))) / 6.0 + 0.02, 0.004, 0.996);
  vec3 c = vC.w > 1.5 ? texture(uLut, vec2(t, (uBush.z + 0.5) / uSpK.w)).rgb : mix(texture(uLut, vec2(t, (uBush.x + 0.5) / uSpK.w)).rgb, texture(uLut, vec2(t, (uBush.y + 0.5) / uSpK.w)).rgb, vC.z * smoothstep(0.3, 0.62, t));
  o = vec4(mix(deepAir(c * vSky, vWP), uBg, fogAt(vWP)), 1.0);
}
`

// list: what stands where [{ x, z, r (m, half its width), h (m), kind, ... }]
function grow(list) {
  const A = { position: [], aN: [], aA: [], aK: [], aF: [] }, idx = []
  let count = 0
  const v = (p, n, a, side, k, foot, what) => { A.position.push(...p); A.aN.push(...n); A.aA.push(...a, side); A.aK.push(...k); A.aF.push(...foot, what); return count++ }
  // a stroke from p along a, l long and w wide, that stands where the plant faces n; bend: how far its end sinks (m)
  const stroke = (p, a, l, w, n, up, h, tone, foot, bend = 0) => {
    const at = (k, s) => v(add(add(p, a, k * l), [0, -bend * k * k, 0]), n, a, s * w, [k * l, up, h, tone], foot, LEAF)
    const b = at(0, 0.12), c = at(0, -0.12), d = at(0.38, 0.5), e = at(0.38, -0.5), f = at(0.74, 0.36), g = at(0.74, -0.36), t = at(1, 0)
    idx.push(b, c, d, d, c, e, d, e, f, f, e, g, f, g, t)
  }
  // a dome's inside, dark
  const core = (c, rx, ry, foot, up) => {
    const rows = 5, cols = 9, at = []
    for (let j = 0; j <= rows; j++) { const la = lerp(-0.42, 0.5, j / rows) * Math.PI, y = Math.sin(la), q = Math.cos(la); for (let i = 0; i < cols; i++) { const lo = (i / cols) * TAU, n = [q * Math.cos(lo), y, q * Math.sin(lo)]; at.push(v([c[0] + n[0] * rx, c[1] + y * ry, c[2] + n[2] * rx], n, [0, 0, 0], 0, [0, up, 0.5, 0], foot, DARK)) } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = (i + 1) % cols, a = at[j * cols + i], b = at[(j + 1) * cols + i], d = at[j * cols + q], e = at[(j + 1) * cols + q]; idx.push(a, b, d, d, b, e) }
  }
  const stem = (p, q, r0, r1, foot, u0, u1, tone) => {
    const SIDES = 5, was = [], now = []
    for (const [c, r, u, to] of [[p, r0, u0, was], [q, r1, u1, now]]) for (let i = 0; i < SIDES; i++) { const a = (i / SIDES) * TAU, n = [Math.cos(a), 0.1, Math.sin(a)]; to.push(v([c[0] + n[0] * r, c[1], c[2] + n[2] * r], n, [0, 0, 0], 0, [0, u, 0.5, tone], foot, WOOD)) }
    for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES; idx.push(was[i], now[i], was[j], was[j], now[i], now[j]) }
  }
  const domes = (list1, foot, r, H, tone) => {
    const tall = (y) => clamp((y - foot[1]) / H)
    for (const d of list1) {
      core(d.c, d.r * 0.8, d.r * 0.76, foot, tall(d.c[1]))
      const n1 = Math.round(300 * d.r * d.r + 14)
      for (let i = 0; i < n1; i++) {
        const y = lerp(1, -0.5, (i + 0.5 * r()) / n1), a = i * 2.39996 + 0.5 * r(), q = Math.sqrt(1 - y * y), n = [q * Math.cos(a), y, q * Math.sin(a)], p = add(d.c, [n[0], n[1] * 0.95, n[2]], d.r * 0.74)
        if (p[1] < foot[1] - 0.25 || list1.some((o) => o !== d && Math.hypot(p[0] - o.c[0], p[1] - o.c[1], p[2] - o.c[2]) < 0.82 * o.r)) continue
        const l = lerp(0.2, 0.34, r()) * d.leaf, out = unit([p[0] - foot[0], 0, p[2] - foot[2]])
        const to = unit([n[0] * 0.62 + out[0] * 0.16 + 0.5 * (r() - 0.5), n[1] * 0.4 + 0.62 + 0.3 * (r() - 0.5), n[2] * 0.62 + out[2] * 0.16 + 0.5 * (r() - 0.5)])
        // (it is lit as the dome is there, and that as the whole bush)
        const m = unit(add(n, unit(add(p, [foot[0], foot[1] + 0.3 * H, foot[2]], -1)), 0.75))
        stroke(p, to, l, l * lerp(0.36, 0.48, r()), m, tall(p[1] + 0.5 * l), r(), tone, foot, 0.12 * l)
      }
    }
  }
  for (const o of list) {
    const r = rng(o.seed), foot = [o.x, o.y, o.z], H = o.h
    if (o.kind === 'pine') {
      stem([o.x, o.y - 0.3, o.z], [o.x + 0.03 * H, o.y + H * 0.55, o.z], 0.022 * H + 0.012, 0.014 * H + 0.008, foot, 0, 0.5, 0.05)
      stem([o.x + 0.03 * H, o.y + H * 0.55, o.z], [o.x + 0.02 * H, o.y + H * 0.98, o.z], 0.014 * H + 0.008, 0.006, foot, 0.5, 1, 0.05)
      const rings = Math.round(3.2 + 3.4 * H)
      let turn1 = r() * TAU
      for (let j = 0; j < rings; j++) {
        const u = lerp(0.16, 0.97, (j / (rings - 1)) ** 0.92), y = o.y + H * u, reach = o.r * (1 - u) ** 0.72 * lerp(0.75, 1.12, r()) + 0.06, m = Math.round(lerp(7, 4, u))
        turn1 += 1.1
        for (let i = 0; i < m; i++) {
          if (r() < 0.1) continue
          const a = turn1 + (i / m) * TAU + 0.5 * (r() - 0.5), d = [Math.cos(a), 0, Math.sin(a)], rise = lerp(-0.12, 0.9, u ** 1.6) + 0.25 * (r() - 0.5), n = unit([d[0], 0.55, d[2]]), l = reach * lerp(0.8, 1.15, r()), c = [o.x + 0.03 * H * Math.min(u / 0.55, 1), y, o.z]
          // (a bough: a stroke all along it, and one to each side, from half way out)
          const s = clamp(0.62 * l, 0.16, 0.42), tone = o.tone - 0.02 + 0.06 * u
          stroke(add(c, unit([d[0], rise, d[2]]), 0.12 * l), unit([d[0], rise, d[2]]), 0.95 * l, clamp(0.34 * l, 0.07, 0.17), n, u, r(), tone - 0.05, foot, 0.2 * l * (1 - u))
          for (const q of [-1, 1]) { const b = a + q * 0.62, e = unit([Math.cos(b), rise + 0.3, Math.sin(b)]); stroke(add(c, unit([d[0], rise, d[2]]), 0.42 * l), e, s, 0.36 * s, unit([Math.cos(b), 0.7, Math.sin(b)]), u, r(), tone, foot, 0.18 * s) }
        }
      }
      stroke([o.x + 0.02 * H, o.y + H * 0.93, o.z], [0, 1, 0], 0.13 * H, 0.05, [0, 1, 0], 1, 0.5, o.tone + 0.05, foot)
      continue
    }
    // a heap of domes, over a low one in the middle: the outer ones low, the last near its top
    const R = o.r, n = Math.round(3.5 + 4.2 * Math.min(R, 1.7)), a0 = r() * TAU, base = o.stems ? 0.4 : 0, some = [{ c: [o.x, o.y + H * lerp(0.36, 0.62, base * 2), o.z], r: 0.56 * R, leaf: 1.1 }]
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), a = a0 + i * 2.39996 + 0.7 * (r() - 0.5), d = R * lerp(0.78, 0.14, u ** 1.7) * lerp(0.85, 1.12, r()), rr = Math.min(R * lerp(0.32, 0.46, r()), 0.62)
      some.push({ c: [o.x + Math.cos(a) * d, o.y + H * lerp(lerp(0.12, 0.5, base * 2), 1, u ** 1.2) - rr * lerp(0, 0.8, u), o.z + Math.sin(a) * d], r: rr, leaf: lerp(0.9, 1.15, r()) })
    }
    for (let i = 0; i < (o.stems ?? 0); i++) { const a = a0 + i * 2.2, d = 0.34 * R; stem([o.x + 0.1 * Math.cos(a), o.y - 0.3, o.z + 0.1 * Math.sin(a)], [o.x + d * Math.cos(a), o.y + 0.62 * H, o.z + d * Math.sin(a)], 0.035 + 0.012 * H, 0.025, foot, 0, 0.6, 0.03) }
    domes(some, foot, r, H, o.tone)
  }
  const g = new THREE.BufferGeometry()
  for (const [k, a] of Object.entries(A)) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), a.length / count))
  g.setIndex(idx)
  return g
}

export function createBushes(mat, own) {
  const BU = { uBush: { value: new THREE.Vector4(0, 0, 0, 1) } }, defines = { ABYSS: 1 }, empty = new THREE.BufferGeometry()
  for (const [k, m] of Object.entries({ position: 3, aN: 3, aA: 4, aK: 4, aF: 4 })) empty.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * m), m))
  const mesh = new THREE.Mesh(empty, mat(bushVert, bushFrag, { side: THREE.DoubleSide, defines }, { ...own, ...BU }))
  // (into the picture of all that stands in the light's way, as the rocks are: the highest wins)
  const laid = new THREE.Mesh(empty, mat(bushVert, stoneLayFrag, { side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, defines: { ...defines, LAID: 1 } }, { ...own, ...BU }))
  mesh.frustumCulled = laid.frustumCulled = mesh.visible = false
  let of = null
  return {
    mesh, laid,
    // low: the land under the rim, laid out (cascade.js: null, there is none); plants: what stands where; rows: of the ramp, its leaves, the moss and its wood
    open(low, plants = [], rows = [0, 0, 0]) {
      mesh.visible = Boolean(low)
      if (!low) return
      BU.uBush.value.set(...rows, 1)
      if (of === low) return
      of = low
      const list = plants.map(([at, kind, r, h, more = {}], i) => { const top = low.rockAt(...at), y = Math.max(top, low.inside(...at) ? low.land(...at) : terrainHeight(...at)); return { x: at[0], z: at[1], y: y - 0.06 * h - 0.05, kind, r, h, tone: 0.05 * Math.sin(i * 2.4), seed: 101 + i * 7919, ...more } })
      const g = grow(list)
      if (mesh.geometry !== empty) mesh.geometry.dispose()
      mesh.geometry = laid.geometry = g
    },
    update(clear) { BU.uBush.value.w = clear },
  }
}
