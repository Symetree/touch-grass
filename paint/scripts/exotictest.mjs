// The Exotic Dunes: where their rocks stand, that they hide little of the middle, keep clear of the lens and leave the evening's sun
// to the open sand, and that the cursor meets them as they are drawn; that the mineral parts under a
// stroke and is drawn back over, and flies in its own colours; its light after dark and at a touch; that its colour passes from the
// sun's light to the moon's without a jump; their grass; their settings; and that none of it is on the other maps. Needs the dev
// server. (The map is out of the game for now, SHELVED in params.js: the tests go there by setMap.)
//   node scripts/exotictest.mjs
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
  await page.goto(SITE)
  await page.waitForFunction(() => window.__paint)
  await page.evaluate(() => {
    const g = window.__paint
    window.requestAnimationFrame = () => 0 // (only step() moves anything)
    g.P.tod.speed = 0
    // on this map, at noon, in this weather, afresh
    window.fresh = (weather = 'calm', hour = 12) => { g.P.tod.hour = hour; g.setMap('exotic'); g.weather(weather, true); g.clear(); g.setGame({ yaw: 0, dist: 9 }); g.step(2, 1 / 30) }
    window.run = (s, dt = 1 / 30) => g.step(Math.round(s / dt), dt)
    // how far off the edge of the nearest rock is that is more than a stone, about (m)
    window.off = (x, z) => Math.min(...g.exotic.rocks.filter((o) => o.r > 0.15).map((o) => Math.hypot(x - o.x, z - o.z) - Math.max(o.L, o.W)))
    // a stretch of open ground a stroke long, along +x near the middle, where the mineral lies thick (or not at all)
    window.open = (thick) => {
      for (let r = 0.5; r < 6; r += 0.25) for (let a = 0; a < 6.28; a += 0.2) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r
        if ([0, 0.5, 1, 1.5].every((d) => window.off(x + d, z) > 0.1 && [-0.25, 0, 0.25].every((e) => (thick ? g.mineralAt(x + d, z + e) > 0.9 : g.mineralAt(x + d, z + e) < 0.02)))) return [[x, z], [x + 1.5, z]]
      }
    }
    // the slider for how tall the rocks are, come to rest
    window.tall = async (v) => { g.apply({ exotic: { tall: v } }); await new Promise((r) => setTimeout(r, 700)); g.step(2, 1 / 30) }
    // where the lens is, turned so far (degrees), so far off (m); and from how many of 90 ways round it a rock stands before the middle
    window.eye = (yaw, dist) => { const y = yaw * Math.PI / 180; return { x: -Math.sin(y) * 0.848 * dist, y: 0.53 * dist, z: Math.cos(y) * 0.848 * dist } }
    window.hidden = (dist) => {
      let n = 0
      for (let yaw = 0; yaw < 360; yaw += 4) {
        const from = window.eye(yaw, dist), l = Math.hypot(from.x, from.y - 0.05, from.z)
        if (g.forms.meets(from, { x: -from.x / l, y: (0.05 - from.y) / l, z: -from.z / l }, l - 0.4)) n++
      }
      return n
    }
    window.over = (s) => { let n = 0; for (let i = 0; i <= 10; i++) n += g.mineralAt(s[0][0] + (s[1][0] - s[0][0]) * i / 10, s[0][1]); return n / 11 }
  })
})
after(() => browser?.close())

test('its rocks: giants among boulders and stones, the same each time, the tallest about 6 m', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, all = () => g.exotic.rocks.map((o) => [o.kind, o.x, o.y, o.z, o.H].map((v) => +v.toFixed(4)).join())
    window.fresh()
    const a = all(), near = g.exotic.rocks.filter((o) => Math.hypot(o.x, o.z) < 11)
    g.setMap('meadow'); g.setMap('exotic'); g.step(1)
    return { n: a.length, same: all().every((v, i) => v === a[i]), tops: Math.max(...near.map((o) => { const t = { y: -9 }; return g.forms.topAt(o.x + o.lx * o.H * 0.5, o.z + o.lz * o.H * 0.5, t) ? t.y - o.y : 0 })), giants: near.filter((o) => o.H > 1).length }
  })
  assert.ok(r.same && r.n > 500 && r.giants >= 6, JSON.stringify(r))
  assert.ok(r.tops > 4.5 && r.tops < 6.6, JSON.stringify(r))
})

test('they hide the middle from few sides', async () => {
  const r = await page.evaluate(() => {
    window.fresh()
    return { hidden: [5, 9, 13].map(window.hidden) }
  })
  assert.ok(r.hidden[0] === 0 && r.hidden.every((n) => n <= 8), JSON.stringify(r))
})

test('one that comes before the middle is seen through there, and is whole toward the edge of the picture', async () => {
  const r = await page.evaluate(async () => {
    const g = window.__paint, W = 160, H = 90, out = []
    window.fresh()
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true })
    const shot = () => { g.step(1, 0); c.drawImage(g.renderer.domElement, 0, 0, W, H); return c.getImageData(0, 0, W, H).data }
    // (at the last two the lens is in one)
    for (const [yaw, dist] of [[300, 11], [285, 13], [312, 10], [300, 9.5], [310, 6.5], [275, 7.5]]) {
      g.setGame({ yaw, dist })
      g.step(2, 1 / 30)
      // (with those rocks and without)
      const a = shot()
      g.forms.thinM.visible = false
      const b = shot()
      g.forms.thinM.visible = true
      let mid = 0, edge = 0, met = 0
      const y = yaw * Math.PI / 180, sy = Math.sin(y), cy = Math.cos(y), T = Math.tan(17.5 * Math.PI / 180), from = g.camera().position.clone()
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const u = ((i + 0.5) / W * 2 - 1) * W / H, v = 1 - (j + 0.5) / H * 2, q = Math.hypot(u / 1.35, v), k = (j * W + i) * 4
        const d = Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2])
        if (q < 0.36) mid = Math.max(mid, d)
        if (q > 1.05) edge += d > 60
        if (q < 0.36 && !(i % 4 || j % 4)) {
          const l = Math.hypot(u * T, v * T, 1), fy = (v * T * 0.848 - 0.53) / l, f = (v * T * 0.53 + 0.848) / l
          const m = g.forms.meets(from, { x: (u * T * cy) / l + f * sy, y: fy, z: (u * T * sy) / l - f * cy }, 40)
          met += !!m && m.t < 0.5 * dist
        }
      }
      out.push({ yaw, dist, mid, edge, met })
    }
    return out
  })
  for (const [i, v] of r.entries()) assert.ok(v.mid < 30 && (i > 3 || v.edge > 150) && v.met === 0, JSON.stringify(r))
})

test('the cursor meets a rock as it is drawn, and goes through one where it is seen through', async () => {
  const r = await page.evaluate(async () => {
    const g = window.__paint, W = 160, H = 90, out = []
    window.fresh()
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true })
    const shot = () => { g.step(1, 0); c.drawImage(g.renderer.domElement, 0, 0, W, H); return c.getImageData(0, 0, W, H).data }
    for (const [yaw, dist] of [[280, 9.5], [300, 9.5], [300, 11], [320, 11]]) {
      g.setGame({ yaw, dist })
      g.step(2, 1 / 30)
      // (what is out of focus near the eye shows blue in the lens's own view: P.dof.debug)
      g.apply({ dof: { debug: false } })
      const a = shot()
      g.apply({ dof: { debug: true } })
      const b = shot(), y = yaw * Math.PI / 180, sy = Math.sin(y), cy = Math.cos(y), T = Math.tan(17.5 * Math.PI / 180), from = g.camera().position.clone()
      let near = 0, both = 0, wrong = 0
      for (let j = 2; j < H; j += 4) for (let i = 2; i < W; i += 4) {
        const u = ((i + 0.5) / W * 2 - 1) * T * W / H, v = (1 - (j + 0.5) / H * 2) * T, l = Math.hypot(u, v, 1), fy = (v * 0.848 - 0.53) / l, f = (v * 0.53 + 0.848) / l
        const m = g.forms.meets(from, { x: (u * cy) / l + f * sy, y: fy, z: (u * sy) / l - f * cy }, 40), k = (j * W + i) * 4
        const met = !!m && m.t / l < 0.45 * dist, drawn = b[k + 2] - a[k + 2] - (b[k] - a[k]) > 60
        near += met
        both += met && drawn
        wrong += met !== drawn && (met || m === null || m.t / l > 0.8 * dist)
      }
      out.push({ yaw, dist, near, both, wrong })
    }
    g.apply({ dof: { debug: false } })
    return out
  })
  for (const v of r) assert.ok(v.near > 30 && v.both > 0.9 * v.near && v.wrong < 0.15 * v.near, JSON.stringify(r))
})

test('how tall they are is a slider: at none the view reaches over them all, and at any the evening sun still falls on the open sand', async () => {
  const r = await page.evaluate(async () => {
    const g = window.__paint, half = (h) => ((h >> 10) & 31 ? 2 ** (((h >> 10) & 31) - 15) * (1 + (h & 1023) / 1024) : 2 ** -14 * ((h & 1023) / 1024))
    // how much of the ground within 5 m of the middle no rock shades
    const sunny = (hour) => {
      g.P.tod.hour = hour
      g.step(2, 1 / 30)
      const rt = g.forms.fieldRT, w = Math.round(5 / 44 * rt.width), at = (rt.width >> 1) - w, px = new Uint16Array(16 * w * w)
      let s = 0, n = 0
      g.renderer.readRenderTargetPixels(rt, at, at, 2 * w, 2 * w, px)
      for (let j = 0; j < 2 * w; j++) for (let i = 0; i < 2 * w; i++) if (Math.hypot(i - w, j - w) < w) { s += 1 - half(px[(j * 2 * w + i) * 4 + 1]); n++ }
      return s / n
    }
    const of = { n: g.exotic.rocks.length }
    window.fresh()
    for (const v of [0, 1, 1.5]) {
      await window.tall(v)
      of[v] = { sun: [7, 12, 17, 18.2].map(sunny), top: Math.max(...g.exotic.rocks.map((o) => o.H)), hidden: [5, 9, 13].map(window.hidden) }
    }
    await window.tall(1)
    return { ...of, again: g.exotic.rocks.length }
  })
  assert.ok(r.n === r.again && r[0].top < 3.1 && r[1].top > 5 && r[1.5].top > r[1].top + 1, JSON.stringify(r))
  assert.deepEqual(r[0].hidden, [0, 0, 0])
  for (const v of [1, 1.5]) assert.ok(r[v].sun.every((s, i) => s > 0.55 && s > r[0].sun[i] - 0.16), JSON.stringify(r))
})

test('a stroke rakes the mineral aside, and the wind draws it back over', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh('breezy')
    const s = window.open(true), before = window.over(s)
    g.mow(s)
    const raked = window.over(s)
    window.run(20, 0.1)
    const soon = window.over(s)
    window.run(40, 0.1)
    const later = window.over(s)
    // (in still air it stays as it was left)
    window.fresh('calm')
    g.mow(s)
    window.run(60, 0.1)
    return { s, before, raked, soon, later, calm: window.over(s) }
  })
  assert.ok(r.before > 0.9 && r.raked < 0.02 && r.soon < 0.3 && r.later > 0.9 && r.calm < 0.05, JSON.stringify(r))
})

test('its dust rises where the mineral lies, none off the bare sand', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, n = () => g.embers.count
    window.fresh('calm')
    const thick = window.open(true), bare = window.open(false)
    // (how much one stroke throws up is left to chance: eight of each)
    let sand = 0, dust = 0
    for (let i = 0; i < 8; i++) {
      window.fresh('calm')
      g.mow(bare)
      const some = n()
      g.mow(thick)
      sand += some
      dust += n() - some
    }
    g.step(1)
    const up = g.embers.smoke.visible, glows = g.embers.glow.visible
    window.run(6)
    return { thick, bare, sand, dust, up, glows, after: g.embers.smoke.visible }
  })
  // (over bare sand a wisp at most, where the brush's rim has touched some)
  assert.ok(r.dust > 14 && r.sand < 0.5 * r.dust && r.up && !r.glows && !r.after, JSON.stringify(r))
})

test('it gives off light after dark, and none by day', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, at = (hour) => { g.P.tod.hour = hour; g.sync(); g.step(1); return { own: g.U.uMinK.value.w, grass: g.U.uFlyK.value.x } }
    window.fresh('breezy')
    const out = { noon: at(12), dusk: at(19.3), night: at(22), before: at(5) }
    g.P.exotic.glow = 0
    out.off = at(22)
    g.P.exotic.glow = 1
    g.P.tod.hour = 12
    return out
  })
  assert.deepEqual([r.noon, r.off], [{ own: 0, grass: 0 }, { own: 0, grass: 0 }])
  assert.ok(r.dusk.own > 0.05 && r.dusk.own < r.night.own && r.night.own > 0.4 && r.night.grass > 0.2 && r.before.own > 0, JSON.stringify(r))
})

test('nothing jumps as the light passes from the sun to the moon, and back', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, gl = g.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, jump = {}
    const at = (h) => { g.P.tod.hour = h; g.sync(); g.step(1, 1e-4); return g.sky.night }
    const shot = (h) => { at(h); g.frameAt(20, 60); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a }
    for (const yaw of [0, 180]) for (let [when, a, b] of [['dusk', 18, 21], ['dawn', 3, 6.5]]) {
      window.fresh('breezy', a)
      g.setGame({ yaw, dist: 9 })
      // (the moment the one gives way to the other)
      const first = at(a)
      for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (at(m) === first) a = m; else b = m }
      const x = shot(a - 5e-4), y = shot(b + 5e-4)
      let d = 0
      for (let i = 0; i < x.length; i += 4) d += Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2]))
      jump[when + yaw] = +(d / (W * H)).toFixed(2)
    }
    return jump
  })
  // (of 255, on average over the picture)
  assert.ok(Object.values(r).every((v) => v < 5), JSON.stringify(r))
})

test('the cursor over a rock sends light through its crust, a few seconds long', async () => {
  await page.evaluate(() => { window.fresh('calm'); window.__paint.U.uTouch.value.forEach((v) => v.set(0, 0, 0, -99)) })
  const box = await page.$eval('#view', (e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height] })
  const on = () => page.evaluate(() => { const g = window.__paint; g.step(1, 1 / 30); return { rock: !!g.pointer.rock, lit: g.U.uTouchN.value, at: g.U.uTouch.value.filter((v) => v.w > 0).length } })
  // (over the sand first: nothing)
  let sand = null, rock = null
  for (let i = 0; i < 160 && !(sand && rock); i++) {
    await page.mouse.move(box[0] + box[2] * (0.12 + 0.05 * (i % 16)), box[1] + box[3] * (0.95 - 0.08 * Math.floor(i / 16)))
    const s = await on()
    if (s.rock) rock ??= s
    else if (!rock) sand = s
  }
  assert.deepEqual(sand, { rock: false, lit: 0, at: 0 })
  assert.ok(rock.lit > 0 && rock.at === 1, JSON.stringify(rock))
  await page.mouse.move(2, 2)
  assert.equal(await page.evaluate(() => { window.run(4); return window.__paint.U.uTouchN.value }), 0)
})

test('Opalgrass grows by the rocks, is cut and grows back, and can be sown on any map', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh('calm')
    // where it stands: the cover its bake has laid (the paint map's alpha), and how far from a rock
    const rt = g.fields.paintRT, n = rt.width, px = new Uint16Array(n * n * 4), w = g.fields.W.paint
    g.renderer.readRenderTargetPixels(rt, 0, 0, n, n, px)
    let by = 0, all = 0, cells = 0
    for (let j = 0; j < n; j += 6) for (let i = 0; i < n; i += 6) {
      const x = w.rect.x + (i + 0.5) / n * w.rect.z, z = w.rect.y + (j + 0.5) / n * w.rect.w
      if (Math.hypot(x, z) > 9) continue
      cells++
      if (px[(j * n + i) * 4 + 3] > 0x3800) { all++; if (window.off(x, z) < 1.2) by++ } // (0.5, as a half float)
    }
    const share = all / cells, near = by / Math.max(all, 1)
    // mown: cuttings fly, most of them teal ones
    let flown = 0
    for (const o of g.exotic.rocks.filter((o) => o.r > 0.24 && Math.hypot(o.x, o.z) < 6).slice(0, 8)) { g.mow([[o.x - 1, o.z + 0.5 + o.W], [o.x + 1, o.z + 0.5 + o.W]]); g.step(1, 1 / 60) }
    for (let i = 0; i < g.clippings.max; i++) if (g.clippings.at(i).st >= 1) flown++
    // and on the Meadow
    g.setMap('meadow'); g.weather('clear', true)
    g.sow('opalgrass', [[-1, 0], [1, 0]], 0.8)
    window.run(40, 0.2)
    const sp = g.fields.spRT(), q = new Float32Array(sp.width * sp.height * 4), id = g.SP.opalgrass + 1
    g.renderer.readRenderTargetPixels(sp, 0, 0, sp.width, sp.height, q)
    let sown = 0
    for (let i = 0; i < q.length; i += 4) if (Math.round(q[i]) === id || Math.round(q[i + 1]) === id) sown++
    g.clear()
    return { share, near, flown, sown }
  })
  assert.ok(r.share > 0.01 && r.share < 0.15 && r.near > 0.8, JSON.stringify(r)) // (sparse, and mostly round the rocks)
  assert.ok(r.flown > 20 && r.sown > 300, JSON.stringify(r))
})

test('fewer rocks once the slider has come to rest, and as many again', async () => {
  const r = await page.evaluate(async () => {
    const g = window.__paint, n = () => g.exotic.rocks.length, set = (v) => g.apply({ exotic: { rocks: v } }), wait = (ms) => new Promise((r) => setTimeout(r, ms))
    window.fresh('calm')
    const was = n(), tall = g.exotic.rocks.find((o) => o.H > 1 && Math.hypot(o.x, o.z) < 8), o = { y: -9 }
    set(0.6); set(0.2)
    const moving = n()
    await wait(600)
    g.step(2, 1 / 30)
    const few = n()
    set(0)
    await wait(600)
    g.step(2, 1 / 30)
    const none = n(), left = g.forms.topAt(tall.x, tall.z, o)
    set(1)
    await wait(600)
    g.step(2, 1 / 30)
    return { was, moving, few, none, left, again: n() }
  })
  assert.ok(r.moving === r.was && r.few < 0.5 * r.was && r.few > 0 && r.none === 0 && r.left === false && r.again === r.was, JSON.stringify(r))
})

test('each weather has its own: haze, flying grains, and how far the mineral is blown', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, of = {}
    for (const w of ['calm', 'breezy', 'haze', 'storm']) { window.fresh(w); window.run(3); of[w] = { mist: g.AIRU.uDust.value.x, grains: g.flakes.visible ? g.flakes.material.uniforms.uGrain.value.w + g.flakes.material.uniforms.uFlake2.value.w : 0, spread: g.U.uMinK.value.x, sparkle: g.U.uSpark.value.x } }
    return of
  })
  assert.ok(r.calm.mist < 0.15 && r.breezy.mist > r.calm.mist && r.haze.mist > 2 * r.breezy.mist, JSON.stringify(r))
  assert.ok(r.storm.grains > r.breezy.grains && r.calm.grains === 0, JSON.stringify(r))
  assert.ok(r.calm.spread < r.breezy.spread && r.breezy.spread < r.storm.spread, JSON.stringify(r))
})

test('the maps with rocks of their own get their own back after it', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, own = {}
    for (const m of ['marsh', 'stream', 'volcano', 'beach', 'crag', 'falls']) { window.fresh(); g.setMap(m); g.step(2, 1 / 30); own[m] = g.U.uRock.value === g.stones.fieldRT.texture && g.U.uRockRect.value.z > 0 && g.stones.rocks.length > 5 }
    window.fresh()
    own.here = g.U.uRock.value === g.forms.fieldRT.texture
    return own
  })
  assert.deepEqual(r, { marsh: true, stream: true, volcano: true, beach: true, crag: true, falls: true, here: true })
})

test('none of it on another map, and no errors', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, on = () => ({ rocks: g.forms.group.visible, dust: g.embers.smoke.visible, touch: g.U.uTouchN.value > 0 })
    window.fresh('storm', 22)
    g.mow(window.open(true))
    g.step(2, 1 / 30)
    const here = on()
    g.setMap('snow'); g.step(3)
    const snow = on(), top = g.forms.topAt(g.exotic.rocks[0].x, g.exotic.rocks[0].z, { y: -9 })
    g.setMap('meadow'); g.step(3)
    return { here, snow, meadow: on(), top, mineral: g.mineralAt(...window.open?.(true)?.[0] ?? [0, 0]) }
  })
  assert.deepEqual([r.here.rocks, r.here.dust], [true, true])
  assert.deepEqual([r.snow, r.meadow, r.top], [{ rocks: false, dust: false, touch: false }, { rocks: false, dust: false, touch: false }, false])
  assert.equal(r.mineral, 0)
  assert.deepEqual(problems, [])
})
