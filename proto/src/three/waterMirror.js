import * as THREE from 'three'

/** Layer used only by the reflection camera — grass enables 0 + this. */
export const REFLECTION_LAYER = 2

/**
 * Planar grass reflection (brief-planar-reflection.md).
 * Reflector.js camera + textureMatrix + oblique clip — not the Reflector mesh.
 * Renders grass-only (via layers) into a full-res RT once per frame.
 */
export function createWaterMirror(renderer) {
  const virtualCamera = new THREE.PerspectiveCamera()
  const textureMatrix = new THREE.Matrix4()
  const reflectorPlane = new THREE.Plane()
  const normal = new THREE.Vector3(0, 1, 0)
  const reflectorWorldPosition = new THREE.Vector3()
  const cameraWorldPosition = new THREE.Vector3()
  const rotationMatrix = new THREE.Matrix4()
  const lookAtPosition = new THREE.Vector3(0, 0, -1)
  const clipPlane = new THREE.Vector4()
  const view = new THREE.Vector3()
  const target = new THREE.Vector3()
  const q = new THREE.Vector4()
  const bias = new THREE.Matrix4().set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0,
  )

  let rt = null
  let rtW = 0
  let rtH = 0
  const clipBias = 0.0

  function ensureRT() {
    const size = new THREE.Vector2()
    renderer.getDrawingBufferSize(size)
    const w = Math.max(2, Math.floor(size.x))
    const h = Math.max(2, Math.floor(size.y))
    if (rt && rtW === w && rtH === h) return
    if (rt) {
      rt.dispose()
      rt = null
    }
    // Unsigned byte — grass is LDR; HalfFloat CPU readback is unsupported on
    // some contexts and the shader path does not need HDR for blade colors.
    rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    })
    rt.texture.generateMipmaps = false
    rtW = w
    rtH = h
  }

  /**
   * @returns {{ texture: THREE.Texture|null, matrix: THREE.Matrix4 }}
   */
  function renderMirror({
    scene,
    camera,
    waterLevel,
    grassMaterial,
    mirrorMaterials = [],
    mirrorMeshes = [],
  }) {
    if (waterLevel <= 0) {
      return { texture: null, matrix: textureMatrix }
    }

    ensureRT()

    const wy = waterLevel
    reflectorWorldPosition.set(0, wy, 0)
    normal.set(0, 1, 0)
    cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld)

    view.subVectors(reflectorWorldPosition, cameraWorldPosition)
    // Camera below the plane — nothing to reflect for our locked cam.
    if (view.dot(normal) > 0) {
      return { texture: null, matrix: textureMatrix }
    }

    view.reflect(normal).negate()
    view.add(reflectorWorldPosition)

    rotationMatrix.extractRotation(camera.matrixWorld)
    lookAtPosition.set(0, 0, -1)
    lookAtPosition.applyMatrix4(rotationMatrix)
    lookAtPosition.add(cameraWorldPosition)

    target.subVectors(reflectorWorldPosition, lookAtPosition)
    target.reflect(normal).negate()
    target.add(reflectorWorldPosition)

    virtualCamera.position.copy(view)
    virtualCamera.up.set(0, 1, 0)
    virtualCamera.up.applyMatrix4(rotationMatrix)
    virtualCamera.up.reflect(normal)
    virtualCamera.lookAt(target)
    virtualCamera.fov = camera.fov
    virtualCamera.aspect = camera.aspect
    virtualCamera.near = camera.near
    virtualCamera.far = camera.far
    virtualCamera.updateMatrixWorld(true)

    // Layers: only grass (layer REFLECTION_LAYER).
    virtualCamera.layers.set(REFLECTION_LAYER)

    // Unmodified P first — textureMatrix must match Reflector.js (bias*P*V
    // before the Lengyel rewrite). Sampling uses world positions, so no
    // reflector mesh matrixWorld term.
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix)
    textureMatrix.copy(bias)
    textureMatrix.multiply(virtualCamera.projectionMatrix)
    textureMatrix.multiply(virtualCamera.matrixWorldInverse)

    // Oblique near-plane clip — geometry below water cut away on GPU.
    // After textureMatrix; Three's CPU frustum from the rewritten P is
    // unreliable, so frustum cull is disabled on mirrorMeshes below.
    reflectorPlane.setFromNormalAndCoplanarPoint(normal, reflectorWorldPosition)
    reflectorPlane.applyMatrix4(virtualCamera.matrixWorldInverse)
    clipPlane.set(
      reflectorPlane.normal.x,
      reflectorPlane.normal.y,
      reflectorPlane.normal.z,
      reflectorPlane.constant,
    )
    const pe = virtualCamera.projectionMatrix.elements
    q.x = (Math.sign(clipPlane.x) + pe[8]) / pe[0]
    q.y = (Math.sign(clipPlane.y) + pe[9]) / pe[5]
    q.z = -1.0
    q.w = (1.0 + pe[10]) / pe[14]
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(q))
    pe[2] = clipPlane.x
    pe[6] = clipPlane.y
    pe[10] = clipPlane.z + 1.0 - clipBias
    pe[14] = clipPlane.w

    // Grass declares projectionMatrix as a live ref to the MAIN camera's
    // matrix — must swap the uniform pointer, never .copy into it, or the
    // oblique clip permanently corrupts the main view.
    const prevProj = grassMaterial.uniforms.projectionMatrix.value
    grassMaterial.uniforms.projectionMatrix.value = virtualCamera.projectionMatrix
    grassMaterial.uniforms.modelViewMatrix.value.copy(virtualCamera.matrixWorldInverse)
    grassMaterial.uniforms.uReflectionPass.value = 1.0

    // Virtual camera sits under the water looking up — FrontSide blades face
    // away; DoubleSide for this pass only (no needsUpdate / no recompile).
    const mats = mirrorMaterials
    const sidePrev = mats.map((m) => m.side)
    for (const m of mats) m.side = THREE.DoubleSide

    const cullPrev = mirrorMeshes.map((m) => m.frustumCulled)
    for (const m of mirrorMeshes) m.frustumCulled = false

    const prevTarget = renderer.getRenderTarget()
    const prevClear = new THREE.Color()
    const prevAlpha = renderer.getClearAlpha()
    renderer.getClearColor(prevClear)
    const prevXr = renderer.xr.enabled
    const prevShadow = renderer.shadowMap.autoUpdate
    renderer.xr.enabled = false
    renderer.shadowMap.autoUpdate = false

    renderer.setRenderTarget(rt)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    renderer.render(scene, virtualCamera)

    renderer.xr.enabled = prevXr
    renderer.shadowMap.autoUpdate = prevShadow
    renderer.setRenderTarget(prevTarget)
    renderer.setClearColor(prevClear, prevAlpha)

    mats.forEach((m, i) => { m.side = sidePrev[i] })
    mirrorMeshes.forEach((m, i) => { m.frustumCulled = cullPrev[i] })

    grassMaterial.uniforms.uReflectionPass.value = 0.0
    grassMaterial.uniforms.projectionMatrix.value = prevProj
    grassMaterial.uniforms.modelViewMatrix.value.copy(camera.matrixWorldInverse)

    return { texture: rt.texture, matrix: textureMatrix }
  }

  function dispose() {
    if (rt) {
      rt.dispose()
      rt = null
    }
  }

  return { renderMirror, dispose, REFLECTION_LAYER }
}
