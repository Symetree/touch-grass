// Real input on the game camera: the wheel zooms, W A S D move it about, right-drag and Q / E turn it; left (mow) and middle drags must
// not move it. However it is moved, the view stays inside what is seen from the middle at the farthest zoom, and off a cliff's edge.
//   node --test scripts/inputtest.mjs    (SITE=http://localhost:5190)
import { after, before, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'
const SITE = process.env.SITE || 'http://localhost:5190'
let browser, page
const problems = []
before(async () => {
  browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
  page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 720 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && /shader|program/i.test(m.text()) && problems.push(m.text()))
  await page.goto(SITE, { timeout: 120000 })
  await page.waitForFunction(() => window.__paint, { timeout: 120000 })
  // (only step() moves the world: a key held for a second is held for a second, however fast the machine is)
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; __paint.P.tod.speed = 0; __paint.step(2) })
})
after(() => browser?.close())
beforeEach(() => page.evaluate(() => __paint.setGame({ yaw: 0, dist: 16 })))

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`)
const goal = () => page.evaluate(() => ({ ...__paint.G.goal }))
const view = (o) => page.evaluate((o) => { __paint.setGame(o); return { ...__paint.G.goal } }, o)
const step = (s, fps = 30) => page.evaluate((n, dt) => __paint.step(n, dt), Math.round(s * fps), 1 / fps)
async function hold(keys, s, fps) {
  for (const k of keys) await page.keyboard.down(k)
  await step(s, fps)
  for (const k of keys) await page.keyboard.up(k)
  return goal()
}
const far = (g) => Math.hypot(g.x, g.z)

test('left and middle drags leave the camera where it is; right-drag turns it', async () => {
  const drag = async (button) => { await page.mouse.move(640, 360); await page.mouse.down({ button }); for (let i = 1; i <= 10; i++) await page.mouse.move(640 - i * 20, 360 + i * 10); await page.mouse.up({ button }) }
  const was = await goal()
  for (const button of ['left', 'middle']) { await drag(button); assert.deepEqual(await goal(), was, button) }
  await drag('right')
  const now = await goal()
  assert.ok(now.yaw < -20, `${now.yaw}`)
  assert.deepEqual({ ...now, yaw: 0 }, was)
})

test('the wheel zooms, no closer and no further than it may', async () => {
  await page.mouse.move(640, 360)
  for (const [deltaY, to] of [[2000, 20], [-4000, 5]]) { await page.mouse.wheel({ deltaY }); await step(0.1); assert.equal((await goal()).dist, to) }
})

test('W A S D move it the way it looks, as fast each way, and only while they are held', async () => {
  // (which way each goes with the camera turned 0, 90 and 200 degrees)
  const ways = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0], wd: [Math.SQRT1_2, Math.SQRT1_2] }
  for (const yaw of [0, 90, 200]) for (const [keys, [right, ahead]] of Object.entries(ways)) {
    await view({ yaw, dist: 8 })
    const g = await hold([...keys], 0.5), y = (yaw * Math.PI) / 180, l = 0.7 * 8 * 0.5
    near(g.x, (right * Math.cos(y) + ahead * Math.sin(y)) * l, 0.02, `${keys} at ${yaw}, x`)
    near(g.z, (right * Math.sin(y) - ahead * Math.cos(y)) * l, 0.02, `${keys} at ${yaw}, z`)
    assert.deepEqual([g.yaw, g.dist], [yaw, 8])
    await step(0.3)
    assert.deepEqual(await goal(), g)
  }
})

test('Q and E turn it round where it looks, wherever that is and at every zoom', async () => {
  for (const [x, dist] of [[0, 20], [0, 16], [99, 16], [99, 5]]) {
    const was = await view({ x, dist, yaw: 0 }), e = await hold(['e'], 0.5)
    near(e.yaw, 35, 0.5, 'E')
    const q = await hold(['q'], 1)
    near(q.yaw, -35, 0.5, 'Q')
    for (const g of [e, q]) assert.deepEqual({ ...g, yaw: 0 }, was)
  }
})

test('it goes further the closer it is, and nowhere from the farthest zoom', async () => {
  const reach = []
  for (const dist of [5, 8, 12, 16, 20]) {
    const each = []
    for (const [key, yaw] of [['w', 0], ['w', 135], ['a', 0], ['s', 60]]) { await view({ yaw, dist }); each.push(far(await hold([key], 14, 4))) }
    for (const r of each) near(r, each[0], 0.01, `the same every way, from ${dist} m`)
    reach.push(each[0])
  }
  assert.ok(reach.every((r, i) => !i || r < reach[i - 1]), `${reach}`)
  near(reach[0], 24.8, 0.3, 'from 5 m')
  near(reach[3], 6.6, 0.3, 'from 16 m')
  near(reach[4], 0, 1e-6, 'from the farthest')
})

test('what is in view stays inside what is seen from the middle at the farthest zoom', async () => {
  // (the top corners of the picture, on level ground: how far they are from the middle of the map)
  const corners = () => page.evaluate(() => {
    const { G, P } = __paint, c = G.cur, r = Math.PI / 180, p = c.pitch * r, t = Math.tan((P.cam.fov * r) / 2), y = c.yaw * r
    return Math.max(...[-1, 1].map((u) => {
      const down = Math.sin(p) - t * Math.cos(p), k = (Math.sin(p) * c.dist) / down, ahead = k * (Math.cos(p) + t * Math.sin(p)) - Math.cos(p) * c.dist, side = u * k * t * (16 / 9)
      return Math.hypot(c.x + ahead * Math.sin(y) + side * Math.cos(y), c.z - ahead * Math.cos(y) + side * Math.sin(y))
    }))
  })
  await view({ dist: 20 })
  const most = (await corners()) + 0.01
  await view({ dist: 5 })
  for (const [keys, s] of [['w', 12], ['wd', 3], ['d', 6], ['de', 5], ['s', 9], ['aq', 7]]) {
    for (const k of keys) await page.keyboard.down(k)
    for (let i = 0; i < s * 4; i++) { await step(0.25, 12); const r = await corners(); assert.ok(r <= most, `${keys}: ${r} of ${most}`) }
    for (const k of keys) await page.keyboard.up(k)
  }
  // and while it zooms out from the edge, it comes back in toward the middle
  await view({ dist: 5 })
  const out = far(await hold(['w'], 12, 4))
  await page.mouse.move(640, 360)
  for (let i = 0; i < 8; i++) { await page.mouse.wheel({ deltaY: 200 }); await step(0.15); const r = await corners(); assert.ok(r <= most, `zooming out: ${r} of ${most}`) }
  await step(2)
  const end = await goal()
  assert.ok(out > 20 && end.dist === 20 && far(end) < 1e-6, JSON.stringify(end))
})

test('along the edge it slides on', async () => {
  await view({ dist: 5, z: -99 })
  const g = await hold(['w', 'd'], 1)
  assert.ok(g.x > 2, `${g.x}`)
})

test('W and S do nothing else, and typing or a shortcut of the browser moves nothing', async () => {
  const world = () => page.evaluate(() => [document.querySelector('select[data-act=weather]').value, document.querySelector('.seeds').checkVisibility(), document.querySelector('select[data-act=map]').value])
  const was = await world()
  await view({ dist: 8 })
  for (const k of ['w', 's']) { await page.keyboard.down(k); await step(0.2); assert.deepEqual(await world(), was); await page.keyboard.up(k) }
  const at = await view({ dist: 8 })
  await page.keyboard.down('Control')
  await page.evaluate(() => { for (const code of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code[3].toLowerCase(), ctrlKey: true })) })
  await step(0.3)
  await page.keyboard.up('Control')
  assert.deepEqual(await goal(), at, 'with Ctrl')
  await page.click('.panel .head')
  const box = await page.evaluateHandle(() => document.querySelector('.panel input[type=search], .panel input[type=text], .panel input:not([type=range]):not([type=checkbox])'))
  await box.asElement().focus()
  await page.keyboard.down('w'); await step(0.3); await page.keyboard.up('w')
  assert.deepEqual(await goal(), at, 'typed in the panel')
  await page.evaluate(() => { document.activeElement.blur(); document.querySelector('.panel .head').click() })
})

test('a key let go while the window is away is let go; and the time slider gives the keys back', async () => {
  await view({ dist: 8 })
  await page.keyboard.down('w')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  const at = await goal()
  await step(0.3)
  assert.deepEqual(await goal(), at)
  await page.keyboard.up('w')
  const s = await (await page.$('#hud .tod input')).boundingBox()
  await page.mouse.click(s.x + s.width / 2, s.y + s.height / 2)
  assert.ok((await hold(['w'], 0.5)).z < -1)
})

test('what was mown at one end is still mown after a trip to the other', async () => {
  await view({ dist: 5, z: -99 })
  const since = await page.evaluate(() => __paint.state.now)
  await page.mouse.move(500, 380)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) { await page.mouse.move(500 + 20 * i, 380); await step(0.04) }
  await page.mouse.up()
  // (how many points of the picture of what is mown, a when each has grown again, were cut since then)
  const cut = () => page.evaluate((since) => {
    const { renderer, U } = __paint, t = U.uMow.value, W = t.image.width, H = t.image.height
    const gl = renderer.getContext(), fb = gl.createFramebuffer(), tex = renderer.properties.get(t).__webglTexture
    renderer.resetState()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    const d = new Float32Array(W * H * 4)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, d)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); renderer.resetState()
    let n = 0
    for (let i = 3; i < d.length; i += 4) if (d[i] > since) n++
    return n
  }, since)
  const first = await cut()
  assert.ok(first > 20, `${first} cut`)
  await hold(['s'], 15, 4)
  assert.ok((await goal()).z > 20)
  await hold(['w'], 15, 4)
  near(await cut(), first, 0, 'cut')
})

describe('where the land ends', () => {
  for (const [map, least] of [['frost', 1.9], ['mesa', 1.9]]) test(`${map}: it stays off the edge`, async () => {
    await page.evaluate((m) => { __paint.setMap(m); __paint.step(2) }, map)
    assert.deepEqual(await page.evaluate(() => [__paint.G.goal.x, __paint.G.goal.z]), [0, 0], 'a map opens on its middle')
    let most = 0
    for (let yaw = 0; yaw < 360; yaw += 30) {
      await view({ yaw, dist: 5 })
      await page.keyboard.down('w')
      for (let i = 0; i < 16; i++) { await step(0.5, 6); const [d, r] = await page.evaluate(() => [__paint.crags.inland(__paint.G.goal.x, __paint.G.goal.z), Math.hypot(__paint.G.goal.x, __paint.G.goal.z)]); assert.ok(d >= least, `${yaw}: ${d} m from it`); most = Math.max(most, r) }
      await page.keyboard.up('w')
    }
    assert.ok(most > 15, `and yet goes ${most} m`)
  })
})

test('the Rocky Falls: it stays over them', async () => {
  await page.evaluate(() => { __paint.setMap('falls'); __paint.step(2) })
  for (const yaw of [-54, 66, 186]) { await view({ yaw, dist: 5 }); const r = far(await hold(['w'], 8, 4)); assert.ok(r > 10 && r < 18, `${yaw}: ${r}`) }
})

test('nothing went wrong on the way', () => assert.deepEqual(problems, []))
