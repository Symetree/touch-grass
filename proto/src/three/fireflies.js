import * as THREE from 'three'

export const FF_PERM  = 280
export const FF_TEMP  = 40
export const FF_GLOW  = 12

// Dev-panel-tunable firefly config, ported as a shared mutable object so the
// (?dev-gated) firefly panel can mutate it in place without fireflies.js
// reaching back into devPanels.js.
//
// NOTE: fireflyLoopCount/ffPermMax/ffTempMax/ffGlowSlotCount below are all
// frozen to FF_PERM/FF_TEMP/FF_GLOW at module init, exactly as in index.html
// — they do NOT track fireflyConfig.FIREFLY_PERMANENT/FIREFLY_TEMP if the dev
// panel's "Reinit" changes them. This looks like a latent bug in the
// original (reinitializing with different counts would loop out of bounds
// or leave new fireflies unsimulated) — preserved verbatim, flagged not fixed.
export const fireflyConfig = {
  FIREFLY_PERMANENT: FF_PERM,
  FIREFLY_TEMP: FF_TEMP,
  FF_SIZE_BASE: 100,
  FF_BRI_MIN: 2,
  FF_BRI_RANGE: 6,
  FF_GRASS_FALLOFF: 1.25,
  FF_GRASS_SCALE: 0.35,
  FF_REPEL_RADIUS: 17,
  FF_NIGHT_DELAY: 2,
}

const ffPermMax       = FF_PERM
const ffTempMax       = FF_TEMP
const ffGlowSlotCount = FF_GLOW

const FF_SET_ENTER     = 0.15
const FF_SET_LEAVE     = 0.05
const FF_SLOT_FADE_DUR = 0.3

export function createFireflySystem({ scene, camera, fieldBounds }) {
  const { fieldMinX, fieldMaxX, fieldMinZ, fieldMaxZ } = fieldBounds

  let FIREFLY_COUNT = fireflyConfig.FIREFLY_PERMANENT + fireflyConfig.FIREFLY_TEMP
  const fireflyLoopCount = FIREFLY_COUNT

  let ffPositions
  let ffBrightness
  let ffGeo
  let ff = []
  let fireflies

  const ffSlots = Array.from({ length: FF_GLOW }, () => ({
    fireflyIndex: null,
    bri: 0,
  }))
  const _ffOccupiedSet = new Set()
  const _ffCandidates = []

  function resetFireflyGrassSlots() {
    for (let s = 0; s < FF_GLOW; s++) {
      ffSlots[s].fireflyIndex = null
      ffSlots[s].bri = 0
    }
  }

  const fireflyGlowGeo = new THREE.PlaneGeometry(4, 4)
  fireflyGlowGeo.rotateX(-Math.PI / 2)

  const fireflyGlowMat = new THREE.ShaderMaterial({
    uniforms: {
      projectionMatrix: { value: camera.projectionMatrix },
      modelViewMatrix:  { value: new THREE.Matrix4() },
      uGlowColor:       { value: new THREE.Vector3(0.45, 0.72, 0.15) },
      uGlowIntensity:   { value: 0.0 },
      uVisible:         { value: 0.0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec4 worldPos = instanceMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uGlowColor;
      uniform float uGlowIntensity;
      varying vec2 vUv;

      void main() {
        float r = length(vUv - vec2(0.5));
        float glow = smoothstep(0.5, 0.0, r);
        glow = pow(glow, 2.5);
        gl_FragColor = vec4(uGlowColor * glow * uGlowIntensity, glow * uGlowIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  })

  const _glowDummy = new THREE.Object3D()
  const fireflyGlowMesh = new THREE.InstancedMesh(fireflyGlowGeo, fireflyGlowMat, FF_GLOW)
  fireflyGlowMesh.frustumCulled = false
  scene.add(fireflyGlowMesh)

  const fireflyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uVisible:    { value: 0.0 },
      uFFSizeBase: { value: fireflyConfig.FF_SIZE_BASE },
      uFFBriMin:   { value: fireflyConfig.FF_BRI_MIN },
      uFFBriRange: { value: fireflyConfig.FF_BRI_RANGE },
    },
    vertexShader: /* glsl */`
      attribute float aBrightness;
      uniform float uVisible;
      uniform float uFFSizeBase;
      uniform float uFFBriMin;
      uniform float uFFBriRange;

      varying float vBrightness;

      void main() {
        vBrightness = aBrightness * uVisible;
        vec4 mvPos  = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float dist  = max(-mvPos.z, 1.0);
        gl_PointSize = uFFSizeBase / dist * (uFFBriMin + aBrightness * uFFBriRange) * uVisible;
      }
    `,
    fragmentShader: /* glsl */`
      varying float vBrightness;

      void main() {
        vec2 uv = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(uv, uv);
        if (r2 > 1.0) discard;

        float core = exp(-r2 * 8.0);
        float halo = exp(-r2 * 2.5) * 0.35;
        float glow = core + halo;

        vec3 color = mix(
          vec3(0.55, 1.0, 0.18),
          vec3(0.85, 1.0, 0.35),
          core
        );

        gl_FragColor = vec4(color * glow * vBrightness, glow * vBrightness);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })

  function createPermanentFirefly() {
    const zT   = Math.pow(Math.random(), 0.55)
    const homeX = fieldMinX + Math.random() * (fieldMaxX - fieldMinX)
    const homeZ = fieldMinZ + zT * (fieldMaxZ - fieldMinZ)

    const wanderRadius = 1.2 + Math.random() * 4.5
    const wanderSpeed  = 0.15 + Math.random() * 0.55
    const heightMin    = 0.2  + Math.random() * 0.4
    const heightMax    = heightMin + 0.6 + Math.random() * 2.2
    const heightSpeed  = 0.08 + Math.random() * 0.18
    const glowSize     = 5.0  + Math.random() * 10.0

    return {
      homeX, homeZ,
      x: homeX, y: heightMin + Math.random() * (heightMax - heightMin), z: homeZ,
      wanderRadius, wanderSpeed,
      heightMin, heightMax, heightSpeed,
      heightPhase: Math.random() * Math.PI * 2,
      baseGlow:      0.3 + Math.random() * 0.4,
      breatheSpeed:  0.18 + Math.random() * 0.28,
      breathePhase:  Math.random() * Math.PI * 2,
      fadeState:     'on',
      fadeTimer:     6 + Math.random() * 12,
      fadeProgress:  0,
      fadeDuration:  1.0,
      brightness:    0,
      ffInSet:       false,
      glowSize,
      windAccumX:  0,
      windAccumZ:  0,
    }
  }

  function createTempFirefly() {
    return {
      homeX: 0, homeZ: 0,
      x: 0, y: 0, z: 0,
      wanderRadius: 1.5 + Math.random() * 2.0,
      wanderSpeed:  0.3  + Math.random() * 0.4,
      heightMin: 0.3, heightMax: 2.5,
      heightSpeed: 0.2 + Math.random() * 0.2,
      heightPhase: Math.random() * Math.PI * 2,
      baseGlow: 0.7,
      breatheSpeed: 0.4,
      breathePhase: Math.random() * Math.PI * 2,
      fadeState: 'on',
      fadeTimer: 999,
      fadeProgress: 0,
      brightness: 0,
      ffInSet:    false,
      windAccumX: 0,
      windAccumZ: 0,
      isTemp:   true,
      active:   false,
      lifespan: 0,
      maxLife:  0,
      repelX:   0,
      repelZ:   0,
    }
  }

  function initFireflySimulation() {
    FIREFLY_COUNT = fireflyConfig.FIREFLY_PERMANENT + fireflyConfig.FIREFLY_TEMP
    ff = Array.from({ length: fireflyConfig.FIREFLY_PERMANENT }, createPermanentFirefly)
    for (let i = 0; i < fireflyConfig.FIREFLY_TEMP; i++) {
      ff.push(createTempFirefly())
    }
    ffPositions  = new Float32Array(FIREFLY_COUNT * 3)
    ffBrightness = new Float32Array(FIREFLY_COUNT)
    ffGeo = new THREE.BufferGeometry()
    ffGeo.setAttribute('position',    new THREE.BufferAttribute(ffPositions,  3).setUsage(THREE.DynamicDrawUsage))
    ffGeo.setAttribute('aBrightness', new THREE.BufferAttribute(ffBrightness, 1).setUsage(THREE.DynamicDrawUsage))
  }

  function reinitFireflies() {
    if (fireflies) {
      scene.remove(fireflies)
      ffGeo.dispose()
    }
    initFireflySimulation()
    resetFireflyGrassSlots()
    fireflies = new THREE.Points(ffGeo, fireflyMaterial)
    scene.add(fireflies)
    fireflies.frustumCulled = false
  }

  initFireflySimulation()
  fireflies = new THREE.Points(ffGeo, fireflyMaterial)
  scene.add(fireflies)
  fireflies.frustumCulled = false

  function updateFireflies(delta, elapsed, gustStrength, gustDirX, gustDirZ,
                            cursorX, cursorZ, cursorSpeed, cursorOnGrass,
                            rainT, isNight, fireflyFadeTRef) {
    if (rainT > 0.5) {
      fireflyFadeTRef.value = Math.max(0, fireflyFadeTRef.value - delta * 2.0)
      return
    }
    if (fireflyFadeTRef.value === 0.0 && !isNight) return

    const spawnThreshold = 4.0
    if (cursorOnGrass && cursorSpeed > spawnThreshold && Math.random() < cursorSpeed * 0.012) {
      const tempEnd = ffPermMax + ffTempMax
      for (let s = ffPermMax; s < tempEnd; s++) {
        if (!ff[s].active) {
          const f = ff[s]
          f.active    = true
          f.homeX     = cursorX + (Math.random() - 0.5) * 3.0
          f.homeZ     = cursorZ + (Math.random() - 0.5) * 3.0
          f.x         = f.homeX
          f.y         = 0.2 + Math.random() * 0.5
          f.z         = f.homeZ
          f.lifespan  = 4.0 + Math.random() * 5.0
          f.maxLife   = f.lifespan
          f.fadeProgress = 0
          f.fadeState = 'on'
          f.breathePhase = Math.random() * Math.PI * 2
          f.repelX    = (Math.random() - 0.5) * 2.0
          f.repelZ    = (Math.random() - 0.5) * 2.0
          f.windAccumX = 0
          f.windAccumZ = 0
          break
        }
      }
    }

    for (let i = 0; i < fireflyLoopCount; i++) {
      const f = ff[i]

      if (!f.isTemp && i >= ffPermMax) {
        f.brightness *= 0.88
        ffPositions[i * 3]     = -9999
        ffPositions[i * 3 + 1] = -9999
        ffPositions[i * 3 + 2] = -9999
        ffBrightness[i]        = 0
        continue
      }

      const windPush = gustStrength * 1.2 * delta
      f.windAccumX += gustDirX * windPush
      f.windAccumZ += gustDirZ * windPush
      f.windAccumX *= 0.992
      f.windAccumZ *= 0.992

      const t = elapsed
      const wx = Math.sin(t * f.wanderSpeed * 0.41 + f.heightPhase)       * f.wanderRadius
               + Math.sin(t * f.wanderSpeed * 0.17 + f.heightPhase * 1.6) * f.wanderRadius * 0.45
      const wz = Math.cos(t * f.wanderSpeed * 0.29 + f.heightPhase * 2.3) * f.wanderRadius
               + Math.cos(t * f.wanderSpeed * 0.13 + f.heightPhase * 0.7) * f.wanderRadius * 0.4

      f.x = f.homeX + wx + f.windAccumX
      f.z = f.homeZ + wz + f.windAccumZ

      f.y = f.heightMin + (f.heightMax - f.heightMin) *
            (Math.sin(performance.now() * 0.001 * f.heightSpeed + f.heightPhase) * 0.5 + 0.5)

      if (cursorOnGrass) {
        const dx = f.x - cursorX
        const dz = f.z - cursorZ
        const dist2 = dx * dx + dz * dz
        if (dist2 < fireflyConfig.FF_REPEL_RADIUS && dist2 > 0.01) {
          const dist  = Math.sqrt(dist2)
          const force = (1.0 - dist2 / fireflyConfig.FF_REPEL_RADIUS) * 2.5 * delta
          f.windAccumX += (dx / dist) * force
          f.windAccumZ += (dz / dist) * force
          f.y = Math.min(f.heightMax + 1.5, f.y + force * 0.8)
        }
      }

      if (f.isTemp) {
        if (!f.active) {
          f.brightness = 0
          ffPositions[i * 3]     = -9999
          ffPositions[i * 3 + 1] = -9999
          ffPositions[i * 3 + 2] = -9999
          ffBrightness[i]        = 0
          continue
        }

        f.lifespan -= delta
        if (f.lifespan <= 0) {
          f.active = false
          continue
        }

        const lifeT = f.lifespan / f.maxLife
        const birthFade = Math.min(1.0, (f.maxLife - f.lifespan) / 0.4)
        const deathFade = lifeT < 0.3 ? lifeT / 0.3 : 1.0
        f.fadeProgress = 0

        f.repelX *= 0.94
        f.repelZ *= 0.94
        f.x += f.repelX * delta
        f.z += f.repelZ * delta

        const breathe = Math.sin(elapsed * f.breatheSpeed + f.breathePhase) * 0.5 + 0.5
        f.brightness  = f.baseGlow * birthFade * deathFade
                      * (0.6 + breathe * 0.4)
      } else {
        const breathe = Math.sin(elapsed * f.breatheSpeed + f.breathePhase) * 0.5 + 0.5
        const glowFromBreathe = f.baseGlow + breathe * (1.0 - f.baseGlow) * 0.45

        if (f.fadeState === 'on') {
          f.fadeTimer -= delta
          f.fadeProgress = 0
          if (f.fadeTimer <= 0) {
            f.fadeState    = 'fadingOut'
            f.fadeProgress = 0
            f.fadeDuration = 1.0 + Math.random() * 0.8
          }
        } else if (f.fadeState === 'fadingOut') {
          f.fadeProgress += delta / f.fadeDuration
          if (f.fadeProgress >= 1) {
            f.fadeProgress = 1
            f.fadeState    = 'fadingIn'
            f.fadeDuration = 1.5 + Math.random() * 1.2
          }
        } else if (f.fadeState === 'fadingIn') {
          f.fadeProgress -= delta / f.fadeDuration
          if (f.fadeProgress <= 0) {
            f.fadeProgress = 0
            f.fadeState    = 'on'
            f.fadeTimer    = 6 + Math.random() * 14
          }
        }

        const fadeEnvelope = 1.0 - (3 * f.fadeProgress * f.fadeProgress
                                   - 2 * f.fadeProgress * f.fadeProgress * f.fadeProgress)

        f.brightness = glowFromBreathe * fadeEnvelope
      }

      ffPositions[i * 3]     = f.x
      ffPositions[i * 3 + 1] = f.y
      ffPositions[i * 3 + 2] = f.z
      ffBrightness[i]        = f.brightness
    }

    ffGeo.attributes.position.needsUpdate    = true
    ffGeo.attributes.aBrightness.needsUpdate = true
  }

  function updateFireflyGlowInstances(delta, fireflyFadeT, isNight) {
    if (fireflyFadeT === 0.0 && !isNight) return

    for (let i = 0; i < ffPermMax; i++) {
      const b = ff[i].brightness
      if (!ff[i].ffInSet && b > FF_SET_ENTER) ff[i].ffInSet = true
      else if (ff[i].ffInSet && b < FF_SET_LEAVE) ff[i].ffInSet = false
    }

    const fadeK = Math.min(1, delta / FF_SLOT_FADE_DUR)
    const trackK = Math.min(1, delta / 0.05)

    for (let s = 0; s < ffGlowSlotCount; s++) {
      const slot = ffSlots[s]
      if (slot.fireflyIndex === null) continue

      const f = ff[slot.fireflyIndex]
      const target = f.ffInSet ? f.brightness * fireflyFadeT : 0
      const k = f.ffInSet ? trackK : fadeK
      slot.bri += (target - slot.bri) * k

      if (!f.ffInSet && slot.bri < 0.01) {
        slot.fireflyIndex = null
        slot.bri = 0
      }
    }

    _ffOccupiedSet.clear()
    for (let s = 0; s < ffGlowSlotCount; s++) {
      if (ffSlots[s].fireflyIndex !== null) _ffOccupiedSet.add(ffSlots[s].fireflyIndex)
    }

    _ffCandidates.length = 0
    for (let i = 0; i < ffPermMax; i++) {
      if (ff[i].ffInSet && !_ffOccupiedSet.has(i)) _ffCandidates.push(i)
    }
    _ffCandidates.sort((a, b) => {
      const da = Math.hypot(ff[a].x - camera.position.x, ff[a].y - camera.position.y, ff[a].z - camera.position.z)
      const db = Math.hypot(ff[b].x - camera.position.x, ff[b].y - camera.position.y, ff[b].z - camera.position.z)
      return da - db
    })

    let ci = 0
    for (let s = 0; s < ffGlowSlotCount && ci < _ffCandidates.length; s++) {
      if (ffSlots[s].fireflyIndex === null) {
        ffSlots[s].fireflyIndex = _ffCandidates[ci++]
        ffSlots[s].bri = 0
      }
    }

    for (let s = 0; s < FF_GLOW; s++) {
      const slot = ffSlots[s]
      if (s >= ffGlowSlotCount || slot.fireflyIndex === null || slot.bri < 0.01) {
        _glowDummy.position.set(-9999, 0, 0)
        _glowDummy.scale.setScalar(1)
      } else {
        const f = ff[slot.fireflyIndex]
        _glowDummy.position.set(f.x, 0.02, f.z)
        _glowDummy.scale.setScalar(slot.bri)
      }
      _glowDummy.rotation.set(0, 0, 0)
      _glowDummy.updateMatrix()
      fireflyGlowMesh.setMatrixAt(s, _glowDummy.matrix)
    }
    fireflyGlowMesh.instanceMatrix.needsUpdate = true
  }

  function dispose() {
    if (fireflies) scene.remove(fireflies)
    if (ffGeo) ffGeo.dispose()
    scene.remove(fireflyGlowMesh)
    fireflyGlowMesh.geometry.dispose()
    fireflyMaterial.dispose()
    fireflyGlowMat.dispose()
  }

  return {
    fireflies,
    fireflyGlowMesh,
    fireflyMaterial,
    fireflyGlowMat,
    reinitFireflies,
    updateFireflies,
    updateFireflyGlowInstances,
    dispose,
  }
}
