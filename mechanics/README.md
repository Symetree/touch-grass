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
| `src/main.js`, `src/field.js`, `src/glyphs.js`, `src/icons.js`, `src/style.css` | the page, the grid, each grass's mark, the look |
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
- **Energy** runs life support, and pays for bots, building, research and travel. At zero nothing is lost: bots, extractor and
  conveyor ships only run on what life support leaves, and mowing by hand always works.
- **Rare finds** depend on the hour, the weather or the grass; research asks for them.
- **Research**: biofuel, mowing bots, sowing bots, fertilizing bots, conveyor ships, solar panels, and the furnace, bot and composter upgrades. It is paid
  for at the start and then takes time (`time` in `data.js`; each level of an upgrade takes longer), one thing at a time. It goes on in
  flight and without energy.
- **Composter upgrades**, once it is built: faster (6 levels), less grass for each fertilizer (2), and fertilizer that lasts more growths (3).
- **Solar panels** stand on a planet, take up none of its field, and feed the ship from its sunlight, wherever you are.
- **Mowing bots** leave bare ground behind; **sowing bots** sow the crop you set, or Wild while there is no seed of it. On a planet you
  have left they use the seed mown there first. With **fertilizing bots** researched, a switch for each planet has them put 1 fertilizer
  on each cell they sow, for as long as the ship has some.
- **Planets** go on without you. What bots mow there waits until you land, or until a conveyor ship brings it.

A new grass, element, find, planet or upgrade is a line in `data.js` (a grass also needs a mark in `glyphs.js`). Research that does
something new needs its rule in `sim.js`.

**Mow** and **Sow** are at the top left, as in `paint/`; the grasses to sow are listed under them while sowing, and a grass is unlocked there.

Keys: M mow, S (held) sow, space pause, 1 to 4 speed.
