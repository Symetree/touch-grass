// Headless checks for plot climate readout (brief-plot-climate-readout).
// Run: node scripts/verify-climate-strip.mjs  (from proto/)
import { PLOTS, climateStrip } from '../src/game/plots.js'

let failures = 0
function assert(cond, msg) {
  if (!cond) { failures++; console.error('FAIL:', msg) }
  else console.log('  ok:', msg)
}

const EXPECT = {
  backyard:   [{ label: 'Temperate',   icon: 'Thermometer' }],
  normandy:   [{ label: 'Rich',        icon: 'Sprout' }],
  everglades: [{ label: 'Hot',         icon: 'ThermometerSun' },
               { label: 'Waterlogged', icon: 'Droplets' }],
  nullarbor:  [{ label: 'Hot',         icon: 'ThermometerSun' },
               { label: 'Barren',      icon: 'ZodiacAquarius' },
               { label: 'Windswept',   icon: 'Wind' }],
  svalbard:   [{ label: 'Cold',        icon: 'ThermometerSnowflake' },
               { label: 'Waterlogged', icon: 'Droplets' }],
  sinai:      [{ label: 'Hot',         icon: 'ThermometerSun' },
               { label: 'Arid',        icon: 'DropletOff' },
               { label: 'Barren',      icon: 'ZodiacAquarius' }],
  chernobyl:  [{ label: 'Rich',        icon: 'Sprout' },
               { label: 'Irradiated',  icon: 'Radiation' }],
  orbit:      [{ label: 'Rich',        icon: 'Sprout' },
               { label: 'Low gravity', icon: 'Feather' }],
}

console.log('strip')
for (const p of PLOTS) {
  const parts = climateStrip(p)
  const s = parts.map((x) => x.label).join(' · ')
  const icons = parts.map((x) => x.icon).join(' · ')
  console.log(`  ${p.name.padEnd(12)} ${s}`)
  console.log(`  ${''.padEnd(12)} ${icons}`)
  const want = EXPECT[p.key]
  const gotLabels = parts.map((x) => x.label).join(' · ')
  const wantLabels = want.map((x) => x.label).join(' · ')
  assert(gotLabels === wantLabels, `${p.key}: "${gotLabels}" === "${wantLabels}"`)
  for (let i = 0; i < want.length; i++) {
    assert(parts[i]?.icon === want[i].icon, `${p.key}[${i}] icon ${parts[i]?.icon} === ${want[i].icon}`)
  }
}

const backyard = climateStrip(PLOTS.find((p) => p.key === 'backyard'))
assert(backyard.length === 1 && backyard[0].label === 'Temperate', 'Backyard is Temperate, not blank')

const tiangong = climateStrip(PLOTS.find((p) => p.key === 'orbit'))
assert(tiangong.some((x) => x.label === 'Low gravity'), 'Tiangong says Low gravity, not Low')
assert(!tiangong.some((x) => x.label === 'Low'), 'no bare Low pole')

const mild = climateStrip({ climate: { temp: 0.2, water: -0.1 } })
assert(mild[0].label === 'Temperate', '|v| < 0.25 is Temperate')

const hot = climateStrip({ climate: { temp: 0.3 } })
assert(hot[0].label === 'Hot' && hot[0].axis === 'temp', 'temp +0.3 is Hot')

const sheltered = climateStrip({ climate: { wind: -1 } })
assert(sheltered[0].label === 'Sheltered' && sheltered[0].icon == null, 'unused Sheltered returns, no icon')
const shielded = climateStrip({ climate: { rad: -1 } })
assert(shielded[0].label === 'Shielded' && shielded[0].icon == null, 'unused Shielded returns, no icon')
const highG = climateStrip({ climate: { grav: 1 } })
assert(highG[0].label === 'High gravity' && highG[0].icon == null, 'unused High gravity returns, no icon')

assert(!climateStrip(PLOTS[0]).some((x) => /Cloud|Sun$|Snowflake$/.test(x.icon || '')),
  'no weather glyph names on backyard (sanity)')
for (const p of PLOTS) {
  for (const part of climateStrip(p)) {
    assert(part.icon !== 'Snowflake', `${p.key}: climate must not use Snowflake`)
    assert(part.icon !== 'Waves', `${p.key}: Waterlogged must not use Waves`)
  }
}

if (failures) {
  console.error(`\n${failures} failed`)
  process.exit(1)
}
console.log('\nall ok')
