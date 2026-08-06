import {
  editableAmpForView,
  setAmpForView,
  setWaterLevelForView,
  setPoolDepthForView,
  terrainState,
} from './terrain.js'

// FPS/perf/camera dev panels — gated by ?dev. Firefly + grass-density
// tuners were removed (use source defaults). DOM is created here since
// proto's JSX doesn't ship this markup.
export function createDevPanels({
  devMode, renderer, camera, lookAt,
  grassSystem,
}) {
  if (!devMode) {
    return {
      beginGpuQuery() {},
      endGpuQuery() {},
      tickFrameTiming() {},
      finishPerfDiag() {},
      logPerfDiagnostics() {},
      syncTerrainAmp() {},
      dispose() {},
    }
  }

  const root = document.createElement('div')
  root.id = 'three-dev-panels-root'
  document.body.appendChild(root)

  const fpsEl = document.createElement('div')
  fpsEl.id = 'fps-dev'
  fpsEl.style.display = 'block'
  root.appendChild(fpsEl)

  const perfEl = document.createElement('div')
  perfEl.id = 'perf-dev'
  perfEl.style.display = 'block'
  perfEl.textContent = 'perf…'
  root.appendChild(perfEl)

  let fpsFrames = 0
  let fpsIntervalStart = performance.now()
  let lastFrameTime = 0
  let frameMs = 0

  const glContext = renderer.getContext()
  const timerExt = glContext.getExtension('EXT_disjoint_timer_query_webgl2')
  let gpuQuery = null
  let pendingQuery = null
  let gpuMs = 0

  function pollGpuTimer() {
    if (!(timerExt && pendingQuery)) return
    const available = glContext.getQueryParameter(pendingQuery, glContext.QUERY_RESULT_AVAILABLE)
    const disjoint = glContext.getParameter(timerExt.GPU_DISJOINT_EXT)
    if (available && !disjoint) {
      const nanos = glContext.getQueryParameter(pendingQuery, glContext.QUERY_RESULT)
      gpuMs = nanos / 1e6
    }
    if (available || disjoint) {
      glContext.deleteQuery(pendingQuery)
      pendingQuery = null
    }
  }

  function beginGpuQuery() {
    if (!timerExt) return
    gpuQuery = glContext.createQuery()
    glContext.beginQuery(timerExt.TIME_ELAPSED_EXT, gpuQuery)
  }

  function endGpuQuery() {
    if (!(timerExt && gpuQuery)) return
    glContext.endQuery(timerExt.TIME_ELAPSED_EXT)
    pendingQuery = gpuQuery
    gpuQuery = null
  }

  function tickFrameTiming() {
    fpsFrames++
    const fpsNow = performance.now()
    if (fpsNow - fpsIntervalStart >= 1000) {
      fpsEl.textContent = Math.round(fpsFrames * 1000 / (fpsNow - fpsIntervalStart)) + ' FPS'
      fpsFrames = 0
      fpsIntervalStart = fpsNow
    }
    const now = performance.now()
    frameMs = lastFrameTime > 0 ? now - lastFrameTime : 0
    lastFrameTime = now
    pollGpuTimer()
  }

  function finishPerfDiag(preRender, frameStart) {
    const jsMs = performance.now() - frameStart
    perfEl.innerHTML = [
      `frame: ${frameMs.toFixed(1)}ms  fps: ${frameMs > 0 ? (1000 / frameMs).toFixed(0) : '—'}`,
      `js: ${jsMs.toFixed(2)}ms  gpu: ${gpuMs.toFixed(2)}ms`,
    ].join('<br>')
  }

  function logPerfDiagnostics(label, scene) {
    const { grassNear, grassFar, grassVeryFar } = grassSystem
    const sceneOf = (m) => m.parent === scene
    console.log(`--- perf diag: ${label} ---`)
    console.log('grassNear count:', grassNear.count, 'inScene:', sceneOf(grassNear))
    console.log('grassFar count:', grassFar.count, 'inScene:', sceneOf(grassFar))
    console.log('grassVeryFar count:', grassVeryFar.count, 'inScene:', sceneOf(grassVeryFar))
    console.log('scene children:', scene.children.length)
    console.log('DPR:', renderer.getPixelRatio(),
      'canvas:', renderer.domElement.width, 'x', renderer.domElement.height,
      'window:', window.innerWidth, 'x', window.innerHeight)
    console.log('shadowMap:', renderer.shadowMap.enabled)
  }

  // ── Camera dev panel (collapsible) ─────────────────────────────────────────
  const camPanel = document.createElement('div')
  camPanel.id = 'cam-dev-panel'
  camPanel.style.display = 'block'
  camPanel.innerHTML = `
    <button type="button" class="cam-dev-toggle" aria-expanded="true">
      <span class="cam-dev-title">Camera (dev)</span>
      <span class="cam-dev-chev" aria-hidden="true">▾</span>
    </button>
    <div class="cam-dev-body">
      <div class="dev-row"><label>FOV</label>
        <input type="range" id="cam-fov" min="10" max="90" step="0.5">
        <input type="number" id="cam-fov-n" min="10" max="90" step="0.5"></div>
      <div class="dev-row"><label>Cam Y</label>
        <input type="range" id="cam-y" min="1" max="60" step="0.5">
        <input type="number" id="cam-y-n" min="1" max="60" step="0.5"></div>
      <div class="dev-row"><label>Cam Z</label>
        <input type="range" id="cam-z" min="-20" max="30" step="0.5">
        <input type="number" id="cam-z-n" min="-20" max="30" step="0.5"></div>
      <div class="dev-row"><label>At Y</label>
        <input type="range" id="cam-lay" min="-10" max="20" step="0.5">
        <input type="number" id="cam-lay-n" min="-10" max="20" step="0.5"></div>
      <div class="dev-row"><label>At Z</label>
        <input type="range" id="cam-laz" min="-80" max="0" step="0.5">
        <input type="number" id="cam-laz-n" min="-80" max="0" step="0.5"></div>
      <div id="cam-log">—</div>
    </div>
  `
  root.appendChild(camPanel)

  let camOpen = true
  const camToggle = camPanel.querySelector('.cam-dev-toggle')
  const camBody = camPanel.querySelector('.cam-dev-body')
  const camChev = camPanel.querySelector('.cam-dev-chev')
  camToggle.addEventListener('click', () => {
    camOpen = !camOpen
    camBody.hidden = !camOpen
    camToggle.setAttribute('aria-expanded', camOpen ? 'true' : 'false')
    camChev.textContent = camOpen ? '▾' : '▴'
    camPanel.classList.toggle('collapsed', !camOpen)
  })

  const camControls = [
    { slider: 'cam-fov', num: 'cam-fov-n', get: () => camera.fov, set: v => { camera.fov = v; camera.updateProjectionMatrix() } },
    { slider: 'cam-y', num: 'cam-y-n', get: () => camera.position.y, set: v => { camera.position.y = v; camera.lookAt(lookAt) } },
    { slider: 'cam-z', num: 'cam-z-n', get: () => camera.position.z, set: v => { camera.position.z = v; camera.lookAt(lookAt) } },
    { slider: 'cam-lay', num: 'cam-lay-n', get: () => lookAt.y, set: v => { lookAt.y = v; camera.lookAt(lookAt) } },
    { slider: 'cam-laz', num: 'cam-laz-n', get: () => lookAt.z, set: v => { lookAt.z = v; camera.lookAt(lookAt) } },
  ]

  function updateCamLog() {
    camPanel.querySelector('#cam-log').textContent =
      `pos(${camera.position.x.toFixed(1)}, ${camera.position.y.toFixed(1)}, ${camera.position.z.toFixed(1)}) ` +
      `lookAt(${lookAt.x.toFixed(1)}, ${lookAt.y.toFixed(1)}, ${lookAt.z.toFixed(1)}) ` +
      `fov:${camera.fov.toFixed(1)}`
  }

  camControls.forEach(({ slider, num, get, set }) => {
    const s = camPanel.querySelector(`#${slider}`)
    const n = camPanel.querySelector(`#${num}`)
    s.value = n.value = get()
    const update = v => {
      const val = parseFloat(v)
      if (isNaN(val)) return
      set(val)
      s.value = n.value = val
      updateCamLog()
    }
    s.addEventListener('input', () => update(s.value))
    n.addEventListener('input', () => update(n.value))
  })

  updateCamLog()

  // ── Terrain amp (Normandy + Everglades) ───────────────────────────────────
  // Each plot keeps its own amplitude; the slider edits the viewed plot.
  // Everglades also exposes Water (plane) and Depth (hollows only).
  const terrainPanel = document.createElement('div')
  terrainPanel.id = 'terrain-dev-panel'
  terrainPanel.style.display = 'block'
  terrainPanel.innerHTML = `
    <button type="button" class="terrain-dev-toggle" aria-expanded="true">
      <span class="terrain-dev-title">Terrain (dev)</span>
      <span class="terrain-dev-chev" aria-hidden="true">▾</span>
    </button>
    <div class="terrain-dev-body">
      <div class="dev-row"><label>Amp</label>
        <input type="range" id="terrain-amp" min="0" max="3" step="0.1">
        <input type="number" id="terrain-amp-n" min="0" max="3" step="0.1"></div>
      <div class="dev-row" id="terrain-water-row" hidden><label>Water</label>
        <input type="range" id="terrain-water" min="0" max="0.5" step="0.01">
        <input type="number" id="terrain-water-n" min="0" max="0.5" step="0.01"></div>
      <div class="dev-row" id="terrain-pool-row" hidden><label>Depth</label>
        <input type="range" id="terrain-pool" min="0" max="3" step="0.1">
        <input type="number" id="terrain-pool-n" min="0" max="3" step="0.1"></div>
    </div>
  `
  root.appendChild(terrainPanel)

  let terrainOpen = true
  const terrainToggle = terrainPanel.querySelector('.terrain-dev-toggle')
  const terrainBody = terrainPanel.querySelector('.terrain-dev-body')
  const terrainChev = terrainPanel.querySelector('.terrain-dev-chev')
  terrainToggle.addEventListener('click', () => {
    terrainOpen = !terrainOpen
    terrainBody.hidden = !terrainOpen
    terrainToggle.setAttribute('aria-expanded', terrainOpen ? 'true' : 'false')
    terrainChev.textContent = terrainOpen ? '▾' : '▴'
    terrainPanel.classList.toggle('collapsed', !terrainOpen)
  })

  const terrainAmpSlider = terrainPanel.querySelector('#terrain-amp')
  const terrainAmpNum = terrainPanel.querySelector('#terrain-amp-n')
  const waterRow = terrainPanel.querySelector('#terrain-water-row')
  const waterSlider = terrainPanel.querySelector('#terrain-water')
  const waterNum = terrainPanel.querySelector('#terrain-water-n')
  const poolRow = terrainPanel.querySelector('#terrain-pool-row')
  const poolSlider = terrainPanel.querySelector('#terrain-pool')
  const poolNum = terrainPanel.querySelector('#terrain-pool-n')
  let sliderView = 1 // last plot the slider was bound to
  terrainAmpSlider.value = terrainAmpNum.value = terrainState.amplitude
  waterSlider.value = waterNum.value = terrainState.evergladesWaterLevel
  poolSlider.value = poolNum.value = terrainState.evergladesPoolDepth

  const updateTerrainAmp = v => {
    const val = parseFloat(v)
    if (isNaN(val)) return
    setAmpForView(sliderView, val)
    terrainAmpSlider.value = terrainAmpNum.value = val
  }
  terrainAmpSlider.addEventListener('input', () => updateTerrainAmp(terrainAmpSlider.value))
  terrainAmpNum.addEventListener('input', () => updateTerrainAmp(terrainAmpNum.value))

  const updateWater = v => {
    const val = parseFloat(v)
    if (isNaN(val)) return
    setWaterLevelForView(sliderView, val)
    waterSlider.value = waterNum.value = val
  }
  waterSlider.addEventListener('input', () => updateWater(waterSlider.value))
  waterNum.addEventListener('input', () => updateWater(waterNum.value))

  const updatePool = v => {
    const val = parseFloat(v)
    if (isNaN(val)) return
    setPoolDepthForView(sliderView, val)
    poolSlider.value = poolNum.value = val
  }
  poolSlider.addEventListener('input', () => updatePool(poolSlider.value))
  poolNum.addEventListener('input', () => updatePool(poolNum.value))

  // Called every frame from index.js so switching Normandy ↔ Everglades
  // retargets the slider without fighting mid-drag.
  function syncTerrainAmp(view) {
    if (view !== 1 && view !== 2) {
      terrainPanel.style.opacity = '0.35'
      terrainAmpSlider.disabled = true
      terrainAmpNum.disabled = true
      waterRow.hidden = true
      poolRow.hidden = true
      return
    }
    terrainPanel.style.opacity = '1'
    terrainAmpSlider.disabled = false
    terrainAmpNum.disabled = false
    const isEverglades = view === 2
    waterRow.hidden = !isEverglades
    poolRow.hidden = !isEverglades
    if (view === sliderView) return
    sliderView = view
    const amp = editableAmpForView(view)
    if (amp != null) terrainAmpSlider.value = terrainAmpNum.value = amp
    if (isEverglades) {
      waterSlider.value = waterNum.value = terrainState.evergladesWaterLevel
      poolSlider.value = poolNum.value = terrainState.evergladesPoolDepth
    }
  }

  function dispose() {
    root.remove()
  }

  return {
    beginGpuQuery,
    endGpuQuery,
    tickFrameTiming,
    finishPerfDiag,
    logPerfDiagnostics,
    syncTerrainAmp,
    dispose,
  }
}
