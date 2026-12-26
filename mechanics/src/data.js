// Every number and name in the economy. Change the game here; sim.js only knows the rules.
//
// A cost is { energy, el: { C: 10 }, drops: { root: 1 }, seeds: { fescue: 20 } }, each part optional.

export const GRID = { w: 48, h: 48 } // cells on each planet (square: the view turns round it)

// Multipliers the Tuning tab changes while the game runs
export const TUNE = {
  growth: { name: 'Growth speed', v: 1 },
  fuel: { name: 'Energy from grass', v: 1 },
  life: { name: 'Life support drain', v: 1 },
  seed: { name: 'Seed chance', v: 1 },
  drop: { name: 'Rare drop chance', v: 1 },
  extract: { name: 'Extractor yield', v: 1 },
  solar: { name: 'Solargrass output', v: 1 },
  cost: { name: 'Research and build costs', v: 1 },
}

export const RULES = {
  startEnergy: 120,
  life: 2, lifePerPlanet: 1.5, // energy/s: the ship, and each planet after the first
  brush: 1.7,                  // cells: radius of the hand mower and sower
  ripe: 0.999,                 // bots wait for this much growth
  seedChance: 0.22,            // for each full-grown cell cut
  away: 0.5,                   // growth speed of a grass off its home planet
  stray: 0.004,                // chance that cut Wild comes back as one of the planet's own grasses
  day: 240,                    // seconds from dawn to dawn
  spell: [45, 100],            // seconds one weather lasts
  queue: 6,                    // batches the furnace and the extractor each hold
  slow: [1, 1.5, 2, 3],        // how much longer a grass takes in them, by rarity
  furnace: 10, furnaceUp: 0.4, // common grass/s, and how much each upgrade adds
  biofuel: 2.5, biofuelC: 0.02, // energy multiplier, and the carbon each grass takes
  extractor: 6, extractorUse: 1, // common grass/s, and energy for each grass
  bot: 4, botUp: 0.35, botUse: 0.5, // cells/s along a lane 3 wide, what each upgrade adds, energy/s each
  ship: 12, shipUse: 1,        // grass/s one conveyor ship brings, energy/s each
  solar: 0.03,                 // energy/s for each grown cell in full sun
  trip: 12, fare: 80,          // seconds in flight, and energy for each planet passed
}

export const RARITY = ['Common', 'Rare', 'Epic', 'Legendary']
export const UNLOCK_SEEDS = [12, 25, 40, 60] // of its own seed, by rarity
export const STARTER = 20 // seeds you still have after unlocking

export const ELEMENTS = {
  C: { name: 'Carbon', kind: 'basic' },
  Si: { name: 'Silicon', kind: 'basic' },
  Fe: { name: 'Iron', kind: 'metal' },
  Ti: { name: 'Titanium', kind: 'metal' },
  Vd: { name: 'Verdium', kind: 'fictional, a living metal' },
  Nc: { name: 'Noctium', kind: 'fictional, a metal that forms in the dark' },
}

// grow: seconds to full height (3x the times in paint/src/species.js). fuel: energy for each grass (as there).
// el: what the extractor gets out of one grass
export const SPECIES = {
  wild: { name: 'Wild', rarity: 0, home: null, grow: 30, fuel: 1, el: { C: 0.1 } },
  fescue: { name: 'Fescue', rarity: 0, home: 'meadow', grow: 42, fuel: 2, el: { C: 0.25, Fe: 0.04 } },
  clover: { name: 'Clover', rarity: 0, home: 'meadow', grow: 48, fuel: 3, el: { C: 0.1, Fe: 0.14 } },
  rye: { name: 'Ryegrass', rarity: 0, home: 'meadow', grow: 66, fuel: 3, el: { Si: 0.22, C: 0.08 } },
  dawnbrome: { name: 'Dawnbrome', rarity: 1, home: 'meadow', grow: 75, fuel: 10, el: { C: 0.3, Fe: 0.1, Si: 0.1 } },
  sunwheat: { name: 'Sunwheat', rarity: 1, home: 'stream', grow: 69, fuel: 12, el: { C: 0.4, Si: 0.15 } },
  moonfescue: { name: 'Moonfescue', rarity: 1, home: 'stream', grow: 69, fuel: 10, el: { Fe: 0.25, Ti: 0.08 } },
  bamboo: { name: 'Bamboo', rarity: 1, home: 'marsh', grow: 78, fuel: 9, el: { Si: 0.45, C: 0.2 } },
  rainreed: { name: 'Rainreed', rarity: 2, home: 'marsh', grow: 108, fuel: 36, el: { Si: 0.3, Vd: 0.06 } },
  snowbend: { name: 'Snowbend', rarity: 1, home: 'snow', grow: 78, fuel: 12, el: { Ti: 0.22, Si: 0.1 } },
  stormgrass: { name: 'Stormgrass', rarity: 2, home: 'snow', grow: 111, fuel: 36, el: { Fe: 0.4, Ti: 0.2 } },
  barley: { name: 'Barley', rarity: 1, home: 'dunes', grow: 75, fuel: 10, el: { C: 0.4, Fe: 0.15 } },
  duskbloom: { name: 'Duskbloom', rarity: 1, home: 'dunes', grow: 75, fuel: 12, el: { Si: 0.35, Nc: 0.02 } },
  sandthorn: { name: 'Sandthorn', rarity: 2, home: 'dunes', grow: 93, fuel: 45, el: { Ti: 0.35, Vd: 0.05 } },
  caesia: { name: 'Caesia', rarity: 2, home: 'stream', grow: 90, fuel: 42, el: { Vd: 0.12 } },
  ashgrass: { name: 'Ashgrass', rarity: 2, home: 'volcano', grow: 120, fuel: 40, el: { Fe: 0.5, Nc: 0.1 } },
  stalwart: { name: 'Stalwart', rarity: 3, home: 'volcano', grow: 81, fuel: 150, el: { Ti: 0.6, Vd: 0.2 } },
  halflight: { name: 'Halflight', rarity: 3, home: 'volcano', grow: 111, fuel: 180, el: { Vd: 0.2, Nc: 0.25 } },
  // never mown: it stands and feeds the ship
  solar: { name: 'Solargrass', rarity: 2, home: null, grow: 120, fuel: 0, el: {}, solar: true },
}
export const KEYS = Object.keys(SPECIES)

// weather: [name, weight, growth x, sunlight x, tag for drops]
// open: what the first landing costs; after that a trip costs RULES.fare for each planet passed
export const PLANETS = [
  { key: 'meadow', name: 'Meadow', open: {}, weather: [['Clear', 6, 1, 1], ['Drizzle', 3, 1.25, 0.6], ['Downpour', 1.5, 1.5, 0.25, 'storm']] },
  { key: 'stream', name: 'Stream', open: { energy: 2500 }, weather: [['Clear', 4, 1, 1], ['Rain', 4, 1.3, 0.5], ['Downpour', 2, 1.5, 0.25, 'storm']] },
  { key: 'marsh', name: 'Marsh', open: { energy: 6000, el: { Fe: 80 } }, weather: [['After rain', 3, 1.1, 0.8], ['Steady rain', 4, 1.35, 0.4], ['Downpour', 3, 1.6, 0.2, 'storm']] },
  { key: 'snow', name: 'Snowfield', open: { energy: 15000, el: { Fe: 150, Ti: 40 } }, weather: [['Clear', 4, 0.9, 1], ['Snowfall', 4, 0.7, 0.5], ['Blizzard', 2, 0.4, 0.15, 'blizzard']] },
  { key: 'dunes', name: 'Dunes', open: { energy: 35000, el: { Ti: 150, C: 400 }, drops: { frost: 2 } }, weather: [['Calm', 5, 0.9, 1.3], ['Dust haze', 3, 0.8, 0.8], ['Sandstorm', 2, 0.5, 0.4, 'sandstorm']] },
  { key: 'volcano', name: 'Volcano', open: { energy: 80000, el: { Ti: 300, Vd: 40 }, drops: { bead: 3 } }, weather: [['Calm', 5, 1.1, 0.8], ['Ashfall', 3, 1.4, 0.4], ['Eruption', 2, 1.8, 0.2, 'eruption']] },
]

// Rare finds. chance: for each full-grown cell cut, while everything in `when` holds
export const DROPS = {
  root: { name: 'Old root', chance: 0.001, when: {}, hint: 'any grass, any time' },
  fourleaf: { name: 'Four-leaf clover', chance: 0.004, when: { species: 'clover' }, hint: 'Clover' },
  dew: { name: 'Dew pearl', chance: 0.005, when: { phase: 'Dawn' }, hint: 'at dawn' },
  moon: { name: 'Moon husk', chance: 0.0015, when: { phase: 'Night' }, hint: 'at night' },
  storm: { name: 'Storm glass', chance: 0.004, when: { weather: 'storm' }, hint: 'in a downpour' },
  frost: { name: 'Frost thread', chance: 0.006, when: { weather: 'blizzard' }, hint: 'in a blizzard' },
  bead: { name: 'Sand bead', chance: 0.006, when: { weather: 'sandstorm' }, hint: 'in a sandstorm' },
  cinder: { name: 'Cinder', chance: 0.006, when: { weather: 'eruption' }, hint: 'in an eruption' },
}

// up: each further level costs this many times the one before
export const RESEARCH = {
  biofuel: { name: 'Biofuel', group: 'Mechanics', max: 1, desc: 'The furnace turns grass and a little carbon into biofuel, for 2.5 times the energy.', cost: { energy: 900, el: { C: 80 }, drops: { root: 2 } } },
  bots: { name: 'Mowing bots', group: 'Mechanics', max: 1, desc: 'Lets you build bots that mow full-grown grass.', cost: { energy: 1500, el: { Fe: 40, Si: 30 }, drops: { root: 2, fourleaf: 1 } } },
  sowers: { name: 'Sowing bots', group: 'Mechanics', max: 1, needs: 'bots', desc: 'Lets you build bots that sow the crop you set for a planet.', cost: { energy: 3000, el: { Fe: 80, C: 150 }, drops: { dew: 2 } } },
  conveyor: { name: 'Conveyor ships', group: 'Mechanics', max: 1, needs: 'bots', desc: 'Lets you build ships that bring home what bots mow on planets you have left.', cost: { energy: 8000, el: { Fe: 150, Ti: 40 }, drops: { storm: 2 } } },
  solar: { name: 'Solargrass', group: 'Mechanics', max: 1, desc: 'A grass that feeds the ship from sunlight, on any planet, for as long as it stands. Comes with 40 seeds.', cost: { energy: 12000, el: { Si: 200, Vd: 20 }, drops: { dew: 3, moon: 3 } } },
  furnace: { name: 'Furnace upgrade', group: 'Efficiencies', max: 6, up: 2.4, desc: 'The furnace burns 40% faster.', cost: { energy: 400, el: { Fe: 15 } } },
  botspeed: { name: 'Bot upgrade', group: 'Efficiencies', max: 6, up: 2.4, needs: 'bots', desc: 'Mowing and sowing bots work 35% faster.', cost: { energy: 2000, el: { Fe: 60, Si: 60 }, drops: { root: 1 } } },
}

// up: how much dearer each one is than the last. here: it is set down on the planet you are on
export const BUILD = {
  extractor: { name: 'Extractor', once: true, desc: 'Takes elements out of grass.', cost: { energy: 300 } },
  mower: { name: 'Mowing bot', here: true, needs: 'bots', up: 1.35, desc: 'Mows full-grown grass on this planet.', cost: { energy: 500, el: { Fe: 25, Si: 15 } } },
  sower: { name: 'Sowing bot', here: true, needs: 'sowers', up: 1.35, desc: 'Sows this planet\'s crop, one seed a cell.', cost: { energy: 600, el: { Fe: 25, C: 40 } } },
  ship: { name: 'Conveyor ship', here: true, needs: 'conveyor', up: 1.5, desc: 'Brings this planet\'s harvest home while you are away.', cost: { energy: 2500, el: { Ti: 40, Fe: 60 } } },
  solarseed: { name: '40 Solargrass seeds', needs: 'solar', desc: 'More of it to sow.', cost: { energy: 800, el: { Si: 40 } } },
}
