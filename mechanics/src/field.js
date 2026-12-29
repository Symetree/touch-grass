// The planet as a grid of cells: draws it, and turns strokes on it into mowing and sowing.
import { GRID, KEYS, SPECIES, RULES } from './data.js'
import { INK, GROUND, STAGES, drawCell, drawFed } from './glyphs.js'

export function createField(box, sim, tool) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), sheet = document.createElement('canvas')
  canvas.className = 'field'
  canvas.setAttribute('aria-label', 'The planet\'s grid of grass. Drag to mow or sow.')
  box.append(canvas)
  let s = 0, pointer = null, down = false
  const flash = new Map() // cell → [when, whether it was cut]
  const trail = new WeakMap() // bot → [when it got there, where it was a step before, where it is], to draw it on its way between the two
  function between(b, t, u) {
    const at = trail.get(b), now = [b.x, b.y, b.a]
    if (at?.[0] !== t) trail.set(b, [t, at?.[2] ?? now, now])
    const [, was] = trail.get(b)
    return now.map((v, i) => { const d = v - was[i]; return was[i] + (i < 2 ? d : d - 2 * Math.PI * Math.round(d / (2 * Math.PI))) * u })
  }

  function fit() {
    const d = devicePixelRatio || 1, size = Math.max(4, Math.floor(Math.min((box.clientWidth * d) / GRID.w, (box.clientHeight * d) / GRID.h)))
    if (size === s) return
    s = size
    canvas.width = s * GRID.w
    canvas.height = s * GRID.h
    canvas.style.width = `${canvas.width / d}px`
    canvas.style.height = `${canvas.height / d}px`
    // every grass at every stage, ready to be copied
    sheet.width = s * STAGES
    sheet.height = s * KEYS.length
    const q = sheet.getContext('2d')
    KEYS.forEach((_, k) => { for (let g = 0; g < STAGES; g++) drawCell(q, k, g, g * s, k * s, s) })
  }
  new ResizeObserver(fit).observe(box)
  fit()

  const at = (e) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * GRID.w, y: ((e.clientY - r.top) / r.height) * GRID.h } }
  const use = (a, b) => sim()[tool()](a.x, a.y, b.x, b.y)
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return
    canvas.setPointerCapture(e.pointerId)
    down = true
    pointer = at(e)
    use(pointer, pointer)
  })
  canvas.addEventListener('pointermove', (e) => {
    const to = at(e)
    if (down) use(pointer, to)
    pointer = to
  })
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => (down = false))
  canvas.addEventListener('pointerleave', () => { if (!down) pointer = null })

  return {
    // the cell under the pointer
    over() {
      if (!pointer || pointer.x < 0 || pointer.y < 0 || pointer.x >= GRID.w || pointer.y >= GRID.h) return -1
      return Math.floor(pointer.y) * GRID.w + Math.floor(pointer.x)
    },
    // u: how far it is from the last step of the simulation to the next, 0 to 1
    draw(now, u) {
      const { S, fx } = sim(), P = S.travel ? null : S.planets[S.at]
      for (const { i, cut } of fx.splice(0)) flash.set(i, [now, cut])
      c.fillStyle = GROUND
      c.fillRect(0, 0, canvas.width, canvas.height)
      if (!P) { flash.clear(); return }
      for (let i = 0; i < P.sp.length; i++) {
        const g = P.g[i], stage = g >= 1 ? STAGES - 1 : Math.floor(g * (STAGES - 1))
        if (g >= 0) c.drawImage(sheet, stage * s, P.sp[i] * s, s, s, (i % GRID.w) * s, Math.floor(i / GRID.w) * s, s, s)
        if (P.fed[i]) drawFed(c, P.fed[i], (i % GRID.w) * s, Math.floor(i / GRID.w) * s, s, g >= 1 && SPECIES[KEYS[P.sp[i]]].rarity === 3 ? GROUND : undefined)
      }
      for (const [i, [when, cut]] of flash) {
        const age = (now - when) / 280, x = (i % GRID.w) * s, y = Math.floor(i / GRID.w) * s
        if (age >= 1) { flash.delete(i); continue }
        c.globalAlpha = (1 - age) * 0.8
        c.fillStyle = c.strokeStyle = cut ? INK : '#fff1e8'
        if (cut) c.fillRect(x, y, s, s) // cut: a solid cell; sown: an outline
        else { c.lineWidth = s * 0.12; c.strokeRect(x + s * 0.1, y + s * 0.1, s * 0.8, s * 0.8) }
        c.globalAlpha = 1
      }
      // bots: a bar as wide as they reach with their cab behind it, solid for mowing and open for sowing
      const wide = RULES.reach + RULES.reachUp * S.research.botreach
      for (const [kind, solid] of [['mower', true], ['sower', false]]) for (const b of P.bots[kind]) {
        const [x, y, a] = between(b, S.t, u)
        c.setTransform(s * Math.cos(a), s * Math.sin(a), -s * Math.sin(a), s * Math.cos(a), x * s, y * s)
        c.fillStyle = solid ? '#fff1e8' : GROUND
        c.strokeStyle = solid ? GROUND : '#fff1e8'
        c.lineWidth = Math.max(1 / s, 0.14)
        c.beginPath()
        c.rect(-1.5, -0.7, 1.4, 1.4)
        c.rect(-0.3, -wide, 0.9, 2 * wide)
        c.fill()
        c.stroke()
        c.resetTransform()
      }
      if (pointer) {
        c.strokeStyle = '#fff1e8'
        c.lineWidth = Math.max(1, s * 0.12)
        c.setLineDash(tool() === 'sow' ? [s * 0.4, s * 0.3] : [])
        c.beginPath()
        c.arc(pointer.x * s, pointer.y * s, RULES.brush * s, 0, Math.PI * 2)
        c.stroke()
        c.setLineDash([])
      }
    },
  }
}
