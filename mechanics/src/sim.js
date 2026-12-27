// The rules, without a page: a run is one plain state (sim.S) that step() moves on. Numbers are in data.js.
//
//   mow → grass + seeds + rare drops → a batch in the furnace's queue (energy) or the extractor's (elements) → research and building
//                                                              or in the composter's (fertilizer) → faster growth
//
// Nothing grows back by itself: a cell that was mown is bare until it is sown again. Every cut gives back the seed the
// cell took, and sometimes one more, so there is always enough to sow all that was mown.
//
// Everything mown is kept in one inventory (S.grass). It only burns or is extracted once it is queued.
//
// At zero energy nothing is lost: life support is served first, so bots, extractor and conveyor ships only run on
// what is left over. Mowing, sowing and the furnace never need energy, so there is always a way back.
import { GRID, RULES as R, TUNE, SPECIES, KEYS, PLANETS, ELEMENTS, DROPS, RESEARCH, BUILD, UNLOCK_SEEDS, STARTER } from './data.js'
import { WANTS, specs, ahead, low, away, best, enough, ranked } from './routes.js'

const N = GRID.w * GRID.h, LANES = Math.ceil(GRID.h / 3), PATH = LANES * GRID.w
const WILD = 0
const BARE = -1 // the growth (P.g) of a cell with nothing in it; P.sp is then what last stood there
const zeros = (keys) => Object.fromEntries(keys.map((k) => [k, 0]))
const natives = PLANETS.map((p) => KEYS.filter((k) => SPECIES[k].home === p.key))
const docked = (p) => ({ home: p, x: p, up: false, hold: null, wait: 0, stop: 0, range: 0, owed: 0, paid: 0 }) // a conveyor ship on planet p, and serving it (see fly)
const total = (o) => Object.values(o).reduce((a, b) => a + b, 0)
const STRAY = [8, 3, 1, 0.4] // how likely each rarity is among the strays

export function createSim({ seed = 1, saved = null } = {}) {
  let S = saved ? unpack(saved) : fresh(seed)
  const fx = [] // cells just cut or sown on the planet in view, for the page: { i, cut }
  let flow = {} // energy by source since the last second

  function fresh(seed) {
    return {
      t: 0, rng: seed >>> 0, energy: R.startEnergy, at: 0, travel: null, armed: 'wild',
      grass: zeros(KEYS), seeds: zeros(KEYS), el: zeros(Object.keys(ELEMENTS)), drops: zeros(Object.keys(DROPS)),
      found: {}, unlocked: { wild: true },
      fertilizer: 0,
      furnace: [], extractor: [], composter: [], // their queues, the first being worked on: { key, n: how much grass, done: how much of it so far }
      built: zeros(Object.keys(BUILD)), research: zeros(Object.keys(RESEARCH)),
      lab: null, // what is being researched: { id, left: seconds, before the research time slider }
      planets: PLANETS.map(() => null), rates: {}, cutTotal: 0, log: [],
      ships: [], auto: true, want: 'grass', // the conveyor ships, whether they route themselves, and what they then fetch first (routes.js)
      tune: Object.fromEntries(Object.entries(TUNE).map(([k, t]) => [k, t.v])),
    }
  }
  function random() {
    let a = (S.rng = (S.rng + 0x6d2b79f5) >>> 0)
    a = Math.imul(a ^ (a >>> 15), 1 | a)
    a = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296
  }
  function pick(list, weight) {
    let r = random() * list.reduce((s, x) => s + weight(x), 0)
    return list.find((x) => (r -= weight(x)) < 0) ?? list[list.length - 1]
  }
  const log = (text, key = false) => { S.log.push({ t: S.t, text, key }); if (S.log.length > 300) S.log.splice(S.log.findIndex((l) => !l.key), 1) }

  // ---- planets -----------------------------------------------------------------------------------------
  function land(p) {
    const sp = new Uint8Array(N), g = new Float32Array(N)
    for (let i = 0; i < N; i++) g[i] = 0.4 + 0.6 * random()
    for (const k of natives[p]) { // its own grasses stand in patches, fewer the rarer
      const rare = SPECIES[k].rarity
      for (let n = 0; n < 5 - rare; n++) {
        const cx = random() * GRID.w, cy = random() * GRID.h, r = 3.2 - 0.5 * rare
        disc(cx, cy, r, (i) => { sp[i] = KEYS.indexOf(k) })
      }
    }
    for (const k of natives[p]) { // more, in what is still Wild, until there is enough to unlock it with: what is mown does not come back
      const n = KEYS.indexOf(k), rare = SPECIES[k].rarity, enough = UNLOCK_SEEDS[rare] * R.patches
      for (let has = sp.reduce((t, s) => t + (s === n), 0); has < enough;) disc(random() * GRID.w, random() * GRID.h, 3.2 - 0.5 * rare, (i) => { if (sp[i] === WILD) { sp[i] = n; has++ } })
    }
    S.planets[p] = { sp, g, fed: new Uint8Array(N), weather: 0, spell: 60, crop: null, feeding: false, bots: { mower: [], sower: [] }, mown: {}, depot: { grass: {}, seeds: {}, drops: {} } }
    log(`Landed on ${PLANETS[p].name}`, true)
  }
  function disc(cx, cy, r, visit) {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(GRID.h - 1, cy + r); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(GRID.w - 1, cx + r); x++) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) visit(y * GRID.w + x)
      }
    }
  }
  const here = (p) => S.at === p && !S.travel
  function clock(p) {
    const f = (S.t / R.day + p * 0.17 + 0.1) % 1
    const phase = f < 0.1 ? 'Dawn' : f < 0.52 ? 'Day' : f < 0.62 ? 'Dusk' : 'Night'
    return { f, phase, light: phase === 'Day' ? 1 : phase === 'Night' ? 0 : 0.5 }
  }
  function weather(p) {
    const [name, , grow, sun, tag] = PLANETS[p].weather[S.planets[p].weather]
    return { name, grow, sun, tag }
  }
  // how much sun the ship's panels get, 0 to 1 and over: that of the planet it is on, and in flight all of it
  const sunlight = () => (S.travel ? 1 : Math.max(clock(S.at).light, S.research.moonlight ? R.moonlight : 0) * weather(S.at).sun)
  const growth = (k, p) => (SPECIES[k].home && SPECIES[k].home !== PLANETS[p].key ? R.away : 1) * S.tune.growth / SPECIES[k].grow

  // ---- mowing and sowing ---------------------------------------------------------------------------------
  // what comes off planet p goes to the ship if it is there, and waits in the planet's depot if not
  function gain(p, kind, key, n) {
    const to = here(p) ? S[kind] : S.planets[p].depot[kind]
    to[key] = (to[key] ?? 0) + n
    if (kind === 'seeds' && here(p)) S.found[key] = true
  }
  function cut(p, i, ctx) {
    const P = S.planets[p], k = P.sp[i], grown = Math.min(1, P.g[i]), key = KEYS[k]
    if (grown < 0.15) return
    gain(p, 'grass', key, grown ** 1.4) // (cut early, it gives less than its height)
    S.cutTotal++
    gain(p, 'seeds', key, R.seedBack + (random() < R.seedChance * S.tune.seed * grown ** 3 ? 1 : 0))
    if (grown >= R.ripe) {
      for (const [d, { name, chance, when }] of Object.entries(DROPS)) {
        if ((when.species && when.species !== key) || (when.phase && when.phase !== ctx.phase) || (when.weather && when.weather !== ctx.tag)) continue
        if (random() < chance * S.tune.drop) { gain(p, 'drops', d, 1); log(`Found: ${name}`) }
      }
    }
    if (P.fed[i] && grown < 1) P.fed[i]-- // (a growth cut short is used up too)
    P.g[i] = BARE
    if (here(p)) fx.push({ i, cut: true })
  }
  // only bare ground can be sown. Bots left behind use the seed that waits in their planet's depot first
  function plant(p, i, key) {
    const P = S.planets[p], from = !here(p) && P.depot.seeds[key] >= 1 ? P.depot.seeds : S.seeds
    if (P.g[i] >= 0 || !(from[key] >= 1)) return false
    from[key]--
    P.sp[i] = KEYS.indexOf(key === 'wild' && random() < R.stray ? pick(natives[p], (n) => STRAY[SPECIES[n].rarity]) : key)
    P.g[i] = 0
    if (here(p)) fx.push({ i, cut: false })
    return true
  }
  // P.fed: how many growths of each cell are still to go faster. It stays with the ground, whatever is sown there
  function feed(p, i) {
    const P = S.planets[p]
    if (P.fed[i] || !(S.fertilizer >= 1)) return
    S.fertilizer--
    P.fed[i] = feeds()
    if (here(p)) fx.push({ i, cut: false })
  }
  const around = (p) => ({ phase: clock(p).phase, tag: weather(p).tag })
  // a stroke of the hand tool from one point to another (in cells)
  function stroke(ax, ay, bx, by, visit) {
    if (S.travel) return
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.7))
    for (let s = 1; s <= n; s++) disc(ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n, R.brush, visit)
  }
  const mow = (ax, ay, bx = ax, by = ay) => { if (!S.travel) { const ctx = around(S.at); stroke(ax, ay, bx, by, (i) => cut(S.at, i, ctx)) } }
  const sow = (ax, ay, bx = ax, by = ay) => {
    if (S.armed === 'fertilizer') stroke(ax, ay, bx, by, (i) => feed(S.at, i))
    else if (S.unlocked[S.armed]) stroke(ax, ay, bx, by, (i) => plant(S.at, i, S.armed))
  }

  // ---- energy --------------------------------------------------------------------------------------------
  function make(source, n) { S.energy += n; flow[source] = (flow[source] ?? 0) + n }
  // takes up to n; returns the share of it there was
  function spend(source, n) {
    const got = Math.min(n, S.energy)
    S.energy -= got
    flow[source] = (flow[source] ?? 0) - got
    return n > 0 ? got / n : 1
  }
  const furnaceRate = () => R.furnace * (1 + R.furnaceUp * S.research.furnace)
  const botSpeed = () => R.bot * (1 + R.botUp * S.research.botspeed)
  const composterRate = () => R.composter * (1 + R.composterUp * S.research.compostspeed) // fertilizer/s
  const compostUse = () => R.compost - R.compostUp * S.research.compostyield // grass for each
  const feeds = () => R.feeds + R.feedsUp * S.research.compostlast // growths it lasts
  const lifeUse = (n = S.planets.filter(Boolean).length) => (R.life + (R.lifeUp * n * (n - 1)) / 2) * S.tune.life // with n planets reached
  // ---- the queues of the furnace, the extractor and the composter -------------------------------------------
  const speedOf = (machine, key) => machine === 'composter' ? composterRate() * compostUse() : (machine === 'furnace' ? furnaceRate() : R.extractor) / R.slow[SPECIES[key].rarity] // grass/s
  // whether another batch of this grass fits (it joins the last one, if that is the same grass)
  const room = (machine, key) => (machine === 'furnace' || S.built[machine] > 0) && (S[machine].length < R.queue || S[machine].at(-1).key === key)
  function enqueue(machine, key, most = Infinity) {
    const n = Math.min(most, S.grass[key]), last = S[machine].at(-1)
    if (!(n > 0) || !room(machine, key)) return false
    S.grass[key] -= n
    if (last?.key === key) last.n += n
    else S[machine].push({ key, n, done: 0 })
    return true
  }
  // takes a batch out; what is left of it goes back to the inventory
  function dequeue(machine, i) {
    const [b] = S[machine].splice(i, 1)
    if (b) S.grass[b.key] += b.n - b.done
  }
  const secondsLeft = (machine, b) => (b.n - b.done) / speedOf(machine, b.key)
  function run(machine, dt, take) {
    const q = S[machine]
    while (q.length && dt > 1e-9) {
      const b = q[0], rate = speedOf(machine, b.key), want = Math.min(b.n - b.done, dt * rate), n = take(b.key, want)
      b.done += n
      dt -= n / rate
      if (b.n - b.done < 1e-6) q.shift()
      else if (n < want) return // (no energy to go on)
    }
  }

  function step(dt) {
    S.t += dt
    if (S.travel && (S.travel.left -= dt) <= 0) arrive()
    if (S.lab && (S.lab.left -= dt / S.tune.study) <= 0) learn()
    S.planets.forEach((P, p) => {
      if (!P) return
      if ((P.spell -= dt) <= 0) {
        const all = PLANETS[p].weather
        P.weather = all.indexOf(pick(all, (w) => w[1]))
        P.spell = R.spell[0] + (R.spell[1] - R.spell[0]) * random()
      }
      const { grow } = weather(p), rate = KEYS.map((k) => growth(k, p) * grow * dt), { sp, g, fed } = P
      for (let i = 0; i < N; i++) {
        if (g[i] >= 1 || g[i] < 0) continue
        g[i] = Math.min(1, g[i] + rate[sp[i]] * (fed[i] ? R.feed : 1))
        if (fed[i] && g[i] >= 1) fed[i]--
      }
    })
    if (S.built.panel) make('Solar panels', S.built.panel * sunlight() * R.solar * S.tune.solar * dt)
    run('furnace', dt, (k, n) => {
      const e = SPECIES[k].fuel * S.tune.fuel, bio = S.research.biofuel ? Math.min(n, S.el.C / R.biofuelC) : 0
      S.el.C = Math.max(0, S.el.C - bio * R.biofuelC)
      if (bio) make('Biofuel', bio * e * R.biofuel)
      if (n > bio) make('Furnace', (n - bio) * e)
      return n
    })
    spend('Life support', lifeUse() * dt)
    S.planets.forEach((P, p) => { if (P) work(P, p, dt) })
    fly(dt)
    run('extractor', dt, (k, want) => {
      const n = Math.min(want, S.energy / R.extractorUse)
      if (n > 0) spend('Extractor', n * R.extractorUse)
      for (const [e, share] of Object.entries(SPECIES[k].el)) S.el[e] += n * share * S.tune.extract
      return n
    })
    run('composter', dt, (k, n) => { S.fertilizer += n / compostUse(); return n })
    // the rates the page shows: energy/s by source, eased over a few seconds
    const ease = 1 - Math.exp(-dt / 3)
    for (const s of new Set([...Object.keys(S.rates), ...Object.keys(flow)])) S.rates[s] = (S.rates[s] ?? 0) + ((flow[s] ?? 0) / dt - (S.rates[s] ?? 0)) * ease
    flow = {}
  }
  // bots drive up and down lanes three cells wide
  function work(P, p, dt) {
    const { mower, sower } = P.bots, n = mower.length + sower.length
    if (!n) return
    const go = spend('Bots', n * R.botUse * S.tune.bots * dt) * botSpeed() * dt, ctx = around(p)
    const drive = (bots, visit) => bots.forEach((from, b) => {
      const to = from + go
      for (let s = Math.floor(from) + 1; s <= to; s++) {
        const { x, y } = lane(s)
        for (let dy = 0; dy < 3 && y + dy < GRID.h; dy++) visit((y + dy) * GRID.w + x)
      }
      bots[b] = to % PATH
    })
    const cuts = {}
    drive(mower, (i) => { if (P.g[i] >= R.ripe) { const k = KEYS[P.sp[i]]; cuts[k] = (cuts[k] ?? 0) + 1; cut(p, i, ctx) } })
    // P.mown: how much of each grass its bots mow a second, eased over a minute. Auto mode reckons with it
    const ease = 1 - Math.exp(-dt / 60)
    for (const k of new Set([...Object.keys(P.mown), ...Object.keys(cuts)])) P.mown[k] = (P.mown[k] ?? 0) + ((cuts[k] ?? 0) / dt - (P.mown[k] ?? 0)) * ease
    if (P.crop) drive(sower, (i) => {
      const sown = plant(p, i, P.crop) || plant(p, i, 'wild') // (Wild where there was no seed of the crop)
      if (sown && P.feeding && S.research.botfeed) feed(p, i) // (out of the ship's fertilizer, wherever they are)
    })
  }
  const lane = (s) => {
    const l = Math.floor((s % PATH) / GRID.w), a = Math.floor(s % GRID.w)
    return { x: l % 2 ? GRID.w - 1 - a : a, y: l * 3 }
  }
  // Conveyor ships fly what waits in the depots of planets to the ship, wherever it is by then, and go back for more.
  // home: the planet one serves; x: where it is along the row of planets; up: whether it is in the air, and range: how many planets
  // further its tank then takes it; stop: seconds it still has to stand where it is, to load, unload or refuel; owed: the energy
  // it has burnt and not paid for yet, and paid: what it has paid where it stands; hold: what it carries, from which planet (from),
  // and null on the way to one; wait: how long it has waited for a full hold
  const bound = (s) => (s.hold ? S.at : s.home) // where it is going
  function fly(dt) {
    // once a second, auto looks for something better for those that wait, or fly to where you are by now
    if (S.auto && Math.floor(S.t) > Math.floor(S.t - dt)) reroute((s) => (!s.up && s.x === s.home) || s.home === S.at)
    const { hold, hop, fuel, tank, stop } = specs(S), taken = new Set() // the first one on a planet takes what there is, the next what is left of it
    for (const s of S.ships) for (let t = dt; t > 1e-9;) { // t: what is left of this step for it
      const to = bound(s)
      if (s.up) {
        const next = ahead(s.x, to), way = Math.abs(next - s.x), d = Math.min(way, t / hop)
        t -= d * hop
        s.range -= d
        s.owed += d * fuel
        if (!burns(s)) flow['Conveyor ships'] = (flow['Conveyor ships'] ?? 0) - d * fuel // (shown as it burns, but paid where it lands)
        s.x = way - d < 1e-9 ? next : s.x + Math.sign(next - s.x) * d
        if (s.x === to || (s.x === next && low(s.range))) { Object.assign(s, { up: false, stop }); refuel(s) }
        continue
      }
      refuel(s)
      if (!s.hold && s.x === to && to !== S.at) { // it fills up with what waits here
        const { depot } = S.planets[to], n = total(depot.grass), some = !taken.has(to) && enough(S, to)
        if (!some || (n < hold && s.wait < R.shipWait)) {
          s.wait = some ? s.wait + t : 0
          s.stop = Math.max(0, s.stop - t)
          taken.add(to)
          break
        }
        Object.assign(s, { hold: load(depot, hold), from: to, stop, wait: 0 })
      }
      const n = Math.min(t, s.stop)
      t -= n
      s.stop = s.stop - n < 1e-9 ? 0 : s.stop - n
      if (s.stop) break
      if (s.hold && s.x === S.at) {
        if (S.travel) break // (it waits for you to land)
        unload(s.hold)
        s.hold = null
        serve(s, S.auto ? best(S, s) ?? S.at : s.home)
      } else if (s.x === bound(s) || s.owed) break
      else Object.assign(s, { up: true, range: tank, paid: 0 })
    }
  }
  // with grass burners a ship runs on what is in its hold, if there is something in it
  const burns = (s) => S.research.shipburn > 0 && !!s.hold
  // what it has burnt is paid for all at once. While there is not enough energy for that, it stays where it is
  function refuel(s) {
    if (s.owed && burns(s)) {
      const { grass } = s.hold
      for (const k of Object.keys(grass).filter((k) => SPECIES[k]).sort((a, b) => SPECIES[a].fuel - SPECIES[b].fuel)) {
        const each = SPECIES[k].fuel * S.tune.fuel * R.biofuel, n = Math.min(grass[k], s.owed / each) // (as good as biofuel)
        grass[k] -= n
        s.owed -= n * each
      }
      if (s.owed > 1e-9) flow['Conveyor ships'] = (flow['Conveyor ships'] ?? 0) - Math.min(s.owed, S.energy) // (the rest is energy after all)
    }
    const n = Math.min(s.owed, S.energy)
    S.energy -= n
    s.paid += n
    s.owed = s.owed - n < 1e-9 ? 0 : s.owed - n
  }
  // from now on a ship serves planet p. With a load it brings that to you first
  function serve(s, p) {
    if (!s.hold) s.wait = 0
    s.home = p
  }
  function reroute(which) {
    for (const s of S.ships) {
      const p = !s.hold && which(s) ? best(S, s) : null
      if (p !== null && p !== s.home) serve(s, p)
    }
  }
  function send(i, p) {
    const s = S.ships[i]
    if (S.auto || !s || !S.planets[p]) return false
    if (s.home !== p) serve(s, p)
    return true
  }
  function steer(auto, want = S.want) {
    Object.assign(S, { auto, want })
    if (auto) reroute(() => true)
  }
  // grass takes the room there is, in auto mode the best first; seeds and finds are light and come along
  function load(depot, room) {
    const hold = { grass: {}, seeds: {}, drops: {} }
    for (const kind in hold) for (const k of kind === 'grass' && S.auto ? ranked(S).map(([k]) => k) : Object.keys(depot[kind])) {
      const n = kind === 'grass' ? Math.min(room, depot[kind][k]) : depot[kind][k]
      if (!(n > 0)) continue
      hold[kind][k] = n
      depot[kind][k] -= n
      if (kind === 'grass') room -= n
    }
    return hold
  }
  function unload(from) {
    for (const kind of ['grass', 'seeds', 'drops']) for (const k in from[kind]) {
      if (kind === 'seeds' && from.seeds[k]) S.found[k] = true
      S[kind][k] += from[kind][k]
      from[kind][k] = 0
    }
  }
  // every conveyor ship: which one it is, where it is going, the seconds until it is there (and, with a load, you are too), the
  // energy a second it burns, and all of the above
  function flights() {
    const { hop, fuel } = specs(S)
    return S.ships.map((s, i) => ({ ...s, i, to: bound(s), left: Math.max(away(S, s, bound(s)), (s.hold && S.travel?.left) || 0), use: s.up && !burns(s) ? fuel / hop : 0 }))
  }

  // ---- spending --------------------------------------------------------------------------------------------
  function scale(cost, x) {
    const by = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, n]) => [k, Math.ceil(n * x)]))
    return { energy: Math.ceil((cost.energy ?? 0) * x), el: by(cost.el), drops: by(cost.drops) }
  }
  const has = (c) => S.energy >= (c.energy ?? 0) && ['el', 'drops', 'seeds'].every((kind) => Object.entries(c[kind] ?? {}).every(([k, n]) => S[kind][k] >= n))
  function pay(c) {
    if (!has(c)) return false
    S.energy -= c.energy ?? 0
    for (const kind of ['el', 'drops', 'seeds']) for (const k in c[kind] ?? {}) S[kind][k] -= c[kind][k]
    return true
  }
  const lacks = (needs) => [needs ?? []].flat().find((id) => !(S.research[id] > 0 || S.built[id] > 0)) // the first thing still missing
  const open = (needs) => !lacks(needs)
  const researchCost = (id) => {
    const r = RESEARCH[id], c = scale(r.cost, S.tune.cost * (r.up ?? 1) ** S.research[id])
    c.drops = scale({ drops: r.cost.drops }, 1 + S.research[id]).drops // (finds: one more set each level, whatever the cost slider says)
    return c
  }
  const buildCost = (id) => scale(BUILD[id].cost, S.tune.cost * (BUILD[id].up ?? 1) ** S.built[id])
  const unlockCost = (k) => ({ seeds: { [k]: UNLOCK_SEEDS[SPECIES[k].rarity] } })
  const travelCost = (p) => (S.planets[p] ? { energy: R.fare * Math.abs(p - S.at) } : scale(PLANETS[p].open, S.tune.cost))

  // research is paid for at the start and then takes its time, one thing after another. It needs no energy to go on
  const studyTime = (id) => RESEARCH[id].time * (S.research[id] + 1)
  const researchTime = (id) => (S.lab?.id === id ? S.lab.left : studyTime(id)) * S.tune.study // seconds, or what is left of them
  const researched = () => (S.lab ? 1 - S.lab.left / studyTime(S.lab.id) : 0) // how much of it is done, 0 to 1
  function research(id) {
    const r = RESEARCH[id]
    if (S.lab || S.research[id] >= r.max || !open(r.needs) || !pay(researchCost(id))) return false
    S.lab = { id, left: studyTime(id) }
    log(`Started on ${r.name}${r.max > 1 ? ` ${S.research[id] + 1}` : ''}`)
    return true
  }
  function learn() {
    const { id } = S.lab, r = RESEARCH[id]
    S.lab = null
    S.research[id]++
    log(`Researched ${r.name}${r.max > 1 ? ` ${S.research[id]}` : ''}`, true)
  }
  const full = (id) => S.built[id] >= (BUILD[id].max ?? Infinity) // there is no room for another
  function build(id) {
    const b = BUILD[id], P = S.planets[S.at]
    if (full(id) || !open(b.needs) || (b.here && S.travel) || !pay(buildCost(id))) return false
    S.built[id]++
    if (id === 'ship') S.ships.push(docked(S.at))
    else if (b.here) P.bots[id].push(Math.floor(random() * PATH))
    log(`Built ${b.name}${b.here ? ` on ${PLANETS[S.at].name}` : ''}`, true)
    return true
  }
  function unlock(k) {
    if (S.unlocked[k] || !pay(unlockCost(k))) return false
    S.unlocked[k] = true
    S.seeds[k] += STARTER
    S.armed = k
    log(`Unlocked ${SPECIES[k].name}`, true)
    return true
  }
  // planets are reached one after another: the next one opens from the last
  const reachable = (p) => p !== S.at && !S.travel && (S.planets[p] || S.planets[p - 1])
  function travel(p) {
    if (!reachable(p) || !pay(travelCost(p))) return false
    S.at = p
    S.travel = { left: R.trip } // (loads under way follow)
    return true
  }
  function arrive() {
    S.travel = null
    if (!S.planets[S.at]) land(S.at)
    unload(S.planets[S.at].depot)
    for (const s of S.ships) if (s.hold && !s.up && s.x === S.at) s.stop = specs(S).stop // (those that waited here with a load begin to unload)
  }

  // ---- saving ----------------------------------------------------------------------------------------------
  function pack() {
    return JSON.stringify({ ...S, planets: S.planets.map((P) => P && { ...P, sp: [...P.sp], fed: [...P.fed], g: Array.from(P.g, (v) => Math.floor(v * 1000)) }) })
  }
  // a run saved while there was Solargrass, the last grass of 19: every 40 cells or seeds of it, as they were sold, are now a panel
  function panelled(d) {
    d.built.panel = Math.ceil(d.seeds.solar / 40)
    for (const P of d.planets.filter(Boolean)) {
      d.built.panel += Math.ceil(P.sp.filter((k) => k === 18).length / 40)
      P.sp = P.sp.map((k) => (k === 18 ? WILD : k))
      if (P.crop === 'solar') P.crop = null
    }
    for (const o of [d.grass, d.seeds, d.found, d.unlocked]) delete o.solar
    delete d.built.solarseed
    delete d.rates.Solargrass
    if (d.armed === 'solar') d.armed = 'wild'
  }
  function unpack(text) {
    const d = JSON.parse(text), base = fresh(1)
    if ('solar' in d.seeds) panelled(d)
    for (const k of ['grass', 'seeds', 'el', 'drops', 'built', 'research', 'tune']) d[k] = { ...base[k], ...d[k] } // (what data.js has since gained)
    d.built.panel = Math.min(d.built.panel, BUILD.panel.max)
    for (const m of ['furnace', 'extractor', 'composter']) if (!Array.isArray(d[m])) d[m] = [] // (runs saved before there were queues)
    delete d.use
    // conveyor ships belonged to a planet once, and before they flew only their number was known
    d.ships = (d.ships ?? d.planets.flatMap((P, p) => (Array.isArray(P?.ships) ? P.ships.map((s) => ({ ...s, home: p })) : Array.from({ length: P?.ships ?? 0 }, () => docked(p)))))
      .map(({ left, ...s }) => ({ ...docked(s.home), up: left > 0, range: R.shipTank, ...s })) // (then they flew to any planet in the same time, without fuel or stops)
    d.planets = d.planets.map((P) => {
      if (!P) return null
      if (P.sp.length !== N) throw new Error('saved with another grid size')
      delete P.panels // (they stood on the planets once; d.built has them all)
      delete P.ships
      return { feeding: false, mown: {}, ...P, sp: Uint8Array.from(P.sp), fed: Uint8Array.from(P.fed ?? { length: N }), g: Float32Array.from(P.g, (v) => v / 1000) }
    })
    d.auto ??= !d.ships.length // (there was no auto mode: ships that fly already keep their planets)
    if (!WANTS.includes(d.want)) d.want = base.want
    return { ...base, ...d }
  }

  if (!S.planets[0]) land(0)
  return {
    get S() { return S }, fx, step, mow, sow, pack, clock, weather, sunlight, growth, lane, flights, send, steer, log,
    has, lacks, open, reachable, research, build, full, unlock, travel, researchCost, researchTime, researched, buildCost, unlockCost, travelCost,
    enqueue, dequeue, room, secondsLeft, speedOf, furnaceRate, composterRate, compostUse, feeds, botSpeed, lifeUse, natives,
    net: () => Object.values(S.rates).reduce((a, b) => a + b, 0),
  }
}
