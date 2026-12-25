// Tufts on fire (the Volcano). One that stands by the magma may catch from its heat at any moment: close by it does so again and again, as
// often as it grows back, and burns quicker; a stride off, seldom (HEAT). And one the magma reaches as it rises catches at once: it smoulders for a few seconds, then burns down, from the side it caught on across to the other; its stubble glows and smokes a while, and stands
// black till the tuft grows again.
//
// A fire is a few round patches that catch one after another, so it creeps over the tuft and leaves no neat circle. The
// grass there is cut lower as each burns (the mow field, as the mower does it), and how hot, how charred and how bright it is goes to the
// shaders as one component of six pairs of vectors (fireAt in shaders.js): eight can burn at once.
import * as THREE from 'three'
import { KIND } from './embers.js'
import { lavaC, lavaDC, lavaHW, lavaEdgeNow as lavaEdge } from './fields.js'

const MOST = 8
const SMOULDER = 3.2, ACROSS = 3.4, DOWN = 4.2 // s: till it is alight, till the flames have crossed it, till a patch has burnt down
const COOLS = 9 // s its stubble glows after that
const HEAT = 0.32, FAR = 2.4 // m: at each so much further from the magma's edge a tuft is a third as likely to catch; past this none does
const PACE = 18 // how many places by the magma its heat tries in a second (find)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t

// tuft(x, z): how much grass stands there, grown (0..1); grown(x, z): how far what grows there has; low(x, z, r, share): it is
// cut there, to regrow from that much of it gone (1: all); regrow(x, z): how long that takes (s); tall(x, z): how high it stands
// (m); ground(x, z); seen(x, z): whether it is in view, and sharp
export function createFires(U, embers, { tuft, grown, low, regrow, tall, ground, seen }) {
  const rnd = Math.random
  const fires = Array.from({ length: MOST }, () => null)
  const put = (name, i, v) => U[name].value[i >> 2].setComponent(i & 3, v)
  let calm = 14, due = 0, spared = 0, full = false // s till the first may catch, places still to try, and s till melt a stroke has thrown may light another

  function light(x, z, R) {
    const i = fires.indexOf(null)
    if (i < 0) { full = true; return null }
    // (from the side toward the magma)
    const e = 0.15, gx = lavaEdge(x + e, z) - lavaEdge(x - e, z), gz = lavaEdge(x, z + e) - lavaEdge(x, z - e), l = Math.hypot(gx, gz) || 1
    // (and the closer it stands the quicker all of it goes)
    const f = { x, z, R, t: 0, fast: 1 + 0.9 * Math.exp(-Math.max(lavaEdge(x, z) - 0.12, 0) / HEAT), H: Math.max(0.2, tall(x, z)), back: regrow(x, z), spots: [], due: 0, puffs: 0, own: rnd() * 60, end: 0, done: 0 }
    const n = 5 + Math.round(9 * Math.min(1, R / 0.5))
    for (let k = 0; k < n; k++) {
      // (spread evenly: a sunflower's seeds)
      const r = R * 0.78 * Math.sqrt((k + 0.5) / n), a = k * 2.39996 + f.own, sx = x + r * Math.cos(a), sz = z + r * Math.sin(a)
      const far = ((sx - x) * gx + (sz - z) * gz) / l / R * 0.5 + 0.5 // (0 where it catches .. 1 the far side)
      f.spots.push({ x: sx, z: sz, r: R * lerp(0.42, 0.6, rnd()), at: SMOULDER + ACROSS * Math.min(1, R / 0.4) * far + 0.7 * rnd(), T: DOWN * lerp(0.75, 1.2, rnd()), full: tuft(sx, sz) > 0.3 })
    }
    f.end = Math.max(...f.spots.map((s) => s.at + s.T))
    f.from = [x - (gx / l) * R * 0.6, z - (gz / l) * R * 0.6]
    fires[i] = f
    put('uFireX', i, x); put('uFireZ', i, z); put('uFireR', i, R)
    return f
  }
  // one that would do: by the magma, grown, in view. It looks at places the likelier the closer they lie to the magma's edge, wherever that
  // has got to: how far off (e) is drawn first, and then where along it. Returns whether it found any
  // (in so many tries. One try finds each tuft by a chance that goes by its distance alone, and not by how many others there are)
  function find(w, tries = 90) {
    for (let k = 0; k < tries; k++) {
      const x0 = w.x + (rnd() - 0.5) * 17, side = rnd() < 0.5 ? -1 : 1, e = 0.12 - HEAT * Math.log(1 - rnd()), dc = lavaDC(x0), il = 1 / Math.sqrt(1 + dc * dc)
      if (e > FAR) continue
      let ac = lavaHW(x0) + e, x, z
      const at = () => { x = x0 - dc * il * side * ac; z = lavaC(x0) + il * side * ac }
      for (let i = 0; i < 3; i++) { at(); ac += e - lavaEdge(x, z) } // (its edge is uneven)
      at()
      if (Math.abs(z - w.z) > 6.5 || lavaEdge(x, z) < 0.1 || tuft(x, z) < 0.6) continue
      // (to its middle, and how far it reaches round that)
      for (let it = 0; it < 2; it++) {
        let sx = 0, sz = 0, s = 0
        for (let a = 0; a < 8; a++) for (const r of [0.15, 0.32]) { const px = x + r * Math.cos(a * 0.785), pz = z + r * Math.sin(a * 0.785), g = tuft(px, pz); sx += px * g; sz += pz * g; s += g }
        if (s > 0.5) { x = lerp(x, sx / s, 0.8); z = lerp(z, sz / s, 0.8) }
      }
      let R = 0.16
      for (const r of [0.22, 0.32, 0.42]) { let s = 0; for (let a = 0; a < 8; a++) s += tuft(x + r * Math.cos(a * 0.785), z + r * Math.sin(a * 0.785)); if (s < 3.2) break; R = r }
      if (R < (e < 0.7 ? 0.16 : 0.2) || lavaEdge(x, z) < 0.1 || !seen(x, z) || fires.some((f) => f && Math.hypot(f.x - x, f.z - z) < f.R + R + 0.4)) continue
      return light(x, z, R)
    }
    return null
  }

  // the magma has risen to the grass at (x, z): it catches there, if that is in view and there is room for another fire
  function reach(x, z) {
    if (!seen(x, z) || fires.some((f) => f && Math.hypot(f.x - x, f.z - z) < f.R + 0.6)) return null
    return light(x, z, lerp(0.24, 0.36, rnd()))
  }

  // melt has splashed about at (x, z), on the magma: it may light a tuft within reach
  function splash(x, z, R) {
    if (spared > 0 || rnd() > 0.3) return null
    for (let k = 0; k < 6; k++) {
      const a = rnd() * 6.283, r = R + 0.75 * rnd(), px = x + r * Math.cos(a), pz = z + r * Math.sin(a)
      if (tuft(px, pz) < 0.6 || fires.some((f) => f && Math.hypot(f.x - px, f.z - pz) < f.R + 0.6)) continue
      spared = 20
      return light(px, pz, lerp(0.24, 0.36, rnd()))
    }
    return null
  }

  function step(dt, t, w) { // w: x, z the focus; rate: how often (1 a middling day's); grow: s the grass has grown by (the world's clock)
    if (w.rate > 0 && (calm -= dt) < 0) for (due += dt * PACE * w.rate; due >= 1; due--) find(w, 1)
    spared -= dt
    // (all of them taken and another wanted: what the longest burnt one left goes sooner)
    let old = -1
    if (full && !fires.includes(null)) for (let i = 0; i < MOST; i++) if (fires[i].t > fires[i].end + COOLS && (old < 0 || fires[i].t - fires[i].end > fires[old].t - fires[old].end)) old = i
    if (old < 0 && fires.includes(null)) full = false
    for (let i = 0; i < MOST; i++) {
      const f = fires[i]
      if (!f) continue
      f.t += f.t < f.end ? dt * f.fast : i === old ? Math.max(w.grow, (dt * f.back) / 8) : w.grow // (it burns by the picture's clock, and what it leaves goes as the grass grows back)
      const a = f.t
      let live = 0, n = 0
      for (const s of f.spots) {
        const b = smooth(0, 1, (a - s.at) / s.T)
        if (b <= 0 || s.gone) continue
        if (s.full && grown(s.x, s.z) < 0.6 - b) s.full = false // (mown as it burns: that puts it out)
        low(s.x, s.z, s.r, b)
        s.gone = b >= 1
        if (!s.gone && s.full) { live += Math.sin(Math.PI * b) ** 0.6; n++ }
      }
      // how hot it is: a little as it smoulders, most in flames, dying away in the stubble
      const flames = Math.min(1, live / Math.max(2, 0.45 * f.spots.length)), after = Math.max(0, a - f.end)
      const hot = Math.max(0.22 * smooth(0.4, SMOULDER, a) * (1 - smooth(0, 1, (a - SMOULDER) / 4)), 0.9 * flames, a > SMOULDER ? 0.55 * (1 - smooth(0, COOLS, after)) * smooth(SMOULDER, SMOULDER + 4, a) : 0)
      const black = smooth(1.2, SMOULDER + 3, a) * (1 - smooth(f.back * 0.55, f.back * 1.15, after))
      const flick = 0.82 + 0.1 * Math.sin(t * 11 + f.own) + 0.08 * Math.sin(t * 17.3 + f.own * 3)
      put('uFireH', i, hot * flick)
      put('uFireC', i, black)
      put('uFireL', i, flames * flick * Math.min(1, 0.45 + 1.3 * f.R))
      // its flames: over the patches that burn, from as high as the grass still stands
      if (n) for (f.due += dt * (3 + 11 * f.R) * (0.4 + 0.6 * flames); f.due >= 1; f.due--) {
        const up = f.spots.filter((s) => s.full && a > s.at && !s.gone), s = up[Math.floor(rnd() * up.length)]
        if (!s) { f.due = 0; break }
        const b = smooth(0, 1, (a - s.at) / s.T), full = Math.sin(Math.PI * b) ** 0.6, q = rnd() * 6.283, r = s.r * 0.6 * Math.sqrt(rnd()), x = s.x + r * Math.cos(q), z = s.z + r * Math.sin(q)
        embers.add(KIND.FLAME, x, ground(x, z) + f.H * (1 - b) * lerp(0, 0.35, rnd()), z, 0, 0.05, 0, lerp(0.65, 1.15, rnd()), lerp(0.42, 0.8, rnd()) * (0.5 + 0.5 * full) * lerp(0.75, 1.1, Math.min(1, f.R / 0.42)), lerp(0.94, 1.04, rnd()), t + dt * rnd())
        if (rnd() < 0.4) embers.spark(x, ground(x, z) + f.H * 0.5, z, t + 0.2 * rnd(), 0.9)
      }
      // its smoke: a thread while it smoulders, thick as it flares, a thread again
      const reek = a < SMOULDER ? smooth(0.2, 1.4, a) * 4 : n ? 3 + 3 * flames : 3.4 * (1 - smooth(1, COOLS + 5, after))
      for (f.puffs += dt * reek; f.puffs >= 1; f.puffs--) {
        const lit = a < SMOULDER, q = rnd() * 6.283, r = f.R * (lit ? 0.15 : 0.55) * Math.sqrt(rnd())
        const x = (lit ? f.from[0] : f.x) + r * Math.cos(q), z = (lit ? f.from[1] : f.z) + r * Math.sin(q)
        embers.add(KIND.SMOKE, x, ground(x, z) + (lit ? 0.45 * f.H : 0.12 + 0.75 * f.H * flames), z, 0, 0.3 * flames, 0, lerp(2.4, 4.2, rnd()), lerp(0.13, 0.23, rnd()) * (1 + 0.7 * flames), 0.75 * flames, t + dt * rnd())
      }
      if (after > f.back * 1.2) { fires[i] = null; for (const k of ['uFireH', 'uFireC', 'uFireL']) put(k, i, 0) }
    }
  }
  function clear() {
    fires.fill(null)
    full = false
    calm = lerp(4, 10, rnd())
    due = 0
    for (const k of ['uFireH', 'uFireC', 'uFireL']) for (const v of U[k].value) v.set(0, 0, 0, 0)
  }
  // which tufts burn, or have lately, and how many of them are alight
  return { step, clear, light, find, reach, splash, get list() { return fires.filter(Boolean) } }
}
const pair = (v = 0) => ({ value: [0, 1].map(() => new THREE.Vector4(v, v, v, v)) })
export const FIREU = () => ({ uFireX: pair(), uFireZ: pair(), uFireR: pair(0.01), uFireH: pair(), uFireC: pair(), uFireL: pair() })
