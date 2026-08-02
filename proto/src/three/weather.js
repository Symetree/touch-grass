import * as THREE from 'three'
import { fireflyConfig } from './fireflies.js'

export const SUNNY_DAY = {
  // Fescue baseline palette — LOCKED. Do not retune to restyle grass.
  // Per-species colour (Wild olive) is a fragment tint on top of this.
  sky:        new THREE.Color(0x0d1a09),
  groundNear: new THREE.Color().setRGB(0.039, 0.078, 0.024),
  groundFar:  new THREE.Color().setRGB(0.082, 0.149, 0.055),
  hazeColor:  new THREE.Vector3(0.13, 0.22, 0.09),
  baseColor:  new THREE.Color().setRGB(58/255, 100/255, 40/255),
  midColor:   new THREE.Color().setRGB(78/255, 130/255, 48/255),
  tipPale:    new THREE.Color().setRGB(168/255, 216/255, 96/255),
  tipBright:  new THREE.Color().setRGB(194/255, 232/255, 112/255),
  specColor:  new THREE.Vector3(0.9, 1.0, 0.7),
  lightMin:   0.62,
  aoMin:      0.32,
  sunDir:     new THREE.Vector2(0.8, 0.6),
}

export const SUNNY_NIGHT = {
  sky:        new THREE.Color(3/255, 5/255, 12/255),
  groundNear: new THREE.Color(0x03050c),
  groundFar:  new THREE.Color().setRGB(0.078, 0.135, 0.207),
  hazeColor:  new THREE.Vector3(0.08, 0.10, 0.18),
  baseColor:  new THREE.Color().setRGB(22/255, 38/255, 58/255),
  midColor:   new THREE.Color().setRGB(32/255, 54/255, 84/255),
  tipPale:    new THREE.Color().setRGB(58/255, 98/255, 148/255),
  tipBright:  new THREE.Color().setRGB(72/255, 120/255, 172/255),
  specColor:  new THREE.Vector3(0.18, 0.22, 0.45),
  lightMin:   0.35,
  aoMin:      0.08,
  sunDir:     new THREE.Vector2(0.3, 0.15),
}

export const RAIN_DAY = {
  sky:        new THREE.Color(0x111a0f),
  groundNear: new THREE.Color(0x0a1209),
  groundFar:  new THREE.Color(0x1a2416),
  hazeColor:  new THREE.Vector3(0.12, 0.15, 0.10),
  baseColor:  new THREE.Color().setRGB(42/255,  72/255,  28/255),
  midColor:   new THREE.Color().setRGB(56/255,  88/255,  38/255),
  tipPale:    new THREE.Color().setRGB(110/255, 148/255, 72/255),
  tipBright:  new THREE.Color().setRGB(128/255, 165/255, 84/255),
  specColor:  new THREE.Vector3(0.55, 0.62, 0.45),
  lightMin:   0.44,
  aoMin:      0.22,
  sunDir:     new THREE.Vector2(0.5, 0.35),
  streakColor: new THREE.Vector3(0.55, 0.62, 0.52),
}

export const RAIN_NIGHT = {
  sky:        new THREE.Color(0x020408),
  groundNear: new THREE.Color(0x020408),
  groundFar:  new THREE.Color(0x0d1820),
  hazeColor:  new THREE.Vector3(0.07, 0.09, 0.12),
  baseColor:  new THREE.Color().setRGB(14/255,  24/255,  32/255),
  midColor:   new THREE.Color().setRGB(20/255,  34/255,  46/255),
  tipPale:    new THREE.Color().setRGB(30/255,  52/255,  72/255),
  tipBright:  new THREE.Color().setRGB(38/255,  62/255,  86/255),
  specColor:  new THREE.Vector3(0.10, 0.13, 0.22),
  lightMin:   0.22,
  aoMin:      0.06,
  sunDir:     new THREE.Vector2(0.2, 0.10),
  streakColor: new THREE.Vector3(0.18, 0.24, 0.32),
}

SUNNY_DAY.sunDir.normalize()
SUNNY_NIGHT.sunDir.normalize()
RAIN_DAY.sunDir.normalize()
RAIN_NIGHT.sunDir.normalize()

/**
 * TOD + weather state machine — palettes, applyWeather (2D bilinear lerp
 * across the four snapshots above), applyTOD/toggleTOD, toggleWeather.
 * Audio and DOM side effects are injected as callbacks so this module never
 * imports audio.js or ui.js directly.
 */
export function createWeatherSystem({
  grassMaterial, groundMaterial, rainMat, clipMat,
  renderer, fireflyMaterial, fireflyGlowMat,
  setRainInScene, onAmbienceForTOD, onTODChanged, onWeatherChanged,
}) {
  const DAY_SNAPSHOT = {
    base:      grassMaterial.uniforms.uBaseColor.value.clone(),
    mid:       grassMaterial.uniforms.uMidColor.value.clone(),
    tipPale:   grassMaterial.uniforms.uTipPale.value.clone(),
    tipBright: grassMaterial.uniforms.uTipBright.value.clone(),
    spec:      grassMaterial.uniforms.uSpecColor.value.clone(),
    sunDir:    grassMaterial.uniforms.uSunDir.value.clone(),
    lightMin:  grassMaterial.uniforms.uLightMin.value,
    aoMin:     grassMaterial.uniforms.uAOMin.value,
    sky:       renderer.getClearColor(new THREE.Color()),
    groundNear: groundMaterial.uniforms.uGroundNear.value.clone(),
    groundFar:  groundMaterial.uniforms.uGroundFar.value.clone(),
    bentBase:  grassMaterial.uniforms.uBentBase.value.clone(),
    bentMid:   grassMaterial.uniforms.uBentMid.value.clone(),
    bentTipLo: grassMaterial.uniforms.uBentTipLo.value.clone(),
    bentTipHi: grassMaterial.uniforms.uBentTipHi.value.clone(),
    hazeColor: grassMaterial.uniforms.uHazeColor.value.clone(),
  }

  let isNight = false
  let todT = 0.0

  let isRain            = false
  let rainT             = 0.0
  let rainTransitioning = false
  let rainTransStart    = 0
  const RAIN_TRANS_DUR  = 2000

  let todTransitioning  = false
  let todTransitionT    = 1.0
  const TOD_TRANS_DUR   = 2.0

  let fireflyDelay      = 0.0
  // Exposed as a stable ref object (not a getter) because fireflies.js's
  // updateFireflies() mutates this directly on the rain-fade branch, mirroring
  // index.html's shared top-level `fireflyFadeT` variable.
  const fireflyFadeTRef = { value: 0.0 }

  let transitionFrom = null
  let transitionTo   = null

  function snapshotTOD() {
    const u = grassMaterial.uniforms
    return {
      base:      u.uBaseColor.value.clone(),
      mid:       u.uMidColor.value.clone(),
      tipPale:   u.uTipPale.value.clone(),
      tipBright: u.uTipBright.value.clone(),
      bentBase:  u.uBentBase.value.clone(),
      bentMid:   u.uBentMid.value.clone(),
      bentTipLo: u.uBentTipLo.value.clone(),
      bentTipHi: u.uBentTipHi.value.clone(),
      spec:      u.uSpecColor.value.clone(),
      sunDir:    u.uSunDir.value.clone(),
      lightMin:  u.uLightMin.value,
      aoMin:     u.uAOMin.value,
      sky:       renderer.getClearColor(new THREE.Color()),
      groundNear: groundMaterial.uniforms.uGroundNear.value.clone(),
      groundFar:  groundMaterial.uniforms.uGroundFar.value.clone(),
      hazeColor:  u.uHazeColor.value.clone(),
    }
  }

  const _wSunny = new THREE.Color()
  const _wRain  = new THREE.Color()
  const _wFinal = new THREE.Color()
  const _wVecSunny = new THREE.Vector3()
  const _wVecRain  = new THREE.Vector3()
  const _wSunSunny = new THREE.Vector2()
  const _wSunRain  = new THREE.Vector2()
  const _rainFogDay   = new THREE.Vector3(0.38, 0.42, 0.34)
  const _rainFogNight = new THREE.Vector3(0.28, 0.32, 0.42)

  function applyWeather() {
    const t = todT
    const r = rainT
    const u = grassMaterial.uniforms

    _wSunny.lerpColors(SUNNY_DAY.sky, SUNNY_NIGHT.sky, t)
    _wRain.lerpColors(RAIN_DAY.sky, RAIN_NIGHT.sky, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    renderer.setClearColor(_wFinal)

    _wSunny.lerpColors(SUNNY_DAY.groundNear, SUNNY_NIGHT.groundNear, t)
    _wRain.lerpColors(RAIN_DAY.groundNear, RAIN_NIGHT.groundNear, t)
    groundMaterial.uniforms.uGroundNear.value.lerpColors(_wSunny, _wRain, r)

    _wSunny.lerpColors(SUNNY_DAY.groundFar, SUNNY_NIGHT.groundFar, t)
    _wRain.lerpColors(RAIN_DAY.groundFar, RAIN_NIGHT.groundFar, t)
    groundMaterial.uniforms.uGroundFar.value.lerpColors(_wSunny, _wRain, r)

    _wVecSunny.lerpVectors(SUNNY_DAY.hazeColor, SUNNY_NIGHT.hazeColor, t)
    _wVecRain.lerpVectors(RAIN_DAY.hazeColor, RAIN_NIGHT.hazeColor, t)
    u.uHazeColor.value.lerpVectors(_wVecSunny, _wVecRain, r)

    _wSunny.lerpColors(SUNNY_DAY.baseColor, SUNNY_NIGHT.baseColor, t)
    _wRain.lerpColors(RAIN_DAY.baseColor, RAIN_NIGHT.baseColor, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    u.uBaseColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

    _wSunny.lerpColors(SUNNY_DAY.midColor, SUNNY_NIGHT.midColor, t)
    _wRain.lerpColors(RAIN_DAY.midColor, RAIN_NIGHT.midColor, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    u.uMidColor.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

    _wSunny.lerpColors(SUNNY_DAY.tipPale, SUNNY_NIGHT.tipPale, t)
    _wRain.lerpColors(RAIN_DAY.tipPale, RAIN_NIGHT.tipPale, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    u.uTipPale.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

    _wSunny.lerpColors(SUNNY_DAY.tipBright, SUNNY_NIGHT.tipBright, t)
    _wRain.lerpColors(RAIN_DAY.tipBright, RAIN_NIGHT.tipBright, t)
    _wFinal.lerpColors(_wSunny, _wRain, r)
    u.uTipBright.value.set(_wFinal.r, _wFinal.g, _wFinal.b)

    _wVecSunny.lerpVectors(SUNNY_DAY.specColor, SUNNY_NIGHT.specColor, t)
    _wVecRain.lerpVectors(RAIN_DAY.specColor, RAIN_NIGHT.specColor, t)
    u.uSpecColor.value.lerpVectors(_wVecSunny, _wVecRain, r)

    const sunnyLight = SUNNY_DAY.lightMin + (SUNNY_NIGHT.lightMin - SUNNY_DAY.lightMin) * t
    const rainLight  = RAIN_DAY.lightMin  + (RAIN_NIGHT.lightMin  - RAIN_DAY.lightMin)  * t
    u.uLightMin.value = sunnyLight + (rainLight - sunnyLight) * r

    const sunnyAO = SUNNY_DAY.aoMin + (SUNNY_NIGHT.aoMin - SUNNY_DAY.aoMin) * t
    const rainAO  = RAIN_DAY.aoMin  + (RAIN_NIGHT.aoMin  - RAIN_DAY.aoMin)  * t
    u.uAOMin.value = sunnyAO + (rainAO - sunnyAO) * r

    _wSunSunny.lerpVectors(SUNNY_DAY.sunDir, SUNNY_NIGHT.sunDir, t)
    _wSunRain.lerpVectors(RAIN_DAY.sunDir, RAIN_NIGHT.sunDir, t)
    u.uSunDir.value.lerpVectors(_wSunSunny, _wSunRain, r)
    u.uSunDir.value.normalize()

    u.uHazeDensity.value = r

    // Rain fog — bleaches far field; sunny strength = 0, rain strength lerps day↔night
    _wVecSunny.lerpVectors(SUNNY_DAY.hazeColor, SUNNY_NIGHT.hazeColor, t)
    _wVecRain.lerpVectors(_rainFogDay, _rainFogNight, t)
    u.uRainFogColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
    groundMaterial.uniforms.uRainFogColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
    const rainFogStr = (0.35 + (0.65 - 0.72) * t) * r
    u.uRainFogStrength.value = rainFogStr
    groundMaterial.uniforms.uRainFogStrength.value = rainFogStr

    _wSunny.lerpColors(SUNNY_DAY.sky, SUNNY_NIGHT.sky, t)
    _wVecRain.lerpVectors(RAIN_DAY.streakColor, RAIN_NIGHT.streakColor, t)
    _wVecSunny.set(_wSunny.r, _wSunny.g, _wSunny.b)
    rainMat.uniforms.uRainColor.value.lerpVectors(_wVecSunny, _wVecRain, r)
    rainMat.uniforms.uRainT.value = r
    if (r > 0) setRainInScene(true)
    else setRainInScene(false)

    // Raindrop rebound color: day-rain = light grey-white, night-rain = dim blue-silver
    _wVecSunny.set(0.82, 0.88, 0.82) // day rain
    _wVecRain.set(0.55, 0.62, 0.78)  // night rain — brighter blue-silver
    clipMat.uniforms.uRainDropColor.value.lerpVectors(_wVecSunny, _wVecRain, t)
  }

  function toggleWeather() {
    isRain = !isRain
    rainTransitioning = true
    rainTransStart = performance.now()
    onWeatherChanged(isRain)
  }

  function applyTOD() {
    transitionFrom = snapshotTOD()
    todTransitionT = 0.0
    todTransitioning = true

    if (isNight) {
      transitionTo = {
        base:      new THREE.Vector3(22/255, 38/255, 58/255),
        mid:       new THREE.Vector3(32/255, 54/255, 84/255),
        tipPale:   new THREE.Vector3(58/255, 98/255, 148/255),
        tipBright: new THREE.Vector3(72/255, 120/255, 172/255),
        bentBase:  new THREE.Color(12/255,  24/255,  46/255),
        bentMid:   new THREE.Color(18/255,  38/255,  68/255),
        bentTipLo: new THREE.Color(32/255,  62/255, 108/255),
        bentTipHi: new THREE.Color(45/255,  80/255, 132/255),
        spec:      new THREE.Vector3(0.18, 0.22, 0.45),
        sunDir:    new THREE.Vector2(0.3, 0.15),
        lightMin:  0.35,
        aoMin:     0.08,
        sky:       new THREE.Color(3/255, 5/255, 12/255),
        groundNear: new THREE.Color(0x03050c),
        groundFar:  new THREE.Color().setRGB(0.078, 0.135, 0.207),
        hazeColor:  new THREE.Vector3(0.08, 0.10, 0.18),
      }
      fireflyFadeTRef.value = 0.0
      fireflyMaterial.uniforms.uVisible.value = 0.0
      fireflyDelay = fireflyConfig.FF_NIGHT_DELAY
      onAmbienceForTOD(true)
    } else {
      transitionTo = {
        base:      DAY_SNAPSHOT.base.clone(),
        mid:       DAY_SNAPSHOT.mid.clone(),
        tipPale:   DAY_SNAPSHOT.tipPale.clone(),
        tipBright: DAY_SNAPSHOT.tipBright.clone(),
        bentBase:  DAY_SNAPSHOT.bentBase.clone(),
        bentMid:   DAY_SNAPSHOT.bentMid.clone(),
        bentTipLo: DAY_SNAPSHOT.bentTipLo.clone(),
        bentTipHi: DAY_SNAPSHOT.bentTipHi.clone(),
        spec:      new THREE.Vector3(...DAY_SNAPSHOT.spec.toArray()),
        sunDir:    new THREE.Vector2(...DAY_SNAPSHOT.sunDir.toArray()),
        lightMin:  DAY_SNAPSHOT.lightMin,
        aoMin:     DAY_SNAPSHOT.aoMin,
        sky:       DAY_SNAPSHOT.sky.clone(),
        groundNear: DAY_SNAPSHOT.groundNear.clone(),
        groundFar:  DAY_SNAPSHOT.groundFar.clone(),
        hazeColor:  DAY_SNAPSHOT.hazeColor.clone(),
      }
      fireflyFadeTRef.value = fireflyMaterial.uniforms.uVisible.value
      fireflyDelay = 0.0
      onAmbienceForTOD(false)
    }
    onTODChanged()
    applyWeather()
  }

  function toggleTOD() {
    isNight = !isNight
    applyTOD()
  }

  // Per-frame TOD colour lerp — mirrors animate()'s todActive block.
  function updateTOD(safeDelta) {
    if (!(todTransitioning && transitionFrom && transitionTo)) return
    todTransitionT = Math.min(1.0, todTransitionT + safeDelta / TOD_TRANS_DUR)
    const ease = todTransitionT < 0.5
      ? 2 * todTransitionT * todTransitionT
      : 1 - Math.pow(-2 * todTransitionT + 2, 2) / 2

    todT = isNight ? ease : 1 - ease

    const u = grassMaterial.uniforms
    u.uBentBase.value.lerpColors(transitionFrom.bentBase,  transitionTo.bentBase,  ease)
    u.uBentMid.value.lerpColors(transitionFrom.bentMid,   transitionTo.bentMid,   ease)
    u.uBentTipLo.value.lerpColors(transitionFrom.bentTipLo,transitionTo.bentTipLo,ease)
    u.uBentTipHi.value.lerpColors(transitionFrom.bentTipHi,transitionTo.bentTipHi,ease)

    if (todTransitionT >= 1.0) {
      todTransitioning = false
      todT = isNight ? 1 : 0
    }
  }

  // Per-frame rain colour lerp — mirrors animate()'s rainTransitioning block.
  // onRainTransitionEnd() is called once when a fade-out finishes (audio stop).
  function updateRainTransition(onRainTransitionEnd) {
    if (rainTransitioning) {
      const nowMs = performance.now()
      const p = Math.min((nowMs - rainTransStart) / RAIN_TRANS_DUR, 1.0)
      const ease = p < 0.5 ? 2 * p * p : -1 + (4 - 2 * p) * p
      rainT = isRain ? ease : 1.0 - ease
      if (p >= 1.0) {
        rainTransitioning = false
        if (!isRain) onRainTransitionEnd()
      }
      applyWeather()
    } else if (todTransitioning) {
      applyWeather()
    }
  }

  // Per-frame firefly fade timer — mirrors animate()'s isNight fade block.
  function updateFireflyFade(safeDelta) {
    if (isNight) {
      if (fireflyDelay > 0) {
        fireflyDelay -= safeDelta
      } else {
        fireflyFadeTRef.value = Math.min(1.0, fireflyFadeTRef.value + safeDelta / 2.0)
      }
    } else {
      fireflyFadeTRef.value = Math.max(0.0, fireflyFadeTRef.value - safeDelta / 3.0)
    }
    fireflyMaterial.uniforms.uVisible.value = fireflyFadeTRef.value
    fireflyGlowMat.uniforms.uGlowIntensity.value = fireflyFadeTRef.value
    fireflyGlowMat.uniforms.uVisible.value = fireflyFadeTRef.value
  }

  // Drive 3D sky from the plot clock. `?dev` manual toggles stick until the
  // plot's day/weather string (or the active view) changes.
  let lastPlotDay = null
  let lastPlotWeather = null
  let lastPlotView = null

  function syncFromPlot(cond, view = null) {
    if (!cond) return
    const wantNight = !cond.isDay
    const wantRain = cond.weather === 'rain' || cond.weather === 'storm'
    const viewChanged = view != null && view !== lastPlotView
    if (viewChanged) lastPlotView = view

    const dayChanged = lastPlotDay === null || viewChanged || lastPlotDay !== cond.isDay
    const wxChanged = lastPlotWeather === null || viewChanged || lastPlotWeather !== cond.weather
    lastPlotDay = cond.isDay
    lastPlotWeather = cond.weather

    if (dayChanged && wantNight !== isNight && !todTransitioning) {
      isNight = wantNight
      applyTOD()
    }
    if (wxChanged && wantRain !== isRain && !rainTransitioning) {
      isRain = wantRain
      rainTransitioning = true
      rainTransStart = performance.now()
      onWeatherChanged(isRain)
    }
  }

  return {
    get isNight() { return isNight },
    get isRain() { return isRain },
    get todT() { return todT },
    get rainT() { return rainT },
    get rainTransitioning() { return rainTransitioning },
    get todTransitioning() { return todTransitioning },
    get fireflyFadeT() { return fireflyFadeTRef.value },
    fireflyFadeTRef,
    applyWeather,
    toggleWeather,
    toggleTOD,
    applyTOD,
    syncFromPlot,
    updateTOD,
    updateRainTransition,
    updateFireflyFade,
  }
}
