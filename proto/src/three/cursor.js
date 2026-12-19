// Custom SVG cursor overlay — ported from index.html's #custom-cursor DOM
// element and its positioning/scale/visibility logic, but NOT wired up.
// `createScene()` never calls `mount()`. proto already has its own
// CSS-based cursors (cursor-cell / cursor-crosshair); running both would put
// two cursors on screen at once. Picking a winner is a later step — this
// module exists so the code has moved across, not so it renders.
export function createCustomCursor({ getCursorTrailUV, getIsMouseDown, getIsTouchMowing }) {
  let customCursor = null
  let customCursorHand = null
  let customCursorSci = null
  let uiChromeHoverDepth = 0
  let mounted = false

  const listeners = []
  function on(target, type, fn) {
    target.addEventListener(type, fn)
    listeners.push([target, type, fn])
  }

  function updateCustomCursorPosition(clientX, clientY) {
    customCursor.style.left = `${clientX}px`
    customCursor.style.top = `${clientY}px`
  }

  function syncCustomCursorVisibility() {
    if (uiChromeHoverDepth > 0) {
      customCursor.style.opacity = '0'
      return
    }
    if (customCursor.style.display !== 'none') {
      customCursor.style.opacity = '1'
    }
  }

  function updateCustomCursorScale() {
    const uv = getCursorTrailUV()
    const cursorOnGrass = uv.x >= 0 && uv.x <= 1 && uv.y >= 0 && uv.y <= 1
    const depthScale = cursorOnGrass
      ? Math.max(0.38, 0.38 + 0.62 * uv.y)
      : 1.0
    customCursor.style.transform = `translate(-50%, -50%) scale(${depthScale})`
    const cutting = getIsMouseDown() || getIsTouchMowing()
    customCursorHand.hidden = cutting
    customCursorSci.hidden = !cutting
  }

  function showAfterLoad() {
    customCursor.style.display = 'block'
    syncCustomCursorVisibility()
  }

  function mount(uiChromeSelector) {
    if (mounted) return
    mounted = true

    customCursor = document.createElement('div')
    customCursor.id = 'custom-cursor'
    customCursor.setAttribute('aria-hidden', 'true')
    customCursor.innerHTML = `
      <img id="custom-cursor-hand" src="/assets/Hand32.svg" width="32" height="32" alt="">
      <img id="custom-cursor-sci" src="/assets/Sci32.svg" width="32" height="32" alt="" hidden>
    `
    document.body.appendChild(customCursor)
    customCursorHand = customCursor.querySelector('#custom-cursor-hand')
    customCursorSci = customCursor.querySelector('#custom-cursor-sci')

    on(document, 'mousemove', (e) => updateCustomCursorPosition(e.clientX, e.clientY))
    on(document, 'mouseleave', () => { customCursor.style.opacity = '0' })
    on(document, 'mouseenter', () => syncCustomCursorVisibility())

    if (uiChromeSelector) {
      document.querySelectorAll(uiChromeSelector).forEach((el) => {
        on(el, 'mouseenter', () => { uiChromeHoverDepth++; syncCustomCursorVisibility() })
        on(el, 'mouseleave', () => { uiChromeHoverDepth = Math.max(0, uiChromeHoverDepth - 1); syncCustomCursorVisibility() })
      })
    }
  }

  function dispose() {
    for (const [target, type, fn] of listeners) target.removeEventListener(type, fn)
    listeners.length = 0
    if (customCursor) customCursor.remove()
    mounted = false
  }

  return { mount, dispose, updateCustomCursorScale, showAfterLoad, syncCustomCursorVisibility }
}
