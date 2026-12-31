// How things stand on a planet, by ear: what the paint game's ambience (../../paint/src/ambience.js) has to be told of its hour and its weather. The numbers of each
// weather are those that it has there.
import { PLANETS } from './data.js'

// each planet sounds as its map does in paint/, and the rocky ones as the land that their rocks stand in
const PLACE = { dunes: 'desert', crag: 'meadow', scree: 'meadow', mesa: 'desert', frost: 'snow' }
export const WEATHERS = {
  Clear: { wind: 0.8 }, Calm: { wind: 0.35 }, 'After rain': { wind: 0.35 },
  Drizzle: { wind: 0.75, rain: 0.14 }, 'Light rain': { wind: 0.8, rain: 0.32 }, 'Passing shower': { wind: 0.9, rain: 0.45, surf: 0.5 }, Rain: { wind: 0.9, rain: 0.55 }, 'Steady rain': { wind: 1, rain: 0.6 },
  Downpour: { wind: 1.6, rain: 1.2 }, Storm: { wind: 2.2, rain: 1, surf: 1 },
  Snowfall: { wind: 1, snow: 0.5 }, Blizzard: { wind: 2.2, snow: 1.2 },
  'Dust haze': { wind: 0.7, drift: 0.3, grains: 0.06 }, 'Pink haze': { wind: 0.5, drift: 0.15, grains: 0.03 }, Sandstorm: { wind: 2.4, drift: 1.8, grains: 1 }, 'Salt storm': { wind: 2.2, drift: 1.4, grains: 0.8 },
  Ashfall: { wind: 0.6, drift: 0.2, ash: 1, embers: 0.7, flow: 0.9 }, Eruption: { wind: 1.7, drift: 0.7, grains: 0.2, ash: 0.45, embers: 4.5, heat: 0.7, flow: 1.9 },
}
const STILL = { wind: 0, rain: 0, snow: 0, drift: 0, grains: 0, ash: 0, embers: 0.6, heat: 0, flow: 1, surf: 0, fire: 0, gorge: 0.9 }

// the hour that it is there by the light: [how far the day has come since dawn (sim.js: clock), the hour]
const HOURS = [[0, 5], [0.1, 7], [0.52, 18.4], [0.62, 20.6], [1, 29]]
export function hourOf(f) {
  const i = HOURS.findIndex(([to]) => f < to), [[a, from], [b, to]] = [HOURS[i - 1], HOURS[i]]
  return (from + ((to - from) * (f - a)) / (b - a)) % 24
}
// in flight there is no weather, and only the ship is heard (audio.js)
export const airOf = (sim, p = sim.S.at) => (sim.S.travel ? { map: 'flight', hour: 12, ...STILL } : { map: PLACE[PLANETS[p].key] ?? PLANETS[p].key, hour: hourOf(sim.clock(p).f), ...STILL, ...WEATHERS[sim.weather(p).name] })
