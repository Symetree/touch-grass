// The rules, without a page: a run is one plain state (sim.S) that step() moves on. Numbers are in data.js.
//
//   mow → grass + seeds + rare drops → a batch in a furnace's queue (energy) or an extractor's (elements) → research and building
//                                                              or in a composter's (fertilizer) → faster growth
//
// Nothing grows back by itself: a cell that was mown is bare until it is sown again. Every cut gives back the seed the
// cell took, and sometimes one more, so there is always enough to sow all that was mown.
//
// Your ship has a stock and machines (S), and so has each planet (S.planets[p]). What you mow by hand goes to your ship, and what bots
// mow into the store of their planet. From one to the other things only move when you say so (move), or by conveyor ship (fleet.js).
// Grass only burns or is extracted once it is queued: on your ship by you, and on a planet by you or by its utility bots.
//
// At zero energy nothing is lost: life support is served first, so machines and conveyor ships only run on what is left over. A planet
// has only its own energy, and your ship's while you are there. Mowing by hand and furnaces never need any, and where a utility bot feeds a
// furnace, it and the mowing bots never quite stop. So there is always a way back.
import { GRID, RULES as R, SPECIES, KEYS, PLANETS, DROPS, RESEARCH, BUILD, BASE, SHIPS, UNLOCK_SEEDS, STARTER } from './data.js'
import { FIELD as N, GOODS, amount, put, landed, capacity as room, keeps } from './routes.js'
import { craft, createFleet } from './fleet.js'
import { fresh, colony, pack, unpack } from './state.js'

const LANES = Math.ceil(GRID.h / 3), PATH = LANES * GRID.w
const WILD = 0
const BARE = -1 // the growth (P.g) of a cell with nothing in it; P.sp is then what last stood there
const natives = PLANETS.map((p) => KEYS.filter((k) => SPECIES[k].home === p.key))
const STRAY = [8, 3, 1, 0.4] // how likely each rarity is among the strays
const LUMPS = ['Conveyor ships', 'Energy shipped'] // what comes and goes in lumps is shown as an average of the last half minute

export function createSim({ seed = 1, saved = null } = {}) {
  const S = saved ? unpack(saved) : fresh(seed)
  const fx = [] // cells just cut or sown on the planet in view, for the page: { i, cut }
  const flow = new Map() // for your ship (S) and each planet: energy by source since the last step
  const tell = (o, source, n) => { if (!flow.has(o)) flow.set(o, {}); const f = flow.get(o); f[source] = (f[source] ?? 0) + n }
  const fleet = createFleet(S, tell)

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
    S.planets[p] = { sp, g, fed: new Uint8Array(N), weather: 0, spell: 60, ...colony() }
    log(`Landed on ${PLANETS[p].name}`, true)
  }
  function disc(cx, cy, r, visit) {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(GRID.h - 1, cy + r); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(GRID.w - 1, cx + r); x++) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) visit(y * GRID.w + x)
      }
    }
  }
  const here = (p) => landed(S, p)
  function clock(p) {
    const f = (S.t / R.day + p * 0.17 + 0.1) % 1
    const phase = f < 0.1 ? 'Dawn' : f < 0.52 ? 'Day' : f < 0.62 ? 'Dusk' : 'Night'
    return { f, phase, light: phase === 'Day' ? 1 : phase === 'Night' ? 0 : 0.5 }
  }
  function weather(p) {
    const [name, , grow, sun, tag] = PLANETS[p].weather[S.planets[p].weather]
    return { name, grow, sun, tag }
  }
  // how much sun panels get on planet p, 0 to 1 and over; without one, where your ship is: in flight all of it
  const sunlight = (p) => (p === undefined && S.travel ? 1 : Math.max(clock(p ?? S.at).light, S.research.moonlight ? R.moonlight : 0) * weather(p ?? S.at).sun)
  const growth = (k, p) => (SPECIES[k].home && SPECIES[k].home !== PLANETS[p].key ? R.away : 1) * S.tune.growth / SPECIES[k].grow

  // ---- mowing and sowing ---------------------------------------------------------------------------------
  // cuts a cell of planet p. What comes off it goes to your ship, or with a bot into the planet's store (o)
  function cut(p, i, ctx, o) {
    const P = S.planets[p], k = P.sp[i], grown = Math.min(1, P.g[i]), key = KEYS[k]
    if (grown < 0.15) return
    o.grass[key] += grown ** 1.4 // (cut early, it gives less than its height)
    S.cutTotal++
    o.seeds[key] += R.seedBack + (random() < seedChance(P) * grown ** 3 ? 1 : 0)
    if (o === S) S.found[key] = true
    if (grown >= R.ripe) {
      for (const [d, { name, chance, when }] of Object.entries(DROPS)) {
        if ((when.species && when.species !== key) || (when.phase && when.phase !== ctx.phase) || (when.weather && when.weather !== ctx.tag)) continue
        if (random() < chance * S.tune.drop) { o.drops[d]++; log(`Found: ${name}${o === S ? '' : `, in the store on ${PLANETS[p].name}`}`) }
      }
    }
    if (P.fed[i] && grown < 1) P.fed[i]-- // (a growth cut short is used up too)
    P.g[i] = BARE
    if (here(p)) fx.push({ i, cut: true })
  }
  // only bare ground can be sown. from: whose seed it takes
  function plant(p, i, key, from) {
    const P = S.planets[p]
    if (P.g[i] >= 0 || !(from.seeds[key] >= 1)) return false
    from.seeds[key]--
    P.sp[i] = KEYS.indexOf(key === 'wild' && random() < R.stray ? pick(natives[p], (n) => STRAY[SPECIES[n].rarity]) : key)
    P.g[i] = 0
    if (here(p)) fx.push({ i, cut: false })
    return true
  }
  // P.fed: how many growths of each cell are still to go faster. It stays with the ground, whatever is sown there
  function feed(p, i, from) {
    const P = S.planets[p]
    if (P.fed[i] || !(from.fertilizer >= 1)) return false
    from.fertilizer--
    P.fed[i] = feeds()
    if (here(p)) fx.push({ i, cut: false })
    return true
  }
  const around = (p) => ({ phase: clock(p).phase, tag: weather(p).tag })
  // a stroke of the hand tool from one point to another (in cells)
  function stroke(ax, ay, bx, by, visit) {
    if (S.travel) return
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.7))
    for (let s = 1; s <= n; s++) disc(ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n, R.brush, visit)
  }
  const mow = (ax, ay, bx = ax, by = ay) => { if (!S.travel) { const ctx = around(S.at); stroke(ax, ay, bx, by, (i) => cut(S.at, i, ctx, S)) } }
  const sow = (ax, ay, bx = ax, by = ay) => {
    if (S.armed === 'fertilizer') stroke(ax, ay, bx, by, (i) => feed(S.at, i, S))
    else if (S.unlocked[S.armed]) stroke(ax, ay, bx, by, (i) => plant(S.at, i, S.armed, S))
  }

  // ---- energy --------------------------------------------------------------------------------------------
  // o: your ship (S) or a planet
  function make(source, n, o = S) { o.energy += n; tell(o, source, n) }
  // takes up to n; returns the share of it there was. least: what is left to a planet for its bots. What it lacks comes from your ship while that is there
  function spend(source, n, o = S, least = 0) {
    const own = Math.min(n, Math.max(0, o.energy - least))
    o.energy -= own
    tell(o, source, -own)
    const more = own < n && o !== S && o === S.planets[S.at] && !S.travel ? Math.min(n - own, S.energy) : 0
    if (more) { S.energy -= more; tell(S, source, -more) }
    return n > 0 ? (own + more) / n : 1
  }
  const furnaceRate = () => R.furnace * (1 + R.furnaceUp * S.research.furnace) // common grass/s
  const extractorRate = () => R.extractor * (1 + R.extractorUp * S.research.extractspeed)
  const botSpeed = () => R.bot * (1 + R.botUp * S.research.botspeed)
  const composterRate = () => R.composter * (1 + R.composterUp * S.research.compostspeed) // fertilizer/s
  const compostUse = () => R.compost - R.compostUp * S.research.compostyield // grass for each
  const feeds = () => R.feeds + R.feedsUp * S.research.compostlast // growths it lasts
  const haul = () => R.haul * (1 + R.haulUp * S.research.utilityload) // grass a utility bot carries at a time
  const solarPower = () => (1 + R.solarUp * S.research.solarpower) * S.tune.solar // how much more panels and arrays make by now
  const seedChance = (P) => R.seedChance * S.tune.seed * (P?.built.seedbank ? 1 + R.bank + R.bankUp * S.research.seedluck : 1) // of a second seed
  const capacity = (p) => room(S, S.planets[p]) // the energy planet p can store
  const lifeUse = (n = S.planets.filter(Boolean).length) => (R.life + (R.lifeUp * n * (n - 1)) / 2) * S.tune.life // with n planets reached
  // ---- the queues of furnaces, extractors and composters, on your ship (S) or on a planet -----------------------
  const count = (machine, o = S) => (o === S && machine === 'furnace' ? 1 : o.built[machine])
  const speedOf = (machine, key, o = S) => Math.max(1, count(machine, o)) * (machine === 'composter' ? composterRate() * compostUse() : (machine === 'furnace' ? furnaceRate() : extractorRate()) / R.slow[SPECIES[key].rarity]) // grass/s
  // whether another batch of this grass fits (it joins the last one, if that is the same grass)
  const fits = (machine, key, o = S) => count(machine, o) > 0 && (o[machine].length < R.queue || o[machine].at(-1).key === key)
  function enqueue(machine, key, most = Infinity, o = S) {
    const n = Math.min(most, o.grass[key])
    if (!(n > 0) || !fits(machine, key, o)) return false
    o.grass[key] -= n
    insert(machine, key, n, o)
    return true
  }
  function insert(machine, key, n, o) {
    const last = o[machine].at(-1)
    if (last?.key === key) last.n += n
    else o[machine].push({ key, n, done: 0 })
  }
  // takes a batch out; what is left of it goes back to the inventory
  function dequeue(machine, i, o = S) {
    const [b] = o[machine].splice(i, 1)
    if (b) o.grass[b.key] += b.n - b.done
  }
  const secondsLeft = (machine, b, o = S) => (b.n - b.done) / speedOf(machine, b.key, o)
  const busy = (machine, o = S) => o[machine].reduce((t, b) => t + secondsLeft(machine, b, o), 0) // seconds, for all that is queued
  function run(machine, dt, o, take) {
    const q = o[machine]
    while (q.length && dt > 1e-9) {
      const b = q[0], rate = speedOf(machine, b.key, o), want = Math.min(b.n - b.done, dt * rate), n = take(b.key, want)
      b.done += n
      dt -= n / rate
      if (b.n - b.done < 1e-6) q.shift()
      else if (n < want) return // (no energy to go on, or no room for more)
    }
  }
  const burn = (dt, o) => run('furnace', dt, o, (k, want) => {
    const e = SPECIES[k].fuel * S.tune.fuel, rich = S.research.biofuel && o.el.C > 0
    const n = o === S ? want : Math.min(want, Math.max(0, room(S, o) - o.energy) / (e * (rich ? R.biofuel : 1))) // (a planet can only store so much)
    const bio = rich ? Math.min(n, o.el.C / R.biofuelC) : 0
    o.el.C = Math.max(0, o.el.C - bio * R.biofuelC)
    if (bio) make('Biofuel', bio * e * R.biofuel, o)
    if (n > bio) make('Furnace', (n - bio) * e, o)
    return n
  })
  const extract = (dt, o) => run('extractor', dt, o, (k, want) => {
    const n = want * spend('Extractor', want * R.extractorUse, o, o === S ? 0 : R.low * room(S, o))
    for (const [e, share] of Object.entries(SPECIES[k].el)) o.el[e] += n * share * S.tune.extract
    return n
  })
  const compost = (dt, o) => run('composter', dt, o, (k, n) => { o.fertilizer += n / compostUse(); return n })

  // ---- time ----------------------------------------------------------------------------------------------
  function step(dt) {
    S.t += dt
    if (S.travel && (S.travel.left -= dt) <= 0) arrive()
    if (S.lab && (S.lab.left -= dt / S.tune.study) <= 0) learn()
    S.planets.forEach((P, p) => { if (P) grow(P, p, dt) })
    if (S.built.panel) make('Solar panels', S.built.panel * sunlight() * R.solar * solarPower() * dt)
    burn(dt, S)
    spend('Life support', lifeUse() * dt)
    S.planets.forEach((P, p) => { if (P) live(P, p, dt) })
    fleet.step(dt)
    extract(dt, S)
    compost(dt, S)
    // the rates the page shows: energy/s by source, eased over a few seconds
    const soon = 1 - Math.exp(-dt / 3), late = 1 - Math.exp(-dt / 30)
    for (const o of [S, ...S.planets]) if (o) {
      const f = flow.get(o) ?? {}
      for (const s of new Set([...Object.keys(o.rates), ...Object.keys(f)])) o.rates[s] = (o.rates[s] ?? 0) + ((f[s] ?? 0) / dt - (o.rates[s] ?? 0)) * (LUMPS.includes(s) ? late : soon)
    }
    flow.clear()
  }
  function grow(P, p, dt) {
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
  }
  // a planet's own machines and bots
  function live(P, p, dt) {
    const had = GOODS.map(([kind, key]) => amount(P, kind, key))
    if (P.built.array) make('Solar arrays', Math.min(P.built.array * sunlight(p) * R.array * solarPower() * dt, Math.max(0, room(S, P) - P.energy)), P)
    burn(dt, P)
    work(P, p, dt)
    extract(dt, P)
    compost(dt, P)
    const ease = 1 - Math.exp(-dt / 60)
    GOODS.forEach(([kind, key], i) => { const was = amount(P.made, kind, key), n = (amount(P, kind, key) - had[i]) / dt; if (n || was) put(P.made, kind, key, (n - was) * ease) })
  }
  function work(P, p, dt) {
    const { mower, sower, utility } = P.bots, n = mower.length + sower.length + utility.length
    if (!n) return
    const share = spend('Bots', n * R.botUse * S.tune.bots * dt, P), ctx = around(p), ours = here(p) ? [P, S] : [P]
    const limp = P.built.furnace && utility.some((b) => b.to === 'furnace') ? Math.max(share, R.limp) : share // (for those that bring in energy)
    // mowing and sowing bots drive up and down lanes three cells wide
    const drive = (bots, share, visit) => bots.forEach((from, b) => {
      const to = from + share * botSpeed() * dt
      for (let s = Math.floor(from) + 1; s <= to; s++) {
        const { x, y } = lane(s)
        for (let dy = 0; dy < 3 && y + dy < GRID.h; dy++) visit((y + dy) * GRID.w + x)
      }
      bots[b] = to % PATH
    })
    drive(mower, limp, (i) => { if (P.g[i] >= R.ripe) cut(p, i, ctx, P) })
    // they sow the crop, or Wild where there is no seed of it, or else what there is most seed of; from the store, and while you are there from your ship too
    if (P.crop) drive(sower, share, (i) => {
      if (P.g[i] >= 0) return
      const sown = ours.some((o) => plant(p, i, P.crop, o)) || ours.some((o) => plant(p, i, 'wild', o)) || plant(p, i, most(P.seeds), P)
      if (sown && P.feeding && S.research.botfeed) ours.some((o) => feed(p, i, o))
    })
    for (const b of utility) carry(P, b, (dt / R.haulTime) * (botSpeed() / R.bot) * (b.to === 'furnace' ? limp : share))
  }
  const most = (o) => KEYS.reduce((a, b) => (o[b] > o[a] ? b : a))
  const lane = (s) => {
    const l = Math.floor((s % PATH) / GRID.w), a = Math.floor(s % GRID.w)
    return { x: l % 2 ? GRID.w - 1 - a : a, y: l * 3 }
  }
  // a new mowing bot starts in the middle of the widest gap between the others, and a new sowing bot right behind the mowing bot whose ground is
  // bare for longest. (They are all as fast, so that is how they stay)
  function start(kind, { mower, sower }) {
    const ahead = (a, b) => (b - a + PATH) % PATH || PATH, before = (all, b) => Math.min(PATH, ...all.map((a) => ahead(a, b)))
    const from = kind === 'sower' && mower.length ? mower : kind === 'sower' ? sower : mower
    if (!from.length) return Math.floor(random() * PATH)
    const others = kind === 'sower' ? sower : mower, b = from.reduce((a, b) => (before(others, b) > before(others, a) ? b : a))
    return (b - (from === others ? before(others, b) / 2 : 2) + PATH) % PATH
  }
  // a utility bot takes grass from the store to its machine whenever that has not much left to do. go: how much of a trip it makes now
  function carry(P, b, go) {
    while (go > 1e-9) {
      if (!b.load && b.x === 0) {
        const key = b.grass === 'any' ? most(P.grass) : b.grass
        if (!(P.grass[key] >= 1) || !fits(b.to, key, P) || busy(b.to, P) >= R.ahead) return
        b.load = { key, n: Math.min(P.grass[key], haul()) }
        P.grass[key] -= b.load.n
      }
      const d = Math.min(go, (b.load ? 0.5 : 1) - b.x)
      go -= d
      b.x += d
      if (b.load && b.x >= 0.5 - 1e-9) {
        const { key, n } = b.load
        if (fits(b.to, key, P)) insert(b.to, key, n, P)
        else P.grass[key] += n // (there is no room for it after all)
        Object.assign(b, { load: null, x: 0.5 })
      } else if (b.x >= 1 - 1e-9) b.x = 0
    }
  }

  // ---- moving things between your ship and the planet you are on ------------------------------------------
  // out: from the planet to your ship, or the other way. n of one thing, or of everything of a kind; of seed that leaves what the bots there sow
  function move(out, kind, key, n = Infinity) {
    const P = S.planets[S.at], [from, to] = out ? [P, S] : [S, P]
    if (S.travel || !P) return false
    let some = false
    for (const [k, id] of GOODS) {
      if (k !== kind || (key !== undefined && id !== key)) continue
      const most = kind === 'energy' && !out ? capacity(S.at) - P.energy : Infinity, left = kind === 'seeds' && key === undefined && out ? keeps(S, S.at, k, id) : 0
      const take = Math.min(n, most, amount(from, k, id) - left)
      if (!(take > 0)) continue
      put(from, k, id, -take)
      put(to, k, id, take)
      if (kind === 'seeds') S.found[id] = true
      some = true
    }
    return some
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
  const baseCost = (id, p = S.at) => scale(BASE[id].cost, S.tune.cost * (BASE[id].up ?? 1) ** (S.planets[p]?.built[id] ?? 0))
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
  const baseFull = (id, p = S.at) => (S.planets[p]?.built[id] ?? 0) >= BASE[id].max
  function build(id) {
    const b = BUILD[id], P = S.planets[S.at]
    if (full(id) || !open(b.needs) || ((b.here || SHIPS[id]) && S.travel) || !pay(buildCost(id))) return false
    S.built[id]++
    if (SHIPS[id]) S.ships.push(craft(id, S.at, S.auto))
    else if (id === 'utility') P.bots.utility.push({ grass: 'any', to: ['furnace', 'extractor', 'composter'].find((m) => P.built[m] && !P.bots.utility.some((o) => o.to === m)) ?? 'furnace', x: 0, load: null }) // (the first machine without one)
    else if (b.here) P.bots[id].push(start(id, P.bots))
    log(`Built ${b.name}${b.here ? ` on ${PLANETS[S.at].name}` : ''}`, true)
    return true
  }
  // builds one of BASE on the planet you are on
  function settle(id) {
    const b = BASE[id]
    if (S.travel || baseFull(id) || !open(b.needs) || !pay(baseCost(id))) return false
    S.planets[S.at].built[id]++
    log(`Built ${b.name} on ${PLANETS[S.at].name}`, true)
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
    S.travel = { left: R.trip } // (loads for you that are under way follow)
    fleet.depart()
    return true
  }
  function arrive() {
    S.travel = null
    if (!S.planets[S.at]) land(S.at)
  }

  if (!S.planets[0]) land(0)
  return {
    S, fx, step, mow, sow, pack: () => pack(S), clock, weather, sunlight, growth, lane, log,
    has, lacks, open, reachable, research, build, full, settle, baseFull, unlock, travel, researchCost, researchTime, researched, buildCost, baseCost, unlockCost, travelCost,
    enqueue, dequeue, fits, secondsLeft, busy, speedOf, count, move, capacity, furnaceRate, extractorRate, composterRate, compostUse, feeds, botSpeed, haul, solarPower, seedChance, lifeUse, natives,
    flights: fleet.flights, order: fleet.order, steer: fleet.steer, want: fleet.want,
    net: (o = S) => Object.values(o.rates).reduce((a, b) => a + b, 0),
  }
}
