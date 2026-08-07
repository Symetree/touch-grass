/**
 * Read a screenshot (or a preview-lot-zones render) as grass / concrete /
 * asphalt runs, and report where the road edge lands on each row. Pair with
 * preview-lot-zones.mjs to match lot geometry to a reference without eyeballing.
 *
 * Run: node scripts/lot-image-scan.mjs <file.png> [rowStep]
 */
import { readPng, pixelAt, surfaceOf, autoThreshold } from './lib/png.mjs'

const file = process.argv[2]
const rowStep = Number(process.argv[3] || 20)
if (!file) {
  console.error('usage: node scripts/lot-image-scan.mjs <file.png> [rowStep]')
  process.exit(1)
}

const img = readPng(file)
const { W, H } = img
const split = autoThreshold(img)
const surface = new Array(W * H)
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) surface[y * W + x] = surfaceOf(...pixelAt(img, x, y), split)
}

console.log(`${file} ${W}x${H} — concrete/asphalt split at luma ${split}`)

const FROM_X = Math.floor(W * 0.5)
console.log(`\nsurface runs (x >= ${FROM_X}, runs >= 6px):`)
for (let y = 0; y < H; y += rowStep) {
  const runs = []
  let start = FROM_X
  for (let x = FROM_X + 1; x <= W; x++) {
    if (x === W || surface[y * W + x] !== surface[y * W + start]) {
      if (x - start >= 6) runs.push(`${surface[y * W + start]}:${start}-${x - 1}`)
      start = x
    }
  }
  console.log(`  y=${String(y).padStart(3)}  ${runs.join(' ')}`)
}

// The load-bearing measurement: first asphalt run of each row is the road edge.
console.log('\nasphalt left edge per row:')
for (let y = 0; y < H; y += Math.max(2, Math.floor(rowStep / 4))) {
  let first = -1
  for (let x = 0; x < W; x++) {
    if (surface[y * W + x] !== 'asphalt') continue
    let run = 0
    while (x + run < W && surface[y * W + x + run] === 'asphalt') run++
    if (run >= 8) { first = x; break }
    x += run
  }
  const left = first > 0 ? surface[y * W + first - 1] : '—'
  console.log(`  y=${String(y).padStart(3)}  ${first < 0 ? 'none' : `x=${first} (left: ${left})`}`)
}
