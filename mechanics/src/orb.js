// The planets of the main menu: each a ball in a thick ring, with its own mark from the Navigation window (draw.js: LOOKS) all over it, lit from one side, and a few things that
// stand along its equator (town.js). They are seen from over a pole, or nearly so. So they turn like wheels, and all that stands on them is seen from the side, round their edges.
import { PLANETS } from './data.js'
import { LOOKS, DIM } from './draw.js'
import { INK } from './glyphs.js'
import { build } from './town.js'

const TAU = 2 * Math.PI

// where the marks are: one on each pole, and rows between them, as many in each as fit, so that all have as much room (wide: an angle)
export function spread(wide) {
  const rows = Math.round(Math.PI / wide)
  return Array.from({ length: rows + 1 }, (_, row) => {
    const lat = (row / rows - 0.5) * Math.PI, n = Math.max(1, Math.round((TAU * Math.cos(lat)) / wide))
    return Array.from({ length: n }, (_, i) => ({ s: Math.sin(lat), c: Math.cos(lat), lon: (TAU * (i + (row % 2) / 2)) / n }))
  }).flat()
}

// planet p. wide: how much room each mark has, an angle, and fill: the share of that which it takes; turns: how fast it turns, an angle a second; tilt: its axis to the one who looks,
// and roll: that on the screen; ring: how thick it is, for a ball of 1; light: another ball of its size, so far across and down from it, covers what is lit, or if the light is
// behind it, what is not; town: [what, its longitude] of all that stands on it; tall: how high a silo there is, for a ball of 1
export function createOrb(p, { wide, fill, turns, tilt, roll = 0, ring, light, behind = false, town, tall }) {
  const mark = new Path2D(LOOKS[PLANETS[p].key]), all = spread(wide).filter(({ c, lon }) => town.every(([, at]) => c * Math.cos(lon - at) < Math.cos(0.45 * wide + 0.6 * tall))) // (none under a building)
  const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll), rolled = (a, b) => [a * cr - b * sr, a * sr + b * cr]
  // x, y, r: its middle and how large it is, in pixels; high: as tall, if another; t: s; ship: what is in its docking ports, as a picture
  return function draw(q, { x, y, r, high = tall }, t, ship) {
    // how a place on it lies: along its row, toward the pole, and upright, each as it is on the screen, and how far that comes toward the one who looks
    const lie = ({ s, c, lon }) => { const sin = Math.sin(lon - t * turns), cos = Math.cos(lon - t * turns); return { east: rolled(cos, sin * ct), north: rolled(-s * sin, s * cos * ct + c * st), up: rolled(c * sin, s * st - c * cos * ct), near: c * cos * st + s * ct } }
    const ball = () => { q.beginPath(); q.arc(x, y, r, 0, TAU) }
    // what stands on it: what is over its edge comes before the ball, and the rest after. Bots go a little way to and fro
    const rim = r * (1 + ring / 2), stand = (front) => town.forEach(([kind, at], i) => {
      const bot = kind === 'bot', way = 0.3 * t + i, { east, up, near } = lie({ s: 0, c: 1, lon: at + (bot ? 1.2 * high * Math.sin(way) : 0) })
      if (near > 0 === front) build(q, kind, { x: x + rim * up[0], y: y + rim * up[1], up, flat: Math.abs(near), east, k: r * high, back: bot && Math.cos(way) < 0 }, ship)
    })
    stand(false)
    ball()
    q.fillStyle = DIM
    q.fill()
    Object.assign(q, { strokeStyle: INK, lineWidth: 1.9, lineCap: 'round', lineJoin: 'round' })
    const k = (r * wide * fill) / 14 // (a mark is 14 wide)
    for (const o of all) {
      const { east, north, up, near } = lie(o)
      if (near < 0) continue // (on the far side)
      q.setTransform(k * east[0], k * east[1], k * north[0], k * north[1], x + r * up[0], y + r * up[1]) // (flat on the ball)
      q.stroke(mark)
    }
    q.setTransform(1, 0, 0, 1, 0, 0)
    q.save()
    ball()
    q.clip()
    q.beginPath()
    if (!behind) q.rect(x - r, y - r, 2 * r, 2 * r)
    q.arc(x + light[0] * r, y + light[1] * r, r, 0, TAU)
    q.fillStyle = 'rgb(34 34 34 / 0.62)'
    q.fill('evenodd')
    q.restore()
    ball()
    q.strokeStyle = INK
    q.lineWidth = r * ring
    q.stroke()
    stand(true)
  }
}
