# Mechanics

A tool for trying the game's economy, mechanics and research. Its rules and its page are its own; its field is the paint game
(`paint/`), shown in a frame. The grasses' names, energy and relative growth times are those of `paint/src/species.js`.

```
npm install
npm install --prefix ../paint   # the field needs the paint game's packages too
npm run dev      # http://localhost:5191   (or preview "mechanics" from .claude/launch.json)
npm test         # the rules
npm run pace     # a simulated player goes through the progression, and prints when it got each thing
```

| File | |
|---|---|
| `src/data.js` | every number and name: grasses, elements, finds, planets, research, costs. **Change the game here** |
| `src/sim.js` | the rules, with no page in them: one plain state that `step()` moves on |
| `src/main.js`, `src/glyphs.js`, `src/icons.js`, `src/style.css` | the page, each grass's mark, the look |
| `src/field.js`, `field.html`, `src/paint.js` | the field: the paint game in its frame, and all that is said between the two |
| `scripts/pace.mjs` | the simulated player: `npm run pace -- --hours 2 --seed 3 --hands 0.3 --tune cost=2,growth=0.5` |

## The field

`sim.js` keeps the run; the paint game only draws it. Each planet is one of its maps, with that map's weather and the hour of the
planet's day. The plot is 48 by 48 cells (18 m square), marked by a string on stakes: past that nothing is mown or sown. Nothing grows
in water, magma or rock, and bare sand and ash give only what is sown there (`ground` in `sim.js`, which the page fills in on landing).

The paint game's side is `paint/src/hosted.js`, on only when its page is opened with `?hosted`. Grasses whose own form isn't built yet,
and Solargrass, stand as tufts in their own colours there (`paint/src/standins.js`); when one gets its form, take its line out.

## The loop

- **Mow** full-grown grass for grass, seed and rare finds. It grows back as what it was. Cut early, it gives less.
- **Seed**: a grass's own seed unlocks it; then one seed sows one cell. Every planet has its own grasses, which grow at half speed elsewhere.
- **Grass** is all kept, in one inventory that the furnace and the extractor both show. Nothing is used until you queue it.
- **Furnace** (energy) and **extractor** (elements) each have a queue of six batches, worked through one after another. A batch takes its
  time by how much grass it is and how rare (`furnace`, `extractor` and `slow` in `data.js`). Taken out of the queue, what is left of it
  goes back to the inventory.
- **Energy** runs life support, and pays for bots, building, research and travel. At zero nothing is lost: bots, extractor and
  conveyor ships only run on what life support leaves, and mowing by hand always works.
- **Rare finds** depend on the hour, the weather or the grass; research asks for them.
- **Research**: biofuel, mowing bots, sowing bots, conveyor ships, Solargrass, and the furnace and bot upgrades.
- **Planets** go on without you. What bots mow there waits until you land, or until a conveyor ship brings it.

A new grass, element, find, planet or upgrade is a line in `data.js` (a grass also needs a mark in `glyphs.js`). Research that does
something new needs its rule in `sim.js`.

**Mow** and **Sow** are at the top left, as in `paint/`; the grasses to sow are listed under them while sowing, and a grass is unlocked there.

Keys: M mow, S (held) sow, space pause, 1 to 4 speed. In the field right-drag or A and D turn, and the wheel zooms.

**Tab** puts all of the paint game's own HUD and its settings (Field notes, with the sound) over the field, and takes them away again.
They work on the run, for trying things out, and none of it costs anything:

- **Map** goes straight to that planet, landing there if you never have. The four maps that are no planet's yet are laid under the planet
  you are on, until you pick another map or travel.
- **Weather** stays as picked until you choose *let it change*. The hour can be dragged, and the day held or run faster (*Hours a minute*).
- A **grass** picked in its list is unlocked, with 100 seeds. The **brush** sizes are the hand's own.
- **Clear field** gives the planet back its own grass, full-grown; whatever was sown there is gone.
- C, T, F and W work as in `paint/` while it is open.
