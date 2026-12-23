// The music: songs in a shuffled order, each easing in and out, with a random stretch of quiet between.

// The order the songs come in, without end. Shuffled, they come in rounds: a song that has played does not
// come again until every other one has; then all of them may, in a new order. Those heard last wait a little
// longer: at least half of the others always come in between. With `shuffled` off they come as they are
// listed. A song taken out of `songs` does not come any more, and one added to them comes in the same round.
// `before` and `round` are the songs heard in earlier rounds and in this one, each once, the latest last;
// `keep` is given them whenever they change, so that the next visit can go on from there.
export function createOrder(songs, { before = [], round = [], keep = () => {}, random = Math.random } = {}) {
  const past = [] // the songs as they were heard on this visit, for the way back
  let coming
  const last = () => [...before, ...round].findLast((s) => songs.includes(s))
  const beside = (song, by) => songs[(songs.indexOf(song) + by + songs.length) % songs.length]
  return {
    shuffled: true,
    // the song to come: the same one until it has been heard
    next() {
      if (!this.shuffled) return beside(last(), 1)
      if (songs.includes(coming)) return coming
      if (songs.every((s) => round.includes(s))) [before, round] = [round, []]
      const heard = [...before, ...round].filter((s) => songs.includes(s))
      const resting = Math.max(round.filter((s) => songs.includes(s)).length, Math.floor(songs.length / 2))
      heard.splice(0, heard.length - resting)
      const ready = songs.filter((s) => !heard.includes(s))
      coming = ready[Math.floor(random() * ready.length)]
      return coming
    },
    // the song heard before this one, if there is one (or, by the list, the one above it)
    prev(song) {
      if (!this.shuffled) return beside(song, -1)
      while (past.length) {
        const s = past.pop()
        if (s !== song && songs.includes(s)) return s
      }
    },
    // a song is being heard, in its turn or picked out of it: that is it for this round
    heard(song) {
      if (song === coming) coming = undefined
      if (song !== past.at(-1)) past.push(song)
      if (song === round.at(-1)) return
      before = before.filter((s) => s !== song)
      round = [...round.filter((s) => s !== song), song]
      keep({ before, round })
    },
  }
}

// seconds of quiet before the next song
export const pauseBetween = (M, random = Math.random) => M.gapMin + (M.gapMax - M.gapMin) * random()

// What has been heard, by title, from one visit to the next; where the browser keeps nothing, each starts anew
const STORE = 'paint-music-v1'
function recall(songs) {
  try {
    const { before, round } = JSON.parse(localStorage.getItem(STORE))
    const find = (titles) => titles.map((title) => songs.find((s) => s.title === title)).filter(Boolean)
    return { before: find(before), round: find(round) }
  } catch { return {} }
}
function keep({ before, round }) {
  const titles = (list) => list.map((s) => s.title)
  try { localStorage.setItem(STORE, JSON.stringify({ before: titles(before), round: titles(round) })) } catch {}
}

const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAACAgICAgICAgA==' // (a thousandth of a second)
const CUT = 0.15 // s to bring the sound down before it is cut, and up again where it goes on: no clicks
const swell = (x) => (x < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * Math.max(x, 0)) : 1) // half a cosine: no corner at either end

// Plays `songs` ({ title, url }) for as long as the page is open, by the settings in M (params.js, read as
// they change). `banner` shows the title of the one playing: show(title), hide(). What it returns is what
// any player has; the panel makes a player of it (player.js).
export function createMusic(songs, M, banner) {
  const audio = new Audio(), order = createOrder(songs, { ...recall(songs), keep })
  let ctx, fade, volume
  let song, loaded // the song on the player (in the quiet between two: the one to come), and the one in `audio`
  let playing = false, at // what is asked of it: to play or to hold, and from another place than where it is
  let cutting = 0 // while the sound comes down before that is done
  let quiet = 0, due // the quiet: the timer that ends it, and when (ms)

  function load(s) {
    song = loaded = s
    if (s) audio.src = s.url // (ahead of its time, so that it starts on it)
  }
  const endQuiet = () => { clearTimeout(quiet); quiet = 0 }

  // the level a song has at a moment of its own: easing in from its start, and out to its end
  const level = (t) => swell(t / M.fadeIn) * swell((audio.duration - t) / M.fadeOut)
  // from one level, take up the one that belongs to where the song is and follow it, all on the sound's own clock
  function follow(from) {
    const g = fade.gain, now = ctx.currentTime, t = audio.currentTime, moments = [t + CUT]
    for (let i = 0; i <= 32; i++) moments.push((M.fadeIn * i) / 32, audio.duration - (M.fadeOut * i) / 32)
    g.cancelScheduledValues(now)
    g.setValueAtTime(from, now)
    for (const m of moments.filter((m) => m >= t + CUT).sort((a, b) => a - b)) g.linearRampToValueAtTime(level(m), now + m - t)
  }
  function fall(seconds) {
    const g = fade.gain, now = ctx.currentTime, from = seconds ? g.value : 0
    g.cancelScheduledValues(now)
    g.setValueAtTime(from, now)
    g.linearRampToValueAtTime(0, now + seconds)
  }

  // do what is asked, once the sound is down; of several things asked for by then, only what they come to
  function act() {
    if (!ctx) return // (it is done once sound is allowed)
    endQuiet()
    clearTimeout(cutting)
    if (audio.paused) return settle()
    fall(CUT)
    cutting = setTimeout(settle, CUT * 1000)
  }
  function settle() {
    cutting = 0
    if (loaded !== song) load(song)
    if (at !== undefined) audio.currentTime = at
    at = undefined
    if (!playing) audio.pause()
    else if (audio.paused) {
      fall(0)
      audio.play().catch(() => {}) // (a file that cannot be played says so in 'error')
    } else sounding()
  }

  // play a song from its start, or, with none named, go on with the one on the player
  function play(s) {
    if (s) {
      if (s !== song) banner.hide()
      song = s
      at = 0
    }
    if (!song) return
    order.heard(song)
    playing = true
    act()
  }
  function pause() {
    playing = false
    banner.hide()
    act()
  }

  // the sound is there: at a song's start, or where it goes on after a hold, a jump or a slow download
  function sounding() {
    if (cutting || audio.paused) return
    playing = true // (also when it was the browser that let it go on, for a media key: that ends the quiet too)
    endQuiet()
    order.heard(song)
    follow(0)
    banner.show(song.title)
  }
  audio.addEventListener('playing', sounding)
  audio.addEventListener('pause', () => {
    if (cutting || audio.ended || !playing) return
    playing = false // the browser did this itself, for a media key
    banner.hide()
  })
  audio.addEventListener('ended', () => {
    if (cutting) return
    if (music.loop) return play()
    banner.hide()
    load(order.next())
    const wait = pauseBetween(M) * 1000
    due = performance.now() + wait
    quiet = setTimeout(play, wait)
  })
  audio.addEventListener('error', () => {
    console.warn(`music: ${loaded.title} could not be played`)
    if (songs.includes(loaded)) songs.splice(songs.indexOf(loaded), 1)
    if (loaded !== song) return // another one is about to take its place
    banner.hide()
    at = undefined
    load(order.next())
    if (playing && !quiet) play()
  })

  // sound on, and the first song
  function wake() {
    if (ctx) return
    ctx = new AudioContext({ latencyHint: 'playback' })
    fade = ctx.createGain()
    volume = ctx.createGain()
    ctx.createMediaElementSource(audio).connect(fade).connect(volume).connect(ctx.destination)
    volume.gain.value = M.volume
    play()
  }
  // Most browsers allow sound only once the page has been clicked or a key pressed
  const TOUCHES = ['pointerdown', 'pointerup', 'keydown']
  function touched() {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return // (a finger counts once it lifts)
    for (const e of TOUCHES) window.removeEventListener(e, touched, true)
    if (ctx) ctx.resume() // (on already, but a browser may have held it back all the same)
    else wake()
  }
  for (const e of TOUCHES) window.addEventListener(e, touched, true)

  const music = {
    audio,
    songs,
    loop: false, // when the song ends it starts again, at once
    get song() { return song },
    get playing() { return playing },
    get at() { return at ?? audio.currentTime }, // where in the song, s
    get wait() { return quiet ? Math.max(0, due - performance.now()) / 1000 : 0 }, // seconds of quiet left
    get shuffled() { return order.shuffled },
    set shuffled(on) {
      order.shuffled = on
      if (quiet) load(order.next())
    },
    // Start without waiting for a click, where the browser allows that: it is asked with a moment of silence. This
    // waits until the page is up, as a song that starts while it is still busy loading loses its first moments
    begin() {
      let frames = 10
      requestAnimationFrame(function soon() {
        if (frames--) requestAnimationFrame(soon)
        else new Audio(SILENCE).play().then(wake, () => {})
      })
    },
    play,
    pause,
    next() { play(order.next()) },
    // back to the start of the song, or, within its first seconds, to the one before it
    prev() { play(((quiet || audio.currentTime < 3) && order.prev(song)) || song) },
    seek(t) {
      at = t
      if (quiet) play()
      else act()
    },
    // take up changed settings
    sync() {
      if (!ctx) return
      volume.gain.setTargetAtTime(M.volume, ctx.currentTime, 0.03)
      if (!audio.paused && !cutting) follow(fade.gain.value)
    },
  }
  audio.preload = 'auto'
  load(order.next())
  return music
}
