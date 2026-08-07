import * as THREE from 'three'
import {
  createRenderer, updateRendererSize, createCamera, createGround,
} from './scene.js'
import {
  computeFieldBounds, createXHalfAtZ, createGrassMaterials, createGrassSystem, RAIN_COUNT,
} from './grass.js'
import { createCloverSystem } from './clover.js'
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
import { createLoadingOverlay } from './loadingOverlay.js'
import { createMachineMarkers } from './machines.js'
import { createRadiationSign } from './radiationSign.js'
import { createBackyardProps } from './backyard.js'
import { SVALBARD_WILD_TINT, CHERNOBYL_WILD_TINT, CHERNOBYL_PATCH_BROWN, CHERNOBYL_PATCH_GREEN } from './speciesLook.js'
import { terrainAmpForView, waterLevelForView, poolDepthForView, waterDepthJS, terrainStyleForView } from './terrain.js'
import { createWaterMirror } from './waterMirror.js'
import { CFG } from '../game/config.js'
import {
  setLawnFieldBounds, worldInLawn, BACKYARD_VIEW,
} from '../game/lawn.js'
import { syncLotUniforms, lotState } from '../game/lot.js'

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
  setLawnFieldBounds(fieldBounds)
  const xHalfAtZ = createXHalfAtZ(fieldBounds)

  const { ground, groundMaterial } = createGround(fieldBounds)
  scene.add(ground)

  const trailPair = createTrailRTs()
  const mowPair = createMowRTs()
  const sowPair = createSowRTs()
  const fieldTexture = createFieldTexture()

  const { grassMaterial, grassMaterialFar, grassMaterialVeryFar } = createGrassMaterials({
    camera, fieldBounds,
    trailTexture: trailPair[0].texture,
    fieldTexture,
  })

  const audioSystem = createAudioSystem()

  // Latest game ref — GrassCanvas mounts before App's createGame effect.
  let gameRef = null

  // Forward references resolved lazily inside closures below — clips.js
  // needs trail.js's brush size, field.js's onCut needs clips.js + audio.js,
  // and weather.js's callbacks need ui.js, which itself needs weather.js.
  let clipsSystem
  function onCut(worldX, worldZ, species) {
    clipsSystem.spawnClips(worldX, worldZ, 1.0, species)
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
  const backyardProps = createBackyardProps({ scene })
  let lastLawnStampKey = ''

  clipsSystem = createClipsSystem({
    scene, camera, grassMaterial, fieldBounds,
    getBrushSizeWorld: () => brushSizeUV(),
  })

  const grassSystem = createGrassSystem({
    scene, fieldBounds, xHalfAtZ,
    materials: { grassMaterial, grassMaterialFar, grassMaterialVeryFar },
  })

  // Clover trefoil mesh — shares grassMaterial.uniforms (weather/TOD/uField/mow).
  const cloverSystem = createCloverSystem({
    scene, fieldBounds, xHalfAtZ, grassMaterial,
  })

  const waterMirror = createWaterMirror(renderer)

  const fireflySystem = createFireflySystem({ scene, camera, fieldBounds })

  const rainSystem = createRainSystem({
    scene, fieldBounds, rainCount: RAIN_COUNT,
    onRebound: (rx, rz, vx, vy, vz) => clipsSystem.spawnRainDrop(rx, rz, vx, vy, vz),
  })

  const snowSystem = createSnowSystem({ scene, fieldBounds })

  const uiRef = {}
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
    onTODChanged: () => uiRef.current.updateBtnTOD(),
    onWeatherChanged: (isRain) => {
      uiRef.current.updateBtnWeather()
      audioSystem.onWeatherChanged(isRain)
    },
    getPlotView: () => gameRef?.S?.run?.view ?? -1,
  })

  audioSystem.setIsNightGetter(() => weatherSystem.isNight)
  audioSystem.setIsRainGetter(() => weatherSystem.isRain)

  const inputSystem = createInputSystem({
    canvas, camera, fieldBounds,
    trailMaterial: trailSystem.trailMaterial,
    grassMaterial,
    tryInitAudio: audioSystem.tryInitAudio,
    getGame: () => gameRef,
    onBuyField,
  })
  inputSystem.attach()

  const uiSystem = createUISystem({ devMode, weather: weatherSystem })
  uiRef.current = uiSystem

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

  const loadingOverlay = createLoadingOverlay({
    // index.html's hideLoadingScreen() also reveals #custom-cursor here;
    // skipped since cursor.js is unmounted (see above).
    onSceneReady: () => {},
  })

  uiSystem.updateBtnTOD()
  weatherSystem.applyWeather()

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

  let frameReadyMarked = false

  // Expanding water-ripple centers left by the cursor (scene.js uWakeCenters).
  let wakeWrite = 0
  let lastWakeX = 0
  let lastWakeZ = 0
  let lastWakeT = -99

  // `game` is the createGame() engine App.jsx already drives — passed in
  // fresh every frame rather than at construction, since GrassCanvas mounts
  // (and creates this scene) before App.jsx's own effect has created it.
  function tick(game) {
    gameRef = game || null
    devPanels.tickFrameTiming()

    if (!loadingOverlay.sceneReady) {
      const preRender = devMode ? performance.now() : 0
      renderer.render(scene, camera)
      devPanels.finishPerfDiag(preRender, preRender)
      if (!frameReadyMarked) {
        frameReadyMarked = true
        loadingOverlay.markFrameReady()
      }
      return
    }

    const frameStart = devMode ? performance.now() : 0
    const delta = clock.getDelta()
    const safeDelta = Math.min(delta, 0.05)
    const elapsed = clock.elapsedTime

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
    groundMaterial.uniforms.uAmbientStrength.value = grassMaterial.uniforms.uAmbientStrength.value

    // Plot clock owns sky — sync before TOD/rain lerps so the same frame
    // can start a transition and advance it.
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
    const lotOn = view === BACKYARD_VIEW
    grassMaterial.uniforms.uTerrainAmp.value = terrainAmp
    grassMaterial.uniforms.uTerrainStyle.value = terrainStyle
    grassMaterial.uniforms.uWaterLevel.value = waterLevel
    grassMaterial.uniforms.uPoolDepth.value = poolDepth
    syncLotUniforms(grassMaterial.uniforms, lotOn)
    // Wild cover: Nullarbor ~28%, Sinai ~8%, Svalbard tussock slumps ~38%.
    grassMaterial.uniforms.uWildCover.value =
      view === 3 ? 0.28 : view === 5 ? 0.08 : view === 4 ? 0.38 : 1.0
    const svalbardWild = view === 4
    const chernobylWild = view === 6
    grassMaterial.uniforms.uWildMode.value =
      svalbardWild ? 1.0 : chernobylWild ? 2.0 : 0.0
    grassMaterial.uniforms.uWildHeightScale.value = chernobylWild ? 1.52 : 1.0
    grassMaterial.uniforms.uWildClumpBoost.value =
      svalbardWild ? 2.0 : chernobylWild ? 2.65 : 1.0
    grassMaterial.uniforms.uWildPlotTintMul.value.set(
      ...(svalbardWild
        ? SVALBARD_WILD_TINT.tintMul
        : chernobylWild
          ? CHERNOBYL_WILD_TINT.tintMul
          : [1, 1, 1]),
    )
    grassMaterial.uniforms.uWildPlotTintAdd.value.set(
      ...(svalbardWild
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
    groundMaterial.uniforms.uWaterLevel.value = waterLevel
    groundMaterial.uniforms.uPoolDepth.value = poolDepth
    syncLotUniforms(groundMaterial.uniforms, lotOn)
    groundMaterial.uniforms.uHouseXZ.value.set(backyardProps.houseXZ.x, backyardProps.houseXZ.z)
    groundMaterial.uniforms.uFenceLineZ.value = backyardProps.fenceZ
    // 1 = Nullarbor ochre, 2 = Sinai sand, 3 = Svalbard patchy snow.
    groundMaterial.uniforms.uGroundGrain.value =
      view === 3 ? 1.0 : view === 5 ? 2.0 : view === 4 ? 3.0 : 0.0
    // Clover does not belong on arid plots.
    cloverSystem.mesh.visible = view !== 3 && view !== 5
    radiationSign.sync(view)
    backyardProps.sync(view)
    // Off-lawn docks derived from lot zones — restamp when sliders move.
    if (game) {
      const lotKey = JSON.stringify(lotState)
      if (lotKey !== lastLawnStampKey) {
        lastLawnStampKey = lotKey
        game.restampBackyardDocks()
      }
    }
    if (devMode) devPanels.syncTerrainAmp?.(view)

    weatherSystem.updateTOD(safeDelta)
    weatherSystem.updateTwilight(safeDelta)
    weatherSystem.updateRainTransition(() => audioSystem.onRainTransitionEnd())
    weatherSystem.updateFireflyFade(safeDelta)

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
    // Backyard paved zones (§60) — same interaction gate as standing water.
    const cursorOffLawn = cursorOnField && view === BACKYARD_VIEW
      && !worldInLawn(inputSystem.state.cursorWorldX, inputSystem.state.cursorWorldZ)
    const cursorBlocked = cursorOnWater || cursorOffLawn

    trailSystem.updateIdleSkipTracking(cursorOnField)
    trailSystem.updateTrail()

    // Keep trail + mow brush radius locked to game swath.
    const uvBrush = brushSizeUV()
    trailSystem.trailMaterial.uniforms.uBrushSize.value = uvBrush

    // Scar fires for either mode — cut or sow, the stroke should always
    // look like a continuous cut; sow's species change comes from uField
    // (smoothed at the boundary only by sowSystem's plain step override).
    // Standing water / paved lot: no scar / no sow stroke.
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
      mowCellCut: (wx, wz) => (game ? fieldSystem.mowCellCut(game, wx, wz) : false),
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

    clipsSystem.updateClips(safeDelta)

    fireflySystem.updateFireflyGlowInstances(safeDelta, weatherSystem.fireflyFadeT, weatherSystem.isNight)

    if (weatherSystem.rainT > 0) {
      if (weatherSystem.isSnow) snowSystem.updateSnow(safeDelta, weatherSystem.rainT)
      else rainSystem.updateRain(safeDelta, weatherSystem.rainT, weatherSystem.isStorm)
    }

    audioSystem.updateRainMusicGain(weatherSystem.rainT, weatherSystem.rainTransitioning)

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
    loadingOverlay.dispose()
    audioSystem.dispose()
    trailSystem.dispose()
    mowSystem.dispose()
    sowSystem.dispose()
    fieldSystem.dispose()
    machineMarkers.dispose()
    radiationSign.dispose()
    backyardProps.dispose()
    rainSystem.dispose()
    snowSystem.dispose()
    fireflySystem.dispose()
    clipsSystem.dispose()
    cloverSystem.dispose()
    grassSystem.dispose()
    waterMirror.dispose()
    scene.remove(ground)
    ground.geometry.dispose()
    groundMaterial.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  return {
    tick,
    resize,
    dispose,
    uniforms: grassMaterial.uniforms,
    api: { weather: weatherSystem, audio: audioSystem, input: inputSystem },
  }
}
