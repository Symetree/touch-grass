// The furnace: a small stove standing in the field, which burns the hay for energy (the rules are hay.js). It is a stand-in
// for the ship's own till there is a model of the ship: whatever takes its place has the same to show (update).
//
// Beside it lie the two things it works with: the haystack, and a low heap of the grass that is still drying.
// Each is as big as there is of it, down to nothing, and its strands are of the species in it. The three of them are the
// land's solids (uSolid): the grass makes room for them and they throw a shadow (rockField and solidShade in shaders.js),
// and there is nothing to mow where they stand (holds).
//
// While a fire burns: flames behind the window, smoke and a few sparks out of the chimney, by night a warm light on the
// grass before it (fireLit in shaders.js); and off a heap that dries over the fire, steam.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ROW } from './species.js'
import { stoveVert, stoveFrag, hayVert, wispVert, toneFrag, fumeVert, fumeFrag } from './shaders.js'

const MADE = { enamel: 0, orange: 1, iron: 2, copper: 3, glass: 4, stack: 5, heap: 6 }
const WINDOW = { y: 0.52, r: 0.135 } // the round window in its front: how high, how far across
const PIPE = 1.3                     // the chimney's top (m)
const R = 0.46                       // the ground it takes up: its radius
// the two piles: how far from the furnace, how big each gets (m), and of how many strands it is then
const STACK = { off: 1.3, r: 0.75, h: 1.0, strands: 4600, k: [2.0, 0.64] }
const HEAP = { off: 1.25, r: 0.8, h: 0.42, strands: 2800, k: [1.0, 0.5] }
const FULL = 600 // how much grass or hay makes one that big
const SMOKE = 26, SPARKS = 9, STEAM = 14
const WISPS = 96, FLIGHT = 1.7 // the wisps of cut grass on their way to the heap: how many at once, and the longest they take (s)

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---- the stove -----------------------------------------------------------------------------------------
function buildStove() {
  const parts = []
  // foot: [x, z] of the leg this belongs to, from: how far down the leg each of its points is (0..1)
  const add = (g, made, foot = [0, 0], down = () => 0) => {
    const p = g.attributes.position, a = new Float32Array(p.count * 4)
    for (let i = 0; i < p.count; i++) a.set([MADE[made], foot[0], foot[1], down(p.getX(i), p.getY(i), p.getZ(i))], i * 4)
    g.setAttribute('aPart', new THREE.BufferAttribute(a, 4))
    g.deleteAttribute('uv')
    parts.push(g)
  }
  const at = (g, x, y, z) => g.translate(x, y, z)
  const ring = (r, thick, y) => at(new THREE.TorusGeometry(r, thick, 10, 56).rotateX(Math.PI / 2), 0, y, 0)
  // the body, round as a kettle: its foot in orange, cream above
  const side = new THREE.SplineCurve([[0.17, 0.165], [0.29, 0.195], [0.4, 0.32], [0.44, 0.5], [0.412, 0.69], [0.31, 0.85], [0.18, 0.94], [0.085, 0.985]].map(([x, y]) => new THREE.Vector2(x, y)))
  const line = side.getPoints(64), SEAM = 0.35
  const upTo = line.filter((p) => p.y <= SEAM), from = line.filter((p) => p.y >= upTo[upTo.length - 1].y), seam = from[0].x
  add(new THREE.LatheGeometry([new THREE.Vector2(0, 0.16), ...upTo], 56), 'orange')
  add(new THREE.LatheGeometry(from, 56), 'enamel')
  add(ring(seam + 0.002, 0.013, from[0].y), 'copper')
  add(ring(0.183, 0.011, 0.94), 'copper')
  // its chimney, with a hat
  add(at(new THREE.CylinderGeometry(0.058, 0.062, PIPE - 0.94, 28, 1, true), 0, (PIPE + 0.94) / 2, 0), 'iron')
  add(ring(0.066, 0.014, 0.995), 'copper')
  add(ring(0.06, 0.008, PIPE), 'copper')
  add(new THREE.LatheGeometry([[0, PIPE + 0.055], [0.12, PIPE + 0.045], [0.127, PIPE + 0.052], [0.1, PIPE + 0.078], [0.045, PIPE + 0.108], [0, PIPE + 0.116]].map(([x, y]) => new THREE.Vector2(x, y)), 36), 'iron')
  for (let i = 0; i < 3; i++) add(at(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 6), 0.055 * Math.cos(i * 2.094 + 0.5), PIPE + 0.025, 0.055 * Math.sin(i * 2.094 + 0.5)), 'iron')
  // its window: a collar standing out of the body, a rim, and the glass, a little domed
  const { y, r } = WINDOW, front = 0.435
  add(at(new THREE.CylinderGeometry(r + 0.016, r + 0.03, 0.09, 44, 1, true).rotateX(Math.PI / 2), 0, y, front - 0.04), 'iron')
  add(at(new THREE.TorusGeometry(r + 0.004, 0.019, 12, 48), 0, y, front + 0.004), 'copper')
  const dome = 0.3, open = Math.asin(r / dome)
  add(at(new THREE.SphereGeometry(dome, 32, 10, 0, Math.PI * 2, 0, open).rotateX(Math.PI / 2), 0, y, front - dome * Math.cos(open)), 'glass')
  // (its latch, and the hinge on the other side)
  add(at(new THREE.SphereGeometry(0.021, 14, 10), r + 0.047, y, front - 0.012), 'copper')
  add(at(new THREE.CapsuleGeometry(0.011, 0.07, 4, 10), -(r + 0.04), y, front - 0.022), 'iron')
  // three legs splayed out under it, each on a pad of its own
  for (const deg of [55, 180, 305]) {
    const s = Math.sin((deg * Math.PI) / 180), c = Math.cos((deg * Math.PI) / 180)
    const top = new THREE.Vector3(0.25 * s, 0.27, 0.25 * c), foot = new THREE.Vector3(0.43 * s, 0.02, 0.43 * c), way = foot.clone().sub(top), len = way.length()
    const leg = new THREE.CylinderGeometry(0.03, 0.019, len, 14, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), way.clone().normalize()))
    leg.translate((top.x + foot.x) / 2, (top.y + foot.y) / 2, (top.z + foot.z) / 2)
    add(leg, 'iron', [foot.x, foot.z], (px, py) => Math.min(1, Math.max(0, (top.y - py) / (top.y - foot.y))))
    const pad = new THREE.LatheGeometry([[0, 0.034], [0.045, 0.03], [0.07, 0.014], [0.074, -0.05]].map(([x, h]) => new THREE.Vector2(x, h)), 24)
    add(at(pad, foot.x, 0, foot.z), 'copper', [foot.x, foot.z], () => 1)
  }
  // the inside of the two piles: a grid of (angle, how far up), which the shader lays over them
  for (const made of ['stack', 'heap']) {
    const g = new THREE.PlaneGeometry(1, 1, 32, 12), p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setXYZ(i, (p.getX(i) + 0.5) * Math.PI * 2, (p.getY(i) + 0.5) * 0.985, 0)
    add(g, made)
  }
  return mergeGeometries(parts)
}

// ---- the piles' strands ----------------------------------------------------------------------------------
// One card per strand (three points along it), its place on a pile (pileAt in shaders.js) and how it lies there. In no
// order, so the first so many of them cover all of the pile evenly
function buildStrands({ r, h, strands, k }, thatch, seed) {
  const g = new THREE.InstancedBufferGeometry(), rand = rng(seed), a = new Float32Array(strands * 4), b = new Float32Array(strands * 4)
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, -1, 1, 0, 1, 1, 0], 3))
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5])
  // how much of its side there is at t of the way up
  const share = (t) => {
    const m = Math.max(1 - t ** k[0], 0.02)
    return r * m ** k[1] * Math.hypot(h, r * k[1] * m ** (k[1] - 1) * k[0] * t ** (k[0] - 1))
  }
  let most = 0
  for (let t = 0; t <= 1; t += 0.02) most = Math.max(most, share(t))
  for (let i = 0; i < strands; i++) {
    let t
    do t = rand(); while (rand() * most > share(t))
    const bell = (rand() + rand() + rand()) / 1.5 - 1 // (-1..1, most of them near 0)
    a.set([rand() * Math.PI * 2, t, 0.65 + 0.7 * rand(), rand()], i * 4)
    b.set([thatch ? bell * 0.75 : (rand() - 0.5) * Math.PI * 2, bell * (thatch ? 0.9 : 1.3), rand() ** 1.5, rand() * 2 - 1], i * 4)
  }
  g.setAttribute('aHay', new THREE.InstancedBufferAttribute(a, 4))
  g.setAttribute('aHay2', new THREE.InstancedBufferAttribute(b, 4))
  g.instanceCount = 0
  return g
}

// mat: main.js's own maker of materials; U: its shared uniforms (uSolid, uSolidH, uFireAt and uFireTo are filled here);
// ground(x, z): the land's height; depth: the scene's depth, for what is drawn after the water
export function createFurnace(mat, U, ground, depth) {
  const piles = [{ ...STACK, r: 0, h: 0, x: 0, z: 0, k: 0 }, { ...HEAP, r: 0, h: 0, x: 0, z: 0, k: 0 }]
  const at = { x: 0, y: 0, z: 0, yaw: 0, rise: 0 }, mouth = new THREE.Vector3()
  const uPiles = { value: [new THREE.Vector4(), new THREE.Vector4()] }, uStoveK = { value: new THREE.Vector4() }, uMouth = { value: new THREE.Vector4() }
  const stove = new THREE.Mesh(buildStove(), mat(stoveVert, stoveFrag, { side: THREE.DoubleSide }, {
    uPiles, uStoveK, uStove: { value: new THREE.Vector4() }, uWindow: { value: new THREE.Vector4(WINDOW.y, WINDOW.r, 0, 0) },
    uStoveR: { value: new THREE.Vector4(ROW.enamel, ROW.petalOrange, ROW.straw, ROW.base) }, uHayRow: { value: ROW.hay },
  }))
  const strands = [STACK, HEAP].map((pile, i) => new THREE.Mesh(buildStrands(pile, i === 0, 3571 + i), mat(hayVert, toneFrag, { side: THREE.DoubleSide }, {
    uPiles, uWhich: { value: i }, uHay: { value: new THREE.Vector4(1 - i, 0.3, 0.015, ROW.hay) },
    uKindS: { value: new THREE.Vector4(1, 1, 1, 1) }, uKindR: { value: new THREE.Vector4(ROW.base, ROW.base, ROW.base, ROW.base) },
  })))
  // smoke, sparks, steam, and the window's light: a card each, let out one after another (aPuff.x: when)
  const cards = new THREE.InstancedBufferGeometry(), N = SMOKE + SPARKS + STEAM + 1, puff = new Float32Array(N * 4), rand = rng(977)
  cards.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
  cards.setIndex([0, 1, 2, 2, 1, 3])
  const aPuff = new THREE.InstancedBufferAttribute(puff, 4)
  cards.setAttribute('aPuff', aPuff)
  cards.instanceCount = N
  // kind: what it is in the shader, first and n: its cards, every: how often one is let out (s), life: how long each lasts
  const vents = [
    { kind: 0, first: 0, n: SMOKE, every: 0.19, life: 4.6 }, { kind: 1, first: SMOKE, n: SPARKS, every: 0.33, life: 1.4 }, { kind: 2, first: SMOKE + SPARKS, n: STEAM, every: 0.19, life: 2.6 },
  ].map((v) => ({ ...v, next: -Infinity, i: 0, until: -Infinity }))
  for (const { kind, first, n } of vents) for (let i = first; i < first + n; i++) puff.set([-1e6, kind, 0, 0], i * 4)
  puff.set([0, 3, 0, 0], (N - 1) * 4)
  const uByHand = [{ value: 0 }, { value: 1 }]
  // (twice: in the scene, or while the map has a water pass, after that with the rain, as the flying sand)
  const fumes = uByHand.map((by) => new THREE.Mesh(cards, mat(fumeVert, fumeFrag, {
    transparent: true, depthTest: !by.value, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }, { uPiles, uStoveK, uMouth, uByHand: by, uDepth: { value: by.value ? depth : null }, uFumeRow: { value: ROW.enamel } })))
  // what is cut, on its way to the heap
  const wisp = new THREE.InstancedBufferGeometry(), aFrom = new THREE.InstancedBufferAttribute(new Float32Array(WISPS * 4).fill(-1e6), 4), aRow = new THREE.InstancedBufferAttribute(new Float32Array(WISPS), 1)
  wisp.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2].flatMap((i) => [0, 0.5, 1].flatMap((u) => [-1, u, i, 1, u, i])), 3))
  wisp.setIndex([0, 1, 2].flatMap((i) => [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5].map((k) => k + i * 6)))
  wisp.setAttribute('aFrom', aFrom)
  wisp.setAttribute('aRow', aRow)
  wisp.instanceCount = WISPS
  const wisps = new THREE.Mesh(wisp, mat(wispVert, toneFrag, { side: THREE.DoubleSide }, { uPiles }))
  wisps.visible = false
  let thrown = 0, part = 0, landed = -Infinity // (the next of them, what is left over of one, when the last has landed)
  for (const m of [stove, ...strands, wisps, ...fumes]) m.frustumCulled = false
  for (const m of fumes) { m.renderOrder = 2; m.visible = false }
  const group = new THREE.Group().add(stove, ...strands, wisps, fumes[0])

  let flame = 0, pointed = 0, wetness = 1, fuming = false // the fire, the highlight and how wet the heap is, as they show (eased); whether any smoke is out
  function solids() {
    const [x, z, r] = U.uSolid.value
    x.set(at.x, piles[0].x, piles[1].x)
    z.set(at.z, piles[0].z, piles[1].z)
    r.set(R, piles[0].r * 0.92, piles[1].r * 0.86) // (the grass stands up to their edges)
    U.uSolidH.value.set(1, piles[0].h, piles[1].h)
    piles.forEach((p, i) => uPiles.value[i].set(p.x, p.z, p.r, p.h))
  }
  // the four species there is most of in a pile (by: { key: amount }): up to which share of the strands, and their rows
  function kinds(m, by) {
    const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, [, n]) => s + n, 0)
    if (!(all > 0)) return // (it keeps its colours while the last of it goes)
    let sum = 0
    for (let i = 0; i < 4; i++) {
      const [key, n] = top[Math.min(i, top.length - 1)]
      if (i < top.length) sum += n / all
      m.material.uniforms.uKindS.value.setComponent(i, i >= top.length - 1 ? 1 : sum)
      m.material.uniforms.uKindR.value.setComponent(i, ROW[key])
    }
  }
  function letOut(v, time, on) {
    if (on && time >= v.next) {
      if (time - v.next > 1) v.next = time // (a fire that was just lit, or a clock that was moved)
      for (; v.next <= time; v.next += v.every * (0.75 + 0.5 * rand())) {
        puff.set([v.next, v.kind, rand(), rand()], (v.first + v.i) * 4)
        v.i = (v.i + 1) % v.n
        v.until = v.next + v.life
      }
      aPuff.needsUpdate = true
    }
    return time < v.until && time > v.until - v.life - 60
  }

  return {
    group, stove, strands, wisps, fumes, at, piles, mouth,
    get fuming() { return fuming },
    // everything it draws, for the shaders to be compiled ahead
    parts: [stove, strands[0], wisps, fumes[0]],
    // stand it at (x, z), its haystack and its heap this way and that way from it (degrees: 0 to the right in the opening view,
    // 270 away from it)
    place([x, z, ...ways]) {
      const rim = Array.from({ length: 12 }, (_, i) => ground(x + 0.43 * Math.cos(i * 0.5236), z + 0.43 * Math.sin(i * 0.5236)))
      at.x = x
      at.z = z
      at.rise = Math.max(...rim) - Math.min(...rim)
      at.y = Math.max(ground(x, z), Math.max(...rim) - 0.08) // (clear of the ground where that is steep)
      at.yaw = Math.atan2(-0.25 * x, 1) // toward the opening view, and a little to the middle
      piles.forEach((p, i) => {
        const a = (ways[i] * Math.PI) / 180
        p.x = x + Math.cos(a) * p.off
        p.z = z + Math.sin(a) * p.off
      })
      mouth.set(x, at.y + PIPE, z)
      stove.material.uniforms.uStove.value.set(x, at.y, z, at.yaw)
      U.uFireTo.value.set(Math.sin(at.yaw), Math.cos(at.yaw))
      U.uFireAt.value.set(x + 0.47 * Math.sin(at.yaw), at.y + WINDOW.y, z + 0.47 * Math.cos(at.yaw), 0)
      solids()
      landed = -Infinity // (what was on its way over stays behind)
    },
    // dt on, at time (the wind's clock, which can stand still), with what hay.js says there is; day: how light it is (0 night .. 1), point: whether it
    // is pointed at
    update(dt, time, hay, { day, point }) {
      const g = hay.drying(), stock = hay.stock(), have = [stock.reduce((s, h) => s + h.amount, 0), g.amount], ease = 1 - Math.exp(-dt * 3.5)
      piles.forEach((p, i) => {
        const full = [STACK, HEAP][i], goal = Math.cbrt(Math.min(have[i] / FULL, 1.6))
        p.k += (goal - p.k) * ease
        if (goal === 0 && p.k < 0.03) p.k = 0
        p.r = full.r * p.k
        p.h = full.h * p.k
        const m = strands[i]
        m.visible = p.k > 0
        m.geometry.instanceCount = Math.ceil(full.strands * Math.min(1, Math.max(p.k * p.k, 0.03)))
        m.material.uniforms.uHay.value.y = 0.12 + 0.17 * Math.min(1, p.k)
      })
      kinds(strands[0], Object.fromEntries(stock.map((h) => [h.key, h.amount])))
      kinds(strands[1], g.by)
      if (g.amount > 0) wetness += (g.wet - wetness) * (piles[1].k < 0.05 ? 1 : ease)
      strands[1].material.uniforms.uHay.value.x = 1 - wetness
      stove.material.uniforms.uStoveR.value.w = strands[1].material.uniforms.uKindR.value.x
      solids()
      wisps.visible = time < landed

      const fire = hay.fire()
      flame += (fire - flame) * (1 - Math.exp(-dt * (fire ? 5 : 2.2)))
      if (!fire && flame < 0.01) flame = 0
      pointed += ((point ? 1 : 0) - pointed) * 0.2 // (each frame, with the game paused too)
      const flicker = 0.84 + 0.09 * Math.sin(time * 11.3) + 0.07 * Math.sin(time * 17.9 + 1.3)
      uStoveK.value.set(flame, pointed, 1 - wetness, flicker)
      U.uFireAt.value.w = flame * flicker * (1 - 0.97 * day) * 0.62
      uMouth.value.set(mouth.x, mouth.y, mouth.z, time)
      fuming = [letOut(vents[0], time, fire), letOut(vents[1], time, fire), letOut(vents[2], time, g.fire > 0)].some(Boolean) || flame > 0
    },
    // so much of a species was cut round (x, z), within r: send it over
    send(x, z, r, key, amount, time) {
      for (part += Math.min(amount * 1.2, 4); part >= 1; part--) {
        const a = Math.random() * Math.PI * 2, d = r * Math.sqrt(Math.random())
        aFrom.setXYZW(thrown, x + d * Math.cos(a), z + d * Math.sin(a), time + 0.12 * Math.random(), Math.random())
        aRow.setX(thrown, ROW[key])
        thrown = (thrown + 1) % WISPS
        aFrom.needsUpdate = aRow.needsUpdate = true
        landed = time + FLIGHT
      }
    },
    // whether (x, z) is under it or under one of its piles
    holds(x, z) {
      return Math.hypot(x - at.x, z - at.z) < R || piles.some((p) => p.r > 0 && Math.hypot(x - p.x, z - p.z) < p.r)
    },
    // whether a ray meets it: its body, or its chimney
    hit({ origin: o, direction: d }) {
      const ox = (o.x - at.x) / 0.47, oy = (o.y - at.y - 0.55) / 0.55, oz = (o.z - at.z) / 0.47, dx = d.x / 0.47, dy = d.y / 0.55, dz = d.z / 0.47
      const b = ox * dx + oy * dy + oz * dz, a = dx * dx + dy * dy + dz * dz
      if (b < 0 && b * b >= a * (ox * ox + oy * oy + oz * oz - 1)) return true
      // (the chimney: where the ray passes it, seen from above, and how high it is there)
      const h = d.x * d.x + d.z * d.z, t = -((o.x - at.x) * d.x + (o.z - at.z) * d.z) / Math.max(h, 1e-6), y = o.y + d.y * t - at.y
      return t > 0 && y > 0.9 && y < PIPE + 0.14 && Math.hypot(o.x + d.x * t - at.x, o.z + d.z * t - at.z) < 0.14
    },
  }
}
