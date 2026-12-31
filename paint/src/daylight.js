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
// (fire: how many of the Meadow's fireflies are out: FIRE below)

export const KEYS = [
  { h: 0, name: 'night', shade: 0.9, rays: 0, rayCol: '#cfe6e4', bg: '#1a3a4c',
    palette: ['#06131d', '#09202c', '#0d2f38', '#143f43', '#205250', '#33675d', '#53806c', '#86a287'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.55, rays: 0.2, rayCol: '#e0d0dc', bg: '#6a7ba0',
    palette: ['#0f1d3a', '#152f4b', '#1c4658', '#295d61', '#43786b', '#6e9478', '#a1ac89', '#d0c3a2'] },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 1.4, rayCol: '#f6d68e', bg: '#9fb0b0',
    palette: ['#122a38', '#1a4038', '#2a5a3a', '#4c7a36', '#86a03e', '#bdc054', '#e2d26c', '#f8e49a'] },
  { h: 10, name: 'midday', day: true },
  { h: 15, name: 'midday', day: true },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 1.3, rayCol: '#ffc57a', bg: '#c09470',
    palette: ['#142838', '#1d4040', '#2f5a40', '#557636', '#8c943c', '#c4a748', '#e8bc5c', '#fcd488'] },
  { h: 18.5, name: 'sunset', shade: 1.1, rays: 0.6, rayCol: '#ffb08a', bg: '#b07a78',
    palette: ['#1a1a35', '#2a2c48', '#44454f', '#62604e', '#8a7a4e', '#b98d58', '#e2a062', '#f8bf86'] },
  { h: 19.4, name: 'blue hour', shade: 0.55, rays: 0.15, rayCol: '#d8a8b8', bg: '#565c8c',
    palette: ['#101a3a', '#162b4c', '#1d4259', '#295862', '#3d6d6a', '#5f8573', '#8f9b83', '#c2b097'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of KEYS) if (k.same !== undefined) Object.assign(k, { ...KEYS[k.same], h: k.h, name: k.name })

// How much the snow glints at an hour, clear of cloud: as the Dunes' sand does (their film's sparkle). Little by
// night: on the dark snow they show the most, and more would look like stars
const SPARKLE = [[0, 0.17], [4.5, 0.17], [5.5, 0.2], [6.7, 0.4], [10, 0.42], [15, 0.42], [17.5, 0.32], [18.5, 0.28], [19.4, 0.2], [20.6, 0.17], [24, 0.17]]
// The Meadow's fireflies: how many are out (0..1) at an hour: the first just after the sun has set, the most in the first
// hours of the dark, fewer and fewer through the night, the last gone at first light
const FIRE = [[0, 0.8], [3, 0.6], [4.6, 0.45], [5.3, 0.1], [5.8, 0], [18.9, 0], [19.5, 0.5], [20.3, 1], [22.5, 1], [24, 0.8]]
export const firefliesAt = (hour) => along(FIRE, hour)
export const snowSparkle = (hour) => along(SPARKLE, hour)
function along(table, hour) {
  const h = ((hour % 24) + 24) % 24
  let i = 0
  while (i < table.length - 2 && table[i + 1][0] <= h) i++
  const [a, x] = table[i], [b, y] = table[i + 1]
  return x + (y - x) * smooth((h - a) / (b - a))
}

// Snow (P.snow): the same hours keyed for a snowfield, from the three snow references. cover is the
// snow's own ramp (shade → light): shade a blue that turns violet at low sun and never greys toward
// black, light a cream that never reaches paper white; it hue-shifts as it lightens like the grass's
// (midday: blue-grey → blue-white, ref 1; morning: ultramarine → cream, ref 2; evening: periwinkle →
// lavender → mauve → peach → gold, ref 3). grass is the grass's ramp once the snow has turned it:
// dry straw-tan in the light (ref 1's tufts), cooling to the snow's blue in the shade. Midday is keyed
// here too, as snow has no tuned look of its own.
export const WINTER = [
  { h: 0, name: 'night', shade: 0.9, rays: 0, rayCol: '#cfe2ea', bg: '#213c5a',
    cover: ['#0e1d37', '#152b49', '#1f3d5d', '#2d5270', '#406883', '#5a8196', '#7b9ba9', '#a8bebf'],
    grass: ['#0b1525', '#132135', '#1d2f42', '#2d3f4d', '#415157', '#5a645f', '#777a69', '#9a967a'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.55, rays: 0.2, rayCol: '#e4cddc', bg: '#7180aa',
    cover: ['#233468', '#30477d', '#425e92', '#5a77a3', '#7891b2', '#99aabf', '#bbbfca', '#e2d5cd'],
    grass: ['#1b2348', '#2d3558', '#454a66', '#625f6f', '#837573', '#a58e78', '#c5a882', '#dcc295'] },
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

// The Dunes (P.sand), keyed for sand, on hours of their own (a first light before the sun is up, an afterglow once it
// has gone). cover is the sand's own ramp: its shade is the sand's colour gone deeper and redder, a warm umber (the
// sunlit sand all round fills it with its own light; never purple), rising through ochre and honey to a cream that
// never reaches paper white. Midday is the palest; the golden hours carry the most colour, the evening redder than
// the morning, then a terracotta sunset and afterglow. Only then does the sky fill it, a teal-blue shade under
// silver-green moonlight. grass is the dune grass, the picture's cool half by day: teal-green in its shade, gold
// where the low sun reaches it. No godrays: the desert sky has no clouds to break the sun into beams. dust is the
// colour a dust haze or a sandstorm fills the distance with. fog: how thick the distance is (x P.light.fog).
// And each hour's air and finish (P.air, P.film, P.grade; shaders: airFrag, film): haze, how much of it hangs in the
// air; glow, bloom, thresh, the glow's colour, strength and onset; corner, sat, the corners' tint and the colour's
// strength; lift, gain, split, what the darks and the lights lean toward and how far; leak, the light from the
// sun's side; drift, the colour's drift over the land; sparkle, how much the sand glints.
export const DESERT = [
  { h: 0, name: 'night', shade: 0.92, rays: 0, rayCol: '#b6e0e7', bg: '#072a39', dust: '#223e3c', glow: '#bfe7e7', bloom: 0.9, thresh: 1.2, corner: '#072d3e', sat: 1.04, fog: 1.1, haze: 0.18, sparkle: 0.5, lift: '#03212b', gain: '#cce2c7', split: 0.8, leak: 0.8, drift: 0.3,
    cover: ['#001420', '#03202c', '#09303d', '#18414b', '#2c545b', '#466b6d', '#688883', '#9bb1a3'],
    grass: ['#001319', '#011f22', '#062929', '#0d352f', '#184035', '#274d3d', '#3a5a45', '#506950'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.36, rays: 0, rayCol: '#f7d4ab', bg: '#a4ac90', dust: '#8d7e62', glow: '#fbe2bd', bloom: 0.85, thresh: 1.15, corner: '#32554c', sat: 1.04, fog: 1.15, haze: 0.28, sparkle: 0.3, lift: '#123831', gain: '#f8d9aa', split: 0.9, leak: 1.1, drift: 0.3,
    cover: ['#233d40', '#3d524c', '#646550', '#8b775a', '#ae8b68', '#cba279', '#e2bd8f', '#f1d7ad'],
    grass: ['#052727', '#0f3730', '#1e4737', '#33563c', '#4a6440', '#647244', '#817f4a', '#a29159'] },
  { h: 6.7, name: 'morning gold', shade: 1.1, rays: 0, rayCol: '#ffe2a4', bg: '#e8d29e', dust: '#dbb37d', glow: '#ffe5b0', bloom: 0.85, thresh: 1.3, corner: '#85694d', sat: 1.04, fog: 1.05, haze: 0.3, sparkle: 0.3, lift: '#492e1e', gain: '#fceabe', split: 0.9, leak: 1.25, drift: 0.3,
    cover: ['#533928', '#724f36', '#916843', '#b0824f', '#cc9f5f', '#e2bd79', '#f0d799', '#fbedbe'],
    grass: ['#11311e', '#254526', '#3e592b', '#5a6c2e', '#798031', '#9d9435', '#c0a642', '#e1bc62'] },
  { h: 10, name: 'midday', shade: 1.05, rays: 0, rayCol: '#fdf0cc', bg: '#ecdeb3', dust: '#e4c28e', glow: '#fff4d2', bloom: 0.45, thresh: 1.5, corner: '#a58e70', sat: 1.05, fog: 0.85, haze: 0.14, sparkle: 0.25, lift: '#553c2a', gain: '#fdf2cf', split: 0.8, leak: 0.95, drift: 0.3,
    cover: ['#604734', '#7f5e43', '#9e7853', '#bb9161', '#d5ad72', '#e7c689', '#f2dca8', '#fbeec8'],
    grass: ['#24361d', '#384a26', '#505d2c', '#686f32', '#818136', '#9d923c', '#bba447', '#d8b75f'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.15, rays: 0, rayCol: '#ffd28a', bg: '#e8c180', dust: '#dfa86c', glow: '#ffd694', bloom: 0.9, thresh: 1.25, corner: '#77553f', sat: 1.05, fog: 1, haze: 0.3, sparkle: 0.3, lift: '#45281a', gain: '#fbe5bd', split: 0.9, leak: 1.35, drift: 0.3,
    cover: ['#4d3020', '#6d452d', '#8d5c38', '#af7743', '#ce9450', '#e6b468', '#f4d18b', '#fce8b4'],
    grass: ['#0e2e1d', '#244325', '#3c5629', '#58692b', '#797c2c', '#9e8f30', '#c4a240', '#e7b762'] },
  { h: 18.5, name: 'sunset', shade: 1.05, rays: 0, rayCol: '#f8bd85', bg: '#d89d69', dust: '#c3855b', glow: '#f9cca1', bloom: 0.95, thresh: 1.2, corner: '#694637', sat: 1.05, fog: 1.05, haze: 0.31, sparkle: 0.3, lift: '#3d2016', gain: '#fad5ae', split: 0.95, leak: 1.35, drift: 0.3,
    cover: ['#43291e', '#623d2d', '#82543b', '#a36b46', '#c3864f', '#dea462', '#efc380', '#fadea6'],
    grass: ['#062725', '#143c2e', '#2b4f31', '#4a6030', '#6e712e', '#978230', '#c29442', '#e6aa67'] },
  { h: 18.95, name: 'afterglow', shade: 0.52, rays: 0, rayCol: '#f8c698', bg: '#a17f5d', dust: '#977253', glow: '#fad3aa', bloom: 0.9, thresh: 1.22, corner: '#59392e', sat: 1.05, fog: 1.05, haze: 0.25, sparkle: 0.35, lift: '#3a1d19', gain: '#fad1a6', split: 0.92, leak: 1.1, drift: 0.3,
    cover: ['#381e19', '#523127', '#6f4535', '#8d5b42', '#ac724f', '#c78d5f', '#deaa78', '#edc99a'],
    grass: ['#012021', '#0a312d', '#164235', '#28533a', '#41633d', '#61743f', '#8c8342', '#b69658'] },
  { h: 19.4, name: 'blue hour', shade: 0.4, rays: 0, rayCol: '#b9decd', bg: '#31606a', dust: '#486558', glow: '#cfe6c9', bloom: 0.85, thresh: 1.25, corner: '#0e3b49', sat: 1.04, fog: 1.05, haze: 0.2, sparkle: 0.4, lift: '#052932', gain: '#d9d7b1', split: 0.9, leak: 0.95, drift: 0.3,
    cover: ['#03192c', '#082a3e', '#143c4e', '#27525f', '#3f6a70', '#61847f', '#90998a', '#cbb797'],
    grass: ['#00181f', '#022629', '#0a3433', '#14413a', '#214e40', '#345b47', '#49684f', '#61775a'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of DESERT) if (k.same !== undefined) Object.assign(k, { ...DESERT[k.same], h: k.h, name: k.name })
// The Rocky Dunes': the same hours over orange sand, ground from the red rock round it: apricot in the sun, going over rose to violet in the shade. Each hour's light does to it what it does
// to the Dunes' (their ramp then over their ramp at midday); the air takes on a little of it
export const RED_SAND = ['#432338', '#653447', '#8d484c', '#b46451', '#d38358', '#e59c67', '#efb480', '#f8cf9e']

// The Volcano (P.volcano): the same hours seen through smoke. The day is dim and grey-violet, the low sun comes through
// amber, and by night the magma is most of the light there is. As the Dunes' keys: cover is the ash's ramp (cool, lavender in its
// lights), rock the bare rock's (near-black plum to slate), grass what the summer's turns to there, and tuft what the grass that
// has taken hold in the ash has (Ashgrass: a dusky violet, that takes on the hour's own warmth); dust is what the smoke fills the
// distance with; glow, the colour of what glows in the finish: here that is the magma, so it is warm at every hour, and
// strongest in the dark.
export const VOLCANO = [
  { h: 0, name: 'night', shade: 0.8, rays: 0, rayCol: '#a9b4cf', bg: '#1f1823', dust: '#2b1d22', glow: '#ffb488', bloom: 1.5, thresh: 1.2, corner: '#0d0912', sat: 1.02, fog: 1.1, haze: 0.2, sparkle: 0.2, lift: '#0e0a16', gain: '#e8cdbd', split: 0.6, leak: 0, drift: 0.3,
    cover: ['#0a0911', '#11101a', '#1a1926', '#252433', '#333141', '#454353', '#5d5a69', '#7a7683'],
    rock: ['#050408', '#09080e', '#0f0d15', '#16141e', '#1f1c28', '#2b2835', '#3b3745', '#504b59'],
    grass: ['#040c0c', '#081312', '#0d1b19', '#142521', '#1d302b', '#2a3f38', '#3c5147', '#546759'],
    tuft: ['#09080d', '#0f0d15', '#17151f', '#211d2b', '#2d2837', '#3b3544', '#4b4352', '#5d5461'] },
  { h: 4.6, name: 'night', same: 0 },
  { h: 5.6, name: 'first light', shade: 0.45, rays: 0, rayCol: '#e6bfa6', bg: '#65596a', dust: '#6a5757', glow: '#ffb98f', bloom: 1.15, thresh: 1.2, corner: '#231c2b', sat: 1.02, fog: 1.15, haze: 0.26, sparkle: 0.15, lift: '#1b1526', gain: '#efd2c0', split: 0.7, leak: 0.3, drift: 0.3,
    cover: ['#191623', '#282433', '#3a3545', '#504958', '#69606b', '#857a80', '#a49796', '#c4b4ac'],
    rock: ['#0c0a11', '#14111b', '#1f1a26', '#2c2632', '#3b343f', '#4d454f', '#645a62', '#807479'],
    grass: ['#0d1816', '#17251e', '#253427', '#374531', '#4d583c', '#676e4a', '#868760', '#a7a27c'],
    tuft: ['#17131e', '#241f2e', '#352e40', '#494053', '#5f5466', '#786a78', '#938289', '#ae9c9c'] },
  { h: 6.9, name: 'smoky morning', shade: 0.85, rays: 0, rayCol: '#f2c69c', bg: '#a08a84', dust: '#94796c', glow: '#ffc198', bloom: 0.9, thresh: 1.3, corner: '#3a2d38', sat: 1.02, fog: 1.1, haze: 0.28, sparkle: 0.2, lift: '#2a2030', gain: '#f6dcc2', split: 0.75, leak: 0.6, drift: 0.3,
    cover: ['#231d2a', '#372f3c', '#4f4550', '#6b5e65', '#89797a', '#a89690', '#c5b3a5', '#dfcdb9'],
    rock: ['#120f16', '#1e1922', '#2d252e', '#3f343c', '#54464b', '#6c5b5c', '#887372', '#a78f8a'],
    grass: ['#172117', '#26321e', '#3a4527', '#525930', '#6d6e3b', '#8b864a', '#aba163', '#cabc82'],
    tuft: ['#17131d', '#241e2b', '#342c3b', '#473d4c', '#5c4f5b', '#73646b', '#8c7c7c', '#a8968e'] },
  { h: 10, name: 'smoky day', shade: 0.85, rays: 0, rayCol: '#e9dccb', bg: '#8f8793', dust: '#857b83', glow: '#ffc8a4', bloom: 0.75, thresh: 1.4, corner: '#3b3543', sat: 1.02, fog: 1, haze: 0.2, sparkle: 0.2, lift: '#292435', gain: '#efe6e4', split: 0.6, leak: 0.2, drift: 0.3,
    cover: ['#29242f', '#3b3541', '#504955', '#676069', '#80787f', '#9a9297', '#b4acae', '#cdc6c5'],
    rock: ['#151219', '#201b25', '#2e2732', '#3e3641', '#504753', '#655b67', '#7e737e', '#9b9098'],
    grass: ['#1a2419', '#293522', '#3c482b', '#525c35', '#6a7141', '#858750', '#a3a067', '#c1b985'],
    tuft: ['#17141f', '#231f2d', '#322d3e', '#433c50', '#554c61', '#696074', '#7f7588', '#988e9e'] },
  { h: 15, name: 'smoky day', same: 4 },
  { h: 17.5, name: 'amber evening', shade: 1, rays: 0, rayCol: '#ffb878', bg: '#b58a6b', dust: '#a2745a', glow: '#ffbb88', bloom: 0.95, thresh: 1.3, corner: '#43293a', sat: 1.03, fog: 1.05, haze: 0.3, sparkle: 0.25, lift: '#2f1b2a', gain: '#fad8b0', split: 0.9, leak: 0.9, drift: 0.3,
    cover: ['#241b29', '#3a2b38', '#554047', '#745753', '#94705f', '#b48d6e', '#d1ab83', '#e9ca9e'],
    rock: ['#130e15', '#20161f', '#31222a', '#463136', '#5e4242', '#79564e', '#97705f', '#b78e77'],
    grass: ['#182016', '#282f1c', '#3e4124', '#57532b', '#736733', '#937f3f', '#b59a52', '#d6b86f'],
    tuft: ['#1a141f', '#291f2d', '#3b2d3c', '#503c49', '#684e57', '#826564', '#9d7f73', '#ba9b85'] },
  { h: 18.6, name: 'red sunset', shade: 0.95, rays: 0, rayCol: '#f7935c', bg: '#94604f', dust: '#8a5648', glow: '#ffae7c', bloom: 1.1, thresh: 1.25, corner: '#331c2e', sat: 1.03, fog: 1.1, haze: 0.32, sparkle: 0.25, lift: '#25142a', gain: '#f8c49a', split: 0.95, leak: 0.9, drift: 0.3,
    cover: ['#1d1524', '#302231', '#4a333f', '#694749', '#8b5c50', '#ad7659', '#cb946a', '#e4b585'],
    rock: ['#0f0a12', '#1a111b', '#2a1b25', '#3d272e', '#543538', '#6e4742', '#8c5e50', '#ac7a65'],
    grass: ['#101a16', '#1f291c', '#343a23', '#4d4a29', '#6a5c30', '#8b723a', '#af8c4b', '#d1a966'],
    tuft: ['#17111d', '#241a2a', '#362638', '#4b3443', '#62454e', '#7d5a59', '#9a7365', '#b98f77'] },
  { h: 19.5, name: 'ember dusk', shade: 0.4, rays: 0, rayCol: '#c3a9b4', bg: '#493a49', dust: '#4a343a', glow: '#ffb185', bloom: 1.35, thresh: 1.2, corner: '#1a1120', sat: 1.02, fog: 1.1, haze: 0.24, sparkle: 0.2, lift: '#160f1f', gain: '#efc9b2', split: 0.75, leak: 0.3, drift: 0.3,
    cover: ['#121019', '#1d1a28', '#2c2838', '#3e384a', '#544c5b', '#6e646e', '#8c8083', '#ab9d99'],
    rock: ['#09070d', '#100d15', '#19151f', '#241f2b', '#322b37', '#443b46', '#5a4f58', '#75676d'],
    grass: ['#091312', '#111d19', '#1c2a21', '#2a382a', '#3c4834', '#525b40', '#6e7253', '#8e8c6d'],
    tuft: ['#0f0d15', '#181520', '#241f2f', '#322b3e', '#42394e', '#554a5e', '#6a5f6d', '#81757e'] },
  { h: 20.7, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of VOLCANO) if (k.same !== undefined) Object.assign(k, { ...VOLCANO[k.same], h: k.h, name: k.name })
// the magma's ramp, by how hot it is: crust gone dark, the dull red it goes through, orange, and the yellow of what has only
// just come up. It is its own light, so no hour changes it
export const MAGMA = ['#1d1418', '#3a1a1c', '#7a1f16', '#c23a12', '#ee6a14', '#ffa02a', '#ffd25e', '#fff0b0']

// The Exotic Dunes (P.exotic): peach sand under a clear sky, whose shade is the sky's own slate blue (not the Dunes' umber: the
// light here falls between rocks). As the Dunes' keys: cover is the sand's ramp, rock the rocks' rust; violet and cyan are the
// two colours the mineral slides between; grass what the summer's turns to there, and tuft what the grass that grows
// there has (Opalgrass: teal in its shade, violet where the light is on it). dust is the violet haze.
export const EXOTIC = [
  { h: 0, name: 'night', shade: 0.9, rays: 0, rayCol: '#b9cbea', bg: '#141f38', dust: '#2b2c4c', glow: '#b9b4ff', bloom: 1.15, thresh: 1.12, corner: '#0a1230', sat: 1.05, fog: 1.1, haze: 0.2, sparkle: 0.8, lift: '#070f2a', gain: '#d2d6ea', split: 0.7, leak: 0.7, drift: 0.3,
    cover: ['#0d1726', '#152238', '#1d2c49', '#2c375a', '#33486a', '#425b75', '#67737e', '#9b9a93'],
    rock: ['#08070e', '#120d12', '#1c1114', '#251617', '#291d1f', '#382a2b', '#584543', '#886d63'],
    violet: ['#050b17', '#0e1524', '#161e34', '#1d2549', '#2b3262', '#3d4277', '#5b5a87', '#8a87aa'],
    cyan: ['#071325', '#0f243c', '#1a3859', '#264d78', '#335e89', '#497397', '#6a8ea5', '#a0b6bf'],
    grass: ['#05111b', '#071d26', '#0c272f', '#0f3438', '#163f40', '#224c49', '#335a52', '#476a5d'],
    tuft: ['#040d18', '#051824', '#062430', '#092f40', '#0a374e', '#13455f', '#2c5c78', '#6170a0'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.4, rays: 0, rayCol: '#f4cdbb', bg: '#a898b0', dust: '#8f86ab', glow: '#f3cfe0', bloom: 0.9, thresh: 1.15, corner: '#3d3a62', sat: 1.04, fog: 1.12, haze: 0.28, sparkle: 0.4, lift: '#1b1f45', gain: '#f8dccb', split: 0.85, leak: 1, drift: 0.3,
    cover: ['#1b2439', '#273352', '#344368', '#595876', '#92747d', '#bf8b82', '#dfa18a', '#f1bc9c'],
    rock: ['#130f19', '#20171f', '#311f22', '#452825', '#5e3831', '#7e4b41', '#a26a5b', '#c18c77'],
    violet: ['#0d1525', '#192237', '#25304c', '#323b69', '#4f4f88', '#6e65a1', '#9382b2', '#bbaacc'],
    cyan: ['#102138', '#1a3657', '#2a5380', '#4075aa', '#5c90bd', '#80abca', '#aac8d6', '#d5e2e3'],
    grass: ['#0b252d', '#103639', '#184644', '#28564b', '#3c6651', '#537656', '#6e845a', '#8e9865'],
    tuft: ['#081727', '#0b2635', '#0e3848', '#154a5c', '#1d5769', '#2c6879', '#4d8194', '#868bb9'] },
  { h: 6.7, name: 'morning gold', shade: 1.05, rays: 0, rayCol: '#ffd9ac', bg: '#ecc4a8', dust: '#cfaabb', glow: '#ffdcc0', bloom: 0.85, thresh: 1.3, corner: '#6d5276', sat: 1.04, fog: 1.02, haze: 0.28, sparkle: 0.9, lift: '#33274a', gain: '#fde6c8', split: 0.85, leak: 1.2, drift: 0.3,
    cover: ['#202737', '#2d374e', '#3e4762', '#6a5e6d', '#aa8373', '#d5a282', '#edb893', '#fbcfac'],
    rock: ['#151019', '#24191f', '#382223', '#502e27', '#6c4033', '#8e5746', '#af7663', '#cc9882'],
    violet: ['#0e1625', '#1c2438', '#28324e', '#373f6b', '#59588d', '#7b72ae', '#a192c2', '#c8b9dd'],
    cyan: ['#122239', '#1d3858', '#2e5781', '#467bab', '#689ec4', '#91c3dc', '#bbe0ec', '#e5f6f8'],
    grass: ['#05312a', '#144637', '#295c40', '#427148', '#5d874f', '#7e9d54', '#a0b15c', '#c3c874'],
    tuft: ['#0a1927', '#0d2836', '#113a47', '#194e5b', '#22626a', '#337882', '#5591a3', '#8f98ca'] },
  { h: 10, name: 'midday', shade: 1, rays: 0, rayCol: '#fdeedb', bg: '#ecc9b3', dust: '#c9b0cb', glow: '#fff0e6', bloom: 0.5, thresh: 1.5, corner: '#77658a', sat: 1.04, fog: 0.85, haze: 0.13, sparkle: 1, lift: '#2f2f50', gain: '#fdf1e2', split: 0.7, leak: 0.85, drift: 0.3,
    cover: ['#1f2838', '#2c3850', '#3d4a66', '#6b6478', '#b08d86', '#daaa93', '#efbca2', '#fbd0b5'],
    rock: ['#15111a', '#241a20', '#382324', '#52302a', '#724539', '#925b4c', '#b27969', '#cd9985'],
    violet: ['#0e1726', '#1c2539', '#293450', '#3a4372', '#5f5f9c', '#8179bb', '#a596cc', '#c9bbe2'],
    cyan: ['#12233a', '#1d3a5a', '#2f5a85', '#4a83b8', '#6fabd8', '#97cdec', '#bfe6f7', '#e6f8fd'],
    grass: ['#193729', '#294c36', '#3d613f', '#527448', '#67884f', '#819b56', '#9daf5f', '#bbc271'],
    tuft: ['#0a1a28', '#0d2937', '#113c4a', '#1a5362', '#256a77', '#357f8e', '#5796ad', '#9099d0'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.1, rays: 0, rayCol: '#ffca95', bg: '#e8b592', dust: '#cb9cab', glow: '#ffcfae', bloom: 0.9, thresh: 1.25, corner: '#654467', sat: 1.05, fog: 1, haze: 0.28, sparkle: 1, lift: '#332046', gain: '#fce0c0', split: 0.88, leak: 1.3, drift: 0.3,
    cover: ['#222433', '#2f334a', '#40435c', '#6c5864', '#ad7a64', '#d99a70', '#f1b386', '#fccba3'],
    rock: ['#151018', '#25181e', '#382122', '#502b25', '#6c3d30', '#8d5441', '#b0755f', '#cb967e'],
    violet: ['#0e1524', '#1c2336', '#27304a', '#363b64', '#555282', '#786ea2', '#9f8eba', '#c6b6d7'],
    cyan: ['#122036', '#1c3654', '#2d537a', '#4473a0', '#6394b4', '#8cb9cc', '#b9dbe2', '#e2f2f1'],
    grass: ['#042e28', '#144435', '#28593e', '#406e45', '#5e8349', '#80994e', '#a5ae57', '#cbc36e'],
    tuft: ['#0a1724', '#0d2532', '#103643', '#184954', '#215a5f', '#317276', '#548d9a', '#8e95c3'] },
  { h: 18.5, name: 'sunset', shade: 1.02, rays: 0, rayCol: '#f9b08e', bg: '#cf8f8a', dust: '#b3839f', glow: '#ffc0b4', bloom: 0.95, thresh: 1.2, corner: '#553560', sat: 1.05, fog: 1.05, haze: 0.3, sparkle: 0.8, lift: '#2b1a46', gain: '#fbd0b4', split: 0.92, leak: 1.3, drift: 0.3,
    cover: ['#222137', '#2f2f4e', '#403d61', '#695069', '#a56f64', '#d18c69', '#eca67b', '#fac296'],
    rock: ['#150e18', '#24171e', '#371f22', '#4d2825', '#66392d', '#864e3d', '#aa6e5a', '#c79078'],
    violet: ['#0d1323', '#1b2035', '#262d49', '#333862', '#514c7c', '#716597', '#9886af', '#c0afcd'],
    cyan: ['#111f35', '#1c3353', '#2b4e78', '#416d9d', '#5d89ab', '#84abbe', '#b0cdd4', '#dce8e5'],
    grass: ['#0a262b', '#0e3b39', '#1c5042', '#366345', '#577746', '#7d8b46', '#a8a04e', '#ceb669'],
    tuft: ['#091625', '#0d2333', '#0f3242', '#164353', '#1e535c', '#2e686e', '#50848f', '#8a8eb8'] },
  { h: 18.95, name: 'afterglow', shade: 0.52, rays: 0, rayCol: '#f2b3a4', bg: '#94718e', dust: '#8a6c92', glow: '#f2b9d6', bloom: 0.95, thresh: 1.18, corner: '#42305c', sat: 1.05, fog: 1.05, haze: 0.26, sparkle: 0.6, lift: '#241a46', gain: '#f5ccc0', split: 0.9, leak: 1.1, drift: 0.3,
    cover: ['#1c1e35', '#282b4c', '#36375e', '#5b4765', '#915f64', '#bc7966', '#db9174', '#edaf8b'],
    rock: ['#120c16', '#1f141c', '#301b1f', '#422321', '#593029', '#774337', '#9b6152', '#ba846e'],
    violet: ['#0b1120', '#171d31', '#212843', '#2d315a', '#474272', '#645889', '#8a779f', '#b2a0bd'],
    cyan: ['#0e1c32', '#182f4e', '#264771', '#396292', '#52789d', '#7495ab', '#9fb6bf', '#ccd5d4'],
    grass: ['#061e26', '#0d2f35', '#124141', '#1c534a', '#306550', '#4c7854', '#768a54', '#a19f62'],
    tuft: ['#081323', '#0a1f30', '#0c2d3e', '#133c4d', '#1a4855', '#285a64', '#487482', '#8181aa'] },
  { h: 19.4, name: 'blue hour', shade: 0.4, rays: 0, rayCol: '#bfc4ea', bg: '#3d4a74', dust: '#51527e', glow: '#c5b8ff', bloom: 1, thresh: 1.15, corner: '#1a2350', sat: 1.05, fog: 1.05, haze: 0.22, sparkle: 0.6, lift: '#0f1a42', gain: '#d9d2ea', split: 0.85, leak: 0.9, drift: 0.3,
    cover: ['#121c35', '#1c294c', '#253561', '#384374', '#435983', '#5b7188', '#8e8285', '#cba088'],
    rock: ['#0c0a14', '#181119', '#24171c', '#2e1d1f', '#352628', '#493636', '#6f504b', '#a27665'],
    violet: ['#08101f', '#131b2f', '#1c2641', '#252f5c', '#38407a', '#4d528e', '#6c6795', '#9e90ae'],
    cyan: ['#0b1a30', '#142c4c', '#21456f', '#305f96', '#4175a9', '#5b8cb4', '#7fa0b6', '#b5c0c3'],
    grass: ['#071622', '#0a242e', '#11323a', '#163f44', '#1d4d4d', '#2d5b55', '#40695d', '#577867'],
    tuft: ['#061222', '#071e2f', '#092c3e', '#0d3a51', '#104661', '#1a5672', '#366883', '#71759f'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of EXOTIC) if (k.same !== undefined) Object.assign(k, { ...EXOTIC[k.same], h: k.h, name: k.name })

// The Exotic Stream (P.pink): pink salt round a dark green river, in the Exotic Dunes' light and air. cover is the pale sand's ramp; hot and rose
// the salt's, in its deep zones and its light ones; water the river's, near black through emerald to a pale green; tuft its own grass's
// (Glasswort), and red what that turns to by the salt. bed: what lies on the river's floor, sky: what its water mirrors
export const PINK = [
  { h: 0, name: 'night', shade: 0.9, rays: 0, rayCol: '#b9cbea', bg: '#1d1834', dust: '#37263f', glow: '#b9b4ff', bloom: 1.15, thresh: 1.12, corner: '#0a1230', sat: 1.05, fog: 1.1, haze: 0.2, sparkle: 0.4, lift: '#070f2a', gain: '#d2d6ea', split: 0.7, leak: 0.7, drift: 0.3,
    bed: '#414655', sky: '#146c8f', mist: '#32283e',
    cover: ['#16162a', '#24213d', '#322e50', '#443d5e', '#454969', '#4e5b75', '#6e7985', '#a0a5a5'],
    hot: ['#140b21', '#23122f', '#351c3c', '#442449', '#492a53', '#52395e', '#6b566f', '#998894'],
    rose: ['#1d152c', '#2f213b', '#432e4b', '#553b5b', '#574567', '#5d5471', '#766f83', '#a39da4'],
    water: ['#010a11', '#021922', '#022431', '#002d3b', '#003440', '#00444b', '#20635f', '#89a296'],
    tuft: ['#050b0b', '#0a1411', '#101d19', '#122621', '#052c29', '#0d3a32', '#34503f', '#69765a'],
    red: ['#130811', '#22101c', '#301726', '#3d1d30', '#412238', '#4c2e41', '#64434e', '#8d7071'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.4, rays: 0, rayCol: '#f4cdbb', bg: '#a988ab', dust: '#9f7a97', glow: '#f3cfe0', bloom: 0.9, thresh: 1.15, corner: '#3d3a62', sat: 1.04, fog: 1.12, haze: 0.28, sparkle: 0.2, lift: '#1b1f45', gain: '#f8dccb', split: 0.85, leak: 1, drift: 0.3,
    bed: '#917371', sky: '#93a5b2', mist: '#957d96',
    cover: ['#27223f', '#3c3059', '#524572', '#795f7e', '#a57580', '#c78c89', '#e4ac9b', '#f4cdb8'],
    hot: ['#231333', '#391c47', '#542b59', '#743a68', '#934672', '#ab5a7f', '#c57c92', '#dfaab1'],
    rose: ['#302044', '#4a3057', '#69446d', '#8e5d81', '#ae7290', '#c4879b', '#d9a4ad', '#eac6c6'],
    water: ['#03131c', '#072733', '#0a3847', '#104a4f', '#205a4b', '#3f7156', '#7b946e', '#cecdac'],
    tuft: ['#0d1413', '#15211b', '#1e2f24', '#2c3e2a', '#3f4b2c', '#595e32', '#7b7742', '#9e955d'],
    red: ['#220f1c', '#37192a', '#4e2438', '#6a2f41', '#843546', '#a1454f', '#b85e5d', '#ce8980'] },
  { h: 6.7, name: 'morning gold', shade: 1.05, rays: 0, rayCol: '#ffd9ac', bg: '#e8b0b3', dust: '#de9aa9', glow: '#ffdcc0', bloom: 0.85, thresh: 1.3, corner: '#6d5276', sat: 1.04, fog: 1.02, haze: 0.28, sparkle: 0.45, lift: '#33274a', gain: '#fde6c8', split: 0.85, leak: 1.2, drift: 0.3,
    bed: '#a8816d', sky: '#8ec0c6', mist: '#d29ea7',
    cover: ['#2e233f', '#453258', '#5f476e', '#8f6375', '#c18278', '#e0a28c', '#f3c3a7', '#fde1cd'],
    hot: ['#2a1237', '#421949', '#62265a', '#883668', '#ad4977', '#c6658c', '#da8aa3', '#efb8c4'],
    rose: ['#372048', '#543059', '#77426d', '#a45e81', '#cb7d97', '#e099aa', '#ecb7c0', '#f8d7da'],
    water: ['#031519', '#062b30', '#0a3d42', '#115248', '#146943', '#2a8657', '#71aa76', '#d0e3bb'],
    tuft: ['#0f160f', '#192313', '#243218', '#354417', '#485618', '#5f6f26', '#7f893d', '#a3a55f'],
    red: ['#290e1a', '#411625', '#5c1e30', '#7e2937', '#9e333e', '#bc4b4e', '#ce6662', '#e0938b'] },
  { h: 10, name: 'midday', shade: 1, rays: 0, rayCol: '#fdeedb', bg: '#eab4bc', dust: '#dc9fb6', glow: '#fff0e6', bloom: 0.5, thresh: 1.5, corner: '#77658a', sat: 1.04, fog: 0.85, haze: 0.13, sparkle: 0.5, lift: '#2f2f50', gain: '#fdf1e2', split: 0.7, leak: 0.85, drift: 0.3,
    bed: '#b08a7c', sky: '#8ec6d6', mist: '#cfa3b4',
    cover: ['#2e2440', '#45335a', '#604a72', '#926a80', '#c98c8a', '#e6aa9c', '#f5c7b5', '#fde2d5'],
    hot: ['#2a1238', '#43194b', '#64285d', '#8d3a70', '#b65084', '#cd6a97', '#de8cac', '#f0b8ca'],
    rose: ['#38204a', '#55305b', '#7a4571', '#aa648b', '#d586a6', '#e7a0b7', '#f0bbca', '#f9d8e0'],
    water: ['#02161a', '#032c31', '#033f45', '#045750', '#077050', '#238c62', '#6fae80', '#cfe4c2'],
    tuft: ['#0f170f', '#182413', '#243419', '#35481e', '#4a5d25', '#617431', '#7f8c46', '#a3a663'],
    red: ['#2a0e1a', '#421626', '#5e2032', '#822d3e', '#a63a49', '#c25058', '#d2686a', '#e29390'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.1, rays: 0, rayCol: '#ffca95', bg: '#e3a2a1', dust: '#d88c9b', glow: '#ffcfae', bloom: 0.9, thresh: 1.25, corner: '#654467', sat: 1.05, fog: 1, haze: 0.28, sparkle: 0.5, lift: '#332046', gain: '#fce0c0', split: 0.88, leak: 1.3, drift: 0.3,
    bed: '#a87962', sky: '#93bbbb', mist: '#cc9199',
    cover: ['#2f203b', '#452e54', '#5f4268', '#8f5c6c', '#c37869', '#e39a7c', '#f6be9b', '#feddc5'],
    hot: ['#290f34', '#421446', '#612155', '#872e62', '#ad406e', '#c75e83', '#dc869c', '#efb4bf'],
    rose: ['#371c45', '#532b55', '#763d68', '#a2577a', '#ca748c', '#e092a0', '#eeb4b9', '#f8d4d5'],
    water: ['#051417', '#0a282d', '#0f3a3e', '#184e42', '#216439', '#34824b', '#75a76c', '#d0dfb4'],
    tuft: ['#10150c', '#192110', '#252f13', '#36400e', '#4a5205', '#626a14', '#818632', '#a3a257'],
    red: ['#290b17', '#411122', '#5b192c', '#7d2131', '#9e2934', '#bd4344', '#d0615a', '#e18f86'] },
  { h: 18.5, name: 'sunset', shade: 1.02, rays: 0, rayCol: '#f9b08e', bg: '#c88093', dust: '#bf758e', glow: '#ffc0b4', bloom: 0.95, thresh: 1.2, corner: '#553560', sat: 1.05, fog: 1.05, haze: 0.3, sparkle: 0.4, lift: '#2b1a46', gain: '#fbd0b4', split: 0.92, leak: 1.3, drift: 0.3,
    bed: '#9f6f5f', sky: '#93aeaf', mist: '#b47a8c',
    cover: ['#2e1d3e', '#442a57', '#5d3c6c', '#8a5470', '#b96d68', '#da8c74', '#f0b190', '#fbd4b7'],
    hot: ['#280c35', '#401147', '#5e1d56', '#812862', '#a3386a', '#bd547a', '#d47c92', '#eaadb5'],
    rose: ['#361a46', '#512856', '#723969', '#9b5079', '#bf6a86', '#d58696', '#e6a8ad', '#f3ccca'],
    water: ['#06121a', '#0c2630', '#133641', '#1c4845', '#245c3a', '#397846', '#769d64', '#cfd7a9'],
    tuft: ['#10130f', '#191f14', '#242c19', '#343b17', '#474b0d', '#5f6212', '#7e7d2c', '#a29c50'],
    red: ['#280919', '#3e1025', '#58162f', '#771c34', '#962234', '#b33a3f', '#c85953', '#dc897e'] },
  { h: 18.95, name: 'afterglow', shade: 0.52, rays: 0, rayCol: '#f2b3a4', bg: '#93648b', dust: '#976180', glow: '#f2b9d6', bloom: 0.95, thresh: 1.18, corner: '#42305c', sat: 1.05, fog: 1.05, haze: 0.26, sparkle: 0.3, lift: '#241a46', gain: '#f5ccc0', split: 0.9, leak: 1.1, drift: 0.3,
    bed: '#8b605c', sky: '#8e989f', mist: '#8d647e',
    cover: ['#271b3b', '#3b2753', '#513767', '#784c6b', '#a25e67', '#c37a6e', '#df9c86', '#efc0a9'],
    hot: ['#230c31', '#381242', '#511d51', '#70265b', '#8e3162', '#a74a6f', '#c16e85', '#da9ea6'],
    rose: ['#2f1940', '#472651', '#643562', '#884971', '#a65c7c', '#bd7688', '#d2969e', '#e4bab9'],
    water: ['#040f19', '#09222f', '#0e303f', '#183f43', '#244e3a', '#3c6743', '#758a5d', '#c7c29d'],
    tuft: ['#0c1110', '#141c16', '#1e281c', '#2d341c', '#3e4019', '#56541c', '#776e2f', '#9a8d4e'],
    red: ['#220919', '#361125', '#4c172f', '#671c34', '#811e35', '#9e333d', '#b54f4e', '#cb7e74'] },
  { h: 19.4, name: 'blue hour', shade: 0.4, rays: 0, rayCol: '#bfc4ea', bg: '#47406b', dust: '#604a6c', glow: '#c5b8ff', bloom: 1, thresh: 1.15, corner: '#1a2350', sat: 1.05, fog: 1.05, haze: 0.22, sparkle: 0.3, lift: '#0f1a42', gain: '#d9d2ea', split: 0.85, leak: 0.9, drift: 0.3,
    bed: '#53566a', sky: '#3a80a2', mist: '#584c6b',
    cover: ['#1d1a39', '#2e2851', '#3e3868', '#544a79', '#585a82', '#687189', '#94898f', '#ceae9f'],
    hot: ['#1a0e2c', '#2c173e', '#42234f', '#552d5d', '#5b3667', '#684870', '#88627c', '#bb9197'],
    rose: ['#251a3a', '#3b284c', '#523860', '#694973', '#6d557f', '#776887', '#958092', '#c6a9a9'],
    water: ['#010d1a', '#031f30', '#032c42', '#00384d', '#004250', '#005658', '#417366', '#b0ae94'],
    tuft: ['#070f13', '#0e1a1b', '#142525', '#18302e', '#0b3835', '#1c483b', '#4b5d42', '#867e53'],
    red: ['#190b1a', '#2a1427', '#3c1e34', '#4c2540', '#512b46', '#623b4e', '#7e4c54', '#ac756f'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of PINK) if (k.same !== undefined) Object.assign(k, { ...PINK[k.same], h: k.h, name: k.name })
for (const k of PINK) k.ownGrass = true // (what else is sown there is the Meadow's own green)

// The Beach (P.beach): pale sand and a turquoise sea, in natural colours, in the Dunes' light and air. cover is the sand's ramp: cream in the
// sun, over a peach, down to a mauve in its shade (a shadow on pale sand takes the sky's blue); water the sea's, from the deep blue far out
// through turquoise to the pale green over the sand. bed: how bright the hour is under the water (as the Marsh's), sky: what the water mirrors
// overhead, mist: what rain fills the distance with. Its grass is the Meadow's own, as its species has it (Stormgrass: beach grass)
export const COAST = [
  { h: 0, name: 'night', shade: 0.9, rays: 0, rayCol: '#c4d8ee', bg: '#17324c', dust: '#283b4f', bed: '#0f2230', sky: '#4a7392', mist: '#2c4356', glow: '#c2dcf2', bloom: 0.9, thresh: 1.2, corner: '#0a1f3a', sat: 1.04, fog: 1.1, haze: 0.16, sparkle: 0, lift: '#041528', gain: '#d2def0', split: 0.7, leak: 0.7, drift: 0.2,
    cover: ['#0d1a2e', '#16263c', '#22344c', '#33465e', '#495d72', '#627687', '#7f919c', '#a0afb3'],
    water: ['#03101f', '#061b30', '#0a2a44', '#103c58', '#1a516b', '#32707f', '#66969f', '#abc6cc'] },
  { h: 4.5, name: 'night', same: 0 },
  { h: 5.5, name: 'first light', shade: 0.4, rays: 0, rayCol: '#f6d0bc', bg: '#a3a9bf', dust: '#9394a8', bed: '#33333f', sky: '#a9b0cc', mist: '#7e87a0', glow: '#f8dccf', bloom: 0.85, thresh: 1.15, corner: '#3c4566', sat: 1.04, fog: 1.12, haze: 0.12, sparkle: 0, lift: '#1c2745', gain: '#f8dcc6', split: 0.8, leak: 1, drift: 0.2,
    cover: ['#3a3450', '#524863', '#6f5f74', '#907a83', '#b29690', '#cfb19f', '#e6ccb2', '#f5e3cb'],
    water: ['#17294d', '#1e3d63', '#2a5675', '#3e7286', '#5f9297', '#8cb2a9', '#bccfbd', '#ead9c6'] },
  { h: 6.7, name: 'morning gold', shade: 1.05, rays: 0, rayCol: '#ffe0b0', bg: '#e4d5bd', dust: '#d3c1aa', bed: '#4b4533', sky: '#c4d2cf', mist: '#b8b4a6', glow: '#ffe6c0', bloom: 0.85, thresh: 1.3, corner: '#7c6a68', sat: 1.04, fog: 1.02, haze: 0.09, sparkle: 0, lift: '#3a3048', gain: '#fdebc8', split: 0.8, leak: 1.15, drift: 0.2,
    cover: ['#5c4658', '#7c606c', '#a07f78', '#c19d82', '#dcb98d', '#edd09f', '#f8e3bb', '#fef2d8'],
    water: ['#123a5a', '#175273', '#1f7087', '#2f8f96', '#55aba0', '#8cc6ab', '#c3dcb9', '#f3ecd0'] },
  { h: 10, name: 'midday', shade: 1, rays: 0, rayCol: '#fdf2d8', bg: '#b5d8e4', dust: '#b9c8cf', bed: '#4a4740', sky: '#79b9dc', mist: '#a7b4b8', glow: '#fff6e4', bloom: 0.5, thresh: 1.5, corner: '#8a9aa8', sat: 1.04, fog: 0.85, haze: 0.1, sparkle: 0, lift: '#2c3a52', gain: '#fff4e0', split: 0.6, leak: 0.8, drift: 0.2,
    cover: ['#6d5a6b', '#8c7480', '#ab8f92', '#c6a99e', '#ddc4ad', '#eed9bf', '#f8e9d2', '#fef5e6'],
    water: ['#123f6b', '#17598a', '#1c7ba0', '#249bab', '#3cb5b2', '#6accbd', '#a3e0cd', '#dcf3e6'] },
  { h: 15, name: 'midday', same: 4 },
  { h: 17.5, name: 'evening gold', shade: 1.1, rays: 0, rayCol: '#ffcf94', bg: '#e8c7a0', dust: '#d8b08e', bed: '#4e3f30', sky: '#b4c2ba', mist: '#b29a8a', glow: '#ffd9a6', bloom: 0.9, thresh: 1.25, corner: '#74566a', sat: 1.05, fog: 1, haze: 0.08, sparkle: 0, lift: '#37284a', gain: '#fce3bd', split: 0.85, leak: 1.25, drift: 0.2,
    cover: ['#57404f', '#785863', '#9d746b', '#c09172', '#deaf7c', '#f0c98d', '#fbdfac', '#fff0cf'],
    water: ['#143a5e', '#185173', '#1c6f88', '#2a8f96', '#4aab9f', '#79c0a9', '#aed3b7', '#ede6c8'] },
  { h: 18.5, name: 'sunset', shade: 1.05, rays: 0, rayCol: '#fbb792', bg: '#dca08a', dust: '#c48c84', bed: '#3e3036', sky: '#b9a0aa', mist: '#9a7e88', glow: '#ffcdb0', bloom: 0.95, thresh: 1.2, corner: '#5c4166', sat: 1.05, fog: 1.05, haze: 0.08, sparkle: 0, lift: '#2e2148', gain: '#fbd5b2', split: 0.9, leak: 1.3, drift: 0.2,
    cover: ['#4a3450', '#6a4a62', '#8e636c', '#b27f74', '#d29b7d', '#e8b78d', '#f5d0a6', '#fde5c5'],
    water: ['#1c2f58', '#234670', '#2a6286', '#387f95', '#529a9f', '#7bafa7', '#abc2b2', '#e8d7c0'] },
  { h: 18.95, name: 'afterglow', shade: 0.52, rays: 0, rayCol: '#f4bfa6', bg: '#a58a9c', dust: '#937c90', bed: '#30293a', sky: '#9a90b0', mist: '#7d7389', glow: '#f6cdbd', bloom: 0.9, thresh: 1.2, corner: '#463a62', sat: 1.05, fog: 1.05, haze: 0.1, sparkle: 0, lift: '#231d42', gain: '#f4cfb6', split: 0.85, leak: 1.05, drift: 0.2,
    cover: ['#3a2b4a', '#543c5b', '#725168', '#936a72', '#b4867d', '#cfa28c', '#e3bda1', '#f2d6bd'],
    water: ['#182a50', '#1f3c66', '#275477', '#346d88', '#4e8893', '#749d9d', '#a0b3aa', '#d8cbbb'] },
  { h: 19.4, name: 'blue hour', shade: 0.42, rays: 0, rayCol: '#c4d2e8', bg: '#4c6488', dust: '#54637c', bed: '#1f2735', sky: '#7185a8', mist: '#4c5c76', glow: '#cfdcee', bloom: 0.85, thresh: 1.22, corner: '#1a2b50', sat: 1.04, fog: 1.05, haze: 0.18, sparkle: 0, lift: '#0c1d3a', gain: '#dcd8da', split: 0.8, leak: 0.9, drift: 0.2,
    cover: ['#1a2340', '#283250', '#3b4563', '#525b77', '#6e758a', '#8f919c', '#b5aeac', '#dccbbc'],
    water: ['#0a1b38', '#10294a', '#193b5d', '#28526f', '#436d80', '#6c8b91', '#9daaa1', '#d0c7b2'] },
  { h: 20.6, name: 'night', same: 0 },
  { h: 24, name: 'night', same: 0 },
]
for (const k of COAST) if (k.same !== undefined) Object.assign(k, { ...COAST[k.same], h: k.h, name: k.name })
for (const k of COAST) k.ownGrass = true
// its boulders, dark and a little violet, on a ramp that follows the sand's through the day
export const wornStone = (cover) => cover.map((c) => { const [L, a, b] = oklab(c); return fromOklab([L * 0.75 - 0.08, a * 0.48 + 0.004, b * 0.22 - 0.012]) })

// The Exotic Beach (P.basalt): in the Beach's light and air, hour for hour, with ramps of its own. cover is the dry stone's, a charcoal that takes the hour's
// warmth in its lights; hot what the sea has worn and salted pale; rose the weed under water, a lime that glows in the shallows; water the sea's, from
// the deep's own dark blue through emerald to the palest of its crests
const HEADED = {
  night: {
    cover: ['#060c17', '#0c1524', '#142134', '#1f2f46', '#2f4259', '#45586c', '#637584', '#8a99a1'], hot: ['#0e1828', '#182537', '#263649', '#384a5d', '#4e6172', '#6b7d8a', '#8d9da5', '#b2bfc2'],
    rose: ['#05131b', '#0a232e', '#113842', '#1a4e54', '#296766', '#43837a', '#6a9f90', '#98bbaa'], water: ['#020a15', '#041322', '#082131', '#0d3242', '#174754', '#2e646c', '#5e8a8c', '#9ebbb8'] },
  'first light': {
    cover: ['#141724', '#1e2433', '#2b3445', '#3d4757', '#55606b', '#74797f', '#9c9693', '#c8b9ac'], hot: ['#2c2f40', '#404656', '#5a5f69', '#7a7979', '#9c9288', '#bdaa98', '#d9c4ac', '#eeddc5'],
    rose: ['#192534', '#273a44', '#3a5050', '#536659', '#737c65', '#989478', '#bbad91', '#dac9af'], water: ['#0f1a32', '#162843', '#203c52', '#30505e', '#4a6869', '#728379', '#a19f90', '#d0c2ae'] },
  'morning gold': {
    cover: ['#15181f', '#20252d', '#2f353d', '#42474c', '#5a5c5b', '#7b746a', '#a69680', '#d2be9c'], hot: ['#3a3a40', '#53514f', '#726c63', '#968a76', '#b9a88a', '#d7c49f', '#ecdab8', '#f9ecd3'],
    rose: ['#1e3322', '#32512a', '#4d7130', '#6f8f36', '#98ab42', '#bfc35a', '#dfd880', '#f3ecb2'], water: ['#0a1f31', '#0e3143', '#144752', '#20635a', '#40835e', '#82a862', '#c5c985', '#f5ecca'] },
  midday: {
    cover: ['#13161b', '#1e2228', '#2c3137', '#3d4247', '#525658', '#6c6e6d', '#8c8b85', '#b2aea4'], hot: ['#403e3a', '#5b5750', '#7b766b', '#9b9484', '#b8b09c', '#d0c8b3', '#e4ddca', '#f3eedf'],
    rose: ['#16301f', '#295026', '#496f2a', '#6f902e', '#96ae36', '#bacb4a', '#d8e173', '#eef3a9'], water: ['#071c2b', '#0a2d3f', '#0e4350', '#165e5b', '#2f8264', '#75ae5f', '#bcd37f', '#eff5da'] },
  'evening gold': {
    cover: ['#141720', '#1f232d', '#2d323b', '#41444a', '#5a5856', '#7d7264', '#aa947a', '#d7bc97'], hot: ['#393945', '#525053', '#716a65', '#968474', '#baa286', '#d8be99', '#edd6b1', '#fbeacd'],
    rose: ['#1f311f', '#344c26', '#50692c', '#747431', '#a09f3e', '#c7b858', '#e5d17e', '#f6e7ae'], water: ['#0d1e33', '#122f43', '#194551', '#285d57', '#49795c', '#87985f', '#c6b981', '#f3e0bd'] },
  sunset: {
    cover: ['#131726', '#1d2335', '#2b3144', '#3e4352', '#575560', '#7a6c6b', '#a58b7c', '#d0b092'], hot: ['#34334a', '#4b485a', '#6a6069', '#8f7c77', '#b39984', '#d4b495', '#ecceab', '#f8e3c6'],
    rose: ['#222b2d', '#364239', '#4f593f', '#6f6e46', '#968552', '#bd9f66', '#dcba84', '#f1d6a8'], water: ['#131d38', '#1b2d49', '#274356', '#38585e', '#557272', '#858a70', '#b9a788', '#e6cdb3'] },
  afterglow: {
    cover: ['#121528', '#1c2138', '#2a304a', '#3d435c', '#55586d', '#74707c', '#9a8989', '#c2a79d'], hot: ['#292b46', '#3d405a', '#565669', '#757077', '#978886', '#b9a393', '#d6c0a8', '#ebdac2'],
    rose: ['#1c2332', '#2b3742', '#3e4c4c', '#575f56', '#767363', '#9a8b76', '#bba690', '#d9c4ad'], water: ['#111a35', '#182846', '#233d54', '#33525f', '#4c6869', '#748078', '#a29c8e', '#d0bfae'] },
  'blue hour': {
    cover: ['#0d1325', '#161f35', '#232f48', '#34425c', '#4a5971', '#667486', '#89939c', '#b2b4b1'], hot: ['#1a2438', '#29354c', '#3d4a61', '#566376', '#737e8a', '#939a9d', '#b2b5af', '#d2cfc2'],
    rose: ['#0e1d2d', '#16313e', '#22484c', '#335e57', '#4d7563', '#718d76', '#9aa58d', '#c1bda6'], water: ['#071227', '#0b1f37', '#133147', '#204654', '#355c63', '#567677', '#84958d', '#b8b4a6'] },
}
export const BASALT = COAST.map((k) => ({ ...k, ...HEADED[k.name], ownGrass: true }))

// The Marsh (P.marsh): the same hours keyed for open water among reeds and wet grass. cover is the
// water's own ramp (shade → light): a deep blue-teal where it is deep and shaded, through clear turquoise, up to
// the sky's own colour on its lit, reflecting face; at golden hour its light end turns to the gold sky and
// at sunset to rose. bed: the silt under the shallows (olive-brown, cooler and darker toward night). sky:
// the sky overhead, which the water reflects away from the horizon (bg is the haze at it). mist: what
// rain fills the distance with (grey-blue, warming at the golden hours). The grass has no ramp of its own
// here: it is the Meadow's at every hour, turned a little cooler and richer (marshGrass below).
export const MARSH = [
  { h: 0, name: 'night', shade: 0.9, rays: 0, rayCol: '#cfe6e4', bg: '#1a3a4c', bed: '#0f2327', sky: '#547c8a', mist: '#2f4653',
    cover: ['#05131d', '#08202d', '#0c303d', '#13444f', '#1d5961', '#337273', '#5b9089', '#94b5a8'] },
  { h: 4.8, name: 'night', same: 0 },
  { h: 5.6, name: 'blue hour', shade: 0.55, rays: 0.2, rayCol: '#e0d0dc', bg: '#667aa0', bed: '#2a3140', sky: '#a3a5c4', mist: '#6a7694',
    cover: ['#121c3e', '#183052', '#1f4a64', '#2d6675', '#4a8288', '#7a9f9f', '#aeb6b0', '#d9cab8'] },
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

// The Meadow's weather: the summer day as it is, and summer rain in four strengths, from a drizzle to a downpour. As
// the Marsh's (RAIN), without its water: wet is how wet the grass gets, which dries again over P.meadow.dries s
export const SHOWERS = [
  { key: 'clear', name: 'clear', sun: 1, haze: 0, wind: 1, rays: 1, rain: 0, wet: 0, mist: 0 },
  { key: 'drizzle', name: 'drizzle', sun: 0.74, haze: 0.1, wind: 0.75, rays: 0.35, rain: 0.13, wet: 0.45, mist: 0 },
  { key: 'light', name: 'light rain', sun: 0.56, haze: 0.22, wind: 0.8, rays: 0.15, rain: 0.32, wet: 0.65, mist: 0 },
  { key: 'rain', name: 'steady rain', sun: 0.4, haze: 0.38, wind: 1, rays: 0.05, rain: 0.62, wet: 0.85, mist: 0 },
  { key: 'downpour', name: 'downpour', sun: 0.22, haze: 0.8, wind: 1.6, rays: 0, rain: 1.2, wet: 1, mist: 0 },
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
// within about 10 s), rain (how hard it falls), pool (the share of the land its puddles stand
// over once they have filled; they dry again after).
export const DUST = [
  { key: 'calm', name: 'calm', sun: 1, haze: 0, wind: 0.3, drift: 0, grains: 0, lift: 0, shimmer: 1, fill: 0.04, bury: 0, rain: 0 },
  { key: 'breezy', name: 'breezy', sun: 1, haze: 0.05, wind: 1.2, drift: 1, grains: 0.3, lift: 0, shimmer: 0.25, fill: 1, bury: 0.5, rain: 0 },
  { key: 'haze', name: 'dust haze', sun: 0.6, haze: 0.55, wind: 0.7, drift: 0.3, grains: 0.06, lift: 0.5, shimmer: 0, fill: 0.4, bury: 0.25, rain: 0 },
  { key: 'storm', name: 'sandstorm', sun: 0.25, haze: 1, wind: 2.4, drift: 1.8, grains: 1, lift: 0.75, shimmer: 0, fill: 3, bury: 1, rain: 0 },
  // a rare desert rain, in three strengths: under grey cloud, the wind dropped and the sand laid by the wet
  { key: 'drizzle', name: 'drizzle', sun: 0.7, haze: 0.12, wind: 0.6, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.2, bury: 0.3, rain: 0.15, pool: 0 },
  { key: 'rain', name: 'rain', sun: 0.42, haze: 0.3, wind: 0.8, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.1, bury: 0.2, rain: 0.55, pool: 0.2 },
  { key: 'downpour', name: 'downpour', sun: 0.28, haze: 0.45, wind: 1, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.05, bury: 0.15, rain: 1, pool: 0.3 },
]

// The Volcano's weather. As the Dunes' (DUST), of ash in place of sand; and ash (how much of it falls out of the smoke),
// embers (how many sparks the magma throws up), heat (how much hotter than on a calm day it runs, its crust torn
// open), flow (how fast it runs: x P.volcano.flow), rise (how high it stands over its calm level: x P.volcano.rise).
export const SMOKE = [
  { key: 'calm', name: 'calm', sun: 0.9, haze: 0.06, wind: 0.35, drift: 0, grains: 0, lift: 0, shimmer: 1, fill: 0.1, bury: 0.1, rain: 0, ash: 0.03, embers: 0.6, heat: 0, flow: 1 },
  { key: 'breezy', name: 'drifting ash', sun: 0.82, haze: 0.18, wind: 1.15, drift: 0.9, grains: 0.12, lift: 0.6, shimmer: 0.6, fill: 1, bury: 0.4, rain: 0, ash: 0.12, embers: 1, heat: 0, flow: 1 },
  { key: 'ashfall', name: 'ashfall', sun: 0.42, haze: 0.6, wind: 0.6, drift: 0.2, grains: 0.04, lift: 0.8, shimmer: 0.2, fill: 1.8, bury: 0.8, rain: 0, ash: 1, embers: 0.7, heat: 0, flow: 0.9 },
  { key: 'eruption', name: 'eruption', sun: 0.34, haze: 0.7, wind: 1.7, drift: 0.7, grains: 0.2, lift: 0.8, shimmer: 0.8, fill: 1.4, bury: 0.6, rain: 0, ash: 0.45, embers: 4.5, heat: 0.7, flow: 1.9, rise: 1 },
]

// The Exotic Dunes' weather. As the Dunes' (DUST), of the shimmering mineral in place of sand; and mist (how much violet haze lies
// low between the rocks), glint (how much the mineral sparkles)
export const SHIMMER = [
  { key: 'calm', name: 'calm', sun: 1, haze: 0, wind: 0.3, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.05, bury: 0.2, rain: 0, mist: 0.1, glint: 1 },
  { key: 'breezy', name: 'shimmer', sun: 1, haze: 0.05, wind: 1.1, drift: 0.8, grains: 0.2, lift: 0.2, shimmer: 0, fill: 1, bury: 0.5, rain: 0, mist: 0.3, glint: 1 },
  { key: 'haze', name: 'violet haze', sun: 0.62, haze: 0.5, wind: 0.5, drift: 0.15, grains: 0.04, lift: 0.6, shimmer: 0, fill: 0.4, bury: 0.65, rain: 0, mist: 1, glint: 0.6 },
  { key: 'storm', name: 'glitter storm', sun: 0.42, haze: 0.85, wind: 2.2, drift: 1.6, grains: 1, lift: 0.7, shimmer: 0, fill: 3, bury: 1, rain: 0, mist: 0.7, glint: 1.6 },
]

// The Exotic Stream's weather. As the Exotic Dunes' (SHIMMER), of the dry pink salt: mist is how much of it hangs low in the air.
// (bury never much: its grass is low, and would be gone)
export const BRINE = [
  { key: 'calm', name: 'calm', sun: 1, haze: 0, wind: 0.35, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.05, bury: 0.1, rain: 0, mist: 0, glint: 0 },
  { key: 'breezy', name: 'breezy', sun: 1, haze: 0.05, wind: 1.1, drift: 0.6, grains: 0.14, lift: 0.2, shimmer: 0, fill: 1, bury: 0.2, rain: 0, mist: 0.22, glint: 0 },
  { key: 'haze', name: 'pink haze', sun: 0.64, haze: 0.5, wind: 0.5, drift: 0.15, grains: 0.03, lift: 0.6, shimmer: 0, fill: 0.4, bury: 0.25, rain: 0, mist: 0.9, glint: 0 },
  { key: 'storm', name: 'salt storm', sun: 0.42, haze: 0.85, wind: 2.2, drift: 1.4, grains: 0.8, lift: 0.7, shimmer: 0, fill: 3, bury: 0.4, rain: 0, mist: 0.75, glint: 0 },
]

// The Beach's weather. As the Dunes' (DUST), but no sand flies, and rain comes in off the sea; and surf (0 the small waves of a calm day .. 1 a storm's: how high they stand,
// how far apart they come and how far up the sand they run: setSurf in beach.js)
export const SURF = [
  { key: 'calm', name: 'calm', sun: 1, haze: 0, wind: 0.35, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.05, bury: 0.15, rain: 0, surf: 0 },
  { key: 'breezy', name: 'breezy', sun: 1, haze: 0.04, wind: 1, drift: 0.35, grains: 0, lift: 0, shimmer: 0, fill: 1, bury: 0.3, rain: 0, surf: 0.4 },
  { key: 'shower', name: 'passing shower', sun: 0.6, haze: 0.22, wind: 0.9, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.15, bury: 0.25, rain: 0.45, surf: 0.5 },
  { key: 'storm', name: 'storm', sun: 0.26, haze: 0.65, wind: 2.2, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.3, bury: 0.3, rain: 1, surf: 1 },
]

// The Exotic Ice's weather: the Exotic Beach's, with a slower sea and snow for its rain (fall, skim: as the Snowfield's)
export const FROST = [
  { key: 'calm', name: 'calm', sun: 1, haze: 0, wind: 0.35, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0, bury: 0.15, rain: 0, surf: 0, fall: 0, skim: 0 },
  { key: 'breezy', name: 'breezy', sun: 1, haze: 0.03, wind: 0.9, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 0.05, bury: 0.2, rain: 0, surf: 0.12, fall: 0, skim: 0.06 },
  { key: 'snowfall', name: 'snowfall', sun: 0.5, haze: 0.3, wind: 0.8, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 1, bury: 0.25, rain: 0, surf: 0.18, fall: 0.5, skim: 0.1 },
  { key: 'blizzard', name: 'blizzard', sun: 0.22, haze: 0.8, wind: 2.2, drift: 0, grains: 0, lift: 0, shimmer: 0, fill: 2.5, bury: 0.3, rain: 0, surf: 0.55, fall: 1.2, skim: 0.5 },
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
// az: where it stands at noon (a map's own: the Exotic Dunes')
export function skyAt(P, hour, out, low = 1, az = P.light.sunAz, way = 1) {
  const L = P.light, at12 = L.sunEl * low
  // (its height at its highest, half an hour after 12:00, from its height at 12:00)
  let top = at12, dec = 0
  for (let i = 0; i < 3; i++) { dec = declination(top); top += at12 - onCircle(90 - top + dec, dec, 12 - NOON)[0] }
  dec = declination(top)
  const lat = 90 - top + dec, az0 = az - way * onCircle(lat, dec, 12 - NOON)[1] // (way: -1 where they go round the other way, as they do south of the equator)
  const since = (h) => ((((h + 12) % 24) + 24) % 24) - 12
  const [sEl, sAz] = onCircle(lat, dec, since(hour - NOON))
  const [mEl, mAz] = onCircle(lat, L.moonEl - (90 - lat), since(hour - NOON - 12))
  dirTo(sEl, az0 + way * sAz, out.sun)
  dirTo(mEl, az0 + way * mAz, out.moon)
  const kSun = step(-1.5, 4.5, sEl), kMoon = step(2, 8, mEl) * step(-4.5, -9, sEl)
  const moon = sEl < -2.5
  // (the moon's light falls from a little higher than a low moon stands: at 4 degrees it lay so flat that early and late
  // in the night all the land but its crests was in one even shade)
  dirTo(Math.max(4, moon ? L.moonEl + 0.45 * (mEl - L.moonEl) : sEl), az0 + way * (moon ? mAz : sAz), out.light)
  const w = step(-0.5, -9, sEl), y = (el) => Math.sin(Math.max(4, el) * D2R)
  out.sunEl = sEl
  out.moonEl = mEl
  out.k = moon ? kMoon : kSun
  // (a low moon lights the land less than a high one, but the eye has opened to it: a night's tones move half as far)
  out.lvl = y(sEl) * (1 - w) + (0.5 * y(mEl) + 0.5 * Math.sin(L.moonEl * D2R)) * w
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
  { h: 0, zen: '#10273a', hor: '#2a4757', glow: '#31515f', anti: '#2a4757', glowK: 0, antiK: 0, stars: 1 },
  { h: 4.8, same: 0 },
  { h: 5.6, zen: '#3d4c7c', hor: '#8f8cae', glow: '#f2ac8c', anti: '#a78bab', glowK: 0.8, antiK: 0.7, stars: 0.15 },
  { h: 6.7, zen: '#7ca4c8', hor: '#dcd4bc', glow: '#ffdf9c', anti: '#bdb4c8', glowK: 0.9, antiK: 0.4, stars: 0 },
  { h: 10, zen: '#68a6cc', hor: '#c4dcda', glow: '#f4f0d4', anti: '#b8d2d8', glowK: 0.35, antiK: 0, stars: 0 },
  { h: 15, same: 4 },
  { h: 17.5, zen: '#7f9cb8', hor: '#e4c6a0', glow: '#ffcc80', anti: '#b2a6b8', glowK: 0.9, antiK: 0.35, stars: 0 },
  { h: 18.5, zen: '#686a9c', hor: '#d89a8e', glow: '#ffa462', anti: '#ae86a8', glowK: 1, antiK: 0.7, stars: 0 },
  { h: 19.4, zen: '#33496b', hor: '#6e6c8e', glow: '#e88c74', anti: '#7a6490', glowK: 0.8, antiK: 0.6, stars: 0.3 },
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
// WINTER, DESERT or VOLCANO, label for the name): w (0..1) brings in their light (haze, godrays, how much the
// light shapes the tone); straw (0..1) turns the grass's ramp to their grass. cover is the ground
// cover's own ramp at this hour (the snow's, the sand's); film: its air and finish (the Dunes').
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
  // a map's own keys, on their own hours
  let n = 0
  while (n < keys.length - 2 && keys[n + 1].h <= h) n++
  const wa = keys[n], wb = keys[n + 1], u = smooth((h - wa.h) / Math.max(wb.h - wa.h, 1e-6))
  const extra = (k) => (wa[k] ? mixHex(wa[k], wb[k], u) : null), ramp = (k) => (wa[k] ? wa[k].map((c, j) => mixHex(c, wb[k][j], u)) : null), num = (k) => wa[k] + (wb[k] - wa[k]) * u
  const W = {
    cover: wa.cover.map((c, j) => mixHex(c, wb.cover[j], u)),
    // a map without a grass ramp of its own (the Marsh) keeps the summer one, turned
    // (the Stream keeps it as it is)
    grass: wa.grass ? wa.grass.map((c, j) => mixHex(c, wb.grass[j], u)) : wa.ownGrass ? key.palette : key.palette.map(marshGrass),
    bg: mixHex(wa.bg, wb.bg, u),
    rayCol: mixHex(wa.rayCol, wb.rayCol, u),
    shade: num('shade'),
    rays: num('rays'),
    dust: extra('dust'),
  }
  return {
    name: winter > 0.5 ? `${label}, ${u < 0.5 ? wa.name : wb.name}` : key.name,
    palette: key.palette.map((c, j) => mixHex(c, W.grass[j], straw)),
    bg: mixHex(key.bg, W.bg, winter),
    rayCol: mixHex(key.rayCol, W.rayCol, winter),
    shade: key.shade + (W.shade - key.shade) * winter,
    rays: key.rays + (W.rays - key.rays) * winter,
    cover: W.cover,
    dust: W.dust,
    rock: ramp('rock'),
    tuft: ramp('tuft'),
    violet: ramp('violet'),
    cyan: ramp('cyan'),
    hot: ramp('hot'),
    rose: ramp('rose'),
    water: ramp('water'),
    red: ramp('red'),
    bed: extra('bed'),
    sky: extra('sky'),
    mist: extra('mist'),
    film: wa.lift ? { ...Object.fromEntries(['glow', 'corner', 'lift', 'gain'].map((k) => [k, extra(k)])), ...Object.fromEntries(['bloom', 'thresh', 'sat', 'fog', 'haze', 'split', 'leak', 'drift', 'sparkle'].map((k) => [k, num(k)])) } : null,
  }
}

// a ramp under rain cloud (k: 0 none .. 1 all sky hidden): without the sun its lights come down the most (less at night, dark as it is), and its
// colours are quieter and a little cooler, a sunset's reds the most: the cloud hides what they come from
export function overcast(ramp, k) {
  const dim = k * Math.min(1, oklab(ramp.at(-1))[0] / 0.85)
  return ramp.map((c, j) => {
    const [L, a, b] = oklab(c), u = j / (ramp.length - 1)
    return fromOklab([L * (1 - dim * (0.08 + 0.2 * u)), a * (1 - (a > 0 ? 0.6 : 0.18) * k), b * (1 - 0.34 * k) - 0.006 * k])
  })
}

// the light on the Meadow's raindrops, from the Marsh's snow-row ramp: lifted by night, where it is no lighter than
// the grass behind them and the rain could not be seen
export function dropLight(cover) {
  const lift = 0.45 * Math.max(0, 1 - oklab(cover.at(-1))[0] / 0.85)
  return cover.map((c) => { const [L, a, b] = oklab(c); return fromOklab([Math.min(1, L + lift), a, b]) })
}

// The lush grass by the Dunes' puddles: the summer meadow's ramp at this hour, but no darker than the dune grass
// round it: at a low sun the dunes' shadows fall over both, and the summer ramp's forest green would go nearly
// black beside the sand's umber. Nor is it much lighter (halfway), so it doesn't glare in the dunes' dawn. Its
// colour is held back a little, as the Dunes' finish makes every colour stronger.
export function lush(summer, dune) {
  return summer.map((c, j) => {
    const [L, a, b] = oklab(c), floor = oklab(dune[j])[0] + 0.01
    return fromOklab([floor + Math.max(L - floor, 0) * 0.5, a * 0.86, b * 0.86])
  })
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

// The Exotic Ice (P.ice): in the Beach's light and air. cover is its snow, cobalt in the shade up to white; hot the ice itself, from a cobalt through turquoise to
// pale aqua; rose what of it lies under water; water the sea's, navy to turquoise. (All are set by hand, from the references, but the blue hour's, which is
// made from midday's: how light, how strong, and how far toward which hue.)
const ICE_NOON = {
  cover: ['#2c4f86', '#4470a6', '#6592c2', '#8db4d8', '#b3d0e6', '#d5e6f0', '#eff6f8', '#ffffff'], hot: ['#0b3f70', '#0f5f92', '#1a86ad', '#35abc0', '#66c9cf', '#9ddfdf', '#cdf0ed', '#f0fcfa'],
  rose: ['#07304a', '#0c4059', '#15536b', '#23697f', '#3a8294', '#5b9ca9', '#86b8c0', '#b5d3d6'], water: ['#053350', '#074a68', '#0a637e', '#0f7e92', '#1f9da5', '#4bbfbc', '#93dad0', '#e6f8f3'],
}
// (the hours that turn it, by hand too: the shade stays cold and the light goes warm, and the two meet in lavender and never in brown)
const ICE_TURNS = {
  night: {
    cover: ['#0d1a3c', '#152750', '#213a67', '#325280', '#4a6d96', '#6a8dad', '#92afc4', '#c0d2dc'], hot: ['#061a3a', '#0a2c50', '#114263', '#1c5a78', '#33778a', '#5897a2', '#89b8bd', '#bcd8d8'],
    rose: ['#041428', '#071d35', '#0b2942', '#14374f', '#22495f', '#375e70', '#547786', '#7a949e'], water: ['#030f2c', '#051c3e', '#08304f', '#0e4460', '#1d5e70', '#417c87', '#76a3a6', '#b2cdce'],
  },
  'first light': {
    cover: ['#232f63', '#374580', '#53649d', '#7885b4', '#a29fc2', '#cbb7cb', '#e8cfcf', '#f8e6dc'], hot: ['#0f2c5c', '#174774', '#286685', '#458596', '#71a1a7', '#a1b9b7', '#cfc9c6', '#eedcd2'],
    rose: ['#0b2446', '#123556', '#1d4a66', '#306277', '#4e7a8a', '#77929c', '#a0a9ae', '#c1bdc0'], water: ['#081e46', '#0e325b', '#17496c', '#28637d', '#498090', '#7e9ba4', '#b7b0b4', '#e6cdc8'],
  },
  'morning gold': {
    cover: ['#2e4983', '#4a68a2', '#7090c1', '#a0b3d4', '#d2d1da', '#f3e3d3', '#fdf1de', '#fffaee'], hot: ['#0e3c70', '#17598e', '#2b7fa4', '#50a2b3', '#88c0c1', '#c3dbcf', '#efe9d6', '#fff8e8'],
    rose: ['#092d4c', '#103c5a', '#1c5069', '#2e677b', '#4a7f8f', '#6f9aa3', '#9cb5b6', '#c8cfc7'], water: ['#07305a', '#0b466c', '#156080', '#237c91', '#4499a2', '#84b9b4', '#cfd6c4', '#fbecd4'],
  },
  'evening gold': {
    bg: '#cfcbc8', sky: '#9fb8cc', bed: '#33434c', cover: ['#33508a', '#5170a5', '#7a95c2', '#aab7d3', '#d8d3d6', '#f6e2cd', '#fef0d8', '#fffaea'], hot: ['#10396c', '#19568a', '#2f7a9e', '#569eae', '#8fbebd', '#cad9ca', '#f3e8d0', '#fff7e4'],
    rose: ['#0a2b4b', '#113a59', '#1e4f68', '#31667a', '#4e7e8d', '#7399a1', '#a0b3b3', '#cbccc3'], water: ['#082c56', '#0d4268', '#185b7b', '#28778d', '#4b949e', '#8ab2b1', '#d3d3c0', '#fce9ce'],
  },
  sunset: {
    bg: '#b7a1b5', sky: '#8a90b8', bed: '#26384c', cover: ['#33456f', '#52638d', '#7b84a8', '#a69fb9', '#d0b8c0', '#efcfc0', '#fbe2cb', '#fff3e1'], hot: ['#153468', '#1f507e', '#35748f', '#5994a3', '#8db3b4', '#c6ccc1', '#f0dbc6', '#fff0dc'],
    rose: ['#112b52', '#193e63', '#275773', '#3e7284', '#628c98', '#91a7ab', '#bebdba', '#dbc1c2'], water: ['#0c2450', '#133a67', '#1e5579', '#327289', '#5a9099', '#9aaaac', '#dbbcb1', '#fbdcc6'],
  },
  afterglow: {
    bg: '#9089ab', sky: '#7f86b2', bed: '#1f3046', cover: ['#2a3862', '#42527d', '#626e98', '#878aab', '#ada2b7', '#cfb9be', '#e6cec9', '#f5e2d9'], hot: ['#122b5a', '#1a4470', '#2c6381', '#4a8093', '#759ca4', '#a3b3b5', '#ccc7c4', '#e9d8d1'],
    rose: ['#0d2346', '#143454', '#1f4a64', '#336175', '#527a89', '#7b929d', '#a2a8b0', '#c1bbc0'], water: ['#0a1c44', '#102f59', '#19476b', '#2b627c', '#4d7c8c', '#82929f', '#b8a5ad', '#dfc0be'],
  },
}
const HOURS = { night: [0.5, 0.75, -0.005, -0.03], 'first light': [0.8, 0.7, 0.014, -0.012], 'morning gold': [0.97, 0.85, 0.012, 0.026], midday: [1, 1, 0, 0], 'evening gold': [0.96, 0.85, 0.018, 0.034], sunset: [0.88, 0.85, 0.034, 0.014], afterglow: [0.76, 0.8, 0.03, -0.014], 'blue hour': [0.62, 0.85, 0.002, -0.03] }
export const ICE = COAST.map((k) => {
  // (the light's hue on what it falls on: hardly any in the shade)
  const [l, c, a, b] = HOURS[k.name], at = (row) => ICE_NOON[row].map((hex, i) => { const o = oklab(hex), w = 0.25 + (0.75 * i) / 7; return fromOklab([o[0] * l, o[1] * c + a * w, o[2] * c + b * w]) })
  return { ...k, cover: at('cover'), hot: at('hot'), rose: at('rose'), water: at('water'), ...ICE_TURNS[k.name], ownGrass: true }
})
// its grass: the hour's, under hoarfrost: slate-teal at the foot, pale straw and white at the tips
const HOAR = ['#26434c', '#3d5f65', '#5c7f7f', '#86a3a2', '#aec3bf', '#cfdcd6', '#e8efec', '#fbfdfc'].map((c) => oklab(c))
export const frosted = (palette) => palette.map((c, i) => { const [L, a, b] = oklab(c), h = HOAR[i], dark = Math.min(1, oklab(palette[7])[0] / 0.95) ** 1.8; return fromOklab([0.25 * L + 0.75 * h[0] * dark, 0.12 * a + 0.88 * h[1] - 0.012 * (1 - dark), 0.12 * b + 0.88 * h[2] - 0.05 * (1 - dark)]) })
