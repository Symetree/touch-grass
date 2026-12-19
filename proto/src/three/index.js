import * as THREE from 'three'
import {
  createRenderer, updateRendererSize, createCamera, createGround,
  fovForView, camPoseForView, TIANGONG_VIEW,
  setGroundStandingWater, prewarmGroundWaterPrograms,
} from './scene.js'
import {
  computeFieldBounds, createXHalfAtZ, createGrassMaterials, createGrassSystem, RAIN_COUNT,
} from './grass.js'
import { createCloverSystem } from './clover.js'
import { createWheatSystem } from './wheat.js'
import { createTrailRTs, createTrailSystem } from './trail.js'
import { createMowRTs, createMowSystem } from './mow.js'
import { createSowRTs, createSowSystem } from './sow.js'
import { createFieldTexture, createFieldSystem } from './field.js'
import { createGustState } from './gust.js'
import { createWeatherSystem } from './weather.js'
import { createRainSystem } from './rain.js'
import { createSnowSystem } from './snow.js'
import { createFireflySystem } from './fireflies.js'
import { createClipsSystem } from './clips.js'
import { createInputSystem } from './input.js'
import { createAudioSystem } from './audio.js'
import { createCustomCursor } from './cursor.js'
import { createUISystem } from './ui.js'
import { createDevPanels } from './devPanels.js'
import { createMachineMarkers } from './machines.js'
import { createRadiationSign } from './radiationSign.js'
import { createEarthWindow } from './earthWindow.js'
import { createTiangongDeck } from './tiangongDeck.js'
import { SVALBARD_WILD_TINT, NULLARBOR_WILD_TINT, CHERNOBYL_WILD_TINT, CHERNOBYL_PATCH_BROWN, CHERNOBYL_PATCH_GREEN } from './speciesLook.js'
import { terrainAmpForView, waterLevelForView, poolDepthForView, waterDepthJS, terrainStyleForView, cylRadiusForView, cylAxisYForView, cylOpenZForView, createEvergladesBedMap } from './terrain.js'
import { createWaterMirror } from './waterMirror.js'
import { CFG } from '../game/config.js'
import { BACKYARD_VIEW, syncLotUniforms } from '../game/lot.js'
import { syncTrayUniforms, syncStripLightUniforms, trayState, TRAY_GAP_PAD, updateStripAnim } from '../game/tiangong.js'

/**
 * Composition root — builds every module in the same dependency order
 * index.html's top-to-bottom script did, and wires cross-module callbacks
 * (onCut, onAmbienceForTOD, onTODChanged, ...) instead of relying on shared
 * global scope. See the Step 0 report for the module boundary notes.
 */
export function createScene(canvas, opts = {}) {
  const devMode = opts.devMode ?? (
    typeof window !== 'undefined' && window.location.search.includes('dev')
  )
  const onBuyField = opts.onBuyField ?? (() => {})

  const scene = new THREE.Scene()
  const renderer = createRenderer(canvas)
  updateRendererSize(renderer)
  const { camera, lookAt } = createCamera()

  const fieldBounds = computeFieldBounds()
  const xHalfAtZ = createXHalfAtZ(fieldBounds)

  const { ground, groundMaterial } = createGround(fieldBounds)
  scene.add(ground)

  // Everglades shape bake — shared by grass/clover/ground (amp/pool stay live).
  const evergladesBed = createEvergladesBedMap(fieldBounds)
  groundMaterial.uniforms.uBedMap.value = evergladesBed.texture
  groundMaterial.uniforms.uBedMapRect.value.copy(evergladesBed.rect)

  const trailPair = createTrailRTs()
  const mowPair = createMowRTs()
  const sowPair = createSowRTs()
  const fieldTexture = createFieldTexture()

  const { grassMaterial, grassMaterialFar, grassMaterialVeryFar } = createGrassMaterials({
    camera, fieldBounds,
    trailTexture: trailPair[0].texture,
    fieldTexture,
  })
  grassMaterial.uniforms.uBedMap.value = evergladesBed.texture
  grassMaterial.uniforms.uBedMapRect.value.copy(evergladesBed.rect)

  const audioSystem = createAudioSystem()

  // Latest game ref — GrassCanvas mounts before App's createGame effect.
  let gameRef = null

  // Forward references resolved lazily inside closures below — clips.js
  // needs trail.js's brush size, field.js's onCut needs clips.js + audio.js,
  // and weather.js's callbacks need ui.js, which itself needs weather.js.
  let clipsSystem
  let inputSystem
  function onCut(restX, restZ, species) {
    // Tiangong: always burst at the ray hit so particles match the cursor
    // (cell centers in θ-UV are not world XZ).
    if (
      (gameRef?.S?.run?.view ?? -1) === TIANGONG_VIEW &&
      inputSystem?.state?._hitValid
    ) {
      const s = inputSystem.state
      clipsSystem.spawnClips(
        s.cursorWorldX, s.cursorWorldZ, 1.0, species, s.cursorWorldY + 0.08,
      )
      audioSystem.fireCutSnip()
      return
    }
    clipsSystem.spawnClips(restX, restZ, 1.0, species)
    audioSystem.fireCutSnip()
  }

  // Trail/mow UV brush — original index.html size (0.007), scaled by Wider Swath.
  function brushSizeUV() {
    const G = gameRef
    if (!G) return 0.007
    return 0.007 * (G.brushR() / CFG.brushRadius)
  }

  const trailSystem = createTrailSystem({
    renderer, grassMaterial, groundMaterial, fieldBounds, trailPair,
  })

  // Sowing shares this same scar — a species-agnostic "just cut" dip that
  // decays over ~20s, exactly like a hand cut. core.js's sow() already
  // resets cutAt on the cells it actually re-tiers, so the new species
  // grows in through uField on its own; the scar here only needs to make
  // the stroke's footprint look continuous, never fake which species is
  // under it.
  const mowSystem = createMowSystem({
    renderer, grassMaterial, fieldBounds, mowPair,
    getBrushSizeUV: brushSizeUV,
  })

  // Smooths the sown patch's *outline* only (species, plain step override —
  // see sow.js); height/maturity come from uField + the shared mow scar.
  const sowSystem = createSowSystem({
    renderer, grassMaterial, fieldBounds, sowPair,
    getBrushSizeUV: brushSizeUV,
  })

  const fieldSystem = createFieldSystem({
    grassMaterial, fieldBounds, texture: fieldTexture,
  })

  const machineMarkers = createMachineMarkers({ scene, fieldBounds })
  const radiationSign = createRadiationSign({ scene, fieldBounds })
  const earthWindow = createEarthWindow({ scene, renderer, camera, fieldBounds })
  const tiangongDeck = createTiangongDeck({ scene, fieldBounds })

  clipsSystem = createClipsSystem({
    scene, camera, grassMaterial, fieldBounds,
    getBrushSizeWorld: () => brushSizeUV(),
    getMicroG: () => (gameRef?.S?.run?.view ?? -1) === TIANGONG_VIEW,
  })

  const grassSystem = createGrassSystem({
    scene, fieldBounds, xHalfAtZ,
    materials: { grassMaterial, grassMaterialFar, grassMaterialVeryFar },
  })

  // Clover trefoil mesh — shares grassMaterial.uniforms (weather/TOD/uField/mow).
  const cloverSystem = createCloverSystem({
    scene, fieldBounds, xHalfAtZ, grassMaterial,
  })
  const wheatSystem = createWheatSystem({
    scene, fieldBounds, xHalfAtZ, grassMaterial,
  })

  const waterMirror = createWaterMirror(renderer)

  const fireflySystem = createFireflySystem({ scene, camera, fieldBounds })

  const rainSystem = createRainSystem({
    scene, fieldBounds, rainCount: RAIN_COUNT,
    onRebound: (rx, rz, vx, vy, vz) => {
      const view = gameRef?.S?.run?.view ?? -1
      const wl = waterLevelForView(view)
      if (wl > 0 && waterDepthJS(
        rx, rz, terrainAmpForView(view), wl, poolDepthForView(view),
      ) > 0.02) return
      clipsSystem.spawnRainDrop(rx, rz, vx, vy, vz)
    },
  })

  const snowSystem = createSnowSystem({ scene, fieldBounds })

  const weatherSystem = createWeatherSystem({
    grassMaterial, groundMaterial,
    rainMat: rainSystem.rainMat, clipMat: clipsSystem.clipMat,
    snowMat: snowSystem.snowMat,
    setRainInScene: rainSystem.setRainInScene,
    setSnowInScene: snowSystem.setSnowInScene,
    setBlizzard: snowSystem.setBlizzard,
    renderer,
    fireflyMaterial: fireflySystem.fireflyMaterial,
    fireflyGlowMat: fireflySystem.fireflyGlowMat,
    onAmbienceForTOD: (isNight) => audioSystem.onAmbienceForTOD(isNight),
    onTODChanged: () => {},
    onWeatherChanged: (isRain) => {
      audioSystem.onWeatherChanged(isRain)
    },
    getPlotView: () => gameRef?.S?.run?.view ?? -1,
  })

  audioSystem.setIsNightGetter(() => weatherSystem.isNight)
  audioSystem.setIsRainGetter(() => weatherSystem.isRain)

  inputSystem = createInputSystem({
    canvas, camera, fieldBounds,
    trailMaterial: trailSystem.trailMaterial,
    grassMaterial,
    tryInitAudio: audioSystem.tryInitAudio,
    getGame: () => gameRef,
    onBuyField,
  })
  inputSystem.attach()

  const uiSystem = createUISystem()

  // Ported but intentionally never mounted — see cursor.js's header comment.
  const customCursor = createCustomCursor({
    getCursorTrailUV: () => inputSystem.state.cursorTrailUV,
    getIsMouseDown: () => inputSystem.state.isMouseDown,
    getIsTouchMowing: () => inputSystem.state.isTouchMowing,
  })

  const gustState = createGustState(fieldBounds)

  const devPanels = createDevPanels({
    devMode, renderer, camera, lookAt,
    grassSystem,
  })

  weatherSystem.applyWeather()

  prewarmGroundWaterPrograms(renderer, scene, camera, groundMaterial)

  if (devMode) {
    devPanels.logPerfDiagnostics('init', scene)
    console.log('shadowMap:', renderer.shadowMap.enabled)
  }
  console.log(
    `Touch Grass WebGL — ${grassSystem.grassNear.count + grassSystem.grassFar.count + grassSystem.grassVeryFar.count} instanced blades`
  )

  const clock = new THREE.Clock()
  function onVisibilityChange() {
    if (!document.hidden) clock.getDelta()
  }
  document.addEventListener('visibilitychange', onVisibilityChange)

  // Expanding water-ripple centers left by the cursor (scene.js uWakeCenters).
  let wakeWrite = 0
  let lastWakeX = 0
  let lastWakeZ = 0
  let lastWakeT = -99

  // Plot FOV + pose ease — snap reads as a glitch; ~400 ms smoothstep is enough.
  const FOV_EASE_MS = 400
  let fovEase = null // { from, to, t0 }
  let poseEase = null // { from: {camY,camZ,lookY,lookZ}, to, t0 }

  // `game` is the createGame() engine App.jsx already drives — passed in
  // fresh every frame rather than at construction, since GrassCanvas mounts
  // (and creates this scene) before App.jsx's own effect has created it.
  function tick(game) {
    gameRef = game || null
    devPanels.tickFrameTiming()

    const frameStart = devMode ? performance.now() : 0
    const delta = clock.getDelta()
    const safeDelta = Math.min(delta, 0.05)
    const elapsed = window.__frozenTime != null ? window.__frozenTime : clock.elapsedTime

    gustState.updateGust(safeDelta)

    grassMaterial.uniforms.uGustBlend.value = 0
    grassMaterial.uniforms.uGustStrength.value = 0
    grassMaterial.uniforms.uTime.value = elapsed
    // Stream surface ripple (brief-stream-surface.md) — a stream is never
    // still, so this must animate independent of the cursor.
    groundMaterial.uniforms.uTime.value = elapsed
    grassMaterial.uniforms.uGustFrontX.value = gustState.gust.frontX

    gustState.updateGustUniformState(safeDelta)
    grassMaterial.uniforms.uGustWidth.value = gustState.uniformState.currentWidth
    grassMaterial.uniforms.uGustDirX.value = gustState.uniformState.currentDirX
    grassMaterial.uniforms.uGustDirZ.value = gustState.uniformState.currentDirZ

    // Rain suppression: ambient sway and trail strength scale with rainT
    const rainSuppression = 1.0 - weatherSystem.rainT * 0.85
    grassMaterial.uniforms.uAmbientDirX.value = 0.92 * rainSuppression
    grassMaterial.uniforms.uAmbientDirZ.value = 0.38 * rainSuppression
    grassMaterial.uniforms.uTrailStrengthX.value = 0.8 * (1.0 - weatherSystem.rainT * 0.25)
    grassMaterial.uniforms.uTrailStrengthZ.value = 0.8 * (1.0 - weatherSystem.rainT * 0.25)
    // Shore reflection band sways with the same ambient wind as the grass.
    groundMaterial.uniforms.uAmbientDirX.value = grassMaterial.uniforms.uAmbientDirX.value
    groundMaterial.uniforms.uAmbientDirZ.value = grassMaterial.uniforms.uAmbientDirZ.value

    // Plot clock owns sky — sync before TOD/rain lerps so same-plot clock
    // changes can start a transition and advance it this frame. Plot swaps snap.
    if (game) {
      weatherSystem.syncFromPlot(game.conditions(game.S.run.view))
    }

    // Independent gates: Normandy terrain-only; Everglades amp (bumps) +
    // water level + pool depth (hollows only); others inert.
    const view = game ? game.S.run.view : -1
    const terrainAmp = terrainAmpForView(view)
    const terrainStyle = terrainStyleForView(view)
    const waterLevel = waterLevelForView(view)
    const poolDepth = poolDepthForView(view)
    const cylRadius = cylRadiusForView(view)
    const cylAxisY = cylAxisYForView(view)
    const cylOpenZ = cylOpenZForView(view)
    const lotOn = view === BACKYARD_VIEW
    const tiangong = view === TIANGONG_VIEW
    // Tiangong is vacuum — no ambient/gust air motion. Cursor trail stays (mechanical).
    grassMaterial.uniforms.uAmbientStrength.value = tiangong ? 0.0 : 0.18
    if (tiangong) {
      grassMaterial.uniforms.uGustBlend.value = 0
      grassMaterial.uniforms.uGustStrength.value = 0
    }
    groundMaterial.uniforms.uAmbientStrength.value = grassMaterial.uniforms.uAmbientStrength.value
    grassMaterial.uniforms.uNoHaze.value = tiangong ? 1.0 : 0.0
    grassMaterial.uniforms.uTerrainAmp.value = terrainAmp
    grassMaterial.uniforms.uTerrainStyle.value = terrainStyle
    grassMaterial.uniforms.uCylRadius.value = cylRadius
    grassMaterial.uniforms.uCylAxisY.value = cylAxisY
    grassMaterial.uniforms.uCylOpenZ.value = cylOpenZ
    grassMaterial.uniforms.uCylSpin.value = tiangong
      ? elapsed * trayState.spinSpeed
      : 0.0
    grassMaterial.uniforms.uWaterLevel.value = waterLevel
    grassMaterial.uniforms.uPoolDepth.value = poolDepth
    // Bake on for Everglades (water or style) — 1 texel vs procedural noise.
    const bedMapOn = waterLevel > 0 || terrainStyle === 1 ? 1.0 : 0.0
    grassMaterial.uniforms.uBedMapActive.value = bedMapOn
    groundMaterial.uniforms.uBedMapActive.value = bedMapOn
    // Tube arc placement when R changes (incl. enter/leave Tiangong).
    grassSystem.setPlacementCylRadius(cylRadius)
    // Aligned wall blades go edge-on under FrontSide and vanish — DoubleSide
    // on Tiangong keeps the tube walls filled (set every frame; mirror pass
    // may temporarily flip side and restore).
    const grassSide = tiangong ? THREE.DoubleSide : THREE.FrontSide
    for (const mat of [grassMaterial, grassMaterialFar, grassMaterialVeryFar]) {
      mat.side = grassSide
    }
    for (const mesh of [
      grassSystem.grassNear, grassSystem.grassFar, grassSystem.grassVeryFar,
    ]) {
      if (mesh?.material) mesh.material.side = grassSide
    }
    syncLotUniforms(grassMaterial.uniforms, lotOn)
    syncTrayUniforms(grassMaterial.uniforms, tiangong, tiangong ? TRAY_GAP_PAD : 0)
    syncStripLightUniforms(grassMaterial.uniforms, tiangong)
    // Wild cover: Nullarbor ~36% bluebush hummocks, Sinai ~8%, Svalbard ~42%.
    grassMaterial.uniforms.uWildCover.value =
      view === 3 ? 0.36 : view === 5 ? 0.08 : view === 4 ? 0.42 : 1.0
    const nullarborWild = view === 3
    const svalbardWild = view === 4
    const chernobylWild = view === 6
    // 0 default/Sinai · 1 Svalbard · 2 Chernobyl · 3 Nullarbor bluebush
    grassMaterial.uniforms.uWildMode.value =
      nullarborWild ? 3.0 : svalbardWild ? 1.0 : chernobylWild ? 2.0 : 0.0
    // Nullarbor scrub stays low/rounded (refs); Chernobyl goes tall.
    grassMaterial.uniforms.uWildHeightScale.value =
      nullarborWild ? 0.78 : chernobylWild ? 1.52 : 1.0
    grassMaterial.uniforms.uWildClumpBoost.value =
      nullarborWild ? 2.1 : svalbardWild ? 2.0 : chernobylWild ? 2.65 : 1.0
    grassMaterial.uniforms.uWildPlotTintMul.value.set(
      ...(nullarborWild
        ? NULLARBOR_WILD_TINT.tintMul
        : svalbardWild
          ? SVALBARD_WILD_TINT.tintMul
          : chernobylWild
            ? CHERNOBYL_WILD_TINT.tintMul
            : [1, 1, 1]),
    )
    grassMaterial.uniforms.uWildPlotTintAdd.value.set(
      ...(nullarborWild
        ? NULLARBOR_WILD_TINT.tintAdd
        : svalbardWild
          ? SVALBARD_WILD_TINT.tintAdd
          : chernobylWild
            ? CHERNOBYL_WILD_TINT.tintAdd
            : [0, 0, 0]),
    )
    grassMaterial.uniforms.uWildPatchBrownMul.value.set(
      ...(chernobylWild ? CHERNOBYL_PATCH_BROWN.tintMul : [1, 1, 1]),
    )
    grassMaterial.uniforms.uWildPatchBrownAdd.value.set(
      ...(chernobylWild ? CHERNOBYL_PATCH_BROWN.tintAdd : [0, 0, 0]),
    )
    grassMaterial.uniforms.uWildPatchGreenMul.value.set(
      ...(chernobylWild ? CHERNOBYL_PATCH_GREEN.tintMul : [1, 1, 1]),
    )
    grassMaterial.uniforms.uWildPatchGreenAdd.value.set(
      ...(chernobylWild ? CHERNOBYL_PATCH_GREEN.tintAdd : [0, 0, 0]),
    )
    groundMaterial.uniforms.uTerrainAmp.value = terrainAmp
    groundMaterial.uniforms.uTerrainStyle.value = terrainStyle
    groundMaterial.uniforms.uCylRadius.value = cylRadius
    groundMaterial.uniforms.uCylAxisY.value = cylAxisY
    groundMaterial.uniforms.uCylOpenZ.value = cylOpenZ
    groundMaterial.uniforms.uCylSpin.value = grassMaterial.uniforms.uCylSpin.value
    groundMaterial.uniforms.uWaterLevel.value = waterLevel
    groundMaterial.uniforms.uPoolDepth.value = poolDepth
    const holdWater = typeof window !== 'undefined' && window.__holdStandingWater != null
    if (!holdWater && setGroundStandingWater(groundMaterial, waterLevel > 0)) {
      renderer.compile(scene, camera)
      if (devMode) {
        window.__scene.groundWaterCompiles =
          (window.__scene.groundWaterCompiles || 0) + 1
      }
    }
    syncLotUniforms(groundMaterial.uniforms, lotOn)
    // 1 = Nullarbor ochre, 2 = Sinai sand, 3 = Svalbard patchy snow.
    groundMaterial.uniforms.uGroundGrain.value =
      view === 3 ? 1.0 : view === 5 ? 2.0 : view === 4 ? 3.0 : 0.0
    // Clover does not belong on arid plots or the sealed lab.
    cloverSystem.mesh.visible = view !== 3 && view !== 5 && view !== TIANGONG_VIEW
    // Vacuum lab — fireflies never fade in / spawn (not merely hidden).
    if (tiangong) {
      weatherSystem.fireflyFadeTRef.value = 0
      fireflySystem.fireflyMaterial.uniforms.uVisible.value = 0
      fireflySystem.fireflyGlowMat.uniforms.uVisible.value = 0
      fireflySystem.fireflyGlowMat.uniforms.uGlowIntensity.value = 0
    }
    radiationSign.sync(view)
    earthWindow.sync(view)
    const cylSpin = grassMaterial.uniforms.uCylSpin.value
    tiangongDeck.sync(view, cylSpin)
    if (tiangong && game) {
      earthWindow.update(game.conditions(view).phase, {
        elapsed,
        cylSpin,
      })
      const dayF = earthWindow.dayFacing
      const dayFStrip = earthWindow.dayFacingRaw
      weatherSystem.driveTodFromEarthshine(dayF)
      // Length follows gated dayFacing (lab day/night). Raw Earthshine sits in
      // a dead-band during day and never crossed the old shrink threshold.
      const stripAnim = updateStripAnim(dayF, window.__frozenTime != null ? 0 : safeDelta)
      earthWindow.syncGlassStrips(stripAnim)
      grassMaterial.uniforms.uEarthDayFacing.value = dayFStrip
      syncStripLightUniforms(grassMaterial.uniforms, true)
      // Ribs = Cupola metal map × live hull/lit tints (same MeshBasic product).
      tiangongDeck.update(cylSpin, dayF, elapsed, stripAnim, {
        metalMap: earthWindow.metalMap,
        hullTint: earthWindow.hullColor,
        darkTint: earthWindow.darkColor,
        litTint: earthWindow.litColor,
      })
    }
    if (devMode) devPanels.syncTerrainAmp?.(view)

    weatherSystem.updateTOD(safeDelta)
    weatherSystem.updateTwilight(safeDelta)
    weatherSystem.updateRainTransition(() => audioSystem.onRainTransitionEnd())
    weatherSystem.updateFireflyFade(safeDelta)

    // Tray beds — dark charcoal soil; slight Earthshine lift near porthole.
    // Dims harder when night faces the window.
    if (tiangong) {
      const d = earthWindow.dayFacing
      groundMaterial.uniforms.uGroundFar.value.setRGB(
        0.010 + 0.028 * d,
        0.007 + 0.018 * d,
        0.005 + 0.012 * d,
      )
      groundMaterial.uniforms.uGroundNear.value.setRGB(
        0.005 + 0.010 * d,
        0.003 + 0.007 * d,
        0.002 + 0.005 * d,
      )
    }

    // Tube keeps spinning between pointer events — re-derive rest-frame UV
    // from the last world hit so trail/mow/brush stay under the cursor.
    inputSystem.refreshCylTrailUV()
    inputSystem.updateCursorDirection()
    // updateCustomCursorScale() skipped every frame — cursor.js unmounted.

    const cursorOnField =
      inputSystem.state.cursorTrailUV.x >= 0 && inputSystem.state.cursorTrailUV.x <= 1 &&
      inputSystem.state.cursorTrailUV.y >= 0 && inputSystem.state.cursorTrailUV.y <= 1

    const cursorOnWater = cursorOnField && waterLevel > 0 && waterDepthJS(
      inputSystem.state.cursorWorldX,
      inputSystem.state.cursorWorldZ,
      terrainAmp,
      waterLevel,
      poolDepth,
    ) > 0.008
    const cursorBlocked = cursorOnWater

    trailSystem.updateIdleSkipTracking(cursorOnField)
    trailSystem.updateTrail()

    // Keep trail + mow brush radius locked to game swath.
    const uvBrush = brushSizeUV()
    trailSystem.trailMaterial.uniforms.uBrushSize.value = uvBrush

    // Scar fires for either mode — cut or sow, the stroke should always
    // look like a continuous cut; sow's species change comes from uField
    // (smoothed at the boundary only by sowSystem's plain step override).
    // Standing water: no scar / no sow stroke.
    const cutting = (inputSystem.state.isMouseDown || inputSystem.state.isTouchMowing) && !cursorBlocked
    mowSystem.updateMow(safeDelta, inputSystem.state, cutting)
    sowSystem.updateSow(
      safeDelta,
      inputSystem.state,
      cutting && game && game.mode === 'sow',
      game ? game.S.run.armed : 0,
    )

    if (game) {
      const { viewChanged } = fieldSystem.update(game, safeDelta)
      if (viewChanged) {
        trailSystem.clearResidual()
        mowSystem.clearResidual()
        sowSystem.clearResidual()
        inputSystem.state.prevMowUV.set(-10, -10)
        const targetFov = fovForView(game.S.run.view)
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          fovEase = { from: camera.fov, to: targetFov, t0: performance.now() }
        } else {
          camera.fov = targetFov
          camera.updateProjectionMatrix()
          fovEase = null
        }
        const targetPose = camPoseForView(game.S.run.view)
        const poseDelta =
          Math.abs(camera.position.y - targetPose.camY) +
          Math.abs(camera.position.z - targetPose.camZ) +
          Math.abs(lookAt.y - targetPose.lookY) +
          Math.abs(lookAt.z - targetPose.lookZ)
        if (poseDelta > 0.05) {
          poseEase = {
            from: {
              camY: camera.position.y,
              camZ: camera.position.z,
              lookY: lookAt.y,
              lookZ: lookAt.z,
            },
            to: targetPose,
            t0: performance.now(),
          }
        } else {
          camera.position.y = targetPose.camY
          camera.position.z = targetPose.camZ
          lookAt.y = targetPose.lookY
          lookAt.z = targetPose.lookZ
          camera.lookAt(lookAt)
          poseEase = null
        }
      }
      // Markers first so a stamp/WebGL hiccup cannot freeze machine motion.
      machineMarkers.update(game)
      // Machine deck cuts → continuous mow scars on the viewed plot.
      // stampAt's rendered radius is brushUV * 0.6 (mowFragShader), so divide
      // by 0.6 here — otherwise the visible scar is smaller than the cells
      // actually harvested and the true (larger) cut area's blocky per-cell
      // edges poke out past the smooth circle once it fades.
      if (typeof game.takeMowStamps === 'function') {
        for (const s of game.takeMowStamps()) {
          if (s.view !== game.S.run.view) continue
          const f = game.getField(s.view)
          const u = s.cx / f.w
          const v = s.cy / f.h
          const brushUV = Math.max(0.004, (s.rCells / 0.6) / Math.max(1, f.h))
          mowSystem.stampAt(u, v, brushUV)
        }
      }
      fieldSystem.applyPointerBrush(game, inputSystem.state, onCut, { onWater: cursorBlocked })
    }

    audioSystem.updateCutDrag(inputSystem.state, inputSystem.state.smoothSpeed, cursorBlocked)
    audioSystem.updateAudioFromTrail(inputSystem.state, {
      rainT: weatherSystem.rainT,
      // Field cells are rest-frame XZ; on Tiangong cursorWorld is spun.
      mowCellCut: (_wx, _wz) => {
        if (!game) return false
        const { fieldMinX: fMinX, fieldMaxX: fMaxX, fieldMinZ: fMinZ, fieldMaxZ: fMaxZ } = fieldBounds
        const uv = inputSystem.state.cursorTrailUV
        const restX = fMinX + uv.x * (fMaxX - fMinX)
        const restZ = fMinZ + uv.y * (fMaxZ - fMinZ)
        return fieldSystem.mowCellCut(game, restX, restZ)
      },
      onWater: cursorBlocked,
    })

    // Light splash flecks while moving across standing water.
    if (cursorOnWater && audioSystem.smoothVelocity > 2.5 && Math.random() < 0.35) {
      clipsSystem.spawnSplash(
        inputSystem.state.cursorWorldX,
        inputSystem.state.cursorWorldZ,
        audioSystem.smoothVelocity,
        waterLevel,
      )
    }

    // Seed expanding ripple centers along the cursor path over water.
    {
      const centers = groundMaterial.uniforms.uWakeCenters.value
      const cx = inputSystem.state.cursorWorldX
      const cz = inputSystem.state.cursorWorldZ
      const spd = audioSystem.smoothVelocity
      if (cursorOnWater && spd > 1.0) {
        const dist = Math.hypot(cx - lastWakeX, cz - lastWakeZ)
        if (dist > 0.32 || elapsed - lastWakeT > 0.2) {
          const strength = Math.min(1.0, 0.35 + spd / 10)
          centers[wakeWrite].set(cx, cz, elapsed, strength)
          wakeWrite = (wakeWrite + 1) % 6
          lastWakeX = cx
          lastWakeZ = cz
          lastWakeT = elapsed
        }
      }
      let wakeOn = 0
      for (let i = 0; i < 6; i++) {
        if (centers[i].w > 0.01 && elapsed - centers[i].z < 2.6) wakeOn = 1
      }
      groundMaterial.uniforms.uWakeActive.value = wakeOn
    }

    if (!tiangong) {
      fireflySystem.updateFireflies(
        safeDelta,
        elapsed,
        gustState.uniformState.springPos,
        gustState.uniformState.currentDirX,
        gustState.uniformState.currentDirZ,
        inputSystem.state.cursorWorldX,
        inputSystem.state.cursorWorldZ,
        audioSystem.smoothVelocity,
        cursorOnField,
        weatherSystem.rainT,
        weatherSystem.isNight,
        weatherSystem.fireflyFadeTRef
      )
      fireflySystem.updateFireflyGlowInstances(safeDelta, weatherSystem.fireflyFadeT, weatherSystem.isNight)
    }

    if (!weatherSystem.isSnow && weatherSystem.rainT > 0 && waterLevel > 0) {
      rainSystem.syncRippleSplashes(
        elapsed,
        safeDelta,
        weatherSystem.rainT,
        (x, z) => waterDepthJS(x, z, terrainAmp, waterLevel, poolDepth) > 0.02,
        (x, z) => clipsSystem.spawnRainSplash(x, z, waterLevel),
      )
    }

    clipsSystem.updateClips(safeDelta)

    if (weatherSystem.rainT > 0) {
      if (weatherSystem.isSnow) snowSystem.updateSnow(safeDelta, weatherSystem.rainT)
      else rainSystem.updateRain(safeDelta, weatherSystem.rainT, weatherSystem.isStorm)
    }

    audioSystem.updateRainMusicGain(weatherSystem.rainT, weatherSystem.rainTransitioning)

    // Per-view FOV + pose ease (Tiangong FOV 25; pose stays on locked intro).
    if (fovEase) {
      const u = Math.min(1, (performance.now() - fovEase.t0) / FOV_EASE_MS)
      const s = u * u * (3 - 2 * u)
      camera.fov = fovEase.from + (fovEase.to - fovEase.from) * s
      camera.updateProjectionMatrix()
      if (u >= 1) fovEase = null
    }
    if (poseEase) {
      const u = Math.min(1, (performance.now() - poseEase.t0) / FOV_EASE_MS)
      const s = u * u * (3 - 2 * u)
      const { from, to } = poseEase
      camera.position.y = from.camY + (to.camY - from.camY) * s
      camera.position.z = from.camZ + (to.camZ - from.camZ) * s
      lookAt.y = from.lookY + (to.lookY - from.lookY) * s
      lookAt.z = from.lookZ + (to.lookZ - from.lookZ) * s
      camera.lookAt(lookAt)
      if (u >= 1) poseEase = null
    }

    // Grass meshes are static identity — skip their per-frame matrixWorld walks.
    camera.updateMatrixWorld()
    grassMaterial.uniforms.projectionMatrix.value.copy(camera.projectionMatrix)
    grassMaterial.uniforms.modelViewMatrix.value.copy(camera.matrixWorldInverse)
    clipsSystem.clipMat.uniforms.projectionMatrix.value.copy(camera.projectionMatrix)
    clipsSystem.clipMat.uniforms.modelViewMatrix.value.copy(camera.matrixWorldInverse)
    fireflySystem.fireflyGlowMat.uniforms.projectionMatrix.value.copy(camera.projectionMatrix)
    fireflySystem.fireflyGlowMat.uniforms.modelViewMatrix.value.copy(camera.matrixWorldInverse)

    // Planar reflection — grass + clover on REFLECTION_LAYER.
    if (waterLevel > 0) {
      const { texture, matrix } = waterMirror.renderMirror({
        scene,
        camera,
        waterLevel,
        grassMaterial,
        mirrorMaterials: [
          grassMaterial,
          grassMaterialFar,
          grassMaterialVeryFar,
          cloverSystem.mesh.material,
        ],
        mirrorMeshes: [
          grassSystem.grassNear,
          grassSystem.grassFar,
          grassSystem.grassVeryFar,
          cloverSystem.mesh,
        ],
      })
      groundMaterial.uniforms.uReflectionMap.value = texture
      groundMaterial.uniforms.uReflTextureMatrix.value.copy(matrix)
      groundMaterial.uniforms.uReflectionActive.value = texture ? 1.0 : 0.0
    } else {
      groundMaterial.uniforms.uReflectionActive.value = 0.0
      groundMaterial.uniforms.uReflectionMap.value = null
    }

    const preRender = devMode ? performance.now() : 0
    devPanels.beginGpuQuery()
    renderer.render(scene, camera)
    devPanels.endGpuQuery()
    devPanels.finishPerfDiag(preRender, frameStart)
  }

  function resize() {
    updateRendererSize(renderer)
  }

  function dispose() {
    document.removeEventListener('visibilitychange', onVisibilityChange)
    inputSystem.dispose()
    uiSystem.dispose()
    customCursor.dispose()
    devPanels.dispose()
    audioSystem.dispose()
    trailSystem.dispose()
    mowSystem.dispose()
    sowSystem.dispose()
    fieldSystem.dispose()
    machineMarkers.dispose()
    radiationSign.dispose()
    earthWindow.dispose()
    tiangongDeck.dispose()
    rainSystem.dispose()
    snowSystem.dispose()
    fireflySystem.dispose()
    clipsSystem.dispose()
    cloverSystem.dispose()
    wheatSystem.dispose()
    grassSystem.dispose()
    waterMirror.dispose()
    scene.remove(ground)
    ground.geometry.dispose()
    groundMaterial.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  if (devMode) {
    window.__freezeScene = (t = 100) => {
      window.__frozenTime = t
      grassMaterial.uniforms.uTime.value = t
      groundMaterial.uniforms.uTime.value = t
      const cu = cloverSystem.mesh?.material?.uniforms?.uTime
      if (cu) cu.value = t
    }
    // Screenshot / FOV harness — camera + locked field bounds (FOV 35).
    window.__scene = {
      camera, fieldBounds, renderer, grassMaterial, groundMaterial,
      earthWindow, tiangongDeck, groundWaterCompiles: 0,
      wheatMesh: wheatSystem.mesh,
    }
  }

  return {
    tick,
    resize,
    dispose,
    uniforms: grassMaterial.uniforms,
    api: { weather: weatherSystem, audio: audioSystem, input: inputSystem },
  }
}
