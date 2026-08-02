import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { createScene } from '@/three'
import '@/three/toy.css'

/**
 * Mounts the Three.js grass scene created by src/three/index.js. Owns the
 * canvas element and the scene's lifecycle (create on mount, resize on
 * window resize, dispose on unmount) but does not drive its own render
 * loop — the parent (App.jsx) calls the exposed `tick()` once per rAF frame,
 * the same way it already calls the 2D renderer's `draw(ctx, G)`.
 *
 * Step 0 only: the scene renders standalone and does not yet read game
 * state. See src/three/index.js for the composition root.
 */
export const GrassCanvas = forwardRef(function GrassCanvas({ devMode = false }, ref) {
  const containerRef = useRef(null)
  const sceneRef = useRef(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // The <canvas> is created imperatively here rather than rendered by
    // React so that StrictMode's dev-only mount -> cleanup -> mount cycle
    // never hands two scenes the same canvas element. dispose() below calls
    // renderer.forceContextLoss(); if a second scene's renderer had already
    // grabbed the same (still-valid) context via canvas.getContext(), that
    // call would pull the context out from under it instead of the stale
    // renderer it's meant to tear down. A fresh canvas per mount means each
    // scene owns its own context and cleanup can never race a later mount.
    const canvas = document.createElement('canvas')
    container.appendChild(canvas)

    const scene = createScene(canvas, { devMode })
    sceneRef.current = scene

    const onResize = () => scene.resize()
    window.addEventListener('resize', onResize)

    return () => {
      window.removeEventListener('resize', onResize)
      scene.dispose()
      sceneRef.current = null
      canvas.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useImperativeHandle(ref, () => ({
    tick: () => sceneRef.current?.tick(),
  }), [])

  return <div ref={containerRef} className="grass-canvas-root" />
})
