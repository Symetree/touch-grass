// How mowing and sowing bots find their way over a field. Each drives to where there is most for it to do on the way, in smooth curves, and does all
// that it passes over. While there is nothing to do it stands still.
import { GRID } from './data.js'

const { w: W, h: H } = GRID, TURN = 2 * Math.PI
const EDGE = 1.5 // cells: how close it gets to the edge
const BEND = 1.4 // cells: how wide its curves are, which is less than it reaches, so that it never circles around a cell
const STEP = 0.5 // cells: how far it goes between one look at the ground and the next
const RAYS = Array.from({ length: 16 }, (_, k) => [Math.cos((k * TURN) / 16), Math.sin((k * TURN) / 16)]), FAR = 16 // the ways it looks along, and for how many cells
const PLENTY = 0.5 // with so many cells to do for each cell of the way it goes along one of those. With less it looks for a better place anywhere
const APART = 4, SHARED = 0.3 // cells between the places that two of them go to, and what one is worth that is closer to another's

// x, y: where it is, in cells; a: where it is heading; to: where it is going, [x, y, and the cell there if it is only for that], or null
export const bot = (x, y, a = 0) => ({ x, y, a, to: null })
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

// all bots of a kind go on, each for so many cells. visit: does what there is to do in a cell, if it can
export function roam(bots, far, reach, todo, visit) {
  for (const b of bots) for (let left = far; left > 1e-9;) {
    if (!b.to || Math.hypot(b.to[0] - b.x, b.to[1] - b.y) < 1 || (b.to.length > 2 && !todo[b.to[2]])) b.to = aim(b, bots, todo)
    if (!b.to) break
    const d = Math.min(left, STEP), way = Math.hypot(b.to[0] - b.x, b.to[1] - b.y), most = d / Math.min(BEND, way / 2)
    b.a = turn(b.a + Math.max(-most, Math.min(most, turn(Math.atan2(b.to[1] - b.y, b.to[0] - b.x) - b.a))))
    b.x = inside(b.x + d * Math.cos(b.a), W)
    b.y = inside(b.y + d * Math.sin(b.a), H)
    left -= d
    for (let y = Math.max(0, Math.floor(b.y - reach)); y <= Math.min(H - 1, b.y + reach); y++) for (let x = Math.max(0, Math.floor(b.x - reach)); x <= Math.min(W - 1, b.x + reach); x++) {
      const i = y * W + x
      if (todo[i] && (x + 0.5 - b.x) ** 2 + (y + 0.5 - b.y) ** 2 <= reach * reach) { todo[i] = 0; visit(i) }
    }
  }
}
