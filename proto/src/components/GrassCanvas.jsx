import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { createScene } from '@/three'
import '@/three/toy.css'

/**
 * Mounts the Three.js grass scene. Owns the canvas lifecycle; the parent
 * calls `tick(G)` once per rAF with the shared game engine. `className`
 * carries mode cursors (cut/sow). `onBuyField` fires when the player clicks
 * an unclaimed plot.
 */
export const GrassCanvas = forwardRef(function GrassCanvas(
  { devMode = false, className = '', onBuyField },
  ref,
) {
  const containerRef = useRef(null)
  const sceneRef = useRef(null)
  const onBuyFieldRef = useRef(onBuyField)
  onBuyFieldRef.current = onBuyField

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Fresh canvas per mount — StrictMode remount must not share a WebGL
    // context that dispose() force-loses.
    const canvas = document.createElement('canvas')
    container.appendChild(canvas)

    const scene = createScene(canvas, {
      devMode,
      onBuyField: () => onBuyFieldRef.current?.(),
    })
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
    tick: (game) => sceneRef.current?.tick(game),
  }), [])

  return (
    <div
      ref={containerRef}
      className={['grass-canvas-root', className].filter(Boolean).join(' ')}
    />
  )
})
