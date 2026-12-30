// The batteries of all bots, and the pods that they charge them in. A battery runs down for as long as its bot is out of its pod. With little left in it the
// bot goes back, and charges there from the energy of the planet, or of your ship, until it is full again. One that has nothing to do goes there too.
// Like a conveyor ship in its dock a pod makes a little energy by itself, so that no bot is ever stuck.
import { RULES as R } from './data.js'

// charge: the energy in its battery; low: whether it has to charge first
export const battery = () => ({ charge: R.battery, low: false })
// whether one of these bots has to charge before it does anything else. It goes early when no other is away for that, so that they are not all gone at once
export const tired = (b, bots) => (b.low ||= b.charge < 2 * R.flat * R.battery && (b.charge < R.flat * R.battery || (bots.length > 1 && !bots.some((o) => o.low))))
// t seconds in its pod. draw: takes energy from where that is, and returns the share of it there was. Where there is too little, half a battery has to do
export function rest(b, t, draw) {
  const n = Math.min(R.charger * t, R.battery - b.charge), got = n > 0 ? draw(n) : 1
  b.charge = Math.min(R.battery, b.charge + Math.max(n * got, R.podSun * t))
  if (b.charge > R.battery * (got < 1 ? 0.5 : 1) - 1e-6) b.low = false
}
