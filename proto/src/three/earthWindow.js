/**
 * Tiangong end-window — Cupola porthole + three-globe Earth (globe.gl's Object3D
 * layer) stencil-clipped to the circular aperture.
 *
 * globe.gl itself owns a DOM canvas / renderer; we use three-globe so Earth
 * lives in the shared scene, depth buffer, and render loop. Textures are
 * bundled under /assets/earth for offline.
 *
 * Root scales XY by cylR; Z is world units. Globe lives in world space (not
 * under the tube spin).
 */

import * as THREE from 'three'
import ThreeGlobe from 'three-globe'
import { TIANGONG_VIEW } from './scene.js'
import {
  terrainState,
  TIANGONG_CYL_AXIS_Y_DEFAULT,
  TIANGONG_CYL_RADIUS_DEFAULT,
  TIANGONG_CYL_OPEN_Z_DEFAULT,
} from './terrain.js'

export const EARTH_Z_DEFAULT = -71
export const EARTH_RADIUS_DEFAULT = 30
export const EARTH_OFFSET_X_DEFAULT = 9
export const EARTH_OFFSET_Y_DEFAULT = -37
/** ≈ OrbitControls autoRotateSpeed 0.35 → slow spin (rad/frame @ ~60fps) */
export const EARTH_SPIN_DEFAULT = 0.0004

export const earthState = {
  z: EARTH_Z_DEFAULT,
  radius: EARTH_RADIUS_DEFAULT,
  offsetX: EARTH_OFFSET_X_DEFAULT,
  offsetY: EARTH_OFFSET_Y_DEFAULT,
  spin: EARTH_SPIN_DEFAULT,
}

export function setEarthBounds(partial) {
  if (partial.z != null) earthState.z = partial.z
  if (partial.radius != null) earthState.radius = partial.radius
  if (partial.offsetX != null) earthState.offsetX = partial.offsetX
  if (partial.offsetY != null) earthState.offsetY = partial.offsetY
  if (partial.spin != null) earthState.spin = partial.spin
}

export function resetEarthDefaults() {
  earthState.z = EARTH_Z_DEFAULT
  earthState.radius = EARTH_RADIUS_DEFAULT
  earthState.offsetX = EARTH_OFFSET_X_DEFAULT
  earthState.offsetY = EARTH_OFFSET_Y_DEFAULT
  earthState.spin = EARTH_SPIN_DEFAULT
}

const SEG = 96
const BOLT_COUNT = 28
/** Deck liner uses 0.988·R — junction must match so the lip continues the grid. */
const DECK_R = 0.988
/** Short join into the lab (≈ first axial tray gap), not a long wall band. */
const JUNCTION_LEN = 1.05
/** Inner clear aperture (matches glow ring) — stencil disc radius in unit-cyl space. */
const APERTURE_R = 0.875

const GLOBE_IMG = '/assets/earth/earth-blue-marble.jpg'
const BUMP_IMG = '/assets/earth/earth-topology.png'
const CLOUDS_IMG = '/assets/earth/clouds.png'
const CLOUDS_ALT = 0.004
const CLOUDS_ROTATION_SPEED = -0.006 // deg/frame (globe.gl clouds example)

const STENCIL_REF = 1
const MASK_RENDER_ORDER = 1
const GLOBE_RENDER_ORDER = 2

function makeMetalTexture() {
  const size = 512
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  // Match tiangongDeck mid-grey hull (~0.32–0.39). No radial strokes —
  // those read as spokes around the porthole (Cupola refs don't have them).
  ctx.fillStyle = '#2a2e34'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 300; i++) {
    const L = 40 + Math.random() * 50
    ctx.fillStyle = `rgba(${L},${L + 2},${L + 6},${0.05 + Math.random() * 0.08})`
    ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1)
  }
  // Cool spill toward inner edge (aperture).
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.52)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(0.7, 'rgba(0,0,0,0)')
  g.addColorStop(0.9, 'rgba(140,170,210,0.18)')
  g.addColorStop(1, 'rgba(0,0,0,0.25)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function hullMat(map, color = 0xffffff) {
  return new THREE.MeshBasicMaterial({
    map,
    color,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
}

function ring(inner, outer, mat, z, renderOrder = 3) {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, SEG), mat)
  mesh.position.z = z
  mesh.frustumCulled = false
  mesh.renderOrder = renderOrder
  return mesh
}

function sleeve(radius, length, mat, zCenter, renderOrder = 3) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, SEG, 1, true),
    mat,
  )
  mesh.rotation.x = Math.PI / 2
  mesh.position.z = zCenter
  mesh.frustumCulled = false
  mesh.renderOrder = renderOrder
  return mesh
}

/**
 * Clip globe to the circular window — only fragments where stencil == 1 draw.
 *
 * Three.js only enables GL_STENCIL_TEST when material.stencilWrite is true
 * (WebGLState.setMaterial). Keep ops so we don't overwrite the aperture mask.
 * With write=false + EqualFunc the test never runs — Earth wraps the R=15
 * tube (sphere r≈58) and bleeds through every tray gap.
 */
function applyApertureStencil(mat, clipPlanes, { clip = true } = {}) {
  if (!mat) return
  const already =
    mat.stencilWrite === true &&
    mat.stencilFunc === THREE.EqualStencilFunc &&
    mat.stencilRef === STENCIL_REF &&
    (!clip || mat.clippingPlanes === clipPlanes)
  mat.stencilWrite = true
  mat.stencilWriteMask = 0xff
  mat.stencilRef = STENCIL_REF
  mat.stencilFunc = THREE.EqualStencilFunc
  mat.stencilFuncMask = 0xff
  mat.stencilFail = THREE.KeepStencilOp
  mat.stencilZFail = THREE.KeepStencilOp
  mat.stencilZPass = THREE.KeepStencilOp
  // Solid Earth is clipped at openZ so it can't punch into the lab.
  // Atmosphere must NOT be clipped — the limb halo lives on the near shell.
  if (clip && clipPlanes) {
    mat.clippingPlanes = clipPlanes
    mat.clipShadows = false
  } else {
    mat.clippingPlanes = []
  }
  if (!already) mat.needsUpdate = true
}

/** Parent renderOrder is NOT inherited — three-globe children default to 0 and
 *  draw before the stencil mask, Equal-fail forever, then atmosphere leaks. */
function prepareGlobeMeshes(obj, clipPlanes) {
  obj.traverse((o) => {
    if (!o.isMesh) return
    const isAtmo = o.__globeObjType === 'atmosphere'
    o.renderOrder = isAtmo ? GLOBE_RENDER_ORDER + 1 : GLOBE_RENDER_ORDER
    o.frustumCulled = false
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) applyApertureStencil(m, clipPlanes, { clip: !isAtmo })
  })
}

export function createEarthWindow({ scene, renderer }) {
  // three-globe deps fall back to window.THREE when present
  if (typeof window !== 'undefined') window.THREE = THREE
  if (renderer) renderer.localClippingEnabled = true

  const root = new THREE.Group()
  root.visible = false
  scene.add(root)

  // World-space globe (not scaled with the unit-cylinder window assembly)
  const globeRoot = new THREE.Group()
  globeRoot.visible = false
  scene.add(globeRoot)

  // Keep only the part of Earth beyond the porthole (outside the lab).
  const openClip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)
  const clipPlanes = [openClip]

  const metalTex = makeMetalTexture()
  // Same family as deck grey — not bright chrome / neon HUD.
  const matHull = hullMat(metalTex, 0x9aa3ae)
  const matDark = hullMat(metalTex, 0x6a7380)
  // Aperture-facing interior — cooler / brighter, as if lit by Earth.
  const matLitInner = hullMat(metalTex, 0xc8d6e8)
  const matRecess = new THREE.MeshBasicMaterial({
    map: metalTex,
    color: 0x8aa0b8,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: true,
  })
  const matBolt = new THREE.MeshBasicMaterial({
    color: 0xb0b8c4,
    depthTest: true,
    depthWrite: true,
  })
  const matBoltHead = new THREE.MeshBasicMaterial({
    color: 0xd0d6e0,
    depthTest: true,
    depthWrite: true,
  })
  // Earth spill on the innermost lip.
  const matGlow = new THREE.MeshBasicMaterial({
    color: 0xd0e4ff,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    transparent: true,
    opacity: 0.55,
  })
  const matHalo = new THREE.MeshBasicMaterial({
    color: 0xa8c8e8,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
  })

  const assembly = new THREE.Group()
  root.add(assembly)

  // --- Stencil aperture: write ref where the window is clear ---
  // depthTest off so the portal always stamps, even if the oversized sphere
  // intersects the opening plane. Globe meshes must draw AFTER this (see
  // GLOBE_RENDER_ORDER) — parent renderOrder is not inherited.
  const matMask = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    stencilWrite: true,
    stencilRef: STENCIL_REF,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.ReplaceStencilOp,
  })
  const stencilMask = new THREE.Mesh(
    new THREE.CircleGeometry(APERTURE_R, SEG),
    matMask,
  )
  stencilMask.position.z = -0.05
  stencilMask.renderOrder = MASK_RENDER_ORDER
  stencilMask.frustumCulled = false
  assembly.add(stencilMask)

  // --- Junction: continues the deck liner into the porthole ---
  const junction = sleeve(DECK_R, JUNCTION_LEN, matHull, JUNCTION_LEN * 0.5, 4)
  assembly.add(junction)
  const junctionInner = sleeve(DECK_R - 0.018, JUNCTION_LEN * 0.55, matDark, JUNCTION_LEN * 0.28, 4)
  assembly.add(junctionInner)

  assembly.add(ring(0.92, DECK_R + 0.02, matHull, 0.12, 5))
  // Stepped collar interior catches Earth light.
  assembly.add(sleeve(0.94, 0.28, matLitInner, -0.02, 5))

  const outerRing = ring(0.948, 1.02, matHull, 0.0, 6)
  assembly.add(outerRing)
  assembly.add(ring(0.918, 0.955, matLitInner, -0.1, 6))
  const apertureRing = ring(0.895, 0.928, matLitInner, -0.2, 7)
  assembly.add(apertureRing)

  // Recess throat — brightest spill facing Earth.
  assembly.add(sleeve(0.900, 0.36, matRecess, -0.38, 6))
  assembly.add(ring(0.880, 0.905, matLitInner, -0.52, 7))

  assembly.add(ring(0.872, 0.892, matGlow, -0.56, 8))
  assembly.add(ring(0.858, 0.900, matHalo, -0.58, 9))

  const boltGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.026, 6)
  const headGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.01, 6)
  const bolts = new THREE.Group()
  bolts.renderOrder = 10
  for (let i = 0; i < BOLT_COUNT; i++) {
    const a = (i / BOLT_COUNT) * Math.PI * 2
    const r = 0.978
    const g = new THREE.Group()
    const shank = new THREE.Mesh(boltGeo, matBolt)
    shank.rotation.x = Math.PI / 2
    const head = new THREE.Mesh(headGeo, matBoltHead)
    head.rotation.x = Math.PI / 2
    head.position.z = 0.015
    g.add(shank, head)
    g.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.06)
    bolts.add(g)
  }
  assembly.add(bolts)

  // --- Globe (three-globe) + clouds — match globe.gl/example/clouds ---
  // Brighter than default so Blue Marble fills the aperture like the demo.
  const ambient = new THREE.AmbientLight(0xffffff, 1.15)
  const sun = new THREE.DirectionalLight(0xffffff, 2.4)
  sun.position.set(1, 0.4, 1).multiplyScalar(100)
  const fill = new THREE.DirectionalLight(0xa8c8ff, 0.55)
  fill.position.set(-1, -0.2, 0.4).multiplyScalar(80)
  globeRoot.add(ambient, sun, fill)

  const globe = new ThreeGlobe({ animateIn: false })
    .globeImageUrl(GLOBE_IMG)
    .bumpImageUrl(BUMP_IMG)
    .showAtmosphere(true)
    // Match globe.gl / reference: pale blue limb that fades outward
    .atmosphereColor('#c5e6ff')
    .atmosphereAltitude(0.2)
  globe.renderOrder = GLOBE_RENDER_ORDER
  globeRoot.add(globe)

  let clouds = null

  function boostGlobeLook() {
    prepareGlobeMeshes(globe, clipPlanes)
    const mat = globe.globeMaterial?.()
    if (mat?.isMeshPhongMaterial) {
      // Self-light from the marble so the aperture reads like the globe.gl demo
      // (Phong alone stays muddy under our shared scene exposure).
      mat.emissiveMap = mat.map || mat.emissiveMap
      mat.emissive = new THREE.Color(0xffffff)
      mat.emissiveIntensity = 1.05
      mat.color = new THREE.Color(0xffffff)
      mat.shininess = 22
      mat.specular = new THREE.Color(0x668899)
      mat.needsUpdate = true
    }
    // three-globe GlowMesh matches the reference limb. When we scale the
    // Object3D, hollowRadius must track view-space radius or the angular
    // discard eats the halo. Keep hollow ≥ Earth so glow stays OUTSIDE the
    // opaque disc (0.98× let additive blue wash the limb → "transparent" edge).
    const hollow = globe.getGlobeRadius() * globe.scale.x * 1.01
    globe.traverse((o) => {
      if (o.__globeObjType !== 'atmosphere' || !o.material?.uniforms) return
      const u = o.material.uniforms
      // Soft pale limb like the globe.gl reference (Stemkoski defaults)
      if (u.coefficient) u.coefficient.value = 0.1
      if (u.power) u.power.value = 3.5
      if (u.color) u.color.value.set('#c5e6ff')
      if (u.hollowRadius) u.hollowRadius.value = hollow
      o.material.blending = THREE.AdditiveBlending
      o.material.transparent = true
      o.material.depthWrite = false
      // depthTest on so atmosphere cannot paint over the marble limb
      o.material.depthTest = true
      o.material.needsUpdate = true
      o.renderOrder = GLOBE_RENDER_ORDER + 1
      applyApertureStencil(o.material, clipPlanes, { clip: false })
    })
  }

  globe.onGlobeReady(() => {
    boostGlobeLook()

    const baseR = globe.getGlobeRadius()
    // Same construction as https://globe.gl/example/clouds/
    new THREE.TextureLoader().load(CLOUDS_IMG, (cloudsTexture) => {
      cloudsTexture.colorSpace = THREE.SRGBColorSpace
      const cloudsMat = new THREE.MeshPhongMaterial({
        map: cloudsTexture,
        transparent: true,
        depthWrite: false,
        emissive: new THREE.Color('#203040'),
        emissiveIntensity: 0.2,
      })
      applyApertureStencil(cloudsMat, clipPlanes)
      clouds = new THREE.Mesh(
        new THREE.SphereGeometry(baseR * (1 + CLOUDS_ALT), 75, 75),
        cloudsMat,
      )
      clouds.renderOrder = GLOBE_RENDER_ORDER
      clouds.frustumCulled = false
      // Child of globe so it tracks Earth spin; local Y adds the example's drift.
      globe.add(clouds)
      disposables.push(cloudsTexture, cloudsMat, clouds.geometry)
    })
  })

  const rim = apertureRing
  const disposables = [
    metalTex,
    matHull, matDark, matLitInner, matRecess, matBolt, matBoltHead, matGlow, matHalo, matMask,
    boltGeo, headGeo, stencilMask.geometry,
  ]
  assembly.traverse((o) => {
    if (o.isMesh && o.geometry && o !== stencilMask) disposables.push(o.geometry)
  })

  function applyWindowPose() {
    const axisY = terrainState.cylAxisY || TIANGONG_CYL_AXIS_Y_DEFAULT
    const openZ = terrainState.cylOpenZ ?? TIANGONG_CYL_OPEN_Z_DEFAULT
    const cylR = terrainState.cylRadius || TIANGONG_CYL_RADIUS_DEFAULT
    root.position.set(0, axisY, openZ)
    root.scale.set(cylR, cylR, 1)
  }

  function applyGlobePose() {
    const axisY = terrainState.cylAxisY || TIANGONG_CYL_AXIS_Y_DEFAULT
    const openZ = terrainState.cylOpenZ ?? TIANGONG_CYL_OPEN_Z_DEFAULT
    // Clip anything that has punched into the lab (z > openZ).
    openClip.setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0, openZ - 0.05),
    )
    // Keep the near face behind the aperture so depth doesn't black out the window.
    let z = earthState.z
    let radius = earthState.radius
    if (z + radius >= openZ - 0.5) {
      z = openZ - 0.5 - radius
    }
    const baseR = globe.getGlobeRadius?.() || 100
    const s = radius / baseR
    globe.scale.setScalar(s)
    globeRoot.position.set(
      earthState.offsetX,
      axisY + earthState.offsetY,
      z,
    )
    // Keep atmosphere hollow just outside Earth (view-space R × scale).
    const hollow = baseR * s * 1.01
    globe.traverse((o) => {
      if (o.__globeObjType === 'atmosphere' && o.material?.uniforms?.hollowRadius) {
        o.material.uniforms.hollowRadius.value = hollow
      }
    })
  }

  applyWindowPose()
  applyGlobePose()

  function sync(view) {
    const on = view === TIANGONG_VIEW
    root.visible = on
    globeRoot.visible = on
    if (on) {
      applyWindowPose()
      applyGlobePose()
      boostGlobeLook()
    }
  }

  function update(_phase) {
    if (!root.visible) return
    applyWindowPose()
    applyGlobePose()
    // Re-apply if three-globe swapped materials after texture load
    prepareGlobeMeshes(globe, clipPlanes)
    // hollowRadius tracks scale — refresh after pose
    const hollow = (globe.getGlobeRadius?.() || 100) * globe.scale.x * 1.01
    globe.traverse((o) => {
      if (o.__globeObjType === 'atmosphere' && o.material?.uniforms?.hollowRadius) {
        o.material.uniforms.hollowRadius.value = hollow
      }
    })
    globe.rotation.y += earthState.spin
    if (clouds) {
      clouds.rotation.y += (CLOUDS_ROTATION_SPEED * Math.PI) / 180
    }
  }

  function dispose() {
    if (root.parent) root.parent.remove(root)
    if (globeRoot.parent) globeRoot.parent.remove(globeRoot)
    for (const d of disposables) {
      if (d.dispose) d.dispose()
    }
  }

  return {
    root,
    rim,
    assembly,
    globe,
    globeRoot,
    sync,
    update,
    applyPose: applyWindowPose,
    dispose,
  }
}
