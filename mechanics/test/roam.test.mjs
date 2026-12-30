import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bot, roam } from '../src/roam.js'
import { GRID, RULES } from '../src/data.js'

const N = GRID.w * GRID.h, SPEED = RULES.bot, turn = (a) => Math.abs(a - 2 * Math.PI * Math.round(a / (2 * Math.PI)))
// numbers that look random, but are the same each time
const dice = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
const field = (has = () => true) => Uint8Array.from({ length: N }, (_, i) => +has((i % GRID.w) + 0.5, Math.floor(i / GRID.w) + 0.5))
const spread = (n) => Array.from({ length: n }, (_, i) => bot(((i + 0.5) * GRID.w) / n, GRID.h / 2, i))
const left = (todo) => todo.reduce((n, v) => n + v, 0)
// lets them go on for a tenth of a second. Their batteries last for ever, unless there is something they use
const go = (bots, todo, { visit = () => {}, use = 0, draw = () => 1 } = {}) => roam(bots, 0.1, { speed: SPEED, way: 2, use, reach: RULES.reach, todo, n: left(todo), visit, draw })
// lets them drive until all but some of it is done, and returns the seconds that took. each: what to do after every step
const drive = (bots, todo, until = 0, each = () => {}, most = 3000) => { for (let t = 0; t < most; t += 0.1) { if (left(todo) <= until) return t; go(bots, todo); each() } return Infinity }

test('mowing and sowing bots do all there is to do, several of them nearly as many times faster', () => {
  const times = [1, 2, 4].map((n) => drive(spread(n), field(), 0.02 * N)), best = N / (2 * RULES.reach * SPEED) // (without ever crossing its own track)
  assert.ok(times[0] < 1.8 * best, `${times}, at best ${best}`)
  assert.ok(times[0] / times[1] > 1.7 && times[0] / times[2] > 3, `${times}`)
  assert.ok(drive(spread(2), field()) < 1.5 * times[1] + 60) // the last cells too
})

test('they drive in smooth curves and every way, not up and down in rows, and stay on the field', () => {
  const bots = spread(3), was = bots.map((b) => ({ ...b })), ways = Array(8).fill(0)
  let turned = 0, driven = 0
  drive(bots, field(), 0.1 * N, () => bots.forEach((b, i) => {
    const d = Math.hypot(b.x - was[i].x, b.y - was[i].y), a = turn(b.a - was[i].a)
    assert.ok(d < SPEED * 0.1 + 1e-9 && a < 2.1 * SPEED * 0.1, `${d} cells, ${a}`) // (no leaps, and no turns on the spot)
    assert.ok(b.x >= 1 && b.x <= GRID.w - 1 && b.y >= 1 && b.y <= GRID.h - 1)
    ways[((Math.round((b.a * 4) / Math.PI) % 8) + 8) % 8] += d
    turned += a; driven += d
    Object.assign(was[i], { x: b.x, y: b.y, a: b.a })
  }))
  assert.ok(turned / driven < 0.35, `${turned / driven}`) // (a circle six cells wide)
  assert.ok(ways.every((d) => d > 0.04 * driven), `${ways.map((d) => (d / driven).toFixed(2))}`)
})

test('they go straight to where there is something to do, wherever that is, and never circle around it', () => {
  const roll = dice(7)
  for (let n = 0; n < 400; n++) {
    const x = Math.floor(roll() * GRID.w), y = Math.floor(roll() * GRID.h), b = bot(2 + roll() * (GRID.w - 4), 2 + roll() * (GRID.h - 4), roll() * 6.28), way = Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y), from = { ...b }
    const time = drive([b], field((u, v) => Math.floor(u) === x && Math.floor(v) === y), 0, undefined, 60)
    assert.ok(time * SPEED < way + 5, `${way} cells in ${time} s, from ${JSON.stringify(from)} to ${x}, ${y}`)
  }
})

test('they rather go to where there is a lot to do than to a cell or two close by, and two of them not to the same place', () => {
  const patch = (cx, cy) => (x, y) => Math.hypot(x - cx, y - cy) < 5, a = bot(30, 18, 0), todo = field((x, y) => patch(48, 18)(x, y) || (Math.floor(x) === 18 && Math.floor(y) === 18))
  drive([a], todo, 40)
  assert.ok(a.x > 40 && todo[18 * GRID.w + 18])
  const two = [bot(31, 18, 0), bot(33, 18, 0)], time = drive(two, field((x, y) => Math.floor(y) === 18 && (Math.floor(x) === 10 || Math.floor(x) === 54)))
  assert.ok(time * SPEED < 21 + 5, `${time} s`) // (each to one of them, at the same time)
})

test('without anything to do they drive off the field by its upper edge, without a leap, and into their pods', () => {
  const bots = spread(3), none = field(() => false)
  let t = 0
  for (; bots.some((b) => b.pod < 1); t += 0.1) {
    const was = structuredClone(bots)
    go(bots, none)
    bots.forEach((b, i) => assert.ok(Math.hypot(b.x - was[i].x, b.y - was[i].y) < SPEED * 0.1 + 1e-9))
    assert.ok(t < (GRID.h / 2 + 12) / SPEED + 2)
  }
  assert.ok(bots.every((b) => b.home && b.y < -2))
  const was = structuredClone(bots)
  go(bots, none)
  assert.deepEqual(bots, was)
})

test('they come out again where there is something for them to do, but no more of them than there is enough for', () => {
  const bots = spread(4)
  while (bots.some((b) => b.pod < 1)) go(bots, field(() => false))
  const one = field((x, y) => Math.floor(x) === 40 && Math.floor(y) === 5), out = () => bots.filter((b) => !b.home).length
  go(bots, one)
  assert.equal(out(), 1)
  assert.ok(drive(bots, one) < 2 + 12 / SPEED) // (from the road straight to where it is)
  go(bots, field()); go(bots, field())
  assert.equal(out(), 4)
  const two = field((x, y) => Math.floor(y) === 30 && (Math.floor(x) === 10 || Math.floor(x) === 54))
  for (let i = 0; i < 300 && left(two) === 2; i++) go(bots, two)
  assert.ok(out() <= 2) // (the others do not come along for a cell or two)
})

test('with little left in its battery one goes to charge, and none ever runs out on the field', () => {
  const bots = spread(6), all = field(), away = []
  let took = 0
  for (let i = 0; i < 12000; i++) {
    go(bots, all.slice(), { use: RULES.botUse, draw: (n) => { took += n; return 1 } })
    assert.ok(bots.every((b) => b.charge > 0.05 * RULES.battery))
    away.push(bots.filter((b) => b.home).length)
  }
  const mean = left(away) / away.length / 6
  assert.ok(Math.max(...away) < 6 && mean > 0.05 && mean < 0.2, `${Math.max(...away)}, ${mean}`)
  assert.ok(took > 0.7 * 6 * 1200 * RULES.botUse && took < 6 * 1200 * RULES.botUse, `${took}`)
})

test('what cannot be done now is not done, and they do not get stuck on it', () => { // (a cell for which there is no seed left, say)
  const bots = spread(1), todo = field((x) => x < 20), done = new Set()
  for (let i = 0; i < 600; i++) { const now = todo.map((v, i) => +(v && !done.has(i))); go(bots, now, { visit: (c) => { if (c % 3) done.add(c) } }) }
  assert.ok(done.size > 0.55 * 20 * GRID.h && [...done].every((c) => c % GRID.w < 20 && c % 3), `${done.size}`)
})
