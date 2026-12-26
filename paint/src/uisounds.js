// The buttons' sounds (sounds/ui). They listen to the page itself, so any button, switch, slider or list there is, or
// comes to be, has its sound: what it does is read off it after the click, by what it tells a screen reader (aria-checked: a
// switch, aria-pressed: on or off, aria-expanded: open or shut). A shortcut on the keyboard asks for its button's (press).
const TICK = 45 // ms at least from one tick of a slider to the next
const STEPS = 40 // ticks along the whole of it

export function createUiSounds(sound) {
  const play = (name, how) => sound.play(`ui/${name}`, { bus: 'buttons', dB: -4, vary: 0.3, ...how })
  function press(b) {
    const says = (what) => b.getAttribute(`aria-${what}`), act = b.dataset.act
    // the HUD's: the tools have a sound of their own, and the world's speed goes up by a tone at a time
    if (act === 'mow') return play('mow')
    if (act === 'sow') return play(b.classList.contains('on') ? 'sow' : 'mow')
    if (b.dataset.sp) return play('sow')
    if (act === 'play') return play(b.dataset.icon === 'true' ? 'on' : 'off')
    if (act === 'speed') return play('click', { pitch: 2 ** (Math.log2(parseFloat(b.textContent) || 1) / 6) })
    if (says('checked')) return play(says('checked') === 'true' ? 'on' : 'off')
    if (says('expanded')) return play(says('expanded') === 'true' ? 'open' : 'close')
    if (says('pressed')) return play(says('pressed') === 'true' ? 'on' : 'off')
    play('click')
  }
  // (by the way the click has come: what was clicked on may be gone by now, as an icon that has changed)
  window.addEventListener('click', (e) => { const b = e.composedPath().find((n) => n.tagName === 'BUTTON'); if (b) press(b) })

  // the lists (dropdown.js): opening, shutting, and what is picked. (Heard before the game takes it up: a map is a moment's work)
  let shut = 0
  window.addEventListener('listopen', () => play('open', { dB: -7 }))
  window.addEventListener('listclose', () => { shut = setTimeout(() => play('close', { dB: -7 })) })
  window.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') { clearTimeout(shut); play('pick') } }, true)

  // a slider ticks as it goes, higher toward its end
  let slider = null, at = 0, last = 0
  window.addEventListener('input', (e) => {
    if (e.target.type !== 'range') return
    const { min, max, value } = e.target, share = (value - min) / (max - min || 1), now = performance.now()
    if (slider === e.target && (Math.abs(share - at) < 1 / STEPS || now - last < TICK)) return
    slider = e.target
    at = share
    last = now
    play('tick', { dB: -9, pitch: 0.92 + 0.2 * share })
  }, true)

  return { play, press }
}
