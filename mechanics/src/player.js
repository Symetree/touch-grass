// The Sound tab: the music player, with the keys of any player and every song a click away, and how loud everything is.
import { LOUD, music, tuned } from './audio.js'
import { short } from './format.js'
import { line } from './icons.js'
import { game, h, button, section, refresh } from './page.js'

const length = () => music.audio.duration || 0
// (whether songs are to go on is kept too, for the next time the menu closes)
const play = (song) => { music.play(song); LOUD.music.on = true; tuned() }
const hold = () => { if (!music.playing) return play(); music.pause(); LOUD.music.on = false; tuned() }
const key = (icon, name, title, act, attrs) => button(icon, act, { 'aria-label': name, title, ...attrs })

// the song goes where the bar is let go, or at once with the arrow keys
let held = false
const go = () => { music.seek(+bar.value); refresh() }
const bar = h('input', { type: 'range', min: '0', step: '1', 'aria-label': 'Place in the song', max: length, value: () => (held ? bar.value : Math.floor(music.at)), oninput: () => (held ? refresh() : go()), onpointerdown: (e) => { held = !e.button } })
addEventListener('pointerup', () => { if (held) { held = false; go() } })
addEventListener('pointercancel', () => (held = false))

const slider = (name, part, k, most) => h('label', { class: 'slider' }, h('span', {}, name),
  h('input', { type: 'range', min: '0', max: String(most), step: '0.01', value: () => String(LOUD[part][k]), oninput: (e) => { LOUD[part][k] = +e.target.value; tuned(); refresh() } }), h('output', {}, () => `${Math.round(100 * LOUD[part][k])}%`))

// for the header: the song that is on, or the one to come. It leads to the Sound tab
export const playing = h('button', { type: 'button', class: 'playing', title: 'Open the music player', hidden: () => !music.song, onclick: () => game.go('Sound') },
  h('span', { class: () => (music.playing && !music.wait ? 'beat on' : 'beat') }, h('i'), h('i'), h('i')),
  h('span', {}, () => (music.wait ? 'Next: ' : music.playing ? '' : 'Paused: ') + music.song?.title))

export const player = [
  section('Music',
    h('p', { class: 'song' }, h('b', {}, () => (music.wait ? 'Next: ' : '') + (music.song?.title ?? 'No songs in paint/music')), h('span', {}, () => (music.wait ? `in ${short(music.wait)}` : `${short(Math.floor(held ? +bar.value : music.at))} of ${short(Math.floor(length()))}`))),
    bar,
    h('div', { class: 'group keys', role: 'group', 'aria-label': 'Player' },
      key(line('shuffle', 18), 'Shuffle', 'Shuffle. Off, songs follow the list', () => (music.shuffled = !music.shuffled), { 'aria-pressed': () => String(music.shuffled) }),
      key(line('back', 20), 'Back', 'To the start of the song, or in its first seconds to the one before', () => music.prev()),
      key([h('span', { hidden: () => music.playing }, line('play', 22)), h('span', { hidden: () => !music.playing }, line('pause', 22))], () => (music.playing ? 'Pause' : 'Play'), () => (music.playing ? 'Pause' : 'Play'), hold, { 'data-act': 'play', 'data-icon': () => String(music.playing) }),
      key(line('next', 20), 'Next', 'On to another song, without the quiet between', () => music.next()),
      key(line('loop', 18), 'Loop', 'Loop. The song starts again as it ends', () => (music.loop = !music.loop), { 'aria-pressed': () => String(music.loop) })),
    slider('Volume', 'music', 'volume', 1)),
  section('Sounds',
    h('label', { class: 'crop' }, h('span', {}, 'Ambience, effects and buttons'), h('input', { type: 'checkbox', checked: () => LOUD.sound.on, onchange: (e) => { LOUD.sound.on = e.target.checked; tuned() } })),
    slider('Volume', 'sound', 'volume', 1), slider('Ambience', 'sound', 'ambience', 2), slider('Effects', 'sound', 'effects', 2), slider('Buttons', 'sound', 'buttons', 2)),
  section('Songs', h('ol', { class: 'songs' }, [...music.songs].map((s) => h('li', { hidden: () => !music.songs.includes(s) }, button(s.title, () => play(s), { 'aria-current': () => String(music.song === s && !music.wait) }))))),
]
