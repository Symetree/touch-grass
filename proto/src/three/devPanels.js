import { createRoot } from 'react-dom/client'
import { createElement } from 'react'
import { SceneDevPanel } from '@/components/SceneDevPanel.jsx'

// FPS/perf + scene (camera/terrain) dev panels — gated by ?dev.
// Scene tuners are a React/shadcn Card (matches DevCheats); FPS stays DOM.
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

  // Combined camera + terrain panel (right). viewRef updated each tick.
  const viewRef = { current: 1 }
  const panelHost = document.createElement('div')
  panelHost.id = 'scene-dev-panel-host'
  root.appendChild(panelHost)
  const reactRoot = createRoot(panelHost)
  reactRoot.render(createElement(SceneDevPanel, { camera, lookAt, viewRef }))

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

  function syncTerrainAmp(view) {
    viewRef.current = view
  }

  function dispose() {
    // Defer past any in-flight React render (StrictMode remount / HMR).
    queueMicrotask(() => {
      try { reactRoot.unmount() } catch { /* already unmounted */ }
      root.remove()
    })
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
