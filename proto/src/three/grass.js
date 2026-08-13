import * as THREE from 'three'
import { grassVertexShader } from './shaders/grass.vert.js'
import { grassFragmentShader } from './shaders/grass.frag.js'
import { SPECIES_LOOK, LAWN_MOW_TINT } from './speciesLook.js'
import {
  CAM_INTRO_END_Y, CAM_INTRO_END_Z, CAM_LOOK_Y, CAM_LOOK_Z,
  CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT,
} from './scene.js'
import { REFLECTION_LAYER } from './waterMirror.js'
import { lotUniforms } from '../game/lot.js'
import { trayUniforms, stripLightUniforms } from '../game/tiangong.js'
import { TIANGONG_CYL_AXIS_Y_DEFAULT } from './terrain.js'

// Blade counts, segment counts and every geometry constant below move across
// unchanged from index.html. NEAR_COUNT/FAR_COUNT/VERY_FAR_COUNT are
// 50,000/80,000/55,000 in the source file — this does not match the
// documentation in .cursor/context.md (145,000/100,000/50,000, "295k blades")
// or the console.log label further down. Code wins; the mismatch is flagged
// in the report, not fixed here.
export const NEAR_COUNT = 50000
export const NEAR_SEGS = 3
export const FAR_COUNT = 80000
export const VERY_FAR_COUNT = 55000
export const RAIN_COUNT = 50000
// BLADE_COUNT intentionally omits VERY_FAR_COUNT, matching the original —
// it's only used below to size a placement-column helper that's itself dead
// code (see _grassPlacementCols/_grassSlotW).
export const BLADE_COUNT = NEAR_COUNT + FAR_COUNT

// Field bounds are computed once from the locked camera frustum raycast to
// Y=0, using a 16:9 reference aspect, then expanded 6% on all sides.
export function computeFieldBounds() {
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const boundsRaycaster = new THREE.Raycaster()

  function frustumGroundRect(camY, camZ, fov) {
    const boundsCam = new THREE.PerspectiveCamera(
      fov, FIELD_REFERENCE_ASPECT, 0.1, 200
    )
    boundsCam.position.set(0, camY, camZ)
    boundsCam.lookAt(0, CAM_LOOK_Y, CAM_LOOK_Z)
    boundsCam.updateProjectionMatrix()
    boundsCam.updateMatrixWorld(true)

    const hits = []
    for (let xi = -1; xi <= 1; xi++) {
      for (let yi = -1; yi <= 1; yi++) {
        boundsRaycaster.setFromCamera(new THREE.Vector2(xi, yi), boundsCam)
        if (boundsRaycaster.ray.direction.y >= -0.001) continue
        const pt = new THREE.Vector3()
        if (!boundsRaycaster.ray.intersectPlane(plane, pt)) continue
        hits.push(pt)
      }
    }

    const xs = hits.map(p => p.x)
    const zs = hits.map(p => p.z)
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    }
  }

  const locked = frustumGroundRect(CAM_INTRO_END_Y, CAM_INTRO_END_Z, CAM_INTRO_END_FOV)
  const visW = locked.maxX - locked.minX
  const visD = locked.maxZ - locked.minZ
  const fieldMinX = locked.minX - visW * 0.06
  const fieldMaxX = locked.maxX + visW * 0.06
  const fieldMinZ = locked.minZ - visD * 0.06
  const fieldMaxZ = locked.maxZ + visD * 0.06

  console.log(
    'Field bounds (fixed, aspect', FIELD_REFERENCE_ASPECT.toFixed(3) + '):',
    fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ
  )

  return { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ }
}

// xHalfAtZ(worldZ) — near/far X half-width lerp used to keep the field's
// silhouette matching the locked frustum at every depth.
// grassXHalfFar = half the full field width (from the Y=0 bounds raycast).
// grassXHalfNear = half the X-intercept spread of the frustum corners against
// the fieldMaxZ plane (the edge of the field closest to the camera).
export function createXHalfAtZ(fieldBounds) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  const grassXHalfFar = (fieldMaxX - fieldMinX) / 2

  let grassXHalfNear
  {
    const boundsRaycaster = new THREE.Raycaster()
    const boundsCam = new THREE.PerspectiveCamera(
      CAM_INTRO_END_FOV, FIELD_REFERENCE_ASPECT, 0.1, 200
    )
    boundsCam.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
    boundsCam.lookAt(0, CAM_LOOK_Y, CAM_LOOK_Z)
    boundsCam.updateProjectionMatrix()
    boundsCam.updateMatrixWorld(true)
    const xs = []
    for (let xi = -1; xi <= 1; xi++) {
      for (let yi = -1; yi <= 1; yi++) {
        boundsRaycaster.setFromCamera(new THREE.Vector2(xi, yi), boundsCam)
        const dir = boundsRaycaster.ray.direction
        const orig = boundsRaycaster.ray.origin
        if (Math.abs(dir.z) < 0.001) continue
        const t = (fieldMaxZ - orig.z) / dir.z
        if (t <= 0) continue
        xs.push(orig.x + t * dir.x)
      }
    }
    grassXHalfNear = (Math.max(...xs) - Math.min(...xs)) / 2
  }

  console.log('xHalfAtZ near edge (fieldMaxZ):', xHalfAtZ(fieldMaxZ))
  console.log('xHalfAtZ far edge (fieldMinZ):', xHalfAtZ(fieldMinZ))

  function xHalfAtZ(worldZ) {
    const depthT = (worldZ - fieldMinZ) / (fieldMaxZ - fieldMinZ)
    const baseHalf = grassXHalfFar + (grassXHalfNear - grassXHalfFar) * depthT
    const margin = 2.5 + (1.5 - 2.5) * depthT
    return baseHalf + margin
  }

  return xHalfAtZ
}

export function buildGrassGeometry(segments) {
  const geo = new THREE.PlaneGeometry(1, 1, 1, segments)
  geo.translate(0, 0.5, 0)
  return geo
}

export function populateGrassMesh(mesh, count, tier, fieldBounds, xHalfAtZ, cylRadius = 0) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
  const geo = mesh.geometry
  const aHeight = new Float32Array(count)
  const aWidth  = new Float32Array(count)
  const aLean   = new Float32Array(count)
  const aRandom = new Float32Array(count)
  const aCylTheta = new Float32Array(count)
  geo.setAttribute('aHeight', new THREE.InstancedBufferAttribute(aHeight, 1))
  geo.setAttribute('aWidth',  new THREE.InstancedBufferAttribute(aWidth, 1))
  geo.setAttribute('aLean',   new THREE.InstancedBufferAttribute(aLean, 1))
  geo.setAttribute('aRandom', new THREE.InstancedBufferAttribute(aRandom, 1))
  geo.setAttribute('aCylTheta', new THREE.InstancedBufferAttribute(aCylTheta, 1))

  const fieldCenterX = (fieldMinX + fieldMaxX) / 2
  const dummy = new THREE.Object3D()
  // Full tube: θ ∈ [0, 2π). θ=0 at the trough; equal blades per arc length.
  const useTube = cylRadius > 0

  for (let n = 0; n < count; n++) {
    const zT  = tier === 'near'
      ? 0.28 + Math.pow(Math.random(), 0.22) * 0.72
      : tier === 'far'
      ? Math.pow(Math.random(), 1.4) * 0.95
      : Math.pow(Math.random(), 1.8) * 0.98
    const z   = fieldMinZ + zT * (fieldMaxZ - fieldMinZ)
    const xHalf = xHalfAtZ(z)
    let x
    let theta = 0
    if (useTube) {
      theta = Math.random() * Math.PI * 2
      x = fieldCenterX + cylRadius * Math.sin(theta)
    } else {
      x = fieldCenterX + (Math.random() * 2 - 1) * xHalf
    }
    const depthT  = (z - fieldMinZ) / (fieldMaxZ - fieldMinZ)
    const height  = 0.4 + Math.random() * 0.8
    const lean    = -0.25 + Math.random() * 0.7
    const random  = Math.random()
    const widthBase = 0.018 + Math.random() * 0.017
    const width   = widthBase * (0.8 + depthT * 0.3)
    aHeight[n] = height
    aLean[n]   = lean
    aRandom[n] = random
    aWidth[n]  = width
    aCylTheta[n] = theta
    dummy.position.set(x, 0, z)
    dummy.rotation.set(0, 0, 0)
    dummy.updateMatrix()
    mesh.setMatrixAt(n, dummy.matrix)
  }
  mesh.instanceMatrix.needsUpdate = true
}

export function createGrassMaterials({ camera, fieldBounds, trailTexture, fieldTexture }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  const grassMaterial = new THREE.ShaderMaterial({
    vertexShader: grassVertexShader,
    fragmentShader: grassFragmentShader,
    // Landmine: this is FrontSide in the working file today, for all three
    // tiers, even though .cursor/context.md and .cursor/design.md document
    // grassNear as DoubleSide ("Not applied — reverted to DoubleSide").
    // Whatever the file does wins: preserved as FrontSide, unresolved.
    side: THREE.FrontSide,
    uniforms: {
      projectionMatrix: { value: camera.projectionMatrix },
      modelViewMatrix:  { value: new THREE.Matrix4() },
      uTime:            { value: 0 },
      uGustFrontX:      { value: 0 },
      uGustStrength:    { value: 0 },
      uGustWidth:       { value: 50 },
      uGustBlend:       { value: 0.0 },
      uGustDirX:        { value: 1 },
      uGustDirZ:        { value: 0 },
      uAmbientStrength: { value: 0.18 },
      uAmbientDirX:     { value: 0.92 },
      uAmbientDirZ:     { value: 0.38 },
      uTrail:           { value: trailTexture },
      uField:           { value: fieldTexture },
      uMowMap:          { value: trailTexture },
      uCutHeight:       { value: 0.20 },
      uCursorSpeed:     { value: 0 },
      uTrailStrengthX:  { value: 0.8 },
      uTrailStrengthZ:  { value: 0.8 },
      uFieldMinX:       { value: fieldMinX },
      uFieldMinZ:       { value: fieldMinZ },
      uFieldInvW:       { value: 1.0 / (fieldMaxX - fieldMinX) },
      uFieldInvD:       { value: 1.0 / (fieldMaxZ - fieldMinZ) },
      uFieldMaxZ:       { value: fieldMaxZ },
      ...lotUniforms(false),
      ...trayUniforms(false),
      ...stripLightUniforms(false),
      uBaseColor:       { value: new THREE.Vector3(58 / 255, 100 / 255, 40 / 255) },
      uMidColor:        { value: new THREE.Vector3(78 / 255, 130 / 255, 48 / 255) },
      uTipPale:         { value: new THREE.Vector3(168 / 255, 216 / 255, 96 / 255) },
      uTipBright:       { value: new THREE.Vector3(194 / 255, 232 / 255, 112 / 255) },
      uSpecColor:       { value: new THREE.Vector3(0.9, 1.0, 0.7) },
      uSunDir:          { value: new THREE.Vector2(0.35, 0.75) },
      uLightMin:        { value: 0.62 },
      uAOMin:           { value: 0.32 },
      uBentBase:        { value: new THREE.Color(32 / 255, 62 / 255, 18 / 255) },
      uBentMid:         { value: new THREE.Color(42 / 255, 78 / 255, 25 / 255) },
      uBentTipLo:       { value: new THREE.Color(65 / 255, 118 / 255, 40 / 255) },
      uBentTipHi:       { value: new THREE.Color(90 / 255, 152 / 255, 58 / 255) },
      uHazeColor:       { value: new THREE.Vector3(0.13, 0.22, 0.09) },
      uHazeDensity:     { value: 0.0 },
      // Tiangong vacuum — force hazeMix to 1 (no atmospheric perspective).
      uNoHaze:          { value: 0.0 },
      uRainFogColor:    { value: new THREE.Vector3(0.72, 0.75, 0.68) },
      uRainFogStrength: { value: 0.0 },
      uPerfMode:        { value: 0.0 },
      uTrailActive:     { value: 0.0 },
      uMowActive:       { value: 0.0 },
      // Terrain amp + water level + pool depth (brief-water-swap.md).
      // Normandy: amp on, water/pool off. Everglades: all three. Others: 0.
      uTerrainAmp:      { value: 0.0 },
      uTerrainStyle:    { value: 0.0 },
      uCylRadius:       { value: 0.0 },
      uCylAxisY:        { value: 0.0 },
      uCylOpenZ:        { value: -1e6 },
      uCylSpin:         { value: 0.0 },
      uAlignToTerrain:  { value: 0.0 },
      uWaterLevel:      { value: 0.0 },
      uPoolDepth:       { value: 0.0 },
      // Everglades baked shape map (off elsewhere).
      uBedMap:          { value: null },
      uBedMapActive:    { value: 0.0 },
      uBedMapRect:      { value: new THREE.Vector4(0, 0, 1, 1) },
      // Continuous sow map (same circle as mow) — plain step override for
      // species only, never blended. See sow.js / shaders/trail.js.
      uSowMap:          { value: trailTexture },
      uSowActive:       { value: 0.0 },
      // Planar reflection pass — near-shore cull (brief-planar-reflection.md).
      uReflectionPass:  { value: 0.0 },
      // ~0.15 keeps ~34% of Everglades blades (amp 0.8) — near-waterline only.
      uReflectReach:    { value: 0.15 },
      // Wild area fraction (1 = full). Nullarbor ~0.28, Svalbard tussock slumps ~0.38.
      uWildCover:       { value: 1.0 },
      // 0 = sparse scrub (Nullarbor/Sinai). 1 = Svalbard slumps. 2 = Chernobyl overgrown.
      uWildMode:        { value: 0.0 },
      uWildHeightScale: { value: 1.0 },
      uWildClumpBoost:  { value: 1.0 },
      uWildPlotTintMul: { value: new THREE.Vector3(1, 1, 1) },
      uWildPlotTintAdd: { value: new THREE.Vector3(0, 0, 0) },
      uWildPatchBrownMul: { value: new THREE.Vector3(1, 1, 1) },
      uWildPatchBrownAdd: { value: new THREE.Vector3(0, 0, 0) },
      uWildPatchGreenMul: { value: new THREE.Vector3(1, 1, 1) },
      uWildPatchGreenAdd: { value: new THREE.Vector3(0, 0, 0) },
      uEarthDayFacing:  { value: 1.0 },
      // Per-species look table (speciesLook.js) — indexed by vSpecies.
      // Height is a lo/hi remap of aHeight; clump is a spatial modulator
      // (Wild only). Lean feeds posture sine terms only. Head 1 = cereal ear.
      uSpeciesHeightLo: { value: SPECIES_LOOK.map((s) => s.heightLo) },
      uSpeciesHeightHi: { value: SPECIES_LOOK.map((s) => s.heightHi) },
      uSpeciesLean:     { value: SPECIES_LOOK.map((s) => s.lean) },
      uSpeciesClump:    { value: SPECIES_LOOK.map((s) => s.clump) },
      uSpeciesHead:     { value: SPECIES_LOOK.map((s) => s.head) },
      uSpeciesGloss:    { value: SPECIES_LOOK.map((s) => s.gloss) },
      uSpeciesTintMul:  { value: SPECIES_LOOK.map((s) => new THREE.Vector3(...s.tintMul)) },
      uSpeciesTintAdd:  { value: SPECIES_LOOK.map((s) => new THREE.Vector3(...s.tintAdd)) },
      // Mown backyard sward — replaces the species tint where uLotActive is 1.
      uLawnTintMul:     { value: new THREE.Vector3(...LAWN_MOW_TINT.tintMul) },
      uLawnTintAdd:     { value: new THREE.Vector3(...LAWN_MOW_TINT.tintAdd) },
    },
  })
  // Matches index.html's one-time normalize right after uFieldMinX/etc are
  // set (order doesn't matter here since we set field values at construction
  // above) — DAY_SNAPSHOT (weather.js) captures this normalized value.
  grassMaterial.uniforms.uSunDir.value.normalize()

  const grassMaterialFar = grassMaterial.clone()
  grassMaterialFar.side = THREE.FrontSide
  grassMaterialFar.uniforms = grassMaterial.uniforms

  const grassMaterialVeryFar = grassMaterial.clone()
  grassMaterialVeryFar.side = THREE.FrontSide
  grassMaterialVeryFar.uniforms = grassMaterial.uniforms

  return { grassMaterial, grassMaterialFar, grassMaterialVeryFar }
}

export function createGrassSystem({ scene, fieldBounds, xHalfAtZ, materials }) {
  const { grassMaterial, grassMaterialFar, grassMaterialVeryFar } = materials
  let placementCylRadius = 0
  // Bump when tube placement semantics change so same-R HMR still repopulates.
  const TUBE_PLACEMENT_REV = 2
  let placementRev = 0

  function buildGrassNearMesh(count, segments) {
    const mesh = new THREE.InstancedMesh(buildGrassGeometry(segments), grassMaterial, count)
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.updateMatrixWorld(true)
    populateGrassMesh(mesh, count, 'near', fieldBounds, xHalfAtZ, placementCylRadius)
    return mesh
  }

  function buildGrassFarMesh(count) {
    const mesh = new THREE.InstancedMesh(buildGrassGeometry(2), grassMaterialFar, count)
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.updateMatrixWorld(true)
    populateGrassMesh(mesh, count, 'far', fieldBounds, xHalfAtZ, placementCylRadius)
    return mesh
  }

  function buildGrassVeryFarMesh(count) {
    const mesh = new THREE.InstancedMesh(buildGrassGeometry(1), grassMaterialVeryFar, count)
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.updateMatrixWorld(true)
    populateGrassMesh(mesh, count, 'veryFar', fieldBounds, xHalfAtZ, placementCylRadius)
    return mesh
  }

  function applyGrassBoundingSphere(mesh, sphere) {
    if (sphere) {
      mesh.geometry.boundingSphere = sphere.clone()
      mesh.frustumCulled = true
    }
  }

  let grassFieldSphere

  function setGrassBoundingSpheres(near, far, veryFar) {
    const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds
    const cx = (fieldMinX + fieldMaxX) * 0.5
    const cz = (fieldMinZ + fieldMaxZ) * 0.5
    const rx = (fieldMaxX - fieldMinX) * 0.5
    const rz = (fieldMaxZ - fieldMinZ) * 0.5
    // Flat plots: low meadow. Tube: full circle around the axis.
    let cy = 0.6
    let rExtra = 1.2
    if (placementCylRadius > 0) {
      cy = TIANGONG_CYL_AXIS_Y_DEFAULT
      rExtra = placementCylRadius + 2.0
    }
    const sphere = new THREE.Sphere(
      new THREE.Vector3(cx, cy, cz),
      Math.sqrt(rx * rx + rz * rz + rExtra * rExtra)
    )
    grassFieldSphere = sphere.clone()
    for (const m of [near, far, veryFar]) {
      m.geometry.boundingSphere = sphere.clone()
      m.frustumCulled = true
    }
  }

  function repopulateGrassTier(mesh, count, tier, buildFn) {
    if (count > mesh.instanceMatrix.count) {
      if (mesh.parent) mesh.parent.remove(mesh)
      mesh.geometry.dispose()
      mesh = buildFn(count)
      applyGrassBoundingSphere(mesh, grassFieldSphere)
      mesh.layers.enable(0)
      mesh.layers.enable(REFLECTION_LAYER)
      scene.add(mesh)
      return mesh
    }
    populateGrassMesh(mesh, count, tier, fieldBounds, xHalfAtZ, placementCylRadius)
    mesh.count = count
    return mesh
  }

  let grassNear    = buildGrassNearMesh(NEAR_COUNT, NEAR_SEGS)
  let grassFar     = buildGrassFarMesh(FAR_COUNT)
  let grassVeryFar = buildGrassVeryFarMesh(VERY_FAR_COUNT)

  setGrassBoundingSpheres(grassNear, grassFar, grassVeryFar)

  scene.add(grassNear)
  scene.add(grassFar)
  scene.add(grassVeryFar)
  // Main camera sees layer 0; reflection camera sees REFLECTION_LAYER only.
  for (const m of [grassNear, grassFar, grassVeryFar]) {
    m.layers.enable(0)
    m.layers.enable(REFLECTION_LAYER)
  }

  // _grassPlacementCols/_grassSlotW from index.html are computed and never
  // read anywhere in the original file — dead code, intentionally not ported.

  function populateGrassInstances(nearCount, farCount, vfarCount) {
    nearCount = nearCount ?? NEAR_COUNT
    farCount  = farCount  ?? FAR_COUNT
    vfarCount = vfarCount ?? VERY_FAR_COUNT

    grassNear = repopulateGrassTier(
      grassNear, nearCount, 'near', (c) => buildGrassNearMesh(c, NEAR_SEGS)
    )
    grassFar = repopulateGrassTier(
      grassFar, farCount, 'far', (c) => buildGrassFarMesh(c)
    )
    grassVeryFar = repopulateGrassTier(
      grassVeryFar, vfarCount, 'veryFar', (c) => buildGrassVeryFarMesh(c)
    )
    setGrassBoundingSpheres(grassNear, grassFar, grassVeryFar)
    return { grassNear, grassFar, grassVeryFar }
  }

  /** Tiangong: full-circle tube placement (~2× blades). Other plots: flat XZ. */
  function setPlacementCylRadius(radius) {
    const next = radius > 0 ? radius : 0
    const wantRev = next > 0 ? TUBE_PLACEMENT_REV : 0
    if (Math.abs(next - placementCylRadius) < 1e-4 && placementRev === wantRev) return
    placementCylRadius = next
    placementRev = wantRev
    if (next > 0) {
      populateGrassInstances(NEAR_COUNT * 2, FAR_COUNT * 2, VERY_FAR_COUNT * 2)
    } else {
      populateGrassInstances()
    }
  }

  return {
    get grassNear() { return grassNear },
    get grassFar() { return grassFar },
    get grassVeryFar() { return grassVeryFar },
    populateGrassInstances,
    setPlacementCylRadius,
    dispose() {
      for (const m of [grassNear, grassFar, grassVeryFar]) {
        if (m.parent) m.parent.remove(m)
        m.geometry.dispose()
      }
      grassMaterial.dispose()
      grassMaterialFar.dispose()
      grassMaterialVeryFar.dispose()
    },
  }
}
