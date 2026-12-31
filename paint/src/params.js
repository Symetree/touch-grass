// Every tunable number lives here. The panel edits this object; presets save copies of it.
// The look follows ref5 (public/refs/ref5-carriage.jpg, an overgrown carriage in afternoon sun): grass
// that is either lemon-lime sunlight (hue ~67°, value ~0.94) or deep teal-green shade (hue ~150°, value
// ~0.2), with saturated olive greens only where the two meet, and small wildflowers in it.

// Maps taken out of the game for now, whole as they are: not in the Map list or on M, not opened by ?map=, and their settings not
// found by the search. Take one off this list and it is back. (The scripts still open them: __paint.setMap.)
export const SHELVED = ['exotic']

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
    sunEl: 40, // (both at 12:00; the sun's path over the day follows from them: daylight.js)
    moonEl: 32, // how high the full moon climbs, half an hour after midnight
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
  // the shadows the grass throws on itself, on what is mown beside it and into the hollow the cursor parts (shaders:
  // grassShadeFrag; the Meadow, the Marsh and the Stream). amount: how far they drop the tone; depth: how far under
  // the shadow's edge it is about two thirds dark (m); tufts: how unevenly tall the grass stands, in tufts a
  // stride across, so it has something to throw shadows with (0 level)
  grassShade: { amount: 0.5, depth: 0.14, tufts: 0.28, cast: 0.8, over: 0.4, blur: 0.05 },
  // what casts the Meadow's shade: 'clouds' (drifting cumulus, as on the other maps) or 'leaves' (a canopy
  // overhead, see `canopy`)
  // the clouds' shadows, drifting with the wind. cover: share of the ground in shade; size: how big their masses are (m);
  // soft: how far in from an edge the shade deepens to two thirds (m; twice that where the edge trails off); ragged:
  // how broken up they are; tufts: how much the edge catches on the grass's tufts; change: how fast they change
  // shape; density: how much of the sun their thickest parts stop
  // perHour: seconds of drift each hour of the day adds, so the clouds move along as the day runs or the
  // hour is dragged: a day at 2 h/min drifts them 1.7x as fast (at 90 s it was 4x, and their shadows raced)
  clouds: { mode: 'clouds', cover: 0.16, size: 8, stretch: 1.6, speed: 0.22, density: 0.5, soft: 2.2, ragged: 0.6, tufts: 0.6, change: 1, perHour: 20 },
  // leaf shade: the canopy overhead throws big shade masses with leafy outlines, and sunflecks (the sun's
  // pinhole images through gaps in the leaves, ellipses stretched along its azimuth) inside them. The
  // canopy stands `height` m up and is `deep` m thick, so its shadow lies away from the sun, swings round
  // with it once through the day, and reaches out and stretches when the sun is low. size: a mass's size (m); cover: share of the ground in shade;
  // soft: edge softness; leaf: how ragged the outline is; flecks: how many sunflecks; fleck: their size
  // (m); flutter: how much the leaves stir in the wind; density: how much sun the leaves stop
  canopy: { size: 7, cover: 0.38, soft: 0.03, leaf: 0.8, flecks: 0.42, fleck: 0.16, flutter: 0.6, density: 0.92, height: 7, deep: 3.4 },
  // sporadic godrays: hazy beams slanting down along the sun onto the light grass (ramp step `step` and up)
  // within `spread` of the focus. Each of `count` beams shows for `life` of its cycle (about `period` s),
  // easing in, holding with a slow flicker, easing out, then lands on another light spot; on average
  // count x life are in view. A beam is a bundle of finer shafts (`streaks` sets how much they vary).
  rays: { count: 4, period: 26, life: 0.6, spread: 10, step: 5.5, radius: 0.85, height: 3.5, air: 0.5, ground: 0.08, streaks: 0.75, color: '#f7e98a' },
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
  mow: { height: 0.22, lift: 0.07, stripe: 0.1, radius: 0.5 },
  // what the mower leaves standing: blades cut off, not small whole ones (shaders: bladeVert). width: a stub's (m; a
  // standing blade is painted several times as wide as a real one, and cut short at that width it would be a square
  // chip); slant: how far the cut runs up across it (x its width); uneven: how far their tops stray from one level (share
  // of the cut's height); sway: how much of the wind's and the cursor's push they still feel, short and stiff as they
  // are; foot: how much of a whole blade's dark foot they lose, now that light gets down to it, and ground: how much
  // lighter the ground between them is; splay: how far each leans its own way; lay: how much of the mower's lean they
  // keep; tuft: how close together those of one tuft stand (0 where the blades grew .. 1 in one spot)
  stubble: { width: 0.021, slant: 0.4, uneven: 0.16, sway: 0.3, foot: 0.35, ground: 0.28, splay: 0.35, lay: 0.6, tuft: 0.2 },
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
  // the Meadow's weather (Weather list): clear / drizzle / light rain / steady rain / downpour (SHOWERS in
  // daylight.js). dries: how long the grass takes to dry once the rain is over (s). How the rain itself is drawn
  // (its drops, splashes, veils far off and how much it deepens the grass) is the Marsh's (below)
  meadow: { weather: 'clear', dries: 25 },
  // the Snowfield map (Map list, M): winter light (keys in daylight.js, from the snow references), a
  // lower sun, and the shadows of a forest and mountains out of view. weather (Weather list):
  // clear / flurries / snowfall / blizzard (WEATHER in daylight.js); the snow cover eases toward what
  // each leaves, from patchy to deep, `change` times as fast. depth: the drifts (m) in steady snowfall (less in lighter weather, more in a blizzard);
  // in the drifts' hollows tufts (about `tufts` of the field) stand through it. A mower stroke clears
  // the snow it cuts and throws it up, leaving a trench `groove` of the snow's depth deep (as the rake does in the sand). `floor` of the snow stays on
  // the trench's floor: where it lay deep that covers what was cut, and where a tuft stood its stubs show. stubble: how
  // those differ from the rest (as `stubble` above; height: x mow.height); hold: as the Dunes' sand.hold;
  // spray: how much snow a stroke or a tap throws up; sparkle: how much its crystals glint;
  // falling snow fills the path back in over `refill` s of
  // steady snowfall. relief: how much the drifts shape the light; shade: how far the shadows on it
  // fall along the snow's ramp. flakes: carried on the wind in a blizzard (fewer in lighter weather,
  // and in any weather some lifted off the surface and skimming low).
  // trees / mountains: how dark their shadows (0 = none); sunLow: the sun's height in winter as a
  // share of summer's.
  snow: { weather: 'flurries', change: 1, depth: 0.6, tufts: 0.15, relief: 1.6, shade: 0.42, refill: 40, groove: 0.4, floor: 0.22, stubble: { height: 1.1, width: 0.018, foot: 0, tuft: 0.55 }, spray: 1, sparkle: 1, hold: 0.6, flakes: 3000, trees: 0.85, mountains: 0.8, sunLow: 0.62 },
  // the Dunes map (Map list, M): low rolling dunes under desert light (DESERT keys in daylight.js),
  // no clouds. weather (Weather list): calm / breezy / dust haze / sandstorm (DUST in daylight.js).
  // soak: how long a downpour sinks into the sand before puddles start (s; twice as long in rain); fills, dries: how
  // long they take to fill, and to dry in the sun (s).
  // grass: how much of the low ground dune grass covers (0 bare .. 1 thick). base: the sand's tone on its
  // ramp; slope: how much the sun's angle on the land moves it (so the slip faces sit in umber);
  // shade: how far the shadows on it fall along the ramp. ripples: the wind ripples' strength. A left-drag
  // rakes a groove `groove` m deep (and cuts the grass: stubble, as the snow's; higher, as it stands in a mound of sand
  // that the rake digs out round it); spray: how much sand it, or a tap, throws up; hold: how firmly the sand holds the grass standing in it (its sway, wind and cursor, shrinks with the share of it buried); the wind fills it back in over `refill` s of a
  // breeze (sooner in a storm, hardly at all in calm air). grains: flying sand in a sandstorm (fewer in
  // lighter wind). dunes / mesa / range: how dark the dunes' shadows on each other, a mesa's out of
  // view and the tall dunes' beyond fall (0 = none). shimmer: heat haze over the far sand at midday (px).
  sand: { soak: 20, fills: 45, dries: 60, weather: 'breezy', grass: 0.5, base: 0.74, slope: 1.1, shade: 0.42, ripples: 0.35, groove: 0.17, stubble: { height: 1.65, foot: 0.1, tuft: 0.6 }, spray: 1, hold: 0.6, refill: 40, grains: 4000, dunes: 0.75, mesa: 0.7, range: 0.7, shimmer: 1.6 },
  // the Volcano map (Map list, M): a river of magma through a plain of ash, under smoke (VOLCANO keys in daylight.js).
  // weather (Weather list): calm / drifting ash / ashfall / eruption (SMOKE in daylight.js). Its ash is the Dunes'
  // sand by another name, and what they share is as there: grass .. refill. The magma: flow, how fast it runs (× about
  // 0.3 m/s); heat, how much of its crust is torn open (0 as it is .. 1 all but gone; less than 0, more crust); crust,
  // how much of it there is; cracks, how many run off it into the banks; rise, how high it comes up over its calm level in an eruption (m). glow: how much of its light falls on the
  // land; bloom, how far it glows in the finish
  volcano: { weather: 'breezy', grass: 0.5, base: 0.6, slope: 0.65, shade: 0.34, ripples: 0.14, groove: 0.13, stubble: { height: 1.3, foot: 0.1, tuft: 0.6 }, spray: 1, hold: 0.5, refill: 45,
    flow: 1, rise: 0.2, heat: 0, crust: 1, cracks: 0.9, glow: 1, bloom: 1, rocks: 1, embers: 1, dust: 1, ashfall: 1, fires: 1, shimmer: 1 },
  // the Exotic Dunes map (Map list, M): peach sand with rust-red rocks standing in it, and a shimmering mineral drifted among
  // them (EXOTIC keys in daylight.js; exotic.js, formations.js). weather (Weather list): calm / shimmer / violet haze /
  // glitter storm (SHIMMER in daylight.js). What it shares with the Dunes' sand is as there: grass .. refill. sunAz: where its sun
  // stands at noon, so that the shadows fall as the map was laid out for. rocks: how many. The mineral: spread, how far it covers
  // the sand (0 as laid out .. more, or less); slide, how far its colour slides as the view turns and the wind
  // passes; sparkle, how many of its grains flash; deep, how dark a shadow on it is; glow, how strongly it glows by night;
  // mist, how much of it hangs in the air as a low violet haze, and glitter, how much flies on the wind as grains (both by the weather);
  // wall, how dark the shadow of a canyon wall out of view falls over the far ground (0 none)
  exotic: { weather: 'breezy', grass: 0.5, base: 0.85, slope: 0.9, shade: 0.5, ripples: 0, groove: 0.07, stubble: { height: 1.3, foot: 0.1, tuft: 0.6 }, spray: 1, hold: 0.5, refill: 45,
    sunAz: 318, rocks: 1, tall: 1, spread: 0, slide: 0.5, sparkle: 1, deep: 0.42, glow: 1, mist: 1, glitter: 1, wall: 1 },
  // the Exotic Stream map (Map list, M): a teal river between sandy banks, through dry pink salt (PINK keys in daylight.js; saltAt in
  // shaders.js). weather (Weather list): calm / breezy / pink haze / salt storm (BRINE in daylight.js). What it shares with the
  // Dunes' sand is as there: grass .. refill. flow, how fast the river runs; absorb, how fast it closes over its bed. The salt: deep, how
  // much deeper its pink; stir, how far a stroke turns up paler and deeper salt; crust, the white salt along the shores; glow, how
  // strongly it glows by night; mist, how much of it hangs in the air, and grains, how much flies (both by the weather); bleed, how
  // much of it a stroke by the water sets running down the river
  pink: { weather: 'breezy', grass: 0.6, base: 0.85, slope: 0.9, shade: 0.45, ripples: 0, groove: 0.055, stubble: { height: 1.3, foot: 0.1, tuft: 0.6 }, spray: 0.8, hold: 0.3, refill: 45,
    flow: 1, absorb: 5, deep: 0, stir: 1, crust: 1, glow: 1, mist: 1, grains: 1, bleed: 1 },
  // the Beach map (Map list, M): a bay of pale sand between the sea and a shallow lagoon, with beach grass on its dune (COAST keys in
  // daylight.js; BEACH in shaders.js; beach.js). weather (Weather list): calm / breezy / passing shower / storm (SURF in daylight.js), which the
  // waves go by too. What it shares with the Dunes' sand is as there: grass .. dries. drains, how long what a wave has wet takes to dry (s). tide, how far the sea rises and falls with the hour (x
  // BEACH.TIDE m); surf, how high the waves stand and how far they run up the sand; foam, how much of it they leave; absorb, how fast the water's
  // colour closes over the sand; palms, how many of its four stand (PALMS in palms.js); boulders, how many of its families of them (SURFED in rocks.js)
  beach: { weather: 'breezy', grass: 0.5, base: 0.84, slope: 0.72, shade: 0.42, ripples: 0.42, groove: 0.1, stubble: { height: 1.65, foot: 0.1, tuft: 0.6 }, spray: 0.9, hold: 0.5, refill: 45, dries: 40, drains: 12,
    tide: 1, surf: 1, foam: 1, absorb: 2.4, palms: 0, boulders: 1 },
  // the Exotic Beach map (Map list, M): a headland of basalt columns standing in deep water, grown over on top (BASALT keys in daylight.js; basalt.js). weather
  // (Weather list) as the Beach's, and its swell goes by it. grass, how far it closes over the tops; dries, how long the stone stays wet (s); surf, how high
  // the swell runs; foam, how much of it is beaten white; absorb, how soon the deep water hides what stands in it; shafts, how strongly the sun's beams show in it;
  // fish, how often a few of them come by (fish.js; 0 never); glow, how strongly the sea lights up at night
  basalt: { weather: 'breezy', grass: 0.8, base: 0.3, slope: 0, shade: 0, ripples: 0, groove: 0, stubble: { height: 1.4, foot: 0.1, tuft: 0.6 }, spray: 0, hold: 0.4, refill: 45, dries: 14,
    surf: 1, foam: 1, absorb: 1, shafts: 1, fish: 1, glow: 1 },
  // the Exotic Ice map (Map list, M): a shelf of ice broken up in the same sea (ICE and FROST in daylight.js; ice.js). What it has is as the Exotic Beach's; sunAz: where its
  // sun stands at noon, before the walls and to their left, so their faces are lit aslant; spray: how much snow a stroke throws up; refill: how long what is brushed bare
  // takes to be snowed over (s of steady snowfall; many times that in a breeze)
  ice: { weather: 'breezy', grass: 0.7, base: 0.86, slope: 0.3, shade: 0.4, ripples: 0, groove: 0, stubble: { height: 1.4, foot: 0.1, tuft: 0.6 }, spray: 0.8, hold: 0.4, refill: 45, dries: 14,
    surf: 1, foam: 0.35, absorb: 0.9, shafts: 0.4, fish: 0.6, glow: 0, sunAz: 148 },
  // the Marsh map (Map list, M): open pools among wet grass (MARSH keys in daylight.js). weather (Weather
  // list): after rain / drizzle / steady rain / downpour (RAIN in daylight.js); the water rises over
  // the grass in heavier rain and drains back after, `change` times as fast. The water (shaders: waterFrag):
  // absorb, how fast it closes over what lies under it (per metre of water the eye looks through);
  // ripples, how much the wind ruffles it; near / far, how much it mirrors seen face-on and at a grazing
  // view (a painter's, not physics': face-on it shows its bed)
  // The rain: drops, the streaks in the air in a downpour (fewer in lighter rain; up to 4800); splashes,
  // how many of the droplets thrown up where drops land may fly (up to 2400, six to a drop: as many drops
  // splash as ring the water, more in heavier rain); rings, how strongly drops ring the water; veils,
  // rain falling far off; mist, low mist over the water (most after rain); wet, how much the rain
  // deepens the grass. The plants: reeds, how much of the
  // water's margin their beds take (0 none .. 1 all of it); reedHeight (m); cattails, the share of clumps
  // with a head on a stem; pads, how many of the pools' colonies of lily pads; padSize, a pad's radius
  // (m); lilies, the share of pads in flower. The cursor: stir, how hard it pushes the water as it moves
  // (x3 dragging); wake, how much the rings and wake show; spray, how much a stroke or a tap throws up
  // out of the water (splash.js). The clear water: pebbles, how far the stones of the beds stand out of the sand and
  // silt (bed.js; 0 buried); algae, how much of the soft olive film grows on them; caustics, the sun's rippling light on the bed; lines, the thin light lines of the ripples
  // catching the sky; sparkle, how many stars of sunlight glint in the water's highlights (only where
  // it mirrors the sun, in the sun; 0 none, 2 twice as many); broken, how much the ripples break the
  // mirrored reeds and banks into dashes; stones, how many families of boulders stand along the shores
  // (rocks.js; 0 none .. 1 many). Its edge: edge, the thin broken glint along the waterline (1 faint, a
  // third of the way to white at most; 0 none); wetBank, how dark and how high the wet ground at the
  // water is, and the wet feet of the grass standing there (0 dry); lap, how far the waterline runs up
  // the bank and back with the wavelets (1; 0 still), which the glint and the foam at it ride
  // look: how the bed is drawn: 'natural' (packed cobbles and gravel) or 'painted' (a few large soft stones on smooth sand)
  marsh: { look: 'painted', weather: 'after', change: 1, absorb: 3, ripples: 1, near: 0.16, far: 0.92, drops: 8000, splashes: 3900, rings: 1, veils: 1, mist: 1, wet: 1,
    reeds: 0.55, reedHeight: 1.5, cattails: 0.45, pads: 0, padSize: 0.17, lilies: 0.2, // (the lily pads are off for now: pads 0.5 brings them back)
    stir: 1, wake: 1, spray: 1, pebbles: 1, algae: 1, caustics: 1, patches: 1, sparkle: 1, broken: 1, foam: 1, stones: 0.5, edge: 1, wetBank: 1, lap: 1,
    margin: 1, under: 0.8, moss: 1 }, // where the grass meets the water: how far it steps down to it, the shade under its edge, moss on the bank
  // the Stream map (Map list, M): a winding creek through meadow, in the Marsh's weather and with its
  // water (P.marsh). flow, how fast it runs (× its current: ~0.75 m/s in its middle, faster in the
  // narrows); riffles, white water where it meets its rocks; foam, how much its rocks churn up for the
  // current to carry off (flow.js); leaves, how many float down it; rocks, its rocks breaking the surface
  // (0 none); debug, a dev tool: the current drawn over the view (true) or as a plan round the focus
  // ('map'), with the rocks' waterlines, the foam and the leaves
  stream: { flow: 1, riffles: 1, foam: 1, leaves: 1, rocks: 1, debug: false },
  // the cursor parts the grass: blades under it are held bent out from its centre (and swept along
  // its motion), then spring back with a little overshoot once it passes. spring = how fast they
  // return (rad/s), damping < 1 overshoots, grab = how fast they give way under the cursor (rad/s)
  push: { strength: 1, radius: 0.7, sweep: 0.6, spring: 4.5, damping: 0.62, grab: 16, variety: 0.4 },
  // the cuttings (clippings.js), each species' and each part's its own (cut.js). amount: how many come off (x); fling:
  // how hard they are thrown (x); size (x): how broad, and how large the loose parts; settle: how long they lie (s) before
  // they have wilted into the ground; stir: how readily the cursor sweeps up what lies about (0 not at all)
  clip: { amount: 1, fling: 1, size: 1, settle: 15, stir: 1 },
  // the sky (daylight.js SKY; shaders: SKY). The game camera never looks up at it: it shows in the water's
  // mirror and in the light. glow: how strongly it gathers toward the sun; wisps: its few thin clouds; haze: how
  // far the distance takes the sky's colour on the side the view faces (warm toward a low sun, dusky
  // away from it); back: how much a low sun behind the grass lights its tips and deepens its roots;
  // glade: the path of light the sun and the moon lay on the water toward the eye
  // light: how much the grass, ground, snow and sand take the colour of the sky's light on them
  sky: { light: 1, glow: 1, wisps: 1, haze: 1, back: 1, glade: 1 },
  // the light in the air on the Dunes (shaders: airFrag): haze lying low over the sand, lit by the sun between the
  // shadows, so its pools of light rise off the ground; the sunlight on the land itself is not changed by it.
  // haze: how much (0 none; each hour brings its own share: daylight.js DESERT); height: it thins over this height
  // (m); toward: how much more it glows looking into the sun; banks: how unevenly it hangs; sky: how much light
  // the shaded air still has, from the sky; drift: how fast the wind carries it (m/s)
  air: { haze: 0.2, height: 2.2, toward: 1, banks: 0.5, sky: 0.04, drift: 0.25 },
  // the painter's finish (compositeFrag): the sunlit grass glows into the shade around it (bloom above
  // `threshold`, warm `glow` colour), colour `saturation`, the corners settle toward `cornerTint`, and a
  // fine canvas grain
  grade: { bloom: 0.55, threshold: 0.6, glow: '#fff2a8', saturation: 1.06, corners: 0.38, cornerTint: '#5d8a86', grain: 0.022 },
  // on the Dunes it is graded as a film is (shaders: film), each hour in its own colours (daylight.js DESERT): split,
  // how far the darks lean toward the hour's shade colour and the lights toward its light; contrast, a gentle S;
  // shoulder, where the lights start to roll off into cream; drift, how far the painter's colour drift over the land
  // turns the hue (radians, either way); leak, the glow on the side of the frame toward the sun (or the moon)
  film: { on: true, split: 0.3, contrast: 0.18, shoulder: 0.82, drift: 0.26, leak: 0.32 },
  // fireflies over the Meadow from dusk to dawn (0 none .. 1)
  fireflies: 1,
  // and how strongly their flashes light the grass round them (x)
  fireflyLight: 1,
  // the game camera: perspective, low and close, orbiting a focus point on the ground
  // the tilt is fixed: the player zooms (wheel), turns (right-drag, Q / E) and moves about (W A S D), the further from the middle the
  // closer the camera is (roam in main.js), and the map ends where the widest view does
  cam: { pitch: 32, dist: 16, fov: 35, minDist: 5, maxDist: 20 },
  // tilt-shift depth of field around the focus point. Blur grows with (d - F) / d, the way a lens
  // does: the foreground blurs fast, the distance approaches a maximum. All of it is so from close to (up to 9 m);
  // zoomed out it weakens, to `wide` of that from 16 m.
  dof: { on: true, wide: 0.5, band: 0.28, aperture: 1.15, maxBlur: 14, sideFrom: 0.5, sideAmt: 0.32, sideBottom: 0.3, debug: false, lowCam: false },
  // level of detail. Near blades fill a squared ellipse around the focus that is sized from the
  // camera each frame (screen bottom to where blur has set in); far blades, sparse and wide, fill
  // a ring beyond; past that the ground takes the canopy's tone. All of it fades by dithering.
  lod: { nearTile: 28, fade: 0.3, blurReach: 0.5, thinFrom: 1.1, thinMin: 0.3, farTile: 56, farRadius: 27.5, farDensity: 110, farWidth: 2.4, farHeight: 1.05 },
  // interaction fades with blur: full strength where sharp, none where the blur is at blurHi
  // drag: what a left-drag does (mow; the paint tools are for tuning the look)
  interact: { blurLo: 0.05, blurHi: 0.5, drag: 'mow' },
  // the music (the songs in music/, shuffled): how loud; seconds for a song to ease in and to ease out; and
  // the quiet between two songs, a random stretch from gapMin to gapMax seconds
  music: { volume: 0.3, fadeIn: 3, fadeOut: 4, gapMin: 30, gapMax: 60 },
  // the sounds (in sounds/): on or off, and how loud all of them are; and of that, each x what it is made to be: the ambience
  // (the place's own sounds), the effects (cutting, sowing, what the hand goes through) and the buttons;
  // underMusic: how much of the ambience is left while a song plays
  sound: { on: true, volume: 0.3, ambience: 0.14, effects: 0.49, buttons: 1.51, underMusic: 0.6 },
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
