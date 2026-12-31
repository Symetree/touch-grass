# Mechanics

A small, flat tool for trying the game's economy, mechanics and research, without the look. The songs, the sounds and what plays them are
the files of `paint/` themselves; apart from that it shares no code with `paint/` or `proto/`. The grasses' names, energy and relative
growth times are those of `paint/src/species.js` (energy from the `game-mechanics` branch).

```
npm install
npm run dev      # http://localhost:5191   (or preview "mechanics" from .claude/launch.json)
npm test         # the rules, the drawings and the words
npm run pace     # a simulated player goes through the progression, and prints when it got each thing
```

| File | |
|---|---|
| `src/data.js` | every number and name: grasses, elements, finds, planets, research, buildings, kinds of ships, costs. **Change the game here** |
| `src/sim.js` | the rules, with no page in them: one plain state that `step()` moves on |
| `src/routes.js`, `src/fleet.js` | conveyor ships: which trip is worth it and what they take along, and the flying and docking |
| `src/crew.js` | utility bots: what each does next, and its trips from where things are kept to the machines and the conveyor ships |
| `src/roam.js` | how mowing and sowing bots find their way over the field, and between that and their pods |
| `src/pods.js` | the batteries of all bots, and how they charge them in their pods |
| `src/state.js` | what a run is made of, and how one is saved and opened again, also from older versions |
| `src/tree.js` | where each thing stands in the research tree and what it hangs from, worked out from what it needs |
| `src/planet.js`, `src/ship.js`, `src/map.js`, `src/draw.js` | what the three windows over the field show and say, as plain SVG, and the shapes they share |
| `src/spots.js` | which window stands where |
| `src/main.js`, `src/windows.js`, `src/build.js`, `src/research.js`, `src/utilities.js`, `src/conveyors.js`, `src/page.js` | the page: the header and the tabs, the windows, the four large tabs (with the research window), and what all of them share |
| `src/menu.js`, `src/orb.js`, `src/town.js`, `src/beat.js` | the main menu, the turning planets in it, what stands on them, and the beat that its stars pulse to |
| `src/audio.js`, `src/air.js`, `src/player.js` | what is heard and how loud, what the ambience is told of a planet's hour and weather, and the Sound tab. `vite.config.js` lets the page have the files in `paint/` |
| `src/field.js`, `src/glyphs.js`, `src/icons.js`, `src/format.js`, `src/style.css` | the grid, each grass's mark, the line icons, how numbers are written, the look |
| `scripts/pace.mjs` | the simulated player: `npm run pace -- --hours 2 --seed 3 --hands 0.3 --tune cost=2,growth=0.5` |

## The main menu

The page opens with it: the planet you are on, with its own mark all over it, two more behind it, your ship as far as you have built it, and conveyor ships on their way. On the
edges of all three stand a few plain silos, docking ports, domes, solar panels and bots (`src/town.js`: what each looks like; `FAR` and `NEAREST` in `src/menu.js`: which, and how many).
**Start** (or Enter) goes down to the field. The run stands still while the menu is open. **Menu**, beside the tabs, goes back to it.

## Music and sound

The menu has a song of its own, the one with "Main Theme" in its name, round and round, twice as loud as songs are in the game (`LOUDER` in `src/audio.js`). As you start it dies
away, and after the usual quiet the others follow, shuffled. Browsers keep a page silent until the first click or key, so on some the theme only begins with that; if that was the
click on Start, it plays on once in the game.

The stars of the menu are its light show: all of them swell with each kick drum, and with each snare one bank of them flares up, by turns. Where the song has no drums they only
rise and fall a little with how loud it is. `src/beat.js` finds the drums in the file itself as the page opens, so another theme needs nothing but its file. If your system asks for
less motion, they stand still.

On a planet you hear its air, its weather and its hour, as on the same map in `paint/`, and in flight the ship's engine. Mowing and sowing have each grass's own sound, and the
buttons theirs. The bar on top shows the song that is playing, or in the quiet the one to come; a click on it opens the **Sound** tab. That has the player with all songs, and
how loud everything is, which is kept in this browser apart from the run.

Songs are the files in `paint/music`, and sounds those in `paint/sounds` (its README says what each is for): put one there, take one away or put another in its place, and the
tool follows.

## The loop

- **Mow** full-grown grass for grass, seed and rare finds. A cell gives 3 grass (`yield` in `data.js`), and up to 5 with **thicker grass** researched. Cut
  early, it gives less. The ground is then bare: nothing grows back until it is sown.
- **Seed**: every cut gives back the seed the cell took, however early, and a full-grown one 22% of the time a second. So what was mown
  can always be sown again, and a crop spreads. A grass's own seed unlocks it (Wild needs none); then one seed sows one bare cell.
  Sown Wild now and then comes up as one of the planet's own grasses. Every planet has its own grasses, which grow at half speed elsewhere.
- **Your ship** has a stock of everything, a furnace (energy), and once built an **extractor** (elements) and a **composter** (fertilizer,
  from any grass, three for one). Each has a queue of six batches, worked through one after another; nothing is used until you queue it.
  A batch takes its time by how much grass it is and how rare. Taken out of the queue, what is left of it goes back to the stock.
- **Fertilizer**, one a cell, doubles the speed of that cell's next three growths, on top of the weather. The ticks at the foot of a cell
  are the growths it has left. Research makes it take less grass, last longer and work better.
- **Energy** on your ship runs its life support and extractor, and pays for building, research and travel. Life support takes 3 a second,
  and each planet you reach adds more than the last (2, 4, 6 and so on: `life` and `lifeUp` in `data.js`). At zero nothing is lost:
  machines only run on what life support leaves, and mowing by hand and furnaces always work.
- **Rare finds** depend on the hour, the weather or the grass; research asks for them.
- **Research** unlocks all that can be built but your ship's own extractor and composter, and has upgrades for everything. It is paid for at
  the start and then takes time (`time` in `data.js`; each level of an upgrade takes longer), one thing at a time. It goes on in flight and
  without energy.
- **Solar panels** stand on the ship, 100 at most, and feed it from the sunlight of the planet you are on. In flight they are in full sun.
  They give half at dawn and dusk, and nothing at night, until **moonlight panels** are researched: then half at night too. The weather
  dims them at any hour.
- **Travel**: the planets are far apart. Your ship takes 2 minutes from each to the next, and its window, the Utilities window and the field say
  when it lands. Until then there is nothing to mow or sow, but all else goes on.

## Planets

Each planet has a stock and machines of its own, and goes on without you. Its bots and buildings only use what is there, and nothing moves
between your ship and a planet by itself: while you are there you **load** and **leave** things, in the Utilities window or tab. The rest
is up to conveyor ships.

There are fourteen, one for each map in `paint/` on main (its weathers are the map's too): Meadow, Stream, Marsh, Snowfield, Dunes, Volcano, Exotic
Stream, Beach, Exotic Beach, Rocky Meadow, Rocky Highland, Rocky Falls, Rocky Dunes and Rocky Snow. Each is reached from the one before, for more
than that took. A grass can be at home on several (`also` in `data.js`): the later ones have some of the best of the earlier ones together. New are
**Glasswort** from the Exotic Stream and **Opalgrass** from the Exotic Beach.

- **Bots** are built on the planet you are on, and stay there. They find their own way over the field, in smooth turns, to where
  there is most to do near them, and keep out of each other's way. **Mowing bots** go to what is full-grown and bring it into the planet's store. **Sowing bots**
  go to bare ground and sow what grew there, or the crop you set, or Wild while there is no seed of it. With **fertilizing bots** researched they put
  1 fertilizer on each cell they sow, if you want them to.
- **Batteries**: every bot has one, for 5 minutes of work (3 energy a second, out of 900). With 20% left it goes to its **charging pod**, or with 40% while no other of its
  kind is away for that, so that they do not all go at once. There it charges from the planet's energy, in about 20 seconds. Apart from that bots only go to their pods while
  there is nothing to do for them. Without any energy a pod makes 3 a second itself, and half a battery has to do, so that a planet gets itself going again.
- **Room** in a store is limited: 2,000 of each grass and element, and of fertilizer, lie in a heap on a planet without one, and 10,000 fit into a **store**. Of each
  seed there is room for 500, and for 2,500 in a **seedbank**. Each level of **bigger stores** and **bigger seedbanks** doubles that, and the fifth and last one takes away
  the limit. Once there is room for neither a grass nor its seed, mowing bots leave it standing, and wait in their pods if there is nothing else to mow. They mow it again when
  a tenth of its room in the store is free, or half of that for its seed. With room for only one of the two they go on, and what is over the other limit is lost. Machines wait,
  and conveyor ships bring no more than fits.
- **Utility bots** carry grass from the store to the machines, 150 at a time, and unload, load and refuel the conveyor ships that are docked there.
  Each load they get where it is, from the store, the seedbank or the fuel silos, and from where they bring it they go straight to the next.
  On **auto** they find their own work: first energy where it is low, then fertilizer for the sowing bots, then the conveyor ships. After that
  they keep furnaces, extractors and composters busy alike, but make no more of anything than there is a use for. While no queue runs low they share the
  topping up, in small loads at an easy pace, so they only wait in their pods when all queues are full or there is nothing to bring. Under **Favour** you can put
  energy, elements or fertilizer first on a planet, or have them save the grass there for conveyor ships. On **manual** you set for each one
  which grass it brings to which machine, or that it only sees to conveyor ships. You can also fill the queues by hand, from anywhere.
- **Your ship has utility bots of its own**, 6 at most, which travel with you. They do the same for its machines and for the ships that dock there,
  and charge from its energy.
- **Energy** is the planet's own. It can store 1,000, and 5,000 more for each fuel silo. While you are there it gets what it lacks from your
  ship.
- **Buildings**, each after its research, built where you are and paid for from your ship:

| | Most | |
|---|---|---|
| Store | 1 | room for 10,000 of each grass and element, and of fertilizer |
| Furnace | 3 | burns grass from the store. Waits while there is no room for more energy |
| Fuel silo | 6 | room for energy, for the bots and for ships that refuel |
| Extractor | 3 | elements from grass. Waits while energy is under 25% of what can be stored |
| Composter | 2 | fertilizer for the sowing bots, or to take along |
| Seedbank | 1 | a second seed twice as often, room for 2,500 of each, and conveyor ships bring seed of the crop |
| Docking port | 6 | where conveyor ships are unloaded, loaded and refuelled. Each one that is not flying takes one up |
| Solar array | 4 | energy without any grass, by the sunlight there |

Each has upgrades, which count for the machines on your ship too. Furnaces: faster, more energy from each grass, and for each silo beside them. Extractors: faster,
more elements from each grass, less energy. Composters: faster, less grass for each fertilizer. Silos, stores and seedbanks: more room. Ports: ships are handled and refuelled
faster. Solar arrays and panels: more power, less dimmed by bad weather, half power at night. Bots: faster, wider blades, less energy, bigger loads.

## Conveyor ships

They carry anything from planet to planet, to your ship and from it, wherever it is. One that is not flying is docked: in a port of a planet, or at
one of the two berths of your ship, with which it then travels. It only takes off once a dock is free where it is going, and that one is kept for it,
so none ever waits in space.

Utility bots do all the carrying, a load at a time, and several can work on a ship at once: some load it while another brings it energy from the fuel silos.
Where you are, you can do it yourself, bots or not: **Unload**, **Load** and **Refuel** in the Conveyors tab each do all of that at once. With no bot or no
energy to refuel it a ship is not stuck: its own cells make 2 energy a second.

Each kind is best at something (`SHIPS` in `data.js`; a test fails if one is better than another at everything):

| | Room | A planet in | Fuel for that | Range | Bots at a time | Loaded in | For |
|---|---|---|---|---|---|---|---|
| Hauler | 4,000 | 2 min | 400 | 1 planet | 3 | 1:12 | most things. The cheapest |
| Bullet ship | 1,200 | 30 s | 1,000 | 1 | 2 | 0:32 | planets in need, elements and finds |
| Tanker | 20,000 | 5 min | 1,000 | 3 | 6 | 2:58 | grass and energy in bulk: the most, on the least fuel for each |
| Solar sailer | 8,000 | 6 min | none | no limit | 3 | 2:23 | cheap goods from far away, planets with no energy to spare |

Grass, elements and fertilizer take 1 room each, energy a tenth, seed and finds none.

- **Auto**: they find their own trips. First they help planets that run low: on energy under 25% of what can be stored there, or on fertilizer,
  carbon or seed that the bots and machines there use up. They bring it from another planet that has it to spare, or else from your ship, which always
  keeps half of its energy, and at least 1,000. Then they bring you what else there is: what is worth most, or what you want first (any grass, the most
  energy, fertilizer, an element…). A ship goes to where its load counts most for the time all of it takes, with loading, unloading and waiting for a
  berth, and only where there are utility bots to load it. It leaves when it is full, or once it has waited for a while and what it has is worth
  several times its fuel. What a planet's own bots and machines use up stays there, so they get the most grass from planets whose bots save it.
- **Manual**: for each ship you set from where, to where and with what, and whether it **repeats** that, makes **one trip** or stands by.
- One on auto with nothing worth a flight stands by, and makes room when another needs its dock. One that you have told to stand by stays where it is.
- **Upgrades**, for all kinds: bigger holds (6 levels), faster engines (6: on as much fuel), thriftier thrusters (5), bigger tanks (4: a planet
  further) and grass burners: with grass on board a ship burns some of that instead of energy. With better docking ports (3) utility bots load, unload
  and refuel them faster, and with their own upgrade they carry more at a time. And each kind has two of its own (`own` in `SHIPS`):

| | |
|---|---|
| Hauler | cargo pods: more room. Cargo hatches: more bots work on it at a time |
| Bullet ship | afterburners: faster. Light frames: less fuel |
| Tanker | tank trailers: more room. Cargo pumps: bots hand over faster |
| Solar sailer | wider sails: faster. Sun catchers: it gathers energy on its way, for the place where it docks |

Every upgrade can be seen on the ship, and it looks the same docked at your ship, in a port and on the map: more tanks, pods or sails for room and speed, longer flames
for faster engines, dark marks for thrift.

## The research tree

The **Research** tab opens a large window over the windows and the field, with all there is to research at once. The game goes on behind it. × or Escape closes it, and so does
any other tab. The main branches stand side by side, and under each of them hangs what needs it, a step further in. Something that needs a second thing from another branch
says so. What is done is solid, what you can pay for now is white, what costs more than you have is orange, and what needs something else first is faint. The marks at the
foot of a thing are its levels.

Click one for what it does and its price, in the tab beside it, and for the way to it. Where it lets you build something, **Build it** then leads to that in the Build tab. Your
ship's own extractor and composter are in the tree for what needs them, dashed until you have them: they are built, not researched.

## Building

All that can be built is in the **Build** tab: what goes on your ship and its own utility bots, the bots and buildings of the planet that the
Utilities window shows, and conveyor ships. What they do once they are there is set in the tabs of their own: Utilities for bots and machines on
planets, Conveyors for ships, and Ship, Extractor and Composter for those on your ship.

## The windows

Three windows are always up over the field and never cover it, a large one and two beside it. **Drag** one onto another and they swap spots;
Escape, or dropping it anywhere else, puts it back. The large one is only as wide as it needs, and the other two get the rest. Where they stand is kept in the
browser, apart from the run. Point at a part for its name and what it is doing; click it to go to where it is built, upgraded or set.

- **Utilities**, one planet at a time, seen from above: the store (or the heap, until there is one), whose door is shut while it is full of some grass, the landing pad with
  your ship while you are there, and a lot for each building, dashed until it is built. Along the road every bot has its charging pod, with a bar for its battery: from the left on the
  utility bots, and on the right the mowing and sowing bots, by the gate where those come in from the field. Utility bots drive from the store, the seedbank and the pipe of the fuel silos to the machines and to the docking ports, where the conveyor ships stand
  that are not flying. Each fills up as it is loaded, and the bar beside it is its tank. A port with a light on is kept for one on its way.
  ← and →, the arrows and the planets at the bottom go from one planet to another; the ring of each is how full of energy it is. **Store**, at the
  top, shows what is in its store instead, with what that gains a second, or while you are there the buttons to load and leave things. A click on
  the store in the plan opens it too. On a small screen those buttons are only there in the large spot.
- **Your ship** starts bare, and gets a piece for everything built on it and for each level of its upgrades. The panels are as bright as the
  sun they get. The conveyor ships at its two berths fill up and empty as in a port, and its own utility bots drive from the hold to them and to its machines, or stand in their charging pods.
- **Navigation** has the row of planets and what is on its way. Your own ship, in white, flies on a line that is dotted ahead of it, to the planet where it will land, and
  solid behind it, as far as it has come. Conveyor ships fly to the right above the planets and to the left below them, always drawn at the same size. Each rises
  out of the planet that it leaves and sinks into the one where it lands. The squares by a planet are its docking ports, solid while a ship is docked
  there. Click a planet to see it in the Utilities window.

In a narrow window they stand one over the other, and the page scrolls.

**Mow** and **Sow** are at the top left, as in `paint/`; the grasses to sow are in a bar under the field while sowing, and a grass is unlocked
there.

Keys: Enter starts from the menu, M mow, S (held) sow, space pause, 1 to 4 speed, ← and → the planets in the Utilities window, Escape closes the research window.

## Dev mode

A switch at the top of the **Tuning** tab, for trying things out without the progression. Everything is then free, research and your own flights are
done at once, you can land on any planet in any order, every grass is unlocked, and energy, seed and fertilizer are not used up. **Research everything**
does just that. It works on the run you are on: what you get this way is still there when you switch it off. Grass, conveyor ships and bots take as
long as ever; the speeds at the top go up to 60×. The **Shortcuts** below it skip time and give you things, with dev mode or without.

## Adding things

A new grass, element, find, planet or upgrade is a line in `data.js` (a grass also needs a mark in `glyphs.js`). Research that does
something new needs its rule in `sim.js`; its place in the tree follows from what it `needs` and from the order of the list, and a new main branch is named in
`COLUMNS` in `tree.js`. A new weather needs its wind and rain in `WEATHERS` in `air.js`, and a planet that is no map of `paint/` the one that it sounds like, in `PLACE` there. A new building is a line in `BASE`, its rule, and its lot and look in `planet.js`; a new kind of conveyor ship a line in `SHIPS`, with its
own upgrades, and one in `BUILD`, and its look in `draw.js`. A test fails for anything that can be built or researched and changes
none of the drawings.
