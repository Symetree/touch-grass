// The title of the song that is playing, on a small ribbon at the foot of the screen. It unrolls from its
// middle as the song comes in and rolls up again as it goes (style.css, .banner).
import { icon } from './ui.js'

export function createBanner(hud) {
  const el = document.createElement('div')
  el.className = 'banner'
  el.setAttribute('role', 'status') // read out as it changes
  el.innerHTML = `${icon('ribbon')}<div class="face"><div>${icon('note')}<b></b></div></div>${icon('ribbon')}`
  hud.append(el)
  const title = el.querySelector('b')
  let due // the title it should have by now, if any
  return {
    async show(text) {
      due = text
      if (text !== title.textContent) {
        // the one before it rolls up first
        el.classList.remove('on')
        await Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished))
        if (due !== text) return
        title.textContent = text
      }
      el.classList.add('on')
    },
    hide() {
      due = null
      el.classList.remove('on')
    },
  }
}
