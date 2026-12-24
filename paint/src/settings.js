// What the panel (panel.js) lists: every setting of params.js worth turning by hand, by tab, section and group.
// What the HUD sets already (the map, its weather, the hour, the grass to sow) is not repeated here.
//   tabs:     { id, name, icon, sections }
//   sections: section(name, rows, { maps }) - maps: only on these maps
//   rows:     a string starts a group with that caption; the rest are num, pick, flip, colour and ramp, below
// A row's `redo` is what a change asks for (onChange in main.js): 'paint' rebakes the colour field, 'blades' rebuilds
// the blades, 'lut' the ramp, 'size' the targets, 'music' and 'sound' set theirs, 'live' nothing. `maps` and `when` say
// where a row has any effect.
import { SPECIES, built } from './species.js'

// a number on a slider; unit: shown after it
const num = (key, name, min, max, step, unit = '', more = {}) => ({ type: 'num', key, name, min, max, step, unit, redo: 'live', ...more })
// one of a few: options { label: value }
const pick = (key, name, options, more = {}) => ({ type: 'pick', key, name, options, redo: 'live', ...more })
const flip = (key, name, more = {}) => ({ type: 'flip', key, name, redo: 'live', ...more })
const colour = (key, name, more = {}) => ({ type: 'colour', key, name, redo: 'live', ...more })
// a list of colours, side by side
const ramp = (key, name, more = {}) => ({ type: 'ramp', key, name, redo: 'live', ...more })
const section = (name, rows, more = {}) => ({ name, rows, ...more })

const PAINT = { redo: 'paint' }, BLADES = { redo: 'blades' }
const DUSTY = ['desert', 'volcano', 'exotic'], WATER = ['marsh', 'stream'], RAINS = ['meadow', 'desert', ...WATER]
const leaves = (P, map) => map === 'meadow' && P.clouds.mode === 'leaves', clouds = (P, map) => !leaves(P, map)
const grasses = Object.fromEntries(SPECIES.filter(built).map((s) => [s.name, s.key]))
const LOOKS = { natural: 'natural', painted: 'painted' }

export const TABS = [
  { id: 'map', name: 'Map', icon: 'map', sections: [
    // the Meadow
    section('Wildflowers', [
      num('flowers.share', 'Amount', 0, 1, 0.01),
      num('flowers.patchy', 'In drifts', 0, 1, 0.01, '', { tip: '0 even, 1 dense drifts with bare grass between' }),
      num('flowers.size', 'Head size', 0.3, 3, 0.01, '×'),
      num('flowers.height', 'Height', 0.3, 1.8, 0.01, '×'),
    ], { maps: ['meadow'] }),
    section('Fireflies', [
      num('fireflies', 'Amount', 0, 1, 0.01, '', { tip: 'from dusk to dawn, when it is dry' }),
      num('fireflyLight', 'Light on the grass', 0, 2, 0.05, '×'),
    ], { maps: ['meadow'] }),
    // the Snowfield
    section('Snow cover', [
      num('snow.depth', 'Depth', 0.1, 1.2, 0.01, 'm', { tip: 'the drifts in steady snowfall; less in lighter weather, more in a blizzard' }),
      num('snow.tufts', 'Tufts through it', 0, 0.6, 0.01, '', { tip: 'share of the field where straw stands through the snow' }),
      num('snow.relief', 'Drift relief', 0, 6, 0.1),
      num('snow.sparkle', 'Sparkle', 0, 3, 0.05),
      num('snow.hold', 'Holds the grass', 0, 1, 0.01, '', { tip: 'how firmly the snow holds the grass standing in it' }),
      num('snow.change', 'Settling speed', 0.25, 8, 0.05, '×', { tip: 'how fast the cover follows the weather' }),
    ], { maps: ['snow'] }),
    section('Mown path', [
      num('snow.groove', 'Trench depth', 0, 1, 0.01, '', { tip: "share of the snow's depth" }),
      num('snow.spray', 'Snow thrown up', 0, 2, 0.05),
      num('snow.refill', 'Fills in after', 5, 200, 1, 's', { tip: 'seconds of steady snowfall' }),
      num('snow.floor', 'Snow on its floor', 0, 0.6, 0.01, '', { tip: "share of the snow's depth left lying in the path" }),
      num('snow.stubble.height', 'Cut height', 0.5, 3, 0.05, '×', { tip: '× the one under Grass, Mowing' }),
    ], { maps: ['snow'] }),
    section('Winter light', [
      num('snow.flakes', 'Flakes', 0, 6000, 50, '', { tip: 'in a blizzard; fewer in lighter weather' }),
      num('snow.sunLow', 'Sun height', 0.3, 1, 0.01, '×', { tip: "share of the summer sun's height" }),
      num('snow.shade', 'Shadow depth', 0, 0.8, 0.01),
      num('snow.trees', 'Tree shadows', 0, 1, 0.01),
      num('snow.mountains', 'Mountain shadow', 0, 1, 0.01),
    ], { maps: ['snow'] }),
    // the Dunes
    section('Sand', [
      num('sand.base', 'Tone', 0.3, 1, 0.01),
      num('sand.slope', 'Slope light', 0, 2, 0.01),
      num('sand.ripples', 'Wind ripples', 0, 3, 0.01),
      num('sand.grass', 'Dune grass', 0, 1, 0.01, '', { tip: 'how much of the low ground it covers' }),
      num('sand.hold', 'Holds the grass', 0, 1, 0.01, '', { tip: 'how firmly the sand holds the grass standing in it' }),
      num('sand.grains', 'Flying sand', 0, 6000, 50, '', { tip: 'in a sandstorm; less in lighter wind' }),
      num('sand.shimmer', 'Heat shimmer', 0, 5, 0.1, 'px'),
    ], { maps: ['desert'] }),
    section('Raking', [
      num('sand.groove', 'Groove depth', 0, 0.3, 0.005, 'm'),
      num('sand.spray', 'Sand thrown up', 0, 3, 0.01),
      num('sand.refill', 'Fills in after', 5, 200, 1, 's', { tip: 'seconds of breeze' }),
      num('sand.stubble.height', 'Cut height', 0.5, 3, 0.05, '×', { tip: '× the one under Grass, Mowing' }),
    ], { maps: ['desert'] }),
    section('Puddles', [
      num('sand.soak', 'Soaks in for', 0, 120, 1, 's', { tip: 'how long a downpour sinks into the sand before puddles start' }),
      num('sand.fills', 'Fill in', 3, 120, 1, 's', { tip: 'in a downpour' }),
      num('sand.dries', 'Dry after', 5, 600, 5, 's', { tip: 'in the sun' }),
    ], { maps: ['desert'] }),
    section('Dune shadows', [
      num('sand.shade', 'Shadow depth', 0, 0.8, 0.01),
      num('sand.dunes', 'Dune on dune', 0, 1, 0.01),
      num('sand.range', 'Tall dunes', 0, 1, 0.01, '', { tip: 'the shadows of the tall dunes out of view' }),
      num('sand.mesa', 'Mesa', 0, 1, 0.01, '', { tip: 'the shadow of a mesa out of view' }),
    ], { maps: ['desert'] }),
    section('Light in the air', [
      num('air.haze', 'Glowing haze', 0, 1, 0.01),
      num('air.height', 'Thins over', 0.5, 6, 0.1, 'm'),
      num('air.toward', 'Glow to the sun', 0, 4, 0.05),
      num('air.sky', 'Light in shade', 0, 0.5, 0.01),
      num('air.banks', 'Hangs in banks', 0, 1, 0.01),
      num('air.drift', 'Drift', 0, 2, 0.01, 'm/s'),
    ], { maps: DUSTY }),
    section('Film finish', [
      flip('film.on', 'On'),
      num('film.split', 'Split tone', 0, 1, 0.01, '', { tip: "darks lean to the hour's shade colour, lights to its light" }),
      num('film.contrast', 'Contrast', 0, 0.6, 0.01),
      num('film.shoulder', 'Lights roll off at', 0.5, 1, 0.01),
      num('film.drift', 'Colour drift', 0, 1, 0.01),
      num('film.leak', 'Light leak', 0, 1, 0.01, '', { tip: "a glow from the sun's side of the frame" }),
    ], { maps: DUSTY }),
    // the Volcano
    section('Magma', [
      num('volcano.flow', 'Speed', 0, 3, 0.01, '×'),
      num('volcano.crust', 'Crust on it', 0, 2, 0.01, '', { tip: 'how much of it has skinned over with dark plates' }),
      num('volcano.heat', 'Hotter', 0, 1, 0.01, '', { tip: 'brighter, and its crust gives way' }),
      num('volcano.cracks', 'Cracks', 0, 1, 0.01, '', { tip: 'that run off it into the ash, glowing' }),
      'Its glow',
      num('volcano.glow', 'Light on land', 0, 2.5, 0.01, '×'),
      num('volcano.bloom', 'Bloom', 0, 2.5, 0.01, '×'),
      num('volcano.shimmer', 'Heat shimmer', 0, 4, 0.05, '×', { tip: 'in the air over it' }),
    ], { maps: ['volcano'] }),
    section('Embers and fires', [
      num('volcano.embers', 'Sparks', 0, 3, 0.01, '×', { tip: 'most in an eruption' }),
      num('volcano.fires', 'Tufts catch fire', 0, 5, 0.05, '×', { tip: 'how often one beside the magma does; 0 never' }),
    ], { maps: ['volcano'] }),
    section('Ash and rocks', [
      num('volcano.rocks', 'Rocks', 0, 1, 0.01),
      num('volcano.grass', 'Tufts in it', 0, 1, 0.01, '', { tip: 'how much of the ash they cover' }),
      num('volcano.hold', 'Holds the grass', 0, 1, 0.01, '', { tip: 'how firmly the ash holds the grass standing in it' }),
      num('volcano.dust', 'Dust on the wind', 0, 3, 0.01, '×', { tip: 'none when it is calm' }),
      num('volcano.ashfall', 'Falling ash', 0, 2, 0.01, '×', { tip: 'most in an ashfall' }),
      'Its light',
      num('volcano.base', 'Tone', 0.3, 1, 0.01),
      num('volcano.slope', 'Slope light', 0, 2, 0.01),
      num('volcano.ripples', 'Wind ripples', 0, 3, 0.01),
      num('volcano.shade', 'Shadow depth', 0, 0.8, 0.01),
    ], { maps: ['volcano'] }),
    section('Raked ash', [
      num('volcano.groove', 'Groove depth', 0, 0.3, 0.005, 'm'),
      num('volcano.spray', 'Dust thrown up', 0, 3, 0.01),
      num('volcano.refill', 'Fills in after', 5, 200, 1, 's', { tip: 'seconds of drifting ash' }),
      num('volcano.stubble.height', 'Cut height', 0.5, 3, 0.05, '×', { tip: '× the one under Grass, Mowing' }),
    ], { maps: ['volcano'] }),
    // the Exotic Dunes
    section('Shimmering mineral', [
      num('exotic.spread', 'Covers more', -0.4, 0.4, 0.01, '', { tip: 'how far it lies over the sand: 0 as the map is laid out' }),
      num('exotic.slide', 'Colour slides', 0, 1.5, 0.01, '', { tip: 'between violet and pale blue, as the view turns and the wind passes' }),
      num('exotic.sparkle', 'Sparkle', 0, 3, 0.01, '×'),
      num('exotic.deep', 'Dark in shade', 0, 0.8, 0.01),
      num('exotic.glow', 'Night glow', 0, 2.5, 0.01, '×'),
      'In the air',
      num('exotic.mist', 'Violet haze', 0, 3, 0.01, '×', { tip: 'low over it; hardly any when it is calm' }),
      num('exotic.glitter', 'Flying grains', 0, 2, 0.01, '×', { tip: 'most in a glitter storm' }),
    ], { maps: ['exotic'] }),
    section('Rocks and sand', [
      num('exotic.rocks', 'Rocks', 0, 1, 0.01),
      num('exotic.tall', 'How tall', 0, 1.5, 0.01, '', { tip: 'How far some of the tall rocks are grown. 0: not at all' }),
      num('exotic.wall', 'Canyon wall', 0, 1, 0.01, '', { tip: 'the shadow of a canyon wall out of view' }),
      num('exotic.grass', 'Tufts by them', 0, 1, 0.01, '', { tip: 'how much of the ground there they cover' }),
      num('exotic.hold', 'Holds the grass', 0, 1, 0.01, '', { tip: 'how firmly the sand holds the grass standing in it' }),
      'Its light',
      num('exotic.base', 'Tone', 0.3, 1, 0.01),
      num('exotic.slope', 'Slope light', 0, 2, 0.01),
      num('exotic.ripples', 'Wind ripples', 0, 3, 0.01),
      num('exotic.shade', 'Shadow depth', 0, 0.8, 0.01),
      num('exotic.sunAz', 'Noon direction', 0, 360, 1, '°', { tip: 'where its sun stands at midday' }),
    ], { maps: ['exotic'] }),
    section('Raked mineral', [
      num('exotic.groove', 'Groove depth', 0, 0.3, 0.005, 'm'),
      num('exotic.spray', 'Dust thrown up', 0, 3, 0.01),
      num('exotic.refill', 'Drifts back in', 5, 200, 1, 's', { tip: 'in the weather “shimmer”; much slower when it is calm' }),
      num('exotic.stubble.height', 'Cut height', 0.5, 3, 0.05, '×', { tip: '× the one under Grass, Mowing' }),
    ], { maps: ['exotic'] }),
    // the Stream, and the water it shares with the Marsh
    section('Current', [
      num('stream.flow', 'Speed', 0, 2.5, 0.01, '×'),
      num('stream.riffles', 'White water', 0, 2, 0.01),
      num('stream.foam', 'Foam off rocks', 0, 2, 0.01),
      num('stream.leaves', 'Floating leaves', 0, 2, 0.01),
      num('stream.rocks', 'Rocks in it', 0, 1, 1),
      pick('stream.debug', 'Show current', { off: false, 'over the view': true, 'as a plan': 'map' }, { tip: 'a dev tool' }),
    ], { maps: ['stream'] }),
    section('Water', [
      num('marsh.absorb', 'Murkiness', 0.2, 8, 0.05, '/m', { tip: 'how fast the water closes over what lies under it' }),
      num('marsh.change', 'Rise and fall', 0.25, 8, 0.05, '×', { tip: 'how fast the level follows the weather' }),
      'Mirror',
      num('marsh.near', 'Seen face-on', 0, 1, 0.01),
      num('marsh.far', 'Seen at a graze', 0, 1, 0.01),
      num('marsh.broken', 'Broken up', 0, 2, 0.01, '', { tip: 'how much the ripples break the reflections into dashes' }),
      'Surface',
      num('marsh.ripples', 'Wind ripples', 0, 4, 0.01),
      num('marsh.patches', 'Light blotches', 0, 2, 0.01),
      num('marsh.sparkle', 'Sun glints', 0, 2, 0.01),
      num('marsh.mist', 'Mist', 0, 2, 0.01),
    ], { maps: WATER }),
    section("Water's edge", [
      num('marsh.stones', 'Boulders', 0, 1, 0.01),
      num('marsh.foam', 'Foam', 0, 2, 0.01),
      num('marsh.edge', 'Waterline glint', 0, 3, 0.01),
      num('marsh.wetBank', 'Wet ground', 0, 2, 0.01),
      num('marsh.lap', 'Lapping', 0, 3, 0.01, '', { tip: 'how far the waterline runs up the bank and back' }),
      num('marsh.margin', 'Grass steps down', 0, 1, 0.01, '', { tip: 'how much shorter the grass stands toward the water' }),
      num('marsh.under', 'Shade under it', 0, 1, 0.01, '', { tip: "along the grass's edge, on the bank and the water" }),
      num('marsh.moss', 'Moss on the bank', 0, 1, 0.01),
    ], { maps: WATER }),
    section('Rocks and bed', [
      pick('marsh.look', 'Drawn as', LOOKS),
      num('marsh.pebbles', 'Stones', 0, 1, 0.01),
      num('marsh.algae', 'Algae', 0, 2, 0.01),
      num('marsh.caustics', 'Rippling light', 0, 2, 0.01),
    ], { maps: WATER }),
    section('Water plants', [
      num('marsh.reeds', 'Reed beds', 0, 1, 0.01),
      num('marsh.reedHeight', 'Reed height', 0.5, 2.5, 0.05, 'm'),
      num('marsh.cattails', 'Cattails', 0, 1, 0.01),
      num('marsh.pads', 'Lily pads', 0, 1, 0.01, '', { maps: ['marsh'] }),
      num('marsh.padSize', 'Pad radius', 0.05, 0.4, 0.01, 'm', { maps: ['marsh'] }),
      num('marsh.lilies', 'In flower', 0, 0.5, 0.01, '', { maps: ['marsh'] }),
    ], { maps: WATER }),
    section('Stirring the water', [
      num('marsh.stir', 'Push', 0, 3, 0.01, '', { tip: 'how hard the cursor pushes the water' }),
      num('marsh.wake', 'Rings and wake', 0, 3, 0.01),
      num('marsh.spray', 'Splash', 0, 3, 0.01),
    ], { maps: WATER }),
    // the rain is one for all the maps it falls on
    section('Rain', [
      num('marsh.drops', 'Streaks', 0, 4800, 50, '', { tip: 'in a downpour; fewer in lighter rain' }),
      num('marsh.splashes', 'Splashes', 0, 2400, 25),
      num('marsh.veils', 'Veils far off', 0, 2, 0.01),
      num('marsh.rings', 'Rings on water', 0, 2, 0.01, '', { maps: ['desert', ...WATER] }),
      num('marsh.wet', 'Wet grass', 0, 2, 0.01, '', { tip: 'how much the rain deepens it' }),
      num('meadow.dries', 'Dries after', 1, 120, 1, 's', { maps: ['meadow'] }),
    ], { maps: RAINS, tip: 'shared by every map it rains on' }),
  ] },

  { id: 'grass', name: 'Grass', icon: 'grass', sections: [
    section('Field', [
      pick('species.field', 'Grows here', grasses),
      num('species.speed', 'Growth speed', 0.25, 4, 0.05, '×'),
      num('species.fescueStalks', 'Fescue stalks', 0, 0.5, 0.01, '', { tip: 'share of Fescue clumps with seed stalks' }),
    ]),
    section('Blades', [
      'Size',
      num('blades.height', 'Height', 0.1, 1.5, 0.01, 'm'),
      num('blades.heightVar', 'Height varies', 0, 0.5, 0.01),
      num('blades.width', 'Width', 0.01, 0.3, 0.001, 'm'),
      num('blades.taper', 'Taper', 0.3, 3, 0.05),
      num('blades.bend', 'Bend curve', 1, 3, 0.05),
      'Clumps',
      num('blades.density', 'Blades', 100, 3000, 10, '/m²', BLADES),
      num('blades.perClump', 'Per clump', 1, 24, 1, '', BLADES),
      num('blades.clumpR', 'Clump radius', 0.01, 0.4, 0.005, 'm', BLADES),
      num('blades.fan', 'Fan out', 0, 1, 0.01),
    ]),
    section('Lean and direction', [
      num('blades.comb', 'Lean', 0, 1.2, 0.01),
      num('blades.combDeg', 'Direction', 0, 360, 1, '°', PAINT),
      num('blades.combTurn', 'Swirl', 0, 3.14, 0.01, '', PAINT),
      num('blades.combScale', 'Swirl fineness', 0.02, 0.5, 0.005, '', PAINT),
      num('blades.facing', 'Face the camera', 0, 1, 0.01),
      num('blades.yawJitter', 'Facing spread', 0, 3.14, 0.01),
    ]),
    section('Wind', [
      num('wind.strength', 'Strength', 0, 1.5, 0.01),
      num('wind.dirDeg', 'Direction', 0, 360, 1, '°'),
      num('wind.gustSpeed', 'Gust speed', 0, 2, 0.01),
      num('wind.gustScale', 'Gust fineness', 0.02, 0.6, 0.005),
      num('wind.flutter', 'Flutter', 0, 0.5, 0.01),
    ]),
    section('Cursor', [
      num('push.strength', 'Push', 0, 1.5, 0.01),
      num('push.radius', 'Radius', 0.2, 2, 0.01, 'm'),
      num('push.sweep', 'Sweep along', 0, 1.5, 0.01),
      num('push.grab', 'Gives way', 4, 30, 0.5, '', { tip: 'how fast blades give way under the cursor (rad/s)' }),
      num('push.spring', 'Springs back', 1, 15, 0.1, '', { tip: 'how fast they return (rad/s)' }),
      num('push.damping', 'Damping', 0.05, 1.2, 0.01, '', { tip: 'under 1 it wobbles' }),
      num('push.variety', 'Blade variety', 0, 1, 0.01),
    ]),
    section('Mowing', [
      pick('interact.drag', 'Left-drag', { mows: 'mow', lightens: 'lighten', darkens: 'darken' }, { tip: 'lighten and darken paint the field, for tuning' }),
      num('mow.radius', 'Brush radius', 0.1, 2, 0.01, 'm'),
      num('mow.height', 'Cut height', 0.02, 0.8, 0.01),
      num('mow.lift', 'Cut is lighter by', 0, 0.3, 0.005),
      num('mow.stripe', 'Stripes', 0, 0.4, 0.005),
      'Cut blades',
      num('stubble.width', 'Width', 0.005, 0.06, 0.001, 'm'),
      num('stubble.uneven', 'Uneven tops', 0, 0.8, 0.01),
      num('stubble.slant', 'Slant of the cut', 0, 1.5, 0.01),
      num('stubble.splay', 'Lean every way', 0, 1, 0.01),
      num('stubble.lay', 'Lean with a pass', 0, 1, 0.01, '', { tip: "how much of the mower's lean they keep" }),
      num('stubble.sway', 'Give way', 0, 1, 0.01, '', { tip: 'to the wind and the cursor' }),
      num('stubble.tuft', 'Drawn into tufts', 0, 0.9, 0.01),
      num('stubble.foot', 'Light at the feet', 0, 0.8, 0.01),
      num('stubble.ground', 'Light between', 0, 0.6, 0.01, '', { tip: 'on the ground between them' }),
      'Clippings',
      num('clip.amount', 'Amount', 0, 3, 0.01, '×'),
      num('clip.size', 'Size', 0.3, 2, 0.01, '×'),
      num('clip.fling', 'Fling', 0, 2.5, 0.01),
      num('clip.settle', 'Lie for', 1, 60, 0.5, 's'),
      num('clip.stir', 'Swept up', 0, 2, 0.01, '', { tip: 'by the cursor passing over them' }),
    ]),
    section('Sowing', [
      num('species.radius', 'Brush radius', 0.2, 3, 0.05, 'm'),
      num('species.jitter', 'Sprout spread', 0, 3, 0.05, 's', { tip: 'how far apart the plants start' }),
    ]),
  ] },

  { id: 'light', name: 'Light', icon: 'light', sections: [
    section('Colours', [
      ramp('palette', 'Grass, shade to light', { redo: 'lut' }),
      num('steps', 'Flat bands', 0, 1, 0.01, '', { redo: 'lut', tip: '0 a smooth ramp, 1 flat bands of colour' }),
      colour('bg', 'Distance'),
    ]),
    section('Sun and moon', [
      flip('tod.on', 'Time of day', { redo: 'lut', tip: 'off: always midday, in the colours above' }),
      num('tod.speed', 'Hours a minute', 0, 12, 0.1, '', { tip: 'how fast the day runs; 0 holds the hour' }),
      num('light.sunAz', 'Noon direction', 0, 360, 1, '°', { when: (P, map) => map !== 'exotic' }), // (the Exotic Dunes have one of their own)
      num('light.sunEl', 'Noon height', 5, 85, 1, '°'),
      num('light.moonEl', 'Moon height', 10, 60, 1, '°', { tip: 'at midnight' }),
    ]),
    section('Sky and haze', [
      num('sky.light', 'Light on land', 0, 2, 0.01, '', { tip: "how much the land takes the sky's colour" }),
      num('sky.glow', 'Glow to the sun', 0, 2, 0.01),
      num('sky.wisps', 'Thin clouds', 0, 2, 0.01),
      num('sky.back', 'Backlit grass', 0, 2, 0.01, '', { tip: 'a low sun behind the grass lights its tips' }),
      num('sky.glade', 'Path on water', 0, 2, 0.01, '', { tip: "the sun's and the moon's light on the water", maps: ['desert', ...WATER] }),
      'Haze',
      num('light.fog', 'Thickness', 0, 0.1, 0.001),
      num('light.fogStart', 'Starts at', 0, 30, 0.5, 'm'),
      num('sky.haze', 'Sky colour in it', 0, 2, 0.01),
    ]),
    section('Overhead shade', [
      num('light.cloudShadow', 'Shade depth', 0, 0.6, 0.01),
      pick('clouds.mode', 'Cast by', { 'drifting clouds': 'clouds', 'leaves overhead': 'leaves' }, { maps: ['meadow'] }),
      num('clouds.cover', 'Share in shade', 0, 0.95, 0.01, '', { when: clouds }),
      num('clouds.size', 'Cloud size', 2, 40, 0.1, 'm', { when: clouds }),
      num('clouds.density', 'Sun it stops', 0, 1, 0.01, '', { when: clouds }),
      num('clouds.soft', 'Soft edge', 0.2, 8, 0.1, 'm', { when: clouds }),
      num('clouds.ragged', 'Broken up', 0, 1.2, 0.01, '', { when: clouds }),
      num('clouds.tufts', 'Edge on the tufts', 0, 1.5, 0.01, '', { when: clouds, tip: 'how much the edge catches on the tufts' }),
      num('clouds.stretch', 'Stretch', 0.6, 3, 0.05, '×', { when: clouds, tip: 'along the drift' }),
      num('clouds.speed', 'Drift', 0, 1.5, 0.01, 'm/s', { when: clouds }),
      num('clouds.perHour', 'Drift by the hour', 0, 200, 1, 's', { when: clouds, tip: 'seconds of drift each hour of the day adds' }),
      num('clouds.change', 'Shape changes', 0, 5, 0.05, '×', { when: clouds }),
      num('canopy.cover', 'Share in shade', 0.05, 0.95, 0.01, '', { when: leaves }),
      num('canopy.size', 'Mass size', 1.5, 20, 0.1, 'm', { when: leaves }),
      num('canopy.density', 'Sun it stops', 0, 1, 0.01, '', { when: leaves }),
      num('canopy.soft', 'Soft edge', 0.002, 0.15, 0.001, '', { when: leaves }),
      num('canopy.leaf', 'Leafy outline', 0, 2, 0.01, '', { when: leaves }),
      num('canopy.flecks', 'Sunflecks', 0, 1, 0.01, '', { when: leaves }),
      num('canopy.fleck', 'Sunfleck size', 0.05, 0.6, 0.005, 'm', { when: leaves }),
      num('canopy.flutter', 'Leaves stir', 0, 2, 0.01, '', { when: leaves }),
      num('canopy.height', 'Canopy height', 0, 20, 0.1, 'm', { when: leaves }),
      num('canopy.deep', 'Canopy depth', 0, 10, 0.1, 'm', { when: leaves }),
    ]),
    section('Grass shadows', [
      num('grassShade.amount', 'On itself', 0, 0.6, 0.01, '', { maps: ['meadow', ...WATER], tip: 'how dark the shade is that the grass throws on itself' }),
      num('grassShade.depth', 'Soft down a blade', 0.03, 0.5, 0.01, 'm', { maps: ['meadow', ...WATER] }),
      num('grassShade.tufts', 'Uneven tufts', 0, 0.4, 0.01, '', { maps: ['meadow', ...WATER] }),
      num('grassShade.cast', 'On open ground', 0, 1, 0.01),
      num('grassShade.over', 'Plant on plant', 0, 0.8, 0.01, '', { maps: ['snow', ...DUSTY] }),
      num('grassShade.blur', 'Soft with height', 0, 0.2, 0.005),
    ]),
    section('Godrays', [
      num('rays.count', 'Beams', 0, 6, 1),
      num('rays.air', 'Haze in the air', 0, 1, 0.01),
      num('rays.ground', 'Light on grass', 0, 0.4, 0.005),
      colour('rays.color', 'Colour'),
      'Shape',
      num('rays.radius', 'Radius', 0.15, 2.5, 0.01, 'm'),
      num('rays.streaks', 'Streaks', 0, 1, 0.01),
      num('rays.height', 'Fades by', 0.5, 15, 0.1, 'm', { tip: 'the height at which the haze is gone' }),
      'Where and when',
      num('rays.spread', 'Spread', 1, 15, 0.1, 'm', { tip: 'from the focus' }),
      num('rays.step', 'Lands from step', 0, 7, 0.1, '', { tip: 'only on grass this light or lighter: its step in the grass colours, 0 to 7' }),
      num('rays.period', 'Cycle', 6, 120, 1, 's'),
      num('rays.life', 'Shown for', 0.05, 1, 0.01, '', { tip: 'share of the cycle' }),
    ]),
    section('Shading on the grass', [
      num('light.slopeK', 'Slopes', 0, 1, 0.01),
      num('light.sheen', 'Sheen to the sun', 0, 0.6, 0.005),
      num('light.sheenView', 'Sheen to the eye', -0.3, 0.3, 0.005),
      'Along a blade',
      num('light.tipLift', 'Tips lighter', 0, 0.5, 0.01),
      num('light.rootDark', 'Roots darker', 0, 0.6, 0.01),
      num('light.gustLift', 'Gusts brighten', 0, 0.4, 0.01),
      'Blade to blade',
      num('light.jitter', 'Tone varies', 0, 0.3, 0.005),
      num('light.deepBlade', 'Deep blades', 0, 0.6, 0.005),
      num('light.deepSkew', 'Their rarity', 1, 8, 0.1),
      'Foreground',
      num('light.nearShade', 'Darker by', 0, 0.4, 0.005),
      num('light.nearDist', 'Out to', 1, 12, 0.1, 'm'),
    ]),
    section('Patches of colour', [
      num('paint.edge', 'Soft edges', 0, 0.15, 0.002, '', PAINT),
      'Large masses',
      num('paint.largeScale', 'Fineness', 0.02, 0.4, 0.005, '', PAINT),
      num('paint.largeLo', 'Darkest', 0, 1, 0.01, '', PAINT),
      num('paint.largeHi', 'Lightest', 0, 1, 0.01, '', PAINT),
      'Detail in them',
      num('paint.medScale', 'Fineness', 0.1, 2, 0.01, '', PAINT),
      num('paint.medAmt', 'Amount', 0, 0.4, 0.005, '', PAINT),
      'Teal clusters',
      num('paint.darkAmt', 'Depth', 0, 0.6, 0.01, '', PAINT),
      num('paint.darkScale', 'Fineness', 0.1, 2, 0.01, '', PAINT),
      num('paint.darkThresh', 'Rarity', 0.4, 0.9, 0.005, '', PAINT),
      'Pale flushes',
      num('paint.yellowAmt', 'Lift', 0, 0.5, 0.01, '', PAINT),
      num('paint.yellowScale', 'Fineness', 0.1, 2, 0.01, '', PAINT),
      num('paint.yellowThresh', 'Rarity', 0.4, 0.9, 0.005, '', PAINT),
      'Brush streaks',
      num('paint.streakAmt', 'Amount', 0, 0.6, 0.005, '', PAINT),
      num('paint.streakScale', 'Fineness', 0.05, 2, 0.01, '', PAINT),
      num('paint.streakStretch', 'Stretch', 1, 16, 0.1, '×', PAINT),
    ]),
  ] },

  { id: 'view', name: 'View', icon: 'view', sections: [
    section('Game camera', [
      num('cam.fov', 'Field of view', 20, 60, 0.5, '°'),
      num('cam.pitch', 'Tilt', 15, 75, 0.5, '°'),
      num('cam.minDist', 'Closest zoom', 2, 10, 0.1, 'm'),
      num('cam.maxDist', 'Farthest zoom', 6, 20, 0.1, 'm'),
    ]),
    section('Focus blur', [
      flip('dof.on', 'On'),
      num('dof.band', 'Sharp band', 0, 0.4, 0.005),
      num('dof.aperture', 'Blur ramp', 0.5, 8, 0.05),
      num('dof.maxBlur', 'Most blur', 4, 48, 0.5, 'px', { tip: 'at a height of 1080' }),
      flip('dof.lowCam', 'In orbit camera'),
      flip('dof.debug', 'Show as a map'),
      'To the sides',
      num('dof.sideFrom', 'Starts at', 0, 0.95, 0.01, '', { tip: '0 the centre, 1 the edge' }),
      num('dof.sideAmt', 'At the edge', 0, 1, 0.01),
      num('dof.sideBottom', 'Kept at the foot', 0, 1, 0.01),
      'Tools in the blur',
      num('interact.blurLo', 'Fade from', 0, 0.8, 0.01),
      num('interact.blurHi', 'Gone at', 0.1, 1, 0.01),
    ]),
    section('Finish', [
      num('grade.saturation', 'Saturation', 0.5, 1.5, 0.01),
      num('grade.grain', 'Canvas grain', 0, 0.08, 0.001),
      'Glow',
      num('grade.bloom', 'Strength', 0, 1.5, 0.01),
      num('grade.threshold', 'From brightness', 0.2, 0.95, 0.01),
      colour('grade.glow', 'Colour'),
      'Corners',
      num('grade.corners', 'Strength', 0, 1, 0.01),
      colour('grade.cornerTint', 'Colour'),
    ]),
    section('Performance', [
      num('view.renderScale', 'Render scale', 0.5, 2, 0.05, '×', { redo: 'size' }),
      pick('view.shadowRes', 'Shade detail', { 'crisp (1024²)': 1024, 'medium (768²)': 768, 'fast (512²)': 512 }),
      pick('view.pacing', 'Frame pacing', { auto: 'auto', 'every refresh': 'off', '60 fps': '60', '30 fps': '30' }, { redo: 'size' }),
    ]),
    section('Distance detail', [
      'Near blades',
      num('lod.blurReach', 'Until blur of', 0.1, 1, 0.01),
      num('lod.fade', 'Edge fade', 0.05, 0.6, 0.01),
      num('lod.nearTile', 'Tile', 10, 28, 1, 'm', BLADES),
      num('lod.thinFrom', 'Thin from', 0.6, 3, 0.01, '×', { tip: '× the distance to the focus' }),
      num('lod.thinMin', 'Fewest kept', 0.05, 1, 0.01),
      'Far blades',
      num('lod.farDensity', 'Blades', 20, 400, 5, '/m²', BLADES),
      num('lod.farRadius', 'Ring radius', 6, 30, 0.5, 'm'),
      num('lod.farTile', 'Tile', 16, 64, 1, 'm', BLADES),
      num('lod.farWidth', 'Width', 1, 5, 0.05, '×'),
      num('lod.farHeight', 'Height', 0.5, 2, 0.01, '×'),
    ]),
    section('Reference picture', [
      pick('view.ref', 'Laid over', { none: '', 'ref 1 forest': 'ref1-forest.webp', 'ref 2 hill': 'ref2-hill.png', 'ref 4 field': 'ref4-field.webp' }, { redo: 'ref' }),
    ]),
  ] },

  // (the player is over these: player.js)
  { id: 'music', name: 'Sound', icon: 'note', sections: [
    section('Ambience and effects', [
      flip('sound.on', 'On', { redo: 'sound', tip: 'all the sounds but the music' }),
      num('sound.volume', 'Volume', 0, 1, 0.01, '', { redo: 'sound' }),
      num('sound.ambience', 'Ambience', 0, 2, 0.01, '×', { redo: 'sound', tip: "the place's own sounds: wind, birds, rain, water" }),
      num('sound.effects', 'Effects', 0, 2, 0.01, '×', { redo: 'sound', tip: 'cutting, sowing, what the cursor goes through' }),
      num('sound.buttons', 'Buttons', 0, 2, 0.01, '×', { redo: 'sound' }),
      num('sound.underMusic', 'Under music', 0, 1, 0.01, '', { redo: 'sound', tip: 'how much of the ambience is left while a song plays' }),
    ]),
    section('Music fades and pauses', [
      num('music.fadeIn', 'Ease in', 0, 10, 0.1, 's', { redo: 'music' }),
      num('music.fadeOut', 'Ease out', 0, 10, 0.1, 's', { redo: 'music' }),
      num('music.gapMin', 'Shortest pause', 0, 300, 1, 's', { redo: 'music' }),
      num('music.gapMax', 'Longest pause', 0, 300, 1, 's', { redo: 'music' }),
    ]),
  ] },

  // (saved looks, and the look as text: panel.js)
  { id: 'looks', name: 'Looks', icon: 'looks', sections: [] },
]
// the one setting that stands with the player
export const VOLUME = num('music.volume', 'Volume', 0, 1, 0.01, '', { redo: 'music' })
