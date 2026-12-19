import * as THREE from 'three'

const FLAKE_HW = 0.5
const FLAKE_HH = 0.5
// Fewer than rain streaks — soft flakes read denser per particle
export const SNOW_COUNT = 28000

const snowVertSrc = /* glsl */`
uniform float uSnowT;
uniform float uFieldMinZ;
uniform float uFieldDepth;
uniform float uBlizzard;

attribute vec3  aPos;
attribute float aSpeed;
attribute float aAlpha;
attribute float aSize;

varying float vAlpha;
varying float vDepthT;
varying vec2  vQuad;

void main() {
  float depthT = clamp((aPos.z - uFieldMinZ) / uFieldDepth, 0.0, 1.0);
  float perspScale = 0.35 + depthT * 0.65;
  vDepthT = depthT;
  vAlpha = aAlpha * uSnowT;
  vQuad = position.xy; // ±0.5 quad → treat as ±1 after *2

  float size = mix(0.06, 0.07, uBlizzard) * mix(0.55, 1.05, aSize) * perspScale;
  vec3 camRight = vec3(modelViewMatrix[0][0], modelViewMatrix[1][0], modelViewMatrix[2][0]);
  vec3 camUp    = vec3(modelViewMatrix[0][1], modelViewMatrix[1][1], modelViewMatrix[2][1]);
  vec2 q = position.xy * 2.0; // ±1
  vec3 worldPos = aPos + camRight * (q.x * size) + camUp * (q.y * size);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
}
`

const snowFragSrc = /* glsl */`
uniform vec3 uSnowColor;

varying float vAlpha;
varying float vDepthT;
varying vec2  vQuad;

void main() {
  float hazeFade   = clamp(0.05 + vDepthT * 0.95, 0.0, 1.0);
  float depthAlpha = 0.35 + vDepthT * 0.65;
  float r = length(vQuad * 2.0);
  float soft = smoothstep(1.0, 0.22, r);
  float a = vAlpha * hazeFade * depthAlpha * soft * 0.95;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uSnowColor, a);
}
`

/**
 * Cold precip only — rain stays in rain.js unchanged.
 * Snow = cold rain; blizzard = cold storm (denser, faster, similar flake size).
 */
export function createSnowSystem({ scene, fieldBounds, snowCount = SNOW_COUNT }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  const snowMat = new THREE.ShaderMaterial({
    vertexShader: snowVertSrc,
    fragmentShader: snowFragSrc,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uSnowT:      { value: 0.0 },
      uSnowColor:  { value: new THREE.Vector3(0.92, 0.95, 0.99) },
      uFieldMinZ:  { value: fieldMinZ },
      uFieldDepth: { value: fieldMaxZ - fieldMinZ },
      uBlizzard:   { value: 0.0 },
    },
  })

  let blizzardMode = false
  let active = false

  function createFlakeGeo() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      -FLAKE_HW, -FLAKE_HH, 0,   FLAKE_HW, -FLAKE_HH, 0,   FLAKE_HW,  FLAKE_HH, 0,
      -FLAKE_HW, -FLAKE_HH, 0,   FLAKE_HW,  FLAKE_HH, 0,  -FLAKE_HW,  FLAKE_HH, 0,
    ]), 3))
    return geo
  }

  function initFlake(i, pool, packColumn) {
    const z = fieldMinZ + Math.random() * (fieldMaxZ - fieldMinZ)
    pool.posArr[i * 3]     = fieldMinX + Math.random() * (fieldMaxX - fieldMinX)
    pool.posArr[i * 3 + 1] = packColumn
      ? (-1.0 + Math.random() * 32.0)
      : (-2.0 + Math.random() * 34.0)
    pool.posArr[i * 3 + 2] = z
    const depthT = Math.min(1, Math.max(0, (z - fieldMinZ) / (fieldMaxZ - fieldMinZ)))
    pool.speedArr[i] = (0.80 + Math.random() * 0.40) * (0.6 + depthT * 0.9)
    pool.alphaArr[i] = 0.35 + Math.random() * 0.4
    pool.sizeArr[i]  = 0.4 + Math.pow(Math.random(), 2.0) * 1.2
  }

  function buildPool(count) {
    const geo = createFlakeGeo()
    const posArr   = new Float32Array(count * 3)
    const speedArr = new Float32Array(count)
    const alphaArr = new Float32Array(count)
    const sizeArr  = new Float32Array(count)
    const posBuf = new THREE.InstancedBufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage)
    const speedBuf = new THREE.InstancedBufferAttribute(speedArr, 1).setUsage(THREE.StaticDrawUsage)
    const alphaBuf = new THREE.InstancedBufferAttribute(alphaArr, 1).setUsage(THREE.StaticDrawUsage)
    const sizeBuf = new THREE.InstancedBufferAttribute(sizeArr, 1).setUsage(THREE.StaticDrawUsage)
    geo.setAttribute('aPos', posBuf)
    geo.setAttribute('aSpeed', speedBuf)
    geo.setAttribute('aAlpha', alphaBuf)
    geo.setAttribute('aSize', sizeBuf)
    const mesh = new THREE.InstancedMesh(geo, snowMat, count)
    mesh.frustumCulled = false
    mesh.renderOrder = 10
    mesh.visible = false
    const pool = { mesh, posArr, speedArr, alphaArr, sizeArr, posBuf, count }
    for (let i = 0; i < count; i++) initFlake(i, pool, false)
    return pool
  }

  const pool = buildPool(snowCount)

  function setSnowInScene(inScene) {
    active = !!inScene
    const m = pool.mesh
    if (inScene) {
      if (!m.parent) scene.add(m)
      m.visible = true
    } else {
      m.visible = false
      if (m.parent) scene.remove(m)
    }
  }

  function setBlizzard(on) {
    const next = !!on
    if (next && !blizzardMode) {
      for (let i = 0; i < pool.count; i++) initFlake(i, pool, true)
      pool.posBuf.needsUpdate = true
    }
    blizzardMode = next
    snowMat.uniforms.uBlizzard.value = blizzardMode ? 1.0 : 0.0
  }

  function updateSnow(delta, snowT) {
    snowMat.uniforms.uSnowT.value = snowT
    if (snowT === 0.0 || !active) return

    const { posArr, speedArr, posBuf, count } = pool
    const fieldW = fieldMaxX - fieldMinX
    const fieldD = fieldMaxZ - fieldMinZ
    const invFieldD = 1.0 / fieldD

    const fallSpeed = blizzardMode ? 10.5 : 3.2
    const windX = blizzardMode ? 5.5 : 1.1
    const windZ = blizzardMode ? 2.2 : 0.35
    const dy = fallSpeed * delta
    const t = performance.now() * 0.0015

    for (let i = 0; i < count; i++) {
      const base = i * 3
      posArr[base + 1] -= dy * speedArr[i]
      const sway = Math.sin(t + i * 0.37) * (blizzardMode ? 2.4 : 0.7)
      posArr[base]     += (windX + sway) * delta * speedArr[i]
      posArr[base + 2] += windZ * delta * speedArr[i]

      if (posArr[base + 1] < -1.0) {
        const oldDepthT = Math.min(1, Math.max(0, (posArr[base + 2] - fieldMinZ) * invFieldD))
        const newZ = fieldMinZ + Math.random() * fieldD
        const newDepthT = Math.min(1, Math.max(0, (newZ - fieldMinZ) * invFieldD))
        posArr[base]     = fieldMinX + Math.random() * fieldW
        posArr[base + 1] = blizzardMode
          ? (6.0 + Math.random() * 26.0)
          : (28.0 + Math.random() * 6.0)
        posArr[base + 2] = newZ
        speedArr[i] *= (0.6 + newDepthT * 0.9) / (0.6 + oldDepthT * 0.9)
      }
    }
    posBuf.needsUpdate = true
  }

  function dispose() {
    setSnowInScene(false)
    pool.mesh.geometry.dispose()
    snowMat.dispose()
  }

  return {
    snowMat,
    setSnowInScene,
    setBlizzard,
    updateSnow,
    dispose,
  }
}
