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

const MARBLE_IMG = '/assets/earth/earth-blue-marble.jpg'
const TOPOLOGY_IMG = '/assets/earth/earth-topology.png'
const CLOUDS_IMG = '/assets/earth/clouds.png'
const CLOUDS_ALT = 0.004
const CLOUDS_ROTATION_SPEED = -0.006 // deg/frame (globe.gl clouds example)

/**
 * Terrain matches https://globe.gl/example/clouds/ — Blue Marble + topology
 * bump via three-globe Phong. DirectionalLight tracks a geographic sun so the
 * lit hemisphere sweeps; clouds are MeshPhong + clouds.png parented under the
 * −π/2 earth mesh.
 */

/**
 * Geographic sun [lng, lat] from plot phase.
 * sunCyclesPerOrbit > 1 so the terminator visibly sweeps within a short watch
 * (Tiangong's 180s orbit alone is too slow to read as a "cycle").
 */
const SUN_CYCLES_PER_ORBIT = 3

function sunLngLatFromPhase(phase) {
  const p = ((((phase * SUN_CYCLES_PER_ORBIT) % 1) + 1) % 1)
  const longitude = p * 360 - 180
  const declination = 18 * Math.sin(p * Math.PI * 2)
  return [longitude, declination]
}

const STENCIL_REF = 1
const MASK_RENDER_ORDER = 1
const GLOBE_RENDER_ORDER = 2
/** Behind opaque Earth, with atmosphere above. */
const SPACE_RENDER_ORDER = GLOBE_RENDER_ORDER
const STAR_COUNT = 2800

/** Soft circular point sprite — additive, depth-tested against Earth. */
function createStarMaterial(clipPlanes) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1 },
    },
    vertexShader: /* glsl */`
      attribute float aSize;
      attribute vec3 aColor;
      varying vec3 vColor;
      uniform float uPixelRatio;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float dist = max(0.5, -mv.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (140.0 / dist), 0.8, 6.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d = dot(p, p);
        if (d > 1.0) discard;
        float a = exp(-d * 3.4);
        gl_FragColor = vec4(vColor * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  applyApertureStencil(mat, clipPlanes, { clip: true })
  return mat
}

/**
 * Space plate + stars on the far side of Earth (camera looks roughly −Z).
 * Unit-radius; parent scale = earthState.radius.
 */
function createSpaceField(clipPlanes) {
  const space = new THREE.Group()

  const backMat = new THREE.MeshBasicMaterial({
    color: 0x010208,
    depthWrite: true,
    depthTest: true,
    fog: false,
    toneMapped: false,
  })
  applyApertureStencil(backMat, clipPlanes, { clip: true })
  const back = new THREE.Mesh(new THREE.CircleGeometry(2.85, 64), backMat)
  back.position.z = -2.45
  back.renderOrder = SPACE_RENDER_ORDER
  back.frustumCulled = false
  space.add(back)

  const positions = new Float32Array(STAR_COUNT * 3)
  const colors = new Float32Array(STAR_COUNT * 3)
  const sizes = new Float32Array(STAR_COUNT)
  for (let i = 0; i < STAR_COUNT; i++) {
    const a = Math.random() * Math.PI * 2
    // Disc density — denser core reads richer through the porthole.
    const rad = Math.pow(Math.random(), 0.55) * 2.65
    positions[i * 3] = Math.cos(a) * rad
    positions[i * 3 + 1] = Math.sin(a) * rad
    positions[i * 3 + 2] = -2.12 - Math.random() * 0.28

    const roll = Math.random()
    let r = 0.85 + Math.random() * 0.15
    let g = 0.88 + Math.random() * 0.12
    let b = 0.95 + Math.random() * 0.05
    if (roll < 0.12) {
      // Cool blue giants
      r = 0.55 + Math.random() * 0.2
      g = 0.7 + Math.random() * 0.15
      b = 1.0
    } else if (roll < 0.2) {
      // Warm
      r = 1.0
      g = 0.75 + Math.random() * 0.15
      b = 0.55 + Math.random() * 0.15
    }
    const bri = 0.45 + Math.random() * 0.55
    colors[i * 3] = r * bri
    colors[i * 3 + 1] = g * bri
    colors[i * 3 + 2] = b * bri
    sizes[i] = 0.7 + Math.random() * 2.4
    // Occasional brighter spark
    if (Math.random() < 0.04) sizes[i] *= 1.8
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))

  const starMat = createStarMaterial(clipPlanes)
  const stars = new THREE.Points(geo, starMat)
  stars.renderOrder = SPACE_RENDER_ORDER
  stars.frustumCulled = false
  space.add(stars)

  return { space, backMat, starMat, geo, backGeo: back.geometry }
}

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

export function createEarthWindow({ scene, renderer, camera }) {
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

  // Space plate + stars behind Earth (unit space × earth radius).
  const { space, backMat, starMat, geo: starGeo, backGeo } = createSpaceField(clipPlanes)
  globeRoot.add(space)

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

  // --- Globe (three-globe) + Blue Marble + clouds ---
  // Strong key light so the day hemisphere matches globe.gl demo punch.
  const ambient = new THREE.AmbientLight(0xffffff, 0.4)
  const sun = new THREE.DirectionalLight(0xfff5e8, 4.2)
  sun.position.set(1, 0.4, 1).multiplyScalar(100)
  const fill = new THREE.DirectionalLight(0x6080c0, 0.28)
  fill.position.set(-1, -0.2, 0.4).multiplyScalar(80)
  globeRoot.add(ambient, sun, fill)

  const _sunDir = new THREE.Vector3(1, 0.2, 0.1).normalize()
  const _sunLngLat = new THREE.Vector2()
  const _sunObj = new THREE.Vector3()
  // Cupola / lab Earthshine: 1 = day side facing porthole, 0 = night side.
  const _litDay = new THREE.Color(0xc8d6e8)
  const _litNight = new THREE.Color(0x6a7380)
  const _recDay = new THREE.Color(0x8aa0b8)
  const _recNight = new THREE.Color(0x4a5568)
  const _globeCenter = new THREE.Vector3()
  const _toPorthole = new THREE.Vector3()
  let dayFacingRaw = 0.65
  let dayFacing = 0.65
  let clouds = null
  let earthMesh = null

  // Same terrain stack as https://globe.gl/example/clouds/
  const globe = new ThreeGlobe({ animateIn: false })
    .globeImageUrl(MARBLE_IMG)
    .bumpImageUrl(TOPOLOGY_IMG)
    .showAtmosphere(true)
    // Soft sky-blue limb (between pale #c5e6ff and saturated #3d8fff)
    .atmosphereColor('#7eb8f0')
    .atmosphereAltitude(0.2)
  globe.renderOrder = GLOBE_RENDER_ORDER
  globeRoot.add(globe)

  function boostGlobeLook() {
    prepareGlobeMeshes(globe, clipPlanes)
    // three-globe GlowMesh matches the reference limb. When we scale the
    // Object3D, hollowRadius must track view-space radius or the angular
    // discard eats the halo. Keep hollow ≥ Earth so glow stays OUTSIDE the
    // opaque disc (0.98× let additive blue wash the limb → "transparent" edge).
    const hollow = globe.getGlobeRadius() * globe.scale.x * 1.01
    globe.traverse((o) => {
      if (o.__globeObjType !== 'atmosphere' || !o.material?.uniforms) return
      const u = o.material.uniforms
      // Soft sky-blue limb — clearer than white, quieter than full azure
      if (u.coefficient) u.coefficient.value = 0.22
      if (u.power) u.power.value = 3.6
      if (u.color) u.color.value.set('#7eb8f0')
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

  function applyCupolaEarthshine(d) {
    matLitInner.color.copy(_litNight).lerp(_litDay, d)
    matRecess.color.copy(_recNight).lerp(_recDay, d)
    matGlow.opacity = 0.18 + 0.37 * d
    matHalo.opacity = 0.04 + 0.16 * d
  }

  function refreshDayFacing() {
    globe.updateMatrixWorld(true)
    globeRoot.getWorldPosition(_globeCenter)
    // Hemisphere facing the Cupola aperture (not the camera) — Earth is offset
    // far off-axis, so camera→globe would mis-time day/night vs the framed disc.
    const axisY = terrainState.cylAxisY || TIANGONG_CYL_AXIS_Y_DEFAULT
    const openZ = terrainState.cylOpenZ ?? TIANGONG_CYL_OPEN_Z_DEFAULT
    _toPorthole.set(0, axisY, openZ).sub(_globeCenter).normalize()

    // Geometric lit fraction of the facing disc (_sunDir is world-space from syncSun).
    const cosPhase = THREE.MathUtils.clamp(_toPorthole.dot(_sunDir), -1, 1)
    const geoLit = 0.5 * (1 + cosPhase)
    // Phong night-side still has some ambient — bias so lab Earthshine trails.
    const visualLit = THREE.MathUtils.clamp(geoLit - 0.08, 0, 1)
    dayFacingRaw += (visualLit - dayFacingRaw) * 0.05
    // Majority gate: keep the lab bright until night clearly dominates the
    // porthole (and dark until day does). Stops mid-terminator leading.
    const nightAmt = 1 - dayFacingRaw
    const gated = nightAmt <= 0.45 ? 1
      : nightAmt >= 0.60 ? 0
      : 1 - (nightAmt - 0.45) / (0.60 - 0.45)
    dayFacing += (gated - dayFacing) * 0.08
    applyCupolaEarthshine(dayFacing)
    ambient.intensity = 0.22 + 0.28 * dayFacing
  }

  function findEarthMesh() {
    earthMesh = null
    globe.traverse((o) => {
      if (o.__globeObjType === 'globe') earthMesh = o
    })
    return earthMesh
  }

  function syncSun(phase) {
    const [lng, lat] = sunLngLatFromPhase(phase ?? 0.25)
    _sunLngLat.set(lng, lat)
    // Geographic sun in earth-mesh object space (three-globe mesh is −π/2 Y).
    const theta = (90 - lng) * Math.PI / 180
    const phi = (90 - lat) * Math.PI / 180
    _sunObj.set(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    ).normalize()
    if (!earthMesh) findEarthMesh()
    const frame = earthMesh || globe
    frame.updateMatrixWorld(true)
    // World-space sun for Phong marble + clouds DirectionalLight.
    _sunDir.copy(_sunObj).transformDirection(frame.matrixWorld)
    sun.position.copy(_sunDir).multiplyScalar(120)
  }

  const loader = new THREE.TextureLoader()

  globe.onGlobeReady(() => {
    boostGlobeLook()

    const baseR = globe.getGlobeRadius()
    // Same construction as https://globe.gl/example/clouds/ — MeshPhong +
    // clouds.png (white + alpha). Parent under the earth mesh (−π/2 Y) so UVs
    // stay locked to the marble; drift with local Y rotation.
    loader.load(CLOUDS_IMG, (cloudsTexture) => {
      cloudsTexture.colorSpace = THREE.SRGBColorSpace
      cloudsTexture.anisotropy = 4
      const cloudsMat = new THREE.MeshPhongMaterial({
        map: cloudsTexture,
        transparent: true,
        depthWrite: false,
      })
      applyApertureStencil(cloudsMat, clipPlanes)
      clouds = new THREE.Mesh(
        new THREE.SphereGeometry(baseR * (1 + CLOUDS_ALT), 75, 75),
        cloudsMat,
      )
      clouds.renderOrder = GLOBE_RENDER_ORDER + 0.5
      clouds.frustumCulled = false
      findEarthMesh()
      ;(earthMesh || globe).add(clouds)
      disposables.push(cloudsTexture, cloudsMat, clouds.geometry)
    })
  })

  const rim = apertureRing
  const disposables = [
    metalTex,
    matHull, matDark, matLitInner, matRecess, matBolt, matBoltHead, matGlow, matHalo, matMask,
    backMat, starMat, starGeo, backGeo,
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
    // Space field tracks Earth size; stays behind the marble (local −Z).
    space.scale.setScalar(radius)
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

  function update(phase) {
    if (!root.visible) return
    applyWindowPose()
    applyGlobePose()
    // Re-apply if three-globe swapped materials after texture load
    prepareGlobeMeshes(globe, clipPlanes)
    const hollow = (globe.getGlobeRadius?.() || 100) * globe.scale.x * 1.01
    globe.traverse((o) => {
      if (o.__globeObjType === 'atmosphere' && o.material?.uniforms?.hollowRadius) {
        o.material.uniforms.hollowRadius.value = hollow
      }
    })
    // Spin earth; drift clouds like globe.gl example (local Y deg/frame).
    globe.rotation.y += earthState.spin
    if (clouds) {
      clouds.rotation.y += CLOUDS_ROTATION_SPEED * Math.PI / 180
    }
    syncSun(phase)
    refreshDayFacing()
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
    /** 0 = night facing porthole, 1 = day facing (smoothed). */
    get dayFacing() { return dayFacing },
  }
}
