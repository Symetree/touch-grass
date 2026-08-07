/** Shared ?dev UI hide — SceneDevPanel + App subscribe. Toggle with ` or the panel button. */

let hidden = false
const listeners = new Set()

export function isUiHidden() {
  return hidden
}

export function setUiHidden(next) {
  const v = !!next
  if (v === hidden) return hidden
  hidden = v
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('tg-ui-hidden', hidden)
  }
  for (const fn of listeners) fn(hidden)
  return hidden
}

export function toggleUiHidden() {
  return setUiHidden(!hidden)
}

/** @returns {() => void} unsubscribe */
export function subscribeUiHidden(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
