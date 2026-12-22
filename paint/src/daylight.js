// Time of day: the sun's path and a colour key for each part of the day, blended by the hour.
//
// The ramp keeps its structure at every hour (shade → light, hue-shifting as it lightens). The keys
// move its two ends with the light (see README, "Time of day"): golden light against a cool shade full of
// colour, leaning a little toward the golden hours all day. The grass is one plant all day, the
// midday photo's natural green, in each hour's own light: the shade stays a forest green that the sky
// cools, the light is warm and glows, and every hour is as rich as noon. The ramps are drawn in OKLCh,
// stop by stop (lightness, chroma, hue), travelling round the hue wheel from shade to light so they
// never pass through grey, their chroma held inside the screen's gamut (and blues held low: a strong
// blue turns electric):
//  - low sun (golden hour): warm lights (lime → gold → amber) over deep green shade, the most
//    contrast of the day; evening warmer and redder than morning, then a soft sunset (peach-gold
//    lights over blue-green shade) and an afterglow (the lights still warm, the shade already teal), so
//    the evening never passes through grey-olive on its way to blue
//  - midday: the tuned look itself (P.palette, P.bg, P.rays.color): this key is not stored here
//  - first light and blue hour: sky light only, so soft and nearly shadowless (shade 0.3): pastel,
//    the dawn's lights a pale rose-gold over blue-green, the dusk's a quiet sea green
//  - night: moonlight is the sun's own white light, but the eye goes to rods (the Purkinje shift):
//    painters render it as a calm blue-green, values compressed and low, greens lighter than warms
// shade scales the light-driven tone shifts (slope, sheen, cloud shade): low where light is diffuse.
// rays scales the godray haze (morning haze carries beams best; none at night).

// Each key also sets the hour's finish (the painter's glow and corners, see P.grade): glow (the glow's
// colour), bloom (its strength, x P.grade.bloom), thresh (where it starts, x P.grade.threshold),
// corner (the corners' tint), sat (x P.grade.saturation); and the air: mist (x the haze's density, and
// it starts nearer), haze (how much the light glows in the mist, looking toward the sun or moon), fire
// (fireflies over the meadow, 0..1), sparkle (glints on snow and sand, 0..1); lift and gain (the
// colours the shade and the light lean toward, x P.grade.split x split), leak (the light from the
// sun's side of the frame, x P.grade.leak) and drift (how far the hue drifts over the land, x P.grade.drift:
// all of it on snow and sand, less over grass, which has its own leaf-to-leaf colours).
// Night is painted as moonlight, not as darkness: deep blue-green shade, the moonlit grass a cool sea-green
// with silvery tips, crisp moon shadows, moonbeams in a little mist, and warm fireflies.
export const KEYS = [
  { h: 0, name: 'night', shade: 0.88, rays: 0.5, rayCol: '#b2e2e7', bg: '#072d3e', glow: '#c0ebea', bloom: 0.95, thresh: 1.15, corner: '#042233', sat: 0.98, mist: 1.1, haze: 0.4, fire: 1, sparkle: 1, lift: '#021e28', gain: '#c6e8d3', split: 0.7, leak: 0.8, drift: 0.45,
    palette: ['#001019', '#021c22', '#072d2d', '#0f3f38', '#245343', '#3e6a52', '#5e8568', '#8eaf8f'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.34, rays: 0.45, rayCol: '#f5d5ac', bg: '#93b4a0', glow: '#fbe4c2', bloom: 0.95, thresh: 1, corner: '#12454c', sat: 1.02, mist: 1.4, haze: 0.7, fire: 0.12, sparkle: 0.6, lift: '#0a3439', gain: '#f8dbab', split: 0.9, leak: 1.1, drift: 0.45,
    palette: ['#082f31', '#134641', '#27614f', '#487c5c', '#6b9668', '#9ab275', '#cbc883', '#f6dfa8'] },
  { h: 6.7, name: 'morning gold', shade: 0.92, rays: 1.5, rayCol: '#ffe49e', bg: '#d3d19c', glow: '#ffeaa8', bloom: 1.1, thresh: 0.95, corner: '#2c6566', sat: 1.04, mist: 1.35, haze: 0.55, fire: 0, sparkle: 0.5, lift: '#08302d', gain: '#fce9af', split: 0.85, leak: 1.1, drift: 0.4,
    palette: ['#062b1d', '#18452a', '#315f33', '#547c3c', '#7e9746', '#aeb35c', '#d9cf7f', '#fbebb1'] },
  { h: 10, name: 'midday', day: true },
  { h: 15, name: 'midday', day: true },
  { h: 17.5, name: 'evening gold', shade: 0.94, rays: 1.4, rayCol: '#ffd488', bg: '#d7bf7c', glow: '#ffd98e', bloom: 1.1, thresh: 0.95, corner: '#1b5b59', sat: 1.05, mist: 1.15, haze: 0.48, fire: 0, sparkle: 0.5, lift: '#083028', gain: '#fbdfae', split: 0.9, leak: 1.1, drift: 0.4,
    palette: ['#062b1d', '#18452a', '#315d31', '#567837', '#819140', '#aca751', '#d6c072', '#fbe2ac'] },
  { h: 18.5, name: 'sunset', shade: 0.9, rays: 1, rayCol: '#f8c385', bg: '#d4a46a', glow: '#f9cfa2', bloom: 1.1, thresh: 0.9, corner: '#154e55', sat: 1.03, mist: 1.2, haze: 0.5, fire: 0, sparkle: 0.6, lift: '#072c31', gain: '#fad7b3', split: 0.65, leak: 1.15, drift: 0.4,
    palette: ['#052826', '#0e3e33', '#23563b', '#466e40', '#738441', '#a59a4e', '#d4b36d', '#f9d7a4'] },
  { h: 18.95, name: 'afterglow', shade: 0.55, rays: 0.6, rayCol: '#f8ce9a', bg: '#8d835d', glow: '#fad6a7', bloom: 1, thresh: 0.95, corner: '#0f3e4c', sat: 1.03, mist: 1.2, haze: 0.5, fire: 0.25, sparkle: 0.7, lift: '#052932', gain: '#f4d4a0', split: 0.8, leak: 1.05, drift: 0.42,
    palette: ['#021f24', '#0a3334', '#134a40', '#2b6247', '#54794a', '#868e4e', '#b9a566', '#e2c697'] },
  { h: 19.4, name: 'blue hour', shade: 0.38, rays: 0.4, rayCol: '#b1dccd', bg: '#265d6f', glow: '#c3e8d7', bloom: 0.95, thresh: 1.05, corner: '#0a3244', sat: 1, mist: 1.15, haze: 0.45, fire: 0.55, sparkle: 0.8, lift: '#042533', gain: '#c2debc', split: 0.9, leak: 0.9, drift: 0.45,
    palette: ['#001622', '#062931', '#0f3d40', '#17524e', '#2f6a5b', '#52846c', '#759e7f', '#a8c09d'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of KEYS) if (k.same !== undefined) Object.assign(k, { ...KEYS[k.same], h: k.h, name: k.name })

// Snow (P.snow): the same hours keyed for a snowfield. cover is the snow's own ramp (shade → light): a
// clear sky-blue shade, never violet and never greying toward black, that crosses at a pale neutral to a
// cream light which never reaches paper white. The low sun turns only the light (cream-gold in the
// morning, gold in the evening, peach at sunset and in the afterglow); the shade stays blue, the
// picture's cool half. grass is the grass's ramp once the snow has turned it: real winter grass,
// olive-brown at the root and golden straw in the light. Midday is keyed here too, as snow has no tuned
// look of its own.
export const WINTER = [
  { h: 0, name: 'night', shade: 0.92, rays: 0.4, rayCol: '#b3e1ec', bg: '#0b344b', glow: '#c2eaf1', bloom: 0.9, thresh: 1.4, corner: '#09314a', sat: 1.04, mist: 1.1, haze: 0.22, fire: 0, sparkle: 1, lift: '#042537', gain: '#c4eae7', split: 0.8, leak: 0.8, drift: 0.3,
    cover: ['#0e253d', '#1c3752', '#2b4b66', '#3f627c', '#567a90', '#7395a6', '#9ab6c1', '#c8dcde'],
    grass: ['#030f17', '#081b22', '#142a2f', '#213b3a', '#344b42', '#4e5d4b', '#6c6e55', '#8d876a'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.36, rays: 0.35, rayCol: '#f5d9b2', bg: '#8db2bb', glow: '#fae5c3', bloom: 0.8, thresh: 1.3, corner: '#2a566b', sat: 1.04, mist: 1.15, haze: 0.33, fire: 0, sparkle: 0.7, lift: '#0f3d52', gain: '#fbe3bb', split: 0.9, leak: 1.1, drift: 0.3,
    cover: ['#294b64', '#3b627d', '#527a94', '#6e92a6', '#93a8b4', '#c6bbb7', '#e7cfbb', '#fae2c5'],
    grass: ['#0c2327', '#20352e', '#404531', '#61573a', '#806b45', '#9e8153', '#b99964', '#cfb47f'] },
  { h: 6.7, name: 'morning gold', shade: 1, rays: 1.4, rayCol: '#fbe2bd', bg: '#e8d5b6', glow: '#fce8c9', bloom: 0.8, thresh: 1.35, corner: '#3f7182', sat: 1.03, mist: 1.1, haze: 0.3, fire: 0, sparkle: 0.9, lift: '#114357', gain: '#fcecd5', split: 0.9, leak: 1.25, drift: 0.3,
    cover: ['#2c5472', '#436e8e', '#5f89a6', '#84a3b8', '#c2b8b3', '#e5d0bc', '#fae4c6', '#fdf4e2'],
    grass: ['#3d381f', '#5b4f2a', '#7a6735', '#9e8244', '#bd9d54', '#dab869', '#eed188', '#fbe7ae'] },
  { h: 10, name: 'midday', shade: 1.05, rays: 0.9, rayCol: '#fdefcf', bg: '#d0e8de', glow: '#fdf5df', bloom: 0.45, thresh: 1.55, corner: '#648d9c', sat: 1.05, mist: 0.9, haze: 0.17, fire: 0, sparkle: 1, lift: '#244d60', gain: '#fdf2dd', split: 0.8, leak: 0.95, drift: 0.3,
    cover: ['#39637f', '#507d9b', '#6e98b2', '#91b2c5', '#b6c9d4', '#dedad4', '#f4ead7', '#fdf5e0'],
    grass: ['#3f3b22', '#5b532f', '#7a6a3c', '#9b8349', '#bb9e5a', '#d7b96e', '#ecd28b', '#f9e7b0'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.12, rays: 1.35, rayCol: '#fad8ac', bg: '#eac79f', glow: '#fbdeb8', bloom: 0.85, thresh: 1.3, corner: '#316673', sat: 1.05, mist: 1.05, haze: 0.26, fire: 0, sparkle: 0.9, lift: '#104054', gain: '#fce5ce', split: 0.9, leak: 1.35, drift: 0.3,
    cover: ['#294e6d', '#3d6889', '#5982a1', '#7e9db4', '#bdb2ab', '#e5cab3', '#fbe2c2', '#fdf4e2'],
    grass: ['#3f3017', '#5d4622', '#7d5d2c', '#a17838', '#c49548', '#e1b260', '#f4cd81', '#fbe4b1'] },
  { h: 18.5, name: 'sunset', shade: 1, rays: 1, rayCol: '#f8c59d', bg: '#dba789', glow: '#fad2b3', bloom: 0.9, thresh: 1.25, corner: '#265768', sat: 1.05, mist: 1.1, haze: 0.27, fire: 0, sparkle: 0.8, lift: '#0c374c', gain: '#fbd8bf', split: 0.95, leak: 1.35, drift: 0.3,
    cover: ['#214262', '#365b7e', '#517696', '#778fa6', '#b8a2a0', '#e1b8a9', '#fad4ba', '#fdeddc'],
    grass: ['#3a2714', '#54391e', '#744f2a', '#946735', '#b78345', '#d59f5a', '#eabb78', '#f8d59b'] },
  { h: 18.95, name: 'afterglow', shade: 0.75, rays: 0.6, rayCol: '#f7cda6', bg: '#a38572', glow: '#fad7b7', bloom: 0.88, thresh: 1.28, corner: '#1c4b60', sat: 1.04, mist: 1.1, haze: 0.25, fire: 0, sparkle: 0.85, lift: '#093045', gain: '#fad4b5', split: 0.9, leak: 1.1, drift: 0.3,
    cover: ['#153552', '#274b6a', '#3e6180', '#5b7890', '#82909a', '#b8a29a', '#ddbba5', '#f4d9bd'],
    grass: ['#29190a', '#3d2915', '#543c20', '#6d512a', '#896838', '#a6824a', '#c29e65', '#d8bd8c'] },
  { h: 19.4, name: 'blue hour', shade: 0.4, rays: 0.35, rayCol: '#b6e1e1', bg: '#34647b', glow: '#c3ebe7', bloom: 0.85, thresh: 1.3, corner: '#123f58', sat: 1.03, mist: 1.1, haze: 0.24, fire: 0, sparkle: 0.9, lift: '#062a3c', gain: '#bde1d0', split: 0.9, leak: 0.95, drift: 0.3,
    cover: ['#0e283e', '#1c3b53', '#2c4e66', '#3e6379', '#567a8e', '#6f92a1', '#8faeb6', '#b5cdce'],
    grass: ['#04141d', '#0a2028', '#173035', '#26403f', '#3b5046', '#555f4c', '#727057', '#91896d'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of WINTER) if (k.same !== undefined) Object.assign(k, { ...WINTER[k.same], h: k.h, name: k.name })

// The Dunes (P.sand): the same hours keyed for sand. cover is the sand's own ramp: its shade is the
// sand's colour gone deeper and redder, a warm umber (the sunlit sand all round fills it with its own
// light; never purple), rising through ochre and honey to a cream that never reaches paper white. Midday
// is the palest; the golden hours carry the most colour, the evening redder than the morning, then a
// terracotta sunset and afterglow. Only then does the sky fill it, a teal-blue shade under silver-green
// moonlight. grass is the dune grass, the picture's cool half by day: teal-green in its shade, gold where
// the low sun reaches it. No godrays: the desert sky has no clouds to break the sun into beams. dust is
// the colour a dust haze or a sandstorm fills the distance with.
export const DESERT = [
  { h: 0, name: 'night', shade: 0.92, rays: 0, rayCol: '#b6e0e7', bg: '#072a39', dust: '#223e3c', glow: '#bfe7e7', bloom: 0.9, thresh: 1.2, corner: '#072d3e', sat: 1.04, mist: 1.1, haze: 0.18, fire: 0, sparkle: 0.5, lift: '#03212b', gain: '#cce2c7', split: 0.8, leak: 0.8, drift: 0.3,
    cover: ['#001420', '#03202c', '#09303d', '#18414b', '#2c545b', '#466b6d', '#688883', '#9bb1a3'],
    grass: ['#00121b', '#021f25', '#072c2e', '#0d3b37', '#1f4c41', '#365c4b', '#4d6c56', '#6b8268'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.36, rays: 0, rayCol: '#f7d4ab', bg: '#a4ac90', dust: '#8d7e62', glow: '#fbe2bd', bloom: 0.85, thresh: 1.15, corner: '#32554c', sat: 1.04, mist: 1.15, haze: 0.28, fire: 0, sparkle: 0.3, lift: '#123831', gain: '#f8d9aa', split: 0.9, leak: 1.1, drift: 0.3,
    cover: ['#233d40', '#3d524c', '#646550', '#8b775a', '#ae8b68', '#cba279', '#e2bd8f', '#f1d7ad'],
    grass: ['#05272a', '#0c3835', '#1b4c3f', '#385f45', '#597249', '#7b834f', '#9f975d', '#c1ac76'] },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 0, rayCol: '#ffe2a4', bg: '#e8d29e', dust: '#dbb37d', glow: '#ffe5b0', bloom: 0.85, thresh: 1.3, corner: '#85694d', sat: 1.04, mist: 1.05, haze: 0.3, fire: 0, sparkle: 0.3, lift: '#492e1e', gain: '#fceabe', split: 0.9, leak: 1.25, drift: 0.3,
    cover: ['#533928', '#724f36', '#916843', '#b0824f', '#cc9f5f', '#e2bd79', '#f0d799', '#fbedbe'],
    grass: ['#0a3123', '#1e472d', '#3b6035', '#5f7b39', '#8c963c', '#b6ad48', '#dac467', '#f2db95'] },
  { h: 10, name: 'midday', shade: 1.05, rays: 0, rayCol: '#fdf0cc', bg: '#ecdeb3', dust: '#e4c28e', glow: '#fff4d2', bloom: 0.45, thresh: 1.5, corner: '#a58e70', sat: 1.05, mist: 0.85, haze: 0.14, fire: 0, sparkle: 0.25, lift: '#553c2a', gain: '#fdf2cf', split: 0.8, leak: 0.95, drift: 0.3,
    cover: ['#604734', '#7f5e43', '#9e7853', '#bb9161', '#d5ad72', '#e7c689', '#f2dca8', '#fbeec8'],
    grass: ['#1e3722', '#324d2c', '#4d6535', '#6b7d3c', '#8e9441', '#b1aa4c', '#d0bf64', '#e8d48a'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 0, rayCol: '#ffd28a', bg: '#e8c180', dust: '#dfa86c', glow: '#ffd694', bloom: 0.9, thresh: 1.25, corner: '#77553f', sat: 1.05, mist: 1, haze: 0.3, fire: 0, sparkle: 0.3, lift: '#45281a', gain: '#fbe5bd', split: 0.9, leak: 1.35, drift: 0.3,
    cover: ['#4d3020', '#6d452d', '#8d5c38', '#af7743', '#ce9450', '#e6b468', '#f4d18b', '#fce8b4'],
    grass: ['#072e22', '#1d452c', '#385d32', '#5e7835', '#8d9136', '#bba944', '#e1bf65', '#f7d794'] },
  { h: 18.5, name: 'sunset', shade: 1.05, rays: 0, rayCol: '#f8bd85', bg: '#d89d69', dust: '#c3855b', glow: '#f9cca1', bloom: 0.95, thresh: 1.2, corner: '#694637', sat: 1.05, mist: 1.05, haze: 0.31, fire: 0, sparkle: 0.3, lift: '#3d2016', gain: '#fad5ae', split: 0.95, leak: 1.35, drift: 0.3,
    cover: ['#43291e', '#623d2d', '#82543b', '#a36b46', '#c3864f', '#dea462', '#efc380', '#fadea6'],
    grass: ['#052728', '#0e3e34', '#285539', '#536d36', '#888433', '#bc9a41', '#e3b166', '#f8cc91'] },
  { h: 18.95, name: 'afterglow', shade: 0.52, rays: 0, rayCol: '#f8c698', bg: '#a17f5d', dust: '#977253', glow: '#fad3aa', bloom: 0.9, thresh: 1.22, corner: '#59392e', sat: 1.05, mist: 1.05, haze: 0.25, fire: 0, sparkle: 0.35, lift: '#3a1d19', gain: '#fad1a6', split: 0.92, leak: 1.1, drift: 0.3,
    cover: ['#381e19', '#523127', '#6f4535', '#8d5b42', '#ac724f', '#c78d5f', '#deaa78', '#edc99a'],
    grass: ['#021f24', '#093232', '#12473d', '#2a5d44', '#527446', '#868846', '#b49c5a', '#d3b47f'] },
  { h: 19.4, name: 'blue hour', shade: 0.4, rays: 0, rayCol: '#b9decd', bg: '#31606a', dust: '#486558', glow: '#cfe6c9', bloom: 0.85, thresh: 1.25, corner: '#0e3b49', sat: 1.04, mist: 1.05, haze: 0.2, fire: 0, sparkle: 0.4, lift: '#052932', gain: '#d9d7b1', split: 0.9, leak: 0.95, drift: 0.3,
    cover: ['#021b26', '#072b36', '#163b43', '#2c4e51', '#43625e', '#61786b', '#878d73', '#b4a787'],
    grass: ['#001721', '#04262d', '#0c3739', '#144943', '#2c5a4c', '#456a55', '#5e7a60', '#7a8d70'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of DESERT) if (k.same !== undefined) Object.assign(k, { ...DESERT[k.same], h: k.h, name: k.name })

// The Marsh (P.marsh): the same hours keyed for open water among reeds and wet grass. cover is the
// water's own ramp (shade → light): a deep blue-teal where it is deep and shaded, through clear turquoise, up to
// the sky's own colour on its lit, reflecting face; at golden hour its light end turns to the gold sky and
// at sunset to peach. bed: the silt under the shallows (olive-brown, cooler and darker toward night). sky:
// the sky overhead, which the water reflects away from the horizon (bg is the haze at it). mistCol: what
// rain fills the distance with (grey-blue, warming at the golden hours). The grass has no ramp of its own
// here: it is the Meadow's at every hour, wet, so a little richer and deeper (marshGrass below).
export const MARSH = [
  { h: 0, name: 'night', shade: 0.95, rays: 0.4, rayCol: '#afdee5', bg: '#072d3e', bed: '#1b2424', sky: '#427485', mistCol: '#1f3c47',
    cover: ['#000a18', '#00111e', '#011924', '#04232e', '#082e37', '#0e3c43', '#1e5357', '#4d7b7b'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.36, rays: 0.3, rayCol: '#c7e0c1', bg: '#508587', bed: '#2c3130', sky: '#6a9ca7', mistCol: '#5e8286',
    cover: ['#011a2d', '#052739', '#0c3747', '#134754', '#1a5963', '#316e72', '#4c8281', '#6e9d95'] },
  { h: 6.7, name: 'morning gold', shade: 1.05, rays: 1.45, rayCol: '#fbdc94', bg: '#d3d19c', bed: '#4c4730', sky: '#e9d79b', mistCol: '#c7c6a9',
    cover: ['#052837', '#0d3c47', '#175156', '#216a67', '#2b8576', '#5da47c', '#b2b776', '#e3d18e'] },
  { h: 10, name: 'midday', shade: 1, rays: 1.05, rayCol: '#f8ea92', bg: '#b9d8b5', bed: '#4d4b30', sky: '#8bcddb', mistCol: '#adc4be',
    cover: ['#052837', '#0e3b48', '#18535b', '#237070', '#308e86', '#41b09e', '#82d0b6', '#bcebd1'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.05, rays: 1.4, rayCol: '#ffd086', bg: '#d7bf7c', bed: '#4f402b', sky: '#f0c781', mistCol: '#c5b28d',
    cover: ['#052837', '#0e3b48', '#175259', '#226c6a', '#32887a', '#71a28e', '#c7ba93', '#f7d8a0'] },
  { h: 18.5, name: 'sunset', shade: 1, rays: 0.8, rayCol: '#f8c289', bg: '#d4a46c', bed: '#40352e', sky: '#edb47a', mistCol: '#b1967b',
    cover: ['#042232', '#0a3342', '#134752', '#1d5f62', '#327973', '#6e9286', '#c8a789', '#f8c69a'] },
  { h: 18.95, name: 'afterglow', shade: 0.68, rays: 0.55, rayCol: '#f5cd98', bg: '#8f835c', bed: '#332f2e', sky: '#c8966a', mistCol: '#8f7961',
    cover: ['#021e30', '#072d3e', '#0f3e4c', '#18535c', '#226b6d', '#5b827a', '#ac937b', '#daad89'] },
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

// the colour key at `hour`: { palette, bg, rayCol, shade, rays, name, cover, dust, and the finish:
// glow, bloom, thresh, corner, sat, mist, haze, fire, sparkle }. A map's own keys (keys: WINTER or
// DESERT, label for the name): w (0..1) brings in their light (haze, godrays, how much the light shapes
// the tone, the finish); straw (0..1) turns the grass's ramp to their grass. cover is the ground
// cover's own ramp at this hour (the snow's, the sand's).
const NUM = ['shade', 'rays', 'bloom', 'thresh', 'sat', 'mist', 'haze', 'fire', 'sparkle', 'split', 'leak', 'drift']
const HEX = ['bg', 'rayCol', 'glow', 'corner', 'dust', 'lift', 'gain']
const RAMP = ['palette', 'cover', 'grass']
function blend(A, B, t) {
  const o = {}
  for (const k of NUM) if (A[k] !== undefined) o[k] = A[k] + (B[k] - A[k]) * t
  for (const k of HEX) if (A[k]) o[k] = mixHex(A[k], B[k], t)
  for (const k of RAMP) if (A[k]) o[k] = A[k].map((c, j) => mixHex(c, B[k][j], t))
  return o
}
export function keyAt(P, hour, winter = 0, straw = 0, keys = WINTER, label = 'snow') {
  const h = ((hour % 24) + 24) % 24
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++
  const a = KEYS[i], b = KEYS[i + 1]
  const t = smooth((h - a.h) / Math.max(b.h - a.h, 1e-6))
  // midday is the tuned look itself (its finish lighter than the other hours': noon light is plain)
  const G = P.grade
  const val = (k) => (k.day ? { palette: P.palette, bg: P.bg, rayCol: P.rays.color, shade: 1, rays: 1, glow: G.glow, bloom: 1, thresh: 1, corner: G.cornerTint, sat: 0.95, mist: 1, haze: 0.5, fire: 0, sparkle: 0.5, lift: G.lift, gain: G.gain, split: 0.65, leak: 1, drift: 0.35 } : k)
  const key = { name: t < 0.5 ? a.name : b.name, cover: null, dust: null, ...blend(val(a), val(b), t) }
  if (winter <= 0 && straw <= 0) return key
  // a map's keys share the hours (and so i and t) with the summer ones
  const wa = keys[i], wb = keys[i + 1]
  const W = blend(wa, wb, t)
  // a map without a grass ramp of its own (the Marsh) keeps the summer one, turned (the Stream keeps it
  // as it is)
  if (!wa.grass) W.grass = wa.ownGrass ? key.palette : key.palette.map(marshGrass)
  const extra = (k) => (wa[k] ? mixHex(wa[k], wb[k], t) : null)
  const out = { name: winter > 0.5 ? `${label}, ${t < 0.5 ? wa.name : wb.name}` : key.name, cover: W.cover, dust: W.dust ?? null }
  out.palette = key.palette.map((c, j) => mixHex(c, W.grass[j], straw))
  // what a map's keys leave out (the Marsh's: the glow, the bloom, the mist's strength...) is the summer's
  for (const k of NUM) out[k] = key[k] + ((W[k] ?? key[k]) - key[k]) * winter
  for (const k of ['bg', 'rayCol', 'glow', 'corner', 'lift', 'gain']) out[k] = mixHex(key[k], W[k] ?? key[k], winter)
  // the Marsh's water: the silt under it, the sky it mirrors, the colour rain fills the distance with
  for (const k of ['bed', 'sky', 'mistCol']) out[k] = extra(k)
  return out
}

// The Marsh's grass: the summer ramp, wet. Rain deepens colour (painters see the countryside's greens
// intensify in it), so it is a touch lower and richer, and its greens a hair cooler: the meadow's own
// grass on a grey day, not a new one. Only the greens turn: the blues of the night stay as they are.
export function marshGrass(hex) {
  const [L, a, b] = oklab(hex)
  const h0 = Math.atan2(b, a) / D2R, g = 1 - smooth(Math.min(1, Math.max(0, ((((h0 % 360) + 360) % 360) - 170) / 50)))
  const c = Math.hypot(a, b) * (1 + 0.04 * g), h = (h0 + 2.5 * g) * D2R
  return fromOklab([L * 0.97, c * Math.cos(h), c * Math.sin(h)])
}

// The oasis's lush grass: the summer meadow's ramp at this hour, but no darker than the dune grass round
// it: at a low sun the dunes' shadows fall over both, and the summer ramp's forest green would go nearly
// black beside the sand's umber. Nor is it much lighter (halfway), so it doesn't glare in the dunes' dawn.
// Its colour is held back a little, as the sand's finish makes every colour stronger.
export function lush(summer, dune) {
  return summer.map((c, j) => {
    const [L, a, b] = oklab(c), floor = oklab(dune[j])[0] + 0.01
    return fromOklab([floor + Math.max(L - floor, 0) * 0.5, a * 0.86, b * 0.86])
  })
}

export const clock = (hour) => {
  const m = Math.floor((((hour % 24) + 24) % 24) * 60 + 1e-6)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
