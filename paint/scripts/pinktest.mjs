// The Exotic Stream: that its land is the same to the code as on the screen, its river lies clear between dry banks with no rock in
// it, and pink on both sides; what a stroke does to the salt, the banks and the river, and how that passes; its salt's light after
// dark; its grass; its weathers; and that none of it is on the other maps. Needs the dev server.
//   node scripts/pinktest.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190'
let browser, page
const problems = []
before(async () => {
  browser = await launch()
  page = await browser.newPage()
  await page.setViewport({ width: 640, height: 360 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => (m.type() === 'error' || m.type().startsWith('warn')) && /THREE|shader|program|WebGL/i.test(m.text()) && problems.push(m.text().slice(0, 400)))
  await page.goto(`${SITE}/?map=pink`, { timeout: 120000 })
  await page.waitForFunction(() => window.__paint, { timeout: 120000 })
  await page.evaluate(async () => {
    const g = window.__paint
    window.requestAnimationFrame = () => 0 // (only step() moves anything)
    window.F = g.lie
    g.P.tod.speed = 0
    window.fresh = (weather = 'calm', hour = 12) => { g.P.tod.hour = hour; g.setMap('pink'); g.weather(weather, true); g.clear(); g.setGame({ yaw: 0, dist: 9 }); g.step(2, 1 / 30) }
    window.run = (s, dt = 1 / 30) => g.step(Math.round(s / dt), dt)
    window.floats = (rt) => { const o = new Uint16Array(rt.width * rt.height * 4); g.renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, o); return o }
    window.half = (h) => { const e = (h >> 10) & 31, f = h & 1023, s = h & 32768 ? -1 : 1; return s * (e ? 2 ** (e - 15) * (1 + f / 1024) : (2 ** -14 * f) / 1024) }
    // how much pink there is in the river, and where along it that is, on average (m)
    window.dye = () => {
      const w = g.fields.W.wave, N = Math.round(w.size / w.texel), seen = g.fields.waveRT()
      const a = window.floats(seen)
      let sum = 0, at = 0, most = 0
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = window.half(a[(j * N + i) * 4 + 2]); sum += v; at += v * (w.rect.x + (i + 0.5) / N * w.rect.z); most = Math.max(most, v) }
      return { sum, at: at / Math.max(sum, 1e-6), most }
    }
    // a spot near the middle for which ok(saltAt) holds, all along a stroke of 1.2 m that runs the way of dir(x, z)
    window.spot = (ok) => { for (let r = 0.5; r < 6; r += 0.2) for (let a = 0; a < 6.28; a += 0.15) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if ([0, 0.4, 0.8, 1.2].every((d) => ok(g.saltAt(x + d, z)))) return [[x, z], [x + 1.2, z]] } }
  })
}, { timeout: 240000 })
after(() => browser?.close())

test('its land is the same to the code as on the screen', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, off = []
    window.fresh()
    const rt = g.fields.terrainRT, w = g.fields.W.terrain, n = rt.width, a = window.floats(rt)
    for (let k = 0; k < 4000; k++) {
      const i = (k * 7919) % (n * n), x = w.rect.x + ((i % n) + 0.5) / n * w.rect.z, z = w.rect.y + (Math.floor(i / n) + 0.5) / n * w.rect.w
      if (Math.hypot(x, z) < 16) off.push(Math.abs(window.half(a[i * 4]) - window.F.terrainHeight(x, z)))
    }
    return { n: off.length, most: Math.max(...off) }
  })
  assert.ok(r.n > 150 && r.most < 0.01, JSON.stringify(r))
})

test('a winding river between narrow dry banks, none under it steeper than the camera looks, and all the rest pink', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, F = window.F, h = F.terrainHeight
    window.fresh()
    let bare = 0, wet = 0, low = 9, deep = 0, steep = 0, left = 0, right = 0, all = 0
    for (let x = -13; x <= 13; x += 0.2) for (let z = -13; z <= 13; z += 0.2) {
      if (Math.hypot(x, z) > 13) continue
      const [e, into, , ac] = g.saltAt(x, z), y = h(x, z)
      all++
      if (e < 0) { wet++; deep = Math.min(deep, y); steep = Math.max(steep, Math.hypot(h(x + 0.05, z) - h(x - 0.05, z), h(x, z + 0.05) - h(x, z - 0.05)) / 0.1) }
      else if (e > 0.3) low = Math.min(low, y)
      if (into > 0) ac > 0 ? left++ : right++
      else if (e > 0) bare++
    }
    return { bare: bare / all, wet: wet / all, low, deep, steep, left: left / all, right: right / all }
  })
  assert.ok(r.wet > 0.1 && r.wet < 0.25 && r.low > 0.03 && r.deep < -0.45 && r.steep < Math.tan(32 * Math.PI / 180), JSON.stringify(r))
  assert.ok(r.left > 0.2 && r.right > 0.2 && r.left + r.right > 0.65 && r.bare < 0.15, JSON.stringify(r))
})

test('no rock, reed or leaf on it, and what floats on the river goes with it', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, o = {}
    window.fresh('breezy')
    window.run(5)
    let stone = 0
    for (let x = -12; x <= 12; x += 0.25) for (let z = -12; z <= 12; z += 0.25) if (g.stones.topAt(x, z, { y: -9 })) stone++
    const x = 0, z = window.F.streamC(0)
    g.current.carry(x, z, o)
    return { stone, forms: g.forms.group.visible, reeds: g.reeds.visible, lilies: g.lilies.visible, floats: g.current.count, vx: o.x, vz: o.z, dc: window.F.streamDC(0) }
  })
  assert.deepEqual([r.stone, r.forms, r.reeds, r.lilies, r.floats], [0, false, false, false, 0])
  assert.ok(r.vx > 0.2 && Math.abs(r.vz / r.vx - r.dc) < 0.35, JSON.stringify(r))
})

test('a stroke turns the salt up, and it settles again in the wind', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, gl = g.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
    window.fresh('calm')
    const s = window.spot(([, into, grass]) => into > 0.6 && grass < -1) // (on the open salt)
    const shot = () => { g.frameAt(20, 60); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a }
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n }
    const bare = shot()
    g.mow(s)
    window.run(3)
    const cut = diff(bare, shot())
    window.run(60, 0.1) // (still air: it stays)
    const still = diff(bare, shot())
    g.weather('breezy', true)
    window.run(60, 0.1)
    g.weather('calm', true)
    g.step(2, 1 / 30)
    return { s, cut, still, later: diff(bare, shot()) }
  })
  assert.ok(r.cut > 500 && r.still > 0.6 * r.cut && r.later < 0.25 * r.cut, JSON.stringify(r))
})

test('what flies up off the salt is pink, none of it brown', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, gl = g.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
    window.fresh('calm')
    const s = [[-2.2, -1.3], [-1.7, -1.3]] // (open salt, in view)
    g.setGame({ yaw: 0, dist: 5 })
    g.step(2, 1 / 30)
    const shot = () => { g.step(1, 1e-4); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a }
    const bare = shot()
    g.mow(s)
    g.step(8, 1 / 60)
    const up = shot()
    // (only where it was pink before: the grass sways)
    let changed = 0, brown = 0
    for (let i = 0; i < up.length; i += 4) if (bare[i] > bare[i + 1] + 30 && bare[i + 2] > bare[i + 1] + 10 && Math.abs(up[i] - bare[i]) + Math.abs(up[i + 1] - bare[i + 1]) + Math.abs(up[i + 2] - bare[i + 2]) > 15) { changed++; if (up[i + 2] < up[i + 1] + 2) brown++ }
    return { changed, brown }
  })
  assert.ok(r.changed > 300 && r.brown < 0.03 * r.changed, JSON.stringify(r))
})

test('a stroke by the river lets pink into it, which runs down it and thins away; one far from it does not', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, F = window.F
    window.fresh('calm')
    const x = 0.5, c = F.streamC(x), w = F.streamHW(x)
    g.mow([[x, c + w + 2], [x, c]])
    g.step(2, 1 / 60)
    const now = window.dye()
    window.run(2, 1 / 60)
    const soon = window.dye()
    window.run(5, 1 / 30)
    const later = window.dye()
    window.fresh('calm')
    g.mow(window.spot(([e]) => e > 1.4))
    g.step(2, 1 / 60)
    const far = window.dye()
    g.P.pink.bleed = 0
    window.fresh('calm')
    g.mow([[x, c + w + 2], [x, c]])
    g.step(2, 1 / 60)
    const none = window.dye()
    g.P.pink.bleed = 1
    return { now, soon, later, far, none }
  })
  assert.ok(r.now.most > 0.15 && r.soon.at > r.now.at + 0.4 && r.later.sum < 0.05 * r.now.sum, JSON.stringify(r))
  assert.ok(r.far.sum < 1e-3 && r.none.sum < 1e-3, JSON.stringify(r))
})

test('a groove drawn down the bank lets the river in', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh('calm')
    const before = g.U.uDug.value.x, x = 0.5, c = window.F.streamC(x), w = window.F.streamHW(x)
    g.mow([[x, c + w + 0.5], [x, c + w - 0.4]])
    g.step(2, 1 / 60)
    return { before, dug: g.U.uDug.value.x, groove: g.P.pink.groove, splash: g.splash.mesh.visible }
  })
  assert.ok(r.before === 0 && r.dug > 0.6 * r.groove && r.splash, JSON.stringify(r))
})

test('its salt gives off light after dark, and none by day', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, at = (hour) => { g.P.tod.hour = hour; g.sync(); g.step(1); return { own: g.U.uMinK.value.w, grass: g.U.uFlyK.value.x } }
    window.fresh('calm')
    const out = { noon: at(12), dusk: at(19.3), night: at(23) }
    g.P.pink.glow = 0
    out.off = at(23)
    g.P.pink.glow = 1
    g.P.tod.hour = 12
    return out
  })
  assert.deepEqual([r.noon, r.off], [{ own: 0, grass: 0 }, { own: 0, grass: 0 }])
  assert.ok(r.dusk.own > 0.03 && r.night.own > 0.3 && r.dusk.own < r.night.own && r.night.grass > 0.05, JSON.stringify(r))
})

test('nothing jumps as the light passes from the sun to the moon, and back', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, gl = g.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, jump = {}
    const at = (h) => { g.P.tod.hour = h; g.sync(); g.step(1, 1e-4); return g.sky.night }
    const shot = (h) => { at(h); g.frameAt(20, 60); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a }
    for (const yaw of [0, 180]) for (let [when, a, b] of [['dusk', 18, 21], ['dawn', 3, 6.5]]) {
      window.fresh('calm', a)
      g.setGame({ yaw, dist: 9 })
      const first = at(a)
      for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (at(m) === first) a = m; else b = m }
      const x = shot(a - 5e-4), y = shot(b + 5e-4)
      let d = 0
      for (let i = 0; i < x.length; i += 4) d += Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2]))
      jump[when + yaw] = +(d / (W * H)).toFixed(2)
    }
    return jump
  })
  assert.ok(Object.values(r).every((v) => v < 5), JSON.stringify(r)) // (of 255, on average over the picture)
})

test('Glasswort grows out of the pink itself, never in the river or on the bare banks, and can be sown on any map', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh('calm')
    let grown = 0, all = 0, astray = 0
    for (let x = -12; x <= 12; x += 0.2) for (let z = -12; z <= 12; z += 0.2) {
      if (Math.hypot(x, z) > 12) continue
      const v = window.F.vegAt(x, z), [e, into] = g.saltAt(x, z)
      all++
      if (v > 0.5) { grown++; if (e < 0.1 || into < 0) astray++ }
    }
    let flown = 0
    for (let x = -5; x < 5; x += 0.5) for (let z = -5; z < 5 && flown < 1; z += 0.5) if (window.F.vegAt(x, z) > 0.9) { g.mow([[x - 0.4, z], [x + 0.4, z]]); g.step(1, 1 / 60); for (let i = 0; i < g.clippings.max; i++) if (g.clippings.at(i).st >= 1) flown++ }
    g.setMap('meadow'); g.weather('clear', true)
    g.sow('glasswort', [[-1, 0], [1, 0]], 0.8)
    window.run(40, 0.2)
    const sp = g.fields.spRT(), q = new Float32Array(sp.width * sp.height * 4), id = g.SP.glasswort + 1
    g.renderer.readRenderTargetPixels(sp, 0, 0, sp.width, sp.height, q)
    let sown = 0
    for (let i = 0; i < q.length; i += 4) if (Math.round(q[i]) === id || Math.round(q[i + 1]) === id) sown++
    g.clear()
    return { share: grown / all, astray, flown, sown }
  })
  assert.ok(r.share > 0.03 && r.share < 0.3 && r.astray === 0, JSON.stringify(r))
  assert.ok(r.flown > 3 && r.sown > 300, JSON.stringify(r))
})

test('its four weathers, the salt in the air with them', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    return ['calm', 'breezy', 'haze', 'storm'].map((k) => {
      window.fresh(k)
      return { k: g.P.pink.weather, air: g.AIRU.uDust.value.x, flying: g.flakes.visible, bank: g.marsh.level }
    })
  })
  assert.deepEqual(r.map((v) => [v.k, v.air > 0, v.flying, v.bank]), [['calm', false, false, 0], ['breezy', true, true, 0], ['haze', true, true, 0], ['storm', true, true, 0]])
  assert.ok(r[2].air > r[1].air, JSON.stringify(r))
})

test('none of it is on the other maps, and the Stream runs in its own bed after it', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, F = window.F
    window.fresh('storm')
    const mine = F.streamC(0)
    g.setMap('stream')
    g.step(3, 1 / 60)
    const o = {}
    g.current.carry(0, F.streamC(0), o)
    const out = { mine, c: F.streamC(0), hw: F.streamHW(0), vx: o.x, dust: g.sand.wx.haze, field: g.P.species.field, dye: 0 }
    g.mow([[0, out.c + 2], [0, out.c]])
    g.step(2, 1 / 60)
    out.dye = window.dye().sum
    g.setMap('meadow')
    g.step(2, 1 / 60)
    out.water = g.U.uMarsh.value.x
    return out
  })
  const c = 2.6 * Math.sin(0.7) + 1.4 * Math.sin(2.1) - 2
  assert.ok(Math.abs(r.c - c) < 1e-9 && Math.abs(r.mine - r.c) > 0.1 && Math.abs(r.hw - (1.2 + 0.3 * Math.sin(1.3))) < 1e-9, JSON.stringify(r))
  assert.ok(r.vx > 0.1 && r.dye === 0 && r.water === 0 && r.field !== 'glasswort', JSON.stringify(r))
})

test('nothing went wrong in the shaders or the page', () => assert.deepEqual(problems, []))
