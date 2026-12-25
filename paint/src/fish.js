import * as THREE from 'three'
import { planAt, swellAt, sea } from './basalt.js'

// The Exotic Beach's fish: now and then a few come up out of the deep, go along the foot of the stone for a while, and sink away again. They are dark
// shapes under the water and no more (fishFrag), and shy: whatever comes at them over the water sends them off, the nearest first and the rest after it.
//
// They go in shoals (SHOALS). A shoal has a place of its own that swims along the stone, so far out from its edge, following it as it runs in and out;
// each fish keeps to its own spot about that, and is off it as often as not.

const SHOALS = [
  { n: 6, long: [0.8, 1.05], far: [1.4, 2.1], pace: 0.7, deep: -0.4, first: 3 }, // (how many, how long (m), how far out they keep (m), m/s, how deep (m), s till they first come)
  { n: 3, long: [1.3, 1.6], far: [1.8, 2.6], pace: 0.52, deep: -0.52, first: 19 },
]
const DOWN = -3.8 // m: down there nothing is seen of them
const OUT = 3 // m: so much farther from the stone they come up out of the deep, and go down again
const BED = 0.32 // m they keep over the stone under them
const STAY = [26, 46], GONE = [36, 84] // s: how long they are about, and gone
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const turnTo = (a, b) => { const d = (b - a) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d }

// One a metre long, its nose at z 0.5: rings of six points along it, higher than they are broad, then its tail fin and the two at its sides
function body() {
  const at = [0, 0.05, 0.16, 0.32, 0.5, 0.68, 0.82, 0.9], w = [0.006, 0.05, 0.086, 0.098, 0.085, 0.054, 0.024, 0.012], h = [0.006, 0.05, 0.094, 0.116, 0.102, 0.064, 0.03, 0.024]
  const pos = [], nor = [], idx = [], N = 6
  at.forEach((s, i) => {
    for (let k = 0; k < N; k++) {
      const a = ((k + 0.5) / N) * 2 * Math.PI, x = Math.cos(a) / w[i], y = Math.sin(a) / h[i], l = Math.hypot(x, y)
      pos.push(w[i] * Math.cos(a), h[i] * Math.sin(a), 0.5 - s)
      nor.push(x / l, y / l, 0)
      if (i) { const b = i * N + k, c = i * N + ((k + 1) % N); idx.push(b - N, c - N, c, b - N, c, b) }
    }
  })
  const fin = (...p) => { const o = pos.length / 3; p.forEach(([x, y, s, ny]) => { pos.push(x, y, 0.5 - s); nor.push(ny ? 0 : 1, ny, 0) }); for (let i = 1; i + 1 < p.length; i++) idx.push(o, o + i, o + i + 1) }
  fin([0, 0.02, 0.87, 0], [0, 0.15, 1.05, 0], [0, 0, 0.96, 0], [0, -0.14, 1.03, 0], [0, -0.02, 0.87, 0])
  for (const s of [1, -1]) fin([s * 0.08, -0.03, 0.26, 1], [s * 0.21, -0.045, 0.43, 1], [s * 0.075, -0.03, 0.38, 1])
  return { pos, nor, idx }
}

// seen(x, z): whether that place is in the picture
export function createFish(material, seen, random = Math.random) {
  const most = SHOALS.reduce((n, s) => n + s.n, 0), g = new THREE.InstancedBufferGeometry(), b = body(), rnd = ([p, q]) => lerp(p, q, random())
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3))
  g.setIndex(b.idx)
  const attr = (name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a }
  const iAt = attr('iAt'), iHow = attr('iHow') // where (x, y, z) and its heading; how long it is, where in its stroke, how hard it swims, how far it leans over
  g.instanceCount = 0
  const mesh = new THREE.Mesh(g, material)
  mesh.frustumCulled = mesh.visible = false

  const shoals = SHOALS.map((how) => ({ how, here: false, due: how.first, x: 0, z: 0, a: 0, side: 1, far: 2, shy: 0, left: 0, to: null, down: 1, gone: 0, list: [] }))
  const out = [0, 0] // (the way out from the stone at a place, and how far from its edge that lies)
  function edge(x, z) {
    const E = 0.4, gx = planAt(x + E, z, 1) - planAt(x - E, z, 1), gz = planAt(x, z + E, 1) - planAt(x, z - E, 1), l = Math.hypot(gx, gz) || 1
    out[0] = gx / l; out[1] = gz / l
    return planAt(x, z, 1)
  }

  // a shoal comes: somewhere in the picture, off the stone, where it is deep; and so that its way leads on through the picture
  function come(s) {
    for (let k = 0; k < 260; k++) {
      const r = 3 + 11 * Math.sqrt(random()), t = random() * 2 * Math.PI, x = r * Math.cos(t), z = r * Math.sin(t), far = rnd(s.how.far), e = edge(x, z)
      if (Math.abs(e - far) > 0.8 || planAt(x, z, 0) > s.how.deep - 0.5 || !seen(x, z)) continue
      const side = random() < 0.5 ? 1 : -1, on = (d) => seen(x - out[1] * d, z + out[0] * d)
      s.side = on(3 * side) ? side : -side
      if (!on(3 * s.side) && k < 200) continue
      // (it comes up some way off, over the deep, and swims in to there aslant)
      const [ox, oz] = out, x0 = x + OUT * (ox + oz * s.side), z0 = z + OUT * (oz - ox * s.side)
      if (planAt(x0, z0, 0) > -2.2 || planAt(x0, z0, 1) < far + 1.6) continue
      Object.assign(s, { here: true, x: x0, z: z0, to: [x, z], down: 1, far, shy: 0, left: rnd(STAY), a: Math.atan2(x - x0, z - z0) })
      s.list = Array.from({ length: s.how.n - (random() < 0.4 ? 1 : 0) }, (_, i) => {
        // (one in front, the others behind it to either side)
        const back = i ? 0.25 + 0.42 * Math.floor((i + 1) / 2) + 0.3 * random() : 0, across = i ? (i % 2 ? 1 : -1) * (0.2 + 0.26 * Math.ceil(i / 2) * (0.5 + random())) : 0
        const f = { x: 0, z: 0, y: DOWN - 0.4 * random(), a: s.a, v: s.how.pace, long: rnd(s.how.long), back, across, own: random() * 60, stroke: random() * 6, fear: 0, wait: 0, fa: 0, lean: 0, age: 0 }
        ;[f.x, f.z] = spot(s, f, 0)
        return f
      })
      return true
    }
    return false
  }
  // its own spot in the shoal, which it is never quite at
  const spot = (s, f, t) => {
    const b = f.back + 0.16 * Math.sin(t * 0.7 + f.own), c = f.across + 0.14 * Math.sin(t * 0.53 + 2 * f.own), sa = Math.sin(s.a), ca = Math.cos(s.a), k = f.long / 0.6
    return [s.x + k * (-sa * b + ca * c), s.z + k * (-ca * b - sa * c)]
  }

  // it flees from (x, z), and out to sea, in a moment
  function fright(f, x, z, wait) {
    const dx = f.x - x, dz = f.z - z, l = Math.hypot(dx, dz) + 0.1
    edge(f.x, f.z)
    f.wait = wait
    f.fa = Math.atan2(dx / l + 0.85 * out[0], dz / l + 0.85 * out[1]) + 0.8 * (random() - 0.5)
  }

  // cur: the cursor on the sea, { on, x, z, v (m/s), down }; rough: a storm keeps them down; often: P.basalt.fish
  function step(dt, t, cur, rough, often) {
    for (const s of shoals) {
      if (!s.here) {
        s.due -= dt * often
        if (s.due <= 0 && !(rough || often <= 0 || come(s))) s.due = 1.5
        if (!s.here) continue
      }
      // ---- the shoal's own way: in from the deep; along the stone, so far out from it; and off again down the slope ----
      // (down: 1 as deep as they go .. 0 up where they are seen)
      s.left -= dt
      s.shy = Math.max(0, s.shy - dt / 5)
      const going = s.left <= 0 || rough || often <= 0 || Math.hypot(s.x, s.z) > 17
      let to
      if (going) {
        const E = 0.6, gx = planAt(s.x + E, s.z, 0) - planAt(s.x - E, s.z, 0), gz = planAt(s.x, s.z + E, 0) - planAt(s.x, s.z - E, 0)
        to = Math.hypot(gx, gz) > 0.02 ? Math.atan2(-gx, -gz) : s.a
        s.down = Math.min(1, s.down + dt / 5)
      } else if (s.to) {
        const dx = s.to[0] - s.x, dz = s.to[1] - s.z, d = Math.hypot(dx, dz)
        to = Math.atan2(dx, dz)
        s.down = smooth(0.4, 3.6, d)
        if (d < 0.7 || s.shy) s.to = null
      } else {
        const pull = clamp((s.far + 1.3 * s.shy - edge(s.x, s.z)) * 0.7, -1, 1)
        to = Math.atan2(-out[1] * s.side + out[0] * pull, out[0] * s.side + out[1] * pull) + 0.35 * Math.sin(t * 0.31 + s.how.first)
        s.down = Math.max(0, s.down - dt / 2)
      }
      s.a += clamp(turnTo(s.a, to), -1.5 * dt, 1.5 * dt)
      const pace = s.how.pace * (1 + 0.9 * s.shy + (going || s.to ? 0.35 : 0))
      s.x += Math.sin(s.a) * pace * dt
      s.z += Math.cos(s.a) * pace * dt
      let last = -99
      for (const f of s.list) {
        // ---- what frightens it: the cursor close by, from farther the faster it comes; and another that has taken fright beside it ----
        if (cur.on && f.fear < 0.35 && !f.wait) {
          const d = Math.hypot(f.x - cur.x, f.z - cur.z)
          if (d < 0.75 + 0.45 * Math.min(cur.v, 3) + (cur.down ? 0.4 : 0)) { fright(f, cur.x, cur.z, 0.02 + 0.05 * d + 0.05 * random()); s.from = [cur.x, cur.z] }
        }
        if (f.wait && (f.wait -= dt) <= 0) {
          f.wait = 0; f.fear = 1; s.shy = 1
          for (const o of s.list) if (o !== f && o.fear < 0.35 && !o.wait && Math.hypot(o.x - f.x, o.z - f.z) < 1.3) fright(o, ...s.from, 0.05 + 0.1 * random())
        }
        f.fear *= Math.exp(-dt / 0.75)
        if (f.fear < 0.02) f.fear = 0
        // ---- where it wants to go: its spot, or away ----
        const apart = 0.7 * f.long, [px, pz] = spot(s, f, t), dx = px - f.x, dz = pz - f.z, afraid = smooth(0.06, 0.3, f.fear)
        let wx = Math.sin(s.a) * pace + dx * 0.8, wz = Math.cos(s.a) * pace + dz * 0.8
        const l = Math.hypot(wx, wz), top = 1.5 * pace + 0.35
        if (l > top) { wx *= top / l; wz *= top / l }
        wx = lerp(wx, Math.sin(f.fa) * 3.6 * f.fear, afraid); wz = lerp(wz, Math.cos(f.fa) * 3.6 * f.fear, afraid)
        for (const o of s.list) { const ax = f.x - o.x, az = f.z - o.z, d = Math.hypot(ax, az); if (o !== f && d < apart && d > 1e-4) { wx += (ax / d) * (apart - d) * 3; wz += (az / d) * (apart - d) * 3 } }
        // (and never up onto the stone)
        const bed = planAt(f.x, f.z, 0) - sea.level, room = s.how.deep - 0.22 - bed
        if (room < 0.2) { edge(f.x, f.z); const k = 2.6 * clamp((0.2 - room) / 0.45); wx += out[0] * k; wz += out[1] * k }
        const v = Math.hypot(wx, wz), turn = clamp(turnTo(f.a, Math.atan2(wx, wz)) * lerp(4, 16, afraid), -lerp(2.6, 17, afraid), lerp(2.6, 17, afraid))
        f.a += turn * dt
        f.v += (v - f.v) * Math.min(1, dt * lerp(2.2, 12, afraid))
        f.x += Math.sin(f.a) * f.v * dt
        f.z += Math.cos(f.a) * f.v * dt
        // (one that has fled far out goes down there as well)
        const y = lerp(s.how.deep - 0.12 * Math.sin(t * 0.4 + f.own), DOWN, Math.max(s.down, 0.6 * smooth(0.8, OUT, planAt(f.x, f.z, 1) - s.far))) - 0.35 * f.fear
        f.y = Math.max(f.y + clamp((y - f.y) * 1.4, -1.1, 0.9) * dt, bed + BED)
        f.stroke += dt * (4.5 + 11 * f.v)
        f.lean += (clamp(-turn * 0.16, -1, 1) - f.lean) * Math.min(1, dt * 9)
        f.age += dt
        last = Math.max(last, f.y)
      }
      // (gone, once the deep has them; over a shallow bed, once they are only just to be made out)
      s.gone = going ? s.gone + dt : 0
      if (last < (s.gone > 9 ? -1 : s.gone > 0 ? -2.2 : -99)) { s.here = false; s.list = []; s.due = rnd(GONE) }
    }
  }

  // once a frame, dt s on
  function update(dt, t, cur, rough, often) {
    for (let left = dt, n = Math.max(1, Math.ceil(dt / 0.04)), k = 0; k < n; k++) step(left / n, t - left + (left * (k + 1)) / n, cur, rough, often)
    let i = 0
    for (const s of shoals) for (const f of s.list) {
      // (it goes up and down with the swell over it, and never breaks the surface)
      const over = swellAt(f.x, f.z)
      iAt.setXYZW(i, f.x, Math.min(sea.level + f.y + 0.6 * (over - sea.level), over - 0.15 - 0.13 * f.long), f.z, f.a)
      iHow.setXYZW(i++, f.long * smooth(0, 1.4, f.age), f.stroke, clamp(0.25 + 0.35 * f.v), f.lean)
    }
    g.instanceCount = i
    iAt.needsUpdate = iHow.needsUpdate = true
    mesh.visible = i > 0
  }
  function clear() {
    for (const s of shoals) { s.here = false; s.list = []; s.due = s.how.first }
    g.instanceCount = 0
    mesh.visible = false
  }
  return { mesh, update, clear, shoals, get list() { return shoals.flatMap((s) => s.list) } }
}
