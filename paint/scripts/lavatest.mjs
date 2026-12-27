// The Volcano: that its magma runs, tears under a stroke and closes; what falls or is thrown there; the tufts that catch
// fire; its settings; and that none of it is on the other maps. Needs the dev server.
//   node scripts/lavatest.mjs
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
  await page.goto(`${SITE}/?map=volcano`)
  await page.waitForFunction(() => window.__paint)
  await page.evaluate(async () => {
    const g = window.__paint
    window.requestAnimationFrame = () => 0 // (only step() moves anything)
    g.P.tod.speed = 0
    // (the very copy the game has: once a file has been edited, the dev server serves it to the game under another address)
    window.F = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/src\/fields\.js(\?|$)/.test(n)))
    // on this map, in this weather, afresh, with nothing catching fire by itself
    window.fresh = (weather = 'calm', fires = 0) => { g.P.volcano.fires = fires; g.setMap('volcano'); g.weather(weather, true); g.clear(); g.step(2, 1 / 30) }
    window.run = (s, dt = 1 / 30) => g.step(Math.round(s / dt), dt)
    // how much of the magma is torn open, and when a spot is grown again (the mow field)
    window.torn = () => {
      const rt = g.lava.skinRT, px = new Float32Array(rt.width * rt.height * 4), now = g.U.uMag.value.y
      g.renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px)
      let n = 0
      for (let i = 0; i < px.length; i += 4) if (px[i] > now) n++
      return n
    }
    // what has been thrown up: how many of each kind
    window.thrown = () => { const c = g.embers.glow.geometry.attributes.iC.array, n = [0, 0, 0, 0, 0]; for (let i = 0; i < g.embers.count; i++) n[c[i * 4]]++; return n }
    // the middle of the river at x; the tufts nearest its edge, m from it, each with the way to it
    window.mid = (x) => [x, F.lavaC(x)]
    window.beside = (n) => {
      const at = []
      for (let x = -6; x < 6; x += 0.1) for (let z = -5; z < 5; z += 0.1) if (F.lavaVeg(x, z) > 0.6 && F.lavaEdge(x, z) < 1.2) at.push([x, z, F.lavaEdge(x, z)])
      const out = []
      for (const a of at.sort((p, q) => p[2] - q[2])) if (out.length < n && out.every((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1)) out.push(a)
      return out.map(([x, z, e]) => { const gx = F.lavaEdge(x - 0.1, z) - F.lavaEdge(x + 0.1, z), gz = F.lavaEdge(x, z - 0.1) - F.lavaEdge(x, z + 0.1), l = Math.hypot(gx, gz) || 1; return { x, z, e, dx: gx / l, dz: gz / l } })
    }
  })
})
after(() => browser?.close())

test('the magma runs, faster in an eruption, and stands while the picture is paused', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, ran = () => { const a = g.lava.at.run; window.run(2); return g.lava.at.run - a }
    window.fresh('calm')
    const calm = ran()
    window.fresh('eruption')
    const wild = ran(), was = g.lava.at.run, t = g.state.time
    for (let i = 0; i < 10; i++) { g.state.time = t; g.step(1, 0) }
    return { calm, wild, paused: g.lava.at.run - was }
  })
  assert.ok(r.calm > 0.4 && r.calm < 0.8, JSON.stringify(r))
  assert.ok(r.wild > 1.6 * r.calm && r.paused === 0, JSON.stringify(r))
})

test('a stroke tears its crust open and throws melt; within a minute it has closed', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh('calm')
    g.P.volcano.embers = 0
    const before = window.torn()
    g.P.volcano.embers = 1
    g.mow([window.mid(-1), window.mid(1)])
    const open = window.torn(), n = window.thrown()
    g.P.volcano.embers = 0
    window.run(25, 0.1)
    const half = window.torn()
    window.run(35, 0.1)
    const shut = window.torn()
    g.P.volcano.embers = 1
    return { before, open, half, shut, melt: n[1], sparks: n[0], dust: n[4] }
  })
  assert.equal(r.before, 0)
  assert.ok(r.open > 400 && r.half > 0 && r.half < r.open && r.shut === 0, JSON.stringify(r))
  assert.ok(r.melt > 2 && r.sparks > 2 && r.dust === 0, JSON.stringify(r))
})

test('a stroke through the ash throws up dust, and leaves the magma whole', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh('calm')
    g.P.volcano.embers = 0
    // (open ash: well off the river, no tuft)
    let at = null
    for (let x = -4; x < 4 && !at; x += 0.25) for (let z = -6; z < 5; z += 0.25) if (F.lavaEdge(x, z) > 1.5 && F.lavaEdge(x + 1.5, z) > 1.5 && [0, 0.5, 1, 1.5].every((d) => F.lavaVeg(x + d, z) < 0.2)) { at = [x, z]; break }
    const was = window.thrown()
    g.mow([at, [at[0] + 1.5, at[1]]])
    const n = window.thrown().map((v, k) => v - was[k])
    g.P.volcano.embers = 1
    return { at, torn: window.torn(), n }
  })
  assert.ok(r.n[4] > 5 && r.n[0] + r.n[1] === 0 && r.torn === 0, JSON.stringify(r))
})

test('cuttings that come down on the magma flare up and are gone', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, onMagma = () => { let n = 0; for (let i = 0; i < g.clippings.max; i++) { const c = g.clippings.at(i); if (c.st >= 3 && c.c[2] === 6) { n++; oldest = Math.max(oldest, g.state.now - c.a[3]) } } return n }
    let oldest = 0
    window.fresh('calm')
    // mow toward the river through the tufts beside it
    const of = window.beside(4), most = []
    for (const { x, z, e, dx, dz } of of) {
      let n = 0
      g.mow([[x - 0.3 * dx, z - 0.3 * dz], [x + (e + 0.3) * dx, z + (e + 0.3) * dz]])
      for (let i = 0; i < 45; i++) { g.step(1, 1 / 30); n = Math.max(n, onMagma()) }
      most.push(n)
    }
    for (let i = 0; i < 40; i++) { g.step(3, 1 / 30); onMagma() }
    return { edge: of.map((o) => +o.e.toFixed(2)), most, oldest }
  })
  assert.ok(r.most.filter((n) => n > 5).length >= 2 && r.oldest < 2, JSON.stringify(r)) // (s)
})

test('a tuft that catches fire smoulders, flares, burns down and grows back', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh('calm')
    const f = g.fires.light(2.2, 3.1, 0.3), hot = () => g.U.uFireH.value[0].x, light = () => g.U.uFireL.value[0].x, black = () => g.U.uFireC.value[0].x
    window.run(2)
    const smoulder = { hot: hot(), light: light(), flames: window.thrown()[2] }
    window.run(4)
    const flares = { hot: hot(), light: light(), flames: window.thrown()[2], smoke: window.thrown()[3] }
    window.run(f.end - 6 + 0.2)
    const burnt = { light: light(), black: black(), gone: f.spots.every((s) => s.gone) }
    window.run(f.back * 1.3, 0.1)
    return { smoulder, flares, burnt, after: { black: black(), hot: hot(), left: g.fires.list.length } }
  })
  assert.ok(r.smoulder.hot > 0.05 && r.smoulder.light === 0 && r.smoulder.flames === 0, JSON.stringify(r))
  assert.ok(r.flares.hot > r.smoulder.hot && r.flares.light > 0.1 && r.flares.flames > 0 && r.flares.smoke > 0, JSON.stringify(r))
  assert.ok(r.burnt.gone && r.burnt.light < 0.05 && r.burnt.black > 0.9, JSON.stringify(r))
  assert.deepEqual(r.after, { black: 0, hot: 0, left: 0 })
})

test('they catch by themselves: only grown tufts, close by the magma, in view, and in more than one place', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, at = [], c = g.camera()
    window.fresh('calm')
    const ms = []
    for (let i = 0; i < 100; i++) {
      const t = performance.now(), f = g.fires.find({ x: 0, z: 0 })
      ms.push(performance.now() - t)
      if (f) at.push({ x: f.x, z: f.z, edge: F.lavaEdge(f.x, f.z), veg: F.lavaVeg(f.x, f.z) })
      g.fires.clear()
    }
    window.fresh('calm', 1)
    let n = 0
    for (let i = 0; i < 1200 && !n; i++) { g.step(1, 0.1); n = g.fires.list.length } // (the first is due after 11 to 25 s, and it looks again every 7.5 s if no tuft would do)
    return { at, ms: ms.sort((a, b) => b - a)[4], own: n, // (the fifth longest: a busy computer holds up one or two)
      places: new Set(at.map((f) => `${Math.round(f.x / 1.5)},${Math.round(f.z / 1.5)}`)).size }
  })
  assert.ok(r.at.length > 25, `${r.at.length} of 100`)
  assert.deepEqual(r.at.filter((f) => f.edge < 0.1 || f.edge > 2.6 || f.veg < 0.2), [])
  assert.ok(r.places >= 5, `${r.places} places`)
  assert.ok(r.own > 0, 'one of itself within two minutes')
  assert.ok(r.ms < 12, `looking for one took ${r.ms} ms, and longer four times`)
})

test('the closer a tuft stands to the magma, the likelier it catches', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, near = [0, 0, 0]
    window.fresh('calm')
    for (let i = 0; i < 300; i++) { const f = g.fires.find({ x: 0, z: 0 }); if (f) near[Math.min(2, Math.floor(F.lavaEdge(f.x, f.z) / 0.8))]++; g.fires.clear() }
    // (how much grass there is to catch at each distance, in view)
    const grass = [0, 0, 0], c = g.camera(), v = c.position.clone(), seen = (x, z) => { v.set(x, F.terrainHeight(x, z) + 0.2, z).project(c); return Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 && v.z < 1 }
    for (let x = -8.5; x < 8.5; x += 0.1) for (let z = -6.5; z < 6.5; z += 0.1) { const e = F.lavaEdge(x, z); if (e > 0.1 && e < 2.4 && F.lavaVeg(x, z) > 0.6 && seen(x, z)) grass[Math.floor(e / 0.8)]++ }
    return { near, grass, per: near.map((n, i) => n / grass[i]) }
  })
  assert.ok(r.per[0] > 2.5 * r.per[1] && r.per[1] > 2 * r.per[2], JSON.stringify(r))
})

test('in an eruption the magma rises over its banks and burns the grass it reaches; after it, it sinks back', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, on = () => { let n = 0; for (let x = -6; x < 6; x += 0.1) for (let z = -5; z < 5; z += 0.1) if (F.lavaEdgeNow(x, z) < 0) n++; return n / 100 }
    window.fresh('calm', 1)
    const at = window.mid(0), was = { h: F.terrainHeight(...at), on: on(), rocks: g.rocks.list.map((k) => k.top) }
    g.weather('eruption')
    window.run(10)
    const half = F.terrainHeight(...at)
    let lit = 0
    for (let i = 0; i < 30; i++) { window.run(0.5); lit = Math.max(lit, g.fires.list.length) }
    const up = { h: F.terrainHeight(...at), on: on(), rocks: g.rocks.list.map((k) => k.top) }
    // (as the shaders have it: the same height at the same place)
    const rt = g.fields.terrainRT, w = g.fields.W.terrain.rect, px = new Uint16Array(4)
    g.renderer.readRenderTargetPixels(rt, Math.floor(((at[0] - w.x) / w.z) * rt.width), Math.floor(((at[1] - w.y) / w.w) * rt.height), 1, 1, px)
    const v = px[0], drawn = 2 ** (((v >> 10) & 31) - 15) * (1 + (v & 1023) / 1024)
    g.weather('calm')
    window.run(40)
    return { was, half, up, lit, drawn, after: { h: F.terrainHeight(...at), on: on() }, rise: g.P.volcano.rise }
  })
  assert.equal(r.was.h, 0)
  assert.ok(r.half > 0.05 && r.half < r.up.h && Math.abs(r.up.h - r.rise) < 1e-6 && Math.abs(r.drawn - r.up.h) < 0.002, JSON.stringify({ ...r, was: r.was.h, up: r.up.h }))
  assert.ok(r.up.on > 1.1 * r.was.on, `${r.was.on} m2, then ${r.up.on}`)
  assert.ok(r.lit > 0, 'none of the grass it reached caught')
  assert.deepEqual(r.up.rocks, r.was.rocks) // (they stay where they are)
  assert.deepEqual(r.after, { h: 0, on: r.was.on })
})

test('close by the magma they burn again and again, a stride off seldom', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, seen = new Set(), n = [0, 0]
    window.fresh('breezy', 1)
    let most = 0
    for (let i = 0; i < 1500; i++) { g.step(1, 0.1); most = Math.max(most, g.fires.list.length); for (const f of g.fires.list) if (!seen.has(f)) { seen.add(f); n[F.lavaEdge(f.x, f.z) < 1.2 ? 0 : 1]++ } }
    return { n, most }
  })
  assert.ok(r.n[0] >= 8 && r.n[0] > 2 * r.n[1] && r.most <= 8, JSON.stringify(r)) // (in two and a half minutes)
})

test('nothing is sown on the magma, nor cut into it', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, on = [window.mid(0.5), window.mid(1)]
    window.fresh('calm')
    // (how much of a field a change has reached: texels unlike what they were)
    const read = (rt) => { const px = new Float32Array(rt.width * rt.height * 4); g.renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px); return px }
    const unlike = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n++; return n }
    const sp = read(g.fields.spRT()), mow = read(g.fields.mowRT()), dust = window.thrown()[4]
    g.sow('clover', on)
    g.mow(on)
    const magma = { sown: unlike(sp, read(g.fields.spRT())), cut: unlike(mow, read(g.fields.mowRT())), dust: window.thrown()[4] - dust }
    const t = window.beside(1)[0], off = [[t.x, t.z], [t.x - 0.5 * t.dx, t.z - 0.5 * t.dz]]
    g.sow('clover', off)
    g.mow(off)
    let veg = 0
    for (let x = -6; x < 6; x += 0.5) for (const k of [-0.5, 0, 0.5]) veg = Math.max(veg, F.lavaVeg(x, F.lavaC(x) + k * F.lavaHW(x)))
    return { magma, land: { sown: unlike(sp, read(g.fields.spRT())), cut: unlike(mow, read(g.fields.mowRT())) }, veg }
  })
  assert.deepEqual(r.magma, { sown: 0, cut: 0, dust: 0 }, JSON.stringify(r))
  assert.ok(r.land.sown > 20 && r.land.cut > 20 && r.veg === 0, JSON.stringify(r))
})

test('its rocks and cracks follow their settings', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, V = g.P.volcano, n = () => { g.apply(g.P); g.step(1); return { cracks: g.lava.cracks.length, rocks: g.rocks.inLava(V.rocks).length } }
    window.fresh('calm')
    const was = n()
    V.cracks = 0; V.rocks = 0
    const none = n()
    V.cracks = 1; V.rocks = 1
    const all = n()
    V.cracks = 0.9
    return { was, none, all, again: n() }
  })
  assert.deepEqual(r.none, { cracks: 0, rocks: 0 })
  assert.ok(r.was.cracks > 300 && r.was.cracks <= r.all.cracks && r.was.rocks > 2, JSON.stringify(r))
  assert.deepEqual(r.again, r.was)
})

test('each weather has its own: ash, dust and sparks', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, of = {}
    for (const w of ['calm', 'breezy', 'ashfall', 'eruption']) { window.fresh(w); window.run(6); const n = window.thrown(); of[w] = { sparks: n[0], dust: g.AIRU.uDust.value.x, ash: g.ashes.visible ? g.ashes.material.uniforms.uFall.value.w : 0, heat: g.U.uMag.value.z } }
    return of
  })
  assert.ok(r.calm.dust < 0.01 && r.breezy.dust > 0.5, JSON.stringify(r))
  assert.ok(r.ashfall.ash > 4 * r.breezy.ash && r.breezy.ash > r.calm.ash, JSON.stringify(r))
  assert.ok(r.eruption.sparks > 2 * r.calm.sparks && r.eruption.heat > r.calm.heat, JSON.stringify(r))
})

test('none of it on another map, and no errors', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh('eruption', 1)
    g.fires.light(2.2, 3.1, 0.3)
    window.run(6)
    const lit = g.embers.glow.visible && g.embers.smoke.visible && g.ashes.visible
    g.P.tod.hour = 13
    g.setMap('meadow'); g.step(3)
    return { lit, on: [g.embers.glow.visible, g.embers.smoke.visible, g.ashes.visible], fires: g.fires.list.length, light: g.U.uFlyK.value.x }
  })
  assert.deepEqual(r, { lit: true, on: [false, false, false], fires: 0, light: 0 })
  assert.deepEqual(problems, [])
})
