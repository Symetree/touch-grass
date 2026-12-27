// The rocks of all maps (rockkinds.js, stones.js): that every shape can be made, that they stand in the ground, that a map has all of its own
// whichever map was open before it, that the cursor meets them where they are drawn, and that what lies loose on them comes off under it and comes back. Needs the dev server. (The Exotic Dunes' own: exotictest.mjs.)
//   node scripts/rocktest.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190', ROCKY = ['crag', 'scree', 'falls', 'mesa', 'frost'], ALL = ['marsh', 'stream', 'volcano', 'beach', ...ROCKY]
let browser, page
const problems = []
before(async () => {
  browser = await launch()
  page = await browser.newPage()
  await page.setViewport({ width: 640, height: 360 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => (m.type() === 'error' || m.type().startsWith('warn')) && /THREE|shader|program|WebGL/i.test(m.text()) && problems.push(m.text().slice(0, 400)))
  await page.goto(`${SITE}/?map=falls`)
  await page.waitForFunction(() => window.__paint)
  await page.evaluate(() => {
    const g = window.__paint
    window.requestAnimationFrame = () => 0 // (only step() moves anything)
    g.P.tod.speed = 0
    g.P.tod.hour = 11
    // the picture of a map's rocks as they lie along the light, in few numbers
    window.laid = (map) => {
      g.setMap(map)
      g.step(3, 1 / 30)
      const rt = g.stones.layRT, half = new Uint16Array(rt.width * rt.height * 4)
      g.renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, half)
      let n = 0, sum = 0
      for (let i = 0; i < half.length; i += 4) if (half[i] !== 0 && !(half[i] & 0x8000)) { n++; sum = (sum * 31 + half[i]) % 1e9 }
      return { rocks: g.stones.rocks.length, n, sum }
    }
  })
})
after(() => browser?.close())

test('a map has all of its rocks, whichever was open before it', async () => {
  const r = await page.evaluate((all) => {
    const a = {}, b = {}
    for (const m of all) a[m] = window.laid(m)
    for (const m of [...all].reverse()) b[m] = window.laid(m)
    return { a, b }
  }, ALL)
  for (const m of ALL) assert.ok(r.a[m].rocks > 10 && r.a[m].n > 1000, `${m}: ${JSON.stringify(r.a[m])}`)
  assert.deepEqual(r.b, r.a)
})

test('every shape can be made: closed, about as high as it says, on a foot of its own', async () => {
  const r = await page.evaluate(async () => {
    const g = window.__paint, { SHAPES } = await import('/src/rockkinds.js'), bad = [], tall = []
    for (let i = 0; i < SHAPES.length; i += 12) {
      const kit = SHAPES.slice(i, i + 12).map((s) => s.name)
      g.stones.open(kit, kit.map((shape, k) => ({ shape, x: k * 4 - 22, y: 0, z: 0, H: 1, L: 1, W: 1, yaw: 0, lx: 0, lz: 0, flip: 1, h: 0.5, hue: 0, share: 0, tone: 0, low: 1 })))
      kit.forEach((name) => {
        const v = g.stones.K.list.findIndex((n) => SHAPES[n].name === name)
        // (in from outside, every way: it has to be met, once)
        let top = 0, least = Infinity
        for (let a = 0; a < 24; a++) for (let e = 0; e < 7; e++) {
          const c = Math.cos((e / 6) * 1.5), d = [Math.cos(a / 24 * 6.2832) * c, Math.sin((e / 6) * 1.5), Math.sin(a / 24 * 6.2832) * c]
          let far = 0
          for (let t = 2.4; t > 0; t -= 0.02) if (g.stones.reach(v, d[0] * t, 0.02 + d[1] * t, d[2] * t) > 1) { far = t; break }
          least = Math.min(least, far)
          top = Math.max(top, far * d[1])
        }
        tall.push(top)
        if (!(least > 0.1 && top > 0.6 && top < 1.3)) bad.push([name, +least.toFixed(2), +top.toFixed(2)])
      })
    }
    return { bad, n: tall.length }
  })
  assert.ok(r.n >= 40, `${r.n} shapes`)
  assert.deepEqual(r.bad, [])
})

test('on the rocky maps they stand in the ground, and the middle is open', async () => {
  const r = await page.evaluate(async (maps) => {
    const g = window.__paint, { terrainHeight } = await import(performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\/src\/fields\.js/.test(n)).pop()), out = {}
    for (const m of maps) {
      g.setMap(m)
      g.step(3, 1 / 30)
      const R = g.stones.rocks, land = []
      for (let x = -14; x <= 14; x += 0.5) for (let z = -14; z <= 14; z += 0.5) land.push(terrainHeight(x, z))
      out[m] = {
        n: R.length, middle: R.filter((o) => Math.hypot(o.x, o.z) < 1.2).length, drop: Math.max(...land) - Math.min(...land),
        // (over the ground all round; those that make up a headland's drop, and what stands out in the valley, have only that under them)
        hang: R.filter((o) => { if (o.solid && terrainHeight(o.x, o.z) < -5) return false; let low = Infinity; for (let a = 0; a < 12; a++) { const u = Math.cos(a / 12 * 6.2832) * o.L * 0.75, v = Math.sin(a / 12 * 6.2832) * o.W * 0.75, c = Math.cos(o.yaw), s = Math.sin(o.yaw); low = Math.min(low, o.y - terrainHeight(o.x + u * c - v * s, o.z + u * s + v * c)) } return low > 0 }).length,
      }
    }
    return out
  }, ROCKY)
  // (the Rocky Dunes are the floor of a canyon: its height is in the cliffs, and few rocks lie on the sand; and the Rocky Falls' ridges are one skin of rock, massif.js, so only boulders are left there)
  for (const m of ROCKY) assert.ok(r[m].n > (m === 'falls' ? 30 : m === 'mesa' ? 60 : 100) && r[m].middle === 0 && r[m].hang === 0 && r[m].drop > (m === 'mesa' ? 2 : 4), `${m}: ${JSON.stringify(r[m])}`)
})

test('the cursor meets a rock as it is drawn', async () => {
  const r = await page.evaluate((maps) => {
    const g = window.__paint, out = {}
    for (const m of maps) {
      g.setMap(m)
      g.setGame({ yaw: 30, dist: 16 })
      g.step(4, 1 / 30)
      // (straight down on each of the larger ones: what topAt says is what a ray from above meets)
      let far = 0, n = 0, off = 0
      for (const o of g.stones.rocks) {
        if (o.H < 0.5 || Math.hypot(o.x, o.z) > 14) continue
        // (the cursor passes over what is under 12 cm: not where one of those lies on it)
        if (g.stones.rocks.some((s) => s.H < 0.12 && Math.hypot(s.x - o.x, s.z - o.z) < 1.5 * s.r)) continue
        const at = { y: -99, gx: 0, gz: 0 }
        if (!g.stones.topAt(o.x, o.z, at)) continue
        const hit = g.stones.meets({ x: o.x, y: 30, z: o.z }, { x: 0, y: -1, z: 0 }, 60)
        n++
        const by = (hit ? Math.abs(hit.y - at.y) : 9) / Math.max(1, o.H / 4) // (a great one is as rough as it is large)
        far = Math.max(far, by)
        if (by > 0.12) off++
      }
      out[m] = { n, far, off }
    }
    return out
  }, ROCKY)
  for (const m of ROCKY) assert.ok(r[m].n > (m === 'falls' || m === 'mesa' ? 3 : 10) && r[m].off <= Math.max(1, r[m].n * 0.02) && r[m].far < 0.3, // (one in fifty, or one on a map, may be read right on a crack or a step)
    `${m}: ${JSON.stringify(r[m])}`)
})

test("the Rocky Falls' turf reaches to where its rock breaks off, and the cursor meets the ridges' sides", async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, out = { n: 0, met: 0 }, bare = []
    g.setMap('falls')
    g.step(3, 1 / 30)
    const C = g.crags.cascade, turn = (k, n) => [Math.cos((k / n) * 6.2832), Math.sin((k / n) * 6.2832)]
    const sod = g.U.uSod.value.image, root = (x, z) => sod.data[(Math.floor((z / 44 + 0.5) * sod.height) * sod.width + Math.floor((x / 44 + 0.5) * sod.width)) * 4]
    for (const t of C.tiers) {
      const [x0, z0] = t.blobs[0].at
      for (let k = 0; k < 36; k++) {
        // (out from the middle to where the rock breaks off: e; and the last place on that way where grass roots: r)
        const [c, s] = turn(k, 36)
        let e = 0, r = 0
        for (let d = 0; d < 9; d += 0.03) {
          const x = x0 + c * d, z = z0 + s * d
          if (Math.hypot(x, z) > 19 || C.tiers.some((o) => o !== t && o.d(x, z) < 0.3)) { e = 0; break }
          if (C.rockAt(x, z) < t.top - 0.6 && t.d(x, z) > -0.6) break
          e = d
          if (Math.abs(root(x, z)) < 900) r = d
        }
        if (e < 0.6) continue
        bare.push(e - r)
        // (and a ray that comes down at 32 degrees on the side there meets it, or something before it)
        const w = { x: -c * 0.848, y: -0.53, z: -s * 0.848 }, hit = g.massif.meets({ x: x0 + c * e - w.x * 6, y: t.top - 0.8 - w.y * 6, z: z0 + s * e - w.z * 6 }, w, 20)
        out.n++
        if (hit && hit.t < 7.5) out.met++
      }
    }
    bare.sort((a, b) => a - b)
    return { ...out, half: bare[bare.length >> 1], most: bare[Math.floor(bare.length * 0.9)] }
  })
  assert.ok(r.n > 300 && r.half < 0.12 && r.most < 0.35 && r.met > 0.95 * r.n, JSON.stringify(r))
})

test("the cursor meets the Rocky Dunes' cliffs on the far side", async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, out = {}
    g.setMap('mesa')
    g.step(3, 1 / 30)
    for (const yaw of [0, 90, 180, 270]) {
      const a = (yaw * Math.PI) / 180, eye = { x: 13.57 * Math.sin(a), y: 8.46, z: 13.57 * Math.cos(a) }, o = (out[yaw] = { n: 0, met: 0 })
      for (let k = -12; k <= 12; k++) {
        // (out from the middle, away from the eye, to where the rock first stands well over the sand)
        const b = a + Math.PI + k * 0.05, x1 = Math.sin(b), z1 = Math.cos(b)
        let d = 4
        while (d < 16 && g.canyon.topAt(x1 * d, z1 * d) < 2.5) d += 0.1
        if (d >= 16) continue // (its open end)
        const to = { x: x1 * d - eye.x, y: 1.6 - eye.y, z: z1 * d - eye.z }, l = Math.hypot(to.x, to.y, to.z), hit = g.canyon.meets(eye, { x: to.x / l, y: to.y / l, z: to.z / l }, 60)
        o.n++
        // (no further off than that; a little nearer where a ledge stands out before it)
        if (hit && hit.t < l + 0.5 && hit.t > l - 4 && g.canyon.topAt(hit.x, hit.z) > hit.y - 0.1) o.met++
      }
    }
    return out
  })
  for (const yaw of [90, 270]) assert.ok(r[yaw].n > 12, `a wall on that side: ${JSON.stringify(r)}`)
  for (const yaw in r) assert.ok(r[yaw].met >= 0.95 * r[yaw].n, `${yaw}: ${JSON.stringify(r)}`)
})

for (const [map, weather, dist = 10] of [['frost', 'snowfall'], ['mesa', 'breezy', 16], ['volcano', 'breezy']]) test(`what lies on the rocks comes off under the cursor, and comes back: ${map}`, async () => {
  await page.mouse.move(2, 2)
  await page.evaluate((map, weather, dist) => {
    const g = window.__paint
    g.setMap(map)
    g.weather(weather, true)
    g.setGame({ yaw: 20, dist })
    g.step(6, 1 / 30)
    const half = (v) => { const e = (v >> 10) & 31, x = e ? 2 ** (e - 15) * (1 + (v & 1023) / 1024) : 2 ** -24 * (v & 1023); return v & 0x8000 ? -x : x }
    // how much of it lies within r of (x, z), and how much there is in all beyond 1.5 m of there (m³)
    window.lies = (x, z, r) => {
      const rt = g.stones.lying.R.lie, n = rt.width, [x0, z0, w] = g.stones.look.uLieR.value.toArray(), px = new Uint16Array(n * n * 4), c = w / n
      g.renderer.readRenderTargetPixels(rt, 0, 0, n, n, px)
      let near = 0, rest = 0
      for (let i = 0; i < n * n; i++) {
        const d = Math.hypot(x0 + ((i % n) + 0.5) * c - x, z0 + (Math.floor(i / n) + 0.5) * c - z), v = half(px[i * 4])
        if (d < r) near += v
        else if (d > 1.5) rest += v
      }
      return { near: (near * c * c) / (Math.PI * r * r), rest: rest * c * c }
    }
  }, map, weather, dist)
  await new Promise((r) => setTimeout(r, 300))
  // (from one side after another, over each place where a good deal of it lies on a rock and is in focus, till the cursor meets one)
  const box = await page.$eval('#view', (e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height] })
  let at = null, tried = 0
  const all = []
  for (let yaw = 20; yaw < 380 && !at; yaw += 45) {
   all.length = 0
   all.push(...await page.evaluate((yaw, dist) => {
    const g = window.__paint, out = [], v = g.U.uSunDir.value.clone()
    g.setGame({ yaw, dist })
    g.step(3, 1 / 30)
    for (let x = -7; x <= 7; x += 0.3) for (let z = -7; z <= 7; z += 0.3) {
      const o = { y: -99 }
      g.stones.topAt(x, z, o)
      if (o.y < -50 || g.stones.lying.depthAt(x, z) / g.stones.loose.deep < 0.6 || g.reachAt(x, z, o.y) < 0.96) continue
      v.set(x, o.y + 0.05, z).project(g.camera())
      if (Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95) out.push([v.x * 0.5 + 0.5, 0.5 - v.y * 0.5])
    }
    return out
   }, yaw, dist))
   for (const [u, w] of all) {
    if (at) break
    const p = [box[0] + box[2] * u, box[1] + box[3] * w]
    await page.mouse.move(...p)
    const h = await page.evaluate(() => { const g = window.__paint; g.step(1, 1 / 60); const p = g.pointer, o = { y: -99 }; if (p.over && p.rock) g.stones.topAt(p.x, p.z, o); return p.over && p.rock && o.y > -50 && g.reachAt(p.x, p.z, o.y) > 0.95 ? { x: p.x, z: p.z, deep: g.stones.lying.depthAt(p.x, p.z) / g.stones.loose.deep } : null })
    if (h) tried++
    if (h && h.deep > 0.6) at = { ...h, p }
   }
  }
  assert.ok(at, `nothing lies on any of the ${tried} spots on rocks that were tried`)
  const lies = () => page.evaluate((x, z) => window.lies(x, z, 0.15), at.x, at.z)
  const was = await lies()
  await page.mouse.down()
  await page.evaluate(() => window.__paint.step(3, 1 / 60))
  await page.mouse.up()
  await page.mouse.move(2, 2)
  const now = await lies()
  assert.ok(now.near < 0.1 * was.near, `it is cleared: ${JSON.stringify([was, now])}`)
  assert.ok(Math.abs(now.rest / was.rest - 1) < 0.01, `and nothing else is: ${JSON.stringify([was, now])}`)
  await page.evaluate(() => window.__paint.step(130, 0.5))
  const later = await lies()
  assert.ok(later.near > 0.85 * was.near, `a minute later it lies there again: ${JSON.stringify([was, later])}`)
})

test("the Rocky Dunes' cliff before the camera is seen through, evenly, and the cursor goes through it", async () => {
  await page.mouse.move(2, 2)
  await page.evaluate(() => { const g = window.__paint; g.setMap('mesa'); g.weather('breezy', true); g.P.tod.hour = 12; g.setGame({ yaw: 270, dist: 16 }); g.step(8, 1 / 30) })
  const box = await page.$eval('#view', (e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height] }), r = {}
  for (const yaw of [60, 225, 270, 315]) {
    r[yaw] = await page.evaluate((yaw) => {
      const g = window.__paint, gl = g.renderer.getContext()
      g.setGame({ yaw, dist: 16 })
      g.step(4, 1 / 30)
      g.step(1, 1 / 240)
      // (it is there or not pixel by pixel, in a pattern of four by four: in the picture none of that may be left. How light each of the sixteen comes out, over the lower half)
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight >> 1, px = new Uint8Array(w * h * 4), sum = Array(16).fill(0), n = Array(16).fill(0)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
      for (let y = 0; y < h - (h % 4); y++) for (let x = 0; x < w - (w % 4); x++) { const i = (y * w + x) * 4, k = (y % 4) * 4 + (x % 4); sum[k] += px[i] + px[i + 1] + px[i + 2]; n[k]++ }
      const m = sum.map((s, k) => s / n[k] / 765)
      return { through: g.stones.own.uSee.value, spread: Math.max(...m) - Math.min(...m), light: m[0] }
    }, yaw)
    await page.mouse.move(box[0] + box[2] * 0.5, box[1] + box[3] * 0.72)
    Object.assign(r[yaw], await page.evaluate(() => { const g = window.__paint; g.step(1, 1 / 60); const p = g.pointer; return { rock: !!p.rock, far: Math.hypot(p.x, p.z) } }))
  }
  for (const yaw in r) assert.ok(r[yaw].through === 1 && r[yaw].light > 0.1 && r[yaw].spread < 0.004 && !r[yaw].rock && r[yaw].far < 7, `${yaw}: ${JSON.stringify(r[yaw])}`)
})

test('a faint stroke takes its share of what lies on a rock', async () => {
  await page.mouse.move(2, 2)
  const r = await page.evaluate(async () => {
    const g = window.__paint, L = g.stones.lying, wait = (ms) => new Promise((r) => setTimeout(r, ms))
    const half = (v) => { const e = (v >> 10) & 31, x = e ? 2 ** (e - 15) * (1 + (v & 1023) / 1024) : 2 ** -24 * (v & 1023); return v & 0x8000 ? -x : x }
    const mean = ({ x, z }) => { const rt = L.R.lie, n = rt.width, [x0, z0, w] = L.L.uLieR.value.toArray(), c = w / n, m = Math.ceil(0.15 / c), s = 2 * m + 1, px = new Uint16Array(4 * s * s); g.renderer.readRenderTargetPixels(rt, Math.floor((x - x0) / c) - m, Math.floor((z - z0) / c) - m, s, s, px); let sum = 0; for (let i = 0; i < px.length; i += 4) sum += half(px[i]); return sum }
    g.setMap('frost')
    g.setGame({ yaw: 20, dist: 16 })
    for (let i = 0; i < 3; i++) { g.step(3, 1 / 30); await wait(300) }
    const spots = []
    for (let x = -7; x <= 7; x += 0.35) for (let z = -7; z <= 7; z += 0.35) { const o = { y: -99 }; g.stones.topAt(x, z, o); if (o.y > -50 && L.depthAt(x, z) / g.stones.loose.deep > 0.7 && spots.every((s) => Math.hypot(s.x - x, s.z - z) > 1.7)) spots.push({ x, z, y: o.y }) }
    return spots.slice(0, 12).map((s, i) => { const k = i % 2 ? 0.6 : 0.3, was = mean(s); L.brush(s, s, 0.5, k); return [k, mean(s) / was] })
  })
  assert.ok(r.length >= 6, JSON.stringify(r))
  // (one of them may lie under a ledge, out of its reach)
  assert.ok(r.filter(([k, left]) => Math.abs(left - (1 - k)) < 0.08).length >= r.length - 1, JSON.stringify(r))
})

test("the rain wets the sand on the Rocky Dunes' rocks as it does the ground's", async () => {
  await page.mouse.move(2, 2)
  const r = await page.evaluate(async () => {
    const g = window.__paint, gl = g.renderer.getContext(), { terrainHeight: H } = await import(performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\/src\/fields\.js/.test(n)).pop())
    g.setMap('mesa')
    g.P.tod.hour = 12
    g.weather('downpour', true)
    const D = g.U.uDamp.value, set = D.set
    const look = (wet) => {
      D.set = function () { this.x = this.y = this.z = this.w = wet; return this }
      g.setGame({ yaw: 0, dist: 16 })
      g.step(8, 1 / 30)
      g.step(1, 1 / 240)
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), v = g.U.uSunDir.value.clone(), S = { rocks: [], ground: [] }
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
      for (let x = -7; x <= 7; x += 0.1) for (let z = -7; z <= 7; z += 0.1) {
        const y = H(x, z), top = g.canyon.topAt(x, z), o = { y: -99 }
        g.stones.topAt(x, z, o)
        const up = Math.max(top, o.y), on = up > y + 0.25
        if (on ? up > 3.2 || g.stones.lying.depthAt(x, z) / g.stones.loose.deep < 0.9 : up > y - 0.4 || y < g.U.uMarsh.value.y + 0.1) continue
        v.set(x, on ? up : y, z).project(g.camera())
        if (Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) continue
        const i = (Math.floor((v.y * 0.5 + 0.5) * h) * w + Math.floor((v.x * 0.5 + 0.5) * w)) * 4
        S[on ? 'rocks' : 'ground'].push((0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]) / 255)
      }
      return Object.fromEntries(Object.entries(S).map(([k, a]) => [k, [a.length, a.reduce((p, q) => p + q, 0) / a.length]]))
    }
    const dry = look(0), wet = look(1)
    D.set = set
    return { rocks: [dry.rocks[0], wet.rocks[1] / dry.rocks[1]], ground: [dry.ground[0], wet.ground[1] / dry.ground[1]] }
  })
  assert.ok(r.rocks[0] > 20 && r.ground[0] > 100, JSON.stringify(r))
  assert.ok(r.rocks[1] < 0.9 && Math.abs(r.rocks[1] - r.ground[1]) < 0.12, JSON.stringify(r))
})

test("on the Rocky Dunes a dune's own shade and the shadows the rocks throw on it are one", async () => {
  await page.mouse.move(2, 2)
  const r = await page.evaluate(async () => {
    const g = window.__paint, gl = g.renderer.getContext(), { terrainHeight: H } = await import(performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\/src\/fields\.js/.test(n)).pop()), out = {}
    g.setMap('mesa')
    for (const hour of [8, 9]) {
      g.P.tod.hour = hour
      g.weather('breezy', true)
      const S = []
      for (const yaw of [0, 180, 300]) {
        g.setGame({ yaw, dist: 16 })
        g.step(8, 1 / 30)
        g.step(1, 1 / 240)
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), sun = g.U.uSunDir.value, v = sun.clone()
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
        // (how light the open sand is where it is turned from the sun, in the rocks' shadows and out of them)
        for (let x = -4.5; x <= 4.5; x += 0.15) for (let z = -4.5; z <= 4.5; z += 0.15) {
          const y = H(x, z), e = 0.25, nx = H(x - e, z) - H(x + e, z), nz = H(x, z - e) - H(x, z + e)
          if ((nx * sun.x + 2 * e * sun.y + nz * sun.z) / Math.hypot(nx, 2 * e, nz) > -0.1 || g.canyon.topAt(x, z) > y - 0.3 || g.stones.rocks.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.3)) continue
          v.set(x, y, z).project(g.camera ? g.camera() : g.cam)
          if (Math.abs(v.x) > 0.6 || Math.abs(v.y) > 0.6) continue
          const i = (Math.floor((v.y * 0.5 + 0.5) * h) * w + Math.floor((v.x * 0.5 + 0.5) * w)) * 4
          S.push((0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]) / 255)
        }
      }
      S.sort((a, b) => a - b)
      out[hour] = { n: S.length, dark: S[Math.floor(0.1 * S.length)], light: S[Math.floor(0.8 * S.length)] }
    }
    return out
  })
  const seen = Object.values(r).filter((o) => o.n > 100)
  assert.ok(seen.length >= 2, `dunes that shade themselves: ${JSON.stringify(r)}`)
  for (const o of seen) assert.ok(o.light - o.dark < 0.09, JSON.stringify(r))
})

test("the Rocky Dunes' grass is dry at every hour of the day", async () => {
  const r = await page.evaluate(async () => {
    const g = window.__paint, { cragRamps } = await import('/src/crags.js'), { keyAt, oklab, DESERT } = await import('/src/daylight.js'), out = {}
    for (const h of [6.5, 9, 12, 15, 17, 17.8, 18.4]) out[h] = cragRamps(g.P, 'mesa', h, 1, keyAt(g.P, h, 1, 1, DESERT).palette).stormgrass.map((c) => { const [, a, b] = oklab(c); return Math.round((Math.atan2(b, a) * 180) / Math.PI) })
    return out
  })
  // (its hue: 90 is straw, 110 olive, 140 a leaf's green)
  for (const h in r) assert.ok(r[h].length === 8 && r[h].every((v) => v > 40 && v < 122), `${h}: ${r[h]}`)
})
test('no errors', () => assert.deepEqual(problems, []))
