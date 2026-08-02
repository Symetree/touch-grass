import * as THREE from 'three'

// Camera pose is locked — position (0, 18, 4), look-at (0, 1, -29), FOV 35.
// This is the single most protected constant set in the project. Do not adjust it,
// do not "improve" it, and do not let a resize handler drift it.
export const CAM_INTRO_END_Y = 18
export const CAM_INTRO_END_Z = 4
export const CAM_LOOK_Y = 1.0
export const CAM_LOOK_Z = -29
export const CAM_INTRO_END_FOV = 35
export const FIELD_REFERENCE_ASPECT = 16 / 9

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  return renderer
}

export function updateDPR(renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0))
}

export function updateRendererSize(renderer) {
  const TARGET_ASPECT = 16 / 9
  const winW = window.innerWidth
  const winH = window.innerHeight
  if (winW === 0 || winH === 0) return
  const isWider = (winW / winH) > TARGET_ASPECT
  const renderW = isWider ? winW : Math.ceil(winH * TARGET_ASPECT)
  const renderH = isWider ? Math.ceil(winW / TARGET_ASPECT) : winH
  renderer.setSize(renderW, renderH)
  updateDPR(renderer)
}

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(
    CAM_INTRO_END_FOV,
    16 / 9,
    0.1,
    200
  )
  camera.position.set(0, CAM_INTRO_END_Y, CAM_INTRO_END_Z)
  const lookAt = new THREE.Vector3(0, CAM_LOOK_Y, CAM_LOOK_Z)
  camera.lookAt(lookAt)
  camera.aspect = 16 / 9
  camera.updateProjectionMatrix()
  return { camera, lookAt }
}

const groundVertShader = /* glsl */`
varying float vWorldZ;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldZ = worldPos.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const groundFragShader = /* glsl */`
uniform vec3 uGroundNear;
uniform vec3 uGroundFar;
uniform float uFieldMinZ;
uniform float uFieldMaxZ;
uniform vec3 uRainFogColor;
uniform float uRainFogStrength;
varying float vWorldZ;

void main() {
  float depthT = clamp((vWorldZ - uFieldMinZ) / (uFieldMaxZ - uFieldMinZ), 0.0, 1.0);
  vec3 col = mix(uGroundFar, uGroundNear, depthT);
  float rainFog = uRainFogStrength * pow(clamp(1.0 - depthT, 0.0, 1.0), 1.8);
  col = mix(col, uRainFogColor, rainFog);
  gl_FragColor = vec4(col, 1.0);
}
`

export function createGround(fieldBounds) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  const groundMaterial = new THREE.ShaderMaterial({
    vertexShader: groundVertShader,
    fragmentShader: groundFragShader,
    uniforms: {
      uFieldMinZ:  { value: fieldMinZ },
      uFieldMaxZ:  { value: fieldMaxZ },
      uGroundNear:      { value: new THREE.Color().setRGB(0.039, 0.078, 0.024) },
      uGroundFar:       { value: new THREE.Color().setRGB(0.082, 0.149, 0.055) },
      uRainFogColor:    { value: new THREE.Vector3(0.72, 0.75, 0.68) },
      uRainFogStrength: { value: 0.0 },
    },
  })

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(fieldMaxX - fieldMinX, fieldMaxZ - fieldMinZ),
    groundMaterial
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.set((fieldMinX + fieldMaxX) / 2, 0, (fieldMinZ + fieldMaxZ) / 2)
  ground.frustumCulled = false

  return { ground, groundMaterial }
}
