import GUI from 'lil-gui'
import { DEFAULTS, clone, merged } from './params.js'
import { SPECIES, built } from './species.js'

const STORE = 'paint-presets-v1'
const loadStore = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {} } catch { return {} } }

// Live tuning: every change calls onChange(kind) with what must be redone:
//   'paint' rebake the colour field, 'blades' rebuild instances, 'lut' rebuild the ramp, 'live' nothing
export function createPanel(P, onChange) {
  const gui = new GUI({ title: 'Field notes  ( ` hides )', width: 300 })
  const on = (ctrl, kind) => ctrl.onChange(() => onChange(kind))

  const pal = gui.addFolder('Palette (shade → light)')
  P.palette.forEach((_, i) => on(pal.addColor(P.palette, i).name(`step ${i}`), 'lut'))
  on(pal.add(P, 'steps', 0, 1, 0.01).name('settle into colours'), 'lut')
  on(pal.addColor(P, 'bg').name('distance haze'), 'live')

  const todF = gui.addFolder('Time of day')
  on(todF.add(P.tod, 'on').name('on (off = palette & light as set)'), 'lut')
  on(todF.add(P.tod, 'hour', 0, 24, 0.05).name('hour').listen(), 'live')
  on(todF.add(P.tod, 'speed', 0, 12, 0.1).name('hours per minute').listen(), 'live')

  const pf = gui.addFolder('Painted field')
  const p = P.paint
  on(pf.add(p, 'largeScale', 0.02, 0.4, 0.005).name('mass scale'), 'paint')
  on(pf.add(p, 'largeLo', 0, 1, 0.01).name('mass dark'), 'paint')
  on(pf.add(p, 'largeHi', 0, 1, 0.01).name('mass light'), 'paint')
  on(pf.add(p, 'medScale', 0.1, 2, 0.01).name('detail scale'), 'paint')
  on(pf.add(p, 'medAmt', 0, 0.4, 0.005).name('detail amount'), 'paint')
  on(pf.add(p, 'darkScale', 0.1, 2, 0.01).name('teal clusters scale'), 'paint')
  on(pf.add(p, 'darkThresh', 0.4, 0.9, 0.005).name('teal clusters rarity'), 'paint')
  on(pf.add(p, 'darkAmt', 0, 0.6, 0.01).name('teal clusters depth'), 'paint')
  on(pf.add(p, 'yellowScale', 0.1, 2, 0.01).name('flush scale'), 'paint')
  on(pf.add(p, 'yellowThresh', 0.4, 0.9, 0.005).name('flush rarity'), 'paint')
  on(pf.add(p, 'yellowAmt', 0, 0.5, 0.01).name('flush lift'), 'paint')
  on(pf.add(p, 'edge', 0, 0.15, 0.002).name('patch edge softness'), 'paint')
  on(pf.add(p, 'streakScale', 0.05, 2, 0.01).name('streak scale'), 'paint')
  on(pf.add(p, 'streakAmt', 0, 0.6, 0.005).name('streak amount'), 'paint')
  on(pf.add(p, 'streakStretch', 1, 16, 0.1).name('streak stretch'), 'paint')

  const lf = gui.addFolder('Light')
  const l = P.light
  on(lf.add(l, 'sunAz', 0, 360, 1).name('sun azimuth'), 'live')
  on(lf.add(l, 'sunEl', 5, 85, 1).name('sun elevation'), 'live')
  on(lf.add(l, 'slopeK', 0, 1, 0.01).name('slope shading'), 'live')
  on(lf.add(l, 'cloudShadow', 0, 0.6, 0.01).name('cloud shade'), 'live')
  const kf = gui.addFolder('Leaf shade')
  const k = P.canopy
  on(kf.add(P.clouds, 'mode', { 'leaves overhead': 'leaves', 'drifting clouds': 'clouds' }).name('shade from'), 'live')
  on(kf.add(k, 'cover', 0.05, 0.95, 0.01).name('share in shade'), 'live')
  on(kf.add(k, 'size', 1.5, 20, 0.1).name('mass size (m)'), 'live')
  on(kf.add(k, 'soft', 0.002, 0.15, 0.001).name('edge softness'), 'live')
  on(kf.add(k, 'leaf', 0, 2, 0.01).name('leafy outline'), 'live')
  on(kf.add(k, 'flecks', 0, 1, 0.01).name('sunflecks'), 'live')
  on(kf.add(k, 'fleck', 0.05, 0.6, 0.005).name('sunfleck size (m)'), 'live')
  on(kf.add(k, 'flutter', 0, 2, 0.01).name('leaves stir'), 'live')
  on(kf.add(k, 'density', 0, 1, 0.01).name('sun the leaves stop'), 'live')
  on(kf.add(k, 'height', 0, 20, 0.1).name('canopy height (m)'), 'live')
  const cf = gui.addFolder('Cloud shadows')
  const c = P.clouds
  on(cf.add(c, 'count', 0, 8, 1).name('clouds'), 'live')
  on(cf.add(c, 'size', 1, 8, 0.05).name('size (m)'), 'live')
  on(cf.add(c, 'stretch', 0.6, 3, 0.05).name('stretch along drift'), 'live')
  on(cf.add(c, 'speed', 0, 1.5, 0.01).name('drift (m/s)'), 'live')
  on(cf.add(c, 'density', 0, 1, 0.01).name('density (shade depth)'), 'live')
  on(cf.add(c, 'soft', 0.01, 3, 0.01).name('edge softness (m)'), 'live')
  on(cf.add(c, 'puff', 0, 1.2, 0.01).name('outline puckering'), 'live')
  on(cf.add(c, 'sway', 0, 0.2, 0.005).name('lobe sway'), 'live')
  on(cf.add(c, 'domain', 16, 60, 1).name('spacing domain (m)'), 'live')
  on(cf.add(c, 'perHour', 0, 600, 1).name('drift per hour of day (s)'), 'live')
  const rf = gui.addFolder('Godrays')
  const r = P.rays
  on(rf.add(r, 'count', 0, 6, 1).name('beams'), 'live')
  on(rf.add(r, 'period', 6, 120, 1).name('cycle (s)'), 'live')
  on(rf.add(r, 'life', 0.05, 1, 0.01).name('share of cycle shown'), 'live')
  on(rf.add(r, 'spread', 1, 15, 0.1).name('spread from focus (m)'), 'live')
  on(rf.add(r, 'step', 0, 7, 0.1).name('lands on ramp step ≥'), 'live')
  on(rf.add(r, 'radius', 0.15, 2.5, 0.01).name('beam radius (m)'), 'live')
  on(rf.add(r, 'streaks', 0, 1, 0.01).name('streaks'), 'live')
  on(rf.add(r, 'height', 0.5, 15, 0.1).name('haze fades by (m)'), 'live')
  on(rf.add(r, 'air', 0, 1, 0.01).name('haze in the air'), 'live')
  on(rf.add(r, 'ground', 0, 0.4, 0.005).name('light on the grass'), 'live')
  on(rf.addColor(r, 'color').name('haze colour'), 'live')
  on(lf.add(l, 'sheen', 0, 0.6, 0.005).name('sheen (lean to sun)'), 'live')
  on(lf.add(l, 'sheenView', -0.3, 0.3, 0.005).name('sheen (lean to viewer)'), 'live')
  on(lf.add(l, 'deepBlade', 0, 0.6, 0.005).name('deep blades'), 'live')
  on(lf.add(l, 'deepSkew', 1, 8, 0.1).name('deep blades rarity'), 'live')
  on(lf.add(l, 'nearShade', 0, 0.4, 0.005).name('foreground shade'), 'live')
  on(lf.add(l, 'nearDist', 1, 12, 0.1).name('foreground depth'), 'live')
  on(lf.add(l, 'tipLift', 0, 0.5, 0.01).name('tip lift'), 'live')
  on(lf.add(l, 'rootDark', 0, 0.6, 0.01).name('root dark'), 'live')
  on(lf.add(l, 'gustLift', 0, 0.4, 0.01).name('gust brightening'), 'live')
  on(lf.add(l, 'jitter', 0, 0.3, 0.005).name('blade tone jitter'), 'live')
  on(lf.add(l, 'fog', 0, 0.1, 0.001).name('distance haze'), 'live')
  on(lf.add(l, 'fogStart', 0, 30, 0.5).name('haze starts (m)'), 'live')

  const bf = gui.addFolder('Blades')
  const b = P.blades
  on(bf.add(b, 'density', 100, 3000, 10).name('blades / m²'), 'blades')
  on(bf.add(b, 'perClump', 1, 24, 1).name('blades / clump'), 'blades')
  on(bf.add(b, 'clumpR', 0.01, 0.4, 0.005).name('clump radius'), 'blades')
  on(bf.add(b, 'height', 0.1, 1.5, 0.01), 'live')
  on(bf.add(b, 'heightVar', 0, 0.5, 0.01).name('height variation'), 'live')
  on(bf.add(b, 'width', 0.01, 0.3, 0.001), 'live')
  on(bf.add(b, 'taper', 0.3, 3, 0.05), 'live')
  on(bf.add(b, 'fan', 0, 1, 0.01).name('clump fan'), 'live')
  on(bf.add(b, 'bend', 1, 3, 0.05).name('bend curve'), 'live')
  on(bf.add(b, 'facing', 0, 1, 0.01).name('face camera'), 'live')
  on(bf.add(b, 'yawJitter', 0, 3.14, 0.01).name('facing spread'), 'live')
  on(bf.add(b, 'comb', 0, 1.2, 0.01).name('comb lean'), 'live')
  on(bf.add(b, 'combDeg', 0, 360, 1).name('comb direction'), 'paint')
  on(bf.add(b, 'combTurn', 0, 3.14, 0.01).name('comb swirl'), 'paint')
  on(bf.add(b, 'combScale', 0.02, 0.5, 0.005).name('comb swirl size⁻¹'), 'paint')

  const wf = gui.addFolder('Wind')
  on(wf.add(P.wind, 'strength', 0, 1.5, 0.01), 'live')
  on(wf.add(P.wind, 'dirDeg', 0, 360, 1).name('direction'), 'live')
  on(wf.add(P.wind, 'gustScale', 0.02, 0.6, 0.005).name('gust size⁻¹'), 'live')
  on(wf.add(P.wind, 'gustSpeed', 0, 2, 0.01).name('gust speed'), 'live')
  on(wf.add(P.wind, 'flutter', 0, 0.5, 0.01), 'live')

  const mf = gui.addFolder('Mowing')
  on(mf.add(P.mow, 'height', 0.02, 0.8, 0.01).name('cut height'), 'live')
  on(mf.add(P.mow, 'lift', 0, 0.3, 0.005).name('cut lightening'), 'live')
  on(mf.add(P.mow, 'stripe', 0, 0.4, 0.005).name('stripe strength'), 'live')
  on(mf.add(P.mow, 'radius', 0.1, 2, 0.01).name('brush radius'), 'live')
  on(mf.add(P.interact, 'drag', ['mow', 'lighten', 'darken']).name('left drag (paint = tuning)'), 'live')

  const spF = gui.addFolder('Species')
  const names = Object.fromEntries(SPECIES.filter(built).map((s) => [s.name, s.key]))
  on(spF.add(P.species, 'field', names).name('whole field'), 'live')
  on(spF.add(P.species, 'sow', names).name('sow brush plants'), 'live')
  on(spF.add(P.species, 'radius', 0.2, 3, 0.05).name('sow radius (m)'), 'live')
  on(spF.add(P.species, 'jitter', 0, 3, 0.05).name('sprout jitter (s)'), 'live')
  on(spF.add(P.species, 'speed', 0.25, 4, 0.05).name('grow speed ×'), 'live')
  on(spF.add(P.species, 'fescueStalks', 0, 0.5, 0.01).name('Fescue seed stalks'), 'live')

  const flF = gui.addFolder('Wildflowers')
  on(flF.add(P.flowers, 'share', 0, 1, 0.01).name('how many'), 'live')
  on(flF.add(P.flowers, 'patchy', 0, 1, 0.01).name('in drifts'), 'live')
  on(flF.add(P.flowers, 'size', 0.3, 3, 0.01).name('head size ×'), 'live')
  on(flF.add(P.flowers, 'height', 0.3, 1.8, 0.01).name('height ×'), 'live')
  const pushF = gui.addFolder('Cursor bend')
  const Pu = P.push
  on(pushF.add(Pu, 'strength', 0, 1.5, 0.01), 'live')
  on(pushF.add(Pu, 'radius', 0.2, 2, 0.01).name('radius (m)'), 'live')
  on(pushF.add(Pu, 'sweep', 0, 1.5, 0.01).name('sweep along motion'), 'live')
  on(pushF.add(Pu, 'grab', 4, 30, 0.5).name('give way (rad/s)'), 'live')
  on(pushF.add(Pu, 'spring', 1, 15, 0.1).name('spring back (rad/s)'), 'live')
  on(pushF.add(Pu, 'damping', 0.05, 1.2, 0.01).name('damping (<1 wobbles)'), 'live')
  on(pushF.add(Pu, 'variety', 0, 1, 0.01).name('per-blade variety'), 'live')

  const clipF = gui.addFolder('Clippings')
  on(clipF.add(P.clip, 'tops', 0, 650, 1).name('blade tops per m² cut'), 'live')
  on(clipF.add(P.clip, 'flecks', 0, 200, 1).name('flecks per m² cut'), 'live')
  on(clipF.add(P.clip, 'fling', 0, 2.5, 0.01).name('fling'), 'live')
  on(clipF.add(P.clip, 'size', 0.3, 3, 0.01).name('width (tops) / size (flecks)'), 'live')
  on(clipF.add(P.clip, 'settle', 1, 60, 0.5).name('lie for (s)'), 'live')

  const grF = gui.addFolder('Finish (glow, colour)')
  on(grF.add(P.grade, 'bloom', 0, 1.5, 0.01).name('sunlight glow'), 'live')
  on(grF.add(P.grade, 'threshold', 0.2, 0.95, 0.01).name('glow from brightness'), 'live')
  on(grF.addColor(P.grade, 'glow').name('glow colour'), 'live')
  on(grF.add(P.grade, 'saturation', 0.5, 1.5, 0.01), 'live')
  on(grF.add(P.grade, 'corners', 0, 1, 0.01).name('corners settle'), 'live')
  on(grF.addColor(P.grade, 'cornerTint').name('corner colour'), 'live')
  on(grF.add(P.grade, 'grain', 0, 0.08, 0.001).name('canvas grain'), 'live')

  const pxF = gui.addFolder('Pixel art  ( P )')
  on(pxF.add(P.pixel, 'on').name('pixel art').listen(), 'size')
  on(pxF.add(P.pixel, 'lines', 120, 540, 1).name('art pixels down'), 'size')
  on(pxF.add(P.pixel, 'detail', 1, 4, 1).name('samples each way'), 'size')
  on(pxF.add(P.pixel, 'colors', 8, 48, 1).name('palette colours'), 'live')
  on(pxF.add(P.pixel, 'dither', 0, 1, 0.01).name('dither'), 'live')
  on(pxF.add(P.pixel, 'outline', 0, 1, 0.01).name('dark edges'), 'live')
  const camf = gui.addFolder('Game camera & focus')
  const C = P.cam, D = P.dof, L = P.lod, I = P.interact
  on(camf.add(C, 'fov', 20, 60, 0.5).name('field of view'), 'live')
  on(camf.add(C, 'minDist', 2, 10, 0.1).name('closest zoom (m)'), 'live')
  on(camf.add(C, 'maxDist', 6, 20, 0.1).name('farthest zoom (m)'), 'live')
  on(camf.add(C, 'pitch', 15, 75, 0.5).name('tilt°'), 'live')
  on(camf.add(D, 'on').name('depth of field'), 'live')
  on(camf.add(D, 'band', 0, 0.4, 0.005).name('sharp band (±rel. depth)'), 'live')
  on(camf.add(D, 'aperture', 0.5, 8, 0.05).name('blur ramp'), 'live')
  on(camf.add(D, 'maxBlur', 4, 48, 0.5).name('max blur (px @1080)'), 'live')
  on(camf.add(D, 'sideFrom', 0, 0.95, 0.01).name('side blur starts (0 centre..1 edge)'), 'live')
  on(camf.add(D, 'sideAmt', 0, 1, 0.01).name('side blur at the edge'), 'live')
  on(camf.add(D, 'sideBottom', 0, 1, 0.01).name('side blur kept at the bottom'), 'live')
  on(camf.add(D, 'debug').name('show blur map'), 'live')
  on(camf.add(D, 'lowCam').name('blur the low camera too'), 'live')
  on(camf.add(I, 'blurLo', 0, 0.8, 0.01).name('tools fade from blur'), 'live')
  on(camf.add(I, 'blurHi', 0.1, 1, 0.01).name('tools gone at blur'), 'live')
  const lodf = gui.addFolder('Distance detail')
  on(lodf.add(L, 'blurReach', 0.1, 1, 0.01).name('near blades until blur'), 'live')
  on(lodf.add(L, 'fade', 0.05, 0.6, 0.01).name('near edge fade'), 'live')
  on(lodf.add(L, 'thinFrom', 0.6, 3, 0.01).name('thin from (× focus dist)'), 'live')
  on(lodf.add(L, 'thinMin', 0.05, 1, 0.01).name('thinnest kept'), 'live')
  on(lodf.add(L, 'nearTile', 10, 28, 1).name('near tile (m)'), 'blades')
  on(lodf.add(L, 'farRadius', 6, 30, 0.5).name('far ring radius (m)'), 'live')
  on(lodf.add(L, 'farTile', 16, 64, 1).name('far tile (m)'), 'blades')
  on(lodf.add(L, 'farDensity', 20, 400, 5).name('far blades / m²'), 'blades')
  on(lodf.add(L, 'farWidth', 1, 5, 0.05).name('far blade width ×'), 'live')
  on(lodf.add(L, 'farHeight', 0.5, 2, 0.01).name('far blade height ×'), 'live')

  const vf = gui.addFolder('View')
  on(vf.add(P.view, 'camera', ['low', 'game']), 'camera')
  on(vf.add(P.view, 'renderScale', 0.5, 2, 0.05).name('render scale'), 'size')
  on(vf.add(P.view, 'shadowRes', { 'crisp (1024²)': 1024, 'medium (768²)': 768, 'fast (512²)': 512 }).name('leaf shade detail'), 'live')
  on(vf.add(P.view, 'pacing', { auto: 'auto', 'every refresh': 'off', '60 fps': '60', '30 fps': '30' }).name('frame pacing'), 'size')
  on(vf.add(P.view, 'ref', { none: '', 'ref 1 forest': 'ref1-forest.webp', 'ref 2 hill': 'ref2-hill.png', 'ref 4 field': 'ref4-field.webp' }).name('reference overlay'), 'ref')

  // ---- presets ----
  const pr = gui.addFolder('Presets')
  const ui = { name: 'my look', pick: '' }
  const refresh = () => {
    const names = Object.keys(loadStore())
    pickCtrl.options(['', ...names]).setValue('')
  }
  pr.add(ui, 'name').name('save as')
  pr.add({ save: () => {
    const s = loadStore()
    s[ui.name] = clone(P)
    localStorage.setItem(STORE, JSON.stringify(s))
    refresh()
  } }, 'save').name('💾 save preset')
  const pickCtrl = pr.add(ui, 'pick', ['']).name('load').onChange((k) => {
    if (!k) return
    apply(merged(loadStore()[k]))
  })
  pr.add({ copy: () => navigator.clipboard.writeText(JSON.stringify(P, null, 2)) }, 'copy').name('copy JSON')
  pr.add({ paste: async () => apply(merged(JSON.parse(await navigator.clipboard.readText()))) }, 'paste').name('paste JSON')
  pr.add({ reset: () => apply(clone(DEFAULTS)) }, 'reset').name('reset to defaults')
  refresh()

  function apply(next) {
    for (const k of Object.keys(next)) {
      if (Array.isArray(next[k])) next[k].forEach((v, i) => (P[k][i] = v))
      else if (typeof next[k] === 'object') Object.assign(P[k], next[k])
      else P[k] = next[k]
    }
    gui.controllersRecursive().forEach((c) => c.updateDisplay())
    onChange('all')
  }

  for (const f of [pal, todF, pf, lf, kf, cf, rf, bf, wf, mf, spF, flF, pushF, clipF, grF, pxF, camf, lodf, vf, pr]) f.close()
  gui.close() // the notebook starts shut: the meadow first, the numbers a click away
  return { gui, apply }
}
