// One mark for each grass, in one ink. Growth is the mark's size and strength; a full-grown cell is also tinted.
import { KEYS, SPECIES } from './data.js'

export const INK = '#ff7236', GROUND = '#222222'
const RARE = [INK, '#ffb08a', '#fff1e8', '#fff1e8'] // common, rare, epic, legendary (a light tile)
export const STAGES = 6

// each draws in a box from -1 to 1
const line = (c, ...pts) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]); c.stroke() }
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill() }
const MARK = {
  wild: (c) => { dot(c, -0.5, 0.45, 0.24); dot(c, 0.5, 0.3, 0.24); dot(c, 0, -0.45, 0.24) },
  fescue: (c) => line(c, 0, -0.85, 0, 0.85),
  clover: (c) => { dot(c, 0, -0.42, 0.4); dot(c, -0.45, 0.36, 0.4); dot(c, 0.45, 0.36, 0.4) },
  rye: (c) => { line(c, -0.42, -0.8, -0.42, 0.8); line(c, 0.42, -0.8, 0.42, 0.8) },
  dawnbrome: (c) => line(c, -0.8, 0.45, 0, -0.45, 0.8, 0.45),
  sunwheat: (c) => { c.beginPath(); c.moveTo(0, -0.95); c.lineTo(0.6, 0); c.lineTo(0, 0.95); c.lineTo(-0.6, 0); c.fill() },
  moonfescue: (c) => { c.beginPath(); c.arc(0.1, 0, 0.8, 0.9, Math.PI * 2 - 0.9); c.arc(0.55, 0, 0.62, Math.PI * 2 - 1.55, 1.55, true); c.fill() },
  bamboo: (c) => { line(c, 0, -0.9, 0, 0.9); line(c, -0.6, -0.35, 0.6, -0.35); line(c, -0.6, 0.4, 0.6, 0.4) },
  rainreed: (c) => { for (const x of [-0.6, 0, 0.6]) line(c, x + 0.28, -0.8, x - 0.28, 0.8) },
  snowbend: (c) => { for (let a = 0; a < 3; a++) { const x = Math.cos(a * 1.047 + 0.52) * 0.85, y = Math.sin(a * 1.047 + 0.52) * 0.85; line(c, -x, -y, x, y) } },
  stormgrass: (c) => line(c, 0.35, -0.9, -0.4, 0.05, 0.4, 0, -0.35, 0.9),
  barley: (c) => { line(c, -0.7, 0, 0, -0.65, 0.7, 0); line(c, -0.7, 0.7, 0, 0.05, 0.7, 0.7) },
  duskbloom: (c) => { c.beginPath(); c.arc(0, 0.35, 0.85, Math.PI, 0); c.fill() },
  sandthorn: (c) => { line(c, -0.65, -0.65, 0.65, 0.65); line(c, 0.65, -0.65, -0.65, 0.65) },
  caesia: (c) => { c.beginPath(); c.arc(0, 0, 0.65, 0, Math.PI * 2); c.stroke() },
  ashgrass: (c) => { c.beginPath(); c.moveTo(0, -0.8); c.lineTo(0.85, 0.7); c.lineTo(-0.85, 0.7); c.fill() },
  stalwart: (c) => c.fillRect(-0.55, -0.55, 1.1, 1.1),
  halflight: (c) => { c.beginPath(); c.arc(0, 0, 0.7, -Math.PI / 2, Math.PI / 2); c.fill(); c.beginPath(); c.arc(0, 0, 0.6, 0, Math.PI * 2); c.save(); c.lineWidth *= 0.5; c.stroke(); c.restore() },
  glasswort: (c) => { line(c, 0, 0.85, 0, -0.85); line(c, -0.6, -0.4, -0.6, 0.25, 0.6, 0.25, 0.6, -0.4) },
  opalgrass: (c) => { c.beginPath(); c.moveTo(0, -0.85); c.lineTo(0.85, 0); c.lineTo(0, 0.85); c.lineTo(-0.85, 0); c.closePath(); c.stroke(); dot(c, 0, 0, 0.22) },
}

// one cell of size s at (x, y): grass k at a stage of growth, 0 (just sown) to STAGES - 1 (full-grown)
export function drawCell(c, k, stage, x, y, s) {
  const key = KEYS[k], sp = SPECIES[key], u = stage / (STAGES - 1), full = stage === STAGES - 1, tile = full && sp.rarity === 3
  const ink = RARE[sp.rarity]
  c.save()
  if (full) { c.globalAlpha = tile ? 1 : 0.2; c.fillStyle = ink; c.fillRect(x + s * 0.04, y + s * 0.04, s * 0.92, s * 0.92) }
  c.translate(x + s / 2, y + s / 2)
  c.globalAlpha = 0.4 + 0.6 * u
  c.fillStyle = c.strokeStyle = tile ? GROUND : ink
  if (stage === 0) c.fillRect(-s * 0.12, s * 0.16, s * 0.24, s * 0.08) // seed
  else {
    const r = s * 0.4 * (0.45 + 0.55 * u)
    c.scale(r, r)
    c.lineWidth = 0.4
    MARK[key](c)
  }
  c.restore()
}
// fertilizer: a tick for each growth it still speeds up, along the foot of a cell, in rows of four
export function drawFed(c, n, x, y, s, ink = '#fff1e8') {
  c.fillStyle = ink
  for (let t = 0; t < n; t++) c.fillRect(x + s * (0.1 + 0.215 * (t % 4)), y + s * (0.84 - 0.19 * Math.floor(t / 4)), s * 0.155, s * 0.11)
}
export const feedIcon = (size) => canvas(size, (c, s) => { for (let t = 0; t < 3; t++) { c.fillStyle = '#fff1e8'; c.fillRect(s * (0.16 + 0.25 * t), s * 0.41, s * 0.18, s * 0.18) } })
export const icon = (key, size = 22) => canvas(size, (c, s) => drawCell(c, KEYS.indexOf(key), STAGES - 1, 0, 0, s))
function canvas(size, draw) {
  const el = document.createElement('canvas'), d = Math.ceil(devicePixelRatio || 1)
  el.width = el.height = size * d
  el.style.width = el.style.height = `${size}px`
  el.className = 'mark'
  el.setAttribute('aria-hidden', 'true')
  draw(el.getContext('2d'), size * d)
  return el
}
