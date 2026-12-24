// Haymaking: its rules, without a picture of them (furnace.js draws it, main.js runs it).
// What is mown is gathered by the furnace, wet, and dries into hay in one of two ways:
//  - in the sun, by itself and for nothing: in P.hay.sunDry s of full sun, longer the less there is of it (drySun). By
//    night and in the rain it waits. Nothing rots and nothing is lost
//  - over a fire of hay that is dry already (dry), in P.hay.fireDry s at any hour and in any weather. The water left in
//    the grass asks for heat (P.hay.heat for each grass fresh off the mower), and some of the hay is burnt for it
// The hay then burns in the furnace (burn) for energy, the ship's fuel: each hay as much as its species has in it (`fuel`
// in species.js), much more the rarer it is.
import { SP, SPECIES } from './species.js'

// What else a species' hay does once it has burnt, for the ones that do something: key: (how much of it) => { .. }.
// None does yet
export const EFFECTS = {}

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t) }
const fuelOf = (key) => SPECIES[SP[key]].fuel
const NONE = 1e-9 // (as little as this is nothing)

// How well the sun dries (0 not at all .. 1), standing el degrees high in the weather w (a look of daylight.js: SHOWERS, RAIN, DUST or
// WEATHER): not in the rain; a few flakes of snow only slow it
const damp = (w) => (w.rain ?? 0) + 0.3 * (w.fall ?? 0)
export const drySun = (el, w) => smooth(0, 20, el) * w.sun * (1 - smooth(0, 0.1, damp(w)))
// and what stops it, while it doesn't: 'rain', 'snow' or 'night' (or '': it dries)
export const dryStop = (el, w) => (drySun(el, w) > 0.01 ? '' : damp(w) < 0.09 ? 'night' : w.rain ? 'rain' : 'snow')

export function createHay(P, effects = EFFECTS) {
  const fresh = new Map() // mown since the last step: species → how much
  let grass = [] // drying: { key, amount, wet (1 fresh off the mower .. 0 dry), fire (it is over the fire) }
  const hay = new Map() // dry: species → how much
  let loads = [] // burning in the furnace: { key, amount, energy (in all), given (so far), left, over (s) }
  let energy = 0

  // what was mown since joins the grass: the last of its own kind, while that is about as fresh
  function take() {
    for (const [key, amount] of fresh) {
      const last = grass.findLast((b) => b.key === key && !b.fire)
      if (last && last.wet > 0.97) {
        last.wet = (last.wet * last.amount + amount) / (last.amount + amount)
        last.amount += amount
      } else grass.push({ key, amount, wet: 1, fire: false })
    }
    fresh.clear()
  }

  // What drying the waiting grass over a fire would take now. heat: what the water left in it asks for; burns: the hay for
  // that, the poorest first ([{ key, amount }]); hay: how much that is; all: whether there is enough of it
  function quote() {
    take()
    const asks = grass.reduce((sum, b) => sum + (b.fire ? 0 : b.amount * b.wet), 0) * P.hay.heat, burns = []
    let left = asks
    for (const [key, n] of [...hay].sort(([a], [b]) => fuelOf(a) - fuelOf(b))) {
      if (left <= NONE) break
      const amount = Math.min(n, left / fuelOf(key))
      burns.push({ key, amount })
      left -= amount * fuelOf(key)
    }
    return { heat: asks - Math.max(0, left), burns, hay: burns.reduce((sum, b) => sum + b.amount, 0), all: left <= NONE }
  }

  return {
    get energy() { return energy },
    // (called for every spot the mower cuts: it only adds up)
    gather(key, amount) { fresh.set(key, (fresh.get(key) ?? 0) + amount) },

    // dt seconds on, with the sun drying this well (drySun)
    step(dt, sun) {
      take()
      const air = sun / P.hay.sunDry, fire = 1 / P.hay.fireDry
      grass = grass.filter((b) => {
        b.wet -= dt * (air + (b.fire ? fire : 0))
        if (b.wet > NONE) return true
        hay.set(b.key, (hay.get(b.key) ?? 0) + b.amount)
        return false
      })
      loads = loads.filter((l) => {
        l.left -= dt
        const burning = l.left > NONE, given = burning ? l.energy * (1 - l.left / l.over) : l.energy
        energy += given - l.given
        l.given = given
        if (!burning) effects[l.key]?.(l.amount)
        return burning
      })
    },

    // the grass that is drying: how much, and of each species; how much of it lies over the fire; how wet it is on the whole; in how
    // many batches; left(sun): how long the sun still needs for all of it, as well as it dries now (s)
    drying() {
      take()
      const amount = grass.reduce((sum, b) => sum + b.amount, 0), most = grass.reduce((m, b) => Math.max(m, b.wet), 0), by = {}
      for (const b of grass) by[b.key] = (by[b.key] ?? 0) + b.amount
      return {
        amount, by, batches: grass.length, fire: grass.reduce((sum, b) => sum + (b.fire ? b.amount : 0), 0),
        wet: amount > 0 ? grass.reduce((sum, b) => sum + b.amount * b.wet, 0) / amount : 0,
        left: (sun) => (most <= 0 ? 0 : sun > 0 ? (most * P.hay.sunDry) / sun : Infinity),
      }
    },

    // the hay there is, the richest first
    stock: () => [...hay].map(([key, amount]) => ({ key, amount, fuel: fuelOf(key), rarity: SPECIES[SP[key]].rarity })).sort((a, b) => b.fuel - a.fuel),

    quote,
    // dry the waiting grass over a fire: what it took (as quote has it), or null with nothing to dry or no hay to burn. With
    // less hay than it asks for, it dries as much as that will, the driest first
    dry() {
      const q = quote()
      if (q.heat <= NONE) return null
      for (const b of q.burns) {
        const n = hay.get(b.key) - b.amount
        if (n > NONE) hay.set(b.key, n)
        else hay.delete(b.key)
      }
      let left = q.heat
      for (const b of grass.filter((b) => !b.fire).sort((a, b) => a.wet - b.wet)) {
        const asks = b.amount * b.wet * P.hay.heat
        if (asks > left + NONE) {
          const part = (b.amount * left) / asks
          if (part <= NONE) break
          grass.push({ ...b, amount: b.amount - part })
          b.amount = part
        }
        b.fire = true
        left -= asks
        if (left <= NONE) break
      }
      return q
    },

    // burn the hay of one species, or all there is, in the furnace: how much energy it will have given once it has burnt down
    burn(key) {
      let sum = 0
      for (const [k, amount] of [...hay]) {
        if (key && k !== key) continue
        const e = amount * fuelOf(k)
        loads.push({ key: k, amount, energy: e, given: 0, left: P.hay.burn, over: P.hay.burn })
        hay.delete(k)
        sum += e
      }
      return sum
    },

    // whether a fire burns in the furnace: 1, or 0
    fire: () => (loads.length || grass.some((b) => b.fire) ? 1 : 0),
  }
}
