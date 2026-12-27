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

const N = GRID.w * GRID.h, LANES = Math.ceil(GRID.h / 3), PATH = LANES * GRID.w
const WILD = 0
const BARE = -1 // the growth (P.g) of a cell with nothing in it; P.sp is then what last stood there
const zeros = (keys) => Object.fromEntries(keys.map((k) => [k, 0]))
const natives = PLANETS.map((p) => KEYS.filter((k) => SPECIES[k].home === p.key))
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
    S.planets[p] = { sp, g, fed: new Uint8Array(N), weather: 0, spell: 60, crop: null, feeding: false, bots: { mower: [], sower: [] }, ships: 0, panels: 0, depot: { grass: {}, seeds: {}, drops: {} } }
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
  const lifeUse = () => (R.life + R.lifePerPlanet * (S.planets.filter(Boolean).length - 1)) * S.tune.life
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
    let suns = 0
    S.planets.forEach((P, p) => {
      if (!P) return
      if ((P.spell -= dt) <= 0) {
        const all = PLANETS[p].weather
        P.weather = all.indexOf(pick(all, (w) => w[1]))
        P.spell = R.spell[0] + (R.spell[1] - R.spell[0]) * random()
      }
      const w = weather(p), light = clock(p).light * w.sun, rate = KEYS.map((k) => growth(k, p) * w.grow * dt), { sp, g, fed } = P
      for (let i = 0; i < N; i++) {
        if (g[i] >= 1 || g[i] < 0) continue
        g[i] = Math.min(1, g[i] + rate[sp[i]] * (fed[i] ? R.feed : 1))
        if (fed[i] && g[i] >= 1) fed[i]--
      }
      suns += P.panels * light
    })
    if (suns) make('Solar panels', suns * R.solar * S.tune.solar * dt)
    run('furnace', dt, (k, n) => {
      const e = SPECIES[k].fuel * S.tune.fuel, bio = S.research.biofuel ? Math.min(n, S.el.C / R.biofuelC) : 0
      S.el.C = Math.max(0, S.el.C - bio * R.biofuelC)
      if (bio) make('Biofuel', bio * e * R.biofuel)
      if (n > bio) make('Furnace', (n - bio) * e)
      return n
    })
    spend('Life support', lifeUse() * dt)
    S.planets.forEach((P, p) => { if (P) work(P, p, dt) })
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
  // bots drive up and down lanes three cells wide; conveyor ships empty the depot
  function work(P, p, dt) {
    const { mower, sower } = P.bots, n = mower.length + sower.length
    if (n) {
      const go = spend('Bots', n * R.botUse * dt) * botSpeed() * dt, ctx = around(p)
      const drive = (bots, visit) => bots.forEach((from, b) => {
        const to = from + go
        for (let s = Math.floor(from) + 1; s <= to; s++) {
          const { x, y } = lane(s)
          for (let dy = 0; dy < 3 && y + dy < GRID.h; dy++) visit((y + dy) * GRID.w + x)
        }
        bots[b] = to % PATH
      })
      drive(mower, (i) => { if (P.g[i] >= R.ripe) cut(p, i, ctx) })
      if (P.crop) drive(sower, (i) => {
        const sown = plant(p, i, P.crop) || plant(p, i, 'wild') // (Wild where there was no seed of the crop)
        if (sown && P.feeding && S.research.botfeed) feed(p, i) // (out of the ship's fertilizer, wherever they are)
      })
    }
    if (P.ships && !here(p)) {
      let room = spend('Conveyor ships', P.ships * R.shipUse * dt) * P.ships * R.ship * dt
      if (room > 0) unload(P, room)
    }
  }
  const lane = (s) => {
    const l = Math.floor((s % PATH) / GRID.w), a = Math.floor(s % GRID.w)
    return { x: l % 2 ? GRID.w - 1 - a : a, y: l * 3 }
  }
  // grass takes the room there is; seeds and finds are light and come along
  function unload(P, room = Infinity) {
    const { grass, seeds, drops } = P.depot
    for (const k in grass) {
      const n = Math.min(room, grass[k])
      grass[k] -= n; S.grass[k] += n; room -= n
    }
    for (const k in seeds) { if (seeds[k]) S.found[k] = true; S.seeds[k] += seeds[k]; seeds[k] = 0 }
    for (const k in drops) { S.drops[k] += drops[k]; drops[k] = 0 }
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
  function build(id) {
    const b = BUILD[id], P = S.planets[S.at]
    if ((b.once && S.built[id]) || !open(b.needs) || (b.here && S.travel) || !pay(buildCost(id))) return false
    S.built[id]++
    if (id === 'ship') P.ships++
    else if (id === 'panel') P.panels++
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
    S.travel = { left: R.trip }
    return true
  }
  function arrive() {
    S.travel = null
    if (!S.planets[S.at]) land(S.at)
    unload(S.planets[S.at])
  }

  // ---- saving ----------------------------------------------------------------------------------------------
  function pack() {
    return JSON.stringify({ ...S, planets: S.planets.map((P) => P && { ...P, sp: [...P.sp], fed: [...P.fed], g: Array.from(P.g, (v) => Math.floor(v * 1000)) }) })
  }
  // a run saved while there was Solargrass, the last grass of 19: every 40 cells or seeds of it, as they were sold, are now a panel
  function panelled(d) {
    const all = d.planets.filter(Boolean)
    for (const P of all) {
      P.panels = Math.ceil(P.sp.filter((k) => k === 18).length / 40)
      P.sp = P.sp.map((k) => (k === 18 ? WILD : k))
      if (P.crop === 'solar') P.crop = null
    }
    const P = d.planets[d.at] ?? all[0]
    P.panels += Math.ceil(d.seeds.solar / 40)
    for (const o of [d.grass, d.seeds, d.found, d.unlocked]) delete o.solar
    delete d.built.solarseed
    delete d.rates.Solargrass
    d.built.panel = all.reduce((n, P) => n + P.panels, 0)
    if (d.armed === 'solar') d.armed = 'wild'
  }
  function unpack(text) {
    const d = JSON.parse(text), base = fresh(1)
    if ('solar' in d.seeds) panelled(d)
    for (const k of ['grass', 'seeds', 'el', 'drops', 'built', 'research', 'tune']) d[k] = { ...base[k], ...d[k] } // (what data.js has since gained)
    for (const m of ['furnace', 'extractor', 'composter']) if (!Array.isArray(d[m])) d[m] = [] // (runs saved before there were queues)
    delete d.use
    d.planets = d.planets.map((P) => {
      if (!P) return null
      if (P.sp.length !== N) throw new Error('saved with another grid size')
      return { panels: 0, feeding: false, ...P, sp: Uint8Array.from(P.sp), fed: Uint8Array.from(P.fed ?? { length: N }), g: Float32Array.from(P.g, (v) => v / 1000) }
    })
    return { ...base, ...d }
  }

  if (!S.planets[0]) land(0)
  return {
    get S() { return S }, fx, step, mow, sow, pack, clock, weather, growth, lane, log,
    has, lacks, open, reachable, research, build, unlock, travel, researchCost, researchTime, researched, buildCost, unlockCost, travelCost,
    enqueue, dequeue, room, secondsLeft, speedOf, furnaceRate, composterRate, compostUse, feeds, botSpeed, lifeUse, natives,
    net: () => Object.values(S.rates).reduce((a, b) => a + b, 0),
  }
}
