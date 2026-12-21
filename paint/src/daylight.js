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

// Each key also sets the hour's finish (the painter's glow and corners, see P.grade): glow (the glow's
// colour), bloom (its strength, x P.grade.bloom), thresh (where it starts, x P.grade.threshold),
// corner (the corners' tint), sat (x P.grade.saturation); and the air: mist (x the haze's density, and
// it starts nearer), haze (how much the light glows in the mist, looking toward the sun or moon), fire
// (fireflies over the meadow, 0..1), sparkle (glints on snow and sand, 0..1).
// Night is painted as moonlight, not as darkness: deep indigo shade, the moonlit grass a cool sea-green
// with silvery tips, crisp moon shadows, moonbeams in a little mist, and warm fireflies.
export const KEYS = [
  { h: 0, name: 'night', shade: 0.95, rays: 0.45, rayCol: '#aecbff', bg: '#14244a',
    palette: ['#080d24', '#0d1735', '#132546', '#193553', '#20485e', '#2c5f68', '#4b8681', '#93c2b0'],
    glow: '#c2d8ff', bloom: 0.9, thresh: 1.25, corner: '#1f2456', sat: 1.12, mist: 1.15, haze: 0.28, fire: 1, sparkle: 1 },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.85, rays: 0.4, rayCol: '#f0cde6', bg: '#5a6094',
    palette: ['#1a1d48', '#25306a', '#2f4877', '#3a607e', '#4d7a80', '#76927f', '#b3a98a', '#f0c8a8'],
    glow: '#ffdcea', bloom: 0.95, thresh: 1.0, corner: '#3a3670', sat: 1.12, mist: 1.3, haze: 0.45, fire: 0.12, sparkle: 0.6 },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 1.5, rayCol: '#ffe0a0', bg: '#b4bea6',
    palette: ['#112a3a', '#17423c', '#235f3c', '#3f7f3c', '#78a444', '#b6c856', '#e8dc78', '#fff2b0'],
    glow: '#ffe7a8', bloom: 1.1, thresh: 0.95, corner: '#46667e', sat: 1.05, mist: 1.5, haze: 0.6, fire: 0, sparkle: 0.5 },
  { h: 10, name: 'midday', day: true },
  { h: 15, name: 'midday', day: true },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.3, rayCol: '#ffc77a', bg: '#c59a72',
    palette: ['#142a3e', '#1b4244', '#295c42', '#4d7a38', '#8c983c', '#c8aa48', '#f0c060', '#ffd98e'],
    glow: '#ffcf86', bloom: 1.1, thresh: 0.95, corner: '#3e4c70', sat: 1.06, mist: 1.15, haze: 0.45, fire: 0, sparkle: 0.5 },
  { h: 18.5, name: 'sunset', shade: 1.1, rays: 0.8, rayCol: '#ffac88', bg: '#b07a86',
    palette: ['#1d1b45', '#28305a', '#2f4a5c', '#3b6352', '#5f824a', '#959f4c', '#d8b35a', '#ffd49c'],
    glow: '#ffb48e', bloom: 1.1, thresh: 0.9, corner: '#4b3468', sat: 1.1, mist: 1.2, haze: 0.55, fire: 0, sparkle: 0.6 },
  { h: 19.4, name: 'blue hour', shade: 0.75, rays: 0.35, rayCol: '#c8c4f4', bg: '#3c4680',
    palette: ['#0f1538', '#18234e', '#22345f', '#2c476b', '#385d74', '#4c7679', '#73947f', '#a9b89c'],
    glow: '#d8d4ff', bloom: 0.9, thresh: 1.1, corner: '#2a2c66', sat: 1.1, mist: 1.15, haze: 0.3, fire: 0.55, sparkle: 0.8 },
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
  { h: 0, name: 'night', shade: 0.9, rays: 0.3, rayCol: '#b4ccff', bg: '#1a2a52',
    cover: ['#121b3e', '#192752', '#213566', '#2a4578', '#36588c', '#4a6e9f', '#6a8bb8', '#9fb7da'],
    grass: ['#0c1226', '#121a33', '#1a2440', '#232f4c', '#2e3b57', '#3c4862', '#4d576c', '#636a7a'],
    glow: '#c8dcff', bloom: 0.9, thresh: 1.45, corner: '#20285a', sat: 1.1, mist: 1.1, haze: 0.28, fire: 0, sparkle: 1 },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.85, rays: 0.3, rayCol: '#e8cbec', bg: '#4c568c',
    cover: ['#262d66', '#30397a', '#3d488c', '#4d589a', '#6168a6', '#7d7bb0', '#a291b6', '#d4adb8'],
    grass: ['#161b35', '#222943', '#30364f', '#3f4359', '#504f61', '#625c69', '#756b71', '#887a7a'],
    glow: '#f0dcf6', bloom: 0.8, thresh: 1.3, corner: '#363874', sat: 1.08, mist: 1.15, haze: 0.45, fire: 0, sparkle: 0.7 },
  { h: 6.7, name: 'morning gold', shade: 1.0, rays: 1.3, rayCol: '#ffe2a8', bg: '#8c96c8',
    cover: ['#3a4a96', '#4a5aa8', '#5d6db4', '#7a85bb', '#a29fbd', '#cbb9bd', '#ecd4bc', '#fbe9cc'],
    grass: ['#3a4280', '#544f8c', '#73618f', '#957589', '#b48b84', '#cda383', '#e3b986', '#f1cd97'],
    glow: '#ffe6b8', bloom: 0.75, thresh: 1.4, corner: '#3d4a8a', sat: 1.02, mist: 1.15, haze: 0.55, fire: 0, sparkle: 0.9 },
  { h: 10, name: 'midday', shade: 1.05, rays: 0.7, rayCol: '#fff0d6', bg: '#a3bde0',
    cover: ['#4a5c9c', '#5f74b4', '#7a8fc8', '#9cadd8', '#bfc7e2', '#d8d6e9', '#ebe3e1', '#f7ecdb'],
    grass: ['#4a4b6a', '#655c70', '#857070', '#a5846f', '#bd9874', '#cfab7c', '#ddbc88', '#e9cb9c'],
    glow: '#fff4dc', bloom: 0.35, thresh: 1.6, corner: '#6a7cab', sat: 1.06, mist: 0.9, haze: 0.18, fire: 0, sparkle: 1 },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.2, rayCol: '#ffcf8a', bg: '#c0a2b6',
    cover: ['#4b5596', '#5f6cb0', '#7680bd', '#938cb7', '#b29cb5', '#cfabae', '#ebc2a4', '#fbdca0'],
    grass: ['#3e3d66', '#5a4f72', '#7b6276', '#9c7672', '#bb8c6e', '#d4a46f', '#e7bb78', '#f4cf8a'],
    glow: '#ffd49a', bloom: 0.8, thresh: 1.35, corner: '#4a4a86', sat: 1.04, mist: 1.1, haze: 0.5, fire: 0, sparkle: 0.9 },
  { h: 18.5, name: 'sunset', shade: 0.95, rays: 0.8, rayCol: '#ffb39a', bg: '#a888a8',
    cover: ['#463f86', '#5a529c', '#7064a8', '#8c78ad', '#ab8bac', '#c89ea8', '#e1b2a2', '#f2c8a2'],
    grass: ['#38345f', '#4f466c', '#6c5872', '#8c6b73', '#ad7e72', '#c99272', '#dfa676', '#ecb983'],
    glow: '#ffbca0', bloom: 0.85, thresh: 1.25, corner: '#46387a', sat: 1.05, mist: 1.15, haze: 0.55, fire: 0, sparkle: 0.8 },
  { h: 19.4, name: 'blue hour', shade: 0.75, rays: 0.3, rayCol: '#c8c4f4', bg: '#3a4680',
    cover: ['#1c2554', '#253268', '#30417a', '#3c518b', '#4d6398', '#6378a6', '#8394b6', '#b2bcd0'],
    grass: ['#10162e', '#181f3a', '#222a46', '#2d3551', '#39405b', '#474c65', '#575a6f', '#6a6a7a'],
    glow: '#d8d4ff', bloom: 0.85, thresh: 1.3, corner: '#262c66', sat: 1.08, mist: 1.1, haze: 0.3, fire: 0, sparkle: 0.9 },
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
  { h: 0, name: 'night', shade: 0.9, rays: 0, rayCol: '#b0c8ff', bg: '#182246', dust: '#2b2d4a',
    cover: ['#121836', '#192245', '#212d55', '#2a3a64', '#354873', '#445a83', '#5d7597', '#8fa3be'],
    grass: ['#0d1a28', '#132434', '#1a2f40', '#22394b', '#2c4555', '#38525e', '#476168', '#5c7474'],
    glow: '#c4d4ff', bloom: 0.9, thresh: 1.25, corner: '#22265a', sat: 1.1, mist: 1.1, haze: 0.28, fire: 0, sparkle: 0.5 },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.85, rays: 0, rayCol: '#e6c6e2', bg: '#4f5486', dust: '#5f5a80',
    cover: ['#262a60', '#323872', '#424682', '#56538e', '#6c6096', '#866e9c', '#a47fa0', '#c695a2'],
    grass: ['#162541', '#20324e', '#2d3e58', '#3c4b5f', '#4e5866', '#61646b', '#736f71', '#857c77'],
    glow: '#f0d6ee', bloom: 0.85, thresh: 1.15, corner: '#383470', sat: 1.08, mist: 1.15, haze: 0.4, fire: 0, sparkle: 0.3 },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 0, rayCol: '#ffd9a0', bg: '#b4a2b2', dust: '#d0a07c',
    cover: ['#4b5192', '#625f9e', '#806e9f', '#a07f98', '#bf938b', '#d9aa86', '#eac292', '#f5d8ac'],
    grass: ['#2f4c6b', '#405f6e', '#566f6c', '#6f8068', '#8d9066', '#ada06a', '#cbb177', '#e5c58e'],
    glow: '#ffdcb0', bloom: 0.85, thresh: 1.3, corner: '#4a4886', sat: 1.04, mist: 1.05, haze: 0.5, fire: 0, sparkle: 0.3 },
  { h: 10, name: 'midday', shade: 1.0, rays: 0, rayCol: '#f6e8c8', bg: '#d6c4ac', dust: '#d0a682',
    cover: ['#6a5f98', '#8670a0', '#a4809f', '#c0949a', '#d6a894', '#e5bb92', '#efcb9c', '#f7dcb0'],
    grass: ['#3e5560', '#4c665f', '#5e785d', '#738a5c', '#8e9b5e', '#aaab68', '#c4bb7a', '#dccb92'],
    glow: '#fff0d0', bloom: 0.4, thresh: 1.5, corner: '#86749a', sat: 1.12, mist: 0.8, haze: 0.2, fire: 0, sparkle: 0.25 },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.2, rays: 0, rayCol: '#ffc480', bg: '#cc9e8a', dust: '#d49a6e',
    cover: ['#4d4a8e', '#6a5b96', '#8b6b96', '#ab7d8e', '#c8907f', '#dfa678', '#edbd82', '#f6d29e'],
    grass: ['#314a6a', '#425d6c', '#596f68', '#748060', '#93905c', '#b4a160', '#d3b46e', '#ecc886'],
    glow: '#ffcf98', bloom: 0.85, thresh: 1.25, corner: '#4a3f7a', sat: 1.06, mist: 1.0, haze: 0.5, fire: 0, sparkle: 0.3 },
  { h: 18.5, name: 'sunset', shade: 1.0, rays: 0, rayCol: '#ffb090', bg: '#a68296', dust: '#b4867a',
    cover: ['#3f377c', '#56468a', '#71558c', '#8e6688', '#ab7a80', '#c68f78', '#dfa775', '#efc084'],
    grass: ['#293866', '#3d4a70', '#535b72', '#6d6d6e', '#8b7f6a', '#aa926a', '#c8a672', '#e1bb86'],
    glow: '#ffb898', bloom: 0.9, thresh: 1.2, corner: '#46306c', sat: 1.04, mist: 1.05, haze: 0.55, fire: 0, sparkle: 0.3 },
  { h: 19.4, name: 'blue hour', shade: 0.75, rays: 0, rayCol: '#c8c4f4', bg: '#363e78', dust: '#3e4272',
    cover: ['#1a2050', '#232b62', '#2e3872', '#3a4680', '#4a568c', '#5e6898', '#7a80a6', '#a39fb8'],
    grass: ['#101b31', '#17253d', '#203048', '#2a3b52', '#35465b', '#425263', '#525f6b', '#656d75'],
    glow: '#d8d4ff', bloom: 0.85, thresh: 1.25, corner: '#262a64', sat: 1.08, mist: 1.05, haze: 0.3, fire: 0, sparkle: 0.4 },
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
// here: it is the Meadow's at every hour, turned a little cooler and richer (marshGrass below).
export const MARSH = [
  { h: 0, name: 'night', shade: 0.55, rays: 0, rayCol: '#a8c0d0', bg: '#13233a', bed: '#151b1e', sky: '#283b56', mistCol: '#2a3446',
    cover: ['#0a1420', '#0e1b2a', '#132434', '#192e3e', '#203948', '#294452', '#34505c', '#415d68'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.4, rays: 0.2, rayCol: '#c8c8e0', bg: '#48608a', bed: '#2b2c3a', sky: '#6a7aa8', mistCol: '#5e6a8a',
    cover: ['#141a36', '#1b2645', '#233352', '#2c425f', '#38526b', '#486377', '#5c7584', '#748892'] },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 1.4, rayCol: '#f6d68e', bg: '#a6b4b2', bed: '#4a4630', sky: '#e8cc92', mistCol: '#b8b4a6',
    cover: ['#10293a', '#133c4a', '#175258', '#1f6a68', '#3a8478', '#6e9a80', '#a8aa80', '#d8c08e'] },
  { h: 10, name: 'midday', shade: 1, rays: 1, rayCol: '#f7e98a', bg: '#a3c2bc', bed: '#4b4a30', sky: '#86bcd4', mistCol: '#a7b4b8',
    cover: ['#0b2a3a', '#0e3d4c', '#12545f', '#177073', '#20908c', '#3aaca4', '#6fc6b8', '#ace2d2'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.3, rayCol: '#ffc57a', bg: '#c09a7a', bed: '#4e3e2c', sky: '#f0be84', mistCol: '#b29a8a',
    cover: ['#122838', '#163b48', '#1c5052', '#2a6660', '#4c7c68', '#84906a', '#bf9e6c', '#e8b67c'] },
  { h: 18.5, name: 'sunset', shade: 1.1, rays: 0.6, rayCol: '#ffb08a', bg: '#b07a78', bed: '#3e3036', sky: '#e8a296', mistCol: '#9a7e88',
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
const NUM = ['shade', 'rays', 'bloom', 'thresh', 'sat', 'mist', 'haze', 'fire', 'sparkle']
const HEX = ['bg', 'rayCol', 'glow', 'corner', 'dust']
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
  // midday is the tuned look itself
  const G = P.grade
  const val = (k) => (k.day ? { palette: P.palette, bg: P.bg, rayCol: P.rays.color, shade: 1, rays: 1, glow: G.glow, bloom: 1, thresh: 1, corner: G.cornerTint, sat: 1, mist: 1, haze: 0.15, fire: 0, sparkle: 0.5 } : k)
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
  for (const k of ['bg', 'rayCol', 'glow', 'corner']) out[k] = mixHex(key[k], W[k] ?? key[k], winter)
  // the Marsh's water: the silt under it, the sky it mirrors, the colour rain fills the distance with
  for (const k of ['bed', 'sky', 'mistCol']) out[k] = extra(k)
  return out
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
