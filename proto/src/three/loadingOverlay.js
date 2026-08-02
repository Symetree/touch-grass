// Loading overlay — ported as-is from index.html: same 2 s minimum, same
// fade, always shown (not gated by ?dev, not React-ified in this step).
// index.html's hideLoadingScreen() also flips the custom-cursor overlay to
// display:block; since cursor.js is intentionally left unmounted here,
// `onSceneReady` is an optional hook (no-op by default) rather than a hard
// call into cursor.js.
const LOADING_MIN_MS = 2000

export function createLoadingOverlay({ onSceneReady = () => {} } = {}) {
  const overlay = document.createElement('div')
  overlay.id = 'loading-overlay'
  overlay.innerHTML = `
    <div id="loading-stack">
      <div id="loading-audio-hint">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
          aria-hidden="true">
          <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>
        </svg>
        <span>Headphones &amp; audio<br>strongly recommended</span>
      </div>
      <div id="loading-bar-track">
        <div id="loading-bar-fill"></div>
      </div>
    </div>
  `
  document.body.appendChild(overlay)

  let sceneReady = false
  let frameReady = false
  let timerReady = false

  function hideLoadingScreen() {
    if (sceneReady) return
    sceneReady = true
    overlay.classList.add('hidden')
    onSceneReady()
    setTimeout(() => overlay.remove(), 900)
  }

  function tryHideLoader() {
    if (frameReady && timerReady) hideLoadingScreen()
  }

  const minTimer = setTimeout(() => {
    timerReady = true
    tryHideLoader()
  }, LOADING_MIN_MS)

  function markFrameReady() {
    frameReady = true
    tryHideLoader()
  }

  function dispose() {
    clearTimeout(minTimer)
    overlay.remove()
  }

  return {
    markFrameReady,
    dispose,
    get sceneReady() { return sceneReady },
  }
}
