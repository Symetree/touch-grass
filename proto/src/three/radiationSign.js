import * as THREE from 'three'
import { terrainHeightJS, terrainAmpForView, terrainStyleForView } from './terrain.js'

const CHERNOBYL_VIEW = 6

/** ISO-style trefoil: 60° annular blades at 120°, central disc. */
function drawRadiationTrefoil(ctx, cx, cy, outerR) {
  const hubR = outerR * 0.22
  const bladeInner = outerR * 0.36
  const halfSpan = Math.PI / 6 // 60° total

  ctx.fillStyle = '#141414'
  for (let i = 0; i < 3; i++) {
    // One blade points up (−π/2 in canvas angle space).
    const mid = -Math.PI / 2 + (i * Math.PI * 2) / 3
    const a0 = mid - halfSpan
    const a1 = mid + halfSpan
    ctx.beginPath()
    ctx.arc(cx, cy, outerR, a0, a1, false)
    ctx.arc(cx, cy, bladeInner, a1, a0, true)
    ctx.closePath()
    ctx.fill()
  }
  ctx.beginPath()
  ctx.arc(cx, cy, hubR, 0, Math.PI * 2)
  ctx.fill()
}

/** Weathered radiation trefoil on mustard yellow — canvas, no external asset. */
function makeSignTexture() {
  const size = 512
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, size, size)

  // Equilateral triangle pointing up.
  const cx = size * 0.5
  const top = size * 0.06
  const bot = size * 0.94
  const half = size * 0.45
  ctx.beginPath()
  ctx.moveTo(cx, top)
  ctx.lineTo(cx + half, bot)
  ctx.lineTo(cx - half, bot)
  ctx.closePath()

  // Clip weathering + fill to the triangle.
  ctx.save()
  ctx.clip()
  ctx.fillStyle = '#c9a832'
  ctx.fill()
  for (let i = 0; i < 100; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const a = 0.04 + Math.random() * 0.1
    ctx.fillStyle = Math.random() > 0.5
      ? `rgba(80,60,20,${a})`
      : `rgba(220,200,120,${a})`
    ctx.beginPath()
    ctx.arc(x, y, 2 + Math.random() * 10, 0, Math.PI * 2)
    ctx.fill()
  }

  // Centroid of equilateral triangle (2/3 down from apex).
  const ox = cx
  const oy = top + (bot - top) * (2 / 3)
  drawRadiationTrefoil(ctx, ox, oy, size * 0.18)

  ctx.strokeStyle = 'rgba(40,30,10,0.28)'
  ctx.lineWidth = 2
  for (let i = 0; i < 14; i++) {
    ctx.beginPath()
    ctx.moveTo(Math.random() * size, Math.random() * size)
    ctx.lineTo(Math.random() * size, Math.random() * size)
    ctx.stroke()
  }
  ctx.restore()

  // Black border outside the fill clip.
  ctx.beginPath()
  ctx.moveTo(cx, top)
  ctx.lineTo(cx + half, bot)
  ctx.lineTo(cx - half, bot)
  ctx.closePath()
  ctx.lineWidth = size * 0.055
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#1a1a1a'
  ctx.stroke()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/**
 * Exclusion-zone radiation warning — post + triangle. Visible only on
 * Chernobyl (plot index 6). Y tracks terrain height.
 */
export function createRadiationSign({ scene, fieldBounds }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  const root = new THREE.Group()
  root.visible = false
  scene.add(root)

  // Rusted rebar post.
  const postH = 4.2
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.065, postH, 6),
    new THREE.MeshBasicMaterial({ color: 0xc9a832 }),
  )
  post.position.y = postH * 0.5
  root.add(post)

  const tex = makeSignTexture()
  const signW = 2.4
  const signH = 2.4
  // Square plane + alpha keeps the trefoil undistorted (no triangle UV warp).
  const signGeo = new THREE.PlaneGeometry(signW, signH)
  const signMat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.DoubleSide,
    transparent: true,
    alphaTest: 0.15,
    depthWrite: true,
  })
  const sign = new THREE.Mesh(signGeo, signMat)
  sign.position.y = postH - 0.15
  sign.position.z = 0.06
  root.add(sign)

  // Mid X, nearer third of the plot (toward camera at +Z).
  const wx = (fieldMinX + fieldMaxX) * 0.5
  const wz = fieldMinZ + (fieldMaxZ - fieldMinZ) * 0.72
  root.position.set(wx, 0, wz)
  root.rotation.y = Math.PI * 0.08

  function sync(view) {
    const on = view === CHERNOBYL_VIEW
    root.visible = on
    if (!on) return
    const amp = terrainAmpForView(view)
    const style = terrainStyleForView(view)
    const y = terrainHeightJS(wx, wz, amp, 0, 0, style)
    root.position.y = y
  }

  function dispose() {
    scene.remove(root)
    post.geometry.dispose()
    post.material.dispose()
    signGeo.dispose()
    signMat.dispose()
    tex.dispose()
  }

  return { root, sync, dispose }
}
