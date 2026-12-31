// What is heard. The songs, the sounds and all that plays them are the paint game's (../../paint: music/, sounds/ and src/). Here they are told how things stand in the
// tool, how loud they are is kept, and the main menu gets its song.
import { SONGS } from '../../paint/src/songs.js'
import { createMusic } from '../../paint/src/music.js'
import { SOUNDS } from '../../paint/src/sounds.js'
import { createSound } from '../../paint/src/sound.js'
import { createAmbience, PLACES } from '../../paint/src/ambience.js'
import { createHandSounds } from '../../paint/src/handsounds.js'
import { createUiSounds } from '../../paint/src/uisounds.js'
import { airOf } from './air.js'
import { createBeat } from './beat.js'

// ---- how loud, kept in this browser apart from the run. (At first as in paint/src/params.js) -------------------------------------
const SAVE = 'touch-grass-mechanics-sound'
export const LOUD = {
  music: { on: true, volume: 0.3, fadeIn: 3, fadeOut: 4, gapMin: 30, gapMax: 60 }, // on: whether songs go on after the menu's
  sound: { on: true, volume: 0.3, ambience: 0.14, effects: 0.49, buttons: 1.51, underMusic: 0.6 },
}
try {
  const kept = JSON.parse(localStorage.getItem(SAVE))
  for (const part in LOUD) for (const k in LOUD[part]) if (typeof kept?.[part]?.[k] === typeof LOUD[part][k]) LOUD[part][k] = kept[part][k]
} catch (e) { console.warn('How loud things were could not be read.', e) }
// after a change to LOUD
export function tuned() {
  music.sync()
  sound.sync()
  try { localStorage.setItem(SAVE, JSON.stringify(LOUD)) } catch (e) { console.warn('How loud things are could not be saved.', e) }
}

const LOUDER = 2 // times as loud as in the game: the menu's song
export const music = createMusic(SONGS, Object.create(LOUD.music, { volume: { get: () => LOUDER * LOUD.music.volume } }), { show() {}, hide() {} }) // (and in the game it is held down by as much: loud)
export const sound = createSound(SOUNDS, LOUD.sound)
const ambience = createAmbience(sound)
export const hand = createHandSounds(sound), keys = createUiSounds(sound)
sound.prepare((name) => name.startsWith('ui/') || name === 'cut/wild') // (what the first click may be on)
PLACES.flight = { air: () => ({ rumble: 0.7 }), calls: () => ({}) } // (your ship's engine)

// ---- the main menu's song goes round and round for as long as that is open. Then it eases out, and after the usual quiet the others follow ------------
const EASE = 3 // s that a song takes to die away as the menu opens or closes
const theme = SONGS.find((s) => /main theme/i.test(s.title))
const beat = theme && createBeat(theme)
let then = null, left = 1, lift = 0 // what is done once it has, how much is left of it, and how far it has come from the game's loudness to the menu's
const loud = () => { music.audio.volume = (left * (1 + (LOUDER - 1) * lift)) / LOUDER }
for (const type of ['loadstart', 'seeking', 'pause']) music.audio.addEventListener(type, () => { then = null; left = 1; loud() }) // (whatever is heard next is at its full again)
// what the menu's stars go by (beat.js), as long as its song is heard
export const lights = () => (beat && music.song === theme && !music.audio.paused ? beat(music.audio.currentTime) : null)
export function menuSong(on) {
  if (!theme) return
  music.loop = on
  then = null
  const heard = !music.audio.paused && music.audio.currentTime > 0.5
  if (on && !(music.song === theme && music.playing)) heard ? (then = () => music.play(theme)) : music.play(theme)
  // (a theme that has only just begun, as the browser let nothing be heard before this very click, plays on to its end)
  if (!on && (heard || !LOUD.music.on)) then = () => (LOUD.music.on ? music.seek(music.audio.duration) : music.pause())
}
// a browser may keep a page silent until something in it is clicked or a key is pressed: what should be playing by then begins with that
for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(type, () => { if (music.playing && music.audio.paused && !music.wait) music.play() }, { capture: true, passive: true })

// ---- once a frame ----------------------------------------------------------------------------------------------------------------
// menu: whether that is open, so that nothing of the planet is heard; fast: how fast the run goes; at: where the hand is, and how fast it moves (field.js)
let air = null
export function hear(dt, sim, menu, fast, at) {
  const ease = (v, up) => Math.min(1, Math.max(0, v + (up ? dt : -dt) / EASE))
  left = ease(left, !then)
  lift = ease(lift, music.loop && music.song === theme) // (it loops while the menu is open)
  loud()
  if (then && (!left || music.audio.paused)) { const now = then; then = null; now() }
  if (menu) {
    if (air) ambience.leave()
    air = null
    for (const name in ambience.layers) ambience.layers[name].to(0)
  } else {
    const now = airOf(sim)
    if (fast > 4) now.hour = 12 // (days that take seconds would only flicker)
    if (air?.map !== now.map) { if (air) ambience.leave(); air = now }
    else for (const k in now) air[k] = typeof now[k] === 'number' && k !== 'hour' ? air[k] + (now[k] - air[k]) * (1 - Math.exp(-dt / 3)) : now[k] // (weather eases over)
    ambience.update(dt, air)
  }
  hand.update(dt, at)
  sound.update(dt, music.playing && !music.wait)
}
