import { CFG, TIERS } from './config.js'

// The field shows RIPENESS, and nothing else. Neither rarity nor species is
// encoded in the grass — rarity because its palette fights the subject, species
// because a field of sixteen hues stops reading as a field. (GDD §16.2)
export function grassColor(f) {
  const g = Math.pow(f, 0.62)
  return `hsl(${72 + g * 26} ${26 + g * 32}% ${7 + g * 46}%)`
}
// Species identity is UI-side. `mapHue` exists only for the sow-mode overlay.
export function speciesColor(T, f) {
  const g = Math.pow(f, 0.62)
  return `hsl(${T.mapHue} ${40 + g * 28}% ${18 + g * 34}%)`
}
export function cellColor(T, f) { return speciesColor(T, f) }
export function bareColor() { return 'hsl(28 22% 9%)' }

function hslBytes(h, s, l, out, o) {
  s /= 100; l /= 100
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0, g = 0, b = 0
  if (h < 60) { r = c; g = x } else if (h < 120) { r = x; g = c }
  else if (h < 180) { g = c; b = x } else if (h < 240) { g = x; b = c }
  else if (h < 300) { r = x; b = c } else { r = c; b = x }
  out[o] = (r + m) * 255; out[o + 1] = (g + m) * 255; out[o + 2] = (b + m) * 255; out[o + 3] = 255
}

const bufs = new Map()
function fieldBuffer(w, h) {
  let b = bufs.get(w + 'x' + h)
  if (!b) {
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const ctx = c.getContext('2d')
    b = { canvas: c, ctx, img: ctx.createImageData(w, h) }
    bufs.set(w + 'x' + h, b)
  }
  return b
}

function rasterise(G, f, overlay) {
  const buf = fieldBuffer(f.w, f.h)
  const px = buf.img.data
  const now = G.now
  for (let i = 0; i < f.w * f.h; i++) {
    const fg = Math.pow(G.maturityFrac(f, i, now), 0.62)
    if (overlay && f.tier[i] > 0) {
      const T = TIERS[f.tier[i]]
      hslBytes(T.mapHue, 40 + fg * 28, 18 + fg * 34, px, i * 4)
    } else {
      hslBytes(72 + fg * 26, 26 + fg * 32, 7 + fg * 46, px, i * 4)
    }
  }
  buf.ctx.putImageData(buf.img, 0, 0)
  return buf
}

// ── the sky of each plot, from its own clock (§19.4)
// Night is a cold wash, dawn and dusk are warm. Cheap, and it means turning
// from a night on Svalbard to a blazing Sinai noon reads instantly.
function skyWash(c) {
  if (c.isDusk || c.isDawn) return { css: 'rgba(226,120,52,0.30)', op: 1 }
  if (!c.isDay) {
    // deepest in the middle of the night, easing at both ends
    const p = c.phase, d = c.daylight
    const through = p < d ? 0 : (p - d) / Math.max(0.001, 1 - d)
    const depth = Math.sin(Math.min(1, Math.max(0, through)) * Math.PI)
    return { css: `rgba(24,38,86,${(0.30 + depth * 0.32).toFixed(3)})`, op: 1 }
  }
  return null
}

function paintField(G, f, ctx, y, h) {
  const buf = rasterise(G, f, G.mode === 'sow')
  const smooth = !!CFG.smoothField
  ctx.imageSmoothingEnabled = smooth
  ctx.imageSmoothingQuality = 'high'
  const drawW = f.w * CFG.cellPx, drawH0 = f.h * CFG.cellPx
  const scale = h / G.H()
  const ox = (G.W() - drawW) / 2
  const oy = y + ((G.H() - drawH0) / 2) * scale
  const bleed = smooth ? CFG.cellPx * CFG.fieldBlur * 3 : 0
  if (smooth && CFG.fieldBlur > 0) ctx.filter = `blur(${(CFG.cellPx * CFG.fieldBlur).toFixed(1)}px)`
  ctx.drawImage(buf.canvas, ox - bleed, oy - bleed * scale,
                drawW + bleed * 2, drawH0 * scale + bleed * 2 * scale)
  ctx.filter = 'none'
  ctx.imageSmoothingEnabled = true
  return { ox, oy, drawW, drawH: drawH0 * scale }
}

// Rain draws as streaks; SNOW draws as drifting flecks, because on cold ground
// the same wet axis is snow (§51). An airless plot draws nothing at all.
function drawWeather(ctx, G, idx, y, h, weather, cold) {
  if (weather === 'clear' || weather === 'none') return
  const W = G.W()
  const heavy = weather === 'storm'
  const n = heavy ? 220 : 110
  const t = G.now / 1000

  if (cold) {
    // Flakes fall slowly and wander sideways — a blizzard drives them harder.
    ctx.fillStyle = heavy ? 'rgba(228,240,255,0.55)' : 'rgba(228,240,255,0.38)'
    const speed = heavy ? 190 : 90
    const drift = heavy ? 46 : 16
    for (let i = 0; i < n; i++) {
      const seed = (i * 9301 + idx * 49297) % 233280
      const f = seed / 233280
      const yy = y + ((seed * 0.37 + t * speed) % h)
      const x = (f * W + Math.sin(t * 0.7 + f * 31) * drift + W) % W
      ctx.fillRect(x, yy, heavy ? 2.2 : 1.8, heavy ? 2.2 : 1.8)
    }
    return
  }

  ctx.strokeStyle = heavy ? 'rgba(190,215,255,0.30)' : 'rgba(180,205,235,0.20)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const seed = (i * 9301 + idx * 49297) % 233280
    const x = (seed / 233280) * W
    const speed = heavy ? 900 : 620
    const yy = y + ((seed * 0.37 + t * speed) % h)
    const len = heavy ? 22 : 14
    ctx.moveTo(x, yy); ctx.lineTo(x + 3, yy + len)
  }
  ctx.stroke()
}

function drawMachines(G, ctx, idx, box, scale) {
  const cs = CFG.cellPx
  for (const m of G.S.run.machines) {
    if (m.f !== idx) continue
    const mx = box.ox + m.x * cs + cs / 2
    const my = box.oy + (m.y * cs + cs / 2) * scale
    const f = G.getField(idx)
    if (m.target >= 0) {
      const tx = box.ox + (m.target % f.w) * cs + cs / 2
      const ty = box.oy + (((m.target / f.w) | 0) * cs + cs / 2) * scale
      ctx.strokeStyle = 'rgba(255,255,255,0.13)'
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke()
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'
      ctx.beginPath(); ctx.arc(tx, ty, cs * 0.9, 0, Math.PI * 2); ctx.stroke()
    }
    const r = cs * 0.85
    ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2)
    ctx.fillStyle = m.paused ? 'rgba(150,155,148,0.85)' : '#eef2ea'
    ctx.fill()
    ctx.beginPath(); ctx.arc(mx, my, r * 0.42, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill()
  }
}

function drawFace(G, ctx, idx, y, h) {
  if (h <= 1) return
  ctx.save()
  ctx.beginPath(); ctx.rect(0, y, G.W(), h); ctx.clip()

  if (!G.ownsField(idx)) {
    const buyable = idx === G.S.run.ownedCount
    ctx.fillStyle = idx === G.S.run.ownedCount ? '#141810' : '#0b0d0a'
    ctx.fillRect(0, y, G.W(), h)
    if (idx === G.S.run.ownedCount) {
      ctx.strokeStyle = 'rgba(180,220,140,0.28)'
      ctx.setLineDash([7, 6]); ctx.strokeRect(14.5, y + 14.5, G.W() - 29, h - 29); ctx.setLineDash([])
    }
    ctx.restore(); return
  }

  const f = G.getField(idx)
  const c = G.conditions(idx)
  const scale = h / G.H()

  // ground beyond the plot's edge — reads as "this is all there is"
  ctx.fillStyle = '#0a0d0a'; ctx.fillRect(0, y, G.W(), h)
  const box = paintField(G, f, ctx, y, h)
  drawMachines(G, ctx, idx, box, scale)

  const wash = skyWash(c)
  if (wash) { ctx.fillStyle = wash.css; ctx.fillRect(0, y, G.W(), h) }
  drawWeather(ctx, G, idx, y, h, c.weather, (G.plotOf(idx).climate?.temp ?? 0) < 0)

  ctx.restore()
}

export function draw(ctx, G) {
  const W = G.W(), H = G.H(), cs = CFG.cellPx
  const S = G.S
  ctx.fillStyle = '#080b08'; ctx.fillRect(0, 0, W, H)

  const turn = G.turn
  if (turn > 0) {
    const p = 1 - turn
    const theta = p * Math.PI / 2
    const outH = Math.cos(theta) * H
    const inH = H - outH
    const down = S.run.view > G.turnFrom
    const outY = down ? 0 : inH
    const inY = down ? outH : 0
    drawFace(G, ctx, G.turnFrom, outY, outH)
    drawFace(G, ctx, S.run.view, inY, inH)
    ctx.fillStyle = `rgba(0,0,0,${(1 - Math.cos(theta)) * 0.75})`; ctx.fillRect(0, outY, W, outH)
    ctx.fillStyle = `rgba(0,0,0,${(1 - Math.sin(theta)) * 0.75})`; ctx.fillRect(0, inY, W, inH)
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2
    const foldY = down ? outH : inH
    ctx.beginPath(); ctx.moveTo(0, foldY); ctx.lineTo(W, foldY); ctx.stroke()
    ctx.lineWidth = 1
    return
  }

  drawFace(G, ctx, S.run.view, 0, H)

  const mouse = G.mouse
  ctx.strokeStyle = G.mode === 'cut' ? 'rgba(255,255,255,0.55)' : 'rgba(240,200,110,0.9)'
  ctx.lineWidth = G.mode === 'cut' ? 1.5 : 2
  ctx.beginPath(); ctx.arc(mouse.x, mouse.y, G.brushR() * cs, 0, Math.PI * 2); ctx.stroke()
  ctx.lineWidth = 1

  for (const m of G.motes) {
    const t = m.t / m.dur, e = t * t
    const x = m.sx + (60 - m.sx) * e + Math.sin(t * 3.1) * m.wob * (1 - t)
    const y = m.sy + (44 - m.sy) * e - Math.sin(t * Math.PI) * 40
    ctx.fillStyle = `rgba(242,217,139,${1 - t})`
    ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill()
  }
}
