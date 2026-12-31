// The beat of a song, for the stars of the main menu to pulse to: when its drums are hit and how hard, and how loud it is. It is found in the file itself, so it holds for
// whatever song is put there. Its quiet parts have no such hits, and so the stars calm down in them.
const RATE = 11025 // samples a second: enough for drums
const STEP = 100 // moments a second
const LATE = 0.04 // s that a sound takes from the player to the speakers (0.08), less what a hit takes to show below. shortcut: as measured on one computer; wireless speakers take longer, and the lights then come too early
const BANKS = 4 // groups of stars, for the snares

// how loud a sound is at each moment, easing over `ease` s: what is under (side: 1) or over (-1) so many Hz
async function level(x, rate, ease, side, hz) {
  const w = (2 * Math.PI * hz) / rate, cos = Math.cos(w), a = Math.sin(w) / Math.SQRT2, b0 = (1 - side * cos) / 2 / (1 + a), b1 = 2 * side * b0, a1 = (-2 * cos) / (1 + a), a2 = (1 - a) / (1 + a)
  const out = new Float32Array(Math.floor((x.length / rate) * STEP)), k = 1 - Math.exp(-1 / (ease * rate))
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, power = 0, i = 0
  for (let f = 0; f < out.length; f++) {
    if (f % 1000 === 0) await new Promise((go) => setTimeout(go)) // (in small pieces, so that the picture goes on meanwhile)
    for (const end = Math.floor(((f + 1) * rate) / STEP); i < end; i++) {
      const y = b0 * (x[i] + x2) + b1 * x1 - a1 * y1 - a2 * y2
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y
      power += (y * y - power) * k
    }
    out[f] = Math.sqrt(power)
  }
  return out
}
// where that goes up at once: [when, how hard] of each hit, the hardest being 1. Those under `part` of that are none, and nor are any where all of them are under `least`
function hits(a, least, part) {
  const up = a.map((v, f) => v - Math.min(...a.subarray(Math.max(0, f - 4), f + 1))), all = []
  up.forEach((v, f) => { if (v && up.subarray(Math.max(0, f - 5), f + 6).every((other) => other <= v)) all.push([f / STEP, v]) })
  const top = Math.max(least, all.map(([, v]) => v).sort((p, q) => q - p)[4] ?? 0) // (the fifth hardest: a single crash is not what the rest are measured by)
  return all.filter(([, v]) => v > top * part).map(([s, v]) => [s, Math.min(1, v / top)])
}
// x: its samples. kicks: hits in the lows; snares: those in the highs that are not a kick's; glow: how loud it is, from 0 to 1
export async function beatOf(x, rate) {
  const kicks = hits(await level(x, rate, 0.01, 1, 110), 0.03, 0.45), highs = hits(await level(x, rate, 0.004, -1, 2000), 0.008, 0.25) // (snares have some lows too, up to 0.4)
  const glow = (await level(x, rate, 0.15, -1, 30)).map((v) => Math.min(1, Math.max(0, (20 * Math.log10(v + 1e-6) + 44) / 24)))
  return { kicks, snares: highs.filter(([s]) => !kicks.some(([k]) => Math.abs(k - s) < 0.06)), glow }
}
// what is left of it at a moment of the song (s): of the last kick, for each bank of stars of the last snare that was its turn, and how loud it is. All from 0 to 1
export function lit({ kicks, snares, glow }, at) {
  const left = (all, fade) => Math.max(0, ...all.filter(([s]) => s <= at && s > at - 1).map(([s, hard]) => hard * Math.exp((s - at) / fade)))
  return { kick: left(kicks, 0.16), snares: Array.from({ length: BANKS }, (_, bank) => left(snares.filter((_, i) => i % BANKS === bank), 0.12)), glow: glow[Math.floor(at * STEP)] ?? 0 }
}

// the same for a song as it is heard, by where its player is (s). null until it has been looked through
export function createBeat({ title, url }) {
  let found = null
  async function find() {
    const song = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await (await fetch(url)).arrayBuffer()), x = song.getChannelData(0)
    // (both sides at once: drums are in the middle, and what is only at one side is something else)
    if (song.numberOfChannels > 1) { const other = song.getChannelData(1); for (let i = 0; i < x.length; i++) x[i] = (x[i] + other[i]) / 2 }
    found = await beatOf(x, song.sampleRate)
  }
  find().catch((e) => console.warn(`The beat of ${title} could not be found.`, e))
  return (at) => found && lit(found, at - LATE)
}
