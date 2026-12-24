// The music player in the panel's Sound tab: any song is a click away, with the keys of any player. The music is off
// until something here is played. What it returns: its element, the row of keys, and draw(), to be called while it
// can be seen.
import { icon } from './ui.js'

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function createPlayer(music) {
  const el = document.createElement('div'), list = document.createElement('ol')
  el.className = 'player'
  el.innerHTML = `
    <div class="now"><b></b><span></span></div>
    <input type="range" min="0" step="1" aria-label="place in the song">
    <div class="keys">
      <button data-do="shuffle" aria-label="shuffle" title="shuffle; off: songs follow the list">${icon('shuffle', 16)}</button>
      <button data-do="back" aria-label="back" title="to the start of the song, or in its first seconds to the one before">${icon('back')}</button>
      <button data-do="hold"></button>
      <button data-do="next" aria-label="next" title="on to another song, without the pause">${icon('next')}</button>
      <button data-do="loop" aria-label="loop" title="loop: the song starts again as it ends">${icon('loop', 16)}</button>
    </div>`
  list.className = 'songs'
  const [name, time, bar] = ['b', 'span', 'input'].map((s) => el.querySelector(s))
  const key = Object.fromEntries([...el.querySelectorAll('button')].map((b) => [b.dataset.do, b]))
  let held = false // the bar, with the mouse or a finger

  el.append(list)

  function draw() {
    const { song, songs, playing, wait } = music, length = music.audio.duration || 0
    if (list.childElementCount !== songs.length) {
      list.replaceChildren(...songs.map((s) => {
        const row = document.createElement('li'), b = document.createElement('button')
        b.textContent = b.title = s.title
        b.onclick = () => { music.play(s); draw() }
        row.append(b)
        return row
      }))
    }
    songs.forEach((s, i) => list.children[i].firstChild.setAttribute('aria-current', s === song && !wait))
    bar.max = length
    if (!held) bar.value = music.at
    const at = held ? bar.value : music.at
    bar.style.setProperty('--at', bar.value / (length || 1))
    name.textContent = !song ? 'no songs in music/' : wait ? `next: ${song.title}` : song.title
    time.textContent = wait ? `in ${clock(Math.ceil(wait))}` : `${clock(at)} / ${clock(length)}`
    const does = playing ? 'pause' : 'play'
    if (key.hold.ariaLabel !== does) {
      key.hold.innerHTML = icon(does)
      key.hold.ariaLabel = key.hold.title = does
    }
    key.loop.setAttribute('aria-pressed', music.loop)
    key.shuffle.setAttribute('aria-pressed', music.shuffled)
  }

  const press = {
    back: () => music.prev(),
    hold: () => (music.playing ? music.pause() : music.play()),
    next: () => music.next(),
    loop: () => { music.loop = !music.loop },
    shuffle: () => { music.shuffled = !music.shuffled },
  }
  for (const k in key) key[k].onclick = () => { press[k](); draw() }
  // the song goes where the bar is let go, or at once with the arrow keys (its 'change' would not do: that
  // does not come for the same place twice)
  const go = () => { music.seek(+bar.value); draw() }
  bar.oninput = () => (held ? draw() : go())
  bar.onpointerdown = (e) => { held = e.button === 0 }
  window.addEventListener('pointerup', () => {
    if (!held) return
    held = false
    go()
    bar.blur()
  })
  window.addEventListener('pointercancel', () => { held = false })
  return { el, keys: el.querySelector('.keys'), draw }
}
