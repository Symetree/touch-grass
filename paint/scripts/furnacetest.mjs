// Haymaking in the game: the mower gathers what it cuts, it dries as the hour and the weather have it, and the furnace
// burns the hay. The rules by themselves are haytest.mjs. Needs the dev server.
//   node scripts/furnacetest.mjs
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { launch } from './chrome.mjs'
import { SMOKE } from '../src/daylight.js'

const SITE = process.env.SITE || 'http://localhost:5190'
const ALL = ['meadow', 'snow', 'desert', 'marsh', 'stream', 'volcano']
let browser, page
const problems = []
before(async () => {
  browser = await launch()
  page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 720 })
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && /shader|program/i.test(m.text()) && problems.push(m.text()))
  await page.goto(SITE)
  await page.waitForFunction(() => window.__paint)
  assert.ok(await page.evaluate(() => !!window.__paint.hay), 'the game has no hay')
  await page.evaluate(async () => {
    const g = window.__paint
    window.F = await import('/src/fields.js') // (where the magma lies)
    g.P.tod.speed = 0
    g.state.held = true // (only step() moves the weather and the drying)
    // the grass that waits, by species, and all of it
    window.waiting = () => { const { amount, wet, by } = g.hay.drying(); return { all: amount, wet, by } }
    // the furnace, its hay and its grass where they show in the scene, before the finish: the mean colour of each
    window.shows = () => {
      const rt = g.sceneRT, n = rt.width * rt.height * 4
      const frame = () => { const px = new Uint8Array(n); g.frameAt(g.state.time); g.renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px); return px }
      const all = frame(), [stove, hay, grass] = [g.furnace.stove, ...g.furnace.strands].map((m) => {
        m.layers.disable(0)
        const without = frame(), sum = [0, 0, 0, 0]
        m.layers.enable(0)
        for (let i = 0; i < n; i += 4) if (Math.abs(all[i] - without[i]) + Math.abs(all[i + 1] - without[i + 1]) + Math.abs(all[i + 2] - without[i + 2]) > 30) { sum[3]++; for (let k = 0; k < 3; k++) sum[k] += all[i + k] }
        return sum.slice(0, 3).map((v) => v / sum[3])
      })
      return { stove, hay, grass }
    }
    // a fresh field on a clear noon, with nothing gathered (what there was is dried and burnt)
    window.afresh = (map = 'meadow') => {
      if (g.world.map !== map) g.setMap(map)
      else g.clear()
      g.weather({ meadow: 'clear', snow: 'clear', desert: 'calm', marsh: 'after', stream: 'after', volcano: 'calm' }[map], true)
      g.P.tod.hour = 12
      g.sync()
      g.hay.step(1e6, 1)
      g.hay.burn()
      g.hay.step(1e6, 1)
      g.step(1)
    }
  })
})
after(() => browser?.close())
const run = (fn, ...args) => page.evaluate(fn, ...args)
const near = (a, b, by, msg) => assert.ok(Math.abs(a / b - 1) < by, `${msg}: got ${a}, expected about ${b}`)
// the ground a stroke of the mower covers: a band as wide as the brush, round at the ends
const area = (length, r = 0.5) => 2 * r * length + Math.PI * r * r

describe('what the mower cuts is gathered', () => {
  test('as much as stood there: by the ground it covers, and once', async () => {
    const [first, again] = await run(() => {
      afresh()
      __paint.mow([[0, 0.5], [2, 0.5]])
      const a = waiting().all
      __paint.mow([[0, 0.5], [2, 0.5]])
      return [a, waiting().all]
    })
    near(first, 10 * area(2), 0.15, 'the first pass')
    near(again, first, 0.03, 'a second pass over the stubble adds nothing')
  })

  test('and again once it has grown back', async () => {
    const [a, b] = await run(() => {
      afresh()
      __paint.mow([[0, 0.5], [2, 0.5]])
      const a = waiting().all
      __paint.state.now += 60
      __paint.mow([[0, 0.5], [2, 0.5]])
      return [a, waiting().all]
    })
    near(b, 2 * a, 0.03, 'both')
  })

  test('a sown species as itself, once it has come up; the sowing gathers what it cuts down', async () => {
    const got = await run(() => {
      afresh()
      __paint.sow('stormgrass', [[0, 0.5], [2, 0.5]], 0.9)
      const sown = waiting().by
      __paint.state.now += 1.5
      __paint.mow([[0, 0.5], [2, 0.5]])
      const seedlings = waiting().by
      __paint.state.now += 90
      __paint.mow([[0, 0.5], [2, 0.5]])
      return { sown, seedlings, grown: waiting().by }
    })
    assert.ok(got.sown.fescue > 10, `the Fescue it was sown over: ${got.sown.fescue}`)
    assert.ok((got.seedlings.stormgrass ?? 0) < 1, `seedlings: ${got.seedlings.stormgrass}`)
    near(got.grown.stormgrass, 10 * 1.9 * area(2), 0.2, 'grown Stormgrass, 1.9 times as tall as Fescue')
  })

  test('and no more for wiggling the brush in one place, mowing or sowing', async () => {
    const got = await run(() => {
      afresh()
      const spot = [0, 1], tries = (n, go) => { for (let i = 0; i < n; i++) { go([[spot[0], spot[1]], [spot[0] + 0.01, spot[1]]]); __paint.state.now += 0.02 } return waiting().all }
      const sown = [tries(1, (p) => __paint.sow('rye', p, 0.9)), tries(40, (p) => __paint.sow('rye', p, 0.9))]
      afresh()
      return { sown, mown: [tries(1, (p) => __paint.mow(p)), tries(40, (p) => __paint.mow(p))] }
    })
    near(got.sown[1], got.sown[0], 0.05, 'sowing')
    near(got.mown[1], got.mown[0], 0.05, 'mowing')
  })

  test('nothing of what a brush on the bank reaches over the magma: there none takes', async () => {
    const got = await run(() => {
      afresh('volcano')
      const g = __paint, x = -1.5, R = 0.5
      let z = F.lavaC(x) - F.lavaHW(x) - 0.4, land = 0
      while (F.lavaEdge(x, z) > 0.05) z += 0.01
      for (let a = -R; a < R; a += 0.02) for (let b = -R; b < R; b += 0.02) if (a * a + b * b < R * R && F.lavaEdge(x + a, z + b) > 0) land += 0.0004
      g.sow('fescue', [[x, z]], 0.9)
      g.state.now += 90
      const sown = waiting().by.fescue ?? 0
      g.mow([[x, z], [x + 0.01, z]])
      return { land, grass: waiting().by.fescue - sown }
    })
    assert.ok(got.land > 0.2 && got.land < 0.6, `${got.land} m² of land under the brush`)
    near(got.grass, 10 * got.land, 0.15, 'gathered')
  })

  test('with the clippings turned off too', async () => {
    const got = await run(() => {
      afresh()
      const was = __paint.P.clip.amount
      __paint.P.clip.amount = 0
      __paint.mow([[0, 0.5], [2, 0.5]])
      __paint.P.clip.amount = was
      return waiting().all
    })
    near(got, 10 * area(2), 0.15, 'gathered')
  })
})

describe('the grass dries by the game\'s own sun', () => {
  const wetAfter = (hour, weather) => run((hour, weather) => {
    const g = __paint
    afresh()
    g.P.tod.hour = hour
    if (weather) g.weather(weather, true)
    g.sync()
    g.mow([[0, 0.5], [2, 0.5]])
    g.step(45, 0.1)
    return waiting().wet
  }, hour, weather)

  test('at a clear noon as fast as it can', async () => near(1 - await wetAfter(12), 4.5 / 45, 0.02, 'dried by'))
  test('slower toward the evening', async () => {
    const dried = 1 - await wetAfter(17.5)
    assert.ok(dried > 0.01 && dried < 0.095, `dried by ${dried}`)
  })
  test('not by night', async () => assert.equal(await wetAfter(1), 1))
  test('not in the rain', async () => assert.equal(await wetAfter(12, 'rain'), 1))
  test('on the Volcano as its smoke lets the sun through: slower than in the open, slowest in an eruption', async () => {
    const dried = await run((keys) => keys.map((key) => {
      afresh('volcano')
      __paint.weather(key, true)
      __paint.hay.gather('fescue', 10)
      __paint.step(45, 0.1)
      return 1 - waiting().wet
    }), SMOKE.map((w) => w.key))
    SMOKE.forEach((w, i) => near(dried[i], (4.5 / 45) * w.sun, 0.02, w.name))
    assert.ok(dried[0] < 0.095 && dried[3] < 0.5 * dried[0], JSON.stringify(dried))
  })
})

test('what was gathered stays when the field is cleared, and comes along to another map', async () => {
  const [a, b, c] = await run(() => {
    afresh()
    __paint.mow([[0, 0.5], [2, 0.5]])
    const a = waiting().all
    __paint.clear()
    const b = waiting().all
    __paint.setMap('stream')
    return [a, b, waiting().all]
  })
  assert.ok(a > 1)
  assert.equal(b, a)
  assert.equal(c, a)
})

test('every map has grass to gather', async () => {
  // (all of the view is mown: on the Dunes and the Volcano only a tussock here and there grows in it)
  for (const map of ALL) {
    const got = await run((map) => {
      afresh(map)
      for (let z = -4; z <= 3; z++) __paint.mow([[-6, z], [6, z]])
      return waiting().all
    }, map)
    assert.ok(got > (map === 'desert' || map === 'volcano' ? 5 : 100), `${map}: ${got}`)
  }
})

// ---- the furnace as it stands in the field ----
describe('the furnace', () => {
  test('stands in the opening view of every map: sharp, on dry, even ground, clear of the rocks and of the magma', async () => {
    for (const map of ALL) {
      const got = await run((map) => {
        afresh(map)
        const g = __paint, wet = { marsh: 'downpour', stream: 'downpour', desert: 'downpour' }[map]
        if (wet) { g.weather(wet, true); g.step(1) }
        const water = wet ? g.marsh.level : -100
        afresh(map)
        const { x, z } = g.furnace.at, spots = [[x, z, 0.5], ...g.furnace.piles.map((p) => [p.x, p.z, 0.75])]
        const rim = spots.flatMap(([x, z, r]) => Array.from({ length: 8 }, (_, i) => [x + r * Math.cos(i * 0.785), z + r * Math.sin(i * 0.785)]))
        // how far the nearest edge of the magma is, and of a crack that glows (m)
        const crack = ([a, b, c, d, w0, w1, h0, h1], x, z, r) => {
          const u = c - a, v = d - b, t = Math.min(1, Math.max(0, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)))
          return h0 + (h1 - h0) * t > 0.1 ? Math.hypot(x - a - u * t, z - b - v * t) - (w0 + (w1 - w0) * t) - r : Infinity
        }
        // (the furnace may stand over one, with its feet to either side)
        const { yaw } = g.furnace.at, feet = [55, 180, 305].map((d) => (d * Math.PI) / 180 + yaw).map((a) => [x + 0.43 * Math.sin(a), z + 0.43 * Math.cos(a), 0.075])
        const hot = map === 'volcano'
        const p = g.furnace.mouth.clone().project(g.camera()), low = g.furnace.mouth.clone().setY(g.furnace.at.y).project(g.camera())
        return {
          top: [p.x, p.y], foot: [low.x, low.y], sharp: Math.min(...spots.map(([x, z]) => g.reachAt(x, z))),
          dry: Math.min(...rim.map(([x, z]) => g.ground(x, z))) - water, rise: g.furnace.at.rise,
          rocks: rim.filter(([x, z]) => g.rocks.topAt(x, z, { y: g.ground(x, z) })).length,
          magma: hot ? Math.min(...rim.map(([x, z]) => F.lavaEdge(x, z))) : null,
          cracks: hot ? Math.min(...[...feet, ...spots.slice(1)].flatMap(([x, z, r]) => g.lava.cracks.map((c) => crack(c, x, z, r)))) : null,
        }
      }, map)
      for (const v of [...got.top, ...got.foot]) assert.ok(Math.abs(v) < 0.9, `${map}: out of view: ${JSON.stringify(got)}`)
      assert.ok(got.top[1] < 0.78, `${map}: the smoke comes out behind the bar at the top: ${got.top[1]}`) // (its foot is at 0.82 in this window)
      assert.ok(got.sharp > 0.95, `${map}: in the blur: ${got.sharp}`)
      assert.ok(got.dry > 0.03, `${map}: ${got.dry} m over the highest water`)
      assert.equal(got.rocks, 0, `${map}: on the rocks`)
      if (map !== 'volcano') continue
      assert.ok(got.magma > 0.25, `${map}: ${got.magma} m from the magma`)
      assert.ok(got.cracks > 0, `${map}: ${got.cracks} m from a crack`)
    }
  })

  test('with its piles, in view, clear of the controls and within the mouse\'s reach, in windows large and small', async () => {
    try {
      for (const map of ALL) {
        await run((map) => afresh(map), map)
        for (const [w, h] of [[663, 576], [900, 700], [1280, 720], [1920, 1080]]) {
          await page.setViewport({ width: w, height: h })
          // (the card: folded in a small window, as it is there at the start)
          await run((small) => { const c = document.querySelector('.haymaking'); if (c.classList.contains('shut') !== small) c.querySelector('.sum').click() }, w < 700)
          // (the view takes up the new size with the next frame it draws, which a busy computer does late)
          await page.waitForFunction(() => Math.abs(__paint.camera().aspect / (innerWidth / innerHeight) - 1) < 1e-3 && __paint.renderer.domElement.clientWidth === innerWidth)
          const hidden = await run(() => {
            const g = __paint, { x, y, z } = g.furnace.at, m = g.furnace.mouth
            const spots = { foot: [x, y + 0.1, z], 'left side': [x - 0.35, y + 0.5, z], 'right side': [x + 0.35, y + 0.5, z], chimney: [m.x, m.y, m.z] }
            g.furnace.piles.forEach((p, i) => { spots[i ? 'drying grass' : 'haystack'] = [p.x, g.ground(p.x, p.z) + 0.2, p.z] })
            const controls = ['.tools', '.world', '.panel', '.haymaking', '.stats'].map((q) => [q, document.querySelector(q).getBoundingClientRect()])
            return Object.entries(spots).flatMap(([name, at]) => {
              const p = m.clone().set(...at).project(g.camera()), px = (p.x * 0.5 + 0.5) * innerWidth, py = (0.5 - p.y * 0.5) * innerHeight
              if (Math.max(Math.abs(p.x), Math.abs(p.y)) > 1) return [name + ' out of view']
              const over = controls.find(([, b]) => px > b.left && px < b.right && py > b.top && py < b.bottom)
              if (over) return [name + ' behind ' + over[0]]
              // (nor may a part of the controls that isn't seen lie over it and take the clicks)
              const top = document.elementFromPoint(px, py)
              return top === g.renderer.domElement ? [] : [`${name} under ${top.tagName}.${top.className}`]
            })
          })
          assert.deepEqual(hidden, [], `${map}, ${w} x ${h}`)
        }
      }
    } finally {
      await page.setViewport({ width: 1280, height: 720 })
      await run(() => { const c = document.querySelector('.haymaking'); if (c.classList.contains('shut')) c.querySelector('.sum').click() })
    }
  })

  test('nothing is gathered where it stands', async () => {
    const got = await run(() => {
      afresh()
      const { x, z } = __paint.furnace.at
      __paint.mow([[x - 1, z], [x + 1, z]])
      return waiting().all
    })
    near(got, 10 * (area(2) - Math.PI * 0.46 ** 2), 0.12, 'gathered round it')
  })

  test('no tuft burns under it, nor under its piles', async () => {
    const got = await run(() => {
      afresh('volcano')
      const g = __paint, spots = [g.furnace.at, ...g.furnace.piles]
      for (const { x, z } of spots) g.sow('fescue', [[x, z]], 0.9)
      g.state.now += 90
      const burning = () => spots.map(({ x, z }) => { const n = g.fires.light(x, z, 0.3).spots.filter((s) => s.full).length; g.fires.clear(); return n })
      g.hay.step(1e6, 1)
      g.hay.burn()
      g.hay.step(1e6, 1)
      g.step(40, 0.1)
      const bare = burning()
      g.hay.gather('fescue', 600)
      g.hay.step(1e6, 1)
      g.hay.gather('fescue', 600)
      g.step(40, 0.1)
      return { bare, covered: burning() }
    })
    assert.ok(got.bare[1] > 5 && got.bare[2] > 5, `where its piles would lie, with none there: ${got.bare}`)
    assert.equal(got.bare[0], 0, 'under the furnace')
    assert.deepEqual(got.covered, [0, 0, 0])
  })

  test('the ground under it stays as it is: sand is sand there and ash is ash, not the foot of a rock', async () => {
    for (const map of ['desert', 'volcano']) {
      const [bare, under] = await run((map) => {
        afresh(map)
        const g = __paint, gl = g.renderer.getContext(), { uSolid, uSolidH } = g.U, px = new Uint8Array(4 * 25)
        // open ground, in the sharp part of the picture
        let at
        for (let z = -3; z < 3 && !at; z += 0.2) for (let x = -2; x < 3; x += 0.2) if ([[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([a, b]) => F.vegAt(x + a, z + b) < 0.05 && !(map === 'volcano' && F.lavaEdge(x + a, z + b) < 0.4) && !g.rocks.topAt(x + a, z + b, { y: 0 })) && Math.hypot(x - g.furnace.at.x, z - g.furnace.at.z) > 1.4) { at = [x, z]; break }
        const look = () => {
          const p = g.furnace.mouth.clone().set(at[0], g.ground(...at), at[1]).project(g.camera())
          g.frameAt(g.state.time)
          gl.readPixels(Math.round((p.x * 0.5 + 0.5) * gl.drawingBufferWidth) - 2, Math.round((p.y * 0.5 + 0.5) * gl.drawingBufferHeight) - 2, 5, 5, gl.RGBA, gl.UNSIGNED_BYTE, px)
          let s = 0
          for (let i = 0; i < px.length; i++) if (i % 4 < 3) s += px[i]
          return s / 75
        }
        const bare = look(), was = [uSolid.value.map((v) => v.y), uSolidH.value.y]
        // (a pile with no height yet, a little to the side away from the sun: it throws no shadow here)
        const s = g.U.uSunDir.value, l = Math.hypot(s.x, s.z) / 0.15
        uSolid.value[0].y = at[0] - s.x / l; uSolid.value[1].y = at[1] - s.z / l; uSolid.value[2].y = 0.4; uSolidH.value.y = 0
        const under = look()
        uSolid.value.forEach((v, i) => (v.y = was[0][i])); uSolidH.value.y = was[1]
        return [bare, under]
      }, map)
      near(under, bare, 0.03, `${map}: how light the ground is`)
    }
  })

  test('its piles: the wet grass lies in one and the hay in the other, by how much there is, and what is burnt is gone', async () => {
    const got = await run(() => {
      const g = __paint, out = {}, look = (k) => { g.step(40, 0.1); out[k] = g.furnace.piles.map((p) => p.r) }
      afresh()
      g.P.tod.hour = 1 // (so nothing dries by itself)
      g.sync()
      look('none')
      g.mow([[0, 0.5], [2, 0.5]])
      look('some')
      for (const z of [-0.5, 1.5, 2.5]) g.mow([[-2, z], [3, z]])
      look('more')
      g.hay.step(1e6, 1)
      look('dried')
      g.hay.burn()
      look('burnt')
      return out
    })
    assert.deepEqual(got.none, [0, 0])
    assert.ok(got.some[1] > 0.1 && got.some[0] === 0, `some grass: ${got.some}`)
    assert.ok(got.more[1] > got.some[1] * 1.2 && got.more[1] < 1, `more grass: ${got.more}`)
    assert.ok(got.dried[0] > 0.2 && got.dried[1] === 0, `dried: ${got.dried}`)
    assert.deepEqual(got.burnt, [0, 0])
  })

  test('they grow and go with the wind paused too, as the grass goes on drying', async () => {
    const got = await run(() => {
      const g = __paint, out = []
      afresh()
      g.state.paused = true
      g.hay.gather('fescue', 200)
      g.step(40, 0.1)
      out.push(g.furnace.piles[1].r)
      g.hay.step(1e6, 1)
      g.step(40, 0.1)
      out.push(g.furnace.piles[1].r)
      g.state.paused = false
      return out
    })
    assert.ok(got[0] > 0.3 && got[1] === 0, JSON.stringify(got))
  })

  test('it shades the ground on the side away from the sun, morning and evening, on every map', async () => {
    await run(() => { afresh(); __paint.step(40, 0.1) }) // (without its piles, which throw shadows of their own)
    for (const map of ALL) for (const hour of [9, 16]) {
      const [sunny, shaded] = await run((map, hour) => {
        const g = __paint
        if (g.world.map !== map) afresh(map)
        g.P.tod.hour = hour
        g.sync()
        g.step(1)
        const f = g.furnace, s = g.U.uSunDir.value, l = Math.hypot(s.x, s.z), W = g.U.uDynRect.value, rt = g.fields.dynRT, buf = new Uint16Array(4)
        // the light there, beside the light that would be there without the furnace
        const lit = (d) => {
          const px = (v, a, b) => Math.floor(((v - a) / b) * rt.width)
          g.renderer.readRenderTargetPixels(rt, px(f.at.x + (s.x / l) * d, W.x, W.z), px(f.at.z + (s.z / l) * d, W.y, W.w), 1, 1, buf)
          const half = (h) => { const e = (h >> 10) & 31, m = h & 1023; return e ? 2 ** (e - 15) * (1 + m / 1024) : (m / 1024) * 2 ** -14 }
          return half(buf[1]) / Math.max(half(buf[3]), 1e-3)
        }
        return [lit(1), lit(-0.8)]
      }, map, hour)
      assert.ok(sunny > 0.95, `${map} at ${hour}: the sunny side has ${sunny} of its light`)
      assert.ok(shaded < 0.5, `${map} at ${hour}: the far side has ${shaded}`)
    }
  })
})

describe('by night', () => {
  test('its fire lights the ground before it, on every map', async () => {
    for (const map of ALL) {
      const lit = await run((map) => {
        afresh(map)
        const g = __paint, gl = g.renderer.getContext(), px = new Uint8Array(4)
        g.P.tod.hour = 1
        g.sync()
        g.hay.gather('fescue', 60)
        g.hay.step(1e6, 1)
        g.hay.burn()
        g.step(15, 0.1)
        const f = g.furnace.at, w = g.U.uFireAt.value.w, spots = []
        for (const d of [0.6, 0.75, 0.9]) for (const s of [-0.25, 0, 0.25]) spots.push([f.x + Math.sin(f.yaw) * d + Math.cos(f.yaw) * s, f.z + Math.cos(f.yaw) * d - Math.sin(f.yaw) * s])
        // how red the picture is there, with the fire's light and without
        const look = (k) => {
          g.U.uFireAt.value.w = k
          g.frameAt(g.state.time)
          return spots.map(([x, z]) => {
            const p = g.furnace.mouth.clone().set(x, g.ground(x, z), z).project(g.camera())
            gl.readPixels(Math.round((p.x * 0.5 + 0.5) * gl.drawingBufferWidth), Math.round((p.y * 0.5 + 0.5) * gl.drawingBufferHeight), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
            return px[0]
          })
        }
        const dark = look(0), by = look(w)
        return by.map((v, i) => v - dark[i])
      }, map)
      assert.ok(lit.reduce((s, v) => s + v, 0) / lit.length > 12, `${map}: redder by ${lit} (of 255)`)
    }
  })

  // so much grass and hay that both piles are large
  const fill = () => run(() => {
    __paint.hay.gather('fescue', 500)
    __paint.hay.step(1e6, 1)
    __paint.hay.gather('fescue', 500)
    __paint.step(40, 0.1)
  })

  test('it takes the magma\'s light, and so do its hay and its grass', async () => {
    await run(() => { afresh('volcano'); __paint.P.tod.hour = 1; __paint.sync() })
    await fill()
    const got = await run(() => {
      const g = __paint, glow = g.P.volcano.glow, set = (k) => { g.P.volcano.glow = k; g.apply(g.P); g.sync(); g.step(1) }
      const warm = (k) => { set(k); return Object.entries(shows()).map(([name, [r, , b]]) => [name, r / b]) }
      const dark = Object.fromEntries(warm(0)), lit = warm(1)
      set(glow)
      return lit.map(([name, v]) => [name, v / dark[name]])
    })
    for (const [name, k] of got) assert.ok(k > 1.15, `the ${name} is ${k} times as warm: ${JSON.stringify(got)}`)
  })

  test('and the fireflies\'', async () => {
    await run(() => { afresh(); __paint.P.tod.hour = 22; __paint.sync() })
    await fill()
    const got = await run(() => {
      const g = __paint
      // one of them alight before each
      g.fireflies.flies.slice(0, 3).forEach((f, i) => { const { x, z } = [g.furnace.at, ...g.furnace.piles][i]; Object.assign(f, { x, z: z + 0.6, y: 0.7, lit: 0.2, sits: false, dim: 1, shy: 0 }) })
      g.step(1, 0.01)
      const as = g.P.fireflyLight, light = (v) => { g.P.fireflyLight = v; return Object.entries(shows()).map(([name, [, green]]) => [name, green]) }
      const dark = Object.fromEntries(light(0)), lit = light(as)
      return lit.map(([name, v]) => [name, v / dark[name]])
    })
    for (const [name, k] of got) assert.ok(k > 1.03, `the ${name} is ${k} times as light: ${JSON.stringify(got)}`)
  })
})

test('what is cut flies over to the heap, and has landed two seconds later', async () => {
  const got = await run(() => {
    const g = __paint, gl = g.renderer.getContext(), px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4)
    // how many pixels of the frame the flying grass takes
    const seen = () => {
      const look = () => { g.frameAt(g.state.time); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.slice() }
      const a = look()
      g.furnace.wisps.layers.disable(0)
      const b = look()
      g.furnace.wisps.layers.enable(0)
      let n = 0
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) > 24) n++
      return n
    }
    afresh()
    const before = seen()
    g.mow([[0, 0.5], [2, 0.5]])
    g.step(5, 0.1)
    const flying = seen()
    g.step(15, 0.1)
    return { before, flying, after: seen() }
  })
  assert.ok(got.before < 5 && got.after < 5, JSON.stringify(got))
  assert.ok(got.flying > 150, JSON.stringify(got))
})

test('and does not come along to another map', async () => {
  const flying = await run(() => {
    const g = __paint, out = []
    afresh()
    g.mow([[0, 0.5], [2, 0.5]])
    g.step(2, 0.1)
    out.push(g.furnace.wisps.visible)
    g.setMap('stream')
    g.step(1, 0.1)
    out.push(g.furnace.wisps.visible)
    return out
  })
  assert.deepEqual(flying, [true, false])
})

describe('the mouse on the furnace', () => {
  // where it is on the screen, and one still thing to press: what is mown or burnt since
  const aim = () => run(() => {
    afresh()
    const g = __paint
    g.mow([[0, 0.5], [2, 0.5]])
    g.hay.step(1e6, 1)
    g.step(1)
    const p = g.furnace.mouth.clone().setY(g.furnace.at.y + 0.55).project(g.camera())
    return [(p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight]
  })
  const now = () => run(() => ({ hay: __paint.hay.stock().length, grass: waiting().all, fire: __paint.hay.fire() }))

  test('a click on it burns the hay, and mows nothing', async () => {
    const [x, y] = await aim()
    await page.mouse.move(x, y)
    await page.mouse.down()
    assert.deepEqual(await now(), { hay: 1, grass: 0, fire: 0 }, 'pressed')
    await page.mouse.up()
    assert.deepEqual(await now(), { hay: 0, grass: 0, fire: 1 }, 'let go')
  })

  test('a drag that starts on it neither mows nor burns', async () => {
    const [x, y] = await aim()
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 160, y + 120, { steps: 6 })
    await page.mouse.up()
    assert.deepEqual(await now(), { hay: 1, grass: 0, fire: 0 })
  })

  test('a drag that starts beside it mows', async () => {
    const [x, y] = await aim()
    await page.mouse.move(x + 260, y + 160)
    await page.mouse.down()
    await page.mouse.move(x + 380, y + 160, { steps: 6 })
    await page.mouse.up()
    const got = await now()
    assert.ok(got.grass > 1 && got.hay === 1 && got.fire === 0, JSON.stringify(got))
  })
})

describe('its smoke', () => {
  // how much the air over the chimney differs from the same moment without a fire (0 .. 1, the mean of its pixels)
  const smoke = (map, weather) => run((map, weather) => {
    const g = __paint, gl = g.renderer.getContext()
    afresh(map)
    if (weather) g.weather(weather, true)
    g.step(1)
    const look = () => {
      const p = g.furnace.mouth.clone().project(g.camera()), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
      const w = Math.round(H * 0.08), px = new Uint8Array(w * w * 4)
      g.frameAt(g.state.time)
      gl.readPixels(Math.round((p.x * 0.5 + 0.5) * W - w / 2), Math.round((p.y * 0.5 + 0.5) * H + H * 0.01), w, w, gl.RGBA, gl.UNSIGNED_BYTE, px)
      return px
    }
    const differ = () => {
      // (the same frame with the smoke hidden: the grass behind it moves)
      const a = look()
      g.furnace.fumes.forEach((m) => m.layers.disable(0))
      const b = look()
      g.furnace.fumes.forEach((m) => m.layers.enable(0))
      let d = 0
      for (let i = 0; i < a.length; i++) if (i % 4 < 3) d += Math.abs(a[i] - b[i])
      return d / (a.length * 0.75) / 255
    }
    const out = { before: differ() }
    g.mow([[0, 0.5], [2, 0.5]])
    if (waiting().all < 1) g.hay.gather('fescue', 30) // (sand, or water)
    g.hay.step(1e6, 1)
    g.hay.burn()
    g.step(50, 0.05)
    out.burning = differ()
    g.step(12, 1)
    out.after = differ()
    return out
  }, map, weather)

  for (const [map, weather] of [['meadow'], ['meadow', 'rain'], ['stream'], ['marsh'], ['desert'], ['snow'], ['volcano']]) {
    test(`rises while it burns and is gone after: ${map}${weather ? ', in the rain' : ''}`, async () => {
      const got = await smoke(map, weather)
      // (a frame drawn twice may differ by a pixel's last digit)
      assert.ok(got.before < 1e-4, `before: ${got.before}`)
      assert.ok(got.burning > 0.01, `burning: ${got.burning}`)
      assert.ok(got.after < 1e-4, `after: ${got.after}`)
    })
  }
})

describe('the card', () => {
  const text = (q) => page.$eval(q, (e) => e.innerText.replace(/\s+/g, ' ').trim())
  const box = (q) => page.$eval(q, (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom } })
  // the card, once it has caught up with the game
  const soon = (q, want) => page.waitForFunction((q, want) => new RegExp(want).test(document.querySelector(q)?.innerText.replace(/\s+/g, ' ') ?? ''), { timeout: 3000 }, q, want).catch(async () => assert.fail(`${q}: "${await text(q).catch(() => 'not there')}", expected ${want}`))
  // 300 Fescue hay and 20 Stormgrass hay, and 120 Fescue still to dry; at noon
  const stock = (more = '') => run((more) => {
    afresh()
    __paint.hay.gather('fescue', 300)
    __paint.hay.gather('stormgrass', 20)
    __paint.hay.step(1e6, 1)
    __paint.hay.gather('fescue', 120)
    if (more) new Function(more)()
  }, more)
  const all = () => run(() => ({ grass: Math.round(waiting().all), hay: Object.fromEntries(__paint.hay.stock().map((h) => [h.key, Math.round(h.amount)])), fire: __paint.hay.fire() }))

  test('tells how much grass there is and when it is dry, how much hay and what that would give, and the energy', async () => {
    await stock()
    const had = await run(() => Math.round(__paint.hay.energy).toLocaleString('en-US'))
    await soon('.haymaking .sum', `Energy ${had}\\b`)
    await soon('.haymaking .grass', 'Grass 120 Dry in (4[2-9]|5\\d) s Dry over hay 30 hay')
    await soon('.haymaking .hay', 'Hay 320 Stormgrass 20 720 Fescue 300 600 Burn all 1,320')
  })

  test('tells what keeps the grass from drying', async () => {
    await stock('__paint.P.tod.hour = 1; __paint.sync()')
    await soon('.haymaking .grass p', 'sun')
    await stock("__paint.weather('downpour', true)")
    await soon('.haymaking .grass p', 'rain')
    await run(() => { afresh('snow'); __paint.hay.gather('fescue', 50); __paint.weather('blizzard', true) })
    await soon('.haymaking .grass p', 'snow')
  })

  test('its buttons dry the grass over hay, burn one species and burn it all; with nothing to do they rest', async () => {
    await stock()
    await soon('.haymaking .hay', 'Hay 320')
    await page.click('.haymaking [data-act=dry]')
    assert.deepEqual(await all(), { grass: 120, hay: { stormgrass: 20, fescue: 270 }, fire: 1 })
    await soon('.haymaking .grass p', 'fire')
    assert.ok(await page.$eval('.haymaking [data-act=dry]', (b) => b.disabled), 'it is all over the fire')
    await run(() => __paint.hay.step(5, 0))
    await soon('.haymaking .hay', 'Fescue 390')
    await page.click('.haymaking [data-burn=stormgrass]')
    assert.deepEqual(await all(), { grass: 0, hay: { fescue: 390 }, fire: 1 })
    await soon('.haymaking .hay', 'Hay 390')
    await page.click('.haymaking [data-act=burn]')
    assert.deepEqual((await all()).hay, {})
    await soon('.haymaking .hay', 'Hay 0')
    assert.deepEqual(await page.$$eval('.haymaking [data-act]', (bs) => bs.map((b) => b.disabled)), [true, true])
  })

  test('G dries over hay, B burns it all', async () => {
    await stock()
    await page.keyboard.press('g')
    assert.deepEqual((await all()).hay, { stormgrass: 20, fescue: 270 })
    await page.keyboard.press('b')
    assert.deepEqual((await all()).hay, {})
  })

  test('but not with Ctrl, Alt or the command key: those are the browser\'s', async () => {
    await stock()
    const had = await all()
    for (const held of ['Control', 'Alt', 'Meta']) for (const key of ['g', 'b']) {
      await page.keyboard.down(held)
      await page.keyboard.press(key)
      await page.keyboard.up(held)
    }
    assert.deepEqual(await all(), had)
  })

  test('folds down to the energy, and opens again', async () => {
    await stock()
    await page.click('.haymaking .sum')
    assert.equal(await page.$eval('.haymaking .hay', (e) => e.getClientRects().length), 0)
    assert.match(await text('.haymaking .sum'), /Energy/)
    await page.click('.haymaking .sum')
    await soon('.haymaking .hay', 'Hay 320')
  })

  test('keeps clear of all that is on the screen beside it, in wide, narrow and low windows', async () => {
    await stock()
    try {
      for (const [w, h] of [[1920, 1080], [1280, 720], [1100, 640], [900, 700], [420, 800]]) for (const notes of [false, true]) {
        await page.setViewport({ width: w, height: h })
        await run((notes) => {
          if (document.querySelector('.panel').classList.contains('open') !== notes) document.querySelector('.panel .head').click()
          document.querySelector('.banner').classList.add('on')
        }, notes)
        await new Promise((r) => setTimeout(r, 900))
        if (await page.$eval('.haymaking', (e) => !e.getClientRects().length)) { assert.ok(notes && w < 700, `${w} x ${h}: it is gone`); continue }
        const a = await box('.haymaking')
        assert.ok(a.l >= 0 && a.t >= 0 && a.r <= w && a.b <= h, `${w} x ${h}${notes ? ' with the notes' : ''}: out of the window: ${JSON.stringify(a)}`)
        for (const q of ['.panel', '.world', '.tools', '.stats', '.banner .face']) {
          const b = await box(q)
          assert.ok(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, `${w} x ${h}${notes ? ' with the notes' : ''}: over ${q}: ${JSON.stringify([a, b])}`)
        }
      }
    } finally {
      await page.setViewport({ width: 1280, height: 720 })
      await run(() => { if (document.querySelector('.panel').classList.contains('open')) document.querySelector('.panel .head').click(); document.querySelector('.banner').classList.remove('on') })
    }
  })

  test('the list of what to sow names each species\' rarity, and what its hay gives', async () => {
    const got = await page.$$eval('.seeds button', (bs) => Object.fromEntries(bs.map((b) => [b.dataset.sp, [b.textContent, b.title]])))
    assert.match(got.fescue[0], /common/)
    assert.match(got.stormgrass[0], /epic/)
    assert.match(got.stormgrass[1], /36 energy/)
  })
})

test('no shader had a problem', () => assert.deepEqual(problems, []))
