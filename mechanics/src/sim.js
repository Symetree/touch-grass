// The rules, without a page: a run is one plain state (sim.S) that step() moves on. Numbers are in data.js.
//
//   mow → grass + seeds + rare drops → a batch in the furnace's queue (energy) or the extractor's (elements) → research and building
//
// Everything mown is kept in one inventory (S.grass). It only burns or is extracted once it is queued.
//
// At zero energy nothing is lost: life support is served first, so bots, extractor and conveyor ships only run on
// what is left over. Mowing, sowing and the furnace never need energy, so there is always a way back.
import { GRID, RULES as R, TUNE, SPECIES, KEYS, PLANETS, ELEMENTS, DROPS, RESEARCH, BUILD, UNLOCK_SEEDS, STARTER } from './data.js'

const N = GRID.w * GRID.h, LANES = Math.ceil(GRID.h / 3), PATH = LANES * GRID.w
const WILD = 0, SOLAR = KEYS.indexOf('solar')
const zeros = (keys) => Object.fromEntries(keys.map((k) => [k, 0]))
const natives = PLANETS.map((p) => KEYS.filter((k) => SPECIES[k].home === p.key))
const STRAY = [8, 3, 1, 0.4] // how likely each rarity is among the strays

export function createSim({ seed = 1, saved = null } = {}) {
  let S = saved ? unpack(saved) : fresh(seed)
  const survey = {} // by planet, what its cells can hold, once the page has seen its land: 0 nothing (water, magma, rock), 1 only what is sown there, 2 grass. Without it all of them hold grass
  const fx = [] // cells just cut or sown on the planet in view, for the page: { i, cut }
  let flow = {} // energy by source since the last second
  const held = {} // by planet, whether its weather stays as it is (set by hand: setWeather)
  let pace = 1 // how fast the days go by (0: the hour is held)

  function fresh(seed) {
    return {
      t: 0, sun: 0, rng: seed >>> 0, energy: R.startEnergy, at: 0, travel: null, armed: 'fescue',
      grass: zeros(KEYS), seeds: zeros(KEYS), el: zeros(Object.keys(ELEMENTS)), drops: zeros(Object.keys(DROPS)),
      found: {}, unlocked: { wild: true },
      furnace: [], extractor: [], // their queues, the first being worked on: { key, n: how much grass, done: how much of it so far }
      built: zeros(Object.keys(BUILD)), research: zeros(Object.keys(RESEARCH)),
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
  // a planet's own grass, as it stands before anyone has been there
  function cover(p) {
    const sp = new Uint8Array(N), g = new Float32Array(N)
    for (let i = 0; i < N; i++) g[i] = 0.4 + 0.6 * random()
    for (const k of natives[p]) { // its own grasses stand in patches, fewer the rarer
      const rare = SPECIES[k].rarity
      for (let n = 0; n < 5 - rare; n++) {
        let cx = random() * GRID.w, cy = random() * GRID.h
        const r = 3.2 - 0.5 * rare, wet = () => survey[p]?.[Math.floor(cy) * GRID.w + Math.floor(cx)] === 0
        for (let tries = 0; tries < 30 && wet(); tries++) { cx = random() * GRID.w; cy = random() * GRID.h }
        disc(cx, cy, r, (i) => { sp[i] = KEYS.indexOf(k) })
      }
    }
    return { sp, g }
  }
  function land(p) {
    S.planets[p] = { ...cover(p), ground: survey[p] ?? null, weather: 0, spell: 60, crop: null, bots: { mower: [], sower: [] }, ships: 0, depot: { grass: {}, seeds: {}, drops: {} } }
    log(`Landed on ${PLANETS[p].name}`, true)
  }
  function disc(cx, cy, r, visit) {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(GRID.h - 1, cy + r); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(GRID.w - 1, cx + r); x++) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) visit(y * GRID.w + x)
      }
    }
  }
  function surveyed(p, ground) {
    survey[p] = ground
    if (S.planets[p]) S.planets[p].ground = ground
  }
  const here = (p) => S.at === p && !S.travel
  const whole = (x) => x - Math.floor(x), dayAt = (p) => S.t / R.day + p * 0.17 + 0.1 // (S.sun: how far the days have been moved on by hand)
  function clock(p) {
    const f = whole(dayAt(p) + S.sun)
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
    if (k === SOLAR || grown < 0.15 || P.ground?.[i] === 0 || (P.ground?.[i] === 1 && k === WILD)) return
    gain(p, 'grass', key, grown ** 1.4) // (cut early, it gives less than its height)
    S.cutTotal++
    if (random() < R.seedChance * S.tune.seed * grown ** 3) gain(p, 'seeds', key, 1)
    if (grown >= R.ripe) {
      for (const [d, { name, chance, when }] of Object.entries(DROPS)) {
        if ((when.species && when.species !== key) || (when.phase && when.phase !== ctx.phase) || (when.weather && when.weather !== ctx.tag)) continue
        if (random() < chance * S.tune.drop) { gain(p, 'drops', d, 1); log(`Found: ${name}`) }
      }
    }
    P.g[i] = 0
    if (k === WILD && random() < R.stray) P.sp[i] = KEYS.indexOf(pick(natives[p], (n) => STRAY[SPECIES[n].rarity]))
    if (here(p)) fx.push({ i, cut: true })
  }
  function plant(p, i, key) {
    const P = S.planets[p], k = KEYS.indexOf(key)
    if (P.sp[i] === k || P.ground?.[i] === 0 || !(S.seeds[key] >= 1)) return
    S.seeds[key]--
    P.sp[i] = k
    P.g[i] = 0
    if (here(p)) fx.push({ i, cut: false })
  }
  const around = (p) => ({ phase: clock(p).phase, tag: weather(p).tag })
  // a stroke of the hand tool from one point to another (in cells)
  function stroke(ax, ay, bx, by, visit, r = R.brush) {
    if (S.travel) return
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.7))
    for (let s = 1; s <= n; s++) disc(ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n, r, visit)
  }
  const mow = (ax, ay, bx = ax, by = ay, r) => { if (!S.travel) { const ctx = around(S.at); stroke(ax, ay, bx, by, (i) => cut(S.at, i, ctx), r) } }
  const sow = (ax, ay, bx = ax, by = ay, r) => { if (S.unlocked[S.armed]) stroke(ax, ay, bx, by, (i) => plant(S.at, i, S.armed), r) }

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
  const lifeUse = () => (R.life + R.lifePerPlanet * (S.planets.filter(Boolean).length - 1)) * S.tune.life
  // ---- the furnace's and the extractor's queues ------------------------------------------------------------
  const speedOf = (machine, key) => (machine === 'furnace' ? furnaceRate() : R.extractor) / R.slow[SPECIES[key].rarity] // grass/s
  // whether another batch of this grass fits (it joins the last one, if that is the same grass)
  const room = (machine, key) => (machine === 'furnace' || S.built.extractor > 0) && !SPECIES[key].solar && (S[machine].length < R.queue || S[machine].at(-1).key === key)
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
    if (pace !== 1) S.sun = whole(S.sun + ((pace - 1) * dt) / R.day)
    if (S.travel && (S.travel.left -= dt) <= 0) arrive()
    let suns = 0
    S.planets.forEach((P, p) => {
      if (!P) return
      if (!held[p] && (P.spell -= dt) <= 0) {
        const all = PLANETS[p].weather
        P.weather = all.indexOf(pick(all, (w) => w[1]))
        P.spell = R.spell[0] + (R.spell[1] - R.spell[0]) * random()
      }
      const w = weather(p), light = clock(p).light * w.sun, rate = KEYS.map((k) => growth(k, p) * w.grow * dt), { sp, g } = P
      let grown = 0
      for (let i = 0; i < N; i++) {
        const k = sp[i]
        if (g[i] < 1) g[i] = Math.min(1, g[i] + rate[k])
        else if (k === SOLAR) grown++
      }
      suns += grown * light
    })
    if (suns) make('Solargrass', suns * R.solar * S.tune.solar * dt)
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
      if (P.crop) drive(sower, (i) => { if (P.sp[i] !== SOLAR) plant(p, i, P.crop) })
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
  const open = (needs) => !needs || S.research[needs] > 0
  const researchCost = (id) => {
    const r = RESEARCH[id], c = scale(r.cost, S.tune.cost * (r.up ?? 1) ** S.research[id])
    c.drops = scale({ drops: r.cost.drops }, 1 + S.research[id]).drops // (finds: one more set each level, whatever the cost slider says)
    return c
  }
  const buildCost = (id) => scale(BUILD[id].cost, S.tune.cost * (BUILD[id].up ?? 1) ** S.built[id])
  const unlockCost = (k) => ({ seeds: { [k]: UNLOCK_SEEDS[SPECIES[k].rarity] } })
  const travelCost = (p) => (S.planets[p] ? { energy: R.fare * Math.abs(p - S.at) } : scale(PLANETS[p].open, S.tune.cost))

  function research(id) {
    const r = RESEARCH[id]
    if (S.research[id] >= r.max || !open(r.needs) || !pay(researchCost(id))) return false
    S.research[id]++
    if (id === 'solar') { S.unlocked.solar = S.found.solar = true; S.seeds.solar += 40 }
    log(`Researched ${r.name}${r.max > 1 ? ` ${S.research[id]}` : ''}`, true)
    return true
  }
  function build(id) {
    const b = BUILD[id], P = S.planets[S.at]
    if ((b.once && S.built[id]) || !open(b.needs) || (b.here && S.travel) || !pay(buildCost(id))) return false
    S.built[id]++
    if (id === 'ship') P.ships++
    else if (b.here) P.bots[id].push(Math.floor(random() * PATH))
    else if (id === 'solarseed') S.seeds.solar += 40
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

  // ---- by hand, for trying things out: none of it costs anything -------------------------------------------
  const setDay = (p, f) => { S.sun = whole(f - dayAt(p)) } // planet p's day at f (0 .. 1), and all the others' moved as far
  const setPace = (x) => { pace = x }
  const setWeather = (p, i) => { S.planets[p].weather = i; held[p] = true }
  function freeWeather(p) { held[p] = false; S.planets[p].spell = R.spell[0] }
  function go(p) { S.at = p; arrive() }
  function grant(k, n) { S.unlocked[k] = S.found[k] = true; S.seeds[k] = Math.max(S.seeds[k], n) }
  // the planet's grass as nobody had touched it, full-grown
  function clear(p) { Object.assign(S.planets[p], cover(p)); S.planets[p].g.fill(1); if (here(p)) fx.length = 0 }

  // ---- saving ----------------------------------------------------------------------------------------------
  function pack() {
    return JSON.stringify({ ...S, w: GRID.w, planets: S.planets.map((P) => P && { ...P, sp: [...P.sp], ground: P.ground && [...P.ground], g: Array.from(P.g, (v) => Math.floor(v * 1000)) }) })
  }
  function unpack(text) {
    const d = JSON.parse(text), base = fresh(1)
    for (const k of ['grass', 'seeds', 'el', 'drops', 'built', 'research', 'tune']) d[k] = { ...base[k], ...d[k] } // (what data.js has since gained)
    for (const m of ['furnace', 'extractor']) if (!Array.isArray(d[m])) d[m] = [] // (runs saved before there were queues)
    delete d.use
    const w = d.w ?? 64, h = N / w // (runs saved while the field was 64 by 36: as many cells, in another shape)
    const from = (a) => (w === GRID.w ? a : a.map((_, i) => a[Math.floor(((Math.floor(i / GRID.w) + 0.5) * h) / GRID.h) * w + Math.floor((((i % GRID.w) + 0.5) * w) / GRID.w)]))
    delete d.w
    d.planets = d.planets.map((P) => {
      if (!P) return null
      if (P.sp.length !== N) throw new Error('saved with another grid size')
      return { ...P, sp: Uint8Array.from(from(P.sp)), g: Float32Array.from(from(P.g), (v) => v / 1000), ground: P.ground ? Uint8Array.from(from(P.ground)) : null }
    })
    return { ...base, ...d }
  }

  if (!S.planets[0]) land(0)
  return {
    get S() { return S }, fx, step, mow, sow, surveyed, pack, clock, weather, growth, lane, log,
    has, open, reachable, research, build, unlock, travel, researchCost, buildCost, unlockCost, travelCost,
    enqueue, dequeue, room, secondsLeft, speedOf, furnaceRate, botSpeed, lifeUse, natives,
    setDay, setPace, setWeather, freeWeather, go, grant, clear, get pace() { return pace }, held: (p) => !!held[p],
    net: () => Object.values(S.rates).reduce((a, b) => a + b, 0),
  }
}
