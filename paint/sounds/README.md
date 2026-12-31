# The sounds

What each file here is for, how to put your own in its place, and where these came from. All of them are stand-ins from
free recordings, to be replaced one by one or all at once. (How the game plays them: *The sounds* in [../README.md](../README.md).)

## Putting in your own

**Save yours under the name of the one it replaces, and delete that one.** A running dev server takes it up at once.

- Any of `wav`, `mp3`, `ogg`, `opus`, `m4a`, `aac`, `flac` and `webm` will do, and another kind than before: `cut/fescue-1.mp3`
  can take the place of `cut/fescue-1.wav`.
- **Files that differ only in a number at the end are takes of one sound:** `cut/fescue-1` to `cut/fescue-5`. The game picks
  among them, never the same one twice running, and plays each a little higher or lower, louder or softer. Add as many as you
  like, or have just one, with or without a number. What is often heard (cutting, water, sand) gains most from more.
- **Loudness need not match.** Each file is brought to one loudness as it is loaded, so yours will sit where the old one did.
  How loud each sound is in the game is set in the code, in dB, and the last column below says where.
- **Silence at the start is skipped,** so that a sound comes the moment it is asked for. The start and the end are smoothed.
- **The long ones** (`ambience/`, `touch/brush`, `touch/stir`) go round and round, and need not be cut to loop: the end is
  blended into the start, over a quarter of the length, 4 s at most. 20 to 60 s is a good length. Best leave out what the ear
  would catch coming back, as one loud bird. Of several takes the game goes with one, another each time it is loaded.
- **Leave the lows to the air of the place.** Each long sound keeps to a stretch of its own from low to high (`low` and `high`
  in `LAYERS`, `src/ambience.js`), which is what keeps several at once clear. If yours sounds thin, lower its `low`; if they
  blur, raise it. `node scripts/soundtest.mjs` measures every map, weather and hour, and says which two get in each other's way.
- A file that cannot be played is passed over, with a warning in the console; so is a name with a `#` or a `%`, which cannot be
  in a web address.

## What each is for

| | heard | how loud |
|---|---|---|
| **`cut/`** `fescue` `wild` `rye` `clover` `moonfescue` `stormgrass` `ashgrass` `snowbend`, `reeds` | the scissors shutting on that grass (6 to 11 a second in a stroke); the Marsh's reeds | `SNIP` in `src/handsounds.js` |
| **`plant/`** the same eight | that grass being sown | `SOW` in `src/handsounds.js` |
| **`touch/`** `water` `sand` `snow` `ash` `magma` | the stroke going through it, over and over | `TOUCHES` in `src/handsounds.js` |
| `touch/splash` | the first touch of water | " |
| `touch/pop`, `touch/sizzle` | gas breaking through the magma, by itself; cuttings burning up on it | " |
| `touch/brush`, `touch/stir` (long) | the cursor moving through grass, and through water | `createHandSounds`, there |
| **`ui/`** `click` | a button | `src/uisounds.js` |
| `ui/pick`, `ui/open`, `ui/close` | a list's row picked; a list, the panel or a section of it opened and shut | " |
| `ui/on`, `ui/off` | a switch; the day let run and held; the wind paused (space) | " |
| `ui/tick` | a slider, as it goes | " |
| `ui/mow`, `ui/sow` | the two tools (`sow` also for a grass picked); `mow` faintly, too, for a click that cuts nothing | " |
| **`ambience/`** (long) `meadow` `snowfield` `dunes` `marsh` `stream` `volcano` `beach` `basalt` (the Exotic Beach) `floes` (the Exotic Ice) | the air of that map, always | `LAYERS` in `src/ambience.js` |
| `ambience/wind`, `ambience/gale` | a breeze; a blizzard or a sandstorm | " |
| `ambience/rain`, `ambience/downpour` | rain, on any map that has it; the weight of it when it pours | " |
| `ambience/birds`, `ambience/marsh-birds`, `ambience/crickets`, `ambience/frogs` | the morning and the day; after dusk; the Marsh's nights, and its rain | " |
| `ambience/sand` | sand or ash blowing | " |
| `ambience/surf` | the weight of the Beach's sea, and of the Exotic Beach's, under its air: faint on a calm day, most in a storm | " |
| `ambience/rumble`, `ambience/eruption`, `ambience/fire` | under the Volcano, always; its eruption; tufts on fire | " |
| **`calls/`** `songbird` `blackbird` `snipe` `owl` `poorwill` `raven` `frog` `ice` `thunder` `gull` | now and then, one at a time, near or far | `CALLS` in `src/ambience.js` |
| `calls/groan` | a wall of the Exotic Ice settling, now and then | " |
| `calls/wave` | one wave breaking and running up the Beach's sand, as it is seen to: louder the higher it is | " |
| `calls/surge` | a swell striking the Exotic Beach's stone, as it is seen to, and running off it again: louder the higher it goes up | " |

A new grass needs no files to be heard: until it has its own `cut/<key>` and `plant/<key>`, it takes `cut/any` and `plant/any`
if you make those, and fescue's if not.

## Where these came from

All are in the public domain or given to it (CC0), so nothing has to be credited. They were cut, filtered and layered for the
game; most are made of several.

**The US National Park Service** (public domain; it asks to be credited where that is fitting):
[Natural Sounds gallery](https://www.nps.gov/subjects/sound/gallery.htm),
[Yellowstone sound library](https://www.nps.gov/yell/learn/photosmultimedia/soundlibrary.htm),
[Rocky Mountain sound library](https://www.nps.gov/romo/learn/photosmultimedia/soundlibrary.htm). From these are all of `calls/`
but `wave` and `surge`, the gulls from [western gull](https://www.nps.gov/subjects/sound/sounds-western-gull.htm);
the ambience but for `gale`, `sand`, `rain`, `downpour`, `crickets`, `rumble` and `basalt`, and of `beach` and `surf` a part, from
[ocean](https://www.nps.gov/subjects/sound/sounds-ocean.htm); and parts of `touch/magma`, `touch/pop` and
`touch/sizzle`.

**Made from others here:** `calls/groan` is `calls/ice` played three times slower, in an echo; `ambience/floes` is `ambience/basalt` slowed, with a little of
`ambience/marsh`'s water and short knocks cut from `calls/ice`.

**[OpenGameArt](https://opengameart.org)** (CC0):

| | by | in |
|---|---|---|
| [Various scissors](https://opengameart.org/content/various-scissors) | sinny | `cut/`, `ui/mow` |
| [Scissors](https://opengameart.org/content/scissors) | weyhingj | `cut/stormgrass` |
| [20 rustles (dry leaves)](https://opengameart.org/content/20-rustles-dry-leaves) | qubodup | `cut/`, `plant/`, `touch/ash`, `touch/brush` |
| [Different steps on wood, stone, leaves, gravel and mud](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud) | TinyWorlds | `cut/`, `plant/`, `ui/` |
| [Fantozzi's footsteps (grass/sand & stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) | Fantozzi | `cut/fescue`, `cut/moonfescue`, `plant/fescue` |
| [Sow seeds](https://opengameart.org/content/sow-seeds) | CelesteVidal | `plant/`, `ui/sow` |
| [Shovel sound](https://opengameart.org/content/shovel-sound) | RavenWolfProds | `plant/rye` |
| [42 snow and gravel footsteps](https://opengameart.org/content/42-snow-and-gravel-footsteps) | Corsica_S | `cut/snowbend`, `plant/ashgrass`, `plant/snowbend`, `touch/snow`, `touch/ash` |
| [Water splash and sand footsteps](https://opengameart.org/content/water-splash-and-sand-footsteps) | Peludo | `touch/sand`, `touch/splash`, `ambience/sand`, `plant/stormgrass` |
| [40 CC0 water / splash / slime SFX](https://opengameart.org/content/40-cc0-water-splash-slime-sfx) | rubberduck | `touch/` (water, splash, magma, stir), `cut/`, `plant/clover`, `ambience/marsh` |
| [6 short water splashes](https://opengameart.org/content/6-short-water-splashes) | ezwa | `ambience/marsh` |
| [Storm Arwen 2022](https://opengameart.org/content/storm-arwen-2022) | Tsorthan Grove | `ambience/gale` |
| [Rain (loopable)](https://opengameart.org/content/rain-loopable) | Ylmir | `ambience/rain`, `ambience/downpour` |
| [Crickets ambient noise (loopable)](https://opengameart.org/content/crickets-ambient-noise-loopable) | Wolfgang_ | `ambience/crickets` |
| [Low rumbling](https://opengameart.org/content/low-rumbling) | Musheran | `ambience/rumble` |
| [Fire crackling](https://opengameart.org/content/fire-crackling) | AntumDeluge | `ambience/fire` |
| [Beach ocean waves](https://opengameart.org/content/beach-ocean-waves) | jasinski | `ambience/beach`, `ambience/surf`, `calls/wave` |
| [Water waves](https://opengameart.org/content/water-waves) | transitking | `ambience/beach`, `ambience/surf`, `calls/wave` |
| [Interface sounds](https://opengameart.org/content/interface-sounds) | Kenney | `ui/` |

**Out of others here.** The Exotic Beach's two were mixed from files in this folder, slowed, filtered and laid over each other:
`ambience/basalt` from `ambience/surf`, `ambience/stream`, `touch/stir`, `touch/splash` and `touch/water`; `calls/surge` from
`calls/wave`, `ambience/rumble`, `ambience/stream`, `touch/splash` and `touch/water`.
