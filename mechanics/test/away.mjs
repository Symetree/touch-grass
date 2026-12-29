// what the tests of the conveyor ships and of the utility bots share
import assert from 'node:assert/strict'
import { createSim } from '../src/sim.js'
import { RULES, GRID } from '../src/data.js'
import { SHIP, specs } from '../src/routes.js'
import { craft } from '../src/fleet.js'
import { hand } from '../src/crew.js'
import { bot } from '../src/roam.js'

export const run = (sim, s) => { for (let i = 0; i < Math.round(s * 10); i++) sim.step(0.1) }
// goes on until something is so, and returns the seconds that took
export const until = (sim, what, most = 4000) => { let t = 0; while (!what()) { sim.step(0.1); t += 0.1; assert.ok(t < most, `not after ${most} s: ${what}`) } return t }
export const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)
export const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a}, not ${b}`)

export const { ship: HOLD, shipHop: HOP, shipFuel: FUEL, shipSun: SUN, haul: HAUL, haulTime: DRIVE, hand: HAND, pump: PUMP } = RULES
export const LAP = DRIVE + HAND // a utility bot's way to a ship and back, with what it does there
export const mates = (n) => Array.from({ length: n }, () => hand(false, 'ships')) // those that only see to conveyor ships
export const rovers = (n) => Array.from({ length: n }, (_, i) => bot(((i + 0.5) * GRID.w) / n, GRID.h / 2)) // mowing or sowing bots, side by side in the field

// a run on the second planet, or a further one, with conveyor ships docked at the first that wait for you to say what to do. Every planet has
// docking ports, a store, half the energy it can store, and utility bots for the ships, and so has your ship. Nothing grows there, and nothing else takes any
export const away = (ships, at = 1, { ports = 1, silos = 1, bots = 3 } = {}) => {
  const sim = createSim(), { S } = sim, kinds = Array.isArray(ships) ? ships : Array(ships).fill('ship')
  sim.dev(true)
  for (let p = 1; p <= at; p++) assert.ok(sim.travel(p))
  sim.dev(false)
  S.energy = 1e7
  for (const kind of ['el', 'drops']) for (const k in S[kind]) S[kind][k] = 1e5
  S.tune.life = S.tune.bots = 0
  S.planets.forEach((P, p) => {
    if (!P) return
    Object.assign(P.built, { port: p ? ports : Math.max(ports, kinds.length), silo: silos, store: 1 })
    P.bots.utility = mates(bots)
    P.energy = RULES.spare * sim.capacity(p)
    P.g.fill(-1)
  })
  S.bots.utility = mates(bots)
  S.ships = kinds.map((kind) => craft(kind, 0, 0, specs(S, kind).tank, false))
  S.auto = false
  return { sim, S, P: S.planets[0], Q: S.planets[at] }
}
// leaves the fields out, where nothing depends on them: most of the time a long run takes goes into those
export const noFields = (S) => { for (const P of S.planets) if (P) P.g = new Float32Array(0) }
export const HOME = { from: 0, to: SHIP, what: 'any', mode: 'repeat' }
export const there = (S, i, end) => () => !S.ships[i].up && S.ships[i].dock === end
export const flying = (S, i) => () => S.ships[i].up
// until a trip that ship i makes once is done, and the utility bots have put the last of it into the store
export const done = (sim, i) => { until(sim, () => sim.S.ships[i].plan.mode === 'off'); run(sim, DRIVE) }
