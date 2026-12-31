// The planets of the main menu: their marks are spread over the whole ball, and never run into each other, and all that stands on them has a place on the screen.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createOrb, spread } from '../src/orb.js'

test('marks have about as much room everywhere on the ball, also at its poles', () => {
  for (const wide of [0.126, 0.36, 0.5]) {
    const all = spread(wide).map(({ s, c, lon }) => [c * Math.cos(lon), c * Math.sin(lon), s])
    assert.ok(Math.abs(all.length / ((4 * Math.PI) / wide ** 2) - 1) < 0.1, `${all.length} of ${wide}`)
    for (const a of all) {
      const near = Math.min(...all.filter((b) => b !== a).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))
      assert.ok(near > 0.7 * wide && near < 1.2 * wide, `${near / wide} of ${wide}`)
    }
  }
})
test('all that stands on a planet is drawn at its edge, wherever that has turned: before the ball where it is over the edge, and after it where it is not', () => {
  globalThis.Path2D = class {}
  const kinds = ['silos', 'port', 'dome', 'array', 'bot'], r = 100, tall = 0.2
  let calls = []
  const q = new Proxy({}, {
    get: (o, k) => o[k] ?? ((...a) => { assert.ok(a.every((v) => typeof v !== 'number' || Number.isFinite(v)), `${k}(${a})`); calls.push([k, a]) }),
    set: (o, k, v) => { assert.ok(!Number.isNaN(v), k); o[k] = v; return true },
  })
  for (const tilt of [0, 0.4]) {
    const draw = createOrb(1, { wide: 0.5, fill: 0.5, turns: 0.05, tilt, ring: 0, light: [0, 0], town: kinds.map((kind, i) => [kind, i]), tall })
    for (let t = 0; t < 130; t += 5) {
      calls = []
      draw(q, { x: 0, y: 0, r }, t, null)
      const ball = calls.findIndex(([k, a]) => k === 'arc' && a[2] === r), last = calls.findLastIndex(([k, a]) => k === 'arc' && a[2] === r)
      const at = (some) => some.filter(([k, a]) => k === 'setTransform' && (a[4] || a[5])).map(([, a]) => [a[4] / r, a[5] / r])
      const over = at(calls.slice(0, ball)), front = at(calls.slice(last))
      assert.equal(over.length + front.length, 7) // (two silos, and two panels)
      for (const [x, y] of [...over, ...front]) assert.ok(Math.hypot(x, y) > 0.85 && Math.hypot(x, y) < 1.05, `${x}, ${y}`)
      if (!tilt) assert.equal(front.length, 0)
      else assert.ok(front.every(([, y]) => y < 0.1) && over.every(([, y]) => y > -0.1)) // (its upper side is the nearer one)
    }
  }
})
