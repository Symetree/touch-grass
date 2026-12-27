// How conveyor ships get from one place to another and what they take along, and for those on auto the trip an empty one makes next.
//
// A trip goes from one end to another. An end is a planet, by its number, or your ship (SHIP), wherever that is by then. On a planet
// they need a docking port. A load has the fields that every stock has: { energy, fertilizer, grass: {}, el: {}, seeds: {}, drops: {} }.
//
// Nothing that waits on a planet is lost. So the fleet brings most when each ship goes to where its next load counts most for the
// time it takes, and makes good use of that time: room that is flown empty is gone, while a small load only grows until it is fetched.
import { GRID, RULES as R, SHIPS, SPECIES, KEYS, ELEMENTS, DROPS } from './data.js'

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

export const place = (S, end) => (end === SHIP ? S : S.planets[end])
export const spot = (S, end) => (end === SHIP ? S.at : end) // the planet it is at
export const landed = (S, p) => S.at === p && !S.travel // whether your ship is there
export const capacity = (S, P) => R.store + P.built.silo * R.silo * (1 + R.siloUp * S.research.siloroom) // the energy a planet can store
export const berths = (S, p) => (S.planets[p]?.built.port ?? 0) + (landed(S, p) ? R.berths : 0)
export const usable = (S, end) => end === SHIP || S.planets[end]?.built.port > 0 // whether ships can load and unload there

// what ships leave where it is: on a planet what its own bots and machines use up, and on your ship a little of most things.
// told: you have said to take just this. Then they take more of the energy there is
const plenty = (o) => KEYS.reduce((a, b) => ((o[b] ?? 0) > (o[a] ?? 0) ? b : a)) // the grass there is most of
export function keeps(S, end, kind, key, told = false) {
  if (end === SHIP) return kind === 'energy' && !told ? Math.max(R.keep.energy, S.energy / 2) : R.keep[kind] ?? 0
  const P = S.planets[end], sows = P.bots.sower.length > 0
  if (kind === 'energy') return (told ? R.low : R.spare) * capacity(S, P)
  const used = kind === 'grass' ? P.bots.utility.some((b) => b.grass === key || (b.grass === 'any' && key === plenty(P.grass)))
    : kind === 'el' ? key === 'C' && S.research.biofuel && P.built.furnace
    : kind === 'fertilizer' ? sows && P.feeding
    : kind === 'seeds' && sows && (key === P.crop || key === 'wild')
  return used ? R.reserve[kind] : 0
}
// what there is to take in t seconds, at the pace at which it is made or used up now
const spare = (S, end, kind, key, t = 0, told = false) => Math.max(0, amount(place(S, end), kind, key) + (end === SHIP || !t ? 0 : amount(S.planets[end].made, kind, key) * t) - keeps(S, end, kind, key, told))

// ---- flying ------------------------------------------------------------------------------------------------------------------
// what a kind of conveyor ship can do by now: the grass it holds, the seconds and the energy from one planet to the next, how many
// planets it flies on one tank, the seconds it takes up a port, and those it waits for a full hold
export function specs({ research: r, tune }, kind) {
  const k = SHIPS[kind]
  return {
    hold: Math.round(R.ship * k.hold * (1 + R.shipUp * r.shiphold)), hop: (R.shipHop * k.hop) / (1 + R.shipHopUp * r.shipspeed),
    fuel: R.shipFuel * k.fuel * (1 - R.shipFuelUp * r.shipfuel) * tune.ship, tank: R.shipTank + k.far + R.shipTankUp * r.shiptank,
    stop: R.shipStop * k.stop * (1 - R.shipStopUp * r.shipstop), wait: R.shipWait * k.stop,
  }
}

// the planet a ship lands on next on its way from x to planet p, with so much range left: p itself, or the furthest it gets to where it can
// refuel, rather on one that is not short of energy itself. Where it can on none, the furthest it gets to (there it waits for the sun)
const fuels = (S, p) => (!berths(S, p) ? 0 : (landed(S, p) && S.energy >= 1) || S.planets[p].energy >= R.low * capacity(S, S.planets[p]) ? 2 : 1)
export function leg(S, x, p, range) {
  const dir = Math.sign(p - x), far = range + 1e-6
  if (Math.abs(p - x) <= far) return p
  const next = dir > 0 ? Math.floor(x) + 1 : Math.ceil(x) - 1 // (one that has turned round in the air makes it back)
  let on = dir > 0 ? Math.max(next, Math.floor(x + far)) : Math.min(next, Math.ceil(x - far))
  for (let c = on; (c - x) * dir > 0; c -= dir) if (fuels(S, c) > fuels(S, on)) on = c
  return on
}
// seconds until ship s has landed on planet p: what is left of its stop, the flight, and the stops to refuel on the way
export function away(S, s, p) {
  const { hop, fuel, tank, stop } = specs(S, s.kind), there = (x) => Math.max(S.planets[x]?.built.port ? S.planets[x].energy : 0, landed(S, x) ? S.energy : 0)
  const refuel = (x, owed, has = berths(S, x) ? there(x) + (s.hold?.energy ?? 0) : 0) => (has >= 1 ? stop : 0) + Math.max(0, owed - has) / R.shipSun
  let { x } = s, range = s.up ? s.range : tank, owed = s.up ? s.owed : 0, t = s.up || x === p ? 0 : s.berth ? s.stop : s.owed ? refuel(x, s.owed) : 0
  while (x !== p) {
    const next = leg(S, x, p, range), d = Math.abs(next - x)
    t += d * hop
    owed += d * fuel
    x = next
    if (x === p) break
    if (owed) t += refuel(x, owed)
    owed = 0
    range = tank
  }
  return t
}
const between = (S, s, from, to) => away(S, { kind: s.kind, x: spot(S, from) }, spot(S, to)) // from one end to the other
const round = (S, s, from, to) => 2 * (between(S, s, from, to) + specs(S, s.kind).stop) // and back, with the loading and the unloading
const cost = (S, s, from, to) => 2 * Math.abs(spot(S, from) - spot(S, to)) * specs(S, s.kind).fuel // the energy that takes

// ---- what is worth a trip ----------------------------------------------------------------------------------------------------
// the energy that one of these is worth
const worth = (S, kind, key) => (kind === 'grass' ? SPECIES[key].fuel * S.tune.fuel * (S.research.biofuel ? R.biofuel : 1) : kind === 'energy' ? 1 : R.worth[kind])
// whether a load that takes this much room and is worth this much energy is worth the trip: a few times the fuel, or a full hold and no
// loss. Where you have sent a ship yourself, a full hold always is
function pays(S, s, from, to, room, energy) {
  const { hold } = specs(S, s.kind), full = room > hold - 1e-6, fuel = cost(S, s, from, to)
  return s.auto ? room >= Math.min(R.shipLeast, hold) && energy >= fuel * (full ? 1 : R.shipWorth) : full || (energy > 0 && energy >= fuel * R.shipWorth)
}

// what there is to bring you, the best first: [kind, key, what one counts for, the energy it is worth]. What is wanted counts for R.wanted
// more: with an element that and the grass that has most of it, and the others by how much they have. (What there is too little of to
// fly for comes along, but the others are not measured by it.) What is wanted may cost more energy than it is worth
const homes = (S) => S.planets.flatMap((P, p) => (P?.built.port && p !== S.at ? [p] : [])) // where from: where you are, you choose what to load
export function ranked(S, s) {
  const { want } = S, from = homes(S).map((p) => [p, round(S, s, p, SHIP)])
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
// the load for you that ship s can have on planet p in t seconds, once others have taken what they have room for: the room it takes, what
// it counts for, and its worth
function bring(S, s, p, taken, t, list) {
  const { hold } = specs(S, s.kind), load = empty(), finds = taken ? 0 : Object.values(S.planets[p].drops).reduce((a, b) => a + b, 0)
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
  return { load, room, value, energy, ok: pays(S, s, p, SHIP, Math.min(hold, room + 10 * finds), energy + R.worth.drops * finds) } // (a few finds are worth a trip too)
}
// seed and finds are light, and come along to you
function along(S, p, load) {
  for (const [kind, key] of LIGHT) { const n = Math.floor(spare(S, p, kind, key)); if (n > 0) put(load, kind, key, n) }
  return load
}

// what others than ship s are bringing to planet p. t: only what is there by then
function coming(S, s, p, kind, key, t = Infinity) {
  let n = 0
  for (const o of S.ships) {
    const load = o === s ? null : o.hold ? (o.hold.to === p ? o.hold : null) : o.auto && o.job?.to === p ? o.job.load : null
    const some = load ? amount(load, kind, key) : 0
    if (some && (t === Infinity || (o.hold ? away(S, o, p) : away(S, o, spot(S, o.job.from)) + round(S, o, o.job.from, p) / 2) <= t)) n += some
  }
  return n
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
  if (P.bots.sower.length && P.feeding && S.research.botfeed) short('fertilizer', undefined, R.reserve.fertilizer / 4, 2 * R.reserve.fertilizer)
  return list
}
const URGENT = { energy: 1, fertilizer: 2, el: 2, seeds: 0.2 } // what one of each counts for, where it is needed
// the load of what planet `to` is short of that ship s could take there from another place, where it is in t seconds
function supply(S, s, from, to, t) {
  const { hold } = specs(S, s.kind), load = empty(), room = (kind) => (SIZE[kind] ? (hold - size(load)) / SIZE[kind] : Infinity)
  let value = 0, energy = 0
  for (const [kind, key, short, badly] of needs(S, to, t + round(S, s, from, to) / 2, s)) {
    const all = capacity(S, S.planets[to]), most = from === SHIP && kind === 'energy' ? short - all + Math.max(R.store, R.spare * all) : short // (you only get it going again)
    const others = S.ships.reduce((n, o) => n + (o !== s && o.auto && !o.hold && o.job?.from === from && o.job.to !== SHIP ? amount(o.job.load, kind, key) : 0), 0)
    const take = Math.min(most, spare(S, from, kind, key, t) - others, room(kind))
    if (!(take >= 1)) continue
    value += take * URGENT[kind] * badly
    energy += take * worth(S, kind, key)
    put(load, kind, key, take)
  }
  return { load, value, energy, ok: energy > 0 && energy >= cost(S, s, from, to) }
}

// the trip that empty ship s does best to make next: { from, to, load }, the load being what it can expect, or null where none is worth it.
// What a planet runs short of comes before anything you want, from wherever it can be spared. urgent: only that
export function best(S, s, urgent = false) {
  const { hold, stop } = specs(S, s.kind), ports = S.planets.flatMap((P, p) => (P?.built.port ? [p] : []))
  let job = null, most = 0
  const take = (from, to, load, rate) => {
    if (s.job?.from === from && s.job.to === to) rate *= 1.05 // (of two alike it keeps to its own)
    if (rate > most) { most = rate; job = { from, to, load } }
  }
  const from = (S.travel ? ports : [SHIP, ...ports]).map((end) => [end, away(S, s, spot(S, end))])
  for (const to of ports) {
    if (!needs(S, to, Math.max(...from.map(([end, t]) => t + round(S, s, end, to) / 2)), s).length) continue
    for (const [end, t] of from) {
      if (end === to || (end === SHIP && to === S.at)) continue
      const l = supply(S, s, end, to, t)
      if (l.ok) take(end, to, l.load, l.value / (t + round(S, s, end, to) / 2) / (end === SHIP ? 2 : 1)) // (rather from another planet than from you)
    }
  }
  if (job || urgent) return job
  const list = ranked(S, s)
  for (const p of homes(S)) {
    const t = away(S, s, p), time = t + round(S, s, p, SHIP) / 2 + stop
    const others = S.ships.reduce((n, o) => n + (o !== s && o.auto && !o.hold && o.job?.from === p && o.job.to === SHIP && away(S, o, p) <= t ? specs(S, o.kind).hold : 0), 0)
    const l = bring(S, s, p, others, t, list), use = Math.min(1, (l.room / hold) * (round(S, s, p, SHIP) / time)) // (1: as much as a ship can bring in that time)
    if (l.ok) take(p, SHIP, l.load, Math.max(1e-6, ((S.want === 'any' || S.want === 'energy' ? l.value - cost(S, s, p, SHIP) : l.value) / time) * use))
  }
  return job
}

// what ship s, where its trip begins, could take along right now. full: it need not wait for more; ok: with this it can leave after a while
export function ready(S, s, { from, to, what, mode }) {
  const { hold } = specs(S, s.kind)
  if (s.auto && to !== SHIP) { const l = supply(S, s, from, to, 0); return { ...l, full: l.ok } }
  if (s.auto) { const l = bring(S, s, from, 0, 0, ranked(S, s)); return { ...l, load: along(S, from, l.load), full: l.ok && l.room > hold - 1e-6 } }
  // on a trip that you have set it takes what you say, but no more than there is a use for on a planet: energy it can store, and seed for its bots
  const P = to === SHIP ? null : S.planets[to], load = empty()
  const most = (kind, key) => {
    if (!P || kind === 'grass' || kind === 'el' || kind === 'fertilizer') return Infinity
    if (kind === 'energy') return capacity(S, P) - P.energy - coming(S, s, to, kind)
    return kind === 'seeds' && (!P.crop || key === P.crop || key === 'wild') ? R.reserve.seeds - amount(P, kind, key) - coming(S, s, to, kind, key) : 0
  }
  const list = GOODS.filter(([kind, key]) => what === 'any' || what === kind || (what === key && (kind === 'grass' || kind === 'el')))
    .map(([kind, key]) => [kind, key, Math.min(spare(S, from, kind, key, 0, what !== 'any'), most(kind, key))]).filter(([, , n]) => n > 0)
    .sort(what === 'any' ? (a, b) => worth(S, b[0], b[1]) / (SIZE[b[0]] || 1) - worth(S, a[0], a[1]) / (SIZE[a[0]] || 1) : (a, b) => b[2] - a[2])
  let room = 0, energy = 0
  for (const [kind, key, n] of list) {
    const take = SIZE[kind] ? Math.min(n, (hold - room) / SIZE[kind]) : Math.floor(n)
    if (!(take > 0)) continue
    room += take * SIZE[kind]
    energy += take * worth(S, kind, key)
    put(load, kind, key, take)
  }
  const some = items(load).some(([, , n]) => n >= 1), full = room > hold - 1e-6 || (!!P && load.energy >= (1 - R.spare) * capacity(S, P)) // (or as much energy as half of what the planet can store)
  if (some && !P && what !== 'any' && what !== 'seeds') along(S, from, load)
  return { load, room, energy, full, ok: full || (some && (mode === 'once' || pays(S, s, from, to, room, energy))) }
}
