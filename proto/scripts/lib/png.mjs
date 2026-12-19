/**
 * Minimal PNG read / write for headless screenshot checks — no deps, so the
 * verify + preview scripts stay runnable with plain `node`.
 * Reads 8-bit RGB/RGBA non-interlaced; writes 8-bit RGB.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { inflateSync, deflateSync } from 'node:zlib'

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

/** @returns {{W:number,H:number,channels:number,data:Buffer}} */
export function readPng(path) {
  const buf = readFileSync(path)
  if (!buf.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error(`${path} is not a PNG (macOS: sips -s format png in --out out.png)`)
  }
  let p = 8
  let W = 0, H = 0, channels = 0
  const idat = []
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p)
    const type = buf.toString('ascii', p + 4, p + 8)
    const data = buf.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') {
      W = data.readUInt32BE(0)
      H = data.readUInt32BE(4)
      const depth = data[8], colour = data[9], interlace = data[12]
      if (depth !== 8 || interlace !== 0) {
        throw new Error(`unsupported PNG: depth=${depth} interlace=${interlace}`)
      }
      channels = colour === 2 ? 3 : colour === 6 ? 4 : 0
      if (!channels) throw new Error(`unsupported PNG colour type ${colour}`)
    } else if (type === 'IDAT') {
      idat.push(Buffer.from(data))
    } else if (type === 'IEND') break
    p += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = W * channels
  const out = Buffer.alloc(H * stride)
  let off = 0
  for (let y = 0; y < H; y++) {
    const filter = raw[off++]
    const row = raw.subarray(off, off + stride)
    off += stride
    const cur = out.subarray(y * stride, (y + 1) * stride)
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? cur[i - channels] : 0
      const b = prev ? prev[i] : 0
      const c = prev && i >= channels ? prev[i - channels] : 0
      let v = row[i]
      if (filter === 1) v += a
      else if (filter === 2) v += b
      else if (filter === 3) v += (a + b) >> 1
      else if (filter === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      cur[i] = v & 0xff
    }
  }
  return { W, H, channels, data: out }
}

/** @param {Buffer} rgb tightly packed W*H*3 */
export function writePng(path, W, H, rgb) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0)
  ihdr.writeUInt32BE(H, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // truecolour
  const stride = 1 + W * 3
  const raw = Buffer.alloc(H * stride)
  for (let y = 0; y < H; y++) {
    raw[y * stride] = 0
    rgb.copy(raw, y * stride + 1, y * W * 3, (y + 1) * W * 3)
  }
  writeFileSync(path, Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]))
}

/** Pixel accessor for a decoded image. */
export function pixelAt(img, x, y) {
  const i = (y * img.W + x) * img.channels
  return [img.data[i], img.data[i + 1], img.data[i + 2]]
}

export const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b
const isGrass = (r, g, b) => g > r + 8 && g > b + 20

/**
 * Classify a rendered pixel into a lot surface. Shared by the scan + overlay
 * tools so a screenshot and a preview are read the same way.
 *
 * `split` separates concrete from asphalt — pass one from autoThreshold(),
 * because grain and time-of-day move both tones (flat preview concrete reads
 * ~168, a lit grainy render ~118) and a fixed cut misreads one of them.
 */
export function surfaceOf(r, g, b, split = 120) {
  if (isGrass(r, g, b)) return 'grass'
  const l = luma(r, g, b)
  if (l >= split) return 'concrete'
  if (l >= split * 0.45) return 'asphalt'
  return 'dark'
}

/**
 * Otsu split of the paving tones in an image — the two paving modes are strong
 * and well separated, so this tracks exposure without hand-tuning.
 */
export function autoThreshold(img, { min = 40, max = 220 } = {}) {
  const hist = new Float64Array(256)
  let n = 0
  for (let y = 0; y < img.H; y++) {
    for (let x = 0; x < img.W; x++) {
      const i = (y * img.W + x) * img.channels
      const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2]
      if (isGrass(r, g, b)) continue
      const l = Math.round(luma(r, g, b))
      if (l < min || l > max) continue
      hist[l]++
      n++
    }
  }
  if (!n) return 120
  let sum = 0
  for (let l = 0; l < 256; l++) sum += l * hist[l]
  let wB = 0, sumB = 0, best = -1, split = 120
  for (let l = 0; l < 256; l++) {
    wB += hist[l]
    if (!wB) continue
    const wF = n - wB
    if (!wF) break
    sumB += l * hist[l]
    const between = wB * wF * ((sumB / wB) - ((sum - sumB) / wF)) ** 2
    if (between > best) { best = between; split = l }
  }
  return split
}
