// FPS/perf/camera/firefly/grass-density dev panels — gated by ?dev, unchanged
// from index.html otherwise. All DOM is created here (index.html had static
// markup for fps-dev/perf-dev/cam-dev-panel; ff-dev-panel and grass-dev-panel
// were already built dynamically) since proto's JSX doesn't ship this
// markup. Panels are appended to document.body and removed on dispose().
import { fireflyConfig } from './fireflies.js'

export function createDevPanels({
  devMode, renderer, camera, lookAt,
  grassSystem, fireflySystem, populateGrassInstances,
}) {
  if (!devMode) {
    return {
      beginGpuQuery() {},
      endGpuQuery() {},
      tickFrameTiming() {},
      finishPerfDiag() {},
      logPerfDiagnostics() {},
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

  // ── Firefly dev panel (+ nested grass density panel) ──────────────────────
  const ffPanel = document.createElement('div')
  ffPanel.id = 'ff-dev-panel'
  ffPanel.style.display = 'block'
  root.appendChild(ffPanel)

  const ffHeader = document.createElement('button')
  ffHeader.type = 'button'
  ffHeader.className = 'ff-dev-header'
  ffHeader.setAttribute('aria-expanded', 'false')
  const ffHeaderTitle = document.createElement('span')
  ffHeaderTitle.textContent = 'Fireflies (dev)'
  const ffChevron = document.createElement('span')
  ffChevron.className = 'ff-dev-chevron'
  ffChevron.textContent = '▼'
  ffHeader.append(ffHeaderTitle, ffChevron)
  const ffBody = document.createElement('div')
  ffBody.className = 'ff-dev-body'
  ffPanel.append(ffHeader, ffBody)
  ffPanel.classList.add('ff-dev-collapsed')
  ffHeader.addEventListener('click', () => {
    const collapsed = ffPanel.classList.toggle('ff-dev-collapsed')
    ffHeader.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
  })

  function syncFireflyDevUniforms() {
    fireflySystem.fireflyMaterial.uniforms.uFFSizeBase.value = fireflyConfig.FF_SIZE_BASE
    fireflySystem.fireflyMaterial.uniforms.uFFBriMin.value = fireflyConfig.FF_BRI_MIN
    fireflySystem.fireflyMaterial.uniforms.uFFBriRange.value = fireflyConfig.FF_BRI_RANGE
  }

  function addSlider(label, getVal, setVal, min, max, step) {
    const valEl = document.createElement('div')
    valEl.className = 'ff-dev-val'
    const input = document.createElement('input')
    input.type = 'range'
    input.min = String(min)
    input.max = String(max)
    input.step = String(step)
    input.value = String(getVal())
    valEl.textContent = getVal().toFixed(step < 1 ? 2 : 0)
    const lbl = document.createElement('label')
    lbl.textContent = label
    ffBody.appendChild(lbl)
    ffBody.appendChild(input)
    ffBody.appendChild(valEl)
    input.addEventListener('input', () => {
      setVal(parseFloat(input.value))
      valEl.textContent = getVal().toFixed(step < 1 ? 2 : 0)
      syncFireflyDevUniforms()
    })
  }

  addSlider('Point size', () => fireflyConfig.FF_SIZE_BASE, v => { fireflyConfig.FF_SIZE_BASE = v }, 50, 300, 1)
  addSlider('Brightness min', () => fireflyConfig.FF_BRI_MIN, v => { fireflyConfig.FF_BRI_MIN = v }, 0, 5, 0.1)
  addSlider('Brightness range', () => fireflyConfig.FF_BRI_RANGE, v => { fireflyConfig.FF_BRI_RANGE = v }, 1, 12, 0.1)
  addSlider('Grass light falloff', () => fireflyConfig.FF_GRASS_FALLOFF, v => { fireflyConfig.FF_GRASS_FALLOFF = v }, 0.1, 4, 0.05)
  addSlider('Grass light scale', () => fireflyConfig.FF_GRASS_SCALE, v => { fireflyConfig.FF_GRASS_SCALE = v }, 0, 1, 0.01)
  addSlider('Repel radius', () => fireflyConfig.FF_REPEL_RADIUS, v => { fireflyConfig.FF_REPEL_RADIUS = v }, 5, 40, 1)
  addSlider('Night delay (s)', () => fireflyConfig.FF_NIGHT_DELAY, v => { fireflyConfig.FF_NIGHT_DELAY = v }, 0, 8, 0.1)

  const permLbl = document.createElement('label')
  permLbl.textContent = 'Permanent count'
  ffBody.appendChild(permLbl)
  const permInput = document.createElement('input')
  permInput.type = 'number'
  permInput.min = '0'; permInput.max = '2000'; permInput.step = '1'
  permInput.value = String(fireflyConfig.FIREFLY_PERMANENT)
  ffBody.appendChild(permInput)

  const tempLbl = document.createElement('label')
  tempLbl.textContent = 'Temp count'
  ffBody.appendChild(tempLbl)
  const tempInput = document.createElement('input')
  tempInput.type = 'number'
  tempInput.min = '0'; tempInput.max = '500'; tempInput.step = '1'
  tempInput.value = String(fireflyConfig.FIREFLY_TEMP)
  ffBody.appendChild(tempInput)

  const reinitBtn = document.createElement('button')
  reinitBtn.textContent = 'Reinit'
  reinitBtn.addEventListener('click', () => {
    fireflyConfig.FIREFLY_PERMANENT = Math.max(0, parseInt(permInput.value, 10) || 0)
    fireflyConfig.FIREFLY_TEMP = Math.max(0, parseInt(tempInput.value, 10) || 0)
    permInput.value = String(fireflyConfig.FIREFLY_PERMANENT)
    tempInput.value = String(fireflyConfig.FIREFLY_TEMP)
    fireflySystem.reinitFireflies()
  })
  ffBody.appendChild(reinitBtn)

  const exportBtn = document.createElement('button')
  exportBtn.textContent = 'Export'
  exportBtn.addEventListener('click', async () => {
    const exportPerm = Math.max(0, parseInt(permInput.value, 10) || 0)
    const exportTemp = Math.max(0, parseInt(tempInput.value, 10) || 0)
    const text = `// firefly config — paste into index.html
const FIREFLY_PERMANENT = ${exportPerm};
const FIREFLY_TEMP = ${exportTemp};
const FF_SIZE_BASE = ${fireflyConfig.FF_SIZE_BASE};
const FF_BRI_MIN = ${fireflyConfig.FF_BRI_MIN};
const FF_BRI_RANGE = ${fireflyConfig.FF_BRI_RANGE};
const FF_GRASS_FALLOFF = ${fireflyConfig.FF_GRASS_FALLOFF};
const FF_GRASS_SCALE = ${fireflyConfig.FF_GRASS_SCALE};
const FF_REPEL_RADIUS = ${fireflyConfig.FF_REPEL_RADIUS};
const FF_NIGHT_DELAY = ${fireflyConfig.FF_NIGHT_DELAY};
`
    try {
      await navigator.clipboard.writeText(text)
      exportBtn.textContent = 'Copied!'
      setTimeout(() => { exportBtn.textContent = 'Export' }, 1200)
    } catch {
      exportBtn.textContent = 'Copy failed'
      setTimeout(() => { exportBtn.textContent = 'Export' }, 1200)
    }
  })
  ffBody.appendChild(exportBtn)

  syncFireflyDevUniforms()

  // Grass density dev panel — nested in ff-dev-panel, collapsible like fireflies
  const grassDevPanel = document.createElement('div')
  grassDevPanel.id = 'grass-dev-panel'
  grassDevPanel.classList.add('grass-dev-collapsed')

  const grassHeader = document.createElement('button')
  grassHeader.type = 'button'
  grassHeader.className = 'ff-dev-header'
  grassHeader.setAttribute('aria-expanded', 'false')
  const grassHeaderTitle = document.createElement('span')
  grassHeaderTitle.textContent = 'Grass Density (dev)'
  const grassChevron = document.createElement('span')
  grassChevron.className = 'ff-dev-chevron'
  grassChevron.textContent = '▼'
  grassHeader.append(grassHeaderTitle, grassChevron)

  const grassBody = document.createElement('div')
  grassBody.className = 'grass-dev-body'

  grassHeader.addEventListener('click', () => {
    const collapsed = grassDevPanel.classList.toggle('grass-dev-collapsed')
    grassHeader.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
  })

  function addGrassRow(labelText, sliderId, inputId, min, max) {
    const row = document.createElement('div')
    row.className = 'dev-row'
    const lbl = document.createElement('label')
    lbl.textContent = labelText
    const slider = document.createElement('input')
    slider.type = 'range'
    slider.id = sliderId
    slider.min = String(min); slider.max = String(max); slider.step = '1000'
    const input = document.createElement('input')
    input.type = 'number'
    input.id = inputId
    input.min = String(min); input.max = String(max); input.step = '1000'
    row.append(lbl, slider, input)
    grassBody.appendChild(row)
    return { slider, input }
  }

  const { slider: nearSlider, input: nearInput } = addGrassRow('Near', 'grass-near-slider', 'grass-near-input', 10000, 200000)
  const { slider: farSlider, input: farInput } = addGrassRow('Far', 'grass-far-slider', 'grass-far-input', 10000, 150000)
  const { slider: vfarSlider, input: vfarInput } = addGrassRow('Very Far', 'grass-vfar-slider', 'grass-vfar-input', 5000, 80000)

  const grassApplyBtn = document.createElement('button')
  grassApplyBtn.id = 'grass-apply-btn'
  grassApplyBtn.textContent = 'Apply & Rebuild'
  grassBody.appendChild(grassApplyBtn)

  grassDevPanel.append(grassHeader, grassBody)
  ffPanel.appendChild(grassDevPanel)

  nearSlider.value = nearInput.value = grassSystem.grassNear.count
  farSlider.value = farInput.value = grassSystem.grassFar.count
  vfarSlider.value = vfarInput.value = grassSystem.grassVeryFar.count

  function syncGrass(slider, input) {
    slider.addEventListener('input', () => { input.value = slider.value })
    input.addEventListener('input', () => { slider.value = input.value })
  }
  syncGrass(nearSlider, nearInput)
  syncGrass(farSlider, farInput)
  syncGrass(vfarSlider, vfarInput)

  grassApplyBtn.addEventListener('click', () => {
    const newNear = parseInt(nearInput.value, 10)
    const newFar = parseInt(farInput.value, 10)
    const newVFar = parseInt(vfarInput.value, 10)
    populateGrassInstances(newNear, newFar, newVFar)
    console.log(`Grass counts updated — near: ${newNear} far: ${newFar} vfar: ${newVFar}`)
  })

  // ── Camera dev panel ───────────────────────────────────────────────────────
  const camPanel = document.createElement('div')
  camPanel.id = 'cam-dev-panel'
  camPanel.style.display = 'block'
  camPanel.innerHTML = `
    <div class="cam-dev-title">Camera (dev)</div>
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
  `
  root.appendChild(camPanel)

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

  function dispose() {
    root.remove()
  }

  return {
    beginGpuQuery,
    endGpuQuery,
    tickFrameTiming,
    finishPerfDiag,
    logPerfDiagnostics,
    dispose,
  }
}
