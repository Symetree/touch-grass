// The game's own list for every <select>, the HUD's and the panel's alike, in place of the browser's. The
// select stays what it was (it holds the value, sends 'change' and takes the keyboard's focus); style.css
// lets the pointer through it to its box, and a press there, or a key on the select, opens the list here.
// The select tells of it: 'listopen', 'listclose'.
import { icon } from './ui.js'

const HOST = '.pick' // the box around a select
const EDGE = 8, GAP = 4 // px, from the window's sides and from the box
let open = null // { select, close }

function show(select, byKey) {
  if (open || select.disabled || !select.options.length) return
  const host = select.closest(HOST)
  // a sheet over the window takes the click that closes the list, so that it does not mow
  const sheet = document.createElement('div'), list = document.createElement('div')
  sheet.className = 'dropdown'
  list.className = host.closest('.panel') ? 'list small' : 'list'
  list.tabIndex = -1
  list.setAttribute('role', 'listbox')
  for (const a of ['aria-label', 'aria-labelledby']) if (select.hasAttribute(a)) list.setAttribute(a, select.getAttribute(a))
  const rows = [...select.options].map((o, i) => {
    const row = document.createElement('div')
    row.id = `dropdown-${i}`
    row.setAttribute('role', 'option')
    row.setAttribute('aria-selected', i === select.selectedIndex)
    row.innerHTML = `<span></span>${icon('check', 14)}`
    row.firstChild.textContent = o.text || '\u2013'
    return row
  })
  list.append(...rows)
  sheet.append(list)
  document.body.append(sheet)

  // under its box and as wide, or over it where there is more room; a long list scrolls
  const box = host.getBoundingClientRect(), below = innerHeight - box.bottom, up = below < list.offsetHeight + GAP + EDGE && box.top > below
  list.style.minWidth = `${box.width}px`
  list.style.maxHeight = `${(up ? box.top : below) - GAP - EDGE}px`
  list.style.left = `${Math.max(EDGE, Math.min(box.left, innerWidth - EDGE - list.offsetWidth))}px`
  list.style[up ? 'bottom' : 'top'] = `${(up ? innerHeight - box.top : box.bottom) + GAP}px`
  list.classList.toggle('up', up)
  host.classList.add('open')

  let at = -1
  const go = (i, scroll = true) => {
    rows[at]?.classList.remove('at')
    at = Math.max(0, Math.min(rows.length - 1, i))
    rows[at].classList.add('at')
    list.setAttribute('aria-activedescendant', rows[at].id)
    if (scroll) rows[at].scrollIntoView({ block: 'nearest' })
  }
  // the keys go back to the select if they opened the list, else to the field
  const close = (toSelect = byKey) => {
    if (open?.select !== select) return
    open = null
    host.classList.remove('open')
    list.remove()
    if (!sheet.dataset.down) sheet.remove()
    if (toSelect) select.focus({ preventScroll: true })
    select.dispatchEvent(new Event('listclose', { bubbles: true }))
  }
  const choose = (i) => {
    const changed = i !== select.selectedIndex
    close()
    if (!changed) return
    select.selectedIndex = i
    select.dispatchEvent(new Event('input', { bubbles: true }))
    select.dispatchEvent(new Event('change', { bubbles: true }))
  }

  const rowAt = (e) => rows.indexOf(e.target.closest('[role=option]'))
  list.addEventListener('pointermove', (e) => { const i = rowAt(e); if (i >= 0 && i !== at) go(i, false) })
  // on letting go, so one press can open the list, slide to a row and pick it
  // (a finger: at its click, or that would land on what is under the list)
  for (const type of ['pointerup', 'click']) list.addEventListener(type, (e) => { const i = rowAt(e); if (i >= 0 && e.button === 0 && (type === 'click' || e.pointerType === 'mouse')) choose(i) })
  list.addEventListener('mousedown', (e) => e.preventDefault()) // (the focus stays on the list)
  sheet.addEventListener('contextmenu', (e) => e.preventDefault())
  sheet.addEventListener('pointerdown', (e) => {
    if (e.target !== sheet) return
    // the sheet stays until the button is up again: the rest of the click is not the field's either
    sheet.dataset.down = 1
    sheet.setPointerCapture(e.pointerId)
    close(false)
  })
  for (const type of ['pointerup', 'pointercancel']) sheet.addEventListener(type, (e) => { if (sheet.dataset.down) setTimeout(() => sheet.remove(), e.pointerType === 'mouse' ? 0 : 60) })
  list.addEventListener('blur', () => close(false))

  let typed = '', since = 0
  list.addEventListener('keydown', (e) => {
    e.stopPropagation() // (not a key of the game's)
    if (e.key === 'Tab') return close(true) // (and on from there)
    if (e.ctrlKey || e.metaKey) return
    const typing = e.timeStamp - since < 700 && typed
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, PageDown: at + 8, PageUp: at - 8, Home: 0, End: rows.length - 1 }[e.key]
    if (e.key === 'Escape') close()
    else if (e.key === 'Enter' || (e.key === ' ' && !typing)) choose(at)
    else if (to !== undefined) go(to)
    else if (e.key.length === 1) {
      // to the next row that starts with what is typed; the same letter again goes on to the next
      since = e.timeStamp
      typed = typing && typing !== e.key.toLowerCase() ? typing + e.key.toLowerCase() : e.key.toLowerCase()
      const from = typed.length > 1 ? at : at + 1
      const i = rows.map((_, k) => (from + k) % rows.length).find((k) => rows[k].textContent.toLowerCase().startsWith(typed))
      if (i !== undefined) go(i)
    } else return
    e.preventDefault()
  })

  open = { select, close }
  list.focus({ preventScroll: true })
  go(Math.max(0, select.selectedIndex))
  select.dispatchEvent(new Event('listopen', { bubbles: true }))
}

const pressed = (e) => e.target.closest?.(HOST)?.querySelector('select')
document.addEventListener('pointerdown', (e) => {
  const select = pressed(e)
  if (!select || e.button !== 0) return
  if (e.pointerType === 'mouse') show(select)
})
document.addEventListener('mousedown', (e) => { if (pressed(e)) e.preventDefault() })
document.addEventListener('click', (e) => {
  const select = pressed(e)
  if (!select) return
  e.preventDefault() // (the label would press the select)
  if (e.pointerType && e.pointerType !== 'mouse') show(select) // (a finger may have been scrolling the panel)
})
document.addEventListener('keydown', (e) => {
  if (e.target.tagName !== 'SELECT' || !e.target.closest(HOST) || e.ctrlKey || e.metaKey) return
  if (!['Enter', ' ', 'ArrowDown', 'ArrowUp', 'F4'].includes(e.key)) return
  e.preventDefault()
  show(e.target, true)
}, true)
window.addEventListener('resize', () => open?.close(false))
window.addEventListener('blur', () => open?.close(false))
