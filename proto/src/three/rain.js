import * as THREE from 'three'

const RAIN_HW = 0.010
const RAIN_HH = 0.42

const rainVertSrc = /* glsl */`
uniform float uRainT;
uniform float uFieldMinZ;
uniform float uFieldDepth;

attribute vec3  aRainPos;
attribute float aRainSpeed;
attribute float aRainAlpha;
attribute float aRainLen;

varying float vAlpha;
varying float vDepthT;

// Geometry constants matching the JS quad definition
const float HW = 0.010;
const float HH = 0.42;

// Fixed fall direction — slight forward tilt toward camera, no wind lean
const vec3 FALL_DIR = vec3(0.0, 1.0, 0.08);

void main() {
  // depthT: 0 = horizon (far), 1 = near
  float depthT    = clamp((aRainPos.z - uFieldMinZ) / uFieldDepth, 0.0, 1.0);
  float perspScale = 0.35 + depthT * 0.65;

  // World-space half-length of this streak's centerline
  float halfLen = HH * aRainLen * perspScale;

  // World-space top and bottom of the streak centerline
  vec3 wBottom = aRainPos - FALL_DIR * halfLen;
  vec3 wTop    = aRainPos + FALL_DIR * halfLen;

  // Project both endpoints through the full MVP
  mat4 mvp  = projectionMatrix * modelViewMatrix;
  vec4 cBot = mvp * vec4(wBottom, 1.0);
  vec4 cTop = mvp * vec4(wTop,    1.0);

  // Interpolate along the centerline: t=0 → bottom vertex, t=1 → top vertex
  float t   = 0.5 + position.y / (2.0 * HH);
  vec4 cPos = mix(cBot, cTop, t);

  // Screen-space streak direction in NDC, then corrected to pixel space so that
  // the perpendicular width is measured in viewport-HEIGHT units (not width).
  // This decouples streak thickness from window width changes.
  float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
  vec2 ndcBot  = cBot.xy / cBot.w;
  vec2 ndcTop  = cTop.xy / cTop.w;
  vec2 axis    = ndcTop - ndcBot;

  // Convert axis to pixel space, normalize there, take CW perpendicular
  vec2 axisP   = vec2(axis.x * aspect, axis.y);
  float axisLen = length(axisP);
  if (axisLen > 1e-4) { axisP /= axisLen; } else { axisP = vec2(0.0, 1.0); }
  vec2 perpP   = vec2(axisP.y, -axisP.x);   // 90° CW in pixel space

  // Convert perpendicular back to NDC — result is in NDC-height units
  vec2 perp    = vec2(perpP.x / aspect, perpP.y);

  // Width as a fraction of viewport height → stays thin at any window size
  // far: ~1.2 px/side; near: ~2 px/side on 1080p
  float ndcHalfH = 0.0012 + depthT * 0.0008;
  float clipHw   = ndcHalfH * cPos.w;
  gl_Position    = cPos + vec4(perp * clipHw * (position.x / HW), 0.0, 0.0);

  vDepthT = depthT;
  vAlpha  = aRainAlpha * uRainT;
}
`

const rainFragSrc = /* glsl */`
uniform vec3 uRainColor;

varying float vAlpha;
varying float vDepthT;

void main() {
  // near streaks crisper; far streaks dim + haze away
  float hazeFade  = clamp(0.05 + vDepthT * 0.95, 0.0, 1.0);
  float depthAlpha = 0.3 + vDepthT * 0.7;
  gl_FragColor = vec4(uRainColor, vAlpha * hazeFade * depthAlpha);
}
`

function rainHash(ix, iy) {
  let n = ix * 127 + iy * 311
  n = n - 1024 * Math.floor(n / 1024)
  n = n * 139 + ix * 17 + iy
  n = n - 1024 * Math.floor(n / 1024)
  return n / 1024
}

function fract(v) {
  return v - Math.floor(v)
}

function walkRippleLayer(cell, keepGate, speed0, speedK, phase, sidIx, oxAdd, ozAdd, field, elapsed, delta, visit) {
  const ix0 = Math.floor(field.fieldMinX / cell)
  const ix1 = Math.floor(field.fieldMaxX / cell)
  const iz0 = Math.floor(field.fieldMinZ / cell)
  const iz1 = Math.floor(field.fieldMaxZ / cell)
  for (let ix = ix0; ix <= ix1; ix++) {
    for (let iz = iz0; iz <= iz1; iz++) {
      const sid = rainHash(ix + sidIx, iz)
      if (sid < keepGate) continue
      const cx = (ix + 0.24 + 0.52 * rainHash(ix + oxAdd, iz)) * cell
      const cz = (iz + 0.24 + 0.52 * rainHash(ix, iz + ozAdd)) * cell
      const speed = speed0 + sid * speedK
      const age = fract(elapsed * speed + sid * phase)
      const prev = fract((elapsed - delta) * speed + sid * phase)
      if (prev > age) visit(cx, cz)
    }
  }
}

export function createRainSystem({ scene, fieldBounds, rainCount, onRebound }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  const rainMat = new THREE.ShaderMaterial({
    vertexShader: rainVertSrc,
    fragmentShader: rainFragSrc,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRainT:      { value: 0.0 },
      uRainColor:  { value: new THREE.Vector3(0.55, 0.62, 0.52) },
      uFieldMinZ:  { value: fieldMinZ },
      uFieldDepth: { value: fieldMaxZ - fieldMinZ },
    },
  })

  function createRainQuadGeometry() {
    const rainGeo = new THREE.BufferGeometry()
    rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      -RAIN_HW, -RAIN_HH, 0,   RAIN_HW, -RAIN_HH, 0,   RAIN_HW,  RAIN_HH, 0,
      -RAIN_HW, -RAIN_HH, 0,   RAIN_HW,  RAIN_HH, 0,  -RAIN_HW,  RAIN_HH, 0,
    ]), 3))
    return rainGeo
  }

  function initRainInstance(i, pool) {
    const z = fieldMinZ + Math.random() * (fieldMaxZ - fieldMinZ)
    pool.posArr[i * 3]     = fieldMinX + Math.random() * (fieldMaxX - fieldMinX)
    pool.posArr[i * 3 + 1] = -2.0 + Math.random() * 34.0
    pool.posArr[i * 3 + 2] = z
    const depthT = Math.min(1, Math.max(0, (z - fieldMinZ) / (fieldMaxZ - fieldMinZ)))
    pool.speedArr[i] = (0.80 + Math.random() * 0.40) * (0.6 + depthT * 0.9)
    pool.alphaArr[i] = 0.28 + Math.random() * 0.32
    pool.lenArr[i]   = 0.4 + Math.pow(Math.random(), 2.0) * 1.2
  }

  function buildRainPool(count) {
    const rainGeo = createRainQuadGeometry()
    const posArr   = new Float32Array(count * 3)
    const speedArr = new Float32Array(count)
    const alphaArr = new Float32Array(count)
    const lenArr   = new Float32Array(count)
    const posBuf = new THREE.InstancedBufferAttribute(posArr, 3)
      .setUsage(THREE.DynamicDrawUsage)
    const speedBuf = new THREE.InstancedBufferAttribute(speedArr, 1)
      .setUsage(THREE.StaticDrawUsage)
    const alphaBuf = new THREE.InstancedBufferAttribute(alphaArr, 1)
      .setUsage(THREE.StaticDrawUsage)
    const lenBuf = new THREE.InstancedBufferAttribute(lenArr, 1)
      .setUsage(THREE.StaticDrawUsage)
    rainGeo.setAttribute('aRainPos', posBuf)
    rainGeo.setAttribute('aRainSpeed', speedBuf)
    rainGeo.setAttribute('aRainAlpha', alphaBuf)
    rainGeo.setAttribute('aRainLen', lenBuf)
    const mesh = new THREE.InstancedMesh(rainGeo, rainMat, count)
    mesh.frustumCulled = false
    mesh.renderOrder = 10
    mesh.visible = false
    const pool = { mesh, posArr, speedArr, alphaArr, lenArr, posBuf, count }
    for (let i = 0; i < count; i++) initRainInstance(i, pool)
    return pool
  }

  const activeRainPool = buildRainPool(rainCount)
  let stormMode = false

  function setRainInScene(inScene) {
    const m = activeRainPool.mesh
    if (inScene) {
      if (!m.parent) scene.add(m)
      m.visible = true
    } else {
      m.visible = false
      if (m.parent) scene.remove(m)
    }
  }

  function setStorm(on) {
    const next = !!on
    if (next && !stormMode) {
      // Pack streaks through the column so storm reads dense immediately
      const pool = activeRainPool
      const fieldW = fieldMaxX - fieldMinX
      const fieldD = fieldMaxZ - fieldMinZ
      for (let i = 0; i < pool.count; i++) {
        const base = i * 3
        pool.posArr[base]     = fieldMinX + Math.random() * fieldW
        pool.posArr[base + 1] = -1.0 + Math.random() * 32.0
        pool.posArr[base + 2] = fieldMinZ + Math.random() * fieldD
      }
      pool.posBuf.needsUpdate = true
    }
    stormMode = next
  }

  function updateRain(delta, rainT, storm = false) {
    if (rainT === 0.0) return
    if (storm !== stormMode) setStorm(storm)

    const pool = activeRainPool
    const { posArr, speedArr, posBuf, count } = pool
    // Storm: faster fall + mid-column respawn → more streaks on screen
    const dy = (stormMode ? 22.0 : 16.0) * delta
    const fieldW = fieldMaxX - fieldMinX
    const fieldD = fieldMaxZ - fieldMinZ
    const invFieldD = 1.0 / fieldD

    for (let i = 0; i < count; i++) {
      const base = i * 3
      posArr[base + 1] -= dy * speedArr[i]

      if (posArr[base + 1] < -1.0) {
        const oldDepthT = Math.min(1, Math.max(0, (posArr[base + 2] - fieldMinZ) * invFieldD))
        const newZ = fieldMinZ + Math.random() * fieldD
        const newDepthT = Math.min(1, Math.max(0, (newZ - fieldMinZ) * invFieldD))
        posArr[base]     = fieldMinX + Math.random() * fieldW
        posArr[base + 1] = stormMode
          ? (4.0 + Math.random() * 28.0)
          : (28.0 + Math.random() * 6.0)
        posArr[base + 2] = newZ
        speedArr[i] *= (0.6 + newDepthT * 0.9) / (0.6 + oldDepthT * 0.9)
      }
    }

    posBuf.needsUpdate = true

    // Rebound splashes — tiny drops popping off the canopy surface
    const splashMul = stormMode ? 1.75 : 1.0
    const spawnCount = Math.floor(rainT * (20 + Math.random() * 20) * splashMul)
    for (let s = 0; s < spawnCount; s++) {
      onRebound(
        fieldMinX + Math.random() * fieldW,
        fieldMinZ + Math.random() * fieldD,
        (Math.random() - 0.5) * 0.8,
        2.5 + Math.random() * 2.5,
        (Math.random() - 0.5) * 0.8
      )
    }
  }

  // Spawn droplets where procedural water rings are born (scene.js rainHash).
  function syncRippleSplashes(elapsed, delta, rainT, isWater, onSplash) {
    if (rainT < 0.01 || typeof onSplash !== 'function') return
    const keepGate = 0.84 + (0.58 - 0.84) * rainT
    const field = { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ }
    const visit = (cx, cz) => {
      if (!isWater?.(cx, cz)) return
      onSplash(cx, cz)
    }
    walkRippleLayer(1.55, keepGate, 0.9, 0.5, 4.7, 0, 17, 91, field, elapsed, delta, visit)
    walkRippleLayer(2.35, keepGate + 0.08, 0.55, 0.4, 2.9, 4, 5, 19, field, elapsed, delta, visit)
  }

  function dispose() {
    setRainInScene(false)
    activeRainPool.mesh.geometry.dispose()
    rainMat.dispose()
  }

  return { rainMat, setRainInScene, setStorm, updateRain, syncRippleSplashes, dispose }
}
