// Every tunable number lives here. The panel edits this object; presets save copies of it.
// The look follows ref5 (public/refs/ref5-carriage.jpg, an overgrown carriage in afternoon sun): grass
// that is either lemon-lime sunlight (hue ~67°, value ~0.94) or deep teal-green shade (hue ~150°, value
// ~0.2), with saturated olive greens only where the two meet, and small wildflowers in it.

export const DEFAULTS = {
  // the hue-shifted ramp every grass colour is read from: index 0 deepest shade .. last highlight.
  // Even steps through ref5's own value-sorted ramp (deep green shade, olive edge, lemon-lime light),
  // the very bottom a cool teal for the deepest shade
  palette: ['#0f2b2c', '#183f2b', '#275630', '#42702f', '#6f9435', '#a8c24c', '#d4e36f', '#eef6a2'],
  // the ramp clusters into its colours (0 smooth .. 1 flat bands, like a painter's mixed piles)
  steps: 0.25,
  bg: '#8fbf8a', // haze colour far out: the bright green air beyond the windows
  // time of day: the sun's path and a colour key per part of the day (src/daylight.js). Midday
  // (10:00-15:00) is the tuned look above unchanged; at 12:00 the sun is exactly at light.sunAz / sunEl.
  // speed = game hours per real minute (0 holds the hour)
  tod: { on: true, hour: 12, speed: 0 },
  paint: {
    largeScale: 0.1, // big colour masses (metres^-1)
    largeLo: 0.68, // sunlit grass sits high on the ramp: ref5's light is most of its grass
    largeHi: 0.83,
    medScale: 0.45,
    medAmt: 0.15,
    darkScale: 1, // deep teal clusters
    darkThresh: 0.63,
    darkAmt: 0, // dark grass clusters: off, darks come from the leaf shade
    yellowScale: 0.3, // pale yellow-green flushes
    yellowThresh: 0.62,
    yellowAmt: 0.1,
    edge: 0.03, // softness of patch edges (0 = hard)
    streakScale: 0.35, // brush-stroke streaks laid along the comb
    streakAmt: 0.18, // kept faint by choice; the fit wanted 0.32, which read as wood grain
    streakStretch: 6,
  },
  light: {
    sunAz: 210, // degrees, 0 = +x
    sunEl: 40,
    slopeK: 0.5, // how much the terrain's slope to the sun moves colour along the ramp
    cloudShadow: 0.6, // how far shade (leaves or cloud) drops the tone: ref5's shade is deep
    tipLift: 0.1, // tips lighter than bases
    rootDark: 0.3, // bases darker: depth between blades, the mid-green strokes inside sunlit grass
    sheen: 0.22, // tone gained by blades leaning toward the sun
    sheenView: 0.06, // blades leaning toward the viewer show their darker underside
    deepBlade: 0.16, // how far the shadiest blades drop: ref5's darker strokes among the lit blades
    deepSkew: 2.5, // higher = fewer deep blades
    nearShade: 0.1, // foreground darkening (perspective view only)
    nearDist: 4,
    gustLift: 0.08, // gusts brighten the tips as they pass
    jitter: 0.09, // per-blade tone variation inside a mass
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
  canopy: { size: 7, cover: 0.38, soft: 0.03, leaf: 0.8, flecks: 0.42, fleck: 0.16, flutter: 0.6, density: 0.92, height: 7 },
  // sporadic godrays: hazy beams slanting down along the sun onto the light grass (ramp step `step` and up)
  // within `spread` of the focus. Each of `count` beams shows for `life` of its cycle (about `period` s),
  // easing in, holding with a slow flicker, easing out, then lands on another light spot; on average
  // count x life are in view. A beam is a bundle of finer shafts (`streaks` sets how much they vary).
  rays: { count: 4, period: 26, life: 0.6, spread: 7, step: 5.5, radius: 0.85, height: 3.5, air: 0.5, ground: 0.08, streaks: 0.75, color: '#f7e98a' },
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
  // wildflowers in the grass (shaders: flowerVert): share of the candidate clumps (a fifth of all) that
  // carry one where the drifts are densest, head size x, height x, and how patchy the drifts are
  // (0 even .. 1 dense drifts with bare grass between)
  flowers: { share: 0.42, size: 1, height: 1, patchy: 0.8 },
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
  // fine canvas grain
  grade: { bloom: 0.55, threshold: 0.6, glow: '#fff2a8', saturation: 1.06, corners: 0.38, cornerTint: '#5d8a86', grain: 0.022 },
  // the game camera: perspective, low and close, orbiting a focus point on the ground
  // the focus stays put and the tilt is fixed: the player only zooms (wheel) and turns (right-drag, A / D),
  // and the map ends where the widest view does
  // pixel art (P): the finished frame drawn as pixel art, `lines` art pixels down the screen, the scene
  // drawn at detail x detail samples per art pixel and averaged; every pixel snapped to a palette of the
  // colours the meadow can take now (at most `colors`), dithered (4x4 ordered) between the two nearest;
  // outline darkens an art pixel under a much lighter one
  pixel: { on: false, lines: 270, detail: 2, colors: 32, dither: 0.6, outline: 0.35 },
  cam: { pitch: 32, dist: 9, fov: 35, minDist: 5, maxDist: 13 },
  // tilt-shift depth of field around the focus point. Blur grows with (d - F) / d, the way a lens
  // does: the foreground blurs fast, the distance approaches a maximum.
  dof: { on: true, band: 0.28, aperture: 1.15, maxBlur: 14, sideFrom: 0.5, sideAmt: 0.32, sideBottom: 0.3, debug: false, lowCam: false },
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
