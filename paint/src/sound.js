// The sound engine: it plays the effects and keeps the ambience going. What is to be heard when is said elsewhere: in
// ambience.js (what a place sounds like), handsounds.js (what the hand does) and uisounds.js (the buttons).
//
//   play(name)    one of a sound's takes (sounds.js), never the same one twice running, each time a little higher or
//                 lower, a little louder or softer
//   layer(name)   a long sound that goes round and round, at a level that can be moved
//
//   ambience -.
//   effects --+- all - ceiling - the speakers
//   buttons --'
//
// Any file will do. As one is loaded the silence before it is found, to be skipped; it is brought to the loudness all of
// them have (so how loud each is to be heard is set in one place, in dB, and a file put in another's stead sits where that
// one did); and the end of one that goes round is blended into its start, so that it has no seam.
//
// Browsers keep a page silent until somebody clicks, taps or types in it. The first of those opens the sound; until then
// a few files are only loaded, so that this very click can be heard.
const RATE = 48000 // samples a second, of everything that is loaded
const LEVEL = -20 // LUFS, what every file is brought to
const MOST = 24 // effects at a time
const UNDER = 8 // s the ambience takes to step back as a song starts, and to come up again after it
const LATE = 150// ms: an effect that would come later than that is left out

export const amp = (dB) => 10 ** (dB / 20)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const channels = (b) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c))

// The power of n samples from `at` as the ear takes it: through the two filters loudness is measured by (ITU-R BS.1770, at
// 48 kHz), which lift the highs a little and leave out the lowest lows
export function power(b, at, n) {
  let sum = 0
  for (const x of channels(b)) {
    const end = Math.min(x.length, at + n)
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0
    for (let i = Math.max(0, at - 960); i < end; i++) { // (from a little before, for the filters to settle)
      const y = 1.53512485958697 * x[i] - 2.69169618940638 * x1 + 1.19839281085285 * x2 + 1.69065929318241 * y1 - 0.73248077421585 * y2
      const z = y - 2 * y1 + y2 + 1.99004745483398 * z1 - 0.99007225036621 * z2
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y; z2 = z1; z1 = z
      if (i >= at) sum += z * z
    }
  }
  return sum / n
}

// Where a sound begins and ends (in samples), and the gain that brings it to LEVEL: by its loudest tenth of a second or, if
// it goes round, by short stretches from all through it
export function survey(b, round) {
  const W = RATE / 100, n = Math.max(1, Math.ceil(b.length / W)), skip = n > 500 ? 7 : 1 // (by 10 ms; a long one by every 7th sample)
  const e = new Float32Array(n), all = channels(b)
  for (const x of all) for (let i = 0; i < x.length; i += skip) e[Math.floor(i / W)] += x[i] * x[i]
  const top = e.reduce((a, v) => Math.max(a, v), 0)
  if (!top) return { from: 0, to: b.length, gain: 0 }
  const some = (v) => v > top * 1e-5
  let from = e.findIndex(some) * W
  const to = Math.min(b.length, (e.findLastIndex(some) + 1) * W)
  if (!round) {
    // to the sample: an effect has to come at once
    const faint = 0.02 * Math.sqrt((top * skip) / W), quiet = (i) => all.every((x) => Math.abs(x[i]) < faint)
    while (from < to && quiet(from)) from++
    from = Math.max(0, from - 48)
  }
  const T = RATE / 10
  let loud = 0
  if (round) {
    for (let k = 0; k < 24; k++) loud += power(b, Math.floor(from + Math.max(0, to - from - T) * (k / 23)), Math.min(T, to - from)) / 24
    if (all.length === 1) loud *= 2 // (it is heard from both sides)
  } else {
    let at = 0, most = -1, sum = 0
    for (let i = 0; i < n; i++) {
      sum += e[i] - (i >= 10 ? e[i - 10] : 0)
      if (sum > most) { most = sum; at = Math.max(0, i - 9) }
    }
    loud = power(b, at * W, T)
  }
  return { from, to, gain: Math.min(amp(30), amp(LEVEL + 0.691) / Math.sqrt(loud + 1e-12)) }
}

// no click where an effect begins, nor where it ends
function trim(b, from, to) {
  for (const x of channels(b)) {
    for (let i = 0; i < 48 && from + i < to; i++) x[from + i] *= i / 48
    for (let i = 0; i < 240 && to - 1 - i > from; i++) x[to - 1 - i] *= i / 240
  }
  return to
}
// what comes at the end of a sound that goes round is blended into its start, over a few seconds: returns where the round now ends
export function seam(b, from, to) {
  const n = Math.min(4 * RATE, (to - from) >> 2)
  for (const x of channels(b)) for (let i = 0; i < n; i++) x[from + i] = x[from + i] * Math.sqrt(i / n) + x[to - n + i] * Math.sqrt(1 - i / n)
  return to - n
}

// the ceiling: what is under half of full level goes through as it is, and nothing gets over it however much comes together.
// (A curve over -1 .. 1, for twice that)
function ceiling() {
  const n = 2049, curve = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const v = (i / (n - 1)) * 4 - 2, a = Math.abs(v)
    curve[i] = a <= 0.5 ? v : Math.sign(v) * (0.5 + 0.45 * Math.tanh((a - 0.5) / 0.45))
  }
  return curve
}

const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 300 }) : setTimeout(r, 30)))

// Plays SOUNDS (sounds.js) by the settings in S (params.js: P.sound, read as they change)
export function createSound(SOUNDS, S) {
  const decoder = new OfflineAudioContext(1, 1, RATE) // (this one may be there before the first click)
  let ctx = null, buses = null, opening = false, rest = 0
  const layers = [], voices = new Set(), heard = [] // (the effects played lately, for the scripts)
  let under = 0 // how far it has stepped back under a song (0 .. 1)

  // ---- the files -------------------------------------------------------------------------------------------
  async function take({ file, url }, round) {
    try {
      const b = await decoder.decodeAudioData(await (await fetch(url)).arrayBuffer())
      if (round) await idle()
      const s = survey(b, round)
      return { b, ...s, to: (round ? seam : trim)(b, s.from, s.to) }
    } catch {
      console.warn(`sound: sounds/${file} could not be played`)
      return null
    }
  }
  const shelf = new Map(Object.entries(SOUNDS).map(([name, files]) => [name, { files, ready: null, takes: null, last: 0 }]))
  function load(name) {
    const s = shelf.get(name)
    if (!s) return Promise.resolve()
    return (s.ready ??= Promise.all(s.files.map((f) => take(f))).then((all) => { s.takes = all.filter(Boolean) }))
  }
  // those that are wanted (name => whether it is), ahead of their time: one after the other, as the page has time for it
  async function prepare(want) {
    for (const name of shelf.keys()) {
      if (!want(name)) continue
      if (!S.on) return
      await idle()
      await load(name)
    }
  }

  // ---- opening it --------------------------------------------------------------------------------------------
  // a level that eases to where it is sent, by 1/e every `ease` s
  function fader(node, to) {
    let goal = node.gain.value
    node.connect(to)
    return {
      node,
      to(v, ease = 0.04) {
        if (Math.abs(v - goal) <= 0.01 * goal) return
        goal = v
        node.gain.setTargetAtTime(v, ctx.currentTime, ease)
      },
    }
  }
  function open() {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    const half = new GainNode(ctx, { gain: 0.5 }), top = new WaveShaperNode(ctx, { curve: ceiling() }), bus = (gain, to) => fader(new GainNode(ctx, { gain }), to)
    half.connect(top).connect(ctx.destination)
    const all = bus(S.volume, half)
    buses = { all, ambience: bus(S.ambience, all.node), effects: bus(S.effects, all.node), buttons: bus(S.buttons, all.node) }
    // (Chrome holds a level still while nothing goes through it, and the next effect would come at the old one: so silence does)
    const silence = new ConstantSourceNode(ctx, { offset: 0 })
    for (const name in buses) silence.connect(buses[name].node)
    silence.start()
    ctx.onstatechange = () => { opening = false }
    prepare((name) => !/^(ambience|calls)\//.test(name)) // (those are loaded when they are due)
  }
  function wake() {
    if (!S.on || ctx?.state === 'running' || !(navigator.userActivation?.isActive ?? true)) return
    if (!ctx) open()
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
  }
  // (also later: a phone call, say, silences a page until it is touched again)
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(type, wake, { capture: true, passive: true })

  // ---- an effect ----------------------------------------------------------------------------------------------
  // dB: how loud, against what every file is brought to; pitch: x its speed; pan: -1 left .. 1 right; high: only what is
  // under this (Hz), for what is far off; vary: how much one is unlike the next; bus: 'effects', 'buttons' or 'ambience'
  function play(name, how = {}) {
    const s = shelf.get(name)
    if (!s || !S.on || !ctx) return
    if (!s.takes) {
      const asked = performance.now()
      load(name).then(() => { if (performance.now() - asked < LATE) play(name, how) })
      return
    }
    if (!s.takes.length || voices.size >= MOST) return
    if (ctx.state !== 'running') { // the speakers are still being opened: one sound waits for them (all of them would come at once)
      if (opening) return
      opening = true
    }
    const { dB = 0, pitch = 1, pan = 0, high = 0, vary = 1, bus = 'effects' } = how, n = s.takes.length, some = () => (Math.random() - 0.5) * vary
    s.last = n > 1 ? (s.last + 1 + Math.floor(Math.random() * (n - 1))) % n : 0
    const t = s.takes[s.last], src = new AudioBufferSourceNode(ctx, { buffer: t.b, playbackRate: pitch * 2 ** (some() / 6) })
    const g = new GainNode(ctx, { gain: t.gain * amp(dB + some() * 4) }), side = new StereoPannerNode(ctx, { pan: clamp(pan, -1, 1) })
    ;(high ? src.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: high })) : src).connect(g).connect(side).connect(buses[bus].node)
    src.start(0, t.from / RATE, (t.to - t.from) / RATE)
    // (hush: it is no longer wanted, and dies away)
    const voice = { name, hush(ease = 0.4) { g.gain.setTargetAtTime(0, ctx.currentTime, ease); src.stop(ctx.currentTime + ease * 6) } }
    voices.add(voice)
    src.onended = () => { voices.delete(voice); side.disconnect() }
    if (heard.push({ name, dB, pan, t: performance.now() }) > 400) heard.splice(0, 200)
    return voice
  }

  // ---- a layer ------------------------------------------------------------------------------------------------
  // low, high: what is let through of it (Hz). to(k) sends its level there (0 .. 1, or a little over), easing. It is loaded when
  // it is first wanted, stops when it has been at 0 for a while and after a longer one is forgotten (a minute of it takes 23 MB),
  // unless `keep`. With several takes it goes with one of them, another each time it is loaded
  function layer(name, { dB = 0, low = 0, high = 0, bus = 'ambience', keep = false } = {}) {
    let files = SOUNDS[name] ?? [], file = null, loading = false, src = null, level = null, k = 0, still = 0
    async function fetchOne() {
      const one = files[Math.floor(Math.random() * files.length)]
      loading = true
      file = await take(one, true)
      loading = false
      if (!file) files = files.filter((f) => f !== one)
    }
    function start() {
      const { b, from, to } = file, on = (node, type, frequency) => (frequency ? node.connect(new BiquadFilterNode(ctx, { type, frequency })) : node)
      src = new AudioBufferSourceNode(ctx, { buffer: b, loop: true, loopStart: from / RATE, loopEnd: to / RATE })
      const g = new GainNode(ctx, { gain: 0 })
      on(on(src, 'highpass', low), 'lowpass', high).connect(g)
      level = fader(g, buses[bus].node)
      src.start(0, (from + Math.random() * (to - from)) / RATE) // (from anywhere in it)
    }
    function stop() {
      src.stop()
      level.node.disconnect()
      src = null
    }
    const it = {
      name,
      get level() { return src ? k : 0 }, // (as it was last sent)
      get now() { return src ? level.node.gain.value / (file.gain * amp(dB)) : 0 }, // (as it has come to be)
      to(next, ease = 0.9) {
        k = next > 0.003 ? next : 0
        if (k && !file && !loading && files.length && S.on) fetchOne()
        if (k && file && !src && ctx) start()
        if (src) level.to(k * file.gain * amp(dB), ease)
      },
      step(dt) {
        still = k ? 0 : still + dt
        if (src && still > 8) stop()
        if (file && !src && still > 40 && !keep) file = null
      },
    }
    layers.push(it)
    return it
  }

  // ---- all of it ----------------------------------------------------------------------------------------------
  // once a frame. music: a song is playing, which the ambience steps back under
  function update(dt, music = false) {
    for (const l of layers) l.step(dt)
    under = clamp(under + (music ? dt : -dt) / UNDER, 0, 1)
    const song = under * under * (3 - 2 * under) // (setting off gently, and arriving so)
    buses?.ambience.to(S.ambience * (1 + (S.underMusic - 1) * song), 0.25)
  }
  // take up changed settings
  function sync() {
    wake() // (it may just have been switched on, by a click)
    if (!ctx) return
    clearTimeout(rest)
    buses.all.to(S.on ? S.volume : 0)
    buses.effects.to(S.effects)
    buses.buttons.to(S.buttons)
    if (!S.on) rest = setTimeout(() => ctx.suspend(), 500) // (nothing to be heard: it need not run)
  }

  return {
    play, layer, load, prepare, update, sync, layers, voices, heard,
    has: (name) => shelf.has(name),
    get running() { return ctx?.state === 'running' },
    get context() { return ctx },
    get buses() { return buses },
  }
}
