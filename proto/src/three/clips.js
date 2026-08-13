import * as THREE from 'three'

export const CLIP_COUNT = 1200

// Clip silhouettes: grass sheds blades, clover sheds leaflets, sunwheat sheds
// ochre stems and hex ears. Values are read as-is by the shaders.
const SHAPE_BLADE       = 0
const SHAPE_CLOVER_STEM = 1
const SHAPE_CLOVER_LEAF = 2
const SHAPE_WHEAT_STEM  = 3
const SHAPE_WHEAT_EAR   = 4
const CLOVER_SPECIES    = 3
const SUNWHEAT_SPECIES  = 4

/**
 * Cut-grass clip pool + rain-rebound drops. `getBrushSizeWorld()` reads
 * trailMaterial's uBrushSize so this module doesn't need a direct import of
 * trail.js. `grassMaterial` is only used to alias uBaseColor/uMidColor/
 * uTipPale/uTipBright/uAOMin onto clipMat — the exact same uniform *objects*
 * (not copies), matching index.html so weather changes stay in sync for free.
 */
export function createClipsSystem({ scene, camera, grassMaterial, fieldBounds, getBrushSizeWorld, getMicroG }) {
  const { fieldMinX, fieldMaxX } = fieldBounds
  const microG = () => !!getMicroG?.()

  const clipBladeGeo = new THREE.PlaneGeometry(1, 1, 1, 3)
  clipBladeGeo.translate(0, 0.5, 0)

  const clipMat = new THREE.ShaderMaterial({
    uniforms: {
      projectionMatrix: { value: camera.projectionMatrix },
      modelViewMatrix:  { value: new THREE.Matrix4() },
      uBaseColor:      grassMaterial.uniforms.uBaseColor,
      uMidColor:       grassMaterial.uniforms.uMidColor,
      uTipPale:        grassMaterial.uniforms.uTipPale,
      uTipBright:      grassMaterial.uniforms.uTipBright,
      uAOMin:          grassMaterial.uniforms.uAOMin,
      uRainDropColor:  { value: new THREE.Vector3(0.72, 0.78, 0.72) },
      uSplashColor:    { value: new THREE.Vector3(0.92, 0.96, 1.0) },
    },
    vertexShader: /* glsl */`
      attribute float aClipHeight;
      attribute float aClipWidth;
      attribute float aClipLean;
      attribute float aClipAlpha;
      attribute float aClipIsRain;
      attribute float aClipShape;
      varying vec2  vUv;
      varying float vAlpha;
      varying float vIsRain;
      varying float vShape;
      void main() {
        vUv     = uv;
        vAlpha  = aClipAlpha;
        vIsRain = aClipIsRain;
        vShape  = aClipShape;
        vec3 pos = position;
        pos.x *= aClipWidth;
        pos.y *= aClipHeight;
        if (aClipShape > 3.5) {
          // Sunwheat ear — elongated hex (same silhouette as wheat.frag).
          float ty = uv.y;
          float halfW = ty < 0.20 ? ty / 0.20
                      : ty > 0.80 ? (1.0 - ty) / 0.20
                      : 1.0;
          pos.x *= max(halfW, 0.08);
        } else if (aClipShape > 1.5 && aClipShape < 2.5) {
          // Clover leaflet: bow the quad's silhouette into a rounded blob so
          // the torn-off leaf doesn't read as another thin blade.
          pos.x *= pow(sin(3.14159265 * uv.y), 0.55);
          pos.x += sin(aClipLean * uv.y) * aClipHeight * 0.12;
        } else {
          pos.x += sin(aClipLean * uv.y * 0.4) * aClipHeight * 0.25;
          pos.x += sin(aClipLean * pow(uv.y, 0.7)) * aClipHeight * 0.65;
        }
        gl_Position = projectionMatrix * modelViewMatrix
                    * instanceMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3  uBaseColor;
      uniform vec3  uMidColor;
      uniform vec3  uTipPale;
      uniform vec3  uTipBright;
      uniform float uAOMin;
      uniform vec3  uRainDropColor;
      uniform vec3  uSplashColor;
      varying vec2  vUv;
      varying float vAlpha;
      varying float vIsRain;
      varying float vShape;
      // Same base/mid nudge clover.frag uses, so airborne bits match the plant.
      vec3 cloverLeaf(vec3 c) {
        return clamp(c * vec3(0.94, 1.05, 0.88) + vec3(-0.006, 0.010, -0.006), 0.0, 1.0);
      }
      vec3 wheatStraw(vec3 c) {
        return clamp(c * vec3(1.76, 0.60, 0.12) + vec3(0.28, 0.08, -0.05), 0.0, 1.0);
      }
      vec3 wheatEar(vec3 pale, vec3 bright) {
        vec3 tip = mix(pale, bright, 0.55);
        return clamp(tip * vec3(1.48, 0.68, 0.16) + vec3(0.22, 0.06, -0.06), 0.0, 1.0);
      }
      void main() {
        vec3 col;
        if (vIsRain > 1.5) {
          // Water splash droplet — bright foam fleck.
          col = uSplashColor;
          col *= mix(0.85, 1.1, vUv.y);
        } else if (vIsRain > 0.5) {
          col = uRainDropColor;
        } else if (vShape > 3.5) {
          col = wheatEar(uTipPale, uTipBright);
          vec3 zip = clamp(uTipBright * vec3(1.48, 0.68, 0.16) + vec3(0.22, 0.06, -0.06), 0.0, 1.0);
          float ux = vUv.x * 2.0 - 1.0;
          float zig = abs(ux - 0.42 * sin(vUv.y * 22.0));
          col = mix(col, zip, (1.0 - smoothstep(0.055, 0.14, zig)) * 0.7);
          col *= mix(0.92, 1.08, vUv.y);
        } else if (vShape > 2.5) {
          col = wheatStraw(uBaseColor);
          col *= mix(0.88, 1.06, vUv.y);
        } else if (vShape > 1.5) {
          col = cloverLeaf(mix(uBaseColor, uMidColor, 0.5));
          col *= mix(0.92, 1.08, vUv.y);
        } else if (vShape > 0.5) {
          col = cloverLeaf(uBaseColor) * 0.86;
          col *= mix(0.9, 1.15, vUv.y);
        } else {
          col = uBaseColor;
          col = mix(col, uMidColor,  smoothstep(0.35, 0.50, vUv.y));
          col = mix(col, uTipPale,   smoothstep(0.70, 0.85, vUv.y));
          col = mix(col, uTipBright, smoothstep(0.85, 1.00, vUv.y));
          float ao = smoothstep(0.0, 0.25, vUv.y);
          col *= (uAOMin + (1.0 - uAOMin) * ao);
        }
        if (vAlpha < 0.01) discard;
        gl_FragColor = vec4(col, vAlpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  })

  const clipPoolMax = CLIP_COUNT

  const clipHeightArr = new Float32Array(CLIP_COUNT)
  const clipWidthArr  = new Float32Array(CLIP_COUNT)
  const clipLeanArr   = new Float32Array(CLIP_COUNT)
  const clipAlphaArr  = new Float32Array(CLIP_COUNT)
  const clipIsRainArr = new Float32Array(CLIP_COUNT)
  const clipShapeArr  = new Float32Array(CLIP_COUNT)

  clipBladeGeo.setAttribute('aClipHeight',
    new THREE.InstancedBufferAttribute(clipHeightArr, 1).setUsage(THREE.DynamicDrawUsage))
  clipBladeGeo.setAttribute('aClipWidth',
    new THREE.InstancedBufferAttribute(clipWidthArr,  1).setUsage(THREE.DynamicDrawUsage))
  clipBladeGeo.setAttribute('aClipLean',
    new THREE.InstancedBufferAttribute(clipLeanArr,   1).setUsage(THREE.DynamicDrawUsage))
  clipBladeGeo.setAttribute('aClipAlpha',
    new THREE.InstancedBufferAttribute(clipAlphaArr,  1).setUsage(THREE.DynamicDrawUsage))
  clipBladeGeo.setAttribute('aClipIsRain',
    new THREE.InstancedBufferAttribute(clipIsRainArr, 1).setUsage(THREE.DynamicDrawUsage))
  clipBladeGeo.setAttribute('aClipShape',
    new THREE.InstancedBufferAttribute(clipShapeArr,  1).setUsage(THREE.DynamicDrawUsage))

  const clipMesh = new THREE.InstancedMesh(clipBladeGeo, clipMat, CLIP_COUNT)
  clipMesh.frustumCulled = false
  clipMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  // Pool indices are a ring buffer; GPU slots are packed 0..n-1 in updateClips.
  clipMesh.count = 0
  scene.add(clipMesh)

  const _cd = new THREE.Object3D()

  const clips = Array.from({ length: CLIP_COUNT }, () => ({
    active: false,
    x: 0, y: 0, z: 0,
    velX: 0, velY: 0, velZ: 0,
    rotY: 0, rotVelY: 0,
    tiltX: 0, tiltZ: 0,
    age: 0, maxAge: 0,
    height: 0, width: 0, lean: 0,
    isRain: false,
    isSplash: false,
    shape: 0, gravity: 5.5,
    maxAgeBoost: 1, drag: 0.98,
    // Kill / clamp floor — 0 on flat plots; tube trough is below y=0.
    floorY: 0,
  }))
  let clipIdx = 0
  const activeClips = []

  function _deactivateClip(i) {
    const c = clips[i]
    if (!c.active) return
    c.active = false
    clipAlphaArr[i] = 0
    const ai = activeClips.indexOf(i)
    if (ai >= 0) activeClips.splice(ai, 1)
  }

  function spawnClips(wx, wz, fraction, species, baseY) {
    const brushRadius = getBrushSizeWorld() * (fieldMaxX - fieldMinX)
    const isClover = species === CLOVER_SPECIES
    const isWheat = species === SUNWHEAT_SPECIES
    // Clover pieces are visually broader than blades, so use fewer particles.
    // Keep its count in groups of four to preserve the 3-leaflet:1-stem split.
    const count = isClover
      ? (3 + Math.floor(Math.random() * 2)) * 4
      : isWheat
        ? Math.max(4, Math.round((10 + Math.floor(Math.random() * 8)) * (fraction || 1.0)))
        : Math.max(5, Math.round((18 + Math.floor(Math.random() * 12)) * (fraction || 1.0)))
    const lowG = microG()
    const spawnY0 = baseY != null ? baseY : null
    // Tube bed can sit below world y=0 (trough). A hard floor at 0 instantly
    // kills those clips — use the spawn surface instead.
    const floorY = spawnY0 != null ? spawnY0 - 0.25 : 0

    for (let i = 0; i < count; i++) {
      const idx = clipIdx % clipPoolMax
      const c = clips[idx]
      const wasActive = c.active
      clipIdx++

      const angle = Math.random() * Math.PI * 2
      const r     = Math.random() * brushRadius

      c.active  = true
      c.isRain  = false
      c.isSplash = false
      c.floorY  = floorY
      if (!wasActive) activeClips.push(idx)
      c.x       = wx + Math.cos(angle) * r
      c.z       = wz + Math.sin(angle) * r

      // Clover sheds a trefoil, so three of every four bits are leaflets;
      // only the fourth is a piece of petiole.
      c.shape = isWheat
        ? (i % 3 === 0 ? SHAPE_WHEAT_EAR : SHAPE_WHEAT_STEM)
        : !isClover ? SHAPE_BLADE
        : (i % 4 === 3 ? SHAPE_CLOVER_STEM : SHAPE_CLOVER_LEAF)

      if (c.shape === SHAPE_CLOVER_LEAF) {
        c.height  = 0.18 + Math.random() * 0.11
        c.width   = 0.21 + Math.random() * 0.11
        c.lean    = (Math.random() - 0.5) * 0.8
        c.gravity = 3.4
      } else if (c.shape === SHAPE_CLOVER_STEM) {
        c.height  = 0.16 + Math.random() * 0.16
        c.width   = 0.05 + Math.random() * 0.03
        c.lean    = (Math.random() - 0.5) * 0.5
        c.gravity = 5.0
      } else if (c.shape === SHAPE_WHEAT_EAR) {
        c.height  = 0.22 + Math.random() * 0.12
        c.width   = 0.11 + Math.random() * 0.06
        c.lean    = (Math.random() - 0.5) * 0.6
        c.gravity = 5.2
      } else if (c.shape === SHAPE_WHEAT_STEM) {
        c.height  = 0.22 + Math.random() * 0.22
        c.width   = 0.018 + Math.random() * 0.016
        c.lean    = (Math.random() - 0.5) * 0.5
        c.gravity = 5.4
      } else {
        const origH = 0.4 + Math.random() * 0.8
        c.height  = origH * 0.5
        c.width   = 0.022 + Math.random() * 0.022
        c.lean    = (Math.random() - 0.5) * 0.5
        c.gravity = 5.5
      }
      // Tiangong micro-g — float, tumble, linger (vacuum, almost no settle).
      if (lowG) {
        c.gravity *= 0.06
        c.maxAgeBoost = 2.8
        c.drag = 0.997
      } else {
        c.maxAgeBoost = 1
        c.drag = 0.98
      }
      // Optional world Y (cylinder foot); else legacy height-above-flat-bed.
      c.y = spawnY0 != null ? spawnY0 + Math.random() * 0.08 : c.height

      c.velX    = (Math.random() - 0.5) * (lowG ? 1.4 : 2.5)
      c.velY    = (0.8 + Math.random() * 1.5) * (lowG ? 0.55 : 1.0)
      c.velZ    = (Math.random() - 0.5) * (lowG ? 1.4 : 2.5)

      c.tiltX   = (Math.random() - 0.5) * 1.2
      c.tiltZ   = (Math.random() - 0.5) * 1.2
      c.rotY    = Math.random() * Math.PI * 2
      // Flat leaflets tumble harder than a stiff stem or blade.
      c.rotVelY = (Math.random() - 0.5) * (c.shape === SHAPE_CLOVER_LEAF || c.shape === SHAPE_WHEAT_EAR ? 9 : 6)
      if (lowG) c.rotVelY *= 0.55

      c.age     = 0
      c.maxAge  = (c.shape === SHAPE_CLOVER_LEAF || c.shape === SHAPE_WHEAT_EAR
        ? 0.8 + Math.random() * 0.7
        : 0.6 + Math.random() * 0.6) * (c.maxAgeBoost || 1)
    }
  }

  function spawnRainDrop(rx, rz, vx, vy, vz) {
    const idx = clipIdx % clipPoolMax
    const c   = clips[idx]
    const wasActive = c.active
    clipIdx++

    c.active  = true
    c.isRain  = true
    c.isSplash = false
    c.shape   = SHAPE_BLADE
    c.gravity = 5.5
    if (!wasActive) activeClips.push(idx)

    // Spawn at canopy height so drops aren't hidden below grass blades
    c.x = rx; c.y = 0.4 + Math.random() * 0.5; c.z = rz
    c.velX = vx; c.velY = vy; c.velZ = vz
    c.rotY    = Math.random() * Math.PI * 2
    c.rotVelY = (Math.random() - 0.5) * 4
    // Random tilt so planes aren't edge-on to the downward camera
    c.tiltX   = (Math.random() - 0.5) * 1.2
    c.tiltZ   = (Math.random() - 0.5) * 1.2
    c.age     = 0
    c.maxAge  = 0.12 + Math.random() * 0.10
    // Large enough to be visible from camera at Y=18
    c.height  = 0.07 + Math.random() * 0.05
    c.width   = 0.05 + Math.random() * 0.04
    c.lean    = 0
  }

  /** Light foam flecks when the cursor moves across standing water. */
  function spawnSplash(wx, wz, speed, waterY = 0.03) {
    const n = Math.min(5, 1 + Math.floor(speed * 0.08))
    for (let i = 0; i < n; i++) {
      const idx = clipIdx % clipPoolMax
      const c = clips[idx]
      const wasActive = c.active
      clipIdx++

      c.active = true
      c.isRain = false
      c.isSplash = true
      c.shape = SHAPE_BLADE
      c.gravity = 9.0
      if (!wasActive) activeClips.push(idx)

      const ang = Math.random() * Math.PI * 2
      const r = Math.random() * 0.18
      c.x = wx + Math.cos(ang) * r
      c.z = wz + Math.sin(ang) * r
      c.y = waterY + 0.02 + Math.random() * 0.04
      c.velX = Math.cos(ang) * (0.4 + Math.random() * 0.9) * (0.4 + speed * 0.03)
      c.velZ = Math.sin(ang) * (0.4 + Math.random() * 0.9) * (0.4 + speed * 0.03)
      c.velY = 0.6 + Math.random() * 1.2 + speed * 0.02
      c.tiltX = (Math.random() - 0.5) * 1.4
      c.tiltZ = (Math.random() - 0.5) * 1.4
      c.rotY = Math.random() * Math.PI * 2
      c.rotVelY = (Math.random() - 0.5) * 8
      c.age = 0
      c.maxAge = 0.18 + Math.random() * 0.16
      c.height = 0.04 + Math.random() * 0.035
      c.width = 0.035 + Math.random() * 0.03
      c.lean = 0
      c.floorY = waterY
    }
  }

  /** Rain hitting standing water — same hop/size as canopy rebound, from the pool. */
  function spawnRainSplash(wx, wz, waterY = 0.03) {
    const n = Math.random() < 0.35 ? 2 : 1
    for (let i = 0; i < n; i++) {
      const idx = clipIdx % clipPoolMax
      const c = clips[idx]
      const wasActive = c.active
      clipIdx++

      c.active = true
      c.isRain = false
      c.isSplash = true
      c.shape = SHAPE_BLADE
      c.gravity = 5.5
      if (!wasActive) activeClips.push(idx)

      const ang = Math.random() * Math.PI * 2
      const spread = Math.random() * 0.06
      c.x = wx + Math.cos(ang) * spread
      c.z = wz + Math.sin(ang) * spread
      c.y = waterY + 0.04 + Math.random() * 0.08
      c.velX = (Math.random() - 0.5) * 0.8
      c.velZ = (Math.random() - 0.5) * 0.8
      c.velY = 2.5 + Math.random() * 2.5
      c.rotY = Math.random() * Math.PI * 2
      c.rotVelY = (Math.random() - 0.5) * 4
      c.tiltX = (Math.random() - 0.5) * 1.2
      c.tiltZ = (Math.random() - 0.5) * 1.2
      c.age = 0
      c.maxAge = 0.12 + Math.random() * 0.10
      c.height = 0.07 + Math.random() * 0.05
      c.width = 0.05 + Math.random() * 0.04
      c.lean = 0
      c.floorY = waterY
    }
  }

  function updateClips(delta) {
    if (activeClips.length === 0) {
      if (clipMesh.count !== 0) clipMesh.count = 0
      return
    }

    // Expire from the end so splice doesn't skip; then pack survivors densely
    // into GPU slots 0..n-1 so clipMesh.count can skip idle pool capacity.
    for (let ai = activeClips.length - 1; ai >= 0; ai--) {
      const i = activeClips[ai]
      const c = clips[i]

      c.age += delta
      const floorY = c.isSplash ? (c.floorY ?? 0.02) : (c.floorY ?? 0)
      if (c.age >= c.maxAge || c.y < floorY) {
        c.active = false
        activeClips.splice(ai, 1)
        continue
      }

      c.velY  -= c.gravity * delta
      c.x     += c.velX  * delta
      c.y     += c.velY  * delta
      c.z     += c.velZ  * delta
      c.rotY  += c.rotVelY * delta
      const drag = c.drag || 0.98
      c.velX  *= drag
      c.velZ  *= drag
      if (microG()) c.velY *= 0.999
    }

    const n = activeClips.length
    clipMesh.count = n
    if (n === 0) return

    for (let slot = 0; slot < n; slot++) {
      const c = clips[activeClips[slot]]
      const lifeT = c.age / c.maxAge
      clipAlphaArr[slot] = lifeT < 0.3
        ? 1.0
        : Math.max(0, 1.0 - (lifeT - 0.3) / 0.7)
      clipHeightArr[slot] = c.height
      clipWidthArr[slot]  = c.width
      clipLeanArr[slot]   = c.lean
      clipIsRainArr[slot] = c.isSplash ? 2.0 : (c.isRain ? 1.0 : 0.0)
      clipShapeArr[slot]  = c.shape

      const floorY = c.isSplash ? (c.floorY ?? 0.02) : (c.floorY ?? 0)
      _cd.position.set(c.x, Math.max(floorY, c.y), c.z)
      _cd.rotation.set(c.tiltX, c.rotY, c.tiltZ)
      _cd.scale.setScalar(1)
      _cd.updateMatrix()
      clipMesh.setMatrixAt(slot, _cd.matrix)
    }

    clipMesh.instanceMatrix.needsUpdate = true
    clipBladeGeo.attributes.aClipHeight.needsUpdate  = true
    clipBladeGeo.attributes.aClipWidth.needsUpdate   = true
    clipBladeGeo.attributes.aClipLean.needsUpdate    = true
    clipBladeGeo.attributes.aClipAlpha.needsUpdate   = true
    clipBladeGeo.attributes.aClipIsRain.needsUpdate  = true
    clipBladeGeo.attributes.aClipShape.needsUpdate   = true
  }

  function dispose() {
    scene.remove(clipMesh)
    clipBladeGeo.dispose()
    clipMat.dispose()
  }

  return {
    clipMat,
    spawnClips,
    spawnRainDrop,
    spawnSplash,
    spawnRainSplash,
    updateClips,
    dispose,
  }
}
