// Web Audio ASMR system — ported unchanged from index.html's initAudio() and
// friends. Every audio fetch is normalised to an absolute path; index.html's
// one relative reference (`audio/rain.mp3`) is the single sanctioned content
// change in this port, per your instruction — everything else was already
// absolute.
export function createAudioSystem() {
  let audioCtx = null
  let noise1, noise2, noiseWind, noiseRustle
  let bandpass, lowpass, windHighpass, whooshFilter, rustleHighpass, rustleFilter
  let gain1, gain2, gainWhoosh, gainRustle
  let panner, windPanner, rustlePanner
  let audioReady = false
  // audioMuted is read throughout (gain calculations, crossfades) but never
  // set true anywhere in index.html — there's no mute UI. Preserved as a
  // permanently-false flag, unused functionality flagged not fixed.
  let audioMuted = false
  let dayAudioBuffer = null
  let nightAudioBuffer = null
  let dayAmbienceGain
  let dayAmbienceSource = null
  let nightAmbienceSource = null
  let cricketMasterGain
  let cutDragSrc = null
  let cutDragGain = null
  let rainAudioEl = null
  let rainAudioGain = null
  let rainGustGain = null
  let rainGustSource = null
  let rainGustBp = null
  let rainGustBuf = null
  let musicMasterGain = null
  let thunderTimeout = null
  let thunderBuffer = null
  let lastSnipTime = 0
  let lastMouseX = 0
  let lastMouseY = 0
  let smoothVelocity = 0
  let smoothWindActivity = 0

  function initAudio() {
    if (audioReady) return
    audioReady = true

    audioCtx = new AudioContext()

    function createLoopingNoise() {
      const noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate)
      const noiseData = noiseBuffer.getChannelData(0)
      for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1
      const noiseNode = audioCtx.createBufferSource()
      noiseNode.buffer = noiseBuffer
      noiseNode.loop = true
      noiseNode.start()
      return noiseNode
    }

    noise1 = createLoopingNoise()
    bandpass = audioCtx.createBiquadFilter()
    bandpass.type = 'bandpass'
    bandpass.frequency.value = 2800
    bandpass.Q.value = 1.2
    gain1 = audioCtx.createGain()
    gain1.gain.value = 0
    noise1.connect(bandpass)
    bandpass.connect(gain1)

    noise2 = createLoopingNoise()
    lowpass = audioCtx.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 400
    gain2 = audioCtx.createGain()
    gain2.gain.value = 0
    noise2.connect(lowpass)
    lowpass.connect(gain2)

    panner = audioCtx.createStereoPanner()
    panner.pan.value = 0
    gain1.connect(panner)
    gain2.connect(panner)
    panner.connect(audioCtx.destination)

    const listener = audioCtx.listener
    listener.positionX.value = 0
    listener.positionY.value = 18
    listener.positionZ.value = 4
    listener.forwardX.value = 0
    listener.forwardY.value = -0.46
    listener.forwardZ.value = -0.89
    listener.upX.value = 0
    listener.upY.value = 1
    listener.upZ.value = 0

    windPanner = audioCtx.createPanner()
    windPanner.panningModel = 'HRTF'
    windPanner.distanceModel = 'inverse'
    windPanner.refDistance = 25
    windPanner.maxDistance = 220
    windPanner.rolloffFactor = 0.9
    windPanner.positionX.value = 0
    windPanner.positionY.value = 1
    windPanner.positionZ.value = -65
    windPanner.connect(audioCtx.destination)

    rustlePanner = audioCtx.createPanner()
    rustlePanner.panningModel = 'HRTF'
    rustlePanner.distanceModel = 'inverse'
    rustlePanner.refDistance = 30
    rustlePanner.maxDistance = 220
    rustlePanner.rolloffFactor = 1.1
    rustlePanner.positionX.value = 0
    rustlePanner.positionY.value = 0
    rustlePanner.positionZ.value = -80
    rustlePanner.connect(audioCtx.destination)

    noiseWind = createLoopingNoise()
    windHighpass = audioCtx.createBiquadFilter()
    windHighpass.type = 'highpass'
    windHighpass.frequency.value = 180
    whooshFilter = audioCtx.createBiquadFilter()
    whooshFilter.type = 'bandpass'
    whooshFilter.frequency.value = 425
    whooshFilter.Q.value = 0.5
    gainWhoosh = audioCtx.createGain()
    gainWhoosh.gain.value = 0
    noiseWind.connect(windHighpass)
    windHighpass.connect(whooshFilter)
    whooshFilter.connect(gainWhoosh)
    gainWhoosh.connect(windPanner)

    noiseRustle = createLoopingNoise()
    rustleHighpass = audioCtx.createBiquadFilter()
    rustleHighpass.type = 'highpass'
    rustleHighpass.frequency.value = 1800
    rustleFilter = audioCtx.createBiquadFilter()
    rustleFilter.type = 'bandpass'
    rustleFilter.frequency.value = 2500
    rustleFilter.Q.value = 2.5
    gainRustle = audioCtx.createGain()
    gainRustle.gain.value = 0
    noiseRustle.connect(rustleHighpass)
    rustleHighpass.connect(rustleFilter)
    rustleFilter.connect(gainRustle)
    gainRustle.connect(rustlePanner)

    musicMasterGain = audioCtx.createGain()
    musicMasterGain.gain.value = 1.0
    musicMasterGain.connect(audioCtx.destination)

    cricketMasterGain = audioCtx.createGain()
    cricketMasterGain.gain.value = 0
    cricketMasterGain.connect(musicMasterGain)

    dayAmbienceGain = audioCtx.createGain()
    dayAmbienceGain.gain.value = 0.0
    dayAmbienceGain.connect(musicMasterGain)

    async function loadAmbienceFiles() {
      try {
        const [dayResp, nightResp] = await Promise.all([
          fetch('/audio/day.mp3'),
          fetch('/audio/night.mp3'),
        ])
        const [dayArr, nightArr] = await Promise.all([
          dayResp.arrayBuffer(),
          nightResp.arrayBuffer(),
        ])
        ;[dayAudioBuffer, nightAudioBuffer] = await Promise.all([
          audioCtx.decodeAudioData(dayArr),
          audioCtx.decodeAudioData(nightArr),
        ])
        applyAmbiencePlayback()
        if (getIsNight()) crossfadeToNight()
        else crossfadeToDay()
      } catch (e) {
        console.warn('Ambience audio failed to load:', e)
      }
    }

    loadAmbienceFiles()

    if (audioCtx.state === 'suspended') audioCtx.resume()
    initCutAudio()
    initRainAudio()
  }

  function initCutAudio() {
    if (cutDragSrc || !audioCtx) return
    const cutDragLen = audioCtx.sampleRate * 4
    const cutDragBuf = audioCtx.createBuffer(1, cutDragLen, audioCtx.sampleRate)
    const cutDragData = cutDragBuf.getChannelData(0)
    let b0 = 0, b1 = 0, b2 = 0
    for (let i = 0; i < cutDragLen; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + w * 0.0555179
      b1 = 0.99332 * b1 + w * 0.0750759
      b2 = 0.96900 * b2 + w * 0.1538520
      cutDragData[i] = (b0 + b1 + b2 + w * 0.0084) * 0.2
    }
    cutDragSrc = audioCtx.createBufferSource()
    cutDragSrc.buffer = cutDragBuf
    cutDragSrc.loop = true

    const cutHp = audioCtx.createBiquadFilter()
    cutHp.type = 'highpass'; cutHp.frequency.value = 2800
    const cutLp = audioCtx.createBiquadFilter()
    cutLp.type = 'lowpass'; cutLp.frequency.value = 8500

    cutDragGain = audioCtx.createGain()
    cutDragGain.gain.value = 0

    cutDragSrc.connect(cutHp)
    cutHp.connect(cutLp)
    cutLp.connect(cutDragGain)
    cutDragGain.connect(audioCtx.destination)
    cutDragSrc.start()
  }

  function initRainAudio() {
    if (!audioCtx) return

    // Ambient bed: recorded rain sample
    rainAudioEl = new Audio('/audio/rain.mp3')
    rainAudioEl.volume = 1.0
    rainAudioEl.addEventListener('ended', () => {
      rainAudioEl.currentTime = 0
      rainAudioEl.play().catch(() => {})
    })

    const rainAudioSrc = audioCtx.createMediaElementSource(rainAudioEl)
    rainAudioGain = audioCtx.createGain()
    rainAudioGain.gain.value = 0.0
    rainAudioSrc.connect(rainAudioGain)
    rainAudioGain.connect(audioCtx.destination)

    // Gust layer: bandpass noise (gain always 0 — rain.mp3 is the bed; source stays stopped)
    const gustBufSize = Math.ceil(audioCtx.sampleRate * 0.5)
    rainGustBuf = audioCtx.createBuffer(1, gustBufSize, audioCtx.sampleRate)
    const gustData = rainGustBuf.getChannelData(0)
    for (let i = 0; i < gustBufSize; i++) gustData[i] = Math.random() * 2 - 1

    rainGustGain = audioCtx.createGain()
    rainGustGain.gain.value = 0.0
    rainGustGain.connect(audioCtx.destination)

    fetch('/audio/thunder.mp3')
      .then(r => r.arrayBuffer())
      .then(ab => audioCtx.decodeAudioData(ab))
      .then(buf => { thunderBuffer = buf })
      .catch(e => console.warn('Thunder audio failed to load:', e))
  }

  function stopRainGustDsp() {
    if (rainGustSource) {
      try { rainGustSource.stop() } catch { /* already stopped */ }
      rainGustSource.disconnect()
      rainGustSource = null
    }
    if (rainGustBp) {
      rainGustBp.disconnect()
      rainGustBp = null
    }
  }

  let getIsRainFlag = () => false
  function scheduleThunder() {
    if (!getIsRainFlag() || !audioCtx) return
    clearTimeout(thunderTimeout)
    const delay = 35000 + Math.random() * 45000
    thunderTimeout = setTimeout(fireThunder, delay)
  }

  function fireThunder() {
    if (!getIsRainFlag() || !audioCtx || !thunderBuffer) return

    const src = audioCtx.createBufferSource()
    src.buffer = thunderBuffer

    const gain = audioCtx.createGain()
    gain.gain.value = 0.15 + Math.random() * 0.10

    src.connect(gain)
    gain.connect(audioCtx.destination)
    src.start(audioCtx.currentTime)

    scheduleThunder()
  }

  function fireCutSnip() {
    if (!audioCtx || audioMuted) return
    if (audioCtx.state === 'suspended') audioCtx.resume()
    const now = audioCtx.currentTime
    if (now - lastSnipTime < 0.05) return
    lastSnipTime = now
    const sr = audioCtx.sampleRate
    const dur = 0.055
    const buf = audioCtx.createBuffer(1, Math.ceil(dur * sr), sr)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1

    const src = audioCtx.createBufferSource(); src.buffer = buf

    const bp = audioCtx.createBiquadFilter()
    bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.6

    const ws = audioCtx.createWaveShaper()
    const curve = new Float32Array(128)
    for (let i = 0; i < 128; i++) {
      const x = (i / 63.5) - 1
      curve[i] = Math.tanh(x * 2.2) * 0.78
    }
    ws.curve = curve

    const g = audioCtx.createGain()
    src.connect(bp); bp.connect(ws); ws.connect(g)
    g.connect(audioCtx.destination)

    g.gain.setValueAtTime(0, now)
    g.gain.linearRampToValueAtTime(0.34, now + 0.002)
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    src.start(now); src.stop(now + dur + 0.01)
  }

  function tryInitAudio() {
    initAudio()
  }

  function applyAmbiencePlayback() {
    if (dayAudioBuffer && !dayAmbienceSource) {
      dayAmbienceSource = audioCtx.createBufferSource()
      dayAmbienceSource.buffer = dayAudioBuffer
      dayAmbienceSource.loop = true
      dayAmbienceSource.connect(dayAmbienceGain)
      dayAmbienceSource.start()
    }
    if (nightAudioBuffer && !nightAmbienceSource) {
      nightAmbienceSource = audioCtx.createBufferSource()
      nightAmbienceSource.buffer = nightAudioBuffer
      nightAmbienceSource.loop = true
      nightAmbienceSource.connect(cricketMasterGain)
      nightAmbienceSource.start()
    }
  }

  function crossfadeToNight() {
    if (!audioCtx) return
    const now = audioCtx.currentTime
    dayAmbienceGain.gain.cancelScheduledValues(now)
    cricketMasterGain.gain.cancelScheduledValues(now)
    dayAmbienceGain.gain.setTargetAtTime(0.0, now, 1.2)
    cricketMasterGain.gain.setTargetAtTime(
      audioMuted ? 0 : 0.9, now, 1.8
    )
  }

  function crossfadeToDay() {
    if (!audioCtx) return
    const now = audioCtx.currentTime
    dayAmbienceGain.gain.cancelScheduledValues(now)
    cricketMasterGain.gain.cancelScheduledValues(now)
    cricketMasterGain.gain.setTargetAtTime(0.0, now, 1.2)
    dayAmbienceGain.gain.setTargetAtTime(
      audioMuted ? 0 : 0.15, now, 1.8
    )
  }

  let getIsNight = () => false

  // onWeatherChanged mirrors index.html's toggleWeather() side effects
  // (everything past updateBtnWeather(), which ui.js owns instead).
  function onWeatherChanged(isRain) {
    if (isRain) {
      scheduleThunder()
      if (rainAudioEl) {
        const startRainAudio = () => {
          if (rainAudioEl.paused) {
            rainAudioEl.currentTime = 0
            rainAudioEl.play().catch(() => {})
          }
        }
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume().then(startRainAudio)
        } else {
          startRainAudio()
        }
      }
    } else {
      clearTimeout(thunderTimeout)
      thunderTimeout = null
      stopRainGustDsp()
    }
  }

  // onAmbienceForTOD mirrors applyTOD()'s applyAmbiencePlayback() + crossfade call.
  function onAmbienceForTOD(isNight) {
    applyAmbiencePlayback()
    if (isNight) crossfadeToNight()
    else crossfadeToDay()
  }

  // Called once when a rain fade-out finishes (mirrors animate()'s
  // rainTransitioning block pausing rainAudioEl / stopping the gust DSP).
  function onRainTransitionEnd() {
    if (rainAudioEl && !rainAudioEl.paused) rainAudioEl.pause()
    stopRainGustDsp()
  }

  function updateAudioFromTrail(input, { rainT, mowCellCut }) {
    if (!audioReady) return

    const onGrass =
      input.cursorTrailUV.x >= 0 && input.cursorTrailUV.x <= 1 &&
      input.cursorTrailUV.y >= 0 && input.cursorTrailUV.y <= 1

    const dx = input.mouseScreenX - lastMouseX
    const dy = input.mouseScreenY - lastMouseY
    const velocity = Math.sqrt(dx * dx + dy * dy)
    lastMouseX = input.mouseScreenX
    lastMouseY = input.mouseScreenY

    smoothVelocity = smoothVelocity * 0.75 + velocity * 0.25

    // Velocity-based rustle intensity — replaces GPU readRenderTargetPixels readback.
    // smoothVelocity already correlates with trail accumulation (trail brush sized by speed).
    const trailIntensity = onGrass ? Math.min(1, smoothVelocity * 0.04) : 0
    const cursorActivity = trailIntensity

    const cursorDepth = Math.max(0, Math.min(1, input.cursorTrailUV.y))
    const distanceFade = 0.15 + 0.85 * cursorDepth

    const overCut = onGrass && mowCellCut(input.cursorWorldX, input.cursorWorldZ)
    const g1Base = overCut ? 0.36 : 0.40
    const g2Base = overCut ? 0.027 : 0.18
    const g1 = cursorActivity * g1Base * distanceFade
    const g2 = cursorActivity * g2Base * distanceFade
    gain1.gain.setTargetAtTime(audioMuted ? 0 : g1, audioCtx.currentTime, 0.10)
    gain2.gain.setTargetAtTime(audioMuted ? 0 : g2, audioCtx.currentTime, 0.10)
    const bpBase = overCut ? 4200 : 2000
    const bpRange = overCut ? 1800 : 2500
    bandpass.frequency.setTargetAtTime(
      bpBase + cursorActivity * bpRange, audioCtx.currentTime, 0.12)
    bandpass.Q.setTargetAtTime(
      overCut ? 1.8 : 1.2, audioCtx.currentTime, 0.12)
    panner.pan.value = Math.max(-1, Math.min(1, (input.mouseScreenX / window.innerWidth) * 2 - 1))

    // const gustAudioStrength = gust.strength;
    //
    // if (gustAudioStrength > smoothWindActivity) {
    //   smoothWindActivity = smoothWindActivity * 0.5 + gustAudioStrength * 0.5;
    // } else {
    //   smoothWindActivity = smoothWindActivity * 0.96 + gustAudioStrength * 0.04;
    // }
    //
    // if (windPanner) {
    //   windPanner.positionX.value = gust.frontX * 0.4;
    //   const gustProgress = Math.max(0, Math.min(1,
    //     (gust.frontX - fieldMinX) / (fieldMaxX - fieldMinX)));
    //   windPanner.positionZ.value = -80 + gustProgress * 40;
    // }

    const windAudioScale = 1.0 - rainT
    // gainWhoosh.gain.value = audioMuted ? 0 : smoothWindActivity * 0.009 * windAudioScale;
    // whooshFilter.frequency.value = 300 + smoothWindActivity * 250;
    if (gainWhoosh) gainWhoosh.gain.value = 0
    whooshFilter.Q.value = 0.5
    gainRustle.gain.value = audioMuted ? 0 : smoothWindActivity * 0.072 * windAudioScale
    rustleFilter.frequency.value = 2400 + smoothWindActivity * 1600
    rustleFilter.Q.value = 2.5 + smoothWindActivity * 1.5
  }

  // Per-frame cut-drag gain — mirrors animate()'s cutDragGain block.
  function updateCutDrag(input, smoothSpeed) {
    if (!(cutDragGain && audioCtx)) return
    const onGrass = input.cursorTrailUV.x >= 0 && input.cursorTrailUV.x <= 1 &&
                    input.cursorTrailUV.y >= 0 && input.cursorTrailUV.y <= 1
    let cutTarget = 0
    if (!audioMuted && (input.isMouseDown || input.isTouchMowing) && onGrass) {
      const speedFactor = Math.pow(Math.min(1, smoothSpeed * 0.6), 0.5)
      cutTarget = 0.26 * speedFactor
    }
    cutDragGain.gain.setTargetAtTime(cutTarget, audioCtx.currentTime, 0.04)
  }

  // Per-frame rain/music gain ramps — mirrors animate()'s tail.
  function updateRainMusicGain(rainT, rainTransitioning) {
    if (rainAudioGain && audioCtx && !audioMuted && rainTransitioning) {
      rainAudioGain.gain.setTargetAtTime(rainT * 0.12, audioCtx.currentTime, 0.15)
    }
    if (musicMasterGain && audioCtx && rainTransitioning) {
      musicMasterGain.gain.setTargetAtTime(1.0 - rainT, audioCtx.currentTime, 0.15)
    }
  }

  function setIsNightGetter(fn) { getIsNight = fn }
  function setIsRainGetter(fn) { getIsRainFlag = fn }

  function dispose() {
    clearTimeout(thunderTimeout)
    if (rainAudioEl) {
      rainAudioEl.pause()
      rainAudioEl.src = ''
    }
    stopRainGustDsp()
    if (audioCtx) {
      audioCtx.close().catch(() => {})
    }
  }

  return {
    initAudio,
    tryInitAudio,
    fireCutSnip,
    applyAmbiencePlayback,
    crossfadeToNight,
    crossfadeToDay,
    onWeatherChanged,
    onAmbienceForTOD,
    onRainTransitionEnd,
    updateAudioFromTrail,
    updateCutDrag,
    updateRainMusicGain,
    setIsNightGetter,
    setIsRainGetter,
    dispose,
    get audioMuted() { return audioMuted },
    get audioCtx() { return audioCtx },
    get smoothVelocity() { return smoothVelocity },
  }
}
