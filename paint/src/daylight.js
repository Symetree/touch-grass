// Time of day: the sun's path and a colour key for each part of the day, blended by the hour.
//
// The ramp keeps its structure at every hour (shade → light, hue-shifting as it lightens). The keys
// move its two ends with the light (see README, "Time of day"):
//  - low sun (golden hour): warm, saturated lights (gold → amber), cool blue-teal shade, the most
//    contrast of the day; evening warmer and redder than morning, then a rosy sunset (orange-pink
//    lights, violet shade) so the evening never passes through grey-olive on its way to blue
//  - midday: the tuned look itself (P.palette, P.bg, P.rays.color): this key is not stored here
//  - blue hour (just before sunrise, just after sunset): sky light only, so cool, low-contrast,
//    nearly shadowless; violet-blue shade, muted mauve-gold lights
//  - night: moonlight is the sun's own white light, but the eye goes to rods (the Purkinje shift):
//    painters render it desaturated blue-green, values compressed and low, greens lighter than warms
// shade scales the light-driven tone shifts (slope, sheen, cloud shade): low where light is diffuse.
// rays scales the godray haze (morning haze carries beams best; none at night).

export const KEYS = [
  { h: 0, name: 'night', shade: 0.55, rays: 0, rayCol: '#a8c0d0', bg: '#122238',
    palette: ['#0a1522', '#0f202f', '#152c3b', '#1c3946', '#244750', '#2e5459', '#3b6262', '#4a716c'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.4, rays: 0.2, rayCol: '#c8c8e0', bg: '#465a82', palette: ['#121630', '#1a2444', '#233352', '#2d455c', '#3a5664', '#4c676c', '#657975', '#838b82'] },
  { h: 6.7, name: 'morning gold', shade: 1.0, rays: 1.4, rayCol: '#f6d68e', bg: '#9fb0b0',
    palette: ['#1a2b42', '#26453f', '#3a6140', '#5c7c42', '#86954a', '#b0aa50', '#d6b95b', '#f4c978'] },
  { h: 10, name: 'midday', day: true },
  { h: 15, name: 'midday', day: true },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.3, rayCol: '#ffc57a', bg: '#c09470',
    palette: ['#1c2539', '#283f46', '#395b48', '#557549', '#7a8f4b', '#a3a14f', '#d0ab55', '#f7b866'] },
  { h: 18.5, name: 'sunset', shade: 0.85, rays: 0.8, rayCol: '#ffb08a', bg: '#b07a78',
    palette: ['#1f1d35', '#2f2f45', '#45474c', '#5f604e', '#83784f', '#a98a55', '#d29a5e', '#f2a76e'] },
  { h: 19.4, name: 'blue hour', shade: 0.45, rays: 0.15, rayCol: '#d8a8b8', bg: '#3f4a78', palette: ['#121630', '#1a2444', '#233352', '#2d455c', '#3a5664', '#4c676c', '#657975', '#838b82'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of KEYS) if (k.same !== undefined) Object.assign(k, { ...KEYS[k.same], h: k.h, name: k.name })

// Snow (P.snow): the same hours keyed for a snowfield, from the three snow references. snow is the
// snow's own ramp (shade → light): shade a blue that turns violet at low sun and never greys toward
// black, light a cream that never reaches paper white; it hue-shifts as it lightens like the grass's
// (midday: blue-grey → blue-white, ref 1; morning: ultramarine → cream, ref 2; evening: periwinkle →
// lavender → mauve → peach → gold, ref 3). straw is the grass's ramp once the snow has turned it:
// dry straw-tan in the light (ref 1's tufts), cooling to the snow's blue in the shade. Midday is keyed
// here too, as snow has no tuned look of its own.
export const WINTER = [
  { h: 0, name: 'night', shade: 0.55, rays: 0, rayCol: '#a8c0d0', bg: '#16243a',
    snow: ['#17233a', '#1f2d47', '#293a56', '#344866', '#405775', '#4e6783', '#5e7890', '#70899d'],
    straw: ['#0d1422', '#131c2c', '#1b2535', '#252f3e', '#303947', '#3c4450', '#494f58', '#575b61'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.4, rays: 0.2, rayCol: '#c8c0e0', bg: '#4a5788',
    snow: ['#2b3468', '#37427b', '#45528d', '#56639b', '#6a75a7', '#7f88b1', '#959bb8', '#aaadbf'],
    straw: ['#161b35', '#222943', '#30364f', '#3f4359', '#504f61', '#625c69', '#756b71', '#887a7a'] },
  { h: 6.7, name: 'morning gold', shade: 1.0, rays: 1.3, rayCol: '#ffe2a8', bg: '#8f98d0',
    snow: ['#33449e', '#4054bd', '#5165cf', '#6c7bd2', '#9799cc', '#c4b8c4', '#e8d6bd', '#f8ebca'],
    straw: ['#3a4280', '#544f8c', '#73618f', '#957589', '#b48b84', '#cda383', '#e3b986', '#f1cd97'] },
  { h: 10, name: 'midday', shade: 1.0, rays: 0.7, rayCol: '#f4ecd2', bg: '#a7c0e0',
    snow: ['#4e5b84', '#64739e', '#8492b8', '#a6b0cc', '#c4cbdf', '#dadfec', '#e9edf3', '#f4f3ec'],
    straw: ['#4a4b6a', '#655c70', '#857070', '#a5846f', '#bd9874', '#cfab7c', '#ddbc88', '#e9cb9c'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.2, rayCol: '#ffcf8a', bg: '#c4a2b2',
    snow: ['#4b5596', '#5f6cb0', '#7680bd', '#938cb7', '#b29cb5', '#cfabae', '#ebc2a4', '#fbdca0'],
    straw: ['#3e3d66', '#5a4f72', '#7b6276', '#9c7672', '#bb8c6e', '#d4a46f', '#e7bb78', '#f4cf8a'] },
  { h: 18.5, name: 'sunset', shade: 0.85, rays: 0.8, rayCol: '#ffb39a', bg: '#ad86a4',
    snow: ['#463f86', '#5a529c', '#7464ab', '#9277ae', '#b18aab', '#cd9ca6', '#e5af9f', '#f4c09c'],
    straw: ['#38345f', '#4f466c', '#6c5872', '#8c6b73', '#ad7e72', '#c99272', '#dfa676', '#ecb983'] },
  { h: 19.4, name: 'blue hour', same: 2 },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of WINTER) if (k.same !== undefined) Object.assign(k, { ...WINTER[k.same], h: k.h, name: k.name })

// The Snowfield's weather. cover: the snow it leaves (0.58 patchy, half the straw showing .. 1 a blanket
// with tufts .. 1.35 deep, nearly all buried); rise / thin: how fast the cover moves toward that (per
// s), up while it snows, down as wind and sun work on it. The look: fall (flakes, share of P.snow
// .flakes), sun (1 clear .. low under cloud: the light flattens, shadows fade), woods (tree and mountain
// shadows), rays (godrays), haze (the distance whitens), wind (× P.wind.strength).
export const WEATHER = [
  { key: 'clear', name: 'clear', cover: 0.58, rise: 0, thin: 1 / 240, fall: 0, sun: 1, woods: 1, rays: 1, haze: 0, wind: 0.5 },
  { key: 'flurries', name: 'flurries', cover: 0.8, rise: 1 / 200, thin: 1 / 400, fall: 0.12, sun: 0.85, woods: 0.85, rays: 0.6, haze: 0.06, wind: 0.8 },
  { key: 'snowfall', name: 'snowfall', cover: 1, rise: 1 / 120, thin: 1 / 600, fall: 0.5, sun: 0.45, woods: 0.35, rays: 0.1, haze: 0.35, wind: 1 },
  { key: 'blizzard', name: 'blizzard', cover: 1.35, rise: 1 / 60, thin: 0, fall: 1.2, sun: 0.2, woods: 0.12, rays: 0, haze: 1, wind: 2.2 },
]

// ---- colour in OKLab, so blends between keys stay clean instead of going muddy ----------------------
const hexRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) }
const rgbHex = (c) => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - 0.055)
export function oklab(hex) {
  const [r, g, b] = hexRgb(hex).map(toLin)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
export function fromOklab([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return rgbHex([4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(toSrgb))
}
const mixHex = (a, b, t) => (t <= 0 || a === b ? a : t >= 1 ? b : fromOklab(oklab(a).map((v, i) => v + (oklab(b)[i] - v) * t)))

const smooth = (t) => t * t * (3 - 2 * t)
const D2R = Math.PI / 180

// The sun rises at 6:00 and sets at 19:00, peaking at 12:30. At 12:00 it stands exactly at the tuned
// azimuth and elevation (P.light), so midday is the tuned look unchanged. Below the horizon the light
// turns, through the blue hour, to a moon high on the other side.
// low (0..1): the winter sun's height as a share of the summer one's
const RISE = 6, SET = 19
export function sunAt(P, hour, out, low = 1) {
  const L = P.light
  const day = (hour - RISE) / (SET - RISE)
  const norm = Math.sin(Math.PI * (12 - RISE) / (SET - RISE))
  const el = Math.max(4, (L.sunEl * low * Math.sin(Math.PI * day)) / norm)
  const az = L.sunAz + (hour - 12) * (180 / (SET - RISE))
  const sx = Math.cos(el * D2R) * Math.cos(az * D2R), sy = Math.sin(el * D2R), sz = Math.cos(el * D2R) * Math.sin(az * D2R)
  const mAz = (L.sunAz + 150) * D2R, mEl = 32 * D2R
  const mx = Math.cos(mEl) * Math.cos(mAz), my = Math.sin(mEl), mz = Math.cos(mEl) * Math.sin(mAz)
  // moonlight takes over through the blue hours
  const e = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))))
  const m = hour > 12 ? e(19.1, 20.5, hour) : 1 - e(4.9, 6.1, hour)
  return out.set(sx + (mx - sx) * m, sy + (my - sy) * m, sz + (mz - sz) * m).normalize()
}

// the colour key at `hour`: { palette, bg, rayCol, shade, rays, name, snow }. winter (0..1) brings
// in the snow keys' light (haze, godrays, how much the light shapes the tone); straw (0..1) turns the
// grass's ramp to the snow keys' straw. snow is the snow's own ramp at this hour.
export function keyAt(P, hour, winter = 0, straw = 0) {
  const h = ((hour % 24) + 24) % 24
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++
  const a = KEYS[i], b = KEYS[i + 1]
  const t = smooth((h - a.h) / Math.max(b.h - a.h, 1e-6))
  const val = (k) => (k.day ? { palette: P.palette, bg: P.bg, rayCol: P.rays.color, shade: 1, rays: 1 } : k)
  const A = val(a), B = val(b)
  const key = {
    name: t < 0.5 ? a.name : b.name,
    palette: A.palette.map((c, j) => mixHex(c, B.palette[j], t)),
    bg: mixHex(A.bg, B.bg, t),
    rayCol: mixHex(A.rayCol, B.rayCol, t),
    shade: A.shade + (B.shade - A.shade) * t,
    rays: A.rays + (B.rays - A.rays) * t,
    snow: null,
  }
  if (winter <= 0 && straw <= 0) return key
  // the snow keys share the hours (and so i and t) with the summer ones
  const wa = WINTER[i], wb = WINTER[i + 1]
  const W = {
    snow: wa.snow.map((c, j) => mixHex(c, wb.snow[j], t)),
    straw: wa.straw.map((c, j) => mixHex(c, wb.straw[j], t)),
    bg: mixHex(wa.bg, wb.bg, t),
    rayCol: mixHex(wa.rayCol, wb.rayCol, t),
    shade: wa.shade + (wb.shade - wa.shade) * t,
    rays: wa.rays + (wb.rays - wa.rays) * t,
  }
  return {
    name: winter > 0.5 ? `snow, ${t < 0.5 ? wa.name : wb.name}` : key.name,
    palette: key.palette.map((c, j) => mixHex(c, W.straw[j], straw)),
    bg: mixHex(key.bg, W.bg, winter),
    rayCol: mixHex(key.rayCol, W.rayCol, winter),
    shade: key.shade + (W.shade - key.shade) * winter,
    rays: key.rays + (W.rays - key.rays) * winter,
    snow: W.snow,
  }
}

export const clock = (hour) => {
  const m = Math.floor((((hour % 24) + 24) % 24) * 60 + 1e-6)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
