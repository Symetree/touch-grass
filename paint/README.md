# Painted grass — the carriage meadow

A standalone high-fidelity prototype of the painterly grass look. The look now follows **ref5**
(`public/refs/ref5-carriage.jpg`): an anime background painting of an abandoned railway carriage
overgrown by summer. That means lemon-lime grass in full sun under deep teal-green leaf shade, small
white daisies with blue, orange and a little pink among them, and warm light that glows. References
1, 2 and 4, which the earlier look was fitted to, are still in `public/refs/`. Shares no code with
`proto/`. A gently rolling meadow under trees (their shade, no sky or props) is seen through a low,
close, Tiny Glade-style camera with tilt-shift depth of field. The camera zooms (wheel), turns (right-drag, Q / E) and, zoomed in, moves about (W A S D), and the
map ends just past what it can ever see.

```
npm install
npm run dev          # http://localhost:5190   (or preview "paint" from .claude/launch.json)
```

## Controls
| | |
|---|---|
| left-drag | mow; each plant regrows on its species' clock, and clippings fly where there was grass to cut |
| **Sow** + left-drag | sow the species picked in the HUD's list, which shows while sowing; it cuts the grass there first (clippings fly), then the new plants grow up out of the stubble |
| `W` `A` `S` `D` | move the game camera over the map, the way it looks. The closer the zoom, the further it goes (25 m from the middle at the closest, 7 m to begin with, nowhere at the farthest); zooming out brings it back |
| right-drag, `Q` / `E` | turn the game camera around what it looks at (right-drag orbits the low camera) |
| wheel | zoom (5–20 m, from 16 to begin with); the tilt is set in the panel |
| hover | blades part around the cursor and spring back once it passes; the cursor lifts off the grass while the view turns or zooms, and settles back once it stops |
| time slider, `T` | set the hour; `T` (or ▶) lets the day run, a day in 12 minutes (6 at 2× speed, 3 at 4×, 1.5 at 8×) |
| `F` (or **Speed**) | world speed 1× → 2× → 4× → 8× → 1×: wind, cloud shadows, godrays, regrowth, growth, clippings and a running day all speed up; the camera, the cursor and its push, and the frame pacing stay real-time |
| `M` (or the **Map** list) | the summer Meadow → the winter Snowfield → the Dunes → the Marsh → the Stream → the Volcano → the Exotic Stream → the Beach → the Exotic Beach → the Exotic Ice → the Rocky Meadow → the Rocky Highland → the Rocky Falls → the Rocky Dunes → the Rocky Snow → back (`?map=snow`, `?map=desert`, `?map=marsh`, `?map=stream`, `?map=volcano`, `?map=pink`, `?map=beach`, `?map=basalt`, `?map=ice`, `?map=crag`, `?map=scree`, `?map=falls`, `?map=mesa` or `?map=frost` opens straight into one); each visit starts the field afresh |
| the **Weather** list | Meadow: clear → drizzle → light rain → steady rain → downpour, the grass drying after. Snowfield: clear → flurries → snowfall → blizzard, the snow cover easing toward what each leaves. Dunes: calm → breezy → dust haze → sandstorm → drizzle → rain → downpour (the rains fill puddles in the low ground, more and larger the heavier it falls; they dry after). Marsh and Stream: after rain → drizzle → steady rain → downpour, the water rising and falling with it (and the Stream running faster). Volcano: calm → drifting ash → ashfall → eruption. Exotic Stream: calm → breezy → pink haze → salt storm. Beach and Exotic Beach: calm → breezy → passing shower → storm, the waves rising with it. The four rocky maps: those of the Meadow, the Snowfield or the Dunes, whichever they are like |
| left-drag on the Dunes | rakes: cuts the dune grass and presses a groove the wind fills back in |
| left-drag on the Volcano | rakes its ash in the same way; over the magma it tears the crust, which closes again within a minute |
| left-drag on the Exotic Stream | rakes the pink salt and turns paler and deeper colour up in it, till the wind has smoothed it; across the river it lets a wisp of pink into the water |
| left-drag on the Beach | rakes the sand and cuts its grass: on dry sand a groove stays till the wind has filled it, and where the waves run the next two or three smooth it over |
| left-drag on the Exotic Beach | cuts its grass and leaves the stone as it is; through the sea it beats up foam, and frightens the fish |
| left-click or drag on a rock with snow, sand or ash on it (Rocky Snow, Rocky Dunes, Volcano) | clears it off: powder and lumps fly and fall down the rock; it comes back as the snow falls or the wind blows |
| hover over a rock there | a ring of light runs out through the mineral on it and round it |
| `C` (or **Switch camera** in the panel) | game camera ↔ low orbit camera (the reference-match views) |
| **Mow / Sow** | the left-drag tool |
| **Clear field** in the panel | clears mowing, sowing and hand paint |
| `` ` `` / `H` / space | open or shut the panel / hide HUD / pause wind |

The HUD is two bars: the tools (Mow / Sow, with the grass to sow under them while sowing) and the world (its map,
weather, speed and time of day). In windows under 1272 px the tools go under the world's bar. It uses the proto game's dark theme (near-black glass card with a faint border and blur, light
grey text, muted grey labels, amber and lime accents) and one typeface, Inter
(`@fontsource-variable/inter`), for every word in the HUD and the panel, at 12 px and up. Icons are
[Lucide](https://lucide.dev)'s line icons (`lucide`). The time slider's track is the day itself: night, blue hour,
morning gold, the lime midday, evening gold, sunset. Over the meadow the cursor is a pair of scissors (mowing),
a sprout (sowing) or a closed hand (turning): the same icons with a cream edge, so they read on any ground.
`src/ui.js` lists the icons and draws the cursors and the song ribbon; the tab's icon, a tuft of grass in a low sun,
is `public/favicon.svg`. Every dropdown, the panel's too, opens the game's own list (`src/dropdown.js`) instead of the
browser's: by mouse, finger or keys, and a click beside it only closes it.

While a song plays, its title is on a small ribbon at the foot of the screen, which unrolls from its middle
as the song comes in and rolls up as it goes (*The music*, below). In windows up to 1200 px wide the numbers
at the bottom left step up to make room for it.

In the game camera every tool is full strength in the sharp band and fades smoothly through the
blur (*View → Focus blur → tools in the blur*): the ring dims, pushing weakens, mowing
cuts shallower and paint goes on thinner. Nothing stops abruptly. Hand paint (lighter / darker) is a
tuning tool: pick it in *Grass → Mowing → left-drag*.

**The panel, *Field notes*,** edits the game live. Shut, as it is at the start, it is a chip in the corner in the style of
the HUD's bars; it opens to a card (`src/panel.js`). From the top down it has the two tools, a search over every setting,
and six tabs:

| | |
|---|---|
| **Map** | what the map you are on has of its own (flowers, snow, sand, water, rain), and nothing of the others' |
| **Grass** | the field, the blades, wind, the cursor's push, mowing and sowing |
| **Light** | the colours, sun and moon, sky and haze, the shade overhead, godrays, shading |
| **View** | the camera, focus blur, finish, performance, a reference picture pinned in the corner |
| **Sound** | the player (*The music*, below), its volume, fades and pauses; how loud the place, the effects and the buttons are (*The sounds*) |
| **Looks** | all the settings, saved under a name in localStorage, or copied and pasted as JSON |

A tab's sections fold, and which are open is remembered. A setting that is not as it was made turns amber, with a
button before its name that puts it back; its section counts them, and a click on the count puts them all back. A
number is dragged, typed, or stepped with the arrow keys (Shift: ten steps). What the HUD sets (map, weather, hour,
grass to sow) is not repeated here. `src/settings.js` lists it all: a new setting is one line there.

## How the look is made
Colour comes from a painted field, not from the blade. Each blade reads one tone at its root, then
runs a short base-to-tip gradient through a hue-shifted ramp (`palette`). It is lit with the terrain's
normal, so inside a mass the blades melt together and show only at transitions, as spiky fringes.

**The ref5 look** (measured off the reference's grass with canvas reads: half of it is bright, v > 0.75,
and a fifth deep shade):
- **Ramp** `#0f2b2c → #183f2b → #275630 → #42702f → #6f9435 → #a8c24c → #d4e36f → #eef6a2`, deep
  teal-green to pale lemon, with `steps 0.25` (*settle into colours*). Each stop holds over more of
  its span, so tones gather into the palette's colours the way a painter's mixed piles do.
- **Light and shade** run harder than the old fit: stronger slope light and leaf shade, darker roots,
  more deep-shade blades and per-blade jitter, so sunlit grass shows its strokes the way ref5's does.
- **Cloud shadows** are the dark shapes (below); leaf shade can stand in for them on the Meadow.
- **Wildflowers** (below, off by default), a **glow** on the sunlit grass, and a painter's **finish** (below).

- **Calm shading.** Blades share their mass's colour: per-blade jitter, deep-shade blades and the
  base-to-tip gradient are kept small, and sun sheen follows the lean the whole mass shares, not each
  blade's own. Individual blades show only as spiky fringes at shadow edges and along silhouettes.
- **Painted field** (baked once): big soft gradients, soft yellow light flushes, faint brush streaks
  laid along the comb, plus hand painting. It also stores the **comb**: the grass's resting lean
  follows a slowly turning flow field. The old dark grass clusters are off (`darkAmt 0`). Darks come
  only from shadow.
- **Leaf shade** (`canopy`, *Light → Overhead shade → cast by: leaves overhead*; once the Meadow's own, now off by default): the shade of trees overhead. fbm canopy
  masses are thresholded to the `cover` share (the threshold is placed with an inverse normal, fitted to
  the noise's measured spread, so `cover 0.38` shades about 38%). The edge is leafy from finer noise.
  Inside, sunflecks show where light gets through the leaves: round spots stretched along the sun's
  azimuth by 1/sin(elevation), capped at 3, that twinkle as the leaves flutter. The canopy stands `height` up
  and is `deep` thick: its shade lies away from the sun and swings round with it once through the day, and
  its underside, middle and top cast side by side along the sun, which draws the masses out longer the
  lower the sun is. How far the shade reaches eases off at three times the canopy's height, or it would
  race over the map at dawn and dusk.
  - Before, the pattern was stretched along the sun about the map's middle. As the sun went round, the
    stretch turned with it and swirled the whole pattern round the view, twice as fast as the sun, and the
    sunflecks were drawn in a frame that turned with it. That was the shadows "rotating more than once".
- **Grass shadows** (`grassTopFrag`, `grassShadeFrag` and `grassShade` in shaders.js, `drawGrassShade` in main.js, *Grass
  shadows* under *Light* in the panel; the Meadow, the Marsh and the Stream): the shade the grass throws on itself, so tufts have a lit
  and a shaded side, a mown path lies in the shade of the grass beside it, and the hollow the cursor parts is dark inside.
  - *How:* two small passes a frame over the 24 m round the focus. The first draws how tall the grass stands (its
    tufts, as mown, sown, pressed down, and none on rocks or in the pools). The second walks 14 steps from each
    spot toward the sun, or the moon, and keeps how high above the ground the shadow there passes. Each blade looks that up once, at its
    root, and compares it with its own height, so a shadow's edge is a fringe of whole blades and never a line across them.
  - *In the ramp:* a shadow only moves a blade's tone down the palette, so it brings no colour of its own. And only what differs from
    a level sward shows (`uGrassK.w`), since the ramp and the dark roots were tuned with a sward's own shade in them. Against
    the version before, the grass's mean colour moves by 7 of 255 at most (three maps at 9:00, 13:00 and 17:30).
  - *The light sides* rise less than the dark ones sink, by a fixed most, and not at all in a cloud's shade. Without that
    limit, banks with open water toward the sun glowed.
  - *uneven tufts* makes the grass a little taller and shorter in tufts a stride across, or there would be little to throw a
    shadow. At 0 it stands as level as it did.
  - They fade with the sun in the rain (the Meadow's too) and as the sun gives way to the moon. The tufts' shadows lean with each gust, as the tufts do. The
    Snowfield and the Dunes, where plants stand apart, use only the next kind.
  - *Cost* (RTX 4070 laptop, 1920×1080, game camera, off and on by turns): Meadow 4.6 → 5.0 ms a frame, Marsh 8.5 → 9.1,
    Stream 8.4 → 8.8.
  - *Research:* walking a height field toward the light is a known way to shade terrain
    ([GameDev.net](https://gamedev.net/tutorials/_/technical/game-programming/real-time-heightmap-self-shadowing-using-the-strider-technique-r2125/),
    [Microsoft Research](https://www.microsoft.com/en-us/research/?p=344873)). Painters' guides warn that
    grass without shadows seems to float ([one on watercolour](https://paintingwithwatercolors.com/2023/12/painting-grass-with-watercolors)).
- **Cloud shadows** (`cloudShade` in shaders.js, *Light → Overhead shade* in the panel; every map but the Dunes): the light changing as
  fair-weather clouds pass. The game camera never sees the sky, so this (and their faint mirror in open water) is all of them it shows.
  - *No outline:* the shade is how thick the cloud overhead is (Beer's law: `1 - exp(-thickness)`). It thins out to nothing at the rim,
    deepens toward the thick parts, and is as uneven inside as the cloud is.
  - *Masses:* noise bent by noise, about 8 m across, in groups with clear sky between, drawn out along the wind; four sizes, each
    about half the last, heap them and tear them (*broken up*).
  - *Edges, lost and found:* some come on over about 2 m (`soft`), others trail off over twice that, as a painter leaves them. In
    the half-light the edge also catches on the grass (*edge on the tufts*): tufts, which stay where they are, darken and
    light up one after another as it passes, so it lies in the grass and not over it.
  - *The lower the sun, the softer:* a shadow's edge is as wide as the sun's disc seen from the cloud, over the squared sine of
    the sun's height; here eased, and held to 1.6 times noon's.
  - `density 0.5` lets half the sun through at the thickest, as measured under fair-weather cumulus, so the shade falls to the
    ramp's middle greens and only touches its deep ones. `cover 0.16` is the share of the ground at least a quarter as dark as
    it gets (`CLOUD_FIT` in fields.js, measured). Over two and a half hours of drift the middle of the view was in shade (half as
    dark as it gets, or more) for 6% of its area on average, and all but clear 64% of the time: a cloud comes by every few
    minutes. (The ones before: 18%, and clear 4% of the time.)
  - They drift gently with the wind and slowly change shape on the way (*how fast they change*). They start 2150 s in, where a
    cloud is just drifting into view.
  - Before, each cloud was a body of its own, 2-4 m across, evenly dark (60% of the sun) to within half a metre of its outline.
    In a view 10 m wide that read as a dark blot on the grass, and at dusk as a brown stain on the Marsh's water. Before
    that, each was an ellipse with circles set round its rim. Layered noise cut at a hard threshold comes out as stringy scraps;
    shaded by its thickness it does not.
  - *Cost:* 0.18 ms a frame for the whole bake, against 0.24 (RTX 4070 laptop).
  - Sources: the edge of a cloud's shadow is always soft, and clouds and their shadows match in size and spacing ([James Gurney, *Color and Light*](https://www.scribd.com/document/323567483/Color-and-Light-a-Guide-for-the-Realist-Painter-James-Gurney),
    from a summary); [lost and found edges (Unison Colour)](https://www.unisoncolour.com/?p=117398); light in cumulus
    shade and in the sun beside it ([He et al. 2024](https://acp.copernicus.org/articles/24/11391/2024/), [Witthuhn et al. 2026](https://acp.copernicus.org/articles/26/5727/2026/));
    [Beer's law in real-time clouds](https://arxiv.org/pdf/1609.05344); [domain warped noise](https://gamedev.net/shaderlab/23-domain-warped-noise/).
  - Inside a shadow, sheen, tip light, gust glints and the slope light fade with the sun, so it is flatter as well as darker.
  - They drift on their own clock: real time plus *drift per hour of day* (20 s) for every hour the day moves, played or dragged. So they move a little faster when the day runs (1.7× at 2 h/min) and move along when the slider is dragged; gusts stay on real time. (At 90 s, 4×, their shadows raced across the land.)
- **Godrays** are sporadic, subtle beams of hazy light slanting down along the sun onto the light grass.
  - Each of `count` beams runs its own cycle (`period` ±20%). At the start of a cycle it lands on a spot whose
    lasting tone (paint, land and sun, without passing gusts or clouds) reaches ramp step `step` (default 6,
    i.e. the two lightest colours), in sun, within `spread` of the focus, away from the other beams and from
    the camera. The spots come from a 64² probe of the canopy tone, read back between frames half a second before a beam lands.
  - It eases in, holds with a slow flicker (thin cloud passing) and eases out over the first `life` of
    the cycle; the defaults keep 0–2 in view. A cloud drifting over its spot fades it.
  - A beam is a bundle of finer shafts: brightness varies across it, never along it (`streaks`).
  - The haze is integrated along each camera ray through every beam's Gaussian profile in closed form (an
    erf), in the depth-of-field passes, so blades in front cut it and the blur softens it. It eases in just
    above the grass, thins out by `height` (3 m keeps the shaft near its landing spot), fades within a few
    metres of the camera, and leans toward the haze colour, never past it (at most 40%).
  - Where a beam lands, sunlit grass moves up the ramp by `ground`.
  - Cost: about 1 ms with all six beams on (4070, 3186×1842).
- **The plants' own shadows on open ground** (`CAST`, `castTo`, `castShade` in shaders.js, `drawCast` in main.js; every map: sand, snow, bare
  banks, mown paths and young sowings).
  - *How:* the near blades, seed stalks, clover and reeds are drawn a second time, by the same vertex shaders, laid down along the light onto
    the ground, into one 2048² picture of the 22 m round the focus. So a shadow is the plant's own shape, as grown, mown, blown by
    the wind or parted by the cursor, from the first sprout on. No second copy of the movement has to be kept in step.
  - *Look:* crisp at the foot and softer the higher what throws it stands (*softer with height*); one flat tone in the ground's own ramp. On
    the snow they are softer still, as the straw's thin ends broke up into slivers there.
  - Blades are drawn turned to the light, not to the camera, so the shadows stay as they are while the view turns.
  - On the Snowfield and the Dunes a plant also shades those behind it (*plant on plant*).
  - *With only the sky's light* (the blue hours) they draw in to a soft shade right under each plant, so it still stands on the ground, and the
    change from the sun to the moon can't be seen.
  - *Checked:* on the Dunes 24% of the shadowed spots changed in 0.1 s of wind, none in still air, and 17% when the camera turned 57°: all of it from the
    far blades being thinned out as they come and go in the distance (*thin from*), their shadows with them; with the thinning off, none.
  - *Cost* (as above): Meadow 7.0 → 7.4 ms a frame, Marsh 9.7 → 10.3, Stream 10.8 → 10.8, Snowfield 5.7 → 6.7, Dunes 4.6 → 5.6. The
    drawing itself takes 0.3 to 0.5 ms (blades in 3 rows instead of 5), and is skipped on a Meadow nothing was sown or mown on.
  - Sources: [GodotGrass](https://github.com/2Retr0/GodotGrass) and [foliage in UE4 (80.lv)](https://80.lv/articles/creating-next-gen-grass-in-ue4) on what
    grass in ordinary shadow maps costs; [GPU Gems 3, ch. 16](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html) on bending plants in the vertex shader.
- **Time of day** (`tod`, `src/daylight.js`). The sun rises at 6:00 in the east, peaks at 12:30 and
  sets at 19:00 in the west; at 12:00 it stands exactly at *sun azimuth / elevation*, and a full moon crosses
  the sky by night (*The sun, the moon and the sky*, below). 10:00-15:00 is
  the tuned look unchanged (palette, haze, godray colour), so the reference fits still hold. Away from
  midday a colour key per part of the day replaces the ramp, blended in OKLab so transitions stay clean
  (an sRGB blend from gold to blue passes through grey):

  | hour | key | ramp ends (shade → light) | light shapes the tone | godrays |
  |---|---|---|---|---|
  | 20:36-4:48 | night | blue-black → silver-green: low, but with a clear moonlit side | 0.9 | none |
  | 5:36, 19:24 | blue hour | deep blue → teal → pale straw | 0.55 | faint |
  | 6:42 | morning gold | deep teal → lemon gold | 1.1 | most (morning haze) |
  | 10:00-15:00 | midday | the tuned ramp: deep teal → pale lemon | 1.0 | as tuned |
  | 17:30 | evening gold | blue-teal → gold | 1.15 | strong, amber |
  | 18:30 | sunset | violet → orange-pink | 1.1 | rosy, lighter |

  Like the midday look, the golden hours keep the shade deep and the light high, so they read as the
  same painting in another light rather than a flatter one.

  *light shapes the tone* scales slope shading, sheen and cloud shade: high where the sun is low and
  directional, low under diffuse sky light. The godray haze fades out by a height, and a low sun puts that height
  far along the beam, so beams are capped at their midday length rather than stretching across the field.
- **The sun, the moon and the sky** (`skyAt` and `SKY` in `src/daylight.js`, `SKY` in shaders.js, *Sun and
  moon* and *Sky and haze* in the panel).
  - *Paths.* Both follow real ones: circles round the sky's pole, from the usual formula (sin elevation =
    sin lat sin dec + cos lat cos dec cos hour angle). The 13-hour day and the sun's height at noon fix the
    latitude (55° for the tuned 40°). So the sun turns slowly when low and fastest at noon, 199° in all,
    always the same way.
  - *The moon* is always full, so it stands opposite the sun: it rises as the sun sets, is highest at
    0:30 (*moon height at midnight*, 32°) and sets as the sun rises, turning its shadows 150° the same way.
    On the Snowfield it stays up longer, as a winter moon does.
  - *One light at a time.* Only one of them lights the land (`uSunDir`, how strongly in `uKey`). The sun's
    light fades out over its last few degrees; the moon's comes up once it is clear of the horizon and the
    sky is dark. Between them, in the blue hours, only the sky lights the land, from all round, and nothing
    casts a shadow (but the soft shade right under a plant), so the change from one to the other can't be seen.
  - *The moonlight falls from a little higher than a low moon stands*: at its true height all but the Dunes' crests lay in one even shade
    until about 22:00.
  - Before, the light swung from the sun to a moon fixed in the sky: 126° between 5:00 and 6:00, still 32°
    up for most of it, so the shadows span round before every sunrise and again after sunset.
  - *The sky* is a soft gradient, lighter toward the horizon, with a few thin clouds brushed out along the
    wind. It turns with the sun: a glow gathers under and round it, gold then orange and rose, and stays
    where it set through the blue hour; across from it at dawn and dusk lies a dusty rose band (the belt of
    Venus). The game camera looks down and never sees it. It shows in the water, and in the light:
    - the grass, ground, snow, sand, stones and plants take its colour (*sky light on the land*, below);
    - the haze far off is warm looking toward a low sun and dusky looking away (*sky colour in the haze*):
      too little to see from the game camera, which looks only 20-30 m out;
    - looking toward a low sun or moon, the grass is lit from behind, its tips light over deeper roots
      (*low sun behind the grass*).
    - A dome shows the sky itself, with the sun, the moon and the stars, for any view that reaches over the
      horizon (now the low camera). It is not drawn otherwise. The stars are left out of the water, where
      they would only be white specks.
  - *Sky light on the land* (`skyLight` in daylight.js, `skyLit` in shaders.js). The light the sky's own colours
    shed on a surface is added up over the whole sky, by the way the surface faces (kept as spherical
    harmonics, 4 colours, worked out once whenever the hour or the weather changes), with the sun's or moon's light
    where that reaches. Measured beside midday's in full sun, it turns the ramp's colour:
    - shade, which only the sky lights, takes the sky's: bluer by day, violet at sunset;
    - with a low sun, blades and slopes turned to it go orange and a little lighter, and those turned away
      cooler. So the same grass is warm with the sun behind you and cool looking toward it;
    - under cloud the light is the cloud's own grey, from all round.
    - The hours' ramps (*Time of day*) were tuned with their light's general colour in them already, so what
      falls on level ground shows only in part (0.36). At full strength it doubled up: the blue hour went solid
      blue and the sunset salmon. What a surface's facing adds shows in full, most with the sun low.
    - Change `SKY`'s colours and the land follows. The water's own colour, rain, foam and falling snow don't
      take it.
    - Measured on the Meadow against the same frame without it (mean change of 255, and the share of the
      picture that changes by more than 5): at 12:00 1-3 (none), at 18:18 3-6 (22-50%), at 19:24 4-12 (4-100%,
      most looking toward the sunset), at 23:00 4-6 (3-50%). No cost beyond the noise (scene pass 2.86 ms with it, 2.88
      without, 1102×935).
  - *Cost:* 0.06 ms more for the leaf shade (it reads the canopy at three depths: a quarter more than the
    shade cost, so more on a slow GPU); the water pass is unchanged
    within the noise of measuring (0.49 ms at noon, 0.45 ms at 17:48, 1102×935).
- **Wildflowers** (`flowers`, off by default: *Map → Wildflowers → amount* 0.42 brings ref5's meadow back): instanced stems with a camera-facing head, the petals drawn in the
  fragment shader, with alpha to coverage. The kinds are daisy (white, 13 notched petals, gold eye, 45%),
  forget-me-not (blue, 22%), poppy (orange cup with a dark eye, 15%), buttercup (gold, 10%) and campion
  (pink, notched, 8%).
  - They grow in drifts from the terrain's noise, with a third as strays (`share`, `patchy`).
  - They bloom late in their plant's growth: they open from 55% of the grow time to 90%.
  - The mower cuts them, sowing replaces them, and clover crowds them out.
  - Petal colours are LUT rows that hold their own hue (`hold()` in `species.js`) and take only the
    ramp's lightness, so a poppy stays orange in shade and greys with moonlight.
- **Finish** (`grade`, *Finish (glow, colour)*): the sunlit grass glows. The bright parts of the
  half-res frame pass a soft-knee threshold, are blurred at a quarter and an eighth of the resolution,
  tinted warm, and screen-blended over the frame. Then a touch of saturation, corners that settle
  into cool shade (`cornerTint`) and a fixed canvas grain.
- **Light** shifts tone along the ramp instead of darkening:
  - slope to the sun;
  - sheen;
  - a painter's darker foreground.
- **Wind** bakes the gust and cloud field each frame (512² pass). It bends blades and brightens
  sunlit tips; motion is continuous.
- **Blades**: instanced tapered cards in clumps that fan outward, mostly turned to face the
  camera so none degrade into aliasing slivers. 4× MSAA at full resolution.

**Fireflies** (`src/fireflies.js`; `fireflyVert`, `flyLightVert` and `flyLight` in shaders.js; Meadow, dusk to dawn). Big dippers
(*Photinus pyralis*), 560 males on the wing and 150 females in the grass within 15 m of the focus, each living its own evening. A
dozen or so are alight at a time, a handful of them in view, and each lights the grass round it.

- **The flash.** Dark but for one slow flash every 5-7 s (up to a quarter longer in the cool of the small hours): up in 0.17 s, held, then a long
  fade, about ¾ s in all. He sinks to the tops of the grass, lights, and climbs as he glows: a J of light. Each keeps his own time.
- **Answers.** A female sits near the tip of a blade. One who sees a flash within 2.4 m may answer, at half the brightness, 1.3-2.1 s later; he turns, comes to her
  flash by flash, and settles beside her.
- **Evening.** The first come out just after sunset (18:54), most fly from 20:18 to 22:30, then fewer and fewer until first light (`firefliesAt`).
- **Weather.** Rain sends them down into the grass one after another, not all at once; they come up again as it dries. They drift with the wind, and in a strong
  one fly lower and fewer.
- **You.** They veer off from the cursor, and one sitting by it stays dark. The mower starts them up, dark, for 2-4 s.
- At 4× and 8× they live at 2×, or they would flicker.
- **The glow.** A soft warm-green card, paler at its heart but never white, laid over the scene more than added onto it, so the silver grass behind can't
  burn it out. It is held only against what stands well before it, as a blade's edge used to cut it into slivers.
- **Their light on the land.** The lit ones are added into one picture of the ground round the focus (256², 24 m): how much light falls on the tops of the
  grass, and from how high. Low over the grass the pool is small and strong; as he climbs it spreads and pales. Each blade, stalk, clover leaf, flower and cutting
  looks it up once at each corner (the ground at each pixel), so it lies in the blades and never as a disc over them. It works in the ramp: it lifts the
  tone, and turns the colour toward the same warm green at any hour (measured off the hour's own ramp: multiplied by one fixed tint,
  a mauve dusk went orange). A sward keeps it from its own feet; stubble and open ground take it in.
- *Map → Fireflies* sets how many, and how strongly they light the grass (0: the glow alone).
- *Not from the sources:* that they shy from the cursor and the mower, what they do in the wind, and how far their light reaches (a real one's is far fainter) are the game's own.
- **Before**, 190 sparks with white hearts wandered about on sine waves, never quite dark, and lit nothing: white dots on the night grass.
- *Cost* (RTX 4070 laptop, 1920×1080, game camera, against the version before, by turns): at night 5.4 → 5.6 ms a frame at 9 m and 4.7 → 5.1 at 5 m. By day none, and
  the picture is the same to within what two runs of the old version differ by. First frame 4.9 s before and after. The other way tried, each corner going through a list of
  the lit ones (up to 32), took 0.5 ms more than the picture does, and grows with every one alight.
- *Checked by* `scripts/fireflytest.mjs`.
- *Sources:* the J on the upswing, 5-7 s between flashes and faster when warm, the female's answer after 1-2 s ([Wikipedia](https://en.wikipedia.org/wiki/Photinus_pyralis));
  the ¾ s flash ([Silent Sparks](https://silentsparks.com/2018/06/02/a-guide-to-lightningbug-linguistics/), or [Science Friday](https://www.sciencefriday.com/educational-resources/talk-like-a-firefly/): from a search summary);
  waist-high flight over open ground ([Texas Fireflies](https://www.firefly.org/field-guides/texas-fireflies), likewise); females sitting on plants
  ([Mass Audubon](https://www.massaudubon.org/nature-wildlife/insects-arachnids/fireflies)); early in the evening, and yellow-green at 562 nm ([Hall et al. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5014620/));
  up to 30 cm/s in flight, in a relative, *P. carolinus*, which unlike this one flashes in step ([Sarfati et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7536049/)); best in warm, humid air
  with almost no wind ([WJLA, asking the Xerces Society](https://wjla.com/weather/first-alert-weather-blog/firefly-forecast-dc-maryland-virginia-lightning-bugs-science-weather-prediction-underground-beetles-warm-humid-light-display-glow-leaves-food-shelter-habitat-nature-animal-insect), likewise).
  Here they fly lower than waist height, so that each stays with its pool of light in a camera that looks down.

**Rain on the Meadow** (`SHOWERS` in daylight.js; `W` or the **Weather** list). The Meadow opens clear. Four summer rains
follow, each heavier: *drizzle*, *light rain*, *steady rain* and *downpour*. A weather eases in over some seconds.

- **The light.** The cloud's shadows and the godrays fade with the sun, till a downpour leaves a trace of them. The
  grass's ramp goes under cloud too (`overcast`): its lights come down the most, less at night, and its colours turn
  quieter and cooler, a sunset's reds the most. The distance fills with the hour's rain mist, the Marsh's.
- **The rain.** The Marsh's own streaks, splashes and far veils, by the same settings (*Map → Rain*, which is one for every
  map it rains on). With no water to draw, a small pass of its own (`showerFrag`) lays the
  veils, and the streaks go over it.
- **The grass** deepens as it gets wet, and in heavy rain droops and shivers under the drops. Once the rain is over it
  dries (*Rain → dries after*, 25 s), and the day is then exactly the clear one it was. Fireflies go down into the grass, and come up again as it dries.

Rain adds 0.1–0.7 ms to a clear frame of about 8.2 ms (game camera, 1920×1080, as `__paint.bench` times it).

## The game camera, the endless field and the blur
- **Camera.** Perspective, 35° field of view, 32° down (*View → Game camera → tilt*), 16 m from a focus point
  on the ground (zoom 5–20 m; until 2026-12-24 it began at 9 m and went to 13, and most costs and measures in this file were taken there). Right-drag (one screen height = 300°) and Q / E (70° a second) turn, the wheel zooms, W A S D move the focus
  (0.7 of the zoom distance a second, so as fast over the screen at every zoom), all easing in. The keys go by where they lie on the keyboard (`KeyboardEvent.code`).
- **Where it may go** (`roam`, `keepIn` in `main.js`). The focus keeps so near the middle of the map that the top corners of the picture stay inside what they
  reach from the middle at the farthest zoom: 1.65 m further for each metre the camera is closer than that. The limit is a circle, the same whichever way
  the camera looks, so turning never moves it. On the Rocky Snow and the Rocky Dunes the focus also stops 2 m short of the cliff's edge and the canyon's walls, and
  slides along them; the Rocky Falls, seen from so much further off, have a limit of their own (`FALLS_R`).
- **Over rocky land** (`src/ride.js`). Off the middle of a rocky map the camera rides over a soft land laid over the real one: the ground with the great rocks on it, blurred, so it goes
  over ledges and crags and doesn't end up inside them; and it is lifted where solid land would come between it and what it looks at. In the middle none of this counts, and the views from there are what they were.
  The rocks it sees through are the ones in front of what it looks at, wherever that is (`uAim`). From a hilltop one can see past the end of the land's plan (40 m), which is read back from there as in a mirror.
- **Cursor bend** (`push`). A 48 m window at 6.25 cm around the focus holds a damped spring per texel:
  how far the grass there is bent, and how fast that is changing. Under the cursor the spring's rest
  point is the parted shape (out from the centre, peaking at a third of the radius, plus a sweep along
  the cursor's motion that grows with its speed) and it is stiff (*give way*), so the grass parts at
  once; once the cursor passes it is soft and lightly underdamped (*spring back*, *damping*), so the
  grass is upright again in about 0.6 s, swings gently past by under a tenth and has settled by 1.5 s. The
  cursor is swept along its path since the last frame, so a fast flick parts everything it crossed.
  Each blade gives a little more or less and lags or leads a touch (*per-blade variety*). Past a lean
  of about 0.6 a blade arcs over, keeping its length, instead of stretching sideways.
- **What the mower leaves** (`stubble`, *Grass → Mowing → Cut blades* in the panel; `stub` in `bladeVert`). A mown blade used to be the whole blade made
  small: 8 cm tall and nearly as wide, still pointed, with a whole blade's dark foot and pale tip. It read as shrunk, and in the snow
  as a floor of little tents. Now it is what is left of a blade that was cut.
  - *What cut grass looks like:* in [a photograph of some freshly cut](https://commons.wikimedia.org/wiki/File:Freshly_cut_grass_(3511610082).jpg)
    the blades are narrow, their sides run straight up to a blunt end cut across or a little aslant, and their tops stand near one level.
    They lean every way, with dark gaps low down between them, and none fades from dark to pale. A mower that cuts
    [as scissors do](https://golf.com/lifestyle/wrong-mower-cut-your-grass-how-know/) leaves clean ends.
  - *A blade:* what stood over the mower's height (*cut height*, 11 cm) is gone, and a blade shorter than that stands as it was. What is left
    is 2 cm wide (a standing blade is painted several times as wide as a real one, and cut short at that width it was a square chip),
    straight-sided, with a clean end a little aslant, stiff in the wind, and of one tone. Its foot is less dark, and so is the ground between, now that
    light gets down there. The tops stray from one level by 8% at most. It keeps some of the mower's lean, so the passes still show as stripes.
  - *It is the same card,* with the same points: the last row and the tip meet in the cut. So its shadow and its image in the water are cut too.
  - *It grows back from there:* taller and broader, and each blade gets its point again in its own time, over the first 60% of the way. Nothing jumps: with the
    wind held still, the sharpest change from one frame to the next is 1.03 to 1.16 times the ones around it on every map (on the Marsh it was 1.36,
    as the reeds' stems came back all at once).
  - *Each plant its own way.* A seed stalk leaves the foot of its stem. Of clover's leaves about half sat lower, under the others and out of reach:
    with the taller ones gone they are what shows, and those come up into leaf again from the feet of their stalks. Reeds are cut straight across, just
    over the water where they stand in it.
  - *In the snow* a share of it stays on the path's floor (*snow on its floor*) and covers what was cut, except where a tuft stood: there its
    stubs show, close together, since they come out of one crown. *On the Dunes* the rake digs a tussock out of the sand round it and cuts it higher
    (18 cm), as tall grasses are ([hay](https://extension.okstate.edu/fact-sheets/native-hay-meadow-management.html),
    [switchgrass](https://nativegrasses.tennessee.edu/wp-content/uploads/sites/184/2020/10/Adjusting-mowers-native-grasses.pdf)).
  - *Whatever hardly shows is slender:* a stub that only just clears the snow, one sinking away under a sowing, and a sowing's new shoots, which were little
    tents as well, and what a cut leaves of those. At full width they were chips, dots and posts.
  - *Tried and dropped:* the blade only cut short (square chips), stubs tinted toward straw (confetti), and tufts drawn together on the Meadow (bare patches).
  - *Cost:* none that shows. Just mown, by the GPU's own timer, both versions in turn (RTX 4070 laptop, 1920×1080, 7 m): Meadow 3.2 → 3.2 ms a frame, Marsh
    6.7 → 6.9, Stream 7.2 → 7.0, Snowfield 11.5 → 11.8, Dunes 8.5 → 8.8, and the runs spread wider than that. Grass that stands is as it was: two pictures of it
    differ no more than two of the same version do.
  - Others [clamp the blade at the cut](https://git.hexaquo.at/karl/godot-grass/src/branch/main/grass.gdshader) in the vertex shader too.
- **Cuttings** (`clip`, *Grass → Mowing → Clippings* in the panel): what comes off the plants as they are cut, till the last of it has gone into
  the ground. What each kind of piece is, how it falls and which plant sheds it is data (`src/cut.js`); `src/clippings.js` throws,
  moves and lands them; `clipVert` in shaders.js draws them.
  - *From where it grew, as it stood.* Each pass of the mower checks a 12.5 cm grid of regrow times kept beside the mow texture, and
    every cell it cuts sheds what had grown over the cut in that very cell. Each piece is cut from a blade by the rules its shader draws
    it by (`stood` in clippings.js): how far it had come back since the last cut, how far up from seed, and how wide it was then. So
    just after a cut nothing flies; then short thin snips, blunt at both ends; and whole lengths again once the grass stands tall. For
    Fescue, the middle one is 4 cm long after 2 s, 9 after 4 s, 17 after 6 s, and 24 off full-grown grass. Every blade gives one, so there
    are more of the short ones than their length alone would say, and they are thrown less far. Clover's leaves are as big as they had
    opened, a seed head comes off once its stalk is up, and straw and culms from half grown on (`when` in cut.js). In deep snow or sand
    only what stood clear of it comes off, and off an open path through snow nothing does till the snow has filled back in.
  - *The mower chops what lies in its way* (`chop`). It used to toss it up again whole. What lay there from the last cut was longer than
    anything that had grown since, and there was more of it: cut again after 4 s, the Meadow gave 150 new pieces about 9 cm long and 360 old
    ones of up to 50, so it always looked like full-grown grass being cut. Now most of them give one bit 7 to 13 cm long, the rest are
    gone, and another pass or two leaves the path clean.
  - *Each plant its own.* Grass comes off in lengths of blade and a few fine shreds, clover in trefoils, loose leaflets and bits of
    stem. Seed heads, clover's flowers, the wildflowers' petals and hearts, and the Marsh's reeds and cattails each come off the very
    plant that carried them. *Species* says how to give one its own.
  - *Sliced, then thrown.* A length of blade first stands where it grew, as wide, as tall and in the tones it had there, so the grass
    looks cut and not gone. Within 0.05 s it is thrown up and out to the side of the stroke, and over the next fifth of a second it
    takes its own shape: it folds along its midrib, curls and twists.
  - *It falls as such a thing does.* The air stops a light thing almost at once, and it comes down at its own pace. A strip lies level
    and turns about its own length, sliding off sideways, slower while it is broad side down; leaflets and petals rock from side to
    side; trefoils spin; stalks and heads go end over end, and hop once. The wind carries them, less so near the ground. Wet ones are
    heavier, and come down faster.
  - *It lands on what is there* (`underAt` in main.js): propped on the stubble, along the slope, at the foot of a trench or a groove,
    on the snow or the sand. On standing grass it catches a moment, then slips down between the blades. On a rock too steep to lie on it
    slides off. On water it lies flat, goes with the Stream's current round the rocks or, on the Marsh, slowly before the wind, and in
    the end sinks; where the water rises over one that lies there it lifts off, and where it drains away it is left on the ground.
    The cursor sweeps up what lies about (*swept up*).
  - *Then it goes.* It wilts where it lies: closes, curls, dries toward straw and sinks into the stubble, over 10 to 20 s (*lie for
    (s)*). Falling snow and blown sand cover it.
  - *Two clear tones.* A leaf's two halves each take the light their own way, one side of the fold light and the other in its own shade,
    and they change as it turns. The colours are the ramp's, so they are every hour's. The grass's, the rocks' and the clouds' shade
    falls on them, and they throw shadows of their own, which show on sand, snow and bare ground (between the stubble there is little to
    see of them). However many shades come together, none goes far below the grass it came off, nor near white: those are what read as
    chips.
  - *There is always room.* There are places for 4096. The oldest go first, and how early depends on how fast new ones come, so none is
    seen to vanish while you mow without a pause; past about a thousand a second, fewer come off.
  - *Cost:* what lies still takes no CPU time and is not sent again. Whole frames at 1920×1080, both versions in turn (RTX 4070 laptop):
    7.4 ms mowing on the Meadow (7.6 before), 11.0 on the Stream (11.3); with everything in view mown without a pause, 7.4–7.7 (8.9)
    and 12.7–13.4 (12.9–13.3). A 5 m stroke leaves 780 pieces (1100 before). Their shaders are asked for last as a map opens, and with
    nothing cut they aren't drawn, so the first load is as long as it was on the Meadow, Stream and Marsh, and 0.2–0.3 s longer in the
    snow and on the Dunes. The first stroke compiles nothing.
  - Before, each was a flat straight card, or a square chip, tumbling end over end, the same whatever was cut. They settled in an even
    criss-cross at the height they had started from, threw no shadows, and none came down on the water.
  - Sources: falling strips turn about their length and slide off sideways, and long ones bend ([Tam et al. 2010](https://thales.mit.edu/bush/wp-content/uploads/2012/10/flexiblewings-TAM.pdf),
    [*Flutter and tumble in fluids*, Physics World](https://physicsworld.com/a/flutter-and-tumble-in-fluids/),
    [narrow plates and wide ones](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/influence-of-aspect-ratio-on-tumbling-plates/2E2591EE1BFB00E2591A246FBDE04D6F));
    [falling leaves in real time](https://www.scitepress.org/Papers/2007/20820/20820.pdf); cuttings sift down into the turf and are soon
    gone, but lie in clumps when wet ([Mississippi State](https://extension.msstate.edu/newsletters/turf-tips-newsletter/2005/should-lawn-clippings-be-removed-08-15-2005),
    [Lawn Love](https://lawnlove.com/blog/how-to-prevent-grass-from-clumping-when-mowing/)); [grass painted as a few clear strokes](https://drawpaintacademy.com/grass/).
- **Depth of field** (`dof`, game camera only unless *blur the low camera too*). Blur follows a lens: `(d − F) / d` against the focus distance F, so the
  foreground blurs fast and the distance approaches a maximum. A band of ±0.2 stays fully sharp
  (about the middle third of the screen at any zoom). A half-resolution scatter-as-gather disc blur
  (64 taps, reading the scene's depth texture) lets blurred foreground spread over sharp grass behind it, and never haloes sharp grass
  with blurred background. All of it, the side blur too, is whole up to 9 m from the focus and weakens as the view zooms out, to half of
  that from 16 m (*Zoomed out*, `dof.wide`; `lens` in main.js), and the tools reach the further for it. *show blur map* tints near blur blue and far blur orange.
- **Side blur.** The left and right also soften: from 45% of the way out (*side blur starts*) to 0.55
  at the edges (*side blur at the edge*). The side blur tapers to 30% of that toward the bottom
  (*side blur kept at the bottom*), where the foreground is already blurred, and it doesn't stack
  with the lens blur (the larger wins), so the bottom corners stay no softer than the bottom middle.
  It costs nothing measurable.
- **Bounded map.** Nothing past what is seen from the middle at the farthest zoom ever comes into view (*Where it may go*, above; but for a little more from a rocky map's hilltops), so the ground ends where that
  does: the top corners of the screen, on a 16:9 or wider screen, plus 25% for
  terrain dips and the edge fade (about 45 m at the default tilt; the corners themselves lie 27 m off at the usual zoom, 34 m at
  the farthest). What is kept only round the middle reaches as far, and stays there as the camera moves, so nothing is baked again and what was mown at one end is still there after a trip to the other: the edits, rocks (small stones to 24 m), reeds, the lava's chart, the Stream's foam. It saves nothing per frame. The
  distant ground and far blades were already almost free; the cost is the near blades the close
  camera shows large, which is why the near density is 650/m² with 0.09 m blades (950/m² at
  0.075 m looked nearly the same and cost 1.4 ms more).
- **Field windows.** Every field texture is a window that follows the low camera's focus (the game camera's stay on the middle of the map) and recentres in whole
  texels, so nothing shifts when it moves: terrain 160 m, paint 96 m, gusts and clouds 80 m (every
  frame), and mowing and hand paint 72 m. Edits are carried along when the edit window recentres;
  ones more than ~36 m behind are dropped. The terrain height is an integer-hash noise computed the
  same way in JS and GLSL, so picking lands exactly on the drawn ground.
- **Level of detail** (`lod`). All of it fades blade by blade, and close to, all of it sits inside the blur.
  - Near blades: 650/m², on a 28 m tile that wraps around the focus. They fill a squared ellipse
    sized from the camera each frame, from the screen's bottom edge out to where blur reaches 0.5.
    When the tile caps it, the foreground stays covered and the far end comes in sooner. Across, it
    stops where the side blur reaches the same amount. Up to 9 m from the focus it reaches 8.6 m at most (`NEAR_R`), and further
    in step with the zoom, so the close view costs what it did; the shadows' windows are 24 and 22 m then, and the whole tile's further out.
  - Past the focus, near blades thin by (F / d)² and the survivors widen, down to 30% kept.
  - Far blades: 110/m², 2.4× wider, 3 rows, on a 56 m tile, in a ring beyond the near zone, past the screen's top corners at any zoom.
  - Past that, the ground takes the canopy's tone, fading into haze at 64 m.
  - A clip that turns 144° while zooming 6–12 m shows no pops: no frame changes more than 1% beyond
    its neighbours.

## Species

The game's twenty species come in as data on six shared growth forms (`src/species.js`; the plan,
research and per-species table are in the *Grass species in the paint style* doc). So far two forms
are built: **tuft**, carrying nine species (Wild, Fescue, Ryegrass, Moonfescue, Snowbend,
Stormgrass, Ashgrass, Opalgrass, Glasswort), and **runner**, carrying Clover. Today's grass *is* Fescue: everything else is defined against it, and the
default field renders as before (`scripts/ident.mjs`: under 100 of 2 million pixels move, by at
most 5/255, from shader rounding at blade edges; no 16×16 block changes).

- **Where they grow.** A species field over the edit window (512², 9.4 cm) holds, per texel, the
  species that stood there, the one sown, and when. Unsown ground grows the panel's *Field → grows here*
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
  Heads come in four shapes (spike, open panicle, foxtail, plume); panicles and plumes step in and
  out along their outline, spikelet by spikelet. Fescue sends up none by default (*Fescue seed
  stalks*), so the default field keeps its look.
- **Grow times** map the game's 25–380 s onto 10–40 s on a log scale, keeping its order: Wild 10 s,
  Fescue 14 s, Ryegrass 22 s, Moonfescue 23 s, Snowbend 26 s, Glasswort 26 s, Opalgrass 28 s, Stormgrass 37 s, Ashgrass 40 s
  (*grow speed ×* scales them all). A mown plant regrows from the stubble over 90% of its grow
  time (Fescue 12.6 s; it was a flat 60 s before species), and its seed stalks only come back once
  it has grown that far again. The mower cuts at one height whatever grows there (*What the mower leaves*).
  Where a stroke crosses two species the slower one sets when all of it has grown back, and the quicker stays cut a while first, so each
  starts from its stubble.
- **Clover** (runner). White clover creeps over the ground on stolons and puts up a leaf at each node,
  so a clover plant grows no blades: it is three trefoil leaves, one at its centre and one out along
  each of two runners (`trefoilVert`, `buildTrefoils`). A leaf comes up folded, its three leaflets
  pressed upward together on a short stalk, then the stalk lengthens and the leaflets open out
  nearly flat (centre leaf 4–30% of the 16 s grow time, the runners' 30–55% and 50–75%, so the plant
  visibly spreads). Each leaflet is a plain egg shape, broad end out. A leaf lies nearly flat in the
  world, tipped its own way by 10–26° and about 10° toward the sun (clover's leaflets follow the
  light, and the species plan tilts them toward the light so the low camera sees their faces). Its
  set is fixed in the world, so leaves don't turn or re-tilt as the camera turns. Only about 45% of
  plants put up leaves, larger ones, so gaps show between them and each leaf reads as three.
  Leaves are painted like blades: each takes its tone from the painted field where it stands, so
  the field's gradients, light flushes and cloud shadows run on across a patch. A leaf facing the
  sun sits higher on the ramp and one facing away lower, the low leaves sit a little under the high
  ones, and leaves share the field's sun sheen, so the leaves read as separate dabs without the
  patch going dark at any hour.
  One plant in fifty flowers (75–100%), so heads are sparse accents, like the flower dots in
  reference 1: a thin stem from the plant's centre and a small head, drawn with the leaves rather
  than as a seed stalk. A white clover head is a globe of many small florets, painted as two flat
  shapes: its outline, seven round scallops in the head's shade (a cool pale green; the florets show
  only there, the way blades show only at a mass's edge), and a dab of light over most of it toward
  the sun, so the shade is a crescent on the far side. Its light is a soft warm cream, never paper
  white, so a head sits in the field's tones rather than standing out from them. In a cloud's shadow the light dab sinks
  toward the shade. A head looks the same from every side, so it faces the eye and hangs with
  gravity, but its light follows the sun. A bud swells and turns from green to cream, filling out from
  the bottom up; as it ripens its lowest scallops droop and blush dusty rose-tan (the 'clover aged'
  accent), from the bottom of the head up, each head its own way along (about one in eight still
  fresh, the rest up to half spent). The mower
  takes the flowers and the leaves standing over its cut; about half sat lower, under the others, and stay. The runners lie
  under it too, so clover regrows from 45% of the way (8.8 s): the leaves it took come back folded and open again, then the buds.
  Cut clover throws small leaf bits rather than blade tops. Leaves are the grass's own colours a
  touch cooler and greyer (the species plan's shift, 8° / ×0.86 / +0.01); a patch is set apart by
  its shape, not by a darker colour, since dark only comes from shadow. The ground under clover
  is nearly the canopy's tone (its lower leaves, not the deep roots of a sward), so at noon, dusk and
  dawn a patch measures as light as the grass around it. In the far ring (in the blur) low blades in
  clover's colour stand in for its leaves.
- **Shape** (per species, against Fescue): height, blade width, how far the blades follow the clump's
  fan and the comb (Ryegrass stands combed upright), droop (Wild and Snowbend lie over), height
  spread and tufting (Wild's patchiness), taper, root darkening (Ashgrass), sheen (Ryegrass ×1.6)
  and how hard gusts move it (Stormgrass ×1.6).
- **Colour.** Never a species' own: each gets the live ramp (the palette as the time of day has it)
  turned in OKLab, so the day reaches every species. The game's shifts, taken at face value, turned
  whole patches yellow, cyan or white; a species keeps their direction at a fraction of their size
  (hue ×0.35 up to 25°, lightness halfway, chroma ¾ of the way down but only halfway up), so all
  stay one green family. Ashgrass keeps its full shift: its dusky violet is its trick. Opalgrass's is
  its sheen: a teal as light and dark as the hour's green, and violet only in its lightest tones (`sweep`). Heads and
  withering use accent ramps turned further (straw, pale straw, foxtail, ash plume, clover white, clover aged). All rows sit in
  one ramp texture (row 0 the live ramp, then a row per species and per accent), rebuilt with the
  day; Fescue's row is an exact copy of row 0.
- **Its cuttings.** A species sheds what its growth form does (`SHEDS` in cut.js, and `HEADS_OFF` for what stands on its stalks), in
  its own height, width and colours, so a new one needs nothing more. A `cut` in species.js changes what is its own, by kind of piece,
  and adds more:

  ```js
  cut: { leaf: { curl: [0.8, 1.5] }, sliver: { n: 0 }, also: [{ part: 'fluff', n: 12, len: [0.1, 0.2], wide: 0.3 }] }
  ```

  Ryegrass's lengths are broad and shine, Stormgrass's are stiff, Moonfescue's fine and rolled in, Snowbend's limp, Wild's short and mixed
  with stems, Opalgrass's shine and curl, and Ashgrass's plumes lose some of their down. A new *kind* of piece is a line in `PARTS`: its outline, how it folds and
  curls, and how it falls. The four forms not built yet have theirs (straw and ears; blades and canes; lances; needles), which were looked
  at by throwing them over the Meadow; they want another look beside the plants themselves.
- **HUD.** While sowing, a list of the species you can sow: a square in its colour as the light has it now, and
  its name. **Sow** turns sowing on and off; **Mow** puts the list away.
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
  past read as a very fast flick and dragged a parting wave across the field, and with Q / E the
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
| Clear and still | patchy (0.58): snow lies in the drifts (49 cm) and most of the straw stands clear of it; the land's own bumps show through | crisp sun, full tree and mountain shadows, godrays, light wind |
| Light flurries | a blanket (55 cm) with many tufts standing through (0.8) | sun still out, a few flakes |
| Steady snowfall | full blanket (60 cm, *depth in snowfall*); fewer, shorter tufts (1) | overcast: the light flattens, shadows fade, the snow goes soft lavender-grey, steady flakes |
| Heavy snow / blizzard | deep (70 cm, 1.35): no tufts, only a few tips stand through, and the land smooths under it | strong wind, driven flakes drawn as dashes, the distance whitens |

The depths and looks are in `WEATHER` (daylight.js), and *Snow cover → settling speed* speeds the
settling up or down.

**Colour.** The palettes were measured from three painted winter references: a midday valley with
mountains, a birch wood with a fox, and a pine wood at golden hour. The references aren't in the
repo. Snow gets its own ramp row, and the Snowfield has its own key at every hour of the time of day:
- **Midday:** snow from slate-lavender shade up to a cream light (never paper white). The straw is
  golden tan, from the first reference's tufts.
- **Morning:** saturated blue-violet shade and a pale gold light, from the birch reference.
- **Evening and sunset:** lilac shade and apricot light, from the pine reference.
- **Night and blue hour:** the same structure, moved toward blue: silver-blue snow in the moonlight, deep blue shade, the straw a dim gold-grey.

The grass is straw, with no clover flowers in winter. The sun stands lower (*winter sun height*),
which lengthens every shadow.

**How the cover lies.**
- **Burial:** the blades sink into the snow, drifts first and hollows last. A blade wholly under the
  snow isn't drawn, so the Snowfield costs less than the Meadow.
- **Tufts:** single plants and loose clusters in the hollows stand through (*tufts standing
  through*), as straw sprigs dot the snow in the first reference. The heavier the weather, the fewer
  stand through and the lower they stand; a blizzard buries them all.
- **Depth shows:** the deeper it lies, the more it smooths the land's own bumps and the more its
  drifts swell. The surface follows the snow's depth, so tufts sit in shallow dips and the drifts
  round over. Where it lies only a few centimetres deep (the tufts' hollows, in clear weather) the
  straw shows through. A mown trench is as deep as a share of the snow there (see *Mowing in snow*).
- **Snow line:** the blades blend into the snow's tone where they meet it, and frost lightens their
  tips (more while it snows).
- **Held by the snow:** a blade, stalk or leaf bends from where it comes out of the snow, not from
  its buried root, and it sways less in the wind and under the cursor the more of it is buried
  (*snow holds the grass*, 0.6: half buried, it keeps 70% of its lean, over half its length).

The snow's tone comes from the land's slope, broad drifts (a slow noise baked beside the paint
map) and shade. Shadows on snow shift down its own ramp toward blue; they never darken toward black.

**Shadows of what's off the field.** There's no foliage. Instead, the cloud-shadow bake also casts:
- **A forest:** a seeded ring of 48 pines and birches 40–56 m out, as soft trunk stripes, tiered
  pine cones and lacy birch crowns.
- **A mountain skyline:** peaks to the south-west and south-east. Their shadow edge sweeps across
  the field in the morning and around noon, and the low western hills let the evening gold in.

The shadow lengths follow the sun: crown shadows near the centre at midday, long trunk shadows
streaking across at low sun. They fade under cloud.

**Snowfall.** The snow moves the way the Dunes' sand does. Flakes are small instanced dashes, each
drawn along its flight. Most are borne along by the wind, drifting down slowly and swirling as they
go. The rest is snow the wind lifts off the surface, skimming low in long hops. Some always skims,
even when it's clear; a blizzard drives far more of both, faster. They are lit near the top of the
snow's ramp and fogged to the sky. Those near the lens thin out, so the blur doesn't blow them up
into discs.

**Mowing in snow.** A stroke clears a path: packed snow, with the tufts' cut straw standing out of it, and the snow splashes
(*snow thrown up*) alongside the clippings (fewer and shorter grass tops fly, since only the tufts stand above the
snow). Snow doesn't splash as sand does (*The sand splash*): most of it packs down where it is, and what flies
(`emitSnow`) is powder, which billows out low, hangs a second or two and drifts off on the wind; loose crystals, which
the air stops at once and which sink slowly; and a few lumps broken off the rim, which lie on the snow a while. All of it
lands on the hollow's floor as it is now (`floorAt`), so what lies where the next stroke cuts goes down with the snow; loose
straw slides off the steep sides to their foot. The Dunes' grains land the same way.

The path is a real hollow, 40% as deep as the snow lying there (*mown trench*): about 20 cm in a
drift on a clear day, 24 cm in steady snowfall and 28 cm in a blizzard, shallower in the hollows. The ground is
drawn at the snow's surface, so where a path is open each of its pixels follows the view ray down to
the trench's floor or far wall, draws that point, and writes its depth. What is left of the grass stands on the
floor (a little over a fifth of the snow stays there, *snow on its floor*, and hides it but for the tufts), the far
wall hides what is behind it, and the clippings come to rest on the floor or on the
snow. The wall facing the sun catches the light and the other falls into shade. The edge is read
through a soft filter over the mow field, so it curves smoothly instead of following its 4.7 cm
texels. Snow under a load isn't pushed aside, it
[packs down](https://pmc.ncbi.nlm.nih.gov/articles/PMC11368921), and it holds together, so its hollow is not the Dunes'
bowl (*The rake*): a flat packed floor, steep sides under a rounded shoulder, a rim that has broken a little unevenly,
hardly any lip, and nothing running down a slope into it. A wall too thin to stand between two strokes breaks down at
once. Only the brush cuts the grass, though (the mow field's r): what stood in such a wall, or on the hollow's sides, stays
as it was while the snow sinks round it, and more of it shows. The floor is bluer: ice [takes the red](https://www.gi.alaska.edu/alaska-science-forum/blue-snow-and-ice) out of
light that has come far through it. Where a tuft stood the straw shows through it in soft patches; the sides are clean snow.

**Sparkle.** The flat faces of the snow's crystals flash the sun or the moon at the eye, as the Dunes' grains do (`glint`,
*sparkle*): more of them, since the snow is nearly white already, faintly in the shade too, and few by night.

The snow is cleared exactly where the grass is cut, blade by blade, so no uncut grass stands bare
along a stroke's edge. What was cut regrows only as the snow fills back over it, so an open path
keeps its stubble. The trench work runs only while a path is open, and only on pixels near one:
the ground then switches to a material that writes its own depth, and back once the snow has filled
the path in. In the game view a fresh pair of strokes measured 5.1 ms a frame against 5.0 ms unmown.
The path fills back in on the snowfall's own clock: over about 40 s in steady snowfall (*mown path
fills in*), faster in a blizzard, and hardly at all while it's clear.

**Cost.** In the editor view: Meadow 4.8 ms; Snowfield 3.5–3.8 ms in every weather, because the
buried blades are skipped.

The panel's *Map* tab holds every setting. For stills: `__paint.setMap('snow')`,
`__paint.weather(key, settle)` (settle jumps straight to that weather's cover and look) and
`__paint.coverTo(c)`.

## The Dunes (a third map)
**Map** (`M`) goes on from the Snowfield to the Dunes; `?map=desert` (or `?map=dunes`) opens straight
into them. Like the Snowfield, they are their own stretch of country and start afresh on each visit.
The Meadow and the Snowfield are unchanged: every sand path is gated on a uniform that is 0 there, and
the identity check shows 0 pixels changed on both.

**The land.** Soft ridges of sand up to 1.2 m tall, about 7.6 m apart, lying across the wind (the same 25° as the wind),
bending, forking and running together (`duneAt` in shaders.js, mirrored as `duneH` in fields.js; both read `DUNE`:
keep the two in step). They are small for dunes on purpose: the game's camera sees some 8–10 m of ground, and dunes
18 m apart, as they were, showed in it only as flat bands of light and shade.

- *Where they lie.* One ridge after another downwind (`duneRidge`). Each has its own crest line, which sweeps slowly from
  side to side, and its own height, which comes and goes along it. Every other one swings over to join its neighbour now
  and then and parts from it again farther on, so ridges fork and the ground between them widens and closes.
- *Across a dune* the sand climbs from the flat on one smooth curve to the crest, and falls on a softer one, steepest
  just under the crest (the brow), with a third of the steep fall dry sand rests at (32°) mixed in.
- *Where two meet* they melt into one smooth valley. (Filled in only near the crease, it had a small flat ledge there,
  which caught the light as a thin double line along the crests.)
- *The hollows between* sink a little toward the dunes' feet and are gently uneven (`DIP`, `BAYS`): rain gathers there.
- *Their shade* comes on little by little as a slope turns from a low sun, and is lighter than a cast shadow (`DUSK`,
  `SHADE`): in one flat dark tone a rounded side looked like a pit.

The camera rides over the dunes: it lifts softly to keep 1.2 m above the sand under it. The land is baked twice as fine
here as on the other maps (12.5 cm), or a brink that crosses the texels at a slant beads and its shadow scallops.

**The sand.** The sand has its own ramp row, and its tone comes from the slope to the sun. Lit faces
go gold, lee faces and low ground slides down the ramp into a warm umber, never toward black, white or purple:
snow is the map that is white in the light and blue in the shade. Its surface comes from two tiles drawn
when the map is first opened (`grain.js`): fine grain with slow blotches, and faint **wind ripples** (*Sand → wind ripples*) across the
wind, crisp and forked, which run up the windward side and stop at the brink, and catch the light by their own
slope. The steep faces are smooth, but for a few broad, soft tongues where sand has slid (`slideAt`); the fine
streaks that used to run down them read as fur. A few facets glint in the light's colour (`sparkle`). They all
fade out where a pixel grows too big to hold them. A slope that turns away from a low sun goes over into its own
shade softly, by how squarely it faces the light (the end of `sandTone`), and the shade on a steep side is lifted a
little by the light off the sand across from it.

What the shape goes by: across the wind, dunes run in long joined ridges, with lakes between
them in the rainy season; the windward side is
about 6° on average and the slip face 34° ([Lençóis dunes, measured](https://arxiv.org/pdf/cond-mat/0410178); ours climb
more steeply, 11°, to keep their form at this size); the
windward side is one smooth curve ([Kroy et al.](https://arxiv.org/abs/cond-mat/0501152)), and only a heap over a
certain size has a slip face at all ([Kroy et al.](https://arxiv.org/pdf/cond-mat/0101380)); crest lines end, join and
fork ([Ewing](https://repositories.lib.utexas.edu/items/1398fab1-adab-47eb-bb61-2afe70ee7412)); a slip face is smooth,
with a few slide tongues
([a Namib dune, NASA](https://science.nasa.gov/photojournal/slip-face-on-downwind-side-of-namib-sand-dune-on-mars),
[Pelletier 2015](https://openaccess.city.ac.uk/id/eprint/12538/)); ripples are the windward side's
([Scientific American](https://www.scientificamerican.com/article/why-do-regular-wavelike-s/)).

**The dune grass.** Marram (Stormgrass) grows only on the low ground between the dunes and at the
feet of the low ones. It stands in round tussocks with bare sand between, sunk into the sand it grows
through, and thins to nothing on the crests and slopes. The blades are the Meadow's; what is baked is where
they stand (`coverBakeFrag`, a window of 56 m at 5.5 cm): how high each tussock is, the low mound of sand it
holds, the hollow round its foot and the tail of sand in its lee. It is olive green, drying to straw in the
light, with pale straw heads. There are no flowers in the desert. Sown plants still grow anywhere on the sand. Clover keeps
its meadow height here and on the Snowfield: it spreads over the sand or snow (sunk 2 cm at most)
rather than standing in it as the straw and dune grass do, so it stays in view. The sand holds
the grass as snow does (*sand holds the grass*): it bends from the surface and sways less the deeper
it stands, so in a sandstorm the deep-buried bunches stir far less than the wind alone would drive them.

**The rake.** A left-drag cuts any grass it crosses (clippings fly, and the sand splashes) and scoops out a
real groove 17 cm deep (*Raking → groove depth*; 13 cm in calm, settled sand, 21 cm in a sandstorm's
loose drifts), traced into the ground the same way as a mown path
through snow (see *Mowing in snow*). What is left of the grass stands on the groove's floor, dug out of the sand it stood in, and the clippings come to
rest in it. Its section is a bowl, not a trench: dry sand slumps to about 34° whatever is dug in it, so the sides
slope in from a fifth past the brush to a rounded floor (about 25° at their steepest at 17 cm), with a low lip round
the rim that only the light sees. The mow field holds no depth, only when a spot was cut, so each stamp is dated
further back toward its rim (`rakeStampFrag`), and the groove fills in from its edges. Where strokes run side by side,
the ridge between them slumps for a moment after (`slumpFrag`): a spot with lower ground on two opposite sides sinks
to it, so a patch raked over and over ends as one smooth hollow. Untouched sand wider than about half a metre stays. On a slope the hole follows the slope (`dipHit` traces it against
the land's own lie, not the level): its upper side reaches further up, since the sand above runs down into it, most of
the lip lies below, and the splash leans out from the face. Its edge
is read through the same soft filter, and the mow field is stamped every 4 cm along a stroke, so the
rim runs smoothly rather than in steps or scallops. Where the wind ripples run up to the rim, its top
edge waves with them. One wall is in light and the other in a softened lavender shade. The wind fills it
back in on the weather's clock: over about 40 s when breezy, about 13 s in a sandstorm, a minute and
a half in a dust haze, and over ten minutes when calm.

**The sand splash** (`sandsplash.js`, `sandVert`; *Raking → sand thrown up*). Struck sand throws up a thin curtain of
grains that opens outward like the crown of a splash in water, breaks into streams, and falls as loose grains, each on
its own arc ([1](https://arxiv.org/html/2507.11691v1), [2](https://pubs.rsc.org/en/content/articlehtml/2024/sm/d4sm00386a)).
A tap throws it all round from the hole's rim; a stroke, off its front and sides. It is three things: streams (soft
ribbons that fray into threads), some 2,600 grains a tap a few mm across, and a little dust that drifts off on the
wind. Wet sand comes up lower, in fewer, coarser crumbs with no dust. Under a puddle the water splashes instead.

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
rose at sunset, dusky blue at night.

**Shadows of what's off the field.** The desert sky is clear, so there are no cloud shadows, tree
shadows or godrays. The shadow bake casts three things instead:
- **The dunes' own shadows:** a short march over the height field toward the sun, so slip faces and
  hollows fill with umber as the sun drops, and soften with the distance they fall.
- **A mesa:** a long flat-topped cliff 26 m tall, 42 m off toward the noon sun's side, its ends
  falling away in talus. Its hard-edged shadow covers the field at sunrise and sweeps off it by about
  9 am.
- **A range of tall dunes:** about 110 m off all round. Their scalloped shadow edge comes in with the
  low evening sun.

*Dune shadows* in the panel sets each one's depth.

**The tussocks' shadows.** Each tussock throws its shadow on the sand: long fingers of single leaves in a
low sun, closing to one mass at its foot, and the same by moonlight. Near the focus they are the plants' own
(*The plants' own shadows on open ground*, above). Farther off, for every texel of the light field within 24 m
`tuftsOver` walks toward the sun over the tussocks and keeps how far that point lies under their tops, and the
sand there is shaded by that mass (`tuftShade`). Before, streaks from a noise picture stood in for the leaves everywhere:
they didn't match the plants or move with them, and young plants threw none.

**Light in the air** (`airFrag`, *The Dunes' light in the air*). A thin haze lies low over the sand and glows
where the sun or the moon reaches it, more looking toward the light, so the pools of light rise off the
ground. It is walked at a quarter of the resolution, in the same light field as the ground, so the dunes'
shadows cut it, and smoothed. It lies over the picture and takes nothing from it: the sun, its direction and
the shadows it throws are the other maps'. Dust and cloud leave it less direct light, and before the sun
is up it is only the sky's.

**The film finish** (`film`, *The Dunes' film finish*). Here the picture is graded as film is: the darks lean
toward the hour's shade colour and the lights toward its light (*split tone*), a gentle contrast, lights
that roll off into cream rather than white, a slow drift of hue over the land, and a glow on the side of the
frame toward the sun. Each hour brings its own colours and amounts. The other maps keep the plain finish,
which the switch *film finish* gives the Dunes too.

**Grains.** Wind-blown sand uses the snowflakes' instancing. Most grains hop in short arcs
(saltation, 0.5–1.7 m long) close over the sand's surface. A share fly high as dust in a haze or
storm. They are drawn in the sand's tones, as short streaks along their path. The hopping ones go no further than a
brink, and hardly show in the shade. Wet sand doesn't blow.

**Colour.** The first palette was a painter's: cream sand with lavender and violet shade, from how painters
and desert photographers describe dune light (the sources below). In the game it read as snow. So the sand
keeps its own colour in the shade, as light bounced off the sand all round leaves it (the sky's own light
on this map is turned down to 0.4 for the same reason):
- Midday is pale gold over a brown shade, low in contrast.
- The low sun of the golden hours carves the dunes with long shadows and carries the most colour and
  contrast: honey and amber lights against a rust-brown shade, the evening redder than the morning.
- After sunset a dusky teal takes everything over, with pale moonlit sand.
- Stylised desert scenes keep to a few warm sand tones with cool shadows and soft gradients, which is
  this style's narrow brightness band already.

The keys are `DESERT` in daylight.js, at hours of their own: more of them round sunset, where the light turns
fastest. The sand ramp never reaches paper white.

Sources: [colour temperature (Draw Paint Academy)](https://drawpaintacademy.com/a-lesson-on-color-temperature/),
[painting sand dunes (CY Paint)](https://cypaint.com/article/how-to-paint-sand-dunes-and-sea-oats),
[desert dunes, topography and light (BudgetPixel)](https://budgetpixel.com/blog/how-to-compose-desert-dune-landscapes-sand-topography-and-light-shifts),
[desert photography (DesertUSA)](https://www.desertusa.com/photography/photography-3.html),
[desert photography tips (Adorama)](https://www.adorama.com/alc/desert-photography-tips-to-capture-the-magic/),
[a stylised desert scene (80.lv)](https://80.lv/articles/working-on-a-stylized-desert-scene-in-unity/).

**Digging by a puddle.** To the water a raked groove is lower ground (`DUG` in shaders.js, the same field and soft
filter as the groove itself): raked beside a puddle, it fills over about a second, as far up as its floor lies below the
water's level; the shoreline, the wet sand, the rain's rings and splashes and the cursor's wake all go by it. As the
puddles dry the grooves empty last, and dug sand holds no water while there are none. The last of a puddle sinks away through the lowest ground
(`poolLevel`) and the damp follows it down, so the dry sand keeps no mark of it.

**Rain and its puddles.** The Dunes open dry, and stay dry in calm, breezy, dust haze and sandstorm
weather. Three rains follow them in the Weather list: *drizzle*, *rain* and *downpour*. Each brings grey
cloud, drops the wind, greys the distance toward the hour's rain mist, wets the sand drop by drop, and draws
streaks (a cool grey a little darker than the sand they fall over), splashes and rings on
the water, as on the Marsh, lighter or heavier.

*What rain does to the sand* (`rainedOn`, `dropsLanding` in shaders.js; `stepDamp` in main.js):

- *A drop lands:* a small dab of wet opens out where it struck, inside a pale ring that is gone in a moment, and a few
  grains of sand jump. It fades into the marks around it in a second or two.
- *The sand darkens dab by dab.* Each is a small, soft, flat dab in one of a few tones, as a brush would leave it, with
  no rim or relief (pits lit from the side looked too real for this picture). They come up one by one and crowd together
  till all the sand is dark: in about 6 s in a downpour, 11 s in rain, 45 s in a drizzle. Their order, tone and shape
  are one tile (`createPits` in grain.js, 2 m, laid twice at different angles so no pattern repeats). Soaked sand is
  darker and greyer, with the ripples half beaten flat, and has a dull gleam of the sky low down.
- *It dries from the crests down,* in soft patches, the low ground and the water's edge last (a little slower than the
  puddles: 1.2 × *puddles dry after*). The wind draws the ripples again in about 50 s of breeze,
  more slowly in calm.

Why wet sand is darker: [Twomey et al.](https://opg.optica.org/abstract.cfm?URI=ao-25-3-431),
[Lekner and Dorf](https://www.wgtn.ac.nz/scps/staff/pdf/darkerwhenwet.pdf).

Once the sand is soaked, rain fills the lowest ground with puddles, as it does between real dunes
([Lençóis Maranhenses, NASA](https://science.nasa.gov/earth/earth-observatory/the-paradox-of-lencois-maranhenses-national-park/)):

- *When.* Not at once: rain sinks into dry sand first, and stands only when the ground can take no more
  ([Kyoto University](https://repository.kulib.kyoto-u.ac.jp/dspace/bitstream/2433/124924/1/b34p2n305p03.pdf)). So all
  the sand darkens, soaks a while longer (*sand soaks before puddles*, 20 s of downpour), and then the water rises: from
  about 25 s into a downpour and 50 s into steady rain. A drizzle only wets the sand.
- *Where.* Wherever the land is lowest: the long hollows between the ridges, so the pools lie along the dunes' feet, with small
  bays in their shores. The map opens beside one such place.
- *How much.* 20% of the land in rain and 30% in a downpour (`pool` in `DUST`), measured on arrival over 96 m of it
  rather than over what is in view. In a downpour they fill the hollows from one dune's foot to the
  next, the larger ones over 200 m² and about 14 cm deep. They fill in about *puddles fill in a
  downpour* (45 s) and dry once it stops (from a downpour's in about *puddles dry after*, 60 s of clear sun; slower
  under cloud or dust), easing softly in and out (`stepOasis`).
- *The water* is the Marsh's (the same pass): clear turquoise over a pale sandy bed, its own ramp row
  taking the Marsh's at that hour. The wind roughens it, dust and cloud dull it, flying sand dimples it.
  Its edge is the Marsh's too (*The water's edge*, under the Marsh): clear over the wet sand, with a
  faint glint along it that barely shimmers, and the wet sand's band over it ragged at its top. A puddle here is only
  centimetres deep, so its colour and its mirror thin out to plain wet sand at the edge, and the light patterns, the
  sun's image, its stars and the clouds' are turned well down: on so little water each was one pale blot.
- *The grass* stays the dry dune grass. It grows in broad, ragged patches on the low ground, thinning
  out up the slopes, and within them in tussocks, close-set where it grows best and scattered where it
  barely does (`duneVeg`). The lowest ground, where the water stands, is bare (`setBare` in fields.js), but for some at the pools' rims. The grass within
  a few centimetres over the line the water reached turns a little greener while it stands, and back some while after it
  has gone. No reeds grow here.
- *Drying*, the sand stays damp and dark below the line the water stood at, drying a minute or two
  behind it. While no puddle stands and it isn't raining, the water pass and its reflection are skipped.

`node scripts/oasisclip.mjs` records the cycle (dry dunes, drizzle, rain, downpour, drying) to
`.shots/oasis-rain.mp4`, with shorter soak, fill and dry times (2 s, 14 s and 18 s). It sets `state.held`, which
keeps the page's own loop off the weather so only `__paint.step()` moves it. It takes about 10 minutes
here (about 2.5 frames a second), and its first second is the camera settling, which can be trimmed.
Seed stalks, trefoils and flowers are no longer drawn under water on the Marsh and the Stream.

**Cost.** See *Frame time* below: with the shadows, the air and the finish it draws in 4.6 ms a frame, less than it
did without them, for the geometry shader that is gone. The dunes' shape costs nothing measurable dry, and the rain's
marks and puddles about 0.9 ms in a downpour with a puddle in view. Most of the sand buries its blades, which are skipped.

The panel's *Map* tab holds every setting. For stills: `__paint.setMap('desert')`,
`__paint.weather(key, settle)` and `__paint.sand` (the weather's eased state and the groove clock).

## The Marsh (a fourth map)
**Map** (`M`) goes on from the Dunes to the Marsh; `?map=marsh` opens straight into it. It is its own
stretch of country and starts afresh on each visit, like the others. The Meadow, the Snowfield and the
Dunes are unchanged: every water path is gated on a uniform that is 0 there (*Where it stands* below has
the check).

*All four stages*: the land, the water, its level and its reflections (1); the rain: streaks in the
air, splashes, drop rings on the water, wet grass, mist and veils of rain far
off (2); reed beds with cattail heads along the water's edge, and lily pads with water lilies on the
pools (3); the cursor stirring the water, a wake behind a stroke, splash spray and the mower cutting
the reeds (4).

**The land.** Low, nearly flat land with broad hollows (`marshH`: pools about 10-15 m across that run
into each other, gentler rises between them, a little hummocky detail on the banks). The spread is small:
after rain's level and a downpour's are about 6 cm apart here, so a few
centimetres of water are metres of shore. Its stretch of noise was picked by a search over the noise
so the focus stands on a shore with about 40% of the view under water, as the camera could then only turn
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
| After rain | 30%: the pools sit low in their hollows | clear sky, full sun and shadows, godrays, still water that mirrors the banks; low mist lying over the water |
| Drizzle (the default) | 40% | the sun softens, a little haze; a few short, slow streaks and a ring here and there on the water |
| Steady rain | 50% | overcast: flat light, shadows fade, the water greys toward steel and is ringed all over, the distance mists over |
| Downpour | 60%: the water spreads out over the grass | the light flattens most, dense streaks slant in a strong wind, the water is pocked all over, splashes leaping from it and off the grass tops, the grass shivering under the drops and darkest, veils of rain far off |

The level eases to the new weather's within about 15 s (*Water → rise and fall*), so pools spread
into the grass and low islands go under. The camera rides the water where it stands over the land. The
weathers are `RAIN` in daylight.js.

**Grass and water.** Nothing grows below the pools' lowest level (after rain's): their beds are bare
silt. Over a band from 6 cm above that level to 3 cm below it the grass thins clump by clump (by each
clump's hash), so the shoreline is ragged and a few clumps stand out into the shallows. Above it the grass
grows as on the Meadow and simply stands in the water when the level rises, so a flooded meadow shows
water between its blades. The ground at the water is wet (see *Wet ground at the water* below). The
grass is the Meadow's ramp at every hour, turned 9° toward the water's teal in OKLab and a touch richer
and lower (`marshGrass`).

**The water** (`waterFrag`) is drawn over the finished scene, before the blur. Each pixel's view ray
meets the water plane in closed form; where the scene behind the pixel lies under it, the ray crossed
water first. The look follows stylized pond references (a pale shore, a saturated green-turquoise shelf and a dark
teal middle, a surface broken into blotches of light, crisp sparkles, and shade lying as darkly on the
water as on the grass), and how such water is usually built: colour from the water's depth, foam at the
contact with the bank, two drifting ripple layers thresholded into tones, and specular glints.
- *Deep enough to show it.* The Marsh's pools fall away under their lowest line (-0.18 m, under the water
  at its lowest; `marshH`), softly at first, so they shelve from the shallows to about a metre in the
  middle. Their water levels go by the share of the land each leaves under water, so they do not change.
  The Stream's channel is 45 to 65 cm deep, deepest in the bends (see *The land* there).
- *Its colour by depth* (the vertical depth, so it holds still as the view turns): pale jade over the
  first centimetres, a full green-turquoise over the shelf, a dark teal in the deep middle, all from the
  hour's water ramp. What lies under it (the bed, flooded stems) shows through, the water taking
  the reds first and the blues last (*water closes over*, 3 per metre). Over the first hand's breadth it
  is clear as glass, so the bed lies plain to see along the banks, and its colour closes over it toward
  the deep middle. The bed is looked up where the surface's tilt bends the ray (refraction), except where
  that would land on something over the water: by about half the slope it meets, so a stone's edge sways
  and keeps its shape. (It was 1.8 times the slope, which folded every stone over into rings.)
- *Shade.* The light the water scatters back is the sun's, so in the shade of the leaves overhead (and
  under cloud, and at night) it falls away to a dark blue-green, while what the water mirrors stays. A
  shadow lies across the water as clearly as across the grass, and the blotches show grey-blue on dark
  there, as in the reference.
- *On it:* a planar reflection (`renderReflection` in main.js). Each frame the scene is drawn a second
  time, at half resolution, from the camera's mirror image under the water's surface. That camera's near
  plane is tilted onto the surface (an oblique near plane), so nothing under the water gets in, and what
  floats in the surface (lily pads, clippings) is left out. The water pass looks it up where its rippled
  reflection carries each ray 1.4 m on (once 2.5 m, which broke thin reeds into wiggling ladders), so the
  ripples bend it, then smears it down a little (`reflSmear`). Where it meets no land it shows the sky: the
  haze at the horizon, the sky overhead higher up, a few thin clouds drifting (mirrored as in calmer water, a
  third of the ripples' tilt, and gone where a ripple would squeeze their strokes to a pixel or two: they came back
  as dotted hairlines round the ripples, plainest at night), and the sun's glow on its own side
  (*The sun, the moon and the sky*, above), which with the sun low lies over the water as far as the
  foreground when the view looks toward it, and not when it looks away. The land and reeds it mirrors hold
  stronger than the sky (`uReflK`). This replaced a trace through the screen's own image, which could
  mirror only what was on screen.
- *How much it mirrors:* face-on it is faint (*mirror face-on* 0.16), so the near water shows its colour,
  and it grows toward a grazing view (0.92), so the far water is mostly sky. It holds right up to the
  bank, as a mirror does however shallow the water, so a grassy bank's dark image lies in the water
  beside it. (It faded out over the last few centimetres, which left the edge all pale bed.)
- *Blotches of light* (`patchH`; *blotches of light on the surface*): the surface carries broad ripples
  (about 0.4-0.7 m; two layers of soft noise drifting against each other, as two panned ripple maps do,
  warped so their crests curl, with a finer layer to fray them), and its faces slope up to about 1 in 8.
  The light is read off that slope: a face tilted away from the eye mirrors the sky lower down, nearer
  the bright horizon, and one tilted toward it the deeper sky overhead. How far each face lowers the
  mirrored ray is cut into three tones: the blotches, their palest faces, and the troughs (a shade
  deeper). So the blotches are the water's own faces: they follow its shape, shift as the view turns, and
  every tilt counts (the wind's ripples, rain rings, the cursor's wake), while the bed and what the water
  mirrors bend with the same faces (*reflections broken by the blotches*). Like any reflection they hold
  strongest toward a grazing view and fade looking down into the water near the eye. Their edges are
  crisp but a pixel or two soft, to sit with the soft grass and the depth of field. In the sun they also
  take the water's own light, so they read as a lighter green rather than grey. They soften in rain and
  with the sun low (so a sunset's warm sky lies over the water in washes, not a dappling of pink on
  green), and where they would be finer than a few pixels they flatten out. They were once cut out of the
  ripples' height at a threshold and laid over a surface that took only a trace of the slope: light
  shapes painted on, which stayed put as the view turned and bent nothing they lay over. Before that,
  painted strokes (`strokesAt`) and thin white ripple lines (`rippleLines`). They cost about 1 fps here.
- *Ripples* run downwind, longer across the wind than along it, over a slow swell; wind slicks drifting
  downwind are rougher. They bend the bed and the mirror and place the sparkles; they fade into the
  distance, where they would only shimmer.
- *Sun:* hard little highlights where the faces turn the sun to the eye, and in them the sun glinting
  (*sun glints on the water*; `sunStars` in compositeFrag): stars of light, a bright core, a soft glow and
  four short upright rays, each flashing a moment at a spot and then at another. They show only on those
  highlights and only in direct sunlight. The water pass marks each pixel by how squarely it mirrors the
  sun (from where the highlight starts), in the sun: not in a tree's or a cloud's shade, under rain cloud,
  at night, or where the reflection shows the bank. The mark goes out in its alpha, as 1 minus the mark,
  so the Stream's foam and leaves and the rain, drawn over the water after it, hide it where they cover
  it. The final pass picks a spot in each 40 px cell of the screen now and then and draws a star there
  only if that spot is marked (*sun glints on the water* below 1 skips some, and above it the cells are
  smaller, so 2 has twice as many): larger the more squarely it mirrors the sun, smaller far off, none past
  about 30 m or where the picture is blurred. So they twinkle along the sun's path when the view looks
  toward the sun, and there are none when it looks away.
- *The path of light* the sun or moon lays on the water toward the eye (*sun and moon path on water*). A
  ripple mirrors the light to the eye where its face is tilted half way between the two, and the ripples
  tilt every way up to a few degrees, more in the wind. So the light spreads along the line to the sun, longer
  and narrower the lower it stands (Cox and Munk's sun glitter). By day it comes in only as the sun gets low
  (below about 25°), as a high sun's would bleach the water; at night it is the moon's, pale and blue,
  with the moon itself wavering in still water.
  - Before, stars also flashed over the sunlit grass, the stones and the banks after rain (*drops
    glinting*, `dropGlints`: on any sunlit, bright spot above the water within 32 m), dozens at a time all
    over the picture. They are gone, with their slider and the rain's `glint`. The water's own were round
    points fixed on it, a few anywhere on the water and faint ones in shade; before those, screen-fixed
    points scattered evenly over it (which read as dust), and before them stars and the sun's path in
    dashes. A first try at these stars placed their spots on the water, each lit by its own tilt, but
    reading the ripples again at every pixel near a spot cost up to 1 ms a frame facing the sun on the
    Stream; marking the highlights in the water pass and drawing the stars in the final pass costs about
    0.03 ms.
- *Foam blown onto the banks* (*foam blown to the banks*; the Marsh): a
  pond's foam and scum drift downwind and gather against the bank the wind blows onto, so foam lies only
  there, in patches (out to about 25 cm where most has piled up, more in a stronger wind, none between
  them, so never a line along the bank) that drift along with the wind. Each is packed bubbles
  (`foamLace`): near white, shaded a little toward each bubble's rim, here and there one burst open
  where the water shows (a coarser grid gives the larger openings); thick and thin in streaks along the
  wind, as it lays foam out in windrows; frayed toward the open water. It is never still: where it meets
  the bank it rides the wavelets in and out with the waterline (*The water's edge*, below); all of it
  jostles a few centimetres to and fro and creeps downwind (along a shore the wind runs along; into one
  it blows onto, where it breaks up at the waterline); its patches grow, shrink, split and join over a
  quarter of a minute or so, each part in its own time; its outer edge frays and mends; its bubbles
  burst, stay open a few seconds and close up, a fresh pick of them each time; and a few loose flecks
  drift in to it, each lasting a few seconds. Where it is thin it is clusters of bubbles with clear water
  between them, not a film the bed shows through (which read as a grey smear once it moved). (It stood
  still: its bubbles and ragged edge were fixed to the ground, and its patches crept 3 cm a second.)
  And as a patch passes its height its bubbles pop: it opens into clusters, then single bubbles, then
  clear water.
  Every other bank meets the water
  clear: the ground above it wet and darker, a faint broken glint along the waterline (below). It was
  a thin white line along every bank, all the way round, with a fainter one lapping out from it, and its
  lace a net of bright films round dark holes, which read as a doily. The Stream has none: what floats
  on it goes where its current takes it.
- *The water's edge* (the start of `waterFrag`'s main). The waterline is where the land's own height
  passes the level: read from the terrain where each pixel's ray meets the water, not from where the
  ground's mesh crosses it. The mesh is a grid of triangles 10-40 cm across, so the water was cut along
  it in straight runs that zigzagged where their diagonals cross a bank, and in or out by the whole
  pixel, so it stepped along every pixel too: a hard, jagged edge. Now the distance to the waterline
  (across the land, m, with a few centimetres of wobble so it is not a contour line) is turned into
  pixels by its slope on the screen, and the water covers each pixel by that share, so the edge is
  smooth. Where the mesh stands a little over the land's own height (within a centimetre of it, and a
  couple of centimetres over the level) the water still covers it; a stone or a blade standing over the water hides it.
  The water is clear to the very edge, where the wet bed shows through. (There was a pale veil over its
  first 10 cm, which read as a milky band cut off hard at the bank.) And it laps (*waterline laps in and
  out*; 0 still): small waves run up the bank and drain back (swash and backwash), so the waterline comes
  and goes, about once a second in sets of larger and smaller waves. On a pond and a puddle they come in
  with the wind, on the shores it blows onto, a few millimetres up the bank (more as it blows harder, a
  little more in rain), which on a gentle bank is a few centimetres across it (6 at most); on the Stream
  its riffles lift the edge a millimetre or so as they run down along it (3 cm at most across the bank).
  It is worked out only within 25 cm of the waterline.
- *The waterline's glint* (*glint along the waterline*; 1 is faint, a third of the way to white at
  most): a thin, broken line of light where the water meets the land, as the wet edge and the little
  curve of water drawn up onto it (its meniscus) catch the sky. At a bank across the water that curve
  tilts the surface toward the eye, so it mirrors the sky higher up while the water just out from it
  mirrors the bank: a thin light line between the bank and its dark image, as painters draw it. About two
  pixels wide wherever it is, a little brighter where the bank faces the sun, dimmer in shade, in the
  sky's own colour at dusk, gone far off (where it would only outline the water) and wherever grass
  overhangs the water. It comes in pieces that come and go, each lasting a second or two (less as the
  wind or the current gets up), so the line is never the same twice (`wNoiseT`: noise that changes as
  time goes on), and they ride the lapping edge: brightest as a wavelet runs up the bank (a fresh film
  of water at its front), dimmer as it drains back, some brighter than others. On the Stream they slide
  down along its banks with the slow water there (see *Glints carried* under the Stream), more of them where it
  runs faster; on a pond and a puddle the wind carries them along its shores, more of them on the
  shores it blows onto and as it blows harder, livelier in rain (and on the Dunes when blown sand
  dimples the water). (On the Dunes' pools they stood nearly still, and on a pond they only slid.) It
  runs round the rocks too, along their own waterline.
- *Wet ground at the water* (*wet ground at the water*; groundFrag and grassVert): darker and richer in
  colour for a band a few centimetres over the water (4-10 cm, ragged at its top, where splashes and the
  damp creeping up reach unevenly), the shore's pebbles and mud as much as the grass's ground, with a
  faint sheen of the sky most seen at a slant; and on under the water a little way, so the edge of the
  bed in the clear shallows goes on from it, while further out the bed keeps its own colour. The grass
  standing at the water is a touch darker at its feet. (It was only on the grass's ground, hidden under
  the grass, and darker by going greyer; the shore's pebbles stood pale and dry right down to the water.)
- *The bed* (`bedAt` in groundFrag; *stones on the bed*, *algae on the bed*): silt, with stones half
  buried in it round the pools' rims: see [The bed under the water](#the-bed-under-the-water).
- *Sunlight on the bed* (`caustics`; *sunlight on the bed*): soft, broad webs of light in the sunny
  shallows (the borders of cells whose points wander on circles, in two warped layers), in pieces that
  come and go, never the whole net; none in shade, under rain cloud, at night or as the sun sets.
- *What it mirrors is drawn toward the middle tones*: the sunlit tips of the grass come back darker and
  greener. (Each ripple's image of the bank wore a bright yellow rim.)
- *Painted, not photographed:* detail finer than a couple of pixels on the water (fine ripples, far
  rings, the blotches) fades out by each pixel's width there (`fw`), so the far water stays calm instead
  of shimmering into a grid.
- *The margin* (`uTurf`, `inland` in shaders.js; also the Stream's banks): how the land goes over into the water. Before, the sward stood at
  full height to its last blade, each blade ending in a dark blue point on pale sand with no shade round it, so the grass looked stuck into the ground.
  - *The grass steps down* (*grass steps down*): over the last metre or so the blades get shorter and as much
    narrower (short wide ones were chips), each clump its own way, and lean out over the water. It goes by the distance to the
    edge, not by the land's height: on the Marsh's flats a few centimetres of height are metres.
  - *Their feet* turn to the withered ramp's brown instead of the ramp's deep blue, and the reeds' too, which also come out of the bed narrower.
  - *Shade* (*shade under it*): the ground darkens under the grass's lip and out over about 40 cm of bed, and round single tufts and
    reeds (a very soft look at the plants' own shadow map, one texture read).
  - *The ground* goes from the grass through soft patches of moss (*moss on the bank*) and dark silt to the pale bed.
  - *Where it is mown* the shade eases and the moss closes up: bright stubble on nearly black soil read as confetti.
  - *Clover* sown across the edge no longer grows out in the water (its leaves never asked whether there was a pool).
  - *Slack water:* the ripples die down over the last 80 cm, so the bank's dark image breaks up less into loose dark lashes (a few are left, fainter).
  - Cost against the version before (RTX 4070 laptop, 1920×1080, 6 m): Marsh 9.8 → 10.2 ms a frame, Stream 11.3 → 11.8.
  - Sources: painters darken the bank's lip and let the grass's strokes hang over the water ([Clip Studio](https://tips.clip-studio.com/en-us/articles/1310),
    [Skillshare](https://www.skillshare.com/en/classes/paint-an-expressive-river-landscape-in-watercolor/216425854)); games give a blade's foot the ground's
    colour and darken the ground under it ([hexaquo](https://hexaquo.at/pages/grass-rendering-series-part-2-full-geometry-grass-in-godot/),
    [Apart](https://sites.google.com/view/benjaminbillard-portfolio/visual-effects/grass-shader)); small plants grow on the zone the water rises over,
    the tall ones just beyond ([Shropshire Wildlife Trust](https://www.shropshirewildlifetrust.org.uk/node/2725)).
- *Rocks along the shores* (`rocks.js`; *stones on the banks*, how many): families of worn boulders, the
  same as the Stream's; see [The rocks](#the-rocks). (They were single stones, one every 55 cm or so: a
  sphere pushed out of round and flattened, smooth all over, with the grass standing through them.)
- The Marsh opens in *after rain* (once drizzle), whose sun shows all of this; its mist is halved, as
  it hazed the clear water. The `MARSH` palette's water ramp leans turquoise at midday and the golden
  hours. Cost (1422×935, game camera): about 0.2 ms more for the scene (the bed, the stones) and 0.2 ms
  more for the water pass.
- *How deep it stands* is read from the land under it (the terrain texture), not from whatever the pixel
  shows behind the surface: a reed's stem just under the surface read as shore, and every stem wore a pale
  sleeve of the bank's rim and shallow colour. The foam at the bank goes by the *distance* to the
  shore (the depth over the land's slope), so a downpour flooding flat grass a few centimetres deep
  doesn't turn metres of it pale. The cursor's stirred water is damped at 2.5 a second (once 0.8), so its
  rings die out before they fill a pool with a fine, lasting chop.
- Under rain cloud the water greys toward steel. At the golden hours it takes the evening's warm haze and
  reads taupe; that is the palette's (`MARSH` in daylight.js), not the water's mixing.

**The rain** (`RAIN` in daylight.js gives each weather its rain, wetness and mist):
- *Streaks:* up to 4800 drops (*rain streaks*, a downpour's; fewer in lighter rain) fall in a 20 m box
  around the focus, faster in heavier rain (4 m/s for drizzle's small drops, 8.5 in a downpour) and
  slanting downwind. Each is drawn as a thin streak along its flight, as long as it falls in 1/25 s,
  about a pixel and a half wide wherever it is. They are the snowflakes' quads (`flakeVert`, kind 3),
  drawn after the water's pass (`rainFrag`, so a streak over a pool shows the water behind it, not the
  bare bed), see-through, hidden by hand where the scene's depth stands in front. A painter sets a streak
  against what is behind it, so each takes the water's light over the dark water and shade, and a cool
  grey a little darker than the bright grass over it.
- *Splashes* (*splash droplets*, up to 2400, six to a drop; the last fifth of the flakes' quads, in
  order): they fly from the very drops that ring the water (below), so on the water each ring starts with
  its splash, in the 121 cells of each grid round the focus (13 m across). On the water a crown of five
  droplets is thrown up and out, and from its middle a jet rises a moment later; on the grass the six make
  two smaller sprays off the blade tops, half a period apart, since grass is struck far more often than the
  rings show (on the Dunes' bare sand, low sprays). Each flies as a thrown thing does, falling at g. The
  harder it rains the bigger the drops, so the higher and wider they throw: in drizzle hardly a hop and only
  a few, in a downpour a jet up to 17 cm, a crown reaching 17 cm out, and a hundred or so splashing at once.
  They are painted larger than real ones (two pixels or so across and smeared along their flight), so
  a splash reads as a little burst of dashes from the game camera. Each is a clear bead (`bead`, shaders.js):
  what is behind it, some of the sky's own light, and a glint of the sun or moon on it, so it is pale by day,
  rosy at sunset and a dim blue at night. (They were mixed 85% to white at every hour, so on a misty night
  they stood out as white dashes. The flash where a drop strikes, the mist and the far veils of rain had a
  share of white too, which now goes down with the light.) (They were single droplets hopping a few
  centimetres where no drop had struck, each at a new spot every half second or so, the same in drizzle as
  in a downpour, and on land under the grass tops, where the blades hid them.)
- *Rings on the water* (`dropRings` in waterFrag): in each cell of three offset grids (1.2 m cells) a drop
  lands at its own spot and time, a new spot each time, and a ring runs out from it to about 28 cm and
  fades; how many cells have one goes with the rain (a few in drizzle, nearly all in a downpour). Each
  ring tilts the surface (so it shows in the reflection), its crest catches the light, and where a drop
  has just struck there is a bright dot. In heavier rain the drops are bigger: their rings run deeper,
  and as one strikes a crown flashes out round it (a ring of water thrown up, 5-8 cm, gone within a tenth
  of a second or so) while its splash flies. They are painted larger than real ones so they read from the
  game camera. Past about 20 m, where they would be under a pixel, the rain roughens the water instead.
- *Wet grass:* the rain lowers the grass on its ramp, deeper toward the root (`uRain.x`), and the mud
  everywhere darkens a little.
- *The grass under the rain's weight* (`bladeVert`): from steady rain on (none in drizzle, most in a
  downpour) its blades splay and droop a little under the water on them, and each is struck now and then by
  a drop (more often the harder it rains): knocked down within 30 ms, it springs back, ringing a moment
  (about 3 Hz, gone in half a second), so the sward shivers under a downpour on top of the wind's sway. In
  a downpour about a third more of the grass changes from one frame to the next than with the wind alone.
- *Mist:* low mist lying up to 80 cm over the water, in wisps, by how far the view runs through it: most
  after rain, thinning as the rain gets heavier (the haze takes over).
- *Veils:* in the rain, fine slanting streaks fall in the far distance, lighter, in the haze.

**The plants** (stage 3). Each is drawn only on the Marsh, as a mesh of its own on a tile that wraps
around the focus, like the snow's flakes; the vertex shader places, grows and culls each instance.
- *Reed beds* (`reedVert`, `buildReeds`): a clump every 60 cm or so over a 64 m tile. One stands where
  the land lies from 17 cm under the pools' lowest level (after rain's, so they stand in the shallows) to
  5 cm over it, and where a slow noise has a bed (*reed beds*: how much of that margin they take). Clumps
  thin out toward a bed's edge and come up smaller there. A clump is seven strap leaves arching out, some
  much more than others, 1-2 m tall (*reed height*), and in a share of clumps (*cattail heads*) one or two
  stems with a soft brown head and a fine spike above it. The leaves take the common reed's ramp
  (Rainreed's), darker low down and lighter up the leaf; they sway in the wind, more in gusts, catch the
  godrays and darken a little in the rain. The heads mix the withered straw's ramp with the orange petals'
  low down, a deep rust brown. The water mirrors them like the banks.
- *Lily pads* (`lilyVert`, `lilyFrag`, `buildLilies`; **off for now**: *lily pad colonies* defaults to 0, and 0.5 brings them back): a pad every 50 cm or so over a 60 m tile, where
  the land lies 5 cm or more under the pools' lowest level (water that never dries) and a slow noise has a
  colony (*lily pad colonies*). Each floats just over the water's level, so it rides the level up and down
  with the weather, and turns and drifts a little. A pad (*lily pad radius*, 17 cm, larger and smaller)
  is a disc with its notch cut to the heart, faint veins and a lighter rim. A share of them (*lilies in
  flower*, 20%) carry a water lily: eight outer and six inner pointed petals, cream blushing pink toward
  their tips, round a golden heart. The flowers close in the rain and at night (by the weather's sun and
  the sun's height). The flowers are a second mesh, built only for the pads that may flower.

**The cursor in the water** (stage 4):
- *Stirring and the wake* (`waveSimFrag`, `fields.stepWave`): a height field over a 48 m window around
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
- *Splashes of a stroke* (`splash.js`, `splashVert` / `splashFrag`): drawn through the water, the mower throws
  up thin sheets of it along its front and sides, which rise leaning outward, tear from the top and fall back,
  each shedding a few fine drops and now and then a large one; a tap throws up a crown all round, a few drops
  straight up from its middle and rings that run out. Where a drop lands on the water a small ring opens.
  There is more of it where the water is deeper (up to 10 cm) and the faster the stroke (*splash spray*), and
  it goes by how far the stroke has come, so holding still does nothing. All of a drop's flight is known as it
  leaves, so it is written once and the shader flies it (up to 1200 at a time, drawn with the rain after the
  water's pass). They take the hour's light as the rain's drops do. (The spray was the mower's clippings in a
  pale colour, so a stroke threw angular shards over the water; and on the Dunes a stroke through the rain's
  pools threw up dry sand. Now none comes off the water or the wet sand by it, and less anywhere while it
  rains.) Mowing over the pools' bare beds no longer throws
  up grass clippings, and what is cut on the banks and comes down on the water floats off on it (see *Cuttings*).
- *Cutting the reeds:* the mower cuts a clump off straight across, just over the water where it stands in it. Under the cut its leaves
  and stems stand as they did; what was over it flies, as lengths of its long leaves, bits of stem and whole cattails. It has
  grown back when the grass there has, the heads last.
- A map change or *clear* calms the water.

**Colour.** The water has its own ramp row (`ROW.water`), and the Marsh has its own key at every hour
(`MARSH` in daylight.js): a deep blue-teal through sea green up to the sky's own colour, which at golden
hour turns to gold and at sunset to rose. Each key also holds the silt under the shallows, the sky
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
only on the Marsh; off it, it changed only the clippings' shader and what they land on (both rewritten since: see
*Cuttings*).
The four maps load and switch without errors; no pixel comparison was run for it either. The water's
depth for the blur is the bed's, not the surface's, so a deep pool blurs as if a little farther off.

The panel's *Map* tab holds every setting. For stills: `__paint.setMap('marsh')`,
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
water (green-turquoise over pebbles, its blotches of light, sparkle and reflections; the *Marsh* folder sets
them). The grass is the Meadow's own, and reeds are fewer along its banks.

**The land.** `streamH` (shaders.js, mirrored in fields.js): its course is a sum of three sines in world
x (`streamC`), meandering up to about 50° off its line, its half-width wandering 0.75-1.65 m. The bed is
45 cm deep between the bends and up to 65 cm in them, its deepest line swung toward the outer bank, with a bar
shelving up gently to the inner one (`streamBend`, `streamAcross`), as a creek cuts its bends. The bank rises 28 cm over its first 90 cm, then the
meadow rolls into low hills farther off, never lower than the bank, so the water stands only in the
channel. The level goes by the banks rather than by a share of the land: after rain it is at 0, and it
rises 4 cm a step up to 12 cm in a downpour.

**The current.** It runs toward +x along the course (`streamFlow`): about 0.75 m/s in the middle, faster
in the narrows, slowing toward the banks, and a third faster again in a downpour (*Current → speed*).
- *Its surface follows the current.* It is read in the stream's own frame (`streamFrame`): metres along its
  course and across it (the distance from its centre line), square to each other at every bend, so what
  drifts on it follows the bends and keeps its shape. Along is how far the centre line has run
  (`streamS`, the integral of its length, in closed form to within 1%), plus the slope times the
  distance across, which squares the frame. (Along was world x at first, which stretched everything on
  the water up to 1.7 times along the course at the bends and carried it that much faster there.) It was
  read in the world's axes before that, turned to the current at each pixel, which swirled it against the flow at every bend; the wind's
  ripples and the blotches also drifted downwind, across the current. Now the blotches are its own
  streaks (`streamPatchH`), about three times as long as wide, slowly boiling and steeper where it runs
  fast; the wind's ripples are only a light texture under them; and the blotches,
  the glints and the light on the bed are carried downstream together, as a flow map (each read twice,
  carried for 1.2 s and then started afresh, half a period apart, and the two crossfaded keeping their
  contrast, so faster water never shears it apart).
- *Rocks and white water* (*rocks in the stream*, *white water*). Families of worn boulders at its banks,
  half in the water, and now and then a cluster out in the current: see [The rocks](#the-rocks). The water
  meets each along its true waterline. Only where the current runs fast past one (from 0.4 m/s, fully at
  0.85) does it churn white: short stretches of froth against its upstream face and torn streaks in its lee,
  each boiling up and popping away within a second or two, with clear water between, and a V of light ripple
  lines spreading downstream (`riffles`, from the rocks' field). At
  the banks, where it is slow, there is only the waterline. (The froth never closed, a white line round every rock.) (It was a ring of white round every rock, an
  ellipse whatever the rock's shape.) A downpour covers the lower rocks, and the water boils over them.
- *The current round the rocks* (`flow.js`, on the CPU). The creek's own current, bent by every rock
  that breaks the surface. In front of one it parts as the flow round a cylinder does, so nothing that
  floats can run into a rock or under it. Behind it is a wake: slack, widening as it reaches downstream,
  turning back toward the rock just behind it in a pair of eddies, and swinging from side to side as
  eddies shed off each flank in turn (at the Strouhal frequency). Both are one stream function, so the
  water never piles up or drains away where it should not. Over that come the surface drawing in behind
  each rock (into its eddies, then down the middle of its wake: a foam line), a drift toward the outer
  bank in the bends, and slow eddying (the curl of a drifting noise, stronger in the wakes). The rocks'
  waterlines are the drawn ones: `shapeRock` asks the shape itself (`rim` in stones.js) where the water cuts it. Only
  rocks at least 6 cm in radius there turn the current; smaller ones just hold the flakes off.
- *Foam* (*Current → foam off rocks*). It is churned up only where fast water strikes a rock:
  mostly at its shoulders, some off its face and some torn into its eddies, in clumps of two to four
  flakes strung out along the current. The current carries them round the rock. Some go into its
  eddies and circle there, the rest go off down its wake in a streak. Every flake is popping from the moment it
  is churned up: its bubbles burst one at a time, each leaving a hole where the water shows, its lumps go one
  after another, and what is left thins to a see-through film. Most last 4 to 12 seconds (`K.life`), less where
  the current tears at them and where they crowd together, so behind a rock foam gathers only so far. Calm
  stretches stay clear. About 100 flakes are afloat at a time. (They lasted half a minute, twice that in slack water, and grew
  there: some 600 of them, in a thick white raft behind every rock.) Each flake is a
  clump of bubbles: a few round lumps run together (so never a clean round), thinner and see-through
  toward its edge, cream rather than white, and lit as the water is. It is drawn as a quad lying on the
  water (`floatVert`, `floatFrag`), after the water's pass, hidden by hand where the scene stands in
  front.
- *Leaves* (*leaves floating down*) drift down on the same current and round the rocks. They turn as the
  water turns (at half its spin), sometimes held a while against a rock or circling in an eddy, and
  catch at the banks. As many come down from upstream as the current brings past. (What is mown and falls in goes the same
  way: see *Cuttings*.)
- *Kept round the focus*, 20 m upstream and downstream. As the view moves, leaves are strewn over the
  stretch it takes in. A jump (a new map, a move of more than 12 m, or the clock going back) starts the
  stretch afresh, as if it had already run for 18 s; that takes about 0.1 s, once. *Show the current
  (dev)* draws, over the view or as a plan round the focus: the current's arrows (magenta where it runs
  back), the rocks' waterlines as the current sees them, and each flake and leaf.
- Before, the foam and leaves were *flecks* placed by formula on lanes along the stream, each on its own
  streamline. They could not part round a rock, so they slid under it. The foam was round white dots of
  one size, and a white line ran along both banks.
- *Glints carried* (`streamDrift`): the glints along the Stream's banks go by how long the current takes to bring
  the surface to each point. Along a streamline the water runs at k / hw (`streamFlow`), so it reaches a point at the
    centre line's run weighted by the half-width (`streamHS`, in closed form) over k, and a glint is
    wherever that time less the current's clock stays the same. The clock (`uFlowT`) is the current's
    speed summed over time in main.js, so a change of speed carries everything on smoothly. Each glint
    speeds up through the narrows and slows where the stream widens, and its streamline spreads and
    closes with the banks.
  - Before, they were placed by distance less the lane's speed times the time since the page opened, the
    speed taken where each pixel lay rather than where the fleck was. As the time ran on, every place
    the stream narrows or widens folded that placement over, within about ten seconds, so the flecks
    of foam and the glints stretched, ran together and slid back upstream. Every change of speed (as a downpour's water drains
    away) sent them all racing, upstream as it slowed.
- *The cursor's wake is carried off.* The stirred water's step reads each texel from where the current
  brought it from, so rings and wakes drift away downstream.

**Cost.** Game camera, 1422×935, RTX 4070 laptop, timed on the GPU after rain: the scene 4.4 ms and the
water pass 0.67 ms (the Marsh's 0.84 ms on its own view); 0.78 ms since its edge is read from the
terrain for every pixel (1433×935). Its lapping edge, the glint's coming and going and the moving foam
add about 0.01-0.02 ms (timed with them on and off by turns: the water pass 0.70 ms on the Marsh's view
and 0.83 ms on the Stream's at 1433×919; this GPU's clock moved single timings by up to a third). The
sun's stars add about 0.03 ms to the final pass (0.14 → 0.17 ms at 1433×919) and nothing to the water
pass (1.01 ms facing the sun on the Stream, 0.80 ms on its own view, 0.66 ms on the Marsh's, with them on
or off). In a downpour the drop rings cost about 0.15 ms of the water pass at 1102×935 (their crowns about
0.01 ms of that); the splashes are a few hundred quads more; the drops knocking the grass cost nothing
measurable (the scene 3.81 ms with them, 3.82 without). The foam and leaves (`flow.js`), with about
900 flakes round a fast cluster: 1.7 ms of script a frame (230 → 187 fps in the browser pane at
1102×935, so about 1 ms a frame in all); a fresh start about 0.1 s.

**Where it stands.** Checked from the game camera after rain and in a downpour, at midday and sunset, and
the Dunes' first oasis in calm, breezy and sandstorm weather and at sunset (the wet sand at its waterline was not
looked at closely: grass covers most of it). The Marsh looks as it did. No console
errors on any map. No pixel comparison was run against the commit before. The water's edge (its smooth
waterline, glint and wet ground) was checked from the game camera, magnified, on the Stream at midday and
sunset, the Marsh after rain and the Dunes' oasis in a downpour; the glint's drift along the Stream's
banks and its lapping on the Marsh in a strong wind were not watched over time. Since then the edge,
its glint and the foam move: checked frame by frame (frames drawn at set times 0.2-2 s apart, magnified)
on the Marsh after rain, the Stream and the Dunes' oasis in a downpour, not as a recording at full speed.
The sun's stars were checked from the game camera, magnified and counted from the water pass's mark over
several frames: facing the sun at midday, 4-21 a frame on the Stream, 2-11 on the Marsh and 5-14 on the
Dunes' oasis after a downpour, all on the highlights; at each map's own view (the sun behind and to the
left) 0-2. None at sunset (the sun's path is then above the picture), at night or in steady rain, dimmer
ones in drizzle, and none on the grass, the stones or the banks on any map.
The rain's weight (splashes, crowns, the grass knocked) was checked from the game camera on the Stream in
drizzle and a downpour, magnified and as a 10 s recording of frames stepped at 1/60 s; the Marsh and the
Dunes in a downpour only for errors.

For stills: `__paint.setMap('stream')` and `__paint.weather(key, settle)`; `__paint.current` is the
Stream's current (`K`, its tuning; `flowAt(x, z, t, out)`; `foam`, `leaves`, how many float); `__paint.rocks` is the
rocks (`list`, where each lies; `rt`, their field), `__paint.world.oasis` the lowest ground by the middle of the Dunes and `__paint.sand` their puddles (`share`, `damp`, `green`).

## The Volcano (a sixth map)
**Map** (`M`) goes on from the Stream to the Volcano; `?map=volcano` opens straight into it. A river of magma 2.3-4.3 m
wide winds through a plain of pale ash, a dark crust riding on it and rocks standing in it, with thin glowing cracks
running off into its banks. Tufts of Ashgrass have taken hold in the ash. The day passes under smoke, and the magma glows
at every hour.

**The land.** `lavaH` (fields.js; `lavaAt` in shaders.js: keep the two in step). Its course is a sum of three sines in
world x (`lavaC`), as the Stream's, and the magma lies level at 0. Its banks are the rock it left: they climb 14-44 cm
within 35 cm of its edge and are broken into blocks. Behind them lies the plain, 6-24 cm up, with low mounds, and hills
farther off. The ash lies over the low blocks first and never on a steep side. As the map opens, `lava.js` bakes what the
shaders read:

- *the tile*: the magma's surface (its plates of crust, its marbling, how both lie) and the banks' blocks;
- *the chart*: what lies where (the magma's edge, the ash, the cracks), and the magma's own frame, bent round every rock
  that stands in it;
- *the light* that all of it sheds on the land round it.

**The magma** (`magma`, in the ground's shader).

- *Its crust.* The middle runs as a raft of dark plates, with the melt bright in the gaps. Along the banks, round the
  rocks and in their lee, where it drags, no crust holds: there it runs open, and hottest. How firmly the crust holds
  changes slowly from place to place, so closed stretches and open ones go by in turn. A plate glows through along its
  edge, more on the side that opened last.
- *Its colour* goes by how hot it is, on a ramp of its own (`MAGMA` in daylight.js): crust nearly black, dull red,
  orange, yellow. It is laid in a few broad tones, as with a brush, and no hour changes it.
- *It never starts afresh.* A flow map has to go back to its start every so often, and on something that glows that shows.
  Here one tile is carried along in the river's own frame, at about 0.3 m/s (*Magma → Speed*).
- *Cracks* (`makeCracks`) start at the magma's edge and run off across the bank, in straight runs that turn at each
  joint, as cooling rock breaks; some fork. They are drawn from their lines and not from a picture of them, so they stay
  sharp however near the eye comes. Where a tuft stands between one and the eye it is dark (`behindGrass`): it showed
  between the blades as a row of bright beads.

**Its light** falls on what faces it: the banks' blocks from the side, the rocks from under, the near side of each tuft.
All of them read it off the one map. Then come the glow, the fumes over the river, lit from under, and the hot air, in
which what lies beyond it wavers. All of it is stronger in the dark (`lavaLight` in main.js). Two things to keep: only what
glows of itself blooms (the scene's alpha tells which), or the pale ash does too; and nothing in front of the hot air may
waver, or the blades there look wriggly.

**Rocks.** Basalt, one of the kinds in [The rocks](#the-rocks) (`STREWN` in rocks.js), in the colours of this map: flat slabs out in the
magma, piles along its banks, lone stones half sunk in the ash. Ash lies on their tops, and their feet glow where they
stand in the magma.

**Ash and grass.** The ash is the Dunes' sand by another name (one ground and one weather for both, `dusty` in main.js),
on its own ramp: ripples, streams of it on the move, grooves. The wind also drives it along in low banks (in the air's
pass, `airFrag`), which the sky lights from above and the magma from under. Ashgrass is a dusky violet that takes on the
hour's warmth. It stands in tufts, thick in some stretches and bare in others, with a few along the banks (`lavaVeg`).
Anything else can be sown there too, but nothing grows on the magma.

**What a stroke does.**

- *The crust tears.* Over the magma it opens the crust, which glows bright yellow and throws up melt and sparks. Then it
  dulls, plates gather on it, and within a minute it has closed. The tear is carried off with the flow.
- *The ash is raked*, as sand is: dust billows up and drifts off, and a groove 10-15 cm deep stays, darker because the
  ash turned up has not bleached yet, till the wind has filled it (45 s in drifting ash, about six minutes in calm).
- *Cuttings burn up.* The air that rises off the magma draws in what is cut beside it. What comes down on the magma
  flares, gives off a few sparks and is gone in under two seconds.
- *Tufts can catch fire* (`fires.js`). Its heat tries places along the magma 18 times a second (`PACE`; × *Embers and
  fires → Tufts catch fire*, 0 for never), a third as often for every 32 cm further off, none past 2.4 m. So the grass close by burns
  again and again, about as often as it grows back, up to twice as quick, and a stride off it seldom does. One that catches smoulders for a few seconds, burns down from the side it caught on, glows a while in its stubble, and
  grows back. Melt thrown up by a stroke can light one too, and mowing a burning tuft puts it out.

**Weather** (`W`; `SMOKE` in daylight.js):

| Weather | Look |
|---|---|
| Calm | the clearest light, hardly any wind, the hot air wavering most |
| Drifting ash (the default) | ash streaming over the ground in low banks, the grass swaying harder |
| Ashfall | grey, flat light, flakes of ash coming down, and grooves filling in fast |
| Eruption | dark and windy; the magma runs hotter and nearly twice as fast, its crust torn open, and throws sparks; and it rises (below) |

**It rises in an eruption** (`riseLava` in main.js): by 20 cm (*Magma → Rise in eruption*) in 20 s, and sinks back in 34 once
the weather turns. It climbs its banks, spills over them in lobes where they are lower than that, and drowns the low slabs.
How far out it reaches at each height is worked out from the bank's own shape (`lavaReach`, in fields.js and shaders.js: keep the two
in step), and all else goes by that: its edge, its light, the rocks' hot feet, where one can sow. `lavaEdge` stays its edge
on a calm day, which the banks, the rocks and the grass are laid out by; `lavaEdgeNow` is where it has got to. The grass its edge
comes to is burnt down (`scorch`), in flames if it is in view and fewer than eight fires are burning, and grows back once the magma
has left. The rock it leaves lies bare till ash has settled on it again, about a minute.

The hours are `VOLCANO` in daylight.js: a grey-violet noon, an amber evening, a red sunset, and nights lit by the magma.

**What it goes by.**

- Lava is yellow at about 1000-1200 °C, orange at 800-1000 and red at 600-800, and its surface cools by hundreds of
  degrees a second when it first meets the air (USGS:
  [its colour](https://www.usgs.gov/center-news/volcano-watch-remotely-measuring-temperature-k-lauea-lava),
  [how hot it is](https://www.usgs.gov/faqs/how-hot-hawaiian-volcano)). A crust one second old is at about 800 °C, one
  minute old at 550, an hour old at 300; on a channel in Hawai'i it covered 0.4-0.8 of the surface
  ([Harris and Rowland 2001](https://www.soest.hawaii.edu/GG/FACULTY/ROWLAND/pdfs/FLOWGO.pdf)).
- The crust is plates with cracks between them, and thin new lava along the cracks
  ([USGS, Kīlauea 2023](https://www.usgs.gov/media/images/june-12-2023-surface-pattern-crustal-foundering-kilauea)). In a
  channel it is torn all the time along the margins
  ([Cashman et al. 1999](https://pages.uoregon.edu/cashman/pdfs/Cashmanetal1999.pdf)).
- Hardy grass does grow on black volcanic sand: there is a picture of it on Surtsey in
  [this article](https://blogs.egu.eu/geolog/2014/07/18/geosciences-column-from-the-desolate-to-the-diverse-a-story-of-volcanic-succession/).
- In games most of the glow is bloom, and flow maps that start afresh show badly on what glows
  ([80.lv](https://80.lv/articles/making-lava-for-games/)). Crust can be plates round scattered points, with seams
  coloured by how hot they are ([a magma shader](https://www.shadcn.io/shaders/magma-shader)).
- Painters lay it over black, red first, then a narrower orange, then a thin yellow
  ([painting lava](https://warhammerguild.com/painting/how-to-paint-lava-bases/)).

**Cost.** Game camera, 1920×1080, 14:00, RTX 4070 laptop: about 5 ms a frame (4.8-5.5 from run to run) in every weather,
an eruption with three tufts burning included, 5.3 zoomed right out and 4.6 right in. In the same run the Meadow took 5.2
and the Marsh 9.0. The longest frame at a first cut, rake, tear, fire or change of weather was 21 ms.

**Where it stands.** Looked at from the game camera by day, at dusk and at night, in all four weathers, at 5, 9 and 13 m and
from seven sides (not each with every other), and in clips. `scripts/lavatest.mjs` tests how it behaves. The other five maps
were compared with the commit before, pixel by pixel, at noon and (but for the Snowfield) in the evening. The Dunes and
the Snowfield, its flakes off, come out the same. The Meadow, the Marsh and the Stream do too, or differ in a few hundred
pixels at most, as the old version does from itself from run to run. (Once in a dozen runs the Meadow's evening differed
more widely, and that too was so of old against old.) Not looked at: other graphics cards, and other browsers.

For stills: `__paint.setMap('volcano')` and `__paint.weather(key, settle)`; `__paint.lava` (`tear`, `heal`),
`__paint.embers`, and `__paint.fires.light(x, z, R)`, which sets a tuft alight.

## The Exotic Dunes (a seventh map, out of the game for now)
**This map is shelved**: it is not in the **Map** list or on `M`, `?map=exotic` opens the Meadow, and the search in the panel does not
find its settings. All of it is still here, and its Opalgrass can still be sown on every map. To bring it back, take `'exotic'`
off `SHELVED` in `src/params.js`, and its name back into the hints of the Map and Weather lists (`src/main.js`), the list in
`scripts/dropdowntest.mjs` and the tables above. Until then `__paint.setMap('exotic')` opens it.

A nearly flat plain of
peach sand under a clear sky, with rust-red rocks standing in it, all leaning down the wind, and a shimmering mineral
drifted among them that slides between violet, blue and pale cyan as the view turns. Sparse tufts of Opalgrass stand by
the rocks, and over the far ground lies the shadow of a canyon wall that is never in view. After dark the mineral glows.
The Dunes themselves are as they were.

**The plan** (`exotic.js`). The camera only turns round the middle, so what stands round it is a fixed set of views, and
the map is laid out for them.

- *By hand:* 42 rocks, in groups about sixty degrees apart with open sand between, and 32 boulders among them.
- *By rule:* 27 giants farther off, 95 boulders round the giants' feet, most of them down the wind, and 640 stones. That
  makes 836 rocks (*Rocks and sand → Rocks* for fewer; the small ones go first).
- *None hides the middle.* They stand up to 3 m tall, and `tallest(r)` says how tall one may be r metres out: 1.2 m at
  3 m, 2.6 at 5.
- *Some of the tall ones are then grown*, to 3 to 6 m, their feet broader by the square root of it, so they stay massive:
  ten of those placed by hand (their last number in `PLACED`) and every other one far out. So those at the back run out of
  the top of the picture, and the lower ones beside them show how tall they are. `highest(r)` keeps their tops half a metre
  under the lens where it passes over them. *Rocks and sand → How tall* sets how far they are grown: 1, and 0 for as laid
  out. Under a low sun they cast only the shadow of the height they were laid out at,
  or the open sand would lie in shade all evening.
- *One that comes between the lens and the middle is seen through* round the middle of the picture and stays whole toward
  its edges (`SEE` in shaders.js; low ones, which are never in the way, stay as they are). Such rocks are left out of the
  picture and drawn in a layer of their own (`formations.js`: `front`; `THIN` in the shaders), which is blurred by the lens,
  hazed and lit on its own and laid over the finished picture, so that what is behind them stays sharp. (Thinned out dot by
  dot in the picture itself, the lens's blur made frosted glass of them, with a hard edge where the dots began.) The cursor
  goes through them there. They keep their full height: they used to be drawn lower as the lens came near.
- *What else it holds,* spot by spot: how high the sand is banked against the rocks, how thick the mineral lies, where
  grass can hold, and how near a rock is. The land under it is soft swells and long low ridges along the wind, less than
  half a metre from the lowest to the highest (`exoH`; `exoBase` and `exoPlan` in shaders.js: keep them in step).

**The rocks** (`formations.js`; `form` in shaders.js).

- *Shape.* There are thirteen: six tall ones (monolith, tower, wedge, whale's back, stump, fin), four boulders and three
  stones. Each is a few blocks run together, cut into a few broad faces and built of layers that dip down the wind. On
  its long back the layers have come away here and there, each leaving a ragged edge; on its sides a few harder ones stand
  out, no two as thick, and none of them all the way round. (As even steps they read as lines ruled across the rock.)
- *Worked out once.* As the map opens, the graphics card makes two pictures of each shape, seen from the middle of its
  foot in every direction: how far out its surface lies (the mesh, and what the cursor and the cuttings meet), and how
  it faces, with its worn edges, its creases and where the mineral clings. All the rocks are drawn from those, in five
  draw calls.
- *Shadows.* Whenever the light has moved, the rocks are laid down along it once more (`uFormS`: how high something
  stands in the way of each ray). The ground, the grass and the rocks themselves take their shadows from that.
- *Their edges, out of focus.* A tall rock near the lens is blurred, and so is what its edge lies over (`MIST` in
  `gatherFrag` and `compositeFrag`): without that a line of sharp sand ran along it.
- *Their feet.* Sand and mineral are banked against each one, so none meets the ground in a line.

**The mineral** (`MINERAL` in shaders.js).

- *Where it lies* (`mineralFrag`): thick among the rocks, in a tail behind each, in broad drifts along the wind, and drawn
  out over the open sand in tongues that close to points. Its edges thin out grain by grain.
- *Its colour* (`filmAt`) goes by how the light comes off it to the eye: pale cyan where it comes straight back, through
  blue to violet at a slant. So a drift slides from the one to the other as the view turns, over every swell in it, and
  with each gust. Every hour has a ramp for either end (`violet` and `cyan` in `EXOTIC`, daylight.js), and what lies
  between them is laid on in three soft steps.
- *From day to night.* The light passes from the sun to the moon, on the other side of the sky, in one moment. So the
  colour goes over to the light overhead while the sun sets, and from there to the moon's (`uMinL`), and nothing jumps.
  The shade the rocks and the slopes lie in fades out in between, as shadows do on every map.
- *Its sparkle* (`sparkle`): about one coarse grain in three can flash, each when it is turned just so between the light
  and the eye. They stand some four pixels apart at any zoom, and never nearer than 2 cm. This is busier than anywhere
  else in the game, and meant to be.
- *After dark* it gives off a soft light, violet to blue-green, in a slow swell that goes over it with the wind. That
  light falls on the sand, the rocks' feet and the tufts beside it.

**Opalgrass** grows in tussocks by the rocks, on about 7% of the ground within 8 m. It is teal, and turns violet only
where the most light is on it, as a sheen does (`sweep` in species.js; on this map it has a ramp of its own, `tuft`). It
is cut and grows back as the others do, and can be sown on every map, as the others can here.

**What a stroke does.**

- *It rakes the mineral aside,* down to the bare sand, with a low rim on either side. The wind draws it back over, its
  longest tongues first: within 45 s in the weather "shimmer", 15 s in a glitter storm, two minutes in violet haze and
  about eleven in calm.
- *Shimmering dust* rises where there was mineral to rake, drifts off and settles. Off bare sand only sand flies up.
- *A rock lights up at a touch.* As the cursor comes over one, a ring of light runs out through the mineral on it, down
  its back and on into what lies round its foot, and is gone in about three seconds. It does so by day too.

**Weather** (`W`; `SHIMMER` in daylight.js):

| Weather | Look |
|---|---|
| Calm | the clearest light, hardly any wind, the mineral drawn in a little and only a trace of haze |
| Shimmer (the default) | a light wind, mineral streaming low over the ground, a little violet haze between the rocks |
| Violet haze | softer light, and low banks of violet haze over the mineral |
| Glitter storm | dim and windy, grains flying and flashing, the mineral blown over more of the sand |

The hours are `EXOTIC` in daylight.js: peach sand under slate-blue shade at noon, gold and then rose in the evening, and
nights lit by the mineral. The noon sun stands beyond the rocks on the right as the map opens (*Rocks and sand → Noon
direction*), so the shadows come down to the lower left. The canyon wall's (`wallShade`) draws back as the sun climbs, and
never comes nearer to the middle than about 5.5 m.

**What it goes by.**

- The map was made after a picture (signed Al-Owl; not kept here): peach sand, an iridescent, glittering mineral, rust and
  charcoal rocks that all lean one way with violet crusts on their backs, and the hard shadow of a wall out of view. The
  colours here are close to those measured in it.
- Where layers of rock are tipped, the land has one gentle side, the top of a hard layer, and one steep side where the
  layers are worn through ([cuesta](https://en.wikipedia.org/wiki/Cuesta),
  [dip slope](https://en.wikipedia.org/wiki/Dip_slope)). So the rocks here have a long back and a steep front.
- Rock in dry country takes on a dark skin of clay and oxides of iron and manganese, from orange to brown, blacker the
  more manganese is in it ([desert varnish](https://www.nps.gov/articles/desertvarnish.htm)).
- Purple sand is real, and mostly garnet ([purple sand](https://en.wikipedia.org/wiki/Purple_sand),
  [Pfeiffer Beach](https://www.sandatlas.org/?p=15842)). So is rock in rainbow colours: in some hematite, tiny crystals lie
  in layers so regular, 280-400 nm apart, that they split the light
  ([GIA](https://www.gia.edu/gems-gemology/spring-2018-iridescence-metamorphic-rainbow-hematite)).
- Which colour a thin film shows goes by its thickness and by the angle it is seen at
  ([thin films in a shader](https://www.alanzucconi.com/2017/10/27/carpaint-shader-thin-film-interference/)). Sand glitters
  when each grain has a slope of its own and flashes only as it throws the light right at the eye
  ([Journey's sand](https://www.alanzucconi.com/?p=10059)).
- Some plants of the shade have leaves with a blue sheen, from thin layers in their skin
  ([Selaginella willdenowii](https://en.wikipedia.org/wiki/Selaginella_willdenowii)); Opalgrass has its sheen from them.
- Wind leaves sand behind a boulder, on the side away from it: a sand shadow
  ([Aeolian processes](https://en.wikipedia.org/wiki/Aeolian_processes)). That the mineral's tails close to points is
  this map's own.
- Stylised rocks read by a strong outline, with little noise and large plain areas
  ([80.lv](https://80.lv/articles/organic-environment-art-vegetation-rocks)).

**Cost.** Game camera, 1920×1080, noon, RTX 4070 laptop, by turns with the other maps: 6.9 ms a frame (7.1 in a glitter
storm, 6.8 at night, 7.5 zoomed right out), with the Volcano at 6.2, the Meadow at 6.0 and the Dunes at 5.0. With a path
raked in it, it is 7.5, and while raking 10.6, as on the Dunes. The longest frame at a first cut, rake, touch, sowing or
change of weather was 44 ms, at the rake. Moving *Rocks* or *How tall* lays the map out again, which holds the
game up for half a second.

**Where it stands.** Looked at from the game camera from morning to night, in all four weathers, at 5, 9 and 13 m and from
six sides (not each with every other), and in clips. The whole day was gone through in steps of 0.05 h, looking
two ways: no step changes twice as much as those beside it. `scripts/exotictest.mjs` tests how the map behaves. As the view turns,
only the outlines of blades and stones and the mineral's grains change (`poptest.mjs`: 9,400 pixels of 2 million in a
hundredth of a degree, 13,200 on the Volcano). The other six maps were compared with the commit before, pixel by pixel,
at noon and in the evening or at night. They come out the same, or differ in a few hundred pixels at most, as the old
version does from itself; the Snowfield was compared with its flakes off. (Now and then an evening's sunbeams lie a
little differently, which moves whole bands of the picture: their reading comes back from the graphics card a frame
sooner or later. That is so of old against old too.) Not looked at: other graphics cards, and other browsers.

For stills: `__paint.setMap('exotic')` and `__paint.weather(key, settle)`; `__paint.mineralAt(x, z)`, how much of what
lies there now is the mineral; `__paint.exotic.rocks`, where each rock stands; and `__paint.forms`, their pictures,
shadows and light.

## The Exotic Stream (an eighth map)
**Map** (`M`) goes on from the Volcano to the Exotic Stream; `?map=pink` opens straight into it. A dark green river winds
between narrow banks of pale sand, and all the rest is pink salt, going over slowly
between lighter and deeper zones. Olive Glasswort grows in patches straight out of the pink, rosy round their rims. There are no rocks, reeds or stones on it. Most of
it is what the Stream (the water) and the Dunes (the sand, its grooves, what flies) already had.

**The land** (`saltAt`, `saltH`, `saltVeg` in shaders.js, and the same in fields.js: keep them in step).

- *The river* is the Stream's own code with other numbers (`COURSES` in shaders.js: how it bends and how wide it is).
  Its bends are long and round and swing up to about 57° off its way, which is near the most a course drawn as one height for each x can take.
- *Its bed* is smooth sand, and never steeper than the game camera looks: a steeper one hid itself behind the near bank,
  and left a broken pale line along it.
- *Where things lie* goes by the distance from the water: wet sand, dry sand with a broken white crust, and
  within a metre the pink, which is coral along its shore. There is no other bare ground.

**The pink** (`COVER == 6` in shaders.js). One soft pink on both sides of the river. Its light and its deep
colour are rows of their own in `PINK` (daylight.js: `rose` and `hot`), at every hour, and slow noise, some ten metres
across, goes over from the one to the other.

- *Raked,* it shows paler and deeper salt stirred up in soft swirls (*Raked salt → Colour turned up*). In still air a
  stroke stays; in a breeze it settles.
- *After dark* it gives off a soft light, more where it was stirred (*Pink salt → Night glow*).

**The river.** It has colours of its own by depth: emerald along the banks and a dark petrol in the middle. It mirrors
little of the sky and closes over its bed within a hand's breadth, so it lies calm and dark.

- *Pink in the water.* A stroke through it lets in salt, more where the brush lies near the bank. It is kept in the wave
  texture's blue channel, so the current carries it as it does the waves, and it is a faint tint that is gone in a few seconds
  (*River and banks → Pink let in*).
- *Grooves* fill with water at the bank and run out under the river (`DUG_ON`).

**What it goes by.** A picture from the air of pink salt lakes beside a river (not kept here); the colours are close to
those in it.

**Cost.** Game camera, 1920×1080, noon, RTX 4070 laptop, by turns with the other maps, the best of three each: 12.8 ms a
frame (13.4 in a salt storm), with the Stream at 16.6, the Exotic Dunes at 11.0 and the Meadow at 7.5. The computer was busy with other things then, so only
compare these with each other. (Measured before the river had its tighter bends and the land its last colours, which add next to no work.)

**Where it stands.** Looked at from the game camera from several sides, at 8 to 13 m, by day, at sunset, at dusk and at
night, and in all four weathers (not each with every other). `scripts/pinktest.mjs` tests how it behaves. The other seven
maps were compared with the commit before in one view each: four come out the same to the pixel, and so does the Marsh
without its rain. The Stream and the dry Dunes differ by less than can be seen. (In the rain, the old version differs from itself as much.)
Not measured: how long its first load takes. Not looked at: other graphics cards and other browsers.

For stills: `__paint.setMap('pink')` and `__paint.weather(key, settle)`; `__paint.saltAt(x, z)`: how far from the water
(m, less than 0 in it), how far into the pink, how far into a patch of grass, and which side of the river (+ the flow's left).

## The Beach (a ninth map)
**Map** (`M`) goes on from the Exotic Stream to the Beach; `?map=beach` opens straight into it. A winding bar of pale
sand lies between the open sea and a shallow lagoon, in natural colours: turquoise water, cream sand with mauve shadows,
green grass. Waves run up the sand and draw off again, larger the rougher the weather, and the tide comes and goes with
the hour. Beach grass grows in patches on the dry sand, four coconut palms lean out over it, and dark boulders lie in
the surf. There is nothing else on it: no soil, no shells, no driftwood. The sand, its grooves, the water, the boulders
and the grass are the systems the other maps had, taken further; the waves, the foam, the tide and the palms are new.

**The land** (`beachAt`, `beachH`, `beachVeg` in shaders.js, and the same in `beach.js`: keep them in step).

- *Two distances say it all:* how far out to sea a place lies from its edge at half tide, and how far in from the
  lagoon's. The land's height, where the grass grows, the wet sand and the waves all go by those.
- *The shore* swings in long bends into a bay in front of the camera, and has a row of small scallops along it, about
  3.5 m apart (beach cusps). Farther out the bends straighten, so the waves come in straight and turn into the bay.
- *It climbs one in ten* and stands about half a metre over the sea, so the middle of the view is dry at every tide;
  only a storm's waves at high water run over it, and none past the top of the slope. Nowhere is the bed steeper than
  the camera looks.

**The tide** (`tideAt`). The sea rises and falls 16 cm with the hour, high at half past twelve by day and by night and
low at half past six, which moves its edge by nearly 4 m. What the waves wet pales as soon
as they draw off it and is dry in about 12 s (*Dries after a wave*, `beach.drains`; `soakSand`, `seaWetFrag`), so the dark sand follows each
wave and the falling tide, and no strip above the water stays wet; the wind's ripples come back there as slowly as after rain. With
the time of day standing still the sea stands still too. (*Sea and tide → Tide*: 0 for none.)

**The waves** (`SURF` in shaders.js, and `beach.js`).

- *How they come.* Over the shallows they slow down, so they draw closer together, and one that stands higher than about
  0.6 of the depth breaks. Each is of its own size, and along its length it breaks here sooner, there later.
- *Up the sand* each runs as a thin sheet, fast at first, and draws back more slowly; often the next one meets it. Its
  edge rises and falls as a ball thrown up a slope does.
- *Foam* is a web that closes over the more of it there is (`createLace` in grain.js): thick and white where a crest
  breaks and at the front of the wash, then drawn out into threads round holes of clear water, and gone after a few
  seconds. In the sun it is a warm white, in the shade and where it is thin a pale blue.
- *What they do.* They smooth over whatever was raked where they run, lift cuttings and carry them up the sand and back,
  and break on the boulders, which throws up spray. Those that come up the sand in front of the camera are heard one by
  one, as they are seen.
- *Behind them* the sand is a mirror for a few seconds, and then dark and dull as it drains.

**The sea's colour** goes by its depth: the sand seen through it, pale aqua, turquoise, and blue far out, with soft
darker patches as over weed. It mirrors the sky and the palms, and its waves' faces glow a little greener where they
stand up. With the sun low, the sand under the shallows and the sky in them are one orange, so it shows more of its own
green then and mirrors less (`seaLight` in main.js).

**Where grass stands before the water** (`seaFrag`). The sea is drawn over the finished picture, by its depth. That has
one depth to a pixel, but colours smoothed over four samples, so along a blade's thin tip mostly sand was left standing
on the white foam, as brown specks. So the Beach's ground leaves 0 in the picture's alpha: what is there is how much of
the pixel a blade, a frond or a boulder covers. The sea is laid behind that share.

**The palms** (`palms.js`; `palmVert`, `palmFrag` in shaders.js). Four, each where it was put by hand, 1.6 to 2.4 m
tall. A bent trunk ringed by its old fronds' scars; sixteen to eighteen fronds, upright in the middle, hanging at the
sides and withered under them; a few nuts. A frond is a midrib with some two dozen pairs of leaflets, lit in two tones
that meet along it. They sway, cast their shadows and are mirrored in the sea. Under a low sun a palm's shadow grows no
longer than about three times its height, and is soft, so it still reads as a palm's. One that comes between the lens
and the middle is seen through round the middle of the picture, trunk and all, as the Exotic Dunes' rocks are (`SEE`).

**The boulders** (`SURFED` in rocks.js) are of the shapes that water has rolled round ([The rocks](#the-rocks)): seven families, fifty
stones, sixteen of them large. They stand where the waves run, and none on the dry sand.

**The grass** is Stormgrass, which is beach grass, greyer and a little yellower here. It grows in patches on about a
ninth of the sand, where no tide comes, and is cut and grows back as everywhere; any other grass can be sown.

**Weather** (`W`; `SURF` in daylight.js):

| Weather | Look | Waves: height, up the sand, one every |
|---|---|---|
| Calm | the clearest light, hardly any wind | 5 cm, 0.3 m, 4.4 s |
| Breezy (the default) | sun and wind, a groove filling in within a minute | 14 cm, 1.2 m, 4.8 s |
| Passing shower | the sun half gone, rain on the sea, the sand going darker | 17 cm, 1.4 m, 4.9 s |
| Storm | grey, driving rain, the open water white with foam | 34 cm, 2.8 m, 5.4 s |

(The usual wave's; the largest run nearly twice as far.) A sea gets up and lies down again within about ten seconds of
the weather's change. The hours are `COAST` in daylight.js.

**What it goes by.**

- Two pictures (not kept here): a painting of a cove, for the flat bright sea with a few long strokes of foam, the wet
  sand in soft tongues, the smooth dark boulders and the thin leaning palms; and one looking down on a winding sandbar,
  for the emerald shallows, foam like marbled lace and a palm's long blue-lavender shadow. Taken as references, not
  copied.
- The edge of a wash moves nearly as a thrown ball does; it runs up faster and for less time than it runs back, as a
  thin sheet; the next wave may overtake it
  ([swash zone dynamics](https://www.coastalwiki.org/introduced/Swash_zone_dynamics),
  [swash](https://en.wikipedia.org/wiki/Swash)). Scallops along a beach lie about one and a half times as far apart as
  the wash runs up ([beach cusps](https://www.coastalwiki.org/introduced/Beach_Cusps)).
- Shallows over pale sand are turquoise because water takes the reds first and the sand sends the rest back
  ([why the ocean is blue](https://www.whoi.edu/know-your-ocean/did-you-know/why-is-the-ocean-blue)).
- Painted foam is not plain white: bluish or lavender in the shade, a warm off-white in the light, white only on the
  sunlit tops, with lacy edges, and little of it
  ([painting waves](https://scienceinsights.org/how-to-paint-ocean-water-waves-color-light/),
  [how to paint water](https://drawpaintacademy.com/how-to-paint-water/)).
- A coconut palm has a slender, often leaning trunk and 25 to 35 arching fronds with 80 to 100 pairs of leaflets
  ([Hawaii](https://www.ctahr.hawaii.edu/gsp/doc/Forestry/Little_Skolmen_CFT/CFT_Cocos_nucifera.pdf),
  [Singapore](https://nparks.gov.sg/florafaunaweb/flora/5/6/5618)). Here there are fewer and broader ones, so they read
  as shapes.

**Cost.** Game camera, 1920×1080, noon, RTX 4070 laptop, by turns with the other maps, the best of three each: 8.3 ms a
frame (9.3 in a storm, 8.1 at night, 8.6 zoomed right out), with the Meadow at 7.0, the Exotic Stream at 8.4, the Marsh
at 10.7 and the Stream at 11.2. Once the sound has started, the first rake, cut, splash or change of weather takes no
frame longer than about 30 ms.

**Where it stands.** Looked at from the game camera from eight sides, at 5 to 13 m, from first light to night, and in
all four weathers (not each with every other). `scripts/beachtest.mjs` tests how it behaves. The other eight maps were
compared with the commit before, four views each (noon, a path mown, the evening in their roughest weather, the night):
they come out the same, but for rounding (at most 0.05% of the pixels, by no more than 3 in 255: as much as one version
differs from itself, run to run). Its sounds were chosen by what they were recorded from and measured, but nobody has
listened to them yet. Not looked at: other graphics cards and other browsers.

For stills: `__paint.setMap('beach')` and `__paint.weather(key, settle)`; `__paint.beachAt(x, z)`: how far out to sea,
and how far in from the lagoon (m); `__paint.surf`: the waves and the tide now; `__paint.waterOver(x, z, height)`: how
high the water stands there.

## The Exotic Beach (a tenth map)
**Map** (`M`) goes on from the Beach to the Exotic Beach; `?map=basalt` opens straight into it. A headland of basalt
columns stands in deep water: a mound of low steps, grown over with grass on top, and a causeway that runs out from it
with the deep on both sides, so about half of the view is sea. A swell comes in from the open water, surges up the
steps, washes over the low ones and pours off again; between two waves one looks down past bright weed into green water
and the dark. The sun stands in that in beams, now and then a few fish come by, and after dark the sea gives off a soft
light where it is stirred. There is nothing else on it: no sand, no loose rocks, no trees. The grass, the weathers, the
foam's web and the spray are what the other maps had, taken further; the columns, the deep sea and its swell, the light
in it and the fish are new.

**The headland** (`basalt.js`) from above, as the camera first looks at it. `+` is the middle of the view, `"` grass,
`o` stone over the sea, `.` stone less than 1.3 m under it; a sign is 0.75 m wide and 1.5 m high.

```
                         ......         .....
  .....          ................      ..ooo..
..oooo...      ..........oooo.....     ...ooo..
..ooo...     .......ooooooooooo...       .....
 .....    .....oooooooo""""oooo....
       ...ooooooooooo"""""""ooo.........                   .......o....
     ..ooooo"""oo""o""""""ooooo.......o...................ooooooooooooo
    ...ooo""""""""""""""""ooooooooooooooooooooooooooooooooooooooooooooo
    .oooo""""""""""""""""""o"o+ooooooooooooooooooooo.oooooooooooo......
    .ooooo"""""""""""""""""ooooooooooo..ooooooooo........oooo....
    ..oooooo"""""""""""""ooooooooo....  ...........   .........
    ..ooooo"oooooooo""oooooo.........      .....
     .ooooo""""""oooooooooo.......              ......
     ...oooooooooooooo.........              ...........
      .....oooooooo..........               ......ooo....
          .........                         ......o.....
                   ........                 ..........
                 ...........                  ....
                ............
                ............
```

- *How it lies* (`lieAt`): the mound is made of four bodies that run into each other, the causeway of a winding line,
  and four low skerries stand off it. Out from its edge goes a shelf of drowned columns, broad in some places and hardly
  there in others; then it falls away: about 1.4 m of water two metres out, 5 m at six.
- *The columns* (`sites`, `cell`) are 4,180, 0.64 m apart. Their middles lie on a lattice of triangles, each moved a
  little off its place, and round each is all that lies nearer to it than to any other. So nine in ten have six sides
  and the rest five or seven, and no two are alike.
- *They stand in steps* of about 27 cm, uneven ones, a few neighbours to a step, with here and there one broken off
  short or standing up out of the rest. The tallest is 1.75 m over the sea. A top leans a little, is hollow in its
  middle by one to three centimetres, and its rim is worn round.
- *They are one mesh* that takes the ground's place, 106,000 triangles, made as the map is first opened (with the
  swell's way in, below, in about 0.7 s). Each side goes on down past the rim of the lower column beside it: where they
  only just met, the sky shone through the joints in dots. The tops are drawn once from above (`columnFrag`): that is
  the land's height for the grass and for the sea. The game's own (`basaltH`) leaves out the hollows and the worn rims.

**The stone** (`stoneFrag`) is charcoal high up, each column a little lighter or darker than the next, with moss in the
joints where grass stands. Toward the sea it is worn and salted pale, and from the water down it is overgrown: lime just
under the surface, greener the deeper it stands.

**What a wave leaves** (`swashFrag`) is carried on from one frame to the next. As a wave draws off, water pours down the
columns' sides and lies on in the hollows of their tops for a few seconds, where it mirrors the sky. Then the stone is
dark, and dries from the rims in: within about 14 s in the sun, and up to half as long again under cloud (*Basalt →
Dries after a wave*, `basalt.dries`). So here too no strip above the water stays wet.

**The swell** (`swellAt` in shaders.js, and the same in `basalt.js`: keep them in step).

- *Two trains of waves.* The main one comes from the open sea at the top of the plan, straight onto the causeway: waves
  of 13.5, 9.6 and 6.3 m from crest to crest, one every 4.1, 3.5 and 2.7 s. A lesser one comes from below, onto the side
  that lies in its lee. They run at about 0.7 of the speed such waves really have, which looks calmer.
- *Round the headland* (`travel`). As the map opens, it is worked out how long a crest takes to get to each place:
  longer where it is shallow, very long over the mound. So the crests turn in toward the stone and wrap round it, stand
  up as they come over the shelf, and little of them is left behind it. Each column counts for itself, which leaves a
  wave's front ragged.
- *Up the steps* the water thins out toward its front and finds its way between the columns. Where it strikes the edge
  that faces it (46 places, `hitsOf`), it throws up spray, and a surge is heard.
- *Foam* is the Beach's web. It is beaten where the water rises against stone that stands over it, rides to and fro on
  the waves, and is gone in a few seconds; the air beaten in with it leaves the water milky for a while longer. In a
  storm the crests of the open sea break as well.

**The deep** (`deepFrag`). The sea really stands up and sinks, as the Beach's does, so where a ray from the eye meets it
is looked for along the ray. What is new is how far one looks down through it: first the weed is bright, then all goes
emerald, and from about three metres down there is only the deep's own dark blue. A crest held up against the light is
brighter, a trough darker. (*Deep sea → Murkiness*: how soon the columns are lost in it.)

- *Shafts of light* (`shaftsAt`). The sun comes in here and there, where the swell gathers it, and goes down aslant from
  there. What the eye sees at each depth came in at the surface some way toward the sun, so a gap up there stands in the
  water as a beam. They come and go in sheaves a few metres apart; there are none under heavy cloud, at night or with
  the sun low.
- *Fish* (`fish.js`): a shoal of five or six, about 0.9 m long, and one of two or three larger ones. They swim up out of
  the deep, go along the foot of the stone for half a minute or so, and are lost in it again; from any one side some are
  in view about half of the time. They are dark shapes and no more. The cursor frightens them, from farther off the
  faster it comes: the nearest first, then the ones beside it, away and out to sea, and in a while they gather again. In
  a storm they stay down. (*Deep sea → Fish*: 0 for none.)
- *By night* the sea has a light of its own, a soft blue-green (*Glow by night*): in the foam, along the drowned steps,
  behind the cursor and behind a fish that takes fright.

**A stroke** (left-drag) cuts the grass and leaves bare stone as it is; through the sea it beats up foam. It throws up
fewer drops than on the other maps and no rings, which over dark water were only white dots. Any grass can be sown on
the bare stone as well, but nothing takes root in the sea (`uRoots`).

**The grass** is Fescue, the Meadow's. It covers about a third of the stone near the middle: thick on the high tops,
thinning out to tufts lower down, and none anywhere a storm's highest wave comes.

**Weather** (`W`) is the Beach's four (`SURF` in daylight.js), and the swell goes by it:

| Weather | Look | From trough to crest, at most | Washes stone up to |
|---|---|---|---|
| Calm | the clearest light, hardly any wind | 12 cm | 10 cm over the sea |
| Breezy (the default) | sun and wind | 53 cm | 34 cm |
| Passing shower | the sun half gone, rain on the sea, the stone going dark | 63 cm | 40 cm |
| Storm | grey, driving rain, the sea white with foam | 1.1 m | 50 cm |

It gets up and lies down again within about ten seconds of the weather's change. There is no tide. The hours are
`BASALT` in daylight.js: the Beach's light and air, with ramps of its own for the stone, the weed and the sea.

**What it goes by.**

- A photograph (not kept here): grey columns stepping down into the sea, pale along the waterline, lime-green weed just
  under the surface, and past it deep teal water. Taken as a reference, not copied.
- Most basalt columns have five or six sides, some three to seven, and they are from a few centimetres to three metres
  wide ([columnar jointing](https://volcano.oregonstate.edu/columnar-jointing)). They also break across, in joints that
  leave the top of the lower piece hollow ([Giant's Causeway](https://en.wikipedia.org/wiki/Giant%27s_Causeway)).
- Waves run slower where it is shallower, so their crests turn to lie along the depths
  ([wave transformation](https://www.coastalwiki.org/wiki/Wave_transformation)), and they stand up taller
  ([shoaling](https://en.wikipedia.org/wiki/Wave_shoaling)). Steps take much of their strength: up to 60% less water
  runs over them than over a smooth slope ([stepped revetments](https://www.mdpi.com/2073-4441/11/5/1035)).

**Cost.** Game camera, 1920×1080, noon, RTX 4070 laptop, by turns with the other maps, the best of three each:
10.6 ms a frame (10.6 in a storm, 10.1 at night, 11.0 zoomed right out), with the Meadow at 7.1, the Beach at 11.2 and
the Marsh at 15.3. Another view of the game was drawing beside it, so all of these are a little high. Its first load
takes 7.4 s with nothing kept; going to it from the Meadow for the first time holds the game up for about 4 s, once.

**Where it stands.** `basalttest.mjs` holds it. Looked at in Chrome on this laptop: from eight sides at noon and from four
in a shower, in a storm, in the evening and at night; from 5, 16 and 20 m; and a wave's whole way over the steps, frame
by frame. While the camera turns it flickers about as much as the other maps do (`turntest.mjs`, `poptest.mjs`: more
than the Beach, less than the Marsh), nearly all of it in the grass. The other nine maps draw the same picture as
before (at most 4 in 255 off, in a few pixels): standing still at noon and at dusk, after a stroke and some sowing, and
when one comes to them from here. Its sounds were mixed from recordings already here and measured as the others are;
nobody has listened to them yet. Not looked at: other graphics cards and other browsers.

For stills: `__paint.setMap('basalt')` and `__paint.weather(key, settle)`; `__paint.planAt(x, z, n)`: how high the stone
lies there, smoothly (0), how far out from its edge that is (1), and how well grass grows (2);
`__paint.swellAt(x, z, dt)`: how high the sea stands there, `dt` s from now; `__paint.fish`: its `shoals` and `list`, and
`clear()`.

## The Exotic Ice (an eleventh map)
**Map** (`M`), or `?map=ice`: a shelf of ice broken up in deep turquoise water, with great walls of it behind.

- *How it lies* (`SLABS` in `ice.js`: one line of numbers to a block): one large shelf with bays, which the middle stands on the right end of; plates that have broken off it, smaller the further
  out; two walls in tiers behind, 4 to 6 m high, with a cove between them; a peaked berg to the right, a shard of old clear ice, blocks heaved up along the shelf's edge, more bergs round
  the other sides, and up to 58 small floes that ride the swell and tip with it (nothing takes root on those). What is higher stands further out, so the middle is seen over it from every side.
- *Each block is one skin* (`skin`), and it is **broken, not modelled soft**: ice breaks along flat faces that meet in hard corners. So a side is a row of flat panels, 1 to 3 m wide, each turned a
  little its own way. Some have lost a slab from their upper part, which leaves a slanting ledge; here and there a deep slot runs in between two of them; corners are chipped; and a plate's edge
  has crumbled in steps. Only what the sea has worn is smooth: the undercut at the waterline, and the caves under the two walls (`caves`). The snow on top hangs a little over the rim.
- *Its look* is `iceFrag`: snow on what is level, ice on the sides. **The ice has no blue painted on it: its colour is worked out from how far the light has come through it.** Ice takes the red
  out of light, some of the green and hardly any blue (`ICE_K`, for a metre, after Warren & Brandt 2008, a little adjusted). What a face sends back (`iceBack`, by Kubelka and Munk) goes by its
  bubbles. *A weathered face is full of them, and nearly white*, cream where the sun stands on it and slate to teal in its own shade: that contrast, face against face, is most of what makes it look
  like ice. It is clear, and turquoise to blue, only where something has made it so: down in slots and pits, freshly broken, washed by the sea, or in a **vein** (`veinsAt`: a sheet of clear ice
  right through a block, where it cracked long ago and froze again, so its blue band runs on round the corners). In a hollow the light goes round more than once, so it is bluer still, not only
  darker. Light spreads under the surface, blue the furthest, so small relief is shaded blue and not grey.
- *Its detail* is one tile (`createIce` in grain.js, 4 m): small tall facets, the flutes meltwater wears, a few pits, hairline cracks. It turns the normal, so light and shade make it: dark blotches
  laid on without a shape read as smears of paint. Every edge knows how sharp it is, so what stands out is worn pale and what folds in is blue. Into old clear ice one sees some way: cracks lie at
  two depths in it and shift as the camera turns.
- *It is lit* by the same sun and sky as the snow, taken from the snow's ramp, so it fits every hour. The sea lights it too: its own turquoise comes up onto the ice, strongest low down, with a web of
  light off its ripples (`webAt`), smooth ice mirrors it, and the water mirrors the ice (its picture's alpha is 1 where it stands over the water). A low sun is thrown back by the crust: from any
  deeper, orange came out green. **What lies under the water must not glow**: it is a shade darker than the side over it and soon lost in the deep, and the sea's milk, its web of light and its glow
  by night are down or off here.
- *Its shadows* on snow, grass and sea are baked with the rest of the light (`bergShade`, in the `BERGS` kind of `dynBakeFrag`), for one march toward the sun. Its own sides are at no one height, so they
  have a shadow map (`drawBergs`, 2048 x 2048, 3 cm to a texel, drawn again only when the sun has moved a sixth of a degree). That also tells how much ice the light has come through (`sunOn`).
- *The snow* is brushed off by a stroke, down to clear ice (`uMow`'s b, on the weather's clock, as a groove in the Dunes' sand), and flies up. It comes back over `P.ice.refill` s of steady snowfall,
  sooner in a blizzard, and hardly at all in clear weather. While it snows it also gathers on the ledges and hides the cracks (`sand.snowed`), and settles again after.
- *Its colours* (`ICE` in daylight.js) are set by hand for every hour but the blue one. Its grass is Fescue under hoarfrost (`frosted`).
- *The sea* is the Exotic Beach's, slower: `basalt.js` opens either map, and works out how the swell runs round it (`seaRound`).
- *Its sounds* (`PLACES.ice`): small water among floes that knock together, wind over the snow, now and then a crack or a long groan from the walls, and in a blizzard little but the blizzard.
- *Weather* (`FROST`): calm, breezy, snowfall, blizzard. The camera stands half as far back again as on the other maps (`farther`).

Its frame time has not been measured on a graphics card. `icetest.mjs` tests it.

## The rocky maps
Five stretches of rocky, hilly country, last in the map list (`M`). The Rocky Falls and the Rocky Dunes are polished; the others are laid out and can be played, and their
feel is to be judged first.

| Map | `?map=` | What it is | Weather, light, sounds and settings of |
|---|---|---|---|
| Rocky Meadow | `crag` | a green dell among pale limestone: ledges with grass on their backs and moss on their tops, boulders ice has left on the turf | the Meadow |
| Rocky Highland | `scree` | high, stony ground: grey monoliths and tipped slabs, rust run down from their joints, screes below them, thin grass on bare soil | the Meadow |
| Rocky Falls | `falls` | a horseshoe of falls: five broad ones over the rim into a lake, from there on all sides of a gorge from pool to pool, 11 m down in all, between broad ridges of rock with grass right to their edges; bushes and pines stand along the top | the Stream, with a sun of its own |
| Rocky Dunes | `mesa` | a bowl of orange sand between towering cliffs of bedded sandstone, a low layered butte in it, a few dry tufts; at both ends the sand winds on out of it past a tower; a downpour leaves a stream along its bed | the Dunes |
| Rocky Snow | `frost` | a headland over a valley: a cliff of one piece on three sides with the snow lying out to its broken edge, a great crag behind, rocks as large as houses in warm brown and slate, few patches of straw; past the edge a deep valley with a frozen river and mountains | the Snowfield |

**The land** rises and falls some 8 m within 12 m of the middle (the Meadow 0.7, the Dunes 1.0). The camera only turns, so each map is laid across a
slope: the middle is a shelf of it, with the land rising in steps to one side and falling away to the other. It starts as a few soft hills and
hollows. Where it rises through certain heights it breaks (`scarps`): here into a wall of rock, there, where that has worn away, into a slope. On
the way to the middle it keeps under what the camera sees over (`LOOK`).

**The rocks** follow from it, some 200 to 1080 on a map. Walls stand in the scarps, and what has come down off them lies at their feet, the largest
furthest out. Great ones are placed by hand (`big`), others stand in families, some rock lies bare in the ground, and single stones are
strewn between. Sand and snow bank up before them and trail off in their lee. Each map is one entry of numbers in `CRAGS` (`crags.js`); the plan is laid out
as the map opens, the same each time, and the shaders and the code read the land from it (`cragPlan`, `cragH`).

**What works:** mowing and sowing, growing back, the cursor on rocks and grass, clearing the snow or the sand off the rocks, every weather, day and night, turning and zooming.

**The Rocky Dunes' cliffs** (`canyon.js`) are one skin of rock each, worked out once as the map opens: rows of pillars one before the other, broken off at different heights, all cut from the
same beds, so the lines the weather has worn into them run on right round every one (`BED` in `stoneshaders.js`; the rocks on the sand have them too). Whichever cliff the camera stands behind
keeps its shape and is seen through: it is drawn pixel by pixel or not (`SIFT`, a pattern of four by four), into the layer of the rocks that stand in the way, which is evened out before it is laid over the picture. It is
densest where it comes out of the sand and gone some way up, and it is cut open level with the sand, so it stays one solid rock. The cursor goes through it. Their shadows are kept short, or hardly any sun came down between them.

**Its sand.** A dune's own shade and the shadow a cliff throws over it are one tone (`uOneShade`, `sandLit`): no sun is no sun, whatever keeps it off. (The dune's own went much darker, so a
cliff's shadow showed as a lighter patch inside it.) Rain wets the sand on the rocks as it wets the ground's (`wetSand`, `drySoon`), on every map with sand or ash on its rocks, and darkens the bare stone; the
high ones dry first. Up on the orange stone the wet sand is a little warmer than the ground's, for beside that the same brown looks a greenish grey.

**The Rocky Falls.** One plays among the falls, on the ridges of rock that stand between them, where grass is mown and sown. All that lies under the rim is worked out from one list (`cascade` in
`CRAGS.falls.edge.low`, `crags.js`): pools (how high each stands, its outline as a few ovals, the `bites` taken out of it), ridges (each a few broad levels of turf, one lower than the last) and boulders.
Where the falls are is in no list: the ridges hold a pool's water in, and wherever its edge runs free of them it goes over, from the one rock to the next. So no wall or rim stands beside the water. Over the rim come the river (`COURSES.falls` in `shaders.js`), that spreads out toward its lip, two arms that part from it (`arm`), and to each
side a river of its own (`side`; for all four, `armAt` there and `arm` in `channelOf`). The land under the rim is a second sheet of ground (`LOWER`), that goes on in under the cliff; what is lower than `uUnder` goes
by its own pool's water, not by the river's. Some 20 m out it ends too (`end`, `endOf`), and the water falls once more (`out`), into mist that hides whatever is further off. The river is the Stream's, on a course of its
own that ends at a lip (`LIP`); past it nothing floats on. The wall behind is `cliff.js`' one skin of rock, as the Rocky Snow's, hollowed out behind the river's fall (`HOLLOW` in `stoneshaders.js`), and the gorge is `valley.js`'
other country (`GREEN`).

*Its camera* is the one of every map, but it stands twice as far back (`farther` in `main.js`: 34 m, at most 37) and looks at the middle of the drop (`focus`), not at the ground; the map opens at yaw −54, facing the
falls. What it looks at is then no ground, so the lens, the dense grass and the reach of the tools go by the land that is in the picture instead, the nearer part of it (`lookAhead`).

*Its rock* is what the river has left of one great bed, and is made as the Rocky Snow's cliff is (`massif.js`): a skin of rock right round each level of a ridge, from its turf down into the water, and one under each
edge the water goes over. Each skin is the furthest out that any of its pieces comes, along a fan of rays from inside of it: a wall, buttresses before that, some of them broken off lower, slabs, blocks along the crest.
The faces of all of them go by the same three joints (`JOINTS`), and the same ledges run on from one ridge to the next, so they read as one rock. All 41 skins lie in one picture (4096 x 1024) and are one mesh. Where a
side lies along the rays, one strip of the picture would have to cover all of it: so none falls back from its neighbour by more than a slope (`massPlaceFrag`). Then it is drawn once from above and the turf is laid on it
(`settle`), a sheet of its own on each level, close on the rock and out to where that breaks off; grass roots on it right to the edge (`uSod`), and on the rock itself where a level piece of it has broken off lower or stands a little out of the turf. Only the boulders in the pools are rocks of the kit (*The rocks*, below).
Falling water wears away what is in its way, so nothing is: where it comes down a face stands upright and clear of it. Near the water the rock is dark and wet and has a green film (`uPools`).

*Its falling water* (`falls.js`, `fallshaders.js`) is a body, with a front, two sides and a back, that hangs from the very edge its pool ends in: a ring of points carried along the way water takes, out at the speed it
leaves the edge, held back by the air, and faster and faster down (at the second fall 2 m/s at the crest, 7 at the foot). It swells as air gets into it, and the heads it bunches into stand out of it (`relief`), so it has
a round edge and a shade of its own from wherever one looks. What is seen in it is told by when that water left the edge, so nothing slides over it at one speed: its heads drop ahead, draw tails out behind them, and break
into lesser ones. It is painted in four flat tones (`painted`) out of three small pictures made as the map opens (`whitewater.js`). Where it bends away from the eye its shapes would close up into hairs: there it is calmer.

The same clock runs on where it comes down. There the pool itself surges (`surgeVert`): its own surface, with the same foam on it, wells up along the foot of the fall and runs outward in low swells, one for each head of water
that has landed, white on their crowns and turquoise in between, and is level again before it gets to the next edge. All along that line water is thrown up (`burstVert`): torn fans, each up and down again in the time a thing
thrown that high takes, higher where a great head has just landed, and right round the fall, since a narrow one is seen from its ends. None is drawn where rock hides its foot: it would hang there with nothing under it. One low
bank of mist lies along the feet of them all (`hazeFrag`), out of a small picture of how thick and how high it is at each place. All of this goes by how hard a fall strikes (`force`: how far it falls, and a little by how wide
it is) and grows faster than the fall does: a step of a metre laps and spits, the greatest throws it up one to two metres, and higher now and then.

On the lowest pool, where the greatest come down, lies more mist, in two layers. The low one comes off the splashes: a picture of it from above (`vapour.js`: 384² for 44 m, thirty times a second) is carried on from frame to frame, as the
foam is. Each head of water that lands gives some off; it is driven outward low over the water, slows, goes along with the current and the wind, and thins (`bankFrag`). What is thrown up stands before it, and takes on its tone where it
stands in it: left in its own shade it looked like grey smoke there. Over all that stands a veil of fine spray (`veilFrag`), up to some three metres before the greatest, that rises, billows, and hides where the falls end.

A spray of soft clouds stands over the greatest and drifts with the wind, thinner when one looks out over the edge from behind. The falls and what surges are drawn with the land; the soft things are laid over the picture after
the water has been. The bow is not where a true one would be, which this camera would mostly have out of the picture: it is an arch that stands in the spray before the greatest of them, when the sun is behind the viewer.

*Its pools* (`pools.js`) stand each at a height of its own, and the water in them runs to where it goes over (`cascade.js`: 352² points). Their foam is a picture of all of them that is carried on from frame to frame
(`drift.js`: 2048² for 44 m, thirty times a second), its threads, rafts and holes themselves, and how long ago each came up: burst after burst where falling water comes down; from there taken along outward and down the
current, round in slow eddies and past the stones. So what goes down the stream is one and the same foam, never a pattern that slides and starts over. As it grows old its holes open, then only threads are left, and in
some eight seconds those have torn and faded. The quiet pools
are turquoise and milky with the air the falls beat into them, the lake is blue, the basin deep and dark. They show what stands round them (the less, the further off that is), take the rain's rings, and ripple under the
cursor, each at its own height.

*Its green* (`bushes.js`) is bushes and pines along the top, over and beside the falls, as a backdrop to them and out of the way of what is played on (`backdropOf` in `crags.js`): one mesh of broad strokes that turn to the lens and move in the wind. *Its light* comes from the left of whoever faces the
falls (`sunAz`, `sunWay`), so the great one stands in blue shade and the rocks to the right in the sun; what is further off goes blue (`gorgeAir` in `main.js`). It sounds as the Stream does, with a downpour's
recording, its highs gone, under it (`fall` in `ambience.js`), louder toward the gorge.

**What is rough:** nothing in the panel is their own yet, and only the Rocky Falls and the Rocky Dunes have been polished. In the evening the Rocky Highland's middle lies in very dark shade. They were looked at on one laptop, in Chrome; `rocktest.mjs` tests them, and `soundtest.mjs` what they sound like.

**Cost** (game camera, 1920×1080, 14:00, RTX 4070 laptop): 7.2 to 8.2 ms a frame, with the Meadow at 6.4 and the Marsh at 11.1. Going to one from the Meadow for the first time holds the game
up for 2 to 3 s, once (the Marsh: 7). The Rocky Falls cost about what the Stream does; whole frames at noon, by turns with
the Stream: 14.2 ms facing them (the Stream 12.9), 12.4 close by (12.7), 13.5 from behind (12.0), 14.0 in a downpour (12.6).

For stills: `node scripts/maps.mjs <folder> falls mesa:downpour@17.5/0,90*16` puts a map from several sides on one sheet.

### Research: falling water
- *What it does:* it wears a [plunge pool](https://en.wikipedia.org/wiki/Plunge_pool) out under itself and clears its own way, and it is
  [white](https://www.scienceabc.com/eyeopeners/why-does-water-appear-white-while-going-over-a-waterfall.html) with the air it takes in as it breaks up.
- *How others have made it:* [the waterfall in SEASON](https://realtimevfx.com/t/how-we-made-waterfall-in-season-a-letter-to-the-future/23420),
  [a stylized one with Flow](http://www.jaybroderick.blog/2019/11/stylized-waterfall-fx-with-flow.html),
  [a floating island with one](https://80.lv/articles/crafting-a-stylized-floating-island-with-waterfall-001agt),
  [one from noise in Godot](https://jettelly.com/blog/making-a-waterfall-shader-from-noise-in-godot/), and
  [one that took four tries](https://sinopskyd.itch.io/phosphor/devlog/1729809/it-took-me-four-tries-to-make-a-waterfall).

## The rocks
One engine makes and draws the rocks of the Marsh, the Stream, the Volcano and the Beach, and all there is on the three
[rocky maps](#the-rocky-maps); it is meant for the maps to come as well. The Exotic Dunes keep rocks of their
own (`formations.js`, which it grew out of), and so does the Exotic Beach (`basalt.js`). The Exotic Stream has none.

| | |
|---|---|
| `rockkinds.js` | what rocks there are, in numbers: 77 shapes, nine kinds of stone, and what comes to lie or grow on them |
| `stones.js`, `stoneshaders.js` | the engine: makes the shapes, draws the rocks, and keeps what everything else reads of them |
| `lying.js` | what lies loose on them (snow, sand, ash), as a layer with a depth of its own that a stroke clears |
| `rocks.js` | where they stand on the four older maps, and which they are there (`STREWN`) |
| `crags.js` | the rocky maps: their land, and every rock on it (`edge`: a headland's rim and how deep it falls; `stacks`: the great rocks beyond it) |
| `canyon.js` | the Rocky Dunes' cliffs, one skin of rock each (`canyon` in `crags.js`: the line they stand on, the bed the sand lies lowest along, the dunes) |
| `cliff.js` | the cliff of the Rocky Snow and of the Rocky Falls: one skin of rock from under the snow or the turf over the edge and right down, worked out once as the map opens; where its rock has broken away, the land ends |
| `valley.js` | what the Rocky Snow's headland looks down on: the valley with its frozen river, the mountains behind, and the mist that fills it as it snows. Nobody walks there and the camera's blur never has it sharp, so it is three small pictures (land, skin, sun) on one coarse mesh; and the Rocky Falls' gorge, further off than its pools |
| `cascade.js` | the Rocky Falls' land under the rim, from a list of pools and ridges: where the water goes over, how the turf lies on the rock, where each pool's water stands and which way it runs |
| `massif.js` | the rock of the Rocky Falls' ridges: one skin round each of their levels, all cut the same way, worked out once as the map opens |
| `pools.js` | the water of those pools |
| `drift.js` | the foam on them, carried along by the water |
| `vapour.js` | the mist on the lowest of them, carried along from the splashes it comes off |
| `falls.js`, `fallshaders.js` | the Rocky Falls' falling water, the surge, thrown water and mist where it comes down, the spray over that and the bow in it (the shaders: the pools' and their foam's too) |
| `whitewater.js` | the small pictures all their white water is painted from |
| `bushes.js` | the bushes and pines along the top of the Rocky Falls |

**A shape is a recipe.** Rock breaks along its joints: three sets of them, about square to each other, and the same way round
through a whole outcrop. How far apart they lie tells one kind from another, and what has worn it since does the rest. So a
recipe says how a rock is cut (up to three bodies of flat planes), how it is jointed (how far apart, how tipped, how many never
opened, how many blocks have dropped out), and how it is worn (rounded, rolled, chipped, hollowed, fluted, its foot eaten in):

| | Shapes |
|---|---|
| massive, as granite: the weather takes the corners first | boulders, great boulders ice has carried, tors |
| jointed, as limestone: walls and steps | cliffs, fallen blocks, monoliths, leaning slabs |
| bedded, as sandstone: hard beds stand out, soft ones are hollowed | ledges, towers, buttes, domes, a pedestal, slabs |
| leaved, as slate | plates |
| basalt | columns, rafts of lava crust |
| cut by falling water, 2 to 10 m high here | low islets, stumps of great slabs, the ends of ridges |
| rolled by water | round boulders, cobbles |
| what the frost has split off | shards |

**Made once, on the graphics card,** as a map that uses it opens (its *kit*: 17 to 22 shapes on a rocky map, 0.4 to 0.5 s on an RTX 4070
laptop; 7 on the Marsh, 0.1 s). A rock is kept as a picture: how far out it reaches along each of a fan of rays. That gives its mesh, which way it faces, its
worn edges, its creases, how much sky it sees, and its markings. A shape is drawn at any size, turned, stretched, tipped and
mirrored, so few of them go a long way.

**Its colour** is a ramp of eight tones, mixed for midday as a painter would (cool in the shade, warm in the light), and two more
piles of another hue at the same lightness, into which it goes over in broad patches (`STONES`: pale, honey, grey, red, violet, umber, gorge, lava, basalt).
At other hours it is seen in the light that the map's own ground is in then (`relight`).

**What lies on it** is a table too (`COATS`: moss, two lichens, rust, desert varnish, dust, snow). Each says where it wants to be: on what faces up,
toward some side, near the ground, in the creases, off the edges, in patches; how softly it ends, and how much its rim stands out.
Moss keeps to the tops, the shaded side and the damp foot, lichen to dry, bare faces, rust runs from the joints down, dust and snow lie on the ledges
and in the lee. A map has up to five, one over the other, and each rock its own share of them. Snow follows the weather.

**What lies loose** (snow, sand, ash: `loose` in `COATS`) is no colour of the rock's but a layer over it (`lying.js`), kept as seen from above, 46 m
across at 2.2 cm a point. The rocks and the cliff are drawn from above once as the map opens: how high they stand, and how much the layer wants to
lie at each place. It keeps off drops steeper than about 65°, and how deep it is goes by how far it is to where it ends: so it lies in
caps, thick in the middle and round at the rim, up to 15 cm of snow or 3.5 cm of sand. Where it lies the rock is drawn that much higher, the light falls on
the layer's own surface, and it throws a shadow on the stone under its rim. A stroke clears what is within its reach (not what lies on a ledge over it or
under it), shoves some up into a ridge round that, and throws the rest off the rock. It comes back by the same clock as a path in the snow or a groove in the sand
(*refill*): in about 40 s of steady snowfall or a breeze, hardly at all in clear winter weather. It grows: first where it settles first (in nooks, and by a
noise), and from there outward, thin at its front. What a change of weather adds grows on from what already lies, toward how the weather will leave it; what
it takes away melts off in a few seconds. The rocks read it evened out over its points (`lieSmooth`): down a steep side those lie far apart, and its edge there had teeth. It is worked out a few times a second and the rocks go from one such step to the next, so it moves in every frame. (It used
to be laid out afresh every so often instead: whole patches of it stood there from one frame to the next, up to 16 cm deep.)

Where it comes down to a rock's foot it and what lies on the ground are one. A small picture (`uJoin`, 9 cm a point, worked out from the layer in every frame
that moves) says how much of the feet round a place it covers, how high it stands there and how that slopes; the ground and the rock both take their slope, tone
and light from it there, and the dark round a rock's foot goes wherever it is covered. So the snow runs up over a low rock as over a bump, and as it comes back it
creeps up from the ground first. It banks up steeply close to the rock and runs out over a longer way; and no strip of the ground right at such a foot lies in the rock's own
shade. The rocks, and the headland's own, run on under the snow, so a path in it goes no deeper than 4 cm over them (`uBury`, drawn once as the map opens: how far down the
rock lies): else that came bare in it, cut off along the path's near side. Stones less than 60 cm across do stand bare in it, down to its floor; and a groove in the sand is too shallow for any of this. On the maps whose ground it is the same as (`joins`: the rocky ones; not the Volcano).

**Painted, not modelled.** Big planes in a few clean tones; detail only where planes meet. The planes, their tones and the patches of other
hues are worked out for each point of the picture, in metres on the rock (`CUT` in `stoneshaders.js`), so they are as crisp on a crag 25 m high as on a
stone one can lift. (They were kept in each shape's own picture and grew with the rock: 1 to 3 cm a point on a small one, 8 to 15 on the great ones, and up to
58 where that was stretched. That is what looked smeared.) A thin worn light on the edges, broken; dark in the
joints; the ground's colour thrown up under them, and a soft dark where they meet it. In water: a dark wet
band and a green film, and round them the water draws its own broken light; in the Volcano's magma their feet glow.

**What the others read.** `layRT`: the rocks laid down along the light, for their shadows on the ground, on each other and on
themselves. `uRock`: how near the nearest one is, and that shadow (the grass stands clear of them and leans away, the ground is bare round them,
the water darkens, and on the Stream there is white water in `b` and `a`). To the code: `topAt` (what the clippings land on), `meets` (the
cursor; it goes through a rock where that is seen through) and `rim` (where the water cuts it: `flow.js` turns the current round it).

**A tall rock that stands in the way** is seen through round the middle of the picture, as on the Exotic Dunes (`SEE`). What holds the land up
never is.

**For a new map:** say which stone it is of, what lies on it and where each rock stands, then `stones.open(kit, list)`, `stones.wear(look)`, and
`stones.update(...)` each frame (all three are described in `stones.js`). For a new kind of rock, add its recipe to `SHAPES`. `rocktest.mjs`
checks that every shape can be made.

**On the four older maps** the rocks stand where they stood; only what they look like has changed. (They were boulders of sixteen planes, all
drawn from one function, with *natural* and *painted* looks to choose from; *Bed → drawn as* is now for the bed alone.)

**Cost** (game camera, 1920×1080, 14:00, RTX 4070 laptop, the two versions by turns, the best of three): the Marsh 11.1 ms a frame, as before;
the Volcano 7.4 (7.3 before), the Beach 10.0 (9.6), the Stream 12.6 (11.8); the Meadow, for comparison, 6.4. The Meadow, the Snowfield, the Dunes,
the Exotic Dunes and the Exotic Stream draw the same picture as before, to the pixel; on the Exotic Beach only the
spray, which falls at random, comes at other places.
The planes worked out for each point and the layer on top came later, and cost up to 1.6 ms (the quickest tenth of single frames, by turns): the Rocky Snow
8.9 ms (7.3 without), the Rocky Highland 9.5 (8.7), the Rocky Meadow 9.2 (8.4), the Rocky Dunes 8.4 (7.5), the Volcano 8.0 (7.9). Their
chance comes from a small block of numbers (`uRough`: `chances` in `stones.js`); worked out for each point it was a good deal dearer. Laying the layer down
as a map opens or the weather turns takes about 2 ms, a stroke under 1, a step of its growth 1.4 (four a second in steady snowfall).

Two things to keep: three.js never draws more of an instanced geometry than it held the first time, until that is disposed of (`give` in
`stones.js`: without it a map opened after another lost a third of its rocks); and a shape's depth has to be smoothed before its creases are read off
it, or ledges get a comb of dark teeth (`stoneSmoothFrag`).

### Research: rocks
- *How they break and wear.* Joints come in sets that cut a rock into blocks, close together or far apart
  ([joints](https://en.wikipedia.org/wiki/Joint_(geology))). Granite weathers fastest at its corners, underground first, which leaves
  round stones and stacks of them ([tors](https://en.wikipedia.org/wiki/Tor_(rock)),
  [Dartmoor](https://iugs-geoheritage.org/geoheritage_sites/granite-landforms-of-dartmoor/)). Frost splits it into sharp blocks that lie at its foot at
  about 35°, the largest rolled furthest ([scree](https://en.wikipedia.org/wiki/Scree)). Salt and wind hollow out sandstone
  ([tafoni](https://www.nps.gov/articles/tafoni.htm), [honeycombs](https://en.wikipedia.org/wiki/Honeycomb_weathering)).
- *What grows on them* goes by light and damp: which way a face looks, how steep it is, how rough
  ([lichens](https://anbg.gov.au/lichen/ecology-habitats-micro.html), [mosses](https://link.springer.com/doi/10.1007/BF00044789)). By a stream it is zoned: bare
  and dark where the water scours, moss just over that, lichen on the dry tops
  ([the Salmon River](https://complete.bioone.org/journals/evansia/volume-42/issue-1/0747-9859-42.1.11/Moss-and-Lichen-Reestablishment-on-the-Salmon-River-in-Idaho/10.1639/0747-9859-42.1.11.full)).
- *How they are painted.* A few planes first (top, front, side), each with its own tone; cracks and accents only where planes meet; the light side warm,
  the shade cool ([simplified planes](https://gurneyjourney.blogspot.com/2008/09/simplfied-planes.html),
  [rocks and shallows](https://gurneyjourney.blogspot.com/2009/08/rocks-and-shallows.html),
  [rocks and cliffs](https://drawpaintacademy.com/paint-rocks-cliffs/), [a rocky creek](https://drawpaintacademy.com/rocky-creek/),
  [three tips](https://streamlinepublishing.com/inside-art/rocks-are-hard-three-quick-tips-for-painting-better-ones/),
  [the Ghibli style](https://gurneyjourney.blogspot.com/2018/05/painting-in-ghibli-style.html)). Grass over a rock's foot is what seats it.
- *How others make them.* Big flat faces, bevelled edges, little noise, and moss or dust laid on by which way a face looks
  ([Unity](https://docs.unity3d.com/Packages/com.unity.shadergraph@17.2/manual/Shader-Graph-Sample-Production-Ready-Rock.html),
  [80.lv on shaders](https://80.lv/articles/setting-up-rock-shaders-in-unreal-engine-4),
  [80.lv on style](https://80.lv/articles/simple-stylized-approach-to-environments/)); blocks cut out of a whole by its joints
  ([Implicit Blocks](https://hal.archives-ouvertes.fr/hal-02926218)).

## The bed under the water
What lies under the Marsh, the Stream and the Dunes' puddles (`bed.js`; `bedAt` in shaders.js). It was a smooth
brown trough with evenly strewn, brightly coloured round pebbles, none touching, sinking in or lying on another.

- *The stones* are one tile, 3 m across, drawn once from above when a water map is first shown (`createBed`):
  cobbles (7-26 cm) shoulder to shoulder, pebbles filling the gaps they leave, gravel in what is left, about 4600
  in all. Each is a worn stone with flat facets, as the rocks are, and where two overlap the higher covers the lower.
  The tile holds how they lie, how high they stand and their colour: mostly warm grey, sandstone, slate and umber,
  differing more in lightness than in hue.
- *Sorted as water sorts it* (`bedLay`). Sand or silt stands in the stones at some height: low, and they lie bare
  and packed with dark gaps between; high, and only the tops of the largest show, half buried. That height goes by
  how hard the water runs. On the Stream cobbles lie bare in the fast middle and between the bends, gravel beside
  them (the same tile, 2.3 times smaller, turned), and sand on the bars inside the bends, along the banks and in a tail
  behind each rock, combed into small ripples across the current. The Marsh is silt, with stones bare only here
  and there round the rims. Up the bank it all goes under dark earth.
- *Relief.* The stones stand up to 8 cm over the sand: each pixel follows the view ray down to the first one it
  meets, so near ones hide what lies behind them. They are lit by how they lie, throw short shadows toward the side
  away from the sun, and darken in the gaps, by how far a spot lies under the mean height round it.
- *Algae* (*algae on the bed*; 0 none): a soft olive film on their tops, in patches, thicker in slack water, with a
  little silt settled on them there.
- *The Dunes' puddles* have no stones: their sand lies smooth, with darker silt in soft patches over the deeper middle.
- *Grass at the water* narrows to its foot, where it can be seen. (It stood on square-cut ends, like a step along the bank.)
- *Rocks standing in it* are seen going down for a couple of hands, then take the bed's tone and are lost in the water.
- *Cost* (RTX 4070 laptop, 1920×1080, game camera; measured while a game was using the GPU, so only the difference
  counts): 1 to 3% more a frame on the Stream and the Marsh. The first load is as long as it was.

### The painted look (the bed)
A second look for the bed, to compare: *Bed → drawn as* in the panel, or `P.marsh.look` (`painted`, the default, or
`natural`). It changes at once. The natural one is richer in detail than the grass beside it; this one is drawn in as few
tones as the grass is. (The rocks had two looks as well; now they have one: [The rocks](#the-rocks).)
- *Bed* (`bedPaint`): smooth pale sand in two close tones, and groups of large soft stones, 10-54 cm, with a light top
  and a cool side. They have a tile of their own (5 m, 137 stones, drawn when the look is first chosen) and gather
  where the current is quick, by the same `bedLay`.
- *Cost* (RTX 4070 laptop, 1920×1080, game camera): none to speak of in a frame. Both are compiled whichever is on, which
  adds up to half a second to the first load; each look's tile is drawn when first shown.

### Research: waterbeds
- Creeks sort what they carry: coarse stones stay where the water runs fast and shallow, fine ones settle where it
  slackens, in the pools' margins and in the shelter of larger stones, so a bed is patchy, never an even mix.
- Artists who build riverbeds lay the big stones first and smaller ones in their gaps, blend them by height so they
  overlap, let the mud climb the stones' feet instead of meeting them in a line, and give each stone its own tone from
  a narrow range.
- Painters keep the bed warm and detailed in the shallows and let it go soft, cool and dark with depth; what the
  water mirrors is drawn toward the middle tones, its lights darker and its darks lighter.
- Foam in clean fresh water does not last: its bubbles run together and burst as the water drains out of them.
- Sources: [building a riverstones bed (80.lv)](https://80.lv/articles/building-riverstones-bed-in-substance-designer),
  [stylized water and pebbles in UE5 (80.lv)](https://80.lv/articles/ue5-powered-stylized-water-pebbles),
  [how to paint water](https://drawpaintacademy.com/how-to-paint-water/),
  [Muted colors, softer edges](https://gabor-svagrik.squarespace.com/gabor-svagrik-blog/2023/4/20/muted-colors-softer-edges),
  [riffle-pool sequence (Wikipedia)](https://en.wikipedia.org/wiki/Riffle-pool_sequence),
  [sediment sorting in pool-riffle streams (USGS)](https://pubs.usgs.gov/publication/70018577),
  [foamy flows (APS)](https://physics.aps.org/story/v7/st22).

## Research: the water's edge
- *What the eye sees there.* Water wets most banks, so at the contact it climbs a millimetre or two in a
  curve (the meniscus). Tilted toward the eye at a far bank, it catches the sky over the bank, between the
  bank and its reflection, which is darkest and truest right next to it. Small ripples arriving at the
  edge catch the light in short pieces. Painters set the waterline with a thin light line or a few
  broken highlights, keep it from running round as an outline, and break the bank's line with small
  irregularities. Reflections are duller and darker than what they mirror.
- *Wet ground is darker.* Water fills the pores of soil and sand, so light goes further in and is
  absorbed more, and less is scattered back out of the surface. Wet sand and soil are darker and
  more saturated, and a thin film of water gives them a faint sheen.
- *Shallow water is clear.* Over the first centimetres the water takes little of the light, so the
  bed shows through almost unchanged and the mirror (by the angle, not the depth) is what changes.
- *How games draw it.* Most stylized water finds the shore from the depth behind the surface (or a
  distance-to-shore map) and draws a band of foam or a light line there, with noise thresholds so it
  breaks into pieces, and moves it along a flow map. A full-screen pass must also smooth the cut where
  the water meets the land, or it steps along the pixels and follows the terrain mesh's facets.
- *How it moves.* Small waves run up a bank and drain back (swash and backwash: the uprush comes in with
  the wind, the backwash runs straight down the bank), so the edge is wet and dry by turns from second to
  second. Foam floats with the surface water and gathers on the shore downwind, in coves and in eddies,
  cream to tan rather than white. Games move edge foam by scrolling and distorting the thresholded
  noise, often in two phases along a flow map, and change it as it goes so the pieces come and go.
- Sources:
  [Gurney: painting in the Ghibli style](https://gurneyjourney.blogspot.com/2018/05/painting-in-ghibli-style.html),
  [what Kazuo Oga thinks about](https://animationobsessive.substack.com/p/what-kazuo-oga-thinks-about-when),
  [reflections in art: how to paint perfect reflections on water](https://eclecticlight.co/2015/11/30/reflections-in-art-2-how-to-paint-perfect-reflections-on-water/),
  [painting reflections: the ultimate guide](https://paintingwithwatercolors.com/2023/07/painting-reflections-ultimate-guide),
  [how to paint water](https://drawpaintacademy.com/how-to-paint-water/),
  [Clip Studio: drawing water](https://tips.clip-studio.com/en-us/articles/1067),
  [Clip Studio: water surfaces](https://tips.clip-studio.com/en-us/articles/8484),
  [water reflections in photographs](https://shotkit.com/water-reflection/),
  [HKO: why wet sand looks darker](https://www.hko.gov.hk/en/education/earth-science/optical-phenomena/00362-why-does-wet-sand-look-darker-than-dry-sand.html),
  [Live Science: why wet things look darker](https://www.livescience.com/62604-why-wet-fabric-is-darker.html),
  [Ameye: stylized water shader](https://alexanderameye.github.io/notes/stylized-water-shader),
  [stylized water surface (gamedev.net)](https://gamedev.net/shaderlab/37-stylized-water-surface/),
  [foam with flow mapping (gamedev.net)](https://gamedev.net/shaderlab/53-foam-with-flow-mapping/),
  [a semi-procedural cartoon foam shader](https://www.gamedeveloper.com/programming/how-to-create-a-semi-procedural-cartoon-foam-shader),
  [toon water for the web](https://code.tutsplus.com/creating-toon-water-for-the-web-part-1--cms-30447t),
  [making a stylized water shader in Unity (80.lv)](https://80.lv/articles/tutorial-making-a-stylized-water-shader-in-unity),
  [heyitsjosh3D's stylized water in UE5 (80.lv)](https://80.lv/articles/a-new-breakdown-on-creating-stylized-water-in-ue5/),
  [Ghibli-style water (Roblox forum)](https://devforum.roblox.com/t/feedback-on-cartoonghibli-water/1770817),
  [creek bank photographs (Unsplash)](https://unsplash.com/s/photos/creek-bank),
  [swash zone dynamics (Coastal Wiki)](https://www.coastalwiki.org/wiki/Swash_zone_dynamics),
  [USGS: the swash regime](https://www.usgs.gov/centers/spcmsc/science/swash-regime),
  [MPCA: frequently asked questions about lakes](https://www.pca.state.mn.us/water/frequently-asked-questions-about-lakes),
  [Maine DEP: foam on lakes](https://www.maine.gov/dep/water/lakes/foam.html),
  [foam edge water shader (Godot Shaders)](https://godotshaders.com/?p=10546).

## Research: foam
- *What it is.* Natural foam on rivers and ponds forms where organic matter from decaying plants (its
  surfactants) lowers the water's surface tension and turbulence whips air into it. It is cream to tan,
  rarely pure white; bright white, lasting foam is usually detergent.
- *Where it goes.* It floats with the surface water and collects where that water converges. In a creek
  that means the seams between fast and slow water, the eddies behind rocks and along the banks, and a
  line down the middle of the current behind an obstacle (fly fishers' foam lines, which carry the
  food). On still water the wind drives it to the bank downwind, in streaks along the wind (windrows).
- *Behind a rock.* Water piles into a pillow on its upstream face and parts round it. Behind it a pair
  of eddies turns back toward the rock (the Föppl vortices behind a cylinder), and eddies shed off its
  flanks in turn. The wake reaches downstream, and a V of waves spreads from the rock where the water
  runs fast. Where it is slow, the water just meets the rock.
- *How games draw it.* Most stylized water draws foam where the surface meets anything, from the depth
  behind it. That gives every object a clean white ring, which is how the first rocks here got theirs. Other
  approaches: edge foam by the distance to the shore; foam carried on a flow map (Valve); or foam as a
  simulated quantity the flow carries (Crest). Here the current round the rocks is known in closed form
  (potential flow round a cylinder, with a wake), so each flake is simply carried through it.
- Sources:
  [EPA Tasmania: foam and foam lines](https://epa.tas.gov.au/environment/water/water-topics/foam-and-foam-lines),
  [Foam line (Wikipedia)](https://www.wikipedia.org/wiki/Foam_line),
  [USGS: organic geochemistry and sources of natural aquatic foams](https://www.usgs.gov/publications/organic-geochemistry-and-sources-natural-aquatic-foams),
  [MKWC: a river lover's guide to river foam](https://www.mkwc.org/klamath-waypoint-blog/a-river-lovers-guide-to-river-foam-its-not-all-bad),
  [fly fishing foam lines](https://www.si.com/onsi/fishing/fly-fishing/beginner-fly-fishing-foam-lines),
  [UC Davis: rocks, rafts and rivers, a primer on hydrodynamics](https://cwseducation.ucdavis.edu/class/106/synergy-rocks-rafts-and-rivers-brief-primer-hydrodynamics),
  [Frostburg: river dynamics](https://www.frostburg.edu/faculty/rkauffman/_files/images_swr/Ch04_RiverDynamics_v2.pdf),
  [Potential flow around a circular cylinder](https://en.wikipedia.org/wiki/Potential_flow_around_a_circular_cylinder),
  [toon water (Godot Shaders)](https://godotshaders.com/shader/toon-water/),
  [toon water intersection foam](https://gist.github.com/BanchouBoo/3a219148b29dbac4747321476c0df501),
  [Nimue's stylized water (80.lv)](https://80.lv/articles/how-to-build-stylized-water-shader-design-implementation-for-nimue),
  [approaches to realtime foam rendering (80.lv)](https://80.lv/articles/breakdown-back-approaches-to-realtime-foam-rendering/),
  [real-time shoreline simulation (80.lv)](https://80.lv/articles/real-time-shoreline-simulation-in-custom-c-coastal-renderer),
  [Vlachos, Water Flow in Portal 2 (SIGGRAPH 2010)](https://www.advances.realtimerendering.com/s2010/Vlachos-Waterflow(SIGGRAPH%202010%20Advanced%20RealTime%20Rendering%20Course).pdf),
  [Grimes, nonstandard textures (GDC 2011)](https://www.hlportal.de/files/GDC2011_BronwenGrimes_NonstandardTextures.pdf),
  [Crest ocean simulation: foam](https://crest.readthedocs.io/en/4.14/user/ocean-simulation.html),
  [creek foam photographs (Unsplash)](https://unsplash.com/s/photos/creek-foam).

## Research: palettes for the time of day
The look is soft, painterly and cozy: a hue-shifting ramp (teal shade → yellow-green light), no pure
black, nothing neon. What the sources agree on, and how each point shaped the keys:
- **Tiny Glade** (the camera's model) is described as warm, dynamic lighting with a vibrant pastel
  palette, and lets players set the hour on a 24-hour clock; its developers replaced three hand-tuned
  presets (noon, sunset, midnight) with times of day that all hold together and blend smoothly into
  each other. Hence a continuous clock with blended keys, not three looks.
- **Golden hour** (low sun) is warm light, about 2000-3000 K against roughly 5500 K at midday, and the
  shade facing away from it turns relatively bluish (Gurney). So the warm end moves to gold and amber
  while the cool end stays blue-teal, and the contrast between them is the day's strongest.
- **Blue hour** is cool (9000-12000 K) and nearly shadowless, in blues, teals and violets. So the ramp
  goes blue through teal to a pale straw, with the light-driven shading turned well down.
- **Moonlight** is the sun's white light, yet painters render it bluish or greenish: night vision moves
  to the rods (the Purkinje shift), and the eye's peak sensitivity shifts toward blue, so greens hold
  up while reds and warms sink to near black. So night is blue-green and low in value, never pure black. It was
  also compressed in value at first, and that read as one flat blue haze (at midnight the Meadow's brightest and darkest twentieths were 34 of 255
  apart). [A nocturne still needs its full balance of values](https://theartistsroad.net/articles/colorsofthenight), so the moonlit side is now clearly
  lighter and greener than the shade (82 apart), as it always was on the Dunes, and the water is teal over a moonlit bed, not brown.
- **Ghibli** backgrounds change colour by time of day, avoid neon and electric greens, and blend grass
  into the ground despite its different shade; general practice is to match the light's colour to the
  sky's. So every key keeps the ramp's structure (only its ends move), and the distance haze follows
  each key's sky.
- Between golden hour and blue hour a straight blend goes grey-olive, so a rosy sunset key (orange-pink
  lights, violet shade) sits between them.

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

The sun's and moon's paths, the sky and the light on the water:
[solar equations (NOAA)](https://gml.noaa.gov/grad/solcalc/solareqns.PDF),
[solar azimuth](https://en.wikipedia.org/wiki/Solar_azimuth_angle),
[the full moon opposite the sun, high in winter (timeanddate)](https://www.timeanddate.com/news/astronomy/moon-december-2025),
[Belt of Venus](https://en.wikipedia.org/wiki/Belt_of_Venus),
[glittering light on water (NOAA)](https://psl.noaa.gov/outreach/education/science/glitter),
[stylised sky with sun and moon (Godot Shaders)](https://godotshaders.com/shader/stylized-sky-with-procedural-sun-and-moon/),
[painting in Ghibli style (Gurney)](https://gurneyjourney.blogspot.com/2018/05/painting-in-ghibli-style.html).

## Frame time

Median ms a frame, game camera, 1920×1080, 14:00, RTX 4070 laptop, the two versions drawn in turn:

| | Meadow | Snowfield | Dunes | Marsh | Stream |
|---|---|---|---|---|---|
| before | 7.9 | 7.3 | 6.8 | 16.7 | 16.6 |
| now | 5.8 | 4.9 | 4.6 | 8.6 | 11.8 |

(The Volcano came later: 5.1, with the Meadow at 5.2 and the Marsh at 9.0 in the same run. And the Exotic Dunes after it: 6.9,
with the Volcano at 6.2, the Meadow at 6.0 and the Dunes at 5.0. And the Beach: 8.3, with the Meadow at 7.0 and the Marsh at 10.7.
And the Exotic Beach: 10.6, with the Meadow at 7.1, the Beach at 11.2 and the Marsh at 15.3, all four with another view of the game
drawing beside them. And the four rocky maps there were then: 7.2 to 8.2, with the Meadow at 6.4 and the Marsh at 11.1.)

- **No geometry shader.** WebGL reads a `flat` value from a triangle's last corner and Direct3D from its first,
  and Chrome on Windows made up the difference by sending every blade through a geometry shader. The page now
  asks for the first corner (`firstCorner` in main.js). So a `flat` value must be the same at all three corners,
  as every one here is.
- **The water mirrors half the blades,** broader and in fewer rows (`buildMirrorBlades`). Bent and smeared by the
  water it looks the same.
- **Nothing waits on the graphics card in mid-frame.** The godrays' probe is read back behind a fence
  (`probeStart`, `probeTake`), and what three.js asks about a shader at its first draw is asked beforehand,
  between frames (`readyAsked`). `compileAhead` covers the first mow, sowing and hand stroke too.

The Meadow and the Snowfield come out the same as before to the pixel, the Meadow's godrays included; on the
Marsh and the Stream only the reflections differ, by a blade here and there.

## Compile time (the first load)

The first time a browser opens the page it has to compile the shaders; after that it keeps them. On Windows
they go through Direct3D's compiler, which pastes in every call and unrolls every loop it can count, and
slows down far faster than the code grows. The Meadow's first load took about a minute and a half, nearly
all of it in two shaders: the terrain bake (70 s: the Dunes' height, five times over) and the ground (38 s:
the soft edge of a mown path, 36 texture reads pasted in ten times). And the first path mown in the snow, or raked
in the sand, froze the game for about a minute more, as the ground's trench shader compiled only then.

| first load, nothing kept (RTX 4070 laptop, Chrome) | before | now |
|---|---|---|
| Meadow | 118 s | 4 s |
| Snowfield | 118 s | 6 s |
| Dunes | 119 s | 7 s |
| Marsh | 145 s | 12 s |
| Stream | not measured | 11 s |
| Volcano | (came later) | 6 s |
| Exotic Dunes | (came later) | 7 s |
| Exotic Stream | 20 s | 15.5 s |
| Beach | 15.5 s | 12.5 s |
| Exotic Beach | (came later) | 7.4 s |

(The times before are with each shader compiled on its own, to time it; without that the Meadow took 91 s. The Exotic Stream and the Beach were
timed on another day, before and after more of the water went into loops (below); that day the Marsh went from 13 s to 11, the Stream from 16 to 13 and the Dunes from 8 to 7.)

What keeps it short, for new shader code too:

- **Loops the compiler can't count.** What is worked out several times over (a height at five points, a path's
  edge at nine) is a loop whose length comes from a uniform or `LOOP_N`, not several calls.
- **Only the map's own code.** Materials set `LAND` (terrain and paint bakes), `COVER` and `SNOW_DIP` (the
  ground), and `FLOWING` (the Stream) and `SANDY` (the Dunes' puddles, which run into what is raked beside them) on the water, with `SEA` (the Beach; the Exotic Beach's sea and its stone are shaders of their own),
  `HOT` (the Volcano) or `MIST` (the Exotic Dunes) on the air and the finish, `VIOLET` (the Exotic Dunes, and what flies on the Exotic Stream) on the grass and what flies, and `SALT` (the Exotic Stream) on its grass and water, so a map compiles only what it draws. Before `SANDY` the grooves came along on the other water maps too, and the Marsh took 14 s, the Stream 16.
- **All at once.** `compileAhead` (main.js) asks for everything a map draws with as it opens, and the browser
  compiles it in parallel. It covers what shows only later too: a path's trench, the cuttings, the Dunes' rain. What is drawn
  then and there (the bed's tile of stones) goes last: whatever is asked for after it waits for its shader.

The water shader is what is left (about 9 s, the Stream's 10 s): it is long all through, and no one part of it is slow. What it works out several
times over (the ripples at four points, the grooves beside it, and on the Beach the waves along the ray) is in such loops since the Beach came, which took
an eighth off the Marsh's first load, a sixth off the Dunes' and about a fifth off the others'.
Going to a water map for the first time from another holds the game up that long, once (to the Volcano, 3 s; to the Exotic Dunes, 4; to the Beach, 7; to the Exotic Beach, 4; to a rocky map, 2 to 3). Between the Marsh and the Dunes the one's
water draws the other's till that has compiled (`waterNow`), so the game stands still for 3.3 s there, as before they were two, and not for 7.6.

None of it changes the picture: 19 frames across the five maps (noon, dusk, night, rain, mown, raked) differ
from the ones before in at most 0.007% of their pixels, rounding at blade edges. Frame times are the same.

## The music
The music is off when the game opens. Press play in *Field notes → Sound*, and the songs in `music/` play for as long as
the game is open, in a shuffled order. A song that has played does
not come again until every other one has; then all of them may, in a new order. Those that closed the last
round wait a little longer, so that at least half of the others always come in between. What has been heard
is remembered in the browser (localStorage), so a reload goes on with the round. A song counts from the
moment it starts, also when it is picked by hand or skipped.

A song eases in over 3 s and out over 4 s, and between two songs there are 30 to 60 s of quiet, a new random
length each time. The volume and all of these times are in the same tab and in `params.js` (`music`).

**To hear any song at any time,** pick it from the list in that tab: the one playing is marked, and a click on one plays
it at once. Above the list:

- a bar for the place in the song, to drag (or, with the arrow keys, a second at a time);
- back (to the start of the song, or in its first 3 s to the song before), pause and play, and next, which
  also cuts the quiet between two songs short;
- *Loop*: the song starts again as it ends, with no quiet between, until this is off;
- *Shuffle*: turned off, songs follow the list.

In the quiet it says which song comes next, and when. Wherever a song is taken up, it has the level that
belongs to that place, so its ease out can be heard by going to its last seconds. Nothing clicks: the sound
comes down over 0.15 s before each cut. Loop and shuffle are for trying things out and are not kept: the
game always starts shuffled, with no loop.

**To add songs, or to replace them,** run `npm run music` with the files, wherever they are:

```
npm run music -- "path/to/Late Summer.wav" "path/to/Clover.wav"
```

(or put them in `music/` and run it with no names). It makes an mp3 of each in `music/`, which is all the
game needs: a running dev server takes it up at once. **The file name is the title** on the ribbon (a `#` or
`%` is spelled out, as neither can be in a web address). A file with the name of a song already there
replaces it, and deleting an mp3 takes that song out. The files given are only read, and originals kept in
`music/` stay out of git. It needs [ffmpeg](https://ffmpeg.org). What it does to a song (an mp3 put straight
into `music/` plays too, but without this):

- **One loudness.** Each song is brought to −18 LUFS, loudness as the ear takes it (EBU R 128). It is one
  fixed change of level for the whole song, so nothing within the mix is altered, but for peaks that this
  would take over −1 dB: those moments alone are held back, and the tool says by how much.
- **No dead ends.** What is over 40 dB softer than the song itself is cut from its start and its end, so
  that the fades fall on music and the pauses last as long as they are set to.
- **Size.** A variable-rate mp3, about 1.3 MB a minute.

How it plays (`src/music.js`; the list of songs is `src/songs.js`, the ribbon `src/banner.js`, the player in
the panel `src/player.js`): an audio element feeds a gain for the fades, then one for the volume. The fades
run on the sound's own clock, so they stay smooth whatever the frame rate. Until play is
pressed it opens no sound device, and of the first song only its length is fetched. After that the next song is
loaded as soon as the last one ends, so each starts the moment it is due. In a tab that is not being looked at, the music
goes on. A file that cannot be played is passed over, with a warning in the console.

## The sounds
There is always something to hear: the place itself, and over it whatever you do. It begins with the first click or key,
as browsers keep a page silent until then. **`sounds/` has the files, and its [README](sounds/README.md) says what each is for
and how to put your own in its place:** save it under the same name, and that is all.

**The place.** Each map has an air of its own that never stops, and the hour and the weather bring the rest. They come and go
over a few seconds, as the weather itself eases over:

| | always | by the hour | by the weather | now and then |
|---|---|---|---|---|
| **Meadow** | the meadow's air | birds, most at sunrise; crickets after dusk | a breeze, rain | a songbird, an owl |
| **Snowfield** | thin cold wind | | hushed by falling snow; a blizzard's gale | the ice, a raven, an owl |
| **Dunes**, **Exotic Dunes** | wind over sand | crickets, faintly | sand blowing, a storm's gale, rain | a raven, a poorwill at night |
| **Marsh** | small water | marsh birds; frogs and crickets after dusk | rain, and with it the frogs by day too | blackbirds, a snipe, a frog |
| **Stream** | the stream, louder as it rises | birds; crickets | a breeze, rain | a songbird, an owl |
| **Exotic Stream** | the river | crickets, faintly | a breeze, salt blowing, a storm's gale | a raven, a poorwill at night |
| **Beach** | the far surf, and each wave as it comes up the sand | crickets, faintly | a breeze, a rough sea's weight, rain, a storm's gale | gulls by day |
| **Exotic Beach** | the sea in among the stone, and the swells that strike it close by | | a breeze, a rough sea's weight, rain, a storm's gale | gulls by day |
| **Rocky Falls** | the stream, and under it the falls, louder as one turns to them | birds; crickets | a breeze, rain | a songbird, an owl |
| **Volcano** | magma, a rumble under it | | blowing ash, an eruption; tufts on fire | gas breaking through, a raven |

It thunders only in a downpour. However many sound at once, they stay apart and don't turn to mud (`src/ambience.js`):

- each is let through only in its own stretch from low to high, and the lows, where sounds blur, are left to one at a time;
- what one would cover makes way for it: birds and crickets fall silent in the rain, and the meadow's air sinks under it;
- together they never pass a set loudness;
- and they step back to 0.6 while a song plays, over 8 s each way.

**What you do.** Each of the eight grasses has its own sound for being cut and for being sown, and so have the Marsh's reeds
(Opalgrass and Glasswort have none yet and borrow Fescue's). A
stroke cuts many times a second, so what came off is gathered up, and the scissors shut on all of it at once: louder the more
it was, faster the faster the hand. Where two grasses grow together, both are heard. The stroke is heard going through water,
sand, snow, ash and magma, and the cursor brushing through the grass; from the side of the screen it is on. The buttons,
the lists, the switches, the sliders and the shortcuts on the keyboard have their sounds too (`src/uisounds.js` listens to the page
itself, so a new button has its sound without a line of code). On a change of map one place's sounds only fade into the next's.

**The settings** are in *Field notes → Sound*: all of it on or off, how loud it is, and of that the ambience, the effects and the
buttons each on their own (`sound` in `params.js`). Turned off, nothing is loaded or run.

**How it plays** (`src/sound.js`; the list of files is `src/sounds.js`, what the hand does `src/handsounds.js`). As a file is loaded,
the silence before it is skipped, and it is brought to −20 LUFS by its loudest tenth of a second; so how loud each is to be is
set in one place, in dB, whatever file is there. As the settings are at first (`sound` and `music` in `params.js`) a calm place is
at about −55 LUFS at the speakers, a downpour at −50, a brisk stroke at −37 and a song at −28, and a ceiling keeps all of it
under full level. The long sounds are loaded when they are first due and forgotten a while after they were last heard: a minute of one takes 23 MB. A frame's share of the work
is 0.004 ms. In a tab that is not being looked at, the place goes on.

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
| `node scripts/fit.mjs [start.json]` | auto-fits tone and palette knobs to the references (coordinate descent on the in-page histogram; ~9 s a pass) → `presets/fit.json`. Art-direction choices are not fitted: per-blade jitter, deep blades and dark clusters are excluded, streaks are capped at 0.18, and sheen and cloud shade have floors |
| `node scripts/clip.mjs <view> <out.mp4> [secs]` | deterministic 30 fps motion clip |
| `node scripts/bench.mjs` | median GPU-synced ms per frame per view (`MAP=snow` / `MAP=desert` on that map) |
| `node scripts/abbench.mjs '<A>' '<B>'` | A/B two settings in one session, interleaved, so machine load hits both alike |
| `node scripts/mowtest.mjs` | real mouse strokes from the near blur through the focus into the far blur; prints tool strength by screen height and width |
| `node scripts/pushtest.mjs` | cursor push |
| `node --test scripts/inputtest.mjs` | real keys and drags on the game camera: W A S D, Q / E, right-drag and the wheel move it, left and middle drags don't; its view never leaves the play zone, it keeps off the cliffs, and what was mown stays mown (`SITE`) |
| `node scripts/parts.mjs`, `probe.mjs cases.json` | frame cost with parts hidden / of any named setups |
| `node scripts/ident.mjs save <tag>`, `diff <a> <b>`, `png <tag>` | pixel-exact stills of the default field (read straight from the drawing buffer), and how two differ, per pixel and in 16×16 block averages: proves a change leaves today's look alone (`MAP=snow` / `MAP=desert` on that map) |
| `node scripts/stages.mjs <tag> [species] [times]` | growth contact sheet: sows a patch of each species near the focus, stills at times after sowing → `.shots/stages/<tag>.png` (`DIST`, `HOUR`, `JIT` sprout jitter, `DOF=1`, `RAD` sowing radius, `MOWAT` mows across at that time, `ZOOM=1` the middle at full resolution) |
| `node scripts/poptest.mjs <tag> [deg] [steps]` | pops while turning: time frozen, the camera turned in sub-pixel steps; counts pixels that change a lot per step and marks them (`SOW=1`, `DOF=1`, `CROP=x,y` for a zoomed before/after/difference) |
| `node scripts/turntest.mjs <tag> [deg/frame] [frames]` | flicker while turning at 60 fps (pixels that jump and come back), by screen region, with a heat map; `DRAG=1` turns with a real right-drag (`SOW`, `DOF`, `STILL`, `BOX`, `STRIP`, `PRE`, `JS`) |
| `npm run music -- <song> ...` | readies songs for the game (*The music*; needs ffmpeg, not the dev server) |
| `node scripts/musictest.mjs` | tests the music as it is heard: records what Chrome plays, with short tones for songs, and checks that it is off until play is pressed, the fades, the pauses, the titles, the ribbon and the player in the panel; then a real song in the game itself |
| `node scripts/soundtest.mjs` | tests the sounds: on every map, in every weather, at every hour that there is something to hear, not too loud and not muddy; every file; each grass, map, button and shortcut by its own sound; the settings; and what comes out at the speakers. Run it after putting in sounds of your own |
| `node scripts/lavatest.mjs` | the Volcano: how the magma runs, the crust torn and closing, the ash raked, cuttings that burn up, tufts that catch fire, how it rises in an eruption, what its settings and weathers do, and none of it on the other maps |
| `node scripts/exotictest.mjs` | the Exotic Dunes: where the rocks stand and that none hides the middle, the mineral raked and drawn back over, its dust, its light after dark and at a touch, that nothing jumps between the sun's light and the moon's, Opalgrass, what its settings and weathers do, and none of it on the other maps |
| `node scripts/pinktest.mjs` | the Exotic Stream: its land the same to the code as on the screen, no rocks, the salt stirred and settling, pink let into the river and carried off, its light after dark, Glasswort, its weathers, and none of it on the other maps |
| `node scripts/beachtest.mjs` | the Beach: its land the same to the code as on the screen, the tide by the hour, the waves in each weather and that none lies past the crest of the sand, what a stroke leaves on dry sand and where they run, spray at the boulders, the palms seen through, the grass, that nothing jumps between the sun's light and the moon's, and none of it on the other maps (`SHOW=1` prints what it measured) |
| `node scripts/basalttest.mjs` | the Exotic Beach: its stone and its swell the same to the code as on the screen, the mound and the causeway with the deep on both sides, no holes in the stone, the swell in each weather, wet stone drying, where grass grows and what can be sown, what a stroke does, the spray and its sound, the fish and what frightens them, the light by day and by night, and none of it on the other maps (`SHOW=1` prints what it measured) |
| `node scripts/rocktest.mjs` | the rocks: a map has all of its own whichever was open before it, every shape can be made, on the rocky maps they stand in the ground and leave the middle open, the cursor meets them where they are drawn, and the snow, sand or ash on them comes off under it and comes back, a faint stroke taking its share; on the Rocky Dunes: the cliff before the camera is seen through evenly, the cursor goes through it and meets the far ones, the grass is dry at every hour, a dune's shade and a rock's shadow are one, and the rain wets the sand on the rocks |
| `node scripts/maps.mjs <folder> <map>[:weather][@hour][/yaw,..][*distance] ...` | stills of any map in the game camera, several ways round on one sheet each, to judge its layout by (`falls mesa:downpour@17.5/0,90*16`) |
| `node scripts/fireflytest.mjs` | the fireflies: when they are out, their flash and its climb, rain, the mower, the cursor, wind, a fast world, and no light without them |
| `node scripts/raintest.mjs` | the Meadow's weather: `W` and the list, each rain heavier than the last, easing in, and the clear day coming back as it was |
| `node scripts/dropdowntest.mjs` | the dropdowns' lists by mouse, finger and keys, the list of grass to sow, and that the bars and the panel fit any window (`SHOTS=<folder>` keeps stills) |
| `node scripts/paneltest.mjs` | the panel: every setting in it once and none cut off, setting and putting back, the search, the saved looks (`SHOTS=<folder>` keeps stills of the tabs) |
| `node scripts/songtest.mjs` | tests the order of the songs, the pauses and `npm run music`, on songs it makes up (needs ffmpeg, not the dev server) |
| `node scripts/vsold.mjs` | the game view against the previous version (serve `.shots/oldsite` on :5191) |
| `CAM='({yaw: s*18, dist: 9})' node scripts/clip.mjs game out.mp4 8` | clip with a scripted camera move |

Re-run `python3 scripts/match.py --export` if the references or their crop boxes change.

## Where it stands (M4, Chrome, 1920×1080, MSAA)
- **The ref5 look on an Intel Iris Xe laptop** (Chrome, Windows, game camera, interleaved runs):
  - At 1920×1080 it is about 10 ms a frame dearer than the previous commit (60 → 70 ms in `vsold`).
  - Most of that is the dyn bake (gusts, leaf shade and sunflecks), which now runs at 1024² for the
    leaf shade's crisp outline and sunflecks. It costs 4.2 ms a frame, against 2.9 ms at 768² and 1.5 ms
    at 512². *View → Performance → shade detail* trades the two.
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
  - It's a little higher than when dark spots were baked into the grass, because the darks are now only shadows and the streaks are kept faint by choice.
