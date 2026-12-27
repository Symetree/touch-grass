// The Beach: that its land is the same to the code as on the screen, a bar of sand between the sea and a lagoon; its tide, which goes by
// the hour, and its waves, which go by the weather; what they do to raked sand, to cuttings and at the boulders; its palms and its
// grass; its weathers; and that none of it is on the other maps. Needs the dev server.
//   node scripts/beachtest.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190', SHOW = process.env.SHOW // SHOW=1: prints what each test measured
let browser, page
const problems = [], show = (what, r) => SHOW && console.log(what, JSON.stringify(r))
before(async () => {
  browser = await launch()
  page = await browser.newPage()
  await page.setViewport({ width: 640, height: 360 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => (m.type() === 'error' || m.type().startsWith('warn')) && /THREE|shader|program|WebGL/i.test(m.text()) && problems.push(m.text().slice(0, 400)))
  await page.goto(`${SITE}/?map=beach`, { timeout: 120000 })
  await page.waitForFunction(() => window.__paint, { timeout: 120000 })
  await page.evaluate(() => {
    const g = window.__paint
    window.requestAnimationFrame = () => 0 // (only step() moves anything)
    window.F = g.lie
    g.P.tod.speed = 0
    window.fresh = (weather = 'calm', hour = 12.5) => { g.P.tod.hour = hour; g.setMap('beach'); g.weather(weather, true); g.clear(); g.setGame({ yaw: 0, dist: 9 }); g.sync(); g.step(2, 1 / 30) }
    window.run = (s, dt = 1 / 30) => g.step(Math.round(s / dt), dt)
    window.half = (h) => { const e = (h >> 10) & 31, f = h & 1023, s = h & 32768 ? -1 : 1; return s * (e ? 2 ** (e - 15) * (1 + f / 1024) : (2 ** -14 * f) / 1024) }
    // how much of the groove raked at (x, z) is left: 1 just made .. 0 filled in
    window.left = (x, z) => {
      const rt = g.fields.mowRT(), w = g.fields.W.edit.rect, q = new Float32Array(4)
      g.renderer.readRenderTargetPixels(rt, Math.floor(((x - w.x) / w.z) * rt.width), Math.floor(((z - w.y) / w.w) * rt.height), 1, 1, q)
      return Math.max(0, 1 - (g.sand.clock - q[2]) / g.P.beach.refill)
    }
    // going out to sea from (x, 1), the first z where the land is h m over the water
    window.shoreZ = (x, h) => { for (let z = 1; z > -9; z -= 0.02) if (F.terrainHeight(x, z) - g.surf.level <= h) return z }
  })
}, { timeout: 240000 })
after(() => browser?.close())

test('its land is the same to the code as on the screen', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, off = []
    window.fresh()
    const rt = g.fields.terrainRT, w = g.fields.W.terrain, n = rt.width, a = new Uint16Array(n * rt.height * 4)
    g.renderer.readRenderTargetPixels(rt, 0, 0, n, rt.height, a)
    for (let k = 0; k < 4000; k++) {
      const i = (k * 7919) % (n * n), x = w.rect.x + ((i % n) + 0.5) / n * w.rect.z, z = w.rect.y + (Math.floor(i / n) + 0.5) / n * w.rect.w
      if (Math.hypot(x, z) < 16) off.push(Math.abs(window.half(a[i * 4]) - window.F.terrainHeight(x, z)))
    }
    return { n: off.length, most: Math.max(...off) }
  })
  show('land', r)
  assert.ok(r.n > 150 && r.most < 0.01, JSON.stringify(r))
})

test('a bar of sand between the sea and a lagoon, the middle of the view dry at any tide, no bed steeper than the camera looks', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, h = window.F.terrainHeight
    window.fresh()
    let sea = 0, lagoon = 0, sand = 0, steep = 0, all = 0, astray = 0
    for (let x = -13; x <= 13; x += 0.2) for (let z = -13; z <= 13; z += 0.2) {
      if (Math.hypot(x, z) > 13) continue
      const [e, l] = g.beachAt(x, z), y = h(x, z)
      all++
      if (e > 0.4) { sea++; if (y > 0.02) astray++ } else if (l < -0.4) { lagoon++; if (y > 0.02) astray++ } else if (e < -0.4 && l > 0.4) { sand++; if (y < -0.02) astray++ }
      if (y < 0) steep = Math.max(steep, Math.hypot(h(x + 0.05, z) - h(x - 0.05, z), h(x, z + 0.05) - h(x, z - 0.05)) / 0.1)
    }
    return { sea: sea / all, lagoon: lagoon / all, sand: sand / all, astray: astray / all, steep, middle: h(0, 0) }
  })
  show('bar', r)
  assert.ok(r.sea > 0.2 && r.lagoon > 0.1 && r.sand > 0.25 && r.astray < 0.01, JSON.stringify(r))
  assert.ok(r.middle > 0.2 && r.steep < Math.tan(32 * Math.PI / 180), JSON.stringify(r))
})

test('the tide goes by the hour, and its edge with it', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, at = (hour) => { g.P.tod.hour = hour; g.step(1, 1e-3); return { level: g.surf.level, drawn: g.U.uMarsh.value.y, out: g.surf.out, edge: window.shoreZ(1, 0) } }
    window.fresh()
    const out = { noon: at(12.5), dusk: at(18.5), night: at(0.5), dawn: at(6.5) }
    g.P.beach.tide = 0
    out.none = at(18.5)
    g.P.beach.tide = 1
    g.P.tod.on = false
    out.still = at(18.5)
    g.P.tod.on = true
    return out
  })
  show('tide', r)
  for (const k in r) assert.equal(r[k].level, r[k].drawn, k)
  for (const k of ['noon', 'night']) assert.ok(r[k].level > 0.15, JSON.stringify(r))
  for (const k of ['dusk', 'dawn']) assert.ok(r[k].level < -0.15, JSON.stringify(r))
  assert.ok(r.noon.edge - r.dusk.edge > 1.5 && r.dusk.out - r.noon.out > 1.5, JSON.stringify(r))
  assert.ok(r.none.level === 0 && r.still.level > 0.15, JSON.stringify(r))
})

test('its waves are the weather\'s: higher and longer the rougher it is, each running up the sand and back', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    return ['calm', 'breezy', 'shower', 'storm'].map((k) => {
      window.fresh(k)
      const { T, H, R } = g.surf, top = [], low = []
      for (let w = 0; w < 6; w++) { let a = -9, b = 9; for (let i = 0; i < 20; i++) { const v = g.washAt(1).rise; a = Math.max(a, v); b = Math.min(b, v); window.run(T / 20, T / 40) } top.push(a); low.push(b) }
      return { k: g.P.beach.weather, T, H, R, drawn: [g.U.uSurf.value.y, g.U.uSurf.value.z, g.U.uSurf.value.w], top: Math.max(...top), least: Math.min(...top), low: Math.max(...low), rain: g.rain.visible }
    })
  })
  show('waves', r)
  assert.deepEqual(r.map((v) => v.k), ['calm', 'breezy', 'shower', 'storm'])
  for (const [i, v] of r.entries()) {
    assert.deepEqual(v.drawn, [v.T, v.H, v.R], v.k)
    if (i) assert.ok(v.T > r[i - 1].T && v.H > r[i - 1].H && v.R > r[i - 1].R, `${v.k} against ${r[i - 1].k}`)
    // (each of a size of its own, up to 1.8 times the usual)
    assert.ok(v.top <= 1.82 * v.R && v.least > 0.25 * v.R && v.low < 0.35 * v.R, JSON.stringify(v))
  }
  assert.deepEqual(r.map((v) => v.rain), [false, false, true, true])
  assert.ok(r[0].H < 0.07 && r[3].H > 0.25, JSON.stringify(r))
})

test('no wash lies past the crest of the bar, not in a storm at high water', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, h = window.F.terrainHeight
    window.fresh('storm')
    let past = 0, most = 0 // (how often it lies lower than the sand it came over, by more than a hand's breadth; how high it gets)
    for (let i = 0; i < 60; i++) {
      window.run(0.3, 0.1)
      for (let x = -9; x <= 9; x += 0.5) {
        let crest = -9, wet = 0
        for (let z = -7; z < 6; z += 0.1) {
          const y = h(x, z)
          if (y < g.surf.level) continue // (under the sea, or the lagoon)
          crest = Math.max(crest, y)
          if (g.waterOver(x, z, y) > y + 1e-4) { if (y < crest - 0.05) past++; wet = Math.max(wet, y) }
        }
        most = Math.max(most, wet)
      }
    }
    return { past, most }
  })
  show('crest', r)
  assert.ok(r.past === 0 && r.most > 0.3, JSON.stringify(r))
})

test('a stroke on the dry sand stays; where the waves run it is smooth again within two or three of them', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh('calm')
    const dry = 0.6, wet = window.shoreZ(0.5, 0.4 * g.surf.R)
    g.mow([[-0.2, dry], [1.2, dry]])
    g.mow([[-0.2, wet], [1.2, wet]])
    g.step(1, 1 / 60)
    const now = [window.left(0.5, dry), window.left(0.5, wet)]
    window.run(3 * g.surf.T)
    return { now, later: [window.left(0.5, dry), window.left(0.5, wet)], wet }
  })
  show('stroke', r)
  assert.ok(r.now.every((v) => v > 0.6), JSON.stringify(r))
  assert.ok(r.later[0] > 0.9 * r.now[0] && r.later[1] < 0.15, JSON.stringify(r))
})

test('a groove drawn down into the sea lets it in; one up on the dry sand holds none', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, dug = (...line) => { window.fresh('calm'); g.mow(line); g.step(2, 1 / 60); return g.U.uDug.value.x }
    window.fresh('calm')
    const z = window.shoreZ(0.5, 0)
    return { none: (window.fresh('calm'), g.U.uDug.value.x), sea: dug([0.5, z + 1], [0.5, z - 0.5]), groove: g.P.beach.groove }
  })
  show('groove', r)
  assert.ok(r.none === 0 && r.sea > 0.6 * r.groove, JSON.stringify(r))
})

test('waves break on the boulders, and throw nothing up while the picture stands still', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, burst = g.plumes.burst, spray = g.P.marsh.spray
    let n = 0, far = 0
    g.plumes.burst = (x, z, ...a) => { n++; if (!g.rocks.list.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + 0.5)) far++; return burst(x, z, ...a) }
    const count = (weather, s) => { window.fresh(weather); n = 0; if (s) window.run(s); else g.step(30, 0); return n }
    const out = { storm: count('storm', 12), still: count('storm', 0), far }
    g.P.marsh.spray = 0
    out.off = count('storm', 12)
    g.P.marsh.spray = spray
    g.plumes.burst = burst
    return out
  })
  show('burst', r)
  assert.ok(r.storm >= 3 && r.still === 0 && r.off === 0 && r.far === 0, JSON.stringify(r))
})

test('boulders in the surf, nearly all under a high tide\'s waves or by them, and none on the dry sand', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh()
    const l = g.rocks.list.map((k) => ({ e: g.beachAt(k.x, k.z)[0], l: g.beachAt(k.x, k.z)[1], r: k.r, d: Math.hypot(k.x, k.z), top: k.top }))
    const out = { n: l.length, big: l.filter((k) => k.r > 0.3).length, dry: l.filter((k) => k.e < -0.6 && k.l > 0.6).length, near: Math.min(...l.map((k) => k.d - k.r)), reeds: g.reeds.visible, lilies: g.lilies.visible, forms: g.forms.group.visible }
    g.P.beach.boulders = 0
    g.step(2, 1 / 30)
    out.none = g.stones.group.visible
    g.P.beach.boulders = 1
    g.step(2, 1 / 30)
    out.again = g.rocks.list.length
    return out
  })
  show('boulders', r)
  assert.ok(r.big >= 5 && r.dry === 0 && r.near > 3 && r.none === false && r.again === r.n, JSON.stringify(r))
  assert.deepEqual([r.reeds, r.lilies, r.forms], [false, false, false])
})

test('its palms stand on the sand, and one in front of the middle of the view is seen through, trunk and all', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, h = window.F.terrainHeight
    window.fresh()
    const seen = (yaw, dist = 9) => { g.setGame({ yaw, dist }); g.step(2, 1 / 60); return g.palms.list.map((p) => [g.palms.group.visible && p.mesh.visible, g.palms.group.visible && p.thin.visible, +p.u.uStem.value.toFixed(2)]) }
    const out = { foot: g.palms.list.map((p) => [Math.abs(p.foot[1] - h(p.foot[0], p.foot[2])), p.foot[1]]), dry: g.palms.list.map((p) => g.beachAt(p.x, p.z)[0]), front: seen(0), behind: seen(117), low: seen(117, 13) }
    let both = 0, any = 0
    for (let yaw = 0; yaw < 360; yaw += 10) for (const [a, b] of seen(yaw)) { if (a && b) both++; if (b) any++ }
    g.P.beach.palms = 0
    out.none = seen(0).filter(([a, b]) => a || b).length
    g.P.beach.palms = 1
    return { ...out, both, any }
  })
  show('palms', r)
  assert.ok(r.foot.length === 4 && r.foot.every(([off, y]) => off < 0.01 && y > 0.16) && r.dry.every((e) => e < -1), JSON.stringify(r))
  assert.ok(r.front.every(([whole, thin]) => whole && !thin), JSON.stringify(r.front))
  assert.ok(!r.behind[0][0] && r.behind[0][1] && r.behind[0][2] < 0.5, JSON.stringify(r.behind))
  assert.ok(r.both === 0 && r.any > 0 && r.none === 0, JSON.stringify(r))
})

test('beach grass grows in patches on the dry sand, where no tide comes', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, h = window.F.terrainHeight
    window.fresh('calm')
    let grown = 0, sand = 0, astray = 0
    for (let x = -12; x <= 12; x += 0.2) for (let z = -12; z <= 12; z += 0.2) {
      const y = h(x, z)
      if (Math.hypot(x, z) > 12) continue
      if (y > 0.16) sand++
      if (window.F.vegAt(x, z) > 0.5) { grown++; if (y < 0.18) astray++ }
    }
    let flown = 0
    for (let x = -5; x < 5; x += 0.5) for (let z = -5; z < 5 && flown < 1; z += 0.5) if (window.F.vegAt(x, z) > 0.8) { g.mow([[x - 0.4, z], [x + 0.4, z]]); g.step(1, 1 / 60); for (let i = 0; i < g.clippings.max; i++) if (g.clippings.at(i).st >= 1) flown++ }
    return { share: grown / sand, astray, flown, field: g.P.species.field }
  })
  show('grass', r)
  assert.ok(r.share > 0.04 && r.share < 0.4 && r.astray === 0 && r.flown > 3 && r.field === 'stormgrass', JSON.stringify(r))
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
  show('jump', r)
  assert.ok(Object.values(r).every((v) => v < 5), JSON.stringify(r)) // (of 255, on average over the picture)
})

test('none of it is on the other maps, and the Marsh stands at its own level after it', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, look = () => ({ map: g.world.map, waves: g.U.uSurf2.value.w, palms: g.palms.group.visible, level: g.U.uMarsh.value.y, water: g.U.uMarsh.value.x, field: g.P.species.field })
    const to = (map) => { g.setMap(map); g.step(3, 1 / 60); return look() }
    const marsh = to('marsh')
    window.fresh('storm')
    const out = { here: look(), marsh, after: to('marsh'), desert: to('desert'), stream: to('stream'), meadow: to('meadow') }
    window.fresh('storm')
    out.back = look()
    return out
  })
  show('others', r)
  assert.ok(r.here.waves === 1 && r.here.palms && r.back.waves === 1 && r.back.palms, JSON.stringify(r))
  for (const k of ['marsh', 'after', 'desert', 'stream', 'meadow']) assert.deepEqual([r[k].waves, r[k].palms], [0, false], k)
  assert.ok(Math.abs(r.marsh.level - r.after.level) < 0.02 && r.meadow.water === 0 && r.meadow.field !== 'stormgrass', JSON.stringify(r))
})

test('nothing went wrong in the shaders or the page', () => assert.deepEqual(problems, []))
