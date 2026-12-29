# Mechanics

A small, flat tool for trying the game's economy, mechanics and research, without the look. It shares no code with `paint/` or
`proto/`; the grasses' names, energy and relative growth times are those of `paint/src/species.js` (energy from the
`game-mechanics` branch).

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
| `src/routes.js`, `src/fleet.js` | conveyor ships: which trip is worth it and what they take along, and the flying, docking and refuelling |
| `src/state.js` | what a run is made of, and how one is saved and opened again, also from older versions |
| `src/tree.js` | where each thing stands in the research tree and what its lines come from, worked out from what it needs |
| `src/planet.js`, `src/ship.js`, `src/map.js`, `src/draw.js` | what the three windows over the field show and say, as plain SVG, and the shapes they share |
| `src/spots.js` | which window stands where |
| `src/main.js`, `src/windows.js`, `src/build.js`, `src/research.js`, `src/utilities.js`, `src/conveyors.js`, `src/page.js` | the page: the header and the tabs, the windows, the four large tabs, and what all of them share |
| `src/field.js`, `src/glyphs.js`, `src/icons.js`, `src/format.js`, `src/style.css` | the grid, each grass's mark, the line icons, how numbers are written, the look |
| `scripts/pace.mjs` | the simulated player: `npm run pace -- --hours 2 --seed 3 --hands 0.3 --tune cost=2,growth=0.5` |

## The loop

- **Mow** full-grown grass for grass, seed and rare finds. Cut early, it gives less. The ground is then bare: nothing grows back until
  it is sown.
- **Seed**: every cut gives back the seed the cell took, however early, and a full-grown one 22% of the time a second. So what was mown
  can always be sown again, and a crop spreads. A grass's own seed unlocks it (Wild needs none); then one seed sows one bare cell.
  Sown Wild now and then comes up as one of the planet's own grasses. Every planet has its own grasses, which grow at half speed elsewhere.
- **Your ship** has a stock of everything, a furnace (energy), and once built an **extractor** (elements) and a **composter** (fertilizer,
  from any grass, five for one). Each has a queue of six batches, worked through one after another; nothing is used until you queue it.
  A batch takes its time by how much grass it is and how rare. Taken out of the queue, what is left of it goes back to the stock.
- **Fertilizer**, one a cell, doubles the speed of that cell's next three growths, on top of the weather. The ticks at the foot of a cell
  are the growths it has left.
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

## Planets

Each planet has a stock and machines of its own, and goes on without you. Its bots and buildings only use what is there, and nothing moves
between your ship and a planet by itself: while you are there you **load** and **leave** things, in the Utilities window or tab. The rest
is up to conveyor ships.

There are fourteen, one for each map in `paint/` on main (its weathers are the map's too): Meadow, Stream, Marsh, Snowfield, Dunes, Volcano, Exotic
Stream, Beach, Exotic Beach, Rocky Meadow, Rocky Highland, Rocky Falls, Rocky Dunes and Rocky Snow. Each is reached from the one before, for more
than that took. A grass can be at home on several (`also` in `data.js`): the later ones have some of the best of the earlier ones together. New are
**Glasswort** from the Exotic Stream and **Opalgrass** from the Exotic Beach.

- **Bots** are built on the planet you are on, stay there and take 3 energy a second each. **Mowing bots** bring what they mow into the
  planet's store. **Sowing bots** sow the crop you set, or Wild while there is no seed of it, and with **fertilizing bots** researched put
  1 fertilizer on each cell they sow, if you want them to.
- **Utility bots** run the machines: *send* a grass *to* the furnaces, the extractors or the composters. One carries 40 grass at a time,
  and goes whenever its machine has less than 15 seconds of work left. You can also fill the queues by hand, from anywhere.
- **Energy** is the planet's own. It can store 1,000, and 5,000 more for each fuel silo. While you are there it gets what it lacks from your
  ship. Without any, bots stand still; but where a utility bot feeds a furnace, that one and the mowing bots go on at half speed, so that
  a planet gets itself going again.
- **Buildings**, each after its research, built where you are and paid for from your ship:

| | Most | |
|---|---|---|
| Furnace | 3 | burns grass from the store. Waits while there is no room for more energy |
| Fuel silo | 6 | room for energy, for the bots and for ships that refuel |
| Extractor | 3 | elements from grass. Waits while energy is under 25% of what can be stored |
| Composter | 2 | fertilizer for the sowing bots, or to take along |
| Seedbank | 1 | a second seed twice as often, and conveyor ships bring seed of the crop |
| Docking port | 4 | where conveyor ships load, unload and refuel, one at a time at each |
| Solar array | 4 | energy without any grass, by the sunlight there |

## Conveyor ships

They carry anything from planet to planet, to your ship and from it, wherever it is. They fly along the row of planets and need a docking
port to load, unload and refuel; two can dock at your own ship at a time. What one burns is paid for all at once where it docks next, from
the energy there. With no port or no energy on the way it is not stuck: its own cells make 2 energy a second. Each kind is best at
something (`SHIPS` in `data.js`; a test fails if one is better than another at everything):

| | Room | A planet in | Fuel for that | Range | In port | For |
|---|---|---|---|---|---|---|
| Hauler | 360 | 8 s | 64 | 1 planet | 3 s | most things. The cheapest |
| Blitz ship | 120 | 2 s | 192 | 1 | 1 s | planets in need, elements and finds |
| Tanker | 1,800 | 20 s | 160 | 3 | 9 s | grass and energy in bulk: the most, on the least fuel for each |
| Solar sailer | 720 | 24 s | none | no limit | 3 s | cheap goods from far away, planets with no energy to spare |

Grass, elements and fertilizer take 1 room each, energy a tenth, seed and finds none.

- **Auto**: they find their own trips. First they help planets that run low: on energy under 25% of what is stored there, or on carbon,
  seed or fertilizer that the bots and machines there need. They bring it from another planet that has it to spare, or else from your ship,
  which always keeps half of its energy, and at least 1,000. Then they bring you what else there is: what is worth most, or what you want first (any
  grass, the most energy, an element…). A ship goes to where its load counts most for the time it takes, and never for less than its fuel.
  What the bots and machines of a planet need stays there.
- **Manual**: for each ship you set from where, to where and with what, and whether it **repeats** that, makes **one trip** or stands by.
- **Upgrades**, for all kinds: bigger holds (6 levels), faster engines (6: on as much fuel), thriftier thrusters (5), bigger tanks (4: a planet
  further), docking ports that take less time (3), and grass burners: with grass on board a ship burns some of that instead of energy.

## The research tree

In the **Research** tab each thing hangs from what it needs, which stands to the left of it. A dashed line leads across from anything else it needs, in
another branch. What is done is solid, what you can pay for now is white, what costs more than you have is orange, and what needs something else
first is faint. The ticks at the foot of a thing are its levels.

Click one for what it does, its price and the way to it. Where it lets you build something, **Build it** then leads to that in the Build tab. Your
ship's own extractor and composter are in the tree for what needs them, dashed until you have them: they are built, not researched.

## Building

All that can be built is in the **Build** tab: what goes on your ship, the bots and buildings of the planet that the Utilities window shows, and
conveyor ships. What they do once they are there is set in the tabs of their own: Utilities for bots and machines on planets, Conveyors for
ships, Extractor and Composter for those on your ship.

## The windows

Three windows are always up over the field and never cover it, a large one and two beside it. **Drag** one onto another and they swap spots;
Escape, or dropping it anywhere else, puts it back. The large one is only as wide as it needs, and the other two get the rest. Where they stand is kept in the
browser, apart from the run. Point at a part for its name and what it is doing; click it to go to where it is built, upgraded or set.

- **Utilities**, one planet at a time, seen from above: the field with its bots, the store, the landing pad, and a lot for each building,
  dashed until it is built. ← and →, the arrows and the planets at the bottom go from one to another; the ring of each is how full of energy
  it is. **Store**, at the top, shows what is in its store instead, with what that gains a second, or while you are there the buttons to load
  and leave things. A click on the store in the plan opens it too. On a small screen those buttons are only there in the large spot.
- **Your ship** starts bare, and gets a piece for everything built on it and for each level of its upgrades. The panels are as bright as the
  sun they get.
- **Conveyor ships** fly along the row of planets, above it with a load and below it without. The squares by a planet are its docking ports.
  Click a planet to see it in the Utilities window.

In a narrow window they stand one over the other, and the page scrolls.

**Mow** and **Sow** are at the top left, as in `paint/`; the grasses to sow are in a bar under the field while sowing, and a grass is unlocked
there.

Keys: M mow, S (held) sow, space pause, 1 to 4 speed, ← and → the planets in the Utilities window.

## Adding things

A new grass, element, find, planet or upgrade is a line in `data.js` (a grass also needs a mark in `glyphs.js`). Research that does
something new needs its rule in `sim.js`; its place in the tree follows from what it `needs` and from the order of the list. A new building
is a line in `BASE`, its rule, and its lot and look in `planet.js`; a new kind of conveyor ship a line in `SHIPS` and one in `BUILD`, and
its look in `draw.js`. A test fails for anything that can be built or researched and changes none of the drawings.
