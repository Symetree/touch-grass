// How mowing and sowing bots find their way over a field. Each drives to where there is most for it to do on the way, in smooth curves, and does all
// that it passes over. When there is nothing for it to do, or little left in its battery, it drives off the field by the upper edge and into its pod (pods.js).
import { GRID } from './data.js'
import { battery, tired, rest } from './pods.js'

const { w: W, h: H } = GRID, TURN = 2 * Math.PI
const EDGE = 1.5 // cells: how close it gets to the edge
const BEND = 1.4 // cells: how wide its curves are, which is less than it reaches, so that it never circles around a cell
const STEP = 0.5 // cells: how far it goes between one look at the ground and the next
const RAYS = Array.from({ length: 16 }, (_, k) => [Math.cos((k * TURN) / 16), Math.sin((k * TURN) / 16)]), FAR = 16 // the ways it looks along, and for how many cells
const PLENTY = 0.5 // with so many cells to do for each cell of the way it goes along one of those. With less it looks for a better place anywhere
const APART = 4, SHARED = 0.3 // cells between the places that two of them go to, and what one is worth that is closer to another's
const OFF = -3 // how far up a bot is out of sight, and off the field
const EACH = 12 // cells there have to be for each bot that is out already, for one more to come out of its pod

// x, y: where it is, in cells; a: where it is heading; to: where it is going, [x, y, and the cell there if it is only for that], or null
// home: whether it is on its way to its pod, or in there; pod: how far it is on the road from the field (0) to there (1)
export const bot = (x, y, a = 0) => ({ x, y, a, to: null, home: false, pod: 0, ...battery() })
const inside = (v, most) => Math.max(EDGE, Math.min(most - EDGE, v))
const turn = (a) => a - TURN * Math.round(a / TURN) // (the short way round)

// where bot b goes next. todo: 1 for each cell where there is something to do
function aim(b, bots, todo) {
  let best = null, most = 0
  const alone = (x, y) => (bots.some((o) => o !== b && o.to && Math.hypot(o.to[0] - x, o.to[1] - y) < APART) ? SHARED : 1)
  const worth = (x, y, n, way) => n / (way + 1 + BEND * Math.abs(turn(Math.atan2(y - b.y, x - b.x) - b.a)))
  for (const [dx, dy] of RAYS) {
    let n = 0, good = 0, end = null
    for (let d = 1; d <= FAR; d++) {
      const x = b.x + dx * d, y = b.y + dy * d
      if (x < EDGE || x > W - EDGE || y < EDGE || y > H - EDGE) break
      const had = n
      for (let side = -1; side <= 1; side++) n += todo[Math.floor(y + dx * side) * W + Math.floor(x - dy * side)]
      if (n === had) continue // (no better than where it was)
      const v = worth(x, y, n, d)
      if (v > good) { good = v; end = [x, y] }
    }
    if (end && (good *= alone(...end)) > most) { most = good; best = end }
  }
  if (most >= PLENTY) return best
  for (let i = todo.indexOf(1); i >= 0; i = todo.indexOf(1, i + 1)) {
    const cx = i % W, cy = (i - cx) / W, x = cx + 0.5, y = cy + 0.5, way = Math.hypot(x - b.x, y - b.y)
    if (9 / (way + 1) <= most) continue // (not even with something to do all around it)
    let n = 0
    for (let v = Math.max(0, cy - 1); v <= Math.min(H - 1, cy + 1); v++) for (let u = Math.max(0, cx - 1); u <= Math.min(W - 1, cx + 1); u++) n += todo[v * W + u]
    let v = worth(x, y, n, way)
    if (v > most && (v *= alone(x, y)) > most) { most = v; best = [x, y, i] }
  }
  return best
}

// goes d cells on, towards a point
function steer(b, [x, y], d) {
  const way = Math.hypot(x - b.x, y - b.y), most = d / Math.min(BEND, way / 2)
  b.a = turn(b.a + Math.max(-most, Math.min(most, turn(Math.atan2(y - b.y, x - b.x) - b.a))))
  b.x = inside(b.x + d * Math.cos(b.a), W)
  b.y = Math.min(H - EDGE, Math.max(b.home ? OFF : Math.min(EDGE, b.y), b.y + d * Math.sin(b.a)))
}

// all bots of a kind go on for t seconds. speed: cells a second; way: the seconds from the field to a pod; use: the energy a second that a bot takes from its battery
// todo: 1 for each cell where there is something to do; n: how many those are
// visit: does what there is to do in a cell, if it can; draw: as for rest
export function roam(bots, t, { speed, way, use, reach, todo, n, visit, draw }) {
  let out = bots.reduce((k, b) => k + !b.home, 0)
  for (const b of bots) {
    const go = (home) => { Object.assign(b, { home, to: null }); out += home ? -1 : 1 }
    for (let left = t; left > 1e-9;) {
      const low = tired(b, bots)
      if (b.home ? !low && n > EACH * out : low) go(!b.home)
      if (b.pod === 1 && b.home) { rest(b, left, draw); break }
      let time
      if (b.home ? b.y <= OFF : b.pod > 0) { // on the road. It comes back to the field wherever there is something for it to do
        const d = Math.min(b.home ? 1 - b.pod : b.pod, left / way)
        time = d * way
        b.pod += b.home ? d : -d
        if (Math.abs(b.pod - b.home) < 1e-9) b.pod = +b.home
        if (!b.pod && (b.to = aim(b, bots, todo))) Object.assign(b, { x: inside(b.to[0], W), a: Math.PI / 2 })
      } else {
        if (!b.home && (!b.to || Math.hypot(b.to[0] - b.x, b.to[1] - b.y) < 1 || (b.to.length > 2 && !todo[b.to[2]]))) {
          b.to = n < out ? null : aim(b, bots, todo) // (it leaves the last few cells to the others)
          if (!b.to) { go(true); continue }
        }
        const d = Math.min(left * speed, STEP)
        time = d / speed
        steer(b, b.home ? [b.x, OFF - 1] : b.to, d)
        for (let y = Math.max(0, Math.floor(b.y - reach)); y <= Math.min(H - 1, b.y + reach); y++) for (let x = Math.max(0, Math.floor(b.x - reach)); x <= Math.min(W - 1, b.x + reach); x++) {
          const i = y * W + x
          if (todo[i] && (x + 0.5 - b.x) ** 2 + (y + 0.5 - b.y) ** 2 <= reach * reach) { todo[i] = 0; n--; visit(i) }
        }
      }
      left -= time
      b.charge = Math.max(0, b.charge - time * use)
    }
  }
}
