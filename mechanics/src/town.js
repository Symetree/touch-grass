// What stands on the edges of the main menu's planets: a few plain solids, each upright on the ball.
import { PALE, GROUND } from './draw.js'
import { INK } from './glyphs.js'

const TAU = 2 * Math.PI

// one of them. x, y: where it stands, up: its upright as it is on the screen (as long as it is seen from the side: up to 1), flat: how much is seen of its top (0 to 1), east: along the
// edge, k: pixels to a unit, which a silo is high, back: whether a bot goes the other way. ship: a conveyor ship as a picture, facing right (menu.js)
export function build(q, kind, { x, y, up, flat, east, k, back }, ship) {
  const S = Math.hypot(...up), [ux, uy] = up.map((v) => v / S)
  // so far along the edge. From there x goes across and y away from the ground, in units
  const go = (along = 0) => q.setTransform(-uy * k, ux * k, ux * k, uy * k, x + along * east[0] * k, y + along * east[1] * k)
  const fill = (ink) => { q.fillStyle = ink; q.fill() }
  const edge = (width, ink) => { q.strokeStyle = ink; q.lineWidth = width; q.stroke() }
  // something round from one height to another, as wide there and there, with a dome on it or a flat top; other shapes, by their corners; and dots
  const tube = (r1, h1, r2, h2, dome) => { q.beginPath(); q.ellipse(0, h1 * S, r1, r1 * flat, 0, Math.PI, TAU); q.ellipse(0, h2 * S, r2, dome ? r2 : r2 * flat, 0, 0, Math.PI); q.closePath() }
  const corners = (...at) => { q.beginPath(); for (let i = 0; i < at.length; i += 2) q.lineTo(at[i], at[i + 1] * S) }
  const dot = (a, h, r) => { q.beginPath(); q.arc(a, h * S, r, 0, TAU) }
  if (kind === 'silos') for (const [along, high, full] of [[-0.24, 0.95, 0.56], [0.3, 0.62, 0.36]]) { // (the fuel in them, as in all gauges)
    go(along)
    tube(0.24, -0.1, 0.24, high - 0.24, true); edge(0.12, GROUND); fill(INK)
    tube(0.17, 0.12, 0.17, high - 0.24, true); fill(GROUND)
    tube(0.12, 0.17, 0.12, full); fill(PALE)
  }
  if (kind === 'dome') {
    go()
    tube(0.52, -0.1, 0.52, 0, true); edge(0.12, GROUND); fill(INK)
    for (const r of [0.17, 0.35]) { q.beginPath(); q.ellipse(0, 0, r, 0.52 * S, 0, 0, Math.PI); edge(0.045, GROUND) }
    q.beginPath(); q.ellipse(0, 0.24 * S, 0.47, 0.47 * flat, 0, Math.PI, TAU); edge(0.045, GROUND)
  }
  if (kind === 'port') {
    go()
    corners(-0.2, 0.78, -0.55, 0.78, -0.55, 1.1, -0.55, 0, -0.55, 0.42, -0.2, 0.42); edge(0.2, GROUND); edge(0.09, INK) // (a mast with two arms)
    dot(-0.55, 1.1, 0.08); edge(0.1, GROUND); fill(PALE)
    tube(0.68, -0.1, 0.5, 0.13); edge(0.12, GROUND); fill(INK)
    q.beginPath(); q.ellipse(0, 0.13 * S, 0.4, 0.4 * flat, 0, 0, TAU); fill(GROUND)
    q.transform(0, S, -1, 0, 0, 0.62 * S) // (nose up)
    q.drawImage(ship, -1, -0.545, 2, 1.09)
  }
  if (kind === 'array') for (const along of [-0.42, 0.42]) {
    go(along)
    corners(0, 0, 0, 0.4); edge(0.2, GROUND); edge(0.09, INK)
    corners(-0.42, 0.3, 0.22, 0.3, 0.42, 0.78, -0.22, 0.78); q.closePath(); edge(0.2, GROUND); edge(0.1, INK); fill(PALE)
    corners(0, 0.3, 0.1, 0.78); edge(0.05, INK)
    corners(-0.32, 0.54, 0.32, 0.54); edge(0.05, INK)
  }
  if (kind === 'bot') {
    go()
    if (back) q.scale(-1, 1)
    corners(-0.2, 0.3, -0.2, 0.62); edge(0.15, GROUND); edge(0.05, INK)
    dot(-0.2, 0.62, 0.06); edge(0.1, GROUND); fill(PALE)
    corners(-0.32, 0.2, -0.3, 0.42, 0.08, 0.42, 0.32, 0.2); q.closePath(); edge(0.1, GROUND); fill(INK)
    corners(-0.04, 0.32, 0.06, 0.32); edge(0.07, GROUND)
    corners(-0.29, 0.1, 0.29, 0.1); edge(0.28, GROUND); edge(0.2, INK); edge(0.05, GROUND) // (on a track: a pair of wheels looks like eyes where it hangs upside down)
  }
  q.setTransform(1, 0, 0, 1, 0, 0)
}
