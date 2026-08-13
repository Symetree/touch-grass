// Baseline / after shots for brief-ground-shader-perf.md step 1.
// Dev server on :5173. Usage:
//   node scripts/shot-ground-water-define.mjs before
//   node scripts/shot-ground-water-define.mjs after
//   node scripts/shot-ground-water-define.mjs diff
import { mkdirSync, existsSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { readPng, pixelAt } from './lib/png.mjs'

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const URL = 'http://localhost:5173/?dev'
const OUT = '../.cursor/shots/ground-water-define'
const CLIP = { x: 0, y: 0, width: 1600, height: 620 }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const PLOTS = [
  [0, 'backyard'],
  [1, 'normandy'],
  [2, 'everglades'],
  [3, 'nullarbor'],
  [4, 'svalbard'],
  [5, 'sinai'],
  [6, 'chernobyl'],
  [7, 'tiangong'],
]
const TOD_PLOTS = [0, 2, 5] // Backyard, Everglades, Sinai
const TODS = ['Day', 'Dawn', 'Dusk', 'Night']
const DRY = [0, 1, 3, 4, 5, 6, 7]

function diffPixels(a, b) {
  if (a.W !== b.W || a.H !== b.H) return { diff: -1, total: a.W * a.H, pct: '100' }
  let diff = 0
  const total = a.W * a.H
  for (let y = 0; y < a.H; y++) {
    for (let x = 0; x < a.W; x++) {
      const p1 = pixelAt(a, x, y)
      const p2 = pixelAt(b, x, y)
      if (p1[0] !== p2[0] || p1[1] !== p2[1] || p1[2] !== p2[2]) diff++
    }
  }
  return { diff, total, pct: (100 * diff / total).toFixed(4) }
}

async function forceDayClear(page) {
  await page.evaluate(() => {
    const G = window.__G
    const d = G.conditions(G.S.run.view).daylight
    G.actions.forcePhase(d * 0.45)
    G.actions.forceWeather('clear')
  })
  await wait(1600)
}

async function clickTOD(page, label) {
  await page.evaluate((l) => {
    const btns = Array.from(document.querySelectorAll('button'))
    btns.find((b) => b.textContent.trim() === l)?.click()
  }, label)
  await wait(900)
}

async function gotoPlot(page, idx) {
  await page.evaluate(async (i) => {
    const G = window.__G
    if (G.S.run.ownedCount < i + 1) G.S.run.ownedCount = i + 1
    G.actions.gotoField(i)
    await new Promise((resolve) => {
      const tick = () => (G.turn <= 0 ? resolve() : requestAnimationFrame(tick))
      tick()
    })
  }, idx)
}

async function freezeAndFrame(page) {
  await page.evaluate(() => new Promise((resolve) => {
    window.__freezeScene?.(100)
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  }))
}

async function hideUi(page) {
  if (!await page.evaluate(() => document.body.classList.contains('tg-ui-hidden'))) {
    await page.keyboard.press('Backquote')
    await wait(400)
  }
}

async function showUi(page) {
  if (await page.evaluate(() => document.body.classList.contains('tg-ui-hidden'))) {
    await page.keyboard.press('Backquote')
    await wait(200)
  }
}

/** Hide grass/clover/fx so the ground shader is the only moving part. */
async function setGroundOnly(page, on) {
  await page.evaluate((hide) => {
    const S = window.__scene
    if (!S) return
    let sc = null
    const pr = (o) => {
      let x = o
      for (let i = 0; i < 12 && x; i++) {
        if (x.isScene) { sc = x; return }
        x = x.parent
      }
    }
    for (const k of Object.keys(S)) {
      const v = S[k]
      if (v && v.isObject3D) pr(v)
      else if (v && typeof v === 'object') {
        for (const j of Object.keys(v)) if (v[j] && v[j].isObject3D) pr(v[j])
      }
    }
    if (!sc) return
    for (const c of sc.children) {
      if (c.isMesh && !c.isInstancedMesh && c.material === S.groundMaterial) continue
      c.visible = !hide
    }
  }, on)
}

async function capture(page, tag) {
  mkdirSync(OUT, { recursive: true })
  await hideUi(page)

  for (const [idx, name] of PLOTS) {
    await showUi(page)
    await gotoPlot(page, idx)
    await forceDayClear(page)
    await hideUi(page)
    await freezeAndFrame(page)
    await setGroundOnly(page, true)
    await freezeAndFrame(page)
    const groundPath = `${OUT}/${tag}-${name}-ground.png`
    await page.screenshot({ path: groundPath, clip: CLIP })
    console.log('  ', groundPath)
    await setGroundOnly(page, false)
    await freezeAndFrame(page)
    const fullPath = `${OUT}/${tag}-${name}-full.png`
    await page.screenshot({ path: fullPath, clip: CLIP })
    console.log('  ', fullPath)
  }

  for (const idx of TOD_PLOTS) {
    const name = PLOTS.find((p) => p[0] === idx)[1]
    await showUi(page)
    await gotoPlot(page, idx)
    await page.evaluate(() => window.__G.actions.forceWeather('clear'))
    for (const tod of TODS) {
      await clickTOD(page, tod)
      await hideUi(page)
      await freezeAndFrame(page)
      await setGroundOnly(page, true)
      await freezeAndFrame(page)
      const path = `${OUT}/${tag}-${name}-${tod.toLowerCase()}-ground.png`
      await page.screenshot({ path, clip: CLIP })
      console.log('  ', path)
      await setGroundOnly(page, false)
      await showUi(page)
    }
  }
}

const BENCH = `(()=>{const S=window.__scene;if(!S)return'no __scene';let sc=null;const pr=o=>{let x=o;for(let i=0;i<12&&x;i++){if(x.isScene){sc=x;return}x=x.parent}};for(const k of Object.keys(S)){const v=S[k];if(v&&v.isObject3D)pr(v);else if(v&&typeof v==='object')for(const j of Object.keys(v))if(v[j]&&v[j].isObject3D)pr(v[j])}if(!sc)return'no scene';const K=sc.children,R=S.renderer,cam=S.camera,gl=R.getContext(),px=new Uint8Array(4);const inst=K.filter(c=>c.isInstancedMesh&&c.count>500);const clov=inst.filter(c=>c.geometry.attributes.position.count>50);const grass=inst.filter(c=>c.geometry.attributes.position.count<=12);const gr=K.filter(c=>c.isMesh&&!c.isInstancedMesh&&c.material===S.groundMaterial);const gm=S.groundMaterial,orig=gm.fragmentShader,FLAT='void main(){gl_FragColor=vec4(0.3,0.38,0.22,1.0);}';const all=[...clov,...grass,...gr];const setG=f=>{const w=f?FLAT:orig;if(gm.fragmentShader!==w){gm.fragmentShader=w;gm.needsUpdate=true}};const cfg={base:()=>{setG(0);all.forEach(m=>m.visible=true)},flatGround:()=>{setG(1);all.forEach(m=>m.visible=true)},noGround:()=>{setG(0);all.forEach(m=>m.visible=true);gr.forEach(m=>m.visible=false)},noClover:()=>{setG(0);all.forEach(m=>m.visible=true);clov.forEach(m=>m.visible=false)},noGrass:()=>{setG(0);all.forEach(m=>m.visible=true);grass.forEach(m=>m.visible=false)},nothing:()=>{setG(0);all.forEach(m=>m.visible=false)}};const smp=n=>{for(let i=0;i<4;i++)R.render(sc,cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const t=[];for(let i=0;i<n;i++){const a=performance.now();R.render(sc,cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);t.push(performance.now()-a)}t.sort((x,y)=>x-y);return t[Math.floor(n/2)]};const names=Object.keys(cfg),acc={};names.forEach(n=>acc[n]=[]);for(let r=0;r<3;r++)for(const n of names){cfg[n]();acc[n].push(smp(12))}cfg.base();const med=a=>{const v=a.slice().sort((x,y)=>x-y);return +v[Math.floor(v.length/2)].toFixed(2)};const o={};names.forEach(k=>o[k]=med(acc[k]));o.groundTotalMs=+(o.base-o.noGround).toFixed(2);o.groundFragMs=+(o.base-o.flatGround).toFixed(2);o.cloverMs=+(o.base-o.noClover).toFixed(2);o.grassMs=+(o.base-o.noGrass).toFixed(2);o.canvas=[R.domElement.width,R.domElement.height];o.standingWater=Number(gm.defines.GROUND_STANDING_WATER);window.__V=o;console.log(JSON.stringify(o,null,2));return o})()`

async function runBench(page) {
  const results = {}
  await gotoPlot(page, 0)
  await forceDayClear(page)
  await wait(500)
  results.backyard = await page.evaluate(BENCH)
  console.log('\n=== bench backyard (dry) ===')
  console.log(JSON.stringify(results.backyard, null, 2))

  await gotoPlot(page, 2)
  await forceDayClear(page)
  await wait(500)
  results.everglades = await page.evaluate(BENCH)
  console.log('\n=== bench everglades (wet) ===')
  console.log(JSON.stringify(results.everglades, null, 2))

  const before = await page.evaluate(() => window.__scene.groundWaterCompiles || 0)
  await gotoPlot(page, 0)
  await wait(300)
  await gotoPlot(page, 2)
  await wait(300)
  await gotoPlot(page, 1)
  await wait(300)
  await gotoPlot(page, 2)
  await wait(300)
  await gotoPlot(page, 0)
  await wait(300)
  const after = await page.evaluate(() => ({
    compiles: window.__scene.groundWaterCompiles || 0,
    define: Number(window.__scene.groundMaterial.defines.GROUND_STANDING_WATER),
  }))
  results.switches = { compilesBefore: before, compilesAfter: after.compiles, delta: after.compiles - before, finalDefine: after.define }
  console.log('\n=== plot-switch compiles (0↔2↔1↔2↔0) ===')
  console.log(JSON.stringify(results.switches, null, 2))
  return results
}

const GL_INFO = `(()=>{const gl=window.__scene.renderer.getContext();const ext=gl.getExtension('WEBGL_debug_renderer_info');return{renderer:gl.getParameter(gl.RENDERER),vendor:gl.getParameter(gl.VENDOR),unmaskedRenderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,unmaskedVendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):null,canvas:[window.__scene.renderer.domElement.width,window.__scene.renderer.domElement.height]}})()`

async function printGlInfo(page) {
  const info = await page.evaluate(GL_INFO)
  console.log('\n=== WEBGL_RENDERER ===')
  console.log(JSON.stringify(info, null, 2))
  return info
}

async function findSceneCompile(page, standingWater) {
  await page.evaluate((want) => {
    const S = window.__scene
    let sc = null
    const pr = (o) => {
      let x = o
      for (let i = 0; i < 12 && x; i++) {
        if (x.isScene) { sc = x; return }
        x = x.parent
      }
    }
    for (const k of Object.keys(S)) {
      const v = S[k]
      if (v && v.isObject3D) pr(v)
      else if (v && typeof v === 'object') {
        for (const j of Object.keys(v)) if (v[j] && v[j].isObject3D) pr(v[j])
      }
    }
    window.__holdStandingWater = want
    const gm = S.groundMaterial
    gm.defines.GROUND_STANDING_WATER = want
    gm.needsUpdate = true
    S.renderer.compile(sc, S.camera)
    window.__freezeScene(100)
  }, standingWater)
}

async function shotGround(page, path) {
  await freezeAndFrame(page)
  await page.screenshot({ path, clip: CLIP })
}

function reportDiff(label, aPath, bPath) {
  const d = diffPixels(readPng(aPath), readPng(bPath))
  const ok = d.diff === 0
  console.log(`  ${ok ? 'ok' : 'FAIL'} ${label}: ${d.diff}/${d.total} (${d.pct}%)`)
  return d
}

async function settleNight(page) {
  await clickTOD(page, 'Night')
  await wait(2500)
}

async function prepPlot(page, idx, night) {
  await showUi(page)
  await gotoPlot(page, idx)
  if (night) {
    await page.evaluate(() => window.__G.actions.forceWeather('clear'))
    await settleNight(page)
  } else {
    await forceDayClear(page)
  }
  await hideUi(page)
  await setGroundOnly(page, true)
  await page.evaluate(() => { window.__holdStandingWater = null })
  await freezeAndFrame(page)
}

async function pairAndGate(page, name, idx, night) {
  mkdirSync(OUT, { recursive: true })
  await prepPlot(page, idx, night)
  const a = `${OUT}/recheck-${name}-a.png`
  const b = `${OUT}/recheck-${name}-b.png`
  const c = `${OUT}/recheck-${name}-define1.png`
  await shotGround(page, a)
  await wait(150)
  await shotGround(page, b)
  const harness = reportDiff(`${name} A vs B (harness)`, a, b)

  await findSceneCompile(page, 1)
  await shotGround(page, c)
  await findSceneCompile(page, 0)
  const gate = reportDiff(`${name} define0 vs define1 (gate)`, a, c)

  await setGroundOnly(page, false)
  await page.evaluate(() => { window.__holdStandingWater = null })
  return { harness, gate }
}

async function pairOnly(page, name, idx, night) {
  mkdirSync(OUT, { recursive: true })
  await prepPlot(page, idx, night)
  const a = `${OUT}/recheck-${name}-a.png`
  const b = `${OUT}/recheck-${name}-b.png`
  await shotGround(page, a)
  await wait(150)
  await shotGround(page, b)
  const harness = reportDiff(`${name} A vs B (harness)`, a, b)
  await setGroundOnly(page, false)
  return { harness }
}

async function runRecheck(page) {
  const gl = await printGlInfo(page)
  const dryNight = DRY.map((idx) => [idx, PLOTS.find((p) => p[0] === idx)[1]])

  console.log('\n=== Chernobyl (must be 0) ===')
  const chernobyl = await pairAndGate(page, 'chernobyl', 6, false)

  console.log('\n=== Tiangong ===')
  const tiangong = await pairAndGate(page, 'tiangong', 7, false)

  console.log('\n=== Night TOD — dry plots ===')
  const night = {}
  for (const [idx, name] of dryNight) {
    night[name] = await pairAndGate(page, `${name}-night`, idx, true)
  }

  console.log('\n=== Everglades (block still compiled — harness only) ===')
  const everglades = await pairOnly(page, 'everglades', 2, false)
  console.log('\n=== Everglades night ===')
  const evergladesNight = await pairOnly(page, 'everglades-night', 2, true)

  console.log('\n=== classification ===')
  const classify = (h, g, label) => {
    if (h.diff !== 0) {
      console.log(`  ${label}: HARNESS nondeterminism (${h.diff} px A vs B)`)
      return 'harness'
    }
    if (g && g.diff !== 0) {
      console.log(`  ${label}: WRONG GATE (${g.diff} px define0 vs define1)`)
      return 'gate'
    }
    console.log(`  ${label}: clean 0`)
    return 'ok'
  }
  classify(chernobyl.harness, chernobyl.gate, 'chernobyl')
  classify(tiangong.harness, tiangong.gate, 'tiangong')
  for (const [idx, name] of dryNight) {
    classify(night[name].harness, night[name].gate, `${name} night`)
  }
  classify(everglades.harness, null, 'everglades day')
  classify(evergladesNight.harness, null, 'everglades night')
  return gl
}

function runDiff() {
  let fail = 0
  console.log('\n=== Dry plots (must be pixel-identical) ===')
  for (const idx of DRY) {
    const name = PLOTS.find((p) => p[0] === idx)[1]
    const a = `${OUT}/before-${name}-ground.png`
    const b = `${OUT}/after-${name}-ground.png`
    if (!existsSync(a) || !existsSync(b)) {
      console.error('  MISSING', name)
      fail++
      continue
    }
    const d = diffPixels(readPng(a), readPng(b))
    const ok = d.diff === 0
    if (!ok) fail++
    console.log(`  ${ok ? 'ok' : 'FAIL'} ${name}: ${d.diff}/${d.total} (${d.pct}%)`)
  }
  console.log('\n=== Everglades (must be pixel-identical, block still compiled) ===')
  {
    const a = `${OUT}/before-everglades-ground.png`
    const b = `${OUT}/after-everglades-ground.png`
    const d = diffPixels(readPng(a), readPng(b))
    const ok = d.diff === 0
    if (!ok) fail++
    console.log(`  ${ok ? 'ok' : 'FAIL'} everglades: ${d.diff}/${d.total} (${d.pct}%)`)
  }
  console.log('\n=== TOD ground (Backyard / Sinai / Everglades) ===')
  for (const idx of TOD_PLOTS) {
    const name = PLOTS.find((p) => p[0] === idx)[1]
    for (const tod of TODS) {
      const a = `${OUT}/before-${name}-${tod.toLowerCase()}-ground.png`
      const b = `${OUT}/after-${name}-${tod.toLowerCase()}-ground.png`
      if (!existsSync(a) || !existsSync(b)) {
        console.error('  MISSING', name, tod)
        fail++
        continue
      }
      const d = diffPixels(readPng(a), readPng(b))
      const ok = d.diff === 0
      if (!ok) fail++
      console.log(`  ${ok ? 'ok' : 'FAIL'} ${name} ${tod}: ${d.diff}/${d.total} (${d.pct}%)`)
    }
  }
  console.log(fail ? `\n${fail} FAILURE(S)` : '\nALL PIXEL-IDENTICAL')
  process.exit(fail ? 1 : 0)
}

async function main() {
  const tag = process.argv[2] || 'before'
  if (tag === 'diff') {
    runDiff()
    return
  }
  const gpu = tag === 'bench'
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: gpu ? false : true,
    defaultViewport: { width: 1600, height: 900 },
    args: gpu
      ? ['--enable-gpu', '--ignore-gpu-blocklist']
      : ['--use-gl=angle', '--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log('[page exception]', e))
  await page.goto(URL, { waitUntil: 'networkidle0' })
  await page.waitForFunction('window.__G && window.__freezeScene && window.__scene', { timeout: 60000 })
  await wait(1000)
  if (tag === 'bench') {
    await printGlInfo(page)
    await runBench(page)
    await browser.close()
    return
  }
  if (tag === 'recheck') {
    await runRecheck(page)
    await browser.close()
    return
  }
  console.log(`\n=== ${tag} shots ===`)
  await printGlInfo(page)
  await capture(page, tag)
  await browser.close()
  console.log('done')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
