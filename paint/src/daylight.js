// Time of day: the sun's path and a colour key for each part of the day, blended by the hour.
//
// The ramp keeps its structure at every hour (shade → light, hue-shifting as it lightens). The keys
// move its two ends with the light (see README, "Time of day"). Like the midday look (ref5: deep
// teal shade under lemon-lime sun) they keep the shade deep and the lights high, so the golden hours
// read as the same painting in another light rather than a flatter one:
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
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 1.4, rayCol: '#f6d68e', bg: '#9fb0b0',
    palette: ['#122a38', '#1a4038', '#2a5a3a', '#4c7a36', '#86a03e', '#bdc054', '#e2d26c', '#f8e49a'] },
  { h: 10, name: 'midday', day: true },
  { h: 15, name: 'midday', day: true },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.3, rayCol: '#ffc57a', bg: '#c09470',
    palette: ['#142838', '#1d4040', '#2f5a40', '#557636', '#8c943c', '#c4a748', '#e8bc5c', '#fcd488'] },
  { h: 18.5, name: 'sunset', shade: 1.1, rays: 0.6, rayCol: '#ffb08a', bg: '#b07a78',
    palette: ['#1a1a35', '#2a2c48', '#44454f', '#62604e', '#8a7a4e', '#b98d58', '#e2a062', '#f8bf86'] },
  { h: 19.4, name: 'blue hour', shade: 0.45, rays: 0.15, rayCol: '#d8a8b8', bg: '#3f4a78', palette: ['#121630', '#1a2444', '#233352', '#2d455c', '#3a5664', '#4c676c', '#657975', '#838b82'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of KEYS) if (k.same !== undefined) Object.assign(k, { ...KEYS[k.same], h: k.h, name: k.name })

// Snow (P.snow): the same hours keyed for a snowfield, from the three snow references. cover is the
// snow's own ramp (shade → light): shade a blue that turns violet at low sun and never greys toward
// black, light a cream that never reaches paper white; it hue-shifts as it lightens like the grass's
// (midday: blue-grey → blue-white, ref 1; morning: ultramarine → cream, ref 2; evening: periwinkle →
// lavender → mauve → peach → gold, ref 3). grass is the grass's ramp once the snow has turned it:
// dry straw-tan in the light (ref 1's tufts), cooling to the snow's blue in the shade. Midday is keyed
// here too, as snow has no tuned look of its own.
export const WINTER = [
  { h: 0, name: 'night', shade: 0.55, rays: 0, rayCol: '#a8c0d0', bg: '#16243a',
    cover: ['#17233a', '#1f2d47', '#293a56', '#344866', '#405775', '#4e6783', '#5e7890', '#70899d'],
    grass: ['#0d1422', '#131c2c', '#1b2535', '#252f3e', '#303947', '#3c4450', '#494f58', '#575b61'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.4, rays: 0.2, rayCol: '#c8c0e0', bg: '#4a5788',
    cover: ['#2b3468', '#37427b', '#45528d', '#56639b', '#6a75a7', '#7f88b1', '#959bb8', '#aaadbf'],
    grass: ['#161b35', '#222943', '#30364f', '#3f4359', '#504f61', '#625c69', '#756b71', '#887a7a'] },
  { h: 6.7, name: 'morning gold', shade: 1.0, rays: 1.3, rayCol: '#ffe2a8', bg: '#8f98d0',
    cover: ['#33449e', '#4054bd', '#5165cf', '#6c7bd2', '#9799cc', '#c4b8c4', '#e8d6bd', '#f8ebca'],
    grass: ['#3a4280', '#544f8c', '#73618f', '#957589', '#b48b84', '#cda383', '#e3b986', '#f1cd97'] },
  { h: 10, name: 'midday', shade: 1.0, rays: 0.7, rayCol: '#f4ecd2', bg: '#a7c0e0',
    cover: ['#4e5b84', '#64739e', '#8492b8', '#a6b0cc', '#c4cbdf', '#dadfec', '#e9edf3', '#f4f3ec'],
    grass: ['#4a4b6a', '#655c70', '#857070', '#a5846f', '#bd9874', '#cfab7c', '#ddbc88', '#e9cb9c'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.2, rayCol: '#ffcf8a', bg: '#c4a2b2',
    cover: ['#4b5596', '#5f6cb0', '#7680bd', '#938cb7', '#b29cb5', '#cfabae', '#ebc2a4', '#fbdca0'],
    grass: ['#3e3d66', '#5a4f72', '#7b6276', '#9c7672', '#bb8c6e', '#d4a46f', '#e7bb78', '#f4cf8a'] },
  { h: 18.5, name: 'sunset', shade: 0.85, rays: 0.8, rayCol: '#ffb39a', bg: '#ad86a4',
    cover: ['#463f86', '#5a529c', '#7464ab', '#9277ae', '#b18aab', '#cd9ca6', '#e5af9f', '#f4c09c'],
    grass: ['#38345f', '#4f466c', '#6c5872', '#8c6b73', '#ad7e72', '#c99272', '#dfa676', '#ecb983'] },
  { h: 19.4, name: 'blue hour', same: 2 },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of WINTER) if (k.same !== undefined) Object.assign(k, { ...WINTER[k.same], h: k.h, name: k.name })

// The Dunes (P.sand): the same hours keyed for sand, after how painters and photographers describe dune
// light (README, "The Dunes"). Sunlit sand is warm and the shade is lit by the sky, so it turns cool:
// cover is the sand's ramp from a violet-blue shade through mauve and rose to ochre, apricot and a
// cream that never reaches paper white. Midday bleaches it (pale, low contrast: shade lavender-grey,
// light cream); the golden hours carry the most colour and contrast (ultramarine-violet shade, apricot
// and amber light), the evening redder than the morning, then a rosy sunset; after sunset the sky fills
// it all with blue. grass is the dune grass: a dry sage that turns straw in the light. No godrays: the
// desert sky has no clouds to break the sun into beams. dust is the colour a dust haze or a sandstorm
// fills the distance with.
export const DESERT = [
  { h: 0, name: 'night', shade: 0.55, rays: 0, rayCol: '#a8c0d0', bg: '#141c33', dust: '#2b2d43',
    cover: ['#161d36', '#1d2642', '#26304f', '#303b5b', '#3b4766', '#475370', '#545f79', '#626b82'],
    grass: ['#0b1521', '#111d2b', '#182534', '#212e3e', '#2b3746', '#36414f', '#424b57', '#4e5560'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.4, rays: 0, rayCol: '#c8c0e0', bg: '#4f5584', dust: '#6b6486',
    cover: ['#2b2f63', '#373d74', '#474d84', '#5a5c8f', '#6e6b97', '#837a9c', '#97899f', '#a998a2'],
    grass: ['#162541', '#20324e', '#2d3e58', '#3c4b5f', '#4e5866', '#61646b', '#736f71', '#857c77'] },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 0, rayCol: '#ffd9a0', bg: '#b9a7b4', dust: '#d6a780',
    cover: ['#4f5496', '#6762a2', '#8772a4', '#a6839d', '#c3978f', '#dcad8a', '#ebc595', '#f5dab0'],
    grass: ['#2f4c7b', '#475f84', '#627083', '#81837e', '#a19279', '#c3a37a', '#e0b684', '#f6cc97'] },
  { h: 10, name: 'midday', shade: 0.85, rays: 0, rayCol: '#f6e8c8', bg: '#d8cbb6', dust: '#d4b08a',
    cover: ['#7d7ea6', '#9590b0', '#ac9fae', '#c2aea8', '#d3bda6', '#e0caa9', '#ead6b2', '#f2e1bf'],
    grass: ['#566783', '#697685', '#7e8684', '#979580', '#afa27f', '#c5af83', '#d8bd90', '#e8cba1'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.2, rays: 0, rayCol: '#ffc480', bg: '#d0a28c', dust: '#d89c6e',
    cover: ['#4d4a8e', '#6a5b96', '#8b6b96', '#ab7d8e', '#c8907f', '#dfa678', '#edbd82', '#f6d29e'],
    grass: ['#314577', '#4b5982', '#696b80', '#8a7e78', '#ac8f73', '#cba174', '#e6b67f', '#facb94'] },
  { h: 18.5, name: 'sunset', shade: 0.9, rays: 0, rayCol: '#ffb090', bg: '#a98093', dust: '#bb867a',
    cover: ['#3f377c', '#5a4588', '#7a548c', '#9b6489', '#ba7682', '#d48a7b', '#e6a079', '#f1b783'],
    grass: ['#293866', '#414972', '#5b5a78', '#7a6d79', '#9b8276', '#b99676', '#d3a97d', '#e6bb8e'] },
  { h: 19.4, name: 'blue hour', same: 2 },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of DESERT) if (k.same !== undefined) Object.assign(k, { ...DESERT[k.same], h: k.h, name: k.name })

// The Marsh (P.marsh): the same hours keyed for open water among reeds and wet grass. cover is the
// water's own ramp (shade → light): a deep blue-teal where it is deep and shaded, through clear turquoise, up to
// the sky's own colour on its lit, reflecting face; at golden hour its light end turns to the gold sky and
// at sunset to rose. bed: the silt under the shallows (olive-brown, cooler and darker toward night). sky:
// the sky overhead, which the water reflects away from the horizon (bg is the haze at it). mist: what
// rain fills the distance with (grey-blue, warming at the golden hours). The grass has no ramp of its own
// here: it is the Meadow's at every hour, turned a little cooler and richer (marshGrass below).
export const MARSH = [
  { h: 0, name: 'night', shade: 0.55, rays: 0, rayCol: '#a8c0d0', bg: '#13233a', bed: '#151b1e', sky: '#283b56', mist: '#2a3446',
    cover: ['#0a1420', '#0e1b2a', '#132434', '#192e3e', '#203948', '#294452', '#34505c', '#415d68'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.4, rays: 0.2, rayCol: '#c8c8e0', bg: '#48608a', bed: '#2b2c3a', sky: '#6a7aa8', mist: '#5e6a8a',
    cover: ['#141a36', '#1b2645', '#233352', '#2c425f', '#38526b', '#486377', '#5c7584', '#748892'] },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 1.4, rayCol: '#f6d68e', bg: '#a6b4b2', bed: '#4a4630', sky: '#e8cc92', mist: '#b8b4a6',
    cover: ['#10293a', '#133c4a', '#175258', '#1f6a68', '#3a8478', '#6e9a80', '#a8aa80', '#d8c08e'] },
  { h: 10, name: 'midday', shade: 1, rays: 1, rayCol: '#f7e98a', bg: '#a3c2bc', bed: '#4b4a30', sky: '#86bcd4', mist: '#a7b4b8',
    cover: ['#0b2a3a', '#0e3d4c', '#12545f', '#177073', '#20908c', '#3aaca4', '#6fc6b8', '#ace2d2'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.3, rayCol: '#ffc57a', bg: '#c09a7a', bed: '#4e3e2c', sky: '#f0be84', mist: '#b29a8a',
    cover: ['#122838', '#163b48', '#1c5052', '#2a6660', '#4c7c68', '#84906a', '#bf9e6c', '#e8b67c'] },
  { h: 18.5, name: 'sunset', shade: 1.1, rays: 0.6, rayCol: '#ffb08a', bg: '#b07a78', bed: '#3e3036', sky: '#e8a296', mist: '#9a7e88',
    cover: ['#1a1a35', '#232a46', '#2e3b52', '#40495a', '#5e5a66', '#86687a', '#b47c86', '#e0a093'] },
  { h: 19.4, name: 'blue hour', same: 2 },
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
// water, veils far off), wet (how wet the grass and mud are: deeper in colour), mist (low mist lying
// over the water, in wisps).
export const RAIN = [
  { key: 'after', name: 'after rain', level: 0.3, sun: 1, haze: 0, wind: 0.35, rays: 1, rain: 0, wet: 0.55, mist: 0.45 },
  { key: 'drizzle', name: 'drizzle', level: 0.4, sun: 0.7, haze: 0.12, wind: 0.6, rays: 0.35, rain: 0.15, wet: 0.6, mist: 0.6 },
  { key: 'rain', name: 'steady rain', level: 0.5, sun: 0.42, haze: 0.35, wind: 0.9, rays: 0.08, rain: 0.55, wet: 0.85, mist: 0.4 },
  { key: 'downpour', name: 'downpour', level: 0.6, sun: 0.22, haze: 0.8, wind: 1.6, rays: 0, rain: 1.2, wet: 1, mist: 0.2 },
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
// within about 10 s), rain (how hard it falls), pool (the share of the land in view its puddles stand
// over once they have filled; they dry again after).
export const DUST = [
  { key: 'calm', name: 'calm', sun: 1, haze: 0, wind: 0.3, drift: 0, grains: 0, lift: 0, shimmer: 1, fill: 0.04, bury: 0, rain: 0 },
  { key: 'breezy', name: 'breezy', sun: 1, haze: 0.05, wind: 1.2, drift: 1, grains: 0.3, lift: 0, shimmer: 0.25, fill: 1, bury: 0.5, rain: 0 },
  { key: 'haze', name: 'dust haze', sun: 0.6, haze: 0.55, wind: 0.7, drift: 0.3, grains: 0.06, lift: 0.5, shimmer: 0, fill: 0.4, bury: 0.25, rain: 0 },
  { key: 'storm', name: 'sandstorm', sun: 0.25, haze: 1, wind: 2.4, drift: 1.8, grains: 1, lift: 0.75, shimmer: 0, fill: 3, bury: 1, rain: 0 },
  // a rare desert rain, in three strengths: under grey cloud, the wind dropped and the sand laid by the wet
  { key: 'drizzle', name: 'drizzle', sun: 0.7, haze: 0.12, wind: 0.6, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.2, bury: 0.3, rain: 0.15, pool: 0.025 },
  { key: 'rain', name: 'rain', sun: 0.42, haze: 0.3, wind: 0.8, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.1, bury: 0.2, rain: 0.55, pool: 0.07 },
  { key: 'downpour', name: 'downpour', sun: 0.28, haze: 0.45, wind: 1, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.05, bury: 0.15, rain: 1, pool: 0.14 },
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

// ---- the sun and the moon --------------------------------------------------------------------------
// Both cross the sky as they really do: each on a circle round the sky's pole, which stands behind the
// noon sun's back at the height of the latitude (the usual formulas: sin el = sin lat sin dec + cos lat
// cos dec cos H). They rise on one side, stand highest half way (the sun at 12:30, the full moon at 0:30)
// and set on the other, always turning the same way, so shadows sweep once across by day and once by
// night: they never turn back or go round.
//  - The day is 13 hours long, 6:00 to 19:00 (as the colour keys are). That and the sun's height at noon
//    fix the latitude and the sun's declination (tan lat x tan dec = -cos of half a day). At 12:00 the
//    sun stands exactly at the tuned azimuth and elevation (P.light), so midday is the tuned look.
//  - The moon is always full, so it stands opposite the sun: it rises as the sun sets and sets as it
//    rises. P.light.moonEl is its height at its highest. In winter (low: the sun's height as a share of
//    summer's) the sun runs low and the moon stays up longer, as they do.
//  - Only one of them lights the land. The sun's light (k) fades out over its last few degrees, and the
//    moon's comes up only once it has climbed clear of the horizon and the sky is dark. In between, in the
//    blue hours, there is only the light of the sky, from all round: no shadows, and nothing to see as
//    the light passes from one to the other. (The light used to swing from the sun to a moon fixed in the
//    sky, 126 degrees in the hour before sunrise, high over the land all the way.)
const RISE = 6, SET = 19, NOON = (RISE + SET) / 2
const tand = (d) => Math.tan(d * D2R)
const HALF_DAY = -Math.cos(((SET - RISE) / 2) * 15 * D2R) // tan lat x tan dec, for a day this long
// the sun's declination for a height at noon of el degrees (the latitude is then 90 - el + dec)
function declination(el) {
  let a = 0, b = Math.min(el, 45)
  for (let i = 0; i < 30; i++) { const d = (a + b) / 2; if (tand(90 - el + d) * tand(d) < HALF_DAY) a = d; else b = d }
  return (a + b) / 2
}
// where a body of declination dec stands, h hours after it was highest, at latitude lat: [elevation,
// azimuth from noon's], degrees
function onCircle(lat, dec, h) {
  const H = h * 15 * D2R, f = lat * D2R, d = dec * D2R
  const up = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H)
  const toNoon = Math.sin(f) * Math.cos(d) * Math.cos(H) - Math.cos(f) * Math.sin(d), on = Math.cos(d) * Math.sin(H)
  return [Math.asin(Math.min(1, Math.max(-1, up))) / D2R, Math.atan2(on, toNoon) / D2R]
}
const dirTo = (el, az, out) => out.set(Math.cos(el * D2R) * Math.cos(az * D2R), Math.sin(el * D2R), Math.cos(el * D2R) * Math.sin(az * D2R))
const step = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))))
// The sky's lights at `hour`, into out = { sun, moon, light: Vector3s }:
//  sun, moon: where they really stand (below the horizon too); sunEl, moonEl: how high, degrees
//  light: the way to whichever lights the land now (never lower than 4 degrees, so its shadows stay on the map)
//  k: how strong that direct light is (0 in the blue hours); lvl: the sine of its height, passing
//  smoothly from the one to the other, for how high the light lies on the ramp; night: 1 the moon's
// low (0..1): the winter sun's height as a share of the summer one's
export function skyAt(P, hour, out, low = 1) {
  const L = P.light, at12 = L.sunEl * low
  // (its height at its highest, half an hour after 12:00, from its height at 12:00)
  let top = at12, dec = 0
  for (let i = 0; i < 3; i++) { dec = declination(top); top += at12 - onCircle(90 - top + dec, dec, 12 - NOON)[0] }
  dec = declination(top)
  const lat = 90 - top + dec, az0 = L.sunAz - onCircle(lat, dec, 12 - NOON)[1]
  const since = (h) => ((((h + 12) % 24) + 24) % 24) - 12
  const [sEl, sAz] = onCircle(lat, dec, since(hour - NOON))
  const [mEl, mAz] = onCircle(lat, L.moonEl - (90 - lat), since(hour - NOON - 12))
  dirTo(sEl, az0 + sAz, out.sun)
  dirTo(mEl, az0 + mAz, out.moon)
  const kSun = step(-1.5, 4.5, sEl), kMoon = step(4, 11, mEl) * step(-4.5, -9, sEl)
  const moon = sEl < -2.5
  dirTo(Math.max(4, moon ? mEl : sEl), az0 + (moon ? mAz : sAz), out.light)
  const w = step(-0.5, -9, sEl), y = (el) => Math.sin(Math.max(4, el) * D2R)
  out.sunEl = sEl
  out.moonEl = mEl
  out.k = moon ? kMoon : kSun
  out.lvl = y(sEl) * (1 - w) + y(mEl) * w
  out.night = moon ? 1 : 0
  return out
}

// The sky's own colours through the day (shaders: SKY): zen overhead, hor round the horizon, glow the
// horizon under the sun, anti the band over the horizon across from it. A soft gradient, lighter toward
// the horizon, as painters lay it; what makes it turn with the sun is the last two:
//  - glow gathers toward the sun, widest and strongest when it is low (glowK), peach before sunrise, gold,
//    then orange and rose, and stays over the place it set through the blue hour
//  - anti, at dusk and dawn: across from the sun the sky turns a dusty rose over a blue-grey foot (the
//    belt of Venus over the Earth's own shadow), as strong as antiK
// stars come out with the night.
export const SKY = [
  { h: 0, zen: '#0e1930', hor: '#25364f', glow: '#2c4058', anti: '#25364f', glowK: 0, antiK: 0, stars: 1 },
  { h: 4.8, same: 0 },
  { h: 5.6, zen: '#3d4c7c', hor: '#8f8cae', glow: '#f2ac8c', anti: '#a78bab', glowK: 0.8, antiK: 0.7, stars: 0.15 },
  { h: 6.7, zen: '#7ca4c8', hor: '#dcd4bc', glow: '#ffdf9c', anti: '#bdb4c8', glowK: 0.9, antiK: 0.4, stars: 0 },
  { h: 10, zen: '#68a6cc', hor: '#c4dcda', glow: '#f4f0d4', anti: '#b8d2d8', glowK: 0.35, antiK: 0, stars: 0 },
  { h: 15, same: 4 },
  { h: 17.5, zen: '#7f9cb8', hor: '#e4c6a0', glow: '#ffcc80', anti: '#b2a6b8', glowK: 0.9, antiK: 0.35, stars: 0 },
  { h: 18.5, zen: '#686a9c', hor: '#d89a8e', glow: '#ffa462', anti: '#ae86a8', glowK: 1, antiK: 0.7, stars: 0 },
  { h: 19.4, zen: '#303c6a', hor: '#6c648e', glow: '#e88c74', anti: '#7a6490', glowK: 0.8, antiK: 0.6, stars: 0.3 },
  { h: 20.6, same: 0 },
  { h: 24, same: 0 },
]
for (const k of SKY) if (k.same !== undefined) Object.assign(k, { ...SKY[k.same], h: k.h })
export function skyKeyAt(hour) {
  const h = ((hour % 24) + 24) % 24
  let i = 0
  while (i < SKY.length - 2 && SKY[i + 1].h <= h) i++
  const a = SKY[i], b = SKY[i + 1], t = smooth((h - a.h) / Math.max(b.h - a.h, 1e-6)), out = {}
  for (const c of ['zen', 'hor', 'glow', 'anti']) out[c] = mixHex(a[c], b[c], t)
  for (const c of ['glowK', 'antiK', 'stars']) out[c] = a[c] + (b[c] - a[c]) * t
  return out
}

// The light the sky sheds on a surface facing any way n, from its own colours (S: zen, hor, glow, anti as rgb
// triples, glowK, antiK; sun: the way to it): every direction of the sky counted by how squarely it falls on
// the surface. Kept to what turns slowly (the first two bands of spherical harmonics), it is
// out[0] + n.x out[1] + n.y out[2] + n.z out[3]. ground: the light thrown back up from the land.
// The sky is skyTurn's in shaders.js (without its thin clouds), so the two must change together.
export function skyLight(S, sun, ground, out) {
  const NE = 6, NA = 16, sh = Math.hypot(sun.x, sun.z) || 1e-5, c = [0, 0, 0]
  for (const v of out) v.set(0, 0, 0)
  for (let i = 0; i < 2 * NE; i++) {
    const y = (i + 0.5) / NE - 1, r = Math.sqrt(1 - y * y), w = 1 / (2 * NE * NA) // (equal shares of the sphere)
    for (let j = 0; j < NA; j++) {
      const an = ((j + 0.5) / NA) * 2 * Math.PI, x = r * Math.cos(an), z = r * Math.sin(an)
      if (y < 0) { c[0] = ground.x; c[1] = ground.y; c[2] = ground.z } else {
        const a = 0.5 + (0.5 * (x * sun.x + z * sun.z)) / (r * sh), up = 1 - Math.exp(-y * 3.2)
        const ka = S.antiK * (1 - a) * (1 - a) * smooth(Math.min(1, Math.max(0, (y - 0.02) / 0.14))) * Math.exp(-y * 1.6)
        const h = Math.max(0, x * sun.x + y * sun.y + z * sun.z)
        const kg = Math.min(1, S.glowK * (0.85 * a * a * a * Math.exp(-y * 2.2) + 0.35 * h ** 10))
        for (let k = 0; k < 3; k++) {
          let v = S.hor[k] + (S.zen[k] - S.hor[k]) * up
          v += (S.anti[k] - v) * ka
          c[k] = v + (S.glow[k] - v) * kg
        }
      }
      // (1/4 of the sky's sum and 1/2 of its lean toward n, over pi)
      _add(out[0], c, w)
      _add(out[1], c, 2 * w * x)
      _add(out[2], c, 2 * w * y)
      _add(out[3], c, 2 * w * z)
    }
  }
  return out
}
const _add = (v, c, k) => { v.x += c[0] * k; v.y += c[1] * k; v.z += c[2] * k }

// the colour key at `hour`: { palette, bg, rayCol, shade, rays, name, cover }. A map's own keys (keys:
// WINTER or DESERT, label for the name): w (0..1) brings in their light (haze, godrays, how much the
// light shapes the tone); straw (0..1) turns the grass's ramp to their grass. cover is the ground
// cover's own ramp at this hour (the snow's, the sand's).
export function keyAt(P, hour, winter = 0, straw = 0, keys = WINTER, label = 'snow') {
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
    cover: null,
  }
  if (winter <= 0 && straw <= 0) return key
  // a map's keys share the hours (and so i and t) with the summer ones
  const wa = keys[i], wb = keys[i + 1]
  const extra = (k) => (wa[k] ? mixHex(wa[k], wb[k], t) : null)
  const W = {
    cover: wa.cover.map((c, j) => mixHex(c, wb.cover[j], t)),
    // a map without a grass ramp of its own (the Marsh) keeps the summer one, turned
    // (the Stream keeps it as it is)
    grass: wa.grass ? wa.grass.map((c, j) => mixHex(c, wb.grass[j], t)) : wa.ownGrass ? key.palette : key.palette.map(marshGrass),
    bg: mixHex(wa.bg, wb.bg, t),
    rayCol: mixHex(wa.rayCol, wb.rayCol, t),
    shade: wa.shade + (wb.shade - wa.shade) * t,
    rays: wa.rays + (wb.rays - wa.rays) * t,
    dust: extra('dust'),
  }
  return {
    name: winter > 0.5 ? `${label}, ${t < 0.5 ? wa.name : wb.name}` : key.name,
    palette: key.palette.map((c, j) => mixHex(c, W.grass[j], straw)),
    bg: mixHex(key.bg, W.bg, winter),
    rayCol: mixHex(key.rayCol, W.rayCol, winter),
    shade: key.shade + (W.shade - key.shade) * winter,
    rays: key.rays + (W.rays - key.rays) * winter,
    cover: W.cover,
    dust: W.dust,
    bed: extra('bed'),
    sky: extra('sky'),
    mist: extra('mist'),
  }
}

// The Marsh's grass: the summer ramp turned toward the water's teal (hue +9° in OKLab, from lime toward
// sea green), a touch richer (rain deepens colour: painters see the countryside's greens intensify in
// it) and a touch lower, so the wet grass reads as the meadow's own green on a grey day, not a new one.
export function marshGrass(hex) {
  const [L, a, b] = oklab(hex)
  const c = Math.hypot(a, b) * 1.05, h = Math.atan2(b, a) + 9 * D2R
  return fromOklab([L * 0.97, c * Math.cos(h), c * Math.sin(h)])
}

export const clock = (hour) => {
  const m = Math.floor((((hour % 24) + 24) % 24) * 60 + 1e-6)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
