// Time of day: the sun's path and a colour key for each part of the day, blended by the hour.
//
// The ramp keeps its structure at every hour (shade → light, hue-shifting as it lightens). The keys
// move its two ends with the light (see README, "Time of day"). The grass is one plant all day, the
// midday photo's natural green, in each hour's own light: the shade stays a forest green that the sky
// cools, the light is warm and glows, and every hour is as rich as noon. The ramps are drawn in OKLCh,
// stop by stop (lightness, chroma, hue), travelling round the hue wheel from shade to light so they
// never pass through grey, their chroma held inside the screen's gamut (and blues held low: a strong
// blue turns electric):
//  - low sun (golden hour): warm lights (lime → gold → amber) over deep green shade, the most
//    contrast of the day; evening warmer and redder than morning, then a soft sunset (peach-gold
//    lights over blue-green shade) so the evening never passes through grey-olive on its way to blue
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
  { h: 0, name: 'night', shade: 0.88, rays: 0.45, rayCol: '#aecbff', bg: '#0c2648', glow: '#c2d8ff', bloom: 0.9, thresh: 1.2, corner: '#0d173b', sat: 0.96, mist: 1.1, haze: 0.32, fire: 1, sparkle: 1, lift: '#021d2c', gain: '#c4e7dc', split: 0.7, leak: 0.8, drift: 0.5,
    palette: ['#000d19', '#011a21', '#062a2b', '#0d3d36', '#225041', '#3a6751', '#588368', '#86ad91'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.3, rays: 0.4, rayCol: '#f0cde6', bg: '#a884aa', glow: '#ffdcea', bloom: 0.95, thresh: 1, corner: '#362964', sat: 1.02, mist: 1.4, haze: 0.6, fire: 0.12, sparkle: 0.6, lift: '#1e3256', gain: '#f9cdb5', split: 1, leak: 1, drift: 0.5,
    palette: ['#072d3c', '#124548', '#276155', '#487b61', '#6b966f', '#92b07d', '#bdc890', '#f0dcad'] },
  { h: 6.7, name: 'morning gold', shade: 0.92, rays: 1.5, rayCol: '#ffe0a0', bg: '#c4c49b', glow: '#ffe7a8', bloom: 1.05, thresh: 0.95, corner: '#315b72', sat: 1.04, mist: 1.4, haze: 0.6, fire: 0, sparkle: 0.5, lift: '#082f2d', gain: '#fbe7ab', split: 0.85, leak: 1.3, drift: 0.4,
    palette: ['#04261b', '#0e4026', '#295a2e', '#4f7a34', '#839f3b', '#bbbf49', '#eada6e', '#fdefbe'] },
  { h: 10, name: 'midday', day: true },
  { h: 15, name: 'midday', day: true },
  { h: 17.5, name: 'evening gold', shade: 0.94, rays: 1.3, rayCol: '#ffc77a', bg: '#c59a72', glow: '#ffcf86', bloom: 1.05, thresh: 0.95, corner: '#2f4773', sat: 1.05, mist: 1.15, haze: 0.5, fire: 0, sparkle: 0.5, lift: '#08302a', gain: '#fad8aa', split: 0.9, leak: 1.4, drift: 0.4,
    palette: ['#042617', '#163f21', '#305929', '#547832', '#849a3d', '#b6b84f', '#e1d06a', '#fbe6ae'] },
  { h: 18.5, name: 'sunset', shade: 0.9, rays: 0.8, rayCol: '#ffac88', bg: '#bd7e87', glow: '#ffb48e', bloom: 1.1, thresh: 0.9, corner: '#4b3468', sat: 1.02, mist: 1.2, haze: 0.55, fire: 0, sparkle: 0.6, lift: '#052942', gain: '#f9ccb9', split: 0.6, leak: 1.4, drift: 0.4,
    palette: ['#032127', '#0c3835', '#16513c', '#3d6a41', '#6a8546', '#a1a04f', '#d8b661', '#fad3ad'] },
  { h: 19.4, name: 'blue hour', shade: 0.35, rays: 0.35, rayCol: '#c8c4f4', bg: '#4a488d', glow: '#d8d4ff', bloom: 0.9, thresh: 1.1, corner: '#2a2c66', sat: 0.98, mist: 1.15, haze: 0.35, fire: 0.55, sparkle: 0.8, lift: '#0e2440', gain: '#aad9d2', split: 1, leak: 0.9, drift: 0.5,
    palette: ['#021225', '#052534', '#0c3940', '#164f4c', '#306658', '#4e7d67', '#6e977d', '#9abba2'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of KEYS) if (k.same !== undefined) Object.assign(k, { ...KEYS[k.same], h: k.h, name: k.name })

// Snow (P.snow): the same hours keyed for a snowfield, from the three snow references. cover is the
// snow's own ramp (shade → light): shade a blue that turns violet at low sun and never greys toward
// black, light a cream that never reaches paper white; it hue-shifts as it lightens like the grass's
// (midday: blue-grey → blue-white, ref 1; morning: ultramarine → cream, ref 2; evening: periwinkle →
// lavender → mauve → peach → gold, ref 3). grass is the grass's ramp once the snow has turned it: real
// winter grass, olive-brown at the root and pale straw in the light (ref 1's tufts); the finish's violet
// lift ties its shade to the snow's. Midday is keyed here too, as snow has no tuned look of its own.
export const WINTER = [
  { h: 0, name: 'night', shade: 0.9, rays: 0.3, rayCol: '#b4ccff', bg: '#1a2a52', glow: '#c8dcff', bloom: 0.9, thresh: 1.4, corner: '#20285a', sat: 1.1, mist: 1.1, haze: 0.3, fire: 0, sparkle: 1, lift: '#19144c', gain: '#c4daf2', split: 1, leak: 0.8, drift: 1,
    cover: ['#131a44', '#1b2657', '#223469', '#2d457b', '#39588a', '#4a6d9c', '#6a8cb3', '#a0bfd9'],
    grass: ['#050b18', '#0d1624', '#182533', '#233541', '#30464d', '#425b5a', '#5a6f63', '#7d8773'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.3, rays: 0.3, rayCol: '#e8cbec', bg: '#746ca0', glow: '#f0dcf6', bloom: 0.8, thresh: 1.3, corner: '#363874', sat: 1.08, mist: 1.15, haze: 0.45, fire: 0, sparkle: 0.7, lift: '#2f2863', gain: '#fad3d2', split: 1.1, leak: 1, drift: 1,
    cover: ['#3d4177', '#4d5289', '#5f639c', '#7573ab', '#8f83b5', '#b196be', '#d8acc3', '#f7c7c5'],
    grass: ['#1a182a', '#31263a', '#4b3545', '#64464d', '#7c5a51', '#916f5b', '#a5856a', '#b99c7d'] },
  { h: 6.7, name: 'morning gold', shade: 1, rays: 1.3, rayCol: '#ffe2a8', bg: '#8c96c8', glow: '#ffe6b8', bloom: 0.75, thresh: 1.4, corner: '#3d4a8a', sat: 1.02, mist: 1.15, haze: 0.55, fire: 0, sparkle: 0.9, lift: '#2c3771', gain: '#fce9c2', split: 1.1, leak: 1.2, drift: 1,
    cover: ['#3a4a96', '#4a5aa8', '#5d6db4', '#7a85bb', '#a29fbd', '#cbb9bd', '#ecd4bc', '#fbe9cc'],
    grass: ['#34251a', '#4f3b2a', '#6c5238', '#8d6e4a', '#af8b5b', '#d1aa70', '#e9c588', '#fadea9'] },
  { h: 10, name: 'midday', shade: 1.05, rays: 0.7, rayCol: '#fff0d6', bg: '#a3bde0', glow: '#fff4dc', bloom: 0.35, thresh: 1.6, corner: '#6a7cab', sat: 1.06, mist: 0.9, haze: 0.18, fire: 0, sparkle: 1, lift: '#2e3f72', gain: '#fdf1d7', split: 0.9, leak: 0.8, drift: 1,
    cover: ['#4a5c9c', '#5f74b4', '#7a8fc8', '#9cadd8', '#bfc7e2', '#d8d6e9', '#ebe3e1', '#f7ecdb'],
    grass: ['#2f2f1a', '#4b4629', '#695d39', '#88754a', '#a78f5c', '#c7aa6e', '#dfc487', '#f0dda9'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.2, rayCol: '#ffcf8a', bg: '#c0a2b6', glow: '#ffd49a', bloom: 0.8, thresh: 1.35, corner: '#4a4a86', sat: 1.04, mist: 1.1, haze: 0.5, fire: 0, sparkle: 0.9, lift: '#343470', gain: '#fbe0bc', split: 1.1, leak: 1.3, drift: 1,
    cover: ['#4b5596', '#5f6cb0', '#7680bd', '#938cb7', '#b29cb5', '#cfabae', '#ebc2a4', '#fbdca0'],
    grass: ['#352118', '#503627', '#6e4d34', '#8e6945', '#b18654', '#d4a463', '#edbf76', '#fad9a0'] },
  { h: 18.5, name: 'sunset', shade: 0.95, rays: 0.8, rayCol: '#ffb39a', bg: '#a888a8', glow: '#ffbca0', bloom: 0.85, thresh: 1.25, corner: '#46387a', sat: 1.05, mist: 1.15, haze: 0.55, fire: 0, sparkle: 0.8, lift: '#352661', gain: '#f9ccbc', split: 1.2, leak: 1.3, drift: 1,
    cover: ['#463f86', '#5a529c', '#7064a8', '#8c78ad', '#ab8bac', '#c89ea8', '#e1b2a2', '#f2c8a2'],
    grass: ['#301924', '#4a2c2e', '#684238', '#855b45', '#a67756', '#c69264', '#dfac77', '#f1c590'] },
  { h: 19.4, name: 'blue hour', shade: 0.35, rays: 0.3, rayCol: '#c8c4f4', bg: '#3a4680', glow: '#d8d4ff', bloom: 0.85, thresh: 1.3, corner: '#262c66', sat: 1.08, mist: 1.1, haze: 0.32, fire: 0, sparkle: 0.9, lift: '#261b5b', gain: '#bacce5', split: 1.1, leak: 0.9, drift: 1,
    cover: ['#1c2554', '#253268', '#30417a', '#3c518b', '#4d6398', '#6378a6', '#8394b6', '#b2bcd0'],
    grass: ['#0b0e1e', '#15192b', '#21283b', '#2e384a', '#3b4959', '#465c65', '#5b716c', '#808a77'] },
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
// it all with blue. grass is the dune grass: an olive green that dries to straw in the light. No godrays: the
// desert sky has no clouds to break the sun into beams. dust is the colour a dust haze or a sandstorm
// fills the distance with.
export const DESERT = [
  { h: 0, name: 'night', shade: 0.9, rays: 0, rayCol: '#b0c8ff', bg: '#182246', dust: '#2b2d4a', glow: '#c4d4ff', bloom: 0.9, thresh: 1.2, corner: '#22265a', sat: 1.1, mist: 1.1, haze: 0.3, fire: 0, sparkle: 0.5, lift: '#131143', gain: '#c0d3eb', split: 1, leak: 0.8, drift: 1,
    cover: ['#121836', '#192245', '#212d55', '#2a3a64', '#354873', '#445a83', '#5d7597', '#8fa3be'],
    grass: ['#021021', '#021d2e', '#062b36', '#0d3a3e', '#184944', '#31594d', '#476959', '#62806c'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.3, rays: 0, rayCol: '#e6c6e2', bg: '#6c5f92', dust: '#5f5a80', glow: '#f0d6ee', bloom: 0.85, thresh: 1.15, corner: '#383470', sat: 1.08, mist: 1.15, haze: 0.45, fire: 0, sparkle: 0.3, lift: '#342661', gain: '#f6c2c1', split: 1.1, leak: 1, drift: 1,
    cover: ['#33366b', '#41437c', '#534f8b', '#675c95', '#7f689a', '#9a789f', '#b688a1', '#d39da4'],
    grass: ['#0a2036', '#0a3244', '#12454c', '#26574f', '#446750', '#697450', '#91825d', '#b49072'] },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 0, rayCol: '#ffd9a0', bg: '#b4a2b2', dust: '#d0a07c', glow: '#ffdcb0', bloom: 0.85, thresh: 1.3, corner: '#4a4886', sat: 1.04, mist: 1.05, haze: 0.5, fire: 0, sparkle: 0.3, lift: '#39336f', gain: '#fbe4c5', split: 1.1, leak: 1.2, drift: 1,
    cover: ['#4b5192', '#625f9e', '#806e9f', '#a07f98', '#bf938b', '#d9aa86', '#eac292', '#f5d8ac'],
    grass: ['#0c3833', '#214f3d', '#3e6644', '#627b48', '#8d924f', '#b8a85b', '#dcbe73', '#f4d397'] },
  { h: 10, name: 'midday', shade: 1, rays: 0, rayCol: '#f6e8c8', bg: '#d6c4ac', dust: '#d0a682', glow: '#fff0d0', bloom: 0.4, thresh: 1.5, corner: '#86749a', sat: 1.1, mist: 0.8, haze: 0.2, fire: 0, sparkle: 0.25, lift: '#483e74', gain: '#fdecd2', split: 0.9, leak: 0.8, drift: 1,
    cover: ['#6a5f98', '#866da3', '#a47da5', '#c18da5', '#dda095', '#eab48f', '#f1c99c', '#f7deb5'],
    grass: ['#243f2a', '#3b5536', '#556c41', '#71824c', '#939c5a', '#b3b36a', '#d1c67d', '#eadb9e'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.2, rays: 0, rayCol: '#ffc480', bg: '#cc9e8a', dust: '#d49a6e', glow: '#ffcf98', bloom: 0.85, thresh: 1.25, corner: '#4a3f7a', sat: 1.06, mist: 1, haze: 0.5, fire: 0, sparkle: 0.3, lift: '#342d69', gain: '#fbe0c1', split: 1.1, leak: 1.3, drift: 1,
    cover: ['#4d4a8e', '#6a5b96', '#8b6b96', '#ab7d8e', '#c8907f', '#dfa678', '#edbd82', '#f6d29e'],
    grass: ['#0b3533', '#1c4d3c', '#3c6341', '#647b47', '#929148', '#bda755', '#e2bb6a', '#f7d293'] },
  { h: 18.5, name: 'sunset', shade: 1, rays: 0, rayCol: '#ffb090', bg: '#a68296', dust: '#b4867a', glow: '#ffb898', bloom: 0.9, thresh: 1.2, corner: '#46306c', sat: 1.05, mist: 1.05, haze: 0.55, fire: 0, sparkle: 0.3, lift: '#331f5a', gain: '#f9ccbc', split: 1.2, leak: 1.3, drift: 1,
    cover: ['#3f377c', '#56468a', '#71558c', '#8e6688', '#ab7a80', '#c68f78', '#dfa775', '#efc084'],
    grass: ['#132741', '#104151', '#1b5b57', '#447254', '#7a8750', '#af9a57', '#d9ab6e', '#f4c392'] },
  { h: 19.4, name: 'blue hour', shade: 0.35, rays: 0, rayCol: '#c8c4f4', bg: '#363e78', dust: '#3e4272', glow: '#d8d4ff', bloom: 0.85, thresh: 1.25, corner: '#262a64', sat: 1.08, mist: 1.05, haze: 0.32, fire: 0, sparkle: 0.4, lift: '#221556', gain: '#b5c5df', split: 1.1, leak: 0.9, drift: 1,
    cover: ['#1a2050', '#232b62', '#2e3872', '#3a4680', '#4a568c', '#5e6898', '#7a80a6', '#a39fb8'],
    grass: ['#05132c', '#042139', '#093041', '#103f47', '#154f4d', '#325f54', '#4a6f5f', '#648370'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of DESERT) if (k.same !== undefined) Object.assign(k, { ...DESERT[k.same], h: k.h, name: k.name })

// The Marsh (P.marsh): the same hours keyed for open water among reeds and wet grass. cover is the
// water's own ramp (shade → light): a deep blue-teal where it is deep and shaded, through clear turquoise, up to
// the sky's own colour on its lit, reflecting face; at golden hour its light end turns to the gold sky and
// at sunset to rose. bed: the silt under the shallows (olive-brown, cooler and darker toward night). sky:
// the sky overhead, which the water reflects away from the horizon (bg is the haze at it). mistCol: what
// rain fills the distance with (grey-blue, warming at the golden hours). The grass has no ramp of its own
// here: it is the Meadow's at every hour, wet, so a little richer and deeper (marshGrass below).
export const MARSH = [
  { h: 0, name: 'night', shade: 0.55, rays: 0, rayCol: '#a8c0d0', bg: '#0f2040', bed: '#151b1e', sky: '#3f5a7c', mistCol: '#2a3446',
    cover: ['#00091b', '#001121', '#011827', '#03202d', '#072b36', '#0d3942', '#1d5057', '#4a777d'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.3, rays: 0.2, rayCol: '#c8c8e0', bg: '#48608a', bed: '#2b2c3a', sky: '#6a7aa8', mistCol: '#5e6a8a',
    cover: ['#141734', '#182544', '#1a3453', '#1c435f', '#24566d', '#356878', '#4a7a84', '#628f94'] },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 1.4, rayCol: '#f6d68e', bg: '#bcc29e', bed: '#4a4630', sky: '#e8cc92', mistCol: '#b8b4a6',
    cover: ['#05273b', '#0e3b4a', '#175058', '#216a6a', '#2b847b', '#55a181', '#adb074', '#dec587'] },
  { h: 10, name: 'midday', shade: 1, rays: 1, rayCol: '#f7e98a', bg: '#a0c8bc', bed: '#4b4a30', sky: '#86bcd4', mistCol: '#a7b4b8',
    cover: ['#052738', '#0e3b4a', '#17535d', '#247072', '#308d8a', '#3caca2', '#71cbb9', '#afe5d5'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.3, rayCol: '#ffc57a', bg: '#c09a7a', bed: '#4e3e2c', sky: '#f0be84', mistCol: '#b29a8a',
    cover: ['#05263e', '#0d3b4c', '#175058', '#206765', '#3a816a', '#7f915f', '#c29e61', '#ebb678'] },
  { h: 18.5, name: 'sunset', shade: 1.1, rays: 0.6, rayCol: '#ffb08a', bg: '#b07a78', bed: '#3e3036', sky: '#e8a296', mistCol: '#9a7e88',
    cover: ['#0e1838', '#072a4a', '#104053', '#1a575d', '#2e7065', '#6e8259', '#bf8c62', '#eaa48c'] },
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
  const val = (k) => (k.day ? { palette: P.palette, bg: P.bg, rayCol: P.rays.color, shade: 1, rays: 1, glow: G.glow, bloom: 1, thresh: 1, corner: G.cornerTint, sat: 0.95, mist: 1, haze: 0.15, fire: 0, sparkle: 0.5, lift: G.lift, gain: G.gain, split: 0.65, leak: 1, drift: 0.35 } : k)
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
// it. At a low sun the dunes' shadows fall over both, and the sand's shade stays a lavender: the summer
// ramp's forest green would go nearly black beside it. Nor is it much lighter (halfway): under the dunes'
// violet dawn the meadow's misty light would glare. Its colour is held back a little, as the sand's finish
// makes every colour stronger.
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
