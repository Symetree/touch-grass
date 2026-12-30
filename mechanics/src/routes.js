// How conveyor ships get from one place to another and what they take along, and for those on auto the trip an empty one makes next.
//
// A trip goes from one end to another. An end is a planet, by its number, or your ship (SHIP), wherever that is by then. A ship docks at a
// port of a planet or at a berth of your ship. A load has the fields that every stock has: { energy, fertilizer, grass: {}, el: {}, seeds: {}, drops: {} }.
//
// Nothing that waits on a planet is lost. So the fleet brings most when each ship goes to where its next load counts most for the
// time it takes, and makes good use of that time: room that is flown empty is gone, while a small load only grows until it is fetched.
import { GRID, RULES as R, SHIPS, SPECIES, KEYS, ELEMENTS, DROPS, RESEARCH } from './data.js'

export const SHIP = -1
// what those on auto can bring you first: what is worth most, any grass, the most energy, any element, fertilizer, or one grass or element
export const WANTS = ['any', 'grass', 'energy', 'el', 'fertilizer', ...KEYS, ...Object.keys(ELEMENTS)]
// what you can have a ship carry
export const CARGO = ['any', 'energy', 'grass', 'el', 'fertilizer', 'seeds', ...KEYS, ...Object.keys(ELEMENTS)]

// ---- stocks and places -------------------------------------------------------------------------------------------------------
export const FIELD = GRID.w * GRID.h
const each = (kind, keys) => keys.map((key) => [kind, key])
const BULK = [['energy'], ['fertilizer'], ...each('grass', KEYS), ...each('el', Object.keys(ELEMENTS))]
const LIGHT = [...each('seeds', KEYS), ...each('drops', Object.keys(DROPS))] // (these take no room in a hold)
export const GOODS = [...BULK, ...LIGHT] // all there is, as [kind, key]
const SIZE = { grass: 1, el: 1, fertilizer: 1, energy: 1 / R.shipEnergy, seeds: 0, drops: 0 }

export const empty = () => ({ energy: 0, fertilizer: 0, grass: {}, el: {}, seeds: {}, drops: {} })
export const amount = (o, kind, key) => (key === undefined ? o[kind] : o[kind][key]) ?? 0
export function put(o, kind, key, n) { if (key === undefined) o[kind] += n; else o[kind][key] = (o[kind][key] ?? 0) + n }
export const items = (o) => GOODS.map(([kind, key]) => [kind, key, amount(o, kind, key)]).filter(([, , n]) => n > 0)
export const size = (load) => BULK.reduce((t, [kind, key]) => t + amount(load, kind, key) * SIZE[kind], 0) // the room it takes
// takes as much out of a stock as there is room for, and what takes none; null: there is nothing in it
export function grab(o, room) {
  const load = empty(), all = items(o)
  for (const [kind, key, n] of all) {
    const take = SIZE[kind] ? Math.min(n, room / SIZE[kind]) : n
    room -= take * SIZE[kind]
    put(o, kind, key, -take)
    put(load, kind, key, take)
  }
  return all.length ? load : null
}

// where a planet keeps a load, going by what takes up most of it: energy in the fuel silos and seed in the seedbank, if there are any, and all else in the store.
// (Your ship has one hold for everything)
export function source(o, load) {
  const [kind] = items(load).sort((a, b) => b[2] * SIZE[b[0]] - a[2] * SIZE[a[0]])[0] ?? []
  return kind === 'energy' && o.built.silo ? 'silo' : kind === 'seeds' && o.built.seedbank ? 'seedbank' : 'store'
}

export const landed = (S, p) => S.at === p && !S.travel // whether your ship is there
export const mine = (S) => (S.travel ? S.at + ((S.travel.from - S.at) * S.travel.left) / S.travel.time : S.at) // where it is along the row of planets, also between two
export const place = (S, end) => (end === SHIP ? S : S.planets[end])
export const spot = (S, end) => (end === SHIP ? S.at : end) // the planet it is at, or for your ship in flight will be
export const capacity = (S, P) => R.store + P.built.silo * R.silo * (1 + R.siloUp * S.research.siloroom) // the energy a planet can store
// how much a planet has room for of each thing of a kind: a heap without a store or a seedbank, and with one twice as much with every upgrade, until there is
// no limit
const roomy = (S, id) => (S.research[id] < RESEARCH[id].max ? 2 ** S.research[id] : Infinity)
export const limit = (S, P, kind) => (kind === 'energy' ? capacity(S, P) : kind === 'drops' ? Infinity
  : kind === 'seeds' ? (P.built.seedbank ? R.seedroom * roomy(S, 'seedroom') : R.seedheap) : P.built.store ? R.room * roomy(S, 'storeroom') : R.heap)
// whether there is room for what an extractor or a composter makes of a grass, or for some of it
export const space = (S, o, machine, key) => o === S || machine === 'furnace' || (machine === 'composter' ? o.fertilizer < limit(S, o, 'fertilizer') : Object.keys(SPECIES[key].el).some((e) => o.el[e] < limit(S, o, 'el')))
export const fuelOf = (S, key) => SPECIES[key].fuel * S.tune.fuel * (1 + R.heatUp * S.research.furnaceheat) // the energy in a grass, before biofuel
const docks = (S, end) => (end === SHIP ? R.berths : S.planets[end]?.built.port ?? 0)
export const free = (S, end) => docks(S, end) - S.ships.reduce((n, s) => n + (s.dock === end), 0) // (one that a ship is on its way to is taken)

// ---- the utility bots, as far as ships depend on them (crew.js has what they do) ---------------------------------------------
export const botSpeed = (S) => R.bot * (1 + R.botUp * S.research.botspeed)
export const botUse = (S) => R.botUse * (1 - R.botSave * S.research.botuse) * S.tune.bots // energy/s that any bot takes from its battery while it is out of its pod
export const haul = (S) => R.haul * (1 + R.haulUp * S.research.utilityload) // the room there is on one
export const way = (S) => (R.haulTime * R.bot) / botSpeed(S) / 2 // seconds it drives from one place to another: its pod, the store, a machine, a ship
export const hands = (S, kind) => R.hand / (1 + R.handUp * S.research.shipstop) / (1 + own(S.research, kind, 'hands')) // seconds it takes to hand over what it carries at a ship
export const pump = (S) => R.pump * (1 + R.handUp * S.research.shipstop) * (1 + R.pumpUp * S.research.portpump) // energy/s it refuels one with
const lap = (S, kind) => 2 * way(S) + hands(S, kind)
export const serving = (S, end) => place(S, end).bots.utility.reduce((n, b) => n + (b.auto || b.to === 'ships'), 0) // how many load and unload ships there
export const helpers = (S, s) => (s.up ? [] : place(S, s.dock).bots.utility.filter((b) => b.x < 2 && b.job?.to === 'ships' && S.ships[b.job.i] === s)) // those busy with a ship, also while they fetch something for it

// what ships leave where it is: on a planet what its own bots and machines use up, and on your ship a little of most things.
// told: you have said to take just this. Then they take more of the energy there is
const plenty = (o) => KEYS.reduce((a, b) => ((o[b] ?? 0) > (o[a] ?? 0) ? b : a)) // the grass there is most of
export function keeps(S, end, kind, key, told = false) {
  if (end === SHIP) return kind === 'energy' && !told ? Math.max(R.keep.energy, S.energy / 2) : R.keep[kind] ?? 0
  const P = S.planets[end], sows = P.bots.sower.length > 0
  if (kind === 'energy') return (told ? R.low : R.spare) * capacity(S, P)
  const most = kind === 'grass' && plenty(P.grass) === key
  const used = kind === 'grass' ? P.bots.utility.some((b) => (b.auto || b.to !== 'ships') && (!b.auto && b.grass !== 'any' ? b.grass === key : most))
    : kind === 'el' ? key === 'C' && S.research.biofuel && P.built.furnace
    : kind === 'fertilizer' ? sows && P.feeding
    : kind === 'seeds' && sows && (!P.crop || key === P.crop || key === 'wild') // (without a crop they sow what grew there, whatever that was)
  return used ? R.reserve[kind] : 0
}
// what there is to take in t seconds, at the pace at which it is made or used up now
const spare = (S, end, kind, key, t = 0, told = false) => Math.max(0, amount(place(S, end), kind, key) + (end === SHIP || !t ? 0 : amount(S.planets[end].made, kind, key) * t) - keeps(S, end, kind, key, told))

// ---- flying ------------------------------------------------------------------------------------------------------------------
// what the upgrades that only this kind has come to by now
const own = (r, kind, what) => { const [id, each] = SHIPS[kind]?.own[what] ?? []; return id ? each * r[id] : 0 }
// what a kind of conveyor ship can do by now: the grass it holds, the seconds and the energy from one planet to the next, how many planets it
// flies on one tank and the energy in that, how many bots can work on it, the energy it gathers from one planet to the next, and the seconds it waits
// for a full hold
export function specs({ research: r, tune }, kind) {
  const k = SHIPS[kind], hop = (R.shipHop * k.hop) / (1 + R.shipHopUp * r.shipspeed) / (1 + own(r, kind, 'speed')), far = R.shipTank + k.far + R.shipTankUp * r.shiptank
  const fuel = R.shipFuel * k.fuel * (1 - R.shipFuelUp * r.shipfuel) * (1 - own(r, kind, 'fuel')) * tune.ship
  const hold = Math.round(R.ship * k.hold * (1 + R.shipUp * r.shiphold) * (1 + own(r, kind, 'hold')))
  return { hold, hop, fuel, far, tank: fuel && fuel * far, crew: k.crew + own(r, kind, 'crew'), sun: own(r, kind, 'sun'), wait: R.shipWait * hop }
}

// the planets with a port where a ship can stop on its way from x to planet p, as far as one tank takes it, the furthest last
const ahead = (S, x, p, far) => S.planets.flatMap((P, c) => (P?.built.port && (c - x) * Math.sign(p - x) > 1e-6 && Math.abs(c - x) < Math.min(far + 1e-6, Math.abs(p - x) - 1e-6) ? [c] : [])).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))
// how often it has to stop and refuel on the way (Infinity: it does not get there)
function stops(S, x, p, far) {
  for (let n = 0; ; n++) {
    if (Math.abs(p - x) <= far + 1e-6) return n
    x = ahead(S, x, p, far).at(-1)
    if (x === undefined) return Infinity
  }
}
// where ship s docks next on its way to an end: there, or as far as its tank takes it, rather where a port is free and the planet not short of
// energy itself. null: it does not get there
export function leg(S, s, end) {
  const { far } = specs(S, s.kind), p = spot(S, end)
  if (Math.abs(p - s.x) <= far + 1e-6) return end
  const good = (c) => 2 * (free(S, c) > 0) + (S.planets[c].energy >= R.low * capacity(S, S.planets[c]))
  return ahead(S, s.x, p, far).filter((c) => stops(S, c, p, far) < Infinity).reduce((a, b) => (a === null || good(b) >= good(a) ? b : a), null)
}

export const trip = (s) => (s.auto ? s.job : s.plan.mode === 'off' ? null : s.plan) // the one it is on, or makes next
export const goal = (s) => (s.hold ? s.hold.to : trip(s)?.from ?? null) // the end it is going to

// with grass burners, the energy in the grass on board. It is as good as biofuel
export const embers = (S, s) => (S.research.shipburn && s.hold ? KEYS.reduce((t, k) => t + (s.hold.grass[k] ?? 0) * fuelOf(S, k), 0) * R.biofuel : 0)
const need = (S, s, next) => Math.max(0, Math.abs(spot(S, next) - s.x) * specs(S, s.kind).fuel - embers(S, s)) // the energy in its tank that a flight takes
// what a docked ship wants in its tank: enough for its next flight, if that is known, or else all that fits
export function tankful(S, s) {
  const { tank } = specs(S, s.kind), t = trip(s), ends = s.hold ? [s.hold.to, t?.from, t?.to] : [t?.from, t?.to]
  const end = ends.find((end) => end !== undefined && end !== s.dock), next = end === undefined ? null : leg(S, s, end)
  return next === null ? tank : Math.min(tank, need(S, s, next))
}
// where a docked ship can leave for right now, as soon as a dock is free there; null: it is not ready, or has nowhere to go
export function wish(S, s) {
  const end = s.loading ? null : goal(s)
  if (end === null || end === s.dock || helpers(S, s).some((b) => b.job.task !== 'fuel')) return null
  const next = leg(S, s, end)
  return next === null || s.fuel < need(S, s, next) - 1e-6 ? null : next
}

// about how many seconds a flight takes one of a kind from x to planet p, with the stops on the way
function flight(S, kind, x, p) {
  const { hop, far, tank } = specs(S, kind), n = stops(S, x, p, far)
  return Math.abs(p - x) * hop + (n ? n * (tank / pump(S)) : 0)
}
// and the time it is docked at an end, to load or unload so much there and refuel for a flight over d planets
function stay(S, kind, end, room, d) {
  const { crew, fuel, tank } = specs(S, kind), n = serving(S, end), fuelling = Math.min(tank, d * fuel) / pump(S)
  if (!n) return end === SHIP ? R.byHand : Infinity
  return Math.max(fuelling, fuelling / n + (room / haul(S)) * Math.max(lap(S, kind) / n, (lap(S, kind) - way(S)) / crew)) // (one refuels it while the others load)
}
const between = (S, from, to) => Math.abs(spot(S, from) - spot(S, to))
const round = (S, s, from, to, room = specs(S, s.kind).hold) => 2 * flight(S, s.kind, spot(S, from), spot(S, to)) + stay(S, s.kind, from, room, between(S, from, to)) + stay(S, s.kind, to, room, between(S, from, to)) // there and back, with the loading and the unloading
const cost = (S, s, from, to) => 2 * between(S, from, to) * specs(S, s.kind).fuel // the energy that takes
// until ship s has docked at an end, with nothing to do before
function away(S, s, end) {
  if (s.dock === end && !s.up) return 0
  const d = Math.abs(spot(S, end) - s.x), { fuel, tank } = specs(S, s.kind)
  return flight(S, s.kind, s.x, spot(S, end)) + (s.up ? 0 : Math.max(0, Math.min(tank, d * fuel) - s.fuel) / pump(S))
}
// until ship o is at planet p with its load
const eta = (S, o, p) => (o.hold && !o.loading ? away(S, o, p) : away(S, o, (o.hold ?? o.job).from) + round(S, o, (o.hold ?? o.job).from, p) / 2)

// how long ship s waits for a berth at your ship, if it is ready to leave for that in t seconds: each of the others on their way there takes one up
// while it flies there and as long as it is docked. Where only you unload them that can be for ever, so no more than a few set out
function queue(S, s, t) {
  const others = S.ships.filter((o) => o !== s && (o.hold ?? (o.auto ? o.job : null))?.to === SHIP)
  if (!serving(S, SHIP) && others.length >= 2 * R.berths) return Infinity
  return Math.max(0, others.reduce((n, o) => {
    const d = between(S, (o.hold ?? o.job).from, SHIP), { hop, far, hold } = specs(S, o.kind)
    return n + Math.min(far, d) * hop + stay(S, o.kind, SHIP, hold, d)
  }, 0) / R.berths - t)
}

// ---- what is worth a trip ----------------------------------------------------------------------------------------------------
// the energy that one of these is worth
const worth = (S, kind, key) => (kind === 'grass' ? fuelOf(S, key) * (S.research.biofuel ? R.biofuel : 1) : kind === 'energy' ? 1 : R.worth[kind])
// whether a load that takes this much room and is worth this much energy is worth the trip: a few times the fuel, or a full hold and no
// loss. Where you have sent a ship yourself, a full hold always is
function pays(S, s, from, to, room, energy) {
  const { hold } = specs(S, s.kind), full = room > hold - 1e-6, fuel = cost(S, s, from, to)
  return s.auto ? room >= Math.min(R.shipLeast, hold) && energy >= fuel * (full ? 1 : R.shipWorth) : full || (energy > 0 && energy >= fuel * R.shipWorth)
}

// what there is to bring you, the best first: [kind, key, what one counts for, the energy it is worth]. What is wanted counts for R.wanted
// more: with an element that and the grass that has most of it, and the others by how much they have. (What there is too little of to
// fly for comes along, but the others are not measured by it.) What is wanted may cost more energy than it is worth
const homes = (S) => S.planets.flatMap((P, p) => (P?.built.port && serving(S, p) && p !== S.at ? [p] : [])) // where from: where you are, you choose what to load
export function ranked(S, s) {
  const { want } = S, from = homes(S).map((p) => [p, round(S, s, p, SHIP)]).filter(([, t]) => t < Infinity)
  const some = ([p, t], kind, key) => spare(S, p, kind, key, t) // a round trip from now
  const has = (kind, key) => (ELEMENTS[want] ? (kind === 'el' ? +(key === want) : kind === 'grass' ? SPECIES[key].el[want] ?? 0 : 0) : +(want === kind || (kind === 'grass' && want === key)))
  const there = BULK.filter(([kind, key]) => from.some((f) => some(f, kind, key) > 0))
  const full = Math.max(0, ...there.filter(([kind, key]) => has(kind, key) && from.some((f) => { const n = some(f, kind, key); return pays(S, s, f[0], SHIP, n * SIZE[kind], n * worth(S, kind, key)) })).map(([kind, key]) => has(kind, key))) || 1
  const list = there.map(([kind, key]) => {
    const more = 1 + (R.wanted * has(kind, key)) / full, energy = worth(S, kind, key)
    const counts = want === 'any' ? energy : want !== 'energy' ? R.counts[kind] * more : kind === 'grass' || kind === 'energy' ? energy : 0.01
    return [kind, key, counts, energy * (want === 'any' || want === 'energy' ? 1 : more)]
  })
  return list.sort((a, b) => b[2] / SIZE[b[0]] - a[2] / SIZE[a[0]] || b[3] / SIZE[b[0]] - a[3] / SIZE[a[0]]) // (of two alike, the one with more energy)
}
const finds = (o) => Object.values(o.drops).reduce((a, b) => a + b, 0)
// the load for you that ship s can have on planet p in t seconds, once others have taken what they have room for: the room it takes, what
// it counts for, and its worth
function bring(S, s, p, taken, t, list) {
  const { hold } = specs(S, s.kind), load = empty(), some = taken ? 0 : finds(S.planets[p])
  let before = taken, room = 0, value = 0, energy = 0
  for (const [kind, key, v, e] of list) {
    const has = spare(S, p, kind, key, t) * SIZE[kind], take = Math.min(hold - room, Math.max(0, has - before))
    before = Math.max(0, before - has)
    if (!(take > 0)) continue
    const n = take / SIZE[kind]
    room += take
    value += n * v
    energy += n * e
    put(load, kind, key, n)
  }
  return { load, room, value, ok: pays(S, s, p, SHIP, Math.min(hold, room + 100 * some), energy + R.worth.drops * some) } // (a few finds are worth a trip too)
}

// what others than ship s are bringing to planet p. t: only what is there by then
function coming(S, s, p, kind, key, t = Infinity) {
  return S.ships.reduce((n, o) => {
    const load = o === s ? null : o.auto && o.job?.to === p && (!o.hold || o.loading) ? o.job.load : o.hold?.to === p ? o.hold : null
    const some = load ? amount(load, kind, key) : 0
    return some && (t === Infinity || eta(S, o, p) <= t) ? n + some : n
  }, 0)
}
// what planet p runs short of by the time ship s could be there, t seconds from now: [kind, key, how much, how badly]. That takes in what
// others bring, but where they come too late for it, enough to last until then
export function needs(S, p, t = 0, s = null) {
  const P = S.planets[p], list = []
  if (!P?.built.port) return list
  const short = (kind, key, least, most) => {
    const own = Math.max(0, amount(P, kind, key) + amount(P.made, kind, key) * t), n = own < least ? own + coming(S, s, p, kind, key, t) : own
    if (n < least) list.push([kind, key, Math.max(least - n, most - own - coming(S, s, p, kind, key)), 2 - n / least])
  }
  short('energy', undefined, R.low * capacity(S, P), capacity(S, P))
  if (P.built.furnace && S.research.biofuel) short('el', 'C', R.reserve.el / 4, R.reserve.el)
  if (P.bots.sower.length && P.crop && P.built.seedbank) short('seeds', P.crop, R.reserve.seeds / 10, R.reserve.seeds)
  if (P.bots.sower.length && P.feeding && S.research.botfeed) short('fertilizer', undefined, R.reserve.fertilizer / 4, Math.min(2 * R.reserve.fertilizer, limit(S, P, 'fertilizer')))
  return list
}
const URGENT = { energy: 1, fertilizer: 2, el: 2, seeds: 0.2 } // what one of each counts for, where it is needed
// what planet `to` is short of, and how much of it ship s is to bring: from your ship only enough energy to get it going again
const errands = (S, s, from, to, t) => needs(S, to, t, s).map(([kind, key, short, badly]) => {
  const all = capacity(S, S.planets[to])
  return [kind, key, from === SHIP && kind === 'energy' ? short - all + Math.max(R.store, R.spare * all) : short, badly]
})
// the load of that which ship s could take there from another place, where it is in t seconds
function supply(S, s, from, to, t) {
  const { hold } = specs(S, s.kind), load = empty(), room = (kind) => (SIZE[kind] ? (hold - size(load)) / SIZE[kind] : Infinity)
  let value = 0, energy = 0
  for (const [kind, key, short, badly] of errands(S, s, from, to, t + round(S, s, from, to, 0) / 2)) {
    const others = S.ships.reduce((n, o) => n + (o !== s && o.auto && !o.hold && o.job?.from === from && o.job.to !== SHIP ? amount(o.job.load, kind, key) : 0), 0)
    const take = Math.min(short, spare(S, from, kind, key, t) - others, room(kind))
    if (!(take >= 1)) continue
    value += take * URGENT[kind] * badly
    energy += take * worth(S, kind, key)
    put(load, kind, key, take)
  }
  return { load, value, ok: energy > 0 && energy >= cost(S, s, from, to) }
}

// the trip that empty ship s does best to make next: { from, to, load }, the load being what it can expect, or null where none is worth it.
// What a planet runs short of comes before anything you want, from wherever it can be spared. It only goes where there are bots to load it, and a
// port is free or taken by a ship that has nothing to do
// known: what there is to bring you, for each kind of ship that has looked just now
export function best(S, s, known = {}) {
  const { hold } = specs(S, s.kind), ports = S.planets.flatMap((P, p) => (P?.built.port && serving(S, p) ? [p] : []))
  const open = (end) => end === s.dock || free(S, end) > 0 || S.ships.some((o) => o.dock === end && !o.up && o.auto && !o.hold && !o.job)
  let job = null, most = 0
  const take = (from, to, load, rate) => {
    if (s.job?.from === from && s.job.to === to) rate *= 1.05 // (of two alike it keeps to its own)
    if (rate > most) { most = rate; job = { from, to, load } }
  }
  const from = (S.travel || !serving(S, SHIP) ? ports : [SHIP, ...ports]).filter(open).map((end) => [end, away(S, s, end)]).filter(([, t]) => t < Infinity)
  for (const to of ports) {
    if (!needs(S, to, Math.max(0, ...from.map(([end, t]) => t + round(S, s, end, to) / 2).filter((t) => t < Infinity)), s).length) continue
    for (const [end, t] of from) {
      const time = t + round(S, s, end, to) / 2
      if (end === to || (end === SHIP && to === S.at) || time === Infinity) continue
      const l = supply(S, s, end, to, t)
      if (l.ok) take(end, to, l.load, l.value / time / (end === SHIP ? 2 : 1)) // (rather from another planet than from you)
    }
  }
  if (job) return job
  const list = (known[s.kind] ??= ranked(S, s))
  for (const p of homes(S)) {
    const t = away(S, s, p)
    if (t === Infinity || !open(p)) continue
    const others = S.ships.reduce((n, o) => n + (o !== s && o.auto && (!o.hold || o.loading) && o.job?.from === p && o.job.to === SHIP ? specs(S, o.kind).hold - (o.hold ? size(o.hold) : 0) : 0), 0)
    const l = bring(S, s, p, others, t, list), there = round(S, s, p, SHIP, l.room), wait = queue(S, s, t + there / 4), time = t + there - flight(S, s.kind, p, S.at) + wait
    if (l.ok && wait < there && time < Infinity) take(p, SHIP, l.load, Math.max(1e-6, ((S.want === 'any' || S.want === 'energy' ? l.value - cost(S, s, p, SHIP) : l.value) / time) * Math.min(1, ((l.room / hold) * there) / time))) // (1: as much as a ship can bring in that time)
  }
  return job
}

// ---- loading -----------------------------------------------------------------------------------------------------------------
// what ship s is to have on board for the trip it is being loaded for, the best first: [kind, key, how much of it at most]
function list(S, s) {
  const { from, to, what } = s.hold, light = LIGHT.map(([kind, key]) => [kind, key, Infinity])
  if (s.auto && to !== SHIP) return errands(S, s, from, to, round(S, s, from, to, 0) / 2)
  if (s.auto) return [...ranked(S, s).map(([kind, key]) => [kind, key, Infinity]), ...light] // (seed and finds are light, and come along to you)
  // on a trip that you have set it takes what you say, but no more than there is room for on a planet, and seed only for its bots
  const P = to === SHIP ? null : S.planets[to]
  const most = (kind, key) => {
    if (!P) return Infinity
    if (kind === 'drops' || (kind === 'seeds' && P.crop && key !== P.crop && key !== 'wild')) return 0
    return Math.min(limit(S, P, kind), kind === 'seeds' ? R.reserve.seeds : Infinity) - amount(P, kind, key) - coming(S, s, to, kind, key)
  }
  const o = place(S, from), all = GOODS.filter(([kind, key]) => what === 'any' || what === kind || (what === key && (kind === 'grass' || kind === 'el'))).map(([kind, key]) => [kind, key, most(kind, key)])
  all.sort(what === 'any' ? (a, b) => worth(S, b[0], b[1]) / (SIZE[b[0]] || 1) - worth(S, a[0], a[1]) / (SIZE[a[0]] || 1) : (a, b) => amount(o, b[0], b[1]) - amount(o, a[0], a[1]))
  return !P && what !== 'any' && what !== 'seeds' ? [...all, ...light] : all
}
const lists = new WeakMap() // (for each hold: worked out once a second)
function wanted(S, s) {
  const t = Math.floor(S.t), was = lists.get(s.hold)
  if (was?.t === t) return was.all
  const all = list(S, s)
  lists.set(s.hold, { t, all })
  return all
}
// what is on board, with what bots are on their way there with
export function aboard(S, s) {
  const all = empty()
  for (const load of [s.hold, ...helpers(S, s).map((b) => (b.job.task === 'load' ? b.load : null))]) if (load) for (const [kind, key, n] of items(load)) put(all, kind, key, n)
  return all
}
// what there is to bring to a ship that is being loaded now, up to so much room. last: with that it has all that it is to take
export function cargo(S, s, most = Infinity) {
  const { from, what } = s.hold, has = aboard(S, s), load = empty(), told = !s.auto && what !== 'any'
  let left = Math.max(0, specs(S, s.kind).hold - size(has)), room = Math.min(most, left), last = true
  for (const [kind, key, top] of wanted(S, s)) {
    const more = top - amount(has, kind, key), n = Math.min(spare(S, from, kind, key, 0, told), more, SIZE[kind] ? room / SIZE[kind] : Infinity), take = SIZE[kind] ? n : Math.floor(n)
    if (more - take > 1e-6) last = false
    if (!(take > 1e-6)) continue
    room -= take * SIZE[kind]
    left -= take * SIZE[kind]
    put(load, kind, key, take)
  }
  return { load, last: last || left < 1e-6 }
}
// whether it has all that it is to take (full), or enough to leave with after a while (ok)
export function laden(S, s) {
  const { from, to } = s.hold, has = aboard(S, s), all = items(has), { hold } = specs(S, s.kind), room = size(has), P = to === SHIP ? null : S.planets[to]
  const energy = all.reduce((t, [kind, key, n]) => t + n * worth(S, kind, key), 0)
  return {
    some: all.length > 0,
    full: room > hold - 1e-6 || (all.length > 0 && (wanted(S, s).every(([kind, key, top]) => amount(has, kind, key) >= top - 1e-6) || (!s.auto && !!P && has.energy >= (1 - R.spare) * capacity(S, P)))), // (or as much energy as half of what the planet can store)
    ok: s.auto && P ? energy > 0 && energy >= cost(S, s, from, to) : !s.auto && s.plan.mode === 'once' ? all.length > 0 : pays(S, s, from, to, Math.min(hold, room + 100 * finds(has)), energy),
  }
}
// what it is doing: 'fly', 'unload', 'load', 'wait' for more to take along, 'fuel', 'dock': waits for a free one where it is going, 'lost': it does not
// get there, or 'idle'
export function doing(S, s) {
  if (s.up) return 'fly'
  if (helpers(S, s).some((b) => b.job.task === 'load')) return 'load'
  if (s.loading) return size(cargo(S, s).load) >= haul(S) ? 'load' : 'wait'
  const end = goal(s)
  if (end === null) return 'idle'
  if (end === s.dock) return s.hold ? 'unload' : 'load' // (its next trip begins here)
  const next = leg(S, s, end)
  return next === null ? 'lost' : s.fuel < need(S, s, next) - 1e-6 ? 'fuel' : 'dock'
}
