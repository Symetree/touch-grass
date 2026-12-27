# Mechanics

A small, flat tool for trying the game's economy, mechanics and research, without the look. It shares no code with `paint/` or
`proto/`; the grasses' names, energy and relative growth times are those of `paint/src/species.js` (energy from the
`game-mechanics` branch).

```
npm install
npm run dev      # http://localhost:5191   (or preview "mechanics" from .claude/launch.json)
npm test         # the rules
npm run pace     # a simulated player goes through the progression, and prints when it got each thing
```

| File | |
|---|---|
| `src/data.js` | every number and name: grasses, elements, finds, planets, research, costs. **Change the game here** |
| `src/sim.js` | the rules, with no page in them: one plain state that `step()` moves on |
| `src/routes.js` | how conveyor ships get from planet to planet, and auto mode: where each flies next |
| `src/main.js`, `src/field.js`, `src/glyphs.js`, `src/icons.js`, `src/style.css` | the page, the grid, each grass's mark, the look |
| `src/ship.js`, `src/shipview.js` | the ship over the field: what is drawn and said for a run, and its place on the page |
| `scripts/pace.mjs` | the simulated player: `npm run pace -- --hours 2 --seed 3 --hands 0.3 --tune cost=2,growth=0.5` |

## The loop

- **Mow** full-grown grass for grass, seed and rare finds. Cut early, it gives less. The ground is then bare: nothing grows back until
  it is sown.
- **Seed**: every cut gives back the seed the cell took, however early, and a full-grown one 22% of the time a second. So what was mown
  can always be sown again, and a crop spreads. A grass's own seed unlocks it (Wild needs none); then one seed sows one bare cell.
  Sown Wild now and then comes up as one of the planet's own grasses. Every planet has its own grasses, which grow at half speed elsewhere.
- **Grass** is all kept, in one inventory that the furnace and the extractor both show. Nothing is used until you queue it.
- **Furnace** (energy) and **extractor** (elements) each have a queue of six batches, worked through one after another. A batch takes its
  time by how much grass it is and how rare (`furnace`, `extractor` and `slow` in `data.js`). Taken out of the queue, what is left of it
  goes back to the inventory.
- **Composter**: has a queue too, and turns grass of any kind into **fertilizer**, five for one. Spread with Sow, one a cell, it doubles
  the speed of that cell's next three growths, on top of the weather. The ticks at the foot of a cell are the growths it has left.
- **Energy** runs life support, bots and conveyor ships, and pays for building, research and travel. Life support takes 3 a second, and
  each planet you reach adds more than the last (2, 4, 6 and so on: `life` and `lifeUp` in `data.js`); a bot takes 3 (`botUse`). At zero
  nothing is lost: bots, extractor and conveyor ships only run on what life support leaves, and mowing by hand always works.
- **Rare finds** depend on the hour, the weather or the grass; research asks for them.
- **Research**: biofuel, mowing bots, sowing bots, fertilizing bots, conveyor ships, solar panels, and
  the upgrades of the furnace, the bots, the composter, the conveyor ships and the panels. It is paid for at the start and then takes time
  (`time` in `data.js`; each level of an upgrade takes longer), one thing at a time. It goes on in flight and without energy.
- **Composter upgrades**, once it is built: faster (6 levels), less grass for each fertilizer (2), and fertilizer that lasts more growths (3).
- **Solar panels** stand on the ship, 100 at most (`max` in `data.js`), and feed it from the sunlight of the planet you are on. In flight
  they are in full sun. They give half at dawn and dusk, and nothing at night, until **moonlight panels** are researched: then half at
  night too (`moonlight` in `data.js`). The weather dims them at any hour.
- **Mowing bots** leave bare ground behind; **sowing bots** sow the crop you set, or Wild while there is no seed of it. On a planet you
  have left they use the seed mown there first. With **fertilizing bots** researched, a switch for each planet has them put 1 fertilizer
  on each cell they sow, for as long as the ship has some.
- **Planets** go on without you. What bots mow there waits until you land, or until a conveyor ship brings it.
- **Conveyor ships** bring you what waits on other planets, wherever you are: up to 360 grass a trip, and the seed and finds with it.
  They fly along the row of planets, 8 s from one to the next, and stand for a second wherever they stop, to load, unload and refuel. In
  flight one burns 8 energy a second. That is paid for all at once where it lands next, and it waits there while there is not enough. At
  first the tank only takes it to the next planet, so it stops at every one on the way. One leaves with a full hold, or after 10 s with
  what there is, if there is five times as much energy in that as the round trip takes (`ship…` in `data.js`). Any of them can serve any
  planet you have been to:
  - **Manual**: you choose the planet for each. One that is loaded brings you that first; an empty one turns round at once.
  - **Auto**: they choose for themselves, each time they have unloaded, by what you want fetched first: any grass, the most energy, one
    kind of grass, or an element. A ship goes to where its next load counts most for the time it takes, and how full it will be counts
    too, so none flies for next to nothing. What you want counts for much more than the rest (`wanted`), is loaded first, and gets as
    many ships as it takes; the others bring what else there is.
- **Conveyor ship upgrades**, once they are researched: bigger holds (6 levels), faster engines (6: as much fuel from planet to planet, so
  more a second), thriftier thrusters (5), bigger tanks (4: a planet further between stops), quicker stops (3), and grass burners: with
  grass on board a ship burns some of that instead of your energy, the poorest first.

## The ship

It drops down over the field for as long as the **Ship** tab is open. Point at a part for its name and how far it has come; click it to go
to where it is built or upgraded.

- **The ship** starts bare, and gets a piece for everything built on it and for each level of every upgrade. The solar panels are small
  tiles on the wings, half of them on each, and the wings grow with them. They are as bright as the sun they get.
  On both sides of the nose is a berth for a conveyor ship, dashed while none is there, with a part for each of their upgrades.
- **The bots** have their pods on the planet they were built on: solid marks mow, open ones sow, as on the field.
- **The conveyor ships** fly along the row of planets, above it with a load and below it without. Point at one for what it carries and
  when it arrives; click it to go to its row in the list, which has the energy it burns a second too, and where you choose its planet.

An upgrade added in `data.js` needs its piece in `drawing()` in `src/ship.js`; a test fails for one that does not change the ship.

A new grass, element, find, planet or upgrade is a line in `data.js` (a grass also needs a mark in `glyphs.js`). Research that does
something new needs its rule in `sim.js`.

**Mow** and **Sow** are at the top left, as in `paint/`; the grasses to sow are listed under them while sowing, and a grass is unlocked there.

Keys: M mow, S (held) sow, space pause, 1 to 4 speed.
