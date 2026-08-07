/**
 * Stamp the zone boundaries from a preview-lot-zones render onto a real
 * screenshot in magenta. A geometry mismatch shows up as magenta drifting off
 * the rendered edge, which is easier to trust than comparing two images by eye.
 *
 * Screenshots are the 16:9 canvas centre-cropped to the window, so the default
 * offset is (previewWidth − screenshotWidth) / 2.
 *
 * Run: node scripts/overlay-lot-zones.mjs <shot.png> <preview.png> <out.png> [xOffset]
 */
import { readPng, writePng, pixelAt, surfaceOf } from './lib/png.mjs'

const [, , shotPath, previewPath, outPath, offsetArg] = process.argv
if (!shotPath || !previewPath || !outPath) {
  console.error('usage: node scripts/overlay-lot-zones.mjs <shot.png> <preview.png> <out.png> [xOffset]')
  process.exit(1)
}

const shot = readPng(shotPath)
const preview = readPng(previewPath)
if (shot.H !== preview.H) {
  throw new Error(`height mismatch: shot ${shot.H} vs preview ${preview.H} — render the preview at the screenshot's height`)
}
const offset = Number(offsetArg ?? (preview.W - shot.W) / 2)

const rgb = Buffer.alloc(shot.W * shot.H * 3)
for (let y = 0; y < shot.H; y++) {
  for (let x = 0; x < shot.W; x++) {
    const [r, g, b] = pixelAt(shot, x, y)
    const o = (y * shot.W + x) * 3
    rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b
  }
}

const kindAt = (x, y) => surfaceOf(...pixelAt(preview, x, y))

let marked = 0
function mark(x, y) {
  const sx = Math.round(x - offset)
  if (sx < 0 || sx >= shot.W) return
  const o = (y * shot.W + sx) * 3
  rgb[o] = 255; rgb[o + 1] = 0; rgb[o + 2] = 255
  marked++
}

for (let y = 0; y < preview.H; y++) {
  for (let x = 1; x < preview.W; x++) {
    if (kindAt(x, y) !== kindAt(x - 1, y)) mark(x, y)
  }
}
for (let x = 0; x < preview.W; x++) {
  for (let y = 1; y < preview.H; y++) {
    if (kindAt(x, y) !== kindAt(x, y - 1)) mark(x, y)
  }
}

writePng(outPath, shot.W, shot.H, rgb)
console.log(`wrote ${outPath} — ${marked} edge pixels at x offset ${offset}`)
