/**
 * Locate a zoomed screenshot crop inside a full frame, so measurements taken on
 * the crop can be expressed in frame pixels. Searches uniform scale + offset by
 * agreement of surface labels (grass / concrete / asphalt).
 *
 * Run: node scripts/align-crop.mjs <crop.png> <frame.png>
 */
import { readPng, pixelAt, surfaceOf } from './lib/png.mjs'

const [, , cropPath, framePath] = process.argv
const flagValue = (name, def) => {
  const i = process.argv.indexOf(`--${name}`)
  return i < 0 ? def : process.argv[i + 1]
}
if (!cropPath || !framePath) {
  console.error('usage: node scripts/align-crop.mjs <crop.png> <frame.png> [--min-scale S] [--max-scale S]')
  process.exit(1)
}

function labels(img) {
  const l = new Uint8Array(img.W * img.H)
  const code = { grass: 1, concrete: 2, asphalt: 3, dark: 4 }
  for (let y = 0; y < img.H; y++) {
    for (let x = 0; x < img.W; x++) l[y * img.W + x] = code[surfaceOf(...pixelAt(img, x, y))]
  }
  return l
}

const crop = readPng(cropPath)
const frame = readPng(framePath)
const cropL = labels(crop)
const frameL = labels(frame)

/** Agreement fraction of crop→frame under (scale, ox, oy), stepping `step` px. */
function score(scale, ox, oy, step) {
  let hit = 0, total = 0
  for (let cy = 0; cy < crop.H; cy += step) {
    const fy = Math.round(oy + cy / scale)
    if (fy < 0 || fy >= frame.H) continue
    for (let cx = 0; cx < crop.W; cx += step) {
      const fx = Math.round(ox + cx / scale)
      if (fx < 0 || fx >= frame.W) continue
      total++
      if (cropL[cy * crop.W + cx] === frameL[fy * frame.W + fx]) hit++
    }
  }
  return total ? { frac: hit / total, total } : { frac: 0, total: 0 }
}

const minScale = Number(flagValue('min-scale', 1))
const maxScale = Number(flagValue('max-scale', 8))

let best = { frac: -1 }
// Coarse: any scale that keeps the crop inside the frame.
for (let scale = minScale; scale <= maxScale; scale += 0.1) {
  const spanX = crop.W / scale, spanY = crop.H / scale
  if (spanX > frame.W || spanY > frame.H) continue
  for (let ox = 0; ox <= frame.W - spanX; ox += 8) {
    for (let oy = 0; oy <= frame.H - spanY; oy += 8) {
      const s = score(scale, ox, oy, 16)
      if (s.frac > best.frac) best = { frac: s.frac, scale, ox, oy }
    }
  }
}
console.log(`coarse: scale ${best.scale.toFixed(2)} ox ${best.ox} oy ${best.oy} — ${(best.frac * 100).toFixed(1)}%`)

for (const [dScale, dOff, step] of [[0.02, 2, 8], [0.005, 1, 4]]) {
  const c = { ...best }
  for (let scale = c.scale - dScale * 6; scale <= c.scale + dScale * 6; scale += dScale) {
    for (let ox = c.ox - dOff * 6; ox <= c.ox + dOff * 6; ox += dOff) {
      for (let oy = c.oy - dOff * 6; oy <= c.oy + dOff * 6; oy += dOff) {
        if (ox < 0 || oy < 0) continue
        if (ox + crop.W / scale > frame.W || oy + crop.H / scale > frame.H) continue
        const s = score(scale, ox, oy, step)
        if (s.frac > best.frac) best = { frac: s.frac, scale, ox, oy }
      }
    }
  }
}

console.log(`\nbest: scale ${best.scale.toFixed(3)} origin (${best.ox}, ${best.oy}) — agreement ${(best.frac * 100).toFixed(1)}%`)
console.log(`crop covers frame x ${best.ox}..${(best.ox + crop.W / best.scale).toFixed(0)}, y ${best.oy}..${(best.oy + crop.H / best.scale).toFixed(0)}`)
console.log(`\nframe_x = ${best.ox} + crop_x / ${best.scale.toFixed(3)}`)
console.log(`frame_y = ${best.oy} + crop_y / ${best.scale.toFixed(3)}`)

if (best.frac < 0.9) {
  console.log('\nagreement below 90% — the crop is probably not from this frame (edited or a different render)')
}
