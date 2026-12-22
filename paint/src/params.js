// Every tunable number lives here. The panel edits this object; presets save copies of it.
// The grass follows a photo of an overgrown station in a wood, in afternoon sun: fine long blades over a
// short leafy turf, lime where the sun reaches it, forest green in the shade, dark in its depths. Measured
// from the photo (OKLCh): sunlit grass averages L 77 at hue 116, shade L 35 at hue 139. The light on it
// leans a little toward the golden hours, after two painted references beside that photo.

export const DEFAULTS = {
  // the hue-shifted ramp every grass colour is read from: index 0 deepest shade .. last highlight.
  // The photo's own value-sorted greens: near-black forest green, the shade's mid greens, then sap and
  // lime up to the palest sunlit tips
  palette: ['#052711', '#14401d', '#2e5c2c', '#527c39', '#84a249', '#b6c764', '#dee289', '#f9f6b1'],
  // the ramp clusters into its colours (0 smooth .. 1 flat bands, like a painter's mixed piles)
  steps: 0,
  bg: '#bfd09a', // haze colour far out: the bright gold-green air under the trees
  // time of day: the sun's path and a colour key per part of the day (src/daylight.js). Midday
  // (10:00-15:00) is the tuned look above unchanged; at 12:00 the sun is exactly at light.sunAz / sunEl.
  // speed = game hours per real minute (0 holds the hour)
  tod: { on: true, hour: 12, speed: 0 },
  paint: {
    largeScale: 0.1, // big colour masses (metres^-1)
    largeLo: 0.8, // sunlit grass sits high on the ramp, its neighbours' shadows bring the middle greens
    largeHi: 0.92,
    medScale: 0.45,
    medAmt: 0.15,
    darkScale: 1, // deep teal clusters
    darkThresh: 0.63,
    darkAmt: 0, // dark grass clusters: off, darks come from the leaf shade
    yellowScale: 0.3, // pale yellow-green flushes
    yellowThresh: 0.62,
    yellowAmt: 0.06,
    edge: 0.03, // softness of patch edges (0 = hard)
    streakScale: 0.35, // brush-stroke streaks laid along the comb
    streakAmt: 0.12, // faint: the blades themselves draw the grass now
    streakStretch: 6,
  },
  light: {
    sunAz: 210, // degrees, 0 = +x
    sunEl: 40,
    slopeK: 0.5, // how much the terrain's slope to the sun moves colour along the ramp
    cloudShadow: 0.68, // how far shade (leaves or cloud) drops the tone: the wood's shade is deep
    tipLift: 0.06, // tips lighter than bases
    rootDark: 0.3, // bases darker: depth between blades, the mid-green strokes inside sunlit grass
    sheen: 0.22, // tone gained by blades leaning toward the sun
    sheenView: 0.06, // blades leaning toward the viewer show their darker underside
    through: 0.3, // a leaf between the eye and the sun glows with the light through it (most at its tip)
    skim: 0.35, // a low sun lights only the tops: the lower leaf sits in its neighbours' shade
    deepBlade: 0.22, // how far the shadiest blades drop: the darker strokes among the lit blades
    deepSkew: 2.5, // higher = fewer deep blades
    nearShade: 0.1, // foreground darkening (perspective view only)
    nearDist: 4,
    gustLift: 0.08, // gusts brighten the tips as they pass
    jitter: 0.13, // per-blade tone variation inside a mass: a painter's strokes, not a flat sheet
    fog: 0.012,
    fogStart: 16, // metres from the camera before haze begins
  },
  // what casts the shade: 'leaves' (a canopy overhead, see `canopy`) or 'clouds' (drifting cumulus)
  // cumulus shadow footprints drifting with the wind (cloudShadow above sets how deep they go)
  // perHour: seconds of drift each hour of the day adds, so the clouds race by when the day runs
  // and move along when the hour is dragged (a day at 2 h/min drifts them 4x as fast)
  clouds: { mode: 'leaves', count: 5, size: 5.2, stretch: 1.4, speed: 0.22, density: 0.6, soft: 0.8, puff: 0.18, sway: 0.06, domain: 30, perHour: 90 },
  // leaf shade: the canopy overhead throws big shade masses with leafy outlines, and sunflecks (the sun's
  // pinhole images through gaps in the leaves, ellipses stretched along its azimuth) inside them. The
  // canopy stands `height` m up, so its shadow slides across the meadow as the sun moves through the day
  // and stretches when the sun is low. size: a mass's size (m); cover: share of the ground in shade;
  // soft: edge softness; leaf: how ragged the outline is; flecks: how many sunflecks; fleck: their size
  // (m); flutter: how much the leaves stir in the wind; density: how much sun the leaves stop
  canopy: { size: 5, cover: 0.44, soft: 0.02, leaf: 1, flecks: 0.6, fleck: 0.16, flutter: 0.6, density: 0.92, height: 7 },
  // sporadic godrays: hazy beams slanting down along the sun onto the light grass (ramp step `step` and up)
  // within `spread` of the focus. Each of `count` beams shows for `life` of its cycle (about `period` s),
  // easing in, holding with a slow flicker, easing out, then lands on another light spot; on average
  // count x life are in view. A beam is a bundle of finer shafts (`streaks` sets how much they vary).
  rays: { count: 4, period: 26, life: 0.6, spread: 7, step: 5.5, radius: 0.85, height: 3.5, air: 0.5, ground: 0.08, streaks: 0.75, color: '#f7e98a' },
  // the light in the air (shaders: airFrag): haze lying low over the land, lit by the sun between the shadows,
  // so its pools of light rise off the ground as soft shafts. haze: how much (each hour brings its own share:
  // daylight.js); height: it thins over this height (m); toward: how much more it glows looking into the
  // sun; beams: how far it breaks into beams there; banks: how unevenly it hangs; sky: how much light the
  // shaded air still has, from the sky; drift: how fast the wind carries it (m/s)
  air: { haze: 0.2, height: 2.2, toward: 1, beams: 0.85, banks: 0.5, sky: 0.04, drift: 0.25 },
  blades: {
    density: 650, // blades per m^2 (lighter: 950 looked nearly the same and cost 1.4 ms more)
    perClump: 8,
    clumpR: 0.11,
    height: 0.46,
    heightVar: 0.75, // most leaves make a short turf, a few in each tuft grow long and stand over it
    tufts: 0.3, // how uneven the sward stands, in mounds and hollows about a metre across
    width: 0.021,
    taper: 0.55, // a leaf keeps its width most of the way, then runs to a point
    fan: 0.5, // lean outward from the clump centre
    arch: 2.3, // how far a leaning leaf bends over (radians at its tip, x its lean)
    facing: 0.4, // 0 a blade lies across its own lean .. 1 every blade faces the camera
    comb: 0.16, // steady lean along a slowly turning flow field
    combDeg: 270,
    combTurn: 0.5,
    combScale: 0.12,
  },
  // the sward's own light and leaves (shaders: LEAF, after the photo of the overgrown station). shadows:
  // how far a leaf's shadow drops the tone of the leaves it falls on (share of a tree's); dense: how fast
  // the sun is used up on its way down (1/m); face: how much a leaf's lie to the sun counts; spread: how
  // far leaves differ in colour, yellower or bluer; straw: the share of blades gone dry. The undergrowth,
  // low broad leaves between the tufts: leaves, their share where they're thickest; leafSize and leafHeight (m)
  sward: { shadows: 0.45, dense: 3.6, face: 1, spread: 0.6, straw: 0.02, leaves: 0.75, leafSize: 0.066, leafHeight: 0.13 },
  wind: { strength: 0.5, dirDeg: 25, gustScale: 0.16, gustSpeed: 0.55, flutter: 0.12 },
  // a mown plant regrows on its species' clock (species.js: grow time x (1 - its regrow stage))
  mow: { height: 0.16, lift: 0.07, stripe: 0.1, radius: 0.5 },
  // species (species.js). field: what grows everywhere nothing was sown; sow: what the sow brush
  // plants. Sowing cuts what grows there to stubble (with clippings); the stubble sinks away and the
  // new plants come up together from seed, each starting up to `jitter` s apart.
  // speed: grow-time multiplier (2 = everything grows twice as fast). fescueStalks: share of
  // Fescue clumps that send up seed stalks (0 keeps today's look).
  species: { field: 'fescue', sow: 'rye', jitter: 0.6, speed: 1, radius: 0.9, fescueStalks: 0 },
  // wildflowers in the grass (shaders: flowerVert): share of the candidate clumps (a fifth of all) that
  // carry one where the drifts are densest, head size x, height x, and how patchy the drifts are
  // (0 even .. 1 dense drifts with bare grass between). Off by default (share 0): the default grass
  // has no flowers; 0.42 gives ref5's meadow
  flowers: { share: 0, size: 1, height: 1, patchy: 0.8 },
  // the Snowfield map (Map list, M): winter light (keys in daylight.js, from the snow references), a
  // lower sun, and the shadows of a forest and mountains out of view. weather (Weather list, W):
  // clear / flurries / snowfall / blizzard (WEATHER in daylight.js); the snow cover eases toward what
  // each leaves, from patchy to deep, `change` times as fast. depth: the drifts (m) in steady snowfall (less in lighter weather, more in a blizzard);
  // in the drifts' hollows tufts (about `tufts` of the field) stand through it. A mower stroke clears
  // the snow it cuts and throws it up, leaving a trench `groove` of the snow's depth deep (as the rake does in the sand); hold, tussock: as the Dunes';
  // falling snow fills the path back in over `refill` s of
  // steady snowfall. relief: how much the drifts shape the light; shade: how far the shadows on it
  // fall along the snow's ramp. flakes: carried on the wind in a blizzard (fewer in lighter weather,
  // and in any weather some lifted off the surface and skimming low).
  // trees / mountains: how dark their shadows (0 = none); sunLow: the sun's height in winter as a
  // share of summer's.
  snow: { weather: 'flurries', change: 1, depth: 0.6, tufts: 0.15, relief: 1.6, shade: 0.42, refill: 40, groove: 0.4, hold: 0.6, tussock: 1, flakes: 3000, trees: 0.85, mountains: 0.8, sunLow: 0.62 },
  // the Dunes map (Map list, M): low rolling dunes under desert light (DESERT keys in daylight.js),
  // no clouds. weather (Weather list, W): calm / breezy / dust haze / sandstorm (DUST in daylight.js).
  // grass: how much of the hollows dune grass covers (0 bare .. 1 thick). base: the sand's tone on its
  // ramp; slope: how much the sun's angle on the land moves it (so the slip faces sit in umber);
  // shade: how far the shadows on it fall along the ramp. ripples: the wind ripples' strength. A left-drag
  // rakes a groove `groove` m deep (and cuts the grass); hold: how firmly the sand holds the grass standing in it (its sway, wind and cursor, shrinks with the share of it buried); the wind fills it back in over `refill` s of a
  // breeze (sooner in a storm, hardly at all in calm air). grains: flying sand in a sandstorm (fewer in
  // lighter wind). tussock: how tall the grass stands there, long-leaved tussocks (x blades.height). dunes / mesa / range: how dark the dunes' shadows on each other, a mesa's out of
  // view and the tall dunes' beyond fall (0 = none). shimmer: heat haze over the far sand at midday (px).
  sand: { oasis: 6, fills: 20, dries: 45, weather: 'breezy', grass: 0.5, base: 0.74, slope: 1.1, shade: 0.42, ripples: 1, groove: 0.12, hold: 0.6, tussock: 1.35, refill: 40, grains: 4000, dunes: 0.75, mesa: 0.7, range: 0.7, shimmer: 1.6 },
  // the Marsh map (Map list, M): open pools among wet grass (MARSH keys in daylight.js). weather (Weather
  // list, W): after rain / drizzle / steady rain / downpour (RAIN in daylight.js); the water rises over
  // the grass in heavier rain and drains back after, `change` times as fast. The water (shaders: waterFrag):
  // absorb, how fast it closes over what lies under it (per metre of water the eye looks through);
  // ripples, how much the wind ruffles it; near / far, how much it mirrors seen face-on and at a grazing
  // view (a painter's, not physics': face-on it shows its bed); clouds, soft clouds in the sky it reflects
  // The rain: drops, the streaks in the air in a downpour (fewer in lighter rain; up to 4800); splashes,
  // droplets thrown up where they land (up to 1200); rings, how strongly drops ring the water; veils,
  // rain falling far off; mist, low mist over the water (most after rain); wet, how much the rain
  // deepens the grass; glints, drops on the grass catching the sun. The plants: reeds, how much of the
  // water's margin their beds take (0 none .. 1 all of it); reedHeight (m); cattails, the share of clumps
  // with a head on a stem; pads, how many of the pools' colonies of lily pads; padSize, a pad's radius
  // (m); lilies, the share of pads in flower. The cursor: stir, how hard it pushes the water as it moves
  // (x3 dragging); wake, how much the rings and wake show; spray, how many drops a stroke through the
  // water throws. The clear water: pebbles, how much of the pools' beds is pebbles and stones (0 plain
  // silt); caustics, the sun's rippling light on the bed; lines, the thin light lines of the ripples
  // catching the sky; sparkle, the sun glinting on the ripples; broken, how much the ripples break the
  // mirrored reeds and banks into dashes; stones, how many real stones lie along the banks and in the
  // shallows (0 none .. 1 many)
  marsh: { weather: 'after', change: 1, absorb: 2.4, ripples: 1, near: 0.16, far: 0.92, clouds: 0.6, drops: 4800, splashes: 900, rings: 1, veils: 1, mist: 1, wet: 1, glints: 1,
    reeds: 0.55, reedHeight: 1.5, cattails: 0.45, pads: 0, padSize: 0.17, lilies: 0.2, // (the lily pads are off for now: pads 0.5 brings them back)
    stir: 1, wake: 1, spray: 1, pebbles: 1, caustics: 1, lines: 1, sparkle: 1, broken: 1, stones: 0.5 },
  // the Stream map (Map list, M): a winding creek through meadow, in the Marsh's weather and with its
  // water (P.marsh). flow, how fast it runs (× its current: ~0.75 m/s in its middle, faster in the
  // narrows); riffles, white water where it meets its rocks and along its banks; flecks, foam and leaves
  // carried down it; rocks, its rocks breaking the surface (0 none)
  stream: { flow: 1, riffles: 1, flecks: 1, rocks: 1 },
  // the cursor parts the grass: blades under it are held bent out from its centre (and swept along
  // its motion), then spring back with a little overshoot once it passes. spring = how fast they
  // return (rad/s), damping < 1 overshoots, grab = how fast they give way under the cursor (rad/s)
  push: { strength: 1, radius: 0.7, sweep: 0.6, spring: 4.5, damping: 0.62, grab: 16, variety: 0.4 },
  // clippings: what the mower cuts off, tossed back behind the stroke; they fall, lie on the cut
  // grass and fade. tops = cut blade tops per m² of full-height grass cut (of 650 blades), flecks =
  // small chopped bits per m²
  clip: { tops: 160, flecks: 30, fling: 1, size: 1, settle: 15 },
  // the painter's finish (compositeFrag): the sunlit grass glows into the shade around it (bloom above
  // `threshold`, warm `glow` colour), colour `saturation`, the corners settle toward `cornerTint`, and a
  // fine canvas grain. Graded like film: split, how far the darks lean toward `lift` and the lights
  // toward `gain` (each hour brings its own: daylight.js); contrast, a gentle S; shoulder, where the
  // lights start to roll off into cream; drift, how far the painter's colour drift over the land turns
  // the hue (radians, either way); leak, the glow on the side of the frame toward the sun (or moon)
  grade: { bloom: 0.5, threshold: 0.62, glow: '#fff2b0', saturation: 1.06, corners: 0.38, cornerTint: '#6f9476', grain: 0.022,
    split: 0.3, lift: '#12331d', gain: '#fdf3c2', contrast: 0.18, shoulder: 0.82, drift: 0.26, leak: 0.32 },
  // the game camera: perspective, low and close, orbiting a focus point on the ground
  // the focus stays put and the tilt is fixed: the player only zooms (wheel) and turns (right-drag, A / D),
  // and the map ends where the widest view does
  cam: { pitch: 32, dist: 9, fov: 35, minDist: 5, maxDist: 13 },
  // tilt-shift depth of field around the focus point. Blur grows with (d - F) / d, the way a lens
  // does: the foreground blurs fast, the distance approaches a maximum.
  // (gentle: the photo is sharp nearly to its edges, so the grass stays crisp and only the far end softens)
  dof: { on: true, band: 0.4, aperture: 0.9, maxBlur: 10, sideFrom: 0.5, sideAmt: 0.15, sideBottom: 0.3, debug: false, lowCam: false },
  // level of detail. Near blades fill a squared ellipse around the focus that is sized from the
  // camera each frame (screen bottom to where blur has set in); far blades, sparse and wide, fill
  // a ring beyond; past that the ground takes the canopy's tone. All of it fades by dithering.
  lod: { nearTile: 21, fade: 0.3, blurReach: 0.5, thinFrom: 1.1, thinMin: 0.3, farTile: 36, farRadius: 17, farDensity: 110, farWidth: 2.4, farHeight: 1.05 },
  // interaction fades with blur: full strength where sharp, none where the blur is at blurHi
  // drag: what a left-drag does (mow; the paint tools are for tuning the look)
  interact: { blurLo: 0.05, blurHi: 0.5, drag: 'mow' },
  view: { camera: 'game', renderScale: 1, ref: '', pacing: 'auto', shadowRes: 1024 },
}

export function clone(o) {
  return JSON.parse(JSON.stringify(o))
}

// merge a saved preset over the defaults, so presets survive new fields being added
export function merged(saved) {
  if (saved && !('steps' in saved) && saved.palette) saved = { ...saved, steps: 0 } // older looks: smooth ramp
  const out = clone(DEFAULTS)
  for (const [k, v] of Object.entries(saved || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k]) Object.assign(out[k], v)
    else out[k] = v
  }
  return out
}
