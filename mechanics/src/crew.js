// The utility bots of a planet or of your ship: what each one does next, and its trips from the store to a machine or a conveyor ship and back.
//
// One that finds its own work sees to what keeps the place going first: energy where that is low, then fertilizer for the field, then the conveyor
// ships that are docked there. After that it has the furnaces make some energy to spare, and keeps all machines busy alike, or first the kind that
// you favour (P.favour, or S.favour for your ship).
import { RULES as R, KEYS, SPECIES } from './data.js'
import { SHIP, put, empty, items, size, grab, landed, capacity, limit, space, keeps, haul, way, hands, pump, helpers, specs, tankful, cargo } from './routes.js'

export const MACHINES = ['furnace', 'extractor', 'composter']
// auto: whether it finds its own work, or takes grass to the machine you say (to), or only works for conveyor ships ('ships')
// job: what it is on, { to: a machine } or { to: 'ships', i: which ship, task: 'unload', 'load' or 'fuel' }; null: it is at the store, and there is
//   nothing for it to do
// x: how far it is: on its way there up to 1, at work there up to 2, and on its way back up to 3; load: what it carries
export const hand = (auto, to = 'furnace') => ({ auto, grass: 'any', to, x: 0, job: null, load: null })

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
  // a load for a machine that has not much left to do
  function tend(o, machine, key) {
    if (!count(machine, o) || due(o, machine) >= R.ahead) return null
    key ??= pick(o, machine)
    return o.grass[key] >= 1 && fits(machine, key, o) && space(S, o, machine, key) ? { job: { to: machine }, load: { ...empty(), grass: { [key]: Math.min(o.grass[key], haul(S)) } } } : null
  }
  // what there is to do for the conveyor ships docked here, the first to come first: one bot unloads or loads it, the next refuels it, and more help the
  // first. So one that is alone refuels it last, once its own cells have made what they can
  function serve(o, end) {
    for (const s of S.ships.filter((s) => !s.up && s.dock === end).sort((a, b) => a.since - b.since)) {
      const all = helpers(S, s), on = (task) => all.filter((b) => b.job.task === task && (task !== 'unload' || b.x < 1)).length, job = (task) => ({ to: 'ships', i: S.ships.indexOf(s), task })
      if (all.length >= specs(S, s.kind).crew) continue
      const dry = !on('fuel') && s.fuel < tankful(S, s) - 1 && spare(o, end) > pump(S), some = dry && all.length ? null : shift(s, end, on, job)
      if (some || dry) return some ?? { job: job('fuel') }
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
    return null
  }
  const next = (o, end, b) => (b.auto ? find(o, end) : b.to === 'ships' ? serve(o, end) : tend(o, b.to, b.grass === 'any' ? most(o) : b.grass))

  // one of them goes on for t seconds. swap: moves something between the store and a conveyor ship
  function drive(o, end, b, t, swap) {
    const half = way(S), flow = pump(S)
    while (t > 1e-9) {
      if (!b.job) {
        const some = next(o, end, b)
        if (!some) return
        Object.assign(b, { job: some.job, load: some.load ?? null, x: 0 })
        for (const [kind, key, n] of some.load ? items(some.load) : []) if (some.job.to === 'ships') swap(kind, key, -n); else put(o, kind, key, -n)
      }
      const { to, i, task } = b.job, s = S.ships[i], at = b.x < 1 ? 1 : b.x < 2 ? 2 : 3, hold = hands(S, s?.kind)
      if (at === 2 && task === 'fuel') {
        const n = Math.min(t * flow, Math.max(0, tankful(S, s) - s.fuel)), got = n * swap('fuel', undefined, n)
        s.fuel += got
        t -= n / flow
        if (got < n - 1e-9 || s.fuel >= tankful(S, s) - 1e-6) b.x = 2
        continue
      }
      const d = Math.min(at - b.x, t / (at === 2 ? hold : half))
      t -= d * (at === 2 ? hold : half)
      b.x += d
      if (at - b.x > 1e-9) return
      b.x = at
      if (at === 1 && to !== 'ships') { // it tips its load into the queue, or takes it back if there is no room for it after all
        for (const [, key, n] of items(b.load)) if (fits(to, key, o)) insert(to, key, n, o); else o.grass[key] += n
        Object.assign(b, { load: null, x: 2 })
      } else if (at === 1 && task === 'unload') {
        b.load = s.hold && !s.loading && !s.up && s.dock === end ? grab(s.hold, haul(S)) : null
        if (!b.load) b.x = 2 // (you were quicker)
      } else if (at === 2 && task === 'load') {
        for (const [kind, key, n] of items(b.load)) put(s.hold, kind, key, n)
        b.load = null
      } else if (at === 3) {
        for (const [kind, key, n] of b.load ? items(b.load) : []) swap(kind, key, n)
        Object.assign(b, { x: 0, job: null, load: null })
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
