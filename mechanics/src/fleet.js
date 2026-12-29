// The conveyor ships: where each one is, and what it does there. routes.js has where they go and what they take, crew.js the utility bots that
// load, unload and refuel them; this flies them.
//
// A ship is docked, at a port of a planet or a berth of your ship, or on its way to a dock that is kept for it. So it only leaves once there is
// one free where it is going, and nothing ever waits in space. Those docked at your ship travel along with it.
import { RULES as R, SPECIES } from './data.js'
import { SHIP, put, empty, items, size, place, spot, mine, landed, limit, fuelOf, free, specs, haul, way, hands, helpers, trip, tankful, wish, best, aboard, cargo, laden } from './routes.js'

// kind: see SHIPS in data.js; dock: where it is docked, a planet or your ship, or while it is in the air (up) where it is going to
// x: where it is along the row of planets, and start: where it took off; since: when it docked, for who is first in line
// fuel: the energy in its tank. (One that has to follow your ship further than it had reckoned with can go under zero)
// auto: whether it finds its own trips (job is the one it is on), or makes the one you have set: plan, over and over ('repeat'), 'once' or
//   not at all ('off')
// hold: what it carries, from and to where, and what you had told it to take; loading: whether more is still to come, and wait: how long there
//   has been too little of it
export const craft = (kind, dock, x, fuel, auto) => ({
  kind, dock, x, start: x, up: false, since: 0, fuel,
  auto, job: null, plan: { from: dock === SHIP ? x : dock, to: SHIP, what: 'any', mode: 'off' }, hold: null, loading: false, wait: 0,
})

// tell: writes energy down in the ledger of your ship or a planet; draw: takes energy from there, and from your ship too where that is landed
export function createFleet(S, tell, draw) {
  function fly(s, dt) {
    const { hop, fuel } = specs(S, s.kind), to = s.dock === SHIP ? mine(S) : s.dock, d = Math.min(Math.abs(to - s.x), dt / hop)
    s.x += Math.sign(to - s.x) * d
    let use = d * fuel
    if (S.research.shipburn && s.hold) { // it burns some of the grass on board instead, the poorest first, which is as good as biofuel
      const { grass } = s.hold
      for (const k of Object.keys(grass).filter((k) => SPECIES[k]).sort((a, b) => SPECIES[a].fuel - SPECIES[b].fuel)) {
        const each = fuelOf(S, k) * R.biofuel, n = each ? Math.min(grass[k], use / each) : 0
        grass[k] -= n
        use -= n * each
      }
    }
    s.fuel -= use
    if (Math.abs(to - s.x) > 1e-9) return
    const { sun } = specs(S, s.kind), o = place(S, s.dock), n = Math.min(sun * Math.abs(to - s.start), o === S ? Infinity : limit(S, o, 'energy') - o.energy) // (what it has gathered on the way)
    if (n > 0) { o.energy += n; tell(o, 'Sun catchers', n) }
    Object.assign(s, { up: false, x: to, since: S.t })
  }

  // docked. Its own cells go on working, and with energy on board it refuels by itself
  function stand(s, dt) {
    const { tank } = specs(S, s.kind), t = trip(s)
    s.x = s.dock === SHIP ? mine(S) : s.dock
    if (s.fuel < tank) s.fuel = Math.min(tank, s.fuel + R.shipSun * dt)
    if (s.hold?.energy > 0) { const n = Math.min(s.hold.energy, R.pump * dt, Math.max(0, tankful(S, s) - s.fuel)); s.hold.energy -= n; s.fuel += n }
    if (!s.hold && t?.from === s.dock) Object.assign(s, { hold: { ...empty(), from: t.from, to: t.to, what: t.what ?? 'any' }, loading: true, wait: 0 })
    else emptied(s)
  }
  // is it to be loaded with more? Once a second
  function fill(s) {
    const { wait } = specs(S, s.kind), { full, ok, some } = laden(S, s)
    if (full) s.loading = false
    else if (size(cargo(S, s).load) < haul(S)) { // (there is less left than one bot carries. When it has waited for long enough they bring that too, and it leaves)
      s.wait++
      if ((ok && s.wait >= wait + 4 * way(S) + 2 * hands(S, s.kind)) || (some && s.wait >= 5 * wait)) s.loading = false
    }
  }
  // once it is unloaded: what next. A trip that you want made once is done, unless this was still the load of the one before
  function emptied(s) {
    const was = s.hold
    if (!was || s.loading || was.to !== s.dock || items(was).length || helpers(S, s).some((b) => b.job.task !== 'fuel')) return
    s.hold = null
    if (s.auto) s.job = best(S, s)
    else if (s.plan.mode === 'once' && ['from', 'to', 'what'].every((k) => was[k] === s.plan[k])) s.plan.mode = 'off'
  }
  // it is not to make the trip that it is being loaded for: what is on board already goes back
  function back(s) {
    if (!s.loading) return
    s.loading = false
    if (items(aboard(S, s)).length) s.hold.to = s.hold.from
    else s.hold = null
  }

  function leave(s, to) {
    for (const b of helpers(S, s)) b.x = 2 // (those that refuel it let go)
    Object.assign(s, { up: true, start: s.x, dock: to })
  }
  // seconds until ship s in the air has docked. Your own may be under way too: then it is caught up with, or lands first
  function left(s) {
    const { hop } = specs(S, s.kind), gap = mine(S) - s.x
    const meets = s.dock === SHIP && S.travel ? gap / (Math.sign(gap) / hop - (S.at - S.travel.from) / S.travel.time) : -1
    return meets >= 0 && meets < S.travel.left ? meets : Math.abs(spot(S, s.dock) - s.x) * hop
  }
  // where every dock is taken, ships change places: each goes to where the next one leaves from, and the last to where the first was. One on auto
  // that has nothing to do makes room for that
  function swap(s, to) {
    const seen = new Set([to]), lines = [[to, [[s, to]]]]
    for (const [end, moves] of lines) for (const o of S.ships) {
      if (o.up || o === s || o.dock !== end) continue
      const idle = o.auto && !o.hold && !o.job, near = Math.abs(spot(S, s.dock) - o.x) * specs(S, o.kind).fuel <= o.fuel
      const next = idle ? (near ? s.dock : null) : wish(S, o)
      if (next === null || seen.has(next)) continue
      const all = [...moves, [o, next]]
      if (next === s.dock) return all.forEach(([o, to]) => leave(o, to))
      seen.add(next)
      lines.push([next, all])
    }
  }

  // once a second those on auto that are docked and have nothing on board look for the best trip
  function plan() {
    const known = {}, idle = S.ships.filter((s) => s.auto && !s.up && (!s.hold || (s.loading && !items(aboard(S, s)).length))).map((s) => [s, specs(S, s.kind).hop])
    for (const [s] of idle.sort((a, b) => a[1] - b[1])) { // (the fastest first: it is the first to where there is need)
      const job = best(S, s, known)
      if (job?.from !== s.job?.from || job?.to !== s.job?.to) back(s)
      s.job = job
    }
  }

  // what you can do by hand for a docked ship, where you are: 'unload', 'load' or 'fuel', all of it at once. dry: only whether there is anything to do
  function hand(i, task, dry = false) {
    const s = S.ships[i], o = place(S, s.dock)
    if (s.up || !(s.dock === SHIP || landed(S, s.dock))) return false
    if (task === 'fuel') {
      const more = specs(S, s.kind).tank - s.fuel
      if (more < 1 || !(S.dev || o.energy >= 1 || S.energy >= 1)) return false
      if (!dry) s.fuel += more * draw('Conveyor ships', more, o)
      return true
    }
    const out = task === 'unload', load = out ? !s.loading && s.hold?.to === s.dock && s.hold : s.loading && cargo(S, s).load
    const all = load ? items(load) : []
    if (dry || !all.length) return all.length > 0
    for (const [kind, key, n] of all) {
      put(o, kind, key, out ? n : -n)
      put(s.hold, kind, key, out ? -n : n)
      if (kind === 'energy') tell(o, 'Energy shipped', out ? n : -n)
      if (kind === 'seeds' && out && o === S) S.found[key] = true
    }
    s.loading = false // (you have loaded it: it leaves with that)
    if (out) emptied(s)
    return true
  }

  return {
    step(dt) {
      const tick = Math.floor(S.t) > Math.floor(S.t - dt)
      if (tick) { plan(); for (const s of S.ships) if (s.loading) fill(s) }
      for (const s of S.ships) if (s.up) fly(s, dt)
      const docked = S.ships.filter((s) => !s.up).sort((a, b) => a.since - b.since) // (who came first is served first)
      for (const s of docked) stand(s, dt)
      for (const s of docked) {
        const to = s.up ? null : wish(S, s) // (it may have left with another)
        if (to === null) continue
        if (free(S, to) > 0) leave(s, to)
        else if (tick) swap(s, to)
      }
    },
    plan, hand,
    // sets the trip that ship i makes, or a part of it: { from, to, what, mode }. With a load it brings that where it was going first
    order(i, change) {
      const s = S.ships[i], ends = [s.plan.from, s.plan.to], next = { ...s.plan, ...change }
      if (next.from === next.to) next['from' in change ? 'to' : 'from'] = ends.find((end) => end !== next.to) // (the other way round, then)
      Object.assign(s, { plan: next, auto: false, job: null })
      if (next.mode === 'off' || ['from', 'to', 'what'].some((k) => s.hold?.[k] !== next[k])) back(s)
    },
    // one of them, or all, find their own trips from now on, or not. One that you have never sent anywhere then goes on with the trip it is on
    steer(auto, i) {
      if (i === undefined) S.auto = auto // (and those still to be built)
      for (const s of i === undefined ? S.ships : [S.ships[i]]) if (s.auto !== auto) {
        if (!auto && s.job && s.plan.mode === 'off') s.plan = { from: s.job.from, to: s.job.to, what: 'any', mode: 'repeat' }
        const same = !auto && s.plan.mode !== 'off' && ['from', 'to', 'what'].every((k) => s.hold?.[k] === s.plan[k])
        Object.assign(s, { auto, job: null })
        if (!same) back(s)
      }
      plan()
    },
    want(what) { S.want = what; plan() },
    // every conveyor ship: which one it is, the seconds since it took off and until it docks, the energy a second it burns, and all of the above
    flights: () => S.ships.map((s, i) => {
      const { hop, fuel } = specs(S, s.kind)
      return { ...s, i, gone: s.up ? Math.abs(s.x - s.start) * hop : 0, left: s.up ? left(s) : 0, use: s.up ? fuel / hop : 0 }
    }),
  }
}
