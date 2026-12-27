// How conveyor ships get from one planet to another, and auto mode: where an empty one flies next.
//
// Nothing that waits on a planet is lost. So the fleet brings most when each ship goes to where its next load counts most for the
// time it takes, and makes good use of that time: room that is flown empty is gone, while a small load only grows until it is fetched.
import { RULES as R, SPECIES, KEYS, ELEMENTS } from './data.js'

// what can be fetched first: any grass, the grass with the most energy, one kind of grass, or an element
export const WANTS = ['grass', 'energy', ...KEYS, ...Object.keys(ELEMENTS)]

// ---- flying ----------------------------------------------------------------------------------------------------------------
// what conveyor ships can do by now: the grass one holds, the seconds and the energy from one planet to the next, how many
// planets it flies on one tank, and the seconds it stands where it stops
export const specs = ({ research: r, tune }) => ({
  hold: R.ship + R.shipUp * r.shiphold, hop: R.shipHop / (1 + R.shipHopUp * r.shipspeed), fuel: R.shipFuel * (1 - R.shipFuelUp * r.shipfuel) * tune.ship,
  tank: R.shipTank + R.shipTankUp * r.shiptank, stop: R.shipStop - R.shipStopUp * r.shipstop,
})

// the next planet on the way from x to planet p
export const ahead = (x, p) => (p > x ? Math.min(p, Math.floor(x) + 1) : Math.max(p, Math.ceil(x) - 1))
export const low = (range) => range < 1 - 1e-6 // whether it has to refuel before it flies on

// seconds until ship s has landed on planet p: what is left of its stop, the flight, and the stops to refuel on the way
export function away(S, s, p) {
  const { hop, tank, stop } = specs(S)
  if (s.x === p) return 0
  let { x } = s, range = s.up ? s.range : tank, t = s.up ? 0 : s.stop
  while (x !== p) {
    const next = ahead(x, p), d = Math.abs(next - x)
    t += d * hop
    range -= d
    x = next
    if (x !== p && low(range)) { t += stop; range = tank }
  }
  return t
}
const back = (S, p) => away(S, { x: p, stop: 0 }, S.at) // from there to where you are
const round = (S, p) => 2 * (back(S, p) + specs(S).stop) // and there again, with the loading and the unloading
const cost = (S, p) => 2 * Math.abs(p - S.at) * specs(S).fuel // the energy that takes

// ---- auto mode -------------------------------------------------------------------------------------------------------------
// whether this much grass, with this much energy in it, is worth the flight from planet p: a few times the fuel, or a full hold and no
// loss. Where you have sent a ship yourself, a full hold always is
function pays(S, p, grass, energy) {
  const full = grass > specs(S).hold - 1e-6
  return S.auto ? grass >= R.shipLeast && energy >= cost(S, p) * (full ? 1 : R.shipWorth) : full || (grass > 0 && energy >= cost(S, p) * R.shipWorth)
}

// the grasses there are to fetch, the best first: [name, what one counts for, the energy in one]. Any counts for 1, and what is
// wanted for R.wanted more: with an element, the grass that has most of it, and the others by how much they have. (A grass there is
// too little of to fly for comes along, but the others are not measured by it.) What is wanted may cost more energy than is in it
export function ranked(S) {
  const { planets, at, want } = S, energy = (k) => SPECIES[k].fuel * S.tune.fuel * (S.research.biofuel ? R.biofuel : 1)
  const from = planets.flatMap((P, p) => (P && p !== at ? [[P, p, round(S, p)]] : []))
  const some = ([P, , time], k) => (P.depot.grass[k] ?? 0) + (P.mown[k] ?? 0) * time // a round trip from now
  const has = (k) => (ELEMENTS[want] ? SPECIES[k].el[want] ?? 0 : +(want === k)), there = KEYS.filter((k) => from.some((f) => some(f, k) > 0))
  const full = Math.max(0, ...there.filter((k) => from.some((f) => pays(S, f[1], some(f, k), some(f, k) * energy(k)))).map(has)) || 1
  const list = there.map((k) => { const more = 1 + (R.wanted * has(k)) / full; return [k, want === 'energy' ? energy(k) : more, energy(k) * more] })
  return list.sort((a, b) => b[1] - a[1] || energy(b[0]) - energy(a[0])) // (of two alike, the one with more energy)
}

// the load to be had on planet P in t seconds, once n others have taken theirs: how much grass, what it counts for, and its energy
function find(S, { depot, mown }, n, t, list) {
  const { hold } = specs(S)
  let before = n * hold, grass = 0, value = 0, energy = 0
  for (const [k, w, e] of list) {
    const has = (depot.grass[k] ?? 0) + (mown[k] ?? 0) * t, take = Math.min(hold - grass, Math.max(0, has - before))
    before = Math.max(0, before - has)
    grass += take
    value += take * w
    energy += take * e
  }
  return { grass, value, energy }
}
// whether what waits on planet p is worth a flight as it is
export function enough(S, p) {
  const { grass, energy } = find(S, S.planets[p], 0, 0, ranked(S.auto ? S : { ...S, want: 'grass' }))
  return pays(S, p, grass, energy)
}

// the planet that empty ship s does best to fetch from next, or null where there is not enough on any
export function best(S, s) {
  const list = ranked(S), { hold, stop } = specs(S)
  let to = null, most = 0
  S.planets.forEach((P, p) => {
    if (!P || p === S.at) return // (what is mown where you are is yours already)
    const t = away(S, s, p), n = S.ships.filter((o) => o !== s && !o.hold && o.home === p && away(S, o, p) <= t).length
    const { grass, value, energy } = find(S, P, n, t, list), time = t + back(S, p) + 2 * stop
    const use = Math.min(1, (grass / hold) * (round(S, p) / time)) // (1: as much as a ship can bring in that time)
    const rate = ((S.want === 'energy' ? value - cost(S, p) : value) / time) * use * (p === s.home ? 1.05 : 1) // (of two alike it keeps to its own)
    if (pays(S, p, grass, energy) && rate > most) { most = rate; to = p }
  })
  return to
}
