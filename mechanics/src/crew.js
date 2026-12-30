// The utility bots of a planet or of your ship: what each one does next, and its trips. A load is fetched where it is kept, at the store, the fuel silos or the
// seedbank, and brought to a machine or a conveyor ship, or the other way. From there it goes straight on to the next. It only drives into its pod when
// there is nothing for it to do, or little left in its battery (pods.js).
//
// One that finds its own work sees to what keeps the place going first: energy where that is low, then fertilizer for the field, then the conveyor
// ships that are docked there. After that it has the furnaces make some energy to spare, and keeps all machines busy alike, or first the kind that
// you favour (P.favour, or S.favour for your ship). While no machine is short of grass they top up the queues together, each with its share of what
// is used up meanwhile and at an easy pace, rather than that one brings it all at once and the others stand still.
import { RULES as R, KEYS, SPECIES } from './data.js'
import { SHIP, put, empty, items, size, grab, source, landed, capacity, limit, space, keeps, haul, way, hands, pump, botUse, helpers, specs, tankful, cargo } from './routes.js'
import { battery, tired, rest } from './pods.js'

export const MACHINES = ['furnace', 'extractor', 'composter']
const EASE = 1.2 // how much more than is used up they bring together at their ease, so that the queues do fill up
// auto: whether it finds its own work, or takes grass to the machine you say (to), or only works for conveyor ships ('ships')
// job: what it is on, { to: a machine, easy: whether it takes its time } or { to: 'ships', i: which ship, task: 'unload', 'load' or 'fuel' }; null: it goes to its pod, or is there
// at: where it was last: 'pod', 'store', 'silo', 'seedbank', a machine, or the number of a ship; null: only on its way to its pod
// x: how far it is: up to 0 on its way to where its load is, up to 1 on from there, up to 2 at work at a ship, and up to 3 on its way to the store with what it took there. Without a
//   job up to 1 on its way to its pod
// load: what it carries, or is to fetch
export const hand = (auto, to = 'furnace') => ({ auto, grass: 'any', to, x: 0, at: 'pod', job: null, load: null, ...battery() })

// queues: the machines' (sim.js); tell and draw: as in fleet.js
export function createCrew(S, { count, fits, insert, busy, speedOf }, tell, draw) {
  // seconds of work a machine has, with what is on its way there
  const due = (o, machine) => o.bots.utility.reduce((t, b) => (b.job?.to === machine && b.load ? t + size(b.load) / speedOf(machine, Object.keys(b.load.grass)[0], o) : t), busy(machine, o))
  const most = (o, keys = KEYS) => keys.reduce((a, b) => (o.grass[b] > o.grass[a] ? b : a))
  // the grass that does most in a machine, if there is enough of it to be worth the way: the most energy, the most of the element you want or of all that there
  // is room for, and the poorest for fertilizer
  function pick(o, machine) {
    const good = machine === 'extractor' ? (k) => Object.entries(SPECIES[k].el).reduce((t, [e, n]) => t + (o === S || o.el[e] < limit(S, o, 'el') ? n * (S.want === e ? 10 : 1) : 0), 0) : (k) => (machine === 'furnace' ? 1 : -1) * SPECIES[k].fuel
    const some = KEYS.filter((k) => o.grass[k] >= haul(S) / 2)
    return some.length ? some.reduce((a, b) => (good(b) > good(a) ? b : a)) : most(o)
  }
  // a load for a machine that has not much left to do, or with easy for one that has enough for now
  function tend(o, machine, key, easy = false) {
    const has = count(machine, o) ? due(o, machine) : Infinity, most = 2 * R.ahead
    if (has >= (easy ? most : R.ahead)) return null
    key ??= pick(o, machine)
    if (!(o.grass[key] >= 1 && fits(machine, key, o) && space(S, o, machine, key))) return null
    const time = easy ? (EASE * R.haulTime) / o.bots.utility.filter((b) => b.auto || b.to === machine).length : most - has // (the seconds of work it brings)
    return { job: { to: machine, easy }, load: { ...empty(), grass: { [key]: Math.min(o.grass[key], haul(S), Math.max(1, time * speedOf(machine, key, o))) } } }
  }
  // what there is to do for the conveyor ships docked here, the first to come first: one bot unloads or loads it, the next refuels it, and more help the
  // first. So one that is alone refuels it last, once its own cells have made what they can
  function serve(o, end) {
    for (const s of S.ships.filter((s) => !s.up && s.dock === end).sort((a, b) => a.since - b.since)) {
      const all = helpers(S, s), on = (task) => all.filter((b) => b.job.task === task && (task !== 'unload' || b.x < 1)).length, job = (task) => ({ to: 'ships', i: S.ships.indexOf(s), task })
      if (all.length >= specs(S, s.kind).crew) continue
      const more = tankful(S, s) - s.fuel, dry = !on('fuel') && more > 1 && spare(o, end) > pump(S), some = dry && all.length ? null : shift(s, end, on, job)
      if (some || dry) return some ?? { job: job('fuel'), load: { ...empty(), energy: Math.min(more, spare(o, end), haul(S) * R.shipEnergy) } }
    }
    return null
  }
  // the next load from or to a ship, if there is one that no other bot is on its way for
  function shift(s, end, on, job) {
    if (!s.loading) return s.hold?.to === end && items(s.hold).length && (!on('unload') || size(s.hold) > on('unload') * haul(S) + 1e-6) ? { job: job('unload') } : null
    const { load, last } = cargo(S, s, haul(S))
    return size(load) > haul(S) / 2 || ((last || s.wait >= specs(S, s.kind).wait) && items(load).length) ? { job: job('load'), load } : null
  }
  // the energy there is to refuel ships with
  const spare = (o, end) => (S.dev ? Infinity : Math.max(0, o.energy - keeps(S, end, 'energy', undefined, true)) + (landed(S, end) ? S.energy : 0))
  function find(o, end) {
    const P = end !== SHIP, all = P ? capacity(S, o) : Infinity, low = P ? R.low * all : R.keep.energy, enough = P ? R.spare * all : low
    const first = (o.energy < low && tend(o, 'furnace')) || (P && o.feeding && o.bots.sower.length && S.research.botfeed && o.fertilizer < R.reserve.fertilizer / 2 && tend(o, 'composter')) || serve(o, end)
    if (first || o.favour === 'save') return first
    const use = { furnace: o.energy < 0.95 * all, extractor: o.energy >= low, composter: o.fertilizer < R.plenty } // (or it would only wait, or there is plenty)
    const list = MACHINES.filter((m) => use[m] && count(m, o)).map((m) => [m, m === o.favour ? -2 : m === 'furnace' && o.energy < enough ? -1 : due(o, m)]).sort((a, b) => a[1] - b[1])
    for (const [m] of list) { const next = tend(o, m); if (next) return next }
    for (const [m] of list.sort((a, b) => due(o, a[0]) - due(o, b[0]))) { const next = tend(o, m, undefined, true); if (next) return next }
    return null
  }
  function next(o, end, b) {
    if (b.auto) return find(o, end)
    if (b.to === 'ships') return serve(o, end)
    const key = b.grass === 'any' ? most(o) : b.grass
    return tend(o, b.to, key) ?? tend(o, b.to, key, true)
  }

  // one of them goes on for t seconds. swap: moves something between the store and a conveyor ship
  function drive(o, end, b, t, swap) {
    const spent = (s) => { t -= s; b.charge = Math.max(0, b.charge - s * botUse(S)) }
    // on to the next whole number of x, which takes so many seconds from the one before. Returns whether it has got there
    const go = (to, time) => { const d = Math.min(to - b.x, t / time); b.x += d; spent(d * time); if (to - b.x > 1e-9) return false; b.x = to; return true }
    const done = (at) => Object.assign(b, { job: null, load: null, x: 0, at })
    const each = (f) => { for (const [kind, key, n] of items(b.load)) f(kind, key, n) }
    const back = () => (b.job.task === 'fuel' ? swap('fuel', undefined, -b.load.energy) : each(swap)) // (what it has with it goes into the store)
    while (t > 1e-9) {
      if (!b.job) {
        const some = tired(b, o.bots.utility) ? null : next(o, end, b)
        if (!some) {
          if (b.at === 'pod') return rest(b, t, (n) => draw('Bots', n, o))
          if (go(1, way(S))) done('pod')
          continue
        }
        const { job, load = null } = some, at = b.x ? null : b.at // (what it is to fetch is set aside for it)
        Object.assign(b, { job, load, at, x: !load ? +(at === job.i) : at === source(o, load) ? 0 : -1 })
        if (job.task === 'fuel') swap('fuel', undefined, load.energy)
        else if (load) each((kind, key, n) => (job.to === 'ships' ? swap(kind, key, -n) : put(o, kind, key, -n)))
      }
      const { to, i, task, easy } = b.job, s = S.ships[i], time = easy ? R.haulTime / 2 : way(S)
      if (to === 'ships' && b.x < 2 && (s.up || s.dock !== end)) { // it has left without waiting for more fuel
        if (b.load && b.x >= 0) b.x = 2
        else { if (b.load) back(); done(null) }
        continue
      }
      if (b.x < 0) { if (go(0, time)) b.at = source(o, b.load); continue }
      if (b.x < 1) { if (!go(1, time)) continue; b.at = i ?? to }
      if (to !== 'ships') { // it tips its load into the queue, or takes it back if there is no room for it after all
        each((kind, key, n) => { if (fits(to, key, o)) insert(to, key, n, o); else o.grass[key] += n })
        done(to)
      } else if (b.x < 2 && task === 'fuel') {
        const n = Math.min(t * pump(S), b.load.energy, Math.max(0, tankful(S, s) - s.fuel))
        s.fuel += n
        b.load.energy -= n
        spent(n / pump(S))
        if (b.load.energy < 1e-6) done(i)
        else if (s.fuel > tankful(S, s) - 1e-6) b.x = 2
      } else if (b.x < 2) {
        if (task === 'unload') b.load ??= s.hold && !s.loading ? grab(s.hold, haul(S)) : null
        if (!b.load) done(i) // (you were quicker)
        else if (go(2, hands(S, s.kind)) && task === 'load') { each((kind, key, n) => put(s.hold, kind, key, n)); done(i) }
      } else if (go(3, way(S))) { // back with what it took from a ship, or with what is left of the fuel
        const at = source(o, b.load)
        back()
        done(at)
      }
    }
  }

  // the utility bots at an end go on for t seconds. Returns what they brought from conveyor ships, less what they took to them
  return function work(end, o, t) {
    const moved = empty()
    const swap = (kind, key, n) => {
      const was = o.energy, got = kind === 'fuel' ? draw('Conveyor ships', n, o, keeps(S, end, 'energy', undefined, true)) : 1
      if (kind !== 'fuel') put(o, kind, key, n)
      if (kind === 'energy') tell(o, 'Energy shipped', n)
      if (kind === 'seeds' && o === S && n > 0) S.found[key] = true
      if (kind === 'fuel') moved.energy += o.energy - was; else put(moved, kind, key, n)
      return got
    }
    for (const b of o.bots.utility) drive(o, end, b, t, swap)
    return moved
  }
}
