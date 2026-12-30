// Every number and name in the economy. Change the game here; sim.js only knows the rules.
//
// Your ship and each planet have a stock of their own, and machines of their own: BUILD is for your ship, bots and conveyor ships,
// BASE for what stands on a planet, and SHIPS for how the kinds of conveyor ships differ.
//
// A cost is { energy, el: { C: 10 }, drops: { root: 1 }, seeds: { fescue: 20 } }, each part optional.

export const GRID = { w: 64, h: 36 } // cells on each planet

// Multipliers the Tuning tab changes while the game runs
export const TUNE = {
  growth: { name: 'Growth speed', v: 1 },
  fuel: { name: 'Energy from grass', v: 1 },
  life: { name: 'Life support energy use', v: 1 },
  bots: { name: 'Bot energy use', v: 1 },
  ship: { name: 'Conveyor ship fuel use', v: 1 },
  seed: { name: 'Second seed chance', v: 1 },
  drop: { name: 'Rare drop chance', v: 1 },
  extract: { name: 'Extractor yield', v: 1 },
  solar: { name: 'Solar output', v: 1 },
  cost: { name: 'Research and build costs', v: 1 },
  study: { name: 'Research time', v: 1 },
}

export const RULES = {
  startEnergy: 120,
  life: 3, lifeUp: 2,          // energy/s: the ship, and for the second planet you reach; the third takes twice that more, the fourth three times, and so on
  brush: 1.7,                  // cells: radius of the hand mower and sower
  ripe: 0.999,                 // bots wait for this much growth
  yield: 3, yieldUp: 0.5,       // grass that a full-grown cell gives, and how much more with each upgrade
  seedBack: 1,                 // seeds every cut gives back, however early: under 1, a field could not be sown again
  seedChance: 0.22,            // of one more, for each full-grown cell cut
  patches: 1.2,                // a planet's own grasses each stand on at least this many times the cells unlocking them takes
  away: 0.5,                   // growth speed of a grass off its home planet
  stray: 0.004,                // chance that sown Wild comes up as one of the planet's own grasses
  day: 240,                    // seconds from dawn to dawn
  spell: [45, 100],            // seconds one weather lasts
  queue: 6,                    // batches the furnace, the extractor and the composter each hold
  slow: [1, 1.5, 2, 3],        // how much longer a grass takes in them, by rarity
  furnace: 10, furnaceUp: 0.4, heatUp: 0.2, // common grass/s, how much each upgrade adds, and how much more energy a grass gives with each upgrade of that
  biofuel: 2.5, biofuelC: 0.02, // energy multiplier, and the carbon each grass takes
  extractor: 6, extractorUp: 0.4, fineUp: 0.2, // common grass/s, how much each upgrade adds, and how much more a grass gives with each upgrade of that
  extractorUse: 1, extractorSave: 0.2, // energy for each grass, and the share less with each upgrade
  composter: 18, composterUp: 0.4, // grass/s, and how much each upgrade adds
  compost: 3, compostUp: 0.5,  // grass each fertilizer takes, whatever its kind, and how much less with each upgrade
  feed: 2, feedUp: 0.25, feeds: 3, feedsUp: 1, // how much faster a fertilized cell grows, for how many growths, and what each upgrade adds to both
  bot: 4, botUp: 0.35, botUse: 3, botSave: 0.15, // cells/s, what each upgrade adds, energy/s each, and the share less with each upgrade
  reach: 1.7, reachUp: 0.25,   // cells: how far around it a mowing or sowing bot reaches, and what each upgrade adds
  battery: 900, charger: 36, podSun: 3, // energy in a bot's battery, the energy/s it is charged with in its pod, and what a pod makes by itself where there is none, so that no bot is ever stuck
  flat: 0.2,                   // how much of that is left when a bot goes to charge, or twice that if no other is away for it
  again: { grass: 0.9, seeds: 0.5 }, // how full a store and a seedbank that were both full are at most when mowing bots cut more of that grass
  haul: 150, haulUp: 0.5, haulTime: 4, // grass a utility bot carries at a time, how much more with each upgrade, and the seconds it drives from a machine or a ship to the store and back
  hand: 4, pump: 15, handUp: 0.5, // seconds it takes to load or unload that at a conveyor ship, the energy/s it refuels one with, and how much faster each upgrade makes both
  pumpUp: 0.75,                // and how much faster fuel pumps make that
  ahead: 15,                   // seconds of work in a machine's queue under which it hurries there (it tops it up to twice that at its ease)
  plenty: 3000,                // fertilizer in store from which on bots that find their own work make no more
  // planets, which live off what they have themselves:
  store: 1000, silo: 5000, siloUp: 0.4, // energy one can store, how much more with each silo, and what each upgrade adds to that
  recover: 0.02,               // how much more energy its furnaces make for each silo there, with each level of heat recovery
  heap: 2000, room: 10000,     // how much of each grass, of each element and of fertilizer one has room for without a store, and with one
  seedheap: 500, seedroom: 2500, // and of each seed without a seedbank, and with one. Each upgrade of either doubles it, and the last one takes away the limit
  low: 0.25, spare: 0.5,       // the shares of that under which its extractors stop and ships bring it some, and over which they take some along
  reserve: { grass: 1000, el: 200, fertilizer: 1000, seeds: GRID.w * GRID.h }, // how much of what its bots and machines use up ships leave there, of each
  bank: 1, bankUp: 0.5,        // how much more often a second seed comes where there is a seedbank, and what each upgrade adds
  array: 6, solarUp: 0.25,     // energy/s for each solar array in full sun, and what each upgrade adds to arrays and panels
  cloudUp: 0.25,               // the share less that bad weather dims them, with each upgrade
  // conveyor ships: what a hauler does (SHIPS has the others), and what each upgrade changes that all of them have:
  ship: 4000, shipUp: 0.25,    // grass one carries, and how much more. Elements and fertilizer take as much room
  shipEnergy: 10,              // energy that takes as much room as one grass
  shipHop: 120, shipHopUp: 0.25, // seconds it flies from one planet to the next, and how much faster
  shipFuel: 400, shipFuelUp: 0.1, // energy it burns on the way from one planet to the next, and the share less
  shipTank: 1, shipTankUp: 1,  // planets it flies before it has to refuel, and how many more
  shipSun: 2,                  // energy/s any of them makes for itself while it is docked, so that none is ever stuck
  berths: 2,                   // conveyor ships that can dock at your own ship, as one can at each port
  shipWait: 0.5, shipWorth: 5, // how long it waits for a full hold before it leaves with less, as a share of the time to the next planet, and how many times the energy of its fuel that has to be worth
  worth: { el: 40, fertilizer: 5, seeds: 5, drops: 300 }, // what one of each is worth in energy, for that
  // and those that route themselves:
  shipLeast: 300,              // how much is worth a flight
  byHand: 60,                  // seconds they reckon with at your ship where it has no utility bots, so that you unload them yourself
  counts: { grass: 1, el: 5, fertilizer: 2, energy: 0.3 }, wanted: 10, // what one of each counts for, and how much more it does if it is what you want first
  keep: { energy: 1000, el: 200, fertilizer: 200, seeds: 200 }, // what they always leave on your ship, of each
  solar: 1.2, moonlight: 0.5,  // energy/s for each solar panel in full sun, and the share of it at night once that is researched
  trip: 120, fare: 80,         // seconds your ship flies from one planet to the next, and the energy that takes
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
  glasswort: { name: 'Glasswort', rarity: 2, home: 'pink', grow: 78, fuel: 44, el: { Si: 0.4, Nc: 0.08 } },
  opalgrass: { name: 'Opalgrass', rarity: 3, home: 'basalt', grow: 84, fuel: 170, el: { Ti: 0.4, Nc: 0.25 } },
}
export const KEYS = Object.keys(SPECIES)

// weather: [name, weight, growth x, sunlight x, tag for drops]
// also: grasses that are at home there too, besides those whose `home` it is
// open: what the first landing costs; after that a trip costs RULES.fare for each planet passed
export const PLANETS = [
  { key: 'meadow', name: 'Meadow', open: {}, weather: [['Clear', 6, 1, 1], ['Drizzle', 3, 1.25, 0.6], ['Downpour', 1.5, 1.5, 0.25, 'storm']] },
  { key: 'stream', name: 'Stream', open: { energy: 2500 }, weather: [['Clear', 4, 1, 1], ['Rain', 4, 1.3, 0.5], ['Downpour', 2, 1.5, 0.25, 'storm']] },
  { key: 'marsh', name: 'Marsh', open: { energy: 6000, el: { Fe: 80 } }, weather: [['After rain', 3, 1.1, 0.8], ['Steady rain', 4, 1.35, 0.4], ['Downpour', 3, 1.6, 0.2, 'storm']] },
  { key: 'snow', name: 'Snowfield', open: { energy: 15000, el: { Fe: 150, Ti: 40 } }, weather: [['Clear', 4, 0.9, 1], ['Snowfall', 4, 0.7, 0.5], ['Blizzard', 2, 0.4, 0.15, 'blizzard']] },
  { key: 'dunes', name: 'Dunes', open: { energy: 35000, el: { Ti: 150, C: 400 }, drops: { frost: 2 } }, weather: [['Calm', 5, 0.9, 1.3], ['Dust haze', 3, 0.8, 0.8], ['Sandstorm', 2, 0.5, 0.4, 'sandstorm']] },
  { key: 'volcano', name: 'Volcano', open: { energy: 80000, el: { Ti: 300, Vd: 40 }, drops: { bead: 3 } }, weather: [['Calm', 5, 1.1, 0.8], ['Ashfall', 3, 1.4, 0.4], ['Eruption', 2, 1.8, 0.2, 'eruption']] },
  // (a run knows planets by their place in this list: new ones go at the end)
  { key: 'pink', name: 'Exotic Stream', also: ['moonfescue', 'duskbloom'], open: { energy: 150000, el: { Ti: 400, Vd: 80 }, drops: { cinder: 2 } }, weather: [['Calm', 5, 1, 1.1], ['Pink haze', 3, 0.9, 0.7], ['Salt storm', 2, 0.5, 0.4, 'sandstorm']] },
  { key: 'beach', name: 'Beach', also: ['stormgrass', 'duskbloom', 'barley'], open: { energy: 250000, el: { Si: 800, Vd: 120 }, drops: { storm: 5 } }, weather: [['Calm', 5, 1, 1.2], ['Passing shower', 3, 1.2, 0.7], ['Storm', 2, 1.4, 0.25, 'storm']] },
  { key: 'basalt', name: 'Exotic Beach', also: ['fescue', 'stormgrass'], open: { energy: 400000, el: { Ti: 600, Nc: 60 }, drops: { moon: 6 } }, weather: [['Calm', 4, 1, 1.1], ['Passing shower', 4, 1.25, 0.6], ['Storm', 3, 1.5, 0.2, 'storm']] },
  { key: 'crag', name: 'Rocky Meadow', also: ['clover', 'dawnbrome', 'sunwheat', 'caesia'], open: { energy: 600000, el: { Fe: 1500, Vd: 200 }, drops: { fourleaf: 8 } }, weather: [['Clear', 6, 1, 1], ['Light rain', 3, 1.3, 0.55], ['Downpour', 1.5, 1.5, 0.25, 'storm']] },
  { key: 'scree', name: 'Rocky Highland', also: ['rye', 'moonfescue', 'stalwart'], open: { energy: 850000, el: { Ti: 1000, Nc: 120 }, drops: { dew: 10 } }, weather: [['Clear', 5, 1, 1.1], ['Steady rain', 3, 1.35, 0.4], ['Downpour', 2, 1.5, 0.25, 'storm']] },
  { key: 'falls', name: 'Rocky Falls', also: ['bamboo', 'rainreed', 'caesia', 'glasswort'], open: { energy: 1200000, el: { Si: 2500, Vd: 350 }, drops: { storm: 10 } }, weather: [['After rain', 4, 1.15, 0.9], ['Steady rain', 4, 1.4, 0.45], ['Downpour', 2, 1.6, 0.2, 'storm']] },
  { key: 'mesa', name: 'Rocky Dunes', also: ['barley', 'sandthorn', 'opalgrass'], open: { energy: 1700000, el: { Ti: 1500, Nc: 200 }, drops: { bead: 8 } }, weather: [['Calm', 5, 0.9, 1.4], ['Dust haze', 3, 0.8, 0.9], ['Sandstorm', 2, 0.5, 0.4, 'sandstorm']] },
  { key: 'frost', name: 'Rocky Snow', also: ['snowbend', 'stormgrass', 'halflight'], open: { energy: 2400000, el: { Vd: 500, Nc: 300 }, drops: { frost: 4, cinder: 5 } }, weather: [['Clear', 4, 0.9, 1.1], ['Snowfall', 4, 0.7, 0.5], ['Blizzard', 2, 0.4, 0.15, 'blizzard']] },
]
// the grasses at home on each planet
export const GROWS = PLANETS.map((pl) => KEYS.filter((k) => SPECIES[k].home === pl.key || pl.also?.includes(k)))

// Rare finds. chance: for each full-grown cell cut, while everything in `when` holds
export const DROPS = {
  root: { name: 'Old root', chance: 0.001, when: {}, hint: 'any grass, any time' },
  fourleaf: { name: 'Four-leaf clover', chance: 0.004, when: { species: 'clover' }, hint: 'Clover' },
  dew: { name: 'Dew pearl', chance: 0.005, when: { phase: 'Dawn' }, hint: 'at dawn' },
  moon: { name: 'Moon husk', chance: 0.0015, when: { phase: 'Night' }, hint: 'at night' },
  storm: { name: 'Storm glass', chance: 0.004, when: { weather: 'storm' }, hint: 'in a downpour' },
  frost: { name: 'Frost thread', chance: 0.006, when: { weather: 'blizzard' }, hint: 'in a blizzard' },
  bead: { name: 'Sand bead', chance: 0.006, when: { weather: 'sandstorm' }, hint: 'in a sandstorm or salt storm' },
  cinder: { name: 'Cinder', chance: 0.006, when: { weather: 'eruption' }, hint: 'in an eruption' },
}

// The kinds of conveyor ships, each against a hauler: the room in it, and the seconds and the fuel from planet to planet. far: planets more
// that it flies on one tank. crew: how many utility bots can work on it at a time. Each is best at something, and pays for that with something
// else (test/conveyor.test.mjs)
// own: the upgrades that only it has, and what each level of one does: hold: the share more room, speed: how much faster it flies, fuel: the share less that
// it burns, crew: how many more bots can work on it, hands: how much faster they load and unload it, sun: energy that it gathers from planet to planet
export const SHIPS = {
  ship: { hold: 1, hop: 1, fuel: 1, far: 0, crew: 3, own: { hold: ['haulpods', 0.2], crew: ['haulhatch', 1] } },
  blitz: { hold: 0.3, /* (the bullet ship: runs are saved with the name it had at first) */ hop: 1 / 4, fuel: 2.5, far: 0, crew: 2, own: { speed: ['blitzburn', 0.25], fuel: ['blitzlight', 0.15] } },
  tanker: { hold: 5, hop: 2.5, fuel: 2.5, far: 2, crew: 6, own: { hold: ['tanktrail', 0.25], hands: ['tankpump', 0.5] } },
  sailer: { hold: 2, hop: 3, fuel: 0, far: Infinity, crew: 3, own: { speed: ['sailwide', 0.25], sun: ['sailcells', 400] } },
}

// up: each further level costs this many times the one before
// time: seconds the first level takes; the second takes twice that, the third three times, and so on
// needs: other research, or something in BUILD that has to stand first; a list where it is more than one. The research tree is made of these
// (tree.js), and keeps to the order of this list
const pct = (x) => `${Math.round(100 * x)}%`, long = (n) => n.toLocaleString('en')
const own = (kind, what) => SHIPS[kind].own[what][1]
export const RESEARCH = {
  furnace: { name: 'Furnace upgrade', group: 'Efficiencies', max: 6, up: 2.4, time: 30, desc: `Furnaces burn ${pct(RULES.furnaceUp)} faster, on your ship and on planets.`, cost: { energy: 400, el: { Fe: 15 } } },
  biofuel: { name: 'Biofuel', group: 'Mechanics', max: 1, time: 60, desc: 'Furnaces turn grass and a little carbon into biofuel, for 2.5 times the energy.', cost: { energy: 900, el: { C: 80 }, drops: { root: 2 } } },
  bots: { name: 'Mowing bots', group: 'Mechanics', max: 1, time: 90, desc: 'Lets you build bots that mow full-grown grass.', cost: { energy: 1500, el: { Fe: 40, Si: 30 }, drops: { root: 2, fourleaf: 1 } } },
  sowers: { name: 'Sowing bots', group: 'Mechanics', max: 1, time: 60, needs: 'bots', desc: 'Lets you build bots that sow bare ground again, with what grew there or a crop that you set.', cost: { energy: 1300, el: { Fe: 30, C: 80 }, drops: { dew: 1 } } },
  utilities: { name: 'Utility bots', group: 'Mechanics', max: 1, time: 60, needs: 'furnaces', desc: 'Lets you build bots for planets and for your ship. They carry grass to the machines there, and load, unload and refuel conveyor ships.', cost: { energy: 1200, el: { Fe: 40, Si: 30 } } },
  botfeed: { name: 'Fertilizing bots', group: 'Mechanics', max: 1, time: 90, needs: ['sowers', 'composter'], desc: 'Sowing bots can put 1 fertilizer on each cell they sow. You switch it on for each planet, in the Utilities tab.', cost: { energy: 2500, el: { Fe: 40, C: 120 }, drops: { dew: 1 } } },

  stores: { name: 'Stores', group: 'Planet buildings', max: 1, time: 45, needs: 'bots', desc: `Lets you build a store on each planet, with room for ${long(RULES.room)} of each grass and element. Without one there is room for ${long(RULES.heap)}.`, cost: { energy: 600, el: { C: 30, Fe: 10 } } },
  furnaces: { name: 'Planet furnaces', group: 'Planet buildings', max: 1, time: 45, needs: 'bots', desc: 'Lets you build furnaces on planets, which burn grass from the store there for the bots there.', cost: { energy: 800, el: { Fe: 30 } } },
  silos: { name: 'Fuel silos', group: 'Planet buildings', max: 1, time: 45, needs: 'furnaces', desc: `Lets you build silos on planets. Without any, a planet can only store ${RULES.store} energy.`, cost: { energy: 900, el: { Fe: 40 } } },
  extractors: { name: 'Planet extractors', group: 'Planet buildings', max: 1, time: 60, needs: ['furnaces', 'extractor'], desc: 'Lets you build extractors on planets, which take elements out of grass from the store there.', cost: { energy: 1500, el: { Fe: 40, Si: 30 } } },
  composters: { name: 'Planet composters', group: 'Planet buildings', max: 1, time: 60, needs: ['furnaces', 'composter'], desc: 'Lets you build composters on planets, which make fertilizer for the sowing bots there.', cost: { energy: 1500, el: { C: 80, Fe: 30 } } },
  seedbanks: { name: 'Seedbanks', group: 'Planet buildings', max: 1, time: 60, needs: 'sowers', desc: `Lets you build a seedbank on each planet, which saves more of the seed when its grass is mown, and has room for ${long(RULES.seedroom)} of each. Without one there is room for ${RULES.seedheap}.`, cost: { energy: 1500, el: { C: 100, Si: 30 }, drops: { dew: 1 } } },
  ports: { name: 'Docking ports', group: 'Planet buildings', max: 1, time: 60, needs: 'bots', desc: 'Lets you build ports on planets, where conveyor ships are loaded, unloaded and refuelled.', cost: { energy: 2000, el: { Fe: 50, Si: 30 } } },

  furnaceheat: { name: 'Hotter furnaces', group: 'Efficiencies', max: 5, up: 2.4, time: 30, needs: 'furnace', desc: `Furnaces get ${pct(RULES.heatUp)} more energy out of each grass, on your ship and on planets.`, cost: { energy: 1500, el: { Fe: 25, C: 25 } } },
  extractspeed: { name: 'Extractor upgrade', group: 'Efficiencies', max: 6, up: 2.4, time: 30, needs: 'extractor', desc: `Extractors work ${pct(RULES.extractorUp)} faster, on your ship and on planets.`, cost: { energy: 500, el: { Si: 20 } } },
  extractyield: { name: 'Finer extraction', group: 'Efficiencies', max: 5, up: 2.4, time: 30, needs: 'extractspeed', desc: `Extractors get ${pct(RULES.fineUp)} more out of each grass, on your ship and on planets.`, cost: { energy: 1500, el: { Si: 25, Fe: 10 } } },
  extractuse: { name: 'Thriftier extractors', group: 'Efficiencies', max: 3, up: 2.6, time: 30, needs: 'extractspeed', desc: `Extractors take ${pct(RULES.extractorSave)} less energy for each grass.`, cost: { energy: 1200, el: { C: 40 } } },
  compostspeed: { name: 'Composter upgrade', group: 'Efficiencies', max: 6, up: 2.4, time: 30, needs: 'composter', desc: `Composters work ${pct(RULES.composterUp)} faster, on your ship and on planets.`, cost: { energy: 500, el: { C: 30 } } },
  compostyield: { name: 'Finer compost', group: 'Efficiencies', max: 3, up: 3, time: 60, needs: 'composter', desc: `Each fertilizer takes ${RULES.compostUp} grass less, down from ${RULES.compost}.`, cost: { energy: 1500, el: { C: 100 }, drops: { moon: 1 } } },
  compostlast: { name: 'Lasting fertilizer', group: 'Efficiencies', max: 3, up: 3, time: 90, needs: 'composter', desc: `What you spread from then on lasts ${RULES.feedsUp} growth longer, up from ${RULES.feeds}.`, cost: { energy: 2500, el: { C: 150 }, drops: { dew: 1 } } },
  compostpower: { name: 'Stronger fertilizer', group: 'Efficiencies', max: 4, up: 2.6, time: 45, needs: 'composter', desc: `Fertilized ground grows ${RULES.feed + RULES.feedUp} times as fast, up from ${RULES.feed}, and ${RULES.feedUp} more with each level.`, cost: { energy: 2500, el: { C: 80 }, drops: { storm: 1 } } },
  thickgrass: { name: 'Thicker grass', group: 'Efficiencies', max: 4, up: 2.6, time: 45, needs: 'sowers', desc: `Every full-grown cell gives ${RULES.yieldUp} grass more, up from ${RULES.yield}, whoever mows it.`, cost: { energy: 2500, el: { C: 70 }, drops: { dew: 1 } } },
  botspeed: { name: 'Bot upgrade', group: 'Efficiencies', max: 6, up: 2.4, time: 60, needs: 'bots', desc: `All bots work ${pct(RULES.botUp)} faster.`, cost: { energy: 2000, el: { Fe: 60, Si: 60 }, drops: { root: 1 } } },
  botreach: { name: 'Wider blades', group: 'Efficiencies', max: 3, up: 3, time: 45, needs: 'bots', desc: `Mowing and sowing bots reach ${RULES.reachUp} cells further to each side, up from ${RULES.reach}.`, cost: { energy: 3000, el: { Fe: 40 }, drops: { root: 1 } } },
  botuse: { name: 'Thriftier bots', group: 'Efficiencies', max: 3, up: 2.6, time: 30, needs: 'bots', desc: `All bots take ${pct(RULES.botSave)} less energy, so their batteries last longer.`, cost: { energy: 2000, el: { Si: 35 } } },
  utilityload: { name: 'Utility bot upgrade', group: 'Efficiencies', max: 4, up: 2.4, time: 45, needs: 'utilities', desc: `Utility bots carry ${RULES.haul * RULES.haulUp} grass more at a time, up from ${RULES.haul}.`, cost: { energy: 1200, el: { Fe: 40, Si: 30 } } },
  siloroom: { name: 'Silo upgrade', group: 'Efficiencies', max: 5, up: 2.2, time: 45, needs: 'silos', desc: `Each silo holds ${RULES.silo * RULES.siloUp} energy more, up from ${RULES.silo}.`, cost: { energy: 1200, el: { Fe: 60 } } },
  siloheat: { name: 'Heat recovery', group: 'Efficiencies', max: 3, up: 2.6, time: 45, needs: 'silos', desc: `Silos keep the heat of the furnaces beside them: those make ${pct(RULES.recover)} more energy for each silo on their planet.`, cost: { energy: 2500, el: { Fe: 40, Si: 25 } } },
  storeroom: { name: 'Bigger stores', group: 'Efficiencies', max: 5, up: 2.4, time: 30, needs: 'stores', desc: `Every store has twice the room, up from ${long(RULES.room)} of each grass and element. With the last level there is no limit.`, cost: { energy: 1200, el: { C: 40, Fe: 20 } } },
  seedroom: { name: 'Bigger seedbanks', group: 'Efficiencies', max: 5, up: 2.4, time: 30, needs: 'seedbanks', desc: `Every seedbank has twice the room, up from ${long(RULES.seedroom)} of each seed. With the last level there is no limit.`, cost: { energy: 1200, el: { C: 50, Si: 20 } } },
  seedluck: { name: 'Seedbank upgrade', group: 'Efficiencies', max: 4, up: 2.4, time: 60, needs: 'seedbanks', desc: `Seedbanks save a second seed more often: ${pct(RULES.seedChance * RULES.bankUp)} more of the time, up from ${pct(RULES.seedChance * (1 + RULES.bank))}.`, cost: { energy: 1500, el: { C: 100 }, drops: { dew: 1 } } },
  shipstop: { name: 'Docking port upgrade', group: 'Efficiencies', max: 3, up: 3, time: 90, needs: 'ports', desc: `Utility bots load, unload and refuel conveyor ships ${pct(RULES.handUp)} faster, so they are off again sooner.`, cost: { energy: 4000, el: { Fe: 80, Si: 100 }, drops: { storm: 1 } } },
  portpump: { name: 'Fuel pumps', group: 'Efficiencies', max: 3, up: 2.6, time: 45, needs: 'ports', desc: `Conveyor ships refuel ${pct(RULES.pumpUp)} faster, in ports and at your ship.`, cost: { energy: 3500, el: { Fe: 50, C: 50 } } },
  solar: { name: 'Solar panels', group: 'Mechanics', max: 1, time: 240, desc: 'Lets you build panels on the ship that turn sunlight into energy.', cost: { energy: 12000, el: { Si: 200, Vd: 20 }, drops: { dew: 3, moon: 3 } } },
  arrays: { name: 'Solar arrays', group: 'Planet buildings', max: 1, time: 120, needs: 'solar', desc: 'Lets you build solar arrays on planets, for energy there without any grass.', cost: { energy: 8000, el: { Si: 200, Ti: 20 }, drops: { dew: 1 } } },
  solarpower: { name: 'Solar upgrade', group: 'Efficiencies', max: 4, up: 2.2, time: 90, needs: 'solar', desc: `Solar panels and arrays make ${pct(RULES.solarUp)} more.`, cost: { energy: 8000, el: { Si: 200 }, drops: { dew: 1 } } },
  cloudcells: { name: 'Cloud cells', group: 'Efficiencies', max: 2, up: 2.4, time: 60, needs: 'solar', desc: `Bad weather dims solar panels and arrays ${pct(RULES.cloudUp)} less.`, cost: { energy: 12000, el: { Si: 120, Ti: 10 }, drops: { storm: 2 } } },
  moonlight: { name: 'Moonlight panels', group: 'Efficiencies', max: 1, time: 240, needs: 'solar', desc: 'Solar panels and arrays work at 50% through the night too. Clouds still dim them.', cost: { energy: 15000, el: { Si: 150, Nc: 10 }, drops: { moon: 3 } } },

  conveyor: { name: 'Conveyor ships', group: 'Conveyor ships', max: 1, time: 150, needs: 'ports', desc: 'Lets you build haulers, ships that carry things from planet to planet and to you.', cost: { energy: 6000, el: { Fe: 100, Ti: 40 }, drops: { storm: 2 } } },
  blitzes: { name: 'Bullet ships', group: 'Conveyor ships', max: 1, time: 120, needs: 'conveyor', desc: 'Lets you build ships that are four times as fast as haulers, for what is needed at once.', cost: { energy: 8000, el: { Ti: 60, Vd: 10 }, drops: { storm: 2 } } },
  tankers: { name: 'Tankers', group: 'Conveyor ships', max: 1, time: 120, needs: 'conveyor', desc: 'Lets you build ships with five times the room of haulers, for grass and energy in bulk.', cost: { energy: 9000, el: { Fe: 250, Ti: 40 }, drops: { root: 3 } } },
  sailers: { name: 'Solar sailers', group: 'Conveyor ships', max: 1, time: 120, needs: ['conveyor', 'solar'], desc: 'Lets you build ships that need no fuel at all and never stop on the way.', cost: { energy: 10000, el: { Si: 250, Ti: 50 }, drops: { dew: 2 } } },
  shiphold: { name: 'Bigger holds', group: 'Conveyor ships', max: 6, up: 2.2, time: 60, needs: 'conveyor', desc: `All conveyor ships have ${pct(RULES.shipUp)} more room.`, cost: { energy: 4000, el: { Fe: 100, Si: 60 }, drops: { fourleaf: 1 } } },
  shipspeed: { name: 'Faster engines', group: 'Conveyor ships', max: 6, up: 2.2, time: 60, needs: 'conveyor', desc: `All conveyor ships fly ${pct(RULES.shipHopUp)} faster, on the same fuel from planet to planet.`, cost: { energy: 5000, el: { Fe: 60, Ti: 30 }, drops: { storm: 1 } } },
  shipfuel: { name: 'Thriftier thrusters', group: 'Conveyor ships', max: 5, up: 2.2, time: 60, needs: 'conveyor', desc: `All conveyor ships burn ${pct(RULES.shipFuelUp)} less fuel.`, cost: { energy: 3000, el: { C: 150, Si: 40 }, drops: { moon: 1 } } },
  shiptank: { name: 'Bigger tanks', group: 'Conveyor ships', max: 4, up: 2.2, time: 60, needs: 'conveyor', desc: `All conveyor ships fly ${RULES.shipTankUp} planet further before they have to stop and refuel.`, cost: { energy: 3000, el: { Fe: 80, C: 100 }, drops: { dew: 1 } } },
  shipburn: { name: 'Grass burners', group: 'Conveyor ships', max: 1, time: 240, needs: 'conveyor', desc: 'With grass on board, conveyor ships burn a little of that instead of energy, the poorest first.', cost: { energy: 40000, el: { Fe: 300, Vd: 40 }, drops: { cinder: 2 } } },

  haulpods: { name: 'Cargo pods', group: 'Haulers', max: 4, up: 2.2, time: 45, needs: 'conveyor', desc: `Haulers carry pods on their sides, for ${pct(own('ship', 'hold'))} more room.`, cost: { energy: 6000, el: { Fe: 70, Ti: 15 } } },
  haulhatch: { name: 'Cargo hatches', group: 'Haulers', max: 3, up: 2.4, time: 45, needs: 'conveyor', desc: `${own('ship', 'crew')} more utility bot can load or unload a hauler at a time, up from ${SHIPS.ship.crew}.`, cost: { energy: 5000, el: { Fe: 50, Si: 40 } } },
  blitzburn: { name: 'Afterburners', group: 'Bullet ships', max: 4, up: 2.2, time: 45, needs: 'blitzes', desc: `Bullet ships fly ${pct(own('blitz', 'speed'))} faster, on the same fuel from planet to planet.`, cost: { energy: 8000, el: { Ti: 40, Vd: 5 }, drops: { storm: 1 } } },
  blitzlight: { name: 'Light frames', group: 'Bullet ships', max: 4, up: 2.2, time: 45, needs: 'blitzes', desc: `Bullet ships burn ${pct(own('blitz', 'fuel'))} less fuel.`, cost: { energy: 7000, el: { Ti: 30, C: 100 } } },
  tanktrail: { name: 'Tank trailers', group: 'Tankers', max: 4, up: 2.2, time: 45, needs: 'tankers', desc: `Tankers pull one more tank, for ${pct(own('tanker', 'hold'))} more room.`, cost: { energy: 10000, el: { Fe: 150, Ti: 20 } } },
  tankpump: { name: 'Cargo pumps', group: 'Tankers', max: 3, up: 2.4, time: 45, needs: 'tankers', desc: `Utility bots hand over what they carry ${pct(own('tanker', 'hands'))} faster at tankers.`, cost: { energy: 7000, el: { Fe: 70, C: 80 } } },
  sailwide: { name: 'Wider sails', group: 'Solar sailers', max: 4, up: 2.2, time: 45, needs: 'sailers', desc: `Solar sailers fly ${pct(own('sailer', 'speed'))} faster.`, cost: { energy: 10000, el: { Si: 120, Ti: 25 } } },
  sailcells: { name: 'Sun catchers', group: 'Solar sailers', max: 3, up: 2.4, time: 60, needs: 'sailers', desc: `Solar sailers gather ${own('sailer', 'sun')} energy from each planet to the next, for the place where they dock.`, cost: { energy: 11000, el: { Si: 150, Vd: 5 }, drops: { dew: 1 } } },
}

// for your ship, the bots, which stay on the planet they are built on (here), and the conveyor ships
// up: how much dearer each one is than the last. max: how many there can be
export const BUILD = {
  extractor: { name: 'Extractor', max: 1, desc: 'Takes elements out of grass.', cost: { energy: 300 } },
  composter: { name: 'Composter', max: 1, desc: 'Turns grass into fertilizer.', cost: { energy: 1000, el: { C: 60, Fe: 20 } } },
  panel: { name: 'Solar panel', max: 100, needs: 'solar', up: 1.02, desc: `Stands on the ship and makes energy from the sunlight where you are: ${RULES.solar} a second in full sun, and nothing at night without moonlight panels.`, cost: { energy: 800, el: { Si: 40 } } },
  crew: { name: 'Ship utility bot', max: 6, needs: 'utilities', up: 1.5, desc: 'Travels with you. It keeps the furnace, the extractor and the composter on your ship going, and unloads, loads and refuels the conveyor ships that dock there.', cost: { energy: 500, el: { Fe: 25, Si: 20 } } },
  mower: { name: 'Mowing bot', here: true, needs: 'bots', up: 1.35, desc: 'Finds its own way to full-grown grass, and mows it into the store here, until that and the seedbank are full. The ground stays bare until it is sown.', cost: { energy: 500, el: { Fe: 25, Si: 15 } } },
  sower: { name: 'Sowing bot', here: true, needs: 'sowers', up: 1.35, desc: 'Finds its own way to bare ground, and sows what grew there, or the crop you set. One seed a cell, and Wild while there is none of it.', cost: { energy: 600, el: { Fe: 25, C: 40 } } },
  utility: { name: 'Utility bot', here: true, needs: 'utilities', up: 1.25, desc: 'Carries grass from the store to the machines here, and loads, unloads and refuels conveyor ships. It finds its own work, or does what you say.', cost: { energy: 500, el: { Fe: 25, Si: 20 } } },
  ship: { name: 'Hauler', needs: 'conveyor', up: 1.5, desc: 'The cheapest, and good at most things.', cost: { energy: 2500, el: { Ti: 40, Fe: 60 } } },
  blitz: { name: 'Bullet ship', needs: 'blitzes', up: 1.5, desc: 'By far the fastest, but with little room, and it burns a lot of fuel. For planets in need, elements and finds.', cost: { energy: 4000, el: { Ti: 60, Vd: 4 } } },
  tanker: { name: 'Tanker', needs: 'tankers', up: 1.5, desc: 'Slow, but it brings the most, on the least fuel for each. It refuels less often. For grass and energy in bulk.', cost: { energy: 7500, el: { Fe: 250, Ti: 60 } } },
  sailer: { name: 'Solar sailer', needs: 'sailers', up: 1.5, desc: 'Needs no fuel and no stops, but is the slowest. For cheap goods from far away, and planets with no energy to spare.', cost: { energy: 5000, el: { Si: 220, Ti: 40 } } },
}

// what can be built on a planet while you are on it. Each planet has its own of these, which only use what is in its own store
// up: how much dearer each one is than the last on that planet. max: how many a planet has room for
export const BASE = {
  store: { name: 'Store', max: 1, needs: 'stores', desc: 'Room for far more of each grass and element, and of fertilizer. Without it bots and machines here soon have to wait.', cost: { energy: 500, el: { C: 40, Fe: 20 } } },
  furnace: { name: 'Furnace', max: 3, up: 1.8, needs: 'furnaces', desc: 'Burns grass from the store for energy that stays here. It waits while there is no room for more.', cost: { energy: 600, el: { Fe: 20 } } },
  silo: { name: 'Fuel silo', max: 6, up: 1.3, needs: 'silos', desc: 'Room for more energy, for the bots here and for conveyor ships that refuel.', cost: { energy: 400, el: { Fe: 25 } } },
  extractor: { name: 'Extractor', max: 3, up: 1.8, needs: 'extractors', desc: `Takes elements out of grass from the store. It waits while energy is under ${pct(RULES.low)} of what can be stored.`, cost: { energy: 600, el: { Fe: 20, Si: 10 } } },
  composter: { name: 'Composter', max: 2, up: 1.8, needs: 'composters', desc: 'Turns grass from the store into fertilizer for the sowing bots here, or to take along.', cost: { energy: 800, el: { C: 40, Fe: 20 } } },
  seedbank: { name: 'Seedbank', max: 1, needs: 'seedbanks', desc: 'Grass mown here gives a second seed more often, and there is room for more of each. Conveyor ships can bring seed of the crop you set.', cost: { energy: 800, el: { C: 60, Si: 20 } } },
  port: { name: 'Docking port', max: 6, up: 1.4, needs: 'ports', desc: 'Room for one conveyor ship, which the utility bots here load, unload and refuel. A ship that is not flying takes up a port.', cost: { energy: 1000, el: { Fe: 40, Si: 20 } } },
  array: { name: 'Solar array', max: 4, up: 1.2, needs: 'arrays', desc: `Makes energy from sunlight, ${RULES.array} a second in full sun, and nothing at night without moonlight panels.`, cost: { energy: 3500, el: { Si: 160 } } },
}
