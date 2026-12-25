// The Exotic Beach: that its stone and its swell are the same to the code as on the screen; that it is a mound with a causeway, the deep on both
// sides; its swell, which goes by the weather, wets the stone and lets it dry again; where its grass grows and what a stroke does; its spray and the
// sound of it; its fish; its light by night; and that none of it is on the other maps. Needs the dev server.
//   node scripts/basalttest.mjs
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'

const SITE = process.env.SITE || 'http://localhost:5190', SHOW = process.env.SHOW // SHOW=1: prints what each test measured
let browser, page, others
const problems = [], show = (what, r) => SHOW && console.log(what, JSON.stringify(r))
// the map open in a window of its own, with a few things to ask it by
async function open() {
  const page = await (await browser.createBrowserContext()).newPage()
  await page.setViewport({ width: 640, height: 360 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => (m.type() === 'error' || m.type().startsWith('warn')) && /THREE|shader|program|WebGL/i.test(m.text()) && problems.push(m.text().slice(0, 400)))
  await page.goto(`${SITE}/?map=basalt`, { timeout: 120000 })
  await page.waitForFunction(() => window.__paint, { timeout: 120000 })
  await page.evaluate(() => {
    const g = window.__paint
    window.requestAnimationFrame = () => 0 // (only step() moves anything)
    g.P.tod.speed = 0
    window.stone = g.lie.terrainHeight
    window.fresh = (weather = 'breezy', hour = 12.5, yaw = 0) => { g.P.tod.hour = hour; g.setMap('basalt'); g.weather(weather, true); g.clear(); g.setGame({ x: 0, z: 0, yaw, dist: 14 }); g.sync(); g.step(2, 1 / 30) }
    window.run = (s, dt = 1 / 30) => g.step(Math.round(s / dt), dt)
    window.half = (h) => { const e = (h >> 10) & 31, f = h & 1023, s = h & 32768 ? -1 : 1; return s * (e ? 2 ** (e - 15) * (1 + f / 1024) : (2 ** -14 * f) / 1024) }
    // what the waves have left on it: at(x, z) gives [film, wet, foam, milk]
    window.traces = () => {
      const rt = g.fields.swashRT(), n = rt.width, a = new Uint16Array(n * n * 4)
      g.renderer.readRenderTargetPixels(rt, 0, 0, n, n, a)
      const m = 56 / n
      return { n, m, mid: (i) => (i + 0.5) * m - 28, at: (x, z) => { const i = Math.floor((x + 28) / m), j = Math.floor((z + 28) / m); return [0, 1, 2, 3].map((c) => window.half(a[(j * n + i) * 4 + c])) } }
    }
    // how high the sea comes at most over a time, at each of some places
    window.highest = (places, s = 40) => {
      const top = places.map(() => -9), t0 = g.sea.t, wx = g.sand.wx.surf, D = g.P.basalt
      for (let t = 0; t < s; t += 0.12) { g.setSea(t0 + t, wx, D.surf, D.foam); places.forEach(([x, z], i) => { top[i] = Math.max(top[i], g.swellAt(x, z)) }) }
      g.setSea(t0, wx, D.surf, D.foam)
      return top
    }
    // the fish, moved on by themselves for s seconds; cur: a cursor over them
    window.swim = (s, cur, each) => { for (let k = 0; k < s * 25; k++) { g.fish.update(0.04, g.state.time + k * 0.04, { on: false, x: 0, z: 0, v: 0, down: false, ...cur }, false, 1); each?.(k * 0.04) } }
  })
  return page
}
before(async () => {
  browser = await launch()
  page = await open()
  others = open().then(elsewhere) // (it goes on beside the tests: each map it visits has first to be got ready)
  others.catch(() => {})
}, { timeout: 240000 })
after(() => browser?.close())

test('its stone and its swell are the same to the code as on the screen', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, off = []
    for (const [weather, t] of [['breezy', 3], ['storm', 8.4], ['calm', 5]]) {
      window.fresh(weather)
      window.run(t, 0.2)
      // (a step so long that nothing is left of what was there: then it says by itself how far under the sea the stone lies)
      g.fields.stepSwash(60, 1, null)
      const T = window.traces(), storm = g.sand.wx.surf * g.P.basalt.surf, lo = -0.05 - 0.22 * storm
      for (let k = 0; k < 60000 && off.length < 6000; k++) {
        const x = T.mid(Math.floor(T.n * Math.random())), z = T.mid(Math.floor(T.n * Math.random())), h = window.stone(x, z), over = g.swellAt(x, z) - h
        if (over < 0.8 * lo || over > 0.2 * lo || [[0.07, 0], [-0.07, 0], [0, 0.07], [0, -0.07]].some(([a, b]) => Math.abs(window.stone(x + a, z + b) - h) > 0.02)) continue
        // (smoothstep, undone)
        const wet = T.at(x, z)[1], u = 0.5 - Math.sin(Math.asin(1 - 2 * wet) / 3)
        off.push(Math.abs(lo - lo * u - over))
      }
    }
    off.sort((a, b) => a - b)
    return { n: off.length, middle: off[off.length >> 1], most: off[Math.floor(off.length * 0.98)] }
  })
  show('twins', r)
  assert.ok(r.n > 800 && r.middle < 0.01 && r.most < 0.032, JSON.stringify(r)) // (on the screen the tops are hollow, by up to 3 cm)
})

test('a mound of low steps and a causeway out from it, the deep on both sides', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint
    window.fresh()
    let water = 0, all = 0, tall = -9
    for (let x = -13; x <= 13; x += 0.2) for (let z = -13; z <= 13; z += 0.2) if (Math.hypot(x, z) < 13) { const h = window.stone(x, z); all++; water += h < 0; tall = Math.max(tall, h) }
    // along the causeway: how high its highest stands every half metre, and how deep it gets within 7 m to either side
    let low = 9, wide = 0, n = 0
    const deep = [[], []]
    for (let x = 4; x <= 24; x += 0.5) {
      let top = -9, at = 0
      for (let z = -4; z <= 4; z += 0.1) { const h = window.stone(x, z); if (h > top) { top = h; at = z } if (h > 0) wide += 0.1 }
      low = Math.min(low, top); n++
      if (x < 6 || x > 14) continue
      const side = (to) => { let d = 0; for (let m = 2; m <= 7; m += 0.25) d = Math.min(d, g.planAt(x, at + to * m, 0)); return d }
      deep[0].push(side(-1)); deep[1].push(side(1))
    }
    return { water: water / all, tall, low, wide: wide / n, deep: deep.map((l) => l.sort((a, b) => a - b)), columns: g.basalt.built.count }
  })
  show('headland', r)
  assert.ok(r.water > 0.35 && r.water < 0.65 && r.tall > 0.8 && r.tall < 1.9 && r.columns > 3000, JSON.stringify(r))
  assert.ok(r.low > 0 && r.wide > 2 && r.wide < 6 && r.deep.every((l) => l[l.length >> 1] < -2.2 && l[l.length - 1] < -1), JSON.stringify(r))
})

test('the stone is closed: nothing shines through its joints', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, R = g.renderer, W = 1280, H = 720, buf = new Uint8Array(W * H * 4)
    let any = null
    g.scene.traverse((o) => { if (o.isMesh && o.material.isShaderMaterial) any ??= o })
    const mat = new any.material.constructor({ vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: 2 })
    const mesh = new any.constructor(g.basalt.open().geometry, mat), scene = new g.scene.constructor(), rt = new g.sceneRT.constructor(W, H), was = R.getRenderTarget()
    mesh.frustumCulled = false
    scene.add(mesh)
    let holes = 0, stone = 0
    for (let yaw = 0; yaw < 360; yaw += 30) {
      window.fresh('calm', 12.5, yaw)
      R.setRenderTarget(rt); R.setClearColor(0, 1); R.clear(); R.render(scene, g.camera()); R.readRenderTargetPixels(rt, 0, 0, W, H, buf)
      const on = (i, j) => buf[(j * W + i) * 4] > 128
      for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
        if (on(i, j)) { stone++; continue }
        // (a pixel of nothing with stone round it)
        let c = 0
        for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) if (on(i + u, j + v)) c++
        if (c >= 7) holes++
      }
    }
    R.setRenderTarget(was); rt.dispose(); mat.dispose()
    return { holes, stone }
  })
  show('closed', r)
  assert.ok(r.stone > 2e6 && r.holes < 20, JSON.stringify(r)) // (with sides that only just met their neighbours': 150 to 300)
})

test('its swell is the weather\'s: the rougher, the higher it stands and the farther up the steps it washes', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, places = [], out = {}
    window.fresh()
    for (let x = -14; x <= 14; x += 0.35) for (let z = -13; z <= 13; z += 0.35) if (window.stone(x, z) > 0.02) places.push([x, z])
    for (const w of ['calm', 'breezy', 'shower', 'storm']) {
      window.fresh(w)
      const top = window.highest(places), h = places.map(([x, z]) => window.stone(x, z)), under = h.filter((v, i) => top[i] > v)
      out[w] = { high: g.sea.high, washed: under.length / h.length, up: Math.max(0, ...under) }
    }
    return out
  })
  show('swell', r)
  const w = Object.values(r)
  for (let i = 1; i < 4; i++) assert.ok(w[i].high > w[i - 1].high && w[i].washed > w[i - 1].washed, JSON.stringify(r))
  assert.ok(r.calm.washed < 0.15 && r.breezy.washed > 0.1 && r.storm.washed < 0.75 && r.storm.up > 1.3 * r.breezy.up, JSON.stringify(r))
})

test('what a wave has wet dries: no strip of stone over the sea stays wet, and in the shade it takes longer', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, places = []
    window.fresh('storm')
    window.run(9, 0.1)
    // (tops a hand's breadth clear of a sea that then lies flat)
    let T = window.traces()
    for (let x = -12; x <= 12; x += 0.25) for (let z = -12; z <= 12; z += 0.25) { const h = window.stone(x, z); if (h > 0.25 && T.at(x, z)[1] > 0.95) places.push([x, z]) }
    const wet = () => { T = window.traces(); return places.reduce((s, p) => s + T.at(...p)[1], 0) / places.length }, was = g.P.basalt.surf, out = { n: places.length }
    for (const [key, sun] of [['sun', 1], ['shade', 0.2]]) {
      window.fresh('storm'); window.run(9, 0.1)
      g.P.basalt.surf = 0; g.sand.wx.sun = sun
      const step = (s) => { for (let k = 0; k < s * 10; k++) { g.state.time += 0.1; g.fields.stepSwash(0.1, g.P.basalt.dries * (1.6 - 0.6 * sun), null) } return wet() }
      g.setSea(g.state.time, 0, 0, 1)
      out[key] = [step(1), step(5), step(5), step(5)]
      g.P.basalt.surf = was
    }
    return out
  })
  show('dries', r)
  assert.ok(r.n > 40 && r.sun[0] > 0.7 && r.sun[1] < r.sun[0] - 0.25 && r.sun[3] < 0.02 && r.shade[2] > r.sun[2] + 0.1, JSON.stringify(r))
})

test('grass on the high tops of the mound, bare steps down to the sea, and none where waves come', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, veg = g.lie.vegAt, grown = []
    window.fresh('storm')
    let stone = 0, low = 9, far = -99
    for (let x = -14; x <= 14; x += 0.25) for (let z = -13; z <= 13; z += 0.25) {
      const h = window.stone(x, z)
      if (h < 0) { if (veg(x, z) > 0.05) far = Math.max(far, 1); continue }
      stone++
      if (veg(x, z) > 0.5) { grown.push([x, z]); low = Math.min(low, h) }
    }
    const top = window.highest(grown)
    return { share: grown.length / stone, low, washed: grown.filter(([x, z], i) => top[i] > window.stone(x, z)).length / grown.length, sea: far, field: g.P.species.field, east: grown.filter(([x]) => x > 6).length }
  })
  show('grass', r)
  assert.ok(r.share > 0.15 && r.share < 0.6 && r.low > 0.2 && r.washed < 0.01 && r.sea < 0 && r.east === 0 && r.field === 'fescue', JSON.stringify(r))
})

test('a stroke cuts its grass, leaves bare stone as it is, and beats the sea to foam', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, veg = g.lie.vegAt, out = {}
    const flown = () => { let n = 0; for (let i = 0; i < g.clippings.max; i++) if (g.clippings.at(i).st >= 1) n++; return n }
    const cut = (x, z) => { const rt = g.fields.mowRT(), w = g.fields.W.edit.rect, q = new Float32Array(4); g.renderer.readRenderTargetPixels(rt, Math.floor(((x - w.x) / w.z) * rt.width), Math.floor(((z - w.y) / w.w) * rt.height), 1, 1, q); return q[0] > 0 }
    const find = (ok) => { for (let r = 0.5; r < 9; r += 0.25) for (let a = 0; a < 6.28; a += 0.2) { const x = r * Math.cos(a), z = r * Math.sin(a); if (ok(x, z) && ok(x + 0.4, z) && ok(x - 0.4, z)) return [x, z] } }
    for (const [name, ok] of [['grass', (x, z) => veg(x, z) > 0.8], ['stone', (x, z) => window.stone(x, z) > 0.2 && [0, 1, 2, 3, 4, 5, 6, 7].every((k) => veg(x + 0.7 * Math.cos(k * 0.785), z + 0.7 * Math.sin(k * 0.785)) < 0.01)]]) {
      window.fresh('calm')
      const at = find(ok), rise = window.stone(...at)
      g.mow([[at[0] - 0.4, at[1]], [at[0] + 0.4, at[1]]]); g.step(1, 1 / 60)
      out[name] = { at, flown: flown(), cut: cut(...at), moved: Math.abs(window.stone(...at) - rise), dug: g.U.uDug.value.x, dust: g.sandSplash?.mesh.visible ?? false }
    }
    window.fresh('calm')
    const sea = find((x, z) => g.planAt(x, z, 0) < -1), foam = () => window.traces().at(...sea)[2], still = foam()
    for (let k = 0; k < 12; k++) { const x = sea[0] + 0.3 * Math.sin(k); g.fields.stepSwash(1 / 30, 14, { ax: x, az: sea[1], bx: sea[0] - 0.3 * Math.sin(k), bz: sea[1], r: 0.34, k: 6 }) }
    out.sea = [still, foam()]
    // (and it throws up a few drops, but none that rings where it falls: over the dark deep they would be so many white dots)
    g.splash.clear(); g.mow([[sea[0] - 0.5, sea[1]], [sea[0] + 0.5, sea[1]]]); g.step(1, 1 / 60)
    const G = g.splash.mesh.geometry, A = G.attributes.iA, B = G.attributes.iB
    out.drops = [0, 0]
    for (let i = 0; i < G.instanceCount; i++) if (A.getW(i) > 0) out.drops[B.getW(i) > 0 ? 1 : 0]++
    out.sheets = G.instanceCount - out.drops[0] - out.drops[1]
    return out
  })
  show('stroke', r)
  assert.ok(r.grass.flown > 5 && r.grass.cut && r.stone.flown === 0 && r.stone.moved === 0 && r.stone.dug === 0 && !r.stone.dust, JSON.stringify(r))
  assert.ok(r.sea[1] > r.sea[0] + 0.3 && r.sheets > 0 && r.drops[1] === 0 && r.drops[0] < 2 * r.sheets, JSON.stringify(r))
})

test('any grass can be sown on the bare stone, and nothing takes root in the sea', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, gl = g.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, was = g.P.species.sow, out = {}
    const shot = () => { g.frameAt(20, g.state.now); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a }
    for (const [name, path] of [['stone', [[3, -0.6], [7, -1]]], ['sea', [[6, -6.3], [9, -6.3]]]]) {
      window.fresh('calm')
      const a = shot()
      g.sow('rye', path); g.splash.clear(); g.clippings.clear(); g.state.now += 90; g.sync()
      const b = shot()
      let off = 0, flown = 0
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) off++
      g.mow(path); g.step(1, 1 / 60)
      for (let i = 0; i < g.clippings.max; i++) if (g.clippings.at(i).st >= 1) flown++
      out[name] = { off: off / (W * H), flown }
    }
    g.P.species.sow = was
    window.fresh()
    return out
  })
  show('sown', r)
  assert.ok(r.stone.off > 0.01 && r.stone.flown > 20 && r.sea.off < 0.0005 && r.sea.flown === 0, JSON.stringify(r))
})

test('swells that strike the stone throw up spray and are heard; nothing does while the picture stands still', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, { curtain } = g.plumes, { surge } = g.ambience, spray = g.P.marsh.spray, hits = g.basalt.built.hits
    let n = 0, far = 0, all = 0, heard = 0
    g.plumes.curtain = (x, z, m, ox, oz, V, ...a) => { n++; all += V; if (!hits.some((h) => Math.hypot(h.x - x, h.z - z) < 1)) far++; return curtain(x, z, m, ox, oz, V, ...a) }
    g.ambience.surge = (...a) => { heard++; return surge(...a) }
    const count = (weather, s) => { window.fresh(weather); n = all = heard = 0; if (s) window.run(s, 0.05); else g.step(20, 0); return [n, +(all / Math.max(n, 1)).toFixed(2), heard] }
    const out = { breezy: count('breezy', 9), storm: count('storm', 9), still: count('storm', 0), far, hits: hits.length }
    g.P.marsh.spray = 0
    out.off = count('storm', 6)
    g.P.marsh.spray = spray
    g.plumes.curtain = curtain
    g.ambience.surge = surge
    return out
  })
  show('spray', r)
  assert.ok(r.hits > 15 && r.breezy[0] > 3 && r.breezy[2] > 0 && r.breezy[2] <= r.breezy[0] && r.storm[1] > r.breezy[1], JSON.stringify(r))
  assert.ok(r.far === 0 && r.still[0] === 0 && r.still[2] === 0 && r.off[0] === 0, JSON.stringify(r))
})

test('fish come by, dark under the surface and clear of the stone, from any side it is seen, and go again', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, seen = [], out = { up: [], jump: 0 }
    let close = 9, high = 9, shown = 0
    for (const yaw of [0, 90, 180, 270]) {
      window.fresh('breezy', 12.5, yaw)
      g.fish.clear()
      const was = new Map()
      let first = null
      window.swim(16, null, (t) => {
        for (const f of g.fish.list) {
          const p = was.get(f)
          if (p) out.jump = Math.max(out.jump, Math.hypot(f.x - p[0], f.y - p[1], f.z - p[2]))
          was.set(f, [f.x, f.y, f.z])
          if (f.y < -1.2) continue
          first ??= t
          close = Math.min(close, g.sea.level + f.y - g.planAt(f.x, f.z, 0))
        }
      })
      out.up.push(first)
      const a = g.fish.mesh.geometry.attributes.iAt, h = g.fish.mesh.geometry.attributes.iHow
      for (let i = 0; i < g.fish.mesh.geometry.instanceCount; i++) if (a.getY(i) > -1.2) { high = Math.min(high, g.swellAt(a.getX(i), a.getZ(i)) - a.getY(i) - 0.12 * h.getX(i)); shown++ }
    }
    // one shoal till it has gone
    g.fish.shoals.forEach((s) => { s.left = Math.min(s.left, 1) })
    window.swim(14)
    out.gone = g.fish.shoals.every((s) => !s.here || s.left > 1)
    return { ...out, close, high, shown }
  })
  show('fish', r)
  assert.ok(r.up.filter((t) => t !== null).length >= 3 && r.shown >= 12, JSON.stringify(r))
  assert.ok(r.close > 0.1 && r.high > 0.08 && r.jump < 0.2 && r.gone, JSON.stringify(r))
})

test('they shy from the cursor, out to sea, and gather again', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, out = []
    for (let k = 0; k < 5; k++) {
      window.fresh('breezy', 12.5, 60 * k)
      g.fish.clear(); g.fish.shoals[1].due = 99
      window.swim(11)
      const s = g.fish.shoals[0], L = s.list
      if (!L.length) { out.push(null); continue }
      const mid = () => [L.reduce((a, f) => a + f.x, 0) / L.length, L.reduce((a, f) => a + f.z, 0) / L.length], wide = () => { const [x, z] = mid(); return Math.max(...L.map((f) => Math.hypot(f.x - x, f.z - z))) }
      const [x, z] = mid(), near = () => Math.min(...L.map((f) => Math.hypot(f.x - x, f.z - z))), calm = [near(), wide(), L.reduce((a, f) => a + f.v, 0) / L.length]
      let fast = 0
      window.swim(0.9, { on: true, x, z, v: 1.5 }, () => { fast = Math.max(fast, ...L.map((f) => f.v)) })
      const fled = [near(), wide()], shore = Math.min(...L.map((f) => g.planAt(f.x, f.z, 1)))
      window.swim(9)
      out.push({ calm, fast, fled, shore, after: wide() })
    }
    return out
  })
  show('shy', r)
  const got = r.filter(Boolean), mean = (f) => got.reduce((s, q) => s + f(q), 0) / got.length
  assert.ok(got.length >= 4, JSON.stringify(r))
  for (const q of got) assert.ok(q.fast > 2 && q.fled[0] > 0.7, JSON.stringify(q))
  assert.ok(mean((q) => q.fled[1]) > mean((q) => q.calm[1]) && mean((q) => q.after) < mean((q) => q.fled[1]) + 0.6, JSON.stringify(r))
})

test('in a storm they stay down, and with the setting at 0 none come', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, count = (weather, fish) => { g.P.basalt.fish = fish; window.fresh(weather); g.fish.clear(); window.run(9, 0.1); return g.fish.list.length }
    const out = { storm: count('storm', 1), off: count('breezy', 0), on: count('breezy', 3) }
    g.P.basalt.fish = 1
    return out
  })
  show('none', r)
  assert.ok(r.storm === 0 && r.off === 0 && r.on > 3, JSON.stringify(r))
})

test('by day the sun stands in the deep, by night the sea has a light of its own', async () => {
  const r = await page.evaluate(() => {
    const g = window.__paint, gl = g.renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, out = {}
    const shot = () => { g.frameAt(20, 60); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a }
    for (const [name, hour, key] of [['noon', 12, 'shafts'], ['night', 23.5, 'glow']]) {
      window.fresh('breezy', hour, 215)
      const a = shot(), glow = g.U.uGlow.value.w
      g.P.basalt[key] = 0; g.sand.applied = ''; g.sync()
      const b = shot()
      g.P.basalt[key] = 1; g.sand.applied = ''; g.sync()
      let more = 0, less = 0
      for (let i = 0; i < a.length; i += 4) { const d = a[i] + a[i + 1] + a[i + 2] - b[i] - b[i + 1] - b[i + 2]; if (d > 9) more++; if (d < -9) less++ }
      out[name] = { glow, more: more / (W * H), less: less / (W * H) }
    }
    return out
  })
  show('light', r)
  assert.ok(r.noon.glow === 0 && r.night.glow > 0.8 && r.noon.more > 0.004 && r.night.more > 0.02 && r.noon.less < 0.002, JSON.stringify(r))
})

const elsewhere = (page) => page.evaluate(() => {
  const g = window.__paint, look = () => ({ map: g.world.map, fish: g.fish.mesh.visible, n: g.fish.list.length, glow: g.U.uGlow.value.w, level: g.U.uMarsh.value.y, water: g.U.uMarsh.value.x, field: g.P.species.field })
  const to = (map) => { g.setMap(map); g.step(3, 1 / 60); return look() }
  const marsh = to('marsh')
  window.fresh('breezy', 23); g.P.basalt.fish = 3; window.run(6, 0.1); g.P.basalt.fish = 1
  const out = { here: look(), marsh, after: to('marsh'), beach: to('beach'), meadow: to('meadow') }
  window.fresh('breezy', 23)
  out.back = look()
  return out
})
test('none of it is on the other maps, and it is all there again on coming back', async () => {
  const r = await others
  show('others', r)
  assert.ok(r.here.fish && r.here.glow > 0.8 && r.back.glow > 0.8, JSON.stringify(r))
  for (const k of ['marsh', 'after', 'beach', 'meadow']) assert.deepEqual([r[k].fish, r[k].n, r[k].glow], [false, 0, 0], k)
  assert.ok(Math.abs(r.marsh.level - r.after.level) < 0.02 && r.meadow.water === 0, JSON.stringify(r))
})

test('nothing went wrong in the shaders or the page', () => assert.deepEqual(problems, []))
