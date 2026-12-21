// Frame cost in real Chrome at 1920x1080: median ms per frame (GPU-synced) per view.
//   node scripts/bench.mjs [runs=3]
// MAP env: on that map (snow, desert) instead of the Meadow. SET env: JSON of P groups to override,
// e.g. SET='{"snow":{"flakes":0}}'.
import { launch } from './chrome.mjs'
const RUNS = Number(process.argv[2] || 3)
const MAP = process.env.MAP || ''
const SET = JSON.parse(process.env.SET || '{}')
const browser = await launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'], defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 } })
const page = await browser.newPage()
await page.goto('http://localhost:5190/?clean', { waitUntil: 'networkidle0', timeout: 180000 })
const out = {}
for (let r = 0; r < RUNS; r++) {
  for (const v of ['low', 'ref2', 'ref4', 'game']) {
    const res = await page.evaluate((v, map, set) => {
      const g = window.__paint
      for (const [grp, o] of Object.entries(set)) Object.assign(g.P[grp], o)
      if (Object.keys(set).length) g.apply(g.P)
      if (map && g.world.map !== map) g.setMap(map)
      if (v === 'game') g.setCamera('game')
      else { g.setView(v); g.setCamera('low') }
      g.bench(20)
      return g.bench(120)
    }, v, MAP, SET)
    ;(out[v] ||= []).push(res.msMedian)
    out.blades = res.blades
    out.size = res.size
  }
}
for (const [k, v] of Object.entries(out)) console.log(k.padEnd(6), Array.isArray(v) && typeof v[0] === 'number' && k !== 'size' ? `${[...v].sort((a, b) => a - b)[v.length >> 1]} ms  (runs ${v.join(', ')})` : v)
await browser.close()
