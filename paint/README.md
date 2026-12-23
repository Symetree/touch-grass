# Painted grass — the carriage meadow

A standalone high-fidelity prototype of the grass. The **grass** is painted and dreamy: long soft brush
strokes that fall over in mounds, and crisp all the same. The **light** on it is real: a golden sun coming
down through leaves, a deep teal shade under them, haze that glows toward the sun and fireflies at night,
after a painting of an overgrown station on a summer evening (*The light*, below). References 1, 2, 4 and 5,
which the earlier looks were fitted to, are still in `public/refs/`. Shares no code with
`proto/`. A gently rolling meadow under trees (their shade, no sky or props) is seen through a low,
close, Tiny Glade-style camera with tilt-shift depth of field. The camera only turns (right-drag, A / D) and zooms (wheel) around a fixed focus, and the
map ends just past what it can ever see.

```
npm install
npm run dev          # http://localhost:5190   (or preview "paint" from .claude/launch.json)
```

## Controls
| | |
|---|---|
| left-drag | mow; each plant regrows on its species' clock, and clippings fly where there was grass to cut |
| `S` held (or **Sow**) + left-drag | sow the species picked in the HUD's swatches; it cuts the grass there first (clippings fly), then the new plants grow up out of the stubble |
| right-drag, A / D | turn the game camera around the focus (right-drag orbits the low camera) |
| wheel | zoom (5–13 m); the tilt is set in the panel |
| hover | blades part around the cursor and spring back once it passes; the cursor lifts off the grass while the view turns or zooms, and settles back once it stops |
| time slider, `T` | set the hour; `T` (or ▶) lets the day run, a day in 12 minutes (6 at 2× speed, 3 at 4×, 1.5 at 8×) |
| `F` (or **Speed**) | world speed 1× → 2× → 4× → 8× → 1×: wind, cloud shadows, godrays, regrowth, growth, clippings and a running day all speed up; the camera, the cursor and its push, and the frame pacing stay real-time |
| `M` (or the **Map** list) | the summer Meadow → the winter Snowfield → the Dunes → the Marsh → the Stream → back (`?map=snow`, `?map=desert`, `?map=marsh` or `?map=stream` opens straight into one); each visit starts the field afresh |
| `W` (or the **Weather** list, off the Meadow) | Snowfield: clear → flurries → snowfall → blizzard, the snow cover easing toward what each leaves. Dunes: calm → breezy → dust haze → sandstorm → rain (it fills the oasis, which dries after). Marsh and Stream: after rain → drizzle → steady rain → downpour, the water rising and falling with it (and the Stream running faster) |
| left-drag on the Dunes | rakes: cuts the dune grass and presses a groove the wind fills back in |
| `C` | game camera ↔ low orbit camera (the reference-match views) |
| **Mow / Sow**, broom | the left-drag tool; the broom clears mowing, sowing and hand paint |
| `` ` `` / `H` / space | hide panel / hide HUD / pause wind |

The HUD uses the proto game's dark theme (near-black glass card with a faint border and blur, light
grey text, muted grey labels, amber and lime accents) and one pixel typeface, Pixelify Sans
(`@fontsource/pixelify-sans`), for every word in the HUD and the panel, at 12 px and up so it stays
readable. Icons are pixel art. The time slider's track is the day itself: night, blue hour, morning gold, the
lime midday, evening gold, sunset. Over the meadow the cursor is pixel scissors (mowing), a sprout
(sowing) or a closed hand (turning). Icons, cursors and the favicon (the carriage cat's face) are character maps in
`src/ui.js`, drawn as crisp SVG rects.

In the game camera every tool is full strength in the sharp band and fades smoothly through the
blur (*Game camera & focus → tools fade from / gone at blur*): the ring dims, pushing weakens, mowing
cuts shallower and paint goes on thinner. Nothing stops abruptly. Hand paint (lighter / darker) is a
tuning tool: pick it in *Mowing → left drag*.

The panel (lil-gui, *Field notes*, in the same theme and type, shut at start) edits every parameter live.
**Presets** saves named looks in localStorage and copies or pastes them as JSON. **View → reference
overlay** pins a reference in the corner.

## How the look is made
The grass is painted; the light on it is real. A blade has its own colours from root to tip (`palette`),
varied by the painted field where it stands, and it keeps them all day and on every map. What changes with the
hour, the weather and the shade is the light that falls on it.

### The light
Two lights fall on everything in the scene: the sun's (at night the moon's), from one side, and the sky's, from
everywhere. They are amounts of light, red, green and blue, not colours on the screen (`light.sun` and
`light.sky` at midday, `sunL` and `skyL` for every other hour in `src/daylight.js`). A thing looks like its own
colour times the light that reaches it, and only the very last step puts that on the screen, along a film's
curve (`film()` in `shaders.js`): dark things keep their colour, and the brightest lights roll off into cream.

So no shade is painted. It is what is left where the sun doesn't reach, and as the sky is teal and some
fifteen times weaker than the sun, the shade is deep and teal and the light on it gold. That is how the light
in the painting works, and the two lights were set by it (OKLCh; the darkest, middle and lightest fifth of a
patch of leaves):

| | Lightness | Chroma | Hue |
|---|---|---|---|
| In the sun, the painting (two places) | 32–38, 49–57, 86–89 | 0.04, 0.09, 0.12 | 151–118, 136–117, 121–108 |
| In the sun, the Meadow at noon | 60, 72, 81 | 0.10, 0.12, 0.13 | 131, 127, 121 |
| In the sun, the Meadow at 17:30 | 46, 69, 81 | 0.06, 0.12, 0.13 | 138, 125, 119 |
| In the shade, the painting (two places) | 24–27, 32–33, 43–55 | 0.03, 0.04, 0.04–0.07 | 203–194, 184–162, 161–136 |
| In the shade, the Meadow at noon | 30, 34, 39 | 0.04, 0.05, 0.06 | 174, 167, 161 |
| In the shade, the Meadow at 17:30 | 38, 42, 47 | 0.04, 0.05, 0.06 | 158, 152, 145 |

How a leaf takes them (`leafLit`; *Light* in the panel):
- The sun falls on its face, or on its far side and comes through it, greener and more golden (`through`), and
  more so the more the eye looks toward the sun (`toward`): backlit grass lights up from within.
- Nearly half of it a leaf takes as its whole mound does (`asMound`), so the field turns in the light in big
  soft shapes and not leaf by leaf. The sun reaches a little way round a mound's edge (`wrap`).
- On the way down among the leaves the sun dies out, sooner the lower it stands (`skim`), so a low sun only
  skims the tops. The foot of the sward sees little of the sky (`foot`), the crease between two mounds less
  (`sward.crease`).
- Leaves in the sun pass its light on to one another (`pass`): the shade among sunlit grass is a warm green, and
  the shade under a tree the sky's cool one. Where only a share of the sun gets past what stands in its way, its
  colour warms, so a shadow has a soft gold rim (`sunOf`).
- A leaf shines a little along its length (`shine`), more where a gust turns it (`gustShine`).

The ground between the blades is lit the same way, pixel by pixel, and so are the snow and the sand (`coverCol`), each
in its own colour; those two throw some of the light they get back into their own shade (`bounce`). Whatever reads a
single number for its light (flower petals and lily pads, snowflakes and blown sand, a swatch in the HUD) looks it up in
a texture that runs from the hour's deepest shade to its full sun for each row of colours (`litRamp`, `uLut`). The water is painted, not
lit: it has a ramp of its own for each hour (*The Marsh*).

### The grass
Real grass is thousands of small contrasts: blades part lit and part shaded, with dark gaps between. A painter
leaves most of those out and keeps the big shapes, and so do these blades.

- **Colours** `#2a3828 → #2d412d → #314b31 → #365535 → #3e6039 → #486b3e → #557745 → #64844b`, root to tip, as
  they'd look in plain white light: a deep green foot, a leaf-green tip. The light does the rest.
- **Mounds** (*Sward (mounds and colour)*, `sward`; `swardBakeFrag`, `formAt` and `moundN` in
  `shaders.js`). Long grass falls over in soft mounds, about 1.3 m across (`size`), each lying a little over
  the next. Their form is baked once, into the texture that holds the snow or the sand on those maps.
  - The blades stand tallest on a mound's crown (`tufts`) and fall down its sides (`fall`).
  - *Their light* is one soft shape each: the side to the sun stands in it, the far side turns away (`relief`),
    and the crease between two lies deeper (`crease`).
  - *Their colour* drifts over metres, warmer here and cooler there (`spread`).
- **Blades.** 290/m² in clumps of two to five, each a single brush stroke: it swells out of the tuft, is
  broadest a third of the way up (about 4 cm) and runs out in a long soft point (`width`, `taper`). It reads
  the sun nearly once for its whole length, so a shadow's edge is drawn in whole strokes, some in the light and
  some out of it. A blade bends in an arc that keeps its length
  (`arch`), lies across its own lean, turned partly to the eye (`facing`), and is never drawn finer than 1.3
  pixels, so none break up into dots. 4× MSAA.
- **Between the blades** the ground is lit as the foot of the sward (`groundFrag`), with a few broad strokes in
  it (`turf`), so a gap shows the grass's own green gone deep, and never a hole. Where the blades thin out far
  off, it takes on the light of their tops.
- **In snow and sand** the grass grows as tussocks instead (`tussock`, on the Snowfield and the Dunes): taller
  and a little stiffer, their leaves falling outward from the middle all round. Each is lit as one round
  clump, with a side to the sun and a side from it (`tussockFall`), and throws its own shadow (*The shadows of
  what stands there*, under the Dunes). One whose very tip alone would show isn't drawn: loose hairs are what
  make grass look untidy.
- **Under cloud.** Rain cloud, snowfall or dust takes the sun's light away and spreads some of it over the sky
  (`setLight`): the same soft light in and out of the trees' shade, deeper, quieter greens, not a sunny sward
  in the rain.
- **Calm in motion.** A blade only a few pixels wide gives up its own lightness for the mass's (`fine`), as the
  eye blends them far off, one turning edge-on goes from its lit face to its far one smoothly, and a tuft
  flutters nearly together. Broad quiet strokes also hold still by themselves. Turning 0.1° a frame (3
  pixels), 6.2% of the pixels jump and come back (`turntest.mjs`); creeping 0.01° a step, 2.4% change strongly,
  as many at every step, so nothing pops (`poptest.mjs`). Gold blades against teal shade cost some of that
  calm: with the flat light before this the same grass measured 2.6% and 0.6%, and the finer blades copied from
  a photo 11.4% and 4.2%.
- **Painted field** (baked once): big soft gradients, soft yellow light flushes, faint brush streaks
  laid along the comb, plus hand painting. It also stores the **comb**: the grass's resting lean
  follows a slowly turning flow field (`comb` 0.6), so the whole sward lies over like combed hair. The old
  dark grass clusters are off (`darkAmt 0`). Darks come only from shadow.
- **Leaf shade** (`canopy`, *Leaf shade → shade from leaves overhead*; `leafShade`): the light that falls
  through a canopy overhead. Its crowns are big soft masses, an fbm bent by a coarser one so they lobe and
  branch as crowns do, with open sky between them (`cover` 0.46 shades about 46%). Near their edges the light
  comes through in flecks: wherever the leaves leave a gap the sun throws its own round image on the ground, as
  a pinhole camera does. These are a tile of soft round discs in two sizes (`createDapple` in `grain.js`), read twice so
  its repeat can't be seen and stretched along the sun's azimuth by 1/sin(elevation), capped at 3. One sum
  decides what is lit, how open the canopy is there plus the flecks (`flecks`), so where the leaves thin the
  flecks grow, overlap and run together into pools, and in a crown's thick heart only the brightest are left. The
  leaves stir (`flutter`). The whole pattern shifts by the sun's direction times the canopy `height`, so the
  shade slides across the meadow as the hours pass and leans long in the evening. The Marsh and the Stream
  stand under the same trees.
- **Shadows in the grass.** The light field holds the shadow cast on the ground. A point h m up a
  blade meets the canopy (or a cloud, a tree, a dune crest) along the sun from a ground point
  h / tan(elevation) nearer the sun, so every blade, seed stalk, clover leaf and head reads the light at
  its own height (`lightAt` in the shaders), not its root's. A blade reads it nearly once, partway up, so at
  a shadow's edge whole strokes stand in the light among others in the shade: the edge is brushed through the
  sward instead of lying on it like a decal. The ground under the blades takes the canopy's light at 0.3 m.
- **Cloud shadows** (*mode clouds*, the earlier look): cumulus footprints, each a core plus a ring of round
  lobes, so the outline scallops.
  - They drift gently with the wind and their lobes breathe slightly.
  - About a third of the plot is shaded at any moment; `scripts/cover.mjs` measures this.
  - They are high clouds, so the shade is light and the edge is a wide penumbra rather than a line. `density 0.6` lets 40% of the sun through, and `soft 0.8 m` sets the fade. Raise density and lower soft to get crisp, blade-fringed shadows back.
  - Inside a shadow only the sky's light and the sun's share that gets through are left.
  - They drift on their own clock: real time plus *drift per hour of day* (90 s) for every hour the day moves, played or dragged. So they race by when the day runs (4× at 2 h/min) and move along when the slider is dragged; gusts stay on real time.
- **Godrays** are sporadic, subtle beams of hazy light slanting down along the sun onto the light grass.
  - Each of `count` beams runs its own cycle (`period` ±20%). At the start of a cycle it lands on a spot whose
    grass looks light whenever the sun is on it (from `step`, 5, sevenths of the way to white), in sun now,
    within `spread` of the focus, away from the other beams and from the camera. The spots come from a 64²
    probe of how light the sward looks, read back only when a beam lands.
  - It eases in, holds with a slow flicker (thin cloud passing) and eases out over the first `life` of
    the cycle; the defaults keep 0–2 in view. A cloud drifting over its spot fades it.
  - A beam is a bundle of finer shafts: brightness varies across it, never along it (`streaks`).
  - The haze is integrated along each camera ray through every beam's Gaussian profile in closed form (an
    erf), in the air's pass (*Light in the air*), as far as whatever stands in front, so blades cut it. It eases in just
    above the grass, thins out by `height` (3 m keeps the shaft near its landing spot), fades within a few
    metres of the camera, and leans toward the light's colour, never past it (at most 45%).
  - Where a beam lands, sunlit grass gets that much more sun (`ground`).
  - Cost: about 1 ms with all six beams on (4070, 3186×1842).
- **Light in the air** (`air`, *Light in the air*; `airFrag` in `shaders.js`). A thin haze lies over the
  land and shows the light. Each view ray takes 12 steps through it, at a quarter of the frame's resolution,
  and asks the light field at each whether the sun reaches the air there, so the pools of sun on the ground rise
  off it as soft shafts and the air in the shade between them stays dim. The haze adds light and hides some of
  what is behind it, both as amounts of light, before the film.
  - Thin haze over shade is a misty green, the light that has come through leaves and off them; thick haze
    toward the sun is its own gold. (A thin gold haze over teal shade had turned it brown.)
  - It glows most looking toward the sun (*toward*), and breaks into broad soft beams that fan out from it,
    each brightening and fading on its own (*beams*); no beams where nothing breaks the light, as on the
    Dunes. A low sun lays a soft veil over the lens that looks toward it (*low sun over the lens*).
  - It gathers past the point the camera looks at, so what you play on stays crisp and the distance dissolves
    into gold. It thins out over `height` (2.2 m) and drifts with the wind in uneven *banks*.
  - Each hour sets how much of it there is (`haze` in the keys): most at first light, and more under the
    Meadow's trees than on the open snow and sand. A dust haze or a snowfall thickens it and lights it evenly.
- **Time of day** (`tod`, `src/daylight.js`). The sun rises at 6:00 in the east, peaks at 12:30 and
  sets at 19:00 in the west; at 12:00 it stands exactly at *sun azimuth / elevation*, and 10:00-15:00 is
  the tuned light unchanged (`light.sun`, `light.sky`). Away from midday each part of the day has a key with its
  own two lights (*The light*, above), blended from one to the next. Nothing on the ground changes colour, only
  what falls on it. *Sun : sky* is how many times as strong as the sky's light the sun's is, so how deep and crisp
  the shadows are:

  | hour | key | the sun's (the moon's) light | the shade under it | sun : sky | godrays |
  |---|---|---|---|---|---|
  | 20:36-4:30 | night | a clear blue-green | deep blue-teal | 10 : 1 | faint moonbeams |
  | 5:30 | first light | pale peach | soft and open, misty blue-green | 4 : 1 | faint |
  | 6:42 | morning gold | gold | deep teal | 17 : 1 | most (morning haze) |
  | 10:00-15:00 | midday | a warm cream-gold | deep teal | 16 : 1 | as tuned |
  | 17:30 | evening gold | deeper gold | deep teal | 18 : 1 | strong, amber |
  | 18:30 | sunset | amber | teal, a little bluer | 15 : 1 | peach, lighter |
  | 18:57 | afterglow | faint rose-gold: the sun is down, its light still in the sky | soft blue-teal | 6 : 1 | faint, peach |
  | 19:24 | blue hour | hardly any | blue-green, nearly everywhere the same | 2 : 1 | faint |

  Midday leans toward the golden hours already, so the whole day belongs together. Night is painted as moonlight,
  not as darkness: crisp moon shadows over a field that still holds its colour.

  Each key also sets the hour's **air** (`keyAt` blends it with the light): the far distance's colour, the mist
  (denser, and starting nearer, at dawn and dusk), how much of the sun's or the moon's light the air holds (*Light
  in the air*) and how far that light comes from one side (`shade`), how many fireflies are out, and how much the
  snow and sand glint. `__paint.keys` holds the tables, for trying values in the running page.

  Below the horizon the light turns, through the blue hour, to a moon high on the other side. The godray haze
  fades out by a height, and a low sun puts that height far along the beam, so beams are capped at their midday
  length rather than stretching across the field.
  far along the beam, so beams are capped at their midday length rather than stretching across the field.
- **Wildflowers** (`flowers`, off by default: *Wildflowers → share* 0.42 brings ref5's meadow back): instanced stems with a camera-facing head, the petals drawn in the
  fragment shader, with alpha to coverage. The kinds are daisy (white, 13 notched petals, gold eye, 45%),
  forget-me-not (blue, 22%), poppy (orange cup with a dark eye, 15%), buttercup (gold, 10%) and campion
  (pink, notched, 8%).
  - They grow in drifts from the terrain's noise, with a third as strays (`share`, `patchy`).
  - They bloom late in their plant's growth: they open from 55% of the grow time to 90%.
  - The mower cuts them, sowing replaces them, and clover crowds them out.
  - Petal colours are LUT rows that hold their own hue (`hold()` in `species.js`) and take only the
    ramp's lightness, so a poppy stays orange in shade and greys with moonlight.
- **Finish** (`grade`, *Finish (glow, colour)*; `finish` in `shaders.js`): the same film at every hour and on
  every map, so only the light on the land changes. In order:
  - *glow*: what is brighter than a leaf in the hour's full sun (× `threshold`) spills over its edges, as in a
    lens with a mist filter on it. It is blurred in three widths, at a quarter, an eighth and a sixteenth of the
    resolution, and added as light, so it warms the shade beside bright leaves and leaves the light itself alone.
  - *the corners* fall off a little, as a lens's do (`corners`, 0.12).
  - *the film's curve* (`film`; `exposure`): dark things keep their colour and the brightest lights roll off
    into cream instead of clipping.
  - a touch more *colour* (`saturation`, 1.1) and *contrast* (`contrast`, 0.2, a gentle S-curve), and a fine
    *grain*, strongest in the middle tones, as film's is.
- **Fireflies** (`fireflies`, *Fireflies*; dusk to dawn): 230 small lamps wander about their own spots within 12 m
  of the focus, 0.3-1.3 m over the grass or the water, each on its own slow beat (a breath of light, then a
  rest). Two in three are a warm gold, the rest a yellow-green.
  - Each is a small bright core in a halo that falls off with the square of the distance, so it has no edge, and
    it throws a soft pool of light on the leaves and the sand under it (`flyLight`, drawn into a 128² window that
    goes with them). The water mirrors them. They are drawn before the blur, so out-of-focus ones open into soft
    discs.
  - They come out through the blue hour, all are out by 20:36, and the last ones go after first light. They fly on
    the Meadow, the Marsh and the Stream, and a few by the Dunes' oasis: fewer in a drizzle or a dust haze, and none in
    steady rain, in a sandstorm or over snow.
- **Foreground.** The nearest few metres stand a little darker, as a painter sets a foreground (`nearShade`).
  - a painter's darker foreground.
- **Wind** bakes the gust and cloud field each frame (512² pass). It bends blades and brightens
  sunlit tips; motion is continuous. The gusts are broad and slow (*Wind*, `gustScale` and `gustSpeed`), so
  they roll over the mounds like a swell.

## The game camera, the endless field and the blur
- **Camera.** Perspective, 35° field of view, 32° down (panel *tilt°*), 9 m from a fixed focus point
  on the ground (zoom 5–13 m). Right-drag (one screen height = 300°) and A / D turn, the wheel zooms,
  all easing in.
- **Cursor bend** (`push`). A 24 m window at 6.25 cm around the focus holds a damped spring per texel:
  how far the grass there is bent, and how fast that is changing. Under the cursor the spring's rest
  point is the parted shape (out from the centre, peaking at a third of the radius, plus a sweep along
  the cursor's motion that grows with its speed) and it is stiff (*give way*), so the grass parts at
  once; once the cursor passes it is soft and lightly underdamped (*spring back*, *damping*), so the
  grass is upright again in about 0.6 s, swings gently past by under a tenth and has settled by 1.5 s. The
  cursor is swept along its path since the last frame, so a fast flick parts everything it crossed.
  Each blade gives a little more or less and lags or leads a touch (*per-blade variety*). Past a lean
  of about 0.6 a blade arcs over, keeping its length, instead of stretching sideways.
- **Clippings** (`clip`, `src/clippings.js`). Each pass of the mower checks a 12.5 cm grid of
  regrow times kept beside the mow texture, and every cell it cuts throws its clippings from that very
  cell, in proportion to how much grass stood there, so nothing flies off grass that was already cut.
  - *Blade tops* are what the cut takes off: each starts where a blade top was, as tall as the part
    above the cut, a leaf that runs to a point, with the blade's tone from the cut to the tip (a little less
    of its darker lower part, which reads as dark chunks in the air), standing and facing the camera as blades
    do. It hangs there for a few hundredths of a second, then is tossed up and back along the stroke,
    tips over the way it is thrown and falls. So the grass looks sliced rather than vanishing.
    70 per m² of full-height grass (a quarter of the blades).
  - *Flecks* are small chopped bits flung higher, tumbling fast, a touch lighter (fresh cut).
  - Each takes the light at its own height, by how its face lies to the sun.
  - All drift with the wind, land on the stubble, turn to lie flat, and shrink away after *lie for (s)*.
  - One instanced quad each, up to 8000, simulated on the CPU: a normal stroke keeps a few hundred
    in flight (well under 0.5 ms); the full 8000 in the air at once costs 2.5 ms, lying 0.4 ms. No
    measurable GPU cost.
- **Depth of field** (`dof`, game camera only unless *blur the low camera too*). Blur follows a lens: `(d − F) / d` against the focus distance F, so the
  foreground blurs fast and the distance approaches a maximum. It is gentle, so the strokes stay crisp: a band
  of ±0.4 stays fully sharp (most of the screen) and only the far end softens. A
  half-resolution scatter-as-gather disc blur (64 taps, reading the scene's depth texture) lets blurred
  foreground spread over sharp grass behind it, and never haloes sharp grass with blurred background. *show blur map* tints near blur blue and far blur orange.
- **Side blur.** The left and right also soften: from 50% of the way out (*side blur starts*) to 0.15
  at the edges (*side blur at the edge*). The side blur tapers to 30% of that toward the bottom
  (*side blur kept at the bottom*), where the foreground is already blurred, and it doesn't stack
  with the lens blur (the larger wins), so the bottom corners stay no softer than the bottom middle.
  It costs nothing measurable.
- **Bounded map.** The focus stays at the origin, so the ground ends where the camera's widest view
  does: the top corners of the screen at the farthest zoom, on a 16:9 or wider screen, plus 25% for
  terrain dips and the edge fade (about 37 m at the default tilt). It saves nothing per frame. The
  distant ground and far blades were already almost free; the cost is the near blades the close
  camera shows large, and 290 broad ones to a m² cover it for less than the 650 fine ones before them did
  (*Where it stands*).
- **Field windows.** Every field texture is a window that follows the focus and recentres in whole
  texels, so nothing shifts when it moves: terrain 160 m, paint 96 m, the snow's and the sand's
  relief (or the sward's mounds) 56 m, gusts and light 80 m (every frame), and mowing and hand paint 48 m. Edits are carried along when the edit window recentres;
  ones more than ~24 m behind are dropped. The terrain height is an integer-hash noise computed the
  same way in JS and GLSL, so picking lands exactly on the drawn ground.
- **Level of detail** (`lod`). All of it fades blade by blade, and all of it sits inside the blur.
  - Near blades: 290/m², on a 21 m tile that wraps around the focus. They fill a squared ellipse
    sized from the camera each frame, from the screen's bottom edge out to where blur reaches 0.5.
    When the tile caps it, the foreground stays covered and the far end comes in sooner. Across, it
    stops where the side blur reaches the same amount.
  - Past the focus, near blades thin by (F / d)² and the survivors widen, down to 30% kept.
  - Far blades: 110/m², 1.5× wider, 3 rows, on a 36 m tile, in a ring beyond the near zone.
  - Past that, the ground takes on the light of the blades' tops, fading into haze at 64 m.
  - Turning 144° while zooming 6–12 m shows no pops: no frame changes more than its neighbours do.

## Species

The game's eighteen species come in as data on six shared growth forms (`src/species.js`; the plan,
research and per-species table are in the *Grass species in the paint style* doc). So far two forms
are built: **tuft**, carrying seven species (Wild, Fescue, Ryegrass, Moonfescue, Snowbend,
Stormgrass, Ashgrass), and **runner**, carrying Clover. Today's grass *is* Fescue: everything else is defined against it, and the
default field renders as before (`scripts/ident.mjs`: under 100 of 2 million pixels move, by at
most 5/255, from shader rounding at blade edges; no 16×16 block changes).

- **Where they grow.** A species field over the edit window (512², 9.4 cm) holds, per texel, the
  species that stood there, the one sown, and when. Unsown ground grows the panel's *whole field*
  species. The sow brush sows every texel near its centre and fewer toward its rim, so a sowing
  blends into its neighbours.
- **Cut, then grow.** The sow brush cuts what grows under it the moment it passes, as the mower
  does, with clippings in the old grass's colour. Cells already growing the sown species are left
  alone. The stubble holds for 0.3 s and then sinks into the ground over 0.8 s. At 1.1 s every plant in
  the sowing starts from seed at once, each up to *sprout jitter (s)* (0.6 s) apart. Neighbours tend
  to sprout together (a hash of where each stands mixed with low-frequency noise). The bare ground
  keeps the old grass's colour and turns to the new species' over the first 40% of its grow time.
  A sowing's ragged rim (fewer plants toward the edge) stays.
- **Growth, not scaling.** A tuft grows leaf by leaf, as grass does (the Zadoks / BBCH stages): a
  pale spike, then the main shoot's leaves one at a time, each lengthening out of its sheath
  (10–45% of the grow time), then the tillers around it (45–75%) as the clump fans out from
  upright. Left to grow, a share of clumps sends up a **seed stalk** (75–100%): the stem rises with
  the head inside it, the head pushes out, then ripens from green to its own colour and nods.
  Heads come in four kinds, each painted on its card as a soft feather (`stalkFrag`), a few broad strokes in
  two ranks up a thin axis: a spike's plump grains, an open panicle's drops out on fine branches, a foxtail's
  close fur, a plume's long silky strokes. Their edges are antialiased into covered samples (alpha to
  coverage), so a far head thins out instead of sparkling. Fescue sends up none by default (*Fescue seed
  stalks*), nor does the dune grass that grows wild on the Dunes, so the default fields are grass alone.
- **Grow times** map the game's 25–380 s onto 10–40 s on a log scale, keeping its order: Wild 10 s,
  Fescue 14 s, Ryegrass 22 s, Moonfescue 23 s, Snowbend 26 s, Stormgrass 37 s, Ashgrass 40 s
  (*grow speed ×* scales them all). A mown plant regrows from the stubble over 90% of its grow
  time (Fescue 12.6 s; it was a flat 60 s before species), and its seed stalks only come back once
  it has grown that far again. The mower cuts at one height whatever grows there.
- **Clover** (runner). White clover creeps over the ground on stolons and puts up a leaf at each node,
  so a clover plant grows no blades: it is three trefoil leaves, one at its centre and one out along
  each of two runners (`trefoilVert`, `buildTrefoils`). A leaf comes up folded, its three leaflets
  pressed upward together on a short stalk, then the stalk lengthens and the leaflets open out
  nearly flat (centre leaf 4–30% of the 16 s grow time, the runners' 30–55% and 50–75%, so the plant
  visibly spreads). Each leaflet is a broad round egg shape, big end out, that wears white clover's pale
  chevron as one soft brushed band (`cloverFrag`). A leaf lies nearly flat in the
  world, tipped its own way by 10–26° and about 10° toward the sun (clover's leaflets follow the
  light, and the species plan tilts them toward the light so the low camera sees their faces). Its
  set is fixed in the world, so leaves don't turn or re-tilt as the camera turns. Only about 45% of
  plants put up leaves, larger ones, so gaps show between them and each leaf reads as three.
  Leaves are lit like blades: each takes its colour from the painted field and much of its light as the mound
  where it stands does, so the field's gradients and shadows run on across a patch, then each leaflet by its
  own lie to the sun, the low leaves a little deeper than the high ones.
  One plant in fifty flowers (75–100%), so heads are sparse accents, like the flower dots in
  reference 1: a thin stem from the plant's centre and a small head, drawn with the leaves rather
  than as a seed stalk. A white clover head is painted as a soft ball: its outline, seven round
  scallops in the head's shade (a cool pale green), and the light over most of it toward the sun, so the
  shade is a crescent on the far side; the rings of its florets only just show. Its light is a soft warm cream,
  never paper white, so a head sits in the field's tones rather than standing out from them. In a cloud's
  shadow the light dab sinks toward the shade. A head looks the same from every side, so it faces the eye and hangs with
  gravity, but its light follows the sun. A bud swells and turns from green to cream, filling out from
  the bottom up; as it ripens its lowest scallops droop and blush dusty rose-tan (the 'clover aged'
  accent), from the bottom of the head up, each head its own way along (about one in eight still
  fresh, the rest up to half spent). The mower
  takes the leaves standing above its height and the flowers; the runners lie under it, so clover
  regrows from 45% of the way (8.8 s): the cut leaves come back folded and open again, then the buds.
  Cut clover throws small leaf bits rather than blade tops. Leaves are the grass's own colours a
  touch cooler (9° / ×1.06 / −0.03: a fresh, deeper green); a patch is set apart by
  its shape, not by a darker colour, since dark only comes from shade. The ground under clover
  is lit more as its leaves' tops are than as the foot of a tall sward (what shows is its lower leaves, not deep
  roots). In the far ring (in the blur) low blades in
  clover's colour stand in for its leaves.
- **Shape** (per species, against Fescue): height, blade width, how far the blades follow the clump's
  fan and the comb (Ryegrass stands combed upright), droop (Wild and Snowbend lie over), height
  spread and tufting (Wild's patchiness), taper, root darkening (Ashgrass), sheen (Ryegrass ×1.3)
  and how hard gusts move it (Stormgrass ×1.6).
- **Colour.** Never far from the grass's: each species' colours, root to tip, are the grass's (`palette`)
  turned in OKLab, and the hour's light falls on them as on everything else. The game's shifts, taken at face value, turned
  whole patches yellow, cyan or white; a species keeps their direction at a fraction of their size
  (hue ×0.35 up to 25°, lightness halfway, chroma ¾ of the way down but only halfway up), so all
  stay one green family. Ashgrass keeps its full shift: its dusky violet is its trick. Heads and
  withering use accent ramps turned further (straw, pale straw, foxtail, ash plume, clover white, clover aged). All rows sit in
  two textures with a row each for the grass (row 0), every species and every accent: things' own colours (`uAlb`),
  which the light falls on, and what they look like from the hour's deepest shade to its full sun (`uLut`,
  `litRamp`), rebuilt with the day, for what reads a single number for its light (flower petals and lily pads,
  snowflakes and blown sand, a swatch in the HUD). Fescue's row is an exact copy of row 0.
- **HUD.** A swatch per species you can sow, in its colour as the light has it now. Picking one turns
  sowing on; **Sow** toggles it, or hold `S`.
- **Cost.** Nothing measurable for the tufts: 7.2 ms a frame default, 6.5 ms with the near field
  sown Wild (the most seed stalks), 6.85 ms with the whole field Ashgrass (RTX 4070 laptop,
  2709×1842). Seed stalks are one card per clump (18k, near tile only, and none past the clumps that
  could carry one); plants that are not there yet collapse in the vertex shader. Clover's trefoils
  would cost ~1.6 ms of vertex work drawn over the whole near tile (107k leaves) even where none
  grows, so only the clumps under a clover sowing are drawn: every cell sown with a runner (plus a
  margin for the sowing's soft rim) is kept until Clear, and the near tile's clumps there are
  copied into the drawn instances. At 3042×1842: 7.8 ms default (unchanged), 8.0 ms with a 1.5 m
  clover patch (3.4k leaves), 7.35 ms with the whole field clover. With today's leaves and floret
  heads, at 2709×1842: 7.0–7.3 ms default, 7.1 ms with a 1.5 m clover patch, 8.2 ms with the whole
  field clover.

## Smooth turning

- **The cursor while the view moves.** Turning or zooming slides the ground under a still cursor.
  Each frame the cursor's spot is found again from where it sits on screen, so the brush ring stays
  under it and a held mow or sow keeps working through a turn. Its push on the grass lifts while the
  view moves (quickly, ~0.07 s) and settles back once it stops (~0.3 s): before, the ground sweeping
  past read as a very fast flick and dragged a parting wave across the field, and with A / D the
  parted hollow stayed where it was in the world and slid away from the cursor.
- **Frame pacing** (*frame pacing* in View: auto, every refresh, 60, 30). On a 240 Hz laptop screen
  with ~8 ms frames, frames landed 2 or 3 refreshes apart at random (8 / 12 / 17 ms), and anything
  moving juddered. In auto, after 2 s of watching, if more than 10% of frames run late it draws on
  every second refresh, then every third if that still isn't enough, so frames come evenly spaced:
  here a steady 120 fps (342 of 352 frames 8.3 ms apart while turning). The HUD says *even pacing*
  when it is on. A 60 Hz screen is left alone. A resize or a new render scale starts it over.
- Checked with `scripts/poptest.mjs` (time frozen, the camera turned 0.01° a step): nothing in the
  grass jumps as the view turns. The default field changes 0–2 pixels a step; sown patches only
  their high-contrast edges by a fraction of a pixel.

## The Snowfield (a second map)
**Map** (`M`) switches between the summer Meadow and the winter Snowfield. `?map=snow` in the URL
opens straight into the Snowfield. The Snowfield is always winter and its own stretch of country:
the terrain and painted-mass noise is read from another place, so it has different hills. Switching
starts the field afresh, with no mowing or sowing carried over.

The Meadow is unchanged. Every snow path is gated on uniforms that are 0 there. The identity check
against the old field shows 0 pixels changed, and so does a Meadow → Snowfield → Meadow round trip.

**Weather.** The **Weather** list (or `W`) picks one of four conditions. The wind and the snow in
the air follow within about a second (faster still as a storm dies down), the light within about
two. Each flake keeps its part (falling or skimming) and thins out or gathers on its own, and they
move by how far the wind has carried them, so a change slows them down instead of scrambling them.
The snow's depth settles to what that weather leaves within about 10 s, deepening or thinning:

| Weather | Cover it leaves | Look |
|---|---|---|
| Clear and still | patchy (0.58): snow lies in the drifts (49 cm) and the tussocks stand well clear of it, with a few short sprigs between; the land's own bumps show through | crisp sun, full tree and mountain shadows, godrays, light wind |
| Light flurries | a blanket (55 cm) with many tufts standing through (0.8) | sun still out, a few flakes |
| Steady snowfall | full blanket (60 cm, *depth in snowfall*); fewer, shorter tufts (1) | overcast: the light flattens, shadows fade, the snow goes a soft blue-grey, steady flakes |
| Heavy snow / blizzard | deep (70 cm, 1.35): no tufts, only a few tips stand through, and the land smooths under it | strong wind, driven flakes drawn as dashes, the distance whitens |

The depths and looks are in `WEATHER` (daylight.js), and *Snowfield → cover changes ×* speeds the
settling up or down.

**Colour.** Cream and gold light on a soft blue shade with a breath of violet in it. The snow has one colour of its
own (*snow colour*, nearly white) and is lit pixel by pixel by the Snowfield's own two lights (`WINTER` in
daylight.js, a key at every hour). Snow sends back nearly all the light it gets, so both lights are weaker here than
over grass, as a camera would expose for it, and the sky counts for more beside the sun: the shade stays light and
open. The sunlit drifts throw a little of their light back into it (`bounce`), and the sun reaches some way round
each of them (`wrap`).
- **Midday:** cream light (never paper white) over a soft blue shade. The straw is honey: a soft caramel in its
  shade, pale gold where the sun reaches it.
- **Morning and evening:** cream-gold, then gold light, and long blue shadows.
- **Sunset and afterglow:** amber, then peach, over the most violet shade of the day, where the last of the sun and
  the sky meet.
- **Night and blue hour:** pale moonlit snow over a deep blue shade.
- **Night and blue hour:** the same structure moved toward blue: deep blue shade under pale moonlit snow.
- **Glints:** the snow's crystals are tiny mirrors, so the few turned just so flash the sun or the moon
  at the eye. One facet per cell at most; the cells are about four pixels across (never under 3 cm), on
  power-of-two sizes blended into each other, so a glint stays a pixel or so wide at any distance and
  changes as the view turns. Strongest at night and in the clear midday sun; the sand glints too, faintly.

The grass is straw, with no clover flowers in winter. The sun stands lower (*winter sun height*),
which lengthens every shadow.

**How the cover lies.**
- **Burial:** the blades sink into the snow, drifts first and hollows last. A blade wholly under the
  snow isn't drawn, so the Snowfield costs less than the Meadow.
- **Tufts:** single plants and loose clusters in the hollows stand through (*tufts standing
  through*), as straw sprigs dot the snow in the first reference. The heavier the weather, the fewer
  stand through and the lower they stand; a blizzard leaves only a few tips. They are tussocks, soft mounds
  of long leaves a third taller than the Meadow's sward (*tussock height*), and between them the grass lies
  pressed under the snow but for a short sprig here and there. What you sow comes up through thin snow
  anywhere.
- **Depth shows:** the deeper it lies, the more it smooths the land's own bumps and the more its
  drifts swell. The surface follows the snow's depth, so tufts sit in shallow dips and the drifts
  round over. Where it lies only a few centimetres deep (the tufts' hollows, in clear weather) the
  straw shows through. A mown trench is as deep as a share of the snow there (see *Mowing in snow*).
- **Snow line:** the blades blend into the snow's tone where they meet it, and frost lightens their
  tips (more while it snows).
- **Held by the snow:** a blade, stalk or leaf bends from where it comes out of the snow, not from
  its buried root, and it sways less in the wind and under the cursor the more of it is buried
  (*snow holds the grass*, 0.6: half buried, it keeps 70% of its lean, over half its length).

How light the snow is is how much sun falls on it: the slope of the drifts (long ones across the wind, a tail
of snow in the lee of each tussock, a hollow blown round its foot) turns it toward the light or away, so a low
sun picks out every rise in gold and leaves every hollow blue. A shadow on snow has the sky's light alone, so it
is blue, and never dark. The shape of the drifts is baked beside the paint map
(`coverBakeFrag`).

**Shadows of what's off the field.** There's no foliage. Instead, the cloud-shadow bake also casts:
- **A forest:** a seeded ring of 48 pines and birches 40–56 m out, as soft trunk stripes, tiered
  pine cones and lacy birch crowns.
- **A mountain skyline:** peaks to the south-west and south-east, low enough to stay under the winter sun
  from soon after it rises until it sets. So the snow lies in its light all day (56-93% of the ground
  round the focus between 7:00 and 17:00), and what falls across it is the forest's shade.
- **Thin clouds:** a few, with no edge to their shade; a cumulus's round lobes would show on smooth snow.

The shadow lengths follow the sun: crown shadows near the centre at midday, long trunk shadows
streaking across at low sun. They fade under cloud.

**Snowfall.** The snow moves the way the Dunes' sand does. Flakes are small instanced dashes, each
drawn along its flight. Most are borne along by the wind, drifting down slowly and swirling as they
go. The rest is snow the wind lifts off the surface, skimming low in long hops. Some always skims,
even when it's clear; a blizzard drives far more of both, faster. They are lit near the top of the
snow's ramp and fogged to the sky. Those near the lens thin out, so the blur doesn't blow them up
into discs.

**Mowing in snow.** A stroke clears a path: thin snow over straw stubble, with a spray of snow
thrown up alongside the clippings (fewer grass tops fly, since only the tufts stand above the snow).
The spray flies as small lumps that sink into the snow as they land.

The path is a real trench, 40% as deep as the snow lying there (*mown trench*): about 20 cm in a
drift on a clear day, 24 cm in steady snowfall and 28 cm in a blizzard, shallower in the hollows. The ground is
drawn at the snow's surface, so where a path is open each of its pixels follows the view ray down to
the trench's floor or far wall, draws that point, and writes its depth. The stubble stands on the
floor, the far wall hides what is behind it, and the clippings come to rest on the floor or on the
snow. The wall facing the sun catches the light and the other falls into shade. The edge is read
through a soft filter over the mow field, so it curves smoothly instead of following its 4.7 cm
texels.

The snow is cleared exactly where the grass is cut, blade by blade, so no uncut grass stands bare
along a stroke's edge. What was cut regrows only as the snow fills back over it, so an open path
keeps its stubble. The trench work runs only while a path is open, and only on pixels near one:
the ground then switches to a material that writes its own depth, and back once the snow has filled
the path in. In the game view a fresh pair of strokes measured 5.1 ms a frame against 5.0 ms unmown.
The path fills back in on the snowfall's own clock: over about 40 s in steady snowfall (*mown path
fills in*), faster in a blizzard, and hardly at all while it's clear.

**Cost.** In the editor view: Meadow 4.8 ms; Snowfield 3.5–3.8 ms in every weather, because the
buried blades are skipped.

The *Snowfield* folder in the panel holds every setting. For stills: `__paint.setMap('snow')`,
`__paint.weather(key, settle)` (settle jumps straight to that weather's cover and look) and
`__paint.coverTo(c)`.

## The Dunes (a third map)
**Map** (`M`) goes on from the Snowfield to the Dunes; `?map=desert` (or `?map=dunes`) opens straight
into them. Like the Snowfield, they are their own stretch of country and start afresh on each visit.
The Meadow and the Snowfield are unchanged: every sand path is gated on a uniform that is 0 there, and
the identity check shows 0 pixels changed on both.

**The land.** Low dunes in ridges across the wind (the same 25° as the wind), about 9 m apart and
0.4–1.6 m tall. Each rises on a long gentle slope to a sharp brink and drops down a steep slip face.
Their crests snake in two meanders and break into crescents where a ridge runs low, all on a slow
swell. The camera rides over them: it lifts softly to keep 1.2 m above the sand under it. The scale is
set by the close game camera, so a few crest lines cross every view.

**The sand.** The sand has one colour of its own (*sand colour*, a pale honey) and is lit pixel by pixel by the
Dunes' own two lights. Faces turned to the sun go cream and gold; lee faces, hollows and shadows keep only the
sky's light and what the sunlit sand all round throws back at them (`bounce`), so they are dusky and warm, never
black. Broad soft masses and faint streaks along the wind sit over that. **Wind ripples** run
across the wind about 24 cm apart, in patches on the flatter sand, each lit on the side it turns to the sun, so
they stand out most when it is low. They fade out where a pixel grows too big to hold them.
band. They fade out where a pixel grows too big to hold them, and soften when the sun is low.

**The dune grass.** Marram (Stormgrass) grows only in the lowest hollows and at the feet of the low
ridges. It stands in loose patches of bunches with bare sand between, sunk into the sand it grows
through, and thins to nothing on the crests and slopes. The bunches are tussocks a third taller than the
Meadow's sward (*Dunes → tussock height*), their long leaves falling outward all round, a dry grey-green that
runs up into straw, and a lush summer green by the oasis. There are no flowers in the desert, and the wild grass holds up no seed
heads (what you sow does). Sown plants still grow anywhere on the sand. Clover keeps
its meadow height here and on the Snowfield: it spreads over the sand or snow (sunk 2 cm at most)
rather than standing in it as the straw and dune grass do, so it stays in view. The sand holds
the grass as snow does (*sand holds the grass*): it bends from the surface and sways less the deeper
it stands, so in a sandstorm the deep-buried bunches stir far less than the wind alone would drive them.

**The rake.** A left-drag cuts any grass it crosses (clippings fly, with a puff of sand) and presses a
real groove 12 cm deep (*Dunes → raked groove*; 9 cm in calm, settled sand, 15 cm in a sandstorm's
loose drifts), traced into the ground the same way as a mown path
through snow (see *Mowing in snow*). The cut grass stands on the groove's floor, the clippings come to
rest in it, and the puff of sand flies as small lumps that sink into the sand as they land. Its edge
is read through the same soft filter, and the mow field is stamped every 4 cm along a stroke, so the
rim runs smoothly rather than in steps or scallops. Where the wind ripples run up to the rim, its top
edge waves with them. One wall is in light and the other in a soft shade. The wind fills it
back in on the weather's clock: over about 40 s when breezy, about 13 s in a sandstorm, a minute and
a half in a dust haze, and over ten minutes when calm.

**Weather.** The **Weather** list (or `W`) picks one of four conditions. The wind and the flying
sand follow within about a second (faster still as a storm dies down), the light within about two:

| Weather | Look |
|---|---|
| Calm and clear | crisp shadows, still air; a faint heat shimmer in the distance when the sun is high |
| Breezy, sand drifting (the default) | low sand streams slide over the windward slopes, grains hop along the sand, the grass sways harder |
| Dust haze | the light flattens and the shadows soften; the distance fills with the hour's warm dust colour |
| Sandstorm | flat light, strong wind, flying sand and high dust, and the distance vanishes into ochre dust |

The wind also heaps loose sand over the dune grass, and its depth settles within about 10 s. In calm,
settled sand the bunches stand tallest (sunk 7 cm). Breezy sinks them to 22 cm, a dust haze sits
between, and a sandstorm drifts over them to 37 cm, so only the tallest leaves show.

The conditions are in `DUST` (daylight.js). The haze colour is each hour's `dust`: ochre by day,
terracotta at sunset, dusky teal at night.

**Shadows of what's off the field.** The desert sky is clear, so there are no cloud shadows, tree
shadows or godrays. The shadow bake casts three things instead:
- **The dunes' own shadows:** a short march over the height field toward the sun, so slip faces and
  hollows fill with shade as the sun drops, and soften with the distance they fall.
- **A mesa:** a long flat-topped cliff 26 m tall, 42 m off toward the noon sun's side, its ends
  falling away in talus. Its shadow lies over about half the field in the early morning and is off the
  middle by about 10 am.
- **A range of tall dunes:** about 110 m off all round. Their scalloped shadow edge comes in with the
  low evening sun.

*Dunes → dune / mesa / range shadows* sets each one's depth.

**The shadows of what stands there.** On the sand, as on the snow, each tussock throws its shadow: long
fingers of single leaves in a low sun, softer and fainter toward their tips, closing to one mass at its foot. For every texel of the light field near
the focus `tuftsOver` walks toward the sun over the tussocks (18 steps, as far as the tallest one's shadow
reaches) and keeps how far that point lies under their tops; the cover draws the leaves from it
(`tuftShade`). What the mower has cut throws no shadow, and what you sow throws its own, as tall as it has
grown. Those two reads are made only while something is cut or sown.

**Grains.** Wind-blown sand uses the snowflakes' instancing. Most grains hop in short arcs
(saltation, 0.5–1.7 m long) close over the sand's surface. A share fly high as dust in a haze or
storm. They are drawn in the sand's tones, as short streaks along their path.

**Colour.** Cream to amber light on a dusky rose-brown shade with a breath of violet in it: the sand's own colour under
a blue sky. Real dune shadows lean that way, as the sky is all that lights them, and painters and photographers
often push them on to lavender. The Dunes did so at first, and it read as purple. So the sunlit sand all round throws
enough of its own light into the shade to keep it warm (`bounce`), and only a breath of the sky's is left. The
picture's cool half is the oasis and its grass, teal-green against the gold.
its grass instead, teal-green against the gold.
- Midday bleaches the desert: pale and low in contrast. The midday key keeps its warmth anyway: honey and
  cream over a light rose-brown, and less haze than the other hours, so it reads as sunlit rather than
  washed out.
- The low sun of the golden hours carves the dunes with long shadows and carries the most colour and
  contrast: honey and amber lights against dusky rose. The evening runs redder than the morning.
- Sunset is terracotta, and so is the afterglow after it. Only then does the sky fill everything: a violet
  grey under pale moonlight, with a few fireflies by the oasis.
- Stylised desert scenes keep to a few warm sand tones and soft gradients, which is this style's narrow
  brightness band already.

The keys are `DESERT` in daylight.js, one at every hour of the Meadow's clock. The sand never reaches paper white.

Sources: [colour temperature (Draw Paint Academy)](https://drawpaintacademy.com/a-lesson-on-color-temperature/),
[painting sand dunes (CY Paint)](https://cypaint.com/article/how-to-paint-sand-dunes-and-sea-oats),
[desert dunes, topography and light (BudgetPixel)](https://budgetpixel.com/blog/how-to-compose-desert-dune-landscapes-sand-topography-and-light-shifts),
[desert photography (DesertUSA)](https://www.desertusa.com/photography/photography-3.html),
[desert photography tips (Adorama)](https://www.adorama.com/alc/desert-photography-tips-to-capture-the-magic/),
[a stylised desert scene (80.lv)](https://80.lv/articles/working-on-a-stylized-desert-scene-in-unity/).

**The oasis.** In the lowest hollow within 9 m of the middle lies a pool about 6 m across (*Dunes →
oasis across*; 0 for none). Its outline is no circle (`oasisR`): drawn out along one way, with broad
lobes and bays round it and smaller coves in its shore. On each visit `placeOasis` (main.js) finds that hollow and sets the water 10 cm
under the lowest dune anywhere the game camera can see, so no other hollow fills. `oasisH` (shaders.js,
mirrored in fields.js) then carves a bowl 55 cm deep down to it, its banks rising 35 cm a metre and run
into the dunes with a smooth minimum. The water is the Marsh's (the same pass): clear turquoise over a pale sandy bed, its own ramp row taking
the Marsh's at that hour. The Dunes' weather ruffles and dulls it: the wind roughens it, dust haze and a
sandstorm turn it toward the dust's colour, and flying sand dimples it with rings as rain would.

**Rain, and the oasis filling and drying.** *rain*, the fifth weather on the Dunes, is a rare heavy
desert rain: grey cloud, the wind dropped, the distance greyed toward the hour's rain mist, streaks
(a cool grey a little darker than the sand they fall over) and splashes as on the Marsh, rings on the
water, and all the sand darker while it is wet. The oasis (`stepOasis` in main.js) fills from a dry
hollow in about *Dunes → oasis fills in rain* (20 s) of it and dries again afterwards in about *oasis
dries after* (45 s of clear sun; slower under cloud or dust), its level eased so it starts and stops
softly. As it goes down the sand stays damp and dark below the line it stood at, drying a minute or
two behind it. The grass round it greens within about 15 s of there being water and turns back to its own
drier colour about half a minute after it has gone, and its reeds come up and die back with it. The map opens with it
full, as after a rain. While it is dry and not raining the water pass and its reflection are skipped.
`node scripts/oasisclip.mjs` records the whole cycle (dry, rain, drying) to `.shots/oasis-rain.mp4`, with
shorter fill and dry times (12 s and 16 s); it sets `state.held`, which keeps the page's own loop off the
weather so only `__paint.step()` moves it. It takes about 13 minutes here (about 1.5 frames a second), and
its first second is the camera settling, which can be trimmed.
Grass rings it out to about twice its radius (`oasisVeg`), turning a lush summer green within a metre or
so of the water (its own ramp row: the Meadow's at that hour). Reeds stand at the edge (no stones: there are none
in the dunes), and the sand at the waterline is wet and darker. Seed stalks, trefoils and flowers are no longer drawn under water
on any map with water.

**Cost.** Game camera, same session: Dunes 7.3 ms against the Meadow's 7.8 ms. Most of the sand
buries its blades, which are skipped. Another tab was rendering on the same GPU during the bench, so
both figures run high.

The *Dunes* folder in the panel holds every setting. For stills: `__paint.setMap('desert')`,
`__paint.weather(key, settle)` and `__paint.sand` (the weather's eased state and the groove clock).

## The Marsh (a fourth map)
**Map** (`M`) goes on from the Dunes to the Marsh; `?map=marsh` opens straight into it. It is its own
stretch of country and starts afresh on each visit, like the others. The Meadow, the Snowfield and the
Dunes are unchanged: every water path is gated on a uniform that is 0 there (*Where it stands* below has
the check).

*All four stages*: the land, the water, its level and its reflections (1); the rain: streaks in the
air, splashes, drop rings on the water, wet grass, drops glinting after rain, mist and veils of rain far
off (2); reed beds with cattail heads along the water's edge, and lily pads with water lilies on the
pools (3); the cursor stirring the water, a wake behind a stroke, splash spray and the mower cutting
the reeds (4).

**The land.** Low, nearly flat land with broad hollows (`marshH`: pools about 10-15 m across that run
into each other, gentler rises between them, a little hummocky detail on the banks). The spread is small:
after rain's level and a downpour's are about 6 cm apart here, so a few
centimetres of water are metres of shore. Its stretch of noise was picked by a search over the noise
so the focus stands on a shore with about 40% of the view under water, as the camera can only turn
about that one spot.

**The water level.** The water is a level plane over the land. On arrival the map measures the land's
heights where the game camera's pixels land (`seenPoints` in main.js: a 48 × 27 screen at the usual
zoom, turned through 24 directions, each pixel counting the same) and keeps the level that leaves each
share of them under water. So a weather names a share of what the player sees rather than a height, and
the shares hold on screen: averaged over a full turn the view is 30%, 40%, 50% and 60% water. (It once
measured a 96 m square, most of it beyond the 30 m the game camera can reach, so a downpour flooded
about 80% of the view.)

| Weather | Under water | Look |
|---|---|---|
| After rain | 30%: the pools sit low in their hollows | clear sky, full sun and shadows, godrays, still water that mirrors the banks; drops glinting on the grass; low mist lying over the water |
| Drizzle (the default) | 40% | the sun softens, a little haze; a few short, slow streaks and a ring here and there on the water |
| Steady rain | 50% | overcast: flat light, shadows fade, the water greys toward steel and is ringed all over, the distance mists over |
| Downpour | 60%: the water spreads out over the grass | the light flattens most, dense streaks slant in a strong wind, the water is pocked all over, splashes, the grass darkest, veils of rain far off |

The level eases to the new weather's within about 15 s (*Marsh → water level changes ×*), so pools spread
into the grass and low islands go under. The camera rides the water where it stands over the land. The
weathers are `RAIN` in daylight.js.

**Grass and water.** Nothing grows below the pools' lowest level (after rain's): their beds are bare
silt. Over a band from 6 cm above that level to 3 cm below it the grass thins clump by clump (by each
clump's hash), so the shoreline is ragged and a few clumps stand out into the shallows. Above it the grass
grows as on the Meadow and simply stands in the water when the level rises, so a flooded meadow shows
water between its blades. The mud along the water's edge and under flooded grass is wet and darker. The
grass is the Meadow's own, a touch cooler, richer and deeper (`marshGrass`: 2.5° in OKLab,
chroma ×1.04, lightness ×0.97). Along the water's edge it comes down to the bank blade by blade, shorter and
thinner, instead of ending in a wall.

**The water** (`waterFrag`) is drawn over the finished scene, before the blur. Each pixel's view ray
meets the water plane in closed form; where the scene behind the pixel lies under it, the ray crossed
water first:
- *Through it:* what lies under the water (its pebble bed, the stems of flooded grass) is tinted by
  absorption: the water takes the reds first and the blues last, by how much water the ray went through
  (*water closes over*, 2.4 per metre), so the stones keep their contrast, only tinted and darkened. The
  turquoise light the water scatters gathers over it, and only the deepest middle (25-55 cm) goes to the
  deep teal. The bed is looked up where the surface's tilt bends the ray (refraction), except where that
  would land on something standing over the water.
- *On it:* a planar reflection (`renderReflection` in main.js). Each frame the scene is drawn a second
  time, at half resolution, from the camera's mirror image under the water's surface. That camera's near
  plane is tilted onto the surface (an oblique near plane), so nothing under the water gets in, and what
  floats in the surface (lily pads, clippings) is left out. The grass in it is half the field's blades,
  broader and in fewer rows (`buildMirrorBlades`): bent and smeared by the water it looks the same, and
  costs half as much as drawing the whole field again. The water pass looks it up where its rippled
  reflection carries each ray 1.4 m on (once 2.5 m, which broke thin reeds into wiggling ladders), so the ripples bend it, then smears it down a little. Where it
  meets no land it shows the sky: the haze at the horizon, the sky overhead higher up, soft clouds drifting.
  The land and reeds it mirrors hold stronger than the sky (`uReflK`), and the sun's path shows only
  where nothing stands in its way. This replaced a trace through the screen's own image (34 growing steps,
  then 5 halvings), which could mirror only what was on screen. It broke thin reeds into stepped scraps
  and lost whatever stood below the screen's edge.
- *How much:* a painter's mirror rather than physics. Face-on it is faint (*mirror face-on* 0.16, once
  0.38, whose pale sky washed the clear water milky), so the
  near water shows what is under it, and it grows toward a grazing view (0.92), so the far water is
  mostly sky.
- *Ripples* run downwind, longer across the wind than along it, over a slow swell. **Wind slicks**, broad
  patches drifting downwind, are rougher and catch more sky beside calm patches that mirror darker, so
  the water lies in a few bands as a painter lays it. Ripples fade into the distance, where they would only shimmer.
- *Painted, not photographed* (after the stages, to sit with the painted grass; tuned from the game
  camera): the colour goes by depth (*Through it* above; once in soft bands of jade, sea green and deep
  teal, with the bed's grain mostly lost); over the shallows the mirror gives way so the bed shows, and
  the water tints what it mirrors with its own
  teal (not at the warm hours, where that only muddied it). **Strokes**: bands across the view break the reflections
  sideways and lighten and darken them a little, as horizontal brush strokes, and break the sun's path
  into dashes. They are fixed on the water and drift slowly downwind, so they stay put as the camera
  turns (`strokesAt`). The water holds them in eight directions 22.5° apart and shows the two lying most
  across the view, crossfaded, so they always run across the screen. Once they were laid along the
  camera's own axes, so every turn swung them round the map's middle and the sun's dashes slid over the
  water as white streaks. Their noise is warped and its octaves are turned off its grid, so their edges
  waver rather than step. This costs about 0.16 ms more than one direction. Reflections are smeared down a little (`reflSmear`) rather than mirrored
  crisp. The sun's path is a broad lobe broken
  into short light dashes instead of per-pixel sparkle. The light line at the bank wavers, with a softer
  light band just inside it. Detail finer than a couple of pixels on the water (fine ripples, far rings,
  the strokes themselves) fades out by each pixel's width there (`fw`), so the far water stays calm
  instead of shimmering into a grid.
- *The clear water* (after reference paintings of clear streams and lakes):
  - *A pebble bed* (`pebbleBed` in groundFrag; *pebbles on the bed*): light, sandy olive between round
    stones in two sizes (9 cm and 26 cm cells, one stone to a cell, a little oval), in pale sandstone,
    ochre, rust, slate, olive and umber, lit on their sunward side with a soft shadow on the other, and
    green weed in patches. Fewer stones in some patches than others. Stones too small to see settle to
    their average. It runs out onto a pebbly shore a few centimetres over the pools' lowest level.
  - *Sunlight on the bed* (`caustics`): a network of bright lines where the ripples gather the sun: the
    borders of cells whose points wander on circles, in two layers, strongly warped so the borders bend.
    Strongest in the shallows, gone under rain cloud, at night and as the sun sets.
  - *Ripple light lines* (`rippleLines`): thin light squiggles where ripples catch the sky, contours of a
    drifting warped field, cut into short pieces and gathered in clusters. Round, so the view's own
    foreshortening lays them across it (stretched along the wind they stood up as hooks wherever the wind
    ran across the view). Faint once the sun is low.
  - *Sun sparkle* (`waterSparkle`): small four-pointed stars flashing a moment on sunlit water, mostly along
    the sun's path (where a ripple's face turns the sun to the eye), a few anywhere in the sun.
  - *Broken reflections* (*broken reflections*): where the ripples run, in the slicks most, the strokes
    shift the mirrored reeds and banks up and down in bands and let the sky through between them, so they
    break into dashes across the view; their colour is a little richer.
  - *Stones on the banks* (`stoneVert`, `stoneFrag`, `buildStones`; *stones on the banks*): real ones, a
    candidate every 55 cm over a 36 m tile, in clusters from 18 cm under the pools' lowest level to 14 cm
    over it: a sphere pushed out of round, flat underneath, wide and low, sunk into the ground; mostly
    small, a few boulders. Pale stone, ochre, rust and slate, in the same two lights as the grass (a warm face
    to the sun, a cool one to the sky; in the shade, what the bright water round it throws back), moss on some
    tops, darker where wet. They stand in the reflection. One that lies behind grass takes the
    leaves' shade colour (`vNest`), so none shows between the blades as a white chip.
  - The Marsh opens in *after rain* (once drizzle), whose sun shows all of this; its mist is halved, as
    it hazed the clear water. The `MARSH` palette's water ramp leans turquoise at midday and the golden
    hours. Cost (1422×935, game camera): about 0.2 ms more for the scene (the bed, the stones) and 0.2 ms
    more for the water pass.
- *How deep it stands* is read from the land under it (the terrain texture), not from whatever the pixel
  shows behind the surface: a reed's stem just under the surface read as shore, and every stem wore a pale
  sleeve of the bank's rim and shallow colour. The light line at the bank goes by the *distance* to the
  shore (the depth over the land's slope), so a downpour flooding flat grass a few centimetres deep
  doesn't turn metres of it pale. The cursor's stirred water is damped at 2.5 a second (once 0.8), so its
  rings die out before they fill a pool with a fine, lasting chop.
- Under rain cloud the water greys toward steel. At the golden hours it takes the evening's warm haze and
  reads taupe; that is the palette's (`MARSH` in daylight.js), not the water's mixing.

**The rain** (`RAIN` in daylight.js gives each weather its rain, wetness, glints and mist):
- *Streaks:* up to 4800 drops (*rain streaks*, a downpour's; fewer in lighter rain) fall in a 20 m box
  around the focus, faster in heavier rain (4 m/s for drizzle's small drops, 8.5 in a downpour) and
  slanting downwind. Each is drawn as a thin streak along its flight, as long as it falls in 1/25 s,
  about a pixel and a half wide wherever it is. They are the snowflakes' quads (`flakeVert`, kind 3),
  drawn after the water's pass (`rainFrag`, so a streak over a pool shows the water behind it, not the
  bare bed), see-through, hidden by hand where the scene's depth stands in front. A painter sets a streak
  against what is behind it, so each takes the water's light over the dark water and shade, and a cool
  grey a little darker than the bright grass over it.
- *Splashes:* up to 1200 droplets (*splashes*) hop a few centimetres up where a drop lands, each at a new
  spot every half second or so.
- *Rings on the water* (`dropRings` in waterFrag): in each cell of three offset grids (1.2 m cells) a drop
  lands at its own spot and time, a new spot each time, and a ring runs out from it to about 28 cm and
  fades; how many cells have one goes with the rain (a few in drizzle, nearly all in a downpour). Each
  ring tilts the surface (so it shows in the reflection), its crest catches the light, and where a drop
  has just struck there is a bright dot. They are painted larger than real ones so they read from the game
  camera. Past about 20 m, where they would be under a pixel, the rain roughens the water instead.
- *Wet grass:* the rain deepens the grass's own colours, most toward the root, and makes its leaves shine
  (`uRain.x`), and the mud everywhere darkens a little.
- *Drops glinting* (`dropGlints`): after rain in the sun, small four-pointed stars flash a moment on the
  sunlit grass, each at its own spot and then at another. They are placed on the screen, in cells, so each
  is drawn whole; one shows only where its spot is grass out of cloud shadow.
- *Mist:* low mist lying up to 80 cm over the water, in wisps, by how far the view runs through it: most
  after rain, thinning as the rain gets heavier (the haze takes over).
- *Veils:* in the rain, fine slanting streaks fall in the far distance, lighter, in the haze.

**The plants** (stage 3). Each is drawn only on the Marsh, as a mesh of its own on a tile that wraps
around the focus, like the snow's flakes; the vertex shader places, grows and culls each instance.
- *Reed beds* (`reedVert`, `buildReeds`): a clump every 60 cm or so over a 40 m tile. One stands where
  the land lies from 17 cm under the pools' lowest level (after rain's, so they stand in the shallows) to
  5 cm over it, and where a slow noise has a bed (*reed beds*: how much of that margin they take). Clumps
  thin out toward a bed's edge and come up smaller there. A clump is seven strap leaves arching out, some
  much more than others, 1-2 m tall (*reed height*), and in a share of clumps (*cattail heads*) one or two
  stems with a soft brown head and a fine spike above it. The leaves are broad strokes like the grass's,
  halfway between the common reed's colours (Rainreed's) and the grass's own green, and lit as its blades are;
  they sway in the wind, more in gusts, catch the godrays and darken a little in the rain. The
  heads mix dry straw with the orange petals' rust, a warm cinnamon. The water mirrors them like
  the banks.
- *Lily pads* (`lilyVert`, `lilyFrag`, `buildLilies`; **off for now**: *lily pad colonies* defaults to 0, and 0.5 brings them back): a pad every 50 cm or so over a 36 m tile, where
  the land lies 5 cm or more under the pools' lowest level (water that never dries) and a slow noise has a
  colony (*lily pad colonies*). Each floats just over the water's level, so it rides the level up and down
  with the weather, and turns and drifts a little. A pad (*lily pad radius*, 17 cm, larger and smaller)
  is a disc with its notch cut to the heart, faint veins and a lighter rim. A share of them (*lilies in
  flower*, 20%) carry a water lily: eight outer and six inner pointed petals, cream blushing pink toward
  their tips, round a golden heart. The flowers close in the rain and at night (by the weather's sun and
  the sun's height). The flowers are a second mesh, built only for the pads that may flower.
- Drops glinting on the grass now fade as the sun goes low, so none show after sunset.

**The cursor in the water** (stage 4):
- *Stirring and the wake* (`waveSimFrag`, `fields.stepWave`): a height field over a 24 m window around
  the focus (6.25 cm texels, like the cursor's push), stepped by the wave equation every frame (in steps
  of at most 1/60 s). Each step the cursor's path presses the water down under a soft footprint by how
  fast it moves: moving over the water it leaves a trail of small rings (*cursor stirs the water*);
  dragging (mowing or sowing) presses 2.5× harder under a wider footprint, so a stroke leaves a trough
  with rings running out of it and a V-shaped wake when it outruns the waves (0.6 m/s). A pull back to
  the level makes a disturbance ring out rather than linger, and the waves die down in a few seconds.
  Dry land holds no water, so they turn back off the shore; the window's rim swallows what reaches it.
  The water pass tilts its surface by their slopes (so they bend the reflections) and lights their
  steep faces (*rings and wake show*). Lily pads ride them, and the cursor pushes pads aside as it parts
  the grass.
- *Splash spray:* a stroke through the water throws up drops in the water's light (*splash spray*), more
  where it is deeper (up to 10 cm). They are the mower's clippings (as snow and sand are thrown up on the
  other maps), and are gone as they land on the water. Mowing over the pools' bare beds no longer throws
  up grass clippings, and what is cut on the banks floats on the water where it lands.
- *Cutting the reeds:* the mower cuts a clump down to a stubble of leaves and takes its stems and heads;
  it grows back over 20 s.
- A map change or *clear* calms the water.

**Colour.** The Marsh's grass, reeds and stones stand in the Meadow's two lights (but for a blue hour of its own
before dawn). The water is painted instead: it has its own ramp row (`ROW.water`), and the Marsh a key at every hour
(`MARSH` in daylight.js): a deep blue-teal through sea green up to the sky's own colour, which at golden
hour turns to gold and at sunset to peach. Each key also holds the silt under the shallows, the sky
overhead the water reflects, and the mist rain fills the distance with (grey-blue, warmer at the golden
hours). Painters see rain deepen the land's colours and turn water the colour of steel, and paint rainy
water in inky blues, greys and lavender; the keys follow that.

**Cost.** Game camera, 2839×1842, RTX 4070 laptop, interleaved: the Marsh 9.4-9.5 ms a frame after rain
and 10.0-10.4 ms in drizzle, steady rain and a downpour; the Meadow 8.6-9.5 ms. The water pass is about
paid for by the blades the pools don't draw; the rain costs about half a millisecond to one. The plants
(stage 3), timed alone on the GPU in a downpour from the game camera: 0.34 ms together. Whole-frame times
on this machine wandered too much that day (the Meadow alone 12-15 ms) to show it. The stirred water
(stage 4): its step timed alone on the GPU at about 0.005 ms, up to three a frame, plus four texture reads
per water pixel. The painted water pass: 1.14 ms on the GPU in drizzle from the game camera, against
0.87 ms before it (the reflection's smear takes nine reads instead of six). The planar reflection, at
3186×1842 looking over a pool: the mirrored scene 2.08 ms and the water pass 2.29 ms, against 5.56 ms for
the old traced pass on the same view, so about 1.2 ms less in all.

**Where it stands.** Checked in Chrome in a fixed frame (the clock held, reading the drawing buffer).
Stage 1 against the commit before the Marsh: the Dunes bit-identical in both views and the Meadow's low
view too; the Meadow's game view changed 78 of 5.2 million pixels (at most 22/255) on every load, blade
edges whose MSAA samples flip because the blade shader, with the Marsh's branch in it, compiles a little
differently. Stage 2 against stage 1, with godrays off (a beam's spot is picked by when it starts, so it
varies from load to load): the Meadow and the Dunes bit-identical in both views. The Snowfield's
differences each time fall inside its own noise between two loads of the same code (up to about 135
thousand pixels, from its falling flakes). (`scripts/ident.mjs` timed out on this machine waiting for the page to
go quiet, before and after the change alike, so the same capture was run in the browser.) Stage 3 adds only
new meshes, hidden off the Marsh (checked on the Meadow), and changes the shared shaders only inside the
water pass, which runs only on the Marsh; no pixel comparison was run for it. Stage 4 steps the water
only on the Marsh; off it, the one shared change is a branch in the clippings' shader taken only where
the Marsh's uniform is on, and the clippings now land on `groundY`, which is the land's height there.
The four maps load and switch without errors; no pixel comparison was run for it either. The water's
depth for the blur is the bed's, not the surface's, so a deep pool blurs as if a little farther off.

The *Marsh* folder in the panel holds every setting. For stills: `__paint.setMap('marsh')`,
`__paint.weather(key, settle)` (settle jumps straight to that weather's level and look) and
`__paint.marsh` (the level, the share under water and the weather's eased state); `__paint.reeds` and
`__paint.lilies` are the plants' meshes, `__paint.camera()` the camera in use and
`__paint.fields.waveTex()` the stirred water.

Sources: [rainy surface ripples (deepspacebanana)](https://deepspacebanana.github.io/blog/shader/art/unreal%20engine/Rainy-Surface-Shader-Part-1),
[realtime rain VFX breakdown](https://sahmed19.github.io/realtime-rain-vfx-breakdown/),
[stylised water for Nimue (80.lv)](https://80.lv/articles/how-to-build-stylized-water-shader-design-implementation-for-nimue),
[painting in the rain (Simon Stephens)](https://simonrobinstephensart.pages.dev/blog/painting-in-the-rain-british-weather-watercolour),
[painting in the rain 1587-1890 (Eclectic Light)](https://eclecticlight.co/2020/01/25/painting-in-the-rain-1-1587-1890),
[why bad weather makes great painting (Draw Paint Academy)](https://drawpaintacademy.com/?p=4149).

## The Stream (a fifth map)
**Map** (`M`) goes on from the Marsh to the Stream; `?map=stream` opens straight into it. A creek
1.5-3.3 m wide winds through meadow, passing just by the middle, under the Marsh's weather and with its
water (clear turquoise over pebbles, its light lines, sparkle and reflections; the *Marsh* folder sets
them). The grass is the Meadow's own, and reeds are fewer along its banks.

**The land.** `streamH` (shaders.js, mirrored in fields.js): its course is a sum of three sines in world
x (`streamC`), meandering up to about 50° off its line, its half-width wandering 0.75-1.65 m. The bed is
rounded, 42 cm under the water's line in its middle. The bank rises 28 cm over its first 90 cm, then the
meadow rolls into low hills farther off, never lower than the bank, so the water stands only in the
channel. The level goes by the banks rather than by a share of the land: after rain it is at 0, and it
rises 4 cm a step up to 12 cm in a downpour.

**The current.** It runs toward +x along the course (`streamFlow`): about 0.75 m/s in the middle, faster
in the narrows, slowing toward the banks, and a third faster again in a downpour (*Stream → current ×*).
- *Its surface streams downstream.* The ripples, light lines and the light on the bed are carried along it
  as a flow map: each is read twice, carried for 1.2 s and then started afresh, half a period apart, and
  the two crossfaded, so faster water never shears it apart. The light lines are drawn out along the
  current, and the surface is choppier where it runs fast.
- *Rocks and white water.* One rock in some of the 1.7 m steps along it, off the middle (`streamRock`),
  breaks the surface by 6-20 cm: a low dome running down into the bed. Where the current meets one, a
  pillow of foam rises on its upstream side, and white slashes tear off both its flanks and race away
  behind it, with a V of light ripple lines spreading downstream. A downpour covers the lower rocks, and
  then the water boils over their tops instead (*Stream → white water*, *rocks in the stream*).
- *Foam along the banks* where it runs fast, streaked along the current.
- *Flecks.* Small clusters of foam and the odd leaf float down it, each in its own lane across the stream
  at that lane's speed, turning a little as they go (*Stream → foam and leaves carried*).
- *The cursor's wake is carried off.* The stirred water's step reads each texel from where the current
  brought it from, so rings and wakes drift away downstream.

**Cost.** Game camera, 1422×935, RTX 4070 laptop, timed on the GPU after rain: the scene 4.4 ms and the
water pass 0.67 ms (the Marsh's 0.84 ms on its own view).

**Where it stands.** Checked from the game camera after rain and in a downpour, at midday and sunset, and
the oasis in calm, breezy and sandstorm weather and at sunset (the wet sand at its waterline was not
looked at closely: grass covers most of it). The Marsh looks as it did. No console
errors on any map. No pixel comparison was run against the commit before.

For stills: `__paint.setMap('stream')` and `__paint.weather(key, settle)`; `__paint.rocks` is the
rocks' mesh, `__paint.world.oasis` the Dunes' oasis.

## Art direction: a film's light at every hour
Golden light against a cool shade full of colour: dreamy, and still real, leaning a little toward the golden
hours all day. The light is taken from one painting, an overgrown station on a summer evening: the sun coming low
through the leaves, lime and gold where it falls, deep teal where it doesn't, mist-green between the trees (*The
light*). Others set the rest of the look: an ink-and-watercolour city, anime stations and train carriages with
dappled cream-yellow light, a golden ginkgo glowing against a red wall, a Ghibli gouache study of many greens, a
stylised forest in shafts of light, and two clear streams (caustics on pebbles over teal depth; emerald water
mirroring the sky). What they share, and what the code does with it:
- **Shade carries colour.** No shadow goes grey or black, because none is painted: it is the sky's light on a
  thing's own colour. Under the trees it is a deep teal, among sunlit leaves a warm green, on snow a soft blue and on
  sand a dusky rose-brown, those two with a breath of violet in them.
- **The light is warm and glows.** Sunlit grass is lime to honey at noon and gold in the golden hours. The sun comes
  through the leaves as well as onto them, so backlit grass lights up from within; the glow spills from it into
  the shade beside it, and a low sun lays a soft veil over the lens.
- **The air holds light.** Haze hangs misty green over the shade and glows gold toward the sun, breaks into soft
  beams under the trees, and the distance dissolves into it (*Light in the air*).
- **Never flat, never busy.** Light and shade are far apart, but they fall in big soft shapes, the crowns' and the
  mounds', not each blade's; each patch of grass drifts a little in hue, and the highlights roll off like film
  rather than clipping.
- **Every hour as rich as noon.** First light and blue hour are soft and almost shadowless but
  pastel, never murky; night is a calm blue-green with fireflies, never electric; the water follows
  each hour's sky (teal by day, gold-green at sunset, dark blue at night).
  each hour's sky (teal by day, gold-green at sunset, dark blue at night).

## Research: palettes for the time of day
The look is soft, dreamy and cozy: hues that shift from a teal shade to a yellow-green light, no pure
black, nothing neon. What the sources agree on, and how each point shaped the keys:
- **Tiny Glade** (the camera's model) is described as warm, dynamic lighting with a vibrant pastel
  palette, and lets players set the hour on a 24-hour clock; its developers replaced three hand-tuned
  presets (noon, sunset, midnight) with times of day that all hold together and blend smoothly into
  each other. Hence a continuous clock with blended keys, not three looks.
- **Golden hour** (low sun) is warm light, about 2000-3000 K against roughly 5500 K at midday, and the
  shade facing away from it turns relatively bluish (Gurney). So the warm end moves to gold and amber
  while the cool end stays blue-teal, and the contrast between them is the day's strongest.
- **Blue hour** is cool (9000-12000 K) and nearly shadowless, in blues, teals and violets. So the light left in
  the west is barely twice the sky's, and the shadows all but go.
- **Moonlight** is the sun's white light, yet painters render it bluish or greenish: night vision moves
  to the rods (the Purkinje shift), and the eye's peak sensitivity shifts toward blue, so greens hold
  up while reds and warms sink to near black. So night is desaturated blue-green, low and compressed in
  value, never pure black.
- **Ghibli** backgrounds change colour by time of day, avoid neon and electric greens, and blend grass
  into the ground despite its different shade; general practice is to match the light's colour to the
  sky's. So every key keeps the day's structure (a warm light from one side, a cool sky all round), and the
  distance haze follows each key's sky.
- Between golden hour and blue hour a straight blend goes grey-olive (muddy brown on sand), so two keys sit
  between them: a sunset (amber light, teal shade) and an afterglow (the light still warm, but weak, the shade
  open and blue).

Sources: [Tiny Glade review (indie-hive)](https://indie-hive.com/tiny-glade/),
[Tiny Glade review (Gameluster)](https://gameluster.com/?p=107947),
[Tiny Glade lighting update (80.lv)](https://80.lv/articles/tiny-glade-s-update-with-movable-clutter-multiple-lights-is-here/),
[Gurney, golden hour](https://gurneyjourney.blogspot.com/2008/01/golden-hour.html),
[Gurney, is moonlight blue?](https://gurneyjourney.blogspot.com/2008/01/is-moonlight-blue.html),
[Purkinje effect](https://en.wikipedia.com/wiki/Purkinje_shift),
[golden vs blue hour (PhotographyTalk)](https://www.photographytalk.com/blue-hour-vs-golden-hour-for-landscape-photography),
[blue hour (PetaPixel)](https://petapixel.com/blue-hour/),
[how Miyazaki uses colour (No Film School)](https://nofilmschool.com/2017/07/how-hayao-miyazaki-uses-color-tell-stories),
[Ghibli art style analysis](https://doncorgi.com/blog/studio-ghibli-art-style-analysis/),
[Ghibli-style environment (80.lv)](https://80.lv/articles/working-on-an-environment-in-ghibli-style/),
[daylight colour through the day (TRILUX)](https://trilux.com/en/lighting-practice/indoor-lighting/general-requirements/light-and-non-visual-effects/daylight).

## Tools (`scripts/`, need the dev server running and Chrome installed)

The browser scripts launch Chrome through `scripts/chrome.mjs`, which finds it on macOS, Windows or Linux
(set `CHROME=<path to the executable>` to override) and picks the WebGL backend: Metal on macOS, Direct3D 11 on Windows.

| | |
|---|---|
| `node scripts/shot.mjs <tag> [views]` | stills at 1920×1080 → `.shots/<tag>/` (views: low game ref1 ref2 ref4). `PRESET=file.json` or inline JSON |
| `python3 scripts/match.py .shots/<tag>` | measures renders against the references, at the reference's resolution. Reports hue/sat/value per band, value spread, stroke direction, mottle, **blade noise** (single-blade-scale variation ÷ mass-scale; how much blades read individually), and a 0–1 colour-distribution distance. Writes `compare-<ref>.png` side-by-sides with ramps and value histograms |
| `node scripts/cover.mjs ['{...}']` | fraction of the plot in cloud shadow over time, for any override |
| `python3 scripts/match.py --ramp` | each reference's own 7-step colour ramp |
| `scripts/tune.sh <tag> [preset]` | shot + match in one go |
| `node scripts/fit.mjs [start.json]` | auto-fits the midday light, what the leaves make of it, the grass's own colours and the paint to the references (coordinate descent on the in-page histogram; ~9 s a pass) → `presets/fit.json`. Art-direction choices are not fitted: per-blade jitter and dark clusters are excluded, and streaks are capped at 0.18 |
| `node scripts/clip.mjs <view> <out.mp4> [secs]` | deterministic 30 fps motion clip |
| `node scripts/survey.mjs <tag>` | contact sheets of every map across the day → `.shots/<tag>/<map>.png` (`MAPS`, `HOURS`, `COLS`, `W`/`H`, `T` the animation clock, `GAME`, `WEATHER`, `PRESET`, `PRE`) |
| `node scripts/bench.mjs` | median GPU-synced ms per frame per view (`MAP=snow` / `MAP=desert` on that map) |
| `node scripts/abbench.mjs '<A>' '<B>'` | A/B two settings in one session, interleaved, so machine load hits both alike |
| `node scripts/compiles.mjs [ms]` | every shader program's cold compile time, slowest first, each alone in a fresh Chrome as a first visit pays it (visits the night, clover, the Snowfield with a mown path and the Dunes to meet the later ones); only those over `ms` |
| `node scripts/firstuse.mjs` | the first edits after a cold load, in the page's own frame loop (mow, sowing, hand stroke, shift, dusk, the Snowfield and a mown path there): how long each one's call held the page, the programs it added, the worst frame after it, and the WebGL calls over 30 ms with the page's function that made them (`WAIT` s after load, 20; `CONTROL=1`: no background compile) |
| `node scripts/mowtest.mjs` | real mouse strokes from the near blur through the focus into the far blur; prints tool strength by screen height and width |
| `node scripts/pushtest.mjs`, `inputtest.mjs` | cursor push; checks that right-drag, A / D and the wheel move the camera and left / middle drags don't |
| `node scripts/parts.mjs`, `probe.mjs cases.json` | frame cost with parts hidden / of any named setups |
| `node scripts/ident.mjs save <tag>`, `diff <a> <b>`, `png <tag>` | pixel-exact stills of the default field (read straight from the drawing buffer), and how two differ, per pixel and in 16×16 block averages: proves a change leaves today's look alone (`MAP=snow` / `MAP=desert` on that map) |
| `node scripts/stages.mjs <tag> [species] [times]` | growth contact sheet: sows a patch of each species near the focus, stills at times after sowing → `.shots/stages/<tag>.png` (`DIST`, `HOUR`, `JIT` sprout jitter, `DOF=1`, `RAD` sowing radius, `MOWAT` mows across at that time, `ZOOM=1` the middle at full resolution) |
| `node scripts/poptest.mjs <tag> [deg] [steps]` | pops while turning: time frozen, the camera turned in sub-pixel steps; counts pixels that change a lot per step and marks them (`SOW=1`, `DOF=1`, `CROP=x,y` for a zoomed before/after/difference) |
| `node scripts/turntest.mjs <tag> [deg/frame] [frames]` | flicker while turning at 60 fps (pixels that jump and come back), by screen region, with a heat map; `DRAG=1` turns with a real right-drag (`SOW`, `DOF`, `STILL`, `BOX`, `STRIP`, `PRE`, `JS`) |
| `node scripts/vsold.mjs` | the game view against the previous version (serve `.shots/oldsite` on :5191) |
| `CAM='({yaw: s*18, dist: 9})' node scripts/clip.mjs game out.mp4 8` | clip with a scripted camera move |

Re-run `python3 scripts/match.py --export` if the references or their crop boxes change.

## Where it stands (M4, Chrome, 1920×1080, MSAA)
- **The real light** (two lights on everything, the film finish, light through leaves, the fireflies' pools) costs no
  frames. Quickest ms a frame at 1920×1080, game camera, on the Iris Xe laptop plugged in, the two versions
  taking turns (`before` is the same painted grass under the flat light; noon, and midnight with the fireflies out):

  | | Meadow | Snowfield | Dunes | Marsh | Stream | Meadow, night |
  |---|---|---|---|---|---|---|
  | before | 38 | 41 | 57 | 56 | 74 | 32 |
  | now | 35 | 41 | 48 | 56 | 58 | 29 |

  The Dunes' number is put together from a run without the blowing sand (46) and what the sand costs (1 to 3). The
  shaders compile about as fast as before.
- **The painted grass** is faster to draw than the photo's grass it replaces, on every map: broad strokes
  cover the ground with fewer than half the near blades (127 thousand against 287). Median ms a frame at
  1920×1080, noon, game camera, on the Iris Xe laptop, the two versions taking turns:

  | | Meadow | Snowfield | Dunes | Marsh | Stream |
  |---|---|---|---|---|---|
  | before | 35 | 41 | 70 | 72 | 74 |
  | now | 28 | 37 | 52 | 66 | 63 |

  Single rounds vary by several ms. A cold first load takes 9.7 s against 9.2, and the programs readied in the
  background are done in 5.1 s against 5.9.
- **The golden light** (light in the air, the new keys and finish, the tussocks' shadows and the way sun falls on
  snow and sand) costs no frames. Median ms a frame at 1920×1080, noon, game camera, on the Iris Xe laptop
  plugged in, the two versions taking turns (`before` is the photo's grass, below):

  | | Meadow | Snowfield | Dunes | Marsh | Stream |
  |---|---|---|---|---|---|
  | before | 36 | 37 | 91 | 94 | 61 |
  | now | 34 | 33 | 83 | 81 | 59 |

  With grass sown and mown on screen, whose shadows take two more reads a step, the Snowfield takes 71
  against 68 and the Dunes 116 against 114. A cold first load takes 8.2 s against 8.6. Single runs swing by a
  third, so read the small differences as "no slower". Anything else drawing on the same chip (the game open in
  another tab or in a preview pane) doubles them.
- **The photo's grass** is faster to draw than the grass before it, on every map. Median ms a frame at
  1920×1080, noon, game camera, on the Iris Xe laptop on battery (so slow all round), the two versions
  taking turns:

  | | Meadow | Snowfield | Dunes | Marsh | Stream |
  |---|---|---|---|---|---|
  | before | 105 | 76 | 146 | 146 | 166 |
  | now | 86 | 58 | 112 | 99 | 117 |

  What it adds is a few milliseconds of work in the leaves' pixels. What it takes away is a geometry
  shader nobody asked for. A `flat` value is read from a triangle's last corner in WebGL and from its first
  in Direct3D, and Chrome on Windows makes up the difference by sending every such triangle through one.
  Two ramp rows passed `flat` did that to every blade: a third of the frame. So a leaf's shader passes
  nothing `flat` now, and the page asks for the first corner (`WEBGL_provoking_vertex`, `firstCorner` in
  `main.js`) for the few things that still do. Keep both in mind before adding a `flat` to anything drawn by
  the thousand.
- **The light pass** (shadows in the grass, crowns, the hours' finish, mist glow, fireflies, glints), on
  the Intel Iris Xe laptop in `vsold` (game camera, 1920×1080, five interleaved rounds): 88 ms a frame
  against 84 ms before it, about 5% (single runs swing ±10%).
- **First load:** a cold Chrome profile compiles every shader before the first frame (the browser's
  shader cache makes later loads quick). Under Direct3D (Windows) on the Iris Xe laptop the page loads
  in about 8 s, where it took ~30 s. The ground's program compiles in about 2 s (it took 20 s), its
  trench variant in about 2 s (41 s) and the terrain bake in about half a second (3.7 s). Direct3D's
  compiler unrolls loops of a fixed count and builds a copy of a function at every call, so the
  repeated reads now run in loops it can't unroll (see `uOne` in `shaders.js`). `compiles.mjs` lists
  every program's cold compile. The look is unchanged: in seeded stills with the frame loop stopped,
  a dozen pixels at most differ from the old shaders' on the Snowfield, the Dunes and in both
  trenches, by 1-2 of 255, and the Meadow differs less than two runs of the same code do.
  (`ident.mjs` can't show this, because its beams and flakes move with the load time.) The scripts
  wait up to 3 minutes for a load.
- **No stalls at the first edits:** after the first frame the page readies in the background, one
  program at a time, the programs it hasn't drawn yet (`warmUp` in `fields.js`): first the passes that
  stamp a mow, a sowing or a hand stroke into the fields or shift them as the camera moves, then the
  clover, the flowers, the fireflies, the snowflakes and the trench variant. It compiles each
  (`KHR_parallel_shader_compile`), then makes the queries three.js makes at a program's first draw.
  Each of those waits for the frames in flight, so in a frame they held it 70-260 ms even for a
  program compiled in the background. All are ready 9-12 s after load. Until then frames run about
  20% slower, and the worst frame of the first 15 s is 0.4-0.5 s (0.33-0.37 s with only the compile in
  the background). After that, in `firstuse.mjs` (three runs), no first edit holds the page: each
  one's call takes 0-8 ms and adds no program, and the only WebGL calls over 30 ms were the godrays'
  read-backs, since taken off the frame (below). The clover's first draw hitches nothing either: in
  three runs of each, the frames after a first clover sowing ran as those after a first grass sowing.
  With only the compile in the background, the first mow, sowing, hand stroke and shift compiled
  their pass in their own call, which held the page up to 0.33 s each, and the first draws at dusk, on
  the Snowfield and in a trench made their queries in a frame. With no background compile, the first
  sowing and the first mown path in snow each held a frame 1.4-2.1 s (two runs).
- **No stall when a beam moves:** a beam landing on a new spot (a few times a minute) picks it from a
  64×64 probe of how light the sward looks around the focus. That probe was read back at once
  (`readRenderTargetPixels`, after three.js checks the target's type with a `getParameter`), which
  waited 0.13-0.4 s on the Iris Xe for the frames in flight, so that frame ran 0.13-0.38 s against a
  median of 33-67 ms. Now, half a second before a beam lands, the probe is drawn and read into a
  buffer behind a fence after the frame's last draw, and taken a few frames later (`probeStart`,
  `probeTake` in `main.js`). In 40 s of play no WebGL call waits over 30 ms, where four waited about
  0.19 s each, and all 10 reads in 30 s took under 10 ms. Chrome serves such a read from its own copy
  of the buffer only when the fence comes after the frame's last draw: fenced mid-frame, most reads
  still waited 15-280 ms for the GPU process. The beams land as before: in a minute at 4× speed, 30
  landings against 31, all on light grass in sun.
- **The ground's frame cost** is the same or lower on every map, timed on the GPU around its draw
  against the shaders before this work: an open trench draws in about 45 ms against 55 ms.
- **The ref5 look on an Intel Iris Xe laptop** (Chrome, Windows, game camera, interleaved runs):
  - At 1920×1080 it is about 10 ms a frame dearer than the previous commit (60 → 70 ms in `vsold`).
  - Most of that is the dyn bake (gusts, leaf shade and sunflecks), which now runs at 1024² for the
    leaf shade's crisp outline and sunflecks. It costs 4.2 ms a frame, against 2.9 ms at 768² and 1.5 ms
    at 512². *View → leaf shade detail* trades the two.
  - Leaf shade against cloud shadows, the wildflowers and the glow make no difference beyond the noise
    in `abbench`.
  - Single runs on this machine swing by 20% or more, so compare only interleaved runs.
- **Frame cost, game camera:** about 8 ms with the lens and side blur (against 5.5 ms for the old
  fixed orthographic view and 9.0 ms before the lighter density), measured interleaved. The machine
  sometimes runs everything ~3× slower for minutes at a time, so compare only interleaved runs
  (`abbench`, `vsold`).
- **Blade noise** at reference resolution (reference → ours):

  | View | Reference | Before calm shading | Now |
  |---|---|---|---|
  | Ref 1 | 0.34 | — | 0.35 |
  | Ref 4 | 0.18 | 0.47 | 0.24 |
  | Ref 2 | 0.27 | 0.49 | 0.43 |

  Ref 2's remaining gap is its long wind-combed foreground blades.
- **Colour distance:** ref1 0.41, ref2 0.61, ref4 0.42.
  - It's a little higher than when dark spots were baked into the grass, because the darks are now only cloud shadows and the streaks are kept faint by choice.
