// What the hand does, heard: the grass it cuts and sows, each by its own sound (sounds/cut, sounds/plant), and what it goes
// through on its way: sand, snow, ash, water, magma (sounds/touch).
//
// A stroke cuts grass many times a second, in every frame a little. That is gathered up, and the scissors shut on all of it
// at once, at a pace the hand sets: louder the more came off, and where two grasses grow together, both are heard.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const dB = (v) => 20 * Math.log10(v)

const LEAST = 0.012 // m² of grass: less than that makes no sound
// full: the m² at which one is as loud as `dB`; gap: s from one to the next, of a slow hand and of a fast one
const SNIP = { full: 0.3, dB: -3.5, gap: [0.16, 0.09] }
const SOW = { full: 0.6, dB: -5, gap: [0.2, 0.15] }
const UNDER = 0.06 // how much of its cutting is heard while sowing (the old grass comes off first)
// dB: how loud, of one that is hard (1); gap: s at least between two; bus: whose volume it goes by (sound.js), if not the effects'
export const TOUCHES = {
  sand: { dB: -4, gap: 0.1 }, snow: { dB: -6, gap: 0.12 }, ash: { dB: -5, gap: 0.13 }, water: { dB: -5, gap: 0.11 }, splash: { dB: -3, gap: 0.2 },
  magma: { dB: -3, gap: 0.17 }, sizzle: { dB: -13, gap: 0.12 }, pop: { dB: -9, gap: 0.15, bus: 'ambience' },
}

export function createHandSounds(sound) {
  // a grass with no sound of its own has `any` one's, and if there is none of that, fescue's
  const own = (kind, grass) => [`${kind}/${grass}`, `${kind}/any`, `${kind}/fescue`].find(sound.has)
  const cuts = { kind: 'cut', how: SNIP, of: new Map(), wait: 0 }, seeds = { kind: 'plant', how: SOW, of: new Map(), wait: 0 }
  const touches = new Map() // name → { wait, hard, pan }: the hardest since it was last heard
  let pressed = null, quiet = false
  // these two go on for as long as the hand moves
  const brush = sound.layer('touch/brush', { dB: -10, low: 500, bus: 'effects', keep: true }), stir = sound.layer('touch/stir', { dB: -11, low: 250, bus: 'effects', keep: true })

  const add = (g, grass, area) => { if (!quiet) g.of.set(grass, (g.of.get(grass) ?? 0) + area) }
  const enough = (g) => [...g.of.values()].some((area) => area >= LEAST)
  function sing(g, dt, speed, pan) {
    g.wait -= dt
    if (!g.of.size) return
    if (!enough(g)) { for (const [grass, area] of g.of) g.of.set(grass, area * Math.exp(-dt / 0.5)); return } // (a trifle is forgotten)
    if (g.wait > 0) return
    const { full, gap } = g.how, most = [...g.of].sort((a, b) => b[1] - a[1]).slice(0, 2)
    most.forEach(([grass, area], i) => { if (area >= LEAST) sound.play(own(g.kind, grass), { dB: g.how.dB + clamp(dB(area / full) / 2, -9, 3) - 3 * i, pan }) })
    g.of.clear()
    g.wait = gap[0] + (gap[1] - gap[0]) * Math.min(1, speed / 3.5)
  }

  return {
    // what is done from here on isn't the hand's (hosted.js: the bots'), and isn't heard, until this is taken back
    hush(on) { quiet = on },
    // the button has gone down on the field, with this tool ('mow', 'sow') and grass
    press(tool, grass) { pressed = { tool, grass } },
    // grass of a species (its key, or 'reeds') has come off, or been sown, over so many m²
    cut(grass, area, sowing = false) { add(cuts, grass, sowing ? area * UNDER : area) },
    sow(grass, area) { add(seeds, grass, area) },
    // it goes through something, hard (1: briskly); pan: where, if not where the hand is
    touch(name, hard, pan) {
      if (quiet) return
      const it = touches.get(name) ?? { wait: 0, hard: 0 }
      if (hard > Math.max(it.hard, 0.06)) Object.assign(it, { hard, pan })
      touches.set(name, it)
    },
    // once a frame. speed: the hand's (m/s); pan: where on the screen it is; grass: how high what it moves through stands (m); water: it moves through that
    update(dt, { speed, pan, grass, water }) {
      // a press that nothing came of: the scissors shut on the air, or the seed falls where that grass grows already
      if (pressed && !enough(cuts) && !enough(seeds) && ![...touches].some(([name, it]) => it.hard && name !== 'pop' && name !== 'sizzle')) {
        if (pressed.tool === 'mow') sound.play('ui/mow', { dB: -9, pan })
        if (pressed.tool === 'sow') sound.play(own('plant', pressed.grass), { dB: -10, pan })
      }
      pressed = null
      sing(cuts, dt, speed, pan)
      sing(seeds, dt, speed, pan)
      for (const [name, it] of touches) {
        it.wait -= dt
        if (!it.hard || it.wait > 0) continue
        const T = TOUCHES[name]
        sound.play(`touch/${name}`, { dB: T.dB + dB(clamp(it.hard, 0.2, 1.3)), pan: it.pan ?? pan, bus: T.bus })
        Object.assign(it, { hard: 0, wait: T.gap })
      }
      const quick = smooth(0.25, 3.5, speed)
      brush.to(quick * clamp(grass / 0.5, 0, 1.3), 0.08)
      stir.to(water ? quick : 0, 0.1)
    },
  }
}
