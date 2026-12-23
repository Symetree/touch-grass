// Time of day: the sun's path, and the light of each part of the day, blended by the hour.
//
// An hour is two lights, and they light everything in the scene (shaders: LIGHT, leafLit, coverCol):
//   sunL  the sun's (at night the moon's): it falls from one side, on what faces it, and comes through leaves
//   skyL  the sky's: it falls from everywhere, on whatever lies open to it, and is all that is left in the shade
// They are amounts of light (red, green, blue), not colours on the screen. Whatever they fall on takes them by its
// own colour, which is the same all day, and the last step puts the light on the screen as film would (film()).
// So no hour has a palette, and no shade is painted: it is what is left where the sun doesn't reach, as deep as
// the sky is weak beside the sun. The two were read off a painting of an overgrown station on a summer evening
// (README, "The light"): a golden sun some fifteen times as strong as a sky of deep teal.
//  - midday: the tuned light itself (P.light.sun, P.light.sky; not stored here), already a warm one: the whole day
//    leans toward the golden hours
//  - low sun: the most contrast of the day, gold in the morning, deeper gold in the evening, amber at sunset,
//    over the same teal shade
//  - first light, afterglow and blue hour: the sun is weak or gone and the sky has most of the say: soft, close in
//    tone, never grey
//  - night: the moon's light is the sun's own white, but the eye goes to rods (the Purkinje shift): painters
//    render it as a calm blue-green. It is painted as moonlight, not as darkness, with crisp moon shadows and
//    warm fireflies

// What else an hour sets: bg (the colour of the far distance), mist (x the distance haze's density; it also starts
// nearer), haze (x P.air.haze: how much of the light hangs in the air), shade (how much of the light in that haze
// is the sun's own, broken by the shadows in it: low where the light is diffuse), rays (x the godrays: morning
// haze carries beams best) and rayCol (their colour, and the glints'), fire (the share of the fireflies that
// are out), sparkle (glints on snow and sand, 0..1).
export const KEYS = [
  { h: 0, name: 'night', sunL: [0.58, 1.05, 1.65], skyL: [0.035, 0.105, 0.2], shade: 0.88, rays: 0.5, rayCol: '#b2e2e7', bg: '#072d3e', mist: 1.1, haze: 0.4, fire: 1, sparkle: 1 },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', sunL: [2.6, 1.75, 1.2], skyL: [0.34, 0.54, 0.74], shade: 0.34, rays: 0.45, rayCol: '#f5d5ac', bg: '#93b4a0', mist: 1.4, haze: 0.7, fire: 0.2, sparkle: 0.6 },
  { h: 6.7, name: 'morning gold', sunL: [8.2, 5.3, 2.7], skyL: [0.1, 0.37, 0.64], shade: 0.92, rays: 1.5, rayCol: '#ffe49e', bg: '#d3d19c', mist: 1.35, haze: 0.55, fire: 0, sparkle: 0.5 },
  { h: 10, name: 'midday', day: true },
  { h: 15, name: 'midday', day: true },
  { h: 17.5, name: 'evening gold', sunL: [8.2, 5.1, 2.7], skyL: [0.09, 0.36, 0.6], shade: 0.94, rays: 1.4, rayCol: '#ffd488', bg: '#d7bf7c', mist: 1.15, haze: 0.48, fire: 0, sparkle: 0.5 },
  { h: 18.5, name: 'sunset', sunL: [6.6, 3.9, 2], skyL: [0.115, 0.31, 0.56], shade: 0.9, rays: 1, rayCol: '#f8c385', bg: '#d4a46a', mist: 1.2, haze: 0.5, fire: 0, sparkle: 0.6 },
  { h: 18.95, name: 'afterglow', sunL: [3, 1.65, 1], skyL: [0.22, 0.33, 0.54], shade: 0.55, rays: 0.6, rayCol: '#f8ce9a', bg: '#8d835d', mist: 1.2, haze: 0.5, fire: 0.25, sparkle: 0.7 },
  { h: 19.4, name: 'blue hour', sunL: [0.6, 0.7, 0.82], skyL: [0.14, 0.32, 0.54], shade: 0.38, rays: 0.4, rayCol: '#b1dccd', bg: '#265d6f', mist: 1.15, haze: 0.45, fire: 0.65, sparkle: 0.8 },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of KEYS) if (k.same !== undefined) Object.assign(k, { ...KEYS[k.same], h: k.h, name: k.name })

// Snow (P.snow): the same hours over a snowfield. Snow sends back nearly all the light it gets, so the picture is
// exposed for it: both lights are weaker here than over grass, and the sky counts for more beside the sun. The lit
// snow is cream, gold when the sun is low; its shade is a soft blue with only a breath of violet in it, the most of
// it where the last sun and the sky meet.
export const WINTER = [
  { h: 0, name: 'night', sunL: [0.27, 0.355, 0.56], skyL: [0.057, 0.081, 0.18], shade: 0.92, rays: 0.4, rayCol: '#b3e1ec', bg: '#0b344b', mist: 1.1, haze: 0.22, fire: 0, sparkle: 1 },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', sunL: [1.6, 1, 0.62], skyL: [0.3, 0.37, 0.58], shade: 0.6, rays: 0.35, rayCol: '#f5d9b2', bg: '#8db2bb', mist: 1.15, haze: 0.33, fire: 0, sparkle: 0.7 },
  { h: 6.7, name: 'morning gold', sunL: [3.8, 2.75, 1.65], skyL: [0.245, 0.375, 0.64], shade: 1, rays: 1.4, rayCol: '#fbe2bd', bg: '#e8d5b6', mist: 1.1, haze: 0.3, fire: 0, sparkle: 0.9 },
  { h: 10, name: 'midday', sunL: [3.1, 2.7, 2.05], skyL: [0.36, 0.52, 0.82], shade: 1.05, rays: 0.9, rayCol: '#fdefcf', bg: '#d0e8de', mist: 0.9, haze: 0.17, fire: 0, sparkle: 1 },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', sunL: [4, 2.65, 1.45], skyL: [0.235, 0.365, 0.61], shade: 1.12, rays: 1.35, rayCol: '#fad8ac', bg: '#eac79f', mist: 1.05, haze: 0.26, fire: 0, sparkle: 0.9 },
  { h: 18.5, name: 'sunset', sunL: [3.8, 2.2, 1.15], skyL: [0.225, 0.32, 0.56], shade: 1, rays: 1, rayCol: '#f8c59d', bg: '#dba789', mist: 1.1, haze: 0.27, fire: 0, sparkle: 0.8 },
  { h: 18.95, name: 'afterglow', sunL: [1.45, 0.86, 0.52], skyL: [0.21, 0.29, 0.5], shade: 0.75, rays: 0.6, rayCol: '#f7cda6', bg: '#a38572', mist: 1.1, haze: 0.25, fire: 0, sparkle: 0.85 },
  { h: 19.4, name: 'blue hour', sunL: [0.21, 0.235, 0.33], skyL: [0.123, 0.172, 0.325], shade: 0.4, rays: 0.35, rayCol: '#b6e1e1', bg: '#34647b', mist: 1.1, haze: 0.24, fire: 0, sparkle: 0.9 },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of WINTER) if (k.same !== undefined) Object.assign(k, { ...WINTER[k.same], h: k.h, name: k.name })

// The Dunes (P.sand): the same hours over sand, which is bright too. Cream at noon, honey to amber when the sun is
// low; the shade is the sand's own colour under a blue sky, a dusky rose-brown with a breath of violet, and under
// the moon a violet grey. No godrays: the desert sky has no clouds to break the sun into beams. dust is the colour a
// dust haze or a sandstorm fills the distance with.
export const DESERT = [
  { h: 0, name: 'night', sunL: [0.28, 0.43, 1.02], skyL: [0.056, 0.089, 0.29], shade: 0.92, rays: 0, rayCol: '#b6e0e7', bg: '#072a39', dust: '#223e3c', mist: 1.1, haze: 0.18, fire: 0.3, sparkle: 0.5 },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', sunL: [1.9, 1.2, 0.72], skyL: [0.32, 0.37, 0.66], shade: 0.65, rays: 0, rayCol: '#f7d4ab', bg: '#a4ac90', dust: '#8d7e62', mist: 1.15, haze: 0.28, fire: 0.08, sparkle: 0.3 },
  { h: 6.7, name: 'morning gold', sunL: [4.3, 2.95, 1.7], skyL: [0.31, 0.38, 0.72], shade: 1.1, rays: 0, rayCol: '#ffe2a4', bg: '#e8d29e', dust: '#dbb37d', mist: 1.05, haze: 0.3, fire: 0, sparkle: 0.3 },
  { h: 10, name: 'midday', sunL: [3.5, 2.72, 1.7], skyL: [0.39, 0.45, 0.87], shade: 1.05, rays: 0, rayCol: '#fdf0cc', bg: '#ecdeb3', dust: '#e4c28e', mist: 0.85, haze: 0.14, fire: 0, sparkle: 0.25 },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', sunL: [4.3, 2.65, 1.3], skyL: [0.31, 0.35, 0.72], shade: 1.15, rays: 0, rayCol: '#ffd28a', bg: '#e8c180', dust: '#dfa86c', mist: 1, haze: 0.3, fire: 0, sparkle: 0.3 },
  { h: 18.5, name: 'sunset', sunL: [3.8, 2.05, 1], skyL: [0.3, 0.32, 0.65], shade: 1.05, rays: 0, rayCol: '#f8bd85', bg: '#d89d69', dust: '#c3855b', mist: 1.05, haze: 0.31, fire: 0, sparkle: 0.3 },
  { h: 18.95, name: 'afterglow', sunL: [2.4, 1.32, 0.72], skyL: [0.27, 0.295, 0.6], shade: 0.72, rays: 0, rayCol: '#f8c698', bg: '#a17f5d', dust: '#977253', mist: 1.05, haze: 0.25, fire: 0.08, sparkle: 0.35 },
  { h: 19.4, name: 'blue hour', sunL: [0.37, 0.39, 0.72], skyL: [0.155, 0.195, 0.47], shade: 0.4, rays: 0, rayCol: '#b9decd', bg: '#31606a', dust: '#486558', mist: 1.05, haze: 0.2, fire: 0.22, sparkle: 0.4 },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of DESERT) if (k.same !== undefined) Object.assign(k, { ...DESERT[k.same], h: k.h, name: k.name })

// The Marsh (P.marsh): the same hours among reeds and wet grass, in the Meadow's own light (but for the blue
// hour before dawn). What it adds is the open water, which is painted, not lit: cover is the water's own ramp
// (shade → light): a deep blue-teal where it is deep and shaded, through clear turquoise, up to the sky's own
// colour on its lit, reflecting face; with the sun low its light end turns to the gold of the sky. bed: the
// silt under the shallows (olive-brown, cooler and darker toward night). sky: the sky overhead, which the water
// reflects away from the horizon (bg is the haze at it). mistCol: what rain fills the distance with (grey-blue,
// a pale green-gold when the sun is low). The grass is the Meadow's, wet, so a little richer and deeper
// (marshGrass below).
export const MARSH = [
  { h: 0, name: 'night', shade: 0.95, rays: 0.4, rayCol: '#afdee5', bg: '#072d3e', bed: '#1b2424', sky: '#427485', mistCol: '#1f3c47',
    cover: ['#000a18', '#00111e', '#011924', '#04232e', '#082e37', '#0e3c43', '#1e5357', '#4d7b7b'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', sunL: [0.8, 0.9, 0.95], skyL: [0.26, 0.45, 0.62], shade: 0.36, rays: 0.3, rayCol: '#c7e0c1', bg: '#508587', bed: '#2c3130', sky: '#6a9ca7', mistCol: '#5e8286',
    cover: ['#011a2d', '#052739', '#0c3747', '#134754', '#1a5963', '#316e72', '#4c8281', '#6e9d95'] },
  { h: 6.7, name: 'morning gold', shade: 1.05, rays: 1.45, rayCol: '#fbdc94', bg: '#d3d19c', bed: '#4c4730', sky: '#e9d79b', mistCol: '#c7c6a9',
    cover: ['#0a2a32', '#143b41', '#214f4e', '#34665a', '#577f66', '#8f9d72', '#cdbf86', '#efdcac'] },
  { h: 10, name: 'midday', shade: 1, rays: 1.05, rayCol: '#f8ea92', bg: '#b9d8b5', bed: '#4d4b30', sky: '#8bcddb', mistCol: '#adc4be',
    cover: ['#0a2a32', '#113a41', '#1a4d50', '#266361', '#3a7c72', '#5f9c88', '#9dc3a6', '#d4e4c4'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.05, rays: 1.4, rayCol: '#ffd086', bg: '#d7bf7c', bed: '#4f402b', sky: '#f0c781', mistCol: '#c4c09c',
    cover: ['#0a2a32', '#143e45', '#1f5654', '#2f7064', '#578a6a', '#a8a46a', '#e6c27c', '#ffe2a2'] },
  { h: 18.5, name: 'sunset', shade: 1, rays: 0.8, rayCol: '#f8c289', bg: '#dab47c', bed: '#463c2c', sky: '#f2c286', mistCol: '#b9ab90',
    cover: ['#0a2530', '#14373d', '#1e4c4e', '#2a6460', '#47806f', '#8f9d72', '#deb880', '#ffdda2'] },
  { h: 18.95, name: 'afterglow', shade: 0.68, rays: 0.55, rayCol: '#f5cd98', bg: '#8f835c', bed: '#36322d', sky: '#d3a679', mistCol: '#8f8a78',
    cover: ['#021e30', '#072d3e', '#0f3e4c', '#18535c', '#226b6d', '#4f8478', '#a59f7f', '#e2bd90'] },
  { h: 19.4, name: 'blue hour', shade: 0.38, rays: 0.3, rayCol: '#b1dccd', bg: '#265d6f', bed: '#262b2d', sky: '#4f8395', mistCol: '#426770',
    cover: ['#011a2d', '#052739', '#0c3747', '#134754', '#1a5963', '#316e72', '#4c8281', '#6e9d95'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of MARSH) if (k.same !== undefined) Object.assign(k, { ...MARSH[k.same], h: k.h, name: k.name })
// The Stream: the Marsh's water, light and mist at every hour, but its grass is the Meadow's own
export const STREAM = MARSH.map((k) => ({ ...k, ownGrass: true }))

// The Marsh's weather. level: the share of the land the water stands over once it has settled (within
// about 15 s): after rain the pools sit low in their hollows, a downpour floods out over the grass
// around them. sun (1 clear .. low under rain cloud: the light flattens, shadows fade, the water greys
// toward steel), haze (the distance fills with the hour's mist), wind (× P.wind.strength; it roughens
// the water), rays (godrays), rain (how hard it falls: streaks in the air, splashes, rings on the
// water, veils far off), wet (how wet the grass and mud are: deeper in colour), glint (drops on the
// grass glinting in the sun), mist (low mist lying over the water, in wisps).
export const RAIN = [
  { key: 'after', name: 'after rain', level: 0.3, sun: 1, haze: 0, wind: 0.35, rays: 1, rain: 0, wet: 0.55, glint: 1, mist: 0.45 },
  { key: 'drizzle', name: 'drizzle', level: 0.4, sun: 0.7, haze: 0.12, wind: 0.6, rays: 0.35, rain: 0.15, wet: 0.6, glint: 0.3, mist: 0.6 },
  { key: 'rain', name: 'steady rain', level: 0.5, sun: 0.42, haze: 0.35, wind: 0.9, rays: 0.08, rain: 0.55, wet: 0.85, glint: 0.05, mist: 0.4 },
  { key: 'downpour', name: 'downpour', level: 0.6, sun: 0.22, haze: 0.8, wind: 1.6, rays: 0, rain: 1.2, wet: 1, glint: 0, mist: 0.2 },
]

// The Snowfield's weather. cover: the snow it leaves (0.58 patchy, half the straw showing .. 1 a blanket
// with tufts .. 1.35 deep, nearly all buried), which the cover settles to within about 10 s (× P.snow
// .change). The look: fall (flakes, share of P.snow
// .flakes), sun (1 clear .. low under cloud: the light flattens, shadows fade), woods (tree and mountain
// shadows), rays (godrays), haze (the distance whitens), wind (× P.wind.strength), skim (snow the wind
// lifts off the surface and carries low, share of P.snow.flakes).
export const WEATHER = [
  { key: 'clear', name: 'clear', cover: 0.58, fall: 0, skim: 0.06, sun: 1, woods: 1, rays: 1, haze: 0, wind: 0.5 },
  { key: 'flurries', name: 'flurries', cover: 0.8, fall: 0.12, skim: 0.1, sun: 0.85, woods: 0.85, rays: 0.6, haze: 0.06, wind: 0.8 },
  { key: 'snowfall', name: 'snowfall', cover: 1, fall: 0.5, skim: 0.12, sun: 0.45, woods: 0.35, rays: 0.1, haze: 0.35, wind: 1 },
  { key: 'blizzard', name: 'blizzard', cover: 1.35, fall: 1.2, skim: 0.5, sun: 0.2, woods: 0.12, rays: 0, haze: 1, wind: 2.2 },
]

// The Dunes' weather. sun (1 clear .. low in dust: the light flattens, the shadows fade), haze (the
// distance fills with warm dust), wind (× P.wind.strength), drift (streams of sand blowing over the
// surface and off the crests), grains (flying sand, share of P.sand.grains), lift (0 the grains hop
// low over the sand .. 1 much of it carried high as dust), shimmer (heat haze over the far sand at
// midday), fill (how fast the wind smooths a raked trail: × the trail clock), bury (how much loose sand
// the wind has heaped over the dune grass: 0 settled, more grass showing .. 1 drifted over it; settles
// within about 10 s), rain (how hard it falls: it fills the oasis, which dries again after).
export const DUST = [
  { key: 'calm', name: 'calm', sun: 1, haze: 0, wind: 0.3, drift: 0, grains: 0, lift: 0, shimmer: 1, fill: 0.04, bury: 0, rain: 0 },
  { key: 'breezy', name: 'breezy', sun: 1, haze: 0.05, wind: 1.2, drift: 1, grains: 0.3, lift: 0, shimmer: 0.25, fill: 1, bury: 0.5, rain: 0 },
  { key: 'haze', name: 'dust haze', sun: 0.6, haze: 0.55, wind: 0.7, drift: 0.3, grains: 0.06, lift: 0.5, shimmer: 0, fill: 0.4, bury: 0.25, rain: 0 },
  { key: 'storm', name: 'sandstorm', sun: 0.25, haze: 1, wind: 2.4, drift: 1.8, grains: 1, lift: 0.75, shimmer: 0, fill: 3, bury: 1, rain: 0 },
  // a rare desert rain: heavy, under grey cloud, the wind dropped and the sand laid by the wet
  { key: 'rain', name: 'rain', sun: 0.4, haze: 0.3, wind: 0.7, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.1, bury: 0.2, rain: 0.6 },
]

// ---- colour in OKLab, so blends between keys stay clean instead of going muddy ----------------------
export const hexRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) }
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

// ---- light on a thing, as the shaders have it (LIGHT) -------------------------------------------------
// film() puts light on the screen, and a thing's own colour is its hex squared
const film = (l) => Math.sqrt(1 - Math.exp(-Math.max(l, 0)))
// What a thing looks like from the deepest shade to the full sun, as a ramp of 8 colours, for what reads a
// single number for its light (petals and lily pads, snowflakes and blown sand, the panel's swatches): stops,
// its own colours over the same span; fill, how much of the sky's light the shade still has
export function litRamp(stops, sun, sky, fill = 0.35) {
  return stops.map((hex, j) => {
    const t = j / (stops.length - 1), s = Math.pow(t, 1.6), a = fill + (1 - fill) * t
    return rgbHex(hexRgb(hex).map((c, i) => film(c * c * (sun[i] * s + sky[i] * a))))
  })
}
// the same, k times as light
export const lighter = (hex, k) => rgbHex(hexRgb(hex).map((c) => c * Math.sqrt(k)))

const smooth = (t) => t * t * (3 - 2 * t)
const D2R = Math.PI / 180

// What grows on each map, in its own colours from root to tip: the Meadow's is P.palette, the Snowfield's is
// winter straw, the Dunes' a dry grey-green running up into straw. (Both stand on ground far brighter than turf,
// and the picture is exposed for that, so they are paler here than they'd be in the Meadow.)
export const LEAVES = {
  snow: ['#4a3c31', '#594839', '#6a5642', '#7c664d', '#8e775a', '#a18a69', '#b39d7a', '#c4b08c'],
  dunes: ['#3f4331', '#485039', '#525d40', '#5e6b48', '#6c7a51', '#7d895b', '#919869', '#a6a67a'],
}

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

// the key at `hour`: { sunL, skyL (the hour's two lights), palette (what grows, in its own colours), bg, rayCol,
// dust, shade, rays, mist, haze, fire, sparkle, name, cover (the water's ramp) }. A map's own keys (keys: WINTER or
// DESERT, label its name): winter (0..1) brings in their light, straw (0..1) turns the grass to what grows there
// (LEAVES).
const NUM = ['shade', 'rays', 'mist', 'haze', 'fire', 'sparkle']
const HEX = ['bg', 'rayCol', 'dust']
const RAMP = ['cover']
const LIGHT = ['sunL', 'skyL']
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
function blend(A, B, t) {
  const o = {}
  for (const k of NUM) if (A[k] !== undefined) o[k] = A[k] + (B[k] - A[k]) * t
  for (const k of HEX) if (A[k]) o[k] = mixHex(A[k], B[k], t)
  for (const k of RAMP) if (A[k]) o[k] = A[k].map((c, j) => mixHex(c, B[k][j], t))
  for (const k of LIGHT) if (A[k] && B[k]) o[k] = mix3(A[k], B[k], t)
  return o
}
export function keyAt(P, hour, winter = 0, straw = 0, keys = WINTER, label = 'snow') {
  const h = ((hour % 24) + 24) % 24
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++
  const a = KEYS[i], b = KEYS[i + 1]
  const t = smooth((h - a.h) / Math.max(b.h - a.h, 1e-6))
  // midday is the tuned light itself
  const val = (k) => (k.day ? { sunL: P.light.sun, skyL: P.light.sky, bg: P.bg, rayCol: P.rays.color, shade: 1, rays: 1, mist: 1, haze: 0.5, fire: 0, sparkle: 0.5 } : k)
  const key = { name: t < 0.5 ? a.name : b.name, palette: P.palette, cover: null, dust: null, ...blend(val(a), val(b), t) }
  if (winter <= 0 && straw <= 0) return key
  // a map's keys share the hours (and so i and t) with the summer ones
  const wa = keys[i], wb = keys[i + 1]
  const W = blend(wa, wb, t)
  // the Marsh grows the Meadow's grass, wet (and the Stream the same, as it is)
  const leaves = LEAVES[label] ?? (wa.ownGrass ? P.palette : P.palette.map(marshGrass))
  const extra = (k) => (wa[k] ? mixHex(wa[k], wb[k], t) : null)
  const out = { name: winter > 0.5 ? `${label}, ${t < 0.5 ? wa.name : wb.name}` : key.name, cover: W.cover, dust: W.dust ?? null }
  out.palette = P.palette.map((c, j) => mixHex(c, leaves[j], straw))
  // (a map lights its own hours, or has the summer's: the Marsh's light is the Meadow's but for its blue hour
  // before dawn)
  for (const k of LIGHT) out[k] = mix3(key[k], mix3(wa[k] ?? val(a)[k], wb[k] ?? val(b)[k], t), winter)
  // what a map's keys leave out (the Marsh's: the mist, the haze, the fireflies...) is the summer's
  for (const k of NUM) out[k] = key[k] + ((W[k] ?? key[k]) - key[k]) * winter
  for (const k of ['bg', 'rayCol']) out[k] = mixHex(key[k], W[k] ?? key[k], winter)
  // the Marsh's water: the silt under it, the sky it mirrors, the colour rain fills the distance with
  for (const k of ['bed', 'sky', 'mistCol']) out[k] = extra(k)
  return out
}

// The Marsh's grass: the summer's, wet. Rain deepens colour (painters see the countryside's greens
// intensify in it), so it is a touch lower and richer, and its greens a hair cooler: the meadow's own
// grass on a grey day, not a new one.
export function marshGrass(hex) {
  const [L, a, b] = oklab(hex)
  const h0 = Math.atan2(b, a) / D2R, g = 1 - smooth(Math.min(1, Math.max(0, ((((h0 % 360) + 360) % 360) - 170) / 50)))
  const c = Math.hypot(a, b) * (1 + 0.04 * g), h = (h0 + 2.5 * g) * D2R
  return fromOklab([L * 0.97, c * Math.cos(h), c * Math.sin(h)])
}

// The oasis's lush grass: the Meadow's own, a little drier
export const lush = (summer) => summer.map((c, i) => lighter(mixHex(c, LEAVES.dunes[i], 0.3), 1.1))

export const clock = (hour) => {
  const m = Math.floor((((hour % 24) + 24) % 24) * 60 + 1e-6)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
