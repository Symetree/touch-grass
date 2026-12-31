// What a place sounds like. The long sounds of sounds/ambience that belong to a map go on together, each as loud as the hour
// and the weather have it: rain when it rains, crickets after dusk. The first of each map is its own air, and never stops.
//
// Several at once stay apart, and don't blur into one:
//   each keeps to a stretch of its own, from low to high (LAYERS): the lows, where sounds turn to mud, belong to one of them at a time
//   what one would cover makes way for it: birds and crickets are silent in the rain, and the meadow's air sinks under it
//   however many there are, they are never louder together than MOST
//   and they step back under the music (sound.js)
//
// Now and then something calls (sounds/calls): one at a time, at random, near or far.
import { amp } from './sound.js'

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t

// dB: how loud at its full, against what every file is brought to (sound.js: LEVEL); low, high: what is let through of it
// (Hz); sway: how far it comes and goes by itself; of: the file it is, where that has another name (heard through other ears: a fall far below is a downpour with its highs gone)
export const LAYERS = {
  meadow: { dB: -8.5, low: 560, high: 11000, sway: 0.1 },
  wind: { dB: -9, low: 130, high: 5000, sway: 0.35 },
  birds: { dB: -12, low: 1800, sway: 0.2 },
  crickets: { dB: -14, low: 2600, sway: 0.15 },
  snowfield: { dB: -5, low: 130, high: 6000, sway: 0.25 },
  gale: { dB: -3, low: 90, high: 5000, sway: 0.25 },
  dunes: { dB: -8, low: 120, high: 3000, sway: 0.3 },
  sand: { dB: -10, low: 2200, sway: 0.35 },
  marsh: { dB: -9, low: 220, high: 8000, sway: 0.1 },
  'marsh-birds': { dB: -11, low: 1500 },
  frogs: { dB: -15, low: 900, high: 7000, sway: 0.3 },
  stream: { dB: -7, low: 160, high: 9000 },
  fall: { of: 'downpour', dB: -5, low: 80, high: 2400, sway: 0.08 },
  rain: { dB: -7, low: 800 },
  downpour: { dB: -3, low: 190, high: 10000, sway: 0.1 },
  volcano: { dB: -7, low: 180, high: 3500, sway: 0.1 },
  rumble: { dB: -9, low: 35, high: 130, sway: 0.3 },
  eruption: { dB: -4, low: 220, high: 4500, sway: 0.2 },
  fire: { dB: -9, low: 500, high: 9000 },
  beach: { dB: -8, low: 260, high: 9000, sway: 0.1 },
  surf: { dB: -5, low: 70, high: 3200, sway: 0.15 },
  basalt: { dB: -7, low: 320, high: 7000, sway: 0.12 },
  floes: { dB: -10, low: 240, high: 5200, sway: 0.2 },
}
const MOST = -2.5 // dB, all of them together

// How things stand, by ear. a: what the game says (main.js: listen): map, hour; wind (1 a fresh breeze .. 2.4 a storm), rain
// (0.15 a drizzle .. 1.2 a downpour), snow falling, sand drifting (drift) and flying (grains), ash falling; on the two Streams and the
// Volcano how fast it runs (flow), and there the sparks (embers), the heat and the tufts on fire (fire); on the Beach and the Exotic Beach
// how rough the sea is (surf: 0 calm .. 1 a storm); at the Rocky Falls how far one is turned to the gorge (gorge: 0 .. 1)
export function byEar(a) {
  const h = a.hour, wet = smooth(0.04, 0.45, a.rain)
  return {
    ...a, wet, dry: 1 - 0.95 * wet,
    breeze: smooth(0.2, 1.8, a.wind), storm: smooth(1.15, 2.2, a.wind),
    // the birds are loudest in the hour round sunrise (6:00), and sing a little more again before it sets (19:00)
    birds: smooth(4.4, 5.6, h) * (1 - smooth(18.8, 20.2, h)) * (0.45 + 0.55 * (1 - smooth(7, 10, h)) + 0.25 * smooth(16.5, 18.2, h)),
    night: Math.max(smooth(18.9, 20.8, h), 1 - smooth(4.2, 5.4, h)),
  }
}

// What is heard where. air: the layers, each 0 .. 1 of its full; calls: what calls there, and how often (1: as often as it ever
// does). A map that is not here sounds as the Meadow does
export const PLACES = {
  meadow: {
    air: (s) => ({ meadow: 1 - 0.55 * s.wet, wind: s.breeze * (1 - 0.5 * s.wet), birds: s.birds * s.dry, crickets: s.night * s.dry }),
    calls: (s) => ({ songbird: s.birds * s.dry, owl: s.night * s.dry }),
  },
  // (falling snow takes the edge off everything)
  snow: {
    air: (s) => ({ snowfield: (1 - 0.65 * s.storm) * (1 - 0.3 * smooth(0.05, 0.6, s.snow)) * (0.8 + 0.4 * s.breeze), gale: s.storm }),
    calls: (s) => ({ ice: 1 - s.storm, raven: 0.7 * (1 - s.night) * (1 - s.storm), owl: 0.6 * s.night * (1 - s.storm) }),
  },
  desert: {
    air: (s) => ({ dunes: (0.8 + 0.35 * s.breeze) * (1 - 0.8 * s.storm) * (1 - 0.6 * s.wet), gale: 0.7 * s.storm, sand: clamp(0.32 * s.drift + 0.6 * s.grains), crickets: 0.6 * s.night * s.dry * (1 - s.storm) }),
    calls: (s) => ({ poorwill: s.night * s.dry * (1 - s.storm), raven: 0.6 * (1 - s.night) * s.dry * (1 - s.storm) }),
  },
  // (frogs like the wet: they call by day too when it rains, till it pours)
  marsh: {
    air: (s) => ({ marsh: 1 - 0.45 * s.wet, 'marsh-birds': s.birds * s.dry, frogs: Math.max(s.night, 0.4 * smooth(0.03, 0.15, s.rain)) * (1 - 0.8 * smooth(0.5, 1.1, s.rain)), crickets: 0.4 * s.night * s.dry, wind: 0.6 * s.breeze * (1 - 0.6 * s.wet) }),
    calls: (s) => ({ blackbird: s.birds * s.dry, frog: Math.max(0.8 * s.night, 0.5 * smooth(0.03, 0.15, s.rain)) * (1 - smooth(0.5, 1, s.rain)), snipe: Math.max(s.night, 0.4 * s.birds) * s.dry }),
  },
  stream: {
    air: (s) => ({ stream: clamp(0.55 + 0.45 * s.flow, 0, 1.25) * (1 - 0.35 * s.wet), birds: 0.6 * s.birds * s.dry, crickets: 0.6 * s.night * s.dry, wind: 0.6 * s.breeze * (1 - 0.6 * s.wet) }),
    calls: (s) => ({ songbird: 0.7 * s.birds * s.dry, owl: 0.8 * s.night * s.dry }),
  },
  volcano: {
    air: (s) => ({ volcano: clamp(0.65 + 0.35 * s.flow, 0, 1.2) * (1 - 0.75 * s.heat), rumble: clamp(0.4 + 0.85 * s.heat), eruption: smooth(1.2, 4, s.embers), wind: 0.5 * s.breeze * (1 - 0.6 * s.heat), sand: clamp(0.12 * s.drift + 0.3 * s.ash), fire: s.fire }),
    calls: (s) => ({ raven: 0.4 * (1 - s.night) * (1 - s.heat) * (1 - 0.6 * s.ash) }),
  },
}
// (the Rocky Falls: the Stream's river, and under it the fall, which is let out as one turns to look over the edge)
PLACES.falls = {
  air: (s) => ({ ...PLACES.stream.air(s), stream: PLACES.stream.air(s).stream * (1 - 0.4 * s.gorge), fall: (0.36 + 0.64 * s.gorge) * clamp(0.75 + 0.25 * s.flow, 0, 1.2) }),
  calls: PLACES.stream.calls,
}
// (the Exotic Stream: a river with nothing round it but salt, so no birds on it; the salt blows as the Dunes' sand does)
PLACES.pink = {
  air: (s) => ({ stream: clamp(0.55 + 0.4 * s.flow, 0, 1.25) * (1 - 0.5 * s.storm), gale: 0.7 * s.storm, sand: clamp(0.25 * s.drift + 0.5 * s.grains), wind: 0.6 * s.breeze * (1 - s.storm), crickets: 0.5 * s.night * (1 - s.storm) }),
  calls: PLACES.desert.calls,
}
// (the Beach: the far surf, always, and over it the weight of a rough sea, which in a storm drowns the wind; the waves that are seen to come up the sand are heard one by one: wave)
PLACES.beach = {
  air: (s) => ({ beach: (1 - 0.45 * smooth(0.45, 1, s.surf)) * (1 - 0.35 * s.wet), surf: 0.12 + smooth(0.1, 1, s.surf), wind: 0.45 * s.breeze * (1 - s.storm) * (1 - 0.5 * s.wet), gale: 0.3 * s.storm, crickets: 0.4 * s.night * s.dry }),
  calls: (s) => ({ gull: (1 - s.night) * s.dry * (1 - s.storm) }),
}
PLACES.exotic = PLACES.desert // (the Exotic Dunes: wind over sand, there as here)
// (the Exotic Beach: deep water heaving against the foot of the stone, slapping into its joints and running out of them again, and the sea's weight under it the more
// the rougher it is; the swells that are seen to strike are heard one by one: surge. Nothing chirps out there)
PLACES.basalt = {
  air: (s) => ({ basalt: (1 - 0.4 * smooth(0.5, 1, s.surf)) * (1 - 0.35 * s.wet), surf: 0.1 + 0.95 * smooth(0.12, 1, s.surf), wind: 0.4 * s.breeze * (1 - s.storm) * (1 - 0.5 * s.wet), gale: 0.3 * s.storm }),
  calls: (s) => ({ gull: 0.7 * (1 - s.night) * s.dry * (1 - s.storm) }),
}
// (the Exotic Ice: small water among the floes, which knock on each other, and the wind over the snow; now and then the ice cracks, or a wall of it groans. In a blizzard
// there is little but the blizzard)
PLACES.ice = {
  air: (s) => ({ floes: (1 - 0.6 * s.storm) * (1 - 0.3 * smooth(0.05, 0.6, s.snow)), surf: 0.7 * smooth(0.12, 0.8, s.surf), wind: 0.5 * s.breeze * (1 - s.storm), gale: s.storm }),
  calls: (s) => ({ groan: 1 - 0.6 * s.storm, ice: 0.8 * (1 - s.storm), gull: 0.35 * (1 - s.night) * (1 - s.storm) * (1 - smooth(0.05, 0.4, s.snow)) }),
}
const placeOf = (map) => PLACES[map] ?? PLACES.meadow

// what is to be heard now: { layer: how loud (0 .. 1 of its full, less where there would be too much of everything) }
export function mix(a) {
  const s = byEar(a), k = placeOf(a.map).air(s)
  k.rain = Math.sqrt(smooth(0, 0.5, a.rain)) * (1 - 0.45 * smooth(0.6, 1.15, a.rain))
  k.downpour = smooth(0.3, 1.15, a.rain)
  let all = 0
  for (const name in k) all += (amp(LAYERS[name].dB) * k[name]) ** 2
  const fit = Math.min(1, amp(MOST) / Math.sqrt(all))
  for (const name in k) k[name] *= fit
  return k
}

// dB: as above, of one close by; gap: from .. to s between one and the next, where it calls as often as it does; far: how much softer
// (dB) and duller the farthest are; run: so many in a row, `every` s apart
export const CALLS = {
  songbird: { dB: -7, gap: [6, 18], far: 9 },
  blackbird: { dB: -8, gap: [8, 24], far: 9 },
  snipe: { dB: -12, gap: [25, 70], far: 8 },
  frog: { dB: -13, gap: [7, 22], far: 9 },
  owl: { dB: -11, gap: [22, 60], far: 8 },
  poorwill: { dB: -12, gap: [16, 45], far: 8, run: [3, 7], every: 1.42 },
  raven: { dB: -11, gap: [28, 75], far: 10 },
  ice: { dB: -11, gap: [24, 65], far: 6 },
  groan: { dB: -9, gap: [26, 70], far: 7 },
  gull: { dB: -14, gap: [15, 48], far: 9 },
  wave: { dB: -8 }, // (no gap: it comes when the wave does)
  surge: { dB: -9 }, // (and this when a swell strikes the stone)
  thunder: { dB: -2, gap: [16, 48], far: 9 },
}
// how often each calls now (0: not at all .. 1: as often as it does)
export function calling(a) {
  return { ...placeOf(a.map).calls(byEar(a)), thunder: smooth(0.75, 1.1, a.rain) }
}
const APART = 1.6 // s at least from one call to another's
const HOLD = 5 // s at most that a place is still heard after it is left, while the next one's air is loaded

export function createAmbience(sound, random = Math.random) {
  const layers = Object.fromEntries(Object.entries(LAYERS).map(([name, how]) => [name, sound.layer(`ambience/${how.of ?? name}`, how)]))
  const due = Object.fromEntries(Object.entries(CALLS).map(([name, c]) => [name, lerp(0.2, 0.8, random()) * (c.gap?.[0] ?? 0)])) // s to the next of each
  const rnd = ([a, b]) => lerp(a, b, random())
  let t = 0, since = 0, again = null, voices = [], held = HOLD, struck = 0

  // one call, from somewhere; or, in a run, the next from the same place
  function call(name, from = { pan: lerp(-0.85, 0.85, random()), off: random(), left: Math.round(rnd(CALLS[name].run ?? [1, 1])) }) {
    const c = CALLS[name], v = sound.play(`calls/${name}`, { bus: 'ambience', dB: c.dB - c.far * from.off, pan: from.pan, high: 15000 * (1 - 0.55 * from.off), vary: c.run ? 0.15 : 0.5 })
    voices = voices.filter((x) => sound.voices.has(x))
    if (v) voices.push(v)
    since = 0
    again = --from.left > 0 ? { name, from, in: c.every } : null
  }

  // once a frame, with how things stand (byEar)
  function update(dt, a) {
    t += dt
    struck -= dt
    const k = mix(a), [air] = Object.keys(k)
    // (come from another place: what was heard there goes on until this one's own air is loaded)
    if (held < HOLD) held = layers[air].level ? HOLD : held + dt
    let i = 0
    for (const name in layers) {
      const { sway = 0 } = LAYERS[name], own = i++
      if (held < HOLD && !k[name]) continue
      // (each in its own slow time, never the same twice)
      const breath = 1 + sway * (0.6 * Math.sin(t * (0.19 + 0.013 * own) + own * 2.1) + 0.4 * Math.sin(t * (0.077 + 0.007 * own) + own))
      layers[name].to((k[name] ?? 0) * breath, k[name] ? 1 : 0.6)
    }

    if (!sound.running) return
    since += dt
    if (again && (again.in -= dt) <= 0) call(again.name, again.from)
    const now = calling(a)
    for (const name in now) {
      if (now[name] < 0.02) continue
      due[name] -= dt * now[name]
      if (due[name] < 6) sound.load(`calls/${name}`)
      if (due[name] > 0 || since < APART || again) continue
      due[name] = rnd(CALLS[name].gap)
      call(name)
    }
  }
  // a wave comes up the sand near by, k large (about 1: a fresh breeze's); on a screen it breaks all along, so it is heard from the middle
  function wave(k) {
    const v = held < HOLD || !sound.running ? null : sound.play('calls/wave', { bus: 'ambience', dB: CALLS.wave.dB + 9 * Math.log2(clamp(k, 0.3, 2)) , pan: lerp(-0.3, 0.3, random()), high: 3500 + 7000 * Math.min(1, k), vary: 0.35 })
    if (!v) return
    voices = voices.filter((x) => sound.voices.has(x))
    voices.push(v)
  }
  // a swell strikes the stone, k hard (about 1: a fresh breeze's), at pan, off from here (0 .. 1: far). Somewhere along it one always does: only one every few
  // seconds is heard by itself, or they would run together into a roar
  function surge(k, pan = 0, off = 0) {
    if (struck > 0 || held < HOLD || !sound.running) return
    struck = lerp(1.9, 4.4, random())
    const v = sound.play('calls/surge', { bus: 'ambience', dB: CALLS.surge.dB + 9 * Math.log2(clamp(k, 0.3, 1.8)) - 8 * off, pan: 0.8 * pan, high: (3000 + 6500 * Math.min(1, k)) * (1 - 0.5 * off), vary: 0.45 })
    if (!v) return
    voices = voices.filter((x) => sound.voices.has(x))
    voices.push(v)
  }
  // off to another place: what calls here falls silent, and the air of the one fades into the other's (update)
  function leave() {
    held = 0
    for (const v of voices) v.hush()
    voices = []
    again = null
  }
  return { update, leave, call, wave, surge, layers, due }
}
