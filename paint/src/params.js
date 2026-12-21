// Every tunable number lives here. The panel edits this object; presets save copies of it.
// Starting values come from the reference measurements (shadows teal ~150°, mids green
// ~120°, lights yellow-green ~95°, values held between ~0.35 and ~0.75).

export const DEFAULTS = {
  // the hue-shifted ramp every grass colour is read from: index 0 deepest shade .. last highlight
  // fitted to the references' own value-sorted ramps (scripts/match.py --ramp), extended down to blue-teal
  palette: ['#132d33', '#214a3f', '#336946', '#48844d', '#659b5b', '#83b062', '#adc560', '#d8d667'],
  bg: '#2b7b8c', // haze colour far out
  // time of day: the sun's path and a colour key per part of the day (src/daylight.js). Midday
  // (10:00-15:00) is the tuned look above unchanged; at 12:00 the sun is exactly at light.sunAz / sunEl.
  // speed = game hours per real minute (0 holds the hour)
  tod: { on: true, hour: 12, speed: 0 },
  paint: {
    largeScale: 0.1, // big colour masses (metres^-1)
    largeLo: 0.385,
    largeHi: 0.591,
    medScale: 0.45,
    medAmt: 0.144,
    darkScale: 1, // deep teal clusters
    darkThresh: 0.63,
    darkAmt: 0, // dark grass clusters: off, darks now come from cloud shadow
    yellowScale: 0.3, // pale yellow-green flushes
    yellowThresh: 0.66,
    yellowAmt: 0.1,
    edge: 0.03, // softness of patch edges (0 = hard)
    streakScale: 0.35, // brush-stroke streaks laid along the comb
    streakAmt: 0.16, // kept faint by choice; the fit wanted 0.32, which read as wood grain
    streakStretch: 6,
  },
  light: {
    sunAz: 210, // degrees, 0 = +x
    sunEl: 40,
    slopeK: 0.643, // how much the terrain's slope to the sun moves colour along the ramp
    cloudShadow: 0.3,
    tipLift: 0.066, // tips lighter than bases
    rootDark: 0.097, // bases darker: depth between blades
    sheen: 0.251, // tone gained by blades leaning toward the sun
    sheenView: 0.06, // blades leaning toward the viewer show their darker underside
    deepBlade: 0.04, // how far the shadiest blades drop
    deepSkew: 3, // higher = fewer deep blades
    nearShade: 0.14, // foreground darkening (perspective view only)
    nearDist: 4,
    gustLift: 0.1, // gusts brighten the tips as they pass
    jitter: 0.03, // per-blade tone variation inside a mass
    fog: 0.012,
    fogStart: 16, // metres from the camera before haze begins
  },
  // cumulus shadow footprints drifting with the wind (cloudShadow above sets how deep they go)
  // perHour: seconds of drift each hour of the day adds, so the clouds race by when the day runs
  // and move along when the hour is dragged (a day at 2 h/min drifts them 4x as fast)
  clouds: { count: 5, size: 5.2, stretch: 1.4, speed: 0.22, density: 0.6, soft: 0.8, puff: 0.18, sway: 0.06, domain: 30, perHour: 90 },
  // sporadic godrays: hazy beams slanting down along the sun onto the light grass (ramp step `step` and up)
  // within `spread` of the focus. Each of `count` beams shows for `life` of its cycle (about `period` s),
  // easing in, holding with a slow flicker, easing out, then lands on another light spot; on average
  // count x life are in view. A beam is a bundle of finer shafts (`streaks` sets how much they vary).
  rays: { count: 3, period: 30, life: 0.55, spread: 7, step: 6, radius: 0.8, height: 3, air: 0.6, ground: 0.1, streaks: 0.75, color: '#e4e08c' },
  blades: {
    density: 650, // blades per m^2 (lighter: 950 looked nearly the same and cost 1.4 ms more)
    perClump: 8,
    clumpR: 0.11,
    height: 0.5,
    heightVar: 0.35,
    width: 0.09,
    taper: 1.0,
    fan: 0.32, // lean outward from the clump centre
    bend: 1.7, // curvature exponent
    facing: 0.85, // 0 random yaw .. 1 every blade faces the camera
    yawJitter: 1.0, // radians of spread around the camera-facing yaw
    comb: 0.55, // steady lean along a slowly turning flow field
    combDeg: 270,
    combTurn: 0.5,
    combScale: 0.12,
  },
  wind: { strength: 0.5, dirDeg: 25, gustScale: 0.16, gustSpeed: 0.55, flutter: 0.12 },
  // a mown plant regrows on its species' clock (species.js: grow time x (1 - its regrow stage))
  mow: { height: 0.16, lift: 0.07, stripe: 0.1, radius: 0.5 },
  // species (species.js). field: what grows everywhere nothing was sown; sow: what the sow brush
  // plants. Sowing cuts what grows there to stubble (with clippings); the stubble sinks away and the
  // new plants come up together from seed, each starting up to `jitter` s apart.
  // speed: grow-time multiplier (2 = everything grows twice as fast). fescueStalks: share of
  // Fescue clumps that send up seed stalks (0 keeps today's look).
  species: { field: 'fescue', sow: 'rye', jitter: 0.6, speed: 1, radius: 0.9, fescueStalks: 0 },
  // the Snowfield map (Map list, M): winter light (keys in daylight.js, from the snow references), a
  // lower sun, and the shadows of a forest and mountains out of view. weather (Weather list, W):
  // clear / flurries / snowfall / blizzard (WEATHER in daylight.js); the snow cover eases toward what
  // each leaves, from patchy to deep, `change` times as fast. depth: the drifts (m) in steady snowfall (less in lighter weather, more in a blizzard);
  // in the drifts' hollows tufts (about `tufts` of the field) stand through it. A mower stroke clears
  // the snow it cuts and throws it up, leaving a trench `groove` of the snow's depth deep (as the rake does in the sand); hold: as the Dunes' sand.hold;
  // falling snow fills the path back in over `refill` s of
  // steady snowfall. relief: how much the drifts shape the light; shade: how far the shadows on it
  // fall along the snow's ramp. flakes: carried on the wind in a blizzard (fewer in lighter weather,
  // and in any weather some lifted off the surface and skimming low).
  // trees / mountains: how dark their shadows (0 = none); sunLow: the sun's height in winter as a
  // share of summer's.
  snow: { weather: 'flurries', change: 1, depth: 0.6, tufts: 0.15, relief: 1.6, shade: 0.42, refill: 40, groove: 0.4, hold: 0.6, flakes: 3000, trees: 0.85, mountains: 0.8, sunLow: 0.62 },
  // the Dunes map (Map list, M): low rolling dunes under desert light (DESERT keys in daylight.js),
  // no clouds. weather (Weather list, W): calm / breezy / dust haze / sandstorm (DUST in daylight.js).
  // grass: how much of the hollows dune grass covers (0 bare .. 1 thick). base: the sand's tone on its
  // ramp; slope: how much the sun's angle on the land moves it (so the slip faces sit in lavender);
  // shade: how far the shadows on it fall along the ramp. ripples: the wind ripples' strength. A left-drag
  // rakes a groove `groove` m deep (and cuts the grass); hold: how firmly the sand holds the grass standing in it (its sway, wind and cursor, shrinks with the share of it buried); the wind fills it back in over `refill` s of a
  // breeze (sooner in a storm, hardly at all in calm air). grains: flying sand in a sandstorm (fewer in
  // lighter wind). dunes / mesa / range: how dark the dunes' shadows on each other, a mesa's out of
  // view and the tall dunes' beyond fall (0 = none). shimmer: heat haze over the far sand at midday (px).
  sand: { weather: 'breezy', grass: 0.5, base: 0.74, slope: 1.1, shade: 0.42, ripples: 1, groove: 0.12, hold: 0.6, refill: 40, grains: 4000, dunes: 0.75, mesa: 0.7, range: 0.7, shimmer: 1.6 },
  // the cursor parts the grass: blades under it are held bent out from its centre (and swept along
  // its motion), then spring back with a little overshoot once it passes. spring = how fast they
  // return (rad/s), damping < 1 overshoots, grab = how fast they give way under the cursor (rad/s)
  push: { strength: 1, radius: 0.7, sweep: 0.6, spring: 4.5, damping: 0.62, grab: 16, variety: 0.4 },
  // clippings: what the mower cuts off, tossed back behind the stroke; they fall, lie on the cut
  // grass and fade. tops = cut blade tops per m² of full-height grass cut (of 650 blades), flecks =
  // small chopped bits per m²
  clip: { tops: 160, flecks: 30, fling: 1, size: 1, settle: 15 },
  // the game camera: perspective, low and close, orbiting a focus point on the ground
  // the focus stays put and the tilt is fixed: the player only zooms (wheel) and turns (right-drag, A / D),
  // and the map ends where the widest view does
  cam: { pitch: 32, dist: 9, fov: 35, minDist: 5, maxDist: 13 },
  // tilt-shift depth of field around the focus point. Blur grows with (d - F) / d, the way a lens
  // does: the foreground blurs fast, the distance approaches a maximum.
  dof: { on: true, band: 0.2, aperture: 1.6, maxBlur: 22, sideFrom: 0.45, sideAmt: 0.55, sideBottom: 0.3, debug: false, lowCam: false },
  // level of detail. Near blades fill a squared ellipse around the focus that is sized from the
  // camera each frame (screen bottom to where blur has set in); far blades, sparse and wide, fill
  // a ring beyond; past that the ground takes the canopy's tone. All of it fades by dithering.
  lod: { nearTile: 21, fade: 0.3, blurReach: 0.5, thinFrom: 1.1, thinMin: 0.3, farTile: 36, farRadius: 17, farDensity: 110, farWidth: 2.4, farHeight: 1.05 },
  // interaction fades with blur: full strength where sharp, none where the blur is at blurHi
  // drag: what a left-drag does (mow; the paint tools are for tuning the look)
  interact: { blurLo: 0.05, blurHi: 0.5, drag: 'mow' },
  view: { camera: 'game', renderScale: 1, ref: '', pacing: 'auto' },
}

export function clone(o) {
  return JSON.parse(JSON.stringify(o))
}

// merge a saved preset over the defaults, so presets survive new fields being added
export function merged(saved) {
  const out = clone(DEFAULTS)
  for (const [k, v] of Object.entries(saved || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k]) Object.assign(out[k], v)
    else out[k] = v
  }
  return out
}
