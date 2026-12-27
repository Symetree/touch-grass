// The conveyor ships: where each one is, and what it does there. routes.js has where they go and what they take; this flies them.
import { RULES as R, SPECIES } from './data.js'
import { SHIP, amount, put, items, place, spot, landed, usable, specs, leg, away, best, ready } from './routes.js'

// kind: see SHIPS in data.js; x: where it is along the row of planets; up: whether it is in the air, and range: how many planets further
//   its tank then takes it
// berth: where it is docked, 'port' or 'ship' (yours), what for (task: 'load', 'unload' or 'fuel'), and for how many seconds more (stop)
// since: when it landed, for who is first in line; wait: how long it has waited for a full hold
// owed: the energy it has burnt and not paid for yet, and paid: what it has paid where it is docked
// auto: whether it finds its own trips (job is the one it is on), or makes the one you have set: plan, over and over ('repeat'), 'once' or
//   not at all ('off')
// hold: what it carries, from and to where, and what you had told it to take
export const craft = (kind, x, auto) => ({
  kind, x, up: false, range: 0, berth: null, task: null, stop: 0, since: 0, wait: 0, owed: 0, paid: 0,
  auto, job: null, plan: { from: x, to: SHIP, what: 'any', mode: 'off' }, hold: null,
})
export const trip = (s) => (s.auto ? s.job : s.plan.mode === 'off' ? null : s.plan) // the one it is on, or makes next
export const goal = (s) => (s.hold ? s.hold.to : trip(s)?.from ?? null) // the end it is going to

// tell: writes energy down in the ledger of your ship or a planet
export function createFleet(S, tell) {
  const taken = (berth, p) => S.ships.reduce((n, s) => n + (s.berth === berth && s.x === p), 0)
  const free = (berth, p) => taken(berth, p) < (berth === 'ship' ? (landed(S, p) ? R.berths : 0) : S.planets[p]?.built.port ?? 0)

  function dock(s, berth, task) {
    Object.assign(s, { berth, task, stop: specs(S, s.kind).stop, wait: 0, paid: 0 })
    refuel(s)
  }
  // it pays for what it has burnt all at once, with energy from where it is docked, and if there is not enough with some that it carries. One
  // that brings energy takes it out of that first. With grass burners it burns some of the grass on board instead, the poorest first
  function refuel(s) {
    const pay = (n) => { s.owed -= n; s.paid += n; if (s.owed < 1e-9) s.owed = 0 }
    if (S.research.shipburn && s.hold) {
      const { grass } = s.hold
      for (const k of Object.keys(grass).filter((k) => SPECIES[k]).sort((a, b) => SPECIES[a].fuel - SPECIES[b].fuel)) {
        const each = SPECIES[k].fuel * S.tune.fuel * R.biofuel, n = Math.min(grass[k], s.owed / each) // (as good as biofuel)
        grass[k] -= n
        s.owed = s.owed - n * each < 1e-9 ? 0 : s.owed - n * each
      }
    }
    const at = s.berth === 'ship' ? S : S.planets[s.x]
    for (const o of s.task === 'unload' ? [s.hold, at] : [at, s.hold]) {
      const n = Math.min(s.owed, o?.energy ?? 0)
      if (!(n > 0)) continue
      o.energy -= n
      if (o === at) tell(at, 'Conveyor ships', -n)
      pay(n)
    }
  }
  function undock(s) {
    refuel(s)
    if (s.task === 'unload') after(s, deliver(s))
    Object.assign(s, { berth: null, task: null, stop: 0, since: S.t })
  }
  function deliver(s) {
    const { hold } = s, { to } = hold, o = place(S, to)
    for (const [kind, key, n] of items(hold)) {
      put(o, kind, key, n)
      if (kind === 'energy') tell(o, 'Energy shipped', n)
      if (kind === 'seeds' && to === SHIP) S.found[key] = true
    }
    s.hold = null
    refuel(s) // (with what it has just brought, where there was nothing)
    return hold
  }
  function load(s, { from, to, what }, cargo) {
    const o = place(S, from)
    for (const [kind, key, n] of items(cargo)) {
      put(o, kind, key, -n)
      if (amount(o, kind, key) < 1e-9) put(o, kind, key, -amount(o, kind, key))
      if (kind === 'energy') tell(o, 'Energy shipped', -n)
    }
    s.hold = { ...cargo, from, to, what }
  }
  // once it has unloaded: what next. A trip that you want made once is done, unless this was still the load of the one before
  function after(s, was) {
    if (s.auto) s.job = best(S, s)
    else if (s.plan.mode === 'once' && ['from', 'to', 'what'].every((k) => was[k] === s.plan[k])) s.plan.mode = 'off'
  }

  function move(s, dt) {
    const { hop, fuel, tank, wait } = specs(S, s.kind)
    for (let t = dt; t > 1e-9;) { // t: what is left of this step for it
      const end = goal(s), to = end === null ? Math.round(s.x) : spot(S, end)
      if (s.up) {
        const next = leg(S, s.x, to, s.range), way = Math.abs(next - s.x), d = Math.min(way, t / hop)
        t -= d * hop
        s.range -= d
        s.owed += d * fuel
        s.x = way - d < 1e-9 ? next : s.x + Math.sign(next - s.x) * d
        if (s.x === next) Object.assign(s, { up: false, since: S.t - t, wait: 0 })
        continue
      }
      if (s.berth) {
        const n = Math.min(t, s.stop)
        t -= n
        s.stop -= n
        if (s.stop > 1e-9) break
        undock(s)
        continue
      }
      const sun = (n) => { s.owed = s.owed - n * R.shipSun < 1e-9 ? 0 : s.owed - n * R.shipSun } // (where it is not docked, its own cells go on working)
      const berth = end === SHIP ? 'ship' : 'port'
      if (end !== null && s.x === to) { // there: it unloads, or waits until there is enough to take along
        if (s.hold) {
          if (free(berth, to)) { dock(s, berth, 'unload'); continue }
        } else if (usable(S, end)) {
          const cargo = ready(S, s, trip(s))
          if (cargo.full || (cargo.ok && s.wait >= wait - 1e-9)) {
            if (free(berth, to)) { load(s, trip(s), cargo.load); dock(s, berth, 'load'); continue }
          } else if (cargo.ok) { const n = Math.min(t, wait - s.wait); s.wait += n; t -= n; sun(n); continue }
          else s.wait = 0
        }
        sun(t)
        break
      }
      if (end === null) { sun(t); break }
      if (!s.owed) { Object.assign(s, { up: true, range: tank, wait: 0 }); continue }
      const at = ['port', 'ship'].find((b) => free(b, s.x) && ((b === 'ship' ? S : S.planets[s.x]).energy >= 1 || s.hold?.energy >= 1))
      if (at) { dock(s, at, 'fuel'); continue }
      const n = Math.min(t, s.owed / R.shipSun) // (no berth is free, or there is nothing to refuel with)
      t -= n
      sun(n)
    }
  }

  // once a second those on auto that carry nothing look for the best trip. In the air they only turn round for a planet in need
  function plan() {
    const idle = S.ships.filter((s) => s.auto && !s.hold && !s.berth).map((s) => [s, specs(S, s.kind).hop])
    for (const [s] of idle.sort((a, b) => a[1] - b[1])) { // (the fastest first: it is the first to where there is need)
      const flying = s.up && s.job, job = best(S, s, !!flying)
      if (!job && flying) continue
      if (job?.from !== s.job?.from || job?.to !== s.job?.to) s.wait = 0
      s.job = job
    }
  }

  return {
    step(dt) {
      if (Math.floor(S.t) > Math.floor(S.t - dt)) plan()
      for (const s of S.ships.toSorted((a, b) => a.since - b.since)) move(s, dt) // (who came first is served first)
    },
    plan,
    // your ship leaves: those docked at it go on without
    depart() { for (const s of S.ships) if (s.berth === 'ship') Object.assign(s, { berth: null, task: null, stop: 0 }) },
    // sets the trip that ship i makes, or a part of it: { from, to, what, mode }. With a load it brings that where it was going first
    order(i, change) {
      const s = S.ships[i], ends = [s.plan.from, s.plan.to], next = { ...s.plan, ...change }
      if (next.from === next.to) next['from' in change ? 'to' : 'from'] = ends.find((end) => end !== next.to) // (the other way round, then)
      Object.assign(s, { plan: next, auto: false, job: null, wait: 0 })
    },
    // one of them, or all, find their own trips from now on, or not. One that you have never sent anywhere then goes on with the trip it is on
    steer(auto, i) {
      if (i === undefined) S.auto = auto // (and those still to be built)
      for (const s of i === undefined ? S.ships : [S.ships[i]]) if (s.auto !== auto) {
        if (!auto && s.job && s.plan.mode === 'off') s.plan = { from: s.job.from, to: s.job.to, what: 'any', mode: 'repeat' }
        Object.assign(s, { auto, job: null, wait: 0 })
      }
      plan()
    },
    want(what) { S.want = what; plan() },
    // every conveyor ship: which one it is, the end it is going to and the planet that is at (null: none), the seconds until it is there
    // (and, with a load for you, you are too), the energy a second it burns, and all of the above
    flights: () => S.ships.map((s, i) => {
      const end = goal(s), to = end === null ? null : spot(S, end), { hop, fuel } = specs(S, s.kind)
      return { ...s, i, end, to, left: to === null ? 0 : Math.max(away(S, s, to), (end === SHIP && S.travel?.left) || 0), use: s.up ? fuel / hop : 0 }
    }),
  }
}
