// The planet you are on: the paint game (paint/), in a frame. It draws the cells sim.js holds, and turns strokes on it into
// mowing and sowing. All that the two say to each other goes through here; the paint game's side of it is paint/src/hosted.js.
import { GRID, KEYS, PLANETS, RULES } from './data.js'

// each planet's map in the paint game
const MAPS = { meadow: 'meadow', stream: 'stream', marsh: 'marsh', snow: 'snow', dunes: 'desert', volcano: 'volcano' }
// the weathers of every map there, and which of a planet's three (in the order they have in data.js) each one counts as. The first
// of each is how that one is shown. (Four maps are no planet's: they can be tried out under the planet you are on)
const WEATHERS = {
  meadow: { clear: 0, drizzle: 1, light: 1, rain: 1, downpour: 2 },
  stream: { after: 0, rain: 1, drizzle: 1, downpour: 2 },
  marsh: { after: 0, rain: 1, drizzle: 1, downpour: 2 },
  snow: { clear: 0, snowfall: 1, flurries: 1, blizzard: 2 },
  desert: { calm: 0, breezy: 0, drizzle: 0, rain: 0, downpour: 0, haze: 1, storm: 2 },
  volcano: { calm: 0, breezy: 0, ashfall: 1, eruption: 2 },
  exotic: { calm: 0, breezy: 0, haze: 1, storm: 2 },
  pink: { calm: 0, breezy: 0, haze: 1, storm: 2 },
  beach: { calm: 0, breezy: 0, shower: 1, storm: 2 },
  basalt: { calm: 0, breezy: 0, shower: 1, storm: 2 },
}
// the hour of its day at each point of a planet's (sim.clock): dawn, day, dusk and night each fall where the light does
const HOURS = [[0, 5.5], [0.1, 8], [0.52, 17.5], [0.62, 20.5], [1, 29.5]]
function hourAt(f) {
  const i = Math.max(1, HOURS.findIndex(([x]) => f <= x)), [a, x] = HOURS[i - 1], [b, y] = HOURS[i]
  return (x + ((y - x) * (f - a)) / (b - a)) % 24
}
function pointAt(hour) { // (the other way round)
  const h = hour < HOURS[0][1] ? hour + 24 : hour
  const i = Math.max(1, HOURS.findIndex(([, y]) => h <= y)), [a, x] = HOURS[i - 1], [b, y] = HOURS[i]
  return a + ((b - a) * (h - x)) / (y - x)
}
const PACE = 1440 / RULES.day // hours a minute: how fast a planet's day goes by
const SPEEDS = [1, 4, 16, 60]
const GIFT = 100 // seeds that come with a grass picked in the paint game's own list
const JUMP = 20 // s the run may go on between two frames before the field is laid afresh, and not grown on
const LAND = 3000 // ms between two looks at what the land can hold (the Volcano's magma rises and falls)

// tool: { sowing(), sow(on), speed(x) }: which tool the hand has, and what sets that and the speed
export function createField(box, sim, tool) {
  const frame = document.createElement('iframe')
  frame.className = 'field away'
  frame.title = 'The field. Drag to mow or sow, right-drag to turn, scroll to zoom.'
  frame.allow = 'autoplay'
  frame.src = `field.html?hosted&map=${MAPS[PLANETS[sim().S.at].key]}&brush=${RULES.brush}&pace=${PACE}`
  let host = null, failed = false
  let run = null, at = -1, laid = false // whose run, which planet, and whether its grass has been laid out
  let t = 0, looked = 0, shown = null, changes = [], speedNow = 1
  let other = null // a map that isn't the planet's own, to try it out: { map, at: the planet, ground: what its own land can hold }
  let picked = null // the weather picked by hand

  const mapOf = (p) => other?.map ?? MAPS[PLANETS[p].key]
  function weatherOf(p) {
    const all = WEATHERS[mapOf(p)], i = sim().S.planets[p]?.weather ?? 0
    return sim().held(p) && all[picked] === i ? picked : Object.keys(all).find((k) => all[k] === i)
  }
  // seconds each grass takes there, at the speed the grass's clock counts in (the weather and the growth slider are in that)
  const growOf = (p) => Object.fromEntries(KEYS.map((k) => [k, sim().S.tune.growth / sim().growth(k, p)]))

  frame.addEventListener('load', () => {
    host = frame.contentWindow.__host ?? null
    failed = !host
    if (!host) return
    run = null
    host.setup({ n: GRID.w, kinds: KEYS, speeds: SPEEDS })
    host.onmow = (x, y, r) => { sim().mow(x, y, x, y, r); gather(true) }
    host.onsow = (x, y, r) => { sim().sow(x, y, x, y, r); gather(true) }
    host.ask = (what, value) => ASK[what](value)
    // the keys go to the tool, whichever of the two has them (and A and D turn the field)
    const w = frame.contentWindow
    w.addEventListener('keydown', panels, true)
    for (const type of ['keydown', 'keyup']) w.addEventListener(type, (e) => {
      if (e.target.closest?.('input, select')) return
      if (e.key === ' ') e.preventDefault()
      document.body.dispatchEvent(new KeyboardEvent(type, { key: e.key, repeat: e.repeat, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, bubbles: true }))
    })
    w.addEventListener('blur', () => { if (!document.hasFocus()) dispatchEvent(new Event('blur')) })
  })
  // Tab: all of the paint game's own HUD and settings over the field, wherever the keys are (Shift+Tab still goes from button to button)
  function panels(e) {
    if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) host?.show()
  }
  addEventListener('keydown', panels, true)
  for (const type of ['keydown', 'keyup']) addEventListener(type, (e) => {
    const key = e.key.toLowerCase()
    if (type === 'keydown' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input, select')) host?.press(key)
    if ((key === 'a' || key === 'd') && !(type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, select')))) host?.key(key, type === 'keydown')
  })
  addEventListener('blur', () => host?.letGo())
  // (the browser holds all sound back until the page is first used, wherever that is)
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => frame.contentWindow?.dispatchEvent(new Event('pointerup')), { capture: true, passive: true })
  box.append(frame)

  // What sim.js has done to its cells since the last look. What the hand mows, the paint game has cut itself, along its stroke
  function gather(hand) {
    const { S, fx } = sim(), P = S.planets[S.at], list = fx.splice(0)
    if (!laid || S.travel) return
    for (const { i, cut } of list) {
      const k = P.sp[i]
      if (!cut || k !== shown[i]) changes.push({ i, k, how: cut ? 'stray' : 'sow', hand })
      else if (!hand) changes.push({ i, k, how: 'cut' })
      shown[i] = k
    }
  }
  function look(now) {
    looked = now
    const was = sim().S.planets[at]?.ground, ground = host.ground()
    if (!was || ground.some((g, i) => g !== was[i])) sim().surveyed(at, ground)
  }
  // a planet's map is opened, and its land looked at before its grass is laid out on it
  function open(p) {
    at = p
    laid = false
    host.open(mapOf(p), weatherOf(p), growOf(p))
    look(performance.now())
  }
  function leaveOther() {
    if (other?.ground) sim().surveyed(other.at, other.ground)
    other = null
  }
  // what is asked for in the paint game's own HUD and settings
  const ASK = {
    map(name) {
      const s = sim(), p = PLANETS.findIndex((pl) => MAPS[pl.key] === name)
      if (name === mapOf(s.S.at) && !s.S.travel) return
      leaveOther()
      if (p < 0) {
        if (s.S.travel) s.go(s.S.at)
        other = { map: name, at: s.S.at, ground: s.S.planets[s.S.at].ground }
        return open(s.S.at)
      }
      open(p)
      if (p !== s.S.at || s.S.travel) s.go(p)
    },
    weather(key) {
      const s = sim(), p = s.S.at
      if (!s.S.planets[p]) return
      picked = key || null
      if (key) s.setWeather(p, WEATHERS[mapOf(p)][key])
      else s.freeWeather(p)
    },
    hour(h) { sim().setDay(sim().S.at, pointAt(h)) },
    pace(x) { sim().setPace(x / PACE) },
    speed() { tool.speed(SPEEDS[(SPEEDS.indexOf(speedNow) + 1) % SPEEDS.length]) },
    sow(on) { tool.sow(on) },
    seed(k) { sim().grant(k, GIFT); sim().S.armed = k; tool.sow(true) },
    clear() { if (!sim().S.travel) { sim().clear(sim().S.at); laid = false } },
  }
  // bots drive on between two cells, and up one lane and down the next (as sim.lane)
  function bots(P) {
    return ['mower', 'sower'].flatMap((kind) => P.bots[kind].map((s) => {
      const l = Math.floor(s / GRID.w), a = s % GRID.w, back = l % 2 === 1
      return { kind, x: back ? GRID.w - a : a, y: l * 3 + 1.5, back }
    }))
  }

  return {
    get ready() { return !!host },
    get failed() { return failed },
    // whether the paint game's own HUD is there
    get ui() { return !!host?.shown },
    // the cell under the pointer
    over() { return host && laid ? host.over() : -1 },
    draw(now, { speed, paused }) {
      if (!host) return
      const s = sim(), { S } = s
      if (s !== run || S.at !== at) {
        // another run, or off to another planet: its land is made ready while the ship is on its way
        if (s === run) leaveOther()
        else other = null
        run = s
        open(S.at)
      }
      speedNow = speed
      const P = S.planets[at], away = !!S.travel
      frame.classList.toggle('away', away)
      if (away || !laid || S.t - t > JUMP) {
        s.fx.length = changes.length = 0
        t = S.t
        if (away) laid = false
        else {
          host.lay(P.sp, P.g)
          shown = P.sp.slice()
          laid = true
        }
      }
      if (laid) gather(false)
      if (laid && now - looked > LAND) look(now)
      host.run({ grown: away ? 0 : (S.t - t) * s.weather(at).grow * S.tune.growth, hour: hourAt(s.clock(at).f), pace: s.pace * PACE, weather: away ? null : weatherOf(at), held: !away && s.held(at), speed, paused, sowing: tool.sowing(), armed: S.armed, bots: away ? [] : bots(P) })
      t = S.t
      host.change(changes)
      changes = []
    },
  }
}
